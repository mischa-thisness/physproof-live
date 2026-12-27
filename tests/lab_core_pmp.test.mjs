// User mode and memory protection on #lab/core. The rest of the page is in lab_core.test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { CSRS, createMachine, protectedRanges } from '../public/core64.js';
import { PROGRAMS } from '../public/core64_programs.js';
import { assemble } from '../public/rv64_asm.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const IMAGES = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'os_images.json'), 'utf8'));
const machine = await createMachine(fs.readFileSync(path.join(PUB, 'core64.wasm')), fs.readFileSync(path.join(PUB, 'riscv.wasm')));
const HALTED = 5;

function build(source) {
  const program = assemble(source);
  assert.deepEqual(program.errors, []);
  return program.bytes;
}
function run(bytes) {
  machine.load(bytes);
  while (!machine.stopped() && machine.state.instructions < 2000) machine.instruction();
  assert.deepEqual([machine.state.phase, machine.state.difference, machine.memoryDifference()], [HALTED, null, -1]);
  return Buffer.from(machine.takeOutput()).toString();
}
const csr = (name) => machine.csrs[CSRS.indexOf(name)];
const example = (wanted) => build(PROGRAMS.find(({ key }) => key === wanted).source);

test('#lab/core: the two programs of the operating system are its images, word for word, and give their messages', () => {
  const expected = { isolation: ['PMP_OK\n', 45n], microkernel: ['SYS_OK\n', 131n] };
  for (const [key, [message, instructions]] of Object.entries(expected)) {
    const bytes = example(key);
    const words = [...new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)].map((word) => word.toString(16).padStart(8, '0'));
    const { kernel, user } = IMAGES[key];
    const gap = Array(0x800 - kernel.length).fill('00000000');
    assert.deepEqual(words, [...kernel, ...gap, ...user], key);
    assert.equal(run(bytes), message);
    assert.equal(csr('mcycle'), instructions);
    assert.deepEqual([csr('mcause'), csr('mtval')], [5n, 0x80001000n], 'the secret was refused');
    // The secret is still there, and the user program did not get it.
    assert.ok(!machine.registers.includes(0xa5n));
  }
});

test('#lab/core: the kernel encrypts only once and refuses other calls', () => {
  const kernel = PROGRAMS.find(({ key }) => key === 'microkernel').source.split('.balign')[0];
  const user = (code) => build(`${kernel}.balign 0x2000\n${code}\nli a0, 0\nlb a0, 0(a0)`);
  assert.equal(run(user('li a7, 2\nli a0, 9\necall\nmv s0, a0\nli a0, 9\necall\nmv s1, a0\nli a7, 3\necall\nmv s2, a0')), '_OK\n');
  const minusOne = (1n << 64n) - 1n;
  assert.deepEqual([machine.registers[8], machine.registers[9], machine.registers[18]], [0x53n, minusOne, minusOne]);
});

test('#lab/core: the ranges on the page are those that the circuit protects', () => {
  const start = 0x80004000n;
  const at = start >> 2n;
  // [kind, address] of two entries, tried as entries 1 and 2
  const cases = [[[2, at + 1n], [0, 0n]], [[3, at], [0, 0n]], [[3, at | 3n], [2, at + 9n]], [[0, at + 1n], [1, at + 4n]], [[1, at + 2n], [1, at + 5n]], [[0, at + 4n], [1, at + 2n]]];
  const readable = (address) => {
    machine.load(build(`
      la t0, stop
      csrw mtvec, t0
      la t0, values
      ld t1, 0(t0)
      csrw pmpaddr1, t1
      ld t1, 8(t0)
      csrw pmpaddr2, t1
      ld t1, 16(t0)
      csrw pmpcfg0, t1
      li t0, 0x21800
      csrw mstatus, t0
      li t0, 0x1800
      csrc mstatus, t0          # loads and stores with the rights of user mode
      li t0, ${address}
      lb a0, 0(t0)
      li a1, 1
      stop: wfi
      .align 3
      values: .dword ${values.join()}`));
    while (!machine.stopped()) machine.instruction();
    assert.equal(machine.state.difference, null);
    return machine.registers[11] === 1n;
  };
  let values = [];
  for (const [first, second] of cases) {
    const config = BigInt((first[0] << 3) | 1) << 8n | BigInt((second[0] << 3) | 1) << 16n;
    values = [first[1], second[1], config];
    const ranges = protectedRanges(config, [0n, first[1], second[1], 0n, 0n, 0n, 0n, 0n]);
    for (let address = start - 4n; address < start + 44n; address += 4n) {
      const allowed = ranges.some((range) => range.first <= address && address <= range.last);
      if (first[0] === 1 && address < start) continue; // from 0 on: the program itself is there
      assert.equal(readable(address), allowed, `${JSON.stringify([first, second].map(([kind, a]) => [kind, Number(a - at)]))} at ${address - start}`);
    }
  }
  assert.deepEqual(protectedRanges(0x9fn, [(1n << 54n) - 1n, 0n, 0n, 0n, 0n, 0n, 0n, 0n]), [{ entry: 0, first: 0n, last: (1n << 57n) - 1n, rights: ['read', 'write', 'run'], locked: true }]);
});

test('#lab/core in Chrome: the page explains why an access was refused and lists the protected memory', async (t) => {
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
    const ranges = () => [...get('cr-protection').children].map((line) => [...line.children].map((part) => part.textContent).join(': ') || line.textContent);
    await until(() => get('cr-run'));
    const out = { before: ranges() };
    [...document.querySelectorAll('.cr-chip')].find((chip) => chip.textContent === 'Protected memory').click();
    click('cr-instruction', 26);
    click('cr-cycle', 2);
    out.refused = sentence();
    out.ranges = ranges();
    get('cr-run').click();
    await until(() => get('cr-status').innerText.includes('FINISHED'));
    out.output = get('cr-output').textContent;
    const type = (program) => { get('cr-editor').value = program; get('cr-editor').dispatchEvent(new Event('input')); };
    type('la t0, user\\ncsrw mepc, t0\\nli t0, 0x1800\\ncsrc mstatus, t0\\nmret\\nuser: nop');
    out.fetch = click('cr-instruction', 7);
    const view = get('lab-view');
    out.overflow = view.scrollWidth - view.clientWidth;
    return out;
  })()`);
  assert.deepEqual(seen.before, ['No rules. Machine mode may do everything, the other modes nothing.']);
  assert.equal(seen.refused, 'Execute: this is an exception. Memory protection does not allow user mode to read 0x80001000. The instruction changes nothing, and the next cycle prepares the handler.');
  assert.deepEqual(seen.ranges, [
    '0x80000000 to 0x80000fff: nothing', '0x80001000 to 0x80001fff: nothing',
    '0x80002000 to 0x80002fff: read, run (machine mode too)', '0x80003000 to 0x80003fff: read, write (machine mode too)',
  ]);
  assert.equal(seen.output, 'PMP_OK\n');
  assert.equal(seen.fetch, 'Fetch: memory protection does not allow user mode to run the instruction at 0x8000001c. This is an exception.');
  assert.equal(seen.overflow, 0);
});
