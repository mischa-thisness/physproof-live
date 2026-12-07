// PhysProof Live — Pure Single-URL Bare-Metal Rust no_std Wasm SIMD128 App
// One URL (`https://physproof.thisness.us/`): INDEX | LIVE | TELEMETRY with zero page reloads.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

const QUERY_PTR = 0x00100;
const OUT_PTR = 0x00400;
const BIN_PTR = 0x03000;
const POOL_SIZE = 52;

if (new URLSearchParams(location.search).get('mode') === 'tv') {
  document.documentElement.classList.add('mode-tv');
}

const FLAG_PURE = 1;
const FLAG_SORRY = 2;
const FLAG_AXIOM = 4;
const FLAG_VENDOR = 8;
const FLAG_TRANS_PURE = 16;
const FLAG_TRANS_TAINT = 32;
const FLAG_GUARDED = 64;
const FLAG_ND = 128;
const FLAG_PILLAR = 256;
const FLAG_SCOPED = 512;
const FLAG_PERM_GAP = 1024;
const FLAG_UNSAFE = 2048;

const SCOPE_GRADES = [
  'whole',
  'more_general',
  'clauses',
  'special_case',
  'conditional_on',
  'toy_model',
  'statement_only',
  'refutes',
];

const SCOPE_SHORT = {
  whole: 'WHOLE',
  more_general: 'MORE+',
  clauses: 'CLAUSE',
  special_case: 'SPEC',
  conditional_on: 'COND',
  toy_model: 'TOY',
  statement_only: 'STMT',
  refutes: 'REFUTE',
};

function scopeGradeClass(grade) {
  if (grade === 'whole' || grade === 'more_general') return 'c-pure';
  if (grade === 'clauses' || grade === 'special_case') return 'c-pillar';
  if (grade) return 'c-sorry';
  return '';
}

const SOC_BLOCK_LABELS = {
  physproof_rv64_fsm: 'RV64I 4-Phase FSM',
  pp_pmp_firewall: 'PMP Firewall',
  pp_vault_gate: 'CE Vault Gate',
  pp_landauer_counter: 'Landauer CSRs',
  pp_pmp_lock_byte: 'Locked PMP L=1',
  vault_sram_bank1: 'Vault SRAM Bank 1',
  pp_mac61_unit: 'ITS MAC61 Tile',
  tt_um_physproof_guard: 'TT Guard Wrapper',
  uart0_mmio: 'UART0 / RTL Boot',
};

// Dynamically derived from /soc.json (`theorem_to_silicon_chain`) — zero hardcoded drift.
const siliconTheoryMap = new Map();
let socManifestPromise = null;
let chronicleManifestPromise = null;
let historyManifestPromise = null;

const PRESET_HEADERS = {
  wide: [
    { label: 'MODULE', sort: 0, tip: 'Lean 4 module path (click row for full dossier)' },
    { label: 'LOC', sort: 1, num: true, tip: 'Non-empty lines of Lean code' },
    { label: 'THM/D', sort: 8, num: true, tip: 'Theorems+lemmas / total declarations' },
    { label: 'THM%', sort: 9, num: true, tip: 'Share of declarations that are theorems or lemmas' },
    { label: 'DEPTH', sort: 7, num: true, tip: 'Topological proof depth from leaf modules' },
    { label: 'IN/OUT', sort: 3, num: true, tip: 'Imported-by count / direct import count' },
    { label: 'BLAST', sort: 6, num: true, tip: '100% pure, ~Nh hops from upstream debt, or ↓N downstream blast radius' },
    { label: 'STATUS', sort: 5, tip: 'Local purity, sorry/axiom count, guard (·G), native_decide (!ND), or Wasm verifier (⚡)' },
    { label: 'TRUST', sort: 5, cls: 'c-w', tip: 'Trust surface: WASM⚡, GUARD (assert_pure_kernel), STD, !ND, !UNSAFE' },
    { label: 'SCOPE', sort: 11, cls: 'c-w', tip: 'Honest HeadlineScopeLedger grade (CLAUSES, COND, TOY, etc.)' },
    { label: 'CHURN', sort: 10, num: true, cls: 'c-w', tip: 'Git commit count touching this module' },
    { label: 'FLAGS', sort: 11, cls: 'c-w', tip: 'Permanent PP-XXXX pillar, Scoped ledger entry, or Formalization GAP' },
    { label: 'AGE', sort: 4, num: true, cls: 'c-w', tip: 'Days since last Git commit touching this module' },
    { label: 'LIVE', sort: 13, num: true, cls: 'c-w', tip: 'Live trace touches or latest Google Colab build duration' },
    { label: 'DESCRIPTION', sort: -1, cls: 'hide-sm', tip: '1-line /-! module docstring' },
  ],
  core: [
    { label: 'MODULE', sort: 0, tip: 'Lean 4 module path (click row for full dossier)' },
    { label: 'LOC', sort: 1, num: true, tip: 'Non-empty lines of Lean code' },
    { label: 'THM/D', sort: 8, num: true, tip: 'Theorems+lemmas / total declarations' },
    { label: 'DEPTH', sort: 7, num: true, tip: 'Topological proof depth from leaf modules' },
    { label: 'IN/OUT', sort: 3, num: true, tip: 'Imported-by count / direct import count' },
    { label: 'BLAST', sort: 6, num: true, tip: '100% pure, ~Nh hops from upstream debt, or ↓N downstream blast radius' },
    { label: 'STATUS', sort: 5, tip: 'Local purity, sorry/axiom count, guard (·G), native_decide (!ND), or Wasm verifier (⚡)' },
    { label: 'AGE·R', sort: 4, num: true, cls: 'hide-md', tip: 'Days since last commit · total git revisions' },
    { label: 'DESCRIPTION', sort: -1, cls: 'hide-sm', tip: '1-line /-! module docstring' },
  ],
  audit: [
    { label: 'MODULE', sort: 0, tip: 'Lean 4 module path' },
    { label: 'THM%', sort: 9, num: true, tip: 'Share of declarations that are theorems or lemmas' },
    { label: 'DEPTH', sort: 7, num: true, tip: 'Topological proof depth' },
    { label: 'BLAST', sort: 6, num: true, tip: 'Transitive purity or downstream debt blast radius' },
    { label: 'TRUST', sort: 5, tip: 'Trust surface: WASM⚡, GUARD (assert_pure_kernel), STD, !ND, !UNSAFE' },
    { label: 'SCOPE', sort: 11, tip: 'Honest HeadlineScopeLedger grade (CLAUSES, COND, TOY, etc.)' },
    { label: 'CHURN', sort: 10, num: true, tip: 'Git commit count touching this module' },
    { label: 'FLAGS', sort: 11, cls: 'hide-md', tip: 'Permanent PP-XXXX pillar, Scoped ledger entry, or Formalization GAP' },
    { label: 'DESCRIPTION', sort: -1, cls: 'hide-sm', tip: '1-line /-! module docstring' },
  ],
  live: [
    { label: 'MODULE', sort: 0, tip: 'Lean 4 module path' },
    { label: 'TRACES', sort: 13, num: true, tip: 'Live trace events referencing this module' },
    { label: 'BUILD', sort: 13, tip: 'Latest Google Colab build status (BUILT ✓ / FAIL)' },
    { label: 'WALL', sort: 12, num: true, tip: 'Module wall-clock compile duration (from Lake Built (Ns) or profiler)' },
    { label: 'LAST', sort: 13, num: true, tip: 'Local time of most recent build or live trace touch' },
    { label: 'STATUS', sort: 5, tip: 'Local kernel purity or open proof debt' },
    { label: 'BLAST', sort: 6, num: true, tip: 'Transitive purity or downstream blast radius' },
    { label: 'AGE·R', sort: 4, num: true, cls: 'hide-md', tip: 'Days since last commit · git revisions' },
    { label: 'DESCRIPTION', sort: -1, cls: 'hide-sm', tip: '1-line /-! module docstring' },
  ],
  liveProfiled: [
    { label: 'MODULE', sort: 0, tip: 'Lean 4 module path' },
    { label: 'TRACES', sort: 13, num: true, tip: 'Live trace events referencing this module' },
    { label: 'WALL', sort: 12, num: true, tip: 'Total wall-clock compile time on Colab' },
    { label: 'ELAB', sort: 12, num: true, tip: 'Lean 4 elaborator / tactic time (-Dprofiler=true)' },
    { label: 'KERNEL', sort: 12, num: true, tip: 'Lean 4 kernel typechecker time (-Dprofiler=true)' },
    { label: 'HB', sort: 12, num: true, tip: 'Lean 4 heartbeats consumed (-Dprofiler=true)' },
    { label: 'BLAST', sort: 6, num: true, tip: 'Transitive purity or downstream blast radius' },
    { label: 'AGE·R', sort: 4, num: true, cls: 'hide-md', tip: 'Days since last commit · git revisions' },
    { label: 'DESCRIPTION', sort: -1, cls: 'hide-sm', tip: '1-line /-! module docstring' },
  ],
};

const el = (id) => document.getElementById(id);
const qInput = el('q');
const areaSelect = el('area-select');
const sortSelect = el('sort-select');
const auditPresetSelect = el('audit-preset-select');
const colPresetGroupEl = el('col-preset-group');
const colPresetLiveBtn = el('col-preset-live');
const colLiveDotEl = el('col-live-dot');
const colLiveCntEl = el('col-live-cnt');
const hudToggleBtn = el('hud-toggle');
const hudExpandBtn = el('hud-expand');
const hudCompactEl = el('hud-compact');
const hudCompactTxtEl = el('hud-compact-txt');
const flagGroupEl = el('flag-group');
const moreFiltersBtn = el('more-filters-btn');
const moreFiltersPop = el('more-filters-pop');
const moreFlagChipsEl = el('more-flag-chips');
const scopeSelect = el('scope-select');
const filtersResetBtn = el('filters-reset-btn');
const tblHdrEl = el('tbl-hdr');
const modDossierEl = el('mod-dossier');
const mdBodyEl = el('md-body');
const mdCloseBtn = el('md-close');
const mdGraphBtn = el('md-graph-btn');
const mdGhLink = el('md-gh-link');
const matchCountEl = el('match-count');
const viewportEl = el('viewport');
const spacerEl = el('spacer');
const watchAreasEl = el('watch-areas');
const hudEl = el('hud');
const controlsEl = el('index-controls');
const indexPaneEl = el('index-pane');
const graphViewEl = el('graph-view');
const riscvViewEl = el('riscv-view');
const socViewEl = el('soc-view');
const journalViewEl = el('journal-view');
const controlViewEl = el('control-view');
const livePaneEl = el('live-pane');
const kernelDrawerEl = el('kernel-drawer');
const telemetryViewEl = el('telemetry-view');
const telHistoryHostEl = el('tel-history-host');
const telOpenJournalBtn = el('tel-open-journal');
const headShaBtn = el('head-sha');
const indexCellPillEl = el('index-cell-pill');
const indexCellLblEl = el('index-cell-lbl');
const indexCellClearBtn = el('index-cell-clear');

const tabIndexBtn = el('tab-index');
const tabGraphBtn = el('tab-graph');
const liveToggleBtn = el('live-toggle');
const tabTelBtn = el('tab-telemetry');
const tabRiscvBtn = el('tab-riscv');
const tabSocBtn = el('tab-soc');
const tabJournalBtn = el('tab-journal');
const tabControlBtn = el('tab-control');
const verifyToggleBtn = el('verify-toggle');
const liveCloseBtn = el('live-close');
const kernelCloseBtn = el('kernel-close');
const compactMq = window.matchMedia('(max-width: 767px)');
const isCompactViewport = () => compactMq.matches;
const kernelStatusEl = el('kernel-status');
const kernelListEl = el('kernel-list');
const kernelResultEl = el('kernel-result');
const graphCanvasEl = el('graph-canvas');
const graphOverlayEl = el('graph-overlay');
const graphStatusEl = el('graph-status');
const graphInspectorEl = el('graph-inspector');
const graphRelaxBtn = el('graph-relax');
const graphResetBtn = el('graph-reset');
const liveFeedEl = el('live-feed');
const liveFeedLeanOsEl = el('live-feed-lean-os');
const liveFeedSocEl = el('live-feed-soc');
const liveSearchEl = el('live-search');
const liveJumpStartBtn = el('live-jump-start');
const liveJumpEndBtn = el('live-jump-end');
const liveViewModeEl = el('live-view-mode');
const liveCatChipsEl = el('live-cat-chips');
const liveTzPillEl = el('live-tz-pill');
const shortcutsBtn = el('shortcuts-btn');
const shortcutsPop = el('shortcuts-pop');
const shortcutsCloseBtn = el('shortcuts-close');
const stackToggleBtn = el('stack-toggle');
const stackPop = el('stack-pop');
const stackCloseBtn = el('stack-close');
const agentsToggleBtn = el('agents-toggle');
const agentsPop = el('agents-pop');
const agentsCloseBtn = el('agents-close');
const ftrAgentsBtn = el('ftr-agents-btn');
const telOpenAgentsBtn = el('tel-open-agents');
const agPopLiveSummaryEl = el('ag-pop-live-summary');
const agPopLiveChipsEl = el('ag-pop-live-chips');
const agPopOpenTelBtn = el('ag-pop-open-tel');
const agCopyMcpUrlBtn = el('ag-copy-mcp-url');
const agCopyMcpJsonBtn = el('ag-copy-mcp-json');
const agCopyMdCurlBtn = el('ag-copy-md-curl');
const liveHistoryMainEl = el('live-history-main');
const liveHistoryLeanOsEl = el('live-history-lean-os');
const liveHistorySocEl = el('live-history-soc');
const liveDotEl = el('live-dot');
const paneDotEl = el('pane-dot');
const paneDotMainEl = el('pane-dot-main');
const paneDotLeanOsEl = el('pane-dot-lean-os');
const paneDotSocEl = el('pane-dot-soc');
const telDotEl = el('tel-dot');
const riscvDotEl = el('riscv-dot');
const socDotEl = el('soc-dot');
const socLiveDotEl = el('soc-live-dot');
const rvViewRtlBtn = el('rv-view-rtl');
const rvLiveToggleBtn = el('rv-live-toggle');
const rvLiveDotEl = el('rv-live-dot');
const rvLiveLabelEl = el('rv-live-label');
const liveModeGroupEl = el('live-mode-group');
const liveStreamsEl = el('live-streams');
const liveStatusEl = el('live-status-text');
const liveStatusMainEl = el('live-status-main');
const liveStatusLeanOsEl = el('live-status-lean-os');
const liveStatusSocEl = el('live-status-soc');
const liveRateEl = el('live-rate');
const liveRateMainEl = el('live-rate-main');
const liveRateLeanOsEl = el('live-rate-lean-os');
const liveRateSocEl = el('live-rate-soc');
const liveRigStripEl = el('live-rig-strip');
const rigBadgeEl = el('rig-badge');
const rigHostEl = el('rig-host');
const rigCuEl = el('rig-cu');
const rigMetricsEl = el('rig-metrics');
const liveRigSparkEl = el('live-rig-spark');
const rigInstTabsEl = el('rig-inst-tabs');
const leanOsRigStripEl = el('lean-os-rig-strip');
const loRigBadgeEl = el('lo-rig-badge');
const loRigHostEl = el('lo-rig-host');
const loRigCuEl = el('lo-rig-cu');
const loRigMetricsEl = el('lo-rig-metrics');
const loRigSparkEl = el('lo-rig-spark');

// Telemetry panel DOM refs
const sessionsBody = el('sessions-body');
const breakdownsEl = el('breakdowns');
const inspectorEl = el('inspector');
const inspSidEl = el('insp-sid');
const evStreamEl = el('ev-stream');
const evCountEl = el('ev-count');
const telSearchEl = el('tel-search');
const telJumpLiveBtn = el('tel-jump-live');
const telJumpOldestBtn = el('tel-jump-oldest');
const telSinceEl = el('tel-since');
const telCohortGroupEl = el('tel-cohort-group');
const telCohortHumanBtn = el('tel-cohort-human');
const telCohortAgentsBtn = el('tel-cohort-agents');
const telCohortBotsBtn = el('tel-cohort-bots');
const telCohortAllBtn = el('tel-cohort-all');
const telBotBadgeEl = el('tel-bot-badge');
const hudTelAgentsBtn = el('hud-tel-agents');
const radarMixPillEl = el('radar-mix-pill');
const radarMixLegendEl = el('radar-mix-legend');
const radarChipsEl = el('radar-chips');
const radarRecentBodyEl = el('radar-recent-body');
const radarViewAgentsBtn = el('radar-view-agents');
const radarViewBotsBtn = el('radar-view-bots');
const selfVpEl = el('self-vp');
const isPageVisible = () => document.visibilityState === 'visible';
const telWsStateEl = el('tel-ws-state');
const buildRunSelectEl = el('build-run-select');
const buildRunBadgeEl = el('build-run-badge');
const buildInstanceTabsEl = el('build-instance-tabs');
const buildAnalyticsStripEl = el('build-analytics-strip');
const buildSpecGridEl = el('build-spec-grid');
const buildModBarEl = el('build-mod-bar');
const buildModulesBodyEl = el('build-modules-body');
const buildProfilerTopEl = el('build-profiler-top');
let buildModFilter = 'all'; // 'all' | 'failed' | 'custom_ax' | 'slowest'
let currentRenderedBuild = null;
const buildSparkCpuEl = el('build-spark-cpu');
const buildSparkRamEl = el('build-spark-ram');
const buildSparkIoEl = el('build-spark-io');
const spCpuValEl = el('sp-cpu-val');
const spRamValEl = el('sp-ram-val');
const spIoValEl = el('sp-io-val');

let latestBuild = null;

let wasmInstance = null;
let queryView = null;
let outU32 = null;
let activeIds = new Uint32Array(2048);
let rows = [];
let pathToRowId = new Map();
let meta = null;

let activeCount = 0;
let activeCursor = 0;
let areaFilter = -1;
let reqFlags = 0;
let forbidFlags = 0;
let scopeFilter = -1;
let liveOnlyFilter = false;
let colPreset = 'core'; // effective preset: 'wide' | 'core' | 'audit' | 'live'
let userColPreset = 'core'; // narrow/cramped viewport preset: 'core' | 'audit' | 'live'
let wideAuto = false;
let forceLiveProfiler = false;
const WIDE_INDEX_MIN_PX = 1480;
let searchLatencyHist = [];
let coldBootMsLast = 0;
let sortMode = 0;
let sortDir = 0; // 0 = default (desc / A-Z), 1 = reversed (asc / Z-A)
let openDossierId = -1;
let lastSpacerCount = -1;
let rowHeight = 28;
let scrollScheduled = false;
let currentMode = 'index'; // 'index' | 'graph' | 'telemetry' | 'riscv' | 'soc' | 'journal'
let graphController = null;
let graphMountPromise = null;
let riscvController = null;
let riscvMountPromise = null;
let socController = null;
let socMountPromise = null;
let journalController = null;
let journalMountPromise = null;
let telHistoryHydrated = false;
let customModuleSet = null; // { label: string, paths: Set<string> } | null
let controlController = null;
let controlLoading = false;
let kernelVerifier = null;
let proofMap = new Map();
let tagsByModPath = new Map();
let scopesByModPath = new Map();
let dossiersByModPath = new Map();
let bibByKey = new Map();
let formalizationMeta = null;
let tagsManifestPromise = null;
const colabByMod = new Map();
const builtWallByMod = new Map();
const liveTracesByMod = new Map();

function hasProfiledColabData() {
  for (const m of colabByMod.values()) {
    if ((m.elab_ms || 0) > 0 || (m.kernel_ms || 0) > 0 || (m.heartbeats || 0) > 0) return true;
  }
  return false;
}

const BUILT_DUR_RE = /(?:\[\d+\/\d+\]\s+)?Built\s+((?:PhysProof|QuantumInfo|PhysProofISA|PhysProofOS|PhysProofSoC|PhysProofSystem|LeanOS)(?:\.[A-Za-z0-9_.'-]+)*)\s+\(([\d.]+)(ms|s)\)/;
function recordBuiltDurationFromEvent(ev) {
  if (!ev || typeof ev.text !== 'string') return false;
  const m = BUILT_DUR_RE.exec(ev.text);
  if (!m) return false;
  const mod = m[1];
  const raw = parseFloat(m[2]);
  if (!Number.isFinite(raw) || raw <= 0) return false;
  const ms = m[3] === 's' ? raw * 1000 : raw;
  const ts = Number(ev.ts) || 0;
  const prev = builtWallByMod.get(mod);
  if (!prev || ts >= prev.ts) {
    builtWallByMod.set(mod, { ms, ts });
    return true;
  }
  return false;
}

const BUILD_STALE_MS = 5 * 60 * 1000;
function effectiveRunStatus(r) {
  if (!r) return 'done';
  if (r.status === 'running') {
    const last = Number(r.updated_at || r.started_at || 0);
    if (last > 0 && Date.now() - last > BUILD_STALE_MS) return 'stalled';
  }
  return r.status || 'done';
}

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

function rootWsUrl(channel, room = '') {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return room
    ? `${proto}//${location.host}/?ch=${channel}&room=${encodeURIComponent(room)}`
    : `${proto}//${location.host}/?ch=${channel}`;
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function readRowHeight() {
  const v = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--row-h'), 10);
  rowHeight = Number.isFinite(v) && v > 0 ? v : 28;
}

function fmtNum(n) {
  return n.toLocaleString('en-US');
}

function fmtAge(days) {
  if (days === 0) return '0d';
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.floor(days / 30)}mo`;
  return `${Math.floor(days / 365)}y`;
}

let LOCAL_TZ_SHORT = '';
function getLocalTzShort() {
  if (!LOCAL_TZ_SHORT) {
    try {
      const parts = new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).formatToParts(new Date());
      LOCAL_TZ_SHORT = parts.find((p) => p.type === 'timeZoneName')?.value || 'LOCAL';
    } catch (_) {
      LOCAL_TZ_SHORT = 'LOCAL';
    }
  }
  return LOCAL_TZ_SHORT;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function fmtClock(ts) {
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function fmtDateClock(ts, withSec = true) {
  const d = new Date(ts);
  const md = `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return withSec ? `${md} ${hm}:${pad2(d.getSeconds())}` : `${md} ${hm}`;
}

function fmtLocalYmdHm(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

function fmtFullLocalUtc(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${fmtClock(ts)} ${getLocalTzShort()} (UTC ${d.toISOString()})`;
}

function fmtAgo(ts) {
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  return `${Math.floor(sec / 3600)}h`;
}

function githubUrlFor(row) {
  const sha = meta?.head_sha || 'main';
  const rel = row.vendored
    ? `vendor/lean-quantuminfo/${row.path.replace(/\./g, '/')}.lean`
    : `${row.path.replace(/\./g, '/')}.lean`;
  return `https://github.com/mischa-thisness/PhysProof/blob/${sha}/${rel}`;
}

function fmtCompactNum(n) {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function fmtMsCompact(ms) {
  if (!ms || ms <= 0) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms)}ms`;
}

function hydrateTagsManifest(doc) {
  if (!doc || typeof doc !== 'object') return false;
  if (Array.isArray(doc.tags)) {
    const m = new Map();
    for (const t of doc.tags) {
      if (!t?.module) continue;
      if (!m.has(t.module)) m.set(t.module, []);
      m.get(t.module).push(t);
    }
    tagsByModPath = m;
  }
  if (Array.isArray(doc.scopes)) {
    const sm = new Map();
    for (const sc of doc.scopes) {
      if (!sc?.module) continue;
      if (!sm.has(sc.module)) sm.set(sc.module, []);
      sm.get(sc.module).push(sc);
    }
    scopesByModPath = sm;
  }
  if (doc.dossiers && typeof doc.dossiers === 'object') {
    dossiersByModPath = new Map(Object.entries(doc.dossiers));
  }
  if (doc.bib && typeof doc.bib === 'object') {
    bibByKey = new Map(Object.entries(doc.bib));
  }
  if (doc.formalization && typeof doc.formalization === 'object' && Object.keys(doc.formalization).length) {
    formalizationMeta = doc.formalization;
  }
  return true;
}

let proofsManifestPromise = null;
const dossierShardCache = new Map(); // areaSlug -> Promise<shardDoc | null>
function areaToDossierSlug(areaName) {
  return String(areaName || 'root')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'root';
}
function ensureDossierShardLoaded(areaName) {
  const slug = areaToDossierSlug(areaName);
  if (!dossierShardCache.has(slug)) {
    dossierShardCache.set(
      slug,
      fetch(assetUrl(`/dossier-${slug}.json`))
        .then((r) => (r.ok ? r : fetch(assetUrl(`/data/dossier-${slug}.json`))))
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
    );
  }
  return dossierShardCache.get(slug);
}
function ensureProofsManifestLoaded() {
  if (!proofsManifestPromise) {
    proofsManifestPromise = fetch('/proofs.json')
      .then((r) => (r.ok ? r : fetch('/data/proofs.json')))
      .then((r) => (r.ok ? r.json() : null))
      .then((mf) => {
        if (Array.isArray(mf?.proofs)) {
          proofMap = new Map(mf.proofs.map((p) => [p.module, p]));
        }
        return mf;
      })
      .catch(() => null);
  }
  return proofsManifestPromise;
}

function ensureTagsManifestLoaded() {
  if (!tagsManifestPromise) {
    tagsManifestPromise = fetch('/tags.json')
      .then((r) => (r.ok ? r : fetch('/data/tags.json')))
      .then((r) => (r.ok ? r.json() : null))
      .then((doc) => {
        if (doc) hydrateTagsManifest(doc);
        return doc;
      })
      .catch(() => null);
  }
  return tagsManifestPromise;
}

function populateSiliconTheoryMap(socDoc) {
  const chain = Array.isArray(socDoc?.theorem_to_silicon_chain) ? socDoc.theorem_to_silicon_chain : [];
  if (!chain.length) return false;
  siliconTheoryMap.clear();
  for (const edge of chain) {
    const mod = edge?.physproof_module;
    if (!mod || !edge?.block) continue;
    const label = edge.label || SOC_BLOCK_LABELS[edge.block] || edge.block.replace(/^pp_|^tt_um_/, '').replace(/_/g, ' ');
    if (!siliconTheoryMap.has(mod)) {
      siliconTheoryMap.set(mod, {
        block: edge.block,
        label,
        theorem: edge.theorem || '',
        proofKey: edge.proof_key || '',
        leanosModule: edge.leanos_module || '',
        ppTag: edge.pp_tag || '',
      });
    }
  }
  return siliconTheoryMap.size > 0;
}

function ensureSocManifestLoaded() {
  if (!socManifestPromise) {
    socManifestPromise = fetch('/soc.json')
      .then((r) => (r.ok ? r : fetch('/data/soc.json')))
      .then((r) => (r.ok ? r.json() : null))
      .then((doc) => {
        if (doc && populateSiliconTheoryMap(doc)) {
          if (currentMode === 'index') {
            renderPool(true);
            if (openDossierId >= 0) openModuleDossier(openDossierId);
          }
          graphController?.refreshSiliconMap?.(siliconTheoryMap);
          journalController?.refreshSoc?.(doc, rows);
        }
        return doc;
      })
      .catch(() => null);
  }
  return socManifestPromise;
}

function ensureChronicleLoaded() {
  if (!chronicleManifestPromise) {
    chronicleManifestPromise = fetch('/chronicle.json')
      .then((r) => (r.ok ? r : fetch('/data/chronicle.json')))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return chronicleManifestPromise;
}

function ensureHistoryLoaded() {
  if (!historyManifestPromise) {
    historyManifestPromise = fetch('/history.json')
      .then((r) => (r.ok ? r : fetch('/data/history.json')))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  return historyManifestPromise;
}

function setCustomModuleFilter(paths, label) {
  if (Array.isArray(paths) && paths.length > 0) {
    customModuleSet = { label: String(label || 'Cell Filter'), paths: new Set(paths) };
    if (indexCellLblEl) indexCellLblEl.textContent = `${customModuleSet.label} (${customModuleSet.paths.size})`;
    if (indexCellPillEl) indexCellPillEl.hidden = false;
  } else {
    customModuleSet = null;
    if (indexCellPillEl) indexCellPillEl.hidden = true;
  }
}

function openModuleDossierByPath(modPath) {
  if (!modPath) return;
  switchView('index');
  const id = pathToRowId.get(modPath);
  if (id != null && id >= 0) {
    openModuleDossier(id);
  } else {
    setCustomModuleFilter(null);
    qInput.value = modPath;
    runSearch(true);
  }
}

function filterIndexByModuleSet(paths, label) {
  reqFlags = 0;
  forbidFlags = 0;
  scopeFilter = -1;
  liveOnlyFilter = false;
  areaFilter = -1;
  areaSelect.value = '-1';
  qInput.value = '';
  setCustomModuleFilter(paths, label);
  switchView('index');
  syncFilterUi();
  syncLiveConnections();
  runSearch(true);
}

async function openGraphDelta(milestoneId, chronicleDoc = null) {
  switchView('graph');
  await ensureGraphMounted();
  const doc = chronicleDoc || (await ensureChronicleLoaded());
  if (graphController?.setDeltaMilestone && doc) {
    graphController.setDeltaMilestone(milestoneId, doc);
  }
}

async function isolateGraphModuleSet(paths, label) {
  switchView('graph');
  await ensureGraphMounted();
  if (graphController?.isolateModuleSet && Array.isArray(paths) && paths.length) {
    graphController.isolateModuleSet(paths, label);
  }
}

async function openJournalFocus(opts = {}) {
  switchView('journal');
  await ensureJournalMounted();
  if (!journalController) return;
  if (opts.sectionId) {
    journalController.focusSection(opts.sectionId);
  } else if (opts.latestMilestone) {
    journalController.focusMilestone();
  } else if (opts.milestoneId) {
    journalController.focusMilestone(opts.milestoneId);
  }
}

async function flyToGraphModule(modPath) {
  switchView('graph');
  await ensureGraphMounted();
  if (graphController?.flyToModule) {
    graphController.flyToModule(modPath, { select: true, targetZoom: 2.5 });
  }
}

async function openSiliconView(blockId = null, targetView = 'block', targetLens = null) {
  switchView('soc');
  await ensureSocMounted();
  if (socController?.focusBlock && blockId) {
    socController.focusBlock(blockId, targetView, targetLens);
  }
}

// Fixed 52-node DOM row pool (contain: strict + translate3d -> 0 dropped 240Hz frames)
const pool = [];
function initPool() {
  if (pool.length) return;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < POOL_SIZE; i++) {
    const rowEl = document.createElement('div');
    rowEl.className = 'vrow';
    rowEl.style.transform = 'translate3d(0,-9999px,0)';
    rowEl.tabIndex = -1;
    rowEl.setAttribute('role', 'option');

    const sMod = document.createElement('span');
    sMod.className = 'c-mod';
    const sLdot = document.createElement('span');
    sLdot.className = 'c-ldot';
    sLdot.hidden = true;
    const sPp = document.createElement('span');
    sPp.className = 'c-pp';
    sPp.hidden = true;
    const sSil = document.createElement('button');
    sSil.type = 'button';
    sSil.className = 'c-sil';
    sSil.textContent = 'SILICON';
    sSil.hidden = true;
    const sPath = document.createElement('span');
    sPath.className = 'c-path';
    const sActs = document.createElement('span');
    sActs.className = 'c-acts';

    const btnGraph = document.createElement('button');
    btnGraph.type = 'button';
    btnGraph.className = 'r-act';
    btnGraph.textContent = '⌖';
    btnGraph.title = 'Fly to module in #graph Observatory';

    const btnVer = document.createElement('button');
    btnVer.type = 'button';
    btnVer.className = 'r-act r-act-v';
    btnVer.textContent = '⚡';
    btnVer.title = 'Verify in browser Lean 4 kernel (nanoda_lib Wasm)';
    btnVer.hidden = true;

    const aGh = document.createElement('a');
    aGh.className = 'r-act';
    aGh.target = '_blank';
    aGh.rel = 'noopener';
    aGh.textContent = '↗';
    aGh.title = 'Open .lean source on GitHub';

    sActs.append(btnGraph, btnVer, aGh);
    sMod.append(sLdot, sPp, sSil, sPath, sActs);

    const s1 = document.createElement('span');
    s1.className = 'c-num c-s1';
    const s2 = document.createElement('span');
    s2.className = 'c-num c-s2';
    const s3 = document.createElement('span');
    s3.className = 'c-num c-s3';
    const s4 = document.createElement('span');
    s4.className = 'c-num c-s4';
    const s5 = document.createElement('span');
    s5.className = 'c-blast c-s5';
    const s6 = document.createElement('span');
    s6.className = 'c-stat c-s6';
    const s7 = document.createElement('span');
    s7.className = 'c-num c-s7 hide-md';
    const s8 = document.createElement('span');
    s8.className = 'c-stat c-w c-s8';
    const s9 = document.createElement('span');
    s9.className = 'c-stat c-w c-s9';
    const s10 = document.createElement('span');
    s10.className = 'c-num c-w c-s10';
    const s11 = document.createElement('span');
    s11.className = 'c-stat c-w c-s11';
    const s12 = document.createElement('span');
    s12.className = 'c-num c-w c-s12';
    const s13 = document.createElement('span');
    s13.className = 'c-num c-w c-s13';
    const sDesc = document.createElement('span');
    sDesc.className = 'c-desc';
    const sMobMeta = document.createElement('span');
    sMobMeta.className = 'c-mob-meta';

    rowEl.append(sMod, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12, s13, sDesc, sMobMeta);
    const slot = {
      el: rowEl,
      sLdot,
      sPp,
      sSil,
      sPath,
      btnGraph,
      btnVer,
      aGh,
      s1,
      s2,
      s3,
      s4,
      s5,
      s6,
      s7,
      s8,
      s9,
      s10,
      s11,
      s12,
      s13,
      sDesc,
      sMobMeta,
      boundIdx: -2,
      boundY: -9999,
      rowPos: -1,
      isActive: false,
    };
    rowEl.addEventListener('mouseenter', () => {
      if (slot.rowPos >= 0) setCursor(slot.rowPos, false);
    });
    rowEl.addEventListener('click', (e) => {
      if (e.target.closest('.r-act, .c-sil')) return;
      if (slot.boundIdx >= 0) {
        if (slot.rowPos >= 0) setCursor(slot.rowPos, false);
        openModuleDossier(slot.boundIdx);
      }
    });
    sSil.addEventListener('click', (e) => {
      e.stopPropagation();
      if (slot.boundIdx >= 0 && rows[slot.boundIdx]) {
        const sil = siliconTheoryMap.get(rows[slot.boundIdx].path);
        if (sil) openSiliconView(sil.block, 'block');
      }
    });
    btnGraph.addEventListener('click', (e) => {
      e.stopPropagation();
      if (slot.boundIdx >= 0 && rows[slot.boundIdx]) {
        flyToGraphModule(rows[slot.boundIdx].path);
      }
    });
    btnVer.addEventListener('click', (e) => {
      e.stopPropagation();
      if (slot.boundIdx >= 0 && rows[slot.boundIdx]) {
        const pr = proofMap.get(rows[slot.boundIdx].path);
        if (pr) ensureKernelDrawer(true, pr);
      }
    });
    aGh.addEventListener('click', (e) => e.stopPropagation());

    pool.push(slot);
    frag.appendChild(rowEl);
  }
  spacerEl.appendChild(frag);
}

function bindRowSlot(slot, modId) {
  const m = rows[modId];
  slot.aGh.href = m.url;
  slot.sPath.textContent = m.path;
  slot.sDesc.textContent = m.desc;

  const mTags = tagsByModPath.get(m.path);
  if (mTags && mTags.length) {
    slot.sPp.textContent = mTags[0].id;
    slot.sPp.title = mTags.map((t) => `${t.id}: ${t.label}`).join(' · ');
    slot.sPp.hidden = false;
  } else {
    slot.sPp.hidden = true;
  }

  const silInfo = siliconTheoryMap.get(m.path);
  if (silInfo) {
    slot.sSil.title = `Grounded in PhysProof-SoC RTL: ${silInfo.label} (click to open #soc)`;
    slot.sSil.hidden = false;
  } else {
    slot.sSil.hidden = true;
  }

  const traces = liveTracesByMod.get(m.path);
  const cb = colabByMod.get(m.path);
  slot.sLdot.hidden = !(traces?.length || cb);

  const pr = proofMap.get(m.path);
  slot.btnVer.hidden = !pr;

  const isCompact = isCompactViewport();
  if (colPreset === 'wide' && !isCompact) {
    const bw = builtWallByMod.get(m.path);
    const wallMs = cb?.elapsed_ms > 0 ? cb.elapsed_ms : bw?.ms || 0;
    slot.s1.textContent = m.locStr;
    slot.s1.className = 'c-num c-s1';
    slot.s2.textContent = m.thmDeclStr;
    slot.s2.className = 'c-num c-s2';
    slot.s3.textContent = m.thmPctStr;
    slot.s3.className = 'c-num c-s3';
    slot.s4.textContent = m.depthStr;
    slot.s4.className = 'c-num c-s4';
    slot.s5.textContent = m.impStr;
    slot.s5.className = 'c-num c-s5';
    slot.s6.textContent = m.blastStr;
    slot.s6.className = `c-blast c-s6 ${m.blastClass}`;
    slot.s7.textContent = pr ? `${m.status} ⚡` : m.statusRich;
    slot.s7.className = `c-stat c-s7 ${m.statClass}`;
    slot.s8.textContent = pr ? 'WASM⚡' : m.trustStr;
    slot.s8.className = `c-stat c-w c-s8 ${pr ? 'c-pure' : m.trustClass}`;
    slot.s9.textContent = m.scopeStr;
    slot.s9.className = `c-stat c-w c-s9 ${m.scopeClass}`;
    slot.s10.textContent = m.churnStr;
    slot.s10.className = 'c-num c-w c-s10';
    slot.s11.textContent = m.auditFlagsStr;
    slot.s11.className = `c-stat c-w c-s11 ${m.auditFlagsClass}`;
    slot.s12.textContent = m.ageStr;
    slot.s12.className = 'c-num c-w c-s12';
    if (cb?.status === 'failed') {
      slot.s13.textContent = 'FAIL';
      slot.s13.className = 'c-num c-w c-s13 c-ax';
    } else if (wallMs > 0 && traces?.length) {
      slot.s13.textContent = `●${traces.length} ${fmtMsCompact(wallMs)}`;
      slot.s13.className = 'c-num c-w c-s13 c-live';
    } else if (wallMs > 0) {
      slot.s13.textContent = `✓ ${fmtMsCompact(wallMs)}`;
      slot.s13.className = 'c-num c-w c-s13 c-pure';
    } else if (traces?.length) {
      slot.s13.textContent = `● ${traces.length}`;
      slot.s13.className = 'c-num c-w c-s13 c-live';
    } else {
      slot.s13.textContent = '—';
      slot.s13.className = 'c-num c-w c-s13';
    }
  } else if (colPreset === 'audit' && !isCompact) {
    slot.s1.textContent = m.thmPctStr;
    slot.s1.className = 'c-num c-s1';
    slot.s2.textContent = m.depthStr;
    slot.s2.className = 'c-num c-s2';
    slot.s3.textContent = m.blastStr;
    slot.s3.className = `c-blast c-s3 ${m.blastClass}`;
    slot.s4.textContent = pr ? 'WASM⚡' : m.trustStr;
    slot.s4.className = `c-stat c-s4 ${pr ? 'c-pure' : m.trustClass}`;
    slot.s5.textContent = m.scopeStr;
    slot.s5.className = `c-stat c-s5 ${m.scopeClass}`;
    slot.s6.textContent = m.churnStr;
    slot.s6.className = 'c-num c-s6';
    slot.s7.textContent = m.auditFlagsStr;
    slot.s7.className = `c-stat c-s7 hide-md ${m.auditFlagsClass}`;
  } else if (colPreset === 'live' && !isCompact) {
    const bw = builtWallByMod.get(m.path);
    const wallMs = cb?.elapsed_ms > 0 ? cb.elapsed_ms : bw?.ms || 0;
    const profiled = hasProfiledColabData();
    slot.s1.textContent = traces?.length ? `● ${traces.length}` : '—';
    slot.s1.className = `c-num c-s1 ${traces?.length ? 'c-live' : ''}`;
    if (profiled) {
      slot.s2.textContent = wallMs > 0 ? fmtMsCompact(wallMs) : '—';
      slot.s2.className = `c-num c-s2 ${wallMs > 0 ? 'c-sorry' : ''}`;
      slot.s3.textContent = cb?.elab_ms > 0 ? fmtMsCompact(cb.elab_ms) : '—';
      slot.s3.className = 'c-num c-s3';
      slot.s4.textContent = cb?.kernel_ms > 0 ? fmtMsCompact(cb.kernel_ms) : '—';
      slot.s4.className = `c-num c-s4 ${cb?.kernel_ms > 0 ? 'c-pure' : ''}`;
      slot.s5.textContent = cb?.heartbeats > 0 ? fmtCompactNum(cb.heartbeats) : '—';
      slot.s5.className = 'c-num c-s5';
      slot.s6.textContent = m.blastStr;
      slot.s6.className = `c-blast c-s6 ${m.blastClass}`;
      slot.s7.textContent = m.ageRevStr;
      slot.s7.className = 'c-num c-s7 hide-md';
    } else {
      const builtStatus = cb?.status === 'failed' ? 'FAIL' : (cb || bw) ? 'BUILT ✓' : '—';
      const builtCls = cb?.status === 'failed' ? 'c-ax' : (cb || bw) ? 'c-pure' : '';
      slot.s2.textContent = builtStatus;
      slot.s2.className = `c-stat c-s2 ${builtCls}`;
      slot.s3.textContent = wallMs > 0 ? fmtMsCompact(wallMs) : '—';
      slot.s3.className = `c-num c-s3 ${wallMs > 0 ? 'c-sorry' : ''}`;
      const lastTs = Math.max(
        cb?.ts || 0,
        bw?.ts || 0,
        traces?.length ? traces[traces.length - 1].ts || 0 : 0
      );
      slot.s4.textContent = lastTs > 0 ? fmtClock(lastTs) : '—';
      slot.s4.className = `c-num c-s4 ${lastTs > 0 ? 'c-live' : ''}`;
      slot.s5.textContent = pr ? `${m.status} ⚡` : m.statusRich;
      slot.s5.className = `c-stat c-s5 ${m.statClass}`;
      slot.s6.textContent = m.blastStr;
      slot.s6.className = `c-blast c-s6 ${m.blastClass}`;
      slot.s7.textContent = m.ageRevStr;
      slot.s7.className = 'c-num c-s7 hide-md';
    }
  } else {
    // CORE preset (+ smart 2-line mobile card)
    slot.s1.textContent = m.locStr;
    slot.s1.className = 'c-num c-s1';
    slot.s2.textContent = m.thmDeclStr;
    slot.s2.className = 'c-num c-s2';
    slot.s3.textContent = m.depthStr;
    slot.s3.className = 'c-num c-s3';
    slot.s4.textContent = m.impStr;
    slot.s4.className = 'c-num c-s4';
    slot.s5.textContent = m.blastStr;
    slot.s5.className = `c-blast c-s5 ${m.blastClass}`;
    if (isCompact) {
      slot.s6.textContent = m.mobileStatStr;
      slot.s6.className = `c-stat c-s6 ${m.statClass}`;
      slot.sMobMeta.textContent = m.mobileMetaStr;
    } else {
      slot.s6.textContent = pr ? `${m.status} ⚡` : m.statusRich;
      slot.s6.className = `c-stat c-s6 ${m.statClass}`;
    }
    slot.s7.textContent = m.ageRevStr;
    slot.s7.className = 'c-num c-s7 hide-md';
  }
}

function renderPool(force = false) {
  if (!pool.length) return;
  if (lastSpacerCount !== activeCount) {
    spacerEl.style.height = `${activeCount * rowHeight}px`;
    lastSpacerCount = activeCount;
  }
  const scrollTop = viewportEl.scrollTop;
  const startIdx = Math.max(0, Math.floor(scrollTop / rowHeight) - 3);

  for (let p = 0; p < POOL_SIZE; p++) {
    const slot = pool[p];
    const rowPos = startIdx + p;
    if (rowPos >= activeCount) {
      if (slot.boundIdx !== -2) {
        slot.el.style.transform = 'translate3d(0,-9999px,0)';
        slot.boundIdx = -2;
        slot.boundY = -9999;
        slot.rowPos = -1;
        if (slot.isActive) {
          slot.el.classList.remove('is-active');
          slot.isActive = false;
        }
      }
      continue;
    }

    const modId = activeIds[rowPos];
    const y = rowPos * rowHeight;
    if (slot.boundY !== y) {
      slot.el.style.transform = `translate3d(0,${y}px,0)`;
      slot.boundY = y;
    }

    const shouldBeActive = rowPos === activeCursor;
    if (slot.isActive !== shouldBeActive) {
      slot.el.classList.toggle('is-active', shouldBeActive);
      slot.el.setAttribute('aria-selected', shouldBeActive ? 'true' : 'false');
      slot.isActive = shouldBeActive;
    }

    slot.rowPos = rowPos;
    if (force || slot.boundIdx !== modId) {
      bindRowSlot(slot, modId);
      slot.boundIdx = modId;
    }
  }
}

function scheduleRender() {
  if (scrollScheduled) return;
  scrollScheduled = true;
  requestAnimationFrame(() => {
    scrollScheduled = false;
    renderPool(false);
  });
}

function parseSearchQuery(raw) {
  let qReq = 0;
  let qForbid = 0;
  let minDepth = 0;
  let maxDepth = 255;
  let qScope = -1;
  let qLiveOnly = false;
  const freeTerms = [];
  const tokens = raw.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const flagMap = {
    pure: FLAG_TRANS_PURE,
    'trans-pure': FLAG_TRANS_PURE,
    local: FLAG_PURE,
    'local-pure': FLAG_PURE,
    tainted: FLAG_TRANS_TAINT,
    sorry: FLAG_SORRY,
    axiom: FLAG_AXIOM,
    vendor: FLAG_VENDOR,
    guarded: FLAG_GUARDED,
    guard: FLAG_GUARDED,
    nd: FLAG_ND,
    native_decide: FLAG_ND,
    pillar: FLAG_PILLAR,
    tag: FLAG_PILLAR,
    scoped: FLAG_SCOPED,
    scope: FLAG_SCOPED,
    gap: FLAG_PERM_GAP,
    perm: FLAG_PERM_GAP,
    unsafe: FLAG_UNSAFE,
  };
  for (const tok of tokens) {
    if (tok.startsWith('is:')) {
      const k = tok.slice(3);
      if (k === 'live' || k === 'built' || k === 'colab') { qLiveOnly = true; continue; }
      if (flagMap[k]) { qReq |= flagMap[k]; continue; }
    } else if (tok.startsWith('-is:')) {
      const k = tok.slice(4);
      if (flagMap[k]) { qForbid |= flagMap[k]; continue; }
    } else if (tok.startsWith('scope:')) {
      const g = tok.slice(6).replace(/-/g, '_');
      const idx = SCOPE_GRADES.indexOf(g);
      if (idx >= 0) { qScope = idx; continue; }
    } else if (tok.startsWith('depth:')) {
      const v = tok.slice(6);
      if (v.startsWith('>=')) { minDepth = Math.max(minDepth, parseInt(v.slice(2), 10) || 0); continue; }
      if (v.startsWith('>')) { minDepth = Math.max(minDepth, (parseInt(v.slice(1), 10) || 0) + 1); continue; }
      if (v.startsWith('<=')) { maxDepth = Math.min(maxDepth, parseInt(v.slice(2), 10) || 255); continue; }
      if (v.startsWith('<')) { maxDepth = Math.min(maxDepth, Math.max(0, (parseInt(v.slice(1), 10) || 0) - 1)); continue; }
      const exact = parseInt(v, 10);
      if (Number.isFinite(exact)) { minDepth = exact; maxDepth = exact; continue; }
    }
    freeTerms.push(tok);
  }
  return { freeQuery: freeTerms.join(' '), qReq, qForbid, minDepth, maxDepth, qScope, qLiveOnly };
}

function updateColumnHeaders() {
  if (!tblHdrEl) return;
  const spec =
    colPreset === 'live' && hasProfiledColabData()
      ? PRESET_HEADERS.liveProfiled
      : PRESET_HEADERS[colPreset] || PRESET_HEADERS.core;
  const spans = tblHdrEl.querySelectorAll('span');
  const isWide = colPreset === 'wide';
  // In 9-col presets, spans 0..7 map to spec[0..7], spans 8..13 are .c-w (hidden by CSS), span 14 maps to DESCRIPTION (spec[8]).
  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i];
    if (!isWide && i >= 8 && i <= 13) {
      sp.className = 'c-w';
      continue;
    }
    const specIdx = isWide ? i : (i === 14 ? 8 : i);
    const c = spec[specIdx];
    if (!c) continue;
    const isSorted = c.sort >= 0 && c.sort === sortMode && (sortMode !== 0 || sortDir !== 0);
    const arrow = isSorted ? (sortDir === 1 ? ' ▲' : ' ▼') : '';
    sp.textContent = `${c.label}${arrow}`;
    sp.dataset.sort = c.sort >= 0 ? String(c.sort) : '';
    if (c.tip) sp.title = c.tip;
    const classes = [];
    if (c.sort >= 0) classes.push('th-sort');
    if (c.num) classes.push('num');
    if (c.cls) classes.push(c.cls);
    if (isSorted) classes.push('is-sorted');
    sp.className = classes.join(' ');
  }
}

function syncFilterUi() {
  if (flagGroupEl) {
    const anyFilter = reqFlags !== 0 || forbidFlags !== 0 || scopeFilter >= 0 || liveOnlyFilter;
    for (const b of flagGroupEl.querySelectorAll('.fbtn')) {
      const bit = parseInt(b.dataset.flag, 10);
      const on = bit === 0 ? !anyFilter : (reqFlags & bit) !== 0;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
  let extraCount = 0;
  if (moreFlagChipsEl) {
    for (const b of moreFlagChipsEl.querySelectorAll('.mfp-chip')) {
      let on = false;
      if (b.dataset.flag) {
        on = (reqFlags & parseInt(b.dataset.flag, 10)) !== 0;
      } else if (b.dataset.forbid) {
        on = (forbidFlags & parseInt(b.dataset.forbid, 10)) !== 0;
      } else if (b.dataset.liveOnly) {
        on = liveOnlyFilter;
      }
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on) extraCount++;
    }
  }
  if (scopeSelect) scopeSelect.value = String(scopeFilter);
  if (scopeFilter >= 0) extraCount++;
  if (moreFiltersBtn) {
    moreFiltersBtn.textContent = extraCount ? `+FILTERS (${extraCount})` : '+FILTERS';
    moreFiltersBtn.classList.toggle('has-active', extraCount > 0);
  }
}

function computeEffectiveColPreset() {
  if (wideAuto && !isCompactViewport() && !(forceLiveProfiler && hasProfiledColabData())) {
    return 'wide';
  }
  return userColPreset;
}

function syncResponsiveIndexPreset(forceRender = false) {
  const paneW = indexPaneEl && !indexPaneEl.hidden ? indexPaneEl.clientWidth : window.innerWidth;
  const nextWide = !isCompactViewport() && paneW >= WIDE_INDEX_MIN_PX;
  const prevPreset = colPreset;
  wideAuto = nextWide;
  if (!nextWide) forceLiveProfiler = false;
  colPreset = computeEffectiveColPreset();
  indexPaneEl.dataset.preset = colPreset;
  if (controlsEl) {
    controlsEl.classList.toggle('is-wide-cols', colPreset === 'wide');
  }
  if (colPresetGroupEl) {
    for (const b of colPresetGroupEl.querySelectorAll('.fbtn')) {
      b.classList.toggle('active', b.dataset.preset === (colPreset === 'wide' ? '' : colPreset));
    }
  }
  if (forceRender || prevPreset !== colPreset) {
    updateColumnHeaders();
    renderPool(true);
  }
}

function setColPreset(name, autoSortLive = false) {
  if (!PRESET_HEADERS[name] || name === 'wide') return;
  if (wideAuto && !isCompactViewport()) {
    if (name === 'live') {
      if (hasProfiledColabData()) {
        forceLiveProfiler = !forceLiveProfiler;
        userColPreset = forceLiveProfiler ? 'live' : 'core';
      } else {
        forceLiveProfiler = false;
        // All LIVE columns are already visible in wide mode — jump straight to Live Active sort
        sortMode = 13;
        sortDir = 0;
        if (sortSelect) sortSelect.value = '13';
      }
    } else {
      forceLiveProfiler = false;
      userColPreset = name;
    }
  } else {
    forceLiveProfiler = false;
    userColPreset = name;
  }
  colPreset = computeEffectiveColPreset();
  indexPaneEl.dataset.preset = colPreset;
  if (controlsEl) {
    controlsEl.classList.toggle('is-wide-cols', colPreset === 'wide');
  }
  if (colPresetGroupEl) {
    for (const b of colPresetGroupEl.querySelectorAll('.fbtn')) {
      b.classList.toggle('active', b.dataset.preset === (colPreset === 'wide' ? '' : colPreset));
    }
  }
  if (autoSortLive && name === 'live' && sortMode === 0) {
    sortMode = 13;
    sortDir = 0;
    if (sortSelect) sortSelect.value = '13';
  }
  updateColumnHeaders();
  syncLiveConnections();
  if (autoSortLive && name === 'live' && wasmInstance) {
    runSearch(true);
  } else {
    renderPool(true);
  }
}

function applyAuditPreset(name) {
  reqFlags = 0;
  forbidFlags = 0;
  scopeFilter = -1;
  liveOnlyFilter = false;
  sortDir = 0;
  if (name === 'top-sorry') {
    reqFlags = FLAG_SORRY;
    forbidFlags = FLAG_VENDOR;
    sortMode = 6;
    setColPreset('core');
  } else if (name === 'deep-pure') {
    reqFlags = FLAG_TRANS_PURE;
    sortMode = 7;
    setColPreset('core');
  } else if (name === 'compiler-trusted') {
    reqFlags = FLAG_ND;
    forbidFlags = FLAG_VENDOR;
    sortMode = 6;
    setColPreset('audit');
  } else if (name === 'pillars') {
    reqFlags = FLAG_PILLAR;
    sortMode = 11;
    setColPreset('core');
  } else if (name === 'hot-frontier') {
    forbidFlags = FLAG_VENDOR;
    sortMode = 10;
    setColPreset('audit');
  } else if (name === 'slow-colab') {
    liveOnlyFilter = true;
    sortMode = 12;
    setColPreset('live');
  } else if (name === 'perm-gaps') {
    reqFlags = FLAG_PERM_GAP;
    sortMode = 6;
    setColPreset('audit');
  } else {
    sortMode = 0;
  }
  sortSelect.value = String(sortMode);
  syncFilterUi();
  syncLiveConnections();
  runSearch(true);
}

function runSearch(resetScroll = true) {
  if (!wasmInstance) return 0;
  const parsed = parseSearchQuery(qInput.value);
  const effReq = reqFlags | parsed.qReq;
  const effForbid = forbidFlags | parsed.qForbid;
  const effScope = parsed.qScope >= 0 ? parsed.qScope : scopeFilter;
  const effLiveOnly = liveOnlyFilter || parsed.qLiveOnly;

  const { written } = encoder.encodeInto(parsed.freeQuery, queryView);
  const t0 = performance.now();
  const wasmSort = sortMode >= 12 ? 0 : sortMode;
  let hits;
  if (wasmInstance.exports.search_v3) {
    hits = wasmInstance.exports.search_v3(
      written,
      areaFilter,
      effReq,
      effForbid,
      parsed.minDepth,
      parsed.maxDepth,
      effScope,
      wasmSort,
      sortDir
    );
  } else {
    hits = wasmInstance.exports.search(written, areaFilter, effReq & 0x0f, wasmSort);
  }

  let outCount = 0;
  const hasCellSet = Boolean(customModuleSet && customModuleSet.paths.size > 0);
  if (effLiveOnly || hasCellSet) {
    const cellSet = hasCellSet ? customModuleSet.paths : null;
    for (let i = 0; i < hits; i++) {
      const id = outU32[i];
      const p = rows[id]?.path;
      if (!p) continue;
      if (cellSet && !cellSet.has(p)) continue;
      if (effLiveOnly && !(colabByMod.has(p) || liveTracesByMod.has(p))) continue;
      activeIds[outCount++] = id;
    }
  } else {
    activeIds.set(outU32.subarray(0, hits), 0);
    outCount = hits;
  }

  // Dynamic runtime sort for Colab Build ms (12) and Live Trace activity (13)
  if ((sortMode === 12 || sortMode === 13) && outCount > 1) {
    const tmp = Array.from(activeIds.subarray(0, outCount));
    const asc = sortDir === 1;
    const score = (id) => {
      const p = rows[id]?.path;
      if (sortMode === 12) return colabByMod.get(p)?.elapsed_ms || builtWallByMod.get(p)?.ms || 0;
      const tr = liveTracesByMod.get(p);
      const cb = colabByMod.get(p);
      const bw = builtWallByMod.get(p);
      return Math.max(
        tr?.length ? tr[tr.length - 1].ts || tr.length : 0,
        cb?.ts || (cb ? 1 : 0),
        bw?.ts || 0
      );
    };
    tmp.sort((a, b) => {
      const ka = score(a);
      const kb = score(b);
      if (ka === kb) return a - b;
      return asc ? ka - kb : kb - ka;
    });
    for (let i = 0; i < outCount; i++) activeIds[i] = tmp[i];
  }

  activeCount = outCount;
  const dtUs = (performance.now() - t0) * 1000;

  if (resetScroll) {
    viewportEl.scrollTop = 0;
    activeCursor = 0;
  } else if (activeCursor >= activeCount) {
    activeCursor = Math.max(0, activeCount - 1);
  }
  matchCountEl.textContent = `${activeCount}/${rows.length}`;
  el('stat-perf').textContent = dtUs === 0 ? '<100µs' : `${Math.round(dtUs)}µs`;
  recordEngineLatencySample(dtUs);
  updateColumnHeaders();
  renderPool(true);
  return dtUs;
}

function closeModuleDossier() {
  openDossierId = -1;
  if (modDossierEl) modDossierEl.hidden = true;
}

async function openModuleDossier(modId) {
  if (!modDossierEl || !mdBodyEl || modId < 0 || modId >= rows.length) return;
  openDossierId = modId;
  if (isCompactViewport()) {
    if (!livePaneEl.hidden) toggleLive(false);
    if (!kernelDrawerEl.hidden) ensureKernelDrawer(false);
  }
  modDossierEl.hidden = false;
  const m = rows[modId];
  if (mdGhLink) mdGhLink.href = m.url;

  const renderBody = (dossierEntry) => {
    if (openDossierId !== modId) return;
    const frag = document.createDocumentFragment();

    const pEl = document.createElement('div');
    pEl.className = 'md-path';
    pEl.textContent = m.path.replace(/\./g, '.\u200b');
    const dEl = document.createElement('div');
    dEl.className = 'md-desc';
    dEl.textContent = m.desc || 'Lean 4 module';
    frag.append(pEl, dEl);

    // Epistemic & trust badge strip
    const badges = document.createElement('div');
    badges.className = 'md-badges';
    const addBadge = (txt, cls = '') => {
      const b = document.createElement('span');
      b.className = `badge ${cls}`.trim();
      b.textContent = txt;
      badges.appendChild(b);
    };
    if (m.sorrys > 0) addBadge(`ROOT SORRY:${m.sorrys} · BLAST ↓${m.blast}`, 'c-sorry');
    else if (m.axioms > 0) addBadge(`ROOT AXIOM:${m.axioms} · BLAST ↓${m.blast}`, 'c-ax');
    else if (m.flags & FLAG_TRANS_TAINT) addBadge(`TRANSITIVELY TAINTED · ${m.debtHop} HOP${m.debtHop === 1 ? '' : 'S'}`, 'c-sorry');
    else if (m.vendored) addBadge('VENDORED CLOSURE');
    else addBadge('✓ 100% TRANSITIVE KERNEL PURE', 'c-pure');

    if (m.flags & FLAG_GUARDED) addBadge(`assert_pure_kernel${dossierEntry?.guards ? ` ×${dossierEntry.guards}` : ''}`, 'c-pure');
    if (m.flags & FLAG_ND) addBadge('! native_decide (compiler trust)', 'c-ax');
    if (m.flags & FLAG_UNSAFE) addBadge('! UNSAFE', 'c-ax');
    if (m.flags & FLAG_PERM_GAP) addBadge('OPEN PROBLEM / FORMALIZATION GAP', 'c-sorry');
    if (m.scopeGrade) addBadge(`SCOPE · ${m.scopeGrade.toUpperCase()}`, scopeGradeClass(m.scopeGrade));
    if (proofMap.has(m.path)) addBadge('⚡ NANODA_LIB WASM VERIFIABLE', 'c-pure');
    const silMatch = siliconTheoryMap.get(m.path);
    if (silMatch) addBadge(`SILICON · ${silMatch.label.toUpperCase()}`, 'c-live');
    frag.appendChild(badges);

    // 8-cell structural KPI grid
    const kpis = document.createElement('div');
    kpis.className = 'md-kpis';
    const cells = [
      ['LOC', m.locStr],
      ['THMS / DECLS', `${m.theorems}/${m.decls} (${m.thmPctStr})`],
      ['PROOF DEPTH', `${m.depthStr} / L${meta?.stats?.max_depth || 64}`],
      ['IN / OUT', m.impStr],
      ['BLAST / CONE', m.blastStr],
      ['AGE / CHURN', `${m.ageStr} · ${m.commits} rev`],
      ['SCOPE GRADE', m.scopeGrade ? m.scopeGrade.toUpperCase() : '—'],
      ['TRUST SURFACE', m.trustStr],
    ];
    for (const [k, v] of cells) {
      const c = document.createElement('div');
      c.className = 'md-kpi';
      const ek = document.createElement('span');
      ek.className = 'k';
      ek.textContent = k;
      const ev = document.createElement('span');
      ev.className = 'v';
      ev.textContent = v;
      c.append(ek, ev);
      kpis.appendChild(c);
    }
    frag.appendChild(kpis);

    // Compile-Time Assumption & Trust Contract Card (100% deterministic from PPL3 + shards + meta.trust_surface)
    const shardModEarly = shardDoc?.modules?.[m.path] || null;
    const ktEarly = shardModEarly?.kernel_truth || null;
    const mScopesEarly = scopesByModPath.get(m.path);
    const prEarly = proofMap.get(m.path);
    const contractCard = document.createElement('section');
    contractCard.className = 'md-contract';
    contractCard.setAttribute('aria-label', 'Compile-Time Assumption and Trust Contract');
    const cHdr = document.createElement('div');
    cHdr.className = 'md-sec-hdr';
    const cTitle = document.createElement('span');
    cTitle.textContent = 'ASSUMPTION & TRUST CONTRACT';
    const cTrustLink = document.createElement('a');
    cTrustLink.className = 'st-link';
    cTrustLink.href = meta?.trust_surface?.physproof?.trust_url || 'https://github.com/mischa-thisness/PhysProof/blob/main/TRUST.md';
    cTrustLink.target = '_blank';
    cTrustLink.rel = 'noopener';
    cTrustLink.textContent = 'TRUST.md ↗';
    cHdr.append(cTitle, cTrustLink);
    contractCard.appendChild(cHdr);

    const addContractRow = (label, value, cls = '') => {
      const row = document.createElement('div');
      row.className = 'md-contract-row';
      const kEl = document.createElement('span');
      kEl.className = 'md-ck';
      kEl.textContent = label;
      const vEl = document.createElement('span');
      vEl.className = `md-cv ${cls}`.trim();
      vEl.textContent = value;
      row.append(kEl, vEl);
      contractCard.appendChild(row);
    };

    const axRaw = Array.isArray(ktEarly?.axioms) ? ktEarly.axioms : null;
    const stdSet = new Set(['propext', 'Classical.choice', 'Quot.sound']);
    const nonStdAx = axRaw ? axRaw.filter((a) => !stdSet.has(a)) : null;
    let axSummary;
    let axCls = 'c-pure';
    if (nonStdAx) {
      if (nonStdAx.length === 0) {
        axSummary = axRaw.length
          ? `Standard kernel only (${axRaw.join(', ')})`
          : '0 axioms (pure intuitionistic kernel)';
      } else {
        axSummary = `Non-standard (${nonStdAx.length}): ${nonStdAx.slice(0, 4).join(', ')}${nonStdAx.length > 4 ? '…' : ''}`;
        axCls = nonStdAx.includes('sorryAx') ? 'c-sorry' : 'c-ax';
      }
    } else if (m.sorrys > 0 || m.axioms > 0 || (m.flags & FLAG_TRANS_TAINT)) {
      const bits = [];
      if (m.sorrys > 0) bits.push(`${m.sorrys} local sorry`);
      if (m.axioms > 0) bits.push(`${m.axioms} custom axiom`);
      if (m.flags & FLAG_TRANS_TAINT) bits.push(`tainted ${m.debtHop} hop${m.debtHop === 1 ? '' : 's'} upstream`);
      axSummary = bits.join(' · ');
      axCls = m.sorrys > 0 || (m.flags & FLAG_TRANS_TAINT) ? 'c-sorry' : 'c-ax';
    } else {
      axSummary = m.vendored
        ? 'Vendored external closure (standard kernel)'
        : 'Standard kernel only (propext, Classical.choice, Quot.sound)';
    }
    if (m.flags & FLAG_GUARDED) {
      axSummary += ` · assert_pure_kernel${dossierEntry?.guards ? ` ×${dossierEntry.guards}` : ''}`;
    }
    addContractRow('AXIOMS', axSummary, axCls);

    const ppTs = meta?.trust_surface?.physproof;
    const forbTot = ppTs ? (ppTs.forbidden_total ?? 0) : 0;
    const escTxt = (m.flags & FLAG_UNSAFE)
      ? 'UNSAFE declaration present (flagged)'
      : (m.flags & FLAG_ND)
        ? `Pinned native_decide (Lean compiler trust · ${ppTs?.native_decide_hits ?? 24}/${ppTs?.native_decide_ceiling ?? 24} repo ceiling) · ${forbTot} impl_by/csimp/extern`
        : `${forbTot} impl_by · 0 csimp · 0 @[extern] · 0 unsafe · 0 native_decide`;
    addContractRow('ESCAPES', escTxt, (m.flags & (FLAG_ND | FLAG_UNSAFE)) ? 'c-ax' : 'c-pure');

    let scopeTxt;
    let scopeCls = '';
    if (m.flags & FLAG_PERM_GAP) {
      scopeTxt = 'Permanent research frontier (PermanentSorryRegistry.lean) — intentionally open';
      scopeCls = 'c-sorry';
    } else if (mScopesEarly?.length) {
      const grades = [...new Set(mScopesEarly.map((s) => s.grade.toUpperCase()))].join(', ');
      const firstDetail = (mScopesEarly[0].detail || '').trim();
      scopeTxt = firstDetail ? `[${grades}] ${firstDetail.slice(0, 120)}${firstDetail.length > 120 ? '…' : ''}` : `[${grades}] Logged in HeadlineScopeLedger.lean`;
      scopeCls = scopeGradeClass(mScopesEarly[0].grade);
    } else if (m.sorrys > 0) {
      scopeTxt = `Active formalization debt (${m.sorrys} sorry · blast ↓${m.blast})`;
      scopeCls = 'c-sorry';
    } else {
      scopeTxt = `Compiled Lean 4 theorem module · 0 local sorry · ${m.theorems} theorems`;
      scopeCls = 'c-pure';
    }
    addContractRow('SCOPE', scopeTxt, scopeCls);

    let planeTxt;
    let planeCls = '';
    if (prEarly) {
      planeTxt = `Plane W (Browser Wasm) · nanoda_lib independent closure (${prEarly.key})`;
      planeCls = 'c-pure';
    } else if (silMatch) {
      planeTxt = `Plane W + B3 Silicon Bridge · ${silMatch.label} (${silMatch.block})`;
      planeCls = 'c-live';
    } else if (ktEarly?.proof_mass?.nanoda_closure_est_kb) {
      planeTxt = `Plane C (Lean 4.36 + Mathlib CI) · est. export closure ~${fmtCompactNum(ktEarly.proof_mass.nanoda_closure_est_kb)} KB`;
    } else {
      planeTxt = 'Plane C (Lean 4.36 + Mathlib CI kernel)';
    }
    addContractRow('PLANE', planeTxt, planeCls);
    frag.appendChild(contractCard);

    // Upstream culprits (if transitively tainted)
    if (dossierEntry?.culprits?.length) {
      const sec = document.createElement('div');
      sec.className = 'md-sec';
      const hdr = document.createElement('div');
      hdr.className = 'md-sec-hdr';
      hdr.textContent = 'UPSTREAM DEBT CULPRITS (CLICK TO INSPECT)';
      const list = document.createElement('div');
      list.className = 'md-culp-list';
      for (const cp of dossierEntry.culprits) {
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.className = 'md-culp-btn';
        cb.textContent = cp.replace(/^PhysProof\./, '');
        cb.title = cp;
        cb.addEventListener('click', () => {
          const cid = pathToRowId.get(cp);
          if (cid != null) openModuleDossier(cid);
        });
        list.appendChild(cb);
      }
      sec.append(hdr, list);
      frag.appendChild(sec);
    }

    // Honest Headline Scope Ledger grades (from HeadlineScopeLedger.lean)
    const mScopes = scopesByModPath.get(m.path);
    if (mScopes && mScopes.length) {
      const sec = document.createElement('div');
      sec.className = 'md-sec';
      const hdr = document.createElement('div');
      hdr.className = 'md-sec-hdr';
      hdr.textContent = `HONEST SCOPE LEDGER (${mScopes.length})`;
      sec.appendChild(hdr);
      for (const sc of mScopes) {
        const item = document.createElement('div');
        item.className = 'g-tag-item';
        const top = document.createElement('div');
        top.className = 'g-tag-top';
        const gb = document.createElement('span');
        gb.className = `badge ${scopeGradeClass(sc.grade)}`.trim();
        gb.textContent = sc.grade.toUpperCase();
        const dn = document.createElement('span');
        dn.className = 'g-tag-lbl';
        dn.textContent = sc.decl.replace(/^PhysProof\./, '');
        top.append(gb, dn);
        item.appendChild(top);
        if (sc.detail) {
          const dt = document.createElement('div');
          dt.className = 'md-scope-detail';
          dt.textContent = sc.detail;
          item.appendChild(dt);
        }
        if (sc.source) {
          const sr = document.createElement('div');
          sr.className = 'md-scope-src';
          sr.textContent = `Source: ${sc.source}`;
          item.appendChild(sr);
        }
        const axEl = document.createElement('div');
        axEl.className = 'md-scope-ax';
        axEl.textContent = sc.axioms?.length
          ? `Non-std axioms (${sc.axioms.length}): ${sc.axioms.join(', ')}`
          : 'Kernel axioms: standard only (propext, Classical.choice, Quot.sound)';
        item.appendChild(axEl);
        sec.appendChild(item);
      }
      frag.appendChild(sec);
    }

    // PP-XXXX Pillar Tags & Clickable Literature / BibTeX Citations
    const mTags = tagsByModPath.get(m.path);
    if (mTags && mTags.length) {
      const sec = document.createElement('div');
      sec.className = 'md-sec';
      const hdr = document.createElement('div');
      hdr.className = 'md-sec-hdr';
      hdr.textContent = `PERMANENT PP-XXXX PILLARS (${mTags.length})`;
      sec.appendChild(hdr);
      for (const t of mTags) {
        const item = document.createElement('div');
        item.className = 'g-tag-item';
        const top = document.createElement('div');
        top.className = 'g-tag-top';
        const idB = document.createElement('span');
        idB.className = 'g-tag-id';
        idB.textContent = t.id;
        const lbl = document.createElement('span');
        lbl.className = 'g-tag-lbl';
        lbl.textContent = `${t.label} (${t.tier})`;
        top.append(idB, lbl);
        if (t.scope?.grade) {
          const sb = document.createElement('span');
          sb.className = `badge ${scopeGradeClass(t.scope.grade)}`.trim();
          sb.textContent = t.scope.grade;
          sb.title = t.scope.detail || '';
          top.appendChild(sb);
        }
        item.appendChild(top);
        if (t.refs?.length) {
          const rw = document.createElement('div');
          rw.className = 'g-tag-refs';
          for (const rf of t.refs) {
            const bibRec = rf.bib_key ? bibByKey.get(rf.bib_key) : (rf.kind === 'BIB' ? bibByKey.get(rf.id) : null);
            const tip = rf.citation || (bibRec ? `${bibRec.author || ''} (${bibRec.year || ''}) ${bibRec.title || ''}`.trim() : '');
            const url = rf.url || bibRec?.url || '';
            const prefix = rf.work_label && !['WIKIDATA', 'DOI', 'ARXIV', 'DLMF', 'STACKS', 'BIB'].includes(rf.kind)
              ? rf.work_label
              : rf.kind;
            if (url) {
              const a = document.createElement('a');
              a.className = 'g-ref-chip';
              a.href = url;
              a.target = '_blank';
              a.rel = 'noopener';
              if (tip) a.title = tip;
              a.textContent = `${prefix}:${rf.id}${rf.note ? ' · ' + rf.note : ''} ↗`;
              rw.appendChild(a);
            } else {
              const sp = document.createElement('span');
              sp.className = 'g-ref-chip';
              if (tip) sp.title = tip;
              sp.textContent = `${prefix} ${rf.id}${rf.note ? ' · ' + rf.note : ''}`;
              rw.appendChild(sp);
            }
          }
          item.appendChild(rw);
        }
        sec.appendChild(item);
      }
      frag.appendChild(sec);
    }

    // Corpus Manifest & Ecosystem Provenance (formalization.yaml v0.4 + references.bib)
    if (formalizationMeta && (mTags?.length || mScopes?.length || m.area === '(Root)')) {
      const sec = document.createElement('div');
      sec.className = 'md-sec';
      const hdr = document.createElement('div');
      hdr.className = 'md-sec-hdr';
      hdr.textContent = `FORMALIZATION.YAML (${formalizationMeta.version || 'v0.4'})`;
      const clsWrap = document.createElement('div');
      clsWrap.className = 'g-tag-refs';
      for (const ax of formalizationMeta.classification?.arxiv || []) {
        const sp = document.createElement('span');
        sp.className = 'g-ref-chip';
        sp.textContent = `arXiv:${ax}`;
        clsWrap.appendChild(sp);
      }
      for (const ms of formalizationMeta.classification?.msc2020 || []) {
        const sp = document.createElement('span');
        sp.className = 'g-ref-chip';
        sp.textContent = `MSC:${ms}`;
        clsWrap.appendChild(sp);
      }
      if (bibByKey.size > 0) {
        const sp = document.createElement('span');
        sp.className = 'g-ref-chip';
        sp.textContent = `references.bib (${bibByKey.size})`;
        clsWrap.appendChild(sp);
      }
      sec.append(hdr, clsWrap);
      if (formalizationMeta.related_formalizations?.length) {
        const relWrap = document.createElement('div');
        relWrap.className = 'g-tag-refs';
        for (const rel of formalizationMeta.related_formalizations.slice(0, 6)) {
          if (!rel?.id) continue;
          const a = document.createElement('a');
          a.className = 'g-ref-chip';
          a.href = rel.id;
          a.target = '_blank';
          a.rel = 'noopener';
          const shortRepo = rel.id.replace(/^https?:\/\/github\.com\//, '');
          a.textContent = `${shortRepo}${rel.relationship ? ' (' + rel.relationship + ')' : ''} ↗`;
          if (rel.note) a.title = rel.note;
          relWrap.appendChild(a);
        }
        sec.appendChild(relWrap);
      }
      frag.appendChild(sec);
    }

    // Colab Lean 4 Profiler card
    const cb = colabByMod.get(m.path);
    if (cb) {
      const cBox = document.createElement('div');
      cBox.className = 'g-mod-colab';
      const axTxt = Array.isArray(cb.axioms) && cb.axioms.length ? cb.axioms.join(', ') : 'standard';
      cBox.textContent = `COLAB PROFILER: ${(cb.elapsed_ms / 1000).toFixed(2)}s wall · elab ${Math.round(cb.elab_ms || 0)}ms · kernel ${Math.round(cb.kernel_ms || 0)}ms · ${(cb.heartbeats || 0).toLocaleString()} hb · axioms [${axTxt}]`;
      frag.appendChild(cBox);
    }

    // Recent Live Traces on this module (newest at top)
    const tr = liveTracesByMod.get(m.path);
    if (tr?.length) {
      const sec = document.createElement('div');
      sec.className = 'md-sec';
      const hdr = document.createElement('div');
      hdr.className = 'md-sec-hdr';
      hdr.textContent = `RECENT LIVE TRACES (${tr.length})`;
      sec.appendChild(hdr);
      for (const ev of tr.slice(-4).reverse()) {
        const r = document.createElement('div');
        r.className = `g-trace-mini kind-${ev.kind || 'status'}`;
        if (ev.seq > 0) applyFreshGlow(r, mainTraceFreshAt, ev.seq, 'ev-fresh');
        const st = document.createElement('strong');
        st.textContent = `${(ev.kind || 'status').toUpperCase()} #${ev.seq || 0} `;
        r.append(st, document.createTextNode((ev.text || '').replace(/\s+/g, ' ').slice(0, 140)));
        sec.appendChild(r);
      }
      frag.appendChild(sec);
    }

    // Actions row
    const acts = document.createElement('div');
    acts.className = 'md-actions';
    const gBtn = document.createElement('button');
    gBtn.type = 'button';
    gBtn.className = 'btn';
    gBtn.textContent = '⌖ FLY TO GRAPH';
    gBtn.addEventListener('click', () => flyToGraphModule(m.path));
    acts.appendChild(gBtn);

    const pr = proofMap.get(m.path);
    if (pr) {
      const vb = document.createElement('button');
      vb.type = 'button';
      vb.className = 'btn btn-verify';
      vb.textContent = `⚡ VERIFY KERNEL (${pr.key})`;
      vb.addEventListener('click', () => ensureKernelDrawer(true, pr));
      acts.appendChild(vb);
    }
    if (silMatch) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'btn btn-verify';
      sb.textContent = `SILICON (${silMatch.label})`;
      sb.addEventListener('click', () => openSiliconView(silMatch.block, 'block'));
      acts.appendChild(sb);
    }
    const lb = document.createElement('button');
    lb.type = 'button';
    lb.className = 'btn btn-live';
    lb.textContent = 'LIVE FEED';
    lb.addEventListener('click', () => toggleLive(true, 'main'));
    acts.appendChild(lb);
    frag.appendChild(acts);

    // =========================================================================
    // 3-ZONE SPLIT-TRUST DOSSIER (Lazy-loaded from /dossier-<area>.json)
    // =========================================================================
    const shardMod = shardDoc?.modules?.[m.path] || null;
    if (shardMod) {
      const kt = shardMod.kernel_truth || {};
      const ek = shardMod.empirical_kernel || {};
      const rd = shardMod.research_dossier || null;
      const dr = shardMod.drift || null;

      // ---------- ZONE 1: KERNEL TRUTH (Layer-2 Deterministic Ground Truth) ----------
      const z1 = document.createElement('section');
      z1.className = 'md-zone md-zone-kernel';
      const z1Hdr = document.createElement('div');
      z1Hdr.className = 'md-zone-hdr';
      const z1Title = document.createElement('span');
      z1Title.textContent = 'ZONE 1 · KERNEL TRUTH';
      const z1Sub = document.createElement('span');
      z1Sub.className = 'md-zone-sub';
      z1Sub.textContent = `LAYER-2 COMPILER · ${kt.spdx?.license || 'CC0-1.0'}`;
      z1Hdr.append(z1Title, z1Sub);
      z1.appendChild(z1Hdr);

      const con = kt.constructivity || {};
      const pm = kt.proof_mass || {};
      const prof = kt.profiler || {};
      const topo = kt.topology || {};
      const ea = kt.epistemic_audit || {};

      // Two-Axis Constructivity bars (Data vs Prop)
      const barGrid = document.createElement('div');
      barGrid.className = 'md-bar-grid';
      const addBar = (title, valStr, pct, barCls) => {
        const box = document.createElement('div');
        box.className = 'md-bar-box';
        const lbl = document.createElement('div');
        lbl.className = 'md-bar-lbl';
        const sL = document.createElement('span');
        sL.textContent = title;
        const sR = document.createElement('span');
        sR.textContent = valStr;
        lbl.append(sL, sR);
        const trk = document.createElement('div');
        trk.className = 'md-bar-track';
        const fill = document.createElement('div');
        fill.className = `md-bar-fill ${barCls}`.trim();
        fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
        trk.appendChild(fill);
        box.append(lbl, trk);
        barGrid.appendChild(box);
      };
      const dTot = con.data_total || 0;
      const dComp = con.data_computable || 0;
      const dPct = dTot > 0 ? Math.round((100 * dComp) / dTot) : 100;
      addBar(
        'DATA COMPUTABILITY',
        dTot > 0 ? `${dComp}/${dTot} (${dPct}%)` : 'Prop-only',
        dPct,
        dTot === 0 ? 'is-prop' : dPct >= 80 ? '' : dPct >= 30 ? 'is-mid' : 'is-low'
      );
      const pTot = con.prop_total || 0;
      const pCon = con.prop_constructive || 0;
      const pPct = pTot > 0 ? Math.round((100 * pCon) / pTot) : 0;
      addBar(
        'PROP CONSTRUCTIVE',
        pTot > 0 ? `${pCon}/${pTot} (${pPct}%)` : '0 thms',
        pPct,
        pPct >= 80 ? '' : pPct >= 30 ? 'is-mid' : 'is-low'
      );
      z1.appendChild(barGrid);

      // Kernel telemetry KPI strip
      const kGrid = document.createElement('div');
      kGrid.className = 'md-kpis';
      const kCells = [
        ['EXTRACT CLASS', String(con.extract_class || '—').toUpperCase()],
        ['FINITE DOM', `${Math.round((con.finite_domain_ratio || 0) * 100)}%`],
        ['EXPR DAG', fmtCompactNum(pm.expr_dag_nodes || 0)],
        ['PROOF/STMT', `${(pm.proof_to_stmt_ratio || 0).toFixed(1)}× · u${pm.max_universe || 0}`],
        ['ELAB / KERN', prof.profiled ? `${fmtMsCompact(prof.elab_ms)} / ${fmtMsCompact(prof.kernel_ms)}` : '—'],
        ['NANODA EST', pm.nanoda_closure_est_kb ? `~${fmtCompactNum(pm.nanoda_closure_est_kb)} KB` : '—'],
        ['BLAST / REV', `↓${topo.blast_size ?? 0} / ↑${topo.reverse_blast_size ?? 0}`],
        ['PAGERANK', `${topo.pagerank_q16 ?? 0}${topo.articulation_point ? ' · AP' : ''}`],
      ];
      for (const [k, v] of kCells) {
        const c = document.createElement('div');
        c.className = 'md-kpi';
        const ek2 = document.createElement('span');
        ek2.className = 'k';
        ek2.textContent = k;
        const ev2 = document.createElement('span');
        ev2.className = 'v';
        ev2.textContent = v;
        c.append(ek2, ev2);
        kGrid.appendChild(c);
      }
      z1.appendChild(kGrid);

      // Exact Axioms + SPDX Provenance
      const axChips = document.createElement('div');
      axChips.className = 'md-chip-row';
      const axList = Array.isArray(kt.axioms) ? kt.axioms : [];
      if (axList.length) {
        for (const ax of axList.slice(0, 10)) {
          const sp = document.createElement('span');
          const isStd = ax === 'propext' || ax === 'Classical.choice' || ax === 'Quot.sound';
          sp.className = `md-chip ${isStd ? 'is-pure' : ax === 'sorryAx' ? 'is-warn' : 'is-err'}`;
          sp.textContent = ax;
          axChips.appendChild(sp);
        }
      } else {
        const sp = document.createElement('span');
        sp.className = 'md-chip is-pure';
        sp.textContent = '0 axioms (pure kernel)';
        axChips.appendChild(sp);
      }
      if (kt.spdx?.upstream_repo) {
        const sp = document.createElement('span');
        sp.className = 'md-chip is-warn';
        const shortUp = kt.spdx.upstream_repo.replace(/^https?:\/\/github\.com\//, '');
        sp.textContent = `${kt.spdx.license} · ${shortUp}@${(kt.spdx.upstream_commit || '').slice(0, 8)}`;
        axChips.appendChild(sp);
      }
      z1.appendChild(axChips);

      // Type-interface vs Proof-only semantic edges summary
      const semEdges = Array.isArray(kt.semantic_edges) ? kt.semantic_edges : [];
      if (semEdges.length) {
        const typeDeps = semEdges.filter((e) => (e.type_uses || 0) > 0);
        const proofOnly = semEdges.filter((e) => (e.type_uses || 0) === 0);
        const sLine = document.createElement('div');
        sLine.className = 'md-prose-sub';
        sLine.textContent = `Semantic deps: ${typeDeps.length} type-interface · ${proofOnly.length} proof-only (${semEdges.reduce((a, e) => a + (e.const_uses || 0), 0)} const uses)`;
        z1.appendChild(sLine);
      }

      // Built-in adversarial guards + ProbeDegenerate findings
      if (ea.adversarial_guards?.length) {
        const gSec = document.createElement('div');
        gSec.className = 'md-prose-sub';
        gSec.textContent = `Built-in adversarial / sharpness guards (${ea.adversarial_guards.length}): ${ea.adversarial_guards.slice(0, 6).map((x) => x.split('.').slice(-1)[0]).join(', ')}${ea.adversarial_guards.length > 6 ? '…' : ''}`;
        z1.appendChild(gSec);
      }
      if (ea.degenerate_signals?.length) {
        const dBox = document.createElement('div');
        dBox.className = 'md-ceiling-banner';
        dBox.textContent = `ProbeDegenerate (${ea.degenerate_signals.length}): ${ea.degenerate_signals.slice(0, 3).map((d) => `${String(d.decl || '').split('.').slice(-1)[0]} [${d.signal}]`).join(' · ')}`;
        z1.appendChild(dBox);
      }
      frag.appendChild(z1);

      // ---------- ZONE 2: EMPIRICAL & METROLOGY (Layer-2.5 + Layer-3) ----------
      const z2 = document.createElement('section');
      z2.className = 'md-zone md-zone-empirical';
      const empTier = rd?.empirical?.tier || ek.tier || 'E0';
      const empMod = rd?.empirical?.modality || (empTier === 'E3' ? 'direct_experiment' : 'none');
      const z2Hdr = document.createElement('div');
      z2Hdr.className = 'md-zone-hdr';
      const z2Title = document.createElement('span');
      z2Title.textContent = 'ZONE 2 · EMPIRICAL & METROLOGY';
      const z2Badge = document.createElement('span');
      z2Badge.className = `md-chip ${empTier === 'E3' ? 'is-pure' : empTier === 'E2' ? 'is-mag' : empTier === 'E1' ? 'is-warn' : ''}`.trim();
      z2Badge.textContent = `${empTier} · ${empMod.replace(/_/g, ' ').toUpperCase()}`;
      z2Hdr.append(z2Title, z2Badge);
      z2.appendChild(z2Hdr);

      // Permanent E3 ceiling warning (e.g., YangMillsMassGap)
      if (rd?.epistemic_audit?.permanent_e3_ceiling) {
        const cb2 = document.createElement('div');
        cb2.className = 'md-ceiling-banner';
        const upgCeil = rd.empirical?.regime_and_breakdown?.missing_omnibus_upgrade;
        cb2.textContent = `PERMANENT E3 CEILING: ${upgCeil?.auto_clear_when || rd.epistemic_audit?.audit_notes || 'Ineligible for E3 promotion (toy_model / open problem).'}`;
        z2.appendChild(cb2);
      }

      // E3 Kernel-Discharged Witnesses (Emerald)
      const e3List = rd?.empirical?.e3_kernel_witnesses?.length ? rd.empirical.e3_kernel_witnesses : ek.e3_witnesses || [];
      if (e3List.length) {
        for (const w of e3List.slice(0, 5)) {
          const card = document.createElement('div');
          card.className = 'md-e3-card';
          const vm = w.validation_module || w.validationModule || '';
          const vt = w.validation_theorem || w.validationTheorem || '';
          const td = w.theory_decl || w.theoryDecl || '';
          const md = w.measurement_decl || w.measurementDecl || '';
          const ck = w.citation_key || (w.doi ? `doi:${w.doi}` : '');
          card.textContent = `✓ E3 KERNEL WITNESS: ${vm.split('.').slice(-1)[0]}.${vt.split('.').slice(-1)[0]} couples ${td.split('.').slice(-1)[0]} ↔ ${md.split('.').slice(-1)[0]} (${ck})`;
          z2.appendChild(card);
        }
      }

      // GUM Error-Budget Benchmarks Table
      if (rd?.empirical?.benchmarks?.length) {
        const tbl = document.createElement('table');
        tbl.className = 'md-tbl';
        const thead = document.createElement('thead');
        const htr = document.createElement('tr');
        for (const h of ['Experiment', 'GUM Measured (Stat / Sys / Model)', 'Yr', 'Source']) {
          const th = document.createElement('th');
          th.textContent = h;
          htr.appendChild(th);
        }
        thead.appendChild(htr);
        tbl.appendChild(thead);
        const tbody = document.createElement('tbody');
        for (const b of rd.empirical.benchmarks) {
          const tr2 = document.createElement('tr');
          const td1 = document.createElement('td');
          const flagsB = [b.indirect_downstream ? 'indirect' : '', b.in_physproof_omnibus ? 'Omnibus' : ''].filter(Boolean).join(', ');
          td1.textContent = `${b.experiment}${flagsB ? ` [${flagsB}]` : ''}`;
          const td2 = document.createElement('td');
          const eb = b.error_budget || {};
          td2.textContent = `${b.measured_value} (${b.agreement_sigma}; stat: ${eb.stat_1sigma || '—'}; sys: ${eb.sys_1sigma || '—'}; model: ${eb.theory_or_model_err || '—'})`;
          const td3 = document.createElement('td');
          td3.textContent = String(b.year || '');
          const td4 = document.createElement('td');
          const ck = String(b.citation_key || '');
          if (ck.startsWith('doi:')) {
            const a = document.createElement('a');
            a.className = 'g-ref-chip';
            a.href = `https://doi.org/${ck.slice(4)}`;
            a.target = '_blank';
            a.rel = 'noopener';
            a.textContent = `${b.bib_key} ↗`;
            td4.appendChild(a);
          } else if (ck.startsWith('arxiv:')) {
            const a = document.createElement('a');
            a.className = 'g-ref-chip';
            a.href = `https://arxiv.org/abs/${ck.slice(6)}`;
            a.target = '_blank';
            a.rel = 'noopener';
            a.textContent = `${b.bib_key} ↗`;
            td4.appendChild(a);
          } else {
            td4.textContent = b.bib_key || ck;
          }
          tr2.append(td1, td2, td3, td4);
          tbody.appendChild(tr2);
        }
        tbl.appendChild(tbody);
        z2.appendChild(tbl);
      } else if (empTier === 'E0') {
        const e0Txt = document.createElement('div');
        e0Txt.className = 'md-prose-sub';
        e0Txt.textContent = 'E0 (honored default) — Pure mathematical / metatheoretic / logical module. No physical observable or laboratory benchmark claimed.';
        z2.appendChild(e0Txt);
      }

      // Validity envelope & breakdown regimes + missing_omnibus_upgrade
      if (rd?.empirical?.regime_and_breakdown) {
        const rb = rd.empirical.regime_and_breakdown;
        if (rb.validity_envelope) {
          const ve = document.createElement('div');
          ve.className = 'md-prose-sub';
          ve.textContent = `Validity envelope: ${rb.validity_envelope}`;
          z2.appendChild(ve);
        }
        if (rb.where_idealization_breaks?.length) {
          const brk = document.createElement('div');
          brk.className = 'md-prose-sub';
          brk.textContent = `Breakdown regimes: ${rb.where_idealization_breaks.join(' · ')}`;
          z2.appendChild(brk);
        }
        const upg = rb.missing_omnibus_upgrade;
        if (upg && upg.status === 'open') {
          const ub = document.createElement('div');
          ub.className = 'md-upgrade-box';
          ub.textContent = `E2 → E3 UPGRADE TARGET (${upg.target_validation_module || 'Validation/'}): ${upg.bridge_theorem_sketch || upg.auto_clear_when || ''}`;
          z2.appendChild(ub);
        }
      }
      frag.appendChild(z2);

      // ---------- ZONE 3: PRIOR WORK & BRIDGE (Quarantined Layer-3 + Drift) ----------
      const z3 = document.createElement('section');
      z3.className = 'md-zone md-zone-research';
      const z3Hdr = document.createElement('div');
      z3Hdr.className = 'md-zone-hdr';
      const z3Title = document.createElement('span');
      z3Title.textContent = 'ZONE 3 · PRIOR WORK & BRIDGE';
      const z3Badges = document.createElement('div');
      z3Badges.className = 'md-chip-row';
      if (dr?.badges?.length) {
        for (const db of dr.badges) {
          const sp = document.createElement('span');
          sp.className = `md-chip ${db === 'FRESH' ? 'is-pure' : 'is-err'}`;
          sp.textContent = db;
          z3Badges.appendChild(sp);
        }
      } else {
        const sp = document.createElement('span');
        sp.className = 'md-chip';
        sp.textContent = 'LAYER-2 ONLY';
        z3Badges.appendChild(sp);
      }
      z3Hdr.append(z3Title, z3Badges);
      z3.appendChild(z3Hdr);

      if (rd) {
        // <=120-word 3-part summary
        const sBox = document.createElement('div');
        sBox.className = 'md-prose';
        sBox.textContent = rd.summary?.plain_thesis || '';
        const sSub = document.createElement('div');
        sSub.className = 'md-prose-sub';
        sSub.textContent = `${rd.summary?.formal_envelope || ''} ${rd.summary?.proof_engine || ''}`.trim();
        z3.append(sBox, sSub);

        // Lineage timeline
        const lin = rd.literature?.lineage;
        if (lin) {
          const tl = document.createElement('div');
          tl.className = 'md-timeline';
          const addTl = (role, item) => {
            if (!item) return;
            const row = document.createElement('div');
            row.className = 'md-tl-item';
            const yr = document.createElement('span');
            yr.className = 'md-tl-yr';
            yr.textContent = `${role} [${item.bib_key || ''}]`;
            const txt = document.createTextNode(`${item.ref || ''} — ${item.role || ''}`);
            row.append(yr, txt);
            tl.appendChild(row);
          };
          addTl('ORIGIN', lin.origin);
          addTl('FORMALIZED', lin.direct_formalized_source);
          for (const mr of lin.modern_refinements || []) addTl('REFINEMENT', mr);
          z3.appendChild(tl);
        }

        // Cross-prover parity matrix + novelty class
        const epPar = rd.literature?.ecosystem_parity;
        if (epPar) {
          const novChip = document.createElement('div');
          novChip.className = 'md-chip-row';
          const nc = document.createElement('span');
          nc.className = 'md-chip is-pure';
          nc.textContent = `NOVELTY: ${String(epPar.novelty_class || '').replace(/_/g, ' ').toUpperCase()}`;
          novChip.appendChild(nc);
          z3.appendChild(novChip);

          const ptbl = document.createElement('table');
          ptbl.className = 'md-tbl';
          const pth = document.createElement('thead');
          const phr = document.createElement('tr');
          for (const h of ['Ecosystem', 'Parity / Prior Formalization']) {
            const th = document.createElement('th');
            th.textContent = h;
            phr.appendChild(th);
          }
          pth.appendChild(phr);
          ptbl.appendChild(pth);
          const ptb = document.createElement('tbody');
          for (const [label, val] of [
            ['Mathlib4', epPar.mathlib4],
            ['PhysLean / HepLean', epPar.physlib_physlean],
            ['Coq / Rocq', epPar.coq_rocq],
            ['Isabelle AFP', epPar.isabelle_afp],
            ['Other Lean 4', epPar.other_lean],
          ]) {
            const tr3 = document.createElement('tr');
            const tdL = document.createElement('td');
            tdL.textContent = label;
            const tdV = document.createElement('td');
            tdV.textContent = String(val || '—');
            tr3.append(tdL, tdV);
            ptb.appendChild(tr3);
          }
          ptbl.appendChild(ptb);
          z3.appendChild(ptbl);
        }

        // Quarantined Bridge Card (B0 / B1-B2 Candidate / B3 Verified)
        const br = rd.bridge || { tier: 'B0', status: 'none' };
        const bCard = document.createElement('div');
        bCard.className = `md-bridge-card ${br.tier === 'B3' ? 'is-b3' : br.tier === 'B0' ? 'is-b0' : 'is-cand'}`;
        const bTop = document.createElement('div');
        bTop.className = 'md-zone-hdr';
        const bLbl = document.createElement('span');
        bLbl.textContent =
          br.tier === 'B3'
            ? `BRIDGE · ${br.tier} VERIFIED (${String(br.target_layer || '').toUpperCase()})`
            : br.tier === 'B0'
              ? 'BRIDGE · B0 NONE (PURE THEORY)'
              : `BRIDGE · ${br.tier} CANDIDATE (${String(br.target_layer || '').toUpperCase()})`;
        const bSt = document.createElement('span');
        bSt.className = `md-chip ${br.tier === 'B3' ? 'is-gold' : br.tier === 'B0' ? '' : 'is-pure'}`;
        bSt.textContent = String(br.status || 'none').toUpperCase();
        bTop.append(bLbl, bSt);
        bCard.appendChild(bTop);

        if (br.tier === 'B0') {
          const b0Txt = document.createElement('div');
          b0Txt.className = 'md-prose-sub';
          b0Txt.textContent = 'Honored default: pure theory / continuum / metatheoretic module with no hardware or OS bridge claimed.';
          bCard.appendChild(b0Txt);
        } else {
          if (br.target_symbol) {
            const symEl = document.createElement('div');
            symEl.className = 'md-prose';
            symEl.textContent = `Target symbol: ${br.target_symbol}`;
            bCard.appendChild(symEl);
          }
          if (br.rationale) {
            const ratEl = document.createElement('div');
            ratEl.className = 'md-prose-sub';
            ratEl.textContent = br.rationale;
            bCard.appendChild(ratEl);
          }
          if (br.lean_sketch) {
            const det = document.createElement('details');
            det.className = 'md-sketch';
            const sum = document.createElement('summary');
            sum.textContent = 'Lean 4 Falsifiable Bridge Sketch';
            const pre = document.createElement('pre');
            pre.textContent = br.lean_sketch;
            det.append(sum, pre);
            bCard.appendChild(det);
          }
          const bActs = document.createElement('div');
          bActs.className = 'md-actions';
          const tlStr = String(br.target_layer || '');
          if ((tlStr.includes('silicon') || silMatch) && silMatch) {
            const bSoc = document.createElement('button');
            bSoc.type = 'button';
            bSoc.className = 'btn btn-verify';
            bSoc.textContent = `OPEN #SOC (${silMatch.label}) ↗`;
            bSoc.addEventListener('click', () => openSiliconView(silMatch.block, 'block'));
            bActs.appendChild(bSoc);
          } else if (tlStr.includes('silicon')) {
            const bSoc = document.createElement('button');
            bSoc.type = 'button';
            bSoc.className = 'btn';
            bSoc.textContent = 'OPEN #SOC ↗';
            bSoc.addEventListener('click', () => openSiliconView(null, 'block'));
            bActs.appendChild(bSoc);
          }
          if (tlStr.includes('os') || tlStr === 'isa') {
            const bRv = document.createElement('button');
            bRv.type = 'button';
            bRv.className = 'btn';
            bRv.textContent = 'OPEN #RISCV (LEAN OS) ↗';
            bRv.addEventListener('click', () => switchView('riscv'));
            bActs.appendChild(bRv);
          }
          if (bActs.childNodes.length) bCard.appendChild(bActs);
        }
        z3.appendChild(bCard);
      } else {
        const noRd = document.createElement('div');
        noRd.className = 'md-prose-sub';
        noRd.textContent =
          'Layer-2 deterministic compiler telemetry & Layer-2.5 empirical predicate are live above. Curated Layer-3 prior-work & bridge dossier is queued (zero fabricated prose).';
        z3.appendChild(noRd);
      }
      frag.appendChild(z3);
    }

    mdBodyEl.replaceChildren(frag);
  };

  let shardDoc = null;
  renderBody(dossiersByModPath.get(m.path) || null);
  const areaName = m.area || meta?.areas?.find((a) => a.id === m.areaId)?.name || 'root';
  const [loadedShard] = await Promise.all([
    ensureDossierShardLoaded(areaName),
    !tagsByModPath.size && !dossiersByModPath.size ? ensureTagsManifestLoaded() : Promise.resolve(null),
  ]);
  shardDoc = loadedShard;
  renderBody(dossiersByModPath.get(m.path) || null);
}

function setCursor(nextPos, ensureVisible = true) {
  if (activeCount === 0) return;
  activeCursor = Math.max(0, Math.min(activeCount - 1, nextPos));
  if (ensureVisible) {
    const top = activeCursor * rowHeight;
    const bottom = top + rowHeight;
    const vpTop = viewportEl.scrollTop;
    const vpBottom = vpTop + viewportEl.clientHeight;
    if (top < vpTop) viewportEl.scrollTop = top;
    else if (bottom > vpBottom) viewportEl.scrollTop = bottom - viewportEl.clientHeight;
  }
  renderPool(false);
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs = {}) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}

function mountHudViz(containerId, svgNode, captionText) {
  const box = el(containerId);
  if (!box) return;
  const cap = document.createElement('span');
  cap.className = 'hud-viz-cap';
  cap.textContent = captionText;
  box.replaceChildren(svgNode, cap);
}

function recordEngineLatencySample(dtUs) {
  const v = Math.max(10, Math.min(2000, Math.round(dtUs || 40)));
  searchLatencyHist.push(v);
  if (searchLatencyHist.length > 24) searchLatencyHist.shift();
  renderEngineHudViz();
}

function renderEngineHudViz() {
  const box = el('hud-viz-engine');
  if (!box) return;
  const samples = searchLatencyHist.length ? searchLatencyHist : [45];
  const W = 96;
  const H = 23;
  const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
  svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
  const maxV = Math.max(120, ...samples);
  if (samples.length === 1) {
    const bw = 6;
    const h = Math.max(3, Math.round((samples[0] / maxV) * (H - 4)));
    svg.appendChild(svgEl('rect', { x: W - bw - 2, y: H - 1 - h, width: bw, height: h, class: 'hsvg-bar-live' }));
  } else {
    const pts = [];
    const n = samples.length;
    for (let i = 0; i < n; i++) {
      const x = +(2 + ((W - 4) * i) / (n - 1)).toFixed(1);
      const y = +(H - 2 - ((H - 5) * samples[i]) / maxV).toFixed(1);
      pts.push([x, y]);
    }
    const lineD = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
    const areaD = `${lineD} L${pts[n - 1][0]} ${H - 1} L${pts[0][0]} ${H - 1} Z`;
    svg.appendChild(svgEl('path', { d: areaD, class: 'hsvg-area-live' }));
    svg.appendChild(svgEl('path', { d: lineD, class: 'hsvg-line-live' }));
    const last = pts[n - 1];
    svg.appendChild(svgEl('circle', { cx: last[0], cy: last[1], r: 2, class: 'hsvg-dot-live' }));
  }
  const bootTxt = coldBootMsLast > 0 ? `boot ${coldBootMsLast.toFixed(0)}ms` : '1-RTT boot';
  mountHudViz('hud-viz-engine', svg, `${bootTxt} · 8 wasm cores`);
}

function renderHudMicroViz(allRows) {
  if (!allRows || !allRows.length) return;
  const W = 96;
  const H = 23;
  const proj = [];
  let maxAge = 1;
  let totalRev = 0;
  let recent14 = 0;
  let permGaps = 0;
  let guarded = 0;
  let ndCnt = 0;
  let axUnsafe = 0;
  let stdOnly = 0;
  let maxDepth = 1;
  const locs = [];
  const depths = [];
  const debtHops = new Uint32Array(10); // 0=root, 1..8, 9=9+
  const hopList = [];
  const areaPure = new Map(); // areaId -> { total, pure }

  for (let i = 0; i < allRows.length; i++) {
    const r = allRows[i];
    if (!r || r.vendored) continue;
    proj.push(r);
    const age = r.age || 0;
    if (age > maxAge) maxAge = age;
    if (age <= 14) recent14++;
    totalRev += r.commits || 1;
    if (r.flags & FLAG_PERM_GAP) permGaps++;
    if (r.flags & (FLAG_AXIOM | FLAG_UNSAFE)) axUnsafe++;
    else if (r.flags & FLAG_ND) ndCnt++;
    else if (r.flags & FLAG_GUARDED) guarded++;
    else stdOnly++;
    if (r.depth > maxDepth) maxDepth = r.depth;
    locs.push(r.loc || 0);
    depths.push(r.depth || 0);
    if ((r.flags & (FLAG_SORRY | FLAG_AXIOM)) !== 0) {
      debtHops[0]++;
    } else if ((r.flags & FLAG_TRANS_TAINT) !== 0 && r.debtHop < 15) {
      debtHops[Math.min(9, r.debtHop)]++;
      hopList.push(r.debtHop);
    }
    const aStat = areaPure.get(r.areaId) || { total: 0, pure: 0 };
    aStat.total++;
    if (r.flags & FLAG_TRANS_PURE) aStat.pure++;
    areaPure.set(r.areaId, aStat);
  }
  const nProj = Math.max(1, proj.length);
  locs.sort((a, b) => a - b);
  depths.sort((a, b) => a - b);
  hopList.sort((a, b) => a - b);
  const medLoc = locs[locs.length >> 1] || 0;
  const medDepth = depths[depths.length >> 1] || 0;
  const p90Depth = depths[Math.min(depths.length - 1, Math.floor(depths.length * 0.9))] || 0;
  const medHop = hopList.length ? hopList[hopList.length >> 1] : 0;

  // 1. MODULES — 16-bin Change-Over-Time Activity Sparkline (oldest -> today)
  {
    const B = 16;
    const bins = new Float64Array(B);
    const span = Math.max(14, maxAge);
    for (const r of proj) {
      const age = Math.min(span, r.age || 0);
      const b = Math.min(B - 1, Math.floor(((span - age) / span) * (B - 1)));
      bins[b] += 1 + Math.log2(1 + (r.commits || 1)) * 0.4;
    }
    const maxB = Math.max(1, ...bins);
    const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    const pts = [];
    for (let i = 0; i < B; i++) {
      const x = +(1 + ((W - 2) * i) / (B - 1)).toFixed(1);
      const y = +(H - 2 - ((H - 4) * Math.sqrt(bins[i] / maxB))).toFixed(1);
      pts.push([x, y]);
    }
    const lineD = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
    const areaD = `${lineD} L${W - 1} ${H - 1} L1 ${H - 1} Z`;
    svg.appendChild(svgEl('path', { d: areaD, class: 'hsvg-area-live' }));
    svg.appendChild(svgEl('path', { d: lineD, class: 'hsvg-line-live' }));
    svg.appendChild(svgEl('circle', { cx: pts[B - 1][0], cy: pts[B - 1][1], r: 1.8, class: 'hsvg-dot-live' }));
    mountHudViz('hud-viz-mods', svg, `${recent14} ≤14d · ${fmtCompactNum(totalRev)} rev`);
  }

  // 2. KERNEL PURITY — Top-10 Project Areas Transitive Purity Stacked Bars
  {
    const topAreas = [...areaPure.entries()]
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 10);
    let fullPureAreas = 0;
    for (const [, st] of areaPure.entries()) {
      if (st.total > 0 && st.pure === st.total) fullPureAreas++;
    }
    const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    const slotW = W / Math.max(1, topAreas.length);
    const bw = Math.max(4, slotW - 2.4);
    for (let i = 0; i < topAreas.length; i++) {
      const st = topAreas[i][1];
      const frac = st.total > 0 ? st.pure / st.total : 0;
      const x = +(i * slotW + 1.2).toFixed(1);
      const fullH = H - 3;
      const pureH = Math.max(1, Math.round(fullH * frac));
      const taintH = Math.max(0, fullH - pureH);
      if (taintH > 0) {
        svg.appendChild(svgEl('rect', { x, y: 1, width: bw.toFixed(1), height: taintH, class: 'hsvg-bar-sorry-dim' }));
      }
      svg.appendChild(svgEl('rect', { x, y: 1 + taintH, width: bw.toFixed(1), height: pureH, class: 'hsvg-bar-pure' }));
    }
    mountHudViz('hud-viz-pure', svg, `${fullPureAreas}/${areaPure.size} areas 100%⊤`);
  }

  // 3. SORRY & BLAST — Debt-Hop Propagation Histogram (hop 0 roots -> hop 9+)
  {
    const maxH = Math.max(1, ...debtHops);
    const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    const slotW = W / debtHops.length;
    const bw = Math.max(4, slotW - 2);
    for (let i = 0; i < debtHops.length; i++) {
      const v = debtHops[i];
      if (!v) continue;
      const bh = Math.max(2, Math.round((H - 3) * Math.sqrt(v / maxH)));
      const x = +(i * slotW + 1).toFixed(1);
      svg.appendChild(svgEl('rect', {
        x,
        y: H - 1 - bh,
        width: bw.toFixed(1),
        height: bh,
        class: i === 0 ? 'hsvg-bar-sorry' : 'hsvg-bar-sorry-dim',
      }));
    }
    mountHudViz('hud-viz-sorry', svg, `${permGaps} perm · med ~${medHop}h`);
  }

  // 4. AXIOMS & TRUST — Trust Surface Spectrum (GUARD / STD / !ND / AX + Wasm count)
  {
    const wasmCnt = proofMap?.size || 0;
    const guardPct = Math.round((100 * guarded) / nProj);
    const segs = [
      [guarded, 'hsvg-bar-pure'],
      [stdOnly, 'hsvg-bar-muted'],
      [ndCnt, 'hsvg-bar-sorry'],
      [axUnsafe, 'hsvg-bar-ax'],
    ];
    const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    // Top proportional trust ribbon + 4 log-scaled comparison bars below
    let cx = 0;
    for (const [val, cls] of segs) {
      if (!val) continue;
      const sw = Math.max(2, (W * val) / nProj);
      svg.appendChild(svgEl('rect', { x: cx.toFixed(1), y: 1, width: Math.min(W - cx, sw).toFixed(1), height: 5, class: cls }));
      cx += sw;
    }
    const barSpecs = [
      [guarded, 'hsvg-bar-pure'],
      [stdOnly, 'hsvg-bar'],
      [wasmCnt, 'hsvg-bar-live'],
      [ndCnt + axUnsafe, 'hsvg-bar-ax'],
    ];
    const maxLog = Math.log2(nProj + 1);
    const slotW = W / barSpecs.length;
    for (let i = 0; i < barSpecs.length; i++) {
      const [val, cls] = barSpecs[i];
      const bh = val > 0 ? Math.max(2, Math.round(((H - 9) * Math.log2(val + 1)) / maxLog)) : 1;
      svg.appendChild(svgEl('rect', {
        x: (i * slotW + 2).toFixed(1),
        y: H - 1 - bh,
        width: (slotW - 4).toFixed(1),
        height: bh,
        class: cls,
      }));
    }
    svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    mountHudViz('hud-viz-axioms', svg, `${guardPct}% guard${wasmCnt ? ` · ${wasmCnt} wasm` : ''}`);
  }

  // 5. THEOREMS & LOC — 14-bin Log2 LOC Distribution Histogram
  {
    const B = 14;
    const bins = new Uint32Array(B);
    for (const loc of locs) {
      const lv = Math.log2(Math.max(8, loc)); // ~3 .. ~13
      const idx = Math.max(0, Math.min(B - 1, Math.floor(((lv - 3) / 10) * B)));
      bins[idx]++;
    }
    const maxB = Math.max(1, ...bins);
    const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    const slotW = W / B;
    const bw = Math.max(3, slotW - 1.6);
    for (let i = 0; i < B; i++) {
      if (!bins[i]) continue;
      const bh = Math.max(2, Math.round(((H - 3) * bins[i]) / maxB));
      svg.appendChild(svgEl('rect', {
        x: (i * slotW + 0.8).toFixed(1),
        y: H - 1 - bh,
        width: bw.toFixed(1),
        height: bh,
        class: i >= 9 ? 'hsvg-bar-live' : 'hsvg-bar',
      }));
    }
    const thmPct = meta?.stats?.total_decls ? Math.round((100 * (meta.stats.total_theorems || 0)) / meta.stats.total_decls) : 0;
    mountHudViz('hud-viz-decls', svg, `${thmPct}% thm · med ${medLoc} LOC`);
  }

  // 6. DEPTH & PILLARS — 16-bin Topological Proof Depth Pyramid (L0 -> L66)
  {
    const B = 16;
    const bins = new Uint32Array(B);
    const dSpan = Math.max(1, maxDepth);
    for (const d of depths) {
      const idx = Math.min(B - 1, Math.floor((d / dSpan) * (B - 1)));
      bins[idx]++;
    }
    const maxB = Math.max(1, ...bins);
    const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    const slotW = W / B;
    const bw = Math.max(3, slotW - 1.4);
    for (let i = 0; i < B; i++) {
      if (!bins[i]) continue;
      const bh = Math.max(2, Math.round((H - 3) * Math.sqrt(bins[i] / maxB)));
      svg.appendChild(svgEl('rect', {
        x: (i * slotW + 0.7).toFixed(1),
        y: H - 1 - bh,
        width: bw.toFixed(1),
        height: bh,
        class: 'hsvg-bar-pillar',
      }));
    }
    mountHudViz('hud-viz-pillars', svg, `med L${medDepth} · p90 L${p90Depth}`);
  }

  renderEngineHudViz();
}

function populateHeader(edgeInfo) {
  const s = meta.stats;
  el('head-sha').textContent = meta.head_sha.slice(0, 10);
  el('head-sha').title = `${meta.head_sha} — ${meta.head_msg || ''}`;
  el('toolchain').textContent = meta.toolchain.replace('leanprover/lean4:', 'lean ');
  el('mathlib-pin').textContent = `mathlib ${meta.mathlib_rev.slice(0, 7)}`;
  el('build-cmd').textContent = meta.build_cmd;
  if (edgeInfo?.colo) {
    el('edge-pill').textContent = `${edgeInfo.colo} · ${edgeInfo.httpProtocol}`;
  }

  el('stat-modules').textContent = fmtNum(s.project_modules);
  const modSub = el('stat-modules-sub');
  if (modSub) {
    modSub.replaceChildren(
      document.createTextNode(`${s.areas || meta.areas?.length || 0} areas · `),
      (() => {
        const sp = document.createElement('span');
        sp.id = 'stat-vendored';
        sp.textContent = fmtNum(s.vendored_modules);
        return sp;
      })(),
      document.createTextNode(' vendor')
    );
  }
  el('stat-pure').textContent = s.trans_pure_pct != null
    ? `${Number(s.pure_pct).toFixed(1)}% / ${Number(s.trans_pure_pct).toFixed(1)}%⊤`
    : `${s.pure_pct}%`;
  el('stat-pure').title = s.trans_pure_modules != null
    ? `Local pure: ${s.pure_project_modules}/${s.project_modules} (${s.pure_pct}%) | 100% Transitive pure: ${s.trans_pure_modules}/${s.project_modules} (${s.trans_pure_pct}%)`
    : '';
  const hbPure = el('hb-pure');
  const hbTaint = el('hb-taint');
  const tpPct = s.trans_pure_pct != null ? Math.max(0, Math.min(100, Number(s.trans_pure_pct))) : Number(s.pure_pct || 0);
  if (hbPure) hbPure.style.width = `${tpPct.toFixed(1)}%`;
  if (hbTaint) hbTaint.style.width = `${Math.max(0, 100 - tpPct).toFixed(1)}%`;
  const pureSub = el('stat-pure-sub');
  if (pureSub && s.trans_pure_modules != null) {
    pureSub.textContent = `${fmtNum(s.trans_pure_modules)}/${fmtNum(s.project_modules)} trans. pure`;
  }
  el('stat-sorry').textContent = fmtNum(s.total_sorrys);
  const sorrySub = el('stat-sorry-sub');
  if (sorrySub) {
    const bits = [];
    if (s.tainted_modules != null) bits.push(`${fmtNum(s.tainted_modules)} tainted`);
    if (s.max_blast != null) bits.push(`max ↓${fmtNum(s.max_blast)}`);
    sorrySub.textContent = bits.join(' · ') || 'open proof debt';
  }
  el('stat-axioms').textContent = fmtNum(s.total_custom_axioms);
  const axSub = el('stat-axioms-sub');
  if (axSub) {
    const bits = [];
    if (s.guarded_modules != null) bits.push(`${fmtNum(s.guarded_modules)} guarded`);
    if (s.native_decide_modules != null) bits.push(`${s.native_decide_modules} !ND`);
    axSub.textContent = bits.join(' · ') || 'trust surface';
  }
  el('stat-loc').textContent = fmtNum(s.total_loc);
  el('stat-decls').textContent = s.total_theorems != null ? `${fmtCompactNum(s.total_theorems)}t / ${fmtCompactNum(s.total_decls)}` : fmtNum(s.total_decls);
  el('stat-decls').title = s.total_theorems != null ? `${fmtNum(s.total_theorems)} theorems+lemmas / ${fmtNum(s.total_decls)} total declarations` : '';
  const pilEl = el('stat-pillars');
  if (pilEl) {
    pilEl.textContent = s.pillar_modules != null ? `${fmtNum(s.pillar_modules)} PP · L${s.max_depth ?? '—'}` : `L${s.max_depth ?? '—'}`;
  }
  const pilSub = el('stat-pillars-sub');
  if (pilSub) {
    pilSub.textContent = s.scope_headlines != null && s.scope_headlines > 0
      ? `${fmtNum(s.scope_headlines)} scoped · ${s.areas || 20} areas`
      : s.scoped_modules != null
        ? `${fmtNum(s.scoped_modules)} scoped · ${s.areas || 20} areas`
        : 'PP-XXXX pillars';
  }

  // Hydrate live Trust Surface & Escape-Hatch Ratchet card inside #stack-pop
  const ts = meta.trust_surface;
  if (ts) {
    const pp = ts.physproof || {};
    const sy = ts.system || {};
    const totalForb = (pp.forbidden_total || 0) + (sy.forbidden_total || 0);
    const pill = el('st-ratchet-pill');
    if (pill) {
      pill.textContent = totalForb === 0 ? '0 FORBIDDEN HOOKS' : `${totalForb} FORBIDDEN HOOKS`;
      pill.className = `pill ${totalForb === 0 ? 'c-pure' : 'c-sorry'}`;
    }
    const ppLine = el('st-pp-line');
    if (ppLine) {
      const uph = pp.unused_physics_hyp != null ? ` · ${pp.unused_physics_hyp} unusedPhysHyp` : '';
      ppLine.textContent =
        `${pp.implemented_by ?? 0} impl_by · ${pp.csimp ?? 0} csimp · ${pp.extern ?? 0} @[extern] · ` +
        `${pp.unsafe ?? 0} unsafe · ${pp.skip_kernel_tc ?? 0} skipKernelTC · ${pp.trusted_arith ?? 0} trustedArith · ` +
        `${pp.native_decide_hits ?? 24}/${pp.native_decide_ceiling ?? 24} pinned !ND${uph}`;
    }
    const ppLink = el('st-pp-link');
    if (ppLink && pp.trust_url) ppLink.href = pp.trust_url;
    const sysLine = el('st-sys-line');
    if (sysLine) {
      const fTag = sy.scanned && sy.lean_files ? ` (${sy.lean_files} files)` : '';
      sysLine.textContent =
        `${sy.implemented_by ?? 0} impl_by · ${sy.csimp ?? 0} csimp · ${sy.extern ?? 0} @[extern] · ` +
        `${sy.unsafe ?? 0} unsafe · ${sy.skip_kernel_tc ?? 0} skipKernelTC · ${sy.trusted_arith ?? 0} trustedArith · ` +
        `${sy.native_decide_hits ?? 0} !ND · Zero-Mathlib Core${fTag}`;
    }
    const sysLink = el('st-sys-link');
    if (sysLink && sy.trust_url) sysLink.href = sy.trust_url;
  }
  const engSub = el('stat-engine-sub');
  if (engSub && meta?.bin_bytes) {
    engSub.textContent = `PPL3 SIMD128 · ${(meta.bin_bytes / 1024).toFixed(0)} KB`;
  }
  if (hudCompactTxtEl) {
    const pureBrief = s.trans_pure_pct != null ? `${Number(s.pure_pct).toFixed(1)}% / ${Number(s.trans_pure_pct).toFixed(1)}%⊤ pure` : `${s.pure_pct}% pure`;
    const declBrief = s.total_theorems != null ? `${fmtCompactNum(s.total_theorems)}t / ${fmtCompactNum(s.total_loc)} LOC` : `${fmtCompactNum(s.total_loc)} LOC`;
    const ppBrief = s.pillar_modules != null ? ` · ${s.pillar_modules} PP · L${s.max_depth ?? ''}` : '';
    hudCompactTxtEl.textContent = `${fmtNum(s.project_modules)} mod (+${s.vendored_modules}v) · ${pureBrief} · ${s.total_sorrys} sorry (↓${s.max_blast ?? 0}) · ${s.total_custom_axioms} ax · ${declBrief}${ppBrief}`;
  }
  if (qInput && s.total_modules) {
    qInput.placeholder = `Filter ${fmtNum(s.total_modules)} modules… (PP-0001, is:nd, scope:clauses, depth:>20)`;
  }

  const optFrag = document.createDocumentFragment();
  const wFrag = document.createDocumentFragment();

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = 'warea active';
  allBtn.dataset.area = '-1';
  allBtn.textContent = `All (${s.total_modules})`;
  wFrag.appendChild(allBtn);

  for (const a of meta.areas) {
    const opt = document.createElement('option');
    opt.value = String(a.id);
    opt.textContent = `${a.name} (${a.count})`;
    optFrag.appendChild(opt);

    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'warea';
    b.dataset.area = String(a.id);
    b.textContent = `${a.name} ${a.count}`;
    wFrag.appendChild(b);
  }
  areaSelect.appendChild(optFrag);
  watchAreasEl.appendChild(wFrag);
}

// ============================================================================
// CHANNEL 1: TRIPLE PARALLEL LIVE FEEDS (Signal-first + Inline Expandable Noise Folds)
//   - PhysProof Lean Source: wss://physproof.thisness.us/?ch=live&room=main
//   - Lean OS // RV64GC:     wss://physproof.thisness.us/?ch=live&room=lean-os
//   - PhysProof-SoC // RTL:  wss://physproof.thisness.us/?ch=live&room=soc
// ============================================================================
let liveMode = 'parallel'; // 'parallel' | 'main' | 'lean-os' | 'soc'
let liveViewMode = 'signal'; // 'signal' | 'clean' | 'diag' | 'raw'
const liveCatFilters = new Set(); // 'think' | 'tool' | 'built' | 'err'

const SUB_STATUS = 0;
const SUB_THINK = 1;
const SUB_TOOL = 2;
const SUB_LEAN = 3;
const SUB_BUILT = 4;
const SUB_ERROR = 5;
const SUB_SORRY = 6;
const SUB_AXIOM = 7;
const SUB_WARN = 8;
const SUB_NOTE = 9;
const SUB_HINT = 10;
const SUB_STEP = 11;

const SIGNAL_SUB_MASK =
  (1 << SUB_STATUS) |
  (1 << SUB_THINK) |
  (1 << SUB_TOOL) |
  (1 << SUB_LEAN) |
  (1 << SUB_BUILT) |
  (1 << SUB_ERROR) |
  (1 << SUB_SORRY) |
  (1 << SUB_AXIOM);
const NOISE_SUB_MASK = (1 << SUB_WARN) | (1 << SUB_NOTE) | (1 << SUB_HINT) | (1 << SUB_STEP);
const DIAG_SUB_MASK = (1 << SUB_ERROR) | (1 << SUB_SORRY) | (1 << SUB_WARN);

const SUB_META = [
  { tag: 'STATUS', cls: 'ev-status' },
  { tag: 'THINK', cls: 'ev-thinking' },
  { tag: 'TOOL', cls: 'ev-tool' },
  { tag: 'LEAN', cls: 'ev-lean' },
  { tag: 'BUILT', cls: 'ev-built' },
  { tag: 'ERROR', cls: 'ev-error' },
  { tag: 'SORRY', cls: 'ev-sorry' },
  { tag: 'AXIOM', cls: 'ev-axiom' },
  { tag: 'WARN', cls: 'ev-warn' },
  { tag: 'NOTE', cls: 'ev-note' },
  { tag: 'HINT', cls: 'ev-hint' },
  { tag: 'STEP', cls: 'ev-step' },
];

function classifyEventFallback(ev) {
  if (!ev) return SUB_STATUS;
  if (ev.kind === 'status') return SUB_STATUS;
  if (ev.kind === 'thinking') return SUB_THINK;
  if (ev.kind === 'tool') return SUB_TOOL;
  const raw = String(ev.text || '');
  const low = raw.trimStart().toLowerCase();
  if (!low) return SUB_HINT;
  if (
    low.startsWith('error:') ||
    low.startsWith('✖') ||
    low.includes(': error:') ||
    low.includes('build failed') ||
    low.includes('lake failed') ||
    low.includes('fatal error')
  ) {
    return SUB_ERROR;
  }
  if (low.includes("declaration uses 'sorry'") || low.includes('declaration uses `sorry`')) {
    return SUB_SORRY;
  }
  if (
    low.includes('depends on axioms:') ||
    low.includes('does not depend on any axioms') ||
    low.includes('uncached pass') ||
    low.includes('uncached audit') ||
    low.includes('sky130a ') ||
    low.includes('gdsii pass')
  ) {
    return SUB_AXIOM;
  }
  if (
    low.includes('] built ') ||
    low.startsWith('built ') ||
    low.includes('build completed successfully') ||
    low.includes('manifest_updated') ||
    low.includes(' pass:')
  ) {
    return SUB_BUILT;
  }
  if (
    low.includes('] ran ') ||
    low.includes('] replayed ') ||
    low.includes('] building ') ||
    low.startsWith('ran ') ||
    low.startsWith('replayed ') ||
    low.startsWith('building ') ||
    low.includes('attempting to download') ||
    low.includes('decompressed ')
  ) {
    return SUB_STEP;
  }
  if (low.startsWith('note:') || low.includes('this linter can be disabled')) {
    return SUB_NOTE;
  }
  if (
    low.startsWith('hint:') ||
    low.includes('try this:') ||
    low.startsWith('[apply]') ||
    low.includes('[apply] simp') ||
    (low.startsWith('info:') && (low.includes('try this') || low.includes(': `'))) ||
    low.startsWith("if you'd rather continue using") ||
    low.startsWith('```') ||
    low.startsWith('open lean.parser') ||
    low.startsWith('macro "') ||
    low.startsWith('`(tactic|')
  ) {
    return SUB_HINT;
  }
  if (
    low.startsWith('warning:') ||
    low.includes('has been deprecated') ||
    low.includes('designed for use with the module system')
  ) {
    return SUB_WARN;
  }
  return SUB_LEAN;
}

function parseLiveSearchQuery(raw) {
  let includeMask = 0;
  let excludeMask = 0;
  let hasExplicitFilter = false;
  const freeTerms = [];
  const subOpMap = {
    status: 1 << SUB_STATUS,
    think: 1 << SUB_THINK,
    thinking: 1 << SUB_THINK,
    tool: 1 << SUB_TOOL,
    lean: 1 << SUB_LEAN,
    built: 1 << SUB_BUILT,
    build: 1 << SUB_BUILT,
    error: 1 << SUB_ERROR,
    err: 1 << SUB_ERROR,
    sorry: 1 << SUB_SORRY,
    axiom: 1 << SUB_AXIOM,
    axioms: 1 << SUB_AXIOM,
    warn: 1 << SUB_WARN,
    warning: 1 << SUB_WARN,
    note: 1 << SUB_NOTE,
    hint: 1 << SUB_HINT,
    step: 1 << SUB_STEP,
    signal: SIGNAL_SUB_MASK,
    noise: NOISE_SUB_MASK,
  };
  for (const tok of String(raw || '').trim().split(/\s+/).filter(Boolean)) {
    const low = tok.toLowerCase();
    if (low.startsWith('is:') && subOpMap[low.slice(3)]) {
      includeMask |= subOpMap[low.slice(3)];
      hasExplicitFilter = true;
    } else if (low.startsWith('-is:') && subOpMap[low.slice(4)]) {
      excludeMask |= subOpMap[low.slice(4)];
      hasExplicitFilter = true;
    } else {
      freeTerms.push(tok);
    }
  }
  return { freeQuery: freeTerms.join(' '), includeMask, excludeMask, hasExplicitFilter };
}

function liveCatMask() {
  if (!liveCatFilters.size) return 0;
  let mask = 0;
  if (liveCatFilters.has('think')) mask |= 1 << SUB_THINK;
  if (liveCatFilters.has('tool')) mask |= 1 << SUB_TOOL;
  if (liveCatFilters.has('built')) mask |= (1 << SUB_BUILT) | (1 << SUB_AXIOM);
  if (liveCatFilters.has('err')) mask |= (1 << SUB_ERROR) | (1 << SUB_SORRY);
  return mask;
}

function renderTraceEventNode(ev, room, sub = null, { inFold = false, rawMode = false } = {}) {
  const effSub = sub != null ? sub : classifyEventFallback(ev);
  const sm = SUB_META[effSub] || SUB_META[SUB_STATUS];
  const wrap = document.createElement('div');
  wrap.className = `ev ${sm.cls}${inFold ? ' ev-in-fold' : ''}`;

  const hdr = document.createElement('div');
  hdr.className = 'ev-meta';

  const tag = document.createElement('span');
  tag.className = 'ev-tag';
  tag.textContent = sm.tag;

  const ts = document.createElement('span');
  ts.textContent = fmtClock(ev.ts || Date.now());
  if (ev.seq) ts.title = `Event #${ev.seq} · ${fmtFullLocalUtc(ev.ts || Date.now())}`;
  else ts.title = fmtFullLocalUtc(ev.ts || Date.now());

  hdr.append(tag, ts);

  let bodyTxt = ev.text || '';
  if (!rawMode && effSub === SUB_BUILT && bodyTxt.startsWith('⚠ ')) {
    bodyTxt = bodyTxt.slice(2);
    const sw = document.createElement('span');
    sw.className = 'ev-subwarn';
    sw.textContent = '⚠ warn';
    sw.title = 'Built with compiler warnings (click folded notices below to inspect)';
    hdr.append(sw);
  }

  if (ev.model) {
    const mdl = document.createElement('span');
    mdl.textContent = ev.model;
    hdr.append(mdl);
  }
  if (ev.module) {
    const mod = document.createElement('span');
    mod.className = 'ev-mod';
    mod.textContent = ev.module;
    if (room === 'soc' || ev.module.startsWith('PhysProofSoC.') || ev.module.startsWith('PhysProofSystem.') || ev.module.startsWith('rtl/') || ev.module.startsWith('crates/soc-wasm')) {
      mod.title = 'Open PhysProof-SoC Silicon Observatory (#soc)';
      mod.addEventListener('click', () => {
        switchView('soc');
      });
    } else if (room === 'lean-os' || ev.module.startsWith('PhysProofOS.') || ev.module.startsWith('PhysProofISA.') || ev.module.startsWith('LeanOS.') || ev.module.startsWith('firmware/')) {
      mod.title = 'Open Lean OS Firmware & Stage-3 Microkernel (#os)';
      mod.addEventListener('click', () => {
        switchView('riscv');
      });
    } else {
      mod.title = 'Jump to module (flies camera in Graph, filters in Index)';
      mod.addEventListener('click', () => {
        if (currentMode === 'graph' && graphController) {
          if (isCompactViewport() && !livePaneEl.hidden) toggleLive(false);
          graphController.flyToModule(ev.module, { select: true, targetZoom: 2.5 });
          return;
        }
        switchView('index');
        qInput.value = ev.module;
        runSearch(true);
      });
    }
    hdr.append(mod);
  }

  const body = document.createElement('div');
  body.className = 'ev-body';
  body.textContent = bodyTxt;

  wrap.append(hdr, body);
  return wrap;
}

function renderFoldRowNode(item, onToggle) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ev-fold${item.expanded ? ' is-open' : ''}`;
  btn.setAttribute('aria-expanded', item.expanded ? 'true' : 'false');

  const caret = document.createElement('span');
  caret.className = 'ev-fold-caret';
  caret.textContent = item.expanded ? '▾' : '▸';

  const cnt = document.createElement('span');
  cnt.className = 'ev-fold-cnt';
  cnt.textContent = `${fmtNum(item.count)} folded`;

  const shortParts = [];
  const fullParts = [];
  if (item.counts.warn) { shortParts.push(`${item.counts.warn}w`); fullParts.push(`${item.counts.warn} warn`); }
  if (item.counts.note) { shortParts.push(`${item.counts.note}n`); fullParts.push(`${item.counts.note} note`); }
  if (item.counts.hint) { shortParts.push(`${item.counts.hint}h`); fullParts.push(`${item.counts.hint} hint`); }
  if (item.counts.step) { shortParts.push(`${item.counts.step}s`); fullParts.push(`${item.counts.step} step`); }
  const detail = document.createElement('span');
  detail.className = 'ev-fold-parts';
  detail.textContent = shortParts.join(' ');

  btn.append(caret, cnt, detail);
  if (item.mod) {
    const modEl = document.createElement('span');
    modEl.className = 'ev-fold-mod';
    const segs = item.mod.split('.');
    const leaf = segs.length > 2 ? segs.slice(-2).join('.') : item.mod.replace(/^PhysProof\./, '');
    modEl.textContent = item.multiMod ? `${leaf}…` : leaf;
    modEl.title = item.mod;
    btn.append(modEl);
  }
  if (item.latestTs) {
    const tsEl = document.createElement('span');
    tsEl.className = 'ev-fold-ts';
    tsEl.textContent = fmtClock(item.latestTs);
    tsEl.title = fmtFullLocalUtc(item.latestTs);
    btn.append(tsEl);
  }
  btn.title = item.expanded
    ? `Collapse ${item.count} compiler chatter lines (${fullParts.join(' · ')})`
    : `Expand ${item.count} folded lines (${fullParts.join(' · ')}) inline`;
  btn.addEventListener('click', () => onToggle(item.key));
  return btn;
}

function renderCompactRigStrip(build, els, defaultBadge) {
  if (!build || !els?.strip) return;
  const h = build.host || {};
  const sm = build.summary || {};
  const samples = Array.isArray(build.samples) ? build.samples : [];
  const last = samples.length ? samples[samples.length - 1] : null;
  const effStatus = effectiveRunStatus(build);
  const isRunning = effStatus === 'running';

  els.strip.hidden = false;
  els.badge.textContent = isRunning ? `${defaultBadge} LIVE` : effStatus.toUpperCase();
  els.badge.className = isRunning ? 'badge badge-live' : 'badge';
  const hostBits = [
    h.runtime_tier || h.machine_type || (defaultBadge === 'COLAB' ? 'Google Colab' : 'Lean OS'),
    h.cpu_cores ? `${h.cpu_cores}c` : '',
    h.ram_total_gb ? `${h.ram_total_gb}GB` : '',
    h.gcp_zone || h.gcp_region || '',
    h.asn ? `${h.asn}` : '',
  ].filter(Boolean);
  els.host.textContent = hostBits.join(' · ') || build.target || defaultBadge;
  const cuRate = sm.cu_per_hr || h.cu_per_hr || 0;
  const cuUsed =
    sm.cu_consumed != null
      ? `${Number(sm.cu_consumed).toFixed(4)} CU`
      : cuRate
      ? `${cuRate} CU/hr`
      : '';
  const elap = sm.elapsed_s ? `${Number(sm.elapsed_s).toFixed(1)}s` : '';
  els.cu.textContent = [elap, cuUsed].filter(Boolean).join(' · ');

  if (last) {
    const diskIo = (last.disk_r_mbs || 0) + (last.disk_w_mbs || 0);
    const netIo = (last.net_rx_mbs || 0) + (last.net_tx_mbs || 0);
    els.metrics.textContent =
      `CPU ${last.cpu_pct.toFixed(0)}% · RAM ${last.ram_used_gb.toFixed(1)}/${last.ram_total_gb.toFixed(0)}GB · IO ${diskIo.toFixed(1)}MB/s · NET ${netIo.toFixed(1)}MB/s`;
  } else {
    els.metrics.textContent = sm.cache_status || build.target || 'awaiting samples…';
  }
  if (samples.length >= 2 && els.spark) {
    const ramPct = samples.map((x) => (x.ram_total_gb > 0 ? (100 * x.ram_used_gb) / x.ram_total_gb : 0));
    drawSparkline(
      els.spark,
      [
        { vals: samples.map((x) => x.cpu_pct), color: '#38bdf8' },
        { vals: ramPct, color: '#34d399' },
      ],
      100,
      isRunning
    );
  }
}

// Lazy bare-metal #![no_std] SIMD128 `log.wasm` loader (0 bytes on cold boot; loaded on first LIVE/TELEMETRY open)
let logWasmModPromise = null;
let sharedSparkWasm = null;
function loadLogWasmFactory() {
  if (!logWasmModPromise) {
    logWasmModPromise = import(assetUrl('/log_wasm.js'));
  }
  return logWasmModPromise;
}
async function ensureSparkWasm() {
  if (sharedSparkWasm) return sharedSparkWasm;
  try {
    const mod = await loadLogWasmFactory();
    sharedSparkWasm = await mod.createWasmLogStore();
  } catch (_) {}
  return sharedSparkWasm;
}

const FRESH_GLOW_MS = 2600;
const mainTraceFreshAt = new Map();

function applyFreshGlow(node, freshMap, key, cls = 'ev-fresh') {
  if (node._freshOnEnd) {
    node.removeEventListener('animationend', node._freshOnEnd);
    node._freshOnEnd = null;
  }
  if (!freshMap || key == null) return false;
  const bornAt = freshMap.get(key);
  if (bornAt === undefined) return false;
  const age = performance.now() - bornAt;
  if (age < FRESH_GLOW_MS) {
    node.classList.add(cls);
    node.style.setProperty('--fresh-delay', `-${Math.max(0, Math.round(age))}ms`);
    const onEnd = (e) => {
      if (e.animationName === 'live-glow-dissolve' || e.animationName === 'live-row-dissolve') {
        node.classList.remove(cls);
        node.style.removeProperty('--fresh-delay');
        freshMap.delete(key);
        node.removeEventListener('animationend', onEnd);
        if (node._freshOnEnd === onEnd) node._freshOnEnd = null;
      }
    };
    node._freshOnEnd = onEnd;
    node.addEventListener('animationend', onEnd);
    return true;
  }
  freshMap.delete(key);
  return false;
}

function stampFreshBatch(freshMap, evList, keyFn, isInitial = false) {
  if (!evList || !evList.length) return;
  const now = performance.now();
  const sorted = [...evList].sort((a, b) => (Number(a.seq) || 0) - (Number(b.seq) || 0));
  if (isInitial) {
    const wallNow = Date.now();
    const recent = sorted.filter((e) => e.ts && wallNow - e.ts < 15000).slice(-3);
    if (recent.length) {
      for (let i = 0; i < recent.length; i++) {
        const k = keyFn(recent[i]);
        if (k != null) freshMap.set(k, now - (recent.length - 1 - i) * 160);
      }
    } else {
      const head = sorted[sorted.length - 1];
      const k = keyFn(head);
      if (k != null) freshMap.set(k, now - 700);
    }
    return;
  }
  const n = sorted.length;
  for (let i = 0; i < n; i++) {
    const k = keyFn(sorted[i]);
    if (k == null) continue;
    const stagger = Math.min(480, (n - 1 - i) * 130);
    freshMap.set(k, now - stagger);
  }
}

const LIVE_KIND_NUM = { status: 0, thinking: 1, tool: 2, lean: 3 };

function createLiveRoomChannel(room, opts) {
  const ch = {
    room,
    ws: null,
    seq: 0,
    earliestSeq: 0,
    totalServerEvents: 0,
    firstServerSeq: 0,
    reconnectTimer: null,
    reconnectAttempt: 0,
    pendingEvents: [],
    frameScheduled: false,
    renderScheduled: false,
    flushTimer: null,
    dirtyFlush: false,
    dirtyHeader: false,
    indexDirty: false,
    eventsInSec: 0,
    rateTs: performance.now(),
    pinnedTop: true,
    unseenLive: 0,
    freshAt: new Map(),
    didInitialGlow: false,
    wantConnected: false,
    session: null,
    lastRate: 0,
    lastManifestSeq: 0,
    store: null,
    storeReady: false,
    hydrating: false,
    hydratedAll: false,
    hydrateAbort: null,
    hydratePromise: null,
    targetPages: 0,
    fallbackEvents: [],
    fallbackSeqSet: new Set(),
    matchedIndices: [],
    displayItems: [],
    expandedFolds: new Set(),
    signalCount: 0,
    foldedCount: 0,
    heights: [],
    offsets: [0],
    totalHeight: 0,
    query: '',
    renderVer: 0,
    lastWinFirst: -1,
    lastWinLast: -1,
    lastWinVer: -1,
  };

  // Virtualized DOM container (newest at top, pushing older entries downward; mounts visible window at 240Hz)
  const vSpacer = document.createElement('div');
  vSpacer.className = 'vlog-spacer';
  const vWin = document.createElement('div');
  vWin.className = 'vlog-window';
  vSpacer.appendChild(vWin);
  opts.feedEl.replaceChildren(vSpacer);

  const heightBySeq = new Map();
  const FOLD_ROW_H = 26;

  function estimateItemHeight(item) {
    if (item.type === 'fold') return FOLD_ROW_H;
    const ev = item.ev;
    const cached = ev?.seq > 0 ? heightBySeq.get(ev.seq) : null;
    if (cached) return cached;
    const text = ev?.text || '';
    const w = Math.max(240, (opts.feedEl.clientWidth || 380) - 34);
    const cpl = Math.max(28, Math.floor(w / 7.2));
    // Zero-allocation newline scan (avoids creating millions of split('\n') arrays across 94k+ events)
    let lines = 0;
    let lineLen = 0;
    for (let i = 0; i < text.length; i++) {
      if (text.charCodeAt(i) === 10) {
        lines += Math.max(1, Math.ceil(lineLen / cpl));
        lineLen = 0;
      } else {
        lineLen++;
      }
    }
    lines += Math.max(1, Math.ceil(lineLen / cpl));
    return Math.min(2400, 36 + lines * 18);
  }

  function updateHistoryFooter() {
    if (!opts.historyEl) return;
    const loaded = ch.store ? ch.store.count() : ch.fallbackEvents.length;
    const matched = ch.matchedIndices.length;
    const serverTotal = Math.max(loaded, ch.totalServerEvents || 0);
    const minS = ch.earliestSeq || (ch.store ? ch.store.minSeq() : 0);
    const maxS = ch.seq || (ch.store ? ch.store.maxSeq() : 0);
    const rangeTxt = minS && maxS ? `#${maxS}→#${minS}` : `#${maxS}`;
    if (ch.query || liveCatFilters.size || liveViewMode === 'clean' || liveViewMode === 'diag') {
      opts.historyEl.textContent = `${fmtNum(matched)}/${fmtNum(loaded)} shown · ${liveViewMode.toUpperCase()} (${rangeTxt})`;
    } else if (ch.hydrating && loaded < serverTotal) {
      opts.historyEl.textContent = `SYNCING ${fmtNum(loaded)}/${fmtNum(serverTotal)} (${rangeTxt})…`;
    } else if (!ch.hydratedAll && loaded < serverTotal) {
      opts.historyEl.textContent = `${fmtNum(loaded)}/${fmtNum(serverTotal)} loaded (${rangeTxt}) · scroll or search for #1`;
    } else if (liveViewMode === 'signal' && ch.foldedCount > 0) {
      opts.historyEl.textContent = `ALL ${fmtNum(loaded)} (${fmtNum(ch.signalCount)} signal · ${fmtNum(ch.foldedCount)} folded)`;
    } else {
      opts.historyEl.textContent = `ALL ${fmtNum(loaded)} (${rangeTxt}) · log.wasm`;
    }
  }

  function toggleFoldKey(key) {
    if (ch.expandedFolds.has(key)) ch.expandedFolds.delete(key);
    else ch.expandedFolds.add(key);
    rebuildIndexAndOffsets('toggle', 0);
  }

  function encodeSearchText(ev, seq) {
    return `${ev.text || ''}\x1f${ev.module || ''} ${ev.model || ''} ${ev.kind || ''} #${seq}`;
  }

  function rebuildIndexAndOffsets(reason = 'sync', prevMaxSeq = 0) {
    const prevTop = opts.feedEl.scrollTop;
    const wasPinned = ch.pinnedTop;
    const parsed = parseLiveSearchQuery(ch.query);
    const catMask = liveCatMask();
    const hasFilterOverride = Boolean(parsed.freeQuery) || parsed.hasExplicitFilter || catMask !== 0;

    let incMask = parsed.includeMask;
    let excMask = parsed.excludeMask;
    if (catMask) {
      incMask = incMask ? incMask & catMask : catMask;
    }
    if (!hasFilterOverride) {
      if (liveViewMode === 'clean') {
        excMask |= NOISE_SUB_MASK;
      } else if (liveViewMode === 'diag') {
        incMask = incMask ? incMask & DIAG_SUB_MASK : DIAG_SUB_MASK;
      }
    }

    const useFolding = liveViewMode === 'signal' && !hasFilterOverride;
    let subtypesArr = null;

    if (ch.store) {
      const { hits, view } = ch.store.filterV2(parsed.freeQuery, incMask, excMask, true);
      ch.matchedIndices = new Uint32Array(view.buffer.slice(view.byteOffset, view.byteOffset + hits * 4));
      subtypesArr = ch.store.subtypesView();
    } else {
      const q = parsed.freeQuery.trim().toLowerCase();
      ch.fallbackEvents.sort((a, b) => (b.seq || 0) - (a.seq || 0));
      const out = [];
      for (let i = 0; i < ch.fallbackEvents.length; i++) {
        const e = ch.fallbackEvents[i];
        const sub = classifyEventFallback(e);
        const bit = 1 << sub;
        if (incMask && (incMask & bit) === 0) continue;
        if (excMask && (excMask & bit) !== 0) continue;
        if (!q || `${e.module || ''} ${e.model || ''} ${e.text || ''}`.toLowerCase().includes(q)) {
          out.push(i);
        }
      }
      ch.matchedIndices = out;
    }

    const mLen = ch.matchedIndices.length;
    const items = [];
    let signalCount = 0;
    let foldedCount = 0;

    if (useFolding) {
      let run = [];
      let runWarn = 0;
      let runNote = 0;
      let runHint = 0;
      let runStep = 0;
      let runMod = '';
      let runMultiMod = false;
      let runLatestTs = 0;
      let runMinSeq = Infinity;

      const flushRun = () => {
        if (!run.length) return;
        const key = Number.isFinite(runMinSeq) && runMinSeq > 0 ? runMinSeq : `f-${items.length}`;
        const expanded = ch.expandedFolds.has(key);
        foldedCount += run.length;
        items.push({
          type: 'fold',
          key,
          count: run.length,
          counts: { warn: runWarn, note: runNote, hint: runHint, step: runStep },
          mod: runMod,
          multiMod: runMultiMod,
          latestTs: runLatestTs,
          maxSeq: Number(run[0]?.ev?.seq) || 0,
          expanded,
        });
        if (expanded) {
          for (let k = 0; k < run.length; k++) {
            items.push({ type: 'ev', ev: run[k].ev, sub: run[k].sub, inFold: true });
          }
        }
        run = [];
        runWarn = 0;
        runNote = 0;
        runHint = 0;
        runStep = 0;
        runMod = '';
        runMultiMod = false;
        runLatestTs = 0;
        runMinSeq = Infinity;
      };

      for (let i = 0; i < mLen; i++) {
        const idx = ch.matchedIndices[i];
        const ev = ch.store ? ch.store.get(idx) : ch.fallbackEvents[idx];
        if (!ev) continue;
        const sub = subtypesArr ? subtypesArr[idx] : classifyEventFallback(ev);
        if (sub >= SUB_WARN) {
          run.push({ ev, sub });
          if (sub === SUB_WARN) runWarn++;
          else if (sub === SUB_NOTE) runNote++;
          else if (sub === SUB_HINT) runHint++;
          else runStep++;
          if (ev.module) {
            if (!runMod) runMod = ev.module;
            else if (runMod !== ev.module) runMultiMod = true;
          }
          if (!runLatestTs && ev.ts) runLatestTs = ev.ts;
          const sNum = Number(ev.seq) || 0;
          if (sNum > 0 && sNum < runMinSeq) runMinSeq = sNum;
        } else {
          flushRun();
          signalCount++;
          items.push({ type: 'ev', ev, sub, inFold: false });
        }
      }
      flushRun();
    } else {
      for (let i = 0; i < mLen; i++) {
        const idx = ch.matchedIndices[i];
        const ev = ch.store ? ch.store.get(idx) : ch.fallbackEvents[idx];
        if (!ev) continue;
        const sub = subtypesArr ? subtypesArr[idx] : classifyEventFallback(ev);
        if (sub < SUB_WARN) signalCount++;
        items.push({ type: 'ev', ev, sub, inFold: false });
      }
    }

    ch.displayItems = items;
    ch.signalCount = signalCount;
    ch.foldedCount = foldedCount;
    ch.renderVer++;

    const n = items.length;
    ch.heights = new Float32Array(n);
    ch.offsets = new Float32Array(n + 1);
    let y = 0;
    let addedAboveH = 0;
    for (let i = 0; i < n; i++) {
      const it = items[i];
      const h = estimateItemHeight(it);
      ch.heights[i] = h;
      ch.offsets[i] = y;
      if (reason === 'live' && prevMaxSeq > 0) {
        const seqVal = it.type === 'fold' ? it.maxSeq : Number(it.ev?.seq) || 0;
        if (seqVal > prevMaxSeq) addedAboveH += h;
      }
      y += h;
    }
    ch.offsets[n] = y;
    ch.totalHeight = y;
    vSpacer.style.height = `${Math.max(y, opts.feedEl.clientHeight || 120)}px`;

    if (reason === 'search') {
      opts.feedEl.scrollTop = 0;
      ch.pinnedTop = true;
    } else if (reason === 'toggle') {
      opts.feedEl.scrollTop = Math.min(prevTop, Math.max(0, y - (opts.feedEl.clientHeight || 120)));
    } else if (wasPinned && !ch.query) {
      opts.feedEl.scrollTop = 0;
    } else if (reason === 'live' && !ch.query && prevTop > 0 && addedAboveH > 0) {
      // Keep scrolled reader anchored when live arrivals push in at top
      opts.feedEl.scrollTop = prevTop + addedAboveH;
    }

    updateHistoryFooter();
    if (!livePaneEl.hidden) renderVisibleWindow(true);
  }

  function findFirstVisible(scrollTop) {
    const n = ch.displayItems.length;
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (ch.offsets[mid + 1] <= scrollTop) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  function renderVisibleWindow(force = false) {
    ch.renderScheduled = false;
    if (livePaneEl.hidden) return;
    const n = ch.displayItems.length;
    if (n === 0) {
      vWin.style.transform = 'translate3d(0,0,0)';
      vWin.replaceChildren();
      ch.lastWinFirst = -1;
      ch.lastWinLast = -1;
      ch.lastWinVer = ch.renderVer;
      return;
    }
    const vpH = opts.feedEl.clientHeight || 500;
    const sTop = opts.feedEl.scrollTop;
    const first = Math.max(0, findFirstVisible(sTop) - 6);
    let last = first;
    const endY = sTop + vpH;
    while (last < n && ch.offsets[last] < endY) last++;
    last = Math.min(n, last + 8);

    // Skip DOM rebuild & layout read when scrolled within already-mounted buffer window
    if (!force && ch.lastWinVer === ch.renderVer && ch.lastWinFirst === first && ch.lastWinLast === last) {
      return;
    }
    ch.lastWinFirst = first;
    ch.lastWinLast = last;
    ch.lastWinVer = ch.renderVer;

    const frag = document.createDocumentFragment();
    const renderedPairs = [];
    const isRaw = liveViewMode === 'raw';
    for (let i = first; i < last; i++) {
      const item = ch.displayItems[i];
      if (!item) continue;
      let node;
      if (item.type === 'fold') {
        node = renderFoldRowNode(item, toggleFoldKey);
      } else {
        node = renderTraceEventNode(item.ev, room, item.sub, { inFold: item.inFold, rawMode: isRaw });
        if (i === 0 && !ch.query) node.classList.add('ev-head');
        if (item.sub < SUB_WARN) {
          const glowKey = item.ev.seq > 0 ? item.ev.seq : 'init';
          applyFreshGlow(node, ch.freshAt, glowKey, 'ev-fresh');
        }
      }
      frag.appendChild(node);
      renderedPairs.push([i, item, node]);
    }
    vWin.style.transform = `translate3d(0,${ch.offsets[first]}px,0)`;
    vWin.replaceChildren(frag);

    // Refine cached heights from actual measured DOM heights (zero visual drift)
    let deltaTotal = 0;
    let deltaAbove = 0;
    for (const [idx, item, node] of renderedPairs) {
      const mh = node.offsetHeight;
      if (mh > 12 && Math.abs(mh - ch.heights[idx]) > 2) {
        if (item.type === 'ev' && item.ev?.seq > 0) heightBySeq.set(item.ev.seq, mh);
        const diff = mh - ch.heights[idx];
        if (ch.offsets[idx] < sTop) deltaAbove += diff;
        deltaTotal += diff;
        ch.heights[idx] = mh;
      }
    }
    if (deltaTotal !== 0) {
      let y = ch.offsets[first];
      for (let i = first; i < n; i++) {
        ch.offsets[i] = y;
        y += ch.heights[i];
      }
      ch.offsets[n] = y;
      ch.totalHeight = y;
      vSpacer.style.height = `${Math.max(y, vpH)}px`;
      if (ch.pinnedTop && !ch.query) {
        opts.feedEl.scrollTop = 0;
      } else if (deltaAbove !== 0 && sTop > 0) {
        opts.feedEl.scrollTop = Math.max(0, sTop + deltaAbove);
      }
    }
  }

  function scheduleVisibleRender() {
    if (ch.renderScheduled) return;
    ch.renderScheduled = true;
    requestAnimationFrame(renderVisibleWindow);
  }

  opts.feedEl.addEventListener(
    'scroll',
    () => {
      const sTop = opts.feedEl.scrollTop;
      const atTop = sTop < 48;
      ch.pinnedTop = atTop;
      if (atTop && ch.unseenLive > 0) {
        ch.unseenLive = 0;
        syncLiveJumpChrome();
      }
      // On-demand lossless paging: when scrolling near bottom of loaded history, pull 2 more 1,000-event pages
      if (!ch.hydratedAll && !ch.hydrating && ch.wantConnected && ch.totalHeight > 0) {
        const rem = ch.totalHeight - (sTop + (opts.feedEl.clientHeight || 500));
        if (rem < 900) hydrateFullHistory(2);
      }
      scheduleVisibleRender();
    },
    { passive: true }
  );

  function ingestOne(ev) {
    if (!ev) return false;
    const seq = Number(ev.seq) || 0;
    if (seq > ch.seq) ch.seq = seq;
    if (seq > 0 && (ch.earliestSeq === 0 || seq < ch.earliestSeq)) ch.earliestSeq = seq;
    const searchStr = encodeSearchText(ev, seq);
    if (ch.store) {
      return ch.store.push(seq, ev.ts || 0, LIVE_KIND_NUM[ev.kind] ?? 0, 0, searchStr, ev);
    }
    if (seq > 0 && ch.fallbackSeqSet.has(seq)) return false;
    if (seq > 0) ch.fallbackSeqSet.add(seq);
    ch.fallbackEvents.push(ev);
    return true;
  }

  function ingestBatch(evs) {
    if (!evs || !evs.length) return 0;
    if (ch.store && typeof ch.store.pushBatch === 'function') {
      const batch = [];
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i];
        if (!ev) continue;
        const seq = Number(ev.seq) || 0;
        if (seq > ch.seq) ch.seq = seq;
        if (seq > 0 && (ch.earliestSeq === 0 || seq < ch.earliestSeq)) ch.earliestSeq = seq;
        batch.push({
          seq,
          ts: ev.ts || 0,
          kindNum: LIVE_KIND_NUM[ev.kind] ?? 0,
          flags: 0,
          searchText: encodeSearchText(ev, seq),
          obj: ev,
        });
      }
      return ch.store.pushBatch(batch);
    }
    let added = 0;
    for (const ev of evs) {
      if (ingestOne(ev)) added++;
    }
    return added;
  }

  async function ensureWasmStore() {
    if (ch.store || ch.storeReady) return;
    ch.storeReady = true;
    try {
      const mod = await loadLogWasmFactory();
      const st = await mod.createWasmLogStore();
      if (ch.fallbackEvents.length) {
        const items = ch.fallbackEvents.map((ev) => {
          const seq = Number(ev.seq) || 0;
          return {
            seq,
            ts: ev.ts || 0,
            kindNum: LIVE_KIND_NUM[ev.kind] ?? 0,
            flags: 0,
            searchText: encodeSearchText(ev, seq),
            obj: ev,
          };
        });
        st.pushBatch(items);
      }
      ch.store = st;
      ch.fallbackEvents = [];
      ch.fallbackSeqSet.clear();
      rebuildIndexAndOffsets('wasm', 0);
    } catch (_) {
      ch.storeReady = false;
    }
  }

  // Demand-driven lossless hydration back to event #1 (zero truncation; coalesces rebuilds to avoid O(N^2) LoAFs!)
  async function hydrateFullHistory(maxPages = Infinity) {
    if (ch.hydratedAll) return;
    if (ch.hydrating && ch.hydratePromise) {
      ch.targetPages = Math.max(ch.targetPages, maxPages);
      return ch.hydratePromise;
    }
    ch.hydrating = true;
    ch.targetPages = maxPages;
    if (ch.hydrateAbort) {
      try { ch.hydrateAbort.abort(); } catch (_) {}
    }
    ch.hydrateAbort = new AbortController();
    const { signal } = ch.hydrateAbort;
    updateHistoryFooter();
    let pagesFetched = 0;
    let pendingAdded = 0;
    let pendingBackfillEvs = [];
    const run = (async () => {
      try {
        await ensureWasmStore();
        while (ch.wantConnected && !signal.aborted && pagesFetched < ch.targetPages) {
          const cursor = ch.earliestSeq;
          if (cursor <= 1 || (ch.firstServerSeq > 0 && cursor <= ch.firstServerSeq)) {
            ch.hydratedAll = true;
            break;
          }
          const url = `/?log=live&room=${encodeURIComponent(room)}&before_seq=${cursor}&limit=1000`;
          const res = await fetch(url, { signal });
          if (!res.ok) break;
          const page = await res.json();
          if (page.first_seq) ch.firstServerSeq = page.first_seq;
          if (page.total_events) ch.totalServerEvents = page.total_events;
          const evs = Array.isArray(page.events) ? page.events : [];
          if (!evs.length) {
            ch.hydratedAll = true;
            break;
          }
          const added = ingestBatch(evs);
          pagesFetched++;
          if (added > 0) {
            pendingAdded += added;
            if (opts.onEvents) pendingBackfillEvs.push(...evs);
            // Coalesce O(N) UI index rebuilds every 5 pages (5,000 events) instead of every single 1k page
            if (pagesFetched % 5 === 0) {
              if (livePaneEl.hidden) {
                ch.indexDirty = true;
              } else {
                ch.indexDirty = false;
                rebuildIndexAndOffsets('backfill', 0);
              }
              if (opts.onEvents && pendingBackfillEvs.length) {
                opts.onEvents(pendingBackfillEvs, 'backfill');
                pendingBackfillEvs = [];
              }
              pendingAdded = 0;
            } else {
              updateHistoryFooter();
            }
          }
          if (!page.has_more_before) {
            ch.hydratedAll = true;
            break;
          }
          // Yield a macrotask so 240Hz UI stays buttery smooth during multi-thousand event hydration
          await new Promise((r) => setTimeout(r, 16));
        }
      } catch (_) {
      } finally {
        if (pendingAdded > 0) {
          if (livePaneEl.hidden) {
            ch.indexDirty = true;
          } else {
            ch.indexDirty = false;
            rebuildIndexAndOffsets('backfill', 0);
          }
        }
        if (opts.onEvents && pendingBackfillEvs.length) {
          opts.onEvents(pendingBackfillEvs, 'backfill');
        }
        ch.hydrating = false;
        ch.hydratePromise = null;
        ch.targetPages = 0;
        updateHistoryFooter();
      }
    })();
    ch.hydratePromise = run;
    return run;
  }

  function updateColumnHeader(session) {
    if (!session) return;
    ch.session = session;
    if (session.first_seq) ch.firstServerSeq = session.first_seq;
    if (session.total_events) ch.totalServerEvents = session.total_events;
    if (!isPageVisible()) {
      ch.dirtyHeader = true;
      return;
    }
    ch.dirtyHeader = false;
    const streaming = Boolean(session.active);
    opts.dotEl.className = streaming ? 'dot streaming' : 'dot online';
    const viewers = session.viewers || 0;
    opts.statusEl.textContent = streaming
      ? `LIVE · ${viewers}v`
      : `STANDBY · ${viewers}v`;
    updateHistoryFooter();
    syncCombinedLiveChrome();
  }

  function flushFrame() {
    ch.frameScheduled = false;
    if (!isPageVisible()) {
      if (ch.pendingEvents.length) ch.dirtyFlush = true;
      return;
    }
    ch.dirtyFlush = false;
    if (!ch.pendingEvents.length) return;
    const prevMaxSeq = ch.seq;
    const addedLive = [];
    const addedHello = [];
    const batch = ch.pendingEvents;
    ch.pendingEvents = [];

    let added = 0;
    if (batch.length > 1 && ch.store) {
      const rawEvs = [];
      for (let i = 0; i < batch.length; i++) {
        const item = batch[i];
        const ev = item.ev;
        if (!ev) continue;
        const seq = Number(ev.seq) || 0;
        if (seq > 0 && ch.store.hasSeq(seq)) continue;
        rawEvs.push(ev);
        if (item.source === 'batch') addedLive.push(ev);
        else addedHello.push(ev);
      }
      if (rawEvs.length) added = ingestBatch(rawEvs);
    } else {
      for (const item of batch) {
        const ev = item.ev;
        if (ingestOne(ev)) {
          added++;
          if (item.source === 'batch') addedLive.push(ev);
          else addedHello.push(ev);
        }
      }
    }
    if (added > 0) {
      const keyFn = (e) => (Number(e?.seq) > 0 ? Number(e.seq) : 'init');
      if (addedLive.length) {
        const signalLive = addedLive.filter((e) => classifyEventFallback(e) < SUB_WARN);
        if (signalLive.length) {
          stampFreshBatch(ch.freshAt, signalLive, keyFn, false);
        }
        if (!ch.pinnedTop && !ch.query) {
          ch.unseenLive += signalLive.length || (liveViewMode === 'raw' ? addedLive.length : 0);
          syncLiveJumpChrome();
        }
      } else if (addedHello.length && !ch.didInitialGlow) {
        ch.didInitialGlow = true;
        const signalHello = addedHello.filter((e) => classifyEventFallback(e) < SUB_WARN);
        if (signalHello.length) {
          stampFreshBatch(ch.freshAt, signalHello, keyFn, true);
        }
      }
      if (livePaneEl.hidden) {
        // Defer expensive filter/fold/offset rebuilds while #live drawer is closed; rebuilt once on open!
        ch.indexDirty = true;
      } else {
        ch.indexDirty = false;
        rebuildIndexAndOffsets(addedLive.length ? 'live' : 'hello', prevMaxSeq);
      }
    }
    const now = performance.now();
    if (now - ch.rateTs >= 1000) {
      ch.lastRate = ch.eventsInSec;
      opts.rateEl.textContent = `${ch.eventsInSec} ev/s · #${ch.seq}`;
      ch.eventsInSec = 0;
      ch.rateTs = now;
      syncCombinedRate();
    }
  }

  function queueEvents(events, source = 'batch') {
    if (!events || !events.length) return;
    ch.eventsInSec += events.length;
    for (const ev of events) ch.pendingEvents.push({ ev, source });
    if (!isPageVisible()) {
      ch.dirtyFlush = true;
      return;
    }
    if (source === 'hello') {
      if (ch.flushTimer) {
        clearTimeout(ch.flushTimer);
        ch.flushTimer = null;
      }
      if (!ch.frameScheduled) {
        ch.frameScheduled = true;
        requestAnimationFrame(flushFrame);
      }
      return;
    }
    // Coalesce high-frequency live WS batches (120ms + rAF) to prevent >50ms LoAF stalls during rapid builds
    if (!ch.flushTimer && !ch.frameScheduled) {
      ch.flushTimer = setTimeout(() => {
        ch.flushTimer = null;
        if (!isPageVisible()) {
          ch.dirtyFlush = true;
          return;
        }
        if (!ch.frameScheduled) {
          ch.frameScheduled = true;
          requestAnimationFrame(flushFrame);
        }
      }, 120);
    }
  }

  function flushOnVisible() {
    if (!isPageVisible()) return;
    if (ch.dirtyHeader && ch.session) updateColumnHeader(ch.session);
    if ((ch.dirtyFlush || ch.pendingEvents.length) && !ch.frameScheduled) {
      if (ch.flushTimer) {
        clearTimeout(ch.flushTimer);
        ch.flushTimer = null;
      }
      ch.frameScheduled = true;
      requestAnimationFrame(flushFrame);
    }
  }

  function setSearchQuery(q) {
    ch.query = q || '';
    rebuildIndexAndOffsets('search', 0);
    // Searching full forever history automatically pulls any unhydrated older pages back to #1
    if (ch.query.trim() && !ch.hydratedAll && ch.wantConnected) {
      hydrateFullHistory(Infinity);
    }
  }

  // Jump to earliest historical event (#1 at bottom) — hydrates full history if not yet loaded
  async function jumpToStart() {
    ch.pinnedTop = false;
    if (!ch.hydratedAll && ch.wantConnected) {
      await hydrateFullHistory(Infinity);
    }
    opts.feedEl.scrollTop = Math.max(0, ch.totalHeight - opts.feedEl.clientHeight);
    syncLiveJumpChrome();
    renderVisibleWindow(true);
  }

  // Jump to live head (newest events at top)
  function jumpToEnd() {
    ch.pinnedTop = true;
    ch.unseenLive = 0;
    opts.feedEl.scrollTop = 0;
    syncLiveJumpChrome();
    renderVisibleWindow(true);
  }

  function connect() {
    ch.wantConnected = true;
    ensureWasmStore();
    if (ch.ws && (ch.ws.readyState === WebSocket.OPEN || ch.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (ch.reconnectTimer) {
      clearTimeout(ch.reconnectTimer);
      ch.reconnectTimer = null;
    }
    const base = rootWsUrl('live', room);
    const url = ch.seq > 0 ? `${base}&since_seq=${ch.seq}` : base;
    const ws = new WebSocket(url);
    ch.ws = ws;

    let pingTimer = null;
    ws.addEventListener('open', () => {
      ch.reconnectAttempt = 0;
      pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send('ping');
      }, 25000);
    });

    ws.addEventListener('message', (ev) => {
      if (ev.data === 'pong') return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (msg.session) updateColumnHeader(msg.session);
      if (msg.build && opts.onBuild) opts.onBuild(msg.build);
      else if (msg.build_delta && opts.onBuildDelta) opts.onBuildDelta(msg.build_delta);
      if (msg.type === 'hello') {
        if (msg.events?.length) {
          queueEvents(msg.events, 'hello');
          if (opts.onEvents) opts.onEvents(msg.events, 'hello');
        } else if ((ch.store ? ch.store.count() : ch.fallbackEvents.length) === 0) {
          queueEvents([{ seq: 0, ts: Date.now(), kind: 'status', text: opts.emptyMsg }], 'hello');
        }
        if (msg.has_more_before) {
          // Small rooms (<=1,500 total) auto-complete in 1 fetch; massive 94k+ rooms demand-page on scroll/search/↓#1
          const srvTotal = Number(msg.session?.total_events || ch.totalServerEvents || 0);
          if (srvTotal > 0 && srvTotal <= 1500) {
            setTimeout(() => hydrateFullHistory(2), 40);
          } else {
            updateHistoryFooter();
          }
        } else if (msg.events?.length) {
          ch.hydratedAll = true;
          updateHistoryFooter();
        }
      } else if (msg.type === 'batch' || msg.type === 'reset') {
        // Forever append-only: NEVER clear existing history on client
        queueEvents(msg.events || [], 'batch');
        if (opts.onEvents && msg.events?.length) opts.onEvents(msg.events, 'batch');
      }
    });

    ws.addEventListener('close', () => {
      if (pingTimer) clearInterval(pingTimer);
      if (ch.ws === ws) ch.ws = null;
      if (ch.wantConnected) {
        ch.reconnectAttempt = Math.min(ch.reconnectAttempt + 1, 6);
        opts.statusEl.textContent = 'RECONNECTING';
        ch.reconnectTimer = setTimeout(connect, Math.min(15000, 500 * 2 ** ch.reconnectAttempt));
      }
    });
  }

  function disconnect(reason = 'closed') {
    ch.wantConnected = false;
    if (ch.flushTimer) {
      clearTimeout(ch.flushTimer);
      ch.flushTimer = null;
    }
    if (ch.hydrateAbort) {
      try { ch.hydrateAbort.abort(); } catch (_) {}
      ch.hydrateAbort = null;
    }
    if (ch.reconnectTimer) {
      clearTimeout(ch.reconnectTimer);
      ch.reconnectTimer = null;
    }
    if (ch.ws) {
      ch.ws.close(1000, reason);
      ch.ws = null;
    }
  }

  return {
    ch,
    connect,
    disconnect,
    updateColumnHeader,
    setSearchQuery,
    refilter: () => {
      ch.indexDirty = false;
      rebuildIndexAndOffsets('search', 0);
    },
    jumpToStart,
    jumpToEnd,
    flushOnVisible,
    refreshView: () => {
      if (ch.dirtyHeader && ch.session && isPageVisible()) updateColumnHeader(ch.session);
      if (ch.pendingEvents.length && isPageVisible() && !ch.frameScheduled) {
        if (ch.flushTimer) {
          clearTimeout(ch.flushTimer);
          ch.flushTimer = null;
        }
        ch.frameScheduled = true;
        requestAnimationFrame(flushFrame);
        return;
      }
      if (ch.indexDirty) {
        ch.indexDirty = false;
        rebuildIndexAndOffsets('sync', 0);
        return;
      }
      scheduleVisibleRender();
    },
  };
}

const mainRigEls = {
  strip: liveRigStripEl,
  badge: rigBadgeEl,
  host: rigHostEl,
  cu: rigCuEl,
  metrics: rigMetricsEl,
  spark: liveRigSparkEl,
};

const leanOsRigEls = {
  strip: leanOsRigStripEl,
  badge: loRigBadgeEl,
  host: loRigHostEl,
  cu: loRigCuEl,
  metrics: loRigMetricsEl,
  spark: loRigSparkEl,
};

const recentMainTraceEvents = [];
const recentMainSeqSet = new Set();

let indexLiveTimer = null;
let indexLiveDirty = false;
let indexLiveNeedsSearch = false;
let indexLiveNeedsPulse = false;

function flushIndexLiveRefresh() {
  if (!indexLiveDirty || !isPageVisible()) return;
  const needsSearch = indexLiveNeedsSearch;
  const needsPulse = indexLiveNeedsPulse;
  indexLiveDirty = false;
  indexLiveNeedsSearch = false;
  indexLiveNeedsPulse = false;
  if (needsPulse) pulseIndexLivePreset();
  if (currentMode === 'index' && rows.length) {
    if (needsSearch) runSearch(false);
    else renderPool(true);
  }
}

function scheduleIndexLiveRefresh(needsSearch = false, pulse = false) {
  indexLiveDirty = true;
  if (needsSearch) indexLiveNeedsSearch = true;
  if (pulse) indexLiveNeedsPulse = true;
  if (!isPageVisible()) return;
  if (indexLiveTimer) return;
  indexLiveTimer = setTimeout(() => {
    indexLiveTimer = null;
    requestAnimationFrame(flushIndexLiveRefresh);
  }, 140);
}

const mainLiveRoom = createLiveRoomChannel('main', {
  feedEl: liveFeedEl,
  dotEl: paneDotMainEl,
  statusEl: liveStatusMainEl,
  rateEl: liveRateMainEl,
  historyEl: liveHistoryMainEl,
  emptyMsg: 'Connected to PhysProof Lean Source room (wss://physproof.thisness.us/?ch=live&room=main).',
  onBuild: (b) => {
    scheduleBuildTelemetryRender(b, false);
    if (graphController?.ingestBuildSnapshot) graphController.ingestBuildSnapshot(b);
  },
  onBuildDelta: (delta) => applyBuildDelta(delta, false),
  onEvents: (events, kind) => {
    let touchedIndex = false;
    let needsSort = false;
    let maxSeq = recentMainTraceEvents.length ? (recentMainTraceEvents[recentMainTraceEvents.length - 1].seq || 0) : 0;
    if (Array.isArray(events)) {
      for (const e of events) {
        if (!e) continue;
        if (recordBuiltDurationFromEvent(e)) touchedIndex = true;
        if (!e.module) continue;
        if (e.seq > 0 && recentMainSeqSet.has(e.seq)) continue;
        if (e.seq > 0) recentMainSeqSet.add(e.seq);
        if (kind === 'batch' && e.seq > 0 && classifyEventFallback(e) < SUB_WARN) {
          mainTraceFreshAt.set(e.seq, performance.now());
        }
        const sVal = e.seq || 0;
        if (sVal < maxSeq) needsSort = true;
        else maxSeq = sVal;
        recentMainTraceEvents.push(e);
        if (!liveTracesByMod.has(e.module)) liveTracesByMod.set(e.module, []);
        liveTracesByMod.get(e.module).push(e);
        touchedIndex = true;
      }
      if (needsSort && kind === 'backfill') {
        recentMainTraceEvents.sort((a, b) => (a.seq || 0) - (b.seq || 0));
      }
    }
    if (graphController?.ingestTraceEvents) {
      graphController.ingestTraceEvents(events, kind === 'backfill' ? 'hello' : kind, mainLiveRoom.ch.session);
    }
    if (touchedIndex) {
      scheduleIndexLiveRefresh(liveOnlyFilter || sortMode === 13, kind === 'batch');
    }
  },
});

const leanOsLiveRoom = createLiveRoomChannel('lean-os', {
  feedEl: liveFeedLeanOsEl,
  dotEl: paneDotLeanOsEl,
  statusEl: liveStatusLeanOsEl,
  rateEl: liveRateLeanOsEl,
  historyEl: liveHistoryLeanOsEl,
  emptyMsg: 'Connected to Lean OS RV64GC room (wss://physproof.thisness.us/?ch=live&room=lean-os).',
  onBuild: (b) => {
    latestLeanOsBuild = b;
    scheduleLeanOsRigRender();
  },
  onBuildDelta: (delta) => applyBuildDelta(delta, true),
  onEvents: (events, kind) => {
    if (kind !== 'batch' || !riscvController?.reloadManifest) return;
    for (const e of events) {
      if (e.seq > leanOsLiveRoom.ch.lastManifestSeq && typeof e.text === 'string' && e.text.includes('manifest_updated')) {
        leanOsLiveRoom.ch.lastManifestSeq = e.seq;
        riscvController.reloadManifest(e.seq);
      }
    }
  },
});

const recentSocTraceEvents = [];
const recentSocSeqSet = new Set();

const socLiveRoom = createLiveRoomChannel('soc', {
  feedEl: liveFeedSocEl,
  dotEl: paneDotSocEl,
  statusEl: liveStatusSocEl,
  rateEl: liveRateSocEl,
  historyEl: liveHistorySocEl,
  emptyMsg: 'Connected to PhysProof-SoC RTL & EDA room (wss://physproof.thisness.us/?ch=live&room=soc).',
  onEvents: (events, kind) => {
    if (Array.isArray(events)) {
      for (const e of events) {
        if (!e) continue;
        if (e.seq > 0 && recentSocSeqSet.has(e.seq)) continue;
        if (e.seq > 0) recentSocSeqSet.add(e.seq);
        recentSocTraceEvents.push(e);
        if (kind === 'batch' && e.seq > socLiveRoom.ch.lastManifestSeq && typeof e.text === 'string' && e.text.includes('manifest_updated')) {
          socLiveRoom.ch.lastManifestSeq = e.seq;
          socController?.reloadManifest?.(e.seq);
        }
      }
      if (socController?.ingestLiveEvents) {
        socController.ingestLiveEvents(events, socLiveRoom.ch.session);
      }
    }
  },
});

function syncLiveJumpChrome() {
  if (!liveJumpEndBtn) return;
  let unseen = 0;
  if (liveMode === 'parallel' || liveMode === 'main') unseen += mainLiveRoom.ch.unseenLive || 0;
  if (liveMode === 'parallel' || liveMode === 'lean-os') unseen += leanOsLiveRoom.ch.unseenLive || 0;
  if (liveMode === 'parallel' || liveMode === 'soc') unseen += socLiveRoom.ch.unseenLive || 0;
  liveJumpEndBtn.textContent = unseen > 0 ? `↑ LIVE (+${unseen})` : '↑ LIVE';
  liveJumpEndBtn.classList.toggle('is-unread', unseen > 0);
}

function syncCombinedRate() {
  const totalRate = mainLiveRoom.ch.lastRate + leanOsLiveRoom.ch.lastRate + socLiveRoom.ch.lastRate;
  liveRateEl.textContent = `${totalRate} ev/s · main #${mainLiveRoom.ch.seq} · lean-os #${leanOsLiveRoom.ch.seq} · soc #${socLiveRoom.ch.seq}`;
}

let colLiveBurstTimer = null;
function pulseIndexLivePreset() {
  syncIndexLivePresetChrome();
  if (!colPresetLiveBtn || currentMode !== 'index') return;
  colPresetLiveBtn.classList.remove('is-live-burst');
  requestAnimationFrame(() => {
    colPresetLiveBtn.classList.add('is-live-burst');
  });
  if (colLiveBurstTimer) clearTimeout(colLiveBurstTimer);
  colLiveBurstTimer = setTimeout(() => {
    colPresetLiveBtn.classList.remove('is-live-burst');
    colLiveBurstTimer = null;
  }, 700);
}

function syncIndexLivePresetChrome() {
  const mainOn = Boolean(mainLiveRoom.ch.session?.active);
  const buildRunning = effectiveRunStatus(latestBuild) === 'running';
  const liveHot = mainOn || buildRunning;
  const touchedMods = new Set();
  for (const k of liveTracesByMod.keys()) if (k.startsWith('PhysProof.') || k.startsWith('QuantumInfo.')) touchedMods.add(k);
  for (const k of colabByMod.keys()) if (k.startsWith('PhysProof.') || k.startsWith('QuantumInfo.')) touchedMods.add(k);
  for (const k of builtWallByMod.keys()) if (k.startsWith('PhysProof.') || k.startsWith('QuantumInfo.')) touchedMods.add(k);
  const touchedCount = touchedMods.size;
  if (colPresetLiveBtn) {
    colPresetLiveBtn.classList.toggle('is-live-active', liveHot);
    colPresetLiveBtn.title = liveHot
      ? `LIVE activity streaming (${touchedCount} touched modules) — click for live trace & Colab profiler columns`
      : 'Live trace touches and Colab Lean 4 profiler timings';
  }
  if (colPresetGroupEl) {
    colPresetGroupEl.classList.toggle('has-live-pill', liveHot || hasProfiledColabData());
  }
  if (colLiveDotEl) {
    colLiveDotEl.className = liveHot ? 'dot streaming' : touchedCount > 0 ? 'dot online' : 'dot';
  }
  if (colLiveCntEl) {
    if (liveHot && touchedCount > 0) {
      colLiveCntEl.textContent = String(touchedCount);
      colLiveCntEl.hidden = false;
    } else {
      colLiveCntEl.hidden = true;
    }
  }
}

function syncCombinedLiveChrome() {
  const mainOn = Boolean(mainLiveRoom.ch.session?.active);
  const loOn = Boolean(leanOsLiveRoom.ch.session?.active);
  const socOn = Boolean(socLiveRoom.ch.session?.active);
  const activeCnt = (mainOn ? 1 : 0) + (loOn ? 1 : 0) + (socOn ? 1 : 0);
  const anyOn = activeCnt > 0;

  liveDotEl.className = anyOn ? 'dot streaming' : 'dot online';
  paneDotEl.className = anyOn ? 'dot streaming' : 'dot online';
  el('live-label').textContent = activeCnt >= 2 ? `LIVE ● ${activeCnt}` : anyOn ? 'LIVE ●' : 'LIVE';

  if (activeCnt >= 2) liveStatusEl.textContent = `${activeCnt} FEEDS LIVE`;
  else if (mainOn) liveStatusEl.textContent = 'PHYSPROOF LIVE';
  else if (loOn) liveStatusEl.textContent = 'LEAN OS LIVE';
  else if (socOn) liveStatusEl.textContent = 'SILICON LIVE';
  else liveStatusEl.textContent = 'STANDBY';

  if (riscvDotEl) riscvDotEl.className = loOn ? 'dot streaming' : 'dot online';
  if (socDotEl) socDotEl.className = socOn ? 'dot streaming' : 'dot online';
  if (socLiveDotEl) socLiveDotEl.className = socOn ? 'dot streaming' : 'dot online';
  if (rvLiveDotEl) rvLiveDotEl.className = loOn ? 'dot streaming' : anyOn ? 'dot online' : 'dot';
  if (rvLiveLabelEl) rvLiveLabelEl.textContent = loOn ? 'LEAN OS LIVE ●' : 'LIVE FEED';
  syncIndexLivePresetChrome();
  if (graphController?.updateStreamSession && mainLiveRoom.ch.session) {
    graphController.updateStreamSession(mainLiveRoom.ch.session);
  }
}

function updateLiveHeader(mainSession, leanOsSession, socSession) {
  if (mainSession) mainLiveRoom.updateColumnHeader(mainSession);
  if (leanOsSession) leanOsLiveRoom.updateColumnHeader(leanOsSession);
  if (socSession) socLiveRoom.updateColumnHeader(socSession);
  syncCombinedLiveChrome();
}

function syncLiveConnections() {
  const drawerOpen = !livePaneEl.hidden;
  const indexNeedsLive = currentMode === 'index' && (colPreset === 'live' || liveOnlyFilter || sortMode === 13);
  const wantMain = currentMode === 'graph' || indexNeedsLive || (drawerOpen && (liveMode === 'parallel' || liveMode === 'main'));
  const wantLeanOs =
    currentMode === 'riscv' || (drawerOpen && (liveMode === 'parallel' || liveMode === 'lean-os'));
  const wantSoc =
    currentMode === 'soc' || (drawerOpen && (liveMode === 'parallel' || liveMode === 'soc'));

  if (wantMain) mainLiveRoom.connect();
  else mainLiveRoom.disconnect('paused');

  if (wantLeanOs) leanOsLiveRoom.connect();
  else leanOsLiveRoom.disconnect('paused');

  if (wantSoc) socLiveRoom.connect();
  else socLiveRoom.disconnect('paused');
}

function setLiveMode(mode) {
  if (!['parallel', 'main', 'lean-os', 'soc'].includes(mode)) return;
  liveMode = mode;
  liveStreamsEl.dataset.mode = mode;
  livePaneEl.classList.toggle('is-parallel', mode === 'parallel');
  if (liveTzPillEl) {
    const tz = getLocalTzShort();
    liveTzPillEl.textContent = tz;
    liveTzPillEl.title = `All timestamps synced to your local timezone (${tz}); exact UTC ISO shown on hover`;
  }
  if (liveModeGroupEl) {
    for (const b of liveModeGroupEl.querySelectorAll('.fbtn')) {
      b.classList.toggle('active', b.dataset.liveMode === mode);
    }
  }
  syncLiveJumpChrome();
  syncLiveConnections();
}

function drawSparkline(canvas, seriesList, maxVal, isLive = false) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#020305';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal guide lines
  ctx.strokeStyle = '#12161e';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, Math.round(h * 0.5) + 0.5);
  ctx.lineTo(w, Math.round(h * 0.5) + 0.5);
  ctx.stroke();

  let top = maxVal || 0;
  if (!top) {
    for (const s of seriesList) {
      for (const v of s.vals) if (v > top) top = v;
    }
    top = Math.max(top * 1.15, 1);
  }

  for (const s of seriesList) {
    const vals = s.vals;
    if (!vals || vals.length < 2) continue;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    let endX = 0;
    let endY = 0;
    const proj = sharedSparkWasm ? sharedSparkWasm.projectSparkline(vals, Math.max(64, w), w, h, top) : null;
    if (proj && proj.pts >= 2) {
      const xy = proj.xy;
      ctx.moveTo(xy[0], xy[1]);
      for (let i = 1; i < proj.pts; i++) ctx.lineTo(xy[i * 2], xy[i * 2 + 1]);
      endX = xy[(proj.pts - 1) * 2];
      endY = xy[(proj.pts - 1) * 2 + 1];
    } else {
      const step = w / Math.max(1, vals.length - 1);
      for (let i = 0; i < vals.length; i++) {
        const x = i * step;
        const clamped = Math.max(0, Math.min(top, vals[i]));
        const y = h - 3 - (clamped / top) * (h - 6);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        endX = x;
        endY = y;
      }
    }
    ctx.stroke();
    if (isLive) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(Math.min(w - 3, endX), endY, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(Math.min(w - 3, endX), endY, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

let selectedBuildRunId = '';
let seenBuildRunId = '';
let buildFetchSeq = 0;
let latestLeanOsBuild = null;
let lastBuildRunsSig = '';
let lastBuildModRenderSig = '';
let lastBuildSpecRenderSig = '';
let lastBuildProfRenderSig = '';
let buildRenderTimer = null;
let buildRenderDirty = false;
let pendingBuildSnap = null;
let leanOsRigTimer = null;
let leanOsRigDirty = false;
const buildSnapshotsByRunId = new Map();
const bgBuildFetching = new Set();
const seenBuildModKeys = new Map();
const buildModFreshAt = new Map();

function flushLeanOsRigRender() {
  if (!leanOsRigDirty || !isPageVisible() || livePaneEl.hidden || !latestLeanOsBuild) return;
  leanOsRigDirty = false;
  renderCompactRigStrip(latestLeanOsBuild, leanOsRigEls, 'LEAN-OS');
}

function scheduleLeanOsRigRender() {
  leanOsRigDirty = true;
  if (!isPageVisible() || livePaneEl.hidden) return;
  if (leanOsRigTimer) return;
  leanOsRigTimer = setTimeout(() => {
    leanOsRigTimer = null;
    requestAnimationFrame(flushLeanOsRigRender);
  }, 150);
}

function flushBuildTelemetryRender() {
  if (!buildRenderDirty || !isPageVisible() || !pendingBuildSnap) return;
  if (currentMode !== 'telemetry' && livePaneEl.hidden) return;
  const snap = pendingBuildSnap;
  buildRenderDirty = false;
  renderBuildTelemetry(snap, false);
}

function scheduleBuildTelemetryRender(build, fromHistorySelect = false) {
  if (!build) return;
  if (build.run_id && Array.isArray(build.samples)) {
    buildSnapshotsByRunId.set(build.run_id, build);
  }
  if (!fromHistorySelect) {
    latestBuild = build;
  }
  if (Array.isArray(build.modules) && build.modules.length) {
    let modAdded = false;
    for (const m of build.modules) {
      if (m?.module) {
        if (!colabByMod.has(m.module)) modAdded = true;
        colabByMod.set(m.module, m);
      }
    }
    if (modAdded || currentMode === 'index') {
      scheduleIndexLiveRefresh(liveOnlyFilter || sortMode === 12 || sortMode === 13, false);
    }
  }
  if (fromHistorySelect) {
    if (buildRenderTimer) {
      clearTimeout(buildRenderTimer);
      buildRenderTimer = null;
    }
    buildRenderDirty = false;
    renderBuildTelemetry(build, true);
    return;
  }
  pendingBuildSnap = build;
  buildRenderDirty = true;
  if (!isPageVisible() || (currentMode !== 'telemetry' && livePaneEl.hidden)) return;
  if (buildRenderTimer) return;
  buildRenderTimer = setTimeout(() => {
    buildRenderTimer = null;
    requestAnimationFrame(flushBuildTelemetryRender);
  }, 150);
}

function applyBuildDelta(delta, isLeanOs = false) {
  if (!delta || !delta.run_id) return;
  if (isLeanOs) {
    if (latestLeanOsBuild && latestLeanOsBuild.run_id === delta.run_id) {
      latestLeanOsBuild.status = delta.status || latestLeanOsBuild.status;
      latestLeanOsBuild.updated_at = delta.updated_at || latestLeanOsBuild.updated_at;
      if (delta.summary) latestLeanOsBuild.summary = { ...(latestLeanOsBuild.summary || {}), ...delta.summary };
      if (Array.isArray(delta.samples) && delta.samples.length) {
        if (!Array.isArray(latestLeanOsBuild.samples)) latestLeanOsBuild.samples = [];
        latestLeanOsBuild.samples.push(...delta.samples);
      }
      scheduleLeanOsRigRender();
    }
    return;
  }
  let snap = buildSnapshotsByRunId.get(delta.run_id);
  if (!snap && latestBuild && latestBuild.run_id === delta.run_id && Array.isArray(latestBuild.samples)) {
    snap = latestBuild;
    if (!Array.isArray(snap.modules)) snap.modules = [];
    buildSnapshotsByRunId.set(delta.run_id, snap);
  }
  if (!snap) {
    if ((currentMode === 'telemetry' || !livePaneEl.hidden) && !bgBuildFetching.has(delta.run_id)) {
      const targetRunId = delta.run_id;
      bgBuildFetching.add(targetRunId);
      fetch(`/?log=builds&room=main&run_id=${encodeURIComponent(targetRunId)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((doc) => {
          const fetched = doc?.build;
          if (!fetched) return;
          if (
            (!Array.isArray(fetched.recent_runs) || !fetched.recent_runs.length) &&
            Array.isArray(latestBuild?.recent_runs) &&
            latestBuild.recent_runs.length
          ) {
            fetched.recent_runs = latestBuild.recent_runs;
          }
          if (!fetched.total_runs && latestBuild?.total_runs) {
            fetched.total_runs = latestBuild.total_runs;
          }
          buildSnapshotsByRunId.set(fetched.run_id, fetched);
          if (!selectedBuildRunId || selectedBuildRunId === fetched.run_id) {
            scheduleBuildTelemetryRender(fetched, false);
          } else if (currentRenderedBuild || latestBuild) {
            syncBuildInstanceTabs(currentRenderedBuild || latestBuild);
          }
        })
        .catch(() => {})
        .finally(() => bgBuildFetching.delete(targetRunId));
    }
    return;
  }
  snap.status = delta.status || snap.status;
  snap.target = delta.target || snap.target;
  snap.updated_at = delta.updated_at || snap.updated_at;
  snap.finished_at = delta.finished_at || snap.finished_at;
  if (delta.host) snap.host = { ...(snap.host || {}), ...delta.host };
  if (delta.summary) snap.summary = { ...(snap.summary || {}), ...delta.summary };
  if (Array.isArray(delta.samples) && delta.samples.length) {
    if (!Array.isArray(snap.samples)) snap.samples = [];
    snap.samples.push(...delta.samples);
  }
  if (Array.isArray(delta.modules) && delta.modules.length) {
    if (!Array.isArray(snap.modules)) snap.modules = [];
    snap.modules.push(...delta.modules);
  }
  if (Array.isArray(snap.recent_runs)) {
    const rr = snap.recent_runs.find((r) => r.run_id === delta.run_id);
    if (rr) {
      rr.status = snap.status;
      rr.updated_at = snap.updated_at;
      rr.finished_at = snap.finished_at;
      rr.sample_count = snap.samples?.length || rr.sample_count;
      rr.module_count = snap.modules?.length || rr.module_count;
      if (typeof delta.last_cpu_pct === 'number') rr.last_cpu_pct = delta.last_cpu_pct;
      if (typeof delta.last_ram_used_gb === 'number') rr.last_ram_used_gb = delta.last_ram_used_gb;
    }
  }
  scheduleBuildTelemetryRender(snap, false);
  if (delta.modules?.length && graphController?.ingestBuildSnapshot) {
    graphController.ingestBuildSnapshot(snap);
  }
}

function shortRunId(runId) {
  const s = String(runId || '');
  const parts = s.split('-').filter(Boolean);
  if (parts.length >= 2 && parts[parts.length - 1].length >= 3) return parts[parts.length - 1];
  return s.slice(-8) || 'run';
}

function shortColabHw(r) {
  const acc = String(r?.accelerator || '');
  if (acc && !/^none/i.test(acc)) {
    const m = acc.match(/\b(H100|A100|L4|T4|G4|RTX PRO 6000|V6E1|V5E1|TPU)\b/i);
    if (m) return m[1].toUpperCase();
    return acc.slice(0, 14);
  }
  const cpu = String(r?.cpu_model || '');
  const cores = r?.cpu_cores ? `${r.cpu_cores}c` : '';
  if (/epyc/i.test(cpu)) return `EPYC${cores ? ` ${cores}` : ''}`;
  if (/xeon/i.test(cpu)) return `Xeon${cores ? ` ${cores}` : ''}`;
  return `${r?.runtime_tier || 'CPU'}${cores ? ` ${cores}` : ''}`;
}

function shortColabGeo(r) {
  if (r?.edge_colo) return r.country ? `${r.edge_colo}·${r.country}` : r.edge_colo;
  if (r?.gcp_zone) return r.gcp_zone;
  if (r?.gcp_region) return r.gcp_region.split(',')[0];
  return '';
}

async function selectBuildRun(runId) {
  if (!runId) return;
  selectedBuildRunId = runId;
  const cached = buildSnapshotsByRunId.get(runId);
  if (cached && Array.isArray(cached.samples)) {
    renderBuildTelemetry(cached, true);
  } else if (currentRenderedBuild || latestBuild) {
    syncBuildInstanceTabs(currentRenderedBuild || latestBuild);
    syncBuildRunSelector(currentRenderedBuild || latestBuild);
  }
  const reqId = ++buildFetchSeq;
  try {
    const res = await fetch(`/?log=builds&room=main&run_id=${encodeURIComponent(runId)}`);
    if (!res.ok || reqId !== buildFetchSeq || selectedBuildRunId !== runId) return;
    const doc = await res.json();
    if (doc?.build) {
      if (
        (!Array.isArray(doc.build.recent_runs) || !doc.build.recent_runs.length) &&
        Array.isArray(latestBuild?.recent_runs) &&
        latestBuild.recent_runs.length
      ) {
        doc.build.recent_runs = latestBuild.recent_runs;
      }
      if (!doc.build.total_runs && latestBuild?.total_runs) {
        doc.build.total_runs = latestBuild.total_runs;
      }
      buildSnapshotsByRunId.set(doc.build.run_id, doc.build);
      renderBuildTelemetry(doc.build, true);
    }
  } catch (_) {}
}

function syncBuildInstanceTabs(build) {
  const runs = Array.isArray(build?.recent_runs) ? build.recent_runs : [];
  const totalArchivedRuns = Math.max(runs.length, Number(build?.total_runs) || 0);
  const curId = selectedBuildRunId || build?.run_id || '';
  const liveRuns = runs
    .filter((r) => effectiveRunStatus(r) === 'running')
    .sort((a, b) => (a.started_at || 0) - (b.started_at || 0) || a.run_id.localeCompare(b.run_id));

  // 1. Telemetry tab: Active Colab Instance Tabs bar (kept visible at reserved 42px min-height -> 0.000 CLS)
  if (buildInstanceTabsEl) {
    const curRunSummary = runs.find((r) => r.run_id === curId) || null;
    const viewingArchived = Boolean(curRunSummary && effectiveRunStatus(curRunSummary) !== 'running');
    buildInstanceTabsEl.hidden = false;
    if (!liveRuns.length && !viewingArchived) {
      const sum = document.createElement('div');
      sum.className = 'build-inst-summary';
      sum.textContent = totalArchivedRuns > 0
        ? `0 LIVE · ${fmtNum(totalArchivedRuns)} archived`
        : '0 LIVE · awaiting active Colab instances';
      buildInstanceTabsEl.replaceChildren(sum);
    } else {
      const frag = document.createDocumentFragment();
      const nowMs = Date.now();
      let totalCuHr = 0;

      const makeTabBtn = (r, isLive) => {
        const isActive = r.run_id === curId;
        const cached = buildSnapshotsByRunId.get(r.run_id);
        const lastSmp = cached?.samples?.length ? cached.samples[cached.samples.length - 1] : null;
        const cpuPct = lastSmp ? lastSmp.cpu_pct : r.last_cpu_pct;
        const ramUsed = lastSmp ? lastSmp.ram_used_gb : r.last_ram_used_gb;
        const ramTot = lastSmp?.ram_total_gb || cached?.host?.ram_total_gb || r.ram_total_gb || 0;
        const modCnt = cached?.modules ? Math.max(cached.modules.length, r.module_count || 0) : r.module_count || 0;
        const elapsedS = r.elapsed_s > 0
          ? r.elapsed_s
          : r.started_at
            ? Math.max(0, ((r.finished_at || r.updated_at || nowMs) - r.started_at) / 1000)
            : 0;
        const hw = shortColabHw(cached?.host ? { ...r, ...cached.host } : r);
        const geo = shortColabGeo(cached?.host ? { ...r, ...cached.host } : r);
        const st = effectiveRunStatus(r);
        if (isLive) totalCuHr += Number(r.cu_per_hr || cached?.host?.cu_per_hr || 0.26);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.role = 'tab';
        btn.className = `build-inst-tab${isActive ? ' active' : ''}${isLive ? '' : ' is-archived'}`;
        btn.dataset.runId = r.run_id;
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        btn.title = `${r.run_id} · ${st.toUpperCase()} · ${hw}${geo ? ` · ${geo}` : ''} · target: ${r.target || 'PhysProof'}`;

        const top = document.createElement('span');
        top.className = 'bit-top';
        const dot = document.createElement('span');
        dot.className = isLive ? 'dot streaming' : 'dot';
        const idEl = document.createElement('span');
        idEl.className = 'bit-id';
        idEl.textContent = isLive ? shortRunId(r.run_id) : `${st.toUpperCase()} · ${shortRunId(r.run_id)}`;
        const hwEl = document.createElement('span');
        hwEl.className = 'bit-hw';
        hwEl.textContent = hw;
        top.append(dot, idEl, hwEl);
        if (geo) {
          const geoEl = document.createElement('span');
          geoEl.className = 'bit-geo';
          geoEl.textContent = geo;
          top.appendChild(geoEl);
        }

        const sub = document.createElement('span');
        sub.className = 'bit-sub';
        const bits = [];
        if (modCnt > 0) {
          const ms = document.createElement('span');
          ms.className = 'bit-mods';
          ms.textContent = `${fmtNum(modCnt)}m`;
          bits.push(ms);
        }
        if (typeof cpuPct === 'number' && Number.isFinite(cpuPct)) {
          const cs = document.createElement('span');
          cs.className = 'bit-cpu';
          cs.textContent = `${Math.round(cpuPct)}% CPU`;
          bits.push(cs);
        }
        if (typeof ramUsed === 'number' && Number.isFinite(ramUsed) && ramTot > 0) {
          bits.push(document.createTextNode(`${ramUsed.toFixed(1)}/${Math.round(ramTot)}GB`));
        }
        if (elapsedS > 0) {
          bits.push(document.createTextNode(fmtDurationS(elapsedS)));
        }
        for (let i = 0; i < bits.length; i++) {
          if (i > 0) sub.appendChild(document.createTextNode(' · '));
          sub.appendChild(bits[i]);
        }
        if (!bits.length) sub.textContent = r.target || 'awaiting samples…';

        btn.append(top, sub);
        btn.addEventListener('click', () => selectBuildRun(r.run_id));
        return btn;
      };

      for (const r of liveRuns) frag.appendChild(makeTabBtn(r, true));
      if (viewingArchived && curRunSummary) frag.appendChild(makeTabBtn(curRunSummary, false));

      const sum = document.createElement('div');
      sum.className = 'build-inst-summary';
      if (liveRuns.length > 0) {
        const stEl = document.createElement('strong');
        stEl.textContent = `${liveRuns.length} LIVE`;
        const cuEl = document.createElement('span');
        cuEl.className = 'bis-cu';
        cuEl.textContent = `${totalCuHr.toFixed(2)} CU/hr ($${(totalCuHr * 0.1).toFixed(3)}/hr)`;
        sum.append(stEl, document.createTextNode(' · '), cuEl);
      } else {
        sum.textContent = `0 LIVE · ${fmtNum(totalArchivedRuns)} archived`;
      }
      frag.appendChild(sum);
      buildInstanceTabsEl.replaceChildren(frag);
    }
  }

  // 2. Live Feeds drawer compact rig strip switcher (when >=2 Colab instances run simultaneously)
  if (rigInstTabsEl) {
    if (liveRuns.length >= 2) {
      rigInstTabsEl.hidden = false;
      const rFrag = document.createDocumentFragment();
      for (const r of liveRuns) {
        const isActive = r.run_id === curId;
        const cached = buildSnapshotsByRunId.get(r.run_id);
        const lastSmp = cached?.samples?.length ? cached.samples[cached.samples.length - 1] : null;
        const cpuPct = lastSmp ? lastSmp.cpu_pct : r.last_cpu_pct;
        const geo = r.edge_colo || cached?.host?.edge_colo || shortColabHw(r);
        const b = document.createElement('button');
        b.type = 'button';
        b.role = 'tab';
        b.className = `rig-inst-tab${isActive ? ' active' : ''}`;
        b.setAttribute('aria-selected', isActive ? 'true' : 'false');
        b.title = `Switch active Colab telemetry strip to ${r.run_id} (${shortColabHw(r)} · ${shortColabGeo(r)})`;
        const dot = document.createElement('span');
        dot.className = 'dot streaming';
        b.append(dot, document.createTextNode(`${shortRunId(r.run_id)} ${geo}`));
        if (typeof cpuPct === 'number' && Number.isFinite(cpuPct)) {
          const sp = document.createElement('span');
          sp.className = 'rit-cpu';
          sp.textContent = `${Math.round(cpuPct)}%`;
          b.appendChild(sp);
        }
        b.addEventListener('click', () => selectBuildRun(r.run_id));
        rFrag.appendChild(b);
      }
      rigInstTabsEl.replaceChildren(rFrag);
    } else {
      rigInstTabsEl.hidden = true;
      rigInstTabsEl.replaceChildren();
    }
  }
}

function syncBuildRunSelector(build) {
  if (!buildRunSelectEl || !build || currentMode !== 'telemetry') return;
  const runs = Array.isArray(build.recent_runs) ? build.recent_runs : [];
  if (!runs.length) {
    buildRunSelectEl.hidden = true;
    lastBuildRunsSig = '';
    return;
  }
  buildRunSelectEl.hidden = false;
  const curId = selectedBuildRunId || build.run_id;
  // Skip tearing down all <option> nodes when run list metadata is unchanged (prevents FlatTreeChange style recalcs!)
  let sig = curId;
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    sig += `|${r.run_id}:${effectiveRunStatus(r)}:${r.sample_count ?? ''}`;
  }
  if (sig === lastBuildRunsSig) return;
  lastBuildRunsSig = sig;
  const frag = document.createDocumentFragment();
  for (const r of runs) {
    const opt = document.createElement('option');
    opt.value = r.run_id;
    const when = r.started_at ? fmtDateClock(r.started_at, false) : '';
    const smps = r.sample_count != null ? ` · ${r.sample_count}s` : '';
    const geo = r.edge_colo ? ` · ${r.edge_colo}` : '';
    opt.textContent = `${r.run_id} (${effectiveRunStatus(r).toUpperCase()}${geo}${smps} · ${when})`;
    if (r.run_id === curId) opt.selected = true;
    frag.appendChild(opt);
  }
  buildRunSelectEl.replaceChildren(frag);
}

function fmtDurationS(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '—';
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m < 60) return `${m}m ${String(s).padStart(2, '0')}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

function renderBuildModulesTable(build, fromHistorySelect = false) {
  if (!buildModulesBodyEl || !build) return;
  const rawMods = Array.isArray(build.modules) ? build.modules : [];
  const effBuildStatus = effectiveRunStatus(build);
  const isRunning = effBuildStatus === 'running';
  const stdAxioms = new Set(['propext', 'Classical.choice', 'Quot.sound']);

  // Compute chronological inter-module arrival delta (~dt) for non-profiled live lake builds
  const chrono = rawMods
    .map((m, idx) => ({ m, idx }))
    .sort((a, b) => (a.m.ts || 0) - (b.m.ts || 0) || (a.m.id || 0) - (b.m.id || 0) || a.idx - b.idx);
  const estDeltaByIdx = new Map();
  let prevTs = build.started_at || 0;
  for (const item of chrono) {
    const ts = item.m.ts || 0;
    if (!item.m.elapsed_ms && ts > 0 && prevTs > 0 && ts >= prevTs) {
      estDeltaByIdx.set(item.idx, Math.min(600000, ts - prevTs));
    }
    if (ts > 0) prevTs = ts;
  }

  let okCnt = 0;
  let failCnt = 0;
  let customAxCnt = 0;
  let profiledCnt = 0;
  for (const m of rawMods) {
    if (m.status === 'failed') failCnt++;
    else okCnt++;
    if (m.elapsed_ms > 0 || m.elab_ms > 0) profiledCnt++;
    const axList = Array.isArray(m.axioms) ? m.axioms : [];
    if (axList.some((a) => !stdAxioms.has(a))) customAxCnt++;
  }

  // Filter pills bar above module table
  if (buildModBarEl) {
    const bFrag = document.createDocumentFragment();
    const pills = document.createElement('div');
    pills.className = 'build-mod-pills';
    const defs = [
      ['all', `ALL (${rawMods.length})`],
      ['failed', `FAILED (${failCnt})`],
      ['custom_ax', `CUSTOM AX (${customAxCnt})`],
      ['slowest', profiledCnt ? 'SLOWEST (PROFILER)' : 'SLOWEST (ΔT)'],
    ];
    for (const [key, lbl] of defs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-xs' + (buildModFilter === key ? ' active' : '');
      b.textContent = lbl;
      b.addEventListener('click', () => {
        buildModFilter = key;
        renderBuildModulesTable(currentRenderedBuild || build, true);
      });
      pills.appendChild(b);
    }
    const summarySpan = document.createElement('span');
    summarySpan.textContent = profiledCnt
      ? `${okCnt} ok · ${failCnt} failed · ${profiledCnt} profiled`
      : `${okCnt} ok · ${failCnt} failed · showing arrival ~Δt (pass --profile for Lean elab/kernel breakdown)`;
    bFrag.append(pills, summarySpan);
    buildModBarEl.replaceChildren(bFrag);
  }

  let decorated = rawMods.map((m, idx) => ({
    m,
    idx,
    estMs: estDeltaByIdx.get(idx) || 0,
    hasCustomAx: Array.isArray(m.axioms) && m.axioms.some((a) => !stdAxioms.has(a)),
  }));

  if (buildModFilter === 'failed') {
    decorated = decorated.filter((x) => x.m.status === 'failed');
  } else if (buildModFilter === 'custom_ax') {
    decorated = decorated.filter((x) => x.hasCustomAx);
  }

  if (buildModFilter === 'slowest') {
    decorated.sort(
      (a, b) =>
        (b.m.elapsed_ms || b.estMs) - (a.m.elapsed_ms || a.estMs) ||
        (b.m.ts || b.m.id || 0) - (a.m.ts || a.m.id || 0)
    );
  } else {
    decorated.sort((a, b) => (b.m.ts || b.m.id || 0) - (a.m.ts || a.m.id || 0) || b.idx - a.idx);
  }

  const runKey = build.run_id || 'current';
  const isSameRun = !fromHistorySelect && seenBuildRunId === runKey;
  if (!isSameRun && !fromHistorySelect) {
    seenBuildRunId = runKey;
    seenBuildModKeys.clear();
    buildModFreshAt.clear();
  }
  const nowMs = performance.now();
  if (!fromHistorySelect) {
    for (const { m } of decorated) {
      const mk = `${runKey}:${m.module}`;
      const sig = `${m.status || 'ok'}:${m.elapsed_ms || 0}:${m.ts || m.id || 0}`;
      const prevSig = seenBuildModKeys.get(mk);
      if (isSameRun && prevSig !== sig) {
        buildModFreshAt.set(mk, nowMs);
      }
      seenBuildModKeys.set(mk, sig);
    }
    if (!isSameRun && isRunning && decorated.length) {
      buildModFreshAt.set(`${runKey}:${decorated[0].m.module}`, nowMs - 650);
    }
  }

  const mFrag = document.createDocumentFragment();
  if (!decorated.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 8;
    td.textContent = rawMods.length
      ? `No modules match filter "${buildModFilter}".`
      : 'No compiled module telemetry recorded yet.';
    tr.appendChild(td);
    mFrag.appendChild(tr);
  } else {
    for (const { m, estMs, hasCustomAx } of decorated) {
      const tr = document.createElement('tr');
      const mk = `${runKey}:${m.module}`;
      if (applyFreshGlow(tr, buildModFreshAt, mk, 'tr-fresh')) {
        if (m.status === 'ok') tr.classList.add('tr-fresh-pure');
        else if (m.status === 'failed') tr.classList.add('tr-fresh-ax');
      }
      const tdMod = document.createElement('td');
      tdMod.textContent = m.module;
      tdMod.title = m.ts ? `${m.module} · completed ${fmtClock(m.ts)}` : m.module;
      const tdPh = document.createElement('td');
      tdPh.textContent = m.ts
        ? `${(m.phase || 'compile').toUpperCase()} · ${fmtClock(m.ts)}`
        : (m.phase || 'compile').toUpperCase();
      const tdWall = document.createElement('td');
      tdWall.className = 'num';
      const parsedWallMs = !m.elapsed_ms ? builtWallByMod.get(m.module)?.ms || 0 : 0;
      const shownWallMs = m.elapsed_ms || parsedWallMs;
      if (shownWallMs > 0) {
        tdWall.textContent = shownWallMs >= 1000 ? `${(shownWallMs / 1000).toFixed(2)}s` : `${Math.round(shownWallMs)}ms`;
        if (parsedWallMs > 0) tdWall.title = 'Parsed from Lake Built duration in live feed';
      } else if (estMs > 0) {
        tdWall.textContent = `~${estMs >= 1000 ? `${(estMs / 1000).toFixed(1)}s` : `${Math.round(estMs)}ms`}`;
        tdWall.title = 'Arrival delta from previous module completion';
        tdWall.style.color = 'var(--ink-2)';
      } else {
        tdWall.textContent = '—';
      }
      const tdElab = document.createElement('td');
      tdElab.className = 'num';
      tdElab.textContent = m.elab_ms ? `${m.elab_ms.toFixed(0)}ms` : '—';
      const tdKern = document.createElement('td');
      tdKern.className = m.kernel_ms ? 'num c-pure' : 'num';
      tdKern.textContent = m.kernel_ms ? `${m.kernel_ms.toFixed(0)}ms` : '—';
      const tdHb = document.createElement('td');
      tdHb.className = 'num';
      tdHb.textContent = m.heartbeats ? fmtNum(m.heartbeats) : '—';
      const tdAx = document.createElement('td');
      const axList = Array.isArray(m.axioms) ? m.axioms : [];
      tdAx.className = axList.length ? (hasCustomAx ? 'ax-custom' : 'ax-ok') : '';
      tdAx.textContent = axList.length ? axList.join(', ') : 'standard/none';
      tdAx.title = tdAx.textContent;
      const tdSt = document.createElement('td');
      tdSt.className = m.status === 'ok' ? 'c-pure' : m.status === 'failed' ? 'c-ax' : 'c-live';
      tdSt.textContent = (m.status || 'ok').toUpperCase();
      tr.append(tdMod, tdPh, tdWall, tdElab, tdKern, tdHb, tdAx, tdSt);
      mFrag.appendChild(tr);
    }
  }
  buildModulesBodyEl.replaceChildren(mFrag);
}

function renderBuildTelemetry(build, fromHistorySelect = false) {
  if (!build) return;
  if (
    fromHistorySelect &&
    (!Array.isArray(build.recent_runs) || !build.recent_runs.length) &&
    Array.isArray(latestBuild?.recent_runs) &&
    latestBuild.recent_runs.length
  ) {
    build.recent_runs = latestBuild.recent_runs;
  }
  if (!build.total_runs && latestBuild?.total_runs) {
    build.total_runs = latestBuild.total_runs;
  }
  if (build.run_id && Array.isArray(build.samples)) {
    buildSnapshotsByRunId.set(build.run_id, build);
  }
  if (!fromHistorySelect) {
    latestBuild = build;
    syncIndexLivePresetChrome();
    if (!selectedBuildRunId && build.run_id) {
      const liveRuns = (Array.isArray(build.recent_runs) ? build.recent_runs : [])
        .filter((r) => effectiveRunStatus(r) === 'running')
        .sort((a, b) => (a.started_at || 0) - (b.started_at || 0));
      selectedBuildRunId = liveRuns.length ? liveRuns[0].run_id : build.run_id;
    }
    if (selectedBuildRunId && selectedBuildRunId !== build.run_id) {
      syncBuildInstanceTabs(build);
      syncBuildRunSelector(build);
      if (!currentRenderedBuild) {
        selectBuildRun(selectedBuildRunId);
      }
      return;
    }
  }
  currentRenderedBuild = build;
  if (Array.isArray(build.modules)) {
    let modAdded = false;
    for (const m of build.modules) {
      if (m?.module) {
        if (!colabByMod.has(m.module)) modAdded = true;
        colabByMod.set(m.module, m);
      }
    }
    syncIndexLivePresetChrome();
    if (colPreset === 'live') updateColumnHeaders();
    if (currentMode === 'index' && rows.length && (modAdded || colPreset === 'live' || colPreset === 'wide' || liveOnlyFilter || sortMode === 12 || sortMode === 13)) {
      if (liveOnlyFilter || sortMode === 12 || sortMode === 13) runSearch(false);
      else renderPool(true);
    }
  }

  const telVisible = currentMode === 'telemetry';
  const liveVisible = !livePaneEl.hidden;
  // Skip expensive DOM + 4-canvas sparkline rebuilds when neither #telemetry nor #live is visible!
  if (!telVisible && !liveVisible) return;

  syncBuildInstanceTabs(build);
  if (liveVisible) {
    renderCompactRigStrip(build, mainRigEls, 'COLAB');
  }
  if (!telVisible) return;

  syncBuildRunSelector(build);
  const h = build.host || {};
  const sm = build.summary || {};
  const samples = Array.isArray(build.samples) ? build.samples : [];
  const mods = Array.isArray(build.modules) ? build.modules : [];
  const runs = Array.isArray(build.recent_runs) ? build.recent_runs : [];
  const last = samples.length ? samples[samples.length - 1] : null;
  const first = samples.length ? samples[0] : null;
  const effBuildStatus = effectiveRunStatus(build);
  const isRunning = effBuildStatus === 'running';

  // Compute live derived build analytics from samples + modules + timestamps (works even mid-run before summary settles!)
  const startMs = build.started_at || (first?.ts || 0);
  const endMs = build.finished_at || build.updated_at || (last?.ts || 0);
  const derivedElapsedS = sm.elapsed_s
    ? Number(sm.elapsed_s)
    : startMs && endMs && endMs >= startMs
      ? (endMs - startMs) / 1000
      : samples.length
        ? samples.length * 0.5
        : 0;
  const cuPerHr = Number(sm.cu_per_hr || h.cu_per_hr || 0.26);
  const estCu = sm.cu_consumed != null ? Number(sm.cu_consumed) : (derivedElapsedS / 3600) * cuPerHr;
  const estUsd = sm.usd_consumed != null ? Number(sm.usd_consumed) : estCu * 0.1;

  let avgCpu = 0;
  let peakCpu = 0;
  let satSamples = 0;
  let avgRam = 0;
  let peakRam = 0;
  let peakLoad = 0;
  let peakDiskR = 0;
  let peakDiskW = 0;
  let peakNetRx = 0;
  let peakNetTx = 0;
  let peakIo = 0;
  let totalDiskMb = 0;
  let totalNetMb = 0;
  const ramCap = last?.ram_total_gb || h.ram_total_gb || 51;

  const cpuSeries = samples.length ? new Float64Array(samples.length) : null;
  const ramSeries = samples.length ? new Float64Array(samples.length) : null;
  const diskIoSeries = samples.length ? new Float64Array(samples.length) : null;
  const netIoSeries = samples.length ? new Float64Array(samples.length) : null;

  if (samples.length) {
    let sumCpu = 0;
    let sumRam = 0;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const dtS = i > 0 && s.ts && samples[i - 1].ts ? Math.min(5, Math.max(0.1, (s.ts - samples[i - 1].ts) / 1000)) : 0.5;
      const cpu = s.cpu_pct || 0;
      const ram = s.ram_used_gb || 0;
      cpuSeries[i] = cpu;
      ramSeries[i] = ram;
      sumCpu += cpu;
      if (cpu > peakCpu) peakCpu = cpu;
      if (cpu >= 80) satSamples++;
      sumRam += ram;
      if (ram > peakRam) peakRam = ram;
      if ((s.load1 || 0) > peakLoad) peakLoad = s.load1 || 0;
      const dr = s.disk_r_mbs || 0;
      const dw = s.disk_w_mbs || 0;
      const nr = s.net_rx_mbs || 0;
      const nt = s.net_tx_mbs || 0;
      const dTot = dr + dw;
      const nTot = nr + nt;
      diskIoSeries[i] = dTot;
      netIoSeries[i] = nTot;
      if (dTot + nTot > peakIo) peakIo = dTot + nTot;
      if (dr > peakDiskR) peakDiskR = dr;
      if (dw > peakDiskW) peakDiskW = dw;
      if (nr > peakNetRx) peakNetRx = nr;
      if (nt > peakNetTx) peakNetTx = nt;
      totalDiskMb += dTot * dtS;
      totalNetMb += nTot * dtS;
    }
    avgCpu = sumCpu / samples.length;
    avgRam = sumRam / samples.length;
  }

  const okMods = mods.filter((m) => m.status !== 'failed').length;
  const failMods = mods.length - okMods;
  const modPerMin = derivedElapsedS > 5 && mods.length ? (mods.length / (derivedElapsedS / 60)) : 0;
  const stdAxioms = new Set(['propext', 'Classical.choice', 'Quot.sound']);
  const customAxMods = mods.filter((m) => Array.isArray(m.axioms) && m.axioms.some((a) => !stdAxioms.has(a))).length;

  // 2. Full TELEMETRY tab panel
  if (buildRunBadgeEl) {
    const badgeParts = [
      build.run_id,
      effBuildStatus.toUpperCase(),
      derivedElapsedS > 0 ? fmtDurationS(derivedElapsedS) : '',
      estCu > 0 ? `${estCu.toFixed(4)} CU ($${estUsd.toFixed(4)})` : '',
    ].filter(Boolean);
    buildRunBadgeEl.textContent = badgeParts.join(' · ');
  }

  if (samples.length) {
    spCpuValEl.textContent = `now ${last.cpu_pct.toFixed(1)}% · avg ${avgCpu.toFixed(0)}% · peak ${peakCpu.toFixed(0)}% · load ${last.load1.toFixed(2)}`;
    spRamValEl.textContent = `now ${last.ram_used_gb.toFixed(2)}/${ramCap.toFixed(1)} GB · peak ${peakRam.toFixed(2)} GB`;
    spIoValEl.textContent = `disk ${(last.disk_r_mbs + last.disk_w_mbs).toFixed(1)} · net ${(last.net_rx_mbs + last.net_tx_mbs).toFixed(1)} · peak ${peakIo.toFixed(1)} MB/s`;

    drawSparkline(buildSparkCpuEl, [{ vals: cpuSeries, color: '#38bdf8' }], 100, isRunning);
    drawSparkline(buildSparkRamEl, [{ vals: ramSeries, color: '#34d399' }], ramCap, isRunning);
    drawSparkline(
      buildSparkIoEl,
      [
        { vals: diskIoSeries, color: '#fbbf24' },
        { vals: netIoSeries, color: '#38bdf8' },
      ],
      0,
      isRunning
    );
  }

  // 2a. Directly build-relevant Live Build Analytics Strip
  if (buildAnalyticsStripEl) {
    const runOk = runs.filter((r) => { const st = effectiveRunStatus(r); return st === 'ok' || st === 'done' || st === 'completed'; }).length;
    const runRun = runs.filter((r) => effectiveRunStatus(r) === 'running').length;
    const runStalled = runs.filter((r) => effectiveRunStatus(r) === 'stalled').length;
    const runFail = runs.filter((r) => { const st = effectiveRunStatus(r); return st === 'failed' || st === 'error'; }).length;
    const satPct = samples.length ? Math.round((100 * satSamples) / samples.length) : 0;
    const ramHeadroom = Math.max(0, ramCap - peakRam);
    const ramPeakPct = ramCap > 0 ? Math.round((100 * peakRam) / ramCap) : 0;
    const kpis = [
      [
        'COMPILE VELOCITY',
        mods.length ? `${fmtNum(mods.length)} mods (${modPerMin ? `${modPerMin.toFixed(1)}/m` : 'live'})` : 'Awaiting modules',
        `${okMods} ok · ${failMods} failed · ${fmtDurationS(derivedElapsedS)}`,
        failMods > 0 ? 'c-ax' : 'c-pure',
      ],
      [
        'CPU SATURATION',
        samples.length ? `${avgCpu.toFixed(0)}% avg · ${satPct}% ≥80%` : '—',
        samples.length ? `peak ${peakCpu.toFixed(0)}% · max load ${peakLoad.toFixed(2)} / ${h.cpu_cores || 8}c` : 'no samples',
        'c-live',
      ],
      [
        'MEMORY HEADROOM',
        samples.length ? `peak ${peakRam.toFixed(1)} / ${ramCap.toFixed(0)} GB (${ramPeakPct}%)` : '—',
        samples.length ? `avg ${avgRam.toFixed(1)} GB · ${ramHeadroom.toFixed(1)} GB OOM margin` : 'no samples',
        ramPeakPct >= 85 ? 'c-sorry' : 'c-pure',
      ],
      [
        'DISK & NET VOLUME',
        samples.length ? `${totalDiskMb >= 1024 ? `${(totalDiskMb / 1024).toFixed(2)} GB` : `${totalDiskMb.toFixed(0)} MB`} disk` : '—',
        samples.length ? `${totalNetMb.toFixed(1)} MB net · peak R${peakDiskR.toFixed(1)}/W${peakDiskW.toFixed(1)} MB/s` : 'no samples',
        'c-sorry',
      ],
      [
        'ESTIMATED CU BURN',
        derivedElapsedS > 0 ? `${estCu.toFixed(4)} CU (~$${estUsd.toFixed(4)})` : `${cuPerHr} CU/hr`,
        `${cuPerHr} CU/hr · ${samples.length} samples (${startMs ? fmtClock(startMs) : '—'})`,
        '',
      ],
      [
        'RUN FLEET & AXIOMS',
        runs.length
          ? `${runs.length} runs: ${runOk} ok · ${runRun} live${runStalled ? ` · ${runStalled} stalled` : ''} · ${runFail} fail`
          : effBuildStatus,
        customAxMods > 0 ? `${customAxMods} modules w/ custom axioms` : `0 custom axioms flagged in run`,
        customAxMods > 0 ? 'c-ax' : 'c-pure',
      ],
    ];
    const kFrag = document.createDocumentFragment();
    for (const [k, v, s, cls] of kpis) {
      const box = document.createElement('div');
      box.className = 'build-kpi';
      const ek = document.createElement('span');
      ek.className = 'bk';
      ek.textContent = k;
      const ev = document.createElement('span');
      ev.className = cls ? `bv ${cls}` : 'bv';
      ev.textContent = v;
      const es = document.createElement('span');
      es.className = 'bs';
      es.textContent = s;
      box.append(ek, ev, es);
      kFrag.appendChild(box);
    }
    buildAnalyticsStripEl.replaceChildren(kFrag);
  }

  if (buildSpecGridEl) {
    const diskRateStr = h.disk_read_mbs || h.disk_write_mbs
      ? `R ${h.disk_read_mbs || '—'} / W ${h.disk_write_mbs || '—'} MB/s`
      : samples.length
        ? `peak R ${peakDiskR.toFixed(1)} / W ${peakDiskW.toFixed(1)} MB/s`
        : '—';
    const cacheStr = sm.cache_status
      ? `${sm.cache_status} (${sm.cache_elapsed_s ?? '—'}s · ${sm.cache_mbps ?? '—'} MB/s)`
      : isRunning
        ? 'live stream (in progress)'
        : 'completed';
    const headSha = (sm.head_sha || meta?.head_sha || '').slice(0, 10);
    const exitLbl = sm.exit_code != null ? `exit ${sm.exit_code}` : isRunning ? 'RUNNING' : 'exit 0';
    const specSig = `${build.run_id || ''}|${effBuildStatus}|${exitLbl}|${headSha}|${build.target || ''}|${h.machine_type || ''}|${h.edge_colo || ''}|${cacheStr}|${Math.floor(samples.length / 20)}`;
    if (fromHistorySelect || specSig !== lastBuildSpecRenderSig) {
      lastBuildSpecRenderSig = specSig;
      const specs = [
        ['GOOGLE COLAB TIER / MACHINE', `${h.provider || 'Google Colab'} · ${h.runtime_tier || 'CPU High-RAM'} · ${h.machine_type || '—'}`],
        ['CPU MODEL / ARCH / CORES', `${h.cpu_model || '—'} (${h.cpu_arch || 'x86_64'}, ${h.cpu_cores || '—'}vCPU @ ${h.cpu_mhz || '—'} MHz · ${h.cpu_cache || '—'})`],
        ['RAM / SWAP / ACCELERATOR', `${h.ram_total_gb || '—'} GB RAM (${h.ram_avail_gb || '—'} GB avail) · Swap ${h.swap_total_gb ?? 0} GB · ${h.accelerator || 'None (CPU High-RAM)'}`],
        ['DISK / FS / THROUGHPUT', `${h.disk_fs || '—'} · ${h.disk_free_gb || '—'}/${h.disk_total_gb || '—'} GB free · ${diskRateStr}`],
        ['OS / KERNEL / LEAN 4', `${h.distro || 'Ubuntu'} · ${h.kernel || '—'} · ${h.lean_version || 'lean4'}`],
        ['GCP ZONE / ASN / EGRESS', `${h.gcp_zone || h.gcp_region || '—'} (${h.country || '—'}) · ${h.asn || '—'} ${h.as_org || ''} · CF ${h.edge_colo || '—'}${h.egress_rtt_ms != null ? ` · ${h.egress_rtt_ms}ms / ${h.egress_mbps ?? '—'} Mbps` : ''}`],
        ['LAKE CACHE & CU RATE', `${cacheStr} · ${cuPerHr} CU/hr · ${samples.length} samples`],
      ];
      const frag = document.createDocumentFragment();
      for (const [k, v] of specs) {
        const cell = document.createElement('div');
        cell.className = 'build-spec-cell';
        const ek = document.createElement('span');
        ek.className = 'sk';
        ek.textContent = k;
        const ev = document.createElement('span');
        ev.className = 'sv';
        ev.textContent = v;
        cell.append(ek, ev);
        frag.appendChild(cell);
      }
      // Dedicated unclipped BUILD TARGET / HEAD cell spanning nicely with wrapped target chips
      const tgtCell = document.createElement('div');
      tgtCell.className = 'build-spec-cell is-wide';
      const tK = document.createElement('span');
      tK.className = 'sk';
      tK.textContent = `BUILD TARGETS · HEAD ${headSha || '—'} · ${exitLbl}`;
      const chips = document.createElement('div');
      chips.className = 'build-target-chips';
      const rawTargets = String(build.target || 'PhysProof')
        .split(/\s*\+\s*|\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      for (const tg of rawTargets) {
        const ch = document.createElement('span');
        ch.className = 'build-target-chip';
        ch.textContent = tg;
        chips.appendChild(ch);
      }
      tgtCell.append(tK, chips);
      frag.appendChild(tgtCell);
      buildSpecGridEl.replaceChildren(frag);
    }
  }

  const lastMod = mods.length ? mods[mods.length - 1] : null;
  const modSig = `${build.run_id || ''}|${buildModFilter}|${mods.length}|${lastMod ? `${lastMod.module}:${lastMod.status}:${lastMod.elapsed_ms || 0}:${lastMod.ts || lastMod.id || 0}` : ''}|${effBuildStatus}`;
  if (fromHistorySelect || modSig !== lastBuildModRenderSig) {
    lastBuildModRenderSig = modSig;
    renderBuildModulesTable(build, fromHistorySelect);
  }

  if (buildProfilerTopEl) {
    const top = Array.isArray(sm.profiler_top) ? sm.profiler_top : [];
    const profSig = `${build.run_id || ''}|${top.length}|${top[0]?.item || ''}:${top[0]?.ms || ''}`;
    if (fromHistorySelect || profSig !== lastBuildProfRenderSig) {
      lastBuildProfRenderSig = profSig;
      const pFrag = document.createDocumentFragment();
      if (top.length) {
        const lbl = document.createElement('span');
        lbl.textContent = 'LEAN PROFILER HOTSPOTS:';
        pFrag.appendChild(lbl);
        for (const item of top.slice(0, 10)) {
          const chip = document.createElement('span');
          chip.className = 'prof-chip';
          const st = document.createElement('strong');
          st.textContent = `${Number(item.ms).toFixed(1)}ms `;
          chip.append(st, document.createTextNode(item.item));
          pFrag.appendChild(chip);
        }
      }
      buildProfilerTopEl.replaceChildren(pFrag);
    }
  }
}

function syncNavState() {
  const compact = isCompactViewport();
  const liveOpen = !livePaneEl.hidden;
  const kernelOpen = !kernelDrawerEl.hidden;
  const isIndexMode = currentMode === 'index';
  const mobileOverlayOpen = compact && (liveOpen || kernelOpen);

  // On compact viewports, hide index HUD/search chrome while LIVE or VERIFY overlays fill workspace
  const showIndexChrome = isIndexMode && !mobileOverlayOpen;
  hudEl.hidden = !showIndexChrome;
  controlsEl.hidden = !showIndexChrome;
  watchAreasEl.style.display = showIndexChrome ? '' : 'none';

  const showBaseTabs = !mobileOverlayOpen;
  const isIndex = showBaseTabs && isIndexMode;
  const isGraph = showBaseTabs && currentMode === 'graph';
  const isTel = showBaseTabs && currentMode === 'telemetry';
  const isRiscv = showBaseTabs && currentMode === 'riscv';
  const isSoc = showBaseTabs && currentMode === 'soc';
  const isJournal = showBaseTabs && currentMode === 'journal';
  const isControl = showBaseTabs && currentMode === 'control';

  tabIndexBtn.classList.toggle('active', isIndex);
  tabIndexBtn.setAttribute('aria-selected', isIndex ? 'true' : 'false');
  tabGraphBtn.classList.toggle('active', isGraph);
  tabGraphBtn.setAttribute('aria-selected', isGraph ? 'true' : 'false');
  tabTelBtn.classList.toggle('active', isTel);
  tabTelBtn.setAttribute('aria-selected', isTel ? 'true' : 'false');
  tabRiscvBtn.classList.toggle('active', isRiscv);
  tabRiscvBtn.setAttribute('aria-selected', isRiscv ? 'true' : 'false');
  if (tabSocBtn) {
    tabSocBtn.classList.toggle('active', isSoc);
    tabSocBtn.setAttribute('aria-selected', isSoc ? 'true' : 'false');
  }
  if (tabJournalBtn) {
    tabJournalBtn.classList.toggle('active', isJournal);
    tabJournalBtn.setAttribute('aria-selected', isJournal ? 'true' : 'false');
  }
  if (tabControlBtn) {
    tabControlBtn.classList.toggle('active', isControl);
    tabControlBtn.setAttribute('aria-selected', isControl ? 'true' : 'false');
  }

  liveToggleBtn.classList.toggle('active', liveOpen);
  liveToggleBtn.setAttribute('aria-pressed', liveOpen ? 'true' : 'false');
  liveToggleBtn.setAttribute('aria-selected', liveOpen ? 'true' : 'false');
  if (rvLiveToggleBtn) rvLiveToggleBtn.classList.toggle('active', liveOpen);

  verifyToggleBtn.setAttribute('aria-pressed', kernelOpen ? 'true' : 'false');
}

function toggleLive(forceState, forceMode = null) {
  const next = typeof forceState === 'boolean' ? forceState : livePaneEl.hidden;
  if (next && currentMode === 'telemetry') switchView('index');
  if (next && !kernelDrawerEl.hidden) ensureKernelDrawer(false);
  if (next && isCompactViewport()) closeModuleDossier();
  livePaneEl.hidden = !next;
  if (next) {
    if (forceMode) setLiveMode(forceMode);
    else syncLiveConnections();
    if (latestBuild) renderBuildTelemetry(latestBuild, false);
    if (latestLeanOsBuild) renderCompactRigStrip(latestLeanOsBuild, leanOsRigEls, 'LEAN-OS');
    mainLiveRoom.refreshView();
    leanOsLiveRoom.refreshView();
    socLiveRoom.refreshView();
    if (currentMode === 'index' && location.hash !== '#live') history.replaceState(null, '', '#live');
  } else {
    syncLiveConnections();
    if (location.hash === '#live' || location.hash === '#live-lean-os' || location.hash === '#live-physproof' || location.hash === '#live-soc') {
      history.replaceState(null, '', '/');
    }
  }
  syncNavState();
}

// ============================================================================
// CHANNEL 2: FOREVER CLOUDFLARE & BROWSER TELEMETRY (wss://physproof.thisness.us/?ch=telemetry)
// Zero truncation: backed by bare-metal log.wasm + full day-1 SQLite/R2 cursor hydration
// ============================================================================
const TEL_KIND_NUM = { boot: 0, resize: 1, gpu: 2, vitals: 3, heartbeat: 4, leave: 5, agent_req: 6 };
const TEL_ROW_H = 24;

let telWs = null;
let telReconnectTimer = null;
let sessionsMap = new Map();
let selectedSid = null;
let totalTelEvents = 0;
let firstTelTs = 0;
let firstTelSeq = 0;
let earliestTelSeqLoaded = 0;
let telLogStore = null;
let telLogLoading = false;
let telFallbackEvents = [];
let telFallbackSeqSet = new Set();
let telMatchedIndices = [];
let telSearchQuery = '';
let telHydrating = false;
let telHydratedAll = false;
let telHasMoreSessions = false;
let telSessionsHydrated = false;
let telRenderScheduled = false;
let telPinnedTop = true;
let telUnseenLive = 0;
let telDidInitialGlow = false;
let telCohort = 'human'; // 'human' | 'agents' | 'bots' | 'all'
let telCohortUserPicked = false;
let lastTelSnapshot = null;
const telFreshAt = new Map();
const sessionFreshAt = new Map();

const AGENT_UA_RE = /Claude-User|ClaudeCode|ClaudeBot|Claude-SearchBot|Claude-Web|anthropic-ai|ChatGPT-User|OpenAI-Operator|OAI-SearchBot|GPTBot|Google-Agent|Google-Extended|Google-NotebookLM|Google-GeminiNotebook|Google-CloudVertexBot|Antigravity|Perplexity-User|PerplexityBot|MistralAI-User|MistralAI-Training|Amzn-User|Amazonbot|Kimi-User|KimiBot|meta-externalfetcher|meta-externalagent|Applebot-Extended|DuckAssistBot|FirecrawlAgent|FireCrawl|ModelContextProtocol|MCP-Client|BrowserUse|Stagehand|Skyvern|GrokBot|DeepSeek|ExaBot|Tavily|Jina|cohere-ai|Bytespider|CCBot|Diffbot/i;
const BOT_UA_RE = /(?:HeadlessChrome|Playwright|Puppeteer|Selenium|googlebot|bingbot|yandexbot|crawler|spider|lighthouse|pagespeed|curl\/|wget\/|python-requests|python-httpx|\bbot\b)/i;
const BOT_GPU_RE = /SwiftShader|llvmpipe|Mesa OffScreen|Microsoft Basic Render Driver/i;
const BOT_CLOUD_ORG_RE = /COLLYER QUAY|ACEVILLE|Tencent|Meta Platforms|Amazon Data Services|DigitalOcean|Hetzner|OVH|Linode|Alibaba|ByteDance|Huawei Cloud|Google Cloud|Oracle Cloud|Vultr|Choopa/i;

function getSessionActorClass(s) {
  if (!s) return 'human';
  if (s.actor_class === 'agent' || s.actor_class === 'bot' || s.actor_class === 'human') {
    return s.actor_class;
  }
  const c = s.detail?.client || {};
  const e = s.detail?.edge || {};
  const ua = String(c.ua || e.rawUa || '');
  const browser = String(s.browser || c.browser || '');
  if (
    AGENT_UA_RE.test(browser) ||
    AGENT_UA_RE.test(ua) ||
    Boolean(e.signatureAgent || e.hasWebBotAuth || e.mcpProtocol) ||
    /\btext\/markdown\b/i.test(String(e.accept || ''))
  ) {
    return 'agent';
  }
  if (typeof s.is_bot === 'boolean') return s.is_bot ? 'bot' : 'human';
  if (BOT_UA_RE.test(browser) || BOT_UA_RE.test(ua)) return 'bot';
  const gpu = String(s.gpu_summary || c.glRenderer || '');
  if (BOT_GPU_RE.test(gpu)) return 'bot';
  const asOrg = String(e.asOrg || '');
  if ((!s.webgpu || gpu === 'none' || gpu === '') && asOrg && BOT_CLOUD_ORG_RE.test(asOrg)) {
    return 'bot';
  }
  return 'human';
}

function isBotSession(s) {
  return getSessionActorClass(s) !== 'human';
}

function syncTelCohortUi(effectiveCohort, humanCount, agentCount, genericBotCount, allCount) {
  const isHuman = effectiveCohort === 'human';
  const isAgents = effectiveCohort === 'agents';
  const isBots = effectiveCohort === 'bots';
  const isAll = effectiveCohort === 'all';
  if (telCohortHumanBtn) {
    telCohortHumanBtn.classList.toggle('active', isHuman);
    telCohortHumanBtn.setAttribute('aria-pressed', isHuman ? 'true' : 'false');
    telCohortHumanBtn.textContent = humanCount > 0 ? `HUMAN (${fmtNum(humanCount)})` : 'HUMAN';
  }
  if (telCohortAgentsBtn) {
    telCohortAgentsBtn.classList.toggle('active', isAgents);
    telCohortAgentsBtn.setAttribute('aria-pressed', isAgents ? 'true' : 'false');
    telCohortAgentsBtn.textContent = agentCount > 0 ? `AGENTS (${fmtNum(agentCount)})` : 'AGENTS';
  }
  if (telCohortBotsBtn) {
    telCohortBotsBtn.classList.toggle('active', isBots);
    telCohortBotsBtn.setAttribute('aria-pressed', isBots ? 'true' : 'false');
    telCohortBotsBtn.textContent = genericBotCount > 0 ? `BOTS (${fmtNum(genericBotCount)})` : 'BOTS';
  }
  if (telCohortAllBtn) {
    telCohortAllBtn.classList.toggle('active', isAll);
    telCohortAllBtn.setAttribute('aria-pressed', isAll ? 'true' : 'false');
    telCohortAllBtn.textContent = allCount > 0 ? `ALL (${fmtNum(allCount)})` : 'ALL';
  }
  if (telBotBadgeEl) {
    if (isHuman) {
      telBotBadgeEl.textContent = `${fmtNum(agentCount)} agent · ${fmtNum(genericBotCount)} bot filtered`;
    } else if (isAgents) {
      telBotBadgeEl.textContent = `${fmtNum(agentCount)} AI agent${agentCount === 1 ? '' : 's'} · ${fmtNum(allCount)} total`;
    } else if (isBots) {
      telBotBadgeEl.textContent = `${fmtNum(genericBotCount)} automated bot${genericBotCount === 1 ? '' : 's'} · ${fmtNum(allCount)} total`;
    } else {
      telBotBadgeEl.textContent = `${fmtNum(allCount)} total · ${fmtNum(agentCount)} agent · ${fmtNum(genericBotCount)} bot`;
    }
    telBotBadgeEl.title = `${fmtNum(humanCount)} human · ${fmtNum(agentCount)} AI agent · ${fmtNum(genericBotCount)} automated/headless bot sessions`;
  }
}

function renderAgentRadar(allArr, humanCount, agentCount, botCount, allCount, agentBreakPairs) {
  const denom = Math.max(1, humanCount + agentCount + botCount);
  const hPct = Math.round((100 * humanCount) / denom);
  const aPct = Math.round((100 * agentCount) / denom);
  const bPct = Math.max(0, 100 - hPct - aPct);
  const rmH = el('rm-human');
  const rmA = el('rm-agent');
  const rmB = el('rm-bot');
  if (rmH) rmH.style.width = `${hPct}%`;
  if (rmA) rmA.style.width = `${aPct}%`;
  if (rmB) rmB.style.width = `${bPct}%`;

  if (radarMixPillEl) {
    radarMixPillEl.textContent = `${fmtNum(agentCount)} AI AGENT${agentCount === 1 ? '' : 'S'} · ${fmtNum(botCount)} BOT${botCount === 1 ? '' : 'S'}`;
  }
  if (radarMixLegendEl) {
    radarMixLegendEl.textContent = `${fmtNum(humanCount)} human (${hPct}%) · ${fmtNum(agentCount)} AI agents (${aPct}%) · ${fmtNum(botCount)} bots (${bPct}%)`;
  }

  const nonHuman = allArr.filter((s) => getSessionActorClass(s) !== 'human');

  if (radarChipsEl) {
    const cFrag = document.createDocumentFragment();
    const pairs = Array.isArray(agentBreakPairs) && agentBreakPairs.length
      ? agentBreakPairs
      : (() => {
          const m = new Map();
          for (const s of nonHuman) {
            if (getSessionActorClass(s) !== 'agent') continue;
            const lbl = s.agent_name
              ? s.agent_vendor
                ? `${s.agent_name} (${s.agent_vendor})`
                : s.agent_name
              : s.browser || 'AI Agent';
            m.set(lbl, (m.get(lbl) || 0) + 1);
          }
          return [...m.entries()].sort((a, b) => b[1] - a[1]);
        })();

    for (const [lbl, cnt] of pairs.slice(0, 10)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'radar-chip';
      btn.title = `Inspect ${lbl} sessions in AGENTS cohort`;
      const nameSpan = document.createElement('span');
      nameSpan.textContent = lbl;
      const cntSpan = document.createElement('span');
      cntSpan.className = 'radar-chip-cnt';
      cntSpan.textContent = fmtNum(cnt);
      btn.append(nameSpan, cntSpan);
      btn.addEventListener('click', () => {
        telCohort = 'agents';
        telCohortUserPicked = true;
        const match = nonHuman.find((s) => {
          const sLbl = s.agent_name
            ? s.agent_vendor
              ? `${s.agent_name} (${s.agent_vendor})`
              : s.agent_name
            : s.browser || '';
          return sLbl === lbl || (s.agent_name && lbl.startsWith(s.agent_name));
        });
        if (match) selectedSid = match.sid;
        renderTelemetryTables();
      });
      cFrag.appendChild(btn);
    }
    if (botCount > 0) {
      const bBtn = document.createElement('button');
      bBtn.type = 'button';
      bBtn.className = 'radar-chip is-bot-chip';
      bBtn.title = 'Inspect automated/headless bot & scraper sessions';
      const bn = document.createElement('span');
      bn.textContent = 'Automated / Headless Bots';
      const bc = document.createElement('span');
      bc.className = 'radar-chip-cnt';
      bc.textContent = fmtNum(botCount);
      bBtn.append(bn, bc);
      bBtn.addEventListener('click', () => {
        telCohort = 'bots';
        telCohortUserPicked = true;
        renderTelemetryTables();
      });
      cFrag.appendChild(bBtn);
    }
    if (!cFrag.childNodes.length) {
      const empty = document.createElement('span');
      empty.className = 'pill pill-muted';
      empty.textContent = 'Listening for AI agents & bots (try curl -H "Accept: text/markdown" https://physproof.thisness.us/ or /mcp)';
      cFrag.appendChild(empty);
    }
    radarChipsEl.replaceChildren(cFrag);
  }

  if (radarRecentBodyEl) {
    const rFrag = document.createDocumentFragment();
    const recent = nonHuman.slice(0, 6);
    if (!recent.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 7;
      td.textContent = 'No AI agent or bot sessions recorded yet.';
      tr.appendChild(td);
      rFrag.appendChild(tr);
    } else {
      for (const s of recent) {
        const cls = getSessionActorClass(s);
        const isAg = cls === 'agent';
        const tr = document.createElement('tr');
        if (s.sid === selectedSid) tr.classList.add('selected');
        if (isAg) tr.classList.add('is-agent-row');
        else tr.classList.add('is-bot-row');
        tr.addEventListener('click', () => {
          selectedSid = s.sid;
          telCohort = isAg ? 'agents' : 'bots';
          telCohortUserPicked = true;
          renderTelemetryTables();
          renderInspector(s);
        });

        const tdCls = document.createElement('td');
        const pill = document.createElement('span');
        pill.className = isAg
          ? s.agent_verified
            ? 'badge badge-agent badge-agent-verified'
            : 'badge badge-agent'
          : 'badge badge-bot';
        pill.textContent = isAg ? (s.agent_verified ? 'AGENT ✓' : 'AGENT') : 'BOT';
        tdCls.appendChild(pill);

        const tdId = document.createElement('td');
        tdId.textContent = isAg ? s.agent_name || s.browser || 'AI Agent' : s.browser || 'Automated Bot';

        const tdKind = document.createElement('td');
        tdKind.textContent = isAg
          ? [s.agent_kind || 'ai-agent', s.agent_vendor || ''].filter(Boolean).join(' · ')
          : s.detail?.edge?.asOrg || s.gpu_summary || 'headless';

        const eps = Array.isArray(s.endpoints) && s.endpoints.length
          ? s.endpoints
          : Array.isArray(s.detail?.client?.endpoints) && s.detail.client.endpoints.length
            ? s.detail.client.endpoints
            : [s.path || '/'];
        const tdEp = document.createElement('td');
        tdEp.textContent = eps.length > 2 ? `${eps.slice(0, 2).join(', ')} (+${eps.length - 2})` : eps.join(', ');
        tdEp.title = eps.join(', ');

        const sigs = Array.isArray(s.agent_signals) && s.agent_signals.length
          ? s.agent_signals.slice(0, 3).join(' · ')
          : s.detail?.edge?.mcpProtocol
            ? `mcp:${s.detail.edge.mcpProtocol}`
            : s.gpu_summary || 'heuristic';
        const tdSig = document.createElement('td');
        tdSig.className = 'radar-sig-cell';
        tdSig.textContent = sigs;
        tdSig.title = Array.isArray(s.agent_signals) ? s.agent_signals.join(' · ') : sigs;

        const tdEdge = document.createElement('td');
        tdEdge.textContent = `${s.colo || '—'} · ${s.country || '—'} · ${s.http_proto || 'HTTP'}`;

        const tdSeen = document.createElement('td');
        tdSeen.className = 'num';
        tdSeen.textContent = s.live ? `LIVE · ${fmtAgo(s.last_seen)}` : fmtAgo(s.last_seen);

        tr.append(tdCls, tdId, tdKind, tdEp, tdSig, tdEdge, tdSeen);
        rFrag.appendChild(tr);
      }
    }
    radarRecentBodyEl.replaceChildren(rFrag);
  }
}

function syncTelJumpChrome() {
  if (!telJumpLiveBtn) return;
  telJumpLiveBtn.textContent = telUnseenLive > 0 ? `↑ LIVE (+${telUnseenLive})` : '↑ LIVE';
  telJumpLiveBtn.classList.toggle('is-unread', telUnseenLive > 0);
}

const telVSpacer = document.createElement('div');
telVSpacer.className = 'vlog-spacer';
const telVWin = document.createElement('div');
telVWin.className = 'vlog-window';
telVSpacer.appendChild(telVWin);
if (evStreamEl) evStreamEl.replaceChildren(telVSpacer);

function updateSelfVp() {
  const dpr = +(window.devicePixelRatio || 1).toFixed(2);
  selfVpEl.textContent = `this window: ${window.innerWidth}×${window.innerHeight} @${dpr}x (${Math.round(window.innerWidth * dpr)}×${Math.round(window.innerHeight * dpr)}px)`;
}

function updateTelSinceLabel() {
  if (!telSinceEl) return;
  const loaded = telLogStore ? telLogStore.count() : telFallbackEvents.length;
  const total = Math.max(totalTelEvents, loaded);
  const since = firstTelTs ? `${fmtLocalYmdHm(firstTelTs)} ${getLocalTzShort()}` : 'beginning';
  if (telHydrating && loaded < total) {
    telSinceEl.textContent = `(syncing ${fmtNum(loaded)}/${fmtNum(total)} since ${since}…)`;
  } else if (!telHydratedAll && loaded < total) {
    telSinceEl.textContent = `(loaded ${fmtNum(loaded)}/${fmtNum(total)} since ${since} · scroll/search for #1)`;
  } else {
    telSinceEl.textContent = `(forever · ${fmtNum(loaded)} logged since ${since})`;
  }
}

let telHydrateAbort = null;
let telHydratePromise = null;
let telTargetPages = 0;
let telTablesTimer = null;
let telTablesDirty = false;
let telEventsTimer = null;
let telEventsDirty = false;

function scheduleTelemetryTablesRender() {
  telTablesDirty = true;
  if (currentMode !== 'telemetry' || !isPageVisible()) return;
  if (telTablesTimer) return;
  telTablesTimer = setTimeout(() => {
    telTablesTimer = null;
    if (currentMode === 'telemetry' && isPageVisible()) {
      requestAnimationFrame(() => {
        if (currentMode === 'telemetry' && isPageVisible()) {
          telTablesDirty = false;
          renderTelemetryTables();
        }
      });
    }
  }, 250);
}

function scheduleTelEventsRender() {
  telEventsDirty = true;
  if (currentMode !== 'telemetry' || !isPageVisible()) return;
  if (telEventsTimer) return;
  telEventsTimer = setTimeout(() => {
    telEventsTimer = null;
    if (currentMode === 'telemetry' && isPageVisible()) {
      requestAnimationFrame(() => {
        if (currentMode === 'telemetry' && isPageVisible()) {
          telEventsDirty = false;
          renderTelEvents();
        }
      });
    }
  }, 120);
}

function telEventSearchText(ev, seq) {
  return `#${seq} ${ev.kind || ''} ${ev.source || 'live'} ${ev.sid || ''} ${ev.colo || ''} ${ev.browser || ''} ${ev.summary || ''}`;
}

function ingestTelEvent(ev) {
  if (!ev) return false;
  const seq = Number(ev.seq) || 0;
  if (seq > 0 && (earliestTelSeqLoaded === 0 || seq < earliestTelSeqLoaded)) earliestTelSeqLoaded = seq;
  if (ev.ts > 0 && (firstTelTs === 0 || ev.ts < firstTelTs)) firstTelTs = ev.ts;
  const searchStr = telEventSearchText(ev, seq);
  if (telLogStore) {
    return telLogStore.push(seq, ev.ts || 0, TEL_KIND_NUM[ev.kind] ?? 0, ev.source === 'ae_backfill' ? 1 : 0, searchStr, ev);
  }
  if (seq > 0 && telFallbackSeqSet.has(seq)) return false;
  if (seq > 0) telFallbackSeqSet.add(seq);
  telFallbackEvents.push(ev);
  return true;
}

function ingestTelBatch(evs) {
  if (!evs || !evs.length) return 0;
  if (telLogStore && typeof telLogStore.pushBatch === 'function') {
    const items = [];
    for (let i = 0; i < evs.length; i++) {
      const ev = evs[i];
      if (!ev) continue;
      const seq = Number(ev.seq) || 0;
      if (seq > 0 && (earliestTelSeqLoaded === 0 || seq < earliestTelSeqLoaded)) earliestTelSeqLoaded = seq;
      if (ev.ts > 0 && (firstTelTs === 0 || ev.ts < firstTelTs)) firstTelTs = ev.ts;
      items.push({
        seq,
        ts: ev.ts || 0,
        kindNum: TEL_KIND_NUM[ev.kind] ?? 0,
        flags: ev.source === 'ae_backfill' ? 1 : 0,
        searchText: telEventSearchText(ev, seq),
        obj: ev,
      });
    }
    return telLogStore.pushBatch(items);
  }
  let added = 0;
  for (const e of evs) {
    if (ingestTelEvent(e)) added++;
  }
  return added;
}

async function ensureTelLogStore() {
  if (telLogStore || telLogLoading) return;
  telLogLoading = true;
  try {
    const mod = await loadLogWasmFactory();
    const st = await mod.createWasmLogStore();
    if (telFallbackEvents.length) {
      const items = telFallbackEvents.map((ev) => {
        const seq = Number(ev.seq) || 0;
        return {
          seq,
          ts: ev.ts || 0,
          kindNum: TEL_KIND_NUM[ev.kind] ?? 0,
          flags: ev.source === 'ae_backfill' ? 1 : 0,
          searchText: telEventSearchText(ev, seq),
          obj: ev,
        };
      });
      st.pushBatch(items);
    }
    telLogStore = st;
    sharedSparkWasm = st;
    telFallbackEvents = [];
    telFallbackSeqSet.clear();
    renderTelEvents();
    if (latestBuild) renderBuildTelemetry(latestBuild);
  } catch (_) {
    telLogLoading = false;
  }
}

// Demand-driven lossless hydration back to telemetry event #1 (zero auto-fetch storm on #telemetry open!)
async function hydrateAllTelemetryHistory(maxPages = Infinity) {
  if (telHydrating && telHydratePromise) {
    telTargetPages = Math.max(telTargetPages, maxPages);
    return telHydratePromise;
  }
  const needSessions = telHasMoreSessions && !telSessionsHydrated;
  const needEvents = maxPages > 0 && !telHydratedAll;
  if (!needSessions && !needEvents) return;
  telHydrating = true;
  telTargetPages = maxPages;
  if (telHydrateAbort) {
    try { telHydrateAbort.abort(); } catch (_) {}
  }
  telHydrateAbort = new AbortController();
  const { signal } = telHydrateAbort;
  updateTelSinceLabel();
  let telPendingAdded = 0;
  const run = (async () => {
    try {
      await ensureTelLogStore();
      // 1. Hydrate remaining sessions ONLY when server reported has_more_sessions (> 500)
      if (needSessions) {
        let sOffset = sessionsMap.size;
        while (currentMode === 'telemetry' && !signal.aborted) {
          const r = await fetch(`/?log=sessions&limit=500&offset=${sOffset}`, { signal });
          if (!r.ok) break;
          const page = await r.json();
          const rows = Array.isArray(page.sessions) ? page.sessions : [];
          for (const s of rows) sessionsMap.set(s.sid, s);
          if (rows.length) scheduleTelemetryTablesRender();
          sOffset += rows.length;
          if (!page.has_more || !rows.length) {
            telSessionsHydrated = true;
            telHasMoreSessions = false;
            break;
          }
          await new Promise((res) => setTimeout(res, 16));
        }
      }
      // 2. Demand-driven pagination through forever telemetry events (scroll pulls 2 pages; search / ↓#1 pulls all)
      // Compare against telTargetPages dynamically so in-flight maxPages=0 or 2 runs upgrade seamlessly to Infinity!
      let telPages = 0;
      while (currentMode === 'telemetry' && !signal.aborted && telPages < telTargetPages && !telHydratedAll) {
        const cursor = earliestTelSeqLoaded;
        if (cursor <= 1 || (firstTelSeq > 0 && cursor <= firstTelSeq)) {
          telHydratedAll = true;
          break;
        }
        const r = await fetch(`/?log=telemetry&before_seq=${cursor}&limit=1000`, { signal });
        if (!r.ok) break;
        const page = await r.json();
        if (page.first_seq) firstTelSeq = page.first_seq;
        if (page.first_ts && (firstTelTs === 0 || page.first_ts < firstTelTs)) firstTelTs = page.first_ts;
        if (page.total_events) totalTelEvents = Math.max(totalTelEvents, page.total_events);
        const evs = Array.isArray(page.events) ? page.events : [];
        if (!evs.length) {
          telHydratedAll = true;
          break;
        }
        const added = ingestTelBatch(evs);
        telPages++;
        if (added > 0) {
          telPendingAdded += added;
          if (telPages % 3 === 0) {
            renderTelEvents();
            telPendingAdded = 0;
          } else {
            updateTelSinceLabel();
          }
        }
        if (!page.has_more_before) {
          telHydratedAll = true;
          break;
        }
        // Yield macrotask between pages so click/scroll INP never stalls
        await new Promise((res) => setTimeout(res, 16));
      }
    } catch (_) {
    } finally {
      if (telPendingAdded > 0) renderTelEvents();
      telHydrating = false;
      telHydratePromise = null;
      telTargetPages = 0;
      updateTelSinceLabel();
    }
  })();
  telHydratePromise = run;
  return run;
}

function renderTelemetryTables() {
  const allArr = [...sessionsMap.values()].sort((a, b) => b.last_seen - a.last_seen);
  const humanArr = [];
  const agentArr = [];
  const botArr = [];
  for (const s of allArr) {
    const cls = getSessionActorClass(s);
    if (cls === 'agent') agentArr.push(s);
    else if (cls === 'bot') botArr.push(s);
    else humanArr.push(s);
  }
  const effectiveCohort =
    !telCohortUserPicked && telCohort === 'human' && humanArr.length === 0 && allArr.length > 0
      ? 'all'
      : telCohort;
  const arr =
    effectiveCohort === 'human'
      ? humanArr
      : effectiveCohort === 'agents'
        ? agentArr
        : effectiveCohort === 'bots'
          ? botArr
          : allArr;
  const snapAllTotals = lastTelSnapshot?.totals || null;
  const snapCohortTotals =
    effectiveCohort === 'human'
      ? lastTelSnapshot?.human_totals || null
      : effectiveCohort === 'agents'
        ? lastTelSnapshot?.agent_totals || null
        : effectiveCohort === 'bots'
          ? lastTelSnapshot?.bot_totals || null
          : snapAllTotals;
  const snapCohortBreakdowns =
    effectiveCohort === 'human'
      ? lastTelSnapshot?.human_breakdowns || null
      : effectiveCohort === 'agents'
        ? lastTelSnapshot?.agent_breakdowns || null
        : effectiveCohort === 'bots'
          ? lastTelSnapshot?.bot_breakdowns || null
          : lastTelSnapshot?.breakdowns || null;
  const useSnapTotals = Boolean(telHasMoreSessions && snapCohortTotals);
  const totalAgentSessions = Math.max(agentArr.length, Number(snapAllTotals?.agent_sessions) || 0);
  const totalGenericBots = Math.max(
    botArr.length,
    Number(
      snapAllTotals?.generic_bot_sessions ??
        Math.max(0, (Number(snapAllTotals?.bot_sessions) || 0) - totalAgentSessions)
    )
  );
  const totalAllSessions = Math.max(allArr.length, Number(snapAllTotals?.total_sessions) || 0);
  const totalHumanSessions = Math.max(humanArr.length, Number(lastTelSnapshot?.human_totals?.total_sessions) || 0);
  syncTelCohortUi(effectiveCohort, totalHumanSessions, totalAgentSessions, totalGenericBots, totalAllSessions);
  const snapAgentPairs = Array.isArray(lastTelSnapshot?.agent_breakdowns?.agents)
    ? lastTelSnapshot.agent_breakdowns.agents.map((x) => [x.label, x.count])
    : null;
  renderAgentRadar(allArr, totalHumanSessions, totalAgentSessions, totalGenericBots, totalAllSessions, snapAgentPairs);
  if (el('t-agents')) el('t-agents').textContent = fmtNum(totalAgentSessions);
  if (el('t-agents-sub')) el('t-agents-sub').textContent = `${fmtNum(totalGenericBots)} bots · ${fmtNum(totalHumanSessions)} human`;

  const active = useSnapTotals
    ? Number(snapCohortTotals.active_sessions) || 0
    : arr.filter((s) => s.live).length;
  const shownSessions = useSnapTotals
    ? Number(snapCohortTotals.total_sessions) || arr.length
    : arr.length;
  const total = arr.length || 1;
  const calcQ = (vals) => {
    if (telLogStore) return telLogStore.quantiles(vals);
    const c = vals.filter((v) => v > 0).sort((a, b) => a - b);
    const p50 = c.length ? c[Math.floor(c.length / 2)] : 0;
    const p95 = c.length ? c[Math.floor(((c.length - 1) * 95) / 100)] : 0;
    return { p50, p95 };
  };

  el('t-active').textContent = String(active);
  el('t-sessions').textContent = fmtNum(shownSessions);
  el('t-sessions').title = `${fmtNum(totalHumanSessions)} human · ${fmtNum(totalAgentSessions)} AI agent · ${fmtNum(totalGenericBots)} bot (${effectiveCohort.toUpperCase()} cohort)`;
  el('t-events').textContent = fmtNum(Math.max(totalTelEvents, telLogStore ? telLogStore.count() : telFallbackEvents.length));

  const qTtfb = useSnapTotals
    ? { p50: Number(snapCohortTotals.median_ttfb_ms) || 0, p95: Number(snapCohortTotals.p95_ttfb_ms) || 0 }
    : calcQ(arr.map((s) => s.ttfb_ms));
  const qBoot = useSnapTotals
    ? { p50: Number(snapCohortTotals.median_boot_ms) || 0, p95: Number(snapCohortTotals.p95_boot_ms) || 0 }
    : calcQ(arr.map((s) => s.cold_boot_ms));
  el('t-ttfb').textContent = qTtfb.p50 ? `${qTtfb.p50.toFixed(1)}ms` : '—';
  el('t-ttfb').title = qTtfb.p95 ? `p50 ${qTtfb.p50.toFixed(1)}ms · p95 ${qTtfb.p95.toFixed(1)}ms (log.wasm)` : '';
  el('t-boot').textContent = qBoot.p50 ? `${qBoot.p50.toFixed(1)}ms` : '—';
  el('t-boot').title = qBoot.p95 ? `p50 ${qBoot.p50.toFixed(1)}ms · p95 ${qBoot.p95.toFixed(1)}ms (log.wasm)` : '';
  el('t-h3').textContent = useSnapTotals
    ? `${Number(snapCohortTotals.http3_pct) || 0}%`
    : `${arr.length ? Math.round((100 * arr.filter((s) => s.http_proto === 'HTTP/3').length) / total) : 0}%`;
  el('t-webgpu').textContent = useSnapTotals
    ? `${Number(snapCohortTotals.webgpu_pct) || 0}%`
    : `${arr.length ? Math.round((100 * arr.filter((s) => s.webgpu).length) / total) : 0}%`;
  el('t-hz').textContent = useSnapTotals
    ? `${Number(snapCohortTotals.high_hz_pct) || 0}%`
    : `${arr.length ? Math.round((100 * arr.filter((s) => s.hz >= 100).length) / total) : 0}%`;

  const frag = document.createDocumentFragment();
  for (const s of arr) {
    const actorClass = getSessionActorClass(s);
    const isAgent = actorClass === 'agent';
    const isGenericBot = actorClass === 'bot';
    const isEdgeOnly = s.vw === 0 && s.vh === 0;
    const tr = document.createElement('tr');
    if (s.sid === selectedSid) tr.classList.add('selected');
    if (isAgent) tr.classList.add('is-agent-row');
    else if (isGenericBot && (effectiveCohort === 'all' || effectiveCohort === 'bots')) tr.classList.add('is-bot-row');
    applyFreshGlow(tr, sessionFreshAt, s.sid, 'tr-fresh');
    tr.addEventListener('click', () => {
      selectedSid = s.sid;
      renderTelemetryTables();
      renderInspector(s);
    });

    const tdState = document.createElement('td');
    const stSpan = document.createElement('span');
    stSpan.className = s.live ? 'badge badge-live' : 'badge';
    stSpan.textContent = s.live ? `LIVE · ${fmtAgo(s.last_seen)}` : `IDLE · ${fmtAgo(s.last_seen)}`;
    tdState.appendChild(stSpan);
    if (isAgent) {
      const agPill = document.createElement('span');
      agPill.className = s.agent_verified ? 'badge badge-agent badge-agent-verified' : 'badge badge-agent';
      agPill.textContent = s.agent_verified ? 'AGENT ✓' : 'AGENT';
      agPill.title = [s.agent_name || s.browser, s.agent_vendor, s.agent_kind, s.agent_verified ? 'verified' : '']
        .filter(Boolean)
        .join(' · ');
      tdState.appendChild(agPill);
    } else if (isGenericBot && (effectiveCohort === 'all' || effectiveCohort === 'bots')) {
      const botPill = document.createElement('span');
      botPill.className = 'badge badge-bot';
      botPill.textContent = 'BOT';
      botPill.title = 'Detected automated / headless bot session';
      tdState.appendChild(botPill);
    }

    const tdVp = document.createElement('td');
    if (isEdgeOnly) {
      const eps = Array.isArray(s.detail?.client?.endpoints) ? s.detail.client.endpoints : [];
      tdVp.textContent = eps.length > 1 ? `${s.path || '/'} (+${eps.length - 1})` : s.path || '/';
      tdVp.title = eps.length ? `Edge endpoints: ${eps.join(', ')}` : `Edge endpoint: ${s.path || '/'}`;
    } else {
      tdVp.className = s.live ? 'vp-flash' : '';
      tdVp.textContent = `${s.vw}×${s.vh} @${s.dpr}x`;
      tdVp.title = `Physical: ${Math.round(s.vw * s.dpr)}×${Math.round(s.vh * s.dpr)}px | Resizes: ${s.resize_count}`;
    }

    const tdHz = document.createElement('td');
    tdHz.className = s.hz >= 100 ? 'c-pure' : '';
    tdHz.textContent = s.hz ? `${s.hz}Hz` : '—';

    const tdForm = document.createElement('td');
    tdForm.textContent = (s.form_factor || 'unknown').toUpperCase();

    const tdBrowser = document.createElement('td');
    if (isAgent && s.agent_name) {
      tdBrowser.textContent = s.agent_kind ? `${s.agent_name} [${s.agent_kind}]` : s.agent_name;
      tdBrowser.title = `${s.agent_name}${s.agent_vendor ? ' · ' + s.agent_vendor : ''} (${(s.agent_signals || []).join(', ')})`;
    } else {
      tdBrowser.textContent = s.browser || 'Unknown';
    }

    const tdOs = document.createElement('td');
    tdOs.textContent = isAgent && s.agent_vendor ? s.agent_vendor : `${s.os} (${s.cpu_arch})`;

    const tdGpu = document.createElement('td');
    if (isEdgeOnly && isAgent) {
      const acc = (s.detail?.edge?.accept || 'HTTP').split(',')[0];
      tdGpu.textContent = `[EDGE] ${acc}`;
      tdGpu.title = `Accept: ${s.detail?.edge?.accept || '—'} · Mode: ${s.detail?.edge?.accessMode || 'edge-http'}`;
    } else {
      const gpuTag = s.webgpu ? (s.subgroups ? 'WGPU+SG' : 'WGPU') : 'NO-WGPU';
      tdGpu.textContent = `[${gpuTag}] ${s.gpu_summary}`;
      tdGpu.title = s.gpu_summary;
    }

    const tdEdge = document.createElement('td');
    tdEdge.textContent = `${s.colo} · ${s.country} · ${s.http_proto}`;

    const tdPerf = document.createElement('td');
    tdPerf.className = 'num';
    tdPerf.textContent = isEdgeOnly
      ? `${fmtNum(s.event_count)} req`
      : `${s.cold_boot_ms ? s.cold_boot_ms.toFixed(1) + 'ms' : '—'} / ${s.ttfb_ms ? s.ttfb_ms.toFixed(0) + 'ms' : '—'}`;

    tr.append(tdState, tdVp, tdHz, tdForm, tdBrowser, tdOs, tdGpu, tdEdge, tdPerf);
    frag.appendChild(tr);
  }
  sessionsBody.replaceChildren(frag);

  const selectedInCohort = selectedSid ? arr.find((x) => x.sid === selectedSid) : null;
  if (selectedInCohort) {
    renderInspector(selectedInCohort);
  } else if (arr.length > 0) {
    selectedSid = arr[0].sid;
    renderInspector(arr[0]);
  } else {
    selectedSid = null;
    inspSidEl.textContent = effectiveCohort === 'agents' ? 'no AI agents yet' : 'no sessions in cohort';
    inspectorEl.replaceChildren();
  }

  const tally = (fn) => {
    const m = new Map();
    for (const x of arr) {
      const k = fn(x) || 'unknown';
      m.set(k, (m.get(k) || 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const fromSnapPairs = (list) => (Array.isArray(list) ? list.map((x) => [x.label, x.count]) : []);
  const agentPairs = useSnapTotals && snapCohortBreakdowns
    ? fromSnapPairs(snapCohortBreakdowns.agents)
    : tally((x) =>
        x.agent_name
          ? x.agent_vendor
            ? `${x.agent_name} (${x.agent_vendor})`
            : x.agent_name
          : getSessionActorClass(x) === 'agent'
            ? x.browser
            : ''
      ).filter(([k]) => k && k !== 'unknown');
  const agentKindPairs = useSnapTotals && snapCohortBreakdowns
    ? fromSnapPairs(snapCohortBreakdowns.agent_kinds)
    : tally((x) => x.agent_kind || '').filter(([k]) => k && k !== 'unknown');
  const actorMixPairs = useSnapTotals && snapCohortBreakdowns
    ? fromSnapPairs(snapCohortBreakdowns.actor_classes)
    : tally((x) => getSessionActorClass(x));

  const cards = useSnapTotals && snapCohortBreakdowns
    ? [
        ...(effectiveCohort !== 'human' && (agentPairs.length || effectiveCohort === 'agents')
          ? [
              ['AI AGENTS', agentPairs.length ? agentPairs : [['none recorded yet', 0]]],
              ['AGENT KINDS', agentKindPairs.length ? agentKindPairs : [['none recorded yet', 0]]],
            ]
          : []),
        ...(effectiveCohort === 'all' ? [['ACTOR MIX', actorMixPairs]] : []),
        ['BROWSERS / CLIENTS', fromSnapPairs(snapCohortBreakdowns.browsers)],
        ['OS / VENDORS', fromSnapPairs(snapCohortBreakdowns.os)],
        ['FORM FACTORS', fromSnapPairs(snapCohortBreakdowns.form_factors)],
        ['REFRESH RATES', fromSnapPairs(snapCohortBreakdowns.refresh_rates)],
        ['GPUs', fromSnapPairs(snapCohortBreakdowns.gpus)],
        ['CLOUDFLARE PoPs', fromSnapPairs(snapCohortBreakdowns.colos)],
        ['PROTOCOLS', fromSnapPairs(snapCohortBreakdowns.protocols)],
      ]
    : [
        ...(effectiveCohort !== 'human' && (agentPairs.length || effectiveCohort === 'agents')
          ? [
              ['AI AGENTS', agentPairs.length ? agentPairs : [['none recorded yet', 0]]],
              ['AGENT KINDS', agentKindPairs.length ? agentKindPairs : [['none recorded yet', 0]]],
            ]
          : []),
        ...(effectiveCohort === 'all' ? [['ACTOR MIX', actorMixPairs]] : []),
        ['BROWSERS / CLIENTS', tally((x) => x.browser)],
        ['OS / VENDORS', tally((x) => (getSessionActorClass(x) === 'agent' && x.agent_vendor ? x.agent_vendor : `${x.os} (${x.cpu_arch})`))],
        ['FORM FACTORS', tally((x) => x.form_factor)],
        ['REFRESH RATES', tally((x) => (x.hz >= 200 ? '240Hz+' : x.hz >= 100 ? '120-165Hz' : x.hz > 0 ? '60Hz' : 'unmeasured'))],
        ['GPUs', tally((x) => x.gpu_summary)],
        ['CLOUDFLARE PoPs', tally((x) => `${x.colo} · ${x.country}`)],
        ['PROTOCOLS', tally((x) => x.http_proto)],
      ];
  const cFrag = document.createDocumentFragment();
  for (const [title, items] of cards) {
    const div = document.createElement('div');
    div.className = 'tel-card';
    const h3 = document.createElement('h3');
    h3.textContent = title;
    div.appendChild(h3);
    for (const [lbl, cnt] of items) {
      const row = document.createElement('div');
      row.className = 'tel-bar-row';
      const l = document.createElement('span');
      l.className = 'tel-bar-lbl';
      l.textContent = lbl;
      l.title = lbl;
      const c = document.createElement('span');
      c.className = 'tel-bar-cnt';
      c.textContent = String(cnt);
      row.append(l, c);
      div.appendChild(row);
    }
    cFrag.appendChild(div);
  }
  breakdownsEl.replaceChildren(cFrag);
}

function renderInspector(session) {
  if (!session) return;
  inspSidEl.textContent = `sid:${session.sid} (${session.event_count} ev)`;
  const c = session.detail?.client || {};
  const e = session.detail?.edge || {};
  const actorClass = getSessionActorClass(session);
  const endpointsList =
    Array.isArray(c.endpoints) && c.endpoints.length ? c.endpoints : [session.path || '/'];
  const signalsList = Array.isArray(session.agent_signals) ? session.agent_signals : [];

  const groups = [
    [
      'ACTOR & AGENT IDENTITY',
      [
        ['Actor Class', `${actorClass.toUpperCase()}${session.agent_kind ? ` (${session.agent_kind})` : ''}`],
        [
          'Agent / Vendor',
          session.agent_name
            ? `${session.agent_name}${session.agent_vendor ? ` · ${session.agent_vendor}` : ''}`
            : actorClass === 'human'
              ? '— (Human Browser)'
              : '— (Unidentified Automated)',
        ],
        [
          'Verification',
          session.agent_verified
            ? `VERIFIED (${e.signatureAgent || e.verifiedBotCategory || 'Web Bot Auth'})`
            : e.hasWebBotAuth
              ? 'RFC 9421 Signature Present'
              : 'Unverified',
        ],
        ['Signals', signalsList.length ? signalsList.join(' · ') : 'none'],
        [
          'Access / Accept',
          `${e.accessMode || 'browser-js'}${e.mcpProtocol ? ` · MCP ${e.mcpProtocol}` : ''} · Accept: ${e.accept || '—'}`,
        ],
        [
          'WebMCP / Auto',
          `WebMCP=${c.webmcp ? 'YES' : 'no'} · webdriver=${c.webdriver ? 'YES' : 'no'}${Array.isArray(c.automationHints) && c.automationHints.length ? ` (${c.automationHints.join(', ')})` : ''}`,
        ],
        ['Endpoints Seen', endpointsList.join(', ')],
      ],
    ],
    [
      'LIVE VIEWPORT & DISPLAY',
      [
        ['CSS Viewport', `${c.vw || session.vw} × ${c.vh || session.vh} px (resizes: ${session.resize_count})`],
        ['Physical Pixels', `${c.physW || Math.round(session.vw * session.dpr)} × ${c.physH || Math.round(session.vh * session.dpr)} px (DPR ${c.dpr || session.dpr})`],
        ['Outer Window', `${c.outerW || '—'} × ${c.outerH || '—'}`],
        ['Screen / Avail', `${c.screenW || '—'}×${c.screenH || '—'} / ${c.availW || '—'}×${c.availH || '—'}`],
        ['Visual Viewport', `${c.visualVw || '—'}×${c.visualVh || '—'} (zoom ${c.pinchScale || 1}x)`],
        ['Refresh Rate', c.hz ? `${c.hz} Hz` : 'measuring…'],
        ['Form Factor', `${c.formFactor || session.form_factor} · ${c.orientation || '—'}`],
        ['Color / HDR', `${c.colorDepth || '—'}-bit · gamut=${c.colorGamut || '—'} · HDR=${c.hdr ? 'yes' : 'no'}`],
        ['Input / Prefs', `pointer=${c.pointer || '—'} · hover=${c.hover || '—'} · touchPts=${c.maxTouchPoints ?? '—'} · scheme=${c.colorScheme || '—'}`],
      ],
    ],
    [
      'BROWSER, ENGINE & OS',
      [
        ['Browser', `${c.browser || session.browser} ${c.browserVersion || ''} (${c.engine || '—'})`],
        ['OS & Platform', `${c.os || '—'} ${c.osVersion || ''} · arch=${c.cpuArch || '—'}-${c.bitness || ''}`],
        ['Device Model', c.deviceModel || (c.mobile ? 'Mobile' : 'Desktop')],
        ['Locale / TZ', `${c.lang || '—'} · ${c.tz || '—'}`],
        ['User-Agent', c.ua || e.rawUa || '—'],
      ],
    ],
    [
      'HARDWARE, GPU & WASM',
      [
        ['CPU / RAM', `${c.cores || '—'} logical cores · ${c.ramGB ? c.ramGB + ' GB bucket' : '—'}`],
        ['WebGPU', c.webgpu ? `YES · ${c.gpuVendor}/${c.gpuArch} · subgroups=${c.gpuSubgroups} · f16=${c.gpuF16} · maxBuf=${c.gpuMaxBufMB}MB (${c.gpuInitMs}ms)` : 'NO'],
        ['WebGL2 GPU', c.glRenderer || '—'],
        ['WebGL2 MaxTex', c.glMaxTex ? `${c.glMaxTex}px (${c.glVendor})` : '—'],
        ['Web Platform', `WasmSIMD=${c.wasmSimd} · SAB=${c.sharedArrayBuffer} · Offscreen=${c.offscreenCanvas} · WebTransport=${c.webTransport} · Storage=${c.storageQuotaGB || '—'}GB`],
      ],
    ],
    [
      'CLOUDFLARE EDGE (request.cf + Client Hints)',
      [
        ['PoP / Location', `${e.colo || '—'} · ${[e.city, e.region, e.country].filter(Boolean).join(', ')} (${e.continent || '—'})`],
        ['ASN / ISP', e.asn ? `AS${e.asn} · ${e.asOrg || ''}` : '—'],
        ['Protocol / TLS', `${e.httpProtocol || '—'} · ${e.tlsVersion || '—'} · ${e.tlsCipher || '—'}`],
        ['Edge TCP RTT', e.clientTcpRtt ? `${e.clientTcpRtt} ms` : '—'],
        ['Accept-Encoding', e.acceptEncoding || '—'],
        ['Sec-CH-UA', e.chUa || '—'],
        ['Sec-CH-Platform', `${e.chPlatform || '—'} ${e.chPlatformVersion || ''} (${e.chArch || '—'}-${e.chBitness || ''})`],
      ],
    ],
    [
      'NETWORK, CORE WEB VITALS & APP PERF',
      [
        ['Nav / Net', `proto=${c.navProto || '—'} · net=${c.netType || '—'} · rtt=${c.netRttMs ?? '—'}ms · dl=${c.netDownlinkMbps ?? '—'}Mbps`],
        ['TTFB / DNS / TLS', `${c.ttfbMs ?? '—'}ms / ${c.dnsMs ?? '—'}ms / ${c.tlsMs ?? '—'}ms`],
        ['Cold Boot / Wasm', `${c.coldBootMs ?? '—'}ms · Wasm=${c.wasmBytes || '—'} B · Search=${c.wasmSearchUs ?? '—'}µs`],
        ['CWV (FCP/LCP/CLS)', `FCP=${c.fcpMs ?? '—'}ms · LCP=${c.lcpMs ?? '—'}ms · CLS=${c.cls ?? '—'} · INP=${c.inpMs ?? '—'}ms`],
        ['240Hz LoAF / Heap', `LoAFs=${c.loafCount ?? 0} · JS Heap=${c.heapMB ?? '—'} MB · Fonts=${(c.fontsLoaded || []).join(', ') || 'system'}`],
      ],
    ],
  ];

  const frag = document.createDocumentFragment();
  for (const [title, kvs] of groups) {
    const sec = document.createElement('div');
    sec.className = 'insp-group';
    const h4 = document.createElement('h4');
    h4.textContent = title;
    sec.appendChild(h4);
    for (const [k, v] of kvs) {
      const row = document.createElement('div');
      row.className = 'insp-kv';
      const ek = document.createElement('span');
      ek.className = 'insp-k';
      ek.textContent = k;
      const ev = document.createElement('span');
      ev.className = 'insp-v';
      ev.textContent = String(v);
      row.append(ek, ev);
      sec.appendChild(row);
    }
    frag.appendChild(sec);
  }
  inspectorEl.replaceChildren(frag);
}

// Fixed 64-slot reusable DOM pool for #telemetry event stream (zero node create/destroy on scroll!)
const TEL_POOL_SIZE = 64;
const telPool = [];
let telLastSpacerH = -1;
function initTelPool() {
  if (telPool.length || !telVWin) return;
  const frag = document.createDocumentFragment();
  for (let p = 0; p < TEL_POOL_SIZE; p++) {
    const row = document.createElement('div');
    row.className = 'tel-ev-row';
    row.style.transform = 'translate3d(0,-9999px,0)';
    const sq = document.createElement('span');
    sq.className = 'tel-ev-seq';
    const t = document.createElement('span');
    t.className = 'tel-ev-t';
    const k = document.createElement('span');
    k.className = 'tel-ev-k';
    const s = document.createElement('span');
    s.className = 'tel-ev-s';
    row.append(sq, t, k, s);
    telPool.push({ row, sq, t, k, s, boundSeq: -1, boundY: -9999, boundIdx: -1 });
    frag.appendChild(row);
  }
  telVWin.style.transform = 'translate3d(0,0,0)';
  telVWin.replaceChildren(frag);
}

function renderTelEventsWindow() {
  telRenderScheduled = false;
  if (!evStreamEl) return;
  initTelPool();
  const n = telMatchedIndices.length;
  const spH = Math.max(n * TEL_ROW_H, evStreamEl.clientHeight || 160);
  if (spH !== telLastSpacerH) {
    telVSpacer.style.height = `${spH}px`;
    telLastSpacerH = spH;
  }
  const sTop = evStreamEl.scrollTop;
  const first = Math.max(0, Math.floor(sTop / TEL_ROW_H) - 4);
  for (let p = 0; p < TEL_POOL_SIZE; p++) {
    const slot = telPool[p];
    const i = first + p;
    if (i >= n) {
      if (slot.boundY !== -9999) {
        slot.row.style.transform = 'translate3d(0,-9999px,0)';
        slot.boundY = -9999;
        slot.boundSeq = -1;
        slot.boundIdx = -1;
      }
      continue;
    }
    const ev = telLogStore ? telLogStore.get(telMatchedIndices[i]) : telFallbackEvents[telMatchedIndices[i]];
    if (!ev) continue;
    const y = i * TEL_ROW_H;
    if (slot.boundY !== y) {
      slot.row.style.transform = `translate3d(0,${y}px,0)`;
      slot.boundY = y;
    }
    const seqVal = Number(ev.seq) || 0;
    if (slot.boundSeq !== seqVal || slot.boundIdx !== i) {
      const row = slot.row;
      row.className = `tel-ev-row tel-kind-${ev.kind || 'boot'}${i === 0 && !telSearchQuery ? ' tel-ev-head' : ''}`;
      if (!(seqVal > 0 && applyFreshGlow(row, telFreshAt, seqVal, 'ev-fresh'))) {
        row.style.removeProperty('--fresh-delay');
      }
      slot.sq.textContent = `#${ev.seq}`;
      slot.t.textContent = fmtDateClock(ev.ts, true);
      slot.t.title = fmtFullLocalUtc(ev.ts);
      slot.k.className = `tel-ev-k tel-ev-k-${ev.kind}`;
      slot.k.textContent = ev.kind === 'agent_req' ? 'AGENT' : (ev.kind || 'boot').toUpperCase();
      const sTxt = `[${ev.colo}] ${ev.summary}`;
      slot.s.textContent = sTxt;
      slot.s.title = `#${ev.seq} · sid:${ev.sid} · ${fmtFullLocalUtc(ev.ts)} · ${sTxt}`;
      slot.boundSeq = seqVal;
      slot.boundIdx = i;
    }
  }
}

if (evStreamEl) {
  evStreamEl.addEventListener(
    'scroll',
    () => {
      const sTop = evStreamEl.scrollTop;
      const atTop = sTop < 32;
      telPinnedTop = atTop;
      if (atTop && telUnseenLive > 0) {
        telUnseenLive = 0;
        syncTelJumpChrome();
      }
      // Demand-driven paging: scrolling near oldest loaded telemetry events pulls 2 more 1,000-event pages
      if (!telHydratedAll && !telHydrating && currentMode === 'telemetry' && telMatchedIndices.length > 0) {
        const totalH = telMatchedIndices.length * TEL_ROW_H;
        const rem = totalH - (sTop + (evStreamEl.clientHeight || 240));
        if (rem < 480) hydrateAllTelemetryHistory(2);
      }
      if (!telRenderScheduled) {
        telRenderScheduled = true;
        requestAnimationFrame(renderTelEventsWindow);
      }
    },
    { passive: true }
  );
}

function renderTelEvents() {
  const loaded = telLogStore ? telLogStore.count() : telFallbackEvents.length;
  if (telLogStore) {
    const { hits, view } = telLogStore.filter(telSearchQuery, 0, true);
    telMatchedIndices = new Uint32Array(view.buffer.slice(view.byteOffset, view.byteOffset + hits * 4));
  } else {
    const q = telSearchQuery.trim().toLowerCase();
    telFallbackEvents.sort((a, b) => (b.seq || 0) - (a.seq || 0));
    const out = [];
    for (let i = 0; i < telFallbackEvents.length; i++) {
      const e = telFallbackEvents[i];
      if (!q || `#${e.seq} ${e.kind} ${e.sid} ${e.colo} ${e.browser} ${e.summary}`.toLowerCase().includes(q)) {
        out.push(i);
      }
    }
    telMatchedIndices = out;
  }
  const allCnt = Math.max(totalTelEvents, loaded);
  evCountEl.textContent = telSearchQuery
    ? `${fmtNum(telMatchedIndices.length)} / ${fmtNum(allCnt)}`
    : fmtNum(allCnt);
  el('t-events').textContent = fmtNum(allCnt);
  updateTelSinceLabel();
  renderTelEventsWindow();
}

function connectTelemetryWs() {
  ensureTelLogStore();
  if (telWs && (telWs.readyState === WebSocket.OPEN || telWs.readyState === WebSocket.CONNECTING)) {
    if (telHasMoreSessions && !telSessionsHydrated) hydrateAllTelemetryHistory(0);
    return;
  }
  if (telReconnectTimer) {
    clearTimeout(telReconnectTimer);
    telReconnectTimer = null;
  }
  const ws = new WebSocket(rootWsUrl('telemetry'));
  telWs = ws;
  let pingTimer = null;

  ws.addEventListener('open', () => {
    telDotEl.className = 'dot streaming';
    telWsStateEl.textContent = 'LIVE WS';
    pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.send('ping');
    }, 25000);
  });

  ws.addEventListener('message', (ev) => {
    if (ev.data === 'pong') return;
    let msg;
    try { msg = JSON.parse(ev.data); } catch (_) { return; }
    if (msg.type === 'snapshot') {
      lastTelSnapshot = {
        totals: msg.totals || null,
        human_totals: msg.human_totals || null,
        agent_totals: msg.agent_totals || null,
        bot_totals: msg.bot_totals || null,
        breakdowns: msg.breakdowns || null,
        human_breakdowns: msg.human_breakdowns || null,
        agent_breakdowns: msg.agent_breakdowns || null,
        bot_breakdowns: msg.bot_breakdowns || null,
      };
      for (const s of msg.sessions || []) sessionsMap.set(s.sid, s);
      for (const s of msg.recent_agents || []) sessionsMap.set(s.sid, s);
      if (msg.totals?.first_event_ts) firstTelTs = msg.totals.first_event_ts;
      if (msg.totals?.first_event_seq) firstTelSeq = msg.totals.first_event_seq;
      totalTelEvents = Math.max(totalTelEvents, msg.totals?.total_events || 0);
      telHasMoreSessions = Boolean(msg.has_more_sessions);
      telSessionsHydrated = !telHasMoreSessions;
      telHydratedAll = !msg.has_more_events;
      const snapEvents = Array.isArray(msg.events) ? msg.events : [];
      ingestTelBatch(snapEvents);
      if (!telDidInitialGlow && snapEvents.length) {
        telDidInitialGlow = true;
        stampFreshBatch(telFreshAt, snapEvents, (e) => (Number(e?.seq) > 0 ? Number(e.seq) : null), true);
      }
      if (msg.build) scheduleBuildTelemetryRender(msg.build, false);
      if (isPageVisible()) {
        telTablesDirty = false;
        telEventsDirty = false;
        renderTelemetryTables();
        renderTelEvents();
      } else {
        telTablesDirty = true;
        telEventsDirty = true;
      }
      // On open: ONLY hydrate extra sessions (>500) if has_more_sessions; telemetry events demand-page on scroll/search/↓#1!
      if (telHasMoreSessions) {
        setTimeout(() => hydrateAllTelemetryHistory(0), 40);
      } else {
        updateTelSinceLabel();
      }
    } else if (msg.type === 'build') {
      if (msg.build) scheduleBuildTelemetryRender(msg.build, false);
    } else if (msg.type === 'build_delta') {
      if (msg.build_delta) applyBuildDelta(msg.build_delta, false);
    } else if (msg.type === 'update') {
      if (msg.session) {
        sessionsMap.set(msg.session.sid, msg.session);
        sessionFreshAt.set(msg.session.sid, performance.now());
      }
      if (msg.event) {
        if (ingestTelEvent(msg.event)) {
          const evSeq = Number(msg.event.seq) || 0;
          if (evSeq > 0) telFreshAt.set(evSeq, performance.now());
          totalTelEvents = Math.max(totalTelEvents + 1, telLogStore ? telLogStore.count() : telFallbackEvents.length);
          if (evStreamEl && !telSearchQuery && isPageVisible()) {
            if (telPinnedTop) {
              evStreamEl.scrollTop = 0;
            } else {
              evStreamEl.scrollTop += TEL_ROW_H;
              telUnseenLive++;
              syncTelJumpChrome();
            }
          }
        }
      }
      scheduleTelemetryTablesRender();
      scheduleTelEventsRender();
    }
  });

  ws.addEventListener('close', () => {
    if (pingTimer) clearInterval(pingTimer);
    if (telWs === ws) telWs = null;
    telDotEl.className = 'dot';
    if (currentMode === 'telemetry') {
      telWsStateEl.textContent = 'RECONNECTING';
      telReconnectTimer = setTimeout(connectTelemetryWs, 2000);
    } else {
      telWsStateEl.textContent = 'IDLE';
    }
  });
}

async function ensureKernelDrawer(openState, autoProof = null) {
  const next = typeof openState === 'boolean' ? openState : kernelDrawerEl.hidden;
  kernelDrawerEl.hidden = !next;
  if (next && !livePaneEl.hidden) toggleLive(false);
  if (next && isCompactViewport()) closeModuleDossier();
  syncNavState();
  if (!next) return;
  if (!kernelVerifier) {
    const mod = await import(assetUrl('/kernel_ui.js'));
    kernelVerifier = mod.createKernelVerifier({
      listEl: kernelListEl,
      resultEl: kernelResultEl,
      statusEl: kernelStatusEl,
      domainGroupEl: el('kernel-domain-group'),
      verifyAllBtn: el('kernel-verify-all'),
      manifestPromise: ensureProofsManifestLoaded(),
    });
  }
  const mf = await kernelVerifier.loadManifest();
  proofMap = new Map((mf.proofs || []).map((p) => [p.module, p]));
  if (autoProof) {
    const target = typeof autoProof === 'string'
      ? (mf.proofs || []).find((p) => p.key === autoProof || p.decl === autoProof)
      : autoProof;
    if (target) kernelVerifier.verifyProof(target);
  }
}

function ensureGraphMounted() {
  if (graphController) return Promise.resolve(graphController);
  if (graphMountPromise) return graphMountPromise;
  graphMountPromise = (async () => {
    try {
      try {
        await Promise.allSettled([
          ensureProofsManifestLoaded(),
          ensureSocManifestLoaded(),
        ]);
      } catch (_) {}
      const { mountGraphBlueprinter } = await import(assetUrl('/graph.js'));
      graphController = await mountGraphBlueprinter({
        canvas: graphCanvasEl,
        overlayCanvas: graphOverlayEl,
        statusEl: graphStatusEl,
        inspectorEl: graphInspectorEl,
        rows,
        meta,
        proofMap,
        siliconMap: siliconTheoryMap,
        tagsDocPromise: ensureTagsManifestLoaded(),
        loadChronicle: () => ensureChronicleLoaded(),
        onVerifyModule: (proof) => ensureKernelDrawer(true, proof),
        onOpenSilicon: (blockId) => openSiliconView(blockId, 'block'),
        onOpenRiscv: () => switchView('riscv'),
        onOpenDossier: (modId) => openModuleDossier(modId),
        onOpenInIndex: (modPath) => {
          switchView('index');
          qInput.value = modPath;
          runSearch(true);
        },
        onOpenLiveFeed: () => toggleLive(true, 'main'),
      });
      if (mainLiveRoom.ch.session) {
        graphController.updateStreamSession(mainLiveRoom.ch.session);
      }
      if (latestBuild?.modules) {
        graphController.ingestBuildSnapshot(latestBuild);
      }
      if (recentMainTraceEvents.length) {
        graphController.ingestTraceEvents(recentMainTraceEvents, 'hello', mainLiveRoom.ch.session);
      }
      return graphController;
    } catch (err) {
      graphStatusEl.textContent = `GRAPH ERR: ${err.message || err}`;
      return null;
    } finally {
      graphMountPromise = null;
    }
  })();
  return graphMountPromise;
}

function ensureRiscvMounted() {
  if (riscvController) return Promise.resolve(riscvController);
  if (riscvMountPromise) return riscvMountPromise;
  riscvMountPromise = (async () => {
    try {
      const { mountRiscvCockpit } = await import(assetUrl('/riscv_ui.js'));
      riscvController = await mountRiscvCockpit(riscvViewEl, {
        onVerifyProof: (proofKey) => ensureKernelDrawer(true, proofKey),
      });
      return riscvController;
    } catch (err) {
      const st = el('rv-status');
      if (st) st.textContent = `RISC-V ERR: ${err.message || err}`;
      return null;
    } finally {
      riscvMountPromise = null;
    }
  })();
  return riscvMountPromise;
}

function ensureSocMounted() {
  if (socController) return Promise.resolve(socController);
  if (socMountPromise) return socMountPromise;
  socMountPromise = (async () => {
    try {
      const { mountSocObservatory } = await import(assetUrl('/soc_ui.js'));
      socController = await mountSocObservatory(socViewEl, {
        socDocPromise: ensureSocManifestLoaded(),
        onVerifyProof: (proofKey) => ensureKernelDrawer(true, proofKey),
        onOpenLiveFeed: () => toggleLive(true, 'soc'),
        onOpenInIndex: (modPath) => {
          switchView('index');
          qInput.value = modPath;
          runSearch(true);
        },
        onFlyToGraph: (modPath) => flyToGraphModule(modPath),
        onOpenRiscv: () => switchView('riscv'),
      });
      if (recentSocTraceEvents.length) {
        socController.ingestLiveEvents(recentSocTraceEvents, socLiveRoom.ch.session);
      }
      return socController;
    } catch (err) {
      const st = el('soc-status');
      if (st) st.textContent = `SOC ERR: ${err.message || err}`;
      return null;
    } finally {
      socMountPromise = null;
    }
  })();
  return socMountPromise;
}

function ensureJournalMounted() {
  if (!journalViewEl) return Promise.resolve(null);
  if (journalController) return Promise.resolve(journalController);
  if (journalMountPromise) return journalMountPromise;
  journalMountPromise = (async () => {
    try {
      const { mountJournalView } = await import(assetUrl('/journal.js'));
      journalController = await mountJournalView(journalViewEl, {
        chroniclePromise: ensureChronicleLoaded(),
        historyPromise: ensureHistoryLoaded(),
        socDocPromise: ensureSocManifestLoaded(),
        rows,
        onFilterIndexModules: (paths, label) => filterIndexByModuleSet(paths, label),
        onIsolateGraphModules: (paths, label) => isolateGraphModuleSet(paths, label),
        onViewDeltaInGraph: (msId, chronicleDoc) => openGraphDelta(msId, chronicleDoc),
        onOpenModuleDossier: (modPath) => openModuleDossierByPath(modPath),
        onOpenSiliconBlock: (blockId) => openSiliconView(blockId, 'block'),
        onOpenRiscv: () => switchView('riscv'),
        onVerifyProof: (proofKey) => ensureKernelDrawer(true, proofKey),
      });
      return journalController;
    } catch (err) {
      const st = el('journal-status');
      if (st) st.textContent = `JOURNAL ERR: ${err.message || err}`;
      return null;
    } finally {
      journalMountPromise = null;
    }
  })();
  return journalMountPromise;
}

async function hydrateTelemetryHistoryCurves() {
  if (telHistoryHydrated || !telHistoryHostEl) return;
  telHistoryHydrated = true;
  try {
    const [mod, historyDoc] = await Promise.all([
      import(assetUrl('/journal.js')),
      ensureHistoryLoaded(),
    ]);
    if (typeof mod.renderHistoryCurves === 'function') {
      mod.renderHistoryCurves(telHistoryHostEl, historyDoc, { compact: true });
    }
  } catch (_) {
    telHistoryHydrated = false;
  }
}

async function ensureControlMounted() {
  if (controlController || controlLoading || !controlViewEl) return;
  controlLoading = true;
  try {
    const { mountControlLab } = await import(assetUrl('/control_ui.js'));
    controlController = await mountControlLab(controlViewEl, {
      onVerifyProof: (proofKey) => ensureKernelDrawer(true, proofKey),
      onOpenInIndex: (modPath) => {
        switchView('index');
        qInput.value = modPath;
        runSearch(true);
      },
    });
  } catch (err) {
    const st = el('ctrl-status');
    if (st) st.textContent = `CONTROL ERR: ${err.message || err}`;
  } finally {
    controlLoading = false;
  }
}

function switchView(mode) {
  if (mode !== 'index') closeModuleDossier();
  if (isCompactViewport()) {
    if (!livePaneEl.hidden) livePaneEl.hidden = true;
    if (!kernelDrawerEl.hidden) kernelDrawerEl.hidden = true;
  }
  currentMode = mode;
  const isIndex = mode === 'index';
  const isGraph = mode === 'graph';
  const isTel = mode === 'telemetry';
  const isRiscv = mode === 'riscv';
  const isSoc = mode === 'soc';
  const isJournal = mode === 'journal';
  const isControl = mode === 'control';
  indexPaneEl.hidden = !isIndex;
  graphViewEl.hidden = !isGraph;
  telemetryViewEl.hidden = !isTel;
  riscvViewEl.hidden = !isRiscv;
  if (socViewEl) socViewEl.hidden = !isSoc;
  if (journalViewEl) journalViewEl.hidden = !isJournal;
  if (controlViewEl) controlViewEl.hidden = !isControl;

  // Pause 240Hz WebGPU/Canvas2D loops immediately when navigating away (eliminates background LoAFs!)
  graphController?.setPaused(!isGraph);
  socController?.setPaused(!isSoc);
  controlController?.setPaused(!isControl);
  if (!isTel && telHydrateAbort) {
    try { telHydrateAbort.abort(); } catch (_) {}
    telHydrateAbort = null;
  }

  if (isTel) {
    livePaneEl.hidden = true;
    updateSelfVp();
    connectTelemetryWs();
    hydrateTelemetryHistoryCurves();
    // Lazily fetch full untruncated Colab build samples & full recent_runs if GET / only carried compact header
    const activeSnap = selectedBuildRunId ? buildSnapshotsByRunId.get(selectedBuildRunId) : latestBuild;
    const hasFullRuns =
      Array.isArray(latestBuild?.recent_runs) &&
      latestBuild.recent_runs.length > 0 &&
      latestBuild.recent_runs.length >= (Number(latestBuild.total_runs) || 0);
    if (activeSnap?.samples) {
      renderBuildTelemetry(activeSnap, Boolean(selectedBuildRunId));
    }
    if (!activeSnap?.samples || !hasFullRuns) {
      const reqRunId = selectedBuildRunId;
      const bUrl = reqRunId
        ? `/?log=builds&room=main&run_id=${encodeURIComponent(reqRunId)}`
        : '/?log=builds&room=main';
      fetch(bUrl)
        .then((r) => (r.ok ? r.json() : null))
        .then((doc) => {
          const snap = doc?.build || doc?.latest;
          if (!snap) return;
          if (selectedBuildRunId && selectedBuildRunId !== (reqRunId || snap.run_id)) return;
          renderBuildTelemetry(snap, Boolean(reqRunId));
        })
        .catch(() => {});
    }
    if (location.hash !== '#telemetry') history.replaceState(null, '', '#telemetry');
  } else if (isGraph) {
    if (telWs) { telWs.close(1000, 'mode_switch'); telWs = null; }
    ensureGraphMounted();
    if (location.hash !== '#graph') history.replaceState(null, '', '#graph');
  } else if (isRiscv) {
    if (telWs) { telWs.close(1000, 'mode_switch'); telWs = null; }
    ensureRiscvMounted();
    if (location.hash !== '#os') history.replaceState(null, '', '#os');
  } else if (isSoc) {
    if (telWs) { telWs.close(1000, 'mode_switch'); telWs = null; }
    ensureSocMounted();
    if (location.hash !== '#soc') history.replaceState(null, '', '#soc');
  } else if (isJournal) {
    if (telWs) { telWs.close(1000, 'mode_switch'); telWs = null; }
    ensureJournalMounted();
    if (location.hash !== '#journal') history.replaceState(null, '', '#journal');
  } else if (isControl) {
    if (telWs) { telWs.close(1000, 'mode_switch'); telWs = null; }
    ensureControlMounted();
    if (location.hash !== '#control') history.replaceState(null, '', '#control');
  } else {
    if (telWs) { telWs.close(1000, 'mode_switch'); telWs = null; }
    if (location.hash === '#telemetry' || location.hash === '#graph' || location.hash === '#os' || location.hash === '#riscv' || location.hash === '#soc' || location.hash === '#journal' || location.hash === '#control' || location.hash === '#live' || location.hash === '#live-physproof' || location.hash === '#live-lean-os' || location.hash === '#live-soc' || location.hash === '#verify') {
      history.replaceState(null, '', '/');
    }
    renderPool(false);
  }
  syncLiveConnections();
  syncNavState();
}

function openTabView(targetMode, toggleToIndex = true) {
  const mobileOverlayOpen = isCompactViewport() && (!livePaneEl.hidden || !kernelDrawerEl.hidden);
  if (mobileOverlayOpen) {
    switchView(targetMode);
    return;
  }
  switchView(toggleToIndex && currentMode === targetMode ? 'index' : targetMode);
}

function wireEvents() {
  viewportEl.addEventListener('scroll', scheduleRender, { passive: true });
  if (typeof ResizeObserver !== 'undefined' && indexPaneEl) {
    let lastPaneW = 0;
    const idxRo = new ResizeObserver((entries) => {
      const w = Math.round(entries[0]?.contentRect?.width || 0);
      if (w > 0 && w !== lastPaneW) {
        lastPaneW = w;
        syncResponsiveIndexPreset(false);
      }
    });
    idxRo.observe(indexPaneEl);
  }
  window.addEventListener('resize', () => {
    readRowHeight();
    lastSpacerCount = -1;
    syncNavState();
    syncResponsiveIndexPreset(false);
    if (currentMode === 'telemetry') updateSelfVp();
    else renderPool(false);
  }, { passive: true });

  qInput.addEventListener('input', () => runSearch(true));
  areaSelect.addEventListener('change', () => {
    areaFilter = parseInt(areaSelect.value, 10);
    for (const b of watchAreasEl.querySelectorAll('.warea')) {
      b.classList.toggle('active', parseInt(b.dataset.area, 10) === areaFilter);
    }
    runSearch(true);
  });
  sortSelect.addEventListener('change', () => {
    sortMode = parseInt(sortSelect.value, 10);
    sortDir = 0;
    syncLiveConnections();
    runSearch(true);
  });

  if (auditPresetSelect) {
    auditPresetSelect.addEventListener('change', () => {
      if (auditPresetSelect.value) {
        applyAuditPreset(auditPresetSelect.value);
        auditPresetSelect.value = '';
      }
    });
  }

  if (colPresetGroupEl) {
    colPresetGroupEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.fbtn');
      if (btn?.dataset.preset) setColPreset(btn.dataset.preset, true);
    });
  }

  watchAreasEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.warea');
    if (!btn) return;
    areaFilter = parseInt(btn.dataset.area, 10);
    areaSelect.value = String(areaFilter);
    for (const b of watchAreasEl.querySelectorAll('.warea')) b.classList.toggle('active', b === btn);
    runSearch(true);
  });

  // Composable multi-select AND filter chips
  if (flagGroupEl) {
    flagGroupEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.fbtn');
      if (!btn) return;
      const bit = parseInt(btn.dataset.flag, 10);
      if (bit === 0) {
        reqFlags = 0;
        forbidFlags = 0;
        scopeFilter = -1;
        liveOnlyFilter = false;
        setCustomModuleFilter(null);
      } else {
        reqFlags ^= bit;
        // Mutually exclusive convenience: 100% Pure vs Tainted/Sorry/Axiom
        if ((reqFlags & bit) !== 0) {
          if (bit === FLAG_TRANS_PURE) reqFlags &= ~(FLAG_TRANS_TAINT | FLAG_SORRY | FLAG_AXIOM);
          else if (bit === FLAG_TRANS_TAINT || bit === FLAG_SORRY || bit === FLAG_AXIOM) reqFlags &= ~FLAG_TRANS_PURE;
        }
      }
      syncFilterUi();
      syncLiveConnections();
      runSearch(true);
    });
  }

  if (moreFiltersBtn && moreFiltersPop) {
    moreFiltersBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = moreFiltersPop.hidden;
      moreFiltersPop.hidden = !open;
      moreFiltersBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', (e) => {
      if (!moreFiltersPop.hidden && !e.target.closest('.more-filters-wrap')) {
        moreFiltersPop.hidden = true;
        moreFiltersBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }
  if (moreFlagChipsEl) {
    moreFlagChipsEl.addEventListener('click', (e) => {
      const b = e.target.closest('.mfp-chip');
      if (!b) return;
      if (b.dataset.flag) {
        const bit = parseInt(b.dataset.flag, 10);
        reqFlags ^= bit;
        if (bit === FLAG_VENDOR && (reqFlags & FLAG_VENDOR)) forbidFlags &= ~FLAG_VENDOR;
      } else if (b.dataset.forbid) {
        const bit = parseInt(b.dataset.forbid, 10);
        forbidFlags ^= bit;
        if (bit === FLAG_VENDOR && (forbidFlags & FLAG_VENDOR)) reqFlags &= ~FLAG_VENDOR;
      } else if (b.dataset.liveOnly) {
        liveOnlyFilter = !liveOnlyFilter;
      }
      syncFilterUi();
      syncLiveConnections();
      runSearch(true);
    });
  }
  if (scopeSelect) {
    scopeSelect.addEventListener('change', () => {
      scopeFilter = parseInt(scopeSelect.value, 10);
      syncFilterUi();
      runSearch(true);
    });
  }
  if (filtersResetBtn) {
    filtersResetBtn.addEventListener('click', () => {
      reqFlags = 0;
      forbidFlags = 0;
      scopeFilter = -1;
      liveOnlyFilter = false;
      areaFilter = -1;
      areaSelect.value = '-1';
      qInput.value = '';
      setCustomModuleFilter(null);
      syncFilterUi();
      syncLiveConnections();
      runSearch(true);
    });
  }
  if (indexCellClearBtn) {
    indexCellClearBtn.addEventListener('click', () => {
      setCustomModuleFilter(null);
      runSearch(true);
    });
  }
  if (mdCloseBtn) mdCloseBtn.addEventListener('click', () => closeModuleDossier());
  if (mdGraphBtn) {
    mdGraphBtn.addEventListener('click', () => {
      if (openDossierId >= 0 && rows[openDossierId]) {
        flyToGraphModule(rows[openDossierId].path);
      }
    });
  }

  if (liveTzPillEl) {
    const tz = getLocalTzShort();
    liveTzPillEl.textContent = tz;
    liveTzPillEl.title = `All timestamps synced to your local timezone (${tz}); exact UTC ISO shown on hover`;
  }
  const refilterAllLiveRooms = () => {
    mainLiveRoom.refilter();
    leanOsLiveRoom.refilter();
    socLiveRoom.refilter();
  };
  if (liveViewModeEl) {
    liveViewModeEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.fbtn');
      if (!btn?.dataset.lfMode) return;
      liveViewMode = btn.dataset.lfMode;
      for (const b of liveViewModeEl.querySelectorAll('.fbtn')) {
        b.classList.toggle('active', b.dataset.lfMode === liveViewMode);
      }
      refilterAllLiveRooms();
    });
  }
  if (liveCatChipsEl) {
    liveCatChipsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.lf-chip');
      if (!btn?.dataset.lfCat) return;
      const cat = btn.dataset.lfCat;
      if (liveCatFilters.has(cat)) liveCatFilters.delete(cat);
      else liveCatFilters.add(cat);
      btn.setAttribute('aria-pressed', liveCatFilters.has(cat) ? 'true' : 'false');
      refilterAllLiveRooms();
    });
  }
  const setShortcutsOpen = (open) => {
    if (!shortcutsPop) return;
    shortcutsPop.hidden = !open;
    shortcutsBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  const setStackOpen = (open) => {
    if (!stackPop) return;
    stackPop.hidden = !open;
    stackToggleBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  const renderAgentsPopLive = (snap) => {
    if (!snap || !agPopLiveSummaryEl) return;
    const h = Number(snap.human_totals?.total_sessions) || 0;
    const a = Number(snap.agent_totals?.total_sessions ?? snap.totals?.agent_sessions) || 0;
    const b = Number(snap.bot_totals?.total_sessions ?? snap.totals?.generic_bot_sessions) || 0;
    const tot = Number(snap.totals?.total_sessions) || h + a + b;
    agPopLiveSummaryEl.textContent = `LIVE OBSERVED TRAFFIC · ${fmtNum(a)} AI AGENTS · ${fmtNum(b)} BOTS · ${fmtNum(h)} HUMANS (${fmtNum(tot)} TOTAL)`;
    if (agPopLiveChipsEl) {
      const frag = document.createDocumentFragment();
      const list = Array.isArray(snap.agent_breakdowns?.agents) ? snap.agent_breakdowns.agents : [];
      for (const item of list.slice(0, 8)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'radar-chip';
        const nm = document.createElement('span');
        nm.textContent = item.label;
        const cn = document.createElement('span');
        cn.className = 'radar-chip-cnt';
        cn.textContent = fmtNum(item.count);
        btn.append(nm, cn);
        btn.addEventListener('click', () => {
          setAgentsOpen(false);
          telCohort = 'agents';
          telCohortUserPicked = true;
          switchView('telemetry');
          renderTelemetryTables();
        });
        frag.appendChild(btn);
      }
      if (!frag.childNodes.length) {
        const empty = document.createElement('span');
        empty.className = 'pill pill-muted';
        empty.textContent = 'Ready — connect any MCP client or fetch with Accept: text/markdown';
        frag.appendChild(empty);
      }
      agPopLiveChipsEl.replaceChildren(frag);
    }
  };
  let agentsPopLoaded = false;
  const setAgentsOpen = (open) => {
    if (!agentsPop) return;
    agentsPop.hidden = !open;
    agentsToggleBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      if (lastTelSnapshot) {
        renderAgentsPopLive(lastTelSnapshot);
      } else if (!agentsPopLoaded) {
        agentsPopLoaded = true;
        fetch('/?log=telemetry-summary')
          .then((r) => (r.ok ? r.json() : null))
          .then((doc) => {
            if (doc) renderAgentsPopLive(doc);
          })
          .catch(() => {
            agentsPopLoaded = false;
          });
      }
    }
  };
  if (shortcutsBtn && shortcutsPop) {
    shortcutsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setStackOpen(false);
      setAgentsOpen(false);
      setShortcutsOpen(shortcutsPop.hidden);
    });
    shortcutsCloseBtn?.addEventListener('click', () => setShortcutsOpen(false));
    document.addEventListener('click', (e) => {
      if (!shortcutsPop.hidden && !e.target.closest('#shortcuts-pop') && !e.target.closest('#shortcuts-btn')) {
        setShortcutsOpen(false);
      }
    });
  }
  if (stackToggleBtn && stackPop) {
    stackToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setShortcutsOpen(false);
      setAgentsOpen(false);
      setStackOpen(stackPop.hidden);
    });
    stackCloseBtn?.addEventListener('click', () => setStackOpen(false));
    stackPop.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-stack-jump]');
      if (!btn) return;
      const target = btn.getAttribute('data-stack-jump');
      setStackOpen(false);
      if (target === 'verify') ensureKernelDrawer(true);
      else if (target === 'agents-pop') setAgentsOpen(true);
      else if (target === 'journal-threads') openJournalFocus({ sectionId: 'journal-threads' });
      else if (target) switchView(target);
    });
    document.addEventListener('click', (e) => {
      if (!stackPop.hidden && !e.target.closest('#stack-pop') && !e.target.closest('#stack-toggle')) {
        setStackOpen(false);
      }
    });
  }
  if (agentsPop) {
    const toggleAgentsHandler = (e) => {
      e.stopPropagation();
      setShortcutsOpen(false);
      setStackOpen(false);
      setAgentsOpen(agentsPop.hidden);
    };
    agentsToggleBtn?.addEventListener('click', toggleAgentsHandler);
    ftrAgentsBtn?.addEventListener('click', toggleAgentsHandler);
    telOpenAgentsBtn?.addEventListener('click', toggleAgentsHandler);
    agentsCloseBtn?.addEventListener('click', () => setAgentsOpen(false));
    agPopOpenTelBtn?.addEventListener('click', () => {
      setAgentsOpen(false);
      telCohort = 'agents';
      telCohortUserPicked = true;
      switchView('telemetry');
      renderTelemetryTables();
    });
    const wireCopyBtn = (btn, text) => {
      if (!btn) return;
      btn.addEventListener('click', async () => {
        const orig = btn.textContent;
        try {
          await navigator.clipboard.writeText(text);
          btn.textContent = 'COPIED ✓';
          setTimeout(() => (btn.textContent = orig), 1100);
        } catch (_) {}
      });
    };
    wireCopyBtn(agCopyMcpUrlBtn, 'https://mcp.physproof.thisness.us/');
    wireCopyBtn(
      agCopyMcpJsonBtn,
      JSON.stringify({ mcpServers: { physproof: { url: 'https://mcp.physproof.thisness.us/' } } }, null, 2)
    );
    wireCopyBtn(agCopyMdCurlBtn, 'curl -H "Accept: text/markdown" https://physproof.thisness.us/');
    document.addEventListener('click', (e) => {
      if (
        !agentsPop.hidden &&
        !e.target.closest('#agents-pop') &&
        !e.target.closest('#agents-toggle') &&
        !e.target.closest('#ftr-agents-btn') &&
        !e.target.closest('#tel-open-agents')
      ) {
        setAgentsOpen(false);
      }
    });
  }
  if (liveModeGroupEl) {
    liveModeGroupEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.fbtn');
      if (!btn || !btn.dataset.liveMode) return;
      setLiveMode(btn.dataset.liveMode);
    });
  }
  if (liveSearchEl) {
    liveSearchEl.addEventListener('input', () => {
      const q = liveSearchEl.value;
      mainLiveRoom.setSearchQuery(q);
      leanOsLiveRoom.setSearchQuery(q);
      socLiveRoom.setSearchQuery(q);
    });
  }
  if (liveJumpStartBtn) {
    liveJumpStartBtn.addEventListener('click', () => {
      mainLiveRoom.jumpToStart();
      leanOsLiveRoom.jumpToStart();
      socLiveRoom.jumpToStart();
    });
  }
  if (liveJumpEndBtn) {
    liveJumpEndBtn.addEventListener('click', () => {
      mainLiveRoom.jumpToEnd();
      leanOsLiveRoom.jumpToEnd();
      socLiveRoom.jumpToEnd();
    });
  }
  if (telCohortGroupEl) {
    telCohortGroupEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.fbtn');
      if (!btn?.dataset.cohort) return;
      telCohort =
        btn.dataset.cohort === 'all'
          ? 'all'
          : btn.dataset.cohort === 'agents'
            ? 'agents'
            : btn.dataset.cohort === 'bots'
              ? 'bots'
              : 'human';
      telCohortUserPicked = true;
      renderTelemetryTables();
    });
  }
  if (hudTelAgentsBtn) {
    hudTelAgentsBtn.addEventListener('click', () => {
      telCohort = telCohort === 'agents' ? 'human' : 'agents';
      telCohortUserPicked = true;
      renderTelemetryTables();
    });
  }
  if (radarViewAgentsBtn) {
    radarViewAgentsBtn.addEventListener('click', () => {
      telCohort = 'agents';
      telCohortUserPicked = true;
      renderTelemetryTables();
    });
  }
  if (radarViewBotsBtn) {
    radarViewBotsBtn.addEventListener('click', () => {
      telCohort = 'bots';
      telCohortUserPicked = true;
      renderTelemetryTables();
    });
  }
  if (telSearchEl) {
    telSearchEl.addEventListener('input', () => {
      telSearchQuery = telSearchEl.value;
      telPinnedTop = true;
      telUnseenLive = 0;
      syncTelJumpChrome();
      if (evStreamEl) evStreamEl.scrollTop = 0;
      renderTelEvents();
      // Searching full forever history lazily hydrates all remaining older pages back to #1
      if (telSearchQuery.trim() && !telHydratedAll && currentMode === 'telemetry') {
        hydrateAllTelemetryHistory(Infinity);
      }
    });
  }
  if (telJumpLiveBtn) {
    telJumpLiveBtn.addEventListener('click', () => {
      telPinnedTop = true;
      telUnseenLive = 0;
      syncTelJumpChrome();
      if (evStreamEl) evStreamEl.scrollTop = 0;
      renderTelEventsWindow();
    });
  }
  if (telJumpOldestBtn) {
    telJumpOldestBtn.addEventListener('click', async () => {
      telPinnedTop = false;
      if (!telHydratedAll && currentMode === 'telemetry') {
        await hydrateAllTelemetryHistory(Infinity);
      }
      if (evStreamEl) {
        evStreamEl.scrollTop = Math.max(0, telMatchedIndices.length * TEL_ROW_H - evStreamEl.clientHeight);
      }
      renderTelEventsWindow();
    });
  }
  // Flush any coalesced/deferred UI renders once when a backgrounded tab becomes visible again (zero background LoAFs)
  document.addEventListener('visibilitychange', () => {
    if (!isPageVisible()) return;
    mainLiveRoom.flushOnVisible();
    leanOsLiveRoom.flushOnVisible();
    socLiveRoom.flushOnVisible();
    if (indexLiveDirty) requestAnimationFrame(flushIndexLiveRefresh);
    if (buildRenderDirty) requestAnimationFrame(flushBuildTelemetryRender);
    if (leanOsRigDirty) requestAnimationFrame(flushLeanOsRigRender);
    if (currentMode === 'telemetry') {
      if (telTablesDirty) {
        telTablesDirty = false;
        requestAnimationFrame(renderTelemetryTables);
      }
      if (telEventsDirty) {
        telEventsDirty = false;
        requestAnimationFrame(renderTelEvents);
      }
    }
  });
  if (buildRunSelectEl) {
    buildRunSelectEl.addEventListener('change', () => {
      if (buildRunSelectEl.value) selectBuildRun(buildRunSelectEl.value);
    });
  }
  if (rvLiveToggleBtn) {
    rvLiveToggleBtn.addEventListener('click', () => {
      if (!kernelDrawerEl.hidden) ensureKernelDrawer(false);
      toggleLive();
    });
  }
  if (rvViewRtlBtn) {
    rvViewRtlBtn.addEventListener('click', () => openSiliconView('physproof_rv64_fsm', 'block'));
  }

  tblHdrEl.addEventListener('click', (e) => {
    const th = e.target.closest('.th-sort');
    if (!th || !th.dataset.sort) return;
    const nextSort = parseInt(th.dataset.sort, 10);
    if (nextSort === sortMode) {
      sortDir = sortDir === 0 ? 1 : 0;
    } else {
      sortMode = nextSort;
      sortDir = 0;
    }
    sortSelect.value = String(sortMode);
    syncLiveConnections();
    runSearch(true);
  });

  el('copy-build').addEventListener('click', async () => {
    const cmd = meta?.build_cmd || 'lake exe cache get && lake build';
    try {
      await navigator.clipboard.writeText(cmd);
      const code = el('build-cmd');
      code.textContent = 'COPIED ✓';
      setTimeout(() => (code.textContent = cmd), 1100);
    } catch (_) {}
  });

  // Collapsible Index HUD strip + interactive click filters
  const setHudCollapsed = (collapsed) => {
    hudEl.classList.toggle('is-collapsed', collapsed);
    if (hudCompactEl) hudCompactEl.hidden = !collapsed;
    if (hudToggleBtn) hudToggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    try { localStorage.setItem('ppl_hud_collapsed', collapsed ? '1' : '0'); } catch (_) {}
  };
  try {
    if (localStorage.getItem('ppl_hud_collapsed') === '1') setHudCollapsed(true);
  } catch (_) {}
  if (hudToggleBtn) hudToggleBtn.addEventListener('click', () => setHudCollapsed(true));
  if (hudExpandBtn) hudExpandBtn.addEventListener('click', () => setHudCollapsed(false));

  const hudModsBtn = el('hud-cell-mods');
  const hudPureBtn = el('hud-cell-pure');
  const hudSorryBtn = el('hud-cell-sorry');
  const hudAxiomsBtn = el('hud-cell-axioms');
  const hudPillarsBtn = el('hud-cell-pillars');
  if (hudModsBtn) {
    hudModsBtn.addEventListener('click', () => {
      reqFlags = 0; forbidFlags = 0; scopeFilter = -1; liveOnlyFilter = false; areaFilter = -1;
      areaSelect.value = '-1'; qInput.value = '';
      setCustomModuleFilter(null);
      syncFilterUi(); syncLiveConnections(); runSearch(true);
    });
  }
  if (hudPureBtn) {
    hudPureBtn.addEventListener('click', () => {
      reqFlags = reqFlags === FLAG_TRANS_PURE ? 0 : FLAG_TRANS_PURE;
      forbidFlags = 0; liveOnlyFilter = false;
      syncFilterUi(); syncLiveConnections(); runSearch(true);
    });
  }
  if (hudSorryBtn) {
    hudSorryBtn.addEventListener('click', () => applyAuditPreset('top-sorry'));
  }
  if (hudAxiomsBtn) {
    hudAxiomsBtn.addEventListener('click', () => {
      reqFlags = reqFlags === FLAG_AXIOM ? 0 : FLAG_AXIOM;
      forbidFlags = 0; liveOnlyFilter = false;
      syncFilterUi(); syncLiveConnections(); runSearch(true);
    });
  }
  if (hudPillarsBtn) {
    hudPillarsBtn.addEventListener('click', () => applyAuditPreset('pillars'));
  }

  el('copy-sql').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(el('sql-snippet').textContent);
      el('copy-sql').textContent = 'COPIED ✓';
      setTimeout(() => (el('copy-sql').textContent = 'COPY SQL'), 1000);
    } catch (_) {}
  });

  const toggleSqlBtn = el('toggle-sql');
  const sqlSnippetEl = el('sql-snippet');
  if (toggleSqlBtn && sqlSnippetEl) {
    toggleSqlBtn.addEventListener('click', () => {
      const willShow = sqlSnippetEl.hidden;
      sqlSnippetEl.hidden = !willShow;
      toggleSqlBtn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      toggleSqlBtn.textContent = willShow ? 'SQL ▴' : 'SQL ▾';
    });
  }

  el('brand-home').addEventListener('click', (e) => {
    e.preventDefault();
    if (!livePaneEl.hidden) toggleLive(false);
    if (!kernelDrawerEl.hidden) ensureKernelDrawer(false);
    switchView('index');
  });
  tabIndexBtn.addEventListener('click', () => openTabView('index', false));
  tabGraphBtn.addEventListener('click', () => openTabView('graph', true));
  liveToggleBtn.addEventListener('click', () => {
    if (!kernelDrawerEl.hidden) ensureKernelDrawer(false);
    toggleLive();
  });
  if (liveCloseBtn) liveCloseBtn.addEventListener('click', () => toggleLive(false));
  tabTelBtn.addEventListener('click', () => openTabView('telemetry', true));
  tabRiscvBtn.addEventListener('click', () => openTabView('riscv', true));
  if (tabSocBtn) tabSocBtn.addEventListener('click', () => openTabView('soc', true));
  if (tabJournalBtn) tabJournalBtn.addEventListener('click', () => openTabView('journal', true));
  if (headShaBtn) {
    headShaBtn.addEventListener('click', () => openJournalFocus({ latestMilestone: true }));
  }
  if (telOpenJournalBtn) {
    telOpenJournalBtn.addEventListener('click', () => openJournalFocus({ sectionId: 'journal-history' }));
  }
  if (tabControlBtn) tabControlBtn.addEventListener('click', () => openTabView('control', true));
  verifyToggleBtn.addEventListener('click', () => ensureKernelDrawer());
  kernelCloseBtn.addEventListener('click', () => ensureKernelDrawer(false));
  graphRelaxBtn.addEventListener('click', () => {
    const next = graphRelaxBtn.getAttribute('aria-pressed') !== 'true';
    graphRelaxBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
    graphController?.setRelax(next);
  });
  graphResetBtn.addEventListener('click', () => graphController?.resetView());

  window.addEventListener('hashchange', () => {
    if (location.hash === '#telemetry') switchView('telemetry');
    else if (location.hash === '#graph') switchView('graph');
    else if (location.hash === '#os' || location.hash === '#riscv') switchView('riscv');
    else if (location.hash === '#soc') switchView('soc');
    else if (location.hash === '#journal' || location.hash === '#control') switchView('journal');
    else if (location.hash === '#verify') ensureKernelDrawer(true);
    else if (location.hash === '#live') toggleLive(true, 'parallel');
    else if (location.hash === '#live-physproof') toggleLive(true, 'main');
    else if (location.hash === '#live-lean-os') toggleLive(true, 'lean-os');
    else if (location.hash === '#live-soc') toggleLive(true, 'soc');
    else switchView('index');
  });

  window.addEventListener('keydown', (e) => {
    const activeTag = document.activeElement?.tagName;
    const inInput = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      if (currentMode === 'graph' && graphController?.focusSearch) {
        graphController.focusSearch();
        return;
      }
      if (currentMode !== 'index') switchView('index');
      qInput.focus();
      qInput.select();
      return;
    }
    if (!inInput && e.key === '/') {
      e.preventDefault();
      if (currentMode === 'graph' && graphController?.focusSearch) {
        graphController.focusSearch();
        return;
      }
      if (currentMode !== 'index') switchView('index');
      qInput.focus();
      return;
    }
    if (currentMode === 'graph' && !inInput) {
      if (e.key === ' ') {
        e.preventDefault();
        graphController?.togglePlay();
        return;
      }
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        el('graph-follow')?.click();
        return;
      }
    }
    if (e.key === 'Escape') {
      if (agentsPop && !agentsPop.hidden) {
        setAgentsOpen(false);
      } else if (stackPop && !stackPop.hidden) {
        setStackOpen(false);
      } else if (shortcutsPop && !shortcutsPop.hidden) {
        setShortcutsOpen(false);
      } else if (moreFiltersPop && !moreFiltersPop.hidden) {
        moreFiltersPop.hidden = true;
        moreFiltersBtn?.setAttribute('aria-expanded', 'false');
      } else if (document.activeElement === qInput && qInput.value) {
        qInput.value = '';
        runSearch(true);
      } else if (inInput) {
        document.activeElement?.blur?.();
        if (currentMode === 'index') viewportEl.focus();
      } else if (modDossierEl && !modDossierEl.hidden) {
        closeModuleDossier();
      } else if (!kernelDrawerEl.hidden) {
        ensureKernelDrawer(false);
      } else if (currentMode !== 'index') {
        switchView('index');
      } else if (!livePaneEl.hidden) {
        toggleLive(false);
      }
      return;
    }
    if (!inInput && e.key === '?') { e.preventDefault(); setStackOpen(false); setAgentsOpen(false); setShortcutsOpen(shortcutsPop ? shortcutsPop.hidden : false); return; }
    if (!inInput && e.key === '0') { e.preventDefault(); setShortcutsOpen(false); setAgentsOpen(false); setStackOpen(stackPop ? stackPop.hidden : false); return; }
    if (!inInput && e.key.toLowerCase() === 'a') { e.preventDefault(); setShortcutsOpen(false); setStackOpen(false); setAgentsOpen(agentsPop ? agentsPop.hidden : false); return; }
    if (!inInput && e.key === '1') { e.preventDefault(); switchView('index'); return; }
    if (!inInput && (e.key === '2' || e.key.toLowerCase() === 'g')) { e.preventDefault(); switchView(currentMode === 'graph' ? 'index' : 'graph'); return; }
    if (!inInput && (e.key === '3' || e.key.toLowerCase() === 'l')) { e.preventDefault(); toggleLive(); return; }
    if (!inInput && (e.key === '4' || e.key.toLowerCase() === 't')) {
      e.preventDefault();
      switchView(currentMode === 'telemetry' ? 'index' : 'telemetry');
      return;
    }
    if (!inInput && (e.key === '5' || e.key.toLowerCase() === 'r' || e.key.toLowerCase() === 'o')) {
      e.preventDefault();
      switchView(currentMode === 'riscv' ? 'index' : 'riscv');
      return;
    }
    if (!inInput && (e.key === '6' || e.key.toLowerCase() === 's')) {
      e.preventDefault();
      switchView(currentMode === 'soc' ? 'index' : 'soc');
      return;
    }
    if (!inInput && (e.key === '7' || e.key.toLowerCase() === 'j')) {
      e.preventDefault();
      switchView(currentMode === 'journal' ? 'index' : 'journal');
      return;
    }
    if (!inInput && (e.key === '8' || e.key.toLowerCase() === 'c')) {
      e.preventDefault();
      switchView(currentMode === 'control' ? 'index' : 'control');
      return;
    }
    if (!inInput && e.key.toLowerCase() === 'v') { e.preventDefault(); ensureKernelDrawer(); return; }
    if (currentMode !== 'index') return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(activeCursor + 1); return; }
    if (e.key === 'ArrowUp' || (!inInput && e.key === 'k')) { e.preventDefault(); setCursor(activeCursor - 1); return; }
    if (e.key === 'PageDown') {
      e.preventDefault();
      setCursor(activeCursor + Math.max(1, Math.floor(viewportEl.clientHeight / rowHeight) - 2));
      return;
    }
    if (e.key === 'PageUp') {
      e.preventDefault();
      setCursor(activeCursor - Math.max(1, Math.floor(viewportEl.clientHeight / rowHeight) - 2));
      return;
    }
    if (e.key === ' ' && !inInput && activeCount > 0) {
      e.preventDefault();
      openModuleDossier(activeIds[activeCursor]);
      return;
    }
    if (e.key === 'Enter' && !inInput && activeCount > 0) {
      const m = rows[activeIds[activeCursor]];
      if (m) window.open(m.url, '_blank', 'noopener');
    }
  });
}

async function boot() {
  const tBoot = performance.now();
  readRowHeight();
  wireEvents();

  // Read Worker-injected single-RTT bootstrap payload (live R2 meta + inlined 1.6 KB Rust Wasm + live status)
  let baked = null;
  const bootEl = document.getElementById('ppl-boot');
  if (bootEl?.textContent) {
    try { baked = JSON.parse(bootEl.textContent); } catch (_) {}
  }

  const mem = new WebAssembly.Memory({ initial: 32, maximum: 32 });
  // Match `<link rel="preload" href="/physproof.bin" as="fetch" crossorigin="anonymous">`
  // Per WHATWG Fetch spec, crossorigin="anonymous" uses mode:"cors" + credentials:"same-origin" (ZERO double-fetch!)
  const binPromise = fetch('/physproof.bin', { mode: 'cors', credentials: 'same-origin' })
    .then((r) => (r.ok ? r : fetch('/data/physproof.bin')))
    .then((r) => r.arrayBuffer());
  const wasmPromise = baked?.wasmB64
    ? Promise.resolve(base64ToBytes(baked.wasmB64))
    : fetch('/physproof.wasm').then((r) => r.arrayBuffer());
  const metaPromise = baked?.meta
    ? Promise.resolve(baked.meta)
    : fetch('/data/meta.json').then((r) => r.json());

  const [wasmBytes, binBuf, metaJson] = await Promise.all([wasmPromise, binPromise, metaPromise]);
  meta = metaJson;
  if (baked?.live || baked?.liveLeanOs || baked?.liveSoc) updateLiveHeader(baked.live, baked.liveLeanOs, baked.liveSoc);
  if (baked?.build) {
    if (currentMode === 'telemetry' || !livePaneEl.hidden) {
      renderBuildTelemetry(baked.build);
    } else {
      latestBuild = baked.build;
      if (baked.build.run_id && Array.isArray(baked.build.samples)) {
        buildSnapshotsByRunId.set(baked.build.run_id, baked.build);
      }
      syncIndexLivePresetChrome();
    }
  }
  if (baked?.buildLeanOs) {
    latestLeanOsBuild = baked.buildLeanOs;
    if (!livePaneEl.hidden) renderCompactRigStrip(baked.buildLeanOs, leanOsRigEls, 'LEAN-OS');
  }

  const { instance } = await WebAssembly.instantiate(wasmBytes, { env: { memory: mem } });
  wasmInstance = instance;

  const u8 = new Uint8Array(mem.buffer);
  u8.set(new Uint8Array(binBuf), BIN_PTR);
  const modCount = wasmInstance.exports.init();

  queryView = new Uint8Array(mem.buffer, QUERY_PTR, 768);
  outU32 = new Uint32Array(mem.buffer, OUT_PTR, 2048);

  const dv = new DataView(mem.buffer);
  const binVer = dv.getUint32(BIN_PTR + 4, true);
  const isV3 = binVer >= 3;
  const stride = isV3 ? 32 : 24;
  const recBase = BIN_PTR + dv.getUint32(BIN_PTR + 44, true);
  const strBase = BIN_PTR + dv.getUint32(BIN_PTR + 48, true);

  // Lazy PPL3 row decoder: decodes ONLY visible viewport rows during boot (~35 vs 1,425 -> sub-5ms cold boot!)
  const areaNameById = new Map((meta?.areas || []).map((a) => [a.id, a.name]));
  const rawRows = new Array(modCount);
  const decodePplRow = (i) => {
    const r = recBase + i * stride;
    const off = dv.getUint32(r, true);
    const plen = dv.getUint16(r + 4, true);
    const dlen = dv.getUint16(r + 6, true);
    const loc = dv.getUint32(r + 8, true);
    const decls = dv.getUint16(r + 12, true);
    const areaId = dv.getUint16(r + 14, true);
    let theorems = 0;
    let flags = 0;
    let blast = 0;
    let sorrys = 0;
    let axioms = 0;
    let impOut = 0;
    let impIn = 0;
    let age = 0;
    let depth = 0;
    let commits = 1;
    let debtHop = 15;
    let scopeIdx = -1;

    if (isV3) {
      theorems = dv.getUint16(r + 16, true);
      flags = dv.getUint16(r + 18, true);
      blast = dv.getUint16(r + 20, true);
      sorrys = dv.getUint8(r + 24);
      axioms = dv.getUint8(r + 25);
      impOut = dv.getUint8(r + 26);
      impIn = dv.getUint8(r + 27);
      age = dv.getUint8(r + 28);
      depth = dv.getUint8(r + 29);
      commits = dv.getUint8(r + 30);
      const mp = dv.getUint8(r + 31);
      debtHop = mp & 0x0f;
      const sNib = (mp >>> 4) & 0x0f;
      scopeIdx = sNib > 0 ? sNib - 1 : -1;
    } else {
      sorrys = dv.getUint8(r + 16);
      axioms = dv.getUint8(r + 17);
      impOut = dv.getUint8(r + 18);
      impIn = dv.getUint8(r + 19);
      flags = dv.getUint8(r + 20);
      age = dv.getUint8(r + 21);
    }

    const path = decoder.decode(u8.subarray(strBase + off, strBase + off + plen));
    const desc = dlen
      ? decoder.decode(u8.subarray(strBase + off + plen + 1, strBase + off + plen + 1 + dlen))
      : '';
    const vendored = (flags & FLAG_VENDOR) !== 0;
    const status = sorrys > 0 ? `SORRY:${sorrys}` : axioms > 0 ? `AXIOM:${axioms}` : vendored ? 'VENDOR' : 'PURE';
    const statClass = sorrys > 0 ? 'c-sorry' : axioms > 0 ? 'c-ax' : vendored ? '' : 'c-pure';
    const trustSuffix = (flags & FLAG_UNSAFE)
      ? ' !U'
      : (flags & FLAG_ND)
        ? ' !ND'
        : (flags & FLAG_GUARDED)
          ? ' ·G'
          : '';
    const statusRich = `${status}${trustSuffix}`;
    const trustStr = (flags & FLAG_UNSAFE)
      ? '!UNSAFE'
      : (flags & FLAG_ND)
        ? '!ND'
        : (flags & FLAG_GUARDED)
          ? 'GUARD'
          : vendored
            ? 'VEND'
            : 'STD';
    const trustClass = (flags & (FLAG_UNSAFE | FLAG_ND))
      ? 'c-ax'
      : (flags & FLAG_GUARDED)
        ? 'c-pure'
        : '';

    let blastStr = '—';
    let blastClass = '';
    if (sorrys > 0) {
      blastStr = `↓${blast}`;
      blastClass = 'c-sorry';
    } else if (axioms > 0) {
      blastStr = `↓${blast}`;
      blastClass = 'c-ax';
    } else if ((flags & FLAG_TRANS_TAINT) !== 0) {
      blastStr = `~${debtHop}h`;
      blastClass = 'c-sorry';
    } else if (!vendored) {
      blastStr = '100%';
      blastClass = 'c-pure';
    }

    const thmPct = decls > 0 ? Math.round((100 * theorems) / decls) : 0;
    const scopeGrade = scopeIdx >= 0 ? SCOPE_GRADES[scopeIdx] || '' : '';
    const scopeStr = scopeGrade ? (SCOPE_SHORT[scopeGrade] || scopeGrade.toUpperCase()) : '—';
    const scopeClass = scopeGradeClass(scopeGrade);
    const auditFlags = [
      (flags & FLAG_PILLAR) ? 'PP' : '',
      (flags & FLAG_SCOPED) ? 'SCP' : '',
      (flags & FLAG_PERM_GAP) ? 'GAP' : '',
    ].filter(Boolean);

    const ageStr = fmtAge(age);
    const mobileStatStr = sorrys > 0 || axioms > 0
      ? `${status} · ↓${blast}`
      : (flags & FLAG_TRANS_TAINT)
        ? `${status} · ~${debtHop}h`
        : !vendored
          ? `${status}${trustSuffix} · ⊤`
          : 'VENDOR';
    const mobileMetaStr = `L${depth} · ${theorems}t · ${fmtCompactNum(loc)}`;

    const row = {
      path,
      desc,
      vendored,
      areaId,
      area: areaNameById.get(areaId) || '(Root)',
      age,
      loc,
      decls,
      theorems,
      sorrys,
      axioms,
      flags,
      blast,
      depth,
      commits,
      debtHop,
      scopeIdx,
      scopeGrade,
      locStr: String(loc),
      declsStr: String(decls),
      thmDeclStr: `${theorems}/${decls}`,
      thmPctStr: decls > 0 ? `${thmPct}%` : '—',
      depthStr: `L${depth}`,
      impStr: `${impIn}/${impOut}`,
      blastStr,
      blastClass,
      status,
      statusRich,
      statClass,
      trustStr,
      trustClass,
      scopeStr,
      scopeClass,
      churnStr: `${commits}r`,
      auditFlagsStr: auditFlags.length ? auditFlags.join(' ') : '—',
      auditFlagsClass: (flags & FLAG_PILLAR) ? 'c-pillar' : (flags & FLAG_PERM_GAP) ? 'c-sorry' : '',
      ageStr,
      ageRevStr: `${ageStr}·${commits}`,
      mobileStatStr,
      mobileMetaStr,
      url: '',
    };
    row.url = githubUrlFor(row);
    rawRows[i] = row;
    pathToRowId.set(path, i);
    return row;
  };

  pathToRowId = new Map();
  let pathMapComplete = false;
  const ensureFullPathMap = () => {
    if (pathMapComplete) return;
    pathMapComplete = true;
    for (let i = 0; i < modCount; i++) {
      if (rawRows[i]) continue;
      const r = recBase + i * stride;
      const off = dv.getUint32(r, true);
      const plen = dv.getUint16(r + 4, true);
      const path = decoder.decode(u8.subarray(strBase + off, strBase + off + plen));
      pathToRowId.set(path, i);
    }
  };
  const origGet = pathToRowId.get.bind(pathToRowId);
  pathToRowId.get = (k) => {
    const v = origGet(k);
    if (v !== undefined || pathMapComplete) return v;
    ensureFullPathMap();
    return origGet(k);
  };

  rows = new Proxy(rawRows, {
    get(target, prop, receiver) {
      if (typeof prop === 'string') {
        const idx = Number(prop);
        if (Number.isInteger(idx) && idx >= 0 && idx < modCount) {
          return target[idx] || decodePplRow(idx);
        }
      }
      return Reflect.get(target, prop, receiver);
    },
  });

  // Warm path lookup index & lazy educational OLED tooltip engine after first paint (0ms cold-boot cost!)
  let tooltipsPromise = null;
  let initialHoverTarget = null;
  const ensureTooltipsLoaded = () => {
    if (!tooltipsPromise) {
      tooltipsPromise = import(assetUrl('/tooltips.js'))
        .then((mod) => {
          if (typeof mod.initTooltips === 'function') mod.initTooltips(initialHoverTarget);
        })
        .catch(() => {
          tooltipsPromise = null;
        });
    }
    return tooltipsPromise;
  };
  document.addEventListener(
    'pointerover',
    (e) => {
      if (e.pointerType !== 'touch' && e.target?.nodeType === 1) initialHoverTarget = e.target;
      ensureTooltipsLoaded();
    },
    { once: true, passive: true }
  );
  document.addEventListener('focusin', () => ensureTooltipsLoaded(), { once: true, passive: true });

  const runIdle = window.requestIdleCallback || ((fn) => setTimeout(fn, 120));
  runIdle(() => {
    // Decode remaining rows once post-paint and unwrap Proxy so hot loops in #graph/#index run on dense V8 array!
    for (let i = 0; i < modCount; i++) {
      if (!rawRows[i]) decodePplRow(i);
    }
    pathMapComplete = true;
    rows = rawRows;
    renderHudMicroViz(rawRows);
  });

  populateHeader(baked?.edge);
  syncFilterUi();
  // Create & position the 52 virtual row slots in the SAME synchronous turn as first render -> 0.000 CLS!
  initPool();
  syncResponsiveIndexPreset(false);
  const firstSearchUs = +Math.max(1, runSearch(true)).toFixed(1);
  const bootMs = +(performance.now() - tBoot).toFixed(1);
  coldBootMsLast = bootMs;
  const wasmLen = wasmBytes.byteLength || baked?.wasmBytes || 0;
  el('stat-perf').title = `Single-URL boot: ${bootMs} ms | Inlined Wasm: ${wasmLen} B`;
  renderEngineHudViz();

  if (location.hash === '#telemetry') switchView('telemetry');
  else if (location.hash === '#graph') switchView('graph');
  else if (location.hash === '#os' || location.hash === '#riscv') switchView('riscv');
  else if (location.hash === '#soc') switchView('soc');
  else if (location.hash === '#journal' || location.hash === '#control') switchView('journal');
  else if (location.hash === '#verify') ensureKernelDrawer(true);
  else if (location.hash === '#live') toggleLive(true, 'parallel');
  else if (location.hash === '#live-physproof') toggleLive(true, 'main');
  else if (location.hash === '#live-lean-os') toggleLive(true, 'lean-os');
  else if (location.hash === '#live-soc') toggleLive(true, 'soc');

  import(assetUrl('/telemetry.js'))
    .then(({ startTelemetry }) =>
      startTelemetry({ coldBootMs: bootMs, wasmBytes: wasmLen, wasmSearchUs: firstSearchUs })
    )
    .catch(() => {});

  // Strictly post-paint zero-cost WebMCP registration ONLY for agentic browsers exposing modelContext
  if ('modelContext' in navigator || 'modelContext' in document) {
    runIdle(() => {
      import(assetUrl('/webmcp.js'))
        .then((mod) => {
          if (typeof mod.registerWebMcpTools === 'function') mod.registerWebMcpTools();
        })
        .catch(() => {});
    });
  }

  // Strictly post-paint idle enrichment: PP-XXXX tags, scopes, BibTeX, nanoda_lib badges & /soc.json Silicon links
  runIdle(() => {
    Promise.allSettled([
      ensureTagsManifestLoaded(),
      ensureProofsManifestLoaded(),
      ensureSocManifestLoaded(),
    ]).then(([tagsRes, proofsRes, socRes]) => {
      let dirty = false;
      if (tagsRes.status === 'fulfilled' && tagsRes.value) {
        dirty = true;
      }
      if (proofsRes.status === 'fulfilled' && Array.isArray(proofsRes.value?.proofs)) {
        dirty = true;
        const spCnt = el('stack-proof-cnt');
        if (spCnt) spCnt.textContent = String(proofsRes.value.proofs.length);
        if (pathMapComplete) renderHudMicroViz(rawRows);
      }
      if (socRes.status === 'fulfilled' && socRes.value) {
        dirty = true;
      }
      if (dirty && currentMode === 'index') {
        renderPool(true);
        if (openDossierId >= 0) openModuleDossier(openDossierId);
      }
    });
  });
}

boot().catch((err) => {
  matchCountEl.textContent = 'LOAD ERR';
  console.error('physproof-live boot failed:', err);
});
