import { DurableObject } from 'cloudflare:workers';
import type { BuildSnapshot } from './live_trace_room';

export interface EdgeContext {
  colo: string;
  country: string;
  region: string;
  regionCode: string;
  city: string;
  continent: string;
  postalCode: string;
  edgeTz: string;
  asn: number;
  asOrg: string;
  httpProtocol: string;
  tlsVersion: string;
  tlsCipher: string;
  clientTcpRtt: number;
  acceptEncoding: string;
  chUa: string;
  chPlatform: string;
  chPlatformVersion: string;
  chArch: string;
  chBitness: string;
  chModel: string;
  chMobile: string;
  chDpr: string;
  chViewportWidth: string;
}

export interface ClientTelemetryPayload {
  sid: string;
  kind: 'boot' | 'resize' | 'gpu' | 'vitals' | 'heartbeat' | 'leave';
  path?: string;
  ts?: number;
  // Viewport & Display
  vw?: number;
  vh?: number;
  physW?: number;
  physH?: number;
  outerW?: number;
  outerH?: number;
  screenW?: number;
  screenH?: number;
  availW?: number;
  availH?: number;
  visualVw?: number;
  visualVh?: number;
  pinchScale?: number;
  dpr?: number;
  hz?: number;
  formFactor?: string;
  orientation?: string;
  colorDepth?: number;
  colorGamut?: string;
  hdr?: boolean;
  pointer?: string;
  hover?: string;
  colorScheme?: string;
  reducedMotion?: boolean;
  maxTouchPoints?: number;
  // Browser & OS
  browser?: string;
  browserVersion?: string;
  engine?: string;
  os?: string;
  osVersion?: string;
  cpuArch?: string;
  bitness?: string;
  deviceModel?: string;
  mobile?: boolean;
  ua?: string;
  lang?: string;
  tz?: string;
  // Hardware & GPU
  cores?: number;
  ramGB?: number;
  webgpu?: boolean;
  gpuVendor?: string;
  gpuArch?: string;
  gpuDevice?: string;
  gpuDesc?: string;
  gpuSubgroups?: boolean;
  gpuF16?: boolean;
  gpuMaxBufMB?: number;
  gpuInitMs?: number;
  webgl2?: boolean;
  glRenderer?: string;
  glVendor?: string;
  glMaxTex?: number;
  wasmSimd?: boolean;
  sharedArrayBuffer?: boolean;
  offscreenCanvas?: boolean;
  webTransport?: boolean;
  storageQuotaGB?: number;
  // Network & Vitals & App Perf
  netType?: string;
  netRttMs?: number;
  netDownlinkMbps?: number;
  saveData?: boolean;
  navProto?: string;
  ttfbMs?: number;
  dnsMs?: number;
  tlsMs?: number;
  domInteractiveMs?: number;
  transferBytes?: number;
  coldBootMs?: number;
  wasmBytes?: number;
  wasmSearchUs?: number;
  fcpMs?: number;
  lcpMs?: number;
  cls?: number;
  inpMs?: number;
  loafCount?: number;
  heapMB?: number;
  fontsLoaded?: string[];
  resizeCount?: number;
}

export type StoredSessionRow = {
  sid: string;
  first_seen: number;
  last_seen: number;
  active: number;
  event_count: number;
  resize_count: number;
  path: string;
  vw: number;
  vh: number;
  dpr: number;
  hz: number;
  form_factor: string;
  browser: string;
  os: string;
  cpu_arch: string;
  gpu_summary: string;
  webgpu: number;
  subgroups: number;
  colo: string;
  country: string;
  http_proto: string;
  ttfb_ms: number;
  cold_boot_ms: number;
  wasm_us: number;
  loaf_count: number;
  payload_json: string;
};

const ACTIVE_TTL_MS = 90_000;
const MAX_SESSIONS = 500;
const MAX_EVENTS = 1000;

