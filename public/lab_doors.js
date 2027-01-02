// #lab/doors: "What could still be different about gravity".
// Part A maps the seven mathematical doors beyond local-horizon curvature and audits 25 extra-assumption
// proposals (13 with a row in the table, 12 dropped in one line) against five rules of our own choice (0 pass all five;
// open doors stay marked OPEN). Part B compares two horizons with the exact same microstate count (quiet vs trembling)
// across the proved 1-nat fluctuation threshold. All live arithmetic runs in lab_doors.wasm; no Lean proof covers the
// Wasm code or data tables.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const { el, svg, tip, put, set, button, card, row } = kit;

const WASM_TAG = 'COMPUTED';
const OFF_KERNEL_TAG = 'OFF-KERNEL';

export const DOORS_META = Object.freeze({
  proposals_total: 25,
  evaluated_rows: 13,
  one_line_drops: 12,
  passing_all_five: 0,
  dual_formula_checks: 19,
  max_dual_formula_rel_diff: 4.903831403542461e-15,
  kernel_authority: 0,
  master_raw_sha256: 'f373aea0b226aea1dc0963aff54cce47ac719709ba98d45dffc1aa77b4214c72',
  leak_raw_sha256: '7295440d02527d2c319c15b37a70fd23ae48df2e1293effa1b524ae3d1091b94',
  r_hubble_m: 1.3733118568153092e26,
  r_ds_m: 1.6596595363646105e26,
  cassini_ppn_gamma_unc: 2.3e-5,
});

export const FIVE_RULES = Object.freeze([
  ['Q1', 'Follows from one extra assumption?'],
  ['Q2', 'Differs observably from general relativity?'],
  ['Q3', 'Fixes a number (no free constant)?'],
  ['Q4', 'Testable now or with funded instruments?'],
  ['Q5', 'Survives the data compared here?'],
]);

export const UNIMODULAR_CUTOFFS = Object.freeze([
  { key: 'rec', label: 'z = 1100 (recomb.)', z: 1100 },
  { key: 'bbn', label: 'z = 10⁹ (BBN)', z: 1e9 },
  { key: 'hadron', label: 'z = 7×10¹¹ (hadron)', z: 7e11 },
  { key: 'ew', label: 'z = 4×10¹⁴ (EW)', z: 4e14 },
]);

export const UNIMODULAR_SECTORS = Object.freeze([
  {
    key: 'baryons',
    label: 'Baryons',
    scaling: 'Ω_b (1 + z)³',
    xi_needed: { rec: 7.621e-22, bbn: 2.911e-28, hadron: 4.159e-31, ew: 7.278e-34 },
    bound_label: 'White-noise spontaneous collapse X-rays (XENONnT SR0 95% CL; Majorana 95% CL at z = 7×10¹¹)',
    bound_ref_cutoff: 'hadron',
    bound_xi: 1.227377996517139e-34,
    bound_xi_alt: 1.6387154872418017e-32,
    is_loss: 0, // Wrong sign: energy gain -> Delta Lambda < 0
    mechanism_status: 'Not the source of dark energy (wrong sign: heats atoms instead of removing energy; 0.030% XENONnT SR0 and 3.94% Majorana at z = 7×10¹¹, 4.06% at +1σ_sys); colored-noise and non-CSL baryon leaks stay open',
  },
  {
    key: 'photons',
    label: 'Photons',
    scaling: 'Ω_γ (1 + z)⁴ (causal-set n_γ: (1 + z)³)',
    xi_needed: { rec: 1.060e-21, bbn: 5.267e-34, hadron: 1.075e-39, ew: 3.292e-45 },
    causal_set_rec_needed: 6.894e-19,
    bound_label: 'COBE/FIRAS 50 ppm RMS (post-rec); causal-set photon drift caps ≤ +0.143% at z = 1100',
    bound_ref_cutoff: 'rec',
    bound_xi: 1.149e-22,
    is_loss: 1,
    mechanism_status: 'Post-recombination causal-set photon drift is capped at +0.143% (exothermic −0.271% wrong sign); early z ≥ 10⁹ photon leaks stay open',
  },
  {
    key: 'neutrinos',
    label: 'Neutrinos',
    scaling: 'Ω_ν (1 + z)⁴',
    xi_needed: { rec: 1.533e-21, bbn: 7.614e-34, hadron: 1.554e-39, ew: 4.758e-45 },
    bound_label: 'Planck + BAO N_eff = 2.99 (+0.34 / −0.33, 95% CL)',
    bound_ref_cutoff: 'rec',
    bound_xi: 1.082e-14,
    is_loss: 1,
    mechanism_status: 'Open: N_eff permits over 7 million times the rate needed at z = 1100 (and 10¹⁹× at BBN), with no number fixed',
  },
  {
    key: 'dm',
    label: 'Dark matter',
    scaling: 'Ω_c (1 + z)³',
    xi_needed: { rec: 1.421e-22, bbn: 5.427e-29, hadron: 7.753e-32, ew: 1.357e-34 },
    bound_label: 'Decaying dark-matter lifetime proxy > 249.6 Gyr (95% CL, Planck+Pantheon+EFTofBOSS)',
    bound_ref_cutoff: 'rec',
    bound_xi: 1.270e-19,
    is_loss: 1,
    mechanism_status: 'Open: constant-rate dark-matter leaks permit 894× at z = 1100 (late a* > 0.4 jumps capped at +2.90%), with no number fixed',
  },
]);

