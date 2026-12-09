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

const FLAG_PURE = 1, FLAG_SORRY = 2, FLAG_AXIOM = 4, FLAG_VENDOR = 8, FLAG_TRANS_PURE = 16, FLAG_TRANS_TAINT = 32;
const FLAG_GUARDED = 64, FLAG_ND = 128, FLAG_PILLAR = 256, FLAG_SCOPED = 512, FLAG_PERM_GAP = 1024, FLAG_UNSAFE = 2048;
const SCOPE_GRADES = ['whole', 'more_general', 'clauses', 'special_case', 'conditional_on', 'toy_model', 'statement_only', 'refutes'];
const SCOPE_SHORT = { whole: 'WHOLE', more_general: 'MORE+', clauses: 'CLAUSE', special_case: 'SPEC', conditional_on: 'COND', toy_model: 'TOY', statement_only: 'STMT', refutes: 'REFUTE' };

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
    { label: 'STATUS', sort: 5, tip: 'Local purity, sorry/axiom count, guard (·G), native_decide (!ND), or Wasm kernel verifier (·K)' },
    { label: 'TRUST', sort: 5, cls: 'c-w', tip: 'Trust surface: WASM, GUARD (assert_pure_kernel), STD, !ND, !UNSAFE' },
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
    { label: 'STATUS', sort: 5, tip: 'Local purity, sorry/axiom count, guard (·G), native_decide (!ND), or Wasm kernel verifier (·K)' },
    { label: 'AGE·R', sort: 4, num: true, cls: 'hide-md', tip: 'Days since last commit · total git revisions' },
    { label: 'DESCRIPTION', sort: -1, cls: 'hide-sm', tip: '1-line /-! module docstring' },
  ],
  audit: [
    { label: 'MODULE', sort: 0, tip: 'Lean 4 module path' },
    { label: 'THM%', sort: 9, num: true, tip: 'Share of declarations that are theorems or lemmas' },
    { label: 'DEPTH', sort: 7, num: true, tip: 'Topological proof depth' },
    { label: 'BLAST', sort: 6, num: true, tip: 'Transitive purity or downstream debt blast radius' },
    { label: 'TRUST', sort: 5, tip: 'Trust surface: WASM, GUARD (assert_pure_kernel), STD, !ND, !UNSAFE' },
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
const indexActiveFilterEl = el('index-active-filter');
const indexActiveFilterTxtEl = el('index-active-filter-txt');
const indexActiveClearBtn = el('index-active-clear');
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
const labViewEl = el('lab-view');
const livePaneEl = el('live-pane');
const kernelDrawerEl = el('kernel-drawer');
const telemetryViewEl = el('telemetry-view');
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
const tabLabBtn = el('tab-lab');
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
const shortcutsBtn = el('shortcuts-btn');
const shortcutsPop = el('shortcuts-pop');
const shortcutsCloseBtn = el('shortcuts-close');
const stackToggleBtn = el('stack-toggle');
const stackPop = el('stack-pop');
const stackCloseBtn = el('stack-close');
const agentsToggleBtn = el('agents-toggle');
const agentsPop = el('agents-pop');
const agentsCloseBtn = el('agents-close');
const telOpenAgentsBtn = el('tel-open-agents');
const agPopOpenTelBtn = el('ag-pop-open-tel');
const agTestMcpBtn = el('ag-test-mcp');
const agMcpTestOutEl = el('ag-mcp-test-out');
const agCopyMcpUrlBtn = el('ag-copy-mcp-url');
const agCopyMcpJsonBtn = el('ag-copy-mcp-json');
const agCopyMdCurlBtn = el('ag-copy-md-curl');
const liveStatusEl = el('live-status-text');
const rvViewRtlBtn = el('rv-view-rtl');
const rvLiveToggleBtn = el('rv-live-toggle');
const rvLiveLabelEl = el('rv-live-label');
const isPageVisible = () => document.visibilityState === 'visible';

let latestBuild = null;
let latestLeanOsBuild = null;
const buildSnapshotsByRunId = new Map();
const recentMainTraceEvents = [];
const recentSocTraceEvents = [];
let mainSessionActive = false;
let bakedLiveSessions = null;
let setAgentsOpenRef = () => {};

let wasmInstance = null;
let wasmMemory = null;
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
let lastKnownScrollTop = 0;
let engineVizScheduled = false;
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
let customModuleSet = null; // { label: string, paths: Set<string> } | null
let controlController = null;
let controlLoading = false;
let labController = null;
let labLoading = false;
let kernelVerifier = null;
let dossierUi = null;
let dossierUiPromise = null;
let liveUi = null;
let liveUiPromise = null;
let telemetryUi = null;
let telemetryUiPromise = null;
let leanViewer = null;
let leanViewerP = null;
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

async function openLeanViewer(modPath, opts = {}) {
  if (!modPath) return;
  if (!leanViewer) {
    leanViewerP ||= import(assetUrl('/lean_viewer.js')).then((m) => (leanViewer = m.createLeanViewer({
      assetUrl, getMeta: () => meta, getRows: () => rows, getPathToRowId: () => pathToRowId,
      getHeadSha: (r) => (r === 'physproof' ? meta?.head_sha : 'main'),
      colabByMod, builtWallByMod, liveTracesByMod, getLatestBuild: () => latestBuild,
      openModuleDossier, flyToGraphModule, ensureKernelDrawer, getProofMap: () => proofMap,
    })));
    await leanViewerP;
  }
  leanViewer?.open(modPath, opts);
}

async function openSiliconView(blockId = null, targetView = 'block', targetLens = null) {
  switchView('soc');
  await ensureSocMounted();
  if (socController?.focusBlock && blockId) {
    socController.focusBlock(blockId, targetView, targetLens);
  }
}

const pool = [];
function initPool(minCount = 0) {
  const vh = viewportEl?.clientHeight || window.innerHeight || 1080;
  const target = Math.max(POOL_SIZE, minCount, Math.ceil(vh / Math.max(18, rowHeight)) + 16);
  if (pool.length >= target) return;
  const frag = document.createDocumentFragment();
  for (let i = pool.length; i < target; i++) {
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
    btnVer.textContent = 'K';
    btnVer.title = 'Verify in browser Lean 4 kernel (nanoda_lib Wasm)';
    btnVer.hidden = true;

    const btnSrc = document.createElement('button');
    btnSrc.type = 'button';
    btnSrc.className = 'r-act r-act-src';
    btnSrc.textContent = '‹›';
    btnSrc.title = 'Open beautified Lean 4 source viewer';

    sActs.append(btnGraph, btnVer, btnSrc);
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
      btnSrc,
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
      t: new Array(15),
      c: new Array(15),
      hPp: true,
      hSil: true,
      hDot: true,
      hVer: true,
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
    btnSrc.addEventListener('click', (e) => {
      e.stopPropagation();
      if (slot.boundIdx >= 0 && rows[slot.boundIdx]) openLeanViewer(rows[slot.boundIdx].path);
    });

    pool.push(slot);
    frag.appendChild(rowEl);
  }
  spacerEl.appendChild(frag);
}

const setCell = (node, slot, idx, txt, cls) => {
  if (slot.t[idx] !== txt) { slot.t[idx] = txt; node.textContent = txt; }
  if (slot.c[idx] !== cls) { slot.c[idx] = cls; node.className = cls; }
};

function bindRowSlot(slot, modId) {
  const m = rows[modId];
  slot.sPath.textContent = m.path;
  slot.sDesc.textContent = m.desc;

  const mTags = tagsByModPath.get(m.path);
  if (mTags && mTags.length) {
    slot.sPp.textContent = mTags[0].id;
    slot.sPp.title = mTags.map((t) => `${t.id}: ${t.label}`).join(' · ');
    if (slot.hPp) { slot.sPp.hidden = false; slot.hPp = false; }
  } else if (!slot.hPp) {
    slot.sPp.hidden = true; slot.hPp = true;
  }

  const silInfo = siliconTheoryMap.get(m.path);
  if (silInfo) {
    slot.sSil.title = `Grounded in PhysProof-SoC RTL: ${silInfo.label} (click to open #soc)`;
    if (slot.hSil) { slot.sSil.hidden = false; slot.hSil = false; }
  } else if (!slot.hSil) {
    slot.sSil.hidden = true; slot.hSil = true;
  }

  const traces = liveTracesByMod.get(m.path);
  const cb = colabByMod.get(m.path);
  const hideDot = !(traces?.length || cb);
  if (slot.hDot !== hideDot) { slot.sLdot.hidden = hideDot; slot.hDot = hideDot; }

  const pr = proofMap.get(m.path);
  const hideVer = !pr;
  if (slot.hVer !== hideVer) { slot.btnVer.hidden = hideVer; slot.hVer = hideVer; }

  const isCompact = isCompactViewport();
  if (colPreset === 'wide' && !isCompact) {
    const bw = builtWallByMod.get(m.path);
    const wallMs = cb?.elapsed_ms > 0 ? cb.elapsed_ms : bw?.ms || 0;
    setCell(slot.s1, slot, 1, m.locStr, 'c-num c-s1');
    setCell(slot.s2, slot, 2, m.thmDeclStr, 'c-num c-s2');
    setCell(slot.s3, slot, 3, m.thmPctStr, 'c-num c-s3');
    setCell(slot.s4, slot, 4, m.depthStr, 'c-num c-s4');
    setCell(slot.s5, slot, 5, m.impStr, 'c-num c-s5');
    setCell(slot.s6, slot, 6, m.blastStr, `c-blast c-s6 ${m.blastClass}`);
    setCell(slot.s7, slot, 7, pr ? `${m.status} ·K` : m.statusRich, `c-stat c-s7 ${m.statClass}`);
    setCell(slot.s8, slot, 8, pr ? 'WASM' : m.trustStr, `c-stat c-w c-s8 ${pr ? 'c-pure' : m.trustClass}`);
    setCell(slot.s9, slot, 9, m.scopeStr, `c-stat c-w c-s9 ${m.scopeClass}`);
    setCell(slot.s10, slot, 10, m.churnStr, 'c-num c-w c-s10');
    setCell(slot.s11, slot, 11, m.auditFlagsStr, `c-stat c-w c-s11 ${m.auditFlagsClass}`);
    setCell(slot.s12, slot, 12, m.ageStr, 'c-num c-w c-s12');
    if (cb?.status === 'failed') setCell(slot.s13, slot, 13, 'FAIL', 'c-num c-w c-s13 c-ax');
    else if (wallMs > 0 && traces?.length) setCell(slot.s13, slot, 13, `●${traces.length} ${fmtMsCompact(wallMs)}`, 'c-num c-w c-s13 c-live');
    else if (wallMs > 0) setCell(slot.s13, slot, 13, `✓ ${fmtMsCompact(wallMs)}`, 'c-num c-w c-s13 c-pure');
    else if (traces?.length) setCell(slot.s13, slot, 13, `● ${traces.length}`, 'c-num c-w c-s13 c-live');
    else setCell(slot.s13, slot, 13, '—', 'c-num c-w c-s13');
  } else if (colPreset === 'audit' && !isCompact) {
    setCell(slot.s1, slot, 1, m.thmPctStr, 'c-num c-s1');
    setCell(slot.s2, slot, 2, m.depthStr, 'c-num c-s2');
    setCell(slot.s3, slot, 3, m.blastStr, `c-blast c-s3 ${m.blastClass}`);
    setCell(slot.s4, slot, 4, pr ? 'WASM' : m.trustStr, `c-stat c-s4 ${pr ? 'c-pure' : m.trustClass}`);
    setCell(slot.s5, slot, 5, m.scopeStr, `c-stat c-s5 ${m.scopeClass}`);
    setCell(slot.s6, slot, 6, m.churnStr, 'c-num c-s6');
    setCell(slot.s7, slot, 7, m.auditFlagsStr, `c-stat c-s7 hide-md ${m.auditFlagsClass}`);
  } else if (colPreset === 'live' && !isCompact) {
    const bw = builtWallByMod.get(m.path);
    const wallMs = cb?.elapsed_ms > 0 ? cb.elapsed_ms : bw?.ms || 0;
    const profiled = hasProfiledColabData();
    setCell(slot.s1, slot, 1, traces?.length ? `● ${traces.length}` : '—', `c-num c-s1 ${traces?.length ? 'c-live' : ''}`);
    if (profiled) {
      setCell(slot.s2, slot, 2, wallMs > 0 ? fmtMsCompact(wallMs) : '—', `c-num c-s2 ${wallMs > 0 ? 'c-sorry' : ''}`);
      setCell(slot.s3, slot, 3, cb?.elab_ms > 0 ? fmtMsCompact(cb.elab_ms) : '—', 'c-num c-s3');
      setCell(slot.s4, slot, 4, cb?.kernel_ms > 0 ? fmtMsCompact(cb.kernel_ms) : '—', `c-num c-s4 ${cb?.kernel_ms > 0 ? 'c-pure' : ''}`);
      setCell(slot.s5, slot, 5, cb?.heartbeats > 0 ? fmtCompactNum(cb.heartbeats) : '—', 'c-num c-s5');
      setCell(slot.s6, slot, 6, m.blastStr, `c-blast c-s6 ${m.blastClass}`);
      setCell(slot.s7, slot, 7, m.ageRevStr, 'c-num c-s7 hide-md');
    } else {
      const builtStatus = cb?.status === 'failed' ? 'FAIL' : (cb || bw) ? 'BUILT ✓' : '—';
      const builtCls = cb?.status === 'failed' ? 'c-ax' : (cb || bw) ? 'c-pure' : '';
      setCell(slot.s2, slot, 2, builtStatus, `c-stat c-s2 ${builtCls}`);
      setCell(slot.s3, slot, 3, wallMs > 0 ? fmtMsCompact(wallMs) : '—', `c-num c-s3 ${wallMs > 0 ? 'c-sorry' : ''}`);
      const lastTs = Math.max(cb?.ts || 0, bw?.ts || 0, traces?.length ? traces[traces.length - 1].ts || 0 : 0);
      setCell(slot.s4, slot, 4, lastTs > 0 ? fmtClock(lastTs) : '—', `c-num c-s4 ${lastTs > 0 ? 'c-live' : ''}`);
      setCell(slot.s5, slot, 5, pr ? `${m.status} ·K` : m.statusRich, `c-stat c-s5 ${m.statClass}`);
      setCell(slot.s6, slot, 6, m.blastStr, `c-blast c-s6 ${m.blastClass}`);
      setCell(slot.s7, slot, 7, m.ageRevStr, 'c-num c-s7 hide-md');
    }
  } else {
    setCell(slot.s1, slot, 1, m.locStr, 'c-num c-s1');
    setCell(slot.s2, slot, 2, m.thmDeclStr, 'c-num c-s2');
    setCell(slot.s3, slot, 3, m.depthStr, 'c-num c-s3');
    setCell(slot.s4, slot, 4, m.impStr, 'c-num c-s4');
    setCell(slot.s5, slot, 5, m.blastStr, `c-blast c-s5 ${m.blastClass}`);
    if (isCompact) {
      setCell(slot.s6, slot, 6, m.mobileStatStr, `c-stat c-s6 ${m.statClass}`);
      if (slot.t[14] !== m.mobileMetaStr) { slot.t[14] = m.mobileMetaStr; slot.sMobMeta.textContent = m.mobileMetaStr; }
    } else {
      setCell(slot.s6, slot, 6, pr ? `${m.status} ·K` : m.statusRich, `c-stat c-s6 ${m.statClass}`);
    }
    setCell(slot.s7, slot, 7, m.ageRevStr, 'c-num c-s7 hide-md');
  }
}

function renderPool(force = false, knownScrollTop = -1) {
  if (!pool.length) return;
  const scrollTop = knownScrollTop >= 0 ? knownScrollTop : viewportEl.scrollTop;
  const need = Math.ceil((viewportEl.clientHeight || 0) / Math.max(18, rowHeight)) + 14;
  if (need > pool.length) initPool(need);
  if (lastSpacerCount !== activeCount) {
    spacerEl.style.height = `${activeCount * rowHeight}px`;
    lastSpacerCount = activeCount;
  }
  const startIdx = Math.max(0, Math.floor(scrollTop / rowHeight) - 3);

  for (let p = 0; p < pool.length; p++) {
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

let lastColHdrSig = '';
function updateColumnHeaders() {
  if (!tblHdrEl) return;
  const profiled = colPreset === 'live' && hasProfiledColabData();
  const sig = `${colPreset}|${sortMode}|${sortDir}|${profiled ? 1 : 0}`;
  if (sig === lastColHdrSig) return;
  lastColHdrSig = sig;
  const spec = profiled ? PRESET_HEADERS.liveProfiled : PRESET_HEADERS[colPreset] || PRESET_HEADERS.core;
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
  let extraCount = 0;
  const activeLabels = [];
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
      if (on) { extraCount++; activeLabels.push(b.textContent.trim()); }
    }
  }
  if (scopeSelect) scopeSelect.value = String(scopeFilter);
  if (scopeFilter >= 0) { extraCount++; activeLabels.push(`scope:${SCOPE_GRADES[scopeFilter] || scopeFilter}`); }
  if (moreFiltersBtn) {
    moreFiltersBtn.textContent = extraCount ? `+FILTERS (${extraCount})` : '+FILTERS';
    moreFiltersBtn.classList.toggle('has-active', extraCount > 0);
  }
  if (indexActiveFilterEl && indexActiveFilterTxtEl) {
    indexActiveFilterEl.hidden = activeLabels.length === 0;
    indexActiveFilterTxtEl.textContent = activeLabels.slice(0, 3).join(' + ') + (activeLabels.length > 3 ? ` +${activeLabels.length - 3}` : '');
  }
  el('hud-cell-pure')?.classList.toggle('is-active-filter', (reqFlags & FLAG_TRANS_PURE) !== 0);
  el('hud-cell-sorry')?.classList.toggle('is-active-filter', (reqFlags & FLAG_SORRY) !== 0);
  el('hud-cell-axioms')?.classList.toggle('is-active-filter', (reqFlags & FLAG_AXIOM) !== 0);
  el('hud-cell-decls')?.classList.toggle('is-active-filter', sortMode === 8 || sortMode === 1);
  el('hud-cell-pillars')?.classList.toggle('is-active-filter', (reqFlags & FLAG_PILLAR) !== 0);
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
  const { written } = encoder.encodeInto(qInput.value, queryView);
  const t0 = performance.now();
  const wasmSort = sortMode >= 12 ? 0 : sortMode;
  let hits;
  let parsedLiveOnly = false;
  if (wasmInstance.exports.parse_and_search_v4) {
    hits = wasmInstance.exports.parse_and_search_v4(
      written,
      areaFilter,
      reqFlags,
      forbidFlags,
      scopeFilter,
      wasmSort,
      sortDir
    );
    parsedLiveOnly = new Uint32Array(wasmMemory.buffer, wasmInstance.exports.hud_viz_ptr() + 508, 1)[0] !== 0;
  } else if (wasmInstance.exports.search_v3) {
    hits = wasmInstance.exports.search_v3(written, areaFilter, reqFlags, forbidFlags, 0, 255, scopeFilter, wasmSort, sortDir);
  } else {
    hits = wasmInstance.exports.search(written, areaFilter, reqFlags & 0x0f, wasmSort);
  }
  const effLiveOnly = liveOnlyFilter || parsedLiveOnly;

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
    if (lastKnownScrollTop !== 0) {
      viewportEl.scrollTop = 0;
      lastKnownScrollTop = 0;
    }
    activeCursor = 0;
  } else if (activeCursor >= activeCount) {
    activeCursor = Math.max(0, activeCount - 1);
  }
  matchCountEl.textContent = `${activeCount}/${rows.length}`;
  el('stat-perf').textContent = dtUs === 0 ? '<100µs' : `${Math.round(dtUs)}µs`;
  recordEngineLatencySample(dtUs);
  updateColumnHeaders();
  renderPool(false, resetScroll ? 0 : -1);
  return dtUs;
}

