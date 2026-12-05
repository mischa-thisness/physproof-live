import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { disassembleRv64 } from '../public/riscv_ui.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const WASM_PATH = path.join(ROOT, 'public', 'physproof.wasm');
const BIN_PATH = path.join(ROOT, 'public', 'data', 'physproof.bin');
const META_PATH = path.join(ROOT, 'public', 'data', 'meta.json');

const QUERY_PTR = 0x00100;
const OUT_PTR = 0x00400;
const BIN_PTR = 0x03000;

async function loadWasmFixture() {
  const wasmBytes = fs.readFileSync(WASM_PATH);
  const binBuf = fs.readFileSync(BIN_PATH);
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));

  const mem = new WebAssembly.Memory({ initial: 32, maximum: 32 });
  const { instance } = await WebAssembly.instantiate(wasmBytes, { env: { memory: mem } });
  const u8 = new Uint8Array(mem.buffer);
  u8.set(binBuf, BIN_PTR);
  const modCount = instance.exports.init();
  const dv = new DataView(mem.buffer);
  const queryView = new Uint8Array(mem.buffer, QUERY_PTR, 768);
  const outU32 = new Uint32Array(mem.buffer, OUT_PTR, 2048);

  return { instance, u8, dv, queryView, outU32, modCount, meta, wasmBytes, binBuf };
}

test('PPL2 binary header matches meta.json contract', async () => {
  const { dv, modCount, meta, wasmBytes } = await loadWasmFixture();
  assert.ok(wasmBytes.length < 4096, `Expected <4 KB Wasm binary, got ${wasmBytes.length}`);
  assert.equal(
    new TextDecoder().decode(new Uint8Array(dv.buffer, BIN_PTR, 4)),
    'PPL2',
    'Binary magic must be PPL2'
  );
  assert.equal(modCount, meta.stats.total_modules);
  assert.equal(dv.getUint32(BIN_PTR + 16, true), meta.stats.total_loc);
  assert.equal(dv.getUint32(BIN_PTR + 20, true), meta.stats.total_decls);
  assert.equal(dv.getUint32(BIN_PTR + 24, true), meta.stats.total_sorrys);
  assert.equal(dv.getUint32(BIN_PTR + 28, true), meta.stats.total_custom_axioms);
});

test('Rust no_std SIMD128 multi-term AND search, flag filters, and sort modes', async () => {
  const { instance, dv, queryView, outU32, modCount, meta } = await loadWasmFixture();
  const enc = new TextEncoder();
  const search = (q, area = -1, flag = 0, sort = 0) => {
    const { written } = enc.encodeInto(q.toLowerCase(), queryView);
    return instance.exports.search(written, area, flag, sort);
  };

  // Empty query returns all modules
  assert.equal(search(''), modCount);

  // Zero-hit query
  assert.equal(search('zzzznotfound'), 0);

  // Multi-term AND narrows single-term hits
  const q1 = search('quantum');
  const q2 = search('quantum darwin');
  assert.ok(q1 > 0 && q2 > 0 && q2 < q1, `Expected 0 < ${q2} < ${q1}`);

  // Flag filters: pure (1), sorry (2), axiom (4), vendored (8)
  const vendHits = search('', -1, 8, 0);
  assert.equal(vendHits, meta.stats.vendored_modules);

  const sorryHits = search('', -1, 2, 0);
  assert.ok(sorryHits > 0 && sorryHits < modCount);

  // LOC descending sort verifies monotonic order
  const locHits = search('', -1, 0, 1);
  assert.equal(locHits, modCount);
  const recBase = BIN_PTR + dv.getUint32(BIN_PTR + 44, true);
  let prevLoc = Infinity;
  for (let i = 0; i < Math.min(50, locHits); i++) {
    const id = outU32[i];
    const loc = dv.getUint32(recBase + id * 24 + 8, true);
    assert.ok(loc <= prevLoc, `Sort violation at ${i}: ${loc} > ${prevLoc}`);
    prevLoc = loc;
  }

  // Debt-first sort puts sorry modules at the very top
  const debtHits = search('', -1, 0, 5);
  assert.equal(debtHits, modCount);
  const firstSorrys = dv.getUint8(recBase + outU32[0] * 24 + 16);
  assert.ok(firstSorrys > 0, 'Expected sorry-bearing module first in debt sort');
});

