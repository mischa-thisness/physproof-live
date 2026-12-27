// PhysProof Live — Strictly Lazy #lab/zeta Cockpit (The Zeta, Quantum Chaos & Multipartite Entanglement Lab)
// Zero cold-boot bytes on / · Bare-metal ui.wasm explorers · Zero inline styles · Zero innerHTML · Strict CSP.
const { loadUiWasm } = await import(`./ui_wasm.js${new URL(import.meta.url).search}`);
const { fig, plain } = await import(`./figures.js${new URL(import.meta.url).search}`);

const charterText = (doc) => `CHARTER ${doc.charter_id || '—'} · WAVE ${doc.wave ?? '—'}`;

const SVG_NS = 'http://www.w3.org/2000/svg';
const INV_LN2 = 1 / Math.LN2;
const ZETA_LIVE_RE = /MultipartiteGramEntropy|FermionSineDPP|BerryKeating|\[ZETA-LAB\]/i;
const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

function ensureZetaLabCss() {
  if (typeof document === 'undefined' || document.getElementById('lab-zeta-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lab-zeta-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_zeta.css');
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

export function zetaStatusMeta(status) {
  const s = String(status || 'NO STATUS').toUpperCase();
  if (s === 'PROVED & KERNEL-VERIFIED' || s === 'PASS') {
    return { label: s, pillCls: 'zt-pill zt-st-proved', cardCls: 'is-proved', key: 'proved' };
  }
  if (s.includes('BLOCKER') || s.includes('PIVOT') || s.includes('FAIL')) {
    return { label: s, pillCls: 'zt-pill zt-st-blocker', cardCls: 'is-blocker', key: 'blocker' };
  }
  if (s.includes('AUDIT') || s.includes('PARTIAL')) {
    return { label: s, pillCls: 'zt-pill zt-st-audit', cardCls: 'is-audit', key: 'audit' };
  }
  if (s.includes('QUARANTINED') || s.includes('NO-GO') || s.includes('OBSTRUCTION') || s.includes('FROZEN')) {
    return { label: s, pillCls: 'zt-pill zt-st-obstruction', cardCls: 'is-obstruction', key: 'obstruction' };
  }
  return { label: s, pillCls: 'zt-pill zt-st-progress', cardCls: 'is-progress', key: 'progress' };
}

export function filterZetaLiveEvents(events) {
  if (!Array.isArray(events)) return [];
  return events.filter((e) => {
    const m = String(e?.module || '');
    const t = String(e?.text || '');
    return ZETA_LIVE_RE.test(m) || ZETA_LIVE_RE.test(t);
  });
}

/**
 * Execute bare-metal #![no_std] Rust Wasm 1D Ring N-Fermion Slater DPP vs Dyson Sine-Kernel sweep (`ui.wasm::zeta_fermion_dpp_sweep`).
 */
export function runFermionDppSweep(uiWasm, nFermions = 12, rMax = 3.5, samples = 141) {
  const n = Math.max(2, Math.min(128, Math.round(Number(nFermions) || 12)));
  const rm = Math.max(0.5, Math.min(8.0, Number(rMax) || 3.5));
  const m = Math.max(16, Math.min(256, Math.round(Number(samples) || 141)));
  const t0 = performance.now();
  const count = uiWasm.zeta_fermion_dpp_sweep(n, rm, m);
  const elapsedMs = performance.now() - t0;

  const meta = new Float64Array(uiWasm.memory.buffer, uiWasm.out_ptr(), 6);
  const raw = new Float64Array(uiWasm.memory.buffer, uiWasm.bulk_ptr(count * 32), count * 4);
  const points = [];
  for (let i = 0; i < count; i++) {
    const p = i * 4;
    points.push({ r: raw[p], r2N: raw[p + 1], r2Inf: raw[p + 2], sinc2: raw[p + 3] });
  }
  return {
    n,
    rMax: rm,
    samples: count,
    elapsedMs,
    r2At0: meta[0],
    quadCoeffN: meta[1],
    quadCoeffInf: meta[2],
    maxAbsDiff: meta[3],
    poissonCtrl: meta[4],
    points,
  };
}

/**
 * Execute bare-metal #![no_std] Rust Wasm Procrustean 2-qubit SLOCC filter, Schur-Hadamard CPTPMap dephasing,
 * and Fin 3 x Fin 2 (2^a * 3^b <= C) Prime-Box vs Additive-Cutoff bench (`ui.wasm::zeta_slocc_prime_bench`).
 */
export function runSloccPrimeBench(uiWasm, opts = {}) {
  const theta = Number.isFinite(Number(opts.theta)) ? Number(opts.theta) : Math.asin(0.6);
  const filterPhi = Number.isFinite(Number(opts.filterPhi)) ? Number(opts.filterPhi) : theta;
  const hadamardC = Number.isFinite(Number(opts.hadamardC)) ? Number(opts.hadamardC) : 0.0;
  const cutoffC = Math.max(1, Math.min(16, Math.round(Number(opts.cutoffC) || 6)));
  const beta = Number.isFinite(Number(opts.beta)) ? Number(opts.beta) : 0.0;

  const t0 = performance.now();
  const curveN = uiWasm.zeta_slocc_prime_bench(theta, filterPhi, hadamardC, cutoffC, beta);
  const elapsedMs = performance.now() - t0;

  const out = new Float64Array(uiWasm.memory.buffer, uiWasm.out_ptr(), 16);
  const raw = new Float64Array(uiWasm.memory.buffer, uiWasm.bulk_ptr(curveN * 24), curveN * 3);
  const curve = [];
  for (let i = 0; i < curveN; i++) {
    const p = i * 3;
    curve.push({ phi: raw[p], sPostNats: raw[p + 1], sPostBits: raw[p + 1] * INV_LN2, pSucc: raw[p + 2] });
  }
  const sInitNats = out[0];
  const sPostNats = out[1];
  const sHadNats = out[6];
  const miHadNats = out[7];
  const miPrimeNats = out[9];
  const primeRank = Math.round(out[11]);

  return {
    theta,
    filterPhi,
    hadamardC,
    cutoffC,
    beta,
    elapsedMs,
    sInitNats,
    sInitBits: sInitNats * INV_LN2,
    sPostNats,
    sPostBits: sPostNats * INV_LN2,
    pSucc: out[2],
    rankInit: Math.round(out[4]),
    rankPost: Math.round(out[5]),
    sHadamardDephNats: sHadNats,
    sHadamardDephBits: sHadNats * INV_LN2,
    miHadamardNats: miHadNats,
    miHadamardBits: miHadNats * INV_LN2,
    miPrimeNats,
    miPrimeBits: miPrimeNats * INV_LN2,
    primeDet: out[10],
    primeRank,
    primeSeparable: primeRank === 1,
    activeCount: Math.round(out[12]),
    activeMask: Math.round(out[13]),
    curve,
  };
}

function buildDppCorrelationSvg(res) {
  const W = 320;
  const H = 162;
  const padL = 32;
  const padR = 10;
  const padT = 22;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const yMax = 1.25;
  const mapX = (r) => padL + (r / res.rMax) * plotW;
  const mapY = (v) => padT + plotH - (Math.max(0, Math.min(yMax, v)) / yMax) * plotH;

  const svg = svgEl('svg', {
    class: 'zt-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Finite-N 1D ring fermion Slater 2-point correlation versus Dyson sine kernel and flat Poisson coincidence',
  });

  for (const yt of [0, 0.5, 1.0]) {
    const y = mapY(yt);
    svg.appendChild(svgEl('line', { x1: padL, y1: y.toFixed(1), x2: W - padR, y2: y.toFixed(1), class: 'zt-svg-grid' }));
    const lbl = svgEl('text', { x: padL - 4, y: (y + 3).toFixed(1), class: 'zt-svg-axis', 'text-anchor': 'end' });
    lbl.textContent = yt.toFixed(1);
    svg.appendChild(lbl);
  }
  const rTicks = Math.floor(res.rMax);
  for (let rt = 0; rt <= rTicks; rt++) {
    const x = mapX(rt);
    svg.appendChild(svgEl('line', { x1: x.toFixed(1), y1: padT, x2: x.toFixed(1), y2: padT + plotH, class: 'zt-svg-grid' }));
    const lbl = svgEl('text', { x: x.toFixed(1), y: H - 6, class: 'zt-svg-axis', 'text-anchor': 'middle' });
    lbl.textContent = `r=${rt}`;
    svg.appendChild(lbl);
  }

  // Flat Poisson / distinguishable coincidence control R_2 = 1
  const yPois = mapY(1.0);
  svg.appendChild(svgEl('line', { x1: padL, y1: yPois.toFixed(1), x2: W - padR, y2: yPois.toFixed(1), class: 'zt-svg-poisson' }));

  // Short-range quadratic (pi^2/3) r^2 parabola for r in [0, 0.62]
  const quadPts = [];
  for (let i = 0; i <= 24; i++) {
    const rq = (0.62 * i) / 24;
    const vq = res.quadCoeffInf * rq * rq;
    if (vq <= yMax) quadPts.push(`${mapX(rq).toFixed(1)},${mapY(vq).toFixed(1)}`);
  }
  if (quadPts.length > 1) svg.appendChild(svgEl('polyline', { points: quadPts.join(' '), class: 'zt-svg-quad' }));

  const infPts = res.points.map((pt) => `${mapX(pt.r).toFixed(1)},${mapY(pt.r2Inf).toFixed(1)}`).join(' ');
  const nPts = res.points.map((pt) => `${mapX(pt.r).toFixed(1)},${mapY(pt.r2N).toFixed(1)}`).join(' ');
  svg.appendChild(svgEl('polyline', { points: infPts, class: 'zt-svg-dpp-inf' }));
  svg.appendChild(svgEl('polyline', { points: nPts, class: 'zt-svg-dpp-n' }));

  // Pauli exclusion node dot at R_2(0) = 0
  svg.appendChild(svgEl('circle', { cx: mapX(0).toFixed(1), cy: mapY(0).toFixed(1), r: '3.6', class: 'zt-svg-dot-pauli' }));

  const l1 = svgEl('text', { x: padL + 2, y: 11, class: 'zt-svg-leg-neon' });
  l1.textContent = `― R₂^(N=${res.n})`;
  const l2 = svgEl('text', { x: padL + 74, y: 11, class: 'zt-svg-leg-pure' });
  l2.textContent = '┄ 1−sinc²(πr)';
  const l3 = svgEl('text', { x: padL + 152, y: 11, class: 'zt-svg-leg-sorry' });
  l3.textContent = '┄ Poisson=1';
  const l4 = svgEl('text', { x: padL + 220, y: 11, class: 'zt-svg-leg-pillar' });
  l4.textContent = '⋯ (π²/3)r²';
  svg.append(l1, l2, l3, l4);
  return svg;
}

function buildPlancherelTentSvg(res) {
  const W = 320;
  const H = 162;
  const padT = 22;
  const padB = 24;
  const plotH = H - padT - padB;
  const leftX0 = 26;
  const leftW = 118;
  const rightX0 = 176;
  const rightW = 132;
  const mapY = (v) => padT + plotH - Math.max(0, Math.min(1.12, v)) * (plotH / 1.12);

  const svg = svgEl('svg', {
    class: 'zt-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Plancherel Fourier duality between compact-support tent Lambda(alpha) and sinc squared',
  });

  // Left sub-plot: Tent Lambda(alpha) = max(0, 1 - |alpha|) on [-1.5, 1.5]
  for (const yt of [0, 0.5, 1.0]) {
    const y = mapY(yt);
    svg.appendChild(svgEl('line', { x1: leftX0, y1: y.toFixed(1), x2: leftX0 + leftW, y2: y.toFixed(1), class: 'zt-svg-grid' }));
    svg.appendChild(svgEl('line', { x1: rightX0, y1: y.toFixed(1), x2: rightX0 + rightW, y2: y.toFixed(1), class: 'zt-svg-grid' }));
    const t = svgEl('text', { x: leftX0 - 4, y: (y + 3).toFixed(1), class: 'zt-svg-axis', 'text-anchor': 'end' });
    t.textContent = yt.toFixed(1);
    svg.appendChild(t);
  }
  const mapA = (a) => leftX0 + ((a + 1.5) / 3.0) * leftW;
  const tentPoly = [
    `${mapA(-1.5).toFixed(1)},${mapY(0).toFixed(1)}`,
    `${mapA(-1.0).toFixed(1)},${mapY(0).toFixed(1)}`,
    `${mapA(0.0).toFixed(1)},${mapY(1.0).toFixed(1)}`,
    `${mapA(1.0).toFixed(1)},${mapY(0).toFixed(1)}`,
    `${mapA(1.5).toFixed(1)},${mapY(0).toFixed(1)}`,
  ].join(' ');
  svg.appendChild(svgEl('polygon', { points: tentPoly, class: 'zt-svg-tent' }));
  for (const at of [-1, 0, 1]) {
    const tx = svgEl('text', { x: mapA(at).toFixed(1), y: H - 6, class: 'zt-svg-axis', 'text-anchor': 'middle' });
    tx.textContent = String(at);
    svg.appendChild(tx);
  }

  // Center Plancherel arrow
  const arr = svgEl('text', { x: '159', y: String(padT + plotH * 0.5 + 3), class: 'zt-svg-leg-neon', 'text-anchor': 'middle' });
  arr.textContent = '⇔ F';
  svg.appendChild(arr);

  // Right sub-plot: sinc^2(pi * r) on [-2.5, 2.5] using Wasm sinc2 samples mirrored symmetrically
  const mapR = (r) => rightX0 + ((r + 2.5) / 5.0) * rightW;
  const halfPts = res.points.filter((pt) => pt.r <= 2.501);
  const sincPoly = [];
  for (let i = halfPts.length - 1; i >= 1; i--) {
    sincPoly.push(`${mapR(-halfPts[i].r).toFixed(1)},${mapY(halfPts[i].sinc2).toFixed(1)}`);
  }
  for (let i = 0; i < halfPts.length; i++) {
    sincPoly.push(`${mapR(halfPts[i].r).toFixed(1)},${mapY(halfPts[i].sinc2).toFixed(1)}`);
  }
  sincPoly.push(`${mapR(2.5).toFixed(1)},${mapY(0).toFixed(1)}`);
  sincPoly.unshift(`${mapR(-2.5).toFixed(1)},${mapY(0).toFixed(1)}`);
  svg.appendChild(svgEl('polygon', { points: sincPoly.join(' '), class: 'zt-svg-sinc2' }));
  for (const rt of [-2, 0, 2]) {
    const tx = svgEl('text', { x: mapR(rt).toFixed(1), y: H - 6, class: 'zt-svg-axis', 'text-anchor': 'middle' });
    tx.textContent = String(rt);
    svg.appendChild(tx);
  }

  const lh = svgEl('text', { x: leftX0, y: 11, class: 'zt-svg-leg-neon' });
  lh.textContent = 'Λ(α) = (1−|α|)₊ = 1⋆1';
  const rh = svgEl('text', { x: rightX0, y: 11, class: 'zt-svg-leg-pure' });
  rh.textContent = 'sinc²(πr) = |F[1]|²';
  svg.append(lh, rh);
  return svg;
}

function buildSloccCurveSvg(res) {
  const W = 320;
  const H = 162;
  const padL = 32;
  const padR = 10;
  const padT = 22;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const HALF_PI = Math.PI * 0.5;
  const mapX = (phi) => padL + (phi / HALF_PI) * plotW;
  const mapY = (v) => padT + plotH - Math.max(0, Math.min(1.08, v)) * (plotH / 1.08);

  const svg = svgEl('svg', {
    class: 'zt-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Procrustean 2-qubit SLOCC post-filter von Neumann entropy curve rising to 1.000 bit Bell peak',
  });

  for (const yt of [0, 0.5, 1.0]) {
    const y = mapY(yt);
    svg.appendChild(svgEl('line', { x1: padL, y1: y.toFixed(1), x2: W - padR, y2: y.toFixed(1), class: 'zt-svg-grid' }));
    const lbl = svgEl('text', { x: padL - 4, y: (y + 3).toFixed(1), class: 'zt-svg-axis', 'text-anchor': 'end' });
    lbl.textContent = yt.toFixed(1);
    svg.appendChild(lbl);
  }
  for (const [val, txt] of [[0, '0'], [Math.PI / 4, 'π/4 (I)'], [HALF_PI, 'π/2']]) {
    const x = mapX(val);
    svg.appendChild(svgEl('line', { x1: x.toFixed(1), y1: padT, x2: x.toFixed(1), y2: padT + plotH, class: 'zt-svg-grid' }));
    const lbl = svgEl('text', { x: x.toFixed(1), y: H - 6, class: 'zt-svg-axis', 'text-anchor': 'middle' });
    lbl.textContent = txt;
    svg.appendChild(lbl);
  }

  // Horizontal lines: Bell max (1.0 bit = ln 2) and Initial S_vN(rho_A)
  const yBell = mapY(1.0);
  svg.appendChild(svgEl('line', { x1: padL, y1: yBell.toFixed(1), x2: W - padR, y2: yBell.toFixed(1), class: 'zt-svg-bell' }));
  const yInit = mapY(res.sInitBits);
  svg.appendChild(svgEl('line', { x1: padL, y1: yInit.toFixed(1), x2: W - padR, y2: yInit.toFixed(1), class: 'zt-svg-init' }));

  const entPts = res.curve.map((pt) => `${mapX(pt.phi).toFixed(1)},${mapY(pt.sPostBits).toFixed(1)}`).join(' ');
  const psPts = res.curve.map((pt) => `${mapX(pt.phi).toFixed(1)},${mapY(pt.pSucc).toFixed(1)}`).join(' ');
  svg.appendChild(svgEl('polyline', { points: psPts, class: 'zt-svg-psucc' }));
  svg.appendChild(svgEl('polyline', { points: entPts, class: 'zt-svg-slocc' }));

  // Optimal Procrustean Bell peak at phi = theta
  svg.appendChild(svgEl('circle', { cx: mapX(res.theta).toFixed(1), cy: mapY(1.0).toFixed(1), r: '3.5', class: 'zt-svg-dot-opt' }));
  // Current filter slider position
  svg.appendChild(svgEl('circle', { cx: mapX(res.filterPhi).toFixed(1), cy: mapY(res.sPostBits).toFixed(1), r: '3.8', class: 'zt-svg-dot-cur' }));

  const l1 = svgEl('text', { x: padL + 2, y: 11, class: 'zt-svg-leg-neon' });
  l1.textContent = "― S_vN(ρ'_A) bits";
  const l2 = svgEl('text', { x: padL + 96, y: 11, class: 'zt-svg-leg-pillar' });
  l2.textContent = '┄ Init S_vN';
  const l3 = svgEl('text', { x: padL + 162, y: 11, class: 'zt-svg-leg-sorry' });
  l3.textContent = '┄ p_succ(φ)';
  const l4 = svgEl('text', { x: padL + 228, y: 11, class: 'zt-svg-leg-pure' });
  l4.textContent = '● Bell ln 2';
  svg.append(l1, l2, l3, l4);
  return svg;
}

function buildPrimeBoxSvg(res) {
  const W = 280;
  const H = 162;
  const padL = 56;
  const padT = 28;
  const cellW = 70;
  const cellH = 54;
  const vals = [1, 2, 4, 3, 6, 12];

  const svg = svgEl('svg', {
    class: 'zt-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Fin 3 by Fin 2 multiplicative prime box versus additive cutoff 2^a 3^b <= C entanglement grid',
  });

  const hdr = svgEl('text', { x: padL, y: 13, class: res.primeSeparable ? 'zt-svg-leg-pure' : 'zt-svg-leg-pillar' });
  hdr.textContent = res.primeSeparable
    ? `MULTIPLICATIVE FACTORIZED (rank=1 · I(A:B)=0)`
    : `ADDITIVE CUTOFF ENTANGLED (rank=2 · I=${res.miPrimeBits.toFixed(3)}b)`;
  svg.appendChild(hdr);

  for (let a = 0; a < 3; a++) {
    const tx = svgEl('text', { x: (padL + a * cellW + cellW * 0.5).toFixed(1), y: '24', class: 'zt-svg-axis', 'text-anchor': 'middle' });
    tx.textContent = `a=${a} (2^${a})`;
    svg.appendChild(tx);
  }
  for (let b = 0; b < 2; b++) {
    const ty = svgEl('text', { x: padL - 6, y: (padT + b * cellH + cellH * 0.5 + 3).toFixed(1), class: 'zt-svg-axis', 'text-anchor': 'end' });
    ty.textContent = `b=${b} (3^${b})`;
    svg.appendChild(ty);
  }

  for (let b = 0; b < 2; b++) {
    for (let a = 0; a < 3; a++) {
      const idx = a + b * 3;
      const n = vals[idx];
      const on = (res.activeMask & (1 << idx)) !== 0;
      const x = padL + a * cellW + 3;
      const y = padT + b * cellH + 3;
      svg.appendChild(svgEl('rect', {
        x: x.toFixed(1),
        y: y.toFixed(1),
        width: (cellW - 6).toFixed(1),
        height: (cellH - 6).toFixed(1),
        rx: '3',
        class: on ? 'zt-pcell-on' : 'zt-pcell-off',
      }));
      const tVal = svgEl('text', {
        x: (x + (cellW - 6) * 0.5).toFixed(1),
        y: (y + 23).toFixed(1),
        class: on ? 'zt-pcell-txt' : 'zt-pcell-off-txt',
        'text-anchor': 'middle',
      });
      tVal.textContent = `n=${n}`;
      const tSub = svgEl('text', {
        x: (x + (cellW - 6) * 0.5).toFixed(1),
        y: (y + 38).toFixed(1),
        class: 'zt-pcell-sub',
        'text-anchor': 'middle',
      });
      tSub.textContent = on ? `2^${a}·3^${b} ≤ ${res.cutoffC}` : `> ${res.cutoffC} (cut)`;
      svg.append(tVal, tSub);
    }
  }
  const foot = svgEl('text', { x: padL, y: H - 6, class: 'zt-svg-axis' });
  foot.textContent = `Active: ${res.activeCount}/6 · det(ρ_B) = ${res.primeDet.toFixed(4)} · β = ${res.beta.toFixed(2)}`;
  svg.appendChild(foot);
  return svg;
}

export async function mountZetaLabPanel(hostEl, hooks = {}) {
  const { onOpenSource, onOpenInIndex, onOpenLive } = hooks;
  ensureZetaLabCss();
  hostEl.textContent = '';

  const loading = domEl('div', 'lab-loading', 'LOADING /lab-zeta.json + ui.wasm FERMION DPP & PROCRUSTEAN SLOCC ENGINES…');
  hostEl.appendChild(loading);

  let uiWasm;
  let doc;
  async function fetchManifest() {
    let res = await fetch('/lab-zeta.json', { cache: 'no-store' });
    if (!res.ok) res = await fetch(assetUrl('/data/lab-zeta.json'), { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  try {
    const [wasmExp, manifest] = await Promise.all([loadUiWasm(), fetchManifest()]);
    uiWasm = wasmExp;
    doc = manifest;
  } catch (err) {
    loading.textContent = `Failed to load #lab/zeta: ${err.message || err}`;
    return null; // not kept: opening the tab tries again
  }

  hostEl.textContent = '';
  const root = domEl('div', 'zt-lab-root');

  let destroyed = false;
  let autoRefresh = true;
  let pollTimer = null;
  let activeFilter = 'all';

  const getMaxSeq = (d) =>
    (Array.isArray(d?.dispatches) ? d.dispatches : []).reduce((mx, x) => Math.max(mx, Number(x.seq) || 0), 0);
  let seenSeq = getMaxSeq(doc);
  let unseenCount = 0;

  // === Top Epistemic Notice Bar ===
  const tip = (el, key) => { if (el && key) el.dataset.tipKey = key; return el; };
  const leanMod = (el, mod, decl = '') => {
    if (el && mod) el.dataset.leanMod = mod;
    if (el && decl) el.dataset.leanDecl = decl;
    return el;
  };
  const notice = tip(domEl('div', 'zt-notice-bar'), 'lab.zeta.charter');
  const noticeLeft = domEl('div', '');
  const noticeTag = domEl('span', 'zt-notice-tag', charterText(doc));
  const noticeTxt = document.createTextNode(doc.epistemic_notice || '');
  noticeLeft.append(noticeTag, noticeTxt);
  const noticeRight = domEl('div', 'zt-ctrl-row');
  if (onOpenLive) {
    const btnLive = tip(domEl('button', 'btn btn-xs', 'OPEN #LIVE FEED'), 'lab.zeta.notebook');
    btnLive.type = 'button';
    btnLive.addEventListener('click', () => onOpenLive());
    noticeRight.appendChild(btnLive);
  }
  notice.append(noticeLeft, noticeRight);

  // === 4-KPI Executive Strip (refreshed dynamically on poll) ===
  const kpiStrip = domEl('div', 'zt-kpi-strip');
  function renderKpis() {
    const targets = doc.stages?.flatMap((s) => s.targets || []);
    const provedCnt = targets?.filter((t) => zetaStatusMeta(t.status).key === 'proved').length;
    const pivotsCnt = doc.dispatches?.filter((d) => zetaStatusMeta(d.status).key === 'blocker').length;
    const failedGates = doc.rh_gates?.filter((g) => /FAIL/i.test(g.verdict)).map((g) => `${g.gate} ${g.verdict}`);
    kpiStrip.textContent = '';
    for (const [k, v, sub, cls, tk] of [
      ['UPSTREAM RH / ERH GATE G6', doc.rh_gates?.find((g) => g.gate === 'G6')?.verdict || 'NO VERDICT', failedGates?.join(' · ') || 'no verdicts on file', 'c-pillar', 'lab.zeta.kpi_g6'],
      ['CLEAN-ROOM CC0-1.0 TARGETS', `${fig(provedCnt)} / ${fig(targets?.length)} PROVED`, `in ${fig(doc.stages?.length)} stages`, provedCnt > 0 ? 'c-pure' : 'c-live', 'lab.zeta.kpi_targets'],
      ['HONEST BLOCKERS & PIVOTS', `${fig(pivotsCnt)} LOGGED`, 'Falsified SLOCC entropy, hidden BK pins, 1e Paley–Wiener cut', 'c-sorry', 'lab.zeta.kpi_blockers'],
      ['FOREVER APPEND-ONLY NOTEBOOK', `${fig(doc.dispatches?.length)} DISPATCHES`, '409 monotonic R2 guard · 15s live poll + room=lab stream', 'c-pure', 'lab.zeta.kpi_notebook'],
    ]) {
      const tile = tip(domEl('div', 'zt-kpi'), tk);
      tile.append(domEl('span', 'zt-kpi-k', k), domEl('span', `zt-kpi-v ${cls}`, v), domEl('span', 'zt-kpi-sub', sub));
      kpiStrip.appendChild(tile);
    }
  }
  renderKpis();

  // ===========================================================================
  // BARE-METAL RUST WASM INTERACTIVE EXPLORERS (ui.wasm, <2 ms)
  // ===========================================================================
  const benchGrid = domEl('div', 'zt-bench-grid');

  // --- Explorer 1: 1D Ring Fermion Slater DPP & Dyson Sine-Kernel Wasm Bench ---
  const exp1 = domEl('section', 'lab-card');
  exp1.setAttribute('aria-label', 'Explorer 1: 1D Ring Fermion Slater DPP and Dyson Sine-Kernel Wasm Bench');
  const exp1Hdr = tip(domEl('div', 'lab-card-hdr'), 'lab.zeta.dpp_bench');
  exp1Hdr.append(
    domEl('span', 'lab-card-title', 'EXPLORER 1 · 1D RING FERMION SLATER DPP & DYSON SINE KERNEL (ui.wasm)'),
    domEl('span', 'zt-pill zt-st-progress', 'N ∈ [2, 128] · <2 ms')
  );

  const dppCtrl = domEl('div', 'zt-ctrl-col');
  const dppSlRow = domEl('div', 'zt-ctrl-row');
  const nLbl = tip(domEl('span', 'pill', 'Fermions N = 12'), 'lab.zeta.dpp_n');
  const nSl = tip(document.createElement('input'), 'lab.zeta.dpp_n');
  nSl.type = 'range';
  nSl.id = 'zt-dpp-n';
  nSl.min = '2';
  nSl.max = '128';
  nSl.step = '1';
  nSl.value = '12';
  nSl.setAttribute('aria-label', 'Number of 1D ring fermions N');

  const rMaxSel = tip(document.createElement('select'), 'lab.zeta.dpp_rmax');
  rMaxSel.id = 'zt-dpp-rmax';
  rMaxSel.className = 'zt-sel';
  rMaxSel.setAttribute('aria-label', 'Unfolded distance span r_max');
  for (const [val, lbl] of [['2.5', 'r ∈ [0, 2.5]'], ['3.5', 'r ∈ [0, 3.5]'], ['5.0', 'r ∈ [0, 5.0]']]) {
    const o = document.createElement('option');
    o.value = val;
    o.textContent = lbl;
    if (val === '3.5') o.selected = true;
    rMaxSel.appendChild(o);
  }
  dppSlRow.append(nLbl, nSl, rMaxSel);

  const nPresets = tip(domEl('div', 'zt-presets'), 'lab.zeta.dpp_n');
  nPresets.appendChild(domEl('span', 'lab-kv-k', 'PRESETS:'));
  for (const nv of [2, 4, 8, 16, 64, 128]) {
    const b = tip(domEl('button', 'btn btn-xs', `N=${nv}`), 'lab.zeta.dpp_n');
    b.type = 'button';
    b.addEventListener('click', () => {
      nSl.value = String(nv);
      updateDpp();
    });
    nPresets.appendChild(b);
  }
  dppCtrl.append(dppSlRow, nPresets);

  const dppKv = domEl('div', 'lab-kv-grid');
  const dppCharts = domEl('div', 'zt-charts-2');
  const dppBox1 = tip(domEl('div', 'zt-chart-box'), 'lab.zeta.dpp_chart_r2');
  const dppBox2 = tip(domEl('div', 'zt-chart-box'), 'lab.zeta.dpp_chart_plancherel');
  dppCharts.append(dppBox1, dppBox2);

  function updateDpp() {
    const N = Number(nSl.value);
    const rMax = Number(rMaxSel.value);
    nLbl.textContent = `Fermions N = ${N}`;
    const res = runFermionDppSweep(uiWasm, N, rMax, 141);

    dppKv.textContent = '';
    for (const [k, v, cls, tk] of [
      ['PAULI EXCLUSION vs POISSON', `R₂^(N)(0) = ${res.r2At0.toFixed(4)} vs Poisson ${res.poissonCtrl.toFixed(1)}`, 'c-pure', 'lab.zeta.dpp_pauli'],
      ['QUADRATIC REPULSION (π²/3)r²', `Finite-N: ${res.quadCoeffN.toFixed(4)} → Dyson: ${res.quadCoeffInf.toFixed(4)}`, 'c-live', 'lab.zeta.dpp_repulsion'],
      ['MAX |R₂^(N) − (1−sinc²)|', `${res.maxAbsDiff.toFixed(5)} (O(1/N²) convergence)`, res.maxAbsDiff < 0.02 ? 'c-pure' : 'c-sorry', 'lab.zeta.dpp_err'],
      ['WASM KERNEL TIME', `${res.elapsedMs.toFixed(2)} ms (ui.wasm::zeta_fermion_dpp_sweep)`, 'c-live', 'lab.zeta.dpp_time'],
    ]) {
      const cell = tip(domEl('div', 'lab-kv-cell'), tk);
      cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
      dppKv.appendChild(cell);
    }

    dppBox1.textContent = '';
    const t1 = domEl('div', 'zt-chart-title');
    t1.append(domEl('span', '', '2-POINT PAIR CORRELATION R₂^(N)(0, r/N)'), domEl('span', 'c-live', `N=${N}`));
    dppBox1.append(t1, buildDppCorrelationSvg(res));

    dppBox2.textContent = '';
    const t2 = domEl('div', 'zt-chart-title');
    t2.append(domEl('span', '', 'PLANCHEREL DUALITY: TENT Λ(α) ⇔ sinc²(πr)'), domEl('span', 'c-pure', 'CLAUSE 1d'));
    dppBox2.append(t2, buildPlancherelTentSvg(res));
  }
  nSl.addEventListener('input', updateDpp);
  rMaxSel.addEventListener('change', updateDpp);
  updateDpp();

  const dppActs = domEl('div', 'zt-ctrl-row');
  const bFermSrc = leanMod(domEl('button', 'btn btn-xs', 'FermionSineDPP.lean'), 'PhysProof.Physics.Quantum.FermionSineDPP');
  bFermSrc.type = 'button';
  bFermSrc.addEventListener('click', () => onOpenSource?.('PhysProof.Physics.Quantum.FermionSineDPP'));
  const bHomSrc = leanMod(domEl('button', 'btn btn-xs', 'HongOuMandel.lean (Bosonic Twin)'), 'PhysProof.Physics.Quantum.HongOuMandel');
  bHomSrc.type = 'button';
  bHomSrc.addEventListener('click', () => onOpenSource?.('PhysProof.Physics.Quantum.HongOuMandel'));
  dppActs.append(bFermSrc, bHomSrc);

  const dppFormula = tip(
    domEl(
      'div',
      'zt-formula-bar',
      'Slater projection DPP on 1D ring: R₂^(N)(0, r/N) = 1 − [sin(πr) / (N sin(πr/N))]² → 1 − sinc²(πr) ≈ (π²/3)r² as r → 0. Clean-room 1D free-fermion physics consuming IteratedTensor.inner_antiTensor_antiTensor_eq_factorial_det (zero cue_/montgomery_ mislabeling).'
    ),
    'lab.zeta.dpp_formula'
  );
  exp1.append(exp1Hdr, dppCtrl, dppKv, dppCharts, dppActs, dppFormula);

  // --- Explorer 2: Procrustean 2-Qubit SLOCC Filter & Prime-Cutoff Entanglement Bench ---
  const exp2 = domEl('section', 'lab-card');
  exp2.setAttribute('aria-label', 'Explorer 2: Procrustean 2-Qubit SLOCC Filter and Prime-Cutoff Entanglement Bench');
  const exp2Hdr = tip(domEl('div', 'lab-card-hdr'), 'lab.zeta.slocc_bench');
  exp2Hdr.append(
    domEl('span', 'lab-card-title', 'EXPLORER 2 · PROCRUSTEAN 2-QUBIT SLOCC & PRIME-CUTOFF BENCH (ui.wasm)'),
    tip(domEl('span', 'zt-pill zt-st-blocker', 'FALSIFIES NAIVE SLOCC S_vN'), 'lab.zeta.slocc_falsifies')
  );

  const slCtrl = domEl('div', 'zt-ctrl-col');
  const slPair = domEl('div', 'zt-slider-pair');

  const thBox = tip(domEl('div', 'zt-slider-box'), 'lab.zeta.slocc_theta');
  const thTop = domEl('div', 'zt-slider-top');
  const thLbl = domEl('span', '', 'State θ = 0.6435 rad (3/5, 4/5)');
  thTop.append(domEl('span', 'lab-kv-k', 'INITIAL |ψ_θ⟩'), thLbl);
  const thSl = document.createElement('input');
  thSl.type = 'range';
  thSl.id = 'zt-slocc-theta';
  thSl.min = '0.08';
  thSl.max = '0.78';
  thSl.step = '0.01';
  thSl.value = '0.64';
  thSl.setAttribute('aria-label', 'Initial 2-qubit entanglement angle theta');
  thBox.append(thTop, thSl);

  const phBox = tip(domEl('div', 'zt-slider-box'), 'lab.zeta.slocc_phi');
  const phTop = domEl('div', 'zt-slider-top');
  const phLbl = domEl('span', '', 'Filter φ = 0.64 rad');
  phTop.append(domEl('span', 'lab-kv-k', 'LOCAL SLOCC A_φ'), phLbl);
  const phSl = document.createElement('input');
  phSl.type = 'range';
  phSl.id = 'zt-slocc-phi';
  phSl.min = '0.02';
  phSl.max = '1.55';
  phSl.step = '0.01';
  phSl.value = '0.64';
  phSl.setAttribute('aria-label', 'Local Procrustean SLOCC filter angle phi');
  phBox.append(phTop, phSl);
  slPair.append(thBox, phBox);

  const slPair2 = domEl('div', 'zt-slider-pair');
  const hadBox = tip(domEl('div', 'zt-slider-box'), 'lab.zeta.slocc_hadamard');
  const hadTop = domEl('div', 'zt-slider-top');
  const hadLbl = domEl('span', '', 'c = 0.00 (Diag Dephasing)');
  hadTop.append(domEl('span', 'lab-kv-k', 'HADAMARD CPTPMap C'), hadLbl);
  const hadSl = document.createElement('input');
  hadSl.type = 'range';
  hadSl.id = 'zt-had-c';
  hadSl.min = '0';
  hadSl.max = '1';
  hadSl.step = '0.05';
  hadSl.value = '0';
  hadSl.setAttribute('aria-label', 'Unit-diagonal Schur-Hadamard off-diagonal coherence c');
  hadBox.append(hadTop, hadSl);

  const betaBox = tip(domEl('div', 'zt-slider-box'), 'lab.zeta.slocc_beta');
  const betaTop = domEl('div', 'zt-slider-top');
  const betaLbl = domEl('span', '', 'β = 0.00 (Uniform)');
  betaTop.append(domEl('span', 'lab-kv-k', 'PRIME WEIGHT (2^a·3^b)^{-β/2}'), betaLbl);
  const betaSl = document.createElement('input');
  betaSl.type = 'range';
  betaSl.id = 'zt-prime-beta';
  betaSl.min = '0';
  betaSl.max = '3';
  betaSl.step = '0.1';
  betaSl.value = '0';
  betaSl.setAttribute('aria-label', 'Multiplicative prime weight exponent beta');
  betaBox.append(betaTop, betaSl);
  slPair2.append(hadBox, betaBox);

  let activeCutoff = 6;
  const slPresets = tip(domEl('div', 'zt-presets'), 'lab.zeta.slocc_presets');
  const bWitness = tip(domEl('button', 'btn btn-xs btn-verify', 'LEAN WITNESS (3/5,4/5) → BELL'), 'lab.zeta.slocc_presets');
  bWitness.type = 'button';
  bWitness.addEventListener('click', () => {
    const exactTh = Math.asin(0.6);
    thSl.value = exactTh.toFixed(4);
    phSl.value = exactTh.toFixed(4);
    updateSlocc(exactTh, exactTh);
  });
  const bId = tip(domEl('button', 'btn btn-xs', 'IDENTITY FILTER (φ=π/4)'), 'lab.zeta.slocc_presets');
  bId.type = 'button';
  bId.addEventListener('click', () => {
    // The slider moves in steps of 0.01, so it cannot hold pi/4: the filter gets the exact angle.
    phSl.value = (Math.PI / 4).toFixed(4);
    updateSlocc(null, Math.PI / 4);
  });
  const bPeak = tip(domEl('button', 'btn btn-xs', 'SNAP φ=θ (MAX BELL)'), 'lab.zeta.slocc_presets');
  bPeak.type = 'button';
  bPeak.addEventListener('click', () => {
    phSl.value = thSl.value;
    updateSlocc();
  });
  slPresets.append(bWitness, bId, bPeak);

  const cutRow = tip(domEl('div', 'zt-presets'), 'lab.zeta.slocc_cutoff');
  cutRow.appendChild(domEl('span', 'lab-kv-k', 'Fin 3×Fin 2 CUTOFF 2^a·3^b ≤ C:'));
  const cutBtns = new Map();
  for (const [cv, lbl] of [[2, 'C=2 (Sep)'], [3, 'C=3 (L-Cut)'], [6, 'C=6 (Lean Target)'], [12, 'C=12 (Full Prime-Box)']]) {
    const cb = tip(domEl('button', `fbtn${cv === 6 ? ' active' : ''}`, lbl), 'lab.zeta.slocc_cutoff');
    cb.type = 'button';
    cb.addEventListener('click', () => {
      activeCutoff = cv;
      for (const [k, btn] of cutBtns.entries()) btn.classList.toggle('active', k === cv);
      updateSlocc();
    });
    cutBtns.set(cv, cb);
    cutRow.appendChild(cb);
  }
  slCtrl.append(slPair, slPair2, slPresets, cutRow);

  const slVerdict = tip(domEl('div', 'zt-verdict-banner is-distill', ''), 'lab.zeta.slocc_verdict');
  const slKv = domEl('div', 'lab-kv-grid');
  const slCharts = domEl('div', 'zt-charts-2');
  const slBox1 = tip(domEl('div', 'zt-chart-box'), 'lab.zeta.slocc_chart_curve');
  const slBox2 = tip(domEl('div', 'zt-chart-box'), 'lab.zeta.slocc_chart_grid');
  slCharts.append(slBox1, slBox2);

  function updateSlocc(overrideTh = null, overridePh = null) {
    const th = overrideTh !== null ? overrideTh : Number(thSl.value);
    const ph = overridePh !== null ? overridePh : Number(phSl.value);
    const c = Number(hadSl.value);
    const beta = Number(betaSl.value);
    thLbl.textContent = `θ = ${th.toFixed(4)} rad`;
    phLbl.textContent = `φ = ${ph.toFixed(4)} rad`;
    hadLbl.textContent = c === 1 ? 'c = 1.00 (CPTPMap.id)' : c === 0 ? 'c = 0.00 (Proj Dephasing)' : `c = ${c.toFixed(2)}`;
    betaLbl.textContent = beta === 0 ? 'β = 0.00 (Uniform)' : `β = ${beta.toFixed(2)}`;

    const res = runSloccPrimeBench(uiWasm, { theta: th, filterPhi: ph, hadamardC: c, cutoffC: activeCutoff, beta });
    const increased = res.sPostBits > res.sInitBits + 1e-4;
    slVerdict.className = `zt-verdict-banner ${increased ? 'is-distill' : 'is-neutral'}`;
    slVerdict.textContent = increased
      ? `PROCRUSTEAN DISTILLATION: S_vN ROSE ${res.sInitBits.toFixed(4)} → ${res.sPostBits.toFixed(4)} bits (+${(res.sPostBits - res.sInitBits).toFixed(4)}b, p_succ=${(res.pSucc * 100).toFixed(1)}%) · SCHMIDT RANK STAYED ${res.rankInit} → ${res.rankPost}!`
      : `SLOCC FILTER: S_vN = ${res.sPostBits.toFixed(4)} bits (init ${res.sInitBits.toFixed(4)}b) · SCHMIDT RANK ${res.rankInit} → ${res.rankPost} (MONOTONE <= ${res.rankInit})`;

    slKv.textContent = '';
    for (const [k, v, cls, tk] of [
      ['SLOCC ENTROPY S_vN(ρ_A → ρ\'_A)', `${res.sInitNats.toFixed(4)} → ${res.sPostNats.toFixed(4)} nats (${res.sPostBits.toFixed(4)} b / ln 2)`, increased ? 'c-ax' : 'c-live', 'lab.zeta.slocc_entropy'],
      ['SCHMIDT RANK · SUCCESS PROB', `rank ${res.rankInit} → ${res.rankPost} · p_succ = ${(res.pSucc * 100).toFixed(2)}%`, 'c-pure', 'lab.zeta.slocc_schmidt'],
      ['HADAMARD CPTPMap CONTRAST', `Deph S_vN: 0 → ${res.sHadamardDephBits.toFixed(3)}b · DPI I: ${(2 * res.sInitBits).toFixed(3)} → ${res.miHadamardBits.toFixed(3)}b`, 'c-live', 'lab.zeta.slocc_dpi'],
      [`Fin 3×Fin 2 PRIME CUTOFF (C=${res.cutoffC})`, res.primeSeparable ? `SEPARABLE (rank=1 · I(A:B) = 0.0000 bits)` : `ENTANGLED (rank=2 · I(A:B) = ${res.miPrimeBits.toFixed(4)} bits)`, res.primeSeparable ? 'c-pure' : 'c-pillar', 'lab.zeta.slocc_prime_kv'],
    ]) {
      const cell = tip(domEl('div', 'lab-kv-cell'), tk);
      cell.append(domEl('span', 'lab-kv-k', k), domEl('span', `lab-kv-v ${cls}`.trim(), v));
      slKv.appendChild(cell);
    }

    slBox1.textContent = '';
    const t1 = domEl('div', 'zt-chart-title');
    t1.append(domEl('span', '', 'SLOCC ENTROPY S_vN(ρ\'_A) vs FILTER φ'), domEl('span', 'c-live', `${res.elapsedMs.toFixed(2)} ms`));
    slBox1.append(t1, buildSloccCurveSvg(res));

    slBox2.textContent = '';
    const t2 = domEl('div', 'zt-chart-title');
    t2.append(domEl('span', '', 'Fin 3 × Fin 2 PRIME-CUTOFF STATE'), domEl('span', res.primeSeparable ? 'c-pure' : 'c-pillar', `C=${res.cutoffC}`));
    slBox2.append(t2, buildPrimeBoxSvg(res));
  }
  thSl.addEventListener('input', () => updateSlocc());
  phSl.addEventListener('input', () => updateSlocc());
  hadSl.addEventListener('input', () => updateSlocc());
  betaSl.addEventListener('input', () => updateSlocc());
  updateSlocc(Math.asin(0.6), Math.asin(0.6));

  const slActs = domEl('div', 'zt-ctrl-row');
  const bGramSrc = leanMod(domEl('button', 'btn btn-xs', 'MultipartiteGramEntropy.lean'), 'PhysProof.Physics.Quantum.MultipartiteGramEntropy');
  bGramSrc.type = 'button';
  bGramSrc.addEventListener('click', () => onOpenSource?.('PhysProof.Physics.Quantum.MultipartiteGramEntropy'));
  const bDpiSrc = leanMod(domEl('button', 'btn btn-xs', 'QuantumInfo.DPI'), 'PhysProof.QuantumInfo.DPI');
  bDpiSrc.type = 'button';
  bDpiSrc.addEventListener('click', () => onOpenSource?.('PhysProof.QuantumInfo.DPI'));
  slActs.append(bGramSrc, bDpiSrc);

  const slFormula = tip(
    domEl(
      'div',
      'zt-formula-bar',
      'Procrustean local filter A_φ = diag(sin φ, cos φ)/max maps |ψ_θ⟩ = cos θ|00⟩ + sin θ|11⟩ at φ = θ to exact Bell state |Φ+⟩ (S_vN = ln 2 = 1.000 bit) while preserving discrete Schmidt rank ≤ 2. Contrast with trace-preserving Schur–Hadamard CPTPMap Φ_C(ρ) = C ⊙ ρ where S_vN is non-decreasing and mutual information strictly obeys DPI.'
    ),
    'lab.zeta.slocc_formula'
  );
  exp2.append(exp2Hdr, slCtrl, slVerdict, slKv, slCharts, slActs, slFormula);

  benchGrid.append(exp1, exp2);

  // ===========================================================================
  // STROGATZ 7-PERSPECTIVE OBSTRUCTION ATLAS & G1–G6 RH GATE SCORECARD
  // ===========================================================================
  const atlasSec = domEl('section', 'lab-card');
  atlasSec.setAttribute('aria-label', 'Strogatz 7-Perspective Obstruction Atlas and G1-G6 RH Gate Scorecard');
  const atlasHdr = tip(domEl('div', 'zt-sec-hdr'), 'lab.zeta.atlas');
  atlasHdr.append(
    domEl('span', 'zt-sec-title', 'STROGATZ 7-PERSPECTIVE OBSTRUCTION ATLAS & G1–G6 RH GATE SCORECARD'),
    domEl('span', 'zt-sec-sub', `${doc.research_id || '—'} · Exact verified bridges vs. hard mathematical no-gos`)
  );

  const atlasGrid = domEl('div', 'zt-atlas-grid');
  for (const item of doc.strogatz_atlas || []) {
    const card = domEl('article', `zt-atlas-card is-${item.tone || 'obstruction'}`);
    const top = tip(domEl('div', 'zt-atlas-hdr'), 'lab.zeta.atlas');
    top.append(domEl('span', 'zt-atlas-num', `PERSPECTIVE (${plain(item.num)})`), leanMod(domEl('span', 'zt-code-chip', item.module || 'PhysProof'), item.module || ''));
    const name = tip(domEl('h3', 'zt-atlas-name', item.name || ''), 'lab.zeta.atlas');
    const bLbl = tip(domEl('span', 'zt-atlas-lbl', 'VERIFIED MATHEMATICAL BRIDGE'), 'lab.zeta.atlas_bridge');
    const bTxt = tip(domEl('div', 'zt-atlas-txt', item.bridge || ''), 'lab.zeta.atlas_bridge');
    const oLbl = tip(domEl('span', 'zt-atlas-lbl', 'RIGOROUS OBSTRUCTION / NO-GO'), 'lab.zeta.atlas_obstruction');
    const oTxt = tip(domEl('div', 'zt-atlas-obs', item.obstruction || ''), 'lab.zeta.atlas_obstruction');
    const foot = domEl('div', 'zt-atlas-foot');
    const isBridge = item.tone === 'proved' || item.tone === 'pure';
    const dm = zetaStatusMeta(isBridge ? 'PROVED & KERNEL-VERIFIED' : item.tone === 'live' ? 'IN PROGRESS' : 'QUARANTINED FRONTIER AXIOM');
    foot.appendChild(tip(domEl('span', dm.pillCls, item.disposition || ''), isBridge ? 'lab.zeta.atlas_bridge' : 'lab.zeta.atlas_obstruction'));
    if (item.module) {
      const bSrc = leanMod(domEl('button', 'btn btn-xs', '#SOURCE'), item.module);
      bSrc.type = 'button';
      bSrc.addEventListener('click', () => onOpenSource?.(item.module));
      foot.appendChild(bSrc);
    }
    card.append(top, name, bLbl, bTxt, oLbl, oTxt, foot);
    atlasGrid.appendChild(card);
  }

  const gatesHdr = tip(domEl('div', 'lab-sub-hdr', '6-GATE RH / ERH RETIREMENT SCORECARD (CNL-20261208-BE56 · CNL-20261214-1A9F)'), 'lab.zeta.gates');
  const gatesWrap = domEl('div', 'zt-gates-wrap');
  const gatesTbl = domEl('table', 'zt-gates-tbl');
  const thead = document.createElement('thead');
  const htr = domEl('tr');
  for (const h of ['GATE', 'REQUIREMENT', 'ANTHROPIC / ALPÖGE', 'OPENAI FAMILY 384 ATG', 'VERDICT']) {
    htr.appendChild(tip(domEl('th', '', h), 'lab.zeta.gates'));
  }
  thead.appendChild(htr);
  const tbody = document.createElement('tbody');
  for (const g of doc.rh_gates || []) {
    const tr = tip(document.createElement('tr'), String(g.gate || '').toUpperCase().startsWith('G6') ? 'lab.zeta.kpi_g6' : 'lab.zeta.gates');
    const vm = zetaStatusMeta(g.verdict || 'NO VERDICT');
    tr.append(
      domEl('td', 'zt-gate-id', g.gate),
      domEl('td', '', g.name),
      domEl('td', '', g.anthropic_lineage),
      domEl('td', '', g.openai_lineage)
    );
    const tdV = document.createElement('td');
    tdV.appendChild(domEl('span', vm.pillCls, g.verdict));
    tr.appendChild(tdV);
    tbody.appendChild(tr);
  }
  gatesTbl.append(thead, tbody);
  gatesWrap.appendChild(gatesTbl);

  const rhStepperHost = domEl('div', 'zt-rh-stepper-host');
  import(assetUrl('./viz_kit.js'))
    .then((vk) => {
      if (!vk || !(doc.rh_gates || []).length) return;
      const gSteps = (doc.rh_gates || []).map((g, idx) => {
        const v = String(g.verdict || '').toUpperCase();
        const status = v.includes('PARTIAL') || v.includes('ACTIVE') ? 'active' : v.includes('CLOSED') || v.includes('PASS') || v.includes('PROVED') ? 'pass' : 'warn';
        return {
          code: g.gate || `G${idx + 1}`,
          status,
          statusLabel: v.slice(0, 12),
          label: g.name || `Gate ${idx + 1}`,
          sub: String(g.anthropic_lineage || '').slice(0, 28),
        };
      });
      rhStepperHost.replaceChildren(
        vk.buildGateStepper({
          title: '6-GATE RH / ERH RETIREMENT TRACK',
          icon: 'lab-zeta',
          badge: `${gSteps.filter((s) => s.status === 'pass').length}/${gSteps.length} CLOSED`,
          badgeCls: 'c-live',
          steps: gSteps,
        })
      );
    })
    .catch(() => {});

  atlasSec.append(atlasHdr, atlasGrid, gatesHdr, rhStepperHost, gatesWrap);

  // ===========================================================================
  // 4-STAGE CAMPAIGN SCOREBOARD (live-updated on 15s poll)
  // ===========================================================================
  const stageSec = domEl('section', 'lab-card');
  stageSec.setAttribute('aria-label', '4-Stage Clean-Room Zeta Campaign Scoreboard');
  const stageHdr = tip(domEl('div', 'zt-sec-hdr'), 'lab.zeta.stages');
  stageHdr.append(
    domEl('span', 'zt-sec-title', '4-STAGE CAMPAIGN SCOREBOARD · CNL-20261214-1A9F CLEAN-ROOM CC0-1.0 EXECUTION'),
    domEl('span', 'zt-sec-sub', 'Live theorem status pills · 1-click #source Lean 4 viewer links')
  );
  const stagesGrid = domEl('div', 'zt-stages-grid');

  function renderStages() {
    stagesGrid.textContent = '';
    for (const st of doc.stages || []) {
      const col = domEl('div', 'zt-stage-col');
      const sm = zetaStatusMeta(st.status);
      const top = tip(domEl('div', 'zt-stage-top'), 'lab.zeta.stages');
      top.append(domEl('span', 'zt-stage-num', `STAGE ${st.num ?? '—'} · ${st.owner || ''}`), domEl('span', sm.pillCls, sm.label));
      col.append(
        top,
        tip(domEl('h3', 'zt-stage-title', st.title || ''), 'lab.zeta.stages'),
        tip(domEl('p', 'zt-stage-sum', st.summary || ''), 'lab.zeta.stages')
      );

      const tList = domEl('div', 'zt-targets-list');
      for (const tgt of st.targets || []) {
        const tm = zetaStatusMeta(tgt.status);
        const card = domEl('div', `zt-tgt-card ${tm.cardCls}`);
        const hdr = tip(domEl('div', 'zt-tgt-hdr'), 'lab.zeta.stages');
        hdr.append(domEl('span', 'zt-tgt-title', tgt.title || ''), tip(domEl('span', tm.pillCls, tm.label), tm.key === 'proved' ? 'lab.pi.status_proved' : tm.key === 'blocker' ? 'lab.zeta.kpi_blockers' : tm.key === 'audit' ? 'lab.pi.status_audit' : tm.key === 'obstruction' ? 'lab.pi.status_frontier' : 'lab.pi.status_progress'));
        const plain = tip(domEl('div', 'zt-tgt-plain', tgt.plain_english || ''), 'lab.zeta.stages');
        const metaRow = domEl('div', 'zt-tgt-meta');
        if (tgt.module) {
          const fullDecl = tgt.decl ? `${tgt.module}.${tgt.decl}` : '';
          metaRow.appendChild(leanMod(domEl('span', 'zt-code-chip', `${tgt.module}${tgt.decl ? '.' + tgt.decl : ''}`), tgt.module, fullDecl));
        }
        if (Array.isArray(tgt.axioms) && tgt.axioms.length) {
          metaRow.appendChild(tip(domEl('span', 'zt-code-chip', `axioms: [${tgt.axioms.join(', ')}]`), 'lab.quest.axioms'));
        }
        if (tgt.evidence_note) metaRow.appendChild(tip(domEl('span', 'zt-code-chip', tgt.evidence_note), 'lab.zeta.stages'));

        const acts = domEl('div', 'zt-tgt-acts');
        if (tgt.module) {
          const bSrc = leanMod(domEl('button', 'btn btn-xs', 'LEAN #SOURCE'), tgt.module);
          bSrc.type = 'button';
          bSrc.addEventListener('click', () => onOpenSource?.(tgt.module));
          acts.appendChild(bSrc);
          if (onOpenInIndex) {
            const bIdx = leanMod(domEl('button', 'btn btn-xs', 'SEARCH CORPUS'), tgt.module);
            bIdx.type = 'button';
            bIdx.addEventListener('click', () => onOpenInIndex(tgt.module.split('.').pop() || tgt.module));
            acts.appendChild(bIdx);
          }
        }
        card.append(hdr, plain, metaRow, acts);
        tList.appendChild(card);
      }
      col.appendChild(tList);
      stagesGrid.appendChild(col);
    }
  }
  renderStages();
  stageSec.append(stageHdr, stagesGrid);

  // ===========================================================================
  // FOREVER APPEND-ONLY 6-SECTION FIELD NOTEBOOK + 15s LIVE AUTO-REFRESH
  // ===========================================================================
  const feedSec = domEl('section', 'lab-card');
  feedSec.id = 'zeta-field-notebook';
  feedSec.setAttribute('aria-label', 'Forever Append-Only Field Notebook and Live Swarm Dispatches');

  const feedBar = tip(domEl('div', 'zt-feed-bar'), 'lab.zeta.notebook');
  const feedTitle = domEl('span', 'zt-sec-title', '');
  const feedCtrls = domEl('div', 'zt-feed-ctrls');

  const unseenBadge = tip(domEl('button', 'zt-unseen-badge', ''), 'lab.zeta.notebook');
  unseenBadge.type = 'button';
  unseenBadge.id = 'zt-unseen-badge';
  unseenBadge.hidden = true;
  unseenBadge.addEventListener('click', () => {
    seenSeq = getMaxSeq(doc);
    unseenCount = 0;
    unseenBadge.hidden = true;
    renderDispatches();
    feedSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const btnAuto = tip(domEl('button', 'fbtn active', '15s LIVE POLL: ON'), 'lab.zeta.notebook');
  btnAuto.type = 'button';
  btnAuto.id = 'zt-poll-toggle';
  btnAuto.setAttribute('aria-pressed', 'true');
  btnAuto.addEventListener('click', () => {
    autoRefresh = !autoRefresh;
    btnAuto.classList.toggle('active', autoRefresh);
    btnAuto.textContent = autoRefresh ? '15s LIVE POLL: ON' : '15s LIVE POLL: PAUSED';
    btnAuto.setAttribute('aria-pressed', autoRefresh ? 'true' : 'false');
    syncPollTimer();
  });

  const btnRefresh = tip(domEl('button', 'btn btn-xs', 'REFRESH NOW'), 'lab.zeta.notebook');
  btnRefresh.type = 'button';
  btnRefresh.addEventListener('click', () => pollLiveData(true));

  const pollMeta = tip(domEl('span', 'pill pill-muted', 'FOREVER APPEND-ONLY'), 'lab.zeta.notebook');
  feedCtrls.append(unseenBadge, btnAuto, btnRefresh, pollMeta);
  feedBar.append(feedTitle, feedCtrls);

  const filterRow = domEl('div', 'zt-filter-chips');
  const filterBtns = new Map();
  const filterSpecs = [
    ['all', 'ALL'],
    ['proved', 'PROVED & KERNEL-VERIFIED'],
    ['blocker', 'BLOCKER / PIVOTING'],
    ['audit', 'UNDER BLIND AUDIT'],
    ['obstruction', 'QUARANTINED AXIOM'],
    ['progress', 'IN PROGRESS'],
  ];
  for (const [k, lbl] of filterSpecs) {
    const fb = tip(
      domEl('button', `fbtn${k === 'all' ? ' active' : ''}`, lbl),
      k === 'all' ? 'lab.zeta.notebook' : k === 'proved' ? 'lab.pi.status_proved' : k === 'blocker' ? 'lab.zeta.kpi_blockers' : k === 'audit' ? 'lab.pi.status_audit' : k === 'obstruction' ? 'lab.pi.status_frontier' : 'lab.pi.status_progress'
    );
    fb.type = 'button';
    fb.addEventListener('click', () => {
      activeFilter = k;
      for (const [fk, btn] of filterBtns.entries()) btn.classList.toggle('active', fk === k);
      renderDispatches();
    });
    filterBtns.set(k, fb);
    filterRow.appendChild(fb);
  }

  const feedList = domEl('div', 'zt-feed-list');

  function renderDispatches() {
    const dispatches = Array.isArray(doc.dispatches) ? doc.dispatches : [];
    feedTitle.textContent = `FOREVER APPEND-ONLY FIELD NOTEBOOK · ${fig(doc.dispatches?.length)} LIVE DISPATCHES`;
    feedList.textContent = '';
    const ordered = [...dispatches].sort((a, b) => (Number(b.seq) || 0) - (Number(a.seq) || 0));
    const filtered = activeFilter === 'all'
      ? ordered
      : ordered.filter((d) => zetaStatusMeta(d.status).key === activeFilter);

    if (!filtered.length) {
      feedList.appendChild(domEl('div', 'lab-verify-hint', 'No dispatches match this status filter yet.'));
      return;
    }

    for (const dp of filtered) {
      const sm = zetaStatusMeta(dp.status);
      const card = domEl('article', `zt-disp-card ${sm.cardCls}`);
      const hdr = tip(domEl('div', 'zt-disp-hdr'), 'lab.zeta.notebook');
      const smTip = sm.key === 'proved' ? 'lab.pi.status_proved' : sm.key === 'blocker' ? 'lab.zeta.kpi_blockers' : sm.key === 'audit' ? 'lab.pi.status_audit' : sm.key === 'obstruction' ? 'lab.pi.status_frontier' : 'lab.pi.status_progress';
      hdr.append(
        domEl('span', 'zt-disp-seq', `#${plain(dp.seq)}`),
        tip(domEl('span', sm.pillCls, sm.label), smTip),
        domEl('span', 'pill', dp.tag || dp.stage || `Wave ${dp.wave ?? '—'}`),
        domEl('span', 'pill pill-muted', `@${dp.author || 'swarm'}`),
        domEl('span', 'zt-disp-ts', String(dp.timestamp_utc || '').replace('T', ' ').replace('Z', ' UTC'))
      );

      const title = tip(domEl('h3', 'zt-disp-title', dp.title || ''), 'lab.zeta.notebook');
      const dGrid = tip(domEl('div', 'zt-disp-grid'), 'lab.zeta.notebook');

      const c1 = domEl('div', 'zt-disp-cell is-hyp');
      c1.append(domEl('span', 'zt-disp-k', '1 · HYPOTHESIS / TARGET ON THE BENCH'), domEl('div', 'zt-disp-v', dp.hypothesis || '—'));

      const c2 = domEl('div', 'zt-disp-cell is-cool');
      c2.append(domEl('span', 'zt-disp-k', "2 · WHY IT'S COOL (THE BIG PICTURE)"), domEl('div', 'zt-disp-v', dp.why_cool || '—'));

      const c3 = domEl('div', 'zt-disp-cell is-brk');
      c3.append(domEl('span', 'zt-disp-k', '3 · THE BLOCKER / WHAT ACTUALLY BROKE'), domEl('div', 'zt-disp-v', dp.blocker || '—'));

      const c4 = domEl('div', 'zt-disp-cell is-aha');
      c4.append(domEl('span', 'zt-disp-k', '4 · THE AHA & SOLUTION PIVOT'), domEl('div', 'zt-disp-v', dp.aha_pivot || '—'));

      const ev = dp.evidence || {};
      const c5 = domEl('div', 'zt-disp-cell is-ev');
      c5.append(domEl('span', 'zt-disp-k', '5 · HARD KERNEL & COLAB EVIDENCE'), domEl('div', 'zt-disp-v', ev.summary || '—'));
      const evMeta = domEl('div', 'zt-tgt-meta');
      if (ev.module) {
        const fullDecl = ev.decl ? `${ev.module}.${ev.decl}` : '';
        evMeta.appendChild(leanMod(domEl('span', 'zt-code-chip', `${ev.module}${ev.decl ? '.' + ev.decl : ''}`), ev.module, fullDecl));
      }
      if (Array.isArray(ev.axioms) && ev.axioms.length) evMeta.appendChild(tip(domEl('span', 'zt-code-chip', `axioms: [${ev.axioms.join(', ')}]`), 'lab.quest.axioms'));
      if (ev.colab_metrics) evMeta.appendChild(tip(domEl('span', 'zt-code-chip', ev.colab_metrics), 'lab.zeta.notebook'));
      if (ev.kernel_status) evMeta.appendChild(tip(domEl('span', 'zt-code-chip', ev.kernel_status), 'lab.pi.status_proved'));
      if (ev.module) {
        const bSrc = leanMod(domEl('button', 'btn btn-xs btn-verify', 'VIEW #SOURCE'), ev.module);
        bSrc.type = 'button';
        bSrc.addEventListener('click', () => onOpenSource?.(ev.module));
        evMeta.appendChild(bSrc);
      }
      if (evMeta.childNodes.length) c5.appendChild(evMeta);

      const c6 = domEl('div', 'zt-disp-cell is-nxt');
      c6.append(domEl('span', 'zt-disp-k', '6 · WHAT THE SWARM IS ATTACKING NEXT'), domEl('div', 'zt-disp-v', dp.next_attack || '—'));

      dGrid.append(c1, c2, c3, c4, c5, c6);
      card.append(hdr, title, dGrid);
      feedList.appendChild(card);
    }
  }
  renderDispatches();

  // Embedded non-truncating LiveTraceRoom feed (room=lab + room=main)
  const liveStrip = domEl('div', 'zt-live-strip');
  const liveHdr = tip(domEl('div', 'zt-sec-hdr'), 'lab.zeta.notebook');
  const liveCountPill = domEl('span', 'pill pill-muted', 'room=lab + room=main · 15s POLL');
  liveHdr.append(
    domEl('span', 'zt-sec-title', 'LIVE TRACE STREAM · MultipartiteGramEntropy | FermionSineDPP | BerryKeating | [ZETA-LAB]'),
    liveCountPill
  );
  const liveList = domEl('div', 'zt-live-list');
  liveList.appendChild(domEl('div', 'lab-verify-hint', 'Polling LiveTraceRoom (room=lab & room=main) for live Zeta campaign events…'));
  liveStrip.append(liveHdr, liveList);

  async function pollLiveTraces() {
    try {
      const [rLab, rMain] = await Promise.all([
        fetch('/?log=live&room=lab&limit=80', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/?log=live&room=main&limit=80', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (destroyed) return;
      if (!rLab && !rMain) throw new Error('neither room answered');
      const merged = [
        ...((Array.isArray(rLab?.events) ? rLab.events : []).map((e) => ({ ...e, _room: 'lab' }))),
        ...((Array.isArray(rMain?.events) ? rMain.events : []).map((e) => ({ ...e, _room: 'main' }))),
      ];
      const matched = filterZetaLiveEvents(merged);
      const dedup = new Map();
      for (const e of matched) {
        const key = `${e._room}:${e.seq ?? e.id ?? e.ts}:${String(e.text || '').slice(0, 48)}`;
        if (!dedup.has(key)) dedup.set(key, e);
      }
      const rows = [...dedup.values()].sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));
      liveCountPill.textContent = `${rows.length} MATCHING EVENTS · room=lab + main`;
      liveList.textContent = '';
      if (!rows.length) {
        liveList.appendChild(
          domEl(
            'div',
            'lab-verify-hint',
            'No live MultipartiteGramEntropy / FermionSineDPP / BerryKeating / [ZETA-LAB] events in latest 80 room entries yet — Colab builds & swarm dispatches stream here automatically.'
          )
        );
        return;
      }
      for (const e of rows) {
        const row = tip(domEl('div', 'zt-live-row'), 'lab.zeta.notebook');
        const tsStr = e.ts ? new Date(e.ts).toISOString().slice(11, 19) + ' UTC' : '';
        const modChip = domEl('span', 'zt-code-chip', `${e._room}:${e.module || e.kind || 'live'}`);
        if (e.module && String(e.module).includes('.')) leanMod(modChip, String(e.module));
        else tip(modChip, 'lab.zeta.notebook');
        row.append(
          domEl('span', 'zt-live-ts', tsStr),
          modChip,
          domEl('span', 'zt-live-txt', String(e.text || ''))
        );
        liveList.appendChild(row);
      }
    } catch {
      if (!destroyed) {
        liveCountPill.textContent = 'OFFLINE · room=lab + main';
        liveList.textContent = '';
        liveList.appendChild(domEl('div', 'lab-verify-hint', 'LiveTraceRoom offline in local static mode; append-only /lab-zeta.json dispatches remain live above.'));
      }
    }
  }

  async function pollLiveData(manual = false) {
    if (destroyed) return;
    try {
      const fresh = await fetchManifest();
      if (destroyed) return;
      const freshMax = getMaxSeq(fresh);
      const prevMax = getMaxSeq(doc);
      doc = fresh;
      noticeTag.textContent = charterText(doc);
      renderKpis();
      renderStages();
      if (manual) {
        seenSeq = freshMax;
        unseenCount = 0;
        unseenBadge.hidden = true;
      } else if (freshMax > seenSeq) {
        unseenCount = freshMax - seenSeq;
        unseenBadge.textContent = `+${unseenCount} NEW DISPATCH${unseenCount === 1 ? '' : 'ES'} · CLICK TO FOCUS`;
        unseenBadge.hidden = false;
      }
      if (freshMax !== prevMax || manual) {
        renderDispatches();
      }
      pollMeta.textContent = `SYNCED ${new Date().toISOString().slice(11, 19)} UTC`;
    } catch {
      if (!destroyed) pollMeta.textContent = 'POLL RETRYING…';
    }
    await pollLiveTraces();
  }

  let paused = false;

  function syncPollTimer() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (autoRefresh && !destroyed && !paused) {
      pollTimer = setInterval(() => {
        if (!destroyed && !paused && (typeof document === 'undefined' || !document.hidden)) {
          pollLiveData(false);
        }
      }, 15000);
    }
  }

  pollLiveTraces();
  syncPollTimer();

  feedSec.append(feedBar, filterRow, feedList, liveStrip);
  root.append(notice, kpiStrip, benchGrid, atlasSec, stageSec, feedSec);
  hostEl.appendChild(root);

  return {
    setPaused(nextPaused) {
      const next = Boolean(nextPaused);
      if (paused === next) return;
      paused = next;
      syncPollTimer();
      if (!paused && !destroyed) pollLiveData(false);
    },
    destroy() {
      destroyed = true;
      paused = true;
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    },
  };
}
