// PhysProof Live — Strictly Lazy #lab/magic: Quantum Contextuality, Magic-State Polytopes & Pure-CIC_0 Farkas Wasm Verifier
// Zero cold-boot bytes on / · Zero inline styles · Zero innerHTML · Zero emojis · OLED #000000 · 0 idle RAF callbacks · Strict CSP.

const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

const { MISSING, fig, fixed, plain } = await import(assetUrl('./figures.js'));

/* ---------- Pure math & model helpers (exported for unit tests, zero DOM) ---------- */

export const BLOCH_PRESETS = Object.freeze([
  Object.freeze({ id: 'T', label: '|T⟩ · RoM √3', r: Object.freeze([1 / Math.sqrt(3), 1 / Math.sqrt(3), 1 / Math.sqrt(3)]) }),
  Object.freeze({ id: 'H', label: '|H⟩ · RoM √2', r: Object.freeze([1 / Math.sqrt(2), 0, 1 / Math.sqrt(2)]) }),
  Object.freeze({ id: '0', label: '|0⟩', r: Object.freeze([0, 0, 1]) }),
  Object.freeze({ id: 'plus', label: '|+⟩', r: Object.freeze([1, 0, 0]) }),
  Object.freeze({ id: 'mixed', label: 'I/2', r: Object.freeze([0, 0, 0]) }),
  Object.freeze({ id: 'face', label: 'facet, ‖r‖₁ = 1', r: Object.freeze([1 / 3, 1 / 3, 1 / 3]) }),
]);

export const STAB1_VERTICES = Object.freeze([
  Object.freeze({ label: '|+>', v: Object.freeze([1, 0, 0]) }),
  Object.freeze({ label: '|->', v: Object.freeze([-1, 0, 0]) }),
  Object.freeze({ label: '|+i>', v: Object.freeze([0, 1, 0]) }),
  Object.freeze({ label: '|-i>', v: Object.freeze([0, -1, 0]) }),
  Object.freeze({ label: '|0>', v: Object.freeze([0, 0, 1]) }),
  Object.freeze({ label: '|1>', v: Object.freeze([0, 0, -1]) }),
]);

export const PM_PAULI_LABELS = Object.freeze([
  Object.freeze(['X⊗I', 'I⊗X', 'X⊗X']),
  Object.freeze(['I⊗Z', 'Z⊗I', 'Z⊗Z']),
  Object.freeze(['X⊗Z', 'Z⊗X', 'Y⊗Y']),
]);

export const PM_ROW_TARGETS = Object.freeze([1, 1, 1]);
export const PM_COL_TARGETS = Object.freeze([1, 1, -1]);

export function clampBlochVector(rx, ry, rz) {
  const x = Number.isFinite(rx) ? rx : 0;
  const y = Number.isFinite(ry) ? ry : 0;
  const z = Number.isFinite(rz) ? rz : 0;
  const n2 = x * x + y * y + z * z;
  if (n2 <= 1) return [x, y, z];
  const n = Math.sqrt(n2);
  return [x / n, y / n, z / n];
}

export function sphericalToBloch(thetaDeg, phiDeg, radius) {
  const th = (thetaDeg * Math.PI) / 180;
  const ph = (phiDeg * Math.PI) / 180;
  const rad = Math.max(0, Math.min(1, Number(radius) || 0));
  return [
    rad * Math.sin(th) * Math.cos(ph),
    rad * Math.sin(th) * Math.sin(ph),
    rad * Math.cos(th),
  ];
}

export function blochToSpherical(r) {
  const [x, y, z] = clampBlochVector(r[0], r[1], r[2]);
  const radius = Math.sqrt(x * x + y * y + z * z);
  if (radius < 1e-9) return { thetaDeg: 54.74, phiDeg: 45, radius: 0 };
  const thetaDeg = (Math.acos(Math.max(-1, Math.min(1, z / radius))) * 180) / Math.PI;
  let phiDeg = (Math.atan2(y, x) * 180) / Math.PI;
  if (phiDeg < 0) phiDeg += 360;
  return { thetaDeg, phiDeg, radius };
}

/**
 * Evaluate single-qubit stabilizer octahedron membership, active Farkas separating facet,
 * exact Robustness of Magic (RoM = max(1, ||r||_1)), and qubit facet negativity max(0, (||r||_1 - 1)/2).
 */
export function evaluateBlochMagic(r) {
  const [x, y, z] = clampBlochVector(r[0], r[1], r[2]);
  const l1 = Math.abs(x) + Math.abs(y) + Math.abs(z);
  const dualY = [x >= 0 ? 1 : -1, y >= 0 ? 1 : -1, z >= 0 ? 1 : -1];
  const dualDot = dualY[0] * x + dualY[1] * y + dualY[2] * z;
  const margin = dualDot - 1;
  const isMagic = margin > 1e-6;
  const isBoundary = !isMagic && Math.abs(margin) <= 1e-3;
  const rom = Math.max(1, l1);
  const facetNegativity = Math.max(0, (l1 - 1) / 2);
  const scaleDen = 1000;
  const rationalNum = [Math.round(x * scaleDen), Math.round(y * scaleDen), Math.round(z * scaleDen)];
  const rationalDot = dualY[0] * rationalNum[0] + dualY[1] * rationalNum[1] + dualY[2] * rationalNum[2];
  const rationalValidBall =
    rationalNum[0] * rationalNum[0] + rationalNum[1] * rationalNum[1] + rationalNum[2] * rationalNum[2] <= scaleDen * scaleDen;
  const rationalSeparated = rationalDot > scaleDen;
  return {
    r: [x, y, z],
    l1,
    dualY,
    dualDot,
    margin,
    isMagic,
    isBoundary,
    rom,
    facetNegativity,
    rationalNum,
    scaleDen,
    rationalDot,
    rationalValidBall,
    rationalSeparated,
  };
}

/**
 * Evaluate a 3x3 +-1 noncontextual hidden-variable assignment on the Peres-Mermin square.
 * Proves every assignment scores <= 4 (at most 5 of 6 parity constraints satisfied; sum of 6 signs <= 4).
 */
export function evaluatePeresMermin(grid) {
  const rowProds = [0, 1, 2].map((r) => grid[r][0] * grid[r][1] * grid[r][2]);
  const colProds = [0, 1, 2].map((c) => grid[0][c] * grid[1][c] * grid[2][c]);
  const rowOk = rowProds.map((p, r) => p === PM_ROW_TARGETS[r]);
  const colOk = colProds.map((p, c) => p === PM_COL_TARGETS[c]);
  const score =
    rowProds[0] + rowProds[1] + rowProds[2] + colProds[0] + colProds[1] - colProds[2];
  const satisfied = rowOk.filter(Boolean).length + colOk.filter(Boolean).length;
  return {
    rowProds,
    colProds,
    rowOk,
    colOk,
    score,
    satisfied,
    violatesClassicalBound: score > 4,
  };
}

export const QUTRIT_SYMPLECTIC_OPS = Object.freeze([
  Object.freeze({ id: 'I', label: 'Identity I', det: 1, m: Object.freeze([[1, 0], [0, 1]]) }),
  Object.freeze({ id: 'S', label: 'Phase S (q, p+q)', det: 1, m: Object.freeze([[1, 0], [1, 1]]) }),
  Object.freeze({ id: 'H', label: 'Fourier H (-p, q)', det: 1, m: Object.freeze([[0, 2], [1, 0]]) }),
  Object.freeze({ id: 'SH', label: 'Clifford SH', det: 1, m: Object.freeze([[0, 2], [1, 2]]) }),
]);

/**
 * Compute exact Gross discrete Wigner distribution on Z/3Z x Z/3Z for |S> (Strange state),
 * |0> (stabilizer state), or any of the 12 pure qutrit stabilizer affine lines (`stateKind = 'stab'`),
 * under an optional SL(2, Z/3Z) symplectic Clifford permutation and depolarizing noise mix `depol in [0, 1]`.
 */
