// #lab/tent: Haar-random bipartite pure-state subsystem purity and Page-curve entropy tent bounds,
// paired with a non-typical product-state control. All random draws, reduced density matrices,
// Householder-QL eigenspectra, and Page (1993) reference values run in lab_tent.wasm.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const { el, svg, tip, put, set, button, card, choice } = kit;

const MOD_PURITY = 'PhysProof.Physics.Quantum.HaarRandomStatePurity';
const MOD_TENT = 'PhysProof.Physics.Quantum.PageCurveTentBounds';
const DEFAULT_SEED = 20270101;
const LN2 = Math.LN2;
const WASM_TAG = 'COMPUTED IN WASM';
const SIM_TAG = 'SIMULATED IN WASM';

const THEOREMS = [
  [
    'haar_average_purity_eq',
    '∫ ψ, (MState.pure ψ).traceRight.purity ∂μ = (|a| + |b|) / (|a| · |b| + 1)',
    'Finite a, b; probability measure μ on Ket (a × b) with IsUnitaryInvariant μ',
    'Exact Lubkin (1978) unitary-invariant mean subsystem purity over any nonempty finite-dimensional bipartite pure-state space (m = |a|, n = |b|).',
    'If a joint pure state on m × n levels is drawn from a unitary-invariant distribution, the average purity of the m-level subsystem is exactly (m + n)/(mn + 1).',
  ],
  [
    'haar_purity_exists_measure_and_witnesses',
    'Existence of unitary-invariant probability measure μ on Ket (a × b); boundary purity = 1 on Fin 1 × Fin n and Fin m × Fin 1 for any probability measure; mean purity 4/5 < 1 on Fin 2 × Fin 2 and 2/3 on Fin 2 × Fin 4',
    'Nonempty finite a, b for existence; any n, m : ℕ with a probability measure for boundaries; explicit finite dimensions for witnesses',
    'Constructs a genuine unitary-invariant probability measure by pushing forward Haar measure on U(a × b) and certifies boundary and small-dimension purity values.',
    'Proves that the uniform random distribution on pure states exists, gives purity 1 whenever either piece is trivial, and hits 4/5 on two qubits and 2/3 on 1 vs 2 qubits.',
  ],
  [
    'haar_average_entropy_tent_bounds',
    '0 < |a| ∧ 0 < |b|; Integrable Sᵥₙ; min(ln |a|, ln |b|) − ln 2 ≤ ∫ Sᵥₙ ∂μ ≤ min(ln |a|, ln |b|); and ln |a| − ln(1 + (|a|² − 1)/(|a|·|b| + 1)) ≤ ∫ Sᵥₙ ∂μ',
    'Finite a, b; probability measure μ on Ket (a × b) with IsUnitaryInvariant μ',
    'Unitary-invariant mean subsystem von Neumann entropy (in nats) obeys both the symmetric tent band [min(ln m, ln n) − ln 2, min(ln m, ln n)] and the tighter purity-deficit lower bound ln m − ln(1 + (m² − 1)/(mn + 1)).',
    'On average over uniformly random pure states, subsystem entropy in nats stays inside a triangular tent of width ln 2 and hugs ln m closely whenever the outside piece is much smaller than the inside.',
  ],
  [
    'page_tent_witnesses_and_controls',
    'Witnesses on 2×2 (ln(5/4) ≤ ∫S ≤ ln 2), 2×32 (ln 2 − ln(1 + 3/65) ≤ ∫S ≤ ln 2, > ln 2 − 0.046), 8×8 (ln 8 − ln 2 ≤ ∫S ≤ ln 8), 32×2 (same 2×32 band); boundaries 1×n and m×1 have ∫S = 0; Measure.dirac (Ket.basis (0, 0)) is a probability measure, ¬IsUnitaryInvariant, with ∫S = 0 < ln(5/4)',
    'none (explicit finite witnesses, arbitrary measures on trivial boundaries, and fixed 2×2 product-state Dirac control)',
    'Pins concrete 2-qubit and 6-qubit tent witnesses, exact zero entropy at trivial cuts, and a non-unitary-invariant product-state control that breaks the Haar lower bound.',
    'Concrete checks for 2 and 6 qubits, exact zero at empty or full cuts, and a product-state counterexample showing that dropping unitary invariance breaks the tent lower bound.',
  ],
];

const fmt = (v, digits = 3) => {
  const s = Math.abs(v) < 10 ** -(digits + 1) ? (0).toFixed(digits) : v.toFixed(digits);
  return s.replace('-', '−');
};

