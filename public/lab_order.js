// #lab/order: "Beat the order": classical 3-player binary game separating fixed turn order (5/8),
// adaptive turn order (3/4), and the consistent non-causal process circleRule (8/8), with 2-player collapse.
// All strategy evaluation, seeded Monte Carlo rounds, and exhaustive counts run in lab_order.wasm.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const { el, svg, tip, put, set, button, card, row, choice } = kit;

const GAME_MOD = 'PhysProof.Foundations.Pregeometry.CausalOrderGame';
const LIMITS_MOD = 'PhysProof.Foundations.Pregeometry.CausalOrderFromBitsLimits';
const COUNTED = 'COUNTED IN WASM';
const SIMULATED = 'SIMULATED IN WASM';
const PROVED = 'PROVED IN LEAN';
const NO_DEVICE = 'Nobody knows a device that does this.';
const DEFAULT_SEED = 1;
const REPLAY_MS = 1600;

const bit = (v, i) => (v >> i) & 1;
const pct = (num, den) => `${((100 * num) / den).toFixed(1)}%`;
const bits3 = (v) => `${bit(v, 0)}${bit(v, 1)}${bit(v, 2)}`;
// Display the 8 inputs in natural (x0, x1, x2) lexicographic order: 000, 001, 010, ..., 111.
const LEX_INPUTS = [0, 4, 2, 6, 1, 5, 3, 7];
const PERM_TEXT = ['0→1→2', '0→2→1', '1→2→0', '1→0→2', '2→0→1', '2→1→0'];

const CONDITIONS = [
  ['FIXED ORDER', 'RespectsFixedOrder π play for some permutation π of Fin 3: first player depends only on own bit, second only on first two bits.', 'The three players always take turns in one fixed order, whatever bits they receive.'],
  ['ADAPTIVE ORDER', 'AdaptiveOrderStrategy: one fixed first player chooses who goes second from their own bit.', 'One player goes first and uses their bit to decide who goes next.'],
  ['CONSISTENT', 'Consistent ω: for every choice of local reactions there is exactly one joint outcome.', 'No grandfather paradox: whatever rules the players pick, exactly one outcome fits.'],
];

const PRESETS = [
  ['fixed', 'BEST FIXED ORDER (5/8)', [1, 1, 1], 'PROVED: fixedOrder_and_mixed_winProb_bound', 'fixedOrderWitness: order 0 → 1 → 2, first says 0, second says x₀, third says ¬x₀ ∧ x₁. Achieves 5/8.', 'Best fixed turn order: wins 5 of the 8 inputs (62.5%).'],
  ['adaptive', 'BEST ADAPTIVE ORDER (3/4)', [0, 1, 1], 'PROVED: adaptiveOrder_and_mixed_winProb_bound', 'adaptiveOrderWitness: P0 says 0 and sends P1 next if x₀ = 0, else P2; second says 0; third says x₁st ⊕ x₂nd. Achieves 6/8 = 3/4 and respects no fixed order.', 'Best adaptive turn order: P0 chooses who goes next and wins 6 of 8 (75.0%).'],
  ['loop', 'LOOP SWITCH (8/8)', [0, 0, 1], 'PROVED: circleRule_consistent_and_wins_always', 'circleRule + forwardAndReport: each player forwards x_j into ω_j(a) = ¬a_{j+1} ∧ a_{j+2} and reports the bit received. Consistent, wins 8/8. Nobody knows a device that does this.', 'Closes the logical loop without a turn order and wins all 8 inputs (100%). Nobody knows a device that does this.'],
];

const G1_CHOICES = [
  [0, '0', ['First player says 0', 'STRATEGY', 'firstGuess _ = false (used by fixedOrderWitness and adaptiveOrderWitness).', 'Always guesses 0.']],
  [3, '1', ['First player says 1', 'STRATEGY', 'firstGuess _ = true.', 'Always guesses 1.']],
  [2, 'x₁st', ['First player says own bit', 'STRATEGY', 'firstGuess b = b.', 'Guesses their own input bit.']],
  [1, '¬x₁st', ['First player flips own bit', 'STRATEGY', 'firstGuess b = !b.', 'Guesses the opposite of their own bit.']],
];

const G2_CHOICES = [
  [0, '0', ['Second player says 0', 'STRATEGY', 'secondGuess _ _ = false (used by adaptiveOrderWitness).', 'Always guesses 0.']],
  [10, 'x₁st', ['Second player echoes 1st', 'STRATEGY', 'secondGuess xFirst _ = xFirst (used by fixedOrderWitness).', 'Copies the bit of whoever went first.']],
  [5, '¬x₁st', ['Second player flips 1st', 'STRATEGY', 'secondGuess xFirst _ = !xFirst.', 'Says the opposite of the first player’s bit.']],
  [12, 'x₂nd', ['Second player says own bit', 'STRATEGY', 'secondGuess _ xSec = xSec.', 'Guesses their own input bit.']],
  [6, 'x₁st⊕x₂nd', ['Second player says XOR', 'STRATEGY', 'secondGuess xFirst xSec = xor xFirst xSec.', 'Says 1 if the first two bits differ.']],
  [15, '1', ['Second player says 1', 'STRATEGY', 'secondGuess _ _ = true.', 'Always guesses 1.']],
];

const G3_CHOICES = [
  ['opt', 'EXACT TARGET', ['Third player uses exact target', 'STRATEGY', 'Outputs targetBit third x from all three bits. Matches fixedOrderWitness (!x0 && x1) and adaptiveOrderWitness (xor x0 xSec).', 'Sees all three bits and always computes the exact target.']],
  ['xor', 'x₁st⊕x₂nd', ['Third player says XOR', 'STRATEGY', 'thirdGuess xFirst xSec _ = xor xFirst xSec (literal formula of adaptiveOrderWitness).', 'Says 1 if the first two bits differ.']],
  ['and', '¬x₁st∧x₂nd', ['Third player says ¬x₁st ∧ x₂nd', 'STRATEGY', 'thirdGuess xFirst xSec _ = !xFirst && xSec (literal formula of fixedOrderWitness).', 'Says 1 only when the first bit is 0 and the second is 1.']],
  ['zero', '0', ['Third player says 0', 'STRATEGY', 'thirdGuess _ _ _ = false.', 'Always guesses 0, throwing away full information.']],
];

const LOOP_SEND = [
  [10, 'FORWARD xⱼ', ['Send own bit x_j', 'LOOP STRATEGY', 'forwardAndReport.send j xj _ = xj. Sends own input bit into circleRule.', 'Sends their own input bit straight into the loop.']],
  [5, 'FLIP ¬xⱼ', ['Send flipped bit ¬x_j', 'LOOP STRATEGY', 'send j xj _ = !xj.', 'Sends the opposite of their input bit.']],
  [12, 'COPY inBit', ['Copy incoming bit', 'LOOP STRATEGY', 'send j _ inBit = inBit. Still has exactly one fixed point by circleRule_consistent.', 'Echoes whatever bit arrives from the loop.']],
  [6, 'xⱼ⊕inBit', ['Send x_j XOR inBit', 'LOOP STRATEGY', 'send j xj inBit = xor xj inBit. Still has exactly one fixed point by circleRule_consistent.', 'Combines their bit with the incoming bit.']],
];