export function evaluateQutritWigner(stateKind = 'strange', sympIndex = 0, depol = 0, stabLineCoords = null) {
  const lam = Math.max(0, Math.min(1, Number(depol) || 0));
  const op = QUTRIT_SYMPLECTIC_OPS[((sympIndex % QUTRIT_SYMPLECTIC_OPS.length) + QUTRIT_SYMPLECTIC_OPS.length) % QUTRIT_SYMPLECTIC_OPS.length];
  let stabSet = null;
  if (stateKind === 'stab' && Array.isArray(stabLineCoords)) {
    const valid = new Set();
    for (const pt of stabLineCoords) {
      if (Array.isArray(pt) && pt.length >= 2 && Number.isInteger(pt[0]) && Number.isInteger(pt[1])) {
        valid.add(`${((pt[0] % 3) + 3) % 3},${((pt[1] % 3) + 3) % 3}`);
      }
    }
    if (valid.size === 3) stabSet = valid;
  }
  const baseW = (q, p) => {
    if (stateKind === 'stab' && stabSet) {
      return stabSet.has(`${q},${p}`) ? 1 / 3 : 0;
    }
    if (stateKind === 'zero' || stateKind === 'stab') {
      return q === 0 ? 1 / 3 : 0;
    }
    return q === 0 && p === 0 ? -1 / 3 : 1 / 6;
  };
  const cells = [];
  let sum = 0;
  let negativity = 0;
  let l1 = 0;
  for (let q = 0; q < 3; q++) {
    for (let p = 0; p < 3; p++) {
      // W(M u) = W(u) -> pull back with M^{-1} (for det=1 over Z/3Z, inv([[a,b],[c,d]]) = [[d,-b],[-c,a]] mod 3)
      const [[a, b], [c, d]] = op.m;
      const iq = (((d * q - b * p) % 3) + 3) % 3;
      const ip = (((-c * q + a * p) % 3) + 3) % 3;
      const pureVal = baseW(iq, ip);
      const val = (1 - lam) * pureVal + lam * (1 / 9);
      sum += val;
      if (val < 0) negativity += -val;
      l1 += Math.abs(val);
      cells.push({ q, p, val });
    }
  }
  return { stateKind, op, depol: lam, cells, sum, negativity, l1 };
}

export const MAGIC_LEAN_CLAIMS = Object.freeze([
  Object.freeze({
    badge: 'PP-0261 · STD',
    module: 'PhysProof.Physics.Quantum.Contextuality.PeresMerminMagicSquare',
    decl: 'pmWitnessOp_eq_six & quantum_beats_probabilistic_nchv',
    summary: '3 × 3 two-qubit Pauli array: all 6 row and column parities hold, W = 6·I for every state; every probabilistic NCHV mixture has ⟨W⟩ ≤ 4.',
  }),
  Object.freeze({
    badge: 'PP-0262 · STD',
    module: 'PhysProof.Physics.Quantum.Contextuality.StabilizerPolytopeFarkas',
    decl: 'inStabPolytope1_iff_l1_le_one & rhoCS_rom_exact_eleven_fifths',
    summary: 'r ∈ STAB₁ ⇔ ‖r‖₁ ≤ 1; RoM(|T⟩) = √3, RoM(|H⟩) = √2. 2 qubits: all 60 vertices, RoM(|CS⟩) = 11/5 by strong duality (affine dual, 10-vertex primal).',
  }),
  Object.freeze({
    badge: 'PP-0263 · STD',
    module: 'PhysProof.Physics.Quantum.Contextuality.StabilizerPolytopeFarkas',
    decl: 'gross_discrete_hudson_qutrit_iff & gross_discrete_hudson_qutrit_pure_density_iff',
    summary: 'd = 3, one qutrit, pure states (Gross, discrete Hudson): W(|ψ⟩⟨ψ|) ≥ 0 on (ℤ/3)² ⇔ |ψ⟩⟨ψ| is one of the 12 pure stabilizer projectors. RoM(|S⟩) = 3; covariance under the 3 × 3 Clifford unitaries.',
  }),
  Object.freeze({
    badge: 'E3 · OMNIBUS',
    module: 'PhysProof.Validation.QuantumInfo.PeresMerminContextualityTest',
    decl: 'kirchmair2009_pm_singlet_refutes_nchv & kirchmair2009_pm_min10_refutes_nchv',
    summary: 'Trapped Ca⁺ ions, Kirchmair et al., Nature 460, 494 (2009): singlet 5.46(4), minimum of 10 states 5.23(5); NCHV bound 4.',
  }),
  Object.freeze({
    badge: 'PP-0264 · CIC_0',
    module: 'PhysProof.Physics.Quantum.Contextuality.FarkasMagicCert',
    decl: 'farkas_convex_hull_impossibility_cic0 & farkas_magic_cic0_certificate',
    summary: 'axioms = ∅. Exact RoM from integer data: √2 for |H⟩, √3 for |T⟩, 11/5 for |CS⟩ over 60 vertices in 15 dimensions. Older separations at the rounded points |T⟩ (577/1000), |H⟩ (707/1000), control |0⟩. Separate: Peres-Mermin XOR parity, 5 Peano #verify closures.',
  }),
]);

/* ---------- Lazy DOM & Wasm helpers ---------- */

function ensureMagicCss() {
  if (typeof document === 'undefined' || document.getElementById('lab-magic-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lab-magic-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_magic.css');
  document.head.appendChild(link);
}

function el(tag, cls = '', text = null) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== null && text !== undefined) n.textContent = String(text);
  return n;
}

/** Marks a node for its rollover. */
function tip(node, key) {
  node.dataset.tipKey = `magic.${key}`;
  return node;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs = {}, text = null) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) n.setAttribute(k, String(v));
  }
  if (text !== null && text !== undefined) n.textContent = String(text);
  return n;
}

function bytesToHex(u8) {
  let out = '';
  for (let i = 0; i < u8.length; i++) out += u8[i].toString(16).padStart(2, '0');
  return out;
}

