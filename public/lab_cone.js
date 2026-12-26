// #lab/cone: which event can influence which, and which changes of the map keep every answer.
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
    label: '1. MOVE ONE EVENT',
    text: 'Drag event E. If an answer changes, a red line shows it. In the blue field, E can move without changing any answer. Press MORE EVENTS and the field shrinks. With every event there is, no single one could move at all.',
  },
  {
    key: 'observer',
    label: '2. CHANGE THE OBSERVER',
    text: 'This is the map of someone who passes at 60% of the speed of light. Times and distances are different, and every answer is the same. Light still runs at 45 degrees.',
  },
  {
    key: 'stretch',
    label: '3. STRETCH THE STREET',
    text: 'The light rays that run to the left are now spread unevenly. Those that run to the right have stayed. Every answer is still the same, but the line of a clock that stands still, through B, E and G, is bent. So with one direction of space, the list does not fix the map.',
  },
  {
    key: 'plane',
    label: '4. ADD A SECOND DIRECTION',
    text: 'Four of the eight events now lie beside the street, and the list was made again. The same stretch no longer works: it turns some answers from no to yes. Set it back to 0 and all answers are right again.',
  },
];
const OWN_MAP = 'This is your own map. The counter compares it with the list. START AGAIN brings back the last of the four examples.';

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
const round = (value) => Math.round(value * 10) / 10;
const number = (value, digits = 2) => (Math.abs(value) < 0.5 * 10 ** -digits ? '0' : String(Number(value.toFixed(digits))).replace('-', '−'));
const names = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0]);

function addStylesheet() {
  if (document.getElementById('lab-cone-css-link')) return;
  const link = el('link');
  link.id = 'lab-cone-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_cone.css');
  document.head.append(link);
}

