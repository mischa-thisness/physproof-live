// #lab/real: "Real spacetime or fake?" causal-order riddle, 2D four-event diamond curvature slider,
// and blind-exam scoreboard. Exact 64-dot 4-event pattern counts, 2D Gauss-Legendre curvature
// integrals, Wilson confidence intervals, and side shuffling run in lab_real.wasm.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const data = await import(`./real_data.js${new URL(import.meta.url).search}`);
const { el, svg, tip, put, set, button, card, row, choice } = kit;
const { REAL_META, PATTERN_HIGHLIGHTS, EXAM_RECOGNITION, FIVE_TESTS, RIDDLE_PAIRS } = data;

const MOD_4D_DIR = 'PhysProof.Foundations.Pregeometry.FourEventDiamondTest';
const MOD_4D_ORD = 'PhysProof.Foundations.Pregeometry.FourEventOrderOnlyTest';
const MOD_MM4 = 'PhysProof.Foundations.Pregeometry.MyrheimMeyer4DSprinkling';
const MOD_ID = 'PhysProof.Foundations.Pregeometry.SingleOrderSpacetimeIdentification';

const WASM_TAG = 'COMPUTED IN WASM (NOT PROVED)';
const EXAM_TAG = 'COMPUTED IN A SINGLE BLIND EXAM (NOT PROVED)';

const THEOREMS = [
  [
    'FourEventDiamondTest.fourEventStat_conformal_rect_zero_iff_product_and_flat',
    'On a 2D light-ray rectangle [a1, b1] x [a2, b2] with continuous positive density Omega > 0 twice smooth on the open interior, fourEventStat(rankLaw) = 0 iff Omega(u, v) = f(u) g(v) with f, g > 0, and iff d_u d_v ln Omega = 0 on the open interior',
    'a1 < b1, a2 < b2; Omega continuous and strictly positive on the closed rectangle, twice smooth on the open interior. E0, special case, 3 standard axioms.',
    'After Yanagimoto (1970) and Bergsma-Dassios (2014, 2026). Uses directed null coordinates (left and right light rays). The file also proves fixed-4m i.i.d. Hoeffding bounds and explicit flat/curved/atomic witnesses. Excludes higher dimensions, non-rectangular regions, and random event counts.',
    'In a 2D light-ray diamond, the directed four-event average equals zero if and only if the space is flat, even if you stretch the two light-ray axes unevenly.',
  ],
  [
    'FourEventOrderOnlyTest.orderOnly_conformal_rect_zero_iff_product_and_zero_gauss_curvature',
    'On a 2D light-ray rectangle [a1, b1] x [a2, b2] with continuous positive density Omega > 0 twice smooth on the open interior, the normalized measure is a probability measure and orderOnlyFourEventStat = 0 iff Omega(u, v) = f(u) g(v) with f, g > 0, and iff Gauss curvature K = -(2/Omega) d_u d_v ln Omega = 0 on the open interior',
    'a1 < b1, a2 < b2; Omega continuous and strictly positive on the closed rectangle, twice smooth on the open interior. E0, special case, 3 standard axioms.',
    'After Chan et al. (2020) and Crudele-Dukes-Noel (2024). Drops left/right light-ray labels completely. The file also proves the atomless-marginal independence theorem, the six-pattern corollary, and two-valued Hoeffding bounds. Excludes deriving the curvature formula from a metric, regions of other shapes, 3+ dimensions, and random event counts.',
    'Using only which pairs of events are linked by cause and effect, an average over four random events equals zero if and only if the 2D diamond has zero curvature everywhere.',
  ],
  [
    'MyrheimMeyer4DSprinkling.ae_dimension_consistency_4D',
    'For independent uniform points in a 4D Minkowski diamond, the share of causally linked pairs converges almost surely to 1/10 (1/20 of ordered pairs), so the Myrheim-Meyer estimator converges almost surely to dimension 4',
    '4D flat Minkowski diamond, independent uniform points (fixed n). E0, special case, 3 standard axioms.',
    'After Myrheim (1978) and Meyer (1988). The file also proves explicit 2D vs 4D finite-n misclassification bounds. Excludes Poisson sprinklings, curved spacetimes, and dimensions other than 4.',
    'Scatter many uniform dots into a flat 4D causal diamond and the fraction of causally linked pairs settles to 1 in 10, pinning down dimension 4.',
  ],
  [
    'SingleOrderSpacetimeIdentification.singleOrder_identifies_finite_conformallyFlat_family',
    'For every density rho >= 0, each unlabelled Poisson order law is a probability measure, and there exists a measurable family-dependent classifier whose misclassification error tends to 0 (correct share tends to 1) as rho -> infinity for every spacetime in the finite list',
    'm > 0; Omega continuous, strictly positive, finite 4D Lorentzian volume, pairwise non-isometric; known density rho. E0, special case, 3 standard axioms.',
    'After Bombelli, Lee, Meyer, and Sorkin (1987). The file also proves four sharpness controls (equal-volume counts, finite-rho error, isometric copies, unknown-density scaling). Excludes spacetimes outside the finite list, unknown density, tidal (Weyl) curvature, finite-N rates, and the open Hauptvermutung.',
    'If you know the finite menu of distinct conformally flat 4D worlds and the dot density, one large random web of arrows tells them apart with error shrinking to zero.',
  ],
];

const DEFAULT_SEED = 20270102;
const f1 = (v) => v.toFixed(1);
const whole = (n) => Math.round(n).toLocaleString('en-US');
const pct = (p, d = 1) => `${(100 * p).toFixed(d)}%`;
const fmtStat1e4 = (v) => (Math.abs(v) < 1e-12 ? '0.0000' : `${(v * 1e4).toFixed(4)} × 10⁻⁴`);

