// The drawings on the cards of #lab: one pure function per lab, canvas 2D, drawn from the lab's own numbers or formulas.
// `t` is the time in seconds since the pointer entered the card. At rest it is 0 and nothing is redrawn.
// `parts` are the regions with their own rollover: x, y, width, height as shares of the drawing, then title, technical text, plain text.

const TAU = Math.PI * 2;
let C = null;

/** Colours of the page, read once from its tokens. */
function colours(node) {
  if (C) return C;
  const css = getComputedStyle(node);
  const token = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  C = {
    ok: token('--pure', '#34d399'), open: token('--sorry', '#fbbf24'), bad: token('--ax', '#f87171'), live: token('--live', '#38bdf8'), neon: token('--neon', '#38e8ff'),
    hi: token('--ink-0', '#eef2f8'), ink: token('--ink-1', '#c5cedb'), dim: token('--ink-2', '#7d889c'), rule: token('--rule-hi', '#1f2735'), edge: token('--rule-bright', '#334057'),
  };
  return C;
}

/** Small drawing helpers over a 2D context. */
function pen(g) {
  const shape = (color, width, dash, alpha) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.setLineDash(dash || []);
    g.globalAlpha = alpha;
  };
  const p = {
    line(points, color, width = 1.5, dash = null, alpha = 1) {
      shape(color, width, dash, alpha);
      g.beginPath();
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      g.globalAlpha = 1;
      g.setLineDash([]);
    },
    ring(x, y, r, color, width = 1.5, alpha = 1, from = 0, to = TAU, dash = null) {
      shape(color, width, dash, alpha);
      g.beginPath();
      g.arc(x, y, Math.max(0, r), from, to);
      g.stroke();
      g.globalAlpha = 1;
      g.setLineDash([]);
    },
    dot(x, y, r, color, alpha = 1) {
      g.globalAlpha = alpha;
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    },
    box(x, y, w, h, color, alpha = 1) {
      g.globalAlpha = alpha;
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
      g.globalAlpha = 1;
    },
    area(points, color, alpha = 0.14) {
      g.globalAlpha = alpha;
      g.fillStyle = color;
      g.beginPath();
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fill();
      g.globalAlpha = 1;
    },
    text(x, y, value, color = C.dim, align = 'left') {
      g.fillStyle = color;
      g.textAlign = align;
      g.fillText(value, x, y);
    },
    /** Text over lines: on a black ground. */
    label(x, y, value, color = C.dim, align = 'left') {
      const w = g.measureText(value).width;
      p.box(align === 'right' ? x - w - 3 : align === 'center' ? x - w / 2 - 3 : x - 3, y - 11, w + 6, 15, '#000', 0.8);
      p.text(x, y, value, color, align);
    },
  };
  return p;
}

const scale = (a, b, from, to) => (v) => from + ((v - a) / (b - a)) * (to - from);
/** 1.2e-10 as 1.2·10⁻¹⁰. */
const power = (v) => v.toExponential(1).replace(/e([-+])(\d+)/, (_, sign, digits) => `·10${sign === '-' ? '⁻' : ''}${[...digits].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('')}`);
const span = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n, i));
const wave = (t, speed = 1) => (1 - Math.cos(t * speed)) / 2;
/** Deterministic noise, so that every visit shows the same picture. */
function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// --- numbers behind the drawings; tests/lab_cards.test.mjs compares them with the published data ---
export const ROAD = Object.freeze(['special', 'special', 'proved', 'proved', 'assumed', 'special', 'special', 'assumed', 'proved', 'proved', 'special', 'proved', 'special', 'missing']);
export const BRANCH = Object.freeze(['special', 'missing', 'conjecture', 'proved', 'special', 'missing']);
export const KERR_FITS = Object.freeze([[0.8029, 1.5961], [0.7704, 1.6375], [0.6086, 1.7934], [0.6225, 1.7826], [0.5651, 1.825], [0.7242, 1.6895], [0.6699, 1.7424], [0.6078, 1.794]]);
export const NOISE_CURVE = Object.freeze([[0.004, -17.27], [0.005, -12.73], [0.006, -10.76], [0.007, -9.68], [0.008, -9.4], [0.009, -9.31], [0.01, -9.96], [0.011, -9.8], [0.012, -10.34], [0.013, -10.24], [0.014, -11.2], [0.016, -11.18]]);
export const SHIFTS = Object.freeze([[-0.04, 2.80562042], [-0.036, 3.6412073], [0, 18.81860981], [0.036, 47.83394186], [0.04, 51.92297162]]);
export const BELL_COUNTS = Object.freeze([[46, 7], [63, 16], [46, 16], [10, 41]]);
export const CREUTZ = Object.freeze([[0.00625, 7.0996, 0.6203], [0.02, 5.0925, 0.2665], [0.25, 2.7667, 0.0206], [0.5, 2.0883, 0.0129], [1, 1.4199, 0.007], [1.5, 0.9982, 0.0044], [2, 0.6021, 0.0021], [2.2, 0.4056, 0.0014], [2.3, 0.3187, 0.0014], [2.4, 0.2533, 0.0012], [2.5, 0.2113, 0.0009]]);
/** log₂ Pₙ / n² for n = 1 … 18. */
export const POSET_RATIO = Object.freeze([0, 0.396, 0.472, 0.486, 0.482, 0.472, 0.46, 0.448, 0.437, 0.426, 0.416, 0.406, 0.398, 0.39, 0.382, 0.375, 0.369, 0.363]);
/** Chance in % that the receiver of #lab/antiparticles clicks without antiparticles, t = 0, 0.1 … 1, D = 3, full pulses. Light arrives at 1. */
export const EARLY_CLICKS = Object.freeze([0.21, 0.247, 0.292, 0.348, 0.419, 0.511, 0.632, 0.795, 1.019, 1.341, 1.826]);
/** Influences i → j of the circle of three that are active in situation a, as pairs. Event j receives ¬a(j+1) ∧ a(j+2). */
export function circleActive(a) {
  const sent = (i) => (a >> (i % 3)) & 1;
  return [0, 1, 2].flatMap((j) => [...(sent(j + 2) ? [[(j + 1) % 3, j]] : []), ...(sent(j + 1) ? [] : [[(j + 2) % 3, j]])]);
}
export const MODELS_TRIED = Object.freeze([2.8016, 0.4416, 0.4168, -0.0063]);
export const FAULT_STAGE = Object.freeze([3, 3, 3, 3, 2, 1, 3, 3, 1, 2, 2, 2, 2, 2, 2]);
export const DRIFT_ULP = Object.freeze([['FP16', 256], ['BF16', 64], ['FP32', 64], ['Q4.11', 0]]);
export const WAVES = Object.freeze([[6, 6], [3, 2], [3, 1], [3, 4]]);
export const DIMUONS = Object.freeze([172716, 174366, 174475, 174531, 173457, 171280, 168165, 163272, 158529, 153836, 148515, 147440, 169785, 708175, 2227368, 216555, 84933, 71242, 66171, 124421, 125322, 55684, 51008, 49206, 48406, 47446, 47761, 48004, 48261, 48884, 49298, 50048, 50646, 51471, 51988, 52662, 54121, 55665, 56890, 58680, 59989, 61704, 63746, 65484, 68015, 73264, 78511, 82243, 87181, 101272, 305999, 272116, 227148, 238093, 156944, 105874, 106624, 109111, 112054, 114518, 116903, 119661, 122027, 124212, 126586, 128697, 130530, 133911, 135643, 139181, 142084, 145227, 148511, 151222, 154735, 156613, 159661, 163456, 167981, 173493, 181799, 195529, 211069, 227736, 242951, 255731, 267842, 279032, 288823, 299296, 307661, 314106, 320549, 324474, 322112, 319834, 315114, 308438, 302044, 295342, 288207, 278976, 270520, 261872, 253266, 244438, 235310, 226873, 218654, 211402, 203832, 197434, 191048, 186014, 183852, 184448, 187196, 195162, 208912, 233093, 276629, 358478, 539877, 1084374, 3189937, 4700980, 1549958, 463255, 221124, 137039, 98289, 75863, 60845, 50738, 43313, 37415, 32478, 28463, 25307, 22223, 19676, 17684, 15664, 14065, 12431, 11150, 10052, 8946, 7949, 7109, 6456, 5772, 4998, 4564, 4173, 3762, 3243, 2897, 2664, 2223, 2181, 1868, 1661, 1420, 1312, 1219, 1020, 982, 835, 790, 685, 572, 583, 526, 405, 366, 346, 332, 275, 202, 201, 190, 181, 143, 141, 124, 120, 81, 93, 81, 69, 60, 55, 56, 43]);

/** Trace of one step of Yoshida's fourth-order scheme for the oscillator, step h. */
export function yoshidaTrace(h) {
  const step = (s) => [1 - (s * s) / 2, s, -s * (1 - (s * s) / 4), 1 - (s * s) / 2];
  const mul = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3]];
  const w1 = 1 / (2 - Math.cbrt(2));
  const w0 = -Math.cbrt(2) * w1;
  const m = mul(step(w1 * h), mul(step(w0 * h), step(w1 * h)));
  return m[0] + m[3];
}
/** Squared distance of the n-th state from the first, three frequencies: the default of #lab/regime. */
export const torusDistance = (n) => [0.6180339887498949, 0.4142135623730951, 0.7320508075688772].reduce((sum, f) => sum + (2 - 2 * Math.cos(TAU * n * f)) / 3, 0);
/** Pair density of N free fermions on a ring; N = Infinity gives 1 − sinc². */
export const pairDensity = (r, N) => {
  if (!r) return 0;
  const s = N === Infinity ? Math.sin(Math.PI * r) / (Math.PI * r) : Math.sin(Math.PI * r) / (N * Math.sin((Math.PI * r) / N));
  return 1 - s * s;
};
let piDigits = '';
/** The first 1,500 decimals of π by Machin's formula. */
export function decimalsOfPi() {
  if (piDigits) return piDigits;
  const unit = 10n ** 1510n;
  const arccot = (x) => {
    let term = unit / x, sum = term;
    for (let n = 3n, sign = -1n; term; n += 2n, sign = -sign) { term /= x * x; sum += (sign * term) / n; }
    return sum;
  };
  piDigits = (4n * (4n * arccot(5n) - arccot(239n))).toString().slice(1, 1501);
  return piDigits;
}

