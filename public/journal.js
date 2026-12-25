// PhysProof Live — Lazy-Loaded Epistemic Chronicle (#journal), 4x5 E x B Verification Frontier Matrix,
// Auto-Appended Epistemic Health Curves (/history.json) & Vertical L6 -> L0 Full-Stack Proof Threads.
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

const DEBT_SERIES = [
  { key: 'live_axioms', label: 'Project Axioms', cls: 'jh-s-ax', dotCls: 'jh-d-ax' },
  { key: 'vendored_axioms', label: 'Vendored Axioms', cls: 'jh-s-coral', dotCls: 'jh-d-coral' },
  { key: 'native_decide', label: 'native_decide (!ND)', cls: 'jh-s-sorry', dotCls: 'jh-d-sorry' },
  { key: 'unused_physics_hyp', label: 'unusedPhysicsHyp', cls: 'jh-s-pillar', dotCls: 'jh-d-pillar' },
  { key: 'val_404_dois', label: 'Validation 404 DOIs', cls: 'jh-s-live', dotCls: 'jh-d-live' },
];

const GROUNDING_SERIES = [
  { key: 'wasm_proofs', label: 'Wasm Proofs', cls: 'jh-s-live', dotCls: 'jh-d-live' },
  { key: 'e3_modules', label: 'E3 Modules', cls: 'jh-s-pure', dotCls: 'jh-d-pure' },
  { key: 'e3_witnesses', label: 'E3 Witnesses', cls: 'jh-s-teal', dotCls: 'jh-d-teal' },
  { key: 'b3_edges', label: 'B3 Silicon Edges', cls: 'jh-s-gold', dotCls: 'jh-d-gold' },
  { key: 'whole_headlines', label: 'whole Headlines', cls: 'jh-s-crown', dotCls: 'jh-d-crown' },
  { key: 'deep_dossiers', label: 'Deep Dossiers', cls: 'jh-s-pillar', dotCls: 'jh-d-pillar' },
];

let _receiptModPromise = null;
function loadReceiptCardMod() {
  if (!_receiptModPromise) {
    const v = (() => {
      try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; }
    })();
    _receiptModPromise = import(v ? `./receipt_card.js?v=${encodeURIComponent(v)}` : './receipt_card.js');
  }
  return _receiptModPromise;
}

