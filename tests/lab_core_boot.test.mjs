// The complete operating system and address translation on #lab/core. The rest of the page is in lab_core.test.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { CSRS, createMachine, protectedRanges, reachOf, translatedPages } from '../public/core64.js';
import { PROGRAMS } from '../public/core64_programs.js';
import { assemble } from '../public/rv64_asm.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const IMAGE = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'os_images.json'), 'utf8')).system;
const machine = await createMachine(fs.readFileSync(path.join(PUB, 'core64.wasm')), fs.readFileSync(path.join(PUB, 'riscv.wasm')));
const SYSTEM = PROGRAMS.find(({ key }) => key === 'system');
const HALTED = 5;
const csr = (name) => machine.csrs[CSRS.indexOf(name)];
const output = () => Buffer.from(machine.takeOutput()).toString();

function load(source) {
  const program = assemble(source);
  assert.deepEqual(program.errors, []);
  machine.load(program.bytes);
  return program;
}

test('#lab/core: the operating system is its image, word for word, and boots', () => {
  const { bytes } = load(SYSTEM.source);
  const words = [...new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)].map((word) => word.toString(16).padStart(8, '0'));
  const page = (list) => [...list, ...Array(0x800 - list.length).fill('00000000')];
  assert.deepEqual(words, [...page(IMAGE.kernel), ...page(IMAGE.user), ...IMAGE.second]);

  while (!machine.stopped()) machine.instruction();
  const { phase, difference, instructions, cycles } = machine.state;
  assert.deepEqual([phase, difference, instructions, cycles, machine.memoryDifference()], [HALTED, null, 353, 1625, -1]);
  assert.equal(output(), 'IPC_MAC_REJ_MMU_OK\n');
  assert.deepEqual(['mcause', 'mtval', 'satp'].map(csr), [5n, 0x1000n, 0x800020000008000bn]);
  // The tag, computed without the circuit.
  const P = (1n << 61n) - 1n;
  assert.equal(machine.read(0x80001048), (0x13370000000005a5n * 0x5eedcafen + 0x0cafe000000003c3n) % P);

  machine.reset();
  while (!machine.stopped()) machine.cycle();
  assert.deepEqual([machine.state.instructions, machine.state.cycles, machine.state.difference], [353, 1625, null], 'cycle by cycle it is the same run');
});

test('#lab/core: each step of the boot begins where the page says, with the effect that its text names', () => {
  load(SYSTEM.source);
  const at = SYSTEM.steps.map((step) => step.at);
  const outputs = [];
  const values = [];
  for (let i = 0; i < at.length; i++) {
    assert.equal(machine.state.pc, at[i], `step ${i + 1}`);
    do machine.instruction();
    while (!machine.stopped() && machine.state.pc !== at[i + 1]);
    outputs.push(output());
    const { memory, csr: name, register } = SYSTEM.steps[i].shows;
    values.push(memory ? machine.read(memory) : name ? csr(name) : machine.registers[register]);
  }
  assert.ok(machine.stopped());
  assert.deepEqual(outputs, ['', '', '', '', '', 'IPC_', '', 'MAC_', 'REJ_', 'MMU_', 'OK\n']);
  assert.deepEqual(values, [0x13370000000005a5n, 0x200004d7n, 0x999b9d9b9d1818n, 0x8000100000080008n, 0x5eedcafen, 0x341e2180d3b28b5n, 0x800020000008000bn, 1n, 0n, 13n, 5n]);

  // What A and B can reach at the end.
  const from = CSRS.indexOf('pmpcfg0');
  const ranges = protectedRanges(machine.csrs[from], [...machine.csrs.slice(from + 1, from + 9)]);
  const reach = [0x8000000000080008n, 0x800000000008000bn].map((satp) => {
    const { pages, complete } = translatedPages(satp, machine.read);
    assert.ok(complete);
    return Array.from({ length: 16 }, (_, i) => reachOf(pages, ranges, 0x80000000n + 4096n * BigInt(i)));
  });
  const table = (entries) => Array.from({ length: 16 }, (_, i) => entries[i] ?? { at: null, rights: '' });
  assert.deepEqual(reach[0], table({ 2: { at: 0x2000n, rights: 'read, run' }, 3: { at: 0x3000n, rights: 'read, write' } }));
  assert.deepEqual(reach[1], table({ 1: { at: 0x1000n, rights: '' }, 4: { at: 0x4000n, rights: 'read, run' }, 5: { at: 0x5000n, rights: 'read, write' } }));
});

