// PhysProof Live — Single-URL Rust Wasm SIMD128 App

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

const QUERY_PTR = 0x00100;
const OUT_PTR = 0x00400;
const BIN_PTR = 0x08400;
const POOL_SIZE = 52;
const SVG_NS = 'http://www.w3.org/2000/svg';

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

const siliconTheoryMap = new Map();
let socManifestPromise = null;
let chronicleManifestPromise = null;
let historyManifestPromise = null;

const H_MOD = { label: 'MODULE', sort: 0, tip: 'Lean 4 module path (click row for full dossier)' };
const H_LOC = { label: 'LOC', sort: 1, num: true, tip: 'Non-empty lines of Lean code' };
const H_THMD = { label: 'THM/D', sort: 8, num: true, tip: 'Theorems+lemmas / total declarations' };
const H_THMP = { label: 'THM%', sort: 9, num: true, tip: 'Share of declarations that are theorems or lemmas' };
const H_DEP = { label: 'DEPTH', sort: 7, num: true, tip: 'Topological proof depth from leaf modules' };
const H_IO = { label: 'IN/OUT', sort: 3, num: true, tip: 'Imported-by count / direct import count' };
const H_BLAST = { label: 'BLAST', sort: 6, num: true, tip: '100% pure, ~Nh hops from upstream debt, or ↓N downstream blast radius' };
const H_STAT = { label: 'STATUS', sort: 5, tip: 'Local purity, sorry/axiom count, guard (·G), native_decide (!ND), or Wasm kernel verifier (·K)' };
const H_AGER = { label: 'AGE·R', sort: 4, num: true, cls: 'hide-md', tip: 'Days since last commit · total git revisions' };
const H_TR = { label: 'TRACES', sort: 13, num: true, tip: 'Live trace events referencing this module' };
const H_DESC = { label: 'DESCRIPTION', sort: -1, cls: 'hide-sm', tip: '1-line /-! module docstring' };
const TIP_TRUST = 'Trust surface: WASM, GUARD (assert_pure_kernel), STD, !ND, !UNSAFE';
const TIP_SCOPE = 'Honest HeadlineScopeLedger grade (CLAUSES, COND, TOY, etc.)';
const TIP_CHURN = 'Git commit count touching this module';
const TIP_FLAGS = 'Permanent PP-XXXX pillar, Scoped ledger entry, or Formalization GAP';

const PRESET_HEADERS = {
  wide: [
    H_MOD, H_LOC, H_THMD, H_THMP, H_DEP, H_IO, H_BLAST, H_STAT,
    { label: 'TRUST', sort: 5, cls: 'c-w', tip: TIP_TRUST },
    { label: 'SCOPE', sort: 11, cls: 'c-w', tip: TIP_SCOPE },
    { label: 'CHURN', sort: 10, num: true, cls: 'c-w', tip: TIP_CHURN },
    { label: 'FLAGS', sort: 11, cls: 'c-w', tip: TIP_FLAGS },
    { label: 'AGE', sort: 4, num: true, cls: 'c-w', tip: 'Days since last Git commit touching this module' },
    { label: 'LIVE', sort: 13, num: true, cls: 'c-w', tip: 'Live trace touches or latest Google Colab build duration' },
    H_DESC,
  ],
  core: [H_MOD, H_LOC, H_THMD, H_DEP, H_IO, H_BLAST, H_STAT, H_AGER, H_DESC],
  audit: [
    H_MOD, H_THMP, H_DEP, H_BLAST,
    { label: 'TRUST', sort: 5, tip: TIP_TRUST },
    { label: 'SCOPE', sort: 11, tip: TIP_SCOPE },
    { label: 'CHURN', sort: 10, num: true, tip: TIP_CHURN },
    { label: 'FLAGS', sort: 11, cls: 'hide-md', tip: TIP_FLAGS },
    H_DESC,
  ],
  live: [
    H_MOD, H_TR,
    { label: 'BUILD', sort: 13, tip: 'Latest Google Colab build status (BUILT ✓ / FAIL)' },
    { label: 'WALL', sort: 12, num: true, tip: 'Module wall-clock compile duration (from Lake Built (Ns) or profiler)' },
    { label: 'LAST', sort: 13, num: true, tip: 'Local time of most recent build or live trace touch' },
    H_STAT, H_BLAST, H_AGER, H_DESC,
  ],
  liveProfiled: [
    H_MOD, H_TR,
    { label: 'WALL', sort: 12, num: true, tip: 'Total wall-clock compile time on Colab' },
    { label: 'ELAB', sort: 12, num: true, tip: 'Lean 4 elaborator / tactic time (-Dprofiler=true)' },
    { label: 'KERNEL', sort: 12, num: true, tip: 'Lean 4 kernel typechecker time (-Dprofiler=true)' },
    { label: 'HB', sort: 12, num: true, tip: 'Lean 4 heartbeats consumed (-Dprofiler=true)' },
    H_BLAST, H_AGER, H_DESC,
  ],
};

const el = (id) => document.getElementById(id);
const [
  qInput, areaSelect, sortSelect, auditPresetSelect, colPresetGroupEl, hudToggleBtn, hudExpandBtn,
  hudCompactEl, hudCompactTxtEl, indexActiveFilterEl, indexActiveFilterTxtEl, indexActiveClearBtn,
  moreFiltersBtn, moreFiltersPop, moreFlagChipsEl, scopeSelect, filtersResetBtn, tblHdrEl,
  modDossierEl, mdBodyEl, mdCloseBtn, mdGraphBtn, mdGhLink, matchCountEl, viewportEl, spacerEl,
  watchAreasEl, hudEl, controlsEl, indexPaneEl, graphViewEl, riscvViewEl, socViewEl, journalViewEl,
  controlViewEl, labViewEl, engineViewEl, livePaneEl, kernelDrawerEl, telemetryViewEl, headShaBtn,
  indexCellPillEl, indexCellLblEl, indexCellClearBtn, tabIndexBtn, tabGraphBtn, liveToggleBtn,
  tabTelBtn, tabRiscvBtn, tabSocBtn, tabJournalBtn, tabControlBtn, tabLabBtn, tabEngineBtn,
  verifyToggleBtn, liveCloseBtn, kernelCloseBtn, kernelStatusEl, kernelListEl, kernelResultEl,
  graphCanvasEl, graphOverlayEl, graphStatusEl, graphInspectorEl, graphRelaxBtn, graphResetBtn,
  shortcutsBtn, shortcutsPop, shortcutsCloseBtn, stackToggleBtn, stackPop, stackCloseBtn,
  agentsToggleBtn, agentsPop, agentsCloseBtn, agPopOpenTelBtn, agTestMcpBtn,
  agMcpTestOutEl, agCopyMcpUrlBtn, agCopyMcpJsonBtn, agCopyMdCurlBtn, rvViewRtlBtn,
  rvLiveToggleBtn, rvLiveLabelEl,
] = [
  'q', 'area-select', 'sort-select', 'audit-preset-select', 'col-preset-group', 'hud-toggle', 'hud-expand',
  'hud-compact', 'hud-compact-txt', 'index-active-filter', 'index-active-filter-txt', 'index-active-clear',
  'more-filters-btn', 'more-filters-pop', 'more-flag-chips', 'scope-select', 'filters-reset-btn', 'tbl-hdr',
  'mod-dossier', 'md-body', 'md-close', 'md-graph-btn', 'md-gh-link', 'match-count', 'viewport', 'spacer',
  'watch-areas', 'hud', 'index-controls', 'index-pane', 'graph-view', 'riscv-view', 'soc-view', 'journal-view',
  'control-view', 'lab-view', 'engine-view', 'live-pane', 'kernel-drawer', 'telemetry-view', 'head-sha',
  'index-cell-pill', 'index-cell-lbl', 'index-cell-clear', 'tab-index', 'tab-graph', 'live-toggle',
  'tab-telemetry', 'tab-riscv', 'tab-soc', 'tab-journal', 'tab-control', 'tab-lab', 'tab-engine',
  'verify-toggle', 'live-close', 'kernel-close', 'kernel-status', 'kernel-list', 'kernel-result',
  'graph-canvas', 'graph-overlay', 'graph-status', 'graph-inspector', 'graph-relax', 'graph-reset',
  'shortcuts-btn', 'shortcuts-pop', 'shortcuts-close', 'stack-toggle', 'stack-pop', 'stack-close',
  'agents-toggle', 'agents-pop', 'agents-close', 'ag-pop-open-tel', 'ag-test-mcp',
  'ag-mcp-test-out', 'ag-copy-mcp-url', 'ag-copy-mcp-json', 'ag-copy-md-curl', 'rv-view-rtl',
  'rv-live-toggle', 'rv-live-label',
].map(el);
const compactMq = window.matchMedia('(max-width: 767px)');
const isCompactViewport = () => compactMq.matches;
const isPageVisible = () => document.visibilityState === 'visible';

let latestBuild = null;
let latestLeanOsBuild = null;
const buildSnapshotsByRunId = new Map();
const recentMainTraceEvents = [];
const recentSocTraceEvents = [];
let mainSessionActive = false;
let liveRoomsActiveCount = 0;
let bakedLiveSessions = null;
let setAgentsOpenRef = () => {};

