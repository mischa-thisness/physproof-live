// #lab/posets: labelled partial orders, their code (linear extension, cover graph), the two-layer family, and exact
// counts. All arithmetic runs in lab_posets.wasm. The page draws only while something changes.

const VERSION = new URL(import.meta.url).search;
const assetUrl = (path) => `${path}${VERSION}`;

const MODULE = 'PhysProof.Foundations.Pregeometry.KleitmanRothschildAsymptotics';
const MODULE_ORDERS = 'PhysProof.Foundations.Pregeometry.PartialOrderCount';
const MODULE_GRAPHS = 'PhysProof.Foundations.Pregeometry.TriangleFreeGraphCount';
const FIRST = [[0, 2], [0, 3], [1, 3], [1, 4], [2, 5], [3, 5], [3, 6], [4, 6]];
const MAX_N = 8;
const MAX_DRAW = 7; // P_7 orders are walked through for a draw; P_8 would be too many
const CHART_N = 18;
const TWEEN_MS = 240;
const SLICE_MS = 9;
const SMALL = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const LOW = '₀₁₂₃₄₅₆₇₈₉';
const power = (value) => [...String(value)].map((digit) => SMALL[digit]).join('');
const index = (value) => [...String(value)].map((digit) => LOW[digit]).join('');

const THEOREMS = [
  ['kleitman_rothschild_leading_order', 'log₂ Pₙ₊₁ / (n+1)² → 1/4 as n → ∞', 'none', 'The shift by one keeps n = 0 out of the denominator.', 'The logarithm of the number of orders, divided by n², gets as close to 1/4 as you like once n is large enough.'],
  ['kleitman_rothschild_isLittleO', 'log₂ Pₙ − n²/4 = o(n²)', 'none', 'The same limit as an Asymptotics.IsLittleO statement along atTop, for the unshifted sequence.', 'The error may grow, but more slowly than n².'],
  ['kleitman_rothschild_eventually_sandwiched', '∃ N₀, ∀ n ≥ N₀: (1/4 − ε)·n² ≤ log₂ Pₙ ≤ (1/4 + ε)·n²', '0 < ε', 'N₀(ε) comes from the bound in Szemerédi’s regularity lemma, which is a tower of exponentials.', 'Pick any tolerance. From some size on, the count stays inside it. That size is guaranteed to exist but is astronomically large in this proof.'],
  ['kleitman_rothschild_logb_lower_bound', '(n² − 1)/4 ≤ log₂ Pₙ', 'none, every n', 'From 2^⌊n²/4⌋ ≤ Pₙ and ⌊n²/4⌋ ≥ (n² − 1)/4.', 'This bound holds for every size, small ones included.'],
  ['kleitman_rothschild_card_lower_bound', '2 ^ ((n / 2) · ((n + 1) / 2)) ≤ Pₙ, division in ℕ', 'none, every n', 'Injection of bit matrices Fin ⌊n/2⌋ → Fin ⌈n/2⌉ → Bool into partial orders (bipartite_causet_family_injective).', 'Split the elements into two layers. Each pair across them can be related or not, freely.'],
  ['partialOrderCount_le_factorial_mul_triangleFreeCount', 'Pₙ ≤ n! · Tₙ', 'none, every n', 'P ↦ (linear extension, hasseGraph P) is injective into Perm (Fin n) × triangle-free graphs.', 'Each order can be written as a ranking plus a graph without triangles, and read back without loss.'],
  ['exists_linear_extension', '∃ e : α ≃ Fin k, ∀ x y, x < y → e x < e y', 'Fintype α, card α = k', 'By induction on k: remove a minimal element. The proof of the bound picks one by Classical.choose; the page takes the smallest free label.', 'Any finite order can be written in a row so that smaller elements come earlier.'],
  ['hasseGraph_cliqueFree_three', '(hasseGraph P).CliqueFree 3', 'P : PartialOrder (Fin n)', 'In a triangle u < v < w the edge u–w would not be a cover, since v lies between.', 'Three lines of a Hasse diagram never form a triangle.'],
  ['le_iff_reflTransGen_isCover', 'x ≤ y ↔ ReflTransGen (isCover P) x y', 'P : PartialOrder (Fin n)', 'The order is the reflexive-transitive closure of its cover relation.', 'The lines of the diagram determine all relations: follow them upwards.'],
  ['partialOrderCount_zero, _one, _two, _three', 'P₀ = 1, P₁ = 1, P₂ = 3, P₃ = 19', 'none', 'Only these four values are checked in Lean. All larger counts on this page come from the browser or from OEIS.', 'Lean has verified the first four counts. The rest are computed here without proof.'],
  ['triangleFreeCount_ge_pow_quarter', '2 ^ (n² / 4) ≤ Tₙ, division in ℕ', 'none, every n', 'All subgraphs of the Turán graph T(n, 2) are triangle-free.', 'A graph between two groups has no triangle, whichever of its lines you keep.'],
  ['triangleFreeCount_le_regularity', 'Tₙ ≤ (M+1)·(M+1)ⁿ·2^(M²)·2^((n+M)²/4) · Σ_{k ≤ floor(εn²)} C(C(n,2), k), (n+M)²/4 in ℕ', '0 < ε ≤ 1/4, ceil(4/ε) ≤ n, M = SzemerediRegularity.bound (ε/8) (ceil(4/ε))', 'Regularity lemma, triangle counting lemma and Mantel’s theorem.', 'An explicit but gigantic bound on the number of graphs without triangles.'],
  ['erdos_kleitman_rothschild_leading_order', 'log₂ Tₙ₊₁ / (n+1)² → 1/4 as n → ∞', 'none', 'Leading order of the count of labelled triangle-free graphs.', 'Graphs without triangles grow in number at the same leading rate as partial orders.'],
];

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
function tip(node, title, tag, technical, plain) {
  node.dataset.tip = `${technical}\x1e${plain}`;
  node.dataset.tipTitle = title;
  node.dataset.tipTag = tag;
  return node;
}
function put(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
function set(node, attributes) {
  for (const [name, value] of Object.entries(attributes)) {
    const text = String(value);
    if (node.getAttribute(name) !== text) node.setAttribute(name, text);
  }
}
const f1 = (value) => value.toFixed(1);

function addStylesheet() {
  if (document.getElementById('lab-posets-css-link')) return;
  const link = el('link');
  link.id = 'lab-posets-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_posets.css');
  document.head.append(link);
}