test('#lab/core: the pages on the page are those that the circuit lets a program use', () => {
  // Three tables at 0x80001000. One entry is tried at each level: as a page of 1 GB, 2 MB or 4 KB, or as a wrong table.
  const base = 0x80001000n;
  const pointer = (address) => ((address >> 12n) << 10n) | 1n;
  const program = assemble(`
    la t0, stop
    csrw mtvec, t0
    li t0, 31
    csrw pmpcfg0, t0
    li t0, -1
    csrw pmpaddr0, t0
    li t0, ${(8n << 60n) | (base >> 12n)}
    csrw satp, t0
    li s0, 0x4000
    li a0, 0
    li t0, 0x21800
    csrw mstatus, t0
    li t0, 0x1800
    csrc mstatus, t0            # loads and stores with the rights of user mode
    lb t1, 0(s0)
    li a0, 1
    stop: csrw mtvec, zero
    wfi`);
  assert.deepEqual(program.errors, []);
  const wfi = program.bytes.length - 4;
  const store = program.bytes.slice();
  const lb = wfi - 12;
  store.set([0x23, 0x00, 0x64, 0x00], lb); // sb t1, 0(s0)
  const satp = (8n << 60n) | (base >> 12n);
  let allowed = 0;
  for (let level = 0n; level < 3n; level++) {
    for (let flags = 0n; flags < 256n; flags++) {
      for (const extra of [0n, 1n << 54n, ...(level ? [1n << 10n] : [])]) {
        const target = level === 2n ? 0x80000000n >> 12n : level === 1n ? 0x80000000n >> 12n : 0x80004000n >> 12n;
        const entry = (target << 10n) | flags | extra;
        const image = new Uint8Array(0x5000);
        const view = new DataView(image.buffer);
        const tables = [base, base + 0x1000n, base + 0x2000n];
        const index = level === 0n ? 4n : 0n;
        for (let l = 2n; l > level; l--) view.setBigUint64(Number(tables[2n - l] - 0x80000000n), pointer(tables[3n - l]), true);
        view.setBigUint64(Number(tables[2n - level] - 0x80000000n + 8n * index), entry, true);
        for (const [right, code] of [['read', program.bytes], ['write', store]]) {
          image.set(code);
          machine.load(image);
          const { pages } = translatedPages(satp, machine.read);
          while (!machine.stopped()) machine.instruction();
          assert.equal(machine.state.difference, null);
          const page = pages.find((p) => p.first <= 0x4000n && 0x4000n < p.first + p.size);
          const expected = Boolean(page?.user && page.rights.includes(right));
          assert.equal(machine.registers[10] === 1n, expected, `level ${level}, entry 0x${entry.toString(16)}, ${right}`);
          if (expected && right === 'write') assert.equal(page.physical + 0x4000n - page.first, 0x80004000n);
          allowed += expected;
        }
      }
    }
  }
  // At each level V, U and A must be set. A read needs R, with 16 ways for the other bits, a write R, W and D, with 4.
  assert.equal(allowed, 3 * (16 + 4));

  assert.equal(translatedPages(0n, machine.read), null);
  // A table that leads to itself has more pages than the list takes, and must not take long.
  const itself = (address) => (address >= base && address < base + 4096n ? pointer(base) : null);
  assert.equal(translatedPages(satp, itself).complete, false);
});

