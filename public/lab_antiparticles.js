// #lab/antiparticles: a sender and a distant receiver in the four worlds of FourWorlds.lean, and what the receiver
// reads before light can arrive. All arithmetic runs in lab_antiparticles.wasm. Nothing is drawn while nothing changes.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const { el, svg, tip, put, set, button, card, row, choice } = kit;

const BASE = 'PhysProof.Physics.QFT.Antiparticles.';
const END = 7; // latest time shown
const LEFT = -3;
const RIGHT = 10;
const NEAR = 2.25; // the devices reach 1 to each side, so they are apart for D > 2
const FAR = 8;
const ERROR = 1e-6;
const SWEEP_MS = 6000;

// key, name, [speed limit, lowest energy, delivers, opposite charge], theorem, technical, plain
const WORLDS = [
  ['with', 'WITH ANTIPARTICLES', [1, 1, 1, 1], 'world_with_antiparticles', 'Waves labelled p with energy 2π|p|: p > 0 has charge +1 and momentum p, p < 0 has charge −1 and momentum −p. So all move right at light speed. emit d creates +1 or absorbs −1.', 'Both kinds of charge exist. The receiver sometimes clicks in empty space, and the sender cannot change how often before light arrives.'],
  ['removed', 'ANTIPARTICLES REMOVED', [0, 1, 1, 0], 'world_without_speedLimit', 'The same waves with the charge −1 taken out: absorb d Ω = 0 for every device d.', 'The same world without the opposite charge. Now the receiver can react too early.'],
  ['sea', 'NO LOWEST ENERGY', [1, 0, 1, 0], 'world_without_lowestEnergy', 'All momenta p ∈ ℝ carry charge +1 and energy 2πp, which has no lower bound (emptySea). Waves keep their shape and stay inside the light cone.', 'If energy may fall forever, nothing outruns light and no opposite charge is needed.'],
  ['frozen', 'NOTHING DELIVERED', [1, 1, 0, 0], 'world_without_delivery', 'Energy 1 for every wave: charges are created but never move (frozen).', 'If the charge never gets from one device to the other, nothing outruns light either, and again no opposite charge is needed.'],
];
const CONDITIONS = [
  ['SPEED LIMIT', 'SpeedLimit: absorb b at time t commutes or anticommutes with emit a and absorb a whenever |t| < dist p q for all places p of a and q of b. It excludes every influence before light can arrive. This is the strict form. The first theorem needs only the weaker ¬ FasterThanLightSignal: no device that is silent in the vacuum clicks early.', 'What one device does never matters at the other one before light could get there.'],
  ['LOWEST ENERGY', 'LowestEnergy: ∃ E₀, the energy spectrum lies above E₀.', 'There is a state of least energy. Nothing can give off energy forever.'],
  ['DELIVERS', 'Delivers: for two devices at a positive distance and some t > 0, the sender changes how often the receiver absorbs the charge (influence t a b ≠ 0). The charge is conserved.', 'The charge can really be sent from one place to another.'],
  ['OPPOSITE CHARGE', 'OppositeChargeExists: ∃ x ≠ 0 with charge.expOp s x = e^(−is)·x for all s, a state of charge −1.', 'States with the opposite charge: the antiparticles.'],
];

