// PhysProof Live: the journal (#journal). One dated log of /chronicle.json, the metrics of /history.json over time,
// the E x B matrix, the audit catches, open work, L6 -> L0 proof threads and areas. Loaded when first opened.
// Strict bare-metal OLED #000000 · Zero frameworks · Zero inline style= attributes (strict CSP).

const SVG_NS = 'http://www.w3.org/2000/svg';
const E_ROWS_TOP_DOWN = ['E3', 'E2', 'E1', 'E0'];
const E_IDX = { E0: 0, E1: 1, E2: 2, E3: 3 };
const B_COLS_LEFT_RIGHT = ['B0', 'B1', 'B2a', 'B2b', 'B3'];
const B_IDX = { B0: 0, B1: 1, B2a: 2, B2b: 3, B3: 4 };

const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);
const { MISSING, fig, fixed, percentOf, plain, sumOf, verdict } = await import(assetUrl('./figures.js'));

function ensureJournalCss() {
  if (typeof document === 'undefined' || document.getElementById('journal-css-link')) return;
  const link = document.createElement('link');
  link.id = 'journal-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/journal.css');
  document.head.appendChild(link);
}

let journalWasmPromise = null;
let cachedJournalWasm = null;

function decodeB64Bytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function getSyncJournalWasm(providedWasm = null) {
  const cand = providedWasm || cachedJournalWasm || globalThis.__pplWasm || null;
  if (cand && cand.exports && cand.memory) return cand;
  return null;
}

async function ensureJournalWasm(providedWasm = null) {
  const existing = getSyncJournalWasm(providedWasm);
  if (existing) {
    cachedJournalWasm = existing;
    return existing;
  }
  if (journalWasmPromise) return journalWasmPromise;
  if (typeof WebAssembly === 'undefined' || typeof fetch !== 'function') return null;

  journalWasmPromise = (async () => {
    try {
      let bytes = null;
      if (typeof document !== 'undefined') {
        const bootEl = document.getElementById('ppl-boot');
        if (bootEl && bootEl.textContent) {
          const baked = JSON.parse(bootEl.textContent);
          if (baked && typeof baked.wasmB64 === 'string' && baked.wasmB64.length > 0) {
            bytes = decodeB64Bytes(baked.wasmB64);
          }
        }
      }
      if (!bytes) {
        const resp = await fetch(assetUrl('/physproof.wasm'));
        if (!resp.ok) return null;
        bytes = new Uint8Array(await resp.arrayBuffer());
      }
      const memory = new WebAssembly.Memory({ initial: 32, maximum: 32 });
      const { instance } = await WebAssembly.instantiate(bytes, { env: { memory } });
      cachedJournalWasm = { exports: instance.exports, memory };
      return cachedJournalWasm;
    } catch {
      return null;
    }
  })();
  return journalWasmPromise;
}

const E_LABELS = {
  E3: 'E3 · KERNEL',
  E2: 'E2 · VAL LINK',
  E1: 'E1 · BENCH/SIM',
  E0: 'E0 · PURE MATH',
};

const B_LABELS = {
  B0: 'B0 · THEORY',
  B1: 'B1 · CAND',
  B2a: 'B2a · SKETCH',
  B2b: 'B2b · READY',
  B3: 'B3 · SILICON',
};

/** The metrics of a snapshot: key, column name, unit, and whether up (1) or down (-1) is better. */
const METRICS = [
  ['live_axioms', 'AXIOMS', 'axiom decls, project', -1],
  ['whole_headlines', 'WHOLE', 'headlines, scope = whole', 1],
  ['e3_modules', 'E3', 'modules', 1],
  ['e3_witnesses', 'E3 LINKS', 'theorem ↔ datum', 1],
  ['b3_edges', 'B3', 'modules', 1],
  ['dual_b3_e3', 'B3∧E3', 'modules', 1],
  ['wasm_proofs', 'WASM', 'nanoda_lib closures', 1],
  ['deep_dossiers', 'DOSSIERS', 'modules', 1],
  ['unused_physics_hyp', 'UNUSED HYP', 'linter hits, allow-listed', -1],
  ['native_decide', 'native_decide', 'uses', -1],
  ['vendored_axioms', 'VENDORED AX', 'axiom decls, vendored', -1],
  ['val_404_dois', '404 DOI', 'dead DOIs, Validation', -1],
];

const loadReceiptCardMod = () => import(assetUrl('./receipt_card.js'));

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  return node;
}

function domEl(tag, cls = '', text = null) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function shortMod(modPath) {
  const parts = String(modPath || '').split('.');
  return parts.length > 2 ? parts.slice(-2).join('.') : String(modPath || '');
}

function leafMod(modPath) {
  const parts = String(modPath || '').split('.');
  return parts[parts.length - 1] || String(modPath || '');
}

function fmtShortDate(iso) {
  const s = String(iso || '');
  return s.length >= 16 ? `${s.slice(0, 10)} ${s.slice(11, 16)}Z` : s;
}

function fmtNum(n) {
  if (n === null || n === undefined) return '—';
  return Number(n).toLocaleString('en-US');
}

/** Shade of a matrix cell: one step for each power of ten. */
const heatOf = (count) => (count > 0 ? Math.min(4, 1 + Math.floor(Math.log10(count))) : 0);

const GENERIC_MOD_DESC_RE = /^(?:Vendored\s+)?[A-Za-z0-9_ ()-]+\s+Lean 4 module\s+\(/;
const FLAG_PURE = 1;
const FLAG_TRANS_PURE = 16;
const FLAG_PERM_GAP = 1024;

export function computeFrontierTargets(rows = [], ebData = null) {
  const rowByPath = new Map();
  const sorryCands = [];
  const pureCands = [];
  for (let i = 0; i < (rows?.length || 0); i++) {
    const r = rows[i];
    if (!r?.path) continue;
    rowByPath.set(r.path, r);
    if (r.vendored) continue;
    const isPerm = (r.flags & FLAG_PERM_GAP) !== 0;
    if ((r.sorrys || 0) > 0 && !isPerm) {
      sorryCands.push(r);
    } else if ((r.flags & FLAG_TRANS_PURE) !== 0 && (r.sorrys || 0) === 0 && (r.axioms || 0) === 0) {
      pureCands.push(r);
    }
  }
  sorryCands.sort((a, b) => (b.blast || 0) - (a.blast || 0) || (a.sorrys || 0) - (b.sorrys || 0) || (b.theorems || 0) - (a.theorems || 0));
  pureCands.sort((a, b) => (b.depth || 0) - (a.depth || 0) || (b.theorems || 0) - (a.theorems || 0) || (b.loc || 0) - (a.loc || 0));

  const nearCrowns = [];
  const seenNear = new Set();
  const nearSpecs = [
    ['E3:B2b', 'E3 × B2b', 'Needs B3 RTL link'],
    ['E3:B2a', 'E3 × B2a', 'Needs B3 RTL link'],
    ['E3:B1', 'E3 × B1', 'Needs B3 RTL link'],
    ['E2:B3', 'E2 × B3', 'Needs E3 lab witness'],
    ['E1:B3', 'E1 × B3', 'Needs E3 lab witness'],
    ['E0:B3', 'E0 × B3', 'Needs E3 lab witness'],
  ];
  const cellMods = ebData?.cellMods || {};
  for (const [key, cellLbl, stepLbl] of nearSpecs) {
    for (const mod of cellMods[key] || []) {
      if (seenNear.has(mod)) continue;
      seenNear.add(mod);
      const r = rowByPath.get(mod);
      nearCrowns.push({
        path: mod,
        cell: cellLbl,
        nextStep: stepLbl,
        desc: r?.desc && !GENERIC_MOD_DESC_RE.test(r.desc) ? r.desc : `${cellLbl} verified bridge candidate`,
        theorems: r?.theorems || 0,
        depth: r?.depth || 0,
      });
      if (nearCrowns.length >= 6) break;
    }
    if (nearCrowns.length >= 6) break;
  }

  return {
    topSorrys: sorryCands.slice(0, 6),
    nearCrowns,
    deepPure: pureCands.slice(0, 6),
  };
}

const AUTO_DP_META = [
  ['dual_b3_e3', 'Dual B3+E3', true],
  ['b3_edges', 'B3 Edges', true],
  ['e3_modules', 'E3 Mods', true],
  ['wasm_proofs', 'Wasm Proofs', true],
  ['whole_headlines', 'WHOLE Headlines', true],
  ['deep_dossiers', 'Dossiers', true],
  ['live_axioms', 'Axioms', false],
  ['vendored_axioms', 'Vendored Ax', false],
  ['native_decide', 'native_decide', false],
  ['unused_physics_hyp', 'unusedPhysHyp', false],
  ['val_404_dois', 'Val 404 DOIs', false],
];

export function deriveAutoDispatches(chronicleDoc, historyDoc) {
  const bySha = new Map();
  const out = [];
  for (const d of chronicleDoc?.auto_dispatches || []) {
    if (!d?.id) continue;
    const k = String(d.physproof_sha || d.id).slice(0, 12);
    bySha.set(k, d);
    out.push(d);
  }
  const pts = Array.isArray(historyDoc?.points)
    ? [...historyDoc.points].sort((a, b) => String(a.date_utc || '').localeCompare(String(b.date_utc || '')))
    : [];
  let prevM = null;
  for (const pt of pts) {
    const m = pt?.metrics;
    if (pt?.source === 'sync-corpus' && prevM && m) {
      const k = String(pt.physproof_sha || pt.id).slice(0, 12);
      if (!bySha.has(k)) {
        const deltas = {};
        const bits = [];
        let compared = 0;
        let goodHit = false;
        for (const [mk, lbl, posGood] of AUTO_DP_META) {
          if (typeof m[mk] === 'number' && typeof prevM[mk] === 'number') {
            const diff = m[mk] - prevM[mk];
            compared++;
            if (diff !== 0) {
              deltas[mk] = diff;
              bits.push(`${diff > 0 ? '+' : ''}${diff} ${lbl} (${m[mk]})`);
              if (posGood ? diff > 0 : diff < 0) goodHit = true;
            }
          }
        }
        const sha7 = String(pt.physproof_sha || pt.label || '').slice(0, 7);
        const item = {
          id: `dispatch-${pt.id || sha7}`,
          date_utc: pt.date_utc || '',
          physproof_sha: pt.physproof_sha || '',
          system_sha: pt.system_sha || null,
          label: sha7,
          trigger: goodHit ? 'epistemic_threshold' : 'corpus_sync',
          severity: goodHit ? 'threshold_hit' : 'corpus_sync',
          title: goodHit ? `Threshold crossed at ${sha7}` : `Corpus sync ${sha7}`,
          summary: bits.length
            ? `PhysProof commit ${sha7}: ${bits.slice(0, 4).join(', ')}.`
            : `PhysProof commit ${sha7}: no change in ${compared} compared metrics.`,
          deltas,
          metrics: m,
        };
        bySha.set(k, item);
        out.push(item);
      }
    }
    if (m) prevM = m;
  }
  out.sort((a, b) => String(b.date_utc || '').localeCompare(String(a.date_utc || '')));
  return out;
}

function parseLiveDispatchLine(ev) {
  const raw = String(ev?.text || '').trim();
  const m = /^\[DISPATCH(?:\|([a-z0-9_-]+))?\]\s*(.+)$/is.exec(raw);
  if (!m) return null;
  const trigger = (m[1] || 'checkpoint').toLowerCase();
  const parts = m[2].trim().split(/\s*\|\s*/).filter(Boolean);
  let mod = ev?.module || '';
  let delta = '';
  let summary = '';
  let physics = '';
  const loose = [];
  for (let i = 0; i < parts.length; i++) {
    const kv = /^(delta|obstacle|breakthrough|summary|physics|mod|module)=(.+)$/i.exec(parts[i]);
    if (kv) {
      const k = kv[1].toLowerCase();
      const v = kv[2].trim();
      if (k === 'delta') delta = v;
      else if (k === 'summary') summary = v;
      else if (k === 'physics') physics = v;
      else if (k === 'mod' || k === 'module') mod = v;
      else if (k === 'breakthrough' && !summary) summary = v;
    } else if (i === 0 && /^(?:PhysProof|LeanOS)[A-Za-z0-9_.]*$/.test(parts[i])) {
      mod = parts[i];
    } else {
      loose.push(parts[i]);
    }
  }
  if (!summary && loose.length) summary = loose.join(' · ');
  return {
    id: `live-dp-${ev.seq || ev.ts || 0}`,
    isLive: true,
    date_utc: ev.ts ? new Date(ev.ts).toISOString() : '',
    module: mod,
    trigger,
    title: mod ? `${leafMod(mod)} · ${trigger.replace(/_/g, ' ').toUpperCase()}` : `Live Field Dispatch`,
    summary,
    delta,
    physics,
  };
}

/**
 * Compute live deterministic 4x5 (E0..E3) x (B0..B3) matrix coordinates across all corpus modules,
 * merging compiled chronicle.eb_matrix with live /soc.json B3 edges and loaded rows.
 * Offloads 4x5 matrix + row/col tally to bare-metal Rust `physproof.wasm::tally_eb_matrix` when available.
 */
export function computeLiveEbMatrix(chronicleDoc, socDoc, rows = [], wasmRef = null) {
  const baseEb = chronicleDoc?.eb_matrix || {};
  const b3SocSet = new Set();
  for (const edge of socDoc?.theorem_to_silicon_chain || []) {
    if (edge?.physproof_module) b3SocSet.add(String(edge.physproof_module));
  }

  // Start from non-origin cell assignments from compiled env-manifest + dossiers
  const modCoords = new Map();
  const baseCells = baseEb.cells || {};
  for (const [key, list] of Object.entries(baseCells)) {
    const [e, b] = key.split(':');
    if (!E_ROWS_TOP_DOWN.includes(e) || !B_COLS_LEFT_RIGHT.includes(b)) continue;
    for (const m of list || []) {
      modCoords.set(m, { e, b });
    }
  }
  // Live /soc.json B3 overlay ensures any newly synced Silicon edge reflects immediately
  for (const m of b3SocSet) {
    const prev = modCoords.get(m);
    modCoords.set(m, { e: prev ? prev.e : 'E0', b: 'B3' });
  }

  const allPaths = [];
  if (rows && typeof rows.length === 'number') {
    for (let i = 0; i < rows.length; i++) {
      const p = rows[i]?.path;
      if (p) allPaths.push(p);
    }
  }
  if (!baseEb.cells) {
    // Every module would land in E0 × B0, so nothing is counted.
    return { counts: {}, rowTotals: {}, colTotals: {}, cellMods: {}, totalModules: allPaths.length || baseEb.total_modules };
  }

  const counts = {};
  const cellMods = {};
  for (const e of E_ROWS_TOP_DOWN) {
    counts[e] = {};
    for (const b of B_COLS_LEFT_RIGHT) {
      counts[e][b] = 0;
      cellMods[`${e}:${b}`] = [];
    }
  }

  let e3Total = 0;
  let b3Total = 0;
  let rowTotals = { E0: 0, E1: 0, E2: 0, E3: 0 };
  let colTotals = { B0: 0, B1: 0, B2a: 0, B2b: 0, B3: 0 };
  const w = getSyncJournalWasm(wasmRef);

  if (allPaths.length > 0) {
    const useWasm = Boolean(
      w &&
      typeof w.exports.tally_eb_matrix === 'function' &&
      typeof w.exports.eb_counts_ptr === 'function' &&
      typeof w.exports.scratch_ptr === 'function' &&
      typeof w.exports.scratch_b_ptr === 'function' &&
      allPaths.length <= 16384
    );
    if (useWasm) {
      const empPtr = w.exports.scratch_ptr();
      const brPtr = w.exports.scratch_b_ptr();
      const empU8 = new Uint8Array(w.memory.buffer, empPtr, allPaths.length);
      const brU8 = new Uint8Array(w.memory.buffer, brPtr, allPaths.length);
      for (let i = 0; i < allPaths.length; i++) {
        const p = allPaths[i];
        const c = modCoords.get(p) || { e: 'E0', b: 'B0' };
        empU8[i] = E_IDX[c.e] ?? 0;
        brU8[i] = B_IDX[c.b] ?? 0;
        cellMods[`${c.e}:${c.b}`].push(p);
      }
      w.exports.tally_eb_matrix(empPtr, brPtr, allPaths.length);
      const out = new Uint32Array(w.memory.buffer, w.exports.eb_counts_ptr(), 32);
      const eAsc = ['E0', 'E1', 'E2', 'E3'];
      for (let ei = 0; ei < 4; ei++) {
        const e = eAsc[ei];
        rowTotals[e] = out[20 + ei];
        for (let bi = 0; bi < 5; bi++) {
          const b = B_COLS_LEFT_RIGHT[bi];
          counts[e][b] = out[ei * 5 + bi];
        }
      }
      for (let bi = 0; bi < 5; bi++) colTotals[B_COLS_LEFT_RIGHT[bi]] = out[24 + bi];
      e3Total = out[30];
      b3Total = out[31];
    } else {
      for (const p of allPaths) {
        const c = modCoords.get(p) || { e: 'E0', b: 'B0' };
        counts[c.e][c.b] += 1;
        cellMods[`${c.e}:${c.b}`].push(p);
      }
      for (const e of E_ROWS_TOP_DOWN) {
        rowTotals[e] = B_COLS_LEFT_RIGHT.reduce((acc, b) => acc + counts[e][b], 0);
      }
      for (const b of B_COLS_LEFT_RIGHT) {
        colTotals[b] = E_ROWS_TOP_DOWN.reduce((acc, e) => acc + counts[e][b], 0);
      }
      e3Total = rowTotals.E3;
      b3Total = colTotals.B3;
    }
  } else {
    // Fallback when rows have not yet hydrated (e.g. cold SSR / standalone Node test)
    const srcCounts = baseEb.counts || {};
    for (const e of E_ROWS_TOP_DOWN) {
      for (const b of B_COLS_LEFT_RIGHT) {
        counts[e][b] = srcCounts[e]?.[b];
        cellMods[`${e}:${b}`] = Array.isArray(baseCells[`${e}:${b}`]) ? baseCells[`${e}:${b}`].slice() : [];
      }
      rowTotals[e] = sumOf(B_COLS_LEFT_RIGHT, (b) => counts[e][b]);
    }
    for (const b of B_COLS_LEFT_RIGHT) {
      colTotals[b] = sumOf(E_ROWS_TOP_DOWN, (e) => counts[e][b]);
    }
    e3Total = rowTotals.E3;
    b3Total = colTotals.B3;
  }

  for (const k of Object.keys(cellMods)) cellMods[k].sort();
  const dualMods = cellMods['E3:B3'] || [];
  const totalModules = allPaths.length || baseEb.total_modules;

  return { counts, rowTotals, colTotals, cellMods, dualMods, totalModules, e3Total, b3Total };
}

const signed = (n) => `${n > 0 ? '+' : '−'}${fmtNum(Math.abs(n))}`;
const toneOf = (delta, better) => (!delta ? 'j-dim' : delta * better > 0 ? 'c-pure' : 'c-sorry');

/** One item for each metric that a snapshot changed. */
function deltaItems(deltas, metrics) {
  return METRICS.filter(([key]) => Number.isFinite(deltas?.[key]) && deltas[key] !== 0).map(([key, name, , better]) => {
    const item = domEl('span', `j-delta ${toneOf(deltas[key], better)}`, `${name} ${signed(deltas[key])}`);
    item.dataset.tipKey = `journal.m.${key}`;
    if (Number.isFinite(metrics?.[key])) item.dataset.tipLive = `${name} = ${fmtNum(metrics[key])}`;
    return item;
  });
}

const DAY = 864e5;
/** Round values from 0 up to the peak, with at most five steps. */
function valueTicks(peak) {
  const raw = Math.max(1, peak) / 5;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map((k) => k * unit).find((k) => k >= raw));
  return Array.from({ length: Math.floor(peak / step) + 1 }, (_, i) => i * step);
}

