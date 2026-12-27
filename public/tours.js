// PhysProof Live — Topic Tours: short paths through the module pages (data only, no DOM).
// Loaded on demand by dossier_ui.js. Each stop is a module path without the `PhysProof.` prefix,
// and one sentence that says why it comes next.

const tour = (id, title, about, stops) => ({ id, title, about, stops: stops.map(([path, why]) => ({ module: `PhysProof.${path}`, why })) });

export const TOURS = [
  tour('bell', 'From coin bets to entangled photons', 'How experiments ruled out every theory with local hidden answers, and what that is good for.', [
    ['QuantumInfo.Ket', 'Start with entanglement itself: a shared state that no pair of separate states can copy.'],
    ['Physics.Quantum.Contextuality.PeresMerminMagicSquare', 'Fixed answers fail even for two qubits side by side, with a score of 6 where they allow 4.'],
    ['Validation.RawData.BellBridge', 'Now a real test: Delft won 196 of 245 rounds, and local theories expect at most 3 in 4.'],
    ['Validation.RawData.NistBell2015Cert', 'A second laboratory did it with light, and the evidence is written as a winning bet.'],
    ['Validation.RawData.StorzSuperconductingBellCert', 'A third used superconducting circuits, close cousins of quantum computer chips.'],
    ['Validation.RawData.MicroKernel', 'See how the bets are checked, one exact fraction at a time.'],
    ['Physics.Quantum.EntangledGamesBridge', 'Entangled players beat ordinary ones, but winning many rounds at once stays hard.'],
  ]),
  tour('heat-of-forgetting', 'What it costs to forget', 'Erasing information makes heat. Follow that idea from a logic gate to a real experiment and a chip.', [
    ['Foundations.InformationThermodynamics.LandauerErasureCert', 'Begin with counting: if a gate merges inputs, the lost difference must go somewhere.'],
    ['Validation.RawData.LandauerRawTrajectoryCert', 'The cost of wiping one bit, measured with a single bead, comes down to the limit when it is done slowly.'],
    ['Foundations.InformationThermodynamics.LandauerSiliconBridge', 'The same limit for a 64-bit register of a chip design.'],
    ['Foundations.InformationThermodynamics.SpaceBoundedCellProbeThermo', 'A program short of memory must reuse it, and reuse means erasing.'],
    ['Foundations.InformationThermodynamics.PhysicalDescriptionLength', 'Too fast wastes energy and too slow does too. Here is the cheapest speed in between.'],
    ['Foundations.InformationThermodynamics.PhysicalMDLSiliconBridge', 'Last, the price in joules of storing a description of your data.'],
  ]),
  tour('secrets', 'Keeping a secret', 'How two people make a key that an eavesdropper cannot know, even with a quantum memory.', [
    ['Foundations.InformationTheory.SourceCodingItsCryptoBridge', 'Perfect secrecy needs a key as long as the message has surprises.'],
    ['Foundations.QuantumCrypto.TwoUniversalHash', 'A simple sum modulo a prime makes a seal that nobody can forge after one look.'],
    ['Foundations.QuantumCrypto.ClassicalLHL', 'The same kind of hashing turns a partly known secret into a nearly perfect short one.'],
    ['Foundations.QuantumCrypto.CQTraceDistance', 'To say how good a key is, we need a distance between quantum states.'],
    ['Foundations.QuantumCrypto.RenyiPrivacyAmplification', 'Hashing still works when the eavesdropper holds an entangled memory.'],
    ['Foundations.QuantumCrypto.AuthenticatedPAComposition', 'Put the seal and the hashing together, and the two small risks add up.'],
    ['Foundations.QuantumCrypto.ZeroKeyBridge', 'A warning at the end: some entangled states never yield a key.'],
  ]),
  tour('black-holes', 'Light around a black hole', 'From planets and radio signals to horizons and the merger of two black holes.', [
    ['Physics.Gravity.SchwarzschildPPN', 'Start in the solar system, where two dials test the theory of Einstein.'],
    ['Physics.Gravity.PhotonSphere', 'Closer in, light itself can travel in a circle.'],
    ['Physics.Gravity.KerrCauchyHorizon', 'Let the hole spin, and a second horizon appears inside the first.'],
    ['Validation.RawData.LvkKerrAreaCert', 'Two holes merged, and the area of the horizon grew, as Hawking said it must.'],
    ['Foundations.Pregeometry.CausalSet', 'What if spacetime is made of points? Order and number are enough to rebuild a flat world.'],
    ['Foundations.Pregeometry.ThreeQutritErasureCode', 'A small model from quantum gravity: a secret that survives the loss of any one of three parts.'],
  ]),
  tour('particles', 'Symmetry and the particles', 'Which patterns of charges are allowed, how a field is built, and what detectors have seen.', [
    ['Algebra.LieGroup.SpecialUnitarySimplyConnected', 'The symmetry groups of the forces are shapes, and in SU(n) every loop can shrink.'],
    ['Geometry.FiberBundle.LocalTriviality', 'A force field lives on a bundle, which looks simple in every small patch.'],
    ['Physics.GUT.AnomalyCancellation', 'Most tables of charges break the theory. The real one does not.'],
    ['Algebra.LieGroup.EuclideanSpin10SpinorIrreducible', 'One family of 16 particles fits a single pattern of Spin(10).'],
    ['Physics.QFT.FreeField.FockSpace', 'Now build the states themselves, for any number of identical particles.'],
    ['Physics.QFT.FreeField.ScalarField', 'From those states comes a complete quantum field, with nothing left unproved.'],
    ['Validation.RawData.NeutrinoOscillationPoissonCert', 'In the laboratory, counts from three experiments show that neutrinos change kind.'],
    ['Validation.RawData.CmsDimuonBMinusLCert', 'And in 12 million muon pairs the highest-mass bins are empty, which limits how many events a new particle could add there.'],
  ]),
  tour('many-together', 'When many become one', 'Cold helium, magnets, atoms and gases: new behaviour that no single particle has.', [
    ['Physics.CondensedMatter.BKTUniversalJump', 'A film of helium turns superfluid in one step, and the step has the same size for every film.'],
    ['Validation.CondensedMatter.BKTBishopReppyTest', 'The 1978 experiment that found the step.'],
    ['Physics.CondensedMatter.HeisenbergKMSBridge', 'In three dimensions, quantum magnets line up when it is cold enough.'],
    ['Physics.CondensedMatter.HardSphereBECBridge', 'In a thin gas of hard balls, a fixed share of them settles into one state.'],
    ['Physics.CondensedMatter.LaughlinFockBridge', 'Electrons in a strong magnetic field form a liquid with an energy gap.'],
    ['Physics.CondensedMatter.TriangularLatticeBridge', 'Why so many flat crystals choose the triangular pattern.'],
    ['Physics.CondensedMatter.CoulombIonizationBridge', 'Heavy atoms follow one law for the cost of removing electrons.'],
  ]),
  tour('steady-hands', 'Teaching a machine to balance', 'From simulations that never drift to small neural networks with a proof of safety.', [
    ['Physics.Classical.Symplectic.Integrators', 'Simulate motion with methods that keep areas exactly.'],
    ['Physics.Classical.Symplectic.NegativeControls', 'See what goes wrong with three popular methods that do not.'],
    ['Physics.Classical.Symplectic.ShadowHamiltonian', 'Why the good methods stay on track: they follow a slightly different energy exactly.'],
    ['Foundations.ComputableAnalysis.NeuralApproximation', 'A network with one hidden layer can imitate any continuous function.'],
    ['Targets.NeuralControl.AlphaCrownBridge', 'To prove things about a neuron, trap it between two straight lines.'],
    ['Targets.NeuralControl.DuffingCert.Theorem', 'With that, one small network provably brings a stepped spring model close to rest and keeps it there.'],
    ['Targets.NeuralControl.KernelReplay.CartPole4DCert', 'The same idea for the classic pole on a cart.'],
    ['Targets.NeuralControl.KernelReplay.Quadrotor6DCert', 'And for a drone that holds itself level.'],
  ]),
  tour('limits-of-computing', 'What no computer can do', 'Halting, busy beavers and puzzles: where programs meet a wall, and where they do not.', [
    ['Foundations.AlgorithmicInfo.BusyBeaver', 'The longest finite run of small programs grows faster than anything computable.'],
    ['Foundations.AlgorithmicInfo.BusyBeaverHardwareBridge', 'A real chip is finite, so it must repeat itself in the end.'],
    ['Targets.SpectralGapUndecidability', 'The wall reaches physics: no program can sort materials by their energy gap.'],
    ['Foundations.ItFromBit.GapCorrectness', 'For a plain list of numbers, a tiny program does answer that question, with proof.'],
    ['Physics.Classical.NavierStokesTuringBridge', 'Even a pushed fluid can carry out any program.'],
    ['Foundations.Complexity.RandomSATBridge', 'Random puzzles flip from solvable to unsolvable at a sharp point.'],
    ['Validation.SATHardnessTest', 'Try it: 200 random puzzles above that point, and none has a solution.'],
    ['Foundations.Complexity.SATComputabilityBridge', 'For the 3-SAT puzzles, a program can print that point as exactly as you like.'],
  ]),
  tour('digits-of-pi', 'Are the digits of pi fair?', 'Nobody knows. These pages show how close we can get, and what remains open.', [
    ['NumberTheory.Pi.BorelNormality', 'First, what fair means: a dot that visits every part of a circle equally.'],
    ['NumberTheory.Pi.NormalWitness', 'Fair numbers do exist, and here is a family of them.'],
    ['NumberTheory.Pi.SahaSinhaSeries', 'Pi has endless formulas. Here is a whole family found in 2024.'],
    ['NumberTheory.Pi.BaileyCrandall', 'One formula turns the question for base 16 into a jumping dot.'],
    ['NumberTheory.Pi.HotSpotPolylog', 'It would be enough that no string of digits is wildly too common.'],
    ['NumberTheory.Pi.HypothesisABarrier', 'Why the obvious shortcut fails.'],
    ['NumberTheory.Pi.DigitDecidability', 'Whether fair or not, a program can compute every digit.'],
  ]),
  tour('how-to-trust', 'How not to fool yourself', 'Tests that catch weak claims, including our own.', [
    ['Foundations.ProofEconomy.FilterPrecision', 'A good test still passes mostly false claims if true ones are rare.'],
    ['Foundations.ProofEconomy.Goodhart', 'Any score can be gamed once people are paid by it.'],
    ['Foundations.Awareness.PhysProof', 'An example from this project: a checklist that a do-nothing system passes.'],
    ['Foundations.Awareness.Rich', 'The repair: a stricter test, which the do-nothing system provably fails.'],
    ['Validation.StacksLabelFidelityTest', 'Labels can promise more than the theorem says. In one sample, 5 of 24 did.'],
    ['Validation.RawData.SaviMdlEProcess', 'Evidence as a bet, which stays fair whenever you decide to stop.'],
    ['Validation.RawData.CosmologyLDLCert', 'A live question in cosmology, where the answer depends on the list of supernovae.'],
    ['Validation.RawData.AlphaRecoilTabletopCert', 'Two superb experiments disagree, and nobody knows yet why.'],
  ]),
];

/** Every tour that stops at a module, with the place of the stop. */
export function toursOf(modulePath, tours = TOURS) {
  const found = [];
  for (const t of tours) {
    const at = t.stops.findIndex((s) => s.module === modulePath);
    if (at >= 0) found.push({ tour: t, at });
  }
  return found;
}
