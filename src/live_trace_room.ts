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

export interface BuildHostInfo {
  provider?: string;
  runtime_tier?: string;
  machine_type?: string;
  cpu_model?: string;
  cpu_arch?: string;
  cpu_cores?: number;
  cpu_threads?: number;
  cpu_mhz?: number;
  cpu_cache?: string;
  cpu_flags?: string;
  ram_total_gb?: number;
  ram_avail_gb?: number;
  swap_total_gb?: number;
  accelerator?: string;
  disk_fs?: string;
  disk_total_gb?: number;
  disk_free_gb?: number;
  disk_write_mbs?: number;
  disk_read_mbs?: number;
  kernel?: string;
  distro?: string;
  gcp_zone?: string;
  gcp_region?: string;
  country?: string;
  asn?: string;
  as_org?: string;
  edge_colo?: string;
  egress_rtt_ms?: number;
  egress_mbps?: number;
  lean_version?: string;
  lake_version?: string;
  cu_per_hr?: number;
}

export interface BuildSampleInput {
  ts?: number;
  cpu_pct: number;
  ram_used_gb: number;
  ram_total_gb: number;
  disk_r_mbs?: number;
  disk_w_mbs?: number;
  net_rx_mbs?: number;
  net_tx_mbs?: number;
  load1?: number;
}

export interface BuildModuleInput {
  ts?: number;
  module: string;
  phase?: string;
  elapsed_ms?: number;
  elab_ms?: number;
  kernel_ms?: number;
  heartbeats?: number;
  axioms?: string[];
  status?: string;
}

export interface BuildSummaryInfo {
  cache_status?: string;
  cache_elapsed_s?: number;
  cache_mbps?: number;
  cache_files?: number;
  elapsed_s?: number;
  cu_per_hr?: number;
  cu_consumed?: number;
  usd_consumed?: number;
  modules_built?: number;
  exit_code?: number;
  head_sha?: string;
  profiler_top?: Array<{ item: string; ms: number }>;
}

export interface BuildIngestPayload {
  run_id: string;
  status?: 'running' | 'completed' | 'failed';
  target?: string;
  host?: BuildHostInfo;
  summary?: BuildSummaryInfo;
  samples?: BuildSampleInput[];
  modules?: BuildModuleInput[];
  reset_run?: boolean;
}

export interface BuildSnapshot {
  run_id: string;
  status: string;
  target: string;
  started_at: number;
  updated_at: number;
  finished_at: number;
  host: BuildHostInfo;
  summary: BuildSummaryInfo;
  samples: Array<Required<BuildSampleInput> & { seq: number }>;
  modules: Array<{
    id: number;
    ts: number;
    module: string;
    phase: string;
    elapsed_ms: number;
    elab_ms: number;
    kernel_ms: number;
    heartbeats: number;
    axioms: string[];
    status: string;
  }>;
  recent_runs: Array<{
    run_id: string;
    status: string;
    target: string;
    started_at: number;
    finished_at: number;
    elapsed_s: number;
    cu_consumed: number;
  }>;
}

