// PhysProof Live — Curated OLED Vector Visuals for Flagship Module Dossiers
// Lazy-imported solely by dossier_ui.js (zero cold-boot bytes on initial paint).

export const DOSSIER_VISUALS = [
  {
    id: 'cmos0-transistor-spine',
    src: '/visuals/01_cmos0_transistor_spine.svg',
    title: "SKY130 CMOS switches clear Landauer's limit by 500,000× and refute all six circuit mutants",
    caption: 'Pure-CIC₀ static discipline, Buridan no-go, Landauer switching floor & 6/6 refuted mutants',
    modules: ['PhysProofSoC.Cmos0', 'PhysProofSoC.CmosMutants0', 'PhysProofSoC.CmosBridge'],
    relPaths: ['silicon/PhysProofSoC/Cmos0.lean', 'silicon/PhysProofSoC/CmosMutants0.lean', 'silicon/PhysProofSoC/CmosBridge.lean'],
  },
  {
    id: 'core64-verified-processor',
    src: '/visuals/02_core64_verified_processor.svg',
    title: 'Verified RV64IM circuit matches the ISA in ≤ 75 cycles and locks mul/div to 68 cycles',
    caption: 'Cycle-budget bounds, 64 KB Stage-3 PMP memory layout & whole-program refinement',
    modules: ['PhysProofSoC.Core64Correct', 'PhysProofSoC.Core64', 'PhysProofSystem.CoreBoot'],
    relPaths: ['silicon/PhysProofSoC/Core64Correct.lean', 'silicon/PhysProofSoC/Core64.lean', 'integration/PhysProofSystem/CoreBoot.lean'],
  },
  {
    id: 'landauer-silicon-bridge',
    src: '/visuals/03_landauer_silicon_bridge.svg',
    title: 'Erasing 1-to-0 bits in a 64-bit register bounds thermal bath heat across repo layers',
    caption: '64-bit LandauerTile register erasures coupled to Reeb-Wolf heat bounds & swapBank witness',
    modules: ['PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge'],
    relPaths: ['PhysProof/Foundations/InformationThermodynamics/LandauerSiliconBridge.lean'],
  },
  {
    id: 'busy-beaver-hardware-horizon',
    src: '/visuals/04_busy_beaver_hardware_horizon.svg',
    title: 'Every B-bit silicon observer loops within 2ᴮ steps while Busy Beaver outruns every bound',
    caption: 'Tight 3-bit RV64I recurrence ring (cycle 32) vs. uncomputable BBFuelSize dominance',
    modules: ['PhysProof.Foundations.AlgorithmicInfo.BusyBeaverHardwareBridge'],
    relPaths: ['PhysProof/Foundations/AlgorithmicInfo/BusyBeaverHardwareBridge.lean'],
  },
  {
    id: 'farkas-magic-polytope',
    src: '/visuals/05_farkas_magic_polytope.svg',
    title: 'Zero-axiom Farkas duality pins 2-qubit |CS⟩ magic to 11/5 over 60 stabilizer vertices',
    caption: 'Pure-CIC₀ Bloch octahedron, exact RoM ladder & 60-vertex sparse |CS⟩ primal-dual witness',
    modules: [
      'PhysProof.Physics.Quantum.Contextuality.FarkasMagicCert',
      'PhysProof.Physics.Quantum.Contextuality.OddPrimeStabilizerWeyl',
    ],
    relPaths: [
      'PhysProof/Physics/Quantum/Contextuality/FarkasMagicCert.lean',
      'PhysProof/Physics/Quantum/Contextuality/OddPrimeStabilizerWeyl.lean',
    ],
  },
  {
    id: 'duffing-neural-crown-592',
    src: '/visuals/06_duffing_neural_crown_592.svg',
    title: '592 verified Q4.11 CROWN cells prove a ReLU controller traps the nonlinear Duffing oscillator',
    caption: 'All 592 Lean certificate rectangles, Q4.11 closed-loop trajectories & Lyapunov decay',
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
    caption: 'BBP kick Rπ(n) vs. barrier ρ(n) = 16⁻⁽ⁿ²⁺²⁾ and paired 60-step chaotic orbits on [0, 1)',
    modules: ['PhysProof.NumberTheory.Pi.HypothesisABarrier'],
    relPaths: ['PhysProof/NumberTheory/Pi/HypothesisABarrier.lean'],
  },
  {
    id: 'four-stored-bits-gpt',
    src: '/visuals/08_four_stored_bits_gpt.svg',
    title: 'Four-question readout caps a one-bit qubit at 0.743 while 4D balls reach 0.750',
    caption: '1D–4D one-bit state spaces & 2→1 / 4→1 random-access readout bounds',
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
    caption: 'Raychaudhuri null focusing cone, Unruh heat flux & bidirectional equivalence on 4D patch U',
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
    title: 'Proxy optimization tracks true value on [0, S] then collapses unboundedly beyond S',
    caption: 'Pure-CIC₀ Goodhart divergence phase diagram, scale-100 rfl cliff & Tao impossibility',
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