let wasmInstance = null;
let wasmMemory = null;
let queryView = null;
let outU32 = null;
let activeIds = new Uint32Array(8192);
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
let autoLiveCols = true;
let liveQueryOnly = false;
const WIDE_INDEX_MIN_PX = 1480;
let searchLatencyHist = [];
let coldBootMsLast = 0;
let sortMode = 13;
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
let pendingLabTab = null;
let engineController = null;
let engineLoading = false;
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
const liveActiveByMod = new Map();
let virtualRows = [];
let vendorIdx = null, vendorOn = false, vendorLoadP = null;
const VENDOR_AREA_BASE = 1000;
const rowAt = (id) => {
  if (id < rows.length) return rows[id];
  const vn = vendorIdx ? vendorIdx.count : 0;
  return id < rows.length + vn ? vendorIdx.rowAt(id - rows.length) : virtualRows[id - rows.length - vn];
};
const LIVE_MOD_RE = /^(?:PhysProof|OAI|EllipticPdes|QuantumInfo|ClassicalInfo)(?:\.[A-Z][A-Za-z0-9_'-]*)+$/;
const VIRTUAL_BASE = {
  isVirtual: true, desc: 'In-flight live proof (pending next PPL3 snapshot)',
  locStr: '—', thmDeclStr: '—', thmPctStr: '—', depthStr: '—', impStr: '—', blastStr: 'LIVE', blastClass: 'c-live',
  statClass: 'c-live', statIco: '#ig-work', statTrail: '', statLbl: 'IN-FLIGHT', statTone: 'c-live st-pill st-work',
  trustStr: 'LIVE', trustClass: 'c-live', scopeStr: '—', scopeClass: '', churnStr: '—',
  auditFlagsStr: 'LIVE', auditFlagsClass: 'c-live', ageStr: '0d', ageRevStr: 'live', ageCls: 'age-0', revCls: 'rev-0', revSub: '',
  mobileStatStr: 'LIVE · NEW', mobileMetaStr: 'in-flight',
};
function mergeLiveActiveModules(list, opts = null) {
  if (!Array.isArray(list) || !list.length) return false;
  let chg = false;
  for (const m of list) {
    const p = typeof m?.module === 'string' ? m.module.trim().replace(/^(PhysProof|QuantumInfo|ClassicalInfo)\.\1\./, '$1.') : '';
    if (!p || !LIVE_MOD_RE.test(p)) continue;
    const o = liveActiveByMod.get(p), ts = Math.max(o?.ts || 0, +m.ts || 0), traces = Math.max(o?.traces || 0, +m.traces || 0);
    const elapsed_ms = +m.elapsed_ms || o?.elapsed_ms || 0, status = m.status || o?.status || 'active';
    if (!o || ts !== o.ts || traces !== o.traces || status !== o.status || elapsed_ms !== o.elapsed_ms) {
      liveActiveByMod.set(p, {
        module: p, ts, traces, elapsed_ms, status,
        elab_ms: +m.elab_ms || o?.elab_ms || 0, kernel_ms: +m.kernel_ms || o?.kernel_ms || 0,
        heartbeats: +m.heartbeats || o?.heartbeats || 0, run_id: m.run_id || o?.run_id || '',
      });
      chg = true;
    }
  }
  if (chg) graphController?.ingestActiveModules?.(list, { triggerImpulses: !!opts?.live });
  return chg;
}
function liveInfoFor(p) {
  const la = liveActiveByMod.get(p), tr = liveTracesByMod.get(p), cb = colabByMod.get(p), bw = builtWallByMod.get(p);
  if (!la && !tr?.length && !cb && !bw) return null;
  return {
    traces: Math.max(tr?.length || 0, la?.traces || 0),
    wallMs: cb?.elapsed_ms || la?.elapsed_ms || bw?.ms || 0,
    ts: Math.max(la?.ts || 0, cb?.ts || 0, bw?.ts || 0, tr?.length ? tr[tr.length - 1].ts || 0 : 0),
    status: cb?.status === 'failed' ? 'failed' : la?.status || (cb || bw ? 'built' : 'active'),
    cb: cb || la,
  };
}

function hasProfiledColabData() {
  for (const m of colabByMod.values()) {
    if ((m.elab_ms || 0) > 0 || (m.kernel_ms || 0) > 0 || (m.heartbeats || 0) > 0) return true;
  }
  return false;
}

const BUILT_DUR_RE = /(?:\[\d+\/\d+\]\s+)?Built\s+((?:PhysProof|OAI|EllipticPdes|QuantumInfo|PhysProofISA|PhysProofOS|PhysProofSoC|PhysProofSystem|LeanOS)(?:\.[A-Za-z0-9_.'-]+)*)\s+\(([\d.]+)(ms|s)\)/;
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
  const p = `${row.path.replace(/\./g, '/')}.lean`;
  if (row.path.startsWith('ClassicalInfo.')) return `https://github.com/mischa-thisness/lean-quantum-info/blob/98e165e0348c67854470d2e568d4b39310da3a5f/${p}`;
  const pre = /^OAI\.NumberTheory\.PiExponent(?:\.|$)/.test(row.path)
    ? 'vendor/openai-pi-exponent/'
    : row.path.startsWith('OAI.')
      ? 'vendor/openai-math/'
      : row.path.startsWith('EllipticPdes.')
        ? 'vendor/elliptic-pde/'
        : '';
  return `https://github.com/mischa-thisness/PhysProof/blob/${meta?.head_sha || 'main'}/${pre}${p}`;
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

const fetchJsonFb = (p, fb) =>
  fetch(p).then((r) => (r.ok ? r : fetch(fb))).then((r) => (r.ok ? r.json() : null)).catch(() => null);

const setProofMap = (arr) => { proofMap = new Map((arr || []).map((p) => [p.module, p])); proofMap.all = arr || []; };
let proofsManifestPromise = null;
function ensureProofsManifestLoaded() {
  return (proofsManifestPromise ||= fetchJsonFb('/proofs.json', '/data/proofs.json').then((mf) => {
    if (!mf) { proofsManifestPromise = null; return null; }
    if (Array.isArray(mf.proofs)) setProofMap(mf.proofs);
    return mf;
  }));
}

function ensureTagsManifestLoaded() {
  return (tagsManifestPromise ||= fetchJsonFb('/tags.json', '/data/tags.json').then((doc) => {
    if (!doc) { tagsManifestPromise = null; return null; }
    hydrateTagsManifest(doc);
    return doc;
  }));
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
  return (socManifestPromise ||= fetchJsonFb('/soc.json', '/data/soc.json').then((doc) => {
    if (!doc) { socManifestPromise = null; return null; }
    if (populateSiliconTheoryMap(doc)) {
      if (currentMode === 'index') { renderPool(true); if (openDossierId >= 0) openModuleDossier(openDossierId); }
      graphController?.refreshSiliconMap?.(siliconTheoryMap);
      journalController?.refreshSoc?.(doc, rows);
    }
    return doc;
  }));
}

function ensureChronicleLoaded() {
  return (chronicleManifestPromise ||= fetchJsonFb('/chronicle.json', '/data/chronicle.json').then((d) => {
    if (!d) chronicleManifestPromise = null;
    return d;
  }));
}

function ensureHistoryLoaded() {
  return (historyManifestPromise ||= fetchJsonFb('/history.json', '/data/history.json').then((d) => {
    if (!d) historyManifestPromise = null;
    return d;
  }));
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
  if (currentMode === 'graph' && graphController?.setDeltaMilestone && doc) {
    graphController.setDeltaMilestone(milestoneId, doc);
  }
}

async function isolateGraphModuleSet(paths, label) {
  switchView('graph');
  await ensureGraphMounted();
  if (currentMode === 'graph' && graphController?.isolateModuleSet && Array.isArray(paths) && paths.length) {
    graphController.isolateModuleSet(paths, label);
  }
}

async function openJournalFocus(opts = {}) {
  switchView('journal');
  await ensureJournalMounted();
  if (currentMode !== 'journal' || !journalController) return;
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
  if (currentMode === 'graph' && graphController?.flyToModule) {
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
      openModuleDossier, closeModuleDossier, getCurrentMode: () => currentMode,
      getModDossierEl: () => modDossierEl, getOpenDossierId: () => openDossierId,
      flyToGraphModule, ensureKernelDrawer, switchView, getProofMap: () => proofMap,
    })));
    await leanViewerP;
  }
  leanViewer?.open(modPath, opts);
}

async function openSiliconView(blockId = null, targetView = 'block', targetLens = null) {
  switchView('soc');
  await ensureSocMounted();
  if (currentMode === 'soc' && socController?.focusBlock && blockId) {
    socController.focusBlock(blockId, targetView, targetLens);
  }
}

const pool = [];
const mkEl = (tag, cls, txt, tip) => {
  const n = document.createElement(tag);
  if (tag === 'button') n.type = 'button';
  if (cls) n.className = cls;
  if (txt) n.textContent = txt;
  if (tip) n.title = tip;
  return n;
};
const CELL_CLS = ['c-num c-s1', 'c-num c-s2', 'c-num c-s3', 'c-num c-s4', 'c-blast c-s5', 'c-stat c-s6', 'c-num c-s7 hide-md', 'c-stat c-w c-s8', 'c-stat c-w c-s9', 'c-num c-w c-s10', 'c-stat c-w c-s11', 'c-num c-w c-s12', 'c-num c-w c-s13'];
const splitModPath = (p) => {
  const s = p.startsWith('PhysProof.') ? p.slice(10) : p, d = s.indexOf('.');
  return d > 0 ? [s.slice(0, d + 1), s.slice(d + 1)] : ['', s];
};

function initPool(minCount = 0) {
  const vh = viewportEl?.clientHeight || window.innerHeight || 1080;
  const target = Math.max(POOL_SIZE, minCount, Math.ceil(vh / Math.max(18, rowHeight)) + 16);
  if (pool.length >= target) return;
  const frag = document.createDocumentFragment();
  for (let i = pool.length; i < target; i++) {
    const rowEl = mkEl('div', 'vrow');
    rowEl.style.transform = 'translate3d(0,-9999px,0)';
    rowEl.tabIndex = -1;
    rowEl.setAttribute('role', 'row');
    const sMod = mkEl('span', 'c-mod'), sLdot = mkEl('span', 'c-ldot'), sPp = mkEl('span', 'c-pp');
    sMod.setAttribute('role', 'gridcell');
    const sSil = mkEl('button', 'c-sil', 'SILICON'), sVend = mkEl('span', 'c-vend', 'VENDOR', 'External vendored Lean 4 dependency audited in corpus closure'), sPath = mkEl('span', 'c-path'), sArea = mkEl('span', 'c-area'), sLeaf = mkEl('span', 'c-leaf'), sActs = mkEl('span', 'c-acts');
    sPath.append(sArea, sLeaf);
    const btnGraph = mkEl('button', 'r-act', '⌖', 'Fly to module in #graph Observatory');
    const btnVer = mkEl('button', 'r-act r-act-v', 'K', 'Verify in browser Lean 4 kernel (nanoda_lib Wasm)');
    const btnSrc = mkEl('button', 'r-act r-act-src', '‹›', 'Open beautified Lean 4 source viewer');
    sLdot.hidden = sPp.hidden = sSil.hidden = sVend.hidden = btnVer.hidden = true;
    sActs.append(btnGraph, btnVer, btnSrc);
    sMod.append(sLdot, sPp, sSil, sVend, sPath, sActs);
    const cs = CELL_CLS.map((c, ci) => {
      const n = mkEl('span', c);
      n.setAttribute('role', 'gridcell');
      if (ci === 1 || ci === 4 || ci === 5 || ci === 6 || ci === 12) {
        const i1 = svgEl('svg', { class: 'idx-ico', 'aria-hidden': 'true', hidden: '' }), u1 = svgEl('use');
        const i2 = svgEl('svg', { class: 'idx-ico idx-ico-t', 'aria-hidden': 'true', hidden: '' }), u2 = svgEl('use');
        i1.appendChild(u1); i2.appendChild(u2);
        const tx = mkEl('span', 'idx-tx'), sub = mkEl('span', 'idx-sub');
        sub.hidden = true;
        n.append(i1, tx, sub, i2);
        n._i1 = i1; n._u1 = u1; n._tx = tx; n._sub = sub; n._i2 = i2; n._u2 = u2; n._k1 = n._k2 = n._st = '';
      }
      return n;
    });
    const sDesc = mkEl('span', 'c-desc'), sMobMeta = mkEl('span', 'c-mob-meta');
    sDesc.setAttribute('role', 'gridcell');
    rowEl.append(sMod, ...cs, sDesc, sMobMeta);
    const [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12, s13] = cs;
    const slot = {
      el: rowEl, sLdot, sPp, sSil, sVend, sPath, sArea, sLeaf, btnGraph, btnVer, btnSrc,
      s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12, s13, sDesc, sMobMeta,
      boundIdx: -2, boundY: -9999, rowPos: -1, isActive: false,
      t: new Array(15), c: new Array(15), hPp: true, hSil: true, hVend: true, hDot: true, hVer: true, pA: '', pL: '',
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
      const rm = slot.boundIdx >= 0 ? rowAt(slot.boundIdx) : null;
      if (rm) { const sil = siliconTheoryMap.get(rm.path); if (sil) openSiliconView(sil.block, 'block'); }
    });
    btnGraph.addEventListener('click', (e) => {
      e.stopPropagation();
      const rm = slot.boundIdx >= 0 ? rowAt(slot.boundIdx) : null;
      if (rm && !rm.isVirtual) flyToGraphModule(rm.path);
    });
    btnVer.addEventListener('click', (e) => {
      e.stopPropagation();
      const rm = slot.boundIdx >= 0 ? rowAt(slot.boundIdx) : null;
      if (rm) { const pr = proofMap.get(rm.path); if (pr) ensureKernelDrawer(true, pr); }
    });
    btnSrc.addEventListener('click', (e) => {
      e.stopPropagation();
      const rm = slot.boundIdx >= 0 ? rowAt(slot.boundIdx) : null;
      if (rm) openLeanViewer(rm.path);
    });

    pool.push(slot);
    frag.appendChild(rowEl);
  }
  spacerEl.appendChild(frag);
}

const setCell = (node, slot, idx, txt, cls, i1 = '', i2 = '', sub = '') => {
  if (slot.t[idx] !== txt) { slot.t[idx] = txt; (node._tx || node).textContent = txt; }
  if (slot.c[idx] !== cls) { slot.c[idx] = cls; node.className = cls; }
  if (node._i1) {
    if (node._k1 !== i1) { node._k1 = i1; node._i1.toggleAttribute('hidden', !i1); if (i1) node._u1.setAttribute('href', i1); }
    if (node._k2 !== i2) { node._k2 = i2; node._i2.toggleAttribute('hidden', !i2); if (i2) node._u2.setAttribute('href', i2); }
    if (node._st !== sub) { node._st = sub; node._sub.hidden = !sub; node._sub.textContent = sub; }
  }
};
const wallCls = (ms) => (ms >= 18e4 ? 'c-wall wh-4' : ms >= 9e4 ? 'c-wall wh-3' : ms >= 3e4 ? 'c-wall wh-2' : ms >= 1e4 ? 'c-wall wh-1' : ms > 0 ? 'c-wall wh-0' : '');
const statSpec = (m, pr) => (pr ? ['#ig-kern', `${m.status} ·K`, 'st-pill st-kern', ''] : [m.statIco, m.statLbl, m.statTone, m.statTrail]);

