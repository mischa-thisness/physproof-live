// #lab/doors: "What could still be different about gravity".
// Part A maps the seven mathematical doors beyond pointwise local-horizon curvature and audits 25 extra-assumption
// proposals against five fixed rules (0 pass all five; open doors stay marked OPEN).
// Part B compares two horizons with the exact same microstate count (quiet vs trembling) across the proved 1-nat
// fluctuation threshold. All live arithmetic runs in lab_doors.wasm; no Lean proof covers the Wasm code or data tables.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const { el, svg, tip, put, set, button, card, row } = kit;

const WASM_TAG = 'COMPUTED IN WASM';
const OFF_KERNEL_TAG = 'COMPUTED OFF-KERNEL (NOT PROVED)';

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

export const UNIMODULAR_CUTOFFS = Object.freeze([
  { key: 'rec', label: 'z = 1100 (recomb.)', z: 1100 },
  { key: 'bbn', label: 'z = 10⁹ (BBN)', z: 1e9 },
  { key: 'hadron', label: 'z = 7×10¹¹ (hadron)', z: 7e11 },
  { key: 'ew', label: 'z = 4×10¹⁴ (EW)', z: 4e14 },
]);

export const UNIMODULAR_SECTORS = Object.freeze([
  {
    key: 'baryons',
    label: 'BARYONS',
    scaling: 'Ω_b (1 + z)³',
    xi_needed: { rec: 7.621e-22, bbn: 2.911e-28, hadron: 4.159e-31, ew: 7.278e-34 },
    bound_label: 'White-noise CSL X-rays (XENONnT SR0 95% CL; Majorana 95% CL at z = 7×10¹¹)',
    bound_ref_cutoff: 'hadron',
    bound_xi: 1.227377996517139e-34,
    bound_xi_alt: 1.6387154872418017e-32,
    is_loss: 0, // WRONG SIGN: energy GAIN -> Delta Lambda < 0
    mechanism_status: 'RULED OUT FOR MECHANISM (WRONG SIGN; 0.030% XENONnT SR0 and 3.94% Majorana at z = 7×10¹¹, 4.06% at +1σ_sys); colored-noise and non-CSL baryon leaks stay OPEN',
  },
  {
    key: 'photons',
    label: 'PHOTONS',
    scaling: 'Ω_γ (1 + z)⁴ (causal-set n_γ: (1 + z)³)',
    xi_needed: { rec: 1.060e-21, bbn: 5.267e-34, hadron: 1.075e-39, ew: 3.292e-45 },
    causal_set_rec_needed: 6.894e-19,
    bound_label: 'COBE/FIRAS 50 ppm RMS (post-rec); causal-set n_γ drift caps ≤ +0.143% at z = 1100',
    bound_ref_cutoff: 'rec',
    bound_xi: 1.149e-22,
    is_loss: 1,
    mechanism_status: 'Post-recombination causal-set photon drift capped at +0.143% (exothermic −0.271% wrong sign); early z ≥ 10⁹ photon leaks stay OPEN',
  },
  {
    key: 'neutrinos',
    label: 'NEUTRINOS',
    scaling: 'Ω_ν (1 + z)⁴',
    xi_needed: { rec: 1.533e-21, bbn: 7.614e-34, hadron: 1.554e-39, ew: 4.758e-45 },
    bound_label: 'Planck + BAO N_eff = 2.99 (+0.34 / −0.33, 95% CL)',
    bound_ref_cutoff: 'rec',
    bound_xi: 1.082e-14,
    is_loss: 1,
    mechanism_status: 'OPEN: N_eff permits > 7 million times the rate needed at z = 1100 (and 10¹⁹× at BBN), with no number fixed',
  },
  {
    key: 'dm',
    label: 'DARK MATTER',
    scaling: 'Ω_c (1 + z)³',
    xi_needed: { rec: 1.421e-22, bbn: 5.427e-29, hadron: 7.753e-32, ew: 1.357e-34 },
    bound_label: 'DCDM lifetime proxy > 249.6 Gyr (95% CL, Planck+Pantheon+EFTofBOSS)',
    bound_ref_cutoff: 'rec',
    bound_xi: 1.270e-19,
    is_loss: 1,
    mechanism_status: 'OPEN: constant-rate dark-matter leaks permit 894× at z = 1100 (late a* > 0.4 jumps capped at +2.90%), with no number fixed',
  },
]);

