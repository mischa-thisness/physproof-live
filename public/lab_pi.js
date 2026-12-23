// PhysProof Live — Strictly Lazy #lab/pi Cockpit (The pi Lab: Equidistribution, Irrationality & Borel Normality)
// Zero cold-boot bytes on / · Zero DO RPCs · Reuses ui.wasm + kernel.wasm · Zero inline styles · Zero innerHTML · Strict CSP.
const { loadUiWasm } = await import(`./ui_wasm.js${new URL(import.meta.url).search}`);
const { MISSING, fig, fixed, has, percentOf, plain, ratioOf, sumOf } = await import(`./figures.js${new URL(import.meta.url).search}`);

const compact = (value) => fig(value, (n) => n.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 2 }));
const signed = (value) => fig(value, (n) => `${n >= 0 ? '+' : ''}${n}`);
const scientific = (value) => fig(value, (n) => n.toExponential(2));
/** 100,000,000 as 10⁸, any other number in full. */
const powerOfTen = (value) => fig(value, (n) => {
  const power = Math.log10(n);
  return Number.isInteger(power) ? `10${[...String(power)].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d] ?? '⁻').join('')}` : n.toLocaleString('en-US');
});

const SVG_NS = 'http://www.w3.org/2000/svg';
const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

function ensurePiLabCss() {
  if (typeof document === 'undefined' || document.getElementById('lab-pi-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lab-pi-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_pi.css');
  document.head.appendChild(link);
}

function domEl(tag, cls = '', text = null) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  return node;
}

export function statusPillMeta(status) {
  const s = String(status || 'IN PROGRESS').toUpperCase();
  if (s === 'PROVED & KERNEL-VERIFIED') return { label: s, pillCls: 'pi-pill pi-st-proved', cardCls: 'is-proved', key: 'proved' };
  if (s === 'COLAB FALSIFIED') return { label: s, pillCls: 'pi-pill pi-st-falsified', cardCls: 'is-falsified', key: 'falsified' };
  if (s === 'UNDER AUDIT') return { label: s, pillCls: 'pi-pill pi-st-audit', cardCls: 'is-audit', key: 'audit' };
  if (s === 'PINNED FRONTIER OBSTRUCTION') return { label: s, pillCls: 'pi-pill pi-st-obstruction', cardCls: 'is-obstruction', key: 'obstruction' };
  if (s === 'EMPIRICAL BASELINE') return { label: s, pillCls: 'pi-pill pi-st-empirical', cardCls: 'is-empirical', key: 'empirical' };
  return { label: s, pillCls: 'pi-pill pi-st-progress', cardCls: 'is-progress', key: 'progress' };
}

/**
 * Execute bare-metal #![no_std] Rust Wasm BBP Hex & Binary Spigot (`ui.wasm::pi_bbp_span`).
 */
export function runBbpHexSpigot(uiWasm, offset = 0, chunks = 2, checkpoints = []) {
  const d = Math.max(0, Math.min(100_000_000, Math.floor(Number(offset) || 0)));
  const c = Math.max(1, Math.min(16, Math.floor(Number(chunks) || 1)));
  const dLo = d >>> 0;
  const dHi = Math.floor(d / 4294967296) >>> 0;
  const t0 = performance.now();
  const nWritten = uiWasm.pi_bbp_span(dLo, dHi, c);
  const elapsedMs = performance.now() - t0;
  const words = new Uint32Array(uiWasm.memory.buffer, uiWasm.out_ptr(), nWritten);
  const hexGroups = [];
  const binGroups = [];
  for (let i = 0; i < nWritten; i++) {
    const w = words[i] >>> 0;
    hexGroups.push(w.toString(16).toUpperCase().padStart(8, '0'));
    binGroups.push(w.toString(2).padStart(32, '0'));
  }
  const hex = hexGroups.join('');
  const first8 = hexGroups[0] || '';
  const cp = (Array.isArray(checkpoints) ? checkpoints : []).find((x) => x.d === d) || null;
  const matchedCheckpoint = cp ? { ...cp, exactMatch: first8 === String(cp.hex8 || '').toUpperCase() } : null;
  return {
    offset: d,
    chunks: nWritten,
    hex,
    hexGroups,
    binary: binGroups.join(' '),
    approxDecimalDepth: Math.max(1, Math.round(d * Math.log10(16))),
    elapsedMs,
    matchedCheckpoint,
  };
}

/**
 * Execute bare-metal #![no_std] Rust Wasm Bailey-Crandall Chaotic Attractor Explorer (`ui.wasm::pi_bailey_crandall_run`).
 */
export function runBaileyCrandallExplorer(uiWasm, opts = {}) {
  const exactMode = opts.exactMode !== false;
  const steps = Math.max(16, Math.min(exactMode ? 2048 : 50000, Math.floor(Number(opts.steps) || (exactMode ? 512 : 4096))));
  const harmonic = Math.max(1, Math.min(32, Math.floor(Number(opts.harmonic) || 1)));
  const bins = Math.max(4, Math.min(32, Math.floor(Number(opts.bins) || 16)));
  const t0 = performance.now();
  const sampleCount = uiWasm.pi_bailey_crandall_run(steps, harmonic, bins, exactMode ? 1 : 0);
  const elapsedMs = performance.now() - t0;

  const outPtr = uiWasm.out_ptr();
  const hist = [...new Uint32Array(uiWasm.memory.buffer, outPtr, bins)];
  const meta = new Float64Array(uiWasm.memory.buffer, outPtr + 128, 8);
  const bulkPtr = uiWasm.bulk_ptr(sampleCount * 48);
  const rawPts = new Float64Array(uiWasm.memory.buffer, bulkPtr, sampleCount * 6);
  const checkpoints = [];
  for (let i = 0; i < sampleCount; i++) {
    const p = i * 6;
    checkpoints.push({
      k: rawPts[p],
      re: rawPts[p + 1],
      im: rawPts[p + 2],
      diaphBc: rawPts[p + 3],
      diaphLin: rawPts[p + 4],
      tail: rawPts[p + 5],
    });
  }
  return {
    steps,
    harmonic,
    bins,
    exactMode,
    elapsedMs,
    hist,
    finalX: meta[0],
    weylRe: meta[1],
    weylIm: meta[2],
    weylMag: meta[3],
    sqrtNMag: Math.sqrt(steps) * meta[3],
    diaphBc: meta[4],
    diaphLin: meta[5],
    finalTail: meta[6],
    chi2: meta[7],
    checkpoints,
  };
}

/**
 * Execute bare-metal #![no_std] Rust Wasm side-by-side Counter-Barrier Visualizer (`ui.wasm::pi_counter_barrier_run`)
 * comparing real pi's `baileyCrandallOrbit` against Lean-proved `HypothesisABarrier.barrierOrbit`.
 */
export function runCounterBarrierVisualizer(uiWasm, opts = {}) {
  const exactPi = opts.exactPi !== false;
  const steps = Math.max(16, Math.min(exactPi ? 2048 : 16384, Math.floor(Number(opts.steps) || (exactPi ? 512 : 4096))));
  const harmonic = Math.max(1, Math.min(32, Math.floor(Number(opts.harmonic) || 1)));
  const t0 = performance.now();
  const sampleCount = uiWasm.pi_counter_barrier_run(steps, harmonic, exactPi ? 1 : 0);
  const elapsedMs = performance.now() - t0;

  const outPtr = uiWasm.out_ptr();
  const piHist = [...new Uint32Array(uiWasm.memory.buffer, outPtr, 16)];
  const barHist = [...new Uint32Array(uiWasm.memory.buffer, outPtr + 64, 16)];
  const meta = new Float64Array(uiWasm.memory.buffer, outPtr + 128, 18);
  const bulkPtr = uiWasm.bulk_ptr(sampleCount * 64);
  const rawPts = new Float64Array(uiWasm.memory.buffer, bulkPtr, sampleCount * 8);
  const checkpoints = [];
  for (let i = 0; i < sampleCount; i++) {
    const p = i * 8;
    checkpoints.push({
      k: rawPts[p],
      piRe: rawPts[p + 1],
      piIm: rawPts[p + 2],
      barRe: rawPts[p + 3],
      barIm: rawPts[p + 4],
      piHs1: rawPts[p + 5],
      barHs1: rawPts[p + 6],
      barX: rawPts[p + 7],
    });
  }
  return {
    steps,
    harmonic,
    exactPi,
    elapsedMs,
    pi: {
      hist: piHist,
      finalX: meta[0],
      weylRe: meta[1],
      weylIm: meta[2],
      weylMag: meta[3],
      chi2: meta[4],
      hotspotK1: meta[5],
      hotspotK2: meta[6],
      lastKick: meta[7],
    },
    barrier: {
      hist: barHist,
      finalX: meta[8],
      weylRe: meta[9],
      weylIm: meta[10],
      weylMag: meta[11],
      chi2: meta[12],
      hotspotK1: meta[13],
      hotspotK2: meta[14],
      maxX: meta[15],
      bin1Spikes: Math.round(meta[16]),
      emptyBins: Math.round(meta[17]),
    },
    checkpoints,
  };
}

function buildHistSvg(hist, steps) {
  const W = 280;
  const H = 148;
  const padL = 28;
  const padR = 8;
  const padT = 14;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const bins = hist.length || 16;
  const exp = steps / bins;
  const maxC = Math.max(exp * 1.45, ...hist, 1);

  const svg = svgEl('svg', {
    class: 'pi-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Bailey-Crandall orbit density histogram across 16 hex intervals',
  });

  const yExp = padT + plotH - (exp / maxC) * plotH;
  svg.appendChild(svgEl('line', { x1: padL, y1: yExp.toFixed(1), x2: W - padR, y2: yExp.toFixed(1), class: 'pi-svg-ref' }));
  const tExp = svgEl('text', { x: padL - 4, y: (yExp + 3).toFixed(1), class: 'pi-svg-axis', 'text-anchor': 'end' });
  tExp.textContent = String(Math.round(exp));
  svg.appendChild(tExp);

  const bw = plotW / bins;
  for (let i = 0; i < bins; i++) {
    const h = (hist[i] / maxC) * plotH;
    const x = padL + i * bw + 1;
    const y = padT + plotH - h;
    svg.appendChild(svgEl('rect', {
      x: x.toFixed(1),
      y: y.toFixed(1),
      width: Math.max(2, bw - 2).toFixed(1),
      height: Math.max(1, h).toFixed(1),
      rx: '1',
      class: hist[i] >= exp ? 'pi-svg-bar' : 'pi-svg-bar-lo',
    }));
    if (bins <= 16 && (i % 2 === 0 || i === bins - 1)) {
      const lbl = svgEl('text', { x: (padL + (i + 0.5) * bw).toFixed(1), y: (H - 7).toFixed(1), class: 'pi-svg-axis', 'text-anchor': 'middle' });
      lbl.textContent = i.toString(16).toUpperCase();
      svg.appendChild(lbl);
    }
  }
  return svg;
}

