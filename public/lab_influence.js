// #lab/influence: networks of two to four events that send one bit each: who influences whom, in which situation, and
// whether every choice of reactions has exactly one outcome. All cases are checked in lab_influence.wasm.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const { el, svg, tip, put, set, button, card, row } = kit;

const BASE = 'PhysProof.Foundations.Pregeometry.CausalOrderFromBits';
const NAMES = 'ABCD';
const ALL = 16; // instead of a situation: influences that are active in any of them
const COUNTED = 'COUNTED IN THE BROWSER';
const bit = (a, i) => (a >> i) & 1;

// key, name, [consistent, all active at once, no loops], tag, technical, plain, events, rule, reactions at the start
const EXAMPLES = [
  ['broadcast', 'A TELLS B AND C', [1, 1, 1], 'PROVED: broadcast_jointlyActive', 'B and C receive the bit of A. An instance of broadcast, in which every event receives the bits of all earlier events.', 'One sender, two listeners.', 3, (a, j) => (j ? bit(a, 0) : 0), 'copy copy copy'],
  ['and', 'AND GATE', [1, 1, 1], 'PROVED: andGate_consistent_jointlyActive', 'andGate: C receives A ∧ B. Both influences are active when A and B send 1.', 'C hears 1 only if A and B both send 1.', 3, (a, j) => (j === 2 ? bit(a, 0) & bit(a, 1) : 0), '1 1 copy'],
  ['selector', 'SELECTOR SWITCH', [1, 0, 1], 'PROVED: selectorSwitch_consistent, selectorSwitch_not_jointlyActive', 'selectorSwitch: D receives B if A sends 1, else C. B → D and C → D are never active in the same situation.', 'A decides whether D listens to B or to C. An ordinary switch, as in any network, yet the extra condition fails for it.', 4, (a, j) => (j === 3 ? bit(a, bit(a, 0) ? 1 : 2) : 0), '1 1 0 copy'],
  ['circle', 'CIRCLE OF THREE', [1, 0, 0], 'PROVED: circleRule_consistent, circleRule_not_jointlyActive', 'circleRule: A receives ¬B ∧ C, B receives ¬C ∧ A, C receives ¬A ∧ B. After Baumeler and Wolf (2016).', 'Everybody influences everybody, and still nothing contradicts itself, however the three react.', 3, (a, j) => bit(a, (j + 2) % 3) & (1 - bit(a, (j + 1) % 3)), '0 0 0'],
  ['link', 'TWO-WAY LINK', [0, 1, 0], 'PROVED: two_events_ordered', 'A receives B, B receives A. In a consistent network of two events, two_events_ordered excludes influences both ways.', 'Each one hears what the other sends. If A copies and B does the opposite, nothing fits.', 2, (a, j) => bit(a, 1 - j), 'copy flip'],
];
const CONDITIONS = [
  ['CONSISTENT', 'Consistent ω: for all reactions f there is exactly one a with aᵢ = fᵢ(ωᵢ(a)) for every event i.', 'However each event decides to react to what it receives, exactly one course of events fits.'],
  ['ALL ACTIVE AT ONCE', 'JointlyActive ω: ∃ a in which every influence is active. The extra condition of the theorem.', 'There is at least one situation in which all the influences are at work together.'],
  ['NO LOOPS', '∀ e, ¬ TransGen (Influences ω) e e. The conclusion, if both other columns are ticked.', 'Nobody influences themselves by a detour through others. Then the events can be put in an order.'],
];
// reaction: label, what is sent for a received 0 and 1 (bits 0 and 1), technical, plain
const REACTIONS = {
  0: ['0', 0, 'f(x) = 0', 'Sends 0 whatever it receives.'],
  1: ['1', 3, 'f(x) = 1', 'Sends 1 whatever it receives.'],
  copy: ['COPY', 2, 'f(x) = x', 'Passes on what it receives.'],
  flip: ['FLIP', 1, 'f(x) = ¬x', 'Sends the opposite of what it receives.'],
};
const KINDS = [
  ['none', 'NOT CONSISTENT', 'Some choice of reactions has no outcome or more than one.', 'Some way to react leads to a contradiction, or leaves open what happens.'],
  ['order', 'BOTH CONDITIONS', 'Consistent, and all influences can be active at once. None of these networks has a loop.', 'Both conditions hold, and the events have an order, as the theorem says.'],
  ['excluded', 'CONSISTENT ONLY, NO LOOP', 'Three events of one bit are too few for this kind. The selector switch, with four events, is one.', 'Networks like the selector switch: they have an order, but the extra condition fails. With three events there are none.'],
  ['loop', 'CONSISTENT ONLY, LOOP', 'Not all influences can be active at once, and in no situation is a whole loop active.', 'Influences run in a circle, but never all the way round at the same moment.'],
  ['whole', 'CONSISTENT ONLY, ACTIVE LOOP', 'In some situation a whole loop is active at once. Then some other influence among its events is idle, as in the circle of three.', 'Influences run all the way round at one moment, and still nothing contradicts itself.'],
];