// Q1..Q5 codes: 'yes' | 'no' | 'split' | 'na'
export const DOORS = Object.freeze([
  {
    id: 'local',
    num: '0',
    short: 'Pointwise curvature & GR shear',
    matLabel: 'Pointwise / shear',
    title: 'Door 0 · Pointwise local curvature & Einstein-tensor shear',
    pill: 'CLOSED',
    pillTone: 'is-closed',
    verdictBadge: 'CLOSED (RESCALES G ONLY)',
    blocker: 'Question 2: identical to general relativity',
    qs: ['yes', 'no', 'no', 'no', 'na'],
    qNotes: 'Every additive, degree-2 future-null, Lorentz-invariant pointwise curvature term equals c · Ric(k, k) and rescales G only.',
    letsThrough: 'Nothing observable escapes this door. If a pointwise algebraic curvature scalar on a local horizon is additive in curvature, positive degree-2 homogeneous in future-null directions, and restricted Lorentz (SO+(1,3)) invariant, then it must equal c · Ric(k, k) (tidal Weyl curvature drops out). On a preconnected open U with ħ > 0, G > 0, and positive rescaled coupling 1 + 4 G ħ c > 0, that only rescales Newton’s constant to G_eff = G / (1 + 4 G ħ c). Internal shear dissipation proportional to the Einstein tensor with 1 − 4 G ħ ζ > 0 also returns general relativity with G′ = G / (1 − 4 G ħ ζ).',
    predicted: 'G_eff = G / (1 + 4 G ħ c); Weyl curvature gives 0',
    openedData: 'Indistinguishable from general relativity because G is measured directly',
    scope: 'Pointwise algebraic rigidity proved; pointwise-Clausius lift pinned (contains sorry); GR-viscosity shear proved (1 − 4 G ħ ζ > 0)',
    formalStatus: 'Rigidity & shear proved; pointwise lift pinned',
    candidates: [
      {
        name: 'Pointwise algebraic horizon curvature shift',
        status: 'CLOSED',
        tone: 'is-closed',
        detail: 'Additivity in curvature, positive degree-2 future-null scaling, and SO+(1,3) invariance kill all Weyl components and collapse every pointwise scalar to c · Ric(k, k), shifting G whenever 1 + 4 G ħ c > 0 without altering any observable.',
      },
      {
        name: 'Shear entropy with Einstein-tensor viscosity',
        status: 'CLOSED (FAILS Q2)',
        tone: 'is-closed',
        detail: 'On preconnected U with ħ > 0, G > 0, and 1 − 4 G ħ ζ > 0, the solution set equals classical general relativity with G′ = G / (1 − 4 G ħ ζ), leaving zero observable deviation.',
      },
    ],
  },
  {
    id: 'unimodular',
    num: '1',
    short: 'Energy leak into Λ (unimodular)',
    matLabel: 'Unimodular leak',
    title: 'Door 1 · Relax energy conservation (unimodular / variable Λ)',
    pill: 'OPEN',
    pillTone: 'is-open',
    verdictBadge: 'FAILS AT Q3 (NO NUMBER) · OPEN',
    blocker: 'Question 3: free rate ξ, start z_max, and Λ_(−∞)',
    qs: ['split', 'yes', 'no', 'split', 'split'],
    qNotes: 'Removes local conservation instead of adding a force, but neither information nor unimodular gravity fixes ξ, z_max (10¹²× to 3×10²³× span), or Λ_(−∞).',
    letsThrough: 'Dropping exact local energy-momentum conservation while keeping the local horizon Clausius rule and an integrable energy current (dJ = 0) lets lost matter or radiation energy accumulate in a time-varying dark energy Λ(t). On smooth flat expanding spacetimes (a > 0, G > 0, ħ > 0), Lean proves ΔΛ = 8πG ∫ ξ ρ dt, with sign and upper-bound monotonicity when ρ ≥ 0 (or ρ > 0) and t₁ ≤ t₂ (t₁ < t₂).',
    predicted: 'Baryons 4.16 × 10⁻³¹ s⁻¹ (z_hadron); span 10¹²× to 3.22 × 10²³×',
    openedData: 'White-CSL: −0.030% XENONnT / −3.94% Majorana (wrong sign); causal-set light ≤ +0.143%; DM & ν open',
    scope: 'Mechanism-specific bounds only (never model-independent); early leaks (z ≥ 10⁹) freeze before recombination',
    formalStatus: 'Equivalence & FLRW integral proved (E0)',
    candidates: [
      {
        name: 'White-noise spontaneous collapse (CSL) on baryons',
        status: 'RULED OUT FOR MECHANISM',
        tone: 'is-bad',
        detail: 'Heats baryons (wrong sign, lowering Λ) and is capped at −3.94% by Majorana (95% CL, arXiv:2202.01343) and −0.0295% by XENONnT SR0 (95% CL, arXiv:2506.05507, 133.5× tighter).',
      },
      {
        name: 'Post-decoupling causal-set photon drift & late steps',
        status: 'RULED OUT FOR MECHANISM',
        tone: 'is-bad',
        detail: 'Post-recombination causal-set photon drift allows at most +0.143% (−0.271% exothermic wrong sign, arXiv:0810.5591); late unimodular jumps (a* > 0.4) allow ≤ +2.90% (arXiv:2211.07424).',
      },
      {
        name: 'Dark-matter, neutrino & early-epoch energy leaks',
        status: 'OPEN',
        tone: 'is-open',
        detail: 'Constant-rate dark-matter leaks (894× headroom at z = 1100, arXiv:2203.07440), neutrino leaks (7.06 × 10⁶× via Planck N_eff), and early-freezeout or curvature-modulated friction remain unexcluded, with no fixed number.',
      },
    ],
  },
  {
    id: 'curvature',
    num: '2',
    short: 'Curvature-dependent entropy f(R)',
    matLabel: 'Curvature f(R)',
    title: 'Door 2 · Curvature derivatives & higher-order entropy f(R)',
    pill: 'OPEN',
    pillTone: 'is-open',
    verdictBadge: 'FAILS AT Q3 (NO NUMBER) · OPEN',
    blocker: 'Question 3: free length scale λ_R = √(3|a₂|)',
    qs: ['yes', 'yes', 'no', 'yes', 'yes'],
    qNotes: 'Fixes the short-range Yukawa strength at α_R = 1/3, but information theory sets no number for a₂ or λ_R.',
    letsThrough: 'Allowing horizon entropy density to depend linearly on scalar curvature R introduces curvature derivatives (□R and ∇∇R), escaping pointwise rigidity. Lean proves exact equivalence with quadratic f(R) = R + (a₂/2) R² field equations and separation from general relativity whenever a₂ ≠ 0.',
    predicted: 'Fixed Yukawa strength α_R = 1/3; range λ_R = √(3|a₂|) unfixed',
    openedData: 'Eöt-Wash 2020 (|α|=1/3, 95% CL): λ_R < 54.0 μm, |a₂| < 9.72 × 10⁻¹⁰ m², m₀ > 3.65 meV',
    scope: 'HUST-2020 corroborates λ_R < 57.5 μm (|a₂| < 1.10 × 10⁻⁹ m²); all smaller |a₂| > 0 stay open',
    formalStatus: 'Modified Einstein equivalence proved (E0)',
    candidates: [
      {
        name: 'Quadratic curvature horizon entropy (f(R) = R + (a₂/2) R²)',
        status: 'FAILS AT Q3 (NO NUMBER) · OPEN',
        tone: 'is-open',
        detail: 'At the fixed quadratic Yukawa strength |α| = 1/3, Eöt-Wash 2020 (arXiv:2002.11761) excludes λ_R ≥ 54.0 μm (m₀ > 3.65 meV). Smaller |a₂| > 0 escapes every torsion balance.',
      },
    ],
  },
  {
    id: 'classical',
    num: '3',
    short: 'Classical / noisy spacetime metric',
    matLabel: 'Classical metric',
    title: 'Door 3 · Classical spacetime metric & noisy Clausius rule',
    pill: 'OPEN',
    pillTone: 'is-open',
    verdictBadge: 'FAILS AT Q3 (WINDOW) · OPEN',
    blocker: 'Question 3: model-dependent 9 to 11 decade window',
    qs: ['yes', 'yes', 'no', 'yes', 'yes'],
    qNotes: 'Sole core candidate boxed in from both sides (decoherence below, metric jitter above); continuous/Markovian window stays 9 to 11 decades wide.',
    letsThrough: 'Forcing the metric to carry classical information only (or adding residual noise to the local Clausius relation) breaks unitary quantum-gravity entanglement. For finitely many jumps with positive-semidefinite rate matrices, assuming D₀ has a Hermitian inverse D₀⁻¹, complete positivity forces a matrix tradeoff D₁ D₀⁻¹ D₁† ≤ 2 D₂ between quantum decoherence D₀ and classical gravitational jitter D₂ (proved in Lean).',
    predicted: '9 to 11 decade open window; osmium resonant floor 0.628 mHz (Q = 2.08 × 10¹⁰)',
    openedData: 'Gisler ’22 nanowire 0.297 m² s⁻³ (14.5 dec. below Cavendish); 172 kDa Na; ⁸⁷Rb excludes LOCC',
    scope: 'Ultra-local continuous without Φ_b suppression excluded; discrete-jump GPSL evades vacuum noise',
    formalStatus: 'Finite-jump matrix tradeoff proved (E0)',
    candidates: [
      {
        name: 'Classical spacetime metric tradeoff (Oppenheim)',
        status: 'FAILS AT Q3 (WINDOW) · OPEN',
        tone: 'is-open',
        detail: 'Ultra-local continuous models without potential suppression fail (arXiv:2203.01982). Conservative direct Earth force noise (Gisler ’22 nanowire, arXiv:2403.08912) leaves 9 to 11 decades open, and discrete-jump GPSL (arXiv:2502.04996) avoids vacuum field noise.',
      },
      {
        name: 'Pairwise local classical-channel gravity (Kafri-Taylor-Milburn)',
        status: 'RULED OUT FOR MECHANISM',
        tone: 'is-bad',
        detail: 'Parameter-free pairwise LOCC channel predicts Γ ≥ 289.1 s⁻¹ for ⁸⁷Rb at 54 cm; published atom-fountain visibilities beat its ceiling by 2.5 to 10¹⁸× (arXiv:1612.07735, fails Q5).',
      },
      {
        name: 'Two-oscillator classical-gravity heating floor (Angeli / Braccini)',
        status: 'FAILS AT Q4 (OUT OF REACH)',
        tone: 'is-open',
        detail: 'Resonant Galilei-Markovian subclass yields a parameter-free osmium floor Γ_G = 0.628 mHz at 0.1 mHz, needing Q = 2.08 × 10¹⁰ at 10 mK (r = 0.01), over 20,000× past demonstrated Q ~ 10⁶ torsion pendulums (arXiv:2501.13030).',
      },
    ],
  },
  {
    id: 'variance',
    num: '4',
    short: 'Horizon variance = mean (GQuEST)',
    matLabel: 'Variance = mean',
    title: 'Door 4 · Horizon entropy fluctuations (variance = mean)',
    pill: 'Q1 & Q3 FAIL',
    pillTone: 'is-bad',
    verdictBadge: 'FAILS AT Q1 & Q3 · α = 1 EXCLUDED',
    blocker: 'Question 1: adds 6 to 8 extra physical choices beyond Var = S',
    qs: ['no', 'yes', 'no', 'yes', 'no'],
    qNotes: 'Horizon entropy S does not fix variance V (slider below), and reaching the interferometer spectrum adds 6 to 8 extra EFT choices plus free O(1) α.',
    letsThrough: 'Lean proves that knowing a horizon’s state count d and entropy S leaves its modular variance V = Var(−ln ρ) unfixed across a sharp 1-nat threshold (interactive slider below). Turning Var(−ln ρ) = S into an optical interferometer noise signal adds flat-space causal-diamond holography, operator backreaction, breathing-mode pixellon metric, thermal occupation, free O(1) α, transverse coherence, and an IR cutoff.',
    predicted: 'At α = 1, L = 5 m: peak ASD = 2.925 × 10⁻²² m / √Hz (f ≈ 15.6 MHz)',
    openedData: '3σ recasts: Holometer α ≤ 0.7 (0.6 no IR); aLIGO O3 α ≤ 0.1 (no IR); QUEST 280.2× above',
    scope: 'Rigid α = 1 excluded by rough 3σ recasts; funded GQuEST targets α < 0.6 (60 h) and α < 0.1 (2160 h)',
    formalStatus: '1-nat threshold & PSD arithmetic proved (E0)',
    candidates: [
      {
        name: 'Horizon variance = mean pixellon interferometry (Verlinde-Zurek / GQuEST)',
        status: 'FAILS AT Q1 & Q3 · α = 1 EXCLUDED',
        tone: 'is-bad',
        detail: 'Needs 6 to 8 non-informational EFT assumptions and free O(1) α (arXiv:2404.07524, arXiv:2209.07543). Holometer (arXiv:1703.08503) and aLIGO O3 recasts exclude rigid α = 1; smaller α remains open for GQuEST.',
      },
    ],
  },
  {
    id: 'discrete',
    num: '5',
    short: 'Discrete nonlocal smearing & clocks',
    matLabel: 'Discrete smearing',
    title: 'Door 5 · Nonlocal discrete substrate (causal-set smearing & clocks)',
    pill: 'OPEN',
    pillTone: 'is-open',
    verdictBadge: 'FAILS AT Q3 & Q4 · OPEN',
    blocker: 'Question 3: free smearing length l_k (single-point forces ≥ 58.4 m)',
    qs: ['yes', 'yes', 'no', 'no', 'yes'],
    qNotes: 'Intermediate length l_k is free; single-point cosmological curvature recovery forces a macroscopic ≥ 58.4 m floor, while ensemble averages fail Q4.',
    letsThrough: 'Replacing local differential operators by a smeared retarded wave operator □_ρ on one fixed Planck-density Poisson sprinkling steps outside continuum pointwise rigidity. On 4D flat-slice de Sitter causal diamonds (H > 0) for smooth (C^∞) test fields φ, Lean proves single-sprinkling convergence at one tip holds for macroscopic smearing ε = ρ^(−α) with α ∈ (2/3, 1), while for the constant-1 test field (φ ≡ 1, ρ ≥ 54 H⁴, δ ≤ 6 H²) the unsmeared operator deviates by at least δ with probability 1.',
    predicted: 'l_k ≥ 58.4 m (α = 3/5, R_H) or 673 km (Lean α = 2/3); clock ΔE ~ 2.14 × 10¹² eV',
    openedData: 'NO direct lab bound on non-analytic □_ρ yet (analytic Al/LHC bounds do not transfer)',
    scope: 'Analytic drumhead (2 × 10⁻¹⁵ m) and LHC (7 × 10⁻²⁰ m) bounds quarantined; ²⁰Na γ test proposed only',
    formalStatus: 'Single-set concentration α ∈ (2/3, 1) proved (E0)',
    candidates: [
      {
        name: 'Single-sprinkling 4D causal-set nonlocal smearing (□_ρ)',
        status: 'FAILS AT Q3 & Q4 · OPEN',
        tone: 'is-open',
        detail: 'Free scale l_k ≫ ℓ_P (arXiv:1611.07959). Single-point cosmological curvature demands l_k ≥ 58.4 m (α = 3/5) or 673 km (Lean α = 2/3); averages give nothing measurable; non-analytic □_ρ has no direct lab bound yet (arXiv:1512.08485, arXiv:1605.03973).',
      },
      {
        name: 'Relational optimal-clock energy decoherence (Gambini-Porto-Pullin)',
        status: 'FAILS AT Q4 (OUT OF REACH)',
        tone: 'is-open',
        detail: 'Parameter-free scaling exp(−ω² t_P^(4/3) T^(2/3)), but O(1) decoherence over 10⁴ s needs an unreachable coherent ΔE ~ 10¹⁰ to 2.14 × 10¹² eV superposition (arXiv:gr-qc/0603090).',
      },
    ],
  },
  {
    id: 'area',
    num: '6',
    short: 'Scale-running, power & whole-bit area',
    matLabel: 'Log & whole bits',
    title: 'Door 6 · Scale-running, power-law, whole-bit & volume horizons',
    pill: 'OPEN',
    pillTone: 'is-open',
    verdictBadge: 'FAILS AT Q3 / Q4 · OPEN',
    blocker: 'Question 3 & 4: free constants or > 72 decades below tests',
    qs: ['split', 'yes', 'no', 'split', 'yes'],
    qNotes: 'Log-area rescales G at one area and sits 72 decades below Cassini for 1 M☉; Barrow power Δ ≤ 1.4 × 10⁻⁴; whole-bit horizons wait for LISA.',
    letsThrough: 'Breaking linear area proportionality S = A / (4 G ħ) via logarithmic corrections, fractional area powers, discrete area steps, or volume terms escapes constant-G rigidity. On preconnected U with ħ > 0, G > 0, A > 0, and 1 + 4 γ_log G ħ / A > 0, Lean proves a log-area term γ_log ln A equals GR with rescaled G at one area, separates across two distinct areas, and stays below 10⁻⁷⁰ for solar-mass black holes (r ≥ 2950 m, |γ_log| ≤ 1000, G ħ ≤ (17 × 10⁻³⁶)²).',
    predicted: '1 M☉ log-area shift 9.53 × 10⁻⁷⁸; Barrow Δ unfixed; whole-bit spacing α unfixed',
    openedData: 'Cassini uncertainty 2.3 × 10⁻⁵ (72.4 dec. larger); BBN Δ ≤ 1.4 × 10⁻⁴; LISA needed for bits',
    scope: 'Tiny positive couplings stay open; volume-law entropy adds multiple extra assumptions (fails Q1)',
    formalStatus: 'Log-area running & Cassini bound proved (E0)',
    candidates: [
      {
        name: 'Logarithm of horizon area (γ_log ln A)',
        status: 'FAILS AT Q3 & Q4 · OPEN',
        tone: 'is-open',
        detail: 'Model-dependent γ_log (Q3), and for a 1 M☉ black hole 4 ℓ_P² / A = 9.53 × 10⁻⁷⁸ lies 72.4 decades below Cassini’s 2.3 × 10⁻⁵ PPN precision (Q4).',
      },
      {
        name: 'Area with extra power (Barrow entropy, exponent Δ)',
        status: 'FAILS AT Q3 (NO NUMBER) · OPEN',
        tone: 'is-open',
        detail: 'Free fractal exponent Δ ∈ [0, 1]; Big Bang Nucleosynthesis restricts Δ ≤ 1.4 × 10⁻⁴ (arXiv:2010.00986), leaving smaller Δ > 0 open.',
      },
      {
        name: 'Whole-bit horizons (Bekenstein-Mukhanov area quantization)',
        status: 'FAILS AT Q3 & Q4 · OPEN',
        tone: 'is-open',
        detail: 'Degeneracy spacing α is unfixed (Q3); direct tidal-heating and post-merger reflectivity signatures wait for LISA and future detectors (arXiv:gr-qc/9505012, arXiv:2007.13761, Q4).',
      },
      {
        name: 'Entropy with volume part (de Sitter volume displacement)',
        status: 'FAILS AT Q1 (MULTI-STEP)',
        tone: 'is-bad',
        detail: 'Adds de Sitter volume-law entropy, sub-Hubble memory displacement, and an elastic dark force beyond the area law (arXiv:1611.02269).',
      },
    ],
  },
]);