/** One sentence on what the selected event can influence, on the map as it is now. */
export function describeEvent(points, index) {
  const me = points[index];
  const reaches = [];
  const byLight = [];
  const causes = [];
  const apart = [];
  EVENTS.forEach(({ name }, j) => {
    if (j === index) return;
    const forward = influence(me, points[j]);
    if (forward === 'slower') reaches.push(name);
    else if (forward === 'light') byLight.push(name);
    else if (influence(points[j], me) !== 'none') causes.push(name);
    else apart.push(name);
  });
  const parts = [];
  const { name } = EVENTS[index];
  if (reaches.length) parts.push(`${name} can influence ${names(reaches)}.`);
  if (byLight.length) parts.push(`${reaches.length ? 'Only light gets' : `Only light gets from ${name}`} to ${names(byLight)} in time.`);
  if (causes.length) parts.push(`${names(causes)} can influence ${name}.`);
  if (apart.length) parts.push(`Between ${name} and ${names(apart)}, even light is too slow in both directions.`);
  return parts.join(' ');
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

  const main = card('CAUSE AND EFFECT DRAW THE MAP');
  main.append(
    paragraph('Imagine a list of everything that ever happens. It names no places and no times. For each pair of events it answers one question: can the first influence the second? With three directions of space, this list fixes the whole map of flat spacetime. Only the scale, the starting point, the directions and the steady speed of the observer stay open.', 'cn-p cn-wide'),
    paragraph('Here are eight events and their 56 answers. Try to change the map without changing an answer.', 'cn-p cn-wide')
  );
  const steps = el('div', 'cn-row cn-steps');
  steps.setAttribute('role', 'group');
  steps.setAttribute('aria-label', 'Things to try');
  const stepButtons = new Map();
  for (const { key, label } of STEPS) {
    const node = button(label, () => goTo(key), 'cn-chip');
    stepButtons.set(key, node);
    steps.append(node);
  }
  const stepText = paragraph('', 'cn-p cn-step-text');
  stepText.id = 'cn-step';
  stepText.setAttribute('aria-live', 'polite');

  const score = el('div', 'cn-score');
  score.id = 'cn-score';
  score.setAttribute('role', 'status');
  const scoreMain = el('span', 'cn-score-main');
  const scoreNote = el('span', 'cn-score-note');
  score.append(scoreMain, scoreNote);

  const picture = svg('svg', { class: 'cn-svg', id: 'cn-picture', role: 'group', 'aria-label': 'Map of the events. Time runs up, the street runs from left to right.' });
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
  const timeLabel = svg('text', { class: 'cn-axis', x: 8, y: 16 }, 'TIME ↑');
  const placeLabel = svg('text', { class: 'cn-axis', 'text-anchor': 'end' }, 'ALONG THE STREET →');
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

  const legend = el('ul', 'cn-legend');
  const key = (kind, text, d = 'M1 5H24') => {
    const item = el('li');
    const sample = svg('svg', { class: 'cn-sample', viewBox: '0 0 26 10', 'aria-hidden': 'true' });
    sample.append(svg('path', { d, class: kind }));
    item.append(sample, el('span', '', text));
    legend.append(item);
  };
  key('cn-arrow', 'can influence');
  key('cn-arrow is-light', 'only light is fast enough');
  key('cn-gained', 'was no, is now yes', 'M1 5H24M17 1L24 5L17 9');
  key('cn-lost', 'was yes, is now no');
  const help = paragraph('One step of the grid is 1 second up and 1 light-second across. That is how far light gets in a second, about 300,000 km. By keyboard: go to an event with Tab and move it with the arrow keys, in larger steps with Shift.', 'cn-note cn-help');

  /* Controls */

  const sliders = new Map();
  function slider(name, label, { min, max, by, read, write, show }) {
    const row = el('label', 'cn-slider');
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
  function toggle(name, label, isOn, action) {
    const node = button(label, () => {
      finishTween();
      own = true;
      action();
    }, 'cn-chip');
    node.id = `cn-${name}`;
    toggles.set(name, { node, isOn });
    return node;
  }
  const percent = (value) => `${number(100 * value, 0)}%`;
  const ofChange = (name) => ({ read: () => change[name], write: (value) => (change[name] = value) });

  const keeps = el('div', 'cn-group');
  keeps.append(
    el('h4', 'cn-label', 'THESE KEEP EVERY ANSWER'),
    slider('speed', 'Speed of the observer', { min: -FAST, max: FAST, by: 0.05, ...ofChange('speed'), show: (v) => `${percent(v)} of light` }),
    slider('size', 'Scale', { min: 0.5, max: 1.5, by: 0.05, ...ofChange('size'), show: percent }),
    slider('shift-x', 'Shift along the street', { min: -2, max: 2, by: 0.1, ...ofChange('shiftX'), show: (v) => number(v, 1) }),
    slider('shift-t', 'Shift in time', { min: -2, max: 2, by: 0.1, ...ofChange('shiftT'), show: (v) => number(v, 1) }),
    slider('turn', 'Turn', { min: -180, max: 180, by: 5, read: () => (change.turn * 180) / Math.PI, write: (v) => (change.turn = (v * Math.PI) / 180), show: (v) => `${number(v, 0)}°` })
  );
  const mirrorRow = el('div', 'cn-row');
  mirrorRow.append(toggle('mirror', 'MIRROR', () => change.mirror < 0, () => animate({ change: { ...change, mirror: -change.mirror } })));
  keeps.append(mirrorRow);

  const breaks = el('div', 'cn-group');
  breaks.append(
    el('h4', 'cn-label', 'THESE NEED A CLOSER LOOK'),
    slider('stretch', 'Uneven stretch of light rays', { min: 0, max: 1, by: 0.05, read: () => change.stretch / FULL_STRETCH, write: (v) => (change.stretch = v * FULL_STRETCH), show: percent })
  );
  const breakRow = el('div', 'cn-row');
  breakRow.append(
    toggle('everyday', 'EVERYDAY RULE FOR SPEED', () => change.everyday > 0, () => {
      const on = change.everyday === 0;
      animate({ change: { ...change, everyday: on ? 1 : 0, speed: on && change.speed === 0 ? FAST : change.speed } });
    }),
    toggle('flow', 'TURN TIME AROUND', () => change.flow < 0, () => animate({ change: { ...change, flow: -change.flow } }))
  );
  breaks.append(
    breakRow,
    paragraph('In the everyday rule, all observers share one time, and only distances change. That is nearly right for cars and trains. For light it fails.', 'cn-note')
  );

  const scene = el('div', 'cn-group');
  const sceneRow = el('div', 'cn-row');
  const crowdButton = button('', () => {
    crowd = (crowd + 1) % CROWDS.length;
    const kept = events.slice(0, EVENTS.length);
    makeList();
    events.splice(0, EVENTS.length, ...kept);
    refresh();
  });
  crowdButton.id = 'cn-more';
  const resetButton = button('START AGAIN', () => goTo(step));
  resetButton.id = 'cn-reset';
  sceneRow.append(
    crowdButton,
    toggle('world', 'SECOND DIRECTION', () => world === 'plane', () => {
      setWorld(world === 'plane' ? 'street' : 'plane');
      animate({ change: { ...change, turn: 0 }, view: world === 'plane' ? VIEW_3D : VIEW_FRONT });
    }),
    resetButton
  );
  scene.append(
    el('h4', 'cn-label', 'THE EVENTS'),
    sceneRow,
    slider('around', 'Walk around the picture', { min: -90, max: 90, by: 5, read: () => (view.around * 180) / Math.PI, write: (v) => (view.around = (v * Math.PI) / 180), show: (v) => `${number(v, 0)}°` })
  );
  const planeNote = paragraph('This view shows two directions of space. The proof in Lean is for three. It says nothing about two.', 'cn-note');
  planeNote.id = 'cn-plane-note';
  scene.append(planeNote);

  const stage = el('div', 'cn-stage');
  const left = el('div', 'cn-left');
  left.append(score, picture, about, legend, help);
  const right = el('div', 'cn-right');
  right.append(stepText, scene, keeps, breaks);
  stage.append(left, right);
  main.append(steps, stage, paragraph('The picture is an illustration. Your browser computes it with ordinary rounded numbers, and no proof covers the picture itself.', 'cn-note'));

  /* Text */

  const everyday = card('AN EVERYDAY PICTURE');
  everyday.append(
    paragraph('Think of a town where news travels by messengers who all have the same top speed. You do not know the streets. You only know who could have heard which news from whom. If news from one house reaches another only just in time, the messenger had no moment to spare and took the straight way. Every stop on the way lies on that one line.'),
    paragraph('Light is the fastest messenger there is. If only light can get from one event to another in time, everything that can happen in between lies on a single line. So the list shows where the light rays run, and the light rays hold the rest of the map in place.')
  );

  const example = card('TRY IT WITH NUMBERS');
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

  const theorem = card('WHAT THE THEOREM SAYS');
  theorem.append(
    paragraph('Take any rearrangement of all events of flat spacetime, with three directions of space, that gives each event exactly one new position and uses every position. Suppose that it keeps the answer for every pair, both yes and no. Then it is one of these, or several of them combined: a change of steady speed, a turn, a mirror image, a shift, or a change of scale. The other way round, each of these keeps every answer.'),
    paragraph('Nobody has to assume that the rearrangement is smooth or keeps lines straight. That follows.'),
    paragraph('With one direction of space it fails. PhysProof proves this too, with a stretch like the one in step 3: it changes t + x to sinh(t + x), and leaves t − x alone. The picture shows the same stretch on another scale, so that it fits.')
  );
  const how = card('HOW THE PROOF WORKS');
  how.append(
    paragraph('The order alone picks out the light rays. For each light ray, some events can neither influence any point of the ray nor be influenced by one, unless by light. They form a flat slice that contains the ray, and these slices show that parallel light rays stay parallel. Steps along two light rays can be taken in either order, so equal steps stay equal. The order also rules out jumps. Together this keeps straight lines straight, and the list then leaves only the changes named above.')
  );

  const history = card('A SHORT HISTORY');
  history.append(
    paragraph('Einstein derived the rules that translate between observers in steady motion in 1905, from the constant speed of light. They are named after Hendrik Lorentz. In 1950 the Russian geometer A. D. Alexandrov announced that the order of cause and effect already contains them. He published the theorem with V. V. Ovchinnikova in 1953, in Russian. In 1964 the British mathematician E. C. Zeeman found it independently and published “Causality Implies the Lorentz Group”.'),
    paragraph('We found no finished formal proof elsewhere, but our search was not complete.')
  );

  const limits = card('WHAT IT DOES NOT SAY');
  const limitList = el('ul', 'cn-limits');
  for (const text of [
    'It is about flat spacetime, without gravity. For curved spacetime there are related theorems, which are not proved here.',
    'It needs the whole of flat spacetime. A part of it is not covered.',
    'It is proved for three directions of space, and refuted for one. PhysProof has no proof for two.',
    'It needs every answer, yes and no. A map that only keeps each yes is not covered.',
    'It does not fix the scale. If every time and every distance doubled, the list would be the same.',
    'It is mathematics about the spacetime of special relativity. It is not a measurement.',
  ]) limitList.append(el('li', '', text));
  limits.append(limitList);

  const sources = card('PROOF AND SOURCES');
  sources.append(paragraph('Lean checks the theorem from its three standard axioms (propext, Classical.choice, Quot.sound). The main statement is isCausalIso_iff. isCausalIso_iff_chronological gives the same for the strict order in Zeeman’s paper, in which light does not count. exists_plane_causalIso_not_affine is the example with one direction of space.'));
  const links = el('div', 'cn-row');
  const open = button('OPEN THE PROOF IN LEAN', () => onOpenSource?.(MODULE));
  open.id = 'cn-source';
  open.dataset.leanMod = MODULE;
  links.append(open);
  for (const [label, href] of [
    ['ZEEMAN 1964 ↗', 'https://doi.org/10.1063/1.1704140'],
    ['ON ALEXANDROV’S WORK ↗', 'https://www.cs.utep.edu/vladik/1998/olg98-4.pdf'],
  ]) {
    const link = el('a', 'btn btn-xs', label);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener';
    links.append(link);
  }
  sources.append(links);

  const pair = (...sections) => {
    const node = el('div', 'cn-pair');
    node.append(...sections);
    return node;
  };
  const root = el('div', 'cn-root');
  root.append(main, pair(everyday, example), pair(theorem, how), pair(history, limits), sources);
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
      const beside = world === 'plane' ? `, beside the street ${number(point.y, 1)}` : '';
      dots[i].setAttribute('aria-label', `Event ${EVENTS[i].name}: time ${number(point.t, 1)}, place ${number(point.x, 1)}${beside}`);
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
    put(crowdButton, crowd + 1 < CROWDS.length ? 'MORE EVENTS' : 'ONLY 8 EVENTS');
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
    put(scoreMain, `${count.toLocaleString('en-US')} of ${wrong.questions.toLocaleString('en-US')} answers changed`);
    put(scoreNote, count ? `${wrong.gained.length} from no to yes, ${wrong.lost.length} from yes to no` : 'The list is the same.');
    put(about, describeEvent(points, selected));
  }

  function drawExample() {
    const answers = { light: 'Just barely, only by light', slower: 'Yes, with time to spare', none: 'No, even light is too slow' };
    put(rocketValue, `${percent(rocket)} of light`);
    rocketInput.setAttribute('aria-valuetext', rocketValue.textContent);
    for (const { event, cells } of exampleRows) {
      const seen = boost(event, rocket);
      put(cells[0], number(seen.t));
      put(cells[1], number(Math.hypot(seen.x, seen.y)));
      put(cells[2], answers[influence({ t: 0, x: 0, y: 0 }, seen)]);
    }
  }

  const observer = new ResizeObserver(() => {
    const box = picture.getBoundingClientRect();
    if (!box.width || (box.width === size.w && box.height === size.h)) return;
    size = { w: box.width, h: box.height };
    picture.setAttribute('viewBox', `0 0 ${size.w} ${size.h}`);
    placeLabel.setAttribute('x', size.w - 8);
    placeLabel.setAttribute('y', size.h - 9);
    refresh();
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
      observer.disconnect();
    },
  };
}
