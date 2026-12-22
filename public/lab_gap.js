// PhysProof Live — Strictly Lazy #lab/gap (PP-0253): from a counter program to the energy gap of a material
// Zero cold-boot bytes on / · Everything runs in the page · Zero inline styles · Zero innerHTML · Strict CSP.
const SVG_NS = 'http://www.w3.org/2000/svg';
const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const MAIN_MODULE = 'PhysProof.Targets.SpectralGapUndecidability';

/* ---------- Pure part: no DOM, exported for tests ---------- */

const COLLATZ = `1: add A, go to 2
2: add A, go to 3
3: add A, go to h1
h1: take A, go to h2, if zero go to e1
h2: take A, go to h3, if zero go to o1
h3: add B, go to h1
e1: take B, go to e2, if zero go to h1
e2: add A, go to e1
o1: take B, go to o2, if zero go to end
o2: add A, go to o3
o3: add A, go to o4
o4: add A, go to o5
o5: add A, go to o6
o6: add A, go to o7
o7: add A, go to o8
o8: take B, go to o2, if zero go to f1
f1: add A, go to f2
f2: add A, go to f3
f3: add A, go to f4
f4: add A, go to h1
end: stop`;

export const PROGRAMS = Object.freeze([
  ['Count to three', '1: add A, go to 2\n2: add A, go to 3\n3: add A, go to 4\n4: stop'],
  ['Up and back down', '1: add A, go to 2\n2: add A, go to 3\n3: take A, go to 3, if zero go to 4\n4: stop'],
  ['Move A into B', '1: add A, go to 2\n2: add A, go to 3\n3: take A, go to 4, if zero go to 5\n4: add B, go to 3\n5: stop'],
  ['Double', '1: add A, go to 2\n2: take A, go to 3, if zero go to 5\n3: add B, go to 4\n4: add B, go to 2\n5: stop'],
  ['Round in circles', '1: add A, go to 2\n2: take A, go to 1, if zero go to 3\n3: stop'],
  ['Count forever', '1: add A, go to 1'],
  ['Collatz from 3', COLLATZ],
]);

export function parseProgram(text) {
  const lines = [];
  const at = new Map();
  const errors = [];
  String(text).split('\n').forEach((raw, n) => {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) return;
    const m = line.match(/^(\w+)\s*:\s*(.+)$/);
    if (!m) {
      errors.push(`Line ${n + 1} needs a name first, like "1: stop".`);
      return;
    }
    const [, name, rest] = m;
    if (at.has(name)) {
      errors.push(`Two lines are called ${name}.`);
      return;
    }
    at.set(name, lines.length);
    const add = rest.match(/^add\s+([ab])\s*,?\s*(?:then\s+)?go\s+to\s+(\w+)$/i);
    const take = rest.match(/^take\s+([ab])\s*,?\s*(?:then\s+)?go\s+to\s+(\w+)\s*[,;]?\s*if\s+(?:zero|empty)\s*,?\s*go\s+to\s+(\w+)$/i);
    if (/^stop$/i.test(rest)) lines.push({ op: 'stop', name });
    else if (add) lines.push({ op: 'add', i: /b/i.test(add[1]) ? 1 : 0, p: add[2], name });
    else if (take) lines.push({ op: 'take', i: /b/i.test(take[1]) ? 1 : 0, d: take[2], z: take[3], name });
    else errors.push(`Line ${n + 1} is not one of the three kinds.`);
  });
  if (!errors.length) {
    for (const line of lines) {
      for (const k of ['p', 'd', 'z']) {
        if (!(k in line)) continue;
        if (at.has(line[k])) line[k] = at.get(line[k]);
        else errors.push(`Line ${line.name} goes to ${line[k]}, which doesn't exist.`);
      }
    }
  }
  if (!lines.length && !errors.length) errors.push('Write at least one line.');
  return { lines, errors };
}

const step = (P, c) => {
  const I = P[c.s];
  const v = [...c.v];
  if (I.op === 'stop') return c;
  if (I.op === 'add') {
    v[I.i]++;
    return { s: I.p, v };
  }
  if (!v[I.i]) return { s: I.z, v };
  v[I.i]--;
  return { s: I.d, v };
};

export function traceProgram(P, n) {
  const out = [{ s: 0, v: [0, 0] }];
  while (out.length < n) out.push(step(P, out[out.length - 1]));
  return out;
}

export function runProgram(P, max = 100000) {
  const seen = new Set([0]);
  const queue = [0];
  while (queue.length) {
    const I = P[queue.pop()];
    for (const k of ['p', 'd', 'z']) {
      if (k in I && !seen.has(I[k])) {
        seen.add(I[k]);
        queue.push(I[k]);
      }
    }
  }
  if (![...seen].some((s) => P[s].op === 'stop')) return { kind: 'nostop' };
  const was = new Map();
  let c = { s: 0, v: [0, 0] };
  for (let t = 0; t <= max; t++) {
    if (P[c.s].op === 'stop') return { kind: 'stops', T: t };
    const key = `${c.s} ${c.v}`;
    if (was.has(key)) return { kind: 'loops', T: t, from: was.get(key) };
    was.set(key, t);
    c = step(P, c);
  }
  return { kind: 'open', T: max };
}

// Row y: S[k]/W is the density of lit digits now, S2[k]/W after the step, f[k] = [p, q] with p*S = q*S2.
export function tileRows(P, cfg) {
  const n = cfg.length;
  const num = [1];
  const pow = [0];
  for (let y = 0; y < n; y++) {
    const up = 3 * num[y] <= 4 * 2 ** pow[y];
    num.push(num[y] * 3);
    pow.push(pow[y] + (up ? 1 : 2));
  }
  const last = step(P, cfg[n - 1]);
  const top = Math.max(pow[n], ...cfg.flatMap((c) => c.v), ...last.v);
  const W = 2 ** top;
  return cfg.map((c, y) => {
    const I = P[c.s];
    const br = I.op === 'take' && c.v[I.i] > 0;
    const u = step(P, c);
    const clockSum = (row) => num[row] * 2 ** (top - pow[row]);
    return {
      y, s: c.s, v: c.v, I, br, W,
      clock: num[y] / 2 ** pow[y],
      S: [clockSum(y), 2 ** (top - c.v[0]), 2 ** (top - c.v[1])],
      S2: [clockSum(y + 1), 2 ** (top - u.v[0]), 2 ** (top - u.v[1])],
      f: [
        [3, 2 ** (pow[y + 1] - pow[y])],
        ...[0, 1].map((j) => (I.op === 'add' && I.i === j ? [1, 2] : br && I.i === j ? [2, 1] : [1, 1])),
      ],
    };
  });
}

export const digit = (W, S, x) => Math.floor(((x + 1) * S) / W) - Math.floor((x * S) / W);
export const carry = (r, k, x) => {
  const c = x % r.W;
  return r.f[k][0] * Math.floor((c * r.S[k]) / r.W) + 3 - r.f[k][1] * Math.floor((c * r.S2[k]) / r.W);
};
const goesTo = (r) => (r.I.op === 'stop' ? 0 : r.I.op === 'add' ? r.I.p : r.br ? r.I.d : r.I.z);

// Counts the tiles of one row that break a rule with the tile beside them or in the next row.
export function countMisfits(R, y, closed) {
  const t = R[y];
  const W = t.W;
  const u = y + 1 < R.length ? R[y + 1] : closed ? R[0] : null;
  if (u && goesTo(t) !== u.s) return W;
  let bad = 0;
  for (let k = 0; k < 3; k++) {
    const [p, q] = t.f[k];
    const S = t.S[k];
    const S2 = t.S2[k];
    const U = u ? u.S[k] : 0;
    const zero = t.I.op === 'take' && !t.br && k === t.I.i + 1;
    let fa = 0;
    let fb = 0;
    let fu = 0;
    for (let x = 0; x < W; x++) {
      const ga = Math.floor(((x + 1) * S) / W);
      const gb = Math.floor(((x + 1) * S2) / W);
      const a = ga - fa;
      const b = gb - fb;
      const l = p * fa + 3 - q * fb;
      const r = x + 1 === W ? 3 : p * ga + 3 - q * gb;
      let no = p * a + l !== q * b + r || l < 0 || l > 7 || a > 2 || b > 2 || (k ? a > 1 : a < 1) || (zero && a !== 1);
      if (u) {
        const gu = Math.floor(((x + 1) * U) / W);
        const au = gu - fu;
        no = no || (t.I.op === 'stop' ? k > 0 && au !== 1 : au !== b);
        fu = gu;
      }
      if (no) bad++;
      fa = ga;
      fb = gb;
    }
  }
  return bad;
}

