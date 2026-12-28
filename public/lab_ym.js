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
      '|⟨W(R,T)⟩| ≤ exp(−σ(β)·R·T), σ(β) = −log(12(1 − e^(−2β))) > log 2; 0 < β ≤ 1/160, SU(N), N ≥ 2, 4D, uniform in the box size L (Durhuus-Fröhlich).',
  }),
  Object.freeze({
    tag: 'PP-0007',
    badge: 'AXIOM RETIRED',
    module: 'PhysProof.Physics.QFT.Constructive.WilsonDurhuusFrohlichAreaLaw',
    decl: 'temporalTransferMatrix_positive_unconditional',
    summary:
      '∃! A ≥ 0 self-adjoint, bounded on L²: A*A = T, for the temporal transfer matrix T of every finite SU(N) lattice. Retires transferMatrix_spectral_square_root_exists.',
  }),
  Object.freeze({
    tag: 'PP-0255',
    badge: 'AXIOM RETIRED',
    module: 'PhysProof.Physics.GUT.SymmetryBreaking',
    decl: 'fms_mechanism_statement',
    summary:
      'SU(2): O_H = ‖Φ‖² and the composite vector triplet are gauge invariant; radial covariance expansion, dressed-link Proca bound, ⟨Φ⟩ = 0 (Elitzur) with a strictly positive vector channel. Retires FmsMechanismHolds.placeholder.',
  }),
  Object.freeze({
    tag: 'PP-0256',
    badge: 'AXIOM RETIRED',
    module: 'PhysProof.Geometry.FiberBundle.GaugeTransformation',
    decl: 'gribov_no_global_gauge',
    summary:
      '¬∃ continuous global gauge slice for smooth SU(2) connections on D³ under boundary-trivial gauge maps, descending to S³ via π₃(SU(2)) ≅ ℤ; inhabited C⁰ topology, dual-polar controls. Retires gribov_no_global_gauge_axiom.',
  }),
  Object.freeze({
    tag: 'PP-0014',
    badge: 'AXIOM RETIRED',
    module: 'PhysProof.Targets.GrandUnification',
    decl: 'grand_unified_bootstrap',
    summary:
      'casini_bekenstein_from_relative_entropy with the Rindler guard 0 < R → 0 < 2πR; grand_unified_bootstrap has no placeholder left. Retires BekensteinVerificationBoundHolds.placeholder. The tagged headline grand_unified_bootstrap_unconditional contains this bound for finite-dimensional states, where R is only a positive number.',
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

/** Marks a node for its rollover. */
function tip(node, key) {
  node.dataset.tipKey = `ym.${key}`;
  return node;
}

const widthOf = (host) => Math.max(280, Math.round(host.clientWidth) || 640);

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

const FS = 12;
const MC = 'var(--live)';
const DF_BETA_MAX = 1 / 160; // where wilsonW_durhuusFrohlich_area_law_beta holds
/** An SVG with a text helper and the frame of a plot, in CSS pixels. */
function plotFrame(W, H, label) {
  const svg = svgEl('svg', { class: 'ym-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
  const text = (x, y, value, attrs = {}) => {
    const node = svgEl('text', { x, y, fill: 'var(--ink-2)', 'font-size': FS, ...attrs });
    node.textContent = value;
    svg.appendChild(node);
  };
  const line = (x1, y1, x2, y2, attrs = {}) => svg.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: 'var(--rule-lo)', 'stroke-width': 1, ...attrs }));
  return { svg, text, line, pad: { l: 64, r: 14, t: 22, b: 40 } };
}
const pathOf = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

function buildCreutzSvg(rows, group, pair, mutantMode, empiricalMutants, W = 640, H = 420) {
  const [, R] = pair.split('x');
  const { svg, text, line, pad } = plotFrame(W, H, `Lattice ${group.toUpperCase()} Creutz ratio chi(${pair}) against the coupling beta, logarithmic axis`);
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const shown = rows.filter((r) => r.beta > 0);
  if (shown.length === 0) {
    text(W / 2, H / 2, '/lab-ym.json: no coupling rows', { 'text-anchor': 'middle' });
    return svg;
  }
  const validMc = shown.filter((r) => has(r.chi));
  const bMin = Math.min(DF_BETA_MAX, shown[0].beta) / 1.3;
  const bMax = shown[shown.length - 1].beta * 1.15;
  const yCandidates = [0.5];
  for (const r of shown) {
    if (has(r.chi)) yCandidates.push(r.chi + (r.err || 0));
    if (has(r.sigmaSc)) yCandidates.push(r.sigmaSc);
    if (has(r.sigmaDf)) yCandidates.push(r.sigmaDf);
  }
  const yMin = Math.max(-2, Math.floor(Math.min(mutantMode === 'rp' ? -1 : 0, ...validMc.map((r) => r.chi))));
  const yMax = Math.min(8, Math.ceil(Math.max(2, ...yCandidates)));
  const xOf = (b) => pad.l + (Math.log(b / bMin) / Math.log(bMax / bMin)) * plotW;
  const yOf = (y) => pad.t + (1 - (Math.max(yMin, Math.min(yMax, y)) - yMin) / (yMax - yMin)) * plotH;
  const bottom = H - pad.b;

  // Where the area law is proved
  svg.appendChild(svgEl('rect', { x: pad.l, y: pad.t, width: Math.max(0, xOf(DF_BETA_MAX) - pad.l), height: plotH, fill: 'var(--pure)', opacity: 0.12 }));
  line(xOf(DF_BETA_MAX), pad.t, xOf(DF_BETA_MAX), bottom, { stroke: 'var(--pure)', 'stroke-dasharray': '2,3' });
  text(pad.l, pad.t - 7, 'β ≤ 1/160: PP-0254', { fill: 'var(--pure)' });

  for (let y = yMin; y <= yMax; y += yMax > 4 ? 2 : 1) {
    line(pad.l, yOf(y), W - pad.r, yOf(y), y === 0 ? { stroke: 'var(--rule-bright)' } : {});
    text(pad.l - 8, yOf(y) + 4, y.toFixed(1), { 'text-anchor': 'end' });
  }
  for (const b of [0.01, 0.03, 0.1, 0.3, 1, 3, 10]) {
    if (b < bMin || b > bMax) continue;
    line(xOf(b), pad.t, xOf(b), bottom);
    text(xOf(b), bottom + 16, String(b), { 'text-anchor': 'middle' });
  }
  text(pad.l + plotW / 2, H - 5, `β = ${group === 'su3' ? '6' : '4'}/g² (log)`, { 'text-anchor': 'middle' });
  text(14, pad.t + plotH / 2, `χ(${R},${R}), σ(β) · a = 1`, { 'text-anchor': 'middle', transform: `rotate(-90 14 ${pad.t + plotH / 2})` });

  const scPts = shown.filter((r) => has(r.sigmaSc) && r.sigmaSc <= yMax && r.sigmaSc >= yMin);
  if (scPts.length >= 2) svg.appendChild(svgEl('path', { d: pathOf(scPts.map((r) => [xOf(r.beta), yOf(r.sigmaSc)])), fill: 'none', stroke: 'var(--sorry)', 'stroke-width': 1.5, 'stroke-dasharray': '5,3' }));
  // Beyond 1/160 the formula is only evaluated, not proved to bound anything: a hollow point.
  for (const r of shown.filter((row) => has(row.sigmaDf) && row.sigmaDf <= yMax)) {
    svg.appendChild(svgEl('circle', { cx: xOf(r.beta), cy: yOf(r.sigmaDf), r: 4.5, fill: r.beta <= DF_BETA_MAX ? 'var(--pure)' : 'var(--s0)', stroke: 'var(--pure)', 'stroke-width': 1.5 }));
  }
  if (validMc.length >= 2) svg.appendChild(svgEl('path', { d: pathOf(validMc.map((r) => [xOf(r.beta), yOf(r.chi)])), fill: 'none', stroke: MC, 'stroke-width': 1.5 }));
  for (const r of validMc) {
    if (has(r.err) && r.err > 0) line(xOf(r.beta), yOf(r.chi - r.err), xOf(r.beta), yOf(r.chi + r.err), { stroke: MC, 'stroke-width': 1.5 });
    svg.appendChild(svgEl('circle', { cx: xOf(r.beta), cy: yOf(r.chi), r: 3.5, fill: MC }));
  }

  const red = { stroke: 'var(--ax)', 'stroke-width': 1.5, 'stroke-dasharray': '4,2' };
  const [kick, antiferro] = [empiricalMutants?.broken_gauge_invariance_mutant?.abs_delta, empiricalMutants?.broken_reflection_positivity_antiferro_mutant?.W_1x1?.mean];
  if (mutantMode === 'gi' && has(kick)) {
    text(W - pad.r, pad.t + 14, `|ΔW(1,1)| = ${kick.toFixed(4)} ≠ 0`, { fill: 'var(--ax)', 'text-anchor': 'end' });
  } else if (mutantMode === 'rp' && has(antiferro)) {
    line(pad.l, yOf(antiferro), W - pad.r, yOf(antiferro), red);
    text(W - pad.r, yOf(antiferro) + 14, `W(1,1) = ${antiferro.toFixed(4)} < 0`, { fill: 'var(--ax)', 'text-anchor': 'end' });
  }
  return svg;
}

function buildHorizonSvg(slice, currentT, W = 640, H = 320) {
  const { svg, text, line, pad } = plotFrame(W, H, 'Lowest eigenvalues of the 3D Faddeev-Popov operator across the Gribov horizon');
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const pts = Array.isArray(slice?.horizon_crossing_path) ? slice.horizon_crossing_path.filter((p) => has(p?.t) && has(p?.lambda1)) : [];
  if (pts.length < 2) {
    text(W / 2, H / 2, '/lab-ym.json: no horizon path', { 'text-anchor': 'middle' });
    return svg;
  }
  const values = pts.flatMap((p) => (has(p.lambda2) ? [p.lambda1, p.lambda2] : [p.lambda1]));
  const room = (Math.max(0, ...values) - Math.min(0, ...values) || 1) * 0.08;
  const yMin = Math.min(0, ...values) - room;
  const yMax = Math.max(0, ...values) + room;
  const xOf = (t) => pad.l + Math.max(0, Math.min(1, t)) * plotW;
  const yOf = (y) => pad.t + (1 - (y - yMin) / (yMax - yMin)) * plotH;
  const bottom = H - pad.b;
  const right = W - pad.r;

  svg.appendChild(svgEl('rect', { x: pad.l, y: pad.t, width: plotW, height: yOf(0) - pad.t, fill: 'var(--pure)', opacity: 0.07 }));
  svg.appendChild(svgEl('rect', { x: pad.l, y: yOf(0), width: plotW, height: bottom - yOf(0), fill: 'var(--ax)', opacity: 0.07 }));
  const step = [0.05, 0.1, 0.2, 0.5, 1, 2, 5].find((s) => (yMax - yMin) / s <= 7) ?? 10;
  for (let i = Math.ceil(yMin / step); i * step <= yMax; i++) {
    line(pad.l, yOf(i * step), right, yOf(i * step), i ? {} : { stroke: 'var(--rule-bright)' });
    text(pad.l - 8, yOf(i * step) + 4, (i * step).toFixed(step < 0.1 ? 2 : 1), { 'text-anchor': 'end' });
  }
  for (const t of [0, 0.25, 0.5, 0.75, 1]) text(xOf(t), bottom + 16, t.toFixed(2), { 'text-anchor': 'middle' });
  text(pad.l + plotW / 2, H - 5, 't along the gauge orbit g(t)', { 'text-anchor': 'middle' });
  text(14, pad.t + plotH / 2, 'eigenvalue of M_FP · a = 1', { 'text-anchor': 'middle', transform: `rotate(-90 14 ${pad.t + plotH / 2})` });
  text(right - 4, pad.t + 14, 'Ω: λ₁ > 0', { fill: 'var(--pure)', 'text-anchor': 'end' });
  text(right - 4, yOf(0) + 16, 'outside Ω: λ₁ < 0', { fill: 'var(--ax)', 'text-anchor': 'end' });

  const second = pts.filter((p) => has(p.lambda2));
  if (second.length >= 2) svg.appendChild(svgEl('path', { d: pathOf(second.map((p) => [xOf(p.t), yOf(p.lambda2)])), fill: 'none', stroke: 'var(--ink-2)', 'stroke-width': 1.5, 'stroke-dasharray': '4,3' }));
  svg.appendChild(svgEl('path', { d: pathOf(pts.map((p) => [xOf(p.t), yOf(p.lambda1)])), fill: 'none', stroke: MC, 'stroke-width': 2 }));

  if (has(slice.horizon_crossing_t_star)) {
    const x = xOf(slice.horizon_crossing_t_star);
    line(x, pad.t, x, bottom, { stroke: 'var(--sorry)', 'stroke-dasharray': '3,3' });
    svg.appendChild(svgEl('circle', { cx: x, cy: yOf(0), r: 4, fill: 'var(--sorry)' }));
    text(x, pad.t - 7, `t* = ${slice.horizon_crossing_t_star.toFixed(4)}`, { fill: 'var(--sorry)', 'text-anchor': x > W / 2 ? 'end' : 'start' });
  }
  const cur = interpolateHorizonSample(pts, currentT);
  if (cur && has(cur.lambda1)) {
    line(xOf(cur.t), pad.t, xOf(cur.t), bottom, { stroke: 'var(--ink-1)', opacity: 0.6 });
    svg.appendChild(svgEl('circle', { cx: xOf(cur.t), cy: yOf(cur.lambda1), r: 5, fill: cur.lambda1 >= 0 ? 'var(--pure)' : 'var(--ax)', stroke: 'var(--ink-0)' }));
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
  const cArea = el('section', 'pn ym-card');
  const hArea = el('div', 'ym-head');
  const hwBadge = el('span', 'ym-badge is-info', 'LOADING /lab-ym.json...');
  hArea.append(
    tip(el('h3', 'ym-title', '1 · 4D WILSON LATTICE: CREUTZ RATIOS, DURHUUS-FRÖHLICH AREA LAW · PP-0254 · PP-0007'), 'area'),
    hwBadge
  );
  const areaControls = el('div', 'ym-row');
  const btnSu2 = el('button', 'btn btn-xs ym-chip active', 'SU(2) · 8⁴');
  const btnSu3 = el('button', 'btn btn-xs ym-chip', 'SU(3) · 6⁴');
  const btnPair22 = el('button', 'btn btn-xs ym-chip active', 'χ(2,2)');
  const btnPair33 = el('button', 'btn btn-xs ym-chip', 'χ(3,3)');
  const btnMutGi = el('button', 'btn btn-xs ym-chip is-tamper', 'BREAK GAUGE INVARIANCE: OFF');
  const btnMutRp = el('button', 'btn btn-xs ym-chip is-tamper', 'BREAK REFLECTION POSITIVITY: OFF');
  for (const b of [btnSu2, btnSu3, btnPair22, btnPair33, btnMutGi, btnMutRp]) b.type = 'button';
  tip(btnSu2, 'group');
  tip(btnSu3, 'group');
  tip(btnPair22, 'creutz');
  tip(btnPair33, 'creutz');
  tip(btnMutGi, 'mut_gi');
  tip(btnMutRp, 'mut_rp');
  areaControls.append(btnSu2, btnSu3, btnPair22, btnPair33, btnMutGi, btnMutRp);
  const areaLaw = tip(el('p', 'fx-t ym-note', '|⟨W(R,T)⟩| ≤ exp(−σ(β)·R·T), σ(β) = −log(12(1 − e^(−2β))) > log 2, 0 < β ≤ 1/160 · χ(R,R) = −log[W(R,R)·W(R−1,R−1) / W(R,R−1)²]'), 'law');

  const areaStage = el('div', 'ym-stage');
  const areaSvgWrap = el('div', 'ym-svg-wrap');
  const areaSvgHost = el('div', '');
  const areaLegend = el('div', 'ym-legend');
  for (const [cls, txt] of [
    ['ym-swatch-mc', 'χ(R,R), FP64 Monte Carlo ± err'],
    ['ym-swatch-sc', ''],
    ['ym-swatch-df', 'σ(β), proved bound; hollow: formula beyond 1/160'],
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

  const areaMetrics = el('div', 'kv-t');
  const mkMetric = (parent, k, key) => {
    const vv = el('span', 'ym-metric-v', MISSING);
    parent.append(tip(el('span', '', k), key), vv);
    return vv;
  };
  const mAreaLattice = mkMetric(areaMetrics, 'lattice · precision', 'lattice');
  const mAreaCu = mkMetric(areaMetrics, 'compute used / cap', 'cu');
  const mAreaGiCtrl = mkMetric(areaMetrics, '|ΔW| under a random gauge transform', 'gauge_delta');
  const mAreaDfMargin = mkMetric(areaMetrics, 'σ at the smallest β', 'law');

  const areaTblWrap = el('div', 'ym-tbl-wrap');
  areaSide.append(areaStatus, areaMutantBanner, areaMetrics, areaTblWrap);
  areaStage.append(areaSvgWrap, areaSide);

  cArea.append(hArea, areaLaw, areaControls, areaStage);

  function renderAreaSection() {
    const scDivisor = activeGroup === 'su3' ? 18 : 4;
    scLegend.data = `−log(β/${scDivisor}), strong coupling`;
    btnSu2.classList.toggle('active', activeGroup === 'su2');
    btnSu3.classList.toggle('active', activeGroup === 'su3');
    btnPair22.classList.toggle('active', activePair === '2x2');
    btnPair33.classList.toggle('active', activePair === '3x3');
    btnMutGi.classList.toggle('active', mutantMode === 'gi');
    btnMutRp.classList.toggle('active', mutantMode === 'rp');
    btnMutGi.textContent = mutantMode === 'gi' ? 'BREAK GAUGE INVARIANCE: ON' : 'BREAK GAUGE INVARIANCE: OFF';
    areaStatus.hidden = manifestState.ok && mutantMode === 'none';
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
    areaSvgHost.replaceChildren(buildCreutzSvg(rows, activeGroup, activePair, mutantMode, empMut, widthOf(areaSvgHost)));

    const lat = (activeGroup === 'su3' ? d.su3_4d?.lattice : d.su2_4d?.lattice) || [];
    mAreaLattice.textContent = lat.length ? `${lat.join('×')} · FP64` : MISSING;
    mAreaCu.textContent = has(comp.estimated_cu) ? `${fig(comp.estimated_cu, fixed(3))} / ${fig(comp.budget_cap_cu, fixed(1))} CU` : MISSING;
    const giCtrl = empMut.exact_gauge_invariance_control;
    mAreaGiCtrl.textContent = has(giCtrl?.abs_delta) ? Number(giCtrl.abs_delta).toExponential(2) : MISSING;
    mAreaGiCtrl.className = `ym-metric-v${giCtrl?.passed ? ' is-ok' : ''}`;
    const dfRow = creutzRowsFromManifest(d, 'su2', '2x2').find((r) => has(r.sigmaDf));
    mAreaDfMargin.textContent = dfRow ? `σ(${dfRow.beta}) = ${dfRow.sigmaDf.toFixed(3)}` : MISSING;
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
          `Plaquette before = ${fig(m.plaquette_before, fixed(5))}, after uncompensated link kick = ${fig(m.plaquette_after_uncompensated_link_perturbation, fixed(5))} (|Δ| = ${fig(m.abs_delta, fixed(5))}, detected = ${String(Boolean(m.mutant_detected))}). The CIC₀ kernel rejects links with ‖q‖² ≠ D².`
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
          `W(1,1) = ${fig(m.W_1x1?.mean, fixed(5))}, W(1,2) = ${fig(m.W_1x2?.mean, fixed(5))}, W(2,2) = ${fig(m.W_2x2?.mean, fixed(5))} (OS violated = ${String(Boolean(m.os_reflection_positivity_violated))}). W(1,1) < 0 contradicts T = A*A ≥ 0.`
        )
      );
    } else {
      areaMutantBanner.hidden = true;
    }

    const tbl = el('table', 't-t ym-tbl');
    const thead = document.createElement('thead');
    const htr = document.createElement('tr');
    const [, R] = activePair.split('x');
    for (const [h, key] of [['β', 'beta'], ['W(1,1)', 'wilson'], ['W(2,2)', 'wilson'], [`χ(${R},${R})`, 'creutz'], [`−log(β/${scDivisor})`, 'strong'], ['σ(β)', 'law'], ['max |1−‖U‖|', 'unitarity']]) {
      htr.appendChild(tip(Object.assign(el('th', key === 'beta' ? '' : 'r', h), { scope: 'col' }), key));
    }
    thead.appendChild(htr);
    const tbody = document.createElement('tbody');
    for (const r of rows) {
      const tr = document.createElement('tr');
      tr.append(
        el('td', '', String(r.beta)),
        el('td', 'r', fig(r.w11, fixed(5))),
        el('td', 'r', fig(r.w22, fixed(5))),
        el('td', 'r', has(r.chi) ? `${r.chi.toFixed(4)} ± ${fig(r.err, fixed(4))}` : MISSING),
        el('td', 'r', fig(r.sigmaSc, fixed(4))),
        el('td', 'r', fig(r.sigmaDf, fixed(4))),
        el('td', 'r', has(r.unitarityErr) ? r.unitarityErr.toExponential(1) : MISSING)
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
  const cGribov = el('section', 'pn ym-card');
  const hGribov = el('div', 'ym-head');
  const gribBadge = el('span', 'ym-badge is-info', 'LOADING...');
  hGribov.append(
    tip(el('h3', 'ym-title', '2 · 3D COULOMB GAUGE: GRIBOV COPIES, FADDEEV-POPOV HORIZON · PP-0256'), 'gribov'),
    gribBadge
  );
  const sliceBtnsRow = el('div', 'ym-row');

  const gribStage = el('div', 'ym-stage');
  const gribSvgWrap = el('div', 'ym-svg-wrap');
  const gribSvgHost = el('div', '');
  const gribLegend = el('div', 'ym-legend');
  for (const [cls, txt] of [
    ['ym-swatch-mc', 'λ₁(t), lowest nontrivial'],
    ['ym-swatch-lam2', 'λ₂(t)'],
    ['ym-swatch-sc', 't*: λ₁(t*) = 0'],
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
  const slLbl = el('span', '', 't along g(t)');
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

  const gribMetrics = el('div', 'kv-t');
  const mGribF1 = mkMetric(gribMetrics, 'copy 1: F[U] · max‖∂·A‖', 'functional');
  const mGribF2 = mkMetric(gribMetrics, 'start 2: F[U] · |ΔF|', 'functional');
  const mGribLam = mkMetric(gribMetrics, 'λ₁(t)', 'lambda');
  const mGribTstar = mkMetric(gribMetrics, 't* · |λ₁(t*)|', 'tstar');
  const mGribOrbit = mkMetric(gribMetrics, 'orbit residual · Hessian FD rel. err.', 'residual');
  const mGribCompact = mkMetric(gribMetrics, 'vᵀMv of the CIC₀ witness, own 2³ links: copy 1 vs 2', 'rayleigh');

  tip(slWrap, 'cursor');
  gribSide.append(gribStatus, slWrap, gribMetrics);
  const gribLaw = tip(el('p', 'fx-t ym-note', 'M_FP(A) = −∂·D(A), ∂·A = 0 · Ω = {A : M_FP(A) > 0} · ∂Ω: λ₁(M_FP) = 0'), 'horizon');
  gribStage.append(gribSvgWrap, gribSide);
  cGribov.append(hGribov, gribLaw, sliceBtnsRow, gribStage);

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
      const lat = Array.isArray(s.lattice_3d) && has(s.lattice_3d[0]) ? `${s.lattice_3d[0]}³` : MISSING;
      const b = el('button', `btn btn-xs ym-chip${idx === activeSliceIdx ? ' active' : ''}`, `${lat} · β = ${plain(s.beta)}`);
      b.type = 'button';
      b.addEventListener('click', () => {
        activeSliceIdx = idx;
        renderGribovSection();
      });
      sliceBtnsRow.appendChild(b);
    });

    gribSvgHost.replaceChildren(buildHorizonSvg(slice, horizonT, widthOf(gribSvgHost)));
    slOut.textContent = `t = ${horizonT.toFixed(2)}`;

    if (!slice) {
      gribBadge.className = 'ym-badge is-warn';
      gribBadge.textContent = '0 SLICES';
      gribStatusH.textContent = 'NO 3D GRIBOV SLICES IN MANIFEST';
      return;
    }

    gribBadge.className = `ym-badge${slice.genuine_distinct_gribov_copies ? ' is-pass' : ' is-warn'}`;
    gribBadge.textContent = `${plain(slice.n_distinct_copies)} DISTINCT · ${plain(slice.n_converged_1e12)}/${plain(slice.n_starts)} STARTS WITH max‖∂·A‖ < 1e-12`;

    const cur = interpolateHorizonSample(slice.horizon_crossing_path, horizonT);
    const inside = cur && has(cur.lambda1) ? cur.lambda1 > 0 : null;
    gribStatus.className = `ym-status${inside === false ? ' is-fail' : ''}`;
    gribStatusH.textContent =
      inside === null
        ? 'λ₁(t)'
        : inside
          ? 'A(t) ∈ Ω · M_FP > 0'
          : 'A(t) ∉ Ω · λ₁ < 0';
    gribStatusP.textContent = `multi-start overrelaxation, FP64 · ${slice.genuine_distinct_gribov_copies ? 'distinct gauge-equivalent copies, all in Ω' : 'every start reaches the same copy: no second copy in this slice'}`;

    const c1 = slice.copy1 || {};
    const c2 = slice.copy2 || {};
    mGribF1.textContent = has(c1.F) ? `${c1.F.toFixed(5)} · ${has(c1.max_div_A) ? Number(c1.max_div_A).toExponential(1) : MISSING}` : MISSING;
    mGribF2.textContent = has(c2.F) ? `${c2.F.toFixed(5)} · ${fig(slice.delta_F_copy1_copy2, fixed(5))}` : MISSING;
    mGribLam.textContent = cur && has(cur.lambda1) ? cur.lambda1.toFixed(5) : MISSING;
    mGribLam.className = `ym-metric-v${inside === true ? ' is-ok' : inside === false ? ' is-err' : ''}`;
    mGribTstar.textContent = has(slice.horizon_crossing_t_star)
      ? `${Number(slice.horizon_crossing_t_star).toFixed(5)} · ${has(slice.horizon_crossing_lambda1_at_t_star) ? Math.abs(Number(slice.horizon_crossing_lambda1_at_t_star)).toExponential(1) : MISSING}`
      : MISSING;
    mGribOrbit.textContent = `${has(slice.gauge_orbit_residual) ? Number(slice.gauge_orbit_residual).toExponential(1) : MISSING} · ${has(slice.fp_hessian_fd_rel_err) ? Number(slice.fp_hessian_fd_rel_err).toExponential(1) : MISSING}`;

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
  const cVerify = el('section', 'pn ym-card');
  const hVerify = el('div', 'ym-head');
  const authorityBadge = el('span', 'ym-badge', 'LOADING...');
  hVerify.append(
    tip(el('h3', 'ym-title', '3 · CIC₀ CLOSURES: nanoda_lib (kernel.wasm) ∧ noetheron-core-bdag (noetheron.wasm)'), 'dual'),
    authorityBadge
  );
  const verifyIntro = tip(el('p', 'fx-t ym-note', 'PASS ⇔ proves_target ∧ axioms = ∅ ∧ changed_builtins = [] ∧ rc = 0 ∧ flags = 0'), 'pass');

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
  tip(btnVerifyKernel, 'verify');
  tip(btnDrawer, 'drawer');
  tip(btnTamper, 'tamper');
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
      btn.setAttribute('aria-pressed', String(c.key === selectedClosureKey));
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
  const cScope = el('section', 'pn ym-card');
  const hScope = el('div', 'ym-head');
  hScope.append(
    tip(el('h3', 'ym-title', '4 · LEAN v4.37.0 THEOREMS, RETIRED AXIOMS'), 'ledger'),
    el('span', 'ym-sub', 'CC0-1.0 · stock Lean v4.37.0 · sorry = 0 · native_decide = 0')
  );
  const claimsList = el('div', 'ym-claims');
  for (const cl of YM_LEAN_CLAIMS) {
    const row = el('div', 'ym-claim');
    const tag = el('span', `ym-badge ${cl.badge === 'AXIOM RETIRED' ? 'is-pass' : 'is-info'}`, `${cl.tag} · ${cl.badge}`);
    const body = el('div', '');
    body.append(
      el('div', 'ym-claim-code', cl.decl),
      el('div', 'ym-sub', cl.module)
    );
    const statement = el('div', 'ym-note', cl.summary);
    const btnSrc = el('button', 'btn btn-xs', 'LEAN SOURCE');
    btnSrc.type = 'button';
    btnSrc.addEventListener('click', () => onOpenSource?.(cl.module));
    row.append(tag, body, statement, btnSrc);
    claimsList.appendChild(row);
  }

  const honestyHead = el('div', 'ym-title', 'What this panel does not claim');
  const honestyList = el('ul', 'ym-list');
  for (const item of [
    'Continuum limit a → 0, 4D existence and mass gap (Clay): open. YangMillsMassGap.lean keeps an explicit frontier axiom.',
    'PP-0254 holds for 0 < β ≤ 1/160, uniformly over finite 4D SU(N) tori; nothing at weak coupling β ≫ 1.',
    'χ(R,R) and the 4³, 6³ Coulomb sweeps are FP64 Monte Carlo (class C). Proof authority: the Lean v4.37.0 kernel and the two CIC₀ closures (class A).',
    'PP-0256 obstructs continuous global slices on D³/∂D³ ≅ S³ via π₃(SU(2)) ≅ ℤ. 4D S⁴ instanton sectors and the elliptic existence of Coulomb copies are not in the theorem.',
  ]) {
    honestyList.appendChild(el('li', '', item));
  }
  cScope.append(hScope, claimsList, honestyHead, honestyList);

  root.append(cArea, cGribov, cVerify, cScope);

  /** The charts are drawn in CSS pixels, so a new width needs a new drawing. */
  let drawnWidth = 0;
  function fitCharts() {
    if (!manifestState.ok || widthOf(areaSvgHost) === drawnWidth) return;
    drawnWidth = widthOf(areaSvgHost);
    renderAreaSection();
    renderGribovSection();
  }
  // In the next frame: a new size inside the callback is reported as an error.
  let fitting = 0;
  const resized = new ResizeObserver(() => {
    cancelAnimationFrame(fitting);
    fitting = requestAnimationFrame(fitCharts);
  });
  resized.observe(areaSvgHost);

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
      cancelAnimationFrame(fitting);
      resized.disconnect();
    },
  };
}
