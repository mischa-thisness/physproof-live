// riscv.wasm, the emulator behind #os and #lab/core, follows the instruction-set model of physproof-system step by step.
// The fixture has programs and what the Lean model `PhysProofISA.Stage3Isa.stepStage3` does with them, in the format of
// `scripts/lockstep/README.md` of physproof-system (`lake exe lockstep_trace lean-isa FILE` in `silicon/` wrote the traces):
// the fixed programs of that test, 100 random ones and the five images of the operating system.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';

const RAM_BYTES = 65536;
const ORIGIN = 0x80000000;
const CSRS = ['mstatus', 'mtvec', 'mepc', 'mcause', 'mtval', 'mscratch', 'mcycle', 'minstret', 'menvcfg', 'satp', 'pmpcfg0', ...Array.from({ length: 8 }, (_, i) => `pmpaddr${i}`), 'stvec', 'sscratch', 'sepc', 'scause', 'stval', 'senvcfg', 'priv'];
const [MCYCLE, MINSTRET] = [CSRS.indexOf('mcycle'), CSRS.indexOf('minstret')];
const hex = (value) => value.toString(16);

const lines = gunzipSync(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'riscv_model.txt.gz'))).toString().trimEnd().split('\n');
const middle = lines.indexOf('# traces');
const programs = [];
for (const line of lines.slice(0, middle)) {
  const [first, ...words] = line.split(' ');
  if (first === 'program') programs.push({ name: words[0], image: new Uint8Array(RAM_BYTES), steps: [] });
  else if (first.startsWith('@')) {
    const view = new DataView(programs.at(-1).image.buffer, parseInt(first.slice(1), 16) - ORIGIN);
    words.forEach((word, i) => view.setUint32(4 * i, parseInt(word, 16), true));
  }
}
let traced = -1;
for (const line of lines.slice(middle + 1)) {
  if (line.startsWith('program ')) assert.equal(line.slice(8), programs[++traced].name);
  else if (!/^(#|end )/.test(line)) programs[traced].steps.push(line);
}

test('riscv.wasm does what the Lean model does, step by step, in every mode', async () => {
  const bytes = fs.readFileSync(path.join(import.meta.dirname, '..', 'public', 'riscv.wasm'));
  const emulator = (await WebAssembly.instantiate(bytes)).instance.exports;
  const { buffer } = emulator.memory;
  const snapshot = new DataView(buffer, emulator.snapshot_ptr(), 440);
  const registers = new BigUint64Array(buffer, emulator.snapshot_ptr(), 32);
  const csrs = new BigUint64Array(buffer, emulator.csrs_ptr(), CSRS.length);
  const rows = new BigUint64Array(buffer, emulator.dram_ptr(), RAM_BYTES / 8);
  const uart = new Uint8Array(buffer, emulator.uart_ptr(), 1);
  const state = () => {
    emulator.csrs_ptr();
    return { pc: snapshot.getBigUint64(256, true), registers: registers.slice(), csrs: csrs.slice() };
  };
  let steps = 0;
  let withoutHandler = 0;
  const causes = new Set();
  const modes = new Set();
  for (const program of programs) {
    new Uint8Array(buffer, emulator.dram_ptr(), RAM_BYTES).set(program.image);
    emulator.reset();
    let before = state();
    for (const [n, line] of program.steps.entries()) {
      const wanted = line.split(' ');
      const trap = wanted.find((field) => field.startsWith('trap='));
      // Only a store changes memory. The whole of it is compared for those, and at the end.
      const memory = !trap && (parseInt(wanted[1], 16) & 0x7f) === 0x23 ? rows.slice() : null;
      snapshot.setUint32(392, 0, true);
      emulator.step(1);
      steps++;
      const after = state();
      const got = [];
      if (trap) got.push(`trap=${after.csrs[3]}:${hex(after.csrs[4])}`);
      if (snapshot.getUint32(388, true)) {
        // The emulator stops at an exception without a handler, and the model goes on at address 0.
        assert.deepEqual([program.name, n, got[0], after.csrs[1]], [program.name, n, trap, 0n]);
        withoutHandler++;
        break;
      }
      if (after.pc !== BigInt.asUintN(64, before.pc + 4n)) got.push(`pc=${hex(after.pc)}`);
      after.registers.forEach((value, i) => value !== before.registers[i] && got.push(`x${i}=${hex(value)}`));
      after.csrs.forEach((value, i) => value !== before.csrs[i] && i !== MCYCLE && i !== MINSTRET && got.push(`${CSRS[i]}=${hex(value)}`));
      memory?.forEach((value, i) => value !== rows[i] && got.push(`[${hex(ORIGIN + 8 * i)}]=${hex(rows[i])}`));
      if (snapshot.getUint32(392, true)) got.push(`uart=${hex(uart[0])}`);
      const word = wanted[1] === '-' ? '-' : hex(snapshot.getUint32(376, true)).padStart(8, '0');
      const line2 = [hex(before.pc), word, `${before.csrs.at(-1)}`, ...got.sort()].join(' ');
      assert.equal(line2, [...wanted.slice(0, 3), ...wanted.slice(3).sort()].join(' '), `${program.name}, step ${n}`);
      modes.add(wanted[2]);
      if (trap) causes.add(Number(after.csrs[3]));
      before = after;
    }
  }
  assert.ok(steps > 60_000, `only ${steps} steps`);
  assert.equal(withoutHandler, 5);
  assert.deepEqual([...modes].sort(), ['0', '1', '3']);
  assert.deepEqual([...causes].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 15]);
});