const THEOREMS = [
  ['oppositeCharge_of_noSignal_lowestEnergy_delivers', '∃ d, OppositeCharge (absorb d Ω)', '¬ FasterThanLightSignal, LowestEnergy, Delivers', 'Ω is the vacuum. The state that a click in the vacuum leaves behind is not 0 and has charge −1.', 'If no signal beats light, energy has a floor and the charge can be sent, then some receiver clicks in empty space, and what the click leaves behind has the opposite charge.'],
  ['fasterThanLightSignal_of_no_oppositeCharge_lowestEnergy_delivers', 'FasterThanLightSignal', 'LowestEnergy, Delivers, ¬ OppositeChargeExists', 'Two devices apart and a t > 0 before light can arrive: click = 0 without the sender, click > 0 with it.', 'Take the opposite charge away and keep the other two conditions: then a receiver that is always silent on its own can react before light arrives.'],
  ['responds_at_once', '∃ t ∈ (t₁, t₂), 0 < click t d x', 'LowestEnergy, t₁ < t₂, 0 < click s d x for some time s', 'inner_expOp_eq_zero: with energy bounded below, an amplitude that vanishes on an interval vanishes always.', 'With a lowest energy, a device that ever reacts to a state already reacts to it in every stretch of time, however short and however early.'],
  ['world_with_antiparticles', 'SpeedLimit ∧ ¬ EarlyInfluence ∧ LowestEnergy ∧ Delivers ∧ OppositeChargeExists', 'none, explicit world', 'Bose Fock space over L²(ℝ), devices are Schwartz functions, placed on their support.', 'The three conditions fit together: here is a world that has them all.'],
  ['world_without_speedLimit', 'FasterThanLightSignal ∧ ¬ SpeedLimit ∧ LowestEnergy ∧ Delivers ∧ ¬ OppositeChargeExists', 'none, explicit world', 'The same field without its antiparticle part.', 'Without the opposite charge the speed limit breaks.'],
  ['world_without_lowestEnergy', 'SpeedLimit ∧ ¬ LowestEnergy ∧ Delivers ∧ ¬ OppositeChargeExists', 'none, explicit world', 'Counterexample to the claim as a general law.', 'Nothing outruns light here, and there is no opposite charge.'],
  ['world_without_delivery', 'SpeedLimit ∧ LowestEnergy ∧ ¬ Delivers ∧ ¬ OppositeChargeExists', 'none, explicit world', 'Counterexample to the claim as a general law. Some device creates a charge, but a device apart from it never finds it: click = 0 for all t.', 'A second world where nothing outruns light and there is no opposite charge.'],
  ['switched_devices_beat_light_of_no_oppositeCharge_lowestEnergy_delivery', '0 without the sender; > 0 with it at some t > 0 before light', 'LowestEnergy, ¬ OppositeChargeExists, a and b apart, influence ≠ 0 at some time; bounded device operators; weak pulses', 'Two-state devices, each switched on for a moment: the sender starts excited, the receiver in its lower level, the field in the vacuum. Bounded operators act as emit a on the vacuum and as absorb b on the vacuum and on the sent charge. The pulses: every small enough ε ≠ 0, and for each of them every small enough ε′ ≠ 0.', 'The same argument with two simple devices, each switched on for a moment: without the opposite charge, weak pulses are enough to signal faster than light.'],
  ['ring_devices_without_antiparticles_beat_light', '0 without the sender; > 0 with it at some t > 0 before light', 'none beyond weak pulses, explicit example on a ring', 'An example of the theorem above: two devices on opposite sides of a ring, with the antiparticle part struck out of both.', 'Without antiparticles two such devices carry a signal that arrives before light.'],
  ['ring_devices_with_antiparticles_wait_for_light', 'deviceState after ε and ε′ = deviceState after ε′ alone', 'charge and opposite charge on the ring, receiver out of reach at t; every ε, ε′ and every starting state (α, β) of the receiver', 'deviceState is the whole 2×2 state of the receiver. The sender starts excited, the field in the vacuum, and the field operators are bounded.', 'With antiparticles nothing that can be measured on the receiver tells whether the sender has acted, until light can arrive. This holds for pulses of any strength.'],
  ['world_with_sharp_places', 'FasterThanLightSignal ∧ ¬ SpeedLimit ∧ LowestEnergy ∧ Delivers ∧ ¬ OppositeChargeExists', 'none, explicit world', 'Here the operators of devices in separate places commute exactly at t = 0. In the world without antiparticles on this page they do not.', 'One could object that the two devices were linked from the start. Here they are not, and a signal still beats light.'],
  ['sharp_devices_without_antiparticles_beat_light', '0 without the sender; > 0 with it at some t > 0 before light', 'none beyond weak pulses, explicit example on a ring', 'devices_unlinked_at_start: at t = 0 the state of the receiver is the same with and without the sender’s pulse.', 'The same with two switched devices on a ring that are not linked at the start.'],
  ['antiparticle_same_mass_of_finite_bose_fields', 'HasParticle q m ↔ HasParticle (−q) m', 'Wightman theory of finitely many Bose fields; a charge that leaves the vacuum alone, turns each field by a phase, is opposite for the adjoint field and respected by the spin matrices', 'Uses the PCT theorem and therefore all of special relativity.', 'With special relativity in full, and for this class of fields, a particle and its antiparticle have the same mass.'],
];

const world = (name) => WORLDS.findIndex(([key]) => key === name);
const two = (value) => value.toFixed(2);
const SMALL = '⁰¹²³⁴⁵⁶⁷⁸⁹';
function percent(p) {
  if (!p) return '0';
  const v = 100 * p;
  if (Math.abs(v) >= 1e-3) return `${v.toFixed(Math.abs(v) >= 10 ? 1 : 3).replace('-', '−')} %`;
  const e = Math.floor(Math.log10(Math.abs(v)));
  return `${(v / 10 ** e).toFixed(1).replace('-', '−')}·10⁻${[...String(-e)].map((digit) => SMALL[digit]).join('')} %`;
}

