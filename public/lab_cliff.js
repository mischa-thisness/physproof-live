// #lab/cliff: The Six-Body Cliff & Gravity Decoder.
// Explores OpenAI's Dec 31 Newtonian N-body threshold theorems (restated in PhysProof)
// alongside our own Plummer-cutoff completeness and halting uncomputability theorems.
// All orbital stepping, limit-grid evaluation, integer decoding, and symplectic patch mapping run in lab_cliff.wasm.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const papers = await import(`./papers.js${new URL(import.meta.url).search}`);
const { el, svg, tip, put, set, button, card, row, choice } = kit;

const PROVED_OAI = 'PROVED IN LEAN (OPENAI · E0)';
const SIMULATED = 'SIMULATED IN WASM';
const BODY_COLORS = ['var(--live)', 'var(--pure)', 'var(--sorry)', 'var(--ax)', 'var(--neon)', 'var(--ink-0)'];

const CUTOFF_PRESETS = [
  ['0', '0 (near-singular)', ['Near-singular cutoff (browser floor 0.02)', SIMULATED, 'Uses numerical floor r_eff = 0.02 in the browser integrator so stepping stays finite while displaying sharp close-encounter acceleration.', 'Almost no core buffer: close passes kick bodies hard.']],
  ['0.12', 'r_min = 0.12', ['Softening cutoff r_min = 0.12', SIMULATED, 'Plummer softening V = -G m_i m_j / sqrt(r^2 + r_min^2) with r_min = 0.12; matches SoftenedNewtonianCompleteness.lean.', 'Small core cutoff: caps peak pair pull and prevents blow-up.']],
  ['0.35', 'r_min = 0.35', ['Softening cutoff r_min = 0.35', SIMULATED, 'Plummer softening with r_min = 0.35; globally Lipschitz vector field with a single global trajectory for every initial state.', 'Moderate cutoff: smooths slingshots into blow-up-free orbits.']],
  ['0.8', 'r_min = 0.80', ['Softening cutoff r_min = 0.80', SIMULATED, 'Large Plummer softening r_min = 0.80; weak peak pair acceleration <= G m_j / 0.64.', 'Wide cutoff: close kicks vanish almost completely.']],
];

const BODY_CHOICES = [2, 3, 4, 5, 6].map((n) => [
  String(n),
  `${n} bodies`,
  [`N = ${n} equal-mass bodies`, n >= 6 ? 'BLOW-UP REGIME' : n === 5 ? 'SUPERHYPERBOLIC REGIME' : 'ASYMPTOTIC REGIME',
    n <= 4 ? 'In 2D/3D idealized point-mass Newtonian gravity (OpenAI, restated), almost every start moves forever with finite asymptotic velocity q(t)/t.'
      : n === 5 ? 'At N = 5 (OpenAI, restated), almost every start still avoids finite-time blow-up, yet a positive-volume set grows faster than any linear speed (diam(q)/t -> inf).'
        : 'At N >= 6 (OpenAI, restated), a positive-volume set blows up to infinite diameter in finite time without colliding.',
    n <= 4 ? 'Up to 4 point masses settle into steady speeds almost always.'
      : n === 5 ? 'At 5 bodies, particles still survive forever almost always, but slingshots can push average speed without limit.'
        : 'At 6 bodies, idealized point gravity hits a cliff: a positive share of starts escape to infinity in finite time.'],
]);

const DEC_PRESETS = [4, 16, 64, 256, 1024].map((e) => [
  String(e),
  `e = ${e}`,
  [`Exponent e = ${e} (|x| ~ 2^${e})`, 'EXACT DECODER',
    `Evaluates padicValNat 2 (Nat.log 2 (Nat.log 2 floor(|x|))) at floor(log2 floor(|x|)) = ${e}.`,
    `Jump straight to a coordinate near 2^${e}.`],
]);

const KRAFT_PROGS = [
  [0, '0', 1, '1/2'],
  [1, '10', 2, '1/4'],
  [2, '110', 3, '1/8'],
  [3, '1110', 4, '1/16'],
  [4, '11110', 5, '1/32'],
  [5, '111110', 6, '1/64'],
];