export const HORIZON_PRESETS = Object.freeze([
  { id: 'quiet', label: 'QUIET (c = 0.00)', c: 0.0, lnD: 20.0, desc: 'Uniform state across all d microstates: gap D = 0 and variance V = 0.' },
  { id: 'below', label: 'BELOW CLIFF (c = 0.50)', c: 0.5, lnD: 40.0, desc: 'Gap stays below 1 nat: proved tail-split bound forces V < S as d grows.' },
  { id: 'cliff', label: '1-NAT CLIFF (c = 1.00)', c: 1.0, lnD: 20.0, desc: 'Sharp threshold: losing ~1 nat out of ln d lets V/S approach 1.' },
  { id: 'tremble', label: 'TREMBLING (c = 1.80)', c: 1.8, lnD: 40.0, desc: 'Above 1 nat: entropy is still ~95% of ln d, yet modular variance beats entropy (V > S).' },
  { id: 'd3', label: 'TINY d = 3', c: 1.0, lnD: 1.1, desc: 'Smallest spiky witness near d = 3 (ln 3 ≈ 1.099): V already exceeds S.' },
]);

const THEOREMS = [
  [
    'lorentzInvariant_null_curvature_scalar_eq_const_ricci',
    '∃! c : ℝ, ∀ R k, IsFutureNull k → F R k = c · ricciNull R k (and Weyl witness vanishes identically)',
    'Pointwise 4D algebraic curvature tensor (antisymmetry + Bianchi); F additive in R (hadd), positive degree-2 homogeneous on future-null k (hscale), SO+(1,3)-invariant (hlorentz); 4 sharpness controls',
    'PROVED IN LEAN (NullCurvatureTensorRigidity.lean, 3 standard axioms [propext, Classical.choice, Quot.sound]): under hadd, hscale, and SO+(1,3) invariance, Weyl curvature drops out and only c · Ric(k, k) survives pointwise.',
    'If a local curvature rule at a point on a horizon is additive in curvature, quadratic in future-null scaling, and SO+(1,3)-invariant, it reduces to a single constant times the Ricci null projection.',
  ],
  [
    'pointwise_curvature_clausius_solutions_eq_gr_rescaled_G & clausius_rescaled_G_witness_and_four_doors',
    'ModifiedPointwiseSolutions U ħ G F = NonlinearGRSolutions U G_eff with G_eff = G / (1 + 4 G ħ c), paired with six escape-door separation witnesses',
    'PINNED STATEMENT (ClausiusLocalCurvatureInvariance.lean, CONTAINS sorry · NOT YET PROVED): IsPreconnected U, ħ > 0, G > 0, hadd, hscale, SO+(1,3) hlorentz, and positive rescaled coupling 1/(4 G ħ) + c > 0 (1 + 4 G ħ c > 0)',
    'PINNED TARGET (contains sorry, not yet kernel-discharged): lifts pointwise algebraic rigidity into ModifiedPointwiseSolutions = NonlinearGRSolutions U G_eff under IsPreconnected U, ħ > 0, G > 0, hadd, hscale, hlorentz, and 1 + 4 G ħ c > 0, and bundles the six escape doors.',
    'Pinned blueprint statement connecting pointwise rigidity to rescaled G (assuming positive rescaled coupling) and the escape doors; still contains sorry and is NOT claimed proved.',
  ],
  [
    'entropy_fluctuation_sharp_oneNat_threshold',
    'Tail-split bound V ≤ (t/(t−1)) D ln d + t² + 1; if D ≤ δ < 1 eventually as d → ∞ then V < S eventually; for every c > 0, spikyUniformStateParam c d has D → c and V/S → c; for δ > 1, ∃ family with D ≤ δ and V > S',
    'Finite-dimensional MState (Fin d) with d n → ∞, t > 1, c > 0 (and 0 < c < ln d for the spiky branch); pure spectral math (E0), no horizon backreaction or interferometer model',
    'PROVED IN LEAN (EntropyFluctuationBound.lean, 3 standard axioms, zero sorry): establishes the sharp 1-nat asymptotic separation between entropy count and modular variance.',
    'Pure spectral theorem proving the sharp 1-nat asymptotic threshold between quiet and trembling states with the same microstate count.',
  ],
  [
    'flrw_variable_lambda_integral_and_bounds',
    'ΔΛ = 8πG ∫_{t₁}^{t₂} ξ(t) ρ(t) dt with equivalence to VariableLambdaSolutions, sign monotonicity (ξ ≥ 0 raises Λ, ξ ≤ 0 lowers Λ), and 3 explicit dust witnesses (+leak, −leak, 0-leak)',
    'Smooth flat FLRW on timeSlab (a > 0, G > 0, ħ > 0, smooth ρ, p, φ), ρ′ + 3 H (ρ + p) = −ξ ρ, local Clausius (η = 1/(4 G ħ)), 8πG ∇T = ε ∂φ; monotonicity & upper bounds assume ρ ≥ 0 (strict ρ > 0) and t₁ ≤ t₂ (strict t₁ < t₂)',
    'PROVED IN LEAN (VariableLambdaEnergyLeak.lean, 3 standard axioms, zero sorry): formalizes the FLRW integral linking energy non-conservation to ΔΛ and monotonicity bounds for ρ ≥ 0, t₁ ≤ t₂.',
    'Proves how energy lost by matter or radiation integrates into a changing cosmological term in flat expanding spacetimes, and when Λ rises or falls.',
  ],
  [
    'nonlinear_chain_solutions_eq_gr_solutions (+ higherCurvature, variable_lambda, nonEquilibrium, logArea)',
    'Unmodified chain equals GR + constant Λ; quadratic f(R), variable Λ, and two-scale log-area separate from GR; Einstein-tensor shear and single-area log-area rescale G; 1 M☉ log-area shift < 10⁻⁷⁰ < Cassini 2.3 × 10⁻⁵',
    'IsPreconnected U, ħ > 0, G > 0, AdmissibleSpacetime; shear assumes 1 − 4 G ħ ζ > 0; log-area assumes A > 0, 1 + 4 γ_log G ħ / A > 0; Cassini comparison assumes r ≥ 2950 m, |γ_log| ≤ 1000, G ħ ≤ (17 × 10⁻³⁶)²',
    'PROVED IN LEAN (ChainObservationalEquivalence.lean, 3 standard axioms, zero sorry): proves the baseline GR equivalence and individual separation/collapse theorems for the continuum doors under explicit positivity and parameter bounds.',
    'Establishes that the unmodified horizon-entropy chain equals general relativity and proves which continuum changes genuinely differ from it under their stated positivity conditions.',
  ],
  [
    'oppenheim_matrix_schur_tradeoff',
    'Block-PSD / Schur-complement tradeoff D₁ D₀⁻¹ D₁ᴴ ≤ 2 D₂, scalar bound ‖d₁‖² ≤ 2 d₂ d₀, sharp witness, and non-CP negative control',
    'Finitely many classical jumps with positive-semidefinite rate matrices; matrix Schur bound additionally assumes D₀ has a Hermitian right inverse D₀⁻¹ (K.D0 * D0inv = 1, D0inv.IsHermitian); no time evolution, no fields, and no gravity in Lean',
    'PROVED IN LEAN (OppenheimDecoherenceTradeoff.lean, 3 standard axioms, zero sorry): formalizes the algebraic complete-positivity decoherence-diffusion tradeoff assuming a Hermitian inverse D₀⁻¹ for the matrix form.',
    'Proves the finite-jump mathematical tradeoff forcing classical-quantum hybrids to trade decoherence against classical noise (assuming invertible Hermitian D₀⁻¹ in the matrix form).',
  ],
  [
    'smearedSprinkledOperator4_power_tendsto_in_prob',
    'Smeared 4D Benincasa-Dowker operator □_ρ converges in L² and probability to □φ − (R/2)φ at one tip for ε = ρ^(−α), α ∈ (2/3, 1); unsmeared operator on φ ≡ 1 deviates by ≥ δ with probability 1',
    '4D flat-slice de Sitter causal diamonds (H > 0, x.1 < 0, p ∈ chronologicalPast x), single Poisson sprinkling at density ρ → ∞, smooth (C^∞) test field φ, α ∈ (2/3, 1); unsmeared control assumes φ ≡ 1, ρ ≥ 54 H⁴, δ ≤ 6 H²',
    'PROVED IN LEAN (DeSitterFourDimensionalSingleSetConcentration.lean, 3 standard axioms, zero sorry): proves single-sprinkling convergence holds for macroscopic smearing α ∈ (2/3, 1) (with α > 3/5 as the sharper open lower target), while the unsmeared operator deviates with probability 1 on φ ≡ 1.',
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
  let d3Sub = 'tradeoff'; // 'tradeoff' | 'locc' | 'osmium'
  let d4Alpha = 1.0;
  let d5Mode = 'a35'; // 'a35' | 'a23' | 'clock'
  let d6Mass = 1.0;

  let cTarget = 1.2;
  let lnD = 50.0;

  /* ---------------------------------------------------------------- Card 1: plain intro at top, zero Lean names */

  const introCard = card('THE QUESTION IN PLAIN WORDS');
  const intro = el(
    'p',
    'dr-intro',
    'Follow the standard horizon-entropy road to gravity and you land right back on Einstein’s general relativity, with nothing different to measure. So where could a real difference still hide? On this page you can open the seven doors the math leaves behind, inspect the ideas sitting behind each one and what measurements allow, and drag a slider comparing two horizons with the exact same microstate count, one quiet and one trembling. Two surprises stand out: out of 25 proposals checked against the same five rules, zero pass all five; and a horizon can tremble as strongly as its whole entropy while giving up barely one unit of it.'
  );

  const verdict = el('dl', 'lk-verdict');
  for (const [kind, name, text, parts] of [
    [
      'is-yes',
      'LOCAL CURVATURE DOOR: CLOSED',
      'If a local curvature rule evaluated at one point on a horizon is additive in curvature, quadratic in light-ray scaling, and symmetry-preserving (with positive rescaled coupling), it can only rescale Newton’s constant G. Tidal stretching drops out completely.',
      ['Pointwise local curvature rigidity', 'PROVED RIGIDITY · LIFT PINNED', 'Algebraic null-curvature rigidity proves every additive, degree-2 future-null, SO+(1,3)-invariant curvature scalar equals c · Ric(k, k) (Weyl vanishes). The full pointwise-Clausius lift (with positive rescaled coupling 1 + 4 G ħ c > 0) is pinned (contains sorry); GR-viscosity shear collapse (1 − 4 G ħ ζ > 0) is proved.', 'Adding a symmetric, additive local curvature term at a single point on a horizon cannot create a different gravity theory; it only rescales G.'],
    ],
    [
      'is-no',
      '25 PROPOSALS CHECKED: 0 PASS ALL FIVE RULES',
      'Every candidate behind the open doors either leaves a free number that information theory never fixes, adds many extra physical choices, lies far beyond current instruments, or already fails published measurements.',
      ['Five-rule candidate audit (25 proposals)', OFF_KERNEL_TAG, 'Evaluated 13 detailed rows (5 core candidates, 3 parameter-free picks, 5 baseline doors) plus 12 one-line drops across Q1 (follows), Q2 (differs), Q3 (fixed number), Q4 (testable), Q5 (survives opened data). Dual-formula parity: 19/19 checks, max rel diff 4.90e-15. Kernel authority 0.', 'None of the 25 ideas passes all five rules at once. Most fail at Question 3 because information theory leaves an unfixed constant.'],
    ],
    [
      'is-warn',
      'OPEN DOORS ARE OPEN, NOT FAVORED',
      'Dark-matter and neutrino energy leaks, curvature terms shorter than 54 micrometers, classical-metric noise windows, and discrete-grid wave smearing remain open because no measurement excludes them, not because data point toward them.',
      ['Honest open-door convention', OFF_KERNEL_TAG, 'A door without a decisive experimental exclusion is marked OPEN. Every published energy-leak bound is mechanism-specific, and analytic wave-operator limits do not transfer to non-analytic causal-set operators.', 'An open door simply means measurements have not shut it yet.'],
    ],
    [
      'is-live',
      'SAME COUNT, DIFFERENT TREMOR: 1-NAT CLIFF',
      'Knowing how many states a horizon holds does not tell you how much it trembles. If the state count grows large while the entropy gap stays fixed below 1 nat, fluctuations stay smaller than entropy; once the gap reaches 1 nat, variance can match or exceed entropy.',
      ['Sharp 1-nat asymptotic fluctuation threshold', 'PROVED IN LEAN (E0)', 'Pure finite-dimensional spectral theorem: if uniform entropy gap D ≤ δ < 1 eventually as d → ∞, then modular variance V < S eventually; for every c > 0, an explicit spiky-uniform family gives D → c and V/S → c as d → ∞.', 'Two large horizons with almost the exact same entropy can behave completely differently: one completely calm, the other trembling as loudly as its entire entropy.'],
    ],
  ]) {
    const term = tip(el('dt', kind, name), ...parts);
    term.tabIndex = 0;
    verdict.append(term, el('dd', '', text));
  }
  introCard.append(intro, verdict);

  /* ---------------------------------------------------------------- Card 2: Part A · The Seven Doors */

  const doorsCard = card('PART A · THE SEVEN DOORS BEYOND POINTWISE GRAVITY · COMPUTED IN WASM & OFF-KERNEL (NOT PROVED)');

  const doorListPane = el('div', 'dr-pane');
  const doorListHead = el('div', 'dr-pane-head');
  doorListHead.append(
    el('span', 'dr-pane-title', 'PICK A DOOR TO INSPECT'),
    el('span', 'dr-pane-sub', '0 / 25 PASS ALL 5 RULES')
  );

  const doorButtons = [];
  const doorList = el('div', 'dr-door-list');
  doorList.setAttribute('role', 'group');
  doorList.setAttribute('aria-label', 'Seven mathematical doors beyond pointwise local curvature');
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
      renderDoors();
    });
    tip(
      btn,
      door.title,
      door.verdictBadge,
      `${door.qNotes} Formal status: ${door.formalStatus}.`,
      `Inspect ${door.short.toLowerCase()}: see what the math lets through, which ideas sit behind it, and what measurements allow.`
    );
    doorButtons.push(btn);
    doorList.append(btn);
  });

  const matrixSvg = svg('svg', {
    class: 'lk-svg dr-matrix-svg',
    id: 'dr-matrix-svg',
    role: 'img',
    'aria-label': 'Five-question scorecard across all seven doors showing zero doors pass all five rules',
  });
  tip(
    matrixSvg,
    'Five-question scorecard (Q1 to Q5)',
    OFF_KERNEL_TAG,
    'Columns: Q1 Follows (1 assumption), Q2 Differs from GR + constant Λ, Q3 Has a fixed number, Q4 Testable now/funded, Q5 Survives opened data. Green = yes, red = no, amber = split by mechanism or subclass, grey = N/A (identical to GR). Zero rows have five green dots.',
    'Every door graded on the same five questions. None gets five green dots: the highlighted row matches the door you selected.'
  );

  doorListPane.append(doorListHead, doorList, matrixSvg);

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

  const candHeading = el('span', 'dr-pane-title', 'CANDIDATES BEHIND THIS DOOR');
  const candList = el('ul', 'dr-cand-list');
  candList.id = 'dr-cand-list';

  const doorFacts = kit.facts('drd', [
    ['verdict', 'DOOR VERDICT', OFF_KERNEL_TAG, 'Honest status of this door across the five-question audit. Open doors are marked OPEN, never favored.', 'Whether this door is mathematically closed, ruled out for a mechanism, or still open.'],
    ['blocker', 'PRIMARY BLOCKER', OFF_KERNEL_TAG, 'Which of the five fixed rules stops candidates behind this door from passing all five questions.', 'The exact reason no candidate behind this door clears all five rules.'],
    ['number', 'CANDIDATE NUMBER', WASM_TAG, 'Key scale, rate, or window evaluated from opened constants and checked in lab_doors.wasm (not proved by Lean).', 'The characteristic number or window behind this door.'],
    ['data', 'OPENED DATA', OFF_KERNEL_TAG, 'Tightest opened published experimental limits applicable to the stated mechanisms behind this door.', 'What published measurements allow or rule out here.'],
    ['scope', 'SCOPE & CAVEAT', OFF_KERNEL_TAG, 'Explicit anti-conflation limits: mechanism specificity, non-analytic quarantines, or small-coupling escape.', 'Important warnings so a single mechanism limit is not over-generalized.'],
    ['formal', 'LEAN STATUS', 'PROVED / PINNED', 'Distinguishes kernel-verified Lean theorems from pinned statements that still contain sorry.', 'Which part of this door is checked by Lean and which part is still pinned or off-kernel.'],
  ]);

  doorFacts.box.classList.add('dr-door-facts');
  inspectorPane.append(inspHead, inspDesc, benchBox, candHeading, candList, doorFacts.box);

  const doorsStage = el('div', 'dr-stage');
  doorsStage.append(doorListPane, inspectorPane);

  const doorStatus = el('p', 'lk-message dr-status');
  doorStatus.id = 'dr-door-status';
  doorStatus.setAttribute('role', 'status');

  doorsCard.append(doorsStage, doorStatus);

  /* ---------------------------------------------------------------- Card 3: Part B · Quiet vs Trembling Horizons */

  const horizonCard = card('PART B · TWO HORIZONS WITH THE SAME COUNT: QUIET vs TREMBLING · COMPUTED IN WASM');

  const presetRow = el('div', 'dr-ctrl-row');
  presetRow.append(
    el('span', 'dr-ctrl-label', 'PRESETS'),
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
    el('span', 'dr-pane-title', 'SAME MICROSTATE COUNT d: QUIET vs TREMBLING'),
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
    el('span', 'dr-pane-title', 'THE SHARP 1-NAT CLIFF (V / S vs GAP D)'),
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
    ['count', 'SAME COUNT d', WASM_TAG, 'Identical Hilbert-space / microstate count d = exp(ln d) shared by both horizons.', 'How many microstates both horizons hold.'],
    ['quiet', 'QUIET HORIZON', WASM_TAG, 'Uniform state across all d microstates: S = ln d, gap D = 0, modular variance V = 0, V/S = 0.', 'Entropy and tremor of the calm uniform horizon.'],
    ['s2', 'TREMBLING ENTROPY', WASM_TAG, 'Von Neumann entropy S = −(p_0 ln p_0 + (1 − p_0) ln q) of the trembling horizon, and its share of ln d.', 'Almost identical to the quiet horizon’s entropy at large d.'],
    ['gap', 'ENTROPY GAP D', WASM_TAG, 'Uniform entropy gap D = ln d − S ≥ 0 (in nats), equal to the relative entropy to the uniform state.', 'How many nats the trembling horizon gives up compared with the quiet one.'],
    ['ratio', 'TREMBLING V / S', WASM_TAG, 'Ratio of modular variance V = Var(−ln ρ) to entropy S, evaluated live in lab_doors.wasm.', 'Crosses 1.00 right around the 1-nat cliff as d grows.'],
    ['bound', 'TAIL-SPLIT CEILING', WASM_TAG, 'Proved finite-d upper bound min_{t>1} [(t/(t−1)) D ln d + t² + 1] / S evaluated in lab_doors.wasm. Always ≥ V/S.', 'The proved mathematical ceiling that tightens down toward D as d grows.'],
  ]);

  const horizonStatus = el('p', 'lk-message dr-status');
  horizonStatus.id = 'dr-horizon-status';
  horizonStatus.setAttribute('role', 'status');

  horizonCard.append(presetRow, slidersGrid, horizonStage, horizonFacts.box, horizonStatus);

  /* ---------------------------------------------------------------- Card 4: Collapsed Theorems & Primary Sources */

  const details = el('details', 'dr-details');
  details.id = 'dr-theorems';
  const summary = tip(
    el('summary', 'dr-summary', 'THEOREM STATEMENTS, PINNED TARGETS & PRIMARY SOURCES (E0 · 3 STANDARD AXIOMS)'),
    'Lean theorems, pinned statement, and opened primary papers',
    'PROVED + PINNED IN LEAN',
    'Expands the exact Lean theorem declarations, hypotheses, axiom lists, explicit status of the pinned pointwise-Clausius statement (contains sorry), and opened primary arXiv references.',
    'Open to read the exact Lean theorem names, which statements are proved vs pinned, and links to the opened papers.'
  );

  const proofPanel = kit.proved(
    'Six kernel-checked theorem families (zero sorry, axioms [propext, Classical.choice, Quot.sound], grade E0) back the closed door, continuum separations, FLRW energy-leak integral, finite-jump classical-quantum tradeoff, single-sprinkling smearing, and sharp 1-nat fluctuation cliff. One bundled lift (ClausiusLocalCurvatureInvariance.lean) is PINNED (contains sorry, not yet proved) and marked explicitly below. All 25-candidate scores and published experimental bounds are computed off-kernel (kernel authority 0).',
    THEOREMS,
    kit.sources([
      ['NULL CURVATURE RIGIDITY', 'PhysProof.Physics.Gravity.NullCurvatureTensorRigidity', 'Proved pointwise SO+(1,3) null curvature rigidity (zero sorry).', 'Open the proved rigidity theorem in Lean.'],
      ['POINTWISE CLAUSIUS (PINNED)', 'PhysProof.Physics.Gravity.ClausiusLocalCurvatureInvariance', 'Pinned pointwise-Clausius lift & six doors (contains sorry).', 'Open the pinned pointwise-Clausius blueprint file.'],
      ['ENTROPY FLUCTUATION', 'PhysProof.Physics.QuantumGravity.EntropyFluctuationBound', 'Proved sharp 1-nat threshold and spiky-uniform family (zero sorry).', 'Open the proved 1-nat horizon fluctuation theorem.'],
      ['VARIABLE-Λ FLRW LEAK', 'PhysProof.Physics.Gravity.VariableLambdaEnergyLeak', 'Proved FLRW integral ΔΛ = 8πG ∫ ξ ρ dt and dust witnesses (zero sorry).', 'Open the proved FLRW energy-leak theorem.'],
      ['CHAIN EQUIVALENCE', 'PhysProof.Physics.Gravity.ChainObservationalEquivalence', 'Proved GR equivalence, f(R), shear, variable-Λ, and log-area separations (zero sorry).', 'Open the continuum equivalence and separation theorems.'],
      ['CLASSICAL-QUANTUM TRADEOFF', 'PhysProof.Physics.Quantum.OppenheimDecoherenceTradeoff', 'Proved finite-jump Schur-complement tradeoff D₁ D₀⁻¹ D₁ᴴ ≤ 2 D₂ (zero sorry).', 'Open the proved classical-quantum tradeoff theorem.'],
      ['SINGLE-SET CONCENTRATION', 'PhysProof.Foundations.Pregeometry.DeSitterFourDimensionalSingleSetConcentration', 'Proved single-sprinkling 4D de Sitter convergence for α ∈ (2/3, 1) and φ ≡ 1 unsmeared control (zero sorry).', 'Open the proved causal-set single-sprinkling concentration theorem.'],
    ],
    [
      ['VERLINDE-ZUREK / GQuEST', 'https://arxiv.org/abs/2404.07524', 'arXiv:2404.07524 (GQuEST design, pixellon Eq. (3), Table I, α limits).', 'Opened GQuEST interferometer design paper.'],
      ['XENONnT SR0 CSL', 'https://arxiv.org/abs/2506.05507', 'arXiv:2506.05507 (XENONnT SR0 95% CL white-noise CSL bound).', 'Opened XENONnT spontaneous collapse limit.'],
      ['EÖT-WASH 2020', 'https://arxiv.org/abs/2002.11761', 'arXiv:2002.11761 (short-range Yukawa limit read at |α| = 1/3: λ_R < 54.0 μm).', 'Opened Eöt-Wash short-range gravity test.'],
      ['JANSE ET AL. 2024', 'https://arxiv.org/abs/2403.08912', 'arXiv:2403.08912 (46-experiment direct Earth force-noise audit for classical gravity).', 'Opened classical-gravity experimental bounds audit.'],
      ['BELENCHIA ET AL. 2016', 'https://arxiv.org/abs/1611.07959', 'arXiv:1611.07959 (non-analytic causal-set d’Alembertian □_ρ with free scale l_k).', 'Opened causal-set nonlocal wave operator paper.'],
      ['ANGELI ET AL. 2025', 'https://arxiv.org/abs/2501.13030', 'arXiv:2501.13030 (two-oscillator classical-gravity osmium heating floor Γ_G).', 'Opened two-oscillator classical-gravity floor paper.'],
    ],
    onOpenSource)
  );
  // Distinguish proved rows from the pinned (sorry) row explicitly in heading and tooltip tag
  const proofHeading = proofPanel.querySelector('.lk-title');
  if (proofHeading) put(proofHeading, 'PROVED & PINNED IN LEAN');
  const pinnedRow = proofPanel.querySelectorAll('tbody tr')[1];
  if (pinnedRow) {
    pinnedRow.dataset.tipTag = 'PINNED IN LEAN (CONTAINS sorry)';
    pinnedRow.classList.add('dr-row-pinned');
  }

  const detailsBody = el('div', 'dr-details-body');
  detailsBody.append(proofPanel);
  details.append(summary, detailsBody);

  /* ---------------------------------------------------------------- Card 5: Bottom Pair */

  const computedCard = kit.list('COMPUTED IN WASM & OFF-KERNEL (NOT PROVED) · SOURCES', 'is-numerical', [
    `The 25-proposal audit (13 evaluated rows + 12 one-line drops, 0 passing all five rules), four-sector Planck 2018 energy-leak integrals, and 19 independent dual-formula recomputations (max relative diff ${DOORS_META.max_dual_formula_rel_diff.toExponential(2)}, raw SHA-256 ${DOORS_META.master_raw_sha256.slice(0, 16)}…) are computed off-kernel with kernel authority 0, not proved in Lean.`,
    'In your browser, lab_doors.wasm evaluates the spiky-uniform entropy S, gap D, modular variance V, ratio V/S, Pinsker bound, and optimal tail-split ceiling min_{t>1} [(t/(t−1)) D ln d + t² + 1] / S in IEEE-754 floating-point, plus live door scales (G_eff/G, signed Λ shares, f(R) |a₂| and m₀, osmium Q, GQuEST ASD, causal-set l_k, and 1 M☉ log-area shifts). No Lean proof covers this Wasm crate.',
    'Opened literature cited directly: arXiv:2404.07524, 2209.07543, 1703.08503, 2410.09175, 1604.04183, 2202.01343, 2506.05507, 0810.5591, 2211.07424, 2203.07440, 1807.06209, 2002.11761, 2605.18212, 2203.01982, 2403.08912, 2507.21211, 2502.04996, 1612.07735, gr-qc/0603090, 2501.13030, 1611.07959, 1512.08485, 1605.03973, 2010.00986, gr-qc/9505012, 2007.13761, and 1611.02269.',
  ]);

  const limitsCard = kit.list('NOT COVERED & LIMITS', '', [
    'Open means unexcluded, never favored: a door marked OPEN simply has no opened measurement ruling out its whole parameter space.',
    'Proved vs pinned boundary: algebraic null curvature rigidity, the sharp 1-nat fluctuation cliff, the flat-FLRW variable-Λ integral, continuum f(R)/shear/log-area theorems, finite-jump classical-quantum tradeoff, and single-sprinkling α ∈ (2/3, 1) convergence are proved with zero sorry; the bundled pointwise-Clausius lift is pinned (contains sorry) and not yet proved.',
    'Mechanism specificity and non-analytic quarantine: every energy-leak experimental cap applies strictly to its stated mechanism (white-noise CSL X-rays, post-decoupling causal-set photon drift, or late jumps), never model-independently; analytic optomechanical and LHC limits do not transfer directly to non-analytic retarded causal-set wave operators.',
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

    if (door.id === 'local') {
      put(benchTitle, 'LIVE WASM CHECK · POINTWISE G RESCALING');
      for (const x of [-0.5, 0.0, 0.5, 1.0, 3.0]) {
        const lbl = x === 0 ? 'x = 0 (GR)' : `4Għc = ${x > 0 ? '+' : '−'}${Math.abs(x)}`;
        benchCtrls.append(
          makeMiniBtn(
            lbl,
            Math.abs(d0Shift - x) < 1e-9,
            () => { d0Shift = x; renderDoors(); },
            lbl,
            `Evaluates G_eff / G = 1 / (1 + x) at x = ${x} in lab_doors.wasm.`,
            'Test how a pointwise curvature constant shifts Newton’s constant G without changing general relativity.'
          )
        );
      }
      const ratio = w.rescaled_g_ratio(d0Shift);
      put(benchOut, `4 G ħ c = ${d0Shift >= 0 ? '+' : '−'}${Math.abs(d0Shift).toFixed(1)}  →  G_eff / G = ${ratio.toFixed(4)}  ·  Weyl null projection = 0`);
      put(benchNote, 'Because G is measured empirically and Weyl curvature vanishes identically on future-null directions, every allowed pointwise algebraic term leaves the observable predictions of general relativity untouched.');
      return;
    }

    if (door.id === 'unimodular') {
      put(benchTitle, 'LIVE WASM CHECK · FOUR-SECTOR ENERGY LEAK BUDGET');
      benchCtrls2.hidden = false;
      for (const sec of UNIMODULAR_SECTORS) {
        benchCtrls.append(
          makeMiniBtn(
            sec.label,
            d1Sector === sec.key,
            () => { d1Sector = sec.key; renderDoors(); },
            `${sec.label} sector`,
            `Planck 2018 four-sector budget (${sec.scaling}); evaluates xi_needed and signed Delta Lambda_max / Lambda_obs in lab_doors.wasm.`,
            `Switch the unimodular energy-leak budget to ${sec.label.toLowerCase()}.`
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
            `Inspect how early starting the leak at ${cut.label} shifts the required rate by orders of magnitude.`
          )
        );
      }
      const sec = UNIMODULAR_SECTORS.find((s) => s.key === d1Sector) || UNIMODULAR_SECTORS[0];
      const cutObj = UNIMODULAR_CUTOFFS.find((c) => c.key === d1Cutoff) || UNIMODULAR_CUTOFFS[2];
      const xiNeed = sec.xi_needed[d1Cutoff];
      const share = w.unimodular_signed_share(sec.bound_xi, xiNeed, sec.is_loss);
      const signWord = sec.is_loss ? 'right sign (+ΔΛ)' : 'WRONG SIGN (−ΔΛ, heats matter)';
      let boundSummary = `Bound share = ${fmtSignedPct(share)}`;
      if (sec.key === 'baryons') {
        const majShare = w.unimodular_signed_share(sec.bound_xi_alt, xiNeed, 0);
        boundSummary = `XENONnT white-CSL share = ${fmtSignedPct(share)} · Majorana = ${fmtSignedPct(majShare)}`;
      } else if (sec.key === 'photons') {
        const csExtra = d1Cutoff === 'rec'
          ? ` · causal-set n_γ (z = 1100) = ${fmtSignedPct(w.unimodular_signed_share(9.838e-22, sec.causal_set_rec_needed, 1))}`
          : '';
        boundSummary = `COBE/FIRAS (1+z)⁴ RMS share = ${fmtSignedPct(share)}${csExtra}`;
      } else if (sec.key === 'neutrinos') {
        boundSummary = `Planck N_eff share = ${fmtSignedPct(share)}`;
      } else if (sec.key === 'dm') {
        boundSummary = `DCDM proxy share = ${fmtSignedPct(share)}`;
      }
      put(benchOut, `At ${cutObj.label}: ξ_needed = ${fmtSci(xiNeed, 3)} s⁻¹  ·  ${boundSummary}  ·  ${signWord}`);
      put(benchNote, `${sec.bound_label}. ${sec.mechanism_status}.`);
      return;
    }

    if (door.id === 'curvature') {
      put(benchTitle, 'LIVE WASM CHECK · QUADRATIC f(R) YUKAWA RANGE λ_R');
      for (const [um, tag] of [[10.0, '10 μm (open)'], [38.6, '38.6 μm (|α|=1)'], [54.0, '54.0 μm Eöt-Wash'], [57.5, '57.5 μm HUST'], [100.0, '100 μm (excluded)']]) {
        benchCtrls.append(
          makeMiniBtn(
            tag,
            Math.abs(d2LambdaUm - um) < 1e-6,
            () => { d2LambdaUm = um; renderDoors(); },
            `λ_R = ${um} μm`,
            `Computes |a_2| = λ_R² / 3 and scalaron mass m_0 in lab_doors.wasm at λ_R = ${um} μm.`,
            `Check the quadratic curvature coupling and scalaron mass at a range of ${um} micrometers.`
          )
        );
      }
      const lamM = d2LambdaUm * 1e-6;
      const a2 = w.fr_a2_from_lambda(lamM);
      const m0 = w.fr_m0_mev_from_lambda(lamM);
      const verdictTxt = d2LambdaUm >= 54.0 ? 'EXCLUDED at |α| = 1/3 (95% CL)' : 'OPEN below Eöt-Wash 54.0 μm ceiling';
      put(benchOut, `λ_R = ${d2LambdaUm.toFixed(1)} μm  →  |a₂| = ${fmtSci(a2, 2)} m²  ·  m₀ = ${m0.toFixed(2)} meV  ·  ${verdictTxt}`);
      put(benchNote, 'Quadratic f(R) fixes the point-mass Yukawa strength at α_R = 1/3, so the bound must be read at |α| = 1/3 (54.0 μm, not 38.6 μm at |α| = 1). Information theory sets no lower bound on |a₂|.');
      return;
    }

    if (door.id === 'classical') {
      put(benchTitle, 'LIVE WASM CHECK · CLASSICAL-METRIC SUBCLASSES');
      for (const [key, label] of [['tradeoff', 'General Window (D)'], ['locc', 'Pairwise LOCC (F1)'], ['osmium', 'Osmium Floor (F3)']]) {
        benchCtrls.append(
          makeMiniBtn(
            label,
            d3Sub === key,
            () => { d3Sub = key; renderDoors(); },
            label,
            `Inspects ${label} bounds and Wasm-evaluated heating floor.`,
            `Compare the general classical-gravity window against its parameter-free subclasses.`
          )
        );
      }
      if (d3Sub === 'tradeoff') {
        put(benchOut, 'Direct Earth FOM_D2 = 0.297 m² s⁻³ (Gisler ’22 nanowire)  ·  9 to 11 decades OPEN');
        put(benchNote, 'Squeezed from both sides across continuous Markovian realizations: pushing cryogenic force noise down or nanoparticle interferometry beyond 172 kDa narrows the remaining window.');
      } else if (d3Sub === 'locc') {
        put(benchOut, '⁸⁷Rb (54 cm): Γ_min = 289.1 s⁻¹ (zero free constants)  ·  RULED OUT (2.5 to 10¹⁸×)');
        put(benchNote, 'Published ⁸⁷Rb atom-fountain visibilities exceed the parameter-free Kafri-Taylor-Milburn pairwise LOCC ceiling even down-scaled to C = 0.1 (arXiv:1612.07735).');
      } else {
        const gamma = w.osmium_heating_gamma_hz(1e-4);
        const qReq = w.osmium_heating_q_req(0.01, 0.01, 1e-4);
        put(benchOut, `Osmium @ 0.1 mHz: Γ_G = ${(gamma * 1e3).toFixed(3)} mHz  ·  Q_req = ${fmtSci(qReq, 2)} (10 mK, r = 0.01)`);
        put(benchNote, 'Zero free constants for the resonant Galilei-Markovian subclass, yet Q = 2.08 × 10¹⁰ sits over 20,000× past demonstrated Q ~ 10⁶ torsion pendulums (arXiv:2501.13030).');
      }
      return;
    }

    if (door.id === 'variance') {
      put(benchTitle, 'LIVE WASM CHECK · GQuEST 5 m PEAK ASD vs COUPLING α');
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
      const st = d4Alpha >= 1.0 ? 'EXCLUDED (3σ Holometer & aLIGO recasts)' : d4Alpha >= 0.6 ? 'PRESSURED by Holometer (≤ 0.6–0.7); GQuEST 60 h target' : 'OPEN for GQuEST 2160 h (pressured by aLIGO no-IR recast)';
      put(benchOut, `α = ${d4Alpha.toFixed(1)}, L = 5 m  →  Peak ASD = ${fmtSci(asd, 3)} m / √Hz  ·  ${st}`);
      put(benchNote, 'Reaching this formula from Var(−ln ρ) = S adds 6 to 8 extra EFT assumptions. Use the quiet-vs-trembling horizon slider below to see why entropy count alone never fixes variance.');
      return;
    }

    if (door.id === 'discrete') {
      put(benchTitle, 'LIVE WASM CHECK · SINGLE-POINT CAUSAL-SET SMEARING FLOOR');
      for (const [key, label] of [['a35', 'α = 3/5 (R_H & R_dS)'], ['a23', 'α = 2/3 (Lean proved)'], ['clock', 'Optimal Clock (F2)']]) {
        benchCtrls.append(
          makeMiniBtn(
            label,
            d5Mode === key,
            () => { d5Mode = key; renderDoors(); },
            label,
            `Evaluates causal-set smearing floor l_k = ℓ_P^(1−α) R^α in lab_doors.wasm or optimal-clock ΔE.`,
            `Compare the single-point smearing scale at different exponents and the optimal-clock decoherence scale.`
          )
        );
      }
      if (d5Mode === 'a35') {
        const lkH = w.causal_set_lk_floor(0.6, DOORS_META.r_hubble_m);
        const lkDs = w.causal_set_lk_floor(0.6, DOORS_META.r_ds_m);
        put(benchOut, `α = 3/5:  l_k ≥ ${lkH.toFixed(2)} m (R_H)  ·  ${lkDs.toFixed(2)} m (R_dS)  ·  Macroscopic floor`);
        put(benchNote, 'Demanding single-point cosmological curvature recovery on one sprinkling forces a tens-of-meters smearing length. Away from single-point recovery, non-analytic □_ρ has no direct lab measurement yet (analytic LHC/drumhead bounds do not transfer).');
      } else if (d5Mode === 'a23') {
        const lkLean = w.causal_set_lk_floor(2 / 3, DOORS_META.r_hubble_m);
        put(benchOut, `α = 2/3 (proved boundary):  l_k ≥ ${(lkLean / 1e3).toFixed(1)} km (R_H)`);
        put(benchNote, 'At the currently proved Lean convergence exponent α > 2/3, single-point cosmological curvature requires smearing over hundreds of kilometers, whereas ensemble averages leave l_k ~ ℓ_P unobservable.');
      } else {
        put(benchOut, 'Optimal clock over T = 10⁴ s:  needs coherent ΔE ≈ 2.14 × 10¹² eV  ·  OUT OF REACH (Q4)');
        put(benchNote, 'Conditioning quantum evolution on a Salecker-Wigner / Schwarzschild-optimal global clock gives a fixed scaling law, but hour-scale decoherence demands unreachable coherent energy superpositions (arXiv:gr-qc/0603090).');
      }
      return;
    }

    // Door 6: scale-running, power-law, whole-bit, volume
    put(benchTitle, 'LIVE WASM CHECK · LOG-AREA SHIFT 4 ℓ_P² / A vs CASSINI');
    for (const [m, label] of [[1.0, '1 M☉ BH'], [10.0, '10 M☉ BH'], [4.3e6, 'Sgr A* (4.3×10⁶ M☉)']]) {
      benchCtrls.append(
        makeMiniBtn(
          label,
          Math.abs(d6Mass - m) < 1e-6,
          () => { d6Mass = m; renderDoors(); },
          label,
          `Evaluates 4 ℓ_P² / A for a ${m} solar-mass Schwarzschild black hole in lab_doors.wasm (γ_log = 1).`,
          `Compute how tiny the logarithmic horizon-area shift is for a ${label}.`
        )
      );
    }
    const shift = w.log_area_shift_solar(d6Mass, 1.0);
    const decades = Math.log10(DOORS_META.cassini_ppn_gamma_unc / shift);
    put(benchOut, `M = ${d6Mass >= 1e5 ? '4.3 × 10⁶' : d6Mass} M☉  →  4 ℓ_P² / A = ${fmtSci(shift, 2)}  (${decades.toFixed(1)} decades below Cassini)`);
    put(benchNote, 'Lean proves this shift stays below 10⁻⁷⁰ for solar-mass horizons when r ≥ 2950 m, |γ_log| ≤ 1000, and G ħ ≤ (17 × 10⁻³⁶)², far underneath Cassini’s 2.3 × 10⁻⁵ PPN γ uncertainty. Barrow power Δ ≤ 1.4 × 10⁻⁴ (BBN) and whole-bit horizons (waiting for LISA) also stay open.');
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
      const shortLbl = narrow ? `#${door.num} ${door.id}` : `#${door.num} ${door.matLabel}`;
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
    put(inspBadge, door.verdictBadge);
    inspBadge.className = `dr-tag ${door.pillTone}`;
    put(inspDesc, door.letsThrough);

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
    put(dv.verdict, door.verdictBadge);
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
    const openDisclaimer = door.pillTone === 'is-open' ? ' Shown as OPEN because no opened measurement rules out the whole door, not because data favor it.' : '';
    put(doorStatus, `${door.title}: ${door.verdictBadge}. ${door.qNotes}${openDisclaimer}`);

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
      svg('text', { class: 'dr-lbl-pure', x: f1(cxL), y: 18, 'text-anchor': 'middle' }, 'QUIET HORIZON'),
      svg('text', { class: isHigh ? 'dr-lbl-warn' : 'dr-lbl-neon', x: f1(cxR), y: 18, 'text-anchor': 'middle' }, 'TREMBLING HORIZON'),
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
