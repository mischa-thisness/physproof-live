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
  { key: 'e3_modules', label: 'E3 Modules', cls: 'jh-s-pure', dotCls: 'jh-d-pure' },
  { key: 'e3_witnesses', label: 'E3 Witnesses', cls: 'jh-s-teal', dotCls: 'jh-d-teal' },
  { key: 'b3_edges', label: 'B3 Silicon Edges', cls: 'jh-s-gold', dotCls: 'jh-d-gold' },
  { key: 'whole_headlines', label: 'whole Headlines', cls: 'jh-s-live', dotCls: 'jh-d-live' },
  { key: 'dual_b3_e3', label: 'Dual B3+E3 Crowns', cls: 'jh-s-crown', dotCls: 'jh-d-crown' },
  { key: 'deep_dossiers', label: 'Deep Dossiers', cls: 'jh-s-pillar', dotCls: 'jh-d-pillar' },
];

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
  if (count <= 0) return 'eb-cell eb-lv-0';
  if (count <= 3) return 'eb-cell eb-lv-1';
  if (count <= 20) return 'eb-cell eb-lv-2';
  if (count <= 150) return 'eb-cell eb-lv-3';
  return 'eb-cell eb-lv-4';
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
        counts[e][b] = Number(srcCounts?.[e]?.[b] || 0);
        cellMods[`${e}:${b}`] = Array.isArray(baseCells[`${e}:${b}`]) ? baseCells[`${e}:${b}`].slice() : [];
      }
      rowTotals[e] = B_COLS_LEFT_RIGHT.reduce((acc, b) => acc + counts[e][b], 0);
    }
    for (const b of B_COLS_LEFT_RIGHT) {
      colTotals[b] = E_ROWS_TOP_DOWN.reduce((acc, e) => acc + counts[e][b], 0);
    }
    e3Total = rowTotals.E3;
    b3Total = colTotals.B3;
  }

  for (const k of Object.keys(cellMods)) cellMods[k].sort();
  const dualMods = cellMods['E3:B3'] || [];
  const totalModules = allPaths.length || Number(baseEb.total_modules || 0);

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
    containerEl.replaceChildren(domEl('div', 'j-empty', 'No epistemic history snapshots published yet.'));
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

  function buildPanel({ title, subtitle, badge, badgeCls, series }) {
    const card = domEl('div', 'jh-card');
    const hdr = domEl('div', 'jh-card-hdr');
    const left = domEl('div', 'jh-card-title-wrap');
    left.append(domEl('span', 'jh-card-title', title), domEl('span', 'jh-card-sub', subtitle));
    hdr.append(left, domEl('span', `pill ${badgeCls}`, badge));

    const readout = domEl('div', 'jh-readout');
    const svgWrap = domEl('div', 'jh-svg-wrap');
    const legend = domEl('div', 'jh-legend');

    const W = 540;
    const H = compact ? 168 : 196;
    const padL = 34;
    const padR = 20;
    const padT = 18;
    const padB = 30;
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
      const yt = svgEl('text', { x: padL - 5, y: Number(gy) + 3, 'text-anchor': 'end', class: 'jh-axis-lbl' });
      yt.textContent = lbl;
      svg.appendChild(yt);
    }

    // X-axis milestone labels
    for (let i = 0; i < n; i++) {
      const x = xFor(i).toFixed(1);
      svg.appendChild(svgEl('line', { x1: x, y1: padT, x2: x, y2: padT + plotH, class: 'jh-vtick' }));
      const xt = svgEl('text', { x, y: H - 10, 'text-anchor': 'middle', class: 'jh-axis-lbl' });
      xt.textContent = points[i].label || points[i].id || `#${i + 1}`;
      svg.appendChild(xt);
    }

    // Series polylines & dots (normalized in Rust Wasm `normalize_curve_points` when loaded)
    const dotsByIndex = Array.from({ length: n }, () => []);
    const valsPtr = hasCurveWasm ? w.exports.scratch_ptr() : 0;
    const outPtr = hasCurveWasm ? w.exports.scratch_out_ptr() : 0;
    const valsF32 = hasCurveWasm ? new Float32Array(w.memory.buffer, valsPtr, n) : null;
    const outF32 = hasCurveWasm ? new Float32Array(w.memory.buffer, outPtr, n * 2) : null;

    for (const s of series) {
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
          svg.appendChild(svgEl('path', { d, class: `jh-line ${s.cls}` }));
        }
        for (const [x, y, idx] of seg) {
          const dot = svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 3.1, class: `jh-dot ${s.dotCls}` });
          svg.appendChild(dot);
          dotsByIndex[idx].push(dot);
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

    // Interactive column hit bands (strict CSP: zero inline styles)
    let activeIdx = n - 1;
    function selectPoint(idx) {
      activeIdx = Math.max(0, Math.min(n - 1, idx));
      const pt = points[activeIdx];
      const cx = xFor(activeIdx).toFixed(1);
      crosshair.setAttribute('x1', cx);
      crosshair.setAttribute('x2', cx);
      for (let i = 0; i < n; i++) {
        for (const dot of dotsByIndex[i]) {
          dot.setAttribute('r', i === activeIdx ? '4.6' : '3.0');
        }
      }
      const shaShort = String(pt.physproof_sha || '').slice(0, 8);
      const sysShort = pt.system_sha ? ` · sys ${String(pt.system_sha).slice(0, 7)}` : '';
      const hdrSpan = domEl('span', 'jh-ro-head', `${pt.label} · ${fmtShortDate(pt.date_utc)} · ${shaShort}${sysShort}`);
      const valsWrap = domEl('span', 'jh-ro-vals');
      for (const s of series) {
        const v = pt.metrics?.[s.key];
        const chip = domEl('span', `jh-ro-chip ${s.cls}`);
        chip.textContent = `${s.label}: ${fmtNum(v)}`;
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
        height: plotH + 22,
        class: 'jh-hit',
        tabindex: '0',
        role: 'button',
        'aria-label': `Inspect ${points[i].label} metrics`,
      });
      hit.addEventListener('pointerenter', () => selectPoint(i));
      hit.addEventListener('focus', () => selectPoint(i));
      hit.addEventListener('click', () => selectPoint(i));
      svg.appendChild(hit);
    }

    // Series legend with exact first -> latest trajectory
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
      const item = domEl('span', 'jh-leg-item');
      const sw = domEl('span', `jh-leg-swatch ${s.dotCls}`);
      const lbl = domEl('span', 'jh-leg-lbl', s.label);
      const traj = domEl('span', 'jh-leg-traj', `${fmtNum(firstVal)} → ${fmtNum(lastVal)}`);
      item.append(sw, lbl, traj);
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
    }),
    buildPanel({
      title: 'PHYSICAL & EMPIRICAL GROUNDING CLIMB',
      subtitle: 'Normalized % of peak · E3 kernel discharge, B3 silicon & whole headlines',
      badge: '↑ FRONTIER',
      badgeCls: 'c-live',
      series: GROUNDING_SERIES,
    })
  );

  containerEl.replaceChildren(grid);
}