const THEOREMS = [
  ['consistent_iff_pastFinite_order', 'Consistent ω ↔ no loops ∧ finitely many events before each event', 'JointlyActive ω, ReadsFinitelyMany ω', '(∀ e, ¬ TransGen (Influences ω) e e) ∧ ∀ e, {i | TransGen (Influences ω) i e}.Finite. Any number of events, also infinitely many, and any signals.', 'If all influences can be at work at once and every event reads only finitely many others, then “nothing contradicts itself” means the same as “the events have an order without loops, and each has only finitely many before it”.'],
  ['no_causal_loop', '¬ TransGen (Influences ω) e e', 'AtMostOneOutcome ω, JointlyActive ω', 'AtMostOneOutcome: no choice of reactions has two outcomes. Half of Consistent is enough here.', 'If no choice of reactions leaves two possibilities open, and all influences can be at work at once, then nobody influences themselves by a detour.'],
  ['causalSetOfBits_lt_iff', 'i < j ↔ TransGen (Influences ω) i j', 'Consistent ω, JointlyActive ω, ReadsFinitelyMany ω, countably many events', 'causalSetOfBits: the events with this order are a causal set, an order in which only finitely many events lie between any two.', '“Earlier” then means: can influence, directly or through others. Which events can influence which is put in at the start.'],
  ['loop_has_inactive_influence', '∃ i j ∈ T₀, i influences j, idle in a', 'AtMostOneOutcome ω; T₀ finite, not empty, and each of its events has an influencer in T₀; any situation a', 'The idle influence joins two events of T₀. It need not lie on the loop: consistent_with_active_circle.', 'Take a group of events in which everyone is influenced by someone in the group. In every situation, some influence inside the group is idle. The loop itself can be fully at work.'],
  ['atMostOneOutcome_iff', 'AtMostOneOutcome ω ↔ ∀ a ≠ b ∃ i, aᵢ ≠ bᵢ ∧ ωᵢ(a) = ωᵢ(b)', 'none', 'For finitely many events: pairwise exclusive events, Theorem 7 of Dourdent and others (2026).', 'In any two different situations, somebody receives the same and still sends something else. So one set of reactions can’t allow both.'],
  ['circleRule_consistent, consistent_with_active_circle', 'Consistent circleRule, although at a = 000 the influences C → A, A → B and B → C are all active', 'none, explicit network', 'circleRule_influences: i influences j for all i ≠ j. circleRule_not_jointlyActive: the six are never active together.', 'Three events that influence each other in a circle without any contradiction. So consistency alone gives no order.'],
  ['selectorSwitch_consistent, selectorSwitch_not_jointlyActive', 'Consistent selectorSwitch ∧ ¬ JointlyActive selectorSwitch', 'none, explicit network', 'The extra condition is not necessary for an order: this network has one.', 'The extra condition is not a mild one. An ordinary switch already breaks it.'],
  ['exists_jointlyActive_consistent_iff_pastFinite', '(∃ ω with exactly this order) ↔ finitely many events before each event', 'E partially ordered; ω with Consistent, JointlyActive and ReadsFinitelyMany', 'broadcast: every event receives the bits of all earlier ones.', 'Every order in which each event has only finitely many before it comes from some network of this kind.'],
];