test('Math Unicode font shards exist and stay compact', () => {
  const bmp = fs.statSync(path.join(ROOT, 'public', 'fonts', 'juliamono-lean-bmp.woff2')).size;
  const smp = fs.statSync(path.join(ROOT, 'public', 'fonts', 'juliamono-lean-smp.woff2')).size;
  assert.ok(bmp > 5000 && bmp < 90000, `Unexpected BMP WOFF2 size: ${bmp}`);
  assert.ok(smp > 500 && smp < 25000, `Unexpected SMP WOFF2 size: ${smp}`);
});

test('PPLG graph binary matches meta.json module count and valid edge endpoints', () => {
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  const gBuf = fs.readFileSync(path.join(ROOT, 'public', 'data', 'graph.bin'));
  const dv = new DataView(gBuf.buffer, gBuf.byteOffset, gBuf.byteLength);
  assert.equal(new TextDecoder().decode(gBuf.subarray(0, 4)), 'PPLG');
  const nodeCount = dv.getUint32(8, true);
  const edgeCount = dv.getUint32(12, true);
  const edgesOff = dv.getUint32(24, true);
  assert.equal(nodeCount, meta.stats.total_modules);
  assert.ok(edgeCount > 1000, `Expected >1000 internal import edges, got ${edgeCount}`);
  for (let i = 0; i < Math.min(200, edgeCount); i++) {
    const s = dv.getUint32(edgesOff + i * 8, true);
    const d = dv.getUint32(edgesOff + i * 8 + 4, true);
    assert.ok(s < nodeCount && d < nodeCount && s !== d);
  }
});

test('In-browser Lean 4 kernel (nanoda_lib kernel.wasm) typechecks real NDJSON v3.1.0 theorem', async () => {
  const kBytes = fs.readFileSync(path.join(ROOT, 'public', 'kernel.wasm'));
  let ticks = 0;
  const { instance } = await WebAssembly.instantiate(kBytes, {
    env: { on_progress: () => { ticks += 1; } },
  });
  // Minimal valid Lean 4 export format v3.1.0 NDJSON proving `theorem id_prop : ∀ (p : Prop), p → p := fun p h => h`
  const ndjson = [
    '{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.36.0-rc2"}}}',
    '{"in":1,"str":{"pre":0,"str":"id_prop"}}',
    '{"in":2,"str":{"pre":0,"str":"p"}}',
    '{"in":3,"str":{"pre":0,"str":"h"}}',
    '{"ie":0,"sort":0}',
    '{"ie":1,"bvar":0}',
    '{"ie":2,"bvar":1}',
    '{"ie":3,"forallE":{"name":3,"type":1,"body":2,"binderInfo":"default"}}',
    '{"ie":4,"forallE":{"name":2,"type":0,"body":3,"binderInfo":"default"}}',
    '{"ie":5,"lam":{"name":3,"type":1,"body":1,"binderInfo":"default"}}',
    '{"ie":6,"lam":{"name":2,"type":0,"body":5,"binderInfo":"default"}}',
    '{"thm":{"name":1,"levelParams":[],"type":4,"value":6}}',
  ].join('\n');
  const raw = Buffer.from(ndjson, 'utf8');
  const tgt = Buffer.from('id_prop', 'utf8');
  const pData = instance.exports.alloc(raw.length);
  const pTgt = instance.exports.alloc(tgt.length);
  new Uint8Array(instance.exports.memory.buffer, pData, raw.length).set(raw);
  new Uint8Array(instance.exports.memory.buffer, pTgt, tgt.length).set(tgt);
  const packed = instance.exports.verify_ndjson(pData, raw.length, pTgt, tgt.length);
  const outPtr = Number(packed >> 32n);
  const outLen = Number(packed & 0xffffffffn);
  const report = JSON.parse(
    Buffer.from(new Uint8Array(instance.exports.memory.buffer, outPtr, outLen)).toString('utf8')
  );
  assert.equal(report.ok, true, `Kernel rejected valid proof: ${report.error}`);
  assert.equal(report.decls_checked, 1);
  assert.equal(report.theorems, 1);
  assert.equal(report.target_found, true);
  assert.equal(report.target_is_proof, true);
  assert.deepEqual(report.axioms, []);
  assert.ok(ticks >= 1);
});