export function estimateExpeditionProgress(ex) {
  if (typeof ex?.progress_pct === 'number' && Number.isFinite(ex.progress_pct)) {
    const pct = Math.max(0, Math.min(100, Math.round(ex.progress_pct)));
    return { pct, label: `${pct}%` };
  }
  if (typeof ex?.done_steps === 'number' && typeof ex?.total_steps === 'number' && ex.total_steps > 0) {
    const pct = Math.max(0, Math.min(100, Math.round((100 * ex.done_steps) / ex.total_steps)));
    return { pct, label: `${ex.done_steps}/${ex.total_steps} (${pct}%)` };
  }
  // Heuristic from structured shipped/open clauses (semicolon / comma / wave fractions)
  const doneStr = String(ex?.done || '');
  const remStr = String(ex?.remaining || '');
  const fracM = /\b(\d+)\s*\/\s*(\d+)\b/.exec(doneStr);
  if (fracM && Number(fracM[2]) > 0 && Number(fracM[1]) <= Number(fracM[2])) {
    const d = Number(fracM[1]);
    const t = Number(fracM[2]);
    const pct = Math.round((100 * d) / t);
    return { pct, label: `${d}/${t} (${pct}%)` };
  }
  const countItems = (s) => s.split(/[;•+]|,\s+(?=[A-Z0-9#])/).map((x) => x.trim()).filter((x) => x.length > 3).length;
  const dCnt = countItems(doneStr);
  const rCnt = countItems(remStr);
  if (dCnt + rCnt > 0) {
    const pct = Math.round((100 * dCnt) / (dCnt + rCnt));
    return { pct, label: `${pct}% (${dCnt} shipped · ${rCnt} open)` };
  }
  return { pct: undefined, label: MISSING };
}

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

function heatLevelClass(count, isCrown) {
  if (isCrown && count > 0) return 'eb-cell eb-cell-crown';
  if (!(count > 0)) return 'eb-cell eb-lv-0';
  if (count <= 3) return 'eb-cell eb-lv-1';
  if (count <= 20) return 'eb-cell eb-lv-2';
  if (count <= 150) return 'eb-cell eb-lv-3';
  return 'eb-cell eb-lv-4';
}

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

function migrationToneClass(mig) {
  if (mig.to_e === 'E3' && mig.to_b === 'B3') return 'eb-mig-dual';
  if (mig.to_b === 'B3' && mig.from_b !== 'B3') return 'eb-mig-b3';
  if (mig.to_e === 'E3' && mig.from_e !== 'E3') return 'eb-mig-e3';
  return 'eb-mig-cyan';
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

/**
 * Render strict-CSP inline SVG multi-series Epistemic Health Curves (Trust Debt Burn-Down +
 * Physical & Empirical Grounding Climb) with interactive hover crosshairs.
 * Reusable in both `#journal` and `#telemetry`.
 */
export function renderHistoryCurves(containerEl, historyDoc, { compact = false, wasm = null } = {}) {
  if (!containerEl) return;
  const points = Array.isArray(historyDoc?.points) ? historyDoc.points : [];
  if (!points.length) {
    const why = historyDoc ? 'No epistemic history snapshots published yet.' : 'Failed to load /history.json.';
    containerEl.replaceChildren(domEl('div', 'j-empty', why));
    return;
  }

  const w = getSyncJournalWasm(wasm);
  const hasCurveWasm = Boolean(
    w &&
    typeof w.exports.normalize_curve_points === 'function' &&
    typeof w.exports.scratch_ptr === 'function' &&
    typeof w.exports.scratch_out_ptr === 'function' &&
    points.length <= 2048
  );

  const grid = domEl('div', compact ? 'jh-grid jh-grid-compact' : 'jh-grid');

  function buildPanel({ title, subtitle, badge, badgeCls, series, tipKey }) {
    const card = domEl('div', 'jh-card');
    const hdr = domEl('div', 'jh-card-hdr');
    if (tipKey) hdr.dataset.tipKey = tipKey;
    const left = domEl('div', 'jh-card-title-wrap');
    left.append(domEl('span', 'jh-card-title', title), domEl('span', 'jh-card-sub', subtitle));
    hdr.append(left, domEl('span', `pill ${badgeCls}`, badge));

    const readout = domEl('div', 'jh-readout');
    readout.dataset.tipKey = 'journal.curve_readout';
    const svgWrap = domEl('div', 'jh-svg-wrap');
    const legend = domEl('div', 'jh-legend');

    const W = 580;
    const H = compact ? 182 : 212;
    const padL = 36;
    const padR = 22;
    const padT = 18;
    const padB = 44;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const n = points.length;
    const xFor = (idx) => (n <= 1 ? padL + plotW * 0.5 : padL + (plotW * idx) / (n - 1));

    const svg = svgEl('svg', {
      class: 'jh-svg',
      viewBox: `0 0 ${W} ${H}`,
      role: 'img',
      'aria-label': title,
    });

    // Horizontal subtle OLED gridlines (0%, 50%, 100% of each series peak)
    for (const [frac, lbl] of [[0, '0%'], [0.5, '50%'], [1, '100%']]) {
      const gy = (padT + plotH * (1 - frac)).toFixed(1);
      svg.appendChild(svgEl('line', { x1: padL, y1: gy, x2: W - padR, y2: gy, class: 'jh-gridline' }));
      const yt = svgEl('text', { x: padL - 6, y: Number(gy) + 3, 'text-anchor': 'end', class: 'jh-axis-lbl' });
      yt.textContent = lbl;
      svg.appendChild(yt);
    }

    // X-axis milestone labels (angled cleanly to prevent overlap across dense histories)
    const labelStep = n > 10 ? Math.ceil(n / 8) : 1;
    for (let i = 0; i < n; i++) {
      const x = xFor(i).toFixed(1);
      svg.appendChild(svgEl('line', { x1: x, y1: padT, x2: x, y2: padT + plotH, class: 'jh-vtick' }));
      if (i % labelStep === 0 || i === n - 1) {
        const ly = padT + plotH + 14;
        const xt = svgEl('text', {
          x,
          y: ly,
          'text-anchor': n > 5 ? 'end' : 'middle',
          transform: n > 5 ? `rotate(-26 ${x} ${ly})` : null,
          class: 'jh-axis-lbl',
        });
        xt.textContent = String(points[i].label || points[i].id || `#${i + 1}`).slice(0, 14);
        svg.appendChild(xt);
      }
    }

    // Series polylines & delta-sized dots (normalized in Rust Wasm `normalize_curve_points` when loaded)
    const dotsByIndex = Array.from({ length: n }, () => []);
    const seriesNodes = new Map(); // key -> SVGElement[]
    const valsPtr = hasCurveWasm ? w.exports.scratch_ptr() : 0;
    const outPtr = hasCurveWasm ? w.exports.scratch_out_ptr() : 0;
    const valsF32 = hasCurveWasm ? new Float32Array(w.memory.buffer, valsPtr, n) : null;
    const outF32 = hasCurveWasm ? new Float32Array(w.memory.buffer, outPtr, n * 2) : null;

    for (const s of series) {
      const sEls = [];
      seriesNodes.set(s.key, sEls);
      // Compute per-point step deltas so dot diameter encodes change magnitude (#21)
      let maxAbsDelta = 1;
      const stepDeltas = new Array(n).fill(0);
      let prevKnown = null;
      for (let i = 0; i < n; i++) {
        const v = points[i].metrics?.[s.key];
        if (typeof v === 'number' && Number.isFinite(v)) {
          if (prevKnown !== null) {
            const d = Math.abs(v - prevKnown);
            stepDeltas[i] = d;
            if (d > maxAbsDelta) maxAbsDelta = d;
          }
          prevKnown = v;
        }
      }
      const segs = [];
      let curSeg = [];
      if (hasCurveWasm) {
        for (let i = 0; i < n; i++) {
          const v = points[i].metrics?.[s.key];
          valsF32[i] = typeof v === 'number' && Number.isFinite(v) ? v : -1.0;
        }
        w.exports.normalize_curve_points(valsPtr, n, plotW, plotH, padL, padT, outPtr);
        for (let i = 0; i < n; i++) {
          const px = outF32[i * 2];
          const py = outF32[i * 2 + 1];
          if (py >= 0) {
            curSeg.push([px, py, i]);
          } else if (curSeg.length) {
            segs.push(curSeg);
            curSeg = [];
          }
        }
      } else {
        let mx = 1;
        for (const pt of points) {
          const v = pt.metrics?.[s.key];
          if (typeof v === 'number' && v > mx) mx = v;
        }
        for (let i = 0; i < n; i++) {
          const v = points[i].metrics?.[s.key];
          if (typeof v === 'number') {
            const frac = Math.max(0, Math.min(1, v / mx));
            curSeg.push([xFor(i), padT + plotH * (1 - frac), i]);
          } else if (curSeg.length) {
            segs.push(curSeg);
            curSeg = [];
          }
        }
      }
      if (curSeg.length) segs.push(curSeg);

      for (const seg of segs) {
        if (seg.length >= 2) {
          const d = seg.map(([x, y], k) => `${k === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
          const pathNode = svgEl('path', { d, class: `jh-line ${s.cls}` });
          svg.appendChild(pathNode);
          sEls.push(pathNode);
        }
        for (const [x, y, idx] of seg) {
          const baseR = +(2.5 + Math.sqrt(stepDeltas[idx] / maxAbsDelta) * 3.1).toFixed(2);
          const dot = svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: baseR, class: `jh-dot ${s.dotCls}` });
          dot.dataset.baseR = String(baseR);
          svg.appendChild(dot);
          dotsByIndex[idx].push(dot);
          sEls.push(dot);
        }
      }
    }

    // Vertical interactive crosshair line
    const crosshair = svgEl('line', {
      x1: xFor(n - 1).toFixed(1),
      y1: padT,
      x2: xFor(n - 1).toFixed(1),
      y2: padT + plotH,
      class: 'jh-crosshair',
    });
    svg.appendChild(crosshair);

    let isolatedKey = null;
    const legBtns = new Map();
    function applySeriesIsolation() {
      for (const [k, els] of seriesNodes.entries()) {
        const dim = isolatedKey !== null && isolatedKey !== k;
        for (const elNode of els) elNode.classList.toggle('is-dim', dim);
      }
      for (const [k, b] of legBtns.entries()) {
        b.classList.toggle('is-isolated', isolatedKey === k);
        b.classList.toggle('is-dim', isolatedKey !== null && isolatedKey !== k);
      }
    }

    // Interactive column hit bands (strict CSP: zero inline styles)
    let activeIdx = n - 1;
    function selectPoint(idx) {
      activeIdx = Math.max(0, Math.min(n - 1, idx));
      const pt = points[activeIdx];
      const prevPt = activeIdx > 0 ? points[activeIdx - 1] : null;
      const cx = xFor(activeIdx).toFixed(1);
      crosshair.setAttribute('x1', cx);
      crosshair.setAttribute('x2', cx);
      for (let i = 0; i < n; i++) {
        for (const dot of dotsByIndex[i]) {
          const br = parseFloat(dot.dataset.baseR || '3.0');
          dot.setAttribute('r', (i === activeIdx ? br + 1.5 : br).toFixed(2));
        }
      }
      const shaShort = String(pt.physproof_sha || '').slice(0, 8);
      const sysShort = pt.system_sha ? ` · sys ${String(pt.system_sha).slice(0, 7)}` : '';
      const hdrSpan = domEl('span', 'jh-ro-head', `${pt.label} · ${fmtShortDate(pt.date_utc)} · ${shaShort}${sysShort}`);
      const valsWrap = domEl('span', 'jh-ro-vals');
      for (const s of series) {
        const v = pt.metrics?.[s.key];
        const pv = prevPt?.metrics?.[s.key];
        let deltaStr = '';
        if (typeof v === 'number' && typeof pv === 'number' && v !== pv) {
          deltaStr = ` (${v > pv ? '+' : ''}${fmtNum(v - pv)})`;
        }
        const chip = domEl('span', `jh-ro-chip ${s.cls}`);
        chip.textContent = `${s.label}: ${fmtNum(v)}${deltaStr}`;
        valsWrap.appendChild(chip);
      }
      readout.replaceChildren(hdrSpan, valsWrap);
    }

    const colW = n > 1 ? plotW / (n - 1) : plotW;
    for (let i = 0; i < n; i++) {
      const rx = Math.max(padL, xFor(i) - colW * 0.5);
      const rw = i === 0 || i === n - 1 ? colW * 0.5 : colW;
      const hit = svgEl('rect', {
        x: rx.toFixed(1),
        y: padT,
        width: Math.max(12, rw).toFixed(1),
        height: plotH + 28,
        class: 'jh-hit',
        tabindex: '0',
        role: 'button',
        'data-tip-key': 'journal.curve_point',
        'aria-label': `Inspect ${points[i].label} metrics`,
      });
      hit.addEventListener('pointerenter', () => selectPoint(i));
      hit.addEventListener('focus', () => selectPoint(i));
      hit.addEventListener('click', () => selectPoint(i));
      svg.appendChild(hit);
    }

    // Clickable Series legend (click to isolate a single curve cleanly, #21)
    for (const s of series) {
      let firstVal = null;
      let lastVal = null;
      for (const pt of points) {
        const v = pt.metrics?.[s.key];
        if (typeof v === 'number') {
          if (firstVal === null) firstVal = v;
          lastVal = v;
        }
      }
      const item = domEl('button', 'jh-leg-item');
      item.type = 'button';
      const sw = domEl('span', `jh-leg-swatch ${s.dotCls}`);
      const lbl = domEl('span', 'jh-leg-lbl', s.label);
      const traj = domEl('span', 'jh-leg-traj', `${fmtNum(firstVal)} → ${fmtNum(lastVal)}`);
      item.append(sw, lbl, traj);
      item.addEventListener('click', () => {
        isolatedKey = isolatedKey === s.key ? null : s.key;
        applySeriesIsolation();
      });
      legBtns.set(s.key, item);
      legend.appendChild(item);
    }

    selectPoint(n - 1);
    svgWrap.appendChild(svg);
    card.append(hdr, readout, svgWrap, legend);
    return card;
  }

  grid.append(
    buildPanel({
      title: 'TRUST DEBT BURN-DOWN',
      subtitle: 'Normalized % of peak · hover any milestone for exact commit counts',
      badge: '↓ RATCHET',
      badgeCls: 'c-pure',
      series: DEBT_SERIES,
      tipKey: 'journal.curve_debt',
    }),
    buildPanel({
      title: 'PHYSICAL & EMPIRICAL GROUNDING CLIMB',
      subtitle: 'Normalized % of peak · E3 kernel discharge, B3 silicon & whole headlines',
      badge: '↑ FRONTIER',
      badgeCls: 'c-live',
      series: GROUNDING_SERIES,
      tipKey: 'journal.curve_grounding',
    })
  );

  containerEl.replaceChildren(grid);
}

// An entry can also record something that had already reached main.
const catchTally = (list, label) => {
  const late = list.filter((c) => c.caught_before_merge === false).length;
  return `${list.length - late} ${label}${late ? ` · ${late} FOUND ON MAIN` : ''}`;
};

/**
 * Mount the lazy-loaded Epistemic Chronicle (#journal) cockpit.
 */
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
    onOpenLive = null,
  } = opts;

  const statusEl = rootEl.querySelector('#journal-status');
  const shellEl = rootEl.querySelector('.j-shell');
  const briefHostEl = rootEl.querySelector('#journal-brief-host');
  const dispatchesHostEl = rootEl.querySelector('#journal-dispatches-host');
  const dispatchesPillEl = rootEl.querySelector('#journal-dispatches-pill');
  const expeditionsHostEl = rootEl.querySelector('#journal-expeditions-host');
  const expeditionsPillEl = rootEl.querySelector('#journal-expeditions-pill');
  const expFiltersEl = rootEl.querySelector('#journal-exp-filters');
  const frontierHostEl = rootEl.querySelector('#journal-frontier-host');
  const frontierPillEl = rootEl.querySelector('#journal-frontier-pill');
  const catchesHostEl = rootEl.querySelector('#journal-catches-host');
  const catchesPillEl = rootEl.querySelector('#journal-catches-pill');
  const ebHostEl = rootEl.querySelector('#journal-eb-host');
  const ebGuideEl = rootEl.querySelector('#journal-eb-guide');
  const ebDetailEl = rootEl.querySelector('#journal-eb-detail');
  const ebSwEl = rootEl.querySelector('#journal-eb-milestones');
  const historyHostEl = rootEl.querySelector('#journal-history-host');
  const threadsHostEl = rootEl.querySelector('#journal-threads-host');
  const milestonesHostEl = rootEl.querySelector('#journal-milestones-host');
  const areasHostEl = rootEl.querySelector('#journal-areas-host');
  const areasPillEl = rootEl.querySelector('#journal-areas-pill');
  const threadsPillEl = rootEl.querySelector('#journal-threads-pill');

  if (statusEl) statusEl.textContent = 'LOADING CHRONICLE…';

  const fetchJson = (primary, fallback) =>
    fetch(primary)
      .then((r) => (r.ok ? r : fetch(fallback)))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

  const [chronicleDoc, firstHistory, firstSoc, firstMeta, journalWasm, vizKit, firstExhibits] = await Promise.all([
    chroniclePromise || fetchJson('/chronicle.json', '/data/chronicle.json'),
    historyPromise || fetchJson('/history.json', '/data/history.json'),
    socDocPromise || fetchJson('/soc.json', '/data/soc.json'),
    fetchJson('/meta.json', '/data/meta.json'),
    ensureJournalWasm(wasm),
    import(assetUrl('./viz_kit.js')).catch(() => null),
    fetchJson('/exhibits.json', '/data/exhibits.json'),
  ]);
  let historyDoc = firstHistory;
  let socDoc = firstSoc;
  let metaDoc = firstMeta;

  if (vizKit) {
    const hdrIcons = [
      ['#journal-dispatches', 'dispatch'],
      ['#journal-expeditions', 'expedition'],
      ['#journal-frontier', 'frontier'],
      ['#journal-threads', 'thread'],
      ['#journal-eb-matrix', 'matrix'],
      ['#journal-history', 'history'],
      ['#journal-catches', 'audit'],
      ['#journal-milestones', 'milestone'],
      ['#journal-areas', 'areas'],
    ];
    for (const [sel, icon] of hdrIcons) {
      vizKit.decorateHeader(rootEl.querySelector(`${sel} > .tel-sec-hdr`), icon);
    }
  }

  if (!chronicleDoc || !Array.isArray(chronicleDoc.milestones)) {
    if (statusEl) statusEl.textContent = 'CHRONICLE UNAVAILABLE';
    if (milestonesHostEl) {
      milestonesHostEl.replaceChildren(domEl('div', 'j-empty', 'Failed to load /chronicle.json.'));
    }
    return null;
  }

  const milestones = chronicleDoc.milestones;
  const openExpeditions = Array.isArray(chronicleDoc.open_expeditions) ? chronicleDoc.open_expeditions : null;
  const threads = Array.isArray(chronicleDoc.vertical_threads) ? chronicleDoc.vertical_threads : null;
  let activeMilestoneId = milestones[0]?.id || '';
  let activeExpFilter = 'all';
  let selectedCellKey = 'E3:B3';
  let ebData = computeLiveEbMatrix(chronicleDoc, socDoc, rows, journalWasm);
  let liveDispatches = null; // until the live log has been read
  let autoDispatches = deriveAutoDispatches(chronicleDoc, historyDoc);

  /** Escape hatches in both Lean repositories, as counted by the trust audit in /meta.json. */
  const escapeHatches = () => {
    const { physproof, system } = metaDoc?.trust_surface ?? {};
    return sumOf([physproof, system?.scanned ? system : undefined], (part) => part?.forbidden_total);
  };
  /** One metric over the snapshots of /history.json. */
  const seriesOf = (key) =>
    (Array.isArray(historyDoc?.points) ? historyDoc.points : []).map((p) => p?.metrics?.[key]).filter(Number.isFinite);

  // Floating jump-to-top button inside #journal-view when scrolled down
  if (shellEl && !rootEl.querySelector('.j-top-fab')) {
    const topFab = domEl('button', 'j-top-fab', '↑ TOP');
    topFab.type = 'button';
    topFab.dataset.tipKey = 'journal.top_fab';
    topFab.setAttribute('aria-label', 'Jump back to top of Journal');
    topFab.addEventListener('click', () => {
      const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
      if (typeof shellEl.scrollTo === 'function') {
        shellEl.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      } else {
        shellEl.scrollTop = 0;
      }
    });
    shellEl.addEventListener('scroll', () => {
      topFab.classList.toggle('is-shown', shellEl.scrollTop > 180);
    }, { passive: true });
    rootEl.appendChild(topFab);
  }

  function jumpToSection(secId) {
    const tgt = rootEl.querySelector(`#${secId}`);
    if (tgt) tgt.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const anchorBarEl = rootEl.querySelector('#journal-anchors');
    if (anchorBarEl) {
      for (const b of anchorBarEl.querySelectorAll('[data-j-jump]')) {
        b.classList.toggle('active', b.dataset.jJump === secId);
      }
    }
  }

  const headM = chronicleDoc.head?.metrics || milestones[0]?.metrics || {};
  function renderStatus() {
    if (threadsPillEl) threadsPillEl.textContent = `${fig(threads?.length)} THREADS · ${fig(escapeHatches())} ESCAPE HATCHES`;
    if (!statusEl) return;
    const shaShort = String(chronicleDoc.head?.physproof_sha || milestones[0]?.commits?.physproof || MISSING).slice(0, 8);
    statusEl.textContent = `HEAD ${shaShort} · ${fig(headM.dual_b3_e3)} DUAL B3+E3 · ${fig(headM.e3_modules)} E3 · ${fig(headM.b3_edges)} B3 · ${fig(escapeHatches())} ESCAPE HATCHES`;
  }

  // Quick anchor navigation strip inside #journal
  const anchorBar = rootEl.querySelector('#journal-anchors');
  if (anchorBar && !anchorBar.dataset.wired) {
    anchorBar.dataset.wired = '1';
    anchorBar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-j-jump]');
      if (!btn) return;
      for (const b of anchorBar.querySelectorAll('[data-j-jump]')) {
        b.classList.toggle('active', b === btn);
      }
      const tgt = rootEl.querySelector(`#${btn.dataset.jJump}`);
      if (tgt) tgt.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function activeMilestone() {
    return milestones.find((m) => m.id === activeMilestoneId) || milestones[0];
  }

  function renderCellDetail() {
    if (!ebDetailEl) return;
    const [e, b] = selectedCellKey.split(':');
    const mods = ebData.cellMods[selectedCellKey] || [];
    const cnt = ebData.counts[e]?.[b];
    const isCrown = e === 'E3' && b === 'B3';

    const hdr = domEl('div', 'j-cell-hdr');
    const left = domEl('div', 'j-cell-title-wrap');
    const cellPill = domEl('span', isCrown ? 'pill j-pill-crown' : 'pill c-live', `${e} × ${b}`);
    cellPill.dataset.tipKey = 'journal.cell_hdr';
    left.append(
      cellPill,
      domEl(
        'span',
        'j-cell-desc',
        isCrown
          ? `DOUBLE-GROUNDED CROWN · ${fig(cnt)} modules proved down to silicon RTL AND empirical lab witnesses`
          : `${E_LABELS[e] || e} × ${B_LABELS[b] || b} · ${fmtNum(cnt)} modules`
      )
    );

    const acts = domEl('div', 'j-cell-acts');
    if (cnt > 0 && onFilterIndexModules) {
      const idxBtn = domEl('button', 'btn btn-xs', `FILTER IN #INDEX (${fmtNum(cnt)})`);
      idxBtn.type = 'button';
      idxBtn.addEventListener('click', () => onFilterIndexModules(mods, `${e} × ${b}`));
      acts.appendChild(idxBtn);
    }
    if (cnt > 0 && onIsolateGraphModules) {
      const grBtn = domEl('button', 'btn btn-xs btn-verify', `ISOLATE IN #GRAPH (${fmtNum(cnt)})`);
      grBtn.type = 'button';
      grBtn.addEventListener('click', () => onIsolateGraphModules(mods, `${e} × ${b} (${cnt})`));
      acts.appendChild(grBtn);
    }
    hdr.append(left, acts);

    const chips = domEl('div', 'j-mod-chips');
    if (mods.length === 0) {
      chips.appendChild(domEl('span', 'j-muted', `${fig(cnt)} modules currently in this verification cell.`));
    } else {
      const limit = 18;
      for (const m of mods.slice(0, limit)) {
        const chip = domEl('button', isCrown ? 'j-mod-chip j-chip-crown' : 'j-mod-chip', shortMod(m));
        chip.type = 'button';
        chip.dataset.leanMod = m;
        chip.addEventListener('click', () => onOpenModuleDossier?.(m));
        chips.appendChild(chip);
      }
      if (mods.length > limit) {
        chips.appendChild(domEl('span', 'j-muted', `+${fmtNum(mods.length - limit)} more (use FILTER IN #INDEX or ISOLATE IN #GRAPH)`));
      }
    }

    ebDetailEl.replaceChildren(hdr, chips);
  }

  function renderEbMatrix() {
    if (!ebHostEl) return;
    const ms = activeMilestone();
    const migs = ms?.eb_migrations || [];

    // Sync milestone selector buttons above matrix
    if (ebSwEl) {
      const frag = document.createDocumentFragment();
      for (const m of milestones) {
        const b = domEl('button', m.id === activeMilestoneId ? 'fbtn active' : 'fbtn', m.short_label);
        b.type = 'button';
        b.dataset.msId = m.id;
        b.dataset.tipKey = 'journal.ms_switch';
        b.dataset.tipLive = `${m.short_label}: ${m.title}`;
        b.addEventListener('click', () => setActiveMilestone(m.id, false));
        frag.appendChild(b);
      }
      ebSwEl.replaceChildren(frag);
    }

    const W = 760;
    const H = 316;
    const padL = 128;
    const padR = 78;
    const padT = 30;
    const padB = 42;
    const cols = B_COLS_LEFT_RIGHT.length;
    const rowsN = E_ROWS_TOP_DOWN.length;
    const gap = 6;
    const cellW = (W - padL - padR - gap * (cols - 1)) / cols;
    const cellH = (H - padT - padB - gap * (rowsN - 1)) / rowsN;

    const cellRect = (e, b) => {
      const ri = E_ROWS_TOP_DOWN.indexOf(e);
      const ci = B_COLS_LEFT_RIGHT.indexOf(b);
      const x = padL + ci * (cellW + gap);
      const y = padT + ri * (cellH + gap);
      return { x, y, cx: x + cellW * 0.5, cy: y + cellH * 0.5 };
    };

    const svg = svgEl('svg', {
      class: 'j-eb-svg',
      viewBox: `0 0 ${W} ${H}`,
      role: 'img',
      'aria-label': '4 by 5 E times B Verification Frontier Matrix',
    });

    // Arrowhead markers per semantic migration tone
    const defs = svgEl('defs');
    for (const [id, cls] of [
      ['eb-arr-dual', 'eb-arr-fill-dual'],
      ['eb-arr-b3', 'eb-arr-fill-b3'],
      ['eb-arr-e3', 'eb-arr-fill-e3'],
      ['eb-arr-cyan', 'eb-arr-fill-cyan'],
    ]) {
      const mk = svgEl('marker', {
        id,
        viewBox: '0 0 10 10',
        refX: '8',
        refY: '5',
        markerWidth: '6',
        markerHeight: '6',
        orient: 'auto-start-reverse',
      });
      mk.appendChild(svgEl('path', { d: 'M 0 1 L 9 5 L 0 9 z', class: cls }));
      defs.appendChild(mk);
    }
    svg.appendChild(defs);

    // Axis corner title
    const axisTop = svgEl('text', { x: padL + (cols * cellW + (cols - 1) * gap) * 0.5, y: 15, 'text-anchor': 'middle', class: 'j-eb-axis-title' });
    axisTop.textContent = 'HARDWARE / ISA BRIDGE GROUNDING (B0 → B3) · CLICK ANY CELL TO DRILL DOWN';
    svg.appendChild(axisTop);

    // Row labels (E3 top -> E0 bottom) + Row Totals on right
    for (let ri = 0; ri < rowsN; ri++) {
      const e = E_ROWS_TOP_DOWN[ri];
      const yMid = padT + ri * (cellH + gap) + cellH * 0.5;
      const rl = svgEl('text', {
        x: padL - 10,
        y: (yMid + 3).toFixed(1),
        'text-anchor': 'end',
        class: e === 'E3' ? 'j-eb-row-lbl j-eb-lbl-e3' : 'j-eb-row-lbl',
      });
      rl.textContent = E_LABELS[e];
      svg.appendChild(rl);

      const rt = svgEl('text', {
        x: W - padR + 10,
        y: (yMid + 3).toFixed(1),
        'text-anchor': 'start',
        class: e === 'E3' ? 'j-eb-tot-lbl j-eb-lbl-e3' : 'j-eb-tot-lbl',
      });
      rt.textContent = `Σ ${fmtNum(ebData.rowTotals[e])}`;
      svg.appendChild(rt);
    }

    // Column labels + totals along bottom
    for (let ci = 0; ci < cols; ci++) {
      const b = B_COLS_LEFT_RIGHT[ci];
      const xMid = padL + ci * (cellW + gap) + cellW * 0.5;
      const cl = svgEl('text', {
        x: xMid.toFixed(1),
        y: (H - 22).toFixed(1),
        'text-anchor': 'middle',
        class: b === 'B3' ? 'j-eb-col-lbl j-eb-lbl-b3' : 'j-eb-col-lbl',
      });
      cl.textContent = B_LABELS[b];
      svg.appendChild(cl);

      const ct = svgEl('text', {
        x: xMid.toFixed(1),
        y: (H - 7).toFixed(1),
        'text-anchor': 'middle',
        class: b === 'B3' ? 'j-eb-tot-lbl j-eb-lbl-b3' : 'j-eb-tot-lbl',
      });
      ct.textContent = `Σ ${fmtNum(ebData.colTotals[b])}`;
      svg.appendChild(ct);
    }

    // 4x5 Matrix Cells
    for (const e of E_ROWS_TOP_DOWN) {
      for (const b of B_COLS_LEFT_RIGHT) {
        const key = `${e}:${b}`;
        const cnt = ebData.counts[e]?.[b];
        const isCrown = e === 'E3' && b === 'B3';
        const isSel = selectedCellKey === key;
        const pos = cellRect(e, b);
        const g = svgEl('g', {
          class: `eb-cell-g${isSel ? ' is-selected' : ''}`,
          role: 'button',
          tabindex: '0',
          'data-cell': key,
          'aria-label': `Cell ${e} by ${b}: ${fig(cnt)} modules`,
        });

        g.appendChild(svgEl('rect', {
          x: pos.x.toFixed(1),
          y: pos.y.toFixed(1),
          width: cellW.toFixed(1),
          height: cellH.toFixed(1),
          rx: 2,
          class: heatLevelClass(cnt, isCrown),
        }));

        if (isCrown) {
          g.appendChild(svgEl('rect', {
            x: (pos.x + 2.5).toFixed(1),
            y: (pos.y + 2.5).toFixed(1),
            width: (cellW - 5).toFixed(1),
            height: (cellH - 5).toFixed(1),
            rx: 1,
            class: 'eb-crown-inner',
          }));
        }

        const numTxt = svgEl('text', {
          x: pos.cx.toFixed(1),
          y: (pos.cy + (isCrown ? 1 : 3)).toFixed(1),
          'text-anchor': 'middle',
          class: isCrown ? 'eb-cell-num eb-num-crown' : cnt > 0 ? 'eb-cell-num' : 'eb-cell-num eb-num-zero',
        });
        numTxt.textContent = fmtNum(cnt);
        g.appendChild(numTxt);

        const subTxt = svgEl('text', {
          x: pos.cx.toFixed(1),
          y: (pos.y + cellH - 8).toFixed(1),
          'text-anchor': 'middle',
          class: isCrown ? 'eb-cell-sub eb-sub-crown' : 'eb-cell-sub',
        });
        subTxt.textContent = isCrown ? 'DUAL B3+E3' : `${e}×${b}`;
        g.appendChild(subTxt);

        const onPick = () => {
          selectedCellKey = key;
          renderEbMatrix();
          renderCellDetail();
        };
        g.addEventListener('click', onPick);
        g.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            onPick();
          }
        });
        svg.appendChild(g);
      }
    }

    // Active milestone migration vector arrows
    const migCallout = domEl('div', 'j-eb-mig-callout');
    const migList = domEl('div', 'j-eb-mig-pills');
    const arrowNodes = [];

    if (migs.length === 0) {
      migCallout.textContent = `${ms.short_label}: structural / trust-surface milestone (${fig(ms.eb_migrations?.length)} E×B cell coordinate migrations; select Phase 4, Phase 3, Phase 1.5, or Metadata v2 to inspect migration vectors).`;
    } else {
      migCallout.textContent = `${ms.short_label} Migration Vectors (${migs.length}): hover any arrow or pill to trace exact (E, B) promotions.`;
      // Pre-count overlapping (from->to) pairs so Rust Wasm Bezier router fans arrows cleanly around cell labels
      const pairTotals = new Map();
      for (const mig of migs) {
        const pKey = `${mig.from_e}:${mig.from_b}->${mig.to_e}:${mig.to_b}`;
        pairTotals.set(pKey, (pairTotals.get(pKey) || 0) + 1);
      }
      const hasBezierWasm = Boolean(
        journalWasm &&
        typeof journalWasm.exports.compute_eb_bezier === 'function' &&
        typeof journalWasm.exports.scratch_out_ptr === 'function'
      );
      const bezOutPtr = hasBezierWasm ? journalWasm.exports.scratch_out_ptr() : 0;
      const bezOut = hasBezierWasm ? new Float32Array(journalWasm.memory.buffer, bezOutPtr, 6) : null;

      const pairCount = new Map();
      for (let i = 0; i < migs.length; i++) {
        const mig = migs[i];
        const pKey = `${mig.from_e}:${mig.from_b}->${mig.to_e}:${mig.to_b}`;
        const slot = pairCount.get(pKey) || 0;
        pairCount.set(pKey, slot + 1);
        const groupTotal = pairTotals.get(pKey) || 1;

        const p0 = cellRect(mig.from_e, mig.from_b);
        const p1 = cellRect(mig.to_e, mig.to_b);
        let sx; let sy; let mx; let my; let ex; let ey;
        if (hasBezierWasm) {
          journalWasm.exports.compute_eb_bezier(p0.cx, p0.cy, p1.cx, p1.cy, slot, groupTotal, bezOutPtr);
          sx = bezOut[0];
          sy = bezOut[1];
          mx = bezOut[2];
          my = bezOut[3];
          ex = bezOut[4];
          ey = bezOut[5];
        } else {
          // Perimeter-gutter Bezier fallback identical to physproof.wasm::compute_eb_bezier
          const dx = p1.cx - p0.cx;
          const dy = p1.cy - p0.cy;
          const fan = slot - 0.5 * (groupTotal - 1);
          if (Math.abs(dy) < 4) {
            const dirX = dx >= 0 ? 1 : -1;
            sx = p0.cx + dirX * 28 + fan * 6;
            sy = p0.cy - 20;
            ex = p1.cx - dirX * 28 + fan * 6;
            ey = p1.cy - 20;
            mx = (sx + ex) * 0.5;
            my = Math.max(21, p0.cy - 34 - slot * 8);
          } else if (Math.abs(dx) < 4) {
            const dirY = dy >= 0 ? 1 : -1;
            const side = p0.cx > 560 ? -1 : 1;
            sx = p0.cx + side * (37 + fan * 5);
            sy = p0.cy + dirY * 19;
            ex = p1.cx + side * (37 + fan * 5);
            ey = p1.cy - dirY * 19;
            mx = sx + side * (18 + slot * 9);
            my = (sy + ey) * 0.5;
          } else {
            const len = Math.max(1, Math.hypot(dx, dy));
            let nx = -dy / len;
            let ny = dx / len;
            if (ny > 0) { nx = -nx; ny = -ny; }
            const dirX = dx >= 0 ? 1 : -1;
            const dirY = dy >= 0 ? 1 : -1;
            sx = p0.cx + dirX * 38 + nx * (fan * 8);
            sy = p0.cy + dirY * 18 + ny * (fan * 8);
            ex = p1.cx - dirX * 40 + nx * (fan * 8);
            ey = p1.cy - 16 + ny * (fan * 5);
            const bend = 28 + slot * 13;
            mx = (sx + ex) * 0.5 + nx * bend;
            my = Math.max(21, (sy + ey) * 0.5 + ny * bend);
          }
        }

        const toneCls = migrationToneClass(mig);
        const mkId =
          toneCls === 'eb-mig-dual'
            ? 'eb-arr-dual'
            : toneCls === 'eb-mig-b3'
              ? 'eb-arr-b3'
              : toneCls === 'eb-mig-e3'
                ? 'eb-arr-e3'
                : 'eb-arr-cyan';

        const pathEl = svgEl('path', {
          d: `M${sx.toFixed(1)},${sy.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}`,
          class: `eb-mig-arrow ${toneCls}`,
          'marker-end': `url(#${mkId})`,
        });
        svg.appendChild(pathEl);
        arrowNodes.push(pathEl);

        const pill = domEl(
          'button',
          `j-mig-pill ${toneCls}`,
          `${leafMod(mig.module)} (${mig.from_e},${mig.from_b})→(${mig.to_e},${mig.to_b})`
        );
        pill.type = 'button';
        const showHover = () => {
          migCallout.textContent = `${mig.module}: (${mig.from_e}, ${mig.from_b}) → (${mig.to_e}, ${mig.to_b}) — ${mig.note}`;
          for (let k = 0; k < arrowNodes.length; k++) {
            arrowNodes[k].classList.toggle('is-hot', k === i);
            arrowNodes[k].classList.toggle('is-dim', k !== i);
          }
        };
        const clearHover = () => {
          for (const a of arrowNodes) {
            a.classList.remove('is-hot', 'is-dim');
          }
        };
        pill.addEventListener('pointerenter', showHover);
        pill.addEventListener('focus', showHover);
        pill.addEventListener('pointerleave', clearHover);
        pill.addEventListener('blur', clearHover);
        pill.addEventListener('click', () => onOpenModuleDossier?.(mig.module));
        pathEl.addEventListener('pointerenter', showHover);
        pathEl.addEventListener('pointerleave', clearHover);
        pathEl.addEventListener('click', () => onOpenModuleDossier?.(mig.module));
        migList.appendChild(pill);
      }
    }

    ebHostEl.replaceChildren(svg, migCallout, migList);

    // Side Guide beside E x B Matrix (fills empty whitespace with clear axis reference + live snapshot KPIs, #18)
    if (ebGuideEl) {
      ebGuideEl.dataset.tipKey = 'journal.eb_guide';
      const gFrag = document.createDocumentFragment();
      gFrag.appendChild(domEl('div', 'j-guide-hdr', 'VERIFICATION AXIS GUIDE'));
      const kpiRow = domEl('div', 'j-guide-kpis');
      const addKpi = (k, v, cls) => {
        const b = domEl('div', 'j-guide-kpi');
        b.dataset.tipKey = 'journal.guide_kpi';
        b.append(domEl('span', 'k', k), domEl('span', `v ${cls}`, v));
        kpiRow.appendChild(b);
      };
      addKpi('DUAL B3+E3', fmtNum(ebData.dualMods?.length), 'j-d-crown');
      addKpi('E3 KERNEL', fmtNum(ebData.e3Total), 'c-pure');
      addKpi('B3 SILICON', fmtNum(ebData.b3Total), 'c-sorry');
      addKpi('TOTAL MODS', fmtNum(ebData.totalModules), '');
      gFrag.appendChild(kpiRow);

      const addAxisBlock = (heading, items) => {
        const sec = domEl('div', 'j-guide-sec');
        sec.appendChild(domEl('div', 'j-guide-sec-t', heading));
        for (const [code, desc] of items) {
          const r = domEl('div', 'j-guide-row');
          r.append(domEl('span', 'j-guide-code', code), domEl('span', 'j-guide-desc', desc));
          sec.appendChild(r);
        }
        gFrag.appendChild(sec);
      };
      addAxisBlock('VERTICAL · EMPIRICAL LAB GROUNDING (E0 → E3)', [
        ['E0', 'Pure math / physics theorem (no lab data link yet)'],
        ['E1', 'Numerical benchmark or analytic simulation check'],
        ['E2', 'Cross-referenced literature / experimental DOI'],
        ['E3', 'Exact experimental witness discharged in Lean 4 kernel'],
      ]);
      addAxisBlock('HORIZONTAL · SILICON BRIDGE (B0 → B3)', [
        ['B0', 'Abstract theory (not yet mapped to hardware)'],
        ['B1–B2b', 'Candidate → sketched → synthesis-ready ISA/RTL bridge'],
        ['B3', 'Proved down to PhysProof-SoC Verilog / FPGA / SKY130 die'],
      ]);
      if (ms?.title) {
        const snap = domEl('div', 'j-guide-snap');
        snap.append(
          domEl('span', 'j-guide-snap-k', `ACTIVE SNAPSHOT · ${ms.short_label}`),
          domEl('span', 'j-guide-snap-v', ms.title)
        );
        gFrag.appendChild(snap);
      }
      ebGuideEl.replaceChildren(gFrag);
    }
  }

  function renderVerticalThreads() {
    if (!threadsHostEl) return;
    if (!threads) {
      threadsHostEl.replaceChildren(domEl('div', 'j-empty', 'No proof threads in /chronicle.json.'));
      return;
    }
    const grid = domEl('div', 'j-threads-grid');
    for (const th of threads) {
      const card = domEl('article', th.dual_grounded ? 'j-thread-card is-dual' : 'j-thread-card');
      const top = domEl('div', 'j-thread-hdr');
      const badges = domEl('div', 'j-thread-badges');
      badges.append(
        domEl('span', 'pill pill-muted', `BRIDGE ${plain(th.bridge_num)}`),
        domEl('span', 'pill c-pillar', th.pp_tag),
        domEl('span', th.dual_grounded ? 'pill j-pill-crown' : 'pill j-pill-b3', th.tier_badge)
      );
      top.append(badges, domEl('h3', 'j-thread-title', th.title));

      const spine = domEl('div', 'j-thread-spine');
      for (const ly of th.layers || []) {
        const row = domEl('button', 'j-thread-layer');
        row.type = 'button';
        if (ly.jump_kind === 'module' && ly.jump_target) row.dataset.leanMod = ly.jump_target;
        else if (ly.jump_kind === 'verify' && ly.jump_target) row.dataset.leanDecl = ly.jump_target;
        row.append(
          domEl('span', 'j-layer-tag', ly.layer),
          (() => {
            const body = domEl('span', 'j-layer-body');
            body.append(domEl('span', 'j-layer-lbl', ly.label), domEl('span', 'j-layer-det', ly.detail));
            return body;
          })()
        );
        row.addEventListener('click', () => {
          if (ly.jump_kind === 'module' && ly.jump_target) onOpenModuleDossier?.(ly.jump_target);
          else if (ly.jump_kind === 'soc' && ly.jump_target) onOpenSiliconBlock?.(ly.jump_target);
          else if (ly.jump_kind === 'verify' && ly.jump_target) onVerifyProof?.(ly.jump_target);
          else if (ly.jump_kind === 'riscv') onOpenRiscv?.();
        });
        spine.appendChild(row);
      }

      const acts = domEl('div', 'j-thread-acts');
      const modBtn = domEl('button', 'btn btn-xs', 'MODULE DOSSIER');
      modBtn.type = 'button';
      modBtn.title = `Open ${th.bridge_module} in Module Dossier`;
      modBtn.addEventListener('click', () => onOpenModuleDossier?.(th.bridge_module));

      const socBtn = domEl('button', 'btn btn-xs', `#SOC · ${th.rtl_block}`);
      socBtn.type = 'button';
      socBtn.title = `Focus ${th.rtl_block} in Silicon Observatory (#soc)`;
      socBtn.addEventListener('click', () => onOpenSiliconBlock?.(th.rtl_block));

      const verBtn = domEl('button', 'btn btn-xs btn-verify', 'VERIFY');
      verBtn.type = 'button';
      verBtn.title = `Verify ${th.proof_key} on your CPU via nanoda_lib 0.4.33 Wasm`;
      verBtn.addEventListener('click', () => onVerifyProof?.(th.proof_key));

      acts.append(modBtn, socBtn, verBtn);
      card.append(top, spine, acts);
      grid.appendChild(card);
    }
    threadsHostEl.replaceChildren(grid);
  }

  function renderMilestones() {
    if (!milestonesHostEl) return;
    const frag = document.createDocumentFragment();
    milestones.forEach((m, idx) => {
      const audit = verdict(m.audit_verdict?.status);
      const isActive = m.id === activeMilestoneId;
      const card = domEl('article', isActive ? 'j-ms-card is-active' : 'j-ms-card');
      card.id = `j-ms-${m.id}`;
      card.dataset.msId = m.id;

      // Header
      const hdr = domEl('div', 'j-ms-hdr');
      const hLeft = domEl('div', 'j-ms-hdr-l');
      const tagRow = domEl('div', 'j-ms-tags');
      const phasePill = domEl('span', isActive ? 'pill c-live' : 'pill pill-muted', m.short_label.toUpperCase());
      phasePill.dataset.tipKey = 'journal.ms_phase';
      tagRow.append(
        phasePill,
        ...(idx === 0 ? [domEl('span', 'pill j-pill-crown', audit === 'PASS' ? 'LATEST VERIFIED HEAD' : 'LATEST HEAD')] : []),
        domEl(
          'span',
          `pill ${audit === 'PASS' ? 'c-pure' : 'c-sorry'}`,
          `${audit === 'PASS' ? '✓ ' : ''}${audit} · ${fig(m.audit_verdict?.escape_hatches)} ESCAPE HATCHES`
        ),
        domEl('span', 'j-ms-date', fmtShortDate(m.date_utc))
      );
      hLeft.append(tagRow, domEl('h3', 'j-ms-title', m.title));

      const hRight = domEl('div', 'j-ms-hdr-r');
      const vecBtn = domEl('button', isActive ? 'btn btn-xs active' : 'btn btn-xs', isActive ? 'E×B VECTORS ON' : 'SHOW E×B VECTORS');
      vecBtn.type = 'button';
      vecBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setActiveMilestone(m.id, false);
        rootEl.querySelector('#journal-eb-matrix')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });

      const deltaBtn = domEl('button', 'btn btn-xs btn-verify', '⌖ VIEW DELTA IN #GRAPH');
      deltaBtn.type = 'button';
      deltaBtn.title = `Open ${m.short_label} structural DELTA overlay in #graph`;
      deltaBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onViewDeltaInGraph?.(m.id, chronicleDoc);
      });
      hRight.append(vecBtn, deltaBtn);
      hdr.append(hLeft, hRight);

      // Summary + 3-repo signed provenance strip
      const summary = domEl('p', 'j-ms-summary', m.summary);
      const prov = domEl('div', 'j-ms-prov');
      const addProvLink = (label, repo, sha) => {
        if (!sha) return;
        const a = domEl('a', 'j-prov-link', `${label} ${sha.slice(0, 8)} ↗`);
        a.href = `https://github.com/mischa-thisness/${repo}/commit/${sha}`;
        a.target = '_blank';
        a.rel = 'noopener';
        prov.appendChild(a);
      };
      addProvLink('PhysProof', 'PhysProof', m.commits?.physproof);
      addProvLink('physproof-system', 'physproof-system', m.commits?.physproof_system);
      addProvLink('physproof-live', 'physproof-live', m.commits?.physproof_live);
      const pm1 = domEl('span', 'j-prov-meta', m.toolchain.replace('leanprover/lean4:', 'Lean '));
      const pm2 = domEl('span', 'j-prov-meta', `Worker ${m.worker_rev}`);
      const pm3 = domEl('span', 'j-prov-meta', m.audit_verdict?.print_axioms || '');
      pm1.dataset.tipKey = 'journal.prov_meta';
      pm2.dataset.tipKey = 'journal.prov_meta';
      pm3.dataset.tipKey = 'journal.prov_meta';
      prov.append(pm1, pm2, pm3);

      // Delta badges strip
      const deltaWrap = domEl('div', 'j-ms-deltas');
      const deltaSpecs = [
        ['dual_b3_e3', 'Dual B3+E3', true, 'j-d-crown'],
        ['b3_edges', 'B3 Edges', true, 'j-d-b3'],
        ['e3_modules', 'E3 Mods', true, 'j-d-e3'],
        ['e3_witnesses', 'E3 Witnesses', true, 'j-d-e3'],
        ['whole_headlines', 'whole Headlines', true, 'j-d-pure'],
        ['deep_dossiers', 'Deep Dossiers', true, 'j-d-live'],
        ['wasm_proofs', 'Wasm Proofs', true, 'j-d-live'],
        ['live_axioms', 'Project Axioms', false, 'j-d-pure'],
        ['vendored_axioms', 'Vendored Axioms', false, 'j-d-pure'],
        ['native_decide', 'native_decide', false, 'j-d-pure'],
        ['unused_physics_hyp', 'unusedPhysHyp', false, 'j-d-pure'],
        ['val_404_dois', 'Val 404 DOIs', false, 'j-d-pure'],
      ];
      for (const [k, lbl, positiveGood, cls] of deltaSpecs) {
        const d = m.deltas?.[k];
        const cur = m.metrics?.[k];
        if (typeof d !== 'number' || d === 0) continue;
        const good = positiveGood ? d > 0 : d < 0;
        const sign = d > 0 ? `+${fmtNum(d)}` : fmtNum(d);
        const chip = domEl('span', `j-delta-chip ${good ? cls : 'j-d-warn'}`);
        chip.textContent = `${sign} ${lbl} (${fmtNum(cur)})`;
        deltaWrap.appendChild(chip);
      }

      // Touched modules, PP-XXXX tags, RTL blocks (capped cleanly so cards stay scannable, #20)
      const touchedWrap = domEl('div', 'j-ms-touched');
      const allChipNodes = [];
      const addGroup = (badge, cls, list) => {
        for (const mod of list || []) {
          const btn = domEl('button', `j-mod-chip ${cls}`);
          btn.type = 'button';
          btn.dataset.leanMod = mod;
          btn.append(domEl('span', 'j-chip-tag', badge), document.createTextNode(leafMod(mod)));
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (onOpenSource) onOpenSource(mod);
            else onOpenModuleDossier?.(mod);
          });
          allChipNodes.push(btn);
        }
      };
      addGroup('B3+E3', 'j-chip-crown', m.touched_modules?.dual_b3_e3);
      addGroup('+NEW', 'j-chip-cyan', m.touched_modules?.added);
      addGroup('B3', 'j-chip-b3', m.touched_modules?.b3_promoted);
      addGroup('E3', 'j-chip-e3', m.touched_modules?.e3_promoted);
      addGroup('FIX', 'j-chip-fix', m.touched_modules?.refactored_or_repaired);
      addGroup('GATE', 'j-chip-gate', m.touched_modules?.root_gates);

      for (const tag of m.pp_tags || []) {
        allChipNodes.push(domEl('span', 'pill c-pillar', tag));
      }
      for (const blk of m.rtl_blocks || []) {
        const bBtn = domEl('button', 'j-mod-chip j-chip-b3', `RTL · ${blk}`);
        bBtn.type = 'button';
        bBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          onOpenSiliconBlock?.(blk);
        });
        allChipNodes.push(bBtn);
      }

      const MAX_INLINE_CHIPS = 8;
      if (allChipNodes.length <= MAX_INLINE_CHIPS) {
        for (const ch of allChipNodes) touchedWrap.appendChild(ch);
      } else {
        for (const ch of allChipNodes.slice(0, MAX_INLINE_CHIPS)) touchedWrap.appendChild(ch);
        const hiddenWrap = domEl('span', 'j-ms-touched-more');
        hiddenWrap.hidden = true;
        for (const ch of allChipNodes.slice(MAX_INLINE_CHIPS)) hiddenWrap.appendChild(ch);
        const moreBtn = domEl('button', 'btn btn-xs j-more-chips-btn', `+${allChipNodes.length - MAX_INLINE_CHIPS} MORE MODULES`);
        moreBtn.type = 'button';
        moreBtn.dataset.tipKey = 'journal.more_chips';
        moreBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const show = hiddenWrap.hidden;
          hiddenWrap.hidden = !show;
          moreBtn.textContent = show ? 'SHOW LESS' : `+${allChipNodes.length - MAX_INLINE_CHIPS} MORE MODULES`;
        });
        touchedWrap.append(moreBtn, hiddenWrap);
      }

      // Collapsible Adversarial Audit Catches
      const catches = m.adversarial_audit_catches || [];
      let auditBox = null;
      if (catches.length > 0) {
        auditBox = domEl('details', 'j-audit-details');
        if (idx === 0 || activeMilestoneId === m.id) auditBox.open = true;
        const sum = domEl('summary', 'j-audit-summary');
        sum.append(
          domEl('span', 'c-sorry', `⚑ ADVERSARIAL AUDIT CATCHES (${catchTally(catches, 'CAUGHT & FIXED BEFORE MERGE')})`),
          domEl('span', 'j-muted', 'click to expand/collapse')
        );
        const list = domEl('div', 'j-audit-list');
        for (const ac of catches) {
          const item = domEl('div', 'j-audit-item');
          const ah = domEl('div', 'j-audit-item-hdr');
          const sevCls = ac.severity === 'critical' ? 'c-ax' : ac.severity === 'high' ? 'c-sorry' : 'c-live';
          ah.append(
            domEl('span', `pill ${sevCls}`, `${ac.id} · ${String(ac.severity || MISSING).toUpperCase()}`),
            domEl('span', 'j-audit-title', ac.title)
          );
          const rej = domEl('div', 'j-audit-row');
          rej.append(domEl('span', 'j-audit-k c-ax', 'REJECTED SHORTCUT: '), domEl('span', 'j-audit-v', ac.rejected_shortcut));
          const fix = domEl('div', 'j-audit-row');
          fix.append(domEl('span', 'j-audit-k c-pure', 'KERNEL FIX: '), domEl('span', 'j-audit-v', ac.kernel_fix));
          item.append(ah, rej, fix);
          list.appendChild(item);
        }
        auditBox.append(sum, list);
      }

      card.addEventListener('click', (ev) => {
        if (ev.target?.closest?.('[data-doc-repo]')) return;
        if (activeMilestoneId !== m.id) setActiveMilestone(m.id, false);
      });

      let linksRow = null;
      if (Array.isArray(m.links) && m.links.length > 0) {
        linksRow = domEl('div', 'j-ms-links');
        for (const lk of m.links) {
          if (!lk?.kind || !lk?.target) continue;
          const k = String(lk.kind);
          const prefix = k === 'article' ? '⊢ ' : k === 'verify' ? '✓ ' : k === 'lab' ? '⚗ ' : k === 'soc' ? '⬡ ' : k === 'engine' ? '⚡ ' : '⚙ ';
          const btn = domEl('button', `btn btn-xs j-ms-link is-${k}`, `${prefix}${lk.label} ↗`);
          btn.type = 'button';
          btn.dataset.tipKey = 'journal.ms_link';
          if (k === 'article' && lk.repo) {
            btn.dataset.docRepo = lk.repo;
            btn.dataset.docPath = lk.target;
          } else {
            btn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              if (k === 'verify') onVerifyProof?.(lk.target);
              else if (k === 'soc') onOpenSiliconBlock?.(lk.target === 'soc' ? null : lk.target);
              else if (k === 'os') onOpenRiscv?.();
              else if (k === 'engine') { location.hash = '#engine'; }
              else if (k === 'lab') { location.hash = lk.target === 'bell' ? '#lab' : `#lab/${lk.target}`; }
            });
          }
          linksRow.appendChild(btn);
        }
      }
      if (!linksRow) linksRow = domEl('div', 'j-ms-links');
      const msReceiptSpec = () => ({
        tier: 'milestone',
        badge: `${m.short_label || m.id} · ${audit}`,
        title: m.title || m.id,
        subtitle: `${String(m.date_utc || '').slice(0, 10)} · ${m.toolchain || 'Lean 4'} · Worker v${m.worker_rev || ''}`,
        rows: [
          ['WASM PROOFS', `${fig(m.metrics?.wasm_proofs)} verified in browser`],
          ['LIVE AXIOMS / ND', `${fig(m.metrics?.live_axioms)} axioms · ${fig(m.metrics?.native_decide)} native_decide`],
          ['E3 / B3 GROUNDING', `${fig(m.metrics?.e3_modules)} E3 mods · ${fig(m.metrics?.b3_edges)} B3 edges`],
          ['HEADLINE / DOSSIER', `${fig(m.metrics?.whole_headlines)} headlines · ${fig(m.metrics?.e3_witnesses)} witnesses`],
        ],
        footer: `PhysProof ${String(m.commits?.physproof || '').slice(0, 10)} · System ${String(m.commits?.physproof_system || '').slice(0, 10)}`,
        url: `https://physproof.thisness.us/#journal/${m.id}`,
        filename: `physproof-milestone-${m.id}`,
      });
      const svgBtn = domEl('button', 'btn btn-xs j-ms-link', 'COPY RECEIPT SVG');
      svgBtn.type = 'button';
      svgBtn.dataset.tipKey = 'journal.copy_svg';
      svgBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        loadReceiptCardMod().then((mod) => mod.copyReceiptSvg(msReceiptSpec(), svgBtn)).catch(() => {});
      });
      const mdBtn = domEl('button', 'btn btn-xs j-ms-link', 'COPY MD');
      mdBtn.type = 'button';
      mdBtn.dataset.tipKey = 'journal.copy_md';
      mdBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        loadReceiptCardMod().then((mod) => mod.copyReceiptMarkdown(msReceiptSpec(), mdBtn)).catch(() => {});
      });
      linksRow.append(svgBtn, mdBtn);

      card.append(hdr, summary);
      if (linksRow) card.appendChild(linksRow);
      card.append(prov, deltaWrap, touchedWrap);
      if (auditBox) card.appendChild(auditBox);
      frag.appendChild(card);
    });
    milestonesHostEl.replaceChildren(frag);
  }

  function setActiveMilestone(msId, scrollCard = false) {
    if (!milestones.some((m) => m.id === msId)) return;
    activeMilestoneId = msId;
    renderEbMatrix();
    renderMilestones();
    if (scrollCard) {
      rootEl.querySelector(`#j-ms-${msId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function renderAreaCoverage(activeRows = rows) {
    if (!areasHostEl) return;
    const byArea = new Map();
    for (let i = 0; i < (activeRows?.length || 0); i++) {
      const r = activeRows[i];
      if (!r?.path) continue;
      const aName = r.area || '(Root)';
      let st = byArea.get(aName);
      if (!st) {
        st = { name: aName, total: 0, pure: 0, sorrys: 0, theorems: 0, loc: 0, maxDepth: 0, paths: [] };
        byArea.set(aName, st);
      }
      st.total++;
      if ((r.flags & 16) !== 0) st.pure++;
      st.sorrys += r.sorrys || 0;
      st.theorems += r.theorems || 0;
      st.loc += r.loc || 0;
      if ((r.depth || 0) > st.maxDepth) st.maxDepth = r.depth;
      st.paths.push(r.path);
    }
    const list = [...byArea.values()].sort((a, b) => b.total - a.total);
    if (areasPillEl) areasPillEl.textContent = `${fig(list.length || undefined)} AREAS · ${fig(activeRows?.length || undefined)} MODULES`;
    const wrap = domEl('div', 'j-areas-grid');
    for (const st of list) {
      const pct = st.total > 0 ? Math.round((100 * st.pure) / st.total) : 0;
      const card = domEl('button', 'j-area-card');
      card.type = 'button';
      card.dataset.tipKey = 'journal.area_card';
      card.dataset.tipLive = `${st.name} (${st.total} modules · ${pct}% pure)`;
      const top = domEl('div', 'j-area-top');
      top.append(domEl('span', 'j-area-name', st.name), domEl('span', pct === 100 ? 'c-pure' : pct >= 75 ? 'c-live' : 'c-sorry', `${pct}% pure`));
      const metaRow = domEl('div', 'j-area-meta', `${fmtNum(st.total)} mod · ${fmtNum(st.theorems)} thm · ${fmtNum(st.loc)} LOC · max L${st.maxDepth}${st.sorrys ? ` · ${st.sorrys} sorry` : ''}`);
      const prog = domEl('progress', pct === 100 ? 'j-area-prog is-pure' : 'j-area-prog');
      prog.max = 100;
      prog.value = pct;
      card.append(top, metaRow, prog);
      card.addEventListener('click', () => onFilterIndexModules?.(st.paths, st.name));
      wrap.appendChild(card);
    }
    areasHostEl.replaceChildren(wrap);
  }

  function renderBrief(activeRows = rows) {
    if (!briefHostEl) return;
    let projMods = 0;
    let pureMods = 0;
    let transPureMods = 0;
    let totalThms = 0;
    let totalSorrys = 0;
    for (let i = 0; i < (activeRows?.length || 0); i++) {
      const r = activeRows[i];
      if (!r?.path || r.vendored) continue;
      projMods++;
      if ((r.flags & FLAG_PURE) !== 0) pureMods++;
      if ((r.flags & FLAG_TRANS_PURE) !== 0) transPureMods++;
      totalThms += r.theorems || 0;
      totalSorrys += r.sorrys || 0;
    }
    const purePct = projMods > 0 ? ((100 * pureMods) / projMods).toFixed(1) : '—';
    const transPct = projMods > 0 ? ((100 * transPureMods) / projMods).toFixed(1) : '—';
    const catches = milestones.flatMap((m) => m.adversarial_audit_catches || []);

    const kpis = domEl('div', 'j-brief-kpis');
    const addKpi = (k, v, cls, sub, tipKey) => {
      const b = domEl('div', 'j-bkpi');
      b.dataset.tipKey = tipKey;
      b.append(domEl('span', 'j-bkpi-k', k), domEl('span', `j-bkpi-v ${cls}`, v), domEl('span', 'j-bkpi-sub', sub));
      kpis.appendChild(b);
    };
    addKpi(
      'VERIFIED PHYSICS',
      projMods > 0 ? `${purePct}% pure` : `${fmtNum(ebData.totalModules)} mods`,
      'c-pure',
      projMods > 0
        ? `${fmtNum(projMods)} Lean modules · ${fmtNum(totalThms)} theorems · ${transPct}%⊤ transitive`
        : 'Computer-checked Lean 4 physics modules',
      'journal.kpi.physics'
    );
    addKpi(
      'REALITY ANCHORS',
      `${fmtNum(headM.e3_modules ?? ebData.e3Total)} lab · ${fmtNum(headM.b3_edges ?? ebData.b3Total)} chip`,
      'j-d-crown',
      `${fmtNum(headM.dual_b3_e3 ?? ebData.dualMods?.length)} Dual B3+E3 crowns · ${fig(headM.wasm_proofs)} nanoda_lib Wasm proofs`,
      'journal.kpi.anchors'
    );
    addKpi(
      'OPEN PROOF DEBT',
      `${fig(projMods > 0 ? totalSorrys : undefined)} sorry · ${fig(headM.live_axioms)} ax`,
      'c-sorry',
      `${fig(escapeHatches())} forbidden escape hatches · ${catchTally(catches, 'shortcuts caught pre-merge')}`,
      'journal.kpi.debt'
    );
    addKpi(
      'JOURNAL CADENCE',
      `${fig(historyDoc?.points?.length)} snapshots · ${milestones.length} phases`,
      'c-live',
      `${autoDispatches.length} CI auto-checkpoints · ${fig(liveDispatches?.length)} live dispatches`,
      'journal.kpi.cadence'
    );

    const briefNodes = [kpis];
    if (vizKit) {
      // Each goal compares the head with the first snapshot in the history.
      const goalOf = (key) => {
        const now = headM[key];
        const [first] = seriesOf(key);
        return { now, first, retired: percentOf(first - now, first) };
      };
      const step = ({ first, now }) => `${fig(first)}→${fig(now)}`;
      const change = ({ first, now }) => fig(now - first, (n) => (n > 0 ? `+${fmtNum(n)}` : fmtNum(n)));
      const nd = goalOf('native_decide');
      const unused = goalOf('unused_physics_hyp');
      const axioms = goalOf('live_axioms');
      const dossiers = goalOf('deep_dossiers');
      const proofs = goalOf('wasm_proofs');
      const dual = goalOf('dual_b3_e3');
      const b3 = headM.b3_edges ?? ebData.b3Total;
      const goals = [
        {
          icon: 'audit',
          label: 'ZERO NATIVE_DECIDE',
          valueText: `${fig(nd.now)} / ${fig(nd.first)}`,
          subText: `${nd.now === 0 ? '100% discharged' : `${fig(nd.now)} left`} · ${fig(escapeHatches())} hooks`,
          deltaText: step(nd),
          pct: nd.retired,
          tone: nd.now === 0 ? 'pure' : 'sorry',
          sparkValues: seriesOf('native_decide'),
          tipKey: 'journal.kpi.debt',
        },
        {
          icon: 'goal',
          label: 'UNUSED PHYS HYPS → 0',
          valueText: `${fig(unused.now)} left`,
          subText: `${fig(unused.retired, fixed(1, '%'))} retired from ${fig(unused.first)}`,
          deltaText: change(unused),
          pct: unused.retired,
          tone: unused.now <= 10 ? 'pure' : 'sorry',
          sparkValues: seriesOf('unused_physics_hyp'),
          tipKey: 'journal.kpi.debt',
        },
        {
          icon: 'frontier',
          label: 'LIVE AXIOM BURNDOWN',
          valueText: `${fig(axioms.now)} live`,
          subText: `${fig(axioms.first - axioms.now)} retired · ${fig(headM.vendored_axioms)} vendored`,
          deltaText: fig(-axioms.retired, fixed(1, '%')),
          pct: axioms.retired,
          tone: 'live',
          sparkValues: seriesOf('live_axioms'),
          tipKey: 'journal.kpi.debt',
        },
        {
          icon: 'journal',
          label: 'DEEP DOSSIER v3',
          valueText: `${fig(dossiers.now)} / ${fig(ebData.totalModules)}`,
          subText: `${fig(percentOf(dossiers.now, ebData.totalModules), fixed(1, '%'))} corpus coverage`,
          deltaText: step(dossiers),
          pct: percentOf(dossiers.now, ebData.totalModules),
          tone: 'pure',
          sparkValues: seriesOf('deep_dossiers'),
          tipKey: 'journal.kpi.physics',
        },
        {
          icon: 'verify',
          label: 'NANODA WASM PROOFS',
          valueText: `${fig(proofs.now)} live`,
          subText: `${fig(proofs.now / proofs.first, fixed(2, '×'))} growth from ${fig(proofs.first)}`,
          deltaText: change(proofs),
          tone: 'neon',
          sparkValues: seriesOf('wasm_proofs'),
          tipKey: 'journal.kpi.anchors',
        },
        {
          icon: 'soc',
          label: 'DUAL B3+E3 CROWNS',
          valueText: `${fig(dual.now)} dual`,
          subText: `${fig(b3)} B3 chip · ${fig(headM.e3_modules ?? ebData.e3Total)} E3 lab`,
          deltaText: step(dual),
          pct: percentOf(dual.now, b3),
          tone: 'pillar',
          sparkValues: seriesOf('dual_b3_e3'),
          tipKey: 'journal.kpi.anchors',
        },
      ];
      briefNodes.push(vizKit.buildGoalStrip(goals));

      const sc = metaDoc?.scope_counts;
      if (sc && typeof sc === 'object') {
        const segs = [
          { key: 'whole', label: 'Whole Theorem', value: sc.whole, tone: 'pure' },
          { key: 'more_general', label: 'More General', value: sc.more_general, tone: 'neon' },
          { key: 'clauses', label: 'Named Clauses', value: sc.clauses, tone: 'live' },
          { key: 'special_case', label: 'Special Case', value: sc.special_case, tone: 'pillar' },
          { key: 'conditional_on', label: 'Conditional', value: sc.conditional_on, tone: 'sorry' },
          { key: 'toy_model', label: 'Toy Model', value: sc.toy_model, tone: 'ax' },
        ].filter((s) => s.value !== 0);
        const totalSc = sumOf(segs, (s) => s.value);
        if (totalSc !== 0) {
          briefNodes.push(
            vizKit.buildStackedBar({
              title: 'HONEST SCOPE LEDGER GRADUATION (ZERO OVERCLAIMING)',
              icon: 'council',
              rightBadge: `${fig(totalSc)} GRADED CLAIMS`,
              rightTone: 'pure',
              segments: segs,
              compact: true,
            })
          );
        }
      }
    }

    briefHostEl.replaceChildren(...briefNodes);
  }

  let showAllDispatches = false;
  function renderDispatches() {
    if (!dispatchesHostEl) return;
    const merged = [...(liveDispatches || []), ...autoDispatches];
    if (dispatchesPillEl) {
      dispatchesPillEl.textContent = `${fig(liveDispatches?.length)} LIVE · ${autoDispatches.length} AUTO-CI`;
    }
    const togBtn = rootEl.querySelector('#journal-dispatches-toggle');
    if (togBtn) {
      togBtn.hidden = merged.length <= 4;
      togBtn.textContent = showAllDispatches ? 'LATEST 4' : `ALL ${merged.length}`;
      if (!togBtn.dataset.wired) {
        togBtn.dataset.wired = '1';
        togBtn.addEventListener('click', () => {
          showAllDispatches = !showAllDispatches;
          renderDispatches();
        });
      }
    }
    const grid = domEl('div', 'j-disp-list');
    if (!merged.length) {
      grid.appendChild(domEl('div', 'j-empty', 'No post-milestone auto-dispatches or live dispatches recorded yet.'));
    } else {
      const slice = showAllDispatches ? merged.slice(0, 12) : merged.slice(0, 4);
      for (const d of slice) {
        const cls = d.isLive
          ? 'j-disp-card is-live-dp'
          : (d.severity === 'milestone_jump' || d.severity === 'threshold_hit')
            ? 'j-disp-card is-jump'
            : 'j-disp-card';
        const card = domEl('article', cls);
        const hdr = domEl('div', 'j-disp-hdr');
        const dpType = domEl('span', d.isLive ? 'pill c-pillar' : 'pill c-live', d.isLive ? 'LIVE DISPATCH' : 'AUTO-CHECKPOINT');
        dpType.dataset.tipKey = 'journal.disp_type';
        const dpTrig = domEl('span', d.severity === 'threshold_hit' || d.severity === 'milestone_jump' ? 'pill c-pure' : 'pill pill-muted', String(d.trigger || 'sync').replace(/_/g, ' ').toUpperCase());
        dpTrig.dataset.tipKey = 'journal.disp_trigger';
        hdr.append(dpType, dpTrig, domEl('span', 'j-disp-date', fmtShortDate(d.date_utc)));
        card.append(hdr, domEl('h3', 'j-disp-title', d.title || 'Field Dispatch'));
        if (d.summary) card.appendChild(domEl('p', 'j-disp-sum', d.summary));
        if (d.physics) {
          const ph = domEl('div', 'j-disp-phys');
          ph.append(domEl('strong', '', 'PHYSICS'), document.createTextNode(d.physics));
          card.appendChild(ph);
        }
        const foot = domEl('div', 'j-disp-foot');
        if (d.isLive && d.delta) {
          foot.appendChild(domEl('span', 'j-delta-chip j-d-pure', d.delta));
        }
        if (d.isLive && d.module) {
          const mb = domEl('button', 'j-mod-chip j-chip-cyan', leafMod(d.module));
          mb.type = 'button';
          mb.dataset.leanMod = d.module;
          mb.addEventListener('click', () => (onOpenSource ? onOpenSource(d.module) : onOpenModuleDossier?.(d.module)));
          foot.appendChild(mb);
        }
        if (!d.isLive && d.deltas) {
          for (const [mk, lbl, posGood] of AUTO_DP_META) {
            const dv = d.deltas[mk];
            if (typeof dv !== 'number' || dv === 0) continue;
            const good = posGood ? dv > 0 : dv < 0;
            const sign = dv > 0 ? `+${fmtNum(dv)}` : fmtNum(dv);
            foot.appendChild(domEl('span', `j-delta-chip ${good ? 'j-d-pure' : 'j-d-warn'}`, `${sign} ${lbl}`));
          }
        }
        if (d.physproof_sha) {
          const a = domEl('a', 'j-prov-link', `PhysProof ${d.physproof_sha.slice(0, 7)} ↗`);
          a.href = `https://github.com/mischa-thisness/PhysProof/commit/${d.physproof_sha}`;
          a.target = '_blank';
          a.rel = 'noopener';
          foot.appendChild(a);
        }
        if (foot.childNodes.length) card.appendChild(foot);
        grid.appendChild(card);
      }
    }
    dispatchesHostEl.replaceChildren(grid);
  }

  function renderFrontier(activeRows = rows) {
    if (!frontierHostEl) return;
    const modCntEl = rootEl.querySelector('#j-frontier-mod-cnt');
    if (modCntEl && Array.isArray(activeRows) && activeRows.length) {
      const projCnt = activeRows.filter((r) => !r?.vendored).length;
      modCntEl.textContent = fmtNum(projCnt || activeRows.length);
    }
    const ft = computeFrontierTargets(activeRows, ebData);
    if (frontierPillEl) {
      const known = (list) => fig(activeRows?.length ? list.length : undefined);
      frontierPillEl.textContent = `${known(ft.topSorrys)} UNBLOCKS · ${ft.nearCrowns.length} NEAR-CROWN · ${known(ft.deepPure)} KEYSTONES`;
    }
    const grid = domEl('div', 'j-front-grid');

    const makeCol = (title, badgeTxt, badgeCls, subtitle, items, renderRow) => {
      const col = domEl('div', 'j-front-col');
      const hdr = domEl('div', 'j-front-hdr');
      const fBadge = domEl('span', `pill ${badgeCls}`, badgeTxt);
      fBadge.dataset.tipKey = 'journal.frontier_badge';
      hdr.append(domEl('span', 'j-front-title', title), fBadge);
      col.append(hdr, domEl('div', 'j-front-sub', subtitle));
      const list = domEl('div', 'j-front-list');
      if (!items.length) {
        list.appendChild(domEl('div', 'j-front-row', 'No targets in current snapshot.'));
      } else {
        for (const it of items) list.appendChild(renderRow(it));
      }
      col.appendChild(list);
      return col;
    };

    const mkModRow = (modPath, badges, descTxt) => {
      const r = domEl('div', 'j-front-row');
      const top = domEl('div', 'j-front-row-top');
      const btn = domEl('button', 'j-front-mod', shortMod(modPath));
      btn.type = 'button';
      btn.dataset.leanMod = modPath;
      btn.addEventListener('click', () => onOpenModuleDossier?.(modPath));
      const bWrap = domEl('span', 'j-front-badges');
      for (const [txt, cls] of badges) {
        const bp = domEl('span', `pill ${cls}`, txt);
        bp.dataset.tipKey = 'journal.frontier_chip';
        bWrap.appendChild(bp);
      }
      top.append(btn, bWrap);
      r.appendChild(top);
      if (descTxt) r.appendChild(domEl('div', 'j-front-desc', descTxt));
      const acts = domEl('div', 'j-front-acts');
      const sBtn = domEl('button', 'btn btn-xs', 'SOURCE');
      sBtn.type = 'button';
      sBtn.dataset.tipKey = 'journal.front_source';
      sBtn.addEventListener('click', () => (onOpenSource ? onOpenSource(modPath) : onOpenModuleDossier?.(modPath)));
      const dBtn = domEl('button', 'btn btn-xs', 'DOSSIER');
      dBtn.type = 'button';
      dBtn.dataset.tipKey = 'journal.front_dossier';
      dBtn.addEventListener('click', () => onOpenModuleDossier?.(modPath));
      acts.append(sBtn, dBtn);
      r.appendChild(acts);
      return r;
    };

    grid.append(
      makeCol(
        'HIGHEST-LEVERAGE OPEN SORRYS',
        'UNBLOCK IMPACT',
        'c-sorry',
        'Non-permanent open proof holes whose closure unblocks the largest downstream physics subtrees.',
        ft.topSorrys,
        (m) => mkModRow(m.path, [[`↓${fig(m.blast)}`, 'c-live'], [`${m.sorrys} sorry`, 'c-sorry']], m.desc)
      ),
      makeCol(
        'ONE STEP FROM DUAL CROWN',
        'NEAR E3×B3',
        'j-pill-crown',
        'Modules already proved to lab data (E3) or chip gates (B3) — one bridge away from full dual grounding.',
        ft.nearCrowns,
        (c) => mkModRow(c.path, [[c.cell, 'c-pillar'], [c.nextStep, 'c-pure']], c.desc)
      ),
      makeCol(
        'TALLEST PURE PROOF TOWERS',
        '100% VERIFIED',
        'c-pure',
        'Deepest dependency chains in PhysProof standing today with zero sorrys and zero custom axioms.',
        ft.deepPure,
        (m) => mkModRow(m.path, [[`L${fig(m.depth)}`, 'c-pure'], [`${fig(m.theorems)} thm`, 'pill-muted']], m.desc)
      )
    );
    frontierHostEl.replaceChildren(grid);
  }

  function renderAuditHall() {
    if (!catchesHostEl) return;
    const all = [];
    for (const m of milestones) {
      for (const ac of m.adversarial_audit_catches || []) {
        all.push({ ...ac, phase: m.short_label, date_utc: m.date_utc });
      }
    }
    if (catchesPillEl) catchesPillEl.textContent = catchTally(all, 'SHORTCUTS CAUGHT BEFORE MERGE');
    const grid = domEl('div', 'j-catches-grid');
    for (const ac of all) {
      const card = domEl('article', 'j-catch-card');
      const hdr = domEl('div', 'j-catch-hdr');
      const sevCls = ac.severity === 'critical' ? 'c-ax' : ac.severity === 'high' ? 'c-sorry' : 'c-live';
      const phPill = domEl('span', 'pill pill-muted', ac.phase);
      phPill.dataset.tipKey = 'journal.ms_phase';
      hdr.append(
        domEl('span', `pill ${sevCls}`, `${ac.id} · ${String(ac.severity || MISSING).toUpperCase()}`),
        phPill
      );
      if (ac.module) {
        const mb = domEl('button', 'j-mod-chip j-chip-fix', leafMod(ac.module));
        mb.type = 'button';
        mb.dataset.leanMod = ac.module;
        mb.addEventListener('click', () => (onOpenSource ? onOpenSource(ac.module) : onOpenModuleDossier?.(ac.module)));
        hdr.appendChild(mb);
      }
      const cols = domEl('div', 'j-catch-cols');
      const rej = domEl('div', 'j-catch-box is-rej');
      rej.append(domEl('span', 'j-catch-lbl c-ax', 'REJECTED SHORTCUT'), document.createTextNode(ac.rejected_shortcut || ''));
      const fix = domEl('div', 'j-catch-box is-fix');
      fix.append(domEl('span', 'j-catch-lbl c-pure', 'REAL KERNEL PROOF'), document.createTextNode(ac.kernel_fix || ''));
      cols.append(rej, fix);
      card.append(hdr, domEl('h3', 'j-catch-title', ac.title || ac.id), cols);
      grid.appendChild(card);
    }
    catchesHostEl.replaceChildren(grid);
  }

  function renderExpeditions() {
    if (!expeditionsHostEl) return;
    if (!openExpeditions) {
      if (expeditionsPillEl) expeditionsPillEl.textContent = `${MISSING} OPEN`;
      expeditionsHostEl.replaceChildren(domEl('div', 'j-empty', 'No expeditions in /chronicle.json.'));
      return;
    }
    const activeCnt = openExpeditions.filter((e) => e.status === 'active').length;
    const nextCnt = openExpeditions.filter((e) => e.status === 'next').length;
    const gatedCnt = openExpeditions.filter((e) => e.status === 'gated' || e.status === 'council').length;
    if (expeditionsPillEl) {
      expeditionsPillEl.textContent = `${openExpeditions.length} OPEN · ${activeCnt} IN FLIGHT · ${nextCnt} NEXT · ${gatedCnt} GATED`;
    }
    const filtered = openExpeditions.filter((e) => {
      if (activeExpFilter === 'all') return true;
      if (activeExpFilter === 'gated') return e.status === 'gated' || e.status === 'planned';
      return e.status === activeExpFilter;
    });
    const grid = domEl('div', 'j-exp-grid');
    if (!filtered.length) {
      grid.appendChild(domEl('div', 'j-empty', 'No open expeditions match this filter.'));
    } else {
      const statusMeta = {
        active: ['IN FLIGHT', 'c-live', 'expedition'],
        next: ['READY · NEXT', 'c-pure', 'frontier'],
        gated: ['GATED', 'c-sorry', 'pmp'],
        planned: ['PLANNED', 'pill-muted', 'clock'],
        council: ['COUNCIL REVISIT', 'c-pillar', 'council'],
      };
      const kindLbl = {
        expedition: 'EXPEDITION',
        wave: 'WAVE',
        side_quest: 'SIDE QUEST',
        milestone: 'MILESTONE',
        council_revisit: 'COUNCIL',
      };
      for (const ex of filtered) {
        const card = domEl('article', `j-exp-card is-${ex.status || 'planned'}`);
        const hdr = domEl('div', 'j-exp-hdr');
        const [sTxt, sCls, sIco] = statusMeta[ex.status] || ['OPEN', 'pill-muted', 'expedition'];
        const stPill = domEl('span', `pill ${sCls}`);
        if (vizKit) stPill.appendChild(vizKit.createObsIcon(sIco, 'vk-tile-ico'));
        stPill.appendChild(document.createTextNode(sTxt));
        stPill.dataset.tipKey = 'journal.exp_status';
        const kdPill = domEl('span', 'pill pill-muted', kindLbl[ex.kind] || 'QUEST');
        kdPill.dataset.tipKey = 'journal.exp_kind';
        const wvPill = domEl('span', 'pill pill-muted', ex.wave || '');
        wvPill.dataset.tipKey = 'journal.exp_wave';
        hdr.append(stPill, kdPill, wvPill);
        if (ex.issue && ex.issue.includes('#')) {
          const [iRepo, iNum] = ex.issue.split('#');
          const a = domEl('a', 'j-exp-issue', `${ex.issue} ↗`);
          a.href = `https://github.com/mischa-thisness/${iRepo}/issues/${iNum}`;
          a.target = '_blank';
          a.rel = 'noopener';
          a.dataset.tipKey = 'journal.exp_issue';
          hdr.appendChild(a);
        }
        const progInfo = estimateExpeditionProgress(ex);
        const progRow = domEl('div', 'j-exp-prog-row');
        progRow.dataset.tipKey = 'journal.exp_progress';
        const progBar = domEl('progress', `j-area-prog${progInfo.pct >= 80 ? ' is-pure' : ''}`);
        progBar.max = 100;
        progBar.value = progInfo.pct ?? 0;
        progBar.setAttribute('aria-label', `${ex.title || ex.id} completion ${progInfo.label}`);
        const progMeta = domEl('div', 'j-exp-prog-meta');
        progMeta.append(
          domEl('span', 'j-exp-prog-k', 'PROGRESS'),
          domEl('span', progInfo.pct >= 80 ? 'c-pure' : 'c-live', progInfo.label)
        );
        progRow.append(progMeta);
        if (progInfo.pct !== undefined) progRow.append(progBar);
        const doneRow = domEl('div', 'j-exp-row is-done');
        doneRow.append(domEl('span', 'j-exp-k c-pure', 'SHIPPED'), document.createTextNode(ex.done || ''));
        const remRow = domEl('div', 'j-exp-row is-rem');
        remRow.append(domEl('span', 'j-exp-k c-sorry', 'OPEN'), document.createTextNode(ex.remaining || ''));
        card.append(hdr, domEl('h3', 'j-exp-title', ex.title || ex.id), domEl('p', 'j-exp-sum', ex.summary || ''), progRow, doneRow, remRow);
        if (Array.isArray(ex.links) && ex.links.length > 0) {
          const linksRow = domEl('div', 'j-ms-links');
          for (const lk of ex.links) {
            if (!lk?.kind || !lk?.target) continue;
            const k = String(lk.kind);
            const prefix = k === 'article' ? '⊢ ' : k === 'verify' ? '✓ ' : k === 'lab' ? '⚗ ' : k === 'soc' ? '⬡ ' : '⚙ ';
            const btn = domEl('button', `btn btn-xs j-ms-link is-${k}`, `${prefix}${lk.label} ↗`);
            btn.type = 'button';
            btn.dataset.tipKey = 'journal.ms_link';
            if (k === 'article' && lk.repo) {
              btn.dataset.docRepo = lk.repo;
              btn.dataset.docPath = lk.target;
            } else {
              btn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                if (k === 'verify') onVerifyProof?.(lk.target);
                else if (k === 'soc') onOpenSiliconBlock?.(lk.target === 'soc' ? null : lk.target);
                else if (k === 'os') onOpenRiscv?.();
                else if (k === 'lab') { location.hash = lk.target === 'bell' ? '#lab' : `#lab/${lk.target}`; }
              });
            }
            linksRow.appendChild(btn);
          }
          if (linksRow.childNodes.length) card.appendChild(linksRow);
        }
        grid.appendChild(card);
      }
    }
    const expNodes = [];
    if (vizKit && openExpeditions.length) {
      const councilCnt = openExpeditions.filter((e) => e.status === 'council').length;
      const pureGatedCnt = openExpeditions.filter((e) => e.status === 'gated' || e.status === 'planned').length;
      expNodes.push(
        vizKit.buildStackedBar({
          title: 'EXPEDITION PORTFOLIO DISTRIBUTION (CLICK SEGMENT TO FILTER)',
          icon: 'expedition',
          rightBadge: `${openExpeditions.length} TRACKED`,
          rightTone: 'live',
          compact: true,
          segments: [
            { key: 'active', label: 'In Flight', value: activeCnt, tone: 'live', active: activeExpFilter === 'active' },
            { key: 'next', label: 'Ready · Next', value: nextCnt, tone: 'pure', active: activeExpFilter === 'next' },
            { key: 'gated', label: 'Gated / Planned', value: pureGatedCnt, tone: 'sorry', active: activeExpFilter === 'gated' },
            { key: 'council', label: 'Council Revisit', value: councilCnt, tone: 'pillar', active: activeExpFilter === 'council' },
          ],
          onSelect: (seg) => {
            activeExpFilter = activeExpFilter === seg.key ? 'all' : seg.key;
            if (expFiltersEl) {
              for (const b of expFiltersEl.querySelectorAll('button[data-exp-filter]')) {
                b.classList.toggle('active', b.dataset.expFilter === activeExpFilter);
              }
            }
            renderExpeditions();
          },
        })
      );
    }
    expNodes.push(grid);
    expeditionsHostEl.replaceChildren(...expNodes);
  }

  if (expFiltersEl) {
    expFiltersEl.addEventListener('click', (ev) => {
      const btn = ev.target?.closest?.('button[data-exp-filter]');
      if (!btn) return;
      activeExpFilter = btn.dataset.expFilter || 'all';
      for (const b of expFiltersEl.querySelectorAll('button[data-exp-filter]')) {
        b.classList.toggle('active', b === btn);
      }
      renderExpeditions();
    });
  }

  // Milestone Velocity & Step-Delta Waterfall below the normalized health curves
  function renderHistory() {
    renderHistoryCurves(historyHostEl, historyDoc, { compact: false, wasm: journalWasm });
    if (!vizKit || !historyHostEl || !(historyDoc?.points?.length >= 2)) return;
    const deltaHost = domEl('div', 'j-delta-waterfall');
    const DELTA_METRICS = [
      { key: 'wasm_proofs', label: '+Δ WASM', title: 'Browser nanoda_lib Wasm Closures', downIsGood: false },
      { key: 'e3_witnesses', label: '+Δ E3 WIT', title: 'E3 Empirical Witnesses', downIsGood: false },
      { key: 'live_axioms', label: 'Δ AXIOMS', title: 'Live Custom Axioms (negative = retired)', downIsGood: true },
      { key: 'unused_physics_hyp', label: 'Δ UNUSED HYP', title: 'Unused Physics Hypotheses (negative = retired)', downIsGood: true },
      { key: 'deep_dossiers', label: '+Δ DOSSIERS', title: 'Deep Module Dossiers', downIsGood: false },
    ];
    let activeDeltaKey = 'wasm_proofs';
    const renderDeltaWaterfall = () => {
      const mCfg = DELTA_METRICS.find((m) => m.key === activeDeltaKey) || DELTA_METRICS[0];
      const pts = historyDoc.points;
      const bars = [];
      let prev = null;
      for (let i = 0; i < pts.length; i++) {
        const cur = pts[i]?.metrics?.[mCfg.key];
        const d = typeof cur === 'number' && typeof prev === 'number' ? cur - prev : undefined;
        if (typeof cur === 'number') prev = cur;
        if (i === 0) continue;
        const isGood = mCfg.downIsGood ? d < 0 : d > 0;
        const isBad = mCfg.downIsGood ? d > 0 : d < 0;
        bars.push({
          label: String(pts[i].label || pts[i].id || `#${i}`).slice(0, 10),
          fullLabel: `${pts[i].label || pts[i].id} (${String(pts[i].date_utc || '').slice(0, 10)})`,
          value: d,
          readoutVal: `${d > 0 ? '+' : ''}${fmtNum(d)} (now ${cur ?? '—'})`,
          detail: mCfg.title,
          tone: isGood ? 'pure' : isBad ? 'ax' : 'muted',
          highlight: Boolean(d),
        });
      }
      const chart = vizKit.buildBarHistogram({
        title: 'SNAPSHOT STEP-DELTA WATERFALL (VELOCITY PER COMMIT)',
        icon: 'velocity',
        subtitle: `${pts.length} logged snapshots · hover or focus any bar to inspect exact per-milestone change`,
        tabs: DELTA_METRICS.map((m) => ({ key: m.key, label: m.label })),
        activeTabKey: activeDeltaKey,
        onTabChange: (k) => {
          activeDeltaKey = k;
          renderDeltaWaterfall();
        },
        items: bars,
        signed: true,
        height: 126,
        formatVal: (v) => fmtNum(Math.round(v)),
      });
      deltaHost.replaceChildren(chart);
    };
    renderDeltaWaterfall();
    historyHostEl.appendChild(deltaHost);
  }

  /** Everything that takes a figure from the matrix, the history or the trust audit. */
  function renderFigures(activeRows = rows) {
    renderStatus();
    renderBrief(activeRows);
    renderFrontier(activeRows);
    renderEbMatrix();
    renderCellDetail();
  }

  renderFigures();
  renderDispatches();
  renderExpeditions();
  renderHistory();
  renderVerticalThreads();
  renderAuditHall();
  renderMilestones();
  renderAreaCoverage(rows);

  // Lazy contextual Exhibits Museum Wing inside #journal (Topology D, +0 B cold boot).
  if (shellEl && !rootEl.querySelector('#journal-exhibits')) {
    const anchorBarEl = rootEl.querySelector('#journal-anchors');
    if (anchorBarEl && !anchorBarEl.querySelector('[data-j-jump="journal-exhibits"]')) {
      const exhJump = domEl('button', 'fbtn', 'EXHIBITS');
      exhJump.type = 'button';
      exhJump.dataset.jJump = 'journal-exhibits';
      const firstAfter = anchorBarEl.querySelector('[data-j-jump="journal-dispatches"]');
      if (firstAfter) anchorBarEl.insertBefore(exhJump, firstAfter);
      else anchorBarEl.appendChild(exhJump);
    }
    const exhSec = domEl('section', 'j-sec j-sec-wide');
    exhSec.id = 'journal-exhibits';
    exhSec.setAttribute('aria-label', 'Interactive Exhibits Museum Wing');
    const exhHdr = domEl('div', 'tel-sec-hdr');
    const exhTitle = domEl('span', '', 'INTERACTIVE EXHIBITS ');
    exhTitle.appendChild(domEl('small', '', '(hands-on physics, computation & silicon dissectors · click any card to launch)'));
    const exhActions = domEl('div', 'tel-hdr-actions');
    const openAllBtn = domEl('button', 'btn btn-xs', 'OPEN EXHIBITS GALLERY ↗');
    openAllBtn.type = 'button';
    openAllBtn.addEventListener('click', () => { location.hash = '#exhibits'; });
    exhActions.appendChild(openAllBtn);
    exhHdr.append(exhTitle, exhActions);
    const exhFilters = domEl('div', 'j-exh-filters');
    const exhGrid = domEl('div', 'j-exh-grid');
    exhSec.append(exhHdr, exhFilters, exhGrid);
    const briefSec = rootEl.querySelector('#journal-brief');
    if (briefSec && briefSec.parentNode) briefSec.parentNode.insertBefore(exhSec, briefSec.nextSibling);
    else shellEl.prepend(exhSec);

    const mountExhibitsWing = (exhDoc) => {
      const items = Array.isArray(exhDoc?.exhibits) ? exhDoc.exhibits : [];
      if (!items.length) {
        exhFilters.textContent = '';
        exhGrid.replaceChildren(domEl('div', 'j-empty', 'Exhibits catalog unavailable.'));
        return;
      }
      let activePillar = 'all';
      const pillarList = [['all', 'ALL']];
      const seenP = new Set();
      for (const it of items) {
        if (it.pillar && !seenP.has(it.pillar)) {
          seenP.add(it.pillar);
          pillarList.push([it.pillar, it.pillar_label || it.pillar]);
        }
      }
      const renderExhWing = () => {
        exhFilters.textContent = '';
        for (const [pid, plbl] of pillarList) {
          const b = domEl('button', `fbtn${pid === activePillar ? ' active' : ''}`, plbl);
          b.type = 'button';
          b.addEventListener('click', () => { activePillar = pid; renderExhWing(); });
          exhFilters.appendChild(b);
        }
        const shown = activePillar === 'all'
          ? items
          : items.filter((it) => it.pillar === activePillar || (Array.isArray(it.pillars) && it.pillars.includes(activePillar)));
        exhGrid.textContent = '';
        for (const it of shown) {
          const card = domEl('button', 'j-exh-card');
          card.type = 'button';
          card.dataset.exhibitSlug = it.slug;
          const top = domEl('div', 'j-exh-card-top');
          top.append(
            domEl('span', 'j-exh-idx', it.index || ''),
            domEl('span', 'j-exh-pillar', it.pillar_label || 'Exhibit')
          );
          const ttl = domEl('div', 'j-exh-title', it.title || it.slug);
          const desc = domEl('p', 'j-exh-blurb', it.journal_blurb || '');
          const foot = domEl('div', 'j-exh-foot');
          foot.append(
            domEl('span', 'j-exh-launch', 'LAUNCH INTERACTIVE ↗')
          );
          card.append(top, ttl, desc, foot);
          card.addEventListener('click', () => { location.hash = `#exhibits/${it.slug}`; });
          exhGrid.appendChild(card);
        }
      };
      renderExhWing();
    };
    mountExhibitsWing(firstExhibits);
  }

  // Best-effort background pull of any live [DISPATCH] checkpoint cards from the forever live log
  if (typeof fetch === 'function') {
    fetch('/?log=live&room=main&kind=dispatch&limit=12')
      .then((r) => (r.ok ? r.json() : null))
      .then((doc) => {
        const evs = Array.isArray(doc?.events) ? doc.events : [];
        const parsed = [];
        for (let i = evs.length - 1; i >= 0; i--) {
          const dp = parseLiveDispatchLine(evs[i]);
          if (dp) parsed.push(dp);
          if (parsed.length >= 4) break;
        }
        if (!doc) return;
        liveDispatches = parsed;
        renderDispatches();
        renderBrief(rows);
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
    renderDispatches();
    renderHistory();
  }
  window.addEventListener('ppl:view-change', (ev) => {
    if (ev.detail?.view === 'journal') reloadMissing();
  });

  return {
    chronicleDoc,
    focusMilestone(msId = milestones[0]?.id) {
      if (msId) setActiveMilestone(msId, true);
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
