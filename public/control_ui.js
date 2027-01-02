// Lazy-loaded Offline-First 240Hz Symplectic Mechanics & Verified Neural ZOH Control Laboratory
// Pure Canvas2D v1 · control.wasm + Q4.11 CROWN overlay + nanoda_lib Two-Plane · 0 DO writes offline.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

const { MISSING, add, axiomText, fig, fixed, has, plain, ratioOf, sumOf } = await import(assetUrl('./figures.js'));

/** The files behind the figures of this view. */
const FILES = { cert: '/control-cert.json', phase2: '/data/phase2-controllers.json', proofs: '/proofs.json' };

/** Every figure that the texts of this view name in braces. What a file lacks is a dash. */
export function controlFigures({ cert, phase2, proofs } = {}) {
  const proof = (key) => proofs?.proofs?.find((p) => p.key === key);
  const quoted = (key, pattern) => proof(key)?.summary?.match(pattern)?.[1] ?? MISSING;
  const system = (id) => phase2?.systems?.[id];
  const leaves = (id) => system(id)?.cert?.leaf_count;
  const withRho = (id) => `${fig(leaves(id))}, rho=${system(id)?.rho_fraction ?? MISSING}`;
  const hash = (digits) => (cert?.sha256 ? `${cert.sha256.slice(0, digits)}…` : MISSING);
  return {
    cells: plain(cert?.leaves_count),
    decrease: plain(cert?.counts?.decrease),
    trap: plain(cert?.counts?.insideBall),
    outside: plain(cert?.counts?.outsideSublevel),
    sha8: hash(8),
    sha12: hash(12),
    sha16: hash(16),
    spotTime: quoted('neural_duffing_leaf_spot', /(<\d+ms)/),
    treeSize: fig(ratioOf(proof('neural_duffing_whole_tree')?.gz_bytes, 1024), fixed(0, ' KB')),
    treeTime: fig(ratioOf(parseFloat(quoted('neural_duffing_whole_tree', /([\d.]+) ms in nanoda_lib/)), 1000), fixed(0, 's')),
    cartpole: quoted('cartpole4d_crown_e4', /([\d,]+) leaves/),
    cartpoleTime: quoted('cartpole4d_crown_e4', /([\d.]+ ms) Wasm/),
    quadrotor: fig(leaves('quadrotor6d')),
    symplectic: fig(leaves('symplectic4d')),
    lindblad: fig(leaves('lindblad2q4d')),
    quadrotorRho: withRho('quadrotor6d'),
    symplecticRho: withRho('symplectic4d'),
    lindbladRho: withRho('lindblad2q4d'),
    phase2: fig(sumOf(['quadrotor6d', 'symplectic4d', 'lindblad2q4d'], leaves)),
  };
}

function ensureControlCss() {
  if (typeof document === 'undefined' || document.getElementById('control-css-link')) return;
  const link = document.createElement('link');
  link.id = 'control-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/control.css');
  document.head.appendChild(link);
}

const T5A_TRACES = [
  { id: 0, key: 'verlet', label: 'Störmer–Verlet', short: 'VERLET', kind: 'symplectic', color: '#34d399', width: 2.2, defaultOn: true, tag: 'PP-0030' },
  { id: 1, key: 'rk4', label: 'Classical RK4', short: 'RK4', kind: 'negative', color: '#fbbf24', width: 1.8, defaultOn: true, tag: 'PP-0143' },
  { id: 2, key: 'euler', label: 'Explicit Euler', short: 'EULER', kind: 'negative', color: '#f87171', width: 1.6, defaultOn: true, tag: 'PP-0142' },
  { id: 3, key: 'yoshida', label: 'Yoshida 4th', short: 'YOSHIDA4', kind: 'symplectic', color: '#38bdf8', width: 1.7, defaultOn: false, tag: 'PP-0031' },
  { id: 4, key: 'adaptive', label: 'Adaptive-h(q) Verlet', short: 'ADAPT-H', kind: 'negative', color: '#c084fc', width: 1.7, defaultOn: false, tag: 'PP-0144' },
];

const T5B_TRACES = [
  { id: 0, key: 'q411', label: 'Verified Q4.11 ReLU ZOH', short: 'Q4.11 ReLU', kind: 'verified', color: '#34d399', width: 2.4, defaultOn: true, tag: 'PP-0034' },
  { id: 1, key: 'tamper1lsb', label: '1-LSB Tampered (-1/2048)', short: '1-LSB', kind: 'negative', color: '#fbbf24', width: 1.6, defaultOn: false, tag: 'PP-0148' },
  { id: 2, key: 'passive', label: 'Passive u=0 Damped ZOH', short: 'PASSIVE u=0', kind: 'negative', color: '#f87171', width: 1.9, defaultOn: true, tag: 'PP-0149' },
  { id: 3, key: 'verlet_lim', label: 'Verlet Limit (γ=1, u=0)', short: 'VERLET γ=1', kind: 'symplectic', color: '#38bdf8', width: 1.7, defaultOn: true, tag: 'PP-0145' },
  { id: 4, key: 'signflip', label: 'Sign-Flipped Weight (-w₃)', short: 'FLIP -w₃', kind: 'negative', color: '#c084fc', width: 1.6, defaultOn: false, tag: 'TAMPER' },
];

const PRESETS = [
  { id: 't5b_saddle_catch', label: '5B Saddle Catch', sys: 2, q0: 0.52, p0: -0.42, h: 0.0625, omega: 1.0 },
  { id: 't5b_left_rim', label: '5B Left Rim', sys: 2, q0: -0.50, p0: 0.35, h: 0.0625, omega: 1.0 },
  { id: 'duffing_well', label: '5A Duffing Well', sys: 0, q0: 1.35, p0: 0.25, h: 0.14, omega: 1.0 },
  { id: 'duffing_fig8', label: '5A Double-Well', sys: 0, q0: 0.0, p0: 0.58, h: 0.12, omega: 1.0 },
  { id: 'ho_exact', label: '5A HO Shadow', sys: 1, q0: 1.25, p0: 0.0, h: 0.35, omega: 1.0 },
];

const CONTROL_PROOFS = [
  {
    key: 'neural_duffing_leaf_spot',
    kind: 'PLANE 2 SPOT',
    fast: true,
    tag: 'PP-0034',
    title: 'Q4.11 Neural ZOH Spot-Check (1/{cells})',
    decl: 'PhysProof.NeuralControl.DuffingCert.duffing_leaf_spot_check',
    fullDecl: 'PhysProof.NeuralControl.DuffingCert.duffing_neural_zoh_practical_stability',
    url: '/proof-neural_duffing_leaf_spot.ndjson.gz',
    note: 'Checks 1 of {cells} cells ({spotTime}) · SHA-256 {sha8}',
  },
  {
    key: 'neural_duffing_1lsb_tamper',
    kind: 'NEG CTRL',
    fast: true,
    tag: 'PP-0148',
    title: 'Output Bias -1 LSB (-1/2048) Rejected',
    decl: 'PhysProof.NeuralControl.DuffingCert.duffing_1lsb_tamper_rejected',
    fullDecl: 'PhysProof.NeuralControl.DuffingCert.duffing_1lsb_tamper_rejected',
    url: '/proof-neural_duffing_1lsb_tamper.ndjson.gz',
    note: 'Perturbing outBias by −1/2048 fails checkLeafPath on tightest leaf.',
  },
  {
    key: 'neural_duffing_passive_fail',
    kind: 'NEG CTRL',
    fast: true,
    tag: 'PP-0149',
    title: 'Passive u = 0 Controller Rejected',
    decl: 'PhysProof.NeuralControl.DuffingCert.duffing_passive_u0_rejected',
    fullDecl: 'PhysProof.NeuralControl.DuffingCert.duffing_passive_u0_rejected',
    url: '/proof-neural_duffing_passive_fail.ndjson.gz',
    note: 'With u = 0 the one-box interval check returns false on this cell. The bound is inconclusive: it does not show that V fails to decrease.',
  },
  {
    key: 'neural_duffing_whole_tree',
    kind: 'FULL {cells}',
    fast: false,
    tag: 'PP-0147',
    title: 'Full {cells}-Cell CROWN BaB Tree (16 Shards)',
    decl: 'PhysProof.NeuralControl.DuffingCert.duffing_cert_tree_ok',
    fullDecl: 'PhysProof.NeuralControl.DuffingCert.duffing_cert_tree_ok',
    url: '/proof-neural_duffing_whole_tree.ndjson.gz',
    note: 'Whole-domain {cells}-cell gap-free check (~{treeTime} in Web Worker · {treeSize}).',
  },
  {
    key: 'symplectic_stormer_verlet',
    kind: 'POSITIVE',
    fast: true,
    tag: 'PP-0030',
    title: 'Störmer–Verlet Symplecticity',
    decl: 'PhysProof.Symplectic.KernelClosures.stormerVerlet_symplectic_kernel',
    fullDecl: 'PhysProof.Symplectic.stormerVerlet_contDiff_isSymplectic',
    url: '/proof-symplectic_stormer_verlet.ndjson.gz',
    note: 'Companion of PP-0030, checked here for 2x2 integer matrices only (linear force, one dimension): det = 1. Lean checks the general C² theorem.',
  },
  {
    key: 'symplectic_verlet_shadow',
    kind: 'POSITIVE',
    fast: true,
    tag: 'PP-0032',
    title: 'HO Modified (Shadow) Hamiltonian',
    decl: 'PhysProof.Symplectic.KernelClosures.verletHO_shadow_iterate_kernel',
    fullDecl: 'PhysProof.Symplectic.KernelClosures.verletHO_shadow_iterate_kernel',
    url: '/proof-symplectic_verlet_shadow.ndjson.gz',
    note: 'Integer companion: H̃(q,p;h) is unchanged for all k ∈ ℕ. The bound on |H_k − H_0| over ℝ is a separate theorem, not checked here.',
  },
  {
    key: 'symplectic_yoshida_3stage',
    kind: 'POSITIVE',
    fast: true,
    tag: 'PP-0031',
    title: 'Yoshida 3-Stage Composition',
    decl: 'PhysProof.Symplectic.KernelClosures.yoshida3Stage_symplectic_kernel',
    fullDecl: 'PhysProof.Symplectic.yoshida4_contDiff_isSymplectic',
    url: '/proof-symplectic_yoshida_3stage.ndjson.gz',
    note: 'Companion of PP-0031, checked here for 2x2 integer matrices and any integer weights: det = 1. Yoshida’s own weights and the accuracy bound are not part of this check.',
  },
  {
    key: 'symplectic_cayley_midpoint',
    kind: 'POSITIVE',
    fast: true,
    tag: 'PP-0140',
    title: 'Cayley / Implicit Midpoint',
    decl: 'PhysProof.Symplectic.KernelClosures.cayley_midpoint_det_eq_kernel',
    fullDecl: 'PhysProof.Symplectic.cayley_transform_isSymplectic',
    url: '/proof-symplectic_cayley_midpoint.ndjson.gz',
    note: 'Cayley numerator/denominator determinants match identically.',
  },
  {
    key: 'symplectic_discrete_noether',
    kind: 'POSITIVE',
    fast: true,
    tag: 'PP-0033',
    title: 'Discrete Noether: Cancellation Step',
    decl: 'PhysProof.Symplectic.KernelClosures.discrete_noether_telescoping_kernel',
    fullDecl: 'PhysProof.DiscreteMechanics.discrete_noether_telescoping',
    url: '/proof-symplectic_discrete_noether.ndjson.gz',
    note: 'Integer step only: D₂(k) + D₁(k+1) = 0 and D₁(k) + D₂(k) = 0 keep D₂ constant. The full theorem over real spaces is checked by Lean, not here.',
  },
  {
    key: 'symplectic_ctrl_euler_blowup',
    kind: 'NEG CTRL',
    fast: true,
    tag: 'PP-0142',
    title: 'Explicit Euler Secular Blowup',
    decl: 'PhysProof.Symplectic.KernelClosures.explicitEulerHO_energy_iterate_kernel',
    fullDecl: 'PhysProof.Symplectic.explicitEulerHO_energy_unbounded',
    url: '/proof-symplectic_ctrl_euler_blowup.ndjson.gz',
    note: 'Exact geometric energy blowup H_k = (1 + h²ω²)^k H_0.',
  },
  {
    key: 'symplectic_ctrl_rk4_nonsymp',
    kind: 'NEG CTRL',
    fast: true,
    tag: 'PP-0143',
    title: 'RK4 Non-Symplecticity Witness',
    decl: 'PhysProof.Symplectic.KernelClosures.rk4_non_symplectic_witness_kernel',
    fullDecl: 'PhysProof.Symplectic.rk4HO_not_symplectic',
    url: '/proof-symplectic_ctrl_rk4_nonsymp.ndjson.gz',
    note: 'Amplification |R(i)|² = 569/576 < 1.',
  },
  {
    key: 'symplectic_ctrl_adaptive_h',
    kind: 'NEG CTRL',
    fast: true,
    tag: 'PP-0144',
    title: 'Adaptive-h(q) Symplectic Break',
    decl: 'PhysProof.Symplectic.KernelClosures.adaptive_step_breaks_symplectic_kernel',
    fullDecl: 'PhysProof.Symplectic.adaptiveStormerVerletHO_not_symplectic',
    url: '/proof-symplectic_ctrl_adaptive_h.ndjson.gz',
    note: 'Integer check of the scaled Jacobian at (1,1): det = 36/16 = 9/4 ≠ 1.',
  },
];

