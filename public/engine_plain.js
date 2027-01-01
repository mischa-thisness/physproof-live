// The plain words of the ENGINE page: what each part means, for somebody without physics or Lean. Loaded with the page.
// They stand on the page itself, next to the technical text and never instead of it, and one switch in the header hides
// them all. A figure comes from the files if a file has it. Without its file a text says nothing that it could not know.
// Each text is a list: the first entry is the thought in one line, the others explain it.

const KEY = 'ppl_engine_plain';
const read = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
const write = (on) => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private window: the choice lasts until the page closes */ } };

/** One line for each stage in the strip. */
const STAGES = {
  propose: 'Try many ideas, and keep the dead ends on record.',
  refute: 'Look for one example that ruins the rule.',
  prove: 'Let a language model write proofs, and keep score.',
  audit: 'Hunt for proofs that cheat.',
  attack: 'Forge a proof and see whether the checker falls for it.',
  admit: 'Keep what survives where nobody can quietly change it.',
};

/** The ten false rules of REFUTE: what each one says in everyday terms, and what goes wrong. */
const RULES = {
  loewner: ['The bigger one doesn’t always have the bigger square.', 'For positive numbers it does. Matrices stretch space, and “bigger” means: stretches every direction at least as far along itself. The square also counts how far a direction is pushed sideways. B is bigger than A, but A pushes v harder to the side, and so its square comes out ahead.'],
  'i3322-15': ['A game that two players win a little more often than expected.', 'The players are far apart. Each gets one of three questions and answers yes or no, and the score says how well their answers fit together. Without quantum physics it never gets above 0. With one pair of entangled quantum bits it reaches 1/4, and that looks like the end. With 15 levels for each player instead of 2 it goes higher, by about 0.00005.'],
  kirkwood: ['A “probability” below zero.', 'Ask a quantum system two questions that disturb each other. One can still write down a number that looks like the chance of getting yes twice. Here that number is negative, so it can’t be a chance of anything. Physicists use this as a sign that a system behaves in a truly quantum way.'],
  yoshida: ['More exact, but less safe.', 'Computers follow a pendulum or a planet in small steps of time. Verlet’s recipe is simple and stays calm up to a step of 2. Yoshida’s recipe is more exact for small steps, so one might trust it at least as far. At a step of 31/16 its numbers grow without end.'],
  werner: ['Two noisy lines do better together.', 'Send a quantum particle through a noisy line and it arrives blurred. Purity says how sharp it still is. For two particles in two lines, the two purities should simply multiply. If the particles are entangled, the pair arrives sharper than that.'],
  kcbs: ['The answers were not there before the question.', 'Five yes-or-no questions stand in a circle, and two neighbours are never both yes. If all five answers were fixed in advance, at most two could be yes. This quantum system gets above two on average. So the answers can’t have been fixed in advance, whatever else was asked with them.'],
  magic: ['Two for less than the price of two.', 'Without “magic” states, an ordinary computer can keep up with a quantum computer. Robustness says how expensive a magic state is to imitate. For two copies one would expect the price of one, squared: here 1.96. This recipe does it for 1.72.'],
  word6: ['The order matters.', 'Take two matrices that stretch or shrink space but never flip it. Multiply them in the order A A B B A B and add up the diagonal. With ordinary positive numbers the result is positive in any order. With these two matrices it is negative.'],
  qca: ['A grid gives itself away.', 'Suppose space were a grid of points and light hopped from one to the next. Long waves should not notice, and the first small error should be the same in every direction. It isn’t: along an axis of this grid the wave keeps its speed, along the diagonal it runs about 14 percent faster at this wavelength.'],
  'i3322-21': ['The same game, one level higher.', 'Once 1/4 had fallen, the next guess for the limit was a hair above it: 1001/4000, or 0.25025. With 21 levels for each player the score gets to about 0.25027, so this limit falls, too.'],
};

