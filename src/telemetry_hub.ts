import { DurableObject } from 'cloudflare:workers';
import {
  classifyTelemetryActor,
  type ActorClass,
  type ActorClassification,
  type ActorTelemetryInput,
  type AgentKind,
} from './actor_classify';
import { crc32HexWasm, quantilesWasm } from './edge_wasm';
import {
  applySessionDelta,
  createSessionAggState,
  finalizeSessionAgg,
  type ActiveCohortCounts,
  type SessionAggState,
  type SessionScalarRow,
} from './session_agg';
import { downsampleBuildSamplesForWire } from './build_wire';
import { describeVisitor, parseOwnRules, visitEvent, VisitFacts, type OwnRules, type StoredVisitEvent, type Visitor, type VisitorRecord } from './visits';
import type {
  ArchiveChunkMeta,
  ArchiveManifest,
  BuildDelta,
  BuildSnapshot,
} from './live_trace_room';

export {
  classifyTelemetryActor,
  type ActorClass,
  type ActorClassification,
  type ActorTelemetryInput,
  type AgentKind,
};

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
  // Agent & protocol discovery signals
  rawUa?: string;
  accept?: string;
  signatureAgent?: string;
  hasWebBotAuth?: boolean;
  mcpProtocol?: string;
  secFetchMode?: string;
  secFetchSite?: string;
  verifiedBotCategory?: string;
  accessMode?: 'browser-js' | 'edge-http' | 'mcp' | 'websocket';
}

export interface ClientTelemetryPayload {
  sid: string;
  kind: 'boot' | 'resize' | 'gpu' | 'vitals' | 'heartbeat' | 'leave' | 'agent_req';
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
  // Agent / Automation / WebMCP signals
  webdriver?: boolean;
  webmcp?: boolean;
  automationHints?: string[];
  httpMethod?: string;
  endpoints?: string[];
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
  as_org: string;
  is_bot: number;
  actor_class?: string;
  agent_name?: string;
  agent_vendor?: string;
  agent_kind?: string;
};

export type StoredTelemetryEvent = {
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
  source?: string;
  payload_json?: string;
};

export interface HistoricalTelemetryBackfillRow {
  ts: number;
  sid: string;
  kind: string;
  vw: number;
  vh: number;
  dpr: number;
  hz: number;
  browser: string;
  os?: string;
  cpu_arch?: string;
  form_factor?: string;
  gpu_summary?: string;
  webgpu?: number;
  subgroups?: number;
  colo: string;
  country?: string;
  http_proto?: string;
  ttfb_ms?: number;
  cold_boot_ms?: number;
  wasm_us?: number;
  loaf_count?: number;
  summary: string;
  payload_json?: string;
}

export interface SessionDetail {
  client?: ClientTelemetryPayload;
  edge?: EdgeContext;
}

export interface FormattedSession {
  sid: string;
  first_seen: number;
  last_seen: number;
  live: boolean;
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
  webgpu: boolean;
  subgroups: boolean;
  colo: string;
  country: string;
  http_proto: string;
  ttfb_ms: number;
  cold_boot_ms: number;
  wasm_us: number;
  loaf_count: number;
  is_bot: boolean;
  actor_class: ActorClass;
  agent_name: string;
  agent_vendor: string;
  agent_kind: AgentKind;
  agent_verified: boolean;
  agent_signals: string[];
  endpoints: string[];
  detail: SessionDetail | null;
}

const ACTIVE_TTL_MS = 90_000;
const ARCHIVE_CHUNK_SIZE = 500;
const MAX_CHUNKS_PER_SYNC = 25;
const ROLLUP_BATCH_CHUNKS = 20; // 20 x 500 = 10,000 events per R2 super-chunk
const MAX_ROLLUP_BYTES = 8 * 1024 * 1024;
const MAX_ROLLUPS_PER_SYNC = 2;
const SNAPSHOT_INITIAL_EVENTS = 300;
const SNAPSHOT_INITIAL_SESSIONS = 500;
const AGG_CACHE_TTL_MS = 15_000;
const SESSION_AGG_SCAN_CEILING = 25_000;
const SESSION_AGG_BATCH_SIZE = 4_000;
const BUILD_CACHE_COMPACT_TRIGGER = 900;

export function isBotTelemetrySession(info: ActorTelemetryInput): boolean {
  return classifyTelemetryActor(info).is_bot;
}

function s(v: unknown, max = 512): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}
function n(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}
function padSeq(v: number): string {
  return String(Math.max(0, Math.floor(v))).padStart(8, '0');
}

interface HubCounters {
  first_seq: number;
  latest_seq: number;
  total_events: number;
  first_ts: number;
  total_sessions: number;
  archived_up_to_seq?: number;
}

type TelemetryArchiveSyncResult = {
  chunks_written: number;
  archived_up_to_seq: number;
  total_events: number;
  total_sessions: number;
};

/** The parts of a stored session that say who the visitor is. */
function visitorRecord(s: StoredSessionRow): VisitorRecord {
  let detail: SessionDetail | null = null;
  try {
    detail = JSON.parse(s.payload_json) as SessionDetail;
  } catch (_) {}
  return {
    client: detail?.client,
    edge: detail?.edge,
    actorClass: s.actor_class || (s.is_bot === 1 ? 'bot' : 'human'),
    browser: s.browser || '',
    os: s.os || '',
    gpu: s.gpu_summary || '',
    durationMs: s.last_seen - s.first_seen,
  };
}