export async function mountLabPanel(container, { onOpenSource } = {}) {
  kit.styles('lab_influence');
  const w = await kit.core('lab_influence');
  const out = (n) => [...new Uint32Array(w.memory.buffer, w.out_ptr(), n)];
  w.census();
  const counts = out(9);
  w.paint(...['--rule-lo', '--pure', '--neon', '--sorry', '--ax'].map(kit.pixel));

  let n = 3;
  let example = 3; // or −1 after a change
  let reactions = [];
  let outcome = 0; // which of the outcomes is shown

  const event = (i) => NAMES[i];
  const members = (mask) => [...Array(n).keys()].filter((i) => bit(mask, i));
  const arrow = ([i, j]) => `${event(i)}\u00a0→\u00a0${event(j)}`;
  const loopText = (loop) => {
    const first = loop.indexOf(Math.min(...loop));
    return loop.concat(loop).slice(first, first + loop.length + 1).map(event).join('\u00a0→\u00a0');
  };
  const several = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items[0]);

  /* ---------------------------------------------------------------- the question and the verdict */

  const claim = card('DO EVENTS THAT ONLY EXCHANGE SIGNALS HAVE TO BE IN AN ORDER?');
  const verdict = el('dl', 'lk-verdict');
  for (const [kind, name, text, parts] of [
    ['is-no', 'IF CONSISTENT: NOT ALWAYS', 'Circle of three: every choice of reactions has exactly one outcome, and still each event influences both others.', ['Consistency alone', 'PROVED IN LEAN', 'circleRule_consistent and circleRule_influences: Consistent does not imply that the influences have no loops.', 'That nothing contradicts itself is not enough. Three events can influence each other in a circle and still always fit together.']],
    ['is-yes', 'IF ALSO ALL AT ONCE: YES', 'Consistent ∧ all influences can be active in one situation ∧ each event reads finitely many others ⇒ no loops, and finitely many events before each event.', ['Consistency and the extra condition', 'PROVED IN LEAN', 'consistent_iff_pastFinite_order. Both are needed: with the extra condition alone, the two-way link has a loop.', 'If nothing contradicts itself and there is a situation in which all influences are at work, then the influences put the events in an order.']],
    ['is-claim', 'GIVEN, NOT DERIVED', 'The events, their signals and what each event receives. This fixes who can influence whom.', ['What goes in', 'ASSUMED', 'The network ω : ∀ j, (∀ i, A i) → X j.', 'Who can influence whom is put in by hand. The theorem says only when these influences can’t run in a circle.']],
  ]) {
    const term = tip(el('dt', kind, name), ...parts);
    term.tabIndex = 0;
    verdict.append(term, el('dd', '', text));
  }
  claim.append(verdict);

  /* ---------------------------------------------------------------- the network */

  const main = card('EVENTS THAT SEND ONE BIT EACH');
  const drawing = svg('svg', { class: 'lk-svg in-net', id: 'in-net', role: 'group', 'aria-label': 'The network' });
  const lines = [...NAMES].map((name, i) => {
    const line = el('div', 'in-event');
    line.append(tip(el('b', 'in-name', name), `Event ${name}`, 'EVENT', `Event ${i} in Lean. It receives ωᵢ(a) and sends aᵢ = fᵢ(ωᵢ(a)).`, 'Something that receives a signal and sends one bit.'));
    const pick = kit.choice(`in-react-${i}`, `Reaction of ${name}`, Object.entries(REACTIONS).map(([key, [label, , technical, plain]]) => [key, label, [`${name}: ${label}`, 'REACTION', technical, plain]]), (value) => { reactions[i] = value; outcome = 0; show(); });
    const rule = tip(el('span', 'in-rule'), `What ${name} receives`, 'SIGNAL', `ω${'₀₁₂₃'[i]} as a formula. ¬ not, ∧ and, ∨ or, ⊕ exactly one of the two.`, 'What this event gets to see of what the others send.');
    rule.id = `in-rule-${i}`;
    line.append(pick, rule);
    return { line, pick, rule };
  });
  const list = el('div', 'in-events');
  list.append(...lines.map(({ line }) => line));
  const message = el('p', 'lk-message');
  message.id = 'in-message';
  message.setAttribute('role', 'status');
  const left = el('div', 'lk-box');
  left.append(drawing, list);

  const table = kit.cases('in-example', CONDITIONS, EXAMPLES, load);
  const reading = kit.facts('in', [
    ['outcomes', 'OUTCOMES', COUNTED, 'Situations a with aᵢ = fᵢ(ωᵢ(a)) for all i, for the reactions chosen on the left.', 'How many courses of events fit the chosen reactions. Consistent means: always exactly one.'],
    ['consistent', 'CONSISTENT', COUNTED, 'Choices of reactions with exactly one outcome, out of 4ⁿ for n events with 4 reactions each.', 'Out of all ways to react, how many have exactly one outcome.'],
    ['joint', 'ALL ACTIVE AT ONCE', COUNTED, 'Situations in which every influence is active, out of 2ⁿ. The extra condition asks for at least one.', 'In how many situations all influences are at work together.'],
    ['loop', 'SHORTEST LOOP', COUNTED, 'Shortest cycle of the relation Influences.', 'The shortest way in which an event can influence itself through others.'],
    ['order', 'ORDER', COUNTED, 'Pairs i < j with TransGen (Influences ω) i j, if there is no loop.', 'Who comes before whom.'],
    ['theorem', 'THEOREM', 'PROVED IN LEAN', 'consistent_iff_pastFinite_order needs JointlyActive. With finitely many events, its other two conditions on finiteness always hold.', 'Whether the main theorem says anything about this network.'],
  ]);
  const jump = (id, label, action, technical, plain) => button(label, action, [label, 'CONTROL', technical, plain], `in-${id}`);
  const all = jump('all', 'ALL ACTIVE', () => look(lowest(w.all_active())), 'Goes to a situation in which every influence is active, if there is one.', 'Show a moment in which all influences are at work.');
  const whole = jump('whole', 'ACTIVE LOOP', () => look(activeLoop()), 'Goes to a situation in which a whole loop of influences is active, if there is one.', 'Show a moment in which influences run all the way round.');
  const none = jump('none', 'NO OUTCOME', () => react(3), 'The first choice of reactions without an outcome, if there is one.', 'Show reactions that contradict each other.');
  const two = jump('two', 'TWO OUTCOMES', () => react(4), 'The first choice of reactions with more than one outcome, if there is one.', 'Show reactions that leave open what happens.');
  const next = jump('next', 'NEXT OUTCOME', () => { outcome += 1; show(); }, 'These reactions have several outcomes. Shows the next one.', 'Show the other course of events that fits as well.');
  const right = el('div', 'lk-box');
  right.append(table.box, reading.box, row(all, whole, none, two, next), message);
  const stage = el('div', 'lk-stage');
  stage.append(left, right);
  main.append(stage);

  /* ---------------------------------------------------------------- what each event receives, who is active when */

  const when = card('WHO IS ACTIVE IN WHICH SITUATION');
  const grid = el('div', 'in-scroll');
  when.append(el('p', 'lk-note', 'One column per situation: the bits that all events send. Click a column to look at it, or a received bit to change the network.'), grid);

  /* ---------------------------------------------------------------- all networks of three events */

  const every = card('ALL 4,096 NETWORKS OF THREE EVENTS');
  const field = el('div', 'in-map');
  const map = tip(el('canvas', 'in-canvas'), 'All networks of three events', COUNTED, 'One cell per network: 3 events, one bit each, 16 rules per event for the bits of the other two. Neighbours differ in one entry (Gray code). Click a cell to load it.', 'Each little square is one network. Click it to see it above.');
  map.id = 'in-map';
  Object.assign(map, { width: 64, height: 64 });
  map.setAttribute('role', 'img');
  map.setAttribute('aria-label', KINDS.map(([, name], i) => `${name}: ${counts[i]}`).join('. '));
  map.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(w.memory.buffer, w.image_ptr(), 64 * 64 * 4).slice(), 64, 64), 0, 0);
  const mark = svg('svg', { class: 'in-mark', viewBox: '0 0 64 64', 'aria-hidden': 'true' });
  const here = svg('rect', { width: 2, height: 2 });
  mark.append(here);
  field.append(map, mark);
  const legend = el('div', 'in-kinds');
  const kinds = KINDS.map(([key, name, technical, plain], i) => {
    const node = button('', () => { w.load(w.next_of(i, n === 3 ? w.index() : 0)); take(3, -1); }, [name, COUNTED, `${technical} Click for the next one.`, plain], `in-kind-${key}`);
    node.classList.add(`is-${key}`);
    node.append(el('i', 'in-swatch'), el('span', '', name), el('b', '', counts[i].toLocaleString('en-US')));
    node.disabled = !counts[i];
    legend.append(node);
    return node;
  });
  const total = counts[1] + counts[2] + counts[3] + counts[4];
  const summary = el('p', 'lk-note', `${total} are consistent. ${counts[5].toLocaleString('en-US')} can have all influences active at once. ${counts[1]} do both, and none of them has a loop, as the theorem says. ${counts[7]} have no loop: the same ${counts[1]}.`);
  summary.id = 'in-summary';
  const both = el('div', 'in-every');
  both.append(field, legend);
  every.append(both, summary);
  map.addEventListener('click', (e) => {
    const box = map.getBoundingClientRect();
    const cell = (v, size) => Math.min(63, Math.max(0, Math.floor((v / size) * 64)));
    w.load(w.at(cell(e.clientX - box.left, box.width), cell(e.clientY - box.top, box.height)));
    take(3, -1);
  });

  /* ---------------------------------------------------------------- what is proved and what isn't */

  const proof = kit.proved('ω : ∀ j, (∀ i, A i) → X j says what each event receives. i influences j if in some situation another signal of i changes what j receives, and is active in a if a is such a situation. Axioms of every theorem below: [propext, Classical.choice, Quot.sound].', THEOREMS, kit.sources([
    ['MAIN THEOREM', BASE, 'definitions, the main theorem and the causal set.', 'Read the conditions and the proof.'],
    ['EXAMPLES AND LIMITS', `${BASE}Limits`, 'circle of three, AND gate, selector switch, broadcast.', 'Read the example networks of this page.'],
  ], [
    ['BAUMELER, WOLF 2016', 'https://doi.org/10.1088/1367-2630/18/1/013036', 'The space of logically consistent classical processes without causal order, New J. Phys. 18, 013036.', 'Where the circle of three comes from.'],
    ['BAUMELER ET AL. 2019', 'https://doi.org/10.1088/1361-6382/ab4973', 'Reversible time travel with freedom of choice, Class. Quantum Grav. 36, 224002.', 'Loops without contradictions, for any number of events.'],
    ['TSELENTIS, BAUMELER 2023', 'https://doi.org/10.1103/PRXQuantum.4.040307', 'Admissible Causal Structures and Correlations, PRX Quantum 4, 040307.', 'Which patterns of influence are possible at all.'],
    ['DOURDENT ET AL. 2026', 'https://arxiv.org/abs/2609.39735', 'arXiv:2609.39735, Theorem 7: the condition for at most one outcome.', 'The same test for consistency, for finitely many events.'],
  ], onOpenSource));
  const counted = kit.list('COUNTED IN THE BROWSER', 'is-numerical', [
    'Outcomes, influences, loops and all numbers of the map: every case is tried, up to 4 events and 256 choices of reactions. No proof covers these counts. Lean proves the statements about the five example networks and the theorems.',
    'Every event sends one bit and receives one bit. The theorems allow signals of any kind and infinitely many events.',
  ]);
  const limits = kit.list('NOT COVERED', '', [
    'Who can influence whom is given, not derived. The theorem doesn’t say where events or influences come from.',
    'That nature obeys the extra condition. It fails, for example, where one signal decides which of two others is heard, as in the selector switch.',
    'Quantum signals and signals with chance in them.',
    'That the order looks like the one of a spacetime: nothing here gives distances, a dimension or a speed of light.',
  ]);

  const root = el('div', 'lk-root in-root');
  root.append(claim, main, kit.pair(when, every), proof, kit.pair(counted, limits));
  container.replaceChildren(root);

  /* ---------------------------------------------------------------- state */

  const lowest = (mask) => 31 - Math.clz32(mask & -mask);
  function activeLoop() {
    for (let a = 0; a < 1 << n; a += 1) if (w.shortest_loop(a)) return a;
    return -1;
  }
  const code = () => reactions.reduce((sum, key, i) => sum | (REACTIONS[key][1] << (2 * i)), 0);
  function look(a) {
    reactions = reactions.map((_, i) => String(bit(a, i)));
    outcome = 0;
    show();
  }
  function react(which) {
    w.reactions();
    const found = out(5)[which];
    const keys = Object.keys(REACTIONS);
    reactions = reactions.map((_, i) => keys.find((key) => REACTIONS[key][1] === ((found >> (2 * i)) & 3)));
    outcome = 0;
    show();
  }
  /** Shows the network that the core now holds. */
  function take(size, which, start = '') {
    n = size;
    example = which;
    reactions = start ? start.split(' ') : Array(n).fill('0');
    outcome = 0;
    if (!start) {
      const a = w.all_active() ? lowest(w.all_active()) : activeLoop();
      if (a > 0) reactions = reactions.map((_, i) => String(bit(a, i)));
    }
    show(true);
  }
  function load(which) {
    const [, , , , , , size, rule, start] = EXAMPLES[which];
    w.reset(size);
    for (let j = 0; j < size; j += 1) for (let a = 0; a < 1 << size; a += 1) w.write(j, a, rule(a, j));
    take(size, which, start);
  }

  /** What event `j` receives, as a formula in the bits that matter to it. */
  function formula(j) {
    const from = [...Array(n).keys()].filter((i) => bit(w.influences(i), j));
    const at = (...values) => w.receives(j, from.reduce((a, i, k) => a | (values[k] << i), 0));
    const [x, y, z] = from.map(event);
    if (!from.length) return `${at()} in every situation`;
    if (from.length === 1) return at(1) ? x : `¬${x}`;
    const pairText = (f, p, q) => {
      const table2 = f(0, 0) | (f(1, 0) << 1) | (f(0, 1) << 2) | (f(1, 1) << 3);
      return { 1: `¬${p} ∧ ¬${q}`, 2: `${p} ∧ ¬${q}`, 4: `¬${p} ∧ ${q}`, 8: `${p} ∧ ${q}`, 6: `${p} ⊕ ${q}`, 9: `¬(${p} ⊕ ${q})`, 14: `${p} ∨ ${q}`, 13: `¬${p} ∨ ${q}`, 11: `${p} ∨ ¬${q}`, 7: `¬${p} ∨ ¬${q}` }[table2];
    };
    if (from.length === 2) return pairText(at, x, y);
    // Three signals: only the switch, one of them choosing between the other two.
    for (const [s, p, q] of [[0, 1, 2], [1, 0, 2], [2, 0, 1]]) {
      const value = (chosen, u, v) => { const bits = []; bits[s] = chosen; bits[p] = u; bits[q] = v; return at(...bits); };
      const [one, other] = [1, 0].map((chosen) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => value(chosen, u, v)).join(''));
      const plain = { '0101': [x, y, z][p], '0011': [x, y, z][q], 1010: `¬${[x, y, z][p]}`, 1100: `¬${[x, y, z][q]}` };
      if (plain[one] && plain[other]) return `${plain[one]} if ${[x, y, z][s]}, else ${plain[other]}`;
    }
    return `from ${x}, ${y}, ${z}, see table`;
  }

  /* ---------------------------------------------------------------- drawing */

  let places = [];
  function draw(now) {
    const { clientWidth: width, clientHeight: height } = drawing;
    if (!width) return;
    const r = 27;
    const [cx, cy] = [width / 2, height / 2 + (n === 3 ? 22 : 0)];
    const [rx, ry] = [Math.min(width / 2 - 62, n === 3 ? 165 : 190), height / 2 - r - 10 + (n === 3 ? 14 : 0)];
    places = [...Array(n).keys()].map((i) => {
      const turn = (n === 2 ? 0.75 : 0) + i / n;
      return [cx + rx * Math.sin(2 * Math.PI * turn), cy - ry * Math.cos(2 * Math.PI * turn)];
    });
    const loop = now < 0 ? [] : out(w.shortest_loop(now));
    const inLoop = (i, j) => loop.some((v, k) => v === i && loop[(k + 1) % loop.length] === j);
    const parts = [];
    for (const [i, j] of edges()) {
      const [[ax, ay], [bx, by]] = [places[i], places[j]];
      const length = Math.hypot(bx - ax, by - ay);
      const [ux, uy] = [(bx - ax) / length, (by - ay) / length];
      const bend = bit(w.influences(j), i) ? 0.16 : 0; // apart from the arrow that runs the other way
      const [mx, my] = [(ax + bx) / 2 + uy * bend * length * 1.5, (ay + by) / 2 - ux * bend * length * 1.5];
      const toward = (px, py, qx, qy, by2) => { const d = Math.hypot(qx - px, qy - py); return [px + ((qx - px) / d) * by2, py + ((qy - py) / d) * by2]; };
      const [sx, sy] = toward(ax, ay, mx, my, r + 3);
      const [ex, ey] = toward(bx, by, mx, my, r + 13);
      const [tx, ty] = toward(bx, by, mx, my, r + 3);
      const [nx, ny] = [(ty - ey) / 2, (ex - tx) / 2];
      const state = now < 0 ? 'is-open' : bit(w.active(now, i), j) ? (inLoop(i, j) ? 'is-active is-loop' : 'is-active') : 'is-idle';
      const group = svg('g', { class: `in-arrow ${state}`, 'data-edge': `${event(i)}${event(j)}` });
      const f = (v) => v.toFixed(1);
      group.append(
        svg('path', { class: 'in-reach', d: `M${f(sx)} ${f(sy)}Q${f(mx)} ${f(my)} ${f(ex)} ${f(ey)}` }),
        svg('path', { class: 'in-line', d: `M${f(sx)} ${f(sy)}Q${f(mx)} ${f(my)} ${f(ex)} ${f(ey)}` }),
        svg('path', { class: 'in-head', d: `M${f(tx)} ${f(ty)}L${f(ex + nx)} ${f(ey + ny)}L${f(ex - nx)} ${f(ey - ny)}Z` }),
      );
      tip(group, `${event(i)} → ${event(j)}: ${now < 0 ? 'no outcome' : state === 'is-idle' ? 'idle' : 'active'}`, 'INFLUENCE', now < 0 ? 'i influences j in some situation. These reactions have no outcome, so there is no situation to look at.' : state === 'is-idle' ? 'Not active here: with the other bit of the sender, the receiver gets the same.' : 'ActiveAt ω a i j: with the other bit of the sender, the receiver gets something else.', now < 0 ? 'An influence. With these reactions nothing fits, so nobody can say whether it is at work.' : state === 'is-idle' ? `Right now it makes no difference to ${event(j)} what ${event(i)} sends. In another situation it does.` : `If ${event(i)} sent the opposite now, ${event(j)} would receive something else.`);
      parts.push(group);
    }
    places.forEach(([x, y], i) => {
      const sent = now < 0 ? '?' : bit(now, i);
      const got = now < 0 ? '?' : w.receives(i, now);
      const group = svg('g', { class: `in-node${sent === 1 ? ' is-one' : ''}`, id: `in-node-${i}`, role: 'button', tabindex: 0, 'aria-label': `${event(i)} receives ${got}, sends ${sent}` });
      group.append(
        svg('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r }),
        svg('text', { class: 'in-letter', x: x.toFixed(1), y: (y - 1).toFixed(1), 'text-anchor': 'middle' }, event(i)),
        svg('text', { class: 'in-bits', x: x.toFixed(1), y: (y + 15).toFixed(1), 'text-anchor': 'middle' }, `${got}▸${sent}`),
      );
      tip(group, `${event(i)}: receives ${got}, sends ${sent}`, 'EVENT', 'Received bit ▸ sent bit. Click: this event sends the opposite, whatever it receives.', 'Left what it receives, right what it sends. Click to make it send the other bit.');
      const act = () => { reactions[i] = String(sent === '?' ? 0 : 1 - sent); outcome = 0; show(); };
      group.addEventListener('click', act);
      group.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); document.getElementById(`in-node-${i}`)?.focus(); } });
      parts.push(group);
    });
    drawing.replaceChildren(...parts);
  }
  const edges = () => [...Array(n).keys()].flatMap((i) => members(w.influences(i)).map((j) => [i, j]));

  /* ---------------------------------------------------------------- the table of situations */

  let cells = [];
  function build() {
    const size = 1 << n;
    // Read as numbers with A first, so that the columns stand in the usual order.
    const order = [...Array(size).keys()].map((v) => [...Array(n).keys()].reduce((a, i) => a | (bit(v, n - 1 - i) << i), 0));
    const line = (label, className, parts, make) => {
      const node = el('tr', className);
      const title = tip(el('th', '', label), ...parts);
      title.scope = 'row';
      node.append(title, ...order.map((a) => { const cell = el('td'); cell.dataset.a = a; make(cell, a); return cell; }));
      return node;
    };
    const t = el('table', `in-table is-${n}`);
    const body = el('tbody');
    body.append(line('SENT', 'in-sent', ['Situation', 'SITUATION', 'a = (a_A, a_B, …), the bits that all events send.', 'One possible state of affairs: who sends what.'], (cell, a) => {
      const text = members((1 << n) - 1).map((i) => bit(a, i)).join('');
      const node = tip(el('button', 'in-pick', text), `Situation ${text}`, 'SITUATION', 'Look at this situation: every event sends its bit of it, whatever it receives.', 'Show this case in the drawing.');
      node.type = 'button';
      node.id = `in-at-${text}`;
      node.addEventListener('click', () => look(a));
      cell.append(node);
    }));
    for (let j = 0; j < n; j += 1) {
      body.append(line(`${event(j)} RECEIVES`, j ? 'in-gets' : 'in-gets is-first', [`What ${event(j)} receives`, 'SIGNAL', `ω(a) for event ${event(j)}. No event here reads its own bit, which a consistent network excludes (no_self_influence), so two columns always change together.`, 'What this event gets in each case. Click a bit to change the network.'], (cell, a) => {
        const node = tip(el('button', 'in-bit', String(w.receives(j, a))), `${event(j)} receives ${w.receives(j, a)}`, 'SIGNAL', 'Click to flip this entry of ω, and the one that differs only in the bit of this event.', 'Click to change what this event receives in this case.');
        node.type = 'button';
        node.id = `in-w-${j}-${a}`;
        node.addEventListener('click', () => {
          w.write(j, a, 1 - w.receives(j, a));
          example = -1;
          show(true);
          document.getElementById(node.id)?.focus({ preventScroll: true });
        });
        cell.append(node);
      }));
    }
    edges().forEach(([i, j], k) => {
      body.append(line(arrow([i, j]), k ? 'in-edge' : 'in-edge is-first', [arrow([i, j]), 'INFLUENCE', 'Influences ω i j: active in at least one situation.', `In some situation it matters to ${event(j)} what ${event(i)} sends.`], (cell, a) => {
        const on = bit(w.active(a, i), j);
        cell.className = on ? 'is-active' : 'is-idle';
        tip(cell, `${arrow([i, j])}: ${on ? 'active' : 'idle'}`, 'INFLUENCE', on ? 'ActiveAt ω a i j: the other bit of the sender would change what the receiver gets.' : 'The receiver gets the same for both bits of the sender.', on ? 'At work in this case.' : 'Makes no difference in this case.');
        cell.setAttribute('aria-label', on ? 'active' : 'idle');
      }));
    });
    const full = w.all_active();
    body.append(line('ALL ACTIVE', 'in-full is-first', ['All influences active', 'EXTRA CONDITION', 'JointlyActive ω: at least one tick in this row.', 'The extra condition holds if at least one column is ticked.'], (cell, a) => {
      cell.textContent = bit(full, a) ? '✓' : '✗';
      cell.classList.add(bit(full, a) ? 'is-yes' : 'is-no');
    }));
    t.append(body);
    grid.replaceChildren(t);
    cells = [...t.querySelectorAll('td')];
  }

  /* ---------------------------------------------------------------- everything that depends on the state */

  function show(changed = false) {
    if (changed) {
      build();
      table.show(example);
      lines.forEach(({ line, rule }, i) => {
        line.hidden = i >= n;
        if (i < n) put(rule, `receives ${formula(i)}`);
      });
      const kind = n === 3 ? w.kind_now() : -1;
      kinds.forEach((node, i) => kit.press(node, i === kind));
      here.classList.toggle('is-on', n === 3);
      if (n === 3) {
        const p = w.place(w.index());
        set(here, { x: (p & 63) - 0.5, y: (p >> 6) - 0.5 });
      }
    }
    lines.forEach(({ pick }, i) => pick.show(reactions[i]));
    const found = w.outcomes(code());
    const fits = [...Array(1 << n).keys()].filter((a) => bit(found, a));
    const now = fits.length ? fits[outcome % fits.length] : -1;
    draw(now);
    for (const cell of cells) cell.classList.toggle('is-now', Number(cell.dataset.a) === now);
    next.hidden = fits.length < 2;

    w.reactions();
    const [zero, one, more] = out(3);
    const choices = zero + one + more;
    const consistent = one === choices;
    const full = members16(w.all_active()).length;
    const loop = out(w.shortest_loop(ALL));
    const links = edges();
    const order = [...Array(n).keys()].flatMap((i) => members(w.later(i)).map((j) => `${event(i)}\u00a0<\u00a0${event(j)}`));
    all.disabled = !full;
    whole.disabled = activeLoop() < 0;
    none.disabled = !zero;
    two.disabled = !more;
    const v = reading.values;
    put(v.outcomes, String(fits.length));
    v.outcomes.className = fits.length === 1 ? '' : 'is-bad';
    put(v.consistent, `${consistent ? 'YES' : 'NO'}, ${one}/${choices}`);
    v.consistent.className = consistent ? 'is-good' : 'is-bad';
    put(v.joint, full ? `YES, ${full}/${1 << n}` : `NO, 0/${1 << n}`);
    v.joint.className = full ? 'is-good' : 'is-bad';
    put(v.loop, loop.length ? loopText(loop) : 'NONE');
    put(v.order, loop.length ? 'NONE' : order.length ? order.join(', ') : 'NO RELATIONS');
    put(v.theorem, full ? 'APPLIES' : 'SILENT');

    const active = now < 0 ? [] : links.filter(([i, j]) => bit(w.active(now, i), j));
    const idle = links.filter((link) => !active.includes(link));
    const round = now < 0 ? [] : out(w.shortest_loop(now));
    let first;
    if (now < 0) first = 'No outcome: in every situation some event would have to react otherwise.';
    else if (fits.length > 1) first = `${fits.length} outcomes fit the same reactions.`;
    else if (!links.length) first = 'One outcome. Nobody influences anybody.';
    else if (round.length) first = `One outcome, with a whole loop active: ${loopText(round)}. ${idle.length ? `Idle: ${several(idle.map(arrow))}.` : 'No influence is idle.'}`;
    else if (!idle.length) first = `One outcome, with ${links.length > 1 ? `all ${links.length} influences` : 'the only influence'} active.`;
    else first = `One outcome. ${active.length ? `Active: ${several(active.map(arrow))}.` : 'No influence is active.'} Idle: ${several(idle.map(arrow))}.`;
    let second;
    if (consistent && full) second = 'Consistent, and all influences can be active at once: with both conditions there is no loop.';
    else if (consistent && loop.length) second = 'Consistent, but the influences are never all active at once. The theorem is silent, and there is a loop.';
    else if (consistent) second = 'Consistent, but the influences are never all active at once. The theorem is silent, although there is no loop.';
    else if (full) second = 'All influences can be active at once, and there is a loop. So by the theorem the network can’t be consistent, and it isn’t.';
    else second = 'Neither condition holds. The theorem is silent.';
    put(message, `${first} ${second}`);
  }
  const members16 = (mask) => [...Array(16).keys()].filter((a) => bit(mask, a));

  load(example);
  const observer = kit.sized([drawing], () => show());

  return {
    setPaused() {},
    destroy() { observer.disconnect(); },
  };
}
