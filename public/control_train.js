// Lazy-loaded "Training now" live pendulum & cart-pole watcher, the page #control/training.
// Connects to room `lab` (module `watch:swing`) via watch_feed.js. Pure Canvas2D, strict CSP, zero green verdicts for running jobs.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

const { createRuns, followWatch, standing } = await import(assetUrl('./watch_feed.js'));

export const TRAIN_TITLE = 'TRAINING NOW · PENDULUM & CART-POLE';
export const UNFINISHED_BADGE = 'UNFINISHED';
export const UNFINISHED_GUARD = 'Numbers here come from runs that are still going. Nobody may change a pass mark because of them.';
export const MODEL_LIMITS = 'Model limits: idealised pendulum without friction, with a perfect motor, no delay, and one decision every 0.2 time units. The quick map is a sampled check, not a proof.';
export const MAP_LABEL = 'Quick check map (sampled, not proved)';
export const EMPTY_MESSAGE = 'No run yet.';

export const MARKS_HEAD = 'GOALS FIXED BEFORE THE RUNS · NOT RESULTS, AND NEVER JUDGED ON THIS PAGE';

export const PASS_MARKS = [
  { id: 'S1', text: 'A network with at most 5,001 whole-number weights lifts the pendulum from every start near hanging still and from at least 85% of all states, keeps it within 0.3 of the top under pushes of at least 0.005 on at most 400,000 cells, and two independent exact programs agree on every cell.' },
  { id: 'S2', text: 'A hand-designed rule, a full table, a decision tree, and a small table of the same memory are checked on the same cells with the same tuning effort and shown side by side.' },
  { id: 'S3a/S3b', text: 'Lean proves for the real pendulum equation that a passing cell check guarantees every motion reaches and stays at the top, and checks the cells reachable from hanging still inside its own kernel.' },
  { id: 'S4', text: 'For the cart with a pole, an initial measurement tests whether any small box of starts holds together before the stage-two marks are fixed.' },
  { id: 'S5', text: 'Five trainings with different starting seeds are run, reporting the worst, middle, and best outcomes and how many meet S1.' },
];

export const MAP_ROWS = 32;
export const MAP_COLS = 48;
const MAX_48BIT = 281474976710655; // 2^48 - 1 (exact in IEEE-754 double)
const OMEGA_MAX = 2.5;
const U_MAX_PENDULUM = 0.4;
const TARGET_HALF = 0.15;
const START_HALF = 0.05;

const RIVAL_SPECS = [
  { key: 'rival_table', label: 'full table', shortLabel: 'table', color: '#c084fc', swClass: 'ctr-sw-table' },
  { key: 'rival_hand', label: 'hand rule', shortLabel: 'hand', color: '#f472b6', swClass: 'ctr-sw-hand' },
  { key: 'rival_tree', label: 'tree', shortLabel: 'tree', color: '#94a3b8', swClass: 'ctr-sw-tree' },
  { key: 'rival_small_table', label: 'small table', shortLabel: 'small', color: '#fb923c', swClass: 'ctr-sw-small' },
];
const RIVAL_KEYS = new Set(RIVAL_SPECS.map((r) => r.key));

const METRIC_LABELS = {
  sim_pct: 'sim',
  sure_pct: 'quick check',
  start_box: 'start box',
  weights: 'weights',
  seed: 'seed',
  cells: 'cells',
  episode: 'episode',
  step: 'step',
  loss: 'loss',
};

const INK_0 = '#eef2f8';
const INK_1 = '#c5cedb';
const INK_2 = '#7d889c';
const AMBER = '#fbbf24';
const SKY = '#38bdf8';
const ICE = '#dbeafe';

/** Decodes bit `col` (0 <= col < 48) from a 48-bit integer without 32-bit JS bitwise truncation. */
export function decodeMapBit(rowVal, col) {
  if (!Number.isFinite(rowVal) || rowVal < 0 || rowVal > MAX_48BIT) return false;
  if (!Number.isInteger(col) || col < 0 || col >= MAP_COLS) return false;
  const n = BigInt(Math.trunc(rowVal));
  return ((n >> BigInt(col)) & 1n) === 1n;
}

/** Decodes up to 32 rows of 48-bit packed integers into Uint8Array rows (0 or 1 per cell). */
export function decodeMapRows(mapSeries, rows = MAP_ROWS, cols = MAP_COLS) {
  if (!Array.isArray(mapSeries)) return [];
  const count = Math.min(rows, mapSeries.length);
  const out = [];
  for (let r = 0; r < count; r++) {
    const entry = mapSeries[r];
    const raw = Array.isArray(entry) ? entry[0] : entry;
    const valid = Number.isFinite(raw) && raw >= 0 && raw <= MAX_48BIT;
    const bits = valid ? BigInt(Math.trunc(raw)) : 0n;
    const row = new Uint8Array(cols);
    for (let c = 0; c < cols; c++) {
      row[c] = Number((bits >> BigInt(c)) & 1n);
    }
    out.push(row);
  }
  return out;
}

/** Counts lit cells in a decoded map grid. */
export function summarizeMapGrid(grid) {
  let lit = 0;
  let total = 0;
  for (const row of grid) {
    total += row.length;
    for (let c = 0; c < row.length; c++) lit += row[c] ? 1 : 0;
  }
  return { lit, total, pct: total > 0 ? (100 * lit) / total : 0 };
}

/** Merges scalar `num` fields from latest `state` and latest `last` line (`last` wins on overlap). */
export function mergedNum(run) {
  return { ...(run?.state?.num || {}), ...(run?.last?.num || {}) };
}

/** True when the run represents a cart-pole trajectory rather than a single pendulum. */
export function isCartPoleRun(run) {
  if (!run) return false;
  if (typeof run.run === 'string' && run.run.startsWith('swing-cart')) return true;
  const num = mergedNum(run);
  return num.mode === 'cartpole' || num.mode === 'cart-pole';
}

/** Parses `run.state.series.path` into typed pendulum or cart-pole trajectory samples. */
export function parsePathPoints(run) {
  const mode = isCartPoleRun(run) ? 'cartpole' : 'pendulum';
  const raw = run?.state?.series?.path;
  if (!Array.isArray(raw) || raw.length === 0) return { mode, points: [] };
  const points = [];
  for (const row of raw) {
    if (!Array.isArray(row) || row.length < 2) continue;
    if (mode === 'cartpole') {
      const [t, x, theta = Math.PI, u = 0] = row;
      if ([t, x, theta, u].every(Number.isFinite)) points.push({ t, x, theta, u });
    } else {
      const [t, theta, omega = 0, u = 0] = row;
      if ([t, theta, omega, u].every(Number.isFinite)) points.push({ t, theta, omega, u });
    }
  }
  return { mode, points };
}

