// PhysProof Live — Strictly Lazy #lab/ym: Constructive Yang-Mills, FMS Higgs, 3D Singer-Gribov & Pure-CIC_0 Dual-Wasm Verifier
// Zero cold-boot bytes on / · Zero inline styles · Zero innerHTML · Zero emojis · OLED #000000 · 0 Hz idle RAF · Strict CSP.

const SVG_NS = 'http://www.w3.org/2000/svg';
const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

const { MISSING, fig, fixed, has, plain } = await import(assetUrl('./figures.js'));

/* ---------- Pure helpers (zero DOM, exported for unit tests) ---------- */

export const YM_LEAN_CLAIMS = Object.freeze([
  Object.freeze({
    tag: 'PP-0254',
    badge: 'SPECIAL CASE',
    module: 'PhysProof.Physics.QFT.Constructive.WilsonDurhuusFrohlichAreaLaw',
    decl: 'wilsonW_durhuusFrohlich_area_law_beta',
    summary:
      'Finite-box-uniform 4D Durhuus-Frohlich rectangular R x T Wilson loop area law |<W(R,T)>| <= exp(-sigma(beta) R T) for 0 < beta <= 1/160 and SU(N), N >= 2, with sigma(beta) = -log(12(1 - exp(-2 beta))) > log 2.',
  }),
  Object.freeze({
    tag: 'PP-0007',
    badge: 'AXIOM RETIRED',
    module: 'PhysProof.Physics.QFT.Constructive.WilsonDurhuusFrohlichAreaLaw',
    decl: 'temporalTransferMatrix_positive_unconditional',
    summary:
      'Retires transferMatrix_spectral_square_root_exists: proves unique positive-semidefinite self-adjoint bounded L^2 square root A* A = T for arbitrary finite-lattice SU(N) temporal transfer matrices.',
  }),
  Object.freeze({
    tag: 'PP-0255',
    badge: 'AXIOM RETIRED',
    module: 'PhysProof.Physics.GUT.SymmetryBreaking',
    decl: 'fms_mechanism_statement',
    summary:
      'Retires FmsMechanismHolds.placeholder: proves SU(2) gauge invariance of O_H = ||Phi||^2 and composite vector triplet, radial covariance expansion, dressed-link Proca bound, and Elitzur <Phi>=0 with strictly positive vector channel.',
  }),
  Object.freeze({
    tag: 'PP-0256',
    badge: 'AXIOM RETIRED',
    module: 'PhysProof.Geometry.FiberBundle.GaugeTransformation',
    decl: 'gribov_no_global_gauge',
    summary:
      'Retires gribov_no_global_gauge_axiom: proves no continuous global gauge slice exists for smooth SU(2) connections on D^3 under boundary-trivial gauge maps descending to S^3 via pi_3(SU(2)) ~= Z, with inhabited C^0 topology and dual-polar controls.',
  }),
  Object.freeze({
    tag: 'PP-0014',
    badge: 'AXIOM RETIRED',
    module: 'PhysProof.Targets.GrandUnification',
    decl: 'grand_unified_bootstrap',
    summary:
      'Retires BekensteinVerificationBoundHolds.placeholder via casini_bekenstein_from_relative_entropy with positive Rindler radius guard 0 < R -> 0 < 2 pi R, leaving grand_unified_bootstrap 100% placeholder-free.',
  }),
]);

export function creutzRowsFromManifest(manifest, group = 'su2', pair = '2x2') {
  const src = group === 'su3' ? manifest?.su3_4d : manifest?.su2_4d;
  const rows = Array.isArray(src?.beta_scan) ? src.beta_scan : [];
  const scKey = group === 'su3' ? 'analytic_sigma_sc_log_beta_over_18' : 'analytic_sigma_sc_log_beta_over_4';
  const out = [];
  for (const row of rows) {
    if (!has(row?.beta)) continue;
    const creutzSrc = row.creutz_mh || row.creutz_bare || row.creutz || {};
    const entry = creutzSrc[pair] || {};
    const wl = row.wilson_loops_mh || row.wilson_loops || row.wilson_loops_bare || {};
    out.push({
      beta: Number(row.beta),
      chi: entry.valid && has(entry.chi) ? Number(entry.chi) : null,
      err: entry.valid && has(entry.err) ? Number(entry.err) : null,
      w11: has(wl['1x1']?.mean) ? Number(wl['1x1'].mean) : null,
      w22: has(wl['2x2']?.mean) ? Number(wl['2x2'].mean) : null,
      sigmaSc: has(row[scKey]) ? Number(row[scKey]) : null,
      sigmaDf: has(row.analytic_sigma_df) ? Number(row.analytic_sigma_df) : null,
      unitarityErr: has(row.max_unitarity_err) ? Number(row.max_unitarity_err) : null,
    });
  }
  return out.sort((a, b) => a.beta - b.beta);
}

export function interpolateHorizonSample(pathPoints, tVal) {
  if (!Array.isArray(pathPoints) || pathPoints.length === 0) return null;
  const t = Math.max(0, Math.min(1, Number(tVal) || 0));
  const sorted = [...pathPoints].filter((p) => has(p?.t) && has(p?.lambda1)).sort((a, b) => a.t - b.t);
  if (sorted.length === 0) return null;
  if (t <= sorted[0].t) return { ...sorted[0], t };
  const last = sorted[sorted.length - 1];
  if (t >= last.t) return { ...last, t };
  for (let i = 0; i + 1 < sorted.length; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t;
      const u = span > 1e-12 ? (t - a.t) / span : 0;
      const lerp = (x, y) => (has(x) && has(y) ? x + u * (y - x) : null);
      return {
        t,
        lambda1: lerp(a.lambda1, b.lambda1),
      };
    }
  }
}

export function tamperNdjsonTargetProof(rawBytes) {
  const txt = new TextDecoder().decode(rawBytes);
  const lines = txt.trimEnd().split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (line.includes('"thm"') && /"value":\d+/.test(line)) {
      lines[i] = line.replace(/"value":(\d+)/, (_, n) => `"value":${n === '0' ? 1 : 0}`);
      return new TextEncoder().encode(`${lines.join('\n')}\n`);
    }
  }
  const mut = new Uint8Array(rawBytes);
  if (mut.length > 0) mut[mut.length - 1] ^= 0xff;
  return mut;
}

async function gunzipArrayBuffer(buf) {
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([buf]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function summarizeYmManifest(manifest) {
  if (!manifest || typeof manifest !== 'object') return null;
  const closures = manifest.closures && typeof manifest.closures === 'object' ? manifest.closures : {};
  const area = closures.ym_area_law_cic0 || null;
  const gribov = closures.ym_gribov_copy_cic0 || null;
  const su2Rows = creutzRowsFromManifest(manifest, 'su2', '2x2');
  const su3Rows = creutzRowsFromManifest(manifest, 'su3', '2x2');
  const slices = Array.isArray(manifest.gribov_3d?.slices)
    ? manifest.gribov_3d.slices.filter((sl) => has(sl?.beta))
    : [];
  return {
    schema: manifest.schema || null,
    pool: manifest.compute?.compute_pool || null,
    accelerator: manifest.compute?.accelerator || null,
    su2Count: su2Rows.length,
    su3Count: su3Rows.length,
    gribovSliceCount: slices.length,
    areaClosureReady: Boolean(area && has(area.raw_bytes) && area.raw_bytes > 0),
    gribovClosureReady: Boolean(gribov && has(gribov.raw_bytes) && gribov.raw_bytes > 0),
    // Unknown as long as a closure doesn't say whether it uses axioms.
    cic0Ready: [area, gribov].every((c) => !c || typeof c.zero_axioms === 'boolean') && (area || gribov)
      ? [area, gribov].filter((c) => c?.zero_axioms).length
      : null,
    retiredCount: has(manifest.wave1_axioms_retired?.retired_count)
      ? Number(manifest.wave1_axioms_retired.retired_count)
      : null,
  };
}

/* ---------- DOM & SVG helpers ---------- */

function el(tag, cls = '', text = null) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== null && text !== undefined) n.textContent = String(text);
  return n;
}

