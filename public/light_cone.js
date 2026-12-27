// The arithmetic behind #lab/cone: events in flat spacetime, which can influence which, and maps that move all events.
// Time is in seconds, distance in light-seconds, so light covers 1 per 1. Ordinary floating-point numbers; no DOM access.

/** Eight events on a street. `y` is how far each lies beside the street once there is a second direction. */
export const EVENTS = [
  { name: 'A', t: -3, x: -0.5, y: 0 },
  { name: 'B', t: -2, x: 1.5, y: 0 },
  { name: 'C', t: -1.5, x: -2, y: 2 },
  { name: 'D', t: 0, x: -1, y: 0.5 },
  { name: 'E', t: 0, x: 1.5, y: 0 },
  { name: 'F', t: 1.5, x: -2, y: -1.5 },
  { name: 'G', t: 2, x: 1.5, y: 0 },
  { name: 'H', t: 2.5, x: 0, y: -2 },
];
/** Where the clock stands whose ticks are the events B, E and G. */
export const CLOCK_PLACE = 1.5;
/** All events of the street lie inside |t + x| <= REACH and |t - x| <= REACH. */
export const REACH = 4;

/** Further events, spread evenly by the fractional parts of multiples of irrational numbers. Always the same ones. */
export function extraEvents(count) {
  const spread = (i, step) => 2 * ((0.5 + (i + 1) * step) % 1) - 1;
  return Array.from({ length: count }, (_, i) => {
    const u = REACH * spread(i, 0.8191725134);
    const v = REACH * spread(i, 0.6710436067);
    return { name: '', t: (u + v) / 2, x: (u - v) / 2, y: 2 * spread(i, 0.5497004779) };
  });
}

/** Rounding must not decide a pair that only light can join, so a difference this small counts as none. */
const TOLERANCE = 1e-9;

/** How `a` can influence `b`: 'slower' than light, only by 'light', or 'none'. An event influences itself. */
export function influence(a, b) {
  const dt = b.t - a.t;
  const distance2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const size = dt * dt + distance2;
  if (size < 1e-18) return 'light';
  if (dt < 0) return 'none';
  const spare = dt * dt - distance2;
  if (Math.abs(spare) <= TOLERANCE * size) return 'light';
  return spare > 0 ? 'slower' : 'none';
}

/** The list of the page: for every ordered pair, whether the first event can influence the second. */
export function readList(events) {
  const n = events.length;
  const list = new Uint8Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && influence(events[i], events[j]) !== 'none') list[i * n + j] = 1;
  return list;
}

/** Ordered pairs whose answer differs from the list: `gained` became yes, `lost` became no. */
export function compareWithList(events, list) {
  const n = events.length;
  const gained = [];
  const lost = [];
  const now = readList(events);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (now[i * n + j] !== list[i * n + j]) (now[i * n + j] ? gained : lost).push([i, j]);
  return { gained, lost, questions: n * (n - 1) };
}

export const NO_CHANGE = Object.freeze({ stretch: 0, mirror: 1, speed: 0, everyday: 0, turn: 0, size: 1, shiftX: 0, shiftT: 0, flow: 1 });

/** u -> sinh(k u) / k: increasing, takes every value once, and is the identity for k = 0. */
const spread = (u, k) => (k < 1e-9 ? u : Math.sinh(k * u) / k);
const unspread = (u, k) => (k < 1e-9 ? u : Math.asinh(k * u) / k);

/** Times and places for an observer who moves along the street with this speed, as a part of the speed of light. */
export function boost({ t, x, y }, speed) {
  const g = 1 / Math.sqrt(1 - speed * speed);
  return { t: g * (t - speed * x), x: g * (x - speed * t), y };
}

/**
 * Moves one event. In this order: stretch the light rays that run to the left, mirror the street, change the observer, turn
 * around, resize, reverse time, shift. `everyday` mixes in the rule in which moving observers share one time.
 */
export function moveEvent(event, change) {
  const u = spread(event.t + event.x, change.stretch);
  const v = event.t - event.x;
  let p = { t: (u + v) / 2, x: (change.mirror * (u - v)) / 2, y: event.y };
  const e = change.everyday;
  const einstein = boost(p, change.speed);
  p = { t: (1 - e) * einstein.t + e * p.t, x: (1 - e) * einstein.x + e * (p.x - change.speed * p.t), y: p.y };
  const c = Math.cos(change.turn) * change.size;
  const s = Math.sin(change.turn) * change.size;
  return { t: change.flow * change.size * p.t + change.shiftT, x: c * p.x - s * p.y + change.shiftX, y: s * p.x + c * p.y };
}

/** Undoes `moveEvent`. */
export function moveBack(point, change) {
  const c = Math.cos(change.turn) / change.size;
  const s = Math.sin(change.turn) / change.size;
  const dx = point.x - change.shiftX;
  let t = (point.t - change.shiftT) / (change.flow * change.size);
  let x = c * dx + s * point.y;
  const y = c * point.y - s * dx;
  // The rule for the observer is a 2 by 2 matrix in t and x.
  const e = change.everyday;
  const g = 1 / Math.sqrt(1 - change.speed ** 2);
  const same = (1 - e) * g + e;
  const mixT = -(1 - e) * g * change.speed;
  const mixX = mixT - e * change.speed;
  const det = same * same - mixT * mixX;
  [t, x] = [(same * t - mixT * x) / det, (same * x - mixX * t) / det];
  x /= change.mirror;
  const u = unspread(t + x, change.stretch);
  const v = t - x;
  return { t: (u + v) / 2, x: (u - v) / 2, y };
}

/**
 * On the street: where event `index` can be while all its answers match the list. In u = t + x and v = t - x this is a
 * rectangle, because "a can influence b" means that neither u nor v is larger for a. Null if there is no such place.
 */
export function freeField(events, original, index, limit = REACH + 0.4) {
  let [u0, u1, v0, v1] = [-limit, limit, -limit, limit];
  const flat = (e) => ({ t: e.t, x: e.x, y: 0 });
  events.forEach((event, j) => {
    if (j === index) return;
    const u = event.t + event.x;
    const v = event.t - event.x;
    const [me, other] = [flat(original[index]), flat(original[j])];
    const after = influence(other, me) !== 'none';
    const before = influence(me, other) !== 'none';
    const right = me.x > other.x;
    if (after || (!before && right)) u0 = Math.max(u0, u);
    if (before || (!after && !right)) u1 = Math.min(u1, u);
    if (after || (!before && !right)) v0 = Math.max(v0, v);
    if (before || (!after && right)) v1 = Math.min(v1, v);
  });
  if (u0 > u1 + 1e-9 || v0 > v1 + 1e-9) return null;
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => ({ t: (u + v) / 2, x: (u - v) / 2, y: 0 }));
}
