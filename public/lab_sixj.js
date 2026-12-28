// #lab/sixj: SU(2) Wigner 6j symbols on a tetrahedron, the Biedenharn-Elliott sum term by term, recoupling matrices.
// All numbers come from lab_sixj.wasm (crates/physproof-sixj). This file only draws them and handles input.

const VERSION = new URL(import.meta.url).search;
const assetUrl = (path) => `${path}${VERSION}`;

const MODULE = 'PhysProof.Algebra.LieGroup.SU2Wigner6j';
const MAX_TET = 40;
const MAX_PENT = 16;
const MAX_MATRIX = 24;
const EDGES = ['a', 'b', 'c', 'd', 'e', 'f'];
const EDGE_ENDS = [[0, 1], [1, 2], [0, 2], [2, 3], [0, 3], [1, 3]];
const FACES = [[0, 1, 2], [0, 1, 3], [1, 2, 3], [0, 2, 3]];
const TRIADS = [['a', 'b', 'c'], ['a', 'e', 'f'], ['d', 'b', 'f'], ['d', 'e', 'c']];
const SYMMETRIES = [
  ['swap12', '{b a c; e d f}', 'Exchanges columns 1 and 2.'],
  ['swap23', '{a c b; d f e}', 'Exchanges columns 2 and 3.'],
  ['swap13', '{c b a; f e d}', 'Exchanges columns 1 and 3.'],
  ['cycle_cols', '{b c a; e f d}', 'Moves the three columns round by one.'],
  ['flip12', '{d e c; a b f}', 'Turns columns 1 and 2 upside down.'],
  ['flip13', '{d b f; a e c}', 'Turns columns 1 and 3 upside down.'],
  ['flip23', '{a e f; d b c}', 'Turns columns 2 and 3 upside down.'],
];
const PROVED_VALUES = [
  ['half_all_triplet', [1, 1, 2, 1, 1, 2], '1/6'],
  ['half_all_singlet', [1, 1, 0, 1, 1, 0], '−1/2'],
  ['half_mixed', [1, 1, 2, 1, 1, 0], '1/2'],
  ['spin1_all', [2, 2, 2, 2, 2, 2], '1/6'],
  ['spin1_singlet', [2, 2, 0, 2, 2, 0], '1/3'],
  ['spin1_quintet', [2, 2, 4, 2, 2, 4], '1/30'],
  ['spin1_mixed', [2, 2, 2, 2, 2, 4], '1/6'],
];
// The nine spins of the pentagon in the order of the Lean theorem, whose labels are n = 2j.
const NINE = ['j₁', 'j₂', 'j₃', 'j₄', 'j₁₂', 'j₃₄', 'j₁₂₃', 'j₂₃₄', 'J'];
const NINE_TEXT = ['Spin of the first system.', 'Spin of the second system.', 'Spin of the third system.', 'Spin of the fourth system.', 'Total spin of systems 1 and 2.', 'Total spin of systems 3 and 4.', 'Total spin of systems 1, 2 and 3.', 'Total spin of systems 2, 3 and 4.', 'Total spin of all four systems.'];
const X = 9; // stands for the summed spin j₂₃
const TREES = [
  { at: 0, tree: [[[0, 1, 4], 2, 6], 3, 8] },
  { at: 1, tree: [[0, 1, 4], [2, 3, 5], 8] },
  { at: 2, tree: [0, [1, [2, 3, 5], 7], 8] },
  { at: 3, tree: [[0, [1, 2, X], 6], 3, 8] },
  { at: 4, tree: [0, [[1, 2, X], 3, 7], 8] },
];
// from tree, to tree, labels of the 6j symbol, index of its value in the buffer (left side) or in the term (right side)
const MOVES = [
  { from: 0, to: 1, six: [4, 2, 6, 3, 8, 5], left: 1 },
  { from: 1, to: 2, six: [0, 1, 4, 5, 8, 7], left: 2 },
  { from: 0, to: 3, six: [0, 1, 4, 2, 6, X], term: 3 },
  { from: 3, to: 4, six: [0, X, 6, 3, 8, 7], term: 4 },
  { from: 4, to: 2, six: [1, 2, X, 3, 7, 5], term: 5 },
];
const WIDE = { w: 640, h: 390, trees: [[82, 185], [320, 62], [558, 185], [190, 332], [450, 332]], moves: [[176, 88], [464, 88], [72, 284], [320, 332], [568, 284]] };
const NARROW = { w: 340, h: 460, trees: [[62, 190], [170, 52], [278, 190], [62, 398], [278, 398]], moves: [[54, 92], [286, 92], [114, 292], [170, 398], [226, 292]] };

function el(tag, className = '', text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null) node.textContent = text;
  return node;
}
function svg(tag, attributes = {}, text = null) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== null) node.textContent = text;
  return node;
}
/** Rollover: a technical sentence, then the same in plain words. */
function tip(node, title, technical, plain, tag = '') {
  node.dataset.tip = `${technical}\x1e${plain}`;
  node.dataset.tipTitle = title;
  if (tag) node.dataset.tipTag = tag;
  return node;
}
function button(label, action, id = '') {
  const node = el('button', 'btn btn-xs', label);
  node.type = 'button';
  if (id) node.id = id;
  node.addEventListener('click', action);
  return node;
}
function put(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
const spin = (n) => (n % 2 ? `${n}/2` : String(n / 2));
const signed = (value, digits = 6) => {
  if (!Number.isFinite(value)) return 'none';
  if (value === 0) return '0';
  const text = Math.abs(value) < 10 ** (1 - digits) ? value.toExponential(2) : value.toFixed(digits);
  return text.replace(/-/g, '−');
};
const small = (value) => (value === 0 ? '0' : value.toExponential(1).replace(/-/g, '−'));
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** ± num √rad / den, as Rust wrote it: sign|num|den|rad|p|q */
export function exactText(raw) {
  const [sign, num, den, rad, p, q] = raw.split('|');
  if (sign === '0') return { closed: '0', root: '0' };
  const minus = sign === '-' ? '−' : '';
  const top = rad === '1' ? num : `${num === '1' ? '' : `${num} `}√${rad}`;
  return { closed: `${minus}${top}${den === '1' ? '' : ` / ${den}`}`, root: `${minus}√(${p}${q === '1' ? '' : ` / ${q}`})` };
}

const TAG_H = 22;
const ALONG = [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78];
const ASIDE = [0, 20, -20, 34, -34, 48, -48, 64, -64, 84, -84];
/** Where the labels of the edges go: on their edge if there is room, otherwise beside it, never on each other. `from` is the point on the edge. */
export function placeTags(edges, widths, corners, [w, h, top]) {
  const choices = edges.map(([p, q], i) => {
    const long = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const broad = widths[i];
    return ALONG.flatMap((t) => ASIDE.map((off) => {
      const from = { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) };
      const [x, y] = [from.x - (off * (q.y - p.y)) / long, from.y + (off * (q.x - p.x)) / long];
      const fits = x - broad / 2 > 2 && x + broad / 2 < w - 2 && y - TAG_H / 2 > top && y + TAG_H / 2 < h - 2;
      const hidden = corners.filter((c) => Math.abs(c.x - x) < broad / 2 + 2 && Math.abs(c.y - y) < TAG_H / 2 + 2).length;
      return { x, y, from, broad, cost: 20 * Math.abs(t - 0.5) + (off ? 12 + 0.3 * Math.abs(off) : 0) + 20 * hidden + (fits ? 0 : 400) };
    }));
  });
  const covers = (a, b) => [0, 0.4, 0.7].filter((t) => Math.abs(b.from.x + t * (b.x - b.from.x) - a.x) < a.broad / 2 + 2 && Math.abs(b.from.y + t * (b.y - b.from.y) - a.y) < TAG_H / 2 + 2).length;
  const clash = (a, b) => {
    const [x, y] = [(a.broad + b.broad) / 2 + 4 - Math.abs(a.x - b.x), TAG_H + 4 - Math.abs(a.y - b.y)];
    return (x > 0 && y > 0 ? 200 + Math.min(x, y) : 0) + 30 * (covers(a, b) + covers(b, a));
  };
  const spots = [];
  for (let pass = 0; pass < 4; pass++) {
    choices.forEach((list, i) => {
      let least = Infinity;
      for (const one of list) {
        let cost = one.cost;
        for (let k = 0; k < edges.length && cost < least; k++) if (k !== i && spots[k]) cost += clash(one, spots[k]);
        if (cost < least) [least, spots[i]] = [cost, one];
      }
    });
  }
  return spots;
}