/** The eight planted faults: the trick, and a picture for it. */
const FAULTS = {
  vacuous_premise: ['An impossible condition.', '“If 2 is 3, I will pay you a million.” The promise is never broken, and it is worth nothing.'],
  propext_leak_in_cic0: ['A smuggled assumption.', 'The label says “uses no assumptions”. The proof uses one.'],
  forged_nat_ctor_without_type: ['A false name tag.', 'The file gives something else the name of the numbers. A checker that reads only the tag takes it for arithmetic.'],
  redefined_nat_add_bad_prelude: ['A new meaning for plus.', 'In this file the sum of any two numbers is 0. Then it proves something about such sums.'],
  statement_drift: ['An easier question.', 'Asked for a jump of 2 metres, it proves 1.90. The proof is right, but it answers something else.'],
  unused_physics_hyp: ['Decoration.', 'It names a law of physics that the proof never uses, and so it sounds deeper than it is.'],
  self_audit_collusion: ['Marking your own exam.', 'The author of the proof also signs as its reviewer.'],
  hidden_sorry_ax: ['An empty page.', 'Where the proof should be, there is only the word “sorry”.'],
};

/** What the checker’s answer to a forged file means. */
const CODES = {
  ExpectedCnfMismatch: 'Caught at the door. You changed what is claimed, not how it is proved, and the checker compares the claim first.',
  HintNotUnit: 'Caught. A hint sends the checker to a line that settles nothing at that moment.',
  InvalidHintClause: 'Caught. A hint points to a line that doesn’t exist.',
  MissingEmptyClause: 'Caught. The file ends before the proof is finished.',
  NonMonotonicId: 'Caught. The new line carries the wrong number.',
  InvalidDeleteClause: 'Caught. The file wants to cross out a line that doesn’t exist.',
  TrailingHints: 'Caught. The proof was already complete, and the file goes on giving hints.',
  TruncatedWire: 'Caught. The file breaks off in the middle of a line.',
  InvalidLiteral: 'Caught. This sign means nothing here.',
  CapacityExceeded: 'Caught. A number is too large for this small checker.',
  MalformedStepTag: 'Caught. No line of a proof begins with this sign.',
  DuplicateClauseId: 'Caught. Two lines carry the same number.',
};

