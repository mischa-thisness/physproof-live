import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  PROGRAMS, TILE_PROOF_KEY, bandSpacing, carry, clockAfter, countMisfits, digit, layoutEnergy, lcm,
  parseProgram, runProgram, tileRows, traceProgram, waveEnergy,
} from '../public/lab_gap.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const EMOJI_RE = /\p{Extended_Pictographic}/u;
const sumMisfits = (R, closed) => R.reduce((n, _, y) => n + countMisfits(R, y, closed), 0);
const program = (name) => parseProgram(PROGRAMS.find((p) => p[0] === name)[1]).lines;

test('lab_gap programs: every sample parses and ends the way the panel says', () => {
  const outcomes = PROGRAMS.map(([name, text]) => {
    const { lines, errors } = parseProgram(text);
    assert.deepEqual(errors, [], name);
    const { kind, T } = runProgram(lines);
    return [name, kind, T];
  });
  assert.deepEqual(outcomes, [
    ['Count to three', 'stops', 3],
    ['Up and back down', 'stops', 5],
    ['Move A into B', 'stops', 7],
    ['Double', 'stops', 5],
    ['Round in circles', 'loops', 2],
    ['Count forever', 'nostop', undefined],
    ['Collatz from 3', 'stops', 160],
  ]);
  for (const bad of ['', 'x', '1: jump', '1: add A, go to 9', '1: stop\n1: stop']) {
    assert.ok(parseProgram(bad).errors.length, `must reject ${JSON.stringify(bad)}`);
  }
});

test('lab_gap tiles: a stopping run closes with no misfit, and nothing else does', () => {
  // The digits, straight from the Lean definitions, on a row of width 4^(T+1) with exact integers.
  const D = (W, S, x) => ((x + 1n) * S) / W - (x * S) / W;
  for (const [name] of PROGRAMS.slice(0, 4)) {
    const P = program(name);
    const { T } = runProgram(P);
    const cfg = traceProgram(P, T + 2);
    const R = tileRows(P, cfg.slice(0, T + 1));
    assert.equal(sumMisfits(R, true), 0, `${name}: the closed pattern keeps every rule`);
    assert.ok(sumMisfits(tileRows(P, cfg.slice(0, T)), true) > 0, `${name}: closing one row early must fail`);

    const W = 4n ** BigInt(T + 1);
    const clock = [W];
    for (let y = 0; y <= T; y++) clock.push(3n * clock[y] <= 4n * W ? (3n * clock[y]) / 2n : (3n * clock[y]) / 4n);
    const sum = (k, y) => (k ? W / 2n ** BigInt(cfg[y].v[k - 1]) : clock[y]);
    for (let y = 0; y <= T; y++) {
      for (let k = 0; k < 3; k++) {
        const [p, q] = R[y].f[k].map(BigInt);
        for (let x = 0; x < Math.min(Number(W), 2 * R[y].W); x++) {
          const X = BigInt(x);
          const c = p * ((X * sum(k, y)) / W) + 3n - q * ((X * sum(k, y + 1)) / W);
          assert.equal(digit(R[y].W, R[y].S[k], x % R[y].W), Number(D(W, sum(k, y), X)), `${name} row ${y} strip ${k} digit ${x}`);
          assert.equal(carry(R[y], k, x), Number(c), `${name} row ${y} strip ${k} carry ${x}`);
          assert.ok(c >= 0n && c <= 7n, 'a carry has eight values');
        }
      }
    }
  }
  for (const name of ['Round in circles', 'Count forever', 'Collatz from 3']) {
    const P = program(name);
    const R = tileRows(P, traceProgram(P, 9));
    assert.equal(sumMisfits(R, false), 0, `${name}: the open rows are fine`);
    assert.ok(sumMisfits(R, true) > 0, `${name}: forcing the ends together must fail`);
  }
});

test('lab_gap energies: clock, spin waves and the 3 x 3 sample', () => {
  for (let n = 1; n <= 300; n++) {
    const { m, v } = clockAfter(n);
    assert.ok(v >= 1 && v < 2, 'the clock stays in [1, 2)');
    assert.notEqual(3n ** BigInt(n), 2n ** BigInt(m), 'a power of 3 is never a power of 2');
  }
  assert.equal(clockAfter(12).v.toFixed(5), (3 ** 12 / 2 ** 19).toFixed(5));
  assert.equal(waveEnergy(24, 0), 0);
  assert.ok(Math.abs(waveEnergy(24, 12) - 2) < 1e-12);
  assert.ok(bandSpacing(24) > bandSpacing(192) && bandSpacing(192) > bandSpacing(1920) && bandSpacing(1920) < 0.002);
  assert.equal(lcm(64, 12), 192);

  const seen = new Map();
  for (let m = 0; m < 4 ** 9; m++) {
    const e = Math.abs(layoutEnergy(Array.from({ length: 9 }, (_, i) => ((m >> (2 * i)) & 3) - 1))).toFixed(6);
    seen.set(e, (seen.get(e) || 0) + 1);
  }
  const values = [...seen.keys()].map(Number).sort((a, b) => a - b);
  assert.equal(seen.get('0.000000'), 7, 'the empty sample and six perfect ones');
  assert.equal(values[1].toFixed(6), (6 - 2 * Math.SQRT2).toFixed(6), 'nothing sits below 6 - 2 sqrt 2');
  assert.equal([...seen.values()].reduce((a, b) => a + b), 262144);
});

test('lab_gap module: lazy, strict CSP, OLED black, no emojis, no keyframes, honest about its limits', () => {
  const js = read('public/lab_gap.js');
  const css = read('public/lab_gap.css');
  const lab = read('public/lab.js');
  for (const cold of ['public/index.html', 'public/app.js']) {
    assert.ok(!read(cold).includes('lab_gap'), `${cold} must not mention lab_gap (+0 B on the first visit)`);
  }
  assert.ok(lab.includes('lab-tab-gap') && lab.includes('./lab_gap.js'));
  assert.ok(!/\.style\.|innerHTML\s*=/.test(js), 'no inline styles and no innerHTML');
  assert.ok(!EMOJI_RE.test(js) && !EMOJI_RE.test(css), 'no emojis');
  assert.ok(css.includes('#000000') && !css.includes('@keyframes'));
  assert.ok(js.includes('prefers-reduced-motion'));
  for (const must of ['theorem gapped_or_gapless_undecidable', 'theorem exists_gapped_not_certified', 'is not proved here', 'What it does not say', 'worked out by hand, not checked by Lean']) {
    assert.ok(js.includes(must), `the panel must keep: ${must}`);
  }
  const tips = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  for (const key of ['lab-tab-gap', 'lab.gap.scope']) {
    assert.ok(lab.includes(`'${key}'`) && tips.includes(`${key}\x1f`), `tips.wasm must explain ${key}`);
  }
  // The proof button is offered only for a proof that the site really serves.
  const listed = JSON.parse(read('public/data/proofs.json')).proofs.find((p) => p.key === TILE_PROOF_KEY);
  if (listed) assert.equal(listed.decl, 'PhysProof.SpectralGap.tiles_iff_halts');
});