// Q1..Q5 codes: 'yes' | 'no' | 'split' | 'na'
export const DOORS = Object.freeze([
  {
    id: 'local',
    num: '0',
    short: 'Local curvature at a point',
    matLabel: 'Local curvature',
    title: 'Door 0 · Local curvature and shear at a single point',
    pill: 'CLOSED',
    pillTone: 'is-closed',
    verdictLabel: 'Closed: rescales gravity strength only',
    blocker: 'Question 2: gives back general relativity with a shifted G',
    qs: ['yes', 'no', 'no', 'no', 'na'],
    qNotes: 'Every allowed local curvature or simple shear rule at a single point only rescales Newton’s constant G.',
    plain: 'Someone could try to change gravity by adding a local curvature term or simple shear friction at each single point on a horizon. No measurement could separate such a rule from Einstein’s general relativity, because its only effect is to multiply Newton’s constant G by a constant factor, and G is a measured number anyway. Our Lean proofs close this door for terms that add up when curvatures add, grow with the square of the light direction and look the same to all observers: only general relativity with a shifted G is left.',
    expert: 'Pointwise 4D algebraic curvature rigidity (NullCurvatureTensorRigidity.lean, lorentzInvariant_null_curvature_scalar_eq_const_ricci): if a pointwise curvature scalar F(R, k) is additive in curvature (hadd), scales quadratically under positive rescaling of a future light direction (hscale, degree-2 future-null homogeneous for s > 0), and is restricted Lorentz (SO+(1,3)) invariant (hlorentz), then F(R, k) = c · Ric(k, k) for one constant c, and all Weyl components vanish identically. Pointwise-Clausius lift (ClausiusLocalCurvatureInvariance.lean, pointwise_curvature_clausius_solutions_eq_gr_rescaled_G): on a preconnected open U with ħ > 0, G > 0, and positive rescaled coupling 1 + 4 G ħ c > 0, ModifiedPointwiseSolutions U ħ G F = NonlinearGRSolutions U G_eff with G_eff = G / (1 + 4 G ħ c). Internal shear dissipation proportional to the Einstein tensor (ChainObservationalEquivalence.lean) with 1 − 4 G ħ ζ > 0 also returns general relativity with G′ = G / (1 − 4 G ħ ζ).',
    predicted: 'G_eff = G / (1 + 4 G ħ c); Weyl curvature gives 0',
    openedData: 'Indistinguishable from general relativity because G is measured directly',
    scope: 'Pointwise algebraic rigidity, pointwise-Clausius lift (1 + 4 G ħ c > 0), and GR-viscosity shear (1 − 4 G ħ ζ > 0) all proved in Lean (zero sorry)',
    formalStatus: 'Rigidity, pointwise-Clausius lift & shear proved (zero sorry)',
    candidates: [
      {
        name: 'Local curvature shift at a point',
        status: 'CLOSED',
        tone: 'is-closed',
        detail: 'A curvature term at a point that adds up, grows with the square of the light direction and looks the same to all observers only rescales Newton’s constant G.',
      },
      {
        name: 'Simple horizon shear friction',
        status: 'CLOSED',
        tone: 'is-closed',
        detail: 'Adding simple shear friction on a horizon also gives back ordinary general relativity with a shifted value of G.',
      },
    ],
  },
  {
    id: 'unimodular',
    num: '1',
    short: 'Energy leaking into dark energy',
    matLabel: 'Energy leak',
    title: 'Door 1 · Energy leaking into changing dark energy',
    pill: 'OPEN',
    pillTone: 'is-open',
    verdictLabel: 'Fails at Q3 (no fixed rate) · open',
    blocker: 'Question 3: free leak rate, start epoch, and starting dark energy',
    qs: ['split', 'yes', 'no', 'split', 'split'],
    qNotes: 'Drops exact local energy conservation, but neither information theory nor unimodular gravity fixes the leak rate or start time.',
    plain: 'Instead of conserving energy strictly at every point, matter or radiation could slowly leak energy into a changing dark energy term that drives cosmic expansion. Underground X-ray detectors search for spontaneous heating in atoms, cosmic-background surveys track photon energy loss, and cosmology constrains energy shifts in neutrinos and dark matter. Our Lean proof links a leak rate to the growth of dark energy in an expanding universe; in published data, spontaneous collapse on atoms and late photon drift are far too weak, or have the wrong sign, to be the source of dark energy. Leaks from dark matter, neutrinos and the early universe stay open, with no fixed rate.',
    expert: 'Unimodular / variable-Λ non-conservation (dJ = 0, dropping ∇·T = 0 while keeping local horizon Clausius η = 1/(4 G ħ)). Lean proves flrw_variable_lambda_integral_and_bounds (VariableLambdaEnergyLeak.lean, zero sorry, E0): on smooth flat FLRW spacetimes (a > 0, G > 0, ħ > 0), ΔΛ = 8πG ∫ ξ ρ dt with sign and upper-bound monotonicity when ρ ≥ 0 (strict ρ > 0) and t₁ ≤ t₂ (strict t₁ < t₂). Free rate ξ, start redshift z_max (10¹²× to 3.22 × 10²³× span across epochs), and initial Λ_(−∞) are unfixed. Mechanism-specific bounds: XENONnT SR0 (arXiv:2506.05507, −0.0295%), Majorana (arXiv:2202.01343, −3.94%, 4.06% at +1σ_sys), causal-set photon drift (arXiv:0810.5591, ≤ +0.143%, exothermic −0.271%), late jumps (arXiv:2211.07424, ≤ +2.90%), Planck+BAO N_eff = 2.99 (+0.34/−0.33, 7.06 × 10⁶× headroom at z = 1100), DCDM lifetime proxy > 249.6 Gyr (arXiv:2203.07440, 894× at z = 1100).',
    predicted: 'Baryons 4.16 × 10⁻³¹ s⁻¹ (z_hadron); span 10¹²× to 3.22 × 10²³×',
    openedData: 'White-CSL: −0.030% XENONnT / −3.94% Majorana (wrong sign); causal-set light ≤ +0.143%; DM & ν open',
    scope: 'Mechanism-specific bounds only (never model-independent); early leaks (z ≥ 10⁹) freeze before recombination',
    formalStatus: 'Equivalence & FLRW integral proved (E0)',
    candidates: [
      {
        name: 'White-noise spontaneous collapse on atoms',
        status: 'TOO WEAK',
        tone: 'is-bad',
        detail: 'Heats ordinary matter instead of draining energy (the wrong sign to build positive dark energy) and is capped at −0.030% by XENONnT and −3.94% by Majorana.',
      },
      {
        name: 'Late-universe photon drift and late jumps',
        status: 'TOO WEAK',
        tone: 'is-bad',
        detail: 'Post-recombination causal-set photon drift can supply at most +0.143% of observed dark energy, and late jumps at most +2.90%.',
      },
      {
        name: 'Dark-matter, neutrino, and early-universe leaks',
        status: 'OPEN',
        tone: 'is-open',
        detail: 'Published data leave wide headroom for dark-matter, neutrino, and very early leaks, and the theory fixes no specific rate.',
      },
    ],
  },
  {
    id: 'curvature',
    num: '2',
    short: 'Curvature-dependent horizon entropy',
    matLabel: 'Curvature entropy',
    title: 'Door 2 · Curvature-dependent horizon entropy',
    pill: 'OPEN',
    pillTone: 'is-open',
    verdictLabel: 'Fails at Q3 (no fixed range) · open',
    blocker: 'Question 3: free interaction range below 54 micrometers',
    qs: ['yes', 'yes', 'no', 'yes', 'yes'],
    qNotes: 'Fixes the short-range pull at one-third of ordinary gravity, but sets no number for how far that extra pull reaches.',
    plain: 'If horizon entropy depends on spacetime curvature as well as area, gravity picks up an extra short-range pull, for a small body about one-third as strong as ordinary gravity. Ultra-sensitive torsion balances measuring the pull between masses fractions of a millimeter apart can detect or bound this extra force. Our Lean proof shows this model differs genuinely from general relativity whenever its coupling is nonzero; published torsion-balance tests cap its range below 54.0 micrometers, while shorter ranges stay open because no length scale is fixed.',
    expert: 'Higher-order horizon entropy S = η (1 + a₂ R) A introduces curvature derivatives (□R and ∇∇R), escaping pointwise rigidity. Lean (ChainObservationalEquivalence.lean, zero sorry, E0) proves exact equivalence with quadratic f(R) = R + (a₂/2) R² field equations and separation from general relativity whenever a₂ ≠ 0. For a static round dust ball in a weak field with Λ = 0, Lean (HigherCurvatureWeakFieldYukawa.lean, E0) proves: if the field outside is Newton plus Yukawa, then λ_R = √(3a₂) and the strength lies between 1/3 and (1/3)·sinh(R₀/λ_R)/(R₀/λ_R). No such ball is built in the file. Point-mass strength: α_R = 1/3, range λ_R = √(3|a₂|). Eöt-Wash 2020 (arXiv:2002.11761, 95% CL read at |α| = 1/3): λ_R < 54.0 μm, |a₂| < 9.72 × 10⁻¹⁰ m², scalaron mass m₀ > 3.65 meV. HUST-2020 corroborates λ_R < 57.5 μm (|a₂| < 1.10 × 10⁻⁹ m²); all smaller |a₂| > 0 stay open.',
    predicted: 'Fixed Yukawa strength α_R = 1/3; range λ_R = √(3|a₂|) unfixed',
    openedData: 'Eöt-Wash 2020 (|α| = 1/3, 95% CL): λ_R < 54.0 μm, |a₂| < 9.72 × 10⁻¹⁰ m², m₀ > 3.65 meV',
    scope: 'HUST-2020 corroborates λ_R < 57.5 μm (|a₂| < 1.10 × 10⁻⁹ m²); all smaller |a₂| > 0 stay open',
    formalStatus: 'Modified Einstein equivalence and weak-field strength proved (E0)',
    candidates: [
      {
        name: 'Quadratic curvature horizon entropy',
        status: 'OPEN',
        tone: 'is-open',
        detail: 'Fixes the extra short-range pull at one-third of ordinary gravity, but sets no length scale. Short-range torsion balances cap the range below 54.0 micrometers; shorter ranges remain open.',
      },
    ],
  },
  {
    id: 'classical',
    num: '3',
    short: 'Classical or noisy gravity',
    matLabel: 'Classical gravity',
    title: 'Door 3 · Classical gravity and noisy horizon rules',
    pill: 'OPEN',
    pillTone: 'is-open',
    verdictLabel: 'Fails at Q3 (no single number) · open',
    blocker: 'Question 3: tradeoff bounds the product of noise and decoherence, not either rate alone',
    qs: ['yes', 'yes', 'no', 'split', 'na'],
    qNotes: 'Lean proves both finite-jump and continuous-time tradeoffs between classical noise and quantum decoherence; experimental measurements are not yet compared on this page.',
    plain: 'If spacetime stays strictly classical instead of becoming quantum-entangled, gravity must carry random noise while also eroding quantum superpositions. Force-noise sensors searching for tiny gravitational jitter and matter-wave interference experiments checking how long superpositions last press on this tradeoff from opposite sides. Our Lean proofs establish both the finite-jump and continuous-time mathematical tradeoffs linking decoherence to classical noise under explicit assumptions; the experimental measurements are not yet compared on this page, and the math alone leaves each individual rate open.',
    expert: 'Two kernel-checked E0 theorems (zero sorry, 3 standard axioms) cover the mathematical tradeoff without claiming experimental comparison here. (1) Finite-jump tradeoff (PhysProof.Physics.Quantum.OppenheimDecoherenceTradeoff, oppenheim_matrix_schur_tradeoff): for finitely many classical jumps with positive-semidefinite rate matrices, assuming D₀ has a Hermitian right inverse D₀⁻¹, complete positivity forces D₁ D₀⁻¹ D₁ᴴ ≤ 2 D₂ and scalar ‖d₁‖² ≤ 2 d₂ d₀ (no time evolution, fields, or gravity in this Lean file). (2) Continuous-time Markovian tradeoff (PhysProof.Physics.QuantumGravity.ContinuousClassicalQuantumTradeoff, continuousCQ_ccp_iff_block_psd_and_tradeoffs & twoMass_newtonian_jitter_decoherence_bound): for a constant-coefficient finite-mode continuous CQ generator with symmetric D₂ and coupling operators linearly independent of the identity, conditional complete positivity holds iff fromBlocks D2Complex ((1/2)•D1) ((1/2)•D1)ᴴ D0 is positive semidefinite (giving ‖D₁ i α‖² / 4 ≤ D₂ i i · Re(D₀ α α)), and for a two-position superposition of mass m₁ exerting an assumed Newtonian drift difference m₂ Δa on classical mass m₂ (with Hermitian H, D₀ and positive G_N, m₁, m₂, r₀, Δx), (m₂ Δa)² / 8 ≤ D₂ · Γ. Experimental measurements are not yet compared on this page.',
    predicted: 'Finite-jump D₁ D₀⁻¹ D₁ᴴ ≤ 2 D₂; continuous two-mass (m₂ Δa)² / 8 ≤ D₂ · Γ',
    openedData: 'Experimental measurements are not yet compared on this page',
    scope: 'Pure non-relativistic mathematical tradeoffs (E0); neither proves gravity classical nor compares against lab data here',
    formalStatus: 'Finite-jump & continuous CQ tradeoffs proved (E0)',
    candidates: [
      {
        name: 'Finite-jump classical gravity tradeoff',
        status: 'OPEN',
        tone: 'is-open',
        detail: 'For discrete classical jumps coupled to quantum matter, valid probabilities force a strict tradeoff between decoherence and random jitter without fixing either rate alone. Experimental measurements are not yet compared on this page.',
      },
      {
        name: 'Continuous-time classical gravity tradeoff',
        status: 'OPEN',
        tone: 'is-open',
        detail: 'For a coupling in continuous time, the positivity condition forces a lower bound on the product of momentum jitter and decoherence rate. Experimental measurements are not yet compared on this page.',
      },
    ],
  },
  {
    id: 'variance',
    num: '4',
    short: 'Trembling horizons (variance = mean)',
    matLabel: 'Variance = mean',
    title: 'Door 4 · Trembling horizons (variance equals mean)',
    pill: 'Q1 & Q3',
    pillTone: 'is-bad',
    verdictLabel: 'Fails at Q1 and Q3; rough data estimate speaks against α = 1',
    blocker: 'Question 1: adds 6 to 8 extra physical choices plus a free coupling α',
    qs: ['no', 'yes', 'no', 'yes', 'split'],
    qNotes: 'Horizon entropy does not fix fluctuation size (slider below), reaching an interferometer signal adds 6 to 8 extra choices plus free α, and our rough estimate from published data speaks against α = 1.',
    plain: 'If a causal horizon’s entropy fluctuates as strongly as its average value and couples into light travel times, sensitive laser interferometers would pick up faint extra mirror jitter. High-frequency optical interferometers such as Holometer, LIGO, QUEST, and the funded GQuEST experiment search for this correlated length noise at megahertz frequencies. Our Lean proof shows that knowing a horizon’s entropy count never fixes its tremor (try the slider below); turning that idea into a noise prediction adds 6 to 8 extra physical choices plus a free coupling α, and our rough estimate from published data speaks against α = 1 while smaller α stays open for GQuEST.',
    expert: 'Pure spectral theorem (EntropyFluctuationBound.lean, entropy_fluctuation_sharp_oneNat_threshold, zero sorry, E0): knowing finite dimension d and entropy S leaves modular variance V = Var(−ln ρ) unfixed across a sharp 1-nat uniform-gap threshold (D ≤ δ < 1 eventually forces V < S as d → ∞, whereas spikyUniformStateParam c d achieves D → c and V/S → c). Turning Var(−ln ρ) = S into the optical interferometer noise spectrum sqrt(α l_p L² / (8 π² c)) (peak ASD 2.925 × 10⁻²² m / √Hz around f ≈ 15.6 MHz at α = 1, L = 5 m) adds 6 to 8 non-informational EFT assumptions: flat-space causal-diamond holography, operator backreaction, breathing-mode pixellon metric, thermal occupation, free O(1) coupling α, transverse coherence, and an IR cutoff (arXiv:2404.07524, arXiv:2209.07543). Our rough estimate from published data (Holometer arXiv:1703.08503, aLIGO O3, QUEST 280.2× above) speaks against α = 1; funded GQuEST targets α < 0.6 (60 h) and α < 0.1 (2,160 h).',
    predicted: 'At α = 1, L = 5 m: peak ASD = 2.925 × 10⁻²² m / √Hz (f ≈ 15.6 MHz)',
    openedData: 'Our rough estimate from published data (Holometer, aLIGO O3; QUEST 280.2× above) speaks against α = 1',
    scope: 'Adds 6 to 8 extra EFT choices; our rough estimate from published data speaks against α = 1, while smaller α stays open for GQuEST',
    formalStatus: '1-nat threshold & PSD arithmetic proved (E0)',
    candidates: [
      {
        name: 'Horizon-tremor interferometer noise (GQuEST)',
        status: 'Q1 & Q3',
        tone: 'is-bad',
        detail: 'Adds 6 to 8 extra physical choices beyond horizon entropy and leaves a free coupling constant α. Our rough estimate from published data speaks against α = 1; smaller α remains open for GQuEST.',
      },
    ],
  },
  {
    id: 'discrete',
    num: '5',
    short: 'Discrete spacetime grid & clocks',
    matLabel: 'Discrete grid',
    title: 'Door 5 · Discrete spacetime grid and fundamental clocks',
    pill: 'OPEN',
    pillTone: 'is-open',
    verdictLabel: 'Fails at Q3 and Q4 · open',
    blocker: 'Question 3 & 4: free smearing length, or clock decoherence far beyond labs',
    qs: ['yes', 'yes', 'no', 'no', 'yes'],
    qNotes: 'The smearing length is unfixed (single-point cosmological curvature forces at least 58.4 m), existing smooth-wave lab bounds do not transfer, and clock decoherence is out of reach.',
    plain: 'If spacetime is built from discrete random points instead of a smooth fabric, waves must average over a smearing patch larger than the Planck length, or quantum states could lose coherence against fundamental physical clocks. Dedicated non-analytic wave-propagation tests (still only proposed) or ultra-high-energy coherent superpositions would be needed to detect either effect. Our Lean proof shows single-sprinkling curvature recovery works only with macroscopic smearing while unsmeared operators fail on a constant test field; the smearing length is unfixed, existing smooth-wave lab limits do not apply, and clock decoherence sits far beyond reachable energies.',
    expert: 'Single-sprinkling 4D causal-set convergence (DeSitterFourDimensionalSingleSetConcentration.lean, smearedSprinkledOperator4_power_tendsto_in_prob, zero sorry, E0): on 4D flat-slice de Sitter causal diamonds (H > 0, x.1 < 0, p ∈ chronologicalPast x) for smooth (C^∞) test fields φ, the smeared Benincasa-Dowker operator □_ρ with ε = ρ^(−α) converges in L² and probability to □φ − (R/2)φ at one tip for α ∈ (2/3, 1) (with α > 3/5 as the sharper open lower target), while for φ ≡ 1 (ρ ≥ 54 H⁴, δ ≤ 6 H²) the unsmeared operator deviates by ≥ δ with probability 1. Single-point cosmological curvature recovery forces l_k ≥ 58.35 m (α = 3/5, R_H), 65.38 m (R_dS), or 673.0 km (Lean α = 2/3, R_H), whereas ensemble averages fail Q4. Non-analytic □_ρ (arXiv:1611.07959) has no direct lab bound yet: analytic optomechanical (2 × 10⁻¹⁵ m, arXiv:1512.08485) and LHC (7 × 10⁻²⁰ m, arXiv:1605.03973) limits do not transfer; a ²⁰Na gamma test is proposed only. Relational optimal-clock decoherence exp(−ω² t_P^(4/3) T^(2/3)) (arXiv:gr-qc/0603090) needs coherent ΔE ~ 10¹⁰ to 2.14 × 10¹² eV over 10⁴ s.',
    predicted: 'l_k ≥ 58.4 m (α = 3/5, R_H) or 673 km (Lean α = 2/3); clock ΔE ~ 2.14 × 10¹² eV',
    openedData: 'No direct lab bound on non-analytic □_ρ yet (analytic drumhead and LHC bounds do not transfer)',
    scope: 'Analytic drumhead (2 × 10⁻¹⁵ m) and LHC (7 × 10⁻²⁰ m) bounds quarantined; ²⁰Na gamma test proposed only',
    formalStatus: 'Single-set concentration α ∈ (2/3, 1) proved (E0)',
    candidates: [
      {
        name: 'Smeared wave motion on a random discrete spacetime',
        status: 'OPEN',
        tone: 'is-open',
        detail: 'Leaves its smearing length unfixed; single-point cosmological curvature demands tens of meters or more, averages give nothing measurable, and no direct lab test covers this non-analytic operator yet.',
      },
      {
        name: 'Fundamental clock decoherence',
        status: 'FAILS Q4',
        tone: 'is-open',
        detail: 'Gives a fixed scaling law with no free constant, but seeing decoherence over a few hours would need an unreachable coherent energy spread.',
      },
    ],
  },
  {
    id: 'area',
    num: '6',
    short: 'Log, fractal, or whole-bit area',
    matLabel: 'Log & whole bits',
    title: 'Door 6 · Logarithmic, fractal, or whole-bit horizon area',
    pill: 'OPEN',
    pillTone: 'is-open',
    verdictLabel: 'Fails at Q3 or Q4 · open',
    blocker: 'Question 3 & 4: free constants, or over 72 orders of magnitude below tests',
    qs: ['split', 'yes', 'no', 'split', 'yes'],
    qNotes: 'Log-area shifts sit over 72 orders of magnitude below Cassini for a solar-mass black hole; fractal area powers and whole-bit steps leave free constants.',
    plain: 'If horizon entropy stops growing strictly in proportion to area (adding a logarithmic term, a fractal power, discrete area steps, or a volume term), gravity’s strength would shift with horizon size or black holes would reflect waves at discrete frequencies. Spacecraft gravity tracking (Cassini), early-universe element abundances, and future gravitational-wave observatories such as LISA probe different versions of this idea. Our Lean proof shows a logarithmic area term differs from general relativity across two horizon sizes yet stays more than 70 orders of magnitude below Cassini for a solar-mass black hole; small fractal powers and whole-bit spacings remain open with no fixed number.',
    expert: 'Log-area running (ChainObservationalEquivalence.lean, LogAreaSolutions, zero sorry, E0): on preconnected open U with ħ > 0, G > 0, A > 0, and 1 + 4 γ_log G ħ / A > 0, a logarithmic correction γ_log ln A equals GR with rescaled G at one area, separates from every constant-G GR solution across two distinct areas A₁ < A₂, and stays below 10⁻⁷⁰ for solar-mass black holes (r ≥ 2950 m, |γ_log| ≤ 1000, G ħ ≤ (17 × 10⁻³⁶)²). For 1 M☉, 4 ℓ_P² / A = 9.53 × 10⁻⁷⁸ lies 72.4 decades below Cassini’s 2.3 × 10⁻⁵ PPN γ uncertainty. Barrow power-law exponent Δ ∈ [0, 1] is capped at Δ ≤ 1.4 × 10⁻⁴ by BBN (arXiv:2010.00986). Bekenstein-Mukhanov area quantization (arXiv:gr-qc/9505012, arXiv:2007.13761) leaves degeneracy spacing α unfixed and waits for LISA. De Sitter volume-law entropy (arXiv:1611.02269) adds multiple extra assumptions beyond the area law (fails Q1).',
    predicted: '1 M☉ log-area shift 9.53 × 10⁻⁷⁸; Barrow Δ unfixed; whole-bit spacing α unfixed',
    openedData: 'Cassini uncertainty 2.3 × 10⁻⁵ (72.4 decades larger); BBN Δ ≤ 1.4 × 10⁻⁴; LISA needed for bits',
    scope: 'Tiny positive couplings stay open; volume-law entropy adds multiple extra assumptions (fails Q1)',
    formalStatus: 'Log-area running & Cassini bound proved (E0)',
    candidates: [
      {
        name: 'Logarithmic correction to horizon area',
        status: 'OPEN',
        tone: 'is-open',
        detail: 'Leaves its coefficient unfixed, and for a solar-mass black hole the fractional shift sits 72.4 orders of magnitude below Cassini’s spacecraft tracking precision.',
      },
      {
        name: 'Fractal power-law area (Barrow entropy)',
        status: 'OPEN',
        tone: 'is-open',
        detail: 'Leaves a free fractal exponent; Big Bang nucleosynthesis caps it at 1.4 × 10⁻⁴, leaving smaller nonzero values open.',
      },
      {
        name: 'Whole-bit horizon area steps',
        status: 'OPEN',
        tone: 'is-open',
        detail: 'Leaves the area step spacing unfixed; direct gravitational-wave checks of black-hole reflectivity wait for future detectors such as LISA.',
      },
      {
        name: 'Volume-law horizon entropy',
        status: 'FAILS Q1',
        tone: 'is-bad',
        detail: 'Adds multiple extra physical assumptions beyond the area law, including volume-dependent entropy and an elastic dark force.',
      },
    ],
  },
]);

