// Lazy-loaded Offline-First 240Hz Symplectic Mechanics & Verified Neural ZOH Control Laboratory
// Pure Canvas2D v1 · control.wasm (5.7 KB) + 592-cell Q4.11 CROWN overlay + nanoda_lib Two-Plane · 0 DO writes offline.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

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
    title: 'Q4.11 Neural ZOH Spot-Check (1/592)',
    decl: 'PhysProof.NeuralControl.DuffingCert.duffing_leaf_spot_check',
    fullDecl: 'PhysProof.NeuralControl.DuffingCert.duffing_neural_zoh_practical_stability',
    url: '/proof-neural_duffing_leaf_spot.ndjson.gz',
    note: '1/592 Cell Verified (<70ms) · Global nanoda Checked · SHA-256 3cebea99…',
  },
  {
    key: 'neural_duffing_1lsb_tamper',
    kind: 'NEG CTRL',
    fast: true,
    tag: 'PP-0148',
    title: '1-LSB (-1/2048) Weight Tamper Rejected',
    decl: 'PhysProof.NeuralControl.DuffingCert.duffing_1lsb_tamper_rejected',
    fullDecl: 'PhysProof.NeuralControl.DuffingCert.duffing_1lsb_tamper_rejected',
    url: '/proof-neural_duffing_1lsb_tamper.ndjson.gz',
    note: 'Perturbing outBias by −1/2048 fails checkLeafPath on tightest leaf (axioms=[]).',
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
    note: 'Removing the Q4.11 ReLU MLP fails Lyapunov decrease on exact same cell.',
  },
  {
    key: 'neural_duffing_whole_tree',
    kind: 'FULL 592',
    fast: false,
    tag: 'PP-0147',
    title: 'Full 592-Cell CROWN BaB Tree (16 Shards)',
    decl: 'PhysProof.NeuralControl.DuffingCert.duffing_cert_tree_ok',
    fullDecl: 'PhysProof.NeuralControl.DuffingCert.duffing_cert_tree_ok',
    url: '/proof-neural_duffing_whole_tree.ndjson.gz',
    note: 'Whole-domain 592-cell gap-free check (~20s in Web Worker · 133 KB · 0 stack trap).',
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
    note: 'Kick-drift-kick preserves canonical 2-form ω (det = 1).',
  },
  {
    key: 'symplectic_verlet_shadow',
    kind: 'POSITIVE',
    fast: true,
    tag: 'PP-0032',
    title: 'HO Modified (Shadow) Hamiltonian',
    decl: 'PhysProof.Symplectic.KernelClosures.verletHO_shadow_iterate_kernel',
    fullDecl: 'PhysProof.Symplectic.verletHO_energy_bounded_all_time',
    url: '/proof-symplectic_verlet_shadow.ndjson.gz',
    note: 'Exact invariant H̃(q,p;h) for all k ∈ ℕ; bounds |H_k − H_0|.',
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
    note: '3-stage symmetric Verlet composition preserves ω; O(h⁵) on HO.',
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
    title: 'Discrete Noether Telescoping',
    decl: 'PhysProof.Symplectic.KernelClosures.discrete_noether_telescoping_kernel',
    fullDecl: 'PhysProof.DiscreteMechanics.discrete_noether_telescoping',
    url: '/proof-symplectic_discrete_noether.ndjson.gz',
    note: 'DEL + L_d symmetry enforces exact discrete momentum conservation.',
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
    note: 'Amplification |R(i)|² = 569/576 < 1 (axioms = []).',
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
    note: 'h(q)=½+½q² breaks canonical 2-form: det(DΦ) = 9/4 ≠ 1.',
  },
];

const SCOPE_LEDGER = [
  { id: 'PP-0034', grade: 'WHOLE', claim: 'Duffing Q4.11 Neural ZOH', scope: 'All-time Ω₀.₅ invariance, finite-time hit of excluded ball B₀.₀₆₂₅(0), ultimate V≤1/64 (592 CROWN cells, h=1/16, γ=127/128).' },
  { id: 'PP-0145', grade: 'PURE', claim: 'Dissipative ZOH → Verlet', scope: 'Exact identity at γ=1, u≡0 linking Track 5B map to Track 5A Störmer–Verlet (respects Liouville: det=γ²<1).' },
  { id: 'PP-0148–9', grade: 'NEG CTRL', claim: '1-LSB Tamper & Passive u=0', scope: 'Kernel-proved rejection of −1/2048 bias tamper & u≡0 on tightest cell.' },
  { id: 'PP-0030', grade: 'WHOLE', claim: 'Störmer–Verlet Symplecticity', scope: 'General C² separable H = T(p)+V(q) over complete real IPS (Fin n → ℝ).' },
  { id: 'PP-0031', grade: 'CLAUSES', claim: 'Yoshida 4th Composition', scope: 'General C² symplecticity proved; O(h⁵) one-step accuracy proved on HO.' },
  { id: 'PP-0032', grade: 'WHOLE', claim: 'HO Shadow Hamiltonian Bound', scope: 'Exact H̃_HO invariant for |hω|<2; no Gevrey BEA or nonlinear exact H overclaim.' },
  { id: 'PP-0033', grade: 'WHOLE', claim: 'Multi-DOF Discrete Noether', scope: 'Exact telescoping p_d conservation + ℝⁿ translation & SO(2) angular momentum.' },
  { id: 'PP-0142–4', grade: 'NEG CTRL', claim: 'Euler / RK4 / Adaptive-h', scope: 'Kernel-proved blowup, non-symplecticity (569/576), and det=9/4 counterexample.' },
];

