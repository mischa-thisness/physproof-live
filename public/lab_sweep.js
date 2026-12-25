// PhysProof #lab/sweep — Live Empirical GPU Observatory (Combo A: C2 Kerr + C4 FP64 Cosmology + C3a CERN Dimuon)
// Zero cold-boot bytes on / · Forever append-only room=lab WS · Strict CSP (0 inline styles, 0 innerHTML, 0 emojis).

const ASSET_SEARCH = (() => {
  try {
    return new URL(import.meta.url).search || '';
  } catch {
    return '';
  }
})();

const { MISSING, fig, fixed, has, ratioOf, sumOf, unit, verdict } = await import(`./figures.js${ASSET_SEARCH}`);

const KERR_RG_KM = 1.476625038050125; // IAU 2015 nominal GM_sun/c^2 in km
const REDUCED_MOTION =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

function assetUrl(p) {
  return ASSET_SEARCH ? `${p}${ASSET_SEARCH}` : p;
}

function domEl(tag, cls, text) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}

function tip(el, key) {
  if (key) el.dataset.tipKey = key;
  return el;
}

function ensureSweepCss() {
  const existing = document.getElementById('lab-sweep-css-link');
  if (existing) {
    if (existing.sheet) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => resolve();
      existing.addEventListener('load', done, { once: true });
      existing.addEventListener('error', done, { once: true });
      window.setTimeout(done, 400);
    });
  }
  return new Promise((resolve) => {
    const link = document.createElement('link');
    link.id = 'lab-sweep-css-link';
    link.rel = 'stylesheet';
    link.href = assetUrl('/lab_sweep.css');
    const done = () => resolve();
    link.addEventListener('load', done, { once: true });
    link.addEventListener('error', done, { once: true });
    window.setTimeout(done, 400);
    document.head.appendChild(link);
  });
}

// Every figure below comes from /lab-sweep.json or from a live packet. What is missing there shows as a dash.
const NOT_IN_FILE = 'NOT IN /lab-sweep.json';
const VILLE_ALPHA = 0.05;

const fmtNum = (v, digits = 2) => fig(v, fixed(digits));
const fmtInt = (v) => fig(v, (n) => Math.round(n).toLocaleString('en-US'));
const fmtSigned = (v, digits = 2, suffix = '') => fig(v, (n) => `${n >= 0 ? '+' : ''}${n.toFixed(digits)}${suffix}`);
const fmtPct = (part, digits = 2) => fig(part, (n) => `${(n * 100).toFixed(digits)}%`);
const fmtExp = (v, digits = 2) => fig(v, (n) => n.toExponential(digits).replace('e+', 'e'));
const fmtKilled = (killed, total) => (has(killed, total) ? `${killed}/${total} KILLED` : MISSING);

/** A field of a live packet as a number, or undefined if the packet lacks it. */
const packetNum = (text) => (text && Number.isFinite(Number(text)) ? Number(text) : undefined);

/** The computing units of a pool. The third pool reports them under another name. */
const poolCu = (pool) => pool.cu_spent ?? pool.cu_used;