const LOOP_GUESS = [
  [12, 'REPORT inBit', ['Guess incoming bit', 'LOOP STRATEGY', 'forwardAndReport.guess j _ inBit = inBit. With FORWARD x_j, wins 8/8.', 'Guesses the bit delivered by the loop.']],
  [3, 'FLIP ¬inBit', ['Guess opposite of inBit', 'LOOP STRATEGY', 'guess j _ inBit = !inBit.', 'Guesses the opposite of what the loop delivers.']],
  [0, '0', ['Guess 0', 'LOOP STRATEGY', 'guess j _ _ = false.', 'Always guesses 0.']],
  [10, 'OWN xⱼ', ['Guess own bit x_j', 'LOOP STRATEGY', 'guess j xj _ = xj.', 'Guesses their own input bit.']],
];

const TWO_REACT = [
  [0, '0', 'f(in) = 0', 'Always sends 0.'],
  [3, '1', 'f(in) = 1', 'Always sends 1.'],
  [2, 'COPY', 'f(in) = in', 'Copies what it receives.'],
  [1, 'FLIP', 'f(in) = !in', 'Flips what it receives.'],
];

const THEOREMS = [
  ['fixedOrder_and_mixed_winProb_bound', 'For fair bits: every FixedOrderStrategy, every play with RespectsFixedOrder π play, and every finite mixture over fixed orders has winProb ≤ 5/8; fixedOrderWitness and its 50/50 mixture with fixedOrderWitnessRot reach 5/8', 'FinDist ι for mixtures; RespectsFixedOrder π play for arbitrary play; none for witness', 'Bounding expectedWinProb over any finite probability distribution d : FinDist ι includes randomizing which fixed order is used.', 'No fixed turn order, even picked at random each round, can average more than 5 wins in 8 rounds.'],
  ['adaptiveOrder_and_mixed_winProb_bound', 'For fair bits: every AdaptiveOrderStrategy, every play where some player i₀ depends only on x i₀, and every finite mixture over adaptive orders has winProb ≤ 3/4; fixed orders embed via toAdaptive; adaptiveOrderWitness reaches 3/4 and respects no fixed order π', 'FinDist ι for mixtures; ∀ x y, x i₀ = y i₀ → play x i₀ = play y i₀ for general play; none for witness', 'Even if the second and third players could coordinate arbitrarily, having just one player guess from their own bit alone caps winCount at 6 of 8.', 'Letting the first player choose who goes next lifts the limit to 6 in 8, and no fixed order can match it.'],
  ['circleRule_consistent_and_wins_always', 'Consistent circleRule; processPlay circleRule_consistent forwardAndReport wins all 8 inputs (winProb = 1), strictly beats every finite adaptive mixture, wins on 001 where both witnesses lose; adaptiveOrderWitness wins on 111 where fixedOrderWitness loses', 'none, explicit circleRule and forwardAndReport', 'sampleInputWitnessesLose = (0,0,1); sampleInputAdaptiveBeatsFixedWitness = (1,1,1). Pure mathematical rule (E0), not a physical device.', 'The loop rule never contradicts itself and wins 8 out of 8, beating every turn-order plan. Nobody knows a device that does this.'],
  ['twoPlayer_consistent_admits_fixedOrder', 'Any 2-player ω with AtMostOneOutcome admits π : Equiv.Perm (Fin 2) with ω (π 0) constant and ω (π 1) depending only on a (π 0); any Consistent 2-player process makes π 0 depend only on x (π 0); oneWayBit is consistent, twoPlayerSwap fails AtMostOneOutcome', 'AtMostOneOutcome ω (clause 1); Consistent ω (clause 2); none for oneWayBit and twoPlayerSwap', 'Contrasts 2 players against 3 players: with two players, consistency leaves no non-causal loop.', 'With only two players, avoiding contradictions forces a fixed order, so the trick needs at least three players.'],
];