function buildWeylSpiralSvg(checkpoints) {
  const W = 280;
  const H = 148;
  const cx = W * 0.5;
  const cy = H * 0.5;
  const R = 58;
  let maxR = 0.25;
  for (const pt of checkpoints) {
    const r = Math.hypot(pt.re, pt.im);
    if (r > maxR) maxR = r;
  }
  const scale = R / Math.min(1.05, maxR * 1.12);

  const svg = svgEl('svg', {
    class: 'pi-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Weyl exponential-sum spiral in the complex plane converging toward origin',
  });

  svg.appendChild(svgEl('circle', { cx, cy, r: R, class: 'pi-svg-circle' }));
  svg.appendChild(svgEl('circle', { cx, cy, r: (R * 0.5).toFixed(1), class: 'pi-svg-ref' }));
  svg.appendChild(svgEl('line', { x1: cx - R - 6, y1: cy, x2: cx + R + 6, y2: cy, class: 'pi-svg-grid' }));
  svg.appendChild(svgEl('line', { x1: cx, y1: cy - R - 6, x2: cx, y2: cy + R + 6, class: 'pi-svg-grid' }));

  const ptsStr = checkpoints
    .map((pt) => `${(cx + pt.re * scale).toFixed(1)},${(cy - pt.im * scale).toFixed(1)}`)
    .join(' ');
  if (ptsStr) {
    svg.appendChild(svgEl('polyline', { points: ptsStr, class: 'pi-svg-spiral' }));
    const p0 = checkpoints[0];
    const pN = checkpoints[checkpoints.length - 1];
    svg.appendChild(svgEl('circle', {
      cx: (cx + p0.re * scale).toFixed(1),
      cy: (cy - p0.im * scale).toFixed(1),
      r: '2.6',
      class: 'pi-svg-dot-start',
    }));
    svg.appendChild(svgEl('circle', {
      cx: (cx + pN.re * scale).toFixed(1),
      cy: (cy - pN.im * scale).toFixed(1),
      r: '3.2',
      class: 'pi-svg-dot-end',
    }));
  }

  const tOrg = svgEl('text', { x: cx + R + 10, y: cy + 3, class: 'pi-svg-axis' });
  tOrg.textContent = 'Re';
  const tIm = svgEl('text', { x: cx + 4, y: 12, class: 'pi-svg-axis' });
  tIm.textContent = 'Im';
  const tRad = svgEl('text', { x: 8, y: H - 6, class: 'pi-svg-axis' });
  tRad.textContent = `R=${(R / scale).toFixed(2)}`;
  svg.append(tOrg, tIm, tRad);
  return svg;
}

function buildDiscrepancySvg(checkpoints, maxSteps) {
  const W = 280;
  const H = 148;
  const padL = 34;
  const padR = 10;
  const padT = 18;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const logXMin = 0;
  const logXMax = Math.max(1.5, Math.log10(Math.max(10, maxSteps)));
  const logYMin = -4.5;
  const logYMax = 0.0;

  const mapX = (k) => padL + ((Math.log10(Math.max(1, k)) - logXMin) / (logXMax - logXMin)) * plotW;
  const mapY = (v) => {
    const lv = Math.max(logYMin, Math.min(logYMax, Math.log10(Math.max(1e-6, v))));
    return padT + ((logYMax - lv) / (logYMax - logYMin)) * plotH;
  };

  const svg = svgEl('svg', {
    class: 'pi-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Log-log discrepancy decay comparing linear n pi rotation against chaotic Bailey-Crandall orbit',
  });

  for (const ly of [0, -1, -2, -3, -4]) {
    const y = padT + ((logYMax - ly) / (logYMax - logYMin)) * plotH;
    svg.appendChild(svgEl('line', { x1: padL, y1: y.toFixed(1), x2: W - padR, y2: y.toFixed(1), class: 'pi-svg-grid' }));
    const lbl = svgEl('text', { x: padL - 4, y: (y + 3).toFixed(1), class: 'pi-svg-axis', 'text-anchor': 'end' });
    lbl.textContent = `10^${ly}`;
    svg.appendChild(lbl);
  }

  // Reference slopes N^(-1/2) and N^(-1)
  const refHalf = `${mapX(1).toFixed(1)},${mapY(0.75).toFixed(1)} ${mapX(maxSteps).toFixed(1)},${mapY(0.75 / Math.sqrt(maxSteps)).toFixed(1)}`;
  const refOne = `${mapX(1).toFixed(1)},${mapY(0.75).toFixed(1)} ${mapX(maxSteps).toFixed(1)},${mapY(0.75 / maxSteps).toFixed(1)}`;
  svg.appendChild(svgEl('polyline', { points: refHalf, class: 'pi-svg-slope-half' }));
  svg.appendChild(svgEl('polyline', { points: refOne, class: 'pi-svg-slope-1' }));

  const bcPts = checkpoints.map((pt) => `${mapX(pt.k).toFixed(1)},${mapY(pt.diaphBc).toFixed(1)}`).join(' ');
  const linPts = checkpoints.map((pt) => `${mapX(pt.k).toFixed(1)},${mapY(pt.diaphLin).toFixed(1)}`).join(' ');
  if (bcPts) svg.appendChild(svgEl('polyline', { points: bcPts, class: 'pi-svg-curve-bc' }));
  if (linPts) svg.appendChild(svgEl('polyline', { points: linPts, class: 'pi-svg-curve-lin' }));

  const leg1 = svgEl('text', { x: padL + 4, y: 12, class: 'pi-svg-leg-bc' });
  leg1.textContent = '― x_n (~N^-½)';
  const leg2 = svgEl('text', { x: padL + 96, y: 12, class: 'pi-svg-leg-lin' });
  leg2.textContent = '― {nπ} (~N^-1)';
  const xEnd = svgEl('text', { x: W - padR, y: H - 5, class: 'pi-svg-axis', 'text-anchor': 'end' });
  xEnd.textContent = `N=${maxSteps.toLocaleString('en-US')}`;
  const xBeg = svgEl('text', { x: padL, y: H - 5, class: 'pi-svg-axis' });
  xBeg.textContent = 'N=1';
  svg.append(leg1, leg2, xBeg, xEnd);
  return svg;
}

/** How many times smaller the Weyl sum of the linear rotation is. */
const weylGap = (checkpoint) => fig(ratioOf(checkpoint.S1_bc, checkpoint.S1_lin), (n) => `${Math.round(n).toLocaleString('en-US')}×`);

function buildColabSweepSvg(checkpoints) {
  const W = 520;
  const H = 165;
  const padL = 42;
  const padR = 14;
  const padT = 20;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const logXMin = 2;
  const logXMax = 8;
  const logYMin = -8.2;
  const logYMax = -0.8;

  const mapX = (n) => padL + ((Math.log10(Math.max(100, n)) - logXMin) / (logXMax - logXMin)) * plotW;
  const mapY = (v) => {
    const lv = Math.max(logYMin, Math.min(logYMax, Math.log10(Math.max(1e-9, v))));
    return padT + ((logYMax - lv) / (logYMax - logYMin)) * plotH;
  };

  const svg = svgEl('svg', {
    class: 'pi-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Google Colab log-log scaling of Weyl |S_1| for Bailey-Crandall x_n versus linear rotation n pi',
  });

  for (const ly of [-1, -3, -5, -7]) {
    const y = padT + ((logYMax - ly) / (logYMax - logYMin)) * plotH;
    svg.appendChild(svgEl('line', { x1: padL, y1: y.toFixed(1), x2: W - padR, y2: y.toFixed(1), class: 'pi-svg-grid' }));
    const t = svgEl('text', { x: padL - 5, y: (y + 3).toFixed(1), class: 'pi-svg-axis', 'text-anchor': 'end' });
    t.textContent = `10^${ly}`;
    svg.appendChild(t);
  }
  for (const lx of [2, 4, 6, 8]) {
    const x = padL + ((lx - logXMin) / (logXMax - logXMin)) * plotW;
    svg.appendChild(svgEl('line', { x1: x.toFixed(1), y1: padT, x2: x.toFixed(1), y2: padT + plotH, class: 'pi-svg-grid' }));
    const t = svgEl('text', { x: x.toFixed(1), y: H - 7, class: 'pi-svg-axis', 'text-anchor': 'middle' });
    t.textContent = `10^${lx}`;
    svg.appendChild(t);
  }

  const line = (key) => checkpoints.filter((c) => has(c.N, c[key]));
  const pointsOf = (key) => line(key).map((c) => `${mapX(c.N).toFixed(1)},${mapY(c[key]).toFixed(1)}`).join(' ');
  const ptsBc = pointsOf('S1_bc');
  const ptsLin = pointsOf('S1_lin');
  const ptsTr = pointsOf('transfer_diff');

  if (ptsTr) svg.appendChild(svgEl('polyline', { points: ptsTr, class: 'pi-svg-ref' }));
  if (ptsBc) svg.appendChild(svgEl('polyline', { points: ptsBc, class: 'pi-svg-curve-bc' }));
  if (ptsLin) svg.appendChild(svgEl('polyline', { points: ptsLin, class: 'pi-svg-curve-lin' }));

  for (const [key, cls] of [['S1_bc', 'pi-svg-bar'], ['S1_lin', 'pi-svg-bar-hi']]) {
    for (const c of line(key)) {
      svg.appendChild(svgEl('circle', { cx: mapX(c.N).toFixed(1), cy: mapY(c[key]).toFixed(1), r: '2.3', class: cls }));
    }
  }

  const last = checkpoints[checkpoints.length - 1];
  const l1 = svgEl('text', { x: padL + 4, y: 12, class: 'pi-svg-leg-bc' });
  l1.textContent = `― |S₁(x_n)| BC (${scientific(last.S1_bc)} @ ${powerOfTen(last.N)})`;
  const l2 = svgEl('text', { x: padL + 205, y: 12, class: 'pi-svg-leg-lin' });
  l2.textContent = `― |S₁(nπ)| Linear (${scientific(last.S1_lin)} · ${weylGap(last)}↓)`;
  svg.append(l1, l2);
  return svg;
}

function buildDigit10MSvg({ total_digits: total, single_digit_chi2: chi } = {}) {
  const W = 480;
  const H = 146;
  const padL = 42;
  const padR = 12;
  const padT = 18;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxAbs = 1400;
  const midY = padT + plotH * 0.5;

  const svg = svgEl('svg', {
    class: 'pi-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'How far the count of each decimal digit is from an even share',
  });

  svg.appendChild(svgEl('line', { x1: padL, y1: midY.toFixed(1), x2: W - padR, y2: midY.toFixed(1), class: 'pi-svg-ref' }));
  for (const [val, lbl] of [[1000, '+1k'], [0, '0'], [-1000, '-1k']]) {
    const y = midY - (val / maxAbs) * (plotH * 0.5);
    svg.appendChild(svgEl('line', { x1: padL, y1: y.toFixed(1), x2: W - padR, y2: y.toFixed(1), class: 'pi-svg-grid' }));
    const t = svgEl('text', { x: padL - 5, y: (y + 3).toFixed(1), class: 'pi-svg-axis', 'text-anchor': 'end' });
    t.textContent = lbl;
    svg.appendChild(t);
  }

  const slot = plotW / 10;
  const bw = slot * 0.58;
  for (const row of (chi?.per_digit || []).filter((r) => has(r.d, r.dev))) {
    const cx = padL + (row.d + 0.5) * slot;
    const h = Math.abs(row.dev / maxAbs) * (plotH * 0.5);
    const y = row.dev >= 0 ? midY - h : midY;
    svg.appendChild(svgEl('rect', {
      x: (cx - bw * 0.5).toFixed(1),
      y: y.toFixed(1),
      width: bw.toFixed(1),
      height: Math.max(2, h).toFixed(1),
      rx: '1.5',
      class: row.dev >= 0 ? 'pi-svg-bar-hi' : 'pi-svg-bar-lo',
    }));
    const td = svgEl('text', { x: cx.toFixed(1), y: H - 8, class: 'pi-svg-lbl', 'text-anchor': 'middle' });
    td.textContent = String(row.d);
    const tv = svgEl('text', {
      x: cx.toFixed(1),
      y: (row.dev >= 0 ? y - 3 : y + h + 9).toFixed(1),
      class: 'pi-svg-axis',
      'text-anchor': 'middle',
    });
    tv.textContent = `${row.dev >= 0 ? '+' : ''}${row.dev}`;
    svg.append(td, tv);
  }
  const hdr = svgEl('text', { x: padL + 4, y: 11, class: 'pi-svg-axis' });
  hdr.textContent = `Deviation from ${fig(ratioOf(total, 10))} per digit (N = ${fig(total)} · χ² = ${fig(chi?.chi2, fixed(3))}, p = ${plain(chi?.p_value)})`;
  svg.appendChild(hdr);
  return svg;
}