const fmtElapsed = (sec) => fig(sec, (total) => {
  const s = Math.max(0, Math.floor(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(r).padStart(2, '0')}s`;
});

/** Trials and 5-sigma hits of a finished Monte Carlo pass. The file states the hits only in the text of a frame. */
function monteCarloPass(frames, name) {
  for (const frame of Array.isArray(frames) ? frames : []) {
    const m = String(frame?.summary || '').match(/^\S+ (.+) ([\d,]+)\/([\d,]+) \(.*\b5sig=([\d,]+)\)/);
    if (m && m[1] === name && m[2] === m[3]) {
      return { trials: Number(m[2].replaceAll(',', '')), hits: Number(m[4].replaceAll(',', '')) };
    }
  }
  return {};
}

/** The points of the look-elsewhere curve that carry both the Monte Carlo tail and the Gross-Vitells bound. */
const leeCurve = (c3) => (Array.isArray(c3?.lee_curve) ? c3.lee_curve : []).filter((pt) => has(pt.u, pt.p_gv, pt.p_mc));

/** Whether the Monte Carlo tail stays below the Gross-Vitells bound at every loaded point. */
function leeVerdict(c3) {
  const curve = leeCurve(c3);
  if (!curve.length) return 'NO VERDICT';
  return curve.every((pt) => pt.p_mc <= pt.p_gv) ? '<= GV' : 'ABOVE GV!';
}

/** The false-alarm rate of one scoring rule in the null calibration. */
const nullFpr = (mdl, id) => (Array.isArray(mdl?.null_calibration) ? mdl.null_calibration : []).find((b) => b.id === id)?.fpr;

/** The sum of 2^-d of the scoring rule that is no prefix code. The file states it only in the text of a canary. */
function nonKraftSum(doc) {
  const texts = (Array.isArray(doc?.canaries) ? doc.canaries : []).map((c) => String(c?.detail || ''));
  const found = texts.map((text) => text.match(/sum\(2\^-d\) = ([\d.]+)/)).find(Boolean);
  return found ? Number(found[1]) : undefined;
}

/** How often a null test raised a false alarm, against the limit that Ville's inequality sets. */
function villeVerdict(fpr) {
  if (!has(fpr)) return 'NO VERDICT';
  return fpr <= VILLE_ALPHA ? 'SAFE' : 'BREACH!';
}

function prepCanvas(canvas) {
  if (!canvas) return null;
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(260, Math.floor(rect.width || canvas.parentElement?.clientWidth || 480));
  const h = Math.max(180, Math.floor(rect.height || canvas.parentElement?.clientHeight || 280));
  const dpr = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1));
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);
  return { ctx, w, h };
}

function drawGrid(ctx, x0, y0, pw, ph, nx, ny) {
  ctx.save();
  ctx.strokeStyle = '#111926';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= nx; i++) {
    const x = x0 + (pw * i) / nx;
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y0 + ph);
  }
  for (let j = 0; j <= ny; j++) {
    const y = y0 + (ph * j) / ny;
    ctx.moveTo(x0, y);
    ctx.lineTo(x0 + pw, y);
  }
  ctx.stroke();
  ctx.strokeStyle = '#223146';
  ctx.strokeRect(x0, y0, pw, ph);
  ctx.restore();
}

function drawArrow(ctx, x1, y1, x2, y2, color) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 2.5) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(6.5, len * 0.45);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * head - uy * head * 0.5, y2 - uy * head + ux * head * 0.5);
  ctx.lineTo(x2 - ux * head + uy * head * 0.5, y2 - uy * head - ux * head * 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function parseSweepPacket(text) {
  if (typeof text !== 'string') return null;
  const m = text.match(/^\[SWEEP\|([a-z0-9_:-]+)\]\s*(.*)$/i);
  if (!m) return null;
  const kind = m[1].toLowerCase();
  const fields = {};
  for (const part of m[2].split('|')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      fields[k] = v;
    }
  }
  return { kind, fields, raw: text };
}

function evalMahalanobis2x2(dw0, dwa, cov) {
  const [[c00, c01], [, c11]] = cov;
  const det = c00 * c11 - c01 * c01;
  if (!(det > 0)) return { d2: NaN, l10: NaN, d0: c00, d1: NaN };
  const inv00 = c11 / det;
  const inv01 = -c01 / det;
  const inv11 = c00 / det;
  const d2 = dw0 * dw0 * inv00 + 2 * dw0 * dwa * inv01 + dwa * dwa * inv11;
  const l10 = c01 / c00;
  const d1 = c11 - l10 * l10 * c00;
  return { d2, l10, d0: c00, d1 };
}

function eig2x2(cov) {
  const [[a, b], [, d]] = cov;
  const tr = a + d;
  const disc = Math.sqrt(Math.max(0, (a - d) * (a - d) + 4 * b * b));
  const l1 = Math.max(1e-9, (tr + disc) * 0.5);
  const l2 = Math.max(1e-9, (tr - disc) * 0.5);
  const angle = Math.atan2(l1 - a, b || 1e-12);
  return { l1, l2, angle };
}

// What the simulation of a plant and its exported controller needs from the file.
const PLANT_FIELDS = [
  'dim', 'act_dim', 'dt', 'u_clip', 'k_q', 'k_nl', 'omega_nl', 'k_v', 'k_cpl', 'cpl_shift', 'b_u', 'p_qq', 'p_qv', 'p_vv',
];
const isMatrix = (rows) => Array.isArray(rows) && rows.length > 0 && rows.every((row) => Array.isArray(row) && has(...row));
const isVector = (row) => Array.isArray(row) && row.length > 0 && has(...row);

/** Whether the file describes this plant and its exported controller completely enough to simulate them. */
function canSimulate(plant) {
  const q11 = plant?.ctrl_q11;
  return (
    has(...PLANT_FIELDS.map((key) => plant?.[key])) &&
    typeof plant.nl_kind === 'string' &&
    isMatrix(q11?.w1_q11) && isVector(q11.b1_q11) && isMatrix(q11.w2_q11) && isVector(q11.b2_q11)
  );
}

function evalQ411MlpJs(ctrlQ11, x, uClip) {
  const w1 = ctrlQ11.w1_q11;
  const b1 = ctrlQ11.b1_q11;
  const w2 = ctrlQ11.w2_q11;
  const b2 = ctrlQ11.b2_q11;
  const invQ11 = 1.0 / 2048.0;
  const hid = w1.length;
  const dim = x.length;
  const h = new Array(hid);
  for (let j = 0; j < hid; j++) {
    let acc = (Number(b1?.[j]) || 0) * invQ11;
    const row = w1[j];
    for (let i = 0; i < dim; i++) {
      acc += (Number(row?.[i]) || 0) * invQ11 * x[i];
    }
    h[j] = acc > 0 ? acc : 0;
  }
  const outD = w2.length;
  const u = new Array(outD);
  for (let k = 0; k < outD; k++) {
    let acc = (Number(b2?.[k]) || 0) * invQ11;
    const row = w2[k];
    for (let j = 0; j < hid; j++) {
      acc += (Number(row?.[j]) || 0) * invQ11 * h[j];
    }
    u[k] = Math.max(-uClip, Math.min(uClip, acc));
  }
  return u;
}

function evalPlantVQuad(cfg, x) {
  const d = cfg.act_dim;
  const { p_qq: pqq, p_qv: pqv, p_vv: pvv } = cfg;
  let vSum = 0;
  for (let k = 0; k < d; k++) {
    const qk = x[k];
    const vk = x[d + k];
    vSum += pqq * qk * qk + 2 * pqv * qk * vk + pvv * vk * vk;
  }
  return vSum;
}

function stepUnstablePlantJs(cfg, x, u) {
  const d = cfg.act_dim;
  const { dt, k_q: kq, k_nl: knl, omega_nl: om, k_v: kv, k_cpl: kcpl, cpl_shift: shift, b_u: bu } = cfg;
  const isCube = cfg.nl_kind === 'cube';
  const xn = new Array(2 * d);
  for (let k = 0; k < d; k++) {
    const qk = x[k];
    const vk = x[d + k];
    const cplIdx = (k - shift + d) % d;
    const nl = isCube ? qk * qk * qk : Math.sin(om * qk);
    const uk = u ? Number(u[k]) || 0 : 0;
    const acc = kq * qk + knl * nl + kv * vk + kcpl * x[cplIdx] + bu * uk;
    xn[k] = qk + dt * vk;
    xn[d + k] = vk + dt * acc;
  }
  return xn;
}

/** Both runs from one drop: without control, and with the exported controller. Null if the file lacks the plant. */
export function rolloutPhaseDrop(cfg, q0Init, v0Init, steps = 70) {
  if (!canSimulate(cfg)) return null;
  const { dim, act_dim: d, u_clip: uClip, v_ball_max: ball } = cfg;

  const mkInit = () => {
    const x = new Array(dim).fill(0);
    x[0] = q0Init;
    x[d] = v0Init;
    return x;
  };

  let xDead = mkInit();
  let xCtrl = mkInit();
  const v0 = evalPlantVQuad(cfg, xCtrl);
  const deadPts = [{ q: xDead[0], v: xDead[d] }];
  const ctrlPts = [{ q: xCtrl[0], v: xCtrl[d] }];
  let deadEscapedAt = -1;

  for (let s = 1; s <= steps; s++) {
    if (deadEscapedAt < 0) {
      xDead = stepUnstablePlantJs(cfg, xDead, null);
      deadPts.push({ q: xDead[0], v: xDead[d] });
      if (Math.abs(xDead[0]) > 1.35 || Math.abs(xDead[d]) > 1.35) {
        deadEscapedAt = s;
      }
    }
    xCtrl = stepUnstablePlantJs(cfg, xCtrl, evalQ411MlpJs(cfg.ctrl_q11, xCtrl, uClip));
    ctrlPts.push({ q: xCtrl[0], v: xCtrl[d] });
  }

  const vDeadEnd = evalPlantVQuad(cfg, xDead);
  const vCtrlEnd = evalPlantVQuad(cfg, xCtrl);
  const deadVerdict = deadEscapedAt > 0 ? `DIVERGED at step ${deadEscapedAt}` : vDeadEnd > v0 ? 'DIVERGING' : 'NOT DIVERGING';
  // Stabilized means: the run ended inside the small ball around the origin that the certificate allows.
  const ctrlVerdict = !has(ball) ? 'NO VERDICT' : vCtrlEnd <= ball ? 'STABILIZED' : 'NOT STABILIZED';
  return { q0: q0Init, v0: v0Init, vInit: v0, vDeadEnd, vCtrlEnd, deadVerdict, ctrlVerdict, deadPts, ctrlPts };
}

async function loadSnapshot() {
  try {
    let res = await fetch('/lab-sweep.json', { cache: 'no-store' });
    if (!res.ok) res = await fetch('/data/lab-sweep.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const doc = await res.json();
    return doc && doc.schema === 'ppl-lab-sweep-v1' ? doc : null;
  } catch {
    return null;
  }
}

export async function mountSweepLabPanel(rootEl, hooks = {}) {
  const { onVerifyProof, onOpenSource, onOpenInIndex, onOpenLive } = hooks;
  const [, initialDoc] = await Promise.all([ensureSweepCss(), loadSnapshot()]);
  rootEl.textContent = '';

  const state = {
    doc: null,
    paused: false,
    destroyed: false,
    wsConnected: false,
    wsEventsCount: 0,
    liveFeedRows: [],
    mode: 'live', // 'live' | 'replay'
    replayIdx: 0,
    replayPlaying: false,
    replaySpeed: 1,
    dmZp: 0.0,
    hoveredC2Id: null,
    hoveredC3Bin: null,
    lastRefreshAt: 0,
    refreshTimer: null,
    pollTimer: null,
    replayRaf: 0,
    replayLastTick: 0,
    ws: null,
    wsRetryTimer: null,
    c2PointsScreen: [],
    c3BinsScreen: [],
    // Wave 3 Creative-Intelligence interactive controls:
    c3aMode: 'hardened',        // 'hardened' (Exact Poisson LLR) | 'shortcut' (Linear Gaussian Score)
    ctrlMode: 'hardened',       // 'hardened' (Back-Substituting CROWN) | 'shortcut' (Naive IBP)
    mdlMode: 'hardened',        // 'hardened' (Prefix-Free .bdag + UnitChart) | 'shortcut' (Non-Kraft AST)
    ctrlSystem: 'quadrotor3d12d',
    ctrlDrops: [{ q0: 0.58, v0: 0.42 }], // Pre-seeded live trajectory drop; user clicks add more!
    babPlotGeo: null,
  };

  // === HERO HEADER ===
  const hero = domEl('section', 'lsw-hero');
  const heroTop = domEl('div', 'lsw-hero-top');
  const titleWrap = domEl('div', 'lsw-title-wrap');
  titleWrap.append(
    domEl('div', 'lsw-kicker', 'LAB 10 · LIVE EMPIRICAL GPU OBSERVATORY · COMBO A (U1 + U2)'),
    domEl('div', 'lsw-title', 'Real-Time Kerr Horizon, FP64 Cosmology & CERN CMS Dimuon Sweep'),
    domEl(
      'div',
      'lsw-sub',
      'Streams every GWTC-4.0 Malmquist reweighting vector, BlackJAX FP64 NSS compression step, and CMS dimuon file live over room=lab'
    )
  );
  const statusRow = domEl('div', 'lsw-status-row');
  const wsPill = tip(domEl('span', 'lsw-pill is-cyan', 'WS · CONNECTING room=lab'), 'lab.sweep.ws_status');
  const revPill = tip(domEl('span', 'lsw-pill', `REV #${MISSING}`), 'lab.sweep.snapshot');
  const btnRefresh = tip(domEl('button', 'btn btn-xs', 'SYNC SNAPSHOT'), 'lab.sweep.snapshot');
  btnRefresh.type = 'button';
  const btnOpenLive = tip(domEl('button', 'btn btn-xs', 'OPEN #LIVE (room=lab)'), 'lab.sweep.ws_status');
  btnOpenLive.type = 'button';
  btnOpenLive.addEventListener('click', () => onOpenLive?.('lab'));
  statusRow.append(wsPill, revPill, btnRefresh, btnOpenLive);
  heroTop.append(titleWrap, statusRow);

  // Pool Telemetry Strip (5 KPI Cards: U1 + U2 + U3 + Combined CU + Timeline)
  const poolGrid = domEl('div', 'lsw-pool-grid');
  const u1Card = tip(domEl('div', 'lsw-pool-card'), 'lab.sweep.pool_u1');
  const u1Val = domEl('div', 'lsw-pool-v is-emerald', `U1 · ${MISSING}`);
  const u1Sub = domEl('div', 'lsw-pool-s', 'C2 Kerr + C4 Cosmology + MDL-596 GPU');
  u1Card.append(domEl('div', 'lsw-pool-k', 'POOL U1 · FP64 + MDL-596 GPU'), u1Val, u1Sub);

  const u2Card = tip(domEl('div', 'lsw-pool-card'), 'lab.sweep.pool_u2');
  const u2Val = domEl('div', 'lsw-pool-v is-violet', `U2 · ${MISSING}`);
  const u2Sub = domEl('div', 'lsw-pool-s', 'C3a CERN CC0 CMS dimuon stream + MC LEE');
  u2Card.append(domEl('div', 'lsw-pool-k', 'POOL U2 · COLLIDER GPU STREAM'), u2Val, u2Sub);

  const u3Card = tip(domEl('div', 'lsw-pool-card'), 'lab.sweep.pool_u3');
  const u3Val = domEl('div', 'lsw-pool-v is-cyan', `U3 · ${MISSING}`);
  const u3Sub = domEl('div', 'lsw-pool-s', '12D Quadrotor + 16D MagLev CROWN BaB');
  u3Card.append(domEl('div', 'lsw-pool-k', 'POOL U3 · CROWN BAB GPU SWARM'), u3Val, u3Sub);

  const cuCard = tip(domEl('div', 'lsw-pool-card'), 'lab.sweep.budget');
  const cuVal = domEl('div', 'lsw-pool-v is-cyan', MISSING);
  const cuSub = domEl('div', 'lsw-pool-s', 'TTL dead-man watchdog · CU reserve floor');
  cuCard.append(domEl('div', 'lsw-pool-k', '3-POOL BURN & HARD CAP'), cuVal, cuSub);

  const frameCard = tip(domEl('div', 'lsw-pool-card'), 'lab.sweep.replay');
  const frameVal = domEl('div', 'lsw-pool-v is-amber', MISSING);
  const frameSub = domEl('div', 'lsw-pool-s', 'Append-only room=lab + results of the finished run');
  frameCard.append(domEl('div', 'lsw-pool-k', 'OBSERVATORY TIMELINE & WITNESSES'), frameVal, frameSub);
  poolGrid.append(u1Card, u2Card, u3Card, cuCard, frameCard);

  // Circuit Breaker + Time-Lapse Scrubber Rail
  const rail = domEl('div', 'lsw-rail');
  const breakers = domEl('div', 'lsw-breakers');
  const brkFp64 = tip(domEl('span', 'lsw-pill is-live', `FP64 LOCK · eps ${MISSING}`), 'lab.sweep.breaker_fp64');
  const brkSpdx = tip(domEl('span', 'lsw-pill is-cyan', 'G0-SPDX · CC0 DATASETS ONLY'), 'lab.sweep.breaker_spdx');
  const brkCanary = tip(domEl('span', 'lsw-pill is-rose', `CANARIES · ${MISSING}`), 'lab.sweep.canaries');
  const brkClass = tip(domEl('span', 'lsw-pill is-amber', 'CLASS-C -> CLASS-A RATIONAL'), 'lab.sweep.epistemic');
  breakers.append(brkFp64, brkSpdx, brkCanary, brkClass);

  const replayBar = tip(domEl('div', 'lsw-replay'), 'lab.sweep.replay');
  const btnMode = domEl('button', 'btn btn-xs', 'MODE: LIVE');
  btnMode.type = 'button';
  const btnPlay = domEl('button', 'btn btn-xs', 'REPLAY');
  btnPlay.type = 'button';
  const replaySlider = document.createElement('input');
  replaySlider.type = 'range';
  replaySlider.className = 'lsw-slider';
  replaySlider.min = '0';
  replaySlider.max = '0';
  replaySlider.value = '0';
  replaySlider.setAttribute('aria-label', 'Time-lapse sweep replay scrubber');
  const replayLbl = domEl('span', 'lsw-replay-label', `FRAME ${MISSING}`);
  replayBar.append(btnMode, btnPlay, replaySlider, replayLbl);
  rail.append(breakers, replayBar);

  const noticeEl = tip(
    domEl(
      'div',
      'lsw-notice',
      'EPISTEMIC BOUNDARY: Off-kernel GPU empirical compute. Rational ArbBall, LDL^T, and Poisson CL_s witness digests are emitted live alongside every completed step for independent Lean 4 / nanoda_lib verification.'
    ),
    'lab.sweep.epistemic'
  );
  hero.append(heroTop, poolGrid, rail, noticeEl);

  // =========================================================================
  // INSTRUMENT 1: C2-FULL SPINNING KERR MANIFOLD & MALMQUIST REWEIGHTING
  // =========================================================================
  const inst1 = domEl('section', 'lsw-inst');
  inst1.setAttribute('aria-label', 'Instrument 1: Spinning Kerr Horizon Manifold and Malmquist Reweighting');
  const inst1Hdr = domEl('div', 'lsw-inst-hdr');
  const inst1HL = domEl('div', 'lsw-inst-hleft');
  const c2PhaseEl = domEl('div', 'lsw-inst-sub', MISSING);
  inst1HL.append(
    tip(domEl('div', 'lsw-inst-title', 'INSTRUMENT 1 · C2-FULL SPINNING KERR MANIFOLD & MALMQUIST REWEIGHTING (U1 FP64)'), 'lab.sweep.c2_kerr'),
    c2PhaseEl
  );
  const inst1HR = domEl('div', 'lsw-inst-hright');
  const c2StatusPill = domEl('span', 'lsw-pill is-live', `C2 · ${MISSING}`);
  const c2LeanBtn = domEl('button', 'btn btn-xs', 'KerrAreaSpinBridge.lean');
  c2LeanBtn.type = 'button';
  c2LeanBtn.dataset.leanMod = 'PhysProof.Holography.KerrAreaSpinBridge';
  c2LeanBtn.addEventListener('click', () => onOpenSource?.('PhysProof.Holography.KerrAreaSpinBridge'));
  inst1HR.append(c2StatusPill, c2LeanBtn);
  inst1Hdr.append(inst1HL, inst1HR);

  const c2Kpis = domEl('div', 'lsw-mini-kpis');
  const c2KpiEv = domEl('span', 'lsw-mini-v is-emerald', MISSING);
  const c2KpiSavi = domEl('span', 'lsw-mini-v is-cyan', MISSING);
  const c2KpiSchw = domEl('span', 'lsw-mini-v is-amber', MISSING);
  const c2KpiO4b = domEl('span', 'lsw-mini-v', MISSING);
  for (const [k, vEl] of [
    ['O4 EVENTS REWEIGHTED', c2KpiEv],
    ['SAVI LOG10(E_N) WEALTH', c2KpiSavi],
    ['MEAN SCHW. PROXY BIAS', c2KpiSchw],
    ['ZENODO O4B QUANTILE', c2KpiO4b],
  ]) {
    const c = domEl('div', 'lsw-mini-kpi');
    c.append(domEl('span', 'lsw-mini-k', k), vEl);
    c2Kpis.appendChild(c);
  }

  const c2Dual = domEl('div', 'lsw-dual');
  const c2BoxL = domEl('div', 'lsw-chart-box');
  const c2MetaL = domEl('span', 'lsw-chart-meta', 'Ghost cyan = raw -> Neon arrow = Malmquist 1/P_det');
  c2BoxL.append(
    (() => {
      const h = domEl('div', 'lsw-chart-hdr');
      h.append(tip(domEl('span', 'lsw-chart-title', 'KERR PHASE PLANE (M_F vs CHI_F) & ISO-AREA CONTOURS'), 'lab.sweep.c2_kerr'), c2MetaL);
      return h;
    })()
  );
  const kerrWrap = domEl('div', 'lsw-canvas-wrap is-tall');
  const kerrCanvas = document.createElement('canvas');
  kerrCanvas.className = 'lsw-canvas';
  kerrWrap.appendChild(kerrCanvas);
  const c2Readout = domEl('div', 'lsw-readout', 'Hover any O4 event in the Kerr phase plane to inspect raw -> Malmquist 1/P_det reweighting and exact rational ArbBall witness.');
  c2BoxL.append(kerrWrap, c2Readout);

  const c2BoxR = domEl('div', 'lsw-chart-box');
  const c2MetaR = domEl('span', 'lsw-chart-meta', 'Top: GW250114 t0 plateau | Bottom: Population SAVI log10(E_n)');
  c2BoxR.append(
    (() => {
      const h = domEl('div', 'lsw-chart-hdr');
      h.append(tip(domEl('span', 'lsw-chart-title', 'POST-TRANSIENT t0 RIBBON & HAWKING SAVI WEALTH'), 'lab.sweep.c2_savi'), c2MetaR);
      return h;
    })()
  );
  const t0Wrap = domEl('div', 'lsw-canvas-wrap is-tall');
  const t0SaviCanvas = document.createElement('canvas');
  t0SaviCanvas.className = 'lsw-canvas';
  t0Wrap.appendChild(t0SaviCanvas);
  const c2RightNote = domEl('div', 'lsw-readout', 'Disjoint window guard strictly active: full-IMR posteriors quarantined; Schwarzschild M^2 proxy error tracked per event.');
  c2BoxR.append(t0Wrap, c2RightNote);
  c2Dual.append(c2BoxL, c2BoxR);
  inst1.append(inst1Hdr, c2Kpis, c2Dual);

  // =========================================================================
  // INSTRUMENT 2: C4-FULL FP64 BLACKJAX NSS & INTERACTIVE dM_zp EXPLORER
  // =========================================================================
  const inst2 = domEl('section', 'lsw-inst');
  inst2.setAttribute('aria-label', 'Instrument 2: Bayesian Nested Sampling Compression Funnel and dM_zp Cosmology Explorer');
  const inst2Hdr = domEl('div', 'lsw-inst-hdr');
  const inst2HL = domEl('div', 'lsw-inst-hleft');
  const c4PhaseEl = domEl('div', 'lsw-inst-sub', MISSING);
  inst2HL.append(
    tip(domEl('div', 'lsw-inst-title', 'INSTRUMENT 2 · C4-FULL FP64 NESTED SAMPLING & INTERACTIVE dM_zp ELLIPSOIDS (U1 FP64)'), 'lab.sweep.c4_nss'),
    c4PhaseEl
  );
  const inst2HR = domEl('div', 'lsw-inst-hright');
  const c4StatusPill = domEl('span', 'lsw-pill is-amber', `C4 · ${MISSING}`);
  const c4LeanBtn = domEl('button', 'btn btn-xs', 'CosmologyLDLCert.lean');
  c4LeanBtn.type = 'button';
  c4LeanBtn.dataset.leanMod = 'PhysProof.Validation.RawData.CosmologyLDLCert';
  c4LeanBtn.addEventListener('click', () => onOpenSource?.('PhysProof.Validation.RawData.CosmologyLDLCert'));
  inst2HR.append(c4StatusPill, c4LeanBtn);
  inst2Hdr.append(inst2HL, inst2HR);

  const c4Kpis = domEl('div', 'lsw-mini-kpis');
  const c4KpiMod = domEl('span', 'lsw-mini-v is-amber', MISSING);
  const c4KpiFp64 = domEl('span', 'lsw-mini-v is-cyan', MISSING);
  const c4KpiStar = domEl('span', 'lsw-mini-v is-emerald', MISSING);
  const c4KpiLdl = domEl('span', 'lsw-mini-v', MISSING);
  for (const [k, vEl] of [
    ['FP64 MODELS CONVERGED', c4KpiMod],
    ['FP64 vs FP32 ACCURACY', c4KpiFp64],
    ['BREAK-EVEN dM_zp*', c4KpiStar],
    ['EXACT RATIONAL LDL^T', c4KpiLdl],
  ]) {
    const c = domEl('div', 'lsw-mini-kpi');
    c.append(domEl('span', 'lsw-mini-k', k), vEl);
    c4Kpis.appendChild(c);
  }

  const c4Dual = domEl('div', 'lsw-dual');
  const c4BoxL = domEl('div', 'lsw-chart-box');
  const c4MetaL = domEl('span', 'lsw-chart-meta', 'Top: Skilling typical-set pulse L*dX | Bottom: Bayes-Factor race dlnZ');
  c4BoxL.append(
    (() => {
      const h = domEl('div', 'lsw-chart-hdr');
      h.append(tip(domEl('span', 'lsw-chart-title', 'BLACKJAX NSS COMPRESSION FUNNEL & MODEL RACE'), 'lab.sweep.c4_nss'), c4MetaL);
      return h;
    })()
  );
  const nssWrap = domEl('div', 'lsw-canvas-wrap is-tall');
  const nssRaceCanvas = document.createElement('canvas');
  nssRaceCanvas.className = 'lsw-canvas';
  nssWrap.appendChild(nssRaceCanvas);
  const c4LeftNote = domEl('div', 'lsw-readout', 'Tracks shrinking prior volume -ln(X_i), typical-set weight pulse, running ln(Z), Bayesian dimensionality d_G, and Split R-hat.');
  c4BoxL.append(nssWrap, c4LeftNote);

  const c4BoxR = domEl('div', 'lsw-chart-box');
  const c4MetaR = domEl('span', 'lsw-chart-meta', 'Drag slider to shift Efstathiou low-z photometric zero point live');
  c4BoxR.append(
    (() => {
      const h = domEl('div', 'lsw-chart-hdr');
      h.append(tip(domEl('span', 'lsw-chart-title', 'INTERACTIVE (w0, wa) TENSION ELLIPSOIDS & dM_zp SCRUBBER'), 'lab.sweep.c4_dmzp'), c4MetaR);
      return h;
    })()
  );
  const dmCtrlBar = domEl('div', 'lsw-ctrl-bar');
  const dmGrp = domEl('div', 'lsw-ctrl-grp');
  const dmLbl = domEl('span', 'lsw-ctrl-lbl', 'dM_zp = +0.000 mag');
  const dmSlider = document.createElement('input');
  dmSlider.type = 'range';
  dmSlider.className = 'lsw-slider is-amber';
  dmSlider.min = '-0.080';
  dmSlider.max = '0.080';
  dmSlider.step = '0.002';
  dmSlider.value = '0.000';
  dmSlider.setAttribute('aria-label', 'Efstathiou low-z photometric zero-point shift dM_zp');
  const dmReset = domEl('button', 'btn btn-xs', '0.000');
  dmReset.type = 'button';
  const dmEfst = domEl('button', 'btn btn-xs', '-0.036 (Efstathiou)');
  dmEfst.type = 'button';
  dmGrp.append(dmLbl, dmSlider);
  const dmBtns = domEl('div', 'lsw-ctrl-grp');
  dmBtns.append(dmReset, dmEfst);
  dmCtrlBar.append(dmGrp, dmBtns);

  const ellWrap = domEl('div', 'lsw-canvas-wrap');
  const ellipsoidCanvas = document.createElement('canvas');
  ellipsoidCanvas.className = 'lsw-canvas';
  ellWrap.appendChild(ellipsoidCanvas);
  const c4RightReadout = domEl('div', 'lsw-readout', `d^2(LCDM) = ${MISSING} | 2-dof p-value = ${MISSING}`);
  c4BoxR.append(dmCtrlBar, ellWrap, c4RightReadout);
  c4Dual.append(c4BoxL, c4BoxR);
  inst2.append(inst2Hdr, c4Kpis, c4Dual);

  // =========================================================================
  // INSTRUMENT 3: C3a-FULL CERN CMS 94.15M DIMUON CRYSTALLIZER & CL_s FRONTIER
  // =========================================================================
  const inst3 = domEl('section', 'lsw-inst');
  inst3.setAttribute('aria-label', 'Instrument 3: CERN CMS Dimuon Resonance Crystallizer and Profile-Likelihood CL_s Frontier');
  const inst3Hdr = domEl('div', 'lsw-inst-hdr');
  const inst3HL = domEl('div', 'lsw-inst-hleft');
  const c3PhaseEl = domEl('div', 'lsw-inst-sub', MISSING);
  inst3HL.append(
    tip(domEl('div', 'lsw-inst-title', 'INSTRUMENT 3 · C3a-FULL CERN CMS DIMUON CRYSTALLIZER & 2D CL_s FRONTIER (U2 GPU)'), 'lab.sweep.c3a_spec'),
    c3PhaseEl
  );
  const inst3HR = domEl('div', 'lsw-inst-hright');
  const c3StatusPill = domEl('span', 'lsw-pill is-violet', `C3a · ${MISSING}`);
  const c3HoldPill = tip(domEl('span', 'lsw-pill is-rose', `u1_lmu_ltau · ${MISSING}`), 'lab.sweep.c3a_cls');
  const c3LeanBtn = domEl('button', 'btn btn-xs', 'DimuonGrossVitells.lean');
  c3LeanBtn.type = 'button';
  c3LeanBtn.dataset.leanMod = 'PhysProof.Validation.RawData.DimuonGrossVitells';
  c3LeanBtn.addEventListener('click', () => onOpenSource?.('PhysProof.Validation.RawData.DimuonGrossVitells'));
  inst3HR.append(c3StatusPill, c3HoldPill, c3LeanBtn);
  inst3Hdr.append(inst3HL, inst3HR);

  const c3Kpis = domEl('div', 'lsw-mini-kpis');
  const c3KpiFiles = domEl('span', 'lsw-mini-v is-violet', MISSING);
  const c3KpiPairs = domEl('span', 'lsw-mini-v is-cyan', MISSING);
  const c3KpiMc = domEl('span', 'lsw-mini-v is-emerald', MISSING);
  const c3KpiPglob = domEl('span', 'lsw-mini-v is-amber', MISSING);
  for (const [k, vEl] of [
    ['ROOT FILES STREAMED', c3KpiFiles],
    ['OPPOSITE-SIGN DIMUONS', c3KpiPairs],
    ['GPU MC LEE TRIALS', c3KpiMc],
    ['GROSS-VITELLS GLOBAL', c3KpiPglob],
  ]) {
    const c = domEl('div', 'lsw-mini-kpi');
    c.append(domEl('span', 'lsw-mini-k', k), vEl);
    c3Kpis.appendChild(c);
  }

  const c3Dual = domEl('div', 'lsw-dual');
  const c3BoxL = domEl('div', 'lsw-chart-box');
  const c3MetaL = domEl('span', 'lsw-chart-meta', '2 GeV -> 3 TeV log-log spectrum · J/psi, psi(2S), Upsilon, Z0');
  c3BoxL.append(
    (() => {
      const h = domEl('div', 'lsw-chart-hdr');
      h.append(tip(domEl('span', 'lsw-chart-title', 'LIVE DIMUON INVARIANT-MASS SPECTROGRAM'), 'lab.sweep.c3a_spec'), c3MetaL);
      return h;
    })()
  );
  const dimWrap = domEl('div', 'lsw-canvas-wrap is-tall');
  const dimuonCanvas = document.createElement('canvas');
  dimuonCanvas.className = 'lsw-canvas';
  dimWrap.appendChild(dimuonCanvas);
  const c3LeftReadout = domEl('div', 'lsw-readout', 'Hover across 2 GeV -> 3 TeV to inspect observed dimuon bin counts vs Drell-Yan continuum fit.');
  c3BoxL.append(dimWrap, c3LeftReadout);

  const c3BoxR = domEl('div', 'lsw-chart-box');
  const c3MetaR = domEl('span', 'lsw-chart-meta', 'Top: u1_b_minus_l 95% CL_s frontier | Bottom: Empirical MC vs Gross-Vitells');
  c3BoxR.append(
    (() => {
      const h = domEl('div', 'lsw-chart-hdr');
      h.append(tip(domEl('span', 'lsw-chart-title', '2D CL_s EXCLUSION FRONTIER & GPU MC LEE CALIBRATION'), 'lab.sweep.c3a_cls'), c3MetaR);
      return h;
    })()
  );
  const clsWrap = domEl('div', 'lsw-canvas-wrap is-tall');
  const clsLeeCanvas = document.createElement('canvas');
  clsLeeCanvas.className = 'lsw-canvas';
  clsWrap.appendChild(clsLeeCanvas);
  const c3RightReadout = domEl('div', 'lsw-readout', 'Off-kernel Drell-Yan CL_s swept across a dense M_Z\' grid, and the look-elsewhere tail of the Monte Carlo trials against the Gross-Vitells bound.');
  c3BoxR.append(clsWrap, c3RightReadout);
  c3Dual.append(c3BoxL, c3BoxR);

  // Wave 3 BREAK THE PHYSICS Toggle Bar — Instrument 3 (Linear Gaussian Score vs Exact Poisson LLR)
  const c3BtpBar = domEl('div', 'lsw-btp-bar is-hardened');
  const c3BtpLeft = domEl('div', 'lsw-btp-grp');
  const c3BtpKicker = domEl('span', 'lsw-btp-kicker', 'BREAK THE PHYSICS · CATCH #1');
  const c3BtpHard = domEl('button', 'btn btn-xs lsw-btp-btn is-hardened', 'HARDENED: EXACT POISSON LLR');
  c3BtpHard.type = 'button';
  const c3BtpShort = domEl('button', 'btn btn-xs lsw-btp-btn', 'BREAK: LINEAR GAUSSIAN SCORE');
  c3BtpShort.type = 'button';
  c3BtpLeft.append(c3BtpKicker, c3BtpHard, c3BtpShort);
  const c3BtpBadge = domEl('span', 'lsw-pill is-live', MISSING);
  c3BtpBar.append(c3BtpLeft, c3BtpBadge);

  inst3.append(inst3Hdr, c3BtpBar, c3Kpis, c3Dual);

  // =========================================================================
  // INSTRUMENT 4: EXHAUSTIVE 12D/16D NEURAL CLF-CBF & alpha,beta-CROWN BaB (U3 GPU)
  // =========================================================================
  const instCtrl = domEl('section', 'lsw-inst');
  instCtrl.setAttribute('aria-label', 'Instrument 4: Exhaustive 12D and 16D Neural CLF-CBF and CROWN Branch-and-Bound GPU Verification');
  const instCtrlHdr = domEl('div', 'lsw-inst-hdr');
  const instCtrlHL = domEl('div', 'lsw-inst-hleft');
  const ctrlPhaseEl = domEl('div', 'lsw-inst-sub', MISSING);
  instCtrlHL.append(
    tip(domEl('div', 'lsw-inst-title', 'INSTRUMENT 4 · CTRL-12D/16D EXHAUSTIVE CROWN BaB & PGD-CEGIS (U3 GPU)'), 'lab.sweep.ctrl_bab'),
    ctrlPhaseEl
  );
  const instCtrlHR = domEl('div', 'lsw-inst-hright');
  const ctrlStatusPill = domEl('span', 'lsw-pill is-cyan', `CTRL · ${MISSING}`);
  const ctrlKernelPill = tip(domEl('span', 'lsw-pill is-amber', `KERNEL AUTH = ${MISSING}`), 'lab.sweep.epistemic');
  const ctrlLeanBtn = domEl('button', 'btn btn-xs', 'Wave3UnstableCtrlCert.lean');
  ctrlLeanBtn.type = 'button';
  ctrlLeanBtn.dataset.leanMod = 'PhysProof.Targets.NeuralControl.KernelReplay.Wave3UnstableCtrlCert';
  ctrlLeanBtn.addEventListener('click', () => onOpenSource?.(ctrlLeanBtn.dataset.leanMod));
  const ctrlWasmBtn = domEl('button', 'btn btn-xs lsw-wasm-btn', 'VERIFY IN WASM (#126)');
  ctrlWasmBtn.type = 'button';
  ctrlWasmBtn.dataset.verifyKey = 'wave3_unstable_ctrl_cic0';
  ctrlWasmBtn.addEventListener('click', () => onVerifyProof?.('wave3_unstable_ctrl_cic0'));
  instCtrlHR.append(ctrlStatusPill, ctrlKernelPill, ctrlWasmBtn, ctrlLeanBtn);
  instCtrlHdr.append(instCtrlHL, instCtrlHR);

  // Wave 3 BREAK THE PHYSICS Toggle Bar + Plant Selector — Instrument 4 (Naive IBP vs Back-Substituting CROWN)
  const ctrlBtpBar = domEl('div', 'lsw-btp-bar is-hardened');
  const ctrlBtpLeft = domEl('div', 'lsw-btp-grp');
  const ctrlBtpKicker = domEl('span', 'lsw-btp-kicker', 'BREAK THE PHYSICS · CATCH #2');
  const ctrlBtpHard = domEl('button', 'btn btn-xs lsw-btp-btn is-hardened', 'HARDENED: BACK-SUBSTITUTING CROWN');
  ctrlBtpHard.type = 'button';
  const ctrlBtpShort = domEl('button', 'btn btn-xs lsw-btp-btn', 'BREAK: NAIVE IBP');
  ctrlBtpShort.type = 'button';
  ctrlBtpLeft.append(ctrlBtpKicker, ctrlBtpHard, ctrlBtpShort);

  const ctrlSysGrp = domEl('div', 'lsw-btp-grp');
  const ctrlSysBtns = {};
  for (const [sid, slbl] of [
    ['quadrotor3d12d', '12D QUAD'],
    ['maglev3d16d', '16D MAGLEV'],
    ['orbital20d', '20D ORBITAL'],
  ]) {
    const sb = domEl('button', sid === 'quadrotor3d12d' ? 'btn btn-xs lsw-sys-btn is-active' : 'btn btn-xs lsw-sys-btn', slbl);
    sb.type = 'button';
    ctrlSysBtns[sid] = sb;
    ctrlSysGrp.appendChild(sb);
  }
  const ctrlClearDropsBtn = domEl('button', 'btn btn-xs', 'CLEAR DROPS');
  ctrlClearDropsBtn.type = 'button';
  ctrlSysGrp.appendChild(ctrlClearDropsBtn);
  ctrlBtpBar.append(ctrlBtpLeft, ctrlSysGrp);

  const ctrlKpis = domEl('div', 'lsw-mini-kpis');
  const ctrlKpiLeaves = domEl('span', 'lsw-mini-v is-emerald', MISSING);
  const ctrlKpiCov = domEl('span', 'lsw-mini-v is-cyan', MISSING);
  const ctrlKpiRound = domEl('span', 'lsw-mini-v is-amber', MISSING);
  const ctrlKpiMut = domEl('span', 'lsw-mini-v is-rose', MISSING);
  for (const [k, vEl] of [
    ['EXACT Q4.11 BaB LEAVES', ctrlKpiLeaves],
    ['CERTIFIED SAFE COVERAGE', ctrlKpiCov],
    ['GPU PGD-CEGIS STEPS', ctrlKpiRound],
    ['FORGERY MUTANT GUARD', ctrlKpiMut],
  ]) {
    const c = domEl('div', 'lsw-mini-kpi');
    c.append(domEl('span', 'lsw-mini-k', k), vEl);
    ctrlKpis.appendChild(c);
  }

  const ctrlDual = domEl('div', 'lsw-dual');
  const ctrlBoxL = domEl('div', 'lsw-chart-box');
  const ctrlMetaL = domEl('span', 'lsw-chart-meta', 'CLICK TO DROP (q0, v0): Crimson u=0 diverges vs Emerald Q4.11 stabilizes');
  ctrlBoxL.append(
    (() => {
      const h = domEl('div', 'lsw-chart-hdr');
      h.append(tip(domEl('span', 'lsw-chart-title', 'INTERACTIVE (q0, v0) CROWN MOSAIC & LIVE Q4.11 TRAJECTORIES'), 'lab.sweep.ctrl_bab'), ctrlMetaL);
      return h;
    })()
  );
  const babWrap = domEl('div', 'lsw-canvas-wrap is-tall');
  const babCanvas = document.createElement('canvas');
  babCanvas.className = 'lsw-canvas is-crosshair';
  babWrap.appendChild(babCanvas);
  const ctrlLeftReadout = domEl('div', 'lsw-readout', 'Live 2D phase slice of GPU alpha,beta-CROWN BaB tree splitting unverified frontier cells down to exact Q4.11 integer replay bounds.');
  ctrlBoxL.append(babWrap, ctrlLeftReadout);

  const ctrlBoxR = domEl('div', 'lsw-chart-box');
  const ctrlMetaR = domEl('span', 'lsw-chart-meta', 'Top: PGD-CEGIS contraction & CBF invariance | Bottom: Certified coverage %');
  ctrlBoxR.append(
    (() => {
      const h = domEl('div', 'lsw-chart-hdr');
      h.append(tip(domEl('span', 'lsw-chart-title', 'PGD-CEGIS CONTRACTION & FRONTIER BURN-DOWN'), 'lab.sweep.ctrl_cegis'), ctrlMetaR);
      return h;
    })()
  );
  const cegisWrap = domEl('div', 'lsw-canvas-wrap is-tall');
  const cegisCanvas = document.createElement('canvas');
  cegisCanvas.className = 'lsw-canvas';
  cegisWrap.appendChild(cegisCanvas);
  const ctrlRightReadout = domEl('div', 'lsw-readout', 'Tracks GPU adversarial counterexample mining and certified Q4.11 leaf growth across 12D Quadrotor & 16D MagLev.');
  ctrlBoxR.append(cegisWrap, ctrlRightReadout);
  ctrlDual.append(ctrlBoxL, ctrlBoxR);
  instCtrl.append(instCtrlHdr, ctrlBtpBar, ctrlKpis, ctrlDual);

  // =========================================================================
  // INSTRUMENT 5: DR-20261221-F596 KOLMOGOROV-MDL & THERMODYNAMIC PARETO (U1 GPU)
  // =========================================================================
  const instMdl = domEl('section', 'lsw-inst');
  instMdl.setAttribute('aria-label', 'Instrument 5: DR-20261221-F596 Looped Universal Transformer Thermodynamic-MDL Pareto and Kraft SAVI Stress-Test');
  const instMdlHdr = domEl('div', 'lsw-inst-hdr');
  const instMdlHL = domEl('div', 'lsw-inst-hleft');
  const mdlPhaseEl = domEl('div', 'lsw-inst-sub', MISSING);
  instMdlHL.append(
    tip(domEl('div', 'lsw-inst-title', 'INSTRUMENT 5 · MDL-596 THERMODYNAMIC-MDL PARETO & KRAFT SAVI STRESS-TEST (U1 GPU)'), 'lab.sweep.mdl_pareto'),
    mdlPhaseEl
  );
  const instMdlHR = domEl('div', 'lsw-inst-hright');
  const mdlStatusPill = domEl('span', 'lsw-pill is-amber', `MDL-596 · ${MISSING}`);
  const mdlLeanBtn = domEl('button', 'btn btn-xs', 'E4DischargeCore.lean');
  mdlLeanBtn.type = 'button';
  mdlLeanBtn.dataset.leanMod = 'PhysProof.Validation.RawData.E4DischargeCore';
  mdlLeanBtn.addEventListener('click', () => onOpenSource?.('PhysProof.Validation.RawData.E4DischargeCore'));
  instMdlHR.append(mdlStatusPill, mdlLeanBtn);
  instMdlHdr.append(instMdlHL, instMdlHR);

  const mdlKpis = domEl('div', 'lsw-mini-kpis');
  const mdlKpiGrid = domEl('span', 'lsw-mini-v is-amber', MISSING);
  const mdlKpiCollapse = domEl('span', 'lsw-mini-v is-rose', MISSING);
  const mdlKpiUz = domEl('span', 'lsw-mini-v is-cyan', MISSING);
  const mdlKpiNull = domEl('span', 'lsw-mini-v is-emerald', MISSING);
  for (const [k, vEl] of [
    ['UT (R_t, R_s) MODELS TRAINED', mdlKpiGrid],
    ['VARIATIONAL KL COLLAPSE', mdlKpiCollapse],
    ['UNIT-CHART U_Z^-1 BOOST', mdlKpiUz],
    ['GPU NULL CALIBRATION TRIALS', mdlKpiNull],
  ]) {
    const c = domEl('div', 'lsw-mini-kpi');
    c.append(domEl('span', 'lsw-mini-k', k), vEl);
    mdlKpis.appendChild(c);
  }

  const mdlDual = domEl('div', 'lsw-dual');
  const mdlBoxL = domEl('div', 'lsw-chart-box');
  const mdlMetaL = domEl('span', 'lsw-chart-meta', 'X: log10 3-channel dissipation | Y: MDL bits/sample | Star = Pareto opt');
  mdlBoxL.append(
    (() => {
      const h = domEl('div', 'lsw-chart-hdr');
      h.append(tip(domEl('span', 'lsw-chart-title', 'THERMODYNAMIC-MDL PARETO FRONTIER (LOOPED UT vs .bdag)'), 'lab.sweep.mdl_pareto'), mdlMetaL);
      return h;
    })()
  );
  const paretoWrap = domEl('div', 'lsw-canvas-wrap is-tall');
  const paretoCanvas = document.createElement('canvas');
  paretoCanvas.className = 'lsw-canvas';
  paretoWrap.appendChild(paretoCanvas);
  const mdlLeftReadout = domEl('div', 'lsw-readout', 'Tests DR-20261221-F596 live on GPU: plots Landauer + Wasserstein-2 + retention dissipation against achieved MDL compression.');
  mdlBoxL.append(paretoWrap, mdlLeftReadout);

  const mdlBoxR = domEl('div', 'lsw-chart-box');
  const mdlMetaR = domEl('span', 'lsw-chart-meta', 'Top: Type-I error vs Ville alpha=0.05 | Bottom: SAVI log10(E_n) race');
  mdlBoxR.append(
    (() => {
      const h = domEl('div', 'lsw-chart-hdr');
      h.append(tip(domEl('span', 'lsw-chart-title', 'NULL CALIBRATION (NON-KRAFT AST vs UNIT-CHART SAVI)'), 'lab.sweep.mdl_savi'), mdlMetaR);
      return h;
    })()
  );
  const mdlSaviWrap = domEl('div', 'lsw-canvas-wrap is-tall');
  const mdlSaviCanvas = document.createElement('canvas');
  mdlSaviCanvas.className = 'lsw-canvas';
  mdlSaviWrap.appendChild(mdlSaviCanvas);
  const mdlRightReadout = domEl('div', 'lsw-readout', 'Watches naive AST-depth non-Kraft scoring breach Ville Type-I error while prefix-free .bdag + UnitChart stays calibrated and boosts wealth by U_Z^-1.');
  mdlBoxR.append(mdlSaviWrap, mdlRightReadout);
  mdlDual.append(mdlBoxL, mdlBoxR);

  // Wave 3 BREAK THE PHYSICS Toggle Bar — Instrument 5 (Non-Kraft AST vs Prefix-Free .bdag + UnitChart)
  const mdlBtpBar = domEl('div', 'lsw-btp-bar is-hardened');
  const mdlBtpLeft = domEl('div', 'lsw-btp-grp');
  const mdlBtpKicker = domEl('span', 'lsw-btp-kicker', 'BREAK THE PHYSICS · CATCH #3');
  const mdlBtpHard = domEl('button', 'btn btn-xs lsw-btp-btn is-hardened', 'HARDENED: PREFIX-FREE .bdag + UnitChart');
  mdlBtpHard.type = 'button';
  const mdlBtpShort = domEl('button', 'btn btn-xs lsw-btp-btn', 'BREAK: NON-KRAFT AST DEPTH');
  mdlBtpShort.type = 'button';
  mdlBtpLeft.append(mdlBtpKicker, mdlBtpHard, mdlBtpShort);
  const mdlBtpBadge = domEl('span', 'lsw-pill is-live', MISSING);
  mdlBtpBar.append(mdlBtpLeft, mdlBtpBadge);

  instMdl.append(instMdlHdr, mdlBtpBar, mdlKpis, mdlDual);

  // =========================================================================
  // INSTRUMENT 6: APPEND-ONLY TELEMETRY LOG & LIVE MUTANT CANARY LEDGER
  // =========================================================================
  const inst4 = domEl('section', 'lsw-inst');
  inst4.setAttribute('aria-label', 'Live room=lab Telemetry Stream and Planted-Mutant Canary Ledger');
  const bottomGrid = domEl('div', 'lsw-bottom-grid');

  const feedBox = domEl('div', 'lsw-chart-box');
  const feedHdr = domEl('div', 'lsw-chart-hdr');
  const feedCountEl = domEl('span', 'lsw-chart-meta', MISSING);
  feedHdr.append(tip(domEl('span', 'lsw-chart-title', 'FOREVER APPEND-ONLY [SWEEP] STREAM (room=lab)'), 'lab.sweep.ws_status'), feedCountEl);
  const feedList = domEl('div', 'lsw-feed-list');
  feedBox.append(feedHdr, feedList);

  const canaryBox = domEl('div', 'lsw-chart-box');
  const canaryHdr = domEl('div', 'lsw-chart-hdr');
  const canaryCountEl = domEl('span', 'lsw-chart-meta', MISSING);
  canaryHdr.append(tip(domEl('span', 'lsw-chart-title', 'LIVE PLANTED-MUTANT CANARIES (SELF-AUDITING SCIENCE)'), 'lab.sweep.canaries'), canaryCountEl);
  const canaryList = domEl('div', 'lsw-canary-list');
  canaryBox.append(canaryHdr, canaryList);

  bottomGrid.append(feedBox, canaryBox);

  const linksBar = domEl('div', 'lsw-links');
  for (const [lbl, mod] of [
    ['KerrAreaSpinBridge', 'PhysProof.Holography.KerrAreaSpinBridge'],
    ['CosmologyLDLCert', 'PhysProof.Validation.RawData.CosmologyLDLCert'],
    ['DimuonGrossVitells', 'PhysProof.Validation.RawData.DimuonGrossVitells'],
    ['E4DischargeCore', 'PhysProof.Validation.RawData.E4DischargeCore'],
  ]) {
    const b = domEl('button', 'btn btn-xs', lbl);
    b.type = 'button';
    b.dataset.leanMod = mod;
    b.addEventListener('click', () => onOpenSource?.(mod));
    linksBar.appendChild(b);
  }
  const idxBtn = domEl('button', 'btn btn-xs', 'OPEN VALIDATION IN #INDEX');
  idxBtn.type = 'button';
  idxBtn.addEventListener('click', () => onOpenInIndex?.('PhysProof.Validation.RawData'));
  const jsonA = domEl('a', 'btn btn-xs', '/LAB-SWEEP.JSON');
  jsonA.href = '/lab-sweep.json';
  jsonA.target = '_blank';
  jsonA.rel = 'noopener';
  const sseA = domEl('a', 'btn btn-xs', 'room=lab SSE');
  sseA.href = '/?log=live&room=lab&format=sse';
  sseA.target = '_blank';
  sseA.rel = 'noopener';
  linksBar.append(idxBtn, jsonA, sseA);

  inst4.append(bottomGrid, linksBar);
  rootEl.append(hero, inst1, inst2, inst3, instCtrl, instMdl, inst4);

  // =========================================================================
  // RENDERING HELPERS FOR ALL 6 SCIENTIFIC CANVASES
  // =========================================================================
  function getEffectiveSlice() {
    const doc = state.doc;
    if (!doc) return null;
    const frames = Array.isArray(doc.frames) ? doc.frames : [];
    const total = frames.length;
    const ratio =
      state.mode === 'replay' && total > 1
        ? Math.max(0.05, Math.min(1, (state.replayIdx + 1) / total))
        : 1.0;

    const c2All = Array.isArray(doc.c2?.events) ? doc.c2.events : [];
    const c2Take = state.mode === 'replay' ? Math.max(1, Math.ceil(c2All.length * ratio)) : c2All.length;
    const c2Events = c2All.slice(0, c2Take);

    const saviAll = Array.isArray(doc.c2?.savi_trajectory) ? doc.c2.savi_trajectory : [];
    const saviTake = state.mode === 'replay' ? Math.max(1, Math.ceil(saviAll.length * ratio)) : saviAll.length;

    const nssAll = Array.isArray(doc.c4?.nss_trace) ? doc.c4.nss_trace : [];
    const nssTake = state.mode === 'replay' ? Math.max(1, Math.ceil(nssAll.length * ratio)) : nssAll.length;

    return {
      doc,
      ratio,
      c2Events,
      saviTraj: saviAll.slice(0, saviTake),
      nssTrace: nssAll.slice(0, nssTake),
    };
  }

  function drawMissing(ctx, text, x, y) {
    ctx.fillStyle = '#8b9eb5';
    ctx.font = '11px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText(text, x, y);
  }

  function drawKerrManifold(slice) {
    const p = prepCanvas(kerrCanvas);
    if (!p || !slice) return;
    const { ctx, w, h } = p;
    const padL = 48, padR = 16, padT = 16, padB = 34;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const mMin = 10, mMax = 140;
    const chiMin = 0.0, chiMax = 1.05;
    const toX = (m) => padL + ((m - mMin) / (mMax - mMin)) * pw;
    const toY = (c) => padT + ph - ((c - chiMin) / (chiMax - chiMin)) * ph;

    drawGrid(ctx, padL, padT, pw, ph, 6, 5);

    // Forbidden extremal Kerr wall |chi| >= 1.0
    const yExt = toY(1.0);
    ctx.fillStyle = 'rgba(255, 59, 92, 0.14)';
    ctx.fillRect(padL, padT, pw, Math.max(0, yExt - padT));
    ctx.strokeStyle = '#ff3b5c';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, yExt);
    ctx.lineTo(padL + pw, yExt);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ff6b85';
    ctx.font = '10px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText('EXTREMAL KERR HORIZON WALL |chi_f| = 1', padL + 6, Math.max(padT + 10, yExt - 4));

    // Analytical iso-area contours A_Kerr(M, chi) = const
    const contours = [
      { a: 1e5, lbl: '1e5 km^2' },
      { a: 2.5e5, lbl: '2.5e5' },
      { a: 5e5, lbl: '5e5' },
      { a: 1e6, lbl: '1e6' },
      { a: 2e6, lbl: '2e6 km^2' },
    ];
    for (const c of contours) {
      ctx.save();
      ctx.strokeStyle = '#193247';
      ctx.lineWidth = 1;
      ctx.beginPath();
      let started = false;
      let lblPt = null;
      for (let chi = 0; chi <= 0.999; chi += 0.02) {
        const denom = 8 * Math.PI * KERR_RG_KM * KERR_RG_KM * (1 + Math.sqrt(Math.max(0, 1 - chi * chi)));
        const m = Math.sqrt(c.a / denom);
        if (m >= mMin && m <= mMax) {
          const x = toX(m);
          const y = toY(chi);
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
          if (Math.abs(chi - 0.18) < 0.025) lblPt = { x, y };
        }
      }
      ctx.stroke();
      if (lblPt) {
        ctx.fillStyle = '#3c688c';
        ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
        ctx.fillText(c.lbl, lblPt.x + 3, lblPt.y - 3);
      }
      ctx.restore();
    }

    // Plot each O4 event: ghost cyan raw -> Malmquist 1/P_det arrow -> neon emerald/amber reweighted
    state.c2PointsScreen = [];
    for (const ev of slice.c2Events) {
      if (!has(ev.m_rew, ev.chi_rew)) continue;
      const x2 = toX(Math.max(mMin, Math.min(mMax, ev.m_rew)));
      const y2 = toY(Math.max(chiMin, Math.min(0.995, ev.chi_rew)));
      const isHot = state.hoveredC2Id === ev.id;

      if (has(ev.m_raw, ev.chi_raw)) {
        const x1 = toX(Math.max(mMin, Math.min(mMax, ev.m_raw)));
        const y1 = toY(Math.max(chiMin, Math.min(0.995, ev.chi_raw)));
        // Ghost raw point
        ctx.fillStyle = 'rgba(0, 240, 255, 0.35)';
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x1, y1, isHot ? 4.5 : 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Malmquist shift vector
        drawArrow(ctx, x1, y1, x2, y2, isHot ? '#ffb800' : 'rgba(255, 184, 0, 0.72)');
      }

      // Reweighted final point: green if the horizon area grew, red if it shrank, grey if the file does not say
      const size = has(ev.snr) ? 2.5 + Math.log10(Math.max(5, ev.snr)) * 2.1 : 0;
      const r = isHot ? 6 : Math.max(3.6, Math.min(6.5, size));
      ctx.fillStyle = !has(ev.delta_a_km2) ? '#8b9eb5' : ev.delta_a_km2 >= 0 ? '#00ff94' : '#ff3b5c';
      ctx.beginPath();
      ctx.arc(x2, y2, r, 0, Math.PI * 2);
      ctx.fill();
      if (isHot || ev.id === 'GW250114_082203') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = '#e8f7ff';
        ctx.font = '9.5px "Google Sans Code", ui-monospace, monospace';
        ctx.fillText(String(ev.id).slice(0, 12), Math.min(padL + pw - 78, x2 + 8), Math.max(padT + 22, y2 - 5));
      }
      state.c2PointsScreen.push({ x: x2, y: y2, ev });
    }

    // Axes labels
    ctx.fillStyle = '#7e93ad';
    ctx.font = '10px "Google Sans Code", ui-monospace, monospace';
    for (let m = 20; m <= 140; m += 20) {
      const x = toX(m);
      ctx.fillText(`${m}`, x - 8, padT + ph + 14);
    }
    ctx.fillText('SOURCE-FRAME REMNANT MASS M_f (M_sun)', padL + pw * 0.25, h - 5);
    for (let c = 0; c <= 1.001; c += 0.25) {
      ctx.fillText(c.toFixed(2), 8, toY(c) + 3);
    }
  }

  function drawT0AndSavi(slice) {
    const p = prepCanvas(t0SaviCanvas);
    if (!p || !slice) return;
    const { ctx, w, h } = p;
    const padL = 54, padR = 14, padT = 14, padB = 26, midGap = 24;
    const pw = w - padL - padR;
    const hTop = Math.floor((h - padT - padB - midGap) * 0.54);
    const hBot = h - padT - padB - midGap - hTop;
    const yBot0 = padT + hTop + midGap;

    // --- TOP: GW250114 t0-sweep plateau ---
    drawGrid(ctx, padL, padT, pw, hTop, 5, 4);
    const sweeps = (Array.isArray(slice.doc.c2?.t0_sweeps) ? slice.doc.c2.t0_sweeps : [])
      .filter((s) => has(s.t0_m, s.af_med, s.af_lo90, s.af_hi90));
    const aBench = slice.doc.c2?.a_init_bench_km2;
    const aMin = 150000, aMax = 580000;
    const toX1 = (t0) => padL + (Math.max(0, Math.min(21, t0)) / 21) * pw;
    const toY1 = (a) => padT + hTop - ((Math.max(aMin, Math.min(aMax, a)) - aMin) / (aMax - aMin)) * hTop;

    // A_init benchmark floor
    if (has(aBench)) {
      const yBench = toY1(aBench);
      ctx.strokeStyle = '#00ff94';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(padL, yBench);
      ctx.lineTo(padL + pw, yBench);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#00ff94';
      ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
      ctx.fillText(`A_init = ${fmtInt(aBench)} km^2`, padL + 6, yBench - 4);
    }
    if (!sweeps.length) drawMissing(ctx, `t0 SWEEP ${NOT_IN_FILE}`, padL + 14, padT + hTop * 0.4);

    for (const [mode, color, dx] of [
      ['220', '#00f0ff', -2],
      ['220+221', '#ffb800', 2],
    ]) {
      const pts = sweeps.filter((s) => s.mode === mode).sort((a, b) => a.t0_m - b.t0_m);
      if (!pts.length) continue;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      pts.forEach((pt, idx) => {
        const x = toX1(pt.t0_m) + dx;
        const y = toY1(pt.af_med);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      for (const pt of pts) {
        const x = toX1(pt.t0_m) + dx;
        const yM = toY1(pt.af_med);
        const yLo = toY1(pt.af_lo90);
        const yHi = toY1(pt.af_hi90);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, yLo);
        ctx.lineTo(x, yHi);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, yM, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#7e93ad';
    ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText('580k', 6, padT + 9);
    ctx.fillText('365k', 6, padT + hTop * 0.52);
    ctx.fillText('150k', 6, padT + hTop);
    ctx.fillStyle = '#00f0ff';
    ctx.fillText('(2,2,0)', padL + pw - 96, padT + 11);
    ctx.fillStyle = '#ffb800';
    ctx.fillText('(2,2,0)+(2,2,1)', padL + pw - 96, padT + 22);

    // --- BOTTOM: Running Population SAVI Wealth log10(E_n) ---
    drawGrid(ctx, padL, yBot0, pw, hBot, 5, 3);
    const traj = slice.saviTraj.filter((pt) => has(pt.log10_e));
    const maxN = Math.max(5, traj.length - 1);
    let maxE = 2.0;
    for (const pt of traj) {
      if (pt.log10_e > maxE) maxE = pt.log10_e;
    }
    maxE = Math.ceil(maxE * 1.15 * 10) / 10;
    const toX2 = (n) => padL + (n / maxN) * pw;
    const toY2 = (e) => yBot0 + hBot - (Math.max(0, Math.min(maxE, e)) / maxE) * hBot;

    // Ville alpha=0.05 threshold log10(20) = 1.301
    const yVille = toY2(1.301);
    ctx.strokeStyle = '#ff3b5c';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(padL, yVille);
    ctx.lineTo(padL + pw, yVille);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ff6b85';
    ctx.fillText('VILLE p<=0.05 (log10 E = 1.30)', padL + 6, Math.max(yBot0 + 10, yVille - 3));

    if (traj.length >= 2) {
      ctx.fillStyle = 'rgba(0, 255, 148, 0.14)';
      ctx.beginPath();
      ctx.moveTo(toX2(0), yBot0 + hBot);
      traj.forEach((pt, idx) => ctx.lineTo(toX2(idx), toY2(pt.log10_e)));
      ctx.lineTo(toX2(traj.length - 1), yBot0 + hBot);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#00ff94';
      ctx.lineWidth = 2;
      ctx.beginPath();
      traj.forEach((pt, idx) => {
        const x = toX2(idx);
        const y = toY2(pt.log10_e);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    } else {
      drawMissing(ctx, `SAVI TRAJECTORY ${NOT_IN_FILE}`, padL + 14, yBot0 + hBot * 0.4);
    }
    ctx.fillStyle = '#7e93ad';
    if (traj.length >= 2) ctx.fillText(maxE.toFixed(1), 10, yBot0 + 9);
    ctx.fillText('0.0', 14, yBot0 + hBot);
    ctx.fillText('POPULATION HAWKING AREA SAVI log10(E_n) vs EVENT N', padL + 8, h - 6);
  }

  function drawNssAndModelRace(slice) {
    const p = prepCanvas(nssRaceCanvas);
    if (!p || !slice) return;
    const { ctx, w, h } = p;
    const padL = 52, padR = 14, padT = 14, padB = 22, midGap = 24;
    const pw = w - padL - padR;
    const hTop = Math.floor((h - padT - padB - midGap) * 0.48);
    const hBot = h - padT - padB - midGap - hTop;
    const yBot0 = padT + hTop + midGap;

    // --- TOP: Skilling Compression Funnel (-ln X vs normalized L*dX weight pulse) ---
    drawGrid(ctx, padL, padT, pw, hTop, 6, 3);
    const trace = slice.nssTrace.filter((t) => has(t.neg_ln_x, t.weight));
    if (trace.length >= 2) {
      const reachedX = Math.max(...trace.map((t) => t.neg_ln_x));
      const maxX = Math.max(10, reachedX);
      const maxW = Math.max(1e-9, ...trace.map((t) => t.weight));
      const toX = (v) => padL + (Math.max(0, v) / maxX) * pw;
      const toY = (v) => padT + hTop - (Math.max(0, v) / maxW) * (hTop - 8);

      ctx.fillStyle = 'rgba(0, 240, 255, 0.18)';
      ctx.beginPath();
      ctx.moveTo(toX(trace[0].neg_ln_x), padT + hTop);
      for (const pt of trace) ctx.lineTo(toX(pt.neg_ln_x), toY(pt.weight));
      ctx.lineTo(toX(trace[trace.length - 1].neg_ln_x), padT + hTop);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      trace.forEach((pt, idx) => {
        const x = toX(pt.neg_ln_x);
        const y = toY(pt.weight);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Overlay running ln Z convergence curve (amber)
      const zTrace = trace.filter((t) => has(t.ln_z));
      const zVals = zTrace.map((t) => t.ln_z);
      if (zVals.length >= 2) {
        const zMin = Math.min(...zVals);
        const zMax = Math.max(...zVals);
        const span = Math.max(0.2, zMax - zMin);
        ctx.strokeStyle = '#ffb800';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        zTrace.forEach((pt, idx) => {
          const x = toX(pt.neg_ln_x);
          const y = padT + hTop - ((pt.ln_z - zMin) / span) * (hTop - 16) - 6;
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = '#00f0ff';
      ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
      ctx.fillText(`SKILLING PULSE L*dX (active: ${slice.doc.c4?.active_model || MISSING})`, padL + 6, padT + 11);
      ctx.fillStyle = '#7e93ad';
      ctx.fillText(`-ln(X) -> ${reachedX.toFixed(1)} nats`, padL + pw - 96, padT + hTop - 4);
    } else {
      drawMissing(ctx, `NSS TRACE ${NOT_IN_FILE}`, padL + 14, padT + hTop * 0.5);
    }

    // --- BOTTOM: Multi-Model Bayes-Factor Race (Delta ln Z vs LCDM) ---
    drawGrid(ctx, padL, yBot0, pw, hBot, 4, 1);
    const models = Array.isArray(slice.doc.c4?.models) ? slice.doc.c4.models : [];
    const maxAbsZ = Math.max(4.5, ...models.map((m) => (has(m.delta_ln_z) ? Math.abs(m.delta_ln_z) : 0)));
    if (!models.length) drawMissing(ctx, `MODELS ${NOT_IN_FILE}`, padL + 14, yBot0 + hBot * 0.5);
    const zeroX = padL + pw * 0.5;
    ctx.strokeStyle = '#364d6b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(zeroX, yBot0);
    ctx.lineTo(zeroX, yBot0 + hBot);
    ctx.stroke();

    const rowH = Math.max(14, Math.min(22, (hBot - 8) / Math.max(1, models.length)));
    models.forEach((m, idx) => {
      const y = yBot0 + 5 + idx * rowH;
      const dz = m.delta_ln_z;
      if (has(dz)) {
        const bw = (Math.abs(dz) / maxAbsZ) * (pw * 0.44);
        const bx = dz >= 0 ? zeroX : zeroX - bw;
        ctx.fillStyle = dz > 1.5 ? '#00ff94' : dz < -0.5 ? '#ff3b5c' : '#ffb800';
        ctx.fillRect(bx, y + 2, Math.max(2, bw), rowH - 6);
      }
      ctx.fillStyle = '#dbe7f5';
      ctx.font = '9.5px "Google Sans Code", ui-monospace, monospace';
      const txt = `${m.label}  dlnZ=${fmtSigned(dz)}  dG=${fmtNum(m.d_g, 2)}`;
      ctx.fillText(txt.slice(0, 48), padL + 5, y + rowH - 5);
    });
    ctx.fillStyle = '#7e93ad';
    ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText('MULTI-MODEL BAYES FACTOR RACE (Delta ln Z vs LCDM)', padL + 6, h - 5);
  }

  function drawEllipsoidExplorer(slice) {
    const p = prepCanvas(ellipsoidCanvas);
    if (!p || !slice) return;
    const { ctx, w, h } = p;
    const padL = 46, padR = 16, padT = 14, padB = 30;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const w0Min = -1.25, w0Max = -0.35;
    const waMin = -1.85, waMax = 0.45;
    const toX = (v) => padL + ((v - w0Min) / (w0Max - w0Min)) * pw;
    const toY = (v) => padT + ph - ((v - waMin) / (waMax - waMin)) * ph;

    drawGrid(ctx, padL, padT, pw, ph, 6, 5);

    const ell = slice.doc.c4?.ellipsoid || {};
    const { cov, w0_0, wa_0, dw0_ddm: dw0, dwa_ddm: dwa } = ell;
    const dm = state.dmZp;
    dmLbl.textContent = `dM_zp = ${fmtSigned(dm, 3)} mag`;
    if (!has(w0_0, wa_0, dw0, dwa, cov?.[0]?.[0], cov?.[0]?.[1], cov?.[1]?.[1])) {
      drawMissing(ctx, `ELLIPSOID ${NOT_IN_FILE}`, padL + 18, padT + ph * 0.5);
      c4RightReadout.textContent = `(w0, wa) = ${MISSING} · d^2(LCDM) = ${MISSING}: the fit is not in /lab-sweep.json.`;
      return;
    }

    // Interpolate from live fine grid if present, else smooth linear slope from exact Wave 3 / U1 fit
    const gridPts = (Array.isArray(ell.grid) ? ell.grid : [])
      .filter((g) => has(g.dm_zp, g.w0, g.wa))
      .sort((a, b) => a.dm_zp - b.dm_zp);
    let curW0 = w0_0 + dw0 * dm;
    let curWa = wa_0 + dwa * dm;
    if (gridPts.length >= 2) {
      if (dm <= gridPts[0].dm_zp) {
        curW0 = gridPts[0].w0 + dw0 * (dm - gridPts[0].dm_zp);
        curWa = gridPts[0].wa + dwa * (dm - gridPts[0].dm_zp);
      } else if (dm >= gridPts[gridPts.length - 1].dm_zp) {
        const last = gridPts[gridPts.length - 1];
        curW0 = last.w0 + dw0 * (dm - last.dm_zp);
        curWa = last.wa + dwa * (dm - last.dm_zp);
      } else {
        for (let i = 0; i < gridPts.length - 1; i++) {
          const a = gridPts[i], b = gridPts[i + 1];
          if (dm >= a.dm_zp && dm <= b.dm_zp) {
            const t = (dm - a.dm_zp) / Math.max(1e-9, b.dm_zp - a.dm_zp);
            curW0 = a.w0 + t * (b.w0 - a.w0);
            curWa = a.wa + t * (b.wa - a.wa);
            break;
          }
        }
      }
    }

    // Draw dM_zp trajectory line across [-0.06, +0.06]
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 184, 0, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let s = -0.06; s <= 0.061; s += 0.01) {
      const sx = toX(w0_0 + dw0 * s);
      const sy = toY(wa_0 + dwa * s);
      if (s === -0.06) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Draw 68% (d2=2.296), 95% (d2=5.991), 99% (d2=9.210) ellipses around (curW0, curWa)
    const { l1, l2, angle } = eig2x2(cov);
    const { d2 } = evalMahalanobis2x2(curW0 - -1.0, curWa - 0.0, cov);
    const in2Sig = d2 <= 5.9915;
    const baseCol = in2Sig ? '#00ff94' : '#ffb800';

    for (const [chi2Val, alpha, lw] of [
      [9.2103, 0.25, 1.0],
      [5.9915, 0.55, 1.5],
      [2.2957, 0.95, 2.0],
    ]) {
      const r1 = Math.sqrt(chi2Val * l1);
      const r2 = Math.sqrt(chi2Val * l2);
      ctx.save();
      ctx.strokeStyle = baseCol;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let k = 0; k <= 72; k++) {
        const th = (k / 72) * Math.PI * 2;
        const dx = r1 * Math.cos(th) * Math.cos(angle) - r2 * Math.sin(th) * Math.sin(angle);
        const dy = r1 * Math.cos(th) * Math.sin(angle) + r2 * Math.sin(th) * Math.cos(angle);
        const px = toX(curW0 + dx);
        const py = toY(curWa + dy);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Plot evaluated FP64 grid points along trajectory
    for (const gp of gridPts) {
      ctx.fillStyle = '#00f0ff';
      ctx.beginPath();
      ctx.arc(toX(gp.w0), toY(gp.wa), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center marker
    ctx.fillStyle = baseCol;
    ctx.beginPath();
    ctx.arc(toX(curW0), toY(curWa), 4.2, 0, Math.PI * 2);
    ctx.fill();

    // LCDM (-1, 0) reference crosshair
    const lx = toX(-1.0);
    const ly = toY(0.0);
    ctx.strokeStyle = '#ff3b5c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lx - 7, ly);
    ctx.lineTo(lx + 7, ly);
    ctx.moveTo(lx, ly - 7);
    ctx.lineTo(lx, ly + 7);
    ctx.stroke();
    ctx.fillStyle = '#ff6b85';
    ctx.font = '10px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText('LCDM (-1, 0)', lx + 9, ly + 4);

    // Axes labels
    ctx.fillStyle = '#7e93ad';
    ctx.font = '9.5px "Google Sans Code", ui-monospace, monospace';
    for (let x = -1.2; x <= -0.39; x += 0.2) ctx.fillText(x.toFixed(1), toX(x) - 10, padT + ph + 13);
    for (let y = -1.5; y <= 0.41; y += 0.5) ctx.fillText(y.toFixed(1), 6, toY(y) + 3);
    ctx.fillText('DARK ENERGY w0 (68% / 95% / 99% LDL^T ELLIPSES)', padL + 14, h - 4);

    const p2dof = Math.exp(-0.5 * Math.max(0, d2));
    const sigEq = Math.sqrt(Math.max(0, d2));
    const verdict = !has(d2) ? 'NO VERDICT' : in2Sig ? 'LCDM INSIDE 2-SIGMA (< 5.99)' : 'TENSION > 2-SIGMA (>= 5.99)';
    c4RightReadout.textContent =
      `(w0, wa) = (${curW0.toFixed(4)}, ${curWa.toFixed(4)}) · Exact LDL^T d^2(LCDM) = ${fmtNum(d2, 3)} (${fmtNum(sigEq, 2)}s eff, p=${fmtExp(p2dof)}) · ${verdict}`;
  }

  function drawDimuonSpectrum(slice) {
    const p = prepCanvas(dimuonCanvas);
    if (!p || !slice) return;
    const { ctx, w, h } = p;
    const padL = 52, padR = 14, padT = 16, padB = 30;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const logMin = Math.log10(2.0);
    const logMax = Math.log10(3000.0);
    const toX = (gev) => padL + ((Math.log10(Math.max(2, gev)) - logMin) / (logMax - logMin)) * pw;

    drawGrid(ctx, padL, padT, pw, ph, 6, 4);

    const c3 = slice.doc.c3a || {};
    const edges = Array.isArray(c3.spectrum_edges_gev) ? c3.spectrum_edges_gev : [];
    const counts = Array.isArray(c3.spectrum_counts) ? c3.spectrum_counts : [];
    const bins = counts
      .map((count, i) => ({ mLo: edges[i], mHi: edges[i + 1], count }))
      .filter((b) => has(b.mLo, b.mHi, b.count));

    // Standard Model spectroscopic resonance callouts
    const peaks = [
      { m: 3.097, lbl: 'J/psi 3.1' },
      { m: 3.686, lbl: 'psi(2S)' },
      { m: 9.46, lbl: 'Upsilon' },
      { m: 91.19, lbl: 'Z0 91.2' },
    ];
    for (const pk of peaks) {
      const px = toX(pk.m);
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(px, padT);
      ctx.lineTo(px, padT + ph);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#00f0ff';
      ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
      ctx.fillText(pk.lbl, px + 3, padT + 11 + (pk.m === 3.686 ? 11 : 0));
    }

    state.c3BinsScreen = [];
    if (bins.length >= 2) {
      const maxC = Math.max(10, ...bins.map((b) => b.count));
      const logYMax = Math.ceil(Math.log10(maxC + 1) * 10) / 10;
      const toY = (c) => padT + ph - (Math.log10(Math.max(0.5, c) + 1) / Math.max(1, logYMax)) * (ph - 12);

      // Filled violet-cyan spectrum histogram
      ctx.fillStyle = 'rgba(181, 123, 255, 0.22)';
      ctx.beginPath();
      ctx.moveTo(toX(bins[0].mLo), padT + ph);
      for (const b of bins) {
        const mMid = Math.sqrt(b.mLo * b.mHi);
        const x = toX(mMid);
        const y = toY(b.count);
        ctx.lineTo(x, y);
        state.c3BinsScreen.push({ x, y, ...b, mMid });
      }
      ctx.lineTo(toX(bins[bins.length - 1].mHi), padT + ph);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#b57bff';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      state.c3BinsScreen.forEach((b, idx) => {
        if (idx === 0) ctx.moveTo(b.x, b.y);
        else ctx.lineTo(b.x, b.y);
      });
      ctx.stroke();

      // Overlay Drell-Yan continuum fit [200, 3000] GeV
      const dyCnt = Array.isArray(c3.dy_fit_counts) ? c3.dy_fit_counts : [];
      const dyFit = (Array.isArray(c3.dy_fit_gev) ? c3.dy_fit_gev : [])
        .map((m, idx) => ({ m, count: dyCnt[idx] }))
        .filter((pt) => has(pt.m, pt.count));
      if (dyFit.length >= 2) {
        ctx.strokeStyle = '#ffb800';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        dyFit.forEach((pt, idx) => {
          const x = toX(pt.m);
          const y = toY(pt.count);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }

      if (state.hoveredC3Bin) {
        const hb = state.hoveredC3Bin;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(hb.x, padT);
        ctx.lineTo(hb.x, padT + ph);
        ctx.stroke();
        ctx.fillStyle = '#00ff94';
        ctx.beginPath();
        ctx.arc(hb.x, hb.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#7e93ad';
      ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
      ctx.fillText(`10^${logYMax.toFixed(1)}`, 6, padT + 10);
      ctx.fillText('10^0', 12, padT + ph);
    } else {
      drawMissing(ctx, `SPECTRUM ${NOT_IN_FILE}`, padL + 18, padT + ph * 0.5);
    }

    ctx.fillStyle = '#7e93ad';
    ctx.font = '9.5px "Google Sans Code", ui-monospace, monospace';
    for (const tick of [2, 5, 10, 30, 100, 300, 1000, 3000]) {
      ctx.fillText(`${tick}`, toX(tick) - 8, padT + ph + 13);
    }
    ctx.fillText('DIMUON INVARIANT MASS m_mumu (GeV, LOG-LOG)', padL + pw * 0.2, h - 4);
  }

  function drawClsAndLee(slice) {
    const p = prepCanvas(clsLeeCanvas);
    if (!p || !slice) return;
    const { ctx, w, h } = p;
    const padL = 50, padR = 14, padT = 14, padB = 24, midGap = 24;
    const pw = w - padL - padR;
    const hTop = Math.floor((h - padT - padB - midGap) * 0.52);
    const hBot = h - padT - padB - midGap - hTop;
    const yBot0 = padT + hTop + midGap;

    const c3 = slice.doc.c3a || {};
    // --- TOP: u1_b_minus_l 95% CL_s exclusion curve g_excl(M_Z') ---
    drawGrid(ctx, padL, padT, pw, hTop, 5, 3);
    const curve = (Array.isArray(c3.cls_grid?.cls_95_g_curve) ? c3.cls_grid.cls_95_g_curve : [])
      .filter((pt) => has(pt.mass_gev, pt.g_excl_95));
    const mMin = 300, mMax = 3000, gMin = 0.0, gMax = 0.8;
    const toX1 = (m) => padL + ((Math.max(mMin, Math.min(mMax, m)) - mMin) / (mMax - mMin)) * pw;
    const toY1 = (g) => padT + hTop - ((Math.max(gMin, Math.min(gMax, g)) - gMin) / (gMax - gMin)) * hTop;

    if (curve.length >= 2) {
      const sorted = [...curve].sort((a, b) => a.mass_gev - b.mass_gev);
      ctx.fillStyle = 'rgba(255, 59, 92, 0.16)';
      ctx.beginPath();
      ctx.moveTo(toX1(sorted[0].mass_gev), padT);
      for (const pt of sorted) ctx.lineTo(toX1(pt.mass_gev), toY1(pt.g_excl_95));
      ctx.lineTo(toX1(sorted[sorted.length - 1].mass_gev), padT);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#ff3b5c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      sorted.forEach((pt, idx) => {
        const x = toX1(pt.mass_gev);
        const y = toY1(pt.g_excl_95);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    } else {
      drawMissing(ctx, `CL_s CURVE ${NOT_IN_FILE}`, padL + 14, padT + hTop * 0.5);
    }
    ctx.fillStyle = '#ff6b85';
    ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText('EXCLUDED 95% CL_s (u1_b_minus_l)', padL + 6, padT + 11);
    ctx.fillStyle = '#00ff94';
    ctx.fillText('ALLOWED', padL + pw - 56, padT + hTop - 6);
    ctx.fillStyle = '#7e93ad';
    ctx.fillText('0.80', 10, padT + 9);
    ctx.fillText('0.00', 10, padT + hTop);

    // --- BOTTOM: Empirical GPU MC LEE Tail vs Gross-Vitells Upper Bound ---
    drawGrid(ctx, padL, yBot0, pw, hBot, 5, 3);
    const lee = leeCurve(c3);
    const uMaxAxis = 18.0;
    const toX2 = (u) => padL + (Math.max(0, Math.min(uMaxAxis, u)) / uMaxAxis) * pw;
    const toY2 = (pval) => {
      const lp = Math.log10(Math.max(1e-5, Math.min(1, pval)));
      return yBot0 + hBot - ((lp + 5) / 5) * (hBot - 6);
    };

    const isShort = state.c3aMode === 'shortcut';
    if (lee.length >= 2) {
      // Gross-Vitells upper bound (amber dashed)
      ctx.strokeStyle = '#ffb800';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      lee.forEach((pt, idx) => {
        const x = toX2(pt.u);
        const y = toY2(pt.p_gv);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      // Empirical GPU MC Exact Poisson LLR curve (emerald; ghosted when shortcut broken mode is active)
      ctx.strokeStyle = isShort ? 'rgba(0, 255, 148, 0.45)' : '#00ff94';
      ctx.lineWidth = isShort ? 1.4 : 2.1;
      if (isShort) ctx.setLineDash([3, 3]);
      ctx.beginPath();
      lee.forEach((pt, idx) => {
        const x = toX2(pt.u);
        const y = toY2(pt.p_mc);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      drawMissing(ctx, `LEE CURVE ${NOT_IN_FILE}`, padL + 14, yBot0 + hBot * 0.5);
    }

    // Linear Gaussian Score shortcut curve (crimson breach above Gross-Vitells ceiling!)
    const gaussPts = (Array.isArray(c3.gaussian_lee_curve) ? c3.gaussian_lee_curve : []).filter((pt) => has(pt.u, pt.p_mc));
    const showsShortcut = isShort && gaussPts.length >= 2;
    if (isShort && !showsShortcut) {
      drawMissing(ctx, `CURVE OF THE GAUSSIAN SCORE ${NOT_IN_FILE}`, padL + 6, yBot0 + hBot - 8);
    }
    if (showsShortcut) {
      ctx.fillStyle = 'rgba(255, 59, 92, 0.16)';
      ctx.beginPath();
      gaussPts.forEach((pt, idx) => {
        const x = toX2(pt.u);
        const y = toY2(pt.p_mc);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      for (let idx = lee.length - 1; idx >= 0; idx--) {
        ctx.lineTo(toX2(lee[idx].u), toY2(lee[idx].p_gv));
      }
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#ff3b5c';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      gaussPts.forEach((pt, idx) => {
        const x = toX2(pt.u);
        const y = toY2(pt.p_mc);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }

    const uObs = c3.u_max_obs;
    ctx.font = '9.5px "Google Sans Code", ui-monospace, monospace';
    if (has(uObs)) {
      const xObs = toX2(uObs);
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(xObs, yBot0);
      ctx.lineTo(xObs, yBot0 + hBot);
      ctx.stroke();
      ctx.fillStyle = '#00f0ff';
      ctx.fillText(`u_obs=${uObs.toFixed(2)}`, Math.min(padL + pw - 68, xObs + 4), yBot0 + 12);
    }
    ctx.fillStyle = '#7e93ad';
    ctx.fillText('10^0', 10, yBot0 + 10);
    ctx.fillText('10^-5', 6, yBot0 + hBot);
    ctx.fillText(
      showsShortcut
        ? 'LINEAR GAUSSIAN SCORE (crimson) vs GROSS-VITELLS (amber)'
        : `GROSS-VITELLS (amber) vs EXACT POISSON LLR, ${fmtInt(c3.mc_trials_done)} MC TRIALS (green)`,
      padL + 6,
      h - 5
    );
  }

  function getActiveCtrlSystem(doc) {
    const ctrl = doc?.ctrl || {};
    const systems = ctrl.systems && typeof ctrl.systems === 'object' ? ctrl.systems : null;
    if (systems && systems[state.ctrlSystem]) {
      return systems[state.ctrlSystem];
    }
    // Older files describe one system, without its plant.
    const { bab_boxes, ibp_boxes, leaves_total, certified_pct } = ctrl;
    return { bab_boxes, ibp_boxes, leaves_total, certified_pct };
  }

  const plantLabel = (plant) => plant.label || ctrlSysBtns[state.ctrlSystem].textContent;

  function drawCtrlBab(slice) {
    const p = prepCanvas(babCanvas);
    if (!p || !slice) return;
    const { ctx, w, h } = p;
    const padL = 44, padR = 14, padT = 16, padB = 28;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const toX = (v) => padL + ((v + 1.0) / 2.0) * pw;
    const toY = (v) => padT + ph - ((v + 1.0) / 2.0) * ph;
    state.babPlotGeo = { padL, padT, pw, ph };

    drawGrid(ctx, padL, padT, pw, ph, 4, 4);
    const sysCfg = getActiveCtrlSystem(slice.doc);
    const isIbp = state.ctrlMode === 'shortcut';
    const cells = isIbp ? sysCfg.ibp_boxes : sysCfg.bab_boxes;
    const boxes = (Array.isArray(cells) ? cells : []).filter((b) => has(b.x0, b.x1, b.y0, b.y1));

    for (const b of boxes) {
      const x1 = toX(b.x0);
      const x2 = toX(b.x1);
      const y1 = toY(b.y1);
      const y2 = toY(b.y0);
      const st = String(b.status || 'unknown');
      ctx.fillStyle =
        st === 'safe' ? 'rgba(0, 255, 148, 0.22)'
          : st === 'unsafe' ? 'rgba(255, 59, 92, 0.24)'
            : st === 'ball' ? 'rgba(0, 240, 255, 0.28)'
              : 'rgba(255, 184, 0, 0.34)';
      ctx.strokeStyle =
        st === 'safe' ? '#00ff94'
          : st === 'unsafe' ? '#ff3b5c'
            : st === 'ball' ? '#00f0ff'
              : '#ffb800';
      ctx.lineWidth = st === 'unknown' ? 1.1 : 0.65;
      ctx.fillRect(x1, y1, Math.max(1, x2 - x1), Math.max(1, y2 - y1));
      ctx.strokeRect(x1, y1, Math.max(1, x2 - x1), Math.max(1, y2 - y1));
    }

    // Lyapunov iso-level ellipses centered at origin equilibrium
    const cx = toX(0), cy = toY(0);
    for (const rFrac of [0.18, 0.36, 0.56, 0.76]) {
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.32)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.ellipse(cx, cy, pw * 0.5 * rFrac, ph * 0.5 * rFrac * 0.82, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    // Render Click-to-Drop live 2D phase trajectories (Crimson Dead-Stick u=0 vs Emerald Exported Q4.11)
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, pw, ph);
    ctx.clip();
    let latestRoll = null;
    for (let di = 0; di < state.ctrlDrops.length; di++) {
      const drop = state.ctrlDrops[di];
      const roll = rolloutPhaseDrop(sysCfg, drop.q0, drop.v0, 70);
      if (!roll) break;
      const isLatest = di === state.ctrlDrops.length - 1;
      if (isLatest) latestRoll = roll;

      // 1. Crimson dead-stick u=0 divergence trajectory
      ctx.strokeStyle = isLatest ? '#ff3b5c' : 'rgba(255, 59, 92, 0.55)';
      ctx.lineWidth = isLatest ? 2.1 : 1.3;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      roll.deadPts.forEach((pt, idx) => {
        const px = toX(pt.q);
        const py = toY(pt.v);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      if (roll.deadPts.length >= 6) {
        const mIdx = Math.min(roll.deadPts.length - 1, 10);
        drawArrow(
          ctx,
          toX(roll.deadPts[mIdx - 1].q),
          toY(roll.deadPts[mIdx - 1].v),
          toX(roll.deadPts[mIdx].q),
          toY(roll.deadPts[mIdx].v),
          isLatest ? '#ff3b5c' : 'rgba(255, 59, 92, 0.7)'
        );
      }

      // 2. Emerald exported Q4.11 controller stabilization trajectory
      ctx.strokeStyle = isLatest ? '#00ff94' : 'rgba(0, 255, 148, 0.6)';
      ctx.lineWidth = isLatest ? 2.4 : 1.4;
      ctx.beginPath();
      roll.ctrlPts.forEach((pt, idx) => {
        const px = toX(pt.q);
        const py = toY(pt.v);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      if (roll.ctrlPts.length >= 12) {
        const mIdx = 12;
        drawArrow(
          ctx,
          toX(roll.ctrlPts[mIdx - 1].q),
          toY(roll.ctrlPts[mIdx - 1].v),
          toX(roll.ctrlPts[mIdx].q),
          toY(roll.ctrlPts[mIdx].v),
          isLatest ? '#00ff94' : 'rgba(0, 255, 148, 0.75)'
        );
      }

      // Initial drop reticle
      const sx = toX(drop.q0);
      const sy = toY(drop.v0);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, isLatest ? 4.2 : 3.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();

    if (isIbp) {
      ctx.fillStyle = 'rgba(20, 4, 8, 0.82)';
      ctx.fillRect(padL + 6, padT + 6, Math.min(pw - 12, 340), 20);
      ctx.strokeStyle = '#ff3b5c';
      ctx.lineWidth = 1;
      ctx.strokeRect(padL + 6, padT + 6, Math.min(pw - 12, 340), 20);
      ctx.fillStyle = '#ff6b85';
      ctx.font = '9.5px "Google Sans Code", ui-monospace, monospace';
      ctx.fillText(
        `NAIVE IBP EXPLOSION: ${fig(sysCfg.ibp_safe_pct, fixed(1, '%'))} SAFE vs CROWN ${fig(sysCfg.certified_pct, unit('%'))}`,
        padL + 12,
        padT + 19
      );
    }

    if (!boxes.length) {
      drawMissing(ctx, `${isIbp ? 'IBP' : 'CROWN BaB'} CELLS ${NOT_IN_FILE}`, padL + 16, padT + ph * 0.42);
    }

    // Axes ticks & caption
    ctx.fillStyle = '#7e93ad';
    ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText('+1.0', 6, padT + 9);
    ctx.fillText(' 0.0', 6, cy + 3);
    ctx.fillText('-1.0', 6, padT + ph);
    ctx.fillText(
      `${plantLabel(sysCfg)} · ${isIbp ? 'NAIVE IBP (BROKEN)' : `CROWN BaB (${fig(sysCfg.certified_pct, unit('%'))})`} · ${fmtInt(sysCfg.leaves_total)} LEAVES`,
      padL + 8,
      h - 6
    );

    if (latestRoll) {
      ctrlLeftReadout.textContent =
        `DROP (q0=${fmtSigned(latestRoll.q0)}, v0=${fmtSigned(latestRoll.v0)}) on ${plantLabel(sysCfg)}: ` +
        `EXPORTED Q4.11 emerald V=${fmtNum(latestRoll.vInit, 3)} -> ${fmtNum(latestRoll.vCtrlEnd, 4)} (${latestRoll.ctrlVerdict}) vs ` +
        `Dead-Stick u=0 crimson V=${fmtNum(latestRoll.vInit, 3)} -> ${fmtNum(latestRoll.vDeadEnd, 2)} (${latestRoll.deadVerdict}) · Click mosaic to drop!`;
    } else if (state.ctrlDrops.length && !isIbp) {
      ctrlLeftReadout.textContent = `No trajectories: the plant or its exported controller is not in /lab-sweep.json.`;
    }
  }

  function drawCtrlCegis(slice) {
    const p = prepCanvas(cegisCanvas);
    if (!p || !slice) return;
    const { ctx, w, h } = p;
    const padL = 48, padR = 14, padT = 14, padB = 24, midGap = 24;
    const pw = w - padL - padR;
    const hTop = Math.floor((h - padT - padB - midGap) * 0.5);
    const hBot = h - padT - padB - midGap - hTop;
    const yBot0 = padT + hTop + midGap;

    const ctrl = slice.doc.ctrl || {};
    const hist = (Array.isArray(ctrl.history) ? ctrl.history : []).filter((pt) => has(pt.step));

    // TOP: PGD-CEGIS Contraction % (emerald) & CBF Invariance % (cyan)
    drawGrid(ctx, padL, padT, pw, hTop, 5, 3);
    if (hist.length < 2) {
      drawMissing(ctx, `STEP HISTORY ${NOT_IN_FILE}`, padL + 14, padT + hTop * 0.5);
      drawMissing(ctx, `STEP HISTORY ${NOT_IN_FILE}`, padL + 14, yBot0 + hBot * 0.5);
    }
    if (hist.length >= 2) {
      const maxStep = Math.max(1, hist[hist.length - 1].step);
      const toX = (s) => padL + (Math.max(0, s) / maxStep) * pw;
      const toY = (pct) => padT + hTop - (Math.max(0, Math.min(100, pct)) / 100) * (hTop - 8);
      for (const [key, col] of [['contraction_pct', '#00ff94'], ['cbf_pct', '#00f0ff']]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        hist.filter((pt) => has(pt[key])).forEach((pt, idx) => {
          const x = toX(pt.step);
          const y = toY(pt[key]);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#00ff94';
    ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText('CONTRACTION % (green) & CBF INVARIANCE % (cyan)', padL + 6, padT + 11);
    ctx.fillStyle = '#7e93ad';
    ctx.fillText('100%', 8, padT + 9);
    ctx.fillText('0%', 18, padT + hTop);

    // BOTTOM: Certified Volume Coverage % (violet) & Unverified Frontier % (amber)
    drawGrid(ctx, padL, yBot0, pw, hBot, 5, 3);
    const covered = hist.filter((pt) => has(pt.certified_pct));
    if (covered.length >= 2) {
      const maxStep = Math.max(1, covered[covered.length - 1].step);
      const toX = (s) => padL + (Math.max(0, s) / maxStep) * pw;
      const toY = (pct) => yBot0 + hBot - (Math.max(0, Math.min(100, pct)) / 100) * (hBot - 8);
      ctx.fillStyle = 'rgba(181, 123, 255, 0.18)';
      ctx.beginPath();
      ctx.moveTo(toX(covered[0].step), yBot0 + hBot);
      covered.forEach((pt) => ctx.lineTo(toX(pt.step), toY(pt.certified_pct)));
      ctx.lineTo(toX(covered[covered.length - 1].step), yBot0 + hBot);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#b57bff';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      covered.forEach((pt, idx) => {
        const x = toX(pt.step);
        const y = toY(pt.certified_pct);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    ctx.fillStyle = '#7e93ad';
    ctx.fillText('CERTIFIED Q4.11 BaB DOMAIN COVERAGE % vs GPU STEP', padL + 6, h - 5);
  }

  function drawMdlPareto(slice) {
    const p = prepCanvas(paretoCanvas);
    if (!p || !slice) return;
    const { ctx, w, h } = p;
    const padL = 48, padR = 16, padT = 16, padB = 30;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    drawGrid(ctx, padL, padT, pw, ph, 5, 4);
    const mdl = slice.doc.mdl || {};
    const pts = (Array.isArray(mdl.pareto_points) ? mdl.pareto_points : []).filter((r) => has(r.e_phys, r.mdl_bits));
    if (pts.length) {
      const xs = pts.map((r) => Math.log10(Math.max(1e-3, r.e_phys)));
      const ys = pts.map((r) => r.mdl_bits);
      const xMin = Math.min(...xs) - 0.15, xMax = Math.max(...xs) + 0.15;
      const yMin = Math.max(0, Math.min(...ys) * 0.85), yMax = Math.max(...ys) * 1.12;
      const toX = (lx) => padL + ((lx - xMin) / Math.max(0.1, xMax - xMin)) * pw;
      const toY = (v) => padT + ph - ((v - yMin) / Math.max(0.05, yMax - yMin)) * ph;

      // Discrete prefix-free .bdag reference line
      if (has(mdl.bdag_mdl_bits)) {
        const yb = toY(mdl.bdag_mdl_bits);
        ctx.strokeStyle = '#00ff94';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(padL, yb);
        ctx.lineTo(padL + pw, yb);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#00ff94';
        ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
        ctx.fillText(`PREFIX-FREE .bdag + UnitChart = ${fmtNum(mdl.bdag_mdl_bits, 2)} bits`, padL + 6, Math.max(padT + 11, yb - 4));
      }

      // Compute Pareto front (min y as x increases)
      const sorted = [...pts].sort((a, b) => Number(a.e_phys) - Number(b.e_phys));
      const front = [];
      let bestY = Infinity;
      for (const r of sorted) {
        if (Number(r.mdl_bits) < bestY) {
          bestY = Number(r.mdl_bits);
          front.push(r);
        }
      }
      if (front.length >= 2) {
        ctx.strokeStyle = '#ffb800';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        front.forEach((r, idx) => {
          const x = toX(Math.log10(Math.max(1e-3, Number(r.e_phys))));
          const y = toY(Number(r.mdl_bits));
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }

      for (const r of pts) {
        const x = toX(Math.log10(Math.max(1e-3, Number(r.e_phys))));
        const y = toY(Number(r.mdl_bits));
        const isOpt = Boolean(r.is_pareto_opt);
        const col = isOpt ? '#00ff94' : Number(r.r_t) >= 12 ? '#ff3b5c' : Number(r.r_t) >= 6 ? '#ffb800' : '#00f0ff';
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(x, y, isOpt ? 6 : 3.8, 0, Math.PI * 2);
        ctx.fill();
        if (isOpt) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = '#eef7ff';
          ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
          ctx.fillText(`OPT (Rt=${fmtInt(r.r_t)}, Rs=${fmtInt(r.r_s)})`, Math.min(padL + pw - 96, x + 8), Math.max(padT + 20, y - 5));
        }
      }
      ctx.fillStyle = '#7e93ad';
      ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
      ctx.fillText(yMax.toFixed(1), 6, padT + 10);
      ctx.fillText(yMin.toFixed(1), 6, padT + ph);
    } else {
      drawMissing(ctx, `LOOPED TRANSFORMER SWEEP ${NOT_IN_FILE}`, padL + 14, padT + ph * 0.5);
    }
    ctx.fillStyle = '#7e93ad';
    ctx.font = '9.5px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText('log10 3-CHANNEL DISSIPATION E_phys (Landauer + W2 + Hold)', padL + 10, h - 5);
  }

  function drawMdlSavi(slice) {
    const p = prepCanvas(mdlSaviCanvas);
    if (!p || !slice) return;
    const { ctx, w, h } = p;
    const padL = 50, padR = 14, padT = 14, padB = 24, midGap = 24;
    const pw = w - padL - padR;
    const hTop = Math.floor((h - padT - padB - midGap) * 0.46);
    const hBot = h - padT - padB - midGap - hTop;
    const yBot0 = padT + hTop + midGap;

    const mdl = slice.doc.mdl || {};
    // TOP: Empirical Type-I Null False-Alarm Rate bars vs Ville alpha=0.05 ceiling!
    drawGrid(ctx, padL, padT, pw, hTop, 4, 2);
    const nullBars = Array.isArray(mdl.null_calibration) ? mdl.null_calibration : [];
    const maxFpr = Math.max(0.15, ...nullBars.map((b) => (has(b.fpr) ? b.fpr : 0)));
    const toX1 = (fpr) => padL + (Math.min(maxFpr, Math.max(0, fpr)) / maxFpr) * pw;
    const xVille = toX1(VILLE_ALPHA);
    if (!nullBars.length) drawMissing(ctx, `NULL CALIBRATION ${NOT_IN_FILE}`, padL + 14, padT + hTop * 0.6);
    ctx.strokeStyle = '#ff3b5c';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(xVille, padT);
    ctx.lineTo(xVille, padT + hTop);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ff6b85';
    ctx.font = '9px "Google Sans Code", ui-monospace, monospace';
    ctx.fillText('VILLE alpha=0.05', Math.min(padL + pw - 90, xVille + 4), padT + 10);

    const isMdlShort = state.mdlMode === 'shortcut';
    const rowH = Math.max(16, Math.min(26, (hTop - 18) / Math.max(1, nullBars.length)));
    nullBars.forEach((b, idx) => {
      const y = padT + 16 + idx * rowH;
      const fpr = b.fpr;
      const breach = has(fpr) && fpr > VILLE_ALPHA;
      const dimRow = (isMdlShort && !breach) || (!isMdlShort && breach);
      ctx.fillStyle = breach
        ? (dimRow ? 'rgba(255, 59, 92, 0.42)' : '#ff3b5c')
        : (b.id === 'unit_chart'
          ? (dimRow ? 'rgba(0, 240, 255, 0.32)' : '#00f0ff')
          : (dimRow ? 'rgba(0, 255, 148, 0.32)' : '#00ff94'));
      if (has(fpr)) ctx.fillRect(padL, y + 2, Math.max(3, toX1(fpr) - padL), rowH - 6);
      ctx.fillStyle = dimRow ? '#90a4bd' : '#f2f7ff';
      ctx.fillText(`${b.label}  FPR=${fmtPct(fpr)} (${villeVerdict(fpr)})`, padL + 5, y + rowH - 6);
    });

    // BOTTOM: Cumulative SAVI log10(E_n) race on real dimensional physics laws
    drawGrid(ctx, padL, yBot0, pw, hBot, 5, 3);
    const race = (Array.isArray(mdl.savi_race) ? mdl.savi_race : []).filter((r) => has(r.unit_bdag, r.plain_bdag, r.var_ut));
    if (race.length >= 2) {
      const nkSum = nonKraftSum(slice.doc);
      const nkBoost = nkSum > 1 ? Math.log10(nkSum) : undefined; // how far the illegal Kraft sum inflates the wealth
      const maxE = Math.max(
        2.5,
        ...race.flatMap((r) => [r.unit_bdag + (isMdlShort && has(nkBoost) ? nkBoost : 0), r.plain_bdag, r.var_ut])
      ) * 1.12;
      const toX2 = (i) => padL + (i / (race.length - 1)) * pw;
      const toY2 = (e) => yBot0 + hBot - (Math.max(0, Math.min(maxE, e)) / maxE) * (hBot - 8);
      for (const [k, col] of [['unit_bdag', '#00f0ff'], ['plain_bdag', '#00ff94'], ['var_ut', '#ffb800']]) {
        ctx.strokeStyle = isMdlShort ? 'rgba(130, 155, 185, 0.45)' : col;
        ctx.lineWidth = !isMdlShort && k === 'unit_bdag' ? 2.1 : 1.4;
        ctx.beginPath();
        race.forEach((pt, idx) => {
          const x = toX2(idx);
          const y = toY2(pt[k]);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
      if (isMdlShort) {
        if (has(nkBoost)) {
          ctx.strokeStyle = '#ff3b5c';
          ctx.lineWidth = 2.3;
          ctx.setLineDash([5, 3]);
          ctx.beginPath();
          race.forEach((pt, idx) => {
            const x = toX2(idx);
            const y = toY2(Math.max(0, pt.plain_bdag + nkBoost * ((idx + 1) / race.length)));
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = '#ff6b85';
        ctx.fillText(`NON-KRAFT AST: sum 2^-d = ${fmtNum(nkSum, 1)} -> ${fmtPct(nullFpr(mdl, 'non_kraft'))} NULL FPR`, padL + 6, yBot0 + 12);
      } else {
        ctx.fillStyle = '#00f0ff';
        ctx.fillText('UnitChart .bdag (cyan) > .bdag (green) > Var UT (amber)', padL + 6, yBot0 + 11);
      }
    } else {
      drawMissing(ctx, `SAVI RACE ${NOT_IN_FILE}`, padL + 14, yBot0 + hBot * 0.5);
    }
    ctx.fillStyle = '#7e93ad';
    ctx.fillText(
      isMdlShort
        ? 'BROKEN SUPERMARTINGALE (sum 2^-d > 1 INFLATES NULL WEALTH)'
        : 'SAVI log10(E_n) WEALTH RACE WITH U_Z^-1 DIMENSIONAL BOOST',
      padL + 6,
      h - 5
    );
  }

  function renderAll() {
    const slice = getEffectiveSlice();
    if (!slice) return;
    const { doc } = slice;

    // Header & Pool telemetry
    revPill.textContent = `REV #${fig(doc.revision, String)} · ${doc.status || MISSING}`;
    if (doc.epistemic_notice) noticeEl.textContent = `EPISTEMIC BOUNDARY: ${doc.epistemic_notice}`;
    const bud = doc.budget || {};
    const poolEls = { u1: [u1Val, u1Sub], u2: [u2Val, u2Sub], u3: [u3Val, u3Sub] };
    for (const [key, [valueEl, subEl]] of Object.entries(poolEls)) {
      const pool = doc.pools?.[key] || {};
      const vram = pool.vram_used_mb ? ` · ${fmtInt(pool.vram_used_mb)}/${fmtInt(pool.vram_total_mb)} MiB` : '';
      valueEl.textContent = `${key.toUpperCase()} · ${pool.status || MISSING} · ${pool.sku || MISSING}`;
      subEl.textContent = `${pool.stage || pool.lane || MISSING} · ${fmtNum(poolCu(pool), 2)} CU · ${fmtElapsed(pool.elapsed_s)}${vram}`;
    }
    const pools = Object.entries(doc.pools || {});
    const totalCu = pools.length ? sumOf(pools, ([, pool]) => poolCu(pool)) : undefined;
    cuVal.textContent = `${fmtNum(totalCu, 2)} / ${fmtNum(bud.cu_cap_total, 1)} CU`;
    cuSub.textContent = `${pools.map(([key, pool]) => `${key.toUpperCase()} ${fmtNum(poolCu(pool), 2)}`).join(' + ') || MISSING} CU · ${fig(bud.hours_cap, fixed(1, 'h'))} cap`;
    brkFp64.textContent = `FP64 LOCK · eps ${fmtExp(doc.pools?.u1?.fp64_eps)}`;

    const frames = Array.isArray(doc.frames) ? doc.frames : [];
    const maxIdx = Math.max(0, frames.length - 1);
    replaySlider.max = String(maxIdx);
    if (state.mode === 'live') {
      state.replayIdx = maxIdx;
      replaySlider.value = String(maxIdx);
    }
    frameVal.textContent = `${fmtInt(doc.frames?.length)} FRAMES · ${state.wsEventsCount} LIVE WS`;
    replayLbl.textContent = frames.length
      ? `FRAME ${Math.min(state.replayIdx + 1, frames.length)} / ${frames.length}`
      : `FRAME ${MISSING}`;

    // Canaries
    const canaries = Array.isArray(doc.canaries) ? doc.canaries : [];
    const isKilled = (c) => verdict(c.verdict) === 'KILLED';
    const killedText = canaries.length ? fmtKilled(canaries.filter(isKilled).length, canaries.length) : MISSING;
    brkCanary.textContent = `CANARIES · ${killedText}`;
    canaryCountEl.textContent = killedText;
    canaryList.textContent = '';
    for (const c of [...canaries].reverse()) {
      const row = domEl('div', 'lsw-canary-row');
      const top = domEl('div', 'lsw-canary-top');
      top.append(
        domEl('span', '', `[${c.lane || 'GUARD'}] ${c.name || c.id}`),
        domEl('span', isKilled(c) ? 'lsw-pill is-rose' : 'lsw-pill is-amber', verdict(c.verdict))
      );
      row.append(top, domEl('div', 'lsw-canary-sub', c.detail || ''));
      canaryList.appendChild(row);
    }

    // C2 KPIs
    const c2 = doc.c2 || {};
    c2StatusPill.textContent = `C2 · ${c2.status || MISSING}`;
    c2PhaseEl.textContent = c2.phase || MISSING;
    const eventCount = slice.c2Events.length;
    c2KpiEv.textContent = `${Array.isArray(c2.events) ? eventCount : MISSING} / ${fmtInt(c2.events_total)}`;
    c2KpiSavi.textContent = fmtSigned(slice.saviTraj.at(-1)?.log10_e);
    const schwSum = eventCount ? sumOf(slice.c2Events, (e) => e.schw_overest_pct) : undefined;
    c2KpiSchw.textContent = fmtSigned(ratioOf(schwSum, eventCount), 1, '%');
    const o4bRange = /[\d.]+%-[\d.]+%/.exec(c2.o4b_gr_concordance || '');
    c2KpiO4b.textContent = o4bRange ? `${o4bRange[0]} GR` : MISSING;

    // C4 KPIs
    const c4 = doc.c4 || {};
    c4StatusPill.textContent = `C4 · ${c4.status || MISSING}`;
    c4PhaseEl.textContent = c4.phase || MISSING;
    c4KpiMod.textContent = `${fmtInt(c4.models_done)} / ${fmtInt(c4.models_total)}`;
    c4KpiFp64.textContent = `${fmtExp(c4.fp64_vs_fp32_ratio)}x`;
    c4KpiStar.textContent = `${fmtNum(c4.ellipsoid?.dm_zp_star, 5)} mag`;
    c4KpiLdl.textContent = String(c4.ellipsoid?.ldl_witness || MISSING).slice(0, 26);

    // C3a KPIs & Break-the-Physics UI state
    const c3 = doc.c3a || {};
    const c3Broken = state.c3aMode === 'shortcut';
    const exactPass = monteCarloPass(frames, 'Exact Poisson LLR');
    const gaussPass = monteCarloPass(frames, 'Profiled CUDA LEE');
    const gaussRate = ratioOf(gaussPass.hits, gaussPass.trials);
    const exactRate = ratioOf(exactPass.hits, exactPass.trials);
    const falseAlarmRatio = fig(ratioOf(gaussRate, exactRate), fixed(0, 'x'));
    c3HoldPill.textContent = `u1_lmu_ltau · ${c3.u1_lmu_ltau_status || MISSING}`;
    c3StatusPill.textContent = c3Broken ? `C3a · GAUSSIAN SHORTCUT (${falseAlarmRatio} FALSE ALARMS)` : `C3a · ${c3.status || MISSING}`;
    c3StatusPill.className = c3Broken ? 'lsw-pill is-rose' : 'lsw-pill is-violet';
    c3BtpBar.className = c3Broken ? 'lsw-btp-bar is-broken' : 'lsw-btp-bar is-hardened';
    c3BtpHard.className = c3Broken ? 'btn btn-xs lsw-btp-btn' : 'btn btn-xs lsw-btp-btn is-hardened';
    c3BtpShort.className = c3Broken ? 'btn btn-xs lsw-btp-btn is-broken' : 'btn btn-xs lsw-btp-btn';
    const c3Verdict = leeVerdict(c3);
    c3BtpBadge.textContent = c3Broken
      ? `${fmtInt(gaussPass.hits)} / ${fmtInt(gaussPass.trials)} FAKE 5-SIGMA (${falseAlarmRatio})`
      : `${fmtInt(exactPass.hits)} / ${fmtInt(exactPass.trials)} 5-SIGMA · MC TAIL ${c3Verdict}`;
    c3BtpBadge.className = `lsw-pill ${c3Broken || c3Verdict === 'ABOVE GV!' ? 'is-rose' : c3Verdict === '<= GV' ? 'is-live' : 'is-amber'}`;
    c3PhaseEl.textContent = c3.phase || MISSING;
    c3KpiFiles.textContent = `${fmtInt(c3.files_done)} / ${fmtInt(c3.files_total)} (${fmtNum(c3.xrdcp_mb_s, 1)} MB/s)`;
    c3KpiPairs.textContent = fmtInt(c3.dimuon_pairs);
    c3KpiMc.textContent = `${fmtInt(c3.mc_trials_done)} / ${fmtInt(c3.mc_trials_target)}`;
    c3KpiPglob.textContent = c3Broken ? `p_MC(25)=${fmtExp(gaussRate)}` : `p_glob <= ${fmtNum(c3.p_global_gv, 4)}`;
    c3RightReadout.textContent = c3Broken
      ? `SHORTCUT ACTIVE (Linear Gaussian Score (N-B)/sqrt(B)): multi-TeV low-count Poisson discreteness breaks the Gaussian tail. It raised ${fmtInt(gaussPass.hits)} fake 5-sigma alarms in ${fmtInt(gaussPass.trials)} trials, ${falseAlarmRatio} as many as the exact count.`
      : `HARDENED (Exact Discrete Poisson LLR q_0 = 2[N ln(N/B) - (N - B)]): ${fmtInt(exactPass.hits)} 5-sigma alarms in ${fmtInt(exactPass.trials)} trials (p_MC(25) = ${fmtExp(exactRate)}). MC tail against the Gross-Vitells bound at ${fmtInt(leeCurve(c3).length || undefined)} loaded points: ${c3Verdict}.`;

    // CTRL-12D/16D/20D KPIs, Kernel Authority & Break-the-Physics UI state
    const ctrl = doc.ctrl || {};
    const sysCfg = getActiveCtrlSystem(doc);
    const ctrlBroken = state.ctrlMode === 'shortcut';
    const kAuth = ctrl.kernel_authority;
    ctrlKernelPill.textContent = kAuth === 1
      ? `KERNEL AUTH = 1 · ${ctrl.lean_toolchain || MISSING} · ${fmtInt(ctrl.lean_axioms)} AXIOMS`
      : `KERNEL AUTH = ${fmtInt(kAuth)}${kAuth === 0 ? ' (OFF-KERNEL)' : ''}`;
    ctrlKernelPill.className = kAuth === 1 ? 'lsw-pill is-live' : 'lsw-pill is-amber';
    if (ctrl.lean_module) {
      ctrlLeanBtn.dataset.leanMod = ctrl.lean_module;
      ctrlLeanBtn.textContent = `${String(ctrl.lean_module).split('.').pop()}.lean`;
    }
    ctrlStatusPill.textContent = ctrlBroken ? 'CTRL · NAIVE IBP (EXPLODED)' : `CTRL · ${ctrl.status || MISSING}`;
    ctrlStatusPill.className = ctrlBroken ? 'lsw-pill is-rose' : (kAuth === 1 ? 'lsw-pill is-live' : 'lsw-pill is-cyan');
    ctrlBtpBar.className = ctrlBroken ? 'lsw-btp-bar is-broken' : 'lsw-btp-bar is-hardened';
    ctrlBtpHard.className = ctrlBroken ? 'btn btn-xs lsw-btp-btn' : 'btn btn-xs lsw-btp-btn is-hardened';
    ctrlBtpShort.className = ctrlBroken ? 'btn btn-xs lsw-btp-btn is-broken' : 'btn btn-xs lsw-btp-btn';
    for (const [sid, sb] of Object.entries(ctrlSysBtns)) {
      sb.className = sid === state.ctrlSystem ? 'btn btn-xs lsw-sys-btn is-active' : 'btn btn-xs lsw-sys-btn';
    }
    ctrlPhaseEl.textContent = ctrl.phase || MISSING;
    ctrlKpiLeaves.textContent = fmtInt(sysCfg.leaves_total);
    ctrlKpiCov.textContent = ctrlBroken
      ? `${fig(sysCfg.ibp_safe_pct, fixed(1, '%'))} SAFE (IBP)`
      : fig(sysCfg.certified_pct, fixed(2, '%'));
    ctrlKpiRound.textContent = `${fmtInt(ctrl.cegis_steps)} / ${fmtInt(ctrl.cegis_target)}`;
    ctrlKpiMut.textContent = fmtKilled(ctrl.mutants_killed, ctrl.mutants_total);
    if (ctrlBroken) {
      ctrlLeftReadout.textContent =
        `SHORTCUT ACTIVE (Naive IBP on ${plantLabel(sysCfg)}): drops W2*diag(lam)*W1 input correlation (A_u = 0), blowing up control interval uncertainty ${fig(sysCfg.crown_vs_ibp_ugap_ratio, fixed(1, 'x'))} and collapsing safe certification to ${fig(sysCfg.ibp_safe_pct, fixed(1, '%'))}!`;
    } else if (!state.ctrlDrops.length && ctrl.readout) {
      ctrlLeftReadout.textContent = ctrl.readout;
    }

    // MDL-596 KPIs & Break-the-Physics UI state
    const mdl = doc.mdl || {};
    const mdlBroken = state.mdlMode === 'shortcut';
    mdlStatusPill.textContent = mdlBroken ? 'MDL-596 · NON-KRAFT AST (VILLE BREACH)' : `MDL-596 · ${mdl.status || MISSING}`;
    mdlStatusPill.className = mdlBroken ? 'lsw-pill is-rose' : 'lsw-pill is-amber';
    mdlBtpBar.className = mdlBroken ? 'lsw-btp-bar is-broken' : 'lsw-btp-bar is-hardened';
    mdlBtpHard.className = mdlBroken ? 'btn btn-xs lsw-btp-btn' : 'btn btn-xs lsw-btp-btn is-hardened';
    mdlBtpShort.className = mdlBroken ? 'btn btn-xs lsw-btp-btn is-broken' : 'btn btn-xs lsw-btp-btn';
    const shownFpr = nullFpr(mdl, mdlBroken ? 'non_kraft' : 'unit_chart');
    const mdlVerdict = villeVerdict(shownFpr);
    const uzBoost = fig(mdl.uz_inv_boost, fixed(2, 'x'));
    const uzBits = fmtSigned(has(mdl.uz_inv_boost) ? Math.log2(mdl.uz_inv_boost) : undefined);
    mdlBtpBadge.textContent = `VILLE ${mdlVerdict} · ${fmtPct(shownFpr)} FPR, LIMIT ${fmtPct(VILLE_ALPHA, 0)}${mdlBroken ? '' : ` (U_Z^-1 = ${uzBoost})`}`;
    mdlBtpBadge.className = `lsw-pill ${mdlVerdict === 'SAFE' ? 'is-live' : mdlVerdict === 'BREACH!' ? 'is-rose' : 'is-amber'}`;
    mdlPhaseEl.textContent = mdl.phase || MISSING;
    mdlKpiGrid.textContent = `${fmtInt(mdl.models_done)} / ${fmtInt(mdl.models_total)}`;
    mdlKpiCollapse.textContent = fig(mdl.kl_collapse_ratio, fixed(1, 'x'));
    mdlKpiUz.textContent = mdlBroken ? `sum 2^-d = ${fmtNum(nonKraftSum(doc), 1)}` : `${uzBoost} (${uzBits}b)`;
    mdlKpiNull.textContent = `${fmtInt(mdl.null_trials_done)} / ${fmtInt(mdl.null_trials_target)}`;
    if (mdl.readout) mdlLeftReadout.textContent = mdl.readout;
    mdlRightReadout.textContent = mdlBroken
      ? `SHORTCUT ACTIVE (Naive Non-Kraft AST depth): the weights 2^-d sum to ${fmtNum(nonKraftSum(doc), 1)} instead of at most 1, which breaks the supermartingale property: ${fmtPct(shownFpr)} false alarms against Ville's limit of ${fmtPct(VILLE_ALPHA, 0)}, in ${fmtInt(mdl.null_trials_done)} GPU null trials.`
      : `HARDENED (Prefix-Free .bdag + UnitChart): the weights sum to at most 1, and false alarms stay at ${fmtPct(nullFpr(mdl, 'plain_bdag'))} and ${fmtPct(shownFpr)} against Ville's limit of ${fmtPct(VILLE_ALPHA, 0)}. Dimensional exclusion boosts true-law SAVI wealth by U_Z^-1 = ${uzBoost} (${uzBits} bits).`;

    // Feed rows (seed from doc.frames + live WS rows)
    renderFeedList(frames);

    // Draw all 10 scientific canvases (5 dual-panel instruments)
    drawKerrManifold(slice);
    drawT0AndSavi(slice);
    drawNssAndModelRace(slice);
    drawEllipsoidExplorer(slice);
    drawDimuonSpectrum(slice);
    drawClsAndLee(slice);
    drawCtrlBab(slice);
    drawCtrlCegis(slice);
    drawMdlPareto(slice);
    drawMdlSavi(slice);
  }

  function renderFeedList(frames) {
    const merged = [];
    const seen = new Set();
    for (const r of state.liveFeedRows) {
      const k = r.key || `${r.ts}|${r.lane}|${r.msg}`;
      if (!seen.has(k)) {
        seen.add(k);
        merged.push(r);
      }
    }
    for (const f of [...frames].reverse()) {
      const k = f.id || `${f.ts_utc}|${f.lane}|${f.summary}`;
      if (!seen.has(k)) {
        seen.add(k);
        merged.push({
          key: k,
          ts: String(f.ts_utc || '').slice(11, 19) || 'SEED',
          lane: String(f.lane || 'SWEEP'),
          msg: String(f.summary || f.kind || ''),
        });
      }
    }
    feedCountEl.textContent = `${merged.length} events (forever append-only)`;
    feedList.textContent = '';
    for (const r of merged.slice(0, 180)) {
      const row = domEl('div', 'lsw-feed-row');
      const ln = String(r.lane || 'SWEEP').toUpperCase();
      const cls =
        ln.includes('C2') ? 'is-c2'
          : ln.includes('C4') ? 'is-c4'
            : ln.includes('C3') ? 'is-c3a'
              : ln.includes('CANARY') ? 'is-canary' : '';
      row.append(
        domEl('span', 'lsw-feed-ts', r.ts || '--:--:--'),
        domEl('span', `lsw-feed-lane ${cls}`.trim(), ln.slice(0, 8)),
        domEl('span', 'lsw-feed-msg', r.msg)
      );
      feedList.appendChild(row);
    }
  }

  function applyIncomingPacket(pkt, tsStr) {
    if (!pkt) return;
    state.wsEventsCount += 1;
    const f = pkt.fields || {};
    const lane = (f.lane || pkt.kind || 'SWEEP').toUpperCase();
    const summary = f.summary || f.msg || pkt.raw;
    state.liveFeedRows.unshift({
      key: `ws-${state.wsEventsCount}-${tsStr}-${summary.slice(0, 24)}`,
      ts: tsStr,
      lane,
      msg: summary,
    });
    if (state.liveFeedRows.length > 400) state.liveFeedRows.length = 400;

    // Immediate optimistic update + debounced authoritative R2 snapshot fetch
    if (state.doc) {
      for (const lab of ['c2', 'c4', 'c3a']) state.doc[lab] ??= {};
      if (pkt.kind === 'c2_event' && f.id) {
        const ev = {
          id: f.id,
          snr: packetNum(f.snr),
          m_raw: packetNum(f.m_raw),
          chi_raw: packetNum(f.chi_raw),
          m_rew: packetNum(f.m_rew),
          chi_rew: packetNum(f.chi_rew),
          a_init_km2: packetNum(f.a_init),
          a_final_km2: packetNum(f.a_final),
          delta_a_km2: packetNum(f.delta_a),
          p_det: packetNum(f.p_det),
          malmquist_w: packetNum(f.w),
          schw_overest_pct: packetNum(f.schw_pct),
          savi_log10_e: packetNum(f.savi_e),
          witness_rational: f.witness || '',
        };
        if (!Array.isArray(state.doc.c2.events)) state.doc.c2.events = [];
        const idx = state.doc.c2.events.findIndex((e) => e.id === ev.id);
        if (idx >= 0) state.doc.c2.events[idx] = ev;
        else state.doc.c2.events.push(ev);
        if (has(packetNum(f.savi_tot))) {
          if (!Array.isArray(state.doc.c2.savi_trajectory)) state.doc.c2.savi_trajectory = [];
          state.doc.c2.savi_trajectory.push({ n: state.doc.c2.savi_trajectory.length, event: ev.id, log10_e: packetNum(f.savi_tot) });
        }
      } else if (pkt.kind === 'c4_nss' && has(packetNum(f.neg_ln_x))) {
        if (!Array.isArray(state.doc.c4.nss_trace)) state.doc.c4.nss_trace = [];
        state.doc.c4.nss_trace.push({
          neg_ln_x: packetNum(f.neg_ln_x),
          weight: packetNum(f.weight),
          ln_z: packetNum(f.ln_z),
          model: f.model || state.doc.c4.active_model,
        });
        if (f.model) state.doc.c4.active_model = f.model;
      } else if (pkt.kind === 'c3a_file' && has(packetNum(f.files_done))) {
        const { c3a } = state.doc;
        c3a.files_done = packetNum(f.files_done);
        c3a.events_scanned = packetNum(f.events) ?? c3a.events_scanned;
        c3a.dimuon_pairs = packetNum(f.pairs) ?? c3a.dimuon_pairs;
        c3a.xrdcp_mb_s = packetNum(f.mb_s) ?? c3a.xrdcp_mb_s;
      } else if (pkt.kind === 'c3a_mc' && has(packetNum(f.trials))) {
        state.doc.c3a.mc_trials_done = packetNum(f.trials);
      }
      renderAll();
    }

    if (f.snapshot === '1' || pkt.kind === 'snapshot' || Date.now() - state.lastRefreshAt > 12000) {
      scheduleSnapshotRefresh();
    }
  }

  function scheduleSnapshotRefresh() {
    if (state.refreshTimer || state.destroyed) return;
    state.refreshTimer = window.setTimeout(() => {
      state.refreshTimer = null;
      fetchSnapshot();
    }, 1500);
  }

  async function fetchSnapshot() {
    if (state.destroyed) return;
    const doc = await loadSnapshot();
    if (doc) {
      state.doc = doc;
      state.lastRefreshAt = Date.now();
      renderAll();
    } else if (!state.doc) {
      revPill.textContent = '/lab-sweep.json COULD NOT BE READ';
    }
  }

  async function seedRecentRoomEvents() {
    try {
      const r = await fetch('/?log=live&room=lab&format=json&limit=180', { cache: 'no-store' });
      if (!r.ok) return;
      const data = await r.json();
      const rows = Array.isArray(data?.events) ? data.events : Array.isArray(data) ? data : [];
      for (const ev of rows) {
        const pkt = parseSweepPacket(ev?.text || '');
        if (!pkt) continue;
        const tsStr = ev?.ts ? new Date(Number(ev.ts)).toISOString().slice(11, 19) : 'HIST';
        state.liveFeedRows.unshift({
          key: `hist-${ev.id || ev.ts}-${pkt.raw.slice(0, 20)}`,
          ts: tsStr,
          lane: (pkt.fields.lane || pkt.kind || 'SWEEP').toUpperCase(),
          msg: pkt.fields.summary || pkt.fields.msg || pkt.raw,
        });
      }
      if (state.doc) renderAll();
    } catch {
      // optional history seed
    }
  }

  function connectWs() {
    if (state.destroyed || state.paused) return;
    try {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${location.host}/?ch=live&room=lab`);
      state.ws = ws;
      ws.addEventListener('open', () => {
        state.wsConnected = true;
        wsPill.textContent = 'WS · LIVE room=lab CONNECTED';
        wsPill.className = 'lsw-pill is-live';
      });
      ws.addEventListener('message', (ev) => {
        let msg;
        try {
          msg = JSON.parse(String(ev.data || ''));
        } catch {
          return;
        }
        const items = Array.isArray(msg?.events) ? msg.events : msg?.text ? [msg] : [];
        for (const item of items) {
          const pkt = parseSweepPacket(item?.text || '');
          if (pkt) {
            const tsStr = item?.ts ? new Date(Number(item.ts)).toISOString().slice(11, 19) : new Date().toISOString().slice(11, 19);
            applyIncomingPacket(pkt, tsStr);
          }
        }
      });
      ws.addEventListener('close', () => {
        state.wsConnected = false;
        state.ws = null;
        if (!state.destroyed && !state.paused) {
          wsPill.textContent = 'WS · RECONNECTING room=lab';
          wsPill.className = 'lsw-pill is-amber';
          state.wsRetryTimer = window.setTimeout(connectWs, 4000);
        }
      });
      ws.addEventListener('error', () => {
        ws.close();
      });
    } catch {
      wsPill.textContent = 'WS · SNAPSHOT MODE';
      wsPill.className = 'lsw-pill';
    }
  }

  // === INTERACTIVE EVENT HANDLERS ===
  btnRefresh.addEventListener('click', () => fetchSnapshot());

  // Wave 3 BREAK THE PHYSICS toggles (Instruments 3, 4, 5) + System Selector + Click-to-Drop
  c3BtpHard.addEventListener('click', () => {
    state.c3aMode = 'hardened';
    renderAll();
  });
  c3BtpShort.addEventListener('click', () => {
    state.c3aMode = 'shortcut';
    renderAll();
  });
  ctrlBtpHard.addEventListener('click', () => {
    state.ctrlMode = 'hardened';
    renderAll();
  });
  ctrlBtpShort.addEventListener('click', () => {
    state.ctrlMode = 'shortcut';
    renderAll();
  });
  mdlBtpHard.addEventListener('click', () => {
    state.mdlMode = 'hardened';
    renderAll();
  });
  mdlBtpShort.addEventListener('click', () => {
    state.mdlMode = 'shortcut';
    renderAll();
  });
  for (const [sid, sb] of Object.entries(ctrlSysBtns)) {
    sb.addEventListener('click', () => {
      state.ctrlSystem = sid;
      renderAll();
    });
  }
  ctrlClearDropsBtn.addEventListener('click', () => {
    state.ctrlDrops = [];
    renderAll();
  });
  babCanvas.addEventListener('click', (e) => {
    const geo = state.babPlotGeo;
    if (!geo || !state.doc) return;
    const rect = babCanvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    if (mx < geo.padL || mx > geo.padL + geo.pw || my < geo.padT || my > geo.padT + geo.ph) return;
    const q0 = Math.max(-0.95, Math.min(0.95, ((mx - geo.padL) / geo.pw) * 2.0 - 1.0));
    const v0 = Math.max(-0.95, Math.min(0.95, (1.0 - (my - geo.padT) / geo.ph) * 2.0 - 1.0));
    state.ctrlDrops.push({ q0, v0 });
    if (state.ctrlDrops.length > 4) state.ctrlDrops = state.ctrlDrops.slice(-4);
    const slice = getEffectiveSlice();
    if (slice) drawCtrlBab(slice);
  });

  dmSlider.addEventListener('input', () => {
    state.dmZp = Number(dmSlider.value) || 0;
    const slice = getEffectiveSlice();
    if (slice) drawEllipsoidExplorer(slice);
  });
  dmReset.addEventListener('click', () => {
    state.dmZp = 0.0;
    dmSlider.value = '0.000';
    const slice = getEffectiveSlice();
    if (slice) drawEllipsoidExplorer(slice);
  });
  dmEfst.addEventListener('click', () => {
    state.dmZp = -0.036;
    dmSlider.value = '-0.036';
    const slice = getEffectiveSlice();
    if (slice) drawEllipsoidExplorer(slice);
  });

  function stopReplayAnim() {
    state.replayPlaying = false;
    btnPlay.textContent = 'REPLAY';
    if (state.replayRaf) {
      cancelAnimationFrame(state.replayRaf);
      state.replayRaf = 0;
    }
  }

  function stepReplay(ts) {
    if (!state.replayPlaying || state.destroyed || state.paused) return;
    const frames = Array.isArray(state.doc?.frames) ? state.doc.frames : [];
    const interval = REDUCED_MOTION ? 650 : 280;
    if (ts - state.replayLastTick >= interval) {
      state.replayLastTick = ts;
      if (state.replayIdx < frames.length - 1) {
        state.replayIdx += 1;
        replaySlider.value = String(state.replayIdx);
        renderAll();
      } else {
        stopReplayAnim();
        return;
      }
    }
    state.replayRaf = requestAnimationFrame(stepReplay);
  }

  btnMode.addEventListener('click', () => {
    stopReplayAnim();
    state.mode = state.mode === 'live' ? 'replay' : 'live';
    btnMode.textContent = state.mode === 'live' ? 'MODE: LIVE' : 'MODE: REPLAY';
    renderAll();
  });

  btnPlay.addEventListener('click', () => {
    const frames = Array.isArray(state.doc?.frames) ? state.doc.frames : [];
    if (frames.length <= 1) return;
    if (state.replayPlaying) {
      stopReplayAnim();
      return;
    }
    state.mode = 'replay';
    btnMode.textContent = 'MODE: REPLAY';
    if (state.replayIdx >= frames.length - 1) state.replayIdx = 0;
    state.replayPlaying = true;
    btnPlay.textContent = 'PAUSE';
    state.replayLastTick = performance.now();
    state.replayRaf = requestAnimationFrame(stepReplay);
  });

  replaySlider.addEventListener('input', () => {
    stopReplayAnim();
    state.mode = 'replay';
    btnMode.textContent = 'MODE: REPLAY';
    state.replayIdx = Number(replaySlider.value) || 0;
    renderAll();
  });

  // Interactive hover on Kerr Manifold
  kerrCanvas.addEventListener('mousemove', (e) => {
    if (!state.c2PointsScreen.length) return;
    const rect = kerrCanvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    let best = null;
    let bestD = 22;
    for (const pt of state.c2PointsScreen) {
      const d = Math.hypot(pt.x - mx, pt.y - my);
      if (d < bestD) {
        bestD = d;
        best = pt.ev;
      }
    }
    const nextId = best ? best.id : null;
    if (nextId !== state.hoveredC2Id) {
      state.hoveredC2Id = nextId;
      if (best) {
        c2Readout.textContent =
          `${best.id} (SNR ${fmtNum(best.snr, 1)}) · Raw (${fmtNum(best.m_raw, 1)} M_sun, chi=${fmtNum(best.chi_raw, 3)}) -> Malmquist w=${fmtNum(best.malmquist_w, 2)} (P_det=${fmtNum(best.p_det, 3)}) -> (${fmtNum(best.m_rew, 1)} M_sun, chi=${fmtNum(best.chi_rew, 3)}) · dA=${fig(best.delta_a_km2, (n) => `${n >= 0 ? '+' : ''}${fmtInt(n)} km^2`)} · Schw bias ${fmtSigned(best.schw_overest_pct, 1, '%')} · witness ${best.witness_rational || MISSING}`;
      }
      const slice = getEffectiveSlice();
      if (slice) drawKerrManifold(slice);
    }
  });

  // Interactive hover on Dimuon Spectrogram
  dimuonCanvas.addEventListener('mousemove', (e) => {
    if (!state.c3BinsScreen.length) return;
    const rect = dimuonCanvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    let best = null;
    let bestDx = 14;
    for (const b of state.c3BinsScreen) {
      const dx = Math.abs(b.x - mx);
      if (dx < bestDx) {
        bestDx = dx;
        best = b;
      }
    }
    if (best !== state.hoveredC3Bin) {
      state.hoveredC3Bin = best;
      if (best) {
        c3LeftReadout.textContent =
          `m_mumu in [${best.mLo.toFixed(2)}, ${best.mHi.toFixed(2)}] GeV (center ${best.mMid.toFixed(2)} GeV) · observed opposite-sign dimuon pairs = ${fmtInt(best.count)}`;
      }
      const slice = getEffectiveSlice();
      if (slice) drawDimuonSpectrum(slice);
    }
  });

  const onResize = () => {
    if (!state.paused && !state.destroyed && state.doc) renderAll();
  };
  window.addEventListener('resize', onResize);

  // Hydrate initial snapshot synchronously before/on first paint to guarantee CLS ~ 0
  if (initialDoc) {
    state.doc = initialDoc;
    state.lastRefreshAt = Date.now();
    renderAll();
  } else {
    await fetchSnapshot();
  }
  seedRecentRoomEvents();
  connectWs();
  state.pollTimer = window.setInterval(() => {
    if (!state.paused && !state.destroyed) fetchSnapshot();
  }, 15000);

  return {
    setPaused(nextPaused) {
      const p = Boolean(nextPaused);
      if (p === state.paused) return;
      state.paused = p;
      if (p) {
        stopReplayAnim();
        if (state.ws) {
          state.ws.close();
          state.ws = null;
        }
        if (state.wsRetryTimer) {
          clearTimeout(state.wsRetryTimer);
          state.wsRetryTimer = null;
        }
      } else {
        fetchSnapshot();
        connectWs();
      }
    },
    destroy() {
      state.destroyed = true;
      stopReplayAnim();
      window.removeEventListener('resize', onResize);
      if (state.pollTimer) clearInterval(state.pollTimer);
      if (state.refreshTimer) clearTimeout(state.refreshTimer);
      if (state.wsRetryTimer) clearTimeout(state.wsRetryTimer);
      if (state.ws) state.ws.close();
    },
  };
}