function bindRowSlot(slot, modId) {
  const m = rowAt(modId);
  if (!m) return;
  const [pA, pL] = (m.pSplit ||= splitModPath(m.path)), hV = !m.vendored;
  if (slot.pA !== pA) { slot.pA = pA; slot.sArea.textContent = pA; }
  if (slot.pL !== pL) { slot.pL = pL; slot.sLeaf.textContent = pL; }
  if (slot.hVend !== hV) { slot.sVend.hidden = hV; slot.hVend = hV; }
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

  const li = liveInfoFor(m.path);
  const hideDot = !li, isW = li?.status === 'working';
  if (slot.hDot !== hideDot) { slot.sLdot.hidden = hideDot; slot.hDot = hideDot; }
  slot.sLdot.classList.toggle('is-working', isW);
  slot.el.classList.toggle('is-live', !hideDot);
  slot.el.classList.toggle('is-working', isW);
  slot.btnGraph.hidden = Boolean(m.isVirtual || m.isVendor);

  const pr = proofMap.get(m.path);
  const hideVer = !pr;
  if (slot.hVer !== hideVer) { slot.btnVer.hidden = hideVer; slot.hVer = hideVer; }

  const isCompact = isCompactViewport();
  const [stIco, stLbl, stTone, stTr] = statSpec(m, pr);
  if (colPreset === 'wide' && !isCompact) {
    setCell(slot.s1, slot, 1, m.locStr, 'c-num c-s1');
    setCell(slot.s2, slot, 2, m.thmDeclStr, 'c-num c-s2');
    setCell(slot.s3, slot, 3, m.thmPctStr, 'c-num c-s3');
    setCell(slot.s4, slot, 4, m.depthStr, 'c-num c-s4');
    setCell(slot.s5, slot, 5, m.impStr, 'c-num c-s5');
    setCell(slot.s6, slot, 6, m.blastStr, `c-blast c-s6 ${m.blastClass}`);
    setCell(slot.s7, slot, 7, stLbl, `c-stat c-s7 ${stTone}`, stIco, stTr);
    setCell(slot.s8, slot, 8, pr ? 'WASM' : m.trustStr, `c-stat c-w c-s8 ${pr ? 'c-pure' : m.trustClass}`);
    setCell(slot.s9, slot, 9, m.scopeStr, `c-stat c-w c-s9 ${m.scopeClass}`);
    setCell(slot.s10, slot, 10, m.churnStr, 'c-num c-w c-s10');
    setCell(slot.s11, slot, 11, m.auditFlagsStr, `c-stat c-w c-s11 ${m.auditFlagsClass}`);
    setCell(slot.s12, slot, 12, m.ageStr, `c-num c-w c-s12 c-age ${m.ageCls}`);
    const [liIco, lt, lc] = !li ? ['', '—', ''] : li.status === 'working' ? ['#ig-work', li.traces ? `LIVE ${li.traces}` : 'LIVE', ' c-live'] : li.status === 'failed' ? ['#ig-fail', 'FAIL', ' c-ax'] : li.status === 'sorry' ? ['#ig-sorry', li.traces ? `${li.traces}` : 'SORRY', ' c-sorry'] : li.wallMs > 0 && li.traces ? ['#ig-built', `${li.traces} ${fmtMsCompact(li.wallMs)}`, ' c-live'] : li.wallMs > 0 ? ['#ig-built', fmtMsCompact(li.wallMs), ' st-built'] : li.traces ? ['#ig-work', `${li.traces}`, ' c-live'] : [li.status === 'built' ? '#ig-built' : '#ig-work', li.status === 'built' ? 'BUILT' : 'LIVE', li.status === 'built' ? ' st-built' : ' c-live'];
    setCell(slot.s13, slot, 13, lt, `c-num c-w c-s13 c-stat-r${lc}`, liIco);
  } else if (colPreset === 'audit' && !isCompact) {
    setCell(slot.s1, slot, 1, m.thmPctStr, 'c-num c-s1');
    setCell(slot.s2, slot, 2, m.depthStr, 'c-num c-s2');
    setCell(slot.s3, slot, 3, m.blastStr, `c-blast c-s3 ${m.blastClass}`);
    setCell(slot.s4, slot, 4, pr ? 'WASM' : m.trustStr, `c-stat c-s4 ${pr ? 'c-pure' : m.trustClass}`);
    setCell(slot.s5, slot, 5, m.scopeStr, `c-stat c-s5 ${m.scopeClass}`);
    setCell(slot.s6, slot, 6, m.churnStr, 'c-num c-s6');
    setCell(slot.s7, slot, 7, m.auditFlagsStr, `c-stat c-s7 hide-md ${m.auditFlagsClass}`);
  } else if (colPreset === 'live' && !isCompact) {
    const cb = li?.cb, wallMs = li?.wallMs || 0;
    setCell(slot.s1, slot, 1, li?.traces ? `● ${li.traces}` : '—', `c-num c-s1 ${li?.traces ? 'c-live' : 'c-dim'}`);
    if (hasProfiledColabData()) {
      setCell(slot.s2, slot, 2, wallMs > 0 ? fmtMsCompact(wallMs) : '—', `c-num c-s2 ${wallCls(wallMs)}`);
      setCell(slot.s3, slot, 3, cb?.elab_ms > 0 ? fmtMsCompact(cb.elab_ms) : '—', 'c-num c-s3');
      setCell(slot.s4, slot, 4, cb?.kernel_ms > 0 ? fmtMsCompact(cb.kernel_ms) : '—', `c-num c-s4 ${cb?.kernel_ms > 0 ? 'c-pure' : ''}`);
      setCell(slot.s5, slot, 5, cb?.heartbeats > 0 ? fmtCompactNum(cb.heartbeats) : '—', 'c-num c-s5');
    } else {
      const st = li?.status || '';
      const [bIco, bTxt, bCls] = st === 'working' ? ['#ig-work', 'WORKING', 'st-pill st-work'] : st === 'failed' ? ['#ig-fail', 'FAIL', 'st-pill st-ax'] : st === 'sorry' ? ['#ig-sorry', 'SORRY', 'st-pill st-sorry'] : (st === 'built' || wallMs > 0) ? ['#ig-built', 'BUILT', 'st-built'] : li ? ['#ig-work', 'LIVE', 'st-pill st-work'] : ['', '—', 'c-dim'];
      setCell(slot.s2, slot, 2, bTxt, `c-stat c-s2 ${bCls}`, bIco);
      setCell(slot.s3, slot, 3, wallMs > 0 ? fmtMsCompact(wallMs) : '—', `c-num c-s3 ${wallCls(wallMs)}`);
      setCell(slot.s4, slot, 4, li?.ts > 0 ? fmtClock(li.ts) : '—', `c-num c-s4 ${li?.ts > 0 ? 'c-live' : 'c-dim'}`);
      setCell(slot.s5, slot, 5, stLbl, `c-stat c-s5 ${stTone}`, stIco, stTr);
    }
    setCell(slot.s6, slot, 6, m.blastStr, `c-blast c-s6 ${m.blastClass}`);
    setCell(slot.s7, slot, 7, m.ageStr, `c-num c-s7 hide-md c-age ${m.ageCls} ${m.revCls}`, '', '', m.revSub);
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
      setCell(slot.s6, slot, 6, stLbl, `c-stat c-s6 ${stTone}`, stIco, stTr);
    }
    setCell(slot.s7, slot, 7, m.ageStr, `c-num c-s7 hide-md c-age ${m.ageCls} ${m.revCls}`, '', '', m.revSub);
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

    if (slot.rowPos !== rowPos) { slot.rowPos = rowPos; slot.el.setAttribute('aria-rowindex', String(rowPos + 2)); }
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

function wantsLiveColumns() {
  return sortMode === 12 || sortMode === 13 || liveOnlyFilter || liveQueryOnly;
}

function computeEffectiveColPreset() {
  if (autoLiveCols && (sortMode === 12 || (sortMode === 13 && !livePaneEl.hidden) || liveOnlyFilter || liveQueryOnly)) return 'live';
  if (wideAuto && !isCompactViewport()) return 'wide';
  if (autoLiveCols && wantsLiveColumns()) return 'live';
  return userColPreset;
}

function applyColPresetChrome() {
  indexPaneEl.dataset.preset = colPreset;
  if (controlsEl) {
    controlsEl.classList.toggle('is-wide-cols', colPreset === 'wide');
  }
  if (colPresetGroupEl) {
    for (const b of colPresetGroupEl.querySelectorAll('.fbtn')) {
      const on = b.dataset.preset === colPreset;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }
}

function syncResponsiveIndexPreset(forceRender = false) {
  const paneW = indexPaneEl && !indexPaneEl.hidden ? indexPaneEl.clientWidth : window.innerWidth;
  const nextWide = !isCompactViewport() && paneW >= WIDE_INDEX_MIN_PX;
  const prevPreset = colPreset;
  wideAuto = nextWide;
  colPreset = computeEffectiveColPreset();
  applyColPresetChrome();
  if (forceRender || prevPreset !== colPreset) {
    updateColumnHeaders();
    renderPool(true);
  }
}

function setColPreset(name) {
  if (!PRESET_HEADERS[name] || name === 'wide') return;
  if (name === 'live') {
    autoLiveCols = true;
  } else {
    autoLiveCols = false;
    userColPreset = name;
  }
  colPreset = computeEffectiveColPreset();
  applyColPresetChrome();
  updateColumnHeaders();
  syncLiveConnections();
  renderPool(true);
}

const AUDIT_PRESETS = {
  'top-sorry': [FLAG_SORRY, FLAG_VENDOR, 6, 'core', false],
  'deep-pure': [FLAG_TRANS_PURE, 0, 7, 'core', false],
  'compiler-trusted': [FLAG_ND, FLAG_VENDOR, 6, 'audit', false],
  pillars: [FLAG_PILLAR, 0, 11, 'core', false],
  'hot-frontier': [0, FLAG_VENDOR, 10, 'audit', false],
  'slow-colab': [0, 0, 12, 'live', true],
  'perm-gaps': [FLAG_PERM_GAP, 0, 6, 'audit', false],
};
function applyAuditPreset(name) {
  scopeFilter = -1; sortDir = 0;
  const spec = AUDIT_PRESETS[name];
  if (spec) {
    [reqFlags, forbidFlags, sortMode, , liveOnlyFilter] = spec;
    setColPreset(spec[3]);
  } else {
    reqFlags = forbidFlags = 0; liveOnlyFilter = false; sortMode = 0;
  }
  sortSelect.value = String(sortMode);
  syncFilterUi(); syncLiveConnections(); runSearch(true);
}

function syncVendorUi() {
  const b = el('vendor-toggle');
  if (b) {
    const n = vendorIdx ? vendorIdx.count : (meta?.stats?.audited_vendored_modules || 9095);
    b.textContent = vendorLoadP && !vendorIdx ? 'LOADING…' : vendorOn ? `VENDOR ON (+${fmtCompactNum(n)})` : `+${fmtNum(n)} VENDOR`;
    b.setAttribute('aria-pressed', vendorOn ? 'true' : 'false');
  }
  if (!areaSelect) return;
  for (const o of [...areaSelect.options]) if (parseInt(o.value, 10) >= VENDOR_AREA_BASE) o.remove();
  if (vendorOn && vendorIdx) {
    for (const a of vendorIdx.areas) {
      areaSelect.appendChild(Object.assign(document.createElement('option'), { value: String(VENDOR_AREA_BASE + a.id), textContent: `${a.name} (${fmtNum(a.count)})` }));
    }
    if (areaFilter >= VENDOR_AREA_BASE) areaSelect.value = String(areaFilter);
  }
}
function setVendorEnabled(on, reset = true) {
  vendorOn = Boolean(on);
  if (!vendorOn && areaFilter >= VENDOR_AREA_BASE) { areaFilter = -1; if (areaSelect) areaSelect.value = '-1'; }
  if (vendorOn && !vendorIdx) {
    vendorLoadP ||= import(assetUrl('/vendor_index.js'))
      .then((m) => m.loadVendorIndex({ assetUrl, getHeadSha: () => meta?.head_sha }))
      .then((vi) => {
        vendorIdx = vi;
        if (activeIds.length < rows.length + vi.count + 256) activeIds = new Uint32Array(rows.length + vi.count + 256);
        syncVendorUi();
        if (vendorOn && wasmInstance) runSearch(reset);
        return vi;
      })
      .catch(() => { vendorOn = false; vendorLoadP = null; syncVendorUi(); return null; });
    syncVendorUi();
    return;
  }
  syncVendorUi();
  if (wasmInstance) runSearch(reset);
}

function runSearch(resetScroll = true) {
  if (!wasmInstance) return 0;
  const { written } = encoder.encodeInto(qInput.value, queryView);
  const t0 = performance.now();
  const wasmSort = sortMode >= 12 ? 0 : sortMode;
  const isVendArea = areaFilter >= VENDOR_AREA_BASE;
  let hits = isVendArea ? 0 : wasmInstance.exports.parse_and_search_v4(written, areaFilter, reqFlags, forbidFlags, scopeFilter, wasmSort, sortDir);
  let parsedLiveOnly = isVendArea ? /\bis:live\b/i.test(qInput.value) : new Uint32Array(wasmMemory.buffer, wasmInstance.exports.hud_viz_ptr() + 508, 1)[0] !== 0;
  if (parsedLiveOnly !== liveQueryOnly) {
    liveQueryOnly = parsedLiveOnly;
    if (liveQueryOnly) autoLiveCols = true;
    else if (!wantsLiveColumns()) autoLiveCols = false;
  } else if (!wantsLiveColumns()) {
    autoLiveCols = false;
  }
  const nextPreset = computeEffectiveColPreset();
  const presetChanged = nextPreset !== colPreset;
  if (presetChanged) {
    colPreset = nextPreset;
    applyColPresetChrome();
  }
  const effLiveOnly = liveOnlyFilter || parsedLiveOnly;

  let outCount = 0;
  virtualRows = [];
  const hasCellSet = Boolean(customModuleSet && customModuleSet.paths.size > 0);
  const cellSet = hasCellSet ? customModuleSet.paths : null;
  if (effLiveOnly || hasCellSet) {
    for (let i = 0; i < hits; i++) {
      const id = outU32[i], p = rows[id]?.path;
      if (!p || (cellSet && !cellSet.has(p)) || (effLiveOnly && !liveInfoFor(p))) continue;
      activeIds[outCount++] = id;
    }
  } else if (hits > 0) {
    activeIds.set(outU32.subarray(0, hits), 0);
    outCount = hits;
  }

  const vn = vendorIdx ? vendorIdx.count : 0;
  if (vendorOn && vendorIdx) {
    outCount = vendorIdx.filterAndMerge({
      coreIds: activeIds, coreCount: outCount, coreLen: rows.length, coreRowAt: (id) => rows[id],
      query: qInput.value, vendorAreaId: isVendArea ? areaFilter - VENDOR_AREA_BASE : -1,
      coreAreaSelected: areaFilter >= 0 && !isVendArea,
      reqFlags, forbidFlags, scopeFilter, sortMode, sortDir, effLiveOnly, cellSet, liveInfoFor, outBuf: activeIds,
    });
  }

  if ((sortMode === 13 || effLiveOnly) && !hasCellSet && areaFilter === -1 && reqFlags === 0 && scopeFilter === -1 && liveActiveByMod.size) {
    const qLow = qInput.value.replace(/\b-?is:[a-z0-9_-]+/gi, '').trim().toLowerCase(), cut = Date.now() - 864e5;
    for (const [p, la] of liveActiveByMod) {
      if (pathToRowId.get(p) !== undefined || (vendorOn && vendorIdx?.idForPath(p) !== undefined) || (la.ts > 0 && la.ts < cut) || (qLow && !p.toLowerCase().includes(qLow)) || outCount >= activeIds.length) continue;
      const st = la.status === 'working' ? 'WORKING' : 'IN-FLIGHT';
      virtualRows.push({ ...VIRTUAL_BASE, path: p, status: st, statusRich: st, statLbl: st, url: githubUrlFor({ path: p }) });
      activeIds[outCount++] = rows.length + vn + virtualRows.length - 1;
    }
  }

  if ((sortMode === 12 || sortMode === 13) && outCount > 1) {
    const tmp = Array.from(activeIds.subarray(0, outCount));
    const asc = sortDir === 1;
    const score = (id) => {
      const p = rowAt(id)?.path;
      const li = p ? liveInfoFor(p) : null;
      if (!li) return 0;
      if (sortMode === 12) return li.wallMs || 0;
      return (li.status === 'working' ? 2e15 : 1e15) + (li.ts || li.traces || 1);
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
  matchCountEl.textContent = `${fmtNum(activeCount)}/${fmtNum(rows.length + (vendorOn ? vn : 0) + virtualRows.length)}`;
  el('stat-perf').textContent = dtUs === 0 ? '<100µs' : `${Math.round(dtUs)}µs`;
  recordEngineLatencySample(dtUs);
  updateColumnHeaders();
  if (!livePaneEl.hidden) liveUi?.refreshActiveProofs?.();
  renderPool(presetChanged || sortMode >= 12 || virtualRows.length > 0, resetScroll ? 0 : -1);
  return dtUs;
}

let openExternalDossierInfo = null;
function closeModuleDossier() {
  openDossierId = -1; openExternalDossierInfo = null;
  if (modDossierEl) modDossierEl.hidden = true;
  document.body.classList.remove('has-lv-dossier');
  syncNavState(); leanViewer?.syncPairedDock?.();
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

async function openModuleDossier(modId, ext = null) {
  if (!ext && modId >= rows.length) {
    const vm = rowAt(modId);
    if (vm) return openModuleDossier(-1, { modPath: vm.path, repo: 'physproof', relPath: vm.relPath || `${vm.path.replace(/\./g, '/')}.lean`, githubUrl: vm.url, label: vm.isVendor ? vm.area.toUpperCase() : 'LIVE IN-FLIGHT' });
  }
  if (!modDossierEl || !mdBodyEl || (!ext && (modId < 0 || modId >= rows.length))) return;
  const already = !ext && openDossierId === modId && !openExternalDossierInfo && !modDossierEl.hidden && mdBodyEl.childElementCount > 0;
  openDossierId = ext ? -1 : modId;
  openExternalDossierInfo = ext;
  if (mdGraphBtn) mdGraphBtn.hidden = Boolean(ext);
  if (isCompactViewport()) { if (!livePaneEl.hidden) toggleLive(false); if (!kernelDrawerEl.hidden) ensureKernelDrawer(false); }
  modDossierEl.hidden = false;
  syncNavState(); leanViewer?.syncPairedDock?.();
  if (mdGhLink) mdGhLink.href = ext ? (ext.githubUrl || mdGhLink.href) : rows[modId].url;
  if (already) return;
  try {
    const ui = await ensureDossierUiLoaded();
    if (ext) { if (openExternalDossierInfo === ext) ui.renderExternalModuleDossier(ext); }
    else if (openDossierId === modId) await ui.renderModuleDossier(modId);
  } catch (err) {
    if (mdBodyEl && (ext ? openExternalDossierInfo === ext : openDossierId === modId)) mdBodyEl.textContent = `DOSSIER ERR: ${err?.message || err}`;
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
  mountHudViz('hud-viz-engine', svg, `${bootTxt} · 10 wasm cores`);
}

function renderHudMicroViz(allRows) {
  if (!wasmInstance?.exports?.compute_hud_viz || !wasmMemory) return;
  const nProjRaw = wasmInstance.exports.compute_hud_viz();
  if (!nProjRaw) return;
  const nProj = Math.max(1, nProjRaw), hv = new Uint32Array(wasmMemory.buffer, wasmInstance.exports.hud_viz_ptr(), 128), W = 96, H = 23;
  const mkSvg = (grid = true) => {
    const s = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    if (grid) s.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    return s;
  };
  const [medLoc, medDepth, p90Depth, medHop, permGaps, guarded, stdOnly, ndCnt, axUnsafe, recent14, totalRev] =
    [hv[16], hv[31], hv[80], hv[81], hv[46], hv[82], hv[83], hv[84], hv[85], hv[86], hv[87]];
  {
    const B = 16, svg = mkSvg(), pts = []; let maxB = 1;
    for (let i = 0; i < B; i++) if (hv[89 + i] > maxB) maxB = hv[89 + i];
    for (let i = 0; i < B; i++) pts.push([+(1 + ((W - 2) * i) / (B - 1)).toFixed(1), +(H - 2 - ((H - 4) * Math.sqrt(hv[89 + i] / maxB))).toFixed(1)]);
    const lineD = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
    svg.append(svgEl('path', { d: `${lineD} L${W - 1} ${H - 1} L1 ${H - 1} Z`, class: 'hsvg-area-live' }), svgEl('path', { d: lineD, class: 'hsvg-line-live' }), svgEl('circle', { cx: pts[B - 1][0], cy: pts[B - 1][1], r: 1.8, class: 'hsvg-dot-live' }));
    mountHudViz('hud-viz-mods', svg, `${recent14} active ≤14d · ${fmtCompactNum(totalRev)} commits`);
  }
  {
    const areas = []; let fullPure = 0;
    for (let a = 0; a < 32; a++) {
      const pk = hv[47 + a], total = pk & 0xffff;
      if (!total) continue;
      const pure = pk >>> 16;
      if (pure === total) fullPure++;
      areas.push({ total, pure });
    }
    areas.sort((a, b) => b.total - a.total);
    const top = areas.slice(0, 10), svg = mkSvg(), slotW = W / Math.max(1, top.length), bw = Math.max(4, slotW - 2.4).toFixed(1);
    top.forEach((st, i) => {
      const x = +(i * slotW + 1.2).toFixed(1), fullH = H - 3, pureH = Math.max(1, Math.round(fullH * (st.total > 0 ? st.pure / st.total : 0))), taintH = Math.max(0, fullH - pureH);
      if (taintH > 0) svg.appendChild(svgEl('rect', { x, y: 1, width: bw, height: taintH, class: 'hsvg-bar-sorry-dim' }));
      svg.appendChild(svgEl('rect', { x, y: 1 + taintH, width: bw, height: pureH, class: 'hsvg-bar-pure' }));
    });
    mountHudViz('hud-viz-pure', svg, `${fullPure}/${areas.length} areas 100% pure`);
  }
  const mkBars = (off, n, pad, useSqrt, clsFn) => {
    const svg = mkSvg(), slotW = W / n, bw = Math.max(3, slotW - pad).toFixed(1);
    let maxV = 1;
    for (let i = 0; i < n; i++) if (hv[off + i] > maxV) maxV = hv[off + i];
    for (let i = 0; i < n; i++) {
      const v = hv[off + i]; if (!v) continue;
      const bh = Math.max(2, Math.round((H - 3) * (useSqrt ? Math.sqrt(v / maxV) : v / maxV)));
      svg.appendChild(svgEl('rect', { x: +(i * slotW + pad / 2).toFixed(1), y: H - 1 - bh, width: bw, height: bh, class: clsFn(i) }));
    }
    return svg;
  };
  mountHudViz('hud-viz-sorry', mkBars(32, 8, 2, true, (i) => (i === 0 ? 'hsvg-bar-sorry' : 'hsvg-bar-sorry-dim')), `${permGaps} perm · med ${medHop} hops`);
  {
    const wasmCnt = proofMap?.size || 0, guardPct = Math.round((100 * guarded) / nProj), svg = mkSvg(false);
    let cx = 0;
    for (const [val, cls] of [[guarded, 'hsvg-bar-pure'], [stdOnly, 'hsvg-bar-muted'], [ndCnt, 'hsvg-bar-sorry'], [axUnsafe, 'hsvg-bar-ax']]) {
      if (!val) continue;
      const sw = Math.max(2, (W * val) / nProj);
      svg.appendChild(svgEl('rect', { x: cx.toFixed(1), y: 1, width: Math.min(W - cx, sw).toFixed(1), height: 5, class: cls }));
      cx += sw;
    }
    const barSpecs = [[guarded, 'hsvg-bar-pure'], [stdOnly, 'hsvg-bar'], [wasmCnt, 'hsvg-bar-live'], [ndCnt + axUnsafe, 'hsvg-bar-ax']];
    const maxLog = Math.log2(nProj + 1), slotW = W / barSpecs.length;
    barSpecs.forEach(([val, cls], i) => {
      const bh = val > 0 ? Math.max(2, Math.round(((H - 9) * Math.log2(val + 1)) / maxLog)) : 1;
      svg.appendChild(svgEl('rect', { x: (i * slotW + 2).toFixed(1), y: H - 1 - bh, width: (slotW - 4).toFixed(1), height: bh, class: cls }));
    });
    svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    mountHudViz('hud-viz-axioms', svg, `${guardPct}% guarded${wasmCnt ? ` · ${wasmCnt} wasm` : ''}`);
  }
  const thmPct = meta?.stats?.total_decls ? Math.round((100 * (meta.stats.total_theorems || 0)) / meta.stats.total_decls) : 0;
  mountHudViz('hud-viz-decls', mkBars(0, 16, 1.4, false, (i) => (i >= 10 ? 'hsvg-bar-live' : 'hsvg-bar')), `${thmPct}% theorems · med ${medLoc} LOC`);
  mountHudViz('hud-viz-pillars', mkBars(18, 12, 1.6, true, () => 'hsvg-bar-pillar'), `depth med L${medDepth} · p90 L${p90Depth}`);
  renderEngineHudViz();
}

function populateHeader(edgeInfo) {
  const s = meta.stats, setTxt = (id, v) => { const n = el(id); if (n) n.textContent = v; };
  setTxt('head-sha', meta.head_sha.slice(0, 10));
  el('head-sha').title = `${meta.head_sha} — ${meta.head_msg || ''}`;
  setTxt('toolchain', meta.toolchain.replace('leanprover/lean4:', 'lean '));
  setTxt('mathlib-pin', `mathlib ${meta.mathlib_rev.slice(0, 7)}`);
  setTxt('build-cmd', meta.build_cmd);
  if (edgeInfo?.colo) setTxt('edge-pill', `${edgeInfo.colo} · ${edgeInfo.httpProtocol}`);

  setTxt('stat-modules', fmtNum(s.project_modules));
  const modSub = el('stat-modules-sub');
  if (modSub) {
    const sp = Object.assign(document.createElement('span'), { id: 'stat-vendored', textContent: fmtNum(s.audited_vendored_modules ?? s.vendored_modules) });
    modSub.replaceChildren(document.createTextNode(`${s.areas || meta.areas?.length || 0} areas · `), sp, document.createTextNode(' vendor'));
  }
  setTxt('stat-pure', s.trans_pure_pct != null ? `${Number(s.pure_pct).toFixed(1)}% / ${Number(s.trans_pure_pct).toFixed(1)}%⊤` : `${s.pure_pct}%`);
  el('stat-pure').title = s.trans_pure_modules != null ? `Local pure: ${s.pure_project_modules}/${s.project_modules} (${s.pure_pct}%) | 100% Transitive pure: ${s.trans_pure_modules}/${s.project_modules} (${s.trans_pure_pct}%)` : '';
  const tpPct = s.trans_pure_pct != null ? Math.max(0, Math.min(100, Number(s.trans_pure_pct))) : Number(s.pure_pct || 0);
  if (el('hb-pure')) el('hb-pure').style.width = `${tpPct.toFixed(1)}%`;
  if (el('hb-taint')) el('hb-taint').style.width = `${Math.max(0, 100 - tpPct).toFixed(1)}%`;
  if (s.trans_pure_modules != null) setTxt('stat-pure-sub', `${fmtNum(s.trans_pure_modules)}/${fmtNum(s.project_modules)} trans. pure`);
  setTxt('stat-sorry', fmtNum(s.total_sorrys));
  setTxt('stat-sorry-sub', [s.tainted_modules != null && `${fmtNum(s.tainted_modules)} tainted`, s.max_blast != null && `max ↓${fmtNum(s.max_blast)}`].filter(Boolean).join(' · ') || 'open proof debt');
  setTxt('stat-axioms', fmtNum(s.total_custom_axioms));
  setTxt('stat-axioms-sub', [s.guarded_modules != null && `${fmtNum(s.guarded_modules)} guarded`, s.native_decide_modules != null && `${s.native_decide_modules} !ND`].filter(Boolean).join(' · ') || 'trust surface');
  setTxt('stat-loc', fmtNum(s.total_loc));
  setTxt('stat-decls', s.total_theorems != null ? `${fmtCompactNum(s.total_theorems)}t / ${fmtCompactNum(s.total_decls)}` : fmtNum(s.total_decls));
  el('stat-decls').title = s.total_theorems != null ? `${fmtNum(s.total_theorems)} theorems+lemmas / ${fmtNum(s.total_decls)} total declarations` : '';
  setTxt('stat-pillars', s.pillar_modules != null ? `${fmtNum(s.pillar_modules)} PP · L${s.max_depth ?? '—'}` : `L${s.max_depth ?? '—'}`);
  setTxt('stat-pillars-sub', s.scope_headlines > 0 ? `${fmtNum(s.scope_headlines)} scoped · ${s.areas || 20} areas` : s.scoped_modules != null ? `${fmtNum(s.scoped_modules)} scoped · ${s.areas || 20} areas` : 'PP-XXXX pillars');

  const ts = meta.trust_surface;
  if (ts) {
    const pp = ts.physproof || {}, sy = ts.system || {}, totalForb = (pp.forbidden_total || 0) + (sy.forbidden_total || 0);
    const pill = el('st-ratchet-pill');
    if (pill) { pill.textContent = `${totalForb} FORBIDDEN HOOKS`; pill.className = `pill ${totalForb === 0 ? 'c-pure' : 'c-sorry'}`; }
    const fmtHooks = (x) => `${x.implemented_by ?? 0} impl_by · ${x.csimp ?? 0} csimp · ${x.extern ?? 0} @[extern] · ${x.unsafe ?? 0} unsafe · ${x.skip_kernel_tc ?? 0} skipKernelTC · ${x.trusted_arith ?? 0} trustedArith`;
    const uph = pp.unused_physics_hyp != null ? ` · ${pp.unused_physics_hyp} unusedPhysHyp` : '';
    setTxt('st-pp-line', `${fmtHooks(pp)} · ${pp.native_decide_hits ?? 24}/${pp.native_decide_ceiling ?? 24} pinned !ND${uph}`);
    setTxt('st-sys-line', `${fmtHooks(sy)} · ${sy.native_decide_hits ?? 0} !ND · Zero-Mathlib Core${sy.scanned && sy.lean_files ? ` (${sy.lean_files} files)` : ''}`);
  }
  if (meta?.bin_bytes) setTxt('stat-engine-sub', `PPL3 · ${(meta.bin_bytes / 1024).toFixed(0)} KB`);
  if (hudCompactTxtEl) {
    const pureBrief = s.trans_pure_pct != null ? `${Number(s.pure_pct).toFixed(1)}% / ${Number(s.trans_pure_pct).toFixed(1)}%⊤ pure` : `${s.pure_pct}% pure`;
    const declBrief = s.total_theorems != null ? `${fmtCompactNum(s.total_theorems)}t / ${fmtCompactNum(s.total_loc)} LOC` : `${fmtCompactNum(s.total_loc)} LOC`;
    hudCompactTxtEl.textContent = `${fmtNum(s.project_modules)} mod (+${s.vendored_modules}v) · ${pureBrief} · ${s.total_sorrys} sorry (↓${s.max_blast ?? 0}) · ${s.total_custom_axioms} ax · ${declBrief}${s.pillar_modules != null ? ` · ${s.pillar_modules} PP · L${s.max_depth ?? ''}` : ''}`;
  }
  if (qInput && s.total_modules) qInput.placeholder = `Filter ${fmtNum(s.total_modules)} modules… (PP-0001, is:nd, scope:clauses, depth:>20)`;

  const optFrag = document.createDocumentFragment(), wFrag = document.createDocumentFragment();
  const mkWBtn = (areaId, lbl) => { const b = Object.assign(document.createElement('button'), { type: 'button', className: areaFilter === areaId ? 'warea active' : 'warea', textContent: lbl }); b.dataset.area = String(areaId); return b; };
  wFrag.appendChild(mkWBtn(-1, `All (${s.total_modules})`));
  for (const a of meta.areas) {
    optFrag.appendChild(Object.assign(document.createElement('option'), { value: String(a.id), textContent: `${a.name} (${a.count})` }));
    wFrag.appendChild(mkWBtn(a.id, `${a.name} ${a.count}`));
  }
  const prevArea = areaSelect.value;
  while (areaSelect.options.length > 1) areaSelect.remove(1);
  areaSelect.appendChild(optFrag);
  areaSelect.value = prevArea;
  if (areaSelect.value !== prevArea) areaSelect.value = '-1';
  watchAreasEl.replaceChildren(wFrag);
  syncVendorUi();
}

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
  if (freshMap.size > 128) {
    const cut = performance.now() - FRESH_GLOW_MS;
    for (const [k, t] of freshMap) if (t < cut) freshMap.delete(k);
  }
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
  if (needsPulse) syncIndexLivePresetChrome();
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

function syncLiveButtonChrome() {
  const buildHot =
    effectiveRunStatus(latestBuild) === 'running' ||
    effectiveRunStatus(latestLeanOsBuild) === 'running';
  const hot = liveRoomsActiveCount > 0 || mainSessionActive || buildHot;
  if (liveToggleBtn) {
    liveToggleBtn.classList.toggle('is-live-hot', hot);
    liveToggleBtn.dataset.liveState = hot ? 'live' : 'standby';
  }
  const dot = el('live-dot');
  if (dot) dot.className = hot ? 'dot streaming' : 'dot';
}

function syncIndexLivePresetChrome() {
  syncLiveButtonChrome();
}

function isSessionFresh(s) {
  if (!s?.active) return false;
  const last = Number(s.updated_at || s.started_at || 0);
  return !(last > 0 && Date.now() - last > BUILD_STALE_MS);
}

function applyBakedLiveHeader(mainSession, leanOsSession, socSession) {
  bakedLiveSessions = { main: mainSession || null, leanOs: leanOsSession || null, soc: socSession || null };
  if (liveUi) {
    liveUi.updateLiveHeader(mainSession, leanOsSession, socSession);
    return;
  }
  const mainOn = isSessionFresh(mainSession);
  const loOn = isSessionFresh(leanOsSession);
  const socOn = isSessionFresh(socSession);
  mainSessionActive = mainOn;
  const activeCnt = (mainOn ? 1 : 0) + (loOn ? 1 : 0) + (socOn ? 1 : 0);
  liveRoomsActiveCount = activeCnt;
  const lbl = el('live-label');
  if (lbl) lbl.textContent = activeCnt >= 2 ? `LIVE (${activeCnt})` : 'LIVE';
  if (rvLiveLabelEl) rvLiveLabelEl.textContent = loOn ? 'OS LIVE' : 'LIVE FEED';
  syncIndexLivePresetChrome();
}

function ensureLiveUiLoaded() {
  if (liveUi) return Promise.resolve(liveUi);
  liveUiPromise ||= import(assetUrl('/live_ui.js')).then((mod) => (liveUi = mod.createLiveUi({
    el, livePaneEl, fmtNum, fmtClock, fmtDateClock, fmtFullLocalUtc, getLocalTzShort, rootWsUrl, isPageVisible, isCompactViewport,
    effectiveRunStatus, recordBuiltDurationFromEvent, applyFreshGlow, stampFreshBatch, loadLogWasmFactory,
    colabByMod, builtWallByMod, liveTracesByMod, liveActiveByMod, mergeLiveActiveModules, openModuleDossierByPath,
    mainTraceFreshAt, buildSnapshotsByRunId, recentMainTraceEvents, recentSocTraceEvents, siliconTheoryMap,
    ensureTagsManifestLoaded, ensureSocManifestLoaded, switchView, toggleLive, openLeanViewer, openJournalFocus,
    ensureKernelDrawer, openSiliconView, scheduleIndexLiveRefresh, syncIndexLivePresetChrome, updateColumnHeaders, runSearch, renderPool,
    getSharedSparkWasm: () => sharedSparkWasm, setSharedSparkWasm: (st) => { if (!sharedSparkWasm) sharedSparkWasm = st; },
    getPathToRowId: () => pathToRowId,
    setIndexLiveMode: (toggleOnly = false) => {
      if (currentMode !== 'index') switchView('index');
      if (toggleOnly && sortMode === 13) liveOnlyFilter = !liveOnlyFilter;
      else { sortMode = 13; sortDir = 0; autoLiveCols = true; }
      if (sortSelect) sortSelect.value = '13';
      syncFilterUi(); syncResponsiveIndexPreset(false); syncLiveConnections(); runSearch(true);
    },
    getCurrentMode: () => currentMode, getMeta: () => meta, getRows: () => rows, getColPreset: () => colPreset,
    getLiveOnlyFilter: () => liveOnlyFilter, getSortMode: () => sortMode,
    getLatestBuild: () => latestBuild, setLatestBuild: (b) => { latestBuild = b; },
    getLatestLeanOsBuild: () => latestLeanOsBuild, setLatestLeanOsBuild: (b) => { latestLeanOsBuild = b; },
    getGraphController: () => graphController, getRiscvController: () => riscvController, getSocController: () => socController,
    getBakedLiveSessions: () => bakedLiveSessions,
    setMainSessionActive: (v) => { mainSessionActive = Boolean(v); },
    setLiveRoomsActive: (n) => { liveRoomsActiveCount = Math.max(0, Number(n) || 0); },
    focusIndexQuery: (modPath) => {
      switchView('index'); qInput.value = modPath;
      if (!vendorOn && /^OAI\./i.test(modPath)) setVendorEnabled(true, true);
      else runSearch(true);
    },
  }))).catch((err) => { liveUiPromise = null; console.error('live_ui load failed:', err); return null; });
  return liveUiPromise;
}

function syncLiveConnections() {
  const needsAny = currentMode === 'graph' || currentMode === 'riscv' || currentMode === 'soc' || !livePaneEl.hidden
    || (currentMode === 'index' && (colPreset === 'live' || liveOnlyFilter || sortMode === 12 || sortMode === 13));
  if (liveUi) liveUi.syncLiveConnections();
  else if (needsAny) ensureLiveUiLoaded().then((ui) => ui?.syncLiveConnections());
}

function ensureTelemetryUiLoaded() {
  if (telemetryUi) return Promise.resolve(telemetryUi);
  telemetryUiPromise ||= import(assetUrl('/telemetry_ui.js')).then((mod) => (telemetryUi = mod.createTelemetryUi({
    el, fmtNum, fmtDateClock, fmtLocalYmdHm, fmtFullLocalUtc, fmtAgo, getLocalTzShort, rootWsUrl, isPageVisible,
    applyFreshGlow, stampFreshBatch, loadLogWasmFactory, assetUrl, ensureLiveUiLoaded, switchView,
    getCurrentMode: () => currentMode, setSharedSparkWasm: (st) => { sharedSparkWasm = st; },
    onSparkWasmReady: () => liveUi?.onSparkWasmReady?.(),
    onBuildSnapshot: (b) => ensureLiveUiLoaded().then((lui) => lui?.scheduleBuildTelemetryRender(b, false)),
    onBuildDelta: (d) => ensureLiveUiLoaded().then((lui) => lui?.applyBuildDelta(d, false)),
    setAgentsOpen: (open) => setAgentsOpenRef(open),
    getEngineStats: () => ({ coldBootMs: coldBootMsLast, searchLatencyHist, binBytes: meta?.bin_bytes || 0, modCount: rows.length }),
  }))).catch((err) => { telemetryUiPromise = null; console.error('telemetry_ui load failed:', err); return null; });
  return telemetryUiPromise;
}

function syncNavState() {
  const compact = isCompactViewport();
  const liveOpen = !livePaneEl.hidden;
  const kernelOpen = !kernelDrawerEl.hidden;
  const isIndexMode = currentMode === 'index';
  const mobileOverlayOpen = compact && (liveOpen || kernelOpen);

  const showIndexChrome = isIndexMode && !mobileOverlayOpen;
  hudEl.hidden = !showIndexChrome;
  controlsEl.hidden = !showIndexChrome;
  watchAreasEl.style.display = showIndexChrome ? '' : 'none';

  const showBaseTabs = !mobileOverlayOpen;
  for (const [btn, m] of [
    [tabIndexBtn, 'index'], [tabGraphBtn, 'graph'], [tabTelBtn, 'telemetry'], [tabRiscvBtn, 'riscv'],
    [tabSocBtn, 'soc'], [tabJournalBtn, 'journal'], [tabControlBtn, 'control'], [tabLabBtn, 'lab'], [tabEngineBtn, 'engine'],
  ]) {
    if (!btn) continue;
    const on = showBaseTabs && currentMode === m;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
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
      if (v === 'soc') socController?.setPaused(currentMode !== 'soc' || Boolean(st['soc-wave']));
      if (v === 'control') controlController?.setPaused(currentMode !== 'control' || Boolean(st['ctrl-phase'] && st['ctrl-osc']));
    },
  }))).catch(() => { frameP = null; return null; });
  return frameP.then((f) => { if (f && vk) f.enhanceView(vk); return f; });
}
function openCommandPalette() {
  if (paletteCtl) { paletteCtl.toggle(); return; }
  paletteP ||= import(assetUrl('/palette.js')).then((m) => (paletteCtl = m.createCommandPalette({
    switchView, toggleLive, toggleVerify: () => ensureKernelDrawer(),
    toggleStack: () => el('stack-toggle')?.click(), toggleAgents: () => el('agents-toggle')?.click(), toggleProv: () => el('prov-toggle')?.click(),
    openGlossary: () => openLeanViewer('glossary', { kind: 'glossary' }),
    focusFrame: () => ensureFramesLoaded(currentMode).then((f) => f?.focusActiveFrame()),
    toggleRightCol: () => ensureFramesLoaded(currentMode).then((f) => f?.toggleRightColumn(currentMode)),
    toggleHud: () => el(hudEl.classList.contains('is-collapsed') ? 'hud-expand' : 'hud-toggle')?.click(),
    resetFrames: () => ensureFramesLoaded(currentMode).then((f) => f?.resetActiveView()),
    applyAudit: (v) => { switchView('index'); applyAuditPreset(v); },
  }))).catch(() => { paletteP = null; return null; });
  paletteP.then((p) => p?.toggle());
}

function toggleLive(forceState, forceMode = null) {
  const next = typeof forceState === 'boolean' ? forceState : livePaneEl.hidden;
  if (next && currentMode === 'telemetry') switchView('index');
  if (next && !kernelDrawerEl.hidden) ensureKernelDrawer(false);
  if (next && isCompactViewport()) closeModuleDossier();
  if (next) {
    sortMode = 13; sortDir = 0; autoLiveCols = true;
    if (sortSelect) sortSelect.value = '13';
  }
  livePaneEl.hidden = !next;
  syncResponsiveIndexPreset(false);
  if (next && wasmInstance) { syncFilterUi(); runSearch(true); }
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
  leanViewer?.syncPairedDock?.();
  window.dispatchEvent(new CustomEvent('ppl:view-change', { detail: { view: next ? 'live' : currentMode } }));
}

let kernelReqSeq = 0;
async function ensureKernelDrawer(openState, autoProof = null) {
  const req = ++kernelReqSeq;
  const next = typeof openState === 'boolean' ? openState : kernelDrawerEl.hidden;
  const wasOpen = !kernelDrawerEl.hidden;
  kernelDrawerEl.hidden = !next;
  if (wasOpen && !next && kernelDrawerEl.contains(document.activeElement)) verifyToggleBtn?.focus?.();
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
  setProofMap(mf.proofs);
  if (req !== kernelReqSeq || kernelDrawerEl.hidden) return;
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
      const gc = await mountGraphBlueprinter({
        canvas: graphCanvasEl, overlayCanvas: graphOverlayEl, statusEl: graphStatusEl, inspectorEl: graphInspectorEl,
        rows, meta, proofMap, siliconMap: siliconTheoryMap, tagsDocPromise: ensureTagsManifestLoaded(),
        loadChronicle: ensureChronicleLoaded, onVerifyModule: (p) => ensureKernelDrawer(true, p),
        onOpenSilicon: (b) => openSiliconView(b, 'block'), onOpenRiscv: () => switchView('riscv'),
        onOpenDossier: openModuleDossier, onOpenSource: openLeanViewer, onOpenLiveFeed: () => toggleLive(true, 'main'),
        onRenderDossier: (id, h) => ensureDossierUiLoaded().then((ui) => ui.renderModuleDossier(id, h)),
        onOpenInIndex: (p) => { switchView('index'); qInput.value = p; runSearch(true); },
      });
      graphController = gc;
      const ms = liveUi?.getMainSession?.() || bakedLiveSessions?.main || null;
      if (ms) gc.updateStreamSession(ms);
      if (liveActiveByMod.size) gc.ingestActiveModules?.([...liveActiveByMod.values()]);
      if (latestBuild?.modules) gc.ingestBuildSnapshot(latestBuild);
      if (recentMainTraceEvents.length) gc.ingestTraceEvents(recentMainTraceEvents, 'hello', ms);
      gc.setPaused(currentMode !== 'graph');
      return gc;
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
      riscvController?.setPaused?.(currentMode !== 'riscv');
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
        onOpenLive: () => toggleLive(true),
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

function parseLabHash(h) {
  if (h === '#lab' || h === '#lab/hensen2015_e4' || h === '#lab/bell') return 'bell';
  if (h === '#lab/pi' || h === '#lab/quest' || h === '#lab/zeta' || /^#lab\/[a-z0-9_-]+$/.test(h)) return h.slice(5);
  return null;
}
function routeHash(fb = false) {
  const ls = parseLabHash(location.hash);
  if (ls) switchView('lab', ls);
  else if (/^#telemetry(?:\/|$)/.test(location.hash)) switchView('telemetry');
  else if (location.hash === '#graph') switchView('graph');
  else if (location.hash === '#os' || location.hash === '#riscv') switchView('riscv');
  else if (location.hash === '#soc' || location.hash.startsWith('#soc/')) location.hash.length > 5 ? openSiliconView(decodeURIComponent(location.hash.slice(5)), 'block') : switchView('soc');
  else if (location.hash === '#journal' || location.hash.startsWith('#journal/')) openJournalFocus(location.hash.length > 9 ? { milestoneId: decodeURIComponent(location.hash.slice(9)) } : {});
  else if (location.hash === '#control') switchView('control');
  else if (location.hash === '#engine') switchView('engine');
  else if (location.hash === '#verify' || location.hash.startsWith('#verify/')) ensureKernelDrawer(true, location.hash.length > 8 ? decodeURIComponent(location.hash.slice(8)) : null);
  else if (location.hash === '#glossary' || location.hash.startsWith('#glossary/')) openLeanViewer('glossary', { kind: 'glossary', term: decodeURIComponent(location.hash.slice(10)) });
  else if (location.hash === '#live') toggleLive(true, 'parallel');
  else if (location.hash === '#live-physproof') toggleLive(true, 'main');
  else if (location.hash === '#live-lean-os') toggleLive(true, 'lean-os');
  else if (location.hash === '#live-soc') toggleLive(true, 'soc');
  else if (fb) switchView('index');
}

async function ensureLabMounted(initialTab = null) {
  if (initialTab) pendingLabTab = initialTab;
  if (labController) {
    if (initialTab) labController.setLabTab?.(initialTab);
    return;
  }
  if (labLoading || !labViewEl) return;
  labLoading = true;
  try {
    const { mountLabCockpit } = await import(assetUrl('/lab.js'));
    const tabAtMount = pendingLabTab || 'bell';
    labController = await mountLabCockpit(labViewEl, {
      initialTab: tabAtMount,
      onTabChange: (tabKey) => {
        const nextHash = tabKey === 'bell' ? '#lab' : `#lab/${tabKey}`;
        if (currentMode === 'lab' && location.hash !== nextHash) {
          history.replaceState(null, '', nextHash);
        }
      },
      onVerifyProof: (proofKey) => ensureKernelDrawer(true, proofKey),
      onOpenSource: (modPath, opts) => openLeanViewer(modPath, opts),
      onOpenLive: () => toggleLive(true, 'main'),
      getProofMap: () => proofMap,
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
    if (pendingLabTab && pendingLabTab !== tabAtMount) {
      labController.setLabTab?.(pendingLabTab);
    }
    labController?.setPaused?.(currentMode !== 'lab');
    ensureFramesLoaded('lab');
  } catch (err) {
    labViewEl.textContent = `LAB ERR: ${err.message || err}`;
  } finally {
    labLoading = false;
  }
}

async function ensureEngineMounted() {
  if (engineController || engineLoading || !engineViewEl) return;
  engineLoading = true;
  try {
    const { mountEngineObservatory } = await import(assetUrl('/engine_ui.js'));
    engineController = await mountEngineObservatory(engineViewEl, {
      onVerifyProof: (k) => ensureKernelDrawer(true, k),
      onOpenSource: (m, o) => openLeanViewer(m, o),
      onOpenInIndex: (m) => { switchView('index'); qInput.value = m; runSearch(true); },
    });
  } catch (err) {
    engineViewEl.textContent = `ENGINE ERR: ${err.message || err}`;
  } finally {
    engineLoading = false;
  }
}

function switchView(mode, subTab = null) {
  if (mode !== 'index') closeModuleDossier();
  if (isCompactViewport()) {
    if (!livePaneEl.hidden) livePaneEl.hidden = true;
    if (!kernelDrawerEl.hidden) kernelDrawerEl.hidden = true;
  }
  currentMode = mode;
  const isGraph = mode === 'graph', isTel = mode === 'telemetry', isRiscv = mode === 'riscv', isSoc = mode === 'soc', isControl = mode === 'control';
  for (const [elRef, key] of [
    [indexPaneEl, 'index'], [graphViewEl, 'graph'], [telemetryViewEl, 'telemetry'], [riscvViewEl, 'riscv'],
    [socViewEl, 'soc'], [journalViewEl, 'journal'], [controlViewEl, 'control'], [labViewEl, 'lab'], [engineViewEl, 'engine'],
  ]) if (elRef) elRef.hidden = mode !== key;
  graphController?.setPaused(!isGraph);
  riscvController?.setPaused?.(!isRiscv);
  socController?.setPaused(!isSoc);
  controlController?.setPaused(!isControl);
  labController?.setPaused?.(mode !== 'lab');
  if (!isTel) telemetryUi?.deactivate();
  const setHash = (h) => { if (location.hash !== h) history.replaceState(null, '', h); };
  if (isTel) {
    livePaneEl.hidden = true;
    ensureTelemetryUiLoaded().then((ui) => { if (currentMode === 'telemetry') ui?.activate(); });
    if (!/^#telemetry(?:\/|$)/.test(location.hash)) setHash('#telemetry');
  } else if (isGraph) { ensureGraphMounted(); setHash('#graph'); }
  else if (isRiscv) { ensureRiscvMounted(); if (location.hash !== '#os') history.replaceState(null, '', '#os'); }
  else if (isSoc) { ensureSocMounted(); setHash('#soc'); }
  else if (mode === 'journal') { ensureJournalMounted(); setHash('#journal'); }
  else if (isControl) { ensureControlMounted(); setHash('#control'); }
  else if (mode === 'lab') {
    ensureLabMounted(subTab);
    const effTab = subTab || labController?.getActiveLab?.() || null;
    setHash(effTab && effTab !== 'bell' ? `#lab/${effTab}` : (parseLabHash(location.hash) ? location.hash : '#lab'));
  } else if (mode === 'engine') { ensureEngineMounted(); setHash('#engine'); }
  else {
    const h = location.hash;
    const keepVerify = h === '#verify' && !kernelDrawerEl.hidden;
    if (!keepVerify && /^#(?:telemetry(?:\/[a-z0-9_-]+)?|graph|os|riscv|soc|journal|control|lab(?:\/[a-z0-9_-]+)?|engine|verify|live(?:-physproof|-lean-os|-soc)?)$/.test(h)) history.replaceState(null, '', '/');
    renderPool(false);
  }
  syncLiveConnections();
  syncNavState();
  if (isRiscv || isSoc || isTel || mode === 'journal' || isControl) ensureFramesLoaded(mode);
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
  viewportEl.addEventListener('copy', (e) => {
    const s = getSelection(), t = String(s || '').trim(), p = s?.anchorNode?.parentElement?.closest?.('.c-path');
    if (p && t && t === p.textContent && pathToRowId.get(`PhysProof.${t}`) != null) { e.clipboardData?.setData('text/plain', `PhysProof.${t}`); e.preventDefault(); }
  });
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

  qInput.addEventListener('input', () => {
    if (!vendorOn && !vendorLoadP && /(?:^|\s)(?:oai\.|is:vendor\b)/i.test(qInput.value)) setVendorEnabled(true, true);
    else runSearch(true);
  });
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
    if (sortMode === 12 || sortMode === 13) autoLiveCols = true;
    else if (!wantsLiveColumns()) autoLiveCols = false;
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
      if (btn?.dataset.preset) setColPreset(btn.dataset.preset);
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

  const onClick = (node, fn) => node?.addEventListener('click', fn);
  const resetAllFilters = () => {
    reqFlags = forbidFlags = 0; scopeFilter = -1; liveOnlyFilter = false; areaFilter = -1;
    areaSelect.value = '-1'; qInput.value = ''; setCustomModuleFilter(null);
    syncFilterUi(); syncLiveConnections(); runSearch(true);
  };
  onClick(indexActiveClearBtn, () => {
    reqFlags = forbidFlags = 0; scopeFilter = -1; liveOnlyFilter = false;
    syncFilterUi(); syncLiveConnections(); runSearch(true);
  });

  if (moreFiltersBtn && moreFiltersPop) {
    onClick(moreFiltersBtn, (e) => {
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
  onClick(moreFlagChipsEl, (e) => {
    const b = e.target.closest('.mfp-chip');
    if (!b) return;
    if (b.dataset.flag) {
      const bit = parseInt(b.dataset.flag, 10);
      reqFlags ^= bit;
      if (bit === FLAG_VENDOR && (reqFlags & FLAG_VENDOR)) { forbidFlags &= ~FLAG_VENDOR; if (!vendorOn) setVendorEnabled(true, true); }
    } else if (b.dataset.forbid) {
      const bit = parseInt(b.dataset.forbid, 10);
      forbidFlags ^= bit;
      if (bit === FLAG_VENDOR && (forbidFlags & FLAG_VENDOR)) reqFlags &= ~FLAG_VENDOR;
    } else if (b.dataset.liveOnly) {
      liveOnlyFilter = !liveOnlyFilter;
      autoLiveCols = liveOnlyFilter || wantsLiveColumns();
    }
    syncFilterUi(); syncLiveConnections(); runSearch(true);
  });
  scopeSelect?.addEventListener('change', () => { scopeFilter = parseInt(scopeSelect.value, 10); syncFilterUi(); runSearch(true); });
  onClick(filtersResetBtn, resetAllFilters);
  onClick(indexCellClearBtn, () => { setCustomModuleFilter(null); runSearch(true); });
  onClick(mdCloseBtn, () => closeModuleDossier());
  onClick(mdGhLink, (e) => {
    if (openDossierId >= 0 && rows[openDossierId]) { e.preventDefault(); openLeanViewer(rows[openDossierId].path); }
    else if (openExternalDossierInfo) { e.preventDefault(); openLeanViewer(openExternalDossierInfo.modPath, openExternalDossierInfo); }
  });
  onClick(mdGraphBtn, () => { if (openDossierId >= 0 && rows[openDossierId]) flyToGraphModule(rows[openDossierId].path); });

  const provPop = el('prov-pop'), provToggleBtn = el('prov-toggle');
  const setPop = (p, b, o, rf = false) => {
    if (!p) return;
    const was = !p.hidden;
    p.hidden = !o;
    b?.setAttribute('aria-expanded', o ? 'true' : 'false');
    if (was && !o && rf) b?.focus?.();
  };
  const setProvOpen = (o, rf = false) => setPop(provPop, provToggleBtn, o, rf);
  const setShortcutsOpen = (o, rf = false) => setPop(shortcutsPop, shortcutsBtn, o, rf);
  const setStackOpen = (o, rf = false) => setPop(stackPop, stackToggleBtn, o, rf);
  const setAgentsOpen = (o, rf = false) => { setPop(agentsPop, agentsToggleBtn, o, rf); if (o) ensureTelemetryUiLoaded().then((ui) => ui?.hydrateAgentsPop()); };
  const closePops = (keep) => {
    if (keep !== 'prov') setProvOpen(false);
    if (keep !== 'short') setShortcutsOpen(false);
    if (keep !== 'stack') setStackOpen(false);
    if (keep !== 'ag') setAgentsOpen(false);
  };
  setAgentsOpenRef = setAgentsOpen;
  if (provToggleBtn && provPop) {
    onClick(provToggleBtn, (e) => { e.stopPropagation(); closePops('prov'); setProvOpen(provPop.hidden); });
    onClick(el('prov-close'), () => setProvOpen(false, true));
    onClick(el('prov-open-stack'), () => { setProvOpen(false); setStackOpen(true); });
    onClick(el('prov-open-mcp'), () => { setProvOpen(false); setAgentsOpen(true); });
    document.addEventListener('click', (e) => { if (!provPop.hidden && !e.target.closest('#prov-pop,#prov-toggle')) setProvOpen(false); });
  }
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const dBtn = e.target?.closest?.('button[data-docs-panel]');
    if (dBtn) { import(assetUrl('/docs_catalog.js')).then((m) => m.toggleDocsPopover(dBtn.dataset.docsPanel, dBtn, openLeanViewer)); return; }
    const dEl = e.target?.closest?.('[data-doc-repo]');
    if (dEl) { e.preventDefault(); setStackOpen(false); openLeanViewer(dEl.dataset.docPath, { kind: 'md', repo: dEl.dataset.docRepo, relPath: dEl.dataset.docPath, sha: 'main' }); return; }
    const a = e.target?.closest?.('a[href]');
    const h = a && a.id !== 'lv-gh-link' ? a.getAttribute('href') || '' : '';
    if (h === '#glossary' || h.startsWith('#glossary/')) { e.preventDefault(); openLeanViewer('glossary', { kind: 'glossary', term: decodeURIComponent(h.slice(10)) }); return; }
    if (/^(?:https:\/\/github\.com\/(?:mischa-thisness|leanprover-community|leanprover|TauCetiProject|ammkrn)\/[^/]+\/(?:blob|raw)\/|\/)[^#?]*\.md(?:$|[?#])/i.test(h)) {
      e.preventDefault(); openLeanViewer(h, { kind: 'md', url: h });
    }
  });
  onClick(el('mobile-filters-toggle'), (e) => {
    const o = controlsEl.classList.toggle('is-mobile-filters-open');
    e.currentTarget.setAttribute('aria-expanded', o ? 'true' : 'false');
  });
  if (shortcutsBtn && shortcutsPop) {
    onClick(shortcutsBtn, (e) => { e.stopPropagation(); closePops('short'); setShortcutsOpen(shortcutsPop.hidden); });
    onClick(shortcutsCloseBtn, () => setShortcutsOpen(false, true));
    document.addEventListener('click', (e) => { if (!shortcutsPop.hidden && !e.target.closest('#shortcuts-pop,#shortcuts-btn')) setShortcutsOpen(false); });
  }
  if (stackToggleBtn && stackPop) {
    onClick(stackToggleBtn, (e) => { e.stopPropagation(); closePops('stack'); setStackOpen(stackPop.hidden); });
    onClick(stackCloseBtn, () => setStackOpen(false, true));
    onClick(stackPop, (e) => {
      const btn = e.target.closest('[data-stack-jump]');
      if (!btn) return;
      const t = btn.getAttribute('data-stack-jump');
      setStackOpen(false);
      if (t === 'verify') ensureKernelDrawer(true);
      else if (t === 'agents-pop') setAgentsOpen(true);
      else if (t === 'soc-die') openSiliconView(null, 'die');
      else if (t === 'journal-threads') openJournalFocus({ sectionId: 'journal-threads' });
      else if (t) switchView(t);
    });
    document.addEventListener('click', (e) => { if (!stackPop.hidden && !e.target.closest('#stack-pop,#stack-toggle')) setStackOpen(false); });
  }
  if (agentsPop) {
    onClick(agentsToggleBtn, (e) => { e.stopPropagation(); closePops('ag'); setAgentsOpen(agentsPop.hidden); });
    onClick(agentsCloseBtn, () => setAgentsOpen(false, true));
    onClick(agPopOpenTelBtn, () => {
      setAgentsOpen(false);
      ensureTelemetryUiLoaded().then((ui) => { ui?.setCohort('agents', true); switchView('telemetry'); });
    });
    const wireCopyBtn = (btn, text) => btn?.addEventListener('click', async () => {
      const orig = btn.textContent;
      try { await navigator.clipboard.writeText(text); btn.textContent = 'COPIED ✓'; setTimeout(() => (btn.textContent = orig), 1100); } catch (_) {}
    });
    wireCopyBtn(agCopyMcpUrlBtn, 'https://mcp.physproof.thisness.us/');
    wireCopyBtn(agCopyMcpJsonBtn, JSON.stringify({ mcpServers: { physproof: { url: 'https://mcp.physproof.thisness.us/' } } }, null, 2));
    wireCopyBtn(agCopyMdCurlBtn, 'curl -H "Accept: text/markdown" https://physproof.thisness.us/');
    agTestMcpBtn && agMcpTestOutEl && agTestMcpBtn.addEventListener('click', async () => {
      const orig = agTestMcpBtn.textContent, t0 = performance.now();
      agTestMcpBtn.disabled = true; agTestMcpBtn.textContent = 'RUNNING…';
      agMcpTestOutEl.hidden = false; agMcpTestOutEl.className = 'ag-mcp-test-out';
      agMcpTestOutEl.textContent = 'POST /mcp · JSON-RPC 2.0 tools/call physproof_overview…';
      try {
        const res = await fetch('/mcp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'MCP-Protocol-Version': '2025-11-25' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'physproof_overview', arguments: {} } }),
        });
        const ms = (performance.now() - t0).toFixed(1), actionHdr = res.headers.get('X-MCP-Action') || 'tool:physproof_overview', doc = await res.json(), sc = doc?.result?.structuredContent;
        if (!res.ok || doc?.error || doc?.result?.isError) throw new Error(doc?.error?.message || `HTTP ${res.status}`);
        const ls = sc?.lean_corpus?.stats || {}, soc = sc?.silicon_rtl || {}, os = sc?.riscv_os || {}, tel = sc?.telemetry || {};
        const pureStr = typeof ls.pure_pct === 'number' ? `${ls.pure_pct.toFixed(1)}%` : '?';
        agMcpTestOutEl.className = 'ag-mcp-test-out is-ok';
        agMcpTestOutEl.textContent = [
          `✓ HTTP ${res.status} · ${ms} ms · X-MCP-Action: ${actionHdr} · read-only`,
          `  Lean 4: ${fmtNum(ls.project_modules ?? ls.total_modules ?? 0)} modules · ${pureStr} pure · ${fmtNum(ls.total_sorrys ?? 0)} sorrys · ${sc?.kernel_proofs?.count ?? '?'} nanoda_lib proofs`,
          `  Silicon: ${soc.kernel_theorems ?? '?'} thms · ${soc.mutants_killed ?? '?'}/${soc.mutants_total ?? '?'} mutants · OS: Stage ${os.stage || '?'} (${os.sorrys ?? 0} sorry)`,
          `  Telemetry: ${fmtNum(tel.agent_totals?.total_sessions ?? 0)} AI agents · ${fmtNum(tel.human_totals?.total_sessions ?? 0)} humans · ${fmtNum(tel.totals?.total_sessions ?? 0)} total sessions`,
          `  Endpoints: /llms-full.txt · /.well-known/mcp/server.json · /?log=live&room=main&format=sse`,
        ].join('\n');
        ensureTelemetryUiLoaded().then((ui) => ui?.hydrateAgentsPop(true));
      } catch (err) {
        agMcpTestOutEl.className = 'ag-mcp-test-out is-err';
        agMcpTestOutEl.textContent = `✗ MCP test failed (${(performance.now() - t0).toFixed(1)} ms): ${String(err)}`;
      } finally { agTestMcpBtn.disabled = false; agTestMcpBtn.textContent = orig; }
    });
    document.addEventListener('click', (e) => {
      if (!agentsPop.hidden && !e.target.closest('#agents-pop,#agents-toggle,#ftr-agents-btn')) setAgentsOpen(false);
    });
  }
  document.addEventListener('visibilitychange', () => { if (isPageVisible() && indexLiveDirty) requestAnimationFrame(flushIndexLiveRefresh); });
  rvLiveToggleBtn?.addEventListener('click', () => { if (!kernelDrawerEl.hidden) ensureKernelDrawer(false); toggleLive(); });
  rvViewRtlBtn?.addEventListener('click', () => openSiliconView('physproof_rv64_fsm', 'block'));
  tblHdrEl.addEventListener('click', (e) => {
    const th = e.target.closest('.th-sort');
    if (!th?.dataset.sort) return;
    const ns = parseInt(th.dataset.sort, 10);
    if (ns === sortMode) sortDir = sortDir === 0 ? 1 : 0; else { sortMode = ns; sortDir = 0; }
    sortSelect.value = String(sortMode);
    if (sortMode === 12 || sortMode === 13) autoLiveCols = true; else if (!wantsLiveColumns()) autoLiveCols = false;
    syncLiveConnections(); runSearch(true);
  });
  const copyText = async (txt) => {
    try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(txt); return true; } } catch (_) {}
    try {
      const ta = Object.assign(document.createElement('textarea'), { value: txt, readOnly: true });
      ta.className = 'sr-only';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      return Boolean(ok);
    } catch (_) { return false; }
  };
  el('copy-build').addEventListener('click', async () => {
    const cmd = meta?.build_cmd || 'lake exe cache get && lake build', code = el('build-cmd');
    const ok = await copyText(cmd);
    if (code) { code.textContent = ok ? 'COPIED ✓' : 'COPY ERR'; setTimeout(() => (code.textContent = cmd), 1100); }
  });
  let apTxt = '';
  const loadAp = () => (apTxt ? Promise.resolve(apTxt) : fetch('/agent-prompt.txt').then((r) => (r.ok ? r.text() : '')).then((t) => (apTxt = t)).catch(() => ''));
  const apBtn = el('copy-agent-prompt');
  if (apBtn) {
    apBtn.addEventListener('pointerenter', loadAp, { once: true });
    apBtn.addEventListener('focus', loadAp, { once: true });
    apBtn.addEventListener('click', async () => {
      const l = el('agent-prompt-lbl'), t = apTxt || await loadAp();
      const ok = t ? await copyText(t) : false;
      if (l) { l.textContent = ok ? 'COPIED ✓' : 'COPY ERR'; setTimeout(() => (l.textContent = 'Agent Prompt'), 1300); }
    });
  }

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
  onClick(hudToggleBtn, () => setHudCollapsed(true));
  onClick(hudExpandBtn, () => setHudCollapsed(false));

  onClick(el('vendor-toggle'), () => setVendorEnabled(!vendorOn));
  onClick(el('hud-cell-mods'), resetAllFilters);
  const toggleHudFlag = (bit) => () => { reqFlags = reqFlags === bit ? 0 : bit; forbidFlags = 0; liveOnlyFilter = false; syncFilterUi(); syncLiveConnections(); runSearch(true); };
  onClick(el('hud-cell-pure'), toggleHudFlag(FLAG_TRANS_PURE));
  onClick(el('hud-cell-sorry'), () => applyAuditPreset('top-sorry'));
  onClick(el('hud-cell-axioms'), toggleHudFlag(FLAG_AXIOM));
  onClick(el('hud-cell-decls'), () => { sortMode = sortMode === 8 ? 1 : 8; sortDir = 0; if (sortSelect) sortSelect.value = String(sortMode); syncFilterUi(); runSearch(true); });
  onClick(el('hud-cell-pillars'), () => applyAuditPreset('pillars'));
  onClick(el('hud-cell-engine'), () => el('tel-wasm-diag')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));

  for (const [b, v, cl] of [[tabIndexBtn, 'index', false], [tabGraphBtn, 'graph', true], [tabTelBtn, 'telemetry', true], [tabRiscvBtn, 'riscv', true], [tabSocBtn, 'soc', true], [tabJournalBtn, 'journal', true], [tabControlBtn, 'control', true], [tabLabBtn, 'lab', true], [tabEngineBtn, 'engine', true]]) onClick(b, () => openTabView(v, cl));
  onClick(liveToggleBtn, () => { if (!kernelDrawerEl.hidden) ensureKernelDrawer(false); toggleLive(); });
  onClick(liveCloseBtn, () => toggleLive(false));
  onClick(headShaBtn, () => openJournalFocus({ latestMilestone: true }));
  onClick(verifyToggleBtn, () => ensureKernelDrawer());
  onClick(kernelCloseBtn, () => ensureKernelDrawer(false));
  onClick(graphRelaxBtn, () => {
    const next = graphRelaxBtn.getAttribute('aria-pressed') !== 'true';
    graphRelaxBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
    graphController?.setRelax(next);
  });
  onClick(graphResetBtn, () => graphController?.resetView());

  window.addEventListener('hashchange', () => routeHash(true));

  window.addEventListener('keydown', (e) => {
    const activeEl = document.activeElement;
    const activeTag = activeEl?.tagName;
    const inInput = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT' || Boolean(activeEl?.isContentEditable);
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
    if (e.ctrlKey || e.metaKey || e.altKey) return;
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
      else if (frameManager?.isMenuOpen()) frameManager.closeMenu(true);
      else if (provPop && !provPop.hidden) setProvOpen(false, true);
      else if (agentsPop && !agentsPop.hidden) setAgentsOpen(false, true);
      else if (stackPop && !stackPop.hidden) setStackOpen(false, true);
      else if (shortcutsPop && !shortcutsPop.hidden) setShortcutsOpen(false, true);
      else if (moreFiltersPop && !moreFiltersPop.hidden) { moreFiltersPop.hidden = true; moreFiltersBtn?.setAttribute('aria-expanded', 'false'); moreFiltersBtn?.focus?.(); }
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
      if (e.key === '?') { e.preventDefault(); closePops('short'); setShortcutsOpen(shortcutsPop ? shortcutsPop.hidden : false); return; }
      if (e.key === '0') { e.preventDefault(); closePops('stack'); setStackOpen(stackPop ? stackPop.hidden : false); return; }
      if (k === 'a') { e.preventDefault(); closePops('ag'); setAgentsOpen(agentsPop ? agentsPop.hidden : false); return; }
      if (e.key === '1') { e.preventDefault(); switchView('index'); return; }
      if (e.key === '8' || k === 'l') { e.preventDefault(); toggleLive(); return; }
      const vMap = { '2': 'graph', g: 'graph', '3': 'journal', j: 'journal', '4': 'riscv', o: 'riscv', r: 'riscv', '5': 'soc', s: 'soc', '6': 'control', c: 'control', '7': 'lab', e: 'lab', '9': 'telemetry', t: 'telemetry', n: 'engine' };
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
      const m = rowAt(id);
      if (m) {
        if (!m.isVirtual && openDossierId === id && modDossierEl && !modDossierEl.hidden) openLeanViewer(m.path);
        else openModuleDossier(id);
      }
    }
  });
}

async function boot() {
  const tBoot = performance.now();
  readRowHeight();
  wireEvents();

  let baked = null;
  const bootEl = document.getElementById('ppl-boot');
  if (bootEl?.textContent) {
    try { baked = JSON.parse(bootEl.textContent); } catch (_) {}
  }

  const mem = new WebAssembly.Memory({ initial: 32, maximum: 32 });
  const binPromise = fetch('/physproof.bin', { mode: 'cors', credentials: 'same-origin' })
    .then((r) => (r.ok ? r : fetch('/data/physproof.bin')))
    .then((r) => { if (!r.ok) throw new Error(`bin HTTP ${r.status}`); return r.arrayBuffer(); });
  const wasmPromise = baked?.wasmB64
    ? Promise.resolve(base64ToBytes(baked.wasmB64))
    : fetch('/physproof.wasm').then((r) => { if (!r.ok) throw new Error(`wasm HTTP ${r.status}`); return r.arrayBuffer(); });
  const metaPromise = baked?.meta
    ? Promise.resolve(baked.meta)
    : fetch('/data/meta.json').then((r) => { if (!r.ok) throw new Error(`meta HTTP ${r.status}`); return r.json(); });

  const [wasmBytes, binBuf, metaJson] = await Promise.all([wasmPromise, binPromise, metaPromise]);
  meta = metaJson;
  if (baked?.liveModules) mergeLiveActiveModules(baked.liveModules);
  if (baked?.live?.active && baked.live.active_module) {
    mergeLiveActiveModules([{ module: baked.live.active_module, ts: baked.live.updated_at || Date.now(), status: 'working' }]);
  }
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

  const binCap = wasmInstance.exports.bin_cap ? wasmInstance.exports.bin_cap() : 0xe0000;
  let modCount = 0, pathMapComplete = false, rawRows = [], decodePplRow = null;
  const mountCorpusBin = (buf, eager) => {
    if (buf.byteLength > binCap) throw new Error(`PPL3 ${buf.byteLength}B > ${binCap}B`);
    const u8 = new Uint8Array(mem.buffer);
    u8.set(new Uint8Array(buf), BIN_PTR);
    modCount = wasmInstance.exports.init();
    const outCap = Math.max(modCount, wasmInstance.exports.out_cap ? wasmInstance.exports.out_cap() : 8192);
    queryView = new Uint8Array(mem.buffer, QUERY_PTR, 768);
    outU32 = new Uint32Array(mem.buffer, OUT_PTR, outCap);
    if (activeIds.length < outCap) activeIds = new Uint32Array(outCap);
    const dv = new DataView(mem.buffer), isV3 = dv.getUint32(BIN_PTR + 4, true) >= 3, stride = isV3 ? 32 : 24;
    const recBase = BIN_PTR + dv.getUint32(BIN_PTR + 44, true), strBase = BIN_PTR + dv.getUint32(BIN_PTR + 48, true);
    const areaNameById = new Map((meta?.areas || []).map((a) => [a.id, a.name]));
    rawRows = new Array(modCount);
    decodePplRow = (i) => {
      const r = recBase + i * stride;
      const off = dv.getUint32(r, true), plen = dv.getUint16(r + 4, true), dlen = dv.getUint16(r + 6, true);
      const loc = dv.getUint32(r + 8, true), decls = dv.getUint16(r + 12, true), areaId = dv.getUint16(r + 14, true);
      let theorems = 0, flags = 0, blast = 0, sorrys = 0, axioms = 0, impOut = 0, impIn = 0, age = 0, depth = 0, commits = 1, debtHop = 15, scopeIdx = -1;
      if (isV3) {
        theorems = dv.getUint16(r + 16, true); flags = dv.getUint16(r + 18, true); blast = dv.getUint16(r + 20, true);
        sorrys = dv.getUint8(r + 24); axioms = dv.getUint8(r + 25); impOut = dv.getUint8(r + 26); impIn = dv.getUint8(r + 27);
        age = dv.getUint8(r + 28); depth = dv.getUint8(r + 29); commits = dv.getUint8(r + 30);
        const mp = dv.getUint8(r + 31), sNib = (mp >>> 4) & 0x0f;
        debtHop = mp & 0x0f; scopeIdx = sNib > 0 ? sNib - 1 : -1;
      } else {
        sorrys = dv.getUint8(r + 16); axioms = dv.getUint8(r + 17); impOut = dv.getUint8(r + 18); impIn = dv.getUint8(r + 19);
        flags = dv.getUint8(r + 20); age = dv.getUint8(r + 21);
      }
      const path = decoder.decode(u8.subarray(strBase + off, strBase + off + plen));
      const rawDesc = dlen ? decoder.decode(u8.subarray(strBase + off + plen + 1, strBase + off + plen + 1 + dlen)) : '';
      const areaName = areaNameById.get(areaId) || '(Root)', vendored = (flags & FLAG_VENDOR) !== 0;
      const desc = rawDesc || `${vendored ? 'Vendored ' : ''}${areaName} Lean 4 module (${theorems} thm, ${decls} decls, ${loc} LOC)`;
      const status = sorrys > 0 ? `SORRY:${sorrys}` : axioms > 0 ? `AXIOM:${axioms}` : vendored ? 'VENDOR' : 'PURE';
      const statClass = sorrys > 0 ? 'c-sorry' : axioms > 0 ? 'c-ax' : vendored ? '' : 'c-pure';
      const isWarnTrust = (flags & (FLAG_UNSAFE | FLAG_ND)) !== 0;
      const statIco = sorrys > 0 ? '#ig-sorry' : axioms > 0 ? '#ig-ax' : vendored ? '#ig-vend' : isWarnTrust ? '#ig-warn' : '#ig-pure';
      const statTrail = !sorrys && !axioms && !vendored && !isWarnTrust && (flags & FLAG_GUARDED) ? '#ig-guard' : '';
      const statLbl = sorrys > 0 ? `SORRY ${sorrys}` : axioms > 0 ? `AXIOM ${axioms}` : vendored ? 'VENDOR' : (flags & FLAG_UNSAFE) ? 'PURE !U' : (flags & FLAG_ND) ? 'PURE !ND' : 'PURE';
      const statTone = sorrys > 0 ? 'st-pill st-sorry' : (axioms > 0 || isWarnTrust) ? 'st-pill st-ax' : vendored ? 'st-vend' : 'st-pure';
      const trustSuffix = (flags & FLAG_UNSAFE) ? ' !U' : (flags & FLAG_ND) ? ' !ND' : (flags & FLAG_GUARDED) ? ' ·G' : '';
      const statusRich = `${status}${trustSuffix}`;
      const trustStr = (flags & FLAG_UNSAFE) ? '!UNSAFE' : (flags & FLAG_ND) ? '!ND' : (flags & FLAG_GUARDED) ? 'GUARD' : vendored ? 'VEND' : 'STD';
      const trustClass = isWarnTrust ? 'c-ax' : (flags & FLAG_GUARDED) ? 'c-pure' : '';
      const [blastStr, blastClass] = sorrys > 0 ? [`↓${blast}`, 'c-sorry'] : axioms > 0 ? [`↓${blast}`, 'c-ax'] : (flags & FLAG_TRANS_TAINT) ? [`~${debtHop}h`, 'c-sorry'] : !vendored ? ['100%', 'c-blast-ok'] : ['—', ''];
      const thmPct = decls > 0 ? Math.round((100 * theorems) / decls) : 0, scopeGrade = scopeIdx >= 0 ? SCOPE_GRADES[scopeIdx] || '' : '';
      const scopeStr = scopeGrade ? (SCOPE_SHORT[scopeGrade] || scopeGrade.toUpperCase()) : '—', scopeClass = scopeGradeClass(scopeGrade);
      const auditFlags = [(flags & FLAG_PILLAR) && 'PP', (flags & FLAG_SCOPED) && 'SCP', (flags & FLAG_PERM_GAP) && 'GAP'].filter(Boolean);
      const ageStr = fmtAge(age);
      const mobileStatStr = sorrys > 0 || axioms > 0 ? `${status} · ↓${blast}` : (flags & FLAG_TRANS_TAINT) ? `${status} · ~${debtHop}h` : !vendored ? `${status}${trustSuffix} · ⊤` : 'VENDOR';
      const row = {
        path, desc, vendored, areaId, area: areaName, age, loc, decls, theorems, sorrys, axioms, flags, blast, depth, commits, debtHop, scopeIdx, scopeGrade,
        locStr: String(loc), declsStr: String(decls), thmDeclStr: `${theorems}/${decls}`, thmPctStr: decls > 0 ? `${thmPct}%` : '—',
        depthStr: `L${depth}`, impStr: `${impIn}/${impOut}`, blastStr, blastClass, status, statusRich, statClass, statIco, statTrail, statLbl, statTone,
        trustStr, trustClass, scopeStr, scopeClass, churnStr: `${commits}r`,
        auditFlagsStr: auditFlags.length ? auditFlags.join(' ') : '—',
        auditFlagsClass: (flags & FLAG_PILLAR) ? 'c-pillar' : (flags & FLAG_PERM_GAP) ? 'c-sorry' : '',
        ageStr, ageRevStr: `${ageStr}·${commits}`,
        ageCls: age <= 0 ? 'age-0' : age <= 3 ? 'age-1' : age <= 14 ? 'age-2' : 'age-3',
        revCls: commits >= 20 ? 'rev-3' : commits >= 8 ? 'rev-2' : commits >= 3 ? 'rev-1' : 'rev-0',
        revSub: `×${commits}`, mobileStatStr, mobileMetaStr: `L${depth} · ${theorems}t · ${fmtCompactNum(loc)}`, url: '',
      };
    row.url = githubUrlFor(row);
    rawRows[i] = row;
    pathToRowId.set(path, i);
    return row;
  };

    pathToRowId = new Map();
    pathMapComplete = false;
    const ensureFullPathMap = () => {
      if (pathMapComplete) return;
      pathMapComplete = true;
      for (let i = 0; i < modCount; i++) {
        if (rawRows[i]) continue;
        const r = recBase + i * stride, off = dv.getUint32(r, true), plen = dv.getUint16(r + 4, true);
        pathToRowId.set(decoder.decode(u8.subarray(strBase + off, strBase + off + plen)), i);
      }
    };
    const origGet = pathToRowId.get.bind(pathToRowId);
    pathToRowId.get = (k) => { const v = origGet(k); if (v !== undefined || pathMapComplete) return v; ensureFullPathMap(); return origGet(k); };
    if (eager) {
      for (let i = 0; i < modCount; i++) if (!rawRows[i]) decodePplRow(i);
      pathMapComplete = true;
      rows = rawRows;
    } else {
      rows = new Proxy(rawRows, {
        has: (t, p) => (typeof p === 'string' && p && Number.isInteger(+p) && +p >= 0 && +p < modCount) || Reflect.has(t, p),
        get: (t, p, r) => (typeof p === 'string' && p && Number.isInteger(+p) && +p >= 0 && +p < modCount ? (t[+p] || decodePplRow(+p)) : Reflect.get(t, p, r)),
      });
    }
  };
  mountCorpusBin(binBuf, false);

  let tooltipsPromise = null;
  let initialHoverTarget = null;
  const ensureTooltipsLoaded = () => {
    if (!tooltipsPromise) {
      tooltipsPromise = import(assetUrl('/tooltips.js'))
        .then((mod) => {
          if (typeof mod.initTooltips === 'function') {
            mod.initTooltips(initialHoverTarget, {
              getRows: () => rows,
              ensureTagsManifestLoaded,
              ensureProofsManifestLoaded,
              ensureSocManifestLoaded,
              getProofMap: () => proofMap,
            });
          }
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
    for (let i = 0; i < modCount; i++) {
      if (!rawRows[i]) decodePplRow(i);
    }
    pathMapComplete = true;
    rows = rawRows;
    renderHudMicroViz(rawRows);
  });

  populateHeader(baked?.edge);
  if (sortSelect) sortSelect.value = String(sortMode);
  syncFilterUi();
  initPool();
  syncResponsiveIndexPreset(false);
  const firstSearchUs = +Math.max(1, runSearch(true)).toFixed(1);
  const bootMs = +(performance.now() - tBoot).toFixed(1);
  coldBootMsLast = bootMs;
  const wasmLen = wasmBytes.byteLength || baked?.wasmBytes || 0;
  el('stat-perf').title = `Single-URL boot: ${bootMs} ms | Inlined Wasm: ${wasmLen} B`;
  renderEngineHudViz();

  if (location.hash) routeHash();
  const bootSrc = new URLSearchParams(location.search).get('src');
  if (bootSrc) {
    const sp = new URLSearchParams(location.search);
    openLeanViewer(bootSrc, { repo: sp.get('repo') || undefined, sha: sp.get('sha') || undefined, line: Number(sp.get('line')) || 0, kind: sp.get('kind') || undefined });
  }

  import(assetUrl('/telemetry.js'))
    .then(({ startTelemetry }) =>
      startTelemetry(
        { coldBootMs: bootMs, wasmBytes: wasmLen, wasmSearchUs: firstSearchUs },
        (rm) => {
          if (!rm) return;
          if (mergeLiveActiveModules(rm.main?.active_modules)) scheduleIndexLiveRefresh(sortMode === 13 || liveOnlyFilter, false);
          if (!livePaneEl.hidden) return;
          if (rm.main?.build) latestBuild = rm.main.build;
          if (rm['lean-os']?.build) latestLeanOsBuild = rm['lean-os'].build;
          applyBakedLiveHeader(rm.main?.status, rm['lean-os']?.status, rm.soc?.status);
        },
        (fresh, freshBin) => {
          meta = fresh;
          populateHeader();
          if (freshBin) { tagsManifestPromise = null; mountCorpusBin(freshBin, true); renderHudMicroViz(rows); runSearch(true); }
        },
        () => meta
      )
    )
    .catch(() => {});

  if ('modelContext' in navigator || 'modelContext' in document) {
    runIdle(() => {
      import(assetUrl('/webmcp.js'))
        .then((mod) => {
          if (typeof mod.registerWebMcpTools === 'function') mod.registerWebMcpTools();
        })
        .catch(() => {});
    });
  }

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
        if (pathMapComplete) renderHudMicroViz(rows);
      }
      if (socRes.status === 'fulfilled' && socRes.value) {
        dirty = true;
      }
      if (dirty && currentMode === 'index') {
        renderPool(true);
        if (openDossierId >= 0) openModuleDossier(openDossierId);
      }
    });
    if (liveOnlyFilter || colPreset === 'live' || baked?.live?.active || baked?.liveLeanOs?.active || baked?.liveSoc?.active || baked?.build?.status === 'running') {
      ensureLiveUiLoaded().then((ui) => ui?.syncLiveConnections());
    }
  });
}

boot().catch((err) => {
  matchCountEl.textContent = 'LOAD ERR';
  console.error('physproof-live boot failed:', err);
});