export async function mountLabPanel(container, { onOpenSource } = {}) {
  kit.styles('lab_order');
  const w = await kit.core('lab_order');
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const readOut = (offset, len) => [...new Uint32Array(w.memory.buffer, w.out_ptr() + offset * 4, len)];
  const readTrajK = (len) => [...new Uint32Array(w.memory.buffer, w.traj_k_ptr(), len)];
  const readTrajW = (len) => [...new Uint32Array(w.memory.buffer, w.traj_w_ptr(), len)];
  const readHits = () => [...new Uint32Array(w.memory.buffer, w.hits_ptr(), 8)];

  // Run one-time exhaustive census in Wasm before interactive eval overwrites OUT[0..12].
  w.census();
  const CENSUS = readOut(0, 12);

  // State
  let mode = 0; // 0 fixed, 1 adaptive, 2 loop
  let first = 0;
  let chooseRev = 0; // 0=cw, 3=ccw, 2=x_first, 1=!x_first
  let g1 = 0;
  let g2 = 10;
  let g3Key = 'opt';
  let loopSend = 10;
  let loopGuess = 12;
  let preset = 0; // 0 fixed, 1 adaptive, 2 loop, -1 custom
  let inspectX = 4; // (0,0,1) = sampleInputWitnessesLose
  let seed = DEFAULT_SEED;
  let rounds = 4000;
  let twoRule = 1; // 0 = oneWayBit, 1 = twoPlayerSwap
  let twoR0 = 2; // COPY
  let twoR1 = 1; // FLIP

  // Simulation cache (from Wasm) + replay animation handle
  let sim = { wins: 0, rounds: 4000, trajK: [], trajW: [], hits: [] };
  let evalSnap = { winCount: 0, winMask: 0, fixedMask: 0, blindMask: 0, minOut: 1, maxOut: 1, inputs: [] };
  let replayStart = 0;
  let replayFrame = 0;
  let replayFrac = 1; // 1 = settled at full N rounds (0 Hz idle)
  let paused = false;

  const stopReplay = (finish = true) => {
    cancelAnimationFrame(replayFrame);
    replayFrame = 0;
    replayStart = 0;
    if (finish) replayFrac = 1;
    put(replayBtn, 'REPLAY');
    kit.press(replayBtn, false);
  };

  /* ---------------------------------------------------------------- 1. Verdict */

  const verdictCard = card('CAN THREE PLAYERS BEAT EVERY TURN ORDER?');
  verdictCard.append(el('p', 'lk-note', 'Three players sit in a circle, and each gets a random bit, 0 or 1. Each has to say 1 exactly if the next player got 0 and the one after that got 1. They win the round if all three are right. Whoever speaks first knows only their own bit, which doesn’t help. How often can they win?'));
  const verdict = el('dl', 'lk-verdict');
  for (const [cls, title, body, parts] of [
    ['is-claim', 'FIXED ORDER: AT MOST 5/8 (62.5%)', 'The players speak one after the other, in an order set before the bits are dealt. Their best plan wins 5 of 8 rounds on average. Dice to pick the order or the plan don’t help.', ['Fixed turn order bound', PROVED, 'fixedOrder_and_mixed_winProb_bound: winProb ≤ 5/8 for every FixedOrderStrategy, RespectsFixedOrder play, and finite mixture.', 'Pick any turn order in advance, or roll dice to pick one: you still cannot average above 5 wins in 8 rounds.']],
    ['is-yes', 'ADAPTIVE ORDER: AT MOST 3/4 (75.0%)', 'The first player looks at their bit and then decides who speaks next. The best plan wins 6 of 8 rounds on average, more than any fixed order.', ['Adaptive turn order bound', PROVED, 'adaptiveOrder_and_mixed_winProb_bound: winProb ≤ 3/4 whenever at least one player guesses from their own bit alone.', 'Letting player 1 choose who goes next raises the limit to 6 in 8, and no fixed order can reproduce it.']],
    ['is-warn', 'LOOP SWITCH: 8/8 (100%)', `Everybody hears something that depends on what both others send. Nobody is first. Still, whatever the players do, exactly one outcome fits, and they can win every round. ${NO_DEVICE}`, ['Consistent non-causal loop', PROVED, 'circleRule_consistent_and_wins_always: Consistent circleRule and winProb = 1 for forwardAndReport. Pure math (E0).', `Closing the logical loop wins every single round without contradictions. ${NO_DEVICE}`]],
    ['is-claim', 'TWO PLAYERS: FIXED ORDER ONLY', 'For two players a rule without contradictions always leaves an order: one of them hears nothing from the other. This holds for rules without chance.', ['Two-player collapse', PROVED, 'twoPlayer_consistent_admits_fixedOrder: no consistent 2-player process escapes a fixed order.', 'Two players cannot play this trick: avoiding contradictions always leaves one going first.']],
  ]) {
    const dt = tip(el('dt', cls, title), ...parts);
    dt.tabIndex = 0;
    verdict.append(dt, el('dd', '', body));
  }
  verdictCard.append(verdict);

  /* ---------------------------------------------------------------- 2. Main Interactive Stage */

  const main = card('BEAT THE ORDER · THREE PLAYERS IN A CIRCLE');

  // Left column: 3-player circle + live win-rate gauge/curve + seed controls
  const netSvg = svg('svg', { class: 'lk-svg or-net', id: 'or-net', role: 'group', 'aria-label': 'Three players in a circle' });
  const gaugeSvg = svg('svg', { class: 'lk-svg or-gauge', id: 'or-gauge', role: 'img', 'aria-label': 'Live win rate gauge and convergence curve across random rounds' });
  tip(gaugeSvg, 'Live win rate vs theorem ceilings', SIMULATED, 'Top: sampled win rate bar across deterministic random rounds in lab_order.wasm, with ceiling ticks at 5/8 (62.5%), 3/4 (75.0%), and 8/8 (100%). Bottom: running win rate W(k)/k from round 1 to N.', 'Watch the win rate creep toward 5/8 or 3/4 across many random rounds, then flip the loop switch to send the bar to 100%.');

  const loopNote = el('div', 'or-loop-note');
  loopNote.id = 'or-loop-note';
  loopNote.append(el('strong', '', 'LOOP SWITCH (8/8 = 100%):'), el('span', '', NO_DEVICE));

  const seedPill = tip(el('span', 'or-seed-pill', `SEED ${seed}`), 'Deterministic seed', 'DETERMINISTIC', 'Seed passed to xoshiro256++ in lab_order.wasm. A second run with the same seed draws the exact same inputs and picture.', 'The seed for the random rounds. Using the same seed always gives the exact same picture.');
  seedPill.id = 'or-seed-badge';
  const newSeedBtn = button('NEW SEED', () => {
    stopReplay(true);
    seed = (seed + 1) >>> 0;
    if (seed === 0) seed = 1;
    runSimAndDraw();
  }, ['New seed', 'CONTROL', 'Increments the deterministic PRNG seed and runs a fresh batch of random rounds in lab_order.wasm.', 'Draw a new sequence of random rounds with the next seed.'], 'or-new-seed');
  const resetSeedBtn = button('RESET', () => {
    stopReplay(true);
    seed = DEFAULT_SEED;
    runSimAndDraw();
  }, ['Reset to seed 1', 'CONTROL', 'Restores seed 1 so you can check that the exact same seed produces the exact same counts and curve.', 'Go back to seed 1 and verify the exact same picture comes back.'], 'or-reset-seed');
  const replayBtn = button('REPLAY', () => {
    if (replayFrame) {
      stopReplay(true);
      drawGauge();
      return;
    }
    if (still.matches) {
      replayFrac = 1;
      drawGauge();
      return;
    }
    replayStart = performance.now();
    replayFrac = 0.01;
    put(replayBtn, 'FINISH');
    kit.press(replayBtn, true);
    const step = (now) => {
      if (paused) { stopReplay(true); drawGauge(); return; }
      const u = Math.min(1, (now - replayStart) / REPLAY_MS);
      replayFrac = u;
      drawGauge();
      if (u < 1) replayFrame = requestAnimationFrame(step);
      else { stopReplay(true); drawGauge(); }
    };
    replayFrame = requestAnimationFrame(step);
  }, ['Replay random rounds', 'CONTROL', 'Animates the running win-rate bar and curve from round 1 to N for the current seed, stopping at N.', 'Watch the bar creep round by round toward the ceiling using the same seed.'], 'or-replay');
  const roundsChoice = choice('or-rounds', 'Number of random rounds', [
    [500, '500', ['500 rounds', 'CONTROL', 'Simulate 500 random triples in lab_order.wasm.', 'Run 500 random rounds (more visible scatter).']],
    [4000, '4,000', ['4,000 rounds', 'CONTROL', 'Simulate 4,000 random triples in lab_order.wasm.', 'Run 4,000 random rounds.']],
    [20000, '20,000', ['20,000 rounds', 'CONTROL', 'Simulate 20,000 random triples in lab_order.wasm.', 'Run 20,000 random rounds (tight convergence to exact fraction).']],
  ], (v) => { stopReplay(true); rounds = Number(v); runSimAndDraw(); });
  const seedBar = el('div', 'or-seed-bar');
  seedBar.append(seedPill, newSeedBtn, resetSeedBtn, replayBtn, roundsChoice);

  const left = el('div', 'lk-box');
  left.append(netSvg, gaugeSvg, loopNote, seedBar);

  // Right column: presets table + granular mode/player/rule controls + facts + status message
  const presetsTable = kit.cases('or-preset', CONDITIONS, PRESETS, applyPreset);

  const ctrlRow = (labelText, control) => {
    const line = el('div', 'or-ctrl-row');
    line.append(el('span', 'lk-label', labelText), control);
    return line;
  };
  const modeChoice = choice('or-mode', 'Game mode', [
    [0, 'FIXED ORDER', ['Fixed turn order', 'MODE', 'FixedOrderStrategy: turn order π is fixed before bits are dealt. Bound: ≤ 5/8.', 'Players go in one fixed order. Ceiling: 5/8.']],
    [1, 'ADAPTIVE ORDER', ['Adaptive turn order', 'MODE', 'AdaptiveOrderStrategy: first player chooses who goes second from their own bit. Bound: ≤ 3/4.', 'First player chooses who goes next. Ceiling: 3/4.']],
    [2, 'LOOP SWITCH', ['Loop switch (circleRule)', 'MODE', `circleRule: consistent non-causal loop, wins 8/8 with forwardAndReport. ${NO_DEVICE}`, `Turn on the loop rule to jump to 8/8. ${NO_DEVICE}`]],
  ], (v) => {
    stopReplay(true);
    mode = Number(v);
    preset = -1;
    if (mode === 0) {
      chooseRev = chooseRev === 3 ? 3 : 0;
    } else if (mode === 1 && (chooseRev === 0 || chooseRev === 3)) {
      chooseRev = 2; // x_first (optimal adaptive direction)
    }
    syncFromControls();
  });

  const firstChoice = choice('or-first', 'Who goes first', [
    [0, 'P0', ['Player 0 goes first', 'CONTROL', 'Sets first = 0 in Fin 3.', 'Player 0 takes the first turn.']],
    [1, 'P1', ['Player 1 goes first', 'CONTROL', 'Sets first = 1 in Fin 3.', 'Player 1 takes the first turn.']],
    [2, 'P2', ['Player 2 goes first', 'CONTROL', 'Sets first = 2 in Fin 3.', 'Player 2 takes the first turn.']],
  ], (v) => { stopReplay(true); first = Number(v); preset = -1; syncFromControls(); });

  const fixedDirChoice = choice('or-fdir', 'Fixed turn direction', [
    [0, 'CLOCKWISE', ['Clockwise order', 'CONTROL', 'Order first → first+1 → first+2 (chooseReverse = const false).', 'Turns go clockwise around the circle.']],
    [3, 'REVERSE', ['Reverse order', 'CONTROL', 'Order first → first+2 → first+1 (chooseReverse = const true).', 'Turns go counter-clockwise around the circle.']],
  ], (v) => { stopReplay(true); chooseRev = Number(v); preset = -1; syncFromControls(); });

  const adaptDirChoice = choice('or-adir', 'Adaptive direction rule', [
    [2, 'REV IF x₁st=1', ['Reverse when x_first = 1', 'CONTROL', 'chooseReverse b = b (used by adaptiveOrderWitness).', 'Clockwise if first bit is 0, reverse if it is 1.']],
    [1, 'REV IF x₁st=0', ['Reverse when x_first = 0', 'CONTROL', 'chooseReverse b = !b.', 'Reverse if first bit is 0, clockwise if it is 1.']],
    [0, 'ALWAYS CW', ['Always clockwise', 'CONTROL', 'chooseReverse _ = false (collapses to a fixed order).', 'Ignores the bit and always goes clockwise.']],
    [3, 'ALWAYS REV', ['Always reverse', 'CONTROL', 'chooseReverse _ = true (collapses to a fixed order).', 'Ignores the bit and always goes reverse.']],
  ], (v) => { stopReplay(true); chooseRev = Number(v); preset = -1; syncFromControls(); });

  const g1Choice = choice('or-g1', 'First player rule', G1_CHOICES, (v) => { stopReplay(true); g1 = Number(v); preset = -1; syncFromControls(); });
  const g2Choice = choice('or-g2', 'Second player rule', G2_CHOICES, (v) => { stopReplay(true); g2 = Number(v); preset = -1; syncFromControls(); });
  const g3Choice = choice('or-g3', 'Third player rule', G3_CHOICES, (v) => { stopReplay(true); g3Key = String(v); preset = -1; syncFromControls(); });

  const loopSendChoice = choice('or-lsend', 'Loop send rule', LOOP_SEND, (v) => { stopReplay(true); loopSend = Number(v); preset = -1; syncFromControls(); });
  const loopGuessChoice = choice('or-lguess', 'Loop guess rule', LOOP_GUESS, (v) => { stopReplay(true); loopGuess = Number(v); preset = -1; syncFromControls(); });

  const rowFirst = ctrlRow('WHO GOES FIRST', firstChoice);
  const rowFixedDir = ctrlRow('TURN ORDER', fixedDirChoice);
  const rowAdaptDir = ctrlRow('NEXT PLAYER', adaptDirChoice);
  const rowG1 = ctrlRow('1ST SAYS', g1Choice);
  const rowG2 = ctrlRow('2ND SAYS', g2Choice);
  const rowG3 = ctrlRow('3RD SAYS', g3Choice);
  const rowLSend = ctrlRow('LOOP SENDS', loopSendChoice);
  const rowLGuess = ctrlRow('LOOP GUESSES', loopGuessChoice);

  const controlsBox = el('div', 'or-controls');
  controlsBox.append(ctrlRow('MODE', modeChoice), rowFirst, rowFixedDir, rowAdaptDir, rowG1, rowG2, rowG3, rowLSend, rowLGuess);

  const reading = kit.facts('or', [
    ['exact', 'EXACT WIN RATE', COUNTED, 'winCount / 8 over all 8 equally likely triples x : Fin 3 → Bool.', 'Exact win rate of the chosen strategy across all 8 inputs.'],
    ['sampled', 'SAMPLED ROUNDS', SIMULATED, 'Wins / N drawn by xoshiro256++ in lab_order.wasm for the shown seed. Fluctuates around winCount/8 by random chance.', 'How often the strategy won in the seeded random rounds.'],
    ['ceiling', 'THEOREM CEILING', PROVED, 'Exact upper bound proved in CausalOrderGame.lean for this mode (5/8 fixed, 3/4 adaptive, 8/8 circleRule).', 'Highest average win rate any strategy in this mode can reach.'],
    ['respects', 'FIXED ORDER?', COUNTED, 'Whether the resulting play function satisfies RespectsFixedOrder π play for any of the 6 permutations π of Fin 3.', 'Whether this strategy could be reproduced by some fixed turn order.'],
    ['seed', 'ACTIVE SEED', 'DETERMINISTIC', 'Current deterministic seed and round count in lab_order.wasm.', 'Seed and round count behind the sampled bar and curve.'],
    ['outcomes', 'PROCESS OUTCOMES', COUNTED, 'In Loop mode, checks the fixed-point count for circleRule on every input (always 1 by circleRule_consistent).', 'How many consistent outcomes fit each round. Always 1 here: no contradiction.'],
  ]);

  const message = el('p', 'lk-message');
  message.id = 'or-message';
  message.setAttribute('role', 'status');

  const right = el('div', 'lk-box');
  right.append(presetsTable.box, controlsBox, reading.box, message);

  const stage = el('div', 'lk-stage');
  stage.append(left, right);
  main.append(stage);

  /* ---------------------------------------------------------------- 3. Truth Table & Exhaustive Census / 2-Player Contrast */

  const truthCard = card('ALL 8 INPUTS · TRUTH TABLE & SAMPLED HITS');
  truthCard.append(el('p', 'lk-note', 'Click any input x = (x₀, x₁, x₂) to inspect it in the circle above. Each player j must guess tⱼ = ¬xⱼ₊₁ ∧ xⱼ₊₂.'));
  const witnessRow = row(
    button('001 · BOTH ORDERED LOSE', () => { inspectX = 4; drawNet(); syncTableHighlight(); updateMessage(); }, ['Witness input (0,0,1)', PROVED, 'sampleInputWitnessesLose: both fixedOrderWitness and adaptiveOrderWitness lose on (0,0,1), while circleRule + forwardAndReport wins.', 'Show the input where both the best fixed and best adaptive witnesses lose, while the loop wins.'], 'or-wit-001'),
    button('111 · ADAPTIVE BEATS FIXED', () => { inspectX = 7; drawNet(); syncTableHighlight(); updateMessage(); }, ['Witness input (1,1,1)', PROVED, 'sampleInputAdaptiveBeatsFixedWitness: fixedOrderWitness loses on (1,1,1), while adaptiveOrderWitness wins.', 'Show the input where the adaptive strategy wins and the fixed witness misses.'], 'or-wit-111'),
  );
  const tblWrap = el('div', 'or-scroll');
  const tbl = el('table', 'or-table');
  const thead = el('thead');
  const hrow = el('tr');
  for (const [label, cls = ''] of [['INPUT x'], ['ORDER'], ['TARGET t'], ['GUESS g'], ['WIN'], ['HITS', 'or-num']]) {
    const th = el('th', cls, label);
    th.scope = 'col';
    hrow.append(th);
  }
  thead.append(hrow);
  const tbody = el('tbody');
  const tableRows = LEX_INPUTS.map((x) => {
    const tr = el('tr');
    tr.dataset.x = String(x);
    const label = bits3(x);
    const tag = x === 4 ? ' [001]' : x === 7 ? ' [111]' : '';
    const pickBtn = tip(el('button', 'or-pick', label), `Inspect input ${label}`, 'INPUT', `x = (${bit(x, 0)}, ${bit(x, 1)}, ${bit(x, 2)})${x === 4 ? ' (sampleInputWitnessesLose)' : x === 7 ? ' (sampleInputAdaptiveBeatsFixedWitness)' : ''}. Click to inspect this round above.`, 'Show this triple of bits in the player circle above.');
    pickBtn.type = 'button';
    pickBtn.id = `or-in-${label}`;
    pickBtn.addEventListener('click', () => { inspectX = x; drawNet(); syncTableHighlight(); updateMessage(); });
    const th = el('th');
    th.scope = 'row';
    th.append(pickBtn);
    if (tag) th.append(el('span', 'or-mark', x === 4 ? ' ★' : ' ◆'));
    const cOrder = el('td');
    const cTarget = el('td');
    const cGuess = el('td');
    const cWin = el('td');
    const cHits = el('td', 'or-num');
    tr.append(th, cOrder, cTarget, cGuess, cWin, cHits);
    tbody.append(tr);
    return { x, tr, cOrder, cTarget, cGuess, cWin, cHits };
  });
  tbl.append(thead, tbody);
  tblWrap.append(tbl);
  truthCard.append(witnessRow, tblWrap);

  // Companion card: Exhaustive Wasm counts + 2-player collapse contrast
  const censusCard = card('EVERY PLAN, COUNTED · AND WHY TWO AREN’T ENOUGH');
  const censusBox = el('div', 'or-census');
  censusBox.id = 'or-census';
  const addCensusRow = (label, detail, value, cls, tipTitle, technical, plain) => {
    const box = tip(el('div', 'or-cbox'), tipTitle, COUNTED, technical, plain);
    box.tabIndex = 0;
    const leftTxt = el('div');
    leftTxt.append(el('b', '', label), el('div', '', detail));
    box.append(leftTxt, el('b', cls, value));
    censusBox.append(box);
  };
  addCensusRow(
    'ALL FIXED-ORDER STRATEGIES',
    `${CENSUS[1].toLocaleString('en-US')} plans (6 orders × 4 × 16 × 256); ${CENSUS[2]} of them reach 5/8`,
    `MAX ${CENSUS[0]}/8 (62.5%)`,
    'is-live',
    'Exhaustive fixed-order search',
    'Brute-force check over all 98,304 FixedOrderStrategy structs in lab_order.wasm. Matches fixedOrder_and_mixed_winProb_bound.',
    'Your browser has tried every plan with a fixed order. None wins more than 5 of 8.',
  );
  addCensusRow(
    'ALL ADAPTIVE-ORDER STRATEGIES',
    `${CENSUS[4].toLocaleString('en-US')} plans (3 × 4 × 4 × 16 × 256); ${CENSUS[5]} of them reach 6/8`,
    `MAX ${CENSUS[3]}/8 (75.0%)`,
    'is-pure',
    'Exhaustive adaptive-order search',
    'Brute-force check over all 196,608 AdaptiveOrderStrategy structs in lab_order.wasm. Matches adaptiveOrder_and_mixed_winProb_bound.',
    'Your browser has tried every plan with an adaptive order. Only 12 win 6 of 8, and none wins 7.',
  );
  addCensusRow(
    'LOOP: CONTRADICTIONS & SCORE',
    `${CENSUS[6]}/64 ways to react have exactly 1 outcome; sending your bit and saying what you hear wins ${CENSUS[7]}/8`,
    `${CENSUS[7]}/8 (100%)`,
    'is-warn',
    'circleRule check in Wasm',
    `Checked all 64 reaction triples (Bool → Bool)³ in lab_order.wasm: 64/64 have 1 outcome, and forwardAndReport wins 8/8. ${NO_DEVICE}`,
    `Every local reaction on circleRule fits exactly one outcome, and forwarding your bit wins 8 of 8. ${NO_DEVICE}`,
  );
  addCensusRow(
    'ALL RULES FOR TWO PLAYERS',
    `${CENSUS[8]} rules: ${CENSUS[10]} never lead to a contradiction, and ${CENSUS[11]} of those have no order`,
    `${CENSUS[11]} LOOPS`,
    'is-pure',
    'Two-player collapse census',
    'Brute-force check over all 256 functions Fin 2 → (Fin 2 → Bool) → Bool in lab_order.wasm. Matches twoPlayer_consistent_admits_fixedOrder.',
    'With two players, none of the 12 consistent rules can form a loop: every one has a fixed order.',
  );

  // Interactive 2-player witness check (oneWayBit vs twoPlayerSwap)
  const twoBox = el('div', 'or-two');
  twoBox.append(el('p', 'lk-note', 'Why at least three players? Connect two of them one way or both ways, and choose how each reacts to what they hear:'));
  const twoRuleChoice = choice('or-tworule', 'Two-player rule', [
    [0, 'oneWayBit (0→1)', ['oneWayBit', PROVED, 'ω 0 a = false, ω 1 a = a 0. Consistent; 0 influences 1, not vice versa.', 'One-way wire from P0 to P1: always exactly one outcome.']],
    [1, 'twoPlayerSwap (0↔1)', ['twoPlayerSwap', PROVED, 'ω 0 a = a 1, ω 1 a = a 0. Both influence each other, so AtMostOneOutcome fails.', 'Two-way wire: COPY/FLIP gives 0 outcomes (contradiction), COPY/COPY gives 2.']],
  ], (v) => { twoRule = Number(v); updateTwoPlayer(); });
  const twoR0Choice = choice('or-twor0', 'Player 0 reaction', TWO_REACT.map(([val, lbl, tech, pln]) => [val, lbl, [`P0: ${lbl}`, '2-PLAYER REACTION', tech, pln]]), (v) => { twoR0 = Number(v); updateTwoPlayer(); });
  const twoR1Choice = choice('or-twor1', 'Player 1 reaction', TWO_REACT.map(([val, lbl, tech, pln]) => [val, lbl, [`P1: ${lbl}`, '2-PLAYER REACTION', tech, pln]]), (v) => { twoR1 = Number(v); updateTwoPlayer(); });
  const twoOut = el('p', 'or-two-out');
  twoOut.id = 'or-two-out';
  twoBox.append(ctrlRow('2-PLAYER RULE', twoRuleChoice), ctrlRow('P0 REACTS', twoR0Choice), ctrlRow('P1 REACTS', twoR1Choice), twoOut);
  censusCard.append(censusBox, twoBox);

  /* ---------------------------------------------------------------- 4. Proved in Lean & Honest Limits */

  const proofCard = kit.proved(
    'Every statement below is in the module CausalOrderGame. It is pure mathematics (evidence grade E0) about players who follow fixed rules, on bits that are 0 or 1 with equal chance. Only the three standard axioms of Lean are used.',
    THEOREMS,
    kit.sources([
      ['CAUSAL ORDER GAME', GAME_MOD, 'The game, the bounds 5/8 and 3/4, the loop with 8/8, and the statement on two players.', 'Read the Lean definitions and theorem statements.'],
      ['CIRCLE RULE & LIMITS', LIMITS_MOD, 'circleRule_consistent and two_events_ordered.', 'Read the definition of circleRule and its consistency proof.'],
    ], [
      ['BAUMELER, WOLF 2016', 'https://doi.org/10.1088/1367-2630/18/1/013036', 'The space of logically consistent classical processes without causal order, New J. Phys. 18, 013036.', 'Example 4 and Table I: the game, the loop rule and the bound 3/4. The bound 5/8 for a fixed order is our own finite count.'],
    ], onOpenSource),
  );

  const computedCard = kit.list('COMPUTED IN THE BROWSER', 'is-numerical', [
    'All seeded random rounds (xoshiro256++ in lab_order.wasm), running win-rate curves, per-input hit counts, and exhaustive counts over 98,304 fixed strategies, 196,608 adaptive strategies, 64 circleRule reactions, and 256 two-player bit rules are computed in browser WebAssembly. No Lean proof covers the Wasm code or the sampled runs.',
    'Finite random runs scatter slightly around the exact probability winCount/8 by chance; a short run can lie above the proved ceiling (5/8 fixed, 3/4 adaptive), but over many rounds the rate settles at winCount/8.',
  ]);

  const limitsCard = kit.list('NOT COVERED', '', [
    `${NO_DEVICE} The loop is a mathematical rule without contradictions. It’s no evidence that nature has causal loops or time travel.`,
    'Evidence grade E0: pure mathematical theorem and deterministic browser arithmetic; no laboratory data or physical hardware enters this page.',
    'Random or quantum signals (such as the quantum switch), signals with more than two values in the game, bits that aren’t fair, and games with four or more players are left out.',
  ]);

  const root = el('div', 'lk-root or-root');
  root.append(verdictCard, main, kit.pair(truthCard, censusCard), proofCard, kit.pair(computedCard, limitsCard));
  container.replaceChildren(root);

  /* ---------------------------------------------------------------- State & Wasm sync */

  function resolvedG3() {
    if (g3Key === 'opt') return w.optimal_third(first, mode === 0 ? (chooseRev ? 3 : 0) : chooseRev);
    if (g3Key === 'xor') return 102; // 0b0110_0110 = xor x_first x_sec
    if (g3Key === 'and') return 68;  // 0b0100_0100 = !x_first && x_sec
    return 0;
  }

  function applyPreset(which) {
    stopReplay(true);
    preset = which;
    if (which === 0) {
      mode = 0; first = 0; chooseRev = 0; g1 = 0; g2 = 10; g3Key = 'opt';
    } else if (which === 1) {
      mode = 1; first = 0; chooseRev = 2; g1 = 0; g2 = 0; g3Key = 'opt';
    } else {
      mode = 2; loopSend = 10; loopGuess = 12;
    }
    syncFromControls();
  }

  function syncFromControls() {
    const revArg = mode === 0 ? (chooseRev ? 3 : 0) : chooseRev;
    w.configure(mode, first, revArg, g1, g2, resolvedG3(), loopSend, loopGuess);
    w.eval_all();
    const hdr = readOut(0, 6);
    const inputs = [];
    for (let x = 0; x < 8; x += 1) {
      const [guess, target, orderCode, actionInfo] = readOut(8 + 4 * x, 4);
      inputs[x] = { guess, target, orderCode, actionInfo };
    }
    evalSnap = {
      winCount: hdr[0],
      winMask: hdr[1],
      fixedMask: hdr[2],
      blindMask: hdr[3],
      minOut: hdr[4],
      maxOut: hdr[5],
      inputs,
    };
    syncControlVisibility();
    runSimAndDraw();
  }

  function syncControlVisibility() {
    const isLoop = mode === 2;
    rowFirst.hidden = isLoop;
    rowFixedDir.hidden = mode !== 0;
    rowAdaptDir.hidden = mode !== 1;
    rowG1.hidden = isLoop;
    rowG2.hidden = isLoop;
    rowG3.hidden = isLoop;
    rowLSend.hidden = !isLoop;
    rowLGuess.hidden = !isLoop;

    presetsTable.show(preset);
    modeChoice.show(mode);
    firstChoice.show(first);
    fixedDirChoice.show(chooseRev ? 3 : 0);
    adaptDirChoice.show(chooseRev);
    g1Choice.show(g1);
    g2Choice.show(g2);
    g3Choice.show(g3Key);
    loopSendChoice.show(loopSend);
    loopGuessChoice.show(loopGuess);
    loopNote.classList.toggle('is-active', isLoop);
  }

  function runSimAndDraw() {
    w.simulate(seed, rounds);
    const [wins, n, trajLen] = readOut(40, 4);
    sim = {
      wins,
      rounds: n,
      trajK: readTrajK(trajLen),
      trajW: readTrajW(trajLen),
      hits: readHits(),
    };
    put(seedPill, `SEED ${seed}`);
    roundsChoice.show(rounds);
    drawNet();
    drawGauge();
    syncTable();
    syncFacts();
    updateMessage();
  }

  /* ---------------------------------------------------------------- Drawings */

  function drawNet() {
    const { clientWidth: W, clientHeight: H } = netSvg;
    if (!W) return;
    const info = evalSnap.inputs[inspectX];
    if (!info) return;
    const r = Math.min(39, Math.max(32, Math.floor(Math.min(W, H) * 0.142)));
    const cx = W / 2;
    const cy = H * 0.56;
    const rx = Math.min(W * 0.34, 160);
    const ry = Math.min(H * 0.29, 80);
    const pos = [0, 1, 2].map((i) => [
      cx + rx * Math.sin((2 * Math.PI * i) / 3),
      cy - ry * Math.cos((2 * Math.PI * i) / 3),
    ]);
    const parts = [];
    const f = (v) => v.toFixed(1);
    const drawArrow = (i, j, cls, headCls, bend = 0) => {
      const [[ax, ay], [bx, by]] = [pos[i], pos[j]];
      const len = Math.hypot(bx - ax, by - ay);
      const [ux, uy] = [(bx - ax) / len, (by - ay) / len];
      const [mx, my] = [(ax + bx) / 2 + uy * bend * len, (ay + by) / 2 - ux * bend * len];
      const toward = (px, py, qx, qy, d) => {
        const l = Math.hypot(qx - px, qy - py) || 1;
        return [px + ((qx - px) / l) * d, py + ((qy - py) / l) * d];
      };
      const [sx, sy] = toward(ax, ay, mx, my, r + 3);
      const [ex, ey] = toward(bx, by, mx, my, r + 12);
      const [tx, ty] = toward(bx, by, mx, my, r + 3);
      const [nx, ny] = [(ty - ey) * 0.45, (ex - tx) * 0.45];
      parts.push(svg('path', { class: `or-edge ${cls}`, d: `M${f(sx)} ${f(sy)}Q${f(mx)} ${f(my)} ${f(ex)} ${f(ey)}` }));
      if (headCls) {
        parts.push(svg('path', { class: `or-head ${headCls}`, d: `M${f(tx)} ${f(ty)}L${f(ex + nx)} ${f(ey + ny)}L${f(ex - nx)} ${f(ey - ny)}Z` }));
      }
    };

    const roleLabels = ['', '', ''];
    if (mode === 2) {
      const fixedA = info.actionInfo & 7;
      for (let j = 0; j < 3; j += 1) {
        roleLabels[j] = 'LOOP';
        const prev = (j + 2) % 3;
        const next = (j + 1) % 3;
        // Active influences in circleRule at fixedA: next -> j if a[prev]==1, prev -> j if a[next]==0.
        const nextAct = bit(fixedA, prev) === 1;
        const prevAct = bit(fixedA, next) === 0;
        drawArrow(next, j, nextAct ? 'is-loop' : 'is-idle', nextAct ? 'is-loop' : '', 0.16);
        drawArrow(prev, j, prevAct ? 'is-loop' : 'is-idle', prevAct ? 'is-loop' : '', 0.16);
      }
      parts.push(svg('text', { class: 'or-center is-loop', x: f(cx), y: f(cy + 14), 'text-anchor': 'middle' }, `a=${bits3(fixedA)} · NO ORDER`));
    } else {
      const p0 = info.orderCode & 3;
      const p1 = (info.orderCode >> 2) & 3;
      const p2 = (info.orderCode >> 4) & 3;
      roleLabels[p0] = '1ST';
      roleLabels[p1] = '2ND';
      roleLabels[p2] = '3RD';
      const tone = mode === 0 ? 'is-fixed' : 'is-adapt';
      drawArrow(p0, p1, tone, tone, 0.08);
      drawArrow(p1, p2, tone, tone, 0.08);
      drawArrow(p0, p2, 'is-skip', '', -0.1);
      parts.push(svg('text', { class: 'or-center', x: f(cx), y: f(cy + 14), 'text-anchor': 'middle' }, `${p0}→${p1}→${p2}`));
    }

    const roundWon = info.guess === info.target;
    parts.push(
      svg('text', { class: 'or-glabel', x: 10, y: 17 }, `x = (${bit(inspectX, 0)}, ${bit(inspectX, 1)}, ${bit(inspectX, 2)})`),
      svg('text', { class: roundWon ? 'or-round-win' : 'or-round-miss', x: f(W - 10), y: 17, 'text-anchor': 'end' }, roundWon ? 'ALL 3 RIGHT · WIN' : 'MISS'),
      svg('text', { class: 'or-gdim', x: f(cx), y: f(H - 7), 'text-anchor': 'middle' }, 'guess/target inside node · click node to flip bit'),
    );

    pos.forEach(([x, y], j) => {
      const xj = bit(inspectX, j);
      const gj = bit(info.guess, j);
      const tj = bit(info.target, j);
      const ok = gj === tj;
      const group = svg('g', {
        class: `or-node${xj ? ' is-one' : ''} ${ok ? 'is-win' : 'is-miss'}`,
        id: `or-node-${j}`,
        role: 'button',
        tabindex: 0,
        'aria-label': `Player ${j}, ${roleLabels[j]}, bit ${xj}, guess ${gj}, target ${tj}, ${ok ? 'right' : 'wrong'}`,
      });
      const roleY = j === 0 ? y - r - 6 : y + r + 14;
      group.append(
        svg('text', { class: `or-role${mode === 2 ? ' is-loop' : ''}`, x: f(x), y: f(roleY), 'text-anchor': 'middle' }, roleLabels[j]),
        svg('circle', { cx: f(x), cy: f(y), r }),
        svg('text', { class: 'or-pid', x: f(x), y: f(y - 4), 'text-anchor': 'middle' }, `P${j} x=${xj}`),
        svg('text', { class: `or-sub ${ok ? 'is-ok' : 'is-bad'}`, x: f(x), y: f(y + 13), 'text-anchor': 'middle' }, `${gj}/${tj} ${ok ? '✓' : '✗'}`),
      );
      tip(
        group,
        `Player ${j}: x=${xj}, g=${gj}, target ${tj}`,
        'PLAYER',
        `Player ${j} (${roleLabels[j]}): receives bit x_${j} = ${xj}, target is ¬x_${(j + 1) % 3} ∧ x_${(j + 2) % 3} = ${tj}, guesses ${gj}. Click to flip x_${j}.`,
        `Player ${j} got ${xj}, needs ${tj}, and guessed ${gj}. Click to flip their input bit.`,
      );
      const flip = () => {
        inspectX ^= 1 << j;
        drawNet();
        syncTableHighlight();
        updateMessage();
      };
      group.addEventListener('click', flip);
      group.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          flip();
          document.getElementById(`or-node-${j}`)?.focus();
        }
      });
      parts.push(group);
    });
    netSvg.replaceChildren(...parts);
  }

  function drawGauge() {
    const { clientWidth: W, clientHeight: H } = gaugeSvg;
    if (!W) return;
    const padL = 44;
    const padR = 14;
    const innerW = Math.max(80, W - padL - padR);
    const f = (v) => v.toFixed(1);
    const toneCls = mode === 0 ? '' : mode === 1 ? ' is-adapt' : ' is-loop';

    // Determine active checkpoint index from replayFrac
    const totalPts = sim.trajK.length;
    const shownIdx = totalPts ? Math.max(0, Math.min(totalPts - 1, Math.floor(replayFrac * (totalPts - 1)))) : 0;
    const curK = totalPts ? sim.trajK[shownIdx] : sim.rounds;
    const curW = totalPts ? sim.trajW[shownIdx] : sim.wins;
    const curRate = curK > 0 ? curW / curK : 0;
    const exactRate = evalSnap.winCount / 8;

    const parts = [];
    // Top header
    const rateLabel = W < 390
      ? `${pct(curW, curK)} (${curW.toLocaleString('en-US')}/${curK.toLocaleString('en-US')})`
      : `WIN RATE ${pct(curW, curK)} (${curW.toLocaleString('en-US')}/${curK.toLocaleString('en-US')})`;
    parts.push(
      svg('text', { class: 'or-gval', x: padL, y: 18 }, rateLabel),
      svg('text', { class: 'or-gdim', x: f(W - padR), y: 18, 'text-anchor': 'end' }, `exact ${evalSnap.winCount}/8`),
    );

    // Horizontal gauge bar (y = 28..50)
    const barY = 28;
    const barH = 22;
    const xPct = (p) => padL + p * innerW;
    parts.push(
      svg('rect', { class: 'or-track', x: padL, y: barY, width: f(innerW), height: barH }),
      svg('rect', { class: `or-bar${toneCls}`, x: padL, y: barY + 1, width: f(Math.max(0, curRate * innerW)), height: barH - 2 }),
    );
    // Ceiling guide ticks on bar
    for (const [val, cls, lbl, dx] of [
      [5 / 8, 'is-fixed', '5/8', -2],
      [3 / 4, 'is-adapt', '3/4', 2],
      [1, 'is-loop', '8/8', -2],
    ]) {
      const gx = xPct(val);
      parts.push(
        svg('line', { class: `or-ceil ${cls}`, x1: f(gx), x2: f(gx), y1: barY - 3, y2: barY + barH + 3 }),
        svg('text', { class: cls === 'is-fixed' ? 'or-gfixed' : cls === 'is-adapt' ? 'or-gadapt' : 'or-gloop', x: f(gx + dx), y: barY + barH + 15, 'text-anchor': val === 1 ? 'end' : val === 5 / 8 ? 'end' : 'start' }, lbl),
      );
    }
    // Exact rate marker triangle on top edge of bar
    const ex = xPct(exactRate);
    parts.push(svg('path', { class: 'or-exact-mark', d: `M${f(ex)} ${barY - 1}L${f(ex - 4)} ${barY - 7}L${f(ex + 4)} ${barY - 7}Z` }));

    // Bottom running convergence plot (y = 86 .. H - 22)
    const topY = 86;
    const botY = H - 24;
    const plotH = Math.max(48, botY - topY);
    const yRate = (r) => botY - Math.max(0, Math.min(1, r)) * plotH;
    const maxK = Math.max(1, sim.rounds);
    // Sqrt x-scale shows both early random scatter and long-run convergence cleanly.
    const xK = (k) => padL + (Math.sqrt(k) / Math.sqrt(maxK)) * innerW;

    for (const [val, cls, lbl, rightTag] of [
      [0, '', '0%', ''],
      [0.5, '', '50%', ''],
      [5 / 8, 'is-fixed', '', '5/8'],
      [3 / 4, 'is-adapt', '75%', ''],
      [1, 'is-loop', '100%', ''],
    ]) {
      const gy = yRate(val);
      parts.push(svg('line', { class: cls ? `or-ceil ${cls}` : 'lk-axis', x1: padL, x2: f(W - padR), y1: f(gy), y2: f(gy) }));
      if (lbl) parts.push(svg('text', { class: 'or-gdim', x: padL - 5, y: f(gy + 4), 'text-anchor': 'end' }, lbl));
      if (rightTag) parts.push(svg('text', { class: 'or-gfixed', x: f(W - padR - 2), y: f(gy - 3), 'text-anchor': 'end' }, rightTag));
    }

    if (totalPts > 1) {
      const pts = [];
      for (let i = 0; i <= shownIdx; i += 1) {
        const k = sim.trajK[i];
        const r = sim.trajW[i] / k;
        pts.push(`${f(xK(k))},${f(yRate(r))}`);
      }
      parts.push(svg('polyline', { class: `or-curve${toneCls}`, points: pts.join(' ') }));
      const lx = xK(curK);
      const ly = yRate(curRate);
      parts.push(svg('circle', { class: 'or-exact-mark', cx: f(lx), cy: f(ly), r: 3.2 }));
    }

    parts.push(
      svg('text', { class: 'or-gdim', x: padL, y: f(H - 7) }, 'round 1'),
      svg('text', { class: 'or-gdim', x: f(W - padR), y: f(H - 7), 'text-anchor': 'end' }, `round ${sim.rounds.toLocaleString('en-US')} (seed ${seed})`),
    );

    gaugeSvg.replaceChildren(...parts);
  }

  function syncTable() {
    for (const r of tableRows) {
      const info = evalSnap.inputs[r.x];
      const won = info.guess === info.target;
      const orderStr = mode === 2
        ? 'loop'
        : `${info.orderCode & 3}→${(info.orderCode >> 2) & 3}→${(info.orderCode >> 4) & 3}`;
      put(r.cOrder, orderStr);
      put(r.cTarget, bits3(info.target));
      put(r.cGuess, bits3(info.guess));
      put(r.cWin, won ? '✓' : '✗');
      r.cWin.className = won ? 'is-yes' : 'is-no';
      put(r.cHits, (sim.hits[r.x] ?? 0).toLocaleString('en-US'));
    }
    syncTableHighlight();
  }

  function syncTableHighlight() {
    for (const r of tableRows) r.tr.classList.toggle('is-now', r.x === inspectX);
  }

  function syncFacts() {
    const v = reading.values;
    const { winCount, fixedMask, minOut, maxOut } = evalSnap;
    put(v.exact, `${winCount}/8 (${pct(winCount, 8)})`);
    v.exact.className = winCount === 8 ? 'is-warn' : winCount >= 6 ? 'is-good' : '';
    put(v.sampled, `${pct(sim.wins, sim.rounds)} (${sim.wins.toLocaleString('en-US')}/${sim.rounds.toLocaleString('en-US')})`);
    v.sampled.className = mode === 2 && winCount === 8 ? 'is-warn' : '';

    if (mode === 0) {
      put(v.ceiling, '≤ 5/8 (62.5%)');
      v.ceiling.className = '';
    } else if (mode === 1) {
      put(v.ceiling, '≤ 3/4 (75.0%)');
      v.ceiling.className = 'is-good';
    } else {
      put(v.ceiling, '8/8 (100.0%)');
      v.ceiling.className = 'is-warn';
    }

    const perms = PERM_TEXT.filter((_, i) => bit(fixedMask, i));
    put(v.respects, perms.length ? `YES (${perms[0]}${perms.length > 1 ? ` +${perms.length - 1}` : ''})` : 'NO (0 of 6)');
    v.respects.className = perms.length ? '' : 'is-good';

    put(v.seed, `#${seed} · ${sim.rounds.toLocaleString('en-US')}`);
    put(v.outcomes, mode === 2 ? `${minOut === 1 && maxOut === 1 ? '1/1' : `${minOut}..${maxOut}`} (64/64 ok)` : '1 (ordered)');
    v.outcomes.className = minOut === 1 && maxOut === 1 ? 'is-good' : 'is-bad';
  }

  function updateMessage() {
    const info = evalSnap.inputs[inspectX];
    const xStr = `(${bit(inspectX, 0)},${bit(inspectX, 1)},${bit(inspectX, 2)})`;
    const won = info.guess === info.target;
    const roundPart = `On x = ${xStr}, players guess ${bits3(info.guess)} against target ${bits3(info.target)} (${won ? 'win' : 'miss'}).`;
    let modePart;
    if (mode === 0) {
      modePart = `Fixed order wins ${evalSnap.winCount}/8 (${pct(evalSnap.winCount, 8)}); no fixed order does better than 5/8 (62.5%).`;
    } else if (mode === 1) {
      modePart = `Adaptive order wins ${evalSnap.winCount}/8 (${pct(evalSnap.winCount, 8)}); no adaptive order does better than 3/4 (75.0%).${evalSnap.fixedMask === 0 ? ' No fixed order can copy this plan.' : ''}`;
    } else {
      modePart = `With the loop, exactly 1 outcome fits every round, and this plan wins ${evalSnap.winCount}/8 (${pct(evalSnap.winCount, 8)}). ${NO_DEVICE}`;
    }
    put(message, `${modePart} ${roundPart}`);
  }

  function updateTwoPlayer() {
    twoRuleChoice.show(twoRule);
    twoR0Choice.show(twoR0);
    twoR1Choice.show(twoR1);
    const mask = w.two_player_outcomes(twoRule, twoR0, twoR1);
    const fits = [0, 1, 2, 3].filter((a) => bit(mask, a)).map((a) => `${a & 1}${(a >> 1) & 1}`);
    const ruleName = twoRule === 0 ? 'oneWayBit (0→1)' : 'twoPlayerSwap (0↔1)';
    const cls = fits.length === 1 ? 'is-good' : 'is-bad';
    const detail = fits.length === 0
      ? '0 outcomes: contradiction (no joint state fits both reactions).'
      : fits.length === 1
        ? `1 outcome (${fits[0]}): fits cleanly.`
        : `${fits.length} outcomes (${fits.join(', ')}): nothing decides which one happens.`;
    twoOut.replaceChildren(
      el('b', '', `${ruleName}: `),
      el('span', cls, detail),
    );
  }

  applyPreset(0);
  updateTwoPlayer();
  const observer = kit.sized([netSvg, gaugeSvg], () => {
    drawNet();
    drawGauge();
  });

  return {
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      if (paused && replayFrame) {
        stopReplay(true);
        drawGauge();
      }
    },
    destroy() {
      stopReplay(false);
      observer.disconnect();
    },
  };
}
