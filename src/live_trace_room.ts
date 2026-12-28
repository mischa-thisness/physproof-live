import { moduleOfLeanLine } from './lean_line';
import { KeyLines, scrubValue } from './scrub';
import { DurableObject } from 'cloudflare:workers';
import { downsampleBuildSamplesForWire } from './build_wire';
import {
  LineClassifier,
  TALLY_CONTEXT_LINES,
  addTally,
  emptyTally,
  parseTally,
  tallyLines,
  type BuildTally,
} from './build_tally';
import { crc32HexWasm } from './edge_wasm';
import logWasmModule from '../public/log.wasm';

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
  /** Build run that produced this line. Absent for lines outside a build and for rows stored before v0.19.20. */
  run_id?: string;
};
type EventRow = Omit<StoredTraceEvent, 'run_id'> & { run_id: string };

/** Drop the empty default so untagged rows serialize byte-for-byte as they did before the column existed. */
export function toStoredEvents(rows: EventRow[]): StoredTraceEvent[] {
  return rows.map((row) => {
    if (row.run_id) return row;
    const { run_id: _untagged, ...rest } = row;
    return rest;
  });
}

export interface BuildHostInfo {
  provider?: string;
  runtime_tier?: string;
  compute_pool?: string;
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
  /** Only from a computer whose graphics card was measured. Missing is not 0. */
  gpu_pct?: number;
  gpu_mem_gb?: number;
}

type GpuFigures = 'gpu_pct' | 'gpu_mem_gb';
type BuildSampleRow = Required<Omit<BuildSampleInput, GpuFigures>> & Pick<BuildSampleInput, GpuFigures> & { seq: number };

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
}

export interface BuildRunSummary {
  run_id: string;
  status: string;
  target: string;
  started_at: number;
  updated_at: number;
  finished_at: number;
  elapsed_s: number;
  cu_consumed: number;
  cu_per_hr?: number;
  sample_count: number;
  module_count: number;
  provider?: string;
  runtime_tier?: string;
  compute_pool?: string;
  accelerator?: string;
  cpu_model?: string;
  cpu_cores?: number;
  ram_total_gb?: number;
  machine_type?: string;
  disk_total_gb?: number;
  disk_free_gb?: number;
  distro?: string;
  lean_version?: string;
  asn?: string;
  as_org?: string;
  edge_colo?: string;
  country?: string;
  gcp_zone?: string;
  gcp_region?: string;
  exit_code?: number;
  last_cpu_pct?: number;
  last_ram_used_gb?: number;
  /** Totals over every line the build printed. Absent for runs whose lines carry no build id. */
  tally?: BuildTally;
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
  samples: BuildSampleRow[];
  total_samples?: number;
  samples_downsampled?: boolean;
  tally?: BuildTally;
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
  recent_runs: BuildRunSummary[];
}

/** The columns of `build_runs` that are read back. A query may select fewer of them. */
interface BuildRunRow extends Record<string, SqlStorageValue> {
  run_id: string;
  status: string;
  target: string;
  started_at: number;
  updated_at: number;
  finished_at: number;
  host_json: string;
  summary_json: string;
  sample_count: number;
  module_count: number;
  last_cpu_pct: number | null;
  last_ram_used_gb: number | null;
  tally_json: string;
}

export interface BuildDelta {
  run_id: string;
  status: string;
  target: string;
  started_at: number;
  updated_at: number;
  finished_at: number;
  host?: BuildHostInfo;
  summary?: BuildSummaryInfo;
  samples: BuildSampleRow[];
  total_samples?: number;
  samples_downsampled?: boolean;
  tally?: BuildTally;
  modules: BuildSnapshot['modules'];
  last_cpu_pct?: number;
  last_ram_used_gb?: number;
}

export interface IngestBatch {
  session_id?: string;
  active?: boolean;
  active_module?: string;
  model?: string;
  /** Legacy flag: NEVER deletes historical events; emits a non-destructive session marker instead. */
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
  first_seq: number;
  latest_seq: number;
  total_events: number;
  viewers: number;
  archived_up_to_seq?: number;
}

export interface LiveActiveModule {
  module: string;
  ts: number;
  traces: number;
  elapsed_ms: number;
  elab_ms?: number;
  kernel_ms?: number;
  heartbeats?: number;
  status: 'working' | 'built' | 'failed' | 'sorry' | 'active';
  run_id?: string;
}