/** Samples a looping trajectory at `elapsedSec`, holding briefly on the final frame before repeating. */
export function samplePathAt(parsed, elapsedSec) {
  const pts = parsed?.points || [];
  if (pts.length === 0) return { index: -1, point: null };
  if (pts.length === 1) return { index: 0, point: pts[0] };
  const t0 = pts[0].t;
  const tEnd = pts[pts.length - 1].t;
  const span = Math.max(0.4, tEnd > t0 ? tEnd - t0 : (pts.length - 1) * 0.2);
  const hold = 0.7;
  const cycle = span + hold;
  const pos = ((elapsedSec % cycle) + cycle) % cycle;
  if (pos >= span) return { index: pts.length - 1, point: pts[pts.length - 1] };
  const targetT = t0 + pos;
  let i = 0;
  while (i < pts.length - 2 && pts[i + 1].t < targetT) i++;
  const a = pts[i];
  const b = pts[i + 1];
  const dt = b.t - a.t;
  const frac = dt > 1e-9 ? Math.max(0, Math.min(1, (targetT - a.t) / dt)) : 0;
  const lerp = (u, v) => u + (v - u) * frac;
  // Shortest angular delta across +-pi wrap so pendulum rod does not teleport across the screen.
  let dTheta = b.theta - a.theta;
  while (dTheta > Math.PI) dTheta -= 2 * Math.PI;
  while (dTheta < -Math.PI) dTheta += 2 * Math.PI;
  const theta = a.theta + dTheta * frac;
  if (parsed.mode === 'cartpole') {
    return { index: i, point: { t: lerp(a.t, b.t), x: lerp(a.x, b.x), theta, u: a.u } };
  }
  return { index: i, point: { t: lerp(a.t, b.t), theta, omega: lerp(a.omega, b.omega), u: a.u } };
}

