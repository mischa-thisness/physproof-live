// The labs of #lab as one vertical list of cards. The list fills the page; with a lab open it stands beside the lab, and on phones it gives way to a bar.
// A page gets its card from its key: `CARDS` holds the words, lab_figs.js the drawing. A page without a record shows its icon, title and badge.

const el = (tag, cls = '', text = '') => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
};
const svg = (tag, attributes) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
};
/** Gives a node its rollover: title, tag, technical text, plain text. */
const explain = (node, title, tag, technical, plain) => {
  Object.assign(node.dataset, { tipTitle: title, tipTag: tag, tip: `${technical}\x1e${plain}` });
  return node;
};
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** What stands behind the result on a card. The chips above the list are the legend, and they filter it. */
export const STATUS = Object.freeze({
  proved: ['PROVED', 'c-pure', 'A Lean theorem states the result, and the kernel has checked its proof. The word after it is the grade in the headline ledger.', 'Checked line by line by a small program that accepts no gaps. “Clauses” means that named parts of the published result are proved, “special case” that a narrower statement is.'],
  data: ['DATA IN KERNEL', 'c-live', 'Published counts or fitted numbers enter Lean, and the kernel checks the statistic. Tallies and fits made outside it are not proved.', 'Real measurements went in, and the arithmetic on them is checked. Whether the measurement itself was right is not.'],
  open: ['OPEN', 'c-sorry', 'Some steps are proved, the result itself is not.', 'Work in progress or a famous unsolved problem. The card says how far it got.'],
  none: ['NO LEAN PROOF', '', 'Computed or tested outside Lean. No theorem covers the result.', 'An experiment, a simulation or a test. It can be right, but nothing here has been proved.'],
});

export const GRADE = Object.freeze({
  whole: 'WHOLE',
  clauses: 'CLAUSES',
  special: 'SPECIAL CASE',
  toy: 'TOY MODEL',
});

const FACT = Object.freeze({
  LEAN: ['Theorem behind the card', 'Name of the Lean theorem and the axioms its proof uses. 3 standard axioms = propext, Classical.choice, Quot.sound.', 'What you would look up in the library to read the proof. Fewer axioms means fewer things taken on trust.'],
  SCOPE: ['Exact scope', 'Range of parameters and assumptions in the statement.', 'Where the result holds. Outside of it, this page claims nothing.'],
  'NOT COVERED': ['Limits', 'What the theorem or the test does not show.', 'The easy misunderstandings, ruled out.'],
  DATA: ['Data', 'Source and size of the numbers that go in.', 'Where the numbers come from.'],
  INTERACT: ['On the page', 'Controls of the lab.', 'What you can move and try once you open it.'],
});

/** The order of the list. */
export const THEMES = Object.freeze([
  ['SPACETIME & COSMOS', ['chain', 'cone', 'influence', 'order', 'sprinkle', 'which', 'real', 'doors', 'sixj', 'foam', 'exhibits/holographic-qutrit-wedge', 'bits', 'ring', 'exhibits/kerr-spin-paradox', 'cliff', 'exhibits/gravity-halting', 'noise', 'exhibits/dark-energy']],
  ['QUANTUM & FIELDS', ['bell', 'tent', 'break', 'antiparticles', 'magic', 'exhibits/magic-and-contextuality', 'gap', 'spectral', 'regime', 'ym', 'exhibits/three-ym-traps']],
  ['HEAT & INFORMATION', ['landauer', 'law', 'exhibits/price-of-forgetting', 'exhibits/memory-heat-wall', 'crypto']],
  ['MATHEMATICS', ['posets', 'pi', 'zeta', 'exhibits/folklore-shattered']],
  ['MACHINES & SILICON', ['core', 'silicon', 'exhibits/broken-chips', 'exhibits/signed-byte-fix', 'exhibits/neural-to-cmos-envelope']],
  ['DATA & GUARDS', ['v2', 'quest', 'sweep', 'exhibits/almost-discovery', 'exhibits/cheat-the-kernel']],
]);

