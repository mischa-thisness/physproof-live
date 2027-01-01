import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { visitLab } from './helpers/lab_page.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const w = (await WebAssembly.instantiate(fs.readFileSync(path.join(PUB, 'lab_order.wasm')))).instance.exports;
const readOut = (offset, len) => [...new Uint32Array(w.memory.buffer, w.out_ptr() + offset * 4, len)];
const readTrajK = (len) => [...new Uint32Array(w.memory.buffer, w.traj_k_ptr(), len)];
const readTrajW = (len) => [...new Uint32Array(w.memory.buffer, w.traj_w_ptr(), len)];
const readHits = () => [...new Uint32Array(w.memory.buffer, w.hits_ptr(), 8)];
const range = (n) => [...Array(n).keys()];

// Independent JS implementation of CausalOrderGame.lean definitions (no shared code with Rust Wasm).
const triples = range(8).map((x) => [x & 1, (x >> 1) & 1, (x >> 2) & 1]);
const targetBit = (j, x) => (1 - x[(j + 1) % 3]) & x[(j + 2) % 3];
const targetTriple = (x) => [0, 1, 2].map((j) => targetBit(j, x));
const winsOn = (x, guess) => [0, 1, 2].every((j) => guess[j] === targetBit(j, x));
const winCount = (play) => triples.filter((x) => winsOn(x, play(x))).length;
const PERMS = [[0, 1, 2], [0, 2, 1], [1, 2, 0], [1, 0, 2], [2, 0, 1], [2, 1, 0]];
const respectsFixedOrder = (perm, play) => {
  const [p0, p1] = perm;
  return triples.every((x) => triples.every((y) => {
    if (x[p0] !== y[p0]) return true;
    if (play(x)[p0] !== play(y)[p0]) return false;
    return x[p1] !== y[p1] || play(x)[p1] === play(y)[p1];
  }));
};
const evalAdaptiveJs = (first, chooseRev, g1, g2, g3, x) => {
  const xf = x[first];
  const rev = (chooseRev >> xf) & 1;
  const second = (first + (rev ? 2 : 1)) % 3;
  const third = (first + (rev ? 1 : 2)) % 3;
  const xs = x[second];
  const xt = x[third];
  const guess = [0, 0, 0];
  guess[first] = (g1 >> xf) & 1;
  guess[second] = (g2 >> (xf | (xs << 1))) & 1;
  guess[third] = (g3 >> (xf | (xs << 1) | (xt << 2))) & 1;
  return guess;
};
const circleRule = (j, a) => (1 - a[(j + 1) % 3]) & a[(j + 2) % 3];

