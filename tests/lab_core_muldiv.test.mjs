// Multiplication and division on #lab/core. The rest of the page is in lab_core.test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createMachine } from '../public/core64.js';
import { PROGRAMS } from '../public/core64_programs.js';
import { assemble } from '../public/rv64_asm.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const machine = await createMachine(fs.readFileSync(path.join(PUB, 'core64.wasm')), fs.readFileSync(path.join(PUB, 'riscv.wasm')));
const HALTED = 5;

function run(source) {
  const program = assemble(source);
  assert.deepEqual(program.errors, []);
  machine.load(program.bytes);
  while (!machine.stopped() && machine.state.instructions < 1_000_000) machine.instruction();
  const { phase, difference } = machine.state;
  assert.deepEqual([phase, difference, machine.memoryDifference()], [HALTED, null, -1]);
  return Buffer.from(machine.takeOutput()).toString();
}

const signed = (x) => BigInt.asIntN(64, x);
const unsigned = (x) => BigInt.asUintN(64, x);
const word = (x) => BigInt.asIntN(32, x);
const unsignedWord = (x) => BigInt.asUintN(32, x);
const divide = (x, y) => (y ? x / y : -1n);
const remainder = (x, y) => (y ? x % y : x);
// What the RISC-V specification says, with exact integers. BigInt rounds a quotient towards zero, as RISC-V does.
const MEANING = {
  mul: (a, b) => a * b,
  mulh: (a, b) => (signed(a) * signed(b)) >> 64n,
  mulhsu: (a, b) => (signed(a) * b) >> 64n,
  mulhu: (a, b) => (a * b) >> 64n,
  div: (a, b) => divide(signed(a), signed(b)),
  divu: divide,
  rem: (a, b) => remainder(signed(a), signed(b)),
  remu: remainder,
  mulw: (a, b) => word(a * b),
  divw: (a, b) => word(divide(word(a), word(b))),
  divuw: (a, b) => word(divide(unsignedWord(a), unsignedWord(b))),
  remw: (a, b) => word(remainder(word(a), word(b))),
  remuw: (a, b) => word(remainder(unsignedWord(a), unsignedWord(b))),
};

test('rv64_asm.js gives the same words for the M extension as LLVM', () => {
  // llvm-mc -triple=riscv64 -mattr=+m,-relax,-c (LLVM 18)
  const statements = `
    02c58533 mul a0, a1, a2
    027312b3 mulh t0, t1, t2
    0349a933 mulhsu s2, s3, s4
    027332b3 mulhu x5, x6, x7
    022241b3 div gp, tp, sp
    028050b3 divu ra, zero, fp
    03eeee33 rem t3, t4, t5
    03adffb3 remu t6, s11, s10
    02f808bb mulw a7, a6, a5
    02e4c43b divw s0, s1, a4
    02c5d53b divuw a0, a1, a2
    02c5e53b remw a0, a1, a2
    02c5f53b remuw a0, a1, a2`.trim().split('\n').map((line) => /^\s*([\da-f]{8}) (.*)$/.exec(line).slice(1));
  const { bytes, errors } = assemble(statements.map(([, statement]) => statement).join('\n'));
  assert.deepEqual(errors, []);
  const view = new DataView(bytes.buffer);
  assert.deepEqual(statements.map((_, i) => view.getUint32(4 * i, true).toString(16).padStart(8, '0')), statements.map(([expected]) => expected));
  assert.deepEqual(statements.map(([, statement]) => statement.split(' ')[0]).sort(), Object.keys(MEANING).sort());
});