export class TelemetryHub extends DurableObject<Env> {
  private counters: HubCounters = {
    first_seq: 0,
    latest_seq: 0,
    total_events: 0,
    first_ts: 0,
    total_sessions: 0,
    archived_up_to_seq: 0,
  };
  private visitFacts: VisitFacts | null = null;
  private latestBuildCache: BuildSnapshot | null = null;
  private latestBuildLoaded = false;
  private latestBuildFlushedAt = 0;
  private archiveInFlight: Promise<TelemetryArchiveSyncResult> | null = null;
  private sessionAgg: SessionAggState | null = null;
  private aggCache: {
    at: number;
    scalarCount: number;
    allAgg: Record<string, unknown>;
    humanAgg: Record<string, unknown>;
    agentAgg: Record<string, unknown>;
    botAgg: Record<string, unknown>;
  } | null = null;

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
          payload_json TEXT NOT NULL,
          as_org TEXT NOT NULL DEFAULT '',
          is_bot INTEGER NOT NULL DEFAULT 0,
          actor_class TEXT NOT NULL DEFAULT 'human',
          agent_name TEXT NOT NULL DEFAULT '',
          agent_vendor TEXT NOT NULL DEFAULT '',
          agent_kind TEXT NOT NULL DEFAULT ''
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
      // Safe non-destructive migration: add full per-event lossless payload_json & source columns
      const cols = this.ctx.storage.sql
        .exec<{ name: string }>('PRAGMA table_info(telemetry_events)')
        .toArray()
        .map((c) => c.name);
      if (!cols.includes('payload_json')) {
        this.ctx.storage.sql.exec(
          "ALTER TABLE telemetry_events ADD COLUMN payload_json TEXT NOT NULL DEFAULT ''"
        );
      }
      if (!cols.includes('source')) {
        this.ctx.storage.sql.exec(
          "ALTER TABLE telemetry_events ADD COLUMN source TEXT NOT NULL DEFAULT 'live'"
        );
      }
      // Safe non-destructive migration: lightweight scalar bot/org columns on sessions
      const sessCols = this.ctx.storage.sql
        .exec<{ name: string }>('PRAGMA table_info(sessions)')
        .toArray()
        .map((c) => c.name);
      if (!sessCols.includes('as_org')) {
        this.ctx.storage.sql.exec("ALTER TABLE sessions ADD COLUMN as_org TEXT NOT NULL DEFAULT ''");
      }
      if (!sessCols.includes('is_bot')) {
        this.ctx.storage.sql.exec('ALTER TABLE sessions ADD COLUMN is_bot INTEGER NOT NULL DEFAULT 0');
      }
      if (!sessCols.includes('actor_class')) {
        this.ctx.storage.sql.exec("ALTER TABLE sessions ADD COLUMN actor_class TEXT NOT NULL DEFAULT 'human'");
      }
      if (!sessCols.includes('agent_name')) {
        this.ctx.storage.sql.exec("ALTER TABLE sessions ADD COLUMN agent_name TEXT NOT NULL DEFAULT ''");
      }
      if (!sessCols.includes('agent_vendor')) {
        this.ctx.storage.sql.exec("ALTER TABLE sessions ADD COLUMN agent_vendor TEXT NOT NULL DEFAULT ''");
      }
      if (!sessCols.includes('agent_kind')) {
        this.ctx.storage.sql.exec("ALTER TABLE sessions ADD COLUMN agent_kind TEXT NOT NULL DEFAULT ''");
      }
      this.ctx.storage.sql.exec(`
        CREATE INDEX IF NOT EXISTS idx_tel_events_ts ON telemetry_events(ts);
        CREATE INDEX IF NOT EXISTS idx_tel_events_sid ON telemetry_events(sid);
        CREATE INDEX IF NOT EXISTS idx_sessions_last_seen ON sessions(last_seen DESC);
        CREATE INDEX IF NOT EXISTS idx_sessions_sync_cursor ON sessions(last_seen ASC, sid ASC);
        CREATE INDEX IF NOT EXISTS idx_sessions_nonhuman ON sessions(last_seen DESC) WHERE actor_class IN ('agent', 'bot') OR is_bot = 1;
      `);
      // One-time backfill of as_org, is_bot & structured actor/agent identity for existing sessions
      const agentBackfillDone = this.ctx.storage.sql
        .exec<{ v: string }>("SELECT v FROM kv_state WHERE k = 'sessions_agent_backfill_v1'")
        .toArray()[0];
      if (!agentBackfillDone) {
        const existingSess = this.ctx.storage.sql
          .exec<{
            sid: string;
            path: string;
            browser: string;
            gpu_summary: string;
            webgpu: number;
            payload_json: string;
          }>('SELECT sid, path, browser, gpu_summary, webgpu, payload_json FROM sessions')
          .toArray();
        for (const r of existingSess) {
          let detail: SessionDetail | null = null;
          try {
            detail = JSON.parse(r.payload_json) as SessionDetail;
          } catch (_) {}
          const asOrg = s(detail?.edge?.asOrg, 128);
          const actor = classifyTelemetryActor({
            browser: r.browser,
            gpu_summary: r.gpu_summary,
            webgpu: r.webgpu,
            as_org: asOrg,
            ua: s(detail?.client?.ua || detail?.edge?.rawUa, 256),
            accept: s(detail?.edge?.accept, 256),
            signature_agent: s(detail?.edge?.signatureAgent, 128),
            has_web_bot_auth: Boolean(detail?.edge?.hasWebBotAuth),
            mcp_protocol: s(detail?.edge?.mcpProtocol, 64),
            verified_bot_category: s(detail?.edge?.verifiedBotCategory, 64),
            path: r.path || s(detail?.client?.path, 256),
            access_mode: s(detail?.edge?.accessMode, 32),
            webdriver: Boolean(detail?.client?.webdriver),
            webmcp: Boolean(detail?.client?.webmcp),
            automation_hints: detail?.client?.automationHints,
          });
          this.ctx.storage.sql.exec(
            'UPDATE sessions SET as_org = ?, is_bot = ?, actor_class = ?, agent_name = ?, agent_vendor = ?, agent_kind = ? WHERE sid = ?',
            asOrg,
            actor.is_bot ? 1 : 0,
            actor.actor_class,
            actor.agent_name,
            actor.agent_vendor,
            actor.agent_kind,
            r.sid
          );
        }
        this.ctx.storage.sql.exec(
          `INSERT INTO kv_state (k, v) VALUES ('sessions_agent_backfill_v1', ?)
           ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
          JSON.stringify({ applied_at: Date.now(), scanned: existingSess.length })
        );
      }
      // Hydrate or one-time bootstrap O(1) counters in kv_state so hot paths NEVER run SELECT COUNT(*)
      const cRow = this.ctx.storage.sql
        .exec<{ v: string }>("SELECT v FROM kv_state WHERE k = 'hub_counters_v1'")
        .toArray()[0];
      let hydrated = false;
      if (cRow) {
        try {
          const parsed = JSON.parse(cRow.v) as Partial<HubCounters>;
          if (typeof parsed.total_events === 'number' && typeof parsed.total_sessions === 'number') {
            const hasArchivedScalar = typeof parsed.archived_up_to_seq === 'number';
            this.counters = {
              first_seq: parsed.first_seq || 0,
              latest_seq: parsed.latest_seq || 0,
              total_events: parsed.total_events || 0,
              first_ts: parsed.first_ts || 0,
              total_sessions: parsed.total_sessions || 0,
              archived_up_to_seq: hasArchivedScalar
                ? parsed.archived_up_to_seq
                : this.readManifestArchivedUpTo(),
            };
            if (!hasArchivedScalar) {
              this.persistCounters();
            }
            hydrated = true;
          }
        } catch (_) {}
      }
      if (!hydrated) {
        this.recomputeAndPersistCounters();
      }
      this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    });
  }

  private readManifestArchivedUpTo(): number {
    const mRow = this.ctx.storage.sql
      .exec<{ v: string }>("SELECT v FROM kv_state WHERE k = 'telemetry_archive_manifest'")
      .toArray()[0];
    if (!mRow) return 0;
    try {
      return (JSON.parse(mRow.v) as ArchiveManifest).archived_up_to_seq || 0;
    } catch (_) {
      return 0;
    }
  }

  private persistSessionAgg(): void {
    if (!this.sessionAgg) return;
    this.ctx.storage.sql.exec(
      `INSERT INTO kv_state (k, v) VALUES ('hub_session_agg_v1', ?)
       ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
      JSON.stringify(this.sessionAgg)
    );
  }

  private invalidateSessionAgg(): void {
    this.sessionAgg = null;
    this.ctx.storage.sql.exec(
      `INSERT INTO kv_state (k, v) VALUES ('hub_session_agg_v1', '{"v":0}')
       ON CONFLICT(k) DO UPDATE SET v = excluded.v`
    );
  }

  private ensureSessionAgg(): SessionAggState {
    if (this.sessionAgg && this.sessionAgg.all.count === this.counters.total_sessions) {
      return this.sessionAgg;
    }
    if (!this.sessionAgg) {
      const row = this.ctx.storage.sql
        .exec<{ v: string }>("SELECT v FROM kv_state WHERE k = 'hub_session_agg_v1'")
        .toArray()[0];
      if (row) {
        try {
          const parsed = JSON.parse(row.v) as Partial<SessionAggState>;
          if (parsed && parsed.v === 1 && parsed.all && parsed.all.count === this.counters.total_sessions) {
            this.sessionAgg = parsed as SessionAggState;
            return this.sessionAgg;
          }
        } catch (_) {}
      }
    }
    // One-time bounded keyset seed of O(1) incremental session cohort & breakdown counters (mcp_tools: included)
    const fresh = createSessionAggState();
    const colsSql =
      'SELECT sid, last_seen, active, event_count, hz, form_factor, browser, os, cpu_arch, gpu_summary, webgpu, colo, country, http_proto, ttfb_ms, cold_boot_ms, wasm_us, as_org, is_bot, actor_class, agent_name, agent_vendor, agent_kind, path FROM sessions';
    let curTs = 0;
    let curSid = '';
    while (true) {
      const batch = this.ctx.storage.sql
        .exec<SessionScalarRow>(
          `${colsSql} WHERE last_seen > ? OR (last_seen = ? AND sid > ?) ORDER BY last_seen ASC, sid ASC LIMIT ?`,
          curTs,
          curTs,
          curSid,
          SESSION_AGG_BATCH_SIZE
        )
        .toArray();
      if (!batch.length) break;
      for (let i = 0; i < batch.length; i++) {
        applySessionDelta(fresh, null, batch[i]);
      }
      const last = batch[batch.length - 1];
      curTs = last.last_seen;
      curSid = last.sid;
      if (batch.length < SESSION_AGG_BATCH_SIZE) break;
    }
    if (fresh.all.count > SESSION_AGG_SCAN_CEILING) {
      this.ctx.waitUntil(this.syncArchiveToR2(false).catch(() => {}));
    }
    this.sessionAgg = fresh;
    this.persistSessionAgg();
    return fresh;
  }