test('#lab/order: Wasm matches independent JS on fixed (5/8), adaptive (3/4), and circleRule (8/8) witnesses', () => {
  for (let x = 0; x < 8; x += 1) {
    const t = targetTriple(triples[x]);
    for (let j = 0; j < 3; j += 1) assert.equal(w.target_bit(j, x), t[j]);
    assert.equal(w.target_mask(x), t[0] | (t[1] << 1) | (t[2] << 2));
  }

  // fixedOrderWitness: order = id, firstGuess = false, secondGuess x0 _ = x0, thirdGuess x0 x1 _ = !x0 && x1
  const fixedPlay = (x) => [0, x[0], (1 - x[0]) & x[1]];
  assert.equal(winCount(fixedPlay), 5);
  assert.equal(respectsFixedOrder([0, 1, 2], fixedPlay), true);
  assert.equal(winsOn([0, 0, 1], fixedPlay([0, 0, 1])), false, 'sampleInputWitnessesLose');
  assert.equal(winsOn([1, 1, 1], fixedPlay([1, 1, 1])), false, 'sampleInputAdaptiveBeatsFixedWitness');

  w.configure(0, 0, 0, 0, 10, w.optimal_third(0, 0), 10, 12);
  assert.equal(w.eval_all(), 5);
  assert.equal(w.optimal_third(0, 0), 68);
  assert.equal(readOut(0, 6)[2], 1, 'respects only perm 0 (0→1→2)');
  for (let x = 0; x < 8; x += 1) {
    const [g, t] = readOut(8 + 4 * x, 4);
    const jsG = fixedPlay(triples[x]);
    assert.equal(g, jsG[0] | (jsG[1] << 1) | (jsG[2] << 2));
    assert.equal(t, w.target_mask(x));
  }

  // adaptiveOrderWitness: first = 0, chooseReverse = x0, firstGuess = 0, secondGuess = 0, thirdGuess x0 xSec _ = xor x0 xSec
  const adaptPlay = (x) => evalAdaptiveJs(0, 2, 0, 0, 102, x);
  assert.equal(winCount(adaptPlay), 6);
  for (const perm of PERMS) assert.equal(respectsFixedOrder(perm, adaptPlay), false, 'respects no fixed order');
  assert.equal(winsOn([0, 0, 1], adaptPlay([0, 0, 1])), false, 'sampleInputWitnessesLose');
  assert.equal(winsOn([1, 1, 1], adaptPlay([1, 1, 1])), true, 'sampleInputAdaptiveBeatsFixedWitness');

  w.configure(1, 0, 2, 0, 0, w.optimal_third(0, 2), 10, 12);
  assert.equal(w.eval_all(), 6);
  assert.equal(w.optimal_third(0, 2), 102);
  assert.equal(readOut(0, 6)[2], 0, 'adaptiveOrderWitness respects no fixed order');
  for (let x = 0; x < 8; x += 1) {
    const [g] = readOut(8 + 4 * x, 4);
    const jsG = adaptPlay(triples[x]);
    assert.equal(g, jsG[0] | (jsG[1] << 1) | (jsG[2] << 2));
  }

  // circleRule + forwardAndReport: wins all 8 inputs (8/8 = 1)
  w.configure(2, 0, 0, 0, 0, 0, 10, 12);
  assert.equal(w.eval_all(), 8);
  const [wc, wm, fm, bm, minOut, maxOut] = readOut(0, 6);
  assert.deepEqual([wc, wm, fm, bm, minOut, maxOut], [8, 255, 0, 0, 1, 1]);
  // Check sampleInputWitnessesLose (x = 4 = (0,0,1)) wins in loop mode with fixed point a = x
  const [lg, lt, lo, la] = readOut(8 + 4 * 4, 4);
  assert.deepEqual([lg, lt, lo, la >> 4, la & 7], [1, 1, 0xff, 1, 4]);
});