/**
 * One step chart for each metric of /history.json: value over UTC time, from zero, with the three largest steps marked.
 * All charts share one cursor.
 */
export function renderHistoryCurves(containerEl, historyDoc, { wasm = null, causeOf = null } = {}) {
  if (!containerEl) return;
  const points = Array.isArray(historyDoc?.points) ? historyDoc.points : [];
  if (!points.length) {
    const why = historyDoc ? 'No epistemic history snapshots published yet.' : 'Failed to load /history.json.';
    containerEl.replaceChildren(domEl('div', 'j-empty', why));
    return;
  }
  const n = points.length;
  const times = points.map((p) => Date.parse(p.date_utc));
  const [t0, t1] = [times[0], Math.max(times[n - 1], times[0] + DAY)];
  const w = getSyncJournalWasm(wasm);
  const inWasm = w && typeof w.exports.normalize_curve_points === 'function' && n <= 2048;

  const PAD = { l: 44, r: 10, t: 18, b: 20 };
  const H = 148;
  const plotH = H - PAD.t - PAD.b;
  const charts = [];

  /** Heights of a series in the plot; undefined where the snapshot has no value. */
  function heights(key, peak) {
    const values = points.map((p) => p.metrics?.[key]);
    if (!inWasm) return values.map((v) => (Number.isFinite(v) ? PAD.t + plotH * (1 - v / peak) : undefined));
    const src = w.exports.scratch_ptr();
    const dst = w.exports.scratch_out_ptr();
    new Float32Array(w.memory.buffer, src, n).set(values.map((v) => (Number.isFinite(v) ? v : -1)));
    w.exports.normalize_curve_points(src, n, 1, plotH, 0, PAD.t, dst);
    const out = new Float32Array(w.memory.buffer, dst, n * 2);
    return values.map((v, i) => (Number.isFinite(v) ? out[i * 2 + 1] : undefined));
  }

  function draw(chart, width) {
    const { key, better, svg } = chart;
    const plotW = width - PAD.l - PAD.r;
    const x = (t) => PAD.l + (plotW * (t - t0)) / (t1 - t0);
    const values = points.map((p) => p.metrics?.[key]);
    const peak = Math.max(1, ...values.filter(Number.isFinite));
    const ys = heights(key, peak);
    const base = PAD.t + plotH;
    svg.setAttribute('viewBox', `0 0 ${width} ${H}`);
    const nodes = [];
    const text = (attrs, value) => {
      const node = svgEl('text', { class: 'jh-lbl', ...attrs });
      node.textContent = value;
      nodes.push(node);
    };
    for (const v of valueTicks(peak)) {
      const y = PAD.t + plotH * (1 - v / peak);
      nodes.push(svgEl('line', { x1: PAD.l, x2: width - PAD.r, y1: y, y2: y, class: v ? 'jh-grid-l' : 'jh-axis' }));
      text({ x: PAD.l - 6, y: y + 4, 'text-anchor': 'end' }, fmtNum(v));
    }
    const days = Math.ceil((t1 - t0) / DAY);
    const every = Math.max(1, Math.ceil(days / Math.max(2, Math.floor(plotW / 62))));
    for (let t = Math.ceil(t0 / DAY) * DAY; t <= t1; t += every * DAY) {
      nodes.push(svgEl('line', { x1: x(t), x2: x(t), y1: base, y2: base + 4, class: 'jh-axis' }));
      text({ x: x(t), y: H - 4, 'text-anchor': x(t) > width - 30 ? 'end' : 'middle' }, new Date(t).toISOString().slice(5, 10));
    }
    let d = '';
    let known = -1;
    const steps = [];
    for (let i = 0; i < n; i++) {
      if (ys[i] === undefined) continue;
      const px = x(times[i]).toFixed(1);
      d += known < 0 ? `M${px},${ys[i].toFixed(1)}` : `H${px}V${ys[i].toFixed(1)}`;
      if (known >= 0 && values[i] !== values[known]) steps.push({ i, delta: values[i] - values[known] });
      known = i;
    }
    if (known >= 0) d += `H${x(t1).toFixed(1)}`;
    const marked = [];
    const causes = [];
    for (const step of steps.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))) {
      const px = x(times[step.i]);
      if (marked.length === 3) break;
      if (marked.some((m) => Math.abs(m - px) < 58)) continue;
      marked.push(px);
      causes.push(step);
      nodes.push(svgEl('line', { x1: px, x2: px, y1: PAD.t - 2, y2: base, class: 'jh-step-l' }));
      text({ x: px, y: 11, 'text-anchor': px > width - 34 ? 'end' : px < 60 ? 'start' : 'middle', class: `jh-lbl ${step.delta * better > 0 ? 'jh-good' : 'jh-bad'}` }, signed(step.delta));
    }
    nodes.push(svgEl('path', { d, class: 'jh-line' }));
    chart.cursor = svgEl('line', { y1: PAD.t, y2: base, class: 'jh-cursor' });
    chart.dot = svgEl('circle', { r: 3, class: 'jh-dot' });
    nodes.push(chart.cursor, chart.dot);
    svg.replaceChildren(...nodes);
    if (causeOf) {
      chart.causes.replaceChildren(...causes.sort((a, b) => b.i - a.i).map((step) => {
        const row = domEl('div', 'jh-cause');
        row.append(
          domEl('span', step.delta * better > 0 ? 'c-pure' : 'c-sorry', signed(step.delta)),
          domEl('span', 'j-dim', String(points[step.i].date_utc).slice(5, 10)),
          causeOf(points[step.i], key, step.delta)
        );
        row.addEventListener('pointerenter', () => select(step.i));
        return row;
      }));
    }
    Object.assign(chart, { x, ys, width });
    point(chart);
  }

  let active = n - 1;
  const bar = domEl('div', 'jh-bar');
  const range = domEl('input', 'jh-range');
  Object.assign(range, { type: 'range', min: '0', max: String(n - 1), value: String(active) });
  range.setAttribute('aria-label', 'Snapshot');
  range.dataset.tipKey = 'journal.curve_point';
  const readout = domEl('output', 'jh-readout');
  readout.dataset.tipKey = 'journal.curve_readout';
  bar.append(range, readout);

  function point(chart) {
    const now = points[active].metrics?.[chart.key];
    const before = points.slice(0, active).findLast((p) => Number.isFinite(p.metrics?.[chart.key]))?.metrics[chart.key];
    const delta = Number.isFinite(now) && Number.isFinite(before) ? now - before : 0;
    chart.value.textContent = fig(now);
    chart.change.textContent = delta ? signed(delta) : '';
    chart.change.className = toneOf(delta, chart.better);
    if (!chart.x) return;
    const px = chart.x(times[active]);
    chart.cursor.setAttribute('x1', px);
    chart.cursor.setAttribute('x2', px);
    chart.dot.setAttribute('cx', px);
    chart.dot.setAttribute('cy', chart.ys[active] ?? -9);
  }
  function select(index) {
    active = Math.max(0, Math.min(n - 1, index));
    const p = points[active];
    range.value = String(active);
    const sha = String(p.physproof_sha || MISSING).slice(0, 7);
    range.setAttribute('aria-valuetext', `${p.label}, ${fmtShortDate(p.date_utc)}`);
    readout.replaceChildren(
      domEl('span', 'j-hi', `${active + 1} / ${n}`),
      domEl('span', '', fmtShortDate(p.date_utc)),
      domEl('span', 'c-neon', sha),
      domEl('span', '', p.label)
    );
    charts.forEach(point);
  }
  range.addEventListener('input', () => select(Number(range.value)));

  const grid = domEl('div', 'jh-grid');
  const resize = typeof ResizeObserver === 'function'
    ? new ResizeObserver((entries) => {
      for (const { target, contentRect } of entries) {
        const chart = charts.find((c) => c.svg === target);
        const width = Math.round(contentRect.width);
        if (chart && width > 0 && width !== chart.width) draw(chart, width);
      }
    })
    : null;
  for (const [key, name, unit, better] of METRICS) {
    const known = points.map((p) => p.metrics?.[key]).filter(Number.isFinite);
    if (!known.length) continue;
    const figure = domEl('figure', 'pn jh-fig');
    figure.id = `jh-${key}`;
    const cap = domEl('figcaption', 'jh-cap');
    cap.dataset.tipKey = `journal.m.${key}`;
    const chart = { key, better, value: domEl('span', 'j-hi'), change: domEl('span') };
    cap.append(domEl('span', 'j-hi', name), domEl('span', 'lab-t', unit), domEl('span', 'jh-span', `${fmtNum(known[0])} → ${fmtNum(known.at(-1))}`), chart.value, chart.change);
    chart.svg = svgEl('svg', { class: 'jh-svg', role: 'img', 'aria-label': `${name}, ${unit}: ${known[0]} to ${known.at(-1)}` });
    chart.svg.addEventListener('pointermove', (ev) => {
      const at = ev.clientX - chart.svg.getBoundingClientRect().left;
      let best = 0;
      for (let i = 1; i < n; i++) if (Math.abs(chart.x(times[i]) - at) <= Math.abs(chart.x(times[best]) - at)) best = i;
      if (best !== active) select(best);
    });
    chart.causes = domEl('div', 'jh-causes');
    figure.append(cap, chart.svg, chart.causes);
    grid.append(figure);
    charts.push(chart);
    draw(chart, 460);
    resize?.observe(chart.svg);
  }
  select(n - 1);
  containerEl.replaceChildren(bar, grid);
}