export interface IngestBatch {
  session_id?: string;
  active?: boolean;
  active_module?: string;
  model?: string;
  clear?: boolean;
  events?: TraceEventInput[];
  build?: BuildIngestPayload;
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
const MAX_BUILD_RUNS = 16;
const MAX_BUILD_SAMPLES = 480;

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
        CREATE TABLE IF NOT EXISTS build_runs (
          run_id TEXT PRIMARY KEY,
          status TEXT NOT NULL,
          target TEXT NOT NULL,
          started_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          finished_at INTEGER NOT NULL,
          host_json TEXT NOT NULL,
          summary_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS build_samples (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          run_id TEXT NOT NULL,
          ts INTEGER NOT NULL,
          cpu_pct REAL NOT NULL,
          ram_used_gb REAL NOT NULL,
          ram_total_gb REAL NOT NULL,
          disk_r_mbs REAL NOT NULL,
          disk_w_mbs REAL NOT NULL,
          net_rx_mbs REAL NOT NULL,
          net_tx_mbs REAL NOT NULL,
          load1 REAL NOT NULL
        );
        CREATE TABLE IF NOT EXISTS build_modules (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          run_id TEXT NOT NULL,
          ts INTEGER NOT NULL,
          module TEXT NOT NULL,
          phase TEXT NOT NULL,
          elapsed_ms REAL NOT NULL,
          elab_ms REAL NOT NULL,
          kernel_ms REAL NOT NULL,
          heartbeats INTEGER NOT NULL,
          axioms_json TEXT NOT NULL,
          status TEXT NOT NULL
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

  private readBuildSnapshot(): BuildSnapshot | null {
    const latest = this.ctx.storage.sql
      .exec<{
        run_id: string;
        status: string;
        target: string;
        started_at: number;
        updated_at: number;
        finished_at: number;
        host_json: string;
        summary_json: string;
      }>('SELECT * FROM build_runs ORDER BY updated_at DESC LIMIT 1')
      .toArray()[0];

    if (!latest) return null;

    let host: BuildHostInfo = {};
    let summary: BuildSummaryInfo = {};
    try { host = JSON.parse(latest.host_json) as BuildHostInfo; } catch (_) {}
    try { summary = JSON.parse(latest.summary_json) as BuildSummaryInfo; } catch (_) {}

    const samples = this.ctx.storage.sql
      .exec<{
        seq: number;
        ts: number;
        cpu_pct: number;
        ram_used_gb: number;
        ram_total_gb: number;
        disk_r_mbs: number;
        disk_w_mbs: number;
        net_rx_mbs: number;
        net_tx_mbs: number;
        load1: number;
      }>(
        'SELECT seq, ts, cpu_pct, ram_used_gb, ram_total_gb, disk_r_mbs, disk_w_mbs, net_rx_mbs, net_tx_mbs, load1 FROM (SELECT * FROM build_samples WHERE run_id = ? ORDER BY seq DESC LIMIT 240) ORDER BY seq ASC',
        latest.run_id
      )
      .toArray();

    const modRows = this.ctx.storage.sql
      .exec<{
        id: number;
        ts: number;
        module: string;
        phase: string;
        elapsed_ms: number;
        elab_ms: number;
        kernel_ms: number;
        heartbeats: number;
        axioms_json: string;
        status: string;
      }>(
        'SELECT id, ts, module, phase, elapsed_ms, elab_ms, kernel_ms, heartbeats, axioms_json, status FROM build_modules WHERE run_id = ? ORDER BY id ASC LIMIT 200',
        latest.run_id
      )
      .toArray();

    const recentRows = this.ctx.storage.sql
      .exec<{
        run_id: string;
        status: string;
        target: string;
        started_at: number;
        finished_at: number;
        summary_json: string;
      }>('SELECT run_id, status, target, started_at, finished_at, summary_json FROM build_runs ORDER BY updated_at DESC LIMIT 8')
      .toArray();

    const recent_runs = recentRows.map((r) => {
      let sm: BuildSummaryInfo = {};
      try { sm = JSON.parse(r.summary_json) as BuildSummaryInfo; } catch (_) {}
      return {
        run_id: r.run_id,
        status: r.status,
        target: r.target,
        started_at: r.started_at,
        finished_at: r.finished_at,
        elapsed_s: sm.elapsed_s || 0,
        cu_consumed: sm.cu_consumed || 0,
      };
    });

    return {
      run_id: latest.run_id,
      status: latest.status,
      target: latest.target,
      started_at: latest.started_at,
      updated_at: latest.updated_at,
      finished_at: latest.finished_at,
      host,
      summary,
      samples,
      modules: modRows.map((m) => {
        let axioms: string[] = [];
        try { axioms = JSON.parse(m.axioms_json) as string[]; } catch (_) {}
        return {
          id: m.id,
          ts: m.ts,
          module: m.module,
          phase: m.phase,
          elapsed_ms: m.elapsed_ms,
          elab_ms: m.elab_ms,
          kernel_ms: m.kernel_ms,
          heartbeats: m.heartbeats,
          axioms,
          status: m.status,
        };
      }),
      recent_runs,
    };
  }

  async getBuildSnapshot(): Promise<BuildSnapshot | null> {
    return this.readBuildSnapshot();
  }

  private recordBuildIngest(b: BuildIngestPayload, now: number): BuildSnapshot | null {
    const runId = (b.run_id || '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64);
    if (!runId) return null;

    if (b.reset_run) {
      this.ctx.storage.sql.exec('DELETE FROM build_samples WHERE run_id = ?', runId);
      this.ctx.storage.sql.exec('DELETE FROM build_modules WHERE run_id = ?', runId);
    }

    const existing = this.ctx.storage.sql
      .exec<{
        status: string;
        target: string;
        started_at: number;
        finished_at: number;
        host_json: string;
        summary_json: string;
      }>('SELECT status, target, started_at, finished_at, host_json, summary_json FROM build_runs WHERE run_id = ?', runId)
      .toArray()[0];

    let mergedHost: Record<string, unknown> = {};
    let mergedSummary: Record<string, unknown> = {};
    if (existing) {
      try { mergedHost = JSON.parse(existing.host_json) as Record<string, unknown>; } catch (_) {}
      try { mergedSummary = JSON.parse(existing.summary_json) as Record<string, unknown>; } catch (_) {}
    }
    if (b.host && typeof b.host === 'object') {
      for (const [k, v] of Object.entries(b.host)) {
        if (v !== undefined && v !== null && v !== '') mergedHost[k] = v;
      }
    }
    if (b.summary && typeof b.summary === 'object') {
      for (const [k, v] of Object.entries(b.summary)) {
        if (v !== undefined && v !== null && v !== '') mergedSummary[k] = v;
      }
    }

    const status = b.status || existing?.status || 'running';
    const target = (b.target || existing?.target || '').slice(0, 200);
    const startedAt = existing?.started_at || now;
    const finishedAt =
      status === 'completed' || status === 'failed' ? now : existing?.finished_at || 0;

    this.ctx.storage.sql.exec(
      `INSERT INTO build_runs (run_id, status, target, started_at, updated_at, finished_at, host_json, summary_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(run_id) DO UPDATE SET
         status = excluded.status,
         target = excluded.target,
         updated_at = excluded.updated_at,
         finished_at = excluded.finished_at,
         host_json = excluded.host_json,
         summary_json = excluded.summary_json`,
      runId,
      status,
      target,
      startedAt,
      now,
      finishedAt,
      JSON.stringify(mergedHost),
      JSON.stringify(mergedSummary)
    );

    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

    if (Array.isArray(b.samples)) {
      for (const smp of b.samples.slice(0, 64)) {
        if (!smp || typeof smp !== 'object') continue;
        this.ctx.storage.sql.exec(
          `INSERT INTO build_samples (run_id, ts, cpu_pct, ram_used_gb, ram_total_gb, disk_r_mbs, disk_w_mbs, net_rx_mbs, net_tx_mbs, load1)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          runId,
          typeof smp.ts === 'number' && smp.ts > 0 ? Math.floor(smp.ts) : now,
          num(smp.cpu_pct),
          num(smp.ram_used_gb),
          num(smp.ram_total_gb),
          num(smp.disk_r_mbs),
          num(smp.disk_w_mbs),
          num(smp.net_rx_mbs),
          num(smp.net_tx_mbs),
          num(smp.load1)
        );
      }
      const sc = this.ctx.storage.sql
        .exec<{ c: number }>('SELECT COUNT(*) AS c FROM build_samples WHERE run_id = ?', runId)
        .one().c;
      if (sc > MAX_BUILD_SAMPLES) {
        this.ctx.storage.sql.exec(
          'DELETE FROM build_samples WHERE seq IN (SELECT seq FROM build_samples WHERE run_id = ? ORDER BY seq ASC LIMIT ?)',
          runId,
          sc - MAX_BUILD_SAMPLES
        );
      }
    }

    if (Array.isArray(b.modules)) {
      for (const m of b.modules.slice(0, 64)) {
        if (!m || typeof m.module !== 'string' || !m.module) continue;
        const axioms = Array.isArray(m.axioms)
          ? m.axioms.filter((a): a is string => typeof a === 'string').slice(0, 32)
          : [];
        this.ctx.storage.sql.exec(
          `INSERT INTO build_modules (run_id, ts, module, phase, elapsed_ms, elab_ms, kernel_ms, heartbeats, axioms_json, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          runId,
          typeof m.ts === 'number' && m.ts > 0 ? Math.floor(m.ts) : now,
          m.module.slice(0, 180),
          (m.phase || 'compile').slice(0, 32),
          num(m.elapsed_ms),
          num(m.elab_ms),
          num(m.kernel_ms),
          Math.max(0, Math.floor(num(m.heartbeats))),
          JSON.stringify(axioms),
          (m.status || 'ok').slice(0, 32)
        );
      }
    }

    // Prune older runs
    const runCnt = this.ctx.storage.sql
      .exec<{ c: number }>('SELECT COUNT(*) AS c FROM build_runs')
      .one().c;
    if (runCnt > MAX_BUILD_RUNS) {
      const oldIds = this.ctx.storage.sql
        .exec<{ run_id: string }>('SELECT run_id FROM build_runs ORDER BY updated_at ASC LIMIT ?', runCnt - MAX_BUILD_RUNS)
        .toArray();
      for (const old of oldIds) {
        this.ctx.storage.sql.exec('DELETE FROM build_samples WHERE run_id = ?', old.run_id);
        this.ctx.storage.sql.exec('DELETE FROM build_modules WHERE run_id = ?', old.run_id);
        this.ctx.storage.sql.exec('DELETE FROM build_runs WHERE run_id = ?', old.run_id);
      }
    }

    return this.readBuildSnapshot();
  }

  async ingest(batch: IngestBatch): Promise<{ ok: true; latest_seq: number; viewers: number; build?: BuildSnapshot | null }> {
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

    let buildSnap: BuildSnapshot | null = null;
    if (batch.build && typeof batch.build === 'object') {
      buildSnap = this.recordBuildIngest(batch.build, now);
    }

    const state = this.readSessionState();
    const frame = JSON.stringify({
      type: batch.clear ? 'reset' : 'batch',
      session: state,
      events: inserted,
      ...(buildSnap ? { build: buildSnap } : {}),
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

    return { ok: true, latest_seq: state.latest_seq, viewers: state.viewers, ...(buildSnap ? { build: buildSnap } : {}) };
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

    const buildSnap = this.readBuildSnapshot();
    server.send(
      JSON.stringify({
        type: 'hello',
        session: state,
        events: replay,
        build: buildSnap,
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
