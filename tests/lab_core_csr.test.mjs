// Control registers and exceptions on #lab/core. The rest of the page is in lab_core.test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { CSRS, createMachine } from '../public/core64.js';
import { PROGRAMS } from '../public/core64_programs.js';
import { assemble } from '../public/rv64_asm.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const machine = await createMachine(fs.readFileSync(path.join(PUB, 'core64.wasm')), fs.readFileSync(path.join(PUB, 'riscv.wasm')));
const [HALTED, UNSUPPORTED] = [5, 7];

function run(source, limit = 100_000) {
  const program = assemble(source);
  assert.deepEqual(program.errors, []);
  machine.load(program.bytes);
  while (!machine.stopped() && machine.state.instructions < limit) machine.instruction();
  assert.deepEqual([machine.state.difference, machine.memoryDifference()], [null, -1]);
  return Buffer.from(machine.takeOutput()).toString();
}
const csr = (name) => machine.csrs[CSRS.indexOf(name)];

test('#lab/core: the examples with a handler do what they say', () => {
  const source = (wanted) => PROGRAMS.find(({ key }) => key === wanted).source;
  assert.equal(run(source('emulate')), '7 has 3 ones\n255 has 8 ones\n1000 has 6 ones\n123456789 has 16 ones\n18446744073709551615 has 64 ones\n');
  assert.equal(machine.state.phase, HALTED);
  assert.equal(run(source('causes')), 'b\n3\n2\n5\n7\n0\n');
  assert.equal(machine.registers[13], 6n);
  assert.equal(machine.state.phase, HALTED);
});

test('the page calls a word .word exactly where the processor has no such instruction', () => {
  const bytes = new Uint8Array(4);
  let state = 1n;
  let unknown = 0;
  for (let n = 0; n < 40_000; n++) {
    state = (state * 6364136223846793005n + 1442695040888963407n) & 0xffffffffffffffffn;
    // Any word with an opcode that the processor uses, and few bits above for half of them.
    const opcode = [0x33, 0x3b, 0x13, 0x1b, 0x03, 0x23, 0x63, 0x67, 0x0f, 0x73][n % 10];
    const word = ((Number(state >> 32n) & (n % 20 < 10 ? 0xffffff80 : 0x43ffff80)) | opcode) >>> 0;
    if (opcode === 0x73 && (word >> 12) & 7) continue; // depends on the control register
    new DataView(bytes.buffer).setUint32(0, word, true);
    machine.load(bytes);
    machine.instruction();
    const illegal = machine.state.unhandled && machine.state.cause === 2;
    unknown += illegal;
    assert.equal(machine.disassemble(word).startsWith('.word'), illegal, `${word.toString(16)} ${machine.disassemble(word)}`);
  }
  assert.ok(unknown > 5000 && unknown < 35_000);
  // A .word behind an instruction is listed as one.
  assert.deepEqual([...assemble('nop\n.word 0x60251513\nnop\n.dword 1\n.word 5').lines], [[0x80000000, 1], [0x80000004, 2], [0x80000008, 3]]);
});

test('#lab/core: an exception saves what the RISC-V specification says, in 4 cycles, and mret takes it back', () => {
  run(`la t0, handler
    csrw mtvec, t0
    csrsi mstatus, 8        # MIE = 1
    ecall
    wfi
    handler: wfi`);
  assert.deepEqual(['mcause', 'mtval', 'mepc'].map(csr), [11n, 0n, 0x80000010n]);
  assert.equal(csr('mstatus') & 0x1888n, 0x1880n, 'MPP = 3, MPIE = 1, MIE = 0');
  assert.deepEqual([csr('mcycle'), csr('minstret')], [6n, 5n]);
  assert.equal(machine.state.cycles, 5 * 3 + 4);

  // Behind the mret the mode is user mode. With translation switched on the circuit stops there.
  run('la t0, there\ncsrw mepc, t0\nli t0, 1\nslli t0, t0, 63\ncsrw satp, t0\nli t0, 0x1880\ncsrw mstatus, t0\nmret\nthere: mret\nwfi');
  assert.equal(machine.state.phase, UNSUPPORTED);
  assert.equal(csr('mode'), 0n);
  assert.equal(csr('mstatus') & 0x1888n, 0x88n, 'MIE = MPIE = 1 after the first mret, and MPP = 0');
});