export const HORIZON_PRESETS = Object.freeze([
  { id: 'quiet', label: 'Quiet (c = 0.00)', c: 0.0, lnD: 20.0, desc: 'Uniform state across all d microstates: gap D = 0 and variance V = 0.' },
  { id: 'below', label: 'Below cliff (c = 0.50)', c: 0.5, lnD: 40.0, desc: 'Gap stays below 1 nat: proved tail-split bound forces V < S as d grows.' },
  { id: 'cliff', label: '1-nat cliff (c = 1.00)', c: 1.0, lnD: 20.0, desc: 'Sharp threshold: losing ~1 nat out of ln d lets V/S approach 1.' },
  { id: 'tremble', label: 'Trembling (c = 1.80)', c: 1.8, lnD: 40.0, desc: 'Above 1 nat: entropy is still ~95% of ln d, yet modular variance beats entropy (V > S).' },
  { id: 'd3', label: 'Tiny d = 3', c: 1.0, lnD: 1.1, desc: 'Smallest spiky witness near d = 3 (ln 3 ≈ 1.099): V already exceeds S.' },
]);

const THEOREMS = [
  [
    'lorentzInvariant_null_curvature_scalar_eq_const_ricci',
    '∃! c : ℝ, ∀ R k, IsFutureNull k → F R k = c · ricciNull R k (and Weyl witness vanishes identically)',
    'Pointwise 4D algebraic curvature tensor (antisymmetry + Bianchi); F additive in R (hadd), scales by s² under positive rescaling of a future light direction (hscale, s > 0), SO+(1,3)-invariant (hlorentz); 4 sharpness controls',
    'Proved in Lean (NullCurvatureTensorRigidity.lean, 3 standard axioms [propext, Classical.choice, Quot.sound]): under hadd, hscale, and SO+(1,3) invariance, Weyl curvature drops out and only c · Ric(k, k) survives pointwise.',
    'If a local curvature rule at a point on a horizon is additive in curvature, quadratic under positive rescaling of a future light direction, and SO+(1,3)-invariant, it reduces to a single constant times the Ricci null projection.',
  ],
  [
    'pointwise_curvature_clausius_solutions_eq_gr_rescaled_G & clausius_rescaled_G_witness_and_four_doors',
    'ModifiedPointwiseSolutions U ħ G F = NonlinearGRSolutions U G_eff with G_eff = G / (1 + 4 G ħ c), paired with six escape-door separation witnesses',
    'IsPreconnected U, ħ > 0, G > 0, hadd, hscale, SO+(1,3) hlorentz, and positive rescaled coupling 1/(4 G ħ) + c > 0 (1 + 4 G ħ c > 0); witness theorem also assumes nonzero door couplings and A₁ < A₂',
    'Proved in Lean (ClausiusLocalCurvatureInvariance.lean, 3 standard axioms [propext, Classical.choice, Quot.sound], zero sorry): lifts pointwise algebraic rigidity into ModifiedPointwiseSolutions = NonlinearGRSolutions U G_eff under IsPreconnected U, ħ > 0, G > 0, hadd, hscale, hlorentz, and 1 + 4 G ħ c > 0, and bundles six escape-door witnesses.',
    'Proved theorem lifting pointwise rigidity to rescaled G (assuming positive rescaled coupling) and separating the six escape doors from general relativity.',
  ],
  [
    'entropy_fluctuation_sharp_oneNat_threshold',
    'Tail-split bound V ≤ (t/(t−1)) D ln d + t² + 1; if D ≤ δ < 1 eventually as d → ∞ then V < S eventually; for every c > 0, spikyUniformStateParam c d has D → c and V/S → c; for δ > 1, ∃ family with D ≤ δ and V > S',
    'Finite-dimensional MState (Fin d) with d n → ∞, t > 1, c > 0 (and 0 < c < ln d for the spiky branch); pure spectral math (E0), no horizon backreaction or interferometer model',
    'Proved in Lean (EntropyFluctuationBound.lean, 3 standard axioms, zero sorry): establishes the sharp 1-nat asymptotic separation between entropy count and modular variance.',
    'Pure spectral theorem proving the sharp 1-nat asymptotic threshold between quiet and trembling states with the same microstate count.',
  ],
  [
    'flrw_variable_lambda_integral_and_bounds',
    'ΔΛ = 8πG ∫_{t₁}^{t₂} ξ(t) ρ(t) dt with equivalence to VariableLambdaSolutions, sign monotonicity (ξ ≥ 0 raises Λ, ξ ≤ 0 lowers Λ), and 3 explicit dust witnesses (+leak, −leak, 0-leak)',
    'Smooth flat FLRW on timeSlab (a > 0, G > 0, ħ > 0, smooth ρ, p, φ), ρ′ + 3 H (ρ + p) = −ξ ρ, local Clausius (η = 1/(4 G ħ)), 8πG ∇T = ε ∂φ; monotonicity & upper bounds assume ρ ≥ 0 (strict ρ > 0) and t₁ ≤ t₂ (strict t₁ < t₂)',
    'Proved in Lean (VariableLambdaEnergyLeak.lean, 3 standard axioms, zero sorry): formalizes the FLRW integral linking energy non-conservation to ΔΛ and monotonicity bounds for ρ ≥ 0, t₁ ≤ t₂.',
    'Proves how energy lost by matter or radiation integrates into a changing cosmological term in flat expanding spacetimes, and when Λ rises or falls.',
  ],
  [
    'nonlinear_chain_solutions_eq_gr_solutions (+ higherCurvature, variable_lambda, nonEquilibrium, logArea)',
    'Unmodified chain equals GR + constant Λ; quadratic f(R), variable Λ, and two-scale log-area separate from GR; Einstein-tensor shear and single-area log-area rescale G; 1 M☉ log-area shift < 10⁻⁷⁰ < Cassini 2.3 × 10⁻⁵',
    'IsPreconnected U, ħ > 0, G > 0, AdmissibleSpacetime; shear assumes 1 − 4 G ħ ζ > 0; log-area assumes A > 0, 1 + 4 γ_log G ħ / A > 0; Cassini comparison assumes r ≥ 2950 m, |γ_log| ≤ 1000, G ħ ≤ (17 × 10⁻³⁶)²',
    'Proved in Lean (ChainObservationalEquivalence.lean, 3 standard axioms, zero sorry): proves the baseline GR equivalence and individual separation/collapse theorems for the continuum doors under explicit positivity and parameter bounds.',
    'Establishes that the unmodified horizon-entropy chain equals general relativity and proves which continuum changes genuinely differ from it under their stated positivity conditions.',
  ],
  [
    'oppenheim_matrix_schur_tradeoff',
    'Block-PSD / Schur-complement tradeoff D₁ D₀⁻¹ D₁ᴴ ≤ 2 D₂, scalar bound ‖d₁‖² ≤ 2 d₂ d₀, sharp witness, and non-CP negative control',
    'Finitely many classical jumps with positive-semidefinite rate matrices; matrix Schur bound additionally assumes D₀ has a Hermitian right inverse D₀⁻¹ (K.D0 * D0inv = 1, D0inv.IsHermitian); no time evolution, no fields, and no gravity in Lean',
    'Proved in Lean (OppenheimDecoherenceTradeoff.lean, 3 standard axioms, zero sorry): formalizes the algebraic complete-positivity decoherence-diffusion tradeoff assuming a Hermitian inverse D₀⁻¹ for the matrix form.',
    'Proves the finite-jump mathematical tradeoff forcing classical-quantum hybrids to trade decoherence against classical noise (assuming invertible Hermitian D₀⁻¹ in the matrix form).',
  ],
  [
    'continuousCQ_ccp_iff_block_psd_and_tradeoffs & twoMass_newtonian_jitter_decoherence_bound',
    'CCP iff tradeoffBlock is PSD, ‖D₁ i α‖² / 4 ≤ D₂ i i · Re(D₀ α α), Schur complements, and two-mass bound (m₂ Δa)² / 8 ≤ D₂ · Γ (velocity form Δa² / 8 ≤ (D₂ / m₂²) · Γ)',
    'Constant-coefficient finite-mode continuous CQ generator with symmetric D₂ and coupling operators linearly independent of identity; two-mass bound also assumes Hermitian H and D₀, positive G_N, m₁, m₂, r₀, Δx, and assumed Newtonian drift difference m₂ Δa; non-relativistic, no lab comparison in Lean',
    'Proved in Lean (ContinuousClassicalQuantumTradeoff.lean, 3 standard axioms, zero sorry): formalizes the continuous-time Markovian classical-quantum complete-positivity tradeoff and two-mass Newtonian jitter-decoherence bound.',
    'Proves the continuous-time mathematical tradeoff linking classical momentum jitter and quantum decoherence; experimental measurements are not yet compared on this page.',
  ],
  [
    'smearedSprinkledOperator4_power_tendsto_in_prob',
    'Smeared 4D Benincasa-Dowker operator □_ρ converges in L² and probability to □φ − (R/2)φ at one tip for ε = ρ^(−α), α ∈ (2/3, 1); unsmeared operator on φ ≡ 1 deviates by ≥ δ with probability 1',
    '4D flat-slice de Sitter causal diamonds (H > 0, x.1 < 0, p ∈ chronologicalPast x), single Poisson sprinkling at density ρ → ∞, smooth (C^∞) test field φ, α ∈ (2/3, 1); unsmeared control assumes φ ≡ 1, ρ ≥ 54 H⁴, δ ≤ 6 H²',
    'Proved in Lean (DeSitterFourDimensionalSingleSetConcentration.lean, 3 standard axioms, zero sorry): proves single-sprinkling convergence holds for macroscopic smearing α ∈ (2/3, 1) (with α > 3/5 as the sharper open lower target), while the unsmeared operator deviates with probability 1 on φ ≡ 1.',
    'Proves single-point curvature recovery on one random sprinkling holds for macroscopic smearing α ∈ (2/3, 1), while the unsmeared operator fails with probability 1 on the constant-1 test field.',
  ],
];