/** Title, statement, result, its colour, status, grade, facts. Every number is on the page of the lab; tests/lab_cards.test.mjs compares them with the data files. */
export const CARDS = Object.freeze({
  chain: ['Information → Einstein equation', 'G + Λg = 8πG T', '5 of 14 links proved', 'c-sorry', 'open', '', {
    SCOPE: '6 special cases · 2 assumed · 1 missing',
    'NOT COVERED': 'not a derivation of gravity from information',
    INTERACT: 'choose which statuses count, send a signal along the road, see where it stops',
  }],
  cone: ['Causal order fixes Minkowski space', '(∀ x y, f x ≼ f y ↔ x ≼ y) ⇔ f x = c·L x + a,  c > 0, L ∈ O↑(1,3)', 'Aut(≼) = scalings · Lorentz↑ · translations', 'c-pure', 'proved', '', {
    LEAN: 'isCausalIso_iff · 3 standard axioms',
    SCOPE: 'f bijective on ℝ⁴; neither continuity nor linearity assumed',
    'NOT COVERED': '1+1 (false there), 2+1, open subsets, curved spacetimes',
    INTERACT: 'apply a map, count the pairs whose order changes',
  }],
  influence: ['Order of events from consistency', 'one outcome for all reactions ⇔ no loops ∧ finite past', 'if all influences can act at once', 'c-pure', 'proved', 'clauses', {
    LEAN: 'consistent_iff_pastFinite_order · 3 standard axioms',
    SCOPE: 'any number of events and any signals; each event reads finitely many others; who can influence whom is given',
    'NOT COVERED': 'consistency alone: three events in a circle; quantum signals; that the order looks like a spacetime',
    INTERACT: 'connect events, choose how they react, sort all 4,096 networks of three events',
  }],
  order: ['Beat the order', 'fixed ≤ 5/8 · adaptive ≤ 3/4 · loop = 1', 'turns ≤ 3/4 · loop 8/8', 'c-pure', 'proved', '', {
    LEAN: 'fixedOrder_and_mixed_winProb_bound, adaptiveOrder_and_mixed_winProb_bound, circleRule_consistent_and_wins_always, twoPlayer_consistent_admits_fixedOrder · 3 standard axioms',
    SCOPE: 'deterministic players on fair bits, and finite mixtures of their plans; for two players, every consistent rule has an order',
    'NOT COVERED': 'nobody knows a device that does this; random or quantum signals, loops in nature, measured data',
    INTERACT: 'pick first player, turn order, player rules, seed, and loop switch across random rounds',
  }],
  sprinkle: ['Mean action of sprinkled causal sets', 'S = N − 2N₀ + 4N₁ − 2N₂', 'E[S] = 1 − e^(−ρV)  → 1', 'c-pure', 'proved', 'special', {
    LEAN: 'bdAction2d_flat_diamond_continuum_limit · 3 standard axioms',
    SCOPE: 'Poisson sprinklings of a flat 1+1D causal diamond, mean value only',
    'NOT COVERED': 'variance, single sprinklings, curvature, higher dimensions',
    INTERACT: 'sprinkle points, pick a pair, average many sprinklings',
  }],
  which: ['Which spacetime is this?', 'P(classify ρ C ≠ i) → 0  (ρ → ∞) · N₉₅ ≈ 40,960 (computed, Hτ = 0.50)', 'finite families: error → 0 (E0) · ~40,960 dots (computed, not proved)', 'c-pure', 'proved', 'special', {
    LEAN: 'singleOrder_identifies_finite_conformallyFlat_family, singleOrder_identification_nonvacuity_and_controls · 3 standard axioms',
    SCOPE: 'E0 theorem: non-empty finite list (m > 0), continuous Ω > 0, finite 4D volume, pairwise non-isometric, known density ρ → ∞, family-dependent rule; simulation curve: equal-volume 4D double cones',
    'NOT COVERED': 'Causal Set Hauptvermutung (open), unknown density, Weyl curvature, general manifolds; finite-N accuracy curves are computed off-kernel, not proved',
    INTERACT: 'guess flat vs curved on 24 simulated 4D causal orders, switch curvature Hτ, inspect held-out accuracy and N₉₅ scaling',
  }],
  real: ['Real spacetime or fake?', '4-event stat = 0 ⇔ flat (2D) · blind exam worst fake: 100 %', 'neural nets fooled on unseen fakes · 2D Lean test exact', 'c-sorry', 'none', '', {
    SCOPE: '3,100 unseen recognition orders, 1,000 4D curvature twins, 3,600 unseen-shape dimension orders, and 61,440 adversarial fake checks computed in a single blind exam; links to four separate Lean theorems',
    'NOT COVERED': 'no Lean proof covers the neural networks or blind-exam scores; a trained model is evidence, not a proof; 2D four-event Lean tests do not cover 4D curvature; Hauptvermutung stays open',
    INTERACT: 'pick real vs fake across 6 causal-order pairs, compare 4-event counts in Wasm, slide 2D diamond curvature and toggle reparametrized flat',
  }],
  doors: ['What could still be different about gravity', 'F(R,k) = c·Ric(k,k) · D ≤ δ < 1 ⇒ V < S (d → ∞)  vs  D → c, V/S → c', '7 doors · 0 of 25 pass our 5 rules · sharp 1-nat cliff', 'c-sorry', 'proved', 'special', {
    LEAN: 'nonlinear_chain_solutions_eq_gr_solutions, entropy_fluctuation_sharp_oneNat_threshold, flrw_variable_lambda_integral_and_bounds, oppenheim_matrix_schur_tradeoff · 3 standard axioms',
    SCOPE: 'pointwise rigidity & Clausius lift, continuum f(R)/shear/log-area, flat-FLRW leak integral, finite-jump & continuous CQ tradeoffs, single-sprinkling smearing, and 1-nat spectral cliff proved in Lean (E0, zero sorry); 25 proposals (13 with a row in the table, 12 dropped in one line) audited off-kernel against 5 rules of our own choice',
    'NOT COVERED': 'open doors simply lack a decisive test, not that data favor them; classical-gravity measurements are not yet compared on this page; energy-leak caps are mechanism-specific; analytic wave bounds do not transfer to non-analytic causal-set operators; Door 4 rough estimate from published data speaks against α = 1',
    INTERACT: 'open each of the 7 doors in plain words or expand For experts, run Wasm checks, slide two equal-count horizons across the 1-nat cliff',
  }],
  sixj: ['Wigner 6j symbols & the pentagon', '{6j}{6j} = Σ (−1)^S (2x+1) {6j}{6j}{6j}', 'Biedenharn–Elliott, all SU(2) spins', 'c-pure', 'proved', 'whole', {
    LEAN: 'wigner6j_biedenharn_elliott · 3 standard axioms',
    SCOPE: 'no hypotheses; with orthogonality and the 24 tetrahedral symmetries',
    'NOT COVERED': 'Ponzano–Regge asymptotics, Regge symmetries, back-coupling',
    INTERACT: 'set six spins, scan one edge, drop the phase and watch the identity fail',
  }],
  foam: ['Spin foam boundaries & gluing', 'Z(a,c) = Σ_b Z₁(a,b)·Z₂(b,c)', 'eval (g·h) = eval h  for all g', 'c-pure', 'proved', 'clauses', {
    LEAN: 'boundarySpinNetwork_gaugeTransform · 3 standard axioms',
    SCOPE: 'finite labelled 2-complexes with a collared boundary; amplitudes are supplied',
    'NOT COVERED': 'amplitudes derived from the labels, equivalence of foams, any model of quantum gravity',
    INTERACT: 'turn three holonomies, change frames at both vertices, glue two foams',
  }],
  'exhibits/holographic-qutrit-wedge': ['[[3,1,2]]₃ qutrit erasure code', 'ρ₁ = I₃/3,  any two shares recover |ψ⟩', '1 share: 0 bits · any 2: 100 %', 'c-pure', 'proved', 'special', {
    LEAN: 'three_qutrit_cic0_certificate · 0 axioms',
    SCOPE: 'one finite code with 3 qutrits',
    'NOT COVERED': 'infinite tilings, continuous AdS/CFT',
    INTERACT: 'lose shares, watch the secret go or stay',
  }],
  bits: ['Whole-bit black holes against GW250114', 'S = A/4 = N ln 2  ⇒  ω = mΩ_H + nΔ', 'predicted 60 % echo · measured < 5.9 %', 'c-ax', 'none', '', {
    DATA: 'GW250114, limit from a preprint without peer review',
    SCOPE: 'idea of Bekenstein 1974 and Mukhanov 1986; echo strength is our own calculation',
    'NOT COVERED': 'one merger; a newborn hole may wash the echo out',
    INTERACT: 'spin, mass, entropy step, line width',
  }],
  ring: ['Black hole mergers: area & echo', 'g = (A_after − A_before) / (A_pred − A_before) · r = e^(−πΓ/Δ)', '27 mergers · live unfinished runs', 'c-sorry', 'none', '', {
    DATA: '27 loud public GWOSC mergers (SNR ≥ 20, both masses ≥ 5 M☉); raw strain computed off-kernel',
    SCOPE: 'disjoint before/after area growth, planted-signal mistake checks, and 1-bit echo search with fixed pass marks',
    'NOT COVERED': 'computed numbers are unfinished and unchecked by Lean; no pass mark is judged on the live page',
    INTERACT: 'follow live merger boxes, planted checks, echo traces, and active runs from the feed',
  }],
  'exhibits/kerr-spin-paradox': ['Kerr horizon area A(M, χ)', 'A = 8πM² (1 + √(1 − χ²))', 'A(M, 1) = ½ A(M, 0)', 'c-live', 'data', 'special', {
    LEAN: 'c2_lvk_kerr_area_e35_certificate · 0 axioms',
    DATA: 'fitted mass and spin of GW250114, six late ringdown windows',
    'NOT COVERED': 'the area theorem, the fits themselves',
    INTERACT: 'spin χ against area at fixed mass',
  }],
  noise: ['Dark energy as counting noise', 'Var ΔS = ΔV,  x = x₀ + (8πα/3) S/V', 'ln B = −10.6, against the noise', 'c-ax', 'none', '', {
    DATA: 'DESI DR2 and Pantheon+ distances; plan fixed before any data were loaded',
    SCOPE: 'Everpresent Λ, Model 1 of Ahmed et al. 2004, mean zero',
    'NOT COVERED': 'other versions, discrete spacetime as such; not checked outside the project',
    INTERACT: 'draw random histories of Λ, compare with the distances',
  }],
  'exhibits/dark-energy': ['DESY5 zero-point shift, ΛCDM at 2σ', 'D² = δᵀC⁻¹δ ≤ χ²(2σ)', 'ΔM ≈ 0.027 mag brings ΛCDM below 2σ', 'c-live', 'data', 'special', {
    LEAN: 'c4_cosmology_ldlt_e35_certificate · 0 axioms',
    DATA: 'fits made outside Lean, exact rational LDLᵀ inside',
    'NOT COVERED': 'shifts between the discrete points',
    INTERACT: 'five shifts of the zero point',
  }],
  bell: ['Loophole-free Bell test, Hensen 2015', '|S| ≤ 2 for every local hidden-variable model', 'S = 2.4225 · p ≤ 0.039175', 'c-live', 'data', 'special', {
    LEAN: 'hensen2015_e4_certificate · 0 axioms',
    DATA: '245 trials, 196 wins, counts printed in arXiv:1508.05949',
    'NOT COVERED': 'that the tail bounds every LHV model (Elkouss–Wehner), event selection, closing of the loopholes',
    INTERACT: 'edit the counts, break the rules, replay the proof in the browser',
  }],
  tent: ['What comes back out', 'min(ln m, ln n) − ln 2 ≤ ⟨S⟩ ≤ min(ln m, ln n)', 'mean purity (m+n)/(mn+1)', 'c-pure', 'proved', 'special', {
    LEAN: 'haar_average_entropy_tent_bounds, haar_average_purity_eq · 3 standard axioms',
    SCOPE: 'E0 math theorem · finite bipartite pure states under a unitary-invariant probability measure',
    'NOT COVERED': 'gravity, black-hole dynamics, single-draw concentration, exact Page formula; browser draws are computed in Wasm',
    INTERACT: 'total qubits 6 to 10, cut slider k, 1 to 24 seeded draws, Haar random vs product-state control, purity & spectrum',
  }],
  break: ['Where the area rule breaks', 'S / wallArea: flat control  vs  ln L,  √n,  L', '4 flat · 8 climb up to L', 'c-sorry', 'none', '', {
    SCOPE: '12 lattice systems, frustrated range-3 springs, and 3D slab fading computed outside Lean (recomputed with 50 digits); links to five separate Lean theorems',
    'NOT COVERED': 'no Lean proof covers the computed curves; a lattice of springs or fermions is not spacetime; finite runs show growth seen up to size L only',
    INTERACT: 'pick from 4 controls and 8 lattice families, drag box size L, see which rule fails, compare range-3 springs and 3D slab fading',
  }],
  antiparticles: ['Antiparticles & the speed limit', 'no signal faster than light ∧ E ≥ E₀ ∧ charge delivered ⇒ charge −1 exists', 'only with 2 conditions', 'c-pure', 'proved', 'clauses', {
    LEAN: 'oppositeCharge_of_noSignal_lowestEnergy_delivers · 3 standard axioms',
    SCOPE: 'abstract theory with energy, charge, vacuum and devices at places; one example world for each condition left out',
    'NOT COVERED': 'that nature obeys the conditions; neutral particles; equal mass beyond finitely many Bose fields',
    INTERACT: 'four worlds: what a distant receiver reads before light can arrive',
  }],
  magic: ['Robustness of magic', 'r ∉ STAB₁ ⇔ ∃ y ∈ {±1}³: y·v ≤ 1 ∀v, y·r > 1', 'RoM(|CS⟩) = 11/5 exactly', 'c-pure', 'proved', 'clauses', {
    LEAN: 'rhoCS_rom_exact_eleven_fifths',
    SCOPE: '60 pure two-qubit stabilizer states, primal = dual',
    'NOT COVERED': 'other two-qubit states, n ≥ 3, distillation',
    INTERACT: 'drag a Bloch vector out of the octahedron',
  }],
  'exhibits/magic-and-contextuality': ['Peres–Mermin square', '⟨PM⟩ ≤ 4 noncontextual,  = 6 quantum', '6 > 4 · ions 5.46 ± 0.04', 'c-pure', 'proved', 'whole', {
    LEAN: 'quantum_beats_probabilistic_nchv',
    DATA: 'Kirchmair et al. 2009, trapped ions',
    SCOPE: 'every probabilistic noncontextual model of the square',
    INTERACT: 'fill in the 3 × 3 square, run into the contradiction',
  }],
  gap: ['Undecidability of the spectral gap', 'P halts ⇔ ∃ L: the L × L torus can be tiled', 'γ ≥ ½ or gapless: undecidable', 'c-pure', 'proved', 'clauses', {
    LEAN: 'gapped_or_gapless_undecidable · 3 standard axioms',
    SCOPE: 'periodic grid, growing local dimension, norm ≤ 3',
    'NOT COVERED': 'fixed local dimension, open boundaries',
    INTERACT: 'write a counter program, watch it become tiles and spin waves',
  }],
  spectral: ['Verlet shadow energy & clustering', '|H_k − H₀|/H₀ ≤ h²/(4 − h²),  ξ = v_LR/Δ', '≤ 3.16 % for all k at h = 0.35', 'c-pure', 'proved', 'whole', {
    LEAN: 'verletHO_shadow_iterate_kernel · 0 axioms',
    SCOPE: 'harmonic oscillator, h < 2; explicit Euler grows as (1 + h²)ᵏ',
    'NOT COVERED': 'anharmonic systems',
    INTERACT: 'step h, spectral gap Δ',
  }],
  regime: ['Finite recurrence, infinite shift, [1,1,1] delays', 'D_torus(n) < ε² for infinitely many n;  D_shift(n) = ‖Sⁿe₀ − e₀‖² = 2 ∀ n ≥ 1', 'finite returns · infinite shift never', 'c-pure', 'proved', 'toy', {
    LEAN: 'finite_phase_torus_orbit_recurs, infinite_shift_never_recurs',
    SCOPE: 'recurrence and the two delay formulas; the sliders compute in browser f64',
    'NOT COVERED': 'does not exclude a 3D lattice: about 73 % of sky directions pass GRB 221009A',
    INTERACT: 'modes, tolerance ε, photon energy',
  }],
  ym: ['Yang–Mills area law at strong coupling', '|⟨W(R,T)⟩| ≤ exp(−σ(β)·R·T)', 'σ(1/160) = 1.903', 'c-pure', 'proved', 'special', {
    LEAN: 'wilsonW_durhuusFrohlich_area_law_beta (PP-0254), fms_mechanism_statement (PP-0255), gribov_no_global_gauge (PP-0256)',
    SCOPE: '0 < β ≤ 1/160, finite four-dimensional SU(N) torus',
    'NOT COVERED': 'weak coupling, continuum limit, the Clay mass gap',
    INTERACT: 'SU(2) or SU(3), break gauge invariance or reflection positivity',
  }],
  'exhibits/three-ym-traps': ['Three guards of the Yang–Mills statement', 'N ≥ 2,  ⟨φ⟩ = 0 (Elitzur),  π₃(SU(2)) ≠ 0', '3 traps shut · 4 axioms retired', 'c-pure', 'proved', 'special', {
    LEAN: 'ym_area_law_cic0, ym_gribov_copy_cic0 · 0 axioms',
    SCOPE: 'strong coupling on the lattice, S³; Elitzur for finite gauge groups',
    'NOT COVERED': 'the continuum, Elitzur for SU(N)',
    INTERACT: 'step into each trap, see which guard catches it',
  }],
  landauer: ['Landauer erasure bound', 'E_min = N · k_B T ln 2', '2.8710 zJ per bit at 300 K', 'c-pure', 'proved', 'special', {
    LEAN: 'whole_register_reeb_wolf_landauer_bound',
    SCOPE: 'uniform input on the 1 → 0 lanes, classical bath',
    'NOT COVERED': 'that the bound can be reached, quantum baths, CMOS parasitics',
    INTERACT: 'temperature, number of bits',
  }],
  law: ['How often does a push beat the free-energy cost?', '⟨e^(−βW)⟩ = e^(−βΔF),  P(W ≤ ΔF − x) ≤ e^(−βx)', '⟨W⟩ ≥ ΔF · single runs can cost less · E0', 'c-pure', 'proved', 'special', {
    LEAN: 'jarzynski_tasaki_equality_second_law_and_tail · 3 standard axioms',
    SCOPE: 'E0 math theorem · finite-dimensional isolated unitary systems, positive-temperature (β > 0) thermal equilibrium, two-point energy measurement',
    'NOT COVERED': 'measurement feedback, open baths, infinite dimensions, black-hole horizons; browser runs are computed in Wasm',
    INTERACT: 'drive mixing θ, inverse temperature β, final gap, 2 or 4 levels, unitary push vs ground-state reset, seeded tries',
  }],
  'exhibits/price-of-forgetting': ['Landauer bound against a real gate', 'E_gate / (k_B T ln 2)', '2.8710 zJ at 300 K · SKY130 est. 17,416 ×', 'c-live', 'proved', '', {
    LEAN: 'cmos0_landauer_slice_sky130_300k · 0 axioms',
    DATA: 'Jun et al. 2014: 0.71 ± 0.03 k_B T, against ln 2 = 0.693',
    'NOT COVERED': '50 aJ per SKY130 flip is an estimate, not a measurement',
    INTERACT: 'cool the chip from 400 K to 4 K',
  }],
  'exhibits/memory-heat-wall': ['Bit erasures under bounded memory', 'toggles + w₀ = 2 · erasures + w_T', '2 · erasures ≥ word changes − S·w', 'c-pure', 'proved', 'clauses', {
    LEAN: 'cellProbe0_cleanState_certificate · 0 axioms',
    SCOPE: 'one-probe dynamic problem, clean start and end',
    'NOT COVERED': 'amortized and asymptotic cell-probe bounds',
    INTERACT: 'memory size, number of writes',
  }],
  crypto: ['One-time MAC over p = 2⁶¹ − 1', 't = (k₁·m + k₂) mod p', 'forgery ε ≤ 1/p ≈ 4.34·10⁻¹⁹', 'c-pure', 'proved', 'special', {
    LEAN: 'wcPolyMac61_forgery_keys_le',
    SCOPE: 'uniform key; one block here, ε ≤ L/p for L blocks; no assumption on computing power',
    'NOT COVERED': 'three or more messages under one key',
    INTERACT: 'keys k₁ and k₂, message m, Rényi order α',
  }],
  posets: ['Counting labelled partial orders', '2^⌊n²/4⌋ ≤ Pₙ ≤ n!·Tₙ', 'log₂ Pₙ = n²/4 + o(n²)', 'c-pure', 'proved', 'clauses', {
    LEAN: 'kleitman_rothschild_leading_order · 3 standard axioms',
    SCOPE: 'leading order; Tₙ counts triangle-free graphs; P₀ … P₃ = 1, 1, 3, 19 in Lean',
    'NOT COVERED': 'the 3n/2 term, the three-layer theorem, an error rate',
    INTERACT: 'draw an order, read its code, move along n',
  }],
  pi: ['Normality of π', '16ᵏπ mod 1 equidistributed ⇔ π normal in base 16', '8 of 9 targets proved · normality open', 'c-sorry', 'open', '', {
    DATA: '10⁷ decimal digits: χ² = 2.784, p = 0.972',
    SCOPE: '177 theorems: BBP, irrationality, the Hypothesis A barrier',
    'NOT COVERED': 'normality in any base; digit counts are no proof',
    INTERACT: 'compute hexadecimal digits at any position',
  }],
  zeta: ['Zeta zeros & free fermions', '1 − (sin πu / πu)²', '8 of 9 targets proved · RH open', 'c-sorry', 'open', '', {
    SCOPE: 'finite-N fermions, SLOCC filter, seven approaches to RH',
    'NOT COVERED': 'RH, Montgomery pair correlation and the Connes trace formula stay axioms, gate G6 frozen',
    INTERACT: 'number of fermions, filter strength',
  }],
  'exhibits/folklore-shattered': ['Five conjectures, five exact counterexamples', 'Tr M₄(31/16) = 6.271320 > 2', '5 of 5 disproved', 'c-pure', 'proved', '', {
    LEAN: 'ForgeFalsifier.*.disproved · 0 axioms',
    SCOPE: 'Yoshida-4 stability, Loewner, Kirkwood–Dirac, Werner–Holevo, I₃₃₂₂',
    'NOT COVERED': 'corrected versions of the five statements',
    INTERACT: 'step size of the integrator, find where it blows up',
  }],
  core: ['RV64IM processor, gate by gate', '∃ c, n ≤ c ≤ 75·n ∧ Sync (core.run c s) (runStage3 n (modelOf s))', 'n ≤ c ≤ 75 n for every program', 'c-pure', 'proved', '', {
    LEAN: 'core64_correct · 3 standard axioms',
    DATA: '20,490 programs compared with the model, 0 differences',
    'NOT COVERED': 'synthesis, timing, a fabricated chip',
    INTERACT: 'type a RISC-V program and run it on the circuit',
  }],
  silicon: ['SKY130 inverter, latch & flip-flop', 'V_OL 150 < V_IL 600 < V_IH 1200 < V_OH 1650 mV', 'static discipline · 1.62 fJ per flip (model)', 'c-live', 'proved', '', {
    LEAN: 'soc014_cmos0_headline_bundle · 0 axioms',
    SCOPE: 'voltage bands, switch faults, flip-flop timing of the switch model; curves and energy are a simulation',
    DATA: '1.62 fJ = 564,346 × k_B T ln 2 at 300 K, load 1 fF',
    'NOT COVERED': 'synthesis, foundry models, SPICE, radiation',
    INTERACT: 'V_in, V_DD, six built-in faults',
  }],
  'exhibits/broken-chips': ['21 broken chips', '¬ Spec(Cᵢ), i = 1…6', '15/15 RTL + 6/6 CMOS caught', 'c-pure', 'proved', '', {
    LEAN: 'all_six_cmos_mutants_killed · 0 axioms',
    SCOPE: '6 CMOS faults refuted by theorem; for the 15 RTL faults the proof no longer compiles',
    'NOT COVERED': 'no chip was fabricated (SOC-008)',
    INTERACT: 'pick a mutant, see the stage that fails',
  }],
  'exhibits/signed-byte-fix': ['lb sign extension in the Stage-0 checker', 'lb: rd ← sext(mem₈)', 'fixed · 6 negative controls pass', 'c-live', 'none', '', {
    SCOPE: 'no_std Rust, tested; not extracted from Lean',
    'NOT COVERED': 'no theorem about the Rust code',
    INTERACT: 'type a byte, compare lb with lbu',
  }],
  'exhibits/neural-to-cmos-envelope': ['Neural controller → SKY130', 'V(x′) ≤ 31/32 · V(x),  Q4.11 fixed point', '2,199 leaves · 3 in the kernel statement', 'c-live', 'proved', 'special', {
    LEAN: 'cartpole4d_crown_certificate',
    SCOPE: '3 of 2,199 boxes, the trap around 0, leaf counts',
    'NOT COVERED': 'the other 2,196 boxes and their covering, the real motor and pole',
    INTERACT: 'input voltage, metastable point at 900 mV',
  }],
  v2: ['Predictions against measured bands', 'prediction ∈ [lo, hi]', '156 predictions · 72 refutations · 43 bands', 'c-live', 'data', '', {
    DATA: '1 case computes its statistic from raw counts in the kernel (E4)',
    'NOT COVERED': '74 bands are padded more than tenfold, and marked',
    INTERACT: 'five lenses: campaigns, bridges, ledger, micro labs, telemetry',
  }],
  quest: ['Empirical quest, four waves', 'C1–C5 data campaigns, B1–B4 bridges', '15 solved · 13 blockers · 9 tensions', 'c-live', 'data', '', {
    DATA: 'NIST, LIGO/Virgo/KAGRA, CMS, DESI, quantum processors',
    SCOPE: 'fits outside Lean, bounds checked inside; 0.96 of 40 compute units spent',
    'NOT COVERED': 'RetrospectiveCanonical: all data were public before, none of it is a prediction',
    INTERACT: 'record of each wave with its blockers',
  }],
  sweep: ['GPU sweep: mergers, cosmology, dimuons', '17 of 55 masses excluded at g = 0.196: 300–902, 1180–1272 GeV', '40,488,557 dimuons · 17 of 55 masses excluded', 'c-live', 'none', '', {
    DATA: '50 black hole mergers (GWTC-4.0), 5 cosmological models, 57 of 57 CMS Open Data files',
    SCOPE: 'class C: computed outside the kernel. In Lean, the checker accepts 338 of 338 control leaves; that the checker is right is not proved',
    'NOT COVERED': 'no signal claimed; the chance for a false signal is left out',
    INTERACT: 'replay the log of the run',
  }],
  'exhibits/almost-discovery': ['Bayes factor after the trials penalty', 'ln B₁₀ − ln N ≥ 2', '+2.80 → +1.42 · held back', 'c-sorry', 'none', '', {
    DATA: 'U(1)_Lμ−Lτ, best of N = 4 models',
    SCOPE: 'class C, computed outside Lean',
    'NOT COVERED': 'no discovery: the result stays below the bar',
    INTERACT: 'number of models tried',
  }],
  'exhibits/cheat-the-kernel': ['Goodhart divergence & Gate-0 exploits', 'countProxy x = x,  regimeValue x = 2 − x for x > 1', '6 exploits blocked · 331 mutants', 'c-pure', 'proved', 'toy', {
    LEAN: 'goodhart_divergence_cic0_certificate · 0 axioms',
    SCOPE: 'a hand-picked pair of functions',
    'NOT COVERED': 'real reward models; the exploits are tests, not theorems',
    INTERACT: 'push the score, watch the value fall',
  }],
  cliff: ['Six bodies and infinity', 'n ≤ 5: P(lasts) = 1 · n ≥ 6: 0 < P(lasts) < 1, not computable · softened: P = 1', 'up to five bodies: safe; from six on: a cliff', 'c-pure', 'proved', 'special', {
    LEAN: 'softened_newtonian_global_flow_and_conservation, newtonian_cutoff_cliff_sharp_threshold, universal_prefix_halting_prob_uncomputable · 3 standard axioms',
    SCOPE: 'point masses in 2D or 3D, G = 1; for the chance: equal masses 1/n, Gaussian starts, time 0 to 1. The thresholds are OpenAI’s (31 Dec 2026, restated), the softening and the non-computability are ours',
    'NOT COVERED': 'Newton’s pull and the softening are put in, not derived; no general relativity; orbits are calculated and two pictures drawn with invented values, not proved',
    INTERACT: 'choose two to six bodies, soften the pull, read a program’s answer from a coordinate',
  }],
  'exhibits/gravity-halting': ['Gravity as a halting machine', 'n ≥ 6: P(all last until time 1) = Ω_U · softened: P = 1', 'a chance that no computer can find', 'c-pure', 'proved', 'special', {
    LEAN: 'universal_prefix_halting_prob_uncomputable, newtonian_cutoff_cliff_sharp_threshold, softened_newtonian_global_flow_and_conservation, positive_curvature_triangulation_finite_orbit · 3 standard axioms',
    SCOPE: 'at least six equal point masses in 2D or 3D with Gaussian starts, and a fixed way to read a coordinate (OpenAI, restated); non-computability and softening are ours. Also: triangulations with corners of degree 5 and 10 close up (OpenAI), with a positive total Regge deficit (ours)',
    'NOT COVERED': 'Newton’s pull and the softening are put in, not derived; no general relativity, no link on the map changes',
    INTERACT: 'compare the cases, read a program’s answer from a coordinate, check the curvature proof in your browser',
  }],
});