test('#lab/core: one wrong bit in any control register is noticed', async (t) => {
  let wrong = -1;
  // An emulator that shows one control register with a wrong bit.
  const instantiate = WebAssembly.instantiate;
  t.after(() => { WebAssembly.instantiate = instantiate; });
  WebAssembly.instantiate = async (...given) => {
    const result = await instantiate(...given);
    const { exports } = result.instance;
    if (!exports.csrs_ptr) return result;
    const csrs_ptr = () => {
      const pointer = exports.csrs_ptr();
      if (wrong >= 0) new BigUint64Array(exports.memory.buffer, pointer, CSRS.length)[wrong] ^= 1n;
      return pointer;
    };
    return { instance: { exports: { ...exports, csrs_ptr } } };
  };
  const other = await createMachine(fs.readFileSync(path.join(PUB, 'core64.wasm')), fs.readFileSync(path.join(PUB, 'riscv.wasm')));
  const program = assemble('nop\nnop\nwfi').bytes;
  for (const [n, name] of [[-1, 'none'], ...CSRS.entries()]) {
    wrong = -1;
    other.load(program);
    wrong = n;
    other.instruction();
    assert.equal(other.state.difference !== null, n >= 0, name);
  }
});

test('#lab/core in Chrome: the page shows control registers and explains an exception', async (t) => {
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
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/core` });
  const seen = await cdp.evalJs(`(async () => {
    const until = async (ready) => { for (let i = 0; i < 400 && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); };
    const get = (id) => document.getElementById(id);
    const sentence = () => get('cr-sentence').textContent;
    const click = (id, n = 1) => { for (let i = 0; i < n; i++) get(id).click(); return sentence(); };
    const control = () => Object.fromEntries([...get('cr-control').children].map((cell) => [...cell.children].map((part) => part.textContent)));
    const type = (program) => { get('cr-editor').value = program; get('cr-editor').dispatchEvent(new Event('input')); };
    await until(() => get('cr-run'));
    const out = {};
    type('la t0, handler\\ncsrw mtvec, t0\\necall\\nhandler: mret');
    click('cr-instruction', 2);
    out.write = click('cr-cycle', 2);
    click('cr-cycle');
    out.exception = click('cr-cycle', 2);
    out.prepare = click('cr-cycle');
    out.phase = document.querySelector('.cr-phase.active').textContent;
    click('cr-cycle');
    out.control = control();
    out.back = click('cr-cycle', 2);
    type('li t0, 1\\nslli t0, t0, 63\\ncsrw satp, t0\\nli t0, 0x21800\\ncsrw mstatus, t0\\nli t0, 0x1800\\ncsrc mstatus, t0\\nwfi');
    get('cr-run').click();
    await until(() => get('cr-status').innerText.includes('STOPPED'));
    out.lacks = get('cr-status').innerText;
    type('ebreak');
    get('cr-run').click();
    await until(() => get('cr-status').innerText.includes('EXCEPTION'));
    out.unhandled = get('cr-status').innerText + sentence();
    const view = get('lab-view');
    out.overflow = view.scrollWidth - view.clientWidth;
    return out;
  })()`);
  assert.equal(seen.write, 'Execute: the value 0x0 of mtvec goes nowhere, because zero always stays 0, and 0x80000010 is written to mtvec.');
  assert.equal(seen.exception, 'Execute: this is an exception. The instruction changes nothing, and the next cycle prepares the handler.');
  assert.equal(seen.prepare, 'Exception: cause 11 (call to the system (ecall) from machine mode) goes to mcause, 0x0 to mtval and 0x8000000c to mepc. The handler starts at the address in mtvec, 0x80000010.');
  assert.equal(seen.phase, 'EXCEPTION');
  assert.deepEqual(seen.control, { mode: 'machine mode', mstatus: '0xa00001800', mtvec: '0x80000010', mepc: '0x8000000c', mcause: '0xb', mtval: '0', mscratch: '0', mcycle: '4', minstret: '3' });
  assert.equal(seen.back, 'Execute: back from the exception. The program goes on at 0x8000000c.');
  assert.match(seen.lacks, /STOPPED: NO ADDRESS TRANSLATION[^]*The program has switched on address translation for its data\. This circuit does not have that yet\. All registers and all 64 KB of memory agree/);
  assert.match(seen.unhandled, /STOPPED AT AN EXCEPTION[^]*Cause: breakpoint \(ebreak\), value 0x0\. The program has set no handler in mtvec\.[^]*would go on at address 0/);
  assert.equal(seen.overflow, 0);
});