function closeModuleDossier() {
  openDossierId = -1;
  if (modDossierEl) modDossierEl.hidden = true;
  syncNavState();
}

function ensureDossierUiLoaded() {
  if (dossierUi) return Promise.resolve(dossierUi);
  if (!dossierUiPromise) {
    dossierUiPromise = import(assetUrl('/dossier_ui.js'))
      .then((mod) => {
        dossierUi = mod.createDossierUi({
          assetUrl,
          mdBodyEl,
          getRows: () => rows,
          getMeta: () => meta,
          getOpenDossierId: () => openDossierId,
          getPathToRowId: () => pathToRowId,
          getProofMap: () => proofMap,
          getTagsByModPath: () => tagsByModPath,
          getScopesByModPath: () => scopesByModPath,
          getDossiersByModPath: () => dossiersByModPath,
          getBibByKey: () => bibByKey,
          getFormalizationMeta: () => formalizationMeta,
          siliconTheoryMap,
          colabByMod,
          liveTracesByMod,
          mainTraceFreshAt,
          scopeGradeClass,
          fmtCompactNum,
          fmtMsCompact,
          applyFreshGlow,
          ensureTagsManifestLoaded,
          openModuleDossier,
          openLeanViewer,
          flyToGraphModule,
          ensureKernelDrawer,
          openSiliconView,
          toggleLive,
          switchView,
        });
        return dossierUi;
      })
      .catch((err) => {
        dossierUiPromise = null;
        throw err;
      });
  }
  return dossierUiPromise;
}