test('In-browser RISC-V rv64gc emulator (riscv.wasm) boots baseline and superopt ROMs printing OK', async () => {
  const rBytes = fs.readFileSync(path.join(ROOT, 'public', 'riscv.wasm'));
  assert.ok(rBytes.length < 100 * 1024, `Expected <100 KB riscv.wasm, got ${rBytes.length}`);
  const { instance } = await WebAssembly.instantiate(rBytes);
  const e = instance.exports;
  const superoptWords = [
    0xfff00293, 0x3b029073, 0x3a0fd073, 0x10000537,
    0x04f00593, 0x00b50023, 0x04b00593, 0x00b50023,
    0x00a00593, 0x00b50023, 0x10500073, 0xffdff06f,
  ];
  const rom = new Uint8Array(superoptWords.length * 4);
  const rdv = new DataView(rom.buffer);
  for (let i = 0; i < superoptWords.length; i++) rdv.setUint32(i * 4, superoptWords[i], true);

  e.reset();
  new Uint8Array(e.memory.buffer, e.dram_ptr(), rom.length).set(rom);
  e.set_rom_len(rom.length);
  const ran = e.step(64);
  const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 416);
  const pmpcfg0 = dv.getBigUint64(312, true);
  const pmpaddr0 = dv.getBigUint64(320, true);
  const halted = dv.getUint32(384, true);
  const trapped = dv.getUint32(388, true);
  const ulen = dv.getUint32(392, true);
  const uart = new TextDecoder().decode(new Uint8Array(e.memory.buffer, e.uart_ptr(), ulen));
  assert.equal(ran, 11);
  assert.equal(pmpcfg0, 0x1fn);
  assert.equal(pmpaddr0, 0x003fffffffffffffn);
  assert.equal(halted, 1);
  assert.equal(trapped, 0);
  assert.equal(uart, 'OK\n');
});