/** Old names of exhibits that links may still use. */
export const ALIASES = Object.freeze({ 'exhibits/eleven-broken-chips': 'exhibits/broken-chips' });

const slugOf = (key) => (key.startsWith('exhibits/') ? key.slice(9) : '');
export const cardId = (key) => `lab-tab-${key.replace('/', '-')}`;

/** What `#lab` opens where the list fits beside a lab: the first lab of the list. With false it opens the list alone, as on phones and under `#lab/all`. */
const OPEN_FIRST = true;

/** Keys in the order of the list. A page of lab.js that has no place yet comes last, under NEW. */
export function orderedThemes(pages = []) {
  const placed = new Set(THEMES.flatMap(([, keys]) => keys));
  const fresh = pages.map(({ key }) => key).filter((key) => !placed.has(key));
  return fresh.length ? [...THEMES, ['NEW', fresh]] : [...THEMES];
}

/**
 * Builds the list in front of `main` inside `host`. `pages` are the rows of RESULT_PAGES, `setPageTip` writes their rollover, `createIcon` draws an icon by name.
 * `show('')` fills the page with the list, `show(key)` opens a lab beside it. `start()` is the lab to open for `#lab`, or '' for the list.
 */
export async function mountLabCards(host, main, { pages = [], setPageTip, createIcon } = {}) {
  const { drawFigure, figureParts, hasFigure } = await import(`./lab_figs.js${new URL(import.meta.url).search}`);
  const themes = orderedThemes(pages);
  const order = themes.flatMap(([, keys]) => keys);
  const pageOf = new Map(pages.map((page) => [page.key, page]));
  const cards = new Map();
  const groups = [];
  let openKey = '';
  let lastKey = '';
  let filter = '';
  let listTop = 0;

  const nav = el('nav', 'lc');
  nav.id = 'lab-cards';
  nav.setAttribute('aria-label', 'Labs');
  const list = el('div', 'lc-list');

  function makeCard(key) {
    const page = pageOf.get(key);
    const [title, formula, result, tone, status, grade, facts] = CARDS[key] ?? [page.title, '', page.badge, '', '', '', {}];
    const node = el('a', 'lc-card');
    node.id = cardId(key);
    node.href = `#lab/${key}`;
    node.dataset.lab = key;
    if (slugOf(key)) node.dataset.tipKey = `exh.${slugOf(key)}`;
    else if (page) setPageTip?.(node, page);

    const fig = el('span', 'lc-fig');
    let canvas = null;
    if (hasFigure(key)) {
      canvas = el('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      const spots = svg('svg', { class: 'lc-spots', viewBox: '0 0 1 1', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
      for (const [x, y, width, height, name, technical, plain] of figureParts(key)) spots.append(explain(svg('rect', { x, y, width, height }), name, title, technical, plain));
      fig.append(canvas, spots);
    } else if (createIcon) fig.append(createIcon(`lab-${key}`, 'lc-ico'));

    const body = el('span', 'lc-b');
    const head = el('span', 'lc-h');
    const [label, colour, ...meaning] = STATUS[status] ?? [];
    if (label) head.append(explain(el('span', `lc-dot ${colour}`.trim()), label, 'STATUS', ...meaning));
    head.append(el('span', 'lc-t', title));
    body.append(head);
    if (formula) body.append(el('span', 'fx-t lc-f', formula));
    body.append(el('span', `lc-r ${tone}`.trim(), result));

    const rows = el('span', 'lc-kv');
    const fact = (name, text, tone, ...tip) => {
      const row = explain(el('span', 'lc-row'), ...tip);
      row.append(el('span', 'lc-k', name), el('span', `lc-v ${tone}`.trim(), text));
      rows.append(row);
    };
    if (label) fact('STATUS', grade ? `${label} · ${GRADE[grade]}` : label, colour, label, 'STATUS', ...meaning);
    for (const [name, text] of Object.entries(facts)) {
      const [what, ...explained] = FACT[name];
      fact(name, text, '', what, title, ...explained);
    }
    node.append(fig, body, rows);
    node.setAttribute('aria-label', [title, result, status && STATUS[status][0]].filter(Boolean).join(' · '));
    const card = { key, node, canvas, status, shown: false, drawn: '' };
    node.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') play(card); });
    node.addEventListener('pointerleave', () => { if (playing === card) stop(); });
    return card;
  }

  // Drawings: only those near the visible part, once per size. They move only under the pointer, or on touch screens in the middle of the list.
  function draw(card, t = 0) {
    if (!card.canvas) return;
    drawFigure(card.canvas, card.key, t, card.canvas.clientWidth < 180);
  }
  function refresh(card) {
    if (!card.canvas || !card.shown) return;
    const size = `${card.canvas.clientWidth}×${card.canvas.clientHeight}×${window.devicePixelRatio}`;
    if (size === card.drawn || !card.canvas.clientWidth) return;
    card.drawn = size;
    draw(card);
  }
  let playing = null;
  let frame = 0;
  let started = 0;
  let limit = Infinity;
  function tick(now) {
    const t = Math.max(0, now - started) / 1000;
    if (t > limit || document.hidden) { stop(); return; }
    draw(playing, t);
    frame = requestAnimationFrame(tick);
  }
  function play(card, seconds = Infinity) {
    if (!card?.canvas || playing === card || reducedMotion()) return;
    stop();
    playing = card;
    limit = seconds;
    started = performance.now();
    frame = requestAnimationFrame(tick);
  }
  function stop() {
    cancelAnimationFrame(frame);
    if (playing) draw(playing);
    playing = null;
  }
  const byNode = new Map();
  const near = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const card = byNode.get(target);
      card.shown = isIntersecting;
      refresh(card);
    }
  }, { root: list, rootMargin: '300px 0px' });
  const sized = new ResizeObserver((entries) => { for (const { target } of entries) refresh(byNode.get(target.closest('.lc-card'))); });

  const touch = window.matchMedia('(hover: none)');
  let settled = 0;
  list.addEventListener('scroll', () => {
    if (!touch.matches || openKey) return;
    clearTimeout(settled);
    settled = setTimeout(() => {
      const box = list.getBoundingClientRect();
      const middle = box.top + box.height / 2;
      const nearest = [...cards.values()].filter(({ node }) => !node.hidden).map((card) => {
        const r = card.node.getBoundingClientRect();
        return [Math.abs(r.top + r.height / 2 - middle), card];
      }).sort((a, b) => a[0] - b[0])[0];
      if (nearest) play(nearest[1], 4);
    }, 160);
  }, { passive: true });

  // Head: how many labs, the legend, and with a lab open the way back and the switch between list and drawings.
  const head = el('header', 'lc-head');
  const back = el('a', 'btn lc-back', '← LABS');
  back.href = '#lab/all';
  explain(back, 'All labs', '#lab/all', 'Back to the full list. Its position is kept.', 'Returns to the list where you left it.');
  const count = el('h2', 'lc-count');
  const legend = el('div', 'lc-legend');
  const fold = el('button', 'btn lc-fold');
  fold.type = 'button';
  explain(fold, 'Narrow or wide list', 'LIST', 'Switches the list between drawings only and drawings with title and result. The choice is remembered in this browser.', 'Makes more room for the lab, or shows the names again.');
  head.append(back, count, legend, fold);

  for (const [name, keys] of themes) {
    const group = el('div', 'lc-group');
    const title = el('h3', 'lc-theme', name);
    const own = keys.filter((key) => CARDS[key] || pageOf.has(key)).map((key) => {
      const card = makeCard(key);
      cards.set(key, card);
      byNode.set(card.node, card);
      return card;
    });
    const number = title.appendChild(el('span', 'lc-n'));
    group.append(title, ...own.map(({ node }) => node));
    groups.push([group, own, number]);
    list.append(group);
  }

  const filters = new Map();
  for (const [status, [label, colour, technical, plain]] of Object.entries(STATUS)) {
    const chip = explain(el('button', 'btn lc-chip', ''), label, 'SHOW ONLY THESE', technical, plain);
    chip.type = 'button';
    chip.append(el('span', `lc-dot ${colour}`.trim()), `${label} ${[...cards.values()].filter((card) => card.status === status).length}`);
    chip.addEventListener('click', () => {
      filter = filter === status ? '' : status;
      list.scrollTop = 0;
      applyFilter();
    });
    filters.set(status, chip);
    legend.append(chip);
  }
  function applyFilter() {
    const active = openKey ? '' : filter;
    let shown = 0;
    for (const [group, own, number] of groups) {
      let left = 0;
      for (const card of own) {
        card.node.hidden = Boolean(active) && card.status !== active;
        if (!card.node.hidden) left += 1;
      }
      group.hidden = !left;
      number.textContent = left === own.length ? left : `${left} OF ${own.length}`;
      shown += left;
    }
    count.textContent = active ? `${shown} OF ${cards.size} LABS` : `${cards.size} LABS`;
    for (const [status, chip] of filters) chip.setAttribute('aria-pressed', String(status === filter));
  }

  // The list beside an open lab: with words, or drawings only. Narrow windows start with drawings only, and phones have no room for it.
  let choice = '';
  try { choice = localStorage.getItem('ppl_lab_list') || ''; } catch { /* storage is off */ }
  const hasRoom = () => (host.clientWidth || window.innerWidth) >= 700;
  function applyFold() {
    if (!host.clientWidth) return; // hidden behind another view: keep the layout, so that it doesn't jump on the way back
    const slim = choice ? choice === 'slim' : host.clientWidth < 1180;
    host.dataset.labList = !hasRoom() ? 'none' : slim ? 'slim' : 'wide';
    fold.textContent = slim ? '»' : '«';
    fold.setAttribute('aria-label', slim ? 'Show names in the list' : 'Show drawings only');
    fold.setAttribute('aria-expanded', String(!slim));
  }
  fold.addEventListener('click', () => {
    choice = host.dataset.labList === 'slim' ? 'wide' : 'slim';
    try { localStorage.setItem('ppl_lab_list', choice); } catch { /* storage is off */ }
    applyFold();
    reveal(openKey);
  });
  const hostSized = new ResizeObserver(applyFold);

  /** Scrolls the list, never the page, until the card is in view. */
  function reveal(key) {
    const node = cards.get(key)?.node;
    if (!node || !list.clientHeight) return;
    const box = list.getBoundingClientRect();
    const r = node.getBoundingClientRect();
    if (r.top < box.top + 40 || r.bottom > box.bottom) list.scrollTop += r.top + r.height / 2 - (box.top + box.height / 2);
  }

  // Where the list has no room, a bar leads back to it and on to the neighbours.
  const bar = el('div', 'lc-bar');
  const barBack = el('a', 'btn', '← LABS');
  barBack.href = '#lab/all';
  const previous = el('a', 'btn lc-prev', '‹');
  const next = el('a', 'btn lc-next');
  bar.append(barBack, previous, next);
  main.prepend(bar);

  function show(key = '') {
    const target = cards.has(key) ? key : '';
    if (!openKey && target) listTop = list.scrollTop;
    const returning = Boolean(openKey) && !target;
    stop();
    openKey = target;
    if (target) lastKey = target;
    host.dataset.labMode = target ? 'open' : 'list';
    for (const [k, { node }] of cards) {
      node.classList.toggle('active', k === target);
      if (k === target) node.setAttribute('aria-current', 'page');
      else node.removeAttribute('aria-current');
    }
    back.hidden = fold.hidden = !target;
    applyFilter();
    if (target) {
      const at = order.indexOf(target);
      const [before, after] = [order[(at + order.length - 1) % order.length], order[(at + 1) % order.length]];
      previous.href = `#lab/${before}`;
      previous.setAttribute('aria-label', `Previous lab: ${titleOf(before)}`);
      next.href = `#lab/${after}`;
      next.setAttribute('aria-label', `Next lab: ${titleOf(after)}`);
      next.replaceChildren(el('span', 'lc-next-t', titleOf(after)), ' ›');
      reveal(target);
    } else if (returning) {
      list.scrollTop = listTop;
      reveal(lastKey);
    }
  }
  const titleOf = (key) => CARDS[key]?.[0] ?? pageOf.get(key)?.title ?? key;

  nav.addEventListener('keydown', (e) => {
    const move = { ArrowDown: 1, ArrowUp: -1, Home: -Infinity, End: Infinity }[e.key];
    const from = e.target.closest?.('.lc-card');
    if (!move || !from || e.altKey || e.ctrlKey || e.metaKey) return;
    const visible = [...cards.values()].map(({ node }) => node).filter((node) => !node.hidden);
    const to = visible[Math.min(visible.length - 1, Math.max(0, visible.indexOf(from) + move))];
    e.preventDefault();
    e.stopPropagation();
    to.focus();
  });

  nav.append(head, list);
  host.prepend(nav);
  for (const card of cards.values()) {
    near.observe(card.node);
    if (card.canvas) sized.observe(card.canvas);
  }
  hostSized.observe(host);
  applyFold();
  document.fonts?.ready.then(() => { for (const card of cards.values()) { card.drawn = ''; refresh(card); } });

  return {
    show,
    start: () => (OPEN_FIRST && hasRoom() ? order[0] : ''),
    /** The key of a card for a name in an address, or '' if there is none. */
    resolve: (name) => { const key = ALIASES[name] ?? name; return cards.has(key) ? key : ''; },
    titleOf,
    setPaused(paused) { if (paused) stop(); },
    destroy() {
      stop();
      clearTimeout(settled);
      for (const observer of [near, sized, hostSized]) observer.disconnect();
      nav.remove();
      bar.remove();
    },
  };
}