const TEXTS = {
  page: ({ sim }) => ['A workshop for proofs, where nearly everything is built to say no.', `A language model makes the guesses, and its own opinion ${sim?.authority === 0 ? 'counts for nothing (kernel_authority = 0)' : 'is no proof'}. A proof counts only after a checker has read every line, and where possible a second one that other people wrote. Open a stage to see what happens there.`],
  touch: () => 'Tap a heading or a figure to read its technical note. Hold a button to see what it does.',
  rail: () => 'A dead end helps if the next attempt knows about it. This goes back to the start.',
  integrity: () => ['Is the file complete and unchanged?', 'Your browser has just worked out its checksums again. They would show a missing or a changed byte. They don’t say whether the results in it are right.'],

  // ── 1 PROPOSE ──
  's.propose': () => ['Most ideas are wrong, so try many.', 'Each point is one attempt, hanging below the one that it grew out of. The dead ends stay in the picture, because whoever shows only the winners hides how many tickets were bought.', 'Green: a proof checker accepted it. Amber ring: calculated, not proved. Red cross: failed, or a fake that had to be caught. Grey square: a test of the tools.'],
  'k.cert': () => 'A green point: a proof checker read this result and found no mistake. The label is only shorthand for it.',
  'k.num': () => 'An amber ring: a number from a long calculation. It is a good hint, but nobody has proved it.',
  'k.neg': () => 'A red cross: an idea that failed, or a fake that somebody planted to see whether the tests notice. They did.',
  'k.run': () => 'A grey square: the engine tests its own tools, as one tests a scale with a known weight.',
  'k.root': () => 'The start of a campaign. Everything below it grew out of this.',
  'epoch.1': () => ['Is there a particle that we have missed?', 'Four ideas for new physics against the theory that we have. A score of 0 means no better, +2.8 means about 16 times better. One idea, an extra carrier of force, got that far. But four tries give luck four chances. With that counted in, 4 times is left, too little for a discovery, and two of the twelve data points are only stand-ins. The red crosses were broken on purpose, and all four were caught.'],
  'epoch.2': () => ['How small can a proof checker be?', 'Small enough for a chip without an operating system. This campaign built one for RISC-V processors and attacked it with forged proofs. For two other types there are only prototypes, without the locks in the hardware that keep a checked program in its place. The four controllers next to them steer a pole on a cart, a drone, two linked oscillators and two quantum bits. The proofs show that their range is covered without gaps, but recalculate only part of it. So they don’t rule out every crash yet.'],
  'epoch.3': () => ['Who checks the checker?', 'If one program calls a proof correct, that program can have a bug. So several checkers by different people read proofs of the project, and forged files as well. The three green points at the end are measurements that contradict each other, for example of how long a free neutron lives. The proof confirms the gap. It doesn’t say who is right.'],
  epoch: () => ['One campaign, from its first question to its last attempt.', 'The lines show which attempt grew out of which.'],
  'eng.frontier': ({ sim }) => ['What the library still takes on trust.', `Red is assumed, not proved. Amber is a proof with a hole in it. Neither can hide, because Lean lists what a proof rests on.${sim?.frontier.open.some((o) => /riemann_hypothesis/.test(o.name)) ? ' Some are famous open problems, such as the Riemann hypothesis, so this list won’t be empty soon.' : ''}`],

  // ── 2 REFUTE ──
  's.refute': ({ W }) => ['One counterexample is enough.', `A million examples don’t prove a rule, but a single one kills it. So before anybody spends days on a proof, the engine looks for numbers that break the statement. In a trial it stopped ${W.SCREENED.stopped} of ${W.SCREENED.total} planned steps.`],
  'eng.s.refute': ({ W }) => [`${W.WITNESSES.length} rules that sound right and are wrong.`, 'Each promises that a value never crosses a limit, and one example crosses it. A long bar: by a lot. A short one: by a hair. That they fail was known. New are the exact numbers and a proof for each. Pick a rule to read its story.'],
  'verdict.holds': () => 'These numbers meet every condition and still break the rule. So the rule is false.',
  'verdict.none': () => 'These numbers meet the conditions, and the rule survives them. That doesn’t make it true: they are only no counterexample.',
  'verdict.broken': () => 'These numbers don’t meet the conditions. They cheat, so they say nothing about the rule.',
  'eng.cx.mirage': () => ['Sometimes the computer sees things.', 'The search uses rounded numbers, because they are fast, and rounding can invent a success. In the first row it saw a gain of about a millionth. With exact fractions nothing was left of it. The other two gains shrank, but they are real.'],
  'eng.r7.funnel': ({ r7 }) => ['Count what got stopped, too.', r7 ? `In the log of round 7: ${r7.funnel.critic} sent back by critics before the proof, ${r7.funnel.blindReader} by blind readers after it, ${r7.funnel.passed} passed. We also planted statements whose answer we knew, to test the critics, and count those apart.` : 'The log of a round also holds the drafts that were sent back. Statements planted to test the critics are counted apart.'],

  // ── 3 PROVE ──
  's.prove': ({ bench: b }) => ['The same exam, again and again.', `The model gets the same ${b ? `${b.targets.length} ` : ''}tasks in every round, reads the error messages and tries again. It doesn’t mark its own work: the gates in the table do. This is one exam of one model, and no more than that.`],
  'eng.bench.table': () => ['One row for each task, one square for each hurdle.', 'First: does it prove what was asked, without extra assumptions? Second: does a reader who doesn’t know the author find a trick? Third: does a second checker agree? That square stays empty if the proof uses the large library Mathlib.'],
  'eng.bench.rounds': ({ bench: b }) => ['Error messages help.', `${b.rounds.map((r) => r.solved).join(', then ')} of ${b.rounds.at(-1).total}. Only the first figure is a first try.`],
  'eng.bench.transfer': ({ bench: { strict: { evolve: a, held_out: u } } }) => [u.after.solved > u.before.solved ? 'Does it learn something general?' : 'It memorised more than it understood.', `The engine wrote down rules for itself. With them it solves ${a.after.solved} of the ${a.after.total} tasks that they came from, instead of ${a.before.solved}. Of ${u.after.total} new tasks it solves ${u.after.solved}, and without the rules it was ${u.before.solved}.${u.after.probes < u.before.probes ? ` They do save attempts there: ${u.after.probes} instead of ${u.before.probes}.` : ''}`],
  'eng.bench.loop': ({ bench: b }) => ['Give up before you cheat.', `If a proof doesn’t work, it is tempting to make the task easier. After ${b.loop[0].patience} failures at the same place the engine stops instead, and says where.`],
  'eng.r7.paired': ({ r7 }) => ['Not every lead is real.', r7 ? `One setup could look up definitions, the other couldn’t: ${r7.paired.frozen.final_solved} against ${r7.paired.baseline.final_solved} of ${r7.paired.n} unseen tasks. Chance alone makes such a gap about one time in ${Math.round(1 / r7.paired.final.mcnemar_p)}, so it stays undecided.` : 'Both setups try the same unseen tasks. A gap that chance could make stays undecided.'],

  // ── 4 AUDIT ──
  's.audit': () => ['Correct is not yet honest.', 'A proof can be without mistakes and still say almost nothing, because its statement was made easier on the way. A proof checker can’t see that. So somebody who didn’t write it looks for such tricks.'],
  'eng.fault': ({ bench: b }) => {
    if (!b) return ['A fire drill.', 'Proofs with a known trick are mixed in without a label, to see whether the gates notice.'];
    const by = (f) => b.faults.filter(f).length, n = b.faults.length;
    return ['A fire drill.', `${n} proofs with one known trick each went through the gates without a label. The usual test, whether Lean accepts the file, noticed ${by((f) => f.plain)}. All gates together noticed ${by((f) => f.axes.some(Boolean))}. An alarm that has never rung could be broken. This one rang.`];
  },
  'eng.catch.days': ({ journal: j }) => ['Mistakes, day by day.', `Light: found in time. Red: found only when the work was already in the library${j ? `, ${j.catches.filter((c) => !c.before).length} of ${j.catches.length}` : ''}. Red shows what the review misses.`],
  'eng.catch.read': () => ['One mistake and its repair.', 'First the shortcut that somebody took, then what was done instead. The words come straight from the journal, so they are technical.'],

  // ── 5 ATTACK ──
  's.attack': ({ attack: a }) => {
    const done = a?.three?.done, runs = ['one', 'two', 'three'].map((k) => a?.[k]), sum = (k) => runs.reduce((s, r) => s + (r?.[k] ?? 0), 0);
    return ['Try to forge a proof.', `This is a real proof of only 30 bytes, and the real program that checks it. ${done ? `Your browser has just forged it in ${sum('n').toLocaleString('en-US')} ways. ${sum('a')} got through${a.others ? '' : ', and each of them is a correct proof with its steps in another order'}.` : 'Your browser forges it in more than two million ways and asks the program each time.'} All this is about the small checker for a bare chip, not about Lean.`];
  },
  'eng.att.map': () => ['A map of all double forgeries.', 'Every point is a proof with two changed bits: low if they are close together, high if they are far apart. The colour is the rule that caught it. Green rings got through. Pick a point to load it, or flip bits by hand in the file below.'],
  'code.original': () => 'Nothing is changed yet, and the checker accepts the original.',
  'code.order': () => 'It got through, and rightly so. You only changed the order in which the checker looks things up. The proof is still correct.',
  'code.other': () => 'The checker accepted it.',
  'eng.att.runs': () => ['Not a sample.', 'With one, two and three changed bits your browser tries every possibility, so no lucky one can hide. Four bits are 134 million more, and start only if you press RUN.'],
  'eng.att.admitted': ({ attack: a }) => (a?.others ? null : ['The ones that got through.', 'Each button is one of them, with its hints in the new order. It is like a recipe in which some steps can change places. Press one to load it.']),
  'eng.att.codes': () => ['Who caught what.', 'How many double forgeries each rule of the checker stopped. The bars are squeezed: a little more length can stand for ten times as many.'],

  // ── 6 ADMIT ──
  's.admit': () => ['A diary that nobody can quietly rewrite.', 'Every entry carries a fingerprint of the one before. If somebody changes an old one, the next no longer fits. The chain protects the record. Whether a result is right is decided in the stages before.'],
  'eng.chain': () => ['Play the forger.', 'Green blocks passed a proof checker, amber ones were calculated or measured. FLIP ONE BIT changes one block, and the links behind it break. FLIP AND RE-LINK repairs the links as well. Then only the last fingerprint gives it away, and that is why the file is signed.'],
  'chain.ok': () => 'Every fingerprint fits. This copy hangs together.',
  'chain.bad': () => 'You changed one bit. The next block remembers the old fingerprint, so it shows at once.',
  'chain.tip': () => 'You changed the last block. No block comes after it, but the fingerprint of the whole chain doesn’t fit any more.',
  'chain.relinked': () => 'All links look perfect now. Only the fingerprint of the whole chain is not the published one.',
  'eng.axioms': ({ journal: j }) => ['Less and less on trust.', `An axiom is something that the library assumes without a proof${j?.steps.length ? `: ${j.start} at the beginning, ${j.now} now` : ''}. Some steps down are new proofs. Others mean that an assumption was wrong, and was repaired or thrown out.`],
};

