// #lab/cliff: The Six-Body Cliff & Gravity Decoder.
// Explores OpenAI's Dec 31 Newtonian N-body threshold theorems (restated in PhysProof)
// alongside our own theorems about a softened force and about halting probabilities.
// lab_cliff.wasm calculates the orbits, the decoder and the prefix budget. The grid and curve of panel 2 and the
// target shapes of panel 4 are drawn from invented values; the page says so next to them.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const papers = await import(`./papers.js${new URL(import.meta.url).search}`);
const { el, svg, tip, put, set, button, card, row, choice } = kit;

const PROVED_OAI = 'PROVED IN LEAN (OPENAI · E0)';
const SIMULATED = 'SIMULATED IN WASM';
const DRAWN = 'DRAWN · INVENTED VALUES';
const BODY_COLORS = ['var(--live)', 'var(--pure)', 'var(--sorry)', 'var(--ax)', 'var(--neon)', 'var(--ink-0)'];

const CUTOFF_PRESETS = [
  ['0', '0 (near-singular)', ['Almost no softening (browser floor 0.02)', SIMULATED, 'Uses numerical floor r_eff = 0.02 in the browser integrator so that the steps stay finite. Newton’s own force has no such floor.', 'Almost no softening: close passes kick the bodies hard.']],
  ['0.12', 'r_min = 0.12', ['Softening length r_min = 0.12', SIMULATED, 'Plummer softening V = -G m_i m_j / sqrt(r^2 + r_min^2) with r_min = 0.12; matches SoftenedNewtonianCompleteness.lean.', 'A little softening: the pull between two bodies has a largest value.']],
  ['0.35', 'r_min = 0.35', ['Softening length r_min = 0.35', SIMULATED, 'Plummer softening with r_min = 0.35; globally Lipschitz vector field with a single global trajectory for every initial state.', 'More softening: close passes bend the orbits gently.']],
  ['0.8', 'r_min = 0.80', ['Softening length r_min = 0.80', SIMULATED, 'Large Plummer softening r_min = 0.80; weak peak pair acceleration <= G m_j / 0.64.', 'Strong softening: the kicks almost disappear.']],
];

const BODY_CHOICES = [2, 3, 4, 5, 6].map((n) => [
  String(n),
  `${n} bodies`,
  [`N = ${n} equal-mass bodies`, n >= 6 ? 'BLOW-UP REGIME' : n === 5 ? 'SUPERHYPERBOLIC REGIME' : 'ASYMPTOTIC REGIME',
    n <= 4 ? 'Point masses under Newton’s force in 2D or 3D (OpenAI, restated): almost every start moves forever and q(t)/t has a finite limit.'
      : n === 5 ? 'At N = 5 (OpenAI, restated), almost every start still avoids finite-time blow-up, yet a positive-volume set grows faster than any linear speed (diam(q)/t -> inf).'
        : 'At N >= 6 (OpenAI, restated), a positive-volume set blows up to infinite diameter in finite time without colliding.',
    n <= 4 ? 'Up to four point masses almost always end up with steady speeds.'
      : n === 5 ? 'Five point masses almost always move forever, but some starts grow faster than any steady speed.'
        : 'From six point masses on, a real share of the starts reaches infinity in finite time.'],
]);

const DEC_PRESETS = [4, 16, 64, 256, 1024].map((e) => [
  String(e),
  `e = ${e}`,
  [`Exponent e = ${e} (|x| ~ 2^${e})`, 'EXACT DECODER',
    `Evaluates padicValNat 2 (Nat.log 2 (Nat.log 2 floor(|x|))) at floor(log2 floor(|x|)) = ${e}.`,
    `Jump straight to a coordinate near 2^${e}.`],
]);

const KRAFT_PROGS = [
  [0, '0', 1, '1/2'],
  [1, '10', 2, '1/4'],
  [2, '110', 3, '1/8'],
  [3, '1110', 4, '1/16'],
  [4, '11110', 5, '1/32'],
  [5, '111110', 6, '1/64'],
];