test('#lab/order: exhaustive JS verification agrees with Wasm census on 5/8, 3/4, 8/8, and 2-player collapse', () => {
  // Independent exhaustive JS max & count over all 98,304 fixed and 196,608 adaptive strategies
  // (factored by 3rd-player bijection: if players 1 & 2 match on m inputs, best wins = m and 2^(8-m) thirdGuess tables achieve m).
  let fixedMax = 0;
  let fixedAtMax = 0;
  let adaptMax = 0;
  let adaptAtMax = 0;
  for (const first of [0, 1, 2]) {
    for (const chooseRev of [0, 1, 2, 3]) {
      const isFixed = chooseRev === 0 || chooseRev === 3;
      for (const g1 of [0, 1, 2, 3]) {
        for (let g2 = 0; g2 < 16; g2 += 1) {
          let m = 0;
          for (const x of triples) {
            const xf = x[first];
            const rev = (chooseRev >> xf) & 1;
            const second = (first + (rev ? 2 : 1)) % 3;
            const xs = x[second];
            if (((g1 >> xf) & 1) === targetBit(first, x) && ((g2 >> (xf | (xs << 1))) & 1) === targetBit(second, x)) {
              m += 1;
            }
          }
          const ways = 1 << (8 - m);
          if (isFixed) {
            if (m > fixedMax) { fixedMax = m; fixedAtMax = ways; }
            else if (m === fixedMax) fixedAtMax += ways;
          }
          if (m > adaptMax) { adaptMax = m; adaptAtMax = ways; }
          else if (m === adaptMax) adaptAtMax += ways;
        }
      }
    }
  }
  assert.deepEqual([fixedMax, fixedAtMax, adaptMax, adaptAtMax], [5, 96, 6, 12]);

  // Independent check of all 64 circleRule local reactions
  let circleConsistent = 0;
  for (let r = 0; r < 64; r += 1) {
    const fits = triples.filter((a) => [0, 1, 2].every((j) => a[j] === (((r >> (2 * j)) >> circleRule(j, a)) & 1)));
    if (fits.length === 1) circleConsistent += 1;
  }
  assert.equal(circleConsistent, 64);

  // Independent check of all 256 two-player binary processes
  let twoAmo = 0;
  let twoCons = 0;
  let twoNonFixed = 0;
  const pairs = [[0, 0], [1, 0], [0, 1], [1, 1]];
  for (let rule = 0; rule < 256; rule += 1) {
    const w0 = (i) => (rule >> i) & 1;
    const w1 = (i) => (rule >> (4 + i)) & 1;
    let amo = true;
    let cons = true;
    for (let f = 0; f < 16; f += 1) {
      const f0 = f & 3;
      const f1 = (f >> 2) & 3;
      const fits = pairs.filter(([a0, a1], idx) => a0 === ((f0 >> w0(idx)) & 1) && a1 === ((f1 >> w1(idx)) & 1));
      if (fits.length > 1) amo = false;
      if (fits.length !== 1) cons = false;
    }
    if (amo) {
      twoAmo += 1;
      const ord01 = range(4).every((i) => w0(i) === w0(0)) && w1(0) === w1(2) && w1(1) === w1(3);
      const ord10 = range(4).every((i) => w1(i) === w1(0)) && w0(0) === w0(1) && w0(2) === w0(3);
      if (!ord01 && !ord10) twoNonFixed += 1;
    }
    if (cons) twoCons += 1;
  }
  assert.deepEqual([twoAmo, twoCons, twoNonFixed], [12, 12, 0]);

  w.census();
  assert.deepEqual(readOut(0, 12), [5, 98304, 96, 6, 196608, 12, 64, 8, 256, 12, 12, 0]);

  // 2-player interactive witnesses: oneWayBit always 1 outcome; twoPlayerSwap fails AtMostOneOutcome
  for (const r0 of [0, 1, 2, 3]) {
    for (const r1 of [0, 1, 2, 3]) {
      const m = w.two_player_outcomes(0, r0, r1);
      const cnt = (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
      assert.equal(cnt, 1, `oneWayBit (${r0},${r1}) has 1 outcome`);
    }
  }
  assert.equal(w.two_player_outcomes(1, 2, 1), 0, 'twoPlayerSwap COPY/FLIP has 0 outcomes');
  assert.equal(w.two_player_outcomes(1, 2, 2), 9, 'twoPlayerSwap COPY/COPY has 2 outcomes (00 and 11)');
});

test('#lab/order: seeded simulation is deterministic and agrees with hit counts', () => {
  w.configure(0, 0, 0, 0, 10, 68, 10, 12);
  const w1 = w.simulate(1, 4000);
  const [wins1, rounds1, len1, seed1] = readOut(40, 4);
  const hits1 = readHits();
  const tk1 = readTrajK(len1);
  const tw1 = readTrajW(len1);

  assert.equal(w1, wins1);
  assert.equal(rounds1, 4000);
  assert.equal(seed1, 1);
  assert.equal(hits1.reduce((a, b) => a + b, 0), 4000);
  assert.equal(tk1.at(-1), 4000);
  assert.equal(tw1.at(-1), wins1);
  // Wins must equal exact sum of hits over winning inputs (mask = 79)
  const mask = readOut(0, 2)[1];
  assert.equal(wins1, hits1.reduce((sum, h, x) => sum + (((mask >> x) & 1) ? h : 0), 0));

  // Changing seed gives a different draw; returning to seed 1 reproduces bit-for-bit identically
  const w2 = w.simulate(2, 4000);
  const hits2 = readHits();
  assert.notDeepEqual(hits2, hits1);

  const w1Again = w.simulate(1, 4000);
  assert.equal(w1Again, w1);
  assert.deepEqual(readHits(), hits1);
  assert.deepEqual(readTrajK(readOut(40, 4)[2]), tk1);
  assert.deepEqual(readTrajW(readOut(40, 4)[2]), tw1);
  assert.ok(w2 >= 0 && w2 <= 4000);

  // Loop switch wins every single simulated round (4,000 / 4,000 = 100%)
  w.configure(2, 0, 0, 0, 0, 0, 10, 12);
  assert.equal(w.simulate(1, 4000), 4000);
});

test('#lab/order keeps to site rules, strict CSP, and honest wording', () => {
  for (const name of ['index.html', 'app.js']) assert.ok(!text(name).includes('lab_order'), `${name} must not mention this page`);
  const page = text('lab_order.js');
  assert.ok(!/\.style\b|innerHTML|\beval\(|setInterval/.test(page), 'no inline styles, no innerHTML, no polling');
  assert.ok(!/^import /m.test(page), 'no static top-level import');
  assert.ok(!/@keyframes|gradient|font-family:(?!var\(--font\))/.test(text('lab_order.css')));
  assert.ok(page.includes('Nobody knows a device that does this.'), 'must state nobody knows a device that does this');
  assert.match(page, /No Lean proof covers the Wasm code or the sampled runs/);
  assert.match(page, /Evidence grade E0/);
  assert.doesNotMatch(page, /\bnovel\b|\bnew result\b|\bunique\b|breakthrough|revolutionary|gravity from information|first (formal|machine|ever|proof)|PP-\d|—/i);
});

test('#lab/order in Chrome: fixed 5/8, adaptive 3/4, loop 8/8, deterministic seeds, custom rules, 2-player collapse', async (t) => {
  await visitLab(t, '#lab/order', `get('or-net')?.querySelector('.or-node') && get('or-gauge')?.querySelector('.or-curve') && get('or-census')`, `
    const facts = () => ['exact', 'sampled', 'ceiling', 'respects', 'seed', 'outcomes'].map((id) => value('or-' + id));
    const seen = {};
    seen.fixed = [facts(), value('or-seed-badge'), value('or-message'), get('or-loop-note').textContent];
    await press('or-new-seed');
    seen.seed2 = [value('or-seed-badge'), value('or-sampled')];
    await press('or-reset-seed');
    seen.seed1Again = [value('or-seed-badge'), value('or-sampled')];
    await press('or-preset-adaptive');
    await press('or-wit-111');
    seen.adaptive = [facts(), value('or-message')];
    await press('or-preset-loop');
    await press('or-wit-001');
    seen.loop = [facts(), get('or-loop-note').classList.contains('is-active'), value('or-message')];
    await press('or-mode-0');
    await press('or-first-1');
    await press('or-g1-3');
    seen.custom = [value('or-exact'), document.querySelectorAll('.lk-cases .is-on').length];
    await key(get('or-node-0'), 'Enter');
    seen.node = [get('or-node-0').getAttribute('aria-label'), document.activeElement.id];
    await press('or-tworule-1');
    await press('or-twor0-2');
    await press('or-twor1-1');
    seen.twoZero = value('or-two-out');
    await press('or-twor1-2');
    seen.twoTwo = value('or-two-out');
    await press('or-tworule-0');
    seen.twoOne = value('or-two-out');
    // Return to adaptive witness for final steady state
    await press('or-preset-adaptive');
    return seen;`, (seen) => {
    assert.equal(seen.fixed[0][0], '5/8 (62.5%)');
    assert.equal(seen.fixed[0][2], '≤ 5/8 (62.5%)');
    assert.equal(seen.fixed[0][3], 'YES (0→1→2)');
    assert.equal(seen.fixed[1], 'SEED 1');
    assert.match(seen.fixed[3], /Nobody knows a device that does this\./);
    assert.equal(seen.seed2[0], 'SEED 2');
    assert.equal(seen.seed1Again[0], 'SEED 1');
    assert.equal(seen.seed1Again[1], seen.fixed[0][1], 'same seed gives exact same sampled rate');
    assert.equal(seen.adaptive[0][0], '6/8 (75.0%)');
    assert.equal(seen.adaptive[0][2], '≤ 3/4 (75.0%)');
    assert.equal(seen.adaptive[0][3], 'NO (0 of 6)');
    assert.match(seen.adaptive[1], /On x = \(1,1,1\).*\(win\)/);
    assert.equal(seen.loop[0][0], '8/8 (100.0%)');
    assert.equal(seen.loop[0][1], '100.0% (4,000/4,000)');
    assert.equal(seen.loop[0][5], '1/1 (64/64 ok)');
    assert.equal(seen.loop[1], true);
    assert.match(seen.loop[2], /Nobody knows a device that does this\..*On x = \(0,0,1\).*\(win\)/);
    assert.equal(seen.custom[1], 0);
    assert.equal(seen.node[1], 'or-node-0');
    assert.match(seen.twoZero, /0 outcomes: contradiction/);
    assert.match(seen.twoTwo, /2 outcomes \(00, 11\)/);
    assert.match(seen.twoOne, /oneWayBit.*1 outcome/);
  });
});
