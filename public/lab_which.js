// #lab/which: interactive single-order spacetime identification riddle and MAP-4b held-out accuracy curves.
// Reconstructs causal orders, pair fractions f_2, Hasse cover links, Wilson 95% CIs, and seeded picks in lab_which.wasm.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const data = await import(`./lab_which_data.js${new URL(import.meta.url).search}`);
const { el, svg, tip, put, set, button, card, row, choice } = kit;
const { WHICH_META, WHICH_SCALING, WHICH_NULL, WHICH_CURVATURES, WHICH_SAMPLES } = data;

const MODULE = 'PhysProof.Foundations.Pregeometry.SingleOrderSpacetimeIdentification';
const DEFAULT_SEED = 20261231;
const WASM_TAG = 'COMPUTED IN WASM';
const FORGE_TAG = 'COMPUTED IN FORGE (NOT PROVED)';

const THEOREMS = [
  [
    'singleOrder_identifies_finite_conformallyFlat_family',
    '∀ ρ ≥ 0, unlabelledConformallyFlatPoissonLaw ρ (Ω i) is a probability measure; and ∃ measurable classify ρ : (Σ k, UnlabelledOrderTable k) → Fin m whose misclassification probability tends to 0 (and correct probability tends to 1) as ρ → ∞ for every i',
    'm > 0; Ω : Fin m → MinkowskiSpace → ℝ continuous, strictly positive, finite 4D Lorentzian volume, pairwise non-isometric (¬ ConformallyFlatIsometric (Ω i) (Ω j)); known sprinkling density ρ',
    'Combines Poisson count concentration when volumes differ with permutation-invariant k-pattern U-statistic variance bounds (Var(U) ≤ k² / n) mixed over Poisson sample sizes when volumes match, via pairwise tests and a finite union bound.',
    'If you pick from finitely many non-isometric finite-volume conformally flat 4D spacetimes and know the sprinkling density, one unlabelled random order tells them apart with error shrinking to zero as the density grows.',
  ],
  [
    'singleOrder_identification_nonvacuity_and_controls',
    'Four controls: (1) equal-volume non-isometric Gaussian pair (V = π²/4) where count-only rules have error sum = 1 (≥ 1/2 on at least one world) and every finite-ρ rule has positive total error; (2) distinct isometric conformal factors where no classifier has error → 0; (3) same-spacetime baseline ≥ 1/2; (4) homothetic pair (Ω₀, 2·Ω₀) with Law(4ρ, Ω₀) = Law(ρ, 2·Ω₀), defeating density-blind classifiers',
    'Explicit 4D Gaussian conformal factors Ω₀, Ω_aniso, Lorentz-boosted/dilated/translated Ω_iso, and homothetic 2·Ω₀',
    'Proves the main theorem is non-vacuous and sharp: equal volumes require genuine causal order structure beyond dot counts, finite density always leaves positive error, isometric worlds cannot be separated, and unknown density confounds uniform rescaling.',
    'Shows four sharp limits: equal volume defeats dot counting alone, finite density never gives zero error, isometric worlds give identical orders, and without knowing the density a rescaled copy looks identical.',
  ],
];

const CURV_MAP = new Map(WHICH_CURVATURES.map((c) => [c.key, c]));
const f1 = (v) => v.toFixed(1);
const whole = (n) => Math.round(n).toLocaleString('en-US');
const pct = (p, digits = 1) => `${(100 * p).toFixed(digits)}%`;
const compactN = (n) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