function buildBarrierHistSvg(hist, steps, isBarrier) {
  const W = 280;
  const H = 148;
  const padL = 32;
  const padR = 8;
  const padT = 16;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const exp = steps / 16;
  const maxC = isBarrier ? Math.max(steps, ...hist, 1) : Math.max(exp * 1.6, ...hist, 1);

  const svg = svgEl('svg', {
    class: 'pi-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': isBarrier
      ? 'Counter-barrier orbit 16-bin hex histogram collapsing into bin 0 with 14 empty bins'
      : 'Real pi Bailey-Crandall orbit 16-bin hex histogram staying flat near uniform N/16',
  });

  const yExp = padT + plotH - (exp / maxC) * plotH;
  svg.appendChild(svgEl('line', { x1: padL, y1: yExp.toFixed(1), x2: W - padR, y2: yExp.toFixed(1), class: 'pi-svg-ref' }));
  const tExp = svgEl('text', { x: padL - 4, y: (yExp + 3).toFixed(1), class: 'pi-svg-axis', 'text-anchor': 'end' });
  tExp.textContent = exp >= 1000 ? `${(exp / 1000).toFixed(1)}k` : String(Math.round(exp));
  svg.appendChild(tExp);

  const bw = plotW / 16;
  if (isBarrier) {
    // Lean-proved upper bound barrierOrbit(n) <= 1/15 = 1.0667 hex bins
    const xCeil = padL + (16 / 15) * bw;
    svg.appendChild(svgEl('line', { x1: xCeil.toFixed(1), y1: padT, x2: xCeil.toFixed(1), y2: padT + plotH, class: 'pi-svg-bound' }));
    const tCeil = svgEl('text', { x: (xCeil + 4).toFixed(1), y: padT + 10, class: 'pi-svg-leg-obs' });
    tCeil.textContent = 'x_n ≤ 1/15 (bins 2..F = 0 forever)';
    svg.appendChild(tCeil);
  }

  for (let i = 0; i < 16; i++) {
    const h = hist[i] > 0 ? Math.max(2, (hist[i] / maxC) * plotH) : 0;
    const x = padL + i * bw + 1;
    const y = padT + plotH - h;
    if (h > 0) {
      const cls = isBarrier
        ? (i === 0 ? 'pi-svg-bar-spike' : 'pi-svg-bar-obs')
        : (hist[i] >= exp ? 'pi-svg-bar' : 'pi-svg-bar-lo');
      svg.appendChild(svgEl('rect', {
        x: x.toFixed(1),
        y: y.toFixed(1),
        width: Math.max(2, bw - 2).toFixed(1),
        height: h.toFixed(1),
        rx: '1',
        class: cls,
      }));
    }
    if (i % 2 === 0 || i === 15) {
      const lbl = svgEl('text', { x: (padL + (i + 0.5) * bw).toFixed(1), y: (H - 7).toFixed(1), class: 'pi-svg-axis', 'text-anchor': 'middle' });
      lbl.textContent = i.toString(16).toUpperCase();
      svg.appendChild(lbl);
    }
  }
  return svg;
}

function buildFixedWeylSpiralSvg(checkpoints, isBarrier) {
  const W = 280;
  const H = 148;
  const cx = W * 0.5;
  const cy = H * 0.5;
  const R = 56;
  const scale = R / 1.05;

  const svg = svgEl('svg', {
    class: 'pi-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': isBarrier
      ? 'Counter-barrier Weyl exponential-sum trajectory pinned near (1, 0) on the unit circle'
      : 'Real pi Weyl exponential-sum spiral converging to the origin (0, 0)',
  });

  svg.appendChild(svgEl('circle', { cx, cy, r: R, class: 'pi-svg-circle' }));
  svg.appendChild(svgEl('circle', { cx, cy, r: (R * 0.5).toFixed(1), class: 'pi-svg-ref' }));
  svg.appendChild(svgEl('line', { x1: cx - R - 6, y1: cy, x2: cx + R + 6, y2: cy, class: 'pi-svg-grid' }));
  svg.appendChild(svgEl('line', { x1: cx, y1: cy - R - 6, x2: cx, y2: cy + R + 6, class: 'pi-svg-grid' }));

  const ptsStr = checkpoints
    .map((pt) => {
      const re = isBarrier ? pt.barRe : pt.piRe;
      const im = isBarrier ? pt.barIm : pt.piIm;
      return `${(cx + re * scale).toFixed(1)},${(cy - im * scale).toFixed(1)}`;
    })
    .join(' ');
  if (ptsStr) {
    svg.appendChild(svgEl('polyline', { points: ptsStr, class: isBarrier ? 'pi-svg-spiral-obs' : 'pi-svg-spiral' }));
    const p0 = checkpoints[0];
    const pN = checkpoints[checkpoints.length - 1];
    svg.appendChild(svgEl('circle', {
      cx: (cx + (isBarrier ? p0.barRe : p0.piRe) * scale).toFixed(1),
      cy: (cy - (isBarrier ? p0.barIm : p0.piIm) * scale).toFixed(1),
      r: '2.5',
      class: 'pi-svg-dot-start',
    }));
    svg.appendChild(svgEl('circle', {
      cx: (cx + (isBarrier ? pN.barRe : pN.piRe) * scale).toFixed(1),
      cy: (cy - (isBarrier ? pN.barIm : pN.piIm) * scale).toFixed(1),
      r: '3.6',
      class: isBarrier ? 'pi-svg-dot-obs' : 'pi-svg-dot-end',
    }));
  }

  const tOrg = svgEl('text', { x: cx + R + 9, y: cy + 3, class: 'pi-svg-axis' });
  tOrg.textContent = '+1';
  const tIm = svgEl('text', { x: cx + 4, y: 12, class: 'pi-svg-axis' });
  tIm.textContent = '+i';
  const tCap = svgEl('text', { x: 8, y: H - 6, class: 'pi-svg-axis' });
  tCap.textContent = isBarrier ? 'Unit circle (pinned → 1)' : 'Unit circle (decays → 0)';
  svg.append(tOrg, tIm, tCap);
  return svg;
}

function buildHotSpotBlowupSvg(checkpoints, maxSteps) {
  const W = 440;
  const H = 148;
  const padL = 36;
  const padR = 12;
  const padT = 18;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const logXMax = Math.max(1.5, Math.log10(Math.max(10, maxSteps)));

  const mapX = (k) => padL + (Math.log10(Math.max(1, k)) / logXMax) * plotW;
  const mapY = (v) => padT + ((16.5 - Math.max(0, Math.min(16.5, v))) / 16.5) * plotH;

  const svg = svgEl('svg', {
    class: 'pi-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Pyateckii-Shapiro Hot-Spot k=1 density ratio comparing real pi relaxing to 1x versus barrierOrbit blowing up toward 16x',
  });

  for (const v of [1, 4, 8, 12, 16]) {
    const y = mapY(v);
    svg.appendChild(svgEl('line', {
      x1: padL,
      y1: y.toFixed(1),
      x2: W - padR,
      y2: y.toFixed(1),
      class: v === 1 ? 'pi-svg-ref' : 'pi-svg-grid',
    }));
    const t = svgEl('text', { x: padL - 4, y: (y + 3).toFixed(1), class: 'pi-svg-axis', 'text-anchor': 'end' });
    t.textContent = `${v}×`;
    svg.appendChild(t);
  }

  const piPts = checkpoints.map((pt) => `${mapX(pt.k).toFixed(1)},${mapY(pt.piHs1).toFixed(1)}`).join(' ');
  const barPts = checkpoints.map((pt) => `${mapX(pt.k).toFixed(1)},${mapY(pt.barHs1).toFixed(1)}`).join(' ');
  if (piPts) svg.appendChild(svgEl('polyline', { points: piPts, class: 'pi-svg-curve-bc' }));
  if (barPts) svg.appendChild(svgEl('polyline', { points: barPts, class: 'pi-svg-curve-obs' }));

  const l1 = svgEl('text', { x: padL + 4, y: 12, class: 'pi-svg-leg-bc' });
  l1.textContent = '― π Hot-Spot (→ 1.0× uniform)';
  const l2 = svgEl('text', { x: padL + 168, y: 12, class: 'pi-svg-leg-obs' });
  l2.textContent = '― barrierOrbit Hot-Spot (→ 16× collapse)';
  const xEnd = svgEl('text', { x: W - padR, y: H - 5, class: 'pi-svg-axis', 'text-anchor': 'end' });
  xEnd.textContent = `N=${maxSteps.toLocaleString('en-US')}`;
  const xBeg = svgEl('text', { x: padL, y: H - 5, class: 'pi-svg-axis' });
  xBeg.textContent = 'N=1 (log k)';
  svg.append(l1, l2, xBeg, xEnd);
  return svg;
}

function buildBarrierSpikesSvg(checkpoints, maxSteps) {
  const W = 440;
  const H = 148;
  const padL = 42;
  const padR = 12;
  const padT = 18;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const yMax = 0.072; // slightly above 1/15 = 0.06667

  const mapX = (k) => padL + ((Math.max(1, k) - 1) / Math.max(1, maxSteps - 1)) * plotW;
  const mapY = (v) => padT + ((yMax - Math.max(0, Math.min(yMax, v))) / yMax) * plotH;

  const svg = svgEl('svg', {
    class: 'pi-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'barrierOrbit iterates trapped below 1/15 with sparse spikes up to 1/16 at quadratic steps k^2+3k+3',
  });

  for (const [val, lbl, cls] of [
    [1 / 15, '1/15', 'pi-svg-bound'],
    [1 / 16, '1/16', 'pi-svg-ref'],
    [0, '0', 'pi-svg-grid'],
  ]) {
    const y = mapY(val);
    svg.appendChild(svgEl('line', { x1: padL, y1: y.toFixed(1), x2: W - padR, y2: y.toFixed(1), class: cls }));
    const t = svgEl('text', { x: padL - 4, y: (y + 3).toFixed(1), class: 'pi-svg-axis', 'text-anchor': 'end' });
    t.textContent = lbl;
    svg.appendChild(t);
  }

  // Also plot exact quadratic spike markers at m = k^2 + 3k + 3 <= maxSteps (where barrierOrbit(m) ≈ 1/16)
  for (let idx = 0; ; idx++) {
    const m = idx * idx + 3 * idx + 3;
    if (m > maxSteps) break;
    const x = mapX(m);
    const yTop = mapY(1 / 16);
    const yBot = mapY(0);
    svg.appendChild(svgEl('line', { x1: x.toFixed(1), y1: yBot.toFixed(1), x2: x.toFixed(1), y2: yTop.toFixed(1), class: 'pi-svg-spiral-obs' }));
    svg.appendChild(svgEl('circle', { cx: x.toFixed(1), cy: yTop.toFixed(1), r: '2.1', class: 'pi-svg-dot-obs' }));
  }

  const l1 = svgEl('text', { x: padL + 4, y: 12, class: 'pi-svg-leg-bar' });
  l1.textContent = '● Quadratic spikes m = k²+3k+3 hitting 1/16 (∞ cluster points {16⁻ʳ}, ≤ 1/15)';
  const xBeg = svgEl('text', { x: padL, y: H - 5, class: 'pi-svg-axis' });
  xBeg.textContent = 'n=1';
  const xEnd = svgEl('text', { x: W - padR, y: H - 5, class: 'pi-svg-axis', 'text-anchor': 'end' });
  xEnd.textContent = `n=${maxSteps.toLocaleString('en-US')}`;
  svg.append(l1, xBeg, xEnd);
  return svg;
}

export function resolveTargetProofClosures(tgt, proofMap = null) {
  const tm = statusPillMeta(tgt?.status);
  if (tm.key !== 'proved') return [];
  if (Array.isArray(tgt?.proof_closures) && tgt.proof_closures.length) {
    return tgt.proof_closures.filter((pc) => pc && pc.key);
  }
  const fallbackKey = tgt?.proof_key || proofMap?.get?.(tgt?.module)?.key || null;
  return fallbackKey ? [{ key: fallbackKey, label: '' }] : [];
}