test('riscv.wasm Stage-1 hardware PMP lock (L=1), W^X, CSR privilege, and mtvec trap dispatch', async () => {
  const rBytes = fs.readFileSync(path.join(ROOT, 'public', 'riscv.wasm'));
  assert.ok(rBytes.length < 100 * 1024, `Expected <100 KB riscv.wasm, got ${rBytes.length}`);
  const { instance } = await WebAssembly.instantiate(rBytes);
  const e = instance.exports;

  const encLui = (rd, imm20) => (((imm20 & 0xfffff) << 12) | ((rd & 31) << 7) | 0x37) >>> 0;
  const encAuipc = (rd, imm20) => (((imm20 & 0xfffff) << 12) | ((rd & 31) << 7) | 0x17) >>> 0;
  const encAddi = (rd, rs1, imm12) => (((imm12 & 0xfff) << 20) | ((rs1 & 31) << 15) | ((rd & 31) << 7) | 0x13) >>> 0;
  const encSlli = (rd, rs1, shamt) => (((shamt & 0x3f) << 20) | ((rs1 & 31) << 15) | (1 << 12) | ((rd & 31) << 7) | 0x13) >>> 0;
  const encSrli = (rd, rs1, shamt) => (((shamt & 0x3f) << 20) | ((rs1 & 31) << 15) | (5 << 12) | ((rd & 31) << 7) | 0x13) >>> 0;
  const encLb = (rd, rs1, imm12) => (((imm12 & 0xfff) << 20) | ((rs1 & 31) << 15) | ((rd & 31) << 7) | 0x03) >>> 0;
  const encSb = (rs1, rs2, imm12) => ((((imm12 >>> 5) & 0x7f) << 25) | ((rs2 & 31) << 20) | ((rs1 & 31) << 15) | ((imm12 & 0x1f) << 7) | 0x23) >>> 0;
  const encJalr = (rd, rs1, imm12) => (((imm12 & 0xfff) << 20) | ((rs1 & 31) << 15) | ((rd & 31) << 7) | 0x67) >>> 0;
  const encCsrrw = (rd, rs1, csr) => (((csr & 0xfff) << 20) | ((rs1 & 31) << 15) | (1 << 12) | ((rd & 31) << 7) | 0x73) >>> 0;
  const encCsrrc = (rd, rs1, csr) => (((csr & 0xfff) << 20) | ((rs1 & 31) << 15) | (3 << 12) | ((rd & 31) << 7) | 0x73) >>> 0;
  const WFI = 0x10500073;
  const MRET = 0x30200073;
  const ECALL = 0x00000073;

  function wordsToU8(words) {
    const buf = new Uint8Array(words.length * 4);
    const dv = new DataView(buf.buffer);
    for (let i = 0; i < words.length; i++) dv.setUint32(i * 4, words[i] >>> 0, true);
    return buf;
  }

  function runWords(mWords, uWords = []) {
    const mBytes = wordsToU8(mWords);
    e.reset();
    e.clear_dram();
    new Uint8Array(e.memory.buffer, e.dram_ptr(), mBytes.length).set(mBytes);
    e.set_rom_len(mBytes.length);
    if (uWords.length) {
      const uBytes = wordsToU8(uWords);
      new Uint8Array(e.memory.buffer, e.dram_ptr() + 0x2000, uBytes.length).set(uBytes);
    }
    const ran = e.step(256);
    const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 416);
    const regs = new BigUint64Array(32);
    for (let i = 0; i < 32; i++) regs[i] = dv.getBigUint64(i * 8, true);
    const ulen = dv.getUint32(392, true);
    const uart = new TextDecoder().decode(new Uint8Array(e.memory.buffer, e.uart_ptr(), ulen));
    return {
      ran,
      regs,
      pc: dv.getBigUint64(256, true),
      mtvec: dv.getBigUint64(280, true),
      mepc: dv.getBigUint64(288, true),
      mcause: dv.getBigUint64(296, true),
      mtval: dv.getBigUint64(304, true),
      pmpcfg0: dv.getBigUint64(312, true),
      pmpaddr0: dv.getBigUint64(320, true),
      pmpaddr1: dv.getBigUint64(328, true),
      pmpaddr2: dv.getBigUint64(336, true),
      pmpaddr3: dv.getBigUint64(344, true),
      privMode: dv.getUint32(380, true),
      halted: dv.getUint32(384, true),
      trapped: dv.getUint32(388, true),
      uart,
    };
  }

  // 1. Verify hardware PMP L=1 lock immutability in M-mode
  const lockTestRom = [
    encLui(5, 0x20000),
    encAddi(6, 5, 0x1ff), encCsrrw(0, 6, 0x3b0),
    encAddi(6, 5, 0x5ff), encCsrrw(0, 6, 0x3b1),
    encLui(5, 0x20001),
    encAddi(6, 5, -0x601), encCsrrw(0, 6, 0x3b2),
    encAddi(6, 5, -0x201), encCsrrw(0, 6, 0x3b3),
    encLui(5, 0x9b9d2),
    encAddi(5, 5, -0x7e8),
    encSlli(5, 5, 32),
    encSrli(5, 5, 32),
    encCsrrw(0, 5, 0x3a0), // pmpcfg0 = 0x000000009b9d1818 (PMP2 & PMP3 L=1)
    // Attempt to overwrite pmpcfg0, pmpaddr2, pmpaddr3 with 0 while in M-mode:
    encCsrrw(0, 0, 0x3a0),
    encCsrrw(0, 0, 0x3b2),
    encCsrrw(0, 0, 0x3b3),
    WFI,
  ];
  const lockSnap = runWords(lockTestRom);
  assert.equal(lockSnap.halted, 1);
  assert.equal(lockSnap.trapped, 0);
  assert.equal(lockSnap.pmpcfg0, 0x000000009b9d0000n, 'Locked bytes 2..3 (0x9D, 0x9B) must survive M-mode clear');
  assert.equal(lockSnap.pmpaddr2, 0x200009ffn, 'Locked pmpaddr2 must ignore M-mode write');
  assert.equal(lockSnap.pmpaddr3, 0x20000dffn, 'Locked pmpaddr3 must ignore M-mode write');

  // Helper: M-mode prologue configuring Stage-1 PMP + mtvec handler (WFI) + MRET to U-mode 0x80002000
  function makeStage1Harness() {
    const pre = [
      encAuipc(5, 0),            // 0x00: t0 = 0x80000000
      0,                         // 0x04: patched below -> addi t1, t0, handlerOff
      encCsrrw(0, 6, 0x305),     // 0x08: mtvec = handler
      encLui(5, 0x20000),
      encAddi(6, 5, 0x1ff), encCsrrw(0, 6, 0x3b0),
      encAddi(6, 5, 0x5ff), encCsrrw(0, 6, 0x3b1),
      encLui(5, 0x20001),
      encAddi(6, 5, -0x601), encCsrrw(0, 6, 0x3b2),
      encAddi(6, 5, -0x201), encCsrrw(0, 6, 0x3b3),
      encLui(5, 0x9b9d2),
      encAddi(5, 5, -0x7e8),
      encSlli(5, 5, 32),
      encSrli(5, 5, 32),
      encCsrrw(0, 5, 0x3a0),     // pmpcfg0 = 0x9b9d1818
    ];
    const auipcIdx = pre.length;
    pre.push(
      encAuipc(5, 2),            // t0 = (0x80000000 + auipcIdx*4) + 0x2000
      encAddi(5, 5, -(auipcIdx * 4)), // t0 = 0x80002000
      encCsrrw(0, 5, 0x341),     // mepc = 0x80002000
      encCsrrw(0, 0, 0x300),     // mstatus = 0 (MPP = 00 -> U-mode)
      MRET,
      WFI,                       // trap handler at end of ROM
    );
    const handlerOff = (pre.length - 1) * 4;
    pre[1] = encAddi(6, 5, handlerOff);
    return pre;
  }

  const mHarness = makeStage1Harness();

  // 2. Adversarial U-mode Secret Vault load (0x80001000) -> mcause = 5, mtval = 0x80001000
  const sVault = runWords(mHarness, [encAuipc(10, 0xfffff), encLb(11, 10, 0)]);
  assert.equal(sVault.halted, 1);
  assert.equal(sVault.trapped, 0);
  assert.equal(sVault.privMode, 3);
  assert.equal(sVault.mcause, 5n);
  assert.equal(sVault.mtval, 0x80001000n);
  assert.equal(sVault.mepc, 0x80002004n);

  // 3. Adversarial U-mode W^X code-sandbox write (0x80002000) -> mcause = 7, mtval = 0x80002000
  const sCodeWr = runWords(mHarness, [encAuipc(10, 0), encSb(10, 0, 0)]);
  assert.equal(sCodeWr.halted, 1);
  assert.equal(sCodeWr.mcause, 7n);
  assert.equal(sCodeWr.mtval, 0x80002000n);

  // 4. Adversarial U-mode W^X data-sandbox execute (0x80003000) -> mcause = 1, mtval = 0x80003000
  const sDataExec = runWords(mHarness, [encAuipc(10, 1), encJalr(0, 10, 0)]);
  assert.equal(sDataExec.halted, 1);
  assert.equal(sDataExec.mcause, 1n);
  assert.equal(sDataExec.mtval, 0x80003000n);

  // 5. Adversarial U-mode CSR write (pmpcfg0) -> mcause = 2, pmpcfg0 untouched
  const sCsr = runWords(mHarness, [encCsrrw(0, 0, 0x3a0)]);
  assert.equal(sCsr.halted, 1);
  assert.equal(sCsr.mcause, 2n);
  assert.equal(sCsr.pmpcfg0, 0x000000009b9d1818n);

  // 6. U-mode ECALL -> mcause = 8; U-mode WFI & MRET -> mcause = 2
  assert.equal(runWords(mHarness, [ECALL]).mcause, 8n);
  assert.equal(runWords(mHarness, [WFI]).mcause, 2n);
  assert.equal(runWords(mHarness, [MRET]).mcause, 2n);

  // 7. Adversarial U-mode UART0 MMIO write (0x10000000) -> mcause = 7, zero bytes leaked
  const sUart = runWords(mHarness, [encLui(10, 0x10000), encAddi(11, 0, 0x58), encSb(10, 11, 0)]);
  assert.equal(sUart.halted, 1);
  assert.equal(sUart.mcause, 7n);
  assert.equal(sUart.mtval, 0x10000000n);
  assert.equal(sUart.uart, '');

  // 8. Legal U-mode Data Sandbox read/write (0x80003000) succeeds then ECALL traps with mcause = 8
  const sDataOk = runWords(mHarness, [
    encAuipc(10, 1),
    encAddi(11, 0, 0x42),
    encSb(10, 11, 0),
    encLb(12, 10, 0),
    ECALL,
  ]);
  assert.equal(sDataOk.halted, 1);
  assert.equal(sDataOk.mcause, 8n);
  assert.equal(sDataOk.regs[12], 0x42n);

  // 9. Disassembler handles Stage-1 RV64GC instructions cleanly
  assert.equal(disassembleRv64(encAuipc(10, 0xfffff)), 'auipc a0, 0xfffff');
  assert.equal(disassembleRv64(encLb(11, 10, 0)), 'lb a1, 0(a0)');
  assert.equal(disassembleRv64(encCsrrc(0, 5, 0x300)), 'csrrc zero, mstatus, t0');
  assert.equal(disassembleRv64(MRET), 'mret');
  assert.equal(disassembleRv64(ECALL), 'ecall');
});