export async function mountLabPanel(container, { onOpenSource } = {}) {
  kit.styles('lab_which');
  const w = await kit.core('lab_which');

  let seed = DEFAULT_SEED;
  let drawStep = 0;
  let riddleH = 'all'; // 'all' | '0.50' | '1.00' | '1.50' | '2.00'
  let riddleN = 'all'; // 'all' | '40' | '80' | '160'
  let curveH = '0.50'; // primary headline curvature
  let showNull = true;
  let showAllCurves = true;

  let currentSample = WHICH_SAMPLES[0];
  let guess = null; // null | 0 (flat) | 1 (ds) | -1 (revealed without guess)
  let userRight = 0;
  let userTotal = 0;
  let botRight = 0;
  let botTotal = 0;

  /* ---------------------------------------------------------------- Card 1: plain intro first, zero Lean names */

  const introCard = card('THE RIDDLE IN PLAIN WORDS');
  const intro = el(
    'p',
    'wh-intro',
    'Drop random dots into two equal-volume rooms of spacetime, one flat and one gently curved, then throw away every ruler, clock, and coordinate so only which dot lies in the future of which remains. Try to guess which world a cloud came from, and watch how the computer fares as the clouds grow: with a few dozen dots the two worlds look almost alike, yet around 40,960 dots one bare causal web tells gentle curvature from flat space 95% of the time, and halving the curvature takes roughly 16 times as many dots (computed, not proved). For any non-empty finite list (m > 0) of continuous strictly positive (Ω > 0), finite-volume, pairwise non-isometric conformally flat 4D spacetimes at a known sprinkling density, a Lean theorem proves that a family-dependent rule achieves error tending to zero as the density grows without bound.'
  );
  const verdict = el('dl', 'lk-verdict');
  for (const [kind, name, text, parts] of [
    [
      'is-yes',
      'FINITE FAMILIES AT KNOWN DENSITY: YES',
      'For any non-empty finite list (m > 0) of continuous strictly positive (Ω > 0), finite-volume, pairwise non-isometric conformally flat 4D spacetimes at a known density ρ → ∞, a family-dependent rule identifies the spacetime from one unlabelled random order with error probability tending to 0 (PROVED IN LEAN, E0).',
      ['Finite-family single-order identification', 'PROVED IN LEAN (E0)', 'singleOrder_identifies_finite_conformallyFlat_family ([propext, Classical.choice, Quot.sound]): for m > 0 continuous strictly positive (Ω > 0), finite 4D volume, pairwise non-isometric conformally flat spacetimes at known density ρ → ∞, a family-dependent classifier achieves asymptotic error → 0.', 'Given a non-empty finite menu of distinct finite-volume worlds and a known dot density, a family-tailored rule on one large enough random causal web identifies which world it came from.'],
    ],
    [
      'is-warn',
      'MILD CURVATURE (H τ = 0.50): ~40,960 DOTS',
      'On equal-volume 4D double cones, counting comparable pairs (f_2) crosses 95% held-out accuracy around 40,960 dots (95% CI 34,469 to 49,555; strict Wilson lower bound ≥ 95% at 65,536 dots with 97.8%). Computed in Forge, never proved.',
      ['Primary finite-N threshold (H τ = 0.50)', FORGE_TAG, 'MAP-4b RTX 5090 sweep (119,200 independent 4D orders, 0.00 CU): probit N_95 = 40,960 [34,469, 49,555], grid 95.0% at N = 40,960, Wilson LB ≥ 95% at N = 65,536 (97.8%). Strictly computed, not proved.', 'With gentle curvature, small clouds look nearly flat by chance; you need tens of thousands of dots for 95% reliability.'],
    ],
    [
      'is-live',
      'HALVE CURVATURE: ~16× MORE DOTS',
      'Across five resolved curvatures (H τ = 0.50 to 2.00), the 95% dot threshold scales as 2,751 · (H τ)^(−3.81) (R² = 0.9975). At H τ = 0.25, 131,072 dots reach 76.5%; flat-vs-flat null stays near 50% (computed in Forge, not proved).',
      ['Curvature power-law scaling', FORGE_TAG, 'Log-log fit over H τ ∈ {0.50, 0.75, 1.00, 1.50, 2.00}: A = 2,750.9, slope = −3.807 ± 0.109, R² = 0.9975 (approaching (H τ)^(−4) as curvature → 0). Null control H τ = 0.00 stays within 3.3% of 50%.', 'Cut the curvature in half and the signal shrinks fourfold, so you need roughly sixteen times as many dots to spot it.'],
    ],
    [
      'is-claim',
      'LIMITS & GRADE (E0 + FORGE)',
      'Non-empty finite lists (m > 0) of continuous strictly positive (Ω > 0), finite-volume, pairwise non-isometric conformally flat 4D spacetimes at known density with a family-dependent rule only. The Causal Set Hauptvermutung (all spacetimes, near-isometry) remains open, and unknown density breaks identification under uniform rescaling. All clouds, counts, and curves below are computed in Wasm or off-kernel GPU simulation, never proved.',
      ['Explicit scope and open conjectures', 'GRADE E0 + COMPUTED IN FORGE', 'singleOrder_identification_nonvacuity_and_controls proves equal-volume count failure, finite-ρ positive error, isometric unidentifiability, and unknown-density homothety confounding. Hauptvermutung remains open.', 'What is proved in Lean, what stays open, and what is measured by simulation outside the kernel.'],
    ],
  ]) {
    const term = tip(el('dt', kind, name), ...parts);
    term.tabIndex = 0;
    verdict.append(term, el('dd', '', text));
  }
  introCard.append(intro, verdict);

  /* ---------------------------------------------------------------- Card 2: interactive riddle + MAP-4b accuracy curve */

  const labCard = card('GUESS THE SPACETIME & HELD-OUT ACCURACY · COMPUTED IN WASM & FORGE (NOT PROVED)');

  /* ---- Left pane: Interactive Riddle ---- */
  const riddlePane = el('div', 'wh-pane');
  const riddleHead = el('div', 'wh-pane-head');
  riddleHead.append(
    el('span', 'wh-pane-title', 'GUESS THE SPACETIME (24 CPU-VERIFIED CLOUDS)'),
    el('span', 'wh-pane-sub', WASM_TAG)
  );

  const riddleHChoice = choice(
    'wh-rhtau',
    'Riddle curvature pool',
    [
      ['all', 'ALL (24)', ['All 24 verified clouds', WASM_TAG, 'Draws from all 24 CPU-verified MAP-4b clouds across H τ ∈ {0.50, 1.00, 1.50, 2.00} and N ∈ {40, 80, 160}.', 'Mixes mild and strong curvatures together.']],
      ['0.50', '0.50', ['H τ = 0.50 clouds', WASM_TAG, 'Mild curvature (R τ² = 3.00): 6 clouds (flat and curved pairs at N = 40, 80, 160). Held-out f_2 accuracy is only 52.5% to 54.0% here.', 'Very gentle curvature: hard for both people and the computer at small dot counts.']],
      ['1.00', '1.00', ['H τ = 1.00 clouds', WASM_TAG, 'Moderate curvature (R τ² = 12.00): 6 clouds at N = 40, 80, 160. Held-out f_2 accuracy is 58.6% to 63.3%.', 'Moderate curvature: slightly more comparable pairs on curved clouds.']],
      ['1.50', '1.50', ['H τ = 1.50 clouds', WASM_TAG, 'Strong curvature (R τ² = 27.00): 6 clouds at N = 40, 80, 160. Held-out f_2 accuracy rises from 66.7% to 81.3%.', 'Stronger curvature: the web of links starts to look noticeably denser.']],
      ['2.00', '2.00', ['H τ = 2.00 clouds', WASM_TAG, 'High curvature (R τ² = 48.00): 6 clouds at N = 40, 80, 160. Held-out f_2 accuracy reaches 92.5% at N = 160.', 'Strong curvature: 160 dots already give the computer 92.5% accuracy.']],
    ],
    (val) => {
      riddleH = val;
      if (val !== 'all') curveH = val;
      drawStep = 0;
      loadCurrentCloud();
    }
  );

  const riddleNChoice = choice(
    'wh-rn',
    'Riddle dot count',
    [
      ['all', 'ALL N', ['All cloud sizes', WASM_TAG, 'Draws across N = 40, 80, and 160 dots.', 'Mixes small and medium clouds.']],
      ['40', '40', ['40 dots', WASM_TAG, 'Smallest representative causal orders (40 dots). Every Hasse cover link is drawn cleanly.', 'Small cloud of 40 events: high scatter, tough to judge.']],
      ['80', '80', ['80 dots', WASM_TAG, 'Medium causal orders (80 dots) with exact Wasm Hasse link reconstruction.', '80 events: clearer causal web, still far below 40,960.']],
      ['160', '160', ['160 dots', WASM_TAG, 'Largest interactive causal orders (160 dots), reconstructed live from 4D coordinates in lab_which.wasm.', '160 events: at H τ = 2.00 the computer gets 92.5% right.']],
    ],
    (val) => {
      riddleN = val;
      drawStep = 0;
      loadCurrentCloud();
    }
  );

  const rHRow = el('div', 'wh-ctrl-row');
  rHRow.append(el('span', 'wh-ctrl-label', 'CURVATURE H τ'), riddleHChoice);
  const rNRow = el('div', 'wh-ctrl-row');
  rNRow.append(el('span', 'wh-ctrl-label', 'CLOUD SIZE N'), riddleNChoice);

  const seedPill = tip(
    el('span', 'wh-seed-pill', `SEED ${seed}`),
    'Deterministic PRNG seed',
    WASM_TAG,
    'Seed passed into xoshiro256++ (initialized via splitmix64) inside lab_which.wasm for cloud selection and coordinate-free layout.',
    'Fixed starting number so the same seed always shows the exact same sequence of clouds.'
  );
  seedPill.id = 'wh-seed';
  seedPill.tabIndex = 0;

  const newCloudBtn = button(
    'NEW CLOUD',
    () => {
      drawStep += 1;
      loadCurrentCloud();
    },
    ['Load next seeded cloud', WASM_TAG, 'Advances the deterministic xoshiro256++ shuffle in lab_which.wasm to the next cloud in the selected filter pool.', 'Shows another causal web to guess.'],
    'wh-new-cloud'
  );
  const newSeedBtn = button(
    'NEW SEED',
    () => {
      seed = (seed + 1) >>> 0 || 1;
      drawStep = 0;
      loadCurrentCloud();
    },
    ['Advance deterministic seed', WASM_TAG, 'Increments the xoshiro256++ seed by 1, reshuffles the cloud deck, and reloads.', 'Starts a fresh shuffled order of clouds.'],
    'wh-new-seed'
  );
  const resetScoreBtn = button(
    'RESET SCORE',
    () => {
      userRight = 0;
      userTotal = 0;
      botRight = 0;
      botTotal = 0;
      renderAll();
    },
    ['Reset scoreboard', WASM_TAG, 'Clears your running guess score and the computer tally for this session.', 'Starts your score count back at zero.'],
    'wh-reset-score'
  );
  const seedBar = el('div', 'wh-seed-bar');
  seedBar.append(seedPill, newCloudBtn, newSeedBtn, resetScoreBtn);

  const cloudSvg = svg('svg', {
    class: 'lk-svg wh-cloud-svg',
    id: 'wh-cloud-svg',
    role: 'img',
    'aria-label': 'Coordinate-free causal order Hasse diagram of one sprinkled 4D double cone',
  });
  tip(
    cloudSvg,
    'Coordinate-free causal order (Hasse graph)',
    WASM_TAG,
    'Reconstructed live in lab_which.wasm from one MAP-4b cloud. Vertical position is purely order-theoretic chain rank (earlier at bottom, later at top); horizontal spread uses seeded barycenter layout with zero coordinates shown. On reveal, one longest causal chain lights up.',
    'One bare web of cause and effect with all rulers and clocks erased. Lower dots lie in the past of upper dots joined by lines.'
  );

  const guessFlatBtn = button(
    'GUESS: FLAT',
    () => submitGuess(0),
    ['Guess flat Minkowski double cone', WASM_TAG, 'Submits a guess of flat 4D Minkowski space (exact continuum pair fraction p_2 = 0.1000) and reveals the cloud.', 'Guess that this cloud came from flat spacetime.'],
    'wh-guess-flat'
  );
  const guessDsBtn = button(
    'GUESS: CURVED (DE SITTER)',
    () => submitGuess(1),
    ['Guess curved de Sitter double cone', WASM_TAG, 'Submits a guess of curved 4D flat-slice de Sitter space (equal 4-volume, higher mean pair fraction p_2 > 0.1000) and reveals the cloud.', 'Guess that this cloud came from curved de Sitter spacetime.'],
    'wh-guess-ds'
  );
  const revealBtn = button(
    'REVEAL',
    () => submitGuess(-1),
    ['Reveal without scoring', WASM_TAG, 'Reveals the true spacetime, Wasm-computed f_2, calibrated Forge threshold θ*, and computer call without changing your guess score.', 'Show the answer and the computer’s calculation without counting a guess.'],
    'wh-reveal'
  );
  const guessBar = el('div', 'wh-guess-bar');
  guessBar.append(guessFlatBtn, guessDsBtn, revealBtn);

  const gaugeSvg = svg('svg', {
    class: 'lk-svg wh-gauge-svg',
    id: 'wh-gauge-svg',
    role: 'img',
    'aria-label': 'Comparable-pair fraction f_2 gauge comparing the cloud against the calibrated Forge cutoff',
  });
  tip(
    gaugeSvg,
    'Ordering-fraction classifier f_2 vs cutoff θ*',
    FORGE_TAG,
    'Compares this cloud’s comparable-pair fraction f_2 = 2 C_2 / (N(N−1)) (computed in lab_which.wasm) against the calibrated MAP-4b cutoff θ* (f_2 > θ* predicts curved de Sitter). Hidden until you guess or reveal.',
    'Shows how the computer decides: if the fraction of causally linked pairs falls right of the white cutoff line, it guesses curved.'
  );

  const riddleFacts = kit.facts('wh', [
    ['true', 'TRUE SPACETIME', WASM_TAG, 'Ground-truth geometry of the displayed MAP-4b cloud (flat 4D Minkowski vs equal-volume 4D de Sitter). Revealed after a guess or Reveal.', 'Which spacetime this cloud actually came from.'],
    ['f2', 'PAIR FRACTION f_2', WASM_TAG, 'Exact fraction of dot pairs with one in the future of the other: f_2 = 2 C_2 / (N(N−1)), reconstructed live from 4D coordinates in lab_which.wasm.', 'Share of pairs in this cloud connected by cause and effect.'],
    ['thr', 'FORGE CUTOFF θ*', FORGE_TAG, 'Threshold calibrated on 200 flat + 200 curved training orders in MAP-4b for this (H τ, N) cell. Clouds with f_2 > θ* are classified as curved.', 'The dividing line the computer learned before seeing held-out clouds.'],
    ['comp', 'COMPUTER f_2 CALL', WASM_TAG, 'Output of classify_f2(f_2, θ*) inside lab_which.wasm for this single cloud, compared against its true label.', 'What the computer guessed for this cloud, and whether it got it right.'],
    ['you', 'YOUR SCORE', WASM_TAG, 'Your running count of right guesses across clouds you answered in this session.', 'How many clouds you guessed right so far.'],
    ['cell', 'CELL HELD-OUT ACC.', FORGE_TAG, 'MAP-4b held-out accuracy across 1,000 unseen clouds at this cloud’s (H τ, N), with exact Wilson 95% CI computed in lab_which.wasm.', 'How often the computer gets clouds of this exact size and curvature right out of 1,000 unseen tests.'],
  ]);

  riddlePane.append(riddleHead, rHRow, rNRow, seedBar, cloudSvg, guessBar, gaugeSvg, riddleFacts.box);

  /* ---- Right pane: Held-Out Accuracy vs Dots N + Scaling Inset ---- */
  const curvePane = el('div', 'wh-pane');
  const curveHead = el('div', 'wh-pane-head');
  curveHead.append(
    el('span', 'wh-pane-title', 'HELD-OUT ACCURACY vs NUMBER OF DOTS N'),
    el('span', 'wh-pane-sub', FORGE_TAG)
  );

  const curveHChoice = choice(
    'wh-cht',
    'Accuracy curve curvature H tau',
    WHICH_CURVATURES.map((c) => [
      c.key,
      c.key,
      [
        `Curvature H τ = ${c.key}`,
        FORGE_TAG,
        `R τ² = ${c.r_tau2.toFixed(2)}, continuum dS pair fraction p_2 = ${c.exact_p2.toFixed(6)} (flat = 0.100000). ${c.n95_interp ? `Empirical N_95 = ${whole(c.n95_interp)} dots.` : `Max held-out accuracy ${pct(c.max_tested_acc)} at N = ${whole(c.max_tested_n)} (analytical prediction ~${whole(c.analytic_n95)}).`}`,
        `Select the H τ = ${c.key} curve to inspect its held-out accuracy and Wilson 95% error bars.`,
      ],
    ]),
    (val) => {
      curveH = val;
      renderAll();
    }
  );

  const nullToggleBtn = button(
    '0.00 NULL',
    () => {
      showNull = !showNull;
      renderAll();
    },
    ['Toggle flat-vs-flat null control', FORGE_TAG, 'Shows or hides the H τ = 0.00 flat-vs-flat control (N = 80, 640, 5,120, 40,960; max deviation 3.3% from 50%).', 'Show the flat-versus-flat control that must stay near a 50% coin flip.'],
    'wh-toggle-null'
  );
  const allCurvesBtn = button(
    'ALL CURVES',
    () => {
      showAllCurves = !showAllCurves;
      renderAll();
    },
    ['Toggle comparison curves', FORGE_TAG, 'Shows or hides muted background curves for the other five curvature strengths.', 'Compare the selected curvature against the other five strengths at once.'],
    'wh-toggle-all'
  );

  const cHRow = el('div', 'wh-ctrl-row');
  cHRow.append(el('span', 'wh-ctrl-label', 'CURVATURE H τ'), curveHChoice);
  const cOptRow = el('div', 'wh-ctrl-row');
  cOptRow.append(el('span', 'wh-ctrl-label', 'OVERLAYS'), row(nullToggleBtn, allCurvesBtn));

  const accSvg = svg('svg', {
    class: 'lk-svg wh-acc-svg',
    id: 'wh-acc-svg',
    role: 'img',
    'aria-label': 'Held-out classification accuracy of the f_2 classifier versus number of dots N with Wilson 95% error bars',
  });
  tip(
    accSvg,
    'Held-out accuracy vs dot count N (MAP-4b)',
    FORGE_TAG,
    'Each point is the held-out accuracy of f_2 > θ* on 1,000 strictly independent equal-volume 4D double cones (500 flat + 500 de Sitter), with exact Wilson 95% vertical error bars computed in lab_which.wasm. Amber diamonds show the H τ = 0.00 null control (~50%, when toggled on).',
    'How accurately the computer tells curved from flat as the number of dots grows. The dashed green line marks 95% accuracy.'
  );

  const accLegend = el('ul', 'wh-legend');
  for (const [cls, text] of [
    ['is-neon', 'selected H τ + Wilson 95% CI'],
    ['is-warn', 'H τ = 0.00 null (~50%)'],
    ['is-dash', '95% target'],
    ['is-muted', 'other curvatures'],
    ['is-ring', 'current riddle N'],
  ]) {
    const li = el('li');
    li.append(el('span', `wh-swatch ${cls}`), el('span', '', text));
    accLegend.append(li);
  }

  const curveFacts = kit.facts('whc', [
    ['n95', '95% THRESHOLD N_95', FORGE_TAG, 'Probit-interpolated dot count where held-out f_2 accuracy crosses 95%, with 95% CI from MAP-4b.', 'How many dots the computer needs to reach 95% accuracy at this curvature.'],
    ['wilson', 'WILSON LB ≥ 95%', FORGE_TAG, 'Smallest tested dot count N whose strict Wilson 95% confidence lower bound is at least 95%.', 'Dot count where even the conservative lower error bar clears 95%.'],
    ['p2', 'CONTINUUM dS p_2', FORGE_TAG, 'Exact continuum probability that two random points in the equal-volume 4D de Sitter diamond are causally related (flat 4D diamond = 0.100000).', 'Average share of linked pairs in an infinitely dense curved diamond compared with flat 0.10000.'],
  ]);

  const scaleWrap = el('div', 'wh-scale-wrap');
  const scaleHead = el('div', 'wh-pane-head');
  scaleHead.append(
    el('span', 'wh-pane-title', 'SCALING LAW: N_95 vs CURVATURE H τ'),
    el('span', 'wh-pane-sub', `2,751 · (H τ)^(−3.81) · R² = 0.9975 · ${FORGE_TAG}`)
  );
  const scaleSvg = svg('svg', {
    class: 'lk-svg wh-scale-svg',
    id: 'wh-scale-svg',
    role: 'img',
    'aria-label': 'Log-log plot of N_95 versus curvature H tau showing the power law (H tau)^(-3.81)',
  });
  tip(
    scaleSvg,
    'Curvature scaling of N_95 (log-log)',
    FORGE_TAG,
    'Empirical N_95 with 95% CI across H τ = 0.50..2.00 plus the power-law fit N_95 = 2,751 · (H τ)^(−3.807 ± 0.109) evaluated in lab_which.wasm, and the analytical prediction (~626,764) at H τ = 0.25.',
    'Shows how fast the needed number of dots climbs as curvature gets milder: halving H τ multiplies N_95 by roughly 16.'
  );
  scaleWrap.append(scaleHead, scaleSvg);

  curvePane.append(curveHead, cHRow, cOptRow, accSvg, accLegend, curveFacts.box, scaleWrap);

  const stage = el('div', 'wh-stage');
  stage.append(riddlePane, curvePane);

  const statusMsg = el('p', 'lk-message wh-status');
  statusMsg.id = 'wh-status';
  statusMsg.setAttribute('role', 'status');

  labCard.append(stage, statusMsg);

  /* ---------------------------------------------------------------- Card 3: collapsed theorems + bottom pair */

  const details = el('details', 'wh-details');
  details.id = 'wh-theorems';
  const summary = tip(
    el('summary', 'wh-summary', 'THEOREM STATEMENTS, LEAN SOURCES & LITERATURE (E0 · 3 STANDARD AXIOMS)'),
    'Lean theorems and references',
    'PROVED IN LEAN (E0)',
    'Expands the exact Lean theorem statements in SingleOrderSpacetimeIdentification.lean, hypotheses, axiom list [propext, Classical.choice, Quot.sound], and primary causal-set references.',
    'Open to read the exact Lean theorem names, hypotheses, and original causal-set papers.'
  );
  const proofPanel = kit.proved(
    'Single-order identification over any finite pairwise non-isometric finite-volume conformally flat 4D family at known Poisson sprinkling density ρ → ∞, paired with four explicit non-vacuity and sharpness controls (equal-volume count failure, finite-ρ positive error, isometric unidentifiability, and unknown-density homothety confounding). Axioms of both theorems: [propext, Classical.choice, Quot.sound]. Evidence grade: E0 (mathematical physics theorem).',
    THEOREMS,
    kit.sources(
      [
        ['LEAN SOURCE', MODULE, 'single-order identification theorem and all four sharpness controls.', 'Open the Lean file for these theorems.'],
      ],
      [
        ['BOMBELLI ET AL. 1987', 'https://doi.org/10.1103/PhysRevLett.59.521', 'L. Bombelli, J. Lee, D. Meyer, and R. D. Sorkin, Space-time as a causal set, Phys. Rev. Lett. 59, 521–524 (1987).', 'Introduces causal sets as discrete Lorentzian spacetimes.'],
        ['MEYER 1988', 'https://dspace.mit.edu/handle/1721.1/14328', 'D. A. Meyer, The Dimension of Causal Sets, MIT PhD thesis (1988).', 'Develops the Myrheim–Meyer ordering-fraction dimension estimator used alongside f_2.'],
      ],
      onOpenSource
    )
  );
  const detailsBody = el('div', 'wh-details-body');
  detailsBody.append(proofPanel);
  details.append(summary, detailsBody);

  const computedCard = kit.list('COMPUTED IN WASM & FORGE (NOT PROVED) · CREDITS', 'is-numerical', [
    `Every held-out accuracy curve, N_95 threshold, and representative causal cloud on this page comes from the pre-registered MAP-4b local GPU sweep (${whole(WHICH_META.total_orders)} strictly independent 4D causal orders, 0.00 cloud CU, 6/6 control gates passed, plan commit ${WHICH_META.plan_commit.slice(0, 12)}, raw JSON SHA-256 ${WHICH_META.raw_sha256.slice(0, 16)}…). Kernel authority is 0: computed, never proved.`,
    'In your browser, lab_which.wasm reconstructs the exact chronological order, comparable-pair fraction f_2, Hasse cover links, longest causal chain, coordinate-free layout, Wilson 95% confidence intervals, power-law evaluation, and deterministic xoshiro256++ cloud picks. No Lean proof covers this Wasm code.',
    'Credits: causal sets were introduced by Bombelli, Lee, Meyer, and Sorkin (Phys. Rev. Lett. 59, 521–524, 1987); the ordering-fraction dimension estimator comes from Jan Myrheim (CERN-TH-2538, 1978) and David A. Meyer (MIT PhD thesis, 1988).',
  ]);
  const limitsCard = kit.list('NOT COVERED & LIMITS', '', [
    'Scope of the Lean theorem (E0): non-empty finite lists (m > 0) of continuous strictly positive (Ω > 0), finite-volume, pairwise non-isometric, conformally flat 4D spacetimes at a known sprinkling density in the asymptotic ρ → ∞ limit only, using a family-dependent rule.',
    'The Causal Set Hauptvermutung (recovering an arbitrary Lorentzian manifold up to near-isometry from a single sprinkling) remains OPEN and is untouched.',
    'Unknown sprinkling density breaks identification: multiplying the conformal factor by 2 gives the exact same unlabelled Poisson law as running the original spacetime at 4 times the density.',
    'The Forge measurements test only equal-volume 4D flat Minkowski vs constant-curvature flat-slice de Sitter double cones at known curvature H τ using single-number invariants (f_2, f_3, s_14). They do not test Weyl curvature (black holes or gravitational waves), negative curvature, arbitrary boundaries, or rule out stronger multi-feature classifiers.',
  ]);

  const root = el('div', 'lk-root wh-root');
  root.append(introCard, labCard, details, kit.pair(computedCard, limitsCard));
  container.replaceChildren(root);

  /* ---------------------------------------------------------------- pool & Wasm loader */

  function filteredPool() {
    const list = WHICH_SAMPLES.filter(
      (s) => (riddleH === 'all' || s.h_key === riddleH) && (riddleN === 'all' || String(s.n) === riddleN)
    );
    return list.length ? list : WHICH_SAMPLES;
  }

  function loadCurrentCloud() {
    const pool = filteredPool();
    const pickIdx = w.pick_cloud(seed, drawStep, pool.length);
    currentSample = pool[pickIdx % pool.length];
    guess = null;

    // Copy flat 4D conformal points into lab_which.wasm linear memory and reconstruct exact causal order.
    const ptr = w.pts_ptr();
    const buf = new Float64Array(w.memory.buffer, ptr, currentSample.pts.length);
    buf.set(currentSample.pts);
    w.analyze(currentSample.n, (seed ^ ((currentSample.id + 1) * 2654435761)) >>> 0);
    renderAll();
  }

  function submitGuess(choiceVal) {
    if (guess !== null) return;
    guess = choiceVal;
    const f2 = w.f2_fraction();
    const botPred = w.classify_f2(f2, currentSample.cal_thr);
    botTotal += 1;
    if (botPred === currentSample.geom) botRight += 1;
    if (choiceVal === 0 || choiceVal === 1) {
      userTotal += 1;
      if (choiceVal === currentSample.geom) userRight += 1;
    }
    renderAll();
  }

  /* ---------------------------------------------------------------- SVG drawing: Hasse Cloud */

  function drawCloud() {
    const width = cloudSvg.clientWidth;
    const height = cloudSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(cloudSvg, { viewBox: `0 0 ${width} ${height}` });

    const padX = 24;
    const padTop = 26;
    const padBot = 26;
    const plotW = Math.max(20, width - padX * 2);
    const plotH = Math.max(20, height - padTop - padBot);
    const px = (x) => padX + ((x + 1) * 0.5) * plotW;
    const py = (y) => padTop + (1 - y) * plotH;

    const n = w.point_count();
    const linkCount = w.link_count();
    const revealed = guess !== null;
    const isDs = currentSample.geom === 1;
    const chainCls = isDs ? 'is-chain-ds' : 'is-chain-flat';

    const parts = [];

    // Faint causal diamond frame showing pure past-to-future orientation
    const cx = width / 2;
    const cy = padTop + plotH / 2;
    const rx = plotW * 0.48;
    const ry = plotH * 0.49;
    parts.push(
      svg('path', {
        class: 'wh-diamond-guide',
        d: `M${f1(cx)} ${f1(cy - ry)}L${f1(cx + rx)} ${f1(cy)}L${f1(cx)} ${f1(cy + ry)}L${f1(cx - rx)} ${f1(cy)}Z`,
      })
    );

    // Draw Hasse cover edges (non-chain first, then longest chain on top when revealed)
    const dense = n >= 120;
    const chainEdges = [];
    for (let k = 0; k < linkCount; k += 1) {
      const u = w.link_u(k);
      const v = w.link_v(k);
      const onC = revealed && w.link_on_chain(k) === 1;
      if (onC) {
        chainEdges.push([u, v]);
        continue;
      }
      parts.push(
        svg('line', {
          class: `wh-edge${dense ? ' is-dense' : ''}`,
          x1: f1(px(w.pos_x(u))),
          y1: f1(py(w.pos_y(u))),
          x2: f1(px(w.pos_x(v))),
          y2: f1(py(w.pos_y(v))),
        })
      );
    }
    for (const [u, v] of chainEdges) {
      parts.push(
        svg('line', {
          class: `wh-edge ${chainCls}`,
          x1: f1(px(w.pos_x(u))),
          y1: f1(py(w.pos_y(u))),
          x2: f1(px(w.pos_x(v))),
          y2: f1(py(w.pos_y(v))),
        })
      );
    }

    // Draw dots sized gently by causal degree
    let maxDeg = 1;
    for (let i = 0; i < n; i += 1) {
      const d = w.in_deg(i) + w.out_deg(i);
      if (d > maxDeg) maxDeg = d;
    }
    const baseR = n <= 40 ? 2.4 : n <= 80 ? 1.9 : 1.5;
    const spanR = n <= 40 ? 1.8 : n <= 80 ? 1.4 : 1.1;
    for (let i = 0; i < n; i += 1) {
      const deg = w.in_deg(i) + w.out_deg(i);
      const r = baseR + (deg / maxDeg) * spanR;
      const onC = revealed && w.on_longest_chain(i) === 1;
      const cls = onC ? `wh-dot ${chainCls}` : deg > maxDeg * 0.65 ? 'wh-dot is-hub' : 'wh-dot';
      parts.push(
        svg('circle', {
          class: cls,
          cx: f1(px(w.pos_x(i))),
          cy: f1(py(w.pos_y(i))),
          r: r.toFixed(1),
        })
      );
    }

    // Corner annotations (strictly non-leaking before reveal; compact on narrow viewports)
    const narrow = width < 410;
    const topLeft = narrow ? `N = ${n} · H τ = ${currentSample.h_key}` : `N = ${n} dots · candidate H τ = ${currentSample.h_key}`;
    const topRight = `future ↑ · chain ${w.longest_chain_len()}`;
    const botRight = narrow ? `${whole(w.n_links())} links` : `${whole(w.n_links())} cover links`;
    parts.push(
      svg('text', { class: 'wh-lbl-hi wh-lbl-bg', x: 8, y: 15, 'text-anchor': 'start' }, topLeft),
      svg('text', { class: 'wh-lbl-dim wh-lbl-bg', x: width - 8, y: 15, 'text-anchor': 'end' }, topRight),
      svg('text', { class: 'wh-lbl-dim wh-lbl-bg', x: width - 8, y: height - 8, 'text-anchor': 'end' }, botRight)
    );

    if (revealed) {
      const f2 = w.f2_fraction();
      const label = isDs ? `CURVED (dS) · f_2 = ${f2.toFixed(4)}` : `FLAT · f_2 = ${f2.toFixed(4)}`;
      parts.push(
        svg('text', { class: `${isDs ? 'wh-lbl-warn' : 'wh-lbl-pure'} wh-lbl-bg`, x: 8, y: height - 8, 'text-anchor': 'start' }, label)
      );
    } else {
      parts.push(
        svg('text', { class: 'wh-lbl-neon wh-lbl-bg', x: 8, y: height - 8, 'text-anchor': 'start' }, narrow ? 'order only · guess below' : 'coordinates erased · guess flat or curved')
      );
    }

    cloudSvg.classList.toggle('is-right', guess === currentSample.geom);
    cloudSvg.classList.toggle('is-wrong', (guess === 0 || guess === 1) && guess !== currentSample.geom);
    cloudSvg.classList.toggle('is-revealed', guess === -1);
    cloudSvg.replaceChildren(...parts);
    set(cloudSvg, {
      'aria-label': revealed
        ? `Revealed ${isDs ? 'curved de Sitter' : 'flat Minkowski'} causal order with ${n} dots, ${w.n_links()} cover links, and pair fraction f_2 = ${w.f2_fraction().toFixed(4)}.`
        : `Hidden 4D causal order with ${n} dots and ${w.n_links()} cover links at candidate curvature H τ = ${currentSample.h_key}.`,
    });
  }

  /* ---------------------------------------------------------------- SVG drawing: f_2 Gauge */

  function drawGauge() {
    const width = gaugeSvg.clientWidth;
    const height = gaugeSvg.clientHeight;
    if (width < 40 || height < 20) return;
    set(gaugeSvg, { viewBox: `0 0 ${width} ${height}` });

    const left = 14;
    const right = width - 14;
    const cy = 32;
    const curv = CURV_MAP.get(currentSample.h_key) || WHICH_CURVATURES[1];
    const f2 = w.f2_fraction();
    const thr = currentSample.cal_thr;
    const lo = 0.055;
    const hi = 0.185;
    const px = (v) => left + ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * (right - left);

    const parts = [
      svg('line', { class: 'wh-gauge-track', x1: left, x2: right, y1: cy, y2: cy }),
      svg('line', { class: 'wh-gauge-flat', x1: f1(px(0.1)), x2: f1(px(0.1)), y1: cy - 7, y2: cy + 7 }),
      svg('line', { class: 'wh-gauge-ds', x1: f1(px(curv.exact_p2)), x2: f1(px(curv.exact_p2)), y1: cy - 7, y2: cy + 7 }),
      svg('line', { class: 'wh-gauge-thr', x1: f1(px(thr)), x2: f1(px(thr)), y1: cy - 13, y2: cy + 13 }),
      svg('text', { class: 'wh-lbl-pure', x: left, y: height - 5, 'text-anchor': 'start' }, '← flat (0.100)'),
      svg('text', { class: 'wh-lbl-warn', x: right, y: height - 5, 'text-anchor': 'end' }, `dS (${curv.exact_p2.toFixed(3)}) →`),
    ];

    const thrX = px(thr);
    const thrAnchor = thrX < left + 54 ? 'start' : thrX > right - 54 ? 'end' : 'middle';
    if (guess !== null) {
      const fx = px(f2);
      const isDs = currentSample.geom === 1;
      parts.push(
        svg('circle', { class: `wh-gauge-dot ${isDs ? 'is-ds' : 'is-flat'}`, cx: f1(fx), cy, r: 5 }),
        svg(
          'text',
          { class: `${isDs ? 'wh-lbl-warn' : 'wh-lbl-pure'} wh-lbl-bg`, x: f1(Math.max(left + 4, Math.min(right - 4, fx))), y: 14, 'text-anchor': fx < left + 58 ? 'start' : fx > right - 58 ? 'end' : 'middle' },
          `f_2=${f2.toFixed(4)} (θ*=${thr.toFixed(4)})`
        )
      );
    } else {
      parts.push(
        svg('text', { class: 'wh-lbl-hi wh-lbl-bg', x: f1(thrX), y: 14, 'text-anchor': thrAnchor }, `cutoff θ* = ${thr.toFixed(4)} · f_2 hidden`)
      );
    }

    gaugeSvg.replaceChildren(...parts);
  }

  /* ---------------------------------------------------------------- SVG drawing: Accuracy vs N */

  function drawAccuracy() {
    const width = accSvg.clientWidth;
    const height = accSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(accSvg, { viewBox: `0 0 ${width} ${height}` });

    const left = 40;
    const right = width - 14;
    const top = 22;
    const bottom = height - 34;
    const plotW = Math.max(20, right - left);
    const plotH = Math.max(20, bottom - top);

    const logMin = Math.log10(18);
    const logMax = Math.log10(160000);
    const px = (n) => left + ((Math.log10(Math.max(18, n)) - logMin) / (logMax - logMin)) * plotW;
    const yMin = 0.42;
    const yMax = 1.015;
    const py = (acc) => bottom - ((Math.min(yMax, Math.max(yMin, acc)) - yMin) / (yMax - yMin)) * plotH;

    const parts = [];

    // Y gridlines
    for (const v of [0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1.0]) {
      const y = py(v);
      const cls = v === 0.95 ? 'wh-ref-95' : v === 0.5 ? 'wh-ref-50' : 'wh-grid';
      parts.push(svg('line', { class: cls, x1: left, x2: right, y1: f1(y), y2: f1(y) }));
      if (v !== 0.95 || height > 220) {
        parts.push(
          svg('text', { class: v === 0.95 ? 'wh-lbl-pure' : 'lk-tick', x: left - 5, y: f1(y + 3.5), 'text-anchor': 'end' }, `${Math.round(v * 100)}%`)
        );
      }
    }

    // X ticks with dynamic anti-overlap spacing
    const ticks = width < 380 ? [20, 160, 1280, 10240, 131072] : [20, 160, 1280, 10240, 40960, 131072];
    let lastX = -1e9;
    for (const nTick of ticks) {
      const x = px(nTick);
      if (x - lastX < 34) continue;
      parts.push(
        svg('line', { class: 'lk-axis', x1: f1(x), x2: f1(x), y1: bottom, y2: bottom + 4 }),
        svg('text', { class: 'lk-tick', x: f1(x), y: bottom + 15, 'text-anchor': nTick === 20 ? 'start' : nTick === 131072 ? 'end' : 'middle' }, compactN(nTick))
      );
      lastX = x;
    }

    // Muted background curves for the other curvatures
    if (showAllCurves) {
      for (const c of WHICH_CURVATURES) {
        if (c.key === curveH) continue;
        const dPath = c.cells.map(([n, k, tot], i) => `${i ? 'L' : 'M'}${f1(px(n))} ${f1(py(k / tot))}`).join('');
        parts.push(svg('path', { class: 'wh-line-muted', d: dPath }));
      }
    }

    // Null control H τ = 0.00 (flat vs flat ~50%)
    if (showNull) {
      for (const [n, k, tot] of WHICH_NULL) {
        const x = px(n);
        const y = py(k / tot);
        const yLo = py(w.wilson_lo(k, tot));
        const yHi = py(w.wilson_hi(k, tot));
        parts.push(
          svg('line', { class: 'wh-ci-null', x1: f1(x), x2: f1(x), y1: f1(yHi), y2: f1(yLo) }),
          svg('path', { class: 'wh-pt-null', d: `M${f1(x)} ${f1(y - 3.6)}L${f1(x + 3.6)} ${f1(y)}L${f1(x)} ${f1(y + 3.6)}L${f1(x - 3.6)} ${f1(y)}Z` })
        );
      }
    }

    // Active curvature curve + Wasm Wilson 95% error bars
    const active = CURV_MAP.get(curveH) || WHICH_CURVATURES[1];
    const activePath = active.cells.map(([n, k, tot], i) => `${i ? 'L' : 'M'}${f1(px(n))} ${f1(py(k / tot))}`).join('');
    parts.push(svg('path', { class: 'wh-line-active', d: activePath }));

    for (const [n, k, tot] of active.cells) {
      const x = px(n);
      const y = py(k / tot);
      const yLo = py(w.wilson_lo(k, tot));
      const yHi = py(w.wilson_hi(k, tot));
      parts.push(
        svg('line', { class: 'wh-ci-bar', x1: f1(x), x2: f1(x), y1: f1(yHi), y2: f1(yLo) }),
        svg('circle', { class: 'wh-pt-active', cx: f1(x), cy: f1(y), r: 3 })
      );
      if (currentSample.h_key === curveH && currentSample.n === n) {
        parts.push(svg('circle', { class: 'wh-pt-riddle', cx: f1(x), cy: f1(y), r: 6.5 }));
      }
    }

    // N_95 crossing callout or <95% max accuracy callout
    if (active.n95_interp !== null) {
      const nx = px(active.n95_interp);
      const ny = py(0.95);
      const anchor = nx > right - 108 ? 'end' : nx < left + 70 ? 'start' : 'middle';
      const lblX = anchor === 'end' ? Math.min(right - 4, nx - 6) : anchor === 'start' ? Math.max(left + 4, nx + 6) : nx;
      parts.push(
        svg('line', { class: 'wh-n95-guide', x1: f1(nx), x2: f1(nx), y1: f1(ny), y2: bottom }),
        svg('circle', { class: 'wh-pt-n95', cx: f1(nx), cy: f1(ny), r: 4.2 }),
        svg('text', { class: 'wh-lbl-pure wh-lbl-bg', x: f1(lblX), y: top - 6, 'text-anchor': anchor }, `H τ = ${active.key}: N_95 = ${whole(active.n95_interp)}`)
      );
    } else {
      const [maxN, maxK, maxTot] = active.cells[active.cells.length - 1];
      const mx = px(maxN);
      const my = py(maxK / maxTot);
      parts.push(
        svg('text', { class: 'wh-lbl-warn wh-lbl-bg', x: f1(mx - 4), y: f1(my - 10), 'text-anchor': 'end' }, `H τ = ${active.key}: ${pct(maxK / maxTot)} at ${compactN(maxN)}`)
      );
    }

    parts.push(
      svg('path', { class: 'lk-axis', d: `M${left} ${top}V${bottom}H${right}` }),
      svg('text', { class: 'lk-tick', x: right, y: height - 4, 'text-anchor': 'end' }, 'number of dots N (log scale)')
    );

    accSvg.replaceChildren(...parts);
    set(accSvg, {
      'aria-label': active.n95_interp
        ? `Held-out accuracy for curvature H τ = ${active.key}: crosses 95% around ${whole(active.n95_interp)} dots.`
        : `Held-out accuracy for curvature H τ = ${active.key}: reaches ${pct(active.max_tested_acc)} at ${whole(active.max_tested_n)} dots, below 95%.`,
    });
  }

  /* ---------------------------------------------------------------- SVG drawing: N_95 Scaling Inset */

  function drawScaling() {
    const width = scaleSvg.clientWidth;
    const height = scaleSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(scaleSvg, { viewBox: `0 0 ${width} ${height}` });

    const left = 40;
    const right = width - 14;
    const top = 16;
    const bottom = height - 35;
    const plotW = Math.max(20, right - left);
    const plotH = Math.max(20, bottom - top);

    const xLo = Math.log10(0.21);
    const xHi = Math.log10(2.35);
    const yLo = 2.0; // 10^2
    const yHi = 6.0; // 10^6
    const px = (h) => left + ((Math.log10(h) - xLo) / (xHi - xLo)) * plotW;
    const py = (n) => bottom - ((Math.min(yHi, Math.max(yLo, Math.log10(Math.max(100, n)))) - yLo) / (yHi - yLo)) * plotH;

    const parts = [];
    const expLabels = { 2: '10²', 3: '10³', 4: '10⁴', 5: '10⁵', 6: '10⁶' };
    for (const e of [2, 3, 4, 5, 6]) {
      const y = py(10 ** e);
      parts.push(
        svg('line', { class: e === 2 ? 'lk-axis' : 'wh-grid', x1: left, x2: right, y1: f1(y), y2: f1(y) }),
        svg('text', { class: 'lk-tick', x: left - 5, y: f1(y + 3.5), 'text-anchor': 'end' }, expLabels[e])
      );
    }

    for (const c of WHICH_CURVATURES) {
      const x = px(c.h_tau);
      parts.push(
        svg('line', { class: 'lk-axis', x1: f1(x), x2: f1(x), y1: bottom, y2: bottom + 3 }),
        svg('text', { class: c.key === curveH ? 'wh-lbl-neon' : 'lk-tick', x: f1(x), y: bottom + 13, 'text-anchor': 'middle' }, c.key)
      );
    }

    // Power-law fit line evaluated in lab_which.wasm over [0.50, 2.00] + dashed extrapolation to 0.25
    const fitPts = [];
    for (let i = 0; i <= 24; i += 1) {
      const h = 0.5 * (2.0 / 0.5) ** (i / 24);
      const pred = w.predict_n95(h, WHICH_SCALING.prefactor, WHICH_SCALING.slope);
      fitPts.push([px(h), py(pred)]);
    }
    const fitD = fitPts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('');
    const pred025 = CURV_MAP.get('0.25').analytic_n95;
    parts.push(
      svg('line', { class: 'wh-line-pred', x1: f1(px(0.25)), y1: f1(py(pred025)), x2: f1(px(0.5)), y2: f1(py(CURV_MAP.get('0.50').n95_interp)) }),
      svg('path', { class: 'wh-line-fit', d: fitD })
    );

    // Data points with 95% CI bars
    for (const c of WHICH_CURVATURES) {
      const x = px(c.h_tau);
      if (c.n95_interp !== null) {
        const y = py(c.n95_interp);
        const y1 = py(c.n95_ci_lo);
        const y2 = py(c.n95_ci_hi);
        const isSel = c.key === curveH;
        parts.push(
          svg('line', { class: 'wh-ci-bar', x1: f1(x), x2: f1(x), y1: f1(y2), y2: f1(y1) }),
          svg('circle', { class: isSel ? 'wh-pt-n95' : 'wh-pt-active', cx: f1(x), cy: f1(y), r: isSel ? 4.4 : 3.2 })
        );
      } else {
        const y = py(c.analytic_n95);
        parts.push(
          svg('circle', { class: 'wh-pt-pred', cx: f1(x), cy: f1(y), r: c.key === curveH ? 4.4 : 3.4 }),
          svg('text', { class: 'wh-lbl-warn wh-lbl-bg', x: f1(x + 9), y: f1(y + 4), 'text-anchor': 'start' }, '~627k pred.')
        );
      }
    }

    parts.push(
      svg('path', { class: 'lk-axis', d: `M${left} ${top}V${bottom}H${right}` }),
      svg('text', { class: 'lk-tick', x: right, y: height - 3, 'text-anchor': 'end' }, 'curvature H τ (log-log)')
    );
    scaleSvg.replaceChildren(...parts);
  }

  /* ---------------------------------------------------------------- full UI render */

  function renderAll() {
    riddleHChoice.show(riddleH);
    riddleNChoice.show(riddleN);
    curveHChoice.show(curveH);
    kit.press(nullToggleBtn, showNull);
    kit.press(allCurvesBtn, showAllCurves);
    put(seedPill, `SEED ${seed}`);

    const revealed = guess !== null;
    guessFlatBtn.disabled = revealed;
    guessDsBtn.disabled = revealed;
    revealBtn.disabled = revealed;
    kit.press(guessFlatBtn, guess === 0);
    kit.press(guessDsBtn, guess === 1);

    const f2 = w.f2_fraction();
    const c2 = w.c2_pairs();
    const thr = currentSample.cal_thr;
    const botPred = w.classify_f2(f2, thr);
    const botCorrect = botPred === currentSample.geom;
    const isDs = currentSample.geom === 1;
    const cellAcc = currentSample.cell_correct / currentSample.cell_total;
    const cellLo = w.wilson_lo(currentSample.cell_correct, currentSample.cell_total);
    const cellHi = w.wilson_hi(currentSample.cell_correct, currentSample.cell_total);

    const rv = riddleFacts.values;
    if (revealed) {
      put(rv.true, isDs ? 'CURVED (DE SITTER)' : 'FLAT MINKOWSKI');
      rv.true.className = isDs ? 'is-warn' : 'is-good';
      put(rv.f2, `${f2.toFixed(5)} (${whole(c2)} pairs)`);
      rv.f2.className = 'is-live';
      put(rv.comp, `${botPred === 1 ? 'CURVED' : 'FLAT'} · ${botCorrect ? 'RIGHT' : 'MISSED'}`);
      rv.comp.className = botCorrect ? 'is-good' : 'is-bad';
    } else {
      put(rv.true, 'HIDDEN');
      rv.true.className = '';
      put(rv.f2, 'HIDDEN (GUESS FIRST)');
      rv.f2.className = '';
      put(rv.comp, 'WAITING');
      rv.comp.className = '';
    }
    put(rv.thr, `${thr.toFixed(5)} (H τ = ${currentSample.h_key})`);
    put(rv.you, userTotal ? `${userRight}/${userTotal} (${pct(userRight / userTotal)})` : '0/0');
    rv.you.className = userTotal && userRight / userTotal >= 0.5 ? 'is-good' : '';
    put(rv.cell, `${pct(cellAcc)} [${pct(cellLo)}, ${pct(cellHi)}]`);
    rv.cell.className = cellAcc >= 0.9 ? 'is-good' : cellAcc >= 0.65 ? 'is-live' : 'is-warn';

    const active = CURV_MAP.get(curveH) || WHICH_CURVATURES[1];
    const cv = curveFacts.values;
    if (active.n95_interp !== null) {
      put(cv.n95, `${whole(active.n95_interp)} [${whole(active.n95_ci_lo)}, ${whole(active.n95_ci_hi)}]`);
      cv.n95.className = 'is-good';
      const wCell = active.cells.find(([n]) => n === active.n95_wilson_lb);
      const wAcc = wCell ? wCell[1] / wCell[2] : 0.95;
      put(cv.wilson, `${whole(active.n95_wilson_lb)} (${pct(wAcc)})`);
      cv.wilson.className = 'is-good';
    } else {
      put(cv.n95, `> ${whole(active.max_tested_n)} (${pct(active.max_tested_acc)} max)`);
      cv.n95.className = 'is-warn';
      put(cv.wilson, `NOT REACHED (pred ~${whole(active.analytic_n95)})`);
      cv.wilson.className = 'is-warn';
    }
    const shiftPct = ((active.exact_p2 - 0.1) / 0.1) * 100;
    put(cv.p2, `${active.exact_p2.toFixed(5)} (+${shiftPct.toFixed(2)}% vs flat)`);
    cv.p2.className = 'is-live';

    // Honest live status line branching on both riddle outcome and active curve
    statusMsg.classList.toggle('is-right', guess === currentSample.geom);
    statusMsg.classList.toggle('is-wrong', (guess === 0 || guess === 1) && guess !== currentSample.geom);

    const curveSummary = active.n95_interp !== null
      ? `At H τ = ${active.key}, MAP-4b reaches 95% held-out accuracy around ${whole(active.n95_interp)} dots (95% CI [${whole(active.n95_ci_lo)}, ${whole(active.n95_ci_hi)}]; strict Wilson lower bound ≥ 95% at ${whole(active.n95_wilson_lb)}).`
      : `At H τ = ${active.key}, held-out accuracy reaches only ${pct(active.max_tested_acc)} at ${whole(active.max_tested_n)} dots (below 95%; analytical prediction is ~${whole(active.analytic_n95)} dots).`;

    if (!revealed) {
      put(
        statusMsg,
        `Cloud #${currentSample.id + 1} (${currentSample.n} dots, ${whole(w.n_links())} Hasse cover links reconstructed in Wasm, candidate H τ = ${currentSample.h_key}): coordinates are erased. Pick Flat or Curved to reveal f_2 and compare with the computer (held-out cell accuracy ${pct(cellAcc)}). ${curveSummary}`
      );
    } else {
      const trueWord = isDs ? 'curved de Sitter' : 'flat Minkowski';
      const userClause = guess === -1
        ? `Revealed without a guess: this cloud is ${trueWord}.`
        : guess === currentSample.geom
          ? `Right guess! This cloud is ${trueWord}.`
          : `Missed: you guessed ${guess === 1 ? 'curved de Sitter' : 'flat Minkowski'}, but this cloud is ${trueWord}.`;
      const botClause = `Wasm counted f_2 = ${f2.toFixed(5)} (${whole(c2)} pairs) vs Forge cutoff θ* = ${thr.toFixed(5)}, so the computer called ${botPred === 1 ? 'curved' : 'flat'} and got it ${botCorrect ? 'right' : 'wrong'} (computer session ${botRight}/${botTotal}; held-out accuracy at this size is ${pct(cellAcc)}).`;
      put(statusMsg, `${userClause} ${botClause} ${curveSummary}`);
    }

    drawCloud();
    drawGauge();
    drawAccuracy();
    drawScaling();
  }

  loadCurrentCloud();
  const observer = kit.sized([cloudSvg, gaugeSvg, accSvg, scaleSvg], (node) => {
    if (node === cloudSvg) drawCloud();
    else if (node === gaugeSvg) drawGauge();
    else if (node === accSvg) drawAccuracy();
    else drawScaling();
  });

  return {
    setPaused() {},
    destroy() {
      observer.disconnect();
    },
  };
}
