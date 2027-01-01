// #lab/law: quantum work fluctuations, Jarzynski-Tasaki equality, second law on average, and exponential tail bound
// for finite-dimensional isolated unitary systems vs an unconditional ground-state reset control. All arithmetic and seeded
// Monte Carlo draws run in lab_law.wasm.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const { el, svg, tip, put, set, button, card, row, choice } = kit;

const MODULE = 'PhysProof.Foundations.InformationThermodynamics.JarzynskiTasakiEquality';
const DEFAULT_SEED = 20261231;
const WASM_TAG = 'COMPUTED IN WASM';
const SIM_TAG = 'SIMULATED IN WASM';

const THEOREMS = [
  [
    'jarzynski_tasaki_equality_second_law_and_tail',
    '0 < Z₀; TPM joint probability formula; ∑ P = 1; ⟨e^(−βW)⟩ = Z₁/Z₀ = e^(−βΔF); ⟨W⟩ = Tr(U ρ_β Uᴴ H₁) − Tr(ρ_β H₀); ΔF ≤ ⟨W⟩; and ∀ x, P(W ≤ ΔF − x) ≤ e^(−βx)',
    'Finite nonempty α, β > 0, diagonalized Hamiltonians H₀ and H₁, isolated unitary evolution CPTPMap.ofUnitary U',
    'Jarzynski-Tasaki equality, second law on average, and Markov violation tail bound for any finite-dimensional isolated unitary quantum system starting in thermal (Gibbs) equilibrium at positive inverse temperature β > 0 with two-point energy measurements (Tasaki Sec. 2 Eqs. 2.4–2.9, single-temperature β̃ = β).',
    'If a finite quantum system starts in positive-temperature thermal equilibrium, is pushed unitarily in isolation, and has its energy measured before and after, single runs can cost less work than ΔF, yet average work never falls below ΔF and the chance of landing at or below ΔF − x stays at or below exp(−βx).',
  ],
  [
    'jarzynski_two_level_witness_and_controls',
    'At fixed β = 1, E₀ = [0, 1], E₁ = [0, 2]: Hadamard Qubit.H has ⟨e^(−W)⟩ = Z₁/Z₀ = e^(−ΔF), ΔF < ⟨W⟩, P(W < ΔF) = 1/2, and 0 < P(W ≤ ΔF − 1/2) < e^(−1/2). Non-unitary non-unital groundResetChannel sums to 1, gives ⟨e^(−W)⟩ = 2/Z₀ ≠ Z₁/Z₀, ⟨W⟩ < ΔF, and e^(−1/10) < P(W ≤ ΔF − 1/10)',
    'Explicit fixed 2-level witness (β = 1, E₀ = [0, 1], E₁ = [0, 2], Qubit.H) and unconditional non-unital reset control (groundResetChannel)',
    'Concrete fixed-parameter witness (β = 1, E₀ = [0, 1], E₁ = [0, 2]) where strict single-run violations (50%) coexist with the Jarzynski equality, second law on average, and tail bound, while an unconditional non-unital ground-state reset breaks equality, second law, and tail bound.',
    'A fixed two-level check (β = 1, E₀ = [0, 1], E₁ = [0, 2]): half of Hadamard runs beat the second law on a single try while equality, average work, and the tail bound hold, whereas resetting to the ground state breaks isolation and breaks all three laws.',
  ],
];

const fmt = (v, digits = 3) => {
  const s = Math.abs(v) < 10 ** -(digits + 1) ? (0).toFixed(digits) : v.toFixed(digits);
  return s.replace('-', '−');
};
const pct = (p, digits = 1) => `${(100 * p).toFixed(digits).replace('-', '−')}%`;
const whole = (n) => Math.round(n).toLocaleString('en-US').replace('-', '−');
const thetaLabel = (theta) => {
  const frac = theta / Math.PI;
  const tag = frac < 0.04 ? 'slow / no mix' : Math.abs(frac - 0.5) < 0.04 ? 'half-mix' : frac > 0.96 ? 'full swap' : 'partial mix';
  return `${frac.toFixed(2)}π (${tag})`;
};