async function loadKernel() {
  const answer = await fetch(assetUrl('/lab_sixj.wasm'));
  if (!answer.ok) throw new Error(`lab_sixj.wasm HTTP ${answer.status}`);
  const { instance } = await WebAssembly.instantiate(await answer.arrayBuffer());
  const e = instance.exports;
  const buffer = e.memory.buffer;
  return {
    e,
    u: new Uint32Array(buffer, e.u_ptr(), 256),
    f: new Float64Array(buffer, e.f_ptr(), 4096),
    text: () => new TextDecoder().decode(new Uint8Array(buffer, e.text_ptr(), e.text_len())),
  };
}

function addStylesheet() {
  if (document.getElementById('lab-sixj-css-link')) return;
  const link = el('link');
  link.id = 'lab-sixj-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_sixj.css');
  document.head.append(link);
}

export async function mountLabPanel(container, { onOpenSource } = {}) {
  addStylesheet();
  const { e: kernel, u, f, text: kernelText } = await loadKernel();
  kernel.seed((performance.timeOrigin + performance.now()) >>> 0);

  let six = [15, 17, 12, 18, 12, 13];
  let edge = 5;
  let yaw = 2.15;
  let pitch = -0.55;
  let nine = [6, 7, 7, 7, 5, 4, 6, 9, 3];
  let term = 0;
  let change = 0; // 0 the theorem, 1 without the phase, 2 one sign reversed
  let four = [7, 8, 5, 6];
  let cell = [1, 2];
  let paused = false;
  let frame = 0;
  const dirty = new Set();

  const card = (title, id) => {
    const section = el('section', 'pn sj-card');
    section.id = id;
    section.append(el('h3', 'sj-title', title));
    return section;
  };
  const row = (...nodes) => {
    const node = el('div', 'sj-row');
    node.append(...nodes);
    return node;
  };
  const label = (text) => el('h4', 'sj-label', text);

  /** A formula; ['sub', x] and ['sup', x] are set lower and higher. */
  const math = (...parts) => {
    const node = el('p', 'sj-formula');
    node.append(...parts.map((part) => (Array.isArray(part) ? el(part[0], '', part[1]) : part)));
    return node;
  };

  /** A spin label with its two buttons. Keys: up and down one half, with Shift one. */
  function stepper(name, id, max, read, write, technical, plain) {
    const node = el('div', 'sj-step');
    const value = el('span', 'sj-step-value');
    value.id = id;
    value.tabIndex = 0;
    value.setAttribute('role', 'spinbutton');
    value.setAttribute('aria-label', `Spin ${name}`);
    value.setAttribute('aria-valuemin', 0);
    value.setAttribute('aria-valuemax', max / 2);
    const head = el('span', 'sj-step-name', name);
    const number = el('span', 'sj-step-number');
    value.append(head, number);
    const move = (by) => {
      const next = clamp(read() + by, 0, max);
      if (next !== read()) write(next);
    };
    value.addEventListener('keydown', (event) => {
      const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[event.key];
      if (!by || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      move(event.shiftKey ? 2 * by : by);
    });
    const less = button('−', () => move(-1));
    const more = button('+', () => move(1));
    less.setAttribute('aria-label', `${name} minus one half`);
    more.setAttribute('aria-label', `${name} plus one half`);
    tip(less, `${name} − 1/2`, `Lowers the doubled spin of ${name} by 1.`, 'Makes this spin half a unit smaller.');
    tip(more, `${name} + 1/2`, `Raises the doubled spin of ${name} by 1.`, 'Makes this spin half a unit larger.');
    tip(value, `SPIN ${name}`, `${technical} Arrow keys: ± 1/2, with Shift ± 1.`, plain, '0, 1/2, 1, 3/2, …');
    node.append(less, value, more);
    const draw = () => {
      put(number, spin(read()));
      value.setAttribute('aria-valuenow', read() / 2);
      value.setAttribute('aria-valuetext', spin(read()));
    };
    return { node, value, draw };
  }

  /* 1. The tetrahedron */

  const tet = card('WIGNER 6j SYMBOL', 'sj-tet');
  const solid = svg('svg', { class: 'sj-svg sj-solid', id: 'sj-solid', tabindex: 0, role: 'group', 'aria-label': 'Tetrahedron with one spin on each edge. Left and right arrow keys turn it, up and down tilt it.' });
  tip(solid, 'TETRAHEDRON', 'Edges carry the spins a … f, faces are the four triads (a b c), (a e f), (d b f), (d e c). Edge lengths are j + 1/2 whenever that Euclidean tetrahedron exists. Drag or arrow keys turn it, a click on an edge selects it.', 'Six spins sit on the six edges. Each triangle must be able to close, or the symbol is zero. Drag to turn the figure.');
  const facePaths = FACES.map(() => svg('path', { class: 'sj-face' }));
  const edgeLines = EDGES.map((name, i) => {
    const group = svg('g', { class: 'sj-edge', 'data-edge': name });
    group.append(svg('path', { class: 'sj-edge-line' }), svg('path', { class: 'sj-edge-hit' }));
    group.addEventListener('click', () => chooseEdge(i, true));
    return group;
  });
  const vertexDots = FACES.map(() => svg('circle', { class: 'sj-vertex', r: 2.5 }));
  const edgeTags = EDGES.map((name, i) => {
    const group = svg('g', { class: 'sj-tag' });
    group.append(svg('rect', { y: -11, height: 22 }), svg('text', { 'text-anchor': 'middle', y: 4.5 }));
    group.addEventListener('click', () => chooseEdge(i, true));
    return group;
  });
  const leads = svg('path', { class: 'sj-lead' });
  const shapeNote = [18, 34].map((y) => svg('text', { class: 'sj-axis', x: 10, y }));
  solid.append(...facePaths, ...edgeLines, ...vertexDots, leads, ...edgeTags, ...shapeNote);

  const symbol = el('div', 'sj-symbol');
  symbol.setAttribute('role', 'group');
  symbol.setAttribute('aria-label', 'The six spins of the symbol');
  const partner = ['d', 'e', 'f', 'a', 'b', 'c'];
  const tetSteps = EDGES.map((name, i) => {
    const step = stepper(name, `sj-spin-${name}`, MAX_TET, () => six[i], (n) => {
      six[i] = n;
      edge = i;
      refresh('tet');
    }, `Edge ${name}, opposite edge ${partner[i]}. The argument of wigner6j in Lean is the doubled spin 2j.`, `The spin on edge ${name} of the tetrahedron.`);
    step.value.addEventListener('focus', () => chooseEdge(i));
    symbol.append(step.node);
    return step;
  });

  const value = el('div', 'sj-value');
  value.setAttribute('role', 'status');
  const closed = el('div', 'sj-closed');
  closed.id = 'sj-exact';
  tip(closed, 'EXACT VALUE', 'Racah’s alternating factorial sum in exact integers with prime exponents: a rational number times the square root of a squarefree integer.', 'The value without any rounding.', 'EXACT INTEGERS, IN THE BROWSER');
  const more = el('div', 'sj-more');
  const rootForm = el('span', 'sj-root-form');
  rootForm.id = 'sj-root';
  tip(rootForm, 'AS ONE ROOT', 'The same number written as ± √(p/q) in lowest terms.', 'The same value in another form.');
  const decimal = el('span', 'sj-decimal');
  decimal.id = 'sj-decimal';
  tip(decimal, 'DECIMAL', 'The exact form rounded to a 64-bit float, 6 digits shown.', 'The same value as an ordinary decimal.');
  const call = el('span', 'sj-call');
  call.id = 'sj-call';
  tip(call, 'IN LEAN', 'The same symbol as a Lean term. wigner6j takes doubled spins n = 2j ∈ ℕ in the order a b c d e f.', 'How this symbol is written in the proof. Each number is twice the spin.');
  more.append(decimal, rootForm, call);
  const status = el('div', 'sj-status');
  status.id = 'sj-status';
  value.append(closed, more, status);

  const triads = el('div', 'sj-triads');
  const triadCells = TRIADS.map((names) => {
    const node = el('div', 'sj-triad');
    node.tabIndex = 0;
    tip(node, `TRIAD (${names.join(' ')})`, `triangleAdmissible ${names.join(' ')}: each doubled spin is at most the sum of the other two, and their sum is even.`, 'Three spins can combine only if no one is larger than the other two together, and if the half-integers pair up.', 'ONE FACE');
    const name = el('span', 'sj-triad-name', `(${names.join(' ')})`);
    const verdict = el('span', 'sj-triad-verdict');
    node.append(name, verdict);
    triads.append(node);
    return { node, verdict };
  });

  const symmetryRow = el('div', 'sj-row');
  SYMMETRIES.forEach(([name, target, plain], k) => {
    const node = button(name, () => {
      u.set(six);
      kernel.symmetry(k);
      six = [...u.subarray(0, 6)];
      refresh('tet');
    }, `sj-sym-${name}`);
    tip(node, `wigner6j_${name}`, `{a b c; d e f} = ${target} for all spins, without hypotheses.`, `${plain} The value stays the same.`, 'PROVED IN LEAN');
    symmetryRow.append(node);
  });
  const orbit = el('span', 'sj-inline');
  orbit.id = 'sj-orbit';
  tip(orbit, 'ORBIT', 'Number of different labelings that the 24 tetrahedral symmetries reach from here, each evaluated in exact integers and compared.', 'How many ways of writing the same symbol there are.', 'COMPUTED CHECK');
  symmetryRow.append(orbit);

  const valueRow = el('div', 'sj-row');
  for (const [name, spins, result] of PROVED_VALUES) {
    const node = button(result, () => {
      six = [...spins];
      refresh('tet');
    }, `sj-val-${name}`);
    const [a, b, c, d, e, g] = spins.map(spin);
    tip(node, `wigner6j_${name}`, `{${a} ${b} ${c}; ${d} ${e} ${g}} = ${result}.`, 'Loads these spins. Their value is proved in Lean.', 'PROVED IN LEAN');
    valueRow.append(node);
  }

  const scanPlot = svg('svg', { class: 'sj-svg sj-scan', id: 'sj-scan', role: 'img' });
  tip(scanPlot, 'ONE EDGE VARIED', 'Bars: the 6j symbol for every admissible value of the selected edge, the other five fixed. Amber curve: the Ponzano–Regge estimate cos(Σ (j + 1/2) θ + π/4) / √(12πV) with exterior dihedral angles θ, drawn where the Euclidean tetrahedron exists. No theorem here covers the estimate. A click picks a value.', 'The bars show how the value changes when one spin grows. The amber wave comes from the geometry of the tetrahedron and is an approximation.', 'NUMERICAL ILLUSTRATION');
  const scanHead = el('div', 'sj-plot-head');
  const scanTitle = el('span', 'sj-label');
  const scanKey = el('span', 'sj-key sj-key-estimate', 'Ponzano–Regge estimate, not proved here');
  tip(scanKey, 'PONZANO–REGGE', 'Semiclassical asymptotics of the 6j symbol for large spins (Ponzano and Regge 1968). Not formalized here.', 'For large spins, the symbol follows the shape of the tetrahedron. This page shows it as a picture only.', 'NOT COVERED BY THE PROOF');
  scanHead.append(scanTitle, scanKey);

  const right = el('div', 'sj-col');
  const under = el('div', 'sj-under sj-scan-box');
  under.append(scanHead, scanPlot);
  right.append(symbol, value, triads, under);
  const left = el('div', 'sj-col');
  const symmetryBox = el('div', 'sj-under');
  symmetryBox.append(label('TETRAHEDRAL SYMMETRIES, ORDER 24'), symmetryRow);
  const valueBox = el('div', 'sj-under');
  valueBox.append(label('SEVEN PROVED VALUES'), valueRow);
  left.append(solid, symmetryBox, valueBox);
  const stage = el('div', 'sj-stage sj-stage-tet');
  stage.append(left, right);
  tet.append(stage);

  /* 2. The pentagon */

  const pent = card('BIEDENHARN–ELLIOTT (PENTAGON) IDENTITY', 'sj-pent');
  const formula = math('{j₁₂ j₃ j₁₂₃; j₄ J j₃₄} {j₁ j₂ j₁₂; j₃₄ J j₂₃₄} = Σ', ['sub', 'j₂₃'], ' (−1)', ['sup', 'S'], ' (2j₂₃ + 1) {j₁ j₂ j₁₂; j₃ j₁₂₃ j₂₃} {j₁ j₂₃ j₁₂₃; j₄ J j₂₃₄} {j₂ j₃ j₂₃; j₄ j₂₃₄ j₃₄}');
  tip(formula, 'wigner6j_biedenharn_elliott', 'S is the sum of all ten spins. j₂₃ runs from |j₂ − j₃| to j₂ + j₃ in steps of 1. In Lean the labels are doubled spins n = 2j, and the theorem has no hypotheses.', 'Going round the pentagon by two steps or by three steps gives the same number.', 'PROVED IN LEAN');
  const loop = svg('svg', { class: 'sj-svg sj-loop', id: 'sj-loop', role: 'group', 'aria-label': 'Five ways to couple four spins, joined by recoupling steps' });
  tip(loop, 'FIVE COUPLING TREES', 'Vertices: the five binary trees that couple j₁ … j₄ to J. Edges: one reassociation each, with its 6j symbol. Two steps along the top give the left side, three along the bottom one term of the right side.', 'Four spins can be added up pair by pair in five orders. Each line changes the order once.');
  const sum = svg('svg', { class: 'sj-svg sj-sum', id: 'sj-sum', tabindex: 0, role: 'slider', 'aria-label': 'Terms of the sum over j₂₃' });
  tip(sum, 'SUM OVER j₂₃', 'Each bar is one signed term and starts where the sum so far ended. The dashed line is the left side. Click or arrow keys select a term; the lower path of the pentagon shows its three symbols.', 'The bars add up from left to right and end on the dashed line.', 'FLOATS, IN THE BROWSER');
  const sumHead = el('div', 'sj-plot-head');
  sumHead.append(el('span', 'sj-label', 'SIGNED TERMS AND THEIR RUNNING SUM'), el('span', 'sj-key sj-key-plus', 'positive term'), el('span', 'sj-key sj-key-minus', 'negative term'));
  const termText = el('p', 'sj-term');
  termText.id = 'sj-term';
  termText.setAttribute('aria-live', 'polite');
  const sides = el('dl', 'sj-sides');
  const side = (name, technical, plain, id) => {
    const box = el('div');
    box.tabIndex = 0;
    tip(box, name, technical, plain, 'COMPUTED IN THE BROWSER');
    const out = el('dd');
    out.id = id;
    box.append(el('dt', '', name), out);
    sides.append(box);
    return out;
  };
  const leftSide = side('LEFT SIDE', 'Product of the two 6j symbols on the upper path, 64-bit float.', 'The result of the short way round.', 'sj-left');
  const rightSide = side('SUM', 'Sum of the terms in 64-bit floats.', 'The result of the long way round.', 'sj-right');
  const gap = side('DIFFERENCE, FLOAT', 'Sum minus left side in 64-bit floats. Rounding leaves less than 1e−14.', 'What is left when the two results are subtracted. Tiny values are rounding.', 'sj-gap');
  const exactGap = side('DIFFERENCE, EXACT', 'Both sides share one square root. The rational cofactors are compared in exact integers.', 'The same comparison without rounding.', 'sj-gap-exact');
  const verdict = el('p', 'sj-status');
  verdict.id = 'sj-verdict';
  const nineRow = el('div', 'sj-nine');
  const nineSteps = NINE.map((name, i) => {
    const step = stepper(name, `sj-nine-${i}`, MAX_PENT, () => nine[i], (n) => {
      nine[i] = n;
      refresh('pent');
    }, i < 4 ? `Leaf ${name} of the coupling trees.` : `${i === 8 ? 'Root' : 'Inner edge'} ${name} of the coupling trees.`, NINE_TEXT[i]);
    nineRow.append(step.node);
    return step;
  });
  const randomButton = button('RANDOM ADMISSIBLE SPINS', () => {
    kernel.random_pentagon(10, 4);
    nine = [...u.subarray(0, 9)];
    term = largestTerm();
    refresh('pent');
  }, 'sj-random');
  tip(randomButton, 'RANDOM SPINS', 'Draws nine spins up to 5 for which every triad without j₂₃ holds and at least four terms are nonzero.', 'Picks new spins for which the sum has several terms.');
  const phaseButton = button('DROP THE PHASE', () => {
    change = change === 1 ? 0 : 1;
    refresh('pent');
  }, 'sj-phase');
  tip(phaseButton, 'DROP THE PHASE', 'Replaces (−1)^S by 1 in every term. This is no longer the theorem.', 'Leaves out the signs. The two ways round then usually disagree.', 'ALTERED SUM');
  const flipButton = button('REVERSE THIS TERM', () => {
    change = change === 2 ? 0 : 2;
    refresh('pent');
  }, 'sj-flip');
  tip(flipButton, 'REVERSE THIS TERM', 'Multiplies the selected term by −1. The difference is then −2 times that term.', 'Turns one bar round. The sum then misses its target.', 'ALTERED SUM');
  const pentRight = el('div', 'sj-col');
  pentRight.append(sumHead, sum, termText, sides, verdict);
  const pentLeft = el('div', 'sj-col');
  pentLeft.append(loop);
  const pentStage = el('div', 'sj-stage sj-stage-even');
  pentStage.append(pentLeft, pentRight);
  pent.append(formula, row(randomButton, phaseButton, flipButton), pentStage, nineRow);

  /* 3. The recoupling matrix */

  const mat = card('RECOUPLING MATRIX', 'sj-mat');
  const matFormula = math('M(c, f) = (−1)', ['sup', 'a+b+d+e'], ' √((2c+1)(2f+1)) {a b c; d e f}');
  tip(matFormula, 'recouplingCoeff_eq_wigner6j', 'Change of basis between ((a b)c d)e and (a (b d)f)e. In Lean this is recouplingCoeff a b d e c f with doubled spins.', 'This table translates between two orders of adding three spins.', 'PROVED IN LEAN');
  const heat = svg('svg', { class: 'sj-svg sj-heat', id: 'sj-heat', tabindex: 0, role: 'group', 'aria-label': 'Recoupling matrix. Arrow keys select an entry.' });
  tip(heat, 'MATRIX M', 'Rows: intermediate spin c in (a b)c. Columns: f in (b d)f. Opacity is √|M|, cyan positive, violet negative. Click or arrow keys select an entry.', 'Each square shows how strongly one order of adding overlaps with another.', 'FLOATS, IN THE BROWSER');
  const gram = svg('svg', { class: 'sj-svg sj-heat', id: 'sj-gram', role: 'img', 'aria-label': 'M times its transpose' });
  tip(gram, 'M Mᵀ', 'Entry (c, c′) is Σ_f M(c, f) M(c′, f). wigner6j_orthogonality_right gives 1 on the diagonal and 0 elsewhere.', 'Rows are perpendicular and have length one, so the table only turns the coordinates.', 'FLOATS, IN THE BROWSER');
  const cellText = el('p', 'sj-term');
  cellText.id = 'sj-cell';
  cellText.setAttribute('aria-live', 'polite');
  const matSides = el('dl', 'sj-sides');
  const matSide = (name, technical, plain, id) => {
    const box = el('div');
    box.tabIndex = 0;
    tip(box, name, technical, plain, 'COMPUTED IN THE BROWSER');
    const out = el('dd');
    out.id = id;
    box.append(el('dt', '', name), out);
    matSides.append(box);
    return out;
  };
  const rowGap = matSide('max |M Mᵀ − 1|', 'Largest deviation in 64-bit floats. Compare wigner6j_orthogonality_right.', 'How far the rows are from perpendicular. Tiny values are rounding.', 'sj-rows');
  const colGap = matSide('max |MᵀM − 1|', 'Largest deviation in 64-bit floats. Compare wigner6j_orthogonality_left.', 'The same for the columns.', 'sj-cols');
  const exactMat = matSide('M Mᵀ = MᵀM = 1, EXACT', 'All entries of both products compared in exact integers.', 'The same check without rounding.', 'sj-exact-mat');
  const bound = matSide('max (2c+1)(2f+1){}²', 'The largest squared entry. wigner6j_sq_le_inv_dim bounds it by 1.', 'No entry can be larger than one.', 'sj-bound');
  const fourRow = el('div', 'sj-nine');
  const FOUR = ['a', 'b', 'd', 'e'];
  const fourSteps = FOUR.map((name, i) => {
    const step = stepper(name, `sj-four-${name}`, MAX_MATRIX, () => four[i], (n) => {
      four[i] = n;
      refresh('mat');
    }, `${i === 3 ? 'Total' : 'Outer'} spin ${name} of the recoupling a ⊗ b ⊗ d → e.`, i === 3 ? 'The total spin of the three systems.' : 'The spin of one of the three systems.');
    fourRow.append(step.node);
    return step;
  });
  const loadCell = button('SHOW ENTRY ON THE TETRAHEDRON', () => {
    if (!matrix.n) return;
    loadSix([four[0], four[1], matrix.c[cell[0]], four[2], four[3], matrix.f[cell[1]]]);
  }, 'sj-load');
  tip(loadCell, 'SHOW ENTRY', 'Loads {a b c; d e f} of the selected entry into the tetrahedron above.', 'Shows this square as a tetrahedron.');
  const matrix = { n: 0, c: [], f: [], m: [], g: [] };
  const matLeft = el('div', 'sj-col');
  matLeft.append(label('M, ROWS c, COLUMNS f'), heat);
  const matRight = el('div', 'sj-col');
  matRight.append(label('M Mᵀ, ROWS c, COLUMNS c′'), gram);
  const matStage = el('div', 'sj-stage sj-stage-even');
  matStage.append(matLeft, matRight);
  fourRow.append(loadCell);
  mat.append(matFormula, fourRow, matStage, cellText, matSides);

  /* 4. Theorems, numbers, limits */

  const proved = card('PROVED IN LEAN', 'sj-proved');
  const table = el('table', 'sj-table');
  const thead = el('thead');
  const headRow = el('tr');
  for (const name of ['THEOREM', 'STATEMENT', 'HYPOTHESES']) {
    const cellNode = el('th', '', name);
    cellNode.scope = 'col';
    headRow.append(cellNode);
  }
  thead.append(headRow);
  const tbody = el('tbody');
  const NONE = 'none';
  for (const [name, statement, hypotheses, plain] of [
    ['recoupling6j_eq_racah6j', 'recoupling6j a b c d e f = racah6j a b c d e f', NONE, 'The number defined by adding spins in two orders is the number given by Racah’s factorial formula.'],
    ['recouplingCoeff_eq_wigner6j', 'recouplingCoeff n₁ n₂ n₃ n n₁₂ n₂₃ = (−1)^((n₁+n₂+n₃+n)/2) · √((n₁₂+1)(n₂₃+1)) · wigner6j n₁ n₂ n₁₂ n₃ n n₂₃', NONE, 'The table that translates between two orders of adding is made of 6j symbols.'],
    ['wigner6j_eq_zero_of_not_tetAdmissible', 'wigner6j a b c d e f = 0', '¬ tetAdmissible a b c d e f', 'If one triangle cannot close, the symbol is zero.'],
    ['wigner6j_swap12, _swap23, _swap13, _cycle_cols, _flip12, _flip13, _flip23', '{a b c; d e f} is unchanged by permuting columns and by exchanging upper and lower entries in two columns', NONE, 'Turning or reflecting the tetrahedron does not change the value.'],
    ['wigner6j_orthogonality_left', 'Σ c ∈ clebschGordanRange a b, (c+1)(f+1) {a b c; d e f} {a b c; d e f′} = if f = f′ then 1 else 0', 'triangleAdmissible b d f, triangleAdmissible a f e', 'The columns of the table are perpendicular and have length one.'],
    ['wigner6j_orthogonality_right', 'Σ f ∈ clebschGordanRange b d, (c+1)(f+1) {a b c; d e f} {a b c′; d e f} = if c = c′ then 1 else 0', 'triangleAdmissible a b c, triangleAdmissible c d e', 'The rows of the table are perpendicular and have length one.'],
    ['wigner6j_sq_le_inv_dim', '(c+1)(f+1) {a b c; d e f}² ≤ 1', NONE, 'No entry of the table exceeds one.'],
    ['wigner6j_biedenharn_elliott', '{n₁₂ n₃ n₁₂₃; n₄ N n₃₄} {n₁ n₂ n₁₂; n₃₄ N n₂₃₄} = Σ n₂₃ ∈ clebschGordanRange n₂ n₃, (−1)^((n₁+n₂+n₃+n₄+n₁₂+n₃₄+n₁₂₃+n₂₃₄+N+n₂₃)/2) (n₂₃+1) {n₁ n₂ n₁₂; n₃ n₁₂₃ n₂₃} {n₁ n₂₃ n₁₂₃; n₄ N n₂₃₄} {n₂ n₃ n₂₃; n₄ n₂₃₄ n₃₄}', NONE, 'Both ways round the pentagon give the same number.'],
    ['wigner6j_biedenharn_elliott_dlmf', '{p q r; e a d} {p q r; f b c} = Σ x ∈ clebschGordanRange a b, (−1)^((a+b+c+d+e+f+p+q+r+x)/2) (x+1) {a b x; c d p} {c d x; e f q} {e f x; b a r}', NONE, 'The same identity in the form of the handbooks.'],
    ['wigner6j_zero_left', '{0 b b; d c c} = (−1)^((b+c+d)/2) √(1 / ((b+1)(c+1)))', 'triangleAdmissible b c d', 'A closed formula if one spin is zero.'],
    ['wigner6j_half_plus_minus', '{1 x x+1; w z+1 z} = (−1)^P √(H (P+1) / ((x+1)(x+2)(z+1)(z+2))), P = triPeri w (z+1) (x+1), H = triHalf (x+1) (z+1) w', 'triangleAdmissible w x z', 'A closed formula if one spin is 1/2.'],
    ['wigner6j_half_plus_plus', '{1 x x+1; w z z+1} = (−1)^P √(H K / ((x+1)(x+2)(z+1)(z+2))), P = triPeri w (z+1) x, H = triHalf w (x+1) z, K = triHalf w (z+1) x', 'triangleAdmissible w z (x+1), triangleAdmissible w x (z+1)', 'The second closed formula if one spin is 1/2.'],
    ['wigner6j_half_all_triplet, _half_all_singlet, _half_mixed, _spin1_all, _spin1_singlet, _spin1_quintet, _spin1_mixed', '1/6, −1/2, 1/2, 1/6, 1/3, 1/30, 1/6', NONE, 'Seven values, checked one by one.'],
  ]) {
    const line = el('tr');
    line.tabIndex = 0;
    tip(line, name.split(',')[0], `${statement}.${hypotheses === NONE ? '' : ` Hypotheses: ${hypotheses}.`}`, plain, 'PROVED IN LEAN');
    const head = el('th', '', name);
    head.scope = 'row';
    line.append(head, el('td', '', statement), el('td', '', hypotheses));
    tbody.append(line);
  }
  table.append(thead, tbody);
  const note = el('p', 'sj-note', 'wigner6j is defined as racah6j, Racah’s factorial formula. recoupling6j is defined from the Clebsch–Gordan recoupling of SU(2). Labels in this table are doubled spins n = 2j ∈ ℕ, so (c+1)(f+1) here is (2c+1)(2f+1) above. {a b c; d e f} abbreviates wigner6j a b c d e f. triangleAdmissible a b c: c ≤ a + b, a ≤ b + c, b ≤ a + c, a + b + c even. tetAdmissible: the triads (a b c), (a e f), (d b f), (d e c). triHalf x y z = (x + y − z)/2, triPeri x y z = (x + y + z)/2.');
  const axioms = el('p', 'sj-axioms', 'Axiom closure of every theorem above: [propext, Classical.choice, Quot.sound]');
  tip(axioms, 'AXIOMS', 'Output of #print axioms: the three standard axioms of Lean 4 with Mathlib, no sorryAx.', 'The proofs rest on nothing beyond the usual foundations of Lean.', 'PROVED IN LEAN');
  axioms.tabIndex = 0;
  const open = button('OPEN THE PROOF IN LEAN', () => onOpenSource?.(MODULE), 'sj-source');
  open.dataset.leanMod = MODULE;
  tip(open, 'OPEN THE PROOF', MODULE, 'Shows the Lean source of these theorems.');
  proved.append(table, note, axioms, row(open));

  const list = (items) => {
    const node = el('ul', 'sj-list');
    for (const item of items) node.append(el('li', '', item));
    return node;
  };
  const numerical = card('NUMERICAL ILLUSTRATION', 'sj-numerical');
  numerical.classList.add('is-numerical');
  numerical.append(list([
    'The exact values are Racah’s sum, evaluated in the browser with integers of up to 1280 bits and prime exponents. The program is not verified in Lean. Theorems state seven values, the value 0 for inadmissible spins, and closed formulas if one spin is 0 or 1/2.',
    'Decimals, bars, the matrix M, both products and all differences marked float are 64-bit floating point.',
    'The differences marked exact and the comparison over the symmetry orbit are integer computations for the spins shown. They agree with the theorems and prove nothing for other spins.',
    'Edge lengths j + 1/2, the volume V and the amber Ponzano–Regge curve are floating-point geometry. No theorem here relates them to the symbol.',
  ]));
  const limits = card('NOT COVERED', 'sj-limits');
  limits.append(list([
    'Ponzano–Regge asymptotics for large spins.',
    'Regge symmetries beyond the 24 tetrahedral ones.',
    'Racah’s back-coupling sum rule.',
    'q-deformed 6j symbols of U_q(su(2)).',
    'A separate definition of the Wigner 3j symbol. The Clebsch–Gordan entries are used directly.',
    'An abstract associator (V₁ ⊗ V₂) ⊗ V₃ ≃ V₁ ⊗ (V₂ ⊗ V₃) as a bundled isometry. The recoupling is proved for explicit unitary matrices.',
  ]));
  const pair = el('div', 'sj-pair');
  pair.append(numerical, limits);
  const sources = card('REFERENCES', 'sj-sources');
  const links = el('div', 'sj-row');
  for (const [name, href, about] of [
    ['RACAH 1942 ↗', 'https://doi.org/10.1103/PhysRev.62.438', 'Theory of Complex Spectra. II, Phys. Rev. 62, 438. The factorial formula.'],
    ['BIEDENHARN 1953 ↗', 'https://doi.org/10.1002/sapm1952311287', 'An Identity Satisfied by the Racah Coefficients, J. Math. Phys. 31, 287.'],
    ['ELLIOTT 1953 ↗', 'https://doi.org/10.1098/rspa.1953.0109', 'Theoretical Studies in Nuclear Structure V, Proc. R. Soc. A 218, 345.'],
    ['EDMONDS 1957 ↗', 'https://doi.org/10.1515/9781400884186', 'Angular Momentum in Quantum Mechanics, chapter 6. The conventions used here.'],
    ['VARSHALOVICH ET AL. 1988 ↗', 'https://doi.org/10.1142/0270', 'Quantum Theory of Angular Momentum, chapter 9.'],
    ['DLMF CHAPTER 34 ↗', 'https://dlmf.nist.gov/34', 'NIST Digital Library of Mathematical Functions, 3j, 6j, 9j symbols.'],
  ]) {
    const link = el('a', 'btn btn-xs', name);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener';
    tip(link, name.replace(' ↗', ''), about, 'Opens the publication in a new tab.');
    links.append(link);
  }
  sources.append(links);

  const root = el('div', 'sj-root');
  root.append(tet, pent, mat, proved, pair, sources);
  container.replaceChildren(root);

  /* Actions */

  function refresh(...parts) {
    for (const part of parts) dirty.add(part);
    if (frame || paused || !dirty.size) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const now = [...dirty];
      dirty.clear();
      if (now.includes('tet')) drawTet();
      if (now.includes('tet') || now.includes('turn')) drawSolid();
      if (now.includes('pent')) drawPentagon();
      if (now.includes('mat')) computeMatrix();
      if (now.includes('mat') || now.includes('cell')) drawMatrix();
    });
  }
  /** The index of the largest term of the theorem's sum, which is shown first. */
  function largestTerm() {
    u.set(nine);
    const sizes = Array.from({ length: kernel.pentagon(0, 0) }, (_, i) => Math.abs(f[9 + 7 * i]));
    return sizes.indexOf(Math.max(...sizes));
  }
  function chooseEdge(i, focus = false) {
    if (focus) tetSteps[i].value.focus({ preventScroll: true });
    if (edge === i) return;
    edge = i;
    refresh('tet');
  }
  function loadSix(labels) {
    six = [...labels];
    refresh('tet');
    tet.scrollIntoView({ block: 'start' });
  }

  let drag = null;
  solid.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch, moved: false };
  });
  solid.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      solid.setPointerCapture(event.pointerId);
      solid.classList.add('is-dragging');
    }
    yaw = drag.yaw + dx * 0.009;
    pitch = clamp(drag.pitch + dy * 0.009, -1.5, 1.5);
    refresh('turn');
  });
  const endDrag = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    solid.classList.remove('is-dragging');
  };
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) solid.addEventListener(name, endDrag);
  solid.addEventListener('pointerleave', (event) => {
    if (!drag?.moved) endDrag(event);
  });
  solid.addEventListener('keydown', (event) => {
    const by = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[event.key];
    if (!by || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    yaw += by[0];
    pitch = clamp(pitch + by[1], -1.5, 1.5);
    refresh('turn');
  });

  let scanLabels = [];
  scanPlot.addEventListener('click', (event) => {
    if (!scanLabels.length) return;
    const x = event.clientX - scanPlot.getBoundingClientRect().left;
    six[edge] = scanLabels.reduce((best, one) => (Math.abs(one.x - x) < Math.abs(best.x - x) ? one : best)).n;
    refresh('tet');
  });

  let bars = [];
  const chooseTerm = (i) => {
    const next = clamp(i, 0, bars.length - 1);
    if (next === term) return;
    term = next;
    refresh('pent');
  };
  sum.addEventListener('click', (event) => {
    const x = event.clientX - sum.getBoundingClientRect().left;
    if (bars.length) chooseTerm(bars.reduce((best, at, i) => (Math.abs(at - x) < Math.abs(bars[best] - x) ? i : best), 0));
  });
  sum.addEventListener('keydown', (event) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!by || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    chooseTerm(term + by);
  });

  heat.addEventListener('click', (event) => {
    const at = event.target.closest?.('[data-cell]')?.dataset.cell;
    if (!at) return;
    cell = at.split(' ').map(Number);
    refresh('cell');
  });
  heat.addEventListener('keydown', (event) => {
    const by = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
    if (!by || !matrix.n || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    cell = cell.map((x, i) => clamp(x + by[i], 0, matrix.n - 1));
    refresh('cell');
  });

  /* Drawing */

  const px = (x) => x.toFixed(1);

  function drawTet() {
    u.set(six);
    const mask = kernel.tetrahedron();
    const [number, square] = [f[0], f[1]];
    const [size, same] = [u[8], u[9]];
    const { closed: short, root: long } = exactText(kernelText());
    put(closed, `= ${short}`);
    put(decimal, `≈ ${signed(number, 8)}`);
    put(rootForm, `= ${long}`);
    put(call, `Lean: wigner6j ${six.join(' ')}`);
    rootForm.hidden = long === short || number === 0;
    decimal.hidden = number === 0;
    tetSteps.forEach((step, i) => {
      step.draw();
      step.node.classList.toggle('is-selected', i === edge);
    });
    const least = Math.min(...six);
    const formula = least === 0 ? 'wigner6j_zero_left' : least === 1 ? 'wigner6j_half_plus_minus or wigner6j_half_plus_plus' : '';
    const known = PROVED_VALUES.find(([, spins]) => spins.every((n, i) => n === six[i]));
    status.className = `sj-status ${known || mask !== 15 ? 'is-proved' : 'is-computed'}`;
    put(status, mask !== 15
      ? 'PROVED: wigner6j_eq_zero_of_not_tetAdmissible'
      : known
        ? `PROVED: wigner6j_${known[0]}`
        : `COMPUTED in exact integers. ${formula ? `A closed formula is proved: ${formula}, up to a symmetry.` : 'No theorem states this value.'} (2c+1)(2f+1){}² = ${signed(square, 6)}, proved ≤ 1.`);
    TRIADS.forEach((names, i) => {
      const [x, y, z] = names.map((name) => six[EDGES.indexOf(name)]);
      const fine = Boolean(mask & (1 << i));
      triadCells[i].node.classList.toggle('is-bad', !fine);
      const largest = names[[x, y, z].indexOf(Math.max(x, y, z))];
      put(triadCells[i].verdict, fine ? 'admissible' : (x + y + z) % 2 ? 'half-integer sum' : `${largest} too large`);
      facePaths[i].classList.toggle('is-bad', !fine);
    });
    put(orbit, same ? `${size} ${size === 1 ? 'labeling' : 'labelings'}, one value` : 'VALUES DIFFER');
    drawScan();
  }

  function drawSolid() {
    const [w, h] = [solid.clientWidth, solid.clientHeight];
    if (!w || !h) return;
    solid.setAttribute('viewBox', `0 0 ${w} ${h}`);
    u.set(six);
    const flags = kernel.view(yaw, pitch);
    const note = flags & 1 ? [`edge lengths j + 1/2, V = ${f[12].toFixed(f[12] < 1 ? 3 : 1)}`, ''] : w < 460 ? ['no Euclidean tetrahedron', 'with lengths j + 1/2, drawn regular'] : ['no Euclidean tetrahedron with lengths j + 1/2, drawn regular', ''];
    shapeNote.forEach((line, i) => put(line, note[i]));
    const top = note[1] ? 40 : 24; // the figure starts below the note
    const unit = Math.min(w / 2, (h - top - 4) / 2) * 0.95;
    const points = [0, 1, 2, 3].map((i) => ({ x: w / 2 + unit * f[3 * i], y: (h + top - 2) / 2 - unit * f[3 * i + 1] }));
    const place = (i) => `${px(points[i].x)} ${px(points[i].y)}`;
    FACES.forEach((corners, i) => {
      facePaths[i].setAttribute('d', `M${corners.map(place).join('L')}Z`);
      facePaths[i].classList.toggle('is-away', Boolean(flags & (1 << (7 + i))));
    });
    const words = EDGES.map((name, i) => `${name} = ${spin(six[i])}`);
    const spots = placeTags(EDGE_ENDS.map((ends) => ends.map((i) => points[i])), words.map((word) => 8 * word.length + 6), points, [w, h, top]);
    EDGE_ENDS.forEach(([p, q], i) => {
      const line = `M${place(p)}L${place(q)}`;
      for (const node of edgeLines[i].childNodes) node.setAttribute('d', line);
      edgeLines[i].classList.toggle('is-behind', Boolean(flags & (1 << (1 + i))));
      edgeLines[i].classList.toggle('is-selected', i === edge);
      const [box, label] = edgeTags[i].childNodes;
      edgeTags[i].classList.toggle('is-selected', i === edge);
      edgeTags[i].setAttribute('transform', `translate(${px(spots[i].x)} ${px(spots[i].y)})`);
      put(label, words[i]);
      box.setAttribute('x', -spots[i].broad / 2);
      box.setAttribute('width', spots[i].broad);
    });
    leads.setAttribute('d', spots.map(({ x, y, from }) => `M${px(from.x)} ${px(from.y)}L${px(x)} ${px(y)}`).join(''));
    points.forEach(({ x, y }, i) => {
      vertexDots[i].setAttribute('cx', px(x));
      vertexDots[i].setAttribute('cy', px(y));
    });
  }

  function drawScan() {
    const [w, h] = [scanPlot.clientWidth, scanPlot.clientHeight];
    if (!w || !h) return;
    scanPlot.setAttribute('viewBox', `0 0 ${w} ${h}`);
    u.set(six);
    const count = kernel.scan(edge);
    const name = EDGES[edge];
    put(scanTitle, `{a b c; d e f} AS A FUNCTION OF ${name}`);
    scanLabels = [];
    if (!count) {
      scanPlot.replaceChildren(svg('text', { class: 'sj-axis', x: w / 2, y: h / 2, 'text-anchor': 'middle' }, `No admissible value of ${name} for the other five spins`));
      return;
    }
    const labels = [...u.subarray(16, 16 + count)];
    const values = labels.map((_, i) => f[2 * i]);
    const top = Math.max(...values.map(Math.abs), 1e-12) * 1.15;
    const [x0, x1, y0, y1] = [58, w - 14, 10, h - 22];
    const xAt = (n) => (count === 1 ? (x0 + x1) / 2 : x0 + 12 + ((n - labels[0]) / (labels.at(-1) - labels[0])) * (x1 - x0 - 24));
    const yAt = (value) => y0 + ((top - clamp(value, -1.2 * top, 1.2 * top)) / (2 * top)) * (y1 - y0);
    const zero = yAt(0);
    const parts = [
      svg('path', { class: 'sj-rule', d: `M${x0} ${px(zero)}H${x1}` }),
      svg('text', { class: 'sj-axis', x: x0 - 6, y: px(yAt(top / 1.15) + 4), 'text-anchor': 'end' }, signed(top / 1.15, 3)),
      svg('text', { class: 'sj-axis', x: x0 - 6, y: px(zero + 4), 'text-anchor': 'end' }, '0'),
      svg('text', { class: 'sj-axis', x: x0 - 6, y: px(yAt(-top / 1.15) + 4), 'text-anchor': 'end' }, signed(-top / 1.15, 3)),
    ];
    let curve = '';
    let pen = 'M';
    if (count > 1) {
      for (let i = 0; i <= 240; i++) {
        const value = f[256 + i];
        if (!Number.isFinite(value) || Math.abs(value) > 1.2 * top) {
          pen = 'M';
          continue;
        }
        curve += `${pen}${px(xAt(labels[0] + ((labels.at(-1) - labels[0]) * i) / 240))} ${px(yAt(value))}`;
        pen = 'L';
      }
    }
    const every = Math.ceil(count / Math.max(1, Math.floor((x1 - x0) / 34)));
    labels.forEach((n, i) => {
      const x = xAt(n);
      scanLabels.push({ n, x });
      const now = n === six[edge];
      parts.push(svg('path', { class: `sj-bar${now ? ' is-selected' : ''}`, d: `M${px(x)} ${px(zero)}V${px(yAt(values[i]))}` }));
      parts.push(svg('circle', { class: `sj-dot${now ? ' is-selected' : ''}`, cx: px(x), cy: px(yAt(values[i])), r: now ? 4 : 2.5 }));
      const crowded = !now && labels.includes(six[edge]) && Math.abs(x - xAt(six[edge])) < 34;
      if ((i % every === 0 && !crowded) || now) parts.push(svg('text', { class: `sj-axis${now ? ' is-selected' : ''}`, x: px(x), y: h - 6, 'text-anchor': 'middle' }, spin(n)));
    });
    parts.push(svg('path', { class: 'sj-estimate', d: curve || 'M0 0' }));
    scanPlot.replaceChildren(...parts);
    scanPlot.setAttribute('aria-label', `6j symbol for ${name} from ${spin(labels[0])} to ${spin(labels.at(-1))}`);
  }

  /** One coupling tree: leaves on top, the total spin below. */
  function treeNodes(tree, [cx, cy], labels, half) {
    const group = svg('g', { transform: `translate(${cx} ${cy})` });
    const gapX = (2 * half) / 3;
    let leaf = 0;
    const lines = [];
    const texts = [];
    const tag = (id, x, y, anchor) => texts.push(svg('text', { class: id === X ? 'sj-tree-x' : id < 4 || id === 8 ? 'sj-tree-outer' : 'sj-tree-inner', x: px(x), y: px(y), 'text-anchor': anchor }, labels[id]));
    const walk = (node) => {
      if (!Array.isArray(node)) {
        const x = -half + gapX * leaf++;
        tag(node, x, -32, 'middle');
        return { x, y: -27, id: node };
      }
      const [a, b] = [walk(node[0]), walk(node[1])];
      const y = node[2] === 8 ? 20 : Math.max(a.y, b.y) + 15;
      const x = (a.x + b.x) / 2;
      lines.push(svg('path', { class: 'sj-tree', d: `M${px(a.x)} ${a.y}L${px(x)} ${y}L${px(b.x)} ${b.y}` }));
      if (node[2] === 8) {
        lines.push(svg('path', { class: 'sj-tree', d: `M${px(x)} ${y}V30` }));
        tag(8, x, 42, 'middle');
      } else {
        lines.push(svg('circle', { class: node[2] === X ? 'sj-node sj-node-x' : 'sj-node', cx: px(x), cy: y, r: 2 }));
        const outward = x < 0 || (node[2] === X && node === tree[1][0]) ? -1 : 1;
        tag(node[2], x + outward * 7, y + 9, outward < 0 ? 'end' : 'start');
      }
      return { x, y, id: node[2] };
    };
    walk(tree);
    group.append(...lines, ...texts);
    return group;
  }

  /** A 6j symbol in its usual two rows, with its value below. */
  function symbolNodes(labels, value, [cx, cy], kind) {
    const group = svg('g', { transform: `translate(${cx} ${cy})`, class: `sj-move ${kind}` });
    for (const x of [-46, 46]) group.append(svg('path', { class: 'sj-brace', d: x < 0 ? 'M-40 -24Q-45 -24 -45 -18V-13Q-45 -8 -49 -8Q-45 -8 -45 -3V2Q-45 8 -40 8' : 'M40 -24Q45 -24 45 -18V-13Q45 -8 49 -8Q45 -8 45 -3V2Q45 8 40 8' }));
    labels.forEach((n, i) => group.append(svg('text', { class: 'sj-sym', x: -26 + 26 * (i % 3), y: i < 3 ? -11 : 5, 'text-anchor': 'middle' }, spin(n))));
    group.append(svg('text', { class: 'sj-sym-value', y: 23, 'text-anchor': 'middle' }, signed(value, 5)));
    return group;
  }

  function drawPentagon() {
    u.set(nine);
    let count = kernel.pentagon(change, term);
    if (term >= count) {
      term = count - 1;
      u.set(nine);
      count = kernel.pentagon(change, term);
    }
    const terms = Array.from({ length: count }, (_, i) => [...f.subarray(8 + 7 * i, 15 + 7 * i)]);
    const [leftValue, , , total, difference] = f;
    const factors = [f[1], f[2]];
    const exact = Boolean(u[10]);
    const now = terms[term];
    nineSteps.forEach((step) => step.draw());

    // The five trees
    const narrow = loop.clientWidth > 0 && loop.clientWidth < 520;
    const plan = narrow ? NARROW : WIDE;
    loop.setAttribute('viewBox', `0 0 ${plan.w} ${plan.h}`);
    loop.classList.toggle('is-narrow', narrow);
    const all = [...nine, now[0]];
    const names = all.map(spin);
    const parts = [];
    const half = narrow ? 37 : 42;
    for (const { from, to, left: upper } of MOVES) {
      const [[ax, ay], [bx, by]] = [plan.trees[from], plan.trees[to]];
      const length = Math.hypot(bx - ax, by - ay);
      const cut = (x, y) => Math.min((half + 14) / Math.max(1e-6, Math.abs(x)), 52 / Math.max(1e-6, Math.abs(y)));
      const [dx, dy] = [(bx - ax) / length, (by - ay) / length];
      const s = cut(dx, dy);
      const flat = from === 3 && to === 4;
      parts.push(svg('path', { class: `sj-link ${upper ? 'is-left' : 'is-right'}`, d: flat ? `M${px(ax + half + 14)} ${ay + 44}H${px(bx - half - 14)}` : `M${px(ax + s * dx)} ${px(ay + s * dy)}L${px(bx - s * dx)} ${px(by - s * dy)}` }));
    }
    for (const { at, tree } of TREES) parts.push(treeNodes(tree, plan.trees[at], names, half));
    MOVES.forEach(({ six: ids, left: upper, term: at }, i) => {
      const labels = ids.map((id) => all[id]);
      const node = symbolNodes(labels, upper ? factors[upper - 1] : now[at], plan.moves[i], upper ? 'is-left' : 'is-right');
      tip(node, `{${ids.slice(0, 3).map((id) => NINE[id] ?? 'j₂₃').join(' ')}; ${ids.slice(3).map((id) => NINE[id] ?? 'j₂₃').join(' ')}}`, `6j symbol of this reassociation, ${upper ? 'a factor of the left side' : `for the selected term j₂₃ = ${spin(now[0])}`}. A click loads it into the tetrahedron.`, 'The weight of this change of order. Click to see it as a tetrahedron.');
      node.addEventListener('click', () => loadSix(labels));
      parts.push(node);
    });
    loop.replaceChildren(...parts);

    // The running sum
    const [w, h] = [sum.clientWidth, sum.clientHeight];
    bars = [];
    if (w && h) {
      sum.setAttribute('viewBox', `0 0 ${w} ${h}`);
      const reach = [0, leftValue, ...terms.map((one) => one[2])];
      let [low, high] = [Math.min(...reach), Math.max(...reach)];
      if (high - low < 1e-300) [low, high] = [-1, 1];
      const pad = (high - low) * 0.1;
      [low, high] = [low - pad, high + pad];
      const [x0, x1, y0, y1] = [66, w - 12, 8, h - 34];
      const yAt = (value) => y0 + ((high - value) / (high - low)) * (y1 - y0);
      const wide = (x1 - x0) / count;
      const nodes = [
        svg('path', { class: 'sj-rule', d: `M${x0} ${px(yAt(0))}H${x1}` }),
        svg('text', { class: 'sj-axis', x: x0 - 6, y: px(yAt(0) + 4), 'text-anchor': 'end' }, '0'),
        svg('text', { class: 'sj-axis', x: (x0 + x1) / 2, y: h - 4, 'text-anchor': 'middle' }, 'j₂₃'),
      ];
      if (leftValue !== 0) {
        const y = yAt(leftValue);
        if (Math.abs(y - yAt(0)) > 14) nodes.push(svg('text', { class: 'sj-axis is-target', x: x0 - 6, y: px(y + 4), 'text-anchor': 'end' }, signed(leftValue, 4)));
      }
      const every = Math.ceil(count / Math.max(1, Math.floor((x1 - x0) / 34)));
      let before = 0;
      terms.forEach(([x, amount, partial], i) => {
        const [a, b] = [yAt(before), yAt(partial)];
        const middle = x0 + wide * (i + 0.5);
        const broad = Math.min(wide * 0.62, 34);
        bars.push(middle);
        nodes.push(svg('rect', { class: `sj-term-bar ${amount < 0 ? 'is-minus' : 'is-plus'}${i === term ? ' is-selected' : ''}`, x: px(middle - broad / 2), y: px(Math.min(a, b)), width: px(broad), height: px(Math.max(1, Math.abs(a - b))) }));
        if (i + 1 < count) nodes.push(svg('path', { class: 'sj-carry', d: `M${px(middle + broad / 2)} ${px(b)}H${px(middle + wide - broad / 2)}` }));
        if ((i % every === 0 && Math.abs(i - term) * wide >= 34) || i === term) nodes.push(svg('text', { class: `sj-axis${i === term ? ' is-selected' : ''}`, x: px(middle), y: h - 19, 'text-anchor': 'middle' }, spin(x)));
        before = partial;
      });
      nodes.push(svg('path', { class: 'sj-target', d: `M${x0} ${px(yAt(leftValue))}H${x1}` }));
      if (!exact) nodes.push(svg('path', { class: 'sj-miss', d: `M${px(x1 - 3)} ${px(yAt(leftValue))}V${px(yAt(total))}M${px(x1 - 8)} ${px(yAt(total))}H${px(x1 + 2)}` }));
      sum.replaceChildren(...nodes);
    }
    sum.setAttribute('aria-valuemin', terms[0][0] / 2);
    sum.setAttribute('aria-valuemax', terms.at(-1)[0] / 2);
    sum.setAttribute('aria-valuenow', now[0] / 2);
    const phase = change === 1 ? '1' : now[6] < 0 ? '−1' : '+1';
    put(termText, `j₂₃ = ${spin(now[0])}: ${change === 2 ? '(−1) · ' : ''}(${phase}) · ${now[0] + 1} · (${signed(now[3], 5)}) · (${signed(now[4], 5)}) · (${signed(now[5], 5)}) = ${signed(now[1], 6)}`);
    put(leftSide, signed(leftValue, 8));
    put(rightSide, signed(total, 8));
    put(gap, small(difference));
    put(exactGap, exact ? '0' : '≠ 0');
    for (const node of [gap, exactGap]) node.parentNode.classList.toggle('is-bad', !exact);
    verdict.className = `sj-status ${change ? 'is-altered' : 'is-proved'}`;
    put(verdict, change
      ? `ALTERED SUM, not the theorem. ${exact ? 'For these spins it still equals the left side.' : 'It misses the left side.'}`
      : 'PROVED: wigner6j_biedenharn_elliott, for all nine spins. The numbers above are a check in the browser.');
    for (const [node, on] of [[phaseButton, change === 1], [flipButton, change === 2]]) {
      node.setAttribute('aria-pressed', on);
      node.classList.toggle('active', on);
    }
  }

  function computeMatrix() {
    fourSteps.forEach((step) => step.draw());
    u.set(four);
    const n = kernel.matrix();
    Object.assign(matrix, {
      n,
      c: [...u.subarray(16, 16 + n)],
      f: [...u.subarray(64, 64 + n)],
      m: [...f.subarray(8, 8 + n * n)],
      g: [...f.subarray(1024, 1024 + n * n)],
    });
    cell = cell.map((x) => clamp(x, 0, Math.max(0, n - 1)));
    put(rowGap, n ? small(f[0]) : 'none');
    put(colGap, n ? small(f[1]) : 'none');
    put(exactMat, n ? (u[10] ? `yes, ${n} × ${n}` : 'NO') : 'none');
    put(bound, n ? `${f[2].toFixed(6)} ≤ 1` : 'none');
    loadCell.disabled = !n;
    drawHeat(gram, matrix.g, matrix.c, matrix.c);
    drawHeat(heat, matrix.m, matrix.c, matrix.f);
  }

  function drawHeat(node, values, rows, cols) {
    const w = node.clientWidth;
    const h = node.clientHeight;
    if (!w || !h) return;
    node.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const n = rows.length;
    if (!n) {
      node.replaceChildren(svg('text', { class: 'sj-axis', x: w / 2, y: h / 2, 'text-anchor': 'middle' }, 'No admissible intermediate spin'));
      return;
    }
    const step = Math.min((w - 48) / n, (h - 34) / n);
    const [x0, y0] = [(w - step * n) / 2 + 14, 24];
    const parts = [];
    const every = Math.ceil(24 / step);
    rows.forEach((r, i) => {
      if (i % every === 0) {
        parts.push(svg('text', { class: 'sj-axis', x: px(x0 - 7), y: px(y0 + step * (i + 0.5) + 4), 'text-anchor': 'end' }, spin(r)));
        parts.push(svg('text', { class: 'sj-axis', x: px(x0 + step * (i + 0.5)), y: y0 - 8, 'text-anchor': 'middle' }, spin(cols[i])));
      }
      cols.forEach((_, j) => {
        const value = values[i * n + j];
        const box = { x: px(x0 + step * j), y: px(y0 + step * i), width: px(step), height: px(step) };
        parts.push(svg('rect', { ...box, class: `sj-cell ${value < 0 ? 'is-minus' : 'is-plus'}`, 'fill-opacity': Math.min(1, Math.sqrt(Math.abs(value))).toFixed(3), 'data-cell': `${i} ${j}` }));
        if (step >= 40) parts.push(svg('text', { class: `sj-cell-text${Math.abs(value) > 0.4 ? ' is-dark' : ''}`, x: px(x0 + step * (j + 0.5)), y: px(y0 + step * (i + 0.5) + 4), 'text-anchor': 'middle' }, Math.abs(value) < 5e-3 ? '0' : value.toFixed(2).replace('-', '−')));
      });
    });
    node.replaceChildren(...parts);
    Object.assign(node, { sjPlan: { step, x0, y0 } });
  }

  const marker = svg('rect', { class: 'sj-marker' });
  function drawMatrix() {
    const plan = heat.sjPlan;
    if (!matrix.n || !plan) {
      marker.remove();
      put(cellText, 'For these four spins the matrix is empty.');
      return;
    }
    const [i, j] = cell;
    for (const [name, value] of Object.entries({ x: px(plan.x0 + plan.step * j), y: px(plan.y0 + plan.step * i), width: px(plan.step), height: px(plan.step) })) marker.setAttribute(name, value);
    if (marker.parentNode !== heat || heat.lastChild !== marker) heat.append(marker);
    u.set([four[0], four[1], matrix.c[i], four[2], four[3], matrix.f[j]]);
    kernel.tetrahedron();
    put(cellText, `Entry c = ${spin(matrix.c[i])}, f = ${spin(matrix.f[j])}: M = ${signed(matrix.m[i * matrix.n + j], 6)}, {a b c; d e f} = ${exactText(kernelText()).closed}, (2c+1)(2f+1){}² = ${signed(f[1], 6)} ≤ 1`);
  }

  const watcher = new ResizeObserver(() => refresh('tet', 'pent', 'mat'));
  for (const node of [solid, loop, heat]) watcher.observe(node);
  term = largestTerm();
  refresh('tet', 'pent', 'mat');

  return {
    setPaused(next) {
      paused = Boolean(next);
      if (paused && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
        refresh(); // stays marked as not drawn
        for (const part of ['tet', 'pent', 'mat']) dirty.add(part);
      } else if (!paused) refresh();
    },
  };
}