const THEOREMS = [
  ['newtonian_sharp_escape_thresholds', 'OpenAI (restated): In 2D or 3D idealized Newtonian gravity with positive point masses (G = 1), 2..5 bodies exist globally for a.e. starts while N >= 6 blows up in finite time on a positive-volume set; mean velocity q(t)/t converges a.e. for 2..4 while N >= 5 has positive-volume superhyperbolic growth.', 'd = 2 or 3, positive masses, G = 1, idealized 1/r point masses', 'OpenAI Math Dec 31 theorem restated in PhysProof; Newtonian inverse-square pull is assumed, not derived.', 'In 2D or 3D idealized point-mass gravity, 4 bodies almost always settle, 5 almost always survive while some accelerate without bound, and 6 can reach infinity in finite time.'],
  ['semiclassical_newtonian_escape_limit & six_body_gravitational_entanglement_divergence', 'OpenAI (restated): For n >= 2 positive point masses in 2D/3D (G = 1) at any fixed positive time t > 0 and quantum launches whose Husimi distributions converge weakly to mu << vol as h -> 0+, the Husimi ball detection probability P(r, h) satisfies lim_{r->inf} lim_{h->0+} P(r, h) = classical survival of mu while lim_{h->0+} lim_{r->inf} P(r, h) = 1; assuming also vol << mu (so vol << mu << vol), these limits disagree iff n >= 6. For 6 equal-mass (1/6) bodies in 3D launched from a zero-entanglement pure product state with scaled standard Gaussian Husimi limit, reduced pure-state entanglement diverges uniformly across every nontrivial bipartition on every compact time interval avoiding 0 as h -> 0+.', 'G = 1, d in {2,3}, n >= 2, m_i > 0, t > 0, Husimi limit -> mu, mu << vol (diagram) & vol << mu (split); N = 6, 3D, m_i = 1/6, pure product launch with scaled standard Gaussian Husimi limit, compact J avoiding 0 (entanglement)', 'OpenAI Math Dec 31 theorems restated in PhysProof; mixed states and explicit divergence rates are not verified.', 'If 2D/3D idealized point masses start from quantum launches whose Husimi distributions approach a classical distribution giving zero weight to null sets and positive weight to every positive-volume region, then at any fixed t > 0 taking ħ -> 0+ before r -> inf disagrees with the reverse order iff there are 6 or more bodies; and for 6 equal 3D masses launched from a zero-entanglement pure product state with scaled standard Gaussian Husimi limit, pure-state entanglement diverges as ħ -> 0+ on any compact time interval avoiding 0.'],
  ['newtonian_gravity_gaussian_halting_probability & universal_prefix_halting_prob_uncomputable', 'OpenAI (restated) + PhysProof (own): For G = 1, n >= 6 equal-mass 1/n bodies in d in {2, 3} with i.i.d. standard Gaussian starts and the fixed v2(log2 log2 |x|) decoder on [0, 1], unit-time survival equals the halting probability Omega_U of a binary single-valued prefix-free R.E. prefix-universal machine; our theorem proves no algorithm with a computable error modulus can approximate Omega_U.', 'G = 1, n >= 6, d in {2, 3}, m_i = 1/n, i.i.d. standard Gaussian on [0, 1], fixed decoder; binary single-valued prefix-free R.E. universal machine', 'Combines OpenAI halting-probability realization with our own Chaitin halting-problem reduction via left-c.e. partial sums.', 'Assuming G = 1, equal masses 1/n, i.i.d. standard Gaussian starts on [0, 1], and the fixed coordinate decoder, idealized point gravity with 6 or more bodies in 2D or 3D encodes a universal halting chance that no computer program with a computable error bound can approximate.'],
  ['softened_newtonian_global_flow_and_conservation & newtonian_cutoff_cliff_sharp_threshold', 'PhysProof (own): If G > 0, m_i > 0, and r_min > 0 in flat R^d (assumed Plummer force, not derived), the N-body vector field is globally Lipschitz and every state admits a single global differentiable trajectory conserving softened energy and linear momentum, with survival probability = 1 under every probability measure. For G = 1 and m_i > 0, as r_min -> 0+ softened trajectories converge uniformly on each surviving [0,1] orbit; yet for n >= 2, G = 1, equal masses 1/n, and 2D/3D i.i.d. standard Gaussian starts on [0, 1], the r_min -> 0+ limit of softened survival remains computable 1 for all n >= 2, matching singular 1/r^2 survival for 2 <= n <= 5 while splitting discontinuously from the uncomputable singular 1/r^2 survival value in (0, 1) iff n >= 6.', '0 < G, 0 < r_min, m_i > 0 (Plummer completeness); G = 1, m_i > 0 on [0,1] (convergence); n >= 2, G = 1, m_i = 1/n, d in {2,3}, i.i.d. standard Gaussian on [0,1] (cliff)', 'Our own clean-room ODE and Gronwall convergence theorems; models a smooth Plummer softening cutoff scale, not full general relativity.', 'Replacing the point singularity with smooth Plummer softening eliminates finite-time blow-up for every body count; softened orbits match each surviving singular orbit closely as the cutoff shrinks, yet for n >= 2, G = 1, equal masses 1/n, and 2D/3D i.i.d. standard Gaussian starts on [0, 1], the cutoff-to-zero survival limit stays at 1 and splits from singular 1/r^2 survival iff there are 6 or more bodies.'],
  ['three_body_symplectic_return_approximation', 'OpenAI (restated): In 2D or 3D with negative energy (h < 0) and 3 monotone positive masses, a single iterate R^n of a Moser-regularized return map C^k-approximates finitely many prescribed symplectic embeddings on pairwise disjoint compact convex patches with disjoint images.', 'd in {2, 3}, h < 0, 3 monotone positive masses, finitely many pairwise disjoint compact convex patches & disjoint symplectic images, G = 1', 'OpenAI Math Dec 31 theorem restated in PhysProof; allows isolated regularized binary collisions and section scaling c > 0.', 'In 2D or 3D at negative energy, three monotone positive point masses can closely match finitely many chosen symplectic maps on disjoint compact convex phase-space patches with disjoint images.'],
];

const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '-');