export async function mountLabPanel(container, { onOpenSource } = {}) {
  kit.styles('lab_antiparticles');
  const w = await kit.core('lab_antiparticles');
  w.init();
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const RED = kit.pixel('--ax');
  const CYAN = kit.pixel('--neon');
  const WHITE = kit.pixel('--ink-0');
  const BLACK = kit.pixel('--s0');

  let which = world('removed');
  let d = 3;
  let t = 0.5;
  let send = 4; // pulses in units of π/8
  let receive = 4;
  let early = true;
  let side = 50;
  let seed = crypto.getRandomValues(new Uint32Array(1))[0];
  let sweep = 0; // start of the sweep, or 0
  let paused = false;
  let frame = 0;
  const gap = () => d - 2;
  const before = () => t < gap();

  /* ---------------------------------------------------------------- the claim and the verdict */

  const claim = card('“ANTIPARTICLES EXIST, BECAUSE WITHOUT THEM INFORMATION COULD TRAVEL FASTER THAN LIGHT”');
  const verdict = el('dl', 'lk-verdict');
  for (const [kind, name, text, parts] of [
    ['is-no', 'AS A GENERAL LAW: DISPROVED', 'Speed limit ∧ no opposite charge is possible: without a lowest energy (world_without_lowestEnergy), or if no charge is delivered (world_without_delivery).', ['Disproved as a general law', 'PROVED IN LEAN', 'Two explicit worlds satisfy SpeedLimit and ¬ OppositeChargeExists.', 'The speed limit alone does not force antiparticles to exist. Two example worlds do without them, and nothing in them outruns light.']],
    ['is-yes', 'WITH TWO CONDITIONS: PROVED', 'No signal faster than light ∧ a lowest energy ∧ a conserved charge that one device can deliver to another ⇒ a state of the opposite charge.', ['Proved with two conditions', 'PROVED IN LEAN', 'oppositeCharge_of_noSignal_lowestEnergy_delivers. The state is absorb d Ω for some device d.', 'Add that energy has a floor and that the charge can be sent, and the opposite charge must exist.']],
  ]) {
    const term = tip(el('dt', kind, name), ...parts);
    term.tabIndex = 0;
    verdict.append(term, el('dd', '', text));
  }
  claim.append(verdict);

  /* ---------------------------------------------------------------- the four worlds and the map */

  const main = card('ONE SENDER, ONE RECEIVER, FOUR WORLDS');
  const map = el('div', 'an-map');
  const canvas = el('canvas', 'an-canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const over = svg('svg', { class: 'lk-svg an-over', id: 'an-over', role: 'img' });
  tip(over, 'Reading, place and time', 'COMPUTED IN THE BROWSER', '|P(click | sender acts) − P(click | sender idle)| for a receiver centred at x, read at time t, on a logarithmic scale from 10⁻⁵ to 1. Red: t < |x| − 2, light from the sender cannot have arrived. Drag to move the receiver.', 'Across: where the receiver stands. Upwards: when it is read. The brighter the spot, the more the sender changes the reading. Red spots are too early for light.');
  map.append(canvas, over);
  const slider = (id, label, min, max, step, get, put2, technical, plain) => {
    const node = el('label', 'an-slider');
    const input = el('input');
    Object.assign(input, { type: 'range', id: `an-${id}`, min, max, step, value: get() });
    const text = el('span');
    input.addEventListener('input', () => { stop(); put2(Number(input.value)); });
    node.append(text, input);
    tip(node, label, 'CONTROL', technical, plain);
    return { node, show: () => { put(text, `${label} = ${two(get())}`); if (Number(input.value) !== get()) input.value = get(); set(input, { 'aria-label': label }); } };
  };
  const timeSlider = slider('t', 't', 0, END, 0.05, () => t, (value) => { t = value; refresh(); }, 'Time of the receiver’s pulse. The sender’s pulse is at time 0. Light speed is 1.', 'When the receiver is read, counted from the moment when the sender acts.');
  const placeSlider = slider('d', 'D', NEAR, FAR, 0.05, () => d, (value) => { d = value; refresh(true); }, 'Distance of the two centres. Each device covers its centre ± 1, so the gap is D − 2.', 'How far the receiver stands from the sender.');
  const play = button('SWEEP t', () => { if (sweep) stop(); else start(); }, ['Sweep t', 'CONTROL', `Moves t from 0 to ${END} in ${SWEEP_MS / 1000} s.`, 'Let time run and watch the reading.'], 'an-play');
  const message = el('p', 'lk-message');
  message.id = 'an-message';
  message.setAttribute('role', 'status');
  const left = el('div', 'lk-box');
  left.append(map, row(timeSlider.node, placeSlider.node, play), message);

  const table = kit.cases('an-world', CONDITIONS, WORLDS.map(([key, name, marks, theorem, technical, plain]) => [key, name, marks, `PROVED: ${theorem}`, technical, plain]), (i) => { which = i; refresh(true); });

  const reading = kit.facts('an', [
    ['light', 'LIGHT ARRIVES', 'GEOMETRY', 't = D − 2, the distance between the nearest edges of the two devices. OutOfReach a b t holds before that.', 'The earliest moment when light from the sender can touch the receiver.'],
    ['idle', 'P(click), IDLE', 'COMPUTED IN THE BROWSER', 'Chance that the receiver has gone to its upper level although the sender did nothing. With antiparticles θ′·D(θ′), D the Dawson function; else 0.', 'How often the receiver clicks on its own.'],
    ['acts', 'P(click), SENDER ACTS', 'COMPUTED IN THE BROWSER', 'The same chance after the sender’s pulse at time 0.', 'How often the receiver clicks after the sender has acted.'],
    ['change', 'CHANGE', 'COMPUTED IN THE BROWSER', 'P(click | sender acts) − P(click | sender idle). Under SpeedLimit, the strict form, Lean proves 0 before light for bounded device operators, as on the ring. That proof does not work from ¬ FasterThanLightSignal alone. For the worlds of this page with SpeedLimit it proves influence = 0, which is this change at lowest order in the pulses (influence_second_order). In the second world it proves click = 0 without the sender and > 0 with it, at some time before light.', 'What the sender’s action does to the reading. Before light arrives, anything but zero is a signal faster than light.'],
    ['copies', 'COPIES FOR 1 BIT', 'COMPUTED IN THE BROWSER', `Smallest n with (1 − p)ⁿ ≤ 10⁻⁶: at least one of n receivers clicks except with that chance. Only where the idle receiver never clicks.`, 'How many pairs of devices side by side are enough to send one yes or no almost without error.'],
    ['state', 'EACH CLICK IN THE VACUUM', 'PROVED IN LEAN', 'dark_click_leaves_opposite_charge: if absorb d Ω ≠ 0, it is a state of charge −1.', 'If a receiver takes a charge out of empty space, the opposite charge must be left over.'],
  ]);
  const strengths = [[1, 'π/8'], [2, 'π/4'], [3, '3π/8'], [4, 'π/2']];
  const pulse = (id, label, technical, plain, pick) => choice(id, label, strengths.map(([value, text]) => [value, text, [`${label} ${text}`, 'PULSE', technical, plain]]), (value) => { pick(value); w.pulses((send * Math.PI) / 8, (receive * Math.PI) / 8); refresh(true); });
  const sendPulse = pulse('an-send', 'θ', 'Strength of the sender’s pulse. At π/2 a lone charge is given off for certain.', 'How strongly the sender acts.', (value) => { send = value; });
  const readPulse = pulse('an-read', 'θ′', 'Strength of the receiver’s pulse. At π/2 a lone charge is absorbed for certain.', 'How strongly the receiver looks.', (value) => { receive = value; });
  const pulses = el('div', 'an-pulses');
  pulses.append(el('span', 'lk-label', 'SENDER θ'), sendPulse, el('span', 'lk-label', 'RECEIVER θ′'), readPulse);
  const right = el('div', 'lk-box');
  right.append(table.box, reading.box, pulses);
  const stage = el('div', 'lk-stage');
  stage.append(left, right);
  main.append(stage);

  const px = (x, width) => ((x - LEFT) / (RIGHT - LEFT)) * width;
  const py = (time, height) => (1 - time / END) * height;
  function drawMap() {
    const { clientWidth: width, clientHeight: height } = over;
    if (!width) return;
    const scale = Math.min(1, 420 / width);
    const [cw, ch] = [Math.round(width * scale), Math.round(height * scale)];
    if (canvas.width !== cw || canvas.height !== ch) Object.assign(canvas, { width: cw, height: ch });
    w.map(which, cw, ch, LEFT, RIGHT, END, RED, CYAN);
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(w.memory.buffer, w.image_ptr(), cw * ch * 4), cw, ch), 0, 0);
  }
  function drawOver() {
    const { clientWidth: width, clientHeight: height } = over;
    if (!width) return;
    const [x, y] = [(v) => px(v, width).toFixed(1), (v) => py(v, height).toFixed(1)];
    const tick = (tx, ty, text, anchor = 'middle', cls = 'lk-tick') => svg('text', { class: cls, x: tx, y: ty, 'text-anchor': anchor }, text);
    const wall = Math.min(height - 24, Math.max(24, Number(y(t))));
    over.replaceChildren(
      svg('path', { class: 'an-light', d: `M${x(2)} ${y(0)}L${x(RIGHT)} ${y(RIGHT - 2)}M${x(-2)} ${y(0)}L${x(LEFT)} ${y(-LEFT - 2)}` }),
      tick(Number(x(5.6)) + 8, Number(y(3.6)) + 4, `${width < 610 ? '' : 't = |x| − 2, '}light arrives`, 'start', 'lk-tick an-back'),
      svg('path', { class: 'an-place', d: `M${x(d)} ${y(0)}V${y(END)}` }),
      svg('path', { class: 'an-device', d: `M${x(-1)} ${height - 3}H${x(1)}` }),
      tick(x(0), height - 10, 'SENDER, t = 0', 'middle', 'lk-tick is-now an-back'),
      svg('path', { class: `an-device${before() ? ' is-early' : ''}`, d: `M${x(d - 1)} ${y(t)}H${x(d + 1)}` }),
      svg('circle', { class: 'an-handle', cx: x(d), cy: y(t), r: 6 }),
      tick(x(d), wall < 40 ? wall + 22 : wall - 12, `RECEIVER, t = ${two(t)}`, 'middle', 'lk-tick is-now an-back'),
      tick(width - 4, height - 6, 'x', 'end'), tick(4, 14, 't', 'start'),
    );
    set(over, { 'aria-label': `Receiver at distance ${two(d)}, read at time ${two(t)}. Light arrives at ${two(gap())}.` });
  }
  const move = (event) => {
    const box = over.getBoundingClientRect();
    const snap = (value, low, high) => Math.round(Math.min(high, Math.max(low, value)) * 20) / 20;
    const place = snap(LEFT + ((event.clientX - box.left) / box.width) * (RIGHT - LEFT), NEAR, FAR);
    const time = snap(END * (1 - (event.clientY - box.top) / box.height), 0, END);
    if (place === d && time === t) return;
    const same = place === d;
    d = place;
    t = time;
    refresh(!same);
  };
  over.addEventListener('pointerdown', (event) => {
    stop();
    over.setPointerCapture(event.pointerId);
    move(event);
  });
  over.addEventListener('pointermove', (event) => { if (over.hasPointerCapture(event.pointerId)) move(event); });

  /* ---------------------------------------------------------------- the curve */

  const curves = card('CHANGE OF THE RECEIVER’S CLICKS BY THE SENDER');
  const range = choice('an-range', 'Range of the chart', [
    ['all', 'ALL TIMES', ['All times', 'CHART', `0 ≤ t ≤ ${END}.`, 'The whole story: the charge arrives in three of the four worlds.']],
    ['early', 'BEFORE LIGHT', ['Before light', 'CHART', '0 ≤ t ≤ D − 2, with the axis stretched to what is left there.', 'Only the time in which no light can have arrived. A curve that is not zero here is a signal faster than light.']],
  ], (value) => { early = value === 'early'; drawChart(); });
  const chart = svg('svg', { class: 'lk-svg an-chart', id: 'an-chart', role: 'img' });
  tip(chart, 'Change of the click chance', 'COMPUTED IN THE BROWSER', 'P(click | sender acts) − P(click | sender idle) against t, for the devices and pulses above. Lean proves where it is zero and where it is not, not this curve.', 'How much the sender changes the receiver’s reading, moment by moment. The bright line is the chosen world.');
  const legend = el('ul', 'an-legend');
  WORLDS.forEach(([key, name]) => {
    const item = el('li', `is-${key}`);
    const sample = svg('svg', { class: 'an-sample', viewBox: '0 0 24 8', 'aria-hidden': 'true' });
    sample.append(svg('path', { class: 'an-curve', d: 'M0 4H24' }));
    item.append(sample, el('span', '', name));
    legend.append(item);
  });
  curves.append(range, chart, legend);
  let toTime = () => 0;
  function drawChart() {
    range.show(early ? 'early' : 'all');
    const { clientWidth: width, clientHeight: height } = chart;
    if (!width) return;
    const end = early ? gap() : END;
    const n = 281;
    const data = WORLDS.map((_, i) => { w.curve(i, d, end, n); return [...new Float64Array(w.memory.buffer, w.curve_ptr(), n)]; });
    const top = Math.max(...data.flat()) * 1.06 || 1;
    const low = Math.min(0, ...data.flat()) * 1.15;
    const [x0, x1, y0, y1] = [52, width - 8, height - 24, 10];
    const x = (v) => x0 + (v / end) * (x1 - x0);
    const y = (v) => y0 - ((v - low) / (top - low)) * (y0 - y1);
    toTime = (clientX) => ((clientX - chart.getBoundingClientRect().left - x0) / (x1 - x0)) * end;
    const step = [0.0001, 0.0002, 0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.25].find((s) => (top - low) / s <= 5.2) ?? 0.25;
    const parts = early ? [] : [svg('rect', { class: 'an-early', x: x0, y: y1, width: (x(gap()) - x0).toFixed(1), height: y0 - y1 })];
    for (let v = Math.ceil(low / step) * step; v <= top; v += step) {
      parts.push(svg('path', { class: 'lk-axis', d: `M${x0} ${y(v).toFixed(1)}H${x1}` }), svg('text', { class: 'lk-tick', x: x0 - 6, y: (y(v) + 4).toFixed(1), 'text-anchor': 'end' }, `${Number((100 * v).toFixed(2))}%`.replace('-', '−')));
    }
    const every = end > 3 ? 1 : end > 1.2 ? 0.5 : end > 0.5 ? 0.25 : 0.05;
    for (let v = 0; v <= end + 1e-9; v += every) parts.push(svg('text', { class: 'lk-tick', x: x(v).toFixed(1), y: height - 6, 'text-anchor': v ? (v > end - every / 2 ? 'end' : 'middle') : 'start' }, `${v ? '' : 't = '}${Number(v.toFixed(2))}`));
    if (!early) parts.push(svg('text', { class: 'lk-tick', x: (x(gap()) + 5).toFixed(1), y: y1 + 12 }, 'light arrives'));
    const order = WORLDS.map((_, i) => i).filter((i) => i !== which).concat(which);
    for (const i of order) parts.push(svg('path', { class: `an-curve is-${WORLDS[i][0]}${i === which ? ' is-on' : ''}`, d: data[i].map((v, k) => `${k ? 'L' : 'M'}${x((k * end) / (n - 1)).toFixed(1)} ${y(v).toFixed(1)}`).join('') }));
    if (t <= end) parts.push(svg('path', { class: 'an-now', d: `M${x(t).toFixed(1)} ${y0}V${y1}` }), svg('circle', { class: `an-dot is-${WORLDS[which][0]}`, cx: x(t).toFixed(1), cy: y(w.change(which, t, d)).toFixed(1), r: 4 }));
    chart.replaceChildren(...parts);
    set(chart, { 'aria-label': `${WORLDS[which][1]}: change at t = ${two(t)} is ${percent(w.change(which, t, d))}.` });
  }
  const along = (event) => {
    const time = Math.round(Math.min(END, Math.max(0, toTime(event.clientX))) * 20) / 20;
    if (time !== t) { t = time; refresh(); }
  };
  chart.addEventListener('pointerdown', (event) => { stop(); chart.setPointerCapture(event.pointerId); along(event); });
  chart.addEventListener('pointermove', (event) => { if (chart.hasPointerCapture(event.pointerId)) along(event); });

  /* ---------------------------------------------------------------- many copies */

  const many = card('ONE BIT, n COPIES OF BOTH DEVICES');
  const sizes = choice('an-copies', 'Number of copies', [[10, 'n = 100'], [50, 'n = 2,500'], [100, 'n = 10,000']].map(([value, text]) => [value, text, [text, 'SAMPLE', 'Independent copies, each with its own sender and receiver.', 'How many pairs of devices are read at once.']]), (value) => { side = value; drawMany(); });
  const again = button('READ AGAIN', () => { seed = (seed + 1) >>> 0; drawMany(); }, ['Read again', 'SAMPLE', 'New pseudorandom draws with the same chances (SplitMix64).', 'Repeat the whole experiment.'], 'an-again');
  const fields = el('div', 'an-fields');
  const field = ['SENDERS IDLE: BIT 0', 'SENDERS ACT: BIT 1'].map((name, i) => {
    const box = el('figure', 'an-field');
    const picture = tip(el('canvas', 'an-copies'), name, 'PSEUDORANDOM DRAW', 'One cell per receiver, read at time t. Lit: it has clicked.', 'Each little square is one receiver. A lit square has clicked.');
    picture.setAttribute('role', 'img');
    const text = el('figcaption', 'lk-note');
    text.id = `an-clicks-${i}`;
    box.append(el('span', 'lk-label', name), picture, text);
    fields.append(box);
    return { picture, text, name };
  });
  const decision = el('p', 'lk-message');
  decision.id = 'an-decision';
  many.append(row(sizes, again), fields, decision);
  function drawMany() {
    sizes.show(side);
    const idle = w.idle(which);
    const chances = [idle, idle + w.change(which, t, d)];
    const clicks = chances.map((p, i) => {
      const { picture, text, name } = field[i];
      const k = w.readings(p, side, seed, i, i && before() && chances[1] !== idle ? RED : WHITE, BLACK);
      if (picture.width !== side) Object.assign(picture, { width: side, height: side });
      picture.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(w.memory.buffer, w.image_ptr(), side * side * 4), side, side), 0, 0);
      put(text, `${k.toLocaleString('en-US')} of ${(side * side).toLocaleString('en-US')} clicked, chance ${percent(p)}`);
      set(picture, { 'aria-label': `${name}: ${text.textContent}` });
      return k;
    });
    const when = before() ? `t = ${two(t)} < ${two(gap())}, before light` : `t = ${two(t)} ≥ ${two(gap())}, light can have arrived`;
    const n = side * side;
    const spread = Math.sqrt(n * (chances[0] * (1 - chances[0]) + chances[1] * (1 - chances[1])));
    let say;
    if (chances[0] === chances[1]) say = idle ? `${when}: both chances are equal, so the counts differ by chance only and no number of copies carries the bit.` : `${when}: no receiver ever clicks, so no number of copies carries the bit.`;
    else if (!idle) say = `${when}: one click means bit 1. ${clicks[1] ? 'The bit is read.' : 'No click this time: the bit is missed.'} Chance of missing it with n copies: ${percent((1 - chances[1]) ** n)}.`;
    else say = `${when}: expected difference ${Math.round(n * (chances[1] - chances[0])).toLocaleString('en-US').replace('-', '−')} clicks, spread ${Math.round(spread).toLocaleString('en-US')}.`;
    put(decision, say);
  }

  /* ---------------------------------------------------------------- what is proved and what isn't */

  const proof = kit.proved('T : ChargedTheory X Dev H with energy, charge, vacuum Ω, places, and emit d, absorb d adjoint to each other. The charge is conserved, Ω has charge 0 and does not change in time, emit d raises the charge by 1. Axioms of every theorem below: [propext, Classical.choice, Quot.sound].', THEOREMS, kit.sources([
    ['MAIN THEOREM', `${BASE}ChargedTheory`, 'definitions and the main theorem.', 'Read the conditions and the proof that the opposite charge follows from them.'],
    ['FOUR WORLDS', `${BASE}FourWorlds`, 'the four worlds of the table.', 'Read the four example worlds.'],
    ['TWO DEVICES', `${BASE}SwitchedDevices`, 'two-state devices that are switched on for a moment.', 'Read the proof that two devices without the opposite charge can beat light.'],
    ['DEVICES ON A RING', `${BASE}RingWorlds`, 'the ring with and without the opposite charge.', 'Read the example with two devices.'],
    ['EXACT PLACES', `${BASE}SharpPlaces`, 'the world whose devices are independent at t = 0.', 'Read the answer to the objection that the devices were linked from the start.'],
    ['EQUAL MASS', `${BASE}EqualMass`, 'mirror states of the charge from the PCT theorem.', 'Read the proof about equal masses.'],
  ], [
    ['FEYNMAN 1987', 'https://doi.org/10.1017/CBO9781107590076.002', 'The reason for antiparticles, Dirac Memorial Lecture.', 'The lecture that made this argument well known.'],
    ['HEGERFELDT 1998', 'https://doi.org/10.1002/(SICI)1521-3889(199812)7:7/8<716::AID-ANDP716>3.0.CO;2-T', 'Instantaneous spreading and Einstein causality in quantum theory, Ann. Phys. 7, 716.', 'Why a lowest energy makes waves spread at once.'],
    ['BUCHHOLZ, YNGVASON 1994', 'https://doi.org/10.1103/PhysRevLett.73.613', 'There are no causality problems for Fermi’s two-atom system, Phys. Rev. Lett. 73, 613.', 'Why the click in empty space saves the speed limit.'],
  ], onOpenSource));
  const numerical = kit.list('NUMERICAL ILLUSTRATION', 'is-numerical', [
    'Map, curves, chances and copies: overlap integrals for the bump that is 1 on |x| ≤ 1/2 and 0 for |x| ≥ 1, the device “here” of FourWorlds.lean, and the same bump at distance D. Computed in the browser. No proof covers these numbers.',
    'Both devices are two-state systems with one short pulse each. In the first world the chance is a Gaussian integral, checked against an evolution in a cut-off Fock space.',
    'On the line the field operators are unbounded, so the device theorems do not apply to this picture. They are proved for bounded ones, with the ring as example. For the line, Lean proves the statements about click and influence.',
    'In the second world the change is above 0 already at t = 0: its waves have only p > 0, so they cannot sit exactly in one place, and the two devices are linked a little from the start. world_with_sharp_places and sharp_devices_without_antiparticles_beat_light show that a signal beats light also when they are not.',
  ]);
  const limits = kit.list('NOT COVERED', '', [
    'That nature obeys the conditions: the speed limit has to hold exactly, and the devices need places at a positive distance.',
    '“Because”: a proof shows what follows from what, not why something exists.',
    'Equal mass: proved only with full special relativity and for finitely many Bose fields. That does not include the electron. Without it, the opposite charge may have another mass, and the state that carries it need not be a single particle.',
    'How strong the early signal of the two devices is, strong pulses without the opposite charge, and devices that stay switched on.',
    'Neutral particles: nothing here says that they need a partner.',
    'Electric charge, whose field reaches arbitrarily far, and gravity.',
  ]);

  const root = el('div', 'lk-root an-root');
  root.append(claim, main, kit.pair(curves, many), proof, kit.pair(numerical, limits));
  container.replaceChildren(root);

  function say() {
    const change = w.change(which, t, d);
    if (which === world('with')) return before() ? 'All three conditions hold and the opposite charge exists. No light yet: the receiver clicks as often as if the sender had done nothing, whatever the pulses.' : change ? 'Light can have arrived, and the sender now changes how often the receiver clicks. This is the delivery that the theorem asks for.' : 'Light can have arrived, but at this moment the sender changes nothing.';
    if (which === world('removed')) return before() ? `No light yet, and still the sender changes the reading: ${percent(change)} instead of 0. Without the opposite charge this is a signal faster than light.` : 'Light can have arrived. The signal faster than light lies at t < D − 2, where the same receiver already reacts.';
    if (which === world('sea')) return before() ? 'Nothing arrives before light, although there is no opposite charge. The price is an energy without a lower bound.' : 'The wave arrives with its shape unchanged, at light speed and not before.';
    return 'The charge stays where it was made. Nothing outruns light because nothing ever arrives, and there is no opposite charge.';
  }
  function show() {
    timeSlider.show();
    placeSlider.show();
    const idle = w.idle(which);
    const change = w.change(which, t, d);
    const { light, idle: dark, acts, change: diff, copies, state } = reading.values;
    put(light, `t = ${two(gap())}`);
    put(dark, percent(idle));
    put(acts, percent(idle + change));
    put(diff, change ? percent(change) : 'exactly 0');
    diff.classList.toggle('is-early', Boolean(change) && before());
    put(copies, !idle && change > 0 ? w.copies(change, ERROR).toLocaleString('en-US') : 'n/a');
    put(state, idle ? 'leaves charge −1' : 'never happens');
    put(message, say());
  }
  function refresh(all = false) {
    if (all) {
      table.show(which);
      sendPulse.show(send);
      readPulse.show(receive);
      drawMap();
    }
    show();
    drawOver();
    drawChart();
    drawMany();
  }
  function start() {
    if (still.matches) { t = gap(); refresh(); return; }
    sweep = performance.now() - (t < END ? (t / END) * SWEEP_MS : 0);
    put(play, 'STOP');
    frame = requestAnimationFrame(run);
  }
  function stop() {
    if (!sweep) return;
    sweep = 0;
    cancelAnimationFrame(frame);
    put(play, 'SWEEP t');
  }
  function run(now) {
    const time = Math.min(END, Math.round(((now - sweep) / SWEEP_MS) * END * 20) / 20);
    if (time !== t) { t = Math.max(0, time); refresh(); }
    if (t >= END) stop();
    else frame = requestAnimationFrame(run);
  }

  const observer = kit.sized([over, chart], (node) => {
    if (paused) return;
    if (node === over) { drawMap(); drawOver(); } else drawChart();
  });
  refresh(true);

  return {
    setPaused(next) {
      paused = Boolean(next);
      if (paused) stop();
    },
    destroy() {
      stop();
      observer.disconnect();
    },
  };
}
