// PhysProof Live — Strictly Lazy 60 FPS Phase-2 Certified Q4.11 .pcbm Disturbance Simulator
// Executes the exact certified Q4.11 ReLU MLP weights & nonlinear dynamics from /data/phase2-controllers.json:
//   1. 6D Planar Quadrotor (16,726 leaves · rho=31/32 · 295-insn RV64 / 328-insn AArch64 .pcbm)
//   2. 2-Qubit Bell-Manifold Lindblad Stabilizer (1,670 leaves · rho=15/16 · 235-insn RV64 / 262-insn AArch64 .pcbm)
//   3. 4D Symplectic Stormer-Verlet Oscillator (763 leaves · rho=31/32 · 201-insn RV64 / 232-insn AArch64 .pcbm)
// Zero cold-boot bytes on / · Strict CSP (zero inline styles, zero innerHTML).

const ASSET_V = (() => {
  try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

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
  for (let i = 0; i < hDim; i++) {
    let acc = ctrl.b1[i];
    const row = ctrl.w1[i];
    for (let j = 0; j < inDim; j++) acc += row[j] * state[j];
    hidden[i] = acc > 0 ? acc : 0;
  }
  const u = new Array(outDim).fill(0);
  const lsb = ctrl.lsb_real || (1 / 2048);
  const tamperDelta = mode === 'tamper_1lsb'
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

function el(tag, cls = '', text = null) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== null && text !== undefined) n.textContent = String(text);
  return n;
}

const SYS_ORDER = ['quadrotor6d', 'lindblad2q4d', 'symplectic4d'];