function fmtSigned(v, digits = 2) {
  if (!Number.isFinite(v)) return '—';
  const sign = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${sign}${Math.abs(v).toFixed(digits)}`;
}

function fmtMinutes(m) {
  if (!Number.isFinite(m) || m < 0) return null;
  if (m >= 10 || Math.abs(m - Math.round(m)) < 0.05) {
    const r = Math.round(m);
    return `${r} ${r === 1 ? 'minute' : 'minutes'}`;
  }
  return `${m.toFixed(1)} minutes`;
}

/** Formats the caption and live readout beneath the moving pendulum / cart-pole canvas. */
export function formatPendulumCaption(run, point, mode) {
  const num = mergedNum(run);
  let headline = '';
  const mins = Number.isFinite(num.minutes)
    ? num.minutes
    : Number.isFinite(num.elapsed_s)
      ? num.elapsed_s / 60
      : null;
  const minText = mins !== null ? fmtMinutes(mins) : null;
  if (minText) {
    headline = `network after ${minText} of training`;
  } else if (run?.last?.part) {
    headline = `part: ${run.last.part}`;
  } else {
    headline = 'awaiting trajectory snapshot';
  }
  if (!point) return { headline, telemetry: 'no path yet' };
  const telemetry = mode === 'cartpole'
    ? `t=${point.t.toFixed(2)} · x=${fmtSigned(point.x, 2)} · θ=${fmtSigned(point.theta, 2)} · u=${fmtSigned(point.u, 2)}`
    : `t=${point.t.toFixed(2)} · θ=${fmtSigned(point.theta, 2)} · ω=${fmtSigned(point.omega, 2)} · u=${fmtSigned(point.u, 2)}`;
  return { headline, telemetry };
}

/** Extracts simulation and quick-check curves plus any competitor baselines, normalized to 0..100%. */
export function extractCurvesAndRivals(run) {
  const series = run?.state?.series || {};
  const num = mergedNum(run);
  const toPts = (arr) => {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const r = arr[i];
      if (!Array.isArray(r) || r.length === 0) continue;
      const x = r.length >= 2 ? r[0] : i;
      const y = r.length >= 2 ? r[1] : r[0];
      if (Number.isFinite(x) && Number.isFinite(y)) out.push([x, y]);
    }
    return out;
  };
  const rawSim = toPts(series.curve_sim);
  const rawSure = toPts(series.curve_sure);
  const rawRivals = RIVAL_SPECS
    .filter((spec) => Number.isFinite(num[spec.key]))
    .map((spec) => ({ ...spec, value: num[spec.key] }));

  const allY = [...rawSim.map((p) => p[1]), ...rawSure.map((p) => p[1]), ...rawRivals.map((r) => r.value)];
  const maxY = allY.length ? Math.max(...allY) : 0;
  const scale = maxY > 0 && maxY <= 1 ? 100 : 1;

  const curveSim = rawSim.map(([x, y]) => [x, Math.max(0, Math.min(100, y * scale))]);
  const curveSure = rawSure.map(([x, y]) => [x, Math.max(0, Math.min(100, y * scale))]);
  const rivals = rawRivals.map((r) => ({ ...r, pct: Math.max(0, Math.min(100, r.value * scale)) }));

  const allX = [...curveSim.map((p) => p[0]), ...curveSure.map((p) => p[0])];
  const xMin = allX.length ? Math.min(...allX) : 0;
  const xMax = allX.length ? Math.max(...allX) : 1;
  return { curveSim, curveSure, rivals, xMin, xMax: xMax > xMin ? xMax : xMin + 1 };
}

/** Places horizontal reference labels vertically without overlap inside [yTop, yBottom]. */
export function layoutRivalLabels(items, yTop, yBottom, minGap = 14) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const sorted = items
    .map((item) => ({ ...item, labelY: Math.max(yTop, Math.min(yBottom, item.lineY)) }))
    .sort((a, b) => a.lineY - b.lineY);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].labelY - sorted[i - 1].labelY < minGap) {
      sorted[i].labelY = sorted[i - 1].labelY + minGap;
    }
  }
  const overflow = sorted[sorted.length - 1].labelY - yBottom;
  if (overflow > 0) {
    sorted[sorted.length - 1].labelY = yBottom;
    for (let i = sorted.length - 2; i >= 0; i--) {
      sorted[i].labelY = Math.min(sorted[i].labelY, sorted[i + 1].labelY - minGap);
    }
    if (sorted[0].labelY < yTop) {
      const shift = yTop - sorted[0].labelY;
      for (const s of sorted) s.labelY = Math.min(yBottom, s.labelY + shift);
    }
  }
  return sorted;
}

/** CSS status class for `standing(run)` — strictly never green. */
export function standingClass(text) {
  if (text === 'RUNNING · UNFINISHED') return 'ctr-st-run';
  if (text === 'NO SIGNAL FOR 10 MINUTES') return 'ctr-st-stale';
  if (text === 'RUN ENDED · NOT JUDGED HERE') return 'ctr-st-end';
  if (text === 'RUN FAILED') return 'ctr-st-fail';
  return 'ctr-st-stop';
}

/** Extracts displayable scalar metrics from `run.state.num` / `run.last.num` without verdicts. */
export function extractMetricItems(run) {
  const num = mergedNum(run);
  const priority = ['sim_pct', 'sure_pct', 'start_box', 'weights', 'seed', 'cells'];
  const keys = [
    ...priority.filter((k) => num[k] !== undefined),
    ...Object.keys(num).filter((k) => !priority.includes(k) && !RIVAL_KEYS.has(k) && k !== 'mode' && k !== 'minutes' && k !== 'elapsed_s' && k !== 'track'),
  ];
  const out = [];
  for (const key of keys) {
    const val = num[key];
    let formatted;
    if (key === 'sim_pct' || key === 'sure_pct') {
      formatted = Number.isFinite(val) ? `${val.toFixed(1)}%` : String(val);
    } else if (key === 'start_box') {
      if (val === 1) formatted = 'covered (sampled)';
      else if (val === 0) formatted = 'open (sampled)';
      else formatted = String(val);
    } else if (key === 'weights' || key === 'cells') {
      formatted = Number.isFinite(val) ? Math.round(val).toLocaleString('en-US') : String(val);
    } else if (Number.isFinite(val)) {
      formatted = Number.isInteger(val) ? String(val) : Number(val.toFixed(3)).toString();
    } else {
      formatted = String(val);
    }
    out.push({ key, label: METRIC_LABELS[key] || key.replaceAll('_', ' '), value: formatted });
  }
  return out;
}

function ensureControlTrainCss(doc) {
  if (!doc?.head) return Promise.resolve();
  const existing = doc.getElementById('control-train-css-link');
  if (existing) return Promise.resolve();
  const link = doc.createElement('link');
  link.id = 'control-train-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/control_train.css');
  const loaded = new Promise((resolve) => {
    let tid = 0;
    const done = () => { clearTimeout(tid); resolve(); };
    link.addEventListener?.('load', done, { once: true });
    link.addEventListener?.('error', done, { once: true });
    tid = setTimeout(done, 200);
    tid?.unref?.();
  });
  doc.head.appendChild(link);
  return loaded;
}

function sizeCanvas(cv, win) {
  const dpr = Math.min((win?.devicePixelRatio) || 1, 2);
  const rect = typeof cv.getBoundingClientRect === 'function' ? cv.getBoundingClientRect() : { width: 360, height: 220 };
  const w = Math.max(200, Math.floor(rect.width || 360));
  const h = Math.max(140, Math.floor(rect.height || 220));
  const pw = Math.floor(w * dpr);
  const ph = Math.floor(h * dpr);
  if (cv.width !== pw || cv.height !== ph) {
    cv.width = pw;
    cv.height = ph;
  }
  return { w, h, dpr };
}

function drawLabelPlate(ctx, text, x, y, color, maxW, fontPx, fontStr) {
  ctx.font = fontStr;
  const tw = ctx.measureText(text).width;
  const lx = Math.max(3, Math.min(x, maxW - tw - 5));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
  ctx.fillRect(lx - 2, y - fontPx + 1, tw + 4, fontPx + 3);
  ctx.fillStyle = color;
  ctx.fillText(text, lx, y);
}

/** Draws Panel 1: moving pendulum (or cart-pole) with upright cone and motor torque / force bar. */
export function drawMotionPanel(ctx, w, h, parsed, sample, fontPx = 11) {
  const font = `${fontPx}px "Google Sans Code", ui-monospace, monospace`;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const pts = parsed?.points || [];
  const p = sample?.point;
  if (!p) {
    ctx.font = font;
    ctx.fillStyle = INK_2;
    ctx.fillText('waiting for state snapshot…', 12, Math.floor(h / 2));
    return;
  }

  const barH = 26;
  const stageH = h - barH - 8;

  if (parsed.mode === 'cartpole') {
    const maxAbsX = Math.max(2.4, ...pts.map((q) => Math.abs(q.x) * 1.15));
    const trackL = 24;
    const trackR = w - 24;
    const trackY = Math.round(stageH * 0.62) + 0.5;
    const toX = (xv) => (trackL + trackR) * 0.5 + (xv / maxAbsX) * ((trackR - trackL) * 0.46);
    const poleL = Math.max(34, Math.min(stageH * 0.46, 72));

    // Track line and physical end stops
    ctx.strokeStyle = '#334057';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(trackL, trackY);
    ctx.lineTo(trackR, trackY);
    ctx.moveTo(trackL, trackY - 12);
    ctx.lineTo(trackL, trackY + 12);
    ctx.moveTo(trackR, trackY - 12);
    ctx.lineTo(trackR, trackY + 12);
    ctx.stroke();

    // Center mark
    ctx.strokeStyle = '#1f2735';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(toX(0), trackY - 8);
    ctx.lineTo(toX(0), trackY + 8);
    ctx.stroke();

    const cx = toX(p.x);
    const cartW = 34;
    const cartH = 16;

    // Upright target cone |theta| <= 0.15 above cart pivot
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.moveTo(cx, trackY - cartH * 0.5);
    ctx.arc(cx, trackY - cartH * 0.5, poleL * 1.05, -Math.PI / 2 - TARGET_HALF, -Math.PI / 2 + TARGET_HALF);
    ctx.closePath();
    ctx.fill();

    // Cart body
    ctx.fillStyle = '#111621';
    ctx.strokeStyle = INK_1;
    ctx.lineWidth = 1.5;
    ctx.fillRect(cx - cartW / 2, trackY - cartH / 2, cartW, cartH);
    ctx.strokeRect(cx - cartW / 2, trackY - cartH / 2, cartW, cartH);

    // Pole (theta = 0 upright)
    const py0 = trackY - cartH * 0.5;
    const bx = cx + poleL * Math.sin(p.theta);
    const by = py0 - poleL * Math.cos(p.theta);
    ctx.strokeStyle = ICE;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx, py0);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.fillStyle = SKY;
    ctx.beginPath();
    ctx.arc(bx, by, 5, 0, Math.PI * 2);
    ctx.fill();

    // Force arrow u attached to cart
    const maxU = Math.max(1, ...pts.map((q) => Math.abs(q.u)));
    const arrowLen = (p.u / maxU) * 42;
    if (Math.abs(arrowLen) > 2) {
      const ay = trackY;
      const sx = p.u > 0 ? cx + cartW / 2 + 2 : cx - cartW / 2 - 2;
      const ex = sx + arrowLen;
      ctx.strokeStyle = AMBER;
      ctx.fillStyle = AMBER;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, ay);
      ctx.lineTo(ex, ay);
      ctx.stroke();
      const dir = Math.sign(arrowLen);
      ctx.beginPath();
      ctx.moveTo(ex, ay);
      ctx.lineTo(ex - dir * 6, ay - 4);
      ctx.lineTo(ex - dir * 6, ay + 4);
      ctx.closePath();
      ctx.fill();
    }

    drawLabelPlate(ctx, 'cart-pole · θ=0 upright', 6, fontPx + 4, INK_2, w, fontPx, font);
    drawTorqueBar(ctx, w, h - barH, p.u, maxU, 'force u', fontPx, font);
    return;
  }

  // Pendulum stage: theta = 0 upright (12 o'clock), theta = +-pi hanging straight down (6 o'clock)
  const cx = Math.floor(w * 0.5);
  const cy = Math.floor(stageH * 0.52);
  const L = Math.max(36, Math.min(cx - 26, stageH * 0.42));

  // Reference circle & axes
  ctx.strokeStyle = '#151c27';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, L, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#1f2735';
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(cx, cy - L - 8);
  ctx.lineTo(cx, cy + L + 8);
  ctx.stroke();
  ctx.setLineDash([]);

  // Upright target cone |theta| <= 0.15 around 12 o'clock
  ctx.fillStyle = 'rgba(56, 189, 248, 0.15)';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, L + 6, -Math.PI / 2 - TARGET_HALF, -Math.PI / 2 + TARGET_HALF);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, L + 6, -Math.PI / 2 - TARGET_HALF, -Math.PI / 2 + TARGET_HALF);
  ctx.stroke();

  // Faint trajectory arc of bob up to current sample
  const endIdx = Math.max(0, Math.min(pts.length - 1, sample.index));
  if (endIdx > 0) {
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.28)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i <= endIdx; i++) {
      const tx = cx + L * Math.sin(pts[i].theta);
      const ty = cy - L * Math.cos(pts[i].theta);
      if (i === 0) ctx.moveTo(tx, ty);
      else ctx.lineTo(tx, ty);
    }
    ctx.stroke();
  }

  // Motor torque arc around pivot (positive u = clockwise in increasing theta)
  const uNorm = Math.max(-1, Math.min(1, p.u / U_MAX_PENDULUM));
  if (Math.abs(uNorm) > 0.04) {
    const arcR = Math.max(16, L * 0.34);
    const startA = -Math.PI / 2;
    const sweep = uNorm * 1.45;
    const endA = startA + sweep;
    ctx.strokeStyle = AMBER;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, arcR, startA, endA, sweep < 0);
    ctx.stroke();
    // Arrowhead tangent at endA
    const ax = cx + arcR * Math.cos(endA);
    const ay = cy + arcR * Math.sin(endA);
    const tanA = endA + (sweep > 0 ? Math.PI / 2 : -Math.PI / 2);
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - 6 * Math.cos(tanA - 0.5), ay - 6 * Math.sin(tanA - 0.5));
    ctx.lineTo(ax - 6 * Math.cos(tanA + 0.5), ay - 6 * Math.sin(tanA + 0.5));
    ctx.closePath();
    ctx.fill();
  }

  // Rod & bob
  const bx = cx + L * Math.sin(p.theta);
  const by = cy - L * Math.cos(p.theta);
  ctx.strokeStyle = ICE;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(bx, by);
  ctx.stroke();

  ctx.fillStyle = '#0a0d13';
  ctx.strokeStyle = INK_1;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = SKY;
  ctx.beginPath();
  ctx.arc(bx, by, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK_0;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  drawLabelPlate(ctx, 'upright |θ|≤0.15', cx + 10, Math.max(fontPx + 3, cy - L - 2), SKY, w, fontPx, font);
  drawLabelPlate(ctx, 'hanging ±π', cx + 10, Math.min(stageH - 3, cy + L + fontPx), INK_2, w, fontPx, font);
  drawTorqueBar(ctx, w, h - barH, p.u, U_MAX_PENDULUM, 'torque u', fontPx, font);
}

function drawTorqueBar(ctx, w, yTop, u, uMax, label, fontPx, font) {
  const padL = 70;
  const padR = 54;
  const bw = Math.max(50, w - padL - padR);
  const midX = padL + bw * 0.5;
  const barY = yTop + 8;
  const barH = 8;

  ctx.fillStyle = '#0a0d13';
  ctx.fillRect(padL, barY, bw, barH);
  ctx.strokeStyle = '#1f2735';
  ctx.lineWidth = 1;
  ctx.strokeRect(padL + 0.5, barY + 0.5, bw - 1, barH - 1);

  const frac = Math.max(-1, Math.min(1, uMax > 0 ? u / uMax : 0));
  const fillW = Math.abs(frac) * (bw * 0.5);
  ctx.fillStyle = AMBER;
  ctx.fillRect(frac >= 0 ? midX : midX - fillW, barY + 1, fillW, barH - 2);

  ctx.strokeStyle = INK_2;
  ctx.beginPath();
  ctx.moveTo(Math.round(midX) + 0.5, barY - 2);
  ctx.lineTo(Math.round(midX) + 0.5, barY + barH + 2);
  ctx.stroke();

  ctx.font = font;
  ctx.fillStyle = INK_2;
  ctx.fillText(label, 6, barY + barH);
  ctx.fillStyle = INK_1;
  ctx.fillText(fmtSigned(u, 2), padL + bw + 6, barY + barH);
}

/** Draws Panel 2: 32x48 quick-check map (theta in [-pi, pi] across, omega in [-2.5, 2.5] up). */
export function drawMapPanel(ctx, w, h, grid, fontPx = 11) {
  const font = `${fontPx}px "Google Sans Code", ui-monospace, monospace`;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const padL = 44;
  const padR = 10;
  const padT = fontPx + 10;
  const padB = fontPx + 12;
  const pw = Math.max(48, w - padL - padR);
  const ph = Math.max(32, h - padT - padB);

  // Dark base for unchecked / uncertain cells
  ctx.fillStyle = '#0a0d12';
  ctx.fillRect(padL, padT, pw, ph);

  const rows = grid.length || MAP_ROWS;
  const cols = (grid[0]?.length) || MAP_COLS;
  const cellW = pw / cols;
  const cellH = ph / rows;

  if (grid.length > 0) {
    // Neutral ice-blue/white for quick-check sure cells (never green)
    ctx.fillStyle = '#cfe8ff';
    for (let r = 0; r < grid.length; r++) {
      const row = grid[r];
      const py = padT + ph - (r + 1) * cellH;
      for (let c = 0; c < row.length; c++) {
        if (row[c]) {
          ctx.fillRect(padL + c * cellW, py, Math.ceil(cellW), Math.ceil(cellH));
        }
      }
    }
  } else {
    ctx.font = font;
    ctx.fillStyle = INK_2;
    ctx.fillText('no map snapshot yet', padL + 8, padT + Math.floor(ph / 2));
  }

  // Subtle axes at theta = 0 and omega = 0
  const toX = (theta) => padL + ((theta + Math.PI) / (2 * Math.PI)) * pw;
  const toY = (omega) => padT + ((OMEGA_MAX - omega) / (2 * OMEGA_MAX)) * ph;

  ctx.strokeStyle = 'rgba(125, 136, 156, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(Math.round(toX(0)) + 0.5, padT);
  ctx.lineTo(Math.round(toX(0)) + 0.5, padT + ph);
  ctx.moveTo(padL, Math.round(toY(0)) + 0.5);
  ctx.lineTo(padL + pw, Math.round(toY(0)) + 0.5);
  ctx.stroke();

  // Upright target box |theta|, |omega| <= 0.15 at center (0, 0)
  const tx1 = toX(-TARGET_HALF);
  const tx2 = toX(TARGET_HALF);
  const ty1 = toY(TARGET_HALF);
  const ty2 = toY(-TARGET_HALF);
  ctx.strokeStyle = SKY;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(tx1, ty1, Math.max(4, tx2 - tx1), Math.max(4, ty2 - ty1));

  // Hanging-still start box |theta +- pi| <= 0.05, |omega| <= 0.05 (wraps across left & right edges)
  const sy1 = toY(START_HALF);
  const sy2 = toY(-START_HALF);
  const swPx = Math.max(4, toX(-Math.PI + START_HALF) - padL);
  const shPx = Math.max(6, sy2 - sy1);
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.8;
  ctx.strokeRect(padL + 0.5, sy1, swPx, shPx);
  ctx.strokeRect(padL + pw - swPx - 0.5, sy1, swPx, shPx);

  // Plot frame
  ctx.strokeStyle = '#1f2735';
  ctx.lineWidth = 1;
  ctx.strokeRect(padL + 0.5, padT + 0.5, pw - 1, ph - 1);

  // Axis & box annotations
  drawLabelPlate(ctx, 'ω +2.5', 2, padT + fontPx - 2, INK_2, w, fontPx, font);
  drawLabelPlate(ctx, '0', 14, toY(0) + fontPx * 0.35, INK_2, w, fontPx, font);
  drawLabelPlate(ctx, '−2.5', 2, padT + ph, INK_2, w, fontPx, font);
  drawLabelPlate(ctx, '−π', padL, h - 3, INK_2, w, fontPx, font);
  drawLabelPlate(ctx, '0 (up)', toX(0) - 18, h - 3, SKY, w, fontPx, font);
  drawLabelPlate(ctx, '+π', padL + pw - 16, h - 3, INK_2, w, fontPx, font);
  drawLabelPlate(ctx, 'start ±π', padL + 4, fontPx + 1, AMBER, w, fontPx, font);
  drawLabelPlate(ctx, 'target |θ|,|ω|≤0.15', toX(0) - 46, fontPx + 1, SKY, w, fontPx, font);
}

/** Draws Panel 3: simulation vs quick-check curves plus fixed horizontal competitor lines. */
export function drawCurvesPanel(ctx, w, h, data, fontPx = 11) {
  const font = `${fontPx}px "Google Sans Code", ui-monospace, monospace`;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const hasRivals = data.rivals.length > 0;
  const padL = 40;
  const padR = hasRivals ? Math.min(96, Math.max(76, Math.floor(w * 0.24))) : 10;
  const padT = fontPx + 8;
  const padB = fontPx + 12;
  const pw = Math.max(48, w - padL - padR);
  const ph = Math.max(32, h - padT - padB);

  const toX = (xv) => padL + ((xv - data.xMin) / (data.xMax - data.xMin)) * pw;
  const toY = (pct) => padT + ((100 - Math.max(0, Math.min(100, pct))) / 100) * ph;

  // Grid lines at 0, 25, 50, 75, 100%
  ctx.strokeStyle = '#151c27';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const pct of [0, 25, 50, 75, 100]) {
    const gy = Math.round(toY(pct)) + 0.5;
    ctx.moveTo(padL, gy);
    ctx.lineTo(padL + pw, gy);
  }
  ctx.stroke();

  // S1 reference threshold line (85%) in subtle neutral slate (never green)
  const y85 = Math.round(toY(85)) + 0.5;
  ctx.strokeStyle = 'rgba(125, 136, 156, 0.35)';
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(padL, y85);
  ctx.lineTo(padL + pw, y85);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const pct of [100, 50, 0]) {
    drawLabelPlate(ctx, `${pct}%`, 2, toY(pct) + fontPx * 0.35, INK_2, w, fontPx, font);
  }

  // Competitor horizontal dashed lines with collision-free labels placed in dedicated right gutter
  const placedRivals = layoutRivalLabels(
    data.rivals.map((r) => ({ ...r, lineY: toY(r.pct) })),
    padT + fontPx,
    padT + ph - 2,
    fontPx + 4
  );
  for (const r of placedRivals) {
    const ly = Math.round(r.lineY) + 0.5;
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, ly);
    ctx.lineTo(padL + pw, ly);
    ctx.stroke();
    ctx.setLineDash([]);
    // Subtle connector from right plot edge to nudged label if shifted
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL + pw, ly);
    ctx.lineTo(padL + pw + 4, r.labelY - fontPx * 0.3);
    ctx.stroke();
    const lbl = `${r.shortLabel || r.label} ${r.pct.toFixed(0)}%`;
    drawLabelPlate(ctx, lbl, padL + pw + 6, r.labelY, r.color, w, fontPx, font);
  }

  // Shaded gap between curve_sim and curve_sure when both share >= 2 points
  if (data.curveSim.length >= 2 && data.curveSure.length >= 2) {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.08)';
    ctx.beginPath();
    data.curveSim.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(toX(x), toY(y));
      else ctx.lineTo(toX(x), toY(y));
    });
    for (let i = data.curveSure.length - 1; i >= 0; i--) {
      ctx.lineTo(toX(data.curveSure[i][0]), toY(data.curveSure[i][1]));
    }
    ctx.closePath();
    ctx.fill();
  }

  const strokeCurve = (pts, color, dash, lw) => {
    if (pts.length === 0) return;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lw;
    ctx.setLineDash(dash);
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(toX(pts[0][0]), toY(pts[0][1]), 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.setLineDash([]);
      return;
    }
    ctx.beginPath();
    pts.forEach(([x, y], i) => {
      if (i === 0) ctx.moveTo(toX(x), toY(y));
      else ctx.lineTo(toX(x), toY(y));
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const last = pts[pts.length - 1];
    ctx.beginPath();
    ctx.arc(toX(last[0]), toY(last[1]), 3, 0, Math.PI * 2);
    ctx.fill();
  };

  // curve_sim: dashed amber ("works in simulation"), curve_sure: solid sky-blue ("holds in the quick check")
  strokeCurve(data.curveSim, AMBER, [6, 3], 1.8);
  strokeCurve(data.curveSure, SKY, [], 2.2);

  if (data.curveSim.length === 0 && data.curveSure.length === 0 && data.rivals.length === 0) {
    ctx.font = font;
    ctx.fillStyle = INK_2;
    ctx.fillText('waiting for curve points…', padL + 8, padT + Math.floor(ph / 2));
  }

  // Plot frame & x-axis ticks
  ctx.strokeStyle = '#1f2735';
  ctx.lineWidth = 1;
  ctx.strokeRect(padL + 0.5, padT + 0.5, pw - 1, ph - 1);

  drawLabelPlate(ctx, 'sim vs quick-check (%)', padL + 2, fontPx + 1, INK_1, w, fontPx, font);
  drawLabelPlate(ctx, String(Math.round(data.xMin)), padL, h - 3, INK_2, w, fontPx, font);
  drawLabelPlate(ctx, String(Math.round(data.xMax)), padL + pw - 24, h - 3, INK_2, w, fontPx, font);
}

/**
 * Mounts the "Training now" section. `onRunning` gets the words for a run that is going on right now, or ''.
 * While the page is not shown (`setShown`) it keeps listening and draws nothing.
 */
export function mountControlTrain(
  rootEl,
  {
    shown = true,
    onRunning = () => {},
    follow = followWatch,
    runs = createRuns(),
    nowFn = () => Date.now() / 1000,
    doc = globalThis.document,
    win = globalThis.window,
    autoFollow = true,
  } = {}
) {
  if (!rootEl || !doc) return null;
  const cssReady = ensureControlTrainCss(doc);

  const existing = rootEl.querySelector?.('#ctrl-train-sec');
  if (existing) existing.remove();

  const el = (tag, cls, text) => {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const sec = el('section', 'ctrl-train-sec');
  sec.id = 'ctrl-train-sec';
  sec.setAttribute('aria-label', 'Training now: pendulum and cart-pole');

  // 1. Header + Unfinished badge + Plan commit + Connection status
  const hdr = el('div', 'ctr-hdr');
  const hdrL = el('div', 'ctr-hdr-left');
  const titleEl = el('h2', 'ctr-title', TRAIN_TITLE);
  const badgeEl = el('span', 'ctr-badge-unfinished', UNFINISHED_BADGE);
  badgeEl.id = 'ctrl-train-unfinished';
  hdrL.append(titleEl, badgeEl);

  const hdrR = el('div', 'ctr-hdr-right');
  const planEl = el('span', 'ctr-plan-pill');
  planEl.id = 'ctrl-train-plan';
  const planLbl = doc.createTextNode('Plan commit:');
  const planValEl = el('strong', '', 'pending');
  planEl.append(planLbl, planValEl);
  const linkEl = el('span', 'ctr-link-pill', 'room lab · idle');
  linkEl.id = 'ctrl-train-link';
  hdrR.append(planEl, linkEl);
  hdr.append(hdrL, hdrR);

  // Verbatim unfinished guard sentence
  const guardEl = el('p', 'ctr-guard', UNFINISHED_GUARD);
  guardEl.id = 'ctrl-train-guard';

  // Pre-registered pass marks S1-S5 (always visible)
  const marksEl = el('div', 'ctr-marks');
  marksEl.id = 'ctrl-train-marks';
  marksEl.append(el('span', 'ctr-marks-head', MARKS_HEAD));
  for (const m of PASS_MARKS) {
    const row = el('div', 'ctr-mark-item');
    row.append(el('span', 'ctr-mark-k', `${m.id}:`), el('span', '', m.text));
    marksEl.append(row);
  }

  // Model limits (always visible, never folded)
  const limitsEl = el('div', 'ctr-limits', MODEL_LIMITS);
  limitsEl.id = 'ctrl-train-limits';

  // Empty state (strictly no fabricated numbers)
  const emptyEl = el('div', 'ctr-empty');
  emptyEl.id = 'ctrl-train-empty';
  emptyEl.append(
    el('span', '', EMPTY_MESSAGE),
    el('span', 'ctr-empty-sub', 'Listening on room lab (module watch:swing). Numbers appear here once a run starts.')
  );

  // Run selector & status strip (visible when >= 1 run exists)
  const runBarEl = el('div', 'ctr-run-bar');
  runBarEl.id = 'ctrl-train-run-bar';
  runBarEl.hidden = true;
  const runSelectEl = el('select', 'sel ctr-run-select');
  runSelectEl.id = 'ctrl-train-run-select';
  runSelectEl.setAttribute('aria-label', 'Select live training run');
  const standingEl = el('span', 'ctr-st-pill ctr-st-run', 'RUNNING · UNFINISHED');
  standingEl.id = 'ctrl-train-standing';
  const partEl = el('span', 'ctr-run-part', '');
  const progWrapEl = el('span', 'ctr-run-prog');
  const progTextEl = el('span', '', '');
  const progBarEl = el('progress', 'ctr-prog');
  progBarEl.max = 100;
  progBarEl.value = 0;
  progWrapEl.append(progTextEl, progBarEl);
  const noteEl = el('span', 'ctr-run-note', '');
  runBarEl.append(runSelectEl, standingEl, partEl, progWrapEl, noteEl);

  // 3 live visual panels
  const panelsEl = el('div', 'ctr-panels');
  panelsEl.id = 'ctrl-train-panels';
  panelsEl.hidden = true;

  const makePanel = (extraCls, title, subText, canvasId) => {
    const p = el('div', `ctr-panel${extraCls ? ` ${extraCls}` : ''}`);
    const ph = el('div', 'ctr-panel-hdr');
    const pt = el('span', '', title);
    const ps = el('span', 'ctr-panel-sub', subText);
    ph.append(pt, ps);
    const wrap = el('div', 'ctr-canvas-wrap');
    const cv = el('canvas', 'ctr-canvas');
    cv.id = canvasId;
    wrap.append(cv);
    p.append(ph, wrap);
    return { panel: p, titleEl: pt, subEl: ps, canvas: cv };
  };

  const p1 = makePanel('ctr-panel-motion', 'PENDULUM · MOVING', 'looping last state path', 'ctrl-train-motion-canvas');
  const p1CapEl = el('div', 'ctr-caption');
  const p1CapHeadEl = el('span', '', '');
  const p1CapTelEl = el('span', 'ctr-caption-meta', '');
  p1CapEl.append(p1CapHeadEl, p1CapTelEl);
  p1.panel.append(p1CapEl);

  const p2 = makePanel('ctr-panel-map', MAP_LABEL, '32×48 · θ ∈ [−π, π] · ω ∈ [−2.5, 2.5]', 'ctrl-train-map-canvas');
  const p2CapEl = el('div', 'ctr-caption');
  const p2CapHeadEl = el('span', '', 'Light = holds in the quick check · Dark = not yet');
  const p2CapMetaEl = el('span', 'ctr-caption-meta', '');
  p2CapEl.append(p2CapHeadEl, p2CapMetaEl);
  p2.panel.append(p2CapEl);

  const p3 = makePanel('ctr-panel-curves', 'TWO CURVES & COMPETITORS', 'simulation vs quick check', 'ctrl-train-curves-canvas');
  const p3LegEl = el('div', 'ctr-legend');
  p3.panel.append(p3LegEl);

  panelsEl.append(p1.panel, p2.panel, p3.panel);

  // Numeric fields strip
  const kpiEl = el('div', 'ctr-kpi-strip');
  kpiEl.id = 'ctrl-train-kpis';
  kpiEl.hidden = true;

  // What runs now comes before the goals: on a phone the goals alone fill a screen.
  sec.append(hdr, guardEl, emptyEl, runBarEl, panelsEl, kpiEl, limitsEl, marksEl);

  rootEl.prepend(sec);

  let selectedRunId = null;
  let userPickedRun = false;
  let paused = false;
  let destroyed = false;
  let stopFollow = null;
  let rafId = 0;
  let animOriginMs = 0;
  let tickTimer = null;
  let currentParsed = { mode: 'pendulum', points: [] };
  let currentRun = null;
  let lastStateKey = '';

  const prefersReducedMotion = Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  const readFontPx = () => {
    try {
      return parseFloat(win?.getComputedStyle?.(rootEl)?.getPropertyValue('--fs-s')) || 11;
    } catch {
      return 11;
    }
  };

  function currentActiveRun() {
    const list = runs.list();
    if (list.length === 0) return null;
    if (userPickedRun && selectedRunId) {
      const found = list.find((r) => r.run === selectedRunId);
      if (found) return found;
    }
    selectedRunId = list[0].run;
    return list[0];
  }

  function renderMotionFrame(elapsedSec) {
    const ctx = p1.canvas.getContext?.('2d', { alpha: false });
    const sample = samplePathAt(currentParsed, elapsedSec);
    const cap = formatPendulumCaption(currentRun, sample.point, currentParsed.mode);
    p1CapHeadEl.textContent = cap.headline;
    p1CapTelEl.textContent = cap.telemetry;
    if (!ctx) return;
    const { w, h, dpr } = sizeCanvas(p1.canvas, win);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMotionPanel(ctx, w, h, currentParsed, sample, readFontPx());
  }

  function stopAnim() {
    if (rafId && typeof win?.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(rafId);
    }
    rafId = 0;
  }

  function stepAnim(nowMs) {
    rafId = 0;
    if (destroyed || paused || !shown || doc.hidden || prefersReducedMotion || currentParsed.points.length <= 1) return;
    if (!animOriginMs) animOriginMs = nowMs;
    renderMotionFrame((nowMs - animOriginMs) / 1000);
    if (typeof win?.requestAnimationFrame === 'function') {
      rafId = win.requestAnimationFrame(stepAnim);
    }
  }

  function syncAnim() {
    if (!shown) { stopAnim(); return; }
    if (destroyed || paused || doc.hidden || prefersReducedMotion || currentParsed.points.length <= 1) {
      stopAnim();
      if (currentRun) {
        const staticSec = currentParsed.points.length > 1
          ? Math.max(0, currentParsed.points[currentParsed.points.length - 1].t - currentParsed.points[0].t)
          : 0;
        renderMotionFrame(staticSec);
      }
      return;
    }
    if (!rafId && typeof win?.requestAnimationFrame === 'function') {
      animOriginMs = 0;
      rafId = win.requestAnimationFrame(stepAnim);
    }
  }

  function render() {
    if (destroyed) return;
    const list = runs.list();
    const newest = list[0] ? standing(list[0], nowFn()) : '';
    onRunning(standingClass(newest) === 'ctr-st-run' ? newest : '');
    if (!shown) return;
    const run = currentActiveRun();
    currentRun = run;

    if (!run) {
      planValEl.textContent = 'pending';
      emptyEl.hidden = false;
      runBarEl.hidden = true;
      panelsEl.hidden = true;
      kpiEl.hidden = true;
      currentParsed = { mode: 'pendulum', points: [] };
      stopAnim();
      return;
    }

    emptyEl.hidden = true;
    runBarEl.hidden = false;
    panelsEl.hidden = false;

    planValEl.textContent = run.plan || 'pending';

    // Update run selector options without losing focus/selection unnecessarily
    const nowSec = nowFn();
    const opts = list.map((r) => {
      const opt = el('option', '', `${r.run} · ${standing(r, nowSec)}`);
      opt.value = r.run;
      if (r.run === run.run) opt.selected = true;
      return opt;
    });
    runSelectEl.replaceChildren(...opts);
    runSelectEl.value = run.run;

    const stText = standing(run, nowSec);
    standingEl.textContent = stText;
    standingEl.className = `ctr-st-pill ${standingClass(stText)}`;

    partEl.textContent = run.last?.part || '';
    const done = run.last?.done ?? 0;
    const of = run.last?.of ?? 0;
    const pct = of > 0 ? Math.max(0, Math.min(100, (100 * done) / of)) : 0;
    progTextEl.textContent = of > 0 ? `${done} / ${of}` : `${done}`;
    progBarEl.value = Math.round(pct);
    noteEl.textContent = run.last?.note || run.state?.note || '';

    // Panel 1: Pendulum or Cart-Pole
    const stateKey = `${run.run}:${run.state?.n ?? -1}`;
    const stateChanged = stateKey !== lastStateKey;
    lastStateKey = stateKey;
    currentParsed = parsePathPoints(run);
    p1.titleEl.textContent = currentParsed.mode === 'cartpole' ? 'CART-POLE · MOVING' : 'PENDULUM · MOVING';
    p1.subEl.textContent = currentParsed.points.length
      ? `${currentParsed.points.length} pts · last state`
      : 'awaiting path';

    // Panel 2: 32x48 quick-check map
    const grid = decodeMapRows(run.state?.series?.map);
    const mapSummary = summarizeMapGrid(grid);
    p2CapMetaEl.textContent = grid.length
      ? `${mapSummary.lit}/${mapSummary.total} cells (${mapSummary.pct.toFixed(1)}%)`
      : 'no map yet';
    const mapCtx = p2.canvas.getContext?.('2d', { alpha: false });
    if (mapCtx) {
      const { w, h, dpr } = sizeCanvas(p2.canvas, win);
      mapCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawMapPanel(mapCtx, w, h, grid, readFontPx());
    }

    // Panel 3: Two curves & competitors
    const curveData = extractCurvesAndRivals(run);
    const legNodes = [
      ['ctr-sw-sim', 'works in simulation'],
      ['ctr-sw-sure', 'holds in the quick check'],
      ...curveData.rivals.map((r) => [r.swClass, `${r.label} (${r.pct.toFixed(1)}%)`]),
    ].map(([swCls, text]) => {
      const item = el('span', 'ctr-leg-item');
      item.append(el('i', `ctr-sw ${swCls}`), el('span', '', text));
      return item;
    });
    p3LegEl.replaceChildren(...legNodes);
    const curveCtx = p3.canvas.getContext?.('2d', { alpha: false });
    if (curveCtx) {
      const { w, h, dpr } = sizeCanvas(p3.canvas, win);
      curveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawCurvesPanel(curveCtx, w, h, curveData, readFontPx());
    }

    // Extra numeric fields strip
    const metrics = extractMetricItems(run);
    if (metrics.length > 0) {
      kpiEl.hidden = false;
      kpiEl.replaceChildren(
        ...metrics.map((m) => {
          const item = el('span', 'ctr-kpi');
          item.append(el('span', 'ctr-kpi-k', `${m.label}:`), el('span', 'ctr-kpi-v', m.value));
          return item;
        })
      );
    } else {
      kpiEl.hidden = true;
    }

    if (stateChanged) animOriginMs = 0;
    if (!rafId || stateChanged) renderMotionFrame(0);
    syncAnim();
  }

  runSelectEl.addEventListener('change', () => {
    selectedRunId = runSelectEl.value;
    userPickedRun = true;
    animOriginMs = 0;
    render();
  });

  let resolveHistory = null;
  let historyTid = 0;
  const finishHistory = () => {
    if (historyTid) { clearTimeout(historyTid); historyTid = 0; }
    if (resolveHistory) { const fn = resolveHistory; resolveHistory = null; fn(); }
  };
  const historyReady = new Promise((resolve) => {
    resolveHistory = resolve;
    historyTid = setTimeout(finishHistory, 300);
    historyTid?.unref?.();
  });

  function startFollow() {
    if (destroyed || paused || !autoFollow || stopFollow) {
      finishHistory();
      return;
    }
    linkEl.textContent = 'room lab · connecting…';
    stopFollow = follow(
      'swing',
      () => {
        render();
        finishHistory();
      },
      {
        runs,
        onLink: (msg) => {
          if (!destroyed) linkEl.textContent = `room lab · ${msg}`;
          if (msg === 'the history could not be read') finishHistory();
        },
        doc,
        place: win?.location,
      }
    );
    if (!tickTimer && typeof setInterval === 'function') {
      tickTimer = setInterval(() => {
        if (!destroyed && !paused && runs.list().length > 0) render();
      }, 30_000);
    }
  }

  function stopFollowNow() {
    if (stopFollow) {
      try { stopFollow(); } catch {}
      stopFollow = null;
    }
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  const onVisibility = () => {
    if (doc.hidden) stopAnim();
    else syncAnim();
  };
  doc.addEventListener?.('visibilitychange', onVisibility);

  let resizeObs = null;
  if (typeof win?.ResizeObserver === 'function') {
    resizeObs = new win.ResizeObserver(() => {
      if (!destroyed && !paused && currentRun) render();
    });
    resizeObs.observe(panelsEl);
  }

  render();
  startFollow();

  const ready = Promise.all([cssReady, historyReady]).then(() => {});

  return {
    ready,
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      if (paused) {
        stopAnim();
        stopFollowNow();
      } else if (!destroyed) {
        startFollow();
        render();
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      finishHistory();
      stopAnim();
      stopFollowNow();
      doc.removeEventListener?.('visibilitychange', onVisibility);
      resizeObs?.disconnect?.();
      sec.remove?.();
    },
    setShown(next) {
      if (shown === Boolean(next)) return;
      shown = Boolean(next);
      if (shown) render();
      else stopAnim();
    },
    selectRun(runId) {
      selectedRunId = runId;
      userPickedRun = Boolean(runId);
      animOriginMs = 0;
      render();
    },
    render,
    getRuns: () => runs,
  };
}