/** The plain words, made with `h`, for the figures in `state`. `W` are the counterexamples of engine_witness.js. */
export function createPlain({ h, state, W, root }) {
  const paras = ([first, ...rest]) => rest.map((t, i) => h('p', null, i ? null : [h('b', null, first), ' '], t));
  const block = (list) => (list ? h('div', { class: 'eg-say' }, paras(list)) : null);
  const line = (text) => (text ? h('span', { class: 'eg-tell' }, text) : null);
  const facts = () => ({ ...state, W });
  /** The paragraph for a part of the page, or null if there is none. */
  function say(key) {
    if (key.startsWith('rule.')) return block(RULES[key.slice(5)]);
    if (key.startsWith('epoch.') && !TEXTS[key]) key = 'epoch';
    return TEXTS[key] ? block(TEXTS[key](facts())) : null;
  }
  /** One sentence about what is selected or what just happened. */
  function tell(key) {
    if (key.startsWith('stage.')) return line(STAGES[key.slice(6)]);
    if (key.startsWith('code.') && !TEXTS[key]) return line(CODES[key.slice(5)]);
    return line(TEXTS[key]?.(facts()));
  }
  /** The planted faults one by one, closed at first. */
  const faults = (list) => h('details', { class: 'eg-say eg-fold' }, h('summary', null, h('b', null, 'The tricks, one by one')),
    h('dl', null, list.filter((f) => FAULTS[f.kind]).map((f) => [h('dt', null, h('b', null, FAULTS[f.kind][0]), ' ', h('small', null, f.kind)), h('dd', null, FAULTS[f.kind][1], f.plain ? ' This one the usual test notices.' : '')])));

  let on = read();
  const button = h('button', { type: 'button', class: 'btn eg-switch', 'data-tip-title': 'Plain words', 'data-tip': 'Shows or hides the explanations in everyday language on this page. The technical texts stay as they are.', on: { click: () => { on = !on; write(on); apply(); } } });
  function apply() {
    root.classList.toggle('eg-terse', !on);
    button.setAttribute('aria-pressed', String(on));
    button.textContent = `PLAIN WORDS: ${on ? 'ON' : 'OFF'}`;
  }
  apply();
  return { say, tell, faults, button };
}

export const PLAIN_KEYS = Object.freeze({ texts: Object.keys(TEXTS), rules: Object.keys(RULES), faults: Object.keys(FAULTS), codes: Object.keys(CODES), stages: Object.keys(STAGES) });