export async function mountLabPanel(container, { onOpenSource } = {}) {
  kit.styles('lab_tent');
  const w = await kit.core('lab_tent');

  let nQubits = 8;
  let cutK = 4;
  let draws = 1;
  let seed = DEFAULT_SEED;
  let mode = 0; // 0 = Haar random pure state, 1 = product state |0...0> control
  let units = 'nats'; // 'nats' (matches Lean Real.log) or 'bits' (/ ln 2)
  let auxView = 'purity'; // 'purity' or 'spectrum'

  const scaleU = () => (units === 'bits' ? 1 / LN2 : 1);
  const unitName = () => (units === 'bits' ? 'bits' : 'nats');
  const fmtE = (nats, digits = 3) => fmt(nats * scaleU(), digits);

  /* ---------------------------------------------------------------- Card 1: plain intro first, zero Lean names */

  const introCard = card('WHAT COMES BACK OUT');
  const intro = el(
    'p',
    'tent-intro',
    'Take a pure quantum state picked evenly at random, split it into two pieces, and move one quantum bit outside at a time. On average, the piece outside looks almost like pure noise at the start; past halfway, the piece left inside is too small to hide all the links, so the outside entropy has to fall back down to zero like a tent. Nothing here is about gravity, and nothing proves that black holes do this.'
  );
  const verdict = el('dl', 'lk-verdict');
  for (const [kind, name, text, parts] of [
    [
      'is-yes',
      'TENT SHAPE ON AVERAGE',
      'If the whole state is picked evenly at random from a finite system, the average outside entropy climbs until halfway and falls back to zero inside a strip one bit wide.',
      ['Mean entropy tent band', 'PROVED IN LEAN (E0)', 'haar_average_entropy_tent_bounds proves min(Real.log |a|, Real.log |b|) - Real.log 2 ≤ ∫ Sᵥₙ ≤ min(Real.log |a|, Real.log |b|) (in nats) for any unitary-invariant probability measure μ on Ket (a × b).', 'On average over uniformly random pure states, the entropy rises linearly until halfway and then falls back to zero inside a strip of width ln 2 (one bit).'],
    ],
    [
      'is-yes',
      'EARLY ON: NEARLY NOISE',
      'Under that same random-state average, Lean proves the exact mean purity for every finite split and a tighter lower bound that stays near maximum noise while the outside piece is small.',
      ['Exact mean purity and tighter lower bound', 'PROVED IN LEAN (E0)', 'haar_average_purity_eq proves ∫ purity ∂μ = (|a| + |b|)/(|a|·|b| + 1); haar_average_entropy_tent_bounds proves Real.log |a| - Real.log(1 + (|a|² - 1)/(|a|·|b| + 1)) ≤ ∫ Sᵥₙ ∂μ.', 'On average, a small piece of a random pure state looks almost maximally mixed, because nearly all correlations sit across the split.'],
    ],
    [
      'is-no',
      'DROP RANDOMNESS, LOSE THE TENT',
      'Uniform randomness is an assumption, not a free law: a fixed unentangled state (proved for two qubits in Lean and shown for N qubits in Wasm) breaks it and has zero entropy.',
      ['Non-typical product-state control', 'PROVED IN LEAN (E0)', 'page_tent_witnesses_and_controls proves Measure.dirac (Ket.basis (0, 0)) on Fin 2 × Fin 2 is a probability measure, ¬IsUnitaryInvariant, and gives ∫ Sᵥₙ = 0 < Real.log (5 / 4).', 'If the joint state is an unentangled product state instead of a typical random state, nothing looks noisy and the tent vanishes completely.'],
    ],
    [
      'is-claim',
      'SCOPE & GRADE (E0)',
      'Pure math theorems (grade E0) for averages on finite systems, not single draws, gravity, or black holes. Every random draw, spectrum, and Page curve below is computed in Wasm.',
      ['Scope and evidence grade', 'GRADE E0 · MATH THEOREM', 'Pure mathematical physics theorems (E0) in HaarRandomStatePurity.lean and PageCurveTentBounds.lean over finite nonempty bipartite Hilbert spaces. Browser draws and Page (1993) values run in IEEE-754 f64 inside lab_tent.wasm.', 'What the Lean proofs actually establish, and what the browser simulator computes numerically.'],
    ],
  ]) {
    const term = tip(el('dt', kind, name), ...parts);
    term.tabIndex = 0;
    verdict.append(term, el('dd', '', text));
  }
  introCard.append(intro, verdict);

  /* ---------------------------------------------------------------- Card 2: interactive experiment */

  const labCard = card('RANDOM PURE-STATE ENTROPY TENT · COMPUTED IN WASM');

  const modeChoice = choice(
    'tent-mode',
    'State ensemble',
    [
      ['0', 'HAAR RANDOM', ['Haar-random pure states', SIM_TAG, 'Draws normalized complex Gaussian vectors in C^(2^N) in IEEE-754 f64 via xoshiro256++, numerically sampling the U(2^N)-invariant Haar distribution assumed by the theorems.', 'Uniform random pure quantum states simulated in your browser: the ensemble covered by the tent bounds.']],
      ['1', 'PRODUCT STATE (CONTROL)', ['Non-typical product-state control', 'BREAKS ASSUMPTION', 'Fixed computational basis state |0...0>, matching the Measure.dirac (Ket.basis (0, 0)) control in page_tent_witnesses_and_controls: not unitary-invariant, purity = 1 and entropy = 0 at every cut.', 'An unentangled product state with zero entanglement anywhere, showing why uniform randomness is an assumption.']],
    ],
    (val) => {
      mode = Number(val);
      update(true);
    }
  );

  const qubitChoice = choice(
    'tent-qubits',
    'Total qubits N',
    [6, 7, 8, 9, 10].map((n) => [
      String(n),
      `${n} QUBITS`,
      [
        `${n} qubits (dimension ${1 << n})`,
        'SYSTEM SIZE',
        n === 6
          ? 'Total dimension D = 2⁶ = 64. Cuts k = 1 (2×32), k = 3 (8×8), and k = 5 (32×2) match the exact finite dimensions of the pinned 6-qubit Lean witnesses.'
          : `Total dimension D = 2^${n} = ${1 << n}, max reduced matrix rank ${1 << (n >> 1)}×${1 << (n >> 1)} solved in lab_tent.wasm.`,
        `Splits ${n} quantum bits (${1 << n} states) across cuts k = 0 to ${n}.`,
      ],
    ]),
    (val) => {
      nQubits = Number(val);
      if (cutK > nQubits) cutK = nQubits;
      kInput.max = String(nQubits);
      kInput.value = String(cutK);
      update(true);
    }
  );

  const drawChoice = choice(
    'tent-draws',
    'Random draws',
    [
      ['1', '1 DRAW', ['Single random pure state', SIM_TAG, 'Draws one pure state from the seeded complex Gaussian generator and evaluates all cuts k = 0..N on that same state. Single draws can fluctuate slightly around the proved ensemble mean bounds.', 'Watch one single random state as you send out its qubits one by one.']],
      ['8', '8 DRAWS', ['Average of 8 random draws', SIM_TAG, 'Averages reduced entropy and purity (IEEE-754 f64) over 8 independent seeded draws in lab_tent.wasm and shows the min-to-max spread.', 'Averages 8 independent random draws to approach the ensemble mean.']],
      ['24', '24 DRAWS', ['Average of 24 random draws', SIM_TAG, 'Averages reduced entropy and purity (IEEE-754 f64) over 24 independent seeded draws in lab_tent.wasm and shows the min-to-max spread.', 'Averages 24 independent random draws for a tight estimate of the mean curve.']],
    ],
    (val) => {
      draws = Number(val);
      update(true);
    }
  );

  const unitChoice = choice(
    'tent-units',
    'Entropy units',
    [
      ['nats', 'NATS (ln)', ['Natural logarithm units (nats)', 'UNITS', 'Uses natural log ln, matching Real.log in PageCurveTentBounds.lean verbatim. Tent band width is ln 2 ≈ 0.693 nats.', 'Entropy measured with the natural logarithm, matching the Lean formulas directly.']],
      ['bits', 'BITS (log₂)', ['Base-2 logarithm units (bits)', 'UNITS', 'Divides every entropy and bound by ln 2 so the upper ceiling is min(k, N − k) bits and the tent band width is exactly 1 bit.', 'Entropy measured in ordinary bits: each qubit adds at most 1 bit, and the tent strip is 1 bit wide.']],
    ],
    (val) => {
      units = val;
      update(false);
    }
  );

  const kWrap = el('label', 'tent-slider');
  const kHead = el('span', 'tent-slider-head');
  const kValEl = el('span', 'tent-slider-val');
  kValEl.id = 'tent-k-val';
  kHead.append(el('span', '', 'Send out quantum bits: k of N outside'), kValEl);
  const kInput = el('input');
  Object.assign(kInput, { type: 'range', id: 'tent-k', min: 0, max: nQubits, step: 1, value: String(cutK) });
  kInput.setAttribute('aria-label', 'Send out quantum bits: k of N outside');
  kInput.addEventListener('input', () => {
    cutK = Number(kInput.value);
    update(false);
  });
  kWrap.append(kHead, kInput);
  tip(
    kWrap,
    'Subsystem cut k of N',
    'CONTROL',
    'Splits the N-qubit pure state into outside subsystem A of k qubits (dimension m = 2^k) and inside subsystem B of N − k qubits (dimension n = 2^(N − k)).',
    'Slide to send quantum bits from inside to outside one at a time and follow the entropy up and back down.'
  );

  const slidersBox = el('div', 'tent-sliders');
  slidersBox.append(kWrap);

  const seedPill = tip(
    el('span', 'tent-seed-pill', `SEED ${seed}`),
    'Deterministic PRNG seed',
    SIM_TAG,
    'Seed passed into xoshiro256++ (initialized via splitmix64) and Marsaglia polar complex Gaussian sampling inside lab_tent.wasm. Same seed reproduces identical states and spectra.',
    'Fixed starting number for the browser random generator so any draw can be repeated identically.'
  );
  seedPill.id = 'tent-seed';
  seedPill.tabIndex = 0;

  const newSeedBtn = button(
    'NEW SEED',
    () => {
      seed = (seed + 1) >>> 0 || 1;
      update(true);
    },
    ['New random seed', SIM_TAG, 'Advances the deterministic xoshiro256++ seed by 1 and draws fresh random pure states in lab_tent.wasm.', 'Generates a brand-new random quantum state with the next seed.'],
    'tent-new-seed'
  );
  const witnessBtn = button(
    '6-QUBIT WITNESSES',
    () => {
      mode = 0;
      nQubits = 6;
      cutK = 1;
      draws = 24;
      units = 'nats';
      kInput.max = '6';
      kInput.value = '1';
      update(true);
    },
    ['6-qubit pinned witness dimensions', 'PRESET', 'Sets Haar random, N = 6 (D = 64), cut k = 1 (m = 2, n = 32), 24 draws, nats. Cuts k = 1, 3, 5 match the 2×32, 8×8, and 32×2 Lean witnesses.', 'Jumps to 6 qubits in nats so cuts 1, 3, and 5 match the exact finite witness sizes checked in Lean.'],
    'tent-preset-witness'
  );
  const controlBtn = button(
    'PRODUCT CONTROL',
    () => {
      mode = 1;
      update(true);
    },
    ['Switch to product-state control', 'PRESET', 'Switches to the fixed product basis state |0...0>, breaking unitary invariance and collapsing entropy to 0 and purity to 1 at every cut.', 'Replaces the random state with an unentangled product state to watch the tent disappear.'],
    'tent-preset-control'
  );
  const seedBar = el('div', 'tent-seed-bar');
  seedBar.append(seedPill, newSeedBtn, witnessBtn, controlBtn);

  const modeRow = el('div', 'tent-ctrl-row');
  modeRow.append(el('span', 'tent-ctrl-label', 'STATE'), modeChoice);
  const qubitRow = el('div', 'tent-ctrl-row');
  qubitRow.append(el('span', 'tent-ctrl-label', 'TOTAL SIZE'), qubitChoice);
  const drawRow = el('div', 'tent-ctrl-row');
  drawRow.append(el('span', 'tent-ctrl-label', 'ENSEMBLE'), drawChoice);
  const unitRow = el('div', 'tent-ctrl-row');
  unitRow.append(el('span', 'tent-ctrl-label', 'UNITS'), unitChoice);

  const controlsCol = el('div', 'lk-box');
  controlsCol.append(modeRow, qubitRow, drawRow, unitRow, slidersBox, seedBar);

  const facts = kit.facts('tent', [
    ['entropy', 'ENTROPY S(ρ_A)', SIM_TAG, 'Von Neumann entropy −∑ λᵢ ln λᵢ computed numerically (IEEE-754 f64) from the reduced density matrix eigenvalues in lab_tent.wasm (averaged over draws when M > 1).', 'Entropy of the k quantum bits outside, computed numerically in your browser.'],
    ['band', 'PROVED MEAN BAND', 'PROVED IN LEAN (E0)', 'Proved Haar mean corridor [min(ln m, ln n) − ln 2, min(ln m, ln n)] (in nats, scaled by 1/ln 2 when viewing bits). At k = 0 or k = N, the exact boundary theorem gives 0.', 'The upper and lower tent walls proved for the average over random pure states.'],
    ['sharp', 'PROVED DEFICIT LOWER', 'PROVED IN LEAN (E0)', 'Proved purity-deficit lower bound ln m − ln(1 + (m² − 1)/(mn + 1)) = ln((mn + 1)/(m + n)) for the Haar ensemble mean.', 'Tighter lower bound proved from the exact Haar mean purity. Near the edges it hugs the ceiling.'],
    ['page', 'PAGE (1993) REF', WASM_TAG, 'Page (1993) finite-dimensional formula H_{mn} − H_q − (p − 1)/(2q) with p = min(m, n), q = max(m, n). Computed in lab_tent.wasm as a reference only; not proved in Lean.', 'The exact mean entropy formula from Page (1993), computed here for comparison.'],
    ['purity', 'PURITY vs HAAR MEAN', SIM_TAG, 'Computed sample purity tr(ρ_A²) compared with the exact proved Haar mean purity (m + n)/(mn + 1). Purity 1 means a pure subsystem; 1/min(m, n) is maximum noise.', 'How pure the outside piece is compared with the exact random-state average.'],
    ['check', 'CUT STATUS', WASM_TAG, 'Compares the computed sample entropy at cut k against the proved ensemble-mean bounds. Single draws are not forced inside mean bounds by theorem, though they cluster closely.', 'Whether the current browser draw or average sits inside the proved mean bounds at this cut.'],
  ]);

  const statusMsg = el('p', 'lk-message tent-status');
  statusMsg.id = 'tent-status';
  statusMsg.setAttribute('role', 'status');

  const readoutsCol = el('div', 'lk-box');
  readoutsCol.append(facts.box, statusMsg);

  const controlsGrid = el('div', 'tent-controls-grid');
  controlsGrid.append(controlsCol, readoutsCol);

  /* ---------------------------------------------------------------- two live SVG charts */

  const tentBox = el('div', 'tent-chart-card');
  const tentHead = el('div', 'tent-chart-head');
  const tentTitle = el('span', 'tent-chart-title', 'ENTROPY TENT S(ρ_A) ACROSS CUTS k = 0..N');
  const tentSub = el('span', 'tent-chart-sub', 'PROVED MEAN BOUNDS & WASM DRAWS');
  tentHead.append(tentTitle, tentSub);
  const tentSvg = svg('svg', { class: 'lk-svg tent-svg', id: 'tent-curve-chart', role: 'img', 'aria-label': 'Subsystem von Neumann entropy across cuts k = 0 to N between proved tent bounds and Page 1993 reference' });
  tip(
    tentSvg,
    'Page curve entropy tent',
    WASM_TAG,
    'Green shaded band: proved Haar mean corridor [min(ln m, ln n) − ln 2, min(ln m, ln n)]. Dotted amber: proved purity-deficit lower bound ln m − ln(1 + (m² − 1)/(mn + 1)). Dashed white: Page (1993) formula (computed reference, not proved in Lean). Solid cyan (Haar) or red (product control): von Neumann entropy computed in lab_tent.wasm.',
    'Shows entropy rising as qubits leave and falling back down past halfway. Green and amber lines are proved bounds for the random-state mean; the cyan or red curve is computed in your browser.'
  );
  const tentLegend = el('ul', 'tent-legend');
  const sampleSwatch = el('span', 'tent-swatch is-sample');
  const sampleLegText = el('span', '', 'computed S(ρ_A) (Wasm)');
  const sampleLegLi = el('li');
  sampleLegLi.append(sampleSwatch, sampleLegText);
  tentLegend.append(sampleLegLi);
  for (const [cls, text] of [
    ['is-band', 'proved tent band (mean)'],
    ['is-sharp', 'proved deficit lower'],
    ['is-page', 'Page (1993) ref (computed)'],
  ]) {
    const li = el('li');
    li.append(el('span', `tent-swatch ${cls}`), el('span', '', text));
    tentLegend.append(li);
  }
  tentBox.append(tentHead, tentSvg, tentLegend);

  const auxBox = el('div', 'tent-chart-card');
  const auxHead = el('div', 'tent-chart-head');
  const auxTitle = el('span', 'tent-chart-title', 'PURITY tr(ρ_A²) ACROSS CUTS');
  auxTitle.id = 'tent-aux-title';
  const auxToggle = choice(
    'tent-view',
    'Right chart view',
    [
      ['purity', 'PURITY', ['Purity curve tr(ρ_A²)', WASM_TAG, 'Plots computed sample purity tr(ρ_A²) across cuts k = 0..N against the exact proved Haar mean purity (m + n)/(mn + 1) and the maximally mixed floor 1/min(m, n).', 'Compare computed purity with the exact random-state average across every cut.']],
      ['spectrum', 'SPECTRUM AT k', ['Reduced density matrix eigenspectrum', WASM_TAG, 'Plots the sorted eigenvalues λ₁ ≥ … ≥ λᵣ (r = min(m, n)) of ρ_A at the selected cut k (averaged per rank index across draws when M > 1) against flat uniform noise 1/r, computed via Householder-QL in lab_tent.wasm.', 'See the individual probabilities inside the outside piece at this cut, compared with pure noise.']],
    ],
    (val) => {
      auxView = val;
      update(false);
    }
  );
  auxHead.append(auxTitle, auxToggle);
  const auxSvg = svg('svg', { class: 'lk-svg tent-svg', id: 'tent-aux-chart', role: 'img', 'aria-label': 'Subsystem purity across cuts or reduced density matrix eigenspectrum at the active cut' });
  tip(
    auxSvg,
    'Purity and eigenspectrum panel',
    WASM_TAG,
    'In Purity view: green line is the exact proved Haar mean purity (m + n)/(mn + 1); cyan/red line is computed sample purity; dashed grey is 1/min(m, n). In Spectrum view: bars show sorted eigenvalues λᵢ of ρ_A against flat noise 1/r.',
    'Shows either how purity dips and recovers across cuts, or the individual eigenvalues of the outside piece at cut k.'
  );
  const auxLegend = el('ul', 'tent-legend');
  auxLegend.id = 'tent-aux-legend';
  auxBox.append(auxHead, auxSvg, auxLegend);

  const chartsRow = el('div', 'tent-charts');
  chartsRow.append(tentBox, auxBox);

  labCard.append(controlsGrid, chartsRow);

  /* ---------------------------------------------------------------- Card 3: collapsed theorems + credits & limits */

  const details = el('details', 'tent-details');
  details.id = 'tent-theorems';
  const summary = tip(
    el('summary', 'tent-summary', 'THEOREM STATEMENTS, LEAN SOURCES & LITERATURE (E0 · 3 STANDARD AXIOMS)'),
    'Lean theorems and references',
    'PROVED IN LEAN (E0)',
    'Expands the exact Lean theorem statements, hypotheses, axiom closure [propext, Classical.choice, Quot.sound], and verified literature links (Lubkin 1978, Page 1993, Foong and Kanno 1994).',
    'Open to inspect the exact formal theorem names, hypotheses, and original physics papers.'
  );
  const proofPanel = kit.proved(
    'Exact unitary-invariant mean subsystem purity (m + n)/(mn + 1), unitary-invariant probability-measure existence, and mean von Neumann entropy tent and small-subsystem deficit bounds (in nats) for finite-dimensional bipartite pure states, plus concrete 2-qubit and 6-qubit witnesses, trivial boundary controls, and a non-unitary-invariant product-state Dirac control. Axioms of every theorem: [propext, Classical.choice, Quot.sound]. Evidence grade: E0 (mathematical physics theorems).',
    THEOREMS,
    kit.sources([
        ['PURITY LEAN', MOD_PURITY, 'unitary-invariant measure existence, exact mean purity (m + n)/(mn + 1), and witnesses.', 'Open the Lean file for Haar mean purity.'],
        ['TENT BOUNDS LEAN', MOD_TENT, 'mean von Neumann entropy tent bounds, second lower bound from the purity, 6-qubit witnesses, and product-state control.', 'Open the Lean file for the entropy tent bounds.'],
      ],
      [
        ['LUBKIN 1978', 'https://doi.org/10.1063/1.523763', 'Elihu Lubkin, Entropy of an n-system from its correlation with a k-reservoir, J. Math. Phys. 19(5), 1028–1031 (1978).', 'Derives the exact random-state mean subsystem purity (m + n)/(mn + 1).'],
        ['PAGE 1993 (SUBSYSTEM)', 'https://doi.org/10.1103/PhysRevLett.71.1291', 'Don N. Page, Average Entropy of a Subsystem, Phys. Rev. Lett. 71, 1291–1294 (1993), arXiv:gr-qc/9305007.', 'Conjectured the exact finite-dimensional subsystem entropy formula plotted as a reference here.'],
        ['PAGE 1993 (RADIATION)', 'https://doi.org/10.1103/PhysRevLett.71.3743', 'Don N. Page, Information in Black Hole Radiation, Phys. Rev. Lett. 71, 3743–3746 (1993), arXiv:hep-th/9306083.', 'Applied the subsystem entropy tent curve to unitary black-hole radiation (the gravitational interpretation is outside our Lean theorems).'],
        ['FOONG & KANNO 1994', 'https://doi.org/10.1103/PhysRevLett.72.1148', 'S. K. Foong and S. Kanno, Proof of Page’s conjecture on the average entropy of a subsystem, Phys. Rev. Lett. 72, 1148 (1994).', 'Proved Page’s exact finite-dimensional average entropy formula.'],
      ],
      onOpenSource
    )
  );
  const detailsBody = el('div', 'tent-details-body');
  detailsBody.append(proofPanel);
  details.append(summary, detailsBody);

  const computedCard = kit.list('COMPUTED IN WASM · CREDITS', 'is-numerical', [
    'Every random pure state, reduced density matrix, Householder-QL eigenvalue spectrum, sample purity, sample von Neumann entropy, and Page (1993) harmonic-sum reference on this page is computed in IEEE-754 floating-point arithmetic inside lab_tent.wasm with a deterministic xoshiro256++ generator. No Lean proof covers this Wasm code, the individual draws, or the exact Page formula.',
    'At N = 6 qubits in nats, cuts k = 1 (2×32), k = 3 (8×8), and k = 5 (32×2) match the exact finite dimensions of the pinned 6-qubit Lean witnesses; N = 7 through 10 numerically illustrate the general finite-dimensional theorems.',
    'Credits: the exact mean purity (m + n)/(mn + 1) was derived by Elihu Lubkin (J. Math. Phys. 19, 1028–1031, 1978); the exact subsystem mean entropy formula and radiation tent curve were introduced by Don N. Page (Phys. Rev. Lett. 71, 1291–1294 and 3743–3746, 1993) and proved by S. K. Foong and S. Kanno (Phys. Rev. Lett. 72, 1148, 1994).',
  ]);
  const limitsCard = kit.list('NOT COVERED & PHYSICAL QUALIFIERS', '', [
    'Scope (E0 math theorem): applies strictly to finite-dimensional bipartite pure quantum states averaged over a unitary-invariant probability measure on the joint unit sphere.',
    'Ensemble mean vs single draws: the Lean theorems bound the Haar average ∫ S ∂μ and average purity ∫ tr(ρ_A²) ∂μ. Measure concentration (that almost every single draw stays close to the mean) is visible numerically in Wasm but is not proved in Lean here.',
    'Unitary invariance is an assumption: non-typical states such as the fixed product state |0…0⟩ have S = 0 and purity 1 at every cut, breaking the Haar lower bounds.',
    'The exact Page (1993) formula H_{mn} − H_q − (p − 1)/(2q) is plotted strictly as a computed Wasm reference; Lean proves the tent band [min(ln m, ln n) − ln 2, min(ln m, ln n)] and the higher purity-deficit lower bound ln m − ln(1 + (m² − 1)/(mn + 1)).',
    'Nothing here is about gravity, curved spacetime, semiclassical Hawking radiation, quantum extremal surfaces, or black-hole evaporation dynamics.',
  ]);

  const root = el('div', 'lk-root tent-root');
  root.append(introCard, labCard, details, kit.pair(computedCard, limitsCard));
  container.replaceChildren(root);

  /* ---------------------------------------------------------------- drawing helpers */

  const f1 = (v) => v.toFixed(1);

  function drawTent() {
    const width = tentSvg.clientWidth;
    const height = tentSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(tentSvg, { viewBox: `0 0 ${width} ${height}` });

    const sc = scaleU();
    const uLbl = unitName();
    const left = 44;
    const right = width - 16;
    const top = 28;
    const bottom = height - 38;
    const plotW = Math.max(20, right - left);
    const plotH = Math.max(20, bottom - top);

    const peakU = w.cut_upper_bound(nQubits >> 1) * sc;
    const yMax = Math.max(1.0, Math.ceil((peakU * 1.12) * 2) / 2);
    const px = (k) => left + (k / nQubits) * plotW;
    const py = (val) => bottom - (Math.min(yMax, Math.max(0, val)) / yMax) * plotH;

    const parts = [];

    // Y gridlines
    const yStep = yMax > 4.5 ? 1.0 : yMax > 2.2 ? 0.5 : 0.25;
    for (let v = 0; v <= yMax + 1e-9; v += yStep) {
      const y = py(v);
      parts.push(
        svg('line', { class: v === 0 ? 'lk-axis' : 'tent-grid', x1: left, x2: right, y1: f1(y), y2: f1(y) }),
        svg('text', { class: 'lk-tick', x: left - 6, y: f1(y + 4), 'text-anchor': 'end' }, yStep < 0.5 ? v.toFixed(2) : v.toFixed(1))
      );
    }

    // X ticks
    for (let k = 0; k <= nQubits; k += 1) {
      const x = px(k);
      parts.push(
        svg('line', { class: 'lk-axis', x1: f1(x), x2: f1(x), y1: bottom, y2: bottom + 4 }),
        svg('text', { class: `lk-tick${k === cutK ? ' is-now' : ''}`, x: f1(x), y: bottom + 16, 'text-anchor': 'middle' }, String(k))
      );
    }

    // Build point arrays across k = 0..N
    const upperPts = [];
    const bandLoPts = [];
    const interiorLoPts = [];
    const sharpPts = [];
    const pagePts = [];
    const samplePts = [];
    for (let k = 0; k <= nQubits; k += 1) {
      const x = px(k);
      const uVal = w.cut_upper_bound(k) * sc;
      const lRaw = w.cut_tent_lower(k) * sc;
      const lClip = Math.max(0, lRaw);
      const shVal = w.cut_sharp_lower(k) * sc;
      const pgVal = w.cut_page_ref(k) * sc;
      const smVal = w.cut_entropy_mean(k) * sc;
      upperPts.push([x, py(uVal)]);
      bandLoPts.push([x, py(lClip)]);
      if (k >= 1 && k <= nQubits - 1) interiorLoPts.push([x, py(lRaw)]);
      sharpPts.push([x, py(shVal)]);
      pagePts.push([x, py(pgVal)]);
      samplePts.push([x, py(smVal)]);
    }

    const toPath = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('');

    // Proved tent band fill between max(0, min - ln 2) and min
    const bandD = `${toPath(upperPts)}${[...bandLoPts].reverse().map(([x, y]) => `L${f1(x)} ${f1(y)}`).join('')}Z`;
    parts.push(
      svg('path', { class: 'tent-band-fill', d: bandD }),
      svg('path', { class: 'tent-upper-line', d: toPath(upperPts) }),
      svg('path', { class: 'tent-lower-line', d: toPath(interiorLoPts) }),
      svg('path', { class: 'tent-sharp-line', d: toPath(sharpPts) }),
      svg('path', { class: 'tent-page-line', d: toPath(pagePts) })
    );

    // Min-max whiskers when averaging multiple Haar draws
    if (mode === 0 && draws > 1) {
      for (let k = 1; k < nQubits; k += 1) {
        const x = px(k);
        const yLo = py(w.cut_entropy_min(k) * sc);
        const yHi = py(w.cut_entropy_max(k) * sc);
        if (Math.abs(yLo - yHi) > 1.0) {
          parts.push(svg('line', { class: 'tent-whisker', x1: f1(x), x2: f1(x), y1: f1(yHi), y2: f1(yLo) }));
        }
      }
    }

    // Active cut vertical cursor
    const cx = px(cutK);
    parts.push(svg('line', { class: 'tent-cursor', x1: f1(cx), x2: f1(cx), y1: top, y2: bottom }));

    // Computed Wasm sample curve + dots
    const ctrlCls = mode === 1 ? ' is-control' : '';
    parts.push(svg('path', { class: `tent-sample-line${ctrlCls}`, d: toPath(samplePts) }));
    samplePts.forEach(([x, y], k) => {
      parts.push(svg('circle', { class: `tent-sample-dot${ctrlCls}`, cx: f1(x), cy: f1(y), r: k === cutK ? 4.2 : 2.8 }));
    });
    const [ax, ay] = samplePts[cutK];
    parts.push(svg('circle', { class: 'tent-active-ring', cx: f1(ax), cy: f1(ay), r: 7.2 }));

    // Peak and pinned top-right active-cut readout (zero curve collision at any k or viewport)
    const peakX = px(nQubits / 2);
    const peakY = Math.max(top + 10, py(peakU) - 8);
    parts.push(svg('text', { class: 'tent-lbl-pure tent-lbl-bg', x: f1(peakX), y: f1(peakY), 'text-anchor': 'middle' }, units === 'bits' ? 'min(k, N−k) ceiling' : 'min(ln m, ln n) ceiling'));

    const sCur = w.cut_entropy_mean(cutK) * sc;
    parts.push(
      svg('text', { class: `${mode === 1 ? 'tent-lbl-bad' : 'tent-lbl-hi'} tent-lbl-bg`, x: f1(right), y: 13, 'text-anchor': 'end' }, `k=${cutK}: S=${fmt(sCur, 2)} ${uLbl}`)
    );

    // Axes and titles
    parts.push(
      svg('path', { class: 'lk-axis', d: `M${left} ${top}V${bottom}H${right}` }),
      svg('text', { class: 'lk-tick', x: left + 4, y: 13, 'text-anchor': 'start' }, `S(ρ_A) / ${uLbl}`),
      svg('text', { class: 'lk-tick', x: right, y: height - 4, 'text-anchor': 'end' }, `qubits outside k (of ${nQubits})`)
    );

    tentSvg.replaceChildren(...parts);
    set(tentSvg, {
      'aria-label': `Entropy tent for ${nQubits} qubits in ${uLbl}: at cut k = ${cutK}, computed S is ${fmt(sCur, 3)} ${uLbl}, proved ceiling is ${fmtE(w.cut_upper_bound(cutK), 3)} ${uLbl}.`,
    });
  }

  function drawAux() {
    const width = auxSvg.clientWidth;
    const height = auxSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(auxSvg, { viewBox: `0 0 ${width} ${height}` });

    const left = 44;
    const right = width - 16;
    const top = 28;
    const bottom = height - 38;
    const plotW = Math.max(20, right - left);
    const plotH = Math.max(20, bottom - top);
    const parts = [];
    const ctrlCls = mode === 1 ? ' is-control' : '';

    if (auxView === 'purity') {
      const px = (k) => left + (k / nQubits) * plotW;
      const py = (v) => bottom - Math.min(1.02, Math.max(0, v)) * plotH;

      for (const v of [0, 0.25, 0.5, 0.75, 1.0]) {
        const y = py(v);
        parts.push(
          svg('line', { class: v === 0 ? 'lk-axis' : 'tent-grid', x1: left, x2: right, y1: f1(y), y2: f1(y) }),
          svg('text', { class: 'lk-tick', x: left - 6, y: f1(y + 4), 'text-anchor': 'end' }, v.toFixed(2))
        );
      }
      for (let k = 0; k <= nQubits; k += 1) {
        const x = px(k);
        parts.push(
          svg('line', { class: 'lk-axis', x1: f1(x), x2: f1(x), y1: bottom, y2: bottom + 4 }),
          svg('text', { class: `lk-tick${k === cutK ? ' is-now' : ''}`, x: f1(x), y: bottom + 16, 'text-anchor': 'middle' }, String(k))
        );
      }

      const haarPts = [];
      const floorPts = [];
      const samplePts = [];
      for (let k = 0; k <= nQubits; k += 1) {
        const x = px(k);
        haarPts.push([x, py(w.cut_haar_purity(k))]);
        floorPts.push([x, py(1 / w.cut_rank(k))]);
        samplePts.push([x, py(w.cut_purity_mean(k))]);
      }
      const toPath = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('');

      const cx = px(cutK);
      parts.push(
        svg('line', { class: 'tent-cursor', x1: f1(cx), x2: f1(cx), y1: top, y2: bottom }),
        svg('path', { class: 'tent-floor-line', d: toPath(floorPts) }),
        svg('path', { class: 'tent-upper-line', d: toPath(haarPts) }),
        svg('path', { class: `tent-sample-line${ctrlCls}`, d: toPath(samplePts) })
      );
      samplePts.forEach(([x, y], k) => {
        parts.push(svg('circle', { class: `tent-sample-dot${ctrlCls}`, cx: f1(x), cy: f1(y), r: k === cutK ? 4.2 : 2.8 }));
      });
      const [ax, ay] = samplePts[cutK];
      parts.push(svg('circle', { class: 'tent-active-ring', cx: f1(ax), cy: f1(ay), r: 7.2 }));

      const curP = w.cut_purity_mean(cutK);
      parts.push(
        svg('text', { class: `${mode === 1 ? 'tent-lbl-bad' : 'tent-lbl-hi'} tent-lbl-bg`, x: f1(right), y: 13, 'text-anchor': 'end' }, `k=${cutK}: tr(ρ²)=${fmt(curP, 3)}`)
      );

      parts.push(
        svg('path', { class: 'lk-axis', d: `M${left} ${top}V${bottom}H${right}` }),
        svg('text', { class: 'lk-tick', x: left + 4, y: 13, 'text-anchor': 'start' }, 'purity tr(ρ_A²)'),
        svg('text', { class: 'lk-tick', x: right, y: height - 4, 'text-anchor': 'end' }, `qubits outside k (of ${nQubits})`)
      );

      auxSvg.replaceChildren(...parts);
      set(auxSvg, {
        'aria-label': `Subsystem purity at cut k = ${cutK}: computed ${fmt(curP, 3)}, exact proved Haar mean ${fmt(w.cut_haar_purity(cutK), 3)}.`,
      });
      return;
    }

    // Spectrum view: sorted eigenvalues lambda_1 >= ... >= lambda_r at cut k
    const r = w.cut_rank(cutK);
    const eigs = [];
    for (let j = 0; j < r; j += 1) eigs.push(w.cut_eig(cutK, j));
    const maxEig = Math.max(1 / r, ...eigs);
    const yMax = maxEig > 0.85 ? 1.05 : Math.min(1.05, Math.max(0.08, maxEig * 1.18));
    const py = (v) => bottom - (Math.min(yMax, Math.max(0, v)) / yMax) * plotH;

    for (const frac of [0, 0.25, 0.5, 0.75, 1.0]) {
      const v = yMax * frac;
      const y = py(v);
      parts.push(
        svg('line', { class: frac === 0 ? 'lk-axis' : 'tent-grid', x1: left, x2: right, y1: f1(y), y2: f1(y) }),
        svg('text', { class: 'lk-tick', x: left - 6, y: f1(y + 4), 'text-anchor': 'end' }, yMax < 0.2 ? v.toFixed(3) : v.toFixed(2))
      );
    }

    // Flat noise reference line 1 / r
    const flatY = py(1 / r);
    parts.push(
      svg('line', { class: 'tent-upper-line', x1: left, x2: right, y1: f1(flatY), y2: f1(flatY) }),
      svg('text', { class: 'tent-lbl-pure tent-lbl-bg', x: right - 4, y: f1(Math.max(top + 12, flatY - 6)), 'text-anchor': 'end' }, `flat noise 1/${r} = ${fmt(1 / r, 3)}`)
    );

    const slotW = plotW / r;
    const barW = Math.max(2, Math.min(34, slotW * 0.72));
    const stepTick = r > 16 ? 4 : r > 8 ? 2 : 1;
    eigs.forEach((lam, j) => {
      const cx = left + (j + 0.5) * slotW;
      const y = py(lam);
      const h = Math.max(lam > 1e-6 ? 1.5 : 0, bottom - y);
      if (h > 0) {
        parts.push(svg('rect', { class: `tent-spec-bar${ctrlCls}`, x: f1(cx - barW / 2), y: f1(bottom - h), width: f1(barW), height: f1(h) }));
      }
      if (j % stepTick === 0 || j === r - 1) {
        parts.push(svg('text', { class: 'lk-tick', x: f1(cx), y: bottom + 16, 'text-anchor': 'middle' }, String(j + 1)));
      }
    });

    parts.push(
      svg('path', { class: 'lk-axis', d: `M${left} ${top}V${bottom}H${right}` }),
      svg('text', { class: 'lk-tick', x: left + 4, y: 13, 'text-anchor': 'start' }, `eigenvalues λᵢ of ρ_A (rank ${r})`),
      svg('text', { class: 'lk-tick', x: right, y: height - 4, 'text-anchor': 'end' }, `sorted index i = 1..${r} at k=${cutK}`)
    );

    auxSvg.replaceChildren(...parts);
    set(auxSvg, {
      'aria-label': `Sorted reduced density matrix spectrum at cut k = ${cutK} (rank ${r}): top eigenvalue ${fmt(eigs[0] ?? 0, 3)}, flat noise ${fmt(1 / r, 3)}.`,
    });
  }

  function syncAuxLegend() {
    auxLegend.replaceChildren();
    const items = auxView === 'purity'
      ? [
          [mode === 1 ? 'is-control' : 'is-sample', mode === 1 ? 'product purity = 1 (Wasm)' : 'computed purity (Wasm)'],
          ['is-pure', 'proved Haar mean (m+n)/(mn+1)'],
          ['is-floor', 'noise floor 1/min(m, n)'],
        ]
      : [
          [mode === 1 ? 'is-control' : 'is-sample', draws > 1 && mode === 0 ? `mean sorted eigenvalues λᵢ (${draws} draws, Wasm)` : 'eigenvalues λᵢ of ρ_A (Wasm)'],
          ['is-pure', 'flat uniform noise 1/min(m, n)'],
        ];
    for (const [cls, text] of items) {
      const li = el('li');
      li.append(el('span', `tent-swatch ${cls}`), el('span', '', text));
      auxLegend.append(li);
    }
  }

  /* ---------------------------------------------------------------- state update */

  function update(resample = true) {
    modeChoice.show(mode);
    qubitChoice.show(nQubits);
    drawChoice.show(draws);
    unitChoice.show(units);
    auxToggle.show(auxView);
    put(seedPill, `SEED ${seed}`);

    if (resample) {
      w.configure_and_run(nQubits, draws, seed, mode);
    }

    const m = w.cut_m(cutK);
    const n = w.cut_n(cutK);
    const r = w.cut_rank(cutK);
    put(kValEl, `k = ${cutK} of ${nQubits} outside (m = ${m}, n = ${n})`);
    if (Number(kInput.value) !== cutK) kInput.value = String(cutK);

    const sMean = w.cut_entropy_mean(cutK);
    const sStd = w.cut_entropy_std(cutK);
    const pMean = w.cut_purity_mean(cutK);
    const haarP = w.cut_haar_purity(cutK);
    const upper = w.cut_upper_bound(cutK);
    const tentLo = w.cut_tent_lower(cutK);
    const sharpLo = w.cut_sharp_lower(cutK);
    const pageRef = w.cut_page_ref(cutK);
    const uLbl = unitName();

    const isBoundary = cutK === 0 || cutK === nQubits;
    const isSixWitness = nQubits === 6 && (cutK === 1 || cutK === 3 || cutK === 5);

    const v = facts.values;
    put(
      v.entropy,
      mode === 0 && draws > 1 && !isBoundary ? `${fmtE(sMean, 3)} ± ${fmtE(sStd, 3)} ${uLbl}` : `${fmtE(sMean, 3)} ${uLbl}`
    );
    v.entropy.className = mode === 1 && !isBoundary ? 'is-bad' : 'is-good';

    put(
      v.band,
      isBoundary ? `0 ${uLbl} (boundary)` : `${fmtE(tentLo, 2)}–${fmtE(upper, 2)} ${uLbl}`
    );
    v.band.className = '';

    put(v.sharp, `${fmtE(sharpLo, 3)} ${uLbl}`);
    v.sharp.className = '';

    put(v.page, `${fmtE(pageRef, 3)} ${uLbl}`);
    v.page.className = '';

    put(v.purity, `${fmt(pMean, 3)} vs ${fmt(haarP, 3)}`);
    v.purity.className = mode === 1 && !isBoundary ? 'is-bad' : 'is-good';

    const aboveSharp = sMean >= sharpLo - 1e-12 && sMean <= upper + 1e-12;
    const inTentBand = sMean >= tentLo - 1e-12 && sMean <= upper + 1e-12;
    if (isBoundary) {
      put(v.check, 'EXACT BOUNDARY');
      v.check.className = 'is-good';
    } else if (mode === 1) {
      put(v.check, 'BELOW BAND (CONTROL)');
      v.check.className = 'is-bad';
    } else if (aboveSharp) {
      put(v.check, 'ABOVE DEFICIT LOWER');
      v.check.className = 'is-good';
    } else if (inTentBand) {
      put(v.check, draws === 1 ? 'IN BAND (DRAW DIP)' : 'IN BAND (MEAN DIP)');
      v.check.className = 'is-warn';
    } else {
      put(v.check, draws === 1 ? 'BELOW MEAN (DRAW)' : 'BELOW MEAN (SAMPLE)');
      v.check.className = 'is-warn';
    }

    sampleSwatch.className = `tent-swatch ${mode === 1 ? 'is-control' : 'is-sample'}`;
    put(sampleLegText, mode === 1 ? 'product state S = 0 (Wasm)' : draws > 1 ? `mean of ${draws} draws (Wasm)` : 'single random draw (Wasm)');
    put(auxTitle, auxView === 'purity' ? 'PURITY tr(ρ_A²) ACROSS CUTS' : `EIGENSPECTRUM OF ρ_A AT k = ${cutK}`);
    syncAuxLegend();

    statusMsg.classList.toggle('is-control', mode === 1);
    const witnessNote = isSixWitness ? ` Dimensions ${m}×${n} match a pinned 6-qubit Lean witness.` : '';
    if (mode === 1) {
      if (isBoundary) {
        put(
          statusMsg,
          `Product-state control (|0…0⟩, N = ${nQubits}, cut k = ${cutK}, m = ${m}, n = ${n}): at a trivial boundary cut every pure state has S = 0 ${uLbl} and purity = 1.000. Move k to an interior cut (1 to ${nQubits - 1}) to see the product state break the Haar lower bounds.`
        );
      } else {
        put(
          statusMsg,
          `Product-state control breaks unitary invariance (|0…0⟩, N = ${nQubits}, cut k = ${cutK}, m = ${m}, n = ${n}): computed S = 0.000 ${uLbl} and purity = 1.000, falling strictly below the proved Haar purity-deficit lower bound (${fmtE(sharpLo, 3)} ${uLbl}) and Haar mean purity (${fmt(haarP, 3)}).${witnessNote}`
        );
      }
    } else if (isBoundary) {
      put(
        statusMsg,
        `Haar-random pure state (N = ${nQubits}, cut k = ${cutK}, m = ${m}, n = ${n}, seed ${seed}): at an empty or full cut the subsystem is trivial or pure, so S = 0.000 ${uLbl} and purity = 1.000 exactly, matching the proved boundary clauses.`
      );
    } else {
      const drawDesc = draws === 1
        ? `Single random draw (N = ${nQubits}, cut k = ${cutK}, m = ${m}, n = ${n}, seed ${seed})`
        : `Average of ${draws} random draws (N = ${nQubits}, cut k = ${cutK}, m = ${m}, n = ${n}, seed ${seed})`;
      const meanClause = aboveSharp
        ? `sits above the proved mean purity-deficit lower bound (${fmtE(sharpLo, 3)} ${uLbl}) and below the ceiling (${fmtE(upper, 3)} ${uLbl})`
        : inTentBand
          ? `sits inside the proved mean tent band [${fmtE(tentLo, 3)}, ${fmtE(upper, 3)}] ${uLbl} while dipping below the mean purity-deficit lower bound (${fmtE(sharpLo, 3)} ${uLbl}) by finite-sample scatter`
          : `dipped below the proved mean tent band [${fmtE(tentLo, 3)}, ${fmtE(upper, 3)}] ${uLbl} by finite-sample scatter`;
      const qualifier = draws === 1
        ? 'The Lean theorems bound the ensemble mean over Haar states, not individual draws, though in Wasm single draws tend to stay near the computed Page (1993) reference = '
        : 'Computed ensemble average tracks the proved mean bounds and computed Page (1993) reference = ';
      put(
        statusMsg,
        `${drawDesc}: computed S = ${fmtE(sMean, 3)} ${uLbl} ${meanClause}. ${qualifier}${fmtE(pageRef, 3)} ${uLbl}; sample purity ${fmt(pMean, 3)} vs exact Haar mean ${fmt(haarP, 3)} (rank ${r}).${witnessNote}`
      );
    }

    drawTent();
    drawAux();
  }

  update(true);
  const observer = kit.sized([tentSvg, auxSvg], (node) => {
    if (node === tentSvg) drawTent();
    else drawAux();
  });

  return {
    setPaused() {},
    destroy() {
      observer.disconnect();
    },
  };
}