const fmtSci = (v, digits = 2) => {
  if (!Number.isFinite(v)) return '0';
  if (v === 0) return '0';
  const sign = v < 0 ? '−' : '';
  const a = Math.abs(v);
  if (a >= 0.01 && a < 10000) {
    return `${sign}${a.toFixed(a < 1 ? 3 : a < 100 ? 2 : 1)}`;
  }
  const exp = Math.floor(Math.log10(a));
  const mant = a / 10 ** exp;
  const sup = [...String(Math.abs(exp))].map((ch) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[ch]).join('');
  return `${sign}${mant.toFixed(digits)} × 10${exp < 0 ? '⁻' : ''}${sup}`;
};

const fmtCount = (lnD) => {
  const log10 = lnD / Math.LN10;
  if (log10 < 4) return Math.round(Math.exp(lnD)).toLocaleString('en-US');
  const exp = Math.floor(log10);
  const mant = 10 ** (log10 - exp);
  const sup = [...String(exp)].map((ch) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[ch]).join('');
  return `${mant.toFixed(2)} × 10${sup}`;
};

const fmtSignedPct = (share) => {
  const sign = share > 0 ? '+' : share < 0 ? '−' : '';
  const a = Math.abs(share);
  if (a >= 10) return `${sign}${fmtSci(a, 2)}×`;
  const p = a * 100;
  if (p >= 1) return `${sign}${p.toFixed(2)}%`;
  if (p >= 0.01) return `${sign}${p.toFixed(3)}%`;
  return `${sign}${fmtSci(p, 2)}%`;
};

const f1 = (v) => v.toFixed(1);