/** An entry can also record something that had already reached main. */
const onMain = (c) => c.caught_before_merge === false;
const SEVERITIES = ['critical', 'high', 'medium', 'low'];
const SEV_TONE = { critical: 'c-ax', high: 'c-sorry', medium: 'j-hi', low: 'j-dim' };

/** What an entry is about, as the entry says itself. */
const classOf = (m) => m.class || MISSING;
const CLASS_TONE = { PROOF: 'c-pure', RTL: 'c-live', FIX: 'c-sorry', TOOL: 'c-pillar', CI: 'j-dim', LIVE: 'c-neon' };

const button = (cls, text, onClick, tipKey) => {
  const b = domEl('button', cls, text);
  b.type = 'button';
  if (tipKey) b.dataset.tipKey = tipKey;
  if (onClick) b.addEventListener('click', onClick);
  return b;
};

/** A table that opens a row in place: `cells` are the columns, `detail` builds the full-width row below. */
function openableRow({ id, cls = '', label, cells, detail, open = false }) {
  const row = domEl('tr', `j-row ${cls}`.trim());
  if (id) row.id = id;
  const toggle = button('j-open', null, null);
  toggle.append(domEl('span', 'j-hi', label));
  let more = null;
  const set = (on) => {
    toggle.setAttribute('aria-expanded', String(on));
    row.classList.toggle('is-open', on);
    if (on && !more) {
      more = domEl('tr', 'j-row-x');
      const td = domEl('td');
      td.colSpan = cells.length;
      td.append(detail());
      more.append(td);
    }
    if (on) row.after(more);
    else more?.remove();
  };
  for (const cell of cells) {
    const td = domEl('td', cell.cls || '');
    td.classList.toggle('j-nil', cell.nodes?.[0] === '·');
    if (cell.tip) td.dataset.tipKey = cell.tip;
    if (cell.main) td.append(toggle);
    td.append(...(cell.nodes || []));
    row.append(td);
  }
  row.addEventListener('click', (ev) => {
    if (ev.target?.closest?.('a, button:not(.j-open)') || String(globalThis.getSelection?.() || '')) return;
    set(!row.classList.contains('is-open'));
  });
  return { row, set, open };
}

function table(cls, columns, rows) {
  const t = domEl('table', `t-t ${cls}`);
  const tr = domEl('tr');
  for (const [name, colCls, tipKey] of columns) {
    const th = domEl('th', colCls, name);
    th.scope = 'col';
    if (tipKey) th.dataset.tipKey = tipKey;
    tr.append(th);
  }
  const head = domEl('thead');
  head.append(tr);
  const body = domEl('tbody');
  for (const r of rows) {
    body.append(r.row || r);
    if (r.open) r.set(true);
  }
  t.append(head, body);
  return t;
}

const facts = (pairs) => {
  const dl = domEl('dl', 'j-facts');
  for (const [name, value] of pairs) {
    if (!value || (Array.isArray(value) && !value.length)) continue;
    const dd = domEl('dd');
    dd.append(...(Array.isArray(value) ? value : [value]));
    dl.append(domEl('dt', '', name), dd);
  }
  return dl;
};

/** Two parts side by side where there is room. */
const columns = (...parts) => {
  const box = domEl('div', 'j-x-cols');
  box.append(...parts);
  return box;
};

/** Chips of which one is on. */
function picker(host, options, current, onPick) {
  host.replaceChildren(...options.map(([key, name, count, tipKey]) => {
    const b = button('btn', name, () => onPick(key), tipKey);
    b.dataset.ctrl = 'chip';
    b.setAttribute('aria-pressed', String(key === current));
    if (count !== null) b.append(domEl('span', 'j-count', count));
    return b;
  }));
}

const GITHUB = 'https://github.com/mischa-thisness/';
const link = (cls, text, href, tipKey) => {
  const a = domEl('a', cls, text);
  a.href = href;
  if (href.startsWith('http')) {
    a.target = '_blank';
    a.rel = 'noopener';
  }
  if (tipKey) a.dataset.tipKey = tipKey;
  return a;
};
const commit = (repo, sha) => link('j-prov-link', `${sha.slice(0, 7)}`, `${GITHUB}${repo}/commit/${sha}`);

/** The part of the view in which each section is shown. */
const PANE_OF = { 'journal-brief': 'journal-milestones', 'journal-dispatches': 'journal-milestones', 'journal-frontier': 'journal-expeditions' };