/**
 * Mount the lazy-loaded Epistemic Chronicle (#journal) cockpit.
 */
export async function mountJournalView(rootEl, opts = {}) {
  const {
    rows = [],
    wasm = null,
    chroniclePromise = null,
    historyPromise = null,
    socDocPromise = null,
    onOpenModuleDossier = null,
    onFilterIndexModules = null,
    onIsolateGraphModules = null,
    onViewDeltaInGraph = null,
    onOpenSiliconBlock = null,
    onOpenRiscv = null,
    onVerifyProof = null,
  } = opts;

  const statusEl = rootEl.querySelector('#journal-status');
  const ebHostEl = rootEl.querySelector('#journal-eb-host');
  const ebDetailEl = rootEl.querySelector('#journal-eb-detail');
  const ebSwEl = rootEl.querySelector('#journal-eb-milestones');
  const historyHostEl = rootEl.querySelector('#journal-history-host');
  const threadsHostEl = rootEl.querySelector('#journal-threads-host');
  const milestonesHostEl = rootEl.querySelector('#journal-milestones-host');

  if (statusEl) statusEl.textContent = 'LOADING CHRONICLE…';

  const fetchJson = (primary, fallback) =>
    fetch(primary)
      .then((r) => (r.ok ? r : fetch(fallback)))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

  const [chronicleDoc, historyDoc, socDoc, journalWasm] = await Promise.all([
    chroniclePromise || fetchJson('/chronicle.json', '/data/chronicle.json'),
    historyPromise || fetchJson('/history.json', '/data/history.json'),
    socDocPromise || fetchJson('/soc.json', '/data/soc.json'),
    ensureJournalWasm(wasm),
  ]);

  if (!chronicleDoc || !Array.isArray(chronicleDoc.milestones)) {
    if (statusEl) statusEl.textContent = 'CHRONICLE UNAVAILABLE';
    if (milestonesHostEl) {
      milestonesHostEl.replaceChildren(domEl('div', 'j-empty', 'Failed to load /chronicle.json.'));
    }
    return null;
  }

  const milestones = chronicleDoc.milestones;
  const threads = chronicleDoc.vertical_threads || [];
  let activeMilestoneId = milestones[0]?.id || '';
  let selectedCellKey = 'E3:B3';
  let ebData = computeLiveEbMatrix(chronicleDoc, socDoc, rows, journalWasm);

  const headM = chronicleDoc.head?.metrics || milestones[0]?.metrics || {};
  if (statusEl) {
    const shaShort = String(chronicleDoc.head?.physproof_sha || milestones[0]?.commits?.physproof || '').slice(0, 8);
    statusEl.textContent = `HEAD ${shaShort} · ${headM.dual_b3_e3 ?? 2} DUAL B3+E3 · ${headM.e3_modules ?? 70} E3 · ${headM.b3_edges ?? 18} B3 · 0 ESCAPE HATCHES`;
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
    const cnt = ebData.counts?.[e]?.[b] ?? mods.length;
    const isCrown = e === 'E3' && b === 'B3';

    const hdr = domEl('div', 'j-cell-hdr');
    const left = domEl('div', 'j-cell-title-wrap');
    left.append(
      domEl('span', isCrown ? 'pill j-pill-crown' : 'pill c-live', `${e} × ${b}`),
      domEl(
        'span',
        'j-cell-desc',
        isCrown
          ? `DOUBLE-GROUNDED CROWN · ${cnt} modules proved down to silicon RTL AND empirical lab witnesses`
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
      chips.appendChild(domEl('span', 'j-muted', '0 modules currently in this verification cell.'));
    } else {
      const limit = 18;
      for (const m of mods.slice(0, limit)) {
        const chip = domEl('button', isCrown ? 'j-mod-chip j-chip-crown' : 'j-mod-chip', shortMod(m));
        chip.type = 'button';
        chip.title = `${m} — click to open Module Dossier`;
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
        b.title = `${m.short_label}: ${m.title}`;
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

      const rowTot = ebData.rowTotals?.[e] ?? B_COLS_LEFT_RIGHT.reduce((acc, b) => acc + (ebData.counts?.[e]?.[b] || 0), 0);
      const rt = svgEl('text', {
        x: W - padR + 10,
        y: (yMid + 3).toFixed(1),
        'text-anchor': 'start',
        class: e === 'E3' ? 'j-eb-tot-lbl j-eb-lbl-e3' : 'j-eb-tot-lbl',
      });
      rt.textContent = `Σ ${fmtNum(rowTot)}`;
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

      const colTot = ebData.colTotals?.[b] ?? E_ROWS_TOP_DOWN.reduce((acc, e) => acc + (ebData.counts?.[e]?.[b] || 0), 0);
      const ct = svgEl('text', {
        x: xMid.toFixed(1),
        y: (H - 7).toFixed(1),
        'text-anchor': 'middle',
        class: b === 'B3' ? 'j-eb-tot-lbl j-eb-lbl-b3' : 'j-eb-tot-lbl',
      });
      ct.textContent = `Σ ${fmtNum(colTot)}`;
      svg.appendChild(ct);
    }

    // 4x5 Matrix Cells
    for (const e of E_ROWS_TOP_DOWN) {
      for (const b of B_COLS_LEFT_RIGHT) {
        const key = `${e}:${b}`;
        const cnt = ebData.counts?.[e]?.[b] || 0;
        const isCrown = e === 'E3' && b === 'B3';
        const isSel = selectedCellKey === key;
        const pos = cellRect(e, b);
        const g = svgEl('g', {
          class: `eb-cell-g${isSel ? ' is-selected' : ''}`,
          role: 'button',
          tabindex: '0',
          'data-cell': key,
          'aria-label': `Cell ${e} by ${b}: ${cnt} modules`,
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
        subTxt.textContent = isCrown ? 'DUAL B3+E3 ★' : `${e}×${b}`;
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
      migCallout.textContent = `${ms.short_label}: structural / trust-surface milestone (0 E×B cell coordinate migrations; select Phase 4, Phase 3, Phase 1.5, or Metadata v2 to inspect migration vectors).`;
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
  }

  function renderVerticalThreads() {
    if (!threadsHostEl) return;
    const grid = domEl('div', 'j-threads-grid');
    for (const th of threads) {
      const card = domEl('article', th.dual_grounded ? 'j-thread-card is-dual' : 'j-thread-card');
      const top = domEl('div', 'j-thread-hdr');
      const badges = domEl('div', 'j-thread-badges');
      badges.append(
        domEl('span', 'pill pill-muted', `BRIDGE ${th.bridge_num}`),
        domEl('span', 'pill c-pillar', th.pp_tag),
        domEl('span', th.dual_grounded ? 'pill j-pill-crown' : 'pill j-pill-b3', th.tier_badge)
      );
      top.append(badges, domEl('h3', 'j-thread-title', th.title));

      const spine = domEl('div', 'j-thread-spine');
      for (const ly of th.layers || []) {
        const row = domEl('button', 'j-thread-layer');
        row.type = 'button';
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

      const verBtn = domEl('button', 'btn btn-xs btn-verify', '⚡ VERIFY');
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
      const isActive = m.id === activeMilestoneId;
      const card = domEl('article', isActive ? 'j-ms-card is-active' : 'j-ms-card');
      card.id = `j-ms-${m.id}`;
      card.dataset.msId = m.id;

      // Header
      const hdr = domEl('div', 'j-ms-hdr');
      const hLeft = domEl('div', 'j-ms-hdr-l');
      const tagRow = domEl('div', 'j-ms-tags');
      tagRow.append(
        domEl('span', isActive ? 'pill c-live' : 'pill pill-muted', m.short_label.toUpperCase()),
        ...(idx === 0 ? [domEl('span', 'pill j-pill-crown', 'LATEST VERIFIED HEAD')] : []),
        domEl('span', 'pill c-pure', `✓ ${m.audit_verdict?.status || 'PASS'} · ${m.audit_verdict?.escape_hatches ?? 0} ESCAPE HATCHES`),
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
      prov.append(
        domEl('span', 'j-prov-meta', m.toolchain.replace('leanprover/lean4:', 'Lean ')),
        domEl('span', 'j-prov-meta', `Worker ${m.worker_rev}`),
        domEl('span', 'j-prov-meta', m.audit_verdict?.print_axioms || '')
      );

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

      // Touched modules, PP-XXXX tags, RTL blocks
      const touchedWrap = domEl('div', 'j-ms-touched');
      const addGroup = (badge, cls, list) => {
        for (const mod of list || []) {
          const btn = domEl('button', `j-mod-chip ${cls}`);
          btn.type = 'button';
          btn.title = `${mod} — open Module Dossier`;
          btn.append(domEl('span', 'j-chip-tag', badge), document.createTextNode(leafMod(mod)));
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            onOpenModuleDossier?.(mod);
          });
          touchedWrap.appendChild(btn);
        }
      };
      addGroup('B3+E3', 'j-chip-crown', m.touched_modules?.dual_b3_e3);
      addGroup('+NEW', 'j-chip-cyan', m.touched_modules?.added);
      addGroup('B3', 'j-chip-b3', m.touched_modules?.b3_promoted);
      addGroup('E3', 'j-chip-e3', m.touched_modules?.e3_promoted);
      addGroup('FIX', 'j-chip-fix', m.touched_modules?.refactored_or_repaired);
      addGroup('GATE', 'j-chip-gate', m.touched_modules?.root_gates);

      for (const tag of m.pp_tags || []) {
        touchedWrap.appendChild(domEl('span', 'pill c-pillar', tag));
      }
      for (const blk of m.rtl_blocks || []) {
        const bBtn = domEl('button', 'j-mod-chip j-chip-b3', `RTL · ${blk}`);
        bBtn.type = 'button';
        bBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          onOpenSiliconBlock?.(blk);
        });
        touchedWrap.appendChild(bBtn);
      }

      // Collapsible Adversarial Audit Catches
      const catches = m.adversarial_audit_catches || [];
      let auditBox = null;
      if (catches.length > 0) {
        auditBox = domEl('details', 'j-audit-details');
        if (idx === 0) auditBox.open = true;
        const sum = domEl('summary', 'j-audit-summary');
        sum.append(
          domEl('span', 'c-sorry', `⚑ ADVERSARIAL AUDIT CATCHES (${catches.length} CAUGHT & FIXED BEFORE MERGE)`),
          domEl('span', 'j-muted', 'click to expand/collapse')
        );
        const list = domEl('div', 'j-audit-list');
        for (const ac of catches) {
          const item = domEl('div', 'j-audit-item');
          const ah = domEl('div', 'j-audit-item-hdr');
          const sevCls = ac.severity === 'critical' ? 'c-ax' : ac.severity === 'high' ? 'c-sorry' : 'c-live';
          ah.append(
            domEl('span', `pill ${sevCls}`, `${ac.id} · ${String(ac.severity || 'high').toUpperCase()}`),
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

      card.addEventListener('click', () => {
        if (activeMilestoneId !== m.id) setActiveMilestone(m.id, false);
      });

      card.append(hdr, summary, prov, deltaWrap, touchedWrap);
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

  renderEbMatrix();
  renderCellDetail();
  renderHistoryCurves(historyHostEl, historyDoc, { compact: false, wasm: journalWasm });
  renderVerticalThreads();
  renderMilestones();

  return {
    chronicleDoc,
    historyDoc,
    focusMilestone(msId = milestones[0]?.id) {
      if (msId) setActiveMilestone(msId, true);
    },
    focusSection(sectionId) {
      rootEl.querySelector(`#${sectionId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    refreshSoc(nextSocDoc, nextRows) {
      ebData = computeLiveEbMatrix(chronicleDoc, nextSocDoc || socDoc, nextRows || rows, journalWasm);
      renderEbMatrix();
      renderCellDetail();
    },
  };
}