test('riscv.wasm boots all 6 verified lean-os.json ROMs (Phase 1 + Stage 1 + Stage 2 microkernel) byte-identically', async () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'data', 'lean-os.json'), 'utf8')
  );
  const rBytes = fs.readFileSync(path.join(ROOT, 'public', 'riscv.wasm'));
  const { instance } = await WebAssembly.instantiate(rBytes);
  const e = instance.exports;

  assert.ok(manifest.roms.baseline, 'baseline ROM missing from lean-os.json');
  assert.ok(manifest.roms.superopt, 'superopt ROM missing from lean-os.json');
  assert.ok(manifest.roms.isolation, 'isolation ROM missing from lean-os.json');
  assert.ok(manifest.roms.isolation_superopt, 'isolation_superopt ROM missing from lean-os.json');
  assert.ok(manifest.roms.microkernel, 'microkernel ROM missing from lean-os.json');
  assert.ok(manifest.roms.microkernel_superopt, 'microkernel_superopt ROM missing from lean-os.json');
  assert.ok(Array.isArray(manifest.security_theorems) && manifest.security_theorems.length >= 10);
  assert.ok(
    manifest.roms.isolation_superopt.bytes < manifest.roms.isolation.bytes &&
      manifest.roms.isolation_superopt.cycles_to_wfi < manifest.roms.isolation.cycles_to_wfi,
    'isolation_superopt must be strictly smaller and faster than isolation baseline'
  );
  assert.ok(
    manifest.roms.microkernel_superopt.bytes < manifest.roms.microkernel.bytes &&
      manifest.roms.microkernel_superopt.cycles_to_wfi < manifest.roms.microkernel.cycles_to_wfi,
    'microkernel_superopt must be strictly smaller and faster than microkernel baseline'
  );

  function hexWordsToU8(words) {
    const out = new Uint8Array(words.length * 4);
    const dv = new DataView(out.buffer);
    for (let i = 0; i < words.length; i++) {
      const w = parseInt(words[i], 16) >>> 0;
      const asm = disassembleRv64(w);
      assert.ok(!asm.startsWith('.word'), `Unrecognized instruction ${words[i]} (${asm})`);
      dv.setUint32(i * 4, w, true);
    }
    return out;
  }

  for (const key of [
    'baseline',
    'superopt',
    'isolation',
    'isolation_superopt',
    'microkernel',
    'microkernel_superopt',
  ]) {
    const spec = manifest.roms[key];
    const mBytes = hexWordsToU8(spec.words);
    assert.equal(mBytes.length, spec.bytes, `${key} byte length mismatch`);

    e.reset();
    e.clear_dram();
    new Uint8Array(e.memory.buffer, e.dram_ptr(), mBytes.length).set(mBytes);
    e.set_rom_len(mBytes.length);
    if (Array.isArray(spec.umode_words) && spec.umode_words.length) {
      const uOff = parseInt(spec.umode_offset, 16) >>> 0;
      const uBytes = hexWordsToU8(spec.umode_words);
      new Uint8Array(e.memory.buffer, e.dram_ptr() + uOff, uBytes.length).set(uBytes);
    }

    const ran = e.step(Math.max(128, spec.cycles_to_wfi * 4));
    const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 416);
    const pmpcfg0 = dv.getBigUint64(312, true);
    const pmpaddrs = [0, 1, 2, 3].map((i) => dv.getBigUint64(320 + i * 8, true));
    const mepc = dv.getBigUint64(288, true);
    const mcause = dv.getBigUint64(296, true);
    const mtval = dv.getBigUint64(304, true);
    const privMode = dv.getUint32(380, true);
    const halted = dv.getUint32(384, true);
    const trapped = dv.getUint32(388, true);
    const ulen = dv.getUint32(392, true);
    const uart = new TextDecoder().decode(new Uint8Array(e.memory.buffer, e.uart_ptr(), ulen));

    assert.equal(ran, spec.cycles_to_wfi, `${key}: cycles_to_wfi mismatch`);
    assert.equal(halted, 1, `${key}: expected WFI halt`);
    assert.equal(trapped, 0, `${key}: expected clean execution without unhandled trap`);
    assert.equal(privMode, 3, `${key}: expected M-mode at halt`);

    if (key.startsWith('isolation') || key.startsWith('microkernel')) {
      assert.equal(uart, spec.expected_uart, `${key}: UART mismatch`);
      assert.equal(pmpcfg0, BigInt(spec.expected_pmpcfg0), `${key}: pmpcfg0 mismatch`);
      for (let i = 0; i < 4; i++) {
        assert.equal(pmpaddrs[i], BigInt(spec.expected_pmpaddrs[i]), `${key}: pmpaddr${i} mismatch`);
      }
      assert.equal(mcause, BigInt(spec.expected_mcause), `${key}: mcause mismatch`);
      assert.equal(mtval, BigInt(spec.expected_mtval), `${key}: mtval mismatch`);
      const vaultMem = new Uint8Array(e.memory.buffer, e.dram_ptr() + 0x1000, 0x20);
      assert.equal(vaultMem[0], 0xa5, `${key}: Secret Vault canary must remain 0xA5`);
      if (key.startsWith('microkernel')) {
        assert.equal(mepc, 0x80002028n, `${key}: expected trap mepc at U-mode vault load`);
        assert.equal(vaultMem[8], 0x00, `${key}: consumed OTP slot 0x80001008 must be zeroized`);
        assert.equal(vaultMem[16], 0x03, `${key}: Domain-0 capability mask must remain 0x03`);
      } else {
        assert.equal(mepc, 0x80002004n, `${key}: expected trap mepc at U-mode vault load`);
      }
    } else {
      assert.equal(uart, 'OK\n', `${key}: UART mismatch`);
      assert.equal(pmpcfg0, 0x1fn, `${key}: Phase-1 pmpcfg0 mismatch`);
    }
  }
});

