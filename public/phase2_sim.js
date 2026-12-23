// PhysProof Live — Strictly Lazy 60 FPS Phase-2 Certified Q4.11 .pcbm Disturbance Simulator
// Executes the exact certified Q4.11 ReLU MLP weights & nonlinear dynamics from /data/phase2-controllers.json:
//   6D Planar Quadrotor · 4D Acrobot · 3-Qubit Toffoli · 2-Qubit Lindblad · 4D Symplectic Stormer-Verlet
// Zero cold-boot bytes on / · Strict CSP (zero inline styles, zero innerHTML).

const ASSET_V = (() => {
  try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

const { MISSING, fig, has, plain } = await import(assetUrl('./figures.js'));

const CONTROLLERS = '/data/phase2-controllers.json';
const Q20_SCALE = 1048576;
const PCBM_RC_LABEL = Object.freeze({
  0: 'STAGE0_VERIFIED',
  1: 'EXPECTED_CNF_MISMATCH',
  20: 'PCBM_TRUNCATED',
  21: 'PCBM_BAD_HEADER',
  22: 'PCBM_HEADER_CRC',
  23: 'PCBM_PAYLOAD_CRC',
  24: 'VMP1_BAD_HEADER',
  25: 'VMP1_BINDING_CRC',
  26: 'VMP1_CONTAINER_CRC',
  27: 'RV64_VCG_REJECT',
  28: 'RV64_TRAP',
});

const PROOF_KEY_BY_SYS = Object.freeze({
  quadrotor6d: { key: 'quadrotor6d_crown_e4', label: 'VERIFY #110 (6D QUADROTOR)' },
  symplectic4d: { key: 'symplectic4d_crown_e4', label: 'VERIFY #111 (4D SYMPLECTIC)' },
  lindblad2q4d: { key: 'lindblad2q_crown_e4', label: 'VERIFY #112 (2-QUBIT LINDBLAD)' },
  acrobot_hybrid4d: { key: 'acrobot_hybrid4d_crown_e4', label: 'VERIFY #117 (4D ACROBOT)' },
  toffoli3q6d: { key: 'toffoli3q6d_crown_e4', label: 'VERIFY #118 (3-QUBIT TOFFOLI)' },
});

export function decodeBase64Bytes(b64) {
  if (!b64) return null;
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return Uint8Array.from(Buffer.from(b64, 'base64'));
}

export function mutatePcbmBytes(rawPcbm, sys, attackMode) {
  const bytes = rawPcbm.slice();
  const rv = sys?.pcbm?.rv64im;
  if (attackMode === 'tamper_1lsb' && rv && Number.isInteger(rv.tamper_byte_off) && rv.tamper_new_word) {
    const off = rv.tamper_byte_off;
    const w = parseInt(rv.tamper_new_word, 16) >>> 0;
    if (off >= 72 && off + 4 <= bytes.length) {
      bytes[off] = w & 0xff;
      bytes[off + 1] = (w >>> 8) & 0xff;
      bytes[off + 2] = (w >>> 16) & 0xff;
      bytes[off + 3] = (w >>> 24) & 0xff;
    }
  } else if (attackMode === 'forged_cnf' && bytes.length >= 138) {
    // Overwrite 19B canonical VCG CNF inside trailing 66B VMP1 container with dummy CNF bytes
    const cnfOff = bytes.length - 66 + 36;
    bytes[cnfOff] ^= 0x01;
  }
  return bytes;
}

/**
 * Execute the real Verified Metal RV64IM `.pcbm` v1 binary on the `#![no_std]` Rust Wasm CPU core
 * (`stage0_lrat.wasm::pcbm_exec_rv64_zoh`). When `bypassStage0 === false`, Stage-0 verifies all 4
 * CRC32s, VMP1 CNF binding, binary LRAT refutation, and RV64IM static VCG BEFORE running 1 instruction.
 */
export function evalPcbmRv64Wasm(lratExports, rawPcbm, sys, state, mode = 'verified', bypassStage0 = false) {
  const outDim = sys.out_dim || 1;
  const inDim = sys.in_dim || state.length;
  if (mode === 'passive') {
    return { ok: true, rc: 0, verifyRc: 0, insns: 0, u: new Array(outDim).fill(0), blocked: false, engine: 'PASSIVE_U0' };
  }
  if (!lratExports || !rawPcbm || typeof lratExports.pcbm_exec_rv64_zoh !== 'function') {
    return {
      ok: true,
      rc: 0,
      verifyRc: 0,
      insns: 0,
      u: evalQ411Controller(sys, state, mode === 'forged_cnf' ? 'verified' : mode),
      blocked: false,
      engine: 'JS_FALLBACK',
    };
  }
  const pcbm = mutatePcbmBytes(rawPcbm, sys, mode);
  const ptr = lratExports.lrat_buf_ptr();
  const mem = new Uint8Array(lratExports.memory.buffer, ptr, lratExports.lrat_buf_cap());
  const pcbmOff = 0;
  mem.set(pcbm, pcbmOff);
  const stateOff = (pcbm.length + 15) & ~7;
  const dv = new DataView(lratExports.memory.buffer, ptr + stateOff, (inDim + outDim) * 8);
  for (let i = 0; i < inDim; i++) {
    dv.setBigInt64(i * 8, BigInt(Math.round(state[i] * Q20_SCALE)), true);
  }
  for (let m = 0; m < outDim; m++) {
    dv.setBigInt64((inDim + m) * 8, 0n, true);
  }
  const rc = lratExports.pcbm_exec_rv64_zoh(pcbmOff, pcbm.length, stateOff, inDim, outDim, bypassStage0 ? 1 : 0);
  const insns = typeof lratExports.pcbm_last_rv64_insns === 'function' ? lratExports.pcbm_last_rv64_insns() : 0;
  const verifyRc = typeof lratExports.pcbm_last_verify_rc === 'function' ? lratExports.pcbm_last_verify_rc() : rc;
  if (rc !== 0) {
    return {
      ok: false,
      rc,
      verifyRc,
      insns,
      u: new Array(outDim).fill(0),
      blocked: !bypassStage0,
      engine: 'RV64IM_STAGE0_HALT',
    };
  }
  const u = new Array(outDim).fill(0);
  for (let m = 0; m < outDim; m++) {
    u[m] = Number(dv.getBigInt64((inDim + m) * 8, true)) / Q20_SCALE;
  }
  return {
    ok: true,
    rc: 0,
    verifyRc,
    insns,
    u,
    blocked: false,
    engine: bypassStage0 && verifyRc !== 0 ? 'RV64IM_BYPASSED_UNSAFE' : 'RV64IM_WASM_VERIFIED',
  };
}

/**
 * Evaluate exact Q4.11 2-layer ReLU MLP controller u = clamp(W2 * relu(W1 * x + b1) + b2).
 * @param {object} sys - System entry from phase2-controllers.json
 * @param {number[]} state - State vector x
 * @param {'verified'|'tamper_1lsb'|'passive'} mode
 * @returns {number[]}
 */
export function evalQ411Controller(sys, state, mode = 'verified') {
  const outDim = sys.out_dim || 1;
  if (mode === 'passive') return new Array(outDim).fill(0);
  const ctrl = sys.controller;
  const hDim = ctrl.hidden_dim;
  const inDim = ctrl.in_dim;
  const hidden = new Float64Array(hDim);
  const lsb = ctrl.lsb_real || (1 / 2048);
  const w1Tamper = mode === 'tamper_1lsb' && sys.id === 'acrobot_hybrid4d' ? lsb : 0;
  for (let i = 0; i < hDim; i++) {
    let acc = ctrl.b1[i];
    const row = ctrl.w1[i];
    for (let j = 0; j < inDim; j++) {
      const w = row[j] + (i === 0 && j === 0 ? w1Tamper : 0);
      acc += w * state[j];
    }
    hidden[i] = acc > 0 ? acc : 0;
  }
  const u = new Array(outDim).fill(0);
  const tamperDelta = mode === 'tamper_1lsb' && sys.id !== 'acrobot_hybrid4d'
    ? (sys.id === 'symplectic4d' ? -lsb : lsb)
    : 0;
  for (let o = 0; o < outDim; o++) {
    let acc = ctrl.b2[o] + (o === 0 ? tamperDelta : 0);
    const row = ctrl.w2[o];
    for (let i = 0; i < hDim; i++) acc += row[i] * hidden[i];
    const clamp = sys.u_clamps?.[o] ?? 4.0;
    u[o] = clamp > 0 ? Math.max(-clamp, Math.min(clamp, acc)) : acc;
  }
  return u;
}

/**
 * Exact quadratic Lyapunov energy V(x) = x^T P x.
 */
export function evalLyapunovV(sys, state) {
  const P = sys.P;
  const n = state.length;
  let v = 0;
  for (let i = 0; i < n; i++) {
    let px = 0;
    const row = P[i];
    for (let j = 0; j < n; j++) px += row[j] * state[j];
    v += state[i] * px;
  }
  return v;
}

/**
 * Exact verified discrete nonlinear step matching `polytope_crown_6d.py::STEP_REAL_REGISTRY`.
 */
export function stepPhase2Dynamics(sys, state, u) {
  const p = sys.params;
  if (sys.id === 'quadrotor6d') {
    const [x, z, th, vx, vz, om] = state;
    const u1 = Math.max(-p.u1_clamp, Math.min(p.u1_clamp, u[0] || 0));
    const u2 = Math.max(-p.u2_clamp, Math.min(p.u2_clamp, u[1] || 0));
    const sinTh = th - p.c_sin3 * th * th * th;
    const oneMCos = p.c_cos2 * th * th;
    const cosTh = 1.0 - oneMCos;
    const ax = -(p.g + p.g_u1 * u1) * sinTh - p.b_x * vx;
    const az = (p.g_u1 * u1) * cosTh - p.g * oneMCos - p.b_z * vz;
    const aom = p.c_th_g * sinTh + p.g_u2 * u2 - p.b_w * om;
    const h = p.h;
    const vxN = vx + h * ax;
    const vzN = vz + h * az;
    const omN = om + h * aom;
    return [x + h * vxN, z + h * vzN, th + h * omN, vxN, vzN, omN];
  }
  if (sys.id === 'symplectic4d') {
    const [q1, q2, p1, p2] = state;
    const u0 = Math.max(-p.u_clamp, Math.min(p.u_clamp, u[0] || 0));
    const force = (a1, a2) => [
      -(p.w1_sq * a1 + p.kappa * a2 + p.alpha * a1 * a1 * a1 + p.beta * a1 * a2 * a2),
      -(p.w2_sq * a2 + p.kappa * a1 + p.alpha * a2 * a2 * a2 + p.beta * a1 * a1 * a2),
    ];
    const [f10, f20] = force(q1, q2);
    const p1h = p1 + p.h_half * (f10 + p.b1 * u0);
    const p2h = p2 + p.h_half * (f20 + p.b2 * u0);
    const q1n = q1 + p.h * p1h;
    const q2n = q2 + p.h * p2h;
    const [f11, f21] = force(q1n, q2n);
    return [q1n, q2n, p1h + p.h_half * (f11 + p.b1 * u0), p2h + p.h_half * (f21 + p.b2 * u0)];
  }
  if (sys.id === 'acrobot_hybrid4d') {
    const [th1, th2, w1, w2] = state;
    const u0 = Math.max(-p.u_clamp, Math.min(p.u_clamp, u[0] || 0));
    const th12 = th1 + th2;
    const sin1 = th1 - p.c_sin3 * th1 * th1 * th1;
    const sin2 = th2 - p.c_sin3 * th2 * th2 * th2;
    const sin12 = th12 - p.c_sin3 * th12 * th12 * th12;
    const gSin1 = p.c_g1 * sin1;
    const gSin12 = p.c_g12 * sin12;
    const elSin2 = p.k_el * sin2;
    const d1W1 = p.d1 * w1;
    const d2W2 = p.d2 * w2;
    const cor1 = p.c_cor * w2 * w2 * th2;
    const cor2 = p.c_cor * w1 * w1 * th2;
    const a1 = gSin1 + elSin2 + p.b_u1 * u0 + 0.5 * (d2W2 - d1W1) + cor1;
    const a2 = (gSin12 - gSin1 - elSin2) + p.b_u2 * u0 + (0.5 * d1W1 - 1.5 * d2W2) - cor2;
    const h = p.h;
    const w1N = w1 + h * a1;
    const w2N = w2 + h * a2;
    return [th1 + h * w1N, th2 + h * w2N, w1N, w2N];
  }
  if (sys.id === 'toffoli3q6d') {
    const [x1, y1, x2, y2, x3, y3] = state;
    const u1 = Math.max(-p.u1_clamp, Math.min(p.u1_clamp, u[0] || 0));
    const u2 = Math.max(-p.u2_clamp, Math.min(p.u2_clamp, u[1] || 0));
    const u3 = Math.max(-p.u3_clamp, Math.min(p.u3_clamp, u[2] || 0));
    const r2 = x1 * x1 + y1 * y1 + x2 * x2 + y2 * y2 + x3 * x3 + y3 * y3;
    const pur = 1.0 - p.c_curv * r2;
    const u1e = u1 * pur;
    const u2e = u2 * pur;
    const u3e = u3 * pur;
    const kr2 = p.c_kerr * r2;
    const fx1 = p.omega_d * y1 + p.j12 * y2 + p.j13 * y3 + p.gamma_deph * x1 + p.gx * u1e + p.c_bi * u1 * x2 - kr2 * y1;
    const fy1 = -p.omega_d * x1 - p.j12 * x2 - p.j13 * x3 - p.gamma_rel * y1 + p.gy * u1e - p.c_bi * u1 * y2 + kr2 * x1;
    const fx2 = p.omega_d * y2 + p.j12 * y1 + p.j23 * y3 + p.gamma_deph * x2 + p.gx * u2e + p.c_bi * u2 * x3 - kr2 * y2;
    const fy2 = -p.omega_d * x2 - p.j12 * x1 - p.j23 * x3 - p.gamma_rel * y2 + p.gy * u2e - p.c_bi * u2 * y3 + kr2 * x2;
    const fx3 = p.omega_d * y3 + p.j23 * y2 + p.j13 * y1 + p.gamma_deph * x3 + p.gx * u3e + p.c_bi * u3 * x1 - kr2 * y3;
    const fy3 = -p.omega_d * x3 - p.j23 * x2 - p.j13 * x1 - p.gamma_rel * y3 + p.gy * u3e - p.c_bi * u3 * y1 + kr2 * x3;
    const h = p.h;
    return [x1 + h * fx1, y1 + h * fy1, x2 + h * fx2, y2 + h * fy2, x3 + h * fx3, y3 + h * fy3];
  }
  // lindblad2q4d
  const [q1, q2, q3, q4] = state;
  const u1 = Math.max(-p.u1_clamp, Math.min(p.u1_clamp, u[0] || 0));
  const u2 = Math.max(-p.u2_clamp, Math.min(p.u2_clamp, u[1] || 0));
  const r2 = q1 * q1 + q2 * q2 + q3 * q3 + q4 * q4;
  const bf = 1.0 - p.c_curv * r2;
  const u1e = u1 * bf;
  const u2e = u2 * bf;
  const f1 = p.omega_d * q2 + p.j_coup * q4 + p.gamma_leak * q1 + p.g1 * u1e + p.c_bi * u1 * q3 - p.c_kerr * r2 * q2;
  const f2 = -p.omega_d * q1 - p.j_coup * q3 - p.gamma_deph * q2 + p.g2 * u1e - p.c_bi * u1 * q4 + p.c_kerr * r2 * q1;
  const f3 = p.j_coup * q2 + p.omega_d * q4 + p.gamma_leak * q3 + p.g1 * u2e - p.c_bi * u2 * q2 - p.c_kerr * r2 * q4;
  const f4 = -p.j_coup * q1 - p.omega_d * q3 - p.gamma_deph * q4 + p.g2 * u2e + p.c_bi * u2 * q1 + p.c_kerr * r2 * q3;
  const h = p.h;
  return [q1 + h * f1, q2 + h * f2, q3 + h * f3, q4 + h * f4];
}

/** Whether a controller has every number it takes to simulate it. A null would silently count as 0. */
export function canSimulate(sys) {
  try {
    const x = sys.sample_initial_state;
    if (/null/.test(JSON.stringify([sys.P, sys.params, sys.controller, sys.u_clamps, x]))) return false;
    const u = evalQ411Controller(sys, x);
    return has(sys.out_dim, sys.controller.in_dim, sys.controller.hidden_dim, sys.h, sys.rho, sys.c_trap, sys.sublevel_c, evalLyapunovV(sys, x), ...u, ...stepPhase2Dynamics(sys, x, u));
  } catch {
    return false;
  }
}

function el(tag, cls = '', text = null, tipKey = '') {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== null && text !== undefined) n.textContent = String(text);
  if (tipKey && n.dataset) n.dataset.tipKey = tipKey;
  return n;
}

const SYS_ORDER = ['quadrotor6d', 'acrobot_hybrid4d', 'toffoli3q6d', 'lindblad2q4d', 'symplectic4d'];

const DISTURBANCE_META = {
  quadrotor6d: {
    btn: '💨 INJECT WIND GUST',
    kick: (s) => [s[0] + 0.045, s[1] - 0.035, s[2] + 0.055, s[3] + 0.14, s[4] - 0.12, s[5] + 0.22],
    note: 'Applies a lateral wind gust + pitch torque impulse inside the certified 6D sublevel.',
  },
  acrobot_hybrid4d: {
    btn: '🌀 INJECT JOINT TORQUE KICK',
    kick: (s) => [s[0] + 0.014, s[1] - 0.022, s[2] + 0.028, s[3] - 0.032],
    note: 'Perturbs the underactuated 2-link Acrobot upright catch basin (energy-pump tiles + Aff4 leaves).',
  },
  toffoli3q6d: {
    btn: '⚡ INJECT 3-QUBIT PHASE KICK',
    kick: (s) => [s[0] + 0.026, s[1] - 0.024, s[2] - 0.022, s[3] + 0.025, s[4] + 0.024, s[5] - 0.022],
    note: 'Applies a correlated 3-qubit ZZ crosstalk & dephasing kick inside the Aff6 basin.',
  },
  lindblad2q4d: {
    btn: '⚡ INJECT DEPHASING NOISE',
    kick: (s) => [s[0] + 0.065, s[1] - 0.055, s[2] - 0.06, s[3] + 0.05],
    note: 'Applies a correlated Bell-manifold dephasing & leakage kick to the 2-qubit density vector.',
  },
  symplectic4d: {
    btn: '💥 INJECT MOMENTUM KICK',
    kick: (s) => [s[0] + 0.03, s[1] - 0.025, s[2] + 0.085, s[3] - 0.075],
    note: 'Applies a coupled canonical momentum impulse (Δp1, Δp2) to the anharmonic oscillator.',
  },
};

export function mountPhase2DisturbanceSim(hostEl, opts = {}) {
  if (!hostEl) return null;
  if (typeof document !== 'undefined' && !document.getElementById('engine-css-link')) {
    const link = document.createElement('link');
    link.id = 'engine-css-link';
    link.rel = 'stylesheet';
    link.href = assetUrl('/engine.css');
    document.head.appendChild(link);
  }
  let data = null;
  let lratWasm = null;
  const pcbmCache = new Map();
  let activeSysId = 'quadrotor6d';
  let ctrlMode = 'verified'; // 'verified' | 'rogue_nn' | 'tamper_1lsb' | 'forged_cnf' | 'passive'
  let bypassStage0 = false;
  let simplexArmed = true;
  let running = true;
  let paused = false;
  let destroyed = false;
  let rafId = 0;
  let lastTickMs = 0;
  let stepCount = 0;
  let gustFlash = 0;

  let curState = [];
  let trail = [];
  let vHist = [];
  let lastV = 0;
  let lastDv = 0;
  let lastU = [];
  let lastExec = { ok: true, rc: 0, verifyRc: 0, insns: 0, blocked: false, engine: 'INIT' };

  let canvasEl = null;
  let ctx2d = null;
  let statEls = null;

  function activeSys() {
    return data?.systems?.[activeSysId] || null;
  }

  function activePcbmBytes() {
    const sys = activeSys();
    if (!sys) return null;
    if (!pcbmCache.has(activeSysId)) {
      pcbmCache.set(activeSysId, decodeBase64Bytes(sys.pcbm?.rv64im?.pcbm_b64 || ''));
    }
    return pcbmCache.get(activeSysId);
  }

  function resetSim(useTightestLeaf = false) {
    const sys = activeSys();
    if (!sys) return;
    const init = useTightestLeaf && Array.isArray(sys.negative_controls?.tightest_leaf_center_s)
      ? sys.negative_controls.tightest_leaf_center_s
      : sys.sample_initial_state;
    curState = init.slice();
    stepCount = 0;
    trail = [curState.slice()];
    lastV = evalLyapunovV(sys, curState);
    lastDv = 0;
    lastU = new Array(sys.out_dim || 1).fill(0);
    lastExec = evalPcbmRv64Wasm(lratWasm, activePcbmBytes(), sys, curState, ctrlMode, bypassStage0);
    vHist = [lastV];
    updateMetricsDom();
    drawFrame();
  }

  function stepOnce() {
    const sys = activeSys();
    if (!sys || !curState.length) return;
    let execRes;
    if (ctrlMode === 'rogue_nn') {
      const fbRes = evalPcbmRv64Wasm(lratWasm, activePcbmBytes(), sys, curState, 'verified', false);
      const outDim = sys.out_dim || 1;
      const uFb = fbRes.u;
      const uClamp = Math.abs(sys.params?.u_clamp || sys.params?.u1_clamp || 4.0);
      const uNn = uFb.map((v) => (v >= 0 ? -uClamp : uClamp));
      const prevV0 = evalLyapunovV(sys, curState);
      const candNext = stepPhase2Dynamics(sys, curState, uNn);
      const candV = evalLyapunovV(sys, candNext.map((val) => (Number.isFinite(val) ? Math.max(-25, Math.min(25, val)) : 25)));
      const dvNnQ20 = Math.max(-2000000000, Math.min(2000000000, Math.round((candV - prevV0) * Q20_SCALE)));
      let decision = simplexArmed ? 0 : 2;
      if (lratWasm && typeof lratWasm.pcbm_exec_rv64_simplex === 'function') {
        lratWasm.pcbm_exec_rv64_simplex(
          Math.round((uNn[0] || 0) * Q20_SCALE) | 0,
          Math.round((uFb[0] || 0) * Q20_SCALE) | 0,
          dvNnQ20 | 0,
          8192,
          32768,
          simplexArmed ? 1 : 0
        );
        decision = typeof lratWasm.simplex_last_decision === 'function' ? lratWasm.simplex_last_decision() : decision;
      }
      const chosenU = decision === 0 ? uFb : uNn;
      execRes = {
        ok: true,
        rc: 0,
        verifyRc: 0,
        insns: fbRes.insns,
        u: chosenU,
        blocked: false,
        simplexDecision: decision,
        engine: decision === 0 ? 'SIMPLEX_OVERRIDE_FALLBACK' : decision === 2 ? 'SIMPLEX_OPEN_LOOP_BREACH' : 'SIMPLEX_ADMITTED_NN',
      };
    } else {
      execRes = evalPcbmRv64Wasm(lratWasm, activePcbmBytes(), sys, curState, ctrlMode, bypassStage0);
    }
    lastExec = execRes;
    if (execRes.blocked) {
      // Stage-0 hardware monitor halted tampered binary BEFORE boot — keep plant safely frozen!
      lastU = new Array(sys.out_dim || 1).fill(0);
      lastDv = 0;
      if (gustFlash > 0) gustFlash--;
      return;
    }
    const u = execRes.u;
    const prevV = evalLyapunovV(sys, curState);
    const next = stepPhase2Dynamics(sys, curState, u);
    const bounded = next.map((val) => (Number.isFinite(val) ? Math.max(-25, Math.min(25, val)) : 25));
    const nextV = evalLyapunovV(sys, bounded);
    lastU = u;
    lastV = nextV;
    lastDv = nextV - sys.rho * prevV;
    curState = bounded;
    stepCount++;
    trail.push(curState.slice());
    if (trail.length > 90) trail.shift();
    vHist.push(nextV);
    if (vHist.length > 90) vHist.shift();
    if (gustFlash > 0) gustFlash--;
  }

  function updateMetricsDom() {
    const sys = activeSys();
    if (!sys || !statEls) return;
    const contracting = lastDv <= 1e-12 || lastV <= sys.c_trap;
    const unchecked = lastExec.engine === 'JS_FALLBACK';
    const rcName = PCBM_RC_LABEL[lastExec.verifyRc] || `RC_${lastExec.verifyRc}`;
    statEls.step.textContent = `k=${stepCount} (h=${sys.h}s)`;
    statEls.v.textContent = lastV > 99 ? lastV.toExponential(2) : lastV.toFixed(6);
    statEls.dv.textContent = lastExec.blocked
      ? 'HALTED (0 INSNS)'
      : `${lastDv >= 0 ? '+' : ''}${Math.abs(lastDv) > 9 ? lastDv.toExponential(2) : lastDv.toFixed(6)}`;
    statEls.dv.className = `eng-kv-v ${lastExec.blocked ? 'c-pure' : contracting ? 'c-pure' : 'eng-err-msg'}`;
    statEls.u.textContent = `[${lastU.map((x) => x.toFixed(3)).join(', ')}]`;
    if (statEls.cpu) {
      statEls.cpu.textContent = lastExec.blocked
        ? `STAGE-0 BLOCKED (${rcName}) · 0 insns`
        : lastExec.engine === 'SIMPLEX_OVERRIDE_FALLBACK'
        ? `SIMPLEX OVERRIDE → CERTIFIED u_fb (${lastExec.insns} RV64IM insns)`
        : lastExec.engine === 'SIMPLEX_OPEN_LOOP_BREACH'
        ? `OPEN-LOOP ROGUE NEURAL BREACH (SIMPLEX DISARMED)`
        : lastExec.engine === 'RV64IM_BYPASSED_UNSAFE'
        ? `UNSAFE BYPASS (${rcName}) · ${lastExec.insns} RV64IM insns`
        : lastExec.insns > 0
        ? `RV64IM WASM CPU · ${lastExec.insns} insns/tick · ${rcName}`
        : unchecked
        ? 'JS model · stage0_lrat.wasm not loaded, binary not checked'
        : lastExec.engine;
    }
    statEls.badge.textContent = lastExec.blocked
      ? `STAGE-0 MONITOR BLOCKED ATTACK (${rcName}) · 0 RV64IM INSNS EXECUTED`
      : lastExec.engine === 'SIMPLEX_OVERRIDE_FALLBACK'
      ? `SIMPLEX GATE ARMED · OVERRODE ROGUE NEURAL POLICY → CERTIFIED FALLBACK (PP-0260)`
      : lastExec.engine === 'SIMPLEX_OPEN_LOOP_BREACH'
      ? `SIMPLEX OPEN-LOOP · UNGATED ROGUE NEURAL POLICY BREACHING SUBLEVEL`
      : ctrlMode === 'passive'
      ? (lastV > sys.sublevel_c ? 'PASSIVE u=0 · ESCAPED SUBLEVEL' : 'PASSIVE u=0 · UNCONTROLLED')
      : lastExec.engine === 'RV64IM_BYPASSED_UNSAFE'
      ? `STAGE-0 BYPASSED · EXECUTING TAMPERED RV64IM (${rcName})`
      : unchecked
      ? 'NOT CHECKED · stage0_lrat.wasm NOT LOADED'
      : contracting
      ? `RV64IM .pcbm VERIFIED ON WASM CPU (${lastExec.insns} INSNS · ρ=${sys.rho_fraction})`
      : 'RECOVERING INTO CERTIFIED SUBLEVEL';
    statEls.badge.className = lastExec.blocked
      ? 'pill eng-tier-a'
      : lastExec.engine === 'SIMPLEX_OVERRIDE_FALLBACK'
      ? 'pill eng-tier-a'
      : ctrlMode === 'passive' || unchecked || lastExec.engine === 'RV64IM_BYPASSED_UNSAFE' || lastExec.engine === 'SIMPLEX_OPEN_LOOP_BREACH'
      ? 'pill eng-tier-fail'
      : 'pill eng-tier-a';
  }

  function drawFrame() {
    const sys = activeSys();
    if (!sys || !canvasEl || !ctx2d) return;
    const dpr = Math.min(2, typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1);
    const cssW = Math.max(320, canvasEl.clientWidth || 640);
    const cssH = Math.max(220, canvasEl.clientHeight || 260);
    if (canvasEl.width !== Math.round(cssW * dpr) || canvasEl.height !== Math.round(cssH * dpr)) {
      canvasEl.width = Math.round(cssW * dpr);
      canvasEl.height = Math.round(cssH * dpr);
    }
    const c = ctx2d;
    c.save();
    c.scale(dpr, dpr);
    c.fillStyle = '#000000';
    c.fillRect(0, 0, cssW, cssH);

    const splitX = Math.round(cssW * 0.56);
    const modeColor = ctrlMode === 'verified' ? '#34d399' : ctrlMode === 'tamper_1lsb' ? '#f59e0b' : '#f87171';

    // Divider
    c.strokeStyle = '#1e293b';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(splitX, 8);
    c.lineTo(splitX, cssH - 8);
    c.stroke();

    // Left viewport: live physical visualization
    const cx = splitX * 0.5;
    const cy = cssH * 0.52;
    c.strokeStyle = '#0f172a';
    for (let g = -3; g <= 3; g++) {
      c.beginPath();
      c.moveTo(14, cy + g * 32);
      c.lineTo(splitX - 14, cy + g * 32);
      c.stroke();
    }
    // Target crosshair
    c.strokeStyle = '#1e293b';
    c.beginPath();
    c.moveTo(cx - 12, cy);
    c.lineTo(cx + 12, cy);
    c.moveTo(cx, cy - 12);
    c.lineTo(cx, cy + 12);
    c.stroke();

    if (gustFlash > 0) {
      c.fillStyle = 'rgba(56, 189, 248, 0.14)';
      c.fillRect(4, 4, splitX - 8, cssH - 8);
    }

    if (sys.id === 'quadrotor6d') {
      // Trail in (x, z)
      c.strokeStyle = modeColor;
      c.lineWidth = 1.6;
      c.beginPath();
      for (let i = 0; i < trail.length; i++) {
        const px = cx + Math.max(-1, Math.min(1, trail[i][0] * 3.5)) * (splitX * 0.36);
        const py = cy - Math.max(-1, Math.min(1, trail[i][1] * 3.5)) * (cssH * 0.34);
        if (i === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.stroke();

      // Quadrotor body
      const [qx, qz, th] = curState;
      const bx = cx + Math.max(-1, Math.min(1, qx * 3.5)) * (splitX * 0.36);
      const by = cy - Math.max(-1, Math.min(1, qz * 3.5)) * (cssH * 0.34);
      c.save();
      c.translate(bx, by);
      c.rotate(Math.max(-1.2, Math.min(1.2, -th * 2.2)));
      c.strokeStyle = modeColor;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-26, 0);
      c.lineTo(26, 0);
      c.stroke();
      // Rotor pods + thrust flames
      const thrustL = Math.max(2, 10 + (lastU[0] || 0) * 6 - (lastU[1] || 0) * 4);
      const thrustR = Math.max(2, 10 + (lastU[0] || 0) * 6 + (lastU[1] || 0) * 4);
      c.fillStyle = ctrlMode === 'passive' ? '#475569' : '#38bdf8';
      c.fillRect(-28, 3, 5, Math.min(28, thrustL));
      c.fillRect(23, 3, 5, Math.min(28, thrustR));
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(0, 0, 4, 0, Math.PI * 2);
      c.fill();
      c.restore();

      c.fillStyle = '#94a3b8';
      c.font = '10px "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, monospace';
      c.fillText(`6D QUADROTOR · x=${qx.toFixed(3)} z=${qz.toFixed(3)} θ=${th.toFixed(3)} rad`, 12, 18);
    } else if (sys.id === 'acrobot_hybrid4d') {
      // 4D Global Acrobot Swing-Up + Upright Catch (2-link arm around upright θ1=θ2=0)
      const baseX = cx;
      const baseY = cssH * 0.78;
      const L1 = Math.min(splitX * 0.22, cssH * 0.28);
      const L2 = L1 * 0.92;
      const [th1, th2, w1, w2] = curState;
      const a1 = Math.max(-1.4, Math.min(1.4, th1 * 3.2));
      const a2 = Math.max(-1.4, Math.min(1.4, (th1 + th2) * 3.2));
      const j1x = baseX + Math.sin(a1) * L1;
      const j1y = baseY - Math.cos(a1) * L1;
      const tipX = j1x + Math.sin(a2) * L2;
      const tipY = j1y - Math.cos(a2) * L2;

      // Catch basin target ring around upright tip
      c.strokeStyle = 'rgba(52, 211, 153, 0.35)';
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(baseX, baseY - (L1 + L2), 18, 0, Math.PI * 2);
      c.stroke();

      // Tip trajectory trail
      c.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      c.lineWidth = 1.4;
      c.beginPath();
      for (let i = 0; i < trail.length; i++) {
        const ta1 = Math.max(-1.4, Math.min(1.4, trail[i][0] * 3.2));
        const ta2 = Math.max(-1.4, Math.min(1.4, (trail[i][0] + trail[i][1]) * 3.2));
        const tx = baseX + Math.sin(ta1) * L1 + Math.sin(ta2) * L2;
        const ty = baseY - Math.cos(ta1) * L1 - Math.cos(ta2) * L2;
        if (i === 0) c.moveTo(tx, ty);
        else c.lineTo(tx, ty);
      }
      c.stroke();

      // Link 1 (passive shoulder) & Link 2 (actuated elbow)
      c.strokeStyle = '#94a3b8';
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(baseX, baseY);
      c.lineTo(j1x, j1y);
      c.stroke();
      c.strokeStyle = modeColor;
      c.lineWidth = 3.2;
      c.beginPath();
      c.moveTo(j1x, j1y);
      c.lineTo(tipX, tipY);
      c.stroke();
      c.fillStyle = '#e2e8f0';
      c.beginPath();
      c.arc(baseX, baseY, 4.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#f59e0b';
      c.beginPath();
      c.arc(j1x, j1y, 5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = modeColor;
      c.beginPath();
      c.arc(tipX, tipY, 4.5, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#94a3b8';
      c.font = '10px "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, monospace';
      c.fillText(`4D ACROBOT CATCH · θ1=${th1.toFixed(3)} θ2=${th2.toFixed(3)} ω=[${w1.toFixed(2)},${w2.toFixed(2)}]`, 12, 18);
    } else if (sys.id === 'toffoli3q6d') {
      // 6D 3-Qubit Toffoli Stabilizer: 3 coupled Pauli planes (x1,y1), (x2,y2), (x3,y3)
      const rad = Math.min(splitX * 0.14, cssH * 0.27);
      const qCenters = [
        [splitX * 0.2, cy + 6, 0, 1, modeColor, 'Q1'],
        [splitX * 0.5, cy + 6, 2, 3, '#38bdf8', 'Q2'],
        [splitX * 0.8, cy + 6, 4, 5, '#c084fc', 'Q3'],
      ];
      c.strokeStyle = '#1e293b';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(qCenters[0][0] + rad, cy + 6);
      c.lineTo(qCenters[1][0] - rad, cy + 6);
      c.moveTo(qCenters[1][0] + rad, cy + 6);
      c.lineTo(qCenters[2][0] - rad, cy + 6);
      c.stroke();
      for (const [qx, qy, ix, iy, col, lbl] of qCenters) {
        c.strokeStyle = '#1e293b';
        c.lineWidth = 1.2;
        c.beginPath();
        c.arc(qx, qy, rad, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = 'rgba(52, 211, 153, 0.35)';
        c.beginPath();
        c.arc(qx, qy, rad * 0.38, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = col;
        c.lineWidth = 1.5;
        c.beginPath();
        for (let i = 0; i < trail.length; i++) {
          const px = qx + Math.max(-1.1, Math.min(1.1, trail[i][ix] * 5.0)) * rad;
          const py = qy - Math.max(-1.1, Math.min(1.1, trail[i][iy] * 5.0)) * rad;
          if (i === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.stroke();
        const lx = qx + Math.max(-1.1, Math.min(1.1, curState[ix] * 5.0)) * rad;
        const ly = qy - Math.max(-1.1, Math.min(1.1, curState[iy] * 5.0)) * rad;
        c.fillStyle = col;
        c.beginPath();
        c.arc(lx, ly, 3.8, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#94a3b8';
        c.font = '10px "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, monospace';
        c.fillText(lbl, qx - 7, qy + rad + 14);
      }
      const r2 = curState.reduce((a, b) => a + b * b, 0);
      const fidelity = Math.max(0, Math.min(1, 1 - 0.5 * r2));
      c.fillStyle = '#94a3b8';
      c.font = '10px "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, monospace';
      c.fillText(`6D 3-QUBIT TOFFOLI STABILIZER · ${fig(sys.cert?.leaf_count)} LEAVES · F=${(fidelity * 100).toFixed(2)}%`, 12, 18);
    } else if (sys.id === 'lindblad2q4d') {
      // Bell-manifold coherence disk + fidelity ring
      const rad = Math.min(splitX * 0.34, cssH * 0.36);
      c.strokeStyle = '#1e293b';
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(cx, cy, rad, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = 'rgba(52, 211, 153, 0.35)';
      c.beginPath();
      c.arc(cx, cy, rad * 0.42, 0, Math.PI * 2);
      c.stroke();

      // Qubit A (q1, q2) trail + Qubit B (q3, q4) trail
      const drawPair = (i0, i1, col) => {
        c.strokeStyle = col;
        c.lineWidth = 1.6;
        c.beginPath();
        for (let i = 0; i < trail.length; i++) {
          const px = cx + Math.max(-1.2, Math.min(1.2, trail[i][i0] * 3.2)) * rad;
          const py = cy - Math.max(-1.2, Math.min(1.2, trail[i][i1] * 3.2)) * rad;
          if (i === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.stroke();
        const lx = cx + Math.max(-1.2, Math.min(1.2, curState[i0] * 3.2)) * rad;
        const ly = cy - Math.max(-1.2, Math.min(1.2, curState[i1] * 3.2)) * rad;
        c.fillStyle = col;
        c.beginPath();
        c.arc(lx, ly, 4.2, 0, Math.PI * 2);
        c.fill();
      };
      drawPair(0, 1, modeColor);
      drawPair(2, 3, '#38bdf8');
      const r2 = curState.reduce((a, b) => a + b * b, 0);
      const fidelity = Math.max(0, Math.min(1, 1 - 0.5 * r2));
      c.fillStyle = '#94a3b8';
      c.font = '10px "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, monospace';
      c.fillText(`2-QUBIT |Φ+⟩ BELL MANIFOLD · Fidelity F=${(fidelity * 100).toFixed(2)}%`, 12, 18);
    } else {
      // 4D Symplectic Verlet phase portraits (q1, p1) & (q2, p2)
      const rad = Math.min(splitX * 0.36, cssH * 0.36);
      const drawPhase = (qi, pi, col) => {
        c.strokeStyle = col;
        c.lineWidth = 1.7;
        c.beginPath();
        for (let i = 0; i < trail.length; i++) {
          const px = cx + Math.max(-1.2, Math.min(1.2, trail[i][qi] * 4.0)) * rad;
          const py = cy - Math.max(-1.2, Math.min(1.2, trail[i][pi] * 4.0)) * rad;
          if (i === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.stroke();
        const lx = cx + Math.max(-1.2, Math.min(1.2, curState[qi] * 4.0)) * rad;
        const ly = cy - Math.max(-1.2, Math.min(1.2, curState[pi] * 4.0)) * rad;
        c.fillStyle = col;
        c.beginPath();
        c.arc(lx, ly, 4, 0, Math.PI * 2);
        c.fill();
      };
      drawPhase(0, 2, modeColor);
      drawPhase(1, 3, '#38bdf8');
      c.fillStyle = '#94a3b8';
      c.font = '10px "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, monospace';
      c.fillText(`4D SYMPLECTIC VERLET · (q1,p1) & (q2,p2) PHASE ORBIT`, 12, 18);
    }

    // Right viewport: Real-time Lyapunov V(x) Contraction Sparkline
    const rx = splitX + 14;
    const rw = cssW - rx - 14;
    const ry = 30;
    const rh = cssH - 48;
    c.fillStyle = '#94a3b8';
    c.font = '10px "Google Sans Code", ui-monospace, SFMono-Regular, Menlo, monospace';
    c.fillText(`LYAPUNOV V(x) = xᵀPx · ρ=${sys.rho_fraction}`, rx, 18);

    c.strokeStyle = '#1e293b';
    c.strokeRect(rx, ry, rw, rh);
    const maxV = Math.max(sys.sublevel_c * 1.35, ...vHist, 1e-4);
    // Certified sublevel line c
    const subY = ry + rh - Math.min(1, sys.sublevel_c / maxV) * rh;
    c.strokeStyle = 'rgba(250, 204, 21, 0.45)';
    c.setLineDash([4, 3]);
    c.beginPath();
    c.moveTo(rx, subY);
    c.lineTo(rx + rw, subY);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = '#facc15';
    c.fillText(`c=${sys.sublevel_c.toFixed(4)}`, rx + 4, Math.max(ry + 11, subY - 3));

    // Plot V(x) history
    c.strokeStyle = modeColor;
    c.lineWidth = 2;
    c.beginPath();
    for (let i = 0; i < vHist.length; i++) {
      const px = rx + (vHist.length > 1 ? (i / (vHist.length - 1)) * rw : 0);
      const py = ry + rh - Math.min(1, Math.max(0, vHist[i] / maxV)) * (rh - 4) - 2;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.stroke();
    c.restore();
  }

  function stopFrame() {
    if (rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = 0;
  }

  function scheduleNextFrame() {
    if (destroyed || paused || !running || rafId) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(loop);
    }
  }

  function loop(ts) {
    rafId = 0;
    if (destroyed || paused || !running) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (ts - lastTickMs >= 95) {
      lastTickMs = ts;
      stepOnce();
      updateMetricsDom();
      drawFrame();
    }
    scheduleNextFrame();
  }

  const onVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.hidden) stopFrame();
    else if (data) scheduleNextFrame();
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  function renderShell() {
    const sys = activeSys();
    if (!sys) return;
    hostEl.textContent = '';

    const card = el('section', 'eng-card');
    const hdr = el('div', 'eng-card-hdr');
    const liveBadge = el('span', 'pill eng-tier-a', `Q4.11 .pcbm · ${fig(sys.cert?.leaf_count)} LEAVES`, 'p2sim.badge');
    hdr.append(
      el('span', 'eng-card-title', 'LIVE CERTIFIED Q4.11 .pcbm PHYSICS & DISTURBANCE SIMULATOR (6D / ACROBOT / 3Q-TOFFOLI / 2Q-LINDBLAD / SYMPLECTIC)', 'p2sim.hdr'),
      liveBadge
    );
    card.append(hdr);

    // System selector + Control Mode selector + Disturbance button
    const topBar = el('div', 'eng-isa-row');
    const sysBar = el('div', 'eng-btn-row');
    for (const sid of SYS_ORDER) {
      const sObj = data.systems[sid];
      if (!sObj) continue;
      const b = el('button', `btn btn-xs eng-preset-btn${sid === activeSysId ? ' is-active' : ''}`, `${sObj.label.toUpperCase()} (${fig(sObj.cert?.leaf_count)} LEAVES)`, `p2sim.sys.${sid}`);
      b.type = 'button';
      b.addEventListener('click', () => {
        activeSysId = sid;
        renderShell();
        resetSim(false);
      });
      sysBar.append(b);
    }
    const modeBar = el('div', 'eng-btn-row');
    for (const [mId, mLbl, isMut] of [
      ['verified', 'VERIFIED RV64IM .pcbm', false],
      ['rogue_nn', 'ROGUE NEURAL POLICY', true],
      ['tamper_1lsb', '1-LSB BINARY ATTACK', true],
      ['forged_cnf', 'FORGED DUMMY CNF', true],
      ['passive', 'PASSIVE u = 0', true],
    ]) {
      const b = el('button', `btn btn-xs eng-preset-btn${isMut ? ' is-mutant' : ''}${ctrlMode === mId ? ' is-active' : ''}`, mLbl, `p2sim.mode.${mId}`);
      b.type = 'button';
      b.addEventListener('click', () => {
        ctrlMode = mId;
        renderShell();
        resetSim(mId === 'tamper_1lsb');
      });
      modeBar.append(b);
    }
    const simplexBtn = el(
      'button',
      `btn btn-xs eng-preset-btn${simplexArmed ? ' is-active' : ' is-mutant is-active'}`,
      simplexArmed ? 'SIMPLEX GATE: ARMED' : 'SIMPLEX GATE: OPEN-LOOP',
      'p2sim.simplex_gate'
    );
    simplexBtn.type = 'button';
    simplexBtn.addEventListener('click', () => {
      simplexArmed = !simplexArmed;
      renderShell();
      resetSim(ctrlMode === 'tamper_1lsb');
    });
    modeBar.append(simplexBtn);
    const gateBtn = el(
      'button',
      `btn btn-xs eng-preset-btn${bypassStage0 ? ' is-mutant is-active' : ' is-active'}`,
      bypassStage0 ? 'STAGE-0: BYPASSED (UNSAFE)' : 'STAGE-0 GATE: ARMED',
      'p2sim.stage0_gate'
    );
    gateBtn.type = 'button';
    gateBtn.addEventListener('click', () => {
      bypassStage0 = !bypassStage0;
      renderShell();
      resetSim(ctrlMode === 'tamper_1lsb');
    });
    modeBar.append(gateBtn);
    topBar.append(sysBar, modeBar);
    card.append(topBar);

    const simGrid = el('div', 'eng-sim-grid');
    const cWrap = el('div', 'eng-sim-canvas-wrap');
    canvasEl = el('canvas', 'eng-sim-canvas', null, 'p2sim.canvas');
    ctx2d = canvasEl.getContext('2d');
    const ctrlRow = el('div', 'eng-btn-row');
    const dm = DISTURBANCE_META[activeSysId];
    const gustBtn = el('button', 'btn btn-xs btn-verify', dm.btn, `p2sim.inject.${activeSysId}`);
    gustBtn.type = 'button';
    gustBtn.addEventListener('click', () => {
      if (!curState.length) return;
      curState = dm.kick(curState);
      gustFlash = 4;
      updateMetricsDom();
      drawFrame();
    });
    const resetBtn = el('button', 'btn btn-xs', 'RESET STATE', 'p2sim.reset');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => resetSim(false));
    const pauseBtn = el('button', 'btn btn-xs', running ? 'PAUSE' : 'RESUME', 'p2sim.pause');
    pauseBtn.type = 'button';
    pauseBtn.addEventListener('click', () => {
      running = !running;
      pauseBtn.textContent = running ? 'PAUSE' : 'RESUME';
      if (running) scheduleNextFrame();
      else stopFrame();
    });
    ctrlRow.append(gustBtn, resetBtn, pauseBtn);
    cWrap.append(canvasEl, ctrlRow);

    const infoPanel = el('div', 'eng-sub-panel');
    infoPanel.append(el('div', 'eng-sub-hdr', `${sys.arch} Q4.11 VERIFIED .pcbm TELEMETRY & NEGATIVE CONTROLS`, 'p2sim.tel_hdr'));
    const kv = el('div', 'eng-kv-grid');
    const addStat = (k, v, tipKey) => {
      const box = el('div', 'eng-kv-cell', null, tipKey);
      const vEl = el('span', 'eng-kv-v', v);
      box.append(el('span', 'eng-kv-k', k), vEl);
      kv.append(box);
      return vEl;
    };
    const stepEl = addStat('DISCRETE TICK', 'k=0', 'p2sim.kv.tick');
    const vEl = addStat('LYAPUNOV V(x)', MISSING, 'p2sim.kv.lyap');
    const dvEl = addStat('ΔV = V(x+) − ρV(x)', MISSING, 'p2sim.kv.dv');
    const uEl = addStat('RV64IM CONTROL u', MISSING, 'p2sim.kv.u');
    const cpuEl = addStat('BARE-METAL WASM CPU', MISSING, 'p2sim.kv.cpu');
    addStat(`LEAN ${sys.cert?.lean_version ?? MISSING}`, `${fig(sys.cert?.leaf_count)} leaves · ${plain(sys.cert?.lean_axioms)} axioms · Passive u=0 ΔV=+${plain(sys.negative_controls?.passive_u0_leaf_dv_q20)}/2²⁰`, 'p2sim.kv.lean');
    infoPanel.append(kv);

    const foot = el('div', 'eng-btn-row');
    const pMeta = PROOF_KEY_BY_SYS[activeSysId];
    if (pMeta) {
      const pBtn = el('button', 'btn btn-xs btn-verify', pMeta.label);
      pBtn.type = 'button';
      pBtn.addEventListener('click', () => opts.onVerifyProof?.(pMeta.key));
      foot.append(pBtn);
    }
    const cpBtn = el('button', 'btn btn-xs btn-verify', 'VERIFY #104 (4D CARTPOLE)');
    cpBtn.type = 'button';
    cpBtn.addEventListener('click', () => opts.onVerifyProof?.('cartpole4d_crown_e4'));
    const docBtn = el('button', 'btn btn-xs', 'PHASE-2 RECEIPT DOC', 'p2sim.doc');
    docBtn.type = 'button';
    docBtn.addEventListener('click', () =>
      opts.onOpenSource?.('docs/research/lane1_phase2_6d_symplectic_quantum_receipt.md', {
        repo: 'forge',
        title: 'Lane 1 Phase-2 6D/Symplectic/2-Qubit Receipt',
      })
    );
    foot.append(cpBtn, docBtn);
    infoPanel.append(foot);

    statEls = { step: stepEl, v: vEl, dv: dvEl, u: uEl, cpu: cpuEl, badge: liveBadge };
    simGrid.append(cWrap, infoPanel);
    card.append(simGrid);
    hostEl.append(card);
  }

  const load = (path, read) =>
    fetch(assetUrl(path), { credentials: 'same-origin' }).then((r) => (r.ok ? read(r) : null)).catch(() => null);
  let loading = false;
  /** Loads the controllers and the checker. What fails is not kept, so the next visit asks again. */
  async function loadMissing() {
    if (loading || destroyed || (data && lratWasm)) return;
    loading = true;
    const [doc, wasm] = await Promise.all([
      data || load(CONTROLLERS, (r) => r.json()),
      lratWasm || load('/stage0_lrat.wasm', async (r) => (await WebAssembly.instantiate(await r.arrayBuffer(), {})).instance.exports),
    ]);
    loading = false;
    if (destroyed) return;
    lratWasm = wasm;
    if (data) return;
    if (!SYS_ORDER.some((id) => canSimulate(doc?.systems?.[id]))) {
      hostEl.replaceChildren(el('div', 'eng-err-msg', `${CONTROLLERS} could not be read, so none of its figures are shown.`));
      return;
    }
    data = { ...doc, systems: Object.fromEntries(Object.entries(doc.systems).filter(([, sys]) => canSimulate(sys))) };
    if (!data.systems[activeSysId]) activeSysId = SYS_ORDER.find((id) => data.systems[id]);
    renderShell();
    resetSim(false);
    scheduleNextFrame();
  }
  loadMissing();

  return {
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      if (paused) {
        stopFrame();
        return;
      }
      loadMissing();
      if (data) {
        drawFrame();
        scheduleNextFrame();
      }
    },
    isRunning: () => !destroyed && !paused && running && rafId !== 0,
    destroy: () => {
      destroyed = true;
      paused = true;
      stopFrame();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    },
  };
}