export async function mountLabPanel(container, { onOpenSource } = {}) {
  kit.styles('lab_doors');
  const w = await kit.core('lab_doors');

  let activeDoorIdx = 0;
  let d0Shift = 0.5; // 4 G hbar c
  let d1Sector = 'baryons';
  let d1Cutoff = 'hadron';
  let d2LambdaUm = 54.0;
  let d3Sub = 'finite'; // 'finite' | 'continuous'
  let d4Alpha = 1.0;
  let d5Mode = 'a35'; // 'a35' | 'a23' | 'clock'
  let d6Mass = 1.0;

  let cTarget = 1.2;
  let lnD = 50.0;

  /* ---------------------------------------------------------------- Card 1: plain intro at top, zero Lean names */

  const introCard = card('The question in plain words');
  const intro = el(
    'p',
    'dr-intro',
    'Follow the standard horizon-entropy road to gravity and you land right back on Einstein’s general relativity, with nothing different to measure. So where could a real difference still hide? On this page you can open the seven doors the math leaves behind, read each in plain words (with technical details behind “For experts”), and drag a slider comparing two horizons with the exact same microstate count, one quiet and one trembling. Two surprises stand out: out of 25 proposals checked against five rules of our own choice (13 have a row in the table and 12 were dropped in one line), zero pass all five; and a horizon can tremble as strongly as its whole entropy while giving up barely one unit of it.'
  );

  const verdict = el('dl', 'lk-verdict');
  for (const [kind, name, text, parts] of [
    [
      'is-yes',
      'Local curvature at a point: closed',
      'Any symmetric local curvature rule evaluated at a single point on a horizon can only rescale Newton’s constant G, leaving tidal stretching at zero and nothing observable changed from general relativity (exact conditions under “For experts”).',
      ['Pointwise local curvature rigidity & Clausius lift', 'PROVED', 'Algebraic null-curvature rigidity proves every additive, degree-2 future-null, SO+(1,3)-invariant curvature scalar equals c · Ric(k, k) (Weyl vanishes), and the pointwise-Clausius lift proves that on preconnected U with ħ > 0, G > 0, and positive rescaled coupling 1 + 4 G ħ c > 0 it only rescales G to G / (1 + 4 G ħ c); GR-viscosity shear collapse (1 − 4 G ħ ζ > 0) is also proved (all zero sorry).', 'Adding a symmetric local curvature term at a single point on a horizon cannot produce a different gravity theory; it only rescales G.'],
    ],
    [
      'is-no',
      '25 proposals checked: 0 pass all five rules',
      'Using five rules of our own choice (13 proposals have a row in the table and 12 were dropped in one line), none pass all five. Every candidate behind the open doors either leaves a free number, adds extra physical choices, lies beyond current instruments, or runs into published measurements.',
      ['Five-rule candidate audit (25 proposals)', OFF_KERNEL_TAG, 'Evaluated 13 detailed rows plus 12 one-line drops against five rules of our own choice: Q1 (follows), Q2 (differs), Q3 (fixed number), Q4 (testable), Q5 (survives compared data). Dual-formula parity: 19/19 checks, max rel diff 4.90e-15. Kernel authority 0.', 'None of the 25 ideas passes all five of our chosen rules at once. Most fail at Question 3 because information theory leaves an unfixed constant.'],
    ],
    [
      'is-warn',
      'Open doors are open, not favored',
      'Dark-matter and neutrino energy leaks, curvature terms shorter than 54 micrometers, classical-gravity tradeoffs (whose lab measurements are not yet compared on this page), and discrete-grid wave smearing remain open because no measurement on this page shuts them, not because data point toward them.',
      ['Honest open-door convention', OFF_KERNEL_TAG, 'A door without a decisive experimental check is marked OPEN. Every published energy-leak bound is mechanism-specific, classical-gravity measurements are not yet compared here, and analytic wave-operator limits do not transfer to non-analytic causal-set operators.', 'An open door simply means measurements compared here have not shut it yet.'],
    ],
    [
      'is-live',
      'Same state count, different tremor: 1-nat cliff',
      'Knowing how many states a horizon holds does not tell you how much it trembles. If the state count grows large while the entropy gap stays fixed below 1 nat, fluctuations stay smaller than entropy; once the gap reaches 1 nat, variance can match or exceed entropy.',
      ['Sharp 1-nat asymptotic fluctuation threshold', 'PROVED', 'Pure finite-dimensional spectral theorem: if uniform entropy gap D ≤ δ < 1 eventually as d → ∞, then modular variance V < S eventually; for every c > 0, an explicit spiky-uniform family gives D → c and V/S → c as d → ∞.', 'Two large horizons with almost the exact same entropy can behave completely differently: one completely calm, the other trembling as loudly as its entire entropy.'],
    ],
  ]) {
    const term = tip(el('dt', kind, name), ...parts);
    term.tabIndex = 0;
    verdict.append(term, el('dd', '', text));
  }
  introCard.append(intro, verdict);

  /* ---------------------------------------------------------------- Card 2: Part A · The Seven Doors */

  const doorsCard = card('Part A · The seven doors beyond local gravity (computed in Wasm & off-kernel, not proved)');

  const doorListPane = el('div', 'dr-pane');
  const doorListHead = el('div', 'dr-pane-head');
  doorListHead.append(
    el('span', 'dr-pane-title', 'Pick a door to inspect'),
    el('span', 'dr-pane-sub', '0 of 25 pass our 5 rules')
  );

  const doorButtons = [];
  const doorList = el('div', 'dr-door-list');
  doorList.setAttribute('role', 'group');
  doorList.setAttribute('aria-label', 'Seven mathematical doors beyond local curvature');
  DOORS.forEach((door, idx) => {
    const btn = el('button', 'dr-door-btn');
    btn.type = 'button';
    btn.id = `dr-door-${door.id}`;
    const nameSpan = el('span', 'dr-door-name');
    nameSpan.append(el('span', 'dr-door-num', `#${door.num}`), el('span', '', door.short));
    const pill = el('span', `dr-tag ${door.pillTone}`, door.pill);
    btn.append(nameSpan, pill);
    btn.addEventListener('click', () => {
      activeDoorIdx = idx;
      doorExpert.open = false;
      renderDoors();
    });
    tip(
      btn,
      door.title,
      door.pill,
      `${door.qNotes} Formal status: ${door.formalStatus}.`,
      `Inspect ${door.short.toLowerCase()}: read what would be different, what could show it, and what is known.`
    );
    doorButtons.push(btn);
    doorList.append(btn);
  });

  const qGuide = el('div', 'dr-q-guide');
  qGuide.id = 'dr-q-guide';
  qGuide.append(
    el(
      'p',
      'dr-q-intro',
      'Five rules of our own choice (25 proposals: 13 have a row in the table and 12 were dropped in one line; 0 pass all five):'
    )
  );
  const qList = el('dl', 'dr-q-list');
  for (const [code, question] of FIVE_RULES) {
    qList.append(el('dt', '', code), el('dd', '', question));
  }
  qGuide.append(qList);

  const matrixSvg = svg('svg', {
    class: 'lk-svg dr-matrix-svg',
    id: 'dr-matrix-svg',
    role: 'img',
    'aria-label': 'Five-question scorecard across all seven doors showing zero doors pass all five of our chosen rules',
  });
  tip(
    matrixSvg,
    'Five-question scorecard (Q1 to Q5)',
    OFF_KERNEL_TAG,
    'Five rules of our own choice across 25 proposals (13 with a row in the table, 12 dropped in one line; 0 pass all five). Green = yes, red = no, amber = split by mechanism or subclass, grey = n/a or not yet compared here.',
    'Every door graded on the five rules listed just above. None gets five green dots; the highlighted row matches the selected door.'
  );

  const matKey = el('div', 'dr-mat-key');
  for (const [cls, label] of [
    ['is-yes', 'yes'],
    ['is-no', 'no'],
    ['is-split', 'split'],
    ['is-na', 'n/a or not yet compared'],
  ]) {
    const item = el('span', 'dr-mat-key-item');
    item.append(el('span', `dr-dot ${cls}`), el('span', '', label));
    matKey.append(item);
  }

  doorListPane.append(doorListHead, doorList, qGuide, matrixSvg, matKey);

  /* ---- Right pane: Door Inspector ---- */
  const inspectorPane = el('div', 'dr-pane');
  const inspHead = el('div', 'dr-pane-head');
  const inspTitle = el('span', 'dr-pane-title');
  inspTitle.id = 'dr-insp-title';
  const inspBadge = el('span', 'dr-tag');
  inspBadge.id = 'dr-insp-badge';
  inspHead.append(inspTitle, inspBadge);

  const inspDesc = el('p', 'dr-desc');
  inspDesc.id = 'dr-insp-desc';

  const benchBox = el('div', 'dr-bench');
  benchBox.id = 'dr-bench';
  const benchHead = el('div', 'dr-bench-head');
  const benchTitle = el('span', 'dr-bench-title');
  const benchSub = el('span', 'dr-pane-sub', WASM_TAG);
  benchHead.append(benchTitle, benchSub);
  const benchCtrls = el('div', 'dr-ctrl-row');
  const benchCtrls2 = el('div', 'dr-ctrl-row');
  const benchOut = el('div', 'dr-bench-out');
  benchOut.id = 'dr-bench-out';
  const benchNote = el('p', 'dr-bench-note');
  benchNote.id = 'dr-bench-note';
  benchBox.append(benchHead, benchCtrls, benchCtrls2, benchOut, benchNote);

  const candHeading = el('span', 'dr-pane-title', 'Ideas behind this door');
  const candList = el('ul', 'dr-cand-list');
  candList.id = 'dr-cand-list';

  const doorFacts = kit.facts('drd', [
    ['verdict', 'Verdict', OFF_KERNEL_TAG, 'Honest status of this door across our five chosen rules. Open doors are marked OPEN, never favored.', 'Whether this door is mathematically closed, fails our rules, or stays open.'],
    ['blocker', 'Primary blocker', OFF_KERNEL_TAG, 'Which of our five chosen rules stops candidates behind this door from passing all five questions.', 'The exact reason no candidate behind this door clears all five rules.'],
    ['number', 'Key number', WASM_TAG, 'Characteristic scale, rate, or relation for this door (computed off-kernel unless stated otherwise).', 'The characteristic number or relation behind this door.'],
    ['data', 'Compared data', OFF_KERNEL_TAG, 'Published experimental limits compared on this page (or explicit notice when not yet compared here).', 'What published measurements compared here allow or say.'],
    ['scope', 'Scope and caveat', OFF_KERNEL_TAG, 'Explicit anti-conflation limits: mechanism specificity, non-analytic quarantines, or small-coupling escape.', 'Important warnings so a single mechanism limit is not over-generalized.'],
    ['formal', 'Lean status', 'PROVED', 'Names which mathematical parts of this door are kernel-checked in Lean (zero sorry, 3 standard axioms) vs computed off-kernel.', 'Which part of this door is checked by Lean and which part is computed off-kernel.'],
  ]);
  doorFacts.box.classList.add('dr-door-facts');

  const doorExpert = el('details', 'dr-expert');
  doorExpert.id = 'dr-door-expert';
  const doorExpertSummary = tip(
    el('summary', 'dr-expert-summary', 'For experts'),
    'Technical details for this door',
    'EXPERT',
    'Expands exact mathematical hypotheses, equations, Lean theorem names, and primary paper references for the selected door.',
    'Click to read the exact equations, Lean hypotheses, and paper citations for this door.'
  );
  const doorExpertBody = el('div', 'dr-expert-body');
  const doorExpertText = el('p', 'dr-expert-text');
  doorExpertText.id = 'dr-door-expert-text';
  doorExpertBody.append(doorExpertText, doorFacts.box);
  doorExpert.append(doorExpertSummary, doorExpertBody);

  inspectorPane.append(inspHead, inspDesc, benchBox, candHeading, candList, doorExpert);

  const doorsStage = el('div', 'dr-stage');
  doorsStage.append(doorListPane, inspectorPane);

  const doorStatus = el('p', 'lk-message dr-status');
  doorStatus.id = 'dr-door-status';
  doorStatus.setAttribute('role', 'status');

  doorsCard.append(doorsStage, doorStatus);

  /* ---------------------------------------------------------------- Card 3: Part B · Quiet vs Trembling Horizons */

  const horizonCard = card('Part B · Two horizons with the same count: quiet vs trembling (computed in Wasm)');

  const presetRow = el('div', 'dr-ctrl-row');
  presetRow.append(
    el('span', 'dr-ctrl-label', 'Presets'),
    row(
      ...HORIZON_PRESETS.map((p) =>
        button(
          p.label,
          () => {
            cTarget = p.c;
            lnD = p.lnD;
            renderHorizon();
          },
          [p.label, WASM_TAG, `${p.desc} Sets c = ${p.c.toFixed(2)} nats and ln d = ${p.lnD.toFixed(2)}.`, p.desc],
          `dr-preset-${p.id}`
        )
      )
    )
  );

  function makeSlider(id, label, min, max, step, get, setVal, format, technical, plain) {
    const wrap = el('label', 'dr-slider');
    const head = el('span', 'dr-slider-head');
    const valEl = el('span', 'dr-slider-val');
    valEl.id = `${id}-val`;
    head.append(el('span', '', label), valEl);
    const input = el('input');
    Object.assign(input, { type: 'range', id, min, max, step, value: String(get()) });
    input.setAttribute('aria-label', label);
    input.addEventListener('input', () => {
      setVal(Number(input.value));
      renderHorizon();
    });
    wrap.append(head, input);
    tip(wrap, label, WASM_TAG, technical, plain);
    return {
      node: wrap,
      sync: () => {
        const cur = get();
        if (Math.abs(Number(input.value) - cur) > 1e-6) input.value = String(cur);
        put(valEl, format(cur));
      },
    };
  }

  const cSlider = makeSlider(
    'dr-c-slider',
    'Trembling parameter c (target gap in nats)',
    0.0,
    2.5,
    0.01,
    () => cTarget,
    (v) => { cTarget = v; },
    (v) => (v <= 0.005 ? 'c = 0.00 nats (quiet uniform)' : v >= lnD ? `c = ${v.toFixed(2)} ≥ ln d (uniform fallback)` : `c = ${v.toFixed(2)} nats`),
    'Controls the single elevated microstate weight p_0 = c / ln d of the spiky-uniform family (at c = 0, uniform state p_0 = 1/d). As d → ∞, both entropy gap D and fluctuation ratio V/S converge to c.',
    'Slides the second horizon from completely calm (0) across the sharp 1-nat cliff (1.00) to strong trembling (> 1), while keeping the exact same state count d.'
  );

  const lndSlider = makeSlider(
    'dr-lnd-slider',
    'Horizon log-count ln d (same for both horizons)',
    1.1,
    100.0,
    0.1,
    () => lnD,
    (v) => { lnD = v; },
    (v) => `ln d = ${v.toFixed(1)}  (d ≈ ${fmtCount(v)})`,
    'Total microstate count d = exp(ln d) shared identically by the quiet and trembling horizons. Larger ln d tightens the proved tail-split ceiling toward V/S = D.',
    'Sets how many microstates both horizons hold. Even at d ≈ 10⁴³, losing just 1 nat lets the trembling horizon reach V/S ≈ 1.'
  );

  const slidersGrid = el('div', 'dr-sliders');
  slidersGrid.append(cSlider.node, lndSlider.node);

  /* ---- Left SVG: Quiet vs Trembling Horizons ---- */
  const leftHPane = el('div', 'dr-pane');
  const leftHHead = el('div', 'dr-pane-head');
  leftHHead.append(
    el('span', 'dr-pane-title', 'Same microstate count d: quiet vs trembling'),
    el('span', 'dr-pane-sub', WASM_TAG)
  );
  const horizonsSvg = svg('svg', {
    class: 'lk-svg dr-svg',
    id: 'dr-horizons-svg',
    role: 'img',
    'aria-label': 'Side-by-side comparison of two horizons with the same microstate count, one quiet and one trembling',
  });
  tip(
    horizonsSvg,
    'Quiet vs trembling horizon at identical count d',
    WASM_TAG,
    'Left: uniform state over d microstates (D = 0, V = 0, S = ln d). Right: spiky-uniform state at the exact same d with p_0 = c / ln d on state 0 and (1 − p_0)/(d − 1) on the other d − 1 states. Ring ripple amplitude scales with sqrt(V/S) to visualize modular variance.',
    'Both circles hold the exact same number of states and nearly the same total entropy, yet the right horizon trembles strongly as soon as c passes 1 nat.'
  );
  leftHPane.append(leftHHead, horizonsSvg);

  /* ---- Right SVG: Sharp 1-Nat Cliff ---- */
  const rightHPane = el('div', 'dr-pane');
  const rightHHead = el('div', 'dr-pane-head');
  rightHHead.append(
    el('span', 'dr-pane-title', 'The sharp 1-nat cliff (V / S vs gap D)'),
    el('span', 'dr-pane-sub', WASM_TAG)
  );
  const cliffSvg = svg('svg', {
    class: 'lk-svg dr-svg',
    id: 'dr-cliff-svg',
    role: 'img',
    'aria-label': 'Fluctuation ratio V divided by S versus uniform entropy gap D showing the sharp 1-nat threshold and proved tail-split ceiling',
  });
  tip(
    cliffSvg,
    'Fluctuation ratio V/S vs entropy gap D',
    WASM_TAG,
    'Cyan curve: spiky-uniform family (D, V/S) evaluated in Wasm at the selected ln d. Solid green curve: proved tail-split upper bound min_{t>1} [(t/(t−1)) D ln d + t² + 1] / S evaluated in lab_doors.wasm. White dashed diagonal: d → ∞ limit V/S = D. Vertical dashed green line: sharp 1-nat cliff.',
    'Watch the cyan curve and green proved ceiling both tighten onto the diagonal as ln d grows large: a fixed gap below 1 nat forces variance under entropy; once the gap reaches 1 nat, variance can match or beat entropy.'
  );

  const cliffLegend = el('ul', 'dr-legend');
  for (const [cls, text] of [
    ['is-neon', 'spiky-uniform V/S (this ln d)'],
    ['is-pure', 'proved tail-split ceiling'],
    ['is-diag', 'd → ∞ limit (V/S = D)'],
    ['is-dash', '1-nat cliff (V = S)'],
  ]) {
    const li = el('li');
    li.append(el('span', `dr-swatch ${cls}`), el('span', '', text));
    cliffLegend.append(li);
  }
  rightHPane.append(rightHHead, cliffSvg, cliffLegend);

  const horizonStage = el('div', 'dr-horizon-stage');
  horizonStage.append(leftHPane, rightHPane);

  const horizonFacts = kit.facts('drh', [
    ['count', 'Same count d', WASM_TAG, 'Identical Hilbert-space / microstate count d = exp(ln d) shared by both horizons.', 'How many microstates both horizons hold.'],
    ['quiet', 'Quiet horizon', WASM_TAG, 'Uniform state across all d microstates: S = ln d, gap D = 0, modular variance V = 0, V/S = 0.', 'Entropy and tremor of the calm uniform horizon.'],
    ['s2', 'Trembling entropy', WASM_TAG, 'Von Neumann entropy S = −(p_0 ln p_0 + (1 − p_0) ln q) of the trembling horizon, and its share of ln d.', 'Almost identical to the quiet horizon’s entropy at large d.'],
    ['gap', 'Entropy gap D', WASM_TAG, 'Uniform entropy gap D = ln d − S ≥ 0 (in nats), equal to the relative entropy to the uniform state.', 'How many nats the trembling horizon gives up compared with the quiet one.'],
    ['ratio', 'Trembling V / S', WASM_TAG, 'Ratio of modular variance V = Var(−ln ρ) to entropy S, evaluated live in lab_doors.wasm.', 'Crosses 1.00 right around the 1-nat cliff as d grows.'],
    ['bound', 'Tail-split ceiling', WASM_TAG, 'Proved finite-d upper bound min_{t>1} [(t/(t−1)) D ln d + t² + 1] / S evaluated in lab_doors.wasm. Always ≥ V/S.', 'The proved mathematical ceiling that tightens down toward D as d grows.'],
  ]);

  const horizonStatus = el('p', 'lk-message dr-status');
  horizonStatus.id = 'dr-horizon-status';
  horizonStatus.setAttribute('role', 'status');

  horizonCard.append(presetRow, slidersGrid, horizonStage, horizonFacts.box, horizonStatus);

  /* ---------------------------------------------------------------- Card 4: Collapsed Theorems & Primary Sources */

  const details = el('details', 'dr-details');
  details.id = 'dr-theorems';
  const summary = tip(
    el('summary', 'dr-summary', 'For experts: Lean theorem statements & primary sources (E0 · 3 standard axioms)'),
    'Lean theorems and opened primary papers',
    'PROVED',
    'Expands the Lean theorem declarations, hypotheses, axiom lists (all zero sorry, [propext, Classical.choice, Quot.sound]), and opened primary arXiv references.',
    'Open to read the Lean theorem names, hypotheses, and links to the opened papers.'
  );

  const proofPanel = kit.proved(
    'Eight kernel-checked theorem families (zero sorry, axioms [propext, Classical.choice, Quot.sound], grade E0) back the closed pointwise door, pointwise-Clausius lift, continuum separations, FLRW energy-leak integral, finite-jump and continuous classical-quantum tradeoffs, single-sprinkling smearing, and sharp 1-nat fluctuation cliff. All 25-proposal scores (13 rows + 12 one-line drops against five rules of our own choice) and published experimental bounds are computed off-kernel (kernel authority 0).',
    THEOREMS,
    kit.sources([
      ['Null curvature rigidity', 'PhysProof.Physics.Gravity.NullCurvatureTensorRigidity', 'Proved pointwise SO+(1,3) null curvature rigidity (zero sorry).', 'Open the proved rigidity theorem in Lean.'],
      ['Pointwise Clausius', 'PhysProof.Physics.Gravity.ClausiusLocalCurvatureInvariance', 'Proved pointwise-Clausius lift & six escape-door witnesses (zero sorry).', 'Open the proved pointwise-Clausius theorem in Lean.'],
      ['Entropy fluctuation', 'PhysProof.Physics.QuantumGravity.EntropyFluctuationBound', 'Proved sharp 1-nat threshold and spiky-uniform family (zero sorry).', 'Open the proved 1-nat horizon fluctuation theorem.'],
      ['Variable-Λ FLRW leak', 'PhysProof.Physics.Gravity.VariableLambdaEnergyLeak', 'Proved FLRW integral ΔΛ = 8πG ∫ ξ ρ dt and dust witnesses (zero sorry).', 'Open the proved FLRW energy-leak theorem.'],
      ['Chain equivalence', 'PhysProof.Physics.Gravity.ChainObservationalEquivalence', 'Proved GR equivalence, f(R), shear, variable-Λ, and log-area separations (zero sorry).', 'Open the continuum equivalence and separation theorems.'],
      ['Finite-jump CQ tradeoff', 'PhysProof.Physics.Quantum.OppenheimDecoherenceTradeoff', 'Proved finite-jump Schur-complement tradeoff D₁ D₀⁻¹ D₁ᴴ ≤ 2 D₂ (zero sorry).', 'Open the proved finite-jump classical-quantum tradeoff theorem.'],
      ['Continuous CQ tradeoff', 'PhysProof.Physics.QuantumGravity.ContinuousClassicalQuantumTradeoff', 'Proved continuous-time Markovian CQ tradeoff and two-mass Newtonian jitter-decoherence bound (zero sorry).', 'Open the proved continuous classical-quantum tradeoff theorem.'],
      ['Single-set concentration', 'PhysProof.Foundations.Pregeometry.DeSitterFourDimensionalSingleSetConcentration', 'Proved single-sprinkling 4D de Sitter convergence for α ∈ (2/3, 1) and φ ≡ 1 unsmeared control (zero sorry).', 'Open the proved causal-set single-sprinkling concentration theorem.'],
    ],
    [
      ['Verlinde-Zurek / GQuEST', 'https://arxiv.org/abs/2404.07524', 'arXiv:2404.07524 (GQuEST design, pixellon Eq. (3), Table I, α limits).', 'Opened GQuEST interferometer design paper.'],
      ['XENONnT SR0 CSL', 'https://arxiv.org/abs/2506.05507', 'arXiv:2506.05507 (XENONnT SR0 95% CL white-noise CSL bound).', 'Opened XENONnT spontaneous collapse limit.'],
      ['Eöt-Wash 2020', 'https://arxiv.org/abs/2002.11761', 'arXiv:2002.11761 (short-range Yukawa limit read at |α| = 1/3: λ_R < 54.0 μm).', 'Opened Eöt-Wash short-range gravity test.'],
      ['Belenchia et al. 2016', 'https://arxiv.org/abs/1611.07959', 'arXiv:1611.07959 (non-analytic causal-set d’Alembertian □_ρ with free scale l_k).', 'Opened causal-set nonlocal wave operator paper.'],
    ],
    onOpenSource)
  );

  const detailsBody = el('div', 'dr-details-body');
  detailsBody.append(proofPanel);
  details.append(summary, detailsBody);

  /* ---------------------------------------------------------------- Card 5: Bottom Pair */

  const computedCard = kit.list('Computed in Wasm & off-kernel (not proved) · sources', 'is-numerical', [
    `The 25-proposal audit against five rules of our own choice (13 have a row in the table and 12 were dropped in one line; 0 pass all five), four-sector Planck 2018 energy-leak integrals, and 19 independent dual-formula recomputations (max relative diff ${DOORS_META.max_dual_formula_rel_diff.toExponential(2)}, raw SHA-256 ${DOORS_META.master_raw_sha256.slice(0, 16)}…) are computed off-kernel with kernel authority 0, not proved in Lean.`,
    'In your browser, lab_doors.wasm evaluates the spiky-uniform entropy S, gap D, modular variance V, ratio V/S, Pinsker bound, and optimal tail-split ceiling min_{t>1} [(t/(t−1)) D ln d + t² + 1] / S in IEEE-754 floating-point, plus live door scales (rescaled G, signed Λ shares, short-range f(R) coupling and mass, GQuEST peak noise, causal-set smearing length, and solar-mass log-area shifts). No Lean proof covers this Wasm crate.',
    'Opened literature cited on this page: arXiv:2404.07524, 2209.07543, 1703.08503, 2410.09175, 1604.04183, 2202.01343, 2506.05507, 0810.5591, 2211.07424, 2203.07440, 1807.06209, 2002.11761, 2605.18212, gr-qc/0603090, 1611.07959, 1512.08485, 1605.03973, 2010.00986, gr-qc/9505012, 2007.13761, and 1611.02269.',
  ]);

  const limitsCard = kit.list('Not covered & limits', '', [
    'Open means unshut by tests compared here, never favored: a door marked OPEN simply lacks a decisive experimental check on this page. The five rules Q1 to Q5 are our own choice.',
    'Proved vs off-kernel boundary: algebraic null curvature rigidity, the pointwise-Clausius lift and six escape-door witnesses, the sharp 1-nat fluctuation cliff, the flat-FLRW variable-Λ integral, continuum f(R)/shear/log-area theorems, finite-jump and continuous classical-quantum tradeoffs, and single-sprinkling α ∈ (2/3, 1) convergence are all proved in Lean with zero sorry; the 25-proposal scorecard and experimental numbers are computed off-kernel (kernel authority 0).',
    'Door 3 experimental measurements are not yet compared on this page; Door 4 states only that our rough estimate from published data speaks against α = 1; every Door 1 energy-leak cap applies strictly to its stated mechanism; and analytic optomechanical or LHC bounds do not transfer to non-analytic causal-set wave operators.',
    'The horizon slider illustrates pure finite-dimensional spectral mathematics (E0): it proves entropy count alone never fixes modular variance, without claiming a gravitational backreaction model or interferometer signal.',
  ]);

  const root = el('div', 'lk-root dr-root');
  root.append(introCard, doorsCard, horizonCard, details, kit.pair(computedCard, limitsCard));
  container.replaceChildren(root);

  /* ---------------------------------------------------------------- Part A: Door Bench & Matrix SVG */

  function makeMiniBtn(label, active, onClick, title, tech, plain) {
    const b = button(label, onClick, [title, WASM_TAG, tech, plain]);
    kit.press(b, active);
    return b;
  }

  function renderDoorBench(door) {
    benchCtrls.replaceChildren();
    benchCtrls2.replaceChildren();
    benchCtrls2.hidden = true;
    put(benchSub, WASM_TAG);

    if (door.id === 'local') {
      put(benchTitle, 'Live Wasm check · rescaling Newton’s constant');
      for (const x of [-0.5, 0.0, 0.5, 1.0, 3.0]) {
        const lbl = x === 0 ? 'Shift 0 (GR)' : `Shift ${x > 0 ? '+' : '−'}${Math.abs(x)}`;
        benchCtrls.append(
          makeMiniBtn(
            lbl,
            Math.abs(d0Shift - x) < 1e-9,
            () => { d0Shift = x; renderDoors(); },
            lbl,
            `Evaluates G_eff / G = 1 / (1 + x) at x = 4 G ħ c = ${x} in lab_doors.wasm.`,
            'Test how a local curvature constant rescales Newton’s constant G without changing general relativity.'
          )
        );
      }
      const ratio = w.rescaled_g_ratio(d0Shift);
      put(benchOut, `Shift = ${d0Shift >= 0 ? '+' : '−'}${Math.abs(d0Shift).toFixed(1)}  →  effective gravity strength = ${ratio.toFixed(4)} × G  ·  tidal contribution = 0`);
      put(benchNote, 'Because G is measured directly and tidal curvature drops out, rescaling G leaves every observable prediction of general relativity unchanged.');
      return;
    }

    if (door.id === 'unimodular') {
      put(benchTitle, 'Live Wasm check · four-sector energy leak budget');
      benchCtrls2.hidden = false;
      for (const sec of UNIMODULAR_SECTORS) {
        benchCtrls.append(
          makeMiniBtn(
            sec.label,
            d1Sector === sec.key,
            () => { d1Sector = sec.key; renderDoors(); },
            `${sec.label} sector`,
            `Planck 2018 four-sector budget (${sec.scaling}); evaluates xi_needed and signed Delta Lambda_max / Lambda_obs in lab_doors.wasm.`,
            `Switch the energy-leak budget to ${sec.label.toLowerCase()}.`
          )
        );
      }
      for (const cut of UNIMODULAR_CUTOFFS) {
        benchCtrls2.append(
          makeMiniBtn(
            cut.label,
            d1Cutoff === cut.key,
            () => { d1Cutoff = cut.key; renderDoors(); },
            `Cutoff ${cut.label}`,
            `Sets leak start redshift z_max = ${cut.z} in the Planck 2018 four-sector table.`,
            `See how starting the leak earlier at ${cut.label} shifts the needed rate by orders of magnitude.`
          )
        );
      }
      const sec = UNIMODULAR_SECTORS.find((s) => s.key === d1Sector) || UNIMODULAR_SECTORS[0];
      const cutObj = UNIMODULAR_CUTOFFS.find((c) => c.key === d1Cutoff) || UNIMODULAR_CUTOFFS[2];
      const xiNeed = sec.xi_needed[d1Cutoff];
      const share = w.unimodular_signed_share(sec.bound_xi, xiNeed, sec.is_loss);
      const signWord = sec.is_loss ? 'right sign (+ΔΛ)' : 'wrong sign (−ΔΛ, heats matter)';
      let boundSummary = `Allowed share = ${fmtSignedPct(share)}`;
      if (sec.key === 'baryons') {
        const majShare = w.unimodular_signed_share(sec.bound_xi_alt, xiNeed, 0);
        boundSummary = `XENONnT share = ${fmtSignedPct(share)} · Majorana = ${fmtSignedPct(majShare)}`;
      } else if (sec.key === 'photons') {
        const csExtra = d1Cutoff === 'rec'
          ? ` · causal-set drift (z = 1100) = ${fmtSignedPct(w.unimodular_signed_share(9.838e-22, sec.causal_set_rec_needed, 1))}`
          : '';
        boundSummary = `COBE/FIRAS share = ${fmtSignedPct(share)}${csExtra}`;
      } else if (sec.key === 'neutrinos') {
        boundSummary = `Planck N_eff share = ${fmtSignedPct(share)}`;
      } else if (sec.key === 'dm') {
        boundSummary = `Dark-matter decay share = ${fmtSignedPct(share)}`;
      }
      put(benchOut, `At ${cutObj.label}: needed rate = ${fmtSci(xiNeed, 3)} s⁻¹  ·  ${boundSummary}  ·  ${signWord}`);
      put(benchNote, `${sec.bound_label}. ${sec.mechanism_status}.`);
      return;
    }

    if (door.id === 'curvature') {
      put(benchTitle, 'Live Wasm check · short-range gravity distance');
      for (const [um, tag] of [[10.0, '10 μm (open)'], [38.6, '38.6 μm (strength 1)'], [54.0, '54.0 μm (Eöt-Wash)'], [57.5, '57.5 μm (HUST)'], [100.0, '100 μm (above limit)']]) {
        benchCtrls.append(
          makeMiniBtn(
            tag,
            Math.abs(d2LambdaUm - um) < 1e-6,
            () => { d2LambdaUm = um; renderDoors(); },
            `Range ${um} μm`,
            `Computes |a_2| = λ_R² / 3 and scalaron mass m_0 in lab_doors.wasm at λ_R = ${um} μm.`,
            `Check the curvature coupling and particle mass at a range of ${um} micrometers.`
          )
        );
      }
      const lamM = d2LambdaUm * 1e-6;
      const a2 = w.fr_a2_from_lambda(lamM);
      const m0 = w.fr_m0_mev_from_lambda(lamM);
      const verdictTxt = d2LambdaUm >= 54.0 ? 'above Eöt-Wash 54.0 μm limit at strength 1/3 (95% CL)' : 'open below Eöt-Wash 54.0 μm limit';
      put(benchOut, `Range = ${d2LambdaUm.toFixed(1)} μm  →  coupling = ${fmtSci(a2, 2)} m²  ·  mass = ${m0.toFixed(2)} meV  ·  ${verdictTxt}`);
      put(benchNote, 'Quadratic curvature entropy fixes the extra pull at one-third of ordinary gravity, so the torsion-balance bound sits at 54.0 micrometers rather than 38.6 micrometers. Shorter distances remain open.');
      return;
    }

    if (door.id === 'classical') {
      put(benchTitle, 'Proved mathematical tradeoffs (measurements not yet compared here)');
      put(benchSub, 'PROVED · E0');
      for (const [key, label] of [['finite', 'Finite-jump tradeoff'], ['continuous', 'Continuous-time tradeoff']]) {
        benchCtrls.append(
          makeMiniBtn(
            label,
            d3Sub === key,
            () => { d3Sub = key; renderDoors(); },
            label,
            `Inspects the proved Lean tradeoff theorem (${key === 'finite' ? 'OppenheimDecoherenceTradeoff' : 'ContinuousClassicalQuantumTradeoff'}).`,
            `Switch between the two proved mathematical tradeoffs behind classical gravity.`
          )
        );
      }
      if (d3Sub === 'finite') {
        put(benchOut, 'Finite-jump model (proved in Lean): stronger classical coupling forces a larger product of decoherence and random noise, without fixing either rate alone.');
        put(benchNote, 'Pure mathematical theorem (E0). Experimental measurements are not yet compared on this page; open “For experts” for exact hypotheses.');
      } else {
        put(benchOut, 'Continuous-time model (proved in Lean): for a two-mass Newtonian superposition, (momentum jitter) × (decoherence rate) ≥ (force difference)² / 8.');
        put(benchNote, 'Pure non-relativistic mathematical theorem (E0). Experimental measurements are not yet compared on this page; open “For experts” for exact hypotheses.');
      }
      return;
    }

    if (door.id === 'variance') {
      put(benchTitle, 'Live Wasm check · 5-meter interferometer noise vs coupling α');
      for (const a of [0.1, 0.6, 0.7, 1.0, 3.0]) {
        const lbl = a === 1.0 ? 'α = 1.0 (bench)' : `α = ${a.toFixed(1)}`;
        benchCtrls.append(
          makeMiniBtn(
            lbl,
            Math.abs(d4Alpha - a) < 1e-9,
            () => { d4Alpha = a; renderDoors(); },
            lbl,
            `Computes sqrt(α l_p L² / (8 π² c)) at α = ${a}, L = 5 m in lab_doors.wasm.`,
            `Check the predicted 5-meter interferometer noise peak at coupling α = ${a}.`
          )
        );
      }
      const asd = w.gquest_peak_asd(d4Alpha, 5.0);
      const st = d4Alpha >= 1.0
        ? (d4Alpha === 1.0 ? 'our rough estimate from published data speaks against α = 1' : 'our rough estimate from published data speaks against α ≥ 1')
        : d4Alpha >= 0.6
          ? 'near the rough estimate from published data; 60-hour GQuEST target'
          : 'open for the 2,160-hour GQuEST target';
      put(benchOut, `α = ${d4Alpha.toFixed(1)}, 5 m arm  →  peak noise = ${fmtSci(asd, 3)} m / √Hz  ·  ${st}`);
      put(benchNote, 'Reaching this noise formula adds 6 to 8 extra physical choices beyond horizon entropy. Drag the quiet-vs-trembling slider below to see why entropy count alone never fixes fluctuation size.');
      return;
    }

    if (door.id === 'discrete') {
      put(benchTitle, 'Live Wasm check · discrete smearing length and clock energy');
      for (const [key, label] of [['a35', 'Exponent 3/5'], ['a23', 'Exponent 2/3 (Lean boundary)'], ['clock', 'Optimal clock']]) {
        benchCtrls.append(
          makeMiniBtn(
            label,
            d5Mode === key,
            () => { d5Mode = key; renderDoors(); },
            label,
            `Evaluates causal-set smearing floor l_k = ℓ_P^(1−α) R^α in lab_doors.wasm or optimal-clock ΔE.`,
            `Compare the single-point smearing length at different exponents and the clock decoherence scale.`
          )
        );
      }
      if (d5Mode === 'a35') {
        const lkH = w.causal_set_lk_floor(0.6, DOORS_META.r_hubble_m);
        const lkDs = w.causal_set_lk_floor(0.6, DOORS_META.r_ds_m);
        put(benchOut, `Exponent 3/5:  smearing length ≥ ${lkH.toFixed(2)} m (Hubble)  ·  ${lkDs.toFixed(2)} m (de Sitter)`);
        put(benchNote, 'Recovering cosmological curvature at one point on a single random sprinkling forces a macroscopic smearing length of tens of meters; existing smooth-wave lab limits do not apply to this non-analytic operator.');
      } else if (d5Mode === 'a23') {
        const lkLean = w.causal_set_lk_floor(2 / 3, DOORS_META.r_hubble_m);
        put(benchOut, `Exponent 2/3 (proved Lean boundary):  smearing length ≥ ${(lkLean / 1e3).toFixed(1)} km (Hubble)`);
        put(benchNote, 'At the currently proved Lean convergence boundary α > 2/3, single-point cosmological curvature demands smearing over hundreds of kilometers, while ensemble averages leave Planck-scale smearing unobservable.');
      } else {
        put(benchOut, 'Optimal clock over 10⁴ s:  needs coherent energy spread ≈ 2.14 × 10¹² eV  ·  out of reach (Q4)');
        put(benchNote, 'Measuring quantum evolution against an optimal physical clock gives a fixed scaling law, but hour-scale decoherence requires unreachable coherent energy superpositions.');
      }
      return;
    }

    // Door 6: scale-running, power-law, whole-bit, volume
    put(benchTitle, 'Live Wasm check · logarithmic area shift vs Cassini tracking');
    for (const [m, label] of [[1.0, '1 solar mass'], [10.0, '10 solar masses'], [4.3e6, 'Milky Way center']]) {
      benchCtrls.append(
        makeMiniBtn(
          label,
          Math.abs(d6Mass - m) < 1e-6,
          () => { d6Mass = m; renderDoors(); },
          label,
          `Evaluates 4 ℓ_P² / A for a ${m} solar-mass Schwarzschild black hole in lab_doors.wasm (γ_log = 1).`,
          `Compute how tiny the logarithmic horizon-area shift is for a black hole of mass ${label}.`
        )
      );
    }
    const shift = w.log_area_shift_solar(d6Mass, 1.0);
    const decades = Math.log10(DOORS_META.cassini_ppn_gamma_unc / shift);
    put(benchOut, `Mass = ${d6Mass >= 1e5 ? '4.3 × 10⁶' : d6Mass} M☉  →  fractional shift = ${fmtSci(shift, 2)}  (${decades.toFixed(1)} orders of magnitude below Cassini)`);
    put(benchNote, 'Lean proves this shift stays below 10⁻⁷⁰ for solar-mass horizons under stated bounds, far underneath Cassini’s tracking precision. Small fractal area powers and whole-bit spacings also remain open.');
  }

  function drawMatrix() {
    const width = matrixSvg.clientWidth;
    const height = matrixSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(matrixSvg, { viewBox: `0 0 ${width} ${height}` });

    const narrow = width < 350;
    const labelW = narrow ? 100 : 148;
    const right = width - 8;
    const top = 24;
    const rowH = (height - top - 8) / DOORS.length;
    const colW = (right - labelW) / 5;
    const qLabels = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5'];

    const parts = [];
    for (let c = 0; c < 5; c += 1) {
      const cx = labelW + (c + 0.5) * colW;
      parts.push(svg('text', { class: 'dr-mat-hdr', x: f1(cx), y: 15, 'text-anchor': 'middle' }, qLabels[c]));
    }
    parts.push(svg('line', { class: 'dr-mat-grid', x1: 6, x2: right, y1: top - 2, y2: top - 2 }));

    DOORS.forEach((door, i) => {
      const y0 = top + i * rowH;
      const cy = y0 + rowH * 0.5;
      const isOn = i === activeDoorIdx;
      if (isOn) {
        parts.push(svg('rect', { class: 'dr-mat-row-on', x: 2, y: f1(y0 + 1), width: f1(width - 4), height: f1(rowH - 2) }));
      }
      parts.push(svg('line', { class: 'dr-mat-grid', x1: 6, x2: right, y1: f1(y0 + rowH), y2: f1(y0 + rowH) }));
      const narrowId = door.id === 'unimodular' ? 'leak' : door.id;
      const shortLbl = narrow ? `#${door.num} ${narrowId}` : `#${door.num} ${door.matLabel}`;
      parts.push(svg('text', { class: `dr-mat-lbl${isOn ? ' is-on' : ''}`, x: 8, y: f1(cy + 4), 'text-anchor': 'start' }, shortLbl));

      door.qs.forEach((st, c) => {
        const cx = labelW + (c + 0.5) * colW;
        const cls = st === 'yes' ? 'dr-mat-yes' : st === 'no' ? 'dr-mat-no' : st === 'split' ? 'dr-mat-split' : 'dr-mat-na';
        parts.push(svg('circle', { class: cls, cx: f1(cx), cy: f1(cy), r: isOn ? '5.2' : '4.2' }));
      });
    });

    matrixSvg.replaceChildren(...parts);
  }

  function renderDoors() {
    const door = DOORS[activeDoorIdx] || DOORS[0];
    doorButtons.forEach((b, i) => kit.press(b, i === activeDoorIdx));

    put(inspTitle, door.title);
    put(inspBadge, door.pill);
    inspBadge.className = `dr-tag ${door.pillTone}`;
    put(inspDesc, door.plain);
    put(doorExpertText, door.expert);

    renderDoorBench(door);

    candList.replaceChildren(
      ...door.candidates.map((c) => {
        const li = el('li', 'dr-cand-item');
        const top = el('div', 'dr-cand-top');
        top.append(el('span', 'dr-cand-name', c.name), el('span', `dr-tag ${c.tone}`, c.status));
        li.append(top, el('p', 'dr-cand-body', c.detail));
        return li;
      })
    );

    const dv = doorFacts.values;
    put(dv.verdict, door.verdictLabel);
    dv.verdict.className = door.pillTone === 'is-closed' ? 'is-good' : door.pillTone === 'is-bad' ? 'is-bad' : 'is-warn';
    put(dv.blocker, door.blocker);
    put(dv.number, door.predicted);
    dv.number.className = 'is-live';
    put(dv.data, door.openedData);
    put(dv.scope, door.scope);
    put(dv.formal, door.formalStatus);

    doorStatus.classList.toggle('is-closed', door.pillTone === 'is-closed');
    doorStatus.classList.toggle('is-open', door.pillTone === 'is-open');
    doorStatus.classList.toggle('is-bad', door.pillTone === 'is-bad');
    const openDisclaimer = door.pillTone === 'is-open' ? ' Marked open because no measurement compared here closes the whole door, not because data favor it.' : '';
    put(doorStatus, `${door.title}: ${door.verdictLabel}. ${door.qNotes}${openDisclaimer}`);

    drawMatrix();
  }

  /* ---------------------------------------------------------------- Part B: Quiet vs Trembling Horizons */

  function drawHorizons() {
    const width = horizonsSvg.clientWidth;
    const height = horizonsSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(horizonsSvg, { viewBox: `0 0 ${width} ${height}` });

    const s2 = w.horizon_s();
    const gap = w.horizon_gap();
    const ratio = w.horizon_ratio();
    const p0 = w.horizon_p0();
    const isHigh = ratio >= 1.0 - 1e-9;

    const mid = width / 2;
    const cxL = width * 0.25;
    const cxR = width * 0.75;
    const cy = height * 0.42;
    const baseR = Math.min(width * 0.16, height * 0.24, 56);

    const parts = [
      svg('line', { class: 'dr-divider', x1: f1(mid), x2: f1(mid), y1: 12, y2: height - 12 }),
      svg('text', { class: 'dr-lbl-pure', x: f1(cxL), y: 18, 'text-anchor': 'middle' }, 'Quiet horizon'),
      svg('text', { class: isHigh ? 'dr-lbl-warn' : 'dr-lbl-neon', x: f1(cxR), y: 18, 'text-anchor': 'middle' }, 'Trembling horizon'),
      // Quiet smooth circle
      svg('circle', { class: 'dr-ring-quiet', cx: f1(cxL), cy: f1(cy), r: f1(baseR) }),
      svg('text', { class: 'dr-lbl-hi', x: f1(cxL), y: f1(cy + 4), 'text-anchor': 'middle' }, 'V/S = 0.00'),
      // Trembling reference circle + modulated closed curve
      svg('circle', { class: 'dr-ring-base', cx: f1(cxR), cy: f1(cy), r: f1(baseR) }),
    ];

    const amp = Math.min(baseR * 0.28, baseR * 0.16 * Math.sqrt(Math.min(ratio, 2.5)));
    const steps = 96;
    const pts = [];
    for (let i = 0; i <= steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      const mod = amp * (0.65 * Math.sin(7 * a) + 0.35 * Math.cos(11 * a + 0.7));
      const r = baseR + mod;
      pts.push(`${i ? 'L' : 'M'}${f1(cxR + r * Math.cos(a))} ${f1(cy + r * Math.sin(a))}`);
    }
    parts.push(
      svg('path', { class: `dr-ring-trem${isHigh ? ' is-high' : ''}`, d: `${pts.join('')}Z` }),
      svg('text', { class: `${isHigh ? 'dr-lbl-warn' : 'dr-lbl-hi'} dr-lbl-bg`, x: f1(cxR), y: f1(cy + 4), 'text-anchor': 'middle' }, `V/S = ${ratio.toFixed(2)}`)
    );

    // 8-bar probability profiles beneath each ring (purely visual schematic of uniform vs 1-state spike + uniform tail)
    const barBase = height - 30;
    const maxBarH = 32;
    const bars = 8;
    const spanW = Math.min(width * 0.36, 136);
    const bw = (spanW / bars) * 0.68;
    const stepW = spanW / bars;
    const xL0 = cxL - spanW / 2;
    const xR0 = cxR - spanW / 2;

    for (let b = 0; b < bars; b += 1) {
      const qh = maxBarH * 0.34;
      parts.push(svg('rect', { class: 'dr-bar-quiet', x: f1(xL0 + b * stepW + 1), y: f1(barBase - qh), width: f1(bw), height: f1(qh) }));
      const isSpike = b === 0 && gap > 1e-9;
      const rh = isSpike ? maxBarH * Math.min(1.0, 0.34 + 0.66 * Math.min(1, p0 * 4.5 + Math.min(1, gap) * 0.45)) : maxBarH * Math.max(0.12, 0.34 * (1 - p0));
      const bCls = isSpike ? `dr-bar-spike${isHigh ? ' is-high' : ''}` : 'dr-bar-tail';
      parts.push(svg('rect', { class: bCls, x: f1(xR0 + b * stepW + 1), y: f1(barBase - rh), width: f1(bw), height: f1(rh) }));
    }

    const sharePct = (100 * (s2 / lnD)).toFixed(1);
    parts.push(
      svg('text', { class: 'dr-lbl-dim', x: f1(cxL), y: height - 9, 'text-anchor': 'middle' }, `S = ${lnD.toFixed(1)} (100%)`),
      svg('text', { class: isHigh ? 'dr-lbl-warn' : 'dr-lbl-dim', x: f1(cxR), y: height - 9, 'text-anchor': 'middle' }, `S = ${s2.toFixed(1)} (${sharePct}%)`)
    );

    horizonsSvg.replaceChildren(...parts);
  }

  function drawCliff() {
    const width = cliffSvg.clientWidth;
    const height = cliffSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(cliffSvg, { viewBox: `0 0 ${width} ${height}` });

    const left = 38;
    const right = width - 14;
    const top = 20;
    const bottom = height - 32;
    const plotW = Math.max(20, right - left);
    const plotH = Math.max(20, bottom - top);
    const xMax = 2.5;
    const yMax = 2.5;
    const px = (d) => left + (Math.min(xMax, Math.max(0, d)) / xMax) * plotW;
    const py = (r) => bottom - (Math.min(yMax, Math.max(0, r)) / yMax) * plotH;

    const parts = [
      // Shaded regions
      svg('rect', { class: 'dr-zone-ok', x: f1(left), y: f1(py(1.0)), width: f1(px(1.0) - left), height: f1(bottom - py(1.0)) }),
      svg('rect', { class: 'dr-zone-warn', x: f1(px(1.0)), y: f1(top), width: f1(right - px(1.0)), height: f1(py(1.0) - top) }),
    ];

    for (const v of [0, 0.5, 1.0, 1.5, 2.0, 2.5]) {
      const y = py(v);
      parts.push(
        svg('line', { class: v === 1.0 ? 'dr-ref-cliff' : 'dr-grid', x1: left, x2: right, y1: f1(y), y2: f1(y) }),
        svg('text', { class: v === 1.0 ? 'dr-lbl-pure' : 'lk-tick', x: left - 5, y: f1(y + 3.5), 'text-anchor': 'end' }, v.toFixed(1))
      );
      const x = px(v);
      parts.push(
        svg('line', { class: v === 1.0 ? 'dr-ref-cliff' : 'dr-grid', x1: f1(x), x2: f1(x), y1: top, y2: bottom }),
        svg('text', { class: v === 1.0 ? 'dr-lbl-pure' : 'lk-tick', x: f1(x), y: bottom + 14, 'text-anchor': v === 0 ? 'start' : v === 2.5 ? 'end' : 'middle' }, v.toFixed(1))
      );
    }

    // Asymptotic diagonal V/S = D
    parts.push(svg('line', { class: 'dr-ref-diag', x1: f1(px(0)), y1: f1(py(0)), x2: f1(px(2.5)), y2: f1(py(2.5)) }));

    // Proved tail-split ceiling curve at current lnD
    const ubPts = [];
    for (let i = 1; i <= 50; i += 1) {
      const d = (i / 50) * Math.min(2.5, lnD - 0.15);
      if (d <= 0) continue;
      const ub = w.tailsplit_ratio_bound(d, lnD);
      if (ub <= yMax + 0.02) ubPts.push([px(d), py(ub)]);
    }
    if (ubPts.length >= 2) {
      parts.push(svg('path', { class: 'dr-line-bound', d: ubPts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('') }));
    }

    // Spiky-uniform curve at current lnD (save and restore current Wasm state after sweeping)
    const curGap = w.horizon_gap();
    const curRatio = w.horizon_ratio();
    const spPts = [[px(0), py(0)]];
    const maxC = Math.min(2.5, lnD * 0.96);
    for (let i = 1; i <= 50; i += 1) {
      const c = (i / 50) * maxC;
      w.horizon_eval(lnD, c);
      const d = w.horizon_gap();
      const r = w.horizon_ratio();
      if (d <= xMax && r <= yMax) spPts.push([px(d), py(r)]);
    }
    // Restore live Wasm state
    w.horizon_eval(lnD, cTarget);

    if (spPts.length >= 2) {
      parts.push(svg('path', { class: 'dr-line-spiky', d: spPts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('') }));
    }

    // Active dot + guides
    const nx = px(curGap);
    const ny = py(curRatio);
    const dotCls = curGap <= 1e-9 ? 'is-quiet' : curRatio >= 1.0 ? 'is-high' : '';
    parts.push(
      svg('line', { class: 'dr-guide', x1: f1(nx), x2: f1(nx), y1: f1(ny), y2: bottom }),
      svg('line', { class: 'dr-guide', x1: left, x2: f1(nx), y1: f1(ny), y2: f1(ny) }),
      svg('circle', { class: `dr-pt-now ${dotCls}`.trim(), cx: f1(nx), cy: f1(ny), r: '5.0' }),
      svg('text', { class: 'dr-lbl-pure dr-lbl-bg', x: f1(px(1.0) - 6), y: top + 12, 'text-anchor': 'end' }, '1-nat cliff'),
      svg('path', { class: 'lk-axis', d: `M${left} ${top}V${bottom}H${right}` }),
      svg('text', { class: 'lk-tick', x: right, y: height - 3, 'text-anchor': 'end' }, 'entropy gap D = ln d − S (nats)')
    );

    cliffSvg.replaceChildren(...parts);
  }

  function renderHorizon() {
    w.horizon_eval(lnD, cTarget);
    cSlider.sync();
    lndSlider.sync();

    const s2 = w.horizon_s();
    const gap = w.horizon_gap();
    const ratio = w.horizon_ratio();
    const p0 = w.horizon_p0();
    const tsVar = w.horizon_tailsplit_var();
    const tsRatio = s2 > 1e-12 ? tsVar / s2 : 0;
    const pctS = (100 * (s2 / lnD)).toFixed(1);

    const hv = horizonFacts.values;
    put(hv.count, `${fmtCount(lnD)} (ln d = ${lnD.toFixed(1)})`);
    put(hv.quiet, `S = ${lnD.toFixed(2)} · V/S = 0.000`);
    hv.quiet.className = 'is-good';
    put(hv.s2, `${s2.toFixed(3)} (${pctS}% of ln d)`);
    put(hv.gap, `${gap.toFixed(3)} nats`);
    hv.gap.className = gap >= 1.0 ? 'is-warn' : 'is-live';
    put(hv.ratio, `${ratio.toFixed(3)} (${ratio >= 1.0 ? 'V ≥ S' : 'V < S'})`);
    hv.ratio.className = ratio <= 1e-9 ? 'is-good' : ratio >= 1.0 ? 'is-warn' : 'is-live';
    const outOfDomain = w.horizon_out_of_domain() === 1;
    put(hv.bound, `≤ ${tsRatio.toFixed(3)} (computed V/S = ${ratio.toFixed(3)})`);
    hv.bound.className = 'is-good';

    horizonStatus.classList.toggle('is-closed', ratio < 1.0);
    horizonStatus.classList.toggle('is-open', ratio >= 1.0);
    horizonStatus.classList.remove('is-bad');

    let summaryText;
    if (outOfDomain) {
      summaryText = `At ln d = ${lnD.toFixed(2)}, c = ${cTarget.toFixed(2)} ≥ ln d lies outside the spiky branch domain (0 < c < ln d), so the Lean definition falls back to the uniform state (D = 0, V/S = 0.000). Lower c below ${lnD.toFixed(2)} or raise ln d to inspect the spiky state.`;
    } else if (gap <= 1e-9) {
      summaryText = `Both horizons hold ${fmtCount(lnD)} states (ln d = ${lnD.toFixed(1)}) and are identically uniform: entropy S = ${lnD.toFixed(2)} nats, gap D = 0, and modular variance V = 0. Raise c above 0 to concentrate a small probability spike p_0 = c / ln d on one state.`;
    } else if (ratio >= 1.0) {
      summaryText = `Same count d ≈ ${fmtCount(lnD)}, nearly the same entropy (${pctS}% of ln d, giving up only ${gap.toFixed(3)} nats), yet modular variance beats entropy: V/S = ${ratio.toFixed(3)} ≥ 1 with spike p_0 = ${(p0 * 100).toFixed(2)}%. Knowing S alone does not fix V.`;
    } else {
      summaryText = `Same count d ≈ ${fmtCount(lnD)}: giving up D = ${gap.toFixed(3)} nats (keeping ${pctS}% of ln d, spike p_0 = ${(p0 * 100).toFixed(2)}%) produces V/S = ${ratio.toFixed(3)} < 1, underneath the proved tail-split ceiling V/S ≤ ${tsRatio.toFixed(3)}. Raise c past 1.00 (and ln d large) to cross the 1-nat cliff.`;
    }
    put(horizonStatus, summaryText);

    drawHorizons();
    drawCliff();
  }

  renderDoors();
  renderHorizon();

  const observer = kit.sized([matrixSvg, horizonsSvg, cliffSvg], (node) => {
    if (node === matrixSvg) drawMatrix();
    else if (node === horizonsSvg) drawHorizons();
    else drawCliff();
  });

  return {
    setPaused() {},
    destroy() {
      observer.disconnect();
    },
  };
}
