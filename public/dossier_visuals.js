// PhysProof Live — Curated OLED Vector Visuals for Flagship Module Dossiers
// Lazy-imported solely by dossier_ui.js (zero cold-boot bytes on initial paint).

export const DOSSIER_VISUALS = [
  {
    id: 'cmos0-transistor-spine',
    src: '/visuals/01_cmos0_transistor_spine.svg',
    title: "SKY130 CMOS model uses ≥ 500,000× Landauer's minimum; proofs refute six mutants",
    caption: 'Assumed SKY130 voltage/capacitance model, Buridan no-go, Landauer floor & 6/6 refuted pure-CIC₀ mutants',
    modules: ['PhysProofSoC.Cmos0', 'PhysProofSoC.CmosMutants0', 'PhysProofSoC.CmosBridge'],
    relPaths: ['silicon/PhysProofSoC/Cmos0.lean', 'silicon/PhysProofSoC/CmosMutants0.lean', 'silicon/PhysProofSoC/CmosBridge.lean'],
  },
  {
    id: 'core64-verified-processor',
    src: '/visuals/02_core64_verified_processor.svg',
    title: 'Verified RV64IM Lean model matches ISA in ≤ 75 cycles and locks mul/div to 68 cycles',
    caption: 'Proven cycle bounds (standard axioms only; printed Verilog & 3–4 cyc typical are tested) & Stage-3 PMP layout',
    modules: ['PhysProofSoC.Core64Correct', 'PhysProofSoC.Core64', 'PhysProofSystem.CoreBoot'],
    relPaths: ['silicon/PhysProofSoC/Core64Correct.lean', 'silicon/PhysProofSoC/Core64.lean', 'integration/PhysProofSystem/CoreBoot.lean'],
  },
  {
    id: 'landauer-silicon-bridge',
    src: '/visuals/03_landauer_silicon_bridge.svg',
    title: 'Erasing uniform-prior bits in a 64-bit register bounds heat in a thermal bath',
    caption: '64-bit register erasure assuming fair-coin prior on erased bits & 56 untouched lanes, with swapBank witness',
    modules: ['PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge'],
    relPaths: ['PhysProof/Foundations/InformationThermodynamics/LandauerSiliconBridge.lean'],
  },
  {
    id: 'busy-beaver-hardware-horizon',
    src: '/visuals/04_busy_beaver_hardware_horizon.svg',
    title: 'If B bits determine their next value, silicon loops in ≤ 2ᴮ steps vs. Busy Beaver',
    caption: 'Tight 3-bit RV64I loop witness (at B = 3, no shorter bound) & schematic Busy Beaver dominance',
    modules: ['PhysProof.Foundations.AlgorithmicInfo.BusyBeaverHardwareBridge'],
    relPaths: ['PhysProof/Foundations/AlgorithmicInfo/BusyBeaverHardwareBridge.lean'],
  },
  {
    id: 'farkas-magic-polytope',
    src: '/visuals/05_farkas_magic_polytope.svg',
    title: 'Zero-axiom Farkas duality pins 2-qubit |CS⟩ magic to 11/5 over 60 stabilizer vertices',
    caption: 'Pure-CIC₀ Bloch octahedron (|H⟩ T-gate √2, |T⟩ (1,1,1)/√3 √3) & 60-vertex sparse |CS⟩ primal-dual witness',
    modules: ['PhysProof.Physics.Quantum.Contextuality.FarkasMagicCert'],
    relPaths: ['PhysProof/Physics/Quantum/Contextuality/FarkasMagicCert.lean'],
  },
  {
    id: 'duffing-neural-crown-592',
    src: '/visuals/06_duffing_neural_crown_592.svg',
    title: '592 Q4.11 CROWN cells prove a ReLU controller traps the discrete-time (dt = 1/16) Duffing map',
    caption: 'All 592 exact Lean certificate boxes with simulated Q4.11 closed-loop trajectories & Lyapunov decay',
    modules: [
      'PhysProof.Targets.NeuralControl.DuffingCert.Theorem',
      'PhysProof.Targets.NeuralControl.DuffingCert.Assembly',
      'PhysProof.Targets.NeuralControl.DuffingCert.Spec',
    ],
    relPaths: [
      'PhysProof/Targets/NeuralControl/DuffingCert/Theorem.lean',
      'PhysProof/Targets/NeuralControl/DuffingCert/Assembly.lean',
      'PhysProof/Targets/NeuralControl/DuffingCert/Spec.lean',
    ],
  },
  {
    id: 'pi-hypothesis-a-barrier',
    src: '/visuals/07_pi_hypothesis_a_barrier.svg',
    title: 'Fast kick decay and irrationality fail to force equidistribution in the BBP chaotic map',
    caption: 'BBP kick Rπ(n) vs. barrier ρ(n) = 16⁻⁽ⁿ²⁺²⁾ and 60 steps of {16ⁿ α} orbits with α irrational',
    modules: ['PhysProof.NumberTheory.Pi.HypothesisABarrier'],
    relPaths: ['PhysProof/NumberTheory/Pi/HypothesisABarrier.lean'],
  },
  {
    id: 'four-stored-bits-gpt',
    src: '/visuals/08_four_stored_bits_gpt.svg',
    title: 'Four-question readout caps a one-bit qubit at 0.743 while 4D balls reach 0.750',
    caption: '1D–4D one-bit state spaces & 2→1 / 4→1 readout bounds (3/4 reached in k ≥ 4 balls)',
    modules: [
      'PhysProof.Foundations.ItFromBit.FourStoredBits',
      'PhysProof.Foundations.ItFromBit.StoredBitTable',
    ],
    relPaths: [
      'PhysProof/Foundations/ItFromBit/FourStoredBits.lean',
      'PhysProof/Foundations/ItFromBit/StoredBitTable.lean',
    ],
  },
  {
    id: 'clausius-einstein-horizon',
    src: '/visuals/09_clausius_einstein_horizon.svg',
    title: "Local horizon Clausius heat and conservation are equivalent to Einstein's equation",
    caption: 'Schematic local null focusing cone (S & T assumed inputs) & bidirectional equivalence (standard axioms only)',
    modules: [
      'PhysProof.Physics.Gravity.ClausiusEinsteinEquivalence',
      'PhysProof.Physics.Gravity.ClausiusHorizon',
    ],
    relPaths: [
      'PhysProof/Physics/Gravity/ClausiusEinsteinEquivalence.lean',
      'PhysProof/Physics/Gravity/ClausiusHorizon.lean',
    ],
  },
  {
    id: 'goodhart-proof-economy',
    src: '/visuals/10_goodhart_proof_economy.svg',
    title: 'Example piecewise objective tracks proxy on [0, S] then collapses unboundedly beyond S',
    caption: 'Pure-CIC₀ example curve, scale-100 rfl witnesses & Tao no-max theorem for faithful proxies on [0, 2S]',
    modules: [
      'PhysProof.Foundations.ProofEconomy.Goodhart',
      'PhysProof.Foundations.ProofEconomy.GoodhartCert',
    ],
    relPaths: [
      'PhysProof/Foundations/ProofEconomy/Goodhart.lean',
      'PhysProof/Foundations/ProofEconomy/GoodhartCert.lean',
    ],
  },
];

const BY_MODULE = new Map();
const BY_REL = new Map();
for (const vis of DOSSIER_VISUALS) {
  for (const m of vis.modules) BY_MODULE.set(m, vis);
  for (const r of vis.relPaths) BY_REL.set(r, vis);
}

/** Return the curated OLED vector diagram record for a module dossier, or null. */
export function visualForModule(modPath, relPath = '') {
  if (modPath && BY_MODULE.has(modPath)) return BY_MODULE.get(modPath);
  const norm = String(relPath || '').replace(/^\/+/, '');
  if (norm && BY_REL.has(norm)) return BY_REL.get(norm);
  if (norm) {
    const dotted = norm.replace(/\.lean$/i, '').replace(/^(?:silicon|os|isa|integration)\//, '').replaceAll('/', '.');
    if (BY_MODULE.has(dotted)) return BY_MODULE.get(dotted);
  }
  return null;
}