function svgEl(tag, attrs = {}) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) n.setAttribute(k, String(v));
  }
  return n;
}

function ensureYmCss() {
  if (typeof document === 'undefined' || document.getElementById('lab-ym-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lab-ym-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_ym.css');
  document.head.appendChild(link);
}

function bytesToHex(u8) {
  return Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');
}

let noetheronInstancePromise = null;
async function loadNoetheronWasm() {
  if (!noetheronInstancePromise) {
    noetheronInstancePromise = (async () => {
      const resp = await fetch(assetUrl('/noetheron.wasm'), { credentials: 'same-origin' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status} loading /noetheron.wasm`);
      const bytes = await resp.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      return instance;
    })().catch((err) => {
      noetheronInstancePromise = null;
      throw err;
    });
  }
  return noetheronInstancePromise;
}

async function fetchYmManifest() {
  for (const url of [assetUrl('/lab-ym.json'), assetUrl('/data/lab-ym.json')]) {
    try {
      const resp = await fetch(url, { credentials: 'same-origin' });
      if (!resp.ok) continue;
      const data = await resp.json();
      if (data && typeof data === 'object' && data.schema) {
        return { ok: true, url, data };
      }
    } catch {
      // try fallback
    }
  }
  return { ok: false, url: null, data: null };
}

/* ---------- SVG Plot Builders (strict CSP, zero inline style attr) ---------- */

function buildCreutzSvg(rows, group, pair, mutantMode, empiricalMutants) {
  const W = 580;
  const H = 250;
  const padL = 50;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const svg = svgEl('svg', {
    class: 'ym-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': `Lattice ${group.toUpperCase()} Creutz ratio chi(${pair}) vs coupling beta`,
  });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: '#000000' }));

  const validMc = rows.filter((r) => has(r.chi));
  if (rows.length === 0) {
    const txt = svgEl('text', {
      x: W / 2,
      y: H / 2,
      fill: '#8fa0b5',
      'font-size': 12,
      'text-anchor': 'middle',
    });
    txt.textContent = 'No coupling rows loaded from /lab-ym.json.';
    svg.appendChild(txt);
    return svg;
  }

  const betas = rows.map((r) => r.beta);
  const bMin = 0;
  const bMax = Math.max(...betas, group === 'su3' ? 6.2 : 2.6);
  const yCandidates = [0.5];
  for (const r of rows) {
    if (has(r.chi)) yCandidates.push(r.chi + (r.err || 0));
    if (has(r.sigmaSc) && r.sigmaSc < 8.0) yCandidates.push(r.sigmaSc);
    if (has(r.sigmaDf) && r.sigmaDf < 8.0) yCandidates.push(r.sigmaDf);
  }
  const yMin = mutantMode === 'rp' ? -0.8 : 0.0;
  const yMax = Math.min(8.0, Math.max(2.5, ...yCandidates) * 1.08);
  const xOf = (b) => padL + ((b - bMin) / Math.max(1e-9, bMax - bMin)) * plotW;
  const yOf = (y) => padT + (1 - (Math.max(yMin, Math.min(yMax, y)) - yMin) / Math.max(1e-9, yMax - yMin)) * plotH;

  for (let i = 0; i <= 4; i++) {
    const yv = yMin + ((yMax - yMin) * i) / 4;
    const py = yOf(yv);
    svg.appendChild(svgEl('line', { x1: padL, y1: py, x2: W - padR, y2: py, stroke: '#182230', 'stroke-width': 1 }));
    const lbl = svgEl('text', { x: padL - 6, y: py + 3.5, fill: '#7f91a8', 'font-size': 9.5, 'text-anchor': 'end' });
    lbl.textContent = yv.toFixed(1);
    svg.appendChild(lbl);
  }
  if (yMin < 0) {
    svg.appendChild(
      svgEl('line', { x1: padL, y1: yOf(0), x2: W - padR, y2: yOf(0), stroke: '#4c5f78', 'stroke-width': 1, 'stroke-dasharray': '3,3' })
    );
  }
  const xTicks = group === 'su3' ? [0, 1, 2, 3, 4, 5, 6] : [0, 0.5, 1.0, 1.5, 2.0, 2.5];
  for (const bx of xTicks) {
    if (bx > bMax + 0.05) continue;
    const px = xOf(bx);
    svg.appendChild(svgEl('line', { x1: px, y1: padT, x2: px, y2: H - padB, stroke: '#111824', 'stroke-width': 1 }));
    const lbl = svgEl('text', { x: px, y: H - padB + 13, fill: '#7f91a8', 'font-size': 9.5, 'text-anchor': 'middle' });
    lbl.textContent = bx.toFixed(1);
    svg.appendChild(lbl);
  }
  const xAxisTitle = svgEl('text', { x: padL + plotW / 2, y: H - 5, fill: '#9db0c7', 'font-size': 10, 'text-anchor': 'middle' });
  xAxisTitle.textContent = `Wilson Coupling beta (${group.toUpperCase()})`;
  svg.appendChild(xAxisTitle);

  const yAxisTitle = svgEl('text', {
    x: 13,
    y: padT + plotH / 2,
    fill: '#9db0c7',
    'font-size': 10,
    'text-anchor': 'middle',
    transform: `rotate(-90 13 ${padT + plotH / 2})`,
  });
  yAxisTitle.textContent = `chi(${pair}) / sigma(beta)`;
  svg.appendChild(yAxisTitle);

  // Strong-coupling analytic curve -log(beta/4) (SU2) or -log(beta/18) (SU3) when provided in manifest
  const scPts = rows.filter((r) => has(r.sigmaSc) && r.sigmaSc <= yMax && r.sigmaSc >= yMin);
  if (scPts.length >= 2) {
    const d = scPts.map((r, i) => `${i === 0 ? 'M' : 'L'}${xOf(r.beta).toFixed(1)},${yOf(r.sigmaSc).toFixed(1)}`).join(' ');
    svg.appendChild(svgEl('path', { d, fill: 'none', stroke: '#f0b429', 'stroke-width': 1.5, 'stroke-dasharray': '5,3' }));
  }

  // Durhuus-Frohlich kernel-proved lower-bound points (beta <= 1/160)
  const dfPts = rows.filter((r) => has(r.sigmaDf) && r.sigmaDf <= yMax);
  for (const r of dfPts) {
    svg.appendChild(svgEl('circle', { cx: xOf(r.beta), cy: yOf(r.sigmaDf), r: 4, fill: '#3dd68c', stroke: '#000000', 'stroke-width': 1 }));
  }

  // Empirical FP64 Creutz ratio points + error bars
  if (validMc.length >= 2) {
    const d = validMc.map((r, i) => `${i === 0 ? 'M' : 'L'}${xOf(r.beta).toFixed(1)},${yOf(r.chi).toFixed(1)}`).join(' ');
    svg.appendChild(svgEl('path', { d, fill: 'none', stroke: '#53c3ff', 'stroke-width': 2 }));
  }
  for (const r of validMc) {
    const cx = xOf(r.beta);
    const cy = yOf(r.chi);
    if (has(r.err) && r.err > 0) {
      svg.appendChild(
        svgEl('line', {
          x1: cx,
          y1: yOf(r.chi - r.err),
          x2: cx,
          y2: yOf(r.chi + r.err),
          stroke: '#53c3ff',
          'stroke-width': 1.4,
        })
      );
    }
    svg.appendChild(svgEl('circle', { cx, cy, r: 3.6, fill: '#53c3ff', stroke: '#000000', 'stroke-width': 1 }));
  }

  // Mutant overlay
  if (mutantMode === 'gi' && has(empiricalMutants?.broken_gauge_invariance_mutant?.abs_delta)) {
    const delta = Number(empiricalMutants.broken_gauge_invariance_mutant.abs_delta);
    const px = xOf(Math.min(bMax, 2.2));
    svg.appendChild(svgEl('line', { x1: px, y1: padT, x2: px, y2: H - padB, stroke: '#ff5c77', 'stroke-width': 1.6, 'stroke-dasharray': '4,2' }));
    const lbl = svgEl('text', { x: Math.max(padL + 6, px - 6), y: padT + 14, fill: '#ff5c77', 'font-size': 10, 'text-anchor': 'end' });
    lbl.textContent = `BROKEN-GI MUTANT: |dW(1,1)| = ${delta.toFixed(4)} (REJECTED)`;
    svg.appendChild(lbl);
  } else if (mutantMode === 'rp' && has(empiricalMutants?.broken_reflection_positivity_antiferro_mutant?.W_1x1?.mean)) {
    const w11Neg = Number(empiricalMutants.broken_reflection_positivity_antiferro_mutant.W_1x1.mean);
    const py = yOf(w11Neg);
    svg.appendChild(svgEl('line', { x1: padL, y1: py, x2: W - padR, y2: py, stroke: '#ff5c77', 'stroke-width': 1.8, 'stroke-dasharray': '4,2' }));
    const lbl = svgEl('text', { x: padL + 8, y: py - 5, fill: '#ff5c77', 'font-size': 10 });
    lbl.textContent = `ANTIFERRO beta=-2.0 MUTANT: W(1,1) = ${w11Neg.toFixed(4)} < 0 (VIOLATES T >= 0)`;
    svg.appendChild(lbl);
  }

  return svg;
}

function buildHorizonSvg(slice, currentT) {
  const W = 580;
  const H = 240;
  const padL = 50;
  const padR = 18;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const svg = svgEl('svg', {
    class: 'ym-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': '3D Faddeev-Popov lowest eigenvalues across the Gribov horizon',
  });
  svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: H, fill: '#000000' }));

  const pts = Array.isArray(slice?.horizon_crossing_path) ? slice.horizon_crossing_path.filter((p) => has(p?.t) && has(p?.lambda1)) : [];
  if (pts.length < 2) {
    const txt = svgEl('text', { x: W / 2, y: H / 2, fill: '#8fa0b5', 'font-size': 12, 'text-anchor': 'middle' });
    txt.textContent = 'No Gribov horizon path loaded from /lab-ym.json.';
    svg.appendChild(txt);
    return svg;
  }

  const allY = pts.flatMap((p) => (has(p.lambda2) ? [p.lambda1, p.lambda2] : [p.lambda1]));
  const yAbs = Math.max(0.5, ...allY.map((v) => Math.abs(v))) * 1.12;
  const yMin = -yAbs;
  const yMax = yAbs;
  const xOf = (t) => padL + Math.max(0, Math.min(1, t)) * plotW;
  const yOf = (y) => padT + (1 - (y - yMin) / (yMax - yMin)) * plotH;
  const yZero = yOf(0);

  // Shaded regions: Omega (lambda1 > 0) vs outside dOmega (lambda1 < 0)
  svg.appendChild(svgEl('rect', { x: padL, y: padT, width: plotW, height: yZero - padT, fill: '#04140d' }));
  svg.appendChild(svgEl('rect', { x: padL, y: yZero, width: plotW, height: H - padB - yZero, fill: '#17050a' }));

  // Zero line (Gribov Horizon dOmega)
  svg.appendChild(svgEl('line', { x1: padL, y1: yZero, x2: W - padR, y2: yZero, stroke: '#ff5c77', 'stroke-width': 1.2, 'stroke-dasharray': '5,3' }));
  const hLbl = svgEl('text', { x: W - padR - 4, y: yZero - 4, fill: '#3dd68c', 'font-size': 9.5, 'text-anchor': 'end' });
  hLbl.textContent = 'INSIDE OMEGA (lambda_1 > 0)';
  svg.appendChild(hLbl);
  const oLbl = svgEl('text', { x: W - padR - 4, y: yZero + 11, fill: '#ff7b93', 'font-size': 9.5, 'text-anchor': 'end' });
  oLbl.textContent = 'OUTSIDE dOMEGA (lambda_1 < 0)';
  svg.appendChild(oLbl);

  for (const frac of [-1, -0.5, 0, 0.5, 1]) {
    const yv = frac * yAbs;
    const py = yOf(yv);
    svg.appendChild(svgEl('line', { x1: padL, y1: py, x2: W - padR, y2: py, stroke: '#1a2433', 'stroke-width': 0.8 }));
    const lbl = svgEl('text', { x: padL - 6, y: py + 3.5, fill: '#7f91a8', 'font-size': 9.5, 'text-anchor': 'end' });
    lbl.textContent = yv.toFixed(1);
    svg.appendChild(lbl);
  }
  for (const tv of [0, 0.25, 0.5, 0.75, 1.0]) {
    const px = xOf(tv);
    const lbl = svgEl('text', { x: px, y: H - padB + 13, fill: '#7f91a8', 'font-size': 9.5, 'text-anchor': 'middle' });
    lbl.textContent = tv.toFixed(2);
    svg.appendChild(lbl);
  }
  const xAxisTitle = svgEl('text', { x: padL + plotW / 2, y: H - 5, fill: '#9db0c7', 'font-size': 10, 'text-anchor': 'middle' });
  xAxisTitle.textContent = 'Geodesic Parameter t along Gauge Orbit g(t)';
  svg.appendChild(xAxisTitle);

  const pts2 = pts.filter((p) => has(p.lambda2));
  if (pts2.length >= 2) {
    const d2 = pts2.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.t).toFixed(1)},${yOf(p.lambda2).toFixed(1)}`).join(' ');
    svg.appendChild(svgEl('path', { d: d2, fill: 'none', stroke: '#a78bfa', 'stroke-width': 1.5, 'stroke-dasharray': '4,3' }));
  }

  const d1 = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.t).toFixed(1)},${yOf(p.lambda1).toFixed(1)}`).join(' ');
  svg.appendChild(svgEl('path', { d: d1, fill: 'none', stroke: '#53c3ff', 'stroke-width': 2.2 }));

  // Horizon crossing marker t*
  if (has(slice.horizon_crossing_t_star)) {
    const tx = xOf(Number(slice.horizon_crossing_t_star));
    svg.appendChild(svgEl('line', { x1: tx, y1: padT, x2: tx, y2: H - padB, stroke: '#f0b429', 'stroke-width': 1.2, 'stroke-dasharray': '3,3' }));
    svg.appendChild(svgEl('circle', { cx: tx, cy: yZero, r: 4.2, fill: '#f0b429', stroke: '#000000', 'stroke-width': 1 }));
    const tLbl = svgEl('text', { x: tx + 5, y: padT + 12, fill: '#f0b429', 'font-size': 9.5 });
    tLbl.textContent = `t* = ${Number(slice.horizon_crossing_t_star).toFixed(4)}`;
    svg.appendChild(tLbl);
  }

  // Interactive cursor at currentT
  const cur = interpolateHorizonSample(pts, currentT);
  if (cur && has(cur.lambda1)) {
    const cx = xOf(cur.t);
    const cy = yOf(cur.lambda1);
    svg.appendChild(svgEl('line', { x1: cx, y1: padT, x2: cx, y2: H - padB, stroke: '#ffffff', 'stroke-width': 1, opacity: '0.45' }));
    svg.appendChild(
      svgEl('circle', {
        cx,
        cy,
        r: 4.8,
        fill: cur.lambda1 >= 0 ? '#3dd68c' : '#ff5c77',
        stroke: '#ffffff',
        'stroke-width': 1.2,
      })
    );
  }

  return svg;
}

/* ---------- Panel Mount ---------- */

export async function mountYmLabPanel(container, { onOpenSource, onVerifyProof } = {}) {
  ensureYmCss();
  container.replaceChildren();

  const root = el('div', 'ym-root');
  container.appendChild(root);

  let manifestState = { ok: false, url: null, data: null };
  let manifestLoading = false;
  let paused = false;

  let activeGroup = 'su2';
  let activePair = '2x2';
  let mutantMode = 'none'; // 'none' | 'gi' | 'rp'
  let activeSliceIdx = 0;
  let horizonT = 0.0;
  let selectedClosureKey = 'ym_area_law_cic0';
  let tamperBdagMode = false;

  /* ===== SECTION 1: CREUTZ RATIO & DURHUUS-FROHLICH AREA LAW ===== */
  const cArea = el('section', 'card ym-card');
  const hArea = el('div', 'ym-head');
  const hwBadge = el('span', 'ym-badge is-info', 'LOADING /lab-ym.json...');
  hArea.append(
    el('div', 'ym-title', '1. 4D LATTICE YANG-MILLS CREUTZ RATIOS & DURHUUS-FROHLICH AREA LAW (PP-0254 · PP-0007)'),
    hwBadge
  );
  const areaControls = el('div', 'ym-row');
  const btnSu2 = el('button', 'btn btn-xs ym-chip active', 'SU(2) 8^4');
  const btnSu3 = el('button', 'btn btn-xs ym-chip', 'SU(3) 6^4');
  const btnPair22 = el('button', 'btn btn-xs ym-chip active', 'chi(2,2)');
  const btnPair33 = el('button', 'btn btn-xs ym-chip', 'chi(3,3)');
  const btnMutGi = el('button', 'btn btn-xs ym-chip is-tamper', 'BREAK GAUGE INVARIANCE: OFF');
  const btnMutRp = el('button', 'btn btn-xs ym-chip is-tamper', 'BREAK REFLECTION POSITIVITY: OFF');
  for (const b of [btnSu2, btnSu3, btnPair22, btnPair33, btnMutGi, btnMutRp]) b.type = 'button';
  areaControls.append(btnSu2, btnSu3, btnPair22, btnPair33, btnMutGi, btnMutRp);

  const areaStage = el('div', 'ym-stage');
  const areaSvgWrap = el('div', 'ym-svg-wrap');
  const areaSvgHost = el('div', '');
  const areaLegend = el('div', 'ym-legend');
  for (const [cls, txt] of [
    ['ym-swatch-mc', 'FP64 Monte Carlo chi(R,T)'],
    ['ym-swatch-sc', ''],
    ['ym-swatch-df', 'Durhuus-Frohlich kernel bound (PP-0254)'],
    ['ym-swatch-mut', 'Mutant falsification control'],
  ]) {
    const it = el('span', 'ym-leg-item');
    it.append(el('span', `ym-swatch ${cls}`), document.createTextNode(txt));
    areaLegend.appendChild(it);
  }
  const scLegend = areaLegend.children[1].lastChild;
  areaSvgWrap.append(areaSvgHost, areaLegend);

  const areaSide = el('div', 'ym-side');
  const areaStatus = el('div', 'ym-status');
  const areaStatusH = el('div', 'ym-status-h', 'LOADING EMPIRICAL SWEEP...');
  const areaStatusP = el('div', 'ym-note', '');
  areaStatus.append(areaStatusH, areaStatusP);

  const areaMutantBanner = el('div', 'ym-mutant-banner');
  areaMutantBanner.hidden = true;

  const areaMetrics = el('div', 'ym-metrics');
  const mkMetric = (parent, k) => {
    const box = el('div', 'ym-metric');
    const vk = el('div', 'ym-metric-k', k);
    const vv = el('div', 'ym-metric-v', MISSING);
    box.append(vk, vv);
    parent.appendChild(box);
    return vv;
  };
  const mAreaLattice = mkMetric(areaMetrics, 'LATTICE / PRECISION');
  const mAreaCu = mkMetric(areaMetrics, 'EXPEDITION COMPUTE');
  const mAreaGiCtrl = mkMetric(areaMetrics, 'EXACT GAUGE-INV DELTA');
  const mAreaDfMargin = mkMetric(areaMetrics, 'STRONG-COUPLING DF BOUND');

  areaSide.append(areaStatus, areaMutantBanner, areaMetrics);
  areaStage.append(areaSvgWrap, areaSide);

  const areaTblWrap = el('div', 'ym-tbl-wrap');
  cArea.append(hArea, areaControls, areaStage, areaTblWrap);

  function renderAreaSection() {
    const scDivisor = activeGroup === 'su3' ? 18 : 4;
    scLegend.data = `Strong-coupling -log(beta/${scDivisor})`;
    btnSu2.classList.toggle('active', activeGroup === 'su2');
    btnSu3.classList.toggle('active', activeGroup === 'su3');
    btnPair22.classList.toggle('active', activePair === '2x2');
    btnPair33.classList.toggle('active', activePair === '3x3');
    btnMutGi.classList.toggle('active', mutantMode === 'gi');
    btnMutRp.classList.toggle('active', mutantMode === 'rp');
    btnMutGi.textContent = mutantMode === 'gi' ? 'BREAK GAUGE INVARIANCE: ON' : 'BREAK GAUGE INVARIANCE: OFF';
    btnMutRp.textContent = mutantMode === 'rp' ? 'BREAK REFLECTION POSITIVITY: ON' : 'BREAK REFLECTION POSITIVITY: OFF';

    if (!manifestState.ok) {
      hwBadge.className = 'ym-badge is-fail';
      hwBadge.textContent = 'MANIFEST UNAVAILABLE';
      areaStatus.className = 'ym-status is-fail';
      areaStatusH.textContent = 'COULD NOT LOAD /lab-ym.json';
      areaStatusP.textContent = 'Empirical Creutz-ratio telemetry is withheld fail-closed until /lab-ym.json loads.';
      areaSvgHost.replaceChildren(buildCreutzSvg([], activeGroup, activePair, 'none', {}));
      areaTblWrap.replaceChildren();
      return;
    }

    const d = manifestState.data;
    const comp = d.compute || {};
    hwBadge.className = 'ym-badge is-pass';
    hwBadge.textContent = `POOL ${comp.compute_pool || MISSING} · ${String(comp.accelerator || MISSING).toUpperCase()} · ${comp.precision || MISSING}`;

    const rows = creutzRowsFromManifest(d, activeGroup, activePair);
    const empMut = d.su2_4d?.empirical_mutants || {};
    areaSvgHost.replaceChildren(buildCreutzSvg(rows, activeGroup, activePair, mutantMode, empMut));

    const lat = (activeGroup === 'su3' ? d.su3_4d?.lattice : d.su2_4d?.lattice) || [];
    mAreaLattice.textContent = lat.length ? `${lat.join('x')} · FP64` : MISSING;
    mAreaCu.textContent = has(comp.estimated_cu) ? `${fig(comp.estimated_cu, fixed(3))} / ${fig(comp.budget_cap_cu, fixed(1))} CU` : MISSING;
    const giCtrl = empMut.exact_gauge_invariance_control;
    mAreaGiCtrl.textContent = has(giCtrl?.abs_delta) ? Number(giCtrl.abs_delta).toExponential(2) : MISSING;
    mAreaGiCtrl.className = `ym-metric-v${giCtrl?.passed ? ' is-ok' : ''}`;
    const dfRow = creutzRowsFromManifest(d, 'su2', '2x2').find((r) => has(r.sigmaDf));
    mAreaDfMargin.textContent = dfRow ? `sigma_DF(${dfRow.beta}) = ${dfRow.sigmaDf.toFixed(3)}` : MISSING;
    mAreaDfMargin.className = 'ym-metric-v is-ok';

    if (mutantMode === 'gi') {
      const m = empMut.broken_gauge_invariance_mutant || {};
      areaStatus.className = 'ym-status is-fail';
      areaStatusH.textContent = 'MUTANT ACTIVE: GAUGE INVARIANCE BROKEN';
      areaStatusP.textContent = d.mutants?.break_gauge_invariance?.effect || MISSING;
      areaMutantBanner.hidden = false;
      areaMutantBanner.replaceChildren(
        el('strong', '', 'NEGATIVE CONTROL · UNCOMPENSATED LINK PERTURBATION'),
        el(
          'span',
          '',
          `Plaquette before = ${fig(m.plaquette_before, fixed(5))}, after uncompensated link kick = ${fig(m.plaquette_after_uncompensated_link_perturbation, fixed(5))} (|delta| = ${fig(m.abs_delta, fixed(5))}, detected = ${String(Boolean(m.mutant_detected))}). Pure-CIC_0 kernel rejects perturbed link norms ||q||^2 != D^2.`
        )
      );
    } else if (mutantMode === 'rp') {
      const m = empMut.broken_reflection_positivity_antiferro_mutant || {};
      areaStatus.className = 'ym-status is-fail';
      areaStatusH.textContent = 'MUTANT ACTIVE: REFLECTION POSITIVITY BROKEN (beta = -2.0)';
      areaStatusP.textContent = d.mutants?.break_reflection_positivity?.effect || MISSING;
      areaMutantBanner.hidden = false;
      areaMutantBanner.replaceChildren(
        el('strong', '', 'NEGATIVE CONTROL · ANTI-FERROMAGNETIC WILSON ACTION'),
        el(
          'span',
          '',
          `W(1,1) = ${fig(m.W_1x1?.mean, fixed(5))}, W(1,2) = ${fig(m.W_1x2?.mean, fixed(5))}, W(2,2) = ${fig(m.W_2x2?.mean, fixed(5))} (OS violated = ${String(Boolean(m.os_reflection_positivity_violated))}). Negative odd-area loops falsify positive transfer matrix T = A* A >= 0.`
        )
      );
    } else {
      areaMutantBanner.hidden = true;
      areaStatus.className = 'ym-status';
      areaStatusH.textContent = `${activeGroup.toUpperCase()} CONFINING AREA-LAW ENVELOPE (CLASS C DIAGNOSTIC + CLASS A BOUND)`;
      areaStatusP.textContent =
        'Strong-coupling Durhuus-Frohlich lower bound sigma(beta) = -log(12(1 - exp(-2 beta))) > log 2 is kernel-proved uniformly in box size L (PP-0254). Monte Carlo Creutz ratios track the finite-lattice crossover strictly as Class-C diagnostics.';
    }

    const tbl = el('table', 'ym-tbl');
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    for (const h of ['beta', 'W(1,1)', 'W(2,2)', `chi(${activePair})`, `SC -log(b/${scDivisor})`, 'DF sigma(b)', 'max |1-|U||']) {
      htr.appendChild(el('th', '', h));
    }
    thead.appendChild(htr);
    const tbody = document.createElement('tbody');
    for (const r of rows) {
      const tr = document.createElement('tr');
      tr.append(
        el('td', '', String(r.beta)),
        el('td', '', fig(r.w11, fixed(5))),
        el('td', '', fig(r.w22, fixed(5))),
        el('td', '', has(r.chi) ? `${r.chi.toFixed(4)} +- ${fig(r.err, fixed(4))}` : MISSING),
        el('td', '', fig(r.sigmaSc, fixed(4))),
        el('td', '', fig(r.sigmaDf, fixed(4))),
        el('td', '', has(r.unitarityErr) ? r.unitarityErr.toExponential(1) : MISSING)
      );
      tbody.appendChild(tr);
    }
    tbl.append(thead, tbody);
    areaTblWrap.replaceChildren(tbl);
  }

  btnSu2.addEventListener('click', () => {
    activeGroup = 'su2';
    renderAreaSection();
  });
  btnSu3.addEventListener('click', () => {
    activeGroup = 'su3';
    renderAreaSection();
  });
  btnPair22.addEventListener('click', () => {
    activePair = '2x2';
    renderAreaSection();
  });
  btnPair33.addEventListener('click', () => {
    activePair = '3x3';
    renderAreaSection();
  });
  btnMutGi.addEventListener('click', () => {
    mutantMode = mutantMode === 'gi' ? 'none' : 'gi';
    renderAreaSection();
  });
  btnMutRp.addEventListener('click', () => {
    mutantMode = mutantMode === 'rp' ? 'none' : 'rp';
    renderAreaSection();
  });

  /* ===== SECTION 2: 3D COULOMB GRIBOV COPIES & FADDEEV-POPOV HORIZON ===== */
  const cGribov = el('section', 'card ym-card');
  const hGribov = el('div', 'ym-head');
  const gribBadge = el('span', 'ym-badge is-info', 'LOADING...');
  hGribov.append(
    el('div', 'ym-title', '2. 3D COULOMB GRIBOV COPIES & FADDEEV-POPOV HORIZON CROSSING (PP-0256)'),
    gribBadge
  );
  const sliceBtnsRow = el('div', 'ym-row');

  const gribStage = el('div', 'ym-stage');
  const gribSvgWrap = el('div', 'ym-svg-wrap');
  const gribSvgHost = el('div', '');
  const gribLegend = el('div', 'ym-legend');
  for (const [cls, txt] of [
    ['ym-swatch-mc', 'Lowest nontrivial eigenvalue lambda_1(t)'],
    ['ym-swatch-lam2', 'Second eigenvalue lambda_2(t)'],
    ['ym-swatch-sc', 'Exact horizon crossing t* (lambda_1 = 0)'],
  ]) {
    const it = el('span', 'ym-leg-item');
    it.append(el('span', `ym-swatch ${cls}`), document.createTextNode(txt));
    gribLegend.appendChild(it);
  }
  gribSvgWrap.append(gribSvgHost, gribLegend);

  const gribSide = el('div', 'ym-side');
  const gribStatus = el('div', 'ym-status');
  const gribStatusH = el('div', 'ym-status-h', 'LOADING GRIBOV SLICES...');
  const gribStatusP = el('div', 'ym-note', '');
  gribStatus.append(gribStatusH, gribStatusP);

  const slWrap = el('label', 'ym-range');
  const slTop = el('div', 'ym-range-top');
  const slLbl = el('span', '', 'Geodesic parameter t along gauge orbit g(t)');
  const slOut = el('span', '', 't = 0.00');
  slTop.append(slLbl, slOut);
  const slInp = document.createElement('input');
  slInp.type = 'range';
  slInp.id = 'lab-ym-horizon-slider';
  slInp.min = '0';
  slInp.max = '1';
  slInp.step = '0.01';
  slInp.value = '0';
  slWrap.append(slTop, slInp);

  const gribMetrics = el('div', 'ym-metrics');
  const mGribF1 = mkMetric(gribMetrics, 'COPY 1 F[U^(1)] / max |div A|');
  const mGribF2 = mkMetric(gribMetrics, 'SECOND START F[U^(2)] / |dF|');
  const mGribLam = mkMetric(gribMetrics, 'lambda_1(t) AT CURSOR');
  const mGribTstar = mkMetric(gribMetrics, 'HORIZON CROSSING t*');
  const mGribOrbit = mkMetric(gribMetrics, 'GAUGE ORBIT / HESSIAN FD ERR');
  const mGribCompact = mkMetric(gribMetrics, '2^3 CIC_0 WITNESS RAYLEIGH (ITS OWN LINKS)');

  gribSide.append(gribStatus, slWrap, gribMetrics);
  gribStage.append(gribSvgWrap, gribSide);
  cGribov.append(hGribov, sliceBtnsRow, gribStage);

  function renderGribovSection() {
    sliceBtnsRow.replaceChildren();
    if (!manifestState.ok) {
      gribBadge.className = 'ym-badge is-fail';
      gribBadge.textContent = 'MANIFEST UNAVAILABLE';
      gribStatus.className = 'ym-status is-fail';
      gribStatusH.textContent = 'COULD NOT LOAD 3D GRIBOV DATA';
      gribStatusP.textContent = 'Waiting for /lab-ym.json.';
      gribSvgHost.replaceChildren(buildHorizonSvg(null, 0));
      return;
    }

    const slices = Array.isArray(manifestState.data.gribov_3d?.slices) ? manifestState.data.gribov_3d.slices : [];
    const w2 = manifestState.data.gribov_3d?.compact_2x2x2_witness || {};
    if (activeSliceIdx >= slices.length) activeSliceIdx = 0;
    const slice = slices[activeSliceIdx] || null;

    slices.forEach((s, idx) => {
      const lat = Array.isArray(s.lattice_3d) && has(s.lattice_3d[0]) ? `${s.lattice_3d[0]}^3` : MISSING;
      const b = el('button', `btn btn-xs ym-chip${idx === activeSliceIdx ? ' active' : ''}`, `${lat} · beta=${plain(s.beta)}`);
      b.type = 'button';
      b.addEventListener('click', () => {
        activeSliceIdx = idx;
        renderGribovSection();
      });
      sliceBtnsRow.appendChild(b);
    });

    gribSvgHost.replaceChildren(buildHorizonSvg(slice, horizonT));
    slOut.textContent = `t = ${horizonT.toFixed(2)}`;

    if (!slice) {
      gribBadge.className = 'ym-badge is-warn';
      gribBadge.textContent = '0 SLICES';
      gribStatusH.textContent = 'NO 3D GRIBOV SLICES IN MANIFEST';
      return;
    }

    gribBadge.className = `ym-badge${slice.genuine_distinct_gribov_copies ? ' is-pass' : ' is-warn'}`;
    gribBadge.textContent = `${plain(slice.n_distinct_copies)} DISTINCT COPIES · ${plain(slice.n_converged_1e12)}/${plain(slice.n_starts)} CONVERGED <1e-12`;

    const cur = interpolateHorizonSample(slice.horizon_crossing_path, horizonT);
    const inside = cur && has(cur.lambda1) ? cur.lambda1 > 0 : null;
    gribStatus.className = `ym-status${inside === false ? ' is-fail' : ''}`;
    gribStatusH.textContent =
      inside === null
        ? 'GRIBOV HORIZON PROFILE'
        : inside
          ? 'INSIDE FIRST GRIBOV REGION OMEGA (M_FP > 0)'
          : 'OUTSIDE GRIBOV HORIZON dOMEGA (NEGATIVE MODE lambda_1 < 0)';
    const found = slice.genuine_distinct_gribov_copies
      ? 'finds distinct gauge-equivalent copies, all with'
      : 'reached the same gauge copy from every start here, so this slice shows no second copy. That copy has';
    gribStatusP.textContent =
      `Multi-start overrelaxed 3D Coulomb gauge fixing ${found} max ||div A|| < 1e-12 inside Omega. Geodesic continuation crosses the Faddeev-Popov horizon dOmega at t* where lambda_1(t*) = 0. The browser proof of two copies uses its own built-in 2^3 links, not these simulated ones.`;

    const c1 = slice.copy1 || {};
    const c2 = slice.copy2 || {};
    mGribF1.textContent = has(c1.F) ? `${c1.F.toFixed(5)} · ${has(c1.max_div_A) ? Number(c1.max_div_A).toExponential(1) : MISSING}` : MISSING;
    mGribF2.textContent = has(c2.F) ? `${c2.F.toFixed(5)} · dF=${fig(slice.delta_F_copy1_copy2, fixed(5))}` : MISSING;
    mGribLam.textContent = cur && has(cur.lambda1) ? cur.lambda1.toFixed(5) : MISSING;
    mGribLam.className = `ym-metric-v${inside === true ? ' is-ok' : inside === false ? ' is-err' : ''}`;
    mGribTstar.textContent = has(slice.horizon_crossing_t_star)
      ? `${Number(slice.horizon_crossing_t_star).toFixed(5)} (|lam1|=${has(slice.horizon_crossing_lambda1_at_t_star) ? Math.abs(Number(slice.horizon_crossing_lambda1_at_t_star)).toExponential(1) : MISSING})`
      : MISSING;
    mGribOrbit.textContent = `${has(slice.gauge_orbit_residual) ? Number(slice.gauge_orbit_residual).toExponential(1) : MISSING} / ${has(slice.fp_hessian_fd_rel_err) ? Number(slice.fp_hessian_fd_rel_err).toExponential(1) : MISSING}`;

    const meta = manifestState.data.closures?.ym_gribov_copy_cic0?.witness_meta || {};
    if (has(meta.exact_rayleigh_copy1_scaled) && has(meta.exact_rayleigh_copy2_scaled)) {
      mGribCompact.textContent = `+${plain(meta.exact_rayleigh_copy1_scaled)} vs ${plain(meta.exact_rayleigh_copy2_scaled)}`;
      mGribCompact.className = 'ym-metric-v is-ok';
    } else if (has(w2.rayleigh_vT_MFP_v_copy2_outside_Omega)) {
      mGribCompact.textContent = `${fig(w2.rayleigh_vT_MFP_v_copy1_inside_Omega, fixed(2))} vs ${fig(w2.rayleigh_vT_MFP_v_copy2_outside_Omega, fixed(2))}`;
      mGribCompact.className = 'ym-metric-v is-ok';
    } else {
      mGribCompact.textContent = MISSING;
    }
  }

  slInp.addEventListener('input', () => {
    horizonT = Number(slInp.value);
    renderGribovSection();
  });

  /* ===== SECTION 3: LIVE DUAL-KERNEL PURE-CIC_0 WASM VERIFIER ===== */
  const cVerify = el('section', 'card ym-card');
  const hVerify = el('div', 'ym-head');
  const authorityBadge = el('span', 'ym-badge', 'LOADING...');
  hVerify.append(
    el('div', 'ym-title', '3. LIVE PURE-CIC_0 DUAL-WASM KERNEL VERIFIER (nanoda_lib kernel.wasm + noetheron.wasm)'),
    authorityBadge
  );
  const verifyIntro = el(
    'p',
    'ym-p',
    'Select either zero-axiom pure-CIC_0 certificate compiled from the FP64 campaign (stereographic Pythagorean rational SU(2) links, full 4-link plaquette gauge invariance, Creutz positivity, and 2^3 Coulomb 21x21 LDL^T + negative Rayleigh mode) and click VERIFY KERNEL to independently typecheck it inside your browser.'
  );

  const certGrid = el('div', 'ym-cert-grid');
  const certActions = el('div', 'ym-row');
  const btnVerifyKernel = el('button', 'btn btn-verify', 'VERIFY KERNEL (DUAL WASM)');
  btnVerifyKernel.type = 'button';
  btnVerifyKernel.id = 'lab-ym-verify-btn';
  const btnDrawer = el('button', 'btn btn-xs', 'OPEN IN VERIFY DRAWER');
  btnDrawer.type = 'button';
  const btnTamper = el('button', 'btn btn-xs ym-chip is-tamper', 'TAMPER MUTANT (2x2 ARENA): OFF');
  btnTamper.type = 'button';
  btnTamper.id = 'lab-ym-tamper-btn';
  const verifyStatusBadge = el('span', 'ym-badge', 'IDLE');
  certActions.append(btnVerifyKernel, btnDrawer, btnTamper, verifyStatusBadge);

  const verifyConsole = el('pre', 'ym-console', 'Loading /lab-ym.json closure metadata...');
  cVerify.append(hVerify, verifyIntro, certGrid, certActions, verifyConsole);

  function getClosureList() {
    const c = manifestState.data?.closures || {};
    return ['ym_area_law_cic0', 'ym_gribov_copy_cic0'].map((k) => c[k]).filter(Boolean);
  }

  function getSelectedClosure() {
    const list = getClosureList();
    return list.find((c) => c.key === selectedClosureKey) || list[0] || null;
  }

  const axiomsOf = (c) => (c.zero_axioms === true ? '0 axioms' : c.zero_axioms === false ? 'uses axioms' : `${MISSING} axioms`);

  function renderCertCards() {
    certGrid.replaceChildren();
    if (!manifestState.ok) {
      authorityBadge.className = 'ym-badge is-fail';
      authorityBadge.textContent = 'MANIFEST MISSING';
      certGrid.appendChild(el('div', 'ym-note is-err', 'Could not load /lab-ym.json; closure cards unavailable.'));
      return;
    }
    const list = getClosureList();
    const allZero = list.length > 0 && list.every((c) => c.zero_axioms === true);
    authorityBadge.className = `ym-badge${allZero ? ' is-pass' : ''}`;
    authorityBadge.textContent = `AXIOMS = ${allZero ? 'EMPTY (CIC_0)' : MISSING} · KERNEL AUTHORITY = 0 OFF-KERNEL`;

    for (const c of list) {
      const btn = el('button', `ym-cert-card${c.key === selectedClosureKey ? ' active' : ''}`);
      btn.type = 'button';
      btn.dataset.closureKey = c.key;
      const kbRaw = has(c.raw_bytes) ? `${(c.raw_bytes / 1024).toFixed(1)} KiB raw` : MISSING;
      const kbGz = has(c.gz_bytes) ? `${(c.gz_bytes / 1024).toFixed(1)} KiB gz` : MISSING;
      btn.append(
        el('div', 'ym-cert-card-h', `${c.key} · ${c.decl || MISSING}`),
        el('div', 'ym-cert-card-m', `${kbRaw} (${kbGz}) · ${plain(c.decls_checked)} decls · ${axiomsOf(c)}`),
        el('div', 'ym-cert-card-m', `kernel.wasm ${fig(c.kernel_wasm_ms, fixed(1, ' ms'))} · noetheron.wasm ${fig(c.noetheron_wasm_ms, fixed(1, ' ms'))} · .mmb ${plain(c.mmb_bytes)} B`)
      );
      btn.addEventListener('click', () => {
        selectedClosureKey = c.key;
        renderCertCards();
      });
      certGrid.appendChild(btn);
    }
  }

  btnDrawer.addEventListener('click', () => {
    const c = getSelectedClosure();
    onVerifyProof?.(c?.key || 'ym_area_law_cic0');
  });

  btnTamper.addEventListener('click', () => {
    tamperBdagMode = !tamperBdagMode;
    btnTamper.classList.toggle('active', tamperBdagMode);
    btnTamper.textContent = tamperBdagMode ? 'TAMPER MUTANT (2x2 ARENA): ON' : 'TAMPER MUTANT (2x2 ARENA): OFF';
  });

  btnVerifyKernel.addEventListener('click', async () => {
    const cert = getSelectedClosure();
    if (!cert) {
      verifyConsole.className = 'ym-console is-fail';
      verifyConsole.textContent = 'FAIL-CLOSED: /lab-ym.json is not loaded; cannot verify an unreferenced closure.';
      return;
    }
    btnVerifyKernel.disabled = true;
    verifyStatusBadge.className = 'ym-badge';
    verifyStatusBadge.textContent = 'VERIFYING IN WASM...';
    verifyConsole.className = 'ym-console';
    const ndjsonUrl = cert.ndjson_gz_filename ? `/data/${cert.ndjson_gz_filename}` : cert.url;
    const tamperBdagName = cert.tamper_bdag_filename || manifestState.data?.tamper_bdag_filename || `${cert.key}_tamper.bdag`;
    const bdagPath = tamperBdagMode
      ? `/data/${tamperBdagName}`
      : `/data/${cert.bdag_filename || `${cert.key}.bdag`}`;
    verifyConsole.textContent = `Fetching ${ndjsonUrl} & ${bdagPath}...`;

    try {
      const { verifyProofInSharedWorker } = await import(assetUrl('./kernel_ui.js'));
      const lines = [];
      lines.push(`CLOSURE : ${cert.key} (${cert.decl})`);
      lines.push(`MODULE  : ${cert.module || MISSING}`);

      if (tamperBdagMode) {
        const [gzBuf, inst, bdagBuf] = await Promise.all([
          fetch(assetUrl(ndjsonUrl), { credentials: 'same-origin' }).then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${ndjsonUrl}`);
            return r.arrayBuffer();
          }),
          loadNoetheronWasm(),
          fetch(assetUrl(bdagPath), { credentials: 'same-origin' }).then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${bdagPath}`);
            return r.arrayBuffer();
          }),
        ]);
        const rawNdjson = await gunzipArrayBuffer(gzBuf);
        const tamperedNdjson = tamperNdjsonTargetProof(rawNdjson);
        const kRes = await verifyProofInSharedWorker({
          key: `${cert.key}__tamper`,
          url: assetUrl(ndjsonUrl),
          decl: cert.decl,
          rawBytes: tamperedNdjson,
        });
        const ex = inst.exports;
        const mem = new Uint8Array(ex.memory.buffer);
        const bytes = new Uint8Array(bdagBuf);
        mem.set(bytes, ex.noetheron_input_ptr());
        const t0 = performance.now();
        const rc = ex.noetheron_verify_bdag(bytes.length, 0);
        const dt = performance.now() - t0;
        // A kernel that did not load has rejected nothing.
        const kernelRan = Boolean(kRes.report) || kRes.trapped === true;
        const kernelRejected = kernelRan && kRes.report?.proves_target !== true;
        const noethRejected = rc !== 0;
        const bothRejected = kernelRejected && noethRejected;
        const mutantMeta = (manifestState.data?.tamper_mutants || []).find((m) => m.key === cert.key);
        lines.push('');
        lines.push(`[2x2 TAMPER ARENA ACTIVE] ${mutantMeta?.description || `Corrupted ${cert.key} proof term + ${bdagPath}`}`);
        lines.push(
          `[1] nanoda_lib 0.4.33 (kernel.wasm)  : ${kernelRejected ? `REJECTED FAIL-CLOSED (proves_target=false · ${kRes.report?.objection || kRes.error || 'typecheck rejected'})` : kernelRan ? 'UNEXPECTED ACCEPT' : `DID NOT RUN (${kRes.error || 'no report from the kernel'})`}`
        );
        lines.push(
          `[2] noetheron-core-bdag (wasm32)     : ${noethRejected ? `REJECTED FAIL-CLOSED (rc=${rc}, ${dt.toFixed(2)} ms, ${bytes.length} B)` : `UNEXPECTED ACCEPT (rc=${rc})`}`
        );
        verifyConsole.textContent = lines.join('\n');
        verifyConsole.className = 'ym-console is-fail';
        verifyStatusBadge.className = 'ym-badge is-fail';
        verifyStatusBadge.textContent = bothRejected ? `2x2 MUTANT REJECTED (kernel + rc=${rc})` : kernelRan ? 'MUTANT ERROR' : 'KERNEL DID NOT RUN';
      } else {
        const [kRes, inst, bdagBuf] = await Promise.all([
          verifyProofInSharedWorker({
            key: cert.key,
            url: assetUrl(ndjsonUrl),
            decl: cert.decl,
          }),
          loadNoetheronWasm(),
          fetch(assetUrl(bdagPath), { credentials: 'same-origin' }).then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status} fetching ${bdagPath}`);
            return r.arrayBuffer();
          }),
        ]);
        const ex = inst.exports;
        const mem = new Uint8Array(ex.memory.buffer);
        const bytes = new Uint8Array(bdagBuf);
        mem.set(bytes, ex.noetheron_input_ptr());
        const t0 = performance.now();
        const rc = ex.noetheron_verify_bdag(bytes.length, 0);
        const nMs = performance.now() - t0;
        const flags = ex.noetheron_last_flags?.();
        const digPtr = ex.noetheron_digest_ptr();
        const hSig = bytesToHex(mem.slice(digPtr, digPtr + 16));

        const provesTarget = Boolean(
          kRes.ok &&
            kRes.report?.target_found &&
            kRes.report?.target_is_proof &&
            kRes.report?.target_cone_missing === 0 &&
            kRes.report?.proves_target === true &&
            kRes.report?.changed_builtins?.length === 0
        );
        const zeroAxioms = Array.isArray(kRes.axioms) && kRes.axioms.length === 0;
        const noethOk = rc === 0 && flags === 0;
        const allPass = provesTarget && zeroAxioms && noethOk;

        lines.push('');
        const kDetail = provesTarget
          ? `PROVES TARGET · ${fig(kRes.ms, fixed(1, ' ms'))} · ${plain(kRes.decls)} decls · axioms = ${zeroAxioms ? 'empty (pure CIC_0)' : JSON.stringify(kRes.axioms) ?? MISSING} · changed_builtins = []`
          : `FAILED (${kRes.report?.objection || kRes.error || 'proves_target=false'})`;
        lines.push(`[1] nanoda_lib 0.4.33 (kernel.wasm)  : ${kDetail}`);
        lines.push(`[2] noetheron-core-bdag (wasm32)     : ${noethOk ? 'ACCEPT' : 'REJECT'} (rc=${rc}, flags=${plain(flags)}) · ${nMs.toFixed(2)} ms · ${bytes.length} B · H_sig=${hSig}...`);
        lines.push(`[3] MM0/MMB v1 Peano co-anchor       : ${plain(cert.mm0_claims_count)} arithmetic claims · ${plain(cert.mmb_bytes)} B binary`);
        verifyConsole.textContent = lines.join('\n');
        verifyConsole.className = `ym-console ${allPass ? 'is-pass' : 'is-fail'}`;
        verifyStatusBadge.className = `ym-badge ${allPass ? 'is-pass' : 'is-fail'}`;
        verifyStatusBadge.textContent = allPass
          ? `DUAL-WASM PASS (${fig(kRes.ms, fixed(0, ' ms'))} + ${nMs.toFixed(1)} ms)`
          : 'VERIFICATION FAILED';
      }
    } catch (err) {
      verifyConsole.className = 'ym-console is-fail';
      verifyConsole.textContent = `WASM VERIFY ERROR: ${err?.message || err}`;
      verifyStatusBadge.className = 'ym-badge is-fail';
      verifyStatusBadge.textContent = 'ERROR';
    } finally {
      btnVerifyKernel.disabled = false;
    }
  });

  /* ===== SECTION 4: LEAN v4.37.0 LEDGER & EPISTEMIC HONESTY ===== */
  const cScope = el('section', 'card ym-card');
  const hScope = el('div', 'ym-head');
  hScope.append(
    el('div', 'ym-title', '4. KERNEL-VERIFIED LEAN v4.37.0 CLAIMS, 4 RETIRED AXIOMS & SCOPE BOUNDARIES'),
    el('span', 'ym-sub', 'CC0-1.0 · stock Lean v4.37.0 · zero sorry · zero native_decide · blind 3-mode /lean-audit')
  );
  const claimsList = el('div', 'ym-claims');
  for (const cl of YM_LEAN_CLAIMS) {
    const row = el('div', 'ym-claim');
    const tag = el('span', `ym-badge ${cl.badge === 'AXIOM RETIRED' ? 'is-pass' : 'is-info'}`, `${cl.tag} · ${cl.badge}`);
    const body = el('div', '');
    body.append(
      el('div', 'ym-claim-code', `${cl.module} · ${cl.decl}`),
      el('div', 'ym-note', cl.summary)
    );
    const btnSrc = el('button', 'btn btn-xs', 'LEAN SOURCE');
    btnSrc.type = 'button';
    btnSrc.addEventListener('click', () => onOpenSource?.(cl.module));
    row.append(tag, body, btnSrc);
    claimsList.appendChild(row);
  }

  const honestyHead = el('div', 'ym-title', 'What this panel does not claim (Class A vs Class C boundary)');
  const honestyList = el('ul', 'ym-list');
  for (const item of [
    'Does NOT claim the continuum a -> 0 4D Clay Millennium Yang-Mills existence or mass gap theorem (YangMillsMassGap.lean remains an explicit frontier axiom).',
    'Durhuus-Frohlich area law (PP-0254) is proved in the strong-coupling regime 0 < beta <= 1/160 uniformly over finite 4D SU(N) tori, not at weak coupling beta >> 1.',
    'The 4D SU(2)/SU(3) Creutz ratios and 4^3/6^3 Coulomb Gribov sweeps are Class-C empirical FP64 Monte Carlo diagnostics; formal mathematical authority lives exclusively in the Lean v4.37.0 kernel and the zero-axiom pure-CIC_0 dual-Wasm closures above.',
    '3D Singer-Gribov (PP-0256) establishes the topological obstruction to continuous global slices on D^3 / dD^3 ~= S^3 via pi_3(SU(2)) ~= Z; 4D S^4 instanton sectors and elliptic PDE existence of Coulomb copies remain outside the Lean theorem.',
  ]) {
    honestyList.appendChild(el('li', '', item));
  }
  cScope.append(hScope, claimsList, honestyHead, honestyList);

  root.append(cArea, cGribov, cVerify, cScope);

  async function loadManifest() {
    if (manifestState.ok || manifestLoading) return;
    manifestLoading = true;
    manifestState = await fetchYmManifest();
    manifestLoading = false;
    renderAreaSection();
    renderGribovSection();
    renderCertCards();
    if (manifestState.ok) {
      const s = summarizeYmManifest(manifestState.data);
      verifyStatusBadge.className = `ym-badge ${s.cic0Ready === 2 ? 'is-pass' : 'is-warn'}`;
      verifyStatusBadge.textContent = `${plain(s.cic0Ready)} CIC_0 CERT${s.cic0Ready === 1 ? '' : 'S'} READY`;
      verifyConsole.className = 'ym-console';
      verifyConsole.textContent = [
        `MANIFEST LOADED : ${manifestState.url} (schema=${s.schema || MISSING}, pool=${s.pool || MISSING}, accel=${s.accelerator || MISSING})`,
        `EMPIRICAL SWEEP : SU(2) ${s.su2Count > 0 ? plain(s.su2Count) : MISSING} couplings · SU(3) ${s.su3Count > 0 ? plain(s.su3Count) : MISSING} couplings · 3D Gribov ${s.gribovSliceCount > 0 ? plain(s.gribovSliceCount) : MISSING} slices`,
        `RETIRED AXIOMS  : ${plain(s.retiredCount)} live project axioms retired cleanly in stock Lean`,
        `Click "VERIFY KERNEL (DUAL WASM)" to run nanoda_lib kernel.wasm + noetheron.wasm directly in your browser.`,
      ].join('\n');
    } else {
      verifyStatusBadge.className = 'ym-badge is-fail';
      verifyStatusBadge.textContent = 'MANIFEST MISSING';
      verifyConsole.className = 'ym-console is-fail';
      verifyConsole.textContent = 'Could not load /lab-ym.json or /data/lab-ym.json.';
    }
  }

  await loadManifest();

  return {
    setPaused(nextPaused) {
      if (paused && !nextPaused) loadManifest();
      paused = Boolean(nextPaused);
    },
    destroy() {
      paused = true;
    },
  };
}