const THEOREMS = [
  ['newtonian_sharp_escape_thresholds', 'OpenAI (restated): In 2D or 3D idealized Newtonian gravity with positive point masses (G = 1), 2..5 bodies exist globally for a.e. starts while N >= 6 blows up in finite time on a positive-volume set; mean velocity q(t)/t converges a.e. for 2..4 while N >= 5 has positive-volume superhyperbolic growth.', 'd = 2 or 3, positive masses, G = 1, idealized 1/r point masses', 'OpenAI Math Dec 31 theorem restated in PhysProof; Newtonian inverse-square pull is assumed, not derived.', 'Four point masses almost always end up with steady speeds. Five almost always move forever, but some starts keep getting faster. With six, a real share of the starts reaches infinity in finite time.'],
  ['semiclassical_newtonian_escape_limit & six_body_gravitational_entanglement_divergence', 'OpenAI (restated): For n >= 2 positive point masses in 2D/3D (G = 1) at any fixed positive time t > 0 and quantum launches whose Husimi distributions converge weakly to mu << vol as h -> 0+, the Husimi ball detection probability P(r, h) satisfies lim_{r->inf} lim_{h->0+} P(r, h) = classical survival of mu while lim_{h->0+} lim_{r->inf} P(r, h) = 1; assuming also vol << mu (so vol << mu << vol), these limits disagree iff n >= 6. For 6 equal-mass (1/6) bodies in 3D launched from a zero-entanglement pure product state with scaled standard Gaussian Husimi limit, reduced pure-state entanglement diverges uniformly across every nontrivial bipartition on every compact time interval avoiding 0 as h -> 0+.', 'G = 1, d in {2,3}, n >= 2, m_i > 0, t > 0, Husimi limit -> mu, mu << vol (diagram) & vol << mu (split); N = 6, 3D, m_i = 1/6, pure product launch with scaled standard Gaussian Husimi limit, compact J avoiding 0 (entanglement)', 'OpenAI Math Dec 31 theorems restated in PhysProof; mixed states and explicit divergence rates are not verified.', 'Ask how likely all positions and speeds are to lie inside a large ball. Make the quantum scale small first and the ball large second, or the other way round: from six bodies on the two answers differ. And six equal masses that start without entanglement get unbounded entanglement as the quantum scale goes to zero.'],
  ['newtonian_gravity_gaussian_halting_probability & universal_prefix_halting_prob_uncomputable', 'OpenAI (restated) + PhysProof (own): For G = 1, n >= 6 equal-mass 1/n bodies in d in {2, 3} with i.i.d. standard Gaussian starts and the fixed v2(log2 log2 |x|) decoder on [0, 1], unit-time survival equals the halting probability Omega_U of a binary single-valued prefix-free R.E. prefix-universal machine; our theorem proves no algorithm with a computable error modulus can approximate Omega_U.', 'G = 1, n >= 6, d in {2, 3}, m_i = 1/n, i.i.d. standard Gaussian on [0, 1], fixed decoder; binary single-valued prefix-free R.E. universal machine', 'Combines OpenAI halting-probability realization with our own Chaitin halting-problem reduction via left-c.e. partial sums.', 'Give six or more equal point masses random starts. The chance that they all last until time one is the chance that a random program stops, and no computer can calculate that number to any wished accuracy.'],
  ['softened_newtonian_global_flow_and_conservation & newtonian_cutoff_cliff_sharp_threshold', 'PhysProof (own): If G > 0, m_i > 0, and r_min > 0 in flat R^d (assumed Plummer force, not derived), the N-body vector field is globally Lipschitz and every state admits a single global differentiable trajectory conserving softened energy and linear momentum, with survival probability = 1 under every probability measure. For G = 1 and m_i > 0, as r_min -> 0+ softened trajectories converge uniformly on each surviving [0,1] orbit; yet for n >= 2, G = 1, equal masses 1/n, and 2D/3D i.i.d. standard Gaussian starts on [0, 1], the r_min -> 0+ limit of softened survival remains computable 1 for all n >= 2, matching singular 1/r^2 survival for 2 <= n <= 5 while splitting discontinuously from the uncomputable singular 1/r^2 survival value in (0, 1) iff n >= 6.', '0 < G, 0 < r_min, m_i > 0 (Plummer completeness); G = 1, m_i > 0 on [0,1] (convergence); n >= 2, G = 1, m_i = 1/n, d in {2,3}, i.i.d. standard Gaussian on [0,1] (cliff)', 'Our own clean-room ODE and Gronwall convergence theorems; models a smooth Plummer softening cutoff scale, not full general relativity.', 'Soften the pull at any short distance and every start moves forever. Shrink the softening and each orbit that lasts in Newton’s case is reached again. The chance to last stays 1 all the way; from six equal masses on, Newton’s own value is below 1.'],
  ['three_body_symplectic_return_approximation', 'OpenAI (restated): In 2D or 3D with negative energy (h < 0) and 3 monotone positive masses, a single iterate R^n of a Moser-regularized return map C^k-approximates finitely many prescribed symplectic embeddings on pairwise disjoint compact convex patches with disjoint images.', 'd in {2, 3}, h < 0, 3 monotone positive masses, finitely many pairwise disjoint compact convex patches & disjoint symplectic images, G = 1', 'OpenAI Math Dec 31 theorem restated in PhysProof; allows isolated regularized binary collisions and section scaling c > 0.', 'Three point masses with negative energy can copy finitely many chosen shape-changing maps at once, as closely as you like, by repeating one and the same return map.'],
];

const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '-');