const SCOPE_LEDGER = [
  { id: 'PP-0034', grade: 'WHOLE', claim: 'Duffing Q4.11 Neural ZOH', scope: 'All-time Ω₀.₅ invariance, finite-time hit of excluded ball B₀.₀₆₂₅(0), ultimate V≤1/64 ({cells} CROWN cells, h=1/16, γ=127/128).' },
  { id: 'PP-0145', grade: 'PURE', claim: 'Dissipative ZOH → Verlet', scope: 'Exact identity at γ=1, u≡0 linking Track 5B map to Track 5A Störmer–Verlet (respects Liouville: det=γ²<1).' },
  { id: 'PP-0148–9', grade: 'NEG CTRL', claim: '1-LSB Tamper & Passive u=0', scope: 'Kernel-proved rejection of −1/2048 bias tamper & u≡0 on tightest cell.' },
  { id: 'PP-0030', grade: 'WHOLE', claim: 'Störmer–Verlet Symplecticity', scope: 'General C² separable H = T(p)+V(q) over complete real IPS (Fin n → ℝ).' },
  { id: 'PP-0031', grade: 'CLAUSES', claim: 'Yoshida 4th Composition', scope: 'General C² symplecticity proved; O(h⁵) one-step accuracy on HO is a separate theorem.' },
  { id: 'PP-0032', grade: 'WHOLE', claim: 'HO Shadow Hamiltonian Bound', scope: 'Exact H̃_HO invariant for |hω|<2; no Gevrey BEA or nonlinear exact H overclaim.' },
  { id: 'PP-0033', grade: 'CLAUSES', claim: 'Multi-DOF Discrete Noether', scope: 'Flat Q (inner product space), one-parameter symmetries: exact p_d conservation + ℝⁿ translation & SO(2) angular momentum. Curved Q not covered.' },
  { id: 'PP-0142–4', grade: 'NEG CTRL', claim: 'Euler / RK4 / Adaptive-h', scope: 'Kernel-proved blowup, non-symplecticity (569/576), and det=9/4 counterexample.' },
  { id: 'VM-PCBM', grade: 'SPECIAL CASE', claim: '4D CartPole .pcbm ZOH (#104)', scope: 'UPSTREAMED TO PHYSPROOF & R2 (#104, {cartpoleTime}): 3 of {cartpole} stored Aff4 boxes replayed in the kernel, leaf counts, 1-LSB & u=0 rejected; 4->8->1 Q4.11 MLP lowered to 242-insn (1,106 B) zero-OS RV64IM .pcbm (256/256 bit-exact).' },
  { id: 'PP-0036+', grade: 'PURE', claim: '6D Quadrotor · Symplectic · 2-Qubit', scope: 'SHIPPED ON U2 L4 (1.13 CU): {phase2} stored integer AffN boxes, three per system replayed in the kernel, across 6D Quadrotor ({quadrotorRho}), 4D Symplectic Verlet ({symplecticRho}) & 2-Qubit Lindblad ({lindbladRho}) -> 6 dual-ISA RV64IM/AArch64 .pcbm binaries + 18/18 zero-axiom Lean v4.36.0 theorems.' },
];

const Q_SCALE = 1048576;
const SUBLEVEL_C = 0.5;
const TRAP_C = 1 / 64;
const INK_1 = '#c5cedb';
const INK_2 = '#7d889c';
const BALL_R = 0.0625;
const LSB = 512; // 2^-11 in units of 2^-20

/** n / 2^20 as a reduced fraction, such as 127/128. */
function dyadic(n) {
  if (!Number.isFinite(n)) return MISSING;
  let d = Q_SCALE;
  while (n && n % 2 === 0 && d > 1) { n /= 2; d /= 2; }
  return d === 1 || n === 0 ? String(n) : `${n}/${d}`;
}
const real = (n, digits = 4) => (Number.isFinite(n) ? (n / Q_SCALE).toFixed(digits).replace('-', '−') : MISSING);
const range = (iv) => (iv ? `[${dyadic(iv.lo)}, ${dyadic(iv.hi)}]`.replaceAll('-', '−') : MISSING);
const box = (b) => (b ? `${range(b.x)} × ${range(b.v)}` : MISSING);

/** The equations that control.wasm steps, then the unit of every symbol. */
function equations(sysId, cert) {
  if (sysId === 2) {
    const P = cert?.quad_lyap;
    return [
      ['ctrl.eq.map', 'x = q − 1 · F(x) = 2x + 3x² + x³ · v* = γvₖ + ½h(uₖ − F(xₖ)) · xₖ₊₁ = xₖ + h·v* · vₖ₊₁ = γv* + ½h(uₖ − F(xₖ₊₁))'],
      ['ctrl.eq.u', 'uₖ = clamp(W₂·ReLU(W₁[xₖ, vₖ]ᵀ + b₁) + b₂, ±4)'],
      ['ctrl.eq.v', `V(x,v) = ${real(P?.p11)}·x² + ${real(add(P?.p12, P?.p12))}·xv + ${real(P?.p22)}·v²`],
      ['ctrl.eq.units', `m·d²q/dt² = αq − βq³ + u · [x] = √(α/β) · [t] = √(m/α) · [v] = α/√(βm) · [u] = √(α³/β) · [V] = 1 · h = ${dyadic(cert?.params?.h)} [t] · γ = ${dyadic(cert?.params?.gamma)}`],
    ];
  }
  const force = sysId === 1 ? (q) => `−ω²${q}` : (q) => `(${q} − ${q}³)`;
  const kick = (q) => (sysId === 1 ? `− ½hω²${q}` : `+ ½h${force(q)}`);
  return [
    ['ctrl.eq.ham', sysId === 1 ? 'H = ½p² + ½ω²q² · dq/dt = p · dp/dt = −ω²q' : 'H = ½p² − ½q² + ¼q⁴ · dq/dt = p · dp/dt = q − q³'],
    ['ctrl.eq.verlet', `p* = pₖ ${kick('qₖ')} · qₖ₊₁ = qₖ + h·p* · pₖ₊₁ = p* ${kick('qₖ₊₁')}`],
    ['ctrl.eq.shadow', sysId === 1 ? 'H̃ = ½p² + ½ω²(1 − ¼h²ω²)q²' : 'H̃₂ = H + (h²/12)·V″(q)·p² − (h²/24)·V′(q)²'],
    ['ctrl.eq.units', sysId === 1
      ? 'ω = 1 · [q] = ℓ · [t] = 1/ω₀ · [p] = mω₀ℓ · [H] = mω₀²ℓ²'
      : 'm·d²q/dt² = αq − βq³ · [q] = √(α/β) · [t] = √(m/α) · [p] = α√(m/β) · [H] = α²/β'],
  ];
}

function fmtSci(v) {
  if (!Number.isFinite(v)) return '∞';
  const a = Math.abs(v);
  if (a === 0) return '0.0000';
  if (a >= 1e-3 && a < 1e4) return v.toFixed(4);
  return v.toExponential(2);
}

async function loadControlWasm() {
  const res = await fetch(assetUrl('/control.wasm'));
  if (!res.ok) throw new Error(`Failed to fetch /control.wasm (HTTP ${res.status})`);
  const bytes = await res.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return { instance, size: bytes.byteLength };
}

const loadJson = (path) => fetch(assetUrl(path)).then((r) => (r.ok ? r.json() : null)).catch(() => null);