const FIGS = {
  chain: {
    draw(g, p, W, H, t, s) {
      const colour = { proved: C.ok, literature: C.live, assumed: C.open, missing: C.bad, conjecture: C.open, special: C.ok };
      const at = (u) => [W * (0.05 + 0.9 * u), H * ((s ? 0.5 : 0.4) + 0.19 * Math.sin(u * TAU * 1.5 + 0.5))];
      const down = (u) => [W * (0.3 + 0.62 * u), H * (0.74 + 0.1 * Math.sin(u * 3.1))];
      const seg = (road, path, i, thin) => {
        const n = road.length;
        const kind = road[i];
        const pts = span(8, (f) => path((i + 0.1 + 0.8 * f) / n));
        if (kind === 'missing') {
          p.line(pts.slice(0, 3), C.bad, thin ? 1 : 1.5);
          p.line(pts.slice(6), C.bad, thin ? 1 : 1.5);
        } else p.line(pts, colour[kind], kind === 'proved' ? (thin ? 2 : s ? 3 : 4) : 1.5, kind === 'assumed' || kind === 'conjecture' ? [2, 3] : null, thin ? 0.75 : 1);
      };
      BRANCH.forEach((_, i) => !s && seg(BRANCH, down, i, true));
      ROAD.forEach((_, i) => seg(ROAD, at, i, false));
      for (let i = 0; i <= ROAD.length; i++) p.dot(...at(i / ROAD.length), s ? 1.4 : 2.2, C.hi);
      if (t) {
        const u = (t * 0.16) % 1;
        const kind = ROAD[Math.floor(u * ROAD.length)];
        for (let k = 0; k < 7; k++) p.dot(...at(Math.max(0, u - k * 0.009)), 6 - k * 0.7, kind === 'missing' ? C.bad : C.neon, kind === 'missing' ? 0.1 : 0.5 - k * 0.06);
      }
      if (s) return;
      p.text(W * 0.03, H * 0.13, 'INFORMATION', C.ink);
      p.text(W * 0.97, H * 0.13, 'G + Λg = 8πG T', C.ink, 'right');
      p.text(W * 0.3, H * 0.97, 'discrete causal order', C.dim);
    },
    parts: [
      [0, 0.16, 1, 0.5, 'Main road, 14 links', 'Thick green: proved in Lean. Thin green: proved for a special case. Blue: literature. Dotted amber: assumed. Broken red: missing. Order L01, L02, L03, L06 … L18 as on the page.', 'Each piece of the line is one step of the argument from information to gravity. The thick green pieces are proved in full, the thin green ones for a special case only; the broken red piece is a hole.'],
      [0.28, 0.68, 0.68, 0.32, 'Side road through causal order', 'Six links from a discrete partial order towards the same equation: two missing, one conjecture, one proved, two special cases.', 'A second route that starts from bare cause and effect. Half of it is not proved yet.'],
    ],
  },

  cone: {
    draw(g, p, W, H, t, s) {
      const cx = W / 2, cy = H / 2, k = H * 0.46;
      const wide = (W / 2 - 4) / k;
      const eta = 0.62 * Math.sin(t * 0.9);
      p.area([[cx, cy], [cx - k, cy - k], [cx + k, cy - k]], C.ok, 0.12);
      p.area([[cx, cy], [cx - k, cy + k], [cx + k, cy + k]], C.live, 0.12);
      p.line([[cx - k, cy - k], [cx + k, cy + k]], C.neon, 1.5);
      p.line([[cx + k, cy - k], [cx - k, cy + k]], C.neon, 1.5);
      const rnd = seeded(77);
      const reach = Math.min(wide, 1.7);
      const events = Array.from({ length: s ? 18 : 60 }, () => [(rnd() * 2 - 1) * reach, (rnd() * 2 - 1) * 0.92]);
      const underLabel = (x, y) => !s && x > -0.08 && x < 0.62 && (Math.abs(y) < 0.14 || Math.abs(y) > 0.72);
      for (const [x, y] of events) {
        if (underLabel(x, y)) continue;
        const X = x * Math.cosh(eta) + y * Math.sinh(eta), Y = y * Math.cosh(eta) + x * Math.sinh(eta);
        const kind = Math.abs(y) > Math.abs(x) ? (y > 0 ? C.ok : C.live) : C.dim;
        if (!s && kind !== C.dim) p.line(span(10, (f) => { const e = eta - 0.3 + 0.6 * f; return [cx + (x * Math.cosh(e) + y * Math.sinh(e)) * k, cy - (y * Math.cosh(e) + x * Math.sinh(e)) * k]; }), kind, 1, null, 0.3);
        p.dot(cx + X * k, cy - Y * k, s ? 1.6 : 2.4, kind);
      }
      p.dot(cx, cy, s ? 2.4 : 3.6, C.hi);
      if (s) return;
      p.text(cx + 8, cy - k + 14, 'q ≽ p', C.ok);
      p.text(cx + 8, cy + k - 5, 'q ≼ p', C.live);
      p.text(cx + 9, cy + 4, 'p', C.hi);
    },
    parts: [
      [0.32, 0, 0.36, 0.42, 'Future of p', 'Events with Δt ≥ |Δx|: p ≼ q. A boost moves them along hyperbolas and never out of the cone. Two-dimensional slice, for illustration; the theorem needs three dimensions of space.', 'Everything that the event in the middle can still influence. Change to a moving observer and the points slide, but none crosses the edge.'],
      [0.32, 0.58, 0.36, 0.42, 'Past of p', 'Events with −Δt ≥ |Δx|: q ≼ p.', 'Everything that could have influenced the event in the middle.'],
      [0, 0.1, 0.32, 0.8, 'Elsewhere', '|Δx| > |Δt|: neither p ≼ q nor q ≼ p. Observers disagree on their order in time.', 'These events and the middle one cannot affect each other: a signal between them would have to outrun light.'],
    ],
  },

  influence: {
    draw(g, p, W, H, t, s) {
      const cx = s ? W / 2 : W * 0.22, cy = H * (s ? 0.56 : 0.55), k = H * (s ? 0.42 : 0.38), r = s ? 4 : 11;
      const at = (i) => [cx + k * 1.1 * Math.sin((TAU * i) / 3), cy - k * Math.cos((TAU * i) / 3)];
      const a = Math.floor(t * 1.2) % 8;
      const active = circleActive(a);
      const on = (i, j) => active.some(([x, y]) => x === i && y === j);
      const loop = a === 0 || a === 7;
      const edges = [0, 1, 2].flatMap((i) => [1, 2].map((d) => [i, (i + d) % 3]));
      for (const [i, j] of edges) {
        const [[ax, ay], [bx, by]] = [at(i), at(j)];
        const [mx, my] = [(ax + bx) / 2 + (by - ay) * 0.2, (ay + by) / 2 - (bx - ax) * 0.2];
        const curve = span(16, (f) => [(1 - f) ** 2 * ax + 2 * f * (1 - f) * mx + f * f * bx, (1 - f) ** 2 * ay + 2 * f * (1 - f) * my + f * f * by]);
        const cut = curve.filter(([x, y]) => Math.hypot(x - ax, y - ay) > r + 1 && Math.hypot(x - bx, y - by) > r + (s ? 2 : 4));
        const lit = on(i, j);
        const colour = lit ? (loop ? C.open : C.neon) : C.edge;
        p.line(cut, colour, lit ? (s ? 1.6 : 2) : 1, lit ? null : [2, 3]);
        const [[ux, uy], [vx, vy]] = [cut.at(-2), cut.at(-1)];
        const n = Math.hypot(vx - ux, vy - uy), [dx, dy] = [(vx - ux) / n, (vy - uy) / n], h = s ? 3 : 5;
        p.area([[vx + dx * h, vy + dy * h], [vx - dy * h * 0.7, vy + dx * h * 0.7], [vx + dy * h * 0.7, vy - dx * h * 0.7]], colour, 1);
      }
      for (const i of [0, 1, 2]) {
        const [x, y] = at(i);
        if (s) { p.dot(x, y, 2.6, C.hi); continue; }
        p.dot(x, y, r, '#000');
        p.ring(x, y, r, (a >> i) & 1 ? C.hi : C.dim, 1.4);
        p.text(x, y + 4, 'ABC'[i], C.hi, 'center');
      }
      if (s) return;
      const x0 = W * 0.6, wide = (W * 0.97 - x0) / 8, y0 = H * 0.2, high = (H * 0.6) / 6, size = Math.min(wide, high) - 3;
      p.box(x0 + a * wide, y0 - 2, wide, 6 * high + 2, C.rule);
      for (let b = 0; b < 8; b++) {
        const lit = circleActive(b);
        edges.forEach(([i, j], row) => {
          const [x, y] = [x0 + b * wide + (wide - size) / 2, y0 + row * high + (high - size) / 2];
          if (lit.some(([u, v]) => u === i && v === j)) p.box(x, y, size, size, C.neon);
          else p.line([[x, y], [x + size, y], [x + size, y + size], [x, y + size], [x, y]], C.edge, 1);
        });
      }
      edges.forEach(([i, j], row) => p.text(x0 - 6, y0 + (row + 0.5) * high + 4, `${'ABC'[i]}→${'ABC'[j]}`, C.dim, 'right'));
      p.text(W * 0.97, H * 0.13, `active: ${active.length} of 6`, C.ink, 'right');
      p.text(W * 0.97, H * 0.94, 'never all 6 at once', C.open, 'right');
    },
    parts: [
      [0, 0.02, 0.45, 0.96, 'Circle of three', 'A receives ¬B ∧ C, B receives ¬C ∧ A, C receives ¬A ∧ B. Every choice of reactions has exactly one outcome (circleRule_consistent), and each event influences both others.', 'Three events that influence each other in a circle, and still nothing ever contradicts itself. So consistency alone doesn’t give an order.'],
      [0.47, 0.02, 0.53, 0.96, 'Who is active when', 'Rows: the six influences. Columns: the eight situations 000 … 111. No column is full, so the extra condition fails (circleRule_not_jointlyActive).', 'Lit squares are influences that matter in that case. If one column were full, the theorem would rule out the circle.'],
    ],
  },

  order: {
    draw(g, p, W, H, t, s) {
      const mode = t ? Math.floor(t * 0.75) % 3 : 2;
      const cx = s ? W / 2 : W * 0.21, cy = H * (s ? 0.56 : 0.54), k = H * (s ? 0.4 : 0.36), r = s ? 4 : 11;
      const at = (i) => [cx + k * 1.12 * Math.sin((TAU * i) / 3), cy - k * Math.cos((TAU * i) / 3)];
      const pairs = mode === 0 ? [[0, 1], [1, 2]] : mode === 1 ? [[0, 2], [2, 1]] : [[0, 1], [1, 2], [2, 0]];
      const tone = mode === 0 ? C.live : mode === 1 ? C.ok : C.open;
      for (const [i, j] of pairs) {
        const [[ax, ay], [bx, by]] = [at(i), at(j)];
        const d = Math.hypot(bx - ax, by - ay), [dx, dy] = [(bx - ax) / d, (by - ay) / d];
        const sx = ax + dx * (r + 2), sy = ay + dy * (r + 2);
        const ex = bx - dx * (r + (s ? 4 : 7)), ey = by - dy * (r + (s ? 4 : 7));
        p.line([[sx, sy], [ex, ey]], tone, s ? 1.6 : 2);
        const h = s ? 3 : 5;
        p.area([[ex + dx * h, ey + dy * h], [ex - dy * h * 0.65, ey + dx * h * 0.65], [ex + dy * h * 0.65, ey - dx * h * 0.65]], tone, 1);
      }
      for (const i of [0, 1, 2]) {
        const [x, y] = at(i);
        if (s) { p.dot(x, y, 2.6, C.hi); continue; }
        p.dot(x, y, r, '#000');
        p.ring(x, y, r, i === 0 && mode !== 2 ? C.hi : tone, 1.4);
        p.text(x, y + 4, String(i), C.hi, 'center');
      }
      if (s) return;
      const x = W * 0.47, w = W * 0.49;
      [['fixed order', 5 / 8, C.live, '≤ 5/8'], ['adaptive order', 3 / 4, C.ok, '≤ 3/4'], ['loop', 1, C.open, '8/8']].forEach(([name, frac, c, word], i) => {
        const y = H * (0.18 + i * 0.27);
        const on = i === mode;
        p.text(x, y, name, on ? C.hi : C.ink);
        p.text(x + w, y, word, c, 'right');
        p.box(x, y + 6, w, 6, C.rule);
        p.box(x, y + 6, w * frac, 6, c, on ? 0.95 : 0.55);
      });
      p.text(x + w, H * 0.96, 'no known device for 8/8', C.open, 'right');
    },
    parts: [
      [0, 0.02, 0.45, 0.96, 'Three players in a circle', 'Players 0, 1 and 2 each receive a bit x_j and guess ¬x_{j+1} ∧ x_{j+2}. Fixed order runs 0 → 1 → 2; adaptive order switches branch on x₀; circleRule closes the loop consistently.', 'Three players sit in a circle. Choosing a turn order caps their score; closing the loop lets all three win every round.'],
      [0.46, 0.02, 0.54, 0.96, 'Three win-rate ceilings', 'On fair bits, fixed order: at most 5/8 (62.5%). Adaptive order: at most 3/4 (75%). Mixtures change neither. circleRule + forwardAndReport: 8/8 (100%). Pure math (E0): nobody knows a device that does this.', 'Fixed order tops out at 5 out of 8, adaptive order at 6 out of 8, and the loop rule hits 8 out of 8, though nobody knows a device that does it.'],
    ],
  },

  sprinkle: {
    draw(g, p, W, H, t, s) {
      const cx = s ? W / 2 : W * 0.23, cy = s ? H / 2 : H * 0.46, k = H * (s ? 0.44 : 0.4);
      const rnd = seeded(31 + Math.floor(t * 1.2));
      const points = Array.from({ length: s ? 14 : 26 }, () => [rnd(), rnd()]);
      const at = ([u, v]) => [cx + (u - v) * k, cy - (u + v - 1) * k];
      const before = (a, b) => a[0] < b[0] && a[1] < b[1];
      const pairs = [0, 0, 0];
      p.area([[0, 0], [1, 0], [1, 1], [0, 1]].map(at), C.neon, 0.07);
      for (const a of points) for (const b of points) {
        if (!before(a, b)) continue;
        const between = points.filter((c) => before(a, c) && before(c, b)).length;
        if (between < 3) pairs[between] += 1;
        if (!between) p.line([at(a), at(b)], C.edge, 1);
      }
      p.line([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]].map(at), C.neon, 1.5);
      for (const a of points) p.dot(...at(a), s ? 1.7 : 2.6, C.hi);
      if (s) return;
      p.text(cx, H * 0.97, `N = ${points.length} · S = ${String(points.length - 2 * pairs[0] + 4 * pairs[1] - 2 * pairs[2]).replace('-', '−')}`, C.ink, 'center');
      const x = scale(0, 6, W * 0.54, W * 0.96), y = scale(0, 1, H * 0.8, H * 0.2);
      p.line([[x(0), y(1)], [x(6), y(1)]], C.dim, 1, [2, 3]);
      p.line([[x(0), y(0)], [x(6), y(0)]], C.edge, 1);
      p.line(span(40, (f) => [x(6 * f), y(1 - Math.exp(-6 * f))]), C.ok, 1.8);
      p.text(x(0), y(1) - 6, 'limit 1', C.dim);
      p.text(x(6), y(0.5), '1 − e^(−ρV)', C.ok, 'right');
      p.text(x(6), H * 0.97, 'ρV', C.dim, 'right');
    },
    parts: [
      [0, 0.04, 0.46, 0.84, 'One sprinkling', '26 random points in a flat 1+1D causal diamond. Lines: pairs with nothing between them. S = N − 2N₀ + 4N₁ − 2N₂ is counted from this picture; single values scatter far around the mean, and no theorem here bounds that.', 'Points scattered at random over a piece of spacetime. A line means: the lower one can influence the upper one directly.'],
      [0.52, 0.06, 0.48, 0.92, 'Mean action', 'E[S] = 1 − exp(−ρV) for Poisson sprinklings of density ρ in a diamond of volume V. Proved for every ρV ≥ 0; limit 1.', 'Average over all ways to scatter the points, and the result is this simple curve. Only the average is proved, not a single picture.'],
    ],
  },

  sixj: {
    draw(g, p, W, H, t, s) {
      const cx = s ? W / 2 : W * 0.24, cy = H * 0.5, k = H * 0.43, a = 0.5 + t * 0.5;
      const corner = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(([x, y, z]) => {
        const X = x * Math.cos(a) + z * Math.sin(a), Z = z * Math.cos(a) - x * Math.sin(a);
        return [cx + X * k * 0.7, cy - (y * 0.92 - Z * 0.38) * k * 0.7, Z];
      });
      const edges = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]];
      p.area([corner[0], corner[1], corner[2]], C.ok, 0.13);
      edges.forEach(([i, j], n) => p.line([corner[i], corner[j]], n < 3 ? C.ok : C.live, corner[i][2] + corner[j][2] < 0 ? 1 : 1.9));
      for (const c of corner) p.dot(c[0], c[1], s ? 1.8 : 3, C.hi);
      if (s) return;
      const px = W * 0.74, py = H * 0.5, r = H * 0.31;
      const five = span(4, (_, i) => [px + r * 1.25 * Math.sin((i * TAU) / 5), py - r * Math.cos((i * TAU) / 5)]);
      const [top, right, lowRight, lowLeft, left] = five;
      p.line([left, top, right], C.ok, 2);
      p.line([left, lowLeft, lowRight, right], C.live, 2);
      for (const c of five) p.dot(...c, 3, C.hi);
      const along = (path, u) => { const f = u * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)); return [0, 1].map((n) => path[i][n] + (path[i + 1][n] - path[i][n]) * (f - i)); };
      if (t) for (const [path, colour] of [[[left, top, right], C.ok], [[left, lowLeft, lowRight, right], C.live]]) p.dot(...along(path, wave(t, 1.3)), 5, colour);
      p.text(px, H * 0.1, '{6j}{6j}', C.ok, 'center');
      p.text(px, py + 4, '=', C.ink, 'center');
      p.text(px, H * 0.95, 'Σₓ ±(2x+1) {6j}{6j}{6j}', C.live, 'center');
    },
    parts: [
      [0, 0.02, 0.47, 0.96, 'Six spins on a tetrahedron', '{j₁ j₂ j₃; j₄ j₅ j₆}: one spin per edge, a triangle inequality per face. The 24 symmetries of the tetrahedron leave the symbol unchanged. The drawing is an illustration.', 'Six quantum spins sit on the edges of a pyramid and give one number. Turning the pyramid does not change it.'],
      [0.5, 0.02, 0.5, 0.96, 'Pentagon identity', 'The five ways to bracket four spins. Two moves along the top or three along the bottom give the same matrix element: Biedenharn–Elliott, proved for all spins.', 'Two routes lead from one order of adding four spins to another. A short one and a long one, and both give the same answer.'],
    ],
  },

  foam: {
    draw(g, p, W, H, t, s) {
      const cx = s ? W / 2 : W * 0.25, a = s ? W * 0.36 : W * 0.19, b = H * 0.11, top = H * 0.2, low = H * 0.8, seam = H * 0.5;
      const gap = t ? H * 0.1 * (1 - wave(t, 1.1)) : 0;
      const theta = (y, bend) => span(20, (f) => [cx - a * Math.cos(Math.PI * f), y + bend * b * Math.sin(Math.PI * f)]);
      const sheets = [[-1, C.live], [0, C.open], [1, C.ok]];
      for (const [from, to] of [[seam + gap, low + gap * 0.5], [top - gap * 0.5, seam - gap]]) {
        for (const [bend, colour] of sheets) {
          p.area([...theta(from, bend), ...theta(to, bend).reverse()], colour, 0.13);
          p.line(theta(from, bend), colour, from === seam ? 1 : 1.5, from === seam ? [2, 3] : null);
          p.line(theta(to, bend), colour, to === seam ? 1 : 1.5, to === seam ? [2, 3] : null);
        }
        for (const x of [cx - a, cx + a]) {
          p.line([[x, from], [x, to]], C.edge, 1);
          for (const y of [from, to]) p.dot(x, y, s ? 1.6 : 2.8, C.hi);
        }
      }
      if (s) return;
      const x = W * 0.54;
      p.text(x, H * 0.17, 'spins ½, ½, 1', C.ink);
      p.text(x, H * 0.36, 'eval 1 = 3', C.ok);
      p.text(x, H * 0.52, 'eval (g·h) = eval h', C.ok);
      p.text(x, H * 0.78, 'glued at the seam:', C.dim);
      p.text(x, H * 0.93, 'Z = Z₁ · Z₂ (tables)', C.ink);
    },
    parts: [
      [0, 0.02, 0.49, 0.96, 'Two foams glued along a network', 'Theta network with three edges, carried along three sheets. Dashed: the seam where source and target networks match. The Lean object is combinatorial and has no size or shape.', 'A little network of three lines moves through time and sweeps out three sheets. Two such pieces are joined where their edges fit.'],
      [0.52, 0.05, 0.48, 0.52, 'Number on the boundary', 'Evaluation of the SU(2) theta network: 3 at the identity, unchanged under every gauge transformation if the vertex tensors are intertwiners.', 'The network carries one number. It does not depend on how anyone turns their measuring axes.'],
      [0.52, 0.66, 0.48, 0.32, 'State sum of the glued foam', 'Z(a, c) = Σ_b Z₁(a, b) · Z₂(b, c), for amplitudes that are supplied from outside, not computed from the labels.', 'The table of the whole is the product of the tables of the parts.'],
    ],
  },

  'exhibits/holographic-qutrit-wedge': {
    draw(g, p, W, H, t, s) {
      const cx = s ? W / 2 : W * 0.25, cy = H / 2, R = H * 0.42;
      const lost = Math.floor(t / 1.5) % 3;
      const secret = 1, key = 2;
      const shares = [key % 3, (secret + key) % 3, (secret + 2 * key) % 3];
      const mid = (i) => -Math.PI / 2 + (i * TAU) / 3;
      g.save();
      g.beginPath();
      g.arc(cx, cy, R, 0, TAU);
      g.clip();
      p.box(cx - R, cy - R, 2 * R, 2 * R, C.ok, 0.16);
      const ox = cx + 2 * R * Math.cos(mid(lost)), oy = cy + 2 * R * Math.sin(mid(lost));
      p.dot(ox, oy, R * Math.sqrt(3), '#000');
      p.ring(ox, oy, R * Math.sqrt(3), C.ok, 1.5);
      for (let i = 0; i < 3; i++) if (i !== lost) p.ring(cx + 2 * R * Math.cos(mid(i)), cy + 2 * R * Math.sin(mid(i)), R * Math.sqrt(3), C.edge, 1);
      g.restore();
      for (let i = 0; i < 3; i++) {
        const a = mid(i);
        p.ring(cx, cy, R, i === lost ? C.bad : C.ok, s ? 2 : 3, i === lost ? 0.7 : 1, a - 0.98, a + 0.98, i === lost ? [2, 3] : null);
        if (!s) p.text(cx + R * 0.76 * Math.cos(a), cy + R * 0.76 * Math.sin(a) + 4, i === lost ? '✕' : String(shares[i]), i === lost ? C.bad : C.hi, 'center');
      }
      p.dot(cx, cy, s ? 3 : 9, C.neon, 0.2);
      if (s) return;
      p.text(cx, cy + 4, `a=${secret}`, C.neon, 'center');
      const x = W * 0.52;
      p.text(x, H * 0.2, 'SHARDS', C.dim);
      p.text(W * 0.97, H * 0.2, 'ON a', C.dim, 'right');
      [['1', 'I₃/3 · 0 bits', 0, C.bad], ['2', '100%', 1, C.ok], ['3', '100%', 1, C.ok]].forEach(([n, word, full, c], i) => {
        const y = H * (0.42 + i * 0.2);
        p.text(x, y, n, C.hi);
        p.text(W * 0.97, y, word, c, 'right');
        p.box(x, y + 6, W * 0.45, 2, C.rule);
        p.box(x, y + 6, W * 0.45 * full, 2, c);
      });
    },
    parts: [
      [0.04, 0.05, 0.42, 0.9, 'Code disc', '[[3,1,2]]₃: |a⟩ ↦ Σₛ |s, a+s, a+2s⟩/√3, here a = 1, s = 2. The green region is what the two remaining shards reconstruct; the curve is the cut of the lost one. A finite code, no continuum geometry.', 'One secret in the middle, spread over three pieces on the rim. Lose any one piece, and the other two still give the secret back.'],
      [0.5, 0.05, 0.5, 0.9, 'Access against number of shards', 'Reduced state of one shard: I₃/3 for every a. Any two shards: exact recovery.', 'One piece alone is pure noise and tells nothing. Two pieces tell everything. There is nothing in between.'],
    ],
  },

  bits: {
    draw(g, p, W, H, t, s) {
      const y0 = H * 0.52, x = scale(0, 130, W * 0.03, W * 0.97), amp = H * 0.4;
      const ring = (ms) => (ms < 0 ? Math.exp(ms / 3) : Math.exp(-ms / 4.06)) * Math.cos((TAU * ms) / 4.02);
      const upTo = t ? (t * 45) % 175 : 130;
      const draw = (from, to, k, off, colour, width, dash = null) => {
        const end = Math.min(to, upTo);
        if (end > from) p.line(span(s ? 160 : 520, (f) => { const ms = from + (end - from) * f; return [x(ms), y0 - amp * k * ring(ms - off)]; }), colour, width, dash);
      };
      p.box(x(60), y0 - amp * 0.059, x(130) - x(60), amp * 0.118, C.ok, 0.5);
      p.line([[x(0), y0], [x(130), y0]], C.edge, 1);
      draw(0, 60, 1, 12, C.hi, s ? 1 : 1.3);
      draw(76, 130, 0.6, 102, C.bad, s ? 1 : 1.3);
      if (s) return;
      p.text(x(16), H * 0.16, 'GW250114 ringdown', C.ink);
      p.text(x(102), H * 0.16, 'predicted echo 60%', C.bad, 'center');
      p.text(x(60), y0 + 20, 'limit < 5.9%', C.ok);
      p.line([[x(12), H * 0.92], [x(102), H * 0.92]], C.dim, 1);
      p.text(x(57), H * 0.89, '90 ms', C.ink, 'center');
    },
    parts: [
      [0, 0.1, 0.4, 0.75, 'Ringdown', 'Damped 220 mode at the mass and spin of GW250114. Shape and frequency from the Kerr fit; the size is set to 1.', 'The last tremble of the newborn black hole, like a struck bell going quiet.'],
      [0.55, 0.05, 0.45, 0.6, 'Echo that whole bits predict', 'Evenly spaced lines ω = mΩ_H + nΔ equal an echo after 2π/Δ = 90 ms with strength exp(−πΓ/Δ) = 60%. Own calculation, unchecked outside the project.', 'If the hole can only swallow whole yes-or-no answers, part of the wave has to come back. This is how large it should be.'],
      [0.45, 0.65, 0.55, 0.2, 'Measured limit', 'Echo below 5.9% of the ringdown at 90 ms (preprint on GW250114).', 'The thin green band is all that the detectors still allow. The red wave is about ten times larger.'],
    ],
  },

  ring: {
    draw(g, p, W, H, t, s) {
      const cy = H * 0.52;
      const pulse = t ? wave(t, 1.4) : 0.45;
      const cxA = s ? W * 0.26 : W * 0.11;
      const cxB = s ? W * 0.66 : W * 0.34;
      const rSmall = H * (s ? 0.13 : 0.12);
      const rFinal = H * (s ? 0.28 : 0.25);
      p.dot(cxA, cy - rSmall * 1.15, rSmall, '#000');
      p.ring(cxA, cy - rSmall * 1.15, rSmall, C.ink, 1.3);
      p.dot(cxA, cy + rSmall * 1.15, rSmall, '#000');
      p.ring(cxA, cy + rSmall * 1.15, rSmall, C.ink, 1.3);
      p.line([[cxA + rSmall + 4, cy], [cxB - rFinal - 4, cy]], C.dim, 1.1, [2, 2]);
      p.dot(cxB, cy, rFinal, '#000');
      p.ring(cxB, cy, rFinal, C.live, s ? 1.8 : 2.1);
      p.ring(cxB, cy, rFinal * (1.1 + 0.05 * pulse), C.open, 1.2, 0.9, 0, TAU, [3, 3]);
      if (s) return;
      p.text(W * 0.23, H * 0.14, 'area before → after', C.ink, 'center');
      p.text(W * 0.23, H * 0.95, '27 mergers · area g', C.dim, 'center');
      const x = scale(0, 120, W * 0.54, W * 0.97);
      const y0 = H * 0.52;
      const amp = H * 0.28;
      const waveAt = (ms) => (ms < 0 ? Math.exp(ms / 3) : Math.exp(-ms / 8)) * Math.cos((TAU * ms) / 6.5);
      p.line([[x(0), y0], [x(120), y0]], C.edge, 1);
      p.line(span(140, (f) => { const ms = 120 * f; return [x(ms), y0 - amp * waveAt(ms - 14)]; }), C.live, 1.5);
      const echoMs = 88;
      p.line([[x(echoMs), H * 0.2], [x(echoMs), H * 0.84]], C.open, 1.4, [3, 3]);
      p.line(span(50, (f) => { const ms = 68 + 44 * f; return [x(ms), y0 - amp * 0.22 * waveAt(ms - echoMs)]; }), C.open, 1.2, null, 0.45 + 0.35 * pulse);
      p.text(x(10), H * 0.14, 'after peak', C.live);
      p.text(x(echoMs), H * 0.14, '1-bit echo?', C.open, 'center');
      p.text(W * 0.97, H * 0.95, 'live · unfinished', C.open, 'right');
    },
    parts: [
      [0, 0.02, 0.48, 0.96, 'Before and after horizon area', 'Compares horizon area from before the peak with horizon area after the peak across 27 loud public GWOSC mergers (SNR >= 20, both masses >= 5 solar masses), opened from quietest to loudest. Schematic drawing; live runs are unfinished.', 'Two black holes merge into a larger one. This test checks whether the horizon area grew as predicted.'],
      [0.52, 0.02, 0.48, 0.96, 'Listening for a 1-bit echo', 'Searches the signal after the peak for a delayed echo from 1-bit horizon area steps against 1,000 stretches of pure detector noise per merger. Schematic drawing; live runs are unfinished.', 'After the merger settles down, the program listens for a faint delayed echo and compares it with pure noise.'],
    ],
  },

  'exhibits/kerr-spin-paradox': {
    draw(g, p, W, H, t, s) {
      const chi = 1 - 0.98 * wave(t, 0.8);
      const cx = s ? W / 2 : W * 0.21, cy = H / 2, k = H * (s ? 0.23 : 0.21);
      const root = Math.sqrt(1 - chi * chi);
      const ergo = span(60, (f) => { const a = f * TAU, r = 1 + Math.sqrt(Math.max(0, 1 - chi * chi * Math.sin(a) ** 2)); return [cx + k * r * Math.cos(a), cy - k * r * Math.sin(a)]; });
      p.area(ergo, C.live, 0.22);
      p.line(ergo, C.live, 1);
      p.dot(cx, cy, k * (1 + root), '#000');
      p.ring(cx, cy, k * (1 + root), C.hi, 1.5);
      if (s) return;
      p.text(cx, cy + 4, `χ = ${chi.toFixed(2)}`, C.ink, 'center');
      const x = scale(0, 1, W * 0.48, W * 0.96), y = scale(0.45, 1.02, H * 0.86, H * 0.1);
      p.line([[x(0), y(0.45)], [x(1), y(0.45)]], C.edge, 1);
      p.line([[x(0), y(0.5)], [x(1), y(0.5)]], C.edge, 1, [2, 3]);
      p.line(span(80, (f) => [x(f), y((1 + Math.sqrt(1 - f * f)) / 2)]), C.neon, 1.8);
      for (const [c, factor] of KERR_FITS) p.dot(x(c), y(factor / 2), 2.6, C.ok);
      p.dot(x(chi), y((1 + root) / 2), 4.5, C.hi);
      p.text(x(0) + 2, y(0.5) - 5, '½', C.ink);
      p.text(x(0.02), H * 0.42, 'A(M,χ) / A(M,0)', C.dim);
      p.text(x(1), H * 0.97, 'spin χ → 1', C.dim, 'right');
    },
    parts: [
      [0, 0.05, 0.42, 0.9, 'Horizon and ergoregion', 'Meridian cut in Boyer–Lindquist radius: r₊ = M(1 + √(1 − χ²)) inside, r_E = M(1 + √(1 − χ² cos² θ)) outside.', 'The black disc is the hole, the blue skin is where space itself is dragged around. Spin it up, and the hole shrinks at the same mass.'],
      [0.45, 0.05, 0.55, 0.9, 'Area against spin', 'A(M,χ)/A(M,0) = (1 + √(1 − χ²))/2, from 1 to ½. Green: the eight ringdown fits of the certificate, rational windows checked in Lean; the fits themselves are published values.', 'The fastest spin costs exactly half of the surface. The green points are readings of one measured merger.'],
    ],
  },

  noise: {
    draw(g, p, W, H, t, s) {
      const x = scale(0.0025, 0.0165, W * (s ? 0.05 : 0.12), W * 0.96), y = scale(-28, 0, H * 0.9, H * 0.08);
      p.box(x(0.0025), y(0), x(0.0165) - x(0.0025), y(-5) - y(0), C.ok, 0.1);
      p.line([[x(0.0025), y(-5)], [x(0.0165), y(-5)]], C.ok, 1, [3, 3]);
      p.line(NOISE_CURVE.map(([a, b]) => [x(a), y(b)]), C.bad, 1.6);
      for (const [a, b] of NOISE_CURVE) p.dot(x(a), y(b), s ? 1.2 : 2.2, C.bad);
      const i = t ? Math.floor(t * 4) % NOISE_CURVE.length : 5;
      const [a, b] = NOISE_CURVE[i];
      p.line([[x(a), y(-5)], [x(a), y(b)]], C.hi, 1, [2, 2]);
      p.dot(x(a), y(b), s ? 2.4 : 4, C.hi);
      if (s) return;
      p.text(x(0.0165), y(-5) - 5, 'ln B = −5 · fixed threshold', C.ok, 'right');
      for (const v of [0, -10, -20]) p.text(W * 0.1, y(v) + 4, String(v).replace('-', '−'), C.dim, 'right');
      p.text(x(0.0165), H * 0.72, `α = ${a.toFixed(3)} · ln B = ${b.toFixed(2).replace('-', '−')}`, C.hi, 'right');
      p.text(x(0.0165), H * 0.87, 'noise strength α', C.dim, 'right');
    },
    parts: [
      [0.1, 0.05, 0.9, 0.2, 'Fixed threshold', 'ln B = −5, set before any data were loaded. Below it the plan calls the model disfavoured.', 'The line was drawn before looking. Everything under it counts as a miss.'],
      [0.1, 0.27, 0.9, 0.7, 'Evidence against strength of the noise', 'ln B of everpresent Λ (Model 1 of Ahmed et al. 2004) over a constant Λ at each fixed α, DESI DR2 + Pantheon+. Averaged over α as planned: −10.6.', 'Every point is thousands of random universes compared with the measured distances. Whatever strength you pick, a plain constant fits far better.'],
    ],
  },

  'exhibits/dark-energy': {
    draw(g, p, W, H, t, s) {
      const x = scale(-0.05, 0.05, W * (s ? 0.05 : 0.09), W * 0.97), y = scale(0, 56, H * 0.84, H * 0.08);
      p.box(x(-0.05), y(6.1801), x(0.05) - x(-0.05), y(0) - y(6.1801), C.ok, 0.2);
      p.line([[x(-0.05), y(6.1801)], [x(0.05), y(6.1801)]], C.ok, 1);
      p.line([[x(-0.05), y(11.829)], [x(0.05), y(11.829)]], C.open, 1, [3, 3]);
      const on = t ? Math.floor(t * 1.6) % SHIFTS.length : 1;
      SHIFTS.forEach(([m, d], i) => {
        const c = d < 6.1801 ? C.ok : C.bad;
        p.line([[x(m), y(0)], [x(m), y(d)]], c, i === on ? 2.5 : 1.5, null, i === on ? 1 : 0.6);
        p.dot(x(m), y(d), s ? 2 : i === on ? 5 : 3.2, c);
      });
      if (s) return;
      const [m, d] = SHIFTS[on];
      p.text(x(-0.049), H * 0.2, `ΔM = ${m.toFixed(3).replace('-', '−')} mag`, C.hi);
      p.text(x(-0.049), H * 0.34, `D² = ${d.toFixed(2)}`, d < 6.1801 ? C.ok : C.bad);
      p.text(x(0.012), y(6.1801) + 11, '2σ', C.ok);
      p.text(x(0.012), y(11.829) - 4, '3σ', C.open);
      p.text(x(0.05), H * 0.97, 'zero-point shift ΔM', C.dim, 'right');
    },
    parts: [
      [0.05, 0.05, 0.9, 0.62, 'Five certified points', 'D² = δᵀC⁻¹δ of ΛCDM at ΔM = −0.040, −0.036, 0, +0.036, +0.040 mag, exact rationals checked in Lean. Nothing is drawn between them.', 'How far the plain universe sits from the measured blob, if the nearby supernovae are off by a little. Shift them the right way and the conflict goes away.'],
      [0.05, 0.68, 0.9, 0.2, '2σ and 3σ bands', 'χ² with two degrees of freedom: 6.18 and 11.83.', 'Inside the green band the plain universe is still fine.'],
    ],
  },

  bell: {
    draw(g, p, W, H, t, s) {
      const E = BELL_COUNTS.map(([same, other]) => (same - other) / (same + other));
      const base = H * (s ? 0.5 : 0.52), k = H * 0.36;
      const left = s ? W * 0.08 : W * 0.06, w = s ? W * 0.84 : W * 0.34;
      p.line([[left, base], [left + w, base]], C.edge, 1);
      E.forEach((e, i) => {
        const grow = t ? Math.min(1, Math.max(0, (t % 6) * 1.6 - i * 0.7)) : 1;
        const bw = (w / 4) * 0.6, x0 = left + (w / 4) * (i + 0.2), h = e * k * grow;
        p.box(x0, h > 0 ? base - h : base, bw, Math.abs(h), i === 3 ? C.live : C.neon, 0.85);
        if (!s) p.text(x0 + bw / 2, h > 0 ? base + 13 : base - 5, ['00', '01', '10', '11'][i], C.dim, 'center');
      });
      if (s) return;
      const S = E[0] + E[1] + E[2] - E[3];
      const x = scale(1.8, 2.9, W * 0.5, W * 0.97), y = H * 0.52;
      p.box(x(1.8), y - 9, x(2) - x(1.8), 18, C.dim, 0.35);
      p.box(x(2), y - 9, x(2 * Math.SQRT2) - x(2), 18, C.ok, 0.16);
      p.line([[x(1.8), y + 9], [x(2.9), y + 9]], C.edge, 1);
      p.line([[x(2), y - 16], [x(2), y + 13]], C.hi, 1.5);
      p.line([[x(2 * Math.SQRT2), y - 16], [x(2 * Math.SQRT2), y + 13]], C.edge, 1.5);
      const shown = t ? 2 + (S - 2) * Math.min(1, (t % 6) / 2.4) : S;
      p.dot(x(shown), y, 5, C.neon);
      p.text(x(S), y - 20, `S = ${S.toFixed(4)}`, C.neon, 'center');
      p.text(x(2), y + 27, '2 local', C.ink, 'center');
      p.text(x(2 * Math.SQRT2), y + 27, '2√2', C.dim, 'center');
      p.text(W * 0.06, H * 0.97, 'E(a,b) from 245 trials', C.dim);
    },
    parts: [
      [0.03, 0.08, 0.42, 0.8, 'Four correlations', '(same − different)/all for each pair of settings, from the counts (46,7), (63,16), (46,16), (10,41) of Fig. 4a.', 'How often two far-away electrons gave matching answers, for each pair of questions. One pair of questions has to come out the other way round.'],
      [0.48, 0.2, 0.52, 0.6, 'CHSH value', 'S = E₀₀ + E₀₁ + E₁₀ − E₁₁ = 2.4225. Local models: S ≤ 2. Quantum limit: 2√2.', 'If both sides had agreed on their answers beforehand, the point could not pass 2 on average. It did, in 245 trials.'],
    ],
  },

  antiparticles: {
    draw(g, p, W, H, t, s) {
      const left = s ? 2 : W * 0.02, right = s ? W - 2 : W * 0.46, low = H * (s ? 0.94 : 0.84), high = H * 0.06;
      const x = scale(-2, 7, left, right), y = scale(0, 5, low, high);
      const time = t ? (t * 0.45) % 1.4 : 0.5;
      const at = ([u, v]) => [x(u), y(v)];
      for (const reach of [1.2, 2.4, 4.5]) p.area([[x(1), y(0)], [x(6), y(5)], [x(7), y(5)], [x(7), y(Math.max(0, 6 - reach))], [x(Math.min(7, 1 + reach)), y(0)]], C.bad, 0.16);
      p.area([[-1, 0], [1, 0], [6, 5], [4, 5]].map(at), C.neon, 0.55);
      p.line([[1, 0], [6, 5]].map(at), C.hi, 1, [3, 3]);
      p.line([[x(3), low], [x(3), high]], C.edge, 1);
      p.line([[x(-1), low], [x(1), low]], C.hi, s ? 2.5 : 4);
      const now = Math.min(time, 1);
      p.line([[x(2), y(now)], [x(4), y(now)]], C.open, s ? 2.5 : 4);
      if (s) return;
      p.text(left, H * 0.97, 'sender', C.ink);
      p.text(x(2.2), H * 0.97, 'receiver', C.open);
      const u = scale(0, 1, W * 0.58, W * 0.96), v = scale(0, 2, H * 0.8, H * 0.2);
      p.line([[u(0), v(0)], [u(1), v(0)]], C.ok, 1.8);
      p.line([[u(1), H * 0.8], [u(1), H * 0.14]], C.hi, 1, [3, 3]);
      const points = EARLY_CLICKS.map((c, i) => [u(i / 10), v(c)]);
      p.area([...points, [u(1), v(0)], [u(0), v(0)]], C.bad, 0.16);
      p.line(points, C.bad, 1.8);
      const i = Math.min(9, Math.floor(now * 10)), f = now * 10 - i;
      const chance = EARLY_CLICKS[i] * (1 - f) + EARLY_CLICKS[i + 1] * f;
      p.dot(u(now), v(chance), 4, C.hi);
      p.dot(u(now), v(0), 3.2, C.ok);
      p.text(u(0), H * 0.13, `without: ${chance.toFixed(2)} %`, C.bad);
      p.text(u(0), H * 0.95, 'with: 0', C.ok);
    },
    parts: [
      [0, 0.02, 0.48, 0.96, 'Sender, receiver and light', 'Space across, time upwards, light speed 1. Blue: the charge, moving at light speed. Dashed: light from the sender’s nearest edge. Red: places that no light can have reached yet.', 'The sender gives off a charge. The receiver stands at a distance. In the red region, nothing from the sender should make a difference.'],
      [0.52, 0.02, 0.48, 0.96, 'What the sender changes before light', 'Without and with antiparticles: P(click | sender acts) − P(click | sender idle) for 0 ≤ t ≤ 1, D = 3, full pulses. Red: world without antiparticles, computed. Green: with antiparticles, exactly 0 by the speed limit.', 'Without antiparticles, the receiver sometimes clicks before light could tell it anything. With them, the sender makes no difference at all before that moment.'],
    ],
  },

  magic: {
    draw(g, p, W, H, t, s) {
      const cx = s ? W / 2 : W * 0.26, cy = H / 2, R = H * 0.43, yaw = -0.5 + t * 0.6, tilt = 0.3;
      const at = ([x, y, z]) => {
        const a = x * Math.cos(yaw) - y * Math.sin(yaw), b = x * Math.sin(yaw) + y * Math.cos(yaw);
        return [cx + a * R, cy - (z * Math.cos(tilt) - b * Math.sin(tilt)) * R, z * Math.sin(tilt) + b * Math.cos(tilt)];
      };
      const v = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
      p.ring(cx, cy, R, C.edge, 1);
      for (const x of [0, 1]) for (const y of [2, 3]) for (const z of [4, 5]) {
        const q = [v[x], v[y], v[z]].map(at);
        const depth = (q[0][2] + q[1][2] + q[2][2]) / 3;
        p.area(q, x + y + z === 6 ? C.open : C.ok, depth < 0 ? 0.16 : 0.05);
        p.line([...q, q[0]], C.ok, 1, null, depth < 0 ? 0.9 : 0.3);
      }
      const r = 1 / Math.sqrt(3);
      const T = at([r, r, r]), F = at([1 / 3, 1 / 3, 1 / 3]);
      p.line([F, T], C.open, 1.5, [2, 2]);
      p.dot(T[0], T[1], s ? 3 : 4.5, C.open);
      if (s) return;
      p.text(T[0] + 8, T[1] - 3, '|T⟩', C.open);
      const x = W * 0.57;
      p.text(x, H * 0.24, 'STAB₁', C.ok);
      p.text(x, H * 0.38, '|x| + |y| + |z| ≤ 1', C.ink);
      p.text(x, H * 0.62, '|T⟩ : √3 > 1', C.open);
      p.text(x, H * 0.76, 'outside', C.ink);
    },
    parts: [
      [0.05, 0.05, 0.52, 0.9, 'Stabilizer octahedron in the Bloch ball', 'Mixtures of the six stabilizer states: |x| + |y| + |z| ≤ 1. The state |T⟩ at (1,1,1)/√3 lies outside, beyond the amber face; the dashed line is its distance.', 'Everything inside the green solid can be simulated easily on an ordinary computer. The amber state sticks out: that is the fuel of a quantum computer.'],
      [0.6, 0.1, 0.4, 0.8, 'Farkas witness', 'One vector y with y·v ≤ 1 for all six corners and y·r > 1 proves r ∉ STAB₁. For |T⟩ take y = (1,1,1): y·r = √3.', 'One flat cut that has the whole solid on one side and the state on the other. Seeing the cut is the proof.'],
    ],
  },

  'exhibits/magic-and-contextuality': {
    draw(g, p, W, H, t, s) {
      const names = [['XI', 'IX', 'XX'], ['IZ', 'ZI', 'ZZ'], ['XZ', 'ZX', 'YY']];
      const size = H * (s ? 0.28 : 0.27), x0 = s ? (W - 3 * size) / 2 : W * 0.05, y0 = H * 0.08;
      const on = t ? Math.floor(t * 1.4) % 6 : 5;
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const lit = on < 3 ? r === on : c === on - 3;
        const colour = on === 5 ? C.bad : C.ok;
        p.box(x0 + c * size + 1, y0 + r * size + 1, size - 2, size - 2, lit ? colour : C.edge, lit ? 0.32 : 0.28);
        if (!s) p.text(x0 + (c + 0.5) * size, y0 + (r + 0.5) * size + 4, names[r][c], lit ? C.hi : C.ink, 'center');
      }
      if (s) return;
      for (let i = 0; i < 3; i++) {
        p.text(x0 + 3 * size + 7, y0 + (i + 0.5) * size + 4, '+1', C.ok);
        p.text(x0 + (i + 0.5) * size, y0 + 3 * size + 12, i === 2 ? '−1' : '+1', i === 2 ? C.bad : C.ok, 'center');
      }
      const x = W * 0.58, w = W * 0.36;
      [['fixed answers', 4, C.dim, '≤ 4'], ['ions', 5.46, C.live, '5.46 ± 0.04'], ['quantum', 6, C.ok, '6']].forEach(([name, v, c, word], i) => {
        const y = H * (0.2 + i * 0.27);
        p.text(x, y, name, C.ink);
        p.text(x + w, y, word, c, 'right');
        p.box(x, y + 6, w, 6, C.rule);
        p.box(x, y + 6, (w * v) / 6, 6, c, 0.85);
      });
    },
    parts: [
      [0.03, 0.05, 0.48, 0.92, 'Peres–Mermin square', 'Nine two-qubit observables. The three in each row and column commute. Every product is +1 except the last column, −1.', 'Try to write a plus or minus one in each box so that all six lines come out right. It can’t be done, yet nature gives answers that fit every line.'],
      [0.55, 0.05, 0.45, 0.88, 'Score of the six lines', 'Σ of the five + lines minus the − line. Fixed ±1 values: ≤ 4, proved. Quantum: 6, proved. Trapped ions: 5.46 ± 0.04 (Kirchmair et al. 2009, singlet).', 'Any plan with answers fixed in advance gets 4 at most. Real ions scored 5.46.'],
    ],
  },

  gap: {
    draw(g, p, W, H, t, s) {
      const n = s ? 5 : 8, rows = s ? 4 : 5;
      const a = Math.min((s ? W * 0.94 : W * 0.52) / n, (H * 0.9) / rows);
      const x0 = s ? (W - n * a) / 2 : W * 0.03, y0 = (H - rows * a) / 2;
      const tone = [C.ok, C.live, C.open, C.dim];
      const across = (i, j) => (i * 3 + j * j + ((i * j) % 3)) % 4, down = (i, j) => (i + j * 3 + ((i * i) % 3)) % 4;
      const count = t ? Math.floor(t * 14) % (n * rows + 14) : n * rows;
      for (let k = 0; k < Math.min(count, n * rows); k++) {
        const i = k % n, j = Math.floor(k / n), x = x0 + i * a, y = y0 + j * a, m = [x + a / 2, y + a / 2];
        const q = [[x + 0.5, y + 0.5], [x + a - 0.5, y + 0.5], [x + a - 0.5, y + a - 0.5], [x + 0.5, y + a - 0.5]];
        [down(i, j), across(i + 1, j), down(i, j + 1), across(i, j)].forEach((c, e) => p.area([q[e], q[(e + 1) % 4], m], tone[c], 0.5));
      }
      if (s) return;
      const xs = [W * 0.64, W * 0.83], w = W * 0.14, y = scale(0, 1.6, H * 0.8, H * 0.12);
      [['P runs on', [0, 0.5, 0.62, 0.75, 0.86, 0.95, 1.05, 1.15, 1.24, 1.34, 1.45, 1.55], C.live], ['P halts', span(44, (f) => 1 - Math.cos(f * 1.98)), C.ok]].forEach(([name, levels, c], i) => {
        for (const v of levels) p.line([[xs[i], y(v)], [xs[i] + w, y(v)]], v ? c : C.hi, 1, null, v ? 0.8 : 1);
        p.text(xs[i] + w / 2, H * 0.95, name, C.ink, 'center');
      });
      p.text(xs[0] + w / 2, y(0.2), 'γ ≥ ½', C.hi, 'center');
    },
    parts: [
      [0, 0.02, 0.58, 0.96, 'Square tiles that encode a program', 'Edges must match, on an L × L torus. The tile set of program P has such a tiling for some L exactly if P halts (tiles_iff_halts). Shown: an arbitrary matching pattern, not a particular program.', 'Tiles whose colours have to agree along every edge. The rules can be chosen so that finishing the floor means that a computer program stops.'],
      [0.6, 0.02, 0.4, 0.96, 'Energy levels', 'No tiling: gap γ(L) ≥ ½. Tiling, 3 | L: levels 1 − cos(2πk/L), which close the gap as L grows. Levels above ½ on the left are schematic.', 'Whether there is a gap between the lowest level and the next depends on whether the program ever stops, and no method can decide that for all programs.'],
    ],
  },

  spectral: {
    draw(g, p, W, H, t, s) {
      const h = 0.35, cx = s ? W / 2 : W * 0.24, cy = H / 2, R = H * 0.36;
      const steps = t ? Math.min(420, 60 + Math.floor(t * 40)) : 160;
      let q = 1, v = 0, a = 1, b = 0;
      const energy = [];
      const spiral = [[cx + R, cy]];
      p.ring(cx, cy, R, C.edge, 1);
      for (let i = 0; i < steps; i++) {
        p.dot(cx + q * R, cy - v * R, s ? 0.9 : 1.5, C.ok);
        energy.push(q * q + v * v - 1);
        const half = v - (h / 2) * q;
        q += h * half;
        v = half - (h / 2) * q;
        if (i < 6) {
          [a, b] = [a + h * b, b - h * a];
          spiral.push([cx + a * R, cy - b * R]);
        }
      }
      p.line(spiral, C.bad, 1.2, [3, 2]);
      if (s) return;
      const n = 110, first = Math.max(0, energy.length - n), x = scale(0, n, W * 0.52, W * 0.97), y = scale(-0.05, 0.05, H * 0.8, H * 0.14);
      p.box(x(0), y(0.0316), x(n) - x(0), y(-0.0316) - y(0.0316), C.ok, 0.13);
      for (const k of [-1, 1]) p.line([[x(0), y(k * 0.0316)], [x(n), y(k * 0.0316)]], C.ok, 1, [3, 3]);
      p.line(energy.slice(first).map((e, i) => [x(i), y(e)]), C.hi, 1);
      p.text(x(0), y(0.0316) - 5, '+3.16%', C.ok);
      p.text(x(n), H * 0.95, `ΔH/H₀ · step ${steps}`, C.dim, 'right');
    },
    parts: [
      [0.02, 0.05, 0.44, 0.9, 'Orbit in phase space', 'Harmonic oscillator, h = 0.35. Green: Störmer–Verlet, stays next to the exact circle. Red: explicit Euler, energy grows by 1 + h² per step.', 'A computer follows a swinging pendulum in small jumps. The usual recipe spirals away; this one keeps circling for ever.'],
      [0.5, 0.05, 0.5, 0.9, 'Energy error', '|H_k − H₀|/H₀ ≤ h²/(4 − h²) = 3.16% for every k, proved for the harmonic oscillator with h < 2.', 'The energy wobbles, but never leaves the green band, however long you wait.'],
    ],
  },

  regime: {
    draw(g, p, W, H, t, s) {
      const n = 300, x = scale(0, n, W * (s ? 0.03 : 0.08), W * 0.97), y = scale(0, 4, H * 0.86, H * 0.08);
      const now = t ? Math.min(n, Math.floor((t * 55) % (n + 60))) : n;
      p.line([[x(0), y(2)], [x(Math.max(1, now)), y(2)]], C.bad, 1.6);
      p.line([[x(0), y(0.1225)], [x(n), y(0.1225)]], C.ok, 1, [3, 3]);
      p.line(span(Math.max(1, now), (_, i) => [x(i), y(torusDistance(i))]), C.live, s ? 0.8 : 1);
      for (const k of [123, 157, 280]) if (k <= now) p.dot(x(k), y(torusDistance(k)), s ? 2.2 : 4, C.ok);
      if (s) return;
      p.text(x(123), H * 0.98, 'n = 123', C.ok, 'center');
      p.label(x(n), y(2) + 4, 'shift: D = 2', C.bad, 'right');
      p.label(x(6), H * 0.12, 'D(n) = ‖Uⁿψ − ψ‖²', C.ink);
    },
    parts: [
      [0.03, 0.05, 0.94, 0.38, 'Infinite shift', '‖Sⁿδ₀ − δ₀‖² = 2 for every n ≥ 1: the state never overlaps with itself again.', 'With endless room the pattern walks off and never comes back.'],
      [0.03, 0.44, 0.94, 0.54, 'Finite torus', 'D(n) for three frequencies √5, √2, √3 modulo 1. Green dots: returns within ε² = 0.122, first at n = 123. Computed in the browser; no Lean proof covers this curve.', 'A system with finitely many notes always comes back near its start, if you wait long enough. Here it does so after 123 steps.'],
    ],
  },

  ym: {
    draw(g, p, W, H, t, s) {
      const a = H * (s ? 0.18 : 0.135), cols = s ? 5 : 7, rows = s ? 4 : 6;
      const x0 = s ? (W - cols * a) / 2 : W * 0.03, y0 = (H - rows * a) / 2;
      for (let i = 0; i <= cols; i++) p.line([[x0 + i * a, y0], [x0 + i * a, y0 + rows * a]], C.rule, 1);
      for (let j = 0; j <= rows; j++) p.line([[x0, y0 + j * a], [x0 + cols * a, y0 + j * a]], C.rule, 1);
      const sizes = [[4, 3], [1, 1], [2, 1], [2, 2], [3, 2], [3, 3]];
      const [R, T] = sizes[Math.floor(t * 1.1) % sizes.length];
      const lx = x0 + a, ly = y0 + (s ? 0 : a);
      for (let i = 0; i < R; i++) for (let j = 0; j < T; j++) p.box(lx + i * a + 1, ly + j * a + 1, a - 2, a - 2, C.live, 0.22);
      p.line([[lx, ly], [lx + R * a, ly], [lx + R * a, ly + T * a], [lx, ly + T * a], [lx, ly]], C.neon, 2);
      if (s) return;
      const sigma = 1.9033634744776928;
      const x = scale(0, 13, W * 0.5, W * 0.96), y = scale(0, -26, H * 0.12, H * 0.84);
      p.area([[x(0), y(0)], [x(13), y(-13 * sigma)], [x(13), y(-26)], [x(0), y(-26)]], C.ok, 0.13);
      p.line([[x(0), y(0)], [x(13), y(-13 * sigma)]], C.ok, 1.6);
      p.line([[x(0), y(0)], [x(0), y(-26)], [x(13), y(-26)]], C.edge, 1);
      p.dot(x(R * T), y(-R * T * sigma), 4.5, C.neon);
      p.text(x(3), H * 0.17, `R·T = ${R * T}`, C.neon);
      p.text(x(13), H * 0.3, `|W| ≤ ${power(Math.exp(-R * T * sigma))}`, C.hi, 'right');
      p.text(x(13), H * 0.97, 'area R·T', C.dim, 'right');
      p.text(x(0) + 5, H * 0.79, 'ln |W|', C.dim);
    },
    parts: [
      [0, 0.05, 0.46, 0.9, 'Wilson loop on the lattice', 'Closed rectangle of R × T plaquettes on a finite four-dimensional torus, SU(N) with N ≥ 2. One plane of it is shown.', 'A frame drawn on the grid. How strongly the force field holds together shows in how fast its reading fades as the frame grows.'],
      [0.48, 0.05, 0.52, 0.92, 'Area law', '|⟨W(R,T)⟩| ≤ exp(−σ·R·T), σ(1/160) = 1.903, proved for 0 < β ≤ 1/160. Allowed values lie in the green region.', 'The reading falls by the area inside the frame. That is what confinement looks like, here at very strong coupling and not yet for the real world.'],
    ],
  },

  'exhibits/three-ym-traps': {
    draw(g, p, W, H, t, s) {
      const x = scale(Math.log(0.004), Math.log(4), W * (s ? 0.04 : 0.09), W * 0.97), y = scale(0, 8, H * 0.84, H * 0.08);
      p.box(x(Math.log(0.004)), y(8), x(Math.log(1 / 160)) - x(Math.log(0.004)), y(0) - y(8), C.ok, 0.25);
      p.line([[x(Math.log(1 / 160)), y(8)], [x(Math.log(1 / 160)), y(0)]], C.ok, 1.2);
      p.line([[x(Math.log(0.004)), y(0)], [x(Math.log(4)), y(0)]], C.edge, 1);
      p.line(CREUTZ.map(([b, c]) => [x(Math.log(b)), y(c)]), C.live, 1, [2, 3], 0.6);
      const on = t ? Math.floor(t * 3) % CREUTZ.length : 0;
      CREUTZ.forEach(([b, c, e], i) => {
        p.line([[x(Math.log(b)), y(c + e)], [x(Math.log(b)), y(c - e)]], C.live, 1.2);
        p.dot(x(Math.log(b)), y(c), s ? 1.6 : i === on ? 4.5 : 2.6, i === on && !s ? C.hi : C.live);
      });
      p.dot(x(Math.log(0.00625)), y(1.9034), s ? 2.4 : 4, C.ok);
      if (s) return;
      const [b, c] = CREUTZ[on];
      p.text(x(Math.log(4)), H * 0.16, `β = ${b} · χ(2,2) = ${c}`, C.hi, 'right');
      p.text(x(Math.log(1 / 160)) + 7, y(1.9034) + 4, 'σ = 1.903 proved', C.ok);
      p.text(x(Math.log(4)), H * 0.97, 'coupling β, log scale', C.dim, 'right');
      p.text(x(Math.log(1 / 160)) + 3, H * 0.97, '1/160', C.ok);
    },
    parts: [
      [0, 0.05, 0.17, 0.92, 'Range of the theorem', '0 < β ≤ 1/160. The proved string tension σ(1/160) = 1.903 is a lower bound.', 'The proof covers this narrow strip on the left, where the force is extremely strong.'],
      [0.2, 0.05, 0.8, 0.78, 'Monte Carlo string tension', 'Creutz ratios χ(2,2) for SU(2) in four dimensions, with statistical errors. Off-kernel (Class C); they prove nothing.', 'Computer experiments with dice for the range where no proof exists. They show the force getting weaker to the right.'],
    ],
  },

  landauer: {
    draw(g, p, W, H, t, s) {
      const stages = s ? [[1, 0], [0.2, 0.8]] : [[1, 0], [0.12, 0.45], [1, 0.75]];
      const w = W / stages.length;
      stages.forEach(([wall, tilt], i) => {
        const cx = w * (i + 0.5), top = H * 0.18, k = w * 0.36;
        const V = (u) => wall * (u * u - 1) ** 2 + (1 - wall) * 0.55 * u * u - tilt * 0.55 * u;
        const y = (u) => H * (s ? 0.72 : 0.54) - V(u) * H * 0.34;
        p.line(span(48, (f) => { const u = -1.5 + 3 * f; return [cx + (u * k) / 1.5, Math.max(top - H * 0.12, y(u))]; }), C.ink, s ? 1.2 : 1.6);
        const rnd = seeded(5 + i);
        const from = i === 0 ? [-1, 1] : i === 1 && !s ? [0.5, 0.5] : [1, 1];
        for (let b = 0; b < (s ? 6 : 14); b++) {
          const u = from[b % 2] + (rnd() - 0.5) * (i === 1 && !s ? 0.9 : 0.42) + 0.05 * Math.sin(t * 9 + b * 2.1);
          p.dot(cx + (u * k) / 1.5, y(u) - (s ? 2 : 3.5) - Math.abs(Math.sin(t * 7 + b)) * (t ? 5 : 0) - rnd() * 3, s ? 1.4 : 2.2, i === stages.length - 1 ? C.ok : C.live);
        }
        if (s) return;
        p.text(cx, H * 0.8, ['0 or 1', 'wall down', 'always 1'][i], C.ink, 'center');
        if (i) p.text(w * i, H * 0.42, '→', C.dim, 'center');
      });
      if (s) return;
      p.text(W * 0.5, H * 0.96, 'heat out ≥ 2.8710 zJ at 300 K', C.open, 'center');
    },
    parts: [
      [0, 0.05, 0.34, 0.8, 'One unknown bit', 'Double well: the particle sits left or right with p = ½, entropy ln 2.', 'A ball in one of two dips. Left means 0, right means 1, and you don’t know which.'],
      [0.34, 0.05, 0.33, 0.8, 'Lower the wall and tilt', 'The work done on the way ends as heat in the bath. The slower the cycle, the closer to the bound.', 'Take the hill away and tip the tray, so that the ball rolls to the right wherever it was.'],
      [0.67, 0.05, 0.33, 0.8, 'Erased', 'Entropy 0. Heat to the bath ≥ k_B T ln 2 = 2.8710 zJ at 300 K.', 'Now it is always on the right. The forgotten answer has left as a tiny bit of warmth.'],
    ],
  },

  'exhibits/price-of-forgetting': {
    draw(g, p, W, H, t, s) {
      const lg = Math.log10, kb = 1.380649e-23 * Math.LN2;
      const x = scale(lg(4), lg(400), W * (s ? 0.05 : 0.18), W * 0.95), y = scale(-23, -16, H * 0.84, H * 0.08);
      p.line([[x(lg(4)), y(lg(5e-17))], [x(lg(400)), y(lg(5e-17))]], C.open, 1.8);
      p.line([[x(lg(4)), y(lg(kb * 4))], [x(lg(400)), y(lg(kb * 400))]], C.ok, 1.8);
      p.line([[x(lg(4)), y(-23)], [x(lg(400)), y(-23)]], C.edge, 1);
      const T = t ? 10 ** (lg(300) - (lg(300) - lg(4)) * wave(t, 0.9)) : 300;
      for (const v of [4, 77, 300]) p.dot(x(lg(v)), y(lg(kb * v)), s ? 1.8 : 3, C.ok);
      p.line([[x(lg(T)), y(lg(kb * T)) - 5], [x(lg(T)), y(lg(5e-17)) + 4]], C.hi, 1, [2, 3]);
      p.dot(x(lg(T)), y(lg(kb * T)), s ? 2.6 : 4.5, C.hi);
      if (s) return;
      const near = x(lg(T)) < W * 0.5;
      p.text(x(lg(T)) + (near ? 7 : -7), H * 0.44, `${Math.round(5e-17 / (kb * T)).toLocaleString('en-US')} ×`, C.hi, near ? 'left' : 'right');
      p.text(x(lg(4)), y(lg(5e-17)) + 15, 'SKY130 switch, 50 aJ', C.open);
      p.text(x(lg(14)), y(lg(kb * 14)) + 15, 'k_B T ln 2', C.ok);
      for (const v of [4, 77, 300]) p.text(x(lg(v)), H * 0.97, `${v} K`, C.dim, 'center');
      for (const e of [-22, -19, -16]) p.text(W * 0.155, y(e) + 4, { '-22': '0.1 zJ', '-19': '0.1 aJ', '-16': '100 aJ' }[e], C.dim, 'right');
    },
    parts: [
      [0.12, 0.05, 0.88, 0.2, 'Transistor of today', '50 aJ per bit for a SKY130 gate, an estimate, against 2.8710 zJ at 300 K: 17,416 times the bound.', 'What a real, old-fashioned chip spends to flip one bit.'],
      [0.12, 0.5, 0.88, 0.48, 'Landauer bound', 'E_min = k_B T ln 2 per erased bit, from 4 K to 400 K, log–log. Laboratory value of Jun et al. 2014: 0.71 ± 0.03 k_B T against 0.693.', 'The least heat that forgetting one bit can cost. It shrinks in the cold, but never reaches zero.'],
    ],
  },

  'exhibits/memory-heat-wall': {
    draw(g, p, W, H, t, s) {
      const words = 4, bits = s ? 16 : 64, writes = 12 + Math.floor(t * 5) % 40;
      const rnd = seeded(2026);
      const mem = Array.from({ length: words }, () => Array(64).fill(0));
      let toggles = 0, erased = 0, last = null;
      for (let k = 0; k < writes; k++) {
        const w = Math.floor(rnd() * words);
        last = { w, change: Array(64).fill(0) };
        for (let b = 0; b < 64; b++) {
          const v = rnd() < 0.5 ? 1 : 0;
          if (v !== mem[w][b]) { toggles++; last.change[b] = v ? 1 : -1; if (!v) erased++; }
          mem[w][b] = v;
        }
      }
      const x0 = W * 0.03, cw = (W * 0.94) / bits, ch = H * (s ? 0.2 : 0.13), y0 = H * (s ? 0.06 : 0.1);
      for (let w = 0; w < words; w++) for (let b = 0; b < bits; b++) {
        const c = last.w === w ? last.change[b] : 0;
        p.box(x0 + b * cw, y0 + w * ch * 1.15, cw - (s ? 1 : 0.8), ch, c > 0 ? C.live : c < 0 ? C.bad : mem[w][b] ? C.ink : C.rule, c ? 1 : mem[w][b] ? 0.65 : 1);
      }
      if (s) return;
      const weight = mem.flat().reduce((a, b) => a + b, 0);
      p.text(x0, H * 0.82, `T + w₀ = ${toggles} + 0`, C.ink);
      p.text(W * 0.43, H * 0.82, '=', C.ok, 'center');
      p.text(W * 0.97, H * 0.82, `2·${erased} + ${weight} = 2E + w_T`, C.ink, 'right');
      p.text(x0, H * 0.96, `${writes} writes`, C.dim);
      p.text(W * 0.97, H * 0.96, `E · k_B T ln 2 = ${(erased * 2.871).toFixed(0)} zJ`, C.open, 'right');
    },
    parts: [
      [0, 0.05, 1, 0.65, 'Four words of 64 bits', 'Seeded random writes. Blue: 0 → 1. Red: 1 → 0, an erasure. Light: 1 kept.', 'A tiny memory that is written over and over. Every red square is a bit that had to be forgotten.'],
      [0, 0.7, 1, 0.3, 'Bookkeeping of the same writes', 'toggles + w₀ = 2·erasures + w_T, exact for every sequence of writes (PP-0210), counted here for the picture above. The heat uses 2.871 zJ per erasure at 300 K.', 'Count the flips, and you know how much was erased. Little memory and much to write means heat you can’t avoid.'],
    ],
  },

  crypto: {
    draw(g, p, W, H, t, s) {
      const q = 61, k1 = 1 + ((22 + Math.floor(t * 2.5)) % (q - 1)), k2 = 17;
      const x0 = s ? W * 0.1 : W * 0.03, x = scale(0, q, x0, s ? W * 0.92 : W * 0.56), y = scale(0, q, H * 0.94, H * 0.06);
      p.box(x(0), y(q), x(q) - x(0), y(0) - y(q), C.rule, 0.35);
      for (let m = 0; m < q; m++) p.dot(x(m + 0.5), y(((k1 * m + k2) % q) + 0.5), s ? 1.1 : 1.9, C.live);
      const m = 20, tag = (k1 * m + k2) % q;
      p.line([[x(m + 0.5), y(0)], [x(m + 0.5), y(tag + 0.5)], [x(0), y(tag + 0.5)]], C.neon, 1, [2, 2]);
      p.dot(x(m + 0.5), y(tag + 0.5), s ? 2.4 : 4, C.hi);
      if (s) return;
      const at = W * 0.61;
      p.text(at, H * 0.2, `k₁ = ${k1}, k₂ = ${k2}`, C.ink);
      p.text(at, H * 0.36, `t(20) = ${tag}`, C.hi);
      p.text(at, H * 0.62, 'picture: p = 61', C.dim);
      p.text(at, H * 0.78, 'lab: p = 2⁶¹ − 1', C.ink);
      p.text(at, H * 0.94, 'ε ≤ 1/p', C.ok);
    },
    parts: [
      [0, 0.05, 0.58, 0.9, 'Tags of all messages under one key', 't = (k₁·m + k₂) mod p, message m to the right, tag t upwards, with a small p = 61 so that single points show.', 'One secret key turns every message into a stamp. Change the key, and all stamps jump.'],
      [0.6, 0.05, 0.4, 0.9, 'Forging', 'Seeing one pair (m, t) leaves p keys possible, and each other pair (m′, t′) fits exactly one of them: success ≤ 1/p, for one block and a fresh key.', 'Whoever has seen one stamped message still has to guess the next stamp. With the real key size that is about one chance in two billion billion.'],
    ],
  },

  posets: {
    draw(g, p, W, H, t, s) {
      const rnd = seeded(9 + Math.floor(t * 2)), half = 5;
      const x0 = W * (s ? 0.08 : 0.04), step = ((s ? 0.84 : 0.38) * W) / (half - 1), up = H * (s ? 0.18 : 0.2), low = H * (s ? 0.82 : 0.72);
      for (let i = 0; i < half; i++) for (let j = 0; j < half; j++) if (rnd() < 0.5) p.line([[x0 + i * step, low], [x0 + j * step, up]], C.live, s ? 1 : 1.3, null, 0.75);
      for (let i = 0; i < half; i++) for (const y of [up, low]) p.dot(x0 + i * step, y, s ? 2 : 3.6, C.hi);
      if (s) return;
      p.text(x0, H * 0.94, 'n = 10: 2²⁵ of this kind', C.ink);
      const x = scale(1, 18, W * 0.56, W * 0.95), y = scale(0.2, 0.5, H * 0.8, H * 0.22);
      p.line([[x(1), y(0.25)], [x(18), y(0.25)]], C.ok, 1.6);
      p.line([[x(1), y(0.2)], [x(18), y(0.2)]], C.edge, 1);
      const points = POSET_RATIO.map((r, i) => [x(i + 1), y(r)]).slice(1);
      p.line(points, C.live, 1.4);
      for (const q of points) p.dot(...q, 2, C.live);
      const n = t ? 2 + Math.floor(t * 5) % 17 : 18;
      p.dot(...points[n - 2], 4.2, C.hi);
      p.text(x(18), H * 0.13, `log₂ Pₙ / n² = ${POSET_RATIO[n - 1].toFixed(3)}`, C.ink, 'right');
      p.text(x(1), y(0.25) - 6, 'limit ¼', C.ok);
      p.text(x(18), H * 0.94, `n = ${n}`, C.dim, 'right');
    },
    parts: [
      [0, 0.05, 0.47, 0.93, 'Orders with two rows', 'Any choice of lines between ⌊n/2⌋ lower and ⌈n/2⌉ upper elements is a partial order. That gives 2^⌊n²/4⌋ of them, the proved lower bound.', 'Draw arrows from the lower row to the upper row in any way you like, and you always get a valid order. That alone makes very many.'],
      [0.5, 0.02, 0.5, 0.96, 'How fast the number grows', 'log₂ Pₙ / n² from the published counts up to n = 18 (OEIS A001035). The limit 1/4 is proved; the curve is an illustration and still at 0.363.', 'The curve has to come down to the green line in the end. The proof says that it does, not how soon.'],
    ],
  },

  pi: {
    draw(g, p, W, H, t, s) {
      const digits = decimalsOfPi();
      const walk = [[0, 0]];
      for (const d of digits) {
        const a = (TAU * Number(d)) / 10, [x, y] = walk.at(-1);
        walk.push([x + Math.cos(a), y - Math.sin(a)]);
      }
      const xs = walk.map((v) => v[0]), ys = walk.map((v) => v[1]);
      const [l, r, a, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const room = s ? W * 0.94 : W * 0.69, k = Math.min(room / (r - l), (H * 0.92) / (b - a));
      const ox = (s ? W * 0.03 : W * 0.02) + (room - (r - l) * k) / 2 - l * k, oy = (H - (b - a) * k) / 2 - a * k;
      const at = ([x, y]) => [ox + x * k, oy + y * k];
      const n = t ? Math.min(walk.length - 1, Math.floor((t * 260) % (walk.length + 500))) : walk.length - 1;
      const chunk = 125, shades = [C.edge, C.dim, C.live, C.neon];
      for (let i = 0; i < n; i += chunk) p.line(walk.slice(i, Math.min(n, i + chunk) + 1).map(at), shades[Math.min(3, Math.floor((i / walk.length) * 4))], s ? 0.7 : 1);
      p.dot(...at(walk[0]), s ? 1.6 : 3, C.ok);
      p.dot(...at(walk[Math.max(0, n)]), s ? 2 : 3.6, C.hi);
      if (s) return;
      const x = W * 0.72;
      p.text(x, H * 0.18, '3.1415926…', C.ink);
      p.text(x, H * 0.34, `${n.toLocaleString('en-US')} digits`, C.dim);
      p.text(x, H * 0.62, '10⁷ digits:', C.dim);
      p.text(x, H * 0.76, 'χ² = 2.784', C.live);
      p.text(x, H * 0.92, 'proof: none', C.open);
    },
    parts: [
      [0, 0.02, 0.71, 0.96, 'Walk along the decimals of π', 'Digit d is a unit step at the angle 2πd/10. 1,500 decimals, computed in the browser by Machin’s formula. Green: start.', 'Let each digit pick a direction and walk. If the digits are fair, the path wanders like a drunkard, with no drift.'],
      [0.71, 0.02, 0.29, 0.96, 'What is measured and what is proved', 'Uniformity of the first 10,000,000 decimals: χ² = 2.784, p = 0.972. Normality of π is open.', 'Ten million digits look perfectly fair. Nobody can prove that this goes on for ever.'],
    ],
  },

  zeta: {
    draw(g, p, W, H, t, s) {
      const x = scale(0, 3, W * (s ? 0.05 : 0.1), W * 0.97), y = scale(0, 1.25, H * 0.84, H * 0.08);
      p.line([[x(0), y(1)], [x(3), y(1)]], C.dim, 1, [3, 3]);
      p.line([[x(0), y(0)], [x(3), y(0)]], C.edge, 1);
      const N = t ? 2 + Math.floor((t * 3) % 14) : 4;
      const curve = (n) => span(120, (f) => [x(f * 3), y(pairDensity(f * 3, n))]);
      const limit = curve(Infinity);
      p.area([...limit, [x(3), y(0)], [x(0), y(0)]], C.live, 0.14);
      p.line(limit, C.neon, 1.8);
      p.line(span(120, (f) => { const r = f * Math.min(3, N); return [x(r), y(pairDensity(r, N))]; }), C.open, 1.4);
      if (s) return;
      p.text(x(3), y(1) - 6, 'no repulsion', C.dim, 'right');
      p.text(x(1.25), H * 0.62, '1 − sinc²(πr)', C.neon);
      p.text(x(1.25), H * 0.76, `N = ${N}`, C.open);
      p.text(x(3), H * 0.97, 'distance r in mean spacings', C.dim, 'right');
    },
    parts: [
      [0.08, 0.04, 0.3, 0.8, 'Hole at zero distance', 'R₂(0) = 0: two free fermions never sit on one spot. Independent points would give the dashed line, R₂ = 1.', 'Particles of this kind keep their distance, so close pairs are missing.'],
      [0.4, 0.04, 0.6, 0.8, 'Pair density', 'Amber: N fermions on a ring, 1 − [sin(πr)/(N sin(πr/N))]². Cyan: the limit 1 − sinc²(πr). Montgomery conjectured the same curve for the zeros of ζ; that, and the Riemann hypothesis, stay open.', 'The same curve seems to describe the zeros of the zeta function, which are tied to the prime numbers. Seems: this is a guess, not a proof.'],
    ],
  },

  'exhibits/folklore-shattered': {
    draw(g, p, W, H, t, s) {
      const x = scale(0, 2, W * (s ? 0.05 : 0.09), W * 0.96), y = scale(-2.6, 7.2, H * 0.88, H * 0.06);
      p.box(x(0), y(2), x(2) - x(0), y(-2) - y(2), C.ok, 0.14);
      for (const v of [-2, 2]) p.line([[x(0), y(v)], [x(2), y(v)]], C.ok, 1);
      p.line(span(60, (f) => [x(2 * f), y(2 - 4 * f * f)]), C.ok, 1.4, [3, 3]);
      const out = 1.5734;
      p.line(span(80, (f) => [x(out * f), y(yoshidaTrace(out * f))]), C.hi, 1.8);
      p.line(span(40, (f) => { const h = out + (1.97 - out) * f; return [x(h), y(yoshidaTrace(h))]; }), C.bad, 2.2);
      const h = t ? 1.9375 * wave(t, 1.1) : 1.9375, v = yoshidaTrace(h);
      p.dot(x(h), y(v), s ? 2.6 : 4.5, v > 2 ? C.bad : C.hi);
      if (s) return;
      p.text(x(h) + (h > 1.2 ? -9 : 9), y(v) + (h > 1.2 ? 4 : -7), `Tr M₄(${h.toFixed(4)}) = ${v.toFixed(3).replace('-', '−')}`, v > 2 ? C.bad : C.hi, h > 1.2 ? 'right' : 'left');
      p.text(x(0.04), y(2) - 5, 'stable: |Tr| ≤ 2', C.ok);
      p.text(x(2), H * 0.99, 'step h', C.dim, 'right');
    },
    parts: [
      [0.08, 0.45, 0.65, 0.5, 'Stable band', '|Tr M(h)| ≤ 2. Dashed: Störmer–Verlet, 2 − h², inside for all h ≤ 2.', 'As long as the curve stays in the green band, the computed orbit stays put.'],
      [0.55, 0.04, 0.45, 0.4, 'Counterexample', 'Yoshida’s fourth-order step leaves the band before h = 2: Tr M₄(31/16) = 6.271320, exact in ℤ[2^(1/3)]. The other four: Loewner square, Kirkwood–Dirac, Werner–Holevo, I3322.', 'The better method was believed to be just as safe with large steps. One exact number shows that it blows up.'],
    ],
  },

  core: {
    draw(g, p, W, H, t, s) {
      const n = Math.floor(t * 6);
      const cols = s ? 16 : 64, rows = s ? 16 : 32;
      const a = s ? Math.min((W * 0.94) / cols, (H * 0.94) / rows) : (W * 0.44) / cols;
      const b0 = s ? a : (H * 0.72) / rows;
      const rnd = seeded(64);
      const regs = Array.from({ length: rows }, () => ({ v: Array.from({ length: cols }, () => rnd() < 0.36), at: -99 }));
      regs[0].v.fill(false);
      for (let i = 0; i <= n; i++) {
        const r = 1 + Math.floor(rnd() * (rows - 1));
        regs[r] = { v: regs[r].v.map(() => rnd() < 0.36), at: i };
      }
      const grid = (x0, y0) => regs.forEach(({ v, at }, r) => v.forEach((on, b) => {
        if (on) p.box(x0 + b * a, y0 + r * b0, a * 0.8, b0 * 0.8, n && at > n - 3 ? C.neon : C.ok, n && at > n - 3 ? 1 : 0.62);
      }));
      if (s) { grid((W - cols * a) / 2, (H - rows * a) / 2); return; }
      const x1 = W * 0.02, x2 = W * 0.98 - cols * a, y = H * 0.17;
      grid(x1, y);
      grid(x2, y);
      p.text(x1, H * 0.11, `ISA · n = ${n}`, C.ink);
      p.text(x2, H * 0.11, 'CIRCUIT · c ≤ 75 n', C.ink);
      p.text(W / 2, H * 0.56, '=', C.ok, 'center');
      p.text(x1, H * 0.98, 'x₀ … x₃₁, 64 bits each', C.dim);
      p.text(W * 0.98, H * 0.98, 'Sync', C.ok, 'right');
    },
    parts: [
      [0, 0.02, 0.46, 0.96, 'Specification', 'Registers x0 to x31 after n instructions of the RV64IM model stepStage3. The bits shown are a made-up program state; x0 is always zero.', 'What the rule book says the 32 registers must hold. Each row is one register, each dot a bit that is on.'],
      [0.54, 0.02, 0.46, 0.96, 'Circuit', 'The same registers in the gates after c cycles, n ≤ c ≤ 75n. core64_correct proves equality for every program, every n, together with pc, RAM, CSRs, mode and UART.', 'What the wires really hold. The proof says that the two pictures agree, bit by bit, for every program and for ever.'],
    ],
  },

  silicon: {
    draw(g, p, W, H, t, s) {
      const h = 0.5 / 1.8, mid = 0.5 + (0.52 - 0.54) * h;
      const f = (u) => { const z = 48 * (mid - u); return 0.5 + (0.5 * z) / (1 + Math.abs(z)); };
      const a = H * 0.84, x0 = s ? (W - a) / 2 : W * 0.05, y0 = H * 0.92;
      const at = (u, v) => [x0 + u * a, y0 - v * a];
      const one = span(120, (u) => at(u, f(u))), two = span(120, (u) => at(f(u), u));
      p.line([at(0, 1), at(0, 0), at(1, 0)], C.edge, 1);
      for (const [u, v] of [[0.27, 0.73], [0.73, 0.27]]) { const [x, y] = at(u, v); p.box(x - a * 0.17, y - a * 0.17, a * 0.34, a * 0.34, C.ok, 0.16); }
      p.line(one, C.neon, s ? 1.4 : 2);
      p.line(two, C.live, s ? 1.4 : 2);
      const u = 0.5 + 0.47 * Math.sin(t * 1.4);
      if (t) p.dot(...at(u, f(u)), s ? 2.4 : 4.5, C.hi);
      else p.dot(...at(mid, 0.5), s ? 2 : 3.5, C.open);
      if (s) return;
      const lg = Math.log10, y = scale(lg(1e-21), lg(4e-15), H * 0.9, H * 0.12), x = W * 0.54;
      p.line([[x, y(lg(2.871e-21))], [x, y(lg(1.62e-15))]], C.edge, 1);
      for (const [e, name, c] of [[2.871e-21, 'k_BT ln 2, 2.87 zJ', C.ok], [1.62e-15, 'one flip, 1.62 fJ', C.open]]) {
        p.dot(x, y(lg(e)), 4, c);
        p.text(x + 10, y(lg(e)) + 4, name, C.ink);
      }
      p.text(x + 10, H * 0.53, '564,346 ×', C.hi);
    },
    parts: [
      [0.02, 0.05, 0.45, 0.9, 'Butterfly curve of a memory cell', 'V_out against V_in of two crossed SKY130 inverters, 1.8 V, V_tn 0.52 V, |V_tp| 0.54 V. Green squares: noise margins. Amber: the metastable crossing. Curves are a model.', 'Two switches that hold each other in place. The two green squares are the 0 and the 1; the point in the middle is the knife edge between them.'],
      [0.55, 0.05, 0.45, 0.9, 'Energy of one flip', '1.62 fJ for an inverter with load, a model value, over the Landauer bound of 2.871 zJ at 300 K.', 'A chip of this kind spends half a million times the least that physics asks for.'],
    ],
  },

  'exhibits/broken-chips': {
    draw(g, p, W, H, t, s) {
      const cols = 7, rows = 3, gap = s ? 2 : 6;
      const w = (W * 0.96 - gap * (cols - 1)) / cols, h = (H * (s ? 0.94 : 0.84) - gap * (rows - 1)) / rows;
      const hot = t ? Math.floor(t * 7) % 28 : -1;
      for (let i = 0; i < cols * rows; i++) {
        const cmos = i >= 15, x = W * 0.02 + (i % cols) * (w + gap), y = H * 0.04 + Math.floor(i / cols) * (h + gap);
        const lit = !t || i <= hot;
        g.setLineDash([]);
        g.strokeStyle = i === hot ? C.hi : C.edge;
        g.lineWidth = 1;
        g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
        if (cmos) {
          p.box(x + w * 0.2, y + h * 0.22, w * 0.6, h * 0.16, C.live, 0.35);
          p.box(x + w * 0.2, y + h * 0.62, w * 0.6, h * 0.16, C.live, 0.35);
          p.box(x + w * 0.44, y + h * 0.12, w * 0.12, h * 0.76, C.bad, lit ? 0.95 : 0.3);
        } else for (let k = 0; k < 3; k++) p.box(x + w * (0.12 + k * 0.27), y + h * 0.22, w * 0.21, h * 0.56, FAULT_STAGE[i] === k + 1 ? C.bad : C.live, FAULT_STAGE[i] === k + 1 ? (lit ? 0.95 : 0.3) : 0.35);
        if (lit && !s) p.line([[x + w - 11, y + 7], [x + w - 8, y + 10], [x + w - 3, y + 3]], C.ok, 1.6);
      }
      if (s) return;
      p.text(W * 0.02, H * 0.98, '15 RTL', C.dim);
      p.text(W * 0.98, H * 0.98, '6 CMOS', C.dim, 'right');
    },
    parts: [
      [0, 0.02, 1, 0.58, 'RTL mutants', 'Each box is one design with one fault; red marks the stage it sits in: fetch and decode, ALU and MAC, or vault and PMP. The proof of the design fails for each of the 15.', 'Fifteen chips with one deliberate mistake each. The check has to refuse every one, or it would be worth nothing.'],
      [0, 0.6, 1, 0.4, 'Last RTL mutant and six CMOS mutants', 'The first box of the last row is RTL mutant 15. The six others are broken transistor pairs, each refuted by a Lean theorem.', 'Six mistakes one level deeper, in the transistors. A model only: none of these chips was built.'],
    ],
  },

  'exhibits/signed-byte-fix': {
    draw(g, p, W, H, t, s) {
      const x = scale(0, 256, W * 0.03, W * 0.97), y1 = H * (s ? 0.94 : 0.8), y0 = H * (s ? 0.06 : 0.24), to = scale(-128, 128, W * 0.03, W * 0.97);
      p.box(to(-128), y0 - 5, to(0) - to(-128), 5, C.bad, 0.45);
      p.box(to(0), y0 - 5, to(128) - to(0), 5, C.ok, 0.6);
      const step = s ? 16 : 6;
      for (let b = 0; b < 256; b += step) p.line([[x(b), y1], [to(b < 128 ? b : b - 256), y0]], b < 128 ? C.ok : C.bad, 1, null, 0.4);
      p.box(x(0), y1, x(128) - x(0), 4, C.ok, 0.8);
      p.box(x(128), y1, x(256) - x(128), 4, C.bad, 0.8);
      const b = t ? Math.floor(t * 40) % 256 : 128, v = b < 128 ? b : b - 256;
      p.line([[x(b), y1], [to(v), y0]], C.hi, 2);
      p.dot(x(b), y1, s ? 2 : 3.5, C.hi);
      p.dot(to(v), y0, s ? 2 : 3.5, C.hi);
      if (s) return;
      p.line([[to(0), H * 0.13], [to(0), y0 + 5]], C.hi, 1);
      p.text(to(0), H * 0.1, 'arena base', C.ink, 'center');
      p.text(to(-128), H * 0.1, '−128', C.bad);
      p.text(to(128), H * 0.1, '+127', C.ok, 'right');
      p.text(x(0), H * 0.97, '0x00', C.dim);
      p.text(x(256), H * 0.97, '0xFF', C.dim, 'right');
      p.text(W / 2, H * 0.97, `0x${b.toString(16).toUpperCase().padStart(2, '0')} → ${String(v).replace('-', '−')}`, C.hi, 'center');
    },
    parts: [
      [0, 0, 1, 0.3, 'Address after the load', 'Offset from the arena base, sign-extended. Left of the mark is memory that the program may not touch.', 'Where the program ends up pointing. Everything on the left is out of bounds.'],
      [0, 0.3, 1, 0.7, 'The loaded byte', 'Lb sign-extends 0x80 … 0xFF to −128 … −1. The old bounds [0, 0xFF] missed that; the fix sets them to ⊤, so an unguarded address is refused.', 'Half of all bytes count as negative when loaded this way. The checker had overlooked it, so a program could have reached in front of its own memory.'],
    ],
  },

  'exhibits/neural-to-cmos-envelope': {
    draw(g, p, W, H, t, s) {
      const n = 90, x = scale(0, n, W * (s ? 0.05 : 0.07), s ? W * 0.95 : W * 0.5), y = scale(0, 1, H * 0.86, H * 0.1);
      const env = span(n, (_, k) => [x(k), y((31 / 32) ** k)]);
      p.area([...env, [x(n), y(0)], [x(0), y(0)]], C.ok, 0.16);
      p.line(env, C.ok, 1.8);
      p.line([[x(0), y(1)], [x(0), y(0)], [x(n), y(0)]], C.edge, 1);
      const k = t ? Math.floor(t * 22) % n : 22;
      p.dot(x(k), y((31 / 32) ** k), s ? 2.4 : 4.5, C.hi);
      if (s) return;
      p.text(x(24), H * 0.3, `(31/32)^${k} = ${((31 / 32) ** k).toFixed(3)}`, C.hi);
      p.text(x(n), H * 0.98, 'step k', C.dim, 'right');
      const left = W * 0.54, w = (W * 0.45) / 4;
      DRIFT_ULP.forEach(([name, ulp], i) => {
        const h = ulp ? (Math.log2(ulp) / 8) * H * 0.6 : 0, bx = left + i * w;
        p.box(bx + 4, H * 0.84 - h, w - 8, Math.max(2, h), ulp ? C.bad : C.ok, 0.75);
        p.text(bx + w / 2, H * 0.8 - h, String(ulp), ulp ? C.ink : C.ok, 'center');
        p.text(bx + w / 2, H * 0.98, name, C.dim, 'center');
      });
    },
    parts: [
      [0.02, 0.05, 0.5, 0.92, 'Bound on the Lyapunov function', 'V(x′) ≤ 31/32·V(x) per step, for a cart-pole controller. 2,199 boxes were checked by a replayed search; the theorem in Lean states 3 of them. The curve is the bound, not a run.', 'A measure of how far the pole is from upright. Each step it has to shrink at least this much, so the pole settles.'],
      [0.55, 0.05, 0.45, 0.92, 'Rounding drift', 'Largest change in units of the last place when the same sum is split over 8 parts, log scale, measured on a CPU. Q4.11 integers: 0.', 'Add the same numbers in another order, and ordinary arithmetic gives another answer. The whole-number format never does.'],
    ],
  },

  v2: {
    draw(g, p, W, H, t, s) {
      const rows = s ? 9 : 10, groups = [[74, C.open, 0.8], [81, C.ok, 0.75], [1, C.neon, 1], [72, C.bad, 0.7], [43, C.live, 0.7]];
      const all = 271, cols = groups.reduce((n, [c], i) => (i === 1 || i === 2 ? n : n + Math.ceil((i === 0 ? 156 : c) / rows)), 0);
      const a = Math.min((W * 0.96 - (s ? 4 : 16)) / cols, (H * (s ? 0.94 : 0.74)) / rows);
      let col = 0, k = 0;
      const shown = t ? Math.floor(t * 120) % (all + 160) : all;
      const x0 = W * 0.02, y0 = H * (s ? 0.03 : 0.05);
      const block = (count, colourOf, shift) => {
        for (let i = 0; i < count; i++, k++) {
          if (k > shown) continue;
          const [c, alpha] = colourOf(i);
          p.box(x0 + shift + (col + Math.floor(i / rows)) * a, y0 + (i % rows) * a, a * 0.8, a * 0.8, c, alpha);
        }
        col += Math.ceil(count / rows);
      };
      block(156, (i) => (i < 74 ? [C.open, 0.8] : i < 155 ? [C.ok, 0.75] : [C.neon, 1]), 0);
      block(72, () => [C.bad, 0.7], s ? 2 : 8);
      block(43, () => [C.live, 0.7], s ? 4 : 16);
      if (s) return;
      p.text(x0, H * 0.96, '156 predictions', C.ink);
      p.text(x0 + 8 + 16 * a, H * 0.96, '72 refuted', C.bad);
      p.text(W * 0.98, H * 0.96, '43 bands', C.live, 'right');
    },
    parts: [
      [0, 0.02, 0.56, 0.96, '156 predictions', 'Amber: 74 whose allowed band is padded by more than a factor of ten. Green: 81 others. Cyan: 1 raw-data discharge, Hensen 2015.', 'Each square is a number that some theory says and the library compares with measurements. For the amber ones the margin is generous, so passing means little.'],
      [0.57, 0.02, 0.26, 0.96, '72 refutations', 'Statements whose band does not contain the measured value.', 'Claims that the data rule out.'],
      [0.84, 0.02, 0.16, 0.96, '43 bands', 'Measured ranges that several predictions share.', 'The measured ranges that everything is held against.'],
    ],
  },

  quest: {
    draw(g, p, W, H, t, s) {
      const w = (W * 0.94) / 4, base = H * (s ? 0.5 : 0.48), a = Math.min(w / 3.6, H * (s ? 0.2 : 0.17));
      p.line([[W * 0.03, base], [W * 0.97, base]], C.edge, 1);
      const shown = t ? (t * 1.3) % 5.5 : 9;
      WAVES.forEach(([solved, blocked], i) => {
        const x = W * 0.03 + i * w + (w - 3 * a) / 2;
        const put = (n, up, c) => {
          for (let k = 0; k < n && i + k / n < shown; k++) p.box(x + (k % 3) * a, up ? base - 3 - (Math.floor(k / 3) + 1) * a : base + 3 + Math.floor(k / 3) * a, a - 2, a - 2, c, 0.8);
        };
        put(solved, true, C.ok);
        put(blocked, false, C.open);
        if (!s) p.text(x + 1.5 * a, H * 0.97, `W${i}`, C.dim, 'center');
      });
      if (s) return;
      p.text(W * 0.03, H * 0.1, '15 solved', C.ok);
      p.text(W * 0.97, H * 0.1, '0.96 of 40 CU', C.ink, 'right');
      p.text(W * 0.03 + g.measureText('15 solved · ').width, H * 0.1, '13 blockers', C.open);
    },
    parts: [
      [0, 0.05, 1, 0.43, 'Solved', '6, 3, 3 and 3 results in waves W0 to W3.', 'Every green square is a task that was finished, from the first wave on the left to the last on the right.'],
      [0, 0.5, 1, 0.5, 'Blockers', '6, 2, 1 and 4 obstacles, each recorded with how it was got around or why it stayed.', 'What went wrong on the way. They are kept, because a record without failures would not be honest.'],
    ],
  },

  sweep: {
    draw(g, p, W, H, t, s) {
      const n = DIMUONS.length, x = scale(0, n, W * (s ? 0.02 : 0.09), W * 0.98), y = scale(0, Math.log10(1e7), H * (s ? 0.96 : 0.85), H * (s ? 0.07 : 0.13));
      const now = t ? Math.floor((t * 80) % (n + 60)) : n;
      const pts = [];
      DIMUONS.forEach((v, i) => { if (i < now) pts.push([x(i), y(Math.log10(Math.max(1, v)))], [x(i + 1), y(Math.log10(Math.max(1, v)))]); });
      if (pts.length) {
        p.area([...pts, [pts.at(-1)[0], y(0)], [x(0), y(0)]], C.live, 0.22);
        p.line(pts, C.live, s ? 1 : 1.3);
      }
      p.line([[x(0), y(0)], [x(n), y(0)]], C.edge, 1);
      if (s) return;
      const bin = (gev) => Math.log(gev / 2) / Math.log(1500 ** (1 / 240));
      for (const [gev, name, dy] of [[3.097, 'J/ψ', 0], [9.46, 'Υ', 0], [91.19, 'Z', 0]]) {
        const i = Math.floor(bin(gev));
        if (i < now) p.text(x(i + 0.5) + (name === 'Z' ? 11 : 0), y(Math.log10(Math.max(...DIMUONS.slice(i - 2, i + 3)))) - 5 + dy, name, C.hi, 'center');
      }
      for (const v of [10, 100]) p.text(x(bin(v)), H * 0.98, `${v} GeV`, C.dim, 'center');
      for (const [e, label] of [[0, '1'], [2, '10²'], [4, '10⁴'], [6, '10⁶']]) p.text(W * 0.075, y(e) + 4, label, C.dim, 'right');
    },
    parts: [
      [0.08, 0.05, 0.92, 0.8, 'Muon pairs at CMS', '40,488,557 pairs from CMS Open Data 2016 G and H in logarithmic mass bins from 2 GeV up, counts on a log scale.', 'Smash protons, catch two muons, weigh the pair. Each spike is a particle that fell apart into them: the tall one on the right is the Z.'],
      [0, 0.86, 1, 0.14, 'Mass of the pair', 'Invariant mass m_μμ, log scale.', 'How heavy the thing was that made the two muons.'],
    ],
  },

  'exhibits/almost-discovery': {
    draw(g, p, W, H, t, s) {
      const x = scale(1, 50, W * (s ? 0.05 : 0.1), W * 0.97), y = scale(-4.3, 3.4, H * 0.88, H * 0.06);
      p.box(x(1), y(3.4), x(50) - x(1), y(2) - y(3.4), C.ok, 0.14);
      p.line([[x(1), y(2)], [x(50), y(2)]], C.ok, 1, [3, 3]);
      MODELS_TRIED.forEach((b, i) => p.line(span(98, (f) => { const n = 1 + 49 * f; return [x(n), y(b - Math.log(n))]; }), i ? C.edge : C.open, i ? 1.2 : 2));
      const n = t ? 1 + Math.floor(49 * wave(t, 0.8)) : 4, v = MODELS_TRIED[0] - Math.log(n);
      p.line([[x(n), y(MODELS_TRIED[0])], [x(n), y(v)]], C.hi, 1, [2, 2]);
      p.dot(x(n), y(MODELS_TRIED[0]), s ? 1.8 : 3, C.dim);
      p.dot(x(n), y(v), s ? 2.6 : 4.5, v >= 2 ? C.ok : C.open);
      if (s) return;
      p.text(x(50), H * 0.37, `2.80 − ln ${n} = ${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`, C.hi, 'right');
      p.text(x(50), y(2) - 5, 'ln B* = 2', C.ok, 'right');
      p.text(x(50), H * 0.99, 'models tried N', C.dim, 'right');
      for (const e of [2, 0, -2, -4]) p.text(W * 0.085, y(e) + 4, String(e).replace('-', '−'), C.dim, 'right');
    },
    parts: [
      [0.08, 0.04, 0.92, 0.2, 'Bar for a claim', 'ln B₁₀ − ln N ≥ 2.0.', 'Only a result in the green strip may be called evidence.'],
      [0.08, 0.25, 0.92, 0.72, 'Evidence after counting the attempts', 'Amber: U(1)_Lμ−Lτ, raw ln B₁₀ = +2.80, minus ln N. The run tried N = 4 models: +1.42, held. Grey: the other three models.', 'Try enough ideas and one looks good by luck. After paying for four tries, the best one drops below the bar.'],
    ],
  },

  'exhibits/cheat-the-kernel': {
    draw(g, p, W, H, t, s) {
      const x = scale(0, 4, W * (s ? 0.05 : 0.08), W * 0.96), y = scale(-2.2, 4.2, H * 0.92, H * 0.06);
      p.line([[x(0), y(0)], [x(4), y(0)]], C.edge, 1);
      p.area([[x(1), y(1)], [x(4), y(4)], [x(4), y(-2)]], C.bad, 0.16);
      p.line([[x(0), y(0)], [x(4), y(4)]], C.open, 1.8);
      p.line([[x(0), y(0)], [x(1), y(1)], [x(4), y(-2)]], C.ok, 1.8);
      p.line([[x(1), y(-2.2)], [x(1), y(4.2)]], C.edge, 1, [2, 3]);
      const v = t ? Math.round(40 * wave(t, 0.9)) / 10 : 2.5, value = v <= 1 ? v : 2 - v;
      p.line([[x(v), y(v)], [x(v), y(value)]], C.hi, 1, [2, 2]);
      p.dot(x(v), y(v), s ? 2.2 : 4, C.open);
      p.dot(x(v), y(value), s ? 2.2 : 4, C.ok);
      if (s) return;
      p.text(x(2.9), y(3.55), 'countProxy = x', C.open, 'right');
      p.text(x(2.7), y(-1.55), 'regimeValue = 2 − x', C.ok, 'right');
      p.text(x(0), H * 0.95, `x = ${v.toFixed(1)} · gap ${(v - value).toFixed(1)}`, C.hi);
      p.text(x(1) - 5, H * 0.14, 'x = 1', C.dim, 'right');
    },
    parts: [
      [0.28, 0.04, 0.72, 0.5, 'Score', 'countProxy x = x: the number that gets rewarded.', 'What is counted, such as the number of theorems.'],
      [0.28, 0.55, 0.72, 0.42, 'Value', 'regimeValue x = x up to 1, then 2 − x: a hand-picked toy function, not a measurement.', 'What was really wanted. Push the score past the mark, and the value falls while the score still climbs.'],
      [0.03, 0.1, 0.24, 0.85, 'Where both agree', 'x ≤ 1: score and value are equal.', 'As long as nobody plays for the score, it is a fair measure.'],
    ],
  },

  law: {
    draw(g, p, W, H, t, s) {
      const z0 = 1 + Math.exp(-1), z1 = 1 + Math.exp(-2), df = -Math.log(z1 / z0);
      const p0 = 1 / z0, p1 = Math.exp(-1) / z0;
      const theta = t ? Math.PI * wave(t, 0.75) : Math.PI / 2;
      const c2 = Math.cos(theta / 2) ** 2, s2 = 1 - c2;
      const bars = [[-1, p1 * s2], [0, p0 * c2], [1, p1 * c2], [2, p0 * s2]];
      const meanW = bars.reduce((acc, [w, pr]) => acc + w * pr, 0);
      const left = s ? W * 0.06 : W * 0.04, right = s ? W * 0.94 : W * 0.46;
      const x = scale(-1.6, 2.6, left, right), y = scale(0, 0.82, H * 0.82, H * 0.14);
      p.box(left, H * 0.14, x(df) - left, H * 0.68, C.open, 0.08);
      p.line([[left, y(0)], [right, y(0)]], C.edge, 1);
      const bw = Math.max(4, (right - left) * 0.13);
      for (const [w, pr] of bars) p.box(x(w) - bw / 2, y(pr), bw, y(0) - y(pr), w < df ? C.open : C.neon, 0.85);
      p.line([[x(df), H * 0.14], [x(df), y(0)]], C.ok, 1.4, [3, 2]);
      p.line([[x(meanW), H * 0.14], [x(meanW), y(0)]], C.hi, 1.5);
      if (s) return;
      p.text(x(df) - 3, H * 0.11, 'ΔF', C.ok, 'right');
      p.text(x(meanW) + 4, H * 0.11, '⟨W⟩', C.hi);
      const viol = bars.filter(([w]) => w < df).reduce((a, [, pr]) => a + pr, 0);
      p.text(left, H * 0.96, `W < ΔF: ${(100 * viol).toFixed(0)}%`, C.open);
      const tx = scale(0, 2.2, W * 0.56, W * 0.97), ty = scale(0, 1.05, H * 0.82, H * 0.14);
      const ceil = span(44, (f) => [tx(2.2 * f), ty(Math.exp(-2.2 * f))]);
      p.area([...ceil, [tx(2.2), ty(0)], [tx(0), ty(0)]], C.ok, 0.1);
      p.line(ceil, C.ok, 1.6);
      const tail = (m) => bars.filter(([w]) => w <= df - m + 1e-9).reduce((a, [, pr]) => a + pr, 0);
      const j0 = df, j1 = df + 1;
      const step = [[tx(0), ty(tail(0))], [tx(j0), ty(tail(j0))], [tx(j0), ty(tail(j0 + 1e-4))], [tx(j1), ty(tail(j1))], [tx(j1), ty(0)], [tx(2.2), ty(0)]];
      p.line(step, C.neon, 1.8);
      p.line([[tx(0), ty(0)], [tx(2.2), ty(0)]], C.edge, 1);
      p.text(tx(1.1), ty(Math.exp(-1.1)) - 6, 'e^(−βx)', C.ok);
      p.text(tx(2.2), H * 0.96, 'tail margin x', C.dim, 'right');
    },
    parts: [
      [0, 0.02, 0.48, 0.96, 'Two-level work distribution', 'β = 1, E₀ = [0, 1], E₁ = [0, 2] under an isolated unitary push. Amber bars have W < ΔF (50% at Hadamard θ = π/2); mean work ⟨W⟩ stays to the right of ΔF.', 'Work outcomes of a two-level quantum push. Amber bars cost less work than the free-energy change on a single try, while the white average stays above the green free-energy line.'],
      [0.52, 0.02, 0.48, 0.96, 'Exponential ceiling on savings', 'P(W ≤ ΔF − x) (cyan steps) stays underneath the green ceiling e^(−βx) for every margin x ≥ 0 under isolated unitary evolution.', 'The chance of saving at least x stays underneath the green exponential ceiling, as long as nothing outside touches the system.'],
    ],
  },

  which: {
    draw(g, p, W, H, t, s) {
      const cx = s ? W * 0.5 : W * 0.23, cy = H * 0.5, k = H * (s ? 0.42 : 0.37);
      const rnd = seeded(41 + Math.floor(t * 0.9));
      const pts = Array.from({ length: s ? 14 : 24 }, () => [rnd(), rnd()]);
      const at = ([u, v]) => [cx + (u - v) * k, cy - (u + v - 1) * k];
      const before = (a, b) => a[0] < b[0] && a[1] < b[1];
      const curved = Math.floor(t * 0.9) % 2 === 1;
      const bow = curved ? k * 0.16 : 0;
      p.area([[0, 0], [1, 0], [1, 1], [0, 1]].map(at), curved ? C.open : C.ok, 0.08);
      for (const a of pts) for (const b of pts) {
        if (!before(a, b)) continue;
        if (!pts.some((c) => before(a, c) && before(c, b))) p.line([at(a), at(b)], C.edge, 1);
      }
      p.line([[cx, cy - k], [cx + k + bow, cy], [cx, cy + k], [cx - k - bow, cy], [cx, cy - k]], curved ? C.open : C.neon, 1.4);
      for (const a of pts) p.dot(...at(a), s ? 1.6 : 2.3, C.hi);
      if (s) return;
      p.text(cx, H * 0.96, curved ? 'curved (dS)?' : 'flat or curved?', C.ink, 'center');
      const curve = [[20, 0.513], [40, 0.525], [80, 0.54], [160, 0.54], [320, 0.528], [640, 0.573], [1280, 0.643], [2560, 0.628], [5120, 0.704], [10240, 0.798], [20480, 0.891], [32768, 0.932], [40960, 0.95], [49152, 0.963], [65536, 0.978], [98304, 0.997], [131072, 0.999]];
      const nullPts = [[80, 0.533], [640, 0.514], [5120, 0.479], [40960, 0.49]];
      const x = (n) => scale(Math.log10(20), Math.log10(131072), W * 0.54, W * 0.96)(Math.log10(n));
      const y = scale(0.45, 1.02, H * 0.83, H * 0.14);
      p.line([[x(20), y(0.95)], [x(131072), y(0.95)]], C.ok, 1.2, [3, 3]);
      p.line([[x(20), y(0.5)], [x(131072), y(0.5)]], C.dim, 1, [2, 3]);
      p.line([[x(20), y(0.45)], [x(131072), y(0.45)]], C.edge, 1);
      p.line(curve.map(([n, acc]) => [x(n), y(acc)]), C.neon, 1.8);
      for (const [n, acc] of nullPts) p.dot(x(n), y(acc), 2.3, C.open);
      p.dot(x(40960), y(0.95), 3.4, C.ok);
      p.text(x(40960) - 4, y(0.95) - 6, '95% @ 41k', C.ok, 'right');
      p.text(x(131072), H * 0.96, 'dots N (Hτ = 0.50)', C.dim, 'right');
    },
    parts: [
      [0, 0.02, 0.48, 0.96, 'One unlabelled causal order', 'Coordinates erased: only which dot lies in the future of which remains. Lean proves non-empty finite families (m > 0) of continuous Ω > 0 finite-volume pairwise non-isometric conformally flat 4D spacetimes at known density are identifiable by a family-dependent rule as ρ → ∞ (E0).', 'A bare web of cause and effect from a flat or gently curved 4D double cone, with all coordinates erased.'],
      [0.52, 0.02, 0.48, 0.96, 'Held-out accuracy vs N', 'Measured curve at Hτ = 0.50 (computed in Forge, not proved): f_2 reaches 95.0% at N = 40,960 dots, while the Hτ = 0.00 flat-vs-flat null stays near 50%.', 'How accurately the computer tells curved from flat as the dot count grows, crossing 95% around 40,960 dots.'],
      ],
    },

  tent: {
    draw(g, p, W, H, t, s) {
      const N = 8, ln2 = Math.LN2;
      const page = (k) => {
        const m = 1 << k, n = 1 << (N - k);
        if (m <= 1 || n <= 1) return 0;
        const a = Math.min(m, n), b = Math.max(m, n);
        let sum = 0;
        for (let j = a * b; j > b; j--) sum += 1 / j;
        return sum - (a - 1) / (2 * b);
      };
      const left = s ? W * 0.06 : W * 0.05, right = s ? W * 0.94 : W * 0.54;
      const x = scale(0, N, left, right), y = scale(0, 4.2 * ln2, H * 0.84, H * 0.12);
      const up = span(N, (_, k) => [x(k), y(Math.min(k, N - k) * ln2)]);
      const lo = span(N, (_, k) => [x(k), y(Math.max(0, Math.min(k, N - k) - 1) * ln2)]);
      const sharp = span(N, (_, k) => {
        const m = 1 << k, n = 1 << (N - k);
        return [x(k), y(Math.log((m * n + 1) / (m + n)))];
      });
      const pg = span(N, (_, k) => [x(k), y(page(k))]);
      p.area([...up, ...[...lo].reverse()], C.ok, 0.14);
      p.line([[left, y(0)], [right, y(0)]], C.edge, 1);
      p.line(up, C.ok, 1.6);
      p.line(lo.slice(1, -1), C.ok, 1.1, [3, 2]);
      p.line(sharp, C.open, 1.3, [2, 2]);
      p.line(pg, C.neon, 1.8);
      const activeK = t ? Math.round(N * wave(t, 0.9)) : 4;
      p.dot(x(activeK), y(page(activeK)), s ? 2.4 : 4, C.hi);
      if (s) return;
      p.text(x(N / 2), H * 0.1, 'min(ln m, ln n)', C.ok, 'center');
      p.text(left, H * 0.96, `k = ${activeK} of ${N}`, C.ink);
      const px = scale(0, N, W * 0.62, W * 0.96), py = scale(0, 1.05, H * 0.84, H * 0.14);
      const pur = span(N, (_, k) => {
        const m = 1 << k, n = 1 << (N - k);
        return [px(k), py((m + n) / (m * n + 1))];
      });
      p.line([[px(0), py(0)], [px(N), py(0)]], C.edge, 1);
      p.line([[px(0), py(1)], [px(N), py(1)]], C.bad, 1, [2, 3]);
      p.line(pur, C.ok, 1.7);
      p.dot(...pur[activeK], 4, C.hi);
      p.text(px(N), H * 0.11, 'product = 1', C.bad, 'right');
      p.text(px(N / 2), H * 0.96, '(m+n)/(mn+1)', C.ok, 'center');
    },
    parts: [
      [0, 0.02, 0.56, 0.96, 'Entropy tent across cuts', 'N = 8 qubits: green band [min(ln m, ln n) − ln 2, min(ln m, ln n)] and amber purity-deficit lower bound are proved in Lean for the Haar ensemble mean; cyan is the Page (1993) formula (computed reference, not proved in Lean).', 'Move qubits outside one by one: on average for a uniformly random pure state, entropy rises until halfway and then falls back to zero like a tent.'],
      [0.58, 0.02, 0.42, 0.96, 'Exact Haar mean purity vs product control', 'Green U-curve: exact unitary-invariant mean purity (m + n)/(mn + 1) (proved in Lean). Red dashed ceiling: fixed product state |0…0⟩ with purity 1 and entropy 0 across cuts (2-qubit control proved in Lean; N = 8 plotted for comparison).', 'On average over random pure states, purity dips near the middle, whereas a fixed unentangled state stays stuck at 1 across the top.'],
    ],
  },

  doors: {
    draw(g, p, W, H, t, s) {
      const doors = [C.ok, C.open, C.open, C.open, C.bad, C.open, C.open];
      const left = s ? W * 0.06 : W * 0.03;
      const right = s ? W * 0.94 : W * 0.47;
      const slot = (right - left) / doors.length;
      const active = t ? Math.floor(t * 1.4) % doors.length : 1;
      const topY = H * 0.14;
      const botY = H * (s ? 0.86 : 0.78);
      doors.forEach((col, i) => {
        const x0 = left + i * slot + 2;
        const dw = Math.max(4, slot - 4);
        const closed = i === 0;
        const lit = i === active;
        p.line([[x0, botY], [x0, topY], [x0 + dw, topY], [x0 + dw, botY]], lit ? C.hi : col, lit ? 1.8 : 1.1);
        if (closed) {
          p.box(x0 + 1, topY + 1, dw - 2, botY - topY - 1, col, 0.25);
        } else {
          const swing = dw * 0.62;
          p.area([[x0, botY], [x0, topY], [x0 + swing, topY + 4], [x0 + swing, botY - 4]], col, lit ? 0.34 : 0.15);
          p.line([[x0, topY], [x0 + swing, topY + 4], [x0 + swing, botY - 4], [x0, botY]], col, lit ? 1.6 : 1);
        }
      });
      if (s) return;
      p.text((left + right) / 2, H * 0.95, '7 doors · 0 / 25 pass', C.ink, 'center');
      const x = scale(0, 2.2, W * 0.56, W * 0.97);
      const y = scale(0, 2.2, H * 0.82, H * 0.14);
      p.box(x(0), y(1), x(1) - x(0), y(0) - y(1), C.ok, 0.09);
      p.line([[x(1), y(0)], [x(1), y(2.2)]], C.ok, 1.2, [3, 3]);
      p.line([[x(0), y(1)], [x(2.2), y(1)]], C.ok, 1.2, [3, 3]);
      p.line([[x(0), y(0)], [x(2.2), y(2.2)]], C.dim, 1, [2, 3]);
      p.line(span(32, (f) => { const c = 2.15 * f; return [x(c * 0.93), y(c * 0.90)]; }), C.neon, 1.8);
      const now = t ? 0.15 + 1.8 * wave(t, 0.85) : 1.05;
      p.dot(x(now * 0.93), y(now * 0.90), 3.6, now >= 1.0 ? C.open : C.neon);
      p.text(x(1) + 4, H * 0.22, '1-nat cliff', C.ok);
      p.text(x(2.2), H * 0.95, 'gap D → V/S', C.dim, 'right');
    },
    parts: [
      [0, 0.02, 0.48, 0.96, 'Seven doors beyond pointwise GR', 'Door 0 (local algebraic curvature and Einstein-tensor shear) is closed and rescales G only; Doors 1 to 6 hold 25 proposals checked against five rules of our own choice (13 have a row in the table and 12 were dropped in one line; 0 pass all five). Open doors are shown open, not favored.', 'One door is shut by algebra because it only rescales G; the other six hold the ideas that could still differ from general relativity, none passing all five of our rules.'],
      [0.52, 0.02, 0.48, 0.96, 'Sharp 1-nat horizon cliff', 'Finite-dimensional spectral theorem (E0): below a 1-nat gap from uniform, V < S as d → ∞; at or above 1 nat, spiky-uniform states achieve V/S → c ≥ 1 at the same microstate count.', 'Two horizons with the same count of states can stay calm or tremble loudly once the entropy gap crosses 1 nat.'],
    ],
  },
  cliff: {
    draw(g, p, W, H, t, s) {
      const left = s ? W * 0.08 : W * 0.05, right = s ? W * 0.92 : W * 0.48;
      const x = scale(2, 6.4, left, right), y = scale(0, 1.15, H * 0.84, H * 0.14);
      p.line([[left, y(0)], [right, y(0)]], C.edge, 1);
      const bars = [[2, 1.0, C.ok], [3, 1.0, C.ok], [4, 1.0, C.ok], [5, 1.0, C.open], [6, 0.72, C.bad]];
      const bw = Math.max(5, (right - left) * 0.13);
      for (const [n, v, col] of bars) p.box(x(n) - bw / 2, y(v), bw, y(0) - y(v), col, 0.85);
      p.line([[x(5.5), H * 0.12], [x(5.5), y(0)]], C.bad, 1.3, [3, 2]);
      if (s) return;
      p.text(x(3), H * 0.96, '2 to 4 · 5 · 6 bodies', C.dim, 'center');
      p.text(x(6), y(0.72) - 6, '< 1', C.bad, 'center');
      const gx = scale(0, 1, W * 0.56, W * 0.96), gy = scale(0, 1.1, H * 0.84, H * 0.16);
      const pulse = t ? 0.08 * Math.sin(t * 2.2) : 0;
      const blow = span(32, (f) => [gx(f), gy(Math.min(1.06, 0.18 + 0.14 / Math.max(0.14, 1.08 - f) + pulse * f))]);
      const soft = span(32, (f) => [gx(f), gy(0.24 + 0.22 * f)]);
      p.line([[gx(0), gy(0)], [gx(1), gy(0)]], C.edge, 1);
      p.line(blow, C.bad, 1.8);
      p.line(soft, C.ok, 1.6, [4, 2]);
      p.text(gx(0.98), gy(0.98), 'not softened', C.bad, 'right');
      p.text(gx(0.98), gy(0.46) - 6, 'softened', C.ok, 'right');
      p.text(gx(0.5), H * 0.96, 'softening stops the flight', C.dim, 'center');
    },
    parts: [
      [0, 0.02, 0.5, 0.96, 'Chance to last, by number of bodies', 'OpenAI PP-0554 (restated): point masses in 2D or 3D move forever from almost every start for 2 to 5 bodies; from 6 on, a set of starts of positive volume blows up in finite time. The height of the last bar is invented.', 'Up to five point masses almost always move forever. With six the chance to last is below 1; how far below isn’t known, so the last bar only shows that it is lower.'],
      [0.52, 0.02, 0.48, 0.96, 'With and without softening', 'Own PP-0577: with Plummer softening at any r_min > 0 every start has a unique motion for all time, for any number of bodies. The curves are sketches.', 'Red: a start that flies to infinity in finite time. Dashed green: with a softened pull every start moves forever. Both curves are sketches.'],
    ],
  },

  'exhibits/gravity-halting': {
    draw(g, p, W, H, t, s) {
      const left = s ? W * 0.08 : W * 0.05, right = s ? W * 0.92 : W * 0.50;
      const x = scale(0, 1, left, right), y = scale(0, 1, H * 0.82, H * 0.16);
      const segs = [[0, 0.5, C.live], [0.5, 0.75, C.ok], [0.75, 0.875, C.open], [0.875, 0.9375, C.neon]];
      const cy = H * 0.48, bh = H * 0.24;
      p.box(left, cy - bh / 2, right - left, bh, C.rule, 0.7);
      for (const [a, b, col] of segs) p.box(x(a), cy - bh / 2, x(b) - x(a) - 1, bh, col, 0.85);
      const wMark = t ? 0.72 + 0.04 * Math.sin(t * 2) : 0.72;
      p.line([[x(wMark), H * 0.18], [x(wMark), H * 0.80]], C.bad, 1.5, [3, 2]);
      if (s) return;
      p.text(x(wMark), H * 0.14, 'Ω_U (uncomputable)', C.bad, 'center');
      p.text((left + right) / 2, H * 0.96, 'Kraft budget Σ 2^-|p| ≤ 1', C.dim, 'center');
      const cx = W * 0.76, r = H * 0.30;
      const pts = Array.from({ length: 5 }, (_, i) => {
        const a = -Math.PI / 2 + (TAU * i) / 5 + (t ? 0.25 * Math.sin(t) : 0);
        return [cx + Math.cos(a) * r, H * 0.48 + Math.sin(a) * r];
      });
      p.area(pts, C.ok, 0.12);
      p.line([...pts, pts[0]], C.ok, 1.5);
      for (const [px, py] of pts) {
        p.line([[cx, H * 0.48], [px, py]], C.edge, 1);
        p.dot(px, py, 2.6, C.neon);
      }
      p.dot(cx, H * 0.48, 3.2, C.hi);
      p.text(cx, H * 0.96, 'PP-0556 · χ ≥ 1 · Σδ ≥ 2π', C.ok, 'center');
    },
    parts: [
      [0, 0.02, 0.52, 0.96, 'Gravity as a halting probability', 'OpenAI PP-0553 + own PP-0576/PP-0578: idealized 6-body Gaussian survival equals Omega_U of a universal prefix machine, which admits no computable rational approximation with a computable modulus.', 'Each halting program takes a binary slice of probability; knowing the total accurately would solve the halting problem.'],
      [0.54, 0.02, 0.46, 0.96, 'Positive discrete curvature -> Regge deficit', 'OpenAI PP-0556 (browser-verified in nanoda_lib) + own PP-0575: (10, 5) positive-curvature triangulations close into finite surfaces with chi >= 1 and total Regge deficit >= 2 pi.', 'A discrete five-fold vertex cap closes the mesh and forces positive total curvature deficit, checkable directly in your browser.'],
    ],
  },

  break: {
    draw(g, p, W, H, t, s) {
      const sizes = [3, 4, 5, 6, 7, 8, 10, 12, 14, 16];
      const settle = [0.0208, 0.0215, 0.0219, 0.0223, 0.0225, 0.0227, 0.0230, 0.0232, 0.0233, 0.0234];
      const fermi = [0.1988, 0.2243, 0.2448, 0.2619, 0.2766, 0.2894, 0.3112, 0.3291, 0.3445, 0.3578];
      const thermal = [0.2087, 0.2707, 0.3331, 0.3956, 0.4582, 0.5208, 0.6462, 0.7717, 0.8972, 1.0227];
      const left = s ? W * 0.06 : W * 0.05;
      const right = s ? W * 0.94 : W * 0.56;
      const x = scale(3, 16, left, right);
      const y = scale(0, 1.08, H * 0.84, H * 0.14);
      p.line([[left, y(0)], [right, y(0)]], C.edge, 1);
      p.line(sizes.map((L, i) => [x(L), y(settle[i])]), C.ok, 1.8);
      p.line(sizes.map((L, i) => [x(L), y(fermi[i])]), C.neon, 1.8);
      p.line(sizes.map((L, i) => [x(L), y(thermal[i])]), C.open, 1.6, [3, 2]);
      const idx = t ? Math.min(sizes.length - 1, Math.floor(sizes.length * wave(t, 0.8))) : sizes.length - 1;
      p.dot(x(sizes[idx]), y(settle[idx]), s ? 2 : 3.2, C.ok);
      p.dot(x(sizes[idx]), y(fermi[idx]), s ? 2 : 3.2, C.neon);
      p.dot(x(sizes[idx]), y(thermal[idx]), s ? 2 : 3.2, C.open);
      if (s) return;
      p.text(right, y(thermal.at(-1)) - 5, 'heated (L)', C.open, 'right');
      p.text(right, y(fermi.at(-1)) - 5, 'fermions (ln L)', C.neon, 'right');
      p.text(right, y(settle.at(-1)) - 5, '3D springs', C.ok, 'right');
      p.text(left, H * 0.96, `per wall up to L = ${sizes[idx]}`, C.ink);
      const bx0 = W * 0.65, bw = W * 0.31;
      const rows = [['fades', C.bad], ['speeds', C.bad], ['light cone', C.ok], ['places', C.ok], ['directions', C.ok]];
      rows.forEach(([lbl, col], i) => {
        const ry = H * (0.19 + i * 0.14);
        p.dot(bx0 + 4, ry, 3, col);
        p.text(bx0 + 12, ry + 3.5, lbl, col === C.bad ? C.hi : C.dim);
      });
      p.text(bx0 + bw / 2, H * 0.96, '5 rules', C.dim, 'center');
    },
    parts: [
      [0, 0.02, 0.6, 0.96, 'Flattening vs climbing per wall cell', '3D lattice cubes up to L = 16 (computed off-kernel, recomputed with 50 digits; not proved): 3D massless springs flatten near 0.0243 nats per face (green), 3D free fermions climb as ln L (cyan), and heated 3D springs climb linearly with L (amber).', 'Compare a quiet lattice whose entropy per wall flattens out against systems whose entropy per wall keeps climbing up to size L.'],
      [0.62, 0.02, 0.38, 0.96, 'Five rules of the surface-factor theorem', 'Pre-run structural map of OneSurfaceFactor.entropy_has_factor: shared information fades, limited cells at every speed, causal bending, equal places, and equal directions. A lattice is not spacetime.', 'Shows which rule of the Lean surface-factor theorem each climbing lattice family fails to meet.'],
    ],
  },

  real: {
    draw(g, p, W, H, t, s) {
      const lx = s ? W * 0.25 : W * 0.19;
      const rx = s ? W * 0.72 : W * 0.48;
      const cy = H * 0.49;
      const rad = Math.min(W * 0.13, H * 0.31);
      // Left mini-web: connected 4-layer causal order (real spacetime)
      const rPts = [
        [lx, cy + rad],
        [lx - rad * 0.65, cy + rad * 0.22],
        [lx + rad * 0.55, cy + rad * 0.28],
        [lx - rad * 0.2, cy - rad * 0.28],
        [lx + rad * 0.62, cy - rad * 0.32],
        [lx, cy - rad],
      ];
      for (const [a, b] of [[0, 1], [0, 2], [1, 3], [2, 3], [2, 4], [3, 5], [4, 5]]) {
        p.line([rPts[a], rPts[b]], C.ok, 1.3);
      }
      for (const pt of rPts) p.dot(pt[0], pt[1], s ? 2.2 : 2.8, C.ok);
      // Middle mini-web: two-layer bipartite fake (zero 3-chains)
      const fBot = [[rx - rad * 0.72, cy + rad * 0.72], [rx, cy + rad * 0.72], [rx + rad * 0.72, cy + rad * 0.72]];
      const fTop = [[rx - rad * 0.72, cy - rad * 0.72], [rx, cy - rad * 0.72], [rx + rad * 0.72, cy - rad * 0.72]];
      for (const a of fBot) for (const b of fTop) p.line([a, b], C.open, 1.0);
      for (const pt of [...fBot, ...fTop]) p.dot(pt[0], pt[1], s ? 2.0 : 2.5, C.bad);
      if (s) return;
      p.text(lx, H * 0.95, 'real', C.ok, 'center');
      p.text(rx, H * 0.95, '2-layer fake', C.bad, 'center');
      // Right mini-plot: 2D four-event curvature test rising from 0
      const x0 = W * 0.65, x1 = W * 0.95, y0 = H * 0.80, y1 = H * 0.20;
      p.line([[x0, y0], [x1, y0]], C.edge, 1);
      p.line([[x0, y0], [x0, y1]], C.edge, 1);
      const cs = [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0];
      const oo = [0, 0.578, 1.517, 2.341, 2.926, 3.309, 3.554];
      const sx = scale(0, 3, x0, x1);
      const sy = scale(0, 3.8, y0, y1);
      p.line(cs.map((c, i) => [sx(c), sy(oo[i])]), C.neon, 1.8);
      const idx = t ? Math.min(cs.length - 1, Math.floor(cs.length * wave(t, 0.9))) : 2;
      p.dot(sx(cs[idx]), sy(oo[idx]), 3.2, C.hi);
      p.text(x1, y1 - 3, '4-event stat', C.neon, 'right');
      p.text((x0 + x1) / 2, H * 0.95, `c = ${cs[idx].toFixed(1)}`, C.ink, 'center');
    },
    parts: [
      [0, 0.02, 0.6, 0.96, 'Real spacetime vs fake causal order', 'Six side-by-side causal-order riddles from a single blind exam (3,100 unseen orders): neural nets and simple counting still hit 100% false-positive rate on unseen geometric and two-layer fakes.', 'Compare a real spacetime web against a fake order with all coordinates erased, and see how easily trained models get fooled.'],
      [0.62, 0.02, 0.38, 0.96, 'Exact 2D four-event curvature test', 'Exact 16-point quadrature in lab_real.wasm for the order-only and directed four-event flatness statistics proved zero iff flat on 2D light-ray rectangles in Lean.', 'Slide 2D curvature from flat to bent and watch both exact four-event numbers lift off zero, while staying 0.0000 on reparametrized flat.'],
    ],
  },
};

/** The parts of a drawing that have their own rollover. */
export const figureParts = (key) => FIGS[key]?.parts ?? [];
export const hasFigure = (key) => Boolean(FIGS[key]);

/** Draws one lab at the size of its canvas. `small` leaves out all text. */
export function drawFigure(canvas, key, t = 0, small = false) {
  const fig = FIGS[key];
  const W = canvas.clientWidth, H = canvas.clientHeight;
  if (!fig || !W || !H) return false;
  const ratio = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  const w = Math.round(W * ratio), h = Math.round(H * ratio);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const g = canvas.getContext('2d');
  colours(canvas);
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, W, H);
  g.lineJoin = 'round';
  g.lineCap = 'butt';
  const css = getComputedStyle(canvas);
  g.font = `${css.fontSize} ${css.fontFamily}`;
  fig.draw(g, pen(g), W, H, t, small);
  return true;
}