export async function mountLabPanel(container, { onOpenSource, onVerifyProof } = {}) {
  kit.styles('lab_cliff');
  const w = await kit.core('lab_cliff');

  let nBodies = 6;
  let rMin = 0.0;
  let kickScale = 1.0;
  let semiN = 6;
  let semiR = 120.0;
  let semiH = 0.012;
  let decExp = 16;
  let kraftMask = 0b000111; // 0, 10, 110 -> 1/2 + 1/4 + 1/8 = 7/8
  let stampIters = 5;
  let stampKappa = 0.28;

  const root = el('div', 'lk-root cl-root');

  /* ---------------------------------------------------------------- 1. Plain intro & cliff overview */
  const intro = card('FOUR, FIVE, SIX');
  intro.append(
    el('p', 'lk-note', 'Take point masses that attract each other as Newton said and never hit each other. Four of them almost always end up with steady speeds. Five almost always move forever, though some starts keep getting faster. With six there is a cliff: for a real share of the starts, bodies reach infinity in finite time. OpenAI proved this in Lean, and also that the chance of six equal masses to last until time one is the chance that a random computer program stops.'),
    el('p', 'lk-note', 'We proved two things on top of it. No computer can calculate that chance to any wished accuracy. And if the pull is softened at any short distance, however small, every start moves forever, for any number of bodies.'),
    el('p', 'lk-note', 'Newton’s pull is put in here, not derived from information, and so is the softening. Nothing on this page is about general relativity, and it changes no link on the map from information to gravity. The orbits below are calculated by a small program in your browser. Some other pictures are drawn with invented values, and it says so next to them. Proved are only the Lean statements in the table.')
  );

  const paper = papers.paperAt('lab/cliff');
  if (paper) {
    const pbox = el('div', 'cl-paper-box');
    const ptext = el('div');
    ptext.append(el('strong', '', `Companion draft paper: ${paper.title}`), el('div', '', paper.why));
    const plinks = el('div', 'cl-paper-links');
    const aPdf = tip(el('a', '', 'Read PDF'), 'Companion draft paper (PDF)', 'PAPER · CC BY 4.0', `${paper.title}. ${paper.state}`, 'Open the 4-page typeset draft paper.');
    aPdf.href = paper.pdf;
    aPdf.target = '_blank';
    aPdf.rel = 'noopener';
    const aZip = tip(el('a', '', 'Source & LaTeX (.zip)'), 'Reproducible source archive', 'ARCHIVE · CC BY 4.0', 'Contains main.tex, paper.html, build_pdf.py, paper.pdf, and README.md.', 'Download the LaTeX and HTML sources to rebuild the PDF yourself.');
    aZip.href = paper.zip;
    plinks.append(aPdf, aZip);
    pbox.append(ptext, plinks);
    intro.append(pbox);
  }

  const phaseGrid = el('div', 'cl-phase-grid');
  const pBoxes = [
    ['2 TO 4 BODIES · STEADY', 'Almost every start moves forever and ends up with steady speeds.'],
    ['5 BODIES · FASTER AND FASTER', 'Almost every start still moves forever, but some starts grow faster than any steady speed.'],
    ['6 BODIES OR MORE · THE CLIFF', 'A real share of the starts reaches infinity in finite time. With any softening of the pull this can’t happen.'],
  ].map(([h, txt], idx) => {
    const b = el('div', `cl-phase-box${idx === 2 ? ' is-cliff' : ''}`);
    b.append(el('b', '', h), el('span', '', txt));
    phaseGrid.append(b);
    return b;
  });
  intro.append(phaseGrid);

  const expDetails = el('details', 'cl-experts');
  expDetails.append(
    el('summary', '', 'For experts: exact theorem hypotheses and authorship split'),
    el('p', '', 'Credit: OpenAI Math (Dec 31, 2026) proved the idealized Newtonian N-body escape thresholds, semiclassical limit split, 3D 6-body pure-state entanglement divergence, Gaussian halting realization, and 3-body Moser symplectic approximation; PhysProof restates them with the standard axioms [propext, Classical.choice, Quot.sound]. Universal halting uncomputability, Plummer-softened global completeness (r_min > 0), and uniform r_min -> 0+ trajectory convergence with the sharp N <= 5 vs N >= 6 survival-limit cliff are our own theorems proved on top of them. For the halting statement: G = 1, at least six equal masses 1/n, d in {2, 3}, independent standard Gaussian starts, unit time and a fixed decoder. Evidence grade E0; no Lean proof covers the program behind the pictures.')
  );
  intro.append(expDetails);
  root.append(intro);

  /* ---------------------------------------------------------------- 2. Panel 1: 4 -> 5 -> 6 Phase Cliff + r_min Cutoff */
  const cliffCard = card('');
  const cHead = el('div', 'cl-head-row');
  cHead.append(el('h3', 'lk-title', '1 · SIX BODIES AND A SOFTENED PULL'), el('span', 'cl-badge is-sim', SIMULATED));
  cliffCard.append(cHead);
  cliffCard.append(el('p', 'lk-note', 'Choose 2 to 6 bodies and how much the pull is softened at short distance. Almost without softening, a messenger body that passes a tight pair gets a hard kick. With softening the pull between two bodies has a largest value, and our theorem says that every start then moves forever. The picture can’t show a flight to infinity: a computer takes finite steps, and we have no exact start of such a flight. What you see is how hard close passes kick.'));

  const nChoice = choice('cliff-n', 'Body count', BODY_CHOICES, (v) => { nBodies = Number(v); updateNBody(); });
  const rChoice = choice('cliff-r', 'Cutoff scale r_min', CUTOFF_PRESETS, (v) => { rMin = Number(v); updateNBody(); });
  const kickWrap = el('label', 'cl-slider');
  const kickInput = tip(el('input'), 'Messenger kick multiplier', SIMULATED, 'Scales the messenger’s starting speed by 0.60 to 1.80 in the presets with five and six bodies.', 'Makes the messenger body faster or slower at the start.');
  kickInput.type = 'range'; kickInput.min = '0.6'; kickInput.max = '1.8'; kickInput.step = '0.05'; kickInput.value = String(kickScale);
  const kickVal = el('span', '', '1.00x');
  kickInput.addEventListener('input', () => { kickScale = Number(kickInput.value); put(kickVal, `${kickScale.toFixed(2)}x`); updateNBody(); });
  kickWrap.append(el('span', '', 'Messenger kick'), kickInput, kickVal);

  const ctrls1 = el('div', 'cl-controls');
  const r1a = el('div', 'cl-ctrl-row'); r1a.append(el('span', 'lk-label', 'BODY COUNT'), nChoice);
  const r1b = el('div', 'cl-ctrl-row'); r1b.append(el('span', 'lk-label', 'SOFTENING r_min'), rChoice);
  const r1c = el('div', 'cl-ctrl-row'); r1c.append(el('span', 'lk-label', 'MESSENGER'), kickWrap);
  ctrls1.append(r1a, r1b, r1c);
  cliffCard.append(ctrls1);

  const orbSvg = svg('svg', { id: 'cl-orb', class: 'cl-svg', viewBox: '0 0 380 264', role: 'img', 'aria-label': 'Simulated N-body trajectories in WebAssembly' });
  const diagSvg = svg('svg', { id: 'cl-diag', class: 'cl-svg', viewBox: '0 0 380 264', role: 'img', 'aria-label': 'Diameter and diameter-over-time growth curves' });
  const cBox = el('div', 'cl-canvas-box');
  cBox.append(orbSvg, diagSvg);
  cliffCard.append(cBox);

  const nFacts = kit.facts('cliff-nbody', [
    ['diam', 'Max diameter', SIMULATED, 'Maximum pairwise distance max_{i,j} |q_i(t) - q_j(t)| over the simulated interval.', 'Widest span reached by the bodies during this run.'],
    ['speed', 'Peak speed', SIMULATED, 'Maximum body speed max_i |v_i(t)| in this symplectic Wasm run.', 'Fastest speed reached by any particle.'],
    ['derr', 'Energy drift', SIMULATED, 'Relative Hamiltonian error max |H(t) - H(0)| / |H(0)| under 4th-order Yoshida integration.', 'How accurately the browser integrator conserved total energy.'],
  ]);
  cliffCard.append(nFacts.box);
  root.append(cliffCard);

  /* ---------------------------------------------------------------- 3. Panel 2: Semiclassical Limit Square */
  const semiCard = card('');
  const sHead = el('div', 'cl-head-row');
  sHead.append(el('h3', 'lk-title', '2 · TWO LIMITS THAT DON’T COMMUTE'), el('span', 'cl-badge is-sim', DRAWN));
  semiCard.append(sHead);
  semiCard.append(el('p', 'lk-note', 'Describe the bodies with quantum mechanics and ask how likely it is that at a fixed time all positions and speeds lie inside a ball of radius r. Let the quantum scale ħ go to zero first and the ball grow second, and you get Newton’s chance to last that long. Let the ball grow first, and you always get 1. OpenAI proved that the two answers differ exactly from six bodies on, for starts spread over all positions and speeds. The pictures below only show the shape of that statement: a formula that we made up with the same two limits. The value 0.72 for six bodies is invented. The true one depends on the starts, and we don’t know it.'));

  const semiNChoice = choice('cliff-sn', 'Quantum body count', [5, 6].map((n) => [
    String(n), `N = ${n}`, [`N = ${n} bodies`, PROVED_OAI, n >= 6 ? 'For 2D/3D positive point masses (G = 1, t > 0, Husimi limit -> mu, vol << mu << vol), limits disagree (survival < 1).' : 'For 2D/3D positive point masses (G = 1, t > 0, Husimi limit -> mu, vol << mu << vol), limits commute (survival = 1).', n >= 6 ? 'Under those hypotheses, six or more bodies split the two limits.' : 'Under those hypotheses, up to five bodies keep both limits equal to 1.'],
  ]), (v) => { semiN = Number(v); updateSemi(); });

  const rSlider = tip(el('input'), 'Radius r of the ball', DRAWN, 'Reads the made-up formula P(r, ħ) at r from 1 to 10⁴.', 'Makes the ball larger or smaller.');
  rSlider.type = 'range'; rSlider.min = '0'; rSlider.max = '4'; rSlider.step = '0.05'; rSlider.value = '2.08';
  const rRead = el('span', '', '120');
  rSlider.addEventListener('input', () => { semiR = 10 ** Number(rSlider.value); put(rRead, semiR >= 100 ? semiR.toFixed(0) : semiR.toFixed(1)); updateSemi(); });
  const hSlider = tip(el('input'), 'Quantum scale ħ', DRAWN, 'Reads the made-up formula P(r, ħ) at ħ from 10^-3.5 to 1.', 'Goes from quantum towards Newton.');
  hSlider.type = 'range'; hSlider.min = '-3.5'; hSlider.max = '0'; hSlider.step = '0.05'; hSlider.value = '-1.92';
  const hRead = el('span', '', '0.012');
  hSlider.addEventListener('input', () => { semiH = 10 ** Number(hSlider.value); put(hRead, semiH < 0.01 ? semiH.toExponential(1) : semiH.toFixed(3)); updateSemi(); });

  const ctrls2 = el('div', 'cl-controls');
  const r2a = el('div', 'cl-ctrl-row'); r2a.append(el('span', 'lk-label', 'BODY COUNT'), semiNChoice);
  const r2b = el('div', 'cl-ctrl-row');
  const lR = el('label', 'cl-slider'); lR.append(el('span', '', 'Radius r'), rSlider, rRead);
  const lH = el('label', 'cl-slider'); lH.append(el('span', '', 'Scale ħ'), hSlider, hRead);
  r2b.append(el('span', 'lk-label', 'PROBE POINT'), lR, lH);
  ctrls2.append(r2a, r2b);
  semiCard.append(ctrls2);

  const heatSvg = svg('svg', { id: 'cl-heat', class: 'cl-svg cl-svg-sm', viewBox: '0 0 380 236', role: 'img', 'aria-label': 'Drawn with invented values: chance to be inside the ball against radius and quantum scale' });
  const entSvg = svg('svg', { id: 'cl-ent', class: 'cl-svg cl-svg-sm', viewBox: '0 0 380 236', role: 'img', 'aria-label': 'Drawn with invented values: entanglement of six bodies grows without bound as the quantum scale goes to zero' });
  const sBox = el('div', 'cl-canvas-box');
  sBox.append(heatSvg, entSvg);
  semiCard.append(sBox);

  const sFacts = kit.facts('cliff-semi', [
    ['h0', 'ħ -> 0⁺ then r -> ∞', PROVED_OAI, 'For N >= 2 positive point masses in 2D/3D (G = 1) at t > 0 with Husimi limit -> mu (mu << vol for diagram; vol << mu << vol for split), equals classical survival p_surv (1 for 2 <= N <= 5, strictly < 1 for N >= 6).', 'Classical limit first: loses the share of starts that blow up by time t.'],
    ['rinf', 'r -> ∞ then ħ -> 0⁺', PROVED_OAI, 'Always equals 1 for every n >= 2 because each unitary evolution preserves total L^2 norm.', 'Big detector first: quantum probability stays 100%.'],
    ['gap', 'Limit gap', PROVED_OAI, 'For N >= 2 positive point masses in 2D/3D (G = 1) at any fixed positive time t > 0 with Husimi limit -> mu (vol << mu << vol), nonzero (1 - p_surv > 0) if and only if N >= 6.', 'Gap between the two orders of limits at t > 0.'],
  ]);
  semiCard.append(sFacts.box);
  root.append(semiCard);

  /* ---------------------------------------------------------------- 4. Panel 3: Live Coordinate Decoder & Kraft Budget */
  const decCard = card('');
  const dHead = el('div', 'cl-head-row');
  dHead.append(el('h3', 'lk-title', '3 · READING A PROGRAM’S ANSWER FROM A COORDINATE'), el('span', 'cl-badge is-sim', 'EXACT FORMULA'));
  decCard.append(dHead);
  decCard.append(el('p', 'lk-note', 'OpenAI’s theorem reads a whole number from where one body is at time one: take the logarithm to base 2 twice, round down, and count how often the result can be halved. Move the coordinate and see which number comes out. Below it, switch programs on and off. No program is the beginning of another, so their weights never add up to more than 1. The sum over all programs that stop is the halting probability.'));

  const decSlider = tip(el('input'), 'Coordinate exponent e', 'EXACT INTEGER FORMULA IN WASM', 'Sets e = floor(log2 floor(|x|)) in [1, 1024] and evaluates exact w = padicValNat 2 (Nat.log 2 e).', 'Slide the size of the particle coordinate x = 2^e to read its decoded output symbol.');
  decSlider.type = 'range'; decSlider.min = '1'; decSlider.max = '1024'; decSlider.step = '1'; decSlider.value = String(decExp);
  const decVal = el('span', '', `2^${decExp}`);
  decSlider.addEventListener('input', () => { decExp = Number(decSlider.value); put(decVal, `2^${decExp}`); updateDecoder(); });
  const decPresetChoice = choice('cliff-decp', 'Decoder exponent presets', DEC_PRESETS, (v) => {
    decExp = Number(v); decSlider.value = String(decExp); put(decVal, `2^${decExp}`); updateDecoder();
  });

  const ctrls3 = el('div', 'cl-controls');
  const r3a = el('div', 'cl-ctrl-row');
  const decLab = el('label', 'cl-slider'); decLab.append(el('span', '', '|x| ≈ 2^e'), decSlider, decVal);
  r3a.append(el('span', 'lk-label', 'COORDINATE |x|'), decLab, decPresetChoice);
  ctrls3.append(r3a);
  decCard.append(ctrls3);

  const tape = el('div', 'cl-tape');
  const tVals = {};
  for (const [k, lbl] of [['e', 'e = floor(log2 |x|)'], ['k', 'k = floor(log2 e)'], ['w', 'output w = v2(k)'], ['band', 'dyadic band for e']]) {
    const s = el('div', 'cl-tape-step');
    const st = el('strong', '', '-');
    st.id = `cl-dec-${k}`;
    tVals[k] = st;
    s.append(el('span', '', lbl), st);
    tape.append(s);
  }
  decCard.append(tape);

  const kraftSvg = svg('svg', { id: 'cl-kraft-svg', class: 'cl-kraft-svg', viewBox: '0 0 360 18', role: 'img', 'aria-label': 'Prefix-free binary Kraft budget bar' });
  const progRow = el('div', 'cl-prog-list');
  const progBtns = KRAFT_PROGS.map(([bitIdx, code, len, frac]) => {
    const b = button(`${code} (${frac})`, () => {
      kraftMask ^= (1 << bitIdx);
      updateDecoder();
    }, [`Program ${code}`, 'PREFIX-FREE CODE', `Length ${len} bits, Kraft weight 2^-${len} = ${frac}. No program in {0, 10, 110, ...} is a prefix of another.`, `Toggle whether program ${code} halts.`], `cliff-kp-${bitIdx}`);
    progRow.append(b);
    return b;
  });
  const kraftRead = el('p', 'lk-note', '');
  kraftRead.id = 'cl-kraft-read';
  decCard.append(el('div', 'lk-label', 'WHICH OF THESE PROGRAMS STOP?'), progRow, kraftSvg, kraftRead);
  root.append(decCard);

  /* ---------------------------------------------------------------- 5. Panel 4: Three-Body Symplectic Return Stamp */
  const stampCard = card('');
  const stHead = el('div', 'cl-head-row');
  stHead.append(el('h3', 'lk-title', '4 · THREE BODIES THAT COPY SHAPES'), el('span', 'cl-badge is-sim', 'ANOTHER MAP, FOR THE IDEA'));
  stampCard.append(stHead);
  stampCard.append(el('p', 'lk-note', 'Follow three bodies with negative energy from one return to the next. OpenAI proved that repeating this return map can copy finitely many chosen area-preserving maps on separate patches, as closely as you like. The picture shows the idea with a much simpler map that has nothing to do with three bodies: it bends three patches and keeps their area. The dashed targets are drawn next to the result with an offset that we chose.'));

  const itSlider = tip(el('input'), 'Return iterate n', SIMULATED, 'Applies n iterates of the area-preserving twist map R^n to all three disjoint patches simultaneously.', 'Choose how many times to apply the return map.');
  itSlider.type = 'range'; itSlider.min = '1'; itSlider.max = '12'; itSlider.step = '1'; itSlider.value = String(stampIters);
  const itVal = el('span', '', String(stampIters));
  itSlider.addEventListener('input', () => { stampIters = Number(itSlider.value); put(itVal, String(stampIters)); updateStamp(); });
  const kapSlider = tip(el('input'), 'Symplectic twist kappa', SIMULATED, 'Nonlinear kick strength kappa in [0.08, 0.60] preserving det J = 1 exactly.', 'Adjust how strongly the map bends and shears the patches.');
  kapSlider.type = 'range'; kapSlider.min = '0.08'; kapSlider.max = '0.60'; kapSlider.step = '0.02'; kapSlider.value = String(stampKappa);
  const kapVal = el('span', '', stampKappa.toFixed(2));
  kapSlider.addEventListener('input', () => { stampKappa = Number(kapSlider.value); put(kapVal, stampKappa.toFixed(2)); updateStamp(); });

  const ctrls4 = el('div', 'cl-controls');
  const r4 = el('div', 'cl-ctrl-row');
  const lIt = el('label', 'cl-slider'); lIt.append(el('span', '', 'Return iterate n'), itSlider, itVal);
  const lKap = el('label', 'cl-slider'); lKap.append(el('span', '', 'Twist kappa'), kapSlider, kapVal);
  r4.append(el('span', 'lk-label', 'STAMP PARAMETERS'), lIt, lKap);
  ctrls4.append(r4);
  stampCard.append(ctrls4);

  const stampSvg = svg('svg', { id: 'cl-stamp', class: 'cl-svg cl-svg-sm', viewBox: '0 0 760 236', role: 'img', 'aria-label': 'Three patches, their images under an area-preserving map, and targets drawn next to them' });
  stampCard.append(stampSvg);
  const stFacts = kit.facts('cliff-stamp', [
    ['area', 'Patch 1 area', SIMULATED, 'Shoelace polygon area of source patch B_1 vs image R^n(B_1) under exact det J = 1 map.', 'Source area equals stamped image area.'],
    ['iter', 'Wasm iterate n', SIMULATED, 'Slider iterate n applied in this Wasm twist map. Separately, OpenAI’s 3-body return theorem proves there exists one positive integer n working simultaneously for finitely many disjoint convex patches.', 'Number of twist-map iterations applied in Wasm (OpenAI proves a single return power exists for 3-body patches).'],
  ]);
  stampCard.append(stFacts.box);
  root.append(stampCard);

  /* ---------------------------------------------------------------- 6. Theorems, Limits & Sources */
  const srcLinks = kit.sources([['SoftenedNewtonianCompleteness', 'PhysProof.Physics.Gravity.SoftenedNewtonianCompleteness', 'Our own clean-room ODE theorem: if G > 0, m_i > 0, r_min > 0 (assumed Plummer force), the N-body vector field is globally Lipschitz and every state has a single global differentiable trajectory conserving softened energy and linear momentum, with unit-time survival = 1.', 'Our theorem showing smooth Plummer softening stops blow-up.'], ['NewtonianSurvivalUncomputabilityBridge', 'PhysProof.Foundations.AlgorithmicInfo.NewtonianSurvivalUncomputabilityBridge', 'Our own bridge: uniform r_min -> 0+ convergence on each surviving [0,1] orbit (G = 1, m_i > 0) and sharp 2 <= n <= 5 vs n >= 6 survival-limit discontinuity on [0, 1] for G = 1, m_i = 1/n, d in {2,3}, i.i.d. standard Gaussian starts.', 'Our theorem proving the sharp 5-vs-6 cutoff cliff.'], ['UniversalHaltingUncomputability', 'PhysProof.Foundations.AlgorithmicInfo.UniversalHaltingUncomputability', 'Our own Chaitin halting-problem reduction via left-c.e. partial sums: no algorithm with a computable error modulus can approximate the halting probability of a binary single-valued prefix-free R.E. universal machine.', 'Our theorem showing universal halting chances are uncomputable.'], ['DiscreteCurvatureReggeBridge', 'PhysProof.Foundations.Pregeometry.DiscreteCurvatureReggeBridge', 'Our own pregeometry bridge from OpenAI (2026) finite-orbit theorem: assuming global 2D (10,5) dart laws, orbit-local no_loops and simple_edges, and valid Euclidean EdgeLengths, proves chi >= 1 and total Regge deficit >= 2 pi.', 'Our bridge linking positive discrete curvature to total Regge angle deficit.'], ['DiscreteCurvatureOrbitBridge', 'PhysProof.Foundations.Pregeometry.DiscreteCurvatureOrbitBridge', 'Restates OpenAI (2026) positive-curvature finite-orbit theorem (3,670-decl browser-verifiable closure).', 'OpenAI discrete curvature finite-orbit theorem.']], [['OpenAI Math Dec 31, 2026 (history)', 'https://github.com/openai/math/blob/main/history.md#december-31-2026', 'Upstream OpenAI Math repository announcement for NewtonianGravity, DiscreteCurvature, and KraftBook.', 'Original OpenAI Math Dec 31, 2026 release notes.'], ['Companion Draft Paper (PDF)', '/papers/gravity-halting.pdf', 'How a softened core tames uncomputable gravity (CC BY 4.0 draft, not peer reviewed).', 'Download the 4-page companion draft paper.']], onOpenSource);

  const proofCard = kit.proved('OpenAI proved what happens with four, five and six point masses, the two limits that don’t commute, the entanglement that grows without bound, the link to halting probabilities and the three bodies that copy maps; PhysProof restates these. Ours are three further theorems: no program calculates the halting probability of a universal machine to any wished accuracy; with a softened pull every start moves forever; and as the softening goes to zero the chance to last stays 1, which for equal masses with random starts is Newton’s value exactly up to five bodies. All checked by Lean without any axiom of our own (grade E0).', THEOREMS, srcLinks);
  if (onVerifyProof) {
    const vRow = row(button('VERIFY DISCRETE CURVATURE PROOF IN BROWSER', () => onVerifyProof('discrete_curvature_orbit'), [
      'Independent browser kernel verification', 'NANODA_LIB WASM',
      'Runs nanoda_lib 0.4.33 in a Web Worker over /proof-discrete_curvature_orbit.ndjson.gz (3,670 decls).',
      'Check OpenAI positive-curvature finite-orbit proof right inside your browser.',
    ], 'cliff-verify-dc'));
    proofCard.append(vRow);
  }
  const limitsCard = kit.list('WHAT THIS PAGE DOES NOT COVER', 'is-numerical', [
    'Newton’s inverse-square pull is assumed as the starting force law, not derived from information; nothing here changes any link on the Information -> Gravity map (#lab/chain).',
    'No Lean proof covers the program behind the pictures (lab_cliff.wasm). The grid and the curve in panel 2 and the targets in panel 4 are drawn with invented values.',
    'General relativity: no proof here contains a horizon or a black hole. The theorem about softening is about a pull that stays finite at short distance, and that is put in.',
    'OpenAI’s Dec 31 theorems are credited by name and restated in PhysProof; the halting theorem fixes a single v2(log2 log2 |x|) decoder and allows the universal machine U to depend on the chosen coordinate.',
  ]);
  root.append(proofCard, limitsCard);

  /* ---------------------------------------------------------------- Renderers */
  function updateNBody() {
    nChoice.show(String(nBodies));
    rChoice.show(String(rMin));
    pBoxes[0].classList.toggle('is-now', nBodies <= 4);
    pBoxes[1].classList.toggle('is-now', nBodies === 5);
    pBoxes[2].classList.toggle('is-now', nBodies >= 6);

    const count = w.cliff_run_nbody(nBodies, rMin, kickScale);
    const maxDiam = w.cliff_nbody_summary(2);
    const maxV = w.cliff_nbody_summary(4);
    const relErr = w.cliff_nbody_summary(6);
    put(nFacts.values.diam, fmt(maxDiam, 2));
    put(nFacts.values.speed, fmt(maxV, 2));
    put(nFacts.values.derr, relErr < 1e-4 ? relErr.toExponential(1) : fmt(relErr, 4));

    // Read trajectories
    let maxCoord = 1.6;
    const xs = Array.from({ length: nBodies }, () => []);
    const ys = Array.from({ length: nBodies }, () => []);
    const ts = [];
    const diams = [];
    const rates = [];
    for (let s = 0; s < count; s++) {
      ts.push(w.cliff_diag_t(s));
      diams.push(w.cliff_diag_diam(s));
      rates.push(w.cliff_diag_diam_t(s));
      for (let b = 0; b < nBodies; b++) {
        const bx = w.cliff_traj_x(s, b);
        const by = w.cliff_traj_y(s, b);
        xs[b].push(bx);
        ys[b].push(by);
        maxCoord = Math.max(maxCoord, Math.abs(bx), Math.abs(by));
      }
    }
    const viewLim = Math.min(Math.max(maxCoord * 1.12, 1.8), 18.0);
    const sx = (v) => 190 + (v / viewLim) * 145;
    const sy = (v) => 136 - (v / viewLim) * 102;

    orbSvg.textContent = '';
    orbSvg.append(
      svg('line', { class: 'cl-grid', x1: 24, y1: 136, x2: 356, y2: 136 }),
      svg('line', { class: 'cl-grid', x1: 190, y1: 26, x2: 190, y2: 246 }),
      svg('text', { class: 'cl-lbl', x: 12, y: 18 }, `2D orbits · N = ${nBodies} · r_min = ${rMin === 0 ? '0 (floor 0.02)' : rMin.toFixed(2)}`)
    );
    for (let b = 0; b < nBodies; b++) {
      const pts = xs[b].map((xv, s) => `${s === 0 ? 'M' : 'L'}${sx(xv).toFixed(1)},${sy(ys[b][s]).toFixed(1)}`).join(' ');
      orbSvg.append(svg('path', { class: 'cl-trail', d: pts, stroke: BODY_COLORS[b % BODY_COLORS.length] }));
      const lx = sx(xs[b][count - 1]);
      const ly = sy(ys[b][count - 1]);
      orbSvg.append(svg('circle', { cx: lx.toFixed(1), cy: ly.toFixed(1), r: '3.6', fill: BODY_COLORS[b % BODY_COLORS.length] }));
    }

    // Also compute softened comparison curve (r_min = 0.35) when rMin == 0
    const softDiams = [];
    if (rMin === 0) {
      w.cliff_run_nbody(nBodies, 0.35, kickScale);
      for (let s = 0; s < count; s++) softDiams.push(w.cliff_diag_diam(s));
      // Restore active buffer
      w.cliff_run_nbody(nBodies, rMin, kickScale);
    }

    const tEnd = ts[count - 1] || 1;
    const yMax = Math.max(2.0, ...diams, ...rates, ...softDiams) * 1.1;
    const gx = (tv) => 42 + (tv / tEnd) * 320;
    const gy = (vv) => 228 - (vv / yMax) * 184;

    diagSvg.textContent = '';
    diagSvg.append(
      svg('line', { class: 'cl-axis', x1: 42, y1: 228, x2: 364, y2: 228 }),
      svg('line', { class: 'cl-axis', x1: 42, y1: 38, x2: 42, y2: 228 }),
      svg('text', { class: 'cl-lbl', x: 12, y: 18 }, 'How large the group gets over time'),
      svg('text', { class: 'cl-lbl', x: 320, y: 248 }, `t = ${tEnd.toFixed(1)}`),
      svg('text', { class: 'cl-lbl', x: 6, y: 46 }, yMax.toFixed(1)),
      svg('text', { class: 'cl-lbl', x: 24, y: 230 }, '0')
    );
    const dPath = ts.map((tv, i) => `${i === 0 ? 'M' : 'L'}${gx(tv).toFixed(1)},${gy(diams[i]).toFixed(1)}`).join(' ');
    const rPath = ts.map((tv, i) => `${i === 0 ? 'M' : 'L'}${gx(tv).toFixed(1)},${gy(rates[i]).toFixed(1)}`).join(' ');
    diagSvg.append(svg('path', { class: 'cl-curve is-diam', d: dPath }), svg('path', { class: 'cl-curve is-rate', d: rPath }));
    if (softDiams.length === count) {
      const sPath = ts.map((tv, i) => `${i === 0 ? 'M' : 'L'}${gx(tv).toFixed(1)},${gy(softDiams[i]).toFixed(1)}`).join(' ');
      diagSvg.append(svg('path', { class: 'cl-curve is-soft', d: sPath }));
    }
    diagSvg.append(
      svg('text', { class: 'cl-lbl', x: 50, y: 34 }, `blue: size · amber: size/t${softDiams.length ? ' · dashed: softened' : ''}`)
    );
  }

  function updateSemi() {
    semiNChoice.show(String(semiN));
    const dim = w.cliff_eval_semiclassical(semiN, semiR, semiH);
    const pSurv = w.cliff_semi_summary(0);
    const pNow = w.cliff_semi_summary(1);
    const gap = w.cliff_semi_summary(4);

    put(sFacts.values.h0, semiN < 6 ? '1 (commutes)' : '< 1 (splits, p_surv < 1)');
    put(sFacts.values.rinf, '1 (always)');
    put(sFacts.values.gap, semiN < 6 ? '0 (N <= 5)' : '> 0 (N >= 6, splits)');

    heatSvg.textContent = '';
    const ox = 46, oy = 24, gw = 304, gh = 172;
    const cw = gw / dim, ch = gh / dim;
    for (let iy = 0; iy < dim; iy++) {
      for (let ix = 0; ix < dim; ix++) {
        const pv = w.cliff_semi_grid(iy, ix);
        const alpha = (0.14 + 0.84 * pv).toFixed(2);
        const fill = pv > 0.92 ? 'var(--pure)' : pv > 0.70 ? 'var(--live)' : 'var(--ax)';
        heatSvg.append(svg('rect', {
          x: (ox + ix * cw).toFixed(1),
          y: (oy + (dim - 1 - iy) * ch).toFixed(1),
          width: (cw + 0.4).toFixed(1),
          height: (ch + 0.4).toFixed(1),
          fill,
          'fill-opacity': alpha,
        }));
      }
    }
    const px = ox + (Math.log10(semiR) / 4.0) * gw;
    const py = oy + (1.0 - (Math.log10(semiH) + 3.5) / 3.5) * gh;
    heatSvg.append(
      svg('rect', { x: ox, y: oy, width: gw, height: gh, fill: 'none', stroke: 'var(--rule-bright)' }),
      svg('circle', { cx: px.toFixed(1), cy: py.toFixed(1), r: '4.5', fill: 'none', stroke: 'var(--ink-0)', 'stroke-width': '1.6' }),
      svg('text', { class: 'cl-lbl', x: ox, y: 15 }, `made-up P(r, ħ) = ${pNow.toFixed(3)} · N = ${semiN}`),
      svg('text', { class: 'cl-lbl', x: ox, y: 214 }, 'r = 1'),
      svg('text', { class: 'cl-lbl', x: 300, y: 214 }, 'r = 10⁴ ->'),
      svg('text', { class: 'cl-lbl', x: 6, y: 34 }, 'ħ=1'),
      svg('text', { class: 'cl-lbl', x: 4, y: 196 }, 'ħ->0')
    );

    entSvg.textContent = '';
    const ents = [];
    for (let iy = 0; iy < dim; iy++) ents.push(w.cliff_semi_ent(iy));
    const emax = Math.max(2.0, ...ents) * 1.15;
    entSvg.append(
      svg('line', { class: 'cl-axis', x1: 44, y1: 198, x2: 360, y2: 198 }),
      svg('line', { class: 'cl-axis', x1: 44, y1: 28, x2: 44, y2: 198 }),
      svg('text', { class: 'cl-lbl', x: 44, y: 16 }, semiN === 6 ? 'Entanglement of six bodies (shape only)' : 'Five bodies: no theorem, so no curve'),
      svg('text', { class: 'cl-lbl', x: 44, y: 216 }, 'ħ = 1'),
      svg('text', { class: 'cl-lbl', x: 288, y: 216 }, 'ħ -> 0⁺ ->')
    );
    const ePath = semiN < 6 ? '' : ents.map((ev, iy) => {
      // Plot from left (large hbar, iy=dim-1) to right (small hbar, iy=0)
      const xPos = 44 + ((dim - 1 - iy) / (dim - 1)) * 316;
      const yPos = 198 - (ev / emax) * 164;
      return `${iy === 0 ? 'M' : 'L'}${xPos.toFixed(1)},${yPos.toFixed(1)}`;
    }).join(' ');
    if (ePath) entSvg.append(svg('path', { class: 'cl-curve is-ent', d: ePath }));
  }

  function updateDecoder() {
    const wOut = w.cliff_decode_exp(decExp);
    const eVal = w.cliff_dec_out(0);
    const kVal = w.cliff_dec_out(1);
    const bLo = w.cliff_dec_out(3);
    const bHi = w.cliff_dec_out(4);
    decPresetChoice.show(String(decExp));
    put(tVals.e, String(eVal));
    put(tVals.k, String(kVal));
    put(tVals.w, String(wOut));
    put(tVals.band, `[${bLo}, ${bHi})`);

    const omega = w.cliff_eval_kraft(kraftMask);
    const rem = w.cliff_kraft_out(1);
    kraftSvg.textContent = '';
    let xCursor = 0;
    KRAFT_PROGS.forEach(([bitIdx, , len], idx) => {
      const active = (kraftMask & (1 << bitIdx)) !== 0;
      kit.press(progBtns[idx], active);
      if (active) {
        const segW = 360 / (2 ** len);
        kraftSvg.append(svg('rect', {
          x: xCursor.toFixed(1),
          y: '1',
          width: Math.max(1, segW - 1).toFixed(1),
          height: '16',
          fill: BODY_COLORS[idx % BODY_COLORS.length],
        }));
        xCursor += segW;
      }
    });
    put(kraftRead, `Halting probability of this small table: ${omega.toFixed(6)}, with ${rem.toFixed(6)} left to 1. For a universal machine nobody can calculate it to any wished accuracy. If somebody could, you would wait until the programs that have stopped so far come close enough to the total. Every program of that length that still runs would then run forever, and that would solve Turing’s halting problem.`);
  }

  function updateStamp() {
    w.cliff_eval_stamp(stampIters, stampKappa);
    const aSrc = w.cliff_stamp_summary(0);
    const aImg = w.cliff_stamp_summary(1);
    put(stFacts.values.area, `${aSrc.toFixed(4)} -> ${aImg.toFixed(4)}`);
    put(stFacts.values.iter, `n = ${stampIters}`);

    stampSvg.textContent = '';
    const mapLeft = (qx, py) => [190 + qx * 110, 122 - py * 84];
    const mapRight = (qx, py) => [565 + qx * 86, 122 - py * 70];
    stampSvg.append(
      svg('line', { class: 'cl-axis', x1: 380, y1: 16, x2: 380, y2: 222 }),
      svg('text', { class: 'cl-lbl', x: 16, y: 18 }, 'Three separate patches'),
      svg('text', { class: 'cl-lbl', x: 396, y: 18 }, `After ${stampIters} steps (solid) · targets, drawn in (dashed)`)
    );
    for (let p = 0; p < 3; p++) {
      let dSrc = '', dImg = '', dTgt = '';
      for (let k = 0; k < 24; k++) {
        const [sx, sy] = mapLeft(w.cliff_stamp_src_x(p, k), w.cliff_stamp_src_y(p, k));
        const [ix, iy] = mapRight(w.cliff_stamp_img_x(p, k), w.cliff_stamp_img_y(p, k));
        const [tx, ty] = mapRight(w.cliff_stamp_tgt_x(p, k), w.cliff_stamp_tgt_y(p, k));
        dSrc += `${k === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)} `;
        dImg += `${k === 0 ? 'M' : 'L'}${ix.toFixed(1)},${iy.toFixed(1)} `;
        dTgt += `${k === 0 ? 'M' : 'L'}${tx.toFixed(1)},${ty.toFixed(1)} `;
      }
      stampSvg.append(
        svg('path', { class: 'cl-patch-src', d: `${dSrc}Z` }),
        svg('path', { class: 'cl-patch-img', d: `${dImg}Z`, stroke: BODY_COLORS[p] }),
        svg('path', { class: 'cl-patch-tgt', d: `${dTgt}Z` })
      );
    }
  }

  updateNBody();
  updateSemi();
  updateDecoder();
  updateStamp();
  container.replaceChildren(root);
  return { destroy() {} };
}