const chainEnergy = (k) => {
  const n = k + 1;
  const t = Math.PI / (2 * n + 2);
  return n % 2 ? k + 1 - 1 / Math.tan(t) : k + 1 - 1 / Math.sin(t);
};
const ringEnergy = (k) => k - 2 / Math.sin(Math.PI / k);
const parent = new Int32Array(36);
const qubits = new Int32Array(36);
const links = new Int32Array(36);
const find = (u) => {
  let a = u;
  while (parent[a] !== a) a = parent[a];
  return a;
};
const bondKind = (a, b) => (a < 0 || b < 0 ? -1 : b === a ? 0 : b === (a + 1) % 3 ? 1 : -1);

// Lowest energy of the quantum part on a wrapped 3 x 3 sample. labels: nine values, -1 for an empty site.
export function layoutEnergy(labels, bonds = null) {
  for (let i = 0; i < 36; i++) {
    parent[i] = i;
    qubits[i] = 1;
    links[i] = 0;
  }
  let e = 0;
  for (let x = 0; x < 3; x++) {
    for (let y = 0; y < 3; y++) {
      for (let f = 0; f < 2; f++) {
        const a = f ? ((x + 1) % 3) * 3 + y : x * 3 + y;
        const b = f ? x * 3 + y : x * 3 + ((y + 1) % 3);
        const k = bondKind(labels[a], labels[b]);
        bonds?.push({ x, y, f, k, a, empty: labels[a] < 0 && labels[b] < 0 });
        if (k < 0) {
          if (labels[a] >= 0 || labels[b] >= 0) e++;
          continue;
        }
        const u = find(4 * a + k);
        const v = find(4 * b + 2 + k);
        if (u === v) links[u]++;
        else {
          parent[u] = v;
          qubits[v] += qubits[u];
          links[v] += links[u] + 1;
        }
      }
    }
  }
  for (let i = 0; i < 36; i++) {
    if (parent[i] === i && links[i]) e += links[i] === qubits[i] - 1 ? chainEnergy(links[i]) : ringEnergy(links[i]);
  }
  if (bonds) {
    for (const b of bonds) {
      b.state = b.k < 0 ? (b.empty ? 'none' : 'bad') : links[find(4 * b.a + b.k)] === 1 ? 'pair' : 'share';
    }
  }
  return e;
}

export const waveEnergy = (L, k) => 1 - Math.cos((2 * Math.PI * k) / L);
// The furthest any energy in [0, 2] is from the nearest spin-wave level.
export function bandSpacing(L) {
  const v = [...new Set(Array.from({ length: L }, (_, k) => +waveEnergy(L, k).toFixed(12)))].sort((a, b) => a - b);
  let far = 2 - v[v.length - 1];
  for (let i = 1; i < v.length; i++) far = Math.max(far, (v[i] - v[i - 1]) / 2);
  return far;
}
const LOG2_3 = Math.log2(3);
export const clockAfter = (n) => {
  const m = Math.floor(n * LOG2_3);
  return { m, v: 2 ** (n * LOG2_3 - m) };
};
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
export const lcm = (a, b) => (a / gcd(a, b)) * b;

/* ---------- Page part ---------- */

const el = (tag, cls = '', ...kids) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.append(...kids.flat().filter((k) => k !== null && k !== undefined).map((k) => (k instanceof Node ? k : String(k))));
  return n;
};
const sv = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) n.setAttribute(k, String(v));
  n.append(...kids.flat().map((k) => (k instanceof Node ? k : String(k))));
  return n;
};
const btn = (label, cls = 'btn btn-xs') => {
  const b = el('button', cls, label);
  b.type = 'button';
  return b;
};
const fmt = (n) => n.toLocaleString('en-US');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const TILE_RGB = [
  [[24, 14, 8], [156, 66, 22], [255, 148, 84]],
  [[9, 16, 27], [70, 156, 255], [255, 255, 255]],
  [[4, 20, 17], [0, 196, 158], [255, 255, 255]],
];
const rgb = (c) => `rgb(${c.map((v) => v | 0)})`;
const TRACK = ['Clock', 'Counter A', 'Counter B'];
const MAX_ROWS = 12;
const COLS = 64;

const STATEMENT = `theorem gapped_or_gapless_undecidable :
    ¬ ∃ f : LatticeHamiltonianDesc →. Bool, Partrec f ∧ ∀ desc : LatticeHamiltonianDesc,
      desc.isFrustrationFree → ‖desc.interaction‖ ≤ 3 →
        ((∀ L, 2 ≤ L → 1 / 2 ≤ desc.finiteVolumeGap L) → true ∈ f desc) ∧
          (desc.isGapless → false ∈ f desc)`;
const ONE_SIDED = `theorem exists_gapped_not_certified {p : LatticeHamiltonianDesc → Prop} (hp : REPred p)
    (hsound : ∀ desc : LatticeHamiltonianDesc, desc.isFrustrationFree →
      ‖desc.interaction‖ ≤ 3 → desc.isGapless → ¬ p desc) :
    ∃ desc : LatticeHamiltonianDesc, desc.isFrustrationFree ∧ ‖desc.interaction‖ ≤ 3 ∧
      (∀ L, 2 ≤ L → 1 / 2 ≤ desc.finiteVolumeGap L) ∧ ¬ p desc`;
const GAPLESS = `def LatticeHamiltonianDesc.isGapless (desc : LatticeHamiltonianDesc) : Prop :=
  ∃ c : ℝ, 0 < c ∧ ∀ ε : ℝ, 0 < ε → ∀ L₀ : ℕ, ∃ L, L₀ ≤ L ∧ ∃ E₀ : ℝ,
    IsLeast (spectrum ℝ (desc.finiteVolumeHamiltonian L)) E₀ ∧
      ∀ x ∈ Set.Icc E₀ (E₀ + c),
        ∃ μ ∈ spectrum ℝ (desc.finiteVolumeHamiltonian L), |μ - x| ≤ ε`;

export const TILE_PROOF_KEY = 'spectral_gap_tiles_iff_halts';
const CLAIMS = [
  ['A pattern closes at some size exactly when the program stops.', 'lean', 'tiles_iff_halts', 'PhysProof.Targets.SpectralGap.TilePatterns'],
  ["At any size from 2 up that has no finished pattern, or that 3 doesn't divide, the gap is at least ½.", 'lean', 'gadgetDesc_gap_ge', MAIN_MODULE],
  ['With a finished pattern and L divisible by 3, every 1 − cos(2πk/L) is an energy level.', 'lean', 'gadgetDesc_band', MAIN_MODULE],
  ['The neighbour rule has strength (operator norm) at most 3.', 'lean', 'gadgetDesc_interaction_norm_le', MAIN_MODULE],
  ['Turning a program into its material is itself a computation.', 'lean', 'cubitt_perez_wolf_encoding_computable', MAIN_MODULE],
  ['Runs, tile checks, wave levels and the energies of the 3 × 3 sample.', 'page', 'computed in this page', ''],
  ['A program that stops after T steps needs a grid at least 3^T / 4 wide.', 'hand', 'worked out by hand, not checked by Lean', ''],
];

const LIMITS = [
  'The number of levels per site grows with the program. The best-known version, Theorem 3 of Cubitt, Perez-Garcia and Wolf, keeps that number fixed. It is harder and is not proved here. What is proved corresponds to the remark after their Corollary 7, about grids that wrap around. Corollary 7 itself is for open edges and is not proved here.',
  'For wrapped grids the paper itself uses the weaker "gapless" shown here, which asks for infinitely many sizes and not all of them.',
  'Here "stops" means gapless. In the paper\'s Theorem 3 it is the other way round.',
  "Even for a program that stops, any size that 3 doesn't divide, or that no finished pattern fits, keeps a gap of at least ½.",
  "The paper keeps the strength of the neighbour rule near 1 with a gap of at least 1. Here the strength is at most 3 and the gap at least ½. These bounds don't reach the paper's ratio, and rescaling can't change it.",
  'It says nothing about any particular real material.',
];