const VALID_LEAN_MOD_RE =
  /^(?:PhysProof|QuantumInfo|ClassicalInfo|PhysProofOS|PhysProofISA|PhysProofSoC|PhysProofSystem|LeanOS|TauCeti|OAI)(?:\.[A-Z][A-Za-z0-9_'-]*)+$/;
const DUP_ROOT_RE =
  /^(PhysProof|QuantumInfo|ClassicalInfo|PhysProofOS|PhysProofISA|PhysProofSoC|PhysProofSystem|LeanOS|TauCeti|OAI)\.\1\./;
const TEXT_LEAN_EXPLICIT_RE =
  /(?:\[\d+\/\d+\]\s+)?(?:Built|Building|Ran|Compiling|Checking|Verified)\s+((?:PhysProof|QuantumInfo|ClassicalInfo|PhysProofOS|PhysProofISA|PhysProofSoC|PhysProofSystem|LeanOS|TauCeti|OAI)(?:\.[A-Z][A-Za-z0-9_'-]*)+)\b/g;
const TEXT_LEAN_PATH_RE =
  /(?:^|[\s(`'"[\]:,/])((?:(?:PhysProof|QuantumInfo|ClassicalInfo|PhysProofOS|PhysProofISA|PhysProofSoC|PhysProofSystem|LeanOS|TauCeti|OAI)\/)+[A-Z][A-Za-z0-9_'-]*(?:\/[A-Z][A-Za-z0-9_'-]*)*)\.lean\b/g;
const BUILT_MOD_DUR_RE =
  /(?:\[\d+\/\d+\]\s+)?Built\s+((?:PhysProof|QuantumInfo|ClassicalInfo|PhysProofOS|PhysProofISA|PhysProofSoC|PhysProofSystem|LeanOS|TauCeti|OAI)(?:\.[A-Z][A-Za-z0-9_'-]*)+)\s+\(([\d.]+)(ms|s)\)/;

export function normalizeLeanModuleName(name: string): string {
  if (typeof name !== 'string') return '';
  let s = name.trim().replace(/\.lean$/i, '').replace(/\//g, '.');
  while (DUP_ROOT_RE.test(s)) s = s.replace(DUP_ROOT_RE, '$1.');
  return VALID_LEAN_MOD_RE.test(s) ? s : '';
}

export function isValidLeanModuleName(name: string): boolean {
  if (typeof name !== 'string') return false;
  const s = name.trim();
  return !DUP_ROOT_RE.test(s) && VALID_LEAN_MOD_RE.test(s);
}

export function extractLeanModulesFromText(text: string): string[] {
  if (typeof text !== 'string' || !text) return [];
  const out = new Set<string>();
  TEXT_LEAN_EXPLICIT_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TEXT_LEAN_EXPLICIT_RE.exec(text)) !== null) {
    const norm = normalizeLeanModuleName(m[1]);
    if (norm) out.add(norm);
  }
  TEXT_LEAN_PATH_RE.lastIndex = 0;
  while ((m = TEXT_LEAN_PATH_RE.exec(text)) !== null) {
    const norm = normalizeLeanModuleName(m[1]);
    if (norm) out.add(norm);
  }
  return [...out];
}

/** The figures of the graphics card that were measured. A computer without one, and every older sample, has none. */
function gpuFigures(pct: unknown, gb: unknown): Pick<BuildSampleInput, GpuFigures> {
  const out: Pick<BuildSampleInput, GpuFigures> = {};
  if (typeof pct === 'number' && Number.isFinite(pct)) out.gpu_pct = pct;
  if (typeof gb === 'number' && Number.isFinite(gb)) out.gpu_mem_gb = gb;
  return out;
}

const DISPATCH_EVENT_RE = /^\s*\[DISPATCH(?:\|[a-z0-9_-]+)?\]/i;

export function isDispatchEventText(text: string): boolean {
  return typeof text === 'string' && DISPATCH_EVENT_RE.test(text);
}

export interface LiveEventsPage {
  first_seq: number;
  latest_seq: number;
  total_events: number;
  has_more_before: boolean;
  has_more_after: boolean;
  next_before_seq?: number;
  next_after_seq?: number;
  events: StoredTraceEvent[];
  filtered?: boolean;
  scanned_window?: number;
  /** The time of the oldest line that was looked at, so that a reader knows how far back it has come. */
  scanned_from_ts?: number;
  dispatch_backfilling?: boolean;
}

export interface LiveFeedSnapshot {
  status: LiveSessionState;
  events_page: LiveEventsPage;
  recent_builds: BuildRunSummary[];
  active_modules: LiveActiveModule[];
}

export interface ArchiveChunkMeta {
  key: string;
  min_seq: number;
  max_seq: number;
  count: number;
  bytes: number;
  crc32: string;
  prev_sha256?: string;
  sha256?: string;
  sealed_at: number;
}

export interface ArchiveManifest {
  stream: string;
  updated_at: number;
  total_archived_events: number;
  archived_up_to_seq: number;
  chain_tip_sha256?: string;
  chunks: ArchiveChunkMeta[];
  rollups?: ArchiveChunkMeta[];
  sessions_synced_at?: number;
  sessions_synced_sid?: string;
  session_chunks?: ArchiveChunkMeta[];
}

// Initial WebSocket hello tail size for instant <10ms first paint; full history from #1
// streams immediately via cursor pagination with ZERO truncation and ZERO deletion.
const HELLO_TAIL_EVENTS = 300;
const HELLO_MAX_TEXT_CHARS = 256 * 1024;
const ARCHIVE_CHUNK_SIZE = 500;
const MAX_CHUNKS_PER_SYNC = 25;
const ROLLUP_BATCH_CHUNKS = 20;
const MAX_ROLLUPS_PER_SYNC = 2;
const MAX_ROLLUP_BYTES = 8 * 1024 * 1024;
const SCHEMA_VER = '5';
const BUILD_STALE_MS = 10 * 60 * 1000;
const MAX_RUN_SUMMARIES = 50;
const MAX_RUNS_PER_PAGE = 200; // on request, in /?log=builds. The messages of a room have at most MAX_RUN_SUMMARIES.
const MAX_INGEST_ROWS = 100;
// SQLite in a Durable Object refuses a value over 2 MB, so a longer manifest is stored in parts (its JSON is ASCII only).
const MANIFEST_PART_CHARS = 1_500_000;
const ZERO_SHA256 = '0'.repeat(64);

async function sha256ChainHex(prevHex: string, payload: Uint8Array): Promise<string> {
  const prefix = new TextEncoder().encode(`${prevHex}\n`);
  const combined = new Uint8Array(prefix.byteLength + payload.byteLength);
  combined.set(prefix, 0);
  combined.set(payload, prefix.byteLength);
  const digest = await crypto.subtle.digest('SHA-256', combined);
  const out = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < out.length; i++) {
    hex += out[i].toString(16).padStart(2, '0');
  }
  return hex;
}

type LiveArchiveSyncResult = {
  room: string;
  chunks_written: number;
  rollups_written: number;
  archived_up_to_seq: number;
  latest_seq: number;
};
// Split ultra-massive single events across consecutive rows instead of truncating a single byte
const MAX_SINGLE_ROW_CHARS = 512 * 1024;

export function boundHelloEvents(
  rows: StoredTraceEvent[],
  fromNewest: boolean,
  maxChars = HELLO_MAX_TEXT_CHARS
): StoredTraceEvent[] {
  if (rows.length <= 1) return rows;
  if (fromNewest) {
    let total = 0;
    let startIdx = rows.length - 1;
    for (let i = rows.length - 1; i >= 0; i--) {
      const len = rows[i].text.length;
      if (i < rows.length - 1 && total + len > maxChars) break;
      total += len;
      startIdx = i;
    }
    return startIdx === 0 ? rows : rows.slice(startIdx);
  }
  let total = 0;
  let endIdx = 1;
  for (let i = 0; i < rows.length; i++) {
    const len = rows[i].text.length;
    if (i > 0 && total + len > maxChars) break;
    total += len;
    endIdx = i + 1;
  }
  return endIdx === rows.length ? rows : rows.slice(0, endIdx);
}

function cleanRunId(raw: unknown): string {
  return typeof raw === 'string' ? raw.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 96) : '';
}

function padSeq(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(8, '0');
}

export class LiveTraceRoom extends DurableObject<Env> {
  private archiveInFlight: Promise<LiveArchiveSyncResult> | null = null;
  /** For each session whose last line was inside a private key. */
  private openKeys = new Map<string, KeyLines>();
  private activeModulesCache: { at: number; modules: LiveActiveModule[] } | null = null;
  private pendingArchiveRoom: string | null = null;
  private dispatchIdxDone: boolean | null = null;
  private dispatchIdxCursor = 0;
  private readonly lineClassifier = new LineClassifier(logWasmModule);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      // Fast-path cold wake-up: if the current schema_ver is already stamped in archive_state,
      // skip all DDL, PRAGMA table_info, and legacy backfill scans (saves ~300-450ms on cold DOs).
      let schemaReady = false;
      try {
        const verRow = this.ctx.storage.sql
          .exec<{ v: string }>("SELECT v FROM archive_state WHERE k = 'schema_ver'")
          .toArray()[0];
        schemaReady = verRow?.v === SCHEMA_VER;
      } catch (_) {
        schemaReady = false;
      }

      if (!schemaReady) {
        this.ctx.storage.sql.exec(`
          CREATE TABLE IF NOT EXISTS events (
            seq INTEGER PRIMARY KEY AUTOINCREMENT,
            ts INTEGER NOT NULL,
            kind TEXT NOT NULL,
            module TEXT NOT NULL,
            model TEXT NOT NULL,
            text TEXT NOT NULL,
            run_id TEXT NOT NULL DEFAULT ''
          );
          CREATE TABLE IF NOT EXISTS session_meta (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            session_id TEXT NOT NULL,
            active INTEGER NOT NULL,
            active_module TEXT NOT NULL,
            model TEXT NOT NULL,
            started_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            first_seq INTEGER NOT NULL DEFAULT 0,
            latest_seq INTEGER NOT NULL DEFAULT 0,
            total_events INTEGER NOT NULL DEFAULT -1,
            archived_up_to_seq INTEGER NOT NULL DEFAULT 0,
            total_build_runs INTEGER NOT NULL DEFAULT -1
          );
          CREATE TABLE IF NOT EXISTS build_runs (
            run_id TEXT PRIMARY KEY,
            status TEXT NOT NULL,
            target TEXT NOT NULL,
            started_at INTEGER NOT NULL,
            updated_at INTEGER NOT NULL,
            finished_at INTEGER NOT NULL,
            host_json TEXT NOT NULL,
            summary_json TEXT NOT NULL,
            sample_count INTEGER NOT NULL DEFAULT -1,
            module_count INTEGER NOT NULL DEFAULT -1,
            last_cpu_pct REAL,
            last_ram_used_gb REAL,
            tally_json TEXT NOT NULL DEFAULT ''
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
          CREATE TABLE IF NOT EXISTS archive_state (
            k TEXT PRIMARY KEY,
            v TEXT NOT NULL
          );
          CREATE TABLE IF NOT EXISTS dispatch_events (
            seq INTEGER PRIMARY KEY
          );
          CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts);
          CREATE INDEX IF NOT EXISTS idx_build_samples_run_seq ON build_samples(run_id, seq);
          CREATE INDEX IF NOT EXISTS idx_build_modules_run_id ON build_modules(run_id, id);
          CREATE INDEX IF NOT EXISTS idx_build_runs_updated ON build_runs(updated_at DESC);
          CREATE INDEX IF NOT EXISTS idx_build_runs_status_updated ON build_runs(status, updated_at DESC);
        `);
        // Safe non-destructive O(1) counter migrations for existing production DOs
        const smCols = this.ctx.storage.sql
          .exec<{ name: string }>('PRAGMA table_info(session_meta)')
          .toArray()
          .map((c) => c.name);
        if (!smCols.includes('first_seq')) {
          this.ctx.storage.sql.exec('ALTER TABLE session_meta ADD COLUMN first_seq INTEGER NOT NULL DEFAULT 0');
        }
        if (!smCols.includes('latest_seq')) {
          this.ctx.storage.sql.exec('ALTER TABLE session_meta ADD COLUMN latest_seq INTEGER NOT NULL DEFAULT 0');
        }
        if (!smCols.includes('total_events')) {
          this.ctx.storage.sql.exec('ALTER TABLE session_meta ADD COLUMN total_events INTEGER NOT NULL DEFAULT -1');
        }
        if (!smCols.includes('archived_up_to_seq')) {
          this.ctx.storage.sql.exec('ALTER TABLE session_meta ADD COLUMN archived_up_to_seq INTEGER NOT NULL DEFAULT 0');
        }
        if (!smCols.includes('total_build_runs')) {
          this.ctx.storage.sql.exec('ALTER TABLE session_meta ADD COLUMN total_build_runs INTEGER NOT NULL DEFAULT -1');
        }
        // v2: tag each line with its build. Adding a column with a constant default rewrites no stored rows.
        const evCols = this.ctx.storage.sql
          .exec<{ name: string }>('PRAGMA table_info(events)')
          .toArray()
          .map((c) => c.name);
        if (!evCols.includes('run_id')) {
          this.ctx.storage.sql.exec("ALTER TABLE events ADD COLUMN run_id TEXT NOT NULL DEFAULT ''");
        }
        const brCols = this.ctx.storage.sql
          .exec<{ name: string }>('PRAGMA table_info(build_runs)')
          .toArray()
          .map((c) => c.name);
        if (!brCols.includes('sample_count')) {
          this.ctx.storage.sql.exec('ALTER TABLE build_runs ADD COLUMN sample_count INTEGER NOT NULL DEFAULT -1');
        }
        if (!brCols.includes('module_count')) {
          this.ctx.storage.sql.exec('ALTER TABLE build_runs ADD COLUMN module_count INTEGER NOT NULL DEFAULT -1');
        }
        if (!brCols.includes('last_cpu_pct')) {
          this.ctx.storage.sql.exec('ALTER TABLE build_runs ADD COLUMN last_cpu_pct REAL');
        }
        if (!brCols.includes('last_ram_used_gb')) {
          this.ctx.storage.sql.exec('ALTER TABLE build_runs ADD COLUMN last_ram_used_gb REAL');
        }
        const bsCols = this.ctx.storage.sql
          .exec<{ name: string }>('PRAGMA table_info(build_samples)')
          .toArray()
          .map((c) => c.name);
        for (const col of ['gpu_pct', 'gpu_mem_gb']) {
          if (!bsCols.includes(col)) this.ctx.storage.sql.exec(`ALTER TABLE build_samples ADD COLUMN ${col} REAL`);
        }
        // v3: full totals per build. Runs that already exist are counted later, one per alarm, so that this upgrade
        // stays short: the room cannot answer anyone until it finishes.
        if (!brCols.includes('tally_json')) {
          this.ctx.storage.sql.exec("ALTER TABLE build_runs ADD COLUMN tally_json TEXT NOT NULL DEFAULT ''");
          if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + 1000);
        }

        // One-time bootstrap of O(1) event counters so hot paths NEVER run SELECT COUNT(*) FROM events
        const metaInit = this.ctx.storage.sql
          .exec<{ total_events: number }>('SELECT total_events FROM session_meta WHERE id = 1')
          .toArray()[0];
        if (!metaInit || metaInit.total_events < 0) {
          const b = this.ctx.storage.sql
            .exec<{ first_seq: number; latest_seq: number; total_events: number }>(
              'SELECT COALESCE(MIN(seq), 0) AS first_seq, COALESCE(MAX(seq), 0) AS latest_seq, COUNT(*) AS total_events FROM events'
            )
            .one();
          if (metaInit) {
            this.ctx.storage.sql.exec(
              'UPDATE session_meta SET first_seq = ?, latest_seq = ?, total_events = ? WHERE id = 1',
              b.first_seq || 0,
              b.latest_seq || 0,
              b.total_events || 0
            );
          } else {
            this.ctx.storage.sql.exec(
              `INSERT INTO session_meta (id, session_id, active, active_module, model, started_at, updated_at, first_seq, latest_seq, total_events)
               VALUES (1, 'standby', 0, '', '', 0, 0, ?, ?, ?)`,
              b.first_seq || 0,
              b.latest_seq || 0,
              b.total_events || 0
            );
          }
        }

        // One-time backfill of O(1) build_runs counters for legacy rows
        const uninitRuns = this.ctx.storage.sql
          .exec<{ run_id: string }>('SELECT run_id FROM build_runs WHERE sample_count < 0 OR module_count < 0')
          .toArray();
        for (const ur of uninitRuns) {
          const sc = this.ctx.storage.sql
            .exec<{ c: number }>('SELECT COUNT(*) AS c FROM build_samples WHERE run_id = ?', ur.run_id)
            .one().c;
          const mc = this.ctx.storage.sql
            .exec<{ c: number }>('SELECT COUNT(*) AS c FROM build_modules WHERE run_id = ?', ur.run_id)
            .one().c;
          const lastSmp = this.ctx.storage.sql
            .exec<{ cpu_pct: number; ram_used_gb: number }>(
              'SELECT cpu_pct, ram_used_gb FROM build_samples WHERE run_id = ? ORDER BY seq DESC LIMIT 1',
              ur.run_id
            )
            .toArray()[0];
          this.ctx.storage.sql.exec(
            'UPDATE build_runs SET sample_count = ?, module_count = ?, last_cpu_pct = ?, last_ram_used_gb = ? WHERE run_id = ?',
            sc || 0,
            mc || 0,
            lastSmp ? lastSmp.cpu_pct : null,
            lastSmp ? lastSmp.ram_used_gb : null,
            ur.run_id
          );
        }

        // One-time bootstrap of cached archived_up_to_seq & total_build_runs scalars in session_meta
        const extraMeta = this.ctx.storage.sql
          .exec<{ archived_up_to_seq: number; total_build_runs: number }>(
            'SELECT archived_up_to_seq, total_build_runs FROM session_meta WHERE id = 1'
          )
          .toArray()[0];
        if (extraMeta && extraMeta.archived_up_to_seq === 0) {
          const manifestText = this.readManifestJson();
          if (manifestText) {
            try {
              const parsedManifest = JSON.parse(manifestText) as ArchiveManifest;
              if (parsedManifest.archived_up_to_seq > 0) {
                this.ctx.storage.sql.exec(
                  'UPDATE session_meta SET archived_up_to_seq = ? WHERE id = 1',
                  parsedManifest.archived_up_to_seq
                );
              }
            } catch (_) {}
          }
        }
        if (extraMeta && extraMeta.total_build_runs < 0) {
          const runCnt = this.ctx.storage.sql
            .exec<{ c: number }>('SELECT COUNT(*) AS c FROM build_runs')
            .one().c;
          this.ctx.storage.sql.exec(
            'UPDATE session_meta SET total_build_runs = ? WHERE id = 1',
            runCnt || 0
          );
        }

        // v4: O(log N) forever dispatch index. Existing rooms backfill in 25k-row chunks via alarm()
        // so constructor never scans a 1.2M+ row table inside blockConcurrencyWhile.
        const dpDoneRow = this.ctx.storage.sql
          .exec<{ v: string }>("SELECT v FROM archive_state WHERE k = 'dispatch_idx_done'")
          .toArray()[0];
        if (dpDoneRow?.v !== '1') {
          const bRow = this.ctx.storage.sql
            .exec<{ latest_seq: number; total_events: number }>(
              'SELECT latest_seq, total_events FROM session_meta WHERE id = 1'
            )
            .toArray()[0];
          if (!bRow || bRow.total_events <= 0 || bRow.latest_seq <= 0) {
            this.ctx.storage.sql.exec("INSERT OR REPLACE INTO archive_state (k, v) VALUES ('dispatch_idx_done', '1')");
            this.ctx.storage.sql.exec("INSERT OR REPLACE INTO archive_state (k, v) VALUES ('dispatch_idx_cursor', '0')");
            this.dispatchIdxDone = true;
            this.dispatchIdxCursor = 0;
          } else {
            const curRow = this.ctx.storage.sql
              .exec<{ v: string }>("SELECT v FROM archive_state WHERE k = 'dispatch_idx_cursor'")
              .toArray()[0];
            const startCur = curRow ? parseInt(curRow.v, 10) || bRow.latest_seq + 1 : bRow.latest_seq + 1;
            if (!curRow) {
              this.ctx.storage.sql.exec(
                "INSERT OR REPLACE INTO archive_state (k, v) VALUES ('dispatch_idx_cursor', ?)",
                String(startCur)
              );
            }
            this.dispatchIdxDone = false;
            this.dispatchIdxCursor = startCur;
            if ((await this.ctx.storage.getAlarm()) === null) {
              await this.ctx.storage.setAlarm(Date.now() + 250);
            }
          }
        } else {
          this.dispatchIdxDone = true;
          this.dispatchIdxCursor = 0;
        }

        this.ctx.storage.sql.exec(
          "INSERT OR REPLACE INTO archive_state (k, v) VALUES ('schema_ver', ?)",
          SCHEMA_VER
        );
      }

      this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    });
  }

  private readEventRows(query: string, ...bindings: (number | string)[]): StoredTraceEvent[] {
    return toStoredEvents(this.ctx.storage.sql.exec<EventRow>(query, ...bindings).toArray());
  }

  private readEventBounds(): { first_seq: number; latest_seq: number; total_events: number } {
    const row = this.ctx.storage.sql
      .exec<{ first_seq: number; latest_seq: number; total_events: number }>(
        'SELECT first_seq, latest_seq, total_events FROM session_meta WHERE id = 1'
      )
      .toArray()[0];
    return {
      first_seq: row?.first_seq || 0,
      latest_seq: row?.latest_seq || 0,
      total_events: row && row.total_events >= 0 ? row.total_events : 0,
    };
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
        first_seq: number;
        latest_seq: number;
        total_events: number;
        archived_up_to_seq: number;
      }>(
        'SELECT session_id, active, active_module, model, started_at, updated_at, first_seq, latest_seq, total_events, archived_up_to_seq FROM session_meta WHERE id = 1'
      )
      .toArray()[0];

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
      first_seq: row?.first_seq || 0,
      latest_seq: row?.latest_seq || 0,
      total_events: row && row.total_events >= 0 ? row.total_events : 0,
      viewers: this.ctx.getWebSockets().length,
      archived_up_to_seq: row?.archived_up_to_seq || 0,
    };
  }

  async getStatus(): Promise<LiveSessionState> {
    return this.readSessionState();
  }

  /**
   * Bounded O(1) tail aggregation of active & recently worked-on Lean proof modules
   * across running Colab builds, recent build_modules, active session_meta, and recent trace events.
   * Zero full-table scans; filters out non-module slugs (e.g. `PhysProof.git`).
   */
  private readActiveModules(limit = 64): LiveActiveModule[] {
    const safeLimit = Math.max(1, Math.min(128, Math.floor(limit || 64)));
    const now = Date.now();
    if (this.activeModulesCache && now - this.activeModulesCache.at < 15_000) {
      return this.activeModulesCache.modules.slice(0, safeLimit);
    }
    const freshCutoff = now - 5 * 60 * 1000;
    const activeWindowCutoff = now - 24 * 60 * 60 * 1000;
    const byMod = new Map<string, LiveActiveModule>();

    const touch = (
      mod: string,
      ts: number,
      patch: Partial<Omit<LiveActiveModule, 'module' | 'ts'>> = {},
      allowStatusUpgrade = true
    ) => {
      const clean = normalizeLeanModuleName(mod);
      if (!clean) return;
      let cur = byMod.get(clean);
      if (!cur) {
        cur = {
          module: clean,
          ts: ts || 0,
          traces: patch.traces || 0,
          elapsed_ms: patch.elapsed_ms || 0,
          status: patch.status || 'active',
        };
        if (patch.elab_ms) cur.elab_ms = patch.elab_ms;
        if (patch.kernel_ms) cur.kernel_ms = patch.kernel_ms;
        if (patch.heartbeats) cur.heartbeats = patch.heartbeats;
        if (patch.run_id) cur.run_id = patch.run_id;
        byMod.set(clean, cur);
        return;
      }
      const prevTs = cur.ts;
      const isNewerOrSame = ts >= prevTs - 2000;
      if (ts > cur.ts) cur.ts = ts;
      if (patch.traces) cur.traces += patch.traces;
      if (patch.elapsed_ms && (!cur.elapsed_ms || ts >= prevTs)) cur.elapsed_ms = patch.elapsed_ms;
      if (patch.elab_ms && (!cur.elab_ms || ts >= prevTs)) cur.elab_ms = patch.elab_ms;
      if (patch.kernel_ms && (!cur.kernel_ms || ts >= prevTs)) cur.kernel_ms = patch.kernel_ms;
      if (patch.heartbeats && (!cur.heartbeats || ts >= prevTs)) cur.heartbeats = patch.heartbeats;
      if (patch.run_id && (!cur.run_id || ts >= prevTs)) cur.run_id = patch.run_id;
      if (allowStatusUpgrade && patch.status) {
        if (cur.status === 'working') {
          if (
            (patch.status === 'built' || patch.status === 'failed') &&
            ((patch.run_id && cur.run_id && patch.run_id === cur.run_id) || isNewerOrSame)
          ) {
            cur.status = patch.status;
          }
        } else if (patch.status === 'working' && isNewerOrSame) {
          cur.status = 'working';
        } else if (cur.status === 'active' && (isNewerOrSame || ts >= prevTs - 60_000)) {
          cur.status = patch.status;
        } else if (ts > prevTs + 2000 && patch.status !== 'active') {
          cur.status = patch.status;
        }
      }
    };

    // 1. Recent Colab build runs within 24h read-side horizon (indexed by updated_at DESC; zero destructive pruning)
    const recentRuns = this.ctx.storage.sql
      .exec<{
        run_id: string;
        status: string;
        target: string;
        started_at: number;
        updated_at: number;
      }>(
        'SELECT run_id, status, target, started_at, updated_at FROM build_runs WHERE updated_at >= ? ORDER BY updated_at DESC LIMIT 12',
        activeWindowCutoff
      )
      .toArray();
    for (const r of recentRuns) {
      const isFreshRunning = r.status === 'running' && r.updated_at > freshCutoff;
      const runStatus: LiveActiveModule['status'] = isFreshRunning
        ? 'working'
        : r.status === 'failed'
          ? 'failed'
          : r.status === 'completed'
            ? 'built'
            : 'active';
      for (const tok of (r.target || '').split(/[\s+,]+/)) {
        const norm = normalizeLeanModuleName(tok);
        if (norm) {
          touch(norm, r.updated_at || 0, { status: runStatus, run_id: r.run_id });
        }
      }
    }

    // 2. Active session module (if fresh and not already finished in recent build_modules)
    const sess = this.readSessionState();
    const sessTs = sess.updated_at || sess.started_at || 0;
    const sessMod = sess.active && sessTs > freshCutoff ? normalizeLeanModuleName(sess.active_module) : '';
    if (sessMod && !byMod.has(sessMod)) {
      touch(sessMod, sessTs || now, { status: 'working' });
    }

    // 3. Recent compiled build_modules within 24h read-side horizon (PK reverse tail scan, O(200))
    const modRows = this.ctx.storage.sql
      .exec<{
        run_id: string;
        ts: number;
        module: string;
        elapsed_ms: number;
        elab_ms: number;
        kernel_ms: number;
        heartbeats: number;
        status: string;
      }>(
        'SELECT run_id, ts, module, elapsed_ms, elab_ms, kernel_ms, heartbeats, status FROM build_modules ORDER BY id DESC LIMIT 200'
      )
      .toArray();
    for (const m of modRows) {
      if ((m.ts || 0) < activeWindowCutoff) continue;
      const norm = normalizeLeanModuleName(m.module);
      if (!norm) continue;
      const st: LiveActiveModule['status'] =
        m.status === 'failed' ? 'failed' : m.status === 'ok' ? 'built' : 'active';
      touch(norm, m.ts || 0, {
        elapsed_ms: m.elapsed_ms > 0 ? Math.round(m.elapsed_ms) : 0,
        elab_ms: m.elab_ms > 0 ? Math.round(m.elab_ms) : undefined,
        kernel_ms: m.kernel_ms > 0 ? Math.round(m.kernel_ms) : undefined,
        heartbeats: m.heartbeats > 0 ? m.heartbeats : undefined,
        status: st,
        run_id: m.run_id,
      });
    }

    // 4. Recent live trace events within 24h read-side horizon (PK reverse tail scan, O(300))
    const evRows = this.ctx.storage.sql
      .exec<{ ts: number; kind: string; module: string; text: string }>(
        'SELECT ts, kind, module, text FROM events ORDER BY seq DESC LIMIT 300'
      )
      .toArray();
    for (const ev of evRows) {
      if ((ev.ts || 0) < activeWindowCutoff) continue;
      const mods = new Set<string>();
      const evMod = normalizeLeanModuleName(ev.module);
      if (evMod) mods.add(evMod);
      const builtMatch = ev.text ? BUILT_MOD_DUR_RE.exec(ev.text) : null;
      let builtMs = 0;
      if (builtMatch) {
        const bmNorm = normalizeLeanModuleName(builtMatch[1]);
        if (bmNorm) mods.add(bmNorm);
        const v = parseFloat(builtMatch[2]);
        if (Number.isFinite(v) && v > 0) builtMs = Math.round(builtMatch[3] === 's' ? v * 1000 : v);
      }
      if (ev.text) {
        for (const extracted of extractLeanModulesFromText(ev.text)) mods.add(extracted);
      }
      if (!mods.size) continue;
      const low = (ev.text || '').toLowerCase();
      let evStatus: LiveActiveModule['status'] = 'active';
      if (builtMatch || low.includes('] built ') || low.startsWith('built ')) evStatus = 'built';
      else if (low.includes(': error:') || low.startsWith('error:') || low.includes('build failed')) evStatus = 'failed';
      else if (low.includes("declaration uses 'sorry'") || low.includes('declaration uses `sorry`')) evStatus = 'sorry';
      else if (ev.ts > freshCutoff && (low.includes('] building ') || low.startsWith('building '))) evStatus = 'working';

      for (const mod of mods) {
        touch(mod, ev.ts || 0, {
          traces: 1,
          elapsed_ms: builtMatch && normalizeLeanModuleName(builtMatch[1]) === mod ? builtMs : 0,
          status: evStatus,
        });
      }
    }

    // Drop pure directory prefixes if a child module of the same prefix is present (e.g. PhysProof.Validation.RawData)
    for (const mod of [...byMod.keys()]) {
      const prefix = `${mod}.`;
      let hasChild = false;
      for (const other of byMod.keys()) {
        if (other !== mod && other.startsWith(prefix)) {
          hasChild = true;
          break;
        }
      }
      if (hasChild && (byMod.get(mod)?.elapsed_ms || 0) === 0 && (byMod.get(mod)?.traces || 0) <= 2) {
        byMod.delete(mod);
      }
    }

    const sorted = [...byMod.values()]
      .sort((a, b) => {
        const wa = a.status === 'working' ? 1 : 0;
        const wb = b.status === 'working' ? 1 : 0;
        if (wa !== wb) return wb - wa;
        if (a.ts !== b.ts) return b.ts - a.ts;
        if (a.traces !== b.traces) return b.traces - a.traces;
        return a.module.localeCompare(b.module);
      })
      .slice(0, 128);
    this.activeModulesCache = { at: now, modules: sorted };
    return sorted.slice(0, safeLimit);
  }

  async getActiveModules(limit = 64): Promise<LiveActiveModule[]> {
    return this.readActiveModules(limit);
  }

  async getEventsPage(opts: {
    before_seq?: number;
    after_seq?: number;
    limit?: number;
    kind?: string;
    module_prefix?: string;
    query?: string;
    since_ts?: number;
  } = {}): Promise<LiveEventsPage> {
    const bounds = this.readEventBounds();

    const lim = Math.max(1, Math.min(2000, Math.floor(opts.limit || 500)));
    const kindFilter = typeof opts.kind === 'string' ? opts.kind.trim().toLowerCase() : '';
    const modPrefix = typeof opts.module_prefix === 'string' ? opts.module_prefix.trim().toLowerCase() : '';
    const qFilter = typeof opts.query === 'string' ? opts.query.trim().toLowerCase() : '';
    const sinceTs = typeof opts.since_ts === 'number' && Number.isFinite(opts.since_ts) && opts.since_ts > 0
      ? Math.floor(opts.since_ts)
      : 0;
    const hasFilter = Boolean(kindFilter || modPrefix || qFilter || sinceTs > 0);
    // An empty forward page hands the caller's own cursor back, so that polling with it goes on from there.
    const emptyNextAfter =
      !(typeof opts.before_seq === 'number' && opts.before_seq > 0) && typeof opts.after_seq === 'number' && opts.after_seq > 0
        ? Math.floor(opts.after_seq)
        : 0;

    if (kindFilter === 'dispatch') {
      let idxState = this.ensureDispatchIndexState();
      if (!idxState.done) {
        const stillMore = this.backfillDispatchChunk(25_000);
        idxState = this.ensureDispatchIndexState();
        if (stillMore && (await this.ctx.storage.getAlarm()) === null) {
          try {
            await this.ctx.storage.setAlarm(Date.now() + 200);
          } catch (_) {}
        }
      }
      const hasBefore = typeof opts.before_seq === 'number' && opts.before_seq > 0;
      const isForward = !hasBefore && typeof opts.after_seq === 'number' && opts.after_seq >= 0;
      const hasSecondary = Boolean(modPrefix || qFilter || sinceTs > 0);
      const SCAN_WINDOW = 5000;
      const fetchLim = hasSecondary ? SCAN_WINDOW : lim + 1;

      let rawRows: StoredTraceEvent[];
      if (hasBefore) {
        rawRows = this.readEventRows(
          'SELECT e.seq, e.ts, e.kind, e.module, e.model, e.text, e.run_id FROM (SELECT seq FROM dispatch_events WHERE seq < ? ORDER BY seq DESC LIMIT ?) d JOIN events e ON e.seq = d.seq ORDER BY e.seq ASC',
          Math.floor(opts.before_seq!),
          fetchLim
        );
      } else if (isForward) {
        rawRows = this.readEventRows(
          'SELECT e.seq, e.ts, e.kind, e.module, e.model, e.text, e.run_id FROM (SELECT seq FROM dispatch_events WHERE seq > ? ORDER BY seq ASC LIMIT ?) d JOIN events e ON e.seq = d.seq ORDER BY e.seq ASC',
          Math.floor(opts.after_seq!),
          fetchLim
        );
      } else {
        rawRows = this.readEventRows(
          'SELECT e.seq, e.ts, e.kind, e.module, e.model, e.text, e.run_id FROM (SELECT seq FROM dispatch_events ORDER BY seq DESC LIMIT ?) d JOIN events e ON e.seq = d.seq ORDER BY e.seq ASC',
          fetchLim
        );
      }

      if (!hasSecondary) {
        const hasMoreIndexed = rawRows.length > lim;
        const events = isForward ? rawRows.slice(0, lim) : rawRows.slice(-lim);
        const firstInPage = events.length ? events[0].seq : 0;
        const lastInPage = events.length ? events[events.length - 1].seq : 0;
        return {
          first_seq: bounds.first_seq || 0,
          latest_seq: bounds.latest_seq || 0,
          total_events: bounds.total_events || 0,
          has_more_before: isForward
            ? (firstInPage > 0 && bounds.first_seq > 0 && firstInPage > bounds.first_seq)
            : (hasMoreIndexed || !idxState.done),
          has_more_after: isForward
            ? hasMoreIndexed
            : lastInPage > 0 &&
              this.ctx.storage.sql
                .exec<{ seq: number }>('SELECT seq FROM dispatch_events WHERE seq > ? LIMIT 1', lastInPage)
                .toArray().length > 0,
          next_before_seq: firstInPage || (!idxState.done ? idxState.cursor : 0),
          next_after_seq: lastInPage || emptyNextAfter,
          events,
          filtered: true,
          ...(idxState.done ? {} : { dispatch_backfilling: true }),
        };
      }

      const matched = rawRows.filter((ev) => {
        if (sinceTs > 0 && (ev.ts || 0) < sinceTs) return false;
        if (modPrefix && !(ev.module || '').toLowerCase().startsWith(modPrefix)) return false;
        if (qFilter) {
          const hay = `${ev.module || ''}\n${ev.model || ''}\n${ev.text || ''}`.toLowerCase();
          if (!hay.includes(qFilter)) return false;
        }
        return true;
      });
      const events = isForward ? matched.slice(0, lim) : matched.slice(-lim);
      const winFirst = rawRows.length ? rawRows[0].seq : 0;
      const winLast = rawRows.length ? rawRows[rawRows.length - 1].seq : 0;
      const firstInPage = events.length ? events[0].seq : winFirst;
      const lastInPage = events.length ? events[events.length - 1].seq : winLast;
      const moreInWindow = rawRows.length >= fetchLim;
      return {
        first_seq: bounds.first_seq || 0,
        latest_seq: bounds.latest_seq || 0,
        total_events: bounds.total_events || 0,
        has_more_before: !isForward && (matched.length > lim || moreInWindow || !idxState.done),
        has_more_after: isForward && (matched.length > lim || moreInWindow),
        next_before_seq: (!isForward && matched.length > lim ? firstInPage : winFirst) || (!idxState.done ? idxState.cursor : 0),
        next_after_seq: (isForward && matched.length > lim ? lastInPage : winLast) || emptyNextAfter,
        events,
        filtered: true,
        scanned_window: rawRows.length,
        ...(idxState.done ? {} : { dispatch_backfilling: true }),
      };
    }

    if (!hasFilter) {
      let events: StoredTraceEvent[];
      if (typeof opts.before_seq === 'number' && opts.before_seq > 0) {
        events = this.readEventRows(
          'SELECT seq, ts, kind, module, model, text, run_id FROM (SELECT seq, ts, kind, module, model, text, run_id FROM events WHERE seq < ? ORDER BY seq DESC LIMIT ?) ORDER BY seq ASC',
          Math.floor(opts.before_seq),
          lim
        );
      } else if (typeof opts.after_seq === 'number' && opts.after_seq >= 0) {
        events = this.readEventRows(
          'SELECT seq, ts, kind, module, model, text, run_id FROM events WHERE seq > ? ORDER BY seq ASC LIMIT ?',
          Math.floor(opts.after_seq),
          lim
        );
      } else {
        events = this.readEventRows(
          'SELECT seq, ts, kind, module, model, text, run_id FROM (SELECT seq, ts, kind, module, model, text, run_id FROM events ORDER BY seq DESC LIMIT ?) ORDER BY seq ASC',
          lim
        );
      }

      const firstInPage = events.length ? events[0].seq : 0;
      const lastInPage = events.length ? events[events.length - 1].seq : 0;
      return {
        first_seq: bounds.first_seq || 0,
        latest_seq: bounds.latest_seq || 0,
        total_events: bounds.total_events || 0,
        has_more_before: events.length > 0 && bounds.first_seq > 0 && firstInPage > bounds.first_seq,
        has_more_after: events.length > 0 && bounds.latest_seq > 0 && lastInPage < bounds.latest_seq,
        next_before_seq: firstInPage,
        next_after_seq: lastInPage || emptyNextAfter,
        events,
      };
    }

    // What agents did is a few lines among thousands from a build. SQLite skips the others, so the window can be wide.
    const isBackward = !(typeof opts.after_seq === 'number' && opts.after_seq >= 0) || Boolean(opts.before_seq && opts.before_seq > 0);
    if ((kindFilter === 'thinking' || kindFilter === 'tool') && isBackward && !modPrefix && !qFilter && !sinceTs) {
      const AGENT_WINDOW = 50_000;
      const first = bounds.first_seq || 1;
      const end = Math.min(opts.before_seq && opts.before_seq > 0 ? Math.floor(opts.before_seq) : Infinity, (bounds.latest_seq || 0) + 1);
      const start = Math.max(first, end - AGENT_WINDOW);
      const rows = this.readEventRows(
        'SELECT seq, ts, kind, module, model, text, run_id FROM (SELECT seq, ts, kind, module, model, text, run_id FROM events WHERE seq >= ? AND seq < ? AND kind = ? ORDER BY seq DESC LIMIT ?) ORDER BY seq ASC',
        start,
        end,
        kindFilter,
        lim + 1
      );
      const isFull = rows.length > lim;
      const events = rows.slice(-lim);
      const from = isFull ? events[0].seq : start;
      const lastSeq = events.length ? events[events.length - 1].seq : end - 1;
      const oldest = this.ctx.storage.sql.exec<{ ts: number }>('SELECT ts FROM events WHERE seq >= ? ORDER BY seq ASC LIMIT 1', from).toArray()[0];
      return {
        first_seq: bounds.first_seq || 0,
        latest_seq: bounds.latest_seq || 0,
        total_events: bounds.total_events || 0,
        has_more_before: from > first,
        has_more_after: lastSeq > 0 && lastSeq < (bounds.latest_seq || 0),
        next_before_seq: from,
        next_after_seq: lastSeq,
        events,
        filtered: true,
        scanned_window: Math.max(0, end - from),
        scanned_from_ts: oldest?.ts || 0,
      };
    }

    // Bounded window scan (max 5000 rows per call) keeps DO CPU O(1) even on 465k+ event rooms
    // while preserving zero deletion / zero truncation of stored history.
    const SCAN_WINDOW = 5000;
    const isForward = !(typeof opts.before_seq === 'number' && opts.before_seq > 0) &&
      typeof opts.after_seq === 'number' && opts.after_seq >= 0;
    let rawWindow: StoredTraceEvent[];
    if (typeof opts.before_seq === 'number' && opts.before_seq > 0) {
      rawWindow = this.readEventRows(
        'SELECT seq, ts, kind, module, model, text, run_id FROM (SELECT seq, ts, kind, module, model, text, run_id FROM events WHERE seq < ? ORDER BY seq DESC LIMIT ?) ORDER BY seq ASC',
        Math.floor(opts.before_seq),
        SCAN_WINDOW
      );
    } else if (isForward) {
      rawWindow = this.readEventRows(
        'SELECT seq, ts, kind, module, model, text, run_id FROM events WHERE seq > ? ORDER BY seq ASC LIMIT ?',
        Math.floor(opts.after_seq!),
        SCAN_WINDOW
      );
    } else {
      rawWindow = this.readEventRows(
        'SELECT seq, ts, kind, module, model, text, run_id FROM (SELECT seq, ts, kind, module, model, text, run_id FROM events ORDER BY seq DESC LIMIT ?) ORDER BY seq ASC',
        SCAN_WINDOW
      );
    }

    const matched = rawWindow.filter((ev) => {
      if (kindFilter && (ev.kind || '').toLowerCase() !== kindFilter) return false;
      if (sinceTs > 0 && (ev.ts || 0) < sinceTs) return false;
      if (modPrefix && !(ev.module || '').toLowerCase().startsWith(modPrefix)) return false;
      if (qFilter) {
        const hay = `${ev.module || ''}\n${ev.model || ''}\n${ev.text || ''}`.toLowerCase();
        if (!hay.includes(qFilter)) return false;
      }
      return true;
    });

    const events = isForward ? matched.slice(0, lim) : matched.slice(-lim);
    const windowFirstSeq = rawWindow.length ? rawWindow[0].seq : 0;
    const windowLastSeq = rawWindow.length ? rawWindow[rawWindow.length - 1].seq : 0;
    const firstInPage = events.length ? events[0].seq : windowFirstSeq;
    const lastInPage = events.length ? events[events.length - 1].seq : windowLastSeq;
    const nextBeforeSeq = !isForward && matched.length > lim ? firstInPage : windowFirstSeq;
    const nextAfterSeq = isForward && matched.length > lim ? lastInPage : windowLastSeq;
    return {
      first_seq: bounds.first_seq || 0,
      latest_seq: bounds.latest_seq || 0,
      total_events: bounds.total_events || 0,
      has_more_before:
        (matched.length > lim && !isForward) ||
        (windowFirstSeq > 0 && bounds.first_seq > 0 && nextBeforeSeq > bounds.first_seq),
      has_more_after:
        (matched.length > lim && isForward) ||
        (windowLastSeq > 0 && bounds.latest_seq > 0 && nextAfterSeq < bounds.latest_seq),
      next_before_seq: nextBeforeSeq,
      next_after_seq: nextAfterSeq || emptyNextAfter,
      events,
      filtered: true,
      scanned_window: rawWindow.length,
    };
  }

  /**
   * Single-RPC atomic live feed snapshot: returns status, paginated/filtered events,
   * recent build summaries, and optional active modules in one Durable Object round-trip
   * so status and events_page are always mutually consistent (eliminates cold half-nulls).
   */
  async getFeedSnapshot(opts: {
    before_seq?: number;
    after_seq?: number;
    limit?: number;
    kind?: string;
    module_prefix?: string;
    query?: string;
    since_ts?: number;
    include_builds?: boolean;
    include_active_modules?: boolean;
    builds_limit?: number;
  } = {}): Promise<LiveFeedSnapshot> {
    const status = this.readSessionState();
    const events_page = await this.getEventsPage({
      before_seq: opts.before_seq,
      after_seq: opts.after_seq,
      limit: opts.limit,
      kind: opts.kind,
      module_prefix: opts.module_prefix,
      query: opts.query,
      since_ts: opts.since_ts,
    });
    const recent_builds =
      opts.include_builds !== false
        ? this.readAllRunSummaries(Math.max(1, Math.min(MAX_RUN_SUMMARIES, opts.builds_limit || 15)))
        : [];
    const active_modules = opts.include_active_modules ? this.readActiveModules(32) : [];
    return { status, events_page, recent_builds, active_modules };
  }

  /**
   * Single-RPC compact room status + latest build header (+ optional active modules)
   * for /?log=status and physproof_overview across all 6 rooms without multi-RPC fan-out.
   */
  async getStatusAndBuildHeader(includeActiveModules = false): Promise<{
    status: LiveSessionState;
    build: Awaited<ReturnType<LiveTraceRoom['getBuildHeader']>>;
    active_modules?: LiveActiveModule[];
  }> {
    const status = this.readSessionState();
    const build = await this.getBuildHeader();
    if (includeActiveModules) {
      return { status, build, active_modules: this.readActiveModules(64) };
    }
    return { status, build };
  }

  private mapBuildRunSummary(r: BuildRunRow): BuildRunSummary {
    let host: BuildHostInfo = {};
    let sm: BuildSummaryInfo = {};
    try { host = JSON.parse(r.host_json) as BuildHostInfo; } catch (_) {}
    try { sm = JSON.parse(r.summary_json) as BuildSummaryInfo; } catch (_) {}
    return {
      run_id: r.run_id,
      status: r.status,
      target: r.target,
      started_at: r.started_at,
      updated_at: r.updated_at,
      finished_at: r.finished_at,
      elapsed_s: sm.elapsed_s || 0,
      cu_consumed: sm.cu_consumed || 0,
      cu_per_hr: sm.cu_per_hr || host.cu_per_hr || 0,
      sample_count: r.sample_count || 0,
      module_count: r.module_count || 0,
      provider: host.provider || '',
      runtime_tier: host.runtime_tier || '',
      compute_pool: host.compute_pool || '',
      accelerator: host.accelerator || '',
      cpu_model: host.cpu_model || '',
      cpu_cores: host.cpu_cores || 0,
      ram_total_gb: host.ram_total_gb || 0,
      machine_type: host.machine_type || '',
      disk_total_gb: host.disk_total_gb || 0,
      disk_free_gb: typeof host.disk_free_gb === 'number' ? host.disk_free_gb : undefined,
      distro: host.distro || '',
      lean_version: host.lean_version || '',
      asn: host.asn || '',
      as_org: host.as_org || '',
      edge_colo: host.edge_colo || '',
      country: host.country || '',
      gcp_zone: host.gcp_zone || '',
      gcp_region: host.gcp_region || '',
      exit_code: typeof sm.exit_code === 'number' ? sm.exit_code : undefined,
      last_cpu_pct: typeof r.last_cpu_pct === 'number' ? r.last_cpu_pct : undefined,
      last_ram_used_gb: typeof r.last_ram_used_gb === 'number' ? r.last_ram_used_gb : undefined,
      tally: parseTally(r.tally_json),
    };
  }

  private readAllRunSummaries(limit = MAX_RUN_SUMMARIES, offset = 0, max = MAX_RUN_SUMMARIES): BuildRunSummary[] {
    const safeLimit = Math.max(1, Math.min(max, Math.floor(limit) || MAX_RUN_SUMMARIES));
    const safeOffset = Math.max(0, Math.floor(offset) || 0);
    const rows = this.ctx.storage.sql
      .exec<BuildRunRow>(
        `SELECT run_id, status, target, started_at, updated_at, finished_at, host_json, summary_json,
                sample_count, module_count, last_cpu_pct, last_ram_used_gb, tally_json
         FROM build_runs
         ORDER BY updated_at DESC
         LIMIT ? OFFSET ?`,
        safeLimit,
        safeOffset
      )
      .toArray();

    return rows.map((r) => this.mapBuildRunSummary(r));
  }

  private readBuildSnapshot(targetRunId?: string, includeRecentRuns = true, wireSafe = false): BuildSnapshot | null {
    const latest = this.ctx.storage.sql
      .exec<BuildRunRow>(
        `SELECT * FROM build_runs ${targetRunId ? 'WHERE run_id = ?' : 'ORDER BY updated_at DESC'} LIMIT 1`,
        ...(targetRunId ? [targetRunId] : [])
      )
      .toArray()[0];

    if (!latest) return null;

    let host: BuildHostInfo = {};
    let summary: BuildSummaryInfo = {};
    try { host = JSON.parse(latest.host_json) as BuildHostInfo; } catch (_) {}
    try { summary = JSON.parse(latest.summary_json) as BuildSummaryInfo; } catch (_) {}

    // Full untruncated samples & modules for this build run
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
        gpu_pct: number | null;
        gpu_mem_gb: number | null;
      }>(
        'SELECT seq, ts, cpu_pct, ram_used_gb, ram_total_gb, disk_r_mbs, disk_w_mbs, net_rx_mbs, net_tx_mbs, load1, gpu_pct, gpu_mem_gb FROM build_samples WHERE run_id = ? ORDER BY seq ASC',
        latest.run_id
      )
      .toArray()
      .map(({ gpu_pct, gpu_mem_gb, ...rest }): BuildSampleRow => ({ ...rest, ...gpuFigures(gpu_pct, gpu_mem_gb) }));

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
        'SELECT id, ts, module, phase, elapsed_ms, elab_ms, kernel_ms, heartbeats, axioms_json, status FROM build_modules WHERE run_id = ? ORDER BY id ASC',
        latest.run_id
      )
      .toArray();

    const wired = wireSafe ? downsampleBuildSamplesForWire(samples) : { samples, total: samples.length, downsampled: false };

    return {
      run_id: latest.run_id,
      status: latest.status,
      target: latest.target,
      started_at: latest.started_at,
      updated_at: latest.updated_at,
      finished_at: latest.finished_at,
      host,
      summary,
      samples: wired.samples,
      total_samples: wired.total,
      samples_downsampled: wired.downsampled,
      tally: parseTally(latest.tally_json),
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
      recent_runs: includeRecentRuns ? this.readAllRunSummaries() : [],
    };
  }

  async getBuildSnapshot(runId?: string, opts?: { full?: boolean }): Promise<BuildSnapshot | null> {
    return this.readBuildSnapshot(runId, true, !opts?.full);
  }

  /**
   * Compact build header (<2 KB, zero sample array, active-only recent_runs) for 1-RTT GET / HTML boot payload.
   * Full untruncated samples, modules & all historical runs load lazily on #telemetry / #live via WS or /?log=builds.
   */
  async getBuildHeader(): Promise<{
    run_id: string;
    status: string;
    target: string;
    started_at: number;
    updated_at: number;
    finished_at: number;
    host: BuildHostInfo;
    summary: BuildSummaryInfo;
    sample_count: number;
    module_count: number;
    total_runs: number;
    recent_runs: BuildRunSummary[];
  } | null> {
    const latest = this.ctx.storage.sql
      .exec<BuildRunRow>('SELECT run_id, status, target, started_at, updated_at, finished_at, host_json, summary_json, sample_count, module_count FROM build_runs ORDER BY updated_at DESC LIMIT 1')
      .toArray()[0];
    if (!latest) return null;
    let host: BuildHostInfo = {};
    let summary: BuildSummaryInfo = {};
    try { host = JSON.parse(latest.host_json) as BuildHostInfo; } catch (_) {}
    try { summary = JSON.parse(latest.summary_json) as BuildSummaryInfo; } catch (_) {}

    const activeCutoff = Date.now() - 5 * 60 * 1000;
    const activeRows = this.ctx.storage.sql
      .exec<BuildRunRow>(
        `SELECT run_id, status, target, started_at, updated_at, finished_at, host_json, summary_json,
                sample_count, module_count, last_cpu_pct, last_ram_used_gb, tally_json
         FROM build_runs
         WHERE status = 'running' AND updated_at > ?
         ORDER BY updated_at DESC
         LIMIT 5`,
        activeCutoff
      )
      .toArray();
    const metaRuns = this.ctx.storage.sql
      .exec<{ total_build_runs: number }>('SELECT total_build_runs FROM session_meta WHERE id = 1')
      .toArray()[0];
    const totalRuns =
      metaRuns && metaRuns.total_build_runs >= 0
        ? Math.max(metaRuns.total_build_runs, 1)
        : Math.max(activeRows.length, 1);

    return {
      run_id: latest.run_id,
      status: latest.status,
      target: latest.target,
      started_at: latest.started_at,
      updated_at: latest.updated_at,
      finished_at: latest.finished_at,
      host,
      summary,
      sample_count: latest.sample_count > 0 ? latest.sample_count : 0,
      module_count: latest.module_count > 0 ? latest.module_count : 0,
      total_runs: totalRuns,
      recent_runs: activeRows.map((r) => this.mapBuildRunSummary(r)),
    };
  }

  async getAllBuildRuns(): Promise<BuildRunSummary[]> {
    return this.readAllRunSummaries();
  }

  async getBuildRunsPage(opts: { limit?: number; offset?: number } = {}): Promise<{
    total_runs: number;
    offset: number;
    has_more: boolean;
    runs: BuildRunSummary[];
  }> {
    const safeOffset = Math.max(0, Math.floor(opts.offset || 0));
    const runs = this.readAllRunSummaries(opts.limit, safeOffset, MAX_RUNS_PER_PAGE);
    const metaRuns = this.ctx.storage.sql
      .exec<{ total_build_runs: number }>('SELECT total_build_runs FROM session_meta WHERE id = 1')
      .toArray()[0];
    const total =
      metaRuns && metaRuns.total_build_runs >= 0
        ? Math.max(metaRuns.total_build_runs, safeOffset + runs.length)
        : safeOffset + runs.length;
    return {
      total_runs: total,
      offset: safeOffset,
      has_more: safeOffset + runs.length < total,
      runs,
    };
  }

  private recordBuildIngest(
    b: BuildIngestPayload,
    now: number,
    needFullSnapshot: boolean,
    newLines: BuildTally | null
  ): { full: BuildSnapshot | null; delta: BuildDelta | null; locked?: boolean } | null {
    const runId = cleanRunId(b.run_id);
    if (!runId) return null;

    // Append-only forever: NEVER delete or mutate finalized (`completed` / `failed`) runs.
    const existing = this.ctx.storage.sql
      .exec<{
        status: string;
        target: string;
        started_at: number;
        finished_at: number;
        host_json: string;
        summary_json: string;
        sample_count: number;
        module_count: number;
        last_cpu_pct: number | null;
        last_ram_used_gb: number | null;
        tally_json: string;
      }>('SELECT status, target, started_at, finished_at, host_json, summary_json, sample_count, module_count, last_cpu_pct, last_ram_used_gb, tally_json FROM build_runs WHERE run_id = ?', runId)
      .toArray()[0];

    if (existing && (existing.status === 'completed' || existing.status === 'failed')) {
      return { full: null, delta: null, locked: true };
    }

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
    const target = b.target || existing?.target || '';
    const startedAt = existing?.started_at || now;
    const finishedAt =
      status === 'completed' || status === 'failed' ? now : existing?.finished_at || 0;

    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    const insertedSamples: BuildDelta['samples'] = [];
    const insertedModules: BuildDelta['modules'] = [];

    if (Array.isArray(b.samples)) {
      for (const smp of b.samples) {
        if (!smp || typeof smp !== 'object') continue;
        const tsVal = typeof smp.ts === 'number' && smp.ts > 0 ? Math.floor(smp.ts) : now;
        const cpuPct = num(smp.cpu_pct);
        const ramUsed = num(smp.ram_used_gb);
        const ramTotal = num(smp.ram_total_gb);
        const diskR = num(smp.disk_r_mbs);
        const diskW = num(smp.disk_w_mbs);
        const netRx = num(smp.net_rx_mbs);
        const netTx = num(smp.net_tx_mbs);
        const load1 = num(smp.load1);
        const gpu = gpuFigures(smp.gpu_pct, smp.gpu_mem_gb);
        const row = this.ctx.storage.sql
          .exec<{ seq: number }>(
            `INSERT INTO build_samples (run_id, ts, cpu_pct, ram_used_gb, ram_total_gb, disk_r_mbs, disk_w_mbs, net_rx_mbs, net_tx_mbs, load1, gpu_pct, gpu_mem_gb)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING seq`,
            runId,
            tsVal,
            cpuPct,
            ramUsed,
            ramTotal,
            diskR,
            diskW,
            netRx,
            netTx,
            load1,
            gpu.gpu_pct ?? null,
            gpu.gpu_mem_gb ?? null
          )
          .one();
        insertedSamples.push({
          seq: row.seq,
          ts: tsVal,
          cpu_pct: cpuPct,
          ram_used_gb: ramUsed,
          ram_total_gb: ramTotal,
          disk_r_mbs: diskR,
          disk_w_mbs: diskW,
          net_rx_mbs: netRx,
          net_tx_mbs: netTx,
          load1,
          ...gpu,
        });
      }
    }

    if (Array.isArray(b.modules)) {
      for (const m of b.modules) {
        if (!m || typeof m.module !== 'string' || !m.module) continue;
        const axioms = Array.isArray(m.axioms)
          ? m.axioms.filter((a): a is string => typeof a === 'string')
          : [];
        const tsVal = typeof m.ts === 'number' && m.ts > 0 ? Math.floor(m.ts) : now;
        const phase = m.phase || 'compile';
        const elapsedMs = num(m.elapsed_ms);
        const elabMs = num(m.elab_ms);
        const kernelMs = num(m.kernel_ms);
        const hb = Math.max(0, Math.floor(num(m.heartbeats)));
        const st = m.status || 'ok';
        const row = this.ctx.storage.sql
          .exec<{ id: number }>(
            `INSERT INTO build_modules (run_id, ts, module, phase, elapsed_ms, elab_ms, kernel_ms, heartbeats, axioms_json, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
            runId,
            tsVal,
            m.module,
            phase,
            elapsedMs,
            elabMs,
            kernelMs,
            hb,
            JSON.stringify(axioms),
            st
          )
          .one();
        insertedModules.push({
          id: row.id,
          ts: tsVal,
          module: m.module,
          phase,
          elapsed_ms: elapsedMs,
          elab_ms: elabMs,
          kernel_ms: kernelMs,
          heartbeats: hb,
          axioms,
          status: st,
        });
      }
    }

    const lastSmp = insertedSamples.length ? insertedSamples[insertedSamples.length - 1] : null;
    const nextSampleCount = (existing && existing.sample_count >= 0 ? existing.sample_count : 0) + insertedSamples.length;
    const nextModuleCount = (existing && existing.module_count >= 0 ? existing.module_count : 0) + insertedModules.length;
    const nextLastCpu = lastSmp ? lastSmp.cpu_pct : existing?.last_cpu_pct ?? null;
    const nextLastRam = lastSmp ? lastSmp.ram_used_gb : existing?.last_ram_used_gb ?? null;
    const tallyJson = this.nextTallyJson(runId, existing, newLines);

    this.ctx.storage.sql.exec(
      `INSERT INTO build_runs (run_id, status, target, started_at, updated_at, finished_at, host_json, summary_json, sample_count, module_count, last_cpu_pct, last_ram_used_gb, tally_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(run_id) DO UPDATE SET
         status = excluded.status,
         target = excluded.target,
         updated_at = excluded.updated_at,
         finished_at = excluded.finished_at,
         host_json = excluded.host_json,
         summary_json = excluded.summary_json,
         sample_count = excluded.sample_count,
         module_count = excluded.module_count,
         last_cpu_pct = excluded.last_cpu_pct,
         last_ram_used_gb = excluded.last_ram_used_gb,
         tally_json = excluded.tally_json
       WHERE build_runs.status NOT IN ('completed', 'failed')`,
      runId,
      status,
      target,
      startedAt,
      now,
      finishedAt,
      JSON.stringify(mergedHost),
      JSON.stringify(mergedSummary),
      nextSampleCount,
      nextModuleCount,
      nextLastCpu,
      nextLastRam,
      tallyJson
    );

    if (!existing) {
      this.ctx.storage.sql.exec(
        'UPDATE session_meta SET total_build_runs = CASE WHEN total_build_runs < 0 THEN 1 ELSE total_build_runs + 1 END WHERE id = 1'
      );
    }

    const delta: BuildDelta = {
      run_id: runId,
      status,
      target,
      started_at: startedAt,
      updated_at: now,
      finished_at: finishedAt,
      ...(b.host ? { host: mergedHost as BuildHostInfo } : {}),
      ...(b.summary ? { summary: mergedSummary as BuildSummaryInfo } : {}),
      samples: insertedSamples,
      modules: insertedModules,
      ...(lastSmp ? { last_cpu_pct: lastSmp.cpu_pct, last_ram_used_gb: lastSmp.ram_used_gb } : {}),
      tally: parseTally(tallyJson),
    };

    const full = needFullSnapshot || !existing ? this.readBuildSnapshot(runId, true, true) : null;
    return { full, delta };
  }

  /**
   * Seal unarchived live-feed events into immutable NDJSON chunks in R2 with bare-metal Wasm CRC32.
   * When `forcePartial` is false, only full 500-event chunks are sealed; when true, seals up to latest_seq.
   * Also builds non-destructive 10,000-event (20x500) rollup super-chunks so full NDJSON export never
   * approaches Cloudflare's 1,000-subrequest limit, and archives each build run only when changed.
   */
  async syncArchiveToR2(roomName: string, forcePartial = false): Promise<LiveArchiveSyncResult> {
    while (this.archiveInFlight) {
      const active = this.archiveInFlight;
      if (!forcePartial) {
        return active;
      }
      try {
        await active;
      } catch (_) {}
    }
    const run = this.runSyncArchiveToR2(roomName, forcePartial);
    this.archiveInFlight = run;
    try {
      return await run;
    } finally {
      if (this.archiveInFlight === run) {
        this.archiveInFlight = null;
      }
    }
  }

  /** The stored archive manifest: the row 'manifest', and the rows 'manifest_part_…' that follow it when it is long. */
  private readManifestJson(): string {
    return this.ctx.storage.sql
      .exec<{ v: string }>("SELECT v FROM archive_state WHERE k = 'manifest' OR k GLOB 'manifest_part_*' ORDER BY k")
      .toArray()
      .map((row) => row.v)
      .join('');
  }

  private writeManifestJson(json: string): void {
    this.ctx.storage.sql.exec("DELETE FROM archive_state WHERE k GLOB 'manifest_part_*'");
    for (let i = 0; i === 0 || i * MANIFEST_PART_CHARS < json.length; i++) {
      this.ctx.storage.sql.exec(
        `INSERT INTO archive_state (k, v) VALUES (?, ?)
         ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
        i === 0 ? 'manifest' : `manifest_part_${String(i).padStart(4, '0')}`,
        json.slice(i * MANIFEST_PART_CHARS, (i + 1) * MANIFEST_PART_CHARS)
      );
    }
  }

  private async runSyncArchiveToR2(
    roomName: string,
    forcePartial: boolean
  ): Promise<LiveArchiveSyncResult> {
    const safeRoom = roomName.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'main';
    const manifestText = this.readManifestJson();
    let manifest: ArchiveManifest = {
      stream: `live:${safeRoom}`,
      updated_at: 0,
      total_archived_events: 0,
      archived_up_to_seq: 0,
      chunks: [],
    };
    if (manifestText) {
      try { manifest = JSON.parse(manifestText) as ArchiveManifest; } catch (_) {}
    }

    const latestSeq = this.readEventBounds().latest_seq;

    let cursor = manifest.archived_up_to_seq || 0;
    let written = 0;

    while (cursor < latestSeq && written < MAX_CHUNKS_PER_SYNC) {
      const batch = this.readEventRows(
        'SELECT seq, ts, kind, module, model, text, run_id FROM events WHERE seq > ? ORDER BY seq ASC LIMIT ?',
        cursor,
        ARCHIVE_CHUNK_SIZE
      );
      if (!batch.length) break;
      if (!forcePartial && batch.length < ARCHIVE_CHUNK_SIZE) break;

      const minSeq = batch[0].seq;
      const maxSeq = batch[batch.length - 1].seq;
      const ndjson = batch.map((ev) => JSON.stringify(ev)).join('\n') + '\n';
      const bytes = new TextEncoder().encode(ndjson);
      const crc = crc32HexWasm(bytes);
      const prevSha = manifest.chain_tip_sha256 || ZERO_SHA256;
      const chunkSha = await sha256ChainHex(prevSha, bytes);
      const key = `archive/live/${safeRoom}/events-${padSeq(minSeq)}-${padSeq(maxSeq)}.ndjson`;

      await this.env.CORPUS_R2.put(key, bytes, {
        httpMetadata: { contentType: 'application/x-ndjson; charset=utf-8' },
        customMetadata: {
          stream: `live:${safeRoom}`,
          min_seq: String(minSeq),
          max_seq: String(maxSeq),
          count: String(batch.length),
          crc32: crc,
          prev_sha256: prevSha,
          sha256: chunkSha,
        },
      });

      const metaEntry: ArchiveChunkMeta = {
        key,
        min_seq: minSeq,
        max_seq: maxSeq,
        count: batch.length,
        bytes: bytes.byteLength,
        crc32: crc,
        prev_sha256: prevSha,
        sha256: chunkSha,
        sealed_at: Date.now(),
      };
      // Replace any partial chunk with same min_seq if re-sealing, otherwise append
      const existingIdx = manifest.chunks.findIndex((c) => c.min_seq === minSeq && c.max_seq === maxSeq);
      if (existingIdx >= 0) {
        manifest.chunks[existingIdx] = metaEntry;
      } else {
        manifest.chunks.push(metaEntry);
      }
      manifest.chain_tip_sha256 = chunkSha;
      manifest.archived_up_to_seq = maxSeq;
      manifest.total_archived_events = manifest.chunks.reduce((acc, c) => acc + c.count, 0);
      manifest.updated_at = Date.now();
      cursor = maxSeq;
      written += 1;
    }

    // Build additive <=8 MiB rollup super-chunks (up to 20x500 events) from SQLite (NEVER deleting raw 500-event chunks!)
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

      const rollupRows = this.readEventRows(
        'SELECT seq, ts, kind, module, model, text, run_id FROM events WHERE seq >= ? AND seq <= ? ORDER BY seq ASC',
        rMin,
        rMax
      );
      if (!rollupRows.length) break;

      const ndjson = rollupRows.map((ev) => JSON.stringify(ev)).join('\n') + '\n';
      const bytes = new TextEncoder().encode(ndjson);
      const crc = crc32HexWasm(bytes);
      const key = `archive/live/${safeRoom}/rollup-${padSeq(rMin)}-${padSeq(rMax)}.ndjson`;

      await this.env.CORPUS_R2.put(key, bytes, {
        httpMetadata: { contentType: 'application/x-ndjson; charset=utf-8' },
        customMetadata: {
          stream: `live:${safeRoom}`,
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
      if (existingIdx >= 0) {
        manifest.rollups[existingIdx] = rollupMeta;
      } else {
        manifest.rollups.push(rollupMeta);
      }
      manifest.updated_at = Date.now();
      rollupCursor = rMax;
      chunkOff += batchLen;
      rollupsWritten += 1;
    }

    // Archive each historical build run permanently into R2 only when unarchived or updated (eliminates zombie 'running' write amplification)
    const runs = this.readAllRunSummaries();
    const archiveNow = Date.now();
    const archivedStateRows = this.ctx.storage.sql
      .exec<{ k: string; v: string }>("SELECT k, v FROM archive_state WHERE k LIKE 'archived_build_%'")
      .toArray();
    const archivedState = new Map<string, string>();
    for (const row of archivedStateRows) archivedState.set(row.k, row.v);

    for (const run of runs) {
      const doneKey = `archived_build_${run.run_id}`;
      const tsKey = `archived_build_ts_${run.run_id}`;
      const legacyAlready = archivedState.get(doneKey);
      const archivedTsRaw = archivedState.get(tsKey);
      const parsedTs = archivedTsRaw !== undefined ? Number(archivedTsRaw) : NaN;
      const hasArchivedTs = Number.isFinite(parsedTs);
      const isEffectivelyRunning =
        run.status === 'running' && archiveNow - run.updated_at < BUILD_STALE_MS;

      const shouldArchiveRun =
        (!hasArchivedTs && (!legacyAlready || run.status === 'running')) ||
        (hasArchivedTs && parsedTs < run.updated_at) ||
        (forcePartial && !legacyAlready && !hasArchivedTs);

      if (shouldArchiveRun) {
        if (safeRoom === 'engine' && run.status !== 'completed' && run.status !== 'failed') {
          continue;
        }
        const snap = this.readBuildSnapshot(run.run_id, false, false);
        if (snap) {
          const r2Key = `archive/builds/${safeRoom}/${run.run_id}.json`;
          let allowWrite = true;
          if (safeRoom === 'engine') {
            const existingObj = await this.env.CORPUS_R2.head(r2Key);
            if (existingObj) allowWrite = false;
          }
          if (allowWrite) {
            const body = JSON.stringify(snap);
            await this.env.CORPUS_R2.put(r2Key, body, {
              httpMetadata: { contentType: 'application/json; charset=utf-8' },
              customMetadata: { crc32: crc32HexWasm(body) },
            });
          }
          this.ctx.storage.sql.exec(
            `INSERT INTO archive_state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
            tsKey,
            String(run.updated_at)
          );
          if (!isEffectivelyRunning) {
            this.ctx.storage.sql.exec(
              `INSERT INTO archive_state (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`,
              doneKey,
              String(Date.now())
            );
          }
        }
      }
    }

    if (written > 0 || rollupsWritten > 0 || forcePartial) {
      const manifestJson = JSON.stringify(manifest);
      this.writeManifestJson(manifestJson);
      if (written > 0 || forcePartial) {
        this.ctx.storage.sql.exec(
          'UPDATE session_meta SET archived_up_to_seq = ? WHERE id = 1',
          manifest.archived_up_to_seq || 0
        );
      }
      await this.env.CORPUS_R2.put(`archive/live/${safeRoom}/manifest.json`, manifestJson, {
        httpMetadata: { contentType: 'application/json; charset=utf-8' },
      });
    }

    // If capped at MAX_CHUNKS_PER_SYNC with full chunks still pending, schedule continuation alarm
    if (latestSeq - (manifest.archived_up_to_seq || 0) >= ARCHIVE_CHUNK_SIZE) {
      this.pendingArchiveRoom = safeRoom;
      try {
        await this.ctx.storage.setAlarm(Date.now() + 2000);
      } catch (_) {}
    }

    return {
      room: safeRoom,
      chunks_written: written,
      rollups_written: rollupsWritten,
      archived_up_to_seq: manifest.archived_up_to_seq,
      latest_seq: latestSeq,
    };
  }

  private ensureDispatchIndexState(): { done: boolean; cursor: number } {
    if (this.dispatchIdxDone !== null) {
      return { done: this.dispatchIdxDone, cursor: this.dispatchIdxCursor };
    }
    const doneRow = this.ctx.storage.sql
      .exec<{ v: string }>("SELECT v FROM archive_state WHERE k = 'dispatch_idx_done'")
      .toArray()[0];
    if (doneRow?.v === '1') {
      this.dispatchIdxDone = true;
      this.dispatchIdxCursor = 0;
      return { done: true, cursor: 0 };
    }
    const curRow = this.ctx.storage.sql
      .exec<{ v: string }>("SELECT v FROM archive_state WHERE k = 'dispatch_idx_cursor'")
      .toArray()[0];
    const bounds = this.readEventBounds();
    if (bounds.total_events <= 0 || bounds.latest_seq <= 0) {
      this.ctx.storage.sql.exec("INSERT OR REPLACE INTO archive_state (k, v) VALUES ('dispatch_idx_done', '1')");
      this.ctx.storage.sql.exec("INSERT OR REPLACE INTO archive_state (k, v) VALUES ('dispatch_idx_cursor', '0')");
      this.dispatchIdxDone = true;
      this.dispatchIdxCursor = 0;
      return { done: true, cursor: 0 };
    }
    const cur = curRow ? parseInt(curRow.v, 10) || bounds.latest_seq + 1 : bounds.latest_seq + 1;
    this.dispatchIdxDone = false;
    this.dispatchIdxCursor = cur;
    return { done: false, cursor: cur };
  }

  /** Scan one bounded backward seq slice into `dispatch_events` so large rooms index without stalling. */
  private backfillDispatchChunk(maxRows = 25_000): boolean {
    const st = this.ensureDispatchIndexState();
    if (st.done) return false;
    const bounds = this.readEventBounds();
    const firstSeq = bounds.first_seq || 1;
    const hi = st.cursor > 0 ? st.cursor : bounds.latest_seq + 1;
    if (hi <= firstSeq) {
      this.ctx.storage.sql.exec("INSERT OR REPLACE INTO archive_state (k, v) VALUES ('dispatch_idx_done', '1')");
      this.ctx.storage.sql.exec("INSERT OR REPLACE INTO archive_state (k, v) VALUES ('dispatch_idx_cursor', '0')");
      this.dispatchIdxDone = true;
      this.dispatchIdxCursor = 0;
      return false;
    }
    const lo = Math.max(firstSeq, hi - Math.max(1000, maxRows));
    const rows = this.ctx.storage.sql
      .exec<{ seq: number; text: string }>(
        "SELECT seq, text FROM events WHERE seq >= ? AND seq < ? AND kind = 'status' AND LTRIM(text, ' \t\r\n') LIKE '[DISPATCH%'",
        lo,
        hi
      )
      .toArray();
    for (const r of rows) {
      if (isDispatchEventText(r.text)) {
        this.ctx.storage.sql.exec('INSERT OR IGNORE INTO dispatch_events (seq) VALUES (?)', r.seq);
      }
    }
    if (lo <= firstSeq) {
      this.ctx.storage.sql.exec("INSERT OR REPLACE INTO archive_state (k, v) VALUES ('dispatch_idx_done', '1')");
      this.ctx.storage.sql.exec("INSERT OR REPLACE INTO archive_state (k, v) VALUES ('dispatch_idx_cursor', '0')");
      this.dispatchIdxDone = true;
      this.dispatchIdxCursor = 0;
      return false;
    }
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO archive_state (k, v) VALUES ('dispatch_idx_cursor', ?)",
      String(lo)
    );
    this.dispatchIdxDone = false;
    this.dispatchIdxCursor = lo;
    return true;
  }

  async alarm(): Promise<void> {
    const moreRuns = this.countNextRun();
    const moreDispatches = this.backfillDispatchChunk();
    if (moreRuns || moreDispatches) await this.ctx.storage.setAlarm(Date.now() + 200);
    let room = this.pendingArchiveRoom;
    if (!room) {
      const manifestText = this.readManifestJson();
      if (manifestText) {
        try {
          const parsed = JSON.parse(manifestText) as { stream?: string };
          if (parsed.stream && parsed.stream.startsWith('live:')) {
            room = parsed.stream.slice(5);
          }
        } catch (_) {}
      }
    }
    this.pendingArchiveRoom = null;
    if (room) {
      await this.syncArchiveToR2(room, false);
      if (moreRuns || moreDispatches) await this.ctx.storage.setAlarm(Date.now() + 200);
    }
  }

  /** The lines stored just before `seq`, oldest first. */
  private readLinesBefore(seq: number): StoredTraceEvent[] {
    return this.readEventRows(
      'SELECT seq, ts, kind, module, model, text, run_id FROM events WHERE seq < ? ORDER BY seq DESC LIMIT ?',
      seq,
      TALLY_CONTEXT_LINES
    ).reverse();
  }

  /** Count the lines just stored. Null when they could not be counted; storing them must never depend on this. */
  private countNewLines(lines: StoredTraceEvent[]): BuildTally | null {
    if (!lines.length) return emptyTally();
    try {
      if (this.lineClassifier.needsContext) this.lineClassifier.prime(this.readLinesBefore(lines[0].seq));
      return tallyLines(lines, this.lineClassifier.classify(lines), (_, i) => Boolean(lines[i].run_id));
    } catch (err) {
      this.lineClassifier.reset();
      console.error(JSON.stringify({ event: 'build_tally_err', error: String(err) }));
      return null;
    }
  }

  /** Count a run from its stored lines: once for each run that began before totals were kept, or after a failure. */
  private countStoredRun(runId: string, startedAt: number, endedAt: number): string {
    const slackMs = 10 * 60 * 1000;
    const span = this.ctx.storage.sql
      .exec<{ first_seq: number | null; last_seq: number | null; first_ts: number | null }>(
        'SELECT MIN(seq) AS first_seq, MAX(seq) AS last_seq, MIN(ts) AS first_ts FROM events WHERE ts >= ? AND ts <= ? AND run_id = ?',
        startedAt - slackMs,
        endedAt + slackMs,
        runId
      )
      .one();
    if (!span.first_seq || !span.last_seq) return '{}';
    const classifier = new LineClassifier(logWasmModule);
    let total = emptyTally();
    let cursor = span.first_seq - 1;
    while (cursor < span.last_seq) {
      // Lines from other builds are read too, because each line is classified in the light of the one above it.
      const page = this.readEventRows(
        'SELECT seq, ts, kind, module, model, text, run_id FROM events WHERE seq > ? AND seq <= ? ORDER BY seq ASC LIMIT 2000',
        cursor,
        span.last_seq
      );
      if (!page.length) break;
      if (classifier.needsContext) classifier.prime(this.readLinesBefore(page[0].seq));
      total = addTally(total, tallyLines(page, classifier.classify(page), (_, i) => page[i].run_id === runId));
      cursor = page[page.length - 1].seq;
    }
    if (Number(span.first_ts) > startedAt + 60_000) total.partial = true;
    return JSON.stringify(total);
  }

  private nextTallyJson(
    runId: string,
    stored: { tally_json: string; started_at: number } | undefined,
    added: BuildTally | null
  ): string {
    if (added && !stored) return JSON.stringify(added);
    if (added && stored?.tally_json) {
      return JSON.stringify(addTally(parseTally(stored.tally_json) ?? emptyTally(), added));
    }
    try {
      const now = Date.now();
      return this.countStoredRun(runId, stored?.started_at || now, now);
    } catch (err) {
      console.error(JSON.stringify({ event: 'build_recount_err', error: String(err) }));
      return '';
    }
  }

  /** Count one recent run that has no totals yet. Returns whether there was one. */
  private countNextRun(): boolean {
    const run = this.ctx.storage.sql
      .exec<{ run_id: string; started_at: number; updated_at: number }>(
        `SELECT run_id, started_at, updated_at
         FROM (SELECT run_id, started_at, updated_at, tally_json FROM build_runs ORDER BY updated_at DESC LIMIT ?)
         WHERE tally_json = '' LIMIT 1`,
        MAX_RUN_SUMMARIES
      )
      .toArray()[0];
    if (!run) return false;
    let json = '{}';
    try {
      json = this.countStoredRun(run.run_id, run.started_at, run.updated_at);
    } catch (err) {
      console.error(JSON.stringify({ event: 'build_recount_err', error: String(err) }));
    }
    this.ctx.storage.sql.exec('UPDATE build_runs SET tally_json = ? WHERE run_id = ?', json, run.run_id);
    return true;
  }

  /**
   * Which build a batch of lines belongs to. Batches carrying telemetry name their run directly; text-only batches
   * from the same build only repeat it as `session_id`, so that is trusted only when it matches a registered run.
   */
  private resolveBatchRunId(batch: IngestBatch): string {
    const direct = cleanRunId(batch.build?.run_id);
    if (direct) return direct;
    const viaSession = cleanRunId(batch.session_id);
    if (!viaSession) return '';
    const known = this.ctx.storage.sql
      .exec<{ run_id: string }>("SELECT run_id FROM build_runs WHERE run_id = ? AND status = 'running' LIMIT 1", viaSession)
      .toArray()[0];
    return known ? known.run_id : '';
  }

  /** The batch as it is stored and shown: without keys, tokens, addresses and home folders. */
  private withoutSecrets(raw: IngestBatch): IngestBatch {
    const session = String(raw.session_id || '');
    const keys = this.openKeys.get(session) ?? new KeyLines();
    const events = Array.isArray(raw.events)
      ? raw.events.flatMap((ev) => {
          if (ev?.kind !== 'lean' || typeof ev.text !== 'string') return [ev];
          const text = keys.clean(ev.text);
          return text === null ? [] : [{ ...ev, text }];
        })
      : raw.events;
    if (keys.open && raw.active !== false) this.openKeys.set(session, keys);
    else this.openKeys.delete(session);
    return scrubValue({ ...raw, events });
  }

  async ingest(batch: IngestBatch): Promise<{
    ok: boolean;
    error?: string;
    latest_seq: number;
    total_events: number;
    viewers: number;
    should_archive: boolean;
    build?: BuildSnapshot | null;
    build_delta?: BuildDelta | null;
  }> {
    batch = this.withoutSecrets(batch);
    const now = Date.now();
    const prev = this.readSessionState();

    const rowCount =
      (Array.isArray(batch.events) ? batch.events.length : 0) +
      (Array.isArray(batch.build?.samples) ? batch.build.samples.length : 0) +
      (Array.isArray(batch.build?.modules) ? batch.build.modules.length : 0);
    if (rowCount > MAX_INGEST_ROWS) {
      return {
        ok: false,
        error: 'ingest_too_many_rows',
        latest_seq: prev.latest_seq,
        total_events: prev.total_events,
        viewers: prev.viewers,
        should_archive: false,
      };
    }

    if (batch.build && typeof batch.build === 'object') {
      const checkRunId = cleanRunId(batch.build.run_id);
      if (checkRunId) {
        const curRun = this.ctx.storage.sql
          .exec<{ status: string }>('SELECT status FROM build_runs WHERE run_id = ? LIMIT 1', checkRunId)
          .toArray()[0];
        if (curRun && (curRun.status === 'completed' || curRun.status === 'failed')) {
          return {
            ok: false,
            error: 'run_finalized_immutable',
            latest_seq: prev.latest_seq,
            total_events: prev.total_events,
            viewers: prev.viewers,
            should_archive: false,
          };
        }
      }
    }

    const sessionId = batch.session_id || prev.session_id || 'live';
    // Notes (`scripts/live_note.py`) tell of work elsewhere. They must not make this room look as if it were compiling.
    const isNotes = Array.isArray(batch.events) && batch.events.length > 0 && batch.events.every((ev) => ev?.module?.startsWith?.('note:'));
    const active = typeof batch.active === 'boolean' ? (batch.active ? 1 : 0) : isNotes ? Number(prev.active) : 1;
    const activeModule =
      typeof batch.active_module === 'string' ? batch.active_module : prev.active_module;
    const model = typeof batch.model === 'string' && batch.model ? batch.model : prev.model;
    const startedAt = prev.started_at && prev.session_id === sessionId ? prev.started_at : now;

    const inserted: StoredTraceEvent[] = [];
    const eventRunId = this.resolveBatchRunId(batch);

    // Append-only forever: `batch.clear` NEVER deletes events; emit a non-destructive session marker instead.
    if (batch.clear) {
      const markerText = `--- session started: ${sessionId} (forever append-only log preserved) ---`;
      const row = this.ctx.storage.sql
        .exec<{ seq: number }>(
          'INSERT INTO events (ts, kind, module, model, text) VALUES (?, ?, ?, ?, ?) RETURNING seq',
          now,
          'status',
          activeModule,
          model,
          markerText
        )
        .one();
      inserted.push({ seq: row.seq, ts: now, kind: 'status', module: activeModule, model, text: markerText });
    }

    const incoming = Array.isArray(batch.events) ? batch.events : [];
    for (const ev of incoming) {
      if (!ev || typeof ev.text !== 'string' || !ev.text.length) continue;
      const kind = ['thinking', 'tool', 'lean', 'status'].includes(ev.kind) ? ev.kind : 'status';
      const ts = typeof ev.ts === 'number' && ev.ts > 0 ? Math.floor(ev.ts) : now;
      // A line of Lean names its file. The module that a sender adds is often another one, or only the target of the build.
      const mod = kind === 'lean' ? moduleOfLeanLine(ev.text) || ev.module || '' : ev.module || activeModule || '';
      const mdl = ev.model || model || '';
      // Never truncate text: split only if a single event exceeds 512 KiB SQLite comfort size
      for (let off = 0; off < ev.text.length; off += MAX_SINGLE_ROW_CHARS) {
        const part = ev.text.slice(off, off + MAX_SINGLE_ROW_CHARS);
        const row = this.ctx.storage.sql
          .exec<{ seq: number }>(
            'INSERT INTO events (ts, kind, module, model, text, run_id) VALUES (?, ?, ?, ?, ?, ?) RETURNING seq',
            ts,
            kind,
            mod,
            mdl,
            part,
            eventRunId
          )
          .one();
        if (kind === 'status' && off === 0 && isDispatchEventText(part)) {
          this.ctx.storage.sql.exec('INSERT OR IGNORE INTO dispatch_events (seq) VALUES (?)', row.seq);
        }
        inserted.push({
          seq: row.seq,
          ts,
          kind,
          module: mod,
          model: mdl,
          text: part,
          ...(eventRunId ? { run_id: eventRunId } : {}),
        });
      }
    }

    const newLines = this.countNewLines(inserted);
    if (eventRunId && inserted.length && !batch.build) {
      const run = this.ctx.storage.sql
        .exec<{ tally_json: string; started_at: number }>(
          'SELECT tally_json, started_at FROM build_runs WHERE run_id = ?',
          eventRunId
        )
        .toArray()[0];
      if (run) {
        this.ctx.storage.sql.exec(
          'UPDATE build_runs SET tally_json = ? WHERE run_id = ?',
          this.nextTallyJson(eventRunId, run, newLines),
          eventRunId
        );
      }
    }

    const nextFirstSeq = prev.first_seq > 0 ? prev.first_seq : inserted.length ? inserted[0].seq : 0;
    const nextLatestSeq = inserted.length ? inserted[inserted.length - 1].seq : prev.latest_seq;
    const nextTotalEvents = prev.total_events + inserted.length;

    // Single O(1) session_meta upsert maintaining first_seq/latest_seq/total_events with zero table scans
    this.ctx.storage.sql.exec(
      `INSERT INTO session_meta (id, session_id, active, active_module, model, started_at, updated_at, first_seq, latest_seq, total_events)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         session_id = excluded.session_id,
         active = excluded.active,
         active_module = excluded.active_module,
         model = excluded.model,
         started_at = excluded.started_at,
         updated_at = excluded.updated_at,
         first_seq = excluded.first_seq,
         latest_seq = excluded.latest_seq,
         total_events = excluded.total_events`,
      sessionId,
      active,
      activeModule,
      model,
      startedAt,
      isNotes ? prev.updated_at : now,
      nextFirstSeq,
      nextLatestSeq,
      nextTotalEvents
    );

    let buildSnap: BuildSnapshot | null = null;
    let buildDelta: BuildDelta | null = null;
    if (batch.build && typeof batch.build === 'object') {
      const needFull =
        batch.build.status === 'completed' ||
        batch.build.status === 'failed' ||
        Boolean(batch.build.host);
      const bRes = this.recordBuildIngest(batch.build, now, needFull, newLines);
      if (bRes?.locked) {
        return {
          ok: false,
          error: 'run_finalized_immutable',
          latest_seq: prev.latest_seq,
          total_events: prev.total_events,
          viewers: prev.viewers,
          should_archive: false,
        };
      }
      if (bRes) {
        buildSnap = bRes.full;
        buildDelta = bRes.delta;
      }
    }

    const state: LiveSessionState = {
      session_id: sessionId,
      active: active === 1,
      active_module: activeModule,
      model,
      started_at: startedAt,
      updated_at: isNotes ? prev.updated_at : now,
      first_seq: nextFirstSeq,
      latest_seq: nextLatestSeq,
      total_events: nextTotalEvents,
      viewers: this.ctx.getWebSockets().length,
      archived_up_to_seq: prev.archived_up_to_seq || 0,
    };
    this.activeModulesCache = null;

    // O(1) check from cached session_meta scalar whether a 500-event R2 archive chunk is ready to seal
    const shouldArchive = state.latest_seq - (prev.archived_up_to_seq || 0) >= ARCHIVE_CHUNK_SIZE;

    // Send lightweight O(delta) build_delta on 500ms sample ticks instead of re-sending 95 KB+ full snapshots!
    const frame = JSON.stringify({
      type: 'batch',
      session: state,
      events: inserted,
      ...(buildSnap ? { build: buildSnap } : buildDelta ? { build_delta: buildDelta } : {}),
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

    return {
      ok: true,
      latest_seq: state.latest_seq,
      total_events: state.total_events,
      viewers: state.viewers,
      should_archive: shouldArchive,
      ...(buildSnap ? { build: buildSnap } : {}),
      ...(buildDelta ? { build_delta: buildDelta } : {}),
    };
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

    // Send instant tail window on connect (<=300 events & <=256 KiB text) or catch-up delta (<=1000 events & <=256 KiB text);
    // client automatically backfills ALL older events back to `first_seq` via GET /?log=live with zero truncation.
    const rawReplay =
      sinceSeq > 0
        ? this.readEventRows(
          'SELECT seq, ts, kind, module, model, text, run_id FROM events WHERE seq > ? ORDER BY seq ASC LIMIT 1000',
          sinceSeq
        )
        : this.readEventRows(
          'SELECT seq, ts, kind, module, model, text, run_id FROM (SELECT seq, ts, kind, module, model, text, run_id FROM events ORDER BY seq DESC LIMIT ?) ORDER BY seq ASC',
          HELLO_TAIL_EVENTS
        );
    const replay = boundHelloEvents(rawReplay, sinceSeq === 0, HELLO_MAX_TEXT_CHARS);

    const firstInReplay = replay.length ? replay[0].seq : 0;
    const lastInReplay = replay.length ? replay[replay.length - 1].seq : 0;
    const buildSnap = this.readBuildSnapshot(undefined, true, true);
    const activeModules = this.readActiveModules(64);
    server.send(
      JSON.stringify({
        type: 'hello',
        session: state,
        events: replay,
        has_more_before: sinceSeq === 0 && replay.length > 0 && firstInReplay > state.first_seq,
        has_more_after: sinceSeq > 0 && replay.length > 0 && lastInReplay < state.latest_seq,
        build: buildSnap,
        active_modules: activeModules,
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