  private persistCounters(): void {
    this.ctx.storage.sql.exec(
      `INSERT INTO kv_state (k, v) VALUES ('hub_counters_v1', ?)
       ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
      JSON.stringify(this.counters)
    );
  }

  private recomputeAndPersistCounters(): HubCounters {
    const ev = this.ctx.storage.sql
      .exec<{ first_seq: number; latest_seq: number; total_events: number; first_ts: number }>(
        'SELECT COALESCE(MIN(seq), 0) AS first_seq, COALESCE(MAX(seq), 0) AS latest_seq, COUNT(*) AS total_events, COALESCE(MIN(ts), 0) AS first_ts FROM telemetry_events'
      )
      .one();
    const sess = this.ctx.storage.sql
      .exec<{ c: number }>('SELECT COUNT(*) AS c FROM sessions')
      .one().c;
    this.counters = {
      first_seq: ev.first_seq || 0,
      latest_seq: ev.latest_seq || 0,
      total_events: ev.total_events || 0,
      first_ts: ev.first_ts || 0,
      total_sessions: sess || 0,
      archived_up_to_seq: this.readManifestArchivedUpTo(),
    };
    this.persistCounters();
    return this.counters;
  }

  async recordBuild(build: BuildSnapshot): Promise<{ ok: true }> {
    const now = Date.now();
    const rawCount = Math.max(build.total_samples || 0, build.samples?.length || 0);
    const wired = Array.isArray(build.samples)
      ? downsampleBuildSamplesForWire(build.samples)
      : { samples: [], total: 0, downsampled: false };
    const safeBuild: BuildSnapshot = {
      ...build,
      samples: wired.samples,
      total_samples: Math.max(rawCount, wired.total),
      samples_downsampled: Boolean(build.samples_downsampled || wired.downsampled),
    };
    this.latestBuildCache = safeBuild;
    this.latestBuildLoaded = true;
    this.latestBuildFlushedAt = now;
    this.ctx.storage.sql.exec(
      `INSERT INTO kv_state (k, v) VALUES ('latest_build', ?)
       ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
      JSON.stringify(safeBuild)
    );
    const viewers = this.ctx.getWebSockets();
    if (viewers.length > 0) {
      const frame = JSON.stringify({ type: 'build', now, build: safeBuild });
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

  async recordBuildDelta(delta: BuildDelta): Promise<{ ok: true }> {
    const now = Date.now();
    const cur = this.readLatestBuild();
    if (cur && cur.run_id === delta.run_id) {
      cur.status = delta.status || cur.status;
      cur.target = delta.target || cur.target;
      cur.updated_at = delta.updated_at || cur.updated_at;
      cur.finished_at = delta.finished_at || cur.finished_at;
      if (delta.host) cur.host = { ...cur.host, ...delta.host };
      if (delta.summary) cur.summary = { ...cur.summary, ...delta.summary };
      if (delta.samples?.length) {
        cur.samples.push(...delta.samples);
        cur.total_samples = Math.max(cur.total_samples || 0, cur.samples.length) + (cur.samples_downsampled ? delta.samples.length : 0);
        if (cur.samples.length > BUILD_CACHE_COMPACT_TRIGGER) {
          // Compact the mirrored kv_state wire preview while LiveTraceRoom + R2 retain 100% raw samples forever
          const priorTotal = Math.max(cur.total_samples || 0, cur.samples.length);
          const wired = downsampleBuildSamplesForWire(cur.samples);
          cur.samples = wired.samples;
          cur.total_samples = priorTotal;
          cur.samples_downsampled = true;
        }
      }
      if (delta.modules?.length) cur.modules.push(...delta.modules);
      if (delta.tally) cur.tally = delta.tally;
      if (Array.isArray(cur.recent_runs)) {
        const rr = cur.recent_runs.find((r) => r.run_id === delta.run_id);
        if (rr) {
          rr.status = cur.status;
          rr.updated_at = cur.updated_at;
          rr.finished_at = cur.finished_at;
          rr.sample_count = Math.max(cur.total_samples || 0, cur.samples.length);
          rr.module_count = cur.modules.length;
          if (delta.tally) rr.tally = delta.tally;
          if (typeof delta.last_cpu_pct === 'number') rr.last_cpu_pct = delta.last_cpu_pct;
          if (typeof delta.last_ram_used_gb === 'number') rr.last_ram_used_gb = delta.last_ram_used_gb;
        }
      }
      this.latestBuildCache = cur;
      const shouldFlush =
        delta.status !== 'running' ||
        (Array.isArray(delta.modules) && delta.modules.length > 0) ||
        now - this.latestBuildFlushedAt >= 5000;
      if (shouldFlush) {
        this.latestBuildFlushedAt = now;
        this.ctx.storage.sql.exec(
          `INSERT INTO kv_state (k, v) VALUES ('latest_build', ?)
           ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
          JSON.stringify(cur)
        );
      }
    }
    const viewers = this.ctx.getWebSockets();
    if (viewers.length > 0) {
      const frame = JSON.stringify({ type: 'build_delta', now, build_delta: delta });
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
    if (this.latestBuildCache) return this.latestBuildCache;
    if (this.latestBuildLoaded) return null;
    this.latestBuildLoaded = true;
    const row = this.ctx.storage.sql
      .exec<{ v: string }>("SELECT v FROM kv_state WHERE k = 'latest_build'")
      .toArray()[0];
    if (!row) return null;
    try {
      const parsed = JSON.parse(row.v) as BuildSnapshot;
      if (Array.isArray(parsed?.samples) && parsed.samples.length > BUILD_CACHE_COMPACT_TRIGGER) {
        const priorTotal = Math.max(parsed.total_samples || 0, parsed.samples.length);
        const wired = downsampleBuildSamplesForWire(parsed.samples);
        parsed.samples = wired.samples;
        parsed.total_samples = priorTotal;
        parsed.samples_downsampled = true;
      }
      this.latestBuildCache = parsed;
      return this.latestBuildCache;
    } catch (_) {
      return null;
    }
  }

  async record(
    client: ClientTelemetryPayload,
    edge: EdgeContext
  ): Promise<{ ok: true; sid: string; seq: number; should_archive: boolean }> {
    const now = Date.now();
    const sid = s(client.sid, 64).replace(/[^a-zA-Z0-9_-]/g, '') || crypto.randomUUID();
    const kind = s(client.kind, 16) || 'boot';

    const existing = this.ctx.storage.sql
      .exec<StoredSessionRow>('SELECT * FROM sessions WHERE sid = ?', sid)
      .toArray()[0];

    // Lightweight idle keepalive: refresh active liveness timestamp without duplicating 0-delta rows
    if (kind === 'heartbeat' && existing) {
      this.ctx.storage.sql.exec(
        'UPDATE sessions SET last_seen = ?, active = 1 WHERE sid = ?',
        now,
        sid
      );
      return { ok: true, sid, seq: 0, should_archive: false };
    }

    let mergedClient: Record<string, unknown> = {};
    if (existing) {
      try {
        const parsed = JSON.parse(existing.payload_json) as { client?: Record<string, unknown> };
        if (parsed.client) mergedClient = { ...parsed.client };
      } catch (_) {}
    }
    const prevEndpoints = Array.isArray(mergedClient.endpoints)
      ? (mergedClient.endpoints as unknown[]).filter((x): x is string => typeof x === 'string')
      : [];
    for (const [k, v] of Object.entries(client)) {
      if (v !== undefined && v !== null && v !== '') {
        mergedClient[k] = v;
      }
    }

    const pathStr = s(mergedClient.path, 256) || '/';
    const endpointSet = new Set(prevEndpoints);
    if (pathStr) endpointSet.add(pathStr);
    if (Array.isArray(client.endpoints)) {
      for (const ep of client.endpoints) {
        if (typeof ep === 'string' && ep) endpointSet.add(ep.slice(0, 128));
      }
    }
    mergedClient.endpoints = Array.from(endpointSet).slice(-24);

    const vw = Math.round(n(mergedClient.vw));
    const vh = Math.round(n(mergedClient.vh));
    const dpr = n(mergedClient.dpr) || 1;
    const hz = n(mergedClient.hz);
    const rawFormFactor = s(mergedClient.formFactor, 24) || 'unknown';
    const bName = s(mergedClient.browser, 48) || 'Unknown';
    const bVer = s(mergedClient.browserVersion, 32);
    const rawBrowser = bVer ? `${bName} ${bVer}` : bName;
    const osName = s(mergedClient.os, 40) || s(edge.chPlatform, 40) || 'Unknown';
    const osVer = s(mergedClient.osVersion, 32) || s(edge.chPlatformVersion, 32);
    const rawOs = osVer ? `${osName} ${osVer}` : osName;
    const arch = s(mergedClient.cpuArch, 24) || s(edge.chArch, 24) || '';
    const bits = s(mergedClient.bitness, 8) || s(edge.chBitness, 8) || '';
    const cpuArch = arch && bits ? `${arch}-${bits}` : arch || 'unknown';

    const gpuSummary =
      s(mergedClient.glRenderer, 200) ||
      [s(mergedClient.gpuVendor, 48), s(mergedClient.gpuArch, 48), s(mergedClient.gpuDesc, 96)]
        .filter(Boolean)
        .join(' / ') ||
      'none';

    const webgpu = mergedClient.webgpu ? 1 : 0;
    const subgroups = mergedClient.gpuSubgroups ? 1 : 0;
    const active = kind === 'leave' ? 0 : 1;
    const firstSeen = existing ? existing.first_seen : now;
    const eventCount = (existing ? existing.event_count : 0) + 1;
    const resizeCount = (existing ? existing.resize_count : 0) + (kind === 'resize' ? 1 : 0);

    const asOrg = s(edge.asOrg, 128) || existing?.as_org || '';
    const actor = classifyTelemetryActor({
      browser: rawBrowser,
      gpu_summary: gpuSummary,
      webgpu,
      as_org: asOrg,
      ua: s(mergedClient.ua || edge.rawUa, 256),
      accept: s(edge.accept, 256),
      signature_agent: s(edge.signatureAgent, 128),
      has_web_bot_auth: Boolean(edge.hasWebBotAuth),
      mcp_protocol: s(edge.mcpProtocol, 64),
      verified_bot_category: s(edge.verifiedBotCategory, 64),
      path: pathStr,
      access_mode: s(edge.accessMode, 32),
      webdriver: Boolean(mergedClient.webdriver),
      webmcp: Boolean(mergedClient.webmcp),
      automation_hints: Array.isArray(mergedClient.automationHints)
        ? (mergedClient.automationHints as string[])
        : undefined,
    });
    const browser =
      kind === 'agent_req' && actor.agent_name
        ? actor.agent_name
        : rawBrowser === 'Unknown' && actor.agent_name
          ? actor.agent_name
          : rawBrowser;
    const os =
      kind === 'agent_req' && actor.agent_vendor
        ? actor.agent_vendor
        : rawOs === 'Unknown' && actor.agent_vendor
          ? actor.agent_vendor
          : rawOs;
    const formFactor =
      kind === 'agent_req'
        ? edge.accessMode === 'mcp'
          ? 'mcp'
          : 'agent-http'
        : rawFormFactor;

    const fullSessionPayload = JSON.stringify({ client: mergedClient, edge });
    const fullEventPayload = JSON.stringify({ client, edge });
    const isBot = actor.is_bot ? 1 : 0;

    this.ctx.storage.sql.exec(
      `INSERT INTO sessions (
        sid, first_seen, last_seen, active, event_count, resize_count, path,
        vw, vh, dpr, hz, form_factor, browser, os, cpu_arch, gpu_summary,
        webgpu, subgroups, colo, country, http_proto, ttfb_ms, cold_boot_ms,
        wasm_us, loaf_count, payload_json, as_org, is_bot,
        actor_class, agent_name, agent_vendor, agent_kind
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        payload_json = excluded.payload_json,
        as_org = excluded.as_org,
        is_bot = excluded.is_bot,
        actor_class = excluded.actor_class,
        agent_name = excluded.agent_name,
        agent_vendor = excluded.agent_vendor,
        agent_kind = excluded.agent_kind`,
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
      fullSessionPayload,
      asOrg,
      isBot,
      actor.actor_class,
      actor.agent_name,
      actor.agent_vendor,
      actor.agent_kind
    );

    const methodTag = s(client.httpMethod, 12) || 'GET';
    const acceptTag = s(edge.accept, 48).split(',')[0] || '';
    const summary =
      kind === 'agent_req'
        ? `${actor.agent_name || browser} [${actor.agent_kind || actor.actor_class}${actor.agent_verified ? ' ✓' : ''}] ${methodTag} ${pathStr}${acceptTag ? ` · ${acceptTag}` : ''} · ${edge.colo}/${edge.httpProtocol}`
        : kind === 'resize'
          ? `viewport -> ${vw}x${vh} @${dpr}x (${formFactor})`
          : kind === 'gpu'
            ? `gpu=${gpuSummary} webgpu=${webgpu ? 'yes' : 'no'} subgroups=${subgroups ? 'yes' : 'no'}`
            : kind === 'vitals'
              ? `fcp=${n(mergedClient.fcpMs).toFixed(0)}ms lcp=${n(mergedClient.lcpMs).toFixed(0)}ms cls=${n(mergedClient.cls).toFixed(3)} loaf=${Math.round(n(mergedClient.loafCount))}`
              : kind === 'leave'
                ? `session closed (${eventCount} events, ${resizeCount} resizes)`
                : `${browser} · ${os} · ${vw}x${vh}@${dpr}x · ${hz ? `${hz}Hz` : '?Hz'} · ${edge.colo}/${edge.httpProtocol}`;

    // Append-only forever: NEVER delete rows from `telemetry_events` or `sessions`!
    const evRow = this.ctx.storage.sql
      .exec<{ seq: number }>(
        "INSERT INTO telemetry_events (ts, sid, kind, vw, vh, dpr, hz, browser, colo, summary, payload_json, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live') RETURNING seq",
        now,
        sid,
        kind,
        vw,
        vh,
        dpr,
        hz,
        browser,
        edge.colo,
        summary,
        fullEventPayload
      )
      .one();

    // Maintain O(1) counters in kv_state (zero table scans on readBounds / getSessionsPage / syncArchiveToR2)
    this.counters.total_events += 1;
    this.counters.first_seq =
      this.counters.first_seq > 0 ? Math.min(this.counters.first_seq, evRow.seq) : evRow.seq;
    this.counters.latest_seq = Math.max(this.counters.latest_seq, evRow.seq);
    this.counters.first_ts =
      this.counters.first_ts > 0 ? Math.min(this.counters.first_ts, now) : now;
    if (!existing) {
      this.counters.total_sessions += 1;
    }
    this.persistCounters();
    // Maintain O(1) incremental session cohort & breakdown counters (zero full-table scan on getSnapshot)
    if (this.sessionAgg) {
      applySessionDelta(this.sessionAgg, existing || null, {
        sid,
        last_seen: now,
        active,
        event_count: eventCount,
        hz,
        form_factor: formFactor,
        browser,
        os,
        cpu_arch: cpuArch,
        gpu_summary: gpuSummary,
        webgpu,
        colo: edge.colo,
        country: edge.country,
        http_proto: edge.httpProtocol,
        ttfb_ms: n(mergedClient.ttfbMs),
        cold_boot_ms: n(mergedClient.coldBootMs),
        wasm_us: n(mergedClient.wasmSearchUs),
        as_org: asOrg,
        is_bot: isBot,
        actor_class: actor.actor_class,
        agent_name: actor.agent_name,
        agent_vendor: actor.agent_vendor,
        agent_kind: actor.agent_kind,
        path: pathStr,
      });
      this.persistSessionAgg();
    }
    this.aggCache = null;

    const archivedUpTo = this.counters.archived_up_to_seq || 0;
    const shouldArchive = evRow.seq - archivedUpTo >= ARCHIVE_CHUNK_SIZE;

    // Broadcast live delta to all connected telemetry dashboards
    const viewers = this.ctx.getWebSockets();
    if (viewers.length > 0) {
      const updatedSession = this.ctx.storage.sql
        .exec<StoredSessionRow>('SELECT * FROM sessions WHERE sid = ?', sid)
        .one();
      const frame = JSON.stringify({
        type: 'update',
        now,
        session: this.formatSession(updatedSession, now),
        event: {
          seq: evRow.seq,
          ts: now,
          sid,
          kind,
          vw,
          vh,
          dpr,
          hz,
          browser,
          colo: edge.colo,
          summary,
          source: 'live',
        },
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

    return { ok: true, sid, seq: evRow.seq, should_archive: shouldArchive };
  }

  /**
   * Idempotent day-1 backfill: restores historical rows exported from Workers Analytics Engine
   * that predate the earliest surviving row in DO SQLite (from before pruning was removed).
   * Assigns contiguous seq numbers 1..N strictly ordered by timestamp when possible, or rebuilds
   * the sequence order atomically without losing a single live row.
   */
  async backfillHistorical(rows: HistoricalTelemetryBackfillRow[]): Promise<{
    ok: true;
    inserted: number;
    skipped: number;
    first_seq: number;
    latest_seq: number;
    total_events: number;
    first_ts: number;
  }> {
    if (!Array.isArray(rows) || rows.length === 0) {
      const b = this.readBounds();
      return { ok: true, inserted: 0, skipped: 0, ...b };
    }

    const bounds = this.readBounds();
    // Deduplicate against already-stored rows using (sid, kind) within +-3s clock-skew window,
    // scoped to the incoming [minTs - 3000, maxTs + 3000] range via idx_tel_events_ts (zero full-table scan).
    let minInTs = Infinity;
    let maxInTs = -Infinity;
    for (const r of rows) {
      if (r && typeof r.ts === 'number' && Number.isFinite(r.ts) && r.ts > 0) {
        if (r.ts < minInTs) minInTs = r.ts;
        if (r.ts > maxInTs) maxInTs = r.ts;
      }
    }
    const existingBySidKind = new Map<string, number[]>();
    const existingRows =
      Number.isFinite(minInTs) && Number.isFinite(maxInTs)
        ? this.ctx.storage.sql
            .exec<{ ts: number; sid: string; kind: string }>(
              'SELECT ts, sid, kind FROM telemetry_events WHERE ts >= ? AND ts <= ?',
              Math.floor(minInTs) - 3000,
              Math.ceil(maxInTs) + 3000
            )
            .toArray()
        : [];
    for (const r of existingRows) {
      const k = `${r.sid}|${r.kind}`;
      let arr = existingBySidKind.get(k);
      if (!arr) {
        arr = [];
        existingBySidKind.set(k, arr);
      }
      arr.push(r.ts);
    }

    const toInsert: HistoricalTelemetryBackfillRow[] = [];
    let skipped = 0;
    const sortedInput = rows.slice().sort((a, b) => (a.ts || 0) - (b.ts || 0));
    for (const r of sortedInput) {
      if (!r || !r.ts || !r.sid) {
        skipped += 1;
        continue;
      }
      const k = `${r.sid}|${r.kind || 'boot'}`;
      const existingTimes = existingBySidKind.get(k);
      if (existingTimes && existingTimes.some((t) => Math.abs(t - r.ts) <= 3000)) {
        skipped += 1;
        continue;
      }
      toInsert.push(r);
    }

    if (toInsert.length > 0) {
      const freeLowSlots = bounds.first_seq > 1 ? bounds.first_seq - 1 : 0;
      const olderRows =
        bounds.first_ts > 0 ? toInsert.filter((r) => r.ts < bounds.first_ts) : toInsert;
      const newerRows =
        bounds.first_ts > 0 ? toInsert.filter((r) => r.ts >= bounds.first_ts) : [];

      const lowBatchCount = Math.min(olderRows.length, freeLowSlots);
      // Place historical rows older than first_ts into vacated low seq slots 1..lowBatchCount
      // so seq order matches exact chronological order back to day-1 event #1!
      for (let i = 0; i < lowBatchCount; i++) {
        const r = olderRows[i];
        const seq = i + 1;
        this.ctx.storage.sql.exec(
          `INSERT OR IGNORE INTO telemetry_events
            (seq, ts, sid, kind, vw, vh, dpr, hz, browser, colo, summary, payload_json, source)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ae_backfill')`,
          seq,
          Math.floor(r.ts),
          s(r.sid, 64),
          s(r.kind || 'boot', 16),
          Math.round(n(r.vw)),
          Math.round(n(r.vh)),
          n(r.dpr) || 1,
          n(r.hz),
          s(r.browser || 'Unknown', 96),
          s(r.colo || 'DEV', 16),
          s(r.summary || '', 512),
          r.payload_json || ''
        );
      }

      const overflowRows = olderRows.slice(lowBatchCount).concat(newerRows);
      for (const r of overflowRows) {
        this.ctx.storage.sql.exec(
          `INSERT INTO telemetry_events
            (ts, sid, kind, vw, vh, dpr, hz, browser, colo, summary, payload_json, source)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ae_backfill')`,
          Math.floor(r.ts),
          s(r.sid, 64),
          s(r.kind || 'boot', 16),
          Math.round(n(r.vw)),
          Math.round(n(r.vh)),
          n(r.dpr) || 1,
          n(r.hz),
          s(r.browser || 'Unknown', 96),
          s(r.colo || 'DEV', 16),
          s(r.summary || '', 512),
          r.payload_json || ''
        );
      }

      // Ensure every historical session ID exists in `sessions` (never overwriting richer live sessions)
      const histSessions = new Map<
        string,
        { firstTs: number; lastTs: number; count: number; resizes: number; latest: HistoricalTelemetryBackfillRow }
      >();
      for (const r of toInsert) {
        const sid = s(r.sid, 64);
        const cur = histSessions.get(sid);
        if (!cur) {
          histSessions.set(sid, {
            firstTs: Math.floor(r.ts),
            lastTs: Math.floor(r.ts),
            count: 1,
            resizes: r.kind === 'resize' ? 1 : 0,
            latest: r,
          });
        } else {
          if (r.ts < cur.firstTs) cur.firstTs = Math.floor(r.ts);
          if (r.ts >= cur.lastTs) {
            cur.lastTs = Math.floor(r.ts);
            cur.latest = r;
          }
          cur.count += 1;
          if (r.kind === 'resize') cur.resizes += 1;
        }
      }
      for (const [sid, agg] of histSessions.entries()) {
        const ex = this.ctx.storage.sql
          .exec<{ first_seen: number; event_count: number }>(
            'SELECT first_seen, event_count FROM sessions WHERE sid = ?',
            sid
          )
          .toArray()[0];
        if (ex) {
          if (agg.firstTs < ex.first_seen) {
            this.ctx.storage.sql.exec(
              'UPDATE sessions SET first_seen = ? WHERE sid = ?',
              agg.firstTs,
              sid
            );
          }
        } else {
          const r = agg.latest;
          const payloadStr =
            r.payload_json || JSON.stringify({ client: { sid, source: 'ae_backfill' }, edge: { colo: r.colo } });
          let histAsOrg = '';
          let histUa = '';
          try {
            const parsed = JSON.parse(payloadStr) as SessionDetail;
            histAsOrg = s(parsed?.edge?.asOrg, 128);
            histUa = s(parsed?.client?.ua, 256);
          } catch (_) {}
          const histBrowser = s(r.browser || 'Unknown', 96);
          const histGpu = s(r.gpu_summary || 'none', 200);
          const histWebGpu = r.webgpu ? 1 : 0;
          const histActor = classifyTelemetryActor({
            browser: histBrowser,
            gpu_summary: histGpu,
            webgpu: histWebGpu,
            as_org: histAsOrg,
            ua: histUa,
          });
          this.ctx.storage.sql.exec(
            `INSERT INTO sessions (
              sid, first_seen, last_seen, active, event_count, resize_count, path,
              vw, vh, dpr, hz, form_factor, browser, os, cpu_arch, gpu_summary,
              webgpu, subgroups, colo, country, http_proto, ttfb_ms, cold_boot_ms,
              wasm_us, loaf_count, payload_json, as_org, is_bot,
              actor_class, agent_name, agent_vendor, agent_kind
            ) VALUES (?, ?, ?, 0, ?, ?, '/', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            sid,
            agg.firstTs,
            agg.lastTs,
            agg.count,
            agg.resizes,
            Math.round(n(r.vw)),
            Math.round(n(r.vh)),
            n(r.dpr) || 1,
            n(r.hz),
            s(r.form_factor || 'unknown', 24),
            histBrowser,
            s(r.os || 'Unknown', 80),
            s(r.cpu_arch || 'unknown', 40),
            histGpu,
            histWebGpu,
            r.subgroups ? 1 : 0,
            s(r.colo || 'DEV', 16),
            s(r.country || 'XX', 16),
            s(r.http_proto || 'HTTP/3', 24),
            n(r.ttfb_ms),
            n(r.cold_boot_ms),
            n(r.wasm_us),
            Math.round(n(r.loaf_count)),
            payloadStr,
            histAsOrg,
            histActor.is_bot ? 1 : 0,
            histActor.actor_class,
            histActor.agent_name,
            histActor.agent_vendor,
            histActor.agent_kind
          );
        }
      }
      this.recomputeAndPersistCounters();
      this.invalidateSessionAgg();
      this.aggCache = null;
    }

    const updated = this.readBounds();
    return {
      ok: true,
      inserted: toInsert.length,
      skipped,
      ...updated,
    };
  }

  private readBounds() {
    return {
      first_seq: this.counters.first_seq,
      latest_seq: this.counters.latest_seq,
      total_events: this.counters.total_events,
      first_ts: this.counters.first_ts,
    };
  }

  async getEventsPage(opts: {
    before_seq?: number;
    after_seq?: number;
    limit?: number;
    include_payload?: boolean;
    query?: string;
  } = {}) {
    const bounds = this.readBounds();
    const lim = Math.max(1, Math.min(2000, Math.floor(opts.limit || 500)));
    const qFilter = typeof opts.query === 'string' ? opts.query.trim().toLowerCase() : '';
    const cols = opts.include_payload
      ? 'seq, ts, sid, kind, vw, vh, dpr, hz, browser, colo, summary, source, payload_json'
      : 'seq, ts, sid, kind, vw, vh, dpr, hz, browser, colo, summary, source';

    if (!qFilter) {
      let events: StoredTelemetryEvent[];
      if (typeof opts.before_seq === 'number' && opts.before_seq > 0) {
        events = this.ctx.storage.sql
          .exec<StoredTelemetryEvent>(
            `SELECT ${cols} FROM telemetry_events WHERE seq < ? ORDER BY seq DESC LIMIT ?`,
            Math.floor(opts.before_seq),
            lim
          )
          .toArray();
      } else if (typeof opts.after_seq === 'number' && opts.after_seq >= 0) {
        events = this.ctx.storage.sql
          .exec<StoredTelemetryEvent>(
            `SELECT ${cols} FROM telemetry_events WHERE seq > ? ORDER BY seq ASC LIMIT ?`,
            Math.floor(opts.after_seq),
            lim
          )
          .toArray();
      } else {
        events = this.ctx.storage.sql
          .exec<StoredTelemetryEvent>(
            `SELECT ${cols} FROM telemetry_events ORDER BY seq DESC LIMIT ?`,
            lim
          )
          .toArray();
      }

      let minSeqInPage = Infinity;
      let maxSeqInPage = 0;
      for (const e of events) {
        if (e.seq < minSeqInPage) minSeqInPage = e.seq;
        if (e.seq > maxSeqInPage) maxSeqInPage = e.seq;
      }

      return {
        ...bounds,
        has_more_before: events.length > 0 && bounds.first_seq > 0 && minSeqInPage > bounds.first_seq,
        has_more_after: events.length > 0 && bounds.latest_seq > 0 && maxSeqInPage < bounds.latest_seq,
        next_before_seq: Number.isFinite(minSeqInPage) ? minSeqInPage : 0,
        next_after_seq: maxSeqInPage,
        events,
      };
    }

    const SCAN_WINDOW = 5000;
    const isForward = !(typeof opts.before_seq === 'number' && opts.before_seq > 0) &&
      typeof opts.after_seq === 'number' && opts.after_seq >= 0;
    let rawWindow: StoredTelemetryEvent[];
    if (typeof opts.before_seq === 'number' && opts.before_seq > 0) {
      rawWindow = this.ctx.storage.sql
        .exec<StoredTelemetryEvent>(
          `SELECT ${cols} FROM telemetry_events WHERE seq < ? ORDER BY seq DESC LIMIT ?`,
          Math.floor(opts.before_seq),
          SCAN_WINDOW
        )
        .toArray();
    } else if (isForward) {
      rawWindow = this.ctx.storage.sql
        .exec<StoredTelemetryEvent>(
          `SELECT ${cols} FROM telemetry_events WHERE seq > ? ORDER BY seq ASC LIMIT ?`,
          Math.floor(opts.after_seq!),
          SCAN_WINDOW
        )
        .toArray();
    } else {
      rawWindow = this.ctx.storage.sql
        .exec<StoredTelemetryEvent>(
          `SELECT ${cols} FROM telemetry_events ORDER BY seq DESC LIMIT ?`,
          SCAN_WINDOW
        )
        .toArray();
    }

    let winMin = Infinity;
    let winMax = 0;
    const matched: StoredTelemetryEvent[] = [];
    for (const e of rawWindow) {
      if (e.seq < winMin) winMin = e.seq;
      if (e.seq > winMax) winMax = e.seq;
      const hay = `${e.kind || ''}\n${e.browser || ''}\n${e.colo || ''}\n${e.sid || ''}\n${e.source || ''}\n${e.summary || ''}`.toLowerCase();
      if (hay.includes(qFilter)) matched.push(e);
    }
    const events = matched.slice(0, lim);
    let minHit = Infinity;
    let maxHit = 0;
    for (const e of events) {
      if (e.seq < minHit) minHit = e.seq;
      if (e.seq > maxHit) maxHit = e.seq;
    }
    const windowFirstSeq = Number.isFinite(winMin) ? winMin : 0;
    const windowLastSeq = winMax;
    const nextBeforeSeq = !isForward && matched.length > lim && Number.isFinite(minHit) ? minHit : windowFirstSeq;
    const nextAfterSeq = isForward && matched.length > lim && maxHit > 0 ? maxHit : windowLastSeq;
    return {
      ...bounds,
      has_more_before:
        (matched.length > lim && !isForward) ||
        (windowFirstSeq > 0 && bounds.first_seq > 0 && nextBeforeSeq > bounds.first_seq),
      has_more_after:
        (matched.length > lim && isForward) ||
        (windowLastSeq > 0 && bounds.latest_seq > 0 && nextAfterSeq < bounds.latest_seq),
      next_before_seq: nextBeforeSeq,
      next_after_seq: nextAfterSeq,
      events,
      filtered: true,
      scanned_window: rawWindow.length,
    };
  }

  async getSessionsPage(opts: { limit?: number; offset?: number } = {}) {
    const now = Date.now();
    const lim = Math.max(1, Math.min(2000, Math.floor(opts.limit || 500)));
    const off = Math.max(0, Math.floor(opts.offset || 0));
    const total = this.counters.total_sessions;
    const rows = this.ctx.storage.sql
      .exec<StoredSessionRow>('SELECT * FROM sessions ORDER BY last_seen DESC LIMIT ? OFFSET ?', lim, off)
      .toArray();
    return {
      total_sessions: total,
      offset: off,
      has_more: off + rows.length < total,
      sessions: rows.map((r) => this.formatSession(r, now)),
    };
  }

  /**
   * The short view behind the telemetry feed: the events of a page in a few numbers each, and who sent them. Newest first
   * without `after_seq`. It reads what is stored and changes nothing.
   */
  async getVisitsPage(opts: { before_seq?: number; after_seq?: number; limit?: number } = {}) {
    const lim = Math.max(1, Math.min(2000, Math.floor(opts.limit || 1500)));
    const isForward = typeof opts.after_seq === 'number' && opts.after_seq > 0;
    const edge = Math.floor(isForward ? opts.after_seq! : opts.before_seq || Number.MAX_SAFE_INTEGER);
    const rows = this.ctx.storage.sql
      .exec<StoredVisitEvent & { sid: string }>(
        // The first thousand live events have only their summary.
        `SELECT seq, ts, sid, kind, summary, json_extract(payload, '$.client.path') AS path,
          json_extract(payload, '$.client.cls') AS cls, json_extract(payload, '$.client.fcpMs') AS fcp
        FROM (SELECT *, CASE WHEN json_valid(payload_json) THEN payload_json END AS payload FROM telemetry_events) WHERE seq ${isForward ? '>' : '<'} ? ORDER BY seq ${isForward ? 'ASC' : 'DESC'} LIMIT ?`,
        edge,
        lim
      )
      .toArray();
    const rules = parseOwnRules((this.env as { OWN_VISITS?: string }).OWN_VISITS);
    const sids = [...new Set(rows.map((r) => r.sid))];
    const visitors: Visitor[] = [];
    const indexOf = new Map<string, number>();
    for (let i = 0; i < sids.length; i += 90) {
      const some = sids.slice(i, i + 90);
      for (const s of this.ctx.storage.sql.exec<StoredSessionRow>(
        `SELECT * FROM sessions WHERE sid IN (${some.map(() => '?').join(',')})`,
        ...some
      )) {
        indexOf.set(s.sid, visitors.length);
        visitors.push(describeVisitor(s.sid, visitorRecord(s), rules, s.last_seen));
      }
    }
    const seqs = rows.map((r) => r.seq);
    const { first_seq, latest_seq, total_events, first_ts } = this.readBounds();
    const oldest = seqs.length ? Math.min(...seqs) : 0;
    return {
      first_seq,
      latest_seq,
      total_events,
      first_ts,
      next_before_seq: oldest,
      has_more_before: oldest > first_seq && first_seq > 0,
      has_more_after: seqs.length > 0 && Math.max(...seqs) < latest_seq,
      visitors,
      events: rows.map((r) => visitEvent(r, indexOf.get(r.sid) ?? -1)),
      ...this.visitFactsOf(rules).summary(),
    };
  }

  private visitFactsOf(rules: OwnRules): VisitFacts {
    const facts = (this.visitFacts ||= new VisitFacts());
    for (const s of this.ctx.storage.sql.exec<StoredSessionRow>(
      "SELECT * FROM sessions WHERE last_seen >= ? AND (actor_class IN ('agent', 'bot') OR is_bot = 1)",
      facts.upTo
    )) {
      const record = visitorRecord(s);
      facts.note(s.sid, record, describeVisitor(s.sid, record, rules, s.last_seen), s.first_seen, s.last_seen);
    }
    return facts;
  }

  /**
   * Keyset-cursor session export ordered ASC by (last_seen, sid): O(N) total scan with zero OFFSET drift
   * even while concurrent heartbeats update live sessions.
   */
  async getSessionsKeysetPage(opts: { limit?: number; after_last_seen?: number; after_sid?: string } = {}) {
    const now = Date.now();
    const lim = Math.max(1, Math.min(2000, Math.floor(opts.limit || 500)));
    const afterTs = Math.max(0, Math.floor(opts.after_last_seen || 0));
    const afterSid = typeof opts.after_sid === 'string' ? opts.after_sid : '';
    const rows = this.ctx.storage.sql
      .exec<StoredSessionRow>(
        'SELECT * FROM sessions WHERE last_seen > ? OR (last_seen = ? AND sid > ?) ORDER BY last_seen ASC, sid ASC LIMIT ?',
        afterTs,
        afterTs,
        afterSid,
        lim + 1
      )
      .toArray();
    const hasMore = rows.length > lim;
    const pageRows = hasMore ? rows.slice(0, lim) : rows;
    const last = pageRows.length ? pageRows[pageRows.length - 1] : null;
    return {
      total_sessions: this.counters.total_sessions,
      has_more: hasMore,
      next_last_seen: last ? last.last_seen : afterTs,
      next_sid: last ? last.sid : afterSid,
      sessions: pageRows.map((r) => this.formatSession(r, now)),
    };
  }

  /**
   * Seal unarchived telemetry events into immutable 500-event NDJSON chunks in R2 with bare-metal Wasm CRC32,
   * plus snapshot all sessions to R2 (`archive/telemetry/sessions-latest.ndjson`). Forever retention independent of AE 90-day TTL!
   */
  /**
   * One-time idempotent R2 day-1 backfill bootstrap: if `archive/telemetry/ae-backfill-day1.json`
   * exists in R2 and `ae_backfill_v1` has not yet been applied, imports all missing historical
   * Analytics Engine rows (back to 2026-12-05 07:24:30 UTC) and seals the initial R2 archive.
   */
  async ensureInitialBackfillAndArchive(): Promise<{
    backfilled: number;
    archived: { chunks_written: number; archived_up_to_seq: number; total_events: number; total_sessions: number };
  }> {
    let backfilled = 0;
    const done = this.ctx.storage.sql
      .exec<{ v: string }>("SELECT v FROM kv_state WHERE k = 'ae_backfill_v1'")
      .toArray()[0];
    if (!done) {
      const obj = await this.env.CORPUS_R2.get('archive/telemetry/ae-backfill-day1.json');
      if (obj) {
        const parsed = (await obj.json()) as { rows?: HistoricalTelemetryBackfillRow[] };
        if (Array.isArray(parsed?.rows) && parsed.rows.length > 0) {
          const res = await this.backfillHistorical(parsed.rows);
          backfilled = res.inserted;
          this.ctx.storage.sql.exec(
            `INSERT INTO kv_state (k, v) VALUES ('ae_backfill_v1', ?)
             ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
            JSON.stringify({ applied_at: Date.now(), inserted: res.inserted, skipped: res.skipped })
          );
        }
      }
    }
    const archived = await this.syncArchiveToR2(true);
    return { backfilled, archived };
  }

  async syncArchiveToR2(forcePartial = false): Promise<TelemetryArchiveSyncResult> {
    while (this.archiveInFlight) {
      const active = this.archiveInFlight;
      if (!forcePartial) {
        return active;
      }
      try {
        await active;
      } catch (_) {}
    }
    const run = this.runSyncArchiveToR2(forcePartial);
    this.archiveInFlight = run;
    try {
      return await run;
    } finally {
      if (this.archiveInFlight === run) {
        this.archiveInFlight = null;
      }
    }
  }

  private async runSyncArchiveToR2(forcePartial: boolean): Promise<TelemetryArchiveSyncResult> {
    const manifestRow = this.ctx.storage.sql
      .exec<{ v: string }>("SELECT v FROM kv_state WHERE k = 'telemetry_archive_manifest'")
      .toArray()[0];
    let manifest: ArchiveManifest = {
      stream: 'telemetry',
      updated_at: 0,
      total_archived_events: 0,
      archived_up_to_seq: 0,
      chunks: [],
    };
    if (manifestRow) {
      try { manifest = JSON.parse(manifestRow.v) as ArchiveManifest; } catch (_) {}
    }

    const bounds = this.readBounds();
    // If historical backfill populated low seqs below previously archived cursor, force full scan from 0
    if (forcePartial && bounds.first_seq > 0 && manifest.chunks.length > 0 && bounds.first_seq < manifest.chunks[0].min_seq) {
      manifest.chunks = [];
      manifest.archived_up_to_seq = 0;
    }

    let cursor = manifest.archived_up_to_seq || 0;
    let written = 0;

    while (cursor < bounds.latest_seq && written < MAX_CHUNKS_PER_SYNC) {
      const batch = this.ctx.storage.sql
        .exec<StoredTelemetryEvent>(
          'SELECT seq, ts, sid, kind, vw, vh, dpr, hz, browser, colo, summary, source, payload_json FROM telemetry_events WHERE seq > ? ORDER BY seq ASC LIMIT ?',
          cursor,
          ARCHIVE_CHUNK_SIZE
        )
        .toArray();
      if (!batch.length) break;
      if (!forcePartial && batch.length < ARCHIVE_CHUNK_SIZE) break;

      const minSeq = batch[0].seq;
      const maxSeq = batch[batch.length - 1].seq;
      const ndjson = batch.map((ev) => JSON.stringify(ev)).join('\n') + '\n';
      const bytes = new TextEncoder().encode(ndjson);
      const crc = crc32HexWasm(bytes);
      const key = `archive/telemetry/events-${padSeq(minSeq)}-${padSeq(maxSeq)}.ndjson`;

      await this.env.CORPUS_R2.put(key, bytes, {
        httpMetadata: { contentType: 'application/x-ndjson; charset=utf-8' },
        customMetadata: {
          stream: 'telemetry',
          min_seq: String(minSeq),
          max_seq: String(maxSeq),
          count: String(batch.length),
          crc32: crc,
        },
      });

      const metaEntry: ArchiveChunkMeta = {
        key,
        min_seq: minSeq,
        max_seq: maxSeq,
        count: batch.length,
        bytes: bytes.byteLength,
        crc32: crc,
        sealed_at: Date.now(),
      };
      const idx = manifest.chunks.findIndex((c) => c.min_seq === minSeq && c.max_seq === maxSeq);
      if (idx >= 0) manifest.chunks[idx] = metaEntry;
      else manifest.chunks.push(metaEntry);

      manifest.archived_up_to_seq = maxSeq;
      manifest.total_archived_events = manifest.chunks.reduce((acc, c) => acc + c.count, 0);
      manifest.updated_at = Date.now();
      cursor = maxSeq;
      written += 1;
    }

    // Build additive <=8 MiB rollup super-chunks (up to 20x500 = 10,000 events) in R2 so full forever exports
    // stay strictly under Cloudflare's 1,000-subrequest limit even past 1M+ events (NEVER deletes raw chunks!)
    const sortedRollups = Array.isArray(manifest.rollups)
      ? manifest.rollups.slice().sort((a, b) => a.min_seq - b.min_seq)
      : [];
    let rollupCursor = sortedRollups.length ? sortedRollups[sortedRollups.length - 1].max_seq : 0;
    const unrolledChunks = manifest.chunks
      .filter((c) => c.min_seq > rollupCursor)
      .sort((a, b) => a.min_seq - b.min_seq);
    const maxRollups = forcePartial ? 4 : MAX_ROLLUPS_PER_SYNC;
    let rollupsWritten = 0;
    let chunkOff = 0;

    while (rollupsWritten < maxRollups && chunkOff < unrolledChunks.length) {
      let batchLen = 0;
      let batchBytes = 0;
      let hitByteCap = false;
      while (batchLen < ROLLUP_BATCH_CHUNKS && chunkOff + batchLen < unrolledChunks.length) {
        const chBytes = unrolledChunks[chunkOff + batchLen].bytes || 0;
        if (batchLen > 0 && batchBytes + chBytes > MAX_ROLLUP_BYTES) {
          hitByteCap = true;
          break;
        }
        batchBytes += chBytes;
        batchLen += 1;
      }
      const shouldEmitBatch =
        batchLen >= ROLLUP_BATCH_CHUNKS || (hitByteCap && batchLen >= 1);
      if (!shouldEmitBatch) break;

      const batchChunks = unrolledChunks.slice(chunkOff, chunkOff + batchLen);
      const rMin = batchChunks[0].min_seq;
      const rMax = batchChunks[batchChunks.length - 1].max_seq;
      if (rMin <= rollupCursor || rMax < rMin) break;

      const rollupRows = this.ctx.storage.sql
        .exec<StoredTelemetryEvent>(
          'SELECT seq, ts, sid, kind, vw, vh, dpr, hz, browser, colo, summary, source, payload_json FROM telemetry_events WHERE seq >= ? AND seq <= ? ORDER BY seq ASC',
          rMin,
          rMax
        )
        .toArray();
      if (!rollupRows.length) break;

      const ndjson = rollupRows.map((ev) => JSON.stringify(ev)).join('\n') + '\n';
      const bytes = new TextEncoder().encode(ndjson);
      const crc = crc32HexWasm(bytes);
      const key = `archive/telemetry/rollup-${padSeq(rMin)}-${padSeq(rMax)}.ndjson`;

      await this.env.CORPUS_R2.put(key, bytes, {
        httpMetadata: { contentType: 'application/x-ndjson; charset=utf-8' },
        customMetadata: {
          stream: 'telemetry',
          min_seq: String(rMin),
          max_seq: String(rMax),
          count: String(rollupRows.length),
          crc32: crc,
        },
      });

      const rollupMeta: ArchiveChunkMeta = {
        key,
        min_seq: rMin,
        max_seq: rMax,
        count: rollupRows.length,
        bytes: bytes.byteLength,
        crc32: crc,
        sealed_at: Date.now(),
      };
      if (!Array.isArray(manifest.rollups)) manifest.rollups = [];
      const existingIdx = manifest.rollups.findIndex((r) => r.min_seq === rMin && r.max_seq === rMax);
      if (existingIdx >= 0) manifest.rollups[existingIdx] = rollupMeta;
      else manifest.rollups.push(rollupMeta);
      manifest.updated_at = Date.now();
      rollupCursor = rMax;
      chunkOff += batchLen;
      rollupsWritten += 1;
    }

    const totalSessions = this.counters.total_sessions;
    let sessionShardsWritten = 0;

    if (written > 0 || rollupsWritten > 0 || forcePartial) {
      // Bounded O(1)-memory incremental session archiving with composite keyset cursor (last_seen, sid)
      // (zero OFFSET scans, never skips same-timestamp sessions across page boundaries)
      const resetSessions = forcePartial && !Array.isArray(manifest.session_chunks);
      let cursorTs = resetSessions ? 0 : (manifest.sessions_synced_at || 0);
      let cursorSid = resetSessions ? '' : (manifest.sessions_synced_sid || '');
      let cursorAdvanced = false;
      if (!Array.isArray(manifest.session_chunks)) manifest.session_chunks = [];
      while (sessionShardsWritten < 4) {
        const pageRows = this.ctx.storage.sql
          .exec<StoredSessionRow>(
            'SELECT * FROM sessions WHERE last_seen > ? OR (last_seen = ? AND sid > ?) ORDER BY last_seen ASC, sid ASC LIMIT ?',
            cursorTs,
            cursorTs,
            cursorSid,
            ARCHIVE_CHUNK_SIZE
          )
          .toArray();
        if (!pageRows.length) break;
        const minTs = pageRows[0].last_seen;
        const lastRow = pageRows[pageRows.length - 1];
        const maxTs = lastRow.last_seen;
        const shardIdx = manifest.session_chunks.length + 1;
        const sNdjson = pageRows.map((r) => JSON.stringify(r)).join('\n') + '\n';
        const sBytes = new TextEncoder().encode(sNdjson);
        const sCrc = crc32HexWasm(sBytes);
        const sKey = `archive/telemetry/sessions-delta-${padSeq(shardIdx)}.ndjson`;
        await this.env.CORPUS_R2.put(sKey, sBytes, {
          httpMetadata: { contentType: 'application/x-ndjson; charset=utf-8' },
          customMetadata: { count: String(pageRows.length), crc32: sCrc, min_ts: String(minTs), max_ts: String(maxTs) },
        });
        manifest.session_chunks.push({
          key: sKey,
          min_seq: minTs,
          max_seq: maxTs,
          count: pageRows.length,
          bytes: sBytes.byteLength,
          crc32: sCrc,
          sealed_at: Date.now(),
        });
        sessionShardsWritten += 1;
        cursorTs = maxTs;
        cursorSid = lastRow.sid;
        cursorAdvanced = true;
        if (pageRows.length < ARCHIVE_CHUNK_SIZE) break;
      }
      if (cursorAdvanced) {
        manifest.sessions_synced_at = cursorTs;
        manifest.sessions_synced_sid = cursorSid;
      }
      // Keep single-file convenience snapshot only while totalSessions <= 2000 (strictly bounded <8 MiB RAM)
      if (totalSessions <= 2000 && (sessionShardsWritten > 0 || forcePartial)) {
        const boundedSessions = this.ctx.storage.sql
          .exec<StoredSessionRow>('SELECT * FROM sessions ORDER BY first_seen ASC LIMIT 2000')
          .toArray();
        const sNdjson = boundedSessions.map((r) => JSON.stringify(r)).join('\n') + (boundedSessions.length ? '\n' : '');
        const sBytes = new TextEncoder().encode(sNdjson);
        await this.env.CORPUS_R2.put('archive/telemetry/sessions-latest.ndjson', sBytes, {
          httpMetadata: { contentType: 'application/x-ndjson; charset=utf-8' },
          customMetadata: { count: String(boundedSessions.length), crc32: crc32HexWasm(sBytes) },
        });
      }

      const manifestJson = JSON.stringify(manifest);
      this.ctx.storage.sql.exec(
        `INSERT INTO kv_state (k, v) VALUES ('telemetry_archive_manifest', ?)
         ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
        manifestJson
      );
      if (this.counters.archived_up_to_seq !== manifest.archived_up_to_seq) {
        this.counters.archived_up_to_seq = manifest.archived_up_to_seq || 0;
        this.persistCounters();
      }
      await this.env.CORPUS_R2.put('archive/telemetry/manifest.json', manifestJson, {
        httpMetadata: { contentType: 'application/json; charset=utf-8' },
      });
    }

    // If capped at MAX_CHUNKS_PER_SYNC or MAX_ROLLUPS_PER_SYNC with pending work, schedule continuation alarm
    const remainingUnrolled = manifest.chunks.filter((c) => c.min_seq > rollupCursor).length;
    if (
      bounds.latest_seq - (manifest.archived_up_to_seq || 0) >= ARCHIVE_CHUNK_SIZE ||
      remainingUnrolled >= ROLLUP_BATCH_CHUNKS
    ) {
      try {
        await this.ctx.storage.setAlarm(Date.now() + 2000);
      } catch (_) {}
    }

    return {
      chunks_written: written,
      archived_up_to_seq: manifest.archived_up_to_seq,
      total_events: bounds.total_events,
      total_sessions: totalSessions,
    };
  }

  async alarm(): Promise<void> {
    await this.syncArchiveToR2(false);
  }

  private formatSession(r: StoredSessionRow, now: number): FormattedSession {
    let detail: SessionDetail | null = null;
    try {
      detail = JSON.parse(r.payload_json) as SessionDetail;
    } catch (_) {}
    const isLive = r.active === 1 && now - r.last_seen < ACTIVE_TTL_MS;
    const actor = classifyTelemetryActor({
      browser: r.browser,
      gpu_summary: r.gpu_summary,
      webgpu: r.webgpu,
      as_org: r.as_org || detail?.edge?.asOrg || '',
      ua: detail?.client?.ua || detail?.edge?.rawUa || '',
      accept: detail?.edge?.accept || '',
      signature_agent: detail?.edge?.signatureAgent || '',
      has_web_bot_auth: Boolean(detail?.edge?.hasWebBotAuth),
      mcp_protocol: detail?.edge?.mcpProtocol || '',
      verified_bot_category: detail?.edge?.verifiedBotCategory || '',
      path: r.path || detail?.client?.path || '',
      access_mode: detail?.edge?.accessMode || '',
      webdriver: Boolean(detail?.client?.webdriver),
      webmcp: Boolean(detail?.client?.webmcp),
      automation_hints: detail?.client?.automationHints,
    });
    const resolvedClass: ActorClass =
      actor.actor_class !== 'human'
        ? actor.actor_class
        : r.actor_class === 'agent' || r.actor_class === 'bot'
          ? r.actor_class
          : r.is_bot === 1
            ? 'bot'
            : 'human';
    const rawEndpoints = Array.isArray(detail?.client?.endpoints) ? detail.client.endpoints : [];
    const endpoints: string[] = [];
    for (const ep of rawEndpoints) {
      if (typeof ep === 'string' && ep && !endpoints.includes(ep)) endpoints.push(ep);
    }
    if (r.path && !endpoints.includes(r.path)) endpoints.push(r.path);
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
      is_bot: resolvedClass !== 'human',
      actor_class: resolvedClass,
      agent_name: actor.agent_name || r.agent_name || '',
      agent_vendor: actor.agent_vendor || r.agent_vendor || '',
      agent_kind: actor.agent_kind || (r.agent_kind as AgentKind) || '',
      agent_verified: actor.agent_verified,
      agent_signals: actor.agent_signals,
      endpoints,
      detail,
    };
  }

  async getSnapshot(opts?: {
    includeSessions?: boolean;
    includeEvents?: boolean;
    sessionsLimit?: number;
    eventsLimit?: number;
  }) {
    const now = Date.now();
    const includeSessions = opts?.includeSessions !== false;
    const includeEvents = opts?.includeEvents !== false;
    const sessLim = Math.max(1, Math.min(SNAPSHOT_INITIAL_SESSIONS, Math.floor(opts?.sessionsLimit || SNAPSHOT_INITIAL_SESSIONS)));
    const evLim = Math.max(1, Math.min(SNAPSHOT_INITIAL_EVENTS, Math.floor(opts?.eventsLimit || SNAPSHOT_INITIAL_EVENTS)));

    let aggEntry = this.aggCache && now - this.aggCache.at < AGG_CACHE_TTL_MS ? this.aggCache : null;
    if (!aggEntry) {
      // True O(1) incremental cohort & breakdown snapshot (zero full-table sessions scan; mcp_tools: preserved)
      const aggState = this.ensureSessionAgg();
      const activeCutoff = now - ACTIVE_TTL_MS;
      const activeRows = this.ctx.storage.sql
        .exec<{ actor_class: string; is_bot: number; c: number }>(
          'SELECT actor_class, is_bot, SUM(1) AS c FROM sessions WHERE active = 1 AND last_seen >= ? GROUP BY actor_class, is_bot',
          activeCutoff
        )
        .toArray();
      const activeCounts: ActiveCohortCounts = { all: 0, human: 0, agent: 0, bot: 0 };
      for (const ar of activeRows) {
        const c = ar.c || 0;
        activeCounts.all += c;
        if (ar.actor_class === 'agent') activeCounts.agent += c;
        else if (ar.actor_class === 'bot' || ar.is_bot === 1) activeCounts.bot += c;
        else activeCounts.human += c;
      }
      const fin = finalizeSessionAgg(aggState, activeCounts, quantilesWasm);
      aggEntry = {
        at: now,
        scalarCount: fin.scalarCount,
        allAgg: fin.allAgg,
        humanAgg: fin.humanAgg,
        agentAgg: fin.agentAgg,
        botAgg: fin.botAgg,
      };
      this.aggCache = aggEntry;
    }

    const initialRows = includeSessions
      ? this.ctx.storage.sql
          .exec<StoredSessionRow>(
            'SELECT * FROM sessions ORDER BY last_seen DESC LIMIT ?',
            sessLim
          )
          .toArray()
      : [];
    const recentNonHumanRows = this.ctx.storage.sql
      .exec<StoredSessionRow>(
        "SELECT * FROM sessions WHERE actor_class IN ('agent', 'bot') OR is_bot = 1 ORDER BY last_seen DESC LIMIT 16"
      )
      .toArray();
    const bounds = this.readBounds();

    const events = includeEvents
      ? this.ctx.storage.sql
          .exec<StoredTelemetryEvent>(
            'SELECT seq, ts, sid, kind, vw, vh, dpr, hz, browser, colo, summary, source FROM telemetry_events ORDER BY seq DESC LIMIT ?',
            evLim
          )
          .toArray()
      : [];

    const allAgg = aggEntry.allAgg as { metrics: Record<string, unknown>; breakdowns: Record<string, unknown> };
    const humanAgg = aggEntry.humanAgg as { metrics: Record<string, unknown>; breakdowns: Record<string, unknown> };
    const agentAgg = aggEntry.agentAgg as { metrics: Record<string, unknown>; breakdowns: Record<string, unknown> };
    const botAgg = aggEntry.botAgg as { metrics: Record<string, unknown>; breakdowns: Record<string, unknown> };

    const initialSessions = initialRows.map((r) => this.formatSession(r, now));
    const recentAgents = recentNonHumanRows.map((r) => this.formatSession(r, now));
    const minEvSeq = events.length ? events[events.length - 1].seq : 0;

    return {
      now,
      dashboard_viewers: this.ctx.getWebSockets().length,
      totals: {
        ...allAgg.metrics,
        total_events: bounds.total_events,
        first_event_seq: bounds.first_seq,
        latest_event_seq: bounds.latest_seq,
        first_event_ts: bounds.first_ts,
      },
      human_totals: {
        ...humanAgg.metrics,
      },
      agent_totals: {
        ...agentAgg.metrics,
      },
      bot_totals: {
        ...botAgg.metrics,
      },
      breakdowns: allAgg.breakdowns,
      human_breakdowns: humanAgg.breakdowns,
      agent_breakdowns: agentAgg.breakdowns,
      bot_breakdowns: botAgg.breakdowns,
      has_more_sessions: aggEntry.scalarCount > initialSessions.length,
      has_more_events: events.length > 0 && bounds.first_seq > 0 && minEvSeq > bounds.first_seq,
      sessions: initialSessions,
      recent_agents: recentAgents,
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