function ensureCss() {
  if (document.getElementById('lab-gap-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lab-gap-css-link';
  link.rel = 'stylesheet';
  link.href = ASSET_V ? `/lab_gap.css?v=${encodeURIComponent(ASSET_V)}` : '/lab_gap.css';
  document.head.appendChild(link);
}

const card = (title, sub, ...kids) =>
  el('section', 'lab-card gp-card', el('div', 'lab-card-hdr', el('h2', 'lab-card-title', title), sub ? el('span', 'gp-sub', sub) : null), ...kids);
const para = (...kids) => el('p', 'gp-p', ...kids);
const range = (label, min, max, value, stepBy = 1) => {
  const input = document.createElement('input');
  Object.assign(input, { type: 'range', min: String(min), max: String(max), step: String(stepBy), value: String(value) });
  const out = el('output', 'gp-num', String(value));
  return { input, out, wrap: el('label', 'gp-range', el('span', '', `${label} `, out), input) };
};

export async function mountGapLabPanel(rootEl, hooks = {}) {
  ensureCss();
  const { onOpenSource, onVerifyProof, getProofMap } = hooks;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  let destroyed = false;
  let token = 0;
  let S = {};
  const broken = new Map();

  const sourceBtn = (label, mod) => {
    const b = btn(label);
    b.dataset.leanMod = mod;
    b.addEventListener('click', () => onOpenSource?.(mod));
    return b;
  };
  // The tile theorem's exported proof runs in the VERIFY KERNEL drawer once proofs.json lists it.
  const bCheck = btn('CHECK THE TILE PROOF HERE');
  bCheck.hidden = true;
  bCheck.addEventListener('click', () => onVerifyProof?.(TILE_PROOF_KEY));
  const offerCheck = () => {
    bCheck.hidden = !onVerifyProof || !getProofMap?.()?.all?.some((p) => p.key === TILE_PROOF_KEY);
  };

  /* ---- 1. program, pattern, levels ---- */
  const chips = el('div', 'gp-set');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Example programs');
  const prog = document.createElement('textarea');
  prog.className = 'gp-prog';
  prog.id = 'gp-prog';
  prog.spellcheck = false;
  prog.autocapitalize = 'off';
  prog.autocomplete = 'off';
  const progLbl = el('label', 'gp-lbl', 'Program (two counters, A and B, both start at 0)');
  progLbl.htmlFor = 'gp-prog';
  const progMsg = el('p', 'gp-note');
  const verdict = el('div', 'gp-verdict');
  verdict.setAttribute('role', 'status');
  const vHead = el('h3', 'gp-vh');
  const vText = para();
  verdict.append(vHead, vText);
  const torus = document.createElement('canvas');
  torus.className = 'gp-torus';
  torus.setAttribute('role', 'img');
  const torusNote = el('p', 'gp-note');
  const levels = sv('svg', { class: 'gp-levels', role: 'img' });
  const stage = el('div', 'gp-stage',
    verdict,
    el('div', 'gp-area-e', progLbl, prog, progMsg),
    el('div', 'gp-area-t', torus, torusNote),
    el('div', 'gp-area-g', levels, el('p', 'gp-note', 'Energy levels. The gap is the cost of disturbing the calmest state.')));

  const drawLevels = () => {
    const w = levels.clientWidth;
    const ht = levels.clientHeight;
    if (!w || !ht || !S.run) return;
    const y = (e) => ht - 20 - (e * (ht - 40)) / 2.25;
    const a = 28;
    const b = w - 2;
    const mid = (a + b) / 2;
    const kind = S.run.kind;
    const text = (e, lines) => lines.map((t, i) => sv('text', { class: 'gp-t-hi', x: mid, y: y(e) + 4 + i * 15, 'text-anchor': 'middle' }, t));
    const out = [[0, '0'], [0.5, '½'], [1, '1'], [2, '2']].map(([e, t]) => sv('text', { class: 'gp-t', x: a - 8, y: y(e) + 4, 'text-anchor': 'end' }, t));
    if (kind === 'stops') {
      out.push(sv('rect', { x: a, y: y(2), width: b - a, height: y(0) - y(2), class: 'gp-band-fill' }));
      for (let i = 0; i <= 36; i++) out.push(sv('path', { d: `M${a} ${y(1 - Math.cos((Math.PI * i) / 36))}H${b}`, class: 'gp-band-line' }));
      out.push(sv('rect', { x: mid - 66, y: y(1) - 13, width: 132, height: S.huge ? 40 : 24, class: 'gp-plate' }), ...text(1, S.huge ? ['levels close up, but', 'only on huge grids'] : ['levels everywhere']));
    } else if (kind === 'open') {
      out.push(sv('rect', { x: a, y: y(2), width: b - a, height: y(0) - y(2), class: 'gp-unknown' }), sv('text', { class: 'gp-qmark', x: mid, y: y(1) + 12, 'text-anchor': 'middle' }, '?'));
    } else {
      out.push(
        sv('defs', {}, sv('pattern', { id: 'gp-hatch', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, sv('path', { d: 'M0 0V7', class: 'gp-hatch-line' }))),
        sv('rect', { x: a, y: y(2.2), width: b - a, height: y(0.5) - y(2.2), class: 'gp-rest' }),
        ...text(1.25, ['everything else', 'is up here']),
        sv('rect', { x: a, y: y(0.5), width: b - a, height: y(0) - y(0.5), fill: 'url(#gp-hatch)' }),
        sv('rect', { x: mid - 34, y: y(0.25) - 11, width: 68, height: 21, class: 'gp-plate' }),
        ...text(0.25, ['the gap']));
    }
    out.push(sv('path', { d: `M${a} ${y(0)}H${b}`, class: 'gp-ground' }), sv('text', { class: 'gp-t', x: mid, y: ht - 4, 'text-anchor': 'middle' }, 'calmest state'));
    levels.replaceChildren(...out);
    levels.setAttribute('aria-label', kind === 'stops' ? 'Energy levels crowd the whole range from 0 to 2' : kind === 'open' ? 'Energy levels unknown' : 'One level at 0, then nothing below one half');
  };

  /* ---- doughnut ---- */
  const g = torus.getContext('2d');
  const LIGHT = [-0.42, 0.72, -0.55];
  let yaw = 0.6;
  let tilt = -0.92;
  let grab = null;
  let looping = false;
  let torusSeen = false;
  let lastT = 0;
  const circle = Array.from({ length: COLS + 1 }, (_, j) => [Math.cos((j / COLS) * 2 * Math.PI), Math.sin((j / COLS) * 2 * Math.PI)]);
  const paints = new Map();
  const paintOf = (k, d, l) => {
    const q = Math.round(l * 24);
    const id = k * 1000 + d * 100 + q;
    let c = paints.get(id);
    if (!c) {
      const f = 0.25 + (0.75 * q) / 24;
      c = rgb(TILE_RGB[k][d].map((v) => v * f));
      paints.set(id, c);
    }
    return c;
  };
  const TUBE = 0.5;
  const EYE = 5.5;
  let fit = null;
  const fitOf = () => {
    if (fit?.tilt === tilt) return fit;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    let lo = 0;
    let hi = 0;
    for (let i = 0; i <= 48; i++) {
      const s = Math.sin((i / 48 - 0.5) * Math.PI);
      for (let j = 0; j < 48; j++) {
        const Z = (1 + TUBE * Math.cos((j / 48) * 2 * Math.PI)) * s;
        const Y = TUBE * Math.sin((j / 48) * 2 * Math.PI);
        const v = ((Y * ct - Z * st) * EYE) / (EYE + Y * st + Z * ct);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
    fit = { tilt, span: hi - lo, mid: (hi + lo) / 2 };
    return fit;
  };
  const drawTorus = () => {
    const w = torus.clientWidth;
    const ht = torus.clientHeight;
    if (!w || !S.rows) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (torus.width !== Math.round(w * dpr) || torus.height !== Math.round(ht * dpr)) {
      torus.width = Math.round(w * dpr);
      torus.height = Math.round(ht * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, ht);
    const R = S.rows;
    const n = R.length;
    const span = S.closed ? 2 * Math.PI : 2 * Math.PI * 0.84;
    const tube = TUBE;
    const { span: tall, mid } = fitOf();
    const scale = Math.min(w / 3.3, ht / 2.5, (ht - 10) / tall);
    const cy = ht / 2 + mid * scale;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    const D = EYE;
    const quads = [];
    const ring = (th) => {
      const c = Math.cos(th + yaw);
      const s = Math.sin(th + yaw);
      return circle.map(([a, b]) => {
        const q = 1 + tube * a;
        const Z = q * s;
        const Y = tube * b;
        const Z2 = Y * st + Z * ct;
        const m = (D / (D + Z2)) * scale;
        return [w / 2 + q * c * m, cy - (Y * ct - Z * st) * m, Z2];
      });
    };
    for (let y = 0; y < n; y++) {
      for (let k = 0; k < 3; k++) {
        const pad = 0.07 / n;
        const t0 = ((y + (k + 0.02) / 3) / n) * span + (k ? 0 : pad);
        const t1 = ((y + (k + 0.98) / 3) / n) * span - (k === 2 ? pad : 0);
        const sub = Math.max(1, Math.ceil((t1 - t0) / 0.13));
        const V = Array.from({ length: sub + 1 }, (_, i) => ring(t0 + ((t1 - t0) * i) / sub));
        const c = Math.cos((t0 + t1) / 2 + yaw);
        const s = Math.sin((t0 + t1) / 2 + yaw);
        for (let j = 0; j < COLS; j++) {
          const m = ((j + 0.5) / COLS) * 2 * Math.PI;
          const a = Math.cos(m);
          const b = Math.sin(m);
          const nx = a * c;
          const ny = b * ct - a * s * st;
          const nz = b * st + a * s * ct;
          const q = 1 + tube * a;
          const front = nx * (q * c) + ny * (tube * b * ct - q * s * st) + nz * (tube * b * st + q * s * ct + D) < 0;
          if (!front && (S.closed || (t0 > 1 && t1 < span - 1))) continue;
          const l = front ? Math.max(0, 0.22 + 0.85 * (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2])) : 0.05;
          const d = digit(R[y].W, R[y].S[k], j % R[y].W);
          quads.push([(V[0][j][2] + V[sub][j + 1][2]) / 2, V, j, paintOf(k, d, Math.min(1, l))]);
        }
      }
    }
    const tear = S.stops || S.run.kind === 'open' ? '#fbbf24' : '#f87171';
    for (const [th, c, lw] of S.closed ? [[0, '#34d399', 2]] : [[0, tear, 4], [span, tear, 4]]) {
      const A = ring(th);
      const co = Math.cos(th + yaw);
      const si = Math.sin(th + yaw);
      for (let j = 0; j < COLS; j++) {
        const m = ((j + 0.5) / COLS) * 2 * Math.PI;
        const a = Math.cos(m);
        const b = Math.sin(m);
        const q = 1 + tube * a;
        const ny = b * ct - a * si * st;
        const nz = b * st + a * si * ct;
        if (S.closed && a * co * (q * co) + ny * (tube * b * ct - q * si * st) + nz * (tube * b * st + q * si * ct + D) >= 0) continue;
        quads.push([(A[j][2] + A[j + 1][2]) / 2 - 0.02, [A], j, c, lw]);
      }
    }
    quads.sort((a, b) => b[0] - a[0]);
    for (const [, V, j, c, lw] of quads) {
      g.beginPath();
      if (lw) {
        g.moveTo(V[0][j][0], V[0][j][1]);
        g.lineTo(V[0][j + 1][0], V[0][j + 1][1]);
        g.strokeStyle = c;
        g.lineWidth = lw;
        g.lineCap = 'round';
        g.stroke();
        continue;
      }
      for (const r of V) g.lineTo(r[j][0], r[j][1]);
      for (let i = V.length - 1; i >= 0; i--) g.lineTo(V[i][j + 1][0], V[i][j + 1][1]);
      g.fillStyle = c;
      g.fill();
    }
  };
  const mayMove = () => torusSeen && !paused && !destroyed && !still.matches && !document.hidden;
  const spin = (t) => {
    if (!mayMove()) {
      looping = false;
      return;
    }
    const dt = Math.min(60, t - lastT || 16);
    lastT = t;
    if (!grab) yaw += dt * 0.00016;
    drawTorus();
    requestAnimationFrame(spin);
  };
  const wake = () => {
    if (!looping && mayMove()) {
      looping = true;
      lastT = 0;
      requestAnimationFrame(spin);
    } else if (!looping) drawTorus();
  };
  torus.addEventListener('pointerdown', (e) => {
    grab = [e.clientX, e.clientY];
    torus.setPointerCapture(e.pointerId);
  });
  torus.addEventListener('pointermove', (e) => {
    if (!grab) return;
    yaw -= (e.clientX - grab[0]) * 0.008;
    if (e.pointerType === 'mouse') tilt = clamp(tilt - (e.clientY - grab[1]) * 0.006, -1.5, -0.15);
    grab = [e.clientX, e.clientY];
    if (!looping) drawTorus();
  });
  for (const type of ['pointerup', 'pointercancel']) torus.addEventListener(type, () => { grab = null; });

  /* ---- 2. unrolled rows ---- */
  const rowsBox = el('div', 'gp-rows');
  const tipLine = el('p', 'gp-tip');
  tipLine.setAttribute('role', 'status');
  const checked = el('p', 'gp-note');
  const LEFT = 42;
  const ROW_H = 18;
  const tileDigit = (r, k, x) => broken.get(`${r.y}/${k}/${x}`) ?? digit(r.W, r.S[k], x);
  const saying = (r) => {
    const c = 'AB'[r.I.i];
    return r.I.op === 'stop' ? 'stop, then start again' : r.I.op === 'add' ? `add 1 to ${c}` : r.br ? `take 1 from ${c}` : `${c} is zero`;
  };
  const colsOf = (c) => clamp(Math.floor((c.clientWidth - LEFT) / 11), 16, 64);
  const misfits = () => {
    const out = [];
    for (const id of broken.keys()) {
      const [y, k, x] = id.split('/').map(Number);
      const r = S.rows[y];
      const a = tileDigit(r, k, x);
      const [p, q] = r.f[k];
      const b = digit(r.W, r.S2[k], x);
      const l = carry(r, k, x);
      const e = carry(r, k, x + 1);
      const up = y ? S.rows[y - 1] : S.closed ? S.rows[S.rows.length - 1] : null;
      if (p * a + l !== q * b + e || (k ? a > 1 : a < 1)) out.push({ id, t: `the tile beside it (${p} × ${a} + ${l} is ${p * a + l}, but ${q} × ${b} + ${e} is ${q * b + e})` });
      if (up) {
        const want = up.I.op === 'stop' ? (k ? 1 : a) : digit(up.W, up.S2[k], x);
        if (want !== a) out.push({ id, t: `the row before (it hands on ${want}, not ${a})` });
      }
    }
    return out;
  };
  const paintRows = () => {
    const bad = new Set(misfits().map((m) => m.id));
    for (const c of rowsBox.querySelectorAll('canvas')) {
      const w = c.clientWidth;
      const ht = c.clientHeight;
      if (!w) continue;
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const r = S.rows[c.dataset.y];
      const n = colsOf(c);
      const cw = (w - LEFT) / n;
      const x2 = c.getContext('2d');
      c.width = w * dpr;
      c.height = ht * dpr;
      x2.setTransform(dpr, 0, 0, dpr, 0, 0);
      x2.textBaseline = 'middle';
      for (let k = 0; k < 3; k++) {
        const y0 = k * ROW_H;
        x2.font = '11px "Google Sans Code",monospace';
        x2.fillStyle = '#94a0b4';
        x2.fillText(['clock', 'A', 'B'][k], 0, y0 + 8);
        for (let x = 0; x < n; x++) {
          const v = tileDigit(r, k, x % r.W);
          x2.fillStyle = rgb(TILE_RGB[k][v]);
          x2.fillRect(LEFT + x * cw, y0, cw - 1.5, ROW_H - 3);
          if (cw > 9) {
            x2.fillStyle = k ? (v ? '#04121f' : '#5d6f8a') : v === 2 ? '#2b1003' : v ? '#ffd9c2' : '#8a5a42';
            x2.textAlign = 'center';
            x2.fillText(v, LEFT + x * cw + cw / 2 - 0.7, y0 + 8);
            x2.textAlign = 'start';
          }
          if (bad.has(`${r.y}/${k}/${x}`)) {
            x2.strokeStyle = '#ff5a5a';
            x2.lineWidth = 2.5;
            x2.strokeRect(LEFT + x * cw - 0.5, y0, cw - 0.5, ROW_H - 3);
          }
        }
      }
    }
  };
  const buildRows = () => {
    rowsBox.replaceChildren(...S.rows.map((r) => {
      const c = document.createElement('canvas');
      c.dataset.y = r.y;
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', `Digits of step ${r.y}`);
      return el('div', 'gp-row', el('p', 'gp-note', el('b', '', `Step ${r.y} `), `A = ${r.v[0]}, B = ${r.v[1]}, clock ${r.clock.toFixed(3)}`, el('br'), `line ${r.I.name}: ${saying(r)}`), c);
    }));
    tipLine.textContent = '';
    paintRows();
  };
  const tell = () => {
    const m = misfits();
    if (!broken.size) {
      tipLine.textContent = 'Everything fits again.';
      return;
    }
    const newest = [...broken.keys()].pop();
    const last = m.filter((z) => z.id === newest).map((z) => z.t).join(', and with ');
    tipLine.textContent = `${m.length} neighbouring pair${m.length === 1 ? ' no longer fits' : 's no longer fit'}, and each costs 1 unit of energy. The digit you just changed clashes with ${last || 'nothing here'}.`;
  };
  const hit = (e) => {
    const c = e.target.closest('canvas');
    if (!c) return null;
    const b = c.getBoundingClientRect();
    const n = colsOf(c);
    const x = Math.floor((e.clientX - b.left - LEFT) / ((b.width - LEFT) / n));
    if (x < 0 || x >= n) return null;
    const r = S.rows[c.dataset.y];
    return { r, k: clamp(Math.floor((e.clientY - b.top) / ROW_H), 0, 2), x: x % r.W };
  };
  const flip = (r, k, x) => {
    const id = `${r.y}/${k}/${x}`;
    const v = (tileDigit(r, k, x) + 1) % 3;
    broken.delete(id);
    if (v !== digit(r.W, r.S[k], x)) broken.set(id, v);
    paintRows();
    tell();
  };
  rowsBox.addEventListener('click', (e) => {
    const h = hit(e);
    if (h) flip(h.r, h.k, h.x);
  });
  rowsBox.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || broken.size) return;
    const h = hit(e);
    if (!h) return;
    const { r, k, x } = h;
    const [p, q] = r.f[k];
    tipLine.textContent = `${TRACK[k]}, step ${r.y}, column ${x + 1}: ${p} × ${tileDigit(r, k, x)} + ${carry(r, k, x)} carried in = ${q} × ${digit(r.W, r.S2[k], x)} + ${carry(r, k, x + 1)} carried on.`;
  });
  const bBreak = btn('BREAK A DIGIT', 'btn');
  bBreak.addEventListener('click', () => {
    const r = S.rows[Math.floor(Math.random() * S.rows.length)];
    flip(r, Math.floor(Math.random() * 3), Math.floor(Math.random() * Math.min(r.W, 24)));
  });
  const bMend = btn('MEND EVERYTHING', 'btn');
  bMend.addEventListener('click', () => {
    broken.clear();
    paintRows();
    tell();
  });
  const checkTiles = () => {
    const me = ++token;
    const { rows: R, closed } = S;
    const W = R[0].W;
    let y = 0;
    let bad = 0;
    const go = () => {
      if (me !== token || destroyed) return;
      if (y < R.length) {
        checked.textContent = `Checking tiles, row ${y + 1} of ${R.length}…`;
        bad += countMisfits(R, y++, closed);
        setTimeout(go);
        return;
      }
      const seen = `This page just checked ${closed ? 'all ' : ''}${fmt(W * R.length)} tiles`;
      checked.textContent = closed
        ? `${seen} of the repeating block, edges included: ${bad ? `${fmt(bad)} misfits` : 'every rule holds'}.`
        : `${seen} in these ${R.length} rows: ${bad ? `${fmt(bad)} misfits` : 'every rule holds inside them'}, but the last row has nothing to join.`;
    };
    go();
  };

  const load = () => {
    const { lines: P, errors } = parseProgram(prog.value);
    chips.querySelectorAll('button').forEach((b, i) => {
      const on = PROGRAMS[i][1] === prog.value.trim();
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('active', on);
    });
    progMsg.classList.toggle('is-err', errors.length > 0);
    if (errors.length) {
      progMsg.textContent = `${errors[0]} The picture still shows the last program that worked.`;
      return;
    }
    progMsg.textContent = 'Three kinds of line: "add A, go to 2", "take A, go to 2, if zero go to 3", and "stop". The first line is the start.';
    const run = runProgram(P);
    const stops = run.kind === 'stops';
    const full = stops && run.T + 1 <= MAX_ROWS;
    const rows = tileRows(P, traceProgram(P, full ? run.T + 1 : 9));
    S = { P, run, rows, closed: full, stops, huge: 0 };
    broken.clear();
    const T = run.T;
    const W = rows[0].W;
    let head;
    let text;
    let note;
    if (full) {
      const L = lcm(lcm(W, T + 1), 3);
      head = `Stops after ${T} step${T === 1 ? '' : 's'}, so the pattern closes`;
      text = `It repeats every ${T + 1} rows and ${fmt(W)} columns, and fits any square grid whose side is a multiple of ${fmt(L)}. There the energy levels run from 0 to 2 in steps of at most ${((2 * Math.PI) / L).toPrecision(2)}, and larger grids make the steps smaller still. No gap survives.`;
      note = W <= COLS ? `All ${W} columns and ${T + 1} rows are drawn. Drag to turn.` : `${T + 1} rows, and ${COLS} of ${fmt(W)} columns. Drag to turn.`;
    } else if (stops) {
      const d = Math.floor(T * Math.log10(3) - Math.log10(4));
      S.huge = d;
      head = `Stops after ${fmt(T)} steps, so the pattern does close`;
      text = `But only on an enormous grid, at least 10^${fmt(d)} sites wide${d > 41 ? '. That is far more sites than there are atoms in the visible universe' : ''}. On every smaller grid the gap is at least ½, so ${d > 41 ? 'no experiment could reveal' : 'a small sample would never show'} that this material is gapless.`;
      note = `The first ${rows.length} of ${fmt(T + 1)} rows. Drag to turn.`;
    } else if (run.kind === 'open') {
      head = `Still running after ${fmt(T)} steps`;
      text = "This page can't tell whether it will ever stop, so it can't tell whether the material has a gap. The theorem says no method can settle every case.";
      note = `The first ${rows.length} rows. Drag to turn.`;
    } else {
      head = run.kind === 'loops' ? `Never stops: step ${T} is exactly step ${run.from} again` : 'Never stops: no line ever leads to "stop"';
      text = 'The clock never returns to where it began, so the last row never fits the first and the pattern stays torn. The material has a single calmest state, and at every grid size from 2 up everything else costs at least ½.';
      note = `The first ${rows.length} rows, with the tear in red. Drag to turn.`;
    }
    vHead.textContent = head;
    vText.textContent = text;
    torusNote.textContent = note;
    torus.setAttribute('aria-label', `Tile pattern on a doughnut. ${head}.`);
    verdict.classList.toggle('is-stops', stops);
    verdict.classList.toggle('is-open', run.kind === 'open');
    dims.textContent = ` The program above needs ${fmt(P.length * 286654464)} levels at every site.`;
    drawLevels();
    buildRows();
    checkTiles();
    if (!looping) drawTorus();
  };

  /* ---- 3. clock ---- */
  const dial = sv('svg', { class: 'gp-dial', role: 'img', 'aria-label': 'Clock positions on a circle' });
  const fifths = range('Steps:', 0, 60, 12);
  const fifthsText = para();
  const offBy = (v) => (v < Math.SQRT2 ? v - 1 : v / 2 - 1);
  const drawDial = () => {
    const n = Number(fifths.input.value);
    const w = dial.clientWidth;
    if (!w) return;
    const c = w / 2;
    const R = c - 26;
    const at = (v) => {
      const t = Math.log2(v) * 2 * Math.PI - Math.PI / 2;
      return [c + R * Math.cos(t), c + R * Math.sin(t)];
    };
    let best = null;
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const { v } = clockAfter(i);
      pts.push(at(v));
      if (i && (!best || Math.abs(offBy(v)) < Math.abs(offBy(best.v)))) best = { i, v };
    }
    const { m, v } = clockAfter(n);
    const [x, y] = at(v);
    const [u, z] = at(1);
    dial.replaceChildren(
      sv('circle', { cx: c, cy: c, r: R, class: 'gp-ring' }),
      sv('path', { d: `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}`, class: 'gp-chord' }),
      ...pts.slice(0, -1).map((p) => sv('circle', { cx: p[0], cy: p[1], r: 3.5, class: 'gp-dot' })),
      sv('path', { d: `M${u} ${z - 8}V${z + 13}`, class: 'gp-ground' }),
      sv('text', { class: 'gp-t-hi', x: u, y: z - 12, 'text-anchor': 'middle' }, 'start'),
      sv('circle', { cx: x, cy: y, r: 8, class: 'gp-now' }),
      sv('text', { class: 'gp-clock', x: c, y: c + 4, 'text-anchor': 'middle' }, v.toFixed(4)),
      sv('text', { class: 'gp-t', x: c, y: c + 24, 'text-anchor': 'middle' }, `clock after ${n} step${n === 1 ? '' : 's'}`));
    fifths.out.textContent = String(n);
    fifthsText.replaceChildren(...(n
      ? ['The clock reads 3', el('sup', '', n), ' / 2', el('sup', '', m), ` = ${v.toFixed(5)}. Closest return so far: step ${best.i}, still ${(100 * Math.abs(offBy(best.v))).toFixed(2)}% off.`]
      : ['The clock starts at 1.']));
  };
  fifths.input.addEventListener('input', drawDial);
  const hearNote = el('span', 'gp-note');
  const bHear = btn('PLAY TWELVE FIFTHS', 'btn');
  let sound = null;
  const hush = () => {
    sound?.close?.();
    sound = null;
  };
  bHear.addEventListener('click', () => {
    hush();
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      sound = ac;
      for (let i = 0; i <= 13; i++) {
        const t = ac.currentTime + 0.05 + i * 0.34 + (i === 13 ? 0.2 : 0);
        const osc = ac.createOscillator();
        const vol = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.value = i < 13 ? 220 * clockAfter(i).v : 220;
        vol.gain.setValueAtTime(0, t);
        vol.gain.linearRampToValueAtTime(0.22, t + 0.02);
        vol.gain.exponentialRampToValueAtTime(0.001, t + (i > 11 ? 0.9 : 0.33));
        osc.connect(vol).connect(ac.destination);
        osc.start(t);
        osc.stop(t + 1);
      }
      setTimeout(() => {
        if (sound === ac) hush();
      }, 6500);
      hearNote.textContent = ' The last two notes should match. The second is where it began.';
    } catch {
      hearNote.textContent = ' Sound is not available here.';
    }
  });

  /* ---- 4. one quantum rule ---- */
  const LAYOUTS = [
    ['Empty', Array(9).fill(-1)],
    ['Perfect', [0, 1, 2, 0, 1, 2, 0, 1, 2]],
    ['One wrong label', [0, 1, 2, 0, 2, 2, 0, 1, 2]],
    ['One lone tile', [-1, -1, -1, -1, 0, -1, -1, -1, -1]],
    ['All the same', Array(9).fill(0)],
  ];
  let cells = [...LAYOUTS[1][1]];
  let counts = null;
  let sampleE = 0;
  const cellSvg = sv('svg', { class: 'gp-cells', viewBox: '0 0 350 350', role: 'group', 'aria-label': 'Three by three sample. Select a site to change it.' });
  const energyBig = el('p', 'gp-big');
  const energyText = para();
  const layoutBtns = el('div', 'gp-set', LAYOUTS.map(([t, z]) => {
    const b = btn(t, 'btn');
    b.addEventListener('click', () => {
      cells = [...z];
      drawSample();
    });
    return b;
  }));
  const zigzag = (x1, y1, x2, y2) => {
    const n = 10;
    const dx = (x2 - x1) / n;
    const dy = (y2 - y1) / n;
    const l = Math.hypot(dx, dy) || 1;
    let d = `M${x1} ${y1}`;
    for (let i = 1; i < n; i++) {
      const o = i % 2 ? 5 : -5;
      d += `L${x1 + dx * i - (dy / l) * o} ${y1 + dy * i + (dx / l) * o}`;
    }
    return `${d}L${x2} ${y2}`;
  };
  const bondPath = (b, x1, y1, x2, y2) => sv('path', { d: b.state === 'share' ? zigzag(x1, y1, x2, y2) : `M${x1} ${y1}L${x2} ${y2}`, class: `gp-bond is-${b.state}` });
  const hist = sv('svg', { class: 'gp-hist', role: 'img', 'aria-label': 'How many layouts have each energy' });
  const histText = para();
  const drawHist = () => {
    const w = hist.clientWidth;
    const ht = hist.clientHeight;
    if (!w || !counts) return;
    const bw = w / 37;
    const m = Math.log10(Math.max(...counts.bins)) + 0.25;
    const y = (c) => (c ? 8 + (1 - (Math.log10(c) + 0.25) / m) * (ht - 40) : ht - 32);
    const low = Math.floor(counts.low * 2);
    const out = [
      sv('rect', { x: bw, y: 8, width: bw * (low - 1), height: ht - 40, class: 'gp-hole' }),
      sv('text', { class: 'gp-t-hi', x: (bw * (low + 1)) / 2, y: (ht - 32) / 2 + 4, 'text-anchor': 'middle' }, w > 560 ? 'no layout here' : 'none'),
    ];
    counts.bins.forEach((c, i) => {
      if (c) {
        out.push(sv('rect', { x: i * bw + 1, y: y(c), width: bw - 2, height: ht - 32 - y(c), rx: 1.5, class: Math.floor((sampleE + 1e-9) * 2) === i ? 'gp-bar is-you' : 'gp-bar' },
          sv('title', {}, `${fmt(c)} layouts with energy ${i / 2} to ${(i + 1) / 2}`)));
      }
      if (i % 4 === 0) out.push(sv('text', { class: 'gp-t', x: i * bw + bw / 2, y: ht - 17, 'text-anchor': i === 36 ? 'end' : 'middle', ...(i === 36 ? { x: w - 1 } : {}) }, i / 2));
    });
    out.push(sv('path', { d: `M0 ${ht - 32}H${w}`, class: 'gp-axis' }), sv('text', { class: 'gp-t', x: w / 2, y: ht - 3, 'text-anchor': 'middle' }, w > 480 ? 'energy (bar heights on a log scale; white is your layout)' : 'energy (log scale; white is yours)'));
    hist.replaceChildren(...out);
  };
  const drawSample = () => {
    const bonds = [];
    const e = layoutEnergy(cells, bonds);
    const P = (i) => 70 + i * 105;
    const focused = document.activeElement?.dataset?.gpCell;
    const out = [];
    for (const b of bonds) {
      const x = P(b.x);
      const y = P(b.y);
      if (b.f) {
        if (b.x < 2) out.push(bondPath(b, x + 105, y, x, y));
        else out.push(bondPath(b, x + 58, y, x, y), bondPath(b, P(0), y, P(0) - 58, y));
      } else if (b.y < 2) out.push(bondPath(b, x, y, x, y + 105));
      else out.push(bondPath(b, x, y, x, y + 58), bondPath(b, x, P(0) - 58, x, P(0)));
    }
    cells.forEach((z, i) => {
      const x = P(Math.floor(i / 3));
      const y = P(i % 3);
      const node = sv('g', { role: 'button', tabindex: 0, 'data-gp-cell': i, class: z < 0 ? 'gp-site is-empty' : 'gp-site', 'aria-label': `Site ${i + 1}, ${z < 0 ? 'empty' : `label ${z}`}. Select to change.` }, sv('circle', { cx: x, cy: y, r: 27 }));
      if (z >= 0) node.append(sv('text', { x, y: y + 8, 'text-anchor': 'middle' }, z));
      out.push(node);
    });
    cellSvg.replaceChildren(...out);
    if (focused !== undefined) cellSvg.querySelector(`[data-gp-cell="${focused}"]`)?.focus();
    const many = (t) => bonds.filter((b) => b.state === t).length;
    const calm = Math.abs(e) < 1e-9;
    energyBig.textContent = `Energy ${calm ? '0' : e.toFixed(3)}`;
    energyText.textContent = !calm
      ? `${many('pair')} pairs entangled, ${many('share')} fighting over a qubit, ${many('bad')} that do not fit.`
      : cells[0] < 0 ? 'The empty sample is always at rest.' : 'Every pair is satisfied at once, so this is another calmest state.';
    sampleE = e;
    drawHist();
  };
  const bump = (e) => {
    const t = e.target.closest('[data-gp-cell]');
    if (!t) return;
    if (e.type === 'keydown') {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
    }
    const i = Number(t.dataset.gpCell);
    cells[i] = cells[i] === 2 ? -1 : cells[i] + 1;
    t.focus();
    drawSample();
  };
  cellSvg.addEventListener('click', bump);
  cellSvg.addEventListener('keydown', bump);
  let counting = false;
  const countLayouts = () => {
    if (counting) return;
    counting = true;
    const bins = Array(37).fill(0);
    const z = new Int8Array(9);
    let i = 0;
    let low = 99;
    let calm = 0;
    const go = () => {
      if (destroyed) return;
      for (const end = Math.min(262144, i + 16384); i < end; i++) {
        let r = i;
        for (let j = 0; j < 9; j++) {
          z[j] = (r & 3) - 1;
          r >>= 2;
        }
        const e = layoutEnergy(z);
        bins[Math.floor((e + 1e-9) * 2)]++;
        if (e < 1e-9) calm++;
        else if (e < low) low = e;
      }
      if (i < 262144) {
        histText.textContent = 'This page is working through all 262,144 layouts…';
        setTimeout(go);
        return;
      }
      histText.textContent = `This page just worked out all 262,144 layouts. ${calm} have energy 0: the empty sample and ${calm - 1} perfect ones. The next lowest is ${low.toFixed(3)}, so nothing sits in between.`;
      counts = { bins, low };
      drawHist();
    };
    go();
  };
  const key = (cls, d, text) => el('li', '', sv('svg', { viewBox: '0 0 52 14', 'aria-hidden': 'true' }, sv('path', { d, class: `gp-bond is-${cls}` })), text);

  /* ---- 5. spin waves ---- */
  const side = range('Grid side L:', 3, 120, 24, 3);
  const waves = range('Waves around the grid k:', 0, 23, 2);
  const waveText = para();
  const bandSvg = sv('svg', { class: 'gp-band', role: 'img', 'aria-label': 'Energy of each spin wave' });
  const waveSvg = sv('svg', { class: 'gp-wave', role: 'img', 'aria-label': 'Shape of the selected wave' });
  let phase = 0;
  let waveSeen = false;
  let rolling = false;
  let lastW = 0;
  const ladder = (w) => (w > 520 ? 120 : 84);
  const drawWave = () => {
    const L = Number(side.input.value);
    const k = Number(waves.input.value);
    const w = waveSvg.clientWidth;
    if (!w) return;
    const bw = w / L;
    let d = '';
    for (let i = 0; i < L; i++) d += `M${((i + 0.5) * bw).toFixed(1)} 32V${(32 - Math.cos((2 * Math.PI * k * i) / L - phase) * 26).toFixed(1)}`;
    waveSvg.replaceChildren(sv('path', { d: `M0 32H${w}`, class: 'gp-axis' }), sv('path', { d, class: 'gp-spins', 'stroke-width': Math.max(1.5, bw * 0.55).toFixed(1) }));
  };
  const drawBand = () => {
    const L = Number(side.input.value);
    waves.input.max = String(L - 1);
    const k = Number(waves.input.value);
    const w = bandSvg.clientWidth;
    const ht = bandSvg.clientHeight;
    if (!w) return;
    const a = 26;
    const lad = ladder(w);
    const b = w - lad - 26;
    const x = (j) => a + (j / L) * (b - a);
    const y = (e) => ht - 30 - (e * (ht - 48)) / 2;
    const out = [];
    for (const e of [0, 1, 2]) out.push(sv('path', { d: `M${a} ${y(e)}H${w}`, class: 'gp-grid' }), sv('text', { class: 'gp-t', x: a - 10, y: y(e) + 4, 'text-anchor': 'end' }, e));
    out.push(sv('path', { d: `M${Array.from({ length: 121 }, (_, i) => `${x((i / 120) * L).toFixed(1)} ${y(waveEnergy(L, (i / 120) * L)).toFixed(1)}`).join('L')}`, class: 'gp-ring' }));
    for (let j = 0; j < L; j++) out.push(sv('path', { d: `M${w - lad} ${y(waveEnergy(L, j))}H${w - 4}`, class: j === k ? 'gp-level is-on' : 'gp-level' }));
    out.push(sv('path', { d: `M${x(k)} ${y(waveEnergy(L, k))}H${w - lad}`, class: 'gp-link' }));
    for (let j = 0; j < L; j++) out.push(sv('circle', { cx: x(j), cy: y(waveEnergy(L, j)), r: j === k ? 6 : L > 60 ? 2.6 : 4, class: j === k ? 'gp-mode is-on' : 'gp-mode' }));
    out.push(sv('text', { class: 'gp-t', x: (a + b) / 2, y: ht - 6, 'text-anchor': 'middle' }, 'waves around the grid, k'), sv('text', { class: 'gp-t', x: w - lad / 2, y: ht - 6, 'text-anchor': 'middle' }, 'levels'));
    bandSvg.replaceChildren(...out);
    side.out.textContent = String(L);
    waves.out.textContent = String(k);
    waveText.textContent = `This wave has energy ${waveEnergy(L, k).toFixed(4)}. With L = ${L}, every energy from 0 to 2 is within ${bandSpacing(L).toFixed(3)} of a level.`;
    drawWave();
  };
  side.input.addEventListener('input', drawBand);
  waves.input.addEventListener('input', drawBand);
  bandSvg.addEventListener('click', (e) => {
    const r = bandSvg.getBoundingClientRect();
    const L = Number(side.input.value);
    const j = Math.round(((e.clientX - r.left - 26) / (r.width - ladder(r.width) - 52)) * L);
    if (j < 0 || j >= L) return;
    waves.input.value = String(j);
    drawBand();
  });
  const mayRoll = () => waveSeen && !paused && !destroyed && !still.matches && !document.hidden;
  const roll = (t) => {
    if (!mayRoll()) {
      rolling = false;
      return;
    }
    phase += Math.min(60, t - lastW || 16) * 0.004 * waveEnergy(Number(side.input.value), Number(waves.input.value));
    lastW = t;
    drawWave();
    requestAnimationFrame(roll);
  };
  const wakeWave = () => {
    if (rolling || !mayRoll()) return;
    rolling = true;
    lastW = 0;
    requestAnimationFrame(roll);
  };

  /* ---- 6. what is proved ---- */
  const dims = el('span');
  const TAGS = { lean: ['LEAN PROOF', 'c-pure'], page: ['THIS PAGE', 'c-live'], hand: ['BY HAND', 'c-sorry'] };
  const claims = el('div', 'gp-claims', CLAIMS.map(([text, kind, name, mod]) => {
    const where = mod ? sourceBtn(name, mod) : el('span', 'gp-note', name);
    return el('div', 'gp-claim', el('span', `pill gp-tag ${TAGS[kind][1]}`, TAGS[kind][0]), el('p', 'gp-p', text), where);
  }));
  const paper = el('a', 'btn btn-xs', 'PAPER: arXiv:1502.04573');
  paper.href = 'https://arxiv.org/abs/1502.04573';
  paper.target = '_blank';
  paper.rel = 'noopener';
  const code = (t) => el('pre', 'gp-code', el('code', '', t));

  chips.append(...PROGRAMS.map(([t, text]) => {
    const b = btn(t, 'btn gp-chip');
    b.addEventListener('click', () => {
      prog.value = text;
      load();
    });
    return b;
  }));
  prog.value = PROGRAMS[0][1];
  prog.addEventListener('input', load);

  rootEl.replaceChildren(el('div', 'gp-root',
    card('A PROGRAM BECOMES A MATERIAL', 'PP-0253',
      para("Pick a small program. Its steps become tiles that fit together only in certain ways, and that fitting rule becomes the rule for a quantum material. If the program stops, its run gives a pattern that closes up on a doughnut, and on grids of the right sizes the material's energy levels crowd together. If it never stops, no pattern can close and an energy gap stays open at every size. No method can tell for every program whether it stops, so none can tell for every such material whether it has a gap."),
      chips, stage),
    card('THE RUN, UNROLLED', 'every tile checks only its neighbours',
      para('Each row is one step of the program. A counter holding v is written as a row in which one digit in 2', el('sup', '', 'v'), ' is lit, so adding 1 halves the lights and taking 1 away doubles them. The orange row is a clock. Point at a digit to see its sum, or select one to break it.'),
      rowsBox, tipLine, el('div', 'gp-set', bBreak, bMend), checked),
    el('div', 'gp-duo',
      card("WHY IT CAN'T CLOSE BY ACCIDENT", 'odd is never even',
        para('Every step multiplies the clock by 3/2 or 3/4, whichever keeps it between 1 and 2. Musicians know this as the circle of fifths: stack perfect fifths and you never land exactly on the note you began with. A run of 3s multiplied together is odd, a run of 2s is even, so the two can never be equal.'),
        para('Going once round the doughnut would need them to be equal. Only a "stop" row lets the clock start again at 1, so only a program that stops can close the pattern.'),
        dial, fifths.wrap, fifthsText, el('div', 'gp-set', bHear, hearNote)),
      card('HOW THE GAP CLOSES', 'spin waves',
        para('Each site also carries a spin that points up or down. While all spins agree, this part costs nothing. Take a finished pattern whose side L is a multiple of 3, flip one spin, and it can hop from site to site. As a wave that fits k times around the grid it has energy 1 − cos(2πk/L).'),
        para('A bigger grid allows more waves, so the levels crowd together and come as close as you like to every value from 0 to 2. Without a finished pattern there is nothing for the spin to hop on.'),
        bandSvg, waveSvg, side.wrap, waves.wrap, waveText)),
    card('ONE RULE FOR BOTH DIRECTIONS', 'the quantum part',
      el('div', 'gp-split',
        el('div', '',
          para("Each site of the material holds a tile or nothing, along with a few qubits. Every pair of neighbours obeys one and the same rule. If their tiles fit, the pair wants to share a perfectly entangled pair of qubits, which costs nothing. If they don't fit, the pair costs 1. Two empty sites cost nothing."),
          para('A qubit can be perfectly entangled with only one partner. The label 0, 1 or 2 decides which neighbour counts as "beside" and which as "next step". If a site treats both neighbours the same way, two pairs fight over one qubit and pay at least ½. That is how one rule can tell the two directions apart.'),
          para("Ordinary tiles can't do this. With one rule for both directions you could lay any repeating sequence along the diagonals, and the question would become easy."),
          el('p', 'gp-note', 'This sample uses a tile that fits everywhere, so you see only the quantum part. Its edges wrap around.'),
          layoutBtns,
          el('ul', 'gp-key',
            key('pair', 'M2 7H50', 'entangled pair, costs 0'),
            key('share', 'M2 7l6-5 8 10 8-10 8 10 8-10 8 10 2-5', 'fighting over a qubit, costs at least ½ together'),
            key('bad', 'M2 7H50', 'does not fit, costs 1'))),
        el('div', '', cellSvg, energyBig, energyText)),
      histText, hist),
    card('WHAT IS PROVED', 'Lean 4 · three standard axioms',
      para('No program f can sort gapped materials from gapless ones. That holds even if someone promises you that every material you ask about is one or the other, that its calmest state satisfies every pair of neighbours at once, and that its neighbour rule has strength at most 3. The program may even run forever whenever the promise is broken.'),
      code(STATEMENT),
      para('"Gapless" means that, for some fixed stretch above the lowest energy, larger and larger grids have levels as close as you like to every point of it:'),
      code(GAPLESS),
      para('The result follows from something stronger. Take any method that only ever says "this one has a gap". It may think for as long as it likes, but it must never say so about a gapless material. Then some material escapes it: one with a gap of at least ½ at every size, which the method never confirms. A formal theory whose axioms a program can list is such a method too. If it never proves a false gap, some true gap lies beyond its reach.'),
      code(ONE_SIDED),
      claims,
      el('div', 'gp-duo',
        el('div', '',
          el('h3', 'gp-h3', 'What it does not say'),
          el('ul', 'gp-list', LIMITS.map((t, i) => el('li', '', t, i === LIMITS.length - 1 ? dims : null)))),
        el('div', '',
          el('h3', 'gp-h3', 'What changed in the library'),
          para("PhysProof used to assume this result through three axioms. They are now one definition and two theorems with exactly the same statements, resting only on Lean's three standard axioms."),
          el('h3', 'gp-h3', 'How it was checked'),
          el('ul', 'gp-list',
            el('li', '', 'Lean 4.37.0 builds the library with its gates, on Google Colab.'),
            el('li', '', 'Lean\'s kernel replayed the new files from scratch. Three checkers written separately from Lean (nanoda, con-ron and con-leche) accept the exported proof of both theorems above. con-ron also compared the old axioms with the new proofs: each one proves exactly what the axiom had assumed.'),
            el('li', '', 'Independent reviewers audited it in five rounds, and the first four all rejected something. The most serious point: in an early version a stopping program lost its gap only because two states had exactly the same energy. The spin waves are the answer.'),
            el('li', '', 'Another noticed that the strength limit of 3 was quoted without a theorem behind it. It is now proved and part of the statement.'),
            el('li', '', 'A third pointed out that under a promise, a program may run forever on other inputs, while the theorem only covered programs that always answer. Repairing that led to the stronger theorem above.')),
          el('h3', 'gp-h3', 'Built on'),
          para('Cubitt, Perez-Garcia and Wolf for the result; Nelson and Gottesman, arXiv:2509.00161, for the entanglement trick; lean-wang, an earlier Lean proof for tilings of the whole plane.'))),
      el('div', 'gp-set', bCheck, sourceBtn('MAIN THEOREM', MAIN_MODULE), sourceBtn('TILES', 'PhysProof.Targets.SpectralGap.TilePatterns'), sourceBtn('QUANTUM RULE', 'PhysProof.Targets.SpectralGap.EntangledGadget'), sourceBtn('SPIN WAVES', 'PhysProof.Targets.SpectralGap.MagnonBand'), paper))));

  /* ---- start ---- */
  load();
  drawSample();
  const redraw = () => {
    drawLevels();
    paintRows();
    drawDial();
    drawBand();
    drawHist();
    if (!looping) drawTorus();
  };
  let pending = 0;
  const sizes = new ResizeObserver(() => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(redraw);
  });
  for (const n of [levels, rowsBox, dial, hist, bandSvg]) sizes.observe(n);
  const eyes = new IntersectionObserver((list) => {
    for (const it of list) {
      if (it.target === torus) torusSeen = it.isIntersecting;
      if (it.target === waveSvg) waveSeen = it.isIntersecting;
      if (it.target === hist && it.isIntersecting) countLayouts();
    }
    wake();
    wakeWave();
  });
  for (const n of [torus, waveSvg, hist]) eyes.observe(n);
  const onVisible = () => {
    wake();
    wakeWave();
  };
  still.addEventListener('change', onVisible);
  document.addEventListener('visibilitychange', onVisible);

  offerCheck();

  return {
    setPaused(next) {
      paused = Boolean(next);
      if (paused) {
        hush();
        return;
      }
      offerCheck();
      onVisible();
    },
    destroy() {
      destroyed = true;
      token++;
      hush();
      sizes.disconnect();
      eyes.disconnect();
      cancelAnimationFrame(pending);
      still.removeEventListener('change', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    },
  };
}