let noetheronInstPromise = null;
function loadNoetheronWasm() {
  if (!noetheronInstPromise) {
    noetheronInstPromise = fetch(assetUrl('/noetheron.wasm'), { credentials: 'same-origin' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status} fetching /noetheron.wasm`);
        return r.arrayBuffer();
      })
      .then((buf) => WebAssembly.instantiate(buf, {}))
      .then(({ instance }) => instance)
      .catch((err) => { noetheronInstPromise = null; throw err; });
  }
  return noetheronInstPromise;
}

async function fetchMagicManifest() {
  for (const url of ['/lab-magic.json', '/data/lab-magic.json']) {
    try {
      const res = await fetch(assetUrl(url), { credentials: 'same-origin' });
      if (res.ok) {
        const doc = await res.json();
        if (doc?.schema === 'physproof-magic-farkas-cert/v1' && doc.certificates?.length) return { ok: true, url, data: doc };
      }
    } catch (_) {}
  }
  return { ok: false, url: null, data: null };
}

/** The axioms that these certificates list, or a dash if one of them has no list. */
const axiomsOf = (certs) =>
  certs.length && certs.every((c) => Array.isArray(c.axioms)) ? [...new Set(certs.flatMap((c) => c.axioms))].join(', ') || 'EMPTY' : MISSING;

/** What a certificate proves: the exact value, one of its two bounds, or only the bound of a nearby or smaller problem. */
export function provedBy(cert) {
  if (cert.full_rom_exact_proved === true) return { exact: true, short: 'proved: RoM exact', long: 'this exact value' };
  const value = cert.full_rom_exact_label ?? MISSING;
  if (cert.kind === 'rom_lower_bound') return { exact: false, short: `proved: RoM ≥ ${value}`, long: `RoM >= ${value}; magic_3q_ccz_rom_attained proves the other half` };
  if (cert.kind === 'rom_attained') return { exact: false, short: `proved: RoM ≤ ${value}`, long: `RoM <= ${value}; magic_3q_ccz_rom_lower proves the other half` };
  const bound = fig(cert.spec_summary?.rom_lower_bound, fixed(4));
  return { exact: false, short: `proved: RoM ≥ ${bound}, not the exact value`, long: `RoM >= ${bound} for the projected state; this certificate does not prove the exact value` };
}

/** How many of the damaged certificates were rejected, or a dash if the manifest has none. */
const rejectedOf = (mutants) => (mutants?.length ? `${mutants.filter((m) => m.rejected === true).length}/${mutants.length}` : MISSING);

/* ---------- 3D Canvas Renderer (Bloch Sphere + Stabilizer Octahedron + Farkas Plane) ---------- */

const OCT_EDGES = [
  [0, 2], [0, 3], [0, 4], [0, 5],
  [1, 2], [1, 3], [1, 4], [1, 5],
  [2, 4], [2, 5], [3, 4], [3, 5],
];

function rotPoint([x, y, z], yaw, pitch) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  // Rotate around Z (yaw), then around X (pitch); map Z to screen up
  const x1 = x * cy - y * sy;
  const y1 = x * sy + y * cy;
  const z1 = z;
  const y2 = y1 * cp - z1 * sp;
  const z2 = y1 * sp + z1 * cp;
  return [x1, y2, z2];
}

// Draws only after an input, never on its own, so prefers-reduced-motion needs no case of its own.
function drawBlochScene(canvas, stateEval, yaw, pitch) {
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(240, Math.round(rect.width || 420));
  const cssH = Math.max(220, Math.round(rect.height || 320));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.save();
  ctx.scale(dpr, dpr);

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, cssW, cssH);

  const tokens = getComputedStyle(canvas);
  const [magic, edge, amber] = ['--pillar', '--pure', '--sorry'].map((name) => tokens.getPropertyValue(name).trim());

  const cx = cssW / 2;
  const cy = cssH / 2 + 4;
  const R = Math.min(cssW, cssH) * 0.4;
  const proj = (pt) => {
    const [rx, depth, up] = rotPoint(pt, yaw, pitch);
    const persp = 3.6 / (3.6 - depth * 0.55);
    return { x: cx + rx * R * persp, y: cy - up * R * persp, z: depth };
  };

  // Outer Bloch sphere silhouette + equator + meridians
  ctx.strokeStyle = 'rgba(130, 165, 210, 0.24)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.stroke();

  const drawCircle = (fn, stroke) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const p = proj(fn(a));
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  };
  drawCircle((a) => [Math.cos(a), Math.sin(a), 0], 'rgba(120, 155, 195, 0.22)');
  drawCircle((a) => [Math.cos(a), 0, Math.sin(a)], 'rgba(120, 155, 195, 0.14)');
  drawCircle((a) => [0, Math.cos(a), Math.sin(a)], 'rgba(120, 155, 195, 0.14)');

  // Stabilizer octahedron 8 triangular faces (painter-sorted back-to-front)
  const octPts = STAB1_VERTICES.map((s) => proj(s.v));
  const faces = [];
  for (const sx of [1, -1]) {
    for (const sy of [1, -1]) {
      for (const sz of [1, -1]) {
        const ix = sx > 0 ? 0 : 1;
        const iy = sy > 0 ? 2 : 3;
        const iz = sz > 0 ? 4 : 5;
        const isActiveFacet =
          stateEval.isMagic &&
          stateEval.dualY[0] === sx &&
          stateEval.dualY[1] === sy &&
          stateEval.dualY[2] === sz;
        const depth = (octPts[ix].z + octPts[iy].z + octPts[iz].z) / 3;
        faces.push({ pts: [octPts[ix], octPts[iy], octPts[iz]], depth, isActiveFacet });
      }
    }
  }
  faces.sort((a, b) => a.depth - b.depth);
  for (const f of faces) {
    ctx.beginPath();
    ctx.moveTo(f.pts[0].x, f.pts[0].y);
    ctx.lineTo(f.pts[1].x, f.pts[1].y);
    ctx.lineTo(f.pts[2].x, f.pts[2].y);
    ctx.closePath();
    ctx.fillStyle = f.isActiveFacet
      ? 'rgba(192, 132, 252, 0.28)'
      : 'rgba(54, 211, 153, 0.08)';
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(54, 211, 153, 0.62)';
  ctx.lineWidth = 1.25;
  for (const [i, j] of OCT_EDGES) {
    ctx.beginPath();
    ctx.moveTo(octPts[i].x, octPts[i].y);
    ctx.lineTo(octPts[j].x, octPts[j].y);
    ctx.stroke();
  }

  const axes = [
    { a: [-1.14, 0, 0], b: [1.14, 0, 0], lbl: '+X |+⟩' },
    { a: [0, -1.14, 0], b: [0, 1.14, 0], lbl: '+Y |+i⟩' },
    { a: [0, 0, -1.14], b: [0, 0, 1.14], lbl: '+Z |0⟩' },
  ];
  ctx.font = '12px "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, monospace';
  for (const ax of axes) {
    const p0 = proj(ax.a);
    const p1 = proj(ax.b);
    ctx.strokeStyle = 'rgba(170, 195, 225, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(185, 205, 230, 0.78)';
    // Outwards from the ball, and on the side where the state vector is not.
    const left = Math.abs(p1.x - p0.x) < 8 ? proj(stateEval.r).x >= p1.x : p1.x < p0.x;
    ctx.textAlign = left ? 'right' : 'left';
    ctx.fillText(ax.lbl, p1.x + (left ? -6 : 6), p1.y + 4);
    ctx.textAlign = 'left';
  }

  for (let i = 0; i < octPts.length; i++) {
    const p = octPts[i];
    ctx.fillStyle = edge;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Active Farkas separating plane outline when state is magic
  if (stateEval.isMagic) {
    const [sx, sy, sz] = stateEval.dualY;
    const pX = proj([sx, 0, 0]);
    const pY = proj([0, sy, 0]);
    const pZ = proj([0, 0, sz]);
    ctx.strokeStyle = magic;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(pX.x, pX.y);
    ctx.lineTo(pY.x, pY.y);
    ctx.lineTo(pZ.x, pZ.y);
    ctx.closePath();
    ctx.stroke();
  }

  const pO = proj([0, 0, 0]);
  const pR = proj(stateEval.r);
  const stateColor = stateEval.isMagic ? magic : stateEval.isBoundary ? amber : edge;
  ctx.strokeStyle = stateColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(pO.x, pO.y);
  ctx.lineTo(pR.x, pR.y);
  ctx.stroke();

  ctx.fillStyle = stateEval.isMagic ? 'rgba(192, 132, 252, 0.25)' : 'rgba(54, 211, 153, 0.22)';
  ctx.beginPath();
  ctx.arc(pR.x, pR.y, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = stateColor;
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(pR.x, pR.y, 5.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(210, 224, 240, 0.85)';
  ctx.font = '12px "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `‖r‖₁ = ${stateEval.l1.toFixed(4)} · RoM = ${stateEval.rom.toFixed(4)} · y = (${stateEval.dualY.join(',')})`,
    10,
    cssH - 10
  );
  ctx.restore();
}

/* ---------- Main Lazy Panel Mount ---------- */

export async function mountMagicLabPanel(containerEl, opts = {}) {
  ensureMagicCss();
  const { onOpenSource } = opts || {};
  containerEl.replaceChildren();

  const root = el('div', 'mg-root');
  containerEl.appendChild(root);

  let stateSph = blochToSpherical(BLOCH_PRESETS[0].r); // start at |T> magic state
  let yaw = 0.62;
  let pitch = 0.42;
  let dragMode = 'state'; // 'state' | 'orbit'
  let paused = false;
  let rafId = 0;

  let pmGrid = [
    [1, 1, 1],
    [1, 1, 1],
    [1, 1, 1],
  ];
  let pmMode = 'classical'; // 'classical' | 'quantum' | 'conflict'

  let wignerState = 'strange';
  let wignerStabLineId = 0;
  let wignerSympIdx = 0;
  let wignerDepol = 0;

  let manifestState = { ok: false, url: null, data: null };
  let selectedCertId = 'magic_1q_t';
  let breakFarkasTamper = false;
  let verifying = false;

  /* ===== SECTION 1: 3D BLOCH SPHERE & STABILIZER OCTAHEDRON ===== */
  const cBloch = el('section', 'pn mg-card');
  const hBloch = el('div', 'mg-head');
  hBloch.append(
    tip(el('h3', 'mg-title', '1 · BLOCH BALL, STABILIZER OCTAHEDRON, FARKAS FACET'), 'bloch')
  );

  const blochLaw = tip(el('p', 'fx-t', 'STAB₁ = conv{±X, ±Y, ±Z} = {r : ‖r‖₁ ≤ 1} · RoM(ρ) = max(1, ‖r‖₁) · r ∉ STAB₁ ⇔ ∃ y ∈ {±1}³: y·v ≤ 1 ∀ v, y·r > 1'), 'octahedron');
  const presetRow = el('div', 'mg-row');
  const presetBtns = new Map();
  for (const p of BLOCH_PRESETS) {
    const b = el('button', 'btn btn-xs mg-chip', p.label);
    b.type = 'button';
    b.addEventListener('click', () => {
      stateSph = blochToSpherical(p.r);
      syncSlidersFromSph();
      updateBlochUI();
    });
    presetBtns.set(p.id, b);
    presetRow.appendChild(b);
  }

  const dragModeBtn = el('button', 'btn btn-xs', 'DRAG MODE: MOVE STATE');
  tip(dragModeBtn, 'drag').type = 'button';
  dragModeBtn.addEventListener('click', () => {
    dragMode = dragMode === 'state' ? 'orbit' : 'state';
    dragModeBtn.textContent = dragMode === 'state' ? 'DRAG MODE: MOVE STATE' : 'DRAG MODE: ORBIT 3D VIEW';
  });
  presetRow.appendChild(dragModeBtn);

  const blochStage = el('div', 'mg-bloch-stage');
  const canvasWrap = el('div', 'mg-canvas-wrap');
  const blochCanvas = el('canvas', 'mg-bloch');
  blochCanvas.setAttribute('aria-label', 'Interactive 3D Bloch sphere and stabilizer octahedron');
  canvasWrap.append(blochCanvas);

  const blochSide = el('div', 'mg-bloch-side');
  const statusBox = el('div', 'mg-status is-magic');
  const statusHead = el('div', 'mg-status-h', '');
  const statusDetail = el('div', 'mg-note', '');
  statusBox.append(statusHead, statusDetail);

  const metricsGrid = el('div', 'kv-t');
  const mkMetric = (k, key) => {
    const vv = el('span', 'mg-metric-v', MISSING);
    metricsGrid.append(tip(el('span', '', k), key), vv);
    return vv;
  };
  const mBlochVec = mkMetric('r = (⟨X⟩, ⟨Y⟩, ⟨Z⟩)', 'vector');
  const mL1Norm = mkMetric('‖r‖₁', 'l1');
  const mRom = mkMetric('RoM', 'rom');
  const mFacetNeg = mkMetric('max(0, (‖r‖₁ − 1)/2)', 'negativity');
  const mFarkasY = mkMetric('y', 'dual');
  const mMargin = mkMetric('y·r − 1', 'margin');

  const slidersBox = el('div', 'mg-sliders');
  const mkSlider = (label, min, max, step, initVal, onInput, parent = slidersBox) => {
    const wrap = el('label', 'mg-range');
    const top = el('div', 'mg-range-top');
    const lbl = el('span', '', label);
    const out = el('span', '', String(initVal));
    top.append(lbl, out);
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.setAttribute('aria-label', { 'θ': 'Polar angle theta', 'φ': 'Azimuth phi', '‖r‖₂': 'Bloch vector length' }[label] ?? label);
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(initVal);
    inp.addEventListener('input', () => onInput(Number(inp.value)));
    wrap.append(top, inp);
    parent.appendChild(wrap);
    return { inp, out };
  };
  const slTheta = mkSlider('θ', 0, 180, 0.5, stateSph.thetaDeg.toFixed(1), (v) => {
    stateSph.thetaDeg = v;
    updateBlochUI();
  });
  const slPhi = mkSlider('φ', 0, 360, 1, stateSph.phiDeg.toFixed(0), (v) => {
    stateSph.phiDeg = v;
    updateBlochUI();
  });
  const slRad = mkSlider('‖r‖₂', 0, 1, 0.01, stateSph.radius.toFixed(2), (v) => {
    stateSph.radius = v;
    updateBlochUI();
  });

  function syncSlidersFromSph() {
    slTheta.inp.value = String(stateSph.thetaDeg);
    slPhi.inp.value = String(stateSph.phiDeg);
    slRad.inp.value = String(stateSph.radius);
  }

  blochSide.append(statusBox, metricsGrid, slidersBox);
  blochStage.append(canvasWrap, blochSide);
  cBloch.append(hBloch, blochLaw, presetRow, blochStage);

  function scheduleDraw() {
    if (paused || typeof document === 'undefined' || document.hidden) return;
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = 0;
      if (paused || document.hidden) return;
      const ev = evaluateBlochMagic(sphericalToBloch(stateSph.thetaDeg, stateSph.phiDeg, stateSph.radius));
      drawBlochScene(blochCanvas, ev, yaw, pitch);
    });
  }

  function updateBlochUI() {
    const r = sphericalToBloch(stateSph.thetaDeg, stateSph.phiDeg, stateSph.radius);
    const ev = evaluateBlochMagic(r);
    slTheta.out.textContent = `${stateSph.thetaDeg.toFixed(1)}°`;
    slPhi.out.textContent = `${stateSph.phiDeg.toFixed(0)}°`;
    slRad.out.textContent = stateSph.radius.toFixed(2);

    statusBox.className = `mg-status${ev.isMagic ? ' is-magic' : ev.isBoundary ? ' is-boundary' : ''}`;
    statusHead.textContent = ev.isMagic
      ? 'r ∉ STAB₁ · y separates'
      : ev.isBoundary
        ? 'r ∈ ∂STAB₁ · ‖r‖₁ = 1'
        : 'r ∈ STAB₁';
    statusDetail.textContent = ev.isMagic
      ? `y = (${ev.dualY.join(', ')}): max y·v = 1 over 6 vertices, y·r = ${ev.dualDot.toFixed(4)} > 1, ${ev.rationalSeparated ? `on the grid ${ev.rationalDot}/1000 > 1` : `too close to the facet for the 1/1000 grid (${ev.rationalDot}/1000)`}`
      : `‖r‖₁ = ${ev.l1.toFixed(4)} ≤ 1: no separating y`;

    mBlochVec.textContent = `(${ev.r[0].toFixed(3)}, ${ev.r[1].toFixed(3)}, ${ev.r[2].toFixed(3)})`;
    mL1Norm.textContent = ev.l1.toFixed(4);
    mL1Norm.className = `mg-metric-v${ev.isMagic ? ' is-magic' : ' is-stab'}`;
    mRom.textContent = ev.rom.toFixed(4);
    mRom.className = `mg-metric-v${ev.isMagic ? ' is-magic' : ' is-stab'}`;
    mFacetNeg.textContent = ev.facetNegativity.toFixed(4);
    mFarkasY.textContent = `(${ev.dualY.join(', ')})`;
    mMargin.textContent = `${ev.margin >= 0 ? '+' : ''}${ev.margin.toFixed(4)}`;
    mMargin.className = `mg-metric-v${ev.isMagic ? ' is-magic' : ' is-stab'}`;

    for (const p of BLOCH_PRESETS) {
      const dist = Math.hypot(p.r[0] - ev.r[0], p.r[1] - ev.r[1], p.r[2] - ev.r[2]);
      presetBtns.get(p.id)?.classList.toggle('active', dist < 0.02);
    }
    scheduleDraw();
  }

  let dragActive = false;
  let lastX = 0;
  let lastY = 0;
  const onPointerDown = (e) => {
    dragActive = true;
    lastX = e.clientX;
    lastY = e.clientY;
    blochCanvas.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!dragActive) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (dragMode === 'orbit') {
      yaw += dx * 0.012;
      pitch = Math.max(-1.35, Math.min(1.35, pitch + dy * 0.012));
      scheduleDraw();
    } else {
      stateSph.phiDeg = (stateSph.phiDeg + dx * 0.8 + 360) % 360;
      stateSph.thetaDeg = Math.max(0, Math.min(180, stateSph.thetaDeg + dy * 0.6));
      if (stateSph.radius < 0.05) stateSph.radius = 1;
      syncSlidersFromSph();
      updateBlochUI();
    }
  };
  const onPointerUp = () => {
    dragActive = false;
  };
  blochCanvas.addEventListener('pointerdown', onPointerDown);
  blochCanvas.addEventListener('pointermove', onPointerMove);
  blochCanvas.addEventListener('pointerup', onPointerUp);
  blochCanvas.addEventListener('pointercancel', onPointerUp);

  /* ===== SECTION 2: LIVE DUAL-KERNEL PURE-CIC_0 FARKAS WASM VERIFIER ===== */
  const cVerify = el('section', 'pn mg-card');
  const hVerify = el('div', 'mg-head');
  const authorityBadge = el('span', 'mg-badge', 'LOADING...');
  hVerify.append(
    tip(el('h3', 'mg-title', '2 · CIC₀ FARKAS CERTIFICATES: nanoda_lib (kernel.wasm) ∧ noetheron-core-bdag (noetheron.wasm)'), 'certs'),
    authorityBadge
  );
  const verifyIntro = tip(el('p', 'fx-t', 'PASS ⇔ proves_target ∧ axioms = ∅ ∧ changed_builtins = [] ∧ rc = 0 ∧ flags = 0'), 'pass');

  const certGrid = el('div', 'mg-cert-grid');
  const dualityBar = el('div', 'mg-duality-bar');
  const certActions = el('div', 'mg-row');
  const btnVerifyKernel = el('button', 'btn btn-verify', 'VERIFY KERNEL (WASM)');
  btnVerifyKernel.type = 'button';
  btnVerifyKernel.id = 'lab-magic-verify-btn';
  const btnTamperToggle = el('button', 'btn btn-xs mg-chip is-tamper', 'BREAK FARKAS DUAL: OFF');
  btnTamperToggle.type = 'button';
  btnTamperToggle.id = 'lab-magic-tamper-btn';
  const verifyStatusBadge = el('span', 'mg-badge', 'IDLE');
  tip(btnVerifyKernel, 'verify');
  tip(btnTamperToggle, 'tamper');
  certActions.append(btnVerifyKernel, btnTamperToggle, verifyStatusBadge);

  const verifyConsole = el(
    'pre',
    'mg-console',
    'Loading /lab-magic.json certificate manifest...'
  );
  cVerify.append(hVerify, verifyIntro, certGrid, dualityBar, certActions, verifyConsole);

  function getSelectedCert() {
    const certs = manifestState.data?.certificates || [];
    return certs.find((c) => c.id === selectedCertId) || certs[0] || null;
  }

  function renderDualityBar() {
    dualityBar.replaceChildren();
    const pd = manifestState.ok ? manifestState.data?.primal_dual_cs_2q : null;
    if (!pd) {
      dualityBar.className = 'mg-duality-bar';
      dualityBar.appendChild(el('span', 'mg-note', 'primal, dual: —'));
      return;
    }
    const targetId = pd.cert_id || 'magic_2q_cs_exact_rom';
    const isCs = selectedCertId === targetId || selectedCertId === pd.projected_cert_id;
    dualityBar.className = `mg-duality-bar${isCs ? ' is-active' : ''}`;
    const badge = el(
      'span',
      `mg-badge ${isCs ? 'is-pass' : 'is-magic'}`,
      `PRIMAL = DUAL · GAP ${plain(pd.duality_gap)}`
    );
    const summaryText = isCs
      ? `RoM(|CS>) = ${pd.rom_exact_label ?? MISSING} = ${pd.primal_l1_label ?? MISSING} (${plain(pd.full_vertices)} verts -> ${plain(pd.support_vertices)}-vertex primal ${pd.weights_formula ?? MISSING}; affine dual y0=${plain(pd.dual_y0)}, B=${plain(pd.dual_bound_abs)} · ${pd.strong_duality_decl ?? pd.lean_thm ?? MISSING})`
      : `2q |CS> exact optimum: RoM = ${pd.rom_exact_label ?? MISSING} = ${pd.primal_l1_label ?? MISSING} · ${plain(pd.support_vertices)}-vertex primal (${pd.weights_formula ?? MISSING}) over ${plain(pd.full_vertices)} stabilizer vertices`;
    const body = el('span', 'mg-duality-text', summaryText);
    dualityBar.append(badge, body);
    if (!isCs) {
      const btnCs = el('button', 'btn btn-xs mg-chip', 'SELECT |CS> EXACT');
      btnCs.type = 'button';
      btnCs.addEventListener('click', () => {
        selectedCertId = targetId;
        renderCertCards();
      });
      dualityBar.appendChild(btnCs);
    }
  }

  function renderCertCards() {
    const axioms = axiomsOf(manifestState.data?.certificates ?? []);
    const authority = manifestState.data?.kernel_authority;
    authorityBadge.className = `mg-badge${axioms === 'EMPTY' && authority === 0 ? ' is-pass' : ''}`;
    authorityBadge.textContent = `AXIOMS = ${axioms} · KERNEL AUTHORITY = ${plain(authority)} OFF-KERNEL`;
    certGrid.replaceChildren();
    if (!manifestState.ok) {
      const msg = el('div', 'mg-note is-err', 'Could not read /lab-magic.json — certificate telemetry is unavailable until the manifest loads.');
      certGrid.appendChild(msg);
      renderDualityBar();
      return;
    }
    for (const cert of manifestState.data.certificates) {
      const btn = el('button', `mg-cert-card${cert.id === selectedCertId ? ' active' : ''}`);
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(cert.id === selectedCertId));
      const provedHere = provedBy(cert).short;
      const detailLine = Number.isFinite(cert.primal_support_vertices)
        ? `CIC_0 full ${plain(cert.full_dim)} dim: ${[cert.kind !== 'rom_attained' && `${plain(cert.full_vertex_count)}v dual`, cert.kind !== 'rom_lower_bound' && `${plain(cert.primal_support_vertices)}v primal`].filter(Boolean).join(' + ')} · ${plain(cert.axioms?.length)} axioms`
        : `CIC_0 proj: ${plain(cert.projected_vertex_count)} verts · ${plain(cert.kernel_decls)} decls · ${plain(cert.axioms?.length)} axioms`;
      btn.append(
        el('div', 'mg-cert-card-h', `${cert.state_symbol ?? MISSING} · ${cert.qudit_dim === 3 ? '1 qutrit' : `${plain(cert.n_qubits)}q`} (${plain(cert.full_vertex_count)} verts)`),
        el('div', 'mg-cert-card-m', `RoM = ${cert.full_rom_exact_label ?? MISSING} (${fig(cert.full_rom_exact_value, fixed(4))})`),
        el('div', 'mg-cert-card-m', provedHere),
        el('div', 'mg-cert-card-m', detailLine)
      );
      btn.addEventListener('click', () => {
        selectedCertId = cert.id;
        renderCertCards();
        if (cert.id === 'magic_1q_t') {
          stateSph = blochToSpherical(BLOCH_PRESETS[0].r);
          syncSlidersFromSph();
          updateBlochUI();
        } else if (cert.id === 'magic_1q_h') {
          stateSph = blochToSpherical(BLOCH_PRESETS[1].r);
          syncSlidersFromSph();
          updateBlochUI();
        }
      });
      certGrid.appendChild(btn);
    }
    renderDualityBar();
  }

  btnTamperToggle.addEventListener('click', () => {
    breakFarkasTamper = !breakFarkasTamper;
    btnTamperToggle.classList.toggle('active', breakFarkasTamper);
    btnTamperToggle.textContent = breakFarkasTamper ? 'BREAK FARKAS DUAL: ON (TAMPER MUTANT)' : 'BREAK FARKAS DUAL: OFF';
  });

  btnVerifyKernel.addEventListener('click', async () => {
    if (verifying) return;
    const cert = getSelectedCert();
    if (!cert) {
      verifyConsole.className = 'mg-console is-fail';
      verifyConsole.textContent = 'FAIL-CLOSED: /lab-magic.json is not loaded; cannot verify an unreferenced certificate.';
      return;
    }
    verifying = true;
    btnVerifyKernel.disabled = true;
    verifyStatusBadge.className = 'mg-badge';
    verifyStatusBadge.textContent = 'VERIFYING IN WASM...';
    verifyConsole.className = 'mg-console';
    // Tamper mode always checks this one damaged file, whichever certificate is selected.
    const tamperFile = manifestState.data.tamper_bdag_filename || 'magic_1q_t_tamper.bdag';
    verifyConsole.textContent = `[1/2] Fetching ${breakFarkasTamper ? tamperFile : `${cert.ndjson_gz_filename} & ${cert.bdag_filename}`}...`;

    try {
      const { verifyProofInSharedWorker } = await import(assetUrl('./kernel_ui.js'));
      const lines = [];
      if (breakFarkasTamper) {
        lines.push(`CERTIFICATE : damaged copy of ${tamperFile.replace('_tamper.bdag', '')}; the selected ${cert.id} is not checked in this mode`);
      } else {
        const proved = provedBy(cert);
        lines.push(`CERTIFICATE : ${cert.id} (${cert.decl})`);
        lines.push(`POLYTOPE    : ${cert.qudit_dim === 3 ? '1-qutrit' : `${plain(cert.n_qubits)}-qubit`} stabilizer hull (${plain(cert.full_vertex_count)} exact vertices -> ${plain(cert.projected_vertex_count)} support-projected vertices)`);
        lines.push(`EXACT RoM   : ${cert.full_rom_exact_label ?? MISSING} (${fig(cert.full_rom_exact_value, fixed(4))})${proved.exact ? '' : ' · from the manifest, NOT proved by this certificate'}`);
        lines.push(`PROVED HERE : ${proved.long}`);
      }

      if (breakFarkasTamper) {
        // Tamper mode: run real noetheron.wasm against the corrupted .bdag fixture. The |0> line is text from the manifest.
        const [inst, bdagBuf] = await Promise.all([
          loadNoetheronWasm(),
          fetch(assetUrl(`/data/${tamperFile}`), { credentials: 'same-origin' }).then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status} fetching /data/${tamperFile}`);
            return r.arrayBuffer();
          }),
        ]);
        const ex = inst.exports;
        const mem = new Uint8Array(ex.memory.buffer);
        const bytes = new Uint8Array(bdagBuf);
        const inPtr = ex.noetheron_input_ptr();
        mem.set(bytes, inPtr);
        const t0 = performance.now();
        const rc = ex.noetheron_verify_bdag(bytes.length, 0);
        const dt = performance.now() - t0;
        const rejected = rc !== 0;
        lines.push('');
        lines.push(`[TAMPER MUTANT ACTIVE] Corrupted payload /data/${tamperFile} (${bytes.length} B)`);
        lines.push(`  noetheron.wasm : rc=${rc} (${dt.toFixed(2)} ms) -> ${rejected ? 'REJECTED FAIL-CLOSED (EXPECTED!)' : 'UNEXPECTED ACCEPT'}`);
        const stabilizer = manifestState.data.tamper_mutants?.find((m) => m.id === 'mutant_stabilizer_target');
        lines.push(`  stabilizer |0> : ${stabilizer?.description ? `${stabilizer.description} (recorded in the manifest, not run here)` : 'not in the manifest'}`);
        verifyConsole.textContent = lines.join('\n');
        verifyConsole.className = 'mg-console is-fail';
        verifyStatusBadge.className = 'mg-badge is-fail';
        verifyStatusBadge.textContent = rejected ? `MUTANT REJECTED (rc=${rc})` : 'MUTANT ERROR';
      } else {
        // Valid mode: run BOTH real nanoda_lib kernel.wasm Web Worker AND real noetheron.wasm!
        const [kRes, inst, bdagBuf] = await Promise.all([
          verifyProofInSharedWorker({
            key: `magic_${cert.id}`,
            url: assetUrl(`/data/${cert.ndjson_gz_filename}`),
            decl: cert.decl,
          }),
          loadNoetheronWasm(),
          fetch(assetUrl(`/data/${cert.bdag_filename}`), { credentials: 'same-origin' }).then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status} fetching /data/${cert.bdag_filename}`);
            return r.arrayBuffer();
          }),
        ]);
        const ex = inst.exports;
        const mem = new Uint8Array(ex.memory.buffer);
        const bytes = new Uint8Array(bdagBuf);
        const inPtr = ex.noetheron_input_ptr();
        const digPtr = ex.noetheron_digest_ptr();
        mem.set(bytes, inPtr);
        const t0 = performance.now();
        const rc = ex.noetheron_verify_bdag(bytes.length, 0);
        const nMs = performance.now() - t0;
        const flags = ex.noetheron_last_flags?.();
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
        lines.push(`[2] noetheron, file check only       : ${noethOk ? 'ACCEPT' : 'REJECT'} (rc=${rc}, flags=${plain(flags)}) · ${nMs.toFixed(2)} ms · ${bytes.length} B · H_sig=${hSig}...`);
        lines.push(`MUTANT GATE                          : ${rejectedOf(manifestState.data.tamper_mutants)} tamper mutants killed fail-closed (recorded in the manifest, not run here)`);
        verifyConsole.textContent = lines.join('\n');
        verifyConsole.className = `mg-console ${allPass ? 'is-pass' : 'is-fail'}`;
        verifyStatusBadge.className = `mg-badge ${allPass ? 'is-pass' : 'is-fail'}`;
        verifyStatusBadge.textContent = allPass
          ? `PROOF AND FILE PASS (${fig(kRes.ms, fixed(0, ' ms'))} + ${nMs.toFixed(1)} ms)`
          : 'VERIFICATION FAILED';
      }
    } catch (err) {
      verifyConsole.className = 'mg-console is-fail';
      verifyConsole.textContent = `WASM VERIFY ERROR: ${err?.message || err}`;
      verifyStatusBadge.className = 'mg-badge is-fail';
      verifyStatusBadge.textContent = 'ERROR';
    } finally {
      verifying = false;
      btnVerifyKernel.disabled = false;
    }
  });

  /* ===== SECTION 3 & 4 DUO: PERES-MERMIN MAGIC SQUARE + QUTRIT DISCRETE WIGNER ===== */
  const duo = el('div', 'mg-duo');

  // 3. Peres-Mermin 3x3 Magic Square
  const cPm = el('section', 'pn mg-card');
  const hPm = el('div', 'mg-head');
  hPm.append(
    tip(el('h3', 'mg-title', '3 · PERES-MERMIN SQUARE, 2 QUBITS'), 'peres')
  );
  const pmControls = el('div', 'mg-row');
  const btnPmClassical = el('button', 'btn btn-xs mg-chip active', 'NCHV, v = ±1 PER CELL');
  const btnPmQuantum = el('button', 'btn btn-xs mg-chip', 'PAULI OPERATORS');
  const btnPmBreak = el('button', 'btn btn-xs mg-chip is-tamper', 'PARITY OBSTRUCTION');
  for (const b of [btnPmClassical, btnPmQuantum, btnPmBreak]) b.type = 'button';
  pmControls.append(btnPmClassical, btnPmQuantum, btnPmBreak);

  const pmGridEl = el('div', 'mg-pm-grid');
  const pmGaugeWrap = el('div', 'mg-pm-gauge-wrap');
  const pmReadout = el('div', 'mg-note', '');
  tip(btnPmClassical, 'nchv');
  tip(btnPmQuantum, 'quantum');
  tip(btnPmBreak, 'parity');
  cPm.append(hPm, tip(el('p', 'fx-t', 'W = ΣR + C₀ + C₁ − C₂ · NCHV: W ≤ 4 · quantum: W = 6·I ∀ ρ'), 'witness'), pmControls, pmGridEl, pmGaugeWrap, pmReadout);

  function renderPeresMerminGauge(ev) {
    pmGaugeWrap.replaceChildren();
    const bench = manifestState.ok ? manifestState.data?.peres_mermin_e3_benchmarks : null;
    if (!bench) {
      pmGaugeWrap.appendChild(el('div', 'mg-note', 'trapped ions: —'));
      return;
    }
    const head = el('div', 'mg-pm-gauge-head');
    head.append(
      tip(el('span', 'lab-t', `⟨W⟩, TRAPPED IONS · ${bench.citation ?? MISSING}`), 'ions'),
      el('span', 'mg-badge is-pass', `NCHV ≤ ${plain(bench.nchv_bound)} · QUANTUM = ${plain(bench.quantum_ideal)}`)
    );
    pmGaugeWrap.appendChild(head);

    const meas = Array.isArray(bench.measurements) ? bench.measurements : [];
    const nchv = Number.isFinite(bench.nchv_bound) ? bench.nchv_bound : null;
    const qIdeal = Number.isFinite(bench.quantum_ideal) ? bench.quantum_ideal : null;
    const maxMeas = Math.max(
      0,
      ...meas.map((m) => (Number.isFinite(m?.value) ? m.value + (Number.isFinite(m?.uncertainty) ? m.uncertainty : 0) : 0))
    );
    if (nchv !== null || qIdeal !== null || maxMeas > 0) {
      const axisMax = Math.max(nchv ?? 0, qIdeal ?? 0, maxMeas, 1) * 1.06;
      const padL = 14;
      const W = Math.max(300, pmGaugeWrap.clientWidth || 420);
      const padR = W - 14;
      const xOf = (v) => padL + Math.max(0, Math.min(1, v / axisMax)) * (padR - padL);
      const svg = svgEl('svg', {
        class: 'mg-pm-svg',
        viewBox: `0 0 ${W} 104`,
        role: 'img',
        'aria-label': 'Peres-Mermin empirical trapped-ion measurements versus NCHV bound and quantum ideal',
      });
      svg.appendChild(svgEl('rect', { class: 'mg-svg-track', x: padL, y: 38, width: padR - padL, height: 10, rx: 2 }));
      const tick = Math.ceil(axisMax / 8);
      for (let v = 0; v <= axisMax; v += tick) svg.appendChild(svgEl('text', { class: 'mg-svg-lbl', x: xOf(v).toFixed(1), y: 99, 'text-anchor': 'middle' }, String(v)));
      svg.appendChild(svgEl('text', { class: 'mg-svg-lbl', x: padL, y: 13 }, '⟨W⟩'));
      if (nchv !== null) {
        const xn = xOf(nchv);
        svg.appendChild(svgEl('rect', { class: 'mg-svg-nchv-zone', x: padL, y: 38, width: Math.max(0, xn - padL), height: 10, rx: 2 }));
        svg.appendChild(svgEl('line', { class: 'mg-svg-nchv-line', x1: xn.toFixed(1), y1: 18, x2: xn.toFixed(1), y2: 72 }));
        svg.appendChild(svgEl('text', { class: 'mg-svg-lbl is-nchv', x: xn.toFixed(1), y: 13, 'text-anchor': 'middle' }, `NCHV ${plain(bench.nchv_bound)}`));
      }
      if (qIdeal !== null) {
        const xq = xOf(qIdeal);
        svg.appendChild(svgEl('line', { class: 'mg-svg-q-line', x1: xq.toFixed(1), y1: 18, x2: xq.toFixed(1), y2: 72 }));
        svg.appendChild(svgEl('text', { class: 'mg-svg-lbl is-q', x: Math.min(padR - 4, xq).toFixed(1), y: 13, 'text-anchor': 'end' }, `Q ${plain(bench.quantum_ideal)}`));
        const liveScore = pmMode === 'quantum' ? qIdeal : Math.max(0, ev.score);
        const xl = xOf(liveScore);
        svg.appendChild(svgEl('polygon', {
          class: 'mg-svg-live',
          points: `${xl.toFixed(1)},74 ${(xl - 4.5).toFixed(1)},82 ${(xl + 4.5).toFixed(1)},82`,
        }));
      }
      meas.forEach((m, idx) => {
        if (!Number.isFinite(m?.value)) return;
        const unc = Number.isFinite(m?.uncertainty) ? m.uncertainty : 0;
        const yRow = 34 + idx * 18;
        const xLo = xOf(m.value - unc);
        const xHi = xOf(m.value + unc);
        const xMid = xOf(m.value);
        svg.appendChild(svgEl('line', { class: 'mg-svg-err', x1: xLo.toFixed(1), y1: yRow, x2: xHi.toFixed(1), y2: yRow }));
        svg.appendChild(svgEl('line', { class: 'mg-svg-err', x1: xLo.toFixed(1), y1: yRow - 4, x2: xLo.toFixed(1), y2: yRow + 4 }));
        svg.appendChild(svgEl('line', { class: 'mg-svg-err', x1: xHi.toFixed(1), y1: yRow - 4, x2: xHi.toFixed(1), y2: yRow + 4 }));
        svg.appendChild(svgEl('circle', { class: 'mg-svg-meas', cx: xMid.toFixed(1), cy: yRow, r: 4.2 }));
      });
      pmGaugeWrap.appendChild(svg);
    }

    const list = el('div', 'mg-pm-bench-list');
    for (const m of meas) {
      const row = el('div', 'mg-pm-bench-row');
      row.append(
        el('span', 'mg-pm-bench-lbl', m?.label ?? MISSING),
        el('span', 'mg-pm-bench-val', `${fig(m?.value, fixed(2))} ± ${fig(m?.uncertainty, fixed(2))}`),
        el('span', 'mg-pm-bench-sig', `${fig(m?.sigma_above_nchv, fixed(1, ' σ'))} above NCHV`)
      );
      list.appendChild(row);
    }
    pmGaugeWrap.appendChild(list);
  }

  function renderPeresMermin() {
    const ev = evaluatePeresMermin(pmGrid);
    btnPmClassical.classList.toggle('active', pmMode === 'classical');
    btnPmQuantum.classList.toggle('active', pmMode === 'quantum');
    btnPmBreak.classList.toggle('active', pmMode === 'conflict');
    pmGridEl.replaceChildren();

    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const val = pmGrid[r][c];
        const cls =
          pmMode === 'quantum'
            ? 'mg-pm-cell is-quantum'
            : `mg-pm-cell ${val > 0 ? 'is-pos' : 'is-neg'}`;
        const cell = el('button', cls);
        cell.type = 'button';
        cell.append(
          el('span', 'mg-pm-op', PM_PAULI_LABELS[r][c]),
          el('span', 'mg-pm-val', pmMode === 'quantum' ? '±1' : val > 0 ? 'v = +1' : 'v = −1')
        );
        cell.addEventListener('click', () => {
          pmMode = 'classical';
          pmGrid[r][c] = -pmGrid[r][c];
          renderPeresMermin();
        });
        pmGridEl.appendChild(cell);
      }
      const ok = pmMode === 'quantum' ? true : ev.rowOk[r];
      const rp = el('div', `mg-pm-prod ${ok ? 'is-ok' : 'is-conflict'}`);
      rp.append(
        el('span', '', `R${r} = +1`),
        el('span', '', pmMode === 'quantum' ? '+I OK' : `${ev.rowProds[r] > 0 ? '+1' : '-1'} ${ok ? 'OK' : 'FAIL'}`)
      );
      pmGridEl.appendChild(rp);
    }
    for (let c = 0; c < 3; c++) {
      const tgt = PM_COL_TARGETS[c] > 0 ? '+1' : '-1';
      const ok = pmMode === 'quantum' ? true : ev.colOk[c];
      const cp = el('div', `mg-pm-prod ${ok ? 'is-ok' : 'is-conflict'}`);
      cp.append(
        el('span', '', `C${c} = ${tgt}`),
        el('span', '', pmMode === 'quantum' ? `${c === 2 ? '-I' : '+I'} OK` : `${ev.colProds[c] > 0 ? '+1' : '-1'} ${ok ? 'OK' : 'CONFLICT'}`)
      );
      pmGridEl.appendChild(cp);
    }
    const corner = el('div', `mg-pm-prod ${pmMode === 'quantum' ? 'is-ok' : 'is-conflict'}`);
    corner.append(
      el('span', '', 'SCORE'),
      el('span', '', pmMode === 'quantum' ? '6 / 6' : `${ev.score} ≤ 4`)
    );
    pmGridEl.appendChild(corner);

    if (pmMode === 'quantum') {
      pmReadout.textContent = 'pmWitnessOp = 6·I: all 6 commuting contexts hold, for every 2-qubit state.';
    } else if (pmMode === 'conflict') {
      pmReadout.textContent = 'ΠR = Πv² = +1, ΠC = −1: product over all cells twice gives +1 = −1. At least one context fails ∀ v ∈ {±1}⁹.';
    } else {
      pmReadout.textContent = `${ev.satisfied}/6 contexts, W = ${ev.score} ≤ 4`;
    }
    renderPeresMerminGauge(ev);
  }

  btnPmClassical.addEventListener('click', () => {
    pmMode = 'classical';
    renderPeresMermin();
  });
  btnPmQuantum.addEventListener('click', () => {
    pmMode = 'quantum';
    renderPeresMermin();
  });
  btnPmBreak.addEventListener('click', () => {
    pmMode = 'conflict';
    pmGrid = [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ];
    renderPeresMermin();
  });

  // 4. Qutrit d=3 Discrete Wigner Function
  const cWig = el('section', 'pn mg-card');
  const hWig = el('div', 'mg-head');
  hWig.append(
    tip(el('h3', 'mg-title', '4 · QUTRIT WIGNER FUNCTION (GROSS), d = 3'), 'wigner')
  );
  const wigBtns = el('div', 'mg-row');
  const btnWigStrange = el('button', 'btn btn-xs mg-chip active', '|S⟩');
  const btnWigZero = el('button', 'btn btn-xs mg-chip', '|0⟩');
  const btnWigSymp = el('button', 'btn btn-xs', 'NEXT CLIFFORD ∈ SL(2, ℤ/3)');
  for (const b of [btnWigStrange, btnWigZero, btnWigSymp]) b.type = 'button';
  wigBtns.append(btnWigStrange, btnWigZero, btnWigSymp);

  const wigHudsonNote = el('div', 'mg-note', '');
  const wigStabStrip = el('div', 'mg-stab-strip');
  const wigGridEl = el('div', 'mg-wig-grid');
  const wigReadout = el('div', 'mg-note', '');
  tip(btnWigStrange, 'strange');
  tip(btnWigZero, 'stabilizer');
  tip(btnWigSymp, 'clifford');
  tip(wigHudsonNote, 'hudson');
  cWig.append(hWig, tip(el('p', 'fx-t', 'ΣW = 1 · neg(ρ) = Σ_{W<0} |W| · W ∘ M for M ∈ SL(2, ℤ/3) keeps neg'), 'wigneg'), wigBtns, wigHudsonNote, wigStabStrip, wigGridEl);
  const { out: wigMixOut } = mkSlider('depolarizing, ρ → (1 − p)·ρ + p·I/3', 0, 1, 0.05, '0.00', (v) => {
    wignerDepol = v;
    renderWigner();
  }, cWig);
  cWig.append(wigReadout);

  function getActiveQutritLine() {
    const lines = manifestState.ok ? manifestState.data?.qutrit_hudson_witness?.lines : null;
    if (!Array.isArray(lines) || !lines.length) return null;
    return lines.find((l) => l.id === wignerStabLineId) || lines[0] || null;
  }

  function renderWignerLines() {
    wigStabStrip.replaceChildren();
    const hw = manifestState.ok ? manifestState.data?.qutrit_hudson_witness : null;
    if (!hw) {
      wigHudsonNote.textContent = 'stabilizer lines: —';
      return;
    }
    wigHudsonNote.textContent = `${hw.lean_thm ?? MISSING}: W ≥ 0 ⇔ one of ${plain(hw.stabilizer_states)} stabilizer lines · |S⟩: W(0,0) = ${hw.strange_wigner_origin ?? MISSING}, RoM = ${plain(hw.strange_rom_value)}`;
    const lines = Array.isArray(hw.lines) ? hw.lines : [];
    for (const line of lines) {
      const active =
        (wignerState === 'stab' && wignerStabLineId === line.id) ||
        (wignerState === 'zero' && line.id === 0);
      const chip = el('button', `btn btn-xs mg-chip mg-stab-chip${active ? ' active' : ''}`, line.label ?? MISSING);
      chip.type = 'button';
      chip.addEventListener('click', () => {
        wignerState = 'stab';
        wignerStabLineId = line.id;
        renderWignerLines();
        renderWigner();
      });
      wigStabStrip.appendChild(chip);
    }
  }

  function renderWigner() {
    const activeLine = wignerState === 'stab' ? getActiveQutritLine() : null;
    const ev = evaluateQutritWigner(wignerState, wignerSympIdx, wignerDepol, activeLine?.coords);
    btnWigStrange.classList.toggle('active', wignerState === 'strange');
    btnWigZero.classList.toggle('active', wignerState === 'zero');
    wigMixOut.textContent = wignerDepol.toFixed(2);
    wigGridEl.replaceChildren(el('span', 'mg-wig-axis', 'q \\ p'), ...[0, 1, 2].map((p) => el('span', 'mg-wig-axis', `p = ${p}`)));
    for (const c of ev.cells) {
      if (c.p === 0) wigGridEl.append(el('span', 'mg-wig-axis', `q = ${c.q}`));
      const cls =
        c.val < -1e-6
          ? 'mg-wig-cell is-neg'
          : c.val > 0.25
            ? 'mg-wig-cell is-pos-hi'
            : c.val > 1e-6
              ? 'mg-wig-cell is-pos'
              : 'mg-wig-cell is-zero';
      const box = el('div', cls);
      box.append(el('span', 'mg-wig-val', c.val.toFixed(3)));
      wigGridEl.appendChild(box);
    }
    const stateDesc =
      wignerState === 'stab' && activeLine
        ? `line ${activeLine.label ?? MISSING} · `
        : '';
    wigReadout.textContent =
      `${stateDesc}M = ${ev.op.label}, det 1 mod 3 · ΣW = ${ev.sum.toFixed(3)} · neg = ${ev.negativity.toFixed(4)} · ‖W‖₁ = ${ev.l1.toFixed(4)} · wignerNegativity_stochastic_monotone`;
  }

  btnWigStrange.addEventListener('click', () => {
    wignerState = 'strange';
    renderWignerLines();
    renderWigner();
  });
  btnWigZero.addEventListener('click', () => {
    wignerState = 'zero';
    wignerStabLineId = 0;
    renderWignerLines();
    renderWigner();
  });
  btnWigSymp.addEventListener('click', () => {
    wignerSympIdx = (wignerSympIdx + 1) % QUTRIT_SYMPLECTIC_OPS.length;
    renderWigner();
  });
  duo.append(cPm, cWig);

  /* ===== SECTION 5: LEAN 4.37.0 FORMALIZATION LEDGER & HONEST SCOPE BOUNDARIES ===== */
  const cScope = el('section', 'pn mg-card');
  const hScope = el('div', 'mg-head');
  hScope.append(
    tip(el('h3', 'mg-title', '5 · LEAN v4.37.0 THEOREMS'), 'ledger'),
    el('span', 'mg-sub', 'CC0-1.0 · sorry = 0 · native_decide = 0')
  );
  const claimsList = el('div', 'mg-claims');
  for (const cl of MAGIC_LEAN_CLAIMS) {
    const row = el('div', 'mg-claim');
    const tag = el('span', `mg-badge ${cl.badge.includes('CIC_0') ? 'is-pass' : 'is-magic'}`, cl.badge);
    const body = el('div', '');
    body.append(
      el('div', 'mg-claim-code', cl.decl),
      el('div', 'mg-sub', cl.module)
    );
    const statement = el('div', 'mg-note', cl.summary);
    const btnSrc = el('button', 'btn btn-xs', 'LEAN SOURCE');
    btnSrc.type = 'button';
    btnSrc.addEventListener('click', () => onOpenSource?.(cl.module));
    row.append(tag, body, statement, btnSrc);
    claimsList.appendChild(row);
  }
  const honestyHead = el('h3', 'mg-title', 'What it does not say');
  const honestyList = el('ul', 'mg-list');
  for (const item of [
    'Open here: facet enumeration of STAB_n for general n; asymptotic distillation overhead thresholds.',
    'Proved: RoM(|CS⟩) = 11/5 over all 60 vertices (Lean PP-0262 and CIC₀ closure magic_2q_cs_exact_rom); RoM(|T⟩) = √3, RoM(|H⟩) = √2 and RoM(|S⟩) = 3, each in one CIC₀ closure, and RoM(|CCZ⟩) = 23/9 over 1,080 listed vertices in two; Hudson for one qutrit, pure states, d = 3 (PP-0263), RoM(|S⟩) = 3; one qudit of any odd prime dimension (PP-0277).',
    'Not proved here: Hudson for composite odd d or for several qudits; in CIC₀, that the 1,080 listed vertices are all three-qubit stabilizer states. For |T⟩ and |H⟩ the weights have the form (a + b√3)/n and (a + b√2)/n.',
    'Canvas and sliders are FP64 pictures. Proof authority: the Lean v4.37.0 kernel and nanoda_lib. noetheron.wasm checks only that a file is intact and well formed, not the proof in it.',
  ]) {
    honestyList.appendChild(el('li', '', item));
  }
  cScope.append(hScope, claimsList, honestyHead, honestyList);

  root.append(cBloch, cVerify, duo, cScope);

  // Lifecycle & zero idle RAF enforcement
  const onVis = () => {
    if (document.hidden && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else if (!document.hidden && !paused) {
      scheduleDraw();
    }
  };
  const onResize = () => scheduleDraw();
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
  if (typeof window !== 'undefined') window.addEventListener('resize', onResize);

  updateBlochUI();
  renderPeresMermin();
  renderWignerLines();
  renderWigner();

  let manifestLoading = false;
  /** Loads /lab-magic.json, unless it is there or on its way. */
  async function loadManifest() {
    if (manifestState.ok || manifestLoading) return;
    manifestLoading = true;
    manifestState = await fetchMagicManifest();
    manifestLoading = false;
    renderCertCards();
    renderPeresMermin();
    renderWignerLines();
    renderWigner();
    if (manifestState.ok) {
      const { schema, compute_pool: pool, kernel_authority: authority, certificates: certs, tamper_mutants: mutants } = manifestState.data;
      verifyStatusBadge.className = 'mg-badge is-pass';
      verifyStatusBadge.textContent = `${certs.length} CERTS READY`;
      verifyConsole.className = 'mg-console';
      verifyConsole.textContent = [
        `MANIFEST LOADED : ${manifestState.url} (schema=${schema}, pool=${pool ?? MISSING}, kernel_authority=${plain(authority)})`,
        `CERTIFICATES    : ${certs.map((c) => `${c.id} (${plain(c.n_qubits)}q, ${plain(c.full_vertex_count)}v, RoM=${c.full_rom_exact_label ?? MISSING})`).join(' | ')}`,
        `TAMPER MUTANTS  : ${rejectedOf(mutants)} pre-verified killed`,
        `Click "VERIFY KERNEL (WASM)" to execute nanoda_lib kernel.wasm + noetheron.wasm live in this browser.`,
      ].join('\n');
    } else {
      verifyStatusBadge.className = 'mg-badge is-fail';
      verifyStatusBadge.textContent = 'MANIFEST MISSING';
      verifyConsole.className = 'mg-console is-fail';
      verifyConsole.textContent = 'Could not load /lab-magic.json or /data/lab-magic.json.';
    }
  }
  await loadManifest();

  return {
    setPaused(nextPaused) {
      if (paused && !nextPaused) loadManifest(); // the visitor is back
      paused = Boolean(nextPaused);
      if (paused && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!paused) {
        scheduleDraw();
      }
    },
    destroy() {
      paused = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      blochCanvas.removeEventListener('pointerdown', onPointerDown);
      blochCanvas.removeEventListener('pointermove', onPointerMove);
      blochCanvas.removeEventListener('pointerup', onPointerUp);
      blochCanvas.removeEventListener('pointercancel', onPointerUp);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
      if (typeof window !== 'undefined') window.removeEventListener('resize', onResize);
    },
  };
}