test('#lab/core: the circuit multiplies and divides exactly, in 68 cycles whatever the numbers', () => {
  let seed = 7n;
  const random = () => (seed = unsigned(seed * 6364136223846793005n + 1442695040888963407n)) >> (seed & 63n);
  const corners = [0n, 1n, 2n, 7n, (1n << 31n) - 1n, 1n << 31n, (1n << 32n) - 1n, 1n << 32n, (1n << 63n) - 1n, 1n << 63n, (1n << 64n) - 1n, (1n << 64n) - (1n << 31n)];
  const pairs = [...corners.flatMap((a) => corners.map((b) => [a, b])), ...Array.from({ length: 200 }, () => [random(), random()])];
  const names = Object.keys(MEANING);
  const results = [18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30]; // the register for each instruction
  for (const [a, b] of pairs) {
    const { bytes, errors } = assemble(`la s0, numbers\nld a1, 0(s0)\nld a2, 8(s0)\n${names.map((name, i) => `${name} x${results[i]}, a1, a2`).join('\n')}\nwfi\n.align 3\nnumbers: .dword ${a}, ${b}`);
    assert.deepEqual(errors, []);
    machine.load(bytes);
    for (let i = 0; i < 4; i++) machine.instruction();
    for (const [i, name] of names.entries()) {
      const before = machine.state.cycles;
      machine.instruction();
      assert.deepEqual([name, a, b, machine.registers[results[i]], machine.state.cycles - before], [name, a, b, unsigned(MEANING[name](a, b)), 68]);
    }
    assert.equal(machine.state.difference, null);
  }
});

test('#lab/core prints 200 digits of pi, and a division by zero gives what the page says', () => {
  const source = (wanted) => PROGRAMS.find(({ key }) => key === wanted).source;
  // Machin's formula with 20 spare digits
  const one = 10n ** 220n;
  const arctan = (x) => {
    let sum = 0n;
    for (let n = 1n, power = one / x; power; n += 2n, power /= -x * x) sum += power / n;
    return sum;
  };
  const digits = `${(16n * arctan(5n) - 4n * arctan(239n)) / 10n ** 21n}`;
  assert.equal(digits.length, 200);
  assert.equal(run(source('pi')).replaceAll('\n', ''), `3.${digits.slice(1)}`);
  run(source('division'));
  assert.deepEqual([...machine.registers].slice(10, 17).map(signed), [-1n, 7n, -(1n << 63n), 0n, -3n, -1n, 1n << 62n]);
});

test('#lab/core in Chrome: the page explains the rounds of a multiplication and a division', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/core` });
  const seen = await cdp.evalJs(`(async () => {
    const until = async (ready) => { for (let i = 0; i < 400 && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); };
    const get = (id) => document.getElementById(id);
    const cycles = (n) => { for (let i = 0; i < n; i++) get('cr-cycle').click(); return get('cr-sentence').textContent; };
    const phase = () => document.querySelector('.cr-phase.active').textContent;
    await until(() => get('cr-run'));
    get('cr-editor').value = 'li a0, -6\\nli a1, 7\\nmul a2, a0, a1\\ndivu a3, a1, a0\\nwfi';
    get('cr-editor').dispatchEvent(new Event('input'));
    const out = {};
    out.start = cycles(8);
    out.first = cycles(1);
    out.phase = phase();
    document.querySelector('.cr-wires > summary').click();
    await until(() => document.querySelector('.cr-wire-value').textContent);
    out.wire = [...document.querySelectorAll('.cr-wire-cell')].map((cell) => cell.innerText).find((text) => text.startsWith('md_sum'));
    out.last = cycles(64);
    get('cr-instruction').click();
    out.divide = cycles(3);
    get('cr-run').click();
    await until(() => get('cr-status').innerText.includes('FINISHED'));
    out.status = get('cr-status').innerText;
    out.registers = [...document.querySelectorAll('.cr-gpr .cr-register')].slice(12, 14).map((cell) => cell.innerText.replace(/\\s+/g, ' '));
    return out;
  })()`);
  assert.equal(seen.start, 'Execute: the unit for multiplication and division takes the absolute values of both numbers. 64 rounds with one bit each follow.');
  assert.equal(seen.first, 'Round 1 of 64: the lowest bit of a is 0, so nothing is added to hi. Then hi and a move one place to the right.');
  assert.equal(seen.phase, 'MULTIPLY OR DIVIDE');
  assert.match(seen.wire, /^md_sum\[65\]\s*0x0$/);
  assert.equal(seen.last, 'Last cycle: the result 0xffffffffffffffd6, with its sign, goes to a2.');
  assert.equal(seen.divide, 'Round 1 of 64: the divisor 0xfffffffffffffffa does not fit into 0x0. The next bit of the quotient is 0.');
  assert.match(seen.status, /All registers and all 64 KB of memory agree[^]*5 instructions · 145 clock cycles/);
  assert.deepEqual(seen.registers, ['a2 0xffffffffffffffd6', 'a3 0']);
});