test('PP-XXXX tags.json manifest has unique permanent IDs resolved to real PPL2 modules', async () => {
  const tagsPath = path.join(ROOT, 'public', 'data', 'tags.json');
  const tagsDoc = JSON.parse(fs.readFileSync(tagsPath, 'utf8'));
  assert.equal(tagsDoc.schema, 'ppl-tags-v1');
  assert.ok(Array.isArray(tagsDoc.tags) && tagsDoc.tags.length >= 50, `Expected >=50 tags, got ${tagsDoc.tags?.length}`);
  assert.equal(tagsDoc.count, tagsDoc.tags.length);

  const { dv, u8, modCount } = await loadWasmFixture();
  const dec = new TextDecoder('utf-8');
  const recBase = BIN_PTR + dv.getUint32(BIN_PTR + 44, true);
  const strBase = BIN_PTR + dv.getUint32(BIN_PTR + 48, true);
  const modSet = new Set();
  for (let i = 0; i < modCount; i++) {
    const r = recBase + i * 24;
    const off = dv.getUint32(r, true);
    const plen = dv.getUint16(r + 4, true);
    modSet.add(dec.decode(u8.subarray(strBase + off, strBase + off + plen)));
  }

  const seenIds = new Set();
  for (const t of tagsDoc.tags) {
    assert.match(t.id, /^PP-\d{4}$/, `Invalid tag id: ${t.id}`);
    assert.ok(!seenIds.has(t.id), `Duplicate tag id: ${t.id}`);
    seenIds.add(t.id);
    assert.ok(t.module && modSet.has(t.module), `Tag ${t.id} resolved to unknown module: ${t.module}`);
    assert.ok(!t.module.endsWith('.TagRegistry'), `Tag ${t.id} should resolve to defining module, not TagRegistry`);
  }
});