export async function mountLabPanel(container, { onOpenSource } = {}) {
  addStylesheet();
  const response = await fetch(assetUrl('/lab_posets.wasm'));
  if (!response.ok) throw new Error(`lab_posets.wasm: HTTP ${response.status}`);
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
  const w = instance.exports;
  const out = (count, from = 0) => [...new Uint32Array(w.memory.buffer, w.out_ptr() + 4 * from, count)];
  const decoder = new TextDecoder();
  const decimal = (kind, n) => decoder.decode(new Uint8Array(w.memory.buffer, w.text_ptr(), w.decimal(kind, n)));
  w.seed(...crypto.getRandomValues(new Uint32Array(2)));

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  let frame = 0;
  let timer = 0;
  let n = 7;
  let layers = false;
  let kept = null; // the edited order, while the two-layer family is shown
  let step = 4;
  let byRow = false;
  let picked = -1;
  let near = -1; // element under the pointer or with the focus
  let drag = null;
  let cell = { x: 0, y: 1 };
  let chartN = 9;
  let places = []; // where each element is drawn, in slots and levels
  let from = [];
  let goal = [];
  const resized = new Set(); // pictures whose size has changed since they were drawn
  let started = 0;
  let queue = [];
  let countMs = 0;
  let tally = null;

  const button = (label, action, tipParts, id = '') => {
    const node = el('button', 'btn btn-xs', label);
    node.type = 'button';
    if (id) node.id = id;
    node.addEventListener('click', action);
    return tip(node, ...tipParts);
  };
  const card = (title, className = '') => {
    const section = el('section', `pn po-card ${className}`.trim());
    section.append(el('h3', 'po-title', title));
    return section;
  };
  const row = (...nodes) => {
    const node = el('div', 'po-row');
    node.append(...nodes);
    return node;
  };
  const press = (node, on) => {
    set(node, { 'aria-pressed': on });
    node.classList.toggle('active', on);
  };

  /* ---------------------------------------------------------------- order, code, matrix */

  const main = card('LABELLED PARTIAL ORDERS: log₂ Pₙ = n²/4 + o(n²)', 'po-main');
  const chain = el('div', 'po-chain');
  chain.id = 'po-chain';
  const chainParts = ['po-low', 'po-count', 'po-high'].map((id) => {
    const node = el('span', 'po-chain-part');
    node.id = id;
    node.tabIndex = 0;
    return node;
  });
  chain.append(chainParts[0], el('span', 'po-le', '≤'), chainParts[1], el('span', 'po-le', '≤'), chainParts[2]);
  tip(chainParts[0], 'Lower bound', 'PROVED', 'kleitman_rothschild_card_lower_bound: 2^(⌊n/2⌋·⌈n/2⌉) ≤ Pₙ for every n.', 'The size of the two-layer family. Each member is a different order, so there are at least this many.');
  tip(chainParts[1], 'Pₙ', 'EXACT INTEGER, BROWSER', 'Number of partial orders on n labelled elements (OEIS A001035). In Lean only P₀ to P₃ are checked.', 'How many different ways there are to say which of n named things comes before which.');
  tip(chainParts[2], 'Upper bound', 'INEQUALITY PROVED', 'partialOrderCount_le_factorial_mul_triangleFreeCount: Pₙ ≤ n!·Tₙ. The number Tₙ itself is counted in the browser (OEIS A213434).', 'The number of possible codes: rankings times triangle-free graphs. Every order has its own code, so there cannot be more orders.');

  const modeEdit = button('ANY ORDER', () => setLayers(false), ['Any order', 'EDITOR', 'Editor for all strict partial orders on Fin n. Transitive closure is applied at once.', 'Draw any order you like. Whatever follows from your lines is added for you.'], 'po-mode-any');
  const modeLayers = button('TWO LAYERS', () => setLayers(true), ['Two layers', 'LOWER BOUND', 'The family of the lower bound: x < y only for x < ⌊n/2⌋ ≤ y, given by the bit u·⌈n/2⌉ + v of an index, as in finToBipartiteMatrix.', 'Only lines from the lower to the upper row are allowed. Each can be switched on or off freely, and nothing else ever follows.'], 'po-mode-layers');
  const fewer = button('−', () => setSize(n - 1), ['Fewer elements', 'n', 'Decreases n and starts from the antichain, or from index 0 in the two-layer family.', 'Take one element away and start again.'], 'po-fewer');
  const more = button('+', () => setSize(n + 1), ['More elements', 'n', 'Increases n, up to 8.', 'Add one element and start again.'], 'po-more');
  fewer.setAttribute('aria-label', 'One element fewer');
  more.setAttribute('aria-label', 'One element more');
  const sizeText = tip(el('output', 'po-n'), 'n', 'SIZE', 'Number of labelled elements 0, …, n − 1, the type Fin n.', 'How many things are being ordered.');
  sizeText.id = 'po-n';
  sizeText.tabIndex = 0;
  const preset = (kind, label, technical, plain) => button(label, () => {
    w.preset(kind);
    after(`${label}: ${w.pairs()} pairs, ${w.cover_count()} covers.`);
  }, [label, 'EXAMPLE', technical, plain], `po-preset-${kind}`);
  const randomButton = button('RANDOM', drawOne, ['Uniformly random order', 'EXACT SAMPLING', 'Draws a rank uniformly from 0, …, Pₙ − 1 by rejection from 64 random bits and takes the order with this rank in the enumeration. For n ≤ 7.', 'Each of the possible orders is equally likely. Eight elements would take too long to walk through.'], 'po-random');
  const editTools = row(
    preset(0, 'CLEAR', 'The antichain: no two elements are related.', 'Remove every relation.'),
    preset(1, 'CHAIN', 'The total order 0 < 1 < … < n − 1. Its only linear extension is itself.', 'Everything in one row.'),
    preset(2, 'SUBSETS', 'x ≤ y if the binary digits of x are among those of y. For n = 8 this is the Boolean lattice of a three-element set.', 'Read each label as a set of up to three things. Smaller means contained.'),
    preset(3, 'DIVISORS', 'x ≤ y if x + 1 divides y + 1.', 'Read each label plus one as a number. Smaller means that it divides the other.'),
    preset(4, 'THREE LAYERS', 'Layers of ⌈n/4⌉, the rest, and ⌈n/4⌉ elements with every relation between them. The 1975 theorem on typical orders is about random relations between such layers and is not proved here.', 'The shape that very large orders almost always have, here with all relations present.'),
    randomButton,
  );
  const moveIndex = (by) => () => {
    const count = 2 ** w.layer_bits();
    w.layer_set((w.layer_index() + by + count) % count);
    after(`Index ${w.layer_index()}.`);
  };
  const layerTools = row(
    button('INDEX − 1', moveIndex(-1), ['Previous index', 'TWO LAYERS', 'Subtracts 1 from the index in Fin (2^(⌊n/2⌋·⌈n/2⌉)).', 'Go to the order before this one in the list.'], 'po-previous'),
    button('INDEX + 1', moveIndex(1), ['Next index', 'TWO LAYERS', 'Adds 1 to the index in Fin (2^(⌊n/2⌋·⌈n/2⌉)). Each step gives another order (bipartite_causet_family_injective).', 'Go to the next order in the list. No two are the same.'], 'po-next'),
    button('ALL OFF', () => { w.layer_set(0); after('Index 0, the antichain.'); }, ['Index 0', 'TWO LAYERS', 'All bits 0: the antichain.', 'No relations.']),
    button('ALL ON', () => { w.layer_set(2 ** w.layer_bits() - 1); after('All bits 1.'); }, ['Last index', 'TWO LAYERS', 'All bits 1: the complete two-layer order.', 'Every element below lies under every element above.']),
    button('RANDOM BITS', () => { w.layer_set(crypto.getRandomValues(new Uint32Array(1))[0] >>> (32 - w.layer_bits())); after(`Index ${w.layer_index()}.`); }, ['Random bits', 'TWO LAYERS', 'Uniform index in the family.', 'A coin toss for every line.'], 'po-random-bits'),
  );
  const tools = el('div', 'po-tools');
  const modes = row(modeEdit, modeLayers);
  modes.setAttribute('role', 'group');
  modes.setAttribute('aria-label', 'Family of orders');
  tools.append(modes, row(fewer, sizeText, more), editTools, layerTools);

  const picture = svg('svg', { class: 'po-svg po-hasse', id: 'po-hasse', role: 'group', 'aria-label': 'Hasse diagram. Smaller elements are lower.' });
  tip(picture, 'Hasse diagram', 'COVER RELATION', 'A line joins x below y if y covers x: x < y with no element between. Drag from x to y for x < y. Click a line to delete that pair.', 'A lower element comes before a higher one if you can walk up along lines. Drag from one circle to another to say that the first comes before the second.');
  const edgeLayer = svg('g');
  const rubber = svg('path', { class: 'po-rubber', 'aria-hidden': 'true' });
  const nodeLayer = svg('g');
  picture.append(edgeLayer, rubber, nodeLayer);
  const edges = Array.from({ length: MAX_N * MAX_N }, (_, i) => {
    const [x, y] = [i >> 3, i & 7];
    const group = svg('g', { class: 'po-edge', role: 'button', hidden: '' });
    const hit = svg('path', { class: 'po-hit' });
    const line = svg('path', { class: 'po-line' });
    group.append(hit, line);
    if (x !== y) edgeLayer.append(group);
    group.addEventListener('click', () => toggle(x, y));
    group.addEventListener('keydown', (event) => {
      if (!['Enter', ' ', 'Delete', 'Backspace'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      toggle(x, y);
      if (group.hasAttribute('hidden')) nodes[x].focus({ preventScroll: true });
    });
    return { x, y, group, hit, line };
  });
  const nodes = Array.from({ length: MAX_N }, (_, x) => {
    const group = svg('g', { class: 'po-node', id: `po-node-${x}`, role: 'button', tabindex: 0 });
    group.append(svg('circle', { class: 'po-ring', r: 18 }), svg('circle', { class: 'po-disc', r: 13 }), svg('text', { class: 'po-name', 'text-anchor': 'middle', y: 4.5 }, String(x)));
    group.addEventListener('focus', () => hover(x));
    group.addEventListener('blur', () => hover(-1));
    group.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && picked >= 0) {
        picked = -1;
        say('Selection cancelled.');
      } else if (event.key === 'Enter' || event.key === ' ') pick(x);
      else if (event.key.startsWith('Arrow')) nodes[(x + (event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : n - 1)) % n].focus({ preventScroll: true });
      else return;
      event.preventDefault();
      event.stopPropagation();
      refresh();
    });
    nodeLayer.append(group);
    return group;
  });
  const message = el('p', 'po-message');
  message.id = 'po-message';
  message.setAttribute('role', 'status');

  const facts = el('dl', 'po-facts');
  const fact = (id, label, technical, plain, tag = 'EXACT INTEGER, BROWSER') => {
    const box = tip(el('div', 'po-fact'), label, tag, technical, plain);
    box.tabIndex = 0;
    const value = el('dd');
    value.id = `po-${id}`;
    box.append(el('dt', '', label), value);
    facts.append(box);
    return value;
  };
  const factPairs = fact('pairs', 'PAIRS x < y', 'Number of pairs of the strict order, after transitive closure.', 'How many comparisons hold, including those that follow from others.');
  const factCovers = fact('covers', 'COVERS', 'Edges of hasseGraph P: pairs x < y without an element between.', 'The number of lines in the diagram.');
  const factTriangles = fact('triangles', 'TRIANGLES', 'Every triple of vertices of the cover graph is checked here. hasseGraph_cliqueFree_three proves that the number is 0 for every order.', 'Lines never close to a triangle, because the longest side would already follow from the other two.', 'CHECKED HERE, PROVED IN GENERAL');
  const factHeight = fact('height', 'HEIGHT', 'Number of elements in a longest chain.', 'The longest row of elements in which each comes before the next.');
  const factExtensions = fact('extensions', 'LINEAR EXTENSIONS', 'e(P), summed over down-sets. The code uses one of them.', 'In how many ways all elements can be put in one row without breaking the order.');
  const left = el('div', 'po-left');
  const bits = el('div', 'po-bits');
  bits.id = 'po-bits';
  left.append(picture, message, facts);

  const arcs = svg('svg', { class: 'po-svg po-arcs', id: 'po-arcs', role: 'img' });
  tip(arcs, 'The code (π, G)', 'INJECTION', 'P ↦ (linear extension e, cover graph G). Elements stand at e(x) = 0, …, n − 1. Arcs are the edges of G. Orientation from smaller to larger e returns the covers, and their closure returns P.', 'Write the elements in a row so that smaller ones come first, and draw the lines as arcs. From the row and the arcs alone, the whole order can be read back.');
  const arcLayer = svg('g');
  arcs.append(arcLayer);
  const stepButtons = [
    ['1. ROW π', 'Linear extension: at each place the smallest label among the minimal elements left.', 'Put the elements in a row. Whoever has nothing left below comes next.'],
    ['2. GRAPH G', 'The undirected cover graph. It has no triangle.', 'Add the lines, without saying which end is lower.'],
    ['3. ORIENT', 'Each edge points to the larger place in the row. This is the cover relation.', 'Every line points to the right, so the lost direction is back.'],
    ['4. CLOSE', 'The transitive closure of the covers is P (le_iff_reflTransGen_isCover).', 'Add everything that follows. The dotted arcs are those relations.'],
  ].map(([label, technical, plain], i) => button(label, () => {
    step = i + 1;
    refresh();
  }, [label.slice(3), `STEP ${i + 1} OF 4`, technical, plain], `po-step-${i + 1}`));
  const steps = row(...stepButtons);
  steps.setAttribute('role', 'group');
  steps.setAttribute('aria-label', 'Encode and decode');
  const stepText = el('p', 'po-message po-step-text');
  stepText.id = 'po-step-text';

  const matrix = svg('svg', { class: 'po-svg po-matrix', id: 'po-matrix', role: 'group', tabindex: 0 });
  tip(matrix, 'Relation matrix', 'x ≤ y', 'Row x, column y. Filled: y covers x. Outlined: x < y by transitivity. Dot: x = y. Click a cell, or use the arrow keys and Enter, to add or delete the pair.', 'Look along a row to see everything that comes after that element. Bright cells are lines of the diagram, dim ones follow from them.');
  const cells = Array.from({ length: MAX_N * MAX_N }, () => svg('rect', { class: 'po-cell' }));
  const dots = Array.from({ length: MAX_N }, () => svg('circle', { class: 'po-dot', r: 2 }));
  const heads = Array.from({ length: 2 * MAX_N }, () => svg('text', { class: 'po-tick', 'text-anchor': 'middle' }));
  const cursor = svg('rect', { class: 'po-cursor' });
  const block = svg('rect', { class: 'po-block' });
  matrix.append(...cells, ...dots, ...heads, block, cursor);
  const rowOrder = button('SORT BY π', () => {
    byRow = !byRow;
    refresh();
  }, ['Sort by π', 'MATRIX', 'Permutes rows and columns by the linear extension. All pairs x < y then lie above the diagonal.', 'Sort the table by the row above. Then everything sits in the upper right half.'], 'po-sort');
  const codeBox = el('div', 'po-box');
  codeBox.append(el('h4', 'po-label', 'CODE (π, G) AND DECODING'), steps, arcs, stepText);
  const matrixBox = el('div', 'po-box');
  const matrixSide = el('div', 'po-matrix-side');
  const matrixKey = el('ul', 'po-key');
  for (const [kind, text] of [['is-cover', 'y covers x'], ['is-follows', 'x < y by transitivity'], ['is-free', 'not x < y']]) {
    const item = el('li');
    const sample = svg('svg', { class: 'po-sample', viewBox: '0 0 12 12', 'aria-hidden': 'true' });
    sample.append(svg('rect', { class: `po-cell ${kind}`, x: 1, y: 1, width: 10, height: 10 }));
    item.append(sample, el('span', '', text));
    matrixKey.append(item);
  }
  matrixSide.append(rowOrder, matrixKey, bits);
  const matrixRow = el('div', 'po-matrix-row');
  matrixRow.append(matrix, matrixSide);
  matrixBox.append(el('h4', 'po-label', 'RELATION MATRIX, ROW x, COLUMN y'), matrixRow);
  const right = el('div', 'po-right');
  right.append(codeBox, matrixBox);
  const stage = el('div', 'po-stage');
  stage.append(left, right);
  main.append(chain, tools, stage);

  function say(text, refused = false) {
    put(message, text);
    message.classList.toggle('is-refused', refused);
  }
  const chainText = (x, y) => out(w.chain(x, y)).join(' < ');

  /** After every change of the order. */
  function after(text, refused = false) {
    picked = -1;
    say(text, refused);
    w.layout(layers ? 1 : 0);
    const found = out(16);
    from = places.map((place) => ({ ...place }));
    goal = Array.from({ length: n }, (_, x) => ({ s: found[x] / 100, l: found[8 + x] }));
    const top = Math.max(...goal.map(({ l }) => l));
    for (const place of goal) place.top = top;
    started = performance.now();
    if (still.matches || paused || from.length !== n) {
      places = goal.map((place) => ({ ...place }));
      started = 0;
    }
    refresh();
  }

  function setSize(next) {
    if (next < 1 || next > MAX_N) return;
    n = next;
    kept = null;
    w.reset(n);
    places = [];
    tally = null;
    cell = { x: 0, y: Math.min(1, n - 1) };
    after(layers ? 'Index 0, the antichain.' : `Antichain on ${n} element${n === 1 ? '' : 's'}.`);
    drawHistogram();
  }
  function setLayers(on) {
    if (on === layers) return;
    layers = on;
    byRow = false;
    if (on) {
      kept = Array.from({ length: n }, (_, x) => w.up(x));
      w.layer_set(crypto.getRandomValues(new Uint32Array(1))[0] >>> (32 - Math.max(1, w.layer_bits())) & (2 ** w.layer_bits() - 1));
      after('Click any line between the two rows: every bit is free, and nothing follows by transitivity.');
    } else {
      kept?.forEach((mask, x) => w.set_up(x, mask));
      after('Drag from one element to another, or select two one after the other.');
    }
  }

  function relate(x, y) {
    if (x === y) return;
    const half = n >> 1;
    if (layers && (x >= half || y < half)) {
      after(`${x} < ${y} is not in this family: only pairs from the lower row 0–${half - 1} to the upper row ${half}–${n - 1} are.`, true);
      return;
    }
    const code = w.add(x, y);
    if (code === 1) after(`${x} < ${y} holds already: ${chainText(x, y)}.`, true);
    else if (code === 2) after(`${x} < ${y} refused, it closes a cycle: ${chainText(y, x)} holds, and antisymmetry would give ${x} = ${y}.`, true);
    else {
      const extra = w.added() - 1;
      after(`${x} < ${y} added.${extra ? ` ${extra} more pair${extra === 1 ? '' : 's'} by transitivity.` : ''}`);
    }
  }
  function unrelate(x, y) {
    const code = w.remove(x, y);
    if (code === 2) after(`${x} < ${y} stays: it follows from ${chainText(x, y)}. Delete a cover first.`, true);
    else after(`${x} < ${y} deleted. The other pairs stay, so they may show as new covers.`);
  }
  function toggle(x, y) {
    if (x === y) after(`${x} ≤ ${x} holds in every partial order (reflexivity).`, true);
    else if ((w.up(x) >> y) & 1) unrelate(x, y);
    else relate(x, y);
  }
  function pick(x) {
    if (picked < 0) {
      picked = x;
      say(`${x} < ? Select the larger element.`);
      refresh();
    } else if (picked === x) {
      picked = -1;
      say('Selection cancelled.');
      refresh();
    } else relate(picked, x);
  }
  function hover(x) {
    if (near === x) return;
    near = x;
    refresh();
  }

  /* Pointer on the diagram: a drag relates two elements, two taps do the same. */

  const local = (node, event) => {
    const box = node.getBoundingClientRect();
    return { px: event.clientX - box.left, py: event.clientY - box.top };
  };
  const at = ({ s, l, top }) => {
    const { w: width, h } = sizes.get(picture);
    const wide = Math.min(width - 60, 700);
    const high = h - 66;
    return { px: width / 2 + (s / 14 - 0.5) * wide, py: top < 0.01 ? h / 2 : h - 33 - (l / top) * high };
  };
  function nearest({ px, py }, reach = 24) {
    let best = -1;
    places.forEach((place, x) => {
      const point = at(place);
      const distance = Math.hypot(point.px - px, point.py - py);
      if (distance < reach) [best, reach] = [x, distance];
    });
    return best;
  }
  picture.addEventListener('touchstart', (event) => {
    if (event.touches.length === 1 && nearest(local(picture, event.touches[0])) >= 0) event.preventDefault();
  }, { passive: false });
  picture.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag) return;
    const point = local(picture, event);
    const x = nearest(point);
    if (x < 0) return;
    event.preventDefault();
    picture.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x, ...point, moved: false, target: -1 };
    nodes[x].focus({ preventScroll: true });
    refresh();
  });
  picture.addEventListener('pointermove', (event) => {
    if (!drag && event.pointerType === 'mouse') hover(nearest(local(picture, event)));
  });
  // The browser can end the capture while the button is still down, so the window follows the drag.
  const follow = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    if (!event.buttons) { cancel(); return; } // released where the page couldn't see it
    if (!picture.hasPointerCapture(drag.id)) picture.setPointerCapture(drag.id);
    const point = local(picture, event);
    const start = at(places[drag.x]);
    if (Math.hypot(point.px - start.px, point.py - start.py) > 20) drag.moved = true;
    const target = nearest(point, 30);
    Object.assign(drag, point, { target: target === drag.x ? -1 : target });
    refresh();
  };
  picture.addEventListener('pointerleave', () => { if (!drag) hover(-1); });
  const drop = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const { x, target, moved } = drag;
    drag = null;
    if (target >= 0) relate(x, target);
    else if (!moved) pick(x);
    refresh();
  };
  const cancel = (event) => {
    if (!drag || (event && drag.id !== event.pointerId)) return;
    drag = null;
    refresh();
  };
  const following = new AbortController();
  for (const [name, act] of [['pointermove', follow], ['pointerup', drop], ['pointercancel', cancel]]) window.addEventListener(name, act, { signal: following.signal });

  let grid = { x0: 0, y0: 0, side: 1, order: [] };
  matrix.addEventListener('click', (event) => {
    const { px, py } = local(matrix, event);
    const [i, j] = [Math.floor((py - grid.y0) / grid.side), Math.floor((px - grid.x0) / grid.side)];
    if (i < 0 || j < 0 || i >= n || j >= n) return;
    cell = { x: grid.order[i], y: grid.order[j] };
    toggle(cell.x, cell.y);
  });
  matrix.addEventListener('keydown', (event) => {
    const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key];
    if (move) {
      const go = (label, by) => grid.order[Math.max(0, Math.min(n - 1, grid.order.indexOf(label) + by))];
      cell = { x: go(cell.x, move[0]), y: go(cell.y, move[1]) };
      say(`Cell ${cell.x}, ${cell.y}: ${cell.x === cell.y ? 'equal' : (w.up(cell.x) >> cell.y) & 1 ? `${cell.x} < ${cell.y}` : `not ${cell.x} < ${cell.y}`}.`);
      refresh();
    } else if (event.key === 'Enter' || event.key === ' ') toggle(cell.x, cell.y);
    else return;
    event.preventDefault();
    event.stopPropagation();
  });

  /* Drawing */

  function refresh() {
    if (frame || paused) return;
    frame = requestAnimationFrame((now) => {
      frame = 0;
      if (resized.has(chart)) drawChart();
      if (resized.has(histogram)) drawHistogram();
      resized.clear();
      if (started) {
        const part = Math.min(1, Math.max(0, (now - started) / TWEEN_MS));
        const eased = part * (2 - part);
        places = goal.map((place, x) => Object.fromEntries(Object.keys(place).map((key) => [key, from[x][key] + (place[key] - from[x][key]) * eased])));
        if (part === 1) started = 0;
      }
      draw();
      if (started) refresh();
    });
  }

  function drawHasse() {
    const { w: width } = sizes.get(picture);
    if (!width) return;
    const half = n >> 1;
    const points = places.map(at);
    const shown = drag ? drag.x : picked >= 0 ? picked : near;
    for (const { x, y, group, hit, line } of edges) {
      const cover = x < n && y < n && (w.covers(x) >> y) & 1;
      const free = !cover && layers && x < half && y >= half && y < n;
      if (!cover && !free) {
        if (!group.hasAttribute('hidden')) {
          group.setAttribute('hidden', '');
          group.removeAttribute('tabindex');
        }
        continue;
      }
      const d = `M${f1(points[x].px)} ${f1(points[x].py)}L${f1(points[y].px)} ${f1(points[y].py)}`;
      if (group.hasAttribute('hidden')) group.removeAttribute('hidden');
      set(group, { tabindex: 0, 'aria-label': free ? `${x} < ${y} is off. Press to add.` : `${x} < ${y}. Press to delete.` });
      group.classList.toggle('is-free', Boolean(free));
      const above = shown >= 0 && (x === shown || (w.up(shown) >> x) & 1);
      const below = shown >= 0 && (y === shown || (w.up(y) >> shown) & 1);
      group.classList.toggle('is-above', Boolean(cover && above));
      group.classList.toggle('is-below', Boolean(cover && below));
      set(hit, { d });
      set(line, { d });
    }
    nodes.forEach((node, x) => {
      if (x >= n) {
        set(node, { hidden: '' });
        return;
      }
      if (node.hasAttribute('hidden')) node.removeAttribute('hidden');
      const above = Array.from({ length: n }, (_, y) => y).filter((y) => (w.up(x) >> y) & 1);
      set(node, { transform: `translate(${f1(points[x].px)} ${f1(points[x].py)})`, 'aria-pressed': picked === x, 'aria-label': `Element ${x}. ${above.length ? `Below ${above.join(', ')}.` : 'Maximal.'}` });
      node.classList.toggle('is-picked', x === shown);
      node.classList.toggle('is-above', shown >= 0 && Boolean((w.up(shown) >> x) & 1));
      node.classList.toggle('is-below', shown >= 0 && Boolean((w.up(x) >> shown) & 1));
    });
    let d = '';
    let bad = false;
    if (drag?.moved) {
      const start = points[drag.x];
      const end = drag.target >= 0 ? points[drag.target] : drag;
      d = `M${f1(start.px)} ${f1(start.py)}L${f1(end.px)} ${f1(end.py)}`;
      bad = drag.target >= 0 && (w.can_add(drag.x, drag.target) !== 0 || (layers && (drag.x >= half || drag.target < half)));
    }
    set(rubber, { d });
    rubber.classList.toggle('is-bad', bad);
  }

  function drawCode() {
    const { w: width, h } = sizes.get(arcs);
    if (!width) return;
    w.encode();
    const [place, graph] = [out(8), out(8, 8)];
    const same = w.decode() === 1;
    const closure = out(8, 24);
    const base = step === 4 ? h * 0.64 : h * 0.76;
    const x0 = 24;
    const gap = n > 1 ? (width - 2 * x0) / (n - 1) : 0;
    const px = (x) => (n > 1 ? x0 + gap * place[x] : width / 2);
    const fresh = [];
    const arc = (x, y, up, className) => {
      const [a, b] = place[x] < place[y] ? [x, y] : [y, x];
      const span = place[b] - place[a];
      const rise = (span / Math.max(1, n - 1)) ** 0.8 * (up ? base - 22 : h - base - 20);
      const [xa, xb] = [px(a), px(b)];
      const edge = base + (up ? -13 : 13);
      fresh.push(svg('path', { class: className, d: `M${f1(xa)} ${f1(edge)}A${f1((xb - xa) / 2)} ${f1(Math.max(4, rise))} 0 0 ${up ? 1 : 0} ${f1(xb)} ${f1(edge)}` }));
      if (up && step >= 3) {
        const [mx, my] = [(xa + xb) / 2, edge - Math.max(4, rise)];
        fresh.push(svg('path', { class: 'po-chevron', d: `M${f1(mx - 3)} ${f1(my - 4)}L${f1(mx + 3)} ${f1(my)}L${f1(mx - 3)} ${f1(my + 4)}` }));
      }
    };
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
      if (step >= 2 && x < y && (graph[x] >> y) & 1) arc(x, y, true, 'po-arc');
      if (step === 4 && (closure[x] >> y) & 1 && !((graph[x] >> y) & 1)) arc(x, y, false, 'po-arc is-follows');
    }
    for (let x = 0; x < n; x++) {
      fresh.push(
        svg('circle', { class: 'po-disc', cx: f1(px(x)), cy: f1(base), r: 11 }),
        svg('text', { class: 'po-name is-small', x: f1(px(x)), y: f1(base + 4), 'text-anchor': 'middle' }, String(x)),
      );
      if (step < 4) fresh.push(svg('text', { class: 'po-tick', x: f1(px(x)), y: f1(base + 28), 'text-anchor': 'middle' }, `e=${place[x]}`));
    }
    arcLayer.replaceChildren(...fresh);
    const row = Array.from({ length: n }, (_, x) => x).sort((a, b) => place[a] - place[b]);
    const [pairs, covers] = [w.pairs(), w.cover_count()];
    const text = [
      `π = (${row.join(', ')}), one of ${w.extensions().toLocaleString('en-US')} linear extensions: x < y ⇒ e(x) < e(y).`,
      `G has ${covers} undirected edge${covers === 1 ? '' : 's'}. ${w.triangles()} of ${w.triples()} triples are triangles.`,
      `Every edge {x, y} is directed to the larger e. This returns the ${covers} cover${covers === 1 ? '' : 's'}.`,
      `The closure adds ${pairs - covers} pair${pairs - covers === 1 ? '' : 's'} (dotted): ${pairs} in all. ${same ? 'The decoded relation equals P.' : 'The decoded relation differs from P.'}`,
    ][step - 1];
    put(stepText, text);
    arcs.setAttribute('aria-label', text);
    stepButtons.forEach((node, i) => press(node, i + 1 === step));
  }

  function drawMatrix() {
    const { w: width, h } = sizes.get(matrix);
    if (!width) return;
    w.encode();
    const place = out(8);
    const order = Array.from({ length: n }, (_, x) => x);
    if (byRow) order.sort((a, b) => place[a] - place[b]);
    const side = Math.floor(Math.min(width - 20, h - 20) / n);
    grid = { x0: 18, y0: 18, side, order };
    cells.forEach((node, k) => {
      const [i, j] = [k >> 3, k & 7];
      const on = i < n && j < n;
      node.classList.toggle('is-out', !on);
      if (!on) return;
      const [x, y] = [order[i], order[j]];
      const related = (w.up(x) >> y) & 1;
      const cover = (w.covers(x) >> y) & 1;
      set(node, { x: grid.x0 + j * side + 1, y: grid.y0 + i * side + 1, width: side - 2, height: side - 2 });
      node.classList.toggle('is-cover', Boolean(cover));
      node.classList.toggle('is-follows', Boolean(related && !cover));
      node.classList.toggle('is-near', near >= 0 && (x === near || y === near));
    });
    dots.forEach((node, i) => {
      node.classList.toggle('is-out', i >= n);
      set(node, { cx: grid.x0 + (i + 0.5) * side, cy: grid.y0 + (i + 0.5) * side });
    });
    heads.forEach((node, k) => {
      const i = k & 7;
      put(node, i < n ? String(order[i]) : '');
      const along = 18 + (i + 0.5) * side;
      set(node, k < 8 ? { x: along, y: 12 } : { x: 8, y: along + 4 });
    });
    const half = n >> 1;
    block.classList.toggle('is-out', !layers || half === 0);
    set(block, { x: grid.x0 + half * side, y: grid.y0, width: (n - half) * side, height: half * side });
    set(cursor, { x: grid.x0 + order.indexOf(cell.y) * side, y: grid.y0 + order.indexOf(cell.x) * side, width: side, height: side });
    set(matrix, { 'aria-label': `Relation matrix, ${n} by ${n}. Cell row ${cell.x}, column ${cell.y}.` });
    rowOrder.hidden = layers;
    matrixKey.hidden = layers;
    press(rowOrder, byRow);
    bits.hidden = !layers;
    if (layers) {
      const total = w.layer_bits();
      const value = w.layer_index();
      const text = Array.from({ length: total }, (_, i) => (value >> i) & 1);
      const wide = n - half;
      const lines = Array.from({ length: half }, (_, u) => el('div', 'po-bit-row', `${u}:  ${text.slice(u * wide, (u + 1) * wide).join(' ')}`));
      const main = el('div', 'po-bit-index', `INDEX ${value.toLocaleString('en-US')}`);
      const note = el('div', 'po-bit-note', `of 2${power(total)} = ${(2 ** total).toLocaleString('en-US')}. Bit u·${wide} + v is 1 if u < ${half} + v.`);
      bits.replaceChildren(main, ...lines, note);
    }
  }

  function draw() {
    drawHasse();
    if (started && places !== goal && performance.now() - started < TWEEN_MS / 2 && draw.last === started) return; // the rest changes only once
    draw.last = started;
    drawCode();
    drawMatrix();
    press(modeEdit, !layers);
    press(modeLayers, layers);
    editTools.hidden = layers;
    layerTools.hidden = !layers;
    fewer.disabled = n <= 1;
    more.disabled = n >= MAX_N;
    randomButton.disabled = n > MAX_DRAW;
    put(sizeText, `n = ${n}`);
    put(factPairs, String(w.pairs()));
    put(factCovers, String(w.cover_count()));
    put(factTriangles, `${w.triangles()} of ${w.triples()}`);
    put(factHeight, String(w.height()));
    put(factExtensions, w.extensions().toLocaleString('en-US'));
    drawChain();
  }
  function drawChain() {
    put(chainParts[0], `2${power((n * n) >> 2)} = ${decimal(3, n)}`);
    put(chainParts[1], `P${index(n)} = ${decimal(0, n)}`);
    put(chainParts[2], `${n}!·T${index(n)} = ${decimal(2, n)}`);
  }

  /* ---------------------------------------------------------------- counts */

  const counts = card('log₂ Pₙ / n² AND THE PROVED BOUNDS');
  const chart = svg('svg', { class: 'po-svg po-chart', id: 'po-chart', role: 'slider', tabindex: 0, 'aria-label': 'Size n', 'aria-valuemin': 1, 'aria-valuemax': CHART_N });
  tip(chart, 'log₂ Pₙ / n²', 'NUMERICAL ILLUSTRATION', 'Exact integers, logarithms in floating point. The theorem gives the limit 1/4 and no statement on how close the ratio is at any n shown here. Arrow keys move the reading.', 'At these sizes the curve is still far above 1/4. That it gets there in the end is what the proof shows, not the picture.');
  const legend = el('ul', 'po-key');
  for (const [kind, text, technical, plain] of [
    ['is-p', 'log₂ Pₙ / n², counted here', 'P₀ to P₉ from all naturally labelled orders R on up to 8 elements: Pₙ = n!·Σ 1/e(R), and Pₙ₊₁ with the number of one-element extensions as weight.', 'Your browser has just gone through all these orders.'],
    ['is-p is-lit', 'the same, OEIS A001035', 'Literature values for n = 10 to 18.', 'Counted by others with far more computing time.'],
    ['is-t', 'log₂(n!·Tₙ) / n², upper bound', 'The inequality is proved. Tₙ is counted here up to n = 10 and taken from OEIS A213434 for n = 11 to 16.', 'The number of codes. The true count can never be above this curve.'],
    ['is-low', '(n² − 1)/(4n²), lower bound', 'kleitman_rothschild_logb_lower_bound, for every n ≥ 1 after division by n².', 'The count can never be below this curve.'],
    ['is-limit', '1/4, limit', 'kleitman_rothschild_leading_order.', 'Where the curve must end up.'],
    ['is-kr', '1/4 + 3/(2n), Kleitman and Rothschild 1975, not proved here', 'log₂ Pₙ = n²/4 + 3n/2 + O(log n). Shown without the logarithmic term. Not formalised.', 'The known next term explains most of the gap. This part has no proof in Lean here.'],
  ]) {
    const item = tip(el('li'), text, kind === 'is-low' || kind === 'is-limit' ? 'PROVED' : kind === 'is-kr' ? 'NOT PROVED HERE' : 'NUMERICAL ILLUSTRATION', technical, plain);
    item.tabIndex = 0;
    const sample = svg('svg', { class: 'po-sample is-wide', viewBox: '0 0 26 12', 'aria-hidden': 'true' });
    sample.append(svg('path', { class: `po-curve ${kind}`, d: 'M0 6H26' }));
    if (/is-p|is-t/.test(kind)) sample.append(svg('circle', { class: `po-point ${kind}`, cx: 13, cy: 6, r: 3.5 }));
    item.append(sample, el('span', '', text));
    legend.append(item);
  }
  const reading = el('dl', 'po-reading');
  reading.id = 'po-reading';
  const readings = ['Pₙ', 'Tₙ', 'LOWER BOUND', 'log₂ Pₙ / n²', 'UPPER BOUND'].map((label) => {
    const value = el('dd');
    const name = el('dt', '', label);
    const box = el('div');
    box.append(name, value);
    reading.append(box);
    return { name, value };
  });
  const countText = el('p', 'po-note');
  countText.id = 'po-counting';
  countText.setAttribute('role', 'status');
  const recount = button('COUNT AGAIN', startCounting, ['Count again', 'EXACT INTEGERS', 'Enumerates 2,800,472 naturally labelled orders on 8 elements for P₈ and P₉, and 4,682,270 triangle-free graphs on 8 vertices for T₈ to T₁₀, in slices of 9 ms.', 'Your browser goes through all cases again and compares the results with the published numbers.'], 'po-recount');
  counts.append(chart, legend, reading, row(recount), countText, el('p', 'po-note', 'The ratio at the n shown stays far above 1/4: 0.363 at n = 18. Convergence is the content of the theorem, not of the chart. The threshold N₀(ε) of the proof comes from Szemerédi’s regularity lemma and is of tower type.'));

  function drawChart() {
    const { w: width, h } = sizes.get(chart);
    if (!width) return;
    const [x0, x1, y0, y1] = [40, width - 14, h - 26, 12];
    const top = 0.7;
    const px = (m) => x0 + ((m - 1) / (CHART_N - 1)) * (x1 - x0);
    const py = (value) => y0 - (value / top) * (y0 - y1);
    const fresh = [];
    for (const value of [0, 0.25, 0.5]) fresh.push(
      svg('path', { class: value === 0.25 ? 'po-curve is-limit' : 'po-gridline', d: `M${x0} ${f1(py(value))}H${f1(x1)}` }),
      svg('text', { class: 'po-tick', x: x0 - 7, y: f1(py(value) + 4), 'text-anchor': 'end' }, value === 0.25 ? '1/4' : value ? '1/2' : '0'),
    );
    for (let m = 1; m <= CHART_N; m++) {
      if (width > 420 || m % 2 === 1 || m === chartN) fresh.push(svg('text', { class: `po-tick${m === chartN ? ' is-now' : ''}`, x: f1(px(m)), y: h - 8, 'text-anchor': 'middle' }, m === 1 ? 'n=1' : String(m)));
    }
    fresh.push(svg('path', { class: 'po-marker', d: `M${f1(px(chartN))} ${y1}V${y0}` }));
    const curve = (kind, className, first = 1, by = 1) => {
      let d = '';
      for (let m = first; m <= CHART_N + 1e-9; m += by) {
        const value = w.ratio(kind, Math.round(m));
        if (value >= 0 && value <= top) d += `${d ? 'L' : 'M'}${f1(px(m))} ${f1(py(value))}`;
      }
      fresh.push(svg('path', { class: `po-curve ${className}`, d }));
    };
    curve(3, 'is-low');
    curve(4, 'is-kr');
    curve(2, 'is-t');
    curve(0, 'is-p');
    for (const [kind, count, className] of [[2, 1, 'is-t'], [0, 0, 'is-p']]) {
      for (let m = 1; m <= CHART_N; m++) {
        const value = w.ratio(kind, m);
        if (value < 0) continue;
        fresh.push(svg('circle', { class: `po-point ${className}${w.source(count, m) === 1 ? '' : ' is-lit'}`, cx: f1(px(m)), cy: f1(py(value)), r: m === chartN ? 5 : 3.5 }));
      }
    }
    chart.replaceChildren(...fresh);
    const from = (kind) => ['', 'counted here', 'OEIS'][w.source(kind, chartN)];
    const ratio = (kind) => (w.ratio(kind, chartN) < 0 ? 'Tₙ not known here' : w.ratio(kind, chartN).toFixed(4));
    put(readings[0].name, `P${index(chartN)}, ${from(0)}`);
    put(readings[0].value, decimal(0, chartN));
    put(readings[1].name, `T${index(chartN)}${from(1) ? `, ${from(1)}` : ''}`);
    put(readings[1].value, w.source(1, chartN) ? decimal(1, chartN) : 'no value used');
    put(readings[2].value, ratio(3));
    put(readings[3].value, ratio(0));
    put(readings[4].value, ratio(2));
    set(chart, { 'aria-valuenow': chartN, 'aria-valuetext': `n = ${chartN}, log₂ Pₙ / n² = ${ratio(0)}` });
    chart.dataset.at = [...Array(CHART_N).keys()].map((i) => f1(px(i + 1))).join(' ');
  }
  const readAt = (event) => {
    const { px } = local(chart, event);
    const { w: width } = sizes.get(chart);
    const next = Math.max(1, Math.min(CHART_N, Math.round(1 + ((px - 40) / (width - 54)) * (CHART_N - 1))));
    if (next !== chartN) {
      chartN = next;
      drawChart();
    }
  };
  chart.addEventListener('pointermove', readAt);
  chart.addEventListener('pointerdown', readAt);
  chart.addEventListener('keydown', (event) => {
    const next = { ArrowLeft: chartN - 1, ArrowDown: chartN - 1, ArrowRight: chartN + 1, ArrowUp: chartN + 1, Home: 1, End: CHART_N }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    chartN = Math.max(1, Math.min(CHART_N, next));
    drawChart();
  });

  function startCounting() {
    clearTimeout(timer);
    timer = 0;
    countMs = 0;
    queue = [
      ...Array.from({ length: MAX_N }, (_, i) => ({ name: `P${index(i + 1)}, P${index(i + 2)}`, begin: () => w.poset_begin(i + 1), step: () => w.poset_step() })),
      ...[1, 4, 7, 8].map((m) => ({ name: `T${index(m)} to T${index(m + 2)}`, begin: () => w.graph_begin(m), step: () => w.graph_step() })),
    ];
    count();
  }
  function count() {
    timer = 0;
    if (paused || !queue.length) return;
    const start = performance.now();
    while (queue.length && performance.now() - start < SLICE_MS) {
      const job = queue[0];
      if (!job.begun) job.begin();
      job.begun = true;
      if (!job.step()) queue.shift();
    }
    countMs += performance.now() - start;
    if (queue.length) {
      put(countText, `Counting ${queue[0].name} …`);
      timer = setTimeout(count, 0);
      return;
    }
    const right = [...Array(MAX_N + 2).keys()].slice(1).every((m) => w.agrees(0, m)) && [...Array(MAX_N + 3).keys()].every((m) => w.agrees(1, m));
    put(countText, `P₁ to P₉ and T₁ to T₁₀ counted in ${(countMs / 1000).toFixed(1)} s of computing time. ${right ? 'All equal the OEIS values.' : 'Not all equal the OEIS values.'}`);
    drawChart();
    drawChain();
    drawHistogram();
  }

  /* ---------------------------------------------------------------- heights */

  const heights = card('HEIGHT OF A UNIFORMLY RANDOM ORDER');
  const histogram = svg('svg', { class: 'po-svg po-histogram', id: 'po-histogram', role: 'img' });
  tip(histogram, 'Height distribution', 'NUMERICAL ILLUSTRATION', 'Bars: exact share of the Pₙ labelled orders with each height, from the enumeration. Marks: relative frequency in the draws.', 'How often the longest row has each length. The bars count all orders, the marks only those drawn at random.');
  const drawCount = (times) => {
    if (n > MAX_DRAW) return;
    w.sample(n, times);
    const found = out(9);
    tally = tally ? tally.map((value, h) => value + found[h]) : found;
    drawHistogram();
  };
  function drawOne() {
    if (n > MAX_DRAW) return;
    drawCount(1);
    w.load_draw(n, 0);
    after(`One of the ${decimal(0, n)} orders on ${n} elements, all equally likely: height ${w.height()}.`);
  }
  const drawButtons = [
    button('DRAW 1', () => { if (layers) setLayers(false); drawOne(); }, ['Draw one order', 'EXACT SAMPLING', 'Uniform rank in the enumeration of all labelled orders on n ≤ 7 elements. The order is put into the editor.', 'Pick one order at random and show it above.'], 'po-draw-1'),
    button('DRAW 1,000', () => drawCount(1000), ['Draw 1,000 orders', 'EXACT SAMPLING', '1,000 independent uniform ranks. The editor stays as it is.', 'Pick a thousand at random. The marks move close to the bars.'], 'po-draw-1000'),
    button('CLEAR DRAWS', () => { tally = null; drawHistogram(); }, ['Clear draws', 'SAMPLE', 'Sets the sample back to size 0.', 'Forget all draws.'], 'po-draw-clear'),
  ];
  const heightText = el('p', 'po-note');
  heightText.id = 'po-heights';
  heights.append(histogram, row(...drawButtons), heightText, el('p', 'po-note is-open', 'NOT PROVED HERE: Kleitman and Rothschild 1975 show that almost all partial orders have three layers of about n/4, n/2 and n/4 elements, and that log₂ Pₙ = n²/4 + 3n/2 + O(log n). Neither statement is in this Lean development. At n = 8 the most frequent height is still 4.'));

  function drawHistogram() {
    const { w: width, h } = sizes.get(histogram) ?? {};
    if (!width) return;
    const all = Array.from({ length: n }, (_, i) => w.by_height(n, i + 1));
    const total = all.reduce((sum, value) => sum + value, 0);
    const drawn = tally ? tally.reduce((sum, value) => sum + value, 0) : 0;
    const [x0, y0, y1] = [40, h - 40, 26];
    const wide = (width - x0 - 10) / n;
    const share = (value) => (total ? value / total : 0);
    const top = Math.max(0.1, ...all.map(share), ...(drawn ? tally.map((value) => value / drawn) : [])) * 1.02;
    const py = (value) => y0 - (value / top) * (y0 - y1);
    const percent = (value) => (value > 0 && value < 0.001 ? '<0.1%' : `${(100 * value).toFixed(value > 0.0995 || value === 0 ? 0 : 1)}%`);
    const fresh = [
      svg('path', { class: 'po-axis', d: `M${x0} ${y0}H${f1(width - 10)}` }),
      svg('text', { class: 'po-tick', x: x0, y: 12 }, `share of the P${index(n)} orders`),
      svg('text', { class: 'po-tick', x: x0 - 8, y: y0 + 16, 'text-anchor': 'end' }, 'h'),
    ];
    all.forEach((value, i) => {
      const x = x0 + i * wide;
      fresh.push(
        svg('rect', { class: 'po-bar', x: f1(x + wide * 0.16), y: f1(py(share(value))), width: f1(wide * 0.68), height: f1(y0 - py(share(value))) }),
        svg('text', { class: 'po-tick', x: f1(x + wide / 2), y: y0 + 16, 'text-anchor': 'middle' }, String(i + 1)),
        svg('text', { class: 'po-tick is-now', x: f1(x + wide / 2), y: y0 + 32, 'text-anchor': 'middle' }, percent(share(value))),
      );
      if (drawn) fresh.push(svg('path', { class: 'po-drawn', d: `M${f1(x + wide * 0.08)} ${f1(py(tally[i + 1] / drawn))}H${f1(x + wide * 0.92)}` }));
    });
    histogram.replaceChildren(...fresh);
    const text = `n = ${n}, as in the editor. Bars: exact shares over all ${decimal(0, n)} orders. ${n > MAX_DRAW ? 'Draws are available for n ≤ 7.' : drawn ? `Amber marks: ${drawn.toLocaleString('en-US')} draw${drawn === 1 ? '' : 's'}.` : 'No draws yet.'}`;
    put(heightText, text);
    histogram.setAttribute('aria-label', text);
    drawButtons.slice(0, 2).forEach((node) => { node.disabled = n > MAX_DRAW; });
    drawButtons[2].disabled = !drawn;
  }

  /* ---------------------------------------------------------------- what is proved */

  const proof = card('PROVED IN LEAN', 'po-proof');
  proof.append(el('p', 'po-p', 'Pₙ = Nat.card (PartialOrder (Fin n)), Tₙ = Nat.card {G : SimpleGraph (Fin n) // G.CliqueFree 3}. Axioms of every theorem below: [propext, Classical.choice, Quot.sound].'));
  const table = el('table', 'po-table');
  table.id = 'po-theorems';
  const head = el('tr');
  for (const text of ['Theorem', 'Statement', 'Hypotheses']) {
    const node = el('th', '', text);
    node.scope = 'col';
    head.append(node);
  }
  const thead = el('thead');
  thead.append(head);
  const tbody = el('tbody');
  for (const [name, statement, hypotheses, technical, plain] of THEOREMS) {
    const line = tip(el('tr'), name, 'PROVED IN LEAN', technical, plain);
    line.tabIndex = 0;
    const title = el('th', '', name);
    title.scope = 'row';
    line.append(title, el('td', '', statement), el('td', '', hypotheses));
    tbody.append(line);
  }
  table.append(thead, tbody);
  const open = (label, module, technical, plain, id) => {
    const node = button(label, () => onOpenSource?.(module), [label, 'LEAN SOURCE', technical, plain], id);
    node.dataset.leanMod = module;
    return node;
  };
  const links = row(
    open('OPEN THE PROOF IN LEAN', MODULE, `${MODULE}: the limit and the two-sided bounds.`, 'Read the main file.', 'po-source'),
    open('ORDERS AND CODES', MODULE_ORDERS, `${MODULE_ORDERS}: definitions, P₀ to P₃, the two-layer family, linear extensions, cover graphs, Pₙ ≤ n!·Tₙ.`, 'Read the file about orders and their codes.', 'po-source-orders'),
    open('TRIANGLE-FREE GRAPHS', MODULE_GRAPHS, `${MODULE_GRAPHS}: the bound from the regularity lemma and the limit for Tₙ.`, 'Read the file about graphs without triangles.', 'po-source-graphs'),
  );
  for (const [label, href, technical, plain] of [
    ['KLEITMAN, ROTHSCHILD 1970 ↗', 'https://doi.org/10.1090/S0002-9939-1970-0253944-9', 'The number of finite topologies, Proc. Amer. Math. Soc. 25, 276–282.', 'The paper with the leading order.'],
    ['1975 ↗', 'https://doi.org/10.1090/S0002-9947-1975-0369090-9', 'Asymptotic enumeration of partial orders on a finite set, Trans. Amer. Math. Soc. 205, 205–220.', 'The paper with the three layers and the sharper count.'],
    ['OEIS A001035 ↗', 'https://oeis.org/A001035', 'Number of partially ordered sets with n labelled elements.', 'The published list of counts.'],
    ['OEIS A213434 ↗', 'https://oeis.org/A213434', 'Number of labelled triangle-free graphs on n vertices.', 'The published list for graphs without triangles.'],
  ]) {
    const link = tip(el('a', 'btn btn-xs', label), label, 'SOURCE', technical, plain);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener';
    links.append(link);
  }
  proof.append(table, links);

  const list = (title, className, items) => {
    const section = card(title, className);
    const node = el('ul', 'po-list');
    for (const text of items) node.append(el('li', '', text));
    section.append(node);
    return section;
  };
  const numerical = list('NUMERICAL ILLUSTRATION', 'is-numerical', [
    'Editor, closure, covers, code and decoding: exact bit operations in the browser on the one order shown. No proof covers this program.',
    'P₁ to P₉, T₁ to T₁₀ and the height distribution: exact integers, enumerated in the browser. Lean checks only P₀ = 1, P₁ = 1, P₂ = 3 and P₃ = 19.',
    'P₁₀ to P₁₈ and T₁₁ to T₁₆: literature values from OEIS A001035 and A213434.',
    'Logarithms and ratios: floating-point numbers.',
    'Random orders: pseudorandom ranks, uniform over all labelled orders on n ≤ 7 elements.',
  ]);
  const open75 = list('NOT COVERED', '', [
    'The terms 3n/2 + O(log n) and any asymptotic formula for Pₙ itself.',
    'The three-layer theorem of 1975 on the shape of almost all partial orders.',
    'An error rate better than o(n²). N₀(ε) is of tower type.',
    'Orders up to isomorphism, finite topologies and preorders.',
    'Kᵣ-free graphs for r ≥ 4, and the statement that almost all triangle-free graphs are bipartite.',
  ]);
  const pair = (...sections) => {
    const node = el('div', 'po-pair');
    node.append(...sections);
    return node;
  };
  const root = el('div', 'po-root');
  root.append(main, pair(counts, heights), proof, pair(numerical, open75));
  container.replaceChildren(root);

  const sizes = new Map([picture, arcs, matrix, chart, histogram].map((node) => [node, { w: 0, h: 0 }]));
  function fitPictures() {
    for (const target of sizes.keys()) {
      const { clientWidth, clientHeight } = target;
      const old = sizes.get(target);
      if (!clientWidth || (old.w === clientWidth && old.h === clientHeight)) continue;
      sizes.set(target, { w: clientWidth, h: clientHeight });
      target.setAttribute('viewBox', `0 0 ${clientWidth} ${clientHeight}`);
      resized.add(target);
    }
    if (resized.size) refresh();
  }
  // In the next frame: a new size inside the callback is reported as an error.
  let fitting = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(fitting);
    fitting = requestAnimationFrame(fitPictures);
  });
  for (const node of sizes.keys()) observer.observe(node);

  w.reset(n);
  for (const [x, y] of FIRST) w.add(x, y);
  after('Drag from one element to another for x < y, or select two one after the other. Click a line to delete it.');
  startCounting();

  return {
    setPaused(next) {
      if (paused === Boolean(next)) return;
      paused = Boolean(next);
      if (paused) {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        frame = 0;
        timer = 0;
        drag = null;
        if (started) places = goal.map((place) => ({ ...place }));
        started = 0;
      } else {
        refresh();
        if (queue.length) count();
      }
    },
    destroy() {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(fitting);
      clearTimeout(timer);
      following.abort();
      observer.disconnect();
    },
  };
}