export async function mountPiLabPanel(hostEl, hooks = {}) {
  const { onVerifyProof, onOpenSource, onOpenInIndex, onOpenLive, getProofMap } = hooks;
  ensurePiLabCss();
  hostEl.textContent = '';

  const loading = domEl('div', 'lab-loading', 'LOADING /lab-pi.json + ui.wasm BBP & BAILEY–CRANDALL ENGINES…');
  hostEl.appendChild(loading);

  let uiWasm;
  let doc;
  try {
    const [wasmExp, res] = await Promise.all([
      loadUiWasm(),
      fetch(assetUrl('/lab-pi.json')).then((r) => (r.ok ? r : fetch(assetUrl('/data/lab-pi.json')))),
    ]);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    uiWasm = wasmExp;
    doc = await res.json();
  } catch (err) {
    loading.textContent = `Failed to load #lab/pi: ${err.message || err}`;
    return null; // not kept: opening the tab tries again
  }

  hostEl.textContent = '';
  const tip = (el, key) => { if (el && key) el.dataset.tipKey = key; return el; };
  const leanMod = (el, mod, decl = '') => {
    if (el && mod) el.dataset.leanMod = mod;
    if (el && decl) el.dataset.leanDecl = decl;
    return el;
  };
  const PI_TARGET_TIPS = {
    'r1-borel-normality': 'lab.pi.rung1',
    'r1-bailey-crandall': 'lab.pi.bbp_formula',
    'r1-digit-decidability': 'lab.pi.decidability',
    'r1-normal-witness': 'lab.pi.stoneham',
    'r2-openai-audit': 'lab.pi.rung2',
    'r3-hypothesis-a-structural': 'lab.pi.cb_bench',
    'r3-hotspot-polylog': 'lab.pi.polylog',
    'r3-borel-normality-wall': 'lab.pi.rung3',
  };
  const piStatusTipKey = (k) => ({
    proved: 'lab.pi.status_proved',
    falsified: 'lab.pi.status_falsified',
    audit: 'lab.pi.status_audit',
    obstruction: 'lab.pi.status_frontier',
    empirical: 'lab.pi.status_empirical',
    progress: 'lab.pi.status_progress',
  }[k] || 'lab.pi.status_progress');
  const root = domEl('div', 'pi-lab-root');
  const proofMap = typeof getProofMap === 'function' ? getProofMap() : new Map();

  // Compute live scoreboard totals from manifest + proofMap
  const allTargets = (doc.rungs || []).flatMap((r) => r.targets || []);
  const provedCount = allTargets.filter((t) => String(t.status).toUpperCase() === 'PROVED & KERNEL-VERIFIED').length;
  const wasmClosureKeySet = new Set();
  for (const t of allTargets) {
    if (Array.isArray(t.proof_closures) && t.proof_closures.length) {
      for (const pc of t.proof_closures) if (pc?.key) wasmClosureKeySet.add(pc.key);
    } else if (t.proof_key && (t.kernel_verified || proofMap?.has?.(t.module))) {
      wasmClosureKeySet.add(t.proof_key);
    }
  }
  const kernelClosuresCount = wasmClosureKeySet.size;
  const nativeTargets = allTargets.filter((t) => t.native_nanoda?.verified === true);
  const nativeVerifiedCount = nativeTargets.length;
  const nativeDecls = fig(nativeVerifiedCount ? sumOf(nativeTargets, (t) => t.native_nanoda.decls_checked) : undefined);
  const countDispatches = (status) =>
    Array.isArray(doc.dispatches) ? doc.dispatches.filter((d) => String(d.status).toUpperCase() === status).length : undefined;
  const falsifiedCount = countDispatches('COLAB FALSIFIED');
  const provedDispCount = countDispatches('PROVED & KERNEL-VERIFIED');

  // === Epistemic Notice Bar ===
  const notice = tip(domEl('div', 'pi-notice-bar'), 'lab.pi.charter');
  const noticeLeft = domEl('div', '');
  noticeLeft.append(
    domEl('span', 'pi-notice-tag', `EPISTEMIC CONTRACT · WAVE ${fig(doc.wave)}`),
    document.createTextNode(doc.epistemic_notice || '')
  );
  const noticeRight = domEl('div', 'pi-ctrl-row');
  if (onOpenLive) {
    const btnLive = tip(domEl('button', 'btn btn-xs', 'OPEN #LIVE FEED'), 'lab.pi.notebook');
    btnLive.type = 'button';
    btnLive.addEventListener('click', () => onOpenLive());
    noticeRight.appendChild(btnLive);
  }
  notice.append(noticeLeft, noticeRight);

  // === 4-KPI Executive Strip ===
  const kpiStrip = domEl('div', 'pi-kpi-strip');
  const base = doc.empirical_baseline || {};
  const steps = powerOfTen(doc.colab_1e8_sweep?.steps);
  const kpis = [
    [
      'VERIFIED EMPIRICAL BASELINE',
      `${compact(base.total_digits)} dec · ${steps} hex`,
      `χ²=${fig(base.single_digit_chi2?.chi2, fixed(3))} (p=${fig(base.single_digit_chi2?.p_value, fixed(3))}) · ${compact(base.fft_8m?.freq_bins)} FFT bins · Colab ${steps} BC sweep`,
      'c-live',
      'lab.pi.kpi_baseline',
    ],
    [
      'LEAN 4 CAMPAIGN TARGETS',
      allTargets.length ? `${provedCount} / ${allTargets.length} PROVED` : MISSING,
      `${doc.campaign_summary_sub || MISSING} · main@${doc.physproof_main_sha ? String(doc.physproof_main_sha).slice(0, 8) : MISSING}`,
      provedCount > 0 ? 'c-pure' : 'c-sorry',
      'lab.pi.kpi_targets',
    ],
    [
      'COLAB FALSIFICATIONS LOGGED',
      Array.isArray(doc.dispatches) ? `${falsifiedCount} FALSIFIED` : MISSING,
      'Live counterexamples steering Lean 4 /theorem-solve pivots',
      'c-ax',
      'lab.pi.kpi_falsifications',
    ],
    [
      'KERNEL VERIFICATIONS (nanoda_lib)',
      allTargets.length ? `${kernelClosuresCount} WASM · ${nativeVerifiedCount} NATIVE` : MISSING,
      `1-click browser closures + native μ(π)=2 receipt over ${nativeDecls} decls`,
      kernelClosuresCount > 0 || nativeVerifiedCount > 0 ? 'c-pure' : 'c-pillar',
      'lab.pi.kpi_kernel',
    ],
  ];
  for (const [k, v, sub, cls, tk] of kpis) {
    const tile = tip(domEl('div', 'pi-kpi'), tk);
    tile.append(domEl('span', 'pi-kpi-k', k), domEl('span', `pi-kpi-v ${cls}`, v), domEl('span', 'pi-kpi-sub', sub));
    kpiStrip.appendChild(tile);
  }

  // === 3-Rung Campaign Scoreboard ===
  const sbSec = domEl('section', 'lab-card');
  sbSec.setAttribute('aria-label', '3-Rung Campaign Scoreboard');
  const sbHdr = tip(domEl('div', 'pi-sec-hdr'), 'lab.pi.kpi_targets');
  sbHdr.append(
    domEl('span', 'pi-sec-title', '3-RUNG CAMPAIGN SCOREBOARD · EQUIDISTRIBUTION, μ(π) & HYPOTHESIS A'),
    domEl('span', 'pi-sec-sub', 'Honest epistemic status per theorem target · 1-Click nanoda_lib Wasm hook')
  );
  const rungsGrid = domEl('div', 'pi-rungs-grid');
  for (const rung of doc.rungs || []) {
    const col = domEl('div', 'pi-rung-col');
    const rMeta = statusPillMeta(rung.status);
    const rungKey = rung.num === 1 ? 'lab.pi.rung1' : rung.num === 2 ? 'lab.pi.rung2' : 'lab.pi.rung3';
    const rTop = tip(domEl('div', 'pi-rung-top'), rungKey);
    rTop.append(domEl('span', 'pi-rung-num', `RUNG ${fig(rung.num)} · ${rung.owner_lane || ''}`), tip(domEl('span', rMeta.pillCls, rMeta.label), piStatusTipKey(rMeta.key)));
    col.append(rTop, tip(domEl('h3', 'pi-rung-title', rung.title), rungKey), tip(domEl('p', 'pi-rung-sum', rung.summary), rungKey));

    const tgList = domEl('div', 'pi-rung-targets');
    for (const tgt of rung.targets || []) {
      const tm = statusPillMeta(tgt.status);
      const card = domEl('div', `pi-tgt-card ${tm.cardCls}`);
      const hdr = tip(domEl('div', 'pi-tgt-hdr'), PI_TARGET_TIPS[tgt.id] || rungKey);
      hdr.append(domEl('span', 'pi-tgt-title', tgt.title), tip(domEl('span', tm.pillCls, tm.label), piStatusTipKey(tm.key)));
      const plain = tip(domEl('div', 'pi-tgt-plain', tgt.plain_english || ''), PI_TARGET_TIPS[tgt.id] || rungKey);
      const metaRow = domEl('div', 'pi-tgt-meta');
      if (tgt.module) {
        const fullDecl = tgt.decl ? `${tgt.module}.${tgt.decl}` : '';
        metaRow.appendChild(leanMod(domEl('span', 'pi-code-chip', `${tgt.module}${tgt.decl ? '.' + tgt.decl : ''}`), tgt.module, fullDecl));
      }
      if (Array.isArray(tgt.pp_tags) && tgt.pp_tags.length) {
        const ppChip = domEl('span', 'pi-code-chip', tgt.pp_tags.join(' · '));
        ppChip.dataset.leanDecl = tgt.pp_tags[0];
        metaRow.appendChild(ppChip);
      }
      if (Array.isArray(tgt.axioms) && tgt.axioms.length) {
        metaRow.appendChild(tip(domEl('span', 'pi-code-chip', `axioms: [${tgt.axioms.join(', ')}]`), 'lab.quest.axioms'));
      }
      if (tgt.evidence_note) {
        metaRow.appendChild(tip(domEl('span', 'pi-code-chip', tgt.evidence_note), piStatusTipKey(tm.key)));
      } else if (!Array.isArray(tgt.axioms) || !tgt.axioms.length) {
        metaRow.appendChild(tip(domEl('span', 'pi-code-chip', 'audit pending'), 'lab.pi.status_audit'));
      }

      const acts = domEl('div', 'pi-tgt-acts');
      const isProved = tm.key === 'proved';
      const closures = resolveTargetProofClosures(tgt, proofMap);
      if (closures.length) {
        for (const pc of closures) {
          const btnLbl = closures.length === 1 && !pc.label
            ? 'VERIFY IN WASM KERNEL'
            : `VERIFY IN WASM KERNEL · ${pc.label || pc.key}`;
          const btnKernel = tip(domEl('button', 'btn btn-xs btn-verify', btnLbl), 'lab.pi.kpi_kernel');
          btnKernel.type = 'button';
          if (pc.decls_checked || pc.gz_mib) {
            btnKernel.dataset.tipLive = `${pc.decl || pc.key} · ${pc.decls_checked ? pc.decls_checked.toLocaleString('en-US') + ' decls · ' : ''}${pc.gz_mib ? pc.gz_mib + ' MiB gz · ' : ''}${pc.verify_ms ? (pc.verify_ms / 1000).toFixed(2) + 's in kernel.wasm' : 'nanoda_lib 0.4.33'}`;
          }
          btnKernel.addEventListener('click', () => onVerifyProof?.(pc.key));
          acts.appendChild(btnKernel);
        }
      } else if (isProved && tgt.native_nanoda?.verified) {
        const natPill = tip(
          domEl('span', 'pi-pill pi-st-proved', tgt.native_nanoda.badge || 'NATIVE NANODA_LIB 0.4.33 VERIFIED'),
          'lab.pi.kpi_kernel'
        );
        if (tgt.native_nanoda.note) natPill.dataset.tipLive = tgt.native_nanoda.note;
        acts.appendChild(natPill);
      } else {
        const btnKernel = tip(
          domEl(
            'button',
            'btn btn-xs',
            tm.key === 'obstruction'
              ? 'OPEN FRONTIER PROBLEM · UNPROVED IN ZFC'
              : (isProved ? 'COLAB LEAN v4.37.0 + BLIND 3-MODE VERIFIED' : 'AWAITING KERNEL EXPORT')
          ),
          piStatusTipKey(tm.key)
        );
        btnKernel.type = 'button';
        btnKernel.disabled = true;
        acts.appendChild(btnKernel);
      }

      if (tgt.module && isProved && tgt.in_corpus === true) {
        const btnSrc = leanMod(domEl('button', 'btn btn-xs', 'LEAN SOURCE'), tgt.module);
        btnSrc.type = 'button';
        btnSrc.addEventListener('click', () => onOpenSource?.(tgt.module));
        acts.appendChild(btnSrc);
      } else if (tgt.module && onOpenInIndex) {
        const btnIdx = leanMod(domEl('button', 'btn btn-xs', 'SEARCH CORPUS'), tgt.module);
        btnIdx.type = 'button';
        btnIdx.addEventListener('click', () => onOpenInIndex('Equidistribution'));
        acts.appendChild(btnIdx);
      }

      card.append(hdr, plain, metaRow, acts);
      tgList.appendChild(card);
    }
    col.appendChild(tgList);
    rungsGrid.appendChild(col);
  }
  sbSec.append(sbHdr, rungsGrid);

  // === Interactive Bare-Metal Rust Wasm Lab Bench ===
  const benchGrid = domEl('div', 'pi-bench-grid');

  // --- Left: Live BBP Hex & Binary Spigot ---
  const bbpCard = domEl('section', 'lab-card');
  bbpCard.setAttribute('aria-label', 'Live BBP Hex and Binary Spigot in Rust Wasm');
  const bbpHdr = tip(domEl('div', 'lab-card-hdr'), 'lab.pi.bbp_bench');
  bbpHdr.append(
    domEl('span', 'lab-card-title', 'LIVE BBP HEX & BINARY SPIGOT · ui.wasm (#![no_std] RUST)'),
    tip(domEl('span', 'pill c-pure', 'O(log d) SPACE · <5 ms'), 'lab.pi.bbp_space')
  );

  const bbpCtrl = domEl('div', 'pi-ctrl-row');
  const dInput = tip(document.createElement('input'), 'lab.pi.bbp_offset');
  dInput.type = 'number';
  dInput.id = 'pi-bbp-offset';
  dInput.className = 'pi-num-in';
  dInput.min = '0';
  dInput.max = '10000000';
  dInput.step = '1';
  dInput.value = '0';
  dInput.setAttribute('aria-label', 'Zero-indexed hexadecimal digit offset d');

  const cSelect = tip(document.createElement('select'), 'lab.pi.bbp_digits');
  cSelect.id = 'pi-bbp-chunks';
  cSelect.className = 'pi-sel';
  cSelect.setAttribute('aria-label', 'Number of hex digits to compute');
  for (const [val, lbl] of [['1', '8 hex (32 bits)'], ['2', '16 hex (64 bits)'], ['4', '32 hex (128 bits)']]) {
    const o = document.createElement('option');
    o.value = val;
    o.textContent = lbl;
    if (val === '2') o.selected = true;
    cSelect.appendChild(o);
  }
  const btnBbpRun = tip(domEl('button', 'btn btn-xs btn-verify', 'EXTRACT DIGITS'), 'lab.pi.bbp_bench');
  btnBbpRun.type = 'button';
  btnBbpRun.id = 'pi-bbp-run';
  bbpCtrl.append(tip(domEl('span', 'lab-kv-k', 'HEX OFFSET d ='), 'lab.pi.bbp_offset'), dInput, cSelect, btnBbpRun);

  const presets = tip(domEl('div', 'pi-presets'), 'lab.pi.bbp_checkpoints');
  presets.appendChild(domEl('span', 'lab-kv-k', 'CHECKPOINTS:'));
  for (const dVal of [0, 8, 1000, 10000, 100000, 1000000]) {
    const pb = tip(domEl('button', 'btn btn-xs', `d=${dVal.toLocaleString('en-US')}`), 'lab.pi.bbp_checkpoints');
    pb.type = 'button';
    pb.addEventListener('click', () => {
      dInput.value = String(dVal);
      if (dVal >= 100000) cSelect.value = '1';
      updateBbp();
    });
    presets.appendChild(pb);
  }

  const bbpStage = domEl('div', 'pi-bbp-stage');
  const bbpHexLbl = tip(domEl('div', 'pi-bbp-hex-lbl', 'ISOLATED HEXADECIMAL DIGITS OF π'), 'lab.pi.bbp_output');
  const bbpHexOut = tip(domEl('div', 'pi-bbp-hex', '—'), 'lab.pi.bbp_output');
  bbpHexOut.id = 'pi-bbp-hex-out';
  const bbpBinOut = tip(domEl('div', 'pi-bbp-bin', '—'), 'lab.pi.bbp_output');
  bbpBinOut.id = 'pi-bbp-bin-out';
  const bbpMatchOut = tip(domEl('div', 'pi-bbp-match', ''), 'lab.pi.bbp_checkpoints');
  bbpMatchOut.hidden = true;
  const bbpKv = domEl('div', 'lab-kv-grid');
  bbpStage.append(bbpHexLbl, bbpHexOut, bbpBinOut, bbpMatchOut, bbpKv);

  const bbpFormula = tip(
    domEl(
      'div',
      'pi-bbp-formula',
      'BBP (1995): π = Σ_{k≥0} 16^{-k} (4/(8k+1) − 2/(8k+4) − 1/(8k+5) − 1/(8k+6)). Computes hex digit d directly via 16^{d−k} mod (8k+j) in #![no_std] Rust Wasm without computing preceding digits.'
    ),
    'lab.pi.bbp_formula'
  );

  function updateBbp() {
    const res = runBbpHexSpigot(uiWasm, dInput.value, cSelect.value, doc.bbp_checkpoints || []);
    bbpHexLbl.textContent = `π HEX DIGITS [${res.offset.toLocaleString('en-US')} .. ${(res.offset + res.hex.length - 1).toLocaleString('en-US')}] (0-INDEXED FRACTIONAL)`;
    bbpHexOut.textContent = res.hexGroups.join(' ');
    bbpBinOut.textContent = `BIN (${res.hex.length * 4}b): ${res.binary}`;
    if (res.matchedCheckpoint) {
      bbpMatchOut.hidden = false;
      bbpMatchOut.textContent = res.matchedCheckpoint.exactMatch
        ? `32/32 BITS EXACT MATCH ✓ · ${res.matchedCheckpoint.hex8} (${res.matchedCheckpoint.source})`
        : `CHECKPOINT MISMATCH: got ${res.hexGroups[0]} vs ${res.matchedCheckpoint.hex8}`;
    } else {
      bbpMatchOut.hidden = true;
    }
    bbpKv.textContent = '';
    for (const [k, v, cls, tk] of [
      ['WASM COMPUTE TIME', `${res.elapsedMs.toFixed(2)} ms (client CPU)`, 'c-pure', 'lab.pi.bbp_time'],
      ['EQUIVALENT DECIMAL DEPTH', `~digit ${res.approxDecimalDepth.toLocaleString('en-US')}`, 'c-live', 'lab.pi.bbp_dec_depth'],
      ['ENGINE', 'ui.wasm::pi_bbp_span (Kahan f64 + u64 modexp)', '', 'lab.pi.bbp_bench'],
      ['MEMORY SPACE', 'O(1) stack / O(log d) arithmetic', 'c-pure', 'lab.pi.bbp_space'],
    ]) {
      const cell = tip(domEl('div', 'lab-kv-cell'), tk);
      cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
      bbpKv.appendChild(cell);
    }
  }
  btnBbpRun.addEventListener('click', updateBbp);
  dInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') updateBbp(); });
  cSelect.addEventListener('change', updateBbp);
  updateBbp();
  bbpCard.append(bbpHdr, bbpCtrl, presets, bbpStage, bbpFormula);

  // --- Right: Bailey-Crandall Chaotic Attractor Explorer ---
  const bcCard = domEl('section', 'lab-card');
  bcCard.setAttribute('aria-label', 'Bailey-Crandall Chaotic Attractor Explorer in Rust Wasm');
  const bcHdr = tip(domEl('div', 'lab-card-hdr'), 'lab.pi.bc_bench');
  bcHdr.append(
    domEl('span', 'lab-card-title', 'BAILEY–CRANDALL CHAOTIC ATTRACTOR · x_n = (16 x_{n−1} + R(n)) mod 1'),
    tip(domEl('span', 'pill c-live', 'HYPOTHESIS A EXPLORER · ui.wasm'), 'lab.pi.rung3')
  );

  let bcExactMode = true;
  let bcHarmonic = 1;
  const bcControls = domEl('div', 'pi-bc-controls');
  const modeRow = domEl('div', 'pi-ctrl-row');
  const modeGrp = domEl('div', 'pi-mode-group');
  const btnModeExact = tip(domEl('button', 'fbtn active', 'EXACT BBP-ANCHORED (π)'), 'lab.pi.bc_mode_exact');
  btnModeExact.type = 'button';
  const btnModeShadow = tip(domEl('button', 'fbtn', 'FREE f64 CHAOTIC SHADOW (λ=ln 16)'), 'lab.pi.bc_mode_shadow');
  btnModeShadow.type = 'button';
  modeGrp.append(btnModeExact, btnModeShadow);

  const stepsLbl = tip(domEl('span', 'pill', 'N = 512 steps'), 'lab.pi.bc_steps');
  const stepsSl = tip(document.createElement('input'), 'lab.pi.bc_steps');
  stepsSl.type = 'range';
  stepsSl.id = 'pi-bc-steps';
  stepsSl.min = '64';
  stepsSl.max = '1024';
  stepsSl.step = '64';
  stepsSl.value = '512';
  stepsSl.setAttribute('aria-label', 'Number of Bailey-Crandall steps N');
  modeRow.append(modeGrp, stepsLbl, stepsSl);

  const harmRow = tip(domEl('div', 'pi-harm-row'), 'lab.pi.bc_harmonic');
  harmRow.appendChild(domEl('span', 'lab-kv-k', 'WEYL HARMONIC h:'));
  const harmBtns = new Map();
  for (const hVal of [1, 2, 3, 5, 7, 10, 16]) {
    const hb = tip(domEl('button', `fbtn${hVal === 1 ? ' active' : ''}`, `h=${hVal}`), 'lab.pi.bc_harmonic');
    hb.type = 'button';
    hb.addEventListener('click', () => {
      bcHarmonic = hVal;
      for (const [k, b] of harmBtns.entries()) b.classList.toggle('active', k === hVal);
      updateBc();
    });
    harmBtns.set(hVal, hb);
    harmRow.appendChild(hb);
  }
  bcControls.append(modeRow, harmRow);

  const bcKv = domEl('div', 'lab-kv-grid');
  const bcCharts = domEl('div', 'pi-bc-charts');
  const cBoxHist = tip(domEl('div', 'pi-chart-box'), 'lab.pi.bc_chart_hist');
  const cBoxSpiral = tip(domEl('div', 'pi-chart-box'), 'lab.pi.bc_chart_spiral');
  const cBoxDisc = tip(domEl('div', 'pi-chart-box'), 'lab.pi.bc_chart_disc');
  bcCharts.append(cBoxHist, cBoxSpiral, cBoxDisc);

  function updateBc() {
    const N = Number(stepsSl.value);
    stepsLbl.textContent = `N = ${N.toLocaleString('en-US')} steps`;
    const res = runBaileyCrandallExplorer(uiWasm, { steps: N, harmonic: bcHarmonic, bins: 16, exactMode: bcExactMode });

    bcKv.textContent = '';
    const tailRow = res.exactMode
      ? ['BBP TAIL |x_N − {16^{N−1}π}|', `${res.finalTail.toExponential(2)} (< 1/(64N²))`, 'c-live', 'lab.pi.bc_tail']
      : ['FREE f64 SHADOW DRIFT', `O(1) past n=14 (λ=ln 16) · true tail ${res.finalTail.toExponential(2)}`, 'c-sorry', 'lab.pi.bc_tail'];
    for (const [k, v, cls, tk] of [
      [`WEYL SUM |W_${res.harmonic}(N)|`, `${res.weylMag.toFixed(5)} (√N·|W| = ${res.sqrtNMag.toFixed(3)})`, 'c-live', 'lab.pi.bc_weyl'],
      ['DIAPHONY x_n vs {n·π}', `${res.diaphBc.toFixed(5)} vs ${res.diaphLin.toFixed(5)} (${(res.diaphBc / Math.max(1e-9, res.diaphLin)).toFixed(1)}×)`, 'c-pure', 'lab.pi.bc_diaphony'],
      tailRow,
      ['16-BIN χ²(15) · WASM TIME', `χ² = ${res.chi2.toFixed(2)} · ${res.elapsedMs.toFixed(2)} ms`, '', 'lab.pi.bc_chi2'],
    ]) {
      const cell = tip(domEl('div', 'lab-kv-cell'), tk);
      cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
      bcKv.appendChild(cell);
    }

    cBoxHist.textContent = '';
    const hTitle = domEl('div', 'pi-chart-title');
    hTitle.append(domEl('span', '', 'ORBIT DENSITY (16 HEX BINS)'), domEl('span', 'c-live', `χ²=${res.chi2.toFixed(1)}`));
    cBoxHist.append(hTitle, buildHistSvg(res.hist, res.steps));

    cBoxSpiral.textContent = '';
    const sTitle = domEl('div', 'pi-chart-title');
    sTitle.append(domEl('span', '', `WEYL SPIRAL (h=${res.harmonic})`), domEl('span', 'c-pure', `|W|=${res.weylMag.toFixed(3)}`));
    cBoxSpiral.append(sTitle, buildWeylSpiralSvg(res.checkpoints));

    cBoxDisc.textContent = '';
    const dTitle = domEl('div', 'pi-chart-title');
    dTitle.append(domEl('span', '', 'DISCREPANCY: {nπ} vs x_n'), domEl('span', 'c-live', 'LOG-LOG'));
    cBoxDisc.append(dTitle, buildDiscrepancySvg(res.checkpoints, res.steps));
  }

  btnModeExact.addEventListener('click', () => {
    bcExactMode = true;
    btnModeExact.classList.add('active');
    btnModeShadow.classList.remove('active');
    stepsSl.min = '64';
    stepsSl.max = '1024';
    stepsSl.step = '64';
    stepsSl.value = '512';
    updateBc();
  });
  btnModeShadow.addEventListener('click', () => {
    bcExactMode = false;
    btnModeShadow.classList.add('active');
    btnModeExact.classList.remove('active');
    stepsSl.min = '256';
    stepsSl.max = '16384';
    stepsSl.step = '256';
    stepsSl.value = '4096';
    updateBc();
  });
  stepsSl.addEventListener('input', updateBc);
  updateBc();

  const bcNote = tip(
    domEl(
      'div',
      'pi-bbp-formula',
      'R(n) = (120n²−89n+16)/(512n⁴−1024n³+712n²−206n+21). Exact mode re-anchors via BBP every 8 steps to defeat the λ = ln 16 float64 Lyapunov horizon (n = 14); Shadow mode runs pure f64 to demonstrate chaotic sensitivity.'
    ),
    'lab.pi.bc_formula'
  );
  bcCard.append(bcHdr, bcControls, bcKv, bcCharts, bcNote);

  benchGrid.append(bbpCard, bcCard);

  // === Interactive Counter-Barrier Visualizer (π vs barrierAlpha · HypothesisABarrier.lean) ===
  const cbCard = domEl('section', 'lab-card pi-cb-card');
  cbCard.id = 'pi-counter-barrier';
  cbCard.setAttribute('aria-label', 'Counter-Barrier Visualizer comparing real pi against Lean-proved barrierAlpha');

  const cbHdr = tip(domEl('div', 'lab-card-hdr'), 'lab.pi.cb_bench');
  const cbHdrRight = domEl('div', 'pi-ctrl-row');
  cbHdrRight.appendChild(tip(domEl('span', 'pi-pill pi-st-obstruction', 'PROVED OBSTRUCTION · PP-0169'), 'lab.pi.cb_bench'));
  if (onVerifyProof) {
    const btnVerCb = tip(domEl('button', 'btn btn-xs btn-verify', 'VERIFY BARRIER IN WASM KERNEL'), 'lab.pi.kpi_kernel');
    btnVerCb.type = 'button';
    btnVerCb.addEventListener('click', () => onVerifyProof('pi_bc_decay_barrier'));
    cbHdrRight.appendChild(btnVerCb);
  }
  cbHdr.append(
    domEl('span', 'lab-card-title', 'COUNTER-BARRIER VISUALIZER (π vs barrierAlpha) · ui.wasm (#![no_std] RUST)'),
    cbHdrRight
  );

  const cbHyps = tip(domEl('div', 'pi-cb-hyps'), 'lab.pi.cb_hypotheses');
  for (const hTxt of [
    'SHARED MAP: x_n = {16 x_{n−1} + ρ(n)}',
    'BOTH IRRATIONAL: irrational_pi & irrational_barrierAlpha',
    'FASTER DECAY: 0 < 16^{-(n²+2)} < R_π(n) = O(1/n²)',
    'ZERO FINITE ATTRACTORS: barrierOrbit_not_tendsto_finite_set',
  ]) {
    cbHyps.appendChild(domEl('span', 'pi-code-chip', hTxt));
  }

  let cbExactPi = true;
  let cbHarmonic = 1;
  const cbControls = domEl('div', 'pi-bc-controls');
  const cbModeRow = domEl('div', 'pi-ctrl-row');
  const cbModeGrp = domEl('div', 'pi-mode-group');
  const btnCbExact = tip(domEl('button', 'fbtn active', 'EXACT BBP π vs EXACT barrierOrbit'), 'lab.pi.bc_mode_exact');
  btnCbExact.type = 'button';
  const btnCbFast = tip(domEl('button', 'fbtn', 'FAST SHADOW π vs EXACT barrierOrbit (N ≤ 16k)'), 'lab.pi.bc_mode_shadow');
  btnCbFast.type = 'button';
  cbModeGrp.append(btnCbExact, btnCbFast);

  const cbStepsLbl = tip(domEl('span', 'pill', 'N = 512 steps'), 'lab.pi.bc_steps');
  const cbStepsSl = tip(document.createElement('input'), 'lab.pi.bc_steps');
  cbStepsSl.type = 'range';
  cbStepsSl.id = 'pi-cb-steps';
  cbStepsSl.min = '64';
  cbStepsSl.max = '1024';
  cbStepsSl.step = '64';
  cbStepsSl.value = '512';
  cbStepsSl.setAttribute('aria-label', 'Counter-Barrier comparison step count N');
  cbModeRow.append(cbModeGrp, cbStepsLbl, cbStepsSl);

  const cbHarmRow = tip(domEl('div', 'pi-harm-row'), 'lab.pi.bc_harmonic');
  cbHarmRow.appendChild(domEl('span', 'lab-kv-k', 'WEYL HARMONIC h:'));
  const cbHarmBtns = new Map();
  for (const hVal of [1, 2, 3, 5, 7, 10, 16]) {
    const hb = tip(domEl('button', `fbtn${hVal === 1 ? ' active' : ''}`, `h=${hVal}`), 'lab.pi.bc_harmonic');
    hb.type = 'button';
    hb.addEventListener('click', () => {
      cbHarmonic = hVal;
      for (const [k, b] of cbHarmBtns.entries()) b.classList.toggle('active', k === hVal);
      updateCounterBarrier();
    });
    cbHarmBtns.set(hVal, hb);
    cbHarmRow.appendChild(hb);
  }
  cbControls.append(cbModeRow, cbHarmRow);

  const cbSplit = domEl('div', 'pi-cb-split');
  const cbPiPane = tip(domEl('div', 'pi-cb-pane is-pi'), 'lab.pi.cb_pi_side');
  const cbBarPane = tip(domEl('div', 'pi-cb-pane is-bar'), 'lab.pi.cb_bar_side');
  cbSplit.append(cbPiPane, cbBarPane);

  const cbBottom = domEl('div', 'pi-cb-bottom');
  const cbHsBox = tip(domEl('div', 'pi-chart-box'), 'lab.pi.cb_hotspot');
  const cbSpikesBox = tip(domEl('div', 'pi-chart-box'), 'lab.pi.cb_spikes');
  cbBottom.append(cbHsBox, cbSpikesBox);

  function updateCounterBarrier() {
    const N = Number(cbStepsSl.value);
    cbStepsLbl.textContent = `N = ${N.toLocaleString('en-US')} steps`;
    const res = runCounterBarrierVisualizer(uiWasm, { steps: N, harmonic: cbHarmonic, exactPi: cbExactPi });

    // Left Pane: Real pi
    cbPiPane.textContent = '';
    const pHdr = domEl('div', 'pi-cb-pane-hdr');
    pHdr.append(
      domEl('span', 'pi-cb-pane-title', 'REAL π · baileyCrandallOrbit (R_π(n) ~ 15/(64n²))'),
      domEl('span', 'pi-pill pi-st-proved', 'EMPIRICALLY UNIFORM')
    );
    const pKv = domEl('div', 'lab-kv-grid');
    for (const [k, v, cls, tk] of [
      [`WEYL SUM |W_${res.harmonic}(N)|`, `${res.pi.weylMag.toFixed(4)} (decays ~1/√N)`, 'c-pure', 'lab.pi.bc_weyl'],
      ['16-BIN χ²(15)', `${res.pi.chi2.toFixed(2)} (0 / 16 empty bins)`, 'c-live', 'lab.pi.bc_chi2'],
      ['HOT-SPOT k=1 (16 BINS)', `${res.pi.hotspotK1.toFixed(2)}× (ideal 1.00×)`, 'c-pure', 'lab.pi.cb_hotspot'],
      ['HOT-SPOT k=2 ([0,1/256))', `${res.pi.hotspotK2.toFixed(2)}× (Wasm ${res.elapsedMs.toFixed(2)} ms)`, 'c-live', 'lab.pi.cb_hotspot'],
    ]) {
      const cell = tip(domEl('div', 'lab-kv-cell'), tk);
      cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
      pKv.appendChild(cell);
    }
    const pCharts = domEl('div', 'pi-cb-charts-2');
    const pHistBox = tip(domEl('div', 'pi-chart-box'), 'lab.pi.bc_chart_hist');
    const pHT = domEl('div', 'pi-chart-title');
    pHT.append(domEl('span', '', 'π 16-BIN HEX HISTOGRAM'), domEl('span', 'c-pure', `max ${res.pi.hotspotK1.toFixed(2)}×`));
    pHistBox.append(pHT, buildBarrierHistSvg(res.pi.hist, res.steps, false));
    const pSpBox = tip(domEl('div', 'pi-chart-box'), 'lab.pi.bc_chart_spiral');
    const pST = domEl('div', 'pi-chart-title');
    pST.append(domEl('span', '', `π WEYL SPIRAL (h=${res.harmonic})`), domEl('span', 'c-pure', `|W|=${res.pi.weylMag.toFixed(3)}`));
    pSpBox.append(pST, buildFixedWeylSpiralSvg(res.checkpoints, false));
    pCharts.append(pHistBox, pSpBox);
    cbPiPane.append(pHdr, pKv, pCharts);

    // Right Pane: Lean-proved Counter-Barrier barrierAlpha
    cbBarPane.textContent = '';
    const bHdr = domEl('div', 'pi-cb-pane-hdr');
    bHdr.append(
      domEl('span', 'pi-cb-pane-title', 'COUNTER-BARRIER · barrierOrbit (ρ(n) = 16^{-(n²+2)})'),
      domEl('span', 'pi-pill pi-st-falsified', 'PROVED ¬EQUIDISTRIBUTED')
    );
    const bKv = domEl('div', 'lab-kv-grid');
    for (const [k, v, cls, tk] of [
      [`WEYL SUM |W_${res.harmonic}(N)|`, `${res.barrier.weylMag.toFixed(4)} (STALLED → 1.0!)`, 'c-ax', 'lab.pi.bc_weyl'],
      ['EMPTY HEX BINS / MAX x_n', `${res.barrier.emptyBins} / 16 empty · max ${res.barrier.maxX.toFixed(5)} ≤ 1/15`, 'c-pillar', 'lab.pi.cb_bar_side'],
      ['HOT-SPOT k=1 (16 BINS)', `${res.barrier.hotspotK1.toFixed(2)}× → 16.0× BLOWUP`, 'c-ax', 'lab.pi.cb_hotspot'],
      ['HOT-SPOT k=2 ([0,1/256))', `${res.barrier.hotspotK2.toFixed(1)}× → 256× · ${res.barrier.bin1Spikes} spikes ≥1/16`, 'c-ax', 'lab.pi.cb_hotspot'],
    ]) {
      const cell = tip(domEl('div', 'lab-kv-cell'), tk);
      cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
      bKv.appendChild(cell);
    }
    const bCharts = domEl('div', 'pi-cb-charts-2');
    const bHistBox = tip(domEl('div', 'pi-chart-box'), 'lab.pi.cb_bar_side');
    const bHT = domEl('div', 'pi-chart-title');
    bHT.append(domEl('span', '', 'barrierOrbit 16-BIN HISTOGRAM'), domEl('span', 'c-ax', `bin0=${res.barrier.hist[0]}/${res.steps}`));
    bHistBox.append(bHT, buildBarrierHistSvg(res.barrier.hist, res.steps, true));
    const bSpBox = tip(domEl('div', 'pi-chart-box'), 'lab.pi.cb_bar_side');
    const bST = domEl('div', 'pi-chart-title');
    bST.append(domEl('span', '', `barrierOrbit WEYL SPIRAL (h=${res.harmonic})`), domEl('span', 'c-ax', `|W|=${res.barrier.weylMag.toFixed(3)}`));
    bSpBox.append(bST, buildFixedWeylSpiralSvg(res.checkpoints, true));
    bCharts.append(bHistBox, bSpBox);
    cbBarPane.append(bHdr, bKv, bCharts);

    // Bottom Comparative Diagnostics
    cbHsBox.textContent = '';
    const hsT = domEl('div', 'pi-chart-title');
    hsT.append(domEl('span', '', 'HOT-SPOT k=1 RATIO: π vs barrierOrbit (PYATECKII-SHAPIRO CRITERION)'), domEl('span', 'c-ax', `${res.barrier.hotspotK1.toFixed(2)}× vs ${res.pi.hotspotK1.toFixed(2)}×`));
    cbHsBox.append(hsT, buildHotSpotBlowupSvg(res.checkpoints, res.steps));

    cbSpikesBox.textContent = '';
    const spT = domEl('div', 'pi-chart-title');
    spT.append(domEl('span', '', 'WHY NO FINITE ATTRACTOR: QUADRATIC SPIKES m = k²+3k+3 INSIDE [0, 1/15]'), domEl('span', 'c-pillar', `${res.barrier.bin1Spikes} jumps to 1/16`));
    cbSpikesBox.append(spT, buildBarrierSpikesSvg(res.checkpoints, res.steps));
  }

  btnCbExact.addEventListener('click', () => {
    cbExactPi = true;
    btnCbExact.classList.add('active');
    btnCbFast.classList.remove('active');
    cbStepsSl.min = '64';
    cbStepsSl.max = '1024';
    cbStepsSl.step = '64';
    cbStepsSl.value = '512';
    updateCounterBarrier();
  });
  btnCbFast.addEventListener('click', () => {
    cbExactPi = false;
    btnCbFast.classList.add('active');
    btnCbExact.classList.remove('active');
    cbStepsSl.min = '256';
    cbStepsSl.max = '16384';
    cbStepsSl.step = '256';
    cbStepsSl.value = '4096';
    updateCounterBarrier();
  });
  cbStepsSl.addEventListener('input', updateCounterBarrier);
  updateCounterBarrier();

  const cbFormula = tip(
    domEl(
      'div',
      'pi-bbp-formula',
      'Lean 4 Exact Witness (HypothesisABarrier.lean · PP-0169): barrierKick(n) = 16^{-(n²+2)}, barrierAlpha = Σ_{k≥0} 16^{-(k²+3k+3)}, barrierOrbit(n+1) = {16·barrierOrbit(n) + barrierKick(n+1)} = Σ_{k≤n, k²+3k+3>n} 16^{n−(k²+3k+3)} ≤ 1/15. Proves decay_and_irrationality_insufficient_for_hypothesisA: irrationality + faster O(1/n²) decay + zero finite attractors still allow total collapse into bin 0 and Hot-Spot blowup!'
    ),
    'lab.pi.cb_bench'
  );
  cbCard.append(cbHdr, cbHyps, cbControls, cbSplit, cbBottom, cbFormula);

  // === Colab 10^8-Step Scaling Telemetry Card (when present in lab-pi.json) ===
  let sweepCard = null;
  if (doc.colab_1e8_sweep && Array.isArray(doc.colab_1e8_sweep.checkpoints) && doc.colab_1e8_sweep.checkpoints.length) {
    const sw = doc.colab_1e8_sweep;
    sweepCard = domEl('section', 'lab-card');
    sweepCard.setAttribute('aria-label', 'Google Colab Scaling Telemetry');
    const swHdr = tip(domEl('div', 'lab-card-hdr'), 'lab.pi.colab_scaling');
    swHdr.append(
      domEl('span', 'lab-card-title', `GOOGLE COLAB ${steps}-STEP BAILEY–CRANDALL SCALING & TAIL BOUND TELEMETRY`),
      tip(domEl('span', 'pi-pill pi-st-empirical', sw.classification || 'EMPIRICAL COLAB SWEEP'), 'lab.pi.status_empirical')
    );
    const swGrid = domEl('div', 'pi-emp-grid');
    const swChartWrap = tip(domEl('div', 'pi-chart-box'), 'lab.pi.colab_weyl_sep');
    swChartWrap.append(
      domEl('div', 'pi-chart-title', `WEYL |S₁(N)| ACROSS N = ${powerOfTen(sw.checkpoints[0].N)} .. ${powerOfTen(sw.checkpoints.at(-1).N)} (COLAB 80-BIT C+OpenMP OVER CERTIFIED HEX π)`),
      buildColabSweepSvg(sw.checkpoints)
    );
    const swKv = domEl('div', 'lab-kv-grid');
    const tb = sw.tail_bound_summary || {};
    const end = sw.checkpoints.at(-1);
    const endN = powerOfTen(end.N);
    for (const [k, v, cls, tk] of [
      [`EXACT TAIL BOUND TESTED (${steps} STEPS)`, `${tb.bound_formula || MISSING} · ${fig(tb.violations)} violations`, tb.violations === 0 ? 'c-pure' : 'c-sorry', 'lab.pi.colab_tail'],
      ['64·n²·tail(n) MONOTONE RANGE', `${plain(tb.min_64n2_tail)} (n=1) → ${plain(tb.max_64n2_tail)} (n=${steps})`, 'c-live', 'lab.pi.colab_tail'],
      [`CARRY COLLISIONS OVER ${steps}`, `k=1: ${fig(tb.k1_collisions)} · k=2: ${fig(tb.k2_collisions)} · k=3: ${fig(tb.k3_collisions)} · k=4: ${fig(tb.k4_collisions)}`, 'c-sorry', 'lab.pi.colab_carry'],
      [`WEYL SEPARATION AT N = ${endN}`, `|S₁(x)| = ${scientific(end.S1_bc)} vs |S₁(nπ)| = ${scientific(end.S1_lin)} (${weylGap(end)} gap)`, 'c-live', 'lab.pi.colab_weyl_sep'],
      [`HOT-SPOT MAX RATIO (k=1 @ ${endN})`, `${plain(end.hotspot_k1)} (1.0 is uniform)`, 'c-pure', 'lab.pi.colab_carry'],
      ['COMPUTE ENGINE', sw.engine || MISSING, '', 'lab.pi.colab_scaling'],
    ]) {
      const cell = tip(domEl('div', 'lab-kv-cell'), tk);
      cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
      swKv.appendChild(cell);
    }
    swGrid.append(swChartWrap, swKv);
    sweepCard.append(swHdr, swGrid);
  }

  // === Forever Append-Only Live Lab Notebook & Discovery Feed ===
  const feedSec = domEl('section', 'lab-card');
  feedSec.id = 'pi-discovery-feed';
  feedSec.setAttribute('aria-label', 'Forever Append-Only Pi Lab Discovery Feed');

  const feedBar = tip(domEl('div', 'pi-feed-bar'), 'lab.pi.notebook');
  const dispatches = Array.isArray(doc.dispatches) ? doc.dispatches : [];
  feedBar.append(
    domEl('span', 'pi-sec-title', `LIVE LAB NOTEBOOK & DISCOVERY FEED · ${fig(doc.dispatches?.length)} APPEND-ONLY DISPATCHES`),
    domEl('span', 'pill c-pure', 'FOREVER APPEND-ONLY · ZERO TRUNCATION')
  );

  const filterRow = domEl('div', 'pi-filter-chips');
  const filterSpecs = [
    ['all', `ALL (${fig(doc.dispatches?.length)})`],
    ['proved', `PROVED (${fig(provedDispCount)})`],
    ['falsified', `COLAB FALSIFIED (${fig(falsifiedCount)})`],
    ['audit', 'UNDER AUDIT'],
    ['obstruction', 'OBSTRUCTION'],
    ['empirical', 'EMPIRICAL'],
    ['progress', 'IN PROGRESS'],
  ];
  let activeFilter = 'all';
  const filterBtns = new Map();
  const feedList = domEl('div', 'pi-feed-list');

  function renderDispatches() {
    feedList.textContent = '';
    const ordered = [...dispatches].sort((a, b) => (Number(b.seq) || 0) - (Number(a.seq) || 0));
    const filtered = activeFilter === 'all'
      ? ordered
      : ordered.filter((d) => statusPillMeta(d.status).key === activeFilter);

    if (!filtered.length) {
      feedList.appendChild(domEl('div', 'lab-verify-hint', doc.dispatches ? 'No dispatches match this status filter yet.' : 'No dispatches in /lab-pi.json.'));
      return;
    }

    for (const dp of filtered) {
      const sm = statusPillMeta(dp.status);
      const card = domEl('article', `pi-disp-card ${sm.cardCls}`);
      const hdr = tip(domEl('div', 'pi-disp-hdr'), 'lab.pi.notebook');
      hdr.append(
        domEl('span', 'pi-disp-seq', `#${dp.seq}`),
        tip(domEl('span', sm.pillCls, sm.label), piStatusTipKey(sm.key)),
        domEl('span', 'pill', dp.rung || `Wave ${fig(dp.wave)}`),
        domEl('span', 'pill pill-muted', `@${dp.author || 'swarm'}`),
        domEl('span', 'pi-disp-ts', String(dp.timestamp_utc || '').replace('T', ' ').replace('Z', ' UTC'))
      );

      const title = tip(domEl('h3', 'pi-disp-title', dp.title || ''), 'lab.pi.notebook');
      const dGrid = tip(domEl('div', 'pi-disp-grid'), 'lab.pi.notebook');

      const c1 = domEl('div', 'pi-disp-cell');
      c1.append(domEl('span', 'pi-disp-k', '1 · WHAT WE JUST TESTED / PROVED'), domEl('div', 'pi-disp-v', dp.what_tested || '—'));

      const c2 = domEl('div', 'pi-disp-cell');
      c2.append(domEl('span', 'pi-disp-k', '2 · WHY IT MATTERS'), domEl('div', 'pi-disp-v', dp.why_it_matters || '—'));

      const ev = dp.evidence || {};
      const c3 = domEl('div', 'pi-disp-cell pi-disp-cell-wide is-ev');
      c3.append(domEl('span', 'pi-disp-k', '3 · EVIDENCE (METRICS / LEAN 4 DECL / #PRINT AXIOMS / KERNEL STATUS)'));
      c3.appendChild(domEl('div', 'pi-disp-v', ev.summary || '—'));
      const evMeta = domEl('div', 'pi-tgt-meta');
      if (ev.module) {
        const fullDecl = ev.decl ? `${ev.module}.${ev.decl}` : '';
        const modChip = domEl('span', 'pi-code-chip', `${ev.module}${ev.decl ? '.' + ev.decl : ''}`);
        const isGlobOrVend = String(ev.module).includes('{') || String(ev.module).startsWith('OAI.');
        if (isGlobOrVend) {
          tip(modChip, 'lab.pi.notebook');
          modChip.dataset.tipLive = fullDecl || ev.module;
        } else {
          leanMod(modChip, ev.module, fullDecl);
        }
        evMeta.appendChild(modChip);
      }
      if (Array.isArray(ev.axioms) && ev.axioms.length) evMeta.appendChild(tip(domEl('span', 'pi-code-chip', `axioms: [${ev.axioms.join(', ')}]`), 'lab.quest.axioms'));
      if (ev.kernel_status) evMeta.appendChild(tip(domEl('span', 'pi-code-chip', ev.kernel_status), piStatusTipKey(sm.key)));
      if (Array.isArray(ev.proof_closures) && ev.proof_closures.length) {
        for (const pc of ev.proof_closures) {
          if (!pc?.key) continue;
          const bVer = tip(domEl('button', 'btn btn-xs btn-verify', `VERIFY IN WASM · ${pc.label || pc.key}`), 'lab.pi.kpi_kernel');
          bVer.type = 'button';
          bVer.addEventListener('click', () => onVerifyProof?.(pc.key));
          evMeta.appendChild(bVer);
        }
      } else if (ev.proof_key) {
        const bVer = tip(domEl('button', 'btn btn-xs btn-verify', 'VERIFY IN WASM KERNEL'), 'lab.pi.kpi_kernel');
        bVer.type = 'button';
        bVer.addEventListener('click', () => onVerifyProof?.(ev.proof_key));
        evMeta.appendChild(bVer);
      }
      if (evMeta.childNodes.length) c3.appendChild(evMeta);

      const c4 = domEl('div', 'pi-disp-cell is-brk');
      c4.append(domEl('span', 'pi-disp-k', '4 · WHAT BROKE / EXACT OBSTRUCTION HIT'), domEl('div', 'pi-disp-v', dp.what_broke || '—'));

      const c5 = domEl('div', 'pi-disp-cell is-nxt');
      c5.append(domEl('span', 'pi-disp-k', '5 · WHAT THE SWARM IS ATTACKING NEXT'), domEl('div', 'pi-disp-v', dp.next_attack || '—'));

      dGrid.append(c1, c2, c3, c4, c5);
      card.append(hdr, title, dGrid);
      feedList.appendChild(card);
    }
  }

  for (const [k, lbl] of filterSpecs) {
    const fb = tip(domEl('button', `fbtn${k === 'all' ? ' active' : ''}`, lbl), k === 'all' ? 'lab.pi.notebook' : piStatusTipKey(k));
    fb.type = 'button';
    fb.addEventListener('click', () => {
      activeFilter = k;
      for (const [fk, btn] of filterBtns.entries()) btn.classList.toggle('active', fk === k);
      renderDispatches();
    });
    filterBtns.set(k, fb);
    filterRow.appendChild(fb);
  }
  renderDispatches();

  // LiveTraceRoom optional non-truncating Pi event feed (read-only)
  const liveStrip = domEl('div', 'pi-live-strip');
  const liveHdr = tip(domEl('div', 'pi-sec-hdr'), 'lab.pi.notebook');
  liveHdr.append(
    domEl('span', 'pi-sec-title', 'LIVE TRACE STREAM · PhysProof.NumberTheory.Pi EVENTS (LiveTraceRoom)'),
    domEl('span', 'pill pill-muted', 'READ-ONLY POLL · ZERO TRUNCATION')
  );
  const liveList = domEl('div', 'pi-live-list');
  liveList.appendChild(domEl('div', 'lab-verify-hint', 'Checking LiveTraceRoom for live PhysProof.NumberTheory.Pi build/proof telemetry…'));
  liveStrip.append(liveHdr, liveList);

  let destroyed = false;
  (async () => {
    try {
      const r = await fetch('/?log=live&room=main&limit=80');
      if (!r.ok || destroyed) return;
      const data = await r.json();
      const evs = Array.isArray(data?.events) ? data.events : [];
      const piEvs = evs.filter((e) => {
        const m = String(e.module || '');
        const t = String(e.text || '');
        return m.includes('NumberTheory.Pi') || /BorelNormality|BaileyCrandall|SahaSinha|DigitDecidability|HypothesisABarrier|PiExponent|NormalWitness|HotSpotPolylog|\[PI-LAB\]/i.test(t);
      });
      if (destroyed) return;
      liveList.textContent = '';
      if (!piEvs.length) {
        liveList.appendChild(domEl('div', 'lab-verify-hint', 'No live PhysProof.NumberTheory.Pi events in the latest 80 main-room entries yet — Colab builds stream here automatically as workers compile.'));
        return;
      }
      for (const e of piEvs) {
        const row = tip(domEl('div', 'pi-live-row'), 'lab.pi.notebook');
        const tsStr = e.ts ? new Date(e.ts).toISOString().slice(11, 19) + ' UTC' : '';
        row.append(
          domEl('span', 'pi-live-ts', tsStr),
          leanMod(domEl('span', 'pi-code-chip', e.module || e.kind || 'live'), e.module || ''),
          domEl('span', 'pi-live-txt', String(e.text || ''))
        );
        liveList.appendChild(row);
      }
    } catch {
      if (!destroyed) {
        liveList.textContent = '';
        liveList.appendChild(domEl('div', 'lab-verify-hint', 'LiveTraceRoom offline in local static mode; append-only lab-pi.json dispatches remain fully available above.'));
      }
    }
  })();

  feedSec.append(feedBar, filterRow, feedList, liveStrip);

  // === Verified 10M-Digit Empirical Baseline & 4-Tier Decidability Ladder ===
  const emp = doc.empirical_baseline || {};
  const empSec = domEl('section', 'lab-card');
  empSec.setAttribute('aria-label', 'Empirical Digit Baseline and 4-Tier Decidability');
  const empHdr = tip(domEl('div', 'lab-card-hdr'), 'lab.pi.kpi_baseline');
  empHdr.append(
    domEl('span', 'lab-card-title', `${fig(emp.total_digits)}-DIGIT EMPIRICAL BASELINE & 4-TIER DECIDABILITY LADDER`),
    tip(domEl('span', 'pi-pill pi-st-empirical', emp.classification || 'EMPIRICAL MEASUREMENT'), 'lab.pi.status_empirical')
  );

  const empGrid = domEl('div', 'pi-emp-grid');
  const digitBox = tip(domEl('div', 'pi-chart-box'), 'lab.pi.kpi_baseline');
  const digitsSha = String(emp.sha256_fractional_10m || '');
  digitBox.append(
    domEl('div', 'pi-chart-title', `SINGLE-DIGIT EQUIDISTRIBUTION (N = ${fig(emp.total_digits)} · SHA-256 ${digitsSha ? `${digitsSha.slice(0, 8)}…${digitsSha.slice(-4)}` : MISSING})`),
    buildDigit10MSvg(emp)
  );

  const empKv = domEl('div', 'lab-kv-grid');
  const fft = emp.fft_8m || {};
  const rw = emp.random_walk || {};
  const cmp = emp.compressibility || {};
  const cf = emp.continued_fraction_20k || {};
  const cc = emp.coupon_collector || {};
  const grams = (emp.kgrams || []).find((g) => g.k === 5) || {};
  const SIX_DIGIT_CODES = 10 ** 6;
  const hiddenWave = !has(fft.p_value) ? 'NO VERDICT' : fft.p_value > 0.05 ? 'no hidden wave' : 'HIDDEN WAVE';
  for (const [k, v, cls, tk] of [
    [`${fig(fft.fft_length)}-PT FFT PERIODOGRAM (${compact(fft.freq_bins)} BINS)`, `Max ${plain(fft.observed_max_power)} vs Gumbel ${plain(fft.expected_gumbel_max)} (p = ${plain(fft.p_value)}) · ${hiddenWave}`, 'c-pure', 'lab.pi.baseline_fft'],
    ['BROWNIAN WALK & HURST EXPONENT', `H = ${plain(rw.hurst_H)} · Final z = ${signed(rw.final_z)} · ${fig(percentOf(rw.fraction_positive, 1), fixed(2, '%'))} positive (Lévy Arcsine Law)`, 'c-live', 'lab.pi.baseline_hurst'],
    [`LZMA COMPRESSION vs CSPRNG (${compact(cmp.digits_tested)})`, `π: ${fig(cmp.pi_lzma_bytes)} B vs CSPRNG: ${fig(cmp.csprng_lzma_bytes)} B (${signed(cmp.diff_bytes)} B)`, '', 'lab.pi.baseline_lzma'],
    [`${fig(cf.certified_terms)} SIMPLE CONTINUED FRACTIONS`, `Khinchin ${plain(cf.khinchin_observed)} (exact ${plain(cf.khinchin_exact)}) · Lévy ${plain(cf.levy_observed)} (exact ${plain(cf.levy_exact)})`, 'c-pure', 'lab.pi.baseline_cf'],
    [`GOOD OVERLAPPING 5-GRAMS (${compact(grams.total)} BINS)`, `${fig(grams.seen)} / ${fig(grams.total)} seen · Δψ² = ${fig(grams.delta_psi2)} (z = ${plain(grams.z)})`, 'c-live', 'lab.pi.baseline_ngrams'],
    ['COUPON COLLECTOR (6-DIGIT CODES)', `${fig(SIX_DIGIT_CODES - (cc.k6_missing_at_10m ?? NaN))} / ${fig(SIX_DIGIT_CODES)} seen · ${fig(cc.k6_missing_at_10m)} missing vs ${plain(cc.k6_expected_missing)} Poisson`, '', 'lab.pi.baseline_ngrams'],
  ]) {
    const cell = tip(domEl('div', 'lab-kv-cell'), tk);
    cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
    empKv.appendChild(cell);
  }
  empGrid.append(digitBox, empKv);

  const tiersGrid = domEl('div', 'pi-tiers-grid');
  for (const t of emp.decidability_tiers || []) {
    const tc = tip(domEl('div', `pi-tier-card is-${t.tone || 'live'}`), 'lab.pi.decidability');
    tc.append(
      domEl('span', 'pi-tier-name', t.tier),
      domEl('span', `pi-tier-verdict c-${t.tone || 'live'}`, t.verdict),
      domEl('div', 'pi-tier-desc', t.detail)
    );
    tiersGrid.appendChild(tc);
  }
  empSec.append(empHdr, empGrid, tip(domEl('div', 'lab-sub-hdr', 'THE 4-TIER LOGIC & DECIDABILITY LADDER OF π'), 'lab.pi.decidability'), tiersGrid);

  root.append(notice, kpiStrip, benchGrid, cbCard, sbSec);
  if (sweepCard) root.appendChild(sweepCard);
  root.append(feedSec, empSec);
  hostEl.appendChild(root);

  return {
    destroy() {
      destroyed = true;
    },
  };
}
