// PhysProof Live — Lazy Triple Parallel Live Feeds & Colab Build Rig Renderer
// Loaded strictly on demand via import(assetUrl('/live_ui.js')) when #live, #telemetry, #graph, #os, #soc,
// or Index LIVE preset/sort needs live WebSockets, log.wasm search/folding, or Colab build telemetry.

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
  { tag: 'STATUS', cls: 'ev-status', icon: 'status', tone: 'tp-status', label: 'Session lifecycle & status' },
  { tag: 'THINK', cls: 'ev-thinking', icon: 'think', tone: 'tp-think', label: 'Agent proof planning' },
  { tag: 'TOOL', cls: 'ev-tool', icon: 'tool', tone: 'tp-tool', label: 'Tool & pipeline invocation' },
  { tag: 'LEAN', cls: 'ev-lean', icon: 'lean', tone: 'tp-lean', label: 'Lean 4 compiler / Lake stream' },
  { tag: 'BUILT', cls: 'ev-built', icon: 'built', tone: 'tp-built', label: 'Compiled module / verification milestone' },
  { tag: 'ERROR', cls: 'ev-error', icon: 'fail', tone: 'tp-error', label: 'Lean typecheck or build failure' },
  { tag: 'SORRY', cls: 'ev-sorry', icon: 'sorry', tone: 'tp-sorry', label: 'Open proof hole (sorry)' },
  { tag: 'AXIOM', cls: 'ev-axiom', icon: 'axiom', tone: 'tp-axiom', label: '#print axioms kernel audit' },
  { tag: 'WARN', cls: 'ev-warn', icon: 'warn', tone: 'tp-warn', label: 'Compiler linter warning' },
  { tag: 'NOTE', cls: 'ev-note', icon: 'note', tone: 'tp-note', label: 'Compiler informational note' },
  { tag: 'HINT', cls: 'ev-hint', icon: 'hint', tone: 'tp-hint', label: 'Automated tactic hint' },
  { tag: 'STEP', cls: 'ev-step', icon: 'step', tone: 'tp-step', label: 'Intermediate Lake build step' },
];

const LIVE_KIND_NUM = { status: 0, thinking: 1, tool: 2, lean: 3 };

const SVG_NS = 'http://www.w3.org/2000/svg';
const LIVE_ASSET_SEARCH = (() => {
  try {
    return new URL(import.meta.url).search || '';
  } catch {
    return '';
  }
})();
const LIVE_ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const liveAssetUrl = (p) => (LIVE_ASSET_V ? `${p}?v=${encodeURIComponent(LIVE_ASSET_V)}` : p);

const [
  { matchGlossaryTermsInText, lookupGlossaryTerm },
  { lookupDocByToken },
  { createTelIcon, classifyMachineSpec, createGeoFlagPair, resolveZoneGeoMeta },
] = await Promise.all([
  import(`./glossary_match.js${LIVE_ASSET_SEARCH}`),
  import(`./docs_data.js${LIVE_ASSET_SEARCH}`),
  import(`./tel_icons.js${LIVE_ASSET_SEARCH}`),
]);
let _liveGlossDataP = null;
let _liveGlossDataMod = null;
function hydrateGlossaryTipOnHover(btn, id) {
  if (_liveGlossDataMod) {
    const full = _liveGlossDataMod.getGlossaryEntry(id);
    if (full) {
      btn.dataset.tipTitle = _liveGlossDataMod.formatGlossaryProse(full.term);
      btn.dataset.tip = `${_liveGlossDataMod.formatGlossaryProse(full.tech)}\x1e${_liveGlossDataMod.formatGlossaryProse(full.intuition)}`;
    }
    return;
  }
  btn.addEventListener('pointerenter', () => {
    _liveGlossDataP ||= import(`./glossary_data.js${LIVE_ASSET_SEARCH}`).then((m) => (_liveGlossDataMod = m));
    _liveGlossDataP.then((m) => {
      const full = m?.getGlossaryEntry?.(id);
      if (full) {
        btn.dataset.tipTitle = m.formatGlossaryProse(full.term);
        btn.dataset.tip = `${m.formatGlossaryProse(full.tech)}\x1e${m.formatGlossaryProse(full.intuition)}`;
      }
    }).catch(() => {});
  }, { once: true });
}

function ensureLiveIntelCss() {
  if (typeof document === 'undefined' || document.getElementById('live-intel-css-link')) return;
  const link = document.createElement('link');
  link.id = 'live-intel-css-link';
  link.rel = 'stylesheet';
  link.href = liveAssetUrl('/live_intel.css');
  document.head.appendChild(link);
}

// Geometric 14x14 monochrome stroke glyphs for TOOL live-feed chips (strict-CSP DOM-built SVG)
const TOOL_GLYPH_SHAPES = {
  read: [
    ['path', { d: 'M3 1.75h5.5L11 4.25v8H3z' }],
    ['path', { d: 'M5 6.5h4M5 9h3' }],
  ],
  edit: [
    ['path', { d: 'M2.5 11.5h2.2l6.6-6.6-2.2-2.2-6.6 6.6z' }],
    ['path', { d: 'M8.5 11.5h3.25' }],
  ],
  write: [
    ['path', { d: 'M3 1.75h8v10.5H3z' }],
    ['path', { d: 'M7 5v4M5 7h4' }],
  ],
  exec: [
    ['path', { d: 'M2.25 4l3.25 3-3.25 3' }],
    ['path', { d: 'M7 10.25h4.75' }],
  ],
  find: [
    ['circle', { cx: '6.1', cy: '6.1', r: '3.6' }],
    ['path', { d: 'M8.9 8.9l3 3' }],
  ],
  web: [
    ['circle', { cx: '7', cy: '7', r: '4.8' }],
    ['path', { d: 'M2.4 7h9.2M7 2.2c1.5 1.4 1.5 8.2 0 9.6M7 2.2c-1.5 1.4-1.5 8.2 0 9.6' }],
  ],
  agent: [
    ['circle', { cx: '7', cy: '2.8', r: '1.4' }],
    ['circle', { cx: '3.3', cy: '11.2', r: '1.4' }],
    ['circle', { cx: '10.7', cy: '11.2', r: '1.4' }],
    ['path', { d: 'M7 4.2v2.4M7 6.6L3.3 9.8M7 6.6l3.7 3.2' }],
  ],
  flow: [
    ['path', { d: 'M7 1.8l4.8 5.2L7 12.2 2.2 7z' }],
    ['circle', { cx: '7', cy: '7', r: '1.3' }],
  ],
  task: [
    ['circle', { cx: '7', cy: '7', r: '4.8' }],
    ['path', { d: 'M7 4.2V7l2.2 1.4' }],
  ],
  focus: [
    ['circle', { cx: '7', cy: '7', r: '3.4' }],
    ['path', { d: 'M7 1.5v2M7 10.5v2M1.5 7h2M10.5 7h2' }],
  ],
  plan: [
    ['path', { d: 'M2.2 3.8l1.1 1.1 1.7-1.9M6.5 4h5.3M2.2 7.2h1.6M6.5 7.2h5.3M2.2 10.4h1.6M6.5 10.4h5.3' }],
  ],
  ask: [
    ['path', { d: 'M2.5 2.75h9v6.5H6l-2.5 2v-2h-1z' }],
  ],
  cloud: [
    ['path', { d: 'M4.2 10.5h6.1a2.3 2.3 0 0 0 .3-4.6A3.2 3.2 0 0 0 4.4 5a2.7 2.7 0 0 0-.2 5.5z' }],
  ],
  mem: [
    ['ellipse', { cx: '7', cy: '3.7', rx: '4.2', ry: '1.6' }],
    ['path', { d: 'M2.8 3.7v6.6c0 .9 1.9 1.6 4.2 1.6s4.2-.7 4.2-1.6V3.7' }],
    ['path', { d: 'M2.8 7c0 .9 1.9 1.6 4.2 1.6s4.2-.7 4.2-1.6' }],
  ],
  mesh: [
    ['circle', { cx: '7', cy: '2.8', r: '1.3' }],
    ['circle', { cx: '2.9', cy: '10.7', r: '1.3' }],
    ['circle', { cx: '11.1', cy: '10.7', r: '1.3' }],
    ['path', { d: 'M6.3 4L3.6 9.5M7.7 4l2.7 5.5M4.2 10.7h5.6' }],
  ],
  comm: [
    ['circle', { cx: '7', cy: '7.5', r: '1.1' }],
    ['path', { d: 'M4.5 5a3.5 3.5 0 0 0 0 5M9.5 5a3.5 3.5 0 0 1 0 5M2.6 3.2a6.2 6.2 0 0 0 0 8.6M11.4 3.2a6.2 6.2 0 0 1 0 8.6' }],
  ],
  research: [
    ['path', { d: 'M7 1.6l1.5 3.9 3.9 1.5-3.9 1.5L7 12.4 5.5 8.5 1.6 7l3.9-1.5z' }],
  ],
  dev: [
    ['rect', { x: '4', y: '1.75', width: '6', height: '10.5', rx: '1' }],
    ['path', { d: 'M6.2 10.25h1.6' }],
  ],
  os: [
    ['rect', { x: '2', y: '2.5', width: '10', height: '9', rx: '0.8' }],
    ['path', { d: 'M2 5.2h10' }],
  ],
  hub: [
    ['rect', { x: '2.2', y: '2.2', width: '3.8', height: '3.8' }],
    ['rect', { x: '8', y: '2.2', width: '3.8', height: '3.8' }],
    ['rect', { x: '2.2', y: '8', width: '3.8', height: '3.8' }],
    ['rect', { x: '8', y: '8', width: '3.8', height: '3.8' }],
  ],
  audio: [
    ['path', { d: 'M3 5.5v3M5.7 3v8M8.3 4.5v5M11 6v2' }],
  ],
  mcp: [
    ['path', { d: 'M5.2 2v2.6M8.8 2v2.6M3.6 4.6h6.8v2.2a3.4 3.4 0 0 1-6.8 0zM7 10.2V12' }],
  ],
  tool: [
    ['path', { d: 'M7 1.8l4.5 2.6v5.2L7 12.2 2.5 9.6V4.4z' }],
    ['circle', { cx: '7', cy: '7', r: '1.4' }],
  ],
  qed: [
    ['rect', { x: '3', y: '2.5', width: '8', height: '9', fill: 'currentColor', stroke: 'none' }],
  ],
  check: [
    ['path', { d: 'M2.4 7.3l3.1 3.2L11.6 4' }],
  ],
  warn: [
    ['path', { d: 'M7 2L12.3 11.4H1.7z' }],
    ['path', { d: 'M7 5.7v2.6M7 10v.15' }],
  ],
  sorry: [
    ['path', { d: 'M7 1.8L12.2 7 7 12.2 1.8 7z' }],
  ],
  goal: [
    ['path', { d: 'M2.6 2.4v9.2M2.6 7h3.3M8.8 4.6l2.8 4.8M11.6 4.6L8.8 9.4' }],
  ],
  type: [
    ['path', { d: 'M2.3 5.2h9.4M2.3 8.8h9.4M9.4 2.4l-4.8 9.2' }],
  ],
  ident: [
    ['path', { d: 'M7 1.8L12.2 7 7 12.2 1.8 7z' }],
    ['path', { d: 'M5.9 5.5a1.2 1.2 0 0 1 2.2.6c0 .7-1.1 1-1.1 1.7M7 9.8v.15' }],
  ],
  tact: [
    ['circle', { cx: '7', cy: '7', r: '4.6' }],
    ['path', { d: 'M3.7 10.3l6.6-6.6' }],
  ],
  timeout: [
    ['circle', { cx: '7', cy: '7', r: '4.6' }],
    ['path', { d: 'M7 4v3.2l2.3 1.4M11.3 2.3l1.1 1.1' }],
  ],
  fail: [
    ['path', { d: 'M3.1 3.1l7.8 7.8M10.9 3.1l-7.8 7.8' }],
  ],
  sync: [
    ['path', { d: 'M2.4 5h9.2l-2-2M11.6 9H2.4l2 2' }],
  ],
  rig: [
    ['rect', { x: '2.2', y: '2.5', width: '9.6', height: '3.6' }],
    ['rect', { x: '2.2', y: '7.9', width: '9.6', height: '3.6' }],
    ['path', { d: 'M4.4 4.3h1M4.4 9.7h1' }],
  ],
  play: [
    ['path', { d: 'M4 2.6l7.3 4.4L4 11.4z' }],
  ],
  think: [
    ['path', { d: 'M4.3 8.6h5.5a2.35 2.35 0 0 0 .3-4.5A3.05 3.05 0 0 0 4.5 3.9a2.4 2.4 0 0 0-.2 4.7z' }],
    ['circle', { cx: '4.3', cy: '10.75', r: '0.95', fill: 'currentColor', stroke: 'none' }],
    ['circle', { cx: '2.45', cy: '12.45', r: '0.6', fill: 'currentColor', stroke: 'none' }],
  ],
  dispatch: [
    ['circle', { cx: '7', cy: '7', r: '4.9' }],
    ['path', { d: 'M9.4 4.6L7.9 7.9 4.6 9.4 6.1 6.1z' }],
  ],
  spark: [
    ['path', { d: 'M7.5 1.8L3.4 7.7h3.2L6.1 12.2l4.5-6h-3.2z' }],
  ],
  built: [
    ['path', { d: 'M7 1.7l4.6 2.6v5.4L7 12.3 2.4 9.7V4.3z' }],
    ['path', { d: 'M2.4 4.3L7 6.9l4.6-2.6M7 6.9v5.4' }],
  ],
  status: [
    ['path', { d: 'M1.5 7h2.4l1.5-3.2 2.4 6.4 1.6-3.2h3.1' }],
  ],
  attach: [
    ['path', { d: 'M5.5 8.5l3-3' }],
    ['path', { d: 'M7.6 3.7l1.2-1.2a2.1 2.1 0 0 1 3 3l-1.2 1.2' }],
    ['path', { d: 'M6.4 10.3l-1.2 1.2a2.1 2.1 0 0 1-3-3l1.2-1.2' }],
  ],
  detach: [
    ['path', { d: 'M7.8 3.6l1.1-1.1a2.1 2.1 0 0 1 3 3l-1.1 1.1' }],
    ['path', { d: 'M6.2 10.4l-1.1 1.1a2.1 2.1 0 0 1-3-3l1.1-1.1' }],
    ['path', { d: 'M3.1 3.1l7.8 7.8' }],
  ],
  axiom: [
    ['path', { d: 'M7 1.7l4.6 1.7v3.4c0 2.9-1.9 4.8-4.6 5.6-2.7-.8-4.6-2.7-4.6-5.6V3.4z' }],
    ['path', { d: 'M5 7l1.4 1.4L9.2 5.6' }],
  ],
  guard: [
    ['path', { d: 'M7 1.7l4.6 1.7v3.4c0 2.9-1.9 4.8-4.6 5.6-2.7-.8-4.6-2.7-4.6-5.6V3.4z' }],
    ['path', { d: 'M5.2 5.4l3.6 3.6M8.8 5.4L5.2 9' }],
  ],
  chip: [
    ['rect', { x: '4', y: '4', width: '6', height: '6', rx: '0.7' }],
    ['path', { d: 'M5.5 1.8V4M8.5 1.8V4M5.5 10v2.2M8.5 10v2.2M1.8 5.5H4M1.8 8.5H4M10 5.5h2.2M10 8.5h2.2' }],
  ],
  rtl: [
    ['path', { d: 'M1.8 4.8h2.4M1.8 9.2h2.4M4.2 3.2h2.8a3.8 3.8 0 0 1 0 7.6H4.2zM10.8 7h1.6' }],
  ],
  wasm: [
    ['path', { d: 'M2.2 2.4h3.2a1.6 1.6 0 0 0 3.2 0h3.2v9.2H2.2z' }],
    ['path', { d: 'M4.3 6.8l.95 3 1.75-2.3 1.75 2.3.95-3' }],
  ],
  mutant: [
    ['circle', { cx: '7', cy: '7', r: '2.3' }],
    ['path', { d: 'M7 1.6v2.1M7 10.3v2.1M1.6 7h2.1M10.3 7h2.1M3.2 3.2l1.6 1.6M10.8 3.2L9.2 4.8M3.2 10.8l1.6-1.6M10.8 10.8L9.2 9.2' }],
  ],
  lean: [
    ['path', { d: 'M3.4 2.2v9.6M3.4 7h7.2' }],
  ],
  opt: [
    ['path', { d: 'M2.3 9.7a4.9 4.9 0 0 1 9.4 0' }],
    ['path', { d: 'M7 9.7l2.5-3.6' }],
    ['circle', { cx: '7', cy: '9.7', r: '0.95', fill: 'currentColor', stroke: 'none' }],
  ],
  gate: [
    ['path', { d: 'M2.4 11.8V4h9.2v7.8M2.4 4h9.2' }],
    ['path', { d: 'M4.9 8.2l1.5 1.5L9.5 6.5' }],
  ],
  wave: [
    ['path', { d: 'M1.6 7c1.2-3.4 2.4-3.4 3.6 0s2.4 3.4 3.6 0 2.4-3.4 3.6 0' }],
  ],
  lab: [
    ['path', { d: 'M5.1 2h3.8M5.8 2v3.1L2.6 10.6a1.1 1.1 0 0 0 1 1.6h6.8a1.1 1.1 0 0 0 1-1.6L8.2 5.1V2' }],
    ['path', { d: 'M4.3 8.8h5.4' }],
  ],
  campaign: [
    ['path', { d: 'M3.4 2v10.2M3.4 2.5h7.6L9.1 5.3l1.9 2.8H3.4' }],
  ],
  audit: [
    ['path', { d: 'M1.6 7s2.1-3.5 5.4-3.5S12.4 7 12.4 7s-2.1 3.5-5.4 3.5S1.6 7 1.6 7z' }],
    ['circle', { cx: '7', cy: '7', r: '1.6' }],
  ],
  note: [
    ['circle', { cx: '7', cy: '7', r: '4.8' }],
    ['path', { d: 'M7 6.4v3.4M7 4.4v.2' }],
  ],
  hint: [
    ['path', { d: 'M5.2 9.4c-.9-.7-1.4-1.7-1.4-2.8a3.2 3.2 0 1 1 6.4 0c0 1.1-.5 2.1-1.4 2.8l-.4 1.1H5.6z' }],
    ['path', { d: 'M5.6 12.1h2.8' }],
  ],
  apply: [
    ['path', { d: 'M2.4 11.6L9.3 4.7M8.2 2v2M12 5.8h-2M10.8 3.2L9.6 4.4' }],
  ],
  step: [
    ['circle', { cx: '7', cy: '7', r: '2.1' }],
    ['path', { d: 'M7 1.7v1.8M7 10.5v1.8M2.4 4.3l1.6.9M10 8.8l1.6.9M2.4 9.7l1.6-.9M10 5.2l1.6-.9' }],
  ],
  download: [
    ['path', { d: 'M7 2.2v6.5M4.5 6.3L7 8.8l2.5-2.5M2.6 10.2v1.6h8.8v-1.6' }],
  ],
  style: [
    ['rect', { x: '2.2', y: '4.6', width: '9.6', height: '4.8', rx: '0.6' }],
    ['path', { d: 'M4.6 4.6v2.1M7 4.6v1.5M9.4 4.6v2.1' }],
  ],
  depr: [
    ['path', { d: 'M3.6 2.2h6.8M3.6 11.8h6.8M4.4 2.2c0 2.5 2.6 3.2 2.6 4.8s-2.6 2.3-2.6 4.8M9.6 2.2c0 2.5-2.6 3.2-2.6 4.8s2.6 2.3 2.6 4.8' }],
  ],
  lint: [
    ['path', { d: 'M2.2 2.8h9.6L8.2 7.2v3.6l-2.4 1.2V7.2z' }],
  ],
  exit: [
    ['path', { d: 'M6 2.4H3v9.2h3M7.5 7h4.2M9.6 4.9L11.7 7 9.6 9.1' }],
  ],
  image: [
    ['rect', { x: '2', y: '2.5', width: '10', height: '9', rx: '0.8' }],
    ['circle', { cx: '5.2', cy: '5.4', r: '0.9' }],
    ['path', { d: 'M2.5 10.2l2.7-2.6 2.1 2 1.8-1.6 2.4 2.2' }],
  ],
  next: [
    ['path', { d: 'M3 7h8M7.8 3.8L11 7l-3.2 3.2' }],
  ],
  block: [
    ['path', { d: 'M4.8 2h4.4L12 4.8v4.4L9.2 12H4.8L2 9.2V4.8z' }],
    ['path', { d: 'M4.6 7h4.8' }],
  ],
  eye: [
    ['path', { d: 'M1.4 7s2.2-3.6 5.6-3.6S12.6 7 12.6 7s-2.2 3.6-5.6 3.6S1.4 7 1.4 7z' }],
    ['circle', { cx: '7', cy: '7', r: '1.65' }],
  ],
};

export function getLiveGlyphNames() {
  return Object.keys(TOOL_GLYPH_SHAPES);
}

export function getLiveEntrySubtypes() {
  return SUB_META.map((m, id) => ({ id, ...m }));
}

// Tier 1: Exact 1:1 core built-in tool symbology
const BUILTIN_TOOL_MAP = {
  read_file: { code: 'READ', icon: 'read', tone: 'tc-read', label: 'Read file' },
  view_file: { code: 'READ', icon: 'read', tone: 'tc-read', label: 'Read file' },
  view_file_outline: { code: 'READ', icon: 'read', tone: 'tc-read', label: 'File outline' },
  view_code_item: { code: 'READ', icon: 'read', tone: 'tc-read', label: 'Code item' },
  edit_file: { code: 'EDIT', icon: 'edit', tone: 'tc-write', label: 'Edit file' },
  replace_file_content: { code: 'EDIT', icon: 'edit', tone: 'tc-write', label: 'Edit file' },
  multi_replace_file_content: { code: 'EDIT', icon: 'edit', tone: 'tc-write', label: 'Multi-edit file' },
  write_file: { code: 'WRIT', icon: 'write', tone: 'tc-write', label: 'Write file' },
  write_to_file: { code: 'WRIT', icon: 'write', tone: 'tc-write', label: 'Write file' },
  run_command: { code: 'EXEC', icon: 'exec', tone: 'tc-exec', label: 'Run command' },
  send_command_input: { code: 'EXEC', icon: 'exec', tone: 'tc-exec', label: 'Command input' },
  command_status: { code: 'EXEC', icon: 'exec', tone: 'tc-exec', label: 'Command status' },
  grep_search: { code: 'FIND', icon: 'find', tone: 'tc-read', label: 'Search text' },
  find_by_name: { code: 'FIND', icon: 'find', tone: 'tc-read', label: 'Find files' },
  list_dir: { code: 'FIND', icon: 'find', tone: 'tc-read', label: 'List directory' },
  file_search: { code: 'FIND', icon: 'find', tone: 'tc-read', label: 'Search files' },
  search_web: { code: 'WEB', icon: 'web', tone: 'tc-net', label: 'Web search' },
  read_url_content: { code: 'WEB', icon: 'web', tone: 'tc-net', label: 'Fetch URL' },
  read_browser_page: { code: 'WEB', icon: 'web', tone: 'tc-net', label: 'Browser page' },
  browser_subagent: { code: 'WEB', icon: 'web', tone: 'tc-net', label: 'Browser agent' },
  webview_browser: { code: 'WEB', icon: 'web', tone: 'tc-net', label: 'Browser view' },
  invoke_subagent: { code: 'AGNT', icon: 'agent', tone: 'tc-orch', label: 'Subagent' },
  define_subagent: { code: 'AGNT', icon: 'agent', tone: 'tc-orch', label: 'Define agent' },
  manage_subagents: { code: 'AGNT', icon: 'agent', tone: 'tc-orch', label: 'Manage agents' },
  send_message: { code: 'AGNT', icon: 'agent', tone: 'tc-orch', label: 'Agent message' },
  run_workflow: { code: 'FLOW', icon: 'flow', tone: 'tc-orch', label: 'Workflow' },
  swarm: { code: 'FLOW', icon: 'flow', tone: 'tc-orch', label: 'Swarm' },
  read_board: { code: 'BORD', icon: 'flow', tone: 'tc-orch', label: 'Swarm board' },
  swarm_wait: { code: 'WAIT', icon: 'task', tone: 'tc-orch', label: 'Swarm wait' },
  finish: { code: 'DONE', icon: 'check', tone: 'tc-exec', label: 'Finish turn' },
  manage_task: { code: 'TASK', icon: 'task', tone: 'tc-meta', label: 'Background task' },
  schedule: { code: 'TASK', icon: 'task', tone: 'tc-meta', label: 'Schedule' },
  update_focus: { code: 'FOC', icon: 'focus', tone: 'tc-hud', label: 'Update focus' },
  update_steps: { code: 'PLAN', icon: 'plan', tone: 'tc-hud', label: 'Update steps' },
  ask_question: { code: 'ASK', icon: 'ask', tone: 'tc-meta', label: 'Ask user' },
  generate_image: { code: 'IMG', icon: 'image', tone: 'tc-meta', label: 'Generate image' },
  call_mcp_tool: { code: 'MCP', icon: 'mcp', tone: 'tc-mcp', label: 'MCP tool' },
  list_resources: { code: 'MCP', icon: 'mcp', tone: 'tc-mcp', label: 'MCP resources' },
  read_resource: { code: 'MCP', icon: 'mcp', tone: 'tc-mcp', label: 'MCP resource' },
  search_marketplace: { code: 'PLUG', icon: 'hub', tone: 'tc-meta', label: 'Plugin catalog' },
  list_plugin_accounts: { code: 'PLUG', icon: 'hub', tone: 'tc-meta', label: 'Plugin accounts' },
  cortex_recall: { code: 'MEM', icon: 'mem', tone: 'tc-mem', label: 'Memory recall' },
  memory_search: { code: 'MEM', icon: 'mem', tone: 'tc-mem', label: 'Memory search' },
  memory_store: { code: 'MEM', icon: 'mem', tone: 'tc-mem', label: 'Memory store' },
  cloud_status: { code: 'CLD', icon: 'cloud', tone: 'tc-cloud', label: 'Cloud status' },
  cloud_credits: { code: 'CLD', icon: 'cloud', tone: 'tc-cloud', label: 'Cloud credits' },
  cloud_run_log: { code: 'CLD', icon: 'cloud', tone: 'tc-cloud', label: 'Cloud run log' },
  cloud_stop_session: { code: 'CLD', icon: 'cloud', tone: 'tc-cloud', label: 'Cloud stop' },
  homelab_status: { code: 'MESH', icon: 'mesh', tone: 'tc-net', label: 'Homelab status' },
  peer_status: { code: 'MESH', icon: 'mesh', tone: 'tc-net', label: 'Peer status' },
  peer_exec: { code: 'MESH', icon: 'mesh', tone: 'tc-net', label: 'Peer exec' },
  peer_ask: { code: 'MESH', icon: 'mesh', tone: 'tc-net', label: 'Peer ask' },
  grokbot_status: { code: 'COMM', icon: 'comm', tone: 'tc-net', label: 'Bridge status' },
  grokbot_send_webhook: { code: 'COMM', icon: 'comm', tone: 'tc-net', label: 'Webhook notify' },
  life_briefing: { code: 'HUB', icon: 'hub', tone: 'tc-meta', label: 'Briefing' },
  atlas_find: { code: 'HUB', icon: 'hub', tone: 'tc-meta', label: 'Atlas find' },
};

// Tier 2: Namespace-family matchers for all MCP tools
const MCP_FAMILY_RULES = [
  [/colab|cloud|gcp|cloudflare/, { code: 'CLD', icon: 'cloud', tone: 'tc-cloud', label: 'Cloud compute' }],
  [/cortex|memory|vault|kg_/, { code: 'MEM', icon: 'mem', tone: 'tc-mem', label: 'Memory vault' }],
  [/homelab|netops|peer|tailscale|ts_|smarthome/, { code: 'MESH', icon: 'mesh', tone: 'tc-net', label: 'Peer mesh' }],
  [/council|research/, { code: 'RSRH', icon: 'research', tone: 'tc-orch', label: 'Research' }],
  [/grok|beeper|fastmail|gmail|mail|sms|msg/, { code: 'COMM', icon: 'comm', tone: 'tc-net', label: 'Comms' }],
  [/pixel|presence|mobile|android/, { code: 'DEV', icon: 'dev', tone: 'tc-meta', label: 'Device bridge' }],
  [/windows|win_|desktop/, { code: 'OS', icon: 'os', tone: 'tc-meta', label: 'OS bridge' }],
  [/sonos|audio/, { code: 'AUD', icon: 'audio', tone: 'tc-meta', label: 'Audio' }],
  [/life|finance|privacy|keep|gcal|gdrive|gdocs|gsheets|gslides|photos|atlas|command|routine/, { code: 'HUB', icon: 'hub', tone: 'tc-meta', label: 'Workspace hub' }],
];

export function resolveToolSymbology(rawName) {
  const name = String(rawName || '').trim();
  const low = name.toLowerCase();
  if (!low) return { code: 'TOOL', icon: 'tool', tone: 'tc-meta', label: 'Tool' };
  const exact = BUILTIN_TOOL_MAP[low];
  if (exact) return exact;
  if (low.startsWith('mcp_') || low.includes('_mcp_') || low.includes('-bridge')) {
    for (const [re, spec] of MCP_FAMILY_RULES) {
      if (re.test(low)) return spec;
    }
    return { code: 'MCP', icon: 'mcp', tone: 'tc-mcp', label: 'MCP tool' };
  }
  const clean = low.replace(/[^a-z0-9]/g, '').slice(0, 4).toUpperCase();
  return { code: clean || 'TOOL', icon: 'tool', tone: 'tc-meta', label: name };
}

export function parseToolInvocations(text) {
  const s = String(text || '').trim();
  const m = /^invoked:\s*(.+)$/i.exec(s);
  if (!m) return null;
  const rawNames = m[1].split(',').map((t) => t.trim()).filter(Boolean);
  if (!rawNames.length) return null;

  const grouped = [];
  const byKey = new Map();
  for (const rawName of rawNames) {
    const spec = resolveToolSymbology(rawName);
    const key = `${spec.icon}|${spec.code}|${spec.tone}`;
    let entry = byKey.get(key);
    if (!entry) {
      entry = { ...spec, count: 0, rawCounts: new Map() };
      byKey.set(key, entry);
      grouped.push(entry);
    }
    entry.count += 1;
    entry.rawCounts.set(rawName, (entry.rawCounts.get(rawName) || 0) + 1);
  }
  return grouped.map((g) => {
    const rawDetail = [...g.rawCounts.entries()]
      .map(([n, c]) => (c > 1 ? `${n} ×${c}` : n))
      .join(', ');
    return {
      code: g.code,
      icon: g.icon,
      tone: g.tone,
      label: g.label,
      count: g.count,
      rawDetail,
    };
  });
}

function createToolGlyphSvg(iconName, cls = 'ev-tchip-ico') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('aria-hidden', 'true');
  const shapes = TOOL_GLYPH_SHAPES[iconName] || TOOL_GLYPH_SHAPES.tool;
  for (const [tag, attrs] of shapes) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.appendChild(node);
  }
  return svg;
}

function createExpandDotsSvg() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'ev-expand-dots');
  svg.setAttribute('viewBox', '0 0 13 6');
  svg.setAttribute('width', '13');
  svg.setAttribute('height', '6');
  svg.setAttribute('aria-hidden', 'true');
  for (const cx of ['2.2', '6.5', '10.8']) {
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', cx);
    dot.setAttribute('cy', '3');
    dot.setAttribute('r', '1.05');
    svg.appendChild(dot);
  }
  return svg;
}

function createUpArrowSvg() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'live-top-ico');
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('width', '11');
  svg.setAttribute('height', '11');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', 'M7 11.2V2.8M3.4 6.4L7 2.8l3.6 3.6');
  svg.appendChild(p);
  return svg;
}

// Bespoke geometric L∃∀N logotype + turnstile (⊢) symbology SVG for Lean 4 live entries (strict-CSP DOM SVG)
export function createLeanLogoSvg(cls = 'ev-lean-logo-svg') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', '0 0 44.5 11');
  svg.setAttribute('width', '42');
  svg.setAttribute('height', '10.5');
  svg.setAttribute('aria-hidden', 'true');

  const turnstile = document.createElementNS(SVG_NS, 'path');
  turnstile.setAttribute('class', 'ev-lean-turnstile');
  turnstile.setAttribute('d', 'M1.6 1.7V9.3M1.6 5.5H5.2');
  svg.appendChild(turnstile);

  const word = document.createElementNS(SVG_NS, 'path');
  word.setAttribute('class', 'ev-lean-word');
  // Iconic Lean logotype geometry: L · ∃ (backwards E) · ∀ (inverted A) · N
  word.setAttribute('d', 'M9.5 1.8V9.2H14.8M17.4 1.8H22.8V9.2H17.4M18.3 5.5H22.8M25.4 1.8L29.0 9.2L32.6 1.8M26.9 4.9H31.1M35.5 9.2V1.8L41.8 9.2V1.8');
  svg.appendChild(word);

  return svg;
}

function createLeanTagPill(cls = 'ev-tag ev-lean-pill') {
  const pill = document.createElement('span');
  pill.className = cls;
  pill.dataset.liveTag = 'LEAN';
  pill.setAttribute('aria-label', 'Lean 4');
  pill.title = 'Lean 4 compiler / Lake toolchain stream';
  pill.appendChild(createLeanLogoSvg());
  return pill;
}

export const LIVE_PKG_SOURCE_MAP = {
  mathlib: { target: 'Mathlib', repo: 'mathlib4', label: 'Mathlib' },
  mathlib4: { target: 'Mathlib', repo: 'mathlib4', label: 'Mathlib' },
  cache: { target: 'Cache.Main', repo: 'mathlib4', label: 'Cache.Main' },
  batteries: { target: 'Batteries', repo: 'batteries', label: 'Batteries' },
  aesop: { target: 'Aesop', repo: 'aesop', label: 'Aesop' },
  qq: { target: 'Qq', repo: 'quote4', label: 'Qq' },
  quote4: { target: 'Qq', repo: 'quote4', label: 'Qq' },
  proofwidgets: { target: 'ProofWidgets', repo: 'proofwidgets4', label: 'ProofWidgets' },
  proofwidgets4: { target: 'ProofWidgets', repo: 'proofwidgets4', label: 'ProofWidgets' },
  importgraph: { target: 'ImportGraph', repo: 'import-graph', label: 'ImportGraph' },
  'import-graph': { target: 'ImportGraph', repo: 'import-graph', label: 'ImportGraph' },
  leansearchclient: { target: 'LeanSearchClient', repo: 'leansearchclient', label: 'LeanSearchClient' },
  plausible: { target: 'Plausible', repo: 'plausible', label: 'Plausible' },
  cli: { target: 'Cli', repo: 'lean4-cli', label: 'Cli' },
  'lean4-cli': { target: 'Cli', repo: 'lean4-cli', label: 'Cli' },
  tauceti: { target: 'TauCeti', repo: 'tauceti', label: 'TauCeti' },
  lean4: { target: 'Init.Prelude', repo: 'lean4', label: 'Init.Prelude' },
  physproof: { target: 'PhysProof', repo: 'physproof', label: 'PhysProof.lean' },
  physproofisa: { target: 'PhysProofISA', repo: 'system', label: 'PhysProofISA' },
  physproofos: { target: 'PhysProofOS', repo: 'system', label: 'PhysProofOS' },
  physproofsoc: { target: 'PhysProofSoC', repo: 'system', label: 'PhysProofSoC' },
  physproofsystem: { target: 'PhysProofSystem', repo: 'system', label: 'PhysProofSystem' },
};

const ALLOWLISTED_GH_URL_RE =
  /^https:\/\/github\.com\/(?:mischa-thisness\/(?:PhysProof|physproof-system|physproof-live|physproof-forge|lean-quantum-info)|leanprover-community\/(?:mathlib4|batteries|aesop|quote4|ProofWidgets4|import-graph|LeanSearchClient|plausible)|leanprover\/(?:lean4|lean4-cli)|TauCetiProject\/TauCeti|ammkrn\/nanoda_lib)(?:\/[^\s<>()'"`]*|$)/i;

const INLINE_MOD_ROOTS =
  '(?:PhysProof|QuantumInfo|ClassicalInfo|PhysProofOS|PhysProofISA|PhysProofSoC|PhysProofSystem|LeanOS|TauCeti|OAI|EllipticPdes|Mathlib|Cache|Batteries|Aesop|Qq|ProofWidgets|ImportGraph|ImportGraphLake|LeanSearchClient|Plausible|Cli|Init|Std|Lean|Lake|Archive|Counterexamples)';

const INLINE_RICH_RE = new RegExp(
  [
    '`([^`\\n]{1,96})`',
    '(https?:\\/\\/[^\\s<>()]+[^\\s<>().,;:!?\'"\\]])',
    '\\b((?:CNL|DR)-\\d{8}-[A-Z0-9]{3,8})\\b',
    '\\b(PP-\\d{4})\\b',
    '\\b((?:PhysProof|physproof-system|physproof-live|physproof-forge)(?:\\/main)?@[0-9a-f]{7,40})\\b',
    `\\b(${INLINE_MOD_ROOTS}(?:\\.[A-Z][A-Za-z0-9_'-]*)+(?:\\.[a-z_][A-Za-z0-9_'-]*)?(?::[a-z0-9_.:-]+)?)\\b`,
    '\\b((?:[A-Za-z0-9_.-]+\\/)*[A-Za-z0-9_.-]+\\.(?:lean|md|v|rs|yaml|toml|bib))\\b',
  ].join('|'),
  'g'
);

const ROOM_ROOT_SOURCE = {
  main: { target: 'PhysProof', repo: 'physproof', label: 'PhysProof.lean' },
  'lean-os': { target: 'PhysProofOS.BootProof', repo: 'system', label: 'BootProof' },
  soc: { target: 'PhysProofSoC.RefinementProof', repo: 'system', label: 'RefinementProof' },
  lab: { target: 'PhysProof.Validation.Omnibus', repo: 'physproof', label: 'Omnibus' },
};

export function resolveLiveEventSourceTarget(ev, room = 'main', ctxMod = '') {
  const txt = String(ev?.text || '');
  const evMod = String(ev?.module || '').trim();
  const shaHint = (txt.match(/revision\s+'?([0-9a-f]{7,40})'?/i) || [])[1] || '';

  if (evMod && evMod !== 'PhysProof.git') {
    const clean = evMod.replace(/:[a-z0-9_.:-]+$/i, '');
    const leaf = clean.includes('/') ? (clean.split('/').pop() || clean) : (clean.split('.').pop() || clean);
    return { target: clean, label: leaf, repo: '', sha: shaHint };
  }

  // 1. Explicit allowlisted GitHub URL in text (e.g. leanprover-community/import-graph)
  const ghM = txt.match(/https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[^\s<>()'"`]*)?/i);
  if (ghM && ALLOWLISTED_GH_URL_RE.test(ghM[0])) {
    const cleanUrl = ghM[0].replace(/[.,;:!?'")\]]+$/, '');
    const slug = cleanUrl.replace(/^https:\/\/github\.com\//i, '').split('/').slice(0, 2).join('/');
    return { target: cleanUrl, label: slug.split('/').pop() || slug, repo: '', sha: shaHint, url: cleanUrl };
  }

  // 2. Lake info/warning/trace package line: `info: importGraph: ...`
  const pkgM = /^(?:info|warning|trace):\s*([A-Za-z0-9_.-]+):/i.exec(txt.trim());
  if (pkgM) {
    const spec = LIVE_PKG_SOURCE_MAP[pkgM[1].toLowerCase()];
    if (spec) return { ...spec, sha: shaHint };
  }

  // 3. Built / Building / Ran module (including :c.o / :exe facets)
  const builtM = /(?:Built|Building|Ran|Replayed)\s+([A-Za-z0-9_.]+)(?::([A-Za-z0-9_.:-]+))?/i.exec(txt);
  if (builtM) {
    const base = builtM[1];
    if (base.toLowerCase() === 'cache') return { target: 'Cache.Main', repo: 'mathlib4', label: 'Cache.Main', sha: shaHint };
    if (base.includes('.')) return { target: base, label: base.split('.').pop() || base, repo: '', sha: shaHint };
    const spec = LIVE_PKG_SOURCE_MAP[base.toLowerCase()];
    if (spec) return { ...spec, sha: shaHint };
  }

  // 4. Mathlib / TauCeti cache download & decompression progress lines
  if (/^Downloaded:\s*\d+\s+file\(s\)|Decompressed\s+\d+\s+file\(s\)|mathlib4\s+cache|cache\.mathlib\.org|Using cache from origin/i.test(txt)) {
    return { target: 'Cache.Main', repo: 'mathlib4', label: 'Cache.Main', sha: '' };
  }
  if (/TauCeti|cache\.taucetiproject\.org/i.test(txt)) {
    return { target: 'TauCeti', repo: 'tauceti', label: 'TauCeti', sha: shaHint };
  }

  // 5. Explicit dotted module or file path inside event text
  const modRe = new RegExp(`\\b(${INLINE_MOD_ROOTS}(?:\\.[A-Z][A-Za-z0-9_'-]*)+)\\b`);
  const mHit = modRe.exec(txt);
  if (mHit) {
    return { target: mHit[1], label: mHit[1].split('.').pop() || mHit[1], repo: '', sha: shaHint };
  }
  const fileM = /\b((?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.(?:lean|v|rs|md|yaml|toml))\b/.exec(txt);
  if (fileM) {
    return { target: fileM[1], label: fileM[1].split('/').pop() || fileM[1], repo: '', sha: shaHint };
  }
  const docM = /\b((?:CNL|DR)-\d{8}-[A-Z0-9]{3,8})\b/.exec(txt);
  if (docM) {
    const doc = lookupDocByToken(docM[1]);
    if (doc) return { target: doc.path, repo: doc.repo, label: doc.tag, kind: 'md', sha: 'main' };
  }

  // 6. Inherit nearest active contextual module or room canonical root (guaranteed non-null)
  if (ctxMod && ctxMod !== 'PhysProof.git') {
    const clean = ctxMod.replace(/:[a-z0-9_.:-]+$/i, '');
    return { target: clean, label: clean.split('.').pop() || clean, repo: '', sha: '', isContext: true };
  }
  const fallback = ROOM_ROOT_SOURCE[room] || ROOM_ROOT_SOURCE.main;
  return { ...fallback, sha: '', isContext: true };
}

function classifyCodeToken(rawCode, helpers = {}) {
  const s = String(rawCode || '').trim();
  if (!s) return { kind: 'code', value: rawCode };

  // 1. Doc / Council / Research / Metadata token
  const docHit = lookupDocByToken(s);
  if (docHit) {
    return { kind: 'doc', value: s, repo: docHit.repo, relPath: docHit.path, title: docHit.title };
  }
  if (/^(?:docs\/[A-Za-z0-9_./-]+\.md|[A-Za-z0-9_.-]+\.md)$/i.test(s)) {
    return { kind: 'doc', value: s, repo: '', relPath: s, title: `Open ${s}` };
  }

  // 2. Directory reference (e.g. PhysProof/QuantumInfo/ or PhysProof/Analysis/ModularTheory/)
  if (/^(?:PhysProof|OAI|EllipticPdes|Mathlib|Cache|Batteries|PhysProofOS|PhysProofSoC|PhysProofISA)\/[A-Za-z0-9_/-]+\/$/.test(s)) {
    const modPrefix = s.replace(/\/+$/, '').replace(/\//g, '.');
    const resolvedDirMod = helpers.resolveDirModule?.(modPrefix) || modPrefix;
    return { kind: 'src', value: s, target: resolvedDirMod, label: s, isCode: true };
  }

  // 3. Explicit source file (.lean, .v, .rs, .toml, .yaml)
  if (/^(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.(?:lean|v|rs|toml|yaml|bib)$/i.test(s)) {
    const resolved = helpers.resolveLeafFile?.(s) || s;
    return { kind: 'src', value: s, target: resolved, label: s, isCode: true };
  }

  // 4. Dotted Lean module or module.declaration (e.g. OAI.ZeroKey.Explicit.main or Cache.Main:c.o)
  const modDeclRe = new RegExp(`^(${INLINE_MOD_ROOTS}(?:\\.[A-Z][A-Za-z0-9_'-]*)+)(?:\\.([a-z_][A-Za-z0-9_'-]*))?(?::[a-z0-9_.:-]+)?$`);
  const mdm = modDeclRe.exec(s);
  if (mdm) {
    return { kind: 'src', value: s, target: mdm[1], decl: mdm[2] || '', label: s, isCode: true };
  }

  // 5. Known single-segment corpus module leaf (e.g. `ThresholdSampling`, `LiveAxiomInventory`)
  if (/^[A-Z][A-Za-z0-9_]{3,60}$/.test(s)) {
    const leafMod = helpers.resolveLeafModule?.(s);
    if (leafMod) return { kind: 'src', value: s, target: leafMod, label: s, isCode: true };
  }

  // 6. PP-XXXX pillar tag
  if (/^PP-\d{4}$/.test(s)) {
    const ppMod = helpers.resolvePpTag?.(s);
    if (ppMod) return { kind: 'src', value: s, target: ppMod, label: s, isCode: true };
  }

  // 7. Exact Glossary term match inside backticks (e.g. `native_decide`, `sorry`, `assert_pure_kernel`, `bv_decide`)
  const gHit = lookupGlossaryTerm(s);
  if (gHit) {
    return { kind: 'term', value: s, entry: gHit, isCode: true };
  }

  return { kind: 'code', value: s };
}

export function parseLiveRichTokens(text, helpers = {}, { maxGlossary = 5 } = {}) {
  const str = String(text || '');
  if (!str) return [];
  const rawTokens = [];
  INLINE_RICH_RE.lastIndex = 0;
  let last = 0;
  let m;
  while ((m = INLINE_RICH_RE.exec(str)) !== null) {
    if (m.index > last) rawTokens.push({ kind: 'text', value: str.slice(last, m.index) });
    if (m[1] !== undefined) {
      rawTokens.push(classifyCodeToken(m[1], helpers));
    } else if (m[2] !== undefined) {
      const u = m[2];
      rawTokens.push({ kind: 'url', value: u, allowlisted: ALLOWLISTED_GH_URL_RE.test(u) });
    } else if (m[3] !== undefined) {
      const doc = lookupDocByToken(m[3]);
      if (doc) rawTokens.push({ kind: 'doc', value: m[3], repo: doc.repo, relPath: doc.path, title: doc.title });
      else rawTokens.push({ kind: 'text', value: m[3] });
    } else if (m[4] !== undefined) {
      const ppMod = helpers.resolvePpTag?.(m[4]);
      if (ppMod) rawTokens.push({ kind: 'src', value: m[4], target: ppMod, label: m[4], isCode: false });
      else rawTokens.push({ kind: 'text', value: m[4] });
    } else if (m[5] !== undefined) {
      const [repoPart, shaPart] = m[5].split('@');
      const repoKey = repoPart.replace(/\/main$/i, '').toLowerCase();
      const repoId = repoKey === 'physproof-system' ? 'system' : repoKey === 'physproof-live' ? 'live' : repoKey === 'physproof-forge' ? 'forge' : 'physproof';
      const entryFile = repoId === 'physproof' ? 'PhysProof.lean' : 'README.md';
      rawTokens.push({ kind: 'src', value: m[5], target: entryFile, repo: repoId, sha: shaPart, label: m[5], isCode: false });
    } else if (m[6] !== undefined) {
      const full = m[6].replace(/:[a-z0-9_.:-]+$/i, '');
      const segs = full.split('.');
      const lastSeg = segs[segs.length - 1] || '';
      const hasDecl = /^[a-z_]/.test(lastSeg) && segs.length >= 2;
      rawTokens.push({
        kind: 'src',
        value: m[6],
        target: hasDecl ? segs.slice(0, -1).join('.') : full,
        decl: hasDecl ? lastSeg : '',
        label: m[6],
        isCode: false,
      });
    } else if (m[7] !== undefined) {
      const f = m[7];
      if (/\.md$/i.test(f)) {
        const doc = lookupDocByToken(f);
        rawTokens.push({ kind: 'doc', value: f, repo: doc?.repo || '', relPath: doc?.path || f, title: doc?.title || f });
      } else {
        const resolved = helpers.resolveLeafFile?.(f) || f;
        rawTokens.push({ kind: 'src', value: f, target: resolved, label: f, isCode: false });
      }
    }
    last = m.index + m[0].length;
  }
  if (last < str.length) rawTokens.push({ kind: 'text', value: str.slice(last) });

  // Second pass over plain text spans: attach high-signal Glossary terminology links
  if (maxGlossary <= 0) return rawTokens;
  const finalTokens = [];
  const usedGlossIds = new Set();
  for (const tk of rawTokens) {
    if (tk.kind === 'term' && tk.entry?.id) usedGlossIds.add(tk.entry.id);
  }
  let glossBudget = maxGlossary;
  for (const tk of rawTokens) {
    if (tk.kind !== 'text' || glossBudget <= 0) {
      finalTokens.push(tk);
      continue;
    }
    const hits = matchGlossaryTermsInText(tk.value, glossBudget).filter((h) => !usedGlossIds.has(h.entry.id));
    if (!hits.length) {
      finalTokens.push(tk);
      continue;
    }
    let pos = 0;
    for (const h of hits) {
      if (h.start > pos) finalTokens.push({ kind: 'text', value: tk.value.slice(pos, h.start) });
      usedGlossIds.add(h.entry.id);
      glossBudget--;
      finalTokens.push({ kind: 'term', value: h.text, entry: h.entry, isCode: false });
      pos = h.end;
    }
    if (pos < tk.value.length) finalTokens.push({ kind: 'text', value: tk.value.slice(pos) });
  }
  return finalTokens;
}

function appendRichTokensToNode(parent, tokens, { onOpenSource, onOpenDoc, onOpenGlossary, shaHint = '' } = {}) {
  for (const tk of tokens) {
    if (tk.kind === 'src') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = tk.isCode ? 'ev-code ev-inline-src' : 'ev-inline-src';
      btn.dataset.leanMod = tk.target;
      if (tk.decl) btn.dataset.leanDecl = `${tk.target}.${tk.decl}`;
      btn.textContent = tk.value;
      btn.title = `Open ${tk.target}${tk.decl ? ` · ${tk.decl}` : ''} in Source Viewer`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onOpenSource?.(tk.target, { repo: tk.repo || '', sha: tk.sha || shaHint, decl: tk.decl || '' });
      });
      parent.appendChild(btn);
    } else if (tk.kind === 'doc') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ev-doc-link';
      btn.textContent = tk.value;
      btn.title = `${tk.title || tk.relPath} — open in Markdown Viewer`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onOpenDoc?.(tk.relPath, { kind: 'md', repo: tk.repo || 'physproof', relPath: tk.relPath, sha: 'main' });
      });
      parent.appendChild(btn);
    } else if (tk.kind === 'url') {
      const a = document.createElement('a');
      a.className = tk.allowlisted ? 'ev-gh-link' : 'ev-ext-link';
      a.href = tk.value;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = tk.allowlisted ? tk.value.replace(/^https:\/\/github\.com\//i, 'github:') : tk.value;
      a.title = tk.allowlisted
        ? `${tk.value} — click to open in Source Viewer (Ctrl+click for GitHub)`
        : tk.value;
      if (tk.allowlisted && onOpenSource) {
        a.addEventListener('click', (ev) => {
          if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
          ev.preventDefault();
          ev.stopPropagation();
          onOpenSource(tk.value, { url: tk.value, sha: shaHint });
        });
      }
      parent.appendChild(a);
    } else if (tk.kind === 'term' && tk.entry) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = tk.isCode ? 'ev-code ev-term' : 'ev-term';
      btn.dataset.glossaryTerm = tk.entry.id;
      btn.dataset.tipTitle = tk.entry.term;
      btn.dataset.tipTag = `GLOSSARY · ${String(tk.entry.cat || '').toUpperCase()}`;
      btn.dataset.tipTone = tk.entry.cat === 'epistemic' ? 'pure' : tk.entry.cat === 'silicon' ? 'sorry' : 'live';
      btn.dataset.tip = tk.entry.tech
        ? `${tk.entry.tech}\x1e${tk.entry.intuition || ''}`
        : `Click to open ${tk.entry.term} in the PhysProof Full-Stack Glossary.\x1ePairs technical definitions, plain-English intuition, Lean source links, and live verification chips.`;
      hydrateGlossaryTipOnHover(btn, tk.entry.id);
      btn.textContent = tk.value;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onOpenGlossary?.(tk.entry.id);
      });
      parent.appendChild(btn);
    } else if (tk.kind === 'code') {
      const code = document.createElement('code');
      code.className = 'ev-code';
      code.textContent = tk.value;
      parent.appendChild(code);
    } else {
      parent.appendChild(document.createTextNode(tk.value));
    }
  }
}

function appendRichLiveText(parent, text, opts = {}) {
  const tokens = parseLiveRichTokens(text, opts.helpers || {}, { maxGlossary: opts.maxGlossary ?? 4 });
  appendRichTokensToNode(parent, tokens, opts);
  return tokens;
}

export function compactLeanModLabel(mod) {
  const s = String(mod || '').trim();
  if (s.length <= 34) return s;
  const parts = s.split('.');
  if (parts.length >= 4) return `${parts[0]}…${parts.slice(-2).join('.')}`;
  if (parts.length === 3 && s.length > 38) return `${parts[0]}…${parts[2]}`;
  return s;
}

export function parseLeanJobLine(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.includes('\n')) return null;
  const m = /^(?:([✔✓⚠])\s*)?(?:\[(\d+\/\d+)\]\s*)?(Fetched|Fetching|Downloaded|Downloading|Unpacked|Extracted|Decompressed|Compiled|Checked|Checking|Replayed|Building|Ran)\s+([A-Za-z0-9_.]+)(?::([A-Za-z0-9_.:-]+))?(?:\s*\(([^)]+)\))?(?:\s*(.*))?$/i.exec(raw);
  if (!m) return null;
  const mod = m[4];
  if (!mod || !/[A-Za-z]/.test(mod)) return null;
  return {
    mark: m[1] || '',
    frac: m[2] || '',
    verb: m[3],
    mod,
    facet: m[5] || '',
    dur: m[6] || '',
    rest: (m[7] || '').trim(),
    raw,
  };
}

function buildLeanStripFragment(bodyTxt, richOpts = {}, parsedJob = null) {
  const frag = document.createDocumentFragment();
  frag.appendChild(createLeanTagPill('ev-lean-pill'));
  const raw = String(bodyTxt || '').trim();
  const shaHint = (raw.match(/revision\s+'?([0-9a-f]{7,40})'?/i) || [])[1] || '';
  const job = parsedJob || parseLeanJobLine(raw);
  if (job) {
    const vEl = document.createElement('span');
    vEl.className = 'ev-lean-verb';
    if (job.mark) {
      const mk = document.createElement('span');
      mk.className = job.mark === '⚠' ? 'ev-lv-warn' : 'ev-lv-ok';
      mk.textContent = job.mark === '⚠' ? '⚠' : '✓';
      vEl.append(mk, document.createTextNode(job.verb));
    } else {
      vEl.textContent = job.verb;
    }
    vEl.title = raw;
    frag.appendChild(vEl);

    const modBtn = document.createElement('button');
    modBtn.type = 'button';
    modBtn.className = 'ev-inline-src ev-lean-mod';
    modBtn.dataset.leanMod = job.mod;
    modBtn.textContent = compactLeanModLabel(job.mod);
    modBtn.title = `${job.mod}${job.facet ? `:${job.facet}` : ''} · Open in Lean 4 source viewer`;
    modBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      richOpts.onOpenSource?.(job.mod, { sha: shaHint });
    });
    frag.appendChild(modBtn);

    if (job.facet) {
      const fPill = document.createElement('span');
      fPill.className = 'ev-pr-facet';
      fPill.textContent = `:${job.facet}`;
      fPill.title = `Lake build facet :${job.facet} for ${job.mod}`;
      frag.appendChild(fPill);
    }
    if (job.dur) {
      const dPill = document.createElement('span');
      dPill.className = 'ev-pr-pill';
      dPill.textContent = job.dur;
      frag.appendChild(dPill);
    }
    if (job.frac) {
      const fr = document.createElement('span');
      fr.className = 'ev-lean-frac';
      fr.textContent = job.frac;
      fr.title = `Lake DAG job ${job.frac}`;
      frag.appendChild(fr);
    }
    if (job.rest) {
      const restEl = document.createElement('span');
      restEl.className = 'ev-lean-rest';
      appendRichLiveText(restEl, job.rest, { ...richOpts, shaHint, maxGlossary: 2 });
      frag.appendChild(restEl);
    }
    return frag;
  }
  const mInfo = /^(info|warning|trace):\s*([A-Za-z0-9_.-]+):\s*(.+)$/i.exec(raw);
  if (mInfo) {
    const pkgName = mInfo[2];
    const pkgSpec = LIVE_PKG_SOURCE_MAP[pkgName.toLowerCase()];
    if (pkgSpec && richOpts.onOpenSource) {
      const pkgBtn = document.createElement('button');
      pkgBtn.type = 'button';
      pkgBtn.className = 'ev-lean-pkg is-link';
      pkgBtn.dataset.leanMod = pkgSpec.target;
      pkgBtn.textContent = pkgName;
      pkgBtn.title = `Open ${pkgSpec.target} (${pkgSpec.repo}${shaHint ? ` @ ${shaHint.slice(0, 8)}` : ''}) in Source Viewer`;
      pkgBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        richOpts.onOpenSource(pkgSpec.target, { repo: pkgSpec.repo, sha: shaHint });
      });
      frag.appendChild(pkgBtn);
    } else {
      const pkg = document.createElement('span');
      pkg.className = 'ev-lean-pkg';
      pkg.textContent = pkgName;
      frag.appendChild(pkg);
    }
    const det = document.createElement('span');
    det.className = 'ev-lean-msg';
    appendRichLiveText(det, mInfo[3], { ...richOpts, shaHint, maxGlossary: 3 });
    frag.appendChild(det);
  } else {
    const det = document.createElement('span');
    det.className = 'ev-lean-msg';
    appendRichLiveText(det, raw, { ...richOpts, shaHint, maxGlossary: 3 });
    frag.appendChild(det);
  }
  return frag;
}

function buildToolChipsFragment(chips) {
  const frag = document.createDocumentFragment();
  for (const c of chips) {
    const chip = document.createElement('span');
    chip.className = `ev-tchip ${c.tone}`;
    chip.title = `${c.label} · ${c.rawDetail}`;
    chip.setAttribute('aria-label', c.count > 1 ? `${c.code} ×${c.count}: ${c.rawDetail}` : `${c.code}: ${c.rawDetail}`);

    const code = document.createElement('span');
    code.className = 'ev-tchip-code';
    code.textContent = c.code;
    chip.append(createToolGlyphSvg(c.icon), code);

    if (c.count > 1) {
      const cnt = document.createElement('span');
      cnt.className = 'ev-tchip-cnt';
      cnt.textContent = `×${c.count}`;
      chip.appendChild(cnt);
    }
    frag.appendChild(chip);
  }
  return frag;
}

const PURE_STANDARD_AXIOMS = new Set(['propext', 'Classical.choice', 'Quot.sound']);

const SHORT_MODEL_RULES = [
  [/^gemini-[0-9.]+-neon-xhigh$/i, 'neon-xhi'],
  [/^gemini-[0-9.]+-neon-high$/i, 'neon-hi'],
  [/^gemini-[0-9.]+-neon-low$/i, 'neon-lo'],
  [/^gemini [0-9.]+ neon$/i, 'neon'],
  [/^gemini-[0-9.]+-carbon-xhigh$/i, 'carb-xhi'],
  [/^gemini-[0-9.]+-carbon-high$/i, 'carb-hi'],
  [/^gemini-[0-9.]+-carbon-low$/i, 'carb-lo'],
  [/^gemini-[0-9.]+-hydrogen.*high$/i, 'hydro-hi'],
  [/^gemini-[0-9.]+-pro/i, 'gem-pro'],
  [/^gemini-[0-9.]+-flash/i, 'gem-fl'],
  [/^antigravity$/i, 'AGY'],
  [/^lean 4 bv_decide$/i, 'bv_decide'],
  [/^lean 4 kernel/i, 'kernel'],
  [/^lean 4 \+ qemu$/i, 'QEMU'],
  [/^physproof-soc gatekeeper$/i, 'SoC'],
  [/^physproof-soc ci$/i, 'SoC-CI'],
  [/^librelane sky130/i, 'SKY130'],
  [/^colab\s+cpu[- ]highram\s+fp64/i, 'Colab FP64'],
  [/^colab\s+cpu\s+high-ram/i, 'Colab HiRAM'],
  [/^colab\s+lane-a\b/i, 'Colab L-A'],
  [/^colab\s+lane-b\b/i, 'Colab L-B'],
  [/^colab\s+gpu/i, 'Colab GPU'],
];

export function shortModelTag(model) {
  const s = String(model || '').trim();
  if (!s) return '';
  for (const [re, short] of SHORT_MODEL_RULES) {
    if (re.test(s)) return short;
  }
  return s.length > 12 ? `${s.slice(0, 11)}…` : s;
}

function isRedundantRoomModel(shortMdl, room) {
  if (!shortMdl) return true;
  if (room === 'lean-os' && shortMdl === 'kernel') return true;
  if (room === 'soc' && shortMdl === 'SoC') return true;
  return false;
}

export function fmtCompactDurMs(rawDur) {
  const s = String(rawDur || '').trim();
  if (!s) return '';
  const mMs = /^(\d+(?:\.\d+)?)\s*ms$/i.exec(s);
  if (mMs) {
    const ms = Number(mMs[1]);
    if (!Number.isFinite(ms)) return s;
    if (ms >= 60_000) {
      const mins = Math.floor(ms / 60_000);
      const rem = Math.round((ms % 60_000) / 1000);
      return rem > 0 ? `${mins}m${String(rem).padStart(2, '0')}s` : `${mins}m`;
    }
    if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`;
    return `${Math.round(ms)}ms`;
  }
  return s;
}

export function fmtLiveClockOnly(tsMs) {
  const d = new Date(tsMs || Date.now());
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function shortRigCpuModel(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  s = s
    .replace(/\(R\)|\(TM\)/gi, '')
    .replace(/\bIntel\s+/i, '')
    .replace(/\bAMD\s+/i, '')
    .replace(/\bCPU\b/gi, '')
    .replace(/\bProcessor\b/gi, '')
    .replace(/\s*@\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

export function formatRigHostSummary(host, defaultBadge = 'COLAB') {
  const h = host || {};
  const tier = h.runtime_tier || (defaultBadge === 'COLAB' ? 'Google Colab' : 'OS');
  const rawAcc = String(h.accelerator || '').trim();
  const hasRealAccel = Boolean(rawAcc && !/^none\b/i.test(rawAcc));
  const cpuShort = shortRigCpuModel(h.cpu_model);
  const l3m = /L3\s+([\d.]+)\s*(MiB|MB|KiB|KB)/i.exec(String(h.cpu_cache || ''));
  const l3Short = l3m ? `${Math.round(parseFloat(l3m[1]))}${l3m[2][0].toUpperCase()} L3` : '';
  const cpuParens = [
    h.cpu_cores ? `${h.cpu_cores}c` : '',
    l3Short,
  ].filter(Boolean).join(' · ');
  const cpuBit = cpuShort
    ? (cpuParens ? `${cpuShort} (${cpuParens})` : cpuShort)
    : cpuParens;
  const ramBit = h.ram_total_gb ? `${Math.round(Number(h.ram_total_gb))}GB RAM` : '';
  const diskBit = h.disk_total_gb
    ? (h.disk_free_gb != null
        ? `${Math.round(Number(h.disk_free_gb))}/${Math.round(Number(h.disk_total_gb))}G disk`
        : `${Math.round(Number(h.disk_total_gb))}G disk`)
    : '';
  const machBit = h.machine_type && h.machine_type !== tier ? h.machine_type : '';
  const distM = /^([A-Za-z]+\s+\d+\.\d+)/.exec(String(h.distro || ''));
  const osBit = distM ? distM[1] : '';
  const geo = h.gcp_zone || h.gcp_region || '';
  const netTags = [h.edge_colo || '', h.asn || ''].filter(Boolean).join(' · ');
  const locBit = geo ? (netTags ? `${geo} (${netTags})` : geo) : netTags;
  return [
    tier,
    hasRealAccel ? rawAcc : '',
    cpuBit,
    ramBit,
    diskBit,
    machBit,
    osBit,
    locBit,
  ].filter(Boolean).join(' · ');
}

function fmtCompactSpanS(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '0s';
  if (sec < 60) return `${Math.round(sec)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m < 60) return s ? `${m}m ${String(s).padStart(2, '0')}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm ? `${h}h ${String(rm).padStart(2, '0')}m` : `${h}h`;
}

export function computeSparkTimeAxis(samples, fallbackStartMs = 0, fallbackEndMs = 0) {
  const list = Array.isArray(samples) ? samples : [];
  let startTs = 0;
  let endTs = 0;
  for (let i = 0; i < list.length; i++) {
    const t = Number(list[i]?.ts || 0);
    if (t > 0) {
      if (!startTs || t < startTs) startTs = t;
      if (t > endTs) endTs = t;
    }
  }
  if (!startTs) startTs = Number(fallbackStartMs || 0);
  if (!endTs) endTs = Number(fallbackEndMs || 0);
  if (!startTs || !endTs || endTs < startTs) return null;
  const spanMs = Math.max(0, endTs - startTs);
  const crossDay = localDayKey(startTs) !== localDayKey(endTs);
  const fmtTick = (ts) => {
    const clk = fmtLiveClockOnly(ts);
    if (!crossDay) return clk;
    const d = new Date(ts);
    return `${DAY_SEP_MONTHS[d.getMonth()] || ''} ${d.getDate()} ${clk.slice(0, 5)}`.trim();
  };
  return {
    startTs,
    endTs,
    spanMs,
    spanS: spanMs / 1000,
    spanLabel: fmtCompactSpanS(spanMs / 1000),
    startLabel: fmtTick(startTs),
    q1Label: fmtTick(startTs + spanMs * 0.25),
    midLabel: fmtTick(startTs + spanMs * 0.5),
    q3Label: fmtTick(startTs + spanMs * 0.75),
    endLabel: fmtTick(endTs),
    sampleCount: list.length,
  };
}

function calcQuantile(sorted, q) {
  const n = sorted.length;
  if (!n) return 0;
  if (n === 1) return sorted[0];
  const idx = Math.max(0, Math.min(n - 1, q * (n - 1)));
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function resolveCuPerHr(sm = {}, host = {}, fallback = 0.26) {
  const prov = `${host?.provider || ''} ${host?.runtime_tier || ''} ${host?.machine_type || ''}`;
  const rid = String(host?.run_id || sm?.run_id || '');
  if (/\blocal\b|workstation/i.test(prov) || /^local-/i.test(rid)) return 0;
  if (sm && typeof sm.cu_per_hr === 'number' && sm.cu_per_hr > 0) return sm.cu_per_hr;
  if (host && typeof host.cu_per_hr === 'number' && host.cu_per_hr > 0) return host.cu_per_hr;
  return fallback;
}

export function analyzeComputeBuild(build) {
  const b = build || {};
  const h = b.host || {};
  const sm = b.summary || {};
  const samples = Array.isArray(b.samples) ? b.samples : [];
  const mods = Array.isArray(b.modules) ? b.modules : [];
  const cores = Math.max(1, Number(h.cpu_cores) || 8);
  const last = samples.length ? samples[samples.length - 1] : null;
  const first = samples.length ? samples[0] : null;
  const ramCap = Number(last?.ram_total_gb || h.ram_total_gb || 51);
  const startMs = Number(b.started_at || first?.ts || 0);
  const endMs = Number(b.finished_at || b.updated_at || last?.ts || 0);
  const elapsedS = Number(sm.elapsed_s) > 0
    ? Number(sm.elapsed_s)
    : startMs && endMs && endMs >= startMs
      ? (endMs - startMs) / 1000
      : samples.length * 0.5;
  const cuPerHr = resolveCuPerHr(sm, { ...h, run_id: b.run_id }, 0.26);
  const estCu = cuPerHr === 0 ? 0 : sm.cu_consumed != null ? Number(sm.cu_consumed) : (elapsedS / 3600) * cuPerHr;
  const estUsd = cuPerHr === 0 ? 0 : sm.usd_consumed != null ? Number(sm.usd_consumed) : estCu * 0.1;

  const cpus = [];
  const rams = [];
  const loads = [];
  const disks = [];
  const nets = [];
  let sumCpu = 0;
  let sumRam = 0;
  let sumLoad = 0;
  let satCnt = 0;
  let totalDiskMb = 0;
  let totalNetMb = 0;
  let peakDiskR = 0;
  let peakDiskW = 0;
  let phSat = 0;
  let phPart = 0;
  let phIo = 0;
  let phIdle = 0;

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const dtS = i > 0 && s.ts && samples[i - 1].ts
      ? Math.min(5, Math.max(0.1, (s.ts - samples[i - 1].ts) / 1000))
      : 0.5;
    const c = Number(s.cpu_pct || 0);
    const r = Number(s.ram_used_gb || 0);
    const l = Number(s.load1 || 0);
    const dr = Number(s.disk_r_mbs || 0);
    const dw = Number(s.disk_w_mbs || 0);
    const nr = Number(s.net_rx_mbs || 0);
    const nt = Number(s.net_tx_mbs || 0);
    const dTot = dr + dw;
    const nTot = nr + nt;
    cpus.push(c);
    rams.push(r);
    loads.push(l);
    disks.push(dTot);
    nets.push(nTot);
    sumCpu += c;
    sumRam += r;
    sumLoad += l;
    if (c >= 80) satCnt++;
    if (dr > peakDiskR) peakDiskR = dr;
    if (dw > peakDiskW) peakDiskW = dw;
    totalDiskMb += dTot * dtS;
    totalNetMb += nTot * dtS;
    if (c >= 70) phSat++;
    else if (c >= 15) phPart++;
    else if (dTot + nTot >= 5) phIo++;
    else phIdle++;
  }

  const n = samples.length;
  const pctStep = n > 2000 ? Math.ceil(n / 2000) : 1;
  const sampleSub = (arr) => {
    if (pctStep === 1) return [...arr].sort((a, z) => a - z);
    const out = [];
    for (let i = 0; i < arr.length; i += pctStep) out.push(arr[i]);
    return out.sort((a, z) => a - z);
  };
  let peakCpu = 0;
  let peakRam = 0;
  let peakLoad = 0;
  let peakDisk = 0;
  let peakNet = 0;
  for (let i = 0; i < n; i++) {
    if (cpus[i] > peakCpu) peakCpu = cpus[i];
    if (rams[i] > peakRam) peakRam = rams[i];
    if (loads[i] > peakLoad) peakLoad = loads[i];
    if (disks[i] > peakDisk) peakDisk = disks[i];
    if (nets[i] > peakNet) peakNet = nets[i];
  }
  const sCpu = sampleSub(cpus);
  const sRam = sampleSub(rams);
  const sLoad = sampleSub(loads);
  const sDisk = sampleSub(disks);
  const sNet = sampleSub(nets);

  const avgCpu = n ? sumCpu / n : 0;
  const avgRam = n ? sumRam / n : 0;
  const satPct = n ? (100 * satCnt) / n : 0;
  const peakRamPct = ramCap > 0 ? (100 * peakRam) / ramCap : 0;

  // RAM growth slope (MB/min) across trailing window (up to last 60 samples)
  let ramSlopeMbPerMin = 0;
  if (n >= 4) {
    const winStart = Math.max(0, n - 60);
    const s0 = samples[winStart];
    const s1 = samples[n - 1];
    const dtMin = ((Number(s1.ts || 0) - Number(s0.ts || 0)) || (n - 1 - winStart) * 500) / 60000;
    if (dtMin > 0.02) {
      ramSlopeMbPerMin = ((Number(s1.ram_used_gb || 0) - Number(s0.ram_used_gb || 0)) * 1024) / dtMin;
    }
  }

  const effCoresAvg = (avgCpu / 100) * cores;
  const effCoresPeak = (peakCpu / 100) * cores;
  const phases = n
    ? {
        saturated: Math.round((100 * phSat) / n),
        partial: Math.round((100 * phPart) / n),
        io: Math.round((100 * phIo) / n),
        idle: Math.max(0, 100 - Math.round((100 * phSat) / n) - Math.round((100 * phPart) / n) - Math.round((100 * phIo) / n)),
      }
    : { saturated: 0, partial: 0, io: 0, idle: 100 };

  let diagnosis;
  if (!n) {
    diagnosis = {
      code: 'NO_SAMPLES',
      label: 'AWAITING TELEMETRY',
      tone: 'pill-muted',
      detail: 'No 500ms utilization samples recorded for this run yet.',
    };
  } else if (peakRamPct >= 88) {
    diagnosis = {
      code: 'OOM_RISK',
      label: 'MEMORY PRESSURE',
      tone: 'c-ax',
      detail: `Peak RAM ${peakRam.toFixed(1)}/${ramCap.toFixed(0)} GB (${Math.round(peakRamPct)}%) leaves only ${Math.max(0, ramCap - peakRam).toFixed(1)} GB headroom — watch for Lean elaboration OOM.`,
    };
  } else if (avgCpu >= 70 || satPct >= 40) {
    diagnosis = {
      code: 'CPU_SATURATED',
      label: 'PARALLEL CPU-BOUND',
      tone: 'c-live',
      detail: `Sustaining ${effCoresAvg.toFixed(1)}/${cores} effective cores (${avgCpu.toFixed(0)}% avg, ${Math.round(satPct)}% ≥80% CPU) — Lake parallel workers are saturating the VM.`,
    };
  } else if (totalDiskMb + totalNetMb >= 250 && avgCpu < 45) {
    diagnosis = {
      code: 'IO_CACHE_BOUND',
      label: 'CACHE / IO PHASE',
      tone: 'c-sorry',
      detail: `${totalDiskMb >= 1024 ? `${(totalDiskMb / 1024).toFixed(2)} GB` : `${totalDiskMb.toFixed(0)} MB`} disk + ${totalNetMb.toFixed(0)} MB net moved while CPU averaged ${avgCpu.toFixed(0)}% — Mathlib .olean cache sync or unpack dominates.`,
    };
  } else if (elapsedS > 0 && elapsedS <= 30 && avgCpu >= 18) {
    diagnosis = {
      code: 'RAPID_ITER',
      label: 'RAPID EDIT-COMPILE',
      tone: 'c-pure',
      detail: `Short ${elapsedS.toFixed(1)}s incremental check (${effCoresAvg.toFixed(1)}/${cores} eff. cores, ${peakRam.toFixed(1)} GB peak RAM) — warm .olean cache hit.`,
    };
  } else if (cores >= 4 && avgCpu >= 8 && avgCpu <= 28 && peakCpu <= 58) {
    diagnosis = {
      code: 'SERIAL_TAIL',
      label: 'SINGLE-CORE SERIAL TAIL',
      tone: 'c-sorry',
      detail: `Averaging ~${effCoresAvg.toFixed(1)}/${cores} effective cores (${avgCpu.toFixed(0)}% CPU) — single heavy Lean file or Lake dependency gate serializing the build DAG.`,
    };
  } else if (avgCpu > 28) {
    diagnosis = {
      code: 'MODERATE_PARALLEL',
      label: 'PARTIAL PARALLELISM',
      tone: 'c-pure',
      detail: `Using ${effCoresAvg.toFixed(1)}/${cores} effective cores avg (burst ${effCoresPeak.toFixed(1)}/${cores}c · peak load ${peakLoad.toFixed(2)}).`,
    };
  } else {
    diagnosis = {
      code: 'LOW_UTIL',
      label: 'LOW UTILIZATION',
      tone: 'pill-muted',
      detail: `Light compute load (${avgCpu.toFixed(0)}% CPU · ${peakRam.toFixed(1)} GB peak RAM) — setup, startup, or post-build idle window.`,
    };
  }

  const rawTargets = String(b.target || '')
    .split(/\s*\+\s*|\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const isRootMod = (mn) => rawTargets.some((tg) => mn === tg || mn.endsWith(`.${tg}`));

  let modsOk = 0;
  let modsFail = 0;
  const modItems = [];
  const nsMap = new Map();
  let totalModMs = 0;
  for (const m of mods) {
    if (!m?.module) continue;
    if (m.status === 'failed') modsFail++;
    else modsOk++;
    const wallMs = Number(m.elapsed_ms || 0) || (Number(m.elab_ms || 0) + Number(m.kernel_ms || 0));
    totalModMs += wallMs;
    const parts = String(m.module).split('.');
    const shortName = parts.length > 2 ? `${parts[parts.length - 2]}.${parts[parts.length - 1]}` : m.module;
    const ns = parts.length >= 2 ? `${parts[0]}.${parts[1]}` : parts[0];
    modItems.push({
      module: m.module,
      shortName,
      wallMs,
      elabMs: Number(m.elab_ms || 0),
      kernelMs: Number(m.kernel_ms || 0),
      heartbeats: Number(m.heartbeats || 0),
      status: m.status || 'ok',
      isRoot: isRootMod(m.module),
    });
    const curNs = nsMap.get(ns) || { ns, count: 0, ok: 0, fail: 0, totalMs: 0 };
    curNs.count++;
    if (m.status === 'failed') curNs.fail++;
    else curNs.ok++;
    curNs.totalMs += wallMs;
    nsMap.set(ns, curNs);
  }
  modItems.sort((a, z) => z.wallMs - a.wallMs || a.module.localeCompare(z.module));
  const paretoDenom = totalModMs > 0 ? totalModMs : Math.max(1, modItems.length);
  const pareto = modItems.slice(0, 8).map((x) => ({
    ...x,
    sharePct: totalModMs > 0 ? (100 * x.wallMs) / paretoDenom : (100 / paretoDenom),
  }));
  const namespaces = [...nsMap.values()]
    .sort((a, z) => z.totalMs - a.totalMs || z.count - a.count)
    .slice(0, 6)
    .map((x) => ({
      ...x,
      sharePct: totalModMs > 0 ? (100 * x.totalMs) / totalModMs : (mods.length ? (100 * x.count) / mods.length : 0),
    }));

  const modsTotal = modsOk + modsFail;
  const modsPerMin = elapsedS > 2 && modsTotal > 0 ? modsTotal / (elapsedS / 60) : 0;
  const cpuSecTotal = (avgCpu / 100) * cores * elapsedS;
  const cpuSecPerMod = modsTotal > 0 ? cpuSecTotal / modsTotal : 0;
  const centsPerMod = modsTotal > 0 ? (estUsd * 100) / modsTotal : 0;
  const cuPer100Mods = modsTotal > 0 ? (estCu * 100) / modsTotal : 0;

  const mach = classifyMachineSpec({ ...h, run_id: b.run_id });
  let tierAdvice;
  if (mach.kind === 'workstation' || cuPerHr === 0) {
    const accelNote = h.accelerator && !/^none/i.test(String(h.accelerator)) ? ` + ${h.accelerator}` : '';
    tierAdvice = `Local Workstation (0 CU/hr · $0.00 cloud cost) — native NVMe + ${cores} local cores${accelNote}; zero Colab CU burn.`;
  } else if (peakRam > 12.7) {
    tierAdvice = `High-RAM essential — peak ${peakRam.toFixed(1)} GB exceeds standard 12.7 GB Colab VM; ${cuPerHr} CU/hr optimal for symbolic Lean 4.`;
  } else if (mach.kind === 'cpu') {
    tierAdvice = `CPU High-RAM (${cuPerHr} CU/hr · $${(cuPerHr * 0.1).toFixed(3)}/hr) optimal — Lean kernel is CPU+RAM bound (saves ~45× vs A100/H100).`;
  } else {
    tierAdvice = `${mach.shortKind} accelerator active (${cuPerHr} CU/hr) — confirm GPU/TPU kernels are utilized vs CPU High-RAM (0.26 CU/hr).`;
  }

  return {
    cores,
    sampleCount: n,
    elapsedS,
    cpu: {
      avg: avgCpu,
      p50: calcQuantile(sCpu, 0.5),
      p90: calcQuantile(sCpu, 0.9),
      p99: calcQuantile(sCpu, 0.99),
      peak: peakCpu,
      satPct,
      effCoresAvg,
      effCoresPeak,
    },
    ram: {
      avg: avgRam,
      p50: calcQuantile(sRam, 0.5),
      p90: calcQuantile(sRam, 0.9),
      p99: calcQuantile(sRam, 0.99),
      peak: peakRam,
      cap: ramCap,
      peakPct: peakRamPct,
      headroomGb: Math.max(0, ramCap - peakRam),
      slopeMbPerMin: ramSlopeMbPerMin,
    },
    load: {
      avg: n ? sumLoad / n : 0,
      p50: calcQuantile(sLoad, 0.5),
      p90: calcQuantile(sLoad, 0.9),
      peak: peakLoad,
      loadPerCorePeak: peakLoad / cores,
    },
    disk: {
      totalMb: totalDiskMb,
      p90Mbs: calcQuantile(sDisk, 0.9),
      peakMbs: peakDisk,
      readPeak: peakDiskR,
      writePeak: peakDiskW,
    },
    net: {
      totalMb: totalNetMb,
      p90Mbs: calcQuantile(sNet, 0.9),
      peakMbs: peakNet,
    },
    phases,
    diagnosis,
    economics: {
      cuPerHr,
      estCu,
      estUsd,
      modsTotal,
      modsOk,
      modsFail,
      modsPerMin,
      modsPerHr: modsPerMin * 60,
      cpuSecPerMod,
      centsPerMod,
      cuPer100Mods,
      tierAdvice,
    },
    pareto,
    namespaces,
  };
}

export function analyzeFleetRuns(runs, statusFn) {
  const list = Array.isArray(runs) ? runs : [];
  const getSt = typeof statusFn === 'function' ? statusFn : (r) => String(r?.status || 'completed');
  let ok = 0;
  let fail = 0;
  let live = 0;
  let stalled = 0;
  let totalCu = 0;
  let totalWallS = 0;
  let totalMods = 0;
  const regMap = new Map();
  const tierMap = new Map();

  for (const r of list) {
    const st = getSt(r);
    if (st === 'running') live++;
    else if (st === 'stalled') stalled++;
    else if (st === 'failed' || st === 'error') fail++;
    else ok++;
    const elap = Number(r.elapsed_s) > 0
      ? Number(r.elapsed_s)
      : r.started_at && (r.finished_at || r.updated_at)
        ? Math.max(0, ((r.finished_at || r.updated_at) - r.started_at) / 1000)
        : 0;
    totalWallS += elap;
    const cuRate = resolveCuPerHr(r, r, 0.26);
    const cu = cuRate === 0 ? 0 : Number(r.cu_consumed) > 0 ? Number(r.cu_consumed) : (elap / 3600) * cuRate;
    totalCu += cu;
    totalMods += Number(r.module_count || 0);

    const regKey = r.gcp_region || r.gcp_zone || r.edge_colo || '';
    if (regKey) {
      const cur = regMap.get(regKey) || {
        label: regKey,
        gcp_region: r.gcp_region || '',
        gcp_zone: r.gcp_zone || '',
        edge_colo: r.edge_colo || '',
        country: r.country || '',
        count: 0,
      };
      cur.count++;
      regMap.set(regKey, cur);
    }
    const tierKey = r.machine_type || r.runtime_tier || '';
    if (tierKey) tierMap.set(tierKey, (tierMap.get(tierKey) || 0) + 1);
  }

  const finished = ok + fail;
  const passRatePct = finished > 0 ? (100 * ok) / finished : 0;
  const timeline = [...list]
    .slice(0, 50)
    .reverse()
    .map((r) => {
      const st = getSt(r);
      const elap = Number(r.elapsed_s) > 0
        ? Number(r.elapsed_s)
        : r.started_at && (r.finished_at || r.updated_at)
          ? Math.max(0, ((r.finished_at || r.updated_at) - r.started_at) / 1000)
          : 0;
      return {
        run_id: r.run_id,
        status: st,
        elapsedS: elap,
        mods: Number(r.module_count || 0),
        cpu: r.last_cpu_pct,
        ram: r.last_ram_used_gb,
        target: r.target || '',
        started_at: r.started_at || 0,
      };
    });

  return {
    total: list.length,
    ok,
    fail,
    live,
    stalled,
    passRatePct,
    totalCu,
    totalUsd: totalCu * 0.1,
    totalWallS,
    avgWallS: list.length ? totalWallS / list.length : 0,
    totalMods,
    regions: [...regMap.values()].sort((a, z) => z.count - a.count),
    tiers: [...tierMap.entries()].sort((a, z) => z[1] - a[1]),
    timeline,
  };
}

export function findSampleAtFrac(samples, frac) {
  const list = Array.isArray(samples) ? samples : [];
  const n = list.length;
  if (!n) return null;
  const f = Math.max(0, Math.min(1, Number(frac) || 0));
  const firstTs = Number(list[0]?.ts || 0);
  const lastTs = Number(list[n - 1]?.ts || 0);
  if (firstTs > 0 && lastTs > firstTs) {
    const targetTs = firstTs + f * (lastTs - firstTs);
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (Number(list[mid]?.ts || 0) < targetTs) lo = mid + 1;
      else hi = mid;
    }
    let idx = lo;
    if (idx > 0 && Math.abs(Number(list[idx - 1]?.ts || 0) - targetTs) < Math.abs(Number(list[idx]?.ts || 0) - targetTs)) {
      idx = idx - 1;
    }
    const smp = list[idx];
    const sTs = Number(smp?.ts || targetTs);
    return {
      sample: smp,
      index: idx,
      xFrac: Math.max(0, Math.min(1, (sTs - firstTs) / (lastTs - firstTs))),
      ts: sTs,
      offsetS: Math.max(0, (sTs - firstTs) / 1000),
    };
  }
  const idx = Math.round(f * (n - 1));
  return { sample: list[idx], index: idx, xFrac: n > 1 ? idx / (n - 1) : 0, ts: Number(list[idx]?.ts || 0), offsetS: 0 };
}

const DAY_SEP_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function localDayKey(tsMs) {
  if (!tsMs) return '';
  const d = new Date(tsMs);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function fmtDaySepLabel(tsMs, nowMs = Date.now()) {
  const d = new Date(tsMs || nowMs);
  const now = new Date(nowMs);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const itemStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((todayStart - itemStart) / 86_400_000);
  const datePart = `${DAY_SEP_MONTHS[d.getMonth()] || ''} ${d.getDate()}`.trim();
  if (diffDays === 0) return `TODAY · ${datePart}`;
  if (diffDays === 1) return `YESTERDAY · ${datePart}`;
  return d.getFullYear() === now.getFullYear() ? datePart : `${datePart}, ${d.getFullYear()}`;
}

export function fmtCompactLiveTs(tsMs, nowMs = Date.now()) {
  const d = new Date(tsMs || nowMs);
  const now = new Date(nowMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return `${hh}:${mm}:${ss}`;
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return `${mo}-${da} ${hh}:${mm}:${ss}`;
}

function leanFileToModule(relPath) {
  const clean = String(relPath || '').trim().replace(/^\.\//, '').replace(/\.lean$/i, '');
  if (!clean) return '';
  return clean.replace(/\//g, '.');
}

export function parseProofReceipt(text, effSub) {
  if (
    effSub !== SUB_BUILT &&
    effSub !== SUB_AXIOM &&
    effSub !== SUB_LEAN &&
    effSub !== SUB_STATUS &&
    effSub !== SUB_TOOL
  ) {
    return null;
  }
  const raw = String(text || '').trim();
  if (!raw) return null;

  // Silicon GDSII tapeout signoff (can arrive via SUB_TOOL, SUB_AXIOM, SUB_BUILT, SUB_LEAN, or SUB_STATUS)
  const mGdsii = /^SKY130A\s+LibreLane\s+GDSII\s+PASS:\s*(\S+)\s*(.*)$/i.exec(raw);
  if (mGdsii) {
    const topCell = mGdsii[1];
    const rest = mGdsii[2] || '';
    const dim = (rest.match(/(\d+(?:\.\d+)?x\d+(?:\.\d+)?\s*um)/i) || [])[1] || '';
    const cells = (rest.match(/(\d+)\s+placed\s+cells/i) || [])[1] || '';
    const nets = (rest.match(/(\d+)\s+nets/i) || [])[1] || '';
    const bits = [dim ? dim.replace(/x/i, '×').replace(/\s*um/i, ' μm') : '', cells ? `${cells} cells` : '', nets ? `${nets} nets` : ''].filter(Boolean);
    return {
      kind: 'gdsii_pass',
      code: 'GDSII',
      icon: 'chip',
      tone: 'pr-qed',
      isCleanProof: true,
      headline: topCell,
      pill: bits.join(' · ') || rest.slice(0, 72),
      raw,
    };
  }
  if (effSub === SUB_TOOL) return null;

  if (effSub === SUB_BUILT) {
    const hasWarn = raw.startsWith('⚠');
    const clean = raw.replace(/^[✔✓⚠]\s*/, '').trim();
    const mMod = /^(?:\[(\d+)\/(\d+)\]\s*)?Built\s+([A-Za-z0-9_.]+)(?::([A-Za-z0-9_.:-]+))?(?:\s*\(([^)]+)\))?/.exec(clean);
    if (mMod) {
      const done = mMod[1] ? Number(mMod[1]) : 0;
      const total = mMod[2] ? Number(mMod[2]) : 0;
      const rawTarget = mMod[3];
      const facet = mMod[4] || '';
      const mod = rawTarget.toLowerCase() === 'cache' ? 'Cache.Main' : rawTarget;
      const dur = mMod[5] || '';
      const segs = mod.split('.');
      const leaf = rawTarget.toLowerCase() === 'cache' ? 'cache' : (segs[segs.length - 1] || mod);
      return {
        kind: 'built_mod',
        code: hasWarn ? 'BUILT' : facet ? 'BUILT' : 'PROVED',
        icon: hasWarn ? 'warn' : facet ? 'built' : 'qed',
        tone: hasWarn ? 'pr-warn' : 'pr-qed',
        isCleanProof: !hasWarn,
        mod,
        leaf,
        facet,
        dur,
        done,
        total,
        raw,
      };
    }
    const mDone = /^Build completed successfully(?:\s*\((\d+)\s+jobs?\))?/i.exec(clean);
    if (mDone) {
      const jobs = mDone[1] ? Number(mDone[1]) : 0;
      return {
        kind: 'build_complete',
        code: 'PROVED',
        icon: 'qed',
        tone: 'pr-qed',
        isCleanProof: true,
        headline: 'Build completed',
        jobs,
        raw,
      };
    }
  }

  if (effSub === SUB_AXIOM) {
    const mAx = /depends on axioms:\s*\[([^\]]*)\]/i.exec(raw);
    if (mAx) {
      const axioms = mAx[1].split(',').map((a) => a.trim()).filter(Boolean);
      const hasCustom = axioms.some((a) => !PURE_STANDARD_AXIOMS.has(a));
      const hasSorryAx = axioms.some((a) => /sorryax/i.test(a));
      return {
        kind: 'axiom_check',
        code: hasSorryAx ? 'SORRYAX' : hasCustom ? 'AXIOM' : 'PURE',
        icon: hasCustom || hasSorryAx ? 'warn' : 'qed',
        tone: hasCustom || hasSorryAx ? 'pr-warn' : 'pr-qed',
        isCleanProof: !hasCustom && !hasSorryAx,
        axioms,
        headline: raw.split('depends on axioms:')[0].trim().replace(/['`"]/g, ''),
        raw,
      };
    }
    const mZeroAx = /(.+?)\s+does not depend on any axioms/i.exec(raw);
    if (mZeroAx) {
      return {
        kind: 'axiom_check',
        code: 'PURE',
        icon: 'qed',
        tone: 'pr-qed',
        isCleanProof: true,
        axioms: [],
        headline: mZeroAx[1].trim().replace(/['`"]/g, ''),
        raw,
      };
    }
    if (/uncached\s+(?:pass|audit)/i.test(raw)) {
      return {
        kind: 'uncached_pass',
        code: 'VERIFIED',
        icon: 'qed',
        tone: 'pr-qed',
        isCleanProof: true,
        headline: raw,
        raw,
      };
    }
    return null;
  }

  if (effSub === SUB_BUILT || effSub === SUB_LEAN) {
    // Lean OS: [PROVED] superopt_csrrwi_warl (12 insns, 48 B): ... (-29.4% size, ...) [32586.6ms]
    const mOsProved = /^\[PROVED\]\s+([^\s(]+)\s*\(([^)]+)\):\s*(.+)$/i.exec(raw);
    if (mOsProved) {
      const cand = mOsProved[1];
      const stats = mOsProved[2].replace(/\s*insns?/i, 'i').replace(/\s+B\b/, 'B').replace(/,\s*/, ' · ');
      const rest = mOsProved[3];
      const pct = (rest.match(/-\d+(?:\.\d+)?%\s*(?:size|cyc(?:les)?)/i) || [])[0] || '';
      const rawMs = (rest.match(/\[(\d+(?:\.\d+)?\s*ms)\]/) || [])[1] || '';
      const dur = fmtCompactDurMs(rawMs);
      const summary = rest.replace(/\s*\[\d+(?:\.\d+)?\s*ms\]\s*$/, '').trim();
      return {
        kind: 'lean_os_proved',
        code: 'PROVED',
        icon: 'qed',
        tone: 'pr-qed',
        isCleanProof: true,
        isSuperoptWin: /superopt/i.test(cand),
        headline: cand,
        stats,
        dur,
        summary,
        compactPill: [stats, pct].filter(Boolean).join(' · '),
        pill: [stats, pct, dur].filter(Boolean).join(' · '),
        raw,
      };
    }
    // Silicon SoC: PhysProof-SoC v0.2.0 PASS: 48/48 kernel theorems, 11/11 HW mutants killed, soc.wasm 16578 B.
    const mSocPass = /^PhysProof-SoC\s+(v[0-9.]+)\s+PASS:\s*(.+)$/i.exec(raw);
    if (mSocPass) {
      const thms = (mSocPass[2].match(/(\d+\/\d+)\s+kernel\s+theorems?/i) || [])[1];
      const muts = (mSocPass[2].match(/(\d+\/\d+)\s+HW\s+mutants/i) || [])[1];
      const wasmB = (mSocPass[2].match(/soc\.wasm\s+(\d+)\s*B/i) || [])[1];
      const bits = [thms ? `${thms} thms` : '', muts ? `${muts} mut` : '', wasmB ? `${(Number(wasmB) / 1024).toFixed(1)}KB` : ''].filter(Boolean);
      return {
        kind: 'soc_pass',
        code: 'PASS',
        icon: 'qed',
        tone: 'pr-qed',
        isCleanProof: true,
        headline: `SoC ${mSocPass[1]}`,
        pill: bits.join(' · ') || mSocPass[2].slice(0, 60),
        raw,
      };
    }
    // Manifest sync (SoC & Lean OS): manifest_updated <path> · ...
    const mMan = /^manifest_updated\s+(\S+)\s*·\s*(.+)$/i.exec(raw);
    if (mMan) {
      const concise = mMan[2].replace(/kernel thms/i, 'thms').replace(/mutants killed/i, 'mut');
      const targetLeaf = mMan[1].split('/').pop() || mMan[1];
      return {
        kind: 'manifest',
        code: 'SYNC',
        icon: 'check',
        tone: 'pr-qed',
        isCleanProof: true,
        headline: 'manifest',
        targetLeaf,
        summary: concise,
        pill: targetLeaf && !concise.includes(targetLeaf) ? `${targetLeaf} · ${concise}` : concise,
        raw,
      };
    }
    // Lean OS BootProof green summary
    const mBootGreen = /^([A-Za-z0-9_.]+)\s+green\s*\(([^)]+)\):\s*(.+)$/i.exec(raw);
    if (mBootGreen) {
      const mod = mBootGreen[1];
      const segs = mod.split('.');
      return {
        kind: 'colab_complete',
        code: 'PROVED',
        icon: 'qed',
        tone: 'pr-qed',
        isCleanProof: true,
        mod,
        leaf: segs[segs.length - 1] || mod,
        headline: segs[segs.length - 1] || mod,
        pill: mBootGreen[3].slice(0, 96),
        raw,
      };
    }
    return null;
  }

  // SUB_STATUS: Superopt loop / Stage-N superopt complete
  const mSupDone = /^(?:Stage-(\d+)\s+)?Superopt(?:\s+loop)?\s+complete:\s*(.+)$/i.exec(raw);
  if (mSupDone) {
    const concise = mSupDone[2].replace(/\s*insns?/gi, 'i').replace(/superopt\s+/i, '').replace(/baseline\s+/i, 'base ');
    const pcts = concise.match(/-\d+(?:\.\d+)?%\s*(?:size|cyc)/gi) || [];
    const zeroS = /\b0\s+sorry\b/i.test(concise) ? '0 sorry' : '';
    return {
      kind: 'superopt_done',
      code: 'PROVED',
      icon: 'qed',
      tone: 'pr-qed',
      isCleanProof: true,
      isSuperoptWin: true,
      headline: mSupDone[1] ? `Stage-${mSupDone[1]} Superopt` : 'Superopt',
      compactPill: [...pcts.slice(0, 2), zeroS].filter(Boolean).join(' · '),
      summary: concise,
      pill: concise,
      raw,
    };
  }

  // SUB_STATUS: Colab build completed (Target) in 12.7s · 0.00091 CU ... · exit=0
  const mColabDone = /^Colab build completed(?:\s*\(([^)]+)\))?\s+in\s+([0-9.]+s)(.*)$/i.exec(raw);
  if (mColabDone) {
    const rawTgts = mColabDone[1] ? mColabDone[1].split('+').map((s) => s.trim()).filter(Boolean) : [];
    const singleMod = rawTgts.length === 1 ? rawTgts[0] : '';
    const dur = mColabDone[2];
    const cu = (mColabDone[3].match(/([0-9.]+\s*CU)/i) || [])[1] || '';
    const segs = singleMod ? singleMod.split('.') : [];
    const leaf = segs.length ? segs[segs.length - 1] : rawTgts.length > 1 ? `${rawTgts.length} targets` : 'Colab build';
    return {
      kind: singleMod ? 'colab_complete' : 'build_complete',
      code: 'BUILT',
      icon: 'built',
      tone: 'pr-qed',
      isCleanProof: true,
      mod: singleMod,
      leaf,
      headline: singleMod ? leaf : `Colab build · ${leaf}`,
      pill: [dur, cu].filter(Boolean).join(' · '),
      jobs: 0,
      raw,
    };
  }
  return null;
}

export function parseFaultEvent(text, effSub, fallbackMod = '') {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const low = raw.toLowerCase();
  const isColabFail = effSub === SUB_STATUS && /^colab build failed/i.test(raw);
  const isOsRejected = effSub === SUB_STATUS && /^\[REJECTED\]\s+/i.test(raw);
  const isTargetFailBullet = effSub === SUB_LEAN && /^-\s+(PhysProof[A-Za-z0-9_.]*)$/.test(raw);
  if (effSub !== SUB_ERROR && effSub !== SUB_SORRY && !isColabFail && !isOsRejected && !isTargetFailBullet) return null;

  let filePath = '';
  let fileLeaf = '';
  let modPath = fallbackMod || '';
  let line = 0;
  let col = 0;
  let msg = raw;

  const mLoc = /^(?:error|warning):\s*([A-Za-z0-9_./-]+\.lean):(\d+)(?::(\d+))?:\s*(.+)$/s.exec(raw) ||
    /^([A-Za-z0-9_./-]+\.lean):(\d+)(?::(\d+))?:\s*(?:error|warning):\s*(.+)$/s.exec(raw);
  if (mLoc) {
    filePath = mLoc[1];
    fileLeaf = filePath.split('/').pop() || filePath;
    if (!modPath) modPath = leanFileToModule(filePath);
    line = Number(mLoc[2]) || 0;
    col = Number(mLoc[3]) || 0;
    msg = mLoc[4].trim();
  } else if (isOsRejected) {
    const mRej = /^\[REJECTED\]\s+([^\s(]+)\s*\(([^)]+)\):\s*(.+)$/i.exec(raw);
    if (mRej) {
      fileLeaf = mRej[1];
      const stats = mRej[2].replace(/\s*insns?/i, 'i').replace(/\s+B\b/, 'B').replace(/,\s*/, ' · ');
      const rest = mRej[3];
      const hasCx = /counterexample/i.test(rest);
      const rawMs = (rest.match(/\[(\d+(?:\.\d+)?\s*ms)\]/) || [])[1] || '';
      const dur = fmtCompactDurMs(rawMs);
      const beforeCx = rest.split(/\s*->\s*Lean\s+kernel\s+counterexample/i)[0] || rest;
      const summary = beforeCx.replace(/\s*\[\d+(?:\.\d+)?\s*ms\]\s*$/, '').trim();
      msg = `${fileLeaf} · ${stats}${hasCx ? ' · counterexample' : ''}`;
      return {
        code: 'REJ',
        icon: 'guard',
        tone: 'fc-sorry',
        label: 'Adversarial ROM mutant rejected by Lean kernel counterexample',
        isMutant: true,
        candidate: fileLeaf,
        stats,
        dur,
        summary,
        hasCx,
        filePath: '',
        fileLeaf,
        modPath,
        line: 0,
        col: 0,
        msg,
        raw,
      };
    }
  } else if (isTargetFailBullet) {
    const mBul = /^-\s+(PhysProof[A-Za-z0-9_.]*)$/.exec(raw);
    modPath = mBul ? mBul[1] : modPath;
    fileLeaf = modPath.split('.').pop() || modPath;
    msg = `${fileLeaf} failed`;
  } else {
    const mLakeFail = /^✖\s*(?:\[(\d+)\/(\d+)\]\s*)?(Building|Ran)\s+([A-Za-z0-9_.]+)(?:\s*\(([^)]+)\))?/i.exec(raw);
    if (mLakeFail) {
      modPath = mLakeFail[4] || modPath;
      const segs = modPath.split('.');
      fileLeaf = segs[segs.length - 1] || modPath;
      msg = `${mLakeFail[3]} ${fileLeaf}${mLakeFail[5] ? ` (${mLakeFail[5]})` : ''}`;
    } else if (isColabFail) {
      const mTargets = /\(([^)]+)\)/.exec(raw);
      const targets = mTargets ? mTargets[1].split('+').map((s) => s.trim()).filter(Boolean) : [];
      const dur = (raw.match(/\bin\s+([0-9.]+s)\b/i) || [])[1] || '';
      if (targets.length === 1) {
        modPath = targets[0];
        fileLeaf = targets[0].split('.').pop() || targets[0];
        msg = `Colab build failed · ${fileLeaf}${dur ? ` (${dur})` : ''}`;
      } else {
        msg = targets.length ? `Colab build failed · ${targets.length} targets${dur ? ` (${dur})` : ''}` : raw;
      }
    } else if (/^error:\s*/i.test(raw)) {
      msg = raw.replace(/^error:\s*/i, '').trim();
    }
  }

  let spec;
  if (effSub === SUB_SORRY || /declaration uses ['`"]sorry['`"]/i.test(low)) {
    spec = { code: 'SORRY', icon: 'sorry', tone: 'fc-sorry', label: 'Open proof hole (sorry)' };
    if (/^declaration uses ['`"]sorry['`"]$/i.test(msg)) msg = 'declaration uses sorry';
  } else if (/assert_pure_kernel failed/.test(low)) {
    spec = { code: 'GUARD', icon: 'guard', tone: 'fc-err', label: 'Pure-kernel axiom guard failed' };
  } else if (/unsolved goals/.test(low)) {
    spec = { code: 'GOAL', icon: 'goal', tone: 'fc-err', label: 'Unsolved Lean goal' };
  } else if (/type mismatch|application type mismatch|failed to synthesize|has type|typeclass instance problem is stuck/.test(low)) {
    spec = { code: 'TYPE', icon: 'type', tone: 'fc-err', label: 'Type / typeclass mismatch' };
  } else if (/unknown identifier|unknown constant|unknown tactic|unknown namespace/.test(low)) {
    spec = { code: 'IDENT', icon: 'ident', tone: 'fc-err', label: 'Unknown symbol' };
  } else if (/tactic .* failed|rewrite.*failed|simp made no progress|linarith failed|omega failed|ring failed/.test(low)) {
    spec = { code: 'TACT', icon: 'tact', tone: 'fc-err', label: 'Tactic failed' };
  } else if (/deterministic timeout|maxheartbeats|maximum recursion depth|deep recursion/.test(low)) {
    spec = { code: 'TIME', icon: 'timeout', tone: 'fc-err', label: 'Timeout / heartbeat limit' };
  } else if (isColabFail || isTargetFailBullet || /^✖|build failed/.test(low)) {
    spec = { code: 'FAIL', icon: 'fail', tone: 'fc-err', label: 'Build failure' };
  } else {
    spec = { code: 'ERR', icon: 'fail', tone: 'fc-err', label: 'Lean diagnostic error' };
  }

  return {
    ...spec,
    filePath,
    fileLeaf,
    modPath,
    line,
    col,
    msg,
    raw,
  };
}

const PHASE_STAGE_MAP = {
  LEAN: { code: 'LEAN', icon: 'lean', tone: 'st-lean' },
  MUTANTS: { code: 'MUT', icon: 'mutant', tone: 'st-warn' },
  MUTANT: { code: 'MUT', icon: 'mutant', tone: 'st-warn' },
  EMIT: { code: 'EMIT', icon: 'rtl', tone: 'st-rig' },
  WASM: { code: 'WASM', icon: 'wasm', tone: 'st-sync' },
  EDA: { code: 'EDA', icon: 'chip', tone: 'st-rig' },
  RTL: { code: 'RTL', icon: 'rtl', tone: 'st-rig' },
  SIM: { code: 'SIM', icon: 'wave', tone: 'st-sync' },
  QEMU: { code: 'QEMU', icon: 'os', tone: 'st-sync' },
  AUDIT: { code: 'AUDIT', icon: 'audit', tone: 'st-rig' },
  BUILD: { code: 'BUILD', icon: 'built', tone: 'st-build' },
};

const EDA_STAGE_MAP = {
  SKY130: { code: 'ASIC', icon: 'chip', tone: 'st-rig' },
  VERILATOR: { code: 'SIM', icon: 'wave', tone: 'st-sync' },
  YOSYS: { code: 'SYN', icon: 'rtl', tone: 'st-rig' },
  ECP5: { code: 'FPGA', icon: 'chip', tone: 'st-build' },
  EDA: { code: 'EDA', icon: 'chip', tone: 'st-rig' },
};

export function parseStatusStrip(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;

  const mSync = /^Synced\s+(\d+)\s+local file\(s\)(?:,\s*(\d+)\s+deleted)?\s+to\s+Colab\s+'([^']+)'\s+@\s+([0-9a-f]+)/i.exec(raw);
  if (mSync) {
    const bits = [`${mSync[1]} file${mSync[1] === '1' ? '' : 's'}`];
    if (mSync[2] && Number(mSync[2]) > 0) bits.push(`${mSync[2]} del`);
    bits.push(`@${mSync[4].slice(0, 8)}`);
    return { code: 'SYNC', icon: 'sync', tone: 'st-sync', detail: bits.join(' · '), raw };
  }

  const mRig = /^Colab Rig(?:\s+Ready)?:\s*(.+)$/i.exec(raw);
  if (mRig) {
    const parts = mRig[1].split('·').map((s) => s.trim()).filter(Boolean);
    const tier = parts[0] || '';
    const vcpu = (mRig[1].match(/\b(\d+)\s*v?cpu\b/i) || [])[1];
    const ram = (mRig[1].match(/\b(\d+(?:\.\d+)?)\s*GB\s*RAM\b/i) || [])[1];
    const gpu = (mRig[1].match(/\b(H100|A100|L4|T4|G4|RTX PRO 6000|V6E1|TPU)\b/i) || [])[1];
    const bits = [gpu ? gpu.toUpperCase() : '', vcpu ? `${vcpu} vCPU` : '', ram ? `${Math.round(Number(ram))} GB` : '', tier].filter(Boolean);
    return { code: 'RIG', icon: 'rig', tone: 'st-rig', detail: bits.join(' · ') || mRig[1], raw };
  }

  const mStart = /^Colab build started:\s*(.+)$/i.exec(raw);
  if (mStart) {
    const targets = mStart[1].split('+').map((s) => s.trim()).filter(Boolean);
    const leaves = targets.slice(0, 3).map((t) => t.split('.').pop() || t);
    const more = targets.length > 3 ? ` +${targets.length - 3}` : '';
    const detail = targets.length > 1 ? `${targets.length} targets · ${leaves.join(', ')}${more}` : (leaves[0] || mStart[1]);
    return { code: 'BUILD', icon: 'play', tone: 'st-build', detail, raw };
  }

  const mBanner = /^===\s*Colab lake build\s+([A-Za-z0-9_.]+)(?:\s*\(CPUs=(\d+)\))?\s*===$/i.exec(raw);
  if (mBanner) {
    const leaf = mBanner[1].split('.').pop() || mBanner[1];
    return { code: 'BUILD', icon: 'play', tone: 'st-build', mod: mBanner[1], leaf, detail: `${leaf}${mBanner[2] ? ` · ${mBanner[2]} vCPU` : ''}`, raw };
  }

  const mEnvLean = /^===\s*Colab lake env lean\s+(.+?)\s*===$/i.exec(raw);
  if (mEnvLean) {
    const tokens = mEnvLean[1].trim().split(/\s+/);
    const leanArg = tokens.find((t) => /\.lean$/i.test(t)) || '';
    const flags = tokens.filter((t) => t.startsWith('-')).join(' ');
    const mod = leanArg ? leanFileToModule(leanArg) : '';
    const leaf = mod ? mod.split('.').pop() : (leanArg || mEnvLean[1]);
    return {
      code: 'LEAN',
      icon: 'lean',
      tone: 'st-lean',
      mod,
      leaf,
      detail: [flags, !mod ? leaf : ''].filter(Boolean).join(' · ') || 'lake env lean',
      raw,
    };
  }

  const mPhase = /^\[(\d+\/\d+)\s+([A-Z0-9_-]+)\]\s*(.+)$/i.exec(raw);
  if (mPhase) {
    const key = mPhase[2].toUpperCase();
    const spec = PHASE_STAGE_MAP[key] || { code: key.slice(0, 4), icon: 'play', tone: 'st-build' };
    const [sIdx, sTot] = mPhase[1].split('/').map(Number);
    const stageDesc = mPhase[3].replace(/\.{3}$/, '').trim();
    return {
      code: spec.code,
      icon: spec.icon,
      tone: spec.tone,
      stageIdx: sIdx || 0,
      stageTot: sTot || 0,
      stageFrac: mPhase[1],
      stageDesc,
      detail: `${mPhase[1]} · ${stageDesc}`,
      raw,
    };
  }

  const mEda = /^\[(SKY130|ECP5|YOSYS|VERILATOR|EDA)\]\s*(.+)$/i.exec(raw);
  if (mEda) {
    const key = mEda[1].toUpperCase();
    const spec = EDA_STAGE_MAP[key] || { code: key.slice(0, 4), icon: 'chip', tone: 'st-rig' };
    return { code: spec.code, icon: spec.icon, tone: spec.tone, detail: `${key} · ${mEda[2].replace(/\.{3}$/, '')}`, raw };
  }

  const mLabTag = /^\[([A-Z0-9_ +.-]{2,28})\]\s*(.+)$/i.exec(raw);
  if (mLabTag && !/^(PROVED|REJECTED|DISPATCH)/i.test(mLabTag[1])) {
    const rawTag = mLabTag[1].trim().toUpperCase();
    const mGwTag = /\b(GW\d+)\b/.exec(rawTag);
    if (mGwTag) {
      return { code: mGwTag[1], icon: 'gate', tone: 'st-build', detail: `${rawTag} · ${mLabTag[2]}`, raw };
    }
    const rawFirst = rawTag.split(/\s+/)[0].replace(/-LAB$/i, '');
    const shortFirst = /\d|-|\+/.test(rawFirst) ? rawFirst.slice(0, 8) : rawFirst.length <= 6 ? rawFirst : '';
    if (/\b(DONE|COMPLETE|PASS)\b/.test(rawTag)) {
      return { code: shortFirst || 'DONE', icon: 'check', tone: 'st-build', detail: `${rawTag} · ${mLabTag[2]}`, raw };
    }
    if (/\bLIVE\b/.test(rawTag)) {
      return { code: shortFirst || 'LIVE', icon: 'attach', tone: 'st-attach', detail: `${rawTag} · ${mLabTag[2]}`, raw };
    }
    return { code: shortFirst || rawFirst.slice(0, 5), icon: 'lab', tone: 'st-lab', detail: mLabTag[2], raw };
  }

  const mSuperStart = /^Starting lean-os autonomous\s+(?:[a-z0-9_&]+\s+)*superoptimization loop\s*\(([^)]+)\)/i.exec(raw);
  if (mSuperStart) {
    return { code: 'OPT', icon: 'opt', tone: 'st-build', detail: mSuperStart[1], raw };
  }

  const mStageGreen = /^(Stage-\d+)\s+(.+)$/i.exec(raw);
  if (mStageGreen && /\b(?:green|verified|pass)/i.test(raw)) {
    return { code: mStageGreen[1].toUpperCase(), icon: 'check', tone: 'st-build', detail: mStageGreen[2], raw };
  }

  if (/^Live proof session trace attached/i.test(raw)) {
    const mParen = /\(([^)]+)\)/.exec(raw);
    const detail = mParen ? `Trace attached · ${mParen[1].replace(/,\s*/g, ' · ')}` : 'Trace attached';
    return { code: 'LIVE', icon: 'attach', tone: 'st-attach', detail, raw };
  }

  if (/^Live proof session trace detached/i.test(raw)) {
    return { code: 'IDLE', icon: 'detach', tone: 'st-detach', detail: 'Trace detached', raw };
  }

  const mConn = /^(?:Connected to|Parallel live feed online:)\s*(.+)$/i.exec(raw);
  if (mConn) {
    return { code: 'CONN', icon: 'attach', tone: 'st-sync', detail: mConn[1], raw };
  }

  const mExit = /^command exited with code\s+(-?\d+)/i.exec(raw);
  if (mExit) {
    const rc = Number(mExit[1]);
    return {
      code: `EXIT ${rc}`,
      icon: rc === 0 ? 'check' : 'fail',
      tone: rc === 0 ? 'st-build' : 'st-fail',
      detail: rc === 0 ? 'Command completed cleanly' : `Exited with status ${rc}`,
      raw,
    };
  }

  const mGate = /^Gate\s+([A-Za-z0-9_-]+)\s+(PASSED|FAILED|PASS|FAIL)\b(.*)$/i.exec(raw);
  if (mGate) {
    const pass = /^PASS/i.test(mGate[2]);
    const rest = mGate[3].trim().replace(/^[:·-]\s*/, '');
    return {
      code: mGate[1].toUpperCase(),
      icon: pass ? 'gate' : 'fail',
      tone: pass ? 'st-build' : 'st-fail',
      detail: rest ? `${mGate[2].toUpperCase()} · ${rest}` : mGate[2].toUpperCase(),
      raw,
    };
  }

  const mCamp = /^Campaign\s+([A-Za-z0-9_-]+)\s+(.+)$/i.exec(raw);
  if (mCamp) {
    return { code: mCamp[1].toUpperCase().slice(0, 5), icon: 'campaign', tone: 'st-sync', detail: mCamp[2], raw };
  }

  const mWave = /^(?:Wave\s+(\d+)|Post-W(\d+))\s+(.+)$/i.exec(raw);
  if (mWave) {
    const wn = mWave[1] || mWave[2];
    const code = mWave[2] ? `W${wn}+` : `W${wn}`;
    return { code, icon: 'wave', tone: 'st-sync', detail: mWave[3], raw };
  }

  if (/^Blind\s+\/lean-audit\b/i.test(raw)) {
    return { code: 'AUDIT', icon: 'audit', tone: 'st-rig', detail: raw.replace(/^Blind\s+\/lean-audit\s*/i, ''), raw };
  }

  if (/\bverified in\b.*\bkernel\.wasm\b/i.test(raw)) {
    return { code: 'KERN', icon: 'axiom', tone: 'st-build', detail: raw, raw };
  }

  if (/^Some required targets logged failures:/i.test(raw)) {
    return { code: 'FAIL', icon: 'fail', tone: 'st-fail', detail: 'Target failures below', raw };
  }

  if (raw.startsWith('$ ')) {
    return { code: 'CMD', icon: 'exec', tone: 'st-cmd', detail: raw.slice(2).trim(), raw };
  }
  return null;
}

export function parseNoticeStrip(text, effSub, fallbackMod = '') {
  if (effSub !== SUB_WARN && effSub !== SUB_NOTE && effSub !== SUB_HINT && effSub !== SUB_STEP) return null;
  const raw = String(text || '').trim();
  if (!raw || raw.includes('\n')) return null;
  const low = raw.toLowerCase();

  if (effSub === SUB_WARN) {
    let filePath = '';
    let fileLeaf = '';
    let modPath = fallbackMod || '';
    let line = 0;
    let col = 0;
    let msg = raw;
    const mLoc = /^warning:\s*([A-Za-z0-9_./-]+\.lean):(\d+)(?::(\d+))?:\s*(.+)$/i.exec(raw) ||
      /^([A-Za-z0-9_./-]+\.lean):(\d+)(?::(\d+))?:\s*warning:\s*(.+)$/i.exec(raw);
    const mFileOnly = !mLoc ? /^warning:\s*([A-Za-z0-9_./-]+\.lean):\s*(.+)$/i.exec(raw) : null;
    if (mLoc) {
      filePath = mLoc[1];
      fileLeaf = filePath.split('/').pop() || filePath;
      if (!modPath) modPath = leanFileToModule(filePath);
      line = Number(mLoc[2]) || 0;
      col = Number(mLoc[3]) || 0;
      msg = mLoc[4].trim();
    } else if (mFileOnly) {
      filePath = mFileOnly[1];
      fileLeaf = filePath.split('/').pop() || filePath;
      if (!modPath) modPath = leanFileToModule(filePath);
      msg = mFileOnly[2].trim();
    } else if (/^warning:\s*/i.test(raw)) {
      msg = raw.replace(/^warning:\s*/i, '').trim();
    }
    let code = 'WARN';
    let icon = 'warn';
    if (/has been deprecated|deprecated/i.test(low)) {
      code = 'DEPR';
      icon = 'depr';
    } else if (/central dot|100 character limit|`show` tactic|linter\.style/i.test(low)) {
      code = 'STYLE';
      icon = 'style';
    } else if (/unused|unnecessary|module system|designed for use with/i.test(low)) {
      code = 'LINT';
      icon = 'lint';
    }
    return { code, icon, tone: 'nt-warn', filePath, fileLeaf, modPath, line, col, msg, raw };
  }

  if (effSub === SUB_NOTE) {
    const msg = raw.replace(/^note:\s*/i, '').trim();
    return { code: 'NOTE', icon: 'note', tone: 'nt-note', msg, raw };
  }

  if (effSub === SUB_HINT) {
    const mApply = /^\[apply\]\s*(.+)$/i.exec(raw);
    if (mApply) {
      return { code: 'APPLY', icon: 'apply', tone: 'nt-hint', isCode: true, msg: mApply[1].trim(), raw };
    }
    const msg = raw.replace(/^hint:\s*/i, '').trim();
    return { code: 'HINT', icon: 'hint', tone: 'nt-hint', msg, raw };
  }

  // SUB_STEP
  const clean = raw.replace(/^[✔✓⚠]\s*/, '').trim();
  const mJob = /^(?:\[(\d+\/\d+)\]\s*)?(Ran|Replayed|Building)\s+([A-Za-z0-9_.]+)(?::([A-Za-z0-9_.:-]+))?(?:\s*\(([^)]+)\))?(.*)$/i.exec(clean);
  if (mJob) {
    const frac = mJob[1] || '';
    const verb = mJob[2].toLowerCase();
    const mod = mJob[3];
    const facet = mJob[4] || '';
    const dur = mJob[5] || '';
    const segs = mod.split('.');
    const leaf = segs[segs.length - 1] || mod;
    const code = verb === 'replayed' ? 'REPY' : verb === 'building' ? 'BLDG' : 'RUN';
    const icon = verb === 'replayed' ? 'sync' : verb === 'building' ? 'built' : 'step';
    return {
      code,
      icon,
      tone: 'nt-step',
      modPath: mod,
      fileLeaf: leaf,
      facet,
      frac,
      dur,
      msg: [facet ? `:${facet}` : '', dur, frac].filter(Boolean).join(' · '),
      raw,
    };
  }
  if (/attempting to download|decompressed/i.test(low)) {
    return { code: 'CACH', icon: 'download', tone: 'nt-step', msg: clean, raw };
  }
  return { code: 'STEP', icon: 'step', tone: 'nt-step', msg: clean, raw };
}

const DISPATCH_TRIG_LABELS = {
  checkpoint: 'CHECKPOINT',
  build_wave: 'BUILD WAVE',
  breakthrough: 'BREAKTHROUGH',
  focus_checkpoint: 'FOCUS CHECK-IN',
  corpus_sync: 'CORPUS SYNC',
  milestone: 'MILESTONE',
  session_summary: 'SESSION SUMMARY',
  milestone_threshold: 'MILESTONE',
  epistemic_threshold: 'THRESHOLD',
};

export function parseDispatchEvent(text, fallbackMod = '') {
  const raw = String(text || '').trim();
  if (!raw || !/^\[DISPATCH(?:\|[a-z0-9_-]+)?\]/i.test(raw)) return null;
  const m = /^\[DISPATCH(?:\|([a-z0-9_-]+))?\]\s*(.+)$/is.exec(raw);
  if (!m) return null;
  const trigger = (m[1] || 'checkpoint').toLowerCase();
  const rest = m[2].trim();
  const parts = rest.split(/\s*\|\s*/).filter(Boolean);
  let module = fallbackMod || '';
  let title = '';
  let delta = '';
  let obstacle = '';
  let breakthrough = '';
  let summary = '';
  let physics = '';
  let journal = '';
  let doc = '';
  let verify = '';
  let lab = '';
  let soc = '';
  let os = '';

  const loose = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const kv = /^(title|delta|obstacle|breakthrough|summary|physics|mod|module|journal|doc|article|verify|lab|soc|os)=(.+)$/i.exec(p);
    if (kv) {
      const k = kv[1].toLowerCase();
      const v = kv[2].trim();
      if (k === 'title') title = v;
      else if (k === 'delta') delta = v;
      else if (k === 'obstacle') obstacle = v;
      else if (k === 'breakthrough') breakthrough = v;
      else if (k === 'summary') summary = v;
      else if (k === 'physics') physics = v;
      else if (k === 'mod' || k === 'module') module = v;
      else if (k === 'journal') journal = v.replace(/^#journal\/?/i, '') || 'latest';
      else if (k === 'doc' || k === 'article') doc = v;
      else if (k === 'verify') verify = v.replace(/^#verify\/?/i, '');
      else if (k === 'lab') lab = v.replace(/^#lab\/?/i, '') || 'bell';
      else if (k === 'soc') soc = v.replace(/^#soc\/?/i, '') || 'soc';
      else if (k === 'os') os = v.replace(/^#(?:os|riscv)\/?/i, '') || 'os';
    } else if (i === 0 && /^(?:PhysProof|LeanOS|ClassicalInfo|QuantumInfo|EllipticPdes)[A-Za-z0-9_.]*$/.test(p)) {
      module = p;
    } else {
      loose.push(p);
    }
  }
  if (!summary && loose.length) summary = loose.join(' · ');
  const leaf = module ? (module.split('.').pop() || module) : '';
  let docRepo = '';
  let docPath = '';
  if (doc) {
    const cIdx = doc.indexOf(':');
    if (cIdx > 0 && /^(?:physproof|system|live|forge|quantuminfo)$/i.test(doc.slice(0, cIdx))) {
      docRepo = doc.slice(0, cIdx).toLowerCase();
      docPath = doc.slice(cIdx + 1).replace(/^\/+/, '');
    } else {
      docRepo = 'physproof';
      docPath = doc.replace(/^\/+/, '');
    }
  }
  return {
    trigger,
    triggerLabel: DISPATCH_TRIG_LABELS[trigger] || trigger.replace(/_/g, ' ').toUpperCase(),
    module,
    leaf,
    title,
    delta,
    obstacle,
    breakthrough,
    summary,
    physics,
    journal,
    doc,
    docRepo,
    docPath,
    verify,
    lab,
    soc,
    os,
    raw,
  };
}

const TACTIC_FAMILY_SPECS = [
  { id: 'bv', label: 'bv_decide', cls: 'lib-tac-bv', re: /\b(?:bv_decide|native_decide|decide)\b/g, thinkRe: /\b(?:bv_decide|native_decide)\b|`decide`/g },
  { id: 'simp', label: 'simp', cls: 'lib-tac-simp', re: /\b(?:simp_all|dsimp|simp)\b/g, thinkRe: /\b(?:simp_all|dsimp|simp)\b/g },
  { id: 'alg', label: 'ring/alg', cls: 'lib-tac-alg', re: /\b(?:field_simp|norm_num|ring|abel|module)\b/g, thinkRe: /\b(?:field_simp|norm_num|ring|abel)\b|`module`/g },
  { id: 'lin', label: 'omega/lin', cls: 'lib-tac-lin', re: /\b(?:nlinarith|linarith|positivity|gcongr|omega)\b/g, thinkRe: /\b(?:nlinarith|linarith|positivity|gcongr|omega)\b/g },
  { id: 'auto', label: 'aesop/grind', cls: 'lib-tac-auto', re: /\b(?:aesop|grind|tauto)\b/g, thinkRe: /\b(?:aesop|tauto)\b|`grind`/g },
  { id: 'term', label: 'rw/exact', cls: 'lib-tac-term', re: /\b(?:refine|induction|cases|exact|apply|rw)\b/g, thinkRe: /\b(?:refine|rw)\b|`(?:induction|cases|exact|apply)`/g },
];

export function extractTacticFingerprints(events) {
  const counts = new Map();
  let total = 0;
  for (const ev of events || []) {
    if (!ev?.text) continue;
    if (ev.kind !== 'thinking' && ev.kind !== 'lean') continue;
    const txt = String(ev.text);
    const isThink = ev.kind === 'thinking';
    for (const sp of TACTIC_FAMILY_SPECS) {
      const re = isThink ? (sp.thinkRe || sp.re) : sp.re;
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(txt)) !== null) {
        counts.set(sp.id, (counts.get(sp.id) || 0) + 1);
        total++;
      }
    }
  }
  const buckets = [];
  if (total > 0) {
    for (const sp of TACTIC_FAMILY_SPECS) {
      const c = counts.get(sp.id) || 0;
      if (c > 0) {
        buckets.push({ id: sp.id, label: sp.label, cls: sp.cls, count: c, pct: Math.round((100 * c) / total) });
      }
    }
    buckets.sort((a, b) => b.count - a.count);
  }
  return { total, buckets };
}

export function computeProofYield(build, recentEvs = []) {
  const h = build?.host || {};
  const sm = build?.summary || {};
  const cuRate = Number(sm.cu_per_hr || h.cu_per_hr || 0);
  const bMods = Array.isArray(build?.modules) ? build.modules.filter((m) => m && m.status !== 'failed') : [];

  let count = bMods.length;
  let spanSec = Number(sm.elapsed_s || 0);
  const durs = [];
  for (const m of bMods) {
    if (Number(m.elapsed_ms) > 0) durs.push(Number(m.elapsed_ms) / 1000);
  }
  if (count > 1 && spanSec <= 0) {
    const tsList = bMods.map((m) => Number(m.ts) || 0).filter((t) => t > 0).sort((a, b) => a - b);
    if (tsList.length >= 2) spanSec = (tsList[tsList.length - 1] - tsList[0]) / 1000;
  }
  if (count === 0 && Array.isArray(recentEvs) && recentEvs.length) {
    const builtEvs = [];
    for (const ev of recentEvs) {
      if (!ev?.text) continue;
      const pr = parseProofReceipt(ev.text, SUB_BUILT);
      if (pr?.kind === 'built_mod') {
        builtEvs.push({ ts: Number(ev.ts) || 0, dur: pr.dur });
        const dm = /^(\d+(?:\.\d+)?)\s*(ms|s|m)$/i.exec(pr.dur || '');
        if (dm) {
          const val = Number(dm[1]);
          const u = dm[2].toLowerCase();
          durs.push(u === 'ms' ? val / 1000 : u === 'm' ? val * 60 : val);
        }
      }
    }
    count = builtEvs.length;
    if (count >= 2) {
      const tsList = builtEvs.map((x) => x.ts).filter((t) => t > 0).sort((a, b) => a - b);
      if (tsList.length >= 2) spanSec = Math.max(spanSec, (tsList[tsList.length - 1] - tsList[0]) / 1000);
    }
  }
  if (count <= 0) return null;
  const effSpan = Math.max(spanSec, durs.reduce((a, b) => a + b, 0), 1);
  const modsPerHr = (count * 3600) / effSpan;
  durs.sort((a, b) => a - b);
  const medianSec = durs.length ? durs[Math.floor(durs.length / 2)] : 0;
  const usdPerMod = cuRate > 0 && modsPerHr > 0 ? (cuRate * 0.1) / modsPerHr : 0;
  return { count, modsPerHr, medianSec, usdPerMod, cuRate };
}

function fmtShortElapsed(ms) {
  const s = Math.max(1, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m >= 10 || rem === 0 ? `${m}m` : `${m}m${String(rem).padStart(2, '0')}s`;
}

export function detectBreakthroughArcs(displayItems) {
  const arcs = new Map();
  if (!Array.isArray(displayItems) || !displayItems.length) return arcs;
  const open = new Map();
  const MAX_GAP_MS = 60 * 60 * 1000;

  const touchStruggle = (modKey, ts, count, faultCode, text = '', isMutant = false) => {
    if (!modKey) return;
    let st = open.get(modKey);
    if (st && ts > 0 && st.lastTs > 0 && ts - st.lastTs > MAX_GAP_MS) {
      st = null;
    }
    if (!st) {
      st = { attempts: 0, mutantsKilled: 0, faultCodes: new Set(), firstTs: ts || 0, lastTs: ts || 0, tactics: new Map() };
      open.set(modKey, st);
    }
    st.attempts += count;
    if (isMutant) st.mutantsKilled += count;
    if (faultCode) st.faultCodes.add(faultCode);
    if (ts > 0) {
      if (!st.firstTs || ts < st.firstTs) st.firstTs = ts;
      if (ts > st.lastTs) st.lastTs = ts;
    }
    if (text) {
      for (const sp of TACTIC_FAMILY_SPECS) {
        sp.re.lastIndex = 0;
        if (sp.re.test(text)) st.tactics.set(sp.label, (st.tactics.get(sp.label) || 0) + 1);
      }
    }
  };

  for (let i = displayItems.length - 1; i >= 0; i--) {
    const it = displayItems[i];
    if (!it || it.type === 'day_sep') continue;
    if (it.type === 'mutant_sweep') {
      const k = it.modPath || it.modLeaf || '';
      touchStruggle(k, Number(it.latestTs) || 0, it.count || 1, 'REJ', '', true);
      continue;
    }
    if (it.type === 'burst') {
      const k = it.modPath || it.fileLeaf || '';
      touchStruggle(k, Number(it.latestTs) || 0, it.count || 1, it.fault?.code || 'ERR');
      continue;
    }
    if (it.type !== 'ev' || it.inFold || !it.ev) continue;
    const ev = it.ev;
    const sub = it.sub;
    const ts = Number(ev.ts) || 0;
    const txt = String(ev.text || '');

    if (sub === SUB_ERROR || sub === SUB_SORRY || (sub === SUB_STATUS && /^\[REJECTED\]/i.test(txt))) {
      const f = parseFaultEvent(txt, sub, ev.module || '');
      const k = f?.modPath || ev.module || f?.fileLeaf || '';
      touchStruggle(k, ts, 1, f?.code || (sub === SUB_SORRY ? 'SORRY' : 'ERR'), txt, Boolean(f?.isMutant));
      continue;
    }
    if (sub === SUB_THINK && ev.module) {
      const low = txt.toLowerCase();
      if (/\b(wrong approach|backtrack|revert|discarded|retry|retrying|blocker|blocked)\b/.test(low)) {
        touchStruggle(ev.module, ts, 1, 'RETRY', txt);
      } else if (open.has(ev.module)) {
        touchStruggle(ev.module, ts, 0, '', txt);
      }
      continue;
    }
    if (sub === SUB_BUILT || sub === SUB_AXIOM || sub === SUB_LEAN) {
      const pr = parseProofReceipt(txt, sub);
      if (pr && (pr.kind === 'built_mod' || pr.kind === 'lean_os_proved' || pr.kind === 'soc_pass')) {
        const keys = [pr.mod, ev.module, pr.headline, pr.leaf].filter(Boolean);
        let hitKey = '';
        let st = null;
        for (const k of keys) {
          if (open.has(k)) { hitKey = k; st = open.get(k); break; }
        }
        if (st && st.attempts >= 2 && (ts === 0 || st.lastTs === 0 || ts - st.lastTs <= MAX_GAP_MS)) {
          const seq = Number(ev.seq) || 0;
          if (seq > 0) {
            const topTac = [...st.tactics.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t]) => t);
            const isMutantSweep = st.mutantsKilled > 0 && st.mutantsKilled === st.attempts;
            arcs.set(seq, {
              attempts: st.attempts,
              mutantsKilled: st.mutantsKilled,
              isMutantSweep,
              faultCodes: [...st.faultCodes].slice(0, 3),
              durationMs: ts > st.firstTs && st.firstTs > 0 ? ts - st.firstTs : 0,
              tactics: topTac,
            });
          }
          open.delete(hitKey);
        }
      }
    }
  }
  return arcs;
}

const GENERIC_DESC_RE = /^(?:Vendored\s+)?[A-Za-z0-9_ ()-]+\s+Lean 4 module\s+\(/;

export function resolveModuleImpact(modPath, rowByPath, siliconMap, tagsByMod) {
  if (!modPath) return null;
  const row = rowByPath?.get(modPath) || null;
  const sil = siliconMap?.get(modPath) || null;
  const ppTags = tagsByMod?.get(modPath) || [];
  let bridge = null;
  if (sil || modPath.startsWith('PhysProofSoC.') || modPath.startsWith('PhysProofSystem.') || modPath.startsWith('rtl/')) {
    bridge = {
      label: sil ? 'L6↔L2 RTL' : 'L2 SILICON',
      targetRoom: 'soc',
      view: 'soc',
      detail: sil?.block ? `${sil.block} (${sil.theorem || 'verified RTL bridge'})` : 'PhysProof-SoC Silicon Observatory',
    };
  } else if (modPath.startsWith('PhysProofOS.') || modPath.startsWith('PhysProofISA.') || modPath.startsWith('LeanOS.') || modPath.startsWith('firmware/')) {
    bridge = {
      label: 'L4↔L3 OS',
      targetRoom: 'lean-os',
      view: 'riscv',
      detail: 'Lean OS RV64GC Firmware & Stage-3 Microkernel',
    };
  }
  const blast = row ? Number(row.blast) || 0 : 0;
  const impIn = row?.impStr ? (Number(String(row.impStr).split('/')[0]) || 0) : 0;
  const depth = row ? Number(row.depth) || 0 : 0;
  const theorems = row ? Number(row.theorems) || 0 : 0;
  const rawDesc = row?.desc ? String(row.desc).trim() : '';
  const physicsNote = rawDesc && !GENERIC_DESC_RE.test(rawDesc) ? rawDesc : '';
  if (!blast && impIn < 2 && depth < 12 && !ppTags.length && !bridge && !physicsNote) return null;
  return { blast, impIn, depth, theorems, ppTags, bridge, physicsNote, isPillar: Boolean(row && (row.flags & 256)) };
}

export function splitThinkSegments(text) {
  const raw = String(text || '');
  if (!raw) return { lead: [], rest: [] };
  let splitIdx = -1;
  const maxLead = Math.min(raw.length, 170);
  for (let i = 18; i < maxLead; i++) {
    const ch = raw[i];
    if (ch === '\n') { splitIdx = i; break; }
    if ((ch === '.' || ch === '!' || ch === '?') && i + 1 < raw.length && /\s/.test(raw[i + 1])) {
      splitIdx = i + 1;
      break;
    }
  }
  const tokenize = (str) => {
    if (!str) return [];
    const out = [];
    const re = /`([^`\n]{1,64})`/g;
    let last = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
      if (m.index > last) out.push({ kind: 'text', value: str.slice(last, m.index) });
      out.push({ kind: 'code', value: m[1] });
      last = m.index + m[0].length;
    }
    if (last < str.length) out.push({ kind: 'text', value: str.slice(last) });
    return out;
  };
  if (splitIdx > 0 && splitIdx < raw.length - 4) {
    return { lead: tokenize(raw.slice(0, splitIdx)), rest: tokenize(raw.slice(splitIdx)) };
  }
  return { lead: tokenize(raw), rest: [] };
}

function appendThinkTokens(parent, tokens) {
  for (const tk of tokens) {
    if (tk.kind === 'code') {
      const code = document.createElement('code');
      code.className = 'ev-code';
      code.textContent = tk.value;
      parent.appendChild(code);
    } else {
      parent.appendChild(document.createTextNode(tk.value));
    }
  }
}

function buildThinkFragment(text, richOpts = {}) {
  const frag = document.createDocumentFragment();
  const raw = String(text || '');
  if (!raw) return frag;
  let splitIdx = -1;
  const maxLead = Math.min(raw.length, 170);
  for (let i = 18; i < maxLead; i++) {
    const ch = raw[i];
    if (ch === '\n') { splitIdx = i; break; }
    if ((ch === '.' || ch === '!' || ch === '?') && i + 1 < raw.length && /\s/.test(raw[i + 1])) {
      splitIdx = i + 1;
      break;
    }
  }
  if (splitIdx > 0 && splitIdx < raw.length - 4) {
    const leadEl = document.createElement('span');
    leadEl.className = 'ev-lead';
    appendRichLiveText(leadEl, raw.slice(0, splitIdx), { ...richOpts, maxGlossary: 3 });
    frag.appendChild(leadEl);
    appendRichLiveText(frag, raw.slice(splitIdx), { ...richOpts, maxGlossary: 4 });
  } else {
    appendRichLiveText(frag, raw, { ...richOpts, maxGlossary: 5 });
  }
  return frag;
}

function buildProofReceiptFragment(receipt, onOpenMod, { breakthrough = null, impact = null, onOpenBridge = null, richOpts = {} } = {}) {
  const frag = document.createDocumentFragment();
  const badge = document.createElement('span');
  const isBt = Boolean(breakthrough);
  badge.className = `ev-pr-badge ${isBt ? 'pr-bt' : receipt.tone}`;
  badge.title = isBt
    ? `Breakthrough after ${breakthrough.attempts} faults (${breakthrough.faultCodes.join(', ')}) · ${receipt.raw}`
    : receipt.raw;
  const code = document.createElement('span');
  code.className = 'ev-tchip-code';
  code.textContent = isBt ? 'BREAKTHROUGH' : receipt.code;
  badge.append(createToolGlyphSvg(isBt ? 'spark' : receipt.icon), code);
  frag.appendChild(badge);

  if (receipt.kind === 'built_mod' || receipt.kind === 'colab_complete') {
    const modBtn = document.createElement('button');
    modBtn.type = 'button';
    modBtn.className = 'ev-pr-mod';
    modBtn.dataset.leanMod = receipt.mod;
    modBtn.textContent = receipt.leaf;
    modBtn.title = impact?.physicsNote
      ? `${receipt.mod} · ${impact.physicsNote}`
      : `Open ${receipt.mod} in Lean 4 source viewer`;
    modBtn.addEventListener('click', () => onOpenMod?.(receipt.mod));
    frag.appendChild(modBtn);

    if (receipt.facet) {
      const fPill = document.createElement('span');
      fPill.className = 'ev-pr-facet';
      fPill.textContent = `:${receipt.facet}`;
      fPill.title = `Lake build facet :${receipt.facet} for ${receipt.mod}`;
      frag.appendChild(fPill);
    }

    if (receipt.dur || receipt.pill) {
      const dur = document.createElement('span');
      dur.className = 'ev-pr-pill';
      dur.textContent = receipt.dur || receipt.pill;
      frag.appendChild(dur);
    }
    if (isBt) {
      const arc = document.createElement('span');
      arc.className = 'ev-bt-arc';
      const fStr = breakthrough.faultCodes.length ? ` (${breakthrough.faultCodes.join('/')})` : '';
      const dStr = breakthrough.durationMs > 0 ? ` → ${fmtShortElapsed(breakthrough.durationMs)}` : '';
      arc.textContent = `${breakthrough.attempts} faults${fStr}${dStr}`;
      arc.title = breakthrough.tactics.length
        ? `Overcame ${breakthrough.attempts} diagnostics using ${breakthrough.tactics.join(', ')}`
        : `Overcame ${breakthrough.attempts} diagnostics before compiling clean`;
      frag.appendChild(arc);
    }
    if (impact?.blast > 0) {
      const bl = document.createElement('span');
      bl.className = 'ev-impact-chip ic-blast';
      bl.textContent = `↓${impact.blast}`;
      bl.title = `${impact.blast} downstream physics modules depend on ${receipt.leaf} in the Lean DAG`;
      frag.appendChild(bl);
    } else if (impact?.impIn >= 2) {
      const fi = document.createElement('span');
      fi.className = 'ev-impact-chip ic-blast';
      fi.textContent = `↙${impact.impIn}`;
      fi.title = `Imported directly by ${impact.impIn} modules${impact.depth ? ` · DAG depth L${impact.depth}` : ''}`;
      frag.appendChild(fi);
    } else if (impact?.depth >= 12) {
      const dp = document.createElement('span');
      dp.className = 'ev-impact-chip';
      dp.textContent = `L${impact.depth}`;
      dp.title = `DAG proof depth L${impact.depth}${impact.theorems ? ` · ${impact.theorems} theorems` : ''}`;
      frag.appendChild(dp);
    }
    if (impact?.ppTags?.length) {
      const pp = document.createElement('span');
      pp.className = 'ev-impact-chip ic-pillar';
      pp.textContent = impact.ppTags[0];
      pp.title = `Pillar theorem tag: ${impact.ppTags.join(', ')}`;
      frag.appendChild(pp);
    }
    if (impact?.bridge) {
      const br = document.createElement('button');
      br.type = 'button';
      br.className = 'ev-impact-chip ic-bridge';
      br.textContent = impact.bridge.label;
      br.title = `${impact.bridge.detail} — click to inspect`;
      br.addEventListener('click', (e) => { e.stopPropagation(); onOpenBridge?.(impact.bridge); });
      frag.appendChild(br);
    }
    if (receipt.total > 0 && receipt.done > 0) {
      const prog = document.createElement('progress');
      prog.className = 'ev-pr-bar';
      prog.value = Math.min(receipt.done, receipt.total);
      prog.max = receipt.total;
      prog.title = `Lake build DAG step ${receipt.done} of ${receipt.total} (cached Mathlib + PhysProof compile jobs)`;
      const frac = document.createElement('span');
      frac.className = 'ev-pr-frac';
      frac.textContent = `${receipt.done}/${receipt.total}`;
      frac.title = prog.title;
      frag.append(prog, frac);
    }
  } else if (receipt.kind === 'build_complete') {
    const txt = document.createElement('span');
    txt.className = 'ev-pr-txt';
    txt.textContent = receipt.jobs ? `${receipt.headline} · ${receipt.jobs} jobs` : receipt.headline;
    frag.appendChild(txt);
  } else if (receipt.kind === 'axiom_check') {
    if (receipt.headline) {
      const hl = document.createElement('span');
      hl.className = 'ev-pr-txt';
      appendRichLiveText(hl, receipt.headline, { ...richOpts, maxGlossary: 2 });
      frag.appendChild(hl);
    }
    const ax = document.createElement('span');
    ax.className = 'ev-pr-pill';
    appendRichLiveText(ax, receipt.axioms.length ? receipt.axioms.join(' · ') : '0 axioms', { ...richOpts, maxGlossary: 3 });
    frag.appendChild(ax);
  } else if (receipt.headline) {
    const txt = document.createElement('span');
    txt.className = 'ev-pr-txt';
    appendRichLiveText(txt, receipt.headline, { ...richOpts, maxGlossary: 2 });
    frag.appendChild(txt);
    if (isBt) {
      const arc = document.createElement('span');
      arc.className = 'ev-bt-arc';
      const dStr = breakthrough.durationMs > 0 ? ` → ${fmtShortElapsed(breakthrough.durationMs)}` : '';
      arc.textContent = `${breakthrough.attempts} retries${dStr}`;
      frag.appendChild(arc);
    }
    if (receipt.pill) {
      const p = document.createElement('span');
      p.className = 'ev-pr-pill';
      appendRichLiveText(p, receipt.pill, { ...richOpts, maxGlossary: 2 });
      frag.appendChild(p);
    }
  }
  return frag;
}

function buildDispatchCardFragment(dp, { impact = null, onOpenMod = null, onOpenBridge = null, onOpenDest = null, richOpts = {} } = {}) {
  const frag = document.createDocumentFragment();
  const head = document.createElement('div');
  head.className = 'ev-dp-head';

  const badge = document.createElement('span');
  badge.className = 'ev-dp-badge';
  const bCode = document.createElement('span');
  bCode.className = 'ev-tchip-code';
  bCode.textContent = 'DISPATCH';
  badge.append(createToolGlyphSvg('dispatch'), bCode);
  head.appendChild(badge);

  const trig = document.createElement('span');
  trig.className = 'ev-dp-trig';
  trig.textContent = dp.triggerLabel;
  head.appendChild(trig);

  if (dp.module) {
    const modBtn = document.createElement('button');
    modBtn.type = 'button';
    modBtn.className = 'ev-pr-mod';
    modBtn.dataset.leanMod = dp.module;
    modBtn.textContent = dp.leaf || dp.module;
    modBtn.title = `Open ${dp.module} in Lean 4 source viewer`;
    modBtn.addEventListener('click', () => onOpenMod?.(dp.module));
    head.appendChild(modBtn);
  }
  if (dp.delta) {
    const dl = document.createElement('span');
    dl.className = 'ev-dp-delta';
    dl.textContent = dp.delta;
    head.appendChild(dl);
  }
  if (impact?.blast > 0) {
    const bl = document.createElement('span');
    bl.className = 'ev-impact-chip ic-blast';
    bl.textContent = `↓${impact.blast}`;
    bl.title = `${impact.blast} downstream modules depend on ${dp.leaf || dp.module}`;
    head.appendChild(bl);
  }
  if (impact?.ppTags?.length) {
    const pp = document.createElement('span');
    pp.className = 'ev-impact-chip ic-pillar';
    pp.textContent = impact.ppTags[0];
    head.appendChild(pp);
  }
  if (impact?.bridge) {
    const br = document.createElement('button');
    br.type = 'button';
    br.className = 'ev-impact-chip ic-bridge';
    br.textContent = impact.bridge.label;
    br.title = `${impact.bridge.detail} — click to inspect`;
    br.addEventListener('click', (e) => { e.stopPropagation(); onOpenBridge?.(impact.bridge); });
    head.appendChild(br);
  }
  frag.appendChild(head);

  if (dp.title) {
    const ttl = document.createElement('div');
    ttl.className = 'ev-dp-title';
    ttl.textContent = dp.title;
    frag.appendChild(ttl);
  }
  if (dp.summary) {
    const body = document.createElement('div');
    body.className = 'ev-dp-body';
    appendRichLiveText(body, dp.summary, { ...richOpts, maxGlossary: 4 });
    frag.appendChild(body);
  }
  if (dp.obstacle || dp.breakthrough) {
    const kv = document.createElement('div');
    kv.className = 'ev-dp-kv';
    if (dp.obstacle) {
      const r = document.createElement('div');
      const k = document.createElement('span');
      k.className = 'ev-dp-k is-obs';
      k.textContent = 'OBSTACLE';
      r.appendChild(k);
      appendRichLiveText(r, dp.obstacle, { ...richOpts, maxGlossary: 2 });
      kv.appendChild(r);
    }
    if (dp.breakthrough) {
      const r = document.createElement('div');
      const k = document.createElement('span');
      k.className = 'ev-dp-k is-win';
      k.textContent = 'BREAKTHROUGH';
      r.appendChild(k);
      appendRichLiveText(r, dp.breakthrough, { ...richOpts, maxGlossary: 2 });
      kv.appendChild(r);
    }
    frag.appendChild(kv);
  }
  const phys = dp.physics || impact?.physicsNote || '';
  if (phys) {
    const pn = document.createElement('div');
    pn.className = 'ev-physics-note';
    const pl = document.createElement('strong');
    pl.textContent = 'PHYSICS';
    pn.appendChild(pl);
    appendRichLiveText(pn, phys, { ...richOpts, maxGlossary: 3 });
    frag.appendChild(pn);
  }
  if (dp.journal || dp.docPath || dp.verify || dp.lab || dp.soc || dp.os) {
    const links = document.createElement('div');
    links.className = 'ev-dp-links';
    const addLink = (kind, label, title, payload, attrs = null) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ev-dp-link is-${kind}`;
      b.textContent = `${label} ↗`;
      b.title = title;
      if (attrs) {
        for (const [ak, av] of Object.entries(attrs)) b.dataset[ak] = av;
      } else {
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          onOpenDest?.(payload);
        });
      }
      links.appendChild(b);
    };
    if (dp.journal) {
      addLink('journal', '◆ JOURNAL SIGNIFICANCE', `Open milestone ${dp.journal} & pre-merge audit catches in #journal`, { kind: 'journal', target: dp.journal });
    }
    if (dp.docPath) {
      addLink('article', '⊢ READ ARTICLE', `Open ${dp.docRepo}:${dp.docPath} in Reading Sanctuary`, null, { docRepo: dp.docRepo, docPath: dp.docPath });
    }
    if (dp.verify) {
      addLink('verify', `✓ VERIFY WASM · ${dp.verify}`, `Re-verify ${dp.verify} in client-side nanoda_lib kernel.wasm`, { kind: 'verify', target: dp.verify });
    }
    if (dp.lab) {
      addLink('lab', `⚗ #LAB/${dp.lab.toUpperCase()}`, `Open #lab/${dp.lab} cockpit`, { kind: 'lab', target: dp.lab });
    }
    if (dp.soc) {
      const socLbl = dp.soc !== 'soc' && dp.soc !== 'true' ? `⬡ #SOC · ${dp.soc}` : '⬡ #SOC SILICON';
      addLink('soc', socLbl, 'Inspect verified Silicon RTL in #soc', { kind: 'soc', target: dp.soc });
    }
    if (dp.os) {
      addLink('os', '⚙ #OS RV64GC', 'Inspect verified RV64GC OS in #os', { kind: 'os', target: dp.os });
    }
    frag.appendChild(links);
  }
  return frag;
}

function buildFaultFragment(fault, onOpenLoc, richOpts = {}) {
  const frag = document.createDocumentFragment();
  const badge = document.createElement('span');
  badge.className = `ev-fc-badge ${fault.tone}`;
  badge.title = `${fault.label} · ${fault.raw}`;
  const code = document.createElement('span');
  code.className = 'ev-tchip-code';
  code.textContent = fault.code;
  badge.append(createToolGlyphSvg(fault.icon), code);
  frag.appendChild(badge);

  if (fault.fileLeaf && fault.line > 0) {
    const locBtn = document.createElement('button');
    locBtn.type = 'button';
    locBtn.className = 'ev-loc-btn';
    if (fault.modPath) locBtn.dataset.leanMod = fault.modPath;
    locBtn.textContent = fault.col > 0 ? `${fault.fileLeaf}:${fault.line}:${fault.col}` : `${fault.fileLeaf}:${fault.line}`;
    locBtn.title = `Jump to ${fault.filePath || fault.modPath} line ${fault.line} in Lean 4 viewer`;
    locBtn.addEventListener('click', () => onOpenLoc?.(fault.modPath || fault.filePath, fault.line));
    frag.appendChild(locBtn);
  }

  if (fault.msg) {
    const msg = document.createElement('span');
    msg.className = 'ev-fc-msg';
    appendRichLiveText(msg, fault.msg, { ...richOpts, maxGlossary: 3 });
    frag.appendChild(msg);
  }
  return frag;
}

function createSubtypeTagPill(sm, cls = 'ev-tag ev-tag-pill') {
  const pill = document.createElement('span');
  pill.className = `${cls} ${sm.tone || 'tp-status'}`;
  pill.dataset.liveTag = sm.tag;
  pill.setAttribute('aria-label', sm.tag);
  if (sm.label) pill.title = sm.label;
  const code = document.createElement('span');
  code.className = 'ev-tchip-code';
  code.textContent = sm.tag;
  pill.append(createToolGlyphSvg(sm.icon || 'status'), code);
  return pill;
}

function buildSubtypeInlineFragment(sm, bodyTxt, richOpts = {}) {
  const frag = document.createDocumentFragment();
  frag.appendChild(createSubtypeTagPill(sm, 'ev-tag ev-tag-pill'));
  const det = document.createElement('span');
  det.className = 'ev-st-detail';
  const clean = String(bodyTxt || '').trim();
  appendRichLiveText(det, clean, { ...richOpts, maxGlossary: 3 });
  det.title = clean;
  frag.appendChild(det);
  return frag;
}

function buildStatusStripFragment(st, onOpenMod, richOpts = {}) {
  const frag = document.createDocumentFragment();
  const badge = document.createElement('span');
  badge.className = `ev-st-badge ${st.tone}`;
  badge.title = st.raw;
  const code = document.createElement('span');
  code.className = 'ev-tchip-code';
  code.textContent = st.code;
  badge.append(createToolGlyphSvg(st.icon), code);
  frag.appendChild(badge);
  if (st.mod) {
    const modBtn = document.createElement('button');
    modBtn.type = 'button';
    modBtn.className = 'ev-pr-mod';
    modBtn.dataset.leanMod = st.mod;
    modBtn.textContent = st.leaf || st.mod;
    modBtn.title = `Open ${st.mod} in Lean 4 source viewer`;
    modBtn.addEventListener('click', () => onOpenMod?.(st.mod));
    frag.appendChild(modBtn);
  }
  if (st.detail) {
    const det = document.createElement('span');
    det.className = 'ev-st-detail';
    appendRichLiveText(det, st.detail, { ...richOpts, maxGlossary: 3 });
    det.title = st.raw;
    frag.appendChild(det);
  }
  return frag;
}

function buildNoticeStripFragment(nt, onOpenLoc, richOpts = {}) {
  const frag = document.createDocumentFragment();
  const badge = document.createElement('span');
  badge.className = `ev-nt-badge ${nt.tone}`;
  badge.title = nt.raw;
  const code = document.createElement('span');
  code.className = 'ev-tchip-code';
  code.textContent = nt.code;
  badge.append(createToolGlyphSvg(nt.icon), code);
  frag.appendChild(badge);

  if (nt.fileLeaf && nt.line > 0) {
    const locBtn = document.createElement('button');
    locBtn.type = 'button';
    locBtn.className = 'ev-loc-btn ev-nt-loc';
    if (nt.modPath) locBtn.dataset.leanMod = nt.modPath;
    locBtn.textContent = nt.col > 0 ? `${nt.fileLeaf}:${nt.line}:${nt.col}` : `${nt.fileLeaf}:${nt.line}`;
    locBtn.title = `Jump to ${nt.filePath || nt.modPath} line ${nt.line} in Lean 4 viewer`;
    locBtn.addEventListener('click', () => onOpenLoc?.(nt.modPath || nt.filePath, nt.line));
    frag.appendChild(locBtn);
  } else if (nt.modPath && nt.fileLeaf) {
    const modBtn = document.createElement('button');
    modBtn.type = 'button';
    modBtn.className = 'ev-pr-mod ev-nt-mod';
    modBtn.dataset.leanMod = nt.modPath;
    modBtn.textContent = nt.fileLeaf;
    modBtn.title = `Open ${nt.modPath} in Lean 4 source viewer`;
    modBtn.addEventListener('click', () => onOpenLoc?.(nt.modPath, 0));
    frag.appendChild(modBtn);
  }

  if (nt.msg) {
    const msgEl = document.createElement(nt.isCode ? 'code' : 'span');
    msgEl.className = nt.isCode ? 'ev-code ev-nt-code' : 'ev-nt-msg';
    if (nt.isCode) msgEl.textContent = nt.msg;
    else appendRichLiveText(msgEl, nt.msg, { ...richOpts, maxGlossary: 3 });
    msgEl.title = nt.raw;
    frag.appendChild(msgEl);
  }
  return frag;
}

export function groupDiagnosticBursts(rawItems, expandedSet) {
  if (!Array.isArray(rawItems) || !rawItems.length) return [];
  const out = [];
  let run = [];
  let runKey = '';
  let runFault = null;
  let runSub = -1;
  let toolRun = [];
  let mutantRun = [];
  let mutantKey = '';

  const flushMutantRun = () => {
    if (!mutantRun.length) return;
    if (mutantRun.length === 1) {
      out.push(mutantRun[0].item);
    } else {
      let minSeq = Infinity;
      let maxSeq = 0;
      let latestTs = 0;
      const candidates = [];
      for (const mr of mutantRun) {
        const s = Number(mr.item.ev?.seq) || 0;
        if (s > 0 && s < minSeq) minSeq = s;
        if (s > maxSeq) maxSeq = s;
        if (!latestTs && mr.item.ev?.ts) latestTs = mr.item.ev.ts;
        if (mr.fault?.candidate) candidates.push(mr.fault.candidate);
      }
      const modPath = mutantRun[0].fault?.modPath || mutantRun[0].item.ev?.module || '';
      const modLeaf = modPath ? modPath.split('.').pop() || modPath : 'ROM';
      const key = Number.isFinite(minSeq) && minSeq > 0 ? `ms-${minSeq}` : `ms-${out.length}`;
      const expanded = Boolean(expandedSet && expandedSet.has(key));
      out.push({
        type: 'mutant_sweep',
        key,
        count: mutantRun.length,
        modPath,
        modLeaf,
        candidates,
        latestTs,
        maxSeq,
        expanded,
      });
      if (expanded) {
        for (const mr of mutantRun) out.push({ ...mr.item, inFold: true });
      }
    }
    mutantRun = [];
    mutantKey = '';
  };

  const flushToolRun = () => {
    if (!toolRun.length) return;
    if (toolRun.length === 1) {
      out.push(toolRun[0].item);
    } else {
      let minSeq = Infinity;
      let maxSeq = 0;
      let latestTs = 0;
      let model = '';
      const merged = [];
      const byChip = new Map();
      for (const tr of toolRun) {
        const s = Number(tr.item.ev?.seq) || 0;
        if (s > 0 && s < minSeq) minSeq = s;
        if (s > maxSeq) maxSeq = s;
        if (!latestTs && tr.item.ev?.ts) latestTs = tr.item.ev.ts;
        if (!model && tr.item.ev?.model) model = tr.item.ev.model;
        for (const c of tr.chips) {
          const ck = `${c.icon}|${c.code}|${c.tone}`;
          let e = byChip.get(ck);
          if (!e) {
            e = { ...c, count: 0, rawParts: [] };
            byChip.set(ck, e);
            merged.push(e);
          }
          e.count += c.count;
          if (c.rawDetail && !e.rawParts.includes(c.rawDetail)) e.rawParts.push(c.rawDetail);
        }
      }
      const chips = merged.map((e) => ({
        code: e.code,
        icon: e.icon,
        tone: e.tone,
        label: e.label,
        count: e.count,
        rawDetail: e.rawParts.join(', '),
      }));
      const key = Number.isFinite(minSeq) && minSeq > 0 ? `tb-${minSeq}` : `tb-${out.length}`;
      const expanded = Boolean(expandedSet && expandedSet.has(key));
      out.push({
        type: 'tool_burst',
        key,
        chips,
        count: toolRun.length,
        model,
        latestTs,
        maxSeq,
        expanded,
      });
      if (expanded) {
        for (const tr of toolRun) out.push({ ...tr.item, inFold: true });
      }
    }
    toolRun = [];
  };

  const flushBurst = () => {
    if (!run.length) return;
    if (run.length === 1) {
      out.push(run[0].item);
    } else {
      let minSeq = Infinity;
      let maxSeq = 0;
      let latestTs = 0;
      const seenLines = new Set();
      const lines = [];
      for (const r of run) {
        const s = Number(r.item.ev?.seq) || 0;
        if (s > 0 && s < minSeq) minSeq = s;
        if (s > maxSeq) maxSeq = s;
        if (!latestTs && r.item.ev?.ts) latestTs = r.item.ev.ts;
        if (r.fault.line > 0 && !seenLines.has(r.fault.line)) {
          seenLines.add(r.fault.line);
          lines.push({ line: r.fault.line, col: r.fault.col || 0 });
        }
      }
      lines.sort((a, b) => a.line - b.line);
      const key = Number.isFinite(minSeq) && minSeq > 0 ? `b-${minSeq}` : `b-${out.length}`;
      const expanded = Boolean(expandedSet && expandedSet.has(key));
      out.push({
        type: 'burst',
        key,
        sub: runSub,
        fault: runFault,
        count: run.length,
        modPath: runFault.modPath || run[0].item.ev?.module || '',
        fileLeaf: runFault.fileLeaf || (run[0].item.ev?.module || '').split('.').pop() || 'file',
        lines,
        latestTs,
        maxSeq,
        expanded,
      });
      if (expanded) {
        for (const r of run) {
          out.push({ ...r.item, inFold: true });
        }
      }
    }
    run = [];
    runKey = '';
    runFault = null;
    runSub = -1;
  };

  for (const item of rawItems) {
    if (item.type === 'ev' && !item.inFold && item.sub === SUB_TOOL) {
      const chips = parseToolInvocations(item.ev?.text || '');
      if (chips) {
        flushBurst();
        flushMutantRun();
        toolRun.push({ item, chips });
        continue;
      }
    }
    flushToolRun();
    if (item.type === 'ev' && !item.inFold && item.sub === SUB_STATUS && /^\[REJECTED\]\s+/i.test(String(item.ev?.text || '').trim())) {
      const fault = parseFaultEvent(item.ev?.text || '', item.sub, item.ev?.module || '');
      if (fault?.isMutant) {
        flushBurst();
        const mk = fault.modPath || item.ev?.module || 'lean-os';
        if (mk === mutantKey) {
          mutantRun.push({ item, fault });
          continue;
        }
        flushMutantRun();
        mutantRun = [{ item, fault }];
        mutantKey = mk;
        continue;
      }
    }
    flushMutantRun();
    if (item.type === 'ev' && !item.inFold && (item.sub === SUB_SORRY || item.sub === SUB_ERROR)) {
      const fault = parseFaultEvent(item.ev?.text || '', item.sub, item.ev?.module || '');
      const target = fault ? (fault.modPath || item.ev?.module || fault.fileLeaf) : '';
      if (fault && target) {
        const sig = `${item.sub}|${fault.code}|${target}`;
        if (sig === runKey) {
          run.push({ item, fault });
          continue;
        }
        flushBurst();
        run = [{ item, fault }];
        runKey = sig;
        runFault = fault;
        runSub = item.sub;
        continue;
      }
    }
    flushBurst();
    out.push(item);
  }
  flushToolRun();
  flushMutantRun();
  flushBurst();
  return out;
}

export function shortTelemetryBrowser(raw) {
  const s = String(raw || '').trim();
  if (!s || /^unknown$/i.test(s)) return 'Visitor';
  const m = s.match(/^([A-Za-z][A-Za-z0-9 _-]{1,22}?)\s+(\d+)(?:\.\d+)+$/);
  if (m) return `${m[1]} ${m[2]}`;
  return s.length > 26 ? `${s.slice(0, 25)}…` : s;
}

export function parseTelemetryEventSpec(raw) {
  const t = raw && typeof raw === 'object' ? raw : {};
  const kind = String(t.kind || 'status').toLowerCase();
  const sum = String(t.summary || '').trim();
  const colo = String(t.colo || '').toUpperCase().slice(0, 6);
  const sidShort = t.sid ? `#${String(t.sid).slice(0, 6)}` : '';
  const browser = shortTelemetryBrowser(t.browser);

  if (kind === 'agent_req') {
    const isMcp = /\/mcp\b|\bmcp\b/i.test(sum);
    const isAi = /\[ai-agent\]/i.test(sum);
    const isApi = /\[api-agent\]/i.test(sum);
    const m = sum.match(/^(.+?)\s+\[([^\]]+)\]\s+([A-Z]+)\s+(\S+)(?:\s+·\s+(.+))?$/);
    const title = m ? m[1].trim() : browser;
    const roleTag = m ? m[2].trim() : isAi ? 'ai-agent' : isApi ? 'api-agent' : 'bot';
    const method = m ? m[3] : '';
    const route = m ? m[4] : '';
    const protoMatch = sum.match(/\b(HTTP\/[0-9.]+)\b/i);
    const proto = protoMatch ? protoMatch[1] : '';
    const badge = isMcp ? 'MCP' : isAi ? 'AI AGENT' : isApi ? 'API' : 'BOT';
    const icon = isMcp ? 'mcp' : isAi ? 'agent' : isApi ? 'tool' : 'web';
    const chips = [roleTag, proto].filter(Boolean).map((txt) => ({ txt, tone: txt === roleTag ? 'is-agent' : '' }));
    return {
      kind,
      badge,
      badgeCls: isMcp ? 'tb-mcp' : 'tb-agent',
      icon,
      title,
      colo,
      route: method && route ? `${method} ${route}` : sum,
      chips,
      sidShort,
      slow: false,
    };
  }

  if (kind === 'boot') {
    const osM = sum.match(/\b(Windows|macOS|Mac OS|Linux|Android|iOS|ChromeOS)\b/i);
    const osLbl = osM ? osM[1].replace(/^Windows$/i, 'Win').replace(/^Mac OS$/i, 'macOS') : '';
    const protoM = sum.match(/\b(HTTP\/[0-9.]+)\b/i);
    const vp = t.vw && t.vh ? `${t.vw}×${t.vh}${t.dpr && Number(t.dpr) !== 1 ? `@${Number(t.dpr)}x` : ''}` : '';
    const hz = t.hz && Number(t.hz) > 0 ? `${Math.round(Number(t.hz))}Hz` : '';
    const chips = [];
    if (osLbl) chips.push({ txt: osLbl, tone: '' });
    if (vp) chips.push({ txt: vp, tone: '' });
    if (hz) chips.push({ txt: hz, tone: Number(t.hz) >= 115 ? 'is-ok' : '' });
    if (protoM) chips.push({ txt: protoM[1], tone: protoM[1] === 'HTTP/3' ? 'is-ok' : '' });
    if (sidShort) chips.push({ txt: sidShort, tone: '' });
    return {
      kind,
      badge: 'ARRIVED',
      badgeCls: 'tb-boot',
      icon: 'attach',
      title: browser,
      colo,
      route: '',
      chips,
      sidShort,
      slow: false,
    };
  }

  if (kind === 'gpu') {
    const gM = sum.match(/gpu=(.+?)(?:\s+webgpu=|$)/i);
    let gpuName = gM ? gM[1].trim() : 'GPU Adapter';
    const angleM = gpuName.match(/ANGLE\s*\([^,]+,\s*([^()]+)/i);
    if (angleM) gpuName = angleM[1].replace(/\s+Direct3D\d+.*$/i, '').trim();
    gpuName = gpuName.replace(/\s*\(0x[0-9a-f]+\)/gi, '').trim();
    const wgpu = /webgpu=yes/i.test(sum);
    const sg = /subgroups=yes/i.test(sum);
    const chips = [
      { txt: wgpu ? 'WebGPU ✓' : 'WebGL/2D', tone: wgpu ? 'is-ok' : '' },
      ...(sg ? [{ txt: 'Subgroups ✓', tone: 'is-ok' }] : []),
      ...(browser !== 'Visitor' ? [{ txt: browser, tone: '' }] : []),
    ];
    return {
      kind,
      badge: 'GPU',
      badgeCls: 'tb-gpu',
      icon: 'chip',
      title: gpuName || 'GPU',
      colo,
      route: '',
      chips,
      sidShort,
      slow: false,
    };
  }

  if (kind === 'vitals') {
    const fcpM = sum.match(/\bfcp=([0-9.]+ms)/i);
    const lcpM = sum.match(/\blcp=([0-9.]+)(ms)?/i);
    const clsM = sum.match(/\bcls=([0-9.]+)/i);
    const lcpNum = lcpM ? Number(lcpM[1]) : 0;
    const clsNum = clsM ? Number(clsM[1]) : 0;
    const slow = lcpNum > 2500 || clsNum > 0.25;
    const chips = [];
    if (fcpM) chips.push({ txt: `FCP ${fcpM[1]}`, tone: parseFloat(fcpM[1]) <= 1800 ? 'is-ok' : 'is-warn' });
    if (lcpM) chips.push({ txt: `LCP ${lcpM[1]}ms`, tone: lcpNum <= 2500 ? 'is-ok' : 'is-warn' });
    if (clsM) chips.push({ txt: `CLS ${clsM[1]}`, tone: clsNum <= 0.1 ? 'is-ok' : 'is-warn' });
    if (t.hz && Number(t.hz) > 0) chips.push({ txt: `${Math.round(Number(t.hz))}Hz`, tone: '' });
    return {
      kind,
      badge: 'VITALS',
      badgeCls: slow ? 'tb-warn' : 'tb-vitals',
      icon: 'wave',
      title: browser,
      colo,
      route: chips.length ? '' : sum,
      chips,
      sidShort,
      slow,
    };
  }

  if (kind === 'leave') {
    return {
      kind,
      badge: 'LEFT',
      badgeCls: 'tb-leave',
      icon: 'detach',
      title: browser,
      colo,
      route: [sum, sidShort].filter(Boolean).join(' · '),
      chips: [],
      sidShort,
      slow: false,
    };
  }

  return {
    kind,
    badge: kind.toUpperCase().slice(0, 8),
    badgeCls: 'tb-leave',
    icon: 'step',
    title: browser,
    colo,
    route: sum || kind,
    chips: [],
    sidShort,
    slow: false,
  };
}

export function normalizeTelemetryEvent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw._tel) return raw;
  const kind = String(raw.kind || 'status').toLowerCase();
  const spec = parseTelemetryEventSpec(raw);
  let mappedKind = 'status';
  let searchPrefix = '';
  if (kind === 'agent_req') {
    mappedKind = 'tool';
  } else if (kind === 'resize' || kind === 'heartbeat') {
    mappedKind = 'lean';
    searchPrefix = 'Ran ';
  } else if (kind === 'vitals' && spec.slow) {
    mappedKind = 'lean';
    searchPrefix = 'warning: ';
  }
  return {
    seq: Number(raw.seq) || 0,
    ts: Number(raw.ts) || Date.now(),
    kind: mappedKind,
    text: String(raw.summary || raw.kind || ''),
    module: String(raw.colo || ''),
    model: String(raw.browser || ''),
    _tel: raw,
    _telSpec: spec,
    _telSearchPrefix: searchPrefix,
  };
}

export function buildEkgTapeSamples(displayItems, maxSlots = 192) {
  if (!Array.isArray(displayItems) || !displayItems.length) {
    return { samples: [], counts: { proved: 0, error: 0, sorry: 0, human: 0, agent: 0 }, totalEvents: 0 };
  }
  const picked = [];
  const counts = { proved: 0, error: 0, sorry: 0, human: 0, agent: 0 };
  for (let i = 0; i < displayItems.length && picked.length < maxSlots; i++) {
    const it = displayItems[i];
    if (!it || it.inFold || it.type === 'day_sep') continue;
    let color = '#334155';
    let peak = '';
    let heightFrac = 0.22;
    let tip = '';
    if (it.type === 'fold') {
      color = '#2b374a';
      heightFrac = Math.min(0.34, 0.14 + Math.log2((it.count || 1) + 1) * 0.045);
      tip = `${it.count} folded notices${it.mod ? ` · ${it.mod}` : ''}`;
    } else if (it.type === 'mutant_sweep') {
      color = '#fbbf24';
      peak = '#fef08a';
      heightFrac = Math.min(0.86, 0.62 + Math.log2((it.count || 1) + 1) * 0.09);
      counts.sorry += it.count;
      tip = `${it.count}/${it.count} mutants rejected · ${it.modLeaf}`;
    } else if (it.type === 'tool_burst') {
      color = '#f59e0b';
      heightFrac = Math.min(0.76, 0.42 + Math.log2((it.count || 1) + 1) * 0.11);
      tip = `TOOL ×${it.count} turns · ${it.chips.map((c) => (c.count > 1 ? `${c.code}×${c.count}` : c.code)).join(' ')}`;
    } else if (it.type === 'burst') {
      const isSorry = it.sub === SUB_SORRY;
      color = isSorry ? '#fbbf24' : '#f87171';
      peak = isSorry ? '#fef08a' : '#fecaca';
      heightFrac = isSorry
        ? Math.min(0.88, 0.62 + Math.log2((it.count || 1) + 1) * 0.09)
        : Math.min(1.0, 0.78 + Math.log2((it.count || 1) + 1) * 0.08);
      if (isSorry) counts.sorry += it.count;
      else counts.error += it.count;
      tip = `${it.fault.code} ×${it.count} · ${it.fileLeaf}`;
    } else {
      const ev = it.ev || {};
      const sub = it.sub;
      const sm = SUB_META[sub] || SUB_META[SUB_STATUS];
      const txt = String(ev.text || '');
      if (sub === SUB_BUILT || sub === SUB_AXIOM) {
        const pr = parseProofReceipt(txt, sub);
        const isClean = pr ? pr.isCleanProof : !txt.startsWith('⚠');
        color = isClean ? '#34d399' : '#fbbf24';
        peak = isClean ? '#a7f3d0' : '#fef08a';
        heightFrac = isClean ? 1.0 : 0.76;
        if (isClean) counts.proved += 1;
      } else if (sub === SUB_ERROR) {
        color = '#f87171';
        peak = '#fecaca';
        heightFrac = 0.96;
        counts.error += 1;
      } else if (sub === SUB_SORRY) {
        color = '#fbbf24';
        peak = '#fef08a';
        heightFrac = 0.74;
        counts.sorry += 1;
      } else if (sub === SUB_TOOL) {
        color = '#d97706';
        heightFrac = Math.min(0.66, 0.44 + (txt.length / 320) * 0.18);
      } else if (sub === SUB_THINK) {
        color = '#38bdf8';
        heightFrac = Math.min(0.78, 0.42 + Math.log2(Math.max(2, txt.length / 24)) * 0.085);
      } else if (sub === SUB_STATUS) {
        if (txt.startsWith('[DISPATCH')) {
          color = '#c084fc';
          peak = '#e9d5ff';
          heightFrac = 0.88;
        } else {
          color = '#64748b';
          heightFrac = 0.34;
        }
      }
      const seqBit = ev.seq ? `#${ev.seq} · ` : '';
      const modBit = ev.module ? ` · ${ev.module.split('.').pop()}` : '';
      const snip = txt.replace(/\s+/g, ' ').trim().slice(0, 64);
      tip = `${seqBit}${sm.tag}${modBit}${snip ? ` — ${snip}` : ''}`;
    }
    picked.push({ idx: i, color, peak, heightFrac, tip });
  }
  picked.reverse(); // Oldest on left -> newest on right
  return { samples: picked, counts, totalEvents: displayItems.length };
}

function ekgStyleForRawEvent(ev, sub) {
  if (ev?._tel) {
    const tk = String(ev._tel.kind || '').toLowerCase();
    if (tk === 'agent_req') return { prio: 9, color: '#c084fc', peak: '#e9d5ff', heightFrac: 0.94, kind: 'agent' };
    if (tk === 'boot') return { prio: 8.5, color: '#34d399', peak: '#a7f3d0', heightFrac: 0.96, kind: 'human' };
    if (tk === 'gpu') return { prio: 7, color: '#22d3ee', peak: '#a5f3fc', heightFrac: 0.80, kind: 'human' };
    if (tk === 'vitals') {
      if (sub === SUB_WARN) return { prio: 7.5, color: '#fbbf24', peak: '#fef08a', heightFrac: 0.82, kind: 'human' };
      return { prio: 5, color: '#38bdf8', peak: '', heightFrac: 0.56, kind: 'human' };
    }
    if (tk === 'leave') return { prio: 3.5, color: '#64748b', peak: '', heightFrac: 0.42, kind: '' };
    return { prio: 1.5, color: '#334155', peak: '', heightFrac: 0.28, kind: '' };
  }
  const txt = String(ev?.text || '');
  if (sub === SUB_BUILT || sub === SUB_AXIOM) {
    const pr = parseProofReceipt(txt, sub);
    const isClean = pr ? pr.isCleanProof : !txt.startsWith('⚠');
    return isClean
      ? { prio: 9, color: '#34d399', peak: '#a7f3d0', heightFrac: 1.0, kind: 'proved' }
      : { prio: 6, color: '#fbbf24', peak: '#fef08a', heightFrac: 0.78, kind: '' };
  }
  if (sub === SUB_ERROR) return { prio: 10, color: '#f87171', peak: '#fecaca', heightFrac: 0.98, kind: 'error' };
  if (sub === SUB_SORRY) return { prio: 7, color: '#fbbf24', peak: '#fef08a', heightFrac: 0.76, kind: 'sorry' };
  if (sub === SUB_THINK) {
    return { prio: 5, color: '#38bdf8', peak: '', heightFrac: Math.min(0.82, 0.46 + Math.log2(Math.max(2, txt.length / 22)) * 0.085), kind: '' };
  }
  if (sub === SUB_TOOL) {
    return { prio: 4, color: '#f59e0b', peak: '', heightFrac: Math.min(0.72, 0.44 + (txt.length / 280) * 0.22), kind: '' };
  }
  if (sub === SUB_LEAN) {
    return { prio: 3.5, color: '#5b8fb9', peak: '', heightFrac: Math.min(0.62, 0.38 + (txt.length / 260) * 0.2), kind: '' };
  }
  if (sub === SUB_WARN) {
    return { prio: 3, color: '#a16207', peak: '', heightFrac: Math.min(0.54, 0.32 + (txt.length / 240) * 0.18), kind: '' };
  }
  if (sub === SUB_STATUS) {
    if (txt.startsWith('[DISPATCH')) return { prio: 8, color: '#c084fc', peak: '#e9d5ff', heightFrac: 0.88, kind: '' };
    return { prio: 2.2, color: '#64748b', peak: '', heightFrac: 0.38, kind: '' };
  }
  if (sub === SUB_NOTE) return { prio: 1.8, color: '#3b5575', peak: '', heightFrac: Math.min(0.40, 0.24 + (txt.length / 300) * 0.14), kind: '' };
  if (sub === SUB_HINT) return { prio: 1.4, color: '#2b425c', peak: '', heightFrac: Math.min(0.32, 0.19 + (txt.length / 300) * 0.12), kind: '' };
  return { prio: 1, color: '#233347', peak: '', heightFrac: Math.min(0.28, 0.15 + (txt.length / 260) * 0.11), kind: '' };
}

function mapSeqToDisplayIdx(displayItems, seq) {
  if (!displayItems.length) return 0;
  if (!seq) return 0;
  for (let i = 0; i < displayItems.length; i++) {
    const it = displayItems[i];
    if (!it || it.inFold || it.type === 'day_sep') continue;
    const s = (it.type === 'fold' || it.type === 'burst' || it.type === 'tool_burst' || it.type === 'mutant_sweep')
      ? Number(it.maxSeq || 0)
      : Number(it.ev?.seq || 0);
    if (s > 0 && s <= seq) return i;
  }
  return Math.max(0, displayItems.length - 1);
}

function buildHighResEkgSamples(ch, maxSlots = 220) {
  const mLen = ch.matchedIndices?.length || 0;
  if (mLen < 2) return buildEkgTapeSamples(ch.displayItems, maxSlots);
  const subtypesArr = ch.store ? ch.store.subtypesView() : null;
  const winLen = Math.min(mLen, Math.max(maxSlots, 600));
  const bucketCount = Math.min(winLen, maxSlots);
  const counts = { proved: 0, error: 0, sorry: 0, human: 0, agent: 0 };
  const samples = [];
  // matchedIndices[0] is newest; emit oldest -> newest across [0, bucketCount)
  for (let b = 0; b < bucketCount; b++) {
    const revStart = Math.floor((b * winLen) / bucketCount);
    const revEnd = Math.max(revStart + 1, Math.floor(((b + 1) * winLen) / bucketCount));
    let best = null;
    let bestEv = null;
    let bestSub = SUB_STATUS;
    let bSize = 0;
    for (let r = revStart; r < revEnd; r++) {
      const mPos = winLen - 1 - r;
      const storeIdx = ch.matchedIndices[mPos];
      const ev = ch.store ? ch.store.get(storeIdx) : ch.fallbackEvents[storeIdx];
      if (!ev) continue;
      bSize++;
      const sub = subtypesArr ? subtypesArr[storeIdx] : classifyEventLight(ev);
      const st = ekgStyleForRawEvent(ev, sub);
      if (st.kind === 'proved') counts.proved += 1;
      else if (st.kind === 'error') counts.error += 1;
      else if (st.kind === 'sorry') counts.sorry += 1;
      else if (st.kind === 'human') counts.human += 1;
      else if (st.kind === 'agent') counts.agent += 1;
      if (!best || st.prio > best.prio || (st.prio === best.prio && st.heightFrac > best.heightFrac)) {
        best = st;
        bestEv = ev;
        bestSub = sub;
      }
    }
    if (!best || !bestEv) continue;
    const sm = SUB_META[bestSub] || SUB_META[SUB_STATUS];
    const seq = Number(bestEv.seq || 0);
    const seqBit = seq ? `#${seq} · ` : '';
    const modBit = bestEv.module ? ` · ${bestEv.module.split('.').pop()}` : '';
    const snip = String(bestEv.text || '').replace(/\s+/g, ' ').trim().slice(0, 64);
    const densBoost = bSize > 1 ? Math.min(0.10, Math.log2(bSize) * 0.04) : 0;
    const idx = mapSeqToDisplayIdx(ch.displayItems, seq);
    samples.push({
      idx,
      color: best.color,
      peak: best.peak,
      heightFrac: Math.min(1.0, best.heightFrac + densBoost),
      tip: `${seqBit}${sm.tag}${modBit}${bSize > 1 ? ` (+${bSize - 1})` : ''}${snip ? ` — ${snip}` : ''}`,
    });
  }
  return { samples, counts, totalEvents: winLen };
}

// Minimal guard synced with log.wasm used only before log.wasm finishes instantiating
function classifyEventLight(ev) {
  if (!ev) return SUB_STATUS;
  if (ev.kind === 'status') return SUB_STATUS;
  if (ev.kind === 'thinking') return SUB_THINK;
  if (ev.kind === 'tool') return SUB_TOOL;
  const low = String(ev.text || '').trimStart().toLowerCase();
  if (!low || low.startsWith('hint:') || low.startsWith('[apply]') || low.startsWith('```')) return SUB_HINT;
  if (low.startsWith('error:') || low.startsWith('✖') || low.includes(': error:') || low.includes('build failed') || low.includes('lake failed') || low.includes('fatal error')) return SUB_ERROR;
  if (low.includes("declaration uses 'sorry'") || low.includes('declaration uses `sorry`')) return SUB_SORRY;
  if (low.includes('depends on axioms:') || low.includes('does not depend on any axioms') || low.includes('uncached pass') || low.includes('uncached audit') || low.includes('sky130a ') || low.includes('gdsii pass')) return SUB_AXIOM;
  if (low.includes('] built ') || low.startsWith('built ') || low.includes('build completed successfully') || low.includes('manifest_updated') || low.includes(' pass:')) return SUB_BUILT;
  if (low.includes('] ran ') || low.includes('] replayed ') || low.includes('] building ') || low.startsWith('ran ') || low.startsWith('replayed ') || low.startsWith('building ') || low.includes('attempting to download') || low.includes('decompressed ')) return SUB_STEP;
  if (low.startsWith('note:') || low.includes('this linter can be disabled')) return SUB_NOTE;
  if (low.startsWith('warning:') || low.includes(': warning:') || low.includes('has been deprecated')) return SUB_WARN;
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

function shortRunId(runId) {
  const s = String(runId || '');
  const parts = s.split('-').filter(Boolean);
  if (parts.length >= 2 && parts[parts.length - 1].length >= 3) return parts[parts.length - 1];
  return s.slice(-8) || 'run';
}

function shortColabHw(r) {
  const isLocal = /\blocal\b|workstation/i.test(`${r?.provider || ''} ${r?.runtime_tier || ''} ${r?.machine_type || ''}`) || /^local-/i.test(String(r?.run_id || ''));
  const cpu = String(r?.cpu_model || '');
  const cores = r?.cpu_cores ? `${r.cpu_cores}c` : '';
  if (isLocal) {
    const mu = cpu.match(/\b(Ultra\s*\d+|Ryzen\s*\d+|Core\s*i\d|M[1-5](?:\s*(?:Max|Ultra|Pro))?)\b/i);
    if (mu) return `${mu[1].replace(/\s+/g, ' ')}${cores ? ` ${cores}` : ''}`;
    return `Local${cores ? ` ${cores}` : ''}`;
  }
  const acc = String(r?.accelerator || '');
  if (acc && !/^none/i.test(acc)) {
    const m = acc.match(/\b(H100|A100|L4|T4|G4|RTX PRO 6000|RTX\s*\d{4}|V6E1|V5E1|TPU)\b/i);
    if (m) return m[1].toUpperCase();
    return acc.slice(0, 14);
  }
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

const VALID_LEAN_MOD_RE =
  /^(?:PhysProof|QuantumInfo|ClassicalInfo|PhysProofOS|PhysProofISA|PhysProofSoC|PhysProofSystem|LeanOS|TauCeti|OAI)(?:\.[A-Z][A-Za-z0-9_'-]*)+$/;
const DUP_ROOT_RE =
  /^(PhysProof|QuantumInfo|ClassicalInfo|PhysProofOS|PhysProofISA|PhysProofSoC|PhysProofSystem|LeanOS|TauCeti|OAI)\.\1\./;
const TEXT_LEAN_EXPLICIT_RE =
  /(?:\[\d+\/\d+\]\s+)?(?:Built|Building|Ran|Compiling|Checking|Verified)\s+((?:PhysProof|QuantumInfo|ClassicalInfo|PhysProofOS|PhysProofISA|PhysProofSoC|PhysProofSystem|LeanOS|TauCeti|OAI)(?:\.[A-Z][A-Za-z0-9_'-]*)+)\b/g;
const TEXT_LEAN_PATH_RE =
  /(?:^|[\s(`'"[\]:,/])((?:(?:PhysProof|QuantumInfo|ClassicalInfo|PhysProofOS|PhysProofISA|PhysProofSoC|PhysProofSystem|LeanOS)\/)+[A-Z][A-Za-z0-9_'-]*(?:\/[A-Z][A-Za-z0-9_'-]*)*)\.lean\b/g;
const BUILT_DUR_MOD_RE =
  /(?:\[\d+\/\d+\]\s+)?Built\s+((?:PhysProof|QuantumInfo|ClassicalInfo|PhysProofOS|PhysProofISA|PhysProofSoC|PhysProofSystem|LeanOS)(?:\.[A-Z][A-Za-z0-9_'-]*)+)\s+\(([\d.]+)(ms|s)\)/;

export function normalizeLeanModuleName(name) {
  if (typeof name !== 'string') return '';
  let s = name.trim().replace(/\.lean$/i, '').replace(/\//g, '.');
  while (DUP_ROOT_RE.test(s)) s = s.replace(DUP_ROOT_RE, '$1.');
  return VALID_LEAN_MOD_RE.test(s) ? s : '';
}

export function isValidLeanModuleName(name) {
  if (typeof name !== 'string') return false;
  const s = name.trim();
  return !DUP_ROOT_RE.test(s) && VALID_LEAN_MOD_RE.test(s);
}

export function extractEventModules(ev) {
  if (!ev) return [];
  const out = new Set();
  const evMod = normalizeLeanModuleName(ev.module);
  if (evMod) out.add(evMod);
  const text = typeof ev.text === 'string' ? ev.text : '';
  if (text) {
    TEXT_LEAN_EXPLICIT_RE.lastIndex = 0;
    let m;
    while ((m = TEXT_LEAN_EXPLICIT_RE.exec(text)) !== null) {
      const norm = normalizeLeanModuleName(m[1]);
      if (norm) out.add(norm);
    }
    TEXT_LEAN_PATH_RE.lastIndex = 0;
    while ((m = TEXT_LEAN_PATH_RE.exec(text)) !== null) {
      const norm = normalizeLeanModuleName(m[1]);
      if (norm) out.add(norm);
    }
  }
  return [...out];
}

export function collectActiveLiveProofs({
  liveActiveByMod,
  liveTracesByMod,
  colabByMod,
  builtWallByMod,
  latestBuild,
  mainSession,
  sortBy = 'recent',
  nowMs = Date.now(),
} = {}) {
  const byMod = new Map();
  const freshCutoff = nowMs - 5 * 60 * 1000;
  const upsert = (mod, patch = {}) => {
    const clean = normalizeLeanModuleName(mod);
    if (!clean) return;
    let cur = byMod.get(clean);
    if (!cur) {
      const parts = clean.split('.');
      cur = {
        module: clean,
        leaf: parts[parts.length - 1] || clean,
        shortName: parts.slice(-2).join('.'),
        ts: 0,
        traces: 0,
        wallMs: 0,
        status: 'active',
        isWorking: false,
        runId: '',
      };
      byMod.set(clean, cur);
    }
    if ((patch.ts || 0) > cur.ts) cur.ts = patch.ts;
    if ((patch.traces || 0) > cur.traces) cur.traces = patch.traces;
    if ((patch.wallMs || 0) > 0 && !cur.wallMs) cur.wallMs = patch.wallMs;
    if (patch.runId && !cur.runId) cur.runId = patch.runId;
    if (patch.isWorking) {
      if (cur.status !== 'built' && cur.status !== 'failed') {
        cur.isWorking = true;
        cur.status = 'working';
      }
    } else if (patch.status) {
      if (cur.status === 'working') {
        if (
          (patch.status === 'built' || patch.status === 'failed') &&
          ((patch.runId && cur.runId && patch.runId === cur.runId) || (patch.ts || 0) >= cur.ts - 2000)
        ) {
          cur.status = patch.status;
          cur.isWorking = false;
        }
      } else if (patch.status === 'failed' || (cur.status === 'active' && patch.status !== 'active')) {
        cur.status = patch.status;
      } else if (cur.status === 'sorry' && patch.status === 'built' && (patch.ts || 0) >= cur.ts) {
        cur.status = 'built';
      }
    }
  };

  if (liveActiveByMod) {
    for (const [mod, info] of liveActiveByMod) {
      upsert(mod, {
        ts: info?.ts || 0,
        traces: info?.traces || 0,
        wallMs: info?.elapsed_ms || 0,
        status: info?.status || 'active',
        isWorking: info?.status === 'working',
        runId: info?.run_id || '',
      });
    }
  }
  const recentRuns = Array.isArray(latestBuild?.recent_runs) ? latestBuild.recent_runs : [];
  for (const r of recentRuns) {
    const isFreshRunning = r?.status === 'running' && Number(r.updated_at || 0) > freshCutoff;
    const rStatus = isFreshRunning ? 'working' : r?.status === 'failed' ? 'failed' : r?.status === 'completed' ? 'built' : 'active';
    for (const tok of String(r?.target || '').split(/[\s+,]+/)) {
      const norm = normalizeLeanModuleName(tok);
      if (norm) {
        upsert(norm, { ts: Number(r.updated_at || 0), isWorking: isFreshRunning, status: rStatus, runId: r.run_id || '' });
      }
    }
  }
  if (mainSession?.active && mainSession.active_module) {
    const sTs = Number(mainSession.updated_at || mainSession.started_at || 0);
    const sMod = normalizeLeanModuleName(mainSession.active_module);
    if (sMod && (!sTs || sTs > freshCutoff) && !byMod.has(sMod)) {
      upsert(sMod, { ts: sTs || nowMs, isWorking: true, status: 'working' });
    }
  }
  if (colabByMod) {
    for (const [mod, m] of colabByMod) {
      upsert(mod, {
        ts: Number(m?.ts || 0),
        wallMs: Number(m?.elapsed_ms || 0),
        status: m?.status === 'failed' ? 'failed' : 'built',
        runId: latestBuild?.run_id || '',
      });
    }
  }
  if (builtWallByMod) {
    for (const [mod, bw] of builtWallByMod) {
      upsert(mod, { ts: Number(bw?.ts || 0), wallMs: Number(bw?.ms || 0), status: 'built' });
    }
  }
  if (liveTracesByMod) {
    for (const [mod, evs] of liveTracesByMod) {
      if (!Array.isArray(evs) || !evs.length) continue;
      let maxTs = 0;
      let st = 'active';
      for (let i = evs.length - 1; i >= 0; i--) {
        const e = evs[i];
        if ((e?.ts || 0) > maxTs) maxTs = e.ts;
        if (st === 'active') {
          const sub = classifyEventLight(e);
          if (sub === SUB_ERROR) st = 'failed';
          else if (sub === SUB_SORRY) st = 'sorry';
          else if (sub === SUB_BUILT) st = 'built';
        }
      }
      upsert(mod, { ts: maxTs, traces: evs.length, status: st });
    }
  }

  for (const mod of [...byMod.keys()]) {
    const prefix = `${mod}.`;
    let hasChild = false;
    for (const other of byMod.keys()) {
      if (other !== mod && other.startsWith(prefix)) {
        hasChild = true;
        break;
      }
    }
    if (hasChild && (byMod.get(mod)?.wallMs || 0) === 0 && (byMod.get(mod)?.traces || 0) <= 2) {
      byMod.delete(mod);
    }
  }

  const list = [...byMod.values()];
  const rankErr = (x) => (x.status === 'failed' ? 3 : x.status === 'sorry' ? 2 : x.isWorking ? 1 : 0);
  list.sort((a, b) => {
    if (sortBy === 'slow') {
      if (a.wallMs !== b.wallMs) return b.wallMs - a.wallMs;
      if (a.ts !== b.ts) return b.ts - a.ts;
      return a.module.localeCompare(b.module);
    }
    if (sortBy === 'err') {
      const ra = rankErr(a), rb = rankErr(b);
      if (ra !== rb) return rb - ra;
      if (a.ts !== b.ts) return b.ts - a.ts;
      return a.module.localeCompare(b.module);
    }
    if (sortBy === 'active') {
      const wa = a.isWorking ? 1 : 0, wb = b.isWorking ? 1 : 0;
      if (wa !== wb) return wb - wa;
      if (a.traces !== b.traces) return b.traces - a.traces;
      if (a.ts !== b.ts) return b.ts - a.ts;
      return a.module.localeCompare(b.module);
    }
    const wa = a.isWorking ? 1 : 0, wb = b.isWorking ? 1 : 0;
    if (wa !== wb) return wb - wa;
    if (a.ts !== b.ts) return b.ts - a.ts;
    if (a.traces !== b.traces) return b.traces - a.traces;
    return a.module.localeCompare(b.module);
  });
  return list;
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

export function createLiveUi(ctx) {
  const {
    el,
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
    colabByMod,
    builtWallByMod,
    liveTracesByMod,
    liveActiveByMod,
    mainTraceFreshAt,
    buildSnapshotsByRunId,
    recentMainTraceEvents,
    recentSocTraceEvents,
  } = ctx;

  const livePaneEl = ctx.livePaneEl;
  ensureLiveIntelCss();
  const liveFeedEl = el('live-feed');
  const liveFeedLeanOsEl = el('live-feed-lean-os');
  const liveFeedSocEl = el('live-feed-soc');
  const liveFeedLabEl = el('live-feed-lab');
  const liveSearchEl = el('live-search');
  const liveSearchBarEl = el('live-search-bar');
  const liveSearchToggleEl = el('live-search-toggle');
  const liveJumpStartBtn = el('live-jump-start');
  const liveJumpEndBtn = el('live-jump-end');
  const liveViewModeEl = el('live-view-mode');
  const liveCatChipsEl = el('live-cat-chips');
  const liveTzPillEl = el('live-tz-pill');
  const liveFtrSummaryEl = el('live-ftr-summary');
  const liveHistoryMainEl = el('live-history-main');
  const liveHistoryLeanOsEl = el('live-history-lean-os');
  const liveHistorySocEl = el('live-history-soc');
  const liveHistoryLabEl = el('live-history-lab');
  const liveDotEl = el('live-dot');
  const paneDotEl = el('pane-dot');
  const paneDotMainEl = el('pane-dot-main');
  const paneDotLeanOsEl = el('pane-dot-lean-os');
  const paneDotSocEl = el('pane-dot-soc');
  const riscvDotEl = el('riscv-dot');
  const socDotEl = el('soc-dot');
  const socLiveDotEl = el('soc-live-dot');
  const rvLiveDotEl = el('rv-live-dot');
  const rvLiveLabelEl = el('rv-live-label');
  const liveModeGroupEl = el('live-mode-group');
  const liveStreamsEl = el('live-streams');
  const liveColMainEl = el('live-col-main');
  const liveColLeanOsEl = el('live-col-lean-os');
  const liveColSocEl = el('live-col-soc');
  const liveColLabEl = el('live-col-lab');
  const liveColTelemetryEl = el('live-col-telemetry');
  const liveFeedTelemetryEl = el('live-feed-telemetry');
  const liveNdjsonTopEl = el('live-ndjson-top');
  const liveIntelBarEl = el('live-intel-bar');
  const liveStatusEl = el('live-status-text');
  const liveViewersTopEl = el('live-viewers-top');
  const liveStatusMainEl = el('live-status-main');
  const liveStatusLeanOsEl = el('live-status-lean-os');
  const liveStatusSocEl = el('live-status-soc');
  const liveStatusLabEl = el('live-status-lab');
  const liveStatusTelemetryEl = el('live-status-telemetry');
  const liveViewersMainEl = el('live-viewers-main');
  const liveViewersLeanOsEl = el('live-viewers-lean-os');
  const liveViewersSocEl = el('live-viewers-soc');
  const liveViewersLabEl = el('live-viewers-lab');
  const liveViewersTelemetryEl = el('live-viewers-telemetry');
  const recentLeanOsTraceEvents = [];
  const recentLabTraceEvents = [];

  function renderLiveStatePill(node, state, label = '') {
    if (!node) return;
    const isLive = state === 'live';
    const isReconn = state === 'reconn';
    node.classList.remove('pill-muted', 'is-live', 'is-standby', 'is-reconn');
    node.classList.add('live-state-pill', isLive ? 'is-live' : isReconn ? 'is-reconn' : 'is-standby');
    const txt = label || (isLive ? 'LIVE' : isReconn ? 'RECONNECTING' : 'STANDBY');
    const dot = document.createElement('span');
    dot.className = 'ls-dot';
    dot.setAttribute('aria-hidden', 'true');
    const sp = document.createElement('span');
    sp.className = 'ls-txt';
    sp.textContent = txt;
    node.replaceChildren(dot, sp);
  }

  function renderViewerPill(node, count, roomLabel = '') {
    if (!node) return;
    const n = Number(count) || 0;
    if (n <= 0) {
      node.hidden = true;
      node.replaceChildren();
      return;
    }
    const cnt = document.createElement('span');
    cnt.className = 'live-viewers-cnt';
    cnt.textContent = fmtNum(n);
    node.replaceChildren(createToolGlyphSvg('eye', 'live-eye-ico'), cnt);
    const tip = `${fmtNum(n)} live viewer${n === 1 ? '' : 's'} connected${roomLabel ? ` to ${roomLabel}` : ''}`;
    node.title = tip;
    node.setAttribute('aria-label', tip);
    node.hidden = false;
  }
  const liveRateEl = el('live-rate');
  const liveRateMainEl = el('live-rate-main');
  const liveRateLeanOsEl = el('live-rate-lean-os');
  const liveRateSocEl = el('live-rate-soc');
  const liveRateLabEl = el('live-rate-lab');
  const liveRateTelemetryEl = el('live-rate-telemetry');
  const liveHistoryTelemetryEl = el('live-history-telemetry');
  const liveRigStripEl = el('live-rig-strip');
  const rigBadgeEl = el('rig-badge');
  const rigHostEl = el('rig-host');
  const rigCuEl = el('rig-cu');
  const rigMetricsEl = el('rig-metrics');
  const liveRigSparkEl = el('live-rig-spark');
  const rigSparkAxisEl = el('rig-spark-axis');
  const rigSpecsToggleEl = el('rig-specs-toggle');
  const rigSpecsPanelEl = el('rig-specs-panel');
  const rigInstTabsEl = el('rig-inst-tabs');
  const leanOsRigStripEl = el('lean-os-rig-strip');
  const loRigBadgeEl = el('lo-rig-badge');
  const loRigHostEl = el('lo-rig-host');
  const loRigCuEl = el('lo-rig-cu');
  const loRigMetricsEl = el('lo-rig-metrics');
  const loRigSparkEl = el('lo-rig-spark');
  const loRigSparkAxisEl = el('lo-rig-spark-axis');
  const loRigSpecsToggleEl = el('lo-rig-specs-toggle');
  const loRigSpecsPanelEl = el('lo-rig-specs-panel');

  // Colab Build Rig panel DOM refs (shared between #live rig strip & #telemetry build panel)
  const buildRunSelectEl = el('build-run-select');
  const buildRunBadgeEl = el('build-run-badge');
  const buildCompareBtn = el('build-compare-toggle');
  const buildCompareGridEl = el('build-compare-grid');
  const buildInstanceTabsEl = el('build-instance-tabs');
  const buildAnalyticsStripEl = el('build-analytics-strip');
  const buildSpecGridEl = el('build-spec-grid');
  const buildModBarEl = el('build-mod-bar');
  const buildModulesBodyEl = el('build-modules-body');
  const buildProfilerTopEl = el('build-profiler-top');
  const buildAnalysisDeckEl = el('build-analysis-deck');
  const buildSparkCpuEl = el('build-spark-cpu');
  const buildSparkRamEl = el('build-spark-ram');
  const buildSparkIoEl = el('build-spark-io');
  const spCpuValEl = el('sp-cpu-val');
  const spRamValEl = el('sp-ram-val');
  const spIoValEl = el('sp-io-val');
  const spCpuAxisEl = el('sp-cpu-axis');
  const spRamAxisEl = el('sp-ram-axis');
  const spIoAxisEl = el('sp-io-axis');

  // Lazy O(1) module catalog index (PPL3 rows + tags.json + siliconTheoryMap) for live DAG blast, PP-XXXX, bridge & physics marginalia
  let cachedRowArr = null;
  const rowByPath = new Map();
  const rowByLeaf = new Map();
  const rowByDirPrefix = new Map();
  const tagsByMod = new Map();
  const modByPpTag = new Map();
  let tagsLoaded = false;

  function ensureModuleCatalogIndex() {
    const r = ctx.getRows?.();
    if (Array.isArray(r) && r !== cachedRowArr) {
      cachedRowArr = r;
      rowByPath.clear();
      rowByLeaf.clear();
      rowByDirPrefix.clear();
      for (let i = 0; i < r.length; i++) {
        const p = r[i]?.path;
        if (!p) continue;
        rowByPath.set(p, r[i]);
        const segs = p.split('.');
        const leaf = segs[segs.length - 1];
        if (leaf && (!rowByLeaf.has(leaf) || !r[i].vendored)) rowByLeaf.set(leaf, p);
        for (let k = 2; k < segs.length; k++) {
          const pref = segs.slice(0, k).join('.');
          if (!rowByDirPrefix.has(pref)) rowByDirPrefix.set(pref, p);
        }
      }
    }
    if (!tagsLoaded && typeof ctx.ensureTagsManifestLoaded === 'function') {
      tagsLoaded = true;
      ctx.ensureTagsManifestLoaded().then((doc) => {
        const list = Array.isArray(doc?.tags) ? doc.tags : (Array.isArray(doc) ? doc : []);
        for (const t of list) {
          const id = t?.id || t?.tag;
          const mod = t?.module || t?.path;
          if (!id || !mod) continue;
          if (!modByPpTag.has(id)) modByPpTag.set(id, mod);
          const arr = tagsByMod.get(mod) || [];
          if (!arr.includes(id)) arr.push(id);
          tagsByMod.set(mod, arr);
        }
      }).catch(() => {});
      ctx.ensureSocManifestLoaded?.().catch?.(() => {});
    }
  }

  const richHelpers = {
    resolveLeafFile(file) {
      ensureModuleCatalogIndex();
      if (!file || file.includes('/')) return file;
      const stem = file.replace(/\.lean$/i, '');
      return rowByLeaf.get(stem) || file;
    },
    resolveLeafModule(leaf) {
      ensureModuleCatalogIndex();
      return rowByLeaf.get(leaf) || '';
    },
    resolveDirModule(prefix) {
      ensureModuleCatalogIndex();
      if (rowByPath.has(prefix)) return prefix;
      return rowByDirPrefix.get(prefix) || prefix;
    },
    resolvePpTag(ppId) {
      ensureModuleCatalogIndex();
      return modByPpTag.get(ppId) || '';
    },
  };

  function makeRichOpts(room) {
    return {
      helpers: richHelpers,
      onOpenSource: (target, extra = {}) => openSourceLocation(target, extra.line || 0, room, extra),
      onOpenDoc: (docPath, extra = {}) => ctx.openLeanViewer?.(docPath, { kind: 'md', ...extra }),
      onOpenGlossary: (termId) => ctx.openLeanViewer?.('glossary', { kind: 'glossary', term: termId || '' }),
    };
  }

  function lookupModuleImpact(modPath) {
    if (!modPath) return null;
    ensureModuleCatalogIndex();
    return resolveModuleImpact(modPath, rowByPath, ctx.siliconTheoryMap, tagsByMod);
  }

  const causalEchoTimers = new Map();
  function pulseCausalEcho(targetRoom, label) {
    if (!targetRoom) return;
    const colEl = targetRoom === 'soc' ? liveColSocEl : targetRoom === 'lean-os' ? liveColLeanOsEl : liveColMainEl;
    const hdrEl = colEl?.querySelector?.('.live-col-hdr');
    const tabBtn = livePaneEl?.querySelector?.(`[data-live-mode="${targetRoom}"]`);
    for (const node of [hdrEl, tabBtn]) {
      if (!node) continue;
      node.classList.remove('is-causal-echo');
      void node.offsetWidth;
      node.classList.add('is-causal-echo');
    }
    if (hdrEl) {
      let tag = hdrEl.querySelector('.live-col-echo-tag');
      if (!tag) {
        tag = document.createElement('span');
        tag.className = 'live-col-echo-tag';
        hdrEl.querySelector('.live-col-title')?.appendChild(tag);
      }
      tag.textContent = label || 'L6↔HW ECHO';
    }
    if (causalEchoTimers.has(targetRoom)) clearTimeout(causalEchoTimers.get(targetRoom));
    causalEchoTimers.set(targetRoom, setTimeout(() => {
      hdrEl?.classList.remove('is-causal-echo');
      tabBtn?.classList.remove('is-causal-echo');
      const t = hdrEl?.querySelector('.live-col-echo-tag');
      if (t) t.remove();
      causalEchoTimers.delete(targetRoom);
    }, 3200));
  }

  function openBridgeTarget(bridge) {
    if (!bridge) return;
    if (bridge.view) ctx.switchView(bridge.view);
  }

  function openDispatchDestination(dest) {
    if (!dest?.kind) return;
    if (dest.kind === 'verify') {
      ctx.ensureKernelDrawer?.(true, dest.target);
      return;
    }
    if (!livePaneEl.hidden) ctx.toggleLive(false);
    if (dest.kind === 'journal') {
      const isLatest = !dest.target || dest.target === 'latest';
      history.replaceState(null, '', isLatest ? '#journal' : `#journal/${encodeURIComponent(dest.target)}`);
      if (ctx.openJournalFocus) {
        ctx.openJournalFocus(isLatest ? { latestMilestone: true } : { milestoneId: dest.target });
      } else {
        ctx.switchView('journal');
      }
    } else if (dest.kind === 'lab') {
      const tab = dest.target || 'bell';
      history.replaceState(null, '', tab === 'bell' ? '#lab' : `#lab/${encodeURIComponent(tab)}`);
      ctx.switchView('lab', tab);
    } else if (dest.kind === 'soc') {
      const blk = dest.target && dest.target !== 'soc' && dest.target !== 'true' ? dest.target : null;
      history.replaceState(null, '', blk ? `#soc/${encodeURIComponent(blk)}` : '#soc');
      if (blk && ctx.openSiliconView) ctx.openSiliconView(blk, 'block');
      else ctx.switchView('soc');
    } else if (dest.kind === 'os') {
      history.replaceState(null, '', '#os');
      ctx.switchView('riscv');
    }
  }

  const activeRooms = new Set(['main']); // Multi-select room toggles: 'main', 'lean-os', 'soc' (#38)
  let liveMode = 'main'; // derived: 'parallel' if >=2 rooms else single room name
  let liveViewMode = 'signal'; // 'signal' | 'clean' | 'diag' | 'raw'
  const liveCatFilters = new Set(); // 'think' | 'tool' | 'built' | 'err'
  const expandedBodyKeys = new Set();
  let userStackPref = null; // null = auto (stack when >=2 live rigs), true = pinned open, false = collapsed
  const pinnedStackRunIds = new Set();
  let telTailEvents = [];
  let telTailFetchedAt = 0;
  let telTailFetching = false;
  let lastBuildAnalysisRenderSig = '';
  let lastBuildStackRenderSig = '';
  let stackedFleetState = null;
  let buildKpiNodes = null;

  let buildModFilter = 'all'; // 'all' | 'failed' | 'custom_ax' | 'slowest'
  let currentRenderedBuild = null;
  let selectedBuildRunId = '';
  let seenBuildRunId = '';
  let buildFetchSeq = 0;
  let lastBuildRunsSig = '';
  let lastBuildModRenderSig = '';
  let lastBuildSpecRenderSig = '';
  let lastBuildProfRenderSig = '';
  let buildRenderTimer = null;
  let buildRenderDirty = false;
  let pendingBuildSnap = null;
  let leanOsRigTimer = null;
  let leanOsRigDirty = false;
  const bgBuildFetching = new Set();
  const seenBuildModKeys = new Map();
  const buildModFreshAt = new Map();
  const recentMainSeqSet = new Set();
  const recentSocSeqSet = new Set();

  function liveCatMask() {
    if (!liveCatFilters.size) return 0;
    let mask = 0;
    if (liveCatFilters.has('think')) mask |= 1 << SUB_THINK;
    if (liveCatFilters.has('tool')) mask |= 1 << SUB_TOOL;
    if (liveCatFilters.has('lean')) mask |= 1 << SUB_LEAN;
    if (liveCatFilters.has('built')) mask |= (1 << SUB_BUILT) | (1 << SUB_AXIOM);
    if (liveCatFilters.has('status')) mask |= 1 << SUB_STATUS;
    if (liveCatFilters.has('warn')) mask |= (1 << SUB_WARN) | (1 << SUB_NOTE) | (1 << SUB_HINT);
    if (liveCatFilters.has('err')) mask |= (1 << SUB_ERROR) | (1 << SUB_SORRY);
    return mask;
  }

  function detectSemanticIntel(ev, effSub) {
    // Kernel-verified proofs (SUB_BUILT/SUB_AXIOM) and diagnostics (SUB_ERROR/SUB_SORRY)
    // render their own dedicated Q.E.D. / Fault symbology badges directly in the row body.
    if (effSub === SUB_BUILT || effSub === SUB_AXIOM || effSub === SUB_ERROR || effSub === SUB_SORRY || effSub === SUB_TOOL) {
      return null;
    }
    const t = String(ev?.text || '').toLowerCase();
    if (!t) return null;
    if (/\b(blocker|blocked|panic|timeout)\b/.test(t)) {
      return { label: 'BLOCKER', icon: 'block', cls: 'ev-intel-err' };
    }
    if (/\b(wrong approach|backtrack|revert|discarded)\b/.test(t)) {
      return { label: 'REJECTED', icon: 'tact', cls: 'ev-intel-warn' };
    }
    if (/\b(retry|retrying|fallback|workaround)\b/.test(t)) {
      return { label: 'RETRY', icon: 'sync', cls: 'ev-intel-warn' };
    }
    if (/\b(audit|axiom|guard|gate)\b/.test(t)) {
      return { label: 'AUDIT', icon: 'audit', cls: 'ev-intel-live' };
    }
    if (/\b(next:|next step|plan:|will now)\b/.test(t)) {
      return { label: 'NEXT', icon: 'next', cls: 'ev-intel-live' };
    }
    return null;
  }

  function openSourceLocation(modPath, line = 0, room = 'main', extra = {}) {
    if (!modPath) return;
    if (ctx.openLeanViewer) {
      const opts = { ...extra };
      if (line > 0) opts.line = line;
      if (!opts.repo && (room === 'soc' || room === 'lean-os') && /^(?:rtl|silicon|os|os-aeneas|isa|integration|firmware|crates\/soc-wasm)/i.test(modPath)) {
        opts.repo = 'system';
      }
      ctx.openLeanViewer(modPath, opts);
      return;
    }
    if (room === 'soc' || modPath.startsWith('PhysProofSoC.') || modPath.startsWith('PhysProofSystem.') || modPath.startsWith('rtl/')) {
      ctx.switchView('soc');
    } else if (room === 'lean-os' || modPath.startsWith('PhysProofOS.') || modPath.startsWith('PhysProofISA.') || modPath.startsWith('LeanOS.') || modPath.startsWith('firmware/')) {
      ctx.switchView('riscv');
    }
  }

  function createCtxSourceBtn(srcSpec, room) {
    if (!srcSpec?.target) return null;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ev-src-btn';
    if (!srcSpec.url && srcSpec.kind !== 'md') btn.dataset.leanMod = srcSpec.target;
    btn.textContent = `⊢ ${srcSpec.label || 'SRC'}`;
    btn.title = srcSpec.url
      ? `Open ${srcSpec.url} in Source Viewer`
      : `Open ${srcSpec.target}${srcSpec.repo ? ` (${srcSpec.repo})` : ''} in Source Viewer`;
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openSourceLocation(srcSpec.target, 0, room, {
        repo: srcSpec.repo || '',
        sha: srcSpec.sha || '',
        url: srcSpec.url || '',
        kind: srcSpec.kind || '',
      });
    });
    return btn;
  }

  function renderTraceEventNode(ev, room, sub = null, { inFold = false, rawMode = false, breakthrough = null, onBodyToggle = null, ctxMod = '', useClockOnly = false } = {}) {
    const effSub = sub != null ? sub : classifyEventLight(ev);
    const sm = SUB_META[effSub] || SUB_META[SUB_STATUS];
    const richOpts = makeRichOpts(room);
    const fallbackSrc = resolveLiveEventSourceTarget(ev, room, ctxMod);
    const wrap = document.createElement('div');
    wrap.className = `ev ${sm.cls}${inFold ? ' ev-in-fold' : ''}`;

    const hdr = document.createElement('div');
    hdr.className = 'ev-meta';

    const tag = document.createElement('span');
    tag.className = 'ev-tag';
    if (!rawMode && effSub === SUB_THINK) {
      tag.classList.add('ev-tag-sym');
      tag.dataset.liveTag = sm.tag;
      tag.setAttribute('aria-label', sm.tag);
      tag.appendChild(createToolGlyphSvg('think', 'ev-tag-ico'));
    } else if (!rawMode && effSub === SUB_LEAN) {
      tag.classList.add('ev-lean-pill');
      tag.dataset.liveTag = sm.tag;
      tag.setAttribute('aria-label', 'Lean 4');
      tag.title = 'Lean 4 compiler / Lake toolchain stream';
      tag.appendChild(createLeanLogoSvg());
    } else if (!rawMode) {
      tag.classList.add('ev-tag-pill', sm.tone || 'tp-status');
      tag.dataset.liveTag = sm.tag;
      tag.setAttribute('aria-label', sm.tag);
      if (sm.label) tag.title = sm.label;
      const tCode = document.createElement('span');
      tCode.className = 'ev-tchip-code';
      tCode.textContent = sm.tag;
      tag.append(createToolGlyphSvg(sm.icon || 'status'), tCode);
    } else {
      tag.textContent = sm.tag;
    }

    const ts = document.createElement('span');
    ts.className = 'ev-ts';
    if (rawMode) ts.textContent = fmtDateClock(ev.ts || Date.now(), true);
    else if (useClockOnly) ts.textContent = fmtLiveClockOnly(ev.ts || Date.now());
    else ts.textContent = fmtCompactLiveTs(ev.ts || Date.now());
    const modelTip = ev.model ? ` · ${ev.model}` : '';
    if (ev.seq) ts.title = `Event #${ev.seq}${modelTip} · ${fmtFullLocalUtc(ev.ts || Date.now())}`;
    else ts.title = `${fmtFullLocalUtc(ev.ts || Date.now())}${modelTip}`;

    hdr.append(tag);

    let bodyTxt = ev.text || '';
    const dispatchSpec = !rawMode && effSub === SUB_STATUS ? parseDispatchEvent(bodyTxt, ev.module || '') : null;
    const toolChips = !rawMode && effSub === SUB_TOOL ? parseToolInvocations(bodyTxt) : null;
    const proofReceipt = !rawMode && !dispatchSpec && !toolChips ? parseProofReceipt(bodyTxt, effSub) : null;
    const faultSpec = !rawMode && !dispatchSpec && !toolChips && !proofReceipt ? parseFaultEvent(bodyTxt, effSub, ev.module || '') : null;
    const statusStrip = !rawMode && !dispatchSpec && !toolChips && !proofReceipt && !faultSpec && (effSub === SUB_STATUS || effSub === SUB_LEAN || effSub === SUB_TOOL) ? parseStatusStrip(bodyTxt) : null;
    const isLongStatusCard = Boolean(statusStrip && statusStrip.detail && statusStrip.detail.length > 135);
    const noticeStrip = !rawMode && !dispatchSpec && !toolChips && !proofReceipt && !faultSpec && !statusStrip ? parseNoticeStrip(bodyTxt, effSub, ev.module || '') : null;
    const intel = !rawMode ? detectSemanticIntel(ev, effSub) : null;
    const isStructured2Zone = Boolean(
      !rawMode && (
        (proofReceipt && (proofReceipt.kind === 'lean_os_proved' || proofReceipt.kind === 'superopt_done' || proofReceipt.kind === 'manifest' || proofReceipt.kind === 'soc_pass' || proofReceipt.kind === 'gdsii_pass')) ||
        (faultSpec && faultSpec.isMutant) ||
        (statusStrip && !isLongStatusCard && statusStrip.stageTot >= 2)
      )
    );
    const leanInlineStrip = Boolean(
      !rawMode &&
      effSub === SUB_LEAN &&
      !dispatchSpec &&
      !proofReceipt &&
      !faultSpec &&
      !statusStrip &&
      !intel &&
      bodyTxt.length <= 180 &&
      !bodyTxt.includes('\n')
    );
    const subtypeInlineStrip = Boolean(
      !rawMode &&
      (effSub === SUB_STATUS || effSub === SUB_TOOL || effSub === SUB_BUILT || effSub === SUB_AXIOM) &&
      !dispatchSpec &&
      !toolChips &&
      !proofReceipt &&
      !faultSpec &&
      !statusStrip &&
      !noticeStrip &&
      bodyTxt.length <= 135 &&
      !bodyTxt.includes('\n')
    );
    const isInline = Boolean(!isStructured2Zone && (toolChips || proofReceipt || faultSpec || (statusStrip && !isLongStatusCard) || noticeStrip || leanInlineStrip || subtypeInlineStrip));
    const resolvedMod = dispatchSpec?.module || proofReceipt?.mod || statusStrip?.mod || noticeStrip?.modPath || ev.module || '';
    const impact = !rawMode && resolvedMod ? lookupModuleImpact(resolvedMod) : null;

    const makeModelNode = () => {
      if (!ev.model) return null;
      const shortMdl = rawMode ? ev.model : shortModelTag(ev.model);
      if (!rawMode && isRedundantRoomModel(shortMdl, room)) return null;
      const mdl = document.createElement('span');
      mdl.className = 'ev-mdl';
      mdl.textContent = shortMdl;
      mdl.title = ev.model;
      return mdl;
    };

    if (ev._tel && !rawMode) {
      const spec = ev._telSpec || parseTelemetryEventSpec(ev._tel);
      wrap.classList.add('ev-card-2z');
      const cardHdr = document.createElement('div');
      cardHdr.className = 'ev-card-hdr';
      const mainGrp = document.createElement('span');
      mainGrp.className = 'ev-card-main';
      const bdg = document.createElement('span');
      bdg.className = `ev-tel-badge ${spec.badgeCls}`;
      const bTxt = document.createElement('span');
      bTxt.textContent = spec.badge;
      bdg.append(createToolGlyphSvg(spec.icon || 'wave', 'ev-tchip-ico'), bTxt);
      const tBtn = document.createElement('button');
      tBtn.type = 'button';
      tBtn.className = 'ev-card-title';
      tBtn.textContent = spec.title;
      tBtn.title = `${spec.title} · Open full #telemetry dashboard`;
      tBtn.addEventListener('click', () => {
        if (!livePaneEl.hidden) ctx.toggleLive(false);
        ctx.switchView('telemetry');
      });
      mainGrp.append(bdg, tBtn);
      if (spec.colo) {
        const cEl = document.createElement('span');
        cEl.className = 'ev-tel-colo';
        cEl.textContent = spec.colo;
        cEl.title = `Cloudflare Edge PoP: ${spec.colo}`;
        mainGrp.appendChild(cEl);
      }
      const tail = document.createElement('span');
      tail.className = 'ev-inline-tail';
      tail.appendChild(ts);
      cardHdr.append(mainGrp, tail);
      wrap.appendChild(cardHdr);
      if (spec.route) {
        const subEl = document.createElement('div');
        subEl.className = 'ev-card-sub ev-tel-route';
        subEl.textContent = spec.route;
        wrap.appendChild(subEl);
      }
      if (spec.chips && spec.chips.length) {
        const met = document.createElement('div');
        met.className = 'ev-card-metrics';
        for (const c of spec.chips) {
          const sp = document.createElement('span');
          sp.className = `ev-tel-chip${c.tone ? ` ${c.tone}` : ''}`;
          sp.textContent = c.txt;
          met.appendChild(sp);
        }
        wrap.appendChild(met);
      }
      return wrap;
    }

    if (isStructured2Zone) {
      wrap.classList.add('ev-card-2z');
      if (breakthrough && proofReceipt) wrap.classList.add('ev-breakthrough');
      if (proofReceipt?.isCleanProof) wrap.classList.add('ev-proved');
      else if (faultSpec?.isMutant) wrap.classList.add('ev-sorry');

      const cardHdr = document.createElement('div');
      cardHdr.className = 'ev-card-hdr';
      const main = document.createElement('div');
      main.className = 'ev-card-main';
      const tail = document.createElement('span');
      tail.className = 'ev-meta-r';

      let subTxt = '';
      let durTxt = '';
      const metricPills = [];

      if (proofReceipt) {
        const isBt = Boolean(breakthrough);
        const isMutWin = Boolean(breakthrough?.isMutantSweep);
        const badge = document.createElement('span');
        badge.className = `ev-pr-badge ${isBt ? 'pr-bt' : proofReceipt.tone}`;
        badge.title = isMutWin
          ? `Superopt proved with ${breakthrough.mutantsKilled}/${breakthrough.mutantsKilled} adversarial ROM mutants rejected · ${proofReceipt.raw}`
          : isBt
            ? `Breakthrough after ${breakthrough.attempts} faults · ${proofReceipt.raw}`
            : proofReceipt.raw;
        const bCode = document.createElement('span');
        bCode.className = 'ev-tchip-code';
        bCode.textContent = isMutWin ? 'SUPEROPT' : isBt ? 'BREAKTHROUGH' : proofReceipt.code;
        badge.append(createToolGlyphSvg(isBt ? 'spark' : proofReceipt.icon), bCode);
        main.appendChild(badge);

        const titleTxt = proofReceipt.kind === 'manifest'
          ? (proofReceipt.targetLeaf || proofReceipt.headline)
          : proofReceipt.headline;
        const linkMod = proofReceipt.mod || ev.module || fallbackSrc?.target || '';
        const titleEl = document.createElement(linkMod ? 'button' : 'span');
        if (linkMod) {
          titleEl.type = 'button';
          titleEl.dataset.leanMod = linkMod;
          titleEl.title = `Open ${linkMod} in Lean 4 source viewer`;
          titleEl.addEventListener('click', () => openSourceLocation(linkMod, 0, room));
        }
        titleEl.className = 'ev-card-title';
        titleEl.textContent = titleTxt;
        main.appendChild(titleEl);

        if (proofReceipt.isSuperoptWin && room === 'lean-os') {
          metricPills.push({ isOsBtn: true });
        }

        if (isMutWin) {
          metricPills.push({ cls: 'ev-bt-arc', text: `${breakthrough.mutantsKilled}/${breakthrough.mutantsKilled} mutants killed` });
        } else if (isBt) {
          const dStr = breakthrough.durationMs > 0 ? ` → ${fmtShortElapsed(breakthrough.durationMs)}` : '';
          metricPills.push({ cls: 'ev-bt-arc', text: `${breakthrough.attempts} faults${dStr}` });
        }
        if (proofReceipt.compactPill) metricPills.push({ cls: 'ev-pr-pill', text: proofReceipt.compactPill });
        else if (proofReceipt.kind === 'soc_pass' || proofReceipt.kind === 'gdsii_pass') {
          if (proofReceipt.pill) metricPills.push({ cls: 'ev-pr-pill', text: proofReceipt.pill });
        }
        durTxt = proofReceipt.dur || '';
        subTxt = proofReceipt.summary || '';
      } else if (faultSpec?.isMutant) {
        const badge = document.createElement('span');
        badge.className = `ev-fc-badge ${faultSpec.tone}`;
        badge.title = `${faultSpec.label} · ${faultSpec.raw}`;
        const bCode = document.createElement('span');
        bCode.className = 'ev-tchip-code';
        bCode.textContent = 'REJ';
        badge.append(createToolGlyphSvg('guard'), bCode);
        main.appendChild(badge);

        const linkMod = faultSpec.modPath || ev.module || fallbackSrc?.target || '';
        const titleEl = document.createElement(linkMod ? 'button' : 'span');
        if (linkMod) {
          titleEl.type = 'button';
          titleEl.dataset.leanMod = linkMod;
          titleEl.title = `Open ${linkMod} in Lean 4 source viewer`;
          titleEl.addEventListener('click', () => openSourceLocation(linkMod, 0, room));
        }
        titleEl.className = 'ev-card-title';
        titleEl.textContent = faultSpec.candidate || faultSpec.fileLeaf;
        main.appendChild(titleEl);

        if (faultSpec.stats) metricPills.push({ cls: 'ev-bt-arc', text: faultSpec.stats });
        if (faultSpec.hasCx) metricPills.push({ cls: 'ev-impact-chip', text: 'decide ✕' });
        durTxt = faultSpec.dur || '';
        subTxt = faultSpec.summary || faultSpec.msg;
      } else if (statusStrip) {
        const badge = document.createElement('span');
        badge.className = `ev-st-badge ${statusStrip.tone}`;
        badge.title = statusStrip.raw;
        const bCode = document.createElement('span');
        bCode.className = 'ev-tchip-code';
        bCode.textContent = statusStrip.code;
        badge.append(createToolGlyphSvg(statusStrip.icon), bCode);
        main.appendChild(badge);

        if (statusStrip.stageTot >= 2 && statusStrip.stageTot <= 8) {
          const pips = document.createElement('span');
          pips.className = 'ev-soc-pips';
          pips.title = `Pipeline stage ${statusStrip.stageFrac}`;
          for (let k = 1; k <= statusStrip.stageTot; k++) {
            const p = document.createElement('span');
            p.className = `ev-soc-pip${k < statusStrip.stageIdx ? ' is-done' : k === statusStrip.stageIdx ? ' is-cur' : ''}`;
            pips.appendChild(p);
          }
          main.appendChild(pips);
        }

        const modTarget = statusStrip.mod || ev.module || fallbackSrc?.target || '';
        const modLabel = modTarget
          ? (modTarget.includes('/') ? (modTarget.split('/').pop() || modTarget) : (modTarget.split('.').pop() || modTarget))
          : statusStrip.stageFrac;
        const titleEl = document.createElement(modTarget ? 'button' : 'span');
        if (modTarget) {
          titleEl.type = 'button';
          titleEl.dataset.leanMod = modTarget;
          titleEl.title = `Open ${modTarget} in Source Viewer`;
          titleEl.addEventListener('click', () => openSourceLocation(modTarget, 0, room));
        }
        titleEl.className = 'ev-card-title';
        titleEl.textContent = modLabel;
        main.appendChild(titleEl);
        subTxt = statusStrip.stageDesc || statusStrip.detail;
      }

      const mdlNode = makeModelNode();
      if (mdlNode) tail.appendChild(mdlNode);
      if (durTxt) {
        const dEl = document.createElement('span');
        dEl.className = 'ev-card-dur';
        dEl.textContent = durTxt;
        dEl.title = `Kernel verification time: ${durTxt}`;
        tail.appendChild(dEl);
      }
      tail.appendChild(ts);
      cardHdr.append(main, tail);
      wrap.appendChild(cardHdr);

      if (metricPills.length) {
        const mRow = document.createElement('div');
        mRow.className = 'ev-card-metrics';
        for (const mp of metricPills) {
          if (mp.isOsBtn) {
            const osBtn = document.createElement('button');
            osBtn.type = 'button';
            osBtn.className = 'ev-os-sim-btn';
            osBtn.textContent = '▶ BOOT IN #OS';
            osBtn.title = 'Boot verified ROM inside #os RV64GC cockpit';
            osBtn.addEventListener('click', (e) => { e.stopPropagation(); ctx.switchView('riscv'); });
            mRow.appendChild(osBtn);
          } else {
            const sp = document.createElement('span');
            sp.className = mp.cls;
            sp.textContent = mp.text;
            mRow.appendChild(sp);
          }
        }
        wrap.appendChild(mRow);
      }

      if (subTxt) {
        const subEl = document.createElement('div');
        subEl.className = 'ev-card-sub';
        appendRichLiveText(subEl, subTxt, { ...richOpts, maxGlossary: 3 });
        wrap.appendChild(subEl);
      }
      return wrap;
    }

    if (isLongStatusCard) {
      const stBadge = document.createElement('span');
      stBadge.className = `ev-tag ev-st-badge ${statusStrip.tone}`;
      stBadge.dataset.liveTag = sm.tag;
      stBadge.title = statusStrip.raw;
      const stCode = document.createElement('span');
      stCode.className = 'ev-tchip-code';
      stCode.textContent = statusStrip.code;
      stBadge.append(createToolGlyphSvg(statusStrip.icon), stCode);
      hdr.replaceChild(stBadge, tag);
    }

    if (dispatchSpec) {
      wrap.classList.add('ev-dispatch');
      const tail = document.createElement('span');
      tail.className = 'ev-meta-r';
      const dMdl = makeModelNode();
      if (dMdl) tail.appendChild(dMdl);
      tail.appendChild(ts);
      const frag = buildDispatchCardFragment(dispatchSpec, {
        impact,
        onOpenMod: (m) => openSourceLocation(m, 0, room),
        onOpenBridge: openBridgeTarget,
        onOpenDest: openDispatchDestination,
        richOpts,
      });
      const headRow = frag.querySelector('.ev-dp-head');
      if (headRow) {
        if (!dispatchSpec.module) {
          const ctxBtn = createCtxSourceBtn(fallbackSrc, room);
          if (ctxBtn) tail.insertBefore(ctxBtn, tail.firstChild);
        }
        headRow.appendChild(tail);
      }
      wrap.appendChild(frag);
      return wrap;
    }

    if (breakthrough && proofReceipt) {
      wrap.classList.add('ev-breakthrough');
    }
    if (proofReceipt?.isCleanProof) {
      wrap.classList.add('ev-proved');
      tag.textContent = proofReceipt.code === 'PASS' ? 'PASS' : 'PROVED';
    } else if (!rawMode && effSub === SUB_BUILT && bodyTxt.startsWith('⚠ ')) {
      if (!proofReceipt) bodyTxt = bodyTxt.slice(2);
      const sw = document.createElement('span');
      sw.className = 'ev-subwarn';
      sw.textContent = 'WARN';
      sw.title = 'Built with compiler warnings (click folded notices below to inspect)';
      hdr.append(sw);
    } else if (faultSpec && (effSub === SUB_STATUS || effSub === SUB_LEAN)) {
      wrap.classList.add(faultSpec.tone === 'fc-sorry' ? 'ev-sorry' : 'ev-error');
    }

    if (intel) {
      const it = document.createElement('span');
      it.className = `ev-intel ${intel.cls}`;
      if (intel.icon) it.appendChild(createToolGlyphSvg(intel.icon, 'ev-intel-ico'));
      const itLbl = document.createElement('span');
      itLbl.textContent = intel.label;
      it.appendChild(itLbl);
      hdr.append(it);
    }

    const modAlreadyShown = Boolean(
      (proofReceipt && (proofReceipt.mod || proofReceipt.headline)) ||
      (faultSpec && faultSpec.fileLeaf) ||
      (statusStrip && statusStrip.mod) ||
      (noticeStrip && noticeStrip.fileLeaf)
    );

    const makeModNode = () => {
      if (!ev.module || ev.module === 'PhysProof.git' || (isInline && modAlreadyShown)) return null;
      const mod = document.createElement('button');
      mod.type = 'button';
      mod.className = 'ev-mod';
      mod.dataset.leanMod = ev.module;
      const compactMod = isInline || activeRooms.size >= 2;
      mod.textContent = compactMod ? (ev.module.split(/[./]/).pop() || ev.module) : ev.module;
      mod.title = `${ev.module} · Open in Source Viewer (Shift+click for Graph/Cockpit)`;
      mod.addEventListener('click', (clickEv) => {
        clickEv.stopPropagation();
        if (!clickEv.shiftKey && ctx.openLeanViewer) {
          openSourceLocation(ev.module, 0, room);
          return;
        }
        if (room === 'soc' || ev.module.startsWith('PhysProofSoC.') || ev.module.startsWith('PhysProofSystem.') || ev.module.startsWith('rtl/') || ev.module.startsWith('crates/soc-wasm')) {
          ctx.switchView('soc');
          return;
        }
        if (room === 'lean-os' || ev.module.startsWith('PhysProofOS.') || ev.module.startsWith('PhysProofISA.') || ev.module.startsWith('LeanOS.') || ev.module.startsWith('firmware/')) {
          ctx.switchView('riscv');
          return;
        }
        const gc = ctx.getGraphController();
        if (ctx.getCurrentMode() === 'graph' && gc) {
          if (isCompactViewport() && !livePaneEl.hidden) ctx.toggleLive(false);
          gc.flyToModule(ev.module, { select: true, targetZoom: 2.5 });
          return;
        }
        ctx.focusIndexQuery(ev.module);
      });
      return mod;
    };

    const bodyKey = `${room}:${ev.seq || 0}:${ev.ts || 0}`;
    const shownBodyTxt = isLongStatusCard ? statusStrip.detail : bodyTxt;
    const isLong = !rawMode && !isInline && (shownBodyTxt.length > 180 || (shownBodyTxt.match(/\n/g) || []).length >= 3);
    const isExpanded = expandedBodyKeys.has(bodyKey);

    const body = document.createElement('div');
    if (toolChips) {
      body.className = 'ev-body ev-body-tools';
      body.appendChild(buildToolChipsFragment(toolChips));
    } else if (proofReceipt) {
      body.className = 'ev-body ev-body-proof';
      body.appendChild(buildProofReceiptFragment(proofReceipt, (m) => openSourceLocation(m, 0, room), {
        breakthrough,
        impact,
        onOpenBridge: openBridgeTarget,
        richOpts,
      }));
    } else if (faultSpec) {
      body.className = 'ev-body ev-body-fault';
      body.appendChild(buildFaultFragment(faultSpec, (m, ln) => openSourceLocation(m, ln, room), richOpts));
    } else if (statusStrip && !isLongStatusCard) {
      body.className = 'ev-body ev-body-status';
      body.appendChild(buildStatusStripFragment(statusStrip, (m) => openSourceLocation(m, 0, room), richOpts));
    } else if (noticeStrip) {
      body.className = 'ev-body ev-body-notice';
      body.appendChild(buildNoticeStripFragment(noticeStrip, (m, ln) => openSourceLocation(m, ln, room), richOpts));
    } else if (leanInlineStrip) {
      const leanJob = parseLeanJobLine(bodyTxt);
      body.className = leanJob ? 'ev-body ev-body-lean is-lean-job' : 'ev-body ev-body-lean';
      body.appendChild(buildLeanStripFragment(bodyTxt, richOpts, leanJob));
    } else if (subtypeInlineStrip) {
      body.className = 'ev-body ev-body-status';
      body.appendChild(buildSubtypeInlineFragment(sm, bodyTxt, richOpts));
    } else if (!rawMode && effSub === SUB_THINK) {
      body.className = `ev-body ev-body-think${isLong && !isExpanded ? ' is-clamped' : ''}`;
      body.appendChild(buildThinkFragment(bodyTxt, richOpts));
    } else if (isLongStatusCard) {
      body.className = `ev-body ev-body-st-card${isLong && !isExpanded ? ' is-clamped' : ''}`;
      appendRichLiveText(body, statusStrip.detail, { ...richOpts, maxGlossary: 4 });
    } else {
      body.className = `ev-body${isLong && !isExpanded ? ' is-clamped' : ''}`;
      appendRichLiveText(body, bodyTxt, { ...richOpts, maxGlossary: rawMode ? 2 : 4 });
    }

    const bodyHasSrcLink = Boolean(body.querySelector('.ev-pr-mod, .ev-loc-btn, .ev-inline-src, .ev-gh-link, .ev-lean-pkg.is-link, .ev-doc-link'));

    if (isInline) {
      // Single-line compact layout: [PILLS/RECEIPT/FAULT...] [MOD/SRC MODEL TIME]
      wrap.classList.add('ev-inline');
      if (toolChips && toolChips.every((c) => c.tone === 'tc-hud')) wrap.classList.add('ev-hud-quiet');
      const tailMod = leanInlineStrip && bodyHasSrcLink ? null : makeModNode();
      if (leanInlineStrip && bodyHasSrcLink && ev.module && ev.module !== 'PhysProof.git') {
        ts.title = `Target: ${ev.module} · ${ts.title}`;
      }
      const tailSrc = !tailMod && !bodyHasSrcLink ? createCtxSourceBtn(fallbackSrc, room) : null;
      const tailMdl = makeModelNode();
      const inlineTail = document.createElement('span');
      inlineTail.className = 'ev-inline-tail';
      if (tailMod) inlineTail.appendChild(tailMod);
      else if (tailSrc) inlineTail.appendChild(tailSrc);
      if (tailMdl) inlineTail.appendChild(tailMdl);
      inlineTail.appendChild(ts);
      wrap.append(body, inlineTail);
      if (breakthrough && impact?.physicsNote) {
        const pn = document.createElement('div');
        pn.className = 'ev-physics-note';
        const pl = document.createElement('strong');
        pl.textContent = 'PHYSICS';
        pn.appendChild(pl);
        appendRichLiveText(pn, impact.physicsNote, { ...richOpts, maxGlossary: 2 });
        wrap.appendChild(pn);
      }
    } else {
      const modNode = makeModNode();
      const ctxSrcBtn = !modNode ? createCtxSourceBtn(fallbackSrc, room) : null;
      const mdlNode = makeModelNode();
      if (modNode) hdr.appendChild(modNode);
      else if (ctxSrcBtn) hdr.appendChild(ctxSrcBtn);
      if (!rawMode && impact?.bridge && (effSub === SUB_THINK || effSub === SUB_LEAN)) {
        const br = document.createElement('button');
        br.type = 'button';
        br.className = 'ev-impact-chip ic-bridge';
        br.textContent = impact.bridge.label;
        br.title = `${impact.bridge.detail} — click to inspect`;
        br.addEventListener('click', (e) => { e.stopPropagation(); openBridgeTarget(impact.bridge); });
        hdr.appendChild(br);
      }
      const tail = document.createElement('span');
      tail.className = 'ev-meta-r';
      if (mdlNode) tail.appendChild(mdlNode);
      tail.appendChild(ts);
      hdr.appendChild(tail);
      wrap.append(hdr, body);
    }
    if (isLong) {
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = `ev-expand-btn${isExpanded ? ' is-open' : ''}`;
      toggleBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
      const lenLabel = fmtNum(bodyTxt.length);
      const tipLabel = isExpanded
        ? `Collapse trace (${lenLabel} chars)`
        : `Expand full trace (${lenLabel} chars)`;
      toggleBtn.title = tipLabel;
      toggleBtn.setAttribute('aria-label', tipLabel);
      const caret = document.createElement('span');
      caret.className = 'ev-expand-caret';
      caret.setAttribute('aria-hidden', 'true');
      caret.textContent = isExpanded ? '▴' : '▾';
      toggleBtn.append(createExpandDotsSvg(), caret);
      toggleBtn.addEventListener('click', () => {
        if (expandedBodyKeys.has(bodyKey)) expandedBodyKeys.delete(bodyKey);
        else expandedBodyKeys.add(bodyKey);
        onBodyToggle?.(ev.seq || 0);
      });
      wrap.appendChild(toggleBtn);
    }
    return wrap;
  }

  function renderFoldRowNode(item, room, onToggle, ctxMod = '', useClockOnly = false) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ev-fold${item.expanded ? ' is-open' : ''}`;
    btn.setAttribute('aria-expanded', item.expanded ? 'true' : 'false');

    const caret = document.createElement('span');
    caret.className = 'ev-fold-caret';
    caret.setAttribute('aria-hidden', 'true');
    caret.textContent = item.expanded ? '▾' : '▸';

    const fullParts = [];
    const detail = document.createElement('span');
    detail.className = 'ev-fold-parts';
    const foldSpecs = [
      [item.counts.warn, 'warn', 'w', 'ev-fp-warn'],
      [item.counts.note, 'note', 'n', 'ev-fp-note'],
      [item.counts.hint, 'hint', 'h', 'ev-fp-hint'],
      [item.counts.step, 'step', 's', 'ev-fp-step'],
    ];
    for (const [n, iconName, suffix, cls] of foldSpecs) {
      if (!n) continue;
      fullParts.push(`${n} ${iconName}`);
      const chip = document.createElement('span');
      chip.className = `ev-fp-chip ${cls}`;
      chip.append(createToolGlyphSvg(iconName, 'ev-fp-ico'), document.createTextNode(`${n}${suffix}`));
      detail.appendChild(chip);
    }

    btn.append(caret, detail);
    const foldTarget = (item.mod && item.mod !== 'PhysProof.git')
      ? { target: item.mod, label: (() => { const s = item.mod.split('.'); return s.length > 2 ? s.slice(-2).join('.') : item.mod.replace(/^PhysProof\./, ''); })() }
      : resolveLiveEventSourceTarget({ text: '', module: '' }, room, ctxMod);
    if (foldTarget?.target) {
      const modEl = document.createElement('span');
      modEl.className = 'ev-fold-mod is-link';
      modEl.dataset.leanMod = foldTarget.target;
      modEl.textContent = item.multiMod ? `⊢ ${foldTarget.label}…` : `⊢ ${foldTarget.label}`;
      modEl.title = `Open ${foldTarget.target} in Source Viewer`;
      modEl.addEventListener('click', (ev) => {
        ev.stopPropagation();
        openSourceLocation(foldTarget.target, 0, room, { repo: foldTarget.repo || '' });
      });
      btn.append(modEl);
    }
    if (item.latestTs) {
      const tsEl = document.createElement('span');
      tsEl.className = 'ev-fold-ts';
      tsEl.textContent = useClockOnly ? fmtLiveClockOnly(item.latestTs) : fmtCompactLiveTs(item.latestTs);
      tsEl.title = fmtFullLocalUtc(item.latestTs);
      btn.append(tsEl);
    }
    const foldTip = item.expanded
      ? `Collapse ${item.count} compiler chatter lines (${fullParts.join(' · ')})`
      : `Expand ${item.count} lines (${fullParts.join(' · ')}) inline`;
    btn.title = foldTip;
    btn.setAttribute('aria-label', foldTip);
    btn.addEventListener('click', () => onToggle(item.key));
    return btn;
  }

  function renderBurstRowNode(item, room, onToggle, useClockOnly = false) {
    const row = document.createElement('div');
    row.className = `ev-burst ${item.fault.tone}${item.expanded ? ' is-open' : ''}`;

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'ev-burst-toggle';
    toggle.setAttribute('aria-expanded', item.expanded ? 'true' : 'false');
    toggle.title = item.expanded
      ? `Collapse ${item.count} ${item.fault.label.toLowerCase()} diagnostics`
      : `Expand ${item.count} ${item.fault.label.toLowerCase()} diagnostics inline`;

    const caret = document.createElement('span');
    caret.className = 'ev-fold-caret';
    caret.textContent = item.expanded ? '▾' : '▸';

    const badge = document.createElement('span');
    badge.className = `ev-fc-badge ${item.fault.tone}`;
    const code = document.createElement('span');
    code.className = 'ev-tchip-code';
    code.textContent = item.fault.code;
    const cnt = document.createElement('span');
    cnt.className = 'ev-tchip-cnt';
    cnt.textContent = `×${item.count}`;
    badge.append(createToolGlyphSvg(item.fault.icon), code, cnt);

    const fileEl = document.createElement('span');
    fileEl.className = 'ev-burst-file is-link';
    if (item.modPath) fileEl.dataset.leanMod = item.modPath;
    fileEl.textContent = item.fileLeaf;
    fileEl.title = `Open ${item.modPath || item.fileLeaf} in Source Viewer`;
    fileEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openSourceLocation(item.modPath || item.fileLeaf, item.lines?.[0]?.line || 0, room);
    });

    toggle.append(caret, badge, fileEl);
    toggle.addEventListener('click', () => onToggle(item.key));
    row.appendChild(toggle);

    if (item.lines && item.lines.length) {
      const lnWrap = document.createElement('span');
      lnWrap.className = 'ev-burst-lines';
      for (const ln of item.lines.slice(0, 8)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ev-loc-btn ev-burst-ln';
        b.textContent = `:${ln.line}`;
        b.title = `Jump to ${item.fileLeaf} line ${ln.line} in Lean 4 viewer`;
        b.addEventListener('click', () => openSourceLocation(item.modPath, ln.line, room));
        lnWrap.appendChild(b);
      }
      if (item.lines.length > 8) {
        const more = document.createElement('span');
        more.className = 'ev-burst-more';
        more.textContent = `+${item.lines.length - 8}`;
        lnWrap.appendChild(more);
      }
      row.appendChild(lnWrap);
    }

    if (item.latestTs) {
      const tsEl = document.createElement('span');
      tsEl.className = 'ev-fold-ts';
      tsEl.textContent = useClockOnly ? fmtLiveClockOnly(item.latestTs) : fmtCompactLiveTs(item.latestTs);
      tsEl.title = fmtFullLocalUtc(item.latestTs);
      row.appendChild(tsEl);
    }
    return row;
  }

  function renderMutantSweepRowNode(item, room, onToggle, useClockOnly = false) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ev-mut-sweep${item.expanded ? ' is-open' : ''}`;
    btn.setAttribute('aria-expanded', item.expanded ? 'true' : 'false');
    btn.title = item.expanded
      ? `Collapse ${item.count} rejected adversarial ROM mutants`
      : `Expand ${item.count} rejected adversarial ROM mutants to inspect each injected bug & counterexample`;

    const caret = document.createElement('span');
    caret.className = 'ev-fold-caret';
    caret.textContent = item.expanded ? '▾' : '▸';

    const badge = document.createElement('span');
    badge.className = 'ev-mut-badge';
    const bTxt = document.createElement('span');
    bTxt.textContent = `${item.count}/${item.count} MUTANTS`;
    badge.append(createToolGlyphSvg('guard', 'ev-fp-ico'), bTxt);

    const modEl = document.createElement('span');
    modEl.className = 'ev-mut-mod is-link';
    if (item.modPath) modEl.dataset.leanMod = item.modPath;
    modEl.textContent = item.modLeaf;
    modEl.title = `Open ${item.modPath || item.modLeaf} in Source Viewer`;
    modEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (item.modPath) openSourceLocation(item.modPath, 0, room);
    });

    const cands = document.createElement('span');
    cands.className = 'ev-mut-cands';
    const shortCands = (item.candidates || []).map((c) => c.replace(/^cand\d+_/, '')).join(' · ');
    cands.textContent = shortCands;

    btn.append(caret, badge, modEl, cands);
    if (item.latestTs) {
      const tsEl = document.createElement('span');
      tsEl.className = 'ev-fold-ts';
      tsEl.textContent = useClockOnly ? fmtLiveClockOnly(item.latestTs) : fmtCompactLiveTs(item.latestTs);
      tsEl.title = fmtFullLocalUtc(item.latestTs);
      btn.appendChild(tsEl);
    }
    btn.addEventListener('click', () => onToggle(item.key));
    return btn;
  }

  function renderDaySepRowNode(item) {
    const elSep = document.createElement('div');
    elSep.className = 'ev-day-sep';
    elSep.setAttribute('role', 'separator');
    elSep.textContent = item.label;
    return elSep;
  }

  function renderToolBurstRowNode(item, room, onToggle, ctxMod = '', useClockOnly = false) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ev ev-tool ev-inline ev-tool-burst${item.expanded ? ' is-open' : ''}`;
    btn.setAttribute('aria-expanded', item.expanded ? 'true' : 'false');
    btn.title = item.expanded
      ? `Collapse ${item.count} consecutive tool turns`
      : `Expand ${item.count} consecutive tool turns inline`;

    const caret = document.createElement('span');
    caret.className = 'ev-fold-caret';
    caret.textContent = item.expanded ? '▾' : '▸';

    const ts = document.createElement('span');
    ts.className = 'ev-ts';
    ts.textContent = item.latestTs ? (useClockOnly ? fmtLiveClockOnly(item.latestTs) : fmtCompactLiveTs(item.latestTs)) : '';
    if (item.latestTs) ts.title = fmtFullLocalUtc(item.latestTs);

    const strip = document.createElement('span');
    strip.className = 'ev-body ev-body-tools';
    strip.appendChild(buildToolChipsFragment(item.chips));

    const turns = document.createElement('span');
    turns.className = 'ev-tb-cnt';
    turns.textContent = `${item.count}t`;

    const inlineTail = document.createElement('span');
    inlineTail.className = 'ev-inline-tail';
    const tbSrc = resolveLiveEventSourceTarget({ text: '', module: '' }, room, ctxMod);
    if (tbSrc?.target) {
      const sSpan = document.createElement('span');
      sSpan.className = 'ev-src-btn';
      sSpan.dataset.leanMod = tbSrc.target;
      sSpan.textContent = `⊢ ${tbSrc.label}`;
      sSpan.title = `Open ${tbSrc.target} in Source Viewer`;
      sSpan.addEventListener('click', (ev) => {
        ev.stopPropagation();
        openSourceLocation(tbSrc.target, 0, room, { repo: tbSrc.repo || '' });
      });
      inlineTail.appendChild(sSpan);
    }
    inlineTail.appendChild(turns);
    if (item.model) {
      const mdl = document.createElement('span');
      mdl.className = 'ev-mdl';
      mdl.textContent = shortModelTag(item.model);
      mdl.title = item.model;
      inlineTail.appendChild(mdl);
    }
    if (item.latestTs) inlineTail.appendChild(ts);
    btn.append(caret, strip, inlineTail);
    btn.addEventListener('click', () => onToggle(item.key));
    return btn;
  }

  function drawSparkline(canvas, seriesList, maxVal, isLive = false, opts = null) {
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(60, Math.floor(canvas.clientWidth || canvas.width || 180));
    const cssH = Math.max(18, Math.floor(canvas.clientHeight || canvas.height || 32));
    const bw = Math.round(cssW * dpr);
    const bh = Math.round(cssH * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    const w = cssW;
    const h = cssH;
    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, w, h);
    ctx2d.fillStyle = '#020305';
    ctx2d.fillRect(0, 0, w, h);

    ctx2d.strokeStyle = '#12161e';
    ctx2d.lineWidth = 1;
    ctx2d.beginPath();
    const gridFracs = h >= 44 ? [0.25, 0.5, 0.75] : [0.5];
    for (const f of gridFracs) {
      const gy = Math.round(h * f) + 0.5;
      ctx2d.moveTo(0, gy);
      ctx2d.lineTo(w, gy);
    }
    const tsArr = Array.isArray(opts?.timestamps) ? opts.timestamps : null;
    const t0 = tsArr && tsArr.length >= 2 ? Number(tsArr[0] || 0) : 0;
    const t1 = tsArr && tsArr.length >= 2 ? Number(tsArr[tsArr.length - 1] || 0) : 0;
    const hasTimeAxis = Boolean(t0 > 0 && t1 > t0);
    if (hasTimeAxis) {
      for (const f of [0.25, 0.5, 0.75]) {
        const gx = Math.round(w * f) + 0.5;
        ctx2d.moveTo(gx, 0);
        ctx2d.lineTo(gx, h);
      }
    }
    ctx2d.stroke();

    let top = maxVal || 0;
    if (!top) {
      for (const s of seriesList) {
        for (const v of s.vals) if (v > top) top = v;
      }
      top = Math.max(top * 1.15, 1);
    }

    const sharedSparkWasm = ctx.getSharedSparkWasm();
    const maxBins = Math.min(512, Math.max(64, Math.round(w)));
    const padY = 3;
    const usableH = Math.max(4, h - padY * 2);
    const valToY = (v) => h - padY - (Math.max(0, Math.min(top, v)) / top) * usableH;

    for (const s of seriesList) {
      const vals = s.vals;
      if (!vals || vals.length < 2) continue;
      let endX = 0;
      let endY = 0;
      let firstX = 0;
      let ptsXY = null;
      if (hasTimeAxis && tsArr.length === vals.length) {
        const span = t1 - t0;
        const n = vals.length;
        if (n <= maxBins) {
          ptsXY = new Float32Array(n * 2);
          for (let i = 0; i < n; i++) {
            const x = Math.max(0, Math.min(w, ((Number(tsArr[i] || t0) - t0) / span) * w));
            ptsXY[i * 2] = x;
            ptsXY[i * 2 + 1] = valToY(vals[i]);
          }
        } else {
          // Downsample preserving exact endpoints and peak envelope per pixel column
          const bins = maxBins;
          const out = [];
          let curBin = -1;
          let binSumX = 0;
          let binMaxV = -Infinity;
          let binCnt = 0;
          const flushBin = () => {
            if (!binCnt) return;
            out.push(binSumX / binCnt, valToY(binMaxV));
            binSumX = 0;
            binMaxV = -Infinity;
            binCnt = 0;
          };
          for (let i = 0; i < n; i++) {
            const xf = Math.max(0, Math.min(1, (Number(tsArr[i] || t0) - t0) / span));
            const b = Math.min(bins - 1, Math.floor(xf * bins));
            if (b !== curBin && curBin !== -1) flushBin();
            curBin = b;
            binSumX += xf * w;
            if (vals[i] > binMaxV) binMaxV = vals[i];
            binCnt++;
          }
          flushBin();
          if (out.length >= 4) {
            out[0] = 0;
            out[1] = valToY(vals[0]);
            out[out.length - 2] = w;
            out[out.length - 1] = valToY(vals[n - 1]);
            ptsXY = out;
          }
        }
      }
      const proj = !ptsXY && sharedSparkWasm ? sharedSparkWasm.projectSparkline(vals, maxBins, w, h, top) : null;
      const traceLine = () => {
        ctx2d.beginPath();
        if (ptsXY && ptsXY.length >= 4) {
          firstX = ptsXY[0];
          ctx2d.moveTo(ptsXY[0], ptsXY[1]);
          for (let i = 2; i < ptsXY.length; i += 2) ctx2d.lineTo(ptsXY[i], ptsXY[i + 1]);
          endX = ptsXY[ptsXY.length - 2];
          endY = ptsXY[ptsXY.length - 1];
        } else if (proj && proj.pts >= 2) {
          const xy = proj.xy;
          firstX = xy[0];
          ctx2d.moveTo(xy[0], xy[1]);
          for (let i = 1; i < proj.pts; i++) ctx2d.lineTo(xy[i * 2], xy[i * 2 + 1]);
          endX = xy[(proj.pts - 1) * 2];
          endY = xy[(proj.pts - 1) * 2 + 1];
        } else {
          const step = w / Math.max(1, vals.length - 1);
          firstX = 0;
          for (let i = 0; i < vals.length; i++) {
            const x = i * step;
            const y = valToY(vals[i]);
            if (i === 0) ctx2d.moveTo(x, y);
            else ctx2d.lineTo(x, y);
            endX = x;
            endY = y;
          }
        }
      };

      // Translucent vertical area fill under each live series
      traceLine();
      ctx2d.lineTo(endX, h);
      ctx2d.lineTo(firstX, h);
      ctx2d.closePath();
      const grad = ctx2d.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, s.color);
      grad.addColorStop(1, 'transparent');
      ctx2d.save();
      ctx2d.globalAlpha = 0.16;
      ctx2d.fillStyle = grad;
      ctx2d.fill();
      ctx2d.restore();

      // Crisp primary curve
      traceLine();
      ctx2d.strokeStyle = s.color;
      ctx2d.lineWidth = 1.5;
      ctx2d.stroke();

      if (isLive && opts?.scrubIdx == null) {
        ctx2d.save();
        ctx2d.globalAlpha = 0.28;
        ctx2d.fillStyle = s.color;
        ctx2d.beginPath();
        ctx2d.arc(Math.min(w - 3, endX), endY, 4.2, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.globalAlpha = 1;
        ctx2d.beginPath();
        ctx2d.arc(Math.min(w - 3, endX), endY, 2, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }
    }

    // Subtle Y-scale ceiling/floor micro labels on inner left edge
    if (opts?.yTopLabel && h >= 28) {
      ctx2d.save();
      ctx2d.font = '600 8px "Google Sans Code", ui-monospace, monospace';
      ctx2d.fillStyle = 'rgba(148,163,184,0.42)';
      ctx2d.textBaseline = 'top';
      ctx2d.fillText(opts.yTopLabel, 3, 2);
      ctx2d.textBaseline = 'bottom';
      ctx2d.fillText('0', 3, h - 1);
      ctx2d.restore();
    }

    // Interactive hover scrub crosshair + sample markers
    if (opts?.scrubIdx != null && opts.scrubFrac != null) {
      const sx = Math.max(1, Math.min(w - 1, Math.round(opts.scrubFrac * w) + 0.5));
      ctx2d.save();
      ctx2d.strokeStyle = 'rgba(226,232,240,0.45)';
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(sx, 0);
      ctx2d.lineTo(sx, h);
      ctx2d.stroke();
      for (const s of seriesList) {
        const v = s.vals?.[opts.scrubIdx];
        if (v == null) continue;
        const sy = valToY(v);
        ctx2d.globalAlpha = 0.32;
        ctx2d.fillStyle = s.color;
        ctx2d.beginPath();
        ctx2d.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.globalAlpha = 1;
        ctx2d.beginPath();
        ctx2d.arc(sx, sy, 2.2, 0, Math.PI * 2);
        ctx2d.fill();
      }
      ctx2d.restore();
    }
  }

  function renderSparkTimeAxis(axisEl, axisInfo, isRunning) {
    if (!axisEl) return;
    if (!axisInfo) {
      if (axisEl._lastAxisSig !== '') {
        axisEl._lastAxisSig = '';
        axisEl.replaceChildren();
      }
      return;
    }
    const axisSig = `${axisInfo.startLabel}|${axisInfo.spanS >= 20 ? `${axisInfo.q1Label}|${axisInfo.midLabel}|${axisInfo.q3Label}` : ''}|${axisInfo.endLabel}|${axisInfo.spanLabel}`;
    axisEl.title = `Chart timeline: ${fmtFullLocalUtc(axisInfo.startTs)} → ${fmtFullLocalUtc(axisInfo.endTs)} (${axisInfo.spanLabel} · ${fmtNum(axisInfo.sampleCount)} samples) · Hover chart to scrub exact timestamps`;
    if (axisEl._lastAxisSig === axisSig && axisEl.childNodes.length > 0) return;
    axisEl._lastAxisSig = axisSig;
    const frag = document.createDocumentFragment();
    const startEl = document.createElement('span');
    startEl.className = 'rsa-tick rsa-start';
    const sk = document.createElement('span');
    sk.className = 'rsa-start-k';
    sk.textContent = 'START';
    startEl.append(sk, document.createTextNode(axisInfo.startLabel));
    frag.appendChild(startEl);

    if (axisInfo.spanS >= 20) {
      const q1El = document.createElement('span');
      q1El.className = 'rsa-tick rsa-q';
      q1El.textContent = axisInfo.q1Label;
      const midEl = document.createElement('span');
      midEl.className = 'rsa-tick rsa-mid';
      midEl.textContent = axisInfo.midLabel;
      const q3El = document.createElement('span');
      q3El.className = 'rsa-tick rsa-q';
      q3El.textContent = axisInfo.q3Label;
      frag.append(q1El, midEl, q3El);
    }

    const endEl = document.createElement('span');
    endEl.className = 'rsa-tick rsa-end';
    endEl.append(document.createTextNode(`${axisInfo.endLabel} `));
    const spanEl = document.createElement('span');
    spanEl.className = 'rsa-span';
    spanEl.textContent = `(${axisInfo.spanLabel})`;
    endEl.appendChild(spanEl);
    frag.appendChild(endEl);

    axisEl.replaceChildren(frag);
  }

  function renderRigMetricsReadout(metricsEl, smp, scrubInfo = null) {
    if (!metricsEl || !smp) return;
    const diskIo = (smp.disk_r_mbs || 0) + (smp.disk_w_mbs || 0);
    const netIo = (smp.net_rx_mbs || 0) + (smp.net_tx_mbs || 0);
    const frag = document.createDocumentFragment();
    const addPart = (cls, text, first = false) => {
      if (!first) {
        const sep = document.createElement('span');
        sep.className = 'rm-sep';
        sep.textContent = '·';
        frag.appendChild(sep);
      }
      const sp = document.createElement('span');
      sp.className = cls;
      sp.textContent = text;
      frag.appendChild(sp);
    };
    let first = true;
    if (scrubInfo) {
      const clk = scrubInfo.ts ? fmtLiveClockOnly(scrubInfo.ts) : '—';
      const off = `+${fmtCompactSpanS(scrubInfo.offsetS)}`;
      addPart('rm-ts', `${clk} (${off})`, first);
      first = false;
    }
    addPart('rm-cpu', `CPU ${Number(smp.cpu_pct || 0).toFixed(0)}%`, first);
    addPart('rm-ram', `RAM ${Number(smp.ram_used_gb || 0).toFixed(1)}/${Number(smp.ram_total_gb || 0).toFixed(0)}G`);
    if (smp.load1 != null) addPart('rm-load', `L${Number(smp.load1).toFixed(1)}`);
    addPart('rm-io', `IO ${diskIo.toFixed(1)}`);
    addPart('rm-net', `NET ${netIo.toFixed(1)}`);
    metricsEl.replaceChildren(frag);
    metricsEl.title =
      `CPU ${Number(smp.cpu_pct || 0).toFixed(1)}% (cyan) · RAM ${Number(smp.ram_used_gb || 0).toFixed(2)}/${Number(smp.ram_total_gb || 0).toFixed(0)} GB (green) · Load1 ${Number(smp.load1 || 0).toFixed(2)} · Disk IO ${diskIo.toFixed(1)} MB/s · Net ${netIo.toFixed(1)} MB/s`;
  }

  function renderRigSpecsPanel(panelEl, build, axisInfo) {
    if (!panelEl || panelEl.hidden || !build) return;
    const h = build.host || {};
    const samples = Array.isArray(build.samples) ? build.samples : [];
    const last = samples.length ? samples[samples.length - 1] : null;
    const startTs = axisInfo?.startTs || Number(build.started_at || 0);
    const spanTxt = axisInfo?.spanLabel || (build.summary?.elapsed_s ? fmtCompactSpanS(Number(build.summary.elapsed_s)) : '—');
    const cpuArch = [h.cpu_arch || '', h.cpu_cores ? `${h.cpu_cores}c/${h.cpu_threads || h.cpu_cores}t` : '', h.cpu_mhz ? `${(Number(h.cpu_mhz) / 1000).toFixed(2)}GHz` : ''].filter(Boolean).join(' · ');
    const cpuFlags = String(h.cpu_flags || '').trim();
    const leanShort = String(h.lean_version || '').replace(/^Lean\s*\(version\s*/i, 'Lean ').replace(/,\s*x86_64.*$/, '').replace(/\)$/, '').trim();
    const lakeShort = String(h.lake_version || '').replace(/\s*\(Lean.*$/, '').trim();
    const mach = classifyMachineSpec(h);
    const cells = [
      [
        'MACHINE & TIER',
        [h.provider || 'Google Colab', h.runtime_tier || '', h.machine_type || ''].filter(Boolean).join(' · ') || '—',
        false,
        mach.icon,
        mach.tone,
        false,
      ],
      [
        'PROCESSOR & CACHE',
        [shortRigCpuModel(h.cpu_model) || '—', cpuArch, h.cpu_cache ? h.cpu_cache.replace(/\s*\([^)]*\)/g, '') : '', cpuFlags ? cpuFlags.toUpperCase().split(/\s+/).slice(0, 6).join('/') : ''].filter(Boolean).join(' · '),
        true,
        'cpu',
        '',
        false,
      ],
      [
        'ACCELERATOR / GPU',
        h.accelerator || 'None (CPU)',
        false,
        mach.kind === 'gpu' ? 'gpu' : mach.kind === 'tpu' ? 'tpu' : 'bolt',
        mach.kind !== 'cpu' ? mach.tone : '',
        false,
      ],
      [
        'MEMORY & DISK',
        [
          h.ram_total_gb ? `${last ? `${Number(last.ram_used_gb || 0).toFixed(1)} / ` : ''}${Number(h.ram_total_gb).toFixed(2)} GB RAM${h.swap_total_gb != null ? ` (${h.swap_total_gb}G swap)` : ''}` : '',
          h.disk_total_gb ? `${h.disk_free_gb != null ? `${Number(h.disk_free_gb).toFixed(1)} / ` : ''}${Number(h.disk_total_gb).toFixed(1)} GB ${h.disk_fs || 'disk'} free` : '',
        ].filter(Boolean).join(' · ') || '—',
        true,
        'ram',
        '',
        false,
      ],
      [
        'OS & TOOLCHAIN',
        [h.distro || '', h.kernel || '', leanShort, lakeShort].filter(Boolean).join(' · ') || '—',
        true,
        'os',
        '',
        false,
      ],
      [
        'NETWORK & RUN WINDOW',
        [
          [h.gcp_zone || h.gcp_region || '', h.edge_colo || '', h.asn ? `${h.asn}${h.as_org ? ` ${h.as_org}` : ''}` : ''].filter(Boolean).join(' · '),
          build.run_id ? `run ${build.run_id}` : '',
          startTs ? `started ${fmtLiveClockOnly(startTs)} (${spanTxt} · ${fmtNum(samples.length)} samples)` : '',
        ].filter(Boolean).join(' · ') || '—',
        true,
        'globe',
        '',
        true,
      ],
    ];
    const frag = document.createDocumentFragment();
    for (const [k, v, wrap, ico, tone, showFlags] of cells) {
      const cell = document.createElement('div');
      cell.className = 'rig-spec-cell';
      const ke = document.createElement('span');
      ke.className = 'rig-spec-k';
      ke.append(createTelIcon(ico, `tel-ico-sm${tone ? ` ${tone}` : ''}`), document.createTextNode(k));
      const ve = document.createElement('span');
      ve.className = wrap ? 'rig-spec-v is-wrap' : 'rig-spec-v';
      if (showFlags) {
        const flags = createGeoFlagPair(h);
        if (flags) ve.appendChild(flags);
      }
      ve.appendChild(document.createTextNode(v));
      ve.title = v;
      cell.append(ke, ve);
      frag.appendChild(cell);
    }
    panelEl.replaceChildren(frag);
  }

  function wireRigStripControls(els) {
    if (!els || els._wired) return;
    els._wired = true;
    if (els.specsBtn && els.specsPanel) {
      els.specsBtn.addEventListener('click', () => {
        const nextOpen = els.specsPanel.hidden;
        els.specsPanel.hidden = !nextOpen;
        els.specsBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
        els.specsBtn.textContent = nextOpen ? 'SPECS ▴' : 'SPECS ▾';
        if (nextOpen && els._lastBuild) {
          renderRigSpecsPanel(els.specsPanel, els._lastBuild, els._lastAxis);
        }
      });
    }
    if (els.spark) {
      els.spark.addEventListener('pointermove', (e) => {
        const st = els._sparkState;
        if (!st || st.samples.length < 2) return;
        const rect = els.spark.getBoundingClientRect();
        if (rect.width <= 0) return;
        const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const hit = findSampleAtFrac(st.samples, frac);
        if (!hit?.sample) return;
        st.scrub = hit;
        drawSparkline(els.spark, st.series, st.maxVal, st.isRunning, {
          timestamps: st.timestamps,
          yTopLabel: st.yTopLabel,
          scrubIdx: hit.index,
          scrubFrac: hit.xFrac,
        });
        renderRigMetricsReadout(els.metrics, hit.sample, hit);
      });
      els.spark.addEventListener('pointerleave', () => {
        const st = els._sparkState;
        if (!st) return;
        st.scrub = null;
        drawSparkline(els.spark, st.series, st.maxVal, st.isRunning, {
          timestamps: st.timestamps,
          yTopLabel: st.yTopLabel,
        });
        if (st.lastSample) renderRigMetricsReadout(els.metrics, st.lastSample, null);
      });
    }
  }

  function renderCompactRigStrip(build, els, defaultBadge) {
    if (!build || !els?.strip) return;
    wireRigStripControls(els);
    const h = build.host || {};
    const sm = build.summary || {};
    const samples = Array.isArray(build.samples) ? build.samples : [];
    const last = samples.length ? samples[samples.length - 1] : null;
    const effStatus = effectiveRunStatus(build);
    const isRunning = effStatus === 'running';

    if (!isRunning) {
      els.strip.hidden = true;
      return;
    }

    const axisInfo = computeSparkTimeAxis(samples, build.started_at, build.updated_at);
    els._lastBuild = build;
    els._lastAxis = axisInfo;

    els.strip.hidden = false;
    els.badge.textContent = `${defaultBadge} LIVE`;
    els.badge.className = 'badge badge-live';
    const hostSummary = formatRigHostSummary(h, defaultBadge);
    const rigMach = classifyMachineSpec(h);
    const rigFlags = createGeoFlagPair(h);
    const hostTxt = document.createElement('span');
    hostTxt.className = 'rig-host-txt';
    hostTxt.textContent = hostSummary || build.target || defaultBadge;
    els.host.replaceChildren(
      createTelIcon(rigMach.icon, `tel-ico-sm ${rigMach.tone}`),
      ...(rigFlags ? [rigFlags] : []),
      hostTxt
    );
    els.host.title = [
      `${h.provider || 'Google Colab'} · ${h.runtime_tier || ''}${h.machine_type ? ` (${h.machine_type})` : ''}`,
      h.cpu_model ? `CPU: ${h.cpu_model} (${h.cpu_cores || '?'}c/${h.cpu_threads || '?'}t${h.cpu_cache ? ` · ${h.cpu_cache}` : ''})` : '',
      h.accelerator ? `Accelerator: ${h.accelerator}` : '',
      h.ram_total_gb ? `RAM: ${h.ram_total_gb} GB · Disk: ${h.disk_free_gb ?? '?'} / ${h.disk_total_gb ?? '?'} GB (${h.disk_fs || 'disk'})` : '',
      h.distro || h.kernel ? `OS: ${[h.distro, h.kernel].filter(Boolean).join(' · ')}` : '',
      build.run_id ? `Run: ${build.run_id}${axisInfo ? ` · Started ${fmtLiveClockOnly(axisInfo.startTs)} (${axisInfo.spanLabel})` : ''}` : '',
    ].filter(Boolean).join('\n');

    const cuRate = sm.cu_per_hr || h.cu_per_hr || 0;
    const cuUsed =
      sm.cu_consumed != null
        ? `${Number(sm.cu_consumed).toFixed(4)} CU`
        : cuRate
          ? `${cuRate} CU/hr`
          : '';
    const elapSec = sm.elapsed_s ? Number(sm.elapsed_s) : (axisInfo?.spanS || 0);
    const elap = elapSec > 0 ? fmtCompactSpanS(elapSec) : '';
    const yieldStats = computeProofYield(build, defaultBadge === 'COLAB' ? recentMainTraceEvents : []);
    const yieldBits = [];
    if (yieldStats && yieldStats.modsPerHr >= 0.5) {
      yieldBits.push(`${yieldStats.modsPerHr >= 10 ? Math.round(yieldStats.modsPerHr) : yieldStats.modsPerHr.toFixed(1)} mod/h`);
      if (yieldStats.medianSec > 0) {
        yieldBits.push(yieldStats.medianSec >= 10 ? `${Math.round(yieldStats.medianSec)}s med` : `${yieldStats.medianSec.toFixed(1)}s med`);
      }
      if (yieldStats.usdPerMod > 0) {
        const pStr = yieldStats.usdPerMod < 0.01
          ? `${(yieldStats.usdPerMod * 100).toFixed(2)}¢/mod`
          : `$${yieldStats.usdPerMod.toFixed(2)}/mod`;
        yieldBits.push(`~${pStr}`);
      }
    }
    els.cu.textContent = [elap, cuUsed, ...yieldBits].filter(Boolean).join(' · ');
    if (yieldStats) {
      els.cu.title = `Live proof yield: ${yieldStats.count} compiled modules · ${yieldStats.modsPerHr.toFixed(1)} modules/hr · ${yieldStats.medianSec > 0 ? `${yieldStats.medianSec.toFixed(1)}s median compile · ` : ''}est. $${yieldStats.usdPerMod.toFixed(4)}/module at $0.10/CU`;
    }

    if (els.specsPanel && !els.specsPanel.hidden) {
      renderRigSpecsPanel(els.specsPanel, build, axisInfo);
    }

    if (last && !els._sparkState?.scrub) {
      renderRigMetricsReadout(els.metrics, last, null);
    } else if (!last) {
      els.metrics.textContent = sm.cache_status || build.target || 'awaiting samples…';
    }
    renderSparkTimeAxis(els.axis, axisInfo, isRunning);
    if (samples.length >= 2 && els.spark) {
      const ramPct = samples.map((x) => (x.ram_total_gb > 0 ? (100 * x.ram_used_gb) / x.ram_total_gb : 0));
      const timestamps = samples.map((x) => Number(x.ts || 0));
      const series = [
        { vals: samples.map((x) => x.cpu_pct), color: '#38bdf8' },
        { vals: ramPct, color: '#34d399' },
      ];
      const prevScrub = els._sparkState?.scrub || null;
      els._sparkState = {
        samples,
        timestamps,
        series,
        maxVal: 100,
        isRunning,
        yTopLabel: '100%',
        lastSample: last,
        scrub: prevScrub,
      };
      drawSparkline(
        els.spark,
        series,
        100,
        isRunning,
        {
          timestamps,
          yTopLabel: '100%',
          ...(prevScrub ? { scrubIdx: prevScrub.index, scrubFrac: prevScrub.xFrac } : {}),
        }
      );
    }
  }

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
      pendingSlideSeq: 0,
      slideAnim: null,
      jumpingTop: false,
    };

    const vSpacer = document.createElement('div');
    vSpacer.className = 'vlog-spacer';
    const vWin = document.createElement('div');
    vWin.className = 'vlog-window';
    vSpacer.appendChild(vWin);
    opts.feedEl.replaceChildren(vSpacer);

    // Wave 2: Maximized Full-Bleed Live EKG Event-Tape Minimap mounted right above each room feed
    let ekgBarEl = null;
    let ekgCanvasEl = null;
    let ekgStatEl = null;
    let ekgSamples = [];
    let ekgHoverIdx = -1;
    let ekgLayout = { x0: 0, step: 2, n: 0 };
    if (opts.feedEl.parentElement) {
      ekgBarEl = document.createElement('div');
      ekgBarEl.className = 'live-ekg-bar';
      ekgBarEl.hidden = true;
      ekgCanvasEl = document.createElement('canvas');
      ekgCanvasEl.className = 'live-ekg';
      ekgCanvasEl.height = 36;
      ekgCanvasEl.setAttribute('aria-label', 'Live event timeline pulse waveform; hover to scrub, click any bar to jump');
      ekgStatEl = document.createElement('span');
      ekgStatEl.className = 'live-ekg-stat';
      ekgBarEl.append(ekgCanvasEl, ekgStatEl);
      opts.feedEl.parentElement.insertBefore(ekgBarEl, opts.feedEl);

      const sampleIdxAtClientX = (clientX) => {
        if (!ekgSamples.length || !ekgCanvasEl || ekgLayout.step <= 0) return -1;
        const rect = ekgCanvasEl.getBoundingClientRect();
        if (rect.width <= 0) return -1;
        const relX = clientX - rect.left - ekgLayout.x0;
        if (relX < -ekgLayout.step || relX > ekgLayout.n * ekgLayout.step + ekgLayout.step) return -1;
        return Math.max(0, Math.min(ekgSamples.length - 1, Math.floor(relX / ekgLayout.step)));
      };
      ekgCanvasEl.addEventListener('mousemove', (e) => {
        const idx = sampleIdxAtClientX(e.clientX);
        if (idx !== ekgHoverIdx) {
          ekgHoverIdx = idx;
          paintEkgCanvas();
        }
        const s = idx >= 0 ? ekgSamples[idx] : null;
        if (s) ekgCanvasEl.title = `${s.tip} · click to jump`;
      });
      ekgCanvasEl.addEventListener('mouseleave', () => {
        if (ekgHoverIdx !== -1) {
          ekgHoverIdx = -1;
          paintEkgCanvas();
        }
      });
      ekgCanvasEl.addEventListener('click', (e) => {
        const idx = sampleIdxAtClientX(e.clientX);
        const s = idx >= 0 ? ekgSamples[idx] : null;
        if (!s || !ch.offsets || s.idx >= ch.offsets.length) return;
        ch.pinnedTop = s.idx === 0;
        opts.feedEl.scrollTop = Math.max(0, ch.offsets[s.idx] - 6);
        syncTopFab();
        renderVisibleWindow(true);
      });
    }

    // Floating jump-to-top pill anchored per live stream column (auto-shows when scrolled down)
    let topFabEl = null;
    let topFabCntEl = null;
    let topJumpTimer = null;
    if (opts.feedEl.parentElement) {
      topFabEl = document.createElement('button');
      topFabEl.type = 'button';
      topFabEl.className = 'live-top-fab';
      topFabEl.tabIndex = -1;
      topFabEl.title = 'Jump to latest at top';
      topFabEl.setAttribute('aria-label', 'Jump to latest at top');
      topFabCntEl = document.createElement('span');
      topFabCntEl.className = 'live-top-cnt';
      topFabCntEl.hidden = true;
      topFabEl.append(createUpArrowSvg(), topFabCntEl);
      topFabEl.addEventListener('click', () => jumpToEnd({ smooth: true }));
      opts.feedEl.parentElement.insertBefore(topFabEl, opts.feedEl.nextSibling);
    }

    function syncTopFab() {
      if (!topFabEl || !topFabCntEl) return;
      const sTop = opts.feedEl.scrollTop || 0;
      const unseen = ch.unseenLive || 0;
      const show = !ch.jumpingTop && (sTop > 120 || unseen > 0);
      topFabEl.classList.toggle('is-shown', show);
      topFabEl.classList.toggle('is-unread', unseen > 0);
      topFabEl.tabIndex = show ? 0 : -1;
      if (unseen > 0) {
        topFabCntEl.textContent = `+${fmtNum(unseen)}`;
        topFabCntEl.hidden = false;
        const lbl = `Jump to latest at top (+${fmtNum(unseen)} new)`;
        topFabEl.title = lbl;
        topFabEl.setAttribute('aria-label', lbl);
      } else {
        topFabCntEl.hidden = true;
        topFabEl.title = 'Jump to latest at top';
        topFabEl.setAttribute('aria-label', 'Jump to latest at top');
      }
    }

    function paintEkgCanvas() {
      if (!ekgCanvasEl || ekgSamples.length < 2) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cssW = Math.max(80, Math.floor(ekgCanvasEl.clientWidth || opts.feedEl.clientWidth || 260));
      const cssH = 36;
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (ekgCanvasEl.width !== targetW || ekgCanvasEl.height !== targetH) {
        ekgCanvasEl.width = targetW;
        ekgCanvasEl.height = targetH;
      }
      const c2d = ekgCanvasEl.getContext('2d');
      if (!c2d) return;
      c2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      c2d.clearRect(0, 0, cssW, cssH);

      // Subtle oscilloscope baseline & 50% grid line
      c2d.fillStyle = 'rgba(148, 163, 184, 0.14)';
      c2d.fillRect(0, cssH - 1, cssW, 1);
      c2d.fillStyle = 'rgba(148, 163, 184, 0.05)';
      c2d.fillRect(0, Math.floor(cssH * 0.5), cssW, 1);

      const n = ekgSamples.length;
      const step = n >= 24 ? cssW / n : Math.min(3.5, cssW / n);
      const x0 = n >= 24 ? 0 : Math.max(0, cssW - n * step);
      const barW = Math.max(1, Math.min(2.0, step - 0.55));
      ekgLayout = { x0, step, n };

      // Highlight active scroll-viewport slice along top edge when scrolled down
      const sTop = opts.feedEl.scrollTop || 0;
      if (sTop > 40 && ch.displayItems.length > 0) {
        const vFirst = findFirstVisible(sTop);
        const vpH = opts.feedEl.clientHeight || 400;
        let vLast = vFirst;
        while (vLast < ch.displayItems.length && ch.offsets[vLast] < sTop + vpH) vLast++;
        let minBar = n;
        let maxBar = -1;
        for (let i = 0; i < n; i++) {
          const di = ekgSamples[i].idx;
          if (di >= vFirst && di <= vLast) {
            if (i < minBar) minBar = i;
            if (i > maxBar) maxBar = i;
          }
        }
        if (maxBar >= minBar) {
          const vx = x0 + minBar * step;
          const vw = Math.max(4, (maxBar - minBar + 1) * step);
          c2d.fillStyle = 'rgba(56, 189, 248, 0.09)';
          c2d.fillRect(vx, 0, vw, cssH - 1);
          c2d.fillStyle = 'rgba(56, 232, 255, 0.72)';
          c2d.fillRect(vx, 0, vw, 1.5);
        }
      }

      const plotH = cssH - 4;
      for (let i = 0; i < n; i++) {
        const s = ekgSamples[i];
        const isHov = i === ekgHoverIdx;
        const bh = Math.max(2, Math.round(plotH * s.heightFrac));
        const x = x0 + i * step + (step - barW) * 0.5;
        const y = cssH - bh - 1;
        if (isHov) {
          c2d.fillStyle = 'rgba(56, 232, 255, 0.18)';
          c2d.fillRect(x - 1, 0, barW + 2, cssH - 1);
        }
        c2d.globalAlpha = isHov ? 1 : 0.9;
        c2d.fillStyle = s.color;
        c2d.fillRect(x, y, barW, bh);
        if (s.peak || isHov) {
          c2d.globalAlpha = 1;
          c2d.fillStyle = isHov ? '#ffffff' : s.peak;
          c2d.fillRect(x, y, barW, Math.min(2, bh));
        }
      }
      c2d.globalAlpha = 1;
    }

    function renderEkgTape() {
      if (!ekgBarEl || !ekgCanvasEl || !ekgStatEl) return;
      const cssW = Math.max(80, Math.floor(ekgCanvasEl.clientWidth || opts.feedEl.clientWidth || 260));
      const maxSlots = Math.max(180, Math.min(360, Math.floor(cssW / 1.8)));
      const { samples, counts, totalEvents } = buildHighResEkgSamples(ch, maxSlots);
      ekgSamples = samples;
      if (ekgHoverIdx >= samples.length) ekgHoverIdx = -1;
      if (samples.length < 2) {
        ekgBarEl.hidden = true;
        return;
      }
      ekgBarEl.hidden = false;
      paintEkgCanvas();
      const evLabel = totalEvents || samples.length;
      const frag = document.createDocumentFragment();
      const mkStat = (cls, txt) => {
        const sp = document.createElement('span');
        sp.className = `ekg-st ${cls}`;
        sp.textContent = txt;
        return sp;
      };
      if (opts.isTelemetryHub) {
        frag.appendChild(mkStat(`is-human${counts.human ? ' is-nz' : ''}`, `● ${fmtNum(counts.human)} human`));
        frag.appendChild(mkStat(`is-agent${counts.agent ? ' is-nz' : ''}`, `✦ ${fmtNum(counts.agent)} agent`));
        frag.appendChild(mkStat('is-ev', `${fmtNum(evLabel)} ev`));
        ekgStatEl.replaceChildren(frag);
        ekgStatEl.title = `Telemetry pulse (${fmtNum(evLabel)} events · ${samples.length} bars): ${fmtNum(counts.human)} human · ${fmtNum(counts.agent)} AI agent/API`;
      } else {
        frag.appendChild(mkStat(`is-built${counts.proved ? ' is-nz' : ''}`, `✓ ${fmtNum(counts.proved)} built`));
        frag.appendChild(mkStat(`is-err${counts.error ? ' is-nz' : ''}`, `✕ ${fmtNum(counts.error)} err`));
        if (counts.sorry) frag.appendChild(mkStat('is-sorry is-nz', `◇ ${fmtNum(counts.sorry)} sorry`));
        else frag.appendChild(mkStat('is-ev', `${fmtNum(evLabel)} ev`));
        ekgStatEl.replaceChildren(frag);
        ekgStatEl.title = `Pulse window (${fmtNum(evLabel)} events · ${samples.length} bars): ${fmtNum(counts.proved)} built/proved · ${fmtNum(counts.error)} errors · ${fmtNum(counts.sorry)} sorry`;
      }
    }

    const heightBySeq = new Map();
    const FOLD_ROW_H = 24;
    const BURST_ROW_H = 28;
    const DAY_SEP_H = 22;

    function estimateItemHeight(item) {
      if (item.type === 'day_sep') return DAY_SEP_H;
      if (item.type === 'fold') return FOLD_ROW_H;
      if (item.type === 'burst' || item.type === 'tool_burst' || item.type === 'mutant_sweep') return BURST_ROW_H;
      const ev = item.ev;
      const cached = ev?.seq > 0 ? heightBySeq.get(ev.seq) : null;
      if (cached) return cached;
      if (liveViewMode !== 'raw' && item.sub === SUB_STATUS && typeof ev?.text === 'string' && ev.text.startsWith('[DISPATCH')) {
        return 88;
      }
      if (liveViewMode !== 'raw' && (room === 'lean-os' || room === 'soc' || room === 'telemetry') && (item.sub === SUB_BUILT || item.sub === SUB_LEAN || item.sub === SUB_STATUS || item.sub === SUB_TOOL || item.sub === SUB_WARN)) {
        return 56;
      }
      if (liveViewMode !== 'raw' && (item.sub === SUB_TOOL || item.sub === SUB_BUILT || item.sub === SUB_AXIOM || item.sub === SUB_ERROR || item.sub === SUB_SORRY || (item.sub === SUB_STATUS && (ev?.text || '').length <= 150) || ((item.sub === SUB_LEAN || item.sub >= SUB_WARN) && (ev?.text || '').length <= 220 && !(ev?.text || '').includes('\n')))) {
        return 27;
      }
      const text = ev?.text || '';
      const bodyKey = `${room}:${ev?.seq || 0}:${ev?.ts || 0}`;
      const isLong = liveViewMode !== 'raw' && (text.length > 180 || (text.match(/\n/g) || []).length >= 3);
      if (isLong && !expandedBodyKeys.has(bodyKey)) return 92;
      const w = Math.max(240, (opts.feedEl.clientWidth || 380) - 34);
      const cpl = Math.max(28, Math.floor(w / 7.2));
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
      return Math.min(2400, 34 + lines * 18);
    }

    function updateHistoryFooter() {
      const loaded = ch.store ? ch.store.count() : ch.fallbackEvents.length;
      const matched = ch.matchedIndices.length;
      const serverTotal = Math.max(loaded, ch.totalServerEvents || 0);
      const minS = ch.earliestSeq || (ch.store ? ch.store.minSeq() : 0);
      const maxS = ch.seq || (ch.store ? ch.store.maxSeq() : 0);
      const rangeTxt = minS && maxS ? `#${maxS}→#${minS}` : maxS ? `#${maxS}` : '';
      let summaryTxt;
      if (ch.query || liveCatFilters.size || liveViewMode === 'clean' || liveViewMode === 'diag') {
        summaryTxt = `${fmtNum(matched)}/${fmtNum(loaded)} · ${liveViewMode.toUpperCase()}${rangeTxt ? ` · ${rangeTxt}` : ''}`;
      } else if (ch.hydrating && loaded < serverTotal) {
        summaryTxt = `SYNC ${fmtNum(loaded)}/${fmtNum(serverTotal)}${rangeTxt ? ` · ${rangeTxt}` : ''}…`;
      } else if (!ch.hydratedAll && loaded < serverTotal) {
        summaryTxt = `${fmtNum(loaded)}/${fmtNum(serverTotal)}${rangeTxt ? ` · ${rangeTxt}` : ''}`;
      } else if (liveViewMode === 'signal' && ch.foldedCount > 0) {
        summaryTxt = `${fmtNum(loaded)} · ${fmtNum(ch.signalCount)} sig · ${fmtNum(ch.foldedCount)} fold`;
      } else {
        summaryTxt = `${fmtNum(loaded)}${rangeTxt ? ` · ${rangeTxt}` : ''}`;
      }
      ch.footerSummary = summaryTxt;
      if (opts.historyEl) {
        opts.historyEl.textContent = summaryTxt;
        opts.historyEl.title = `Forever append-only log (${room}) · ${fmtNum(loaded)}/${fmtNum(serverTotal)} loaded`;
      }
      if (liveFtrSummaryEl && activeRooms.size === 1 && activeRooms.has(room)) {
        liveFtrSummaryEl.textContent = summaryTxt;
        liveFtrSummaryEl.title = `Forever append-only log (${room}) · ${fmtNum(loaded)}/${fmtNum(serverTotal)} loaded`;
      }
    }

    function toggleFoldKey(key) {
      if (ch.expandedFolds.has(key)) ch.expandedFolds.delete(key);
      else ch.expandedFolds.add(key);
      rebuildIndexAndOffsets('toggle', 0);
    }

    function encodeSearchText(ev, seq) {
      if (opts.isTelemetryHub && ev._tel) {
        const t = ev._tel;
        const pfx = ev._telSearchPrefix || '';
        return `${pfx}${ev.text || ''}\x1f${t.kind || ''} ${t.colo || ''} ${t.browser || ''} ${t.sid || ''} #${seq}`;
      }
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
          const sub = classifyEventLight(e);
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
          const sub = subtypesArr ? subtypesArr[idx] : classifyEventLight(ev);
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
          const sub = subtypesArr ? subtypesArr[idx] : classifyEventLight(ev);
          if (sub < SUB_WARN) signalCount++;
          items.push({ type: 'ev', ev, sub, inFold: false });
        }
      }

      const groupedItems = (useFolding || (liveViewMode === 'clean' && !hasFilterOverride))
        ? groupDiagnosticBursts(items, ch.expandedFolds)
        : items;
      const breakthroughs = liveViewMode !== 'raw' ? detectBreakthroughArcs(groupedItems) : new Map();

      // Insert lightweight calendar day dividers so card timestamps stay crisp HH:MM:SS
      let finalItems = groupedItems;
      if (liveViewMode !== 'raw' && groupedItems.length) {
        const withDays = [];
        const nowMs = Date.now();
        let prevDay = '';
        for (let i = 0; i < groupedItems.length; i++) {
          const it = groupedItems[i];
          if (!it.inFold) {
            const tsVal = (it.type === 'fold' || it.type === 'burst' || it.type === 'tool_burst' || it.type === 'mutant_sweep')
              ? Number(it.latestTs || 0)
              : Number(it.ev?.ts || 0);
            if (tsVal > 0) {
              const dk = localDayKey(tsVal);
              if (dk && dk !== prevDay) {
                prevDay = dk;
                withDays.push({ type: 'day_sep', key: `day-${dk}-${i}`, label: fmtDaySepLabel(tsVal, nowMs) });
              }
            }
          }
          withDays.push(it);
        }
        finalItems = withDays;
      }

      ch.displayItems = finalItems;
      ch.breakthroughMap = breakthroughs;
      ch.signalCount = signalCount;
      ch.foldedCount = foldedCount;
      ch.renderVer++;

      const n = finalItems.length;
      ch.heights = new Float32Array(n);
      ch.offsets = new Float32Array(n + 1);
      let y = 0;
      let addedAboveH = 0;
      for (let i = 0; i < n; i++) {
        const it = finalItems[i];
        const h = estimateItemHeight(it);
        ch.heights[i] = h;
        ch.offsets[i] = y;
        if (reason === 'live' && prevMaxSeq > 0) {
          const seqVal = (it.type === 'fold' || it.type === 'burst' || it.type === 'tool_burst' || it.type === 'mutant_sweep')
            ? it.maxSeq
            : it.type === 'day_sep'
              ? 0
              : Number(it.ev?.seq) || 0;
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
        if (reason === 'live' && prevMaxSeq > 0 && addedAboveH > 0) {
          ch.pendingSlideSeq = ch.pendingSlideSeq ? Math.min(ch.pendingSlideSeq, prevMaxSeq) : prevMaxSeq;
        }
      } else if (reason === 'live' && !ch.query && prevTop > 0 && addedAboveH > 0) {
        opts.feedEl.scrollTop = prevTop + addedAboveH;
      }
      syncTopFab();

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
      if (force || ch.lastWinVer !== ch.renderVer) renderEkgTape();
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

      if (!force && ch.lastWinVer === ch.renderVer && ch.lastWinFirst === first && ch.lastWinLast === last) {
        return;
      }
      ch.lastWinFirst = first;
      ch.lastWinLast = last;
      ch.lastWinVer = ch.renderVer;

      const frag = document.createDocumentFragment();
      const renderedPairs = [];
      const isRaw = liveViewMode === 'raw';
      const slideSeq = ch.pendingSlideSeq;
      ch.pendingSlideSeq = 0;
      // Resolve nearest contextual module around visible window so generic TOOL/THINK turns link directly to active module
      let nearestCtxMod = '';
      for (let k = Math.max(0, first - 16); k < Math.min(n, last + 20); k++) {
        const probe = ch.displayItems[k];
        const pm = probe?.type === 'ev' ? probe.ev?.module : probe?.mod || probe?.modPath || '';
        if (pm && pm !== 'PhysProof.git') { nearestCtxMod = pm; break; }
      }
      for (let i = first; i < last; i++) {
        const item = ch.displayItems[i];
        if (!item) continue;
        const rowMod = item.type === 'ev' ? item.ev?.module : item.mod || item.modPath || '';
        if (rowMod && rowMod !== 'PhysProof.git') nearestCtxMod = rowMod;
        const useClock = !isRaw;
        let node;
        if (item.type === 'day_sep') {
          node = renderDaySepRowNode(item);
        } else if (item.type === 'fold') {
          node = renderFoldRowNode(item, room, toggleFoldKey, nearestCtxMod, useClock);
        } else if (item.type === 'burst') {
          node = renderBurstRowNode(item, room, toggleFoldKey, useClock);
        } else if (item.type === 'mutant_sweep') {
          node = renderMutantSweepRowNode(item, room, toggleFoldKey, useClock);
        } else if (item.type === 'tool_burst') {
          node = renderToolBurstRowNode(item, room, toggleFoldKey, nearestCtxMod, useClock);
        } else {
          node = renderTraceEventNode(item.ev, room, item.sub, {
            inFold: item.inFold,
            rawMode: isRaw,
            useClockOnly: useClock,
            breakthrough: ch.breakthroughMap?.get(Number(item.ev?.seq) || 0) || null,
            ctxMod: nearestCtxMod,
            onBodyToggle: (seq) => {
              if (seq > 0) heightBySeq.delete(seq);
              rebuildIndexAndOffsets('toggle', 0);
            },
          });
          if (i === 0 && !ch.query) node.classList.add('ev-head');
          if (item.sub < SUB_WARN) {
            const glowKey = item.ev.seq > 0 ? item.ev.seq : 'init';
            applyFreshGlow(node, ch.freshAt, glowKey, 'ev-fresh');
          }
        }
        const itemSeq = (item.type === 'fold' || item.type === 'burst' || item.type === 'tool_burst' || item.type === 'mutant_sweep')
          ? (item.maxSeq || 0)
          : item.type === 'day_sep'
            ? 0
            : (Number(item.ev?.seq) || 0);
        if (slideSeq > 0 && itemSeq > slideSeq) node.classList.add('ev-enter');
        frag.appendChild(node);
        renderedPairs.push([i, item, node, itemSeq]);
      }
      vWin.style.transform = `translate3d(0,${ch.offsets[first]}px,0)`;
      vWin.replaceChildren(frag);

      let deltaTotal = 0;
      let deltaAbove = 0;
      let actualSlidePx = 0;
      for (const [idx, item, node, itemSeq] of renderedPairs) {
        const mh = node.offsetHeight;
        if (slideSeq > 0 && itemSeq > slideSeq && mh > 0) actualSlidePx += mh;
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
        if (!ch.jumpingTop) {
          if (ch.pinnedTop && !ch.query) {
            opts.feedEl.scrollTop = 0;
          } else if (deltaAbove !== 0 && sTop > 0) {
            opts.feedEl.scrollTop = Math.max(0, sTop + deltaAbove);
          }
        }
      }
      if (actualSlidePx > 0 && first === 0 && ch.pinnedTop && !ch.query && typeof vWin.animate === 'function' && !window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
        if (ch.slideAnim) { try { ch.slideAnim.cancel(); } catch (_) {} }
        const shift = Math.min(220, Math.round(actualSlidePx));
        ch.slideAnim = vWin.animate(
          [
            { transform: `translate3d(0,${-shift}px,0)` },
            { transform: 'translate3d(0,0,0)' },
          ],
          { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
        );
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
        if (atTop && ch.jumpingTop) {
          ch.jumpingTop = false;
          if (topJumpTimer) {
            clearTimeout(topJumpTimer);
            topJumpTimer = null;
          }
        }
        ch.pinnedTop = atTop || ch.jumpingTop;
        if (atTop && ch.unseenLive > 0) {
          ch.unseenLive = 0;
          syncLiveJumpChrome();
        }
        syncTopFab();
        paintEkgCanvas();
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
        if (ctx.setSharedSparkWasm) ctx.setSharedSparkWasm(st);
        ch.fallbackEvents = [];
        ch.fallbackSeqSet.clear();
        rebuildIndexAndOffsets('wasm', 0);
      } catch (_) {
        ch.storeReady = false;
      }
    }

    // Demand-driven lossless hydration back to event #1 (zero truncation; coalesces rebuilds)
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
            const url = opts.isTelemetryHub
              ? `/?log=telemetry&before_seq=${cursor}&limit=1000`
              : `/?log=live&room=${encodeURIComponent(room)}&before_seq=${cursor}&limit=1000`;
            const res = await fetch(url, { signal });
            if (!res.ok) break;
            const page = await res.json();
            if (page.first_seq) ch.firstServerSeq = page.first_seq;
            if (page.total_events) ch.totalServerEvents = page.total_events;
            const rawEvs = Array.isArray(page.events) ? page.events : [];
            const evs = opts.isTelemetryHub ? rawEvs.map(normalizeTelemetryEvent).filter(Boolean) : rawEvs;
            if (!evs.length) {
              ch.hydratedAll = true;
              break;
            }
            const added = ingestBatch(evs);
            pagesFetched++;
            if (added > 0) {
              pendingAdded += added;
              if (opts.onEvents) pendingBackfillEvs.push(...evs);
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
      if (opts.dotEl) opts.dotEl.className = streaming ? 'dot streaming' : 'dot online';
      const viewers = session.viewers || 0;
      renderLiveStatePill(opts.statusEl, streaming ? 'live' : 'standby', streaming ? 'LIVE' : 'STANDBY');
      renderViewerPill(opts.viewersEl, viewers, opts.roomLabel || room);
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
        updateLiveIntelDigest();
        const keyFn = (e) => (Number(e?.seq) > 0 ? Number(e.seq) : 'init');
        if (addedLive.length) {
          const signalLive = addedLive.filter((e) => classifyEventLight(e) < SUB_WARN);
          if (signalLive.length) {
            stampFreshBatch(ch.freshAt, signalLive, keyFn, false);
            for (let k = signalLive.length - 1; k >= 0; k--) {
              const ev = signalLive[k];
              if (!ev?.module) continue;
              const imp = lookupModuleImpact(ev.module);
              if (imp?.bridge && imp.bridge.targetRoom && imp.bridge.targetRoom !== room) {
                pulseCausalEcho(imp.bridge.targetRoom, `${imp.bridge.label} · ${ev.module.split('.').pop()}`);
                break;
              }
            }
          }
          if (!ch.pinnedTop && !ch.query) {
            ch.unseenLive += signalLive.length || (liveViewMode === 'raw' ? addedLive.length : 0);
            syncTopFab();
            syncLiveJumpChrome();
          }
        } else if (addedHello.length && !ch.didInitialGlow) {
          ch.didInitialGlow = true;
          const signalHello = addedHello.filter((e) => classifyEventLight(e) < SUB_WARN);
          if (signalHello.length) {
            stampFreshBatch(ch.freshAt, signalHello, keyFn, true);
          }
        }
        if (livePaneEl.hidden) {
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
      if (ch.query.trim() && !ch.hydratedAll && ch.wantConnected) {
        hydrateFullHistory(Infinity);
      }
    }

    async function jumpToStart() {
      ch.pinnedTop = false;
      ch.jumpingTop = false;
      if (topJumpTimer) {
        clearTimeout(topJumpTimer);
        topJumpTimer = null;
      }
      if (!ch.hydratedAll && ch.wantConnected) {
        await hydrateFullHistory(Infinity);
      }
      opts.feedEl.scrollTop = Math.max(0, ch.totalHeight - opts.feedEl.clientHeight);
      syncTopFab();
      syncLiveJumpChrome();
      renderVisibleWindow(true);
    }

    function jumpToEnd({ smooth = false } = {}) {
      ch.pinnedTop = true;
      ch.unseenLive = 0;
      const sTop = opts.feedEl.scrollTop || 0;
      const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      if (smooth && sTop > 0 && sTop <= 2400 && !reduced && typeof opts.feedEl.scrollTo === 'function') {
        ch.jumpingTop = true;
        if (topJumpTimer) clearTimeout(topJumpTimer);
        topJumpTimer = setTimeout(() => {
          ch.jumpingTop = false;
          topJumpTimer = null;
          if ((opts.feedEl.scrollTop || 0) > 4) opts.feedEl.scrollTop = 0;
          syncTopFab();
          renderVisibleWindow(true);
        }, 480);
        syncTopFab();
        syncLiveJumpChrome();
        opts.feedEl.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      ch.jumpingTop = false;
      if (topJumpTimer) {
        clearTimeout(topJumpTimer);
        topJumpTimer = null;
      }
      opts.feedEl.scrollTop = 0;
      syncTopFab();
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
      const base = opts.isTelemetryHub ? rootWsUrl('telemetry') : rootWsUrl('live', room);
      const url = !opts.isTelemetryHub && ch.seq > 0 ? `${base}&since_seq=${ch.seq}` : base;
      const ws = new WebSocket(url);
      ch.ws = ws;
      const telSessionSeen = opts.isTelemetryHub ? new Map() : null;
      const countActiveTelSessions = () => {
        if (!telSessionSeen) return 0;
        const cut = Date.now() - 10 * 60 * 1000;
        let n = 0;
        for (const [sid, ts] of telSessionSeen) {
          if (ts >= cut) n++;
          else telSessionSeen.delete(sid);
        }
        return Math.max(1, n);
      };

      let pingTimer = null;
      ws.addEventListener('open', () => {
        ch.reconnectAttempt = 0;
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) ws.send('ping');
          syncCombinedLiveChrome();
        }, 25000);
      });

      ws.addEventListener('message', (ev) => {
        if (ev.data === 'pong') return;
        let msg;
        try { msg = JSON.parse(ev.data); } catch (_) { return; }
        if (opts.isTelemetryHub) {
          if (msg.type === 'snapshot') {
            const nowMs = Date.now();
            for (const s of msg.sessions || []) {
              if (s?.sid) telSessionSeen.set(s.sid, Number(s.last_seen || s.first_seen || nowMs));
            }
            for (const s of msg.recent_agents || []) {
              if (s?.sid) telSessionSeen.set(s.sid, Number(s.last_seen || s.first_seen || nowMs));
            }
            const evs = (Array.isArray(msg.events) ? msg.events : []).map(normalizeTelemetryEvent).filter(Boolean);
            updateColumnHeader({
              active: true,
              updated_at: nowMs,
              viewers: countActiveTelSessions(),
              first_seq: Number(msg.totals?.first_event_seq || 0),
              total_events: Number(msg.totals?.total_events || evs.length),
            });
            if (evs.length) queueEvents(evs, 'hello');
            else if ((ch.store ? ch.store.count() : ch.fallbackEvents.length) === 0) {
              queueEvents([{ seq: 0, ts: nowMs, kind: 'status', text: opts.emptyMsg }], 'hello');
            }
            if (!msg.has_more_events && evs.length) {
              ch.hydratedAll = true;
              updateHistoryFooter();
            }
          } else if (msg.type === 'update') {
            const nowMs = Date.now();
            if (msg.session?.sid) telSessionSeen.set(msg.session.sid, Number(msg.session.last_seen || nowMs));
            if (msg.event) {
              const norm = normalizeTelemetryEvent(msg.event);
              if (norm) {
                if (msg.event.sid) telSessionSeen.set(msg.event.sid, Number(msg.event.ts || nowMs));
                queueEvents([norm], 'batch');
              }
            }
            updateColumnHeader({
              active: true,
              updated_at: nowMs,
              viewers: countActiveTelSessions(),
              first_seq: ch.firstServerSeq,
              total_events: Math.max(ch.totalServerEvents + (msg.event ? 1 : 0), ch.store ? ch.store.count() : ch.fallbackEvents.length),
            });
          } else if (msg.type === 'build' && msg.build && opts.onBuild) {
            opts.onBuild(msg.build);
          } else if (msg.type === 'build_delta' && msg.build_delta && opts.onBuildDelta) {
            opts.onBuildDelta(msg.build_delta);
          }
          return;
        }
        if (msg.session) updateColumnHeader(msg.session);
        if (msg.build && opts.onBuild) opts.onBuild(msg.build);
        else if (msg.build_delta && opts.onBuildDelta) opts.onBuildDelta(msg.build_delta);
        if (msg.type === 'hello') {
          if (Array.isArray(msg.active_modules) && msg.active_modules.length && room === 'main') {
            if (ctx.mergeLiveActiveModules?.(msg.active_modules)) {
              ctx.scheduleIndexLiveRefresh(ctx.getLiveOnlyFilter() || ctx.getSortMode() === 13, false);
            }
          }
          if (msg.events?.length) {
            queueEvents(msg.events, 'hello');
            if (opts.onEvents) opts.onEvents(msg.events, 'hello');
          } else if ((ch.store ? ch.store.count() : ch.fallbackEvents.length) === 0) {
            queueEvents([{ seq: 0, ts: Date.now(), kind: 'status', text: opts.emptyMsg }], 'hello');
          }
          if (msg.has_more_before) {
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
          renderLiveStatePill(opts.statusEl, 'reconn', 'RECONNECTING');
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
    axis: rigSparkAxisEl,
    specsBtn: rigSpecsToggleEl,
    specsPanel: rigSpecsPanelEl,
  };

  const leanOsRigEls = {
    strip: leanOsRigStripEl,
    badge: loRigBadgeEl,
    host: loRigHostEl,
    cu: loRigCuEl,
    metrics: loRigMetricsEl,
    spark: loRigSparkEl,
    axis: loRigSparkAxisEl,
    specsBtn: loRigSpecsToggleEl,
    specsPanel: loRigSpecsPanelEl,
  };

  const mainLiveRoom = createLiveRoomChannel('main', {
    feedEl: liveFeedEl,
    dotEl: paneDotMainEl,
    statusEl: liveStatusMainEl,
    viewersEl: liveViewersMainEl,
    roomLabel: 'PhysProof Lean',
    rateEl: liveRateMainEl,
    historyEl: liveHistoryMainEl,
    emptyMsg: 'Connected to PhysProof Lean Source room (wss://physproof.thisness.us/?ch=live&room=main).',
    onBuild: (b) => {
      scheduleBuildTelemetryRender(b, false);
      const gc = ctx.getGraphController();
      if (gc?.ingestBuildSnapshot) gc.ingestBuildSnapshot(b);
    },
    onBuildDelta: (delta) => applyBuildDelta(delta, false),
    onEvents: (events, kind) => {
      let touchedIndex = false;
      let needsSort = false;
      let maxSeq = recentMainTraceEvents.length ? (recentMainTraceEvents[recentMainTraceEvents.length - 1].seq || 0) : 0;
      const freshCutoff = Date.now() - 5 * 60 * 1000;
      if (Array.isArray(events)) {
        for (const e of events) {
          if (!e) continue;
          if (recordBuiltDurationFromEvent(e)) touchedIndex = true;
          const mods = extractEventModules(e);
          if (kind === 'backfill' && !mods.length) continue;
          if (e.seq > 0 && recentMainSeqSet.has(e.seq)) continue;
          if (e.seq > 0) recentMainSeqSet.add(e.seq);
          const sub = classifyEventLight(e);
          if (kind === 'batch' && e.seq > 0 && sub < SUB_WARN) {
            mainTraceFreshAt.set(e.seq, performance.now());
          }
          const sVal = e.seq || 0;
          if (sVal < maxSeq) needsSort = true;
          else maxSeq = sVal;
          recentMainTraceEvents.push(e);
          if (!mods.length) continue;
          const bm = typeof e.text === 'string' ? BUILT_DUR_MOD_RE.exec(e.text) : null;
          const builtMs = bm ? Math.round((bm[3] === 's' ? parseFloat(bm[2]) * 1000 : parseFloat(bm[2])) || 0) : 0;
          const low = String(e.text || '').toLowerCase();
          const evStatus =
            sub === SUB_BUILT
              ? 'built'
              : sub === SUB_ERROR
                ? 'failed'
                : sub === SUB_SORRY
                  ? 'sorry'
                  : (e.ts || 0) > freshCutoff && (low.includes('] building ') || low.startsWith('building '))
                    ? 'working'
                    : 'active';
          const updates = [];
          for (const mod of mods) {
            if (!liveTracesByMod.has(mod)) liveTracesByMod.set(mod, []);
            liveTracesByMod.get(mod).push(e);
            if (kind !== 'backfill') {
              updates.push({
                module: mod,
                ts: e.ts || Date.now(),
                traces: liveTracesByMod.get(mod).length,
                elapsed_ms: bm && normalizeLeanModuleName(bm[1]) === mod ? builtMs : 0,
                status: evStatus,
              });
            }
          }
          if (updates.length) ctx.mergeLiveActiveModules?.(updates, { live: kind === 'batch' });
          if (kind !== 'backfill') touchedIndex = true;
        }
        if (needsSort && kind === 'backfill') {
          recentMainTraceEvents.sort((a, b) => (a.seq || 0) - (b.seq || 0));
        }
        // Keep auxiliary digest array bounded (lossless forever history stays in log.wasm + DO SQLite + R2)
        if (recentMainTraceEvents.length > 240) {
          const drop = recentMainTraceEvents.splice(0, recentMainTraceEvents.length - 240);
          for (const d of drop) if (d?.seq > 0) recentMainSeqSet.delete(d.seq);
        }
      }
      const gc = ctx.getGraphController();
      if (gc?.ingestTraceEvents) {
        gc.ingestTraceEvents(events, kind === 'backfill' ? 'hello' : kind, mainLiveRoom.ch.session);
      }
      if (touchedIndex) {
        ctx.scheduleIndexLiveRefresh(ctx.getLiveOnlyFilter() || ctx.getSortMode() === 13, kind === 'batch');
      }
    },
  });

  const leanOsLiveRoom = createLiveRoomChannel('lean-os', {
    feedEl: liveFeedLeanOsEl,
    dotEl: paneDotLeanOsEl,
    statusEl: liveStatusLeanOsEl,
    viewersEl: liveViewersLeanOsEl,
    roomLabel: 'OS // RV64GC',
    rateEl: liveRateLeanOsEl,
    historyEl: liveHistoryLeanOsEl,
    emptyMsg: 'Connected to OS RV64GC room (wss://physproof.thisness.us/?ch=live&room=lean-os).',
    onBuild: (b) => {
      ctx.setLatestLeanOsBuild(b);
      scheduleLeanOsRigRender();
    },
    onBuildDelta: (delta) => applyBuildDelta(delta, true),
    onEvents: (events, kind) => {
      if (Array.isArray(events)) {
        for (const e of events) if (e) recentLeanOsTraceEvents.push(e);
        if (recentLeanOsTraceEvents.length > 80) recentLeanOsTraceEvents.splice(0, recentLeanOsTraceEvents.length - 80);
      }
      const rv = ctx.getRiscvController();
      if (kind !== 'batch' || !rv?.reloadManifest) return;
      for (const e of events) {
        if (e.seq > leanOsLiveRoom.ch.lastManifestSeq && typeof e.text === 'string' && e.text.includes('manifest_updated')) {
          leanOsLiveRoom.ch.lastManifestSeq = e.seq;
          rv.reloadManifest(e.seq);
        }
      }
    },
  });

  const socLiveRoom = createLiveRoomChannel('soc', {
    feedEl: liveFeedSocEl,
    dotEl: paneDotSocEl,
    statusEl: liveStatusSocEl,
    viewersEl: liveViewersSocEl,
    roomLabel: 'Silicon // SoC',
    rateEl: liveRateSocEl,
    historyEl: liveHistorySocEl,
    emptyMsg: 'Connected to PhysProof-SoC RTL & EDA room (wss://physproof.thisness.us/?ch=live&room=soc).',
    onEvents: (events, kind) => {
      const sc = ctx.getSocController();
      if (Array.isArray(events)) {
        for (const e of events) {
          if (!e) continue;
          if (e.seq > 0 && recentSocSeqSet.has(e.seq)) continue;
          if (e.seq > 0) recentSocSeqSet.add(e.seq);
          recentSocTraceEvents.push(e);
          if (recentSocTraceEvents.length > 240) {
            const dropSoc = recentSocTraceEvents.splice(0, recentSocTraceEvents.length - 240);
            for (const d of dropSoc) if (d?.seq > 0) recentSocSeqSet.delete(d.seq);
          }
          if (kind === 'batch' && e.seq > socLiveRoom.ch.lastManifestSeq && typeof e.text === 'string' && e.text.includes('manifest_updated')) {
            socLiveRoom.ch.lastManifestSeq = e.seq;
            sc?.reloadManifest?.(e.seq);
          }
        }
        if (sc?.ingestLiveEvents) {
          sc.ingestLiveEvents(events, socLiveRoom.ch.session);
        }
      }
    },
  });

  const labLiveRoom = createLiveRoomChannel('lab', {
    feedEl: liveFeedLabEl,
    dotEl: null,
    statusEl: liveStatusLabEl,
    viewersEl: liveViewersLabEl,
    roomLabel: 'Lab // Expeditions',
    rateEl: liveRateLabEl,
    historyEl: liveHistoryLabEl,
    emptyMsg: 'Connected to Empirical & Math Labs room (wss://physproof.thisness.us/?ch=live&room=lab).',
    onEvents: (events) => {
      if (Array.isArray(events)) {
        for (const e of events) if (e) recentLabTraceEvents.push(e);
        if (recentLabTraceEvents.length > 60) recentLabTraceEvents.splice(0, recentLabTraceEvents.length - 60);
      }
    },
  });

  const telemetryLiveRoom = createLiveRoomChannel('telemetry', {
    isTelemetryHub: true,
    feedEl: liveFeedTelemetryEl,
    dotEl: null,
    statusEl: liveStatusTelemetryEl,
    viewersEl: liveViewersTelemetryEl,
    roomLabel: 'Telemetry // Edge',
    rateEl: liveRateTelemetryEl,
    historyEl: liveHistoryTelemetryEl,
    emptyMsg: 'Connected to TelemetryHub edge stream (wss://physproof.thisness.us/?ch=telemetry).',
    onBuild: (b) => scheduleBuildTelemetryRender(b, false),
    onBuildDelta: (d) => applyBuildDelta(d, false),
  });

  function isSessionLive(s) {
    if (!s?.active) return false;
    const last = Number(s.updated_at || s.started_at || 0);
    return !(last > 0 && Date.now() - last > 5 * 60 * 1000);
  }

  function isAnyLiveHot() {
    const buildHot =
      effectiveRunStatus(ctx.getLatestBuild?.()) === 'running' ||
      effectiveRunStatus(ctx.getLatestLeanOsBuild?.()) === 'running';
    return (
      isSessionLive(mainLiveRoom.ch.session) ||
      isSessionLive(leanOsLiveRoom.ch.session) ||
      isSessionLive(socLiveRoom.ch.session) ||
      isSessionLive(labLiveRoom.ch.session) ||
      buildHot
    );
  }

  function updateLiveIntelDigest() {
    if (!liveIntelBarEl) return;
    const sampleEvs = recentMainTraceEvents.slice(-80);
    sampleEvs.sort((a, b) => (Number(a?.ts) || 0) - (Number(b?.ts) || 0));
    let lastMod = '';
    let builtCnt = 0;
    let errCnt = 0;
    for (let i = sampleEvs.length - 1; i >= 0; i--) {
      const ev = sampleEvs[i];
      if (!lastMod) {
        const mods = extractEventModules(ev);
        if (mods.length) lastMod = mods[0];
      }
      const sub = classifyEventLight(ev);
      if (sub === SUB_BUILT) builtCnt++;
      if (sub === SUB_ERROR || sub === SUB_SORRY) errCnt++;
    }
    const latestBuild = ctx.getLatestBuild?.();
    if (!builtCnt && latestBuild && effectiveRunStatus(latestBuild) === 'running') {
      const bm = Array.isArray(latestBuild.modules) ? latestBuild.modules.filter((m) => m && m.status !== 'failed').length : 0;
      if (bm > 0) builtCnt = bm;
    }
    if (!lastMod) {
      const top = collectActiveLiveProofs({
        liveActiveByMod,
        liveTracesByMod,
        colabByMod,
        builtWallByMod,
        latestBuild,
        mainSession: mainLiveRoom.ch.session,
      })[0];
      if (top) lastMod = top.module;
    }
    const fp = extractTacticFingerprints(sampleEvs);
    if (!lastMod && !builtCnt && !errCnt && fp.total < 2) {
      liveIntelBarEl.hidden = true;
      return;
    }
    const statBits = [];
    if (builtCnt > 0) statBits.push(`✓ ${fmtNum(builtCnt)} built`);
    if (errCnt > 0) statBits.push(`✕ ${fmtNum(errCnt)} err/sorry`);
    const frag = document.createDocumentFragment();
    const lbl = document.createElement('span');
    lbl.className = 'lib-k';
    lbl.textContent = 'FOCUS';
    frag.appendChild(lbl);
    if (lastMod) {
      const mb = document.createElement('button');
      mb.type = 'button';
      mb.className = 'lib-mod';
      mb.dataset.leanMod = lastMod;
      const mTxt = document.createElement('span');
      mTxt.className = 'lib-mod-txt';
      mTxt.textContent = lastMod.split('.').slice(-2).join('.');
      mb.appendChild(mTxt);
      const extraTip = [
        statBits.join(' · '),
        fp.total >= 2 && fp.buckets.length ? `tactics: ${fp.buckets.slice(0, 3).map((b) => `${b.label} ${b.count}`).join(', ')}` : '',
      ].filter(Boolean).join(' · ');
      mb.title = `PhysProof Lean focus: ${lastMod}${extraTip ? ` (${extraTip})` : ''} — click to open Lean Viewer`;
      mb.addEventListener('click', () => ctx.openLeanViewer?.(lastMod));
      frag.appendChild(mb);
    }
    if (statBits.length) {
      const st = document.createElement('span');
      st.className = 'lib-stats';
      st.textContent = statBits.join(' · ');
      frag.appendChild(st);
    }

    if (fp.total >= 2 && fp.buckets.length) {
      const tacWrap = document.createElement('span');
      tacWrap.className = 'lib-tactics';
      tacWrap.title = `Active Lean 4 tactic mix (${fp.total} mentions): ${fp.buckets.map((b) => `${b.label} ${b.count} (${b.pct}%)`).join(' · ')}`;
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'lib-tac-svg');
      svg.setAttribute('viewBox', '0 0 46 6');
      svg.setAttribute('width', '46');
      svg.setAttribute('height', '6');
      svg.setAttribute('aria-hidden', 'true');
      let curX = 0;
      for (const b of fp.buckets) {
        const w = Math.max(2, (46 * b.count) / fp.total);
        const rect = document.createElementNS(SVG_NS, 'rect');
        rect.setAttribute('x', curX.toFixed(1));
        rect.setAttribute('y', '0');
        rect.setAttribute('width', Math.min(46 - curX, w).toFixed(1));
        rect.setAttribute('height', '6');
        rect.setAttribute('class', b.cls);
        svg.appendChild(rect);
        curX += w;
        if (curX >= 46) break;
      }
      const tacTxt = document.createElement('span');
      tacTxt.className = 'lib-tac-txt';
      tacTxt.textContent = fp.buckets.slice(0, 2).map((b) => `${b.label} ${b.count}`).join(' · ');
      tacWrap.append(svg, tacTxt);
      frag.appendChild(tacWrap);
    }

    liveIntelBarEl.replaceChildren(frag);
    const mainHot = isSessionLive(mainLiveRoom.ch.session) || effectiveRunStatus(latestBuild) === 'running';
    liveIntelBarEl.classList.toggle('is-live-hot', mainHot);
    liveIntelBarEl.hidden = false;
  }

  function syncLiveJumpChrome() {
    if (!liveJumpEndBtn) return;
    let unseen = 0;
    if (activeRooms.has('main')) unseen += mainLiveRoom.ch.unseenLive || 0;
    if (activeRooms.has('lean-os')) unseen += leanOsLiveRoom.ch.unseenLive || 0;
    if (activeRooms.has('soc')) unseen += socLiveRoom.ch.unseenLive || 0;
    if (activeRooms.has('lab')) unseen += labLiveRoom.ch.unseenLive || 0;
    if (activeRooms.has('telemetry')) unseen += telemetryLiveRoom.ch.unseenLive || 0;
    liveJumpEndBtn.textContent = unseen > 0 ? `↑ LIVE (+${unseen})` : '↑ LIVE';
    liveJumpEndBtn.classList.toggle('is-unread', unseen > 0);
  }

  function syncCombinedRate() {
    if (!liveRateEl) return;
    let activeRate = 0;
    if (activeRooms.has('main')) activeRate += mainLiveRoom.ch.lastRate;
    if (activeRooms.has('lean-os')) activeRate += leanOsLiveRoom.ch.lastRate;
    if (activeRooms.has('soc')) activeRate += socLiveRoom.ch.lastRate;
    if (activeRooms.has('lab')) activeRate += labLiveRoom.ch.lastRate;
    if (activeRooms.has('telemetry')) activeRate += telemetryLiveRoom.ch.lastRate;
    liveRateEl.textContent = `${activeRate} ev/s`;
    liveRateEl.title = `Active event rate · #${mainLiveRoom.ch.seq}/${leanOsLiveRoom.ch.seq}/${socLiveRoom.ch.seq}/${labLiveRoom.ch.seq}/${telemetryLiveRoom.ch.seq}`;
  }

  function syncUnifiedFooter() {
    if (!liveFtrSummaryEl || activeRooms.size !== 1) return;
    const only = [...activeRooms][0];
    const target =
      only === 'lean-os'
        ? leanOsLiveRoom
        : only === 'soc'
          ? socLiveRoom
          : only === 'lab'
            ? labLiveRoom
            : only === 'telemetry'
              ? telemetryLiveRoom
              : mainLiveRoom;
    if (target.ch.footerSummary) liveFtrSummaryEl.textContent = target.ch.footerSummary;
  }

  function syncCombinedLiveChrome() {
    const mainOn = isSessionLive(mainLiveRoom.ch.session);
    const loOn = isSessionLive(leanOsLiveRoom.ch.session);
    const socOn = isSessionLive(socLiveRoom.ch.session);
    const labOn = isSessionLive(labLiveRoom.ch.session);
    const activeCnt = (mainOn ? 1 : 0) + (loOn ? 1 : 0) + (socOn ? 1 : 0) + (labOn ? 1 : 0);
    const anyOn = activeCnt > 0;
    const totalViewers =
      (activeRooms.has('main') ? mainLiveRoom.ch.session?.viewers || 0 : 0) +
      (activeRooms.has('lean-os') ? leanOsLiveRoom.ch.session?.viewers || 0 : 0) +
      (activeRooms.has('soc') ? socLiveRoom.ch.session?.viewers || 0 : 0) +
      (activeRooms.has('lab') ? labLiveRoom.ch.session?.viewers || 0 : 0);

    const buildHot =
      effectiveRunStatus(ctx.getLatestBuild?.()) === 'running' ||
      effectiveRunStatus(ctx.getLatestLeanOsBuild?.()) === 'running';
    const anyHot = anyOn || buildHot;
    const mainHot = mainOn || effectiveRunStatus(ctx.getLatestBuild?.()) === 'running';
    if (liveIntelBarEl) liveIntelBarEl.classList.toggle('is-live-hot', mainHot);
    if (liveDotEl) liveDotEl.className = anyHot ? 'dot streaming' : 'dot';
    if (paneDotEl) paneDotEl.className = anyHot ? 'dot streaming' : 'dot online';
    const liveLblEl = el('live-label');
    if (liveLblEl) liveLblEl.textContent = activeCnt >= 2 ? `LIVE (${activeCnt})` : 'LIVE';

    if (liveStatusEl) {
      const lbl = activeCnt >= 2 ? `${activeCnt} LIVE` : anyOn ? 'LIVE' : 'STANDBY';
      renderLiveStatePill(liveStatusEl, anyOn ? 'live' : 'standby', lbl);
    }
    renderViewerPill(liveViewersTopEl, totalViewers, 'active live feeds');
    const telOn = Boolean(telemetryLiveRoom.ch.ws && telemetryLiveRoom.ch.ws.readyState === WebSocket.OPEN);
    if (liveModeGroupEl) {
      const liveMap = { main: mainOn, 'lean-os': loOn, soc: socOn, lab: labOn, telemetry: telOn };
      for (const b of liveModeGroupEl.querySelectorAll('.fbtn')) {
        const rm = b.dataset.liveRoom || b.dataset.liveMode;
        b.classList.toggle('is-streaming', Boolean(liveMap[rm]));
      }
    }

    if (riscvDotEl) riscvDotEl.className = loOn ? 'dot streaming' : 'dot online';
    if (socDotEl) socDotEl.className = socOn ? 'dot streaming' : 'dot online';
    if (socLiveDotEl) socLiveDotEl.className = socOn ? 'dot streaming' : 'dot online';
    if (rvLiveDotEl) rvLiveDotEl.className = loOn ? 'dot streaming' : anyOn ? 'dot online' : 'dot';
    if (rvLiveLabelEl) rvLiveLabelEl.textContent = loOn ? 'OS LIVE' : 'LIVE FEED';
    ctx.setLiveRoomsActive?.(activeCnt);
    ctx.setMainSessionActive(mainOn);
    ctx.syncIndexLivePresetChrome();
    const gc = ctx.getGraphController();
    if (gc?.updateStreamSession && mainLiveRoom.ch.session) {
      gc.updateStreamSession(mainLiveRoom.ch.session);
    }
  }

  function updateLiveHeader(mainSession, leanOsSession, socSession, labSession) {
    if (mainSession) mainLiveRoom.updateColumnHeader(mainSession);
    if (leanOsSession) leanOsLiveRoom.updateColumnHeader(leanOsSession);
    if (socSession) socLiveRoom.updateColumnHeader(socSession);
    if (labSession) labLiveRoom.updateColumnHeader(labSession);
    syncCombinedLiveChrome();
  }

  function syncLiveConnections() {
    const currentMode = ctx.getCurrentMode();
    const drawerOpen = !livePaneEl.hidden;
    const indexNeedsLive =
      currentMode === 'index' &&
      (ctx.getColPreset() === 'live' || ctx.getLiveOnlyFilter() || ctx.getSortMode() === 13);
    const wantMain = currentMode === 'graph' || indexNeedsLive || (drawerOpen && activeRooms.has('main'));
    const wantLeanOs = currentMode === 'riscv' || (drawerOpen && activeRooms.has('lean-os'));
    const wantSoc = currentMode === 'soc' || (drawerOpen && activeRooms.has('soc'));
    const wantLab = drawerOpen && activeRooms.has('lab');
    const wantTelemetry = drawerOpen && activeRooms.has('telemetry');

    if (wantMain) mainLiveRoom.connect();
    else mainLiveRoom.disconnect('paused');

    if (wantLeanOs) leanOsLiveRoom.connect();
    else leanOsLiveRoom.disconnect('paused');

    if (wantSoc) socLiveRoom.connect();
    else socLiveRoom.disconnect('paused');

    if (wantLab) labLiveRoom.connect();
    else labLiveRoom.disconnect('paused');

    if (wantTelemetry) telemetryLiveRoom.connect();
    else telemetryLiveRoom.disconnect('paused');
  }

  function applyActiveRoomsUi() {
    if (activeRooms.size === 0) activeRooms.add('main');
    liveMode = activeRooms.size >= 2 ? 'parallel' : [...activeRooms][0];
    if (liveStreamsEl) {
      liveStreamsEl.dataset.mode = liveMode;
      liveStreamsEl.dataset.cols = String(activeRooms.size);
    }
    livePaneEl.classList.toggle('is-parallel', activeRooms.size >= 2);
    livePaneEl.classList.toggle('is-quad', activeRooms.size >= 4);
    const prevColHidden = {
      main: liveColMainEl ? liveColMainEl.hidden : true,
      'lean-os': liveColLeanOsEl ? liveColLeanOsEl.hidden : true,
      soc: liveColSocEl ? liveColSocEl.hidden : true,
      lab: liveColLabEl ? liveColLabEl.hidden : true,
      telemetry: liveColTelemetryEl ? liveColTelemetryEl.hidden : true,
    };
    if (liveColMainEl) liveColMainEl.hidden = !activeRooms.has('main');
    if (liveColLeanOsEl) liveColLeanOsEl.hidden = !activeRooms.has('lean-os');
    if (liveColSocEl) liveColSocEl.hidden = !activeRooms.has('soc');
    if (liveColLabEl) liveColLabEl.hidden = !activeRooms.has('lab');
    if (liveColTelemetryEl) liveColTelemetryEl.hidden = !activeRooms.has('telemetry');
    const reducedMotion = Boolean(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    if (!reducedMotion && !livePaneEl.hidden) {
      let revealedIdx = 0;
      for (const [rm, colEl] of [
        ['main', liveColMainEl],
        ['lean-os', liveColLeanOsEl],
        ['soc', liveColSocEl],
        ['lab', liveColLabEl],
        ['telemetry', liveColTelemetryEl],
      ]) {
        if (colEl && prevColHidden[rm] && !colEl.hidden && typeof colEl.animate === 'function') {
          colEl.animate(
            [
              { transform: 'translate3d(-28px, 0, 0)', opacity: 0 },
              { transform: 'translate3d(0, 0, 0)', opacity: 1 },
            ],
            {
              duration: 165,
              delay: revealedIdx * 14,
              easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
              fill: 'backwards',
            }
          );
          revealedIdx++;
        }
      }
    }
    if (liveNdjsonTopEl) {
      const firstRoom = [...activeRooms][0] || 'main';
      liveNdjsonTopEl.href = `/?log=live&room=${encodeURIComponent(firstRoom)}&format=ndjson`;
    }
    if (liveTzPillEl) {
      const tz = getLocalTzShort();
      liveTzPillEl.textContent = tz;
      liveTzPillEl.title = `All timestamps synced to your local 24h timezone (${tz}); exact UTC ISO shown on hover`;
    }
    if (liveModeGroupEl) {
      for (const b of liveModeGroupEl.querySelectorAll('.fbtn')) {
        const rm = b.dataset.liveRoom || b.dataset.liveMode;
        const on = activeRooms.has(rm);
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    syncCombinedLiveChrome();
    syncCombinedRate();
    syncUnifiedFooter();
    syncLiveJumpChrome();
    syncLiveConnections();
    updateLiveIntelDigest();
    if (!livePaneEl.hidden) refreshAllRooms();
  }

  function setLiveMode(mode) {
    if (mode === 'parallel') {
      activeRooms.clear();
      activeRooms.add('main');
      activeRooms.add('lean-os');
      activeRooms.add('soc');
    } else if (['main', 'lean-os', 'soc', 'lab', 'telemetry'].includes(mode)) {
      activeRooms.clear();
      activeRooms.add(mode);
    } else {
      return;
    }
    applyActiveRoomsUi();
  }

  function flushLeanOsRigRender() {
    const latestLeanOsBuild = ctx.getLatestLeanOsBuild();
    if (!leanOsRigDirty || !isPageVisible() || livePaneEl.hidden || !latestLeanOsBuild) return;
    leanOsRigDirty = false;
    renderCompactRigStrip(latestLeanOsBuild, leanOsRigEls, 'OS');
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
    if (ctx.getCurrentMode() !== 'telemetry' && livePaneEl.hidden) return;
    const snap = pendingBuildSnap;
    buildRenderDirty = false;
    renderBuildTelemetry(snap, false);
  }

  const MAX_BUILD_SNAPS = 12;
  function putBuildSnapshot(runId, snap) {
    if (!runId || !snap) return;
    if (buildSnapshotsByRunId.has(runId)) buildSnapshotsByRunId.delete(runId);
    buildSnapshotsByRunId.set(runId, snap);
    while (buildSnapshotsByRunId.size > MAX_BUILD_SNAPS) {
      const oldest = buildSnapshotsByRunId.keys().next().value;
      if (oldest !== undefined) buildSnapshotsByRunId.delete(oldest);
      else break;
    }
  }

  function scheduleBuildTelemetryRender(build, fromHistorySelect = false) {
    if (!build) return;
    if (build.run_id && Array.isArray(build.samples)) {
      putBuildSnapshot(build.run_id, build);
    }
    if (!fromHistorySelect) {
      ctx.setLatestBuild(build);
      ctx.syncIndexLivePresetChrome();
    }
    if (Array.isArray(build.modules) && build.modules.length) {
      let modAdded = false;
      const updates = [];
      for (const m of build.modules) {
        if (m?.module) {
          if (!colabByMod.has(m.module)) modAdded = true;
          colabByMod.set(m.module, m);
          updates.push({
            module: m.module,
            ts: Number(m.ts || build.updated_at || 0),
            elapsed_ms: Number(m.elapsed_ms || 0),
            elab_ms: Number(m.elab_ms || 0),
            kernel_ms: Number(m.kernel_ms || 0),
            heartbeats: Number(m.heartbeats || 0),
            status: m.status === 'failed' ? 'failed' : 'built',
            run_id: build.run_id || '',
          });
        }
      }
      if (updates.length) ctx.mergeLiveActiveModules?.(updates);
      if (modAdded || ctx.getCurrentMode() === 'index') {
        ctx.scheduleIndexLiveRefresh(ctx.getLiveOnlyFilter() || ctx.getSortMode() === 12 || ctx.getSortMode() === 13, false);
      }
    }
    if (Array.isArray(build.recent_runs) && build.recent_runs.length) {
      const freshCutoff = Date.now() - 5 * 60 * 1000;
      const targetUpdates = [];
      for (const r of build.recent_runs) {
        const isFreshRunning = r?.status === 'running' && Number(r.updated_at || 0) > freshCutoff;
        const st = isFreshRunning ? 'working' : r?.status === 'failed' ? 'failed' : r?.status === 'completed' ? 'built' : 'active';
        for (const tok of String(r?.target || '').split(/[\s+,]+/)) {
          if (isValidLeanModuleName(tok)) {
            targetUpdates.push({ module: tok, ts: Number(r.updated_at || 0), status: st, run_id: r.run_id || '' });
          }
        }
      }
      if (targetUpdates.length && ctx.mergeLiveActiveModules?.(targetUpdates)) {
        ctx.scheduleIndexLiveRefresh(ctx.getLiveOnlyFilter() || ctx.getSortMode() === 13, false);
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
    if (!pendingBuildSnap || !selectedBuildRunId || build.run_id === selectedBuildRunId || pendingBuildSnap.run_id !== selectedBuildRunId) {
      pendingBuildSnap = build;
    }
    buildRenderDirty = true;
    if (!isPageVisible() || (ctx.getCurrentMode() !== 'telemetry' && livePaneEl.hidden)) return;
    if (buildRenderTimer) return;
    buildRenderTimer = setTimeout(() => {
      buildRenderTimer = null;
      requestAnimationFrame(flushBuildTelemetryRender);
    }, 150);
  }

  function applyBuildDelta(delta, isLeanOs = false) {
    if (!delta || !delta.run_id) return;
    if (isLeanOs) {
      const latestLeanOsBuild = ctx.getLatestLeanOsBuild();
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
    const latestBuild = ctx.getLatestBuild();
    let snap = buildSnapshotsByRunId.get(delta.run_id);
    if (!snap && latestBuild && latestBuild.run_id === delta.run_id && Array.isArray(latestBuild.samples)) {
      snap = latestBuild;
      if (!Array.isArray(snap.modules)) snap.modules = [];
      putBuildSnapshot(delta.run_id, snap);
    }
    if (!snap) {
      if ((ctx.getCurrentMode() === 'telemetry' || !livePaneEl.hidden) && !bgBuildFetching.has(delta.run_id)) {
        const targetRunId = delta.run_id;
        bgBuildFetching.add(targetRunId);
        fetch(`/?log=builds&room=main&run_id=${encodeURIComponent(targetRunId)}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((doc) => {
            const fetched = doc?.build;
            if (!fetched) return;
            const curLatest = ctx.getLatestBuild();
            if (
              (!Array.isArray(fetched.recent_runs) || !fetched.recent_runs.length) &&
              Array.isArray(curLatest?.recent_runs) &&
              curLatest.recent_runs.length
            ) {
              fetched.recent_runs = curLatest.recent_runs;
            }
            if (!fetched.total_runs && curLatest?.total_runs) {
              fetched.total_runs = curLatest.total_runs;
            }
            putBuildSnapshot(fetched.run_id, fetched);
            if (!selectedBuildRunId || selectedBuildRunId === fetched.run_id) {
              scheduleBuildTelemetryRender(fetched, false);
            } else if (currentRenderedBuild || curLatest) {
              syncBuildInstanceTabs(currentRenderedBuild || curLatest);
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
    const syncRunSummaryIn = (runs) => {
      if (!Array.isArray(runs)) return;
      const rr = runs.find((r) => r.run_id === delta.run_id);
      if (!rr) return;
      rr.status = snap.status;
      rr.updated_at = snap.updated_at;
      rr.finished_at = snap.finished_at;
      rr.sample_count = snap.samples?.length || rr.sample_count;
      rr.module_count = snap.modules?.length || rr.module_count;
      if (typeof delta.last_cpu_pct === 'number') rr.last_cpu_pct = delta.last_cpu_pct;
      if (typeof delta.last_ram_used_gb === 'number') rr.last_ram_used_gb = delta.last_ram_used_gb;
    };
    const seenRunLists = new Set();
    const touchRunList = (runs) => {
      if (!Array.isArray(runs) || seenRunLists.has(runs)) return;
      seenRunLists.add(runs);
      syncRunSummaryIn(runs);
    };
    touchRunList(snap.recent_runs);
    for (const cachedSnap of buildSnapshotsByRunId.values()) touchRunList(cachedSnap?.recent_runs);
    touchRunList(currentRenderedBuild?.recent_runs);
    touchRunList(latestBuild?.recent_runs);
    scheduleBuildTelemetryRender(snap, false);
    const gc = ctx.getGraphController();
    if (delta.modules?.length && gc?.ingestBuildSnapshot) {
      gc.ingestBuildSnapshot(snap);
    }
  }

  async function selectBuildRun(runId) {
    if (!runId) return;
    selectedBuildRunId = runId;
    const cached = buildSnapshotsByRunId.get(runId);
    const latestBuild = ctx.getLatestBuild();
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
        const curLatest = ctx.getLatestBuild();
        if (
          (!Array.isArray(doc.build.recent_runs) || !doc.build.recent_runs.length) &&
          Array.isArray(curLatest?.recent_runs) &&
          curLatest.recent_runs.length
        ) {
          doc.build.recent_runs = curLatest.recent_runs;
        }
        if (!doc.build.total_runs && curLatest?.total_runs) {
          doc.build.total_runs = curLatest.total_runs;
        }
        putBuildSnapshot(doc.build.run_id, doc.build);
        renderBuildTelemetry(doc.build, true);
      }
    } catch (_) {
      if (buildRunBadgeEl) buildRunBadgeEl.textContent = `${runId} · FETCH ERR (offline?)`;
    }
  }

  function syncBuildInstanceTabs(build) {
    const runs = Array.isArray(build?.recent_runs) ? build.recent_runs : [];
    const totalArchivedRuns = Math.max(runs.length, Number(build?.total_runs) || 0);
    const curId = selectedBuildRunId || build?.run_id || '';
    const liveRuns = runs
      .filter((r) => effectiveRunStatus(r) === 'running')
      .sort((a, b) => (a.started_at || 0) - (b.started_at || 0) || a.run_id.localeCompare(b.run_id));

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
          const mergedHost = cached?.host ? { ...r, ...cached.host } : r;
          const hw = shortColabHw(mergedHost);
          const geo = shortColabGeo(mergedHost);
          const mach = classifyMachineSpec(mergedHost);
          const st = effectiveRunStatus(r);
          if (isLive) totalCuHr += resolveCuPerHr(r, mergedHost, 0.26);

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.role = 'tab';
          btn.className = `build-inst-tab${isActive ? ' active' : ''}${isLive ? '' : ' is-archived'}`;
          btn.dataset.runId = r.run_id;
          btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
          btn.title = `${r.run_id} · ${st.toUpperCase()} · ${mach.shortKind} ${hw}${geo ? ` · ${geo}` : ''} · target: ${r.target || 'PhysProof'}`;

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
          top.append(dot, createTelIcon(mach.icon, `tel-ico-sm ${mach.tone}`), idEl, hwEl);
          const tabFlags = createGeoFlagPair(mergedHost);
          if (tabFlags) top.appendChild(tabFlags);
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

        // Fill center space of Machine Header Bar with active machine hardware ribbon + State/Country SVG flags
        const activeSnap = buildSnapshotsByRunId.get(curId) || (build?.run_id === curId ? build : null) || build;
        const activeHost = { run_id: curId, ...(curRunSummary || {}), ...(activeSnap?.host || {}) };
        if (Object.keys(activeHost).length > 0) {
          const aMach = classifyMachineSpec(activeHost);
          const aGeo = resolveZoneGeoMeta(activeHost);
          const banner = document.createElement('div');
          banner.className = 'build-inst-banner';

          const pill = document.createElement('span');
          pill.className = `bib-pill ${aMach.tone}`;
          const pillTitle = activeHost.machine_type ? `${aMach.shortKind} · ${activeHost.machine_type}` : `${aMach.shortKind} · ${aMach.label}`;
          const pillStrong = document.createElement('strong');
          pillStrong.textContent = aMach.shortKind;
          pill.append(
            createTelIcon(aMach.icon, `tel-ico ${aMach.tone}`),
            pillStrong,
            document.createTextNode(activeHost.machine_type ? ` · ${activeHost.machine_type}` : ` · ${aMach.label}`)
          );
          pill.title = `${activeHost.provider || 'Google Colab'} · ${pillTitle}`;
          banner.appendChild(pill);

          const addSep = (cls = '') => {
            const sp = document.createElement('span');
            sp.className = cls ? `bib-sep ${cls}` : 'bib-sep';
            sp.textContent = '·';
            banner.appendChild(sp);
          };

          const cpuShort = shortRigCpuModel(activeHost.cpu_model);
          const l3m = /L3\s+([\d.]+)\s*(MiB|MB|KiB|KB)/i.exec(String(activeHost.cpu_cache || ''));
          const l3Short = l3m ? `${Math.round(parseFloat(l3m[1]))}${l3m[2][0].toUpperCase()} L3` : '';
          if (cpuShort || activeHost.cpu_cores) {
            const gCpu = document.createElement('span');
            gCpu.className = 'bib-spec-grp';
            gCpu.appendChild(createTelIcon('cpu', 'tel-ico-sm is-cpu'));
            const stCpu = document.createElement('strong');
            stCpu.textContent = cpuShort || `${activeHost.cpu_cores} vCPU`;
            gCpu.appendChild(stCpu);
            const cpuMeta = [
              activeHost.cpu_cores ? `${activeHost.cpu_cores}c` : '',
              l3Short,
              activeHost.cpu_mhz ? `${(Number(activeHost.cpu_mhz) / 1000).toFixed(1)}GHz` : '',
            ].filter(Boolean).join(' · ');
            if (cpuMeta) gCpu.appendChild(document.createTextNode(` (${cpuMeta})`));
            banner.appendChild(gCpu);
          }

          if (activeHost.ram_total_gb) {
            addSep();
            const gRam = document.createElement('span');
            gRam.className = 'bib-spec-grp';
            gRam.appendChild(createTelIcon('ram', 'tel-ico-sm is-gpu'));
            const stRam = document.createElement('strong');
            stRam.textContent = `${Math.round(Number(activeHost.ram_total_gb))}G`;
            gRam.append(stRam, document.createTextNode(' RAM'));
            banner.appendChild(gRam);
          }

          if (activeHost.disk_total_gb) {
            addSep('bib-hide-md');
            const gDisk = document.createElement('span');
            gDisk.className = 'bib-spec-grp bib-hide-md';
            gDisk.appendChild(createTelIcon('disk', 'tel-ico-sm'));
            gDisk.appendChild(document.createTextNode(
              activeHost.disk_free_gb != null
                ? `${Math.round(Number(activeHost.disk_free_gb))}/${Math.round(Number(activeHost.disk_total_gb))}G disk`
                : `${Math.round(Number(activeHost.disk_total_gb))}G disk`
            ));
            banner.appendChild(gDisk);
          }

          const distroShort = String(activeHost.distro || '').replace(/^Ubuntu\s+/i, 'Ubuntu ').split(/\s+LTS/i)[0].trim();
          const leanShort = String(activeHost.lean_version || '').replace(/^Lean\s*\(version\s*/i, 'Lean ').replace(/,.*$/, '').replace(/\)$/, '').trim();
          if (distroShort || leanShort) {
            addSep('bib-hide-md');
            const gOs = document.createElement('span');
            gOs.className = 'bib-spec-grp bib-hide-md';
            gOs.appendChild(createTelIcon('os', 'tel-ico-sm'));
            gOs.appendChild(document.createTextNode([distroShort, leanShort].filter(Boolean).join(' · ')));
            banner.appendChild(gOs);
          }

          const bFlags = createGeoFlagPair(activeHost);
          const zoneLabel = [
            activeHost.gcp_region || activeHost.gcp_zone || (aGeo.stateName ? `${aGeo.stateName}${aGeo.country ? `, ${aGeo.country}` : ''}` : ''),
            activeHost.edge_colo ? `CF ${activeHost.edge_colo}` : '',
            activeHost.asn || '',
          ].filter(Boolean).join(' · ');
          if (bFlags || zoneLabel) {
            addSep();
            const gGeo = document.createElement('span');
            gGeo.className = 'bib-spec-grp';
            if (bFlags) gGeo.appendChild(bFlags);
            if (zoneLabel) {
              const zStrong = document.createElement('strong');
              zStrong.textContent = zoneLabel;
              gGeo.appendChild(zStrong);
            }
            banner.appendChild(gGeo);
          }
          frag.appendChild(banner);
        }

        const sum = document.createElement('div');
        sum.className = 'build-inst-summary';
        if (liveRuns.length > 0) {
          const stEl = document.createElement('strong');
          stEl.textContent = `${liveRuns.length} LIVE`;
          const cuEl = document.createElement('span');
          cuEl.className = 'bis-cu';
          cuEl.textContent = `${totalCuHr.toFixed(2)} CU/hr ($${(totalCuHr * 0.1).toFixed(3)}/hr)`;
          sum.append(createTelIcon('bolt', 'tel-ico-sm is-tpu'), stEl, document.createTextNode(' · '), cuEl);
        } else {
          sum.append(createTelIcon('cloud', 'tel-ico-sm'), document.createTextNode(`0 LIVE · ${fmtNum(totalArchivedRuns)} archived`));
        }
        frag.appendChild(sum);
        const prevScrollLeft = buildInstanceTabsEl.scrollLeft || 0;
        buildInstanceTabsEl.replaceChildren(frag);
        if (prevScrollLeft > 0) buildInstanceTabsEl.scrollLeft = prevScrollLeft;
      }
    }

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
    if (!buildRunSelectEl || !build || ctx.getCurrentMode() !== 'telemetry') return;
    const runs = Array.isArray(build.recent_runs) ? build.recent_runs : [];
    if (!runs.length) {
      buildRunSelectEl.hidden = true;
      lastBuildRunsSig = '';
      return;
    }
    buildRunSelectEl.hidden = false;
    if (typeof document !== 'undefined' && document.activeElement === buildRunSelectEl && lastBuildRunsSig) return;
    const curId = selectedBuildRunId || build.run_id;
    let sig = curId;
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i];
      sig += `|${r.run_id}:${effectiveRunStatus(r)}:${r.sample_count != null ? Math.floor(r.sample_count / 10) : ''}`;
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

  function renderBuildModulesTable(build, fromHistorySelect = false) {
    if (!buildModulesBodyEl || !build) return;
    const rawMods = Array.isArray(build.modules) ? build.modules : [];
    const effBuildStatus = effectiveRunStatus(build);
    const isRunning = effBuildStatus === 'running';
    const stdAxioms = new Set(['propext', 'Classical.choice', 'Quot.sound']);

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

    const rawTargets = String(build.target || '')
      .split(/\s*\+\s*|\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const targetMatchSet = new Set(rawTargets);
    const isRootTargetMod = (modName) => {
      if (!modName || !rawTargets.length) return false;
      if (targetMatchSet.has(modName)) return true;
      for (const tg of rawTargets) {
        if (modName === tg || modName.endsWith(`.${tg}`)) return true;
      }
      return false;
    };

    let okCnt = 0;
    let failCnt = 0;
    let customAxCnt = 0;
    let wallTimedCnt = 0;
    let leanProfiledCnt = 0;
    let rootModCnt = 0;
    for (const m of rawMods) {
      if (m.status === 'failed') failCnt++;
      else okCnt++;
      if (m.elapsed_ms > 0) wallTimedCnt++;
      if (m.elab_ms > 0 || m.kernel_ms > 0 || m.heartbeats > 0) leanProfiledCnt++;
      if (isRootTargetMod(m.module)) rootModCnt++;
      const axList = Array.isArray(m.axioms) ? m.axioms : [];
      if (axList.some((a) => !stdAxioms.has(a))) customAxCnt++;
    }

    if (buildModBarEl) {
      const bFrag = document.createDocumentFragment();
      const pills = document.createElement('div');
      pills.className = 'build-mod-pills';
      const defs = [
        ['all', `ALL COMPILED (${rawMods.length})`],
        ...(rawTargets.length ? [['roots', `ROOT TARGETS (${rootModCnt}/${rawTargets.length})`]] : []),
        ['failed', `FAILED (${failCnt})`],
        ['custom_ax', `CUSTOM AX (${customAxCnt})`],
        ['slowest', leanProfiledCnt ? 'SLOWEST (PROFILER)' : wallTimedCnt ? 'SLOWEST (WALL)' : 'SLOWEST (ΔT)'],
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
      summarySpan.className = 'build-mod-summary';
      const timingNote = leanProfiledCnt > 0
        ? `${leanProfiledCnt} Lean-profiled`
        : wallTimedCnt > 0
          ? `${wallTimedCnt} wall-timed · pass --profile for elab/kernel`
          : 'arrival ~Δt (pass --profile for Lean elab/kernel)';
      const graphSummary = rawTargets.length
        ? `${rawTargets.length} requested target${rawTargets.length === 1 ? '' : 's'} → ${fmtNum(rawMods.length)} compiled (${okCnt} ok · ${failCnt} failed · ${timingNote})`
        : `${okCnt} ok · ${failCnt} failed · ${timingNote}`;
      summarySpan.append(createTelIcon('tree', 'tel-ico-sm'), document.createTextNode(graphSummary));
      bFrag.append(pills, summarySpan);
      buildModBarEl.replaceChildren(bFrag);
    }

    let decorated = rawMods.map((m, idx) => ({
      m,
      idx,
      estMs: estDeltaByIdx.get(idx) || 0,
      hasCustomAx: Array.isArray(m.axioms) && m.axioms.some((a) => !stdAxioms.has(a)),
      isRootTarget: isRootTargetMod(m.module),
    }));

    if (buildModFilter === 'roots') {
      decorated = decorated.filter((x) => x.isRootTarget);
    } else if (buildModFilter === 'failed') {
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
      for (const { m, estMs, hasCustomAx, isRootTarget } of decorated) {
        const tr = document.createElement('tr');
        const mk = `${runKey}:${m.module}`;
        if (applyFreshGlow(tr, buildModFreshAt, mk, 'tr-fresh')) {
          if (m.status === 'ok') tr.classList.add('tr-fresh-pure');
          else if (m.status === 'failed') tr.classList.add('tr-fresh-ax');
        }
        const tdMod = document.createElement('td');
        const modBtn = document.createElement('button');
        modBtn.type = 'button';
        modBtn.className = 'build-mod-link';
        modBtn.textContent = m.module;
        modBtn.title = m.ts
          ? `${m.module} · completed ${fmtDateClock(m.ts, true)} — click for beautified Lean Viewer`
          : `${m.module} — click for beautified Lean Viewer`;
        modBtn.addEventListener('click', () => ctx.openLeanViewer?.(m.module));
        tdMod.appendChild(modBtn);
        if (rawTargets.length) {
          const roleEl = document.createElement('span');
          roleEl.className = isRootTarget ? 'build-mod-role is-root' : 'build-mod-role is-dep';
          roleEl.textContent = isRootTarget ? 'ROOT' : 'DEP';
          roleEl.title = isRootTarget
            ? 'Directly requested lake build target'
            : 'Transitive upstream Lean 4 dependency compiled for requested build targets';
          tdMod.appendChild(roleEl);
        }
        const tdPh = document.createElement('td');
        tdPh.textContent = m.ts
          ? `${(m.phase || 'compile').toUpperCase()} · ${fmtDateClock(m.ts, true)}`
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
    const latestBuild = ctx.getLatestBuild();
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
      putBuildSnapshot(build.run_id, build);
    }
    if (!fromHistorySelect) {
      ctx.setLatestBuild(build);
      ctx.syncIndexLivePresetChrome();
      if (!selectedBuildRunId && build.run_id) {
        const liveRuns = (Array.isArray(build.recent_runs) ? build.recent_runs : [])
          .filter((r) => effectiveRunStatus(r) === 'running')
          .sort((a, b) => (a.started_at || 0) - (b.started_at || 0));
        selectedBuildRunId = liveRuns.length ? liveRuns[0].run_id : build.run_id;
      }
      if (selectedBuildRunId && selectedBuildRunId !== build.run_id) {
        const refBuild = buildSnapshotsByRunId.get(selectedBuildRunId) || currentRenderedBuild || build;
        if (
          refBuild !== build &&
          Array.isArray(build.recent_runs) &&
          build.recent_runs.length > (Array.isArray(refBuild.recent_runs) ? refBuild.recent_runs.length : 0)
        ) {
          refBuild.recent_runs = build.recent_runs;
        }
        syncBuildInstanceTabs(refBuild);
        syncBuildRunSelector(refBuild);
        syncBuildFleetStack(refBuild);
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
      ctx.syncIndexLivePresetChrome();
      const colPreset = ctx.getColPreset();
      if (colPreset === 'live') ctx.updateColumnHeaders();
      const sortMode = ctx.getSortMode();
      const liveOnlyFilter = ctx.getLiveOnlyFilter();
      if (ctx.getCurrentMode() === 'index' && ctx.getRows().length && (modAdded || colPreset === 'live' || colPreset === 'wide' || liveOnlyFilter || sortMode === 12 || sortMode === 13)) {
        if (liveOnlyFilter || sortMode === 12 || sortMode === 13) ctx.runSearch(false);
        else ctx.renderPool(true);
      }
    }

    const telVisible = ctx.getCurrentMode() === 'telemetry';
    const liveVisible = !livePaneEl.hidden;
    if (!telVisible && !liveVisible) return;

    syncBuildInstanceTabs(build);
    if (liveVisible) {
      renderCompactRigStrip(build, mainRigEls, 'COLAB');
    }
    if (!telVisible) return;

    syncBuildRunSelector(build);
    const meta = ctx.getMeta();
    const h = build.host || {};
    const sm = build.summary || {};
    const samples = Array.isArray(build.samples) ? build.samples : [];
    const mods = Array.isArray(build.modules) ? build.modules : [];
    const runs = Array.isArray(build.recent_runs) ? build.recent_runs : [];
    const last = samples.length ? samples[samples.length - 1] : null;
    const first = samples.length ? samples[0] : null;
    const effBuildStatus = effectiveRunStatus(build);
    const isRunning = effBuildStatus === 'running';

    const startMs = build.started_at || (first?.ts || 0);
    const endMs = build.finished_at || build.updated_at || (last?.ts || 0);
    const derivedElapsedS = sm.elapsed_s
      ? Number(sm.elapsed_s)
      : startMs && endMs && endMs >= startMs
        ? (endMs - startMs) / 1000
        : samples.length
          ? samples.length * 0.5
          : 0;
    const cuPerHr = resolveCuPerHr(sm, { ...h, run_id: build.run_id }, 0.26);
    const estCu = cuPerHr === 0 ? 0 : sm.cu_consumed != null ? Number(sm.cu_consumed) : (derivedElapsedS / 3600) * cuPerHr;
    const estUsd = cuPerHr === 0 ? 0 : sm.usd_consumed != null ? Number(sm.usd_consumed) : estCu * 0.1;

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

    if (buildRunBadgeEl) {
      const badgeParts = [
        build.run_id,
        effBuildStatus.toUpperCase(),
        derivedElapsedS > 0 ? fmtDurationS(derivedElapsedS) : '',
        cuPerHr === 0 ? 'LOCAL · 0 CU' : estCu > 0 ? `${estCu.toFixed(4)} CU ($${estUsd.toFixed(4)})` : '',
      ].filter(Boolean);
      buildRunBadgeEl.textContent = badgeParts.join(' · ');
    }

    if (samples.length) {
      const telAxis = computeSparkTimeAxis(samples, startMs, endMs);
      const tsAll = samples.map((x) => Number(x.ts || 0));
      const cpuTxt = `now ${last.cpu_pct.toFixed(1)}% · avg ${avgCpu.toFixed(0)}% · peak ${peakCpu.toFixed(0)}% · load ${last.load1.toFixed(2)}`;
      const ramTxt = `now ${last.ram_used_gb.toFixed(2)}/${ramCap.toFixed(1)} GB · peak ${peakRam.toFixed(2)} GB`;
      const ioTxt = `disk ${(last.disk_r_mbs + last.disk_w_mbs).toFixed(1)} · net ${(last.net_rx_mbs + last.net_tx_mbs).toFixed(1)} · peak ${peakIo.toFixed(1)} MB/s`;
      spCpuValEl.textContent = cpuTxt;
      spCpuValEl.title = cpuTxt;
      spRamValEl.textContent = ramTxt;
      spRamValEl.title = ramTxt;
      spIoValEl.textContent = ioTxt;
      spIoValEl.title = ioTxt;

      const cpuSeriesList = [{ vals: cpuSeries, color: '#38bdf8' }];
      const ramSeriesList = [{ vals: ramSeries, color: '#34d399' }];
      const ioSeriesList = [
        { vals: diskIoSeries, color: '#fbbf24' },
        { vals: netIoSeries, color: '#38bdf8' },
      ];
      drawSparkline(buildSparkCpuEl, cpuSeriesList, 100, isRunning, { timestamps: tsAll, yTopLabel: '100%' });
      drawSparkline(buildSparkRamEl, ramSeriesList, ramCap, isRunning, { timestamps: tsAll, yTopLabel: `${Math.round(ramCap)}G` });
      drawSparkline(buildSparkIoEl, ioSeriesList, 0, isRunning, { timestamps: tsAll, yTopLabel: `${Math.max(1, Math.ceil(peakIo))}M/s` });
      renderSparkTimeAxis(spCpuAxisEl, telAxis, isRunning);
      renderSparkTimeAxis(spRamAxisEl, telAxis, isRunning);
      renderSparkTimeAxis(spIoAxisEl, telAxis, isRunning);

      const bindTelScrub = (canvas, seriesList, maxVal, yTopLabel, valEl, baseTxt, fmtScrub) => {
        if (!canvas) return;
        canvas._telScrub = { samples, timestamps: tsAll, seriesList, maxVal, isRunning, yTopLabel, valEl, baseTxt, fmtScrub };
        if (canvas._telScrubWired) return;
        canvas._telScrubWired = true;
        canvas.addEventListener('pointermove', (e) => {
          const st = canvas._telScrub;
          if (!st || st.samples.length < 2) return;
          const rect = canvas.getBoundingClientRect();
          if (rect.width <= 0) return;
          const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          const hit = findSampleAtFrac(st.samples, frac);
          if (!hit?.sample) return;
          drawSparkline(canvas, st.seriesList, st.maxVal, st.isRunning, {
            timestamps: st.timestamps,
            yTopLabel: st.yTopLabel,
            scrubIdx: hit.index,
            scrubFrac: hit.xFrac,
          });
          if (st.valEl) st.valEl.textContent = st.fmtScrub(hit);
        });
        canvas.addEventListener('pointerleave', () => {
          const st = canvas._telScrub;
          if (!st) return;
          drawSparkline(canvas, st.seriesList, st.maxVal, st.isRunning, {
            timestamps: st.timestamps,
            yTopLabel: st.yTopLabel,
          });
          if (st.valEl) st.valEl.textContent = st.baseTxt;
        });
      };
      bindTelScrub(buildSparkCpuEl, cpuSeriesList, 100, '100%', spCpuValEl, cpuTxt, (hit) => `${fmtLiveClockOnly(hit.ts)} (+${fmtCompactSpanS(hit.offsetS)}) · CPU ${Number(hit.sample.cpu_pct || 0).toFixed(1)}% · load ${Number(hit.sample.load1 || 0).toFixed(2)}`);
      bindTelScrub(buildSparkRamEl, ramSeriesList, ramCap, `${Math.round(ramCap)}G`, spRamValEl, ramTxt, (hit) => `${fmtLiveClockOnly(hit.ts)} (+${fmtCompactSpanS(hit.offsetS)}) · RAM ${Number(hit.sample.ram_used_gb || 0).toFixed(2)}/${ramCap.toFixed(1)} GB`);
      bindTelScrub(buildSparkIoEl, ioSeriesList, 0, `${Math.max(1, Math.ceil(peakIo))}M/s`, spIoValEl, ioTxt, (hit) => `${fmtLiveClockOnly(hit.ts)} (+${fmtCompactSpanS(hit.offsetS)}) · disk ${((hit.sample.disk_r_mbs || 0) + (hit.sample.disk_w_mbs || 0)).toFixed(1)} · net ${((hit.sample.net_rx_mbs || 0) + (hit.sample.net_tx_mbs || 0)).toFixed(1)} MB/s`);
    }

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
          'gauge',
        ],
        [
          'CPU SATURATION',
          samples.length ? `${avgCpu.toFixed(0)}% avg · ${satPct}% ≥80%` : '—',
          samples.length ? `peak ${peakCpu.toFixed(0)}% · max load ${peakLoad.toFixed(2)} / ${h.cpu_cores || 8}c` : 'no samples',
          'c-live',
          'cpu',
        ],
        [
          'MEMORY HEADROOM',
          samples.length ? `peak ${peakRam.toFixed(1)} / ${ramCap.toFixed(0)} GB (${ramPeakPct}%)` : '—',
          samples.length ? `avg ${avgRam.toFixed(1)} GB · ${ramHeadroom.toFixed(1)} GB OOM margin` : 'no samples',
          ramPeakPct >= 85 ? 'c-sorry' : 'c-pure',
          'ram',
        ],
        [
          'DISK & NET VOLUME',
          samples.length ? `${totalDiskMb >= 1024 ? `${(totalDiskMb / 1024).toFixed(2)} GB` : `${totalDiskMb.toFixed(0)} MB`} disk` : '—',
          samples.length ? `${totalNetMb.toFixed(1)} MB net · peak R${peakDiskR.toFixed(1)}/W${peakDiskW.toFixed(1)} MB/s` : 'no samples',
          'c-sorry',
          'disk',
        ],
        [
          'ESTIMATED CU BURN',
          cuPerHr === 0 ? 'LOCAL · 0 CU ($0.00)' : derivedElapsedS > 0 ? `${estCu.toFixed(4)} CU (~$${estUsd.toFixed(4)})` : `${cuPerHr} CU/hr`,
          `${cuPerHr === 0 ? '0 CU/hr (local rig)' : `${cuPerHr} CU/hr`} · ${samples.length} samples (${startMs ? fmtClock(startMs) : '—'})`,
          cuPerHr === 0 ? 'c-pure' : '',
          'bolt',
        ],
        [
          'RUN FLEET & AXIOMS',
          runs.length
            ? `${runs.length} runs: ${runOk} ok · ${runRun} live${runStalled ? ` · ${runStalled} stalled` : ''} · ${runFail} fail`
            : effBuildStatus,
          customAxMods > 0 ? `${customAxMods} modules w/ custom axioms` : `0 custom axioms flagged in run`,
          customAxMods > 0 ? 'c-ax' : 'c-pure',
          'shield',
        ],
      ];
      if (buildKpiNodes && buildKpiNodes.length === kpis.length && buildAnalyticsStripEl.childElementCount === kpis.length && buildKpiNodes[0]?.ev?.isConnected) {
        for (let i = 0; i < kpis.length; i++) {
          const [, v, s, cls] = kpis[i];
          const node = buildKpiNodes[i];
          const nextCls = cls ? `bv ${cls}` : 'bv';
          if (node.ev.className !== nextCls) node.ev.className = nextCls;
          if (node.ev.textContent !== v) node.ev.textContent = v;
          if (node.es.textContent !== s) node.es.textContent = s;
        }
      } else {
        const kFrag = document.createDocumentFragment();
        const nextNodes = [];
        for (const [k, v, s, cls, ico] of kpis) {
          const box = document.createElement('div');
          box.className = 'build-kpi';
          const ek = document.createElement('span');
          ek.className = 'bk';
          ek.append(createTelIcon(ico, 'tel-ico-sm'), document.createTextNode(k));
          const ev = document.createElement('span');
          ev.className = cls ? `bv ${cls}` : 'bv';
          ev.textContent = v;
          const es = document.createElement('span');
          es.className = 'bs';
          es.textContent = s;
          box.append(ek, ev, es);
          kFrag.appendChild(box);
          nextNodes.push({ ev, es });
        }
        buildKpiNodes = nextNodes;
        buildAnalyticsStripEl.replaceChildren(kFrag);
      }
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
      const specSig = `${build.run_id || ''}|${effBuildStatus}|${exitLbl}|${headSha}|${build.target || ''}|${h.machine_type || ''}|${h.edge_colo || ''}|${cacheStr}|${mods.length}|${Math.floor(samples.length / 20)}`;
      if (fromHistorySelect || specSig !== lastBuildSpecRenderSig) {
        lastBuildSpecRenderSig = specSig;
        const specMach = classifyMachineSpec(h);
        const specGeo = resolveZoneGeoMeta(h);
        const simdShort = String(h.cpu_flags || '').trim().toUpperCase().split(/\s+/).filter(Boolean).slice(0, 5).join('/');
        const zoneLoc = h.gcp_zone || h.gcp_region || (specGeo.stateName ? `${specGeo.stateName}` : '—');
        const stateTag = specGeo.stateName && !String(zoneLoc).toLowerCase().includes(specGeo.stateName.toLowerCase())
          ? `, ${specGeo.stateName}`
          : '';
        const specs = [
          [
            'GOOGLE COLAB TIER / MACHINE',
            `${h.provider || 'Google Colab'} · ${h.runtime_tier || 'CPU High-RAM'} · ${h.machine_type || '—'}`,
            specMach.icon,
            specMach.tone,
            false,
          ],
          [
            'CPU MODEL / ARCH / CORES',
            `${h.cpu_model || '—'} (${h.cpu_arch || 'x86_64'}, ${h.cpu_cores || '—'}c${h.cpu_threads && h.cpu_threads !== h.cpu_cores ? `/${h.cpu_threads}t` : ''} @ ${h.cpu_mhz || '—'} MHz · ${h.cpu_cache || '—'}${simdShort ? ` · ${simdShort}` : ''})`,
            'cpu',
            'is-cpu',
            false,
          ],
          [
            'RAM / SWAP / ACCELERATOR',
            `${h.ram_total_gb || '—'} GB RAM (${h.ram_avail_gb || '—'} GB avail) · Swap ${h.swap_total_gb ?? 0} GB · ${h.accelerator || 'None (CPU High-RAM)'}`,
            specMach.kind === 'gpu' ? 'gpu' : specMach.kind === 'tpu' ? 'tpu' : 'ram',
            specMach.kind !== 'cpu' ? specMach.tone : 'is-gpu',
            false,
          ],
          [
            'DISK / FS / THROUGHPUT',
            `${h.disk_fs || '—'} · ${h.disk_free_gb || '—'}/${h.disk_total_gb || '—'} GB free · ${diskRateStr}`,
            'disk',
            '',
            false,
          ],
          [
            'OS / KERNEL / LEAN 4',
            `${h.distro || 'Ubuntu'} · ${h.kernel || '—'} · ${h.lean_version || 'lean4'}`,
            'os',
            '',
            false,
          ],
          [
            'GCP ZONE / ASN / EGRESS',
            `${zoneLoc}${stateTag} (${h.country || specGeo.country || '—'}) · ${h.asn || '—'} ${h.as_org || ''} · CF ${h.edge_colo || '—'}${h.egress_rtt_ms != null ? ` · ${h.egress_rtt_ms}ms / ${h.egress_mbps ?? '—'} Mbps` : ''}`,
            'globe',
            '',
            true,
          ],
          [
            'LAKE CACHE & CU RATE',
            `${cacheStr} · ${cuPerHr} CU/hr · ${samples.length} samples`,
            'bolt',
            'is-tpu',
            false,
          ],
        ];
        const frag = document.createDocumentFragment();
        for (const [k, v, ico, tone, showFlags] of specs) {
          const cell = document.createElement('div');
          cell.className = 'build-spec-cell';
          const ek = document.createElement('span');
          ek.className = 'sk';
          ek.append(createTelIcon(ico, `tel-ico-sm${tone ? ` ${tone}` : ''}`), document.createTextNode(k));
          const ev = document.createElement('span');
          ev.className = 'sv';
          if (showFlags) {
            const flags = createGeoFlagPair(h);
            if (flags) ev.appendChild(flags);
          }
          ev.appendChild(document.createTextNode(v));
          cell.append(ek, ev);
          frag.appendChild(cell);
        }
        const rawTargets = String(build.target || 'PhysProof')
          .split(/\s*\+\s*|\s+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const tgtCell = document.createElement('div');
        tgtCell.className = 'build-spec-cell is-wide';
        const tK = document.createElement('span');
        tK.className = 'sk';
        tK.append(
          createTelIcon('target', 'tel-ico-sm is-cpu'),
          document.createTextNode(`REQUESTED BUILD TARGETS (${rawTargets.length} lake build ${rawTargets.length === 1 ? 'goal' : 'goals'}) · HEAD ${headSha || '—'} · ${exitLbl}`)
        );
        const chips = document.createElement('div');
        chips.className = 'build-target-chips';
        for (const tg of rawTargets) {
          const ch = document.createElement('button');
          ch.type = 'button';
          ch.className = 'build-target-chip is-clickable';
          ch.append(createTelIcon('target', 'tel-ico-sm is-cpu'), document.createTextNode(tg));
          ch.title = `Requested root lake build target ${tg} — click to open in beautified Lean 4 Viewer`;
          ch.addEventListener('click', () => ctx.openLeanViewer?.(tg));
          chips.appendChild(ch);
        }
        const explain = document.createElement('div');
        explain.className = 'build-target-explain';
        explain.textContent = mods.length > rawTargets.length
          ? `Root goals passed to lake build — Lake resolves and compiles all ${fmtNum(mods.length)} transitive upstream Lean 4 dependency modules listed below (tagged ROOT vs DEP).`
          : 'Root goals passed to lake build — Lake automatically resolves and compiles every upstream Lean 4 module they depend on (listed in the table below).';
        tgtCell.append(tK, chips, explain);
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
    syncBuildFleetStack(build, fromHistorySelect);
    renderBuildAnalysisDeck(build, fromHistorySelect);
  }

  function ensureTelCompilerTail() {
    if (recentMainTraceEvents.length > 0) return;
    const now = Date.now();
    if (telTailFetching || now - telTailFetchedAt < 15000) return;
    telTailFetching = true;
    fetch('/?log=live&room=main&limit=16')
      .then((r) => (r.ok ? r.json() : null))
      .then((doc) => {
        telTailFetchedAt = Date.now();
        const evs = Array.isArray(doc?.events) ? doc.events : [];
        if (evs.length) {
          telTailEvents = evs;
          if (currentRenderedBuild && ctx.getCurrentMode() === 'telemetry') {
            lastBuildAnalysisRenderSig = '';
            renderBuildAnalysisDeck(currentRenderedBuild, false);
          }
        }
      })
      .catch(() => {})
      .finally(() => { telTailFetching = false; });
  }

  function hydrateStackedRunSnapshot(runId) {
    if (!runId || buildSnapshotsByRunId.has(runId) || bgBuildFetching.has(runId)) return;
    bgBuildFetching.add(runId);
    fetch(`/?log=builds&room=main&run_id=${encodeURIComponent(runId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((doc) => {
        const snap = doc?.build || doc?.latest;
        if (!snap?.run_id) return;
        const curLatest = ctx.getLatestBuild();
        if ((!Array.isArray(snap.recent_runs) || !snap.recent_runs.length) && Array.isArray(curLatest?.recent_runs)) {
          snap.recent_runs = curLatest.recent_runs;
        }
        if (!snap.total_runs && curLatest?.total_runs) snap.total_runs = curLatest.total_runs;
        putBuildSnapshot(snap.run_id, snap);
        if (ctx.getCurrentMode() === 'telemetry' && (currentRenderedBuild || curLatest)) {
          lastBuildStackRenderSig = '';
          syncBuildFleetStack(currentRenderedBuild || curLatest, true);
        }
      })
      .catch(() => {})
      .finally(() => bgBuildFetching.delete(runId));
  }

  function resolveStackPlan(build) {
    const runs = Array.isArray(build?.recent_runs) && build.recent_runs.length ? build.recent_runs : build ? [build] : [];
    const liveRuns = runs
      .filter((r) => effectiveRunStatus(r) === 'running')
      .sort((a, b) => (a.started_at || 0) - (b.started_at || 0) || a.run_id.localeCompare(b.run_id));
    const autoStack = liveRuns.length >= 2 || pinnedStackRunIds.size > 0;
    const isOpen = userStackPref === null ? autoStack : userStackPref;

    const picked = [];
    const seen = new Set();
    const pushRun = (r) => {
      if (!r?.run_id || seen.has(r.run_id)) return;
      seen.add(r.run_id);
      picked.push(r);
    };
    for (const r of liveRuns.slice(0, 4)) pushRun(r);
    for (const pid of pinnedStackRunIds) {
      const hit = runs.find((r) => r.run_id === pid);
      if (hit) pushRun(hit);
    }
    if (picked.length < 3) {
      for (const r of runs) {
        if (picked.length >= 3) break;
        pushRun(r);
      }
    }
    return { runs, liveRuns, isOpen, picked: picked.slice(0, 4) };
  }

  function syncBuildFleetStack(build, force = false) {
    if (!buildCompareGridEl || !build) return;
    const plan = resolveStackPlan(build);
    if (buildCompareBtn) {
      buildCompareBtn.setAttribute('aria-pressed', plan.isOpen ? 'true' : 'false');
      buildCompareBtn.classList.toggle('active', plan.isOpen);
      if (plan.liveRuns.length >= 2) {
        buildCompareBtn.textContent = plan.isOpen ? `STACKING ${plan.liveRuns.length} LIVE` : `STACK ${plan.liveRuns.length} LIVE`;
      } else {
        buildCompareBtn.textContent = plan.isOpen ? `STACKED (${plan.picked.length})` : `STACK RUNS (${Math.min(3, plan.runs.length)})`;
      }
    }
    buildCompareGridEl.hidden = !plan.isOpen;
    if (!plan.isOpen) {
      lastBuildStackRenderSig = '';
      return;
    }

    const curId = selectedBuildRunId || build.run_id;
    const sig = `${curId}|${plan.picked.map((r) => {
      const c = buildSnapshotsByRunId.get(r.run_id);
      return `${r.run_id}:${effectiveRunStatus(r)}:${c?.samples?.length ?? r.sample_count ?? 0}:${c?.modules?.length ?? r.module_count ?? 0}`;
    }).join(',')}`;
    if (!force && sig === lastBuildStackRenderSig) return;
    lastBuildStackRenderSig = sig;

    const headerTitleStr = plan.liveRuns.length >= 2
      ? `STACKED ACTIVE COMPUTE MACHINES (${plan.liveRuns.length} LIVE STREAMING IN PARALLEL)`
      : `STACKED COMPUTE MACHINES (${plan.picked.length} FULL-WIDTH RIGS · AUTO-STACKS ALL LIVE MACHINES)`;

    const mkMiniSpark = (label, valCls) => {
      const box = document.createElement('div');
      box.className = 'bsc-spark-box';
      const sh = document.createElement('div');
      sh.className = 'bsc-spark-hdr';
      const k = document.createElement('span');
      k.textContent = label;
      const v = document.createElement('span');
      v.className = valCls;
      sh.append(k, v);
      const cv = document.createElement('canvas');
      cv.className = 'bsc-canvas';
      cv.width = 320;
      cv.height = 36;
      const ax = document.createElement('div');
      ax.className = 'rig-spark-axis';
      box.append(sh, cv, ax);
      return { box, valEl: v, cv, ax };
    };

    const createStackedCardRefs = (runId) => {
      const card = document.createElement('article');
      card.className = 'build-stack-card';
      card.dataset.runId = runId;

      const top = document.createElement('div');
      top.className = 'bsc-top';
      const leftGrp = document.createElement('div');
      leftGrp.className = 'bsc-left';
      const dot = document.createElement('span');
      dot.className = 'dot';
      const idStrong = document.createElement('strong');
      idStrong.className = 'bsc-id';
      idStrong.textContent = runId;
      const stBadge = document.createElement('span');
      stBadge.className = 'badge';
      const machPill = document.createElement('span');
      machPill.className = 'bib-pill';
      const specTxt = document.createElement('span');
      specTxt.className = 'bsc-specs';
      const geoSpan = document.createElement('span');
      geoSpan.className = 'bsc-geo';
      leftGrp.append(dot, idStrong, stBadge, machPill, specTxt, geoSpan);

      const rightGrp = document.createElement('div');
      rightGrp.className = 'bsc-right';
      const diagPill = document.createElement('span');
      diagPill.className = 'pill';
      const metaEl = document.createElement('span');
      metaEl.className = 'bsc-meta';
      const focusBtn = document.createElement('button');
      focusBtn.type = 'button';
      focusBtn.className = 'btn btn-xs';
      focusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectBuildRun(runId);
      });
      rightGrp.append(diagPill, metaEl, focusBtn);
      top.append(leftGrp, rightGrp);
      card.appendChild(top);

      const sparksRow = document.createElement('div');
      sparksRow.className = 'bsc-sparks';
      const spCpu = mkMiniSpark('CPU % & CORES', 'c-live');
      const spRam = mkMiniSpark('MEMORY', 'c-pure');
      const spIo = mkMiniSpark('DISK + NET IO', 'c-sorry');
      sparksRow.append(spCpu.box, spRam.box, spIo.box);
      card.appendChild(sparksRow);

      const foot = document.createElement('div');
      foot.className = 'bsc-foot';
      const tgtWrap = document.createElement('span');
      tgtWrap.className = 'bsc-targets';
      const diagTxt = document.createElement('span');
      diagTxt.className = 'bsc-diag-txt';
      foot.append(tgtWrap, diagTxt);
      card.appendChild(foot);

      card.addEventListener('click', () => selectBuildRun(runId));
      return {
        runId,
        card,
        dot,
        stBadge,
        machPill,
        machKey: '',
        specTxt,
        geoSpan,
        geoKey: '',
        diagPill,
        metaEl,
        focusBtn,
        spCpu,
        spRam,
        spIo,
        tgtWrap,
        tgtKey: '',
        diagTxt,
      };
    };

    const updateStackedCardDom = (refs, r) => {
      const cached = buildSnapshotsByRunId.get(r.run_id) || (r.run_id === build.run_id ? build : null);
      if (!cached?.samples) hydrateStackedRunSnapshot(r.run_id);

      const st = effectiveRunStatus(r);
      const isLive = st === 'running';
      const isSelected = r.run_id === curId;
      const mergedSnap = cached || { ...r, host: r, samples: [], modules: [] };
      const mergedHost = cached?.host ? { ...r, ...cached.host } : r;
      const mach = classifyMachineSpec(mergedHost);
      const diag = analyzeComputeBuild(mergedSnap);

      refs.card.className = `build-stack-card${isSelected ? ' is-selected' : ''}${isLive ? ' is-live' : ''}`;
      refs.dot.className = isLive ? 'dot streaming' : 'dot';
      refs.stBadge.className = isLive ? 'badge badge-live' : st === 'failed' ? 'badge c-ax' : st === 'stalled' ? 'badge c-sorry' : 'badge c-pure';
      refs.stBadge.textContent = st.toUpperCase();

      const machLabel = mergedHost.machine_type ? `${mach.shortKind} · ${mergedHost.machine_type}` : `${mach.shortKind} · ${shortColabHw(mergedHost)}`;
      const nextMachKey = `${mach.tone}|${mach.icon}|${machLabel}`;
      if (refs.machKey !== nextMachKey) {
        refs.machKey = nextMachKey;
        refs.machPill.className = `bib-pill ${mach.tone}`;
        refs.machPill.replaceChildren(
          createTelIcon(mach.icon, `tel-ico-sm ${mach.tone}`),
          document.createTextNode(machLabel)
        );
      }

      const cpuShort = shortRigCpuModel(mergedHost.cpu_model);
      const specStr = [
        cpuShort ? `${cpuShort} (${mergedHost.cpu_cores || 8}c)` : (mergedHost.cpu_cores ? `${mergedHost.cpu_cores}c` : ''),
        mergedHost.ram_total_gb ? `${Math.round(Number(mergedHost.ram_total_gb))}G RAM` : '',
        mergedHost.disk_free_gb != null && mergedHost.disk_total_gb ? `${Math.round(mergedHost.disk_free_gb)}/${Math.round(mergedHost.disk_total_gb)}G disk` : '',
      ].filter(Boolean).join(' · ');
      refs.specTxt.textContent = specStr;
      refs.specTxt.hidden = !specStr;
      refs.specTxt.title = specStr;

      const geoLabel = mergedHost.gcp_region || mergedHost.gcp_zone || shortColabGeo(mergedHost) || 'Colab';
      const nextGeoKey = `${mergedHost.country || ''}|${mergedHost.gcp_zone || ''}|${mergedHost.gcp_region || ''}|${mergedHost.edge_colo || ''}|${geoLabel}`;
      if (refs.geoKey !== nextGeoKey) {
        refs.geoKey = nextGeoKey;
        const fl = createGeoFlagPair(mergedHost);
        refs.geoSpan.replaceChildren(...(fl ? [fl] : []), document.createTextNode(geoLabel));
      }

      refs.diagPill.className = `pill ${diag.diagnosis.tone}`;
      refs.diagPill.textContent = diag.diagnosis.label;
      refs.diagPill.title = diag.diagnosis.detail;

      const elapStr = diag.elapsedS > 0 ? fmtDurationS(diag.elapsedS) : '—';
      const modCnt = cached?.modules?.length ?? r.module_count ?? 0;
      refs.metaEl.textContent = diag.economics.cuPerHr === 0
        ? `${fmtNum(modCnt)} mods · ${elapStr} · LOCAL (0 CU)`
        : `${fmtNum(modCnt)} mods · ${elapStr} · ${diag.economics.estCu.toFixed(4)} CU ($${diag.economics.estUsd.toFixed(4)})`;

      refs.focusBtn.className = `btn btn-xs${isSelected ? ' active' : ''}`;
      refs.focusBtn.textContent = isSelected ? 'INSPECTING ✓' : 'INSPECT ▸';

      const smps = Array.isArray(cached?.samples) ? cached.samples : [];
      const lastS = smps.length ? smps[smps.length - 1] : null;
      const cpuValStr = lastS
        ? `now ${lastS.cpu_pct.toFixed(0)}% · avg ${diag.cpu.avg.toFixed(0)}% · ${diag.cpu.effCoresAvg.toFixed(1)}/${diag.cores}c`
        : r.last_cpu_pct != null
          ? `last ${Math.round(r.last_cpu_pct)}%`
          : 'hydrating samples…';
      const ramValStr = lastS
        ? `${lastS.ram_used_gb.toFixed(1)}/${diag.ram.cap.toFixed(0)} GB (peak ${diag.ram.peak.toFixed(1)}G)`
        : r.last_ram_used_gb != null
          ? `${Number(r.last_ram_used_gb).toFixed(1)}/${Math.round(mergedHost.ram_total_gb || 51)} GB`
          : 'hydrating…';
      const ioValStr = lastS
        ? `disk ${(lastS.disk_r_mbs + lastS.disk_w_mbs).toFixed(1)} · net ${(lastS.net_rx_mbs + lastS.net_tx_mbs).toFixed(1)} MB/s`
        : `${r.sample_count || 0} samples`;

      refs.spCpu.valEl.textContent = cpuValStr;
      refs.spCpu.valEl.title = cpuValStr;
      refs.spRam.valEl.textContent = ramValStr;
      refs.spRam.valEl.title = ramValStr;
      refs.spIo.valEl.textContent = ioValStr;
      refs.spIo.valEl.title = ioValStr;

      const tgts = String(r.target || 'PhysProof').split(/\s*\+\s*|\s+/).map((x) => x.trim()).filter(Boolean);
      const tgtText = `TARGETS: ${tgts.slice(0, 4).join(' + ')}${tgts.length > 4 ? ` (+${tgts.length - 4})` : ''}`;
      if (refs.tgtKey !== tgtText) {
        refs.tgtKey = tgtText;
        refs.tgtWrap.replaceChildren(createTelIcon('target', 'tel-ico-sm is-cpu'), document.createTextNode(tgtText));
        refs.tgtWrap.title = tgts.join(' + ');
      }
      refs.diagTxt.textContent = diag.diagnosis.detail;
      refs.diagTxt.title = diag.diagnosis.detail;

      // Populate time axes synchronously so .rig-spark-axis is never empty for a frame
      if (smps.length >= 2) {
        const axis = computeSparkTimeAxis(smps, r.started_at, r.finished_at || r.updated_at);
        renderSparkTimeAxis(refs.spCpu.ax, axis, isLive);
        renderSparkTimeAxis(refs.spRam.ax, axis, isLive);
        renderSparkTimeAxis(refs.spIo.ax, axis, isLive);
        return () => {
          const tsAll = smps.map((x) => Number(x.ts || 0));
          drawSparkline(refs.spCpu.cv, [{ vals: smps.map((x) => x.cpu_pct || 0), color: '#38bdf8' }], 100, isLive, { timestamps: tsAll, yTopLabel: '100%' });
          drawSparkline(refs.spRam.cv, [{ vals: smps.map((x) => x.ram_used_gb || 0), color: '#34d399' }], diag.ram.cap, isLive, { timestamps: tsAll, yTopLabel: `${Math.round(diag.ram.cap)}G` });
          drawSparkline(
            refs.spIo.cv,
            [
              { vals: smps.map((x) => (x.disk_r_mbs || 0) + (x.disk_w_mbs || 0)), color: '#fbbf24' },
              { vals: smps.map((x) => (x.net_rx_mbs || 0) + (x.net_tx_mbs || 0)), color: '#38bdf8' },
            ],
            0,
            isLive,
            { timestamps: tsAll, yTopLabel: `${Math.max(1, Math.ceil(Math.max(diag.disk.peakMbs, diag.net.peakMbs)))}M/s` }
          );
          return refs.spCpu.cv.clientWidth > 0;
        };
      }
      renderSparkTimeAxis(refs.spCpu.ax, null, isLive);
      renderSparkTimeAxis(refs.spRam.ax, null, isLive);
      renderSparkTimeAxis(refs.spIo.ax, null, isLive);
      return null;
    };

    const pickedKeysSig = plan.picked.map((r) => r.run_id).join(',');
    const canPatchInPlace = Boolean(
      stackedFleetState &&
      stackedFleetState.keysSig === pickedKeysSig &&
      buildCompareGridEl.childElementCount > 0 &&
      stackedFleetState.hdrTitleTxt?.isConnected
    );

    const drawTasks = [];
    if (canPatchInPlace) {
      if (stackedFleetState.hdrTitleTxt.nodeValue !== headerTitleStr) {
        stackedFleetState.hdrTitleTxt.nodeValue = headerTitleStr;
      }
      for (const r of plan.picked) {
        const refs = stackedFleetState.cards.get(r.run_id);
        if (!refs) continue;
        const drawFn = updateStackedCardDom(refs, r);
        if (drawFn) drawTasks.push(drawFn);
      }
    } else {
      const frag = document.createDocumentFragment();
      const hdr = document.createElement('div');
      hdr.className = 'bfs-hdr';
      const hLeft = document.createElement('span');
      hLeft.className = 'bfs-title';
      const hdrTitleTxt = document.createTextNode(headerTitleStr);
      hLeft.append(createTelIcon('split', 'tel-ico-sm is-cpu'), hdrTitleTxt);
      const hRight = document.createElement('span');
      hRight.className = 'bfs-sub';
      hRight.textContent = 'Click any machine to inspect its full Lean modules & deep diagnostics below';
      hdr.append(hLeft, hRight);
      frag.appendChild(hdr);

      const cards = new Map();
      for (const r of plan.picked) {
        const refs = createStackedCardRefs(r.run_id);
        const drawFn = updateStackedCardDom(refs, r);
        if (drawFn) drawTasks.push(drawFn);
        cards.set(r.run_id, refs);
        frag.appendChild(refs.card);
      }
      stackedFleetState = { keysSig: pickedKeysSig, hdrTitleTxt, cards };
      buildCompareGridEl.replaceChildren(frag);
    }

    if (drawTasks.length) {
      let needsLayoutRedraw = false;
      for (const fn of drawTasks) {
        if (!fn()) needsLayoutRedraw = true;
      }
      if (needsLayoutRedraw) {
        requestAnimationFrame(() => {
          for (const fn of drawTasks) fn();
        });
      }
    }
  }

  function makeSvgBar(segments, width = 100, height = 7) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'bad-bar-svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const bg = document.createElementNS(SVG_NS, 'rect');
    bg.setAttribute('x', '0');
    bg.setAttribute('y', '0');
    bg.setAttribute('width', String(width));
    bg.setAttribute('height', String(height));
    bg.setAttribute('rx', '1.5');
    bg.setAttribute('class', 'bad-bar-bg');
    svg.appendChild(bg);
    let x = 0;
    for (const seg of segments) {
      const w = Math.max(0, Math.min(width - x, (Number(seg.pct) || 0) * (width / 100)));
      if (w <= 0.2) continue;
      const r = document.createElementNS(SVG_NS, 'rect');
      r.setAttribute('x', x.toFixed(2));
      r.setAttribute('y', '0');
      r.setAttribute('width', w.toFixed(2));
      r.setAttribute('height', String(height));
      r.setAttribute('rx', x === 0 ? '1.5' : '0');
      r.setAttribute('class', seg.cls);
      svg.appendChild(r);
      x += w;
    }
    return svg;
  }

  function renderBuildAnalysisDeck(build, fromHistorySelect = false) {
    if (!buildAnalysisDeckEl || !build) return;
    ensureTelCompilerTail();

    const runs = Array.isArray(build.recent_runs) ? build.recent_runs : [];
    const totalAllTimeRuns = Math.max(runs.length, Number(build.total_runs) || 0);
    const tailSrc = recentMainTraceEvents.length ? recentMainTraceEvents : telTailEvents;
    const lastTailSeq = tailSrc.length ? (tailSrc[tailSrc.length - 1].seq || tailSrc.length) : 0;
    const sampleBucket = Math.floor((build.samples?.length || 0) / 6);
    const sig = `${build.run_id}|${effectiveRunStatus(build)}|${sampleBucket}|${build.modules?.length || 0}|${runs.length}|${totalAllTimeRuns}|${lastTailSeq}`;
    if (!fromHistorySelect && sig === lastBuildAnalysisRenderSig) return;
    lastBuildAnalysisRenderSig = sig;
    const prevFleetScrollTop = buildAnalysisDeckEl.querySelector?.('.bad-fleet-tbl-wrap')?.scrollTop || 0;

    const an = analyzeComputeBuild(build);
    const fleet = analyzeFleetRuns(runs, effectiveRunStatus);
    const frag = document.createDocumentFragment();

    // === TOP 2-COLUMN ANALYTICS ROW: Bottleneck Diagnostics + Module Pareto / Live Compiler Tail ===
    const topGrid = document.createElement('div');
    topGrid.className = 'bad-grid';

    // Panel 1: Bottleneck & Resource Percentile Diagnostics
    const pDiag = document.createElement('section');
    pDiag.className = 'bad-card';
    const dHdr = document.createElement('div');
    dHdr.className = 'bad-hdr';
    const dTitle = document.createElement('span');
    dTitle.className = 'bad-title';
    dTitle.append(createTelIcon('gauge', 'tel-ico-sm is-cpu'), document.createTextNode('LIVE BOTTLENECK & RESOURCE DIAGNOSTICS'));
    const dBadge = document.createElement('span');
    dBadge.className = `pill ${an.diagnosis.tone}`;
    dBadge.textContent = an.diagnosis.label;
    dHdr.append(dTitle, dBadge);

    const dDesc = document.createElement('p');
    dDesc.className = 'bad-desc';
    dDesc.textContent = an.diagnosis.detail;

    // Phase split SVG stacked bar
    const phBox = document.createElement('div');
    phBox.className = 'bad-phase-box';
    const phTop = document.createElement('div');
    phTop.className = 'bad-sub-hdr';
    phTop.textContent = 'EXECUTION PHASE SPLIT (500MS SAMPLE SIGNATURE)';
    const phSvg = makeSvgBar([
      { pct: an.phases.saturated, cls: 'bad-seg-sat' },
      { pct: an.phases.partial, cls: 'bad-seg-part' },
      { pct: an.phases.io, cls: 'bad-seg-io' },
      { pct: an.phases.idle, cls: 'bad-seg-idle' },
    ], 100, 8);
    const phLeg = document.createElement('div');
    phLeg.className = 'bad-phase-leg';
    for (const [cls, lbl, pct] of [
      ['is-sat', 'Parallel ≥70% CPU', an.phases.saturated],
      ['is-part', 'Partial/Serial 15–69%', an.phases.partial],
      ['is-io', 'Cache/IO Burst', an.phases.io],
      ['is-idle', 'Idle/Startup', an.phases.idle],
    ]) {
      const it = document.createElement('span');
      it.className = 'bad-leg-item';
      const sw = document.createElement('i');
      sw.className = `bad-sw ${cls}`;
      it.append(sw, document.createTextNode(`${lbl} ${pct}%`));
      phLeg.appendChild(it);
    }
    phBox.append(phTop, phSvg, phLeg);

    // Percentiles matrix (p50 / p90 / p99 / peak)
    const pTbl = document.createElement('table');
    pTbl.className = 'bad-ptbl';
    const pThead = document.createElement('thead');
    const pHr = document.createElement('tr');
    for (const hTxt of ['METRIC', 'P50', 'P90', 'P99', 'PEAK / NOTE']) {
      const th = document.createElement('th');
      th.textContent = hTxt;
      pHr.appendChild(th);
    }
    pThead.appendChild(pHr);
    const pTbody = document.createElement('tbody');
    const slopeStr = an.ram.slopeMbPerMin > 15
      ? `+${an.ram.slopeMbPerMin.toFixed(0)} MB/m`
      : an.ram.slopeMbPerMin < -15
        ? `${an.ram.slopeMbPerMin.toFixed(0)} MB/m`
        : 'stable';
    const pRows = [
      ['CPU %', `${an.cpu.p50.toFixed(0)}%`, `${an.cpu.p90.toFixed(0)}%`, `${an.cpu.p99.toFixed(0)}%`, `${an.cpu.peak.toFixed(0)}% (${an.cpu.effCoresAvg.toFixed(1)}/${an.cores}c avg)`],
      ['RAM GB', `${an.ram.p50.toFixed(2)}G`, `${an.ram.p90.toFixed(2)}G`, `${an.ram.p99.toFixed(2)}G`, `${an.ram.peak.toFixed(2)}G (${slopeStr})`],
      ['LOAD 1M', an.load.p50.toFixed(2), an.load.p90.toFixed(2), '—', `${an.load.peak.toFixed(2)} (${an.load.loadPerCorePeak.toFixed(2)}×/c)`],
      ['DISK MB/s', '—', `${an.disk.p90Mbs.toFixed(1)}`, '—', `${an.disk.peakMbs.toFixed(1)} (${an.disk.totalMb >= 1024 ? `${(an.disk.totalMb / 1024).toFixed(2)} GB` : `${an.disk.totalMb.toFixed(0)} MB`})`],
      ['NET MB/s', '—', `${an.net.p90Mbs.toFixed(1)}`, '—', `${an.net.peakMbs.toFixed(1)} (${an.net.totalMb.toFixed(1)} MB)`],
    ];
    for (const cols of pRows) {
      const tr = document.createElement('tr');
      for (let i = 0; i < cols.length; i++) {
        const td = document.createElement('td');
        td.textContent = cols[i];
        if (i > 0) td.className = 'num';
        tr.appendChild(td);
      }
      pTbody.appendChild(tr);
    }
    pTbl.append(pThead, pTbody);

    // Unit Economics & Tier Advisor
    const econ = document.createElement('div');
    econ.className = 'bad-econ';
    const econGrid = document.createElement('div');
    econGrid.className = 'bad-econ-row';
    const eItems = [
      ['YIELD', an.economics.modsPerMin > 0 ? `${an.economics.modsPerMin.toFixed(1)} mod/m (${Math.round(an.economics.modsPerHr)}/h)` : '—'],
      ['CPU WORK / MOD', an.economics.cpuSecPerMod > 0 ? `${an.economics.cpuSecPerMod.toFixed(1)} core-s` : '—'],
      ['COST / MOD', an.economics.centsPerMod > 0 ? `${an.economics.centsPerMod.toFixed(3)}¢ (${an.economics.cuPer100Mods.toFixed(3)} CU/100)` : '—'],
    ];
    for (const [k, v] of eItems) {
      const box = document.createElement('div');
      box.className = 'bad-econ-kv';
      const ek = document.createElement('span'); ek.className = 'k'; ek.textContent = k;
      const ev = document.createElement('span'); ev.className = 'v'; ev.textContent = v;
      box.append(ek, ev);
      econGrid.appendChild(box);
    }
    const adv = document.createElement('div');
    adv.className = 'bad-advice';
    adv.append(createTelIcon('shield', 'tel-ico-sm is-gpu'), document.createTextNode(an.economics.tierAdvice));
    econ.append(econGrid, adv);

    pDiag.append(dHdr, dDesc, phBox, pTbl, econ);

    // Panel 2: Slowest Compiled Modules Pareto + Namespace Share + Live Compiler Tail
    const pMod = document.createElement('section');
    pMod.className = 'bad-card';
    const mHdr = document.createElement('div');
    mHdr.className = 'bad-hdr';
    const mTitle = document.createElement('span');
    mTitle.className = 'bad-title';
    mTitle.append(createTelIcon('tree', 'tel-ico-sm is-gpu'), document.createTextNode('COMPILE COST PARETO & LIVE COMPILER ACTIVITY'));
    const mBadge = document.createElement('span');
    mBadge.className = 'pill pill-muted';
    mBadge.textContent = an.pareto.length ? `${an.pareto.length} hotspots · ${an.namespaces.length} namespaces` : 'live compiler tail';
    mHdr.append(mTitle, mBadge);
    pMod.appendChild(mHdr);

    if (an.pareto.length) {
      const parList = document.createElement('div');
      parList.className = 'bad-pareto-list';
      const maxMs = Math.max(1, an.pareto[0].wallMs);
      for (const item of an.pareto.slice(0, 6)) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'bad-pareto-row';
        row.title = `${item.module} — ${item.wallMs >= 1000 ? `${(item.wallMs / 1000).toFixed(2)}s` : `${Math.round(item.wallMs)}ms`} (${item.sharePct.toFixed(0)}% of run compile wall) — click to open Lean 4 Viewer`;
        row.addEventListener('click', () => ctx.openLeanViewer?.(item.module));

        const lbl = document.createElement('span');
        lbl.className = 'bad-par-lbl';
        lbl.textContent = item.shortName;
        if (item.isRoot) {
          const rt = document.createElement('span');
          rt.className = 'build-mod-role is-root';
          rt.textContent = 'ROOT';
          lbl.appendChild(rt);
        }
        const barWrap = document.createElement('span');
        barWrap.className = 'bad-par-bar';
        const pctOfMax = Math.max(4, (100 * item.wallMs) / maxMs);
        if (item.elabMs > 0 && item.kernelMs > 0) {
          const tot = item.elabMs + item.kernelMs;
          barWrap.appendChild(makeSvgBar([
            { pct: pctOfMax * (item.elabMs / tot), cls: 'bad-seg-sat' },
            { pct: pctOfMax * (item.kernelMs / tot), cls: 'bad-seg-ok' },
          ], 100, 6));
        } else {
          barWrap.appendChild(makeSvgBar([
            { pct: pctOfMax, cls: item.status === 'failed' ? 'bad-seg-fail' : 'bad-seg-sat' },
          ], 100, 6));
        }
        const val = document.createElement('span');
        val.className = 'bad-par-val';
        val.textContent = item.wallMs > 0
          ? `${item.wallMs >= 1000 ? `${(item.wallMs / 1000).toFixed(1)}s` : `${Math.round(item.wallMs)}ms`} · ${item.sharePct.toFixed(0)}%`
          : item.status.toUpperCase();
        row.append(lbl, barWrap, val);
        parList.appendChild(row);
      }
      pMod.appendChild(parList);

      if (an.namespaces.length) {
        const nsWrap = document.createElement('div');
        nsWrap.className = 'bad-ns-chips';
        for (const ns of an.namespaces) {
          const ch = document.createElement('span');
          ch.className = 'bad-ns-chip';
          ch.textContent = `${ns.ns} (${ns.count}m · ${ns.totalMs >= 1000 ? `${(ns.totalMs / 1000).toFixed(1)}s` : `${Math.round(ns.totalMs)}ms`} · ${Math.round(ns.sharePct)}%)`;
          nsWrap.appendChild(ch);
        }
        pMod.appendChild(nsWrap);
      }
    }

    // Live Compiler Stream Tail (shows what the rig is building / why a run failed!)
    const tailWrap = document.createElement('div');
    tailWrap.className = 'bad-tail';
    const tailHdr = document.createElement('div');
    tailHdr.className = 'bad-sub-hdr';
    tailHdr.textContent = 'LIVE LEAN 4 / LAKE COMPILER STREAM TAIL (MAIN ROOM)';
    tailWrap.appendChild(tailHdr);
    const leanEvs = tailSrc
      .filter((e) => e && (e.kind === 'lean' || e.kind === 'status' || e.kind === 'tool'))
      .slice(-6)
      .reverse();
    if (!leanEvs.length) {
      const empty = document.createElement('div');
      empty.className = 'bad-tail-empty';
      empty.textContent = 'No recent Lean compiler trace events loaded yet.';
      tailWrap.appendChild(empty);
    } else {
      for (const ev of leanEvs) {
        const line = document.createElement('div');
        line.className = 'bad-tail-row';
        const tsEl = document.createElement('span');
        tsEl.className = 'btr-ts';
        tsEl.textContent = ev.ts ? fmtLiveClockOnly(ev.ts) : '—';
        const tag = document.createElement('span');
        const txt = String(ev.text || '').replace(/\s+/g, ' ').trim();
        const isErr = /\berror\b|failed|timeout/i.test(txt);
        const isBuilt = /\bBuilt\b|✓|verified/i.test(txt);
        tag.className = isErr ? 'btr-tag c-ax' : isBuilt ? 'btr-tag c-pure' : 'btr-tag c-live';
        tag.textContent = isErr ? 'ERR' : isBuilt ? 'BUILT' : (ev.kind || 'LEAN').toUpperCase().slice(0, 5);
        const msg = document.createElement('span');
        msg.className = 'btr-msg';
        msg.textContent = txt.slice(0, 160);
        msg.title = txt;
        line.append(tsEl, tag, msg);
        tailWrap.appendChild(line);
      }
    }
    pMod.appendChild(tailWrap);

    topGrid.append(pDiag, pMod);
    frag.appendChild(topGrid);

    // === BOTTOM FULL-WIDTH FLEET HISTORY & 50-RUN OUTCOME LEDGER ===
    const pFleet = document.createElement('section');
    pFleet.className = 'bad-card bad-fleet-card';
    const fHdr = document.createElement('div');
    fHdr.className = 'bad-hdr';
    const fTitle = document.createElement('span');
    fTitle.className = 'bad-title';
    fTitle.append(
      createTelIcon('cloud', 'tel-ico-sm is-cpu'),
      document.createTextNode(`CLOUD COMPUTE FLEET LEDGER · LAST ${fleet.total} OF ${fmtNum(totalAllTimeRuns)} FOREVER RUNS`)
    );
    const fMeta = document.createElement('span');
    fMeta.className = 'bad-fleet-kpis';
    fMeta.textContent = `${fleet.ok} ok · ${fleet.fail} fail (${fleet.passRatePct.toFixed(0)}% pass) · ${fmtNum(fleet.totalMods)} mods · ${fmtDurationS(fleet.totalWallS)} compute · ${fleet.totalCu.toFixed(3)} CU ($${fleet.totalUsd.toFixed(3)})`;
    fHdr.append(fTitle, fMeta);
    pFleet.appendChild(fHdr);

    // Fleet Regions strip with State+Country SVG flags
    if (fleet.regions.length) {
      const regBar = document.createElement('div');
      regBar.className = 'bad-regions-bar';
      for (const rg of fleet.regions.slice(0, 6)) {
        const chip = document.createElement('span');
        chip.className = 'bad-region-chip';
        const fl = createGeoFlagPair(rg);
        if (fl) chip.appendChild(fl);
        chip.appendChild(document.createTextNode(`${rg.label}${rg.edge_colo ? ` · CF ${rg.edge_colo}` : ''} (${rg.count})`));
        regBar.appendChild(chip);
      }
      for (const [tierLbl, cnt] of fleet.tiers.slice(0, 4)) {
        const tc = document.createElement('span');
        tc.className = 'bad-region-chip is-tier';
        tc.append(createTelIcon('cpu', 'tel-ico-sm is-cpu'), document.createTextNode(`${tierLbl} (${cnt})`));
        regBar.appendChild(tc);
      }
      pFleet.appendChild(regBar);
    }

    // Interactive 50-run Outcome & Duration SVG Timeline Bar Chart
    if (fleet.timeline.length >= 2) {
      const chartWrap = document.createElement('div');
      chartWrap.className = 'bad-timeline-wrap';
      const W = 1000;
      const H = 48;
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'bad-timeline-svg');
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', `Outcome and duration timeline for last ${fleet.timeline.length} compute runs`);
      const maxDur = Math.max(10, ...fleet.timeline.map((x) => x.elapsedS));
      const slotW = W / fleet.timeline.length;
      const barW = Math.max(4, slotW - 3);
      const curId = selectedBuildRunId || build.run_id;
      for (let i = 0; i < fleet.timeline.length; i++) {
        const item = fleet.timeline[i];
        // Log-compressed height so 4s incremental runs and 30m cold builds are both clearly clickable
        const norm = Math.log1p(item.elapsedS) / Math.log1p(maxDur);
        const bh = Math.max(6, Math.round(norm * (H - 8)));
        const rect = document.createElementNS(SVG_NS, 'rect');
        rect.setAttribute('x', (i * slotW + 1.5).toFixed(1));
        rect.setAttribute('y', String(H - bh));
        rect.setAttribute('width', barW.toFixed(1));
        rect.setAttribute('height', String(bh));
        rect.setAttribute('rx', '1.5');
        const stCls = item.status === 'running'
          ? 'btl-live'
          : item.status === 'failed' || item.status === 'error'
            ? 'btl-fail'
            : item.status === 'stalled'
              ? 'btl-stalled'
              : 'btl-ok';
        rect.setAttribute('class', `btl-bar ${stCls}${item.run_id === curId ? ' is-cur' : ''}`);
        const tip = document.createElementNS(SVG_NS, 'title');
        tip.textContent = `${item.run_id} (${item.status.toUpperCase()}) · ${fmtDurationS(item.elapsedS)} · ${item.mods} mods · target: ${item.target || 'PhysProof'} — click to inspect`;
        rect.appendChild(tip);
        rect.addEventListener('click', () => selectBuildRun(item.run_id));
        svg.appendChild(rect);
      }
      const cap = document.createElement('div');
      cap.className = 'bad-timeline-cap';
      cap.textContent = `CHRONOLOGICAL RUN TIMELINE (OLDEST → NEWEST · LOG-SCALED DURATION · CLICK ANY BAR TO INSPECT)`;
      chartWrap.append(cap, svg);
      pFleet.appendChild(chartWrap);
    }

    // Clickable Recent Runs Ledger Table (top 12 runs)
    if (runs.length) {
      const tblWrap = document.createElement('div');
      tblWrap.className = 'tel-tbl-wrap bad-fleet-tbl-wrap';
      const tbl = document.createElement('table');
      tbl.className = 'tel-tbl';
      const thead = document.createElement('thead');
      const hr = document.createElement('tr');
      for (const col of ['RUN & STATUS', 'RIG & ZONE', 'REQUESTED TARGET(S)', 'MODS', 'WALL', 'CPU / RAM', 'CU', 'STACK']) {
        const th = document.createElement('th');
        th.textContent = col;
        if (col === 'MODS' || col === 'WALL' || col === 'CU') th.className = 'num';
        hr.appendChild(th);
      }
      thead.appendChild(hr);
      const tbody = document.createElement('tbody');
      const curId = selectedBuildRunId || build.run_id;
      for (const r of runs.slice(0, 14)) {
        const st = effectiveRunStatus(r);
        const tr = document.createElement('tr');
        if (r.run_id === curId) tr.className = 'selected';
        tr.addEventListener('click', () => selectBuildRun(r.run_id));

        const tdRun = document.createElement('td');
        const stSpan = document.createElement('span');
        stSpan.className = st === 'running' ? 'badge badge-live' : st === 'failed' ? 'badge c-ax' : st === 'stalled' ? 'badge c-sorry' : 'badge c-pure';
        stSpan.textContent = st.toUpperCase();
        const idTxt = document.createElement('span');
        idTxt.className = 'bfr-id';
        idTxt.textContent = ` ${shortRunId(r.run_id)}`;
        const ageTxt = document.createElement('span');
        ageTxt.className = 'bfr-age';
        ageTxt.textContent = r.updated_at ? ` · ${fmtDateClock(r.updated_at, false)}` : '';
        tdRun.append(stSpan, idTxt, ageTxt);

        const tdRig = document.createElement('td');
        const rigCell = document.createElement('span');
        rigCell.className = 'tel-cell-ico';
        const rmach = classifyMachineSpec(r);
        rigCell.appendChild(createTelIcon(rmach.icon, `tel-ico-sm ${rmach.tone}`));
        const rfl = createGeoFlagPair(r);
        if (rfl) rigCell.appendChild(rfl);
        rigCell.appendChild(document.createTextNode(`${shortColabHw(r)}${r.gcp_region ? ` · ${r.gcp_region}` : r.edge_colo ? ` · ${r.edge_colo}` : ''}`));
        tdRig.appendChild(rigCell);

        const tdTgt = document.createElement('td');
        const tgts = String(r.target || 'PhysProof').split(/\s*\+\s*|\s+/).filter(Boolean);
        tdTgt.textContent = tgts.map((t) => t.split('.').slice(-1)[0]).join(' + ');
        tdTgt.title = r.target || 'PhysProof';

        const tdMods = document.createElement('td');
        tdMods.className = 'num';
        tdMods.textContent = fmtNum(r.module_count || 0);

        const tdWall = document.createElement('td');
        tdWall.className = 'num';
        const elap = Number(r.elapsed_s) > 0
          ? Number(r.elapsed_s)
          : r.started_at && (r.finished_at || r.updated_at)
            ? Math.max(0, ((r.finished_at || r.updated_at) - r.started_at) / 1000)
            : 0;
        tdWall.textContent = elap > 0 ? fmtDurationS(elap) : '—';

        const tdRes = document.createElement('td');
        tdRes.textContent = `${r.last_cpu_pct != null ? `${Math.round(r.last_cpu_pct)}%` : '—'} · ${r.last_ram_used_gb != null ? `${Number(r.last_ram_used_gb).toFixed(1)}G` : '—'}`;

        const tdCu = document.createElement('td');
        tdCu.className = 'num';
        const cuRateR = resolveCuPerHr(r, r, 0.26);
        const cuVal = cuRateR === 0 ? 0 : Number(r.cu_consumed) > 0 ? Number(r.cu_consumed) : (elap / 3600) * cuRateR;
        tdCu.textContent = cuRateR === 0 ? 'LOCAL' : cuVal > 0 ? cuVal.toFixed(4) : '—';

        const tdPin = document.createElement('td');
        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        const isPinned = pinnedStackRunIds.has(r.run_id);
        pinBtn.className = `btn btn-xs${isPinned ? ' active' : ''}`;
        pinBtn.textContent = isPinned ? 'PINNED' : '+STACK';
        pinBtn.title = isPinned ? 'Unpin from stacked compute deck' : 'Pin this run into the stacked compute deck';
        pinBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (pinnedStackRunIds.has(r.run_id)) pinnedStackRunIds.delete(r.run_id);
          else {
            pinnedStackRunIds.add(r.run_id);
            userStackPref = true;
          }
          lastBuildStackRenderSig = '';
          lastBuildAnalysisRenderSig = '';
          syncBuildFleetStack(currentRenderedBuild || build, true);
          renderBuildAnalysisDeck(currentRenderedBuild || build, true);
        });
        tdPin.appendChild(pinBtn);

        tr.append(tdRun, tdRig, tdTgt, tdMods, tdWall, tdRes, tdCu, tdPin);
        tbody.appendChild(tr);
      }
      tbl.append(thead, tbody);
      tblWrap.appendChild(tbl);
      pFleet.appendChild(tblWrap);
    }

    frag.appendChild(pFleet);
    buildAnalysisDeckEl.replaceChildren(frag);
    if (prevFleetScrollTop > 0) {
      const nextWrap = buildAnalysisDeckEl.querySelector?.('.bad-fleet-tbl-wrap');
      if (nextWrap) nextWrap.scrollTop = prevFleetScrollTop;
    }
  }

  function ensureTelemetryBuildLoaded() {
    const latestBuild = ctx.getLatestBuild();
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
  }

  function refreshAllRooms() {
    const latestBuild = ctx.getLatestBuild();
    const latestLeanOsBuild = ctx.getLatestLeanOsBuild();
    if (latestBuild) renderBuildTelemetry(latestBuild, false);
    if (latestLeanOsBuild) renderCompactRigStrip(latestLeanOsBuild, leanOsRigEls, 'OS');
    mainLiveRoom.refreshView();
    leanOsLiveRoom.refreshView();
    socLiveRoom.refreshView();
    labLiveRoom.refreshView();
    telemetryLiveRoom.refreshView();
  }

  // Wire #live and Colab build selector listeners ONCE upon lazy module creation
  if (liveTzPillEl) {
    const tz = getLocalTzShort();
    liveTzPillEl.textContent = tz;
    liveTzPillEl.title = `All timestamps synced to your local timezone (${tz}); exact UTC ISO shown on hover`;
  }
  const refilterAllLiveRooms = () => {
    mainLiveRoom.refilter();
    leanOsLiveRoom.refilter();
    socLiveRoom.refilter();
    labLiveRoom.refilter();
    telemetryLiveRoom.refilter();
  };
  if (liveViewModeEl) {
    liveViewModeEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.fbtn');
      if (!btn?.dataset.lfMode) return;
      liveViewMode = btn.dataset.lfMode;
      for (const b of liveViewModeEl.querySelectorAll('.fbtn')) {
        const on = b.dataset.lfMode === liveViewMode;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      refilterAllLiveRooms();
    });
  }
  if (liveCatChipsEl) {
    const catGlyphs = { think: 'think', tool: 'tool', lean: 'lean', built: 'built', status: 'status', warn: 'warn', err: 'fail' };
    for (const btn of liveCatChipsEl.querySelectorAll('.lf-chip')) {
      const iconName = catGlyphs[btn.dataset.lfCat];
      if (iconName && !btn.querySelector('.lf-chip-ico')) {
        btn.prepend(createToolGlyphSvg(iconName, 'lf-chip-ico'));
      }
    }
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
  if (liveModeGroupEl) {
    const paneGlyphs = { main: 'lean', 'lean-os': 'os', soc: 'chip', lab: 'lab', telemetry: 'wave' };
    for (const btn of liveModeGroupEl.querySelectorAll('.fbtn')) {
      const rm = btn.dataset.liveRoom || btn.dataset.liveMode;
      const iconName = paneGlyphs[rm];
      if (!btn.querySelector('.lpt-led')) {
        const led = document.createElement('span');
        led.className = 'lpt-led';
        led.setAttribute('aria-hidden', 'true');
        if (iconName) btn.prepend(led, createToolGlyphSvg(iconName, 'lpt-ico'));
        else btn.prepend(led);
      }
    }
    liveModeGroupEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.fbtn');
      const rm = btn?.dataset.liveRoom || btn?.dataset.liveMode;
      if (!rm) return;
      if (e.shiftKey) {
        activeRooms.clear();
        activeRooms.add(rm);
      } else if (activeRooms.has(rm)) {
        if (activeRooms.size > 1) activeRooms.delete(rm);
      } else {
        activeRooms.add(rm);
      }
      applyActiveRoomsUi();
    });
  }
  if (livePaneEl) {
    for (const a of livePaneEl.querySelectorAll('.live-ftr-ndjson')) {
      if (!a.querySelector('.live-ftr-ndjson-ico')) {
        a.prepend(createToolGlyphSvg('download', 'live-ftr-ndjson-ico'));
      }
    }
  }
  if (buildCompareBtn) {
    buildCompareBtn.addEventListener('click', () => {
      const refBuild = currentRenderedBuild || ctx.getLatestBuild();
      const curOpen = refBuild ? resolveStackPlan(refBuild).isOpen : Boolean(userStackPref);
      userStackPref = !curOpen;
      if (!userStackPref) pinnedStackRunIds.clear();
      lastBuildStackRenderSig = '';
      if (refBuild) {
        syncBuildFleetStack(refBuild, true);
        lastBuildAnalysisRenderSig = '';
        renderBuildAnalysisDeck(refBuild, true);
      }
    });
  }
  function setLiveSearchOpen(open, focusInput = false) {
    if (!liveSearchBarEl) return;
    liveSearchBarEl.hidden = !open;
    if (liveSearchToggleEl) {
      liveSearchToggleEl.setAttribute('aria-expanded', open ? 'true' : 'false');
      liveSearchToggleEl.classList.toggle('is-open', open);
    }
    if (open && focusInput && liveSearchEl) {
      liveSearchEl.focus();
      liveSearchEl.select();
    }
  }
  if (liveSearchToggleEl && liveSearchBarEl) {
    liveSearchToggleEl.addEventListener('click', () => {
      setLiveSearchOpen(liveSearchBarEl.hidden, true);
    });
  }
  if (livePaneEl && liveSearchBarEl) {
    livePaneEl.addEventListener('keydown', (e) => {
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (e.target?.tagName || '').toLowerCase();
        if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
          e.preventDefault();
          setLiveSearchOpen(true, true);
        }
      }
    });
  }
  if (liveSearchEl) {
    liveSearchEl.addEventListener('input', () => {
      const q = liveSearchEl.value;
      if (liveSearchToggleEl) liveSearchToggleEl.classList.toggle('has-query', Boolean(q.trim()));
      mainLiveRoom.setSearchQuery(q);
      leanOsLiveRoom.setSearchQuery(q);
      socLiveRoom.setSearchQuery(q);
      labLiveRoom.setSearchQuery(q);
      telemetryLiveRoom.setSearchQuery(q);
    });
    liveSearchEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (liveSearchEl.value) {
          liveSearchEl.value = '';
          liveSearchEl.dispatchEvent(new Event('input'));
        } else {
          setLiveSearchOpen(false, false);
        }
        e.stopPropagation();
      }
    });
  }
  if (liveJumpStartBtn) {
    liveJumpStartBtn.addEventListener('click', () => {
      mainLiveRoom.jumpToStart();
      leanOsLiveRoom.jumpToStart();
      socLiveRoom.jumpToStart();
      labLiveRoom.jumpToStart();
      telemetryLiveRoom.jumpToStart();
    });
  }
  if (liveJumpEndBtn) {
    liveJumpEndBtn.addEventListener('click', () => {
      mainLiveRoom.jumpToEnd();
      leanOsLiveRoom.jumpToEnd();
      socLiveRoom.jumpToEnd();
      labLiveRoom.jumpToEnd();
      telemetryLiveRoom.jumpToEnd();
    });
  }
  if (buildRunSelectEl) {
    buildRunSelectEl.addEventListener('change', () => {
      if (buildRunSelectEl.value) selectBuildRun(buildRunSelectEl.value);
    });
  }
  let rigResizeRaf = 0;
  window.addEventListener('resize', () => {
    if (rigResizeRaf) return;
    rigResizeRaf = requestAnimationFrame(() => {
      rigResizeRaf = 0;
      const b = currentRenderedBuild || ctx.getLatestBuild?.();
      if (b && (!livePaneEl.hidden || ctx.getCurrentMode() === 'telemetry')) {
        lastBuildStackRenderSig = '';
        renderBuildTelemetry(b);
      }
      const lo = ctx.getLatestLeanOsBuild?.();
      if (lo && !livePaneEl.hidden) renderCompactRigStrip(lo, leanOsRigEls, 'OS');
      if (!livePaneEl.hidden) {
        mainLiveRoom.refreshView();
        leanOsLiveRoom.refreshView();
        socLiveRoom.refreshView();
        labLiveRoom.refreshView();
        telemetryLiveRoom.refreshView();
      }
    });
  });

  document.addEventListener('visibilitychange', () => {
    if (!isPageVisible()) return;
    mainLiveRoom.flushOnVisible();
    leanOsLiveRoom.flushOnVisible();
    socLiveRoom.flushOnVisible();
    labLiveRoom.flushOnVisible();
    telemetryLiveRoom.flushOnVisible();
    if (buildRenderDirty) requestAnimationFrame(flushBuildTelemetryRender);
    if (leanOsRigDirty) requestAnimationFrame(flushLeanOsRigRender);
  });

  // Seed initial headers from baked SSR payload if already received during cold boot
  const bakedSessions = ctx.getBakedLiveSessions?.();
  if (bakedSessions && (bakedSessions.main || bakedSessions.leanOs || bakedSessions.soc)) {
    updateLiveHeader(bakedSessions.main, bakedSessions.leanOs, bakedSessions.soc);
  }
  return {
    setLiveMode,
    syncLiveConnections,
    refreshAllRooms,
    refreshActiveProofs: () => {},
    updateLiveHeader,
    scheduleBuildTelemetryRender,
    renderBuildTelemetry,
    applyBuildDelta,
    selectBuildRun,
    ensureTelemetryBuildLoaded,
    getMainSession: () => mainLiveRoom.ch.session,
    getSocSession: () => socLiveRoom.ch.session,
    getLabSession: () => labLiveRoom.ch.session,
    onSparkWasmReady: () => {
      const b = currentRenderedBuild || ctx.getLatestBuild();
      if (b) renderBuildTelemetry(b, Boolean(selectedBuildRunId && b !== ctx.getLatestBuild()));
    },
  };
}