export async function mountLabPanel(container, { onOpenSource } = {}) {
  kit.styles('lab_law');
  const w = await kit.core('lab_law');

  let levels = 2;
  let protocol = 0; // 0 = isolated unitary push, 1 = unconditional ground-state reset
  let beta = 1.0;
  let gap = 2.0;
  let theta = Math.PI / 2;
  let trials = 2000;
  let seed = DEFAULT_SEED;

  /* ---------------------------------------------------------------- Card 1: plain intro first, zero Lean names */

  const introCard = card('THE EXPERIMENT IN PLAIN WORDS');
  const intro = el(
    'p',
    'law-intro',
    'Assuming a finite-dimensional isolated quantum system starts in thermal equilibrium at positive inverse temperature β > 0, is pushed unitarily, and has its energy measured before and after, the energy difference is the work W of that run. Single runs can break the second law by taking less work than the free-energy change ΔF, yet the exact average work stays at or above ΔF and the probability of landing at or below ΔF − x stays at or below exp(−βx) for every margin x. This theorem applies strictly to finite-dimensional isolated quantum systems pushed unitarily from single-temperature (β > 0) thermal equilibrium with two-point energy measurements; it excludes open baths, measurement feedback, and black-hole horizons.'
  );
  const verdict = el('dl', 'lk-verdict');
  for (const [kind, name, text, parts] of [
    [
      'is-warn',
      'SINGLE RUNS CAN BREAK IT',
      'Individual tries can finish below the free-energy change (W < ΔF). In the fixed two-level half-mix witness (β = 1, E₀ = [0, 1], E₁ = [0, 2]), exactly half of all runs break the second law on their own.',
      ['Single-run fluctuations', 'PROVED IN LEAN (E0)', 'jarzynski_two_level_witness_and_controls proves tpmStrictViolationProb = 1/2 at β = 1, E₀ = [0, 1], E₁ = [0, 2] under Qubit.H.', 'A single microscopic push can come out ahead of the free-energy cost by luck.'],
    ],
    [
      'is-yes',
      'AVERAGE & TAIL STAY BOUNDED',
      'Assuming finite isolated unitary driving from positive-temperature (β > 0) equilibrium with two-point energy measurements, exact average work stays at or above ΔF (⟨W⟩ ≥ ΔF), ⟨e^(−βW)⟩ = e^(−βΔF), and P(W ≤ ΔF − x) stays at or below e^(−βx).',
      ['Average work and exponential tail', 'PROVED IN LEAN (E0)', 'jarzynski_tasaki_equality_second_law_and_tail proves ⟨e^(−βW)⟩ = Z₁/Z₀ = e^(−βΔF), ΔF ≤ ⟨W⟩, and ∀ x, P(W ≤ ΔF − x) ≤ e^(−βx) for β > 0.', 'Lucky runs never win on average, and big undercuts stay at or below the exponential ceiling.'],
    ],
    [
      'is-no',
      'BREAK ISOLATION, BREAK THE LAWS',
      'Unconditional ground-state reset breaks unitary isolation: in the pinned two-level control (β = 1, E₀ = [0, 1], E₁ = [0, 2]), average work drops below ΔF, the exponential equality fails, and the violation tail exceeds e^(−βx).',
      ['Non-unital ground-state reset control', 'PROVED IN LEAN (E0)', 'jarzynski_two_level_witness_and_controls proves groundResetChannel is non-unitary and non-unital, gives ⟨e^(−W)⟩ = 2/Z₀ ≠ Z₁/Z₀, ⟨W⟩ < ΔF, and breaks the tail bound at x = 1/10 for β = 1, E₀ = [0, 1], E₁ = [0, 2].', 'Once an outside bath or reset channel cools the system to its ground state, the isolated-system rules can fail.'],
    ],
    [
      'is-claim',
      'QUALIFIERS & GRADE (E0)',
      'Finite-dimensional isolated unitary quantum systems starting in positive-temperature (β > 0) thermal equilibrium with two-point energy measurements only. Excludes open baths, measurement feedback, and black-hole horizons. All tries and plots below are computed in Wasm, never proved.',
      ['Scope and evidence grade', 'GRADE E0 · MATH THEOREM', 'Pure mathematical physics theorem (E0) in JarzynskiTasakiEquality.lean over finite nonempty α with β > 0 and unitary evolution. Browser plots use IEEE-754 floating point in lab_law.wasm.', 'What the theorem actually covers, and what the interactive simulator computes in your browser.'],
    ],
  ]) {
    const term = tip(el('dt', kind, name), ...parts);
    term.tabIndex = 0;
    verdict.append(term, el('dd', '', text));
  }
  introCard.append(intro, verdict);

  /* ---------------------------------------------------------------- Card 2: interactive experiment */

  const labCard = card('QUANTUM WORK EXPERIMENT · COMPUTED IN WASM');

  const protoChoice = choice(
    'law-proto',
    'Protocol',
    [
      ['0', 'ISOLATED PUSH (UNITARY)', ['Isolated quantum push', 'PROTOCOL', 'Unitary evolution CPTPMap.ofUnitary U(θ) on a closed finite-dimensional system starting in a thermal state.', 'No outside feedback or bath during the push: the theorem applies here.']],
      ['1', 'GROUND-STATE RESET (NON-UNITAL)', ['Unconditional ground-state reset', 'BREAKS ISOLATION', 'Non-unital replacement channel sending every state to the ground level |0⟩ (groundResetChannel on 2 levels, zero measurement feedback).', 'An unconditional cooling channel resets the system to its lowest energy, breaking isolation (and breaking equality, second law, and tail bound in the pinned β = 1, E₀ = [0, 1], E₁ = [0, 2] control).']],
    ],
    (val) => {
      protocol = Number(val);
      update(true);
    }
  );

  const sizeChoice = choice(
    'law-levels',
    'Quantum levels',
    [
      ['2', '2 LEVELS', ['Two-level system', 'SYSTEM SIZE', 'Initial energies E₀ = [0, 1], final energies E₁ = [0, E₁]. Matches the pinned two-level witness when β = 1 and E₁ = 2.', 'One quantum bit with a ground level and one excited level.']],
      ['4', '4 LEVELS', ['Four-level system', 'SYSTEM SIZE', 'Two-qubit ladder E₀ = [0, 1, 2, 3], E₁ = [0, E₁, 2E₁, 3E₁] driven by tensor unitary U₂(θ) ⊗ U₂(θ).', 'Two quantum bits pushed together, giving up to sixteen distinct work outcomes and a richer step curve.']],
    ],
    (val) => {
      levels = Number(val);
      update(true);
    }
  );

  const presetRow = row(
    button(
      'SLOW (0)',
      () => {
        protocol = 0;
        theta = 0;
        update(true);
      },
      ['Slow adiabatic push', 'PRESET', 'Sets θ = 0 (identity unitary U = I, no level transitions) while keeping β and E₁.', 'Stretches the energy levels gently without jumping between them.'],
      'law-preset-slow'
    ),
    button(
      'HALF-MIX (π/2)',
      () => {
        levels = 2;
        protocol = 0;
        beta = 1.0;
        gap = 2.0;
        theta = Math.PI / 2;
        update(true);
      },
      ['Two-level half-mix witness', 'PRESET', 'Sets 2 levels, isolated unitary push, β = 1, E₀ = [0, 1], E₁ = [0, 2], θ = π/2 (Hadamard). Exact P(W < ΔF) = 1/2.', 'Loads the exact two-level witness where half of all runs break the second law while averages and tail stay bounded.'],
      'law-preset-witness'
    ),
    button(
      'SWAP (π)',
      () => {
        protocol = 0;
        theta = Math.PI;
        update(true);
      },
      ['Full population swap', 'PRESET', 'Sets θ = π (Pauli X swap on 2 levels, X ⊗ X on 4 levels) in isolated unitary mode.', 'Flips every energy level from low to high and high to low.'],
      'law-preset-swap'
    ),
    button(
      'BREAK ISOLATION',
      () => {
        levels = 2;
        protocol = 1;
        beta = 1.0;
        gap = 2.0;
        theta = Math.PI / 2;
        update(true);
      },
      ['Break isolation with ground-state reset', 'PRESET', 'Sets 2 levels, β = 1, E₀ = [0, 1], E₁ = [0, 2], and switches on unconditional ground-state reset (groundResetChannel control).', 'Turns on unconditional ground-state reset so you can watch the average drop below ΔF and the tail cross above e^(−βx).'],
      'law-preset-reset'
    )
  );

  function makeSlider(id, label, min, max, step, get, setVal, format, technical, plain) {
    const wrap = el('label', 'law-slider');
    const head = el('span', 'law-slider-head');
    const valEl = el('span', 'law-slider-val');
    valEl.id = `${id}-val`;
    head.append(el('span', '', label), valEl);
    const input = el('input');
    Object.assign(input, { type: 'range', id, min, max, step, value: String(get()) });
    input.setAttribute('aria-label', label);
    input.addEventListener('input', () => {
      setVal(Number(input.value));
      update(true);
    });
    wrap.append(head, input);
    tip(wrap, label, 'CONTROL', technical, plain);
    return {
      node: wrap,
      sync: () => {
        const cur = get();
        if (Math.abs(Number(input.value) - cur) > 1e-6) input.value = String(cur);
        put(valEl, format(cur));
      },
    };
  }

  const thetaSlider = makeSlider(
    'law-theta',
    'Drive mixing angle θ',
    0,
    Math.PI,
    0.01,
    () => theta,
    (v) => { theta = v; },
    (v) => (protocol === 1 ? `${thetaLabel(v)} · overridden by reset` : thetaLabel(v)),
    'Unitary rotation angle θ ∈ [0, π]: transition probabilities cos²(θ/2) and sin²(θ/2) per qubit. θ = 0 is identity, θ = π/2 is Hadamard, θ = π is full swap.',
    'Controls how strongly the drive scrambles energy levels from slow (0) through half-mix (π/2) to a full flip (π).'
  );
  const betaSlider = makeSlider(
    'law-beta',
    'Inverse temperature β',
    0.2,
    3.0,
    0.05,
    () => beta,
    (v) => { beta = v; },
    (v) => `β = ${fmt(v, 2)}  (T = ${fmt(1 / v, 2)})`,
    'Inverse temperature β = 1/(k_B T) > 0 of the starting thermal (Gibbs) state and the tail exponent exp(−βx).',
    'Higher β means a colder start and a steeper exponential ceiling on second-law violations.'
  );
  const gapSlider = makeSlider(
    'law-gap',
    'Final energy gap E₁',
    0.4,
    3.6,
    0.1,
    () => gap,
    (v) => { gap = v; },
    (v) => `E₁ = ${fmt(v, 1)}  (initial gap E₀ = 1.0)`,
    'Spacing of the final Hamiltonian eigenvalues E₁(m) = m·E₁ relative to initial spacing E₀(n) = n. E₁ = 2 matches the pinned two-level witness.',
    'How far apart the energy levels are after the push. Larger gaps raise the free-energy cost ΔF.'
  );

  const slidersBox = el('div', 'law-sliders');
  slidersBox.append(thetaSlider.node, betaSlider.node, gapSlider.node);

  const seedPill = tip(
    el('span', 'law-seed-pill', `SEED ${seed}`),
    'Deterministic PRNG seed',
    SIM_TAG,
    'Seed passed into xoshiro256++ (initialized via splitmix64) inside lab_law.wasm. Re-running the same seed reproduces identical counts.',
    'Fixed starting number for the browser random generator so any try can be repeated identically.'
  );
  seedPill.id = 'law-seed';
  seedPill.tabIndex = 0;

  const newSeedBtn = button(
    'NEW SEED',
    () => {
      seed = (seed + 1) >>> 0 || 1;
      update(true);
    },
    ['New random seed', SIM_TAG, 'Advances the deterministic xoshiro256++ seed by 1 and re-samples in lab_law.wasm.', 'Draws a fresh independent batch of random tries.'],
    'law-new-seed'
  );
  const run2kBtn = button(
    'RUN 2,000 TRIES',
    () => {
      trials = 2000;
      update(true);
    },
    ['Run 2,000 simulated tries', SIM_TAG, 'Runs 2,000 independent two-point energy measurement draws in lab_law.wasm with the current seed.', 'Simulates 2,000 pushes in your browser.'],
    'law-run-2000'
  );
  const run10kBtn = button(
    'RUN 10,000 TRIES',
    () => {
      trials = 10000;
      update(true);
    },
    ['Run 10,000 simulated tries', SIM_TAG, 'Runs 10,000 independent two-point energy measurement draws in lab_law.wasm with the current seed.', 'Simulates 10,000 pushes in your browser for tighter sample averages.'],
    'law-run-10000'
  );
  const seedBar = el('div', 'law-seed-bar');
  seedBar.append(seedPill, newSeedBtn, run2kBtn, run10kBtn);

  const protoRow = el('div', 'law-ctrl-row');
  protoRow.append(el('span', 'law-ctrl-label', 'PROTOCOL'), protoChoice);
  const sizeRow = el('div', 'law-ctrl-row');
  sizeRow.append(el('span', 'law-ctrl-label', 'SYSTEM'), sizeChoice);
  const presetsWrap = el('div', 'law-ctrl-row');
  presetsWrap.append(el('span', 'law-ctrl-label', 'PRESETS'), presetRow);

  const controlsCol = el('div', 'lk-box');
  controlsCol.append(protoRow, sizeRow, presetsWrap, slidersBox, seedBar);

  const facts = kit.facts('law', [
    ['mean', 'MEAN WORK ⟨W⟩ vs ΔF', SIM_TAG, 'Sample mean ⟨W⟩ over simulated tries compared with exact free-energy difference ΔF = −ln(Z₁/Z₀)/β computed in lab_law.wasm.', 'Average work spent per push versus the free-energy cost. Isolated pushes keep ⟨W⟩ ≥ ΔF.'],
    ['expw', '⟨e^(−βW)⟩ vs e^(−βΔF)', SIM_TAG, 'Sample exponential work average ⟨e^(−βW)⟩ compared with exact Z₁/Z₀ = e^(−βΔF). Under unitary evolution they match up to Monte Carlo scatter; reset breaks the equality.', 'Exponential work average compared with the exact equilibrium ratio.'],
    ['viol', 'RUNS WITH W < ΔF', SIM_TAG, 'Empirical fraction and count of simulated tries where W < ΔF (individual second-law violations), computed in lab_law.wasm.', 'How many individual tries broke the second law by costing less work than ΔF.'],
    ['tail', 'TAIL CEILING e^(−βx)', WASM_TAG, 'Checks max over x ≥ 0 of exact P(W ≤ ΔF − x) − e^(−βx) in lab_law.wasm. Always ≤ 0 for isolated unitary pushes; positive when ground-state reset exceeds the ceiling.', 'Whether the exact violation tail stays at or below the exponential ceiling everywhere.'],
    ['exactw', 'EXACT ⟨W⟩ / ΔF', WASM_TAG, 'Exact discrete sum ⟨W⟩ = ∑ P(n,m)(E₁(m) − E₀(n)) and ΔF computed in IEEE-754 floating point inside lab_law.wasm.', 'Exact average work and free-energy change for the current settings, before sampling noise.'],
    ['ratio', 'EXACT ⟨e^(−βW)⟩ / Z₁/Z₀', WASM_TAG, 'Exact discrete sum ⟨e^(−βW)⟩ alongside Z₁/Z₀ = e^(−βΔF) in lab_law.wasm. Identical for every isolated unitary push; 2/Z₀ (or 4/Z₀) for ground reset.', 'Exact exponential average versus Z₁/Z₀. Watch them lock together for every unitary angle θ, and split under reset.'],
  ]);

  const statusMsg = el('p', 'lk-message law-status');
  statusMsg.id = 'law-status';
  statusMsg.setAttribute('role', 'status');

  const readoutsCol = el('div', 'lk-box');
  readoutsCol.append(facts.box, statusMsg);

  const controlsGrid = el('div', 'law-controls-grid');
  controlsGrid.append(controlsCol, readoutsCol);

  /* ---------------------------------------------------------------- two live SVG charts */

  const histBox = el('div', 'law-chart-card');
  const histHead = el('div', 'law-chart-head');
  histHead.append(el('span', 'law-chart-title', 'WORK DISTRIBUTION W'), el('span', 'law-chart-sub', 'SIMULATED & EXACT IN WASM'));
  const histSvg = svg('svg', { class: 'lk-svg law-svg', id: 'law-hist-chart', role: 'img', 'aria-label': 'Histogram of two-point measurement work outcomes W with ΔF and mean work markers' });
  tip(histSvg, 'Work distribution W', SIM_TAG, 'Filled bars show empirical fractions from lab_law.wasm xoshiro256++ tries; white caps mark exact discrete probabilities. Amber/red bars are single-run second-law violations (W < ΔF).', 'Each bar shows how often a work value came up. Bars left of the green ΔF line broke the second law on that single try.');
  const histLegend = el('ul', 'law-legend');
  for (const [cls, text] of [
    ['is-viol', 'W < ΔF (breaks 2nd law)'],
    ['is-ok', 'W ≥ ΔF'],
    ['is-cap', 'exact probability'],
    ['is-pure', 'ΔF'],
    ['is-bad', 'breach / ⟨W⟩ < ΔF'],
  ]) {
    const li = el('li');
    li.append(el('span', `law-swatch ${cls}`), el('span', '', text));
    histLegend.append(li);
  }
  histBox.append(histHead, histSvg, histLegend);

  const tailBox = el('div', 'law-chart-card');
  const tailHead = el('div', 'law-chart-head');
  tailHead.append(el('span', 'law-chart-title', 'VIOLATION TAIL P(W ≤ ΔF − x) vs e^(−βx)'), el('span', 'law-chart-sub', 'COMPUTED IN WASM'));
  const tailSvg = svg('svg', { class: 'lk-svg law-svg', id: 'law-tail-chart', role: 'img', 'aria-label': 'Empirical and exact violation tail probabilities compared with exponential ceiling exp(-beta x)' });
  tip(tailSvg, 'Exponential violation tail bound', WASM_TAG, 'Step curves show the empirical (solid) and exact (dashed) fraction of runs with W ≤ ΔF − x against the theoretical ceiling e^(−βx) (green). Ground-state reset can push the step curve above e^(−βx) (shaded red) when the reset breaks the tail bound.', 'Fraction of runs that beat the second law by at least x. Under isolated unitary pushes the exact curve stays at or below the green exponential ceiling; ground-state reset can break above it.');
  const tailLegend = el('ul', 'law-legend');
  for (const [cls, text] of [
    ['is-pure', 'e^(−βx) ceiling'],
    ['is-ok', 'simulated tail (Wasm)'],
    ['is-dash', 'exact tail (Wasm)'],
    ['is-bad', 'above ceiling (reset)'],
  ]) {
    const li = el('li');
    li.append(el('span', `law-swatch ${cls}`), el('span', '', text));
    tailLegend.append(li);
  }
  tailBox.append(tailHead, tailSvg, tailLegend);

  const chartsRow = el('div', 'law-charts');
  chartsRow.append(histBox, tailBox);

  labCard.append(controlsGrid, chartsRow);

  /* ---------------------------------------------------------------- Card 3: collapsed theorems + credits & limits */

  const details = el('details', 'law-details');
  details.id = 'law-theorems';
  const summary = tip(
    el('summary', 'law-summary', 'THEOREM STATEMENTS, LEAN SOURCES & LITERATURE (E0 · 3 STANDARD AXIOMS)'),
    'Lean theorems and references',
    'PROVED IN LEAN (E0)',
    'Expands the exact Lean theorem statements, hypotheses, axiom closure [propext, Classical.choice, Quot.sound], and primary paper links (Jarzynski 1997, Tasaki 2000).',
    'Open to inspect the exact formal theorem names, hypotheses, and original physics papers.'
  );
  const proofPanel = kit.proved(
    'Two-point energy measurement equality, second law on average, and Markov violation tail bound for finite-dimensional isolated unitary systems starting in thermal (Gibbs) equilibrium at positive inverse temperature β > 0 (Tasaki Sec. 2 Eqs. 2.4–2.9, single-temperature β̃ = β), with a fixed two-level Hadamard witness (β = 1, E₀ = [0, 1], E₁ = [0, 2]) and an unconditional non-unital ground-state reset control. Axioms of both theorems: [propext, Classical.choice, Quot.sound]. Evidence grade: E0 (mathematical physics theorem).',
    THEOREMS,
    kit.sources(
      [
        ['LEAN SOURCE', MODULE, 'definitions, main finite-dimensional theorem, fixed two-level witness, and non-unital reset control.', 'Open the Lean file for these theorems.'],
      ],
      [
        ['JARZYNSKI 1997', 'https://doi.org/10.1103/PhysRevLett.78.2690', 'C. Jarzynski, Nonequilibrium Equality for Free Energy Differences, Phys. Rev. Lett. 78, 2690–2693 (1997).', 'The original classical nonequilibrium work equality.'],
        ['TASAKI 2000', 'https://arxiv.org/abs/cond-mat/0009244', 'Hal Tasaki, Jarzynski Relations for Quantum Systems and Some Applications, arXiv:cond-mat/0009244 (2000), Sec. 2 Eqs. 2.4–2.9 (β̃ = β case; tail bound is a Markov corollary).', 'The quantum two-point energy measurement formulation of the Jarzynski relation.'],
      ],
      onOpenSource
    )
  );
  const detailsBody = el('div', 'law-details-body');
  detailsBody.append(proofPanel);
  details.append(summary, detailsBody);

  const computedCard = kit.list('COMPUTED IN WASM · CREDITS', 'is-numerical', [
    'Every histogram bar, tail curve, partition ratio, and sample average on this page is computed in browser IEEE-754 floating-point arithmetic inside lab_law.wasm with a deterministic xoshiro256++ generator. No Lean proof covers this Wasm code or the simulated tries.',
    'The two-level half-mix and ground-state reset presets evaluate the exact same parameters as the pinned two-level theorem; the four-level ladder and slider settings numerically illustrate the general finite-dimensional theorem.',
    'Credits: the nonequilibrium work equality was introduced by C. Jarzynski (Phys. Rev. Lett. 78, 2690–2693, 1997) and extended to quantum two-point energy measurements by Hal Tasaki (arXiv:cond-mat/0009244, 2000, Sec. 2 Eqs. 2.4–2.9, β̃ = β); the exponential tail bound is a Markov-inequality corollary.',
  ]);
  const limitsCard = kit.list('NOT COVERED & PHYSICAL QUALIFIERS', '', [
    'Scope (E0 math theorem): applies strictly to finite-dimensional isolated quantum systems evolving unitarily from a single-temperature (β > 0) thermal (Gibbs) initial state with two-point projective energy measurements.',
    'Excludes measurement feedback (such as Maxwell-demon or Sagawa–Ueda protocols), open thermal baths during the drive, and non-unital channels: in the pinned β = 1, E₀ = [0, 1], E₁ = [0, 2] control, unconditional ground-state reset breaks average work, exponential equality, and the tail bound (though at other slider settings it may break only the equality).',
    'Excludes infinite-dimensional Hilbert spaces, continuous spectra, quantum field theory, and black-hole horizons.',
    'Does not cover coherent work definitions without projective measurements, nor real experimental detector noise or empirical calibration.',
  ]);

  const root = el('div', 'lk-root law-root');
  root.append(introCard, labCard, details, kit.pair(computedCard, limitsCard));
  container.replaceChildren(root);

  /* ---------------------------------------------------------------- drawing helpers */

  const f1 = (v) => v.toFixed(1);

  function drawHistogram() {
    const width = histSvg.clientWidth;
    const height = histSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(histSvg, { viewBox: `0 0 ${width} ${height}` });

    const count = w.bin_count();
    const total = Math.max(1, w.emp_trials());
    const bins = [];
    for (let i = 0; i < count; i += 1) {
      bins.push({
        work: w.bin_work(i),
        prob: w.bin_prob(i),
        hits: w.bin_hits(i),
        frac: w.bin_hits(i) / total,
      });
    }
    const df = w.delta_f();
    const meanW = w.emp_mean_work();
    const broken = protocol === 1;

    const left = 42;
    const right = width - 14;
    const top = 34;
    const bottom = height - 38;
    const plotW = Math.max(20, right - left);
    const plotH = Math.max(20, bottom - top);

    const wValues = bins.map((b) => b.work);
    const lo = Math.min(...wValues, df, meanW);
    const hi = Math.max(...wValues, df, meanW);
    let minGap = 1.0;
    for (let i = 1; i < bins.length; i += 1) {
      const g = bins[i].work - bins[i - 1].work;
      if (g > 1e-6 && g < minGap) minGap = g;
    }
    const pad = Math.max(0.5, minGap * 0.65);
    const xMin = lo - pad;
    const xMax = hi + pad;
    const px = (v) => left + ((v - xMin) / Math.max(1e-6, xMax - xMin)) * plotW;

    const peak = Math.max(0.2, ...bins.map((b) => Math.max(b.prob, b.frac)));
    const yMax = peak > 0.85 ? 1.05 : Math.min(1.05, Math.ceil((peak * 10 + 0.7)) / 10);
    const py = (v) => bottom - (Math.min(yMax, Math.max(0, v)) / yMax) * plotH;

    const parts = [];

    // Y gridlines
    const yStep = yMax > 0.7 ? 0.25 : yMax > 0.35 ? 0.1 : 0.05;
    for (let v = 0; v <= yMax + 1e-9; v += yStep) {
      if (v > 1.001) break;
      const y = py(v);
      parts.push(
        svg('line', { class: v === 0 ? 'lk-axis' : 'law-grid', x1: left, x2: right, y1: f1(y), y2: f1(y) }),
        svg('text', { class: 'lk-tick', x: left - 6, y: f1(y + 4), 'text-anchor': 'end' }, `${Math.round(v * 100)}%`)
      );
    }

    // Violation zone W < ΔF
    const dfX = Math.max(left, Math.min(right, px(df)));
    if (dfX > left + 1) {
      parts.push(svg('rect', { class: `law-viol-zone${broken ? ' is-broken' : ''}`, x: left, y: top, width: f1(dfX - left), height: f1(plotH) }));
    }

    // Bar width capped against neighbor spacing
    let barW = Math.min(34, Math.max(10, (plotW / Math.max(4, bins.length)) * 0.5));
    for (let i = 1; i < bins.length; i += 1) {
      const dx = px(bins[i].work) - px(bins[i - 1].work);
      if (dx > 1) barW = Math.min(barW, Math.max(6, dx * 0.72));
    }

    // Bars & exact caps
    let lastTickX = -1e9;
    for (const b of bins) {
      const cx = px(b.work);
      const isViol = b.work < df - 1e-12;
      const yEmp = py(b.frac);
      const hEmp = Math.max(b.hits > 0 ? 1.5 : 0, bottom - yEmp);
      if (hEmp > 0) {
        parts.push(
          svg('rect', {
            class: `law-bar ${isViol ? (broken ? 'is-bad' : 'is-viol') : 'is-ok'}`,
            x: f1(cx - barW / 2),
            y: f1(bottom - hEmp),
            width: f1(barW),
            height: f1(hEmp),
          })
        );
      }
      if (b.prob > 1e-6) {
        const yExact = py(b.prob);
        parts.push(
          svg('line', { class: 'law-exact-cap', x1: f1(cx - barW / 2 - 2), x2: f1(cx + barW / 2 + 2), y1: f1(yExact), y2: f1(yExact) }),
          svg('circle', { class: 'law-exact-dot', cx: f1(cx), cy: f1(yExact), r: 2.4 })
        );
      }
      if (cx - lastTickX >= 28 && cx >= left + 4 && cx <= right - 4) {
        const lbl = Math.abs(b.work - Math.round(b.work)) < 1e-6 ? String(Math.round(b.work)).replace('-', '−') : fmt(b.work, 1);
        parts.push(
          svg('line', { class: 'lk-axis', x1: f1(cx), x2: f1(cx), y1: bottom, y2: bottom + 4 }),
          svg('text', { class: 'lk-tick', x: f1(cx), y: bottom + 16, 'text-anchor': 'middle' }, lbl)
        );
        lastTickX = cx;
      }
    }

    // Axes
    parts.push(svg('path', { class: 'lk-axis', d: `M${left} ${top}V${bottom}H${right}` }));
    parts.push(svg('text', { class: 'lk-tick', x: right, y: height - 4, 'text-anchor': 'end' }, 'work W = E₁ − E₀'));

    // ΔF and ⟨W⟩ vertical markers + collision-free labels
    const meanX = Math.max(left, Math.min(right, px(meanW)));
    const meanBad = meanW < df - 1e-9;
    parts.push(
      svg('line', { class: 'law-df-line', x1: f1(dfX), x2: f1(dfX), y1: top, y2: bottom }),
      svg('line', { class: `law-mean-line${meanBad ? ' is-bad' : ''}`, x1: f1(meanX), x2: f1(meanX), y1: top, y2: bottom })
    );

    const anchorFor = (x) => (x < left + 46 ? 'start' : x > right - 46 ? 'end' : 'middle');
    const close = Math.abs(meanX - dfX) < 88;
    const dfLblY = close ? 12 : 16;
    const meanLblY = close ? 26 : 16;
    parts.push(
      svg('text', { class: 'law-lbl-pure law-lbl-bg', x: f1(Math.max(left + 4, Math.min(right - 4, dfX))), y: dfLblY, 'text-anchor': anchorFor(dfX) }, `ΔF=${fmt(df, 2)}`),
      svg('text', { class: `${meanBad ? 'law-lbl-bad' : 'law-lbl-hi'} law-lbl-bg`, x: f1(Math.max(left + 4, Math.min(right - 4, meanX))), y: meanLblY, 'text-anchor': anchorFor(meanX) }, `⟨W⟩=${fmt(meanW, 2)}`)
    );

    histSvg.replaceChildren(...parts);
    set(histSvg, { 'aria-label': `Work distribution: ΔF is ${fmt(df, 2)}, simulated mean work is ${fmt(meanW, 2)}, ${pct(w.emp_strict_viol())} of tries had W < ΔF.` });
  }

  function drawTail() {
    const width = tailSvg.clientWidth;
    const height = tailSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(tailSvg, { viewBox: `0 0 ${width} ${height}` });

    const left = 42;
    const right = width - 14;
    const top = 26;
    const bottom = height - 38;
    const plotW = Math.max(20, right - left);
    const plotH = Math.max(20, bottom - top);

    const df = w.delta_f();
    const count = w.bin_count();
    const jumps = [];
    for (let i = 0; i < count; i += 1) {
      const m = df - w.bin_work(i);
      if (m > 1e-9) jumps.push(m);
    }
    jumps.sort((a, b) => a - b);
    const maxJump = jumps.length ? jumps[jumps.length - 1] : 0;
    const xMax = Math.max(1.5, Math.ceil(Math.max(maxJump + 0.35, 2.2 / beta) * 2) / 2);

    const px = (x) => left + (Math.min(xMax, Math.max(0, x)) / xMax) * plotW;
    const py = (y) => bottom - Math.min(1.02, Math.max(0, y)) * plotH;

    const parts = [];

    // Y gridlines
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      const y = py(v);
      parts.push(
        svg('line', { class: v === 0 ? 'lk-axis' : 'law-grid', x1: left, x2: right, y1: f1(y), y2: f1(y) }),
        svg('text', { class: 'lk-tick', x: left - 6, y: f1(y + 4), 'text-anchor': 'end' }, `${Math.round(v * 100)}%`)
      );
    }

    // X ticks
    const xStep = xMax <= 2.5 ? 0.5 : xMax <= 5 ? 1 : 2;
    for (let x = 0; x <= xMax + 1e-9; x += xStep) {
      const xx = px(x);
      parts.push(
        svg('line', { class: 'lk-axis', x1: f1(xx), x2: f1(xx), y1: bottom, y2: bottom + 4 }),
        svg('text', { class: 'lk-tick', x: f1(xx), y: bottom + 16, 'text-anchor': x === 0 ? 'start' : x > xMax - xStep * 0.4 ? 'end' : 'middle' }, Number(x.toFixed(1)).toString())
      );
    }

    // Exponential ceiling exp(-beta * x)
    const ceilPts = [];
    const stepsN = 96;
    for (let i = 0; i <= stepsN; i += 1) {
      const x = (xMax * i) / stepsN;
      ceilPts.push([px(x), py(w.tail_bound(x))]);
    }
    const ceilD = ceilPts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('');
    parts.push(
      svg('path', { class: 'law-ceil-fill', d: `${ceilD}L${f1(right)} ${f1(bottom)}L${f1(left)} ${f1(bottom)}Z` }),
      svg('path', { class: 'law-ceil-line', d: ceilD })
    );

    // Breach shading where empirical tail exceeds exp(-beta * x)
    const empExcess = w.emp_max_tail_excess();
    const exactExcess = w.exact_max_tail_excess();
    if (empExcess > 1e-6 || exactExcess > 1e-6) {
      const samplePts = 140;
      let seg = [];
      const flushSeg = () => {
        if (seg.length < 2) {
          seg = [];
          return;
        }
        const topEdge = seg.map(([x, hi], i) => `${i ? 'L' : 'M'}${f1(px(x))} ${f1(py(hi))}`).join('');
        const botEdge = [...seg].reverse().map(([x, , lo]) => `L${f1(px(x))} ${f1(py(lo))}`).join('');
        parts.push(svg('path', { class: 'law-breach-fill', d: `${topEdge}${botEdge}Z` }));
        seg = [];
      };
      for (let i = 0; i <= samplePts; i += 1) {
        const x = (xMax * i) / samplePts;
        const tVal = Math.max(w.emp_tail(x), w.exact_tail(x));
        const bVal = w.tail_bound(x);
        if (tVal > bVal + 1e-6) seg.push([x, tVal, bVal]);
        else flushSeg();
      }
      flushSeg();
    }

    // Build exact step path for fn(x) over breakpoints [0, ...jumps, xMax]
    const buildStep = (fn) => {
      const pts = [];
      let curY = fn(0);
      pts.push([px(0), py(curY)]);
      for (const jx of jumps) {
        if (jx > xMax) break;
        const hiY = fn(jx);
        const loY = fn(jx + 1e-6);
        pts.push([px(jx), py(hiY)]);
        if (Math.abs(loY - hiY) > 1e-9) pts.push([px(jx), py(loY)]);
        curY = loY;
      }
      pts.push([px(xMax), py(fn(xMax))]);
      return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('');
    };

    const brokenTail = exactExcess > 1e-6 || (protocol === 1 && empExcess > 1e-6);
    parts.push(
      svg('path', { class: 'law-exact-tail', d: buildStep((x) => w.exact_tail(x)) }),
      svg('path', { class: `law-emp-tail${brokenTail ? ' is-bad' : ''}`, d: buildStep((x) => w.emp_tail(x)) })
    );

    // Annotate ceiling and any breach point
    const ceilLblX = xMax * 0.52;
    const ceilLblY = Math.max(top + 14, py(w.tail_bound(ceilLblX)) - 8);
    parts.push(svg('text', { class: 'law-lbl-pure law-lbl-bg', x: f1(px(ceilLblX)), y: f1(ceilLblY), 'text-anchor': 'start' }, 'e^(−βx) ceiling'));

    if (exactExcess > 1e-6) {
      const bx = w.exact_max_tail_excess_x();
      const by = w.exact_tail(bx);
      const cx = px(bx);
      const cy = py(by);
      parts.push(
        svg('circle', { class: 'law-breach-dot', cx: f1(cx), cy: f1(cy), r: 4 }),
        svg('text', { class: 'law-lbl-bad law-lbl-bg', x: f1(Math.min(right - 4, cx + 8)), y: f1(Math.max(top + 12, cy + 4)), 'text-anchor': cx > right - 120 ? 'end' : 'start' }, `breach at x=${fmt(bx, 2)}`)
      );
    }

    parts.push(
      svg('path', { class: 'lk-axis', d: `M${left} ${top}V${bottom}H${right}` }),
      svg('text', { class: 'lk-tick', x: right, y: height - 4, 'text-anchor': 'end' }, 'violation margin x (W ≤ ΔF − x)')
    );

    tailSvg.replaceChildren(...parts);
    set(tailSvg, {
      'aria-label': exactExcess > 1e-6
        ? `Tail bound broken: at x = ${fmt(w.exact_max_tail_excess_x(), 2)}, tail exceeds exp(−βx) by ${pct(exactExcess)}.`
        : `Tail bound satisfied: exact violation tail stays at or below exp(−βx) across all margins x ≥ 0.`,
    });
  }

  /* ---------------------------------------------------------------- state update */

  function update(resample = true) {
    protoChoice.show(protocol);
    sizeChoice.show(levels);
    kit.press(run2kBtn, trials === 2000);
    kit.press(run10kBtn, trials === 10000);
    thetaSlider.sync();
    betaSlider.sync();
    gapSlider.sync();
    put(seedPill, `SEED ${seed}`);

    w.configure(levels, beta, gap, theta, protocol);
    if (resample) w.sample(trials, seed);

    const df = w.delta_f();
    const zRatio = w.exp_neg_beta_df();
    const exMean = w.exact_mean_work();
    const exExpW = w.exact_exp_work_avg();
    const exViol = w.exact_strict_viol();
    const exExcess = w.exact_max_tail_excess();
    const exExcessX = w.exact_max_tail_excess_x();

    const emMean = w.emp_mean_work();
    const emExpW = w.emp_exp_work_avg();
    const emViol = w.emp_strict_viol();
    const emViolCnt = w.emp_viol_count();
    const emN = w.emp_trials();

    const v = facts.values;
    const meanBreaks = emMean < df - 1e-9;
    put(v.mean, `${fmt(emMean, 3)} vs ${fmt(df, 3)}`);
    v.mean.className = meanBreaks ? 'is-bad' : 'is-good';

    const expBreaks = Math.abs(exExpW - zRatio) > 1e-6;
    put(v.expw, `${fmt(emExpW, 3)} vs ${fmt(zRatio, 3)}`);
    v.expw.className = expBreaks ? 'is-bad' : 'is-good';

    put(v.viol, `${pct(emViol)} (${whole(emViolCnt)}/${whole(emN)})`);
    v.viol.className = protocol === 1 ? 'is-bad' : emViol > 0 ? 'is-warn' : 'is-good';

    put(v.tail, exExcess > 1e-6 ? `BROKEN (+${pct(exExcess)})` : '≤ e^(−βx)');
    v.tail.className = exExcess > 1e-6 ? 'is-bad' : 'is-good';

    put(v.exactw, `${fmt(exMean, 4)} / ${fmt(df, 4)}`);
    v.exactw.className = exMean < df - 1e-9 ? 'is-bad' : 'is-good';

    put(v.ratio, `${fmt(exExpW, 4)} / ${fmt(zRatio, 4)}`);
    v.ratio.className = expBreaks ? 'is-bad' : 'is-good';

    statusMsg.classList.toggle('is-broken', protocol === 1);
    if (protocol === 0) {
      const sampleClause = meanBreaks
        ? `exact ⟨W⟩ = ${fmt(exMean, 3)} stayed at or above ΔF (sample mean ${fmt(emMean, 3)} dipped below ΔF by finite-sample noise)`
        : `exact ⟨W⟩ = ${fmt(exMean, 3)} and sample mean ${fmt(emMean, 3)} stayed at or above ΔF`;
      put(
        statusMsg,
        `Isolated unitary push (${levels} levels, θ = ${(theta / Math.PI).toFixed(2)}π, β = ${fmt(beta, 2)}, seed ${seed}): ${whole(emViolCnt)} of ${whole(emN)} simulated tries (${pct(emViol)}, exact ${pct(exViol)}) broke the second law on a single run (W < ΔF = ${fmt(df, 3)}). ${sampleClause}, and the exact tail stayed at or below e^(−βx) at every margin x.`
      );
    } else {
      const exactMeanBreaks = exMean < df - 1e-9;
      const meanClause = exactMeanBreaks
        ? `exact average work (${fmt(exMean, 3)}, sample ${fmt(emMean, 3)}) fell below ΔF`
        : `exact average work (${fmt(exMean, 3)}, sample ${fmt(emMean, 3)}) stayed at or above ΔF at these parameters`;
      const tailClause = exExcess > 1e-6
        ? `at x = ${fmt(exExcessX, 2)} the exact tail ${pct(w.exact_tail(exExcessX))} exceeded e^(−βx) = ${pct(w.tail_bound(exExcessX))}`
        : `the exact tail stayed at or below e^(−βx) at these parameters`;
      put(
        statusMsg,
        `Unconditional ground-state reset breaks isolation (${levels} levels, β = ${fmt(beta, 2)}, seed ${seed}): every try resets to the ground state, so ${whole(emViolCnt)} of ${whole(emN)} tries had W < ΔF = ${fmt(df, 3)}. Exact ⟨e^(−βW)⟩ = ${fmt(exExpW, 3)} broke e^(−βΔF) = ${fmt(zRatio, 3)}, ${meanClause}, and ${tailClause}.`
      );
    }

    drawHistogram();
    drawTail();
  }

  update(true);
  const observer = kit.sized([histSvg, tailSvg], (node) => {
    if (node === histSvg) drawHistogram();
    else drawTail();
  });

  return {
    setPaused() {},
    destroy() {
      observer.disconnect();
    },
  };
}