test('#lab/core in Chrome: the page boots the operating system step by step and explains a walk through the page tables', async (t) => {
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
    const lines = (id) => [...get(id).children].map((line) => [...line.children].map((part) => part.textContent).join(': ') || line.textContent);
    const steps = (name) => document.querySelectorAll('.cr-step.' + name).length;
    const reach = () => [...get('cr-reach').tBodies[0].rows].map((row) => [...row.cells].slice(1).map((cell) => cell.textContent).join(' | '));
    await until(() => get('cr-run'));
    const out = { hidden: get('cr-steps').hidden, off: lines('cr-pages') };
    get('cr-boot').click();
    out.shown = !get('cr-steps').hidden;
    out.before = reach();
    click('cr-next', 4);
    out.steps = [steps('is-done'), steps('active')];
    out.after = reach();
    out.pages = lines('cr-pages');
    out.walk = [sentence()];
    for (let i = 0; i < 9; i++) out.walk.push(click('cr-cycle'));
    out.phase = document.querySelector('.cr-phase.active').textContent;
    out.listing = document.querySelector('.cr-listing tr.active').textContent;
    click('cr-instruction', 3);
    out.data = click('cr-cycle', 9);
    click('cr-next', 5);
    click('cr-instruction');
    out.fault = [click('cr-cycle', 9), click('cr-cycle', 6), click('cr-cycle')];
    click('cr-next');
    click('cr-instruction');
    out.refused = click('cr-cycle', 16);
    get('cr-run').click();
    await until(() => get('cr-status').innerText.includes('FINISHED'));
    out.output = [get('cr-output').textContent, get('cr-step-output').textContent, get('cr-next').textContent];
    out.finished = [steps('is-done'), steps('active')];
    out.last = document.querySelector('.cr-step:last-child').textContent;
    const view = get('lab-view');
    out.overflow = view.scrollWidth - view.clientWidth;
    get('cr-editor').value += '\\n nop';
    get('cr-editor').dispatchEvent(new Event('input'));
    click('cr-instruction');
    out.changed = get('cr-steps').hidden;
    return out;
  })()`);
  assert.deepEqual([seen.hidden, seen.shown, seen.changed], [true, true, true], 'the steps belong to this program only');
  assert.deepEqual(seen.off, ['Address translation is off. Every address is one of the memory.']);
  assert.deepEqual(seen.before, Array(7).fill('nothing | nothing'));
  assert.deepEqual(seen.steps, [4, 1]);
  assert.deepEqual(seen.after, [
    'nothing | nothing', 'nothing | 0x1000: refused by the memory protection', '0x2000: read, run | nothing', '0x3000: read, write | nothing',
    'nothing | 0x4000: read, run', 'nothing | 0x5000: read, write', 'nothing | nothing',
  ]);
  assert.deepEqual(seen.pages, ['0x2000 to 0x2fff at 0x80002000: user mode: read, run', '0x3000 to 0x3fff at 0x80003000: user mode: read, write']);
  assert.deepEqual(seen.walk, [
    'Fetch: the next instruction is at 0x2000 for user mode. The page tables have to say where that is in the memory.',
    'Page table 1 of 3 for the address 0x2000: the memory reads the entry at 0x80008000.',
    'Page table 1 of 3 for the address 0x2000: the entry 0x20002401 leads to the next table, at 0x80009000.',
    'Page table 2 of 3 for the address 0x2000: the memory reads the entry at 0x80009000.',
    'Page table 2 of 3 for the address 0x2000: the entry 0x20002801 leads to the next table, at 0x8000a000.',
    'Page table 3 of 3 for the address 0x2000: the memory reads the entry at 0x8000a010.',
    'Page table 3 of 3 for the address 0x2000: the entry 0x200008db allows this. In the memory the address is 0x80002000.',
    'Fetch: the memory reads the instruction at 0x80002000, which the program knows as 0x2000.',
    'Decode: 0x5eedd537 means "lui a0, 0x5eedd". The registers s11 and a4 are read.',
    'Execute: the result 0x5eedd000 goes to a0.',
  ]);
  assert.equal(seen.phase, 'EXECUTE');
  assert.match(seen.listing, /^0x800020005eedd537/);
  assert.equal(seen.data, 'Execute: the program wants to write to its address 0x3000. The page tables have to say where that is in the memory.');
  assert.deepEqual(seen.fault, [
    'Execute: the program wants to read its address 0x3000. The page tables have to say where that is in the memory.',
    'Page table 3 of 3 for the address 0x3000: the entry 0x0 is not valid, so there is no such page. This is an exception.',
    'Exception: cause 13 (the page tables do not allow this load) goes to mcause, 0x3000 to mtval and 0x4020 to mepc. The handler starts at the address in mtvec, 0x800001c4.',
  ]);
  assert.equal(seen.refused, 'Execute: this is an exception. Memory protection does not allow user mode to read 0x80001000. The instruction changes nothing, and the next cycle prepares the handler.');
  assert.deepEqual(seen.output, ['IPC_MAC_REJ_MMU_OK\n', 'IPC_MAC_REJ_MMU_OK', 'START AGAIN']);
  assert.deepEqual(seen.finished, [11, 0]);
  assert.match(seen.last, /17 instructions, 73 cycles.*mcause: 5, load from an address without memory, or not allowed$/);
  assert.equal(seen.overflow, 0);
});
