// PhysProof Live — Strictly Lazy #lab/silicon Observatory ("Bit from Electron -> It from Bit")
// Zero cold-boot bytes on / · Bare-metal ui.wasm SKY130 CMOS + DFF physics · Zero inline styles · Zero innerHTML · Strict CSP.
const { loadUiWasm } = await import(`./ui_wasm.js${new URL(import.meta.url).search}`);
const { MISSING, fig, fixed, has, loadProofs, plain, ratioOf, unit } = await import(`./figures.js${new URL(import.meta.url).search}`);

const SVG_NS = 'http://www.w3.org/2000/svg';
const SILICON_LIVE_RE = /Cmos0|CmosMutants0|ZeroAxiomKit|KernelClosures|MicroKernel|\[SILICON-LAB\]|CIC_0/i;
const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

export const LATTICE_NAMES = Object.freeze(['Low0', 'High1', 'MetaX', 'ShortConflict']);

function ensureSiliconLabCss() {
  if (typeof document === 'undefined' || document.getElementById('lab-silicon-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lab-silicon-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_silicon.css');
  document.head.appendChild(link);
}

function domEl(tag, cls = '', text = null) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function table(names, cls = '') {
  const tbl = domEl('table', `t-t ${cls}`.trim());
  const body = domEl('tbody');
  if (names.length) {
    const head = domEl('thead');
    const tr = domEl('tr');
    for (const [name, tipKey, right] of names) {
      const th = domEl('th', right ? 'r' : '', name);
      th.scope = 'col';
      if (tipKey) th.dataset.tipKey = tipKey;
      tr.appendChild(th);
    }
    head.appendChild(tr);
    tbl.appendChild(head);
  }
  tbl.appendChild(body);
  return { tbl, body };
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  return node;
}

const tip = (el, key, live = '') => {
  if (el && key) el.setAttribute('data-tip-key', String(key));
  if (el && live) el.setAttribute('data-tip-live', String(live));
  return el;
};

const dynTip = (el, title, tag, tone, tech, intuition) => {
  if (!el) return el;
  el.setAttribute('data-tip-title', String(title || ''));
  el.setAttribute('data-tip-tag', String(tag || ''));
  el.setAttribute('data-tip-tone', String(tone || 'neutral'));
  el.setAttribute('data-tip', `${String(tech || '').trim()}\x1e${String(intuition || '').trim()}`);
  return el;
};

function mapTipTone(t) {
  const s = String(t || '').toLowerCase();
  if (s === 'pure' || s === 'proved') return 'pure';
  if (s === 'neon' || s === 'cyan' || s === 'live' || s === 'progress') return 'live';
  if (s === 'audit' || s === 'gold' || s === 'sorry') return 'sorry';
  if (s === 'blocker' || s === 'ax' || s === 'crit') return 'ax';
  if (s === 'obstruction' || s === 'meta' || s === 'pillar') return 'pillar';
  return 'neutral';
}

const MUTANT_INTUITION = Object.freeze({
  0: 'Like two polite opposing switches that never turn on together: one cleanly connects the output wire to full power (1.8 V) or ground (0 V), snapping noisy signals back into crisp 1s and 0s.',
  1: 'Putting an NMOS transistor in the top slot is like filling a tank through a valve that shuts half a volt early: the output stalls at V_DD - V_tn instead of 1.8 V, starving downstream gates of a clean HIGH.',
  2: 'Without a top pull-up switch, turning the bottom transistor off leaves the output wire disconnected like an unattached antenna—it floats unpredictably in MetaX instead of snapping to 1.',
  3: 'Turning both top and bottom switches on together wires the supply straight to ground: a destructive crowbar current surges through the gate while pinning the output in limbo.',
  4: 'Digital gates stay crisp only because peak gain exceeds 1; once gain collapses below 1, every gate shrinks signals further until 1s and 0s blur together and the butterfly eye slams shut.',
  5: 'Named after Buridan\'s donkey stuck between identical haystacks: holding V_in right on switching midpoint V_M traps a continuous CMOS gate in MetaX because voltage cannot jump instantaneously.',
  6: 'A sneaky sequential race that passes every static DC check: overlapping master and slave clocks open both airlock doors at once so incoming data races straight through and collides in ShortConflict.',
});

const VECTOR_INTUITION = Object.freeze({
  'String.Internal.append': 'Tactic error-formatting boilerplate drags an opaque string helper straight into purely numerical proof closures, blocking zero-opaque CIC_0 verification until rewritten.',
  'eq_false / eq_true': 'Innocent simp rules rewrite propositions into equalities with True or False via propext—making purely constructive finite checks look classical on paper.',
  'and_self': 'Rewriting (P and P) = P as an equality instead of logical equivalence silently injects propext into simple boolean and arithmetic simplifications.',
  'Eq.propIntro': 'Low-level Lean Init helper wrapping propext whenever simp, decide, or omega converts logical equivalence into propositional equality.',
  'Int.subNatNat_elim': 'Signed-integer arithmetic helper pulled in by omega bounds; replacing it with direct constructive Nat/Int combinators eliminates propext cleanly.',
  'Nat.le_div_iff_mul_le': 'Division-inequality simp lemma that sneaks Init propext into exact integer and rational certificates unless discharged constructively.',
  'Lean.opaqueId': 'Internal opaque barrier inserted by grind and ring tactics; stripping it unlocks zero-opaque nanoda_lib verification and massive DAG compression.',
});

const LADDER_INTUITION = Object.freeze({
  'landauer-300k': 'Nature\'s absolute floor for forgetting one classical bit at room temperature: no silicon, biological, or quantum computer can erase a bit cheaper without breaking the Second Law.',
  'sky130-inv': 'Why real transistors burn hundreds of thousands of times the Landauer floor: the energy buys a wide butterfly safety cushion so room-temperature thermal noise cannot flip bits.',
  'soc001-vault': 'Scaling from one inverter to a full 64-bit hardware capability vault gate costs 64 times the energy and crosses from formal RTL-IR proofs into external Yosys gate synthesis (SOC-007).',
  'soc008-foundry': 'Real chip wires, manufacturing variations, temperature corners, and cosmic-ray bit flips live in physical silicon beyond math—explicitly fenced off under SOC-008.',
});

export function siliconStatusMeta(status) {
  const s = String(status || 'IN PROGRESS').toUpperCase();
  if (s === 'PROVED & KERNEL-VERIFIED' || s === 'PASS' || s === 'PURE CIC_0') {
    return { label: s, pillCls: 'si-pill si-st-proved', cardCls: 'is-proved', key: 'proved' };
  }
  if (s.includes('BLOCKER') || s.includes('PIVOT') || s.includes('FAIL') || s.includes('SHORT')) {
    return { label: s, pillCls: 'si-pill si-st-blocker', cardCls: 'is-blocker', key: 'blocker' };
  }
  if (s.includes('AUDIT') || s.includes('PARTIAL') || s.includes('PROPEXT')) {
    return { label: s, pillCls: 'si-pill si-st-audit', cardCls: 'is-audit', key: 'audit' };
  }
  if (s.includes('QUARANTINED') || s.includes('TCB') || s.includes('BURIDAN') || s.includes('OBSTRUCTION')) {
    return { label: s, pillCls: 'si-pill si-st-obstruction', cardCls: 'is-obstruction', key: 'obstruction' };
  }
  return { label: s, pillCls: 'si-pill si-st-progress', cardCls: 'is-progress', key: 'progress' };
}

export function filterSiliconLiveEvents(events) {
  if (!Array.isArray(events)) return [];
  return events.filter((e) => {
    const m = String(e?.module || '');
    const t = String(e?.text || '');
    return SILICON_LIVE_RE.test(m) || SILICON_LIVE_RE.test(t);
  });
}

/**
 * Bare-metal #![no_std] Rust Wasm SKY130 CMOS inverter VTC, butterfly noise margins,
 * 4-valued switch lattice, currents, and Landauer ratio (`ui.wasm::silicon_cmos_vtc`).
 */
export function runSiliconCmosVtc(uiWasm, opts = {}) {
  const vddMv = Math.max(900, Math.min(2500, Number.isFinite(Number(opts.vddMv)) ? Number(opts.vddMv) : 1800));
  const vtnMv = Math.max(250, Math.min(950, Number.isFinite(Number(opts.vtnMv)) ? Number(opts.vtnMv) : 520));
  const vtpMv = Math.max(250, Math.min(950, Number.isFinite(Number(opts.vtpMv)) ? Number(opts.vtpMv) : 540));
  const vinMv = Math.max(0, Math.min(vddMv, Number.isFinite(Number(opts.vinMv)) ? Number(opts.vinMv) : 180));
  const fanout = Math.max(1, Math.min(16, Math.round(Number(opts.fanout) || 1)));
  const mutantId = Math.max(0, Math.min(6, Math.round(Number(opts.mutantId) || 0)));
  const samples = Math.max(16, Math.min(128, Math.round(Number(opts.samples) || 97)));

  const t0 = performance.now();
  const packed = uiWasm.silicon_cmos_vtc(vddMv, vtnMv, vtpMv, vinMv, fanout, mutantId, samples);
  const elapsedMs = performance.now() - t0;

  const count = packed & 0xffff;
  const latticeCode = Math.max(0, Math.min(3, (packed >>> 16) & 3));
  const rawU = new Float32Array(uiWasm.memory.buffer, uiWasm.bulk_ptr((count + 1) * 4), count + 1);

  const collapsed = mutantId === 3 || mutantId === 4;
  const mid = (mutantId === 2 ? 0.25 : 0.5) - (mutantId === 1 ? (0.5 * vtnMv) / vddMv : 0);
  const hdv = collapsed ? 0.0625 : mid;
  const uM = mid + (0.5 * (vtnMv - vtpMv)) / vddMv;
  const vM = uM * vddMv;
  const k = collapsed ? 8.0 : 48.0;
  const gain = hdv * k;

  let vIl;
  let vIh;
  let vOh;
  let vOl;
  if (gain > 1.0) {
    const sg = Math.sqrt(gain);
    const duKnee = (sg - 1.0) / k;
    const sp = (sg - 1.0) / sg;
    vIl = Math.max(0, (uM - duKnee) * vddMv);
    vIh = Math.min(vddMv, (uM + duKnee) * vddMv);
    vOh = Math.min(vddMv, (mid + hdv * sp) * vddMv);
    vOl = Math.max(0, (mid - hdv * sp) * vddMv);
  } else {
    vIl = 0.4 * vddMv;
    vIh = 0.6 * vddMv;
    vOh = (mid + hdv) * vddMv;
    vOl = (mid - hdv) * vddMv;
  }

  const nmL = vIl - vOl;
  const nmH = vOh - vIh;
  const fullRail = mutantId === 0 || mutantId === 5 || mutantId === 6;
  const staticOk =
    fullRail &&
    0 <= vOl &&
    vOl < vIl &&
    vIl < vIh &&
    vIh < vOh &&
    vOh <= vddMv &&
    vOh >= 0.8 * vddMv &&
    vOl <= 0.2 * vddMv &&
    nmL > 0 &&
    nmH > 0;

  const calcCurrents = (vIn) => {
    const vgsP = Math.max(0, vddMv - vIn - vtpMv);
    const vgsN = Math.max(0, vIn - vtnMv);
    const ip =
      mutantId === 2
        ? 0
        : mutantId === 3
          ? 1520 + 0.35 * vgsP
          : (mutantId === 1 ? 0.55 : 1.0) * 0.00082 * vgsP * vgsP;
    const inCur = mutantId === 3 ? 1520 + 0.35 * vgsN : 0.00086 * vgsN * vgsN;
    return { ip, inCur };
  };

  const points = [];
  const stepMv = count > 1 ? vddMv / (count - 1) : vddMv;
  for (let i = 0; i < count; i++) {
    const vi = i * stepMv;
    const { ip, inCur } = calcCurrents(vi);
    points.push({ vin: vi, vout: rawU[i] * vddMv, ip, inCur });
  }

  const opVin = mutantId === 5 ? vM : vinMv;
  const opVout = rawU[count] * vddMv;
  const opCur = calcCurrents(opVin);
  const opIshort = Math.min(opCur.ip, opCur.inCur);

  // SKY130 unit inverter load C_unit = 1.00 fF (+0.65 fF per additional fanout), E_sw = 0.5 * C_L * V_DD^2
  const cLoadFf = 1.0 + 0.65 * (fanout - 1);
  const vddV = vddMv / 1000;
  const eSwFj = 0.5 * cLoadFf * vddV * vddV;
  const landauerRatio = (eSwFj * 1e6) / 2.87058017;

  return {
    vddMv,
    vtnMv,
    vtpMv,
    fanout,
    mutantId,
    samples: count,
    elapsedMs,
    vOl,
    vIl,
    vIh,
    vOh,
    nmL,
    nmH,
    staticOk,
    latticeCode,
    latticeName: LATTICE_NAMES[latticeCode],
    opVin,
    opVout,
    opIp: opCur.ip,
    opIn: opCur.inCur,
    opIshort,
    eSwFj,
    landauerRatio,
    vM,
    points,
  };
}

/**
 * Bare-metal #![no_std] Rust Wasm dual-phase master-slave DFF timing oscilloscope
 * (`ui.wasm::silicon_dff_waveform`).
 */
export function runSiliconDffWaveform(uiWasm, opts = {}) {
  const tSetupPs = Math.max(10, Math.min(200, Math.round(Number.isFinite(Number(opts.tSetupPs)) ? Number(opts.tSetupPs) : 50)));
  const tHoldPs = Math.max(10, Math.min(200, Math.round(Number.isFinite(Number(opts.tHoldPs)) ? Number(opts.tHoldPs) : 40)));
  const dataEdgePs = Math.max(80, Math.min(880, Math.round(Number.isFinite(Number(opts.dataEdgePs)) ? Number(opts.dataEdgePs) : 240)));
  const overlapPs = Math.max(0, Math.min(180, Math.round(Number.isFinite(Number(opts.overlapPs)) ? Number(opts.overlapPs) : 0)));
  const mutantId = Math.max(0, Math.min(6, Math.round(Number(opts.mutantId) || 0)));
  const steps = Math.max(16, Math.min(160, Math.round(Number(opts.steps) || 121)));

  const t0 = performance.now();
  const packed = uiWasm.silicon_dff_waveform(tSetupPs, tHoldPs, dataEdgePs, overlapPs, mutantId, steps);
  const elapsedMs = performance.now() - t0;

  const count = packed & 0xff;
  const finalLatticeCode = Math.max(0, Math.min(3, (packed >>> 8) & 3));
  const phi1EndPs = packed >>> 16;
  const phi2StartPs = 1000 - phi1EndPs;
  const effOverlapPs = mutantId === 6 ? Math.max(60, overlapPs) : overlapPs;
  const overlapViol = effOverlapPs > 0;
  const setupMarginPs = phi1EndPs - tSetupPs - dataEdgePs;
  const holdMarginPs = dataEdgePs - (phi1EndPs + tHoldPs);
  const setupViol = !overlapViol && dataEdgePs >= phi1EndPs - tSetupPs && dataEdgePs <= phi1EndPs;
  const holdViol = !overlapViol && dataEdgePs > phi1EndPs && dataEdgePs <= phi1EndPs + tHoldPs;
  const deterministicOk = finalLatticeCode < 2 && !setupViol && !holdViol && !overlapViol;

  const rawQ = new Uint8Array(uiWasm.memory.buffer, uiWasm.bulk_ptr(count), count);
  const dt = count > 1 ? 1000 / (count - 1) : 10;
  const trace = [];
  for (let i = 0; i < count; i++) {
    const tPs = i * dt;
    const phi1 = tPs <= phi1EndPs ? 1 : 0;
    const phi2 = tPs >= phi2StartPs ? 1 : 0;
    const d = tPs >= dataEdgePs ? 1 : 0;
    const qCode = rawQ[i];
    let qMaster;
    if (qCode === 1 || qCode === 3) {
      const env = Math.exp(-Math.max(0, tPs - phi1EndPs) / 145);
      qMaster = 0.5 + 0.28 * env * (qCode === 3 ? 1 : -1);
    } else {
      qMaster = qCode * 0.25;
    }
    const qSlave = tPs < phi2StartPs ? 0 : qMaster;
    trace.push({ tPs, phi1, phi2, d, qMaster, qSlave });
  }

  return {
    tSetupPs,
    tHoldPs,
    dataEdgePs,
    overlapPs: effOverlapPs,
    mutantId,
    steps: count,
    elapsedMs,
    phi1EndPs,
    phi2StartPs,
    effOverlapPs,
    setupViol,
    holdViol,
    overlapViol,
    finalLatticeCode,
    finalLatticeName: LATTICE_NAMES[finalLatticeCode],
    setupMarginPs,
    holdMarginPs,
    deterministicOk,
    trace,
  };
}

function latticeColor(code) {
  if (code === 1) return '#2ef29d';
  if (code === 0) return '#38e8ff';
  if (code === 3) return '#ff4066';
  return '#c084fc';
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/**
 * Render animated OLED-noir SKY130 CMOS Transistor Cross-Section & Carrier Flow on Canvas.
 */
function drawSiliconDie(ctx, W, H, vtc, timeS) {
  ctx.clearRect(0, 0, W, H);
  // Deep silicon wafer substrate
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#04070d');
  bg.addColorStop(0.5, '#05080f');
  bg.addColorStop(1, '#030509');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle photolithography reticle grid
  ctx.strokeStyle = 'rgba(56,232,255,0.05)';
  ctx.lineWidth = 1;
  for (let gx = 24; gx < W; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 24; gy < H; gy += 32) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }

  const mut = vtc.mutantId;
  const vddFrac = vtc.vddMv / 2500;
  const outFrac = Math.max(0, Math.min(1, vtc.opVout / Math.max(1, vtc.vddMv)));
  const inFrac = Math.max(0, Math.min(1, vtc.opVin / Math.max(1, vtc.vddMv)));
  const pmosOn = mut === 2 ? 0 : mut === 3 ? 1 : Math.max(0, Math.min(1, (vtc.vddMv - vtc.opVin - vtc.vtpMv) / 600));
  const nmosOn = mut === 3 ? 1 : Math.max(0, Math.min(1, (vtc.opVin - vtc.vtnMv) / 600));
  const latCol = latticeColor(vtc.latticeCode);

  const cx = 335;
  const vddY = 44;
  const gndY = H - 40;
  const midY = H * 0.5;
  const pmosY = 136;
  const nmosY = H - 134;

  // === Top V_DD Gold Metal-1 Supply Rail ===
  const vddCol = mut === 3 ? '#ff4066' : mut === 1 ? '#f59e0b' : '#f5b841';
  ctx.save();
  ctx.shadowColor = vddCol;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = vddCol;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(56, vddY);
  ctx.lineTo(W - 44, vddY);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = vddCol;
  ctx.font = '400 12px "Google Sans Code", ui-monospace, monospace';
  ctx.fillText(`METAL-1 · V_DD = ${(vtc.vddMv / 1000).toFixed(2)} V`, 62, vddY - 11);
  if (mut === 1) {
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`RAIL CLIP <= ${(Math.max(0, vtc.vddMv - vtc.vtnMv) / 1000).toFixed(2)} V (NMOS V_tn DROP!)`, 315, vddY - 11);
  } else if (mut === 3) {
    ctx.fillStyle = '#ff4066';
    ctx.fillText(`CROWBAR SHORT · I_SHORT = ${vtc.opIshort.toFixed(0)} uA`, 330, vddY - 11);
  } else {
    ctx.fillStyle = '#8da0b8';
    ctx.fillText(`SKY130 130nm · E_sw = ${vtc.eSwFj.toFixed(2)} fJ`, 455, vddY - 11);
  }

  // === Bottom GND Rail ===
  ctx.save();
  ctx.shadowColor = '#38e8ff';
  ctx.shadowBlur = 8;
  ctx.strokeStyle = '#2a6f97';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(56, gndY);
  ctx.lineTo(W - 44, gndY);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#6ec8e8';
  ctx.font = '400 12px "Google Sans Code", ui-monospace, monospace';
  ctx.fillText('METAL-1 · GND (0.00 V · P-SUBSTRATE BULK)', 62, gndY + 20);

  // === Upper PMOS Pull-Up Well (or MutantC1 Swapped NMOS / MutantC2 Open) ===
  drawRoundedRect(ctx, cx - 82, pmosY - 48, 164, 96, 8);
  ctx.fillStyle = mut === 2 ? 'rgba(255,64,102,0.06)' : mut === 1 ? 'rgba(245,184,65,0.11)' : 'rgba(245,184,65,0.08)';
  ctx.fill();
  ctx.strokeStyle = mut === 2 ? 'rgba(255,64,102,0.55)' : mut === 1 ? '#f5b841' : 'rgba(245,184,65,0.45)';
  ctx.lineWidth = 1.5;
  if (mut === 2) ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Vertical trace V_DD -> PMOS -> Mid
  ctx.strokeStyle = mut === 2 ? 'rgba(255,64,102,0.4)' : vddCol;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, vddY);
  ctx.lineTo(cx, pmosY - 30);
  ctx.stroke();

  if (mut === 2) {
    // Open-circuit X break
    ctx.strokeStyle = '#ff4066';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 14, pmosY - 14);
    ctx.lineTo(cx + 14, pmosY + 14);
    ctx.moveTo(cx + 14, pmosY - 14);
    ctx.lineTo(cx - 14, pmosY + 14);
    ctx.stroke();
    ctx.fillStyle = '#ff7a95';
    ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText('OPEN PULL-UP', cx + 22, pmosY - 2);
    ctx.fillText('HIGH-Z (MetaX)', cx + 22, pmosY + 14);
  } else {
    // Diffusion pockets + active channel
    ctx.fillStyle = mut === 1 ? '#38e8ff' : '#f5b841';
    ctx.fillRect(cx - 16, pmosY - 34, 32, 16);
    ctx.fillRect(cx - 16, pmosY + 18, 32, 16);
    // Conduction channel glow
    ctx.save();
    ctx.fillStyle = mut === 3
      ? 'rgba(255,64,102,0.75)'
      : `rgba(245,184,65,${(0.12 + 0.72 * pmosOn).toFixed(2)})`;
    ctx.shadowColor = mut === 3 ? '#ff4066' : '#f5b841';
    ctx.shadowBlur = 12 * (mut === 3 ? 1 : pmosOn);
    ctx.fillRect(cx - 11, pmosY - 18, 22, 36);
    ctx.restore();
    // Gate oxide + poly bar + PMOS inversion bubble
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - 32, pmosY - 26, 7, 52);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 38, pmosY - 24);
    ctx.lineTo(cx - 38, pmosY + 24);
    ctx.stroke();
    if (mut !== 1) {
      ctx.beginPath();
      ctx.arc(cx - 46, pmosY, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#05070a';
      ctx.fill();
      ctx.strokeStyle = '#f5b841';
      ctx.stroke();
    }
    ctx.fillStyle = mut === 1 ? '#fbbf24' : '#f5b841';
    ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText(mut === 1 ? 'SWAPPED NMOS!' : 'PMOS PULL-UP', cx + 24, pmosY - 6);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText(`I_p = ${vtc.opIp.toFixed(1)} uA`, cx + 24, pmosY + 11);
  }

  // Drain trace PMOS -> Mid node
  ctx.strokeStyle = mut === 2 ? '#c084fc' : latCol;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, pmosY + 34);
  ctx.lineTo(cx, midY);
  ctx.stroke();

  // === Lower NMOS Pull-Down Well ===
  drawRoundedRect(ctx, cx - 82, nmosY - 48, 164, 96, 8);
  ctx.fillStyle = 'rgba(56,232,255,0.07)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56,232,255,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Drain trace Mid -> NMOS
  ctx.strokeStyle = latCol;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, midY);
  ctx.lineTo(cx, nmosY - 34);
  ctx.stroke();

  // NMOS diffusion pockets + active channel
  ctx.fillStyle = '#38e8ff';
  ctx.fillRect(cx - 16, nmosY - 34, 32, 16);
  ctx.fillRect(cx - 16, nmosY + 18, 32, 16);
  ctx.save();
  ctx.fillStyle = mut === 3
    ? 'rgba(255,64,102,0.75)'
    : `rgba(56,232,255,${(0.12 + 0.72 * nmosOn).toFixed(2)})`;
  ctx.shadowColor = mut === 3 ? '#ff4066' : '#38e8ff';
  ctx.shadowBlur = 12 * (mut === 3 ? 1 : nmosOn);
  ctx.fillRect(cx - 11, nmosY - 18, 22, 36);
  ctx.restore();

  // Gate oxide + poly bar
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(cx - 32, nmosY - 26, 7, 52);
  ctx.strokeStyle = '#38e8ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 38, nmosY - 24);
  ctx.lineTo(cx - 38, nmosY + 24);
  ctx.stroke();

  ctx.fillStyle = '#38e8ff';
  ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
  ctx.fillText('NMOS PULL-DN', cx + 24, nmosY - 6);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
  ctx.fillText(`I_n = ${vtc.opIn.toFixed(1)} uA`, cx + 24, nmosY + 11);

  // Source trace NMOS -> GND
  ctx.strokeStyle = '#38e8ff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, nmosY + 34);
  ctx.lineTo(cx, gndY);
  ctx.stroke();

  // === Left Polysilicon Gate Input Bus (V_in) ===
  const gateX = 162;
  const inCol = mut === 5 ? '#c084fc' : inFrac > 0.6 ? '#2ef29d' : inFrac < 0.4 ? '#38e8ff' : '#c084fc';
  ctx.strokeStyle = inCol;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(78, midY);
  ctx.lineTo(gateX, midY);
  ctx.moveTo(gateX, pmosY);
  ctx.lineTo(gateX, nmosY);
  ctx.moveTo(gateX, pmosY);
  ctx.lineTo(cx - (mut === 1 ? 38 : 52), pmosY);
  ctx.moveTo(gateX, nmosY);
  ctx.lineTo(cx - 38, nmosY);
  ctx.stroke();

  // Input badge pill
  drawRoundedRect(ctx, 20, midY - 34, 126, 68, 6);
  ctx.fillStyle = '#060c14';
  ctx.fill();
  ctx.strokeStyle = inCol;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
  ctx.fillText('POLY GATE IN', 32, midY - 14);
  ctx.fillStyle = inCol;
  ctx.font = '400 15px "Google Sans Code", ui-monospace, monospace';
  ctx.fillText(`${vtc.opVin.toFixed(0)} mV`, 32, midY + 7);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
  ctx.fillText(mut === 5 ? 'BURIDAN LOCK' : `V_M=${vtc.vM.toFixed(0)}mV`, 32, midY + 23);

  // === Right Output Node + Load Capacitor C_L ===
  const outEndX = 560;
  ctx.save();
  ctx.shadowColor = latCol;
  ctx.shadowBlur = 10;
  ctx.strokeStyle = latCol;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx, midY);
  ctx.lineTo(outEndX, midY);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, midY, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = latCol;
  ctx.fill();
  ctx.restore();

  // Load Capacitor C_L vertical charge column
  const capX = outEndX;
  ctx.strokeStyle = latCol;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(capX, midY);
  ctx.lineTo(capX, midY + 42);
  ctx.moveTo(capX - 24, midY + 42);
  ctx.lineTo(capX + 24, midY + 42);
  ctx.moveTo(capX - 24, midY + 58);
  ctx.lineTo(capX + 24, midY + 58);
  ctx.moveTo(capX, midY + 58);
  ctx.lineTo(capX, gndY);
  ctx.stroke();

  // Charge level meter beside C_L
  const meterX = capX + 44;
  const meterY = 86;
  const meterH = 196;
  drawRoundedRect(ctx, meterX, meterY, 82, meterH, 6);
  ctx.fillStyle = '#040810';
  ctx.fill();
  ctx.strokeStyle = '#1b2b40';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const fillH = Math.max(4, outFrac * (meterH - 60));
  ctx.fillStyle = latCol;
  ctx.globalAlpha = 0.25;
  ctx.fillRect(meterX + 8, meterY + meterH - 12 - fillH, 66, fillH);
  ctx.globalAlpha = 1;
  ctx.fillStyle = latCol;
  ctx.fillRect(meterX + 8, meterY + meterH - 12 - fillH, 66, 3);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
  ctx.fillText('V_OUT NODE', meterX + 8, meterY + 16);
  ctx.fillStyle = latCol;
  ctx.font = '400 13px "Google Sans Code", ui-monospace, monospace';
  ctx.fillText(`${vtc.opVout.toFixed(0)} mV`, meterX + 8, meterY + 34);

  // Lattice pill card
  drawRoundedRect(ctx, meterX - 42, meterY + meterH + 14, 156, 48, 6);
  ctx.fillStyle = '#060a12';
  ctx.fill();
  ctx.strokeStyle = latCol;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
  ctx.fillText(`C_L = ${(1 + 0.65 * (vtc.fanout - 1)).toFixed(2)} fF (FO=${vtc.fanout})`, meterX - 34, meterY + meterH + 30);
  ctx.fillStyle = latCol;
  ctx.font = '400 12px "Google Sans Code", ui-monospace, monospace';
  ctx.fillText(`LATTICE: ${vtc.latticeName}`, meterX - 34, meterY + meterH + 50);

  // === Animated Carrier Particle Streams ===
  // Gold Holes (h+) flowing V_DD -> PMOS -> V_out
  if (mut !== 2 && (pmosOn > 0.05 || vtc.opIp > 0.5)) {
    const pCount = mut === 3 ? 10 : Math.max(3, Math.round(3 + 6 * pmosOn));
    const speed = mut === 3 ? 1.8 : 0.45 + 0.9 * pmosOn;
    ctx.save();
    ctx.shadowColor = '#f5b841';
    ctx.shadowBlur = 10;
    for (let k = 0; k < pCount; k++) {
      const phase = ((timeS * speed + k / pCount) % 1);
      let px = cx;
      let py = vddY + phase * (midY - vddY);
      if (mut !== 3 && phase > 0.78) {
        const sub = (phase - 0.78) / 0.22;
        px = cx + sub * (outEndX - cx);
        py = midY;
      }
      ctx.fillStyle = mut === 3 ? '#ff7a95' : '#f5b841';
      ctx.beginPath();
      ctx.arc(px + Math.sin(timeS * 6 + k) * 2.5, py, 3.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Cyan Electrons (e-) flowing V_out -> NMOS -> GND
  if (nmosOn > 0.05 || vtc.opIn > 0.5) {
    const nCount = mut === 3 ? 10 : Math.max(3, Math.round(3 + 6 * nmosOn));
    const speed = mut === 3 ? 1.8 : 0.45 + 0.9 * nmosOn;
    ctx.save();
    ctx.shadowColor = '#38e8ff';
    ctx.shadowBlur = 10;
    for (let k = 0; k < nCount; k++) {
      const phase = ((timeS * speed + k / nCount) % 1);
      let px = cx;
      let py = midY + phase * (gndY - midY);
      if (mut !== 3 && phase < 0.22) {
        const sub = phase / 0.22;
        px = outEndX - sub * (outEndX - cx);
        py = midY;
      }
      ctx.fillStyle = mut === 3 ? '#ff4066' : '#38e8ff';
      ctx.beginPath();
      ctx.arc(px + Math.cos(timeS * 7 + k) * 2.5, py, 3.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // === MutantC3 Crimson Crowbar Plasma Arc ===
  if (mut === 3) {
    ctx.save();
    ctx.shadowColor = '#ff4066';
    ctx.shadowBlur = 18;
    for (let bolt = 0; bolt < 2; bolt++) {
      ctx.strokeStyle = bolt === 0 ? '#ff4066' : '#ffe4e6';
      ctx.lineWidth = bolt === 0 ? 3.2 : 1.3;
      ctx.beginPath();
      const segs = 14;
      for (let s = 0; s <= segs; s++) {
        const frac = s / segs;
        const y = vddY + frac * (gndY - vddY);
        const jitter = s === 0 || s === segs ? 0 : Math.sin(timeS * 32 + s * 4.7 + bolt * 2.1) * (bolt === 0 ? 15 : 8);
        const x = cx + jitter;
        if (s === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // === Ghostly Buridan / Floating MetaX Indeterminacy Shimmer ===
  if (vtc.latticeCode === 2) {
    ctx.save();
    for (let ring = 0; ring < 3; ring++) {
      const r = 14 + ((timeS * 28 + ring * 18) % 52);
      const alpha = Math.max(0, 1 - r / 66) * 0.55;
      ctx.strokeStyle = `rgba(192,132,252,${alpha.toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx + 108, midY, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#e9d5ff';
    ctx.font = '400 12px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText('? MetaX', cx + 82, midY - 12);
    ctx.restore();
  }

  // === MutantC6 Dynamic Clock Hazard Watermark ===
  if (mut === 6) {
    ctx.save();
    const pulse = 0.6 + 0.4 * Math.sin(timeS * 6);
    ctx.strokeStyle = `rgba(255,64,102,${pulse.toFixed(2)})`;
    ctx.fillStyle = 'rgba(255,64,102,0.12)';
    drawRoundedRect(ctx, 20, 62, 210, 44, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff809a';
    ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText('DC STATIC PASSES — BUT DFF', 30, 80);
    ctx.fillText('phi1 ^ phi2 OVERLAP RACES BELOW', 30, 96);
    ctx.restore();
  }

  // Subtle supply-level micro-bar in top-right corner
  ctx.fillStyle = '#64748b';
  ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
  ctx.fillText(`V_DD SCALE ${(vddFrac * 100).toFixed(0)}%`, W - 150, H - 20);
}

/**
 * Render VTC Butterfly Noise-Margin Eye Diagram + Operating Point on Canvas.
 */
function drawButterflyVtc(ctx, W, H, vtc) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  const padL = 58;
  const padR = 24;
  const padT = 34;
  const padB = 46;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const vdd = Math.max(1, vtc.vddMv);
  const mapX = (v) => padL + (Math.max(0, Math.min(vdd, v)) / vdd) * plotW;
  const mapY = (v) => padT + plotH - (Math.max(0, Math.min(vdd, v)) / vdd) * plotH;

  // Grid & axis labels
  ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
  for (let i = 0; i <= 4; i++) {
    const mv = (vdd * i) / 4;
    const x = mapX(mv);
    const y = mapY(mv);
    ctx.strokeStyle = i === 0 || i === 4 ? '#223248' : '#121c2a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(W - padR, y);
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();

    ctx.fillStyle = '#7f93ab';
    ctx.textAlign = 'right';
    ctx.fillText(`${mv.toFixed(0)}`, padL - 7, y + 3);
    ctx.textAlign = 'center';
    ctx.fillText(`${mv.toFixed(0)}`, x, padT + plotH + 16);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('V_in (mV)  [drag/click to sweep]', padL + plotW * 0.34, H - 10);
  ctx.save();
  ctx.translate(15, padT + plotH * 0.64);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('V_out (mV)', 0, 0);
  ctx.restore();

  // Forbidden Buridan Chasm vertical & horizontal bands
  if (vtc.vIh > vtc.vIl) {
    const xIl = mapX(vtc.vIl);
    const xIh = mapX(vtc.vIh);
    const yIh = mapY(vtc.vIh);
    const yIl = mapY(vtc.vIl);
    ctx.fillStyle = 'rgba(192,132,252,0.11)';
    ctx.fillRect(xIl, padT, xIh - xIl, plotH);
    ctx.fillRect(padL, yIh, plotW, yIl - yIh);
    ctx.strokeStyle = 'rgba(192,132,252,0.35)';
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(xIl, padT, xIh - xIl, plotH);
    ctx.setLineDash([]);
    ctx.fillStyle = '#c084fc';
    ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
    const chasm = plotW < 420 ? 'V_IL…V_IH' : 'BURIDAN CHASM (V_IL, V_IH)';
    ctx.fillText(chasm, Math.min(xIl + 4, W - padR - ctx.measureText(chasm).width - 2), padT + 13);
  }

  // Inscribed NM_H (upper-left) & NM_L (lower-right) Butterfly Eyes
  if (vtc.nmH > 0 && vtc.nmL > 0 && vtc.staticOk) {
    // Upper-left NM_H square: x in [vOl, vIl], y in [vIh, vOh]
    const ux = mapX(vtc.vOl);
    const uw = mapX(vtc.vIl) - ux;
    const uy = mapY(vtc.vOh);
    const uh = mapY(vtc.vIh) - uy;
    ctx.fillStyle = 'rgba(245,184,65,0.13)';
    ctx.fillRect(ux, uy, uw, uh);
    ctx.strokeStyle = 'rgba(245,184,65,0.72)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(ux, uy, uw, uh);
    ctx.fillStyle = '#f5b841';
    ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText(`NM_H ${vtc.nmH.toFixed(0)}mV`, ux + 6, uy + 15);

    // Lower-right NM_L square: x in [vIh, vOh], y in [vOl, vIl]
    const lx = mapX(vtc.vIh);
    const lw = mapX(vtc.vOh) - lx;
    const ly = mapY(vtc.vIl);
    const lh = mapY(vtc.vOl) - ly;
    ctx.fillStyle = 'rgba(46,242,157,0.13)';
    ctx.fillRect(lx, ly, lw, lh);
    ctx.strokeStyle = 'rgba(46,242,157,0.75)';
    ctx.strokeRect(lx, ly, lw, lh);
    ctx.fillStyle = '#2ef29d';
    ctx.fillText(`NM_L ${vtc.nmL.toFixed(0)}mV`, lx + 6, ly + lh - 7);
  } else {
    drawRoundedRect(ctx, padL + plotW * 0.22, padT + plotH * 0.42, plotW * 0.56, 36, 5);
    ctx.fillStyle = 'rgba(255,64,102,0.18)';
    ctx.fill();
    ctx.strokeStyle = '#ff4066';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#ff809a';
    ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      vtc.mutantId === 1
        ? `RAIL DROP VIOLATION: V_OH=${vtc.vOh.toFixed(0)}mV < 0.8·V_DD`
        : `BUTTERFLY EYE COLLAPSED (NM_L=${vtc.nmL.toFixed(0)}, NM_H=${vtc.nmH.toFixed(0)} mV)`,
      padL + plotW * 0.5,
      padT + plotH * 0.42 + 22
    );
    ctx.textAlign = 'left';
  }

  // Diagonal V_out = V_in
  ctx.strokeStyle = 'rgba(148,163,184,0.32)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(mapX(0), mapY(0));
  ctx.lineTo(mapX(vdd), mapY(vdd));
  ctx.stroke();
  ctx.setLineDash([]);

  // Shoot-through current silhouette I_short(V_in)
  let maxI = 1;
  for (const pt of vtc.points) {
    const sh = Math.min(pt.ip, pt.inCur);
    if (sh > maxI) maxI = sh;
  }
  ctx.beginPath();
  for (let i = 0; i < vtc.points.length; i++) {
    const pt = vtc.points[i];
    const sh = Math.min(pt.ip, pt.inCur);
    const x = mapX(pt.vin);
    const y = padT + plotH - (sh / maxI) * (plotH * 0.22);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = 'rgba(255,64,102,0.55)';
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.setLineDash([]);

  // Mirrored Inverter VTC (x = V_out, y = V_in) in Gold
  ctx.save();
  ctx.shadowColor = '#f5b841';
  ctx.shadowBlur = 8;
  ctx.strokeStyle = '#f5b841';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let i = 0; i < vtc.points.length; i++) {
    const pt = vtc.points[i];
    const x = mapX(pt.vout);
    const y = mapY(pt.vin);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();

  // Forward VTC (x = V_in, y = V_out) in Electric Cyan
  ctx.save();
  ctx.shadowColor = '#38e8ff';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = '#38e8ff';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  for (let i = 0; i < vtc.points.length; i++) {
    const pt = vtc.points[i];
    const x = mapX(pt.vin);
    const y = mapY(pt.vout);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();

  // Live Operating Point Crosshair
  const ox = mapX(vtc.opVin);
  const oy = mapY(vtc.opVout);
  const oCol = latticeColor(vtc.latticeCode);
  ctx.strokeStyle = oCol;
  ctx.globalAlpha = 0.45;
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(ox, padT);
  ctx.lineTo(ox, padT + plotH);
  ctx.moveTo(padL, oy);
  ctx.lineTo(W - padR, oy);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.shadowColor = oCol;
  ctx.shadowBlur = 14;
  ctx.fillStyle = oCol;
  ctx.beginPath();
  ctx.arc(ox, oy, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#030508';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Top Legend
  ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
  let legendX = 8;
  let legendY = 13;
  for (const [text, color] of [
    ['― V_out(V_in)', '#38e8ff'],
    ['― mirror V_in(V_out)', '#f5b841'],
    ['┄ I_short', '#ff4066'],
    [`● OP (${vtc.opVin.toFixed(0)}, ${vtc.opVout.toFixed(0)}) mV`, oCol],
  ]) {
    const width = ctx.measureText(text).width;
    if (legendX + width > W - 4) { legendX = 8; legendY += 14; }
    ctx.fillStyle = color;
    ctx.fillText(text, legendX, legendY);
    legendX += width + 18;
  }
}

/**
 * Render Dual-Phase Master-Slave DFF 5-Trace Oscilloscope on Canvas.
 */
function drawDffScope(ctx, W, H, dff) {
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  const padL = 96;
  const padR = 20;
  const padT = 22;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const mapX = (t) => padL + (t / 1000) * plotW;
  const labelStep = plotW < 420 ? 200 : 100;
  const fillLabel = (text, x, y) => ctx.fillText(text, Math.max(padL, Math.min(x, W - padR - ctx.measureText(text).width)), y);

  // Time grid (every 100 ps)
  ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
  for (let t = 0; t <= 1000; t += 100) {
    const x = mapX(t);
    ctx.strokeStyle = t === 500 ? '#23344d' : '#111b29';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();
    ctx.fillStyle = '#7b90a8';
    ctx.textAlign = 'center';
    if (t % labelStep === 0) ctx.fillText(`${t}ps`, x, H - 8);
  }
  ctx.textAlign = 'left';

  // Setup/Hold Forbidden Window around phi1 falling edge
  const suX0 = mapX(Math.max(0, dff.phi1EndPs - dff.tSetupPs));
  const suX1 = mapX(Math.min(1000, dff.phi1EndPs + dff.tHoldPs));
  ctx.fillStyle = dff.setupViol || dff.holdViol ? 'rgba(255,64,102,0.16)' : 'rgba(192,132,252,0.11)';
  ctx.fillRect(suX0, padT, suX1 - suX0, plotH);
  ctx.strokeStyle = dff.setupViol || dff.holdViol ? 'rgba(255,64,102,0.7)' : 'rgba(192,132,252,0.45)';
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(suX0, padT, suX1 - suX0, plotH);
  ctx.setLineDash([]);

  // Clock Overlap Collision Band
  if (dff.overlapViol) {
    const ovX0 = mapX(dff.phi2StartPs);
    const ovX1 = mapX(dff.phi1EndPs);
    ctx.fillStyle = 'rgba(255,64,102,0.26)';
    ctx.fillRect(ovX0, padT, Math.max(4, ovX1 - ovX0), plotH);
    ctx.fillStyle = '#ff7a95';
    ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
    fillLabel(`OVERLAP ${dff.effOverlapPs.toFixed(0)}ps (ShortConflict!)`, ovX0 + 4, padT + 12);
  } else {
    ctx.fillStyle = '#c084fc';
    ctx.font = '400 11px "Google Sans Code", ui-monospace, monospace';
    fillLabel(`t_su / t_h WINDOW`, suX0 + 3, padT - 8);
  }

  // Sampling edge line (phi1 falling edge)
  const sampX = mapX(dff.phi1EndPs);
  ctx.strokeStyle = '#f5b841';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(sampX, padT);
  ctx.lineTo(sampX, padT + plotH);
  ctx.stroke();
  ctx.setLineDash([]);

  // 5 Stacked Oscilloscope Channels
  const lanes = [
    { key: 'phi1', label: 'phi1 (M-CLK)', col: '#f5b841' },
    { key: 'phi2', label: 'phi2 (S-CLK)', col: '#38e8ff' },
    { key: 'd', label: 'D (DATA IN)', col: '#e2e8f0' },
    {
      key: 'qMaster',
      label: 'Q_master',
      col: dff.overlapViol || dff.mutantId === 3 ? '#ff4066' : dff.setupViol || dff.holdViol || dff.mutantId === 5 ? '#c084fc' : '#2ef29d',
    },
    {
      key: 'qSlave',
      label: 'Q_slave OUT',
      col: latticeColor(dff.finalLatticeCode),
    },
  ];
  const laneH = plotH / lanes.length;

  lanes.forEach((ln, idx) => {
    const yBase = padT + idx * laneH;
    const yLo = yBase + laneH - 8;
    const yHi = yBase + 10;

    ctx.strokeStyle = '#121d2b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, yLo);
    ctx.lineTo(W - padR, yLo);
    ctx.stroke();

    ctx.fillStyle = ln.col;
    ctx.font = '400 12px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText(ln.label, 10, yBase + laneH * 0.58);

    ctx.save();
    ctx.shadowColor = ln.col;
    ctx.shadowBlur = 6;
    ctx.strokeStyle = ln.col;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i < dff.trace.length; i++) {
      const pt = dff.trace[i];
      const v = Math.max(0, Math.min(1, pt[ln.key]));
      const x = mapX(pt.tPs);
      const y = yLo - v * (yLo - yHi);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  });
}

/**
 * Build Lab 2 SVG Horizontal Bar Chart of Secret `Init` Axiom-Infection Vectors.
 */
function buildInfectionVectorsSvg(vectors, totalClosures, width = 540) {
  const W = width;
  const rowH = 26;
  const padL = 178;
  const padR = 54;
  const padT = 20;
  const H = padT + vectors.length * rowH + 14;
  const barW = W - padL - padR;

  const svg = svgEl('svg', {
    class: 'si-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Init axiom and opaque infection vectors bar chart',
    'data-tip-key': 'lab.silicon.infection_vectors',
  });

  const hdr = svgEl('text', { x: 4, y: 12, class: 'si-svg-sub' });
  hdr.textContent = `closures that contain the constant / ${plain(totalClosures)}`;
  svg.appendChild(hdr);

  vectors.forEach((vec, idx) => {
    const y = padT + idx * rowH;
    const share = ratioOf(vec.count, totalClosures);
    const shareText = `${plain(vec.count)}/${plain(totalClosures)}`;
    const grp = svgEl('g', { class: 'si-vec-row' });
    const kindTag = vec.kind === 'opaque' ? 'OPAQUE VECTOR' : vec.kind === 'init_omega' ? 'INIT OMEGA VECTOR' : 'INIT PROPEXT VECTOR';
    const vecTone = vec.kind === 'opaque' ? 'ax' : vec.kind === 'init_omega' ? 'sorry' : 'pillar';
    const vecTech = `${vec.name} appears in ${shareText} live R2 closures (${fig(vec.pct, fixed(1, '%'))}). ${vec.note || ''}`;
    const vecInt = VECTOR_INTUITION[vec.name] || 'Routine Lean Init tactic plumbing that silently pulls axioms or opaques into finite arithmetic proofs until replaced by ZeroAxiomKit combinators.';
    dynTip(grp, `Init Vector: ${vec.name}`, `${kindTag} · ${shareText}`, vecTone, vecTech, vecInt);

    grp.appendChild(svgEl('rect', {
      x: 0,
      y: (y - 1).toFixed(1),
      width: W,
      height: rowH - 2,
      fill: 'transparent',
    }));

    const lbl = svgEl('text', { x: padL - 8, y: (y + 15).toFixed(1), class: 'si-svg-lbl', 'text-anchor': 'end' });
    lbl.textContent = vec.name;
    grp.appendChild(lbl);

    grp.appendChild(svgEl('rect', {
      x: padL,
      y: (y + 3).toFixed(1),
      width: barW,
      height: 14,
      rx: '2',
      class: 'si-bar-track',
    }));

    const cls = vec.kind === 'opaque' ? 'si-bar-opaque' : vec.kind === 'init_omega' ? 'si-bar-omega' : 'si-bar-propext';
    if (has(share)) {
      grp.appendChild(svgEl('rect', {
        x: padL,
        y: (y + 3).toFixed(1),
        width: Math.max(3, Math.min(1, share) * barW).toFixed(1),
        height: 14,
        rx: '2',
        class: cls,
      }));
    }

    const cnt = svgEl('text', { x: padL + barW + 6, y: (y + 15).toFixed(1), class: 'si-svg-lbl' });
    cnt.textContent = shareText;
    grp.appendChild(cnt);
    svg.appendChild(grp);
  });

  return svg;
}

/**
 * Build compact dual-bar SVG showing Before -> After CIC_0 declaration compression.
 */
function buildCompressionBarSvg(beforeDecls, afterDecls, maxDecls) {
  const W = 360;
  const H = 26;
  const svg = svgEl('svg', {
    class: 'si-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': `Declaration compression from ${plain(beforeDecls)} to ${plain(afterDecls)}`,
  });
  for (const [y, decls, cls] of [[1, beforeDecls, 'si-bar-before'], [14, afterDecls, 'si-bar-after']]) {
    svg.appendChild(svgEl('rect', { x: 0, y, width: W, height: 10, rx: '2', class: 'si-bar-track' }));
    if (has(decls)) svg.appendChild(svgEl('rect', { x: 0, y, width: Math.max(6, (decls / maxDecls) * W).toFixed(1), height: 10, rx: '2', class: cls }));
  }
  return svg;
}

/**
 * Build Lab 3 SVG Log-Scale Thermodynamic Energy Ladder with live SKY130 operating bead.
 */
function buildEnergyLadderSvg(rungs, liveEnergyFj, width = 940) {
  const W = width;
  const H = 118;
  const padL = 40;
  const padR = 40;
  const trackY = 50;
  const trackW = W - padL - padR;
  const logMin = -21; // 1 zJ (10^-21 J)
  const logMax = -11; // 10 pJ (10^-11 J)
  const mapLogX = (joules) => {
    const lg = Math.log10(Math.max(1e-21, Math.min(1e-11, joules)));
    return padL + ((lg - logMin) / (logMax - logMin)) * trackW;
  };

  const svg = svgEl('svg', {
    class: 'si-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': 'Log-scale thermodynamic energy ladder from the Landauer floor to SKY130 CMOS and the 64-bit SOC-001 vault gate',
    'data-tip-key': 'lab.silicon.energy_ladder',
  });

  // Decade ticks 10^-21 .. 10^-11 J per switched bit
  const decadeLabels = {
    '-21': '1 zJ',
    '-19': '100 zJ',
    '-17': '10 aJ',
    '-15': '1 fJ',
    '-13': '100 fJ',
    '-11': '10 pJ',
  };
  svg.appendChild(svgEl('line', { x1: padL, y1: trackY, x2: W - padR, y2: trackY, stroke: '#1e324a', 'stroke-width': 4 }));

  for (let exp = logMin; exp <= logMax; exp++) {
    const x = padL + ((exp - logMin) / (logMax - logMin)) * trackW;
    svg.appendChild(svgEl('line', {
      x1: x.toFixed(1),
      y1: trackY - 7,
      x2: x.toFixed(1),
      y2: trackY + 7,
      stroke: '#2d4563',
      'stroke-width': 1.2,
    }));
    if (decadeLabels[String(exp)]) {
      const t = svgEl('text', { x: x.toFixed(1), y: H - 8, class: 'si-svg-axis', 'text-anchor': 'middle' });
      t.textContent = decadeLabels[String(exp)];
      svg.appendChild(t);
    }
  }

  // Highlighted SKY130-to-Landauer gap bar
  const floorJ = rungs.find((rg) => rg.id === 'landauer-300k')?.energy_j;
  const xLive = mapLogX(Math.max(1e-17, liveEnergyFj * 1e-15));
  if (has(floorJ)) {
    svg.appendChild(svgEl('line', {
      x1: mapLogX(floorJ).toFixed(1),
      y1: trackY,
      x2: xLive.toFixed(1),
      y2: trackY,
      stroke: '#38e8ff',
      'stroke-width': 4,
    }));
  }

  const toneColors = { pure: '#2ef29d', neon: '#38e8ff', gold: '#f5b841', blocker: '#ff4066' };
  rungs.forEach((rg, idx) => {
    if (!has(rg.energy_j)) return;
    const x = mapLogX(rg.energy_j);
    const col = toneColors[rg.tone] || '#38e8ff';
    const above = idx % 2 === 0;
    // On a phone B and D stand close together, so D goes one line lower.
    const stemY = above ? trackY - 18 : trackY + (W < 420 && idx === 3 ? 31 : 18);
    const grp = svgEl('g', { class: 'si-ladder-rung' });
    if (rg.module) {
      const safeMod = rg.module === 'PhysProof.Foundations.InformationThermodynamics.Landauer'
        ? 'PhysProof.Foundations.InformationThermodynamics.LandauerErasure'
        : rg.module;
      grp.setAttribute('data-lean-mod', safeMod);
    }
    const rgTech = `${rg.rung || rg.label}: ${rg.display} (${rg.ratio_landauer}) · ${rg.tcb_tag}. ${rg.detail || ''}`;
    const rgInt = LADDER_INTUITION[rg.id] || 'Shows how each architectural layer trades physical switching energy for noise immunity, verification tractability, or manufacturing headroom.';
    dynTip(grp, rg.label || rg.rung, `${rg.display} · ${rg.tcb_tag}`, mapTipTone(rg.tone), rgTech, rgInt);

    const hitW = Math.min(110, W / 5);
    const hitX = Math.max(0, Math.min(W - hitW, idx === 0 ? x - 12 : idx === rungs.length - 1 ? x - hitW + 12 : x - hitW * 0.5));
    const hitY = above ? 4 : trackY - 12;
    const hitH = above ? trackY + 8 : H - trackY - 8;
    grp.appendChild(svgEl('rect', { x: hitX.toFixed(1), y: hitY.toFixed(1), width: hitW, height: hitH, fill: 'transparent' }));
    grp.appendChild(svgEl('line', { x1: x.toFixed(1), y1: trackY, x2: x.toFixed(1), y2: stemY, stroke: col, 'stroke-width': 1.4 }));
    grp.appendChild(svgEl('circle', { cx: x.toFixed(1), cy: trackY, r: 6.5, fill: col, stroke: '#030508', 'stroke-width': 2 }));

    const t1 = svgEl('text', {
      x: x.toFixed(1),
      y: (above ? stemY - 5 : stemY + 13).toFixed(1),
      class: 'si-svg-lbl',
      'text-anchor': 'middle',
    });
    t1.textContent = `${String.fromCharCode(65 + idx)} ${rg.display}`;
    grp.append(t1);
    svg.appendChild(grp);
  });

  // Dynamic live operating diamond from V_DD / Fanout controls
  const liveRatio = Math.round((liveEnergyFj * 1e6) / 2.87058017);
  const liveGrp = svgEl('g', { class: 'si-ladder-live' });
  dynTip(
    liveGrp,
    'Live SKY130 Operating Point',
    `${liveEnergyFj.toFixed(2)} fJ / FLIP`,
    'live',
    `Current Lab 1 inverter switching energy E_sw = 1/2 C_L V_DD^2 = ${liveEnergyFj.toFixed(2)} fJ (${liveRatio.toLocaleString('en-US')}x Landauer k_B T ln 2 at 300 K).`,
    'This glowing diamond glides live along the log scale whenever you adjust Supply V_DD or Fanout above—showing directly how voltage and load change heat per bit.'
  );
  liveGrp.appendChild(svgEl('polygon', {
    points: `${xLive.toFixed(1)},${trackY - 11} ${(xLive + 8).toFixed(1)},${trackY} ${xLive.toFixed(1)},${trackY + 11} ${(xLive - 8).toFixed(1)},${trackY}`,
    fill: '#ffffff',
    stroke: '#38e8ff',
    'stroke-width': 2,
  }));
  svg.appendChild(liveGrp);

  return svg;
}

// Redraws the chart at the width it is shown at, so its text keeps the page's size.
function fluidSvg(draw) {
  const box = domEl('div');
  box.appendChild(draw(540));
  if (typeof ResizeObserver !== 'function') return box;
  let last = 0;
  new ResizeObserver(() => {
    const w = Math.round(box.clientWidth);
    if (!w || w === last) return;
    last = w;
    // In the next frame: a new height inside the callback is reported as an error.
    requestAnimationFrame(() => box.replaceChildren(draw(w)));
  }).observe(box);
  return box;
}

export async function mountSiliconLabPanel(hostEl, hooks = {}) {
  const { onVerifyProof, onOpenSource, onOpenInIndex, onOpenLive } = hooks;
  ensureSiliconLabCss();
  hostEl.textContent = '';

  const loading = domEl('div', 'lab-loading', 'LOADING /lab-silicon.json + ui.wasm SKY130 CMOS & DFF PHYSICS ENGINE…');
  hostEl.appendChild(loading);

  let uiWasm;
  let doc;
  let proofs;
  const gzKib = (key) => fig(ratioOf(proofs.get(key)?.gz_bytes, 1024), fixed(1));
  async function fetchManifest() {
    let res = await fetch('/lab-silicon.json', { cache: 'no-store' });
    if (!res.ok) res = await fetch(assetUrl('/data/lab-silicon.json'), { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  try {
    [uiWasm, doc, proofs] = await Promise.all([loadUiWasm(), fetchManifest(), loadProofs()]);
  } catch (err) {
    loading.textContent = `Failed to load #lab/silicon: ${err.message || err}`;
    return null; // not kept: opening the tab tries again
  }

  hostEl.textContent = '';
  const root = domEl('div', 'si-lab-root');

  let destroyed = false;
  let paused = false;
  let autoRefresh = true;
  let pollTimer = null;
  let rafId = null;
  let activeFilter = 'all';

  // Live Lab 1 Physics State
  const state = {
    vddMv: 1800,
    vinMv: 180,
    vtnMv: 520,
    vtpMv: 540,
    fanout: 1,
    mutantId: 0,
    tSetupPs: 50,
    tHoldPs: 40,
    dataEdgePs: 240,
    overlapPs: 0,
  };
  let curVtc = runSiliconCmosVtc(uiWasm, state);
  let curDff = runSiliconDffWaveform(uiWasm, state);

  const getMaxSeq = (d) =>
    (Array.isArray(d?.dispatches) ? d.dispatches : []).reduce((mx, x) => Math.max(mx, Number(x.seq) || 0), 0);
  let seenSeq = getMaxSeq(doc);

  const leanMod = (el, mod, decl = '') => {
    if (el && mod) el.dataset.leanMod = mod;
    if (el && decl) el.dataset.leanDecl = decl;
    return el;
  };

  // HERO HEADER + LIVE SILICON SPINE TELEMETRY STRIP
  const hero = domEl('section', 'si-hero');
  hero.setAttribute('aria-label', 'Silicon Lab Hero and Epistemic Boundary');

  const heroTop = domEl('div', 'si-hero-top');
  const eyebrow = domEl('div', 'si-hero-eyebrow');
  const pulsePill = tip(domEl('span', 'si-pulse-pill'), 'lab.silicon.pulse_live');
  pulsePill.append(domEl('span', 'si-pulse-dot'), document.createTextNode('PULSE · 15s APPEND-ONLY'));
  eyebrow.append(
    tip(domEl('span', 'si-pill si-st-proved', 'TIER-0 PURE CIC₀ (axioms = ∅)'), 'lab.silicon.cic0_tier'),
    tip(domEl('span', 'si-pill si-st-audit', 'SKY130 1.8 V · SOC-014'), 'lab.silicon.soc014_badge'),
    pulsePill
  );

  const heroActs = domEl('div', 'si-feed-ctrls');
  if (onOpenSource) {
    const bCmos = leanMod(domEl('button', 'btn btn-xs', 'CMOS0 LEAN'), 'PhysProofSoC.Cmos0');
    bCmos.type = 'button';
    bCmos.addEventListener('click', () => onOpenSource('PhysProofSoC.Cmos0'));
    heroActs.appendChild(bCmos);
  }
  if (onOpenLive) {
    const bLive = tip(domEl('button', 'btn btn-xs', 'OPEN #LIVE FEED'), 'lab.silicon.pulse_live');
    bLive.type = 'button';
    bLive.addEventListener('click', () => onOpenLive());
    heroActs.appendChild(bLive);
  }
  heroTop.append(eyebrow, heroActs);

  const heroTitle = tip(domEl('h2', 'si-hero-title', doc.subtitle || ''), 'lab.silicon.hero');
  const noticeBar = tip(domEl('div', 'si-notice-txt', doc.epistemic_notice || ''), 'lab.silicon.epistemic_boundary');
  hero.append(heroTop, heroTitle, noticeBar);

  const { tbl: kpiStrip, body: kpiBody } = table([], 'si-wide-rows');
  kpiStrip.setAttribute('aria-label', 'Silicon lab counts');
  function renderKpis() {
    const k = doc.kpis || {};
    const curCic0 = plain(k.cic0_current);
    const baseCic0 = plain(k.cic0_baseline);
    const spine = `${plain(k.cic0_purified_physproof)} purified PhysProof + ${plain(k.cic0_new_cmos0)} Cmos0`;
    const audit = k.blind_audit_pass ? `${k.blind_audit_pass} blind /lean-audit PASS` : 'blind /lean-audit: NO VERDICT';
    const refuted = (doc.mutants || []).filter((m) => m.id !== 0 && m.theorem).length;
    const cmosMut = `${doc.mutants ? refuted : MISSING}/${plain(k.mutants_total)} CMOS`;
    const scanned = `${plain(doc.archaeology?.scanned)}/${plain(k.total_closures)}`;
    const logged = plain(doc.dispatches?.length);
    kpiBody.textContent = '';
    for (const [label, val, sub, vCls, tk, liveNote] of [
      [
        'PURE CIC₀ VERIFIED SPINE',
        `${baseCic0} → ${curCic0} CLOSURES`,
        `${spine} · ${audit}`,
        'c-si-pure',
        'lab.silicon.kpi_cic0',
        `${baseCic0} baseline + ${spine} = ${curCic0} pure CIC_0 (${audit})`,
      ],
      [
        'HARDWARE & FORGE MUTANTS',
        `${cmosMut} · ${fig(k.forge_mutants_killed)} FORGE`,
        'C1–C6 live fault injection · PhysProofSoC.CmosMutants0',
        '',
        'lab.silicon.kpi_mutants',
        `${cmosMut} hardware mutants refuted + ${fig(k.forge_mutants_killed)} physproof-forge security guard mutants killed`,
      ],
      [
        'SKY130 ÷ LANDAUER FLOOR',
        `${(curVtc.landauerRatio / 1e5).toFixed(2)}×10⁵ × k_B T ln 2`,
        `${curVtc.eSwFj.toFixed(2)} fJ/flip @ ${(curVtc.vddMv / 1000).toFixed(2)} V vs ${plain(k.landauer_zj)} zJ (300 K)`,
        '',
        'lab.silicon.kpi_landauer',
        `Live: ${curVtc.eSwFj.toFixed(2)} fJ @ ${(curVtc.vddMv / 1000).toFixed(2)} V, FO=${curVtc.fanout} (${Math.round(curVtc.landauerRatio).toLocaleString('en-US')}x Landauer)`,
      ],
      [
        'APPEND-ONLY EXPEDITION LOG',
        `${logged} DISPATCHES`,
        `${scanned} R2 NDJSON scanned · fail-closed 409 R2 guard`,
        '',
        'lab.silicon.kpi_audit_log',
        `kernel.wasm ${fig(k.kernel_wasm_bytes, unit(' B'))} target-cone audit · ${scanned} R2 closures · ${logged} append-only dispatches`,
      ],
    ]) {
      const tr = tip(domEl('tr'), tk, liveNote);
      const th = domEl('th', 'si-kpi-k', label);
      th.scope = 'row';
      tr.append(th, domEl('td', `si-kpi-v ${vCls}`.trim(), val), domEl('td', '', sub));
      kpiBody.appendChild(tr);
    }
  }
  renderKpis();

  // LAB 1: LIVE SKY130 CMOS DIE, CARRIER FLOW, BUTTERFLY EYE & DFF OSCILLOSCOPE
  const lab1 = domEl('section', 'si-sec');
  lab1.setAttribute('aria-label', 'Interactive SKY130 CMOS Transistor Die, Butterfly Eye, and Dual-Phase DFF Oscilloscope');
  const lab1Hdr = tip(domEl('div', 'si-sec-hdr'), 'lab.silicon.lab1_hdr');
  lab1Hdr.append(
    domEl('span', 'si-sec-title', 'LAB 1 · SKY130 CMOS TRANSISTOR DIE, BUTTERFLY NOISE-MARGIN EYE & DUAL-PHASE DFF OSCILLOSCOPE'),
    domEl('span', 'si-sec-sub', `100% client-RAM #![no_std] Rust ui.wasm · ${plain(doc.mutants?.length)} tactile fault kill switches (Healthy + C1–C6)`)
  );

  const mutants = Array.isArray(doc.mutants) && doc.mutants.length ? doc.mutants : [];
  const killGrid = tip(domEl('div', 'si-kill-grid'), 'lab.silicon.mutants');
  const killBtns = new Map();

  for (const m of mutants) {
    const btn = domEl('button', `si-kill-btn tone-${m.tone || 'pure'}${m.id === 0 ? ' active' : ''}`);
    btn.type = 'button';
    btn.id = `si-kill-${m.id}`;
    btn.setAttribute('aria-pressed', m.id === 0 ? 'true' : 'false');
    leanMod(btn, m.module || 'PhysProofSoC.CmosMutants0', m.theorem || '');
    const mTech = `${m.failure_mode || ''} Lattice outcome: ${m.lattice || '—'}. Lean theorem: ${m.theorem || m.module || '—'}.`;
    const mInt = MUTANT_INTUITION[m.id] || 'Injects a hardware defect into the live ui.wasm CMOS model so you can verify our pure CIC_0 proofs catch it.';
    dynTip(btn, m.name || m.code, `${m.code} · ${m.lattice || 'CMOS0'}`, mapTipTone(m.tone), mTech, mInt);
    const top = domEl('div', 'si-kill-top');
    top.append(domEl('span', 'si-kill-code', m.code));
    btn.append(top, domEl('span', 'si-kill-name', (m.short || m.name).replace(`${m.code} `, '')));
    btn.addEventListener('click', () => {
      state.mutantId = m.id;
      if (m.id === 6 && state.overlapPs < 60) {
        state.overlapPs = 60;
        ovSlider.value = '60';
        sOverlap.vEl.textContent = sOverlap.fmt(60);
      } else if (m.id === 0 && state.overlapPs === 60) {
        state.overlapPs = 0;
        ovSlider.value = '0';
        sOverlap.vEl.textContent = sOverlap.fmt(0);
      }
      syncKillSwitches();
      recomputeAll();
    });
    killBtns.set(m.id, btn);
    killGrid.appendChild(btn);
  }

  function syncKillSwitches() {
    for (const [id, b] of killBtns.entries()) {
      const on = id === state.mutantId;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  // Fault Verdict & CIC_0 Refutation Banner
  const verdictBox = domEl('div', 'si-verdict tone-pure');
  const verdictRow = domEl('div', 'si-verdict-row');
  const verdictLeft = domEl('div', 'si-verdict-left');
  const verdictLatticePill = tip(domEl('span', 'si-pill si-st-proved', 'LATTICE: High1'), 'lab.silicon.lattice_4val');
  const verdictStaticPill = tip(domEl('span', 'si-pill si-st-proved', 'STATIC DISCIPLINE: PASS'), 'lab.silicon.static_discipline');
  const verdictThmChip = domEl('span', 'si-code-chip', '');
  verdictLeft.append(verdictLatticePill, verdictStaticPill, verdictThmChip);
  const verdictSrcBtn = leanMod(domEl('button', 'btn btn-xs', '#SOURCE LEAN'), 'PhysProofSoC.Cmos0');
  verdictSrcBtn.type = 'button';
  verdictSrcBtn.addEventListener('click', () => {
    const m = mutants.find((x) => x.id === state.mutantId) || mutants[0];
    if (m?.module) onOpenSource?.(m.module);
  });
  verdictRow.append(verdictLeft, verdictSrcBtn);
  const verdictDesc = tip(domEl('div', 'si-verdict-desc', ''), 'lab.silicon.mutants');
  verdictBox.append(verdictRow, verdictDesc);

  // 4 Precision Sliders (V_DD, V_in, V_tn, Fanout)
  const ctrlGrid = domEl('div', 'si-ctrl-grid');
  function makeSlider(label, min, max, step, val, fmt, onChange, presets = [], tipKey = '') {
    const box = tip(domEl('div', 'si-slider-box'), tipKey);
    const top = domEl('div', 'si-slider-top');
    const lbl = domEl('span', '', label);
    const vEl = domEl('span', 'si-slider-val', fmt(val));
    top.append(lbl, vEl);
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.className = 'si-range';
    inp.min = String(min);
    inp.max = String(max);
    inp.step = String(step);
    inp.value = String(val);
    inp.addEventListener('input', () => {
      const nv = Number(inp.value);
      vEl.textContent = fmt(nv);
      onChange(nv);
    });
    box.append(top, inp);
    if (presets.length) {
      const prow = domEl('div', 'si-presets');
      for (const [plbl, pfn] of presets) {
        const pb = domEl('button', 'btn btn-xs', plbl);
        pb.type = 'button';
        pb.addEventListener('click', () => {
          const nv = pfn();
          inp.value = String(nv);
          vEl.textContent = fmt(nv);
          onChange(nv);
        });
        prow.appendChild(pb);
      }
      box.appendChild(prow);
    }
    return { box, inp, vEl, fmt };
  }

  const sVdd = makeSlider(
    'SUPPLY V_DD',
    900,
    2500,
    20,
    state.vddMv,
    (v) => `${(v / 1000).toFixed(2)} V (${v.toFixed(0)} mV)`,
    (v) => {
      state.vddMv = v;
      sVin.inp.max = String(v);
      if (state.vinMv > v) {
        state.vinMv = v;
        sVin.inp.value = String(v);
        sVin.vEl.textContent = sVin.fmt(v);
      }
      recomputeAll();
    },
    [['0.9V', () => 900], ['1.8V SKY130', () => 1800], ['2.5V', () => 2500]],
    'lab.silicon.slider_vdd'
  );

  const sVin = makeSlider(
    'GATE INPUT V_in',
    0,
    1800,
    10,
    state.vinMv,
    (v) => `${v.toFixed(0)} mV`,
    (v) => {
      state.vinMv = v;
      recomputeAll();
    },
    [
      ['LOW 0mV', () => 0],
      ['BURIDAN V_M', () => Math.round(curVtc.vM)],
      ['HIGH V_DD', () => state.vddMv],
    ],
    'lab.silicon.slider_vin'
  );

  const sVtn = makeSlider(
    'NMOS THRESHOLD V_tn',
    300,
    900,
    10,
    state.vtnMv,
    (v) => `${v.toFixed(0)} mV`,
    (v) => {
      state.vtnMv = v;
      recomputeAll();
    },
    [['350mV', () => 350], ['520mV', () => 520], ['800mV', () => 800]],
    'lab.silicon.slider_vtn'
  );

  const sFo = makeSlider(
    'FANOUT LOAD (FO)',
    1,
    16,
    1,
    state.fanout,
    (v) => `FO=${v} (${(1 + 0.65 * (v - 1)).toFixed(2)} fF)`,
    (v) => {
      state.fanout = v;
      recomputeAll();
    },
    [['FO1', () => 1], ['FO4', () => 4], ['FO16', () => 16]],
    'lab.silicon.slider_fanout'
  );

  ctrlGrid.append(sVdd.box, sVin.box, sVtn.box, sFo.box);

  // Side-by-side Canvases: Die Cross-Section + Butterfly Eye
  const stage2 = domEl('div', 'si-stage-2');

  const dieBox = domEl('div', 'si-scope-box');
  const dieHdr = tip(domEl('div', 'si-scope-hdr'), 'lab.silicon.die_canvas');
  const dieRate = domEl('span', 'si-pill si-st-progress', 'CARRIERS LIVE · 60Hz');
  dieHdr.append(domEl('span', '', 'LIVE SKY130 CMOS TRANSISTOR CROSS-SECTION & CARRIER STREAM'), dieRate);
  const dieCanvas = tip(document.createElement('canvas'), 'lab.silicon.die_canvas');
  dieCanvas.className = 'si-canvas-die';
  dieCanvas.setAttribute('aria-label', 'Animated SKY130 CMOS inverter cross section with live hole and electron carriers');
  const dieCtx = dieCanvas.getContext('2d');
  const dieScroll = domEl('div', 'si-die-scroll');
  dieScroll.appendChild(dieCanvas);
  const dieDpr = Math.min(2.5, Math.max(1, globalThis.devicePixelRatio || 1));
  dieCanvas.width = Math.round(720 * dieDpr);
  dieCanvas.height = Math.round(440 * dieDpr);
  dieCtx?.setTransform(dieDpr, 0, 0, dieDpr, 0, 0);
  dieBox.append(dieHdr, dieScroll);

  const vtcBox = domEl('div', 'si-scope-box');
  const vtcHdr = tip(domEl('div', 'si-scope-hdr'), 'lab.silicon.butterfly_canvas');
  const vtcMsBadge = domEl('span', 'si-pill si-st-proved', 'ui.wasm < 0.1 ms');
  vtcHdr.append(domEl('span', '', 'BUTTERFLY NOISE-MARGIN EYE DIAGRAM · V_out(V_in) vs MIRROR'), vtcMsBadge);
  const vtcCanvas = tip(document.createElement('canvas'), 'lab.silicon.butterfly_canvas');
  vtcCanvas.className = 'si-canvas-vtc';
  vtcCanvas.width = 720;
  vtcCanvas.height = 440;
  vtcCanvas.setAttribute('aria-label', 'Interactive CMOS butterfly noise margin eye diagram');
  const vtcCtx = vtcCanvas.getContext('2d');
  vtcBox.append(vtcHdr, vtcCanvas);

  // Interactive pointer drag/click on Butterfly canvas to sweep V_in directly
  let draggingVtc = false;
  function scrubVtcPointer(ev) {
    const rect = vtcCanvas.getBoundingClientRect();
    if (!rect.width) return;
    const frac = Math.max(0, Math.min(1, (ev.clientX - rect.left - 58) / (rect.width - 58 - 24)));
    const nextVin = Math.round((frac * state.vddMv) / 10) * 10;
    state.vinMv = nextVin;
    sVin.inp.value = String(nextVin);
    sVin.vEl.textContent = sVin.fmt(nextVin);
    recomputeAll();
  }
  vtcCanvas.addEventListener('pointerdown', (ev) => {
    draggingVtc = true;
    scrubVtcPointer(ev);
  });
  vtcCanvas.addEventListener('pointermove', (ev) => {
    if (draggingVtc) scrubVtcPointer(ev);
  });
  const onPointerUp = () => { draggingVtc = false; };
  if (typeof window !== 'undefined') window.addEventListener('pointerup', onPointerUp);

  stage2.append(dieBox, vtcBox);

  // 6-Cell Telemetry Readout
  const { tbl: kv6, body: kvBody } = table([['QUANTITY', 'lab.silicon.static_discipline'], ['VALUE', 'lab.silicon.static_discipline', true], ['RELATION', 'lab.silicon.static_discipline']], 'si-nums');
  function renderVtcKv() {
    kvBody.textContent = '';
    for (const [k, v, s, tk] of [
      ['OUTPUT RAILS (V_OL / V_OH)', `${curVtc.vOl.toFixed(0)} / ${curVtc.vOh.toFixed(0)} mV`, `0 <= V_OL < V_IL < V_IH < V_OH <= ${curVtc.vddMv}`, 'lab.silicon.static_discipline'],
      ['INPUT KNEES (V_IL / V_IH)', `${curVtc.vIl.toFixed(0)} / ${curVtc.vIh.toFixed(0)} mV`, `Buridan chasm width ${(curVtc.vIh - curVtc.vIl).toFixed(0)} mV`, 'lab.silicon.buridan_chasm'],
      ['NOISE MARGINS (NM_L / NM_H)', `${curVtc.nmL.toFixed(0)} / ${curVtc.nmH.toFixed(0)} mV`, curVtc.staticOk ? 'Regenerative eye OPEN' : 'STATIC DISCIPLINE BROKEN', 'lab.silicon.butterfly_canvas'],
      ['CURRENTS (I_p / I_n / I_short)', `${curVtc.opIp.toFixed(0)} / ${curVtc.opIn.toFixed(0)} / ${curVtc.opIshort.toFixed(0)} uA`, curVtc.opIshort > 500 ? 'CROWBAR SHORT SURGE' : 'Static rail leakage ~0', 'lab.silicon.die_canvas'],
      ['SWITCH ENERGY (½ C V²)', `${curVtc.eSwFj.toFixed(2)} fJ`, `64-bit SOC-001 ≈ ${(curVtc.eSwFj * 64).toFixed(1)} fJ`, 'lab.silicon.slider_fanout'],
      ['LANDAUER RATIO (300 K)', `${Math.round(curVtc.landauerRatio).toLocaleString()} × kT ln 2`, `vs ${plain(doc.kpis?.landauer_zj)} zJ thermodynamic floor`, 'lab.silicon.kpi_landauer'],
    ]) {
      const tr = tip(domEl('tr'), tk);
      const th = domEl('th', 'si-kpi-k', k);
      th.scope = 'row';
      tr.append(th, domEl('td', 'r si-kpi-v', v), domEl('td', '', s));
      kvBody.appendChild(tr);
    }
  }

  // Dual-Phase Master-Slave DFF Timing Oscilloscope
  const dffBox = domEl('div', 'si-scope-box');
  const dffHdr = tip(domEl('div', 'si-scope-hdr'), 'lab.silicon.dff_scope');
  const dffStatusPill = tip(domEl('span', 'si-pill si-st-proved', 'DETERMINISTIC LATCH · High1'), 'lab.silicon.dff_scope');
  dffHdr.append(domEl('span', '', 'DUAL-PHASE MASTER-SLAVE DFF TIMING OSCILLOSCOPE · ui.wasm::silicon_dff_waveform'), dffStatusPill);

  const dffCtrl = domEl('div', 'si-ctrl-grid-3');
  const sDataEdge = makeSlider(
    'DATA EDGE t_D',
    80,
    880,
    5,
    state.dataEdgePs,
    (v) => `${v.toFixed(0)} ps`,
    (v) => {
      state.dataEdgePs = v;
      recomputeAll();
    },
    [
      ['CLEAN 240ps', () => 240],
      ['SETUP HIT 455ps', () => 455],
      ['HOLD HIT 495ps', () => 495],
      ['LATE 660ps', () => 660],
    ],
    'lab.silicon.dff_data_edge'
  );

  const sOverlap = makeSlider(
    'CLOCK OVERLAP φ1 ∧ φ2',
    0,
    140,
    5,
    state.overlapPs,
    (v) => (v > 0 ? `${v.toFixed(0)} ps OVERLAP!` : '0 ps (40 ps guardband)'),
    (v) => {
      state.overlapPs = v;
      recomputeAll();
    },
    [['0ps SAFE', () => 0], ['40ps RACE', () => 40], ['90ps C6', () => 90]],
    'lab.silicon.dff_overlap'
  );
  const ovSlider = sOverlap.inp;

  const sSetup = makeSlider(
    'SETUP / HOLD WINDOW t_su',
    20,
    120,
    5,
    state.tSetupPs,
    (v) => `t_su=${v.toFixed(0)}ps · t_h=${state.tHoldPs.toFixed(0)}ps`,
    (v) => {
      state.tSetupPs = v;
      recomputeAll();
    },
    [['30ps', () => 30], ['50ps SKY130', () => 50], ['100ps', () => 100]],
    'lab.silicon.dff_setup_hold'
  );
  dffCtrl.append(sDataEdge.box, sOverlap.box, sSetup.box);

  const dffCanvas = tip(document.createElement('canvas'), 'lab.silicon.dff_scope');
  dffCanvas.className = 'si-canvas-dff';
  dffCanvas.width = 1080;
  dffCanvas.height = 300;
  dffCanvas.setAttribute('aria-label', 'Dual-phase master-slave DFF timing oscilloscope showing phi1, phi2, D, Q_master, and Q_slave');
  const dffCtx = dffCanvas.getContext('2d');
  // Draw the plots at their real size, so they are never stretched and their labels stay readable on phones.
  function drawVtcFitted() {
    const w = vtcCanvas.clientWidth, h = vtcCanvas.clientHeight;
    if (!vtcCtx || !curVtc || !w || !h) return;
    const dpr = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));
    const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
    if (vtcCanvas.width !== bw || vtcCanvas.height !== bh) { vtcCanvas.width = bw; vtcCanvas.height = bh; }
    vtcCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawButterflyVtc(vtcCtx, w, h, curVtc);
  }
  function drawDffFitted() {
    const w = dffCanvas.clientWidth, h = dffCanvas.clientHeight;
    if (!dffCtx || !curDff || !w || !h) return;
    const dpr = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));
    const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
    if (dffCanvas.width !== bw || dffCanvas.height !== bh) { dffCanvas.width = bw; dffCanvas.height = bh; }
    dffCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawDffScope(dffCtx, w, h, curDff);
  }
  const dffResize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { drawDffFitted(); drawVtcFitted(); }) : null;
  dffResize?.observe(dffCanvas);
  dffResize?.observe(vtcCanvas);
  const dffSummary = tip(domEl('div', 'si-verdict-desc', ''), 'lab.silicon.dff_scope');
  dffBox.append(dffHdr, dffCtrl, dffCanvas, dffSummary);

  lab1.append(lab1Hdr, killGrid, verdictBox, ctrlGrid, stage2, kv6, dffBox);

  // LAB 2: AXIOM ARCHAEOLOGY & DAG COLLAPSE MATRIX
  const archTotal = plain(doc.archaeology?.total_manifest);
  const lab2 = domEl('section', 'si-sec');
  lab2.setAttribute('aria-label', `${archTotal}-Closure Axiom Archaeology and CIC_0 DAG Collapse Matrix`);
  const lab2Hdr = tip(domEl('div', 'si-sec-hdr'), 'lab.silicon.lab2_hdr');
  lab2Hdr.append(
    domEl('span', 'si-sec-title', `LAB 2 · ${archTotal}-CLOSURE AXIOM ARCHAEOLOGY & PURE CIC₀ DAG COLLAPSE MATRIX`),
    domEl('span', 'si-sec-sub', 'Live R2 nanoda_lib telemetry · 1-click kernel.wasm verification on every closure')
  );

  const archGrid = domEl('div', 'si-arch-grid');
  const archTop = domEl('div', 'si-arch-top');
  const archLeft = domEl('div', 'si-arch-panel');
  const archClosures = domEl('div', 'si-arch-panel');
  archTop.append(archLeft, archClosures);
  const archRight = domEl('div', 'si-arch-panel');

  function renderArchaeology() {
    const arch = doc.archaeology || {};
    archLeft.textContent = '';
    archClosures.textContent = '';
    archRight.textContent = '';

    // Left panel: Secret Init Axiom-Infection Vectors
    const tot = plain(arch.total_manifest);
    const vectors = arch.opaque_vectors || [];
    const pulls = (name) => `${plain(vectors.find((v) => v.name === name)?.count)}/${tot}`;
    archLeft.appendChild(tip(domEl('div', 'si-sec-title', `SECRET Init AXIOM-INFECTION VECTORS (${plain(arch.scanned)}/${tot} BASELINE CLOSURES)`), 'lab.silicon.infection_vectors'));
    const axChips = domEl('div', 'si-ax-chips');
    const axTipMap = {
      propext: 'lab.silicon.ax_propext',
      'Quot.sound': 'lab.silicon.ax_quotsound',
      'Classical.choice': 'lab.silicon.ax_choice',
    };
    for (const ax of arch.axiom_counts || []) {
      const tk = axTipMap[ax.name] || 'lab.silicon.infection_vectors';
      axChips.appendChild(tip(domEl('span', 'si-pill si-st-audit', `${ax.name}: ${plain(ax.count)}/${tot} (${plain(ax.pct)}%)`), tk, ax.note || ''));
    }
    axChips.appendChild(tip(domEl('span', 'si-pill si-st-proved', `PURE CIC₀: ${plain(arch.cic0_count)}`), 'lab.silicon.cic0_tier'));
    axChips.appendChild(tip(domEl('span', 'si-pill si-st-progress', `PROPEXT-ONLY: ${plain(arch.propext_only_count)}`), 'lab.silicon.ax_propext_only'));
    archLeft.appendChild(axChips);

    archLeft.appendChild(
      fluidSvg((w) => buildInfectionVectorsSvg(vectors, arch.total_manifest, w))
    );
    archLeft.appendChild(
      tip(
        domEl(
          'div',
          'si-comp-note',
          `Empirical surprise: ${pulls('String.Internal.append')} closures pull opaque String.Internal.append, ${pulls('eq_false / eq_true')} pull eq_false/eq_true, ${pulls('Eq.propIntro')} pull Eq.propIntro, and ${pulls('Lean.opaqueId')} pull Lean.opaqueId — mostly from tactic/simp Init boilerplate rather than genuine mathematical non-constructivity.`
        ),
        'lab.silicon.infection_vectors'
      )
    );

    if (Array.isArray(arch.cmos0_verified_closures) && arch.cmos0_verified_closures.length) {
      const cmosHdr = tip(
        domEl('div', 'si-kv-k', `NEW CMOS0 PURE CIC₀ SILICON CLOSURES (${arch.cmos0_verified_closures.length} · 0 AXIOMS / 0 QUOTS / 0 OPAQUES)`),
        'lab.silicon.cic0_tier'
      );
      const cmosStrip = domEl('div', 'si-cic0-strip');
      for (const c of arch.cmos0_verified_closures) {
        const mod = c.key === 'cmos0_all_six_mutants' || c.key === 'cmos0_soc014_bundle' ? 'PhysProofSoC.CmosMutants0' : 'PhysProofSoC.Cmos0';
        const btn = leanMod(domEl('button', 'si-cic0-btn'), mod, c.key);
        btn.type = 'button';
        dynTip(
          btn,
          `${c.label} (${c.key})`,
          `PURE CIC₀ · ${plain(c.decls)} DECLS · ${plain(c.ms)} MS`,
          'pure',
          `${mod} closure (${plain(c.decls)} declarations, ${gzKib(c.key)} KiB gz, ${plain(c.ms)} ms in nanoda_lib 0.4.33) with 0 axioms, 0 quotients, and 0 opaque constants. ${c.note || ''}`,
          'Click to independently typecheck this zero-axiom silicon proof right on your own CPU inside kernel.wasm—no server trust required.'
        );
        btn.append(
          document.createTextNode(c.key),
          domEl('span', 'si-cic0-meta', `${plain(c.decls)} decls · ${plain(c.ms)} ms`)
        );
        btn.addEventListener('click', () => onVerifyProof?.(c.key));
        cmosStrip.appendChild(btn);
      }
      archClosures.append(cmosHdr, cmosStrip);
    }

    const baselineCount = plain(arch.existing_cic0_closures?.length);
    const cic0Hdr = tip(
      domEl('div', 'si-kv-k', `BASELINE LIVE PURE CIC₀ CLOSURES (${baselineCount}/${tot} · CLICK TO VERIFY IN kernel.wasm)`),
      'lab.silicon.cic0_tier'
    );
    const cic0Strip = domEl('div', 'si-cic0-strip');
    for (const c of arch.existing_cic0_closures || []) {
      const declStr = String(c.decl || '');
      const modStr = declStr.includes('.') ? declStr.split('.').slice(0, -1).join('.') : declStr;
      const btn = leanMod(domEl('button', 'si-cic0-btn'), modStr, declStr || c.key);
      btn.type = 'button';
      const size = gzKib(c.key);
      dynTip(
        btn,
        declStr || c.key,
        `BASELINE CIC₀ · ${plain(c.decls)} DECLS · ${size} KB`,
        'pure',
        `Baseline live R2 zero-axiom closure '${c.key}' (${plain(c.decls)} declarations, ${size} KB gz) with 0 axioms, 0 quotients, and 0 opaques.`,
        `One of the ${baselineCount} foundational physics and control certificates already running in pure zero-axiom CIC_0—click to verify every step locally in kernel.wasm.`
      );
      btn.append(
        document.createTextNode(c.key),
        domEl('span', 'si-cic0-meta', `${plain(c.decls)} decls`)
      );
      btn.addEventListener('click', () => onVerifyProof?.(c.key));
      cic0Strip.appendChild(btn);
    }
    archClosures.append(cic0Hdr, cic0Strip);

    // Right panel: Before -> After CIC_0 Compression Bars
    archRight.appendChild(tip(domEl('div', 'si-sec-title', `BEFORE → AFTER CIC₀ DAG COMPRESSION MATRIX (${plain(doc.kpis?.cic0_baseline)} → ${plain(doc.kpis?.cic0_current)} PURE CIC₀)`), 'lab.silicon.dag_collapse'));
    const { tbl: compList, body: compBody } = table([
      ['CLOSURE', 'lab.silicon.dag_collapse'],
      ['DECLS BEFORE → AFTER', 'lab.silicon.dag_collapse', true],
      ['RATIO', 'lab.silicon.dag_collapse', true],
      ['SCALE 0 … MAX', 'lab.silicon.dag_collapse'],
      ['SIZE · TIME', 'lab.silicon.verify_kernel', true],
      ['AXIOMS', 'lab.silicon.cic0_tier'],
      ['STATUS', 'lab.silicon.verify_kernel'],
      [''],
    ], 'si-comp-list');
    const targets = arch.compression_targets || [];
    const maxDecls = targets.reduce((mx, t) => Math.max(mx, Number(t.before_decls) || 0), 2800);

    for (const t of targets) {
      const sm = siliconStatusMeta(t.status);
      const row = domEl('tr', `si-comp-row ${sm.cardCls}`);
      const ratio = fig(ratioOf(t.before_decls, t.after_decls), fixed(1));
      const axBeforeTxt = Array.isArray(t.axioms_before) ? t.axioms_before.join(', ') || 'none' : MISSING;
      const compTech = `Collapsed ${fig(t.before_decls)} -> ${fig(t.after_decls)} decls (${ratio}x smaller; eliminated [${axBeforeTxt}] and ${plain(t.init_vecs)} Init vectors). ${t.note || ''}`;
      const compInt = `Replacing heavy BitVec, omega, and grind tactic plumbing with pure CIC_0 combinators stripped away hidden axioms and shrank this browser-checkable proof by ${ratio}x.`;

      const top = dynTip(domEl('td'), t.label, `${ratio}× CIC₀ COLLAPSE`, mapTipTone(sm.key), compTech, compInt);
      top.append(
        domEl('div', 'si-comp-title', t.label),
        domEl('div', 'si-comp-note', t.note || '')
      );
      // A row without a time is about several theorems, so its count can be that of another one.
      const measured = has(t.verify_ms);
      const decls = domEl('td', 'r', `${fig(t.before_decls)} → ${fig(t.after_decls)}`);
      const shrink = domEl('td', 'r', `${ratio}×`);
      const size = tip(domEl('td', 'r', measured ? `${gzKib(t.proof_key)} KiB gz · ${t.verify_ms} ms` : `before: ${plain(t.before_gz_kb)} KB gz`), 'lab.silicon.verify_kernel');
      const axioms = tip(
        domEl('td', 'si-comp-ax', t.status === 'PROVED & KERNEL-VERIFIED' ? '0 axioms / 0 quots / 0 opaques' : (!t.axioms_before ? 'axioms not on file' : t.axioms_before.length ? `axioms: ${t.axioms_before.join(', ')}` : 'axioms = ∅ (CIC₀)')),
        'lab.silicon.cic0_tier'
      );
      const barSvg = dynTip(
        buildCompressionBarSvg(t.before_decls, t.after_decls, maxDecls),
        `${t.label} · DAG Compression`,
        `${plain(t.before_decls)} → ${plain(t.after_decls)} DECLS`,
        'pure',
        compTech,
        compInt
      );
      const btnGrp = domEl('td', 'si-act');
      if (t.proof_key) {
        const bVer = tip(
          domEl('button', 'btn btn-xs btn-verify', 'VERIFY'),
          'lab.silicon.verify_kernel',
          [t.proof_key, measured && `${plain(t.after_decls)} decls`, `${gzKib(t.proof_key)} KiB gz`, measured && `${t.verify_ms} ms`].filter(Boolean).join(' · ')
        );
        bVer.type = 'button';
        bVer.addEventListener('click', () => onVerifyProof?.(t.proof_key));
        btnGrp.appendChild(bVer);
      }
      if (t.module && onOpenSource) {
        const srcMod = t.module === 'PhysProof.Physics.BSM.UvZPrime'
          ? 'PhysProof.Targets.TheoryCerts.UvZPrimeLeptoquark.Cert'
          : t.module;
        const bSrc = leanMod(domEl('button', 'btn btn-xs', '#SOURCE'), srcMod);
        bSrc.type = 'button';
        bSrc.addEventListener('click', () => onOpenSource(srcMod));
        btnGrp.appendChild(bSrc);
      }
      const bar = domEl('td', 'si-comp-bar');
      bar.appendChild(barSvg);
      row.append(top, decls, shrink, bar, size, axioms, domEl('td', sm.pillCls, sm.label), btnGrp);
      compBody.appendChild(row);
    }
    archRight.appendChild(compList);
  }
  renderArchaeology();
  archGrid.append(archTop, archRight);
  lab2.append(lab2Hdr, archGrid);

  // LAB 3: THERMODYNAMIC SILICON-TO-UNIVERSE LADDER + APPEND-ONLY DISPATCHES
  const lab3 = domEl('section', 'si-sec');
  lab3.setAttribute('aria-label', 'Thermodynamic Energy Ladder and TCB Boundaries');
  const lab3Hdr = tip(domEl('div', 'si-sec-hdr'), 'lab.silicon.lab3_hdr');
  lab3Hdr.append(
    domEl('span', 'si-sec-title', 'LAB 3 · THERMODYNAMIC SILICON-TO-UNIVERSE ENERGY LADDER & TCB BOUNDARIES'),
    domEl('span', 'si-sec-sub', 'Log-scale J/bit ladder (10⁻²¹ → 10⁻¹¹ J) · Live SKY130 diamond tracks V_DD & Fanout')
  );
  const ladderHost = domEl('div', 'si-arch-panel');
  let ladderW = 940;
  function renderEnergyLadder() {
    if (ladderHost.clientWidth) ladderW = Math.round(ladderHost.clientWidth);
    ladderHost.replaceChildren(buildEnergyLadderSvg(doc.energy_ladder || [], curVtc.eSwFj, ladderW));
  }
  renderEnergyLadder();
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => { if (Math.round(ladderHost.clientWidth) !== ladderW) requestAnimationFrame(renderEnergyLadder); }).observe(ladderHost);
  }
  const { tbl: rungTbl, body: rungBody } = table([
    ['RUNG', 'lab.silicon.energy_ladder'],
    ['E PER SWITCH', 'lab.silicon.energy_ladder', true],
    ['E / (k_B T ln 2)', 'lab.silicon.kpi_landauer', true],
    ['TCB', 'lab.silicon.epistemic_boundary'],
  ], 'si-nums');
  (doc.energy_ladder || []).forEach((rg, idx) => {
    const tr = tip(domEl('tr'), 'lab.silicon.energy_ladder', rg.detail || '');
    tr.append(
      domEl('td', '', `${String.fromCharCode(65 + idx)} ${rg.label}`),
      domEl('td', 'r', rg.display),
      domEl('td', 'r', String(rg.ratio_landauer ?? MISSING)),
      domEl('td', '', rg.tcb_tag || MISSING)
    );
    rungBody.appendChild(tr);
  });

  const { tbl: tcbGrid, body: tcbBody } = table([['BOUNDARY', 'lab.silicon.epistemic_boundary'], ['OBJECT', 'lab.silicon.epistemic_boundary'], ['CONTENT', 'lab.silicon.epistemic_boundary']], 'si-wide-rows');
  for (const [cls, k, title, desc, tk, mod] of [
    [
      'si-st-proved',
      'SOC-014 · IN-KERNEL CIC₀ STATIC DISCIPLINE',
      'PhysProofSoC.Cmos0 & CmosMutants0',
      'Formalizes the 4-valued switch lattice (Low0, High1, MetaX, ShortConflict), voltage-band regeneration, and the mutant refutations (C1–C6) with axioms = ∅ inside Lean 4 / nanoda_lib.',
      'lab.silicon.tcb_soc014',
      'PhysProofSoC.Cmos0',
    ],
    [
      'si-st-audit',
      'SOC-007 · EXTERNAL RTL-TO-GATE SYNTHESIS',
      'Yosys Gate Netlist Bridge',
      `Maps formally modelled RTL-IR transitions (64-bit SOC-001 Vault Gate ≈ ${fig(doc.kpis?.vault_64_fj, fixed(1))} fJ) to SKY130 standard cells. Yosys synthesis itself sits at the explicit SOC-007 verification boundary.`,
      'lab.silicon.tcb_soc007',
      'PhysProofSoC.RtlIr',
    ],
    [
      'si-st-blocker',
      'SOC-008 · PHYSICAL FOUNDRY & RADIATION TCB',
      'Analog SPICE, PVT Corners & SEU Domain',
      'Physical wafer lithography, wire RC parasitics, temperature/voltage corners, and ionizing-radiation single-event upsets live strictly outside the Lean 4 kernel under SOC-008.',
      'lab.silicon.tcb_soc008',
      'PhysProofSoC.RefinementProof',
    ],
  ]) {
    const tr = tip(domEl('tr'), tk);
    tr.append(domEl('td', cls, k), leanMod(domEl('td', 'si-tcb-t', title), mod), domEl('td', '', desc));
    tcbBody.appendChild(tr);
  }
  lab3.append(lab3Hdr, ladderHost, rungTbl, tcbGrid);

  // LIVE APPEND-ONLY EXPEDITION DISPATCHES + PULSE LIVE STREAM
  const feedSec = domEl('section', 'si-sec');
  feedSec.id = 'silicon-field-notebook';
  feedSec.setAttribute('aria-label', 'Append-Only Silicon Expedition Dispatches and Live Trace Stream');

  const feedBar = tip(domEl('div', 'si-feed-bar'), 'lab.silicon.dispatches');
  const feedTitle = domEl('span', 'si-sec-title', '');
  const feedCtrls = domEl('div', 'si-feed-ctrls');

  const unseenBadge = tip(domEl('button', 'si-unseen-badge', ''), 'lab.silicon.dispatches');
  unseenBadge.type = 'button';
  unseenBadge.hidden = true;
  unseenBadge.addEventListener('click', () => {
    seenSeq = getMaxSeq(doc);
    unseenBadge.hidden = true;
    renderDispatches();
    feedSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  const btnAuto = tip(domEl('button', 'fbtn active', '15s LIVE POLL: ON'), 'lab.silicon.pulse_live');
  btnAuto.type = 'button';
  btnAuto.setAttribute('aria-pressed', 'true');
  btnAuto.addEventListener('click', () => {
    autoRefresh = !autoRefresh;
    btnAuto.classList.toggle('active', autoRefresh);
    btnAuto.textContent = autoRefresh ? '15s LIVE POLL: ON' : '15s LIVE POLL: PAUSED';
    btnAuto.setAttribute('aria-pressed', autoRefresh ? 'true' : 'false');
    syncPollTimer();
  });

  const btnRefresh = tip(domEl('button', 'btn btn-xs', 'REFRESH NOW'), 'lab.silicon.pulse_live');
  btnRefresh.type = 'button';
  btnRefresh.addEventListener('click', () => pollLiveData(true));

  const pollMeta = tip(domEl('span', 'pill pill-muted', 'FOREVER APPEND-ONLY'), 'lab.silicon.pulse_live');
  feedCtrls.append(unseenBadge, btnAuto, btnRefresh, pollMeta);
  feedBar.append(feedTitle, feedCtrls);

  const filterRow = domEl('div', 'si-filter-chips');
  const filterBtns = new Map();
  for (const [k, lbl, tk] of [
    ['all', 'ALL', 'lab.silicon.dispatches'],
    ['proved', 'PROVED & KERNEL-VERIFIED', 'lab.pi.status_proved'],
    ['progress', 'IN PROGRESS', 'lab.pi.status_progress'],
    ['audit', 'UNDER BLIND AUDIT', 'lab.pi.status_audit'],
    ['blocker', 'BLOCKER / PIVOT', 'lab.zeta.kpi_blockers'],
    ['obstruction', 'TCB BOUNDARY', 'lab.silicon.tcb_soc008'],
  ]) {
    const fb = tip(domEl('button', `fbtn${k === 'all' ? ' active' : ''}`, lbl), tk);
    fb.type = 'button';
    fb.addEventListener('click', () => {
      activeFilter = k;
      for (const [fk, btn] of filterBtns.entries()) btn.classList.toggle('active', fk === k);
      renderDispatches();
    });
    filterBtns.set(k, fb);
    filterRow.appendChild(fb);
  }

  const feedList = domEl('div', 'si-feed-list');
  function renderDispatches() {
    const dispatches = Array.isArray(doc.dispatches) ? doc.dispatches : [];
    feedTitle.textContent = `APPEND-ONLY EXPEDITION DISPATCHES · ${plain(doc.dispatches?.length)} LIVE`;
    feedList.textContent = '';
    const ordered = [...dispatches].sort((a, b) => (Number(b.seq) || 0) - (Number(a.seq) || 0));
    const filtered = activeFilter === 'all' ? ordered : ordered.filter((d) => siliconStatusMeta(d.status).key === activeFilter);
    if (!filtered.length) {
      feedList.appendChild(domEl('div', 'lab-verify-hint', 'No dispatches match this filter yet.'));
      return;
    }
    for (const dp of filtered) {
      const sm = siliconStatusMeta(dp.status);
      const card = domEl('article', `si-disp-card ${sm.cardCls}`);
      const ev = dp.evidence || {};
      const hdr = dynTip(
        domEl('div', 'si-disp-hdr'),
        `Dispatch #${dp.seq} · ${dp.stage || dp.tag || 'Silicon Lab'}`,
        sm.label,
        mapTipTone(sm.key),
        `${dp.title || ''}. ${ev.summary || dp.hypothesis || ''}`,
        dp.why_cool || 'Permanent append-only silicon research entry guarded by Cloudflare R2 fail-closed 409 ETag protection.'
      );
      hdr.append(
        domEl('span', 'si-disp-seq', `#${dp.seq}`),
        domEl('span', sm.pillCls, sm.label),
        domEl('span', 'pill', dp.tag || dp.stage || `Wave ${plain(dp.wave)}`),
        domEl('span', 'pill pill-muted', `@${dp.author || 'silicon'}`),
        domEl('span', 'si-disp-ts', String(dp.timestamp_utc || '').replace('T', ' ').replace('Z', ' UTC'))
      );

      const dGrid = tip(domEl('div', 'si-disp-grid'), 'lab.silicon.dispatches');
      for (const [cls, k, val] of [
        ['is-hyp', '1 · HYPOTHESIS', dp.hypothesis],
        ['is-cool', '2 · RELEVANCE', dp.why_cool],
        ['is-brk', '3 · OBSTRUCTION', dp.blocker],
        ['is-aha', '4 · PIVOT', dp.aha_pivot],
      ]) {
        const cell = domEl('div', `si-disp-cell ${cls}`);
        cell.append(domEl('span', 'si-disp-k', k), domEl('div', 'si-disp-v', val || '—'));
        dGrid.appendChild(cell);
      }

      const c5 = domEl('div', 'si-disp-cell is-ev');
      c5.append(domEl('span', 'si-disp-k', '5 · EVIDENCE, KERNEL AND WASM'), domEl('div', 'si-disp-v', ev.summary || '—'));
      const evMeta = domEl('div', 'si-meta-row');
      if (ev.module) {
        const fullDecl = ev.decl ? `${ev.module}.${ev.decl}` : ev.module;
        evMeta.appendChild(leanMod(domEl('span', 'si-code-chip', fullDecl), ev.module, fullDecl));
      }
      if (Array.isArray(ev.axioms)) {
        evMeta.appendChild(
          tip(
            domEl('span', 'si-code-chip', ev.axioms.length ? `axioms: [${ev.axioms.join(', ')}]` : 'axioms = ∅ (CIC₀)'),
            ev.axioms.length ? 'lab.quest.axioms' : 'lab.silicon.cic0_tier'
          )
        );
      }
      if (ev.kernel_status) evMeta.appendChild(tip(domEl('span', 'si-code-chip', ev.kernel_status), 'lab.silicon.verify_kernel'));
      if (ev.module && onOpenSource) {
        const bSrc = leanMod(domEl('button', 'btn btn-xs btn-verify', 'VIEW #SOURCE'), ev.module);
        bSrc.type = 'button';
        bSrc.addEventListener('click', () => onOpenSource(ev.module));
        evMeta.appendChild(bSrc);
      }
      if (ev.module && onOpenInIndex) {
        const bIdx = tip(domEl('button', 'btn btn-xs', 'INDEX'), 'lab.silicon.dispatches');
        bIdx.type = 'button';
        bIdx.addEventListener('click', () => onOpenInIndex(ev.module.split('.').pop() || ev.module));
        evMeta.appendChild(bIdx);
      }
      if (evMeta.childNodes.length) c5.appendChild(evMeta);

      const c6 = domEl('div', 'si-disp-cell is-nxt');
      c6.append(domEl('span', 'si-disp-k', '6 · NEXT'), domEl('div', 'si-disp-v', dp.next_attack || '—'));
      dGrid.append(c5, c6);

      card.append(hdr, tip(domEl('h3', 'si-disp-title', dp.title || ''), 'lab.silicon.dispatches'), dGrid);
      feedList.appendChild(card);
    }
  }
  renderDispatches();

  // Live PULSE Stream Strip
  const liveStrip = domEl('div', 'si-live-strip');
  const liveHdr = tip(domEl('div', 'si-sec-hdr'), 'lab.silicon.pulse_live');
  const liveCountPill = tip(domEl('span', 'pill pill-muted', 'room=lab + main · 15s POLL'), 'lab.silicon.pulse_live');
  liveHdr.append(
    domEl('span', 'si-sec-title', 'LIVE PULSE TRACE · Cmos0 | ZeroAxiomKit | KernelClosures | MicroKernel | [SILICON-LAB] | CIC_0'),
    liveCountPill
  );
  const liveList = domEl('div', 'si-live-list');
  liveList.appendChild(domEl('div', 'lab-verify-hint', 'Polling LiveTraceRoom (room=lab & room=main) for live Silicon / CIC_0 events…'));
  liveStrip.append(liveHdr, liveList);

  async function pollLiveTraces() {
    try {
      const [rLab, rMain] = await Promise.all([
        fetch('/?log=live&room=lab&limit=80', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/?log=live&room=main&limit=80', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      if (destroyed) return;
      if (!rLab && !rMain) throw new Error('live feed unreachable');
      const roomsRead = `room=${[rLab && 'lab', rMain && 'main'].filter(Boolean).join(' + ')}`;
      const merged = [
        ...((Array.isArray(rLab?.events) ? rLab.events : []).map((e) => ({ ...e, _room: 'lab' }))),
        ...((Array.isArray(rMain?.events) ? rMain.events : []).map((e) => ({ ...e, _room: 'main' }))),
      ];
      const matched = filterSiliconLiveEvents(merged);
      const dedup = new Map();
      for (const e of matched) {
        const key = `${e._room}:${e.seq ?? e.id ?? e.ts}:${String(e.text || '').slice(0, 48)}`;
        if (!dedup.has(key)) dedup.set(key, e);
      }
      const rows = [...dedup.values()].sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));
      liveCountPill.textContent = `${rows.length} MATCHING EVENTS · ${roomsRead}`;
      liveList.textContent = '';
      if (!rows.length) {
        liveList.appendChild(
          domEl(
            'div',
            'lab-verify-hint',
            `No Cmos0 / ZeroAxiomKit / KernelClosures / MicroKernel / [SILICON-LAB] / CIC_0 events in the latest 80 entries of ${roomsRead} yet — Colab builds and dispatches stream here automatically.`
          )
        );
        return;
      }
      for (const e of rows) {
        const row = tip(domEl('div', 'si-live-row'), 'lab.silicon.pulse_live');
        const tsStr = e.ts ? new Date(e.ts).toISOString().slice(11, 19) + ' UTC' : '';
        const modChip = domEl('span', 'si-code-chip', `${e._room}:${e.module || e.kind || 'live'}`);
        if (e.module && String(e.module).includes('.')) leanMod(modChip, String(e.module));
        else tip(modChip, 'lab.silicon.pulse_live');
        row.append(
          domEl('span', 'si-live-ts', tsStr),
          modChip,
          domEl('span', 'si-live-txt', String(e.text || ''))
        );
        liveList.appendChild(row);
      }
    } catch {
      if (!destroyed) {
        liveCountPill.textContent = 'OFFLINE · room=lab + main';
        liveList.textContent = '';
        liveList.appendChild(domEl('div', 'lab-verify-hint', 'The live feed could not be read. The dispatches above come from /lab-silicon.json and are not affected.'));
      }
    }
  }

  // RECOMPUTE & ANIMATION LOOP (AUTO-PAUSED WHEN HIDDEN / INACTIVE)
  function recomputeAll() {
    curVtc = runSiliconCmosVtc(uiWasm, state);
    curDff = runSiliconDffWaveform(uiWasm, state);

    const activeMut = mutants.find((m) => m.id === state.mutantId) || mutants[0] || {};
    verdictBox.className = `si-verdict${activeMut.tone ? ` tone-${activeMut.tone}` : ''}`;
    verdictLatticePill.textContent = `4-VALUED LATTICE: ${curVtc.latticeName}`;
    verdictLatticePill.className =
      curVtc.latticeCode === 3
        ? 'si-pill si-st-blocker'
        : curVtc.latticeCode === 2
          ? 'si-pill si-st-obstruction'
          : 'si-pill si-st-proved';
    verdictLatticePill.dataset.tipLive = `Active node state: ${curVtc.latticeName} @ V_in=${curVtc.opVin.toFixed(0)} mV -> V_out=${curVtc.opVout.toFixed(0)} mV`;
    verdictStaticPill.textContent = curVtc.staticOk ? 'STATIC DISCIPLINE: PASS' : 'STATIC DISCIPLINE: VIOLATED';
    verdictStaticPill.className = curVtc.staticOk ? 'si-pill si-st-proved' : 'si-pill si-st-blocker';
    verdictStaticPill.dataset.tipLive = `NM_L = ${curVtc.nmL.toFixed(0)} mV · NM_H = ${curVtc.nmH.toFixed(0)} mV · V_OL=${curVtc.vOl.toFixed(0)} / V_OH=${curVtc.vOh.toFixed(0)} mV`;
    verdictThmChip.textContent = activeMut.theorem || '';
    const activeMod = activeMut.module || 'PhysProofSoC.Cmos0';
    leanMod(verdictThmChip, activeMod, activeMut.theorem || '');
    leanMod(verdictSrcBtn, activeMod);
    if (activeMut.theorem) {
      dynTip(
        verdictThmChip,
        activeMut.theorem,
        `${activeMut.code || 'SKY130'} · LEAN THEOREM`,
        mapTipTone(activeMut.tone),
        `Lean theorem in ${activeMod}. ${activeMut.failure_mode || ''}`,
        MUTANT_INTUITION[activeMut.id] || 'Formal Lean 4 theorem linking physical silicon voltages directly to the 4-valued CMOS switch lattice.'
      );
    }
    verdictDesc.textContent = activeMut.failure_mode || '';

    vtcMsBadge.textContent = `ui.wasm ${(curVtc.elapsedMs + curDff.elapsedMs).toFixed(2)} ms`;
    renderVtcKv();
    renderKpis();
    renderEnergyLadder();

    drawVtcFitted();
    drawDffFitted();
    if (dieCtx) drawSiliconDie(dieCtx, 720, 440, curVtc, performance.now() * 0.001);

    dffStatusPill.textContent = curDff.deterministicOk
      ? `DETERMINISTIC LATCH · ${curDff.finalLatticeName}`
      : curDff.overlapViol
        ? `CLOCK OVERLAP RACE · ${curDff.finalLatticeName}`
        : curDff.setupViol || curDff.holdViol
          ? `TIMING METASTABILITY · ${curDff.finalLatticeName}`
          : `STATIC FAULT ${activeMut.code || ''} · ${curDff.finalLatticeName}`;
    dffStatusPill.className = curDff.deterministicOk
      ? 'si-pill si-st-proved'
      : curDff.overlapViol || curDff.finalLatticeCode === 3
        ? 'si-pill si-st-blocker'
        : 'si-pill si-st-obstruction';
    const holdText = curDff.dataEdgePs <= curDff.phi1EndPs
      ? 'OK (settled pre-edge)'
      : `${curDff.holdMarginPs >= 0 ? '+' : ''}${curDff.holdMarginPs.toFixed(0)} ps`;
    const dffLine = `Sampling edge φ1↓ = ${curDff.phi1EndPs.toFixed(0)} ps · Slave open φ2↑ = ${curDff.phi2StartPs.toFixed(0)} ps · Setup margin = ${curDff.setupMarginPs >= 0 ? '+' : ''}${curDff.setupMarginPs.toFixed(0)} ps · Hold = ${holdText} · Overlap = ${curDff.effOverlapPs.toFixed(0)} ps`;
    dffStatusPill.dataset.tipLive = dffLine;
    dffSummary.textContent = dffLine;
  }

  const reducedMotion = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  function startAnimation() {
    if (rafId !== null || destroyed || paused || typeof requestAnimationFrame !== 'function') return;
    if (reducedMotion) {
      if (dieCtx) drawSiliconDie(dieCtx, 720, 440, curVtc, 0);
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) return;
    const tick = (nowMs) => {
      if (destroyed || paused || (typeof document !== 'undefined' && document.hidden)) {
        rafId = null;
        return;
      }
      if (dieCtx) drawSiliconDie(dieCtx, 720, 440, curVtc, nowMs * 0.001);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  const onVisChange = () => {
    if (typeof document !== 'undefined' && document.hidden) stopAnimation();
    else if (!destroyed && !paused) startAnimation();
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisChange);

  function stopAnimation() {
    if (rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  async function pollLiveData(manual = false) {
    if (destroyed) return;
    try {
      const [fresh, list] = await Promise.all([fetchManifest(), loadProofs()]);
      if (destroyed) return;
      if (list.size) proofs = list;
      const freshMax = getMaxSeq(fresh);
      const prevMax = getMaxSeq(doc);
      doc = fresh;
      renderKpis();
      renderArchaeology();
      renderEnergyLadder();
      if (manual) {
        seenSeq = freshMax;
        unseenBadge.hidden = true;
      } else if (freshMax > seenSeq) {
        const unseenCount = freshMax - seenSeq;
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

  recomputeAll();
  startAnimation();
  pollLiveTraces();
  syncPollTimer();

  feedSec.append(feedBar, filterRow, feedList, liveStrip);
  root.append(hero, kpiStrip, lab1, lab2, lab3, feedSec);
  hostEl.appendChild(root);

  return {
    setPaused(nextPaused) {
      const next = Boolean(nextPaused);
      if (paused === next) return;
      paused = next;
      syncPollTimer();
      if (paused) {
        stopAnimation();
      } else if (!destroyed) {
        startAnimation();
        pollLiveData(false);
      }
    },
    destroy() {
      destroyed = true;
      paused = true;
      stopAnimation();
      dffResize?.disconnect();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisChange);
      if (typeof window !== 'undefined') window.removeEventListener('pointerup', onPointerUp);
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    },
  };
}