export async function mountControlLab(rootEl, { onVerifyProof = null, onOpenSource = null, onOpenInIndex = null } = {}) {
  ensureControlCss();
  const q = (id) => rootEl.querySelector(`#${id}`);

  const statusEl = q('ctrl-status');
  const explainerEl = q('ctrl-explainer');
  const sysSelectEl = q('ctrl-sys-select');
  const presetGroupEl = q('ctrl-preset-group');
  const hSliderEl = q('ctrl-h-slider');
  const hValEl = q('ctrl-h-val');
  const playBtn = q('ctrl-play-btn');
  const stepBtn = q('ctrl-step-btn');
  const resetBtn = q('ctrl-reset-btn');
  const liveBtn = q('ctrl-live-btn');
  const traceGroupEl = q('ctrl-trace-group');

  const phaseCanvas = q('ctrl-phase-canvas');
  const oscCanvas = q('ctrl-osc-canvas');
  const phaseCtx = phaseCanvas.getContext('2d', { alpha: false });
  const oscCtx = oscCanvas.getContext('2d', { alpha: false });

  const hudStepEl = q('ctrl-hud-step');
  const hudTimeEl = q('ctrl-hud-time');
  const hudVerletDhEl = q('ctrl-hud-verlet-dh');
  const hudShadowDhEl = q('ctrl-hud-shadow-dh');
  const hudFpsEl = q('ctrl-hud-fps');
  const hudEngineEl = q('ctrl-hud-engine');
  const hudK3El = q('ctrl-hud-k3');
  const hudK4El = q('ctrl-hud-k4');
  const phaseHdrEl = q('ctrl-phase-hdr');
  const oscHdrEl = q('ctrl-osc-hdr');
  const modePillEl = q('ctrl-mode-pill');
  const t5bStripEl = q('ctrl-t5b-strip');
  const th4El = q('ctrl-th-4');
  const th5El = q('ctrl-th-5');
  const th6El = q('ctrl-th-6');
  const metricsBodyEl = q('ctrl-metrics-body');
  const proofListEl = q('ctrl-proof-list');
  const verifyAllBtn = q('ctrl-verify-all');
  const openKernelBtn = q('ctrl-open-kernel');
  const verifyBannerEl = q('ctrl-verify-banner');
  const ledgerBodyEl = q('ctrl-ledger-body');
  const mlpPanelEl = q('ctrl-mlp-panel');
  const wHeadEl = q('ctrl-w-head');
  const wBodyEl = q('ctrl-w-body');
  const certKvEl = q('ctrl-cert-kv');
  const proofCntEl = q('ctrl-proof-cnt');

  const files = { cert: null, phase2: null, proofs: null };
  let figures = controlFigures(files);
  const fill = (text) => text.replace(/\{(\w+)\}/g, (_, name) => figures[name]);
  /** Asks for every file that isn't there yet. A failed load is not kept. */
  async function loadMissingFiles() {
    const missing = Object.keys(files).filter((name) => !files[name]);
    const docs = await Promise.all(missing.map((name) => loadJson(FILES[name])));
    missing.forEach((name, i) => { files[name] = docs[i]; });
    if (!files.cert?.sha256) files.cert = null; // the hash says which certificate Lean has checked
    figures = controlFigures(files);
    return docs.some(Boolean);
  }

  const [{ instance, size }, kernelMod, vizKit, trainMod] = await Promise.all([
    loadControlWasm(),
    import(assetUrl('/kernel_ui.js')),
    import(assetUrl('./viz_kit.js')).catch(() => null),
    import(assetUrl('./control_train.js')).catch(() => null),
    loadMissingFiles(),
  ]);
  if (hudEngineEl) hudEngineEl.textContent = `control.wasm (${(size / 1024).toFixed(1)} KB)`;

  if (vizKit) {
    const pickCtrlIcon = (txt) => {
      if (/PHASE-SPACE/i.test(txt)) return 'control';
      if (/OSCILLOSCOPE/i.test(txt)) return 'telemetry';
      if (/CLOSED-LOOP|INTEGRATOR/i.test(txt)) return 'wire';
      if (/KERNEL|NANODA/i.test(txt)) return 'verify';
      if (/SCOPE LEDGER/i.test(txt)) return 'council';
      if (/MLP|CROWN/i.test(txt)) return 'basin';
      return 'control';
    };
    rootEl.querySelectorAll('.tel-sec-hdr').forEach((h) => vizKit.decorateHeader(h, pickCtrlIcon(h.textContent || '')));
  }
  const fmtMs = kernelMod.fmtMs;
  const wasm = instance.exports;
  const ringCap = Number(wasm.ring_cap());
  const numInt = Number(wasm.num_integrators());
  const ringPtr = Number(wasm.ring_ptr());
  const statsPtr = Number(wasm.stats_ptr());
  const contourPtr = Number(wasm.contour_ptr());
  const oscBoundsPtr = Number(wasm.osc_bounds_ptr());

  let ringView = new Float64Array(wasm.memory.buffer, ringPtr, numInt * ringCap * 4);
  let statsView = new Float64Array(wasm.memory.buffer, statsPtr, 48);
  let contourView = new Float64Array(wasm.memory.buffer, contourPtr, 512);
  let oscBoundsView = new Float64Array(wasm.memory.buffer, oscBoundsPtr, 4);

  const ensureViews = () => {
    if (ringView.buffer !== wasm.memory.buffer) {
      ringView = new Float64Array(wasm.memory.buffer, ringPtr, numInt * ringCap * 4);
      statsView = new Float64Array(wasm.memory.buffer, statsPtr, 48);
      contourView = new Float64Array(wasm.memory.buffer, contourPtr, 512);
      oscBoundsView = new Float64Array(wasm.memory.buffer, oscBoundsPtr, 4);
    }
  };
  let phase2SimCtrl = null;
  const trainCtrl = trainMod?.mountControlTrain?.(rootEl, { afterEl: explainerEl }) ?? null;
  await trainCtrl?.ready;

  let sysId = 2;
  let q0 = 0.52;
  let p0 = -0.42;
  let hStep = 0.0625;
  let omega = 1.0;
  const prefersReducedMotion = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  let running = !prefersReducedMotion;
  let paused = false;
  let rafId = 0;
  let lastFrameMs = 0;
  let stepAccum = 0;
  let fpsCount = 0;
  let fpsTimer = 0;
  let currentFps = 0;
  let contourCacheKey = '';
  let contourOffscreen = null;

  const enabledT5A = new Set(T5A_TRACES.filter((i) => i.defaultOn).map((i) => i.id));
  const enabledT5B = new Set(T5B_TRACES.filter((i) => i.defaultOn).map((i) => i.id));
  const activeTraces = () => (sysId === 2 ? T5B_TRACES : T5A_TRACES);
  const activeEnabled = () => (sysId === 2 ? enabledT5B : enabledT5A);

  // Opt-in live room=control WebSocket stream (OFF by default -> 0 DO reads/writes)
  let liveWs = null;
  let liveOn = false;

  /** What the certificate says, or that it could not be read. */
  function showCertificate() {
    const { cert } = files;
    if (statusEl) {
      statusEl.textContent = cert ? fill('OFFLINE WASM · {cells}-CELL CROWN · 0 DO WRITES') : 'OFFLINE WASM · NO CERTIFICATE · 0 DO WRITES';
      statusEl.className = cert ? 'pill c-pure' : 'pill c-ax';
    }
    if (liveOn) return;
    if (modePillEl) {
      modePillEl.textContent = cert ? 'KERNEL VERIFIED · 0 DO WRITES' : 'NO CERTIFICATE · 0 DO WRITES';
      modePillEl.className = cert ? 'pill c-pure' : 'pill c-ax';
    }
    if (t5bStripEl) {
      t5bStripEl.className = cert ? 'ctrl-verify-banner c-pure' : 'ctrl-verify-banner c-ax';
      t5bStripEl.textContent = cert
        ? fill('KERNEL VERIFIED · TWO-PLANE: 1/{cells} SPOT {spotTime} + GLOBAL {cells}/{cells} NANODA_LIB {treeTime}')
        : `${FILES.cert} could not be read, so none of its figures are shown.`;
    }
  }

  function setLiveStream(enable) {
    liveOn = Boolean(enable);
    if (liveBtn) {
      liveBtn.textContent = liveOn ? 'LIVE FEED: ON' : 'LIVE FEED: OFF';
      liveBtn.classList.toggle('active', liveOn);
      liveBtn.setAttribute('aria-pressed', liveOn ? 'true' : 'false');
    }
    if (!liveOn) {
      if (liveWs) {
        try { liveWs.close(); } catch (_) {}
        liveWs = null;
      }
      showCertificate();
      return;
    }
    if (modePillEl) {
      modePillEl.textContent = 'STREAM: CONNECTING room=control…';
      modePillEl.className = 'pill c-live';
    }
    try {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      liveWs = new WebSocket(`${proto}//${location.host}/?ch=live&room=control`);
      liveWs.addEventListener('open', () => {
        if (modePillEl) {
          modePillEl.textContent = 'LIVE room=control · CONNECTED';
          modePillEl.className = 'pill c-live';
        }
      });
      liveWs.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          const evs = Array.isArray(msg?.events) ? msg.events : msg?.text ? [msg] : [];
          for (const e of evs) {
            const txt = String(e.text || '');
            if (!txt) continue;
            if (t5bStripEl) {
              // Words in the feed are not a check, whatever they say, so they never turn the banner green
              t5bStripEl.className = 'ctrl-verify-banner c-sorry';
              t5bStripEl.textContent = `UNVERIFIED / CANDIDATE · ${txt.slice(0, 140)}`;
            }
          }
        } catch (_) {}
      });
      liveWs.addEventListener('close', () => {
        if (liveOn && modePillEl) {
          modePillEl.textContent = 'LIVE room=control · CLOSED';
          modePillEl.className = 'pill pill-muted';
        }
      });
    } catch (_) {
      setLiveStream(false);
    }
  }

  // Reuse shared singleton kernel_worker.js + 476 KB kernel.wasm from kernel_ui.js
  let batchBusy = false;
  const proofCardUi = new Map();

  function applyVerifiedUi(key, stats) {
    const ui = proofCardUi.get(key);
    if (!ui || !stats) return;
    ui.btn.disabled = false;
    ui.btn.className = 'btn btn-verify is-done';
    ui.btn.textContent = `✓ ${fmtMs(stats.ms)}`;
    if (ui.meta) {
      const ax = Array.isArray(stats.axioms) ? `axioms=[${stats.axioms.join(', ') || '∅'}]` : axiomText(stats.axioms);
      ui.meta.textContent = `OK · ${plain(stats.decls)} decls · ${ax}`;
      ui.meta.className = 'ctrl-proof-meta c-pure';
    }
  }

  const syncCtrlProofMeter = () => {
    if (!proofCntEl) return;
    const doneCnt = CONTROL_PROOFS.filter((p) => proofCardUi.get(p.key)?.btn?.classList?.contains('is-done')).length;
    proofCntEl.textContent = `${doneCnt} / ${CONTROL_PROOFS.length}`;
    proofCntEl.classList.toggle('c-pure', doneCnt > 0);
  };

  kernelMod.onVerifiedProofChange((key, stats) => {
    applyVerifiedUi(key, stats);
    syncCtrlProofMeter();
  });

  async function runSingleProof(item, btnEl, metaEl) {
    btnEl.disabled = true;
    btnEl.textContent = item.fast ? 'CHECKING…' : fill('CHECKING {cells}…');
    btnEl.className = 'btn btn-verify is-busy';
    const res = await kernelMod.verifyProofInSharedWorker(item, (msg) => {
      if (msg.type === 'progress') {
        const pct = msg.total ? Math.round((100 * msg.checked) / msg.total) : 0;
        btnEl.textContent = `${pct}%…`;
      } else if (msg.type === 'stage' && msg.stage === 'decompressing') {
        btnEl.textContent = 'UNZIP…';
      }
    });
    btnEl.disabled = false;
    if (res.ok) {
      applyVerifiedUi(item.key, { ms: res.ms, decls: res.decls, axioms: res.axioms });
      return { ok: true, ms: res.ms, decls: res.decls };
    }
    btnEl.className = 'btn';
    btnEl.textContent = 'ERR · RETRY';
    if (metaEl) {
      metaEl.textContent = res.error || 'Verification failed';
      metaEl.className = 'ctrl-proof-meta c-ax';
    }
    return { ok: false };
  }

  const proofTexts = [];

  function buildProofCards() {
    if (!proofListEl) return;
    const frag = document.createDocumentFragment();
    const entries = [];
    for (const item of CONTROL_PROOFS) {
      const card = document.createElement('div');
      card.className = 'ctrl-proof-card';

      const top = document.createElement('div');
      top.className = 'ctrl-proof-top';
      const badge = document.createElement('span');
      badge.className =
        item.kind === 'NEG CTRL' ? 'ctrl-proof-tag c-ax' : 'ctrl-proof-tag c-pure';
      const title = document.createElement('span');
      title.className = 'ctrl-proof-title';
      title.dataset.leanDecl = item.decl;
      top.append(badge, title);

      const note = document.createElement('div');
      note.className = 'ctrl-proof-note';

      const foot = document.createElement('div');
      foot.className = 'ctrl-proof-foot';
      const meta = document.createElement('button');
      meta.type = 'button';
      meta.className = 'ctrl-proof-meta ctrl-proof-src-btn';
      meta.dataset.leanDecl = item.decl;
      meta.textContent = item.decl.replace(/^PhysProof\./, '');
      const modPath = item.decl.split('.').slice(0, -1).join('.');
      meta.addEventListener('click', () => {
        if (onOpenSource) onOpenSource(modPath);
        else onOpenInIndex?.(modPath);
      });
      const actions = document.createElement('span');
      actions.className = 'ctrl-proof-btns';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-verify';
      btn.textContent = 'VERIFY';
      const showTexts = () => {
        badge.textContent = `${item.tag} · ${fill(item.kind)}`;
        title.textContent = fill(item.title);
        const companion = item.decl === item.fullDecl ? '' : ` VERIFY checks this companion, not ${item.fullDecl.split('.').pop()}.`;
        note.textContent = fill(item.note) + companion;
        if (!item.fast && btn.textContent.startsWith('VERIFY')) btn.textContent = fill('VERIFY ALL {cells}');
      };
      showTexts();
      proofTexts.push(showTexts);
      btn.dataset.tipLive = item.decl;
      btn.addEventListener('click', () => runSingleProof(item, btn, meta));
      actions.append(btn);

      foot.append(meta, actions);
      card.append(top, note, foot);
      frag.appendChild(card);
      entries.push({ item, btn, meta });
      proofCardUi.set(item.key, { btn, meta });
      const prevVerified = kernelMod.sharedVerifiedStats?.get(item.key);
      if (prevVerified) applyVerifiedUi(item.key, prevVerified);
    }
    proofListEl.replaceChildren(frag);

    if (verifyAllBtn) {
      verifyAllBtn.textContent = `VERIFY FAST ${entries.filter((e) => e.item.fast).length}`;
      verifyAllBtn.addEventListener('click', async () => {
        if (batchBusy) return;
        batchBusy = true;
        verifyAllBtn.disabled = true;
        const fastEntries = entries.filter((e) => e.item.fast);
        let okN = 0;
        let sumMs = 0;
        let sumDecls = 0;
        for (let i = 0; i < fastEntries.length; i++) {
          verifyAllBtn.textContent = `CHECKING ${i + 1}/${fastEntries.length}…`;
          const r = await runSingleProof(fastEntries[i].item, fastEntries[i].btn, fastEntries[i].meta);
          if (r.ok) {
            okN++;
            sumMs = add(sumMs, r.ms);
            sumDecls = add(sumDecls, r.decls);
          }
        }
        batchBusy = false;
        verifyAllBtn.disabled = false;
        verifyAllBtn.textContent = `VERIFY FAST ${fastEntries.length}`;
        if (verifyBannerEl) {
          verifyBannerEl.hidden = false;
          verifyBannerEl.className =
            okN === fastEntries.length ? 'ctrl-verify-banner c-pure' : 'ctrl-verify-banner c-ax';
          verifyBannerEl.textContent =
            okN === fastEntries.length
              ? `✓ ${okN}/${fastEntries.length} TRACK 5B+5A CLOSURES VERIFIED ON YOUR CPU (${fig(sumDecls)} decls · ${fmtMs(sumMs)} nanoda_lib)`
              : `VERIFIED ${okN}/${fastEntries.length} CLOSURES (${fmtMs(sumMs)})`;
        }
      });
    }
    if (openKernelBtn && onVerifyProof) {
      openKernelBtn.addEventListener('click', () => onVerifyProof('neural_duffing_leaf_spot'));
    }
  }

  const mlpGridEl = document.createElement('div');
  mlpGridEl.className = 'ctrl-mlp-grid';
  const mlpNoteEl = document.createElement('div');
  mlpNoteEl.className = 'ctrl-mlp-note';

  function showMlpFigures() {
    const boxes = [];
    for (const [k, v, cls, tipK] of [
      ['BARE-METAL 4D .PCBM', 'Proof #104 ({cartpoleTime}) · {cartpole} Aff4 leaves', '', 'ctrl.mlp.pcbm4d'],
      ['PHASE 2 6D/QUANTUM', '{phase2} AffN leaves · 6D Quad · Symplectic · 2-Qubit', '', 'ctrl.mlp.phase2'],
    ]) {
      const box = document.createElement('div');
      box.className = 'ctrl-mlp-kv';
      box.dataset.tipKey = tipK;
      const ek = document.createElement('span'); ek.className = 'k'; ek.textContent = k;
      const ev = document.createElement('span'); ev.className = `v ${cls}`.trim(); ev.textContent = fill(v);
      box.append(ek, ev);
      boxes.push(box);
    }
    mlpGridEl.replaceChildren(...boxes);
    mlpNoteEl.textContent =
      fill('All {cells} cells of 2D Duffing are checked in the kernel with exact integer Q4.11 CROWN arithmetic (0 float trust). For 4D CartPole ({cartpole} boxes · Wasm #104), 6D Planar Quadrotor ({quadrotor}), 4D Symplectic Verlet ({symplectic}) & 2-Qubit Lindblad ({lindblad}) the kernel proof checks three sample boxes each; that every box passes is not part of it. The controllers are lowered to dual-ISA RV64IM/AArch64 Verified Metal .pcbm.');
  }

  /** Every number of the certificate file that the canvas doesn't draw. */
  function showCertificateFigures() {
    if (!certKvEl) return;
    const c = files.cert;
    const P = c?.quad_lyap;
    const nodes = [];
    for (const [tipK, k, v] of [
      ['ctrl.mlp.sha', 'SHA-256', c?.sha256 ?? MISSING],
      ['ctrl.mlp.cells', 'BaB leaves', fill('{cells} = {decrease} ΔV<0 + {trap} ⊆ B + {outside} ∩ Ω = ∅')],
      ['ctrl.cert.depth', 'BaB depth · margin η', `${plain(c?.depth)} · ${dyadic(c?.eta)}`],
      ['ctrl.cert.domain', 'Domain D ∋ (x, v)', box(c?.domain)],
      ['ctrl.mlp.basin', 'Basin Ω → ball B', `V ≤ ${dyadic(c?.sublevel_c)} → ${box(c?.ball)}`],
      ['ctrl.cert.p', 'P = [p₁₁ p₁₂; · p₂₂]', P ? `[${real(P.p11)} ${real(P.p12)}; · ${real(P.p22)}]` : MISSING],
      ['ctrl.mlp.zoh', 'h · γ · |u|ₘₐₓ', `${dyadic(c?.params?.h)} · ${dyadic(c?.params?.gamma)} · ${dyadic(c?.params?.u_clamp)}`],
      ['ctrl.cert.urange', 'u(Ω) · ReLU switching / off', c?.relu_activity
        ? `[${fig(c.relu_activity.u_min, fixed(4))}, ${fig(c.relu_activity.u_max, fixed(4))}] · ${plain(c.relu_activity.switching_neurons_in_basin)} / ${plain(c.relu_activity.always_off)}` : MISSING],
      ['ctrl.cert.tightest', 'Tightest leaf', box(c?.tightest_box)],
      ['ctrl.cert.passive', 'u ≡ 0: open leaves · max ΔV', c?.passive_baseline
        ? `${plain(c.passive_baseline.passive_open_failures)} · +${fig(c.passive_baseline.passive_worst_dv, fixed(4))}` : MISSING],
    ]) {
      const ek = document.createElement('span'); ek.textContent = k; ek.dataset.tipKey = tipK;
      const ev = document.createElement('span'); ev.textContent = v;
      nodes.push(ek, ev);
    }
    certKvEl.replaceChildren(...nodes);
  }

  let weightRows = [];
  let weightSum = null;
  /** The weights as integers in Q4.11, with what each neuron adds to u right now. */
  function showWeights() {
    if (!wHeadEl || !wBodyEl) return;
    const heads = [['ctrl.w.j', 'j'], ['ctrl.w.w1', 'W₁ⱼₓ'], ['ctrl.w.w1', 'W₁ⱼᵥ'], ['ctrl.w.b1', 'b₁ⱼ'], ['ctrl.w.w2', 'W₂ⱼ'], ['ctrl.w.z', 'zⱼ'], ['ctrl.w.c', 'W₂ⱼ·z⁺ⱼ']];
    wHeadEl.replaceChildren(...heads.map(([tipK, t]) => {
      const th = document.createElement('th'); th.scope = 'col'; th.dataset.tipKey = tipK; th.textContent = t; return th;
    }));
    const net = files.cert?.controller;
    const layer = net?.hidden?.[0];
    weightRows = [];
    weightSum = null;
    const row = (cells) => {
      const tr = document.createElement('tr');
      const tds = cells.map((t) => { const td = document.createElement('td'); td.textContent = t; tr.append(td); return td; });
      wBodyEl.append(tr);
      return tds;
    };
    wBodyEl.replaceChildren();
    if (!layer) { row([MISSING, MISSING, MISSING, MISSING, MISSING, MISSING, MISSING]); return; }
    const lsb = (n) => fig(n, (k) => String(k / LSB).replace('-', '−'));
    layer.weights.forEach(([wx, wv], j) => {
      const b = layer.bias[j];
      const w2 = net.out_weights[j];
      const tds = row([String(j + 1), lsb(wx), lsb(wv), lsb(b), lsb(w2), MISSING, '']);
      const num = document.createElement('span');
      const bar = document.createElement('i');
      bar.className = 'ctrl-w-bar';
      tds[6].append(num, bar);
      weightRows.push({ known: has(wx, wv, b, w2), wx: wx / Q_SCALE, wv: wv / Q_SCALE, b: b / Q_SCALE, w2: w2 / Q_SCALE, z: tds[5], c: num, bar, tr: tds[0].parentElement });
    });
    const out = row(['b₂', '', '', '', lsb(net.out_bias), 'u =', MISSING]);
    out[0].parentElement.className = 'ctrl-w-out';
    weightSum = out[6];
  }

  function syncWeights() {
    if (!weightSum) return;
    const live = sysId === 2 && statsView[12 + 6] <= 0.5;
    const x = statsView[12];
    const v = statsView[13];
    for (const w of weightRows) {
      const z = w.wx * x + w.wv * v + w.b;
      const c = w.w2 * Math.max(0, z);
      const shown = live && w.known;
      w.z.textContent = shown ? z.toFixed(3).replace('-', '−') : MISSING;
      w.c.textContent = shown ? c.toFixed(3).replace('-', '−') : MISSING;
      w.tr.classList.toggle('is-off', shown && z <= 0);
      w.bar.style.width = shown ? `${Math.min(100, Math.abs(c) * 50).toFixed(0)}%` : '0';
      w.bar.classList.toggle('is-neg', c < 0);
    }
    weightSum.textContent = live ? statsView[12 + 3].toFixed(3).replace('-', '−') : MISSING;
  }

  function buildMlpPanel() {
    if (!mlpPanelEl) return;
    const frag = document.createDocumentFragment();
    showMlpFigures();
    const actRow = document.createElement('div');
    actRow.className = 'lab-sb-btns';
    if (onVerifyProof) {
      const bWasm104 = document.createElement('button');
      bWasm104.type = 'button';
      bWasm104.className = 'btn btn-verify';
      bWasm104.textContent = 'VERIFY #104 (4D CARTPOLE)';
      bWasm104.addEventListener('click', () => onVerifyProof('cartpole4d_crown_e4'));
      actRow.append(bWasm104);
    }
    if (onOpenSource) {
      const bLane1P2 = document.createElement('button');
      bLane1P2.type = 'button';
      bLane1P2.className = 'btn btn-verify';
      bLane1P2.dataset.tipKey = 'p2sim.doc';
      bLane1P2.textContent = '6D / SYMPLECTIC / 2-QUBIT RECEIPT';
      bLane1P2.addEventListener('click', () =>
        onOpenSource('docs/research/lane1_phase2_6d_symplectic_quantum_receipt.md', {
          repo: 'forge',
          title: 'Lane 1 Phase 2: 6D Quadrotor, Symplectic & 2-Qubit Lindblad Receipt',
        })
      );
      const bLane1 = document.createElement('button');
      bLane1.type = 'button';
      bLane1.className = 'btn';
      bLane1.dataset.tipKey = 'ctrl.btn.cartpole_doc';
      bLane1.textContent = '4D CARTPOLE RECEIPT';
      bLane1.addEventListener('click', () =>
        onOpenSource('docs/research/lane1_cartpole4d_receipt.md', {
          repo: 'forge',
          title: 'Lane 1 4D CartPole Receipt',
        })
      );
      const bDr = document.createElement('button');
      bDr.type = 'button';
      bDr.className = 'btn';
      bDr.dataset.tipKey = 'soc.btn.dr28f2';
      bDr.textContent = 'DR-20261217-28F2';
      bDr.addEventListener('click', () =>
        onOpenSource('docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md', {
          repo: 'forge',
          title: 'DR-20261217-28F2',
        })
      );
      actRow.append(bLane1P2, bLane1, bDr);
    }
    const aMetal = document.createElement('a');
    aMetal.className = 'btn';
    aMetal.href = '#soc';
    aMetal.dataset.tipKey = 'eng.link.metal';
    aMetal.textContent = 'SILICON & METAL (#SOC) →';
    actRow.appendChild(aMetal);
    frag.append(mlpGridEl, mlpNoteEl, actRow);
    const p2Host = document.createElement('div');
    p2Host.className = 'ctrl-phase2-host';
    frag.append(p2Host, buildNeuralGateFold());
    mlpPanelEl.replaceChildren(frag);
    import(assetUrl('/phase2_sim.js'))
      .then((m) => {
        if (!m || typeof m.mountPhase2DisturbanceSim !== 'function') return;
        phase2SimCtrl?.destroy?.();
        phase2SimCtrl = m.mountPhase2DisturbanceSim(p2Host, { onOpenSource, onVerifyProof });
        phase2SimCtrl?.setPaused?.(paused);
      })
      .catch(() => {});
  }

  /** PP-0260: rounding of a neural controller, and the gate that checks its proof. It loads when the fold opens. */
  function buildNeuralGateFold() {
    const fold = document.createElement('details');
    fold.className = 'ctrl-fold';
    const head = document.createElement('summary');
    head.textContent = 'PP-0260 · NEURAL COMPUTE · SPLIT-K ROUNDING · STAGE-0 PROOF GATE';
    head.dataset.tipKey = 'ctrl.neural_gate';
    const host = document.createElement('div');
    fold.append(head, host);
    let mounted = false;
    fold.addEventListener('toggle', () => {
      if (!fold.open || mounted) return;
      mounted = true;
      Promise.all(['./neural_gate_ui.js', './stage0_lrat.js', './metal_status.js'].map((p) => import(assetUrl(p)))).then(([ng, lrat, status]) => {
        let gate = null;
        let metal = null;
        const ctl = ng.mountNeuralGateWorkbench(host, { getLratWasm: () => gate, getMetalStatus: () => metal, onVerifyProof });
        lrat.loadStage0Gate().then(({ exports }) => { gate = exports; ctl.refresh(); }).catch(() => {});
        status.loadMetalStatus().then((figures) => { metal = figures; ctl.refresh(); });
      }).catch(() => {
        mounted = false;
        host.textContent = 'neural_gate_ui.js could not be loaded. Close and open this part to try again.';
      });
    });
    return fold;
  }

  function buildScopeLedger() {
    if (!ledgerBodyEl) return;
    const frag = document.createDocumentFragment();
    for (const row of SCOPE_LEDGER) {
      const tr = document.createElement('tr');
      const tdId = document.createElement('td');
      tdId.textContent = row.id;
      const tdG = document.createElement('td');
      tdG.className = row.grade === 'NEG CTRL' ? 'c-ax' : row.grade === 'CLAUSES' ? 'c-sorry' : 'c-pure';
      tdG.textContent = row.grade;
      const tdC = document.createElement('td');
      tdC.textContent = row.claim;
      const tdS = document.createElement('td');
      tdS.textContent = fill(row.scope);
      tr.append(tdId, tdG, tdC, tdS);
      frag.appendChild(tr);
    }
    ledgerBodyEl.replaceChildren(frag);
  }

  function buildTraceToggles() {
    if (!traceGroupEl) return;
    const traces = activeTraces();
    const en = activeEnabled();
    const frag = document.createDocumentFragment();
    for (const ig of traces) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `btn ctrl-trace-btn${en.has(ig.id) ? ' active' : ''}`;
      b.dataset.igId = String(ig.id);
      b.setAttribute('aria-pressed', en.has(ig.id) ? 'true' : 'false');
      b.title = `${ig.label} (${ig.tag})`;
      const sw = document.createElement('i');
      sw.className = 'ctrl-swatch';
      sw.style.background = ig.color;
      const sp = document.createElement('span');
      sp.textContent = ig.short;
      b.append(sw, sp);
      b.addEventListener('click', () => {
        if (en.has(ig.id)) {
          if (en.size > 1) en.delete(ig.id);
        } else {
          en.add(ig.id);
        }
        const on = en.has(ig.id);
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        drawAll(true);
      });
      frag.appendChild(b);
    }
    traceGroupEl.replaceChildren(frag);
  }

  function syncModeLabels() {
    const is5B = sysId === 2;
    if (hSliderEl) {
      hSliderEl.disabled = is5B;
      hSliderEl.title = is5B ? 'Fixed to verified ZOH step h = 1/16 (PP-0034)' : 'Integrator step size h';
    }
    if (hValEl) hValEl.textContent = is5B ? 'h = 1/16 [t]' : `h = ${hStep.toFixed(2)} [t]`;
    if (hudK3El) hudK3El.textContent = is5B ? 'LYAPUNOV V(x,v)' : 'VERLET max|ΔH|';
    if (hudK4El) hudK4El.textContent = is5B ? 'CTRL u(x,v)' : 'SHADOW max|ΔH̃|';
    if (phaseHdrEl) {
      phaseHdrEl.textContent = is5B
        ? fill('PHASE-SPACE PORTRAIT (x, v) · Ω₀.₅ · {cells} CELLS · 32 steps/s')
        : 'PHASE-SPACE PORTRAIT (q, p) · H LEVEL SETS · 240 steps/s';
    }
    if (oscHdrEl) {
      oscHdrEl.textContent = is5B
        ? 'DUAL-TRACE OSCILLOSCOPE · log₁₀ V(t) · u(t)'
        : 'DUAL-TRACE OSCILLOSCOPE · ΔH(t) · ΔH̃(t)';
    }
    if (th4El) th4El.textContent = is5B ? 'V(t)' : 'ΔH(t)';
    if (th5El) th5El.textContent = is5B ? 'u(t)' : 'max|ΔH|';
    if (th6El) th6El.textContent = is5B ? 'BASIN / TRAP' : 'max|ΔH̃|';
    explainerEl?.replaceChildren(...equations(sysId, files.cert).map(([tipK, text]) => {
      const line = document.createElement('div');
      line.className = tipK === 'ctrl.eq.units' ? 'fx-t ctrl-eq-units' : 'fx-t';
      line.dataset.tipKey = tipK;
      line.textContent = text;
      return line;
    }));
    buildTraceToggles();
    initMetricsTable();
  }

  function buildPresets() {
    if (!presetGroupEl) return;
    const frag = document.createDocumentFragment();
    for (const pr of PRESETS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn';
      b.textContent = pr.label;
      b.addEventListener('click', () => {
        sysId = pr.sys;
        q0 = pr.q0;
        p0 = pr.p0;
        hStep = pr.h;
        omega = pr.omega;
        if (sysSelectEl) sysSelectEl.value = String(sysId);
        if (hSliderEl && sysId !== 2) hSliderEl.value = String(hStep);
        syncModeLabels();
        resetSim();
      });
      frag.appendChild(b);
    }
    presetGroupEl.replaceChildren(frag);
  }

  function resetSim() {
    contourCacheKey = '';
    wasm.reset(sysId, q0, p0, hStep, omega);
    wasm.step_n(sysId === 2 ? 4 : 12);
    ensureViews();
    drawAll();
  }

  function phaseBounds() {
    if (sysId === 2) return { qMin: -1.15, qMax: 0.90, pMin: -1.15, pMax: 1.15 };
    return sysId === 0
      ? { qMin: -2.2, qMax: 2.2, pMin: -1.7, pMax: 1.7 }
      : { qMin: -2.4, qMax: 2.4, pMin: -2.4, pMax: 2.4 };
  }

  function phaseProj(w, h) {
    const b = phaseBounds();
    const qSpan = b.qMax - b.qMin;
    const pSpan = b.pMax - b.pMin;
    const pad = 14;
    const scale = Math.min((w - pad * 2) / qSpan, (h - pad * 2) / pSpan);
    const cx = w * 0.5;
    const cy = h * 0.5;
    const qMid = (b.qMin + b.qMax) * 0.5;
    const pMid = (b.pMin + b.pMax) * 0.5;
    return {
      b,
      scale,
      toX: (qv) => cx + (qv - qMid) * scale,
      toY: (pv) => cy - (pv - pMid) * scale,
      fromPx: (px, py) => ({ q: qMid + (px - cx) / scale, p: pMid - (py - cy) / scale }),
      qVisMin: qMid - cx / scale,
      qVisMax: qMid + cx / scale,
      pVisMin: pMid - cy / scale,
      pVisMax: pMid + cy / scale,
    };
  }

  // The canvases use the page's text size, so density and zoom reach them too.
  let textPx = 12;
  const readTextPx = () => { textPx = parseFloat(getComputedStyle(rootEl).getPropertyValue('--fs-s')) || 12; };
  const canvasFont = () => `${textPx}px "Google Sans Code", ui-monospace, monospace`;
  readTextPx();

  /** Text on a black plate, kept inside the canvas. */
  function label(ctx, text, x, y, color, w) {
    ctx.font = canvasFont();
    const tw = ctx.measureText(text).width;
    const lx = Math.max(2, Math.min(x, w - tw - 4));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillRect(lx - 2, y - textPx, tw + 4, textPx + 4);
    ctx.fillStyle = color;
    ctx.fillText(text, lx, y);
  }

  /** Numbers on the left and lower edge of the phase plane. */
  function axisNumbers(ctx, w, h, toX, toY, v, names) {
    ctx.font = canvasFont();
    const step = sysId === 2 ? 0.5 : 1;
    const text = (n) => (n === 0 ? '0' : n.toFixed(1).replace('-', '−'));
    const xName = ctx.measureText(names[0]).width + 10;
    for (let g = Math.ceil(v.qVisMin / step) * step; g <= v.qVisMax; g += step) {
      const tw = ctx.measureText(text(g)).width;
      const x = toX(g) - tw / 2;
      if (x > 44 && x + tw < w - xName) label(ctx, text(g), x, h - 5, INK_2, w);
    }
    for (let g = Math.ceil(v.pVisMin / step) * step; g <= v.pVisMax; g += step) {
      const y = toY(g) + textPx * 0.35;
      if (y > textPx * 2 + 8 && y < h - textPx - 8) label(ctx, text(g), 4, y, INK_2, w);
    }
    label(ctx, names[0], w, h - 5, INK_1, w);
    label(ctx, names[1], 4, textPx + 2, INK_1, w);
  }

  function resizeCanvas(cv) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = cv.getBoundingClientRect();
    const w = Math.max(200, Math.floor(rect.width));
    const h = Math.max(140, Math.floor(rect.height));
    const pw = Math.floor(w * dpr);
    const ph = Math.floor(h * dpr);
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
      return { w, h, dpr, resized: true };
    }
    return { w, h, dpr, resized: false };
  }

  function drawLyapEllipse(ctx, cLevel, toX, toY, color, dash, lw) {
    ensureViews();
    const count = Number(wasm.eval_lyap_ellipse(cLevel, 96));
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.setLineDash(dash);
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const px = toX(contourView[i * 2]);
      const py = toY(contourView[i * 2 + 1]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function renderContoursOffscreen(w, h, dpr) {
    const key = `${sysId}:${omega}:${w}:${h}:${dpr}:${Boolean(files.cert)}:${textPx}`;
    if (contourCacheKey === key && contourOffscreen) return contourOffscreen;
    contourCacheKey = key;

    const off = document.createElement('canvas');
    off.width = Math.floor(w * dpr);
    off.height = Math.floor(h * dpr);
    const ctx = off.getContext('2d', { alpha: false });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    const proj = phaseProj(w, h);
    const { b, scale, toX, toY, qVisMin, qVisMax, pVisMin, pVisMax } = proj;

    // Subtle coordinate grid (uniform 1:1 math aspect ratio — never squishes in fullscreen, #34)
    ctx.strokeStyle = '#11161f';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const stepG = sysId === 2 ? 0.25 : 0.5;
    for (let gx = Math.ceil(qVisMin / stepG) * stepG; gx <= qVisMax; gx += stepG) {
      const x = Math.round(toX(gx)) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let gy = Math.ceil(pVisMin / stepG) * stepG; gy <= pVisMax; gy += stepG) {
      const y = Math.round(toY(gy)) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    if (sysId === 2) {
      // Draw the CROWN BaB partition rectangles from /control-cert.json
      const certBundle = files.cert;
      if (certBundle && Array.isArray(certBundle.cells)) {
        for (const c of certBundle.cells) {
          const x1 = toX(c[0]);
          const x2 = toX(c[1]);
          const y1 = toY(c[3]);
          const y2 = toY(c[2]);
          const rw = Math.max(0.5, x2 - x1);
          const rh = Math.max(0.5, y2 - y1);
          const kind = c[4];
          if (kind === 2) {
            ctx.fillStyle = 'rgba(52, 211, 153, 0.07)';
            ctx.fillRect(x1, y1, rw, rh);
            ctx.strokeStyle = 'rgba(52, 211, 153, 0.22)';
            ctx.lineWidth = 0.6;
            ctx.strokeRect(x1, y1, rw, rh);
          } else if (kind === 1) {
            ctx.fillStyle = 'rgba(30, 41, 59, 0.25)';
            ctx.fillRect(x1, y1, rw, rh);
            ctx.strokeStyle = 'rgba(71, 85, 105, 0.25)';
            ctx.lineWidth = 0.5;
            ctx.strokeRect(x1, y1, rw, rh);
          } else {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
            ctx.fillRect(x1, y1, rw, rh);
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(x1, y1, rw, rh);
          }
        }
        // Highlight Plane 2 spot-checked leaf box
        if (certBundle.sample_box) {
          const sb = certBundle.sample_box;
          const sx1 = toX(sb.x.lo / Q_SCALE);
          const sx2 = toX(sb.x.hi / Q_SCALE);
          const sy1 = toY(sb.v.hi / Q_SCALE);
          const sy2 = toY(sb.v.lo / Q_SCALE);
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(sx1, sy1, sx2 - sx1, sy2 - sy1);
        }
      }

      // Domain boundary D = [-0.75, 0.75] x [-1.0, 1.0]
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(toX(-0.75), toY(1.0), toX(0.75) - toX(-0.75), toY(-1.0) - toY(1.0));
      ctx.setLineDash([]);

      // Unstable double-well saddle line at x = -1 (q = 0) — label drawn in drawPhaseSpace below legend box
      const sxSad = Math.round(toX(-1.0)) + 0.5;
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(sxSad, 0);
      ctx.lineTo(sxSad, h);
      ctx.stroke();
      ctx.setLineDash([]);

      // Certified invariant sublevel ellipse Omega_0.5 and post-entry trap V <= 1/64
      drawLyapEllipse(ctx, SUBLEVEL_C, toX, toY, '#34d399', [], 1.8);
      drawLyapEllipse(ctx, TRAP_C, toX, toY, '#38bdf8', [3, 2], 1.3);

      // Principal axes
      ctx.strokeStyle = '#242c38';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(toY(0)) + 0.5);
      ctx.lineTo(w, Math.round(toY(0)) + 0.5);
      ctx.moveTo(Math.round(toX(0)) + 0.5, 0);
      ctx.lineTo(Math.round(toX(0)) + 0.5, h);
      ctx.stroke();

      label(ctx, 'Ω₀.₅  V ≤ 1/2', toX(-0.18), toY(1.0) - 4, '#34d399', w);
      label(ctx, 'V ≤ 1/64', toX(0.1), toY(0.12), '#38bdf8', w);
      label(ctx, 'D', toX(0.75) + 4, toY(-1.0), INK_2, w);
      if (files.cert?.sample_box) label(ctx, 'spot leaf', toX(files.cert.sample_box.x.lo / Q_SCALE), toY(files.cert.sample_box.v.hi / Q_SCALE) - 4, '#fbbf24', w);
      axisNumbers(ctx, w, h, toX, toY, proj, ['x [√(α/β)]', 'v [α/√(βm)]']);

      contourOffscreen = off;
      return off;
    }

    // Track 5A principal axes & conservative Hamiltonian contours
    ctx.strokeStyle = '#242c38';
    ctx.beginPath();
    ctx.moveTo(0, Math.round(toY(0)) + 0.5);
    ctx.lineTo(w, Math.round(toY(0)) + 0.5);
    ctx.moveTo(Math.round(toX(0)) + 0.5, 0);
    ctx.lineTo(Math.round(toX(0)) + 0.5, h);
    ctx.stroke();

    if (sysId === 0) {
      ensureViews();
      const cSteps = Math.max(64, Math.min(512, Math.floor(w / 2) + 1));
      const levels = [-0.2, -0.1, 0.0, 0.25, 0.75, 1.5];
      for (const E of levels) {
        const isSep = E === 0.0;
        const nPts = Number(wasm.eval_duffing_contour(0, omega, E, b.qMin, b.qMax, cSteps));
        ctx.strokeStyle = isSep ? '#334155' : '#161c26';
        ctx.lineWidth = isSep ? 1.25 : 1;
        ctx.setLineDash(isSep ? [5, 4] : []);
        for (const sign of [1, -1]) {
          ctx.beginPath();
          let pen = false;
          for (let k = 0; k < nPts; k++) {
            const pMag = contourView[k];
            if (pMag >= 0) {
              const qVal = b.qMin + (k / (nPts - 1)) * (b.qMax - b.qMin);
              const px = toX(qVal);
              const py = toY(sign * pMag);
              if (!pen) { ctx.moveTo(px, py); pen = true; }
              else ctx.lineTo(px, py);
            } else {
              pen = false;
            }
          }
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
      for (const eq of [
        { q: -1, p: 0, lbl: '(-1,0)', col: '#34d399' },
        { q: 0, p: 0, lbl: 'saddle', col: '#f87171' },
        { q: 1, p: 0, lbl: '(+1,0)', col: '#34d399' },
      ]) {
        const ex = toX(eq.q);
        const ey = toY(eq.p);
        ctx.fillStyle = eq.col;
        ctx.beginPath();
        ctx.arc(ex, ey, 3, 0, Math.PI * 2);
        ctx.fill();
        label(ctx, eq.lbl, ex + 6, ey - 6, eq.col, w);
      }
    } else {
      ctx.strokeStyle = '#161c26';
      ctx.lineWidth = 1;
      for (const E of [0.25, 0.75, 1.5, 2.5]) {
        const rq = Math.sqrt((2 * E) / (omega * omega));
        const rp = Math.sqrt(2 * E);
        ctx.beginPath();
        ctx.ellipse(toX(0), toY(0), rq * scale, rp * scale, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    axisNumbers(ctx, w, h, toX, toY, proj, sysId === 1 ? ['q [ℓ]', 'p [mω₀ℓ]'] : ['q [√(α/β)]', 'p [α√(m/β)]']);

    contourOffscreen = off;
    return off;
  }

  function drawPhaseSpace() {
    ensureViews();
    const { w, h, dpr } = resizeCanvas(phaseCanvas);
    const bg = renderContoursOffscreen(w, h, dpr);
    phaseCtx.setTransform(1, 0, 0, 1, 0, 0);
    phaseCtx.drawImage(bg, 0, 0);
    phaseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const { toX, toY } = phaseProj(w, h);

    const head = Math.floor(statsView[2]);
    const len = Math.floor(statsView[3]);
    const trailLen = Math.min(len, 720);
    const startIdx = (head - trailLen + ringCap) % ringCap;

    const sx0 = toX(statsView[10]);
    const sy0 = toY(statsView[11]);
    phaseCtx.strokeStyle = '#e4e7ec';
    phaseCtx.lineWidth = 1;
    phaseCtx.beginPath();
    phaseCtx.moveTo(sx0 - 5, sy0);
    phaseCtx.lineTo(sx0 + 5, sy0);
    phaseCtx.moveTo(sx0, sy0 - 5);
    phaseCtx.lineTo(sx0, sy0 + 5);
    phaseCtx.stroke();

    const traces = activeTraces();
    const en = activeEnabled();
    const drawOrder = [2, 1, 4, 3, 0];
    for (const id of drawOrder) {
      if (!en.has(id)) continue;
      const ig = traces[id];
      const baseOff = id * ringCap * 4;
      phaseCtx.strokeStyle = ig.color;
      phaseCtx.lineWidth = ig.width;
      phaseCtx.globalAlpha = id === 0 ? 0.96 : 0.78;
      phaseCtx.beginPath();
      let started = false;
      let lastX = 0;
      let lastY = 0;
      for (let k = 0; k < trailLen; k++) {
        const slot = (startIdx + k) % ringCap;
        const idx = baseOff + slot * 4;
        const qv = ringView[idx];
        const pv = ringView[idx + 1];
        if (!Number.isFinite(qv) || !Number.isFinite(pv) || Math.abs(qv) > 20 || Math.abs(pv) > 20) {
          started = false;
          continue;
        }
        const x = toX(qv);
        const y = toY(pv);
        if (!started) { phaseCtx.moveTo(x, y); started = true; }
        else phaseCtx.lineTo(x, y);
        lastX = x;
        lastY = y;
      }
      phaseCtx.stroke();
      phaseCtx.globalAlpha = 1;

      const sb = 12 + id * 7;
      const cq = statsView[sb];
      const cp = statsView[sb + 1];
      const overflow = statsView[sb + 6] > 0.5;
      if (!overflow && Math.abs(cq) <= 10 && Math.abs(cp) <= 10) {
        phaseCtx.fillStyle = ig.color;
        phaseCtx.beginPath();
        phaseCtx.arc(toX(cq), toY(cp), id === 0 ? 4.4 : 3.4, 0, Math.PI * 2);
        phaseCtx.fill();
      } else if (started) {
        phaseCtx.fillStyle = ig.color;
        phaseCtx.fillRect(lastX - 3, lastY - 3, 6, 6);
      }
    }

    phaseCtx.font = canvasFont();
    const legItems = [];
    let maxLegW = 72;
    for (const ig of traces) {
      if (!en.has(ig.id)) continue;
      const sb = 12 + ig.id * 7;
      const ov = statsView[sb + 6] > 0.5;
      const escaped = sysId === 2 && statsView[sb] < -1.0;
      const txt = `${ig.short}${ov ? ' · BLOWUP' : escaped ? ' · x < −1' : ''}`;
      const tw = phaseCtx.measureText(txt).width;
      if (tw > maxLegW) maxLegW = tw;
      legItems.push({ color: ig.color, txt });
    }
    const lineH = textPx + 5;
    let ly = textPx * 2 + 10;
    for (const li of legItems) {
      const x = w - maxLegW - 20;
      label(phaseCtx, li.txt, x + 14, ly, INK_1, w);
      phaseCtx.fillStyle = li.color;
      phaseCtx.fillRect(x, ly - textPx + 3, 8, 8);
      ly += lineH;
    }
    if (sysId === 2) label(phaseCtx, 'saddle x = −1', toX(-1) + 4, h - textPx - 14, '#f87171', w);
  }

  function drawOscilloscope() {
    ensureViews();
    const { w, h, dpr } = resizeCanvas(oscCanvas);
    oscCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    oscCtx.fillStyle = '#000000';
    oscCtx.fillRect(0, 0, w, h);

    oscCtx.font = canvasFont();
    const padL = Math.ceil(oscCtx.measureText(sysId === 2 ? '−4 ' : '−0.0000 ').width) + 10;
    const padR = 12;
    const padT = textPx + 10;
    const padB = textPx + 10;
    const pw = Math.max(40, w - padL - padR);
    const ph = Math.max(40, h - padT - padB);

    const head = Math.floor(statsView[2]);
    const traces = activeTraces();
    const en = activeEnabled();
    let enMask = 0;
    for (const id of en) enMask |= 1 << id;
    const win = Number(wasm.project_osc_bounds(enMask, 512));
    const startIdx = (head - win + ringCap) % ringCap;
    const tEnd = statsView[7];
    const tStart = Math.max(0, tEnd - (win - 1) * hStep);
    const drawTimeAxis = (unitText) => {
      label(oscCtx, tStart.toFixed(1), padL, h - 5, INK_2, w);
      label(oscCtx, ((tStart + tEnd) / 2).toFixed(1), padL + pw / 2 - 14, h - 5, INK_2, w);
      label(oscCtx, `t = ${tEnd.toFixed(1)} ${unitText}`, w, h - 5, INK_1, w);
    };
    const toX = (k) => padL + (win > 1 ? (k / (win - 1)) * pw : 0);

    if (sysId === 2) {
      // V falls by decades, so its axis is log10; u has its own linear strip below.
      const LOG_HI = 2;
      const LOG_LO = -8;
      const hV = Math.floor(ph * 0.66);
      const uTop = padT + hV + textPx + 8;
      const hU = Math.max(20, padT + ph - uTop);
      const toYV = (v) => padT + ((LOG_HI - Math.max(LOG_LO, Math.min(LOG_HI, Math.log10(Math.max(v, 1e-12))))) / (LOG_HI - LOG_LO)) * hV;
      const U_MAX = 2;
      const toYU = (u) => uTop + (0.5 - Math.max(-U_MAX, Math.min(U_MAX, u)) / (2 * U_MAX)) * hU;
      const rule = (y, color, dash = []) => {
        oscCtx.strokeStyle = color;
        oscCtx.lineWidth = 1;
        oscCtx.setLineDash(dash);
        oscCtx.beginPath();
        oscCtx.moveTo(padL, Math.round(y) + 0.5);
        oscCtx.lineTo(w - padR, Math.round(y) + 0.5);
        oscCtx.stroke();
        oscCtx.setLineDash([]);
      };
      for (let e = LOG_LO; e <= LOG_HI; e++) {
        const y = toYV(10 ** e);
        rule(y, '#1f2735');
        if (e % 2 === 0) label(oscCtx, String(e).replace('-', '−'), 4, y + textPx * 0.35, INK_2, w);
      }
      for (const u of [-U_MAX, 0, U_MAX]) {
        rule(toYU(u), '#1f2735');
        label(oscCtx, String(u).replace('-', '−'), 4, toYU(u) + textPx * 0.35, INK_2, w);
      }
      rule(toYV(SUBLEVEL_C), '#34d399', [4, 3]);
      rule(toYV(TRAP_C), '#38bdf8', [4, 3]);

      const trace = (id, field, toY, color, width) => {
        oscCtx.strokeStyle = color;
        oscCtx.lineWidth = width;
        oscCtx.globalAlpha = id === 0 ? 0.96 : 0.78;
        oscCtx.beginPath();
        let pen = false;
        for (let k = 0; k < win; k++) {
          const val = ringView[id * ringCap * 4 + ((startIdx + k) % ringCap) * 4 + field];
          if (!Number.isFinite(val)) { pen = false; continue; }
          if (pen) oscCtx.lineTo(toX(k), toY(val));
          else { oscCtx.moveTo(toX(k), toY(val)); pen = true; }
        }
        oscCtx.stroke();
        oscCtx.globalAlpha = 1;
      };
      for (const id of [2, 1, 4, 3, 0]) if (en.has(id)) trace(id, 2, toYV, traces[id].color, id === 0 ? 2.2 : 1.5);
      for (const id of [4, 1, 0]) if (en.has(id)) trace(id, 3, toYU, traces[id].color, id === 0 ? 1.8 : 1.3);

      label(oscCtx, 'log₁₀ V(x,v)', 4, textPx + 1, INK_1, w);
      label(oscCtx, 'V = 1/2', w, toYV(SUBLEVEL_C) - 4, '#34d399', w);
      label(oscCtx, 'V = 1/64', w, toYV(TRAP_C) - 4, '#38bdf8', w);
      label(oscCtx, 'u(x,v) [√(α³/β)]', padL, uTop - 3, INK_1, w);
      drawTimeAxis('[√(m/α)]');
      return;
    }

    // Track 5A mode: ΔH(t) vs ΔH̃₂(t) — bounds already projected in control.wasm::project_osc_bounds
    const yMax = oscBoundsView[0] || 1e-4;
    const h0 = oscBoundsView[2];
    const hs0 = oscBoundsView[3];

    const toY = (d) => padT + ph * 0.5 - (Math.max(-yMax, Math.min(yMax, d)) / yMax) * (ph * 0.48);

    oscCtx.strokeStyle = '#141a24';
    oscCtx.lineWidth = 1;
    oscCtx.beginPath();
    for (const frac of [0.02, 0.26, 0.5, 0.74, 0.98]) {
      const gy = Math.round(padT + ph * frac) + 0.5;
      oscCtx.moveTo(padL, gy);
      oscCtx.lineTo(w - padR, gy);
    }
    oscCtx.stroke();

    const y0 = Math.round(toY(0)) + 0.5;
    oscCtx.strokeStyle = '#2d3748';
    oscCtx.beginPath();
    oscCtx.moveTo(padL, y0);
    oscCtx.lineTo(w - padR, y0);
    oscCtx.stroke();

    label(oscCtx, `+${fmtSci(yMax)}`, 4, toY(yMax) + textPx * 0.35, INK_2, w);
    label(oscCtx, '0', 4, y0 + textPx * 0.35, INK_2, w);
    label(oscCtx, `−${fmtSci(yMax)}`, 4, toY(-yMax) + textPx * 0.35, INK_2, w);

    for (const id of [2, 1, 4, 3, 0]) {
      if (!en.has(id)) continue;
      const ig = traces[id];
      const baseOff = id * ringCap * 4;
      oscCtx.strokeStyle = ig.color;
      oscCtx.lineWidth = id === 0 ? 2.0 : 1.4;
      oscCtx.globalAlpha = id === 0 ? 0.95 : 0.78;
      oscCtx.beginPath();
      let pen = false;
      for (let k = 0; k < win; k++) {
        const slot = (startIdx + k) % ringCap;
        const dh = ringView[baseOff + slot * 4 + 2] - h0;
        if (!Number.isFinite(dh)) { pen = false; continue; }
        const x = toX(k);
        const y = toY(dh);
        if (!pen) { oscCtx.moveTo(x, y); pen = true; }
        else oscCtx.lineTo(x, y);
      }
      oscCtx.stroke();
      oscCtx.globalAlpha = 1;
    }

    if (en.has(0)) {
      oscCtx.strokeStyle = '#e0f2fe';
      oscCtx.lineWidth = 1.6;
      oscCtx.setLineDash([4, 3]);
      oscCtx.beginPath();
      for (let k = 0; k < win; k++) {
        const slot = (startIdx + k) % ringCap;
        const dhs = ringView[slot * 4 + 3] - hs0;
        const x = toX(k);
        const y = toY(dhs);
        if (k === 0) oscCtx.moveTo(x, y);
        else oscCtx.lineTo(x, y);
      }
      oscCtx.stroke();
      oscCtx.setLineDash([]);
    }

    const eUnit = sysId === 1 ? '[mω₀²ℓ²]' : '[α²/β]';
    label(oscCtx, `— ΔH = H(t) − H₀ ${eUnit}   ┄ ${sysId === 1 ? 'ΔH̃' : 'ΔH̃₂'}`, padL, textPx + 1, INK_1, w);
    drawTimeAxis(sysId === 1 ? '[1/ω₀]' : '[√(m/α)]');
  }

  // Persistent <tr>/<td> cell references built once per mode — zero replaceChildren() on 240Hz rAF!
  let metricsRows = [];
  let lastHudSyncMs = 0;

  function initMetricsTable() {
    metricsRows = [];
    if (!metricsBodyEl) return;
    const traces = activeTraces();
    const frag = document.createDocumentFragment();
    for (const ig of traces) {
      const tr = document.createElement('tr');
      const tdName = document.createElement('td');
      const dot = document.createElement('i');
      dot.className = 'ctrl-swatch';
      dot.style.background = ig.color;
      tdName.append(dot, document.createTextNode(` ${ig.label}`));

      const tdKind = document.createElement('td');
      tdKind.className = ig.kind === 'verified' || ig.kind === 'symplectic' ? 'c-pure' : 'c-ax';
      tdKind.textContent =
        ig.kind === 'verified' ? (files.cert ? 'KERNEL CERT' : 'NO CERTIFICATE') : ig.kind === 'symplectic' ? 'SYMPLECTIC' : 'NEG CTRL';

      const tdQp = document.createElement('td');
      tdQp.className = 'r';
      const td4 = document.createElement('td');
      td4.className = 'r';
      const td5 = document.createElement('td');
      td5.className = 'r';
      const td6 = document.createElement('td');
      td6.className = 'r';

      const is5B = sysId === 2;
      tdQp.dataset.h = is5B ? '(x, v)' : '(q, p)';
      td4.dataset.h = is5B ? 'V(t)' : 'ΔH(t)';
      td5.dataset.h = is5B ? 'u(t)' : 'max|ΔH|';
      tr.append(tdName, tdKind, tdQp, td4, td5, td6);
      frag.appendChild(tr);
      metricsRows.push({
        ig,
        tr,
        tdQp,
        td4,
        td5,
        td6,
        lastTrCls: '',
        lastQp: '',
        last4: '',
        last5: '',
        last5Cls: 'r',
        last6: '',
        last6Cls: 'r',
      });
    }
    metricsBodyEl.replaceChildren(frag);
    lastHudSyncMs = 0;
  }

  function syncHudAndTable(force = false, nowMs = performance.now()) {
    if (!force && nowMs - lastHudSyncMs < 40) return;
    lastHudSyncMs = nowMs;
    ensureViews();
    const steps = Math.floor(statsView[1]);
    const simT = statsView[7];
    const is5B = sysId === 2;
    syncWeights();
    if (hudStepEl) hudStepEl.textContent = steps.toLocaleString();
    if (hudTimeEl) hudTimeEl.textContent = `t = ${simT.toFixed(2)}`;
    if (is5B) {
      if (hudVerletDhEl) hudVerletDhEl.textContent = fmtSci(statsView[12 + 2]);
      if (hudShadowDhEl) hudShadowDhEl.textContent = fmtSci(statsView[12 + 3]);
    } else {
      if (hudVerletDhEl) hudVerletDhEl.textContent = fmtSci(statsView[12 + 4]);
      if (hudShadowDhEl) hudShadowDhEl.textContent = fmtSci(statsView[12 + 5]);
    }
    if (hudFpsEl && currentFps > 0) hudFpsEl.textContent = `${currentFps} FPS`;

    if (metricsRows.length) {
      const en = activeEnabled();
      for (const row of metricsRows) {
        const ig = row.ig;
        const sb = 12 + ig.id * 7;
        const qv = statsView[sb];
        const pv = statsView[sb + 1];
        const vOrH = statsView[sb + 2];
        const uOrHs = statsView[sb + 3];
        const maxDh = statsView[sb + 4];
        const maxDhs = statsView[sb + 5];
        const ov = statsView[sb + 6] > 0.5;

        const trCls = en.has(ig.id) ? '' : 'ctrl-row-dim';
        if (row.lastTrCls !== trCls) {
          row.tr.className = trCls;
          row.lastTrCls = trCls;
        }
        const qpTxt = ov ? 'OVERFLOW' : `${qv.toFixed(2)}, ${pv.toFixed(2)}`;
        if (row.lastQp !== qpTxt) {
          row.tdQp.textContent = qpTxt;
          row.lastQp = qpTxt;
        }

        let t4; let t5; let c5 = 'r'; let t6; let c6 = 'r';
        if (is5B) {
          t4 = ov ? 'BLOWUP' : fmtSci(vOrH);
          t5 = ov ? '—' : fmtSci(uOrHs);
          const inBall = Math.abs(qv) <= BALL_R && Math.abs(pv) <= BALL_R;
          const inTrap = !ov && vOrH <= TRAP_C;
          const escaped = ov || qv < -1.0 || vOrH > SUBLEVEL_C;
          if (inBall) {
            c6 = 'r c-pure';
            t6 = 'IN B₀.₀₆₂₅';
          } else if (inTrap) {
            c6 = 'r c-live';
            t6 = 'V ≤ 1/64';
          } else if (escaped) {
            c6 = 'r c-ax';
            t6 = qv < -1.0 ? 'ESCAPED' : 'V > 0.5';
          } else {
            t6 = 'IN Ω₀.₅';
          }
        } else {
          t4 = ov ? 'BLOWUP' : fmtSci(vOrH - statsView[8]);
          c5 = `r ${ig.kind === 'symplectic' ? 'c-pure' : 'c-ax'}`;
          t5 = ov ? '>1e5' : fmtSci(maxDh);
          t6 = ig.id === 0 ? fmtSci(maxDhs) : '—';
        }

        if (row.last4 !== t4) { row.td4.textContent = t4; row.last4 = t4; }
        if (row.last5Cls !== c5) { row.td5.className = c5; row.last5Cls = c5; }
        if (row.last5 !== t5) { row.td5.textContent = t5; row.last5 = t5; }
        if (row.last6Cls !== c6) { row.td6.className = c6; row.last6Cls = c6; }
        if (row.last6 !== t6) { row.td6.textContent = t6; row.last6 = t6; }
      }
    }
  }

  function drawAll(forceHud = true, nowMs = performance.now()) {
    drawPhaseSpace();
    drawOscilloscope();
    syncHudAndTable(forceHud, nowMs);
  }

  function frame(now) {
    rafId = 0;
    if (paused || !running || (typeof document !== 'undefined' && document.hidden)) return;
    if (!lastFrameMs) lastFrameMs = now;
    const dtMs = Math.min(50, Math.max(0, now - lastFrameMs));
    lastFrameMs = now;

    fpsCount++;
    fpsTimer += dtMs;
    if (fpsTimer >= 500) {
      currentFps = Math.round((fpsCount * 1000) / fpsTimer);
      fpsCount = 0;
      fpsTimer = 0;
    }

    const targetHz = sysId === 2 ? 32 : 240;
    stepAccum += (dtMs / 1000) * targetHz;
    const nSteps = Math.min(12, Math.floor(stepAccum));
    if (nSteps > 0) {
      stepAccum -= nSteps;
      wasm.step_n(nSteps);
    }
    drawAll(false, now);
    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (paused || !running || rafId || (typeof document !== 'undefined' && document.hidden)) return;
    lastFrameMs = 0;
    rafId = requestAnimationFrame(frame);
  }

  const onVisChange = () => {
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else if (!paused && running) {
      startLoop();
    }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisChange);
  }

  phaseCanvas.addEventListener('pointerdown', (e) => {
    const rect = phaseCanvas.getBoundingClientRect();
    const { fromPx } = phaseProj(Math.max(200, Math.floor(rect.width)), Math.max(140, Math.floor(rect.height)));
    const pt = fromPx(e.clientX - rect.left, e.clientY - rect.top);
    q0 = pt.q;
    p0 = pt.p;
    resetSim();
  });

  if (sysSelectEl) {
    sysSelectEl.value = String(sysId);
    sysSelectEl.addEventListener('change', () => {
      const v = Number(sysSelectEl.value);
      sysId = v === 2 ? 2 : v === 1 ? 1 : 0;
      if (sysId === 2) {
        q0 = 0.52; p0 = -0.42; hStep = 0.0625;
      } else if (sysId === 1) {
        q0 = 1.25; p0 = 0.0; hStep = 0.35;
      } else {
        q0 = 1.35; p0 = 0.25; hStep = 0.14;
      }
      if (hSliderEl && sysId !== 2) hSliderEl.value = String(hStep);
      syncModeLabels();
      resetSim();
    });
  }

  if (hSliderEl) {
    hSliderEl.addEventListener('input', () => {
      if (sysId === 2) return;
      hStep = Number(hSliderEl.value) || 0.12;
      if (hValEl) hValEl.textContent = `h = ${hStep.toFixed(2)} [t]`;
      resetSim();
    });
  }

  if (playBtn) {
    playBtn.addEventListener('click', () => {
      running = !running;
      playBtn.textContent = running ? 'PAUSE' : 'PLAY';
      playBtn.setAttribute('aria-pressed', running ? 'true' : 'false');
      if (running) startLoop();
      else if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
        drawAll(true);
      }
    });
  }

  if (stepBtn) {
    stepBtn.addEventListener('click', () => {
      running = false;
      if (playBtn) {
        playBtn.textContent = 'PLAY';
        playBtn.setAttribute('aria-pressed', 'false');
      }
      wasm.step_n(1);
      drawAll();
    });
  }

  if (resetBtn) resetBtn.addEventListener('click', () => resetSim());
  if (liveBtn) liveBtn.addEventListener('click', () => setLiveStream(!liveOn));

  const indexJumpBtn = q('ctrl-open-index');
  if (indexJumpBtn && onOpenInIndex) {
    indexJumpBtn.addEventListener('click', () =>
      onOpenInIndex(sysId === 2 ? 'PhysProof.Targets.NeuralControl' : 'PhysProof.Physics.Classical.Symplectic')
    );
  }

  buildPresets();
  syncModeLabels();
  buildProofCards();
  syncCtrlProofMeter();
  buildScopeLedger();
  showCertificateFigures();
  showWeights();
  buildMlpPanel();
  resetSim();

  showCertificate();

  /** On return to the view: asks again for the files that failed and shows what they say. */
  async function retryMissingFiles() {
    if (Object.values(files).every(Boolean) || !(await loadMissingFiles())) return;
    showCertificate();
    for (const showTexts of proofTexts) showTexts();
    syncCtrlProofMeter();
    buildScopeLedger();
    showMlpFigures();
    showCertificateFigures();
    showWeights();
    syncModeLabels();
    drawAll(true);
  }

  if (playBtn && !running) {
    playBtn.textContent = 'PLAY';
    playBtn.setAttribute('aria-pressed', 'false');
  }
  startLoop();

  return {
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      phase2SimCtrl?.setPaused?.(paused);
      trainCtrl?.setPaused?.(paused);
      if (paused) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (liveWs) {
          try { liveWs.close(); } catch (_) {}
          liveWs = null;
        }
      } else {
        retryMissingFiles();
        drawAll(true);
        startLoop();
        if (liveOn && !liveWs) setLiveStream(true);
      }
    },
    destroy() {
      trainCtrl?.destroy?.();
      phase2SimCtrl?.destroy?.();
    },
  };
}