/** Mounts the journal into #journal-view. */
export async function mountJournalView(rootEl, opts = {}) {
  ensureJournalCss();
  const {
    rows = [],
    wasm = null,
    chroniclePromise = null,
    historyPromise = null,
    socDocPromise = null,
    onOpenModuleDossier = null,
    onOpenSource = null,
    onFilterIndexModules = null,
    onIsolateGraphModules = null,
    onViewDeltaInGraph = null,
    onOpenSiliconBlock = null,
    onOpenRiscv = null,
    onVerifyProof = null,
  } = opts;

  const $ = (id) => rootEl.querySelector(`#journal-${id}`);
  const statusEl = $('status');
  const shellEl = rootEl.querySelector('.j-shell');
  const logHostEl = $('milestones-host');
  if (statusEl) statusEl.textContent = 'LOADING CHRONICLE…';

  const fetchJson = (primary, fallback) =>
    fetch(primary)
      .then((r) => (r.ok ? r : fetch(fallback)))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

  const [chronicleDoc, firstHistory, firstSoc, firstMeta, journalWasm] = await Promise.all([
    chroniclePromise || fetchJson('/chronicle.json', '/data/chronicle.json'),
    historyPromise || fetchJson('/history.json', '/data/history.json'),
    socDocPromise || fetchJson('/soc.json', '/data/soc.json'),
    fetchJson('/meta.json', '/data/meta.json'),
    ensureJournalWasm(wasm),
  ]);
  let historyDoc = firstHistory;
  let socDoc = firstSoc;
  let metaDoc = firstMeta;

  // ── Parts ────────────────────────────────────────────────────────────────────────────────
  const anchorBar = $('anchors');
  function showPart(secId) {
    const pane = PANE_OF[secId] || secId;
    for (const sec of shellEl?.children || []) sec.classList.toggle('j-off', (PANE_OF[sec.id] || sec.id) !== pane);
    for (const b of anchorBar?.querySelectorAll('[data-j-jump]') || []) {
      const on = b.dataset.jJump === pane;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    const picks = $('window');
    if (picks) picks.hidden = pane !== 'journal-milestones';
  }
  function jumpToSection(secId) {
    showPart(secId);
    if (PANE_OF[secId]) rootEl.querySelector(`#${secId}`)?.scrollIntoView({ block: 'start' });
    else if (shellEl) shellEl.scrollTop = 0;
  }
  showPart('journal-milestones');
  anchorBar?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-j-jump]');
    if (btn) jumpToSection(btn.dataset.jJump);
  });

  if (!chronicleDoc || !Array.isArray(chronicleDoc.milestones)) {
    if (statusEl) statusEl.textContent = 'CHRONICLE UNAVAILABLE';
    logHostEl?.replaceChildren(domEl('div', 'j-empty', 'Failed to load /chronicle.json.'));
    return null;
  }

  const milestones = chronicleDoc.milestones;
  const openExpeditions = Array.isArray(chronicleDoc.open_expeditions) ? chronicleDoc.open_expeditions : null;
  const threads = Array.isArray(chronicleDoc.vertical_threads) ? chronicleDoc.vertical_threads : null;
  const catches = milestones.flatMap((m) => (m.adversarial_audit_catches || []).map((c) => ({ ...c, entry: m })));
  const headM = chronicleDoc.head?.metrics || milestones[0]?.metrics || {};
  let selectedCellKey = 'E3:B3';
  let ebData = computeLiveEbMatrix(chronicleDoc, socDoc, rows, journalWasm);
  let liveDispatches = null; // until the live log has been read
  let autoDispatches = deriveAutoDispatches(chronicleDoc, historyDoc);

  /** Escape hatches in both Lean repositories, as counted by the trust audit in /meta.json. */
  const escapeHatches = () => {
    const { physproof, system } = metaDoc?.trust_surface ?? {};
    return sumOf([physproof, system?.scanned ? system : undefined], (part) => part?.forbidden_total);
  };

  if (shellEl && !rootEl.querySelector('.j-top-fab')) {
    const topFab = button('j-top-fab', '↑ TOP', () => {
      const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      shellEl.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
    }, 'journal.top_fab');
    topFab.setAttribute('aria-label', 'Jump back to top of Journal');
    shellEl.addEventListener('scroll', () => topFab.classList.toggle('is-shown', shellEl.scrollTop > 600), { passive: true });
    rootEl.appendChild(topFab);
  }

  const openLean = (mod) => (onOpenSource ? onOpenSource(mod) : onOpenModuleDossier?.(mod));
  /** A module by its last name; `open` is what a click does. */
  function modLink(mod, open = openLean, text = leafMod(mod)) {
    const b = button('j-mod-chip', text, () => open?.(mod));
    b.dataset.leanMod = mod;
    return b;
  }
  /** The first modules of a list, and a button for the others. */
  function modList(mods, open, limit = 24) {
    const nodes = mods.slice(0, limit).map((mod) => modLink(mod, open));
    if (mods.length > limit) {
      nodes.push(button('j-more', `+${fmtNum(mods.length - limit)}`, (ev) => {
        ev.currentTarget.replaceWith(...mods.slice(limit).map((mod) => modLink(mod, open)));
      }, 'journal.more_chips'));
    }
    return nodes;
  }

  function makeLinkButton(lk) {
    const k = String(lk.kind);
    const btn = button('btn', `${k === 'article' ? '⊢' : k === 'verify' ? '✓' : '→'} ${lk.label}`, null, 'journal.ms_link');
    if (k === 'article' && lk.repo) {
      btn.dataset.docRepo = lk.repo;
      btn.dataset.docPath = lk.target;
    } else {
      btn.addEventListener('click', () => {
        if (k === 'verify') onVerifyProof?.(lk.target);
        else if (k === 'soc') onOpenSiliconBlock?.(lk.target === 'soc' ? null : lk.target);
        else if (k === 'os') onOpenRiscv?.();
        else if (k === 'engine') location.hash = !lk.target || lk.target === 'engine' ? '#engine' : `#engine/${lk.target}`;
        else if (k === 'lab') location.hash = `#lab/${lk.target}`;
      });
    }
    return btn;
  }
  const linkButtons = (links) => (links || []).filter((lk) => lk?.kind && lk?.target).map(makeLinkButton);

  // ── Head line ────────────────────────────────────────────────────────────────────────────
  let history = [];
  let moment = null; // the entry whose numbers the head shows, or null for now
  const WINDOWS = [['1', '24H', 1], ['7', '7D', 7], ['all', '', Infinity]];
  let deltaWindow = '7';

  /** What a metric is now, what it was when the chosen window began, and its largest step. */
  function track(key) {
    const at = moment ? Date.parse(moment.date_utc) : history.at(-1)?.t;
    const known = history.filter((p) => Number.isFinite(p.metrics?.[key]));
    const now = (moment?.metrics || headM)[key];
    if (!known.length || !Number.isFinite(now)) return { now, known };
    const from = at - WINDOWS.find(([id]) => id === deltaWindow)[2] * DAY;
    const base = known.findLast((p) => p.t <= from) || known[0];
    const past = known.filter((p) => p.t <= at);
    const steps = past.slice(1).map((p, i) => ({ p, by: p.metrics[key] - past[i].metrics[key] }));
    const top = steps.reduce((best, step) => (Math.abs(step.by) > Math.abs(best?.by || 0) ? step : best), null);
    return { now, known, from, at, top, delta: now - base.metrics[key], since: steps.findLast((step) => step.by)?.p.t };
  }

  /** The course of a metric from the first snapshot to the last, from zero, with the chosen window shaded. */
  function sparkline(key, name, { known, from, at: till, top }) {
    const [t0, t1] = [history[0].t, history.at(-1).t];
    const x = (t) => ((100 * (Math.max(t, t0) - t0)) / Math.max(1, t1 - t0)).toFixed(2);
    const peak = Math.max(1, ...known.map((p) => p.metrics[key]));
    const y = (p) => (27 - (25 * p.metrics[key]) / peak).toFixed(2);
    const path = known.map((p, i) => (i ? `H${x(p.t)}V${y(p)}` : `M${x(p.t)},${y(p)}`)).join('');
    const svg = svgEl('svg', { class: 'j-spark-svg', viewBox: '0 0 100 28', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    svg.append(
      svgEl('rect', { x: x(from), y: 0, width: x(till) - x(from), height: 28, class: 'j-spark-win' }),
      svgEl('path', { d: `${path}H100V27H${x(known[0].t)}Z`, class: 'j-spark-area' }),
      svgEl('path', { d: `${path}H100`, class: 'j-spark-line' })
    );
    if (moment) svg.append(svgEl('path', { d: `M${x(till)},0V28`, class: 'j-spark-at' }));
    const b = button('j-spark', null, () => {
      jumpToSection('journal-history');
      rootEl.querySelector(`#jh-${key}`)?.scrollIntoView({ block: 'center' });
    }, `journal.m.${key}`);
    const at = (p) => `${fmtNum(p.metrics[key])} on ${String(p.date_utc).slice(0, 10)}`;
    b.dataset.tipLive = `${at(known[0])} → ${at(known.at(-1))}${top ? ` · largest step ${signed(top.by)} on ${String(top.p.date_utc).slice(0, 10)}` : ''}`;
    b.setAttribute('aria-label', `${name} over time, open its chart`);
    b.append(svg);
    return b;
  }

  function renderBrief(activeRows = rows) {
    const newest = milestones[0] || {};
    if (statusEl) {
      statusEl.textContent = [
        `HEAD ${String(chronicleDoc.head?.physproof_sha || newest.commits?.physproof || MISSING).slice(0, 7)}`,
        String(newest.toolchain || '').replace('leanprover/lean4:', 'Lean '),
        `rev ${newest.worker_rev || MISSING}`,
      ].join(' · ');
      if (moment) statusEl.textContent = `AT ${fmtShortDate(moment.date_utc)} · ${String(moment.commits?.physproof || MISSING).slice(0, 7)} · rev ${moment.worker_rev || MISSING}`;
      statusEl.classList.toggle('c-sorry', Boolean(moment));
    }
    const host = $('brief-host');
    if (!host) return;
    history = (historyDoc?.points || []).map((p) => ({ ...p, t: Date.parse(p.date_utc) }));
    const project = { modules: 0, pure: 0, closed: 0, theorems: 0, sorrys: 0 };
    for (let i = 0; i < (activeRows?.length || 0); i++) {
      const r = activeRows[i];
      if (!r?.path || r.vendored) continue;
      project.modules++;
      if (r.flags & FLAG_PURE) project.pure++;
      if (r.flags & FLAG_TRANS_PURE) project.closed++;
      project.theorems += r.theorems || 0;
      project.sorrys += r.sorrys || 0;
    }

    const figures = moment?.metrics || headM;
    const names = new Map(METRICS.map(([key, name, , better]) => [key, { name, better }]));
    const counted = (n) => (project.modules && !moment ? fmtNum(n) : MISSING);
    const share = (n) => fig(project.modules && !moment ? percentOf(n, project.modules) : undefined, fixed(1, '%'));
    const change = (key) => {
      const { delta } = track(key);
      return delta ? [domEl('span', `j-kpi-d ${toneOf(delta, names.get(key).better)}`, signed(delta))] : [];
    };
    const kv = (name, value, tipKey, more = [], cls = 'j-kpi-v') => {
      const item = domEl('span', 'j-kpi');
      item.dataset.tipKey = tipKey;
      item.append(domEl('span', 'lab-t', name), domEl('span', cls, value), ...more);
      return item;
    };
    const metric = (key) => kv(names.get(key).name, fig(figures[key]), `journal.m.${key}`, change(key));
    /** A cell: one figure with its picture, and two lines of figures that belong to it. */
    const cell = (tone, name, value, tipKey, { cls = 'j-kpi-v', unit = '', more = [], picture = null, lines = [] }) => {
      const box = domEl('div', 'j-cell');
      const top = domEl('div', 'j-cell-top');
      top.dataset.tipKey = tipKey;
      top.append(domEl('span', 'lab-t', name), ...more);
      const main = domEl('div', 'j-cell-main');
      const figure = domEl('span', `${cls} j-cell-v ${tone}`, value);
      if (unit) figure.append(domEl('span', 'j-cell-u', unit));
      main.append(figure);
      if (picture) main.append(picture);
      box.append(top, main, ...lines.map((items) => {
        const line = domEl('div', 'j-cell-line');
        line.append(...items);
        return line;
      }));
      return box;
    };
    const metricCell = (tone, key, lines) => {
      const course = track(key);
      const { name } = names.get(key);
      return cell(tone, name, fig(figures[key]), `journal.m.${key}`, { more: change(key), picture: course.from === undefined ? null : sparkline(key, name, course), lines });
    };
    /** Parts of a whole as one bar. */
    const bar = (parts) => {
      const svg = svgEl('svg', { class: 'j-spark-svg', viewBox: '0 0 100 28', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
      const all = sumOf(parts, ([, n]) => n);
      let x = 0;
      for (const [cls, n] of parts) {
        const w = (100 * n) / all;
        svg.append(svgEl('rect', { x: x.toFixed(2), y: 6, width: w.toFixed(2), height: 16, class: `j-bar ${cls}` }));
        x += w;
      }
      return svg;
    };

    const scope = Object.entries(metaDoc?.scope_counts || {}).filter(([, count]) => count > 0);
    const grades = scope.filter(([name]) => name !== 'whole').map(([name, count]) => {
      const item = kv(name, moment ? MISSING : fmtNum(count), 'journal.k.scope');
      item.prepend(domEl('i', `j-key is-${name}`));
      return item;
    });
    const half = Math.ceil(grades.length / 2);

    const zero = domEl('div', 'j-cell j-zero');
    zero.append(domEl('span', 'lab-t', 'HELD AT 0'));
    const hatches = moment ? moment.audit_verdict?.escape_hatches : escapeHatches();
    const lock = (name, value, tipKey, since) => {
      const row = kv(name, fig(value), tipKey, [], `j-kpi-v ${value === 0 ? 'c-pure' : 'c-ax'}`);
      if (value === 0 && since) row.append(domEl('span', 'j-dim', `since ${new Date(since).toISOString().slice(5, 10)}`));
      return row;
    };
    zero.append(
      lock('ESCAPE HATCHES', hatches, 'journal.k.hatches'),
      ...['native_decide', 'vendored_axioms', 'val_404_dois'].map((key) => lock(names.get(key).name, figures[key], `journal.m.${key}`, track(key).since))
    );

    const strip = domEl('div', 'j-brief-kpis');
    strip.append(
      metricCell('c-ax', 'live_axioms', [[kv('SORRY', counted(project.sorrys), 'journal.k.sorry', [], 'j-kpi-row c-sorry')], [metric('unused_physics_hyp')]]),
      cell('c-pure', names.get('whole_headlines').name, fig(figures.whole_headlines), 'journal.m.whole_headlines', {
        unit: scope.length && !moment ? ` / ${fmtNum(sumOf(scope, ([, count]) => count))}` : '',
        more: change('whole_headlines'),
        picture: scope.length && !moment ? bar(scope.map(([name, count]) => [`is-${name}`, count])) : null,
        lines: [grades.slice(0, half), grades.slice(half)],
      }),
      metricCell('', 'e3_modules', [[metric('e3_witnesses')], [metric('b3_edges'), metric('dual_b3_e3')]]),
      metricCell('', 'wasm_proofs', [[metric('deep_dossiers')], [kv('MODULES', counted(project.modules), 'journal.k.modules', [], 'j-kpi-row')]]),
      cell('c-pure', 'PURE ⊤', share(project.closed), 'journal.k.closed', {
        cls: 'j-kpi-row',
        picture: project.modules && !moment ? bar([['is-whole', project.closed], ['is-special_case', project.pure - project.closed], ['is-toy_model', project.modules - project.pure]]) : null,
        lines: [[kv('PURE', share(project.pure), 'journal.k.pure', [], 'j-kpi-row')], [kv('THEOREMS', counted(project.theorems), 'journal.k.theorems', [], 'j-kpi-row')]],
      }),
      zero
    );
    host.replaceChildren(strip);

    const picks = $('window');
    if (picks && history.length) {
      const group = domEl('span', 'flag-group g-seg');
      group.dataset.ctrl = 'seg';
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', 'Period of the changes');
      group.append(...WINDOWS.map(([id, name]) => {
        const b = button('fbtn', name || `SINCE ${String(history[0].date_utc).slice(5, 10)}`, () => {
          deltaWindow = id;
          renderBrief(activeRows);
          picks.querySelector('[aria-pressed="true"]')?.focus();
        });
        b.classList.toggle('active', id === deltaWindow);
        b.setAttribute('aria-pressed', String(id === deltaWindow));
        return b;
      }));
      const label = domEl('span', 'lab-t', 'Δ');
      Object.assign(label.dataset, {
        tipTitle: 'Period of the changes',
        tipTag: 'METRICS',
        tip: 'Green and amber figures say how much a number changed in this period: green is better, amber is worse. The shaded part of each curve is the same period.',
      });
      picks.replaceChildren(label, group);
    }
  }

  // ── Log ──────────────────────────────────────────────────────────────────────────────────
  let logFilter = 'ENTRIES';
  const openEntries = new Set();
  const openReceipts = new Set();
  let logRows = new Map();

  function receiptSpec(m) {
    const audit = verdict(m.audit_verdict?.status);
    return {
      tier: 'milestone',
      whole: true,
      badge: `${m.short_label || m.id} · ${audit}`,
      title: m.title || m.id,
      subtitle: `${String(m.date_utc || '').slice(0, 10)} · ${m.toolchain || 'Lean 4'} · Worker v${m.worker_rev || ''}`,
      rows: [
        ['WASM PROOFS', `${fig(m.metrics?.wasm_proofs)} verified in browser`],
        ['LIVE AXIOMS / ND', `${fig(m.metrics?.live_axioms)} axioms · ${fig(m.metrics?.native_decide)} native_decide`],
        ['E3 / B3 GROUNDING', `${fig(m.metrics?.e3_modules)} E3 mods · ${fig(m.metrics?.b3_edges)} B3 edges`],
        ['HEADLINE / DOSSIER', `${fig(m.metrics?.whole_headlines)} headlines · ${fig(m.metrics?.deep_dossiers)} dossiers`],
        ['PHYSPROOF COMMIT', m.commits?.physproof?.slice(0, 10) || MISSING],
        ['SYSTEM COMMIT', m.commits?.physproof_system?.slice(0, 10) || MISSING],
      ],
      footer: 'JOURNAL',
      url: `https://physproof.thisness.us/#journal/${m.id}`,
      filename: `physproof-milestone-${m.id}`,
    };
  }

  /** The button that shows the receipt of an entry, and the receipt: the picture that its two buttons copy and save. */
  function receipt(m) {
    const box = domEl('div', 'j-receipt');
    const show = async (on) => {
      openReceipts[on ? 'add' : 'delete'](m.id);
      toggle.textContent = on ? 'HIDE RECEIPT' : 'SHOW RECEIPT';
      toggle.setAttribute('aria-expanded', String(on));
      box.hidden = !on;
      if (!on || box.querySelector('canvas')) return;
      const mod = await loadReceiptCardMod().catch(() => null);
      if (!mod) return box.replaceChildren('receipt_card.js DID NOT LOAD');
      const spec = receiptSpec(m);
      const canvas = domEl('canvas');
      const note = domEl('span', 'c-sorry');
      note.setAttribute('role', 'status');
      const act = (text, tipKey, run, failed) => {
        const b = button('btn', text, () => run(b).then(() => { note.textContent = ''; }, () => { note.textContent = failed; }), tipKey);
        return b;
      };
      const acts = domEl('div', 'j-acts');
      acts.append(
        act('COPY PICTURE', 'journal.receipt_copy', (b) => mod.copyReceiptPicture(canvas, b), 'NOT COPIED · THIS BROWSER BLOCKS IT · USE DOWNLOAD PNG'),
        act('DOWNLOAD PNG', 'journal.receipt_save', (b) => mod.downloadReceiptPicture(canvas, spec.filename, b), 'NOT SAVED · THIS BROWSER MADE NO PICTURE'),
        note
      );
      box.replaceChildren(canvas, acts);
      await mod.drawReceipt(canvas, spec);
    };
    const toggle = button('btn', '', () => {
      show(box.hidden).then(() => box.scrollIntoView({ block: 'nearest' }));
    }, 'journal.receipt');
    show(openReceipts.has(m.id));
    return [toggle, box];
  }

  function entryDetail(m) {
    const box = domEl('div', 'j-x');
    const touched = m.touched_modules || {};
    const audit = verdict(m.audit_verdict?.status);
    const metrics = domEl('div', 'j-x-metrics');
    for (const [key, name, , better] of METRICS) {
      if (!Number.isFinite(m.metrics?.[key])) continue;
      const item = domEl('span', 'j-kpi');
      item.dataset.tipKey = `journal.m.${key}`;
      item.append(domEl('span', 'lab-t', name), domEl('span', 'j-x-v', fmtNum(m.metrics[key])));
      if (m.deltas?.[key]) item.append(domEl('span', `j-delta ${toneOf(m.deltas[key], better)}`, signed(m.deltas[key])));
      metrics.append(item);
    }
    const commits = [['physproof', 'PhysProof'], ['physproof_system', 'physproof-system'], ['physproof_live', 'physproof-live']]
      .filter(([key]) => m.commits?.[key])
      .flatMap(([key, repo]) => [domEl('span', 'j-dim', repo), commit(repo, m.commits[key])]);
    const acts = domEl('div', 'j-acts');
    if (onViewDeltaInGraph) acts.append(button('btn', 'Δ IN GRAPH', () => onViewDeltaInGraph(m.id, chronicleDoc), 'journal.x.graph'));
    if (m.eb_migrations?.length) {
      acts.append(button('btn', `E × B MIGRATIONS ${m.eb_migrations.length}`, () => {
        migrationId = m.id;
        renderMigrations();
        jumpToSection('journal-eb-matrix');
      }, 'journal.ms_switch'));
    }
    acts.append(...linkButtons(m.links));
    const [receiptToggle, receiptBox] = receipt(m);
    const copyMd = button('btn', 'COPY MD', () => {
      loadReceiptCardMod().then((mod) => mod.copyReceiptMarkdown(receiptSpec(m), copyMd)).catch(() => {});
    }, 'journal.copy_md');
    acts.append(receiptToggle, copyMd, link('btn', '#', `#journal/${m.id}`, 'journal.x.link'));

    box.append(
      columns(facts([
        ['RECORD', m.summary],
        ['LEAN', m.audit_verdict?.lean_audit],
        ['#print axioms', m.audit_verdict?.print_axioms],
      ]), facts([
        ['VERDICT', [domEl('span', audit === 'PASS' ? 'c-pure' : 'c-sorry', audit), document.createTextNode(` · ${fig(m.audit_verdict?.escape_hatches)} escape hatches · ${m.toolchain.replace('leanprover/lean4:', 'Lean ')} · ${m.short_label}`)]],
        ['COMMITS', commits],
        ['METRICS', [metrics]],
        [`B3∧E3 ${touched.dual_b3_e3?.length}`, modList(touched.dual_b3_e3 || [])],
        [`ADDED ${touched.added?.length}`, modList(touched.added || [])],
        [`B3 ↑ ${touched.b3_promoted?.length}`, modList(touched.b3_promoted || [])],
        [`E3 ↑ ${touched.e3_promoted?.length}`, modList(touched.e3_promoted || [])],
        [`CHANGED ${touched.refactored_or_repaired?.length}`, modList(touched.refactored_or_repaired || [])],
        [`GATES ${touched.root_gates?.length}`, modList(touched.root_gates || [])],
        ['PILLARS', (m.pp_tags || []).join(' ')],
        ['RTL', (m.rtl_blocks || []).map((blk) => button('j-mod-chip', blk, () => onOpenSiliconBlock?.(blk)))],
      ])),
      acts,
      receiptBox
    );
    const own = catches.filter((c) => c.entry === m);
    if (own.length) box.append(catchTable(own, false));
    return box;
  }

  function dispatchDetail(d) {
    const box = domEl('div', 'j-x');
    box.append(facts([
      ['RECORD', d.summary],
      ['PHYSICS', d.physics],
      ['TRIGGER', String(d.trigger || '').replace(/_/g, ' ')],
      ['DELTA', d.isLive ? d.delta : ''],
      ['MODULE', d.module ? [modLink(d.module)] : null],
      ['COMMIT', d.physproof_sha ? [commit('PhysProof', d.physproof_sha)] : null],
    ]));
    return box;
  }

  // ── Timeline: the log on its side, one column for each entry ─────────────────────────────
  const timeline = [...milestones].reverse();
  const sizeOf = (m) => (m.touched_modules?.added?.length || 0) + (m.touched_modules?.refactored_or_repaired?.length || 0);
  let range = null; // the first and last column that the log shows
  let cursor = -1;
  let drawTimeline = () => {};

  function mountTimeline() {
    const host = $('spine');
    if (!host) return;
    const svg = svgEl('svg', { class: 'j-tl', role: 'slider', tabindex: 0, 'aria-label': 'Entries over time', 'aria-valuemin': 1, 'aria-valuemax': timeline.length });
    const line = domEl('div', 'j-tl-line');
    host.replaceChildren(svg, line);
    const L = 34;
    const R = 40;
    const UP = 66;
    const DOWN = 34;
    const H = UP + DOWN + 26;
    const top = Math.log10(1 + Math.max(...timeline.map(sizeOf)));
    const most = Math.max(...timeline.map((m) => m.adversarial_audit_catches?.length || 0));
    const y0 = UP + 6;
    let width = 0;
    let step = 1;
    const xOf = (i) => L + i * step;
    const tall = (n) => (UP * Math.log10(1 + n)) / top;
    const text = (attrs, value) => {
      const node = svgEl('text', { class: 'jh-lbl', ...attrs });
      node.textContent = value;
      return node;
    };

    const legend = () => {
      line.classList.add('is-key');
      line.replaceChildren(...[
        ...['PROOF', 'RTL', 'FIX', 'TOOL'].map((c) => [`is-${c}`, c, `journal.f.${c.toLowerCase()}`]),
        ['is-up', '↑ modules touched, log', 'journal.tl.up'], ['is-late', '↓ audit catches, red on main', 'journal.tl.down'], ['is-ax', 'AXIOMS', 'journal.tl.ax'],
      ].map(([cls, name, tipKey]) => {
        const item = domEl('span', 'j-kpi', name);
        item.prepend(domEl('i', `j-key ${cls}`));
        item.dataset.tipKey = tipKey;
        return item;
      }));
      if (range) {
        const [a, b] = range;
        line.prepend(button('btn', `${timeline[a].date_utc.slice(5, 10)} … ${timeline[b].date_utc.slice(5, 10)} · ${b - a + 1} ✕`, () => {
          range = null;
          draw();
          renderLog();
        }));
      }
    };

    function draw(drag = null) {
      width = Math.round(host.clientWidth) || width;
      if (!width) return;
      step = (width - L - R) / timeline.length;
      svg.setAttribute('viewBox', `0 0 ${width} ${H}`);
      const nodes = [];
      for (const n of [1, 10, 100, 1000]) {
        if (Math.log10(1 + n) > top) continue;
        const y = y0 - tall(n);
        nodes.push(svgEl('line', { x1: L, x2: width - R, y1: y, y2: y, class: 'jh-grid-l' }), text({ x: L - 6, y: y + 4, 'text-anchor': 'end' }, n === 1000 ? '1k' : n));
      }
      const chosen = drag || range;
      if (chosen) nodes.push(svgEl('rect', { x: xOf(chosen[0]), y: 0, width: (chosen[1] - chosen[0] + 1) * step, height: H, class: 'j-tl-range' }));
      let from = 0;
      timeline.forEach((m, i) => {
        const day = m.date_utc.slice(0, 10);
        if (timeline[i + 1]?.date_utc.slice(0, 10) === day) return;
        const w = (i - from + 1) * step;
        const x = xOf(from);
        nodes.push(svgEl('line', { x1: x, x2: x, y1: 0, y2: H, class: 'jh-grid-l' }));
        if (w > 18) nodes.push(text({ x: x + 4, y: H - 4 }, w > 42 ? day.slice(5) : day.slice(8)));
        from = i + 1;
      });
      const bar = Math.max(1.5, step - Math.min(3, step * 0.3));
      let ax = '';
      const peak = Math.max(...timeline.map((m) => m.metrics?.live_axioms || 0));
      timeline.forEach((m, i) => {
        const x = xOf(i) + (step - bar) / 2;
        const up = Math.max(2, tall(sizeOf(m)));
        const off = range && (i < range[0] || i > range[1]) ? ' is-off' : '';
        nodes.push(svgEl('rect', { x, y: y0 - up, width: bar, height: up, class: `j-tl-bar is-${classOf(m)}${off}` }));
        const found = m.adversarial_audit_catches || [];
        const late = found.filter(onMain).length;
        const unit = DOWN / most;
        if (found.length) nodes.push(svgEl('rect', { x, y: y0 + 2, width: bar, height: found.length * unit, class: `j-tl-pre${off}` }));
        if (late) nodes.push(svgEl('rect', { x, y: y0 + 2 + (found.length - late) * unit, width: bar, height: late * unit, class: `j-tl-late${off}` }));
        const left = m.metrics?.live_axioms;
        if (!peak || !Number.isFinite(left)) return;
        const y = (y0 - (UP * left) / peak).toFixed(1);
        ax += `${ax ? `H${xOf(i)}V` : `M${xOf(i)},`}${y}H${xOf(i + 1)}`;
      });
      nodes.push(svgEl('line', { x1: L, x2: width - R, y1: y0 + 1, y2: y0 + 1, class: 'jh-axis' }));
      if (ax) {
        const known = timeline.map((m) => m.metrics?.live_axioms).filter(Number.isFinite);
        nodes.push(
          svgEl('path', { d: ax, class: 'j-tl-ax' }),
          text({ x: width - R + 6, y: y0 - (UP * known.at(-1)) / peak + 4, class: 'jh-lbl j-tl-ax-l' }, known.at(-1)),
          text({ x: width - R + 6, y: y0 - (UP * known[0]) / peak + 8, class: 'jh-lbl' }, known[0])
        );
      }
      if (cursor >= 0) nodes.push(svgEl('rect', { x: xOf(cursor), y: 0, width: Math.max(step, 2), height: H - 18, class: 'j-tl-cur' }));
      svg.replaceChildren(...nodes);
    }
    drawTimeline = draw;

    function show(i) {
      if (i === cursor) return;
      cursor = i;
      moment = i >= 0 && i < timeline.length - 1 ? timeline[i] : null;
      draw();
      renderBrief();
      if (i < 0) return legend();
      line.classList.remove('is-key');
      const m = timeline[i];
      const cls = classOf(m);
      const found = m.adversarial_audit_catches || [];
      svg.setAttribute('aria-valuenow', i + 1);
      svg.setAttribute('aria-valuetext', `${m.date_utc.slice(0, 10)}, ${m.title}`);
      line.replaceChildren(
        domEl('span', '', fmtShortDate(m.date_utc)), domEl('span', CLASS_TONE[cls], cls), domEl('span', 'j-hi j-tl-title', m.title),
        domEl('span', 'j-dim', `${sizeOf(m)} modules · ${found.length} catches${found.some(onMain) ? `, ${found.filter(onMain).length} on main` : ''}`)
      );
      return undefined;
    }

    const at = (ev) => {
      const box = svg.getBoundingClientRect();
      return Math.max(0, Math.min(timeline.length - 1, Math.floor((ev.clientX - box.left - L) / step)));
    };
    // A finger reads the columns, and a second tap opens the entry. A mouse drags a period.
    let down = -1;
    let again = false;
    svg.addEventListener('pointerdown', (ev) => {
      down = at(ev);
      again = ev.pointerType !== 'touch' || down === cursor;
      if (ev.pointerType === 'touch') show(down);
      svg.setPointerCapture?.(ev.pointerId);
    });
    svg.addEventListener('pointermove', (ev) => {
      const i = at(ev);
      if (down >= 0 && i !== down && ev.pointerType !== 'touch') {
        cursor = i;
        draw([Math.min(down, i), Math.max(down, i)]);
      } else show(i);
    });
    svg.addEventListener('pointerup', (ev) => {
      const i = at(ev);
      const from = down;
      down = -1;
      if (from < 0) return;
      if (i === from) return again && openEntry(timeline[i].id);
      if (ev.pointerType === 'touch') return;
      range = [Math.min(from, i), Math.max(from, i)];
      cursor = -2;
      show(-1);
      renderLog();
    });
    svg.addEventListener('pointerleave', (ev) => down < 0 && ev.pointerType !== 'touch' && show(-1));
    svg.addEventListener('focus', () => svg.matches(':focus-visible') && cursor < 0 && down < 0 && show(timeline.length - 1));
    svg.addEventListener('blur', () => show(-1));
    svg.addEventListener('keydown', (ev) => {
      const now = cursor < 0 ? timeline.length - 1 : cursor;
      const next = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: timeline.length - 1 }[ev.key];
      if (next !== undefined) show(Math.max(0, Math.min(timeline.length - 1, next)));
      else if (ev.key === 'Enter' && cursor >= 0) openEntry(timeline[cursor].id);
      else return;
      ev.preventDefault();
    });
    new ResizeObserver(() => Math.round(host.clientWidth) !== width && draw()).observe(host);
    draw();
    legend();
  }

  const LOG_COLS = [
    ['UTC', 'j-c-utc', 'journal.c.utc'], ['REV', 'j-c-rev', 'journal.c.rev'], ['SHA', 'j-c-sha', 'journal.c.sha'],
    ['CLASS', 'j-c-class', 'journal.c.class'], ['ENTRY', 'j-c-main', 'journal.c.entry'], ['SCOPE', 'j-c-scope', 'journal.c.scope'],
    ['MOD', 'j-c-n r', 'journal.c.mod'], ['AUD', 'j-c-n r', 'journal.c.aud'],
  ];
  const when = (iso) => {
    const time = domEl('time', '', String(iso || '').slice(11, 16) || MISSING);
    if (iso) time.dateTime = iso;
    return time;
  };

  const GRADES = ['whole', 'more_general', 'clauses', 'special_case', 'conditional_on', 'toy_model', 'statement_only', 'refutes'];
  const gradeOf = (tag) => chronicleDoc.pp_scope?.[tag];
  /** One square for each numbered theorem, coloured by how much of the claim it covers; counts from nine on. */
  function scopeMarks(tags) {
    if (!tags?.length) return [];
    const box = domEl('span', 'j-marks');
    box.dataset.tipTitle = `${tags.length} numbered ${tags.length === 1 ? 'theorem' : 'theorems'}`;
    box.dataset.tipTag = 'SCOPE TODAY';
    box.dataset.tip = GRADES.filter((g) => tags.some((t) => gradeOf(t) === g)).map((g) => `${g}: ${tags.filter((t) => gradeOf(t) === g).join(', ')}`).join('. ');
    for (const g of GRADES) {
      const n = tags.filter((t) => gradeOf(t) === g).length;
      if (!n) continue;
      const marks = Array.from({ length: tags.length > 8 ? 1 : n }, () => domEl('i', `j-key is-${g}`));
      box.append(...marks);
      if (tags.length > 8) box.append(domEl('span', '', n));
    }
    return [box];
  }
  /** What an entry changed apart from the number of pages, which the MOD column has. */
  const otherDeltas = (deltas, metrics) => deltaItems({ ...deltas, deep_dossiers: 0 }, metrics);

  function entryRow(m) {
    const cls = classOf(m);
    const { added = [], refactored_or_repaired: changed = [] } = m.touched_modules || {};
    const found = m.adversarial_audit_catches || [];
    const late = found.filter(onMain).length;
    const names = [...(m.pp_tags || []), ...added.map(leafMod), ...(m.rtl_blocks || [])];
    const ident = domEl('span', 'j-ident');
    if (names.length) ident.append(`${names.slice(0, 4).join(' · ')}${names.length > 4 ? ` · +${names.length - 4}` : ''}  `);
    ident.append(...otherDeltas(m.deltas, m.metrics));
    const r = openableRow({
      id: `j-ms-${m.id}`,
      label: m.title,
      open: openEntries.has(m.id),
      detail: () => entryDetail(m),
      cells: [
        { cls: 'j-c-utc', nodes: [when(m.date_utc)] },
        { cls: 'j-c-rev', nodes: [m.worker_rev || MISSING] },
        { cls: 'j-c-sha', nodes: m.commits?.physproof ? [commit('PhysProof', m.commits.physproof)] : [MISSING] },
        { cls: `j-c-class ${CLASS_TONE[cls]}`, tip: 'journal.c.class', nodes: [cls] },
        { cls: 'j-c-main', main: true, nodes: ident.childNodes.length ? [ident] : [] },
        { cls: 'j-c-scope', nodes: scopeMarks(m.pp_tags) },
        { cls: 'j-c-n r', tip: 'journal.c.mod', nodes: [[added.length && `+${added.length}`, changed.length && `~${changed.length}`].filter(Boolean).join(' ') || '·'] },
        { cls: 'j-c-n j-aud-n r', tip: 'journal.c.aud', nodes: found.length ? [String(found.length), ...(late ? [domEl('span', 'c-ax', ` ${late}!`)] : [])] : ['·'] },
      ],
    });
    r.row.dataset.msId = m.id;
    const { set } = r;
    r.set = (on) => {
      openEntries[on ? 'add' : 'delete'](m.id);
      set(on);
    };
    return { ...r, date: m.date_utc, cls, id: m.id, entry: m };
  }

  function dispatchRow(d) {
    const cls = d.isLive ? 'LIVE' : 'CI';
    const ident = domEl('span', 'j-ident');
    ident.append(...(d.isLive ? [d.delta || ''] : deltaItems(d.deltas, d.metrics)));
    return {
      ...openableRow({
        cls: 'is-dispatch',
        label: d.title || 'Dispatch',
        detail: () => dispatchDetail(d),
        cells: [
          { cls: 'j-c-utc', nodes: [when(d.date_utc)] },
          { cls: 'j-c-rev', nodes: ['·'] },
          { cls: 'j-c-sha', nodes: d.physproof_sha ? [commit('PhysProof', d.physproof_sha)] : ['·'] },
          { cls: `j-c-class ${CLASS_TONE[cls]}`, nodes: [cls] },
          { cls: 'j-c-main', main: true, nodes: ident.textContent ? [ident] : [] },
          { cls: 'j-c-scope' },
          { cls: 'j-c-n r', nodes: ['·'] },
          { cls: 'j-c-n r', nodes: ['·'] },
        ],
      }),
      date: d.date_utc,
      cls,
    };
  }

  const WEEKDAY = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  /** The rows of the log with a line of sums above each day. */
  function byDay(rowsShown) {
    const out = [];
    for (const [day, own] of Map.groupBy(rowsShown, (r) => String(r.date).slice(0, 10))) {
      const entries = own.map((r) => r.entry).filter(Boolean);
      const all = entries.flatMap((m) => m.adversarial_audit_catches || []);
      const tags = entries.flatMap((m) => m.pp_tags || []);
      const added = entries.reduce((n, m) => n + (m.touched_modules?.added?.length || 0), 0);
      const tr = domEl('tr', 'j-day');
      const td = domEl('td');
      td.colSpan = LOG_COLS.length;
      const box = domEl('div', 'j-day-box');
      const fact = (n, name) => n && box.append(domEl('span', '', `${fmtNum(n)} ${name}`));
      box.append(domEl('span', 'j-hi', `${day} ${WEEKDAY[new Date(`${day}T00:00Z`).getUTCDay()]}`));
      fact(own.length, own.length === 1 ? 'entry' : 'entries');
      fact(added, 'new modules');
      fact(tags.length, 'PP');
      fact(all.length, all.length === 1 ? 'catch' : 'catches');
      if (all.some(onMain)) box.append(domEl('span', 'c-ax', `${all.filter(onMain).length} on main`));
      box.append(...scopeMarks(tags));
      const [last, first] = [entries[0], entries.at(-1)];
      if (last) {
        const before = timeline[timeline.indexOf(first) - 1]?.metrics?.live_axioms;
        const now = last.metrics?.live_axioms;
        const moved = Number.isFinite(before) && Number.isFinite(now) && before !== now;
        box.append(domEl('span', moved ? `c-${now < before ? 'pure' : 'sorry'}` : 'j-dim', `AXIOMS ${moved ? `${before} → ` : ''}${fig(now)}`));
      }
      td.append(box);
      tr.append(td);
      out.push(tr, ...own);
    }
    return out;
  }

  const labsOf = (m) => (m.links || []).filter((lk) => lk.kind === 'lab').map((lk) => lk.target);
  let labFilter = null;
  let chainDoc = null; // the map from information to gravity, read when its filter is chosen
  let chainPromise = null;

  function renderRoad() {
    const host = $('road');
    if (!host) return;
    host.hidden = labFilter !== 'chain' || !chainDoc;
    if (labFilter === 'chain' && !chainDoc) {
      chainPromise ||= fetchJson('/lab-chain.json', '/data/lab-chain.json').then((doc) => {
        chainPromise = null;
        chainDoc = doc?.road ? doc : null;
        if (chainDoc) renderRoad();
      });
    }
    if (host.hidden) return;
    const TONE = { proved: 'c-pure', special: 'c-pure', assumed: 'c-sorry', missing: 'c-ax' };
    host.replaceChildren(...chainDoc.road.main.map((id) => {
      const l = chainDoc.links.find((x) => x.id === id);
      const a = link(`j-road is-${l.status}`, null, '#lab/chain');
      a.append(domEl('span', TONE[l.status] || '', id), domEl('span', '', l.b));
      a.dataset.tipTitle = `${l.a} → ${l.b}`;
      a.dataset.tipTag = `${id} · ${l.status}`;
      a.dataset.tip = l.claim;
      return a;
    }));
  }

  function renderLog() {
    if (!logHostEl) return;
    const entries = milestones.map(entryRow);
    const ci = autoDispatches.map(dispatchRow);
    const live = (liveDispatches || []).map(dispatchRow);
    const inRange = (r) => !range || (r.date >= timeline[range[0]].date_utc && r.date <= timeline[range[1]].date_utc);
    const all = [...entries, ...ci, ...live].sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).filter(inRange);
    const count = (cls) => String(all.filter((r) => r.cls === cls).length);
    const own = entries.filter(inRange);
    const dispatches = $('dispatches');
    if (dispatches) {
      picker(dispatches, [
        ['ENTRIES', 'ENTRIES', String(own.length), 'journal.f.entries'],
        ...['PROOF', 'RTL', 'FIX', 'TOOL', 'CI'].map((c) => [c, c, count(c), `journal.f.${c.toLowerCase()}`]),
        ['LIVE', 'LIVE', liveDispatches ? count('LIVE') : MISSING, 'journal.f.live'],
        ['ALL', 'ALL', String(all.length), 'journal.f.all'],
      ], logFilter, (key) => {
        logFilter = key;
        renderLog();
      });
      const labs = Object.entries(Object.groupBy(milestones.flatMap(labsOf), (t) => t)).filter(([, list]) => list.length >= 4).sort((a, b) => b[1].length - a[1].length)
        .map(([lab]) => [lab, own.filter((r) => labsOf(r.entry).includes(lab))]);
      dispatches.append(domEl('span', 'lab-t j-lead-to', 'LEADS TO'), ...labs.map(([lab, list]) => {
        const b = button('btn', `#lab/${lab}`, () => {
          labFilter = labFilter === lab ? null : lab;
          renderLog();
        });
        b.dataset.ctrl = 'chip';
        b.setAttribute('aria-pressed', String(labFilter === lab));
        b.append(domEl('span', 'j-count', list.length));
        return b;
      }));
    }
    renderRoad();
    const shown = (logFilter === 'ALL' ? all : logFilter === 'ENTRIES' ? own : all.filter((r) => r.cls === logFilter)).filter((r) => !labFilter || (r.entry && labsOf(r.entry).includes(labFilter)));
    logRows = new Map(shown.filter((r) => r.id).map((r) => [r.id, r]));
    logHostEl.replaceChildren(shown.length ? table('j-log', LOG_COLS, byDay(shown)) : domEl('div', 'j-empty', 'No entry of this class.'));
  }

  function openEntry(msId) {
    if (!milestones.some((m) => m.id === msId)) return false;
    $('missing')?.remove();
    showPart('journal-milestones');
    if (!logRows.has(msId)) {
      logFilter = 'ENTRIES';
      labFilter = null;
      range = null;
      drawTimeline();
      renderLog();
    }
    const entry = logRows.get(msId);
    entry.set(true);
    entry.row.scrollIntoView({ block: 'start' });
    // The address names the entry, so that a reload, a bookmark and a copied address lead back to it.
    const address = `#journal/${encodeURIComponent(msId)}`;
    if (globalThis.location?.hash !== address) globalThis.history?.replaceState(null, '', address);
    return true;
  }

  // ── Audit ────────────────────────────────────────────────────────────────────────────────
  /** A catch as a comparison: what was refused on the left, what replaced it on the right. */
  function catchRow(c, withEntry) {
    const tr = domEl('tr', 'j-diff');
    const td = (cls, ...nodes) => {
      const cell = domEl('td', cls);
      cell.append(...nodes.filter(Boolean));
      tr.append(cell);
    };
    if (withEntry) td('j-a-date', button('j-mod-chip', String(c.entry.date_utc).slice(5, 10), () => openEntry(c.entry.id), 'journal.ms_phase'));
    td(`j-a-sev ${SEV_TONE[c.severity] || ''}`, String(c.severity || MISSING));
    td('j-c-main', domEl('span', 'j-hi', c.title || c.id), domEl('span', 'j-ident', `${c.id} `), c.module && modLink(c.module, openLean, c.module.replace(/^PhysProof\./, '')));
    td('j-minus', c.rejected_shortcut || MISSING);
    td('j-plus', c.kernel_fix || MISSING);
    return tr;
  }
  function catchTable(list, withEntry) {
    return table('j-aud', [
      ...(withEntry ? [['DATE', 'j-a-date', 'journal.a.date']] : []),
      ['SEV', 'j-a-sev', 'journal.a.sev'], ['CATCH', 'j-c-main', 'journal.a.catch'],
      ['− REJECTED', 'j-minus', 'journal.a.minus'], ['+ FIX', 'j-plus', 'journal.a.plus'],
    ], list.map((c) => catchRow(c, withEntry)));
  }

  let auditStage = 'main';
  let auditSeverity = null;
  let auditQuery = '';
  function renderAudit() {
    const host = $('catches-host');
    if (!host) return;
    const stages = [['main', 'reached main', 'c-ax', onMain], ['pre', 'before merge', 'c-pure', (c) => !onMain(c)], ['all', 'Σ', 'j-hi', () => true]];
    const search = domEl('input', 'sel j-search');
    Object.assign(search, { type: 'search', placeholder: 'id, module, text', value: auditQuery });
    search.setAttribute('aria-label', 'Search the audit catches');
    search.dataset.tipKey = 'journal.a.search';
    const shownEl = domEl('output', 'lab-t');
    const listEl = domEl('div');
    const sums = domEl('table', 'j-sev');
    const tools = domEl('div', 'j-tools');
    tools.append(sums, search, shownEl);

    const list = () => {
      const q = auditQuery.trim().toLowerCase();
      const hits = catches.filter((c) => !q || `${c.id} ${c.title} ${c.module} ${c.rejected_shortcut} ${c.kernel_fix}`.toLowerCase().includes(q));
      const headRow = domEl('tr');
      headRow.append(domEl('th', '', ''), ...[...SEVERITIES, 'Σ'].map((name) => domEl('th', SEV_TONE[name] || '', name)));
      sums.replaceChildren(headRow, ...stages.map(([id, name, tone, test]) => {
        const tr = domEl('tr');
        tr.append(domEl('th', tone, name));
        for (const sev of [...SEVERITIES, null]) {
          const n = hits.filter((c) => test(c) && (!sev || c.severity === sev)).length;
          const td = domEl('td');
          const b = button('btn', fmtNum(n), () => {
            [auditStage, auditSeverity] = [id, sev];
            list();
            sums.querySelector('[aria-pressed="true"]')?.focus();
          }, `journal.a.${sev || (id === 'main' ? 'main' : 'all')}`);
          b.dataset.ctrl = 'chip';
          b.setAttribute('aria-pressed', String(id === auditStage && sev === auditSeverity));
          b.setAttribute('aria-label', `${name}, ${sev || 'all severities'}: ${n}`);
          td.append(b);
          tr.append(td);
        }
        return tr;
      }));
      const test = stages.find(([id]) => id === auditStage)[3];
      const found = hits.filter((c) => test(c) && (!auditSeverity || c.severity === auditSeverity));
      shownEl.textContent = `${found.length} / ${catches.length}`;
      listEl.replaceChildren(found.length ? catchTable(found, true) : domEl('div', 'j-empty', 'No catch matches.'));
    };
    search.addEventListener('input', () => {
      auditQuery = search.value;
      list();
    });
    list();
    host.replaceChildren(tools, listEl);
  }

  // ── E × B ────────────────────────────────────────────────────────────────────────────────
  const migrated = milestones.filter((m) => m.eb_migrations?.length);
  let migrationId = migrated[0]?.id;

  function renderCellDetail() {
    const host = $('eb-detail');
    if (!host) return;
    const [e, b] = selectedCellKey.split(':');
    const mods = ebData.cellMods?.[selectedCellKey] || [];
    const count = ebData.counts[e]?.[b];
    const title = domEl('span', 'j-hi', `${e} × ${b}`);
    title.dataset.tipKey = 'journal.cell_hdr';
    const acts = domEl('div', 'j-cell-acts');
    if (count > 0 && mods.length) {
      if (onFilterIndexModules) acts.append(button('btn', 'FILTER IN #INDEX', () => onFilterIndexModules(mods, `${e} × ${b}`)));
      if (onIsolateGraphModules) acts.append(button('btn', 'ISOLATE IN #GRAPH', () => onIsolateGraphModules(mods, `${e} × ${b} (${count})`)));
    }
    const hdr = domEl('div', 'j-tools');
    hdr.append(title, domEl('span', 'eb-cell-count', `${fmtNum(count)} modules`), acts);
    const chips = domEl('div', 'j-mods');
    chips.append(...modList(mods, onOpenModuleDossier, 60));
    host.replaceChildren(hdr, chips);
  }

  function renderEbMatrix() {
    const host = $('eb-host');
    if (!host) return;
    const grid = domEl('div', 'j-eb');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', '4 by 5 E times B Verification Frontier Matrix');
    // Columns and rows without a module shrink to a line, so the filled cells get the room.
    for (const b of B_COLS_LEFT_RIGHT) if (!ebData.colTotals[b]) grid.classList.add(`no-${b}`);
    grid.append(domEl('span', 'j-eb-tot-lbl', 'E ↑  B →'));
    for (const b of B_COLS_LEFT_RIGHT) grid.append(domEl('span', `j-eb-col-lbl${ebData.colTotals[b] ? '' : ' is-bare'}`, ebData.colTotals[b] ? B_LABELS[b] : b));
    grid.append(domEl('span', 'j-eb-tot-lbl j-eb-sum', 'Σ'));
    for (const e of E_ROWS_TOP_DOWN) {
      const bare = !ebData.rowTotals[e];
      grid.append(domEl('span', `j-eb-row-lbl${bare ? ' is-bare' : ''}`, E_LABELS[e]));
      for (const b of B_COLS_LEFT_RIGHT) {
        const key = `${e}:${b}`;
        const count = ebData.counts[e]?.[b];
        if (!count) {
          const none = domEl('span', 'j-eb-none', '0');
          none.setAttribute('aria-label', `${e} by ${b}: no modules`);
          grid.append(none);
          continue;
        }
        const cell = button(`eb-cell-g eb-lv-${heatOf(count)}${key === 'E3:B3' ? ' eb-cell-crown' : ''}`, fmtNum(count), () => {
          selectedCellKey = key;
          for (const other of grid.querySelectorAll('.eb-cell-g')) other.setAttribute('aria-pressed', String(other === cell));
          renderCellDetail();
        });
        cell.dataset.cell = key;
        cell.setAttribute('aria-pressed', String(key === selectedCellKey));
        cell.setAttribute('aria-label', `Cell ${e} by ${b}: ${fig(count)} modules`);
        grid.append(cell);
      }
      grid.append(domEl('span', 'j-eb-tot-lbl j-eb-sum', fmtNum(ebData.rowTotals[e])));
    }
    grid.append(domEl('span', 'j-eb-tot-lbl', 'Σ'));
    for (const b of B_COLS_LEFT_RIGHT) grid.append(domEl('span', 'j-eb-tot-lbl j-eb-sum', fmtNum(ebData.colTotals[b])));
    grid.append(domEl('span', 'j-eb-tot-lbl j-eb-sum j-hi', fmtNum(ebData.totalModules)));
    host.replaceChildren(grid);
  }

  /** The modules that an entry moved between cells; pointing at one marks both cells. */
  function renderMigrations() {
    const picks = $('eb-milestones');
    const host = $('eb-guide');
    if (!host) return;
    if (picks && migrated.length) {
      const select = domEl('select', 'sel');
      select.setAttribute('aria-label', 'Entry with E × B migrations');
      select.dataset.tipKey = 'journal.ms_switch';
      for (const m of migrated) {
        const option = domEl('option', '', `${m.date_utc.slice(0, 10)} · ${m.short_label} (${m.eb_migrations.length})`);
        option.value = m.id;
        option.selected = m.id === migrationId;
        select.append(option);
      }
      select.addEventListener('change', () => {
        migrationId = select.value;
        renderMigrations();
      });
      picks.replaceChildren(select);
    }
    const migs = milestones.find((m) => m.id === migrationId)?.eb_migrations || [];
    const mark = (mig) => {
      for (const cell of $('eb-host')?.querySelectorAll('.eb-cell-g') || []) {
        cell.classList.toggle('is-from', Boolean(mig) && cell.dataset.cell === `${mig.from_e}:${mig.from_b}`);
        cell.classList.toggle('is-to', Boolean(mig) && cell.dataset.cell === `${mig.to_e}:${mig.to_b}`);
      }
    };
    const groups = [...Map.groupBy(migs, (g) => `${g.from_e}×${g.from_b}|${g.to_e}×${g.to_b}|${g.note || ''}`).values()].sort((a, b) => b.length - a.length);
    const list = groups.map((own) => {
      const mig = own[0];
      const r = openableRow({
        cls: 'j-mig',
        label: mig.note || 'No reason recorded',
        detail: () => {
          const box = domEl('div', 'j-x');
          const mods = domEl('div', 'j-mods');
          mods.append(...modList(own.map((g) => g.module), onOpenModuleDossier, 80));
          box.append(mods);
          return box;
        },
        cells: [
          { cls: 'j-mig-n r j-hi', nodes: [fmtNum(own.length)] },
          { cls: 'j-mig-c', nodes: [`${mig.from_e}×${mig.from_b}`] },
          { cls: `j-mig-c ${mig.to_e > mig.from_e || mig.to_b > mig.from_b ? 'c-pure' : 'c-sorry'}`, nodes: [`→ ${mig.to_e}×${mig.to_b}`] },
          { cls: 'j-c-main', main: true },
          { cls: 'j-a-mod', nodes: [domEl('span', 'j-ident', `${own.slice(0, 2).map((g) => leafMod(g.module)).join(' · ')}${own.length > 2 ? ` · +${own.length - 2}` : ''}`)] },
        ],
      });
      for (const [type, value] of [['pointerenter', mig], ['focusin', mig], ['pointerleave', null], ['focusout', null]]) r.row.addEventListener(type, () => mark(value));
      return r;
    });
    host.replaceChildren(list.length
      ? table('j-migs', [['MOD', 'j-mig-n r', 'journal.k.modules'], ['FROM', 'j-mig-c', 'journal.g.from'], ['TO', 'j-mig-c', 'journal.g.to'], ['REASON', 'j-c-main', 'journal.g.note'], ['MODULES', 'j-a-mod', 'journal.a.module']], list)
      : domEl('div', 'j-empty', 'No migrations in this entry.'));
  }

  // ── Threads ──────────────────────────────────────────────────────────────────────────────
  function renderVerticalThreads() {
    const host = $('threads-host');
    const pill = $('threads-pill');
    if (pill) pill.textContent = `${fig(threads?.length)} THREADS · ${fig(escapeHatches())} ESCAPE HATCHES`;
    if (!host) return;
    if (!threads) {
      host.replaceChildren(domEl('div', 'j-empty', 'No proof threads in /chronicle.json.'));
      return;
    }
    const LAYERS = ['L6', 'L5', 'L4', 'L3', 'L2', 'L1', 'L0'];
    const NAMES = { L6: 'PHYSICS', L5: 'KERNEL', L4: 'BOOT · OS', L3: 'ISA', L2: 'RTL', L1: 'LAYOUT', L0: 'PHYSICAL' };
    const grid = domEl('div', 'j-mx');
    // The grid fills column by column: a corner, the names of the layers and an empty foot, then one column for each thread.
    grid.append(domEl('div', 'j-mx-l'));
    for (const layer of LAYERS) {
      const label = domEl('div', 'j-mx-l');
      label.append(domEl('span', 'c-neon', layer), domEl('span', 'lab-t', NAMES[layer]));
      grid.append(label);
    }
    grid.append(domEl('div', 'j-mx-l'));
    for (const th of threads) {
      const top = domEl('div', 'j-mx-h');
      top.append(domEl('span', 'j-hi', th.title.split(' → ')[0]), domEl('span', 'c-pillar', th.pp_tag), domEl('span', th.dual_grounded ? 'c-pure' : 'c-live', th.tier_badge));
      grid.append(top);
      for (const layer of LAYERS) {
        const ly = (th.layers || []).find((x) => x.layer === layer);
        if (!ly) {
          grid.append(domEl('div', 'j-mx-c j-mx-gap', 'nothing recorded'));
          continue;
        }
        const b = button('j-mx-c', null, () => {
          if (ly.jump_kind === 'module' && ly.jump_target) onOpenModuleDossier?.(ly.jump_target);
          else if (ly.jump_kind === 'soc' && ly.jump_target) onOpenSiliconBlock?.(ly.jump_target);
          else if (ly.jump_kind === 'verify' && ly.jump_target) onVerifyProof?.(ly.jump_target);
          else if (ly.jump_kind === 'riscv') onOpenRiscv?.();
        });
        if (ly.jump_kind === 'module' && ly.jump_target) b.dataset.leanMod = ly.jump_target;
        else if (ly.jump_kind === 'verify' && ly.jump_target) b.dataset.leanDecl = ly.jump_target;
        const [, name, note = ''] = /^(.*?)(?: \(([^()]*)\))?$/.exec(String(ly.label)) || [null, ly.label];
        b.append(domEl('span', 'j-mx-t', layer), domEl('span', 'j-hi', name), domEl('span', '', [note, ly.detail].filter(Boolean).join(' · ')));
        grid.append(b);
      }
      const foot = domEl('div', 'j-mx-f');
      foot.append(button('btn btn-verify', 'VERIFY', () => onVerifyProof?.(th.proof_key)));
      grid.append(foot);
    }
    host.replaceChildren(grid);
  }

  // ── Areas ────────────────────────────────────────────────────────────────────────────────
  function renderAreaCoverage(activeRows = rows) {
    const host = $('areas-host');
    if (!host) return;
    const byArea = new Map();
    for (let i = 0; i < (activeRows?.length || 0); i++) {
      const r = activeRows[i];
      if (!r?.path) continue;
      const name = r.area || '(Root)';
      if (!byArea.has(name)) byArea.set(name, { name, pure: 0, sorrys: 0, theorems: 0, loc: 0, depth: 0, paths: [] });
      const st = byArea.get(name);
      if (r.flags & FLAG_TRANS_PURE) st.pure++;
      st.sorrys += r.sorrys || 0;
      st.theorems += r.theorems || 0;
      st.loc += r.loc || 0;
      st.depth = Math.max(st.depth, r.depth || 0);
      st.paths.push(r.path);
    }
    const list = [...byArea.values()].sort((a, b) => b.paths.length - a.paths.length);
    const pill = $('areas-pill');
    if (pill) pill.textContent = `${fig(list.length || undefined)} AREAS · ${fig(activeRows?.length || undefined)} MODULES`;
    const days = [];
    const grown = new Map();
    for (let t = Date.parse(`${timeline[0]?.date_utc.slice(0, 10)}T00:00Z`); t <= Date.parse(milestones[0]?.date_utc); t += DAY) days.push(new Date(t).toISOString().slice(0, 10));
    for (const m of milestones) {
      for (const mod of m.touched_modules?.added || []) {
        const key = `${mod.replace(/^PhysProof\./, '').split('.')[0]}|${m.date_utc.slice(0, 10)}`;
        grown.set(key, (grown.get(key) || 0) + 1);
      }
    }
    const strip = (name) => {
      const box = domEl('span', 'j-heat');
      const own = days.map((day) => grown.get(`${name}|${day}`) || 0);
      box.append(...own.map((n) => domEl('i', `eb-lv-${n ? Math.min(4, 1 + Math.floor(Math.log2(n) / 1.5)) : 0}`)));
      const total = sumOf(own, (n) => n) || 0;
      box.dataset.tipTitle = `${name}: ${total} modules added`;
      box.dataset.tipTag = 'BY DAY';
      box.dataset.tip = total ? own.map((n, i) => n && `${days[i].slice(5)}: ${n}`).filter(Boolean).join(' · ') : 'No journal entry added a module to this area.';
      return box;
    };
    const body = list.map((st) => {
      const pct = Math.round((100 * st.pure) / st.paths.length);
      const tr = domEl('tr');
      const name = domEl('td', 'j-c-main');
      const open = button('j-mod-chip', st.name, () => onFilterIndexModules?.(st.paths, st.name), 'journal.area_card');
      name.append(open);
      tr.append(name);
      const share = domEl('td', 'j-r-bar');
      share.append(strip(st.name));
      tr.append(
        domEl('td', 'j-area-n r', fmtNum(st.paths.length)), domEl('td', 'j-area-n r', fmtNum(st.theorems)), domEl('td', 'j-area-n r', fmtNum(st.loc)),
        domEl('td', 'j-area-n r', `L${st.depth}`), domEl('td', `j-area-n r${st.sorrys ? ' c-sorry' : ' j-dim'}`, fmtNum(st.sorrys)),
        domEl('td', `j-area-n r ${pct === 100 ? 'c-pure' : ''}`, `${pct}%`), share
      );
      return tr;
    });
    host.replaceChildren(table('j-areas', [
      ['AREA', 'j-c-main', 'journal.r.area'], ['MOD', 'r', 'journal.k.modules'], ['THM', 'r', 'journal.k.theorems'], ['LOC', 'r', 'journal.r.loc'],
      ['DEPTH', 'r', 'journal.r.depth'], ['SORRY', 'r', 'journal.k.sorry'], ['PURE ⊤', 'r', 'journal.k.closed'], [days.length ? `ADDED BY DAY · ${days[0].slice(5)} … ${days.at(-1).slice(5)}` : 'ADDED BY DAY', 'j-r-bar', 'journal.r.added'],
    ], body));
  }

  // ── Open work ────────────────────────────────────────────────────────────────────────────
  function renderFrontier(activeRows = rows) {
    const host = $('frontier-host');
    if (!host) return;
    const modCntEl = rootEl.querySelector('#j-frontier-mod-cnt');
    if (modCntEl && Array.isArray(activeRows) && activeRows.length) {
      modCntEl.textContent = fmtNum(activeRows.filter((r) => !r?.vendored).length || activeRows.length);
    }
    const ft = computeFrontierTargets(activeRows, ebData);
    const pill = $('frontier-pill');
    if (pill) {
      const known = (list) => fig(activeRows?.length ? list.length : undefined);
      pill.textContent = `${known(ft.topSorrys)} UNBLOCKS · ${ft.nearCrowns.length} NEAR-CROWN · ${known(ft.deepPure)} KEYSTONES`;
    }
    const col = (title, tipKey, columns, items, cellsOf) => {
      const box = domEl('div', 'pn j-front-col');
      const hdr = domEl('span', 'lab-t', title);
      hdr.dataset.tipKey = tipKey;
      const body = items.map((it) => {
        const tr = domEl('tr');
        const main = domEl('td', 'j-c-main');
        main.append(modLink(it.path, onOpenModuleDossier, shortMod(it.path)));
        if (it.desc) main.append(domEl('span', 'j-front-desc', it.desc));
        tr.append(main, ...cellsOf(it).map(([cls, text]) => domEl('td', `r j-front-v ${cls}`, text)));
        return tr;
      });
      box.append(hdr, body.length ? table('j-front', [['MODULE', 'j-c-main', 'journal.a.module'], ...columns], body) : domEl('div', 'j-empty', 'No targets in current snapshot.'));
      return box;
    };
    const grid = domEl('div', 'j-front-grid');
    grid.append(
      col('OPEN SORRY · MAX BLAST RADIUS', 'journal.n.sorry', [['BLAST', 'r', 'journal.r.blast'], ['SORRY', 'r', 'journal.k.sorry']], ft.topSorrys,
        (m) => [['', fig(m.blast)], ['c-sorry', fig(m.sorrys)]]),
      col('ONE EDGE FROM B3∧E3', 'journal.n.crown', [['CELL', 'r', 'journal.cell_hdr'], ['OPEN', 'r', 'journal.n.step']], ft.nearCrowns,
        (c) => [['', c.cell.replaceAll(' ', '')], ['c-sorry', c.nextStep.replace(/^Needs /, '')]]),
      col('PURE ⊤ · MAX DEPTH', 'journal.n.tower', [['DEPTH', 'r', 'journal.r.depth'], ['THM', 'r', 'journal.k.theorems']], ft.deepPure,
        (m) => [['c-pure', `L${fig(m.depth)}`], ['', fig(m.theorems)]])
    );
    host.replaceChildren(grid);
  }

  let expFilter = 'all';
  const STATUS = { active: ['in flight', 'c-live'], next: ['next', 'c-pure'], gated: ['gated', 'c-sorry'], planned: ['planned', 'j-dim'], council: ['council', 'c-pillar'] };
  function renderExpeditions() {
    const host = $('expeditions-host');
    if (!host) return;
    const pill = $('expeditions-pill');
    if (!openExpeditions) {
      if (pill) pill.textContent = `${MISSING} OPEN`;
      host.replaceChildren(domEl('div', 'j-empty', 'No expeditions in /chronicle.json.'));
      return;
    }
    const matches = (e, key) => key === 'all' || e.status === key || (key === 'gated' && e.status === 'planned');
    if (pill) pill.textContent = `${openExpeditions.length} OPEN`;
    for (const b of $('exp-filters')?.querySelectorAll('[data-exp-filter]') || []) {
      const on = b.dataset.expFilter === expFilter;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    const list = openExpeditions.filter((e) => matches(e, expFilter)).map((ex) => {
      const [status, tone] = STATUS[ex.status] || [ex.status || 'open', ''];
      const [repo, issue] = String(ex.issue || '').split('#');
      const tr = domEl('tr', 'j-diff');
      const td = (cls, ...nodes) => {
        const cell = domEl('td', cls);
        cell.append(...nodes.filter(Boolean));
        tr.append(cell);
      };
      const meta = domEl('span', 'j-ident', `${[String(ex.kind || '').replace(/_/g, ' '), ex.wave].filter(Boolean).join(' · ')} · `);
      if (issue) meta.append(link('j-prov-link', ex.issue, `${GITHUB}${repo}/issues/${issue}`, 'journal.exp_issue'));
      const links = linkButtons(ex.links);
      const acts = links.length ? domEl('div', 'j-acts') : null;
      acts?.append(...links);
      const name = domEl('span', 'j-hi', ex.title || ex.id);
      if (ex.summary) Object.assign(name.dataset, { tipTitle: ex.title, tipTag: status, tip: ex.summary });
      td(`j-e-st ${tone}`, status);
      td('j-c-main', name, meta, acts);
      td('j-plus', ex.done || MISSING);
      td('j-todo', ex.remaining || MISSING);
      return tr;
    });
    host.replaceChildren(list.length
      ? table('j-exp', [
        ['STATUS', 'j-e-st', 'journal.exp_status'], ['EXPEDITION', 'j-c-main', 'journal.e.title'],
        ['✓ SHIPPED', 'j-plus', 'journal.e.done'], ['○ OPEN', 'j-todo', 'journal.e.left'],
      ], list)
      : domEl('div', 'j-empty', 'No open expeditions match this filter.'));
  }
  $('exp-filters')?.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-exp-filter]');
    if (!btn) return;
    expFilter = btn.dataset.expFilter;
    renderExpeditions();
  });

  /** The entry that records exactly this step of a metric, within half a day of it, or else only the commit. */
  function causeOf(point, key, delta) {
    const far = (m) => Math.abs(Date.parse(m.date_utc) - Date.parse(point.date_utc));
    const entry = milestones.filter((m) => m.deltas?.[key] === delta && far(m) < DAY / 2).sort((a, b) => far(a) - far(b))[0];
    return entry ? button('j-mod-chip', entry.title, () => openEntry(entry.id)) : commit('PhysProof', String(point.physproof_sha || '').slice(0, 7));
  }

  /** Everything that takes a figure from the matrix, the history or the trust audit. */
  function renderFigures(activeRows = rows) {
    renderBrief(activeRows);
    renderFrontier(activeRows);
    renderEbMatrix();
    renderCellDetail();
    renderVerticalThreads();
  }

  renderFigures();
  mountTimeline();
  renderMigrations();
  renderLog();
  renderExpeditions();
  renderHistoryCurves($('history-host'), historyDoc, { wasm: journalWasm, causeOf });
  renderAudit();
  renderAreaCoverage(rows);

  // The newest [DISPATCH] lines of the live log join the table once they arrive.
  if (typeof fetch === 'function') {
    fetch('/?log=live&room=main&kind=dispatch&limit=12')
      .then((r) => (r.ok ? r.json() : null))
      .then((doc) => {
        if (!doc) return;
        const evs = Array.isArray(doc.events) ? doc.events : [];
        liveDispatches = evs.map(parseLiveDispatchLine).filter(Boolean).reverse();
        renderLog();
      })
      .catch(() => {});
  }

  /** A file that could not be read is asked for again when the view reopens. */
  async function reloadMissing() {
    if (historyDoc && socDoc && metaDoc) return;
    [historyDoc, socDoc, metaDoc] = await Promise.all([
      historyDoc || fetchJson('/history.json', '/data/history.json'),
      socDoc || fetchJson('/soc.json', '/data/soc.json'),
      metaDoc || fetchJson('/meta.json', '/data/meta.json'),
    ]);
    ebData = computeLiveEbMatrix(chronicleDoc, socDoc, rows, journalWasm);
    autoDispatches = deriveAutoDispatches(chronicleDoc, historyDoc);
    renderFigures();
    renderLog();
    renderHistoryCurves($('history-host'), historyDoc, { wasm: journalWasm, causeOf });
  }
  window.addEventListener('ppl:view-change', (ev) => {
    if (ev.detail?.view === 'journal') reloadMissing();
  });

  return {
    chronicleDoc,
    /** Opens an entry. False if this journal doesn't have it. */
    focusMilestone(msId = milestones[0]?.id) {
      return Boolean(msId) && openEntry(msId);
    },
    sayMissing(msId) {
      $('missing')?.remove();
      const note = domEl('div', 'j-empty', `There is no entry “${String(msId).slice(0, 80)}” here. A new entry can take five minutes to arrive.`);
      note.id = 'journal-missing';
      note.setAttribute('role', 'status');
      showPart('journal-milestones');
      logHostEl?.before(note);
      note.scrollIntoView({ block: 'center' });
    },
    focusSection(sectionId) {
      jumpToSection(sectionId);
    },
    refreshSoc(nextSocDoc, nextRows) {
      const effRows = nextRows || rows;
      socDoc = nextSocDoc || socDoc;
      ebData = computeLiveEbMatrix(chronicleDoc, socDoc, effRows, journalWasm);
      renderFigures(effRows);
      renderAreaCoverage(effRows);
    },
  };
}