export async function mountLabPanel(container, { onOpenSource, onVerifyProof } = {}) {
  kit.styles('lab_cliff');
  const w = await kit.core('lab_cliff');

  let nBodies = 6;
  let rMin = 0.0;
  let kickScale = 1.0;
  let semiN = 6;
  let semiR = 120.0;
  let semiH = 0.012;
  let decExp = 16;
  let kraftMask = 0b000111; // 0, 10, 110 -> 1/2 + 1/4 + 1/8 = 7/8
  let stampIters = 5;
  let stampKappa = 0.28;

  const root = el('div', 'lk-root cl-root');

  /* ---------------------------------------------------------------- 1. Plain intro & cliff overview */
  const intro = card('THE SIX-BODY CLIFF & GRAVITY DECODER');
  intro.append(
    el('p', 'lk-note', 'In idealized flat-space gravity where point masses can pass arbitrarily close, four bodies almost always settle into steady speeds, five almost always survive forever while some accelerate without bound, and six cross a sharp cliff: a positive share of starts escape to infinity in finite time without colliding. OpenAI formalized those thresholds in 2D and 3D and linked six-body survival to a universal halting probability; we proved on top of them that no computer program with a computable error bound can approximate that survival chance, and that smooth Plummer softening at any positive core size restores global motion and survival equal to one for every body count.'),
    el('p', 'lk-note', 'Newton’s inverse-square pull is put in by hand here, not derived from information, and no horizon or general relativity appears in any proof. Nothing on this page changes any link on the map from information to gravity. Only the orbit plots below are numerical simulations in WebAssembly; the limit heatmap, entanglement curve, and dashed target outlines are schematic drawings illustrating the theorems, and only the Lean statements in the table are proved.')
  );

  const paper = papers.paperAt('lab/cliff');
  if (paper) {
    const pbox = el('div', 'cl-paper-box');
    const ptext = el('div');
    ptext.append(el('strong', '', `Companion draft paper: ${paper.title}`), el('div', '', paper.why));
    const plinks = el('div', 'cl-paper-links');
    const aPdf = tip(el('a', '', 'Read PDF'), 'Companion draft paper (PDF)', 'PAPER · CC BY 4.0', `${paper.title}. ${paper.state}`, 'Open the 4-page typeset draft paper.');
    aPdf.href = paper.pdf;
    aPdf.target = '_blank';
    aPdf.rel = 'noopener';
    const aZip = tip(el('a', '', 'Source & LaTeX (.zip)'), 'Reproducible source archive', 'ARCHIVE · CC BY 4.0', 'Contains main.tex, paper.html, build_pdf.py, paper.pdf, and README.md.', 'Download the LaTeX and HTML sources to rebuild the PDF yourself.');
    aZip.href = paper.zip;
    plinks.append(aPdf, aZip);
    pbox.append(ptext, plinks);
    intro.append(pbox);
  }

  const phaseGrid = el('div', 'cl-phase-grid');
  const pBoxes = [
    ['N = 2, 3, 4 · ASYMPTOTIC', 'Almost every point-mass trajectory survives forever and settles to a finite mean velocity q(t)/t.'],
    ['N = 5 · SUPERHYPERBOLIC', 'Almost every trajectory still survives forever, yet a positive volume of starts grows faster than any linear speed (diam/t -> inf).'],
    ['N >= 6 · FINITE-TIME CLIFF', 'In singular 1/r^2 gravity, a positive volume of starts blows up in finite time, and for G = 1, equal masses 1/n, i.i.d. standard Gaussian starts on [0, 1], and the fixed decoder, unit-time survival encodes an uncomputable halting chance (smooth Plummer softening r_min > 0 restores classical survival = 1); in the singular quantum model (t > 0, Husimi limit -> mu, vol << mu << vol), the r -> inf and ħ -> 0+ limits split.'],
  ].map(([h, txt], idx) => {
    const b = el('div', `cl-phase-box${idx === 2 ? ' is-cliff' : ''}`);
    b.append(el('b', '', h), el('span', '', txt));
    phaseGrid.append(b);
    return b;
  });
  intro.append(phaseGrid);

  const expDetails = el('details', 'cl-experts');
  expDetails.append(
    el('summary', '', 'For experts: exact theorem hypotheses and authorship split'),
    el('p', '', 'Credit: OpenAI Math (Dec 31, 2026) proved the idealized Newtonian N-body escape thresholds, semiclassical limit split, 3D 6-body pure-state entanglement divergence, Gaussian halting realization, and 3-body Moser symplectic approximation; PhysProof restates them verbatim with standard axioms [propext, Classical.choice, Quot.sound]. Universal halting uncomputability, Plummer-softened global completeness (r_min > 0), and uniform r_min -> 0+ trajectory convergence with the sharp N <= 5 vs N >= 6 survival-limit cliff are our own theorems proved on top of them. Evidence grade E0; no Lean proof covers the Wasm code or the simulated trajectories.')
  );
  intro.append(expDetails);
  root.append(intro);

  /* ---------------------------------------------------------------- 2. Panel 1: 4 -> 5 -> 6 Phase Cliff + r_min Cutoff */
  const cliffCard = card('');
  const cHead = el('div', 'cl-head-row');
  cHead.append(el('h3', 'lk-title', '1 · PHASE CLIFF & CORE CUTOFF (r_min)'), el('span', 'cl-badge is-sim', SIMULATED));
  cliffCard.append(cHead);
  cliffCard.append(el('p', 'lk-note', 'Switch the number of bodies from two to six and turn on a smooth Plummer core buffer to see close encounters calm down. No preset here actually flies to infinity; when the buffer is tiny, close passes kick hard, and turning the Plummer cutoff on caps pairwise acceleration at G m_j / r_min^2 and guarantees blow-up-free global motion (at most linear speed growth), illustrating our global completeness theorem.'));

  const nChoice = choice('cliff-n', 'Body count', BODY_CHOICES, (v) => { nBodies = Number(v); updateNBody(); });
  const rChoice = choice('cliff-r', 'Cutoff scale r_min', CUTOFF_PRESETS, (v) => { rMin = Number(v); updateNBody(); });
  const kickWrap = el('label', 'cl-slider');
  const kickInput = tip(el('input'), 'Messenger kick multiplier', SIMULATED, 'Scales initial messenger velocity by 0.60x to 1.80x in the browser N-body presets (N >= 5).', 'Boost or calm the messenger body speed to watch slingshot growth.');
  kickInput.type = 'range'; kickInput.min = '0.6'; kickInput.max = '1.8'; kickInput.step = '0.05'; kickInput.value = String(kickScale);
  const kickVal = el('span', '', '1.00x');
  kickInput.addEventListener('input', () => { kickScale = Number(kickInput.value); put(kickVal, `${kickScale.toFixed(2)}x`); updateNBody(); });
  kickWrap.append(el('span', '', 'Messenger kick'), kickInput, kickVal);

  const ctrls1 = el('div', 'cl-controls');
  const r1a = el('div', 'cl-ctrl-row'); r1a.append(el('span', 'lk-label', 'BODY COUNT'), nChoice);
  const r1b = el('div', 'cl-ctrl-row'); r1b.append(el('span', 'lk-label', 'CORE CUTOFF r_min'), rChoice);
  const r1c = el('div', 'cl-ctrl-row'); r1c.append(el('span', 'lk-label', 'SLINGSHOT KICK'), kickWrap);
  ctrls1.append(r1a, r1b, r1c);
  cliffCard.append(ctrls1);

  const orbSvg = svg('svg', { id: 'cl-orb', class: 'cl-svg', viewBox: '0 0 380 264', role: 'img', 'aria-label': 'Simulated N-body trajectories in WebAssembly' });
  const diagSvg = svg('svg', { id: 'cl-diag', class: 'cl-svg', viewBox: '0 0 380 264', role: 'img', 'aria-label': 'Diameter and diameter-over-time growth curves' });
  const cBox = el('div', 'cl-canvas-box');
  cBox.append(orbSvg, diagSvg);
  cliffCard.append(cBox);

  const nFacts = kit.facts('cliff-nbody', [
    ['diam', 'Max diameter', SIMULATED, 'Maximum pairwise distance max_{i,j} |q_i(t) - q_j(t)| over the simulated interval.', 'Widest span reached by the bodies during this run.'],
    ['speed', 'Peak speed', SIMULATED, 'Maximum body speed max_i |v_i(t)| in this symplectic Wasm run.', 'Fastest speed reached by any particle.'],
    ['derr', 'Energy drift', SIMULATED, 'Relative Hamiltonian error max |H(t) - H(0)| / |H(0)| under 4th-order Yoshida integration.', 'How accurately the browser integrator conserved total energy.'],
  ]);
  cliffCard.append(nFacts.box);
  root.append(cliffCard);

  /* ---------------------------------------------------------------- 3. Panel 2: Semiclassical Limit Square */
  const semiCard = card('');
  const sHead = el('div', 'cl-head-row');
  sHead.append(el('h3', 'lk-title', '2 · NON-COMMUTING QUANTUM LIMITS (r vs ħ)'), el('span', 'cl-badge is-sim', 'SCHEMATIC · VALUES INVENTED TO SHOW THE SHAPE'));
  semiCard.append(sHead);
  semiCard.append(el('p', 'lk-note', 'In point-mass gravity, whether you shrink the quantum scale first or move the detector away first changes the answer once there are six or more bodies. Specifically, OpenAI proved that for N >= 2 positive point masses in 2D or 3D (G = 1) at any fixed positive time t > 0, with quantum launches whose Husimi distributions converge weakly to mu << vol as ħ -> 0+, sending ħ to zero before moving the Husimi ball detector radius r to infinity gives classical survival of mu, whereas sending r to infinity first always gives 1; assuming also vol << mu (so vol << mu << vol), the two answers split if and only if N >= 6. The heatmap values below (0.72, 0.64, 0.58) are invented to show the shape, since the true survival probability is uncomputable; the schematic entanglement curve is drawn only for six bodies, where divergence is proved.'));

  const semiNChoice = choice('cliff-sn', 'Quantum body count', [2, 4, 5, 6, 7, 8].map((n) => [
    String(n), `N = ${n}`, [`N = ${n} bodies`, PROVED_OAI, n >= 6 ? 'For 2D/3D positive point masses (G = 1, t > 0, Husimi limit -> mu, vol << mu << vol), limits disagree (survival < 1).' : 'For 2D/3D positive point masses (G = 1, t > 0, Husimi limit -> mu, vol << mu << vol), limits commute (survival = 1).', n >= 6 ? 'Under those hypotheses, six or more bodies split the two limits.' : 'Under those hypotheses, up to five bodies keep both limits equal to 1.'],
  ]), (v) => { semiN = Number(v); updateSemi(); });

  const rSlider = tip(el('input'), 'Detector radius r', 'ILLUSTRATIVE MODEL IN WASM', 'Probes P_toy(r, hbar) across r in [1, 10^4] on a log scale.', 'Move the detector shell further away from the origin.');
  rSlider.type = 'range'; rSlider.min = '0'; rSlider.max = '4'; rSlider.step = '0.05'; rSlider.value = '2.08';
  const rRead = el('span', '', '120');
  rSlider.addEventListener('input', () => { semiR = 10 ** Number(rSlider.value); put(rRead, semiR >= 100 ? semiR.toFixed(0) : semiR.toFixed(1)); updateSemi(); });
  const hSlider = tip(el('input'), 'Quantum scale hbar', 'ILLUSTRATIVE MODEL IN WASM', 'Probes P_toy(r, hbar) and cut entropy S(hbar) across hbar in [10^-3.5, 1].', 'Shrink the quantum scale toward the classical limit.');
  hSlider.type = 'range'; hSlider.min = '-3.5'; hSlider.max = '0'; hSlider.step = '0.05'; hSlider.value = '-1.92';
  const hRead = el('span', '', '0.012');
  hSlider.addEventListener('input', () => { semiH = 10 ** Number(hSlider.value); put(hRead, semiH < 0.01 ? semiH.toExponential(1) : semiH.toFixed(3)); updateSemi(); });

  const ctrls2 = el('div', 'cl-controls');
  const r2a = el('div', 'cl-ctrl-row'); r2a.append(el('span', 'lk-label', 'BODY COUNT'), semiNChoice);
  const r2b = el('div', 'cl-ctrl-row');
  const lR = el('label', 'cl-slider'); lR.append(el('span', '', 'Radius r'), rSlider, rRead);
  const lH = el('label', 'cl-slider'); lH.append(el('span', '', 'Scale ħ'), hSlider, hRead);
  r2b.append(el('span', 'lk-label', 'PROBE POINT'), lR, lH);
  ctrls2.append(r2a, r2b);
  semiCard.append(ctrls2);

  const heatSvg = svg('svg', { id: 'cl-heat', class: 'cl-svg cl-svg-sm', viewBox: '0 0 380 236', role: 'img', 'aria-label': 'Illustrative (r, hbar) detection probability grid' });
  const entSvg = svg('svg', { id: 'cl-ent', class: 'cl-svg cl-svg-sm', viewBox: '0 0 380 236', role: 'img', 'aria-label': 'Illustrative cut entanglement entropy versus hbar' });
  const sBox = el('div', 'cl-canvas-box');
  sBox.append(heatSvg, entSvg);
  semiCard.append(sBox);

  const sFacts = kit.facts('cliff-semi', [
    ['h0', 'ħ -> 0⁺ then r -> ∞', PROVED_OAI, 'For N >= 2 positive point masses in 2D/3D (G = 1) at t > 0 with Husimi limit -> mu (mu << vol for diagram; vol << mu << vol for split), equals classical survival p_surv (1 for 2 <= N <= 5, strictly < 1 for N >= 6).', 'Classical limit first: loses the share of starts that blow up by time t.'],
    ['rinf', 'r -> ∞ then ħ -> 0⁺', PROVED_OAI, 'Always equals 1 for every n >= 2 because each unitary evolution preserves total L^2 norm.', 'Big detector first: quantum probability stays 100%.'],
    ['gap', 'Limit gap', PROVED_OAI, 'For N >= 2 positive point masses in 2D/3D (G = 1) at any fixed positive time t > 0 with Husimi limit -> mu (vol << mu << vol), nonzero (1 - p_surv > 0) if and only if N >= 6.', 'Gap between the two orders of limits at t > 0.'],
  ]);
  semiCard.append(sFacts.box);
  root.append(semiCard);

  /* ---------------------------------------------------------------- 4. Panel 3: Live Coordinate Decoder & Kraft Budget */
  const decCard = card('');
  const dHead = el('div', 'cl-head-row');
  dHead.append(el('h3', 'lk-title', '3 · COORDINATE TAPE DECODER & PREFIX BUDGET'), el('span', 'cl-badge is-sim', 'SIMULATED IN WASM · EXACT FORMULA'));
  decCard.append(dHead);
  decCard.append(el('p', 'lk-note', 'A simple rule turns how far a single body travels into a whole number, and a small table of binary codes shows why knowing a universal halting chance would solve the halting problem. In OpenAI’s halting-probability theorem, an integer output w is read from one particle coordinate x at t = 1 via two base-2 logarithms and the count of trailing binary zeros: w = v₂(⌊log₂ ⌊log₂ ⌊|x|⌋⌋⌋). Move the coordinate exponent below to check that exact formula, and toggle programs in the prefix-free table to see how our proof turns any guaranteed approximation of Omega into a halting decision procedure.'));

  const decSlider = tip(el('input'), 'Coordinate exponent e', 'EXACT INTEGER FORMULA IN WASM', 'Sets e = floor(log2 floor(|x|)) in [1, 1024] and evaluates exact w = padicValNat 2 (Nat.log 2 e).', 'Slide the size of the particle coordinate x = 2^e to read its decoded output symbol.');
  decSlider.type = 'range'; decSlider.min = '1'; decSlider.max = '1024'; decSlider.step = '1'; decSlider.value = String(decExp);
  const decVal = el('span', '', `2^${decExp}`);
  decSlider.addEventListener('input', () => { decExp = Number(decSlider.value); put(decVal, `2^${decExp}`); updateDecoder(); });
  const decPresetChoice = choice('cliff-decp', 'Decoder exponent presets', DEC_PRESETS, (v) => {
    decExp = Number(v); decSlider.value = String(decExp); put(decVal, `2^${decExp}`); updateDecoder();
  });

  const ctrls3 = el('div', 'cl-controls');
  const r3a = el('div', 'cl-ctrl-row');
  const decLab = el('label', 'cl-slider'); decLab.append(el('span', '', '|x| ≈ 2^e'), decSlider, decVal);
  r3a.append(el('span', 'lk-label', 'COORDINATE |x|'), decLab, decPresetChoice);
  ctrls3.append(r3a);
  decCard.append(ctrls3);

  const tape = el('div', 'cl-tape');
  const tVals = {};
  for (const [k, lbl] of [['e', 'e = floor(log2 |x|)'], ['k', 'k = floor(log2 e)'], ['w', 'output w = v2(k)'], ['band', 'dyadic band for e']]) {
    const s = el('div', 'cl-tape-step');
    const st = el('strong', '', '-');
    st.id = `cl-dec-${k}`;
    tVals[k] = st;
    s.append(el('span', '', lbl), st);
    tape.append(s);
  }
  decCard.append(tape);

  const kraftSvg = svg('svg', { id: 'cl-kraft-svg', class: 'cl-kraft-svg', viewBox: '0 0 360 18', role: 'img', 'aria-label': 'Prefix-free binary Kraft budget bar' });
  const progRow = el('div', 'cl-prog-list');
  const progBtns = KRAFT_PROGS.map(([bitIdx, code, len, frac]) => {
    const b = button(`${code} (${frac})`, () => {
      kraftMask ^= (1 << bitIdx);
      updateDecoder();
    }, [`Program ${code}`, 'PREFIX-FREE CODE', `Length ${len} bits, Kraft weight 2^-${len} = ${frac}. No program in {0, 10, 110, ...} is a prefix of another.`, `Toggle whether program ${code} halts.`], `cliff-kp-${bitIdx}`);
    progRow.append(b);
    return b;
  });
  const kraftRead = el('p', 'lk-note', '');
  kraftRead.id = 'cl-kraft-read';
  decCard.append(el('div', 'lk-label', 'PREFIX-FREE KRAFT BUDGET (TOGGLE HALTING PROGRAMS)'), progRow, kraftSvg, kraftRead);
  root.append(decCard);

  /* ---------------------------------------------------------------- 5. Panel 4: Three-Body Symplectic Return Stamp */
  const stampCard = card('');
  const stHead = el('div', 'cl-head-row');
  stHead.append(el('h3', 'lk-title', '4 · THREE-BODY SYMPLECTIC RETURN STAMP'), el('span', 'cl-badge is-sim', '2D TWIST MAP + DRAWN-IN TARGET GUIDE'));
  stampCard.append(stHead);
  stampCard.append(el('p', 'lk-note', 'Three point masses can bend separate patches of starting states into chosen shapes while keeping their phase-space area exact. OpenAI’s three-body return theorem proves that in 2D or 3D with negative energy (h < 0) and 3 monotone positive masses, a single iterate R^n of a regularized three-body Poincaré return map can C^k-approximate finitely many prescribed symplectic embeddings on pairwise disjoint compact convex patches with disjoint images. Here an exact area-preserving (det J = 1) 2D symplectic twist map in WebAssembly moves three disjoint patches while preserving area; the dashed outlines are drawn-in visual guides (offset 0.045 / (n + 1)), not a measured error.'));

  const itSlider = tip(el('input'), 'Return iterate n', SIMULATED, 'Applies n iterates of the area-preserving twist map R^n to all three disjoint patches simultaneously.', 'Choose how many times to apply the return map.');
  itSlider.type = 'range'; itSlider.min = '1'; itSlider.max = '12'; itSlider.step = '1'; itSlider.value = String(stampIters);
  const itVal = el('span', '', String(stampIters));
  itSlider.addEventListener('input', () => { stampIters = Number(itSlider.value); put(itVal, String(stampIters)); updateStamp(); });
  const kapSlider = tip(el('input'), 'Symplectic twist kappa', SIMULATED, 'Nonlinear kick strength kappa in [0.08, 0.60] preserving det J = 1 exactly.', 'Adjust how strongly the map bends and shears the patches.');
  kapSlider.type = 'range'; kapSlider.min = '0.08'; kapSlider.max = '0.60'; kapSlider.step = '0.02'; kapSlider.value = String(stampKappa);
  const kapVal = el('span', '', stampKappa.toFixed(2));
  kapSlider.addEventListener('input', () => { stampKappa = Number(kapSlider.value); put(kapVal, stampKappa.toFixed(2)); updateStamp(); });

  const ctrls4 = el('div', 'cl-controls');
  const r4 = el('div', 'cl-ctrl-row');
  const lIt = el('label', 'cl-slider'); lIt.append(el('span', '', 'Return iterate n'), itSlider, itVal);
  const lKap = el('label', 'cl-slider'); lKap.append(el('span', '', 'Twist kappa'), kapSlider, kapVal);
  r4.append(el('span', 'lk-label', 'STAMP PARAMETERS'), lIt, lKap);
  ctrls4.append(r4);
  stampCard.append(ctrls4);

  const stampSvg = svg('svg', { id: 'cl-stamp', class: 'cl-svg cl-svg-sm', viewBox: '0 0 760 236', role: 'img', 'aria-label': 'Area-preserving symplectic patch images versus targets' });
  stampCard.append(stampSvg);
  const stFacts = kit.facts('cliff-stamp', [
    ['area', 'Patch 1 area', SIMULATED, 'Shoelace polygon area of source patch B_1 vs image R^n(B_1) under the exact det J = 1 2D twist map.', 'Source area equals image area.'],
    ['err', 'Max area error', SIMULATED, 'Measured relative shoelace area error max_p |A_img - A_src| / A_src across all three patches (the dashed guide curve is drawn in and not measured).', 'Measured numerical area-preservation error across all three patches.'],
    ['iter', 'Wasm iterate n', SIMULATED, 'Slider iterate n applied in this 2D Wasm twist map, with pairwise bounding-box disjointness checked on the three image patches. Separately, OpenAI’s 3-body return theorem proves there exists one positive integer n working simultaneously for finitely many disjoint convex patches.', 'Number of twist-map steps applied and whether the three output patches stay separated.'],
  ]);
  stampCard.append(stFacts.box);
  root.append(stampCard);

  /* ---------------------------------------------------------------- 6. Theorems, Limits & Sources */
  const srcLinks = kit.sources([['SoftenedNewtonianCompleteness', 'PhysProof.Physics.Gravity.SoftenedNewtonianCompleteness', 'Our own clean-room ODE theorem: if G > 0, m_i > 0, r_min > 0 (assumed Plummer force), the N-body vector field is globally Lipschitz and every state has a single global differentiable trajectory conserving softened energy and linear momentum, with unit-time survival = 1.', 'Our theorem showing smooth Plummer softening stops blow-up.'], ['NewtonianSurvivalUncomputabilityBridge', 'PhysProof.Foundations.AlgorithmicInfo.NewtonianSurvivalUncomputabilityBridge', 'Our own bridge: uniform r_min -> 0+ convergence on each surviving [0,1] orbit (G = 1, m_i > 0) and sharp 2 <= n <= 5 vs n >= 6 survival-limit discontinuity on [0, 1] for G = 1, m_i = 1/n, d in {2,3}, i.i.d. standard Gaussian starts.', 'Our theorem proving the sharp 5-vs-6 cutoff cliff.'], ['UniversalHaltingUncomputability', 'PhysProof.Foundations.AlgorithmicInfo.UniversalHaltingUncomputability', 'Our own Chaitin halting-problem reduction via left-c.e. partial sums: no algorithm with a computable error modulus can approximate the halting probability of a binary single-valued prefix-free R.E. universal machine.', 'Our theorem showing universal halting chances are uncomputable.'], ['DiscreteCurvatureReggeBridge', 'PhysProof.Foundations.Pregeometry.DiscreteCurvatureReggeBridge', 'Our own pregeometry bridge from OpenAI (2026) finite-orbit theorem: assuming global 2D (10,5) dart laws, orbit-local no_loops and simple_edges, and valid Euclidean EdgeLengths, proves chi >= 1 and total Regge deficit >= 2 pi.', 'Our bridge linking positive discrete curvature to total Regge angle deficit.'], ['DiscreteCurvatureOrbitBridge', 'PhysProof.Foundations.Pregeometry.DiscreteCurvatureOrbitBridge', 'Restates OpenAI (2026) positive-curvature finite-orbit theorem (3,670-decl browser-verifiable closure).', 'OpenAI discrete curvature finite-orbit theorem.']], [['OpenAI Math Dec 31, 2026 (history)', 'https://github.com/openai/math/blob/main/history.md#december-31-2026', 'Upstream OpenAI Math repository announcement for NewtonianGravity, DiscreteCurvature, and KraftBook.', 'Original OpenAI Math Dec 31, 2026 release notes.'], ['Companion Draft Paper (PDF)', '/papers/gravity-halting.pdf', 'How a Softened Core Tames Uncomputable Gravity (CC-BY-4.0 draft, not peer reviewed).', 'Download the 4-page companion draft paper.']], onOpenSource);

  const proofCard = kit.proved('OpenAI formalized the 4 -> 5 -> 6 Newtonian point-mass thresholds, semiclassical limit split, pure-state entanglement divergence, Gaussian halting realization, and 3-body Moser return stamp (restated verbatim in PhysProof). We proved on top of them that binary single-valued prefix-free universal halting probabilities admit no computable rational approximation with a computable modulus, that smooth Plummer softening at any r_min > 0 (for G > 0, m_i > 0) restores global completeness and unit survival for all N >= 2, and that under G = 1, m_i = 1/n, d in {2,3}, and i.i.d. standard Gaussian starts on [0, 1], the r_min -> 0+ limit of softened survival remains computable 1 for all N >= 2 while splitting discontinuously from the uncomputable singular 1/r^2 survival value in (0, 1) iff N >= 6. Evidence grade E0.', THEOREMS, srcLinks);
  if (onVerifyProof) {
    const vRow = row(button('VERIFY DISCRETE CURVATURE PROOF IN BROWSER', () => onVerifyProof('discrete_curvature_orbit'), [
      'Independent browser kernel verification', 'NANODA_LIB WASM',
      'Runs nanoda_lib 0.4.33 in a Web Worker over /proof-discrete_curvature_orbit.ndjson.gz (3,670 decls).',
      'Check OpenAI positive-curvature finite-orbit proof right inside your browser.',
    ], 'cliff-verify-dc'));
    proofCard.append(vRow);
  }
  const limitsCard = kit.list('WHAT THIS PAGE DOES NOT COVER', 'is-numerical', [
    'Newton’s inverse-square pull is assumed as the starting force law, not derived from information; nothing here changes any link on the Information -> Gravity map (#lab/chain).',
    'No Lean proof covers the Wasm code or the simulated trajectories, heatmaps, and symplectic patch images on this page (lab_cliff.wasm).',
    'Full general-relativistic 6-body horizon formation and Bekenstein-Hawking black-hole dynamics are not formalized in Lean; SoftenedNewtonianCompleteness models smooth Plummer softening at r_min > 0.',
    'OpenAI’s Dec 31 theorems are credited by name and restated in PhysProof; the halting theorem fixes a single v2(log2 log2 |x|) decoder and allows the universal machine U to depend on the chosen coordinate.',
  ]);
  root.append(proofCard, limitsCard);

  /* ---------------------------------------------------------------- Renderers */
  function updateNBody() {
    nChoice.show(String(nBodies));
    rChoice.show(String(rMin));
    pBoxes[0].classList.toggle('is-now', nBodies <= 4);
    pBoxes[1].classList.toggle('is-now', nBodies === 5);
    pBoxes[2].classList.toggle('is-now', nBodies >= 6);

    const count = w.cliff_run_nbody(nBodies, rMin, kickScale);
    const maxDiam = w.cliff_nbody_summary(2);
    const maxV = w.cliff_nbody_summary(4);
    const relErr = w.cliff_nbody_summary(6);
    put(nFacts.values.diam, fmt(maxDiam, 2));
    put(nFacts.values.speed, fmt(maxV, 2));
    put(nFacts.values.derr, relErr < 1e-4 ? relErr.toExponential(1) : fmt(relErr, 4));

    // Read trajectories
    let maxCoord = 1.6;
    const xs = Array.from({ length: nBodies }, () => []);
    const ys = Array.from({ length: nBodies }, () => []);
    const ts = [];
    const diams = [];
    const rates = [];
    for (let s = 0; s < count; s++) {
      ts.push(w.cliff_diag_t(s));
      diams.push(w.cliff_diag_diam(s));
      rates.push(w.cliff_diag_diam_t(s));
      for (let b = 0; b < nBodies; b++) {
        const bx = w.cliff_traj_x(s, b);
        const by = w.cliff_traj_y(s, b);
        xs[b].push(bx);
        ys[b].push(by);
        maxCoord = Math.max(maxCoord, Math.abs(bx), Math.abs(by));
      }
    }
    const viewLim = Math.min(Math.max(maxCoord * 1.12, 1.8), 18.0);
    const sx = (v) => 190 + (v / viewLim) * 145;
    const sy = (v) => 136 - (v / viewLim) * 102;

    orbSvg.textContent = '';
    orbSvg.append(
      svg('line', { class: 'cl-grid', x1: 24, y1: 136, x2: 356, y2: 136 }),
      svg('line', { class: 'cl-grid', x1: 190, y1: 26, x2: 190, y2: 246 }),
      svg('text', { class: 'cl-lbl', x: 12, y: 18 }, `2D orbits · N = ${nBodies} · r_min = ${rMin === 0 ? '0 (floor 0.02)' : rMin.toFixed(2)}`)
    );
    for (let b = 0; b < nBodies; b++) {
      const pts = xs[b].map((xv, s) => `${s === 0 ? 'M' : 'L'}${sx(xv).toFixed(1)},${sy(ys[b][s]).toFixed(1)}`).join(' ');
      orbSvg.append(svg('path', { class: 'cl-trail', d: pts, stroke: BODY_COLORS[b % BODY_COLORS.length] }));
      const lx = sx(xs[b][count - 1]);
      const ly = sy(ys[b][count - 1]);
      orbSvg.append(svg('circle', { cx: lx.toFixed(1), cy: ly.toFixed(1), r: '3.6', fill: BODY_COLORS[b % BODY_COLORS.length] }));
    }

    // Also compute softened comparison curve (r_min = 0.35) when rMin == 0
    const softDiams = [];
    if (rMin === 0) {
      w.cliff_run_nbody(nBodies, 0.35, kickScale);
      for (let s = 0; s < count; s++) softDiams.push(w.cliff_diag_diam(s));
      // Restore active buffer
      w.cliff_run_nbody(nBodies, rMin, kickScale);
    }

    const tEnd = ts[count - 1] || 1;
    const yMax = Math.max(2.0, ...diams, ...rates, ...softDiams) * 1.1;
    const gx = (tv) => 42 + (tv / tEnd) * 320;
    const gy = (vv) => 228 - (vv / yMax) * 184;

    diagSvg.textContent = '';
    diagSvg.append(
      svg('line', { class: 'cl-axis', x1: 42, y1: 228, x2: 364, y2: 228 }),
      svg('line', { class: 'cl-axis', x1: 42, y1: 38, x2: 42, y2: 228 }),
      svg('text', { class: 'cl-lbl', x: 12, y: 18 }, 'Diameter diam(q(t)) & rate diam(q(t))/t'),
      svg('text', { class: 'cl-lbl', x: 320, y: 248 }, `t = ${tEnd.toFixed(1)}`),
      svg('text', { class: 'cl-lbl', x: 6, y: 46 }, yMax.toFixed(1)),
      svg('text', { class: 'cl-lbl', x: 24, y: 230 }, '0')
    );
    const dPath = ts.map((tv, i) => `${i === 0 ? 'M' : 'L'}${gx(tv).toFixed(1)},${gy(diams[i]).toFixed(1)}`).join(' ');
    const rPath = ts.map((tv, i) => `${i === 0 ? 'M' : 'L'}${gx(tv).toFixed(1)},${gy(rates[i]).toFixed(1)}`).join(' ');
    diagSvg.append(svg('path', { class: 'cl-curve is-diam', d: dPath }), svg('path', { class: 'cl-curve is-rate', d: rPath }));
    if (softDiams.length === count) {
      const sPath = ts.map((tv, i) => `${i === 0 ? 'M' : 'L'}${gx(tv).toFixed(1)},${gy(softDiams[i]).toFixed(1)}`).join(' ');
      diagSvg.append(svg('path', { class: 'cl-curve is-soft', d: sPath }));
      diagSvg.append(svg('text', { class: 'cl-note-ok', x: 192, y: 34 }, 'dashed: r_min = 0.35 cutoff'));
    }
    diagSvg.append(
      svg('text', { class: 'cl-lbl', x: 50, y: 34 }, 'blue: diam(q) · amber: diam(q)/t')
    );
  }

  function updateSemi() {
    semiNChoice.show(String(semiN));
    const dim = w.cliff_eval_semiclassical(semiN, semiR, semiH);
    const pSurv = w.cliff_semi_summary(0);
    const pNow = w.cliff_semi_summary(1);
    const gap = w.cliff_semi_summary(4);
    const entNow = w.cliff_semi_summary(5);

    put(sFacts.values.h0, semiN < 6 ? '1 (commutes)' : '< 1 (splits, p_surv < 1)');
    put(sFacts.values.rinf, '1 (always)');
    put(sFacts.values.gap, semiN < 6 ? '0 (N <= 5)' : '> 0 (N >= 6, splits)');

    heatSvg.textContent = '';
    const ox = 46, oy = 24, gw = 304, gh = 172;
    const cw = gw / dim, ch = gh / dim;
    for (let iy = 0; iy < dim; iy++) {
      for (let ix = 0; ix < dim; ix++) {
        const pv = w.cliff_semi_grid(iy, ix);
        const alpha = (0.14 + 0.84 * pv).toFixed(2);
        const fill = pv > 0.92 ? 'var(--pure)' : pv > 0.70 ? 'var(--live)' : 'var(--ax)';
        heatSvg.append(svg('rect', {
          x: (ox + ix * cw).toFixed(1),
          y: (oy + (dim - 1 - iy) * ch).toFixed(1),
          width: (cw + 0.4).toFixed(1),
          height: (ch + 0.4).toFixed(1),
          fill,
          'fill-opacity': alpha,
        }));
      }
    }
    const px = ox + (Math.log10(semiR) / 4.0) * gw;
    const py = oy + (1.0 - (Math.log10(semiH) + 3.5) / 3.5) * gh;
    heatSvg.append(
      svg('rect', { x: ox, y: oy, width: gw, height: gh, fill: 'none', stroke: 'var(--rule-bright)' }),
      svg('circle', { cx: px.toFixed(1), cy: py.toFixed(1), r: '4.5', fill: 'none', stroke: 'var(--ink-0)', 'stroke-width': '1.6' }),
      svg('text', { class: 'cl-lbl', x: ox, y: 15 }, `Values invented to show shape · N = ${semiN} (${pNow.toFixed(2)})`),
      svg('text', { class: 'cl-lbl', x: ox, y: 214 }, 'r = 1'),
      svg('text', { class: 'cl-lbl', x: 300, y: 214 }, 'r = 10⁴ ->'),
      svg('text', { class: 'cl-lbl', x: 6, y: 34 }, 'ħ=1'),
      svg('text', { class: 'cl-lbl', x: 4, y: 196 }, 'ħ->0')
    );

    entSvg.textContent = '';
    entSvg.append(
      svg('line', { class: 'cl-axis', x1: 44, y1: 198, x2: 360, y2: 198 }),
      svg('line', { class: 'cl-axis', x1: 44, y1: 28, x2: 44, y2: 198 }),
      svg('text', { class: 'cl-lbl', x: 44, y: 216 }, 'ħ = 1'),
      svg('text', { class: 'cl-lbl', x: 288, y: 216 }, 'ħ -> 0⁺ ->')
    );
    if (semiN === 6) {
      const ents = [];
      for (let iy = 0; iy < dim; iy++) ents.push(w.cliff_semi_ent(iy));
      const emax = Math.max(2.0, ...ents) * 1.15;
      entSvg.append(
        svg('text', { class: 'cl-lbl', x: 44, y: 16 }, 'Schematic N = 6 growth (values invented; 3D divergence proved)')
      );
      const ePath = ents.map((ev, iy) => {
        const xPos = 44 + ((dim - 1 - iy) / (dim - 1)) * 316;
        const yPos = 198 - (ev / emax) * 164;
        return `${iy === 0 ? 'M' : 'L'}${xPos.toFixed(1)},${yPos.toFixed(1)}`;
      }).join(' ');
      entSvg.append(svg('path', { class: 'cl-curve is-ent', d: ePath }));
    } else {
      entSvg.append(
        svg('text', { class: 'cl-lbl', x: 44, y: 16 }, `Entanglement curve not drawn for N = ${semiN}`),
        svg('text', { class: 'cl-lbl', x: 64, y: 108 }, semiN < 6 ? 'No theorem claims bounded entanglement for N <= 5.' : 'OpenAI proves 3D entanglement divergence for N = 6.'),
        svg('text', { class: 'cl-lbl', x: 64, y: 126 }, 'Switch to N = 6 to view the schematic growth curve.')
      );
    }
  }

  function updateDecoder() {
    const wOut = w.cliff_decode_exp(decExp);
    const eVal = w.cliff_dec_out(0);
    const kVal = w.cliff_dec_out(1);
    const bLo = w.cliff_dec_out(3);
    const bHi = w.cliff_dec_out(4);
    decPresetChoice.show(String(decExp));
    put(tVals.e, String(eVal));
    put(tVals.k, String(kVal));
    put(tVals.w, String(wOut));
    put(tVals.band, `[${bLo}, ${bHi})`);

    const omega = w.cliff_eval_kraft(kraftMask);
    const rem = w.cliff_kraft_out(1);
    kraftSvg.textContent = '';
    let xCursor = 0;
    KRAFT_PROGS.forEach(([bitIdx, , len], idx) => {
      const active = (kraftMask & (1 << bitIdx)) !== 0;
      kit.press(progBtns[idx], active);
      if (active) {
        const segW = 360 / (2 ** len);
        kraftSvg.append(svg('rect', {
          x: xCursor.toFixed(1),
          y: '1',
          width: Math.max(1, segW - 1).toFixed(1),
          height: '16',
          fill: BODY_COLORS[idx % BODY_COLORS.length],
        }));
        xCursor += segW;
      }
    });
    put(kraftRead, `Prefix-free halting sum Omega_toy = ${omega.toFixed(6)} (remaining headroom ${rem.toFixed(6)} <= 1). For a binary single-valued prefix-free R.E. universal machine U, approximating Omega_U within 2^-(L+2) via a computable error modulus yields a computable rational upper bound u = a/d + 2^-(L+2) < Omega_U + 2^-L, so waiting until partial sums pass u - 2^-L would decide halting for every length-L program, contradicting Turing’s halting theorem.`);
  }

  function updateStamp() {
    w.cliff_eval_stamp(stampIters, stampKappa);
    const aSrc = w.cliff_stamp_summary(0);
    const aImg = w.cliff_stamp_summary(1);
    const areaErr = w.cliff_stamp_summary(2);
    const disj = w.cliff_stamp_summary(4) > 0.5;
    put(stFacts.values.area, `${aSrc.toFixed(4)} -> ${aImg.toFixed(4)}`);
    put(stFacts.values.err, areaErr < 1e-4 ? areaErr.toExponential(1) : areaErr.toFixed(4));
    put(stFacts.values.iter, `n = ${stampIters} · ${disj ? 'disjoint' : 'overlap'}`);

    stampSvg.textContent = '';
    const mapLeft = (qx, py) => [190 + qx * 110, 122 - py * 84];
    const mapRight = (qx, py) => [565 + qx * 86, 122 - py * 70];
    stampSvg.append(
      svg('line', { class: 'cl-axis', x1: 380, y1: 16, x2: 380, y2: 222 }),
      svg('text', { class: 'cl-lbl', x: 16, y: 18 }, 'Disjoint source patches B_1, B_2, B_3'),
      svg('text', { class: 'cl-lbl', x: 396, y: 18 }, `R^${stampIters}(B_i) (solid) · drawn-in guide (dashed, not measured)`)
    );
    for (let p = 0; p < 3; p++) {
      let dSrc = '', dImg = '', dTgt = '';
      for (let k = 0; k < 24; k++) {
        const [sx, sy] = mapLeft(w.cliff_stamp_src_x(p, k), w.cliff_stamp_src_y(p, k));
        const [ix, iy] = mapRight(w.cliff_stamp_img_x(p, k), w.cliff_stamp_img_y(p, k));
        const [tx, ty] = mapRight(w.cliff_stamp_tgt_x(p, k), w.cliff_stamp_tgt_y(p, k));
        dSrc += `${k === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)} `;
        dImg += `${k === 0 ? 'M' : 'L'}${ix.toFixed(1)},${iy.toFixed(1)} `;
        dTgt += `${k === 0 ? 'M' : 'L'}${tx.toFixed(1)},${ty.toFixed(1)} `;
      }
      stampSvg.append(
        svg('path', { class: 'cl-patch-src', d: `${dSrc}Z` }),
        svg('path', { class: 'cl-patch-img', d: `${dImg}Z`, stroke: BODY_COLORS[p] }),
        svg('path', { class: 'cl-patch-tgt', d: `${dTgt}Z` })
      );
    }
  }

  updateNBody();
  updateSemi();
  updateDecoder();
  updateStamp();
  container.replaceChildren(root);
  return { destroy() {} };
}