function s(v: unknown, max = 128): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}
function n(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

export class TelemetryHub extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS sessions (
          sid TEXT PRIMARY KEY,
          first_seen INTEGER NOT NULL,
          last_seen INTEGER NOT NULL,
          active INTEGER NOT NULL,
          event_count INTEGER NOT NULL,
          resize_count INTEGER NOT NULL,
          path TEXT NOT NULL,
          vw INTEGER NOT NULL,
          vh INTEGER NOT NULL,
          dpr REAL NOT NULL,
          hz REAL NOT NULL,
          form_factor TEXT NOT NULL,
          browser TEXT NOT NULL,
          os TEXT NOT NULL,
          cpu_arch TEXT NOT NULL,
          gpu_summary TEXT NOT NULL,
          webgpu INTEGER NOT NULL,
          subgroups INTEGER NOT NULL,
          colo TEXT NOT NULL,
          country TEXT NOT NULL,
          http_proto TEXT NOT NULL,
          ttfb_ms REAL NOT NULL,
          cold_boot_ms REAL NOT NULL,
          wasm_us REAL NOT NULL,
          loaf_count INTEGER NOT NULL,
          payload_json TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS telemetry_events (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          ts INTEGER NOT NULL,
          sid TEXT NOT NULL,
          kind TEXT NOT NULL,
          vw INTEGER NOT NULL,
          vh INTEGER NOT NULL,
          dpr REAL NOT NULL,
          hz REAL NOT NULL,
          browser TEXT NOT NULL,
          colo TEXT NOT NULL,
          summary TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS kv_state (
          k TEXT PRIMARY KEY,
          v TEXT NOT NULL
        );
      `);
      this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    });
  }

  async recordBuild(build: BuildSnapshot): Promise<{ ok: true }> {
    this.ctx.storage.sql.exec(
      `INSERT INTO kv_state (k, v) VALUES ('latest_build', ?)
       ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
      JSON.stringify(build)
    );
    const viewers = this.ctx.getWebSockets();
    if (viewers.length > 0) {
      const frame = JSON.stringify({ type: 'build', now: Date.now(), build });
      for (const ws of viewers) {
        try {
          ws.send(frame);
        } catch (_) {
          try { ws.close(1011, 'send_failed'); } catch (_) {}
        }
      }
    }
    return { ok: true };
  }

  private readLatestBuild(): BuildSnapshot | null {
    const row = this.ctx.storage.sql
      .exec<{ v: string }>("SELECT v FROM kv_state WHERE k = 'latest_build'")
      .toArray()[0];
    if (!row) return null;
    try {
      return JSON.parse(row.v) as BuildSnapshot;
    } catch (_) {
      return null;
    }
  }

  async record(
    client: ClientTelemetryPayload,
    edge: EdgeContext
  ): Promise<{ ok: true; sid: string }> {
    const now = Date.now();
    const sid = s(client.sid, 64).replace(/[^a-zA-Z0-9_-]/g, '') || crypto.randomUUID();
    const kind = s(client.kind, 16) || 'boot';

    const existing = this.ctx.storage.sql
      .exec<StoredSessionRow>('SELECT * FROM sessions WHERE sid = ?', sid)
      .toArray()[0];

    let mergedClient: Record<string, unknown> = {};
    if (existing) {
      try {
        const parsed = JSON.parse(existing.payload_json) as { client?: Record<string, unknown> };
        if (parsed.client) mergedClient = { ...parsed.client };
      } catch (_) {}
    }
    for (const [k, v] of Object.entries(client)) {
      if (v !== undefined && v !== null && v !== '') {
        mergedClient[k] = v;
      }
    }

    const vw = Math.round(n(mergedClient.vw));
    const vh = Math.round(n(mergedClient.vh));
    const dpr = n(mergedClient.dpr) || 1;
    const hz = n(mergedClient.hz);
    const formFactor = s(mergedClient.formFactor, 24) || 'unknown';
    const bName = s(mergedClient.browser, 48) || 'Unknown';
    const bVer = s(mergedClient.browserVersion, 32);
    const browser = bVer ? `${bName} ${bVer}` : bName;
    const osName = s(mergedClient.os, 40) || s(edge.chPlatform, 40) || 'Unknown';
    const osVer = s(mergedClient.osVersion, 32) || s(edge.chPlatformVersion, 32);
    const os = osVer ? `${osName} ${osVer}` : osName;
    const arch = s(mergedClient.cpuArch, 24) || s(edge.chArch, 24) || '';
    const bits = s(mergedClient.bitness, 8) || s(edge.chBitness, 8) || '';
    const cpuArch = arch && bits ? `${arch}-${bits}` : arch || 'unknown';

    const gpuSummary =
      s(mergedClient.glRenderer, 140) ||
      [s(mergedClient.gpuVendor, 32), s(mergedClient.gpuArch, 32), s(mergedClient.gpuDesc, 64)]
        .filter(Boolean)
        .join(' / ') ||
      'none';

    const webgpu = mergedClient.webgpu ? 1 : 0;
    const subgroups = mergedClient.gpuSubgroups ? 1 : 0;
    const active = kind === 'leave' ? 0 : 1;
    const firstSeen = existing ? existing.first_seen : now;
    const eventCount = (existing ? existing.event_count : 0) + 1;
    const resizeCount = (existing ? existing.resize_count : 0) + (kind === 'resize' ? 1 : 0);
    const pathStr = s(mergedClient.path, 128) || '/';

    const fullPayload = JSON.stringify({ client: mergedClient, edge });

    this.ctx.storage.sql.exec(
      `INSERT INTO sessions (
        sid, first_seen, last_seen, active, event_count, resize_count, path,
        vw, vh, dpr, hz, form_factor, browser, os, cpu_arch, gpu_summary,
        webgpu, subgroups, colo, country, http_proto, ttfb_ms, cold_boot_ms,
        wasm_us, loaf_count, payload_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(sid) DO UPDATE SET
        last_seen = excluded.last_seen,
        active = excluded.active,
        event_count = excluded.event_count,
        resize_count = excluded.resize_count,
        path = excluded.path,
        vw = excluded.vw,
        vh = excluded.vh,
        dpr = excluded.dpr,
        hz = excluded.hz,
        form_factor = excluded.form_factor,
        browser = excluded.browser,
        os = excluded.os,
        cpu_arch = excluded.cpu_arch,
        gpu_summary = excluded.gpu_summary,
        webgpu = excluded.webgpu,
        subgroups = excluded.subgroups,
        colo = excluded.colo,
        country = excluded.country,
        http_proto = excluded.http_proto,
        ttfb_ms = excluded.ttfb_ms,
        cold_boot_ms = excluded.cold_boot_ms,
        wasm_us = excluded.wasm_us,
        loaf_count = excluded.loaf_count,
        payload_json = excluded.payload_json`,
      sid,
      firstSeen,
      now,
      active,
      eventCount,
      resizeCount,
      pathStr,
      vw,
      vh,
      dpr,
      hz,
      formFactor,
      browser,
      os,
      cpuArch,
      gpuSummary,
      webgpu,
      subgroups,
      edge.colo,
      edge.country,
      edge.httpProtocol,
      n(mergedClient.ttfbMs),
      n(mergedClient.coldBootMs),
      n(mergedClient.wasmSearchUs),
      Math.round(n(mergedClient.loafCount)),
      fullPayload
    );

    const summary =
      kind === 'resize'
        ? `viewport -> ${vw}x${vh} @${dpr}x (${formFactor})`
        : kind === 'gpu'
          ? `gpu=${gpuSummary.slice(0, 64)} webgpu=${webgpu ? 'yes' : 'no'} subgroups=${subgroups ? 'yes' : 'no'}`
          : kind === 'vitals'
            ? `fcp=${n(mergedClient.fcpMs).toFixed(0)}ms lcp=${n(mergedClient.lcpMs).toFixed(0)}ms cls=${n(mergedClient.cls).toFixed(3)} loaf=${Math.round(n(mergedClient.loafCount))}`
            : kind === 'leave'
              ? `session closed (${eventCount} events, ${resizeCount} resizes)`
              : `${browser} · ${os} · ${vw}x${vh}@${dpr}x · ${hz ? `${hz}Hz` : '?Hz'} · ${edge.colo}/${edge.httpProtocol}`;

    const evRow = this.ctx.storage.sql
      .exec<{ seq: number }>(
        'INSERT INTO telemetry_events (ts, sid, kind, vw, vh, dpr, hz, browser, colo, summary) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING seq',
        now,
        sid,
        kind,
        vw,
        vh,
        dpr,
        hz,
        browser,
        edge.colo,
        summary
      )
      .one();

    // Prune bounded SQLite tables
    if (evRow.seq > MAX_EVENTS) {
      this.ctx.storage.sql.exec('DELETE FROM telemetry_events WHERE seq <= ?', evRow.seq - MAX_EVENTS);
    }
    const cnt = this.ctx.storage.sql.exec<{ c: number }>('SELECT COUNT(*) AS c FROM sessions').one().c;
    if (cnt > MAX_SESSIONS) {
      this.ctx.storage.sql.exec(
        'DELETE FROM sessions WHERE sid IN (SELECT sid FROM sessions ORDER BY last_seen ASC LIMIT ?)',
        cnt - MAX_SESSIONS
      );
    }

    // Broadcast live delta to all connected /analytics dashboards
    const viewers = this.ctx.getWebSockets();
    if (viewers.length > 0) {
      const updatedSession = this.ctx.storage.sql
        .exec<StoredSessionRow>('SELECT * FROM sessions WHERE sid = ?', sid)
        .one();
      const frame = JSON.stringify({
        type: 'update',
        now,
        session: this.formatSession(updatedSession, now),
        event: { seq: evRow.seq, ts: now, sid, kind, vw, vh, dpr, hz, browser, colo: edge.colo, summary },
      });
      for (const ws of viewers) {
        try {
          ws.send(frame);
        } catch (_) {
          try {
            ws.close(1011, 'send_failed');
          } catch (_) {}
        }
      }
    }

    return { ok: true, sid };
  }

  private formatSession(r: StoredSessionRow, now: number) {
    let detail: unknown = null;
    try {
      detail = JSON.parse(r.payload_json);
    } catch (_) {}
    const isLive = r.active === 1 && now - r.last_seen < ACTIVE_TTL_MS;
    return {
      sid: r.sid,
      first_seen: r.first_seen,
      last_seen: r.last_seen,
      live: isLive,
      event_count: r.event_count,
      resize_count: r.resize_count,
      path: r.path,
      vw: r.vw,
      vh: r.vh,
      dpr: r.dpr,
      hz: r.hz,
      form_factor: r.form_factor,
      browser: r.browser,
      os: r.os,
      cpu_arch: r.cpu_arch,
      gpu_summary: r.gpu_summary,
      webgpu: r.webgpu === 1,
      subgroups: r.subgroups === 1,
      colo: r.colo,
      country: r.country,
      http_proto: r.http_proto,
      ttfb_ms: r.ttfb_ms,
      cold_boot_ms: r.cold_boot_ms,
      wasm_us: r.wasm_us,
      loaf_count: r.loaf_count,
      detail,
    };
  }

  async getSnapshot() {
    const now = Date.now();
    const rows = this.ctx.storage.sql
      .exec<StoredSessionRow>('SELECT * FROM sessions ORDER BY last_seen DESC LIMIT 120')
      .toArray();
    const events = this.ctx.storage.sql
      .exec<{
        seq: number;
        ts: number;
        sid: string;
        kind: string;
        vw: number;
        vh: number;
        dpr: number;
        hz: number;
        browser: string;
        colo: string;
        summary: string;
      }>('SELECT * FROM telemetry_events ORDER BY seq DESC LIMIT 80')
      .toArray();

    const sessions = rows.map((r) => this.formatSession(r, now));
    const activeCount = sessions.filter((x) => x.live).length;

    const tally = (fn: (x: (typeof sessions)[number]) => string) => {
      const m = new Map<string, number>();
      for (const sItem of sessions) {
        const key = fn(sItem) || 'unknown';
        m.set(key, (m.get(key) || 0) + 1);
      }
      return [...m.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12)
        .map(([label, count]) => ({ label, count }));
    };

    const med = (vals: number[]) => {
      const clean = vals.filter((v) => v > 0).sort((a, b) => a - b);
      return clean.length ? +clean[Math.floor(clean.length / 2)].toFixed(2) : 0;
    };

    const total = sessions.length || 1;
    return {
      now,
      dashboard_viewers: this.ctx.getWebSockets().length,
      totals: {
        active_sessions: activeCount,
        total_sessions: sessions.length,
        total_events: this.ctx.storage.sql
          .exec<{ c: number }>('SELECT COALESCE(MAX(seq), 0) AS c FROM telemetry_events')
          .one().c,
        median_ttfb_ms: med(sessions.map((x) => x.ttfb_ms)),
        median_boot_ms: med(sessions.map((x) => x.cold_boot_ms)),
        median_wasm_us: med(sessions.map((x) => x.wasm_us)),
        http3_pct: Math.round((100 * sessions.filter((x) => x.http_proto === 'HTTP/3').length) / total),
        webgpu_pct: Math.round((100 * sessions.filter((x) => x.webgpu).length) / total),
        high_hz_pct: Math.round((100 * sessions.filter((x) => x.hz >= 100).length) / total),
      },
      breakdowns: {
        browsers: tally((x) => x.browser),
        os: tally((x) => x.os),
        form_factors: tally((x) => x.form_factor),
        gpus: tally((x) => x.gpu_summary),
        colos: tally((x) => `${x.colo} (${x.country})`),
        protocols: tally((x) => x.http_proto),
        refresh_rates: tally((x) => (x.hz >= 200 ? '240Hz+' : x.hz >= 100 ? '120-165Hz' : x.hz > 0 ? '60Hz' : 'unmeasured')),
      },
      sessions,
      events,
      build: this.readLatestBuild(),
    };
  }

  async fetch(request: Request): Promise<Response> {
    const upgrade = request.headers.get('Upgrade');
    if (!upgrade || upgrade.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    const snap = await this.getSnapshot();
    server.send(JSON.stringify({ type: 'snapshot', ...snap }));
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(): void {}
  webSocketClose(ws: WebSocket, code: number, reason: string): void {
    try { ws.close(code, reason); } catch (_) {}
  }
  webSocketError(ws: WebSocket): void {
    try { ws.close(1011, 'err'); } catch (_) {}
  }
}