const Q_SCALE = 1048576;
const LYAP_P11 = 1793024 / Q_SCALE;
const LYAP_P12 = 613376 / Q_SCALE;
const LYAP_P22 = 808448 / Q_SCALE;
const SUBLEVEL_C = 0.5;
const TRAP_C = 1 / 64;
const BALL_R = 0.0625;

function fmtSci(v) {
  if (!Number.isFinite(v)) return '∞';
  const a = Math.abs(v);
  if (a === 0) return '0.0000';
  if (a >= 1e-3 && a < 1e4) return v.toFixed(4);
  return v.toExponential(2);
}

function fmtMs(ms) {
  const v = Number(ms);
  if (!Number.isFinite(v) || v < 0) return '0ms';
  if (v >= 1000) return `${(v / 1000).toFixed(2)}s`;
  if (v >= 10) return `${Math.round(v)}ms`;
  return `${v.toFixed(1)}ms`;
}

async function loadControlWasm() {
  const url = assetUrl('/control.wasm');
  if (typeof WebAssembly.instantiateStreaming === 'function') {
    try {
      const { instance } = await WebAssembly.instantiateStreaming(fetch(url), {});
      return instance;
    } catch (_) {}
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch /control.wasm (HTTP ${res.status})`);
  const bytes = await res.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return instance;
}

async function loadCertBundle() {
  try {
    const res = await fetch(assetUrl('/control-cert.json'));
    if (!res.ok) return null;
    return await res.json();
  } catch (_) {
    return null;
  }
}

export async function mountControlLab(rootEl, { onVerifyProof = null, onOpenInIndex = null } = {}) {
  const q = (id) => rootEl.querySelector(`#${id}`);

  const statusEl = q('ctrl-status');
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
  const verifyBannerEl = q('ctrl-verify-banner');
  const ledgerBodyEl = q('ctrl-ledger-body');

  const [instance, certBundle] = await Promise.all([loadControlWasm(), loadCertBundle()]);
  const wasm = instance.exports;
  const ringCap = Number(wasm.ring_cap());
  const numInt = Number(wasm.num_integrators());
  const ringPtr = Number(wasm.ring_ptr());
  const statsPtr = Number(wasm.stats_ptr());

  let ringView = new Float64Array(wasm.memory.buffer, ringPtr, numInt * ringCap * 4);
  let statsView = new Float64Array(wasm.memory.buffer, statsPtr, 48);

  const ensureViews = () => {
    if (ringView.buffer !== wasm.memory.buffer) {
      ringView = new Float64Array(wasm.memory.buffer, ringPtr, numInt * ringCap * 4);
      statsView = new Float64Array(wasm.memory.buffer, statsPtr, 48);
    }
  };

  let sysId = 2;
  let q0 = 0.52;
  let p0 = -0.42;
  let hStep = 0.0625;
  let omega = 1.0;
  let running = true;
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

  function setLiveStream(enable) {
    liveOn = Boolean(enable);
    if (liveBtn) {
      liveBtn.textContent = liveOn ? 'LIVE: room=control' : 'LIVE: OFF';
      liveBtn.classList.toggle('active', liveOn);
      liveBtn.setAttribute('aria-pressed', liveOn ? 'true' : 'false');
    }
    if (!liveOn) {
      if (liveWs) {
        try { liveWs.close(); } catch (_) {}
        liveWs = null;
      }
      if (modePillEl) {
        modePillEl.textContent = 'KERNEL VERIFIED · 0 DO WRITES';
        modePillEl.className = 'pill c-pure';
      }
      if (t5bStripEl && certBundle) {
        t5bStripEl.className = 'ctrl-verify-banner c-pure';
        t5bStripEl.textContent = `KERNEL VERIFIED · Q4.11 WIDTH-8 ReLU · ${certBundle.leaves_count} CELLS · SHA-256 ${certBundle.sha256.slice(0, 12)}… · TWO-PLANE (1/${certBundle.leaves_count} SPOT <70ms + GLOBAL NANODA CHECKED)`;
      }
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
          modePillEl.textContent = 'LIVE room=control · IDLE (0 ACTIVE GPU)';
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
              const isVerified = txt.includes('KERNEL VERIFIED') && !txt.includes('UNVERIFIED');
              t5bStripEl.className = isVerified ? 'ctrl-verify-banner c-pure' : 'ctrl-verify-banner c-sorry';
              t5bStripEl.textContent = isVerified
                ? `KERNEL VERIFIED · ${txt.slice(0, 140)}`
                : `UNVERIFIED / CANDIDATE · ${txt.slice(0, 140)}`;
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

  // Local dedicated kernel.wasm worker for inline nanoda_lib verification
  let kWorker = null;
  let kReqId = 0;
  const kPending = new Map();
  let batchBusy = false;

  function ensureKernelWorker() {
    if (!kWorker) {
      kWorker = new Worker(assetUrl('/kernel_worker.js'), { type: 'module' });
      kWorker.addEventListener('message', (ev) => {
        const msg = ev.data;
        if (!msg || msg.id == null) return;
        const cb = kPending.get(msg.id);
        if (cb) cb(msg);
      });
      kWorker.addEventListener('error', (ev) => {
        const err = ev?.message || 'kernel_worker error';
        for (const [id, cb] of kPending.entries()) {
          kPending.delete(id);
          cb({ id, type: 'error', error: err });
        }
      });
    }
    return kWorker;
  }

  function runSingleProof(item, btnEl, metaEl) {
    return new Promise((resolve) => {
      const id = ++kReqId;
      btnEl.disabled = true;
      btnEl.textContent = item.fast ? 'CHECKING…' : 'CHECKING 592…';
      btnEl.className = 'btn btn-xs btn-verify is-busy';
      kPending.set(id, (msg) => {
        if (msg.type === 'progress') {
          const pct = msg.total ? Math.round((100 * msg.checked) / msg.total) : 0;
          btnEl.textContent = `${pct}%…`;
          return;
        }
        if (msg.type === 'stage') {
          if (msg.stage === 'decompressing') btnEl.textContent = 'UNZIP…';
          return;
        }
        kPending.delete(id);
        btnEl.disabled = false;
        if (msg.type === 'done' && msg.report?.ok) {
          const ms = msg.timings?.verifyMs ?? 0;
          const decls = msg.report.decls_checked ?? msg.report.num_decls ?? 0;
          const ax = Array.isArray(msg.report.axioms) ? msg.report.axioms : [];
          btnEl.className = 'btn btn-xs btn-verify is-done';
          btnEl.textContent = `✓ ${fmtMs(ms)}`;
          if (metaEl) {
            metaEl.textContent = `OK · ${decls} decls · axioms=[${ax.length ? ax.join(', ') : '∅'}]`;
            metaEl.className = 'ctrl-proof-meta c-pure';
          }
          resolve({ ok: true, ms, decls });
        } else {
          btnEl.className = 'btn btn-xs';
          btnEl.textContent = 'ERR · RETRY';
          if (metaEl) {
            metaEl.textContent = msg.error || msg.report?.error || 'Verification failed';
            metaEl.className = 'ctrl-proof-meta c-ax';
          }
          resolve({ ok: false, ms: 0, decls: 0 });
        }
      });
      ensureKernelWorker().postMessage({ id, url: item.url, targetDecl: item.decl });
    });
  }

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
        item.kind === 'NEG CTRL' ? 'pill c-ax' : item.kind === 'FULL 592' ? 'pill c-live' : 'pill c-pure';
      badge.textContent = `${item.tag} · ${item.kind}`;
      const title = document.createElement('span');
      title.className = 'ctrl-proof-title';
      title.textContent = item.title;
      top.append(badge, title);

      const note = document.createElement('div');
      note.className = 'ctrl-proof-note';
      note.textContent = item.note;

      const foot = document.createElement('div');
      foot.className = 'ctrl-proof-foot';
      const meta = document.createElement('span');
      meta.className = 'ctrl-proof-meta';
      meta.textContent = item.fullDecl.replace(/^PhysProof\./, '');
      const actions = document.createElement('span');
      actions.className = 'ctrl-proof-btns';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-xs btn-verify';
      btn.textContent = item.fast ? '⚡ VERIFY' : '⚡ VERIFY 592';
      btn.title = `Verify ${item.decl} in browser nanoda_lib kernel.wasm`;
      btn.addEventListener('click', () => runSingleProof(item, btn, meta));

      if (onVerifyProof) {
        const inspectBtn = document.createElement('button');
        inspectBtn.type = 'button';
        inspectBtn.className = 'btn btn-xs';
        inspectBtn.textContent = 'DRAWER';
        inspectBtn.title = 'Open full proof certificate in Kernel Verifier drawer';
        inspectBtn.addEventListener('click', () => onVerifyProof(item.key));
        actions.append(btn, inspectBtn);
      } else {
        actions.append(btn);
      }

      foot.append(meta, actions);
      card.append(top, note, foot);
      frag.appendChild(card);
      entries.push({ item, btn, meta });
    }
    proofListEl.replaceChildren(frag);

    if (verifyAllBtn) {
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
            sumMs += r.ms;
            sumDecls += r.decls;
          }
        }
        batchBusy = false;
        verifyAllBtn.disabled = false;
        verifyAllBtn.textContent = `⚡ VERIFY FAST ${fastEntries.length}`;
        if (verifyBannerEl) {
          verifyBannerEl.hidden = false;
          verifyBannerEl.className =
            okN === fastEntries.length ? 'ctrl-verify-banner c-pure' : 'ctrl-verify-banner c-ax';
          verifyBannerEl.textContent =
            okN === fastEntries.length
              ? `✓ ${okN}/${fastEntries.length} TRACK 5B+5A CLOSURES VERIFIED ON YOUR CPU (${sumDecls.toLocaleString()} decls · ${fmtMs(sumMs)} nanoda_lib)`
              : `VERIFIED ${okN}/${fastEntries.length} CLOSURES (${fmtMs(sumMs)})`;
        }
      });
    }
  }

  function buildScopeLedger() {
    if (!ledgerBodyEl) return;
    const frag = document.createDocumentFragment();
    for (const row of SCOPE_LEDGER) {
      const tr = document.createElement('tr');
      const tdId = document.createElement('td');
      tdId.textContent = row.id;
      const tdG = document.createElement('td');
      tdG.className = row.grade === 'WHOLE' || row.grade === 'PURE' ? 'c-pure' : row.grade === 'NEG CTRL' ? 'c-ax' : 'c-sorry';
      tdG.textContent = row.grade;
      const tdC = document.createElement('td');
      tdC.textContent = row.claim;
      const tdS = document.createElement('td');
      tdS.textContent = row.scope;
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
      b.className = `fbtn ctrl-trace-btn${en.has(ig.id) ? ' active' : ''}`;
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
        drawAll();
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
    if (hValEl) hValEl.textContent = is5B ? 'h=1/16 (ZOH)' : `h=${hStep.toFixed(2)}`;
    if (hudK3El) hudK3El.textContent = is5B ? 'LYAPUNOV V(x,v)' : 'VERLET max|ΔH|';
    if (hudK4El) hudK4El.textContent = is5B ? 'CTRL u(x,v)' : 'SHADOW max|ΔH̃|';
    if (phaseHdrEl) {
      phaseHdrEl.textContent = is5B
        ? '240HZ PHASE-SPACE PORTRAIT (x=q−1, v) · 592-CELL Q4.11 CROWN BASIN Ω₀.₅ vs PASSIVE u=0'
        : '240HZ PHASE-SPACE PORTRAIT (q, p) · SYMPLECTIC vs NON-SYMPLECTIC CONTROLS';
    }
    if (oscHdrEl) {
      oscHdrEl.textContent = is5B
        ? 'DUAL-TRACE OSCILLOSCOPE · LYAPUNOV V(t) (Ω₀.₅ & V≤1/64 TRAP) vs Q4.11 u(t)'
        : 'DUAL-TRACE OSCILLOSCOPE · EXACT H(t) vs MODIFIED SHADOW HAMILTONIAN H̃₂(t)';
    }
    if (th4El) th4El.textContent = is5B ? 'V(t)' : 'ΔH(t)';
    if (th5El) th5El.textContent = is5B ? 'u(t)' : 'max|ΔH|';
    if (th6El) th6El.textContent = is5B ? 'BASIN / TRAP' : 'max|ΔH̃|';
    buildTraceToggles();
  }

  function buildPresets() {
    if (!presetGroupEl) return;
    const frag = document.createDocumentFragment();
    for (const pr of PRESETS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-xs';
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
    // Eigendecomposition of 2x2 symmetric P = [[p11, p12], [p12, p22]]
    const tr = LYAP_P11 + LYAP_P22;
    const det = LYAP_P11 * LYAP_P22 - LYAP_P12 * LYAP_P12;
    const disc = Math.sqrt(Math.max(0, 0.25 * tr * tr - det));
    const l1 = 0.5 * tr + disc;
    const l2 = 0.5 * tr - disc;
    const theta = 0.5 * Math.atan2(2 * LYAP_P12, LYAP_P11 - LYAP_P22);
    const r1 = Math.sqrt(cLevel / l1);
    const r2 = Math.sqrt(cLevel / l2);
    const ct = Math.cos(theta);
    const st = Math.sin(theta);

    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.setLineDash(dash);
    ctx.beginPath();
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const u = r1 * Math.cos(a);
      const wv = r2 * Math.sin(a);
      const x = ct * u - st * wv;
      const v = st * u + ct * wv;
      const px = toX(x);
      const py = toY(v);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function renderContoursOffscreen(w, h, dpr) {
    const key = `${sysId}:${omega}:${w}:${h}:${dpr}:${certBundle ? certBundle.leaves_count : 0}`;
    if (contourCacheKey === key && contourOffscreen) return contourOffscreen;
    contourCacheKey = key;

    const off = document.createElement('canvas');
    off.width = Math.floor(w * dpr);
    off.height = Math.floor(h * dpr);
    const ctx = off.getContext('2d', { alpha: false });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    const b = phaseBounds();
    const toX = (qv) => ((qv - b.qMin) / (b.qMax - b.qMin)) * w;
    const toY = (pv) => h - ((pv - b.pMin) / (b.pMax - b.pMin)) * h;

    // Subtle coordinate grid
    ctx.strokeStyle = '#11161f';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const stepG = sysId === 2 ? 0.25 : 0.5;
    for (let gx = Math.ceil(b.qMin / stepG) * stepG; gx <= b.qMax; gx += stepG) {
      const x = Math.round(toX(gx)) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let gy = Math.ceil(b.pMin / stepG) * stepG; gy <= b.pMax; gy += stepG) {
      const y = Math.round(toY(gy)) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    if (sysId === 2) {
      // Draw verified 592-cell CROWN BaB partition rectangles from /control-cert.json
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

      // Unstable double-well saddle line at x = -1 (q = 0)
      const sxSad = Math.round(toX(-1.0)) + 0.5;
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(sxSad, 0);
      ctx.lineTo(sxSad, h);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#f87171';
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText('saddle x=−1', sxSad + 4, 28);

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

      ctx.fillStyle = '#34d399';
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText('Ω₀.₅ (V ≤ 0.5)', toX(0.32), toY(0.78));
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('B₀.₀₆₂₅ / V≤1/64', toX(0.08), toY(-0.14));
      ctx.fillStyle = '#64748b';
      ctx.font = '11px ui-monospace, monospace';
      ctx.fillText('x = q − 1 →', w - 88, toY(0) - 6);
      ctx.fillText('↑ v (velocity)', toX(0) + 6, 14);
      ctx.fillText('CLICK INSIDE Ω₀.₅ TO TEST VERIFIED Q4.11 vs PASSIVE u=0', 10, h - 10);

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
      const levels = [-0.2, -0.1, 0.0, 0.25, 0.75, 1.5];
      for (const E of levels) {
        const isSep = E === 0.0;
        ctx.strokeStyle = isSep ? '#334155' : '#161c26';
        ctx.lineWidth = isSep ? 1.25 : 1;
        ctx.setLineDash(isSep ? [5, 4] : []);
        for (const sign of [1, -1]) {
          ctx.beginPath();
          let pen = false;
          for (let px = 0; px <= w; px += 2) {
            const qv = b.qMin + (px / w) * (b.qMax - b.qMin);
            const vq = -0.5 * qv * qv + 0.25 * qv * qv * qv * qv;
            const rad = 2 * (E - vq);
            if (rad >= 0) {
              const py = toY(sign * Math.sqrt(rad));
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
        ctx.fillStyle = '#576070';
        ctx.font = '10px ui-monospace, monospace';
        ctx.fillText(eq.lbl, ex + 5, ey - 5);
      }
    } else {
      ctx.strokeStyle = '#161c26';
      ctx.lineWidth = 1;
      for (const E of [0.25, 0.75, 1.5, 2.5]) {
        const rq = Math.sqrt((2 * E) / (omega * omega));
        const rp = Math.sqrt(2 * E);
        ctx.beginPath();
        ctx.ellipse(toX(0), toY(0), (rq / (b.qMax - b.qMin)) * w, (rp / (b.pMax - b.pMin)) * h, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '11px ui-monospace, monospace';
    ctx.fillText('q (position) →', w - 98, toY(0) - 6);
    ctx.fillText('↑ p (momentum)', toX(0) + 6, 14);
    ctx.fillText('CLICK PHASE PLANE TO RE-SEED (q₀, p₀)', 10, h - 10);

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

    const b = phaseBounds();
    const toX = (qv) => ((qv - b.qMin) / (b.qMax - b.qMin)) * w;
    const toY = (pv) => h - ((pv - b.pMin) / (b.pMax - b.pMin)) * h;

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

    phaseCtx.font = '11px ui-monospace, monospace';
    let ly = 16;
    for (const ig of traces) {
      if (!en.has(ig.id)) continue;
      const sb = 12 + ig.id * 7;
      const ov = statsView[sb + 6] > 0.5;
      const escaped = sysId === 2 && statsView[sb] < -1.0;
      phaseCtx.fillStyle = ig.color;
      phaseCtx.fillRect(10, ly - 8, 8, 8);
      phaseCtx.fillStyle = '#e4e7ec';
      phaseCtx.fillText(`${ig.short}${ov ? ' [BLOWUP]' : escaped ? ' [SADDLE ESCAPE]' : ''}`, 23, ly);
      ly += 15;
    }
  }

  function drawOscilloscope() {
    ensureViews();
    const { w, h, dpr } = resizeCanvas(oscCanvas);
    oscCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    oscCtx.fillStyle = '#000000';
    oscCtx.fillRect(0, 0, w, h);

    const padL = 56;
    const padR = 12;
    const padT = 18;
    const padB = 20;
    const pw = Math.max(40, w - padL - padR);
    const ph = Math.max(40, h - padT - padB);

    const head = Math.floor(statsView[2]);
    const len = Math.floor(statsView[3]);
    const win = Math.min(len, 512);
    const startIdx = (head - win + ringCap) % ringCap;
    const toX = (k) => padL + (win > 1 ? (k / (win - 1)) * pw : 0);

    const traces = activeTraces();
    const en = activeEnabled();

    if (sysId === 2) {
      // Track 5B mode: Plot Lyapunov V(t) (solid, [0..vMax]) + verified u(t) (dashed cyan)
      let vMax = Math.max(0.55, statsView[8] * 1.15);
      for (const id of [0, 1, 2, 3, 4]) {
        if (!en.has(id)) continue;
        const baseOff = id * ringCap * 4;
        for (let k = 0; k < win; k++) {
          const slot = (startIdx + k) % ringCap;
          const vv = ringView[baseOff + slot * 4 + 2];
          if (Number.isFinite(vv) && vv < 4.0 && vv > vMax) vMax = vv;
        }
      }
      vMax *= 1.08;
      const toYV = (v) => padT + ph - (Math.max(0, Math.min(vMax, v)) / vMax) * ph;

      oscCtx.strokeStyle = '#141a24';
      oscCtx.lineWidth = 1;
      oscCtx.beginPath();
      for (const frac of [0.0, 0.25, 0.5, 0.75, 1.0]) {
        const gy = Math.round(padT + ph * frac) + 0.5;
        oscCtx.moveTo(padL, gy);
        oscCtx.lineTo(w - padR, gy);
      }
      oscCtx.stroke();

      // Reference lines: Omega_0.5 (c = 0.5) and ultimate trap (c_trap = 1/64)
      const yC = Math.round(toYV(SUBLEVEL_C)) + 0.5;
      oscCtx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
      oscCtx.setLineDash([4, 3]);
      oscCtx.beginPath();
      oscCtx.moveTo(padL, yC);
      oscCtx.lineTo(w - padR, yC);
      oscCtx.stroke();

      const yTrap = Math.round(toYV(TRAP_C)) + 0.5;
      oscCtx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      oscCtx.beginPath();
      oscCtx.moveTo(padL, yTrap);
      oscCtx.lineTo(w - padR, yTrap);
      oscCtx.stroke();
      oscCtx.setLineDash([]);

      oscCtx.fillStyle = '#64748b';
      oscCtx.font = '10px ui-monospace, monospace';
      oscCtx.fillText(`V=${vMax.toFixed(2)}`, 4, padT + 8);
      oscCtx.fillStyle = '#34d399';
      oscCtx.fillText('c=0.50', 4, Math.max(padT + 18, yC + 3));
      oscCtx.fillStyle = '#38bdf8';
      oscCtx.fillText('1/64', 14, Math.min(padT + ph - 2, yTrap - 2));

      for (const id of [2, 1, 4, 3, 0]) {
        if (!en.has(id)) continue;
        const ig = traces[id];
        const baseOff = id * ringCap * 4;
        oscCtx.strokeStyle = ig.color;
        oscCtx.lineWidth = id === 0 ? 2.2 : 1.5;
        oscCtx.globalAlpha = id === 0 ? 0.96 : 0.78;
        oscCtx.beginPath();
        let pen = false;
        for (let k = 0; k < win; k++) {
          const slot = (startIdx + k) % ringCap;
          const vv = ringView[baseOff + slot * 4 + 2];
          if (!Number.isFinite(vv)) { pen = false; continue; }
          const x = toX(k);
          const y = toYV(vv);
          if (!pen) { oscCtx.moveTo(x, y); pen = true; }
          else oscCtx.lineTo(x, y);
        }
        oscCtx.stroke();
        oscCtx.globalAlpha = 1;
      }

      // Dashed white-cyan control signal u(t) scaled to [-4, 4] mapped into plot height
      if (en.has(0)) {
        oscCtx.strokeStyle = '#e0f2fe';
        oscCtx.lineWidth = 1.4;
        oscCtx.setLineDash([4, 3]);
        oscCtx.beginPath();
        for (let k = 0; k < win; k++) {
          const slot = (startIdx + k) % ringCap;
          const uv = ringView[slot * 4 + 3];
          const norm = 0.5 - Math.max(-4, Math.min(4, uv)) / 8.5;
          const x = toX(k);
          const y = padT + norm * ph;
          if (k === 0) oscCtx.moveTo(x, y);
          else oscCtx.lineTo(x, y);
        }
        oscCtx.stroke();
        oscCtx.setLineDash([]);
      }

      oscCtx.fillStyle = '#94a3b8';
      oscCtx.font = '10px ui-monospace, monospace';
      oscCtx.fillText('SOLID: V(x,v) LYAPUNOV   |   DASHED WHITE: Q4.11 u(x,v) ∈ [−4,4]', padL + 4, 12);
      oscCtx.fillText(`window: last ${win} steps (h = 1/16, γ = 127/128)`, w - 252, h - 5);
      return;
    }

    // Track 5A mode: ΔH(t) vs ΔH̃₂(t)
    const h0 = statsView[8];
    const hs0 = statsView[9];
    let yMax = 1e-4;
    for (const id of [0, 1, 3, 4]) {
      if (!en.has(id)) continue;
      const baseOff = id * ringCap * 4;
      for (let k = 0; k < win; k++) {
        const slot = (startIdx + k) % ringCap;
        const dh = Math.abs(ringView[baseOff + slot * 4 + 2] - h0);
        if (Number.isFinite(dh) && dh < 25 && dh > yMax) yMax = dh;
      }
    }
    if (en.has(2)) {
      const baseOff = 2 * ringCap * 4;
      for (let k = 0; k < win; k++) {
        const slot = (startIdx + k) % ringCap;
        const dh = Math.abs(ringView[baseOff + slot * 4 + 2] - h0);
        if (Number.isFinite(dh) && dh < 4 * yMax && dh > yMax) yMax = dh;
      }
    }
    yMax *= 1.18;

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

    oscCtx.fillStyle = '#64748b';
    oscCtx.font = '10px ui-monospace, monospace';
    oscCtx.fillText(`+${fmtSci(yMax)}`, 4, padT + 8);
    oscCtx.fillText('0.0', 24, y0 + 3);
    oscCtx.fillText(`-${fmtSci(yMax)}`, 4, padT + ph - 2);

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

    oscCtx.fillStyle = '#94a3b8';
    oscCtx.font = '10px ui-monospace, monospace';
    const shadowLbl = sysId === 1 ? 'ΔH̃_HO(t) [EXACT INVARIANT]' : 'ΔH̃₂(t) [2ND-ORDER BCH SHADOW]';
    oscCtx.fillText(`SOLID: ΔH(t) = H(t) − H₀   |   DASHED WHITE: ${shadowLbl}`, padL + 4, 12);
    oscCtx.fillText(`window: last ${win} steps (dt = ${hStep.toFixed(2)})`, w - 196, h - 5);
  }

  function syncHudAndTable() {
    ensureViews();
    const steps = Math.floor(statsView[1]);
    const simT = statsView[7];
    const is5B = sysId === 2;

    if (hudStepEl) hudStepEl.textContent = steps.toLocaleString();
    if (hudTimeEl) hudTimeEl.textContent = `t=${simT.toFixed(1)}`;
    if (is5B) {
      if (hudVerletDhEl) hudVerletDhEl.textContent = fmtSci(statsView[12 + 2]);
      if (hudShadowDhEl) hudShadowDhEl.textContent = fmtSci(statsView[12 + 3]);
    } else {
      if (hudVerletDhEl) hudVerletDhEl.textContent = fmtSci(statsView[12 + 4]);
      if (hudShadowDhEl) hudShadowDhEl.textContent = fmtSci(statsView[12 + 5]);
    }
    if (hudFpsEl && currentFps > 0) hudFpsEl.textContent = `${currentFps} FPS`;

    if (metricsBodyEl) {
      const traces = activeTraces();
      const en = activeEnabled();
      const frag = document.createDocumentFragment();
      for (const ig of traces) {
        const sb = 12 + ig.id * 7;
        const qv = statsView[sb];
        const pv = statsView[sb + 1];
        const vOrH = statsView[sb + 2];
        const uOrHs = statsView[sb + 3];
        const maxDh = statsView[sb + 4];
        const maxDhs = statsView[sb + 5];
        const ov = statsView[sb + 6] > 0.5;

        const tr = document.createElement('tr');
        if (!en.has(ig.id)) tr.className = 'ctrl-row-dim';

        const tdName = document.createElement('td');
        const dot = document.createElement('i');
        dot.className = 'ctrl-swatch';
        dot.style.background = ig.color;
        tdName.append(dot, document.createTextNode(` ${ig.label}`));

        const tdKind = document.createElement('td');
        tdKind.className = ig.kind === 'verified' || ig.kind === 'symplectic' ? 'c-pure' : 'c-ax';
        tdKind.textContent =
          ig.kind === 'verified' ? 'KERNEL CERT' : ig.kind === 'symplectic' ? 'SYMPLECTIC' : 'NEG CTRL';

        const tdQp = document.createElement('td');
        tdQp.className = 'num';
        tdQp.textContent = ov ? 'OVERFLOW' : `${qv.toFixed(2)}, ${pv.toFixed(2)}`;

        const td4 = document.createElement('td');
        td4.className = 'num';
        const td5 = document.createElement('td');
        td5.className = 'num';
        const td6 = document.createElement('td');
        td6.className = 'num';

        if (is5B) {
          td4.textContent = ov ? 'BLOWUP' : fmtSci(vOrH);
          td5.textContent = ov ? '—' : fmtSci(uOrHs);
          const inBall = Math.abs(qv) <= BALL_R && Math.abs(pv) <= BALL_R;
          const inTrap = !ov && vOrH <= TRAP_C;
          const escaped = ov || qv < -1.0 || vOrH > SUBLEVEL_C;
          if (inBall) {
            td6.className = 'num c-pure';
            td6.textContent = 'IN B₀.₀₆₂₅';
          } else if (inTrap) {
            td6.className = 'num c-live';
            td6.textContent = 'V ≤ 1/64';
          } else if (escaped) {
            td6.className = 'num c-ax';
            td6.textContent = qv < -1.0 ? 'ESCAPED' : 'V > 0.5';
          } else {
            td6.textContent = 'IN Ω₀.₅';
          }
        } else {
          td4.textContent = ov ? 'BLOWUP' : fmtSci(vOrH - statsView[8]);
          td5.className = `num ${ig.kind === 'symplectic' ? 'c-pure' : 'c-ax'}`;
          td5.textContent = ov ? '>1e5' : fmtSci(maxDh);
          td6.textContent = ig.id === 0 ? fmtSci(maxDhs) : '—';
        }

        tr.append(tdName, tdKind, tdQp, td4, td5, td6);
        frag.appendChild(tr);
      }
      metricsBodyEl.replaceChildren(frag);
    }
  }

  function drawAll() {
    drawPhaseSpace();
    drawOscilloscope();
    syncHudAndTable();
  }

  function frame(now) {
    rafId = 0;
    if (paused) return;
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

    if (running) {
      const targetHz = sysId === 2 ? 32 : 240;
      stepAccum += (dtMs / 1000) * targetHz;
      const nSteps = Math.min(12, Math.floor(stepAccum));
      if (nSteps > 0) {
        stepAccum -= nSteps;
        wasm.step_n(nSteps);
      }
    }
    drawAll();
    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (paused || rafId) return;
    lastFrameMs = 0;
    rafId = requestAnimationFrame(frame);
  }

  phaseCanvas.addEventListener('pointerdown', (e) => {
    const rect = phaseCanvas.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ry = (e.clientY - rect.top) / Math.max(1, rect.height);
    const b = phaseBounds();
    q0 = b.qMin + rx * (b.qMax - b.qMin);
    p0 = b.pMax - ry * (b.pMax - b.pMin);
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
      if (hValEl) hValEl.textContent = `h=${hStep.toFixed(2)}`;
      resetSim();
    });
  }

  if (playBtn) {
    playBtn.addEventListener('click', () => {
      running = !running;
      playBtn.textContent = running ? 'PAUSE' : 'PLAY';
      playBtn.setAttribute('aria-pressed', running ? 'true' : 'false');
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
      onOpenInIndex(sysId === 2 ? 'PhysProof/Targets/NeuralControl' : 'PhysProof/Physics/Classical/Symplectic')
    );
  }

  buildPresets();
  syncModeLabels();
  buildProofCards();
  buildScopeLedger();
  resetSim();

  if (statusEl) {
    statusEl.textContent = certBundle
      ? `OFFLINE WASM · 592-CELL CROWN · 0 DO WRITES`
      : 'OFFLINE WASM · 0 DO WRITES · CANVAS2D';
    statusEl.className = 'pill c-pure';
  }

  startLoop();

  return {
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      if (paused && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!paused) {
        startLoop();
      }
    },
    reset: resetSim,
  };
}