export async function mountLabPanel(container, { onOpenSource } = {}) {
  kit.styles('lab_real');
  const w = await kit.core('lab_real');

  let pairIdx = 0;
  let seed = DEFAULT_SEED;
  let patScale = 'wasm64'; // 'wasm64' | 'full1024'
  let guesses = new Map(); // pairId -> { pick: 'real' | 'fake' | 'reveal', sideReal: 0 | 1 }

  let curvC = 1.0;
  let reparamFlat = false;

  const getPair = () => RIDDLE_PAIRS[pairIdx] || RIDDLE_PAIRS[0];
  const sideOfReal = (idx) => w.side_flip(seed, idx); // 0 => Network A is real, 1 => Network B is real

  // Analyze one 64-dot network inside lab_real.wasm and copy its stats out.
  function analyzeNetWasm(net) {
    const eView = new Uint16Array(w.memory.buffer, w.edge_buf_ptr(), net.edges.length);
    eView.set(net.edges);
    w.analyze_order64(net.nSub, net.edges.length / 2);
    const p4 = [];
    for (let i = 0; i < 16; i += 1) p4.push(w.order_p4_count(i));
    const intervals = [w.order_interval(0), w.order_interval(1), w.order_interval(2), w.order_interval(3)];
    const inDeg = [];
    const outDeg = [];
    for (let i = 0; i < net.nSub; i += 1) {
      inDeg.push(w.order_in_deg(i));
      outDeg.push(w.order_out_deg(i));
    }
    return {
      compPairs: w.order_comp_pairs(),
      f2: w.order_f2(),
      height: w.order_height(),
      c3: w.order_c3(),
      nComp: w.order_n_components(),
      largestComp: w.order_largest_comp(),
      secondComp: w.order_second_comp(),
      intervals,
      p4,
      inDeg,
      outDeg,
    };
  }

  // Pre-cache Wasm analyses for current pair
  let cachedPairId = -1;
  let wasmReal = null;
  let wasmFake = null;
  function ensurePairWasm() {
    const pair = getPair();
    if (cachedPairId === pair.pairId && wasmReal && wasmFake) return;
    wasmReal = analyzeNetWasm(pair.real);
    wasmFake = analyzeNetWasm(pair.fake);
    cachedPairId = pair.pairId;
  }

  /* ---------------------------------------------------------------- Card 1: Compact phone-friendly opening */

  const introCard = card('REAL SPACETIME OR FAKE?');
  const intro = el(
    'p',
    'rl-intro',
    'Two webs of dots and arrows sit below with every ruler, clock, and coordinate erased: one is an even sprinkling of a single spacetime region with round light cones, and one is a fake. Pick which web is real, compare your score against simple pattern counting and trained neural networks, then bend a 2D diamond to watch an exact four-event Lean test climb from zero.'
  );

  // Compact visible notice: fits comfortably above the fold on 375x812 and 390x844 phones
  const notice = el('p', 'rl-notice');
  notice.id = 'rl-model-notice';
  notice.append(
    el('strong', '', 'A trained model is evidence, never a proof: '),
    'in a single blind exam of 3,100 unseen networks, trained networks still got fooled 100% of the time on unseen geometric fakes and crafted adversarial fakes, simple pattern counting beat them on 4D curvature, and message passing beat simple counting on unseen-shape dimension. Only the four linked Lean theorems are proved.'
  );

  const verdict = el('dl', 'lk-verdict');
  for (const [kind, name, text, parts] of [
    [
      'is-no',
      'RECOGNITION: FAILED',
      'In 3,100 blind-exam networks, message passing reached 61.4% balanced right answers (simple counting: 51.3%), yet worst fake family fooled was 100% for every model, and 0 of 5 models survived adversarial fakes.',
      ['Spacetime vs fake blind exam', EXAM_TAG, '18 unseen real spacetime families vs 13 fake families (N = 1,024, 100 per family). Every neural architecture missed both the <= 0.7x error ratio bar and the <= 3% per-family regression bar, and every model hit 100% false-positive rate on its hardest unseen fake family.', 'Trained models picked up real clues on average, yet stayed completely vulnerable to unseen fake shapes and adversarial fakes.'],
    ],
    [
      'is-warn',
      '4D CURVATURE: COUNTING WON',
      'On 1,000 independent 4D twin orders (1,650 dots each), simple small-pattern counting reached 91.2% right answers, ahead of message passing (88.3%), pattern-counting networks (86.2%), and attention networks (84.9%).',
      ['4D flat vs curved twin check', EXAM_TAG, '500 flat + 500 curved 4D double cones from an independent twin generator at N = 1,650. Small-pattern counting (91.2%, 95% CI [89.3%, 92.8%]) and pair share alone (89.8%) beat every neural ensemble.', 'Counting small local patterns already beats every tested neural network at spotting gentle 4D curvature.'],
    ],
    [
      'is-live',
      'UNSEEN DIMENSION: NETWORK HELPED',
      'Across 18 unseen spacetime shapes (256 dots each), message passing cut average dimension error to 0.166 (vs 0.382 for the pair-count formula and 0.177 for simple regression), while compact-sphere products remained a blind spot (error 1.04).',
      ['Unseen-shape dimension blind exam', EXAM_TAG, '3,600 unseen orders across dimensions 2 to 5 (N = 256). 3-seed message passing beat both clamped Myrheim-Meyer (0.3824) and best simple regression (0.1772) with 95% CI strictly below zero (-0.0110 [-0.0146, -0.0075]), though simple regression stayed higher on rounded integer accuracy (96.0% vs 89.4%).', 'Message passing genuinely added signal for estimating dimension on curved and tilted shapes, except when two dimensions curled into a sphere.'],
    ],
    [
      'is-claim',
      'FOUR LEAN THEOREMS',
      'Proved in Lean (open below to read all four): 2D directed and order-only four-event flatness tests (zero iff flat), 4D pair-count dimension limit, and finite-family single-order identification.',
      ['Four formal Lean 4 theorems (E0)', 'PROVED IN LEAN (E0)', 'Four landed Lean modules (3 standard axioms [propext, Classical.choice, Quot.sound]): FourEventDiamondTest, FourEventOrderOnlyTest, MyrheimMeyer4DSprinkling, and SingleOrderSpacetimeIdentification.', 'Only Lean proves exact mathematical statements; every neural and blind-exam score on this page is computed off-kernel.'],
    ],
  ]) {
    const term = tip(el('dt', kind, name), ...parts);
    term.tabIndex = 0;
    verdict.append(term, el('dd', '', text));
  }
  introCard.append(intro, notice, verdict);

  /* ---------------------------------------------------------------- Card 2: Interactive Riddle */

  const riddleCard = card('THE RIDDLE: WHICH NETWORK IS A REAL SPACETIME? · COMPUTED IN WASM & BLIND EXAM (NOT PROVED)', 'is-numerical');

  const ctrlWrap = el('div', 'rl-ctrl-wrap');
  const pairChoice = choice(
    'rl-pair',
    'Select a real-vs-fake riddle pair',
    RIDDLE_PAIRS.map((p, idx) => [
      String(idx),
      `Pair ${p.pairId}`,
      [
        `Riddle pair ${p.pairId}`,
        EXAM_TAG,
        `One of two 64-dot causal orders from the 1,024-dot blind exam and adversarial suite. Details reveal after you guess or press Reveal.`,
        `Inspect riddle pair ${p.pairId} and guess which web came from a real spacetime.`,
      ],
    ]),
    (val) => {
      pairIdx = Number(val);
      renderRiddle();
    }
  );
  const pairRow = el('div', 'rl-ctrl-row');
  pairRow.append(el('span', 'rl-ctrl-label', 'RIDDLE PAIR'), pairChoice);

  const nextPairBtn = button(
    'NEXT PAIR',
    () => {
      pairIdx = (pairIdx + 1) % RIDDLE_PAIRS.length;
      renderRiddle();
    },
    ['Next riddle pair', WASM_TAG, 'Advances to the next of the 6 curated real-vs-fake pairs.', 'Try the next pair of causal networks.'],
    'rl-next-pair'
  );
  const shuffleBtn = button(
    'SHUFFLE SIDES',
    () => {
      seed = (seed + 1) >>> 0 || 1;
      guesses = new Map();
      renderRiddle();
    },
    ['Reshuffle left/right sides', WASM_TAG, 'Advances the deterministic splitmix seed inside lab_real.wasm, reshuffling which side holds the real spacetime and clearing current-session guesses.', 'Randomize left and right sides again and start a clean round.'],
    'rl-shuffle'
  );
  const revealBtn = button(
    'REVEAL',
    () => submitPick('reveal'),
    ['Reveal without scoring', WASM_TAG, 'Reveals which side is real, why the fake fails, 4-event pattern counts in lab_real.wasm, and how each model scored without counting a guess.', 'Show the answer without changing your session score.'],
    'rl-reveal'
  );
  const resetScoreBtn = button(
    'RESET SCORE',
    () => {
      guesses = new Map();
      renderRiddle();
    },
    ['Reset session guesses', WASM_TAG, 'Clears your recorded guesses across the 6 riddle pairs.', 'Start your score count back at zero.'],
    'rl-reset-score'
  );
  const actionRow = el('div', 'rl-ctrl-row');
  actionRow.append(el('span', 'rl-ctrl-label', 'CONTROLS'), row(nextPairBtn, shuffleBtn, revealBtn, resetScoreBtn));
  ctrlWrap.append(pairRow, actionRow);

  // Two side-by-side network panes (A and B)
  function makeNetPane(slot) {
    const letter = slot === 0 ? 'A' : 'B';
    const pane = el('div', 'rl-pane');
    pane.id = `rl-pane-${letter.toLowerCase()}`;
    const head = el('div', 'rl-pane-head');
    const title = el('span', 'rl-pane-title', `NETWORK ${letter}`);
    title.id = `rl-title-${letter.toLowerCase()}`;
    const sub = el('span', 'rl-pane-sub', '64-dot sample · click to pick');
    sub.id = `rl-sub-${letter.toLowerCase()}`;
    head.append(title, sub);

    const netSvg = svg('svg', {
      class: 'lk-svg rl-net-svg',
      id: `rl-net-${letter.toLowerCase()}`,
      role: 'img',
      'aria-label': `Candidate causal network ${letter}`,
    });
    tip(
      netSvg,
      `Candidate causal network ${letter}`,
      WASM_TAG,
      '64-dot induced Hasse cover diagram of a 1,024-dot partial order. Arrows point strictly upward from past to future; transitive closure, height, components, small intervals, and all 16 four-event pattern counts are computed live in lab_real.wasm.',
      'One web of dots and arrows with all coordinates erased. Click to guess that this web came from a real spacetime.'
    );
    netSvg.addEventListener('click', () => {
      const p = getPair();
      if (guesses.has(p.pairId)) return;
      const realSide = sideOfReal(pairIdx);
      submitPick(slot === realSide ? 'real' : 'fake');
    });

    const pickBtn = button(
      `PICK NETWORK ${letter}`,
      () => {
        const realSide = sideOfReal(pairIdx);
        submitPick(slot === realSide ? 'real' : 'fake');
      },
      [`Guess Network ${letter} is real`, WASM_TAG, `Submits Network ${letter} as your guess for the real spacetime on this pair and reveals exact 4-event counts and model scores.`, `Guess that Network ${letter} came from a real spacetime.`],
      `rl-pick-${letter.toLowerCase()}`
    );
    const metaTag = el('span', 'rl-pane-sub', '');
    metaTag.id = `rl-meta-${letter.toLowerCase()}`;
    const actions = el('div', 'rl-pick-actions');
    actions.append(pickBtn, metaTag);

    const desc = el('p', 'rl-net-note', '');
    desc.id = `rl-desc-${letter.toLowerCase()}`;
    pane.append(head, netSvg, actions, desc);
    return { pane, title, sub, netSvg, pickBtn, metaTag, desc };
  }

  const paneA = makeNetPane(0);
  const paneB = makeNetPane(1);
  const pairGrid = el('div', 'rl-pair-grid');
  pairGrid.append(paneA.pane, paneB.pane);

  const riddleVerdict = el('div', 'rl-verdict-box');
  riddleVerdict.id = 'rl-riddle-verdict';
  riddleVerdict.setAttribute('role', 'status');

  // Side-by-side 4-event pattern count pane (computed live in lab_real.wasm)
  const patPane = el('div', 'rl-pane');
  const patHead = el('div', 'rl-pane-head');
  const patTitle = el('span', 'rl-pane-title', 'FOUR-EVENT PATTERNS SIDE BY SIDE');
  const patScaleChoice = choice(
    'rl-pscale',
    'Pattern chart scale',
    [
      ['wasm64', '64-DOT SAMPLE (WASM)', ['Exact 64-dot 4-event counts in Wasm', WASM_TAG, 'Counts all 16 induced 4-event sub-orders out of 635,376 quadruples live from the displayed Hasse cover edges inside lab_real.wasm.', 'Exact four-event pattern counts inside the two 64-dot webs shown above.']],
      ['full1024', '1,024-DOT FULL ORDER', ['Full 1,024-dot 4-event shares', EXAM_TAG, 'Exact induced 4-event shares out of 45.6 billion quadruples on the full 1,024-dot networks given to the models, with L1 distance computed in lab_real.wasm.', 'Pattern shares across the full 1,024-dot networks scored by the computer models.']],
    ],
    (val) => {
      patScale = val;
      renderPatternChart();
    }
  );
  patHead.append(patTitle, patScaleChoice);

  const patSvg = svg('svg', {
    class: 'lk-svg rl-pat-svg',
    id: 'rl-pattern-svg',
    role: 'img',
    'aria-label': 'Side-by-side four-event pattern comparison for the two candidate networks',
  });
  tip(
    patSvg,
    'Four-event pattern profile (computed in Wasm)',
    WASM_TAG,
    'Compares seven diagnostic 4-event sub-orders side by side (4-dot chain, 4-dot diamond, 3-step + 1, 1 below 3, 2 below 2, zigzag fence, two separate pairs), computed live in lab_real.wasm.',
    'Shows how often each tiny four-dot shape appears in the two networks. Before reveal, bars stay labeled Network A and Network B.'
  );

  const patLegend = el('ul', 'rl-legend');
  patLegend.id = 'rl-pat-legend';

  const patFacts = kit.facts('rlp', [
    ['chains3', '3-STEP CHAINS (A / B)', WASM_TAG, 'Exact count of 3-event causal chains (x < y < z) in the 64-dot sample, computed live in lab_real.wasm.', 'How many three-step paths exist in each 64-dot web. A two-layer fake has zero.'],
    ['height', 'LONGEST CHAIN (A / B)', WASM_TAG, 'Longest chain height h in the 64-dot sample, computed live in lab_real.wasm.', 'How many steps tall each causal web is from earliest to latest dot.'],
    ['empty', 'EMPTY INTERVALS (A / B)', WASM_TAG, 'Direct cover links N_0 (pairs x < y with zero dots strictly between them) in the 64-dot sample, computed live in lab_real.wasm.', 'Pairs joined directly with no intermediate dot between them.'],
    ['pieces', 'PIECES / COMP. (A / B)', WASM_TAG, 'Number of undirected connected components in the 64-dot sample from lab_real.wasm (Pair 1 bottleneck fake is 1 single piece pinched through universal bridge dots).', 'How many separate pieces each 64-dot sample breaks into.'],
    ['dist', 'PATTERN GAP (L1)', WASM_TAG, 'L1 total difference across all 15 non-trivial 4-event shares on the full 1,024-dot networks, computed live in lab_real.wasm.', 'Overall gap between the two networks’ four-event pattern profiles.'],
    ['pairf2', 'LINKED PAIRS (A / B)', WASM_TAG, 'Share of causally linked pairs f_2 in the 64-dot sample, computed live in lab_real.wasm (the 1,024-dot exam matched linked-pair share across 4D fakes).', 'Fraction of dot pairs connected by cause and effect.'],
  ]);
  const patLockedNote = el(
    'p',
    'rl-note-box',
    'Pick Network A or Network B above (or press Reveal) to unlock exact 4-event pattern counts, chain height, small intervals, and model calls without giving away the answer ahead of time.'
  );
  patLockedNote.id = 'rl-pat-locked';
  const patBody = el('div', 'lk-box');
  patBody.id = 'rl-pat-body';
  patBody.append(patSvg, patLegend, patFacts.box);
  patPane.append(patHead, patLockedNote, patBody);

  // Live session + blind-exam scoreboard
  const scoreWrap = el('div', 'rl-model-strip');
  scoreWrap.id = 'rl-scoreboard';
  function makeScoreBox(id, titleText, tipParts) {
    const box = tip(el('div', 'rl-score-cell'), ...tipParts);
    box.id = `rl-sb-${id}`;
    box.tabIndex = 0;
    const k = el('span', 'rl-score-k', titleText);
    const v = el('span', 'rl-score-v', '-');
    v.id = `rl-sbv-${id}`;
    const s = el('span', 'rl-score-sub', '');
    s.id = `rl-sbs-${id}`;
    const wEl = el('span', 'rl-score-worst', '');
    wEl.id = `rl-sbw-${id}`;
    box.append(k, v, s, wEl);
    return { box, v, s, wEl };
  }
  const sbYou = makeScoreBox('you', 'YOU (THIS SESSION)', [
    'Your session score',
    WASM_TAG,
    'Share of right spacetime picks among the riddle pairs you answered in this session, with exact Wilson 95% bounds from lab_real.wasm.',
    'How many pairs you guessed right so far.',
  ]);
  const sbSimple = makeScoreBox('simple', 'SIMPLE COUNTING', [
    'Simple counting baseline',
    EXAM_TAG,
    'Pre-chosen 35-feature linear baseline: single-order calls on your answered 1,024-dot pairs, plus full 3,100-order blind exam (51.3% balanced right, 56.9% unweighted, worst fake family fooled: 100%).',
    'How well the pre-chosen simple counter did on these pairs and across all 3,100 blind-exam networks.',
  ]);
  const sbMpnn = makeScoreBox('mpnn', 'MESSAGE-PASSING NET', [
    'Message-passing neural network',
    EXAM_TAG,
    'Pure-adjacency message-passing neural network: single-order calls on your answered 1,024-dot pairs, plus full 3,100-order blind exam (61.4% 3-seed balanced right, 66.5% unweighted, worst fake family fooled: 100%).',
    'Reads only the raw web of arrows. Beat simple counting overall, yet still got fooled 100% on the hardest fake families.',
  ]);
  const sbMotif = makeScoreBox('motif', 'PATTERN-COUNTING NET', [
    'Pattern-counting neural network',
    EXAM_TAG,
    'Local-pattern neural network: single-order calls on your answered 1,024-dot pairs, plus full 3,100-order blind exam (59.7% 3-seed balanced right, 65.6% unweighted, worst fake family fooled: 100%).',
    'Neural network fed local pattern counts. Still got fooled 100% on unseen geometric fakes.',
  ]);
  scoreWrap.append(sbYou.box, sbSimple.box, sbMpnn.box, sbMotif.box);

  riddleCard.append(ctrlWrap, pairGrid, riddleVerdict, scoreWrap, patPane);

  /* ---------------------------------------------------------------- Card 3: 2D Four-Event Diamond Curvature Slider */

  const curvCard = card('BEND A 2D SPACETIME DIAMOND · EXACT FOUR-EVENT TEST IN WASM (THEOREM PROVED IN LEAN)', 'is-numerical');

  const curvIntro = el(
    'p',
    'rl-net-note',
    'In 2D, Lean proves that a simple average over four random events equals zero if and only if the light-ray diamond is flat. Drag the curvature slider below to bend the density Omega(u, v) = 1 + c·u·v, or press Reparametrized Flat to make the top corner 4× denser than the bottom while keeping curvature zero.'
  );

  const sliderBar = el('div', 'rl-slider-bar');
  const sliderVal = el('span', 'rl-slider-val', 'c = 1.00');
  sliderVal.id = 'rl-curv-val';
  const sliderInput = el('input', 'rl-slider');
  sliderInput.id = 'rl-curv-slider';
  sliderInput.type = 'range';
  sliderInput.min = '0';
  sliderInput.max = '3';
  sliderInput.step = '0.05';
  sliderInput.value = '1';
  sliderInput.setAttribute('aria-label', '2D diamond curvature parameter c');
  tip(
    sliderInput,
    '2D diamond curvature slider c',
    WASM_TAG,
    'Sets Omega(u, v) = 1 + c * u * v on [0, 1]^2 (c in [0, 3]) and evaluates exact 16x16 Gauss-Legendre integrals for fourEventStat and orderOnlyFourEventStat live in lab_real.wasm.',
    'Slide from 0 (flat) to 3 (curved) and watch both exact four-event numbers lift away from zero.'
  );
  sliderInput.addEventListener('input', () => {
    reparamFlat = false;
    curvC = Number(sliderInput.value);
    renderCurvature();
  });
  const sliderLbl = el('label', 'rl-slider-lbl');
  sliderLbl.append(el('span', 'rl-slider-tag', 'CURVATURE c'), sliderVal, sliderInput);

  const btnFlat = button(
    'FLAT (c = 0)',
    () => {
      reparamFlat = false;
      curvC = 0.0;
      sliderInput.value = '0';
      renderCurvature();
    },
    ['Flat 2D diamond (c = 0)', WASM_TAG, 'Sets Omega(u, v) = 1: zero curvature everywhere, both four-event statistics equal 0.0000 exactly.', 'Jump to a completely flat diamond.'],
    'rl-btn-flat'
  );
  const btnWitness = button(
    'WITNESS (c = 1)',
    () => {
      reparamFlat = false;
      curvC = 1.0;
      sliderInput.value = '1';
      renderCurvature();
    },
    ['Lean curved witness (c = 1)', WASM_TAG, 'Sets Omega(u, v) = 1 + u * v (curvedConformalFactor in Lean): Gauss curvature K = -2 / (1 + u v)^3, strictly positive four-event numbers.', 'Jump to the exact curved example proved non-zero in Lean.'],
    'rl-btn-witness'
  );
  const btnStrong = button(
    'STRONG (c = 3)',
    () => {
      reparamFlat = false;
      curvC = 3.0;
      sliderInput.value = '3';
      renderCurvature();
    },
    ['Strong curvature (c = 3)', WASM_TAG, 'Sets Omega(u, v) = 1 + 3 u v: 4x corner density ratio and strong coupling between left and right light rays.', 'Jump to strong curvature c = 3.'],
    'rl-btn-strong'
  );
  const btnReparam = button(
    'REPARAMETRIZED FLAT (1+u)(1+v)',
    () => {
      reparamFlat = !reparamFlat;
      renderCurvature();
    },
    ['Reparametrized flat control (1+u)(1+v)', WASM_TAG, 'Toggles reparametrizedFlatFactor Omega(u, v) = (1 + u)(1 + v): density varies 4x across the diamond, yet ln Omega separates cleanly so Gauss curvature K = 0 and both four-event numbers stay 0.0000.', 'Uneven density without curvature: proves the test catches true bending, not just crowded corners.'],
    'rl-reparam-btn'
  );
  sliderBar.append(sliderLbl, row(btnFlat, btnWitness, btnStrong, btnReparam));

  const diaPane = el('div', 'rl-pane');
  const diaHead = el('div', 'rl-pane-head');
  const diaTitle = el('span', 'rl-pane-title', '2D CAUSAL DIAMOND DENSITY & RANK GRID');
  const diaSub = el('span', 'rl-pane-sub', WASM_TAG);
  diaHead.append(diaTitle, diaSub);
  const diamondSvg = svg('svg', {
    class: 'lk-svg rl-diamond-svg',
    id: 'rl-diamond-svg',
    role: 'img',
    'aria-label': '2D causal diamond colored by volume density with equal-probability light-ray grid lines',
  });
  tip(
    diamondSvg,
    '2D causal diamond density and light-ray rank grid',
    WASM_TAG,
    '8x8 volume-density cells evaluated by diamond_density(u, v, c, mode) in lab_real.wasm, overlaid with marginal quantile lines from diamond_inv_marginal. Past corner sits at bottom, future corner at top.',
    'Brighter cells hold more events. On reparametrized flat, the top corner is 4x brighter yet the two light-ray axes stay completely independent.'
  );
  const diaNote = el('p', 'rl-note-box', '');
  diaNote.id = 'rl-dia-note';
  diaPane.append(diaHead, diamondSvg, diaNote);

  const statPane = el('div', 'rl-pane');
  const statHead = el('div', 'rl-pane-head');
  statHead.append(
    el('span', 'rl-pane-title', 'EXACT FOUR-EVENT NUMBERS VS CURVATURE c'),
    el('span', 'rl-pane-sub', '16-PT QUADRATURE IN WASM')
  );
  const statSvg = svg('svg', {
    class: 'lk-svg rl-stat-svg',
    id: 'rl-stat-svg',
    role: 'img',
    'aria-label': 'Order-only and directed four-event flatness statistics versus curvature parameter c',
  });
  tip(
    statSvg,
    'Order-only and directed four-event statistics vs c',
    WASM_TAG,
    'Evaluates exact 16x16 Gauss-Legendre integrals of orderOnlyFourEventStat (cyan solid) and fourEventStat (green dashed) inside lab_real.wasm across c in [0, 3]. Both equal zero iff the 2D diamond is flat.',
    'Watch both exact four-event numbers sit at 0.0000 when flat or reparametrized flat, and climb smoothly as curvature increases.'
  );
  const statLegend = el('ul', 'rl-legend');
  for (const [cls, text] of [
    ['is-neon', 'order-only 4-event (arrows only)'],
    ['is-dash-pure', 'directed 4-event (left/right rays)'],
  ]) {
    const li = el('li');
    li.append(el('span', `rl-swatch ${cls}`), el('span', '', text));
    statLegend.append(li);
  }
  const diaFacts = kit.facts('rld', [
    ['oo', 'ORDER-ONLY 4-EVENT', WASM_TAG, 'Exact orderOnlyFourEventStat computed in lab_real.wasm via the Bernoulli sum-of-squares integral proved in FourEventOrderOnlyTest.lean. Equals 0 iff flat.', 'Uses only which pairs are causally linked. Zero if and only if the diamond is flat.'],
    ['dir', 'DIRECTED 4-EVENT', WASM_TAG, 'Exact fourEventStat(rankLaw) computed in lab_real.wasm via the copula L2 integral proved in FourEventDiamondTest.lean. Equals 0 iff flat.', 'Uses left and right light-ray directions. Zero if and only if the diamond is flat.'],
    ['gauss', 'GAUSS CURVATURE (MID)', WASM_TAG, 'Conformal Gauss curvature K(1/2, 1/2) = -(2/Omega) d_u d_v ln Omega evaluated in lab_real.wasm. Zero everywhere on both flat and reparametrized flat.', 'True intrinsic bending at the center of the diamond.'],
    ['ratio', 'CORNER DENSITY RATIO', WASM_TAG, 'Ratio Omega(1, 1) / Omega(0, 0): 1.00x when flat, 2.00x at c = 1, 4.00x at c = 3, and 4.00x on reparametrized flat (1+u)(1+v).', 'How much denser the future corner is than the past corner. Crowded corners alone do not mean curvature.'],
    ['six', 'SIX-PATTERN EXCESS', WASM_TAG, 'Excess of the six-pattern sum above 11/24: (3/16)*orderOnly + (3/8)*tau^2, computed in lab_real.wasm from the Crudele-Dukes-Noel corollary proved in Lean.', 'How far the six-pattern sum rises above its exact flat minimum of 11/24.'],
    ['status', 'CURVATURE VERDICT', WASM_TAG, 'Exact flatness verdict for the selected 2D conformal factor.', 'Whether the 2D diamond is truly bent or flat.'],
  ]);
  statPane.append(statHead, statSvg, statLegend, diaFacts.box);

  const curvStage = el('div', 'rl-stage');
  curvStage.append(diaPane, statPane);
  curvCard.append(curvIntro, sliderBar, curvStage);

  /* ---------------------------------------------------------------- Card 4: Honest Blind-Exam Scoreboard */

  const examCard = card('FIVE BLIND-EXAM TESTS · COMPUTED IN A SINGLE BLIND EXAM (NOT PROVED)', 'is-numerical');
  const examLead = el(
    'p',
    'rl-net-note',
    'Every model, baseline, and threshold was frozen before opening the blind exam once (zero retuning afterwards). Hover any row for full confidence intervals and technical details.'
  );

  const fiveTable = el('table', 'rl-exam-table');
  const ftHead = el('thead');
  const ftHr = el('tr');
  for (const h of ['Blind-Exam Test', 'Result', 'Simple Counting', 'Neural Networks', 'What Happened']) {
    const th = el('th', '', h);
    th.scope = 'col';
    ftHr.append(th);
  }
  ftHead.append(ftHr);
  const ftBody = el('tbody');
  for (const rowItem of FIVE_TESTS) {
    const tr = tip(el('tr'), rowItem.test, EXAM_TAG, rowItem.tech, rowItem.plain);
    tr.tabIndex = 0;
    const th = el('th', '', rowItem.test);
    th.scope = 'row';
    const tdV = el('td');
    tdV.dataset.col = 'Result';
    tdV.append(el('span', `rl-pill ${rowItem.verdict === 'PASS' ? 'is-pass' : 'is-fail'}`, rowItem.verdict));
    const tdS = el('td', 'is-num', rowItem.simple);
    tdS.dataset.col = 'Simple Counting';
    const tdN = el('td', 'is-num', rowItem.neural);
    tdN.dataset.col = 'Neural Networks';
    const tdL = el('td', '', rowItem.lesson);
    tdL.dataset.col = 'What Happened';
    tr.append(th, tdV, tdS, tdN, tdL);
    ftBody.append(tr);
  }
  fiveTable.append(ftHead, ftBody);

  const recTitle = el('h4', 'rl-pane-title', 'SPACETIME RECOGNITION BREAKDOWN (3,100 UNSEEN ORDERS · WORST FAKE BESIDE EVERY SCORE)');
  const recTable = el('table', 'rl-exam-table');
  const rtHead = el('thead');
  const rtHr = el('tr');
  for (const h of ['Model / Rule', 'Group', 'Balanced Right', 'Unweighted Right', 'Worst Fake Fooled', 'Adversarial Fooled', 'Status']) {
    const th = el('th', '', h);
    th.scope = 'col';
    rtHr.append(th);
  }
  rtHead.append(rtHr);
  const rtBody = el('tbody');
  for (const m of EXAM_RECOGNITION) {
    const tr = tip(el('tr'), m.label, EXAM_TAG, m.tech, m.plain);
    tr.tabIndex = 0;
    const th = el('th', '', m.label);
    th.scope = 'row';
    const tdG = el('td', '', m.group);
    tdG.dataset.col = 'Group';
    const tdB = el('td', 'is-num', pct(m.balRight));
    tdB.dataset.col = 'Balanced Right';
    const tdU = el('td', 'is-num', pct(m.unwRight));
    tdU.dataset.col = 'Unweighted Right';
    const tdW = el('td', 'is-bad', `${pct(m.worstFakeFpr, 0)} (${m.worstFakePlain})`);
    tdW.dataset.col = 'Worst Fake Fooled';
    const tdA = el('td', m.advFooledPct !== null ? 'is-bad' : 'is-num', m.advFooledPct !== null ? `${m.advFooledPct.toFixed(1)}%` : 'not targeted');
    tdA.dataset.col = 'Adversarial Fooled';
    const tdS = el('td');
    tdS.dataset.col = 'Status';
    tdS.append(el('span', `rl-pill ${m.verdict === 'FAIL' ? 'is-fail' : 'is-ref'}`, m.verdict));
    tr.append(th, tdG, tdB, tdU, tdW, tdA, tdS);
    rtBody.append(tr);
  }
  recTable.append(rtHead, rtBody);

  const recInsightNote = el('p', 'rl-note-box');
  recInsightNote.id = 'rl-rec-insight';
  recInsightNote.append(
    el('strong', '', 'Key nuances: '),
    'the small-pattern rule seen after opening the exam caught all seven non-round-cone fake families (0% fooled) where every neural network failed, yet also rejected six genuine 4D and 5D spacetime families (tilted boxes and sphere products) every time. Leaving clustered points out barely changes blind-exam error (simple counting 48.0%, message passing 37.3%, pattern network 39.4%), so every neural model still fails.'
  );

  const scopeNote = el('p', 'rl-note-box');
  scopeNote.append(
    el('strong', '', 'Prerequisite check scope: '),
    'with jointly shuffled labels, the coin-flip control finds labels that leak through the pipeline or orders that appear in both halves. It does not find traces a generator leaves in its orders. Only independent twin generators test that, and only for the three families that have twins (4D flat cone, 4D curved cone, 3-layer order).'
  );
  examCard.append(examLead, fiveTable, recTitle, recTable, recInsightNote, scopeNote);

  /* ---------------------------------------------------------------- Collapsed Lean Theorems (ONLY green proof panel) */

  const details = el('details', 'rl-details');
  details.id = 'rl-theorems';
  const summary = tip(
    el('summary', 'rl-summary', 'FOUR PROVED LEAN THEOREMS, SOURCES & PAPERS (E0)'),
    'Four Lean theorems and primary papers',
    'PROVED IN LEAN (E0)',
    'Expands all four landed Lean 4 theorem statements (FourEventDiamondTest, FourEventOrderOnlyTest, MyrheimMeyer4DSprinkling, SingleOrderSpacetimeIdentification) with clickable source links and opened papers.',
    'Open to read the exact proved Lean statements, their hypotheses and limits, and open the Lean source files.'
  );
  const proofPanel = kit.proved(
    'Only these four landed Lean 4 files (all grade E0, 3 standard axioms [propext, Classical.choice, Quot.sound]) carry a formal proof. Every riddle pair, neural score, blind-exam table, and Wasm quadrature on this page is computed, not proved.',
    THEOREMS,
    kit.sources(
      [
        ['2D DIRECTED 4-EVENT TEST', MOD_4D_DIR, 'fourEventStat_conformal_rect_zero_iff_product_and_flat: directed 2D four-event flatness characterization with Hoeffding bounds.', 'Open the Lean file proving the directed 2D four-event flatness test.'],
        ['2D ORDER-ONLY 4-EVENT TEST', MOD_4D_ORD, 'orderOnly_conformal_rect_zero_iff_product_and_zero_gauss_curvature: order-only 2D four-event flatness test and 6-pattern corollary.', 'Open the Lean file proving the order-only 2D four-event curvature test.'],
        ['4D PAIR-COUNT DIMENSION', MOD_MM4, 'ae_dimension_consistency_4D: uniform dots in a 4D Minkowski diamond converge to 1/10 linked pairs.', 'Open the Lean file proving the 4D Myrheim-Meyer pair-count limit.'],
        ['SINGLE-ORDER IDENTIFICATION', MOD_ID, 'singleOrder_identifies_finite_conformallyFlat_family: one large random order identifies finitely many conformally flat 4D worlds at known density.', 'Open the Lean file proving finite-family single-order spacetime identification.'],
      ],
      [
        ['BOMBELLI ET AL. 1987', 'https://doi.org/10.1103/PhysRevLett.59.521', 'L. Bombelli, J. Lee, D. Meyer, and R. D. Sorkin, Space-time as a causal set, Phys. Rev. Lett. 59, 521-524 (1987).', 'Introduces causal sets as discrete Lorentzian spacetimes.'],
        ['MALAMENT 1977', 'https://doi.org/10.1063/1.523436', 'D. B. Malament, The class of continuous timelike curves determines the topology of spacetime, J. Math. Phys. 18, 1399-1404 (1977).', 'Causal structure determines conformal geometry in Lorentzian spacetimes.'],
        ['MEYER 1988', 'https://dspace.mit.edu/handle/1721.1/14328', 'D. A. Meyer, The Dimension of Causal Sets, MIT PhD thesis (1988).', 'Develops the ordering-fraction dimension estimator used as baseline.'],
        ['YANAGIMOTO 1970', 'https://doi.org/10.1007/BF02506323', 'T. Yanagimoto, On measures of association and a related problem, Ann. Inst. Stat. Math. 22, 57-63 (1970).', 'Four-point dependence measure underlying the directed 2D test.'],
        ['BERGSMA & DASSIOS 2014', 'https://doi.org/10.3150/13-BEJ514', 'W. Bergsma and A. Dassios, A consistent test of independence based on a sign covariance related to Kendall’s tau, Bernoulli 20, 1006-1028 (2014).', 'Sign-covariance four-point independence test.'],
        ['CHAN ET AL. 2020', 'https://doi.org/10.1002/rsa.20956', 'T. F. N. Chan, D. Král’, J. A. Noel, Y. Pehova, M. Sharifzadeh, and J. Volec, Characterization of quasirandom permutations by a pattern sum, Random Struct. Algor. 57, 920-939 (2020).', 'Order-only four-point pattern sum characterizing quasirandomness.'],
        ['CRUDELE, DUKES & NOEL 2024', 'https://arxiv.org/abs/2303.04776', 'G. Crudele, P. Dukes, and J. A. Noel, Six Permutation Patterns Force Quasirandomness (2024).', 'Six-pattern sum bounding departure from flat independence.'],
      ],
      onOpenSource
    )
  );
  const detailsBody = el('div', 'rl-details-body');
  detailsBody.append(proofPanel);
  details.append(summary, detailsBody);

  const computedCard = kit.list('COMPUTED IN WASM & BLIND EXAM (NOT PROVED) · CREDITS', 'is-numerical', [
    `Every recognition, curvature, dimension, and adversarial score on this page comes from a single frozen blind exam (${whole(REAL_META.n_exam_recognition)} unseen recognition orders, ${whole(REAL_META.n_exam_curvature)} twin curvature orders, ${whole(REAL_META.n_exam_dimension)} unseen-shape dimension orders, and ${whole(REAL_META.n_adversarial_evals)} adversarial evaluations; freeze digest ${REAL_META.freeze_sha256.slice(0, 12)}). Kernel authority is 0: computed, not proved.`,
    'In your browser, lab_real.wasm runs exact 64-dot transitive closure, connected components, longest chains, small intervals, all 16 induced 4-event pattern counts, 16-point Gauss-Legendre 2D curvature quadrature, Wilson 95% confidence bounds, and deterministic side flips. No Lean proof covers this Wasm code.',
    'Credits: causal sets by Bombelli, Lee, Meyer & Sorkin (1987); conformal causal geometry by Malament (1977); dimension estimator by Myrheim (1978) & Meyer (1988); four-point independence and pattern tests by Yanagimoto (1970), Král’ & Pikhurko (2013), Bergsma & Dassios (2014, 2026), Chan et al. (2020), and Crudele, Dukes & Noel (2024).',
  ]);
  const limitsCard = kit.list('NOT COVERED & LIMITS', '', [
    'Here a "fake" means an order that is not an even sprinkling of one region without holes, with round light cones. A trained model is evidence, never a proof: every recognition model hit 100% false-positive rate on its hardest unseen fake family and broke under adversarial fake search.',
    'We first counted orders split into two separate pieces as fakes; that was wrong (two far-apart regions of one flat spacetime produce the same order), and the reported scores leave them out.',
    'The two exact four-event Lean theorems cover 2D light-ray rectangles with smooth positive volume density; they do not extend automatically to 3+1D curvature, arbitrary boundary shapes, or unlabelled causal sets without random-count error bars.',
    'The Causal Set Hauptvermutung (whether one causal order fixes an arbitrary spacetime up to near-isometry) remains open; the landed identification theorem covers finite known lists of conformally flat 4D worlds at known density.',
    'Failed runs stay visible: an earlier adversarial calibration attempt reached 8/10 (80%) and stopped before relocating two three-layer calibration targets to feasible density (10/10); all five tested models then failed adversarial survival across the three remaining fake families, and every neural model missed compact-sphere products in dimension estimation.',
  ]);

  const root = el('div', 'lk-root rl-root');
  root.append(introCard, riddleCard, curvCard, examCard, details, kit.pair(computedCard, limitsCard));
  container.replaceChildren(root);

  /* ---------------------------------------------------------------- Riddle logic & rendering */

  function submitPick(pick) {
    const pair = getPair();
    if (guesses.has(pair.pairId)) return;
    guesses.set(pair.pairId, { pick, sideReal: sideOfReal(pairIdx) });
    renderRiddle();
  }

  function drawNetworkSvg(targetSvg, net, wStats, revealed, isRealSide, slotLabel) {
    const width = targetSvg.clientWidth;
    const height = targetSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(targetSvg, { viewBox: `0 0 ${width} ${height}` });

    const padX = 20;
    const padTop = 24;
    const padBot = 24;
    const plotW = Math.max(20, width - padX * 2);
    const plotH = Math.max(20, height - padTop - padBot);
    const px = (x) => padX + x * plotW;
    const py = (y) => padTop + (1 - y) * plotH;

    const parts = [];
    const dense = net.edges.length / 2 > 190;
    const edgeCls = `${dense ? 'rl-edge is-dense' : 'rl-edge'}${revealed ? (isRealSide ? ' is-real' : ' is-fake') : ''}`;
    const xy = net.xy;
    for (let e = 0; e < net.edges.length; e += 2) {
      const u = net.edges[e];
      const v = net.edges[e + 1];
      parts.push(
        svg('line', {
          class: edgeCls,
          x1: f1(px(xy[2 * u])),
          y1: f1(py(xy[2 * u + 1])),
          x2: f1(px(xy[2 * v])),
          y2: f1(py(xy[2 * v + 1])),
        })
      );
    }

    let maxDeg = 1;
    for (let i = 0; i < net.nSub; i += 1) {
      const d = wStats.inDeg[i] + wStats.outDeg[i];
      if (d > maxDeg) maxDeg = d;
    }
    for (let i = 0; i < net.nSub; i += 1) {
      const deg = wStats.inDeg[i] + wStats.outDeg[i];
      const r = 1.9 + (deg / maxDeg) * 2.1;
      let cls = 'rl-dot';
      if (revealed) cls = isRealSide ? 'rl-dot is-real' : 'rl-dot is-fake';
      else if (deg === 0) cls = 'rl-dot is-iso';
      else if (deg > maxDeg * 0.65) cls = 'rl-dot is-hub';
      parts.push(
        svg('circle', {
          class: cls,
          cx: f1(px(xy[2 * i])),
          cy: f1(py(xy[2 * i + 1])),
          r: r.toFixed(1),
        })
      );
    }

    const narrow = width < 360;
    const topLeft = narrow ? `${slotLabel} (64)` : `${slotLabel} · 64-dot sample`;
    const topRight = revealed
      ? narrow ? `↑ ${net.edges.length / 2} links` : `future ↑ · ${net.edges.length / 2} links`
      : 'future ↑';
    parts.push(
      svg('text', { class: 'rl-lbl-hi rl-lbl-bg', x: 8, y: 15, 'text-anchor': 'start' }, topLeft),
      svg('text', { class: 'rl-lbl-dim rl-lbl-bg', x: width - 8, y: 15, 'text-anchor': 'end' }, topRight)
    );
    if (revealed) {
      const bLbl = isRealSide ? 'REAL SPACETIME' : 'FAKE ORDER';
      parts.push(
        svg('text', { class: `${isRealSide ? 'rl-lbl-pure' : 'rl-lbl-bad'} rl-lbl-bg`, x: 8, y: height - 7, 'text-anchor': 'start' }, bLbl),
        svg('text', { class: 'rl-lbl-dim rl-lbl-bg', x: width - 8, y: height - 7, 'text-anchor': 'end' }, `pairs ${pct(net.f2Full)}`)
      );
    } else {
      parts.push(
        svg('text', { class: 'rl-lbl-neon rl-lbl-bg', x: 8, y: height - 7, 'text-anchor': 'start' }, 'order only · pick real')
      );
    }

    targetSvg.classList.toggle('is-locked', revealed);
    targetSvg.replaceChildren(...parts);
  }

  function renderPatternChart() {
    ensurePairWasm();
    const pair = getPair();
    const realSide = sideOfReal(pairIdx);
    const rec = guesses.get(pair.pairId);
    const revealed = Boolean(rec);
    patScaleChoice.show(patScale);

    patLockedNote.hidden = revealed;
    patBody.hidden = !revealed;
    patScaleChoice.hidden = !revealed;
    if (!revealed) return;

    const netA = realSide === 0 ? pair.real : pair.fake;
    const netB = realSide === 1 ? pair.real : pair.fake;
    const stA = realSide === 0 ? wasmReal : wasmFake;
    const stB = realSide === 1 ? wasmReal : wasmFake;

    // Populate live Wasm facts
    put(patFacts.values.chains3, `${whole(stA.c3)} / ${whole(stB.c3)}`);
    put(patFacts.values.height, `${stA.height} / ${stB.height}`);
    put(patFacts.values.empty, `${whole(stA.intervals[0])} / ${whole(stB.intervals[0])}`);
    put(patFacts.values.pieces, `${stA.nComp} / ${stB.nComp}`);
    put(patFacts.values.pairf2, `${pct(stA.f2)} / ${pct(stB.f2)}`);

    const ha = new Float64Array(w.memory.buffer, w.hist_a_ptr(), 15);
    const hb = new Float64Array(w.memory.buffer, w.hist_b_ptr(), 15);
    ha.set(netA.p4Full);
    hb.set(netB.p4Full);
    const l1 = w.pattern_l1_distance(15);
    put(patFacts.values.dist, l1.toFixed(3));

    // Legend
    patLegend.textContent = '';
    const legA = realSide === 0 ? 'Network A (real)' : 'Network A (fake)';
    const legB = realSide === 1 ? 'Network B (real)' : 'Network B (fake)';
    const clsA = realSide === 0 ? 'is-pure' : 'is-warn';
    const clsB = realSide === 1 ? 'is-pure' : 'is-warn';
    for (const [c, lbl] of [[clsA, legA], [clsB, legB]]) {
      const li = el('li');
      li.append(el('span', `rl-swatch ${c}`), el('span', '', lbl));
      patLegend.append(li);
    }

    const width = patSvg.clientWidth;
    const height = patSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(patSvg, { viewBox: `0 0 ${width} ${height}` });

    const rows = PATTERN_HIGHLIGHTS.map((sp) => {
      const valA = patScale === 'wasm64' ? stA.p4[sp.idx] : netA.p4Full[sp.idx - 1] * 100;
      const valB = patScale === 'wasm64' ? stB.p4[sp.idx] : netB.p4Full[sp.idx - 1] * 100;
      return { sp, valA, valB };
    });
    const fmtVal = (v) => (patScale === 'wasm64' ? whole(v) : v >= 1 ? `${v.toFixed(1)}%` : `${v.toFixed(2)}%`);
    const maxValChars = Math.max(6, ...rows.map((r) => `${fmtVal(r.valA)} / ${fmtVal(r.valB)}`.length));

    // Dedicated left label column + dedicated right numeric column sized to longest value string => ZERO clipping & ZERO bar collision!
    const left = width < 420 ? 78 : 96;
    const rightCol = Math.max(width < 420 ? 116 : 134, Math.ceil(maxValChars * 8.0) + 12);
    const plotRight = Math.max(left + 32, width - rightCol - 6);
    const top = 22;
    const bottom = height - 14;
    const plotW = Math.max(24, plotRight - left);
    const plotH = Math.max(24, bottom - top);

    const maxV = Math.max(1e-6, ...rows.flatMap((r) => [r.valA, r.valB]));
    const rowH = plotH / rows.length;
    const barH = Math.max(4, Math.min(9, (rowH - 8) / 2));

    const parts = [
      svg('text', { class: 'rl-lbl-dim', x: left, y: 13, 'text-anchor': 'start' }, patScale === 'wasm64' ? 'count in 64 dots (Wasm)' : '1,024-dot share (%)'),
      svg('text', { class: 'rl-lbl-dim', x: width - 6, y: 13, 'text-anchor': 'end' }, 'A / B'),
    ];
    for (const f of [0, 0.5, 1]) {
      const gx = left + f * plotW;
      parts.push(svg('line', { class: f === 0 ? 'lk-axis' : 'rl-grid', x1: f1(gx), x2: f1(gx), y1: top, y2: bottom }));
    }

    const barClsA = realSide === 0 ? 'rl-bar-real' : 'rl-bar-fake';
    const barClsB = realSide === 1 ? 'rl-bar-real' : 'rl-bar-fake';
    rows.forEach((r, i) => {
      const y0 = top + i * rowH + 3;
      const wA = (r.valA / maxV) * plotW;
      const wB = (r.valB / maxV) * plotW;
      parts.push(
        svg('text', { class: 'rl-lbl-hi', x: left - 7, y: f1(y0 + barH + 2), 'text-anchor': 'end' }, r.sp.short),
        svg('rect', { class: barClsA, x: left, y: f1(y0), width: f1(Math.max(1, wA)), height: f1(barH) }),
        svg('rect', { class: barClsB, x: left, y: f1(y0 + barH + 2), width: f1(Math.max(1, wB)), height: f1(barH) }),
        svg('text', { class: 'rl-lbl-dim', x: width - 6, y: f1(y0 + barH + 2), 'text-anchor': 'end' }, `${fmtVal(r.valA)} / ${fmtVal(r.valB)}`)
      );
    });

    patSvg.replaceChildren(...parts);
  }

  function renderScoreboard() {
    let userRight = 0;
    let userAnswered = 0;
    let simpleRight = 0;
    let mpnnRight = 0;
    let motifRight = 0;
    let pairCalls = 0;

    for (const [pid, rec] of guesses.entries()) {
      const p = RIDDLE_PAIRS.find((x) => x.pairId === pid);
      if (!p) continue;
      if (rec.pick === 'real' || rec.pick === 'fake') {
        userAnswered += 1;
        if (rec.pick === 'real') userRight += 1;
      }
      // Single-order model calls on the 2 full 1,024-dot orders in this pair (real >= 0.50 AND fake < 0.50)
      pairCalls += 2;
      if (p.real.probs.simple >= 0.5) simpleRight += 1;
      if (p.fake.probs.simple < 0.5) simpleRight += 1;
      if (p.real.probs.mpnn >= 0.5) mpnnRight += 1;
      if (p.fake.probs.mpnn < 0.5) mpnnRight += 1;
      if (p.real.probs.motif >= 0.5) motifRight += 1;
      if (p.fake.probs.motif < 0.5) motifRight += 1;
    }

    if (userAnswered === 0) {
      put(sbYou.v, '0 / 0');
      sbYou.v.className = 'rl-score-v';
      put(sbYou.s, 'Pick Network A or B above to start your score.');
      put(sbYou.wEl, '');
    } else {
      const share = userRight / userAnswered;
      const wLo = w.wilson_lo(userRight, userAnswered);
      const wHi = w.wilson_hi(userRight, userAnswered);
      put(sbYou.v, `${userRight} / ${userAnswered} (${pct(share, 0)})`);
      sbYou.v.className = `rl-score-v ${share >= 0.65 ? 'is-good' : share >= 0.5 ? 'is-warn' : 'is-bad'}`;
      put(sbYou.s, `Forced choice across ${userAnswered} pair${userAnswered === 1 ? '' : 's'} (95% band ${pct(wLo, 0)}-${pct(wHi, 0)}).`);
      put(sbYou.wEl, '');
    }

    const pairLine = (right, total) => (total ? `Shown pairs: ${right}/${total} (${pct(right / total, 0)}) · ` : '');
    put(sbSimple.v, '51.3% exam');
    sbSimple.v.className = 'rl-score-v is-warn';
    put(sbSimple.s, `${pairLine(simpleRight, pairCalls)}Blind exam (3,100 orders): 51.3% balanced right.`);
    put(sbSimple.wEl, 'Worst fake family fooled: 100%');

    put(sbMpnn.v, '61.4% exam');
    sbMpnn.v.className = 'rl-score-v is-warn';
    put(sbMpnn.s, `${pairLine(mpnnRight, pairCalls)}Blind exam (3,100 orders): 61.4% balanced right.`);
    put(sbMpnn.wEl, 'Worst fake family fooled: 100%');

    put(sbMotif.v, '59.7% exam');
    sbMotif.v.className = 'rl-score-v is-warn';
    put(sbMotif.s, `${pairLine(motifRight, pairCalls)}Blind exam (3,100 orders): 59.7% balanced right.`);
    put(sbMotif.wEl, 'Worst fake family fooled: 100%');
  }

  function renderRiddle() {
    ensurePairWasm();
    const pair = getPair();
    const realSide = sideOfReal(pairIdx);
    const rec = guesses.get(pair.pairId);
    const revealed = Boolean(rec);
    pairChoice.show(String(pairIdx));

    const slots = [
      { ui: paneA, slot: 0, letter: 'A', isReal: realSide === 0, net: realSide === 0 ? pair.real : pair.fake, st: realSide === 0 ? wasmReal : wasmFake },
      { ui: paneB, slot: 1, letter: 'B', isReal: realSide === 1, net: realSide === 1 ? pair.real : pair.fake, st: realSide === 1 ? wasmReal : wasmFake },
    ];

    for (const s of slots) {
      const { ui, isReal, net, st, letter } = s;
      ui.pane.classList.toggle('is-real', revealed && isReal);
      ui.pane.classList.toggle('is-fake', revealed && !isReal);
      const pickedThis = revealed && ((rec.pick === 'real' && isReal) || (rec.pick === 'fake' && !isReal));
      ui.pane.classList.toggle('is-picked', pickedThis);
      ui.pickBtn.disabled = revealed;
      kit.press(ui.pickBtn, pickedThis);

      if (revealed) {
        put(ui.title, `${isReal ? 'REAL SPACETIME' : 'FAKE ORDER'} · NETWORK ${letter}`);
        put(ui.sub, net.title);
        const mp = net.probs;
        const callTag = (p) => `${pct(p, 0)} real`;
        put(ui.metaTag, `1,024-dot calls: simple ${callTag(mp.simple)} · message net ${callTag(mp.mpnn)} · pattern net ${callTag(mp.motif)}`);
        ui.desc.textContent = '';
        ui.desc.append(el('strong', '', isReal ? 'Real spacetime: ' : 'Why fake: '), net.why);
      } else {
        put(ui.title, `NETWORK ${letter}`);
        put(ui.sub, '64-dot sample · click to pick');
        put(ui.metaTag, 'Pick A or B to reveal');
        put(ui.desc, 'Pick whichever web came from a real spacetime. Coordinates, chain height, 4-event counts, and model scores stay hidden until you choose or press Reveal.');
      }
      drawNetworkSvg(ui.netSvg, net, st, revealed, isReal, `Network ${letter}`);
    }

    revealBtn.disabled = revealed;

    // Riddle verdict banner
    riddleVerdict.textContent = '';
    riddleVerdict.className = 'rl-verdict-box';
    if (!revealed) {
      riddleVerdict.append(
        el('strong', '', `Pair ${pair.pairId} of ${RIDDLE_PAIRS.length}: `),
        'one network came from a real spacetime and one from a fake rule. Click Network A or Network B above to guess.'
      );
    } else {
      const realLetter = realSide === 0 ? 'A' : 'B';
      const fakeLetter = realSide === 0 ? 'B' : 'A';
      if (rec.pick === 'real') {
        riddleVerdict.classList.add('is-right');
        riddleVerdict.append(el('strong', '', `You guessed right (Network ${realLetter} is real). `));
      } else if (rec.pick === 'fake') {
        riddleVerdict.classList.add('is-wrong');
        riddleVerdict.append(el('strong', '', `Fooled by the fake (Network ${fakeLetter} is fake; Network ${realLetter} is real). `));
      } else {
        riddleVerdict.classList.add('is-revealed');
        riddleVerdict.append(el('strong', '', `Revealed: Network ${realLetter} is real, Network ${fakeLetter} is fake. `));
      }
      const fp = pair.fake.probs;
      const fooledNames = [];
      if (fp.simple >= 0.5) fooledNames.push(`simple counting (${pct(fp.simple, 0)})`);
      if (fp.mpnn >= 0.5) fooledNames.push(`message passing (${pct(fp.mpnn, 0)})`);
      if (fp.motif >= 0.5) fooledNames.push(`pattern net (${pct(fp.motif, 0)})`);
      const modelLine = fooledNames.length
        ? ` On the full 1,024-dot fake, fooled models: ${fooledNames.join(', ')}.`
        : ' On the full 1,024-dot fake, all three model families caught it.';
      riddleVerdict.append(`${pair.takeaway}${modelLine}`);
    }

    renderScoreboard();
    renderPatternChart();
  }

  /* ---------------------------------------------------------------- Card 3: 2D Curvature rendering */

  function renderCurvature() {
    const mode = reparamFlat ? 1 : 0;
    const cEff = reparamFlat ? 0.0 : curvC;
    w.eval_diamond_2d(curvC, mode);

    const oo = w.diamond_order_only_stat();
    const dir = w.diamond_four_event_stat();
    const kMid = w.diamond_gauss_curvature(0.5, 0.5, curvC, mode);
    const six = w.diamond_six_pattern_excess();
    const dens00 = w.diamond_density(0, 0, curvC, mode);
    const dens11 = w.diamond_density(1, 1, curvC, mode);
    const ratio = dens00 > 0 ? dens11 / dens00 : 1;

    put(sliderVal, reparamFlat ? 'reparam flat' : `c = ${curvC.toFixed(2)}`);
    kit.press(btnFlat, !reparamFlat && curvC === 0);
    kit.press(btnWitness, !reparamFlat && Math.abs(curvC - 1) < 1e-6);
    kit.press(btnStrong, !reparamFlat && Math.abs(curvC - 3) < 1e-6);
    kit.press(btnReparam, reparamFlat);

    put(diaFacts.values.oo, fmtStat1e4(oo));
    put(diaFacts.values.dir, fmtStat1e4(dir));
    put(diaFacts.values.gauss, Math.abs(kMid) < 1e-12 ? '0.0000' : kMid.toFixed(4));
    put(diaFacts.values.ratio, `${ratio.toFixed(2)}×`);
    put(diaFacts.values.six, fmtStat1e4(six));
    if (reparamFlat) {
      put(diaFacts.values.status, 'REPARAMETRIZED FLAT · ZERO');
      diaFacts.values.status.className = 'is-good';
      diaFacts.values.oo.className = 'is-good';
      diaFacts.values.dir.className = 'is-good';
      diaNote.textContent = '';
      diaNote.append(
        el('strong', '', 'Control test: '),
        'Omega(u, v) = (1 + u)(1 + v) makes the future corner 4× denser than the past corner, yet factors into u alone times v alone. Gauss curvature is 0 everywhere and both four-event numbers stay 0.0000.'
      );
    } else if (curvC === 0) {
      put(diaFacts.values.status, 'FLAT · ZERO EVERYWHERE');
      diaFacts.values.status.className = 'is-good';
      diaFacts.values.oo.className = 'is-good';
      diaFacts.values.dir.className = 'is-good';
      diaNote.textContent = '';
      diaNote.append(
        el('strong', '', 'Flat 2D diamond: '),
        'uniform density Omega = 1 has zero curvature everywhere, so both four-event averages vanish identically (0.0000).'
      );
    } else {
      put(diaFacts.values.status, 'CURVED · NON-ZERO');
      diaFacts.values.status.className = 'is-live';
      diaFacts.values.oo.className = 'is-live';
      diaFacts.values.dir.className = 'is-live';
      diaNote.textContent = '';
      diaNote.append(
        el('strong', '', `Curved diamond (c = ${cEff.toFixed(2)}): `),
        'Omega(u, v) = 1 + c·u·v couples left and right light rays so it cannot factor into f(u)·g(v). Lean proves both four-event numbers must stay strictly above zero.'
      );
    }

    drawDiamondSvg(mode);
    drawStatCurveSvg(mode);
  }

  function drawDiamondSvg(mode) {
    const width = diamondSvg.clientWidth;
    const height = diamondSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(diamondSvg, { viewBox: `0 0 ${width} ${height}` });

    const narrowD = width < 360;
    const cx = width / 2;
    const cy = height / 2 + (narrowD ? 5 : 3);
    const half = Math.min(width * (narrowD ? 0.39 : 0.42), height * (narrowD ? 0.36 : 0.39));
    // Map (u, v) in [0, 1]^2 to rotated 45-deg causal diamond (past at bottom, future at top)
    const pt = (u, v) => [cx + (u - v) * half, cy + (1 - u - v) * half];

    const gridN = 8;
    const dMin = w.diamond_density(0, 0, curvC, mode);
    const dMax = w.diamond_density(1, 1, curvC, mode);
    const span = Math.max(1e-9, dMax - dMin);
    const prefix = mode === 1 ? 'rl-cell-r' : 'rl-cell-';

    const parts = [];
    for (let i = 0; i < gridN; i += 1) {
      for (let j = 0; j < gridN; j += 1) {
        const u0 = i / gridN;
        const u1 = (i + 1) / gridN;
        const v0 = j / gridN;
        const v1 = (j + 1) / gridN;
        const dens = w.diamond_density(0.5 * (u0 + u1), 0.5 * (v0 + v1), curvC, mode);
        const level = dMax - dMin < 1e-9 ? 2 : Math.max(0, Math.min(7, Math.round(((dens - dMin) / span) * 7)));
        const p00 = pt(u0, v0);
        const p10 = pt(u1, v0);
        const p11 = pt(u1, v1);
        const p01 = pt(u0, v1);
        parts.push(
          svg('polygon', {
            class: `rl-cell ${prefix}${level}`,
            points: `${f1(p00[0])},${f1(p00[1])} ${f1(p10[0])},${f1(p10[1])} ${f1(p11[0])},${f1(p11[1])} ${f1(p01[0])},${f1(p01[1])}`,
          })
        );
      }
    }

    // Equal-probability marginal quantile lines u(q), v(q) for q = 0.25, 0.50, 0.75
    for (const q of [0.25, 0.5, 0.75]) {
      const uq = w.diamond_inv_marginal(q, curvC, mode);
      const a0 = pt(uq, 0);
      const a1 = pt(uq, 1);
      const b0 = pt(0, uq);
      const b1 = pt(1, uq);
      parts.push(
        svg('line', { class: 'rl-rank-line', x1: f1(a0[0]), y1: f1(a0[1]), x2: f1(a1[0]), y2: f1(a1[1]) }),
        svg('line', { class: 'rl-rank-line', x1: f1(b0[0]), y1: f1(b0[1]), x2: f1(b1[0]), y2: f1(b1[1]) })
      );
    }

    const c00 = pt(0, 0);
    const c10 = pt(1, 0);
    const c11 = pt(1, 1);
    const c01 = pt(0, 1);
    const dLeft = mode === 1 ? (narrowD ? '(1+u)(1+v)' : 'Omega = (1+u)(1+v)') : narrowD ? `1 + ${curvC.toFixed(2)}uv` : `Omega = 1 + ${curvC.toFixed(2)} u v`;
    const dRight = mode === 1 || curvC === 0 ? 'K = 0 (flat)' : narrowD ? `K = ${w.diamond_gauss_curvature(0.5, 0.5, curvC, 0).toFixed(2)}` : `K_mid = ${w.diamond_gauss_curvature(0.5, 0.5, curvC, 0).toFixed(2)}`;
    parts.push(
      svg('polygon', {
        class: 'rl-diamond-border',
        points: `${f1(c00[0])},${f1(c00[1])} ${f1(c10[0])},${f1(c10[1])} ${f1(c11[0])},${f1(c11[1])} ${f1(c01[0])},${f1(c01[1])}`,
      }),
      svg('text', { class: 'rl-lbl-hi rl-lbl-bg', x: f1(cx), y: f1(c11[1] - 7), 'text-anchor': 'middle' }, 'future tip (1, 1)'),
      svg('text', { class: 'rl-lbl-dim rl-lbl-bg', x: f1(cx), y: f1(c00[1] + 14), 'text-anchor': 'middle' }, 'past tip (0, 0)'),
      svg('text', { class: 'rl-lbl-dim rl-lbl-bg', x: 8, y: 15, 'text-anchor': 'start' }, dLeft),
      svg('text', { class: `${mode === 1 || curvC === 0 ? 'rl-lbl-pure' : 'rl-lbl-neon'} rl-lbl-bg`, x: width - 8, y: 15, 'text-anchor': 'end' }, dRight)
    );
    diamondSvg.replaceChildren(...parts);
  }

  function drawStatCurveSvg(mode) {
    const width = statSvg.clientWidth;
    const height = statSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(statSvg, { viewBox: `0 0 ${width} ${height}` });

    const left = 44;
    const right = width - 14;
    const top = 26;
    const bottom = height - 34;
    const plotW = Math.max(20, right - left);
    const plotH = Math.max(20, bottom - top);

    const xMax = 3.0;
    const yMax = 4.0e-4; // 4.0 x 10^-4 comfortably frames orderOnly up to 3.554e-4
    const px = (c) => left + (c / xMax) * plotW;
    const py = (v) => bottom - (Math.min(yMax, Math.max(0, v)) / yMax) * plotH;

    const parts = [];
    for (let i = 0; i <= 4; i += 1) {
      const v = (i / 4) * yMax;
      const y = py(v);
      parts.push(
        svg('line', { class: i === 0 ? 'lk-axis' : 'rl-grid', x1: left, x2: right, y1: f1(y), y2: f1(y) }),
        svg('text', { class: 'lk-tick', x: left - 5, y: f1(y + 3.5), 'text-anchor': 'end' }, `${i}.0`)
      );
    }
    for (const ct of [0, 0.5, 1, 1.5, 2, 2.5, 3]) {
      if (width < 320 && ct % 1 !== 0) continue;
      const x = px(ct);
      parts.push(
        svg('line', { class: 'lk-axis', x1: f1(x), x2: f1(x), y1: bottom, y2: bottom + 4 }),
        svg('text', { class: 'lk-tick', x: f1(x), y: bottom + 15, 'text-anchor': ct === 0 ? 'start' : ct === 3 ? 'end' : 'middle' }, ct.toFixed(1))
      );
    }

    const ooPts = [];
    const dirPts = [];
    const steps = 30;
    for (let s = 0; s <= steps; s += 1) {
      const c = (s / steps) * xMax;
      w.eval_diamond_2d(c, 0);
      ooPts.push([px(c), py(w.diamond_order_only_stat())]);
      dirPts.push([px(c), py(w.diamond_four_event_stat())]);
    }
    parts.push(
      svg('path', { class: 'rl-line-oo', d: ooPts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('') }),
      svg('path', { class: 'rl-line-dir', d: dirPts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('') })
    );

    // Re-evaluate current state and place live cursor
    w.eval_diamond_2d(curvC, mode);
    const curOo = w.diamond_order_only_stat();
    const curDir = w.diamond_four_event_stat();
    if (mode === 1) {
      const zx = px(0);
      const zy = py(0);
      parts.push(
        svg('circle', { class: 'rl-pt-zero', cx: f1(zx), cy: f1(zy), r: 5 }),
        svg('text', { class: 'rl-lbl-pure rl-lbl-bg', x: f1(zx + 8), y: f1(zy - 8), 'text-anchor': 'start' }, 'reparam flat = 0.0000')
      );
    } else {
      const cx = px(curvC);
      parts.push(
        svg('line', { class: 'rl-cursor', x1: f1(cx), x2: f1(cx), y1: top, y2: bottom }),
        svg('circle', { class: 'rl-pt-oo', cx: f1(cx), cy: f1(py(curOo)), r: 4.5 }),
        svg('circle', { class: 'rl-pt-dir', cx: f1(cx), cy: f1(py(curDir)), r: 4.2 })
      );
    }

    const narrow = width < 380;
    const leftTopLbl = narrow ? 'stat ×10⁻⁴' : '4-event stat (×10⁻⁴)';
    const rightTopLbl = mode === 1 ? (narrow ? 'FLAT: 0.0000' : 'FLAT CONTROL: 0.0000') : curvC === 0 ? 'FLAT: 0.0000' : `CURVED: ${(curOo * 1e4).toFixed(2)}`;
    parts.push(
      svg('path', { class: 'lk-axis', d: `M${left} ${top}V${bottom}H${right}` }),
      svg('text', { class: 'rl-lbl-dim rl-lbl-bg', x: left, y: 14, 'text-anchor': 'start' }, leftTopLbl),
      svg('text', { class: `${mode === 1 || curvC === 0 ? 'rl-lbl-pure' : 'rl-lbl-neon'} rl-lbl-bg`, x: right, y: 14, 'text-anchor': 'end' }, rightTopLbl),
      svg('text', { class: 'lk-tick', x: right, y: height - 4, 'text-anchor': 'end' }, 'curvature parameter c')
    );

    statSvg.replaceChildren(...parts);
  }

  /* ---------------------------------------------------------------- Responsive redraw & mount */

  const observer = kit.sized([paneA.netSvg, paneB.netSvg, patSvg, diamondSvg, statSvg], (node) => {
    if (node === paneA.netSvg || node === paneB.netSvg) renderRiddle();
    else if (node === patSvg) renderPatternChart();
    else renderCurvature();
  });

  renderRiddle();
  renderCurvature();

  return {
    destroy() {
      observer.disconnect();
    },
  };
}
