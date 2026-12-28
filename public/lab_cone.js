// #lab/cone: the causal order of a finite sample of events, and which maps of spacetime keep it.
// An illustration of a theorem proved in Lean. The page draws only while something changes.

const VERSION = new URL(import.meta.url).search;
const assetUrl = (path) => `${path}${VERSION}`;
const { CLOCK_PLACE, EVENTS, NO_CHANGE, REACH, boost, compareWithList, extraEvents, freeField, influence, moveBack, moveEvent, readList } = await import(assetUrl('./light_cone.js'));

const MODULE = 'PhysProof.Physics.QFT.Axioms.MinkowskiCausalRigidity';
const SNAP = 0.1;
const FULL_STRETCH = 0.5;
const FAST = 0.6;
const CROWDS = [0, 16, 88]; // further events, besides the eight with a name
const VIEW_FRONT = { around: 0, above: 0 };
const VIEW_3D = { around: 0.6, above: 0.42 };
const TWEEN_MS = 750;

const STEPS = [
  {
    key: 'move',
    label: '1. FREE CELL',
    tipKey: 'lab.cone.step_cell',
    text: '8 events of the slice y = z = 0, 56 ordered pairs. Blue: the cell of E, a rectangle in u = t + x, v = t − x on which every relation of E is unchanged. More events cut it down. With all events of the slice, it is a point.',
  },
  {
    key: 'observer',
    label: '2. LORENTZ BOOST',
    tipKey: 'lab.cone.step_boost',
    text: 'β = 0.6, γ = 1.25: t′ = γ(t − βx), x′ = γ(x − βt). The coordinates change, η(Δ, Δ) and ≼ do not. Null lines keep slope ±1.',
  },
  {
    key: 'stretch',
    label: '3. SINH MAP, 1+1',
    tipKey: 'lab.cone.step_sinh',
    text: 'u ↦ sinh(ku)/k, v ↦ v, k = 0.5. Bijective on ℝ¹⁺¹ and ≼ is kept in both directions, but the map is not affine: the worldline x = 1.5 through B, E, G bends. Lean has it with k = 1 (exists_plane_causalIso_not_affine).',
  },
  {
    key: 'plane',
    label: '4. SAME MAP, 2+1',
    tipKey: 'lab.cone.step_plane',
    text: 'C, D, F, H now have y ≠ 0, and ≼ is read off again. The map of step 3 acts on (t, x) and fixes y: 4 relations are gained. At k = 0 the order is intact.',
  },
];
const OWN_MAP = 'Custom map f, or moved events. The counter compares f(p) ≼ f(q) with the original p ≼ q for every ordered pair. RESET restores the selected example.';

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
function button(label, action, className = '') {
  const node = el('button', `btn btn-xs ${className}`.trim(), label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
/** Sets the text only if it differs, so that an unchanged value costs no layout and is not read out again. */
function put(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
function tip(node, key) {
  node.dataset.tipKey = key;
  return node;
}
const round = (value) => Math.round(value * 10) / 10;
const number = (value, digits = 2) => (Math.abs(value) < 0.5 * 10 ** -digits ? '0' : String(Number(value.toFixed(digits))).replace('-', '−'));

function addStylesheet() {
  if (document.getElementById('lab-cone-css-link')) return;
  const link = el('link');
  link.id = 'lab-cone-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_cone.css');
  document.head.append(link);
}

/** How another event `q` lies relative to `p`: in its timelike or null future or past, or spacelike to it. */
function relation(p, q) {
  const forward = influence(p, q);
  if (forward !== 'none') return { kind: forward === 'light' ? 'null' : 'timelike', way: 'future' };
  const back = influence(q, p);
  return back === 'none' ? { kind: 'spacelike', way: '' } : { kind: back === 'light' ? 'null' : 'timelike', way: 'past' };
}

/** The relations of the selected event, on the map as it is now. */
export function describeEvent(points, index) {
  const groups = new Map(['timelike future', 'null future', 'timelike past', 'null past', 'spacelike'].map((name) => [name, []]));
  EVENTS.forEach(({ name }, j) => {
    if (j === index) return;
    const { kind, way } = relation(points[index], points[j]);
    groups.get(`${kind} ${way}`.trim()).push(name);
  });
  const parts = [...groups].filter(([, members]) => members.length).map(([name, members]) => `${name}: ${members.join(', ')}`);
  return `${EVENTS[index].name}. ${parts.join('; ')}.`;
}

export async function mountConeLabPanel(container, { onOpenSource } = {}) {
  addStylesheet();

  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let world = 'street';
  let crowd = 0;
  let original = []; // the events as they were when the list was made
  let events = []; // the same events, after dragging
  let list = readList([]);
  let change = { ...NO_CHANGE };
  let view = { ...VIEW_FRONT };
  let selected = 4;
  let step = 'move';
  let own = false; // the visitor has changed more than the example says
  let fit = REACH + 0.4;
  let size = { w: 0, h: 0 };
  let drag = null;
  let frame = 0;
  let paused = false;
  let tween = null;

  const card = (title) => {
    const section = el('section', 'lab-card cn-card');
    section.append(el('h3', 'cn-title', title));
    return section;
  };
  const paragraph = (text, className = 'cn-p') => el('p', className, text);

  /* Introduction and picture */

  const main = card('STATEMENT · FINITE SAMPLE');
  const formula = (...lines) => {
    const node = el('div', 'cn-formula');
    for (const text of lines) node.append(el('div', '', text));
    return node;
  };
  main.append(
    tip(formula(
      'x ≼ y  :⇔  x⁰ ≤ y⁰ ∧ η(y − x, y − x) ≤ 0,  η = diag(−1, 1, 1, 1)',
      'f : ℝ⁴ ≃ ℝ⁴.  (∀ x y, f x ≼ f y ↔ x ≼ y)  ⇔  ∃ c > 0, L ∈ O↑(1,3), a ∈ ℝ⁴, ∀ x, f x = c · L x + a'
    ), 'lab.cone.statement'),
    paragraph('Neither continuity nor linearity of f is assumed. In 1+1 dimensions the statement is false. Below, both cases on a finite sample of events: apply f and count the ordered pairs whose relation changes.', 'cn-p cn-wide')
  );
  const steps = el('div', 'cn-row cn-steps');
  steps.setAttribute('role', 'group');
  steps.setAttribute('aria-label', 'Examples');
  const stepButtons = new Map();
  for (const { key, label, tipKey } of STEPS) {
    const node = tip(button(label, () => goTo(key), 'cn-chip'), tipKey);
    stepButtons.set(key, node);
    steps.append(node);
  }
  const stepText = paragraph('', 'cn-p cn-step-text');
  stepText.id = 'cn-step';
  stepText.setAttribute('aria-live', 'polite');

  const score = tip(el('div', 'cn-score'), 'lab.cone.counter');
  score.id = 'cn-score';
  score.setAttribute('role', 'status');
  const scoreMain = el('span', 'cn-score-main');
  const scoreNote = el('span', 'cn-score-note');
  score.append(scoreMain, scoreNote);

  const picture = svg('svg', { class: 'cn-svg', id: 'cn-picture', role: 'group', 'aria-label': 'Spacetime diagram of the events, t upwards, x to the right' });
  const defs = svg('defs');
  for (const kind of ['plain', 'near', 'light']) {
    const marker = svg('marker', { id: `cn-arrow-${kind}`, viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 8, markerHeight: 8, markerUnits: 'userSpaceOnUse', orient: 'auto' });
    marker.append(svg('path', { d: 'M0 0.5L8 4L0 7.5Z', class: `cn-head-${kind}` }));
    defs.append(marker);
  }
  const path = (className) => svg('path', { class: className });
  const layers = {
    floor: path('cn-floor'),
    field: path('cn-field'),
    cone: path('cn-cone'),
    grid: path('cn-grid'),
    clock: path('cn-clock'),
    stems: path('cn-stems'),
    crowd: path('cn-crowd'),
  };
  const arrowLayer = svg('g', { 'aria-hidden': 'true' });
  const lost = path('cn-lost');
  const gained = path('cn-gained');
  const labels = svg('g', { 'aria-hidden': 'true' });
  const timeLabel = svg('text', { class: 'cn-axis', x: 8, y: 16 }, 't ↑');
  const placeLabel = svg('text', { class: 'cn-axis', 'text-anchor': 'end' }, 'x →');
  labels.append(timeLabel, placeLabel);
  const dotLayer = svg('g');
  picture.append(defs, ...Object.values(layers), arrowLayer, lost, gained, labels, dotLayer);
  const arrows = EVENTS.flatMap((_, i) => EVENTS.map((__, j) => ({ i, j }))).filter(({ i, j }) => i !== j).map(({ i, j }) => {
    const node = svg('path', { class: 'cn-arrow', 'data-pair': EVENTS[i].name + EVENTS[j].name });
    arrowLayer.append(node);
    return { i, j, node };
  });
  const dots = EVENTS.map(({ name }, i) => {
    const node = svg('g', { class: 'cn-dot', id: `cn-dot-${name}`, tabindex: 0, role: 'button' });
    node.append(svg('circle', { r: 15, class: 'cn-ring' }), svg('circle', { r: 10, class: 'cn-disc' }), svg('text', { class: 'cn-name', 'text-anchor': 'middle', y: 4 }, name));
    node.addEventListener('focus', () => select(i));
    node.addEventListener('click', () => select(i));
    node.addEventListener('keydown', (event) => moveByKey(event, i));
    dotLayer.append(node);
    return node;
  });
  const about = paragraph('', 'cn-p cn-about');
  about.id = 'cn-about';
  about.setAttribute('aria-live', 'polite');

  const pairTable = tip(el('table', 'cn-table cn-pairs'), 'lab.cone.interval');
  pairTable.id = 'cn-pairs';
  const pairHead = el('tr');
  const pairName = el('th');
  pairName.scope = 'col';
  pairHead.append(pairName);
  for (const text of ['Δt', '|Δx|', 'η(Δ, Δ)', 'relation']) {
    const cell = el('th', '', text);
    cell.scope = 'col';
    pairHead.append(cell);
  }
  const pairTop = el('thead');
  pairTop.append(pairHead);
  const pairBody = el('tbody');
  const pairRows = EVENTS.slice(1).map(() => {
    const row = el('tr');
    const head = el('th');
    head.scope = 'row';
    const cells = [el('td'), el('td'), el('td'), el('td')];
    row.append(head, ...cells);
    pairBody.append(row);
    return { head, cells };
  });
  pairTable.append(pairTop, pairBody);

  const legend = el('ul', 'cn-legend');
  const key = (kind, text, d = 'M1 5H24') => {
    const item = el('li');
    const sample = svg('svg', { class: 'cn-sample', viewBox: '0 0 26 10', 'aria-hidden': 'true' });
    sample.append(svg('path', { d, class: kind }));
    item.append(sample, el('span', '', text));
    legend.append(item);
  };
  key('cn-arrow', 'p ≼ q, timelike');
  key('cn-arrow is-light', 'p ≼ q, null');
  key('cn-gained', 'relation gained', 'M1 5H24M17 1L24 5L17 9');
  key('cn-lost', 'relation lost');
  const help = paragraph('Grid: 1 s by 1 light-second, speed of light 1. Dotted: worldline x = 1.5. Keys: Tab selects an event, arrow keys move it by 0.1, with Shift by 0.5, Page Up and Page Down change y.', 'cn-note cn-help');

  /* Controls */

  const sliders = new Map();
  function slider(name, label, tipKey, { min, max, by, read, write, show }) {
    const row = tip(el('label', 'cn-slider'), tipKey);
    const head = el('span', 'cn-slider-head');
    const value = el('span', 'cn-slider-value');
    head.append(el('span', '', label), value);
    const input = el('input');
    input.type = 'range';
    input.id = `cn-${name}`;
    Object.assign(input, { min, max, step: by });
    input.addEventListener('input', () => {
      finishTween();
      write(Number(input.value));
      if (name !== 'around') own = true;
      refresh();
    });
    row.append(head, input);
    sliders.set(name, { row, input, value, read, show });
    return row;
  }
  const toggles = new Map();
  function toggle(name, label, tipKey, isOn, action) {
    const node = tip(button(label, () => {
      finishTween();
      own = true;
      action();
    }, 'cn-chip'), tipKey);
    node.id = `cn-${name}`;
    toggles.set(name, { node, isOn });
    return node;
  }
  const ofChange = (name) => ({ read: () => change[name], write: (value) => (change[name] = value) });
  const decimals = (digits) => (value) => number(value, digits);
  const degrees = (value) => `${number(value, 0)}°`;

  const keeps = el('div', 'cn-group');
  keeps.append(
    el('h4', 'cn-label', 'f x = c · L x + a'),
    slider('speed', 'Boost β along x', 'lab.cone.beta', { min: -FAST, max: FAST, by: 0.05, ...ofChange('speed'), show: decimals(2) }),
    slider('size', 'Dilation c', 'lab.cone.dilation', { min: 0.5, max: 1.5, by: 0.05, ...ofChange('size'), show: decimals(2) }),
    slider('shift-x', 'Translation a¹', 'lab.cone.translation', { min: -2, max: 2, by: 0.1, ...ofChange('shiftX'), show: decimals(1) }),
    slider('shift-t', 'Translation a⁰', 'lab.cone.translation', { min: -2, max: 2, by: 0.1, ...ofChange('shiftT'), show: decimals(1) }),
    slider('turn', 'Rotation in the xy plane', 'lab.cone.rotation', { min: -180, max: 180, by: 5, read: () => (change.turn * 180) / Math.PI, write: (v) => (change.turn = (v * Math.PI) / 180), show: degrees })
  );
  const mirrorRow = el('div', 'cn-row');
  mirrorRow.append(toggle('mirror', 'PARITY x ↦ −x', 'lab.cone.parity', () => change.mirror < 0, () => animate({ change: { ...change, mirror: -change.mirror } })));
  keeps.append(mirrorRow);

  const breaks = el('div', 'cn-group');
  breaks.append(
    el('h4', 'cn-label', 'NOT OF THIS FORM'),
    slider('stretch', 'k in u ↦ sinh(ku)/k', 'lab.cone.sinh', { min: 0, max: FULL_STRETCH, by: 0.025, ...ofChange('stretch'), show: decimals(3) })
  );
  const breakRow = el('div', 'cn-row');
  breakRow.append(
    toggle('everyday', 'GALILEI BOOST', 'lab.cone.galilei', () => change.everyday > 0, () => {
      const on = change.everyday === 0;
      animate({ change: { ...change, everyday: on ? 1 : 0, speed: on && change.speed === 0 ? FAST : change.speed } });
    }),
    toggle('flow', 'TIME REVERSAL t ↦ −t', 'lab.cone.reversal', () => change.flow < 0, () => animate({ change: { ...change, flow: -change.flow } }))
  );
  breaks.append(
    breakRow,
    paragraph('Galilei: t′ = t, x′ = x − βt, η not kept. Time reversal keeps η and reverses ≼: L ∈ O(1,3) \\ O↑(1,3).', 'cn-note')
  );

  const scene = el('div', 'cn-group');
  const sceneRow = el('div', 'cn-row');
  const crowdButton = tip(button('', () => {
    crowd = (crowd + 1) % CROWDS.length;
    const kept = events.slice(0, EVENTS.length);
    makeList();
    events.splice(0, EVENTS.length, ...kept);
    refresh();
  }), 'lab.cone.sample');
  crowdButton.id = 'cn-more';
  const resetButton = button('RESET', () => goTo(step));
  resetButton.id = 'cn-reset';
  sceneRow.append(
    crowdButton,
    toggle('world', 'ADD y (2+1)', 'lab.cone.plane', () => world === 'plane', () => {
      setWorld(world === 'plane' ? 'street' : 'plane');
      animate({ change: { ...change, turn: 0 }, view: world === 'plane' ? VIEW_3D : VIEW_FRONT });
    }),
    resetButton
  );
  scene.append(
    el('h4', 'cn-label', 'SAMPLE'),
    sceneRow,
    slider('around', 'Azimuth of the view', 'lab.cone.azimuth', { min: -90, max: 90, by: 5, read: () => (view.around * 180) / Math.PI, write: (v) => (view.around = (v * Math.PI) / 180), show: degrees })
  );
  const planeNote = paragraph('The 2+1 view is not what Lean proves: isCausalIso_iff is about 3+1, the counterexample about 1+1. PhysProof has no theorem for 2+1.', 'cn-note');
  planeNote.id = 'cn-plane-note';
  scene.append(planeNote);

  const stage = el('div', 'cn-stage');
  const left = el('div', 'cn-left');
  left.append(score, picture, legend, about, pairTable, help);
  const right = el('div', 'cn-right');
  right.append(stepText, scene, keeps, breaks);
  stage.append(left, right);
  main.append(steps, stage, paragraph('The picture is an illustration in floating-point numbers. No proof covers it.', 'cn-note'));

  /* Text */

  const facts = (rows) => {
    const node = el('dl', 'cn-facts');
    for (const [name, text] of rows) node.append(el('dt', '', name), el('dd', '', text));
    return node;
  };

  const theorem = card('LEAN STATEMENTS');
  theorem.append(facts([
    ['isCausalIso_iff', 'The equivalence above. IsOrthochronousLorentz L: L is linear, η(L v, L w) = η(v, w), (L e₀)⁰ > 0. So reflections of space are included and time reversal is not.'],
    ['isCausalIso_iff_chronological', 'The same class of maps for Zeeman’s strict order: x ≪ y :⇔ x⁰ < y⁰ ∧ η(y − x, y − x) < 0.'],
    ['exists_plane_causalIso_not_affine', 'A bijection of ℝ¹⁺¹ that keeps ≼ and ≪ in both directions and is not affine: (u, v) ↦ (sinh u, v).'],
    ['planePrecedes_iff_minkowski', 'The order of ℝ¹⁺¹ is the one of ℝ¹⁺³ on the slice y = z = 0.'],
    ['Axioms', 'propext, Classical.choice, Quot.sound'],
  ]));
  const open = button('OPEN THE PROOF IN LEAN', () => onOpenSource?.(MODULE));
  open.id = 'cn-source';
  open.dataset.leanMod = MODULE;
  const openRow = el('div', 'cn-row');
  openRow.append(open);
  theorem.append(openRow);

  const how = tip(card('PROOF CHAIN'), 'lab.cone.chain');
  how.append(facts([
    ['orthogonal_iff_not_chronological', 'For n future null: η(p − x, n) = 0 ⇔ no point of the line x + ℝn is ≪-related to p. So f maps null hyperplanes to null hyperplanes.'],
    ['IsCausalIso.parallel', 'f(y + n) − f(y) = c · (f(x + n) − f(x)): parallel null lines stay parallel.'],
    ['IsCausalIso.step_add', 'For null m, n with η(m, n) ≠ 0, the step along n is the same at x and at x + m.'],
    ['IsCausalIso.step_const', 'Hence f(x + n) − f(x) doesn’t depend on x. Null vectors generate (ℝ⁴, +).'],
    ['IsCausalIso.map_add_sub', 'f(x + v) − f(x) = f(v) − f(0) for all v: f − f(0) is additive.'],
    ['IsCausalIso.continuous', 'The order fixes the topology, so f − f(0) is ℝ-linear (exists_linear).'],
    ['conformal_of_null', 'A linear map that keeps null vectors null satisfies η(F v, F w) = −η(F e₀, F e₀) · η(v, w). The factor is c².'],
  ]));

  const limits = card('SCOPE');
  limits.append(facts([
    ['Assumed', 'f is bijective on all of ℝ⁴, and f x ≼ f y ↔ x ≼ y for all pairs.'],
    ['Not covered', '2+1 dimensions; open subsets of ℝ⁴; curved Lorentzian manifolds; maps with x ≼ y → f x ≼ f y only.'],
    ['Not fixed by ≼', 'The dilation c, so no unit of length or time.'],
    ['Kind of claim', 'A theorem about the spacetime of special relativity, not a measurement.'],
  ]));

  const sources = card('REFERENCES');
  const references = el('ul', 'cn-limits');
  for (const [text, label, href] of [
    ['A. D. Alexandrov, V. V. Ovchinnikova, 1953 (in Russian). Survey of Alexandrov’s work: ', 'utep.edu ↗', 'https://www.cs.utep.edu/vladik/1998/olg98-4.pdf'],
    ['E. C. Zeeman, Causality Implies the Lorentz Group, J. Math. Phys. 5, 490 (1964): ', 'doi ↗', 'https://doi.org/10.1063/1.1704140'],
    ['A. D. Alexandrov, A Contribution to Chronogeometry, Canad. J. Math. 19, 1119 (1967): ', 'doi ↗', 'https://doi.org/10.4153/CJM-1967-102-6'],
  ]) {
    const item = el('li', '', text);
    const link = el('a', 'cn-link', label);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener';
    item.append(link);
    references.append(item);
  }
  sources.append(references, paragraph('We found no finished formal proof elsewhere, but our search was not complete.', 'cn-note'));

  /* Plain explanations, closed until someone opens them */

  const plain = el('details', 'lab-card cn-card cn-plain');
  plain.id = 'cn-plain';
  plain.append(el('summary', 'cn-title', 'IN PLAIN WORDS'));
  const everyday = el('section', 'cn-group');
  everyday.append(el('h4', 'cn-label', 'MESSENGERS'));
  everyday.append(
    paragraph('Imagine a list of everything that ever happens, without places or times. For each pair of events it only says whether the first can influence the second. This list fixes the whole map of flat spacetime with three directions of space. Only the scale, the starting point, the directions and the steady speed of the observer stay open.'),
    paragraph('Think of a town where news travels by messengers who all have the same top speed. You do not know the streets. You only know who could have heard which news from whom. If news from one house reaches another only just in time, the messenger had no moment to spare and took the straight way. Every stop on the way lies on that one line.'),
    paragraph('Light is the fastest messenger there is. If only light can get from one event to another in time, everything that can happen in between lies on a single line. So the list shows where the light rays run, and the light rays hold the rest of the map in place.')
  );

  const example = el('section', 'cn-group');
  example.append(el('h4', 'cn-label', 'A SNAP, A LAMP, A BELL AND A CLOCK'));
  example.append(paragraph('You snap your fingers here and now. Exactly 5 seconds later, a lamp lights up 3 light-seconds along the road and 4 across, a bell rings 3 along the road, and a clock strikes 6 along the road. A rocket passes you along the road at the moment of the snap. What does its crew measure?'));
  let rocket = FAST;
  const rocketRow = el('label', 'cn-slider cn-rocket');
  const rocketHead = el('span', 'cn-slider-head');
  const rocketValue = el('span', 'cn-slider-value');
  rocketHead.append(el('span', '', 'Speed of the rocket'), rocketValue);
  const rocketInput = el('input');
  rocketInput.type = 'range';
  rocketInput.id = 'cn-rocket';
  Object.assign(rocketInput, { min: 0, max: 0.8, step: 0.05, value: rocket });
  rocketInput.addEventListener('input', () => {
    rocket = Number(rocketInput.value);
    drawExample();
  });
  rocketRow.append(rocketHead, rocketInput);
  const table = el('table', 'cn-table');
  table.id = 'cn-table';
  const headRow = el('tr');
  for (const text of ['Event', 'Time', 'Distance', 'Can your snap influence it?']) {
    const cell = el('th', '', text);
    cell.scope = 'col';
    headRow.append(cell);
  }
  const thead = el('thead');
  thead.append(headRow);
  const tbody = el('tbody');
  const exampleRows = [['Lamp', { t: 5, x: 3, y: 4 }], ['Bell', { t: 5, x: 3, y: 0 }], ['Clock', { t: 5, x: 6, y: 0 }]].map(([name, event]) => {
    const row = el('tr');
    const head = el('th', '', name);
    head.scope = 'row';
    const cells = [el('td'), el('td'), el('td')];
    row.append(head, ...cells);
    tbody.append(row);
    return { event, cells };
  });
  table.append(thead, tbody);
  example.append(
    rocketRow,
    table,
    paragraph('The rule behind every answer is short: an event can influence a later one if the time between them is at least the distance between them. At 60% of the speed of light, the crew counts time as 1.25 × (time − 0.6 × way along the road). For the bell that is 1.25 × (5 − 1.8) = 4 seconds, and the distance is 0. The numbers change with the speed, but time² − distance² does not: it stays 0 for the lamp, 16 for the bell and −11 for the clock. So the last column never changes.')
  );

  const history = el('section', 'cn-group');
  history.append(
    el('h4', 'cn-label', 'HISTORY'),
    paragraph('Einstein derived the rules that translate between observers in steady motion in 1905, from the constant speed of light. They are named after Hendrik Lorentz. In 1950 the Russian geometer A. D. Alexandrov announced that the order of cause and effect already contains them. He published the theorem with V. V. Ovchinnikova in 1953. In 1964 the British mathematician E. C. Zeeman found it independently.')
  );

  const pair = (className, ...sections) => {
    const node = el('div', className);
    node.append(...sections);
    return node;
  };
  plain.append(pair('cn-pair', pair('cn-group', everyday, history), example));
  const root = el('div', 'cn-root');
  root.append(main, pair('cn-pair', theorem, how), pair('cn-pair', limits, sources), plain);
  container.replaceChildren(root);

  /* Actions */

  function makeList() {
    const flat = world === 'street';
    original = [...EVENTS, ...extraEvents(CROWDS[crowd])].map((event) => ({ ...event, y: flat ? 0 : event.y }));
    events = original.map((event) => ({ ...event }));
    list = readList(original);
  }

  function setWorld(next) {
    world = next;
    makeList();
  }

  function goTo(name) {
    finishTween();
    step = name;
    own = false;
    if (name !== 'plane') selected = 4;
    const wasPlane = world === 'plane';
    crowd = 0;
    setWorld(name === 'plane' ? 'plane' : 'street');
    if (!wasPlane && world === 'plane') view = { ...VIEW_FRONT };
    animate({
      change: { ...NO_CHANGE, speed: name === 'observer' ? FAST : 0, stretch: name === 'stretch' || name === 'plane' ? FULL_STRETCH : 0 },
      view: world === 'plane' ? VIEW_3D : VIEW_FRONT,
    });
  }

  function select(index) {
    if (selected === index) return;
    selected = index;
    refresh();
  }

  function moveByKey(event, index) {
    const by = event.shiftKey ? 5 * SNAP : SNAP;
    const move = { ArrowLeft: { x: -by }, ArrowRight: { x: by }, ArrowUp: { t: by }, ArrowDown: { t: -by } }[event.key]
      ?? (world === 'plane' ? { PageUp: { y: by }, PageDown: { y: -by } }[event.key] : undefined);
    if (event.key === 'Enter' || event.key === ' ') select(index);
    else if (!move || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    if (!move) return;
    finishTween();
    const limit = REACH + 0.4;
    for (const [axis, value] of Object.entries(move)) events[index][axis] = Math.max(-limit, Math.min(limit, round(events[index][axis] + value)));
    if (step !== 'move') own = true;
    refresh();
  }

  /** Changes `change` and `view` gradually. Who prefers less motion sees the end at once. */
  function animate(target) {
    const from = { change: { ...change }, view: { ...view } };
    const to = { change: { ...change, ...target.change }, view: { ...view, ...target.view } };
    tween = { from, to, start: performance.now() };
    if (still.matches || paused) finishTween();
    refresh();
  }
  function finishTween() {
    if (!tween) return;
    change = { ...tween.to.change };
    view = { ...tween.to.view };
    tween = null;
  }
  function advanceTween(now) {
    const part = Math.min(1, Math.max(0, (now - tween.start) / TWEEN_MS));
    if (part === 1) return finishTween();
    const eased = part * part * (3 - 2 * part);
    const mix = (a, b) => Object.fromEntries(Object.keys(b).map((name) => [name, a[name] + (b[name] - a[name]) * eased]));
    change = mix(tween.from.change, tween.to.change);
    view = mix(tween.from.view, tween.to.view);
    // Half a mirror image would be a flat map, with other answers. So these two change at once.
    for (const name of ['mirror', 'flow']) change[name] = tween.to.change[name];
  }

  function refresh() {
    if (frame || paused) return;
    frame = requestAnimationFrame((now) => {
      frame = 0;
      if (tween) advanceTween(now);
      draw();
      if (tween) refresh();
    });
  }

  /* Pointer: the nearest event within reach is dragged. Beside the events, a sideways drag walks around the picture. */

  const local = (event) => {
    const box = picture.getBoundingClientRect();
    return { px: event.clientX - box.left, py: event.clientY - box.top };
  };
  function nearest({ px, py }) {
    let best = -1;
    let bestDistance = 26;
    events.slice(0, EVENTS.length).forEach((event, i) => {
      const at = project(moveEvent(event, change));
      const distance = Math.hypot(at.px - px, at.py - py);
      if (distance < bestDistance) [best, bestDistance] = [i, distance];
    });
    return best;
  }
  picture.addEventListener('touchstart', (event) => {
    if (event.touches.length === 1 && nearest(local(event.touches[0])) >= 0) event.preventDefault();
  }, { passive: false });
  picture.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag) return;
    finishTween();
    const at = local(event);
    const index = nearest(at);
    if (index < 0 && world === 'street') return;
    event.preventDefault();
    picture.setPointerCapture(event.pointerId);
    if (index >= 0) {
      const point = moveEvent(events[index], change);
      const shown = project(point);
      drag = { id: event.pointerId, index, point, dx: shown.px - at.px, dy: shown.py - at.py };
      selected = index;
      dots[index].focus({ preventScroll: true });
    } else drag = { id: event.pointerId, index: -1, x: at.px, around: view.around };
    picture.classList.add('is-dragging');
    refresh();
  });
  picture.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const at = local(event);
    if (drag.index < 0) view.around = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, drag.around + (at.px - drag.x) * 0.008));
    else {
      const margin = 12;
      const px = Math.max(margin, Math.min(size.w - margin, at.px + drag.dx));
      const py = Math.max(margin, Math.min(size.h - margin, at.py + drag.dy));
      const back = moveBack(unproject(px, py, drag.point), change);
      const limit = REACH + 2;
      const place = (value) => Math.max(-limit, Math.min(limit, round(value)));
      Object.assign(events[drag.index], { t: place(back.t), x: place(back.x), y: world === 'plane' ? place(back.y) : 0 });
      if (step !== 'move') own = true;
    }
    refresh();
  });
  const endDrag = (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    drag = null;
    picture.classList.remove('is-dragging');
    refresh();
  };
  picture.addEventListener('pointerup', endDrag);
  picture.addEventListener('pointercancel', endDrag);
  picture.addEventListener('lostpointercapture', endDrag);

  /* Drawing */

  /** Parallel projection. Seen from the front it is the plain picture of the street. */
  function project({ t, x, y }) {
    const unit = Math.min(size.w, size.h) / 2 / fit;
    const across = x * Math.cos(view.around) + y * Math.sin(view.around);
    const depth = y * Math.cos(view.around) - x * Math.sin(view.around);
    return { px: size.w / 2 + unit * across, py: size.h / 2 - unit * (t * Math.cos(view.above) + depth * Math.sin(view.above)) };
  }
  /** The point under these pixels that is as far away from the viewer as `like`. */
  function unproject(px, py, like) {
    const unit = Math.min(size.w, size.h) / 2 / fit;
    const depth = like.y * Math.cos(view.around) - like.x * Math.sin(view.around);
    const across = (px - size.w / 2) / unit;
    return {
      t: ((size.h / 2 - py) / unit - depth * Math.sin(view.above)) / Math.cos(view.above),
      x: across * Math.cos(view.around) - depth * Math.sin(view.around),
      y: across * Math.sin(view.around) + depth * Math.cos(view.around),
    };
  }
  const line = (points, close = false) => `${points.map(project).map(({ px, py }, i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join('')}${close ? 'Z' : ''}`;
  /** A line between two dots that ends at their edges. */
  function between(a, b, gap = 12) {
    const [from, to] = [project(a), project(b)];
    const length = Math.hypot(to.px - from.px, to.py - from.py);
    if (length < 2 * gap + 2) return '';
    const [ex, ey] = [((to.px - from.px) / length) * gap, ((to.py - from.py) / length) * gap];
    return `M${(from.px + ex).toFixed(1)} ${(from.py + ey).toFixed(1)}L${(to.px - ex).toFixed(1)} ${(to.py - ey).toFixed(1)}`;
  }

  /** The same with a head of its own: a marker would only appear at the last of many arrows in one path. */
  function arrowBetween(a, b) {
    const shaft = between(a, b, 11);
    if (!shaft) return '';
    const [x0, y0, x1, y1] = shaft.match(/-?[\d.]+/g).map(Number);
    const angle = Math.atan2(y1 - y0, x1 - x0);
    const barb = (turn) => `${(x1 - 9 * Math.cos(angle + turn)).toFixed(1)} ${(y1 - 9 * Math.sin(angle + turn)).toFixed(1)}`;
    return `${shaft}M${barb(0.45)}L${x1} ${y1}L${barb(-0.45)}`;
  }

  /** The old map: lines of equal time and of equal place on the street, moved like the events. */
  function drawGrid() {
    const curved = change.stretch > 0;
    const pieces = curved ? 24 : 1;
    const along = (make) => Array.from({ length: pieces + 1 }, (_, i) => moveEvent({ y: 0, ...make(-REACH + (2 * REACH * i) / pieces) }, change));
    let d = '';
    for (let k = -REACH; k <= REACH; k++) d += line(along((s) => ({ t: k, x: s }))) + line(along((s) => ({ t: s, x: k })));
    layers.grid.setAttribute('d', d);
    layers.clock.setAttribute('d', line(along((s) => ({ t: s, x: CLOCK_PLACE }))));
  }

  /** What the selected event can influence, and what can influence it. */
  function drawCone(at) {
    const reach = 2.2;
    if (view.above === 0) {
      const far = 3 * fit;
      const side = (dt, dx) => ({ t: at.t + dt, x: at.x + dx, y: at.y });
      layers.cone.setAttribute('d', line([side(far, -far), at, side(far, far)]) + line([side(-far, -far), at, side(-far, far)]));
      return;
    }
    let d = '';
    for (const way of [-1, 1]) {
      const rim = Array.from({ length: 24 }, (_, i) => ({ t: at.t + way * reach, x: at.x + reach * Math.cos((i * Math.PI) / 12), y: at.y + reach * Math.sin((i * Math.PI) / 12) }));
      d += line(rim, true);
      for (let i = 0; i < 24; i += 2) d += line([at, rim[i]]);
    }
    layers.cone.setAttribute('d', d);
  }

  function drawFloor(points) {
    if (world === 'street') {
      layers.floor.setAttribute('d', '');
      layers.stems.setAttribute('d', '');
      placeLabel.removeAttribute('display');
      return;
    }
    placeLabel.setAttribute('display', 'none');
    const t = -fit * 0.8;
    let d = '';
    for (let k = -3; k <= 3; k++) d += line([{ t, x: k, y: -3 }, { t, x: k, y: 3 }]) + line([{ t, x: -3, y: k }, { t, x: 3, y: k }]);
    layers.floor.setAttribute('d', d);
    layers.stems.setAttribute('d', points.slice(0, EVENTS.length).map((p) => line([p, { ...p, t }])).join(''));
  }

  function drawPicture(points, wrong) {
    const named = points.slice(0, EVENTS.length);
    drawGrid();
    drawCone(points[selected]);
    drawFloor(points);
    const keepsLight = world === 'street' && change.everyday === 0 && change.flow === 1;
    const field = keepsLight ? freeField(events, original, selected) : null;
    layers.field.setAttribute('d', field ? line(field.map((corner) => moveEvent(corner, change)), true) : '');
    layers.crowd.setAttribute('d', points.slice(EVENTS.length).map(project).map(({ px, py }) => `M${px.toFixed(1)} ${py.toFixed(1)}h0`).join(''));
    const wrongPairs = new Set([...wrong.gained, ...wrong.lost].map(([i, j]) => i * points.length + j));
    for (const { i, j, node } of arrows) {
      const kind = influence(named[i], named[j]);
      const visible = kind !== 'none' && !wrongPairs.has(i * points.length + j);
      node.setAttribute('d', visible ? between(named[i], named[j]) : '');
      node.classList.toggle('is-light', kind === 'light');
      node.classList.toggle('is-near', i === selected || j === selected);
    }
    gained.setAttribute('d', wrong.gained.map(([i, j]) => arrowBetween(points[i], points[j])).join(''));
    lost.setAttribute('d', wrong.lost.map(([i, j]) => between(points[i], points[j], 11)).join(''));
    named.forEach((point, i) => {
      const { px, py } = project(point);
      dots[i].setAttribute('transform', `translate(${px.toFixed(1)} ${py.toFixed(1)})`);
      dots[i].classList.toggle('is-selected', i === selected);
      dots[i].setAttribute('aria-pressed', String(i === selected));
      const beside = world === 'plane' ? `, y ${number(point.y, 1)}` : '';
      dots[i].setAttribute('aria-label', `Event ${EVENTS[i].name}: t ${number(point.t, 1)}, x ${number(point.x, 1)}${beside}`);
    });
  }

  function drawControls() {
    for (const { input, value, read, show } of sliders.values()) {
      const now = read();
      if (document.activeElement !== input || Number(input.value) !== now) input.value = now;
      put(value, show(now));
      input.setAttribute('aria-valuetext', show(now));
    }
    for (const { node, isOn } of toggles.values()) {
      node.classList.toggle('active', isOn());
      node.setAttribute('aria-pressed', String(isOn()));
    }
    for (const name of ['turn', 'around']) sliders.get(name).row.hidden = world === 'street';
    planeNote.hidden = world === 'street';
    put(crowdButton, crowd + 1 < CROWDS.length ? `${EVENTS.length + CROWDS[crowd + 1]} EVENTS` : `${EVENTS.length} EVENTS`);
    for (const [name, node] of stepButtons) {
      node.classList.toggle('active', name === step && !own);
      node.setAttribute('aria-pressed', String(name === step && !own));
    }
    put(stepText, own ? OWN_MAP : STEPS.find(({ key: name }) => name === step).text);
  }

  function draw() {
    if (!size.w) return;
    const points = events.map((event) => moveEvent(event, change));
    if (!drag) fit = Math.max(REACH + 0.4, ...points.slice(0, EVENTS.length).map(({ t, x, y }) => Math.max(Math.abs(t), Math.hypot(x, y)) + 0.4));
    const wrong = compareWithList(points, list);
    drawPicture(points, wrong);
    drawControls();
    if (tween) return; // the texts wait for the end of the movement
    const count = wrong.gained.length + wrong.lost.length;
    score.classList.toggle('is-wrong', count > 0);
    put(scoreMain, `${count.toLocaleString('en-US')} of ${wrong.questions.toLocaleString('en-US')} relations changed`);
    put(scoreNote, count ? `${wrong.gained.length} gained, ${wrong.lost.length} lost` : 'f(p) ≼ f(q) ⇔ p ≼ q on this sample');
    put(about, describeEvent(points, selected));
    drawPairs(points);
  }

  /** The intervals between the selected event and the other seven. */
  function drawPairs(points) {
    const me = points[selected];
    put(pairName, `Δ from ${EVENTS[selected].name}`);
    EVENTS.filter((_, j) => j !== selected).forEach(({ name }, row) => {
      const other = points[EVENTS.findIndex((event) => event.name === name)];
      const [dt, dx, dy] = [other.t - me.t, other.x - me.x, other.y - me.y];
      const { kind, way } = relation(me, other);
      const { head, cells } = pairRows[row];
      put(head, name);
      put(cells[0], number(dt));
      put(cells[1], number(Math.hypot(dx, dy)));
      put(cells[2], kind === 'null' ? '0' : number(dx * dx + dy * dy - dt * dt));
      put(cells[3], `${kind} ${way}`.trim());
    });
  }

  function drawExample() {
    const answers = { light: 'Just barely, only by light', slower: 'Yes, with time to spare', none: 'No, even light is too slow' };
    put(rocketValue, `${number(100 * rocket, 0)}% of the speed of light`);
    rocketInput.setAttribute('aria-valuetext', rocketValue.textContent);
    for (const { event, cells } of exampleRows) {
      const seen = boost(event, rocket);
      put(cells[0], number(seen.t));
      put(cells[1], number(Math.hypot(seen.x, seen.y)));
      put(cells[2], answers[influence({ t: 0, x: 0, y: 0 }, seen)]);
    }
  }

  function fitPicture() {
    const box = picture.getBoundingClientRect();
    if (!box.width || (box.width === size.w && box.height === size.h)) return;
    size = { w: box.width, h: box.height };
    picture.setAttribute('viewBox', `0 0 ${size.w} ${size.h}`);
    placeLabel.setAttribute('x', size.w - 8);
    placeLabel.setAttribute('y', size.h - 9);
    refresh();
  }
  // In the next frame: a new size inside the callback is reported as an error.
  let fitting = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(fitting);
    fitting = requestAnimationFrame(fitPicture);
  });
  observer.observe(picture);

  makeList();
  drawControls();
  drawExample();

  return {
    setPaused(next) {
      if (paused === Boolean(next)) return;
      paused = Boolean(next);
      if (paused) {
        cancelAnimationFrame(frame);
        frame = 0;
        finishTween();
      } else refresh();
    },
    destroy() {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(fitting);
      observer.disconnect();
    },
  };
}
