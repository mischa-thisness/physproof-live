import { DurableObject } from 'cloudflare:workers';

export interface TraceEventInput {
  kind: 'thinking' | 'tool' | 'lean' | 'status';
  text: string;
  module?: string;
  model?: string;
  ts?: number;
}

export type StoredTraceEvent = {
  seq: number;
  ts: number;
  kind: string;
  module: string;
  model: string;
  text: string;
};

export interface IngestBatch {
  session_id?: string;
  active?: boolean;
  active_module?: string;
  model?: string;
  clear?: boolean;
  events?: TraceEventInput[];
}

export interface LiveSessionState {
  session_id: string;
  active: boolean;
  active_module: string;
  model: string;
  started_at: number;
  updated_at: number;
  latest_seq: number;
  viewers: number;
}

const MAX_RETAINED_EVENTS = 2000;
const MAX_REPLAY_EVENTS = 200;

export class LiveTraceRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS events (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          ts INTEGER NOT NULL,
          kind TEXT NOT NULL,
          module TEXT NOT NULL,
          model TEXT NOT NULL,
          text TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS session_meta (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          session_id TEXT NOT NULL,
          active INTEGER NOT NULL,
          active_module TEXT NOT NULL,
          model TEXT NOT NULL,
          started_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);
      this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    });
  }

  private readSessionState(): LiveSessionState {
    const row = this.ctx.storage.sql
      .exec<{
        session_id: string;
        active: number;
        active_module: string;
        model: string;
        started_at: number;
        updated_at: number;
      }>(
        'SELECT session_id, active, active_module, model, started_at, updated_at FROM session_meta WHERE id = 1'
      )
      .toArray()[0];

    const latestRow = this.ctx.storage.sql
      .exec<{ seq: number }>('SELECT COALESCE(MAX(seq), 0) AS seq FROM events')
      .one();

    const now = Date.now();
    // Auto-mark inactive if no ingest heartbeat for 5 minutes
    const isFresh = row ? row.active === 1 && now - row.updated_at < 5 * 60 * 1000 : false;
    return {
      session_id: row?.session_id || 'standby',
      active: isFresh,
      active_module: row?.active_module || '',
      model: row?.model || '',
      started_at: row?.started_at || 0,
      updated_at: row?.updated_at || 0,
      latest_seq: latestRow.seq || 0,
      viewers: this.ctx.getWebSockets().length,
    };
  }

  async getStatus(): Promise<LiveSessionState> {
    return this.readSessionState();
  }

  async ingest(batch: IngestBatch): Promise<{ ok: true; latest_seq: number; viewers: number }> {
    const now = Date.now();
    const prev = this.readSessionState();

    if (batch.clear) {
      this.ctx.storage.sql.exec('DELETE FROM events');
    }

    const sessionId = batch.session_id || prev.session_id || 'live';
    const active = typeof batch.active === 'boolean' ? (batch.active ? 1 : 0) : 1;
    const activeModule =
      typeof batch.active_module === 'string' ? batch.active_module : prev.active_module;
    const model = typeof batch.model === 'string' && batch.model ? batch.model : prev.model;
    const startedAt =
      prev.started_at && prev.session_id === sessionId && !batch.clear ? prev.started_at : now;

    this.ctx.storage.sql.exec(
      `INSERT INTO session_meta (id, session_id, active, active_module, model, started_at, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         session_id = excluded.session_id,
         active = excluded.active,
         active_module = excluded.active_module,
         model = excluded.model,
         started_at = excluded.started_at,
         updated_at = excluded.updated_at`,
      sessionId,
      active,
      activeModule,
      model,
      startedAt,
      now
    );

    const inserted: StoredTraceEvent[] = [];
    const incoming = Array.isArray(batch.events) ? batch.events.slice(0, 128) : [];
    for (const ev of incoming) {
      if (!ev || typeof ev.text !== 'string' || !ev.text.length) continue;
      const kind = ['thinking', 'tool', 'lean', 'status'].includes(ev.kind) ? ev.kind : 'status';
      const ts = typeof ev.ts === 'number' && ev.ts > 0 ? Math.floor(ev.ts) : now;
      const mod = (ev.module || activeModule || '').slice(0, 180);
      const mdl = (ev.model || model || '').slice(0, 64);
      const txt = ev.text.slice(0, 8192);
      const row = this.ctx.storage.sql
        .exec<{ seq: number }>(
          'INSERT INTO events (ts, kind, module, model, text) VALUES (?, ?, ?, ?, ?) RETURNING seq',
          ts,
          kind,
          mod,
          mdl,
          txt
        )
        .one();
      inserted.push({ seq: row.seq, ts, kind, module: mod, model: mdl, text: txt });
    }

    // Keep SQLite ring buffer bounded
    if (inserted.length > 0) {
      const latestSeq = inserted[inserted.length - 1].seq;
      if (latestSeq > MAX_RETAINED_EVENTS) {
        this.ctx.storage.sql.exec(
          'DELETE FROM events WHERE seq <= ?',
          latestSeq - MAX_RETAINED_EVENTS
        );
      }
    }

    const state = this.readSessionState();
    const frame = JSON.stringify({
      type: batch.clear ? 'reset' : 'batch',
      session: state,
      events: inserted,
    });

    // Single pre-encoded string broadcast across all hibernatable viewer sockets
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(frame);
      } catch (_) {
        try {
          ws.close(1011, 'send_failed');
        } catch (_) {}
      }
    }

    return { ok: true, latest_seq: state.latest_seq, viewers: state.viewers };
  }

  async fetch(request: Request): Promise<Response> {
    const upgrade = request.headers.get('Upgrade');
    if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const url = new URL(request.url);
    const sinceSeq = Math.max(0, parseInt(url.searchParams.get('since_seq') || '0', 10) || 0);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    const state = this.readSessionState();

    // Replay recent history so late-joining viewers or post-drain reconnects catch up immediately
    const replay =
      sinceSeq > 0
        ? this.ctx.storage.sql
            .exec<StoredTraceEvent>(
              'SELECT seq, ts, kind, module, model, text FROM events WHERE seq > ? ORDER BY seq ASC LIMIT ?',
              sinceSeq,
              MAX_REPLAY_EVENTS
            )
            .toArray()
        : this.ctx.storage.sql
            .exec<StoredTraceEvent>(
              'SELECT seq, ts, kind, module, model, text FROM (SELECT seq, ts, kind, module, model, text FROM events ORDER BY seq DESC LIMIT ?) ORDER BY seq ASC',
              MAX_REPLAY_EVENTS
            )
            .toArray();

    server.send(
      JSON.stringify({
        type: 'hello',
        session: state,
        events: replay,
      })
    );

    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(_ws: WebSocket, _message: string | ArrayBuffer): void {
    // Viewer sockets are read-only; 'ping' -> 'pong' handled by auto-response without waking DO
  }

  webSocketClose(ws: WebSocket, code: number, reason: string): void {
    try {
      ws.close(code, reason);
    } catch (_) {}
  }

  webSocketError(ws: WebSocket): void {
    try {
      ws.close(1011, 'socket_error');
    } catch (_) {}
  }
}