async function openModuleDossier(modId) {
  if (!modDossierEl || !mdBodyEl || modId < 0 || modId >= rows.length) return;
  openDossierId = modId;
  if (isCompactViewport()) {
    if (!livePaneEl.hidden) toggleLive(false);
    if (!kernelDrawerEl.hidden) ensureKernelDrawer(false);
  }
  modDossierEl.hidden = false;
  syncNavState();
  const m = rows[modId];
  if (mdGhLink) mdGhLink.href = m.url;
  try {
    const ui = await ensureDossierUiLoaded();
    if (openDossierId !== modId) return;
    await ui.renderModuleDossier(modId);
  } catch (err) {
    if (openDossierId === modId && mdBodyEl) {
      mdBodyEl.textContent = `DOSSIER ERR: ${err?.message || err}`;
    }
  }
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
  if (hudEl?.classList.contains('is-collapsed') || engineVizScheduled) return;
  engineVizScheduled = true;
  requestAnimationFrame(() => {
    engineVizScheduled = false;
    renderEngineHudViz();
  });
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
  mountHudViz('hud-viz-engine', svg, `${bootTxt} · 9 wasm cores`);
}

function renderHudMicroViz(allRows) {
  if (!wasmInstance?.exports?.compute_hud_viz || !wasmMemory) return;
  const nProjRaw = wasmInstance.exports.compute_hud_viz();
  if (!nProjRaw) return;
  const nProj = Math.max(1, nProjRaw);
  const hv = new Uint32Array(wasmMemory.buffer, wasmInstance.exports.hud_viz_ptr(), 128);
  const W = 96;
  const H = 23;

  const medLoc = hv[16];
  const medDepth = hv[31];
  const p90Depth = hv[80];
  const medHop = hv[81];
  const permGaps = hv[46];
  const guarded = hv[82];
  const stdOnly = hv[83];
  const ndCnt = hv[84];
  const axUnsafe = hv[85];
  const recent14 = hv[86];
  const totalRev = hv[87];

  // 1. MODULES sparkline (physproof.wasm)
  {
    const B = 16;
    let maxB = 1;
    for (let i = 0; i < B; i++) if (hv[89 + i] > maxB) maxB = hv[89 + i];
    const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    const pts = [];
    for (let i = 0; i < B; i++) {
      const x = +(1 + ((W - 2) * i) / (B - 1)).toFixed(1);
      const y = +(H - 2 - ((H - 4) * Math.sqrt(hv[89 + i] / maxB))).toFixed(1);
      pts.push([x, y]);
    }
    const lineD = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
    const areaD = `${lineD} L${W - 1} ${H - 1} L1 ${H - 1} Z`;
    svg.appendChild(svgEl('path', { d: areaD, class: 'hsvg-area-live' }));
    svg.appendChild(svgEl('path', { d: lineD, class: 'hsvg-line-live' }));
    svg.appendChild(svgEl('circle', { cx: pts[B - 1][0], cy: pts[B - 1][1], r: 1.8, class: 'hsvg-dot-live' }));
    mountHudViz('hud-viz-mods', svg, `${recent14} active ≤14d · ${fmtCompactNum(totalRev)} commits`);
  }

  // 2. KERNEL PURITY top-10 area bars (physproof.wasm)
  {
    const areas = [];
    let fullPureAreas = 0;
    for (let a = 0; a < 32; a++) {
      const packed = hv[47 + a];
      const total = packed & 0xffff;
      if (!total) continue;
      const pure = packed >>> 16;
      if (pure === total) fullPureAreas++;
      areas.push({ total, pure });
    }
    areas.sort((a, b) => b.total - a.total);
    const topAreas = areas.slice(0, 10);
    const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    const slotW = W / Math.max(1, topAreas.length);
    const bw = Math.max(4, slotW - 2.4);
    for (let i = 0; i < topAreas.length; i++) {
      const st = topAreas[i];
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
    mountHudViz('hud-viz-pure', svg, `${fullPureAreas}/${areas.length} areas 100% pure`);
  }

  // 3. SORRY & BLAST hop histogram (physproof.wasm)
  {
    const B = 8;
    let maxH = 1;
    for (let i = 0; i < B; i++) if (hv[32 + i] > maxH) maxH = hv[32 + i];
    const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    const slotW = W / B;
    const bw = Math.max(4, slotW - 2);
    for (let i = 0; i < B; i++) {
      const v = hv[32 + i];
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
    mountHudViz('hud-viz-sorry', svg, `${permGaps} perm · med ${medHop} hops`);
  }

  // 4. AXIOMS & TRUST spectrum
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
    mountHudViz('hud-viz-axioms', svg, `${guardPct}% guarded${wasmCnt ? ` · ${wasmCnt} wasm` : ''}`);
  }

  // 5. THEOREMS & LOC log2 histogram (physproof.wasm)
  {
    const B = 16;
    let maxB = 1;
    for (let i = 0; i < B; i++) if (hv[i] > maxB) maxB = hv[i];
    const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    const slotW = W / B;
    const bw = Math.max(3, slotW - 1.4);
    for (let i = 0; i < B; i++) {
      if (!hv[i]) continue;
      const bh = Math.max(2, Math.round(((H - 3) * hv[i]) / maxB));
      svg.appendChild(svgEl('rect', {
        x: (i * slotW + 0.7).toFixed(1),
        y: H - 1 - bh,
        width: bw.toFixed(1),
        height: bh,
        class: i >= 10 ? 'hsvg-bar-live' : 'hsvg-bar',
      }));
    }
    const thmPct = meta?.stats?.total_decls ? Math.round((100 * (meta.stats.total_theorems || 0)) / meta.stats.total_decls) : 0;
    mountHudViz('hud-viz-decls', svg, `${thmPct}% theorems · med ${medLoc} LOC`);
  }

  // 6. DEPTH & PILLARS pyramid (physproof.wasm)
  {
    const B = 12;
    let maxB = 1;
    for (let i = 0; i < B; i++) if (hv[18 + i] > maxB) maxB = hv[18 + i];
    const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    const slotW = W / B;
    const bw = Math.max(3, slotW - 1.6);
    for (let i = 0; i < B; i++) {
      if (!hv[18 + i]) continue;
      const bh = Math.max(2, Math.round((H - 3) * Math.sqrt(hv[18 + i] / maxB)));
      svg.appendChild(svgEl('rect', {
        x: (i * slotW + 0.8).toFixed(1),
        y: H - 1 - bh,
        width: bw.toFixed(1),
        height: bh,
        class: 'hsvg-bar-pillar',
      }));
    }
    mountHudViz('hud-viz-pillars', svg, `depth med L${medDepth} · p90 L${p90Depth}`);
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
// SHARED LOG.WASM, FRESH-GLOW & LAZY SUBSYSTEM LOADERS (live_ui.js / telemetry_ui.js)
// ============================================================================
let logWasmModPromise = null;
let sharedSparkWasm = null;
function loadLogWasmFactory() {
  if (!logWasmModPromise) {
    logWasmModPromise = import(assetUrl('/log_wasm.js'));
  }
  return logWasmModPromise;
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
  const buildRunning = effectiveRunStatus(latestBuild) === 'running';
  const liveHot = mainSessionActive || buildRunning;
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

function applyBakedLiveHeader(mainSession, leanOsSession, socSession) {
  bakedLiveSessions = { main: mainSession || null, leanOs: leanOsSession || null, soc: socSession || null };
  if (liveUi) {
    liveUi.updateLiveHeader(mainSession, leanOsSession, socSession);
    return;
  }
  const mainOn = Boolean(mainSession?.active);
  const loOn = Boolean(leanOsSession?.active);
  const socOn = Boolean(socSession?.active);
  mainSessionActive = mainOn;
  const activeCnt = (mainOn ? 1 : 0) + (loOn ? 1 : 0) + (socOn ? 1 : 0);
  const anyOn = activeCnt > 0;
  const lbl = el('live-label');
  if (lbl) lbl.textContent = activeCnt >= 2 ? `LIVE (${activeCnt})` : 'LIVE';
  if (liveStatusEl) {
    if (activeCnt >= 2) liveStatusEl.textContent = `${activeCnt} FEEDS LIVE`;
    else if (mainOn) liveStatusEl.textContent = 'PHYSPROOF LIVE';
    else if (loOn) liveStatusEl.textContent = 'LEAN OS LIVE';
    else if (socOn) liveStatusEl.textContent = 'SILICON LIVE';
    else liveStatusEl.textContent = 'STANDBY';
  }
  if (rvLiveLabelEl) rvLiveLabelEl.textContent = loOn ? 'LEAN OS LIVE' : 'LIVE FEED';
  syncIndexLivePresetChrome();
}

function ensureLiveUiLoaded() {
  if (liveUi) return Promise.resolve(liveUi);
  if (!liveUiPromise) {
    liveUiPromise = import(assetUrl('/live_ui.js'))
      .then((mod) => {
        liveUi = mod.createLiveUi({
          el,
          livePaneEl,
          fmtNum,
          fmtClock,
          fmtDateClock,
          fmtFullLocalUtc,
          getLocalTzShort,
          rootWsUrl,
          isPageVisible,
          isCompactViewport,
          effectiveRunStatus,
          recordBuiltDurationFromEvent,
          applyFreshGlow,
          stampFreshBatch,
          loadLogWasmFactory,
          getSharedSparkWasm: () => sharedSparkWasm,
          setSharedSparkWasm: (st) => { if (!sharedSparkWasm) sharedSparkWasm = st; },
          colabByMod,
          builtWallByMod,
          liveTracesByMod,
          mainTraceFreshAt,
          buildSnapshotsByRunId,
          recentMainTraceEvents,
          recentSocTraceEvents,
          getCurrentMode: () => currentMode,
          getMeta: () => meta,
          getRows: () => rows,
          getColPreset: () => colPreset,
          getLiveOnlyFilter: () => liveOnlyFilter,
          getSortMode: () => sortMode,
          getLatestBuild: () => latestBuild,
          setLatestBuild: (b) => { latestBuild = b; },
          getLatestLeanOsBuild: () => latestLeanOsBuild,
          setLatestLeanOsBuild: (b) => { latestLeanOsBuild = b; },
          getGraphController: () => graphController,
          getRiscvController: () => riscvController,
          getSocController: () => socController,
          getBakedLiveSessions: () => bakedLiveSessions,
          setMainSessionActive: (v) => { mainSessionActive = Boolean(v); },
          switchView,
          toggleLive,
          openLeanViewer,
          focusIndexQuery: (modPath) => {
            switchView('index');
            qInput.value = modPath;
            runSearch(true);
          },
          scheduleIndexLiveRefresh,
          syncIndexLivePresetChrome,
          updateColumnHeaders,
          runSearch,
          renderPool,
        });
        return liveUi;
      })
      .catch((err) => {
        liveUiPromise = null;
        console.error('live_ui load failed:', err);
        return null;
      });
  }
  return liveUiPromise;
}

function syncLiveConnections() {
  const drawerOpen = !livePaneEl.hidden;
  const indexNeedsLive = currentMode === 'index' && (colPreset === 'live' || liveOnlyFilter || sortMode === 13);
  const needsAny =
    currentMode === 'graph' ||
    currentMode === 'riscv' ||
    currentMode === 'soc' ||
    indexNeedsLive ||
    drawerOpen;
  if (liveUi) {
    liveUi.syncLiveConnections();
  } else if (needsAny) {
    ensureLiveUiLoaded().then((ui) => ui?.syncLiveConnections());
  }
}

function ensureTelemetryUiLoaded() {
  if (telemetryUi) return Promise.resolve(telemetryUi);
  if (!telemetryUiPromise) {
    telemetryUiPromise = import(assetUrl('/telemetry_ui.js'))
      .then((mod) => {
        telemetryUi = mod.createTelemetryUi({
          el,
          fmtNum,
          fmtDateClock,
          fmtLocalYmdHm,
          fmtFullLocalUtc,
          fmtAgo,
          getLocalTzShort,
          rootWsUrl,
          isPageVisible,
          applyFreshGlow,
          stampFreshBatch,
          loadLogWasmFactory,
          getCurrentMode: () => currentMode,
          setSharedSparkWasm: (st) => { sharedSparkWasm = st; },
          onSparkWasmReady: () => liveUi?.onSparkWasmReady?.(),
          onBuildSnapshot: (b) => ensureLiveUiLoaded().then((lui) => lui?.scheduleBuildTelemetryRender(b, false)),
          onBuildDelta: (d) => ensureLiveUiLoaded().then((lui) => lui?.applyBuildDelta(d, false)),
          ensureLiveUiLoaded,
          setAgentsOpen: (open) => setAgentsOpenRef(open),
          getEngineStats: () => ({ coldBootMs: coldBootMsLast, searchLatencyHist, binBytes: meta?.bin_bytes || 0, modCount: rows.length }),
          switchView,
        });
        return telemetryUi;
      })
      .catch((err) => {
        telemetryUiPromise = null;
        console.error('telemetry_ui load failed:', err);
        return null;
      });
  }
  return telemetryUiPromise;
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
  const isLab = showBaseTabs && currentMode === 'lab';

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
  if (tabLabBtn) {
    tabLabBtn.classList.toggle('active', isLab);
    tabLabBtn.setAttribute('aria-selected', isLab ? 'true' : 'false');
  }

  liveToggleBtn.classList.toggle('active', liveOpen);
  liveToggleBtn.setAttribute('aria-pressed', liveOpen ? 'true' : 'false');
  if (rvLiveToggleBtn) rvLiveToggleBtn.classList.toggle('active', liveOpen);

  verifyToggleBtn.setAttribute('aria-pressed', kernelOpen ? 'true' : 'false');
  const wsEl = el('workspace');
  if (wsEl) {
    const anyDrawer = liveOpen || kernelOpen || Boolean(modDossierEl && !modDossierEl.hidden);
    wsEl.dataset.drawerOpen = anyDrawer ? 'true' : 'false';
    frameManager?.refreshAll();
  }
}

let frameManager = null, frameP = null, paletteCtl = null, paletteP = null;
function ensureFramesLoaded(vk = null) {
  if (frameManager) { if (vk) frameManager.enhanceView(vk); return Promise.resolve(frameManager); }
  frameP ||= import(assetUrl('/frames.js')).then((m) => (frameManager = m.createFrameManager({
    getCurrentMode: () => currentMode,
    onFrameStateChange: (v, st) => {
      if (v === 'soc') socController?.setPaused(Boolean(st['soc-wave'] && currentMode !== 'soc'));
      if (v === 'control') controlController?.setPaused(Boolean(st['ctrl-phase'] && st['ctrl-osc']));
    },
  }))).catch(() => null);
  return frameP.then((f) => { if (f && vk) f.enhanceView(vk); return f; });
}
function openCommandPalette() {
  if (paletteCtl) { paletteCtl.toggle(); return; }
  paletteP ||= import(assetUrl('/palette.js')).then((m) => (paletteCtl = m.createCommandPalette({
    switchView, toggleLive, toggleVerify: () => ensureKernelDrawer(),
    toggleStack: () => el('stack-toggle')?.click(), toggleAgents: () => el('agents-toggle')?.click(), toggleProv: () => el('prov-toggle')?.click(),
    focusFrame: () => ensureFramesLoaded(currentMode).then((f) => f?.focusActiveFrame()),
    toggleRightCol: () => ensureFramesLoaded(currentMode).then((f) => f?.toggleRightColumn(currentMode)),
    toggleHud: () => el(hudEl.classList.contains('is-collapsed') ? 'hud-expand' : 'hud-toggle')?.click(),
    resetFrames: () => ensureFramesLoaded(currentMode).then((f) => f?.resetActiveView()),
    applyAudit: (v) => { switchView('index'); applyAuditPreset(v); },
  }))).catch(() => null);
  paletteP.then((p) => p?.toggle());
}

function toggleLive(forceState, forceMode = null) {
  const next = typeof forceState === 'boolean' ? forceState : livePaneEl.hidden;
  if (next && currentMode === 'telemetry') switchView('index');
  if (next && !kernelDrawerEl.hidden) ensureKernelDrawer(false);
  if (next && isCompactViewport()) closeModuleDossier();
  livePaneEl.hidden = !next;
  if (next) {
    ensureLiveUiLoaded().then((ui) => {
      if (!ui || livePaneEl.hidden) return;
      if (forceMode) ui.setLiveMode(forceMode);
      else ui.syncLiveConnections();
      ui.refreshAllRooms();
    });
    if (currentMode === 'index' && !/^#live(?:-physproof|-lean-os|-soc)?$/.test(location.hash)) {
      const targetHash = forceMode === 'main' ? '#live-physproof' : forceMode === 'lean-os' ? '#live-lean-os' : forceMode === 'soc' ? '#live-soc' : '#live';
      history.replaceState(null, '', targetHash);
    }
  } else {
    syncLiveConnections();
    if (location.hash === '#live' || location.hash === '#live-lean-os' || location.hash === '#live-physproof' || location.hash === '#live-soc') {
      history.replaceState(null, '', '/');
    }
  }
  syncNavState();
  window.dispatchEvent(new CustomEvent('ppl:view-change', { detail: { view: next ? 'live' : currentMode } }));
}

async function ensureKernelDrawer(openState, autoProof = null) {
  const next = typeof openState === 'boolean' ? openState : kernelDrawerEl.hidden;
  kernelDrawerEl.hidden = !next;
  if (next && !livePaneEl.hidden) toggleLive(false);
  if (next && isCompactViewport()) closeModuleDossier();
  syncNavState();
  window.dispatchEvent(new CustomEvent('ppl:view-change', { detail: { view: next ? 'verify' : currentMode } }));
  if (!next) return;
  if (!kernelVerifier) {
    const mod = await import(assetUrl('/kernel_ui.js'));
    kernelVerifier = mod.createKernelVerifier({
      listEl: kernelListEl,
      resultEl: kernelResultEl,
      statusEl: kernelStatusEl,
      domainGroupEl: el('kernel-domain-group'),
      verifyAllBtn: el('kernel-verify-all'),
      searchInput: el('kernel-search'),
      sortSelect: el('kernel-sort'),
      collapseAllBtn: el('kernel-collapse-all'),
      onOpenSource: (modPath) => openLeanViewer(modPath),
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
        onRenderDossier: (modId, hostEl) => ensureDossierUiLoaded().then((ui) => ui.renderModuleDossier(modId, hostEl)),
        onOpenSource: (modPath) => openLeanViewer(modPath),
        onOpenInIndex: (modPath) => {
          switchView('index');
          qInput.value = modPath;
          runSearch(true);
        },
        onOpenLiveFeed: () => toggleLive(true, 'main'),
      });
      const mainSess = liveUi?.getMainSession?.() || bakedLiveSessions?.main || null;
      if (mainSess) {
        graphController.updateStreamSession(mainSess);
      }
      if (latestBuild?.modules) {
        graphController.ingestBuildSnapshot(latestBuild);
      }
      if (recentMainTraceEvents.length) {
        graphController.ingestTraceEvents(recentMainTraceEvents, 'hello', mainSess);
      }
      graphController.setPaused(currentMode !== 'graph');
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
        onOpenSource: (modPath, opts) => openLeanViewer(modPath, opts),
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
        onOpenSource: (modPath, opts) => openLeanViewer(modPath, opts),
        onOpenLiveFeed: () => toggleLive(true, 'soc'),
        onOpenInIndex: (modPath) => {
          switchView('index');
          qInput.value = modPath;
          runSearch(true);
        },
        onFlyToGraph: (modPath) => flyToGraphModule(modPath),
        onOpenRiscv: () => switchView('riscv'),
      });
      const socSess = liveUi?.getSocSession?.() || bakedLiveSessions?.soc || null;
      if (recentSocTraceEvents.length) {
        socController.ingestLiveEvents(recentSocTraceEvents, socSess);
      }
      socController.setPaused(currentMode !== 'soc');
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
        onOpenSource: (modPath, opts) => openLeanViewer(modPath, opts),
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

async function ensureControlMounted() {
  if (controlController || controlLoading || !controlViewEl) return;
  controlLoading = true;
  try {
    const { mountControlLab } = await import(assetUrl('/control_ui.js'));
    controlController = await mountControlLab(controlViewEl, {
      onVerifyProof: (proofKey) => ensureKernelDrawer(true, proofKey),
      onOpenSource: (modPath, opts) => openLeanViewer(modPath, opts),
      onOpenInIndex: (modPath) => {
        switchView('index');
        qInput.value = modPath;
        runSearch(true);
      },
    });
    controlController?.setPaused(currentMode !== 'control');
  } catch (err) {
    const st = el('ctrl-status');
    if (st) st.textContent = `CONTROL ERR: ${err.message || err}`;
  } finally {
    controlLoading = false;
  }
}

async function ensureLabMounted() {
  if (labController || labLoading || !labViewEl) return;
  labLoading = true;
  try {
    const { mountLabCockpit } = await import(assetUrl('/lab.js'));
    labController = await mountLabCockpit(labViewEl, {
      onVerifyProof: (proofKey) => ensureKernelDrawer(true, proofKey),
      onOpenSource: (modPath, opts) => openLeanViewer(modPath, opts),
      onOpenInIndex: (modPath) => {
        switchView('index');
        qInput.value = modPath;
        runSearch(true);
      },
      onOpenInGraph: () => {
        switchView('graph');
        setTimeout(() => {
          document.querySelector('[data-lens="empirical"]')?.click();
        }, 120);
      },
    });
    ensureFramesLoaded('lab');
  } catch (err) {
    labViewEl.textContent = `LAB ERR: ${err.message || err}`;
  } finally {
    labLoading = false;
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
  const isLab = mode === 'lab';
  indexPaneEl.hidden = !isIndex;
  graphViewEl.hidden = !isGraph;
  telemetryViewEl.hidden = !isTel;
  riscvViewEl.hidden = !isRiscv;
  if (socViewEl) socViewEl.hidden = !isSoc;
  if (journalViewEl) journalViewEl.hidden = !isJournal;
  if (controlViewEl) controlViewEl.hidden = !isControl;
  if (labViewEl) labViewEl.hidden = !isLab;

  // Pause 240Hz WebGPU/Canvas2D loops immediately when navigating away (eliminates background LoAFs!)
  graphController?.setPaused(!isGraph);
  socController?.setPaused(!isSoc);
  controlController?.setPaused(!isControl);
  if (!isTel) telemetryUi?.deactivate();

  if (isTel) {
    livePaneEl.hidden = true;
    ensureTelemetryUiLoaded().then((ui) => {
      if (currentMode === 'telemetry') ui?.activate();
    });
    if (location.hash !== '#telemetry') history.replaceState(null, '', '#telemetry');
  } else if (isGraph) {
    ensureGraphMounted();
    if (location.hash !== '#graph') history.replaceState(null, '', '#graph');
  } else if (isRiscv) {
    ensureRiscvMounted();
    if (location.hash !== '#os') history.replaceState(null, '', '#os');
  } else if (isSoc) {
    ensureSocMounted();
    if (location.hash !== '#soc') history.replaceState(null, '', '#soc');
  } else if (isJournal) {
    ensureJournalMounted();
    if (location.hash !== '#journal') history.replaceState(null, '', '#journal');
  } else if (isControl) {
    ensureControlMounted();
    if (location.hash !== '#control') history.replaceState(null, '', '#control');
  } else if (isLab) {
    ensureLabMounted();
    if (location.hash !== '#lab') history.replaceState(null, '', '#lab');
  } else {
    if (location.hash === '#telemetry' || location.hash === '#graph' || location.hash === '#os' || location.hash === '#riscv' || location.hash === '#soc' || location.hash === '#journal' || location.hash === '#control' || location.hash === '#lab' || location.hash === '#live' || location.hash === '#live-physproof' || location.hash === '#live-lean-os' || location.hash === '#live-soc' || location.hash === '#verify') {
      history.replaceState(null, '', '/');
    }
    renderPool(false);
  }
  syncLiveConnections();
  syncNavState();
  if (isRiscv || isSoc || isTel || isJournal || isControl) ensureFramesLoaded(mode);
  window.dispatchEvent(new CustomEvent('ppl:view-change', { detail: { view: mode } }));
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
  let syncAutoHud;
  viewportEl.addEventListener('scroll', () => { lastKnownScrollTop = viewportEl.scrollTop; scheduleRender(); }, { passive: true });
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
    syncAutoHud?.();
    if (currentMode !== 'telemetry') renderPool(false);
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

  if (indexActiveClearBtn) {
    indexActiveClearBtn.addEventListener('click', () => {
      reqFlags = 0; forbidFlags = 0; scopeFilter = -1; liveOnlyFilter = false;
      syncFilterUi(); syncLiveConnections(); runSearch(true);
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
  if (mdGhLink) {
    mdGhLink.addEventListener('click', (e) => {
      if (openDossierId >= 0 && rows[openDossierId]) {
        e.preventDefault();
        openLeanViewer(rows[openDossierId].path);
      }
    });
  }
  if (mdGraphBtn) {
    mdGraphBtn.addEventListener('click', () => {
      if (openDossierId >= 0 && rows[openDossierId]) {
        flyToGraphModule(rows[openDossierId].path);
      }
    });
  }

  const provPop = el('prov-pop'), provToggleBtn = el('prov-toggle');
  const setPop = (p, b, o) => { if (p) { p.hidden = !o; b?.setAttribute('aria-expanded', o ? 'true' : 'false'); } };
  const setProvOpen = (o) => setPop(provPop, provToggleBtn, o);
  const setShortcutsOpen = (o) => setPop(shortcutsPop, shortcutsBtn, o);
  const setStackOpen = (o) => setPop(stackPop, stackToggleBtn, o);
  const setAgentsOpen = (o) => { setPop(agentsPop, agentsToggleBtn, o); if (o) ensureTelemetryUiLoaded().then((ui) => ui?.hydrateAgentsPop()); };
  setAgentsOpenRef = setAgentsOpen;
  if (provToggleBtn && provPop) {
    provToggleBtn.addEventListener('click', (e) => { e.stopPropagation(); setShortcutsOpen(false); setStackOpen(false); setAgentsOpen(false); setProvOpen(provPop.hidden); });
    el('prov-close')?.addEventListener('click', () => setProvOpen(false));
    el('prov-open-stack')?.addEventListener('click', () => { setProvOpen(false); setStackOpen(true); });
    el('prov-open-mcp')?.addEventListener('click', () => { setProvOpen(false); setAgentsOpen(true); });
    document.addEventListener('click', (e) => { if (!provPop.hidden && !e.target.closest('#prov-pop,#prov-toggle')) setProvOpen(false); });
  }
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const dBtn = e.target?.closest?.('button[data-docs-panel]');
    if (dBtn) {
      import(assetUrl('/docs_catalog.js')).then((m) => m.toggleDocsPopover(dBtn.dataset.docsPanel, dBtn, openLeanViewer));
      return;
    }
    const a = e.target?.closest?.('a[href]');
    const h = a && a.id !== 'lv-gh-link' ? a.getAttribute('href') || '' : '';
    if (/^(?:https:\/\/github\.com\/mischa-thisness\/(?:PhysProof|physproof-system|physproof-live)\/(?:blob|raw)\/|\/)[^#?]*\.md(?:$|[?#])/i.test(h)) {
      e.preventDefault();
      openLeanViewer(h, { kind: 'md', url: h });
    }
  });
  el('mobile-filters-toggle')?.addEventListener('click', (e) => {
    const o = controlsEl.classList.toggle('is-mobile-filters-open');
    e.currentTarget.setAttribute('aria-expanded', o ? 'true' : 'false');
  });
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
      else if (target === 'soc-die') openSiliconView(null, 'die');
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
    telOpenAgentsBtn?.addEventListener('click', toggleAgentsHandler);
    agentsCloseBtn?.addEventListener('click', () => setAgentsOpen(false));
    agPopOpenTelBtn?.addEventListener('click', () => {
      setAgentsOpen(false);
      ensureTelemetryUiLoaded().then((ui) => {
        ui?.setCohort('agents', true);
        switchView('telemetry');
      });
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
    if (agTestMcpBtn && agMcpTestOutEl) {
      agTestMcpBtn.addEventListener('click', async () => {
        const orig = agTestMcpBtn.textContent;
        agTestMcpBtn.disabled = true;
        agTestMcpBtn.textContent = 'RUNNING…';
        agMcpTestOutEl.hidden = false;
        agMcpTestOutEl.className = 'ag-mcp-test-out';
        agMcpTestOutEl.textContent = 'POST /mcp · JSON-RPC 2.0 tools/call physproof_overview…';
        const t0 = performance.now();
        try {
          const res = await fetch('/mcp', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
              'MCP-Protocol-Version': '2025-11-25',
            },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: 1,
              method: 'tools/call',
              params: { name: 'physproof_overview', arguments: {} },
            }),
          });
          const ms = (performance.now() - t0).toFixed(1);
          const actionHdr = res.headers.get('X-MCP-Action') || 'tool:physproof_overview';
          const doc = await res.json();
          const sc = doc?.result?.structuredContent;
          if (!res.ok || doc?.error || doc?.result?.isError) {
            throw new Error(doc?.error?.message || `HTTP ${res.status}`);
          }
          const leanStats = sc?.lean_corpus?.stats || {};
          const soc = sc?.silicon_rtl || {};
          const os = sc?.riscv_os || {};
          const tel = sc?.telemetry || {};
          const pureStr = typeof leanStats.pure_pct === 'number' ? `${leanStats.pure_pct.toFixed(1)}%` : '?';
          const summaryLines = [
            `✓ HTTP ${res.status} · ${ms} ms · X-MCP-Action: ${actionHdr} · read-only`,
            `  Lean 4: ${fmtNum(leanStats.project_modules ?? leanStats.total_modules ?? 0)} modules · ${pureStr} pure · ${fmtNum(leanStats.total_sorrys ?? 0)} sorrys · ${sc?.kernel_proofs?.count ?? '?'} nanoda_lib proofs`,
            `  Silicon: ${soc.kernel_theorems ?? '?'} thms · ${soc.mutants_killed ?? '?'}/${soc.mutants_total ?? '?'} mutants · OS: Stage ${os.stage || '?'} (${os.sorrys ?? 0} sorry)`,
            `  Telemetry: ${fmtNum(tel.agent_totals?.total_sessions ?? 0)} AI agents · ${fmtNum(tel.human_totals?.total_sessions ?? 0)} humans · ${fmtNum(tel.totals?.total_sessions ?? 0)} total sessions`,
            `  Endpoints: /llms-full.txt · /.well-known/mcp/server.json · /?log=live&room=main&format=sse`,
          ];
          agMcpTestOutEl.className = 'ag-mcp-test-out is-ok';
          agMcpTestOutEl.textContent = summaryLines.join('\n');
          ensureTelemetryUiLoaded().then((ui) => ui?.hydrateAgentsPop(true));
        } catch (err) {
          const ms = (performance.now() - t0).toFixed(1);
          agMcpTestOutEl.className = 'ag-mcp-test-out is-err';
          agMcpTestOutEl.textContent = `✗ MCP test failed (${ms} ms): ${String(err)}`;
        } finally {
          agTestMcpBtn.disabled = false;
          agTestMcpBtn.textContent = orig;
        }
      });
    }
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
  document.addEventListener('visibilitychange', () => {
    if (!isPageVisible()) return;
    if (indexLiveDirty) requestAnimationFrame(flushIndexLiveRefresh);
  });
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

  // Collapsible Index HUD strip + <=1440px compact laptop default + interactive click filters
  const setHudCollapsed = (collapsed, persist = true) => {
    hudEl.classList.toggle('is-collapsed', collapsed);
    if (hudCompactEl) hudCompactEl.hidden = !collapsed;
    if (hudToggleBtn) hudToggleBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    if (!collapsed) renderEngineHudViz();
    if (persist) {
      try { localStorage.setItem('ppl_hud_collapsed', collapsed ? '1' : '0'); } catch (_) {}
    }
  };
  syncAutoHud = () => {
    try {
      const s = localStorage.getItem('ppl_hud_collapsed');
      setHudCollapsed(s === '1' || (s === null && window.innerWidth <= 1440), false);
    } catch (_) {}
  };
  syncAutoHud();
  if (hudToggleBtn) hudToggleBtn.addEventListener('click', () => setHudCollapsed(true));
  if (hudExpandBtn) hudExpandBtn.addEventListener('click', () => setHudCollapsed(false));

  el('hud-cell-mods')?.addEventListener('click', () => { reqFlags = 0; forbidFlags = 0; scopeFilter = -1; liveOnlyFilter = false; areaFilter = -1; areaSelect.value = '-1'; qInput.value = ''; setCustomModuleFilter(null); syncFilterUi(); syncLiveConnections(); runSearch(true); });
  const toggleHudFlag = (bit) => () => { reqFlags = reqFlags === bit ? 0 : bit; forbidFlags = 0; liveOnlyFilter = false; syncFilterUi(); syncLiveConnections(); runSearch(true); };
  el('hud-cell-pure')?.addEventListener('click', toggleHudFlag(FLAG_TRANS_PURE));
  el('hud-cell-sorry')?.addEventListener('click', () => applyAuditPreset('top-sorry'));
  el('hud-cell-axioms')?.addEventListener('click', toggleHudFlag(FLAG_AXIOM));
  el('hud-cell-decls')?.addEventListener('click', () => {
    sortMode = sortMode === 8 ? 1 : 8;
    sortDir = 0;
    if (sortSelect) sortSelect.value = String(sortMode);
    syncFilterUi();
    runSearch(true);
  });
  el('hud-cell-pillars')?.addEventListener('click', () => applyAuditPreset('pillars'));
  el('hud-cell-engine')?.addEventListener('click', () => {
    el('tel-wasm-diag')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  if (el('brand-home') && !provToggleBtn) {
    el('brand-home').addEventListener('click', (e) => {
      e.preventDefault();
      if (!livePaneEl.hidden) toggleLive(false);
      if (!kernelDrawerEl.hidden) ensureKernelDrawer(false);
      switchView('index');
    });
  }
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
  if (tabControlBtn) tabControlBtn.addEventListener('click', () => openTabView('control', true));
  if (tabLabBtn) tabLabBtn.addEventListener('click', () => openTabView('lab', true));
  verifyToggleBtn.addEventListener('click', () => ensureKernelDrawer());
  kernelCloseBtn.addEventListener('click', () => ensureKernelDrawer(false));
  graphRelaxBtn.addEventListener('click', () => {
    const next = graphRelaxBtn.getAttribute('aria-pressed') !== 'true';
    graphRelaxBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
    graphController?.setRelax(next);
  });
  graphResetBtn.addEventListener('click', () => graphController?.resetView());

  window.addEventListener('hashchange', () => {
    const h = location.hash;
    const hViews = { '#telemetry': 'telemetry', '#graph': 'graph', '#os': 'riscv', '#riscv': 'riscv', '#soc': 'soc', '#journal': 'journal', '#control': 'control', '#lab': 'lab' };
    const hLive = { '#live': 'parallel', '#live-physproof': 'main', '#live-lean-os': 'lean-os', '#live-soc': 'soc' };
    if (hViews[h]) switchView(hViews[h]);
    else if (h === '#verify') ensureKernelDrawer(true);
    else if (hLive[h]) toggleLive(true, hLive[h]);
    else switchView('index');
  });

  window.addEventListener('keydown', (e) => {
    const activeTag = document.activeElement?.tagName;
    const inInput = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCommandPalette();
      return;
    }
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
    if (!inInput && e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      ensureFramesLoaded(currentMode).then((fm) => fm?.focusActiveFrame());
      return;
    }
    if (!inInput && !e.shiftKey && e.key === ']') {
      e.preventDefault();
      ensureFramesLoaded(currentMode).then((fm) => fm?.toggleRightColumn(currentMode));
      return;
    }
    if (!inInput && e.shiftKey && e.key.toLowerCase() === 'h' && currentMode === 'index') {
      e.preventDefault();
      setHudCollapsed(!hudEl.classList.contains('is-collapsed'));
      return;
    }
    if (currentMode === 'graph' && !inInput) {
      if (e.key === ' ') {
        e.preventDefault();
        graphController?.togglePlay();
        return;
      }
      if (!e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        el('graph-follow')?.click();
        return;
      }
    }
    if (e.key === 'Escape') {
      if (leanViewer?.isOpen()) leanViewer.close();
      else if (paletteCtl?.isOpen()) paletteCtl.close();
      else if (frameManager?.isMenuOpen()) frameManager.closeMenu();
      else if (provPop && !provPop.hidden) setProvOpen(false);
      else if (agentsPop && !agentsPop.hidden) setAgentsOpen(false);
      else if (stackPop && !stackPop.hidden) setStackOpen(false);
      else if (shortcutsPop && !shortcutsPop.hidden) setShortcutsOpen(false);
      else if (moreFiltersPop && !moreFiltersPop.hidden) { moreFiltersPop.hidden = true; moreFiltersBtn?.setAttribute('aria-expanded', 'false'); }
      else if (frameManager?.isMaximized()) frameManager.exitMaximize();
      else if (document.activeElement === qInput && qInput.value) { qInput.value = ''; runSearch(true); }
      else if (inInput) { document.activeElement?.blur?.(); if (currentMode === 'index') viewportEl.focus(); }
      else if (modDossierEl && !modDossierEl.hidden) closeModuleDossier();
      else if (!kernelDrawerEl.hidden) ensureKernelDrawer(false);
      else if (!livePaneEl.hidden) toggleLive(false);
      else if (currentMode !== 'index') switchView('index');
      return;
    }
    if (!inInput) {
      const k = e.key.toLowerCase();
      if (e.key === '?') { e.preventDefault(); setProvOpen(false); setStackOpen(false); setAgentsOpen(false); setShortcutsOpen(shortcutsPop ? shortcutsPop.hidden : false); return; }
      if (e.key === '0') { e.preventDefault(); setProvOpen(false); setShortcutsOpen(false); setAgentsOpen(false); setStackOpen(stackPop ? stackPop.hidden : false); return; }
      if (k === 'a') { e.preventDefault(); setProvOpen(false); setShortcutsOpen(false); setStackOpen(false); setAgentsOpen(agentsPop ? agentsPop.hidden : false); return; }
      if (e.key === '1') { e.preventDefault(); switchView('index'); return; }
      if (e.key === '8' || k === 'l') { e.preventDefault(); toggleLive(); return; }
      const vMap = { '2': 'graph', g: 'graph', '3': 'journal', j: 'journal', '4': 'riscv', o: 'riscv', r: 'riscv', '5': 'soc', s: 'soc', '6': 'control', c: 'control', '7': 'lab', e: 'lab', '9': 'telemetry', t: 'telemetry' };
      const target = vMap[e.key] || vMap[k];
      if (target) { e.preventDefault(); switchView(currentMode === target ? 'index' : target); return; }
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
      e.preventDefault();
      const id = activeIds[activeCursor];
      const m = rows[id];
      if (m) {
        if (openDossierId === id && modDossierEl && !modDossierEl.hidden) openLeanViewer(m.path);
        else openModuleDossier(id);
      }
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
  if (baked?.live || baked?.liveLeanOs || baked?.liveSoc) {
    applyBakedLiveHeader(baked.live, baked.liveLeanOs, baked.liveSoc);
  }
  if (baked?.build) {
    latestBuild = baked.build;
    if (baked.build.run_id && Array.isArray(baked.build.samples)) {
      buildSnapshotsByRunId.set(baked.build.run_id, baked.build);
    }
    syncIndexLivePresetChrome();
  }
  if (baked?.buildLeanOs) {
    latestLeanOsBuild = baked.buildLeanOs;
  }

  const { instance } = await WebAssembly.instantiate(wasmBytes, { env: { memory: mem } });
  wasmInstance = instance;
  wasmMemory = mem;
  globalThis.__pplWasm = { exports: instance.exports, memory: mem };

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
    const rawDesc = dlen
      ? decoder.decode(u8.subarray(strBase + off + plen + 1, strBase + off + plen + 1 + dlen))
      : '';
    const areaName = areaNameById.get(areaId) || '(Root)';
    const vendored = (flags & FLAG_VENDOR) !== 0;
    const desc = rawDesc || `${vendored ? 'Vendored ' : ''}${areaName} Lean 4 module (${theorems} thm, ${decls} decls, ${loc} LOC)`;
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
      area: areaName,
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
    has(target, prop) {
      if (typeof prop === 'string') {
        const idx = Number(prop);
        if (Number.isInteger(idx) && idx >= 0 && idx < modCount) return true;
      }
      return Reflect.has(target, prop);
    },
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
  else if (location.hash === '#journal') switchView('journal');
  else if (location.hash === '#control') switchView('control');
  else if (location.hash === '#lab') switchView('lab');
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
        const pCount = proofsRes.value.proofs.length;
        const spCnt = el('stack-proof-cnt');
        if (spCnt) spCnt.textContent = String(pCount);
        if (verifyToggleBtn) {
          verifyToggleBtn.title = `Verify ${pCount} Physics, Symplectic, OS & Silicon Theorems in Browser Lean 4 Kernel (nanoda_lib Wasm) (V)`;
        }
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
    if (baked?.live?.active || baked?.liveLeanOs?.active || baked?.liveSoc?.active) {
      ensureLiveUiLoaded();
    }
  });
}

boot().catch((err) => {
  matchCountEl.textContent = 'LOAD ERR';
  console.error('physproof-live boot failed:', err);
});