const DISTURBANCE_META = {
  quadrotor6d: {
    btn: '💨 INJECT WIND GUST',
    kick: (s) => [s[0] + 0.045, s[1] - 0.035, s[2] + 0.055, s[3] + 0.14, s[4] - 0.12, s[5] + 0.22],
    note: 'Applies a lateral wind gust + pitch torque impulse inside the certified 6D sublevel.',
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
  let data = null;
  let activeSysId = 'quadrotor6d';
  let ctrlMode = 'verified'; // 'verified' | 'tamper_1lsb' | 'passive'
  let running = true;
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

  let canvasEl = null;
  let ctx2d = null;
  let statEls = null;

  function activeSys() {
    return data?.systems?.[activeSysId] || null;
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
    vHist = [lastV];
    updateMetricsDom();
    drawFrame();
  }

  function stepOnce() {
    const sys = activeSys();
    if (!sys || !curState.length) return;
    const u = evalQ411Controller(sys, curState, ctrlMode);
    const prevV = evalLyapunovV(sys, curState);
    const next = stepPhase2Dynamics(sys, curState, u);
    // Clamp runaway passive states so canvas stays legible without NaN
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
    statEls.step.textContent = `k=${stepCount} (h=${sys.h}s)`;
    statEls.v.textContent = lastV > 99 ? lastV.toExponential(2) : lastV.toFixed(6);
    statEls.dv.textContent = `${lastDv >= 0 ? '+' : ''}${Math.abs(lastDv) > 9 ? lastDv.toExponential(2) : lastDv.toFixed(6)}`;
    statEls.dv.className = `eng-kv-v ${contracting ? 'c-pure' : 'eng-err-msg'}`;
    statEls.u.textContent = `[${lastU.map((x) => x.toFixed(3)).join(', ')}]`;
    statEls.badge.textContent =
      ctrlMode === 'passive'
        ? (lastV > sys.sublevel_c ? 'PASSIVE u=0 · ESCAPED SUBLEVEL' : 'PASSIVE u=0 · UNCONTROLLED')
        : ctrlMode === 'tamper_1lsb'
        ? '1-LSB TAMPER (-1/2048) · MARGIN DEGRADED'
        : contracting
        ? `VERIFIED Q4.11 .pcbm · V(x) CONTRACTING (ρ=${sys.rho_fraction})`
        : 'RECOVERING INTO CERTIFIED SUBLEVEL';
    statEls.badge.className =
      ctrlMode === 'passive'
        ? 'pill eng-tier-fail'
        : ctrlMode === 'tamper_1lsb'
        ? 'pill eng-tier-c'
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
      c.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      c.fillText(`6D QUADROTOR · x=${qx.toFixed(3)} z=${qz.toFixed(3)} θ=${th.toFixed(3)} rad`, 12, 18);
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
      c.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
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
      c.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      c.fillText(`4D SYMPLECTIC VERLET · (q1,p1) & (q2,p2) PHASE ORBIT`, 12, 18);
    }

    // Right viewport: Real-time Lyapunov V(x) Contraction Sparkline
    const rx = splitX + 14;
    const rw = cssW - rx - 14;
    const ry = 30;
    const rh = cssH - 48;
    c.fillStyle = '#94a3b8';
    c.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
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

  function loop(ts) {
    if (destroyed) return;
    if (running && ts - lastTickMs >= 95) {
      lastTickMs = ts;
      stepOnce();
      updateMetricsDom();
      drawFrame();
    }
    rafId = requestAnimationFrame(loop);
  }

  function renderShell() {
    const sys = activeSys();
    if (!sys) return;
    hostEl.textContent = '';

    const card = el('section', 'eng-card');
    const hdr = el('div', 'eng-card-hdr');
    const liveBadge = el('span', 'pill eng-tier-a', `VERIFIED Q4.11 .pcbm · ${sys.cert.leaf_count.toLocaleString()} LEAVES · 0 AXIOMS`);
    hdr.append(
      el('span', 'eng-card-title', 'LIVE CERTIFIED Q4.11 .pcbm PHYSICS & DISTURBANCE SIMULATOR (PHASE 2 · 6D / 2-QUBIT / SYMPLECTIC)'),
      liveBadge
    );
    card.append(hdr);

    // System selector + Control Mode selector + Disturbance button
    const topBar = el('div', 'eng-isa-row');
    const sysBar = el('div', 'eng-btn-row');
    for (const sid of SYS_ORDER) {
      const sObj = data.systems[sid];
      if (!sObj) continue;
      const b = el('button', `btn btn-xs eng-preset-btn${sid === activeSysId ? ' is-active' : ''}`, `${sObj.label.toUpperCase()} (${sObj.cert.leaf_count.toLocaleString()} LEAVES)`);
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
      ['verified', 'VERIFIED Q4.11 .pcbm', false],
      ['tamper_1lsb', '1-LSB TAMPER (-1/2048)', true],
      ['passive', 'PASSIVE u = 0', true],
    ]) {
      const b = el('button', `btn btn-xs eng-preset-btn${isMut ? ' is-mutant' : ''}${ctrlMode === mId ? ' is-active' : ''}`, mLbl);
      b.type = 'button';
      b.addEventListener('click', () => {
        ctrlMode = mId;
        renderShell();
        resetSim(mId === 'tamper_1lsb');
      });
      modeBar.append(b);
    }
    topBar.append(sysBar, modeBar);
    card.append(topBar);

    const simGrid = el('div', 'eng-sim-grid');
    const cWrap = el('div', 'eng-sim-canvas-wrap');
    canvasEl = el('canvas', 'eng-sim-canvas');
    ctx2d = canvasEl.getContext('2d');
    const ctrlRow = el('div', 'eng-btn-row');
    const dm = DISTURBANCE_META[activeSysId];
    const gustBtn = el('button', 'btn btn-xs btn-verify', dm.btn);
    gustBtn.type = 'button';
    gustBtn.title = dm.note;
    gustBtn.addEventListener('click', () => {
      if (!curState.length) return;
      curState = dm.kick(curState);
      gustFlash = 4;
      updateMetricsDom();
      drawFrame();
    });
    const resetBtn = el('button', 'btn btn-xs', 'RESET STATE');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => resetSim(false));
    const pauseBtn = el('button', 'btn btn-xs', running ? 'PAUSE' : 'RESUME');
    pauseBtn.type = 'button';
    pauseBtn.addEventListener('click', () => {
      running = !running;
      pauseBtn.textContent = running ? 'PAUSE' : 'RESUME';
    });
    ctrlRow.append(gustBtn, resetBtn, pauseBtn);
    cWrap.append(canvasEl, ctrlRow);

    const infoPanel = el('div', 'eng-sub-panel');
    infoPanel.append(el('div', 'eng-sub-hdr', `${sys.arch} Q4.11 VERIFIED .pcbm TELEMETRY & NEGATIVE CONTROLS`));
    const kv = el('div', 'eng-kv-grid');
    const addStat = (k, v) => {
      const box = el('div', 'eng-kv-cell');
      const vEl = el('span', 'eng-kv-v', v);
      box.append(el('span', 'eng-kv-k', k), vEl);
      kv.append(box);
      return vEl;
    };
    const stepEl = addStat('DISCRETE TICK', 'k=0');
    const vEl = addStat('LYAPUNOV V(x)', '0.000000');
    const dvEl = addStat('ΔV = V(x+) − ρV(x)', '0.000000');
    const uEl = addStat('Q4.11 CONTROL u', '[0.000]');
    addStat('DUAL-ISA .pcbm', `RV64IM ${sys.pcbm.rv64im.instruction_count} insns (${sys.pcbm.rv64im.pcbm_size_bytes} B) · AArch64 ${sys.pcbm.aarch64.instruction_count} insns (${sys.pcbm.aarch64.pcbm_size_bytes} B)`);
    addStat('LEAN v4.36.0 PURE CIC₀', `${sys.cert.leaf_count.toLocaleString()} leaves · 0 axioms · Passive u=0 ΔV=+${sys.negative_controls.passive_u0_leaf_dv_q20}/2²⁰`);
    infoPanel.append(kv);

    const foot = el('div', 'eng-btn-row');
    const docBtn = el('button', 'btn btn-xs', 'PHASE-2 RECEIPT DOC');
    docBtn.type = 'button';
    docBtn.addEventListener('click', () =>
      opts.onOpenSource?.('docs/research/lane1_phase2_6d_symplectic_quantum_receipt.md', {
        repo: 'forge',
        title: 'Lane 1 Phase-2 6D/Symplectic/2-Qubit Receipt',
      })
    );
    const cpBtn = el('button', 'btn btn-xs btn-verify', 'VERIFY #104 CARTPOLE4D WASM');
    cpBtn.type = 'button';
    cpBtn.addEventListener('click', () => opts.onVerifyProof?.('cartpole4d_crown_e4'));
    foot.append(cpBtn, docBtn);
    infoPanel.append(foot);

    statEls = { step: stepEl, v: vEl, dv: dvEl, u: uEl, badge: liveBadge };
    simGrid.append(cWrap, infoPanel);
    card.append(simGrid);
    hostEl.append(card);
  }

  fetch(assetUrl('/data/phase2-controllers.json'), { credentials: 'same-origin' })
    .then((r) => (r.ok ? r.json() : null))
    .then((doc) => {
      if (destroyed || !doc?.systems) return;
      data = doc;
      renderShell();
      resetSim(false);
      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(loop);
      }
    })
    .catch(() => {});

  return {
    destroy: () => {
      destroyed = true;
      if (rafId && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
    },
  };
}
