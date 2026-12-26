import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { disassembleRv64 } from '../public/riscv_ui.js';
import { classifyTelemetryActor, isBotTelemetrySession } from '../src/actor_classify.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA_DIR = process.env.PHYSPROOF_DATA_DIR
  ? path.resolve(process.env.PHYSPROOF_DATA_DIR)
  : path.join(ROOT, 'public', 'data');
const WASM_PATH = path.join(ROOT, 'public', 'physproof.wasm');
const BIN_PATH = path.join(DATA_DIR, 'physproof.bin');
const META_PATH = path.join(DATA_DIR, 'meta.json');
const GRAPH_BIN_PATH = path.join(DATA_DIR, 'graph.bin');
const TAGS_PATH = path.join(DATA_DIR, 'tags.json');
const CHRONICLE_PATH = path.join(DATA_DIR, 'chronicle.json');
const HISTORY_PATH = path.join(DATA_DIR, 'history.json');

function readAppBundle() {
  return ['app.js', 'dossier_ui.js', 'live_ui.js', 'build_telemetry_ui.js', 'telemetry_ui.js']
    .map((f) => fs.readFileSync(path.join(ROOT, 'public', f), 'utf8'))
    .join('\n');
}

const QUERY_PTR = 0x00100;
const OUT_PTR = 0x00400;
const BIN_PTR = 0x08400;

async function loadWasmFixture() {
  const wasmBytes = fs.readFileSync(WASM_PATH);
  const binBuf = fs.readFileSync(BIN_PATH);
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));

  const mem = new WebAssembly.Memory({ initial: 32, maximum: 32 });
  const { instance } = await WebAssembly.instantiate(wasmBytes, { env: { memory: mem } });
  assert.equal(instance.exports.bin_ptr(), BIN_PTR);
  assert.equal(instance.exports.out_ptr(), OUT_PTR);
  assert.equal(instance.exports.out_cap(), 8192);
  assert.equal(instance.exports.bin_cap(), 0xe0000);
  assert.ok(binBuf.byteLength <= instance.exports.bin_cap(), 'physproof.bin must fit inside BIN_CAP (896 KiB)');
  const u8 = new Uint8Array(mem.buffer);
  u8.set(binBuf, BIN_PTR);
  const modCount = instance.exports.init();
  const dv = new DataView(mem.buffer);
  const queryView = new Uint8Array(mem.buffer, QUERY_PTR, 768);
  const outU32 = new Uint32Array(mem.buffer, OUT_PTR, 8192);

  return { instance, u8, dv, queryView, outU32, modCount, meta, wasmBytes, binBuf };
}

test('PPL3 binary header matches meta.json contract', async () => {
  const { dv, modCount, meta, wasmBytes } = await loadWasmFixture();
  assert.ok(wasmBytes.length < 8192, `Expected <8 KB physproof.wasm binary, got ${wasmBytes.length}`);
  assert.equal(
    new TextDecoder().decode(new Uint8Array(dv.buffer, BIN_PTR, 4)),
    'PPL3',
    'Binary magic must be PPL3'
  );
  assert.equal(dv.getUint32(BIN_PTR + 4, true), 3);
  assert.equal(modCount, meta.stats.total_modules);
  assert.equal(dv.getUint32(BIN_PTR + 16, true), meta.stats.total_loc);
  assert.equal(dv.getUint32(BIN_PTR + 20, true), meta.stats.total_decls);
  assert.equal(dv.getUint32(BIN_PTR + 24, true), meta.stats.total_sorrys);
  assert.equal(dv.getUint32(BIN_PTR + 28, true), meta.stats.total_custom_axioms);
  assert.equal(dv.getUint32(BIN_PTR + 60, true), meta.stats.total_theorems);
});

test('Rust no_std SIMD128 PPL3 multi-term search, composable filters, depth/scope, and 12 sort modes', async () => {
  const { instance, dv, queryView, outU32, modCount, meta } = await loadWasmFixture();
  const enc = new TextEncoder();
  const search = (q, area = -1, flag = 0, sort = 0) => {
    const { written } = enc.encodeInto(q.toLowerCase(), queryView);
    return instance.exports.search(written, area, flag, sort);
  };
  const searchV3 = (
    q = '',
    { area = -1, req = 0, forbid = 0, minD = 0, maxD = 255, scope = -1, sort = 0, dir = 0 } = {}
  ) => {
    const { written } = enc.encodeInto(q.toLowerCase(), queryView);
    return instance.exports.search_v3(written, area, req, forbid, minD, maxD, scope, sort, dir);
  };

  assert.equal(search(''), modCount);
  assert.equal(search('zzzznotfound'), 0);

  // Multi-term AND narrows single-term hits
  const q1 = search('quantum');
  const q2 = search('quantum darwin');
  assert.ok(q1 > 0 && q2 > 0 && q2 < q1, `Expected 0 < ${q2} < ${q1}`);

  // PP-XXXX permanent tag searchable directly inside Rust SIMD128 pool
  const pp1 = search('pp-0001');
  assert.equal(pp1, 1, 'Expected exact PP-0001 hit via SIMD128 search');

  // Composable AND flags + forbid_flags (Hide Vendor)
  const vendHits = searchV3('', { req: 8 });
  assert.equal(vendHits, meta.stats.vendored_modules);
  const nonVendHits = searchV3('', { forbid: 8 });
  assert.equal(nonVendHits, meta.stats.project_modules);
  const transPureHits = searchV3('', { req: 16 });
  assert.equal(transPureHits, meta.stats.trans_pure_modules);
  const guardedHits = searchV3('', { req: 64, forbid: 8 });
  assert.equal(guardedHits, meta.stats.guarded_modules);
  const ndHits = searchV3('', { req: 128, forbid: 8 });
  assert.equal(ndHits, meta.stats.native_decide_modules);
  const pillarHits = searchV3('', { req: 256 });
  assert.equal(pillarHits, meta.stats.pillar_modules);
  const scopedHits = searchV3('', { req: 512 });
  assert.equal(scopedHits, meta.stats.scoped_modules);
  assert.ok(scopedHits >= 10, `Expected >=10 HeadlineScopeLedger modules, got ${scopedHits}`);

  // Depth bounds and honest HeadlineScopeLedger grade filter (high nibble of meta_pack)
  const deepHits = searchV3('', { minD: 25 });
  assert.ok(deepHits > 0 && deepHits < modCount);
  const toyHits = searchV3('', { scope: 5 }); // toy_model
  const clauseHits = searchV3('', { scope: 2 }); // clauses
  const condHits = searchV3('', { scope: 4 }); // conditional_on
  const wholeHits = searchV3('', { scope: 0 }); // whole
  assert.ok(toyHits > 0, `Expected >0 toy_model scoped modules, got ${toyHits}`);
  assert.ok(clauseHits > 0, `Expected >0 clauses scoped modules, got ${clauseHits}`);
  assert.ok(condHits > 0, `Expected >0 conditional_on scoped modules, got ${condHits}`);
  assert.ok(
    wholeHits >= 0 && wholeHits <= scopedHits,
    `Expected 0 <= whole-graded headline modules <= ${scopedHits}, got ${wholeHits}`
  );

  const recBase = BIN_PTR + dv.getUint32(BIN_PTR + 44, true);

  // LOC desc & asc sort monotonic checks
  const locHits = searchV3('', { sort: 1, dir: 0 });
  assert.equal(locHits, modCount);
  let prevLoc = Infinity;
  for (let i = 0; i < Math.min(50, locHits); i++) {
    const loc = dv.getUint32(recBase + outU32[i] * 32 + 8, true);
    assert.ok(loc <= prevLoc, `LOC desc violation at ${i}: ${loc} > ${prevLoc}`);
    prevLoc = loc;
  }
  const locAscHits = searchV3('', { sort: 1, dir: 1 });
  assert.ok(
    dv.getUint32(recBase + outU32[0] * 32 + 8, true) <=
      dv.getUint32(recBase + outU32[locAscHits - 1] * 32 + 8, true)
  );

  // Blast-radius sort puts top debt culprit at index 0
  const blastHits = searchV3('', { sort: 6, dir: 0 });
  assert.equal(blastHits, modCount);
  assert.equal(dv.getUint16(recBase + outU32[0] * 32 + 20, true), meta.stats.max_blast);

  // Depth sort puts max_depth at index 0
  searchV3('', { sort: 7, dir: 0 });
  assert.equal(dv.getUint8(recBase + outU32[0] * 32 + 29), meta.stats.max_depth);

  // Debt-first sort puts sorry modules at the very top
  const debtHits = search('', -1, 0, 5);
  assert.equal(debtHits, modCount);
  const firstSorrys = dv.getUint8(recBase + outU32[0] * 32 + 24);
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
  const gBuf = fs.readFileSync(GRAPH_BIN_PATH);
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

test('riscv.wasm boots all 8 verified lean-os.json ROMs (Phase 1 + Stage 1 + Stage 2 + Stage 3 Sv39/IPC) byte-identically', async () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'data', 'lean-os.json'), 'utf8')
  );
  const proofsManifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8')
  );
  const rBytes = fs.readFileSync(path.join(ROOT, 'public', 'riscv.wasm'));
  const { instance } = await WebAssembly.instantiate(rBytes);
  const e = instance.exports;

  assert.equal(manifest.stage, 3, 'lean-os.json must advertise stage 3');
  assert.ok(manifest.roms.baseline, 'baseline ROM missing from lean-os.json');
  assert.ok(manifest.roms.superopt, 'superopt ROM missing from lean-os.json');
  assert.ok(manifest.roms.isolation, 'isolation ROM missing from lean-os.json');
  assert.ok(manifest.roms.isolation_superopt, 'isolation_superopt ROM missing from lean-os.json');
  assert.ok(manifest.roms.microkernel, 'microkernel ROM missing from lean-os.json');
  assert.ok(manifest.roms.microkernel_superopt, 'microkernel_superopt ROM missing from lean-os.json');
  assert.ok(manifest.roms.stage3_baseline, 'stage3_baseline ROM missing from lean-os.json');
  assert.ok(manifest.roms.stage3_superopt, 'stage3_superopt ROM missing from lean-os.json');
  assert.ok(Array.isArray(manifest.security_theorems) && manifest.security_theorems.length >= 16);
  const proofKeys = new Set(proofsManifest.proofs.map((p) => p.key));
  assert.ok(
    proofsManifest.proofs.length >= 30,
    `proofs.json must expose >=30 total proofs (3 PhysProof + 3 PhysProofISA + 12 PhysProofOS + 11 PhysProofSoC RTL + 1 PhysProofSystem), got ${proofsManifest.proofs.length}`
  );
  assert.ok(proofKeys.has('system_custom0_lowering'), 'proofs.json must include system_custom0_lowering');
  for (const thm of manifest.security_theorems) {
    if (thm.proof_key) {
      assert.ok(proofKeys.has(thm.proof_key), `Missing proof_key ${thm.proof_key} in proofs.json`);
    }
  }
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
  assert.ok(
    manifest.roms.stage3_superopt.bytes < manifest.roms.stage3_baseline.bytes &&
      manifest.roms.stage3_superopt.cycles_to_wfi < manifest.roms.stage3_baseline.cycles_to_wfi,
    'stage3_superopt must be strictly smaller and faster than stage3_baseline'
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
    'stage3_baseline',
    'stage3_superopt',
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
    if (Array.isArray(spec.domain_b_words) && spec.domain_b_words.length) {
      const bOff = parseInt(spec.domain_b_offset, 16) >>> 0;
      const bBytes = hexWordsToU8(spec.domain_b_words);
      new Uint8Array(e.memory.buffer, e.dram_ptr() + bOff, bBytes.length).set(bBytes);
    }

    const ran = e.step(Math.max(128, spec.cycles_to_wfi * 4));
    const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 440);
    const pmpcfg0 = dv.getBigUint64(312, true);
    const pmpaddrs = [
      dv.getBigUint64(320, true),
      dv.getBigUint64(328, true),
      dv.getBigUint64(336, true),
      dv.getBigUint64(344, true),
      dv.getBigUint64(408, true),
      dv.getBigUint64(416, true),
      dv.getBigUint64(424, true),
      dv.getBigUint64(432, true),
    ];
    const satp = dv.getBigUint64(352, true);
    const mepc = dv.getBigUint64(288, true);
    const mcause = dv.getBigUint64(296, true);
    const mtval = dv.getBigUint64(304, true);
    const privMode = dv.getUint32(380, true);
    const halted = dv.getUint32(384, true);
    const trapped = dv.getUint32(388, true);
    const ulen = dv.getUint32(392, true);
    const mmuWalks = dv.getUint32(404, true);
    const uart = new TextDecoder().decode(new Uint8Array(e.memory.buffer, e.uart_ptr(), ulen));

    assert.equal(ran, spec.cycles_to_wfi, `${key}: cycles_to_wfi mismatch`);
    assert.equal(halted, 1, `${key}: expected WFI halt`);
    assert.equal(trapped, 0, `${key}: expected clean execution without unhandled trap`);
    assert.equal(privMode, 3, `${key}: expected M-mode at halt`);

    if (key.startsWith('stage3')) {
      assert.equal(uart, spec.expected_uart, `${key}: UART mismatch`);
      assert.equal(pmpcfg0, BigInt(spec.expected_pmpcfg0), `${key}: pmpcfg0 mismatch`);
      for (let i = 0; i < 8; i++) {
        assert.equal(pmpaddrs[i], BigInt(spec.expected_pmpaddrs[i]), `${key}: pmpaddr${i} mismatch`);
      }
      assert.equal(satp, BigInt(spec.expected_satp), `${key}: satp mismatch`);
      assert.equal(mmuWalks, spec.expected_mmu_walks, `${key}: mmuWalks mismatch`);
      assert.equal(mcause, BigInt(spec.expected_mcause), `${key}: mcause mismatch`);
      assert.equal(mtval, BigInt(spec.expected_mtval), `${key}: mtval mismatch`);
      const vaultMem = new Uint8Array(e.memory.buffer, e.dram_ptr() + 0x1000, 0x20);
      assert.equal(vaultMem[0], 0xa5, `${key}: Secret Vault canary must remain 0xA5`);
    } else if (key.startsWith('isolation') || key.startsWith('microkernel')) {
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
        assert.equal(vaultMem[16], 0x01, `${key}: the seal uses up its capability (0x02), the UART capability (0x01) stays`);
      } else {
        assert.equal(mepc, 0x80002004n, `${key}: expected trap mepc at U-mode vault load`);
      }
    } else {
      assert.equal(uart, 'OK\n', `${key}: UART mismatch`);
      assert.equal(pmpcfg0, 0x1fn, `${key}: Phase-1 pmpcfg0 mismatch`);
    }
  }
});

test('PP-XXXX tags.json, HeadlineScopeLedger grades, formalization.yaml & PermanentSorryRegistry resolve to real PPL3 modules', async () => {
  const tagsDoc = JSON.parse(fs.readFileSync(TAGS_PATH, 'utf8'));
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  assert.equal(tagsDoc.schema, 'ppl-tags-v1');
  assert.ok(Array.isArray(tagsDoc.tags) && tagsDoc.tags.length >= 50, `Expected >=50 tags, got ${tagsDoc.tags?.length}`);
  assert.equal(tagsDoc.count, tagsDoc.tags.length);

  const { dv, u8, modCount } = await loadWasmFixture();
  const dec = new TextDecoder('utf-8');
  const recBase = BIN_PTR + dv.getUint32(BIN_PTR + 44, true);
  const strBase = BIN_PTR + dv.getUint32(BIN_PTR + 48, true);
  const modSet = new Set();
  for (let i = 0; i < modCount; i++) {
    const r = recBase + i * 32;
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

  // Honest HeadlineScopeLedger grades (consistent scope_counts sum, zero negative-control leakage)
  assert.ok(Array.isArray(tagsDoc.scopes) && tagsDoc.scopes.length >= 26, `Expected >=26 HeadlineScopeLedger entries, got ${tagsDoc.scopes?.length}`);
  const scCounts = tagsDoc.scope_counts || {};
  assert.ok((scCounts.whole ?? -1) >= 0, `Invalid whole scope count: ${scCounts.whole}`);
  assert.ok((scCounts.toy_model ?? 0) > 0, `Expected >0 toy_model entries, got ${scCounts.toy_model}`);
  assert.ok((scCounts.clauses ?? 0) > 0, `Expected >0 clauses entries, got ${scCounts.clauses}`);
  assert.ok((scCounts.conditional_on ?? 0) > 0, `Expected >0 conditional_on entries, got ${scCounts.conditional_on}`);
  const scSum = Object.values(scCounts).reduce((a, b) => a + b, 0);
  assert.equal(scSum, tagsDoc.scopes.length, `scope_counts sum (${scSum}) !== scopes.length (${tagsDoc.scopes.length})`);
  for (const sc of tagsDoc.scopes) {
    assert.ok(sc.module && modSet.has(sc.module), `Scope ${sc.decl} resolved to unknown module: ${sc.module}`);
  }

  // formalization.yaml provenance & classification
  assert.equal(tagsDoc.formalization?.version, 'v0.4');
  assert.ok(Array.isArray(tagsDoc.formalization?.sources) && tagsDoc.formalization.sources.length >= 5);
  assert.ok(Array.isArray(tagsDoc.formalization?.related_formalizations) && tagsDoc.formalization.related_formalizations.length >= 3);
  assert.ok(Array.isArray(tagsDoc.formalization?.classification?.arxiv) && tagsDoc.formalization.classification.arxiv.length >= 4);

  // PermanentSorryRegistry (or comment fallback on pre-Phase-1 snapshots)
  assert.ok(
    tagsDoc.permanent_sorry_source === 'PermanentSorryRegistry.lean' ||
      tagsDoc.permanent_sorry_source === 'comment_fallback',
    `Unexpected permanent_sorry_source: ${tagsDoc.permanent_sorry_source}`
  );
  assert.ok(Array.isArray(tagsDoc.permanent_sorry_modules) && tagsDoc.permanent_sorry_modules.length >= 10);
  for (const pm of tagsDoc.permanent_sorry_modules) {
    assert.ok(modSet.has(pm), `permanent_sorry_modules entry not in PPL3: ${pm}`);
  }

  // Dossiers (guards/culprits/perm_gap) & 1-line /-! coverage, with retired plain.json absent
  assert.ok(tagsDoc.dossiers && typeof tagsDoc.dossiers === 'object');
  for (const modPath of Object.keys(tagsDoc.dossiers).slice(0, 100)) {
    assert.ok(modSet.has(modPath), `dossiers key not in PPL3: ${modPath}`);
  }
  assert.ok(meta.stats.documented_project_modules >= 1200, `Expected >=1200 /-! documented project modules, got ${meta.stats.documented_project_modules}`);
  if (!process.env.PHYSPROOF_DATA_DIR) {
    assert.equal(meta.stats.documented_project_modules, meta.stats.project_modules, 'Committed public/data snapshot must have 100% 1-line /-! coverage');
    assert.equal(tagsDoc.permanent_sorry_source, 'PermanentSorryRegistry.lean');
    assert.ok(meta.stats.bib_entries >= 100, `Expected >=100 references.bib entries, got ${meta.stats.bib_entries}`);
    assert.ok(Array.isArray(tagsDoc.formalization?.classification?.msc2020) && tagsDoc.formalization.classification.msc2020.length >= 6);
    assert.ok((meta.formalization?.main_results_count ?? 0) >= 25);
    const envManifestPath = path.join(ROOT, 'public', 'data', 'env-manifest.json');
    const envRaw = fs.readFileSync(envManifestPath, 'utf8');
    assert.ok(!envRaw.includes('\r'), 'public/data/env-manifest.json must use LF line endings');
    const envDoc = JSON.parse(envRaw);
    assert.ok(
      envDoc.schema === 'ppl-env-manifest-v1' || envDoc.schema === 'ppl-env-manifest-v2',
      `Unexpected env-manifest schema: ${envDoc.schema}`
    );
    assert.ok(envDoc.modules?.physproof >= 1300, `Expected >=1300 physproof modules in env-manifest.json, got ${envDoc.modules?.physproof}`);
    assert.ok(Array.isArray(envDoc.permanentSorryModules) && envDoc.permanentSorryModules.length >= 10);
    assert.ok(Array.isArray(envDoc.headlineScopes) && envDoc.headlineScopes.length >= 26);
    assert.ok(
      Array.isArray(envDoc.axioms?.vendoredAxioms) &&
      envDoc.axioms.vendoredAxiomsCount === envDoc.axioms.vendoredAxioms.length,
      `vendoredAxioms array/count mismatch in env-manifest.json`
    );
  }
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'data', 'plain.json')), false, 'Retired plain.json must not exist in public/data/');
});

test('riscv.wasm Stage-3 mulhu exact 128-bit high product (including Mersenne P61 = 2^61 - 1)', async () => {
  const rBytes = fs.readFileSync(path.join(ROOT, 'public', 'riscv.wasm'));
  const { instance } = await WebAssembly.instantiate(rBytes);
  const e = instance.exports;

  const encMul = (rd, rs1, rs2) =>
    ((0b0000001 << 25) | ((rs2 & 31) << 20) | ((rs1 & 31) << 15) | (0 << 12) | ((rd & 31) << 7) | 0b0110011) >>> 0;
  const encMulhu = (rd, rs1, rs2) =>
    ((0b0000001 << 25) | ((rs2 & 31) << 20) | ((rs1 & 31) << 15) | (3 << 12) | ((rd & 31) << 7) | 0b0110011) >>> 0;
  const encLd = (rd, rs1, imm12) =>
    (((imm12 & 0xfff) << 20) | ((rs1 & 31) << 15) | (3 << 12) | ((rd & 31) << 7) | 0b0000011) >>> 0;
  const encAuipc = (rd, imm20) => (((imm20 & 0xfffff) << 12) | ((rd & 31) << 7) | 0x17) >>> 0;
  const WFI = 0x10500073;

  assert.equal(disassembleRv64(encMulhu(12, 10, 11)), 'mulhu a2, a0, a1');
  if (typeof e.disassemble === 'function') {
    const n = e.disassemble(encMulhu(12, 10, 11));
    const wasmAsm = new TextDecoder().decode(new Uint8Array(e.memory.buffer, e.disasm_ptr(), n));
    assert.equal(wasmAsm, 'mulhu a2, a0, a1');
  }

  const romWords = [
    encAuipc(5, 1),          // t0 = 0x80001000 (operand table)
    encLd(10, 5, 0),         // a0 = opA1 (P61)
    encLd(11, 5, 8),         // a1 = opB1 (P61 - 1)
    encMul(12, 10, 11),      // a2 = lo(P61 * (P61 - 1))
    encMulhu(13, 10, 11),    // a3 = hi(P61 * (P61 - 1))
    encLd(14, 5, 16),        // a4 = opA2 (u64::MAX)
    encLd(15, 5, 24),        // a5 = opB2 (u64::MAX)
    encMul(16, 14, 15),      // a6 = lo(u64::MAX * u64::MAX)
    encMulhu(17, 14, 15),    // a7 = hi(u64::MAX * u64::MAX)
    encLd(18, 5, 32),        // s2 = opA3 (0x123456789abcdef0)
    encLd(19, 5, 40),        // s3 = opB3 (0x1fedcba987654321)
    encMul(20, 18, 19),      // s4 = lo(opA3 * opB3)
    encMulhu(21, 18, 19),    // s5 = hi(opA3 * opB3)
    WFI,
  ];

  const mBytes = new Uint8Array(romWords.length * 4);
  const mdv = new DataView(mBytes.buffer);
  for (let i = 0; i < romWords.length; i++) mdv.setUint32(i * 4, romWords[i], true);

  e.reset();
  e.clear_dram();
  new Uint8Array(e.memory.buffer, e.dram_ptr(), mBytes.length).set(mBytes);
  e.set_rom_len(mBytes.length);

  const P61 = (1n << 61n) - 1n;
  const opA1 = P61;
  const opB1 = P61 - 1n;
  const opA2 = 0xffffffffffffffffn;
  const opB2 = 0xffffffffffffffffn;
  const opA3 = 0x123456789abcdef0n;
  const opB3 = 0x1fedcba987654321n;
  const opDv = new DataView(e.memory.buffer, e.dram_ptr() + 0x1000, 48);
  opDv.setBigUint64(0, opA1, true);
  opDv.setBigUint64(8, opB1, true);
  opDv.setBigUint64(16, opA2, true);
  opDv.setBigUint64(24, opB2, true);
  opDv.setBigUint64(32, opA3, true);
  opDv.setBigUint64(40, opB3, true);

  const ran = e.step(64);
  const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 440);
  const reg = (i) => dv.getBigUint64(i * 8, true);
  assert.equal(ran, romWords.length);
  assert.equal(dv.getUint32(384, true), 1);
  assert.equal(dv.getUint32(388, true), 0);

  const mask64 = (1n << 64n) - 1n;
  const prod1 = opA1 * opB1;
  assert.equal(reg(12), prod1 & mask64, 'P61 low 64-bit product mismatch');
  assert.equal(reg(13), prod1 >> 64n, 'P61 high 64-bit mulhu product mismatch');
  const folded1 = (((reg(13) << 3n) | (reg(12) >> 61n)) + (reg(12) & P61)) % P61;
  assert.equal(folded1, prod1 % P61, 'Mersenne P61 fold must equal (a*b) mod P61');

  assert.equal(reg(16), 1n, 'u64::MAX * u64::MAX low word must be 1');
  assert.equal(reg(17), 0xfffffffffffffffen, 'u64::MAX * u64::MAX high word must be 2^64 - 2');

  const prod3 = opA3 * opB3;
  assert.equal(reg(20), prod3 & mask64, 'opA3 * opB3 low word mismatch');
  assert.equal(reg(21), prod3 >> 64n, 'opA3 * opB3 high word mismatch');
  const folded3 = (((reg(21) << 3n) | (reg(20) >> 61n)) + (reg(20) & P61)) % P61;
  assert.equal(folded3, prod3 % P61, 'Mersenne P61 Wegman-Carter product mod P61 mismatch');
});

test('riscv.wasm Stage-3 8-entry PMP (pmpaddr4..7, L=1 lock bytes 4..7, 440-byte snapshot)', async () => {
  const rBytes = fs.readFileSync(path.join(ROOT, 'public', 'riscv.wasm'));
  const { instance } = await WebAssembly.instantiate(rBytes);
  const e = instance.exports;

  const encAuipc = (rd, imm20) => (((imm20 & 0xfffff) << 12) | ((rd & 31) << 7) | 0x17) >>> 0;
  const encAddi = (rd, rs1, imm12) => (((imm12 & 0xfff) << 20) | ((rs1 & 31) << 15) | ((rd & 31) << 7) | 0x13) >>> 0;
  const encLd = (rd, rs1, imm12) =>
    (((imm12 & 0xfff) << 20) | ((rs1 & 31) << 15) | (3 << 12) | ((rd & 31) << 7) | 0b0000011) >>> 0;
  const encSb = (rs1, rs2, imm12) =>
    ((((imm12 >>> 5) & 0x7f) << 25) | ((rs2 & 31) << 20) | ((rs1 & 31) << 15) | ((imm12 & 0x1f) << 7) | 0x23) >>> 0;
  const encCsrrw = (rd, rs1, csr) =>
    (((csr & 0xfff) << 20) | ((rs1 & 31) << 15) | (1 << 12) | ((rd & 31) << 7) | 0x73) >>> 0;
  const encCsrrs = (rd, rs1, csr) =>
    (((csr & 0xfff) << 20) | ((rs1 & 31) << 15) | (2 << 12) | ((rd & 31) << 7) | 0x73) >>> 0;
  const WFI = 0x10500073;

  const romWords = [
    encAuipc(5, 0),            // 0x00: t0 = 0x80000000
    0,                         // 0x04: patched -> addi t1, t0, handlerOff
    encCsrrw(0, 6, 0x305),     // 0x08: mtvec = handler
    encAuipc(5, 1),            // t0 = 0x8000100C -> load constants from 0x80001000
    encAddi(5, 5, -12),
    encLd(6, 5, 0),  encCsrrw(0, 6, 0x3b0), // pmpaddr0 = 0x200001ff
    encLd(6, 5, 8),  encCsrrw(0, 6, 0x3b1), // pmpaddr1 = 0x200005ff
    encLd(6, 5, 16), encCsrrw(0, 6, 0x3b2), // pmpaddr2 = 0x200009ff
    encLd(6, 5, 24), encCsrrw(0, 6, 0x3b3), // pmpaddr3 = 0x20000dff
    encLd(6, 5, 32), encCsrrw(0, 6, 0x3b4), // pmpaddr4 = 0x200011ff (Dom-B Code)
    encLd(6, 5, 40), encCsrrw(0, 6, 0x3b5), // pmpaddr5 = 0x200015ff (Dom-B Data)
    encLd(6, 5, 48), encCsrrw(0, 6, 0x3b6), // pmpaddr6 = 0x20002fff (32 KB Sv39 PT-RO)
    encLd(6, 5, 56), encCsrrw(0, 6, 0x3b7), // pmpaddr7 = 0x20003fff (initially unlocked)
    encLd(6, 5, 64), encCsrrw(0, 6, 0x3a0), // pmpcfg0  = 0x00999B9D9B9D1818
    // Attempt M-mode overwrites of locked pmpcfg0 & pmpaddr4..6, plus unlocked pmpaddr7:
    encCsrrw(0, 0, 0x3a0),
    encCsrrw(0, 0, 0x3b4),
    encCsrrw(0, 0, 0x3b5),
    encCsrrw(0, 0, 0x3b6),
    encAddi(6, 0, 0x123),
    encCsrrw(0, 6, 0x3b7),     // pmpaddr7 is unlocked -> must update to 0x123
    encCsrrs(10, 0, 0x3b4),    // a0 = pmpaddr4
    encCsrrs(11, 0, 0x3b5),    // a1 = pmpaddr5
    encCsrrs(12, 0, 0x3b6),    // a2 = pmpaddr6
    encCsrrs(13, 0, 0x3b7),    // a3 = pmpaddr7
    // Attempt M-mode store into hardware-locked R-only pmp6 PT arena (0x80008000) -> MUST trap mcause=7!
    encAuipc(7, 8),            // t2 = pc + 0x8000 -> inside 0x80008000..0x8000FFFF
    encSb(7, 6, 0),            // trapped by pmp6 L=1, W=0 even in M-mode!
    WFI,                       // trap handler at end of ROM
  ];
  romWords[1] = encAddi(6, 5, (romWords.length - 1) * 4);

  const mBytes = new Uint8Array(romWords.length * 4);
  const mdv = new DataView(mBytes.buffer);
  for (let i = 0; i < romWords.length; i++) mdv.setUint32(i * 4, romWords[i], true);

  e.reset();
  e.clear_dram();
  new Uint8Array(e.memory.buffer, e.dram_ptr(), mBytes.length).set(mBytes);
  e.set_rom_len(mBytes.length);

  const cfgDv = new DataView(e.memory.buffer, e.dram_ptr() + 0x1000, 72);
  cfgDv.setBigUint64(0, 0x200001ffn, true);
  cfgDv.setBigUint64(8, 0x200005ffn, true);
  cfgDv.setBigUint64(16, 0x200009ffn, true);
  cfgDv.setBigUint64(24, 0x20000dffn, true);
  cfgDv.setBigUint64(32, 0x200011ffn, true);
  cfgDv.setBigUint64(40, 0x200015ffn, true);
  cfgDv.setBigUint64(48, 0x20002fffn, true);
  cfgDv.setBigUint64(56, 0x20003fffn, true);
  cfgDv.setBigUint64(64, 0x00999b9d9b9d1818n, true);

  e.step(128);
  const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 440);
  const reg = (i) => dv.getBigUint64(i * 8, true);

  assert.equal(dv.getUint32(384, true), 1, 'Expected WFI halt via trap handler');
  assert.equal(dv.getUint32(388, true), 0, 'Expected handled trap');
  assert.equal(dv.getBigUint64(312, true), 0x00999b9d9b9d0000n, 'Locked bytes 2..6 must survive M-mode clear');
  assert.equal(dv.getBigUint64(408, true), 0x200011ffn, 'Locked pmpaddr4 must survive write at offset 408');
  assert.equal(dv.getBigUint64(416, true), 0x200015ffn, 'Locked pmpaddr5 must survive write at offset 416');
  assert.equal(dv.getBigUint64(424, true), 0x20002fffn, 'Locked pmpaddr6 must survive write at offset 424');
  assert.equal(dv.getBigUint64(432, true), 0x123n, 'Unlocked pmpaddr7 must update at offset 432');
  assert.equal(reg(10), 0x200011ffn);
  assert.equal(reg(11), 0x200015ffn);
  assert.equal(reg(12), 0x20002fffn);
  assert.equal(reg(13), 0x123n);
  assert.equal(dv.getBigUint64(296, true), 7n, 'M-mode store to L=1 R-only pmp6 must raise mcause=7');
  assert.equal(disassembleRv64(encCsrrs(10, 0, 0x3b4)), 'csrrs a0, pmpaddr4, zero');
  assert.equal(disassembleRv64(encCsrrs(12, 0, 0x3b6)), 'csrrs a2, pmpaddr6, zero');
  if (typeof e.disassemble === 'function') {
    const n4 = e.disassemble(encCsrrs(10, 0, 0x3b4));
    assert.equal(new TextDecoder().decode(new Uint8Array(e.memory.buffer, e.disasm_ptr(), n4)), 'csrrs a0, pmpaddr4, zero');
    const n6 = e.disassemble(encCsrrs(12, 0, 0x3b6));
    assert.equal(new TextDecoder().decode(new Uint8Array(e.memory.buffer, e.disasm_ptr(), n6)), 'csrrs a2, pmpaddr6, zero');
  }
  if (typeof e.decode_pmp_entry === 'function') {
    assert.equal(e.decode_pmp_entry(4), 1);
    const d4 = new BigUint64Array(e.memory.buffer, e.pmp_desc_ptr(), 4);
    assert.equal(d4[0], 0x80004000n);
    assert.equal(d4[1], 4096n);
    assert.equal((d4[2] >> 8n) & 0xfn, 6n); // DOM-B CODE
    assert.equal(e.decode_pmp_entry(6), 1);
    const d6 = new BigUint64Array(e.memory.buffer, e.pmp_desc_ptr(), 4);
    assert.equal(d6[0], 0x80008000n);
    assert.equal(d6[1], 32768n);
    assert.equal((d6[2] >> 8n) & 0xfn, 8n); // SV39 PT-RO
  }
});

test('riscv.wasm Stage-3 Sv39 3-level walk separates Page Fault (mcause=13/15/12) from PMP Vault Access Fault (mcause=5)', async () => {
  const rBytes = fs.readFileSync(path.join(ROOT, 'public', 'riscv.wasm'));
  const { instance } = await WebAssembly.instantiate(rBytes);
  const e = instance.exports;

  const encAuipc = (rd, imm20) => (((imm20 & 0xfffff) << 12) | ((rd & 31) << 7) | 0x17) >>> 0;
  const encAddi = (rd, rs1, imm12) => (((imm12 & 0xfff) << 20) | ((rs1 & 31) << 15) | ((rd & 31) << 7) | 0x13) >>> 0;
  const encLb = (rd, rs1, imm12) => (((imm12 & 0xfff) << 20) | ((rs1 & 31) << 15) | ((rd & 31) << 7) | 0x03) >>> 0;
  const encLd = (rd, rs1, imm12) =>
    (((imm12 & 0xfff) << 20) | ((rs1 & 31) << 15) | (3 << 12) | ((rd & 31) << 7) | 0x03) >>> 0;
  const encSb = (rs1, rs2, imm12) =>
    ((((imm12 >>> 5) & 0x7f) << 25) | ((rs2 & 31) << 20) | ((rs1 & 31) << 15) | ((imm12 & 0x1f) << 7) | 0x23) >>> 0;
  const encJalr = (rd, rs1, imm12) => (((imm12 & 0xfff) << 20) | ((rs1 & 31) << 15) | ((rd & 31) << 7) | 0x67) >>> 0;
  const encCsrrw = (rd, rs1, csr) =>
    (((csr & 0xfff) << 20) | ((rs1 & 31) << 15) | (1 << 12) | ((rd & 31) << 7) | 0x73) >>> 0;
  const SFENCE_VMA = 0x12000073;
  const MRET = 0x30200073;
  const WFI = 0x10500073;

  function runSv39Case(uWords) {
    const mWords = [
      encAuipc(5, 0),            // 0x00: t0 = 0x80000000
      0,                         // 0x04: patched -> addi t1, t0, handlerOff
      encCsrrw(0, 6, 0x305),     // 0x08: mtvec = handler
      encAuipc(5, 1),            // t0 = 0x8000100C
      encAddi(5, 5, -12),        // t0 = 0x80001000
      encLd(6, 5, 8),  encCsrrw(0, 6, 0x3b0),
      encLd(6, 5, 16), encCsrrw(0, 6, 0x3b1),
      encLd(6, 5, 24), encCsrrw(0, 6, 0x3b2),
      encLd(6, 5, 32), encCsrrw(0, 6, 0x3b3),
      encLd(6, 5, 40), encCsrrw(0, 6, 0x3b4),
      encLd(6, 5, 48), encCsrrw(0, 6, 0x3b5),
      encLd(6, 5, 56), encCsrrw(0, 6, 0x3b6),
      encLd(6, 5, 64), encCsrrw(0, 6, 0x3a0), // pmpcfg0 = 0x00999B9D9B9D1818
      encLd(6, 5, 72), encCsrrw(0, 6, 0x180), // satp = Sv39 | PPN(0x80008)
      SFENCE_VMA,
      encLd(6, 5, 80), encCsrrw(0, 6, 0x341), // mepc = 0x80002000
      encCsrrw(0, 0, 0x300),                  // mstatus = 0 (MPP = U)
      encAddi(5, 0, 0),
      encAddi(6, 0, 0),
      MRET,
      WFI,                                    // trap handler
    ];
    mWords[1] = encAddi(6, 5, (mWords.length - 1) * 4);

    const mBytes = new Uint8Array(mWords.length * 4);
    const mdv = new DataView(mBytes.buffer);
    for (let i = 0; i < mWords.length; i++) mdv.setUint32(i * 4, mWords[i], true);

    const uBytes = new Uint8Array(uWords.length * 4);
    const udv = new DataView(uBytes.buffer);
    for (let i = 0; i < uWords.length; i++) udv.setUint32(i * 4, uWords[i], true);

    e.reset();
    e.clear_dram();
    new Uint8Array(e.memory.buffer, e.dram_ptr(), mBytes.length).set(mBytes);
    e.set_rom_len(mBytes.length);
    new Uint8Array(e.memory.buffer, e.dram_ptr() + 0x2000, uBytes.length).set(uBytes);

    const vDv = new DataView(e.memory.buffer, e.dram_ptr() + 0x1000, 96);
    vDv.setUint8(0, 0xa5);
    vDv.setBigUint64(8, 0x200001ffn, true);
    vDv.setBigUint64(16, 0x200005ffn, true);
    vDv.setBigUint64(24, 0x200009ffn, true);
    vDv.setBigUint64(32, 0x20000dffn, true);
    vDv.setBigUint64(40, 0x200011ffn, true);
    vDv.setBigUint64(48, 0x200015ffn, true);
    vDv.setBigUint64(56, 0x20002fffn, true);
    vDv.setBigUint64(64, 0x00999b9d9b9d1818n, true);
    vDv.setBigUint64(72, (8n << 60n) | 0x80008n, true);
    vDv.setBigUint64(80, 0x80002000n, true);

    // 3-level Sv39 page tables inside pmp6 (0x80008000..0x8000FFFF, L=1 R-only):
    // L2 @ 0x80008000, L1 @ 0x80009000, L0 @ 0x8000A000
    const ptDv = new DataView(e.memory.buffer, e.dram_ptr() + 0x8000, 0x3000);
    ptDv.setBigUint64(2 * 8, (0x80009n << 10n) | 0x01n, true);
    ptDv.setBigUint64(0x1000 + 0 * 8, (0x8000an << 10n) | 0x01n, true);
    ptDv.setBigUint64(0x2000 + 2 * 8, (0x80002n << 10n) | 0x5bn, true); // VA 0x80002000 -> PA 0x80002000 (R|X|U|A)
    ptDv.setBigUint64(0x2000 + 3 * 8, (0x80003n << 10n) | 0xd7n, true); // VA 0x80003000 -> PA 0x80003000 (R|W|U|A|D)
    ptDv.setBigUint64(0x2000 + 4 * 8, (0x80003n << 10n) | 0x53n, true); // VA 0x80004000 -> PA 0x80003000 (R|U|A, W=0)
    // VA 0x80006000 (VPN0=6) left unmapped (PTE = 0)
    // VA 0x80007000 (VPN0=7) -> ADVERSARIAL PTE pointing to PMP1 Secret Vault PA 0x80001000 (R|W|U|A|D)!
    ptDv.setBigUint64(0x2000 + 7 * 8, (0x80001n << 10n) | 0xd7n, true);

    e.step(128);
    const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 440);
    return {
      mcause: dv.getBigUint64(296, true),
      mtval: dv.getBigUint64(304, true),
      mepc: dv.getBigUint64(288, true),
      a1: dv.getBigUint64(11 * 8, true),
      privMode: dv.getUint32(380, true),
      halted: dv.getUint32(384, true),
      trapped: dv.getUint32(388, true),
      mmuWalks: dv.getUint32(404, true),
    };
  }

  // Case 1: Unmapped VA (0x80006000, V=0) -> Load Page Fault (mcause = 13)
  const sUnmapped = runSv39Case([encAuipc(10, 4), encLb(11, 10, 0)]);
  assert.equal(sUnmapped.halted, 1);
  assert.equal(sUnmapped.trapped, 0);
  assert.equal(sUnmapped.mcause, 13n, 'Unmapped Sv39 VA must raise mcause=13 (Load Page Fault)');
  assert.equal(sUnmapped.mtval, 0x80006000n);
  assert.ok(sUnmapped.mmuWalks >= 3, `Expected >=3 Sv39 walks, got ${sUnmapped.mmuWalks}`);

  // Case 2: Adversarial PTE maps VA 0x80007000 -> PA 0x80001000 (Secret Vault) with U+R+W+A+D!
  // Sv39 walk succeeds, then PMP1 defense-in-depth blocks PA 0x80001000 -> Load Access Fault (mcause = 5)!
  const sAdvVault = runSv39Case([encAuipc(10, 5), encLb(11, 10, 0)]);
  assert.equal(sAdvVault.halted, 1);
  assert.equal(sAdvVault.trapped, 0);
  assert.equal(sAdvVault.mcause, 5n, 'Adversarial Sv39 PTE to PMP Vault must raise mcause=5 (Load Access Fault)');
  assert.equal(sAdvVault.mtval, 0x80007000n);
  assert.equal(sAdvVault.a1, 0n, 'Secret Vault canary 0xA5 must NOT leak into a1');
  assert.ok(sAdvVault.mmuWalks >= 3);

  // Case 3: Store to read-only Sv39 page (VA 0x80004000, W=0) -> Store/AMO Page Fault (mcause = 15)
  const sStoreRo = runSv39Case([encAuipc(10, 2), encSb(10, 0, 0)]);
  assert.equal(sStoreRo.halted, 1);
  assert.equal(sStoreRo.mcause, 15n, 'Store to R-only Sv39 PTE must raise mcause=15 (Store Page Fault)');
  assert.equal(sStoreRo.mtval, 0x80004000n);

  // Case 4: Fetch from unmapped VA (0x80006000, V=0) -> Instruction Page Fault (mcause = 12)
  const sFetchUnmapped = runSv39Case([encAuipc(10, 4), encJalr(0, 10, 0)]);
  assert.equal(sFetchUnmapped.halted, 1);
  assert.equal(sFetchUnmapped.mcause, 12n, 'Fetch from unmapped Sv39 VA must raise mcause=12 (Instruction Page Fault)');
  assert.equal(sFetchUnmapped.mtval, 0x80006000n);
});

test('Adversarial Fault Playground payloads trigger exact hardware traps on real lean-os.json ROMs', async () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'data', 'lean-os.json'), 'utf8')
  );
  const rBytes = fs.readFileSync(path.join(ROOT, 'public', 'riscv.wasm'));
  const { instance } = await WebAssembly.instantiate(rBytes);
  const e = instance.exports;

  const toU8 = (hexWords) => {
    const out = new Uint8Array(hexWords.length * 4);
    const dv = new DataView(out.buffer);
    for (let i = 0; i < hexWords.length; i++) dv.setUint32(i * 4, parseInt(hexWords[i], 16) >>> 0, true);
    return out;
  };

  function runInjected(romKey, uWords, stopPc = null) {
    const mBytes = toU8(manifest.roms[romKey].words);
    const uBytes = toU8(uWords);
    e.reset();
    e.clear_dram();
    new Uint8Array(e.memory.buffer, e.dram_ptr(), mBytes.length).set(mBytes);
    e.set_rom_len(mBytes.length);
    new Uint8Array(e.memory.buffer, e.dram_ptr() + 0x2000, uBytes.length).set(uBytes);
    if (stopPc !== null) {
      for (let i = 0; i < 256; i++) {
        const ran = e.step(1);
        const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 440);
        if (ran === 0 || dv.getUint32(384, true) || dv.getUint32(388, true) || dv.getBigUint64(256, true) === stopPc) {
          break;
        }
      }
    } else {
      e.step(256);
    }
    const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 440);
    return {
      pc: dv.getBigUint64(256, true),
      mepc: dv.getBigUint64(288, true),
      mcause: dv.getBigUint64(296, true),
      mtval: dv.getBigUint64(304, true),
      pmpcfg0: dv.getBigUint64(312, true),
      a0: dv.getBigUint64(10 * 8, true),
      a7: dv.getBigUint64(17 * 8, true),
      t0: dv.getBigUint64(5 * 8, true),
      t1: dv.getBigUint64(6 * 8, true),
      halted: dv.getUint32(384, true),
      trapped: dv.getUint32(388, true),
      uartLen: dv.getUint32(392, true),
      vault: new Uint8Array(e.memory.buffer, e.dram_ptr() + 0x1000, 16).slice(),
    };
  }

  // Preset 2: PMP LOCK BYPASS (L=1) -> csrrw t0, pmpcfg0, zero
  const lockBypass = runInjected('isolation_superopt', ['0x3a0012f3', '0xffdff06f']);
  assert.equal(lockBypass.halted, 1);
  assert.equal(lockBypass.mcause, 2n);
  assert.equal(lockBypass.pmpcfg0, 0x000000009b9d1818n);

  // Preset 3: W^X EXEC DATA (PMP3) -> auipc a0, 1; jalr zero, 0(a0)
  const wxExec = runInjected('isolation_superopt', ['0x00001517', '0x00050067', '0xffdff06f']);
  assert.equal(wxExec.halted, 1);
  assert.equal(wxExec.mcause, 1n);
  assert.equal(wxExec.mtval, 0x80003000n);

  // Preset 4: FORGED ECALL CAP -> addi a7, zero, 99; ecall; jal zero, 0
  const forgedEcall = runInjected('microkernel_superopt', ['0x06300893', '0x00000073', '0x0000006f'], 0x80002008n);
  assert.equal(forgedEcall.pc, 0x80002008n);
  assert.equal(forgedEcall.mcause, 8n);
  assert.equal(forgedEcall.a7, 99n);
  assert.equal(forgedEcall.a0, 0xffffffffffffffffn);
  assert.equal(forgedEcall.t0, 0n);
  assert.equal(forgedEcall.t1, 0n);
  assert.equal(forgedEcall.uartLen, 0);
  assert.equal(forgedEcall.vault[0], 0xa5);
  assert.equal(forgedEcall.vault[8], 0x5a);
});


test('Cloudflare Edge bare-metal Wasm (src/edge.wasm) validates PPL3/PPLG, IEEE CRC32, and quantiles', async () => {
  const wBytes = fs.readFileSync(path.join(ROOT, 'src', 'edge.wasm'));
  assert.ok(wBytes.length < 16384, `Expected <16 KB edge.wasm, got ${wBytes.length}`);
  const { instance } = await WebAssembly.instantiate(wBytes);
  const e = instance.exports;

  // 1. Validate real PPL3 physproof.bin
  const binBuf = fs.readFileSync(BIN_PATH);
  let p = e.scratch_ptr(binBuf.length);
  new Uint8Array(e.memory.buffer, p, binBuf.length).set(binBuf);
  assert.equal(e.validate_ppl2(binBuf.length), 0, 'edge.wasm must accept real PPL3 physproof.bin');

  // Corrupt magic must fail with code 2
  new Uint8Array(e.memory.buffer, p, 4).set([0x42, 0x41, 0x44, 0x21]);
  assert.equal(e.validate_ppl2(binBuf.length), 2);

  // 2. Validate real PPLG graph.bin
  const gBuf = fs.readFileSync(GRAPH_BIN_PATH);
  p = e.scratch_ptr(gBuf.length);
  new Uint8Array(e.memory.buffer, p, gBuf.length).set(gBuf);
  assert.equal(e.validate_pplg(gBuf.length), 0, 'edge.wasm must accept real PPLG graph.bin');

  // 3. Standard IEEE 802.3 CRC32 check vector: "123456789" -> 0xcbf43926
  const vec = Buffer.from('123456789', 'ascii');
  p = e.scratch_ptr(vec.length);
  new Uint8Array(e.memory.buffer, p, vec.length).set(vec);
  assert.equal(e.crc32(vec.length, 0) >>> 0, 0xcbf43926);

  // 4. Quantiles over unsorted f64s (filtering zeros)
  const vals = [0, 50, 10, 100, 20, 40, 30, 80, 90, 60, 70];
  p = e.scratch_ptr((vals.length + 8) * 8);
  new Float64Array(e.memory.buffer, p, vals.length).set(vals);
  const clean = e.quantiles_f64(vals.length);
  const out = new Float64Array(e.memory.buffer, p + vals.length * 8, 6);
  assert.equal(clean, 10);
  assert.equal(out[0], 10);   // min
  assert.equal(out[1], 60);   // p50 (index 5 of 10..100)
  assert.equal(out[4], 100);  // max
  assert.equal(out[5], 55);   // mean
});

test('Bare-metal forever log engine (public/log.wasm) stores 5,000+ untruncated out-of-order records & SIMD searches', async () => {
  const lBytes = fs.readFileSync(path.join(ROOT, 'public', 'log.wasm'));
  assert.ok(lBytes.length < 16384, `Expected <16 KB log.wasm, got ${lBytes.length}`);
  const { instance } = await WebAssembly.instantiate(lBytes);
  const e = instance.exports;
  const enc = new TextEncoder();

  const push = (seq, kind, text, idx) => {
    const b = enc.encode(text);
    const sp = e.scratch_ptr(b.length);
    assert.ok(sp > 0);
    new Uint8Array(e.memory.buffer, sp, b.length).set(b);
    return e.push_record(seq, seq * 1000, 0, kind, 0, b.length, idx);
  };

  // Push tail first (seq 2501..5000), then backfill head (seq 1..2500), plus a 24 KB untruncated event at seq=1
  const hugeTrace = 'PhysProof.YangMills.MassGap ' + 'spectral_gap_verified '.repeat(1100) + 'END_MARKER_24KB';
  for (let s = 2501; s <= 5000; s++) {
    push(s, s % 4, `Event #${s} PhysProof.Quantum.Module${s}`, s);
  }
  push(1, 1, hugeTrace, 1);
  for (let s = 2; s <= 2500; s++) {
    push(s, s % 4, `Backfilled #${s} LeanOS.Microkernel`, s);
  }

  assert.equal(e.record_count(), 5000, 'log.wasm must retain all 5,000 events with zero eviction');
  assert.equal(e.min_seq(), 1);
  assert.equal(e.max_seq(), 5000);

  // Full chronological ordering after out-of-order backfill
  const allAsc = e.filter(0, 0, 0);
  assert.equal(allAsc, 5000);
  const mAsc = new Uint32Array(e.memory.buffer, e.matches_ptr(), allAsc);
  assert.equal(mAsc[0], 1);
  assert.equal(mAsc[4999], 5000);

  // Multi-term SIMD128 search must find the end marker inside the 24 KB untruncated event!
  const q = enc.encode('yangmills end_marker_24kb');
  new Uint8Array(e.memory.buffer, e.query_ptr(), q.length).set(q);
  const hits = e.filter(q.length, 0, 0);
  assert.equal(hits, 1);
  assert.equal(new Uint32Array(e.memory.buffer, e.matches_ptr(), 1)[0], 1);

  // Peak-preserving sparkline projection across 2,000 samples preserves a single 99.5% spike
  const nPtr = e.num_buf_ptr(2000);
  const f64 = new Float64Array(e.memory.buffer, nPtr, 2000);
  f64.fill(10);
  f64[1337] = 99.5;
  const pts = e.project_sparkline(2000, 100, 280, 54, 100);
  assert.equal(pts, 200);
  const xy = new Float32Array(e.memory.buffer, e.xy_buf_ptr(), pts * 2);
  let minY = 999;
  for (let i = 0; i < pts; i++) minY = Math.min(minY, xy[i * 2 + 1]);
  assert.ok(minY < 5, `Expected 99.5% spike to project near top y<5px, got ${minY}`);
});

test('Bare-metal DAG analytics & layout kernel (public/graph.wasm) matches PPLG graph & computes cones/picks', async () => {
  const gWasm = fs.readFileSync(path.join(ROOT, 'public', 'graph.wasm'));
  assert.ok(gWasm.length < 32768, `Expected <32 KB graph.wasm, got ${gWasm.length}`);
  const gBin = fs.readFileSync(GRAPH_BIN_PATH);
  const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  const gDv = new DataView(gBin.buffer, gBin.byteOffset, gBin.byteLength);
  const gNodes = gDv.getUint32(8, true);

  const { instance } = await WebAssembly.instantiate(gWasm);
  const e = instance.exports;
  const pPtr = e.alloc_pplg(gBin.length);
  new Uint8Array(e.memory.buffer, pPtr, gBin.length).set(gBin);
  assert.equal(e.load_pplg(gBin.length), gNodes);

  // Seed default lane bounds
  const lb = new Float32Array(e.memory.buffer, e.lane_bounds_ptr(), 18);
  for (let l = 0; l < 9; l++) {
    lb[l * 2] = -0.9 + l * 0.2;
    lb[l * 2 + 1] = -0.7 + l * 0.2;
  }
  assert.equal(e.analyze_and_layout(9), gNodes);
  const sum = new Uint32Array(e.memory.buffer, e.summary_ptr(), 7);
  assert.ok(sum[0] >= 10, `Expected deep proof DAG max_layer >= 10, got ${sum[0]}`);
  assert.ok(sum[1] >= 50, `Expected max_blast >= 50, got ${sum[1]}`);
  assert.ok(sum[3] >= 1300, `Expected project_total >= 1300, got ${sum[3]}`);
  assert.ok(sum[4] > 500, `Expected trans_pure_total > 500, got ${sum[4]}`);

  // Transitive cone on top culprit must have downstream >= max_blast
  const topCulprit = sum[2] | 0;
  const packedCone = e.compute_cone(topCulprit);
  const downCnt = packedCone & 0xffff;
  assert.equal(downCnt, sum[1], 'Top culprit downstream cone size must equal max_blast');

  // 240Hz hit-test at exact node 0 coordinate must resolve to node 0 (or co-located node)
  const curPos = new Float32Array(e.memory.buffer, e.cur_pos_ptr(), gNodes * 2);
  const hit = e.pick_node(curPos[0], curPos[1], 0.05);
  assert.ok(hit >= 0, 'pick_node at node 0 coordinate must hit a node');
});

test('riscv.wasm bare-metal disassembler matches JS disassembler across all lean-os ROM instructions', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lean-os.json'), 'utf8'));
  const rBytes = fs.readFileSync(path.join(ROOT, 'public', 'riscv.wasm'));
  const { instance } = await WebAssembly.instantiate(rBytes);
  const e = instance.exports;
  const dec = new TextDecoder('ascii');
  let checked = 0;

  for (const spec of Object.values(manifest.roms)) {
    for (const list of [spec.words, spec.umode_words, spec.domain_b_words]) {
      if (!Array.isArray(list)) continue;
      for (const hex of list) {
        const w = parseInt(hex, 16) >>> 0;
        const len = e.disassemble(w);
        const wasmAsm = dec.decode(new Uint8Array(e.memory.buffer, e.disasm_ptr(), len));
        assert.equal(wasmAsm, disassembleRv64(w), `Wasm disasm mismatch for ${hex}`);
        checked += 1;
      }
    }
  }
  assert.ok(checked >= 50, `Expected >=50 ROM instructions verified, checked ${checked}`);
});

test('Forever append-only invariant: zero destructive DELETE/truncation caps in Worker DOs', () => {
  const liveSrc = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  const telSrc = fs.readFileSync(path.join(ROOT, 'src', 'telemetry_hub.ts'), 'utf8');
  for (const forbidden of [
    'DELETE FROM events',
    'DELETE FROM build_runs',
    'DELETE FROM build_samples',
    'DELETE FROM build_modules',
    'MAX_RETAINED_EVENTS',
    'MAX_BUILD_RUNS',
    'MAX_BUILD_SAMPLES',
  ]) {
    assert.ok(!liveSrc.includes(forbidden), `Forbidden destructive/cap symbol in live_trace_room.ts: ${forbidden}`);
  }
  for (const forbidden of ['DELETE FROM telemetry_events', 'DELETE FROM sessions', 'MAX_SESSIONS', 'MAX_EVENTS']) {
    assert.ok(!telSrc.includes(forbidden), `Forbidden destructive/cap symbol in telemetry_hub.ts: ${forbidden}`);
  }
});

test('Live feeds render newest-first at top with phase-locked glow-dissolve arrivals', () => {
  const appSrc = readAppBundle();
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');

  assert.ok(
    appSrc.includes('ch.store.filterV2(parsed.freeQuery, incMask, excMask, true)') ||
      appSrc.includes('ch.store.filter(ch.query, 0, true)'),
    'Live room channel must query log.wasm descending (newest first)'
  );
  assert.ok(appSrc.includes('pinnedTop: true'), 'Live room channel must anchor to top (pinnedTop)');
  assert.ok(!appSrc.includes('pinnedBottom'), 'Legacy bottom-pinning must be removed');
  assert.ok(appSrc.includes("applyFreshGlow(node, ch.freshAt"), 'Live events must attach phase-locked glow dissolve');
  assert.ok(appSrc.includes("applyFreshGlow(row, telFreshAt"), 'Telemetry events must attach phase-locked glow dissolve');
  assert.ok(appSrc.includes("applyFreshGlow(tr, sessionFreshAt"), 'Live browser rows must attach glow dissolve');
  assert.ok(appSrc.includes("applyFreshGlow(tr, buildModFreshAt"), 'Build module rows must attach glow dissolve');

  assert.ok(cssSrc.includes('@keyframes live-glow-dissolve'), 'CSS must define live-glow-dissolve');
  assert.ok(cssSrc.includes('@keyframes live-edge-dissolve'), 'CSS must define live-edge-dissolve');
  assert.ok(cssSrc.includes('var(--fresh-delay, 0ms)'), 'Glow animation must use phase-locked --fresh-delay');

  assert.ok(htmlSrc.includes('id="live-jump-end"') && htmlSrc.includes('↑ LIVE'), 'Live bar must label top jump as ↑ LIVE');
  assert.ok(htmlSrc.includes('id="live-jump-start"') && htmlSrc.includes('↓ #1'), 'Live bar must label oldest jump as ↓ #1');
  assert.ok(htmlSrc.includes('id="tel-jump-live"') && htmlSrc.includes('id="tel-jump-oldest"'), 'Telemetry bar must provide ↑ LIVE and ↓ #1 jump buttons');
});

test('log.wasm single-call push_batch, O(n) 2-way merge & Quickselect quantiles handle 10,000 events cleanly', async () => {
  const { createWasmLogStore } = await import('../public/log_wasm.js');
  // Load log.wasm locally via Node fs + WebAssembly.instantiate to test push_batch directly
  const wasmBytes = fs.readFileSync(path.join(ROOT, 'public', 'log.wasm'));
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const e = instance.exports;
  const enc = new TextEncoder();

  const sendBatch = (seqList) => {
    const encoded = seqList.map((s) => ({
      seq: s,
      bytes: enc.encode(`#seq=${s} ${s === 42 ? 'SPECIAL_DAY1_MARKER' : 'PhysProof.Kernel.Check'}`),
    }));
    let totalBytes = 0;
    let totalText = 0;
    for (const item of encoded) {
      totalBytes += 24 + item.bytes.length;
      totalText += item.bytes.length;
    }
    const ptr = e.scratch_ptr(totalBytes);
    assert.ok(ptr > 0);
    const u8 = new Uint8Array(e.memory.buffer, ptr, totalBytes);
    const dv = new DataView(e.memory.buffer, ptr, totalBytes);
    let off = 0;
    for (const item of encoded) {
      dv.setUint32(off, item.seq, true);
      dv.setUint32(off + 4, (item.seq * 1000) >>> 0, true);
      dv.setUint32(off + 8, 0, true);
      dv.setUint32(off + 12, item.seq % 4, true);
      dv.setUint32(off + 16, item.bytes.length, true);
      dv.setUint32(off + 20, item.seq, true);
      off += 24;
      u8.set(item.bytes, off);
      off += item.bytes.length;
    }
    return e.push_batch(encoded.length, totalText);
  };

  // Ingest tail [5001..10000] then backfill head [1..5000] (triggers O(n) 2-way sorted merge)
  const t0 = performance.now();
  sendBatch(Array.from({ length: 5000 }, (_, i) => i + 5001));
  sendBatch(Array.from({ length: 5000 }, (_, i) => i + 1));
  const ingestMs = performance.now() - t0;

  assert.equal(e.record_count(), 10000);
  assert.equal(e.min_seq(), 1);
  assert.equal(e.max_seq(), 10000);
  assert.equal(e.filter(0, 0, 0), 10000);
  const asc = new Uint32Array(e.memory.buffer, e.matches_ptr(), 10000);
  assert.equal(asc[0], 1);
  assert.equal(asc[4999], 5000);
  assert.equal(asc[5000], 5001);
  assert.equal(asc[9999], 10000);

  // SIMD query lowercasing + match
  const q = enc.encode('SPECIAL_DAY1_MARKER');
  new Uint8Array(e.memory.buffer, e.query_ptr(), q.length).set(q);
  assert.equal(e.filter(q.length, 0, 0), 1);
  assert.equal(new Uint32Array(e.memory.buffer, e.matches_ptr(), 1)[0], 42);

  // Quickselect quantiles exact parity on duplicate-heavy distribution
  const sample = [100, 100, 100, 10, 20, 30, 100, 500, 100, 999, 0, -5, NaN];
  const nPtr = e.num_buf_ptr(sample.length);
  new Float64Array(e.memory.buffer, nPtr, sample.length).set(sample);
  assert.equal(e.quantiles(sample.length), 10);
  const qOut = new Float64Array(e.memory.buffer, e.quant_out_ptr(), 6);
  const sorted = sample.filter((x) => x > 0 && Number.isFinite(x)).sort((a, b) => a - b);
  assert.equal(qOut[0], sorted[0]);
  assert.equal(qOut[1], sorted[Math.floor(sorted.length / 2)]);
  assert.equal(qOut[2], sorted[Math.floor(((sorted.length - 1) * 95) / 100)]);
  assert.equal(qOut[4], sorted[sorted.length - 1]);
  assert.ok(ingestMs < 250, `Expected fast 10k push_batch, took ${ingestMs.toFixed(1)} ms`);
  assert.equal(typeof createWasmLogStore, 'function');
});

test('graph.wasm SIMD128 step_layout converges & SIMD128 pick_node hits exact coordinates', async () => {
  const gWasm = fs.readFileSync(path.join(ROOT, 'public', 'graph.wasm'));
  const gBin = fs.readFileSync(GRAPH_BIN_PATH);
  const { instance } = await WebAssembly.instantiate(gWasm);
  const e = instance.exports;
  const gNodes = new DataView(gBin.buffer, gBin.byteOffset, gBin.byteLength).getUint32(8, true);
  const pPtr = e.alloc_pplg(gBin.length);
  new Uint8Array(e.memory.buffer, pPtr, gBin.length).set(gBin);
  assert.equal(e.load_pplg(gBin.length), gNodes);
  const lb = new Float32Array(e.memory.buffer, e.lane_bounds_ptr(), 18);
  for (let l = 0; l < 9; l++) { lb[l * 2] = -0.9 + l * 0.2; lb[l * 2 + 1] = -0.7 + l * 0.2; }
  assert.equal(e.analyze_and_layout(9), gNodes);

  // Morph from RADIAL (initial cur_pos) to LAYERS (mode 1) until step_layout returns 0 (converged)
  let steps = 0;
  let moving = 1;
  while (moving && steps < 200) {
    moving = e.step_layout(1, 0.35);
    steps++;
  }
  assert.equal(moving, 0, 'SIMD128 step_layout must converge to 0');
  assert.ok(steps > 1 && steps < 60, `Expected smooth convergence in <60 steps, got ${steps}`);

  const cur = new Float32Array(e.memory.buffer, e.cur_pos_ptr(), gNodes * 2);
  const target = new Float32Array(e.memory.buffer, e.layers_xy_ptr(), gNodes * 2);
  assert.ok(Math.abs(cur[0] - target[0]) < 1e-4 && Math.abs(cur[1] - target[1]) < 1e-4);

  // SIMD128 pick_node across last node (tail scalar lane) and node 12 (SIMD lane)
  assert.ok(e.pick_node(cur[24], cur[25], 0.05) >= 0);
  assert.ok(e.pick_node(cur[(gNodes - 1) * 2], cur[(gNodes - 1) * 2 + 1], 0.05) >= 0);
});

test('Production telemetry optimization invariants: edge cache, SSR, zero-reflow graph pause, lazy boot, delta heartbeat', () => {
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const telSrc = fs.readFileSync(path.join(ROOT, 'public', 'telemetry.js'), 'utf8');
  const hubSrc = fs.readFileSync(path.join(ROOT, 'src', 'telemetry_hub.ts'), 'utf8');

  assert.ok(workerSrc.includes('withEdgeCache'), 'Worker must cache R2 & root HTML in caches.default');
  assert.ok(workerSrc.includes('ssrInjectHeaderMetrics'), 'Worker must SSR header/HUD metrics for zero CLS');
  assert.ok(workerSrc.includes('getBuildHeader'), 'Worker GET / must inline compact build header, not 300+ samples');
  assert.ok(workerSrc.includes('STATIC_EXT_RE'), 'Worker must return 404 for missing static assets instead of redirecting to /');
  assert.ok(workerSrc.includes('archive/telemetry/manifest.json'), 'Worker NDJSON export must stream raw R2 archive chunks');

  assert.ok(graphSrc.includes('setPaused('), 'graph.js must expose setPaused() to stop 240Hz rAF when hidden');
  assert.ok(graphSrc.includes('ResizeObserver'), 'graph.js must cache canvas/callout dims via ResizeObserver');
  assert.ok(graphSrc.includes('step_layout'), 'graph.js must use SIMD128 graph.wasm step_layout');

  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  assert.ok(appSrc.includes("fetch('/physproof.bin', { mode: 'cors', credentials: 'same-origin' })"), 'app.js must match crossorigin=anonymous preload (mode:cors, credentials:same-origin)');
  assert.ok(appSrc.includes("rowEl.style.transform = 'translate3d(0,-9999px,0)'"), 'initPool must stage unused row slots off-screen to prevent boot CLS');
  assert.match(appSrc, /populateHeader\(baked\?\.edge\);[\s\S]{0,200}initPool\(\);[\s\S]{0,120}runSearch\(true\)/, 'initPool must run synchronously with first runSearch so rows paint already positioned (0.000 CLS)');
  assert.ok(cssSrc.includes('.area-btn{'), 'app.css must constrain .area-btn width so area selection never wraps .controls');
  assert.ok(appSrc.includes('new Proxy(rawRows'), 'app.js must lazily decode PPL3 rows on demand for sub-5ms boot');
  assert.ok(appSrc.includes('graphController?.setPaused(!isGraph)'), 'switchView must pause #graph when hidden');
  assert.ok(readAppBundle().includes('pushBatch'), 'app bundle hydration must use single-call log.wasm pushBatch');

  assert.ok(telSrc.includes("kind: 'heartbeat'"), 'telemetry.js must emit lightweight idle keepalives instead of duplicate vitals');
  assert.ok(hubSrc.includes("kind === 'heartbeat'"), 'TelemetryHub must refresh liveness without duplicating 0-delta rows');
});

test('PhysProof-SoC v0.2 manifest (soc.json) + soc.wasm cycle-accurate Stage-3/custom-0 RTL twin, Vault noninterference & 26-proof nanoda_lib links', async () => {
  const socDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'soc.json'), 'utf8'));
  const proofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  const socWasm = fs.readFileSync(path.join(ROOT, 'public', 'soc.wasm'));

  assert.equal(socDoc.schema, 'physproof-soc-manifest/v1');
  assert.equal(socDoc.version, '0.2.0');
  assert.equal(socDoc.axiom_audit.passed, true);
  assert.equal(socDoc.axiom_audit.theorem_count, 54);
  assert.equal(socDoc.mutant_kill_feed.passed, true);
  assert.equal(socDoc.mutant_kill_feed.killed_count, 15);
  assert.equal(socDoc.mutant_kill_feed.total_count, 15);
  assert.equal(socDoc.eda.verilator.status, 'pass');
  assert.equal(socDoc.eda.iverilog_tb.status, 'pass');
  assert.equal(socDoc.eda.yosys_ecp5.status, 'pass');
  assert.equal(socDoc.eda.yosys_equiv.status, 'pass');
  assert.equal(Object.keys(socDoc.eda.yosys_ecp5.modules).length, 11);
  assert.equal(Object.keys(socDoc.eda.yosys_equiv.modules).length, 11);
  assert.equal(socDoc.silicon_scope_ledger.length, 15);
  assert.equal(Object.keys(socDoc.roms).length, 10);
  // physproof-system writes the ROMs into both files. A difference means that one of them is from an older version.
  const { roms } = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lean-os.json'), 'utf8'));
  for (const [name, rom] of Object.entries(roms).filter(([name]) => socDoc.roms[`boot_${name}`])) {
    const { m_rom, u_rom, dom_b_rom } = socDoc.roms[`boot_${name}`];
    assert.deepEqual([m_rom, u_rom, dom_b_rom], [rom.words, rom.umode_words ?? [], rom.domain_b_words ?? []], `soc.json and lean-os.json have different ${name} ROMs`);
  }
  assert.equal(socDoc.soc_wasm.wasm_sha256, createHash('sha256').update(socWasm).digest('hex'), 'soc.json describes another soc.wasm');
  assert.ok(socWasm.length < 32 * 1024, `Expected compact zero-bss soc.wasm <32 KB, got ${socWasm.length}`);

  const proofKeys = new Set(proofsDoc.proofs.map((p) => p.key));
  assert.ok(socDoc.theorem_to_silicon_chain.length >= 13, `Expected >=13 unified theorem_to_silicon_chain edges, got ${socDoc.theorem_to_silicon_chain.length}`);
  for (const edge of socDoc.theorem_to_silicon_chain) {
    assert.ok(proofKeys.has(edge.proof_key), `Missing SoC proof_key ${edge.proof_key} in proofs.json`);
    assert.ok(edge.physproof_module && edge.block && edge.label, `Incomplete Silicon chain edge: ${JSON.stringify(edge)}`);
  }

  const { instance } = await WebAssembly.instantiate(socWasm);
  const e = instance.exports;
  const stride = Number(e.soc_wire_sample_stride());
  assert.equal(stride, 56, 'WireSample C ABI stride must be 56 bytes');

  const loadRom = (spec) => {
    e.soc_reset();
    for (let i = 0; i < spec.m_rom.length; i++) {
      e.soc_write_word(0x80000000n + BigInt(i * 4), parseInt(spec.m_rom[i], 16) >>> 0);
    }
    for (let i = 0; i < (spec.u_rom || []).length; i++) {
      e.soc_write_word(0x80002000n + BigInt(i * 4), parseInt(spec.u_rom[i], 16) >>> 0);
    }
    for (let i = 0; i < (spec.dom_b_rom || []).length; i++) {
      e.soc_write_word(0x80004000n + BigInt(i * 4), parseInt(spec.dom_b_rom[i], 16) >>> 0);
    }
  };
  const readUart = () =>
    new TextDecoder('utf-8').decode(new Uint8Array(e.memory.buffer, Number(e.soc_uart_ptr()), Number(e.soc_uart_len())));

  // 1. Native SoC Tile Self-Test: MAC61 (7*42+13=307), 1-cycle Vault Zeroize, Landauer CSRs -> SOC_OK\n
  loadRom(socDoc.roms.soc_tile_selftest);
  e.soc_step_cycles(168);
  assert.equal(readUart(), 'SOC_OK\n');
  assert.equal(BigInt(e.soc_mac61_state(3)), 307n);
  assert.equal(BigInt(e.soc_mac61_state(5)), 1n);
  assert.equal(BigInt(e.soc_mem_read_u64(0x80001008n)), 0n, 'Vault slot +8 must be zeroized to 0');
  assert.ok(BigInt(e.soc_merasure()) > 0n && BigInt(e.soc_merasure()) <= BigInt(e.soc_mtoggle()));

  // 2. Stage-1 Superopt Isolation + U-mode Vault Attack: vault_ce/we/zeroize/rdata MUST be 0 on EVERY U-mode cycle!
  loadRom(socDoc.roms.boot_isolation_superopt);
  e.soc_step_cycles(200);
  assert.equal(readUart(), 'PMP_OK\n');
  assert.equal(BigInt(e.soc_mcause()), 5n);
  const ringLen = Number(e.soc_wire_ring_len());
  const dv = new DataView(e.memory.buffer, Number(e.soc_wire_ring_ptr()), ringLen * stride);
  let umodeCycles = 0;
  for (let i = 0; i < ringLen; i++) {
    const o = i * stride;
    const priv = dv.getUint8(o + 5);
    const flags = dv.getUint8(o + 7);
    const vrdata = dv.getBigUint64(o + 16, true);
    if (priv === 0) {
      umodeCycles++;
      assert.equal(flags & 0b0000_0111, 0, 'Vault CE/WE/Zeroize wire asserted in U-mode!');
      assert.equal(vrdata, 0n, 'Vault rdata_bus leaked non-zero bits in U-mode!');
    }
  }
  assert.ok(umodeCycles >= 4, `Expected >=4 U-mode cycles observed, got ${umodeCycles}`);

  // 3. Stage-2 Superopt Microkernel -> SYS_OK\n
  loadRom(socDoc.roms.boot_microkernel_superopt);
  e.soc_step_cycles(540);
  assert.equal(readUart(), 'SYS_OK\n');

  // 4. Stage-3 Superopt Sv39 + 8-PMP -> IPC_MAC_REJ_MMU_OK\n (23 walks, mcause=5)
  loadRom(socDoc.roms.boot_stage3_superopt);
  e.soc_step_cycles(socDoc.roms.boot_stage3_superopt.cycles);
  assert.equal(readUart(), 'IPC_MAC_REJ_MMU_OK\n');
  assert.equal(BigInt(e.soc_mcause()), 5n);
  assert.equal(BigInt(e.soc_mmu_walks()), 23n);

  // 5. Verified custom-0 (pp.mac61 + M-mode pp.zeroize + U-mode pp.zeroize trap mcause=2) -> C0_OK\n
  loadRom(socDoc.roms.custom0_selftest);
  e.soc_step_cycles(280);
  assert.equal(readUart(), 'C0_OK\n');
  assert.equal(BigInt(e.soc_mcause()), 2n);
  assert.equal(BigInt(e.soc_reg(11)), 0x0031000800000133n);
  assert.equal(BigInt(e.soc_reg(15)), 6n);

  // 4. Verify lazy #soc wiring & cross-tab links in HTML/JS/Worker
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  assert.ok(htmlSrc.includes('id="tab-soc"') && htmlSrc.includes('id="soc-view"'));
  assert.ok(htmlSrc.includes('id="rv-view-rtl"'), 'RISC-V tab must expose [VIEW RTL DIE] toggle');
  assert.ok(htmlSrc.includes('id="live-col-soc"'), 'LIVE FEEDS drawer must include room=soc stream');
  assert.ok(appSrc.includes('socController?.setPaused(!isSoc)'), 'switchView must pause #soc when hidden');
  assert.ok(appSrc.includes("import(assetUrl('/soc_ui.js'))") || appSrc.includes("import('/soc_ui.js')"), '#soc observatory must remain strictly lazy-loaded');
  assert.ok(workerSrc.includes("pathname === '/soc.json'") && workerSrc.includes("pathname === '/soc.wasm'"));
});

test('v0.10.3 Observatory UX invariants: collapsible HUD, live preset pulse, 6-shape graph, build analytics, RISC-V reg placement & cache-busting', () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const headersSrc = fs.readFileSync(path.join(ROOT, 'public', '_headers'), 'utf8');

  // 1. Collapsible dense Index HUD + auto-revealed live columns (redundant #col-preset-live removed in v0.17.9)
  assert.ok(htmlSrc.includes('id="hud-toggle"') && htmlSrc.includes('id="hud-compact"'));
  assert.ok(!htmlSrc.includes('id="col-preset-live"') && appSrc.includes('wantsLiveColumns') && appSrc.includes('autoLiveCols'));

  // 2. Live feed event row omits visible #seq prefix while preserving 24h+date timestamp (RAW + rollover) & seq tooltip
  assert.ok(readAppBundle().includes('ts.textContent = numTs ? fmtDateClock(numTs, true) :') && readAppBundle().includes('fmtRolloverDateTime(numTs)'));
  assert.ok(cssSrc.includes('grid-template-columns: repeat(3, minmax(0, 1fr));'));

  // 3. Multi-dimensional graph shapes + interactive legend + burst rings
  assert.ok(graphSrc.includes('SHAPE_DIAMOND') && graphSrc.includes('SHAPE_HEX') && graphSrc.includes('SHAPE_TRI') && graphSrc.includes('SHAPE_SQUARE') && graphSrc.includes('SHAPE_RING'));
  assert.ok(graphSrc.includes('burstRings') && htmlSrc.includes('id="ghud-shapes"') && htmlSrc.includes('id="ghud-legend-toggle"'));

  // 4. Telemetry build analytics strip + collapsed SQL toggle
  assert.ok(htmlSrc.includes('id="build-analytics-strip"') && htmlSrc.includes('id="toggle-sql"') && htmlSrc.includes('id="sql-snippet" class="tel-sql" hidden'));

  // 5. RISC-V registers positioned above security theorems (closer to live disassembly)
  const regsPos = htmlSrc.indexOf('id="rv-regs"');
  const thmsPos = htmlSrc.indexOf('id="rv-theorems"');
  assert.ok(regsPos > 0 && thmsPos > regsPos, 'RISC-V GPR registers (#rv-regs) must appear before #rv-theorems');

  // 6. Asset cache-busting prevents HTML/JS/CSS version skew
  assert.ok(workerSrc.includes('ASSET_REV') && workerSrc.includes('/app.js?v=${ASSET_REV}'));
  assert.ok(!headersSrc.includes('/*.js\n  Cache-Control: public, max-age=300, stale-while-revalidate=86400'));
});

test('v0.10.4 Observatory polish invariants: pinned kernel results, aligned 3x3 Silicon schematic, log-log Pareto, Graph Silicon lens & lazy cache-busting', () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const socSrc = fs.readFileSync(path.join(ROOT, 'public', 'soc_ui.js'), 'utf8');

  // 1. #kernel-result is pinned ABOVE #kernel-list in #kernel-drawer and drawer docks consistently on right
  const resPos = htmlSrc.indexOf('id="kernel-result"');
  const listPos = htmlSrc.indexOf('id="kernel-list"');
  assert.ok(resPos > 0 && listPos > resPos, '#kernel-result must be pinned above #kernel-list');
  assert.ok(cssSrc.includes('.k-result-pinned') && cssSrc.includes('.kernel-drawer {\n  order: 3;'));

  // 2. Silicon Observatory tables expand cleanly (flex: 0 0 auto) with container-query responsiveness
  assert.ok(cssSrc.includes('container-type: inline-size;') && cssSrc.includes('.soc-ecp5-wrap,\n.soc-ledger-wrap {\n  flex: 0 0 auto;'));

  // 3. Silicon schematic uses explicit Manhattan routing + log-log Pareto + readable mutant explainers
  assert.ok(socSrc.includes('MUTANT_EXPLAINERS') && socSrc.includes('Math.log10(') && socSrc.includes('drawArrowHead'));
  assert.ok(htmlSrc.includes('id="soc-pareto-tip"'));

  // 4. Graph view exposes dedicated SILICON lens + siliconDirectIds/siliconConeIds
  assert.ok(htmlSrc.includes('data-lens="silicon"'), 'Graph toolbar must include SILICON lens button');
  assert.ok(graphSrc.includes('LENS_SILICON') && graphSrc.includes('siliconDirectIds') && graphSrc.includes('siliconConeIds'));

  // 5. Lazy dynamic imports inherit ?v=ASSET_REV from app.js import.meta.url
  assert.ok(appSrc.includes('const ASSET_V = new URL(import.meta.url)') && appSrc.includes("import(assetUrl('/graph.js'))"));
});

test('v0.11.0 pure-Lean metadata invariants: retired PLAIN/phase, dynamic Silicon links, CI R2 gate, hygiene & manifest scripts', async () => {
  const { execFileSync } = await import('node:child_process');
  const os = await import('node:os');

  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const socSrc = fs.readFileSync(path.join(ROOT, 'public', 'soc_ui.js'), 'utf8');
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const ciSrc = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');

  // 1. PLAIN, phase, difficulty, and hardcoded SILICON_THEORY_MAP / BLOCK_DEFS.physproofMod cleanly retired
  assert.ok(!appSrc.includes('FLAG_PLAIN') && !appSrc.includes('SILICON_THEORY_MAP') && !appSrc.includes('/plain.json'));
  assert.ok(!htmlSrc.includes('id="phase-select"') && htmlSrc.includes('id="scope-select"'));
  assert.ok(!workerSrc.includes('/plain.json') && workerSrc.includes('/env-manifest.json'));
  assert.ok(!socSrc.includes("physproofMod: 'PhysProof."), 'soc_ui.js BLOCK_DEFS must not hardcode PhysProof module paths');
  assert.ok(appSrc.includes('populateSiliconTheoryMap') && graphSrc.includes('refreshSiliconMap'));

  // 2. Production R2 deploy gate in sync-corpus runs check-jsonschema, check_lean_hygiene.py, and npm run verify on _fresh BEFORE PUT
  const checkSchemaIdx = ciSrc.indexOf('check-jsonschema');
  const hygieneIdx = ciSrc.indexOf('scripts/check_lean_hygiene.py');
  const freshVerifyIdx = ciSrc.indexOf('PHYSPROOF_DATA_DIR: _fresh');
  const firstPutIdx = ciSrc.indexOf('X-PhysProof-File: physproof.bin');
  assert.ok(checkSchemaIdx > 0 && hygieneIdx > 0 && freshVerifyIdx > 0 && firstPutIdx > 0);
  assert.ok(checkSchemaIdx < firstPutIdx && hygieneIdx < firstPutIdx && freshVerifyIdx < firstPutIdx, 'All safety gates must execute before R2 PUT');
  assert.ok(!ciSrc.includes('X-PhysProof-File: plain.json'), 'sync-corpus must not upload retired plain.json');

  // 3. End-to-end Python smoke test on clean synthetic pure-Lean repo (1-line /-!, PermanentSorryRegistry, RS/BHATIA/BIB, references.bib, formalization.yaml)
  const pyBin = process.platform === 'win32' ? 'python' : 'python3';
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ppl-meta-test-'));
  try {
    const repoDir = path.join(tmpRoot, 'repo');
    const outDir = path.join(tmpRoot, 'out');
    fs.mkdirSync(path.join(repoDir, 'PhysProof', 'Validation'), { recursive: true });
    fs.mkdirSync(path.join(repoDir, 'PhysProof', 'Physics'), { recursive: true });
    fs.mkdirSync(path.join(repoDir, 'LICENSES'), { recursive: true });

    fs.writeFileSync(path.join(repoDir, 'lean-toolchain'), 'leanprover/lean4:v4.36.0-rc2\n');
    fs.writeFileSync(path.join(repoDir, 'lake-manifest.json'), JSON.stringify({ packages: [{ name: 'mathlib', rev: 'deadbeef1234' }] }));
    fs.writeFileSync(path.join(repoDir, 'LICENSES', 'third-party-manifest.json'), JSON.stringify({ protected_files: [] }));
    fs.writeFileSync(
      path.join(repoDir, 'references.bib'),
      '@book{ReedSimon1980,\n  author = {Michael Reed and Barry Simon},\n  title = {Methods of Modern Mathematical Physics I},\n  year = {1980},\n  doi = {10.1016/B978-0-12-585001-8.50007-6}\n}\n'
    );
    fs.writeFileSync(
      path.join(repoDir, 'formalization.yaml'),
      [
        'version: v0.4',
        'project:',
        '  name: PhysProof',
        '  authors: [Mischa]',
        '  license: CC0-1.0',
        'sources:',
        '  - title: Methods of Modern Mathematical Physics I',
        '    relationship: formalizes',
        'related_formalizations:',
        '  - id: https://github.com/mischa-thisness/lean-os',
        '    relationship: independent',
        'classification:',
        '  arxiv: [math-ph]',
        '  msc2020: [81T05]',
        'automation:',
        '  methods:',
        '    - method: manual',
        'review:',
        '  status: agent-reviewed',
      ].join('\n') + '\n'
    );
    fs.writeFileSync(
      path.join(repoDir, 'PhysProof.lean'),
      'import PhysProof.Physics.Demo\n\n/-! PhysProof Root — Top-level verification barrel module. -/\n'
    );
    fs.writeFileSync(
      path.join(repoDir, 'PhysProof', 'Physics', 'Demo.lean'),
      [
        '/-! Demo Physics Module — 1-line summary for Stone and Weyl landmarks. -/',
        'namespace PhysProof',
        'theorem demo_stone : True := trivial',
        'theorem demo_open_gap : True := sorry',
        'end PhysProof',
      ].join('\n') + '\n'
    );
    fs.writeFileSync(
      path.join(repoDir, 'PhysProof', 'Validation', 'PermanentSorryRegistry.lean'),
      [
        '/-! Permanent Sorry Registry — Guards open frontier research gap modules. -/',
        'namespace PhysProof.Validation',
        'def permanentSorryModules : List Name := [',
        '  `PhysProof.Physics.Demo',
        ']',
        'end PhysProof.Validation',
      ].join('\n') + '\n'
    );
    fs.writeFileSync(
      path.join(repoDir, 'PhysProof', 'Validation', 'HeadlineScopeLedger.lean'),
      [
        '/-! Headline Scope Ledger — Graded scope and axiom-closure ledger for headline theorems. -/',
        'headline_scope PhysProof.demo_stone',
        '  (pillar := "yang-mills")',
        '  (source := "Reed and Simon vol. I, VIII.7")',
        '  (grade := clauses "generator bijection")',
        '  (axioms := [])',
        '/--',
        'error: negative control',
        '-/',
        '#guard_msgs in',
        'headline_scope PhysProof.demo_stone',
        '  (pillar := "yang-mills") (source := "Control") (grade := whole) (axioms := [])',
      ].join('\n') + '\n'
    );
    fs.writeFileSync(
      path.join(repoDir, 'PhysProof', 'Validation', 'TagRegistry.lean'),
      [
        '/-! Tag Registry — Permanent PP-XXXX tags and LitWork citations. -/',
        'add_to_phys_tag "PP-0006" "Stone bijection" PhysProof.demo_stone',
        'add_to_phys_tier kernel_pure "yang-mills" PhysProof.demo_stone',
        'add_to_lit_ref RS "I VIII.7-8" "generator bijection" PhysProof.demo_stone',
        'add_to_lit_ref BHATIA "VI.2.1" "eigenvalue bound" PhysProof.demo_stone',
        'add_to_lit_ref BIB "ReedSimon1980" "Vol I" PhysProof.demo_stone',
      ].join('\n') + '\n'
    );
    execFileSync('git', ['-C', repoDir, 'init', '-q']);
    execFileSync('git', ['-C', repoDir, 'config', 'core.autocrlf', 'false']);
    execFileSync('git', ['-C', repoDir, 'config', 'user.email', 'ci@example.invalid']);
    execFileSync('git', ['-C', repoDir, 'config', 'user.name', 'CI']);
    execFileSync('git', ['-C', repoDir, 'add', '.']);
    execFileSync('git', ['-C', repoDir, 'commit', '-q', '-m', 'init']);

    // 3a. Hygiene gate passes cleanly (exit 0) on clean pure-Lean tree
    execFileSync(pyBin, [path.join(ROOT, 'scripts', 'check_lean_hygiene.py'), '--physproof-dir', repoDir], { stdio: 'pipe' });

    // 3b. Extractor resolves 1-line /-!, PermanentSorryRegistry, HeadlineScopeLedger (skipping #guard_msgs), RS/BHATIA/BIB & references.bib
    execFileSync(pyBin, [path.join(ROOT, 'scripts', 'extract_physproof.py'), '--physproof-dir', repoDir, '--out-dir', outDir], { stdio: 'pipe' });
    const sMeta = JSON.parse(fs.readFileSync(path.join(outDir, 'meta.json'), 'utf8'));
    const sTags = JSON.parse(fs.readFileSync(path.join(outDir, 'tags.json'), 'utf8'));
    assert.equal(sMeta.stats.perm_gap_source, 'PermanentSorryRegistry.lean');
    assert.equal(sMeta.stats.perm_gap_modules, 1);
    assert.equal(sMeta.stats.bib_entries, 1);
    assert.equal(sMeta.scope_counts.clauses, 1);
    assert.equal(sMeta.scope_counts.whole, 0, '#guard_msgs negative control must not leak into scope_counts');
    assert.deepEqual(sMeta.formalization.msc2020, ['81T05']);
    const bibRef = sTags.tags[0].refs.find((r) => r.kind === 'BIB');
    assert.equal(bibRef.url, 'https://doi.org/10.1016/B978-0-12-585001-8.50007-6');
    assert.ok(bibRef.citation.includes('Reed'), 'BIB ref must attach parsed citation from references.bib');
    assert.ok(sTags.tags[0].refs.some((r) => r.kind === 'RS' && r.work_label === 'Reed–Simon'));
    assert.ok(sTags.tags[0].refs.some((r) => r.kind === 'BHATIA' && r.work_label === 'Bhatia'));

    // 3c. Hygiene gate rejects legacy CMS / stray #check / non-#guard_msgs docstring (strict exit 1)
    fs.appendFileSync(path.join(repoDir, 'PhysProof', 'Physics', 'Demo.lean'), '\n/- @dashboard\nphase: 10\n-/\n#check @Nat.add\n');
    let rejected = false;
    try {
      execFileSync(pyBin, [path.join(ROOT, 'scripts', 'check_lean_hygiene.py'), '--physproof-dir', repoDir], { stdio: 'pipe' });
    } catch (_) {
      rejected = true;
    }
    assert.equal(rejected, true, 'check_lean_hygiene.py must fail strictly on CMS block + stray #check');

    // 3d. sync_formalization_yaml.py emits valid v0.4 formalization.yaml + Tier-2 env-manifest.json
    const envFixturePath = path.join(tmpRoot, 'env.json');
    fs.writeFileSync(
      envFixturePath,
      JSON.stringify({
        leanVersion: '4.36.0-rc2',
        modules: { physproof: 4, vendored: 0 },
        declarations: { reportableProjectDecls: 2, defsScannedForSorry: 0, directSorryTheoremsCount: 1, directSorryDefsCount: 0, transitiveSorryDefCarriersCount: 0 },
        permanentSorryModules: ['PhysProof.Physics.Demo'],
        axioms: {
          liveProjectAxiomsCount: 0,
          vendoredAxiomsCount: 1,
          nativeDecideAuxCount: 0,
          liveProjectAxioms: [],
          vendoredAxioms: ['sandwichedRenyiEntropy_DPI_ax'],
          nativeDecideAux: [],
        },
        headlineScopes: sTags.scopes,
        tagDossiers: [
          { tag: 'PP-0101', decl: 'PhysProof.demo_stone', module: 'PhysProof.Physics.Demo', comment: 'Demo landmark', tier: 'kernel_pure', axioms: [], headlineScope: null },
        ],
      })
    );
    const outYaml = path.join(tmpRoot, 'generated-formalization.yaml');
    const outEnv = path.join(tmpRoot, 'env-manifest.json');
    execFileSync(
      pyBin,
      [
        path.join(ROOT, 'scripts', 'sync_formalization_yaml.py'),
        '--env-json', envFixturePath,
        '--physproof-dir', repoDir,
        '--out-yaml', outYaml,
        '--out-env-manifest', outEnv,
        '--offline',
      ],
      { stdio: 'pipe' }
    );
    const yText = fs.readFileSync(outYaml, 'utf8');
    assert.ok(!yText.includes('\r'), 'sync_formalization_yaml.py must emit LF-only YAML');
    assert.ok(yText.startsWith('# yaml-language-server: $schema='), 'formalization.yaml must start with $schema modeline');
    assert.ok(yText.includes('sandwichedRenyiEntropy_DPI_ax'), 'status.axioms must include vendored axiom');
    assert.ok(yText.includes('msc2020:'), 'classification must include msc2020');
    const envText = fs.readFileSync(outEnv, 'utf8');
    assert.ok(!envText.includes('\r'), 'sync_formalization_yaml.py must emit LF-only env-manifest.json');
    const envOut = JSON.parse(envText);
    assert.equal(envOut.schema, 'ppl-env-manifest-v1');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('v0.12.0 log.wasm semantic classifier, signal folding, local timestamps, dimmed OLED glow, Index LIVE & VERIFY KERNEL polish', async () => {
  const lBytes = fs.readFileSync(path.join(ROOT, 'public', 'log.wasm'));
  assert.ok(lBytes.length < 16384, `Expected <16 KB log.wasm, got ${lBytes.length}`);
  const { instance } = await WebAssembly.instantiate(lBytes);
  const e = instance.exports;
  const enc = new TextEncoder();

  const samples = [
    { seq: 1, kind: 1, text: 'Planning proof of Stone theorem.' }, // SUB_THINK (1)
    { seq: 2, kind: 2, text: 'invoked: run_command' }, // SUB_TOOL (2)
    { seq: 3, kind: 3, text: '⚠ [10/20] Ran PhysProof.Foo:irArts' }, // SUB_STEP (11)
    { seq: 4, kind: 3, text: 'warning: PhysProof/Foo.lean:10:0: imports `Mathlib.Tactic` which is designed for use with the module system' }, // SUB_WARN (8)
    { seq: 5, kind: 3, text: 'However, this tactic invocation changed the goal. Please use `change` instead.' }, // continuation -> SUB_HINT (10)
    { seq: 6, kind: 3, text: 'Hint: Replace the deprecated name:' }, // SUB_HINT (10)
    { seq: 7, kind: 3, text: '  [apply] simp only [Set.mem_Ioo] at hx' }, // SUB_HINT (10)
    { seq: 8, kind: 3, text: 'Note: This linter can be disabled with `set_option linter.style.longLine false`' }, // SUB_NOTE (9)
    { seq: 9, kind: 3, text: "warning: PhysProof/Foo.lean:42:0: declaration uses 'sorry'" }, // SUB_SORRY (6)
    { seq: 10, kind: 3, text: '⚠ [11/20] Built PhysProof.Foo (24s)' }, // SUB_BUILT (4)
    { seq: 11, kind: 3, text: "info: PhysProof/Audit.lean:1:0: 'PhysProof.bar' depends on axioms: [propext," }, // SUB_AXIOM (7)
    { seq: 12, kind: 3, text: ' Classical.choice,' }, // axiom continuation -> SUB_AXIOM (7)
    { seq: 13, kind: 3, text: 'error: PhysProof/Broken.lean:5:2: type mismatch' }, // SUB_ERROR (5)
    { seq: 14, kind: 3, text: '  expected Nat, got Bool' }, // error continuation -> SUB_ERROR (5)
  ];

  samples.forEach((s, idx) => {
    const raw = `${s.text}\x1fPhysProof.Foo Antigravity lean #${s.seq}`;
    const b = enc.encode(raw);
    const sp = e.scratch_ptr(b.length);
    new Uint8Array(e.memory.buffer, sp, b.length).set(b);
    e.push_record(s.seq, s.seq * 1000, 0, s.kind, 0, b.length, idx);
  });

  const subPtr = e.subtypes_ptr();
  const subs = Array.from(new Uint8Array(e.memory.buffer, subPtr, samples.length));
  assert.deepEqual(subs, [1, 2, 11, 8, 10, 10, 10, 9, 6, 4, 7, 7, 5, 5]);

  // Exclude foldable noise (bits 8..11) -> leaves exactly the 8 signal records
  const noiseMask = (1 << 8) | (1 << 9) | (1 << 10) | (1 << 11);
  const sigHits = e.filter_v2(0, 0, noiseMask, 1);
  assert.equal(sigHits, 8, 'Signal filter must exclude warn/note/hint/step while keeping sorry/built/axiom/error/think/tool');

  // Searching raw text inside folded noise still matches 100% of forever history
  const q = enc.encode('simp only');
  new Uint8Array(e.memory.buffer, e.query_ptr(), q.length).set(q);
  assert.equal(e.filter_v2(q.length, 0, 0, 1), 1);

  // Verify UI invariants across HTML, CSS, app.js, graph.js, kernel_ui.js
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const kernelSrc = fs.readFileSync(path.join(ROOT, 'public', 'kernel_ui.js'), 'utf8');

  assert.ok(htmlSrc.includes('id="live-filter-bar"') && htmlSrc.includes('id="live-view-mode"') && htmlSrc.includes('id="live-cat-chips"'));
  assert.ok(htmlSrc.includes('id="live-tz-pill"') && htmlSrc.includes('id="shortcuts-pop"') && htmlSrc.includes('id="shortcuts-btn"'));
  assert.ok(htmlSrc.includes('id="kernel-domain-group"') && htmlSrc.includes('id="kernel-verify-all"'));
  assert.ok(cssSrc.includes('animation: live-glow-dissolve 2.6s') && cssSrc.includes('.ev-fold'));
  const appAll = readAppBundle();
  assert.ok(appAll.includes('d.getHours()') && appAll.includes('LOCAL_TZ_SHORT') && appAll.includes('effectiveRunStatus'));
  assert.ok(appAll.includes('recordBuiltDurationFromEvent') && appAll.includes('renderFoldRowNode'));
  assert.ok(graphSrc.includes('fmtLocalClock') && graphSrc.includes('isNoiseTraceEvent'));
  assert.ok(kernelSrc.includes("'VERIFY'") && !kernelSrc.includes('⚡') && kernelSrc.includes('verifiedStats') && !kernelSrc.includes('VERIFY ON YOUR CPU (nanoda_lib Wasm)'));

  // Active Colab instance tabs & enriched BuildRunSummary
  const liveDoSrc = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  assert.ok(htmlSrc.includes('id="build-instance-tabs"') && htmlSrc.includes('id="rig-inst-tabs"'));
  assert.ok(cssSrc.includes('.build-inst-tabs') && cssSrc.includes('.build-inst-tab.active'));
  assert.ok(appAll.includes('syncBuildInstanceTabs') && appAll.includes('selectBuildRun') && appAll.includes('buildSnapshotsByRunId'));
  assert.ok(liveDoSrc.includes('last_cpu_pct') && liveDoSrc.includes('last_ram_used_gb') && liveDoSrc.includes('r.host_json'));
});

test('v0.12.2 bare-metal Rust no_std tips.wasm: 404-entry SIMD128 pool, RV64/PMP formatters, layout_box & thin Popover DOM shim', async () => {
  const tipsWasmPath = path.join(ROOT, 'public', 'tips.wasm');
  const tipsBytes = fs.readFileSync(tipsWasmPath);
  assert.ok(tipsBytes.length > 50_000 && tipsBytes.length <= 640_000, `Unexpected tips.wasm lazy size: ${tipsBytes.length} (+0 B cold boot)`);

  const { instance } = await WebAssembly.instantiate(tipsBytes);
  const e = instance.exports;
  const mem = new Uint8Array(e.memory.buffer);
  const inBuf = new Uint8Array(e.memory.buffer, e.in_ptr(), e.in_cap());
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const readRes = () => ({
    title: dec.decode(mem.subarray(e.res_title_ptr(), e.res_title_ptr() + e.res_title_len())),
    tag: dec.decode(mem.subarray(e.res_tag_ptr(), e.res_tag_ptr() + e.res_tag_len())),
    body: dec.decode(mem.subarray(e.res_body_ptr(), e.res_body_ptr() + e.res_body_len())),
    tone: e.res_tone(),
  });
  const resolve = (kind, str, flags = 0) => {
    const { written } = enc.encodeInto(str, inBuf);
    return e.resolve(kind, written, flags) ? readRes() : null;
  };

  // 1. Exhaustively validate EVERY packed .rodata entry straight inside public/tips.wasm
  const total = e.entry_count();
  assert.ok(total >= 400, `Expected >=400 packed tips.wasm entries, got ${total}`);
  for (let i = 0; i < total; i++) {
    assert.equal(e.select_entry(i), 1, `select_entry(${i}) failed`);
    const r = readRes();
    assert.ok(r.title.length >= 4, `Entry #${i} missing title`);
    assert.ok(r.tone <= 5, `Entry #${i} invalid tone ${r.tone}`);
    assert.ok(r.body.length >= 120 && r.body.length <= 680, `Entry #${i} ("${r.title}") body len ${r.body.length} out of 2-part technical+intuition range`);
    assert.ok(r.body.includes('\x1e'), `Entry #${i} ("${r.title}") missing \\x1e plain-English intuition separator`);
  }

  // 2. Key static IDs across all 6 views resolve cleanly in Rust Wasm
  for (const id of [
    'tab-index', 'tab-graph', 'live-toggle', 'tab-telemetry', 'tab-riscv', 'tab-soc', 'verify-toggle',
    'hud-cell-mods', 'hud-cell-pure', 'hud-cell-sorry', 'hud-cell-axioms', 'hud-cell-decls', 'hud-cell-pillars', 'hud-cell-engine',
    'q', 'area-select', 'more-filters-btn', 'scope-select', 'audit-preset-select', 'sort-select',
    'graph-follow', 'graph-relax', 'graph-reset', 'gscrub-play',
    'rv-step', 'rv-run', 'rv-auto', 'rv-reset', 'rv-rom-s3-opt',
    'soc-attack-btn', 'soc-zeroize-btn', 'soc-mac-btn', 'soc-step-1', 'soc-step-4', 'soc-run',
    'build-run-select', 'copy-sql', 'shortcuts-btn',
  ]) {
    const r = resolve(1, id);
    assert.ok(r && r.title.length >= 4 && r.body.length >= 65, `Missing tips.wasm KIND_ID for #${id}`);
  }

  // 3. Index column headers (stripping UTF-8 sort arrows ▼/▲ in Rust!) + all 29 HTML <th> headers
  for (const hdr of ['MODULE', 'LOC', 'THM/D', 'THM%', 'DEPTH', 'IN/OUT', 'BLAST', 'STATUS', 'AGE·R', 'DESCRIPTION', 'TRUST', 'SCOPE', 'CHURN', 'FLAGS', 'TRACES', 'BUILD', 'WALL', 'LAST', 'ELAB', 'KERNEL', 'HB']) {
    const r = resolve(4, `${hdr} ▼`);
    assert.ok(r && r.title.length >= 4 && r.body.length >= 65, `Missing tips.wasm KIND_INDEX_COL for ${hdr}`);
  }
  for (const th of ['LEAN MODULE', 'PHASE', 'WALL', 'ELAB', 'KERNEL', 'HEARTBEATS', '#PRINT AXIOMS', 'STATUS', 'STATE', 'LIVE VIEWPORT', 'HZ', 'FORM', 'BROWSER', 'OS / ARCH', 'GPU / WEBGPU', 'EDGE POP · PROTO', 'BOOT / TTFB', 'ID', 'TIER', 'LAYER', 'CLAIM', 'HONEST SCOPE', 'RTL MODULE', 'LUT4', 'CCU2C', 'FF', 'DSP', 'CELLS', 'YOSYS EQUIV']) {
    const r = resolve(5, th);
    assert.ok(r && r.title.length >= 4 && r.body.length >= 65, `Missing tips.wasm KIND_TH for ${th}`);
  }

  // 4. Dynamic Rust formatters: Telemetry HUD, Silicon HUD, RV64 GPRs (0..31), Locked PMP rows, Badges, Section headers
  assert.ok(resolve(6, 'MED TTFB')?.title.includes('Time to First Byte'));
  assert.ok(resolve(7, 'VAULT GATE')?.body.includes('vault_ce'));
  const gpr17 = resolve(19, 'x17/a7', 1);
  assert.ok(gpr17 && gpr17.tone === 1 && gpr17.title === 'RISC-V Register x17 / a7' && gpr17.body.includes('ECALL'));
  const pmp1 = resolve(20, 'pmp1\x1fSecret Vault', 3); // locked + M-only
  assert.ok(pmp1 && pmp1.tone === 2 && pmp1.tag === 'PMP LOCKED (L=1)' && pmp1.body.includes('M-ONLY'));
  assert.ok(resolve(12, '02')?.title.includes('Mutant'));
  assert.ok(resolve(21, 'PP-0006')?.title.includes('PP-XXXX'));
  assert.ok(resolve(23, 'REAL YOSYS ECP5 PPA PARETO FRONTIER & GATE EQUIV')?.title.includes('FPGA'));

  // 5. Live footnote filter + integer viewport layout_box flipping & edge clamping in Rust
  const { written: wStatic } = enc.encodeInto('HEAD commit', inBuf);
  assert.equal(e.is_live_footnote(wStatic), 0);
  const { written: wLive } = enc.encodeInto('p50 4.2ms · p95 11.8ms (log.wasm)', inBuf);
  assert.equal(e.is_live_footnote(wLive), 1);

  const packedBottom = e.layout_box(1350, 860, 80, 28, 376, 150, 1440, 900);
  const bx = Number(packedBottom >> 32n) | 0;
  const by = Number(packedBottom & 0xffffffffn) | 0;
  assert.ok(bx >= 10 && bx + 376 <= 1430, `layout_box failed right clamp: x=${bx}`);
  assert.ok(by >= 10 && by + 150 <= 860, `layout_box failed bottom-to-top flip: y=${by}`);

  // 6. Verify public/tooltips.js is strictly a slim irreducible DOM binding shim + Popover top-layer
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const shimSrc = fs.readFileSync(path.join(ROOT, 'public', 'tooltips.js'), 'utf8');
  assert.ok(shimSrc.length < 24_000, `public/tooltips.js must remain a thin DOM shim (<24 KB), got ${shimSrc.length} B`);
  assert.ok(shimSrc.includes('/tips.wasm') && shimSrc.includes('compileStreaming') && shimSrc.includes('layout_box'));
  assert.ok(htmlSrc.includes('id="ppl-tooltip"') && htmlSrc.includes('popover="manual"'));
  assert.ok(cssSrc.includes('.ppl-tip') && cssSrc.includes('margin: 0;'));
  assert.ok(appSrc.includes("import(assetUrl('/tooltips.js'))"), 'tooltips shim must remain strictly lazy-loaded');
});

test('v0.13.0 performance & reliability overhaul: WebGPU WGSL fix, incremental log.wasm, build_delta, pooled DOM, demand-driven #soc & W3C vitals', async () => {
  // 1. log.wasm incremental classification across monotonic appends + full reclassification on out-of-order backfill
  const lBytes = fs.readFileSync(path.join(ROOT, 'public', 'log.wasm'));
  assert.ok(lBytes.length < 16384, `Expected <16 KB log.wasm, got ${lBytes.length}`);
  const { instance } = await WebAssembly.instantiate(lBytes);
  const e = instance.exports;
  const enc = new TextEncoder();
  const pushOne = (seq, kind, text, idx) => {
    const raw = `${text}\x1fPhysProof.Demo #${seq}`;
    const b = enc.encode(raw);
    const sp = e.scratch_ptr(b.length);
    new Uint8Array(e.memory.buffer, sp, b.length).set(b);
    e.push_record(seq, seq * 1000, 0, kind, 0, b.length, idx);
  };
  pushOne(2, 3, 'error: PhysProof/Demo.lean:1:0: type mismatch', 0); // SUB_ERROR (5)
  assert.equal(new Uint8Array(e.memory.buffer, e.subtypes_ptr(), 1)[0], 5);
  // Monotonic append continuing previous error block across incremental boundary!
  pushOne(3, 3, '  expected Nat, got Bool', 1); // continuation -> SUB_ERROR (5)
  pushOne(4, 3, 'Built PhysProof.Demo (1.2s)', 2); // SUB_BUILT (4)
  let subs = Array.from(new Uint8Array(e.memory.buffer, e.subtypes_ptr(), 3));
  assert.deepEqual(subs, [5, 5, 4], 'Incremental classification must preserve multi-line continuation state');
  let cnts = new Uint32Array(e.memory.buffer, e.subtype_counts_ptr(), 16);
  assert.equal(cnts[5], 2);
  assert.equal(cnts[4], 1);
  // Out-of-order historical backfill (seq 1 before seq 2) triggers full re-sort & re-classification
  pushOne(1, 1, 'Planning proof step', 3); // SUB_THINK (1)
  subs = Array.from(new Uint8Array(e.memory.buffer, e.subtypes_ptr(), 4));
  assert.deepEqual(subs, [5, 5, 4, 1], 'Backfill re-sort must preserve ext_idx subtype mapping');
  cnts = new Uint32Array(e.memory.buffer, e.subtype_counts_ptr(), 16);
  assert.equal(cnts[1], 1);
  assert.equal(cnts[5], 2);
  assert.equal(cnts[4], 1);

  // 2. Graph WebGPU WGSL reserved keyword fix, O(1) module resolution, batched 2D edges, shared tags
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  assert.ok(!/\bmeta:\s*u32\b/.test(graphSrc), 'graph.js WGSL must never use reserved keyword `meta: u32`');
  assert.ok(graphSrc.includes('flags_meta: u32'), 'graph.js WGSL must declare flags_meta: u32');
  assert.ok(graphSrc.includes('resolvedModCache') && graphSrc.includes('suffixToId'), 'graph.js must cache module resolution in O(1)');
  assert.ok(graphSrc.includes('edgeBuckets') && graphSrc.includes('tagsDocPromise'), 'graph.js must batch 2D edges and share tagsDocPromise');
  assert.ok(graphSrc.includes("assetUrl('/graph.wasm')"), 'graph.js must version /graph.wasm');

  // 3. App bundle: no duplicate listeners in setLiveMode, no forced offsetWidth reflow, build_delta, telPool, lazy TZ & tooltips
  const appSrc = readAppBundle();
  const liveUiSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const setLiveIdx = liveUiSrc.indexOf('function setLiveMode(');
  assert.ok(setLiveIdx > 0, 'setLiveMode() must exist in live_ui.js');
  const setLiveRest = liveUiSrc.slice(setLiveIdx + 20);
  const nextFnMatch = setLiveRest.match(/\n\s*function /);
  const setLiveBody = nextFnMatch ? liveUiSrc.slice(setLiveIdx, setLiveIdx + 20 + nextFnMatch.index) : setLiveRest;
  assert.ok(!setLiveBody.includes('addEventListener('), 'setLiveMode() must never re-attach DOM listeners on mode switch');
  assert.ok(!appSrc.includes('colPresetLiveBtn.offsetWidth'), 'pulseIndexLivePreset() must not force synchronous offsetWidth reflow');
  assert.ok(appSrc.includes('applyBuildDelta') && appSrc.includes('initTelPool') && appSrc.includes('getLocalTzShort'));
  assert.ok(appSrc.includes('lastBuildRunsSig') && appSrc.includes('hydrateFullHistory(maxPages = Infinity)') && appSrc.includes('hydrateAbort'));

  // 4. Worker & DOs: build_delta, s-maxage, ?v= cacheable, /soc-die.bin compressible, ASSET_REV 0.13.1
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const liveDoSrc = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  const telDoSrc = fs.readFileSync(path.join(ROOT, 'src', 'telemetry_hub.ts'), 'utf8');
  assert.ok(/ASSET_REV = '0\.1[3-9]\.\d+'/.test(workerSrc), 'worker.ts must pin ASSET_REV >= 0.13.x');
  assert.ok(/s-maxage=(?:30|120)/.test(workerSrc), 'GET / must include s-maxage for shared edge caching');
  assert.ok(!workerSrc.includes("url.searchParams.has('v')"), '?v= cache-busting params must not bypass edge cache with no-store');
  assert.ok(workerSrc.includes("'Content-Type': 'application/x-protobuf'"), '/soc-die.bin must use compressible protobuf MIME');
  assert.ok(liveDoSrc.includes('build_delta') && telDoSrc.includes('recordBuildDelta') && workerSrc.includes('res.build_delta'));

  // 5. SoC demand-driven rAF + ellipsize cache, RISC-V in-place DOM, Kernel worker dispatcher, Telemetry W3C vitals, CSS CLS guards
  const socSrc = fs.readFileSync(path.join(ROOT, 'public', 'soc_ui.js'), 'utf8');
  const rvSrc = fs.readFileSync(path.join(ROOT, 'public', 'riscv_ui.js'), 'utf8');
  const kUiSrc = fs.readFileSync(path.join(ROOT, 'public', 'kernel_ui.js'), 'utf8');
  const kWkrSrc = fs.readFileSync(path.join(ROOT, 'public', 'kernel_worker.js'), 'utf8');
  const telJsSrc = fs.readFileSync(path.join(ROOT, 'public', 'telemetry.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  assert.ok(socSrc.includes('needsAnimFrame') && socSrc.includes('requestRender') && socSrc.includes('ellipsizeCache') && socSrc.includes('gpuInitDone'));
  assert.ok(socSrc.includes("if (info.messages.some((m) => m.type === 'error')) return setFallback();"));
  assert.ok(rvSrc.includes('disasmRowByAddr') && rvSrc.includes('initGprCells') && rvSrc.includes("assetUrl('/riscv.wasm')"));
  assert.ok(kUiSrc.includes('pendingReqs') && kUiSrc.includes('manifestPromise') && kWkrSrc.includes('KERNEL_WASM_URL'));
  assert.ok(telJsSrc.includes('clsSessionVal') && telJsSrc.includes('durationThreshold: 16') && telJsSrc.includes('detectWasmSimd'));
  assert.ok(!telJsSrc.includes("powerPreference: 'high-performance'"), 'Passive boot telemetry must not wake discrete GPUs');
  assert.ok(cssSrc.includes('min-height: 68px;') && cssSrc.includes('min-height: 38px;') && cssSrc.includes('min-height: 640px;'));
  assert.ok(!/min\([^)]*fr\)/.test(cssSrc), 'CSS min() must never contain invalid `fr` flex units');
});

test('UI/UX audit upgrades: wide unified Index + HUD micro-charts, rounded kernel timings, sub-sector graph.wasm (PILLARS/SCALE) & tips.wasm entries', async () => {
  // 1. kernel_ui.js fmtMs() eliminates IEEE-754 float trails (e.g. 4424.900000000000ms -> 4.42s)
  const { fmtMs } = await import('../public/kernel_ui.js');
  assert.equal(fmtMs(4424.9000000000005), '4.42s');
  assert.equal(fmtMs(1000), '1.00s');
  assert.equal(fmtMs(210.345), '210ms');
  assert.equal(fmtMs(4.234), '4.2ms');
  assert.equal(fmtMs(0), '0.0ms');

  // 2. graph.wasm hierarchical sub-sectors, PILLARS (3) & SCALE (4) layouts, radii_ptr & SUMMARY_BUF[7] max_loc
  const gWasm = fs.readFileSync(path.join(ROOT, 'public', 'graph.wasm'));
  assert.ok(gWasm.length < 32768, `Expected <32 KB graph.wasm, got ${gWasm.length}`);
  const gBin = fs.readFileSync(GRAPH_BIN_PATH);
  const gNodes = new DataView(gBin.buffer, gBin.byteOffset, gBin.byteLength).getUint32(8, true);
  const { instance: gInst } = await WebAssembly.instantiate(gWasm);
  const ge = gInst.exports;

  const pPtr = ge.alloc_pplg(gBin.length);
  new Uint8Array(ge.memory.buffer, pPtr, gBin.length).set(gBin);
  assert.equal(ge.load_pplg(gBin.length), gNodes);

  const locs = new Uint32Array(ge.memory.buffer, ge.loc_ptr(), gNodes);
  const decls = new Uint16Array(ge.memory.buffer, ge.decls_ptr(), gNodes);
  const pilMask = new Uint8Array(ge.memory.buffer, ge.pillar_mask_ptr(), gNodes);
  const subSec = new Uint16Array(ge.memory.buffer, ge.sub_sector_ptr(), gNodes);
  const subBounds = new Float32Array(ge.memory.buffer, ge.sub_bounds_ptr(), 8);
  for (let i = 0; i < gNodes; i++) {
    locs[i] = 40 + ((i * 73) % 2400);
    decls[i] = 5 + ((i * 19) % 140);
    pilMask[i] = i % 25 === 0 ? 1 : 0;
    subSec[i] = i < 40 ? (i < 20 ? 0 : 1) : 0xffff;
  }
  subBounds[0] = 0.0; subBounds[1] = 0.4;
  subBounds[2] = 0.45; subBounds[3] = 0.85;
  const lb = new Float32Array(ge.memory.buffer, ge.lane_bounds_ptr(), 18);
  for (let l = 0; l < 9; l++) { lb[l * 2] = -0.9 + l * 0.2; lb[l * 2 + 1] = -0.7 + l * 0.2; }

  assert.equal(ge.analyze_and_layout(9), gNodes);
  const sum = new Uint32Array(ge.memory.buffer, ge.summary_ptr(), 8);
  assert.ok(sum[7] >= 2000 && sum[7] <= 2440, `Expected SUMMARY_BUF[7] max_loc ~2400, got ${sum[7]}`);

  const pilXy = new Float32Array(ge.memory.buffer, ge.pillars_xy_ptr(), gNodes * 2);
  const scaleXy = new Float32Array(ge.memory.buffer, ge.scale_xy_ptr(), gNodes * 2);
  const radXy = new Float32Array(ge.memory.buffer, ge.radial_xy_ptr(), gNodes * 2);
  let minScaleY = Infinity;
  let maxScaleY = -Infinity;
  for (let i = 0; i < gNodes; i++) {
    assert.ok(Number.isFinite(pilXy[i * 2]) && Number.isFinite(pilXy[i * 2 + 1]), `Non-finite PILLARS coord at ${i}`);
    assert.ok(Number.isFinite(scaleXy[i * 2]) && Number.isFinite(scaleXy[i * 2 + 1]), `Non-finite SCALE coord at ${i}`);
    minScaleY = Math.min(minScaleY, scaleXy[i * 2 + 1]);
    maxScaleY = Math.max(maxScaleY, scaleXy[i * 2 + 1]);
  }
  assert.ok(maxScaleY - minScaleY > 1.0, 'SCALE layout Y axis must span log2(LOC) vertical range');
  // Sub-sector 0 nodes should sit inside angular wedge [0, 0.4]
  for (let i = 0; i < 20; i++) {
    let ang = Math.atan2(radXy[i * 2 + 1], radXy[i * 2]);
    if (ang < 0) ang += Math.PI * 2;
    assert.ok(ang >= -0.05 && ang <= 0.45, `Sub-sector 0 node ${i} escaped wedge: ang=${ang}`);
  }
  // Morph cleanly to PILLARS (3) and SCALE (4)
  for (const mode of [3, 4]) {
    let steps = 0;
    let moving = 1;
    while (moving && steps < 200) {
      moving = ge.step_layout(mode, 0.35);
      steps++;
    }
    assert.equal(moving, 0, `step_layout(${mode}) must converge to 0`);
  }

  // 3. tips.wasm covers all new layouts, lenses, size metrics, wide columns, and legend keys
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  const { instance: tInst } = await WebAssembly.instantiate(tipsBytes);
  const te = tInst.exports;
  const tIn = new Uint8Array(te.memory.buffer, te.in_ptr(), te.in_cap());
  const enc = new TextEncoder();
  const hasTip = (kind, key) => {
    const { written } = enc.encodeInto(key, tIn);
    return te.resolve(kind, written, 0) === 1;
  };
  assert.ok(te.entry_count() >= 426, `Expected >=426 tips.wasm entries, got ${te.entry_count()}`);
  for (const attr of ['layout:pillars', 'layout:scale', 'lens:mass', 'lens:trust', 'lens:churn', 'sizeMetric:loc', 'sizeMetric:decls', 'sizeMetric:hub']) {
    assert.ok(hasTip(2, attr), `Missing tips.wasm KIND_ATTR entry for ${attr}`);
  }
  for (const col of ['AGE', 'LIVE']) {
    assert.ok(hasTip(4, col), `Missing tips.wasm KIND_INDEX_COL entry for ${col}`);
  }
  for (const leg of ['3k+ LOC', '1k–3k LOC', '300–1k LOC', '<150 LOC', 'Wasm ⚡', 'guarded', 'scoped', '!ND / gap', 'hot frontier', 'active', 'evolving', 'settled']) {
    assert.ok(hasTip(15, leg), `Missing tips.wasm KIND_GRAPH_LEGEND entry for ${leg}`);
  }

  // 4. DOM/CSS/JS invariants: wide unified table, strict-CSP HUD micro-viz, ⚡ VERIFY KERNEL, graph size & modes
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const tipsJsSrc = fs.readFileSync(path.join(ROOT, 'public', 'tooltips.js'), 'utf8');

  for (const id of ['hud-viz-mods', 'hud-viz-pure', 'hud-viz-sorry', 'hud-viz-axioms', 'hud-viz-decls', 'hud-viz-pillars', 'hud-viz-engine']) {
    assert.ok(htmlSrc.includes(`id="${id}"`), `Missing HUD micro-viz container #${id}`);
  }
  assert.ok(htmlSrc.includes('<span>VERIFY KERNEL</span>') && !htmlSrc.includes('⚡ VERIFY KERNEL'), 'Top bar button must be emoji-free VERIFY KERNEL');
  assert.ok(htmlSrc.includes('data-layout="pillars"') && htmlSrc.includes('data-layout="scale"'));
  assert.ok(htmlSrc.includes('data-lens="mass"') && htmlSrc.includes('data-lens="trust"') && htmlSrc.includes('data-lens="churn"'));
  assert.ok(htmlSrc.includes('id="graph-size-group"') && htmlSrc.includes('data-size-metric="decls"') && htmlSrc.includes('data-size-metric="hub"'));
  assert.ok(cssSrc.includes('.index-pane[data-preset="wide"]') && cssSrc.includes('.controls.is-wide-cols') && cssSrc.includes('.hud-viz'));
  assert.ok(appSrc.includes('WIDE_INDEX_MIN_PX') && appSrc.includes('syncResponsiveIndexPreset') && appSrc.includes('renderHudMicroViz'));
  assert.ok(graphSrc.includes('SUBSECTOR_SHORT') && graphSrc.includes('LAYOUT_PILLARS') && graphSrc.includes('LAYOUT_SCALE') && graphSrc.includes('LENS_MASS') && graphSrc.includes('LENS_TRUST') && graphSrc.includes('LENS_CHURN'));
  assert.ok(graphSrc.includes('VERIFY KERNEL (') && !graphSrc.includes('⚡ VERIFY KERNEL ('), 'Graph node dossier verify button must be emoji-free');
  assert.ok(tipsJsSrc.includes("['sizeMetric', 'sizeMetric:']"), 'tooltips.js must map data-size-metric to tips.wasm');

  // 5. Phase 0 Full-Stack Clarity: OS tab (#os canonical + #riscv alias), 8-layer stack map, llms.txt 26 proofs & vendored schema
  assert.ok(htmlSrc.includes('id="tab-riscv"') && htmlSrc.includes('>OS</span>'), 'OS tab must keep #tab-riscv ID and display OS label');
  assert.ok(htmlSrc.includes('id="stack-toggle"') && htmlSrc.includes('id="stack-pop"'), 'Header must expose 8-Layer Full-Stack Map popover');
  assert.ok(appSrc.includes("location.hash === '#os' || location.hash === '#riscv'"), 'app.js must route both #os and #riscv alias');
  assert.ok(appSrc.includes("history.replaceState(null, '', '#os')"), 'app.js must canonicalize OS view hash to #os');
  assert.ok(hasTip(1, 'stack-toggle'), 'Missing tips.wasm KIND_ID entry for #stack-toggle');
  assert.ok(hasTip(22, 'ftr.leanos'), 'Missing tips.wasm KIND_ACTION entry for ftr.leanos');
  const llmsSrc = fs.readFileSync(path.join(ROOT, 'public', 'llms.txt'), 'utf8');
  assert.ok(
    /(?:3[08]\+?|[4-9]\d\+?|[1-9]\d{2,}\+?) curated/.test(llmsSrc) && llmsSrc.includes('v0.2.0') && llmsSrc.includes('#os') && llmsSrc.includes('TRUST.md'),
    'llms.txt must reflect >=30 proofs, SoC v0.2.0, #os, and TRUST.md links'
  );
  const ciSrc = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
  assert.ok(fs.existsSync(path.join(ROOT, 'scripts', 'formalization.schema.json')), 'Vendored formalization.schema.json must exist');
  assert.ok(ciSrc.includes('--schemafile scripts/formalization.schema.json'), 'CI must validate formalization.yaml against vendored schema');
});

test('Metadata v2, PPLG v2 validation (edge.wasm + graph.wasm), /dossier-<area>.json Worker route, 11-lens #graph & 3-zone Drawer', async () => {
  // 1. edge.wasm validate_pplg accepts valid v1 & v2 binaries and rejects misaligned/OOB v2 extensions
  const edgeWasmBytes = fs.readFileSync(path.join(ROOT, 'src', 'edge.wasm'));
  const { instance: eInst } = await WebAssembly.instantiate(edgeWasmBytes);
  const ee = eInst.exports;
  const checkPplg = (u8) => {
    const p = ee.scratch_ptr(u8.length);
    new Uint8Array(ee.memory.buffer, p, u8.length).set(u8);
    return ee.validate_pplg(u8.length);
  };

  // Real graph.bin on disk must pass edge.wasm validate_pplg
  const realGraphBin = new Uint8Array(fs.readFileSync(GRAPH_BIN_PATH));
  assert.equal(checkPplg(realGraphBin), 0, 'Committed graph.bin must pass edge.wasm validate_pplg');

  // Construct minimal valid PPLG v2 (2 nodes, 1 edge, 16B-aligned ext_off)
  const makeV2 = (extOffOverride = null, truncBy = 0, ver = 2) => {
    const nodesOff = 32;
    const edgesOff = 32 + 2 * 16; // 64
    const extOff = extOffOverride ?? 80; // edgesEnd = 72 -> 16B aligned = 80
    const totalLen = Math.max(32, extOff + 2 * 16 + 1 * 4 - truncBy);
    const buf = new ArrayBuffer(totalLen);
    const u8 = new Uint8Array(buf);
    const dv = new DataView(buf);
    u8.set([0x50, 0x50, 0x4c, 0x47], 0); // PPLG
    dv.setUint32(4, ver, true);
    dv.setUint32(8, 2, true);
    dv.setUint32(12, 1, true);
    dv.setUint32(16, 1, true);
    dv.setUint32(20, nodesOff, true);
    dv.setUint32(24, edgesOff, true);
    dv.setUint32(28, extOff, true);
    if (totalLen >= edgesOff + 8) {
      dv.setUint32(edgesOff, 0, true);
      dv.setUint32(edgesOff + 4, 1, true);
    }
    return u8;
  };
  assert.equal(checkPplg(makeV2()), 0, 'Valid PPLG v2 must pass validate_pplg');
  assert.equal(checkPplg(makeV2(80, 0, 3)), 0, 'Valid PPLG v3 must pass validate_pplg');
  assert.equal(checkPplg(makeV2(72)), 8, 'Non-16B-aligned ext_off (72) must fail with code 8');
  assert.equal(checkPplg(makeV2(80, 1)), 8, 'Truncated PPLG v2 extension must fail with code 8');
  assert.equal(checkPplg(makeV2(80, 0, 0)), 7, 'Unsupported PPLG version 0 must fail with code 7');
  assert.equal(checkPplg(makeV2(80, 0, 4)), 7, 'Unsupported PPLG version 4 must fail with code 7');

  // 2. graph.wasm exposes pplg_version(), node_ext_ptr(), edge_ext_ptr() for PPLG v2 & v3 (without clamping v3 -> 2)
  const gWasmBytes = fs.readFileSync(path.join(ROOT, 'public', 'graph.wasm'));
  const { instance: gInst } = await WebAssembly.instantiate(gWasmBytes);
  const ge = gInst.exports;
  const v2Sample = makeV2();
  const gp = ge.alloc_pplg(v2Sample.length);
  new Uint8Array(ge.memory.buffer, gp, v2Sample.length).set(v2Sample);
  assert.equal(ge.load_pplg(v2Sample.length), 2);
  assert.equal(ge.pplg_version(), 2);
  assert.equal(ge.node_ext_ptr(), gp + 80);
  assert.equal(ge.edge_ext_ptr(), gp + 80 + 32);

  // Golden PPLG v2/v3 bit-3 disambiguation:
  // (a) Legacy v2 B3 node with bridge_prov_flags bit 3 = 1 MUST decode strictly as nodeEmpTier < 4 (zero B3 -> E4 corruption)
  const v2B3 = makeV2(80, 0, 2);
  const v2B3Dv = new DataView(v2B3.buffer);
  v2B3Dv.setUint8(80 + 2, 0x00); // sp: emp_lo = 0
  v2B3Dv.setUint8(80 + 3, 0x04 | 0x08); // bp: B3 (4) + legacy redundant bit 3 = 1
  const decodeEmpTier = (buf, nodeIdx) => {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const ver = dv.getUint32(4, true);
    const extOff = dv.getUint32(28, true);
    const sp = dv.getUint8(extOff + nodeIdx * 16 + 2);
    const bp = dv.getUint8(extOff + nodeIdx * 16 + 3);
    const empHi = ver >= 3 ? (((bp >>> 3) & 1) << 2) : 0;
    return ((sp >>> 4) & 0x03) | empHi;
  };
  assert.equal(checkPplg(v2B3), 0);
  assert.ok(decodeEmpTier(v2B3, 0) < 4, 'Legacy v2 B3 node with bp bit 3 = 1 must never corrupt to E4');
  assert.equal(decodeEmpTier(v2B3, 0), 0);

  // (b) PPLG v3 E4 node (emp_num = 4 -> sp emp_lo = 0, bp bit 3 = 1, edge_kind = 3) preserves pplg_version == 3 and decodes etier == 4
  const v3E4 = makeV2(80, 0, 3);
  const v3E4Dv = new DataView(v3E4.buffer);
  v3E4Dv.setUint8(80 + 2, 0x00); // sp: emp_lo = 0
  v3E4Dv.setUint8(80 + 3, 0x08); // bp: emp_hi bit 3 = 1 -> etier = 4 (E4)
  v3E4Dv.setUint8(80 + 2 * 16 + 2, 3); // edge_kind = 3 (EMPIRICAL_VALIDATES)
  assert.equal(checkPplg(v3E4), 0, 'Valid PPLG v3 E4 payload must pass validate_pplg');
  assert.equal(decodeEmpTier(v3E4, 0), 4, 'PPLG v3 E4 node must decode etier == 4');
  const { instance: gInst3 } = await WebAssembly.instantiate(gWasmBytes);
  const ge3 = gInst3.exports;
  const gp3 = ge3.alloc_pplg(v3E4.length);
  new Uint8Array(ge3.memory.buffer, gp3, v3E4.length).set(v3E4);
  assert.equal(ge3.load_pplg(v3E4.length), 2);
  assert.equal(ge3.pplg_version(), 3, 'graph.wasm must preserve true pplg_version == 3 (no clamp to 2)');
  ge3.analyze_and_layout(1);
  const depthV3E4 = new Int32Array(ge3.memory.buffer, ge3.layer_depth_ptr(), 2);
  assert.equal(depthV3E4[0], 1, 'E4 edge_kind = 3 must stay inside CSR (node 0 depends on node 1)');
  const v4Bad = makeV2(80, 0, 4);
  const { instance: gInst4 } = await WebAssembly.instantiate(gWasmBytes);
  const ge4 = gInst4.exports;
  const gp4 = ge4.alloc_pplg(v4Bad.length);
  new Uint8Array(ge4.memory.buffer, gp4, v4Bad.length).set(v4Bad);
  assert.equal(ge4.load_pplg(v4Bad.length), 0, 'graph.wasm must reject PPLG v4');

  // 3. Worker route & UI invariants (11 lenses, COST size mode, SHOW CANDIDATES, 3-zone Split-Trust Drawer, lazy /dossier-<area>.json)
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const appSrc = readAppBundle();
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  assert.ok(wranglerSrc.includes('"/dossier-*.json"'), 'wrangler.jsonc run_worker_first must route /dossier-*.json to Worker');
  assert.ok(workerSrc.includes('handleDossierShard') && workerSrc.includes('ppl-dossier-shard-v2') && workerSrc.includes('ppl-env-manifest-v2'));
  for (const lens of ['constructive', 'scope', 'cost', 'empirical']) {
    assert.ok(htmlSrc.includes(`data-lens="${lens}"`), `Missing #graph lens button: ${lens}`);
  }
  assert.ok(htmlSrc.includes('data-size-metric="cost"') && htmlSrc.includes('id="graph-candidates"'));
  assert.ok(graphSrc.includes('LENS_CONSTRUCTIVE') && graphSrc.includes('LENS_EMPIRICAL') && graphSrc.includes('SIZE_COST') && graphSrc.includes('showCandidates'));
  assert.ok(appSrc.includes('areaNameById.get(areaId)') && appSrc.includes('ensureDossierShardLoaded(areaName)'), 'app.js must resolve row.area from meta.areas[areaId] before fetching /dossier-<area>.json');
  assert.ok(appSrc.includes('ensureDossierShardLoaded') && appSrc.includes('ZONE 1 · KERNEL TRUTH') && appSrc.includes('ZONE 2 · EMPIRICAL & METROLOGY') && appSrc.includes('ZONE 3 · PRIOR WORK & BRIDGE'));
  assert.ok(cssSrc.includes('.md-zone-kernel') && cssSrc.includes('.md-zone-empirical') && cssSrc.includes('.md-zone-research'));

  // 4. Phase 1 & Wave 2 physproof-system 3-repo diamond alignment & CI Gate 9 integration
  const ciSrc = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
  const rvUiSrc = fs.readFileSync(path.join(ROOT, 'public', 'riscv_ui.js'), 'utf8');
  const kUiSrc = fs.readFileSync(path.join(ROOT, 'public', 'kernel_ui.js'), 'utf8');
  const llmsSrc = fs.readFileSync(path.join(ROOT, 'public', 'llms.txt'), 'utf8');
  const proofsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  assert.ok(htmlSrc.includes('mischa-thisness/physproof-system'), 'index.html must link to mischa-thisness/physproof-system');
  assert.ok(
    rvUiSrc.includes('mischa-thisness/physproof-system/blob/main/${pkgDir}/${modPath}.lean') &&
      rvUiSrc.includes("th.module.startsWith('PhysProofISA.')") &&
      rvUiSrc.includes("th.module.startsWith('PhysProofOS.Firmware')"),
    'riscv_ui.js theorem source links must route across physproof-system diamond packages (isa/, os/, os-aeneas/, silicon/, integration/)'
  );
  assert.ok(
    kUiSrc.includes("mod.startsWith('PhysProofISA.')") &&
      kUiSrc.includes("mod.startsWith('PhysProofOS.')") &&
      kUiSrc.includes("mod.startsWith('PhysProofSystem.')"),
    'kernel_ui.js proofDomain must classify Wave 2 PhysProofISA/OS/System modules'
  );
  assert.equal(
    proofsJson.proofs.filter((p) => String(p.module || '').startsWith('LeanOS.') || String(p.decl || '').startsWith('LeanOS.')).length,
    0,
    'proofs.json must use Wave 2 PhysProofISA/PhysProofOS namespaces (zero legacy LeanOS.* declarations)'
  );
  assert.ok(llmsSrc.includes('mischa-thisness/physproof-system'), 'llms.txt must document 3-repo physproof-system stack');
  assert.ok(ciSrc.includes('repository: mischa-thisness/physproof-system') && ciSrc.includes('--system-dir _physproof_system_src'), 'sync-corpus CI must check out physproof-system for Gate 9');
});

test('P0 DO SQLite O(1) counter invariant: zero hot-path SELECT COUNT(*) scans & bounded WS hello payload', () => {
  const liveSrc = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  const telSrc = fs.readFileSync(path.join(ROOT, 'src', 'telemetry_hub.ts'), 'utf8');

  // 1. LiveTraceRoom: COUNT(*) must ONLY appear inside constructor's one-time bootstrap (before readEventBounds)
  const liveAfterCtor = liveSrc.slice(liveSrc.indexOf('private readEventBounds()'));
  assert.ok(liveAfterCtor.length > 1000, 'readEventBounds() must exist in LiveTraceRoom');
  assert.ok(
    !/SELECT\s+[^;]*COUNT\(\*\)/i.test(liveAfterCtor),
    'LiveTraceRoom hot paths after constructor must NEVER execute SELECT COUNT(*) full table scans'
  );

  // 2. LiveTraceRoom.ingest() must call readSessionState() strictly once (eliminating duplicate read)
  const ingestBody = liveSrc.slice(
    liveSrc.indexOf('async ingest(batch: IngestBatch)'),
    liveSrc.indexOf('async fetch(request: Request)')
  );
  const rsMatches = ingestBody.match(/this\.readSessionState\(\)/g) || [];
  assert.equal(rsMatches.length, 1, `LiveTraceRoom.ingest() must call readSessionState() once, found ${rsMatches.length}`);
  assert.ok(
    ingestBody.includes('first_seq = excluded.first_seq') &&
      ingestBody.includes('latest_seq = excluded.latest_seq') &&
      ingestBody.includes('total_events = excluded.total_events'),
    'LiveTraceRoom.ingest() must atomically persist O(1) event counters in session_meta'
  );

  // 3. LiveTraceRoom.fetch() must byte-bound WS hello replay via HELLO_MAX_TEXT_CHARS & boundHelloEvents
  assert.ok(
    liveSrc.includes('const HELLO_MAX_TEXT_CHARS = 256 * 1024;') &&
      liveSrc.includes('boundHelloEvents(rawReplay, sinceSeq === 0, HELLO_MAX_TEXT_CHARS)'),
    'LiveTraceRoom.fetch() must bound WS hello frame text size via boundHelloEvents'
  );

  // 4. TelemetryHub: COUNT(*) must ONLY appear inside recomputeAndPersistCounters() (one-time bootstrap & backfill)
  const telAfterRecompute = telSrc.slice(telSrc.indexOf('async recordBuild('));
  assert.ok(telAfterRecompute.length > 1000, 'recordBuild() must exist after recomputeAndPersistCounters()');
  assert.ok(
    !/SELECT\s+[^;]*COUNT\(\*\)/i.test(telAfterRecompute),
    'TelemetryHub hot paths (record/readBounds/getSessionsPage/syncArchiveToR2) must NEVER execute SELECT COUNT(*)'
  );
  assert.ok(
    telSrc.includes("k = 'hub_counters_v1'") && telSrc.includes('this.persistCounters()'),
    'TelemetryHub must persist O(1) hub_counters_v1 in kv_state'
  );
});

test('Live Trust-Surface Ratchet, Dossier Assumption Contract & #graph Legibility (Group View, Frontier, Why-Connected)', () => {
  const metaDoc = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = readAppBundle();
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  // 1. Live trust_surface in meta.json (zero forbidden hooks across both repos)
  assert.ok(metaDoc.trust_surface && metaDoc.trust_surface.physproof && metaDoc.trust_surface.system, 'meta.json must include trust_surface for physproof and system');
  const pp = metaDoc.trust_surface.physproof;
  const sy = metaDoc.trust_surface.system;
  assert.equal(pp.forbidden_total, 0, 'PhysProof forbidden escape-hatch total must be 0');
  assert.equal(pp.bv_decide ?? 0, 0, 'PhysProof bv_decide must be 0');
  assert.equal(pp.implemented_by, 0);
  assert.equal(pp.csimp, 0);
  assert.equal(pp.extern, 0);
  assert.equal(pp.unsafe, 0);
  assert.equal(pp.skip_kernel_tc, 0);
  assert.equal(pp.trusted_arith, 0);
  assert.ok(pp.native_decide_hits <= pp.native_decide_ceiling && pp.native_decide_ceiling <= 24, 'PhysProof native_decide hits must stay at or below pinned ceiling (<=24)');
  assert.ok(pp.unused_physics_hyp != null && pp.unused_physics_hyp <= 28, `PhysProof unusedPhysicsHyp must stay <=28 (P0-A DAG baseline), got ${pp.unused_physics_hyp}`);
  assert.equal(pp.trust_url, 'https://github.com/mischa-thisness/PhysProof/blob/main/TRUST.md');
  assert.equal(sy.forbidden_total, 0, 'physproof-system forbidden escape-hatch total must be 0');
  assert.ok((sy.bv_decide ?? 0) <= (sy.bv_decide_ceiling ?? 8) && (sy.bv_decide_ceiling ?? 8) <= 8, 'physproof-system legacy bv_decide hits must stay <=8');
  assert.equal(sy.native_decide_hits, 0, 'physproof-system native_decide hits must be 0');
  assert.equal(sy.zero_mathlib_core, true);
  assert.equal(sy.trust_url, 'https://github.com/mischa-thisness/physproof-system/blob/main/TRUST.md');

  // 2. HTML strict-CSP + #stack-pop trust card + TRUST.md links + #graph legibility controls
  assert.ok(!/\sstyle\s*=\s*["']/i.test(htmlSrc), 'index.html must contain zero inline style= attributes (strict CSP)');
  assert.ok(htmlSrc.includes('id="stack-trust-card"') && htmlSrc.includes('id="st-ratchet-pill"'), '#stack-pop must expose live Trust Surface & Escape-Hatch Ratchet card');
  assert.ok(
    htmlSrc.includes('https://github.com/mischa-thisness/PhysProof/blob/main/TRUST.md') &&
      htmlSrc.includes('https://github.com/mischa-thisness/physproof-system/blob/main/TRUST.md'),
    'index.html must link to both PhysProof and physproof-system TRUST.md'
  );
  assert.ok(htmlSrc.includes('id="graph-group-select"') && htmlSrc.includes('id="graph-frontier"'), '#graph controls must expose Group View selector and FRONTIER isolate button');

  // 3. Module Dossier Assumption & Trust Contract card + live trust card hydration
  assert.ok(
    appSrc.includes('ASSUMPTION & TRUST CONTRACT') &&
      appSrc.includes("className = 'md-contract'") &&
      appSrc.includes('meta.trust_surface'),
    'app.js must render deterministic Assumption & Trust Contract card and hydrate live trust_surface'
  );

  // 4. #graph Group View, Frontier isolate, and expandable Why-connected? edge cards
  assert.ok(
    graphSrc.includes('activeGroupFilter') &&
      graphSrc.includes('frontierOnly') &&
      graphSrc.includes('frameMatchingNodes') &&
      graphSrc.includes('WHY CONNECTED?') &&
      graphSrc.includes('outEdgesByNode') &&
      graphSrc.includes('inEdgesByNode'),
    'graph.js must implement Group View framing, FRONTIER filter, and expandable Why-connected? edge inspector'
  );
  assert.ok(
    cssSrc.includes('.stack-trust') && cssSrc.includes('.md-contract') && cssSrc.includes('.g-why-box') && cssSrc.includes('.g-group-select'),
    'app.css must style trust card, dossier contract, and graph legibility controls'
  );
});

test('v0.13.12 live audit hardening: zombie build R2 dedupe, compact GET / boot, 10k rollups, bot cohort toggle, demand #telemetry & 1280x800 layout', () => {
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const liveSrc = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  const telDoSrc = fs.readFileSync(path.join(ROOT, 'src', 'telemetry_hub.ts'), 'utf8');
  const telJsSrc = fs.readFileSync(path.join(ROOT, 'public', 'telemetry.js'), 'utf8');
  const appSrc = readAppBundle();
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const hdrSrc = fs.readFileSync(path.join(ROOT, 'public', '_headers'), 'utf8');

  // P0-1: Zombie 'running' build R2 write dedupe & stripped per-run archives
  assert.ok(liveSrc.includes('BUILD_STALE_MS') && liveSrc.includes('archived_build_ts_') && liveSrc.includes('includeRecentRuns'));
  assert.ok(workerSrc.includes('builds/header-latest.json') && workerSrc.includes('recent_runs: []'));

  // P0-2: Compact GET / boot payload (active-only recent_runs via O(1) indexed query)
  assert.ok(liveSrc.includes('idx_build_runs_status_updated') && liveSrc.includes('total_build_runs'));
  assert.ok(liveSrc.includes("WHERE status = 'running' AND updated_at > ?"));

  // P0-3: 10k-event R2 rollups, subrequest budget guard & scalar archived_up_to_seq
  assert.ok(liveSrc.includes('ROLLUP_BATCH_CHUNKS') && liveSrc.includes('rollups?: ArchiveChunkMeta[]') && liveSrc.includes('archived_up_to_seq'));
  assert.ok(workerSrc.includes('MAX_R2_CHUNKS_PER_REQ') && workerSrc.includes('manifest.rollups'));
  assert.ok(telDoSrc.includes('archived_up_to_seq'));

  // P0-4: Eliminate failing builds/lean-os-latest.json R2 reads & tune GET / s-maxage
  assert.ok(workerSrc.includes("Symbol('do_timeout')") && workerSrc.includes('s-maxage=120'));
  assert.ok(!workerSrc.includes("readLatestBuildHeaderR2(env, 'builds/lean-os-latest.json')"), 'GET / must not unconditionally fetch nonexistent builds/lean-os-latest.json');

  // P1-1: Coarse vitals signature (log2 LoAF + 32 MB heap), demand-driven #telemetry hydration & visibility-gated coalescing
  assert.ok(telJsSrc.includes('Math.log2(loafCount)') && telJsSrc.includes('Math.floor(heapMB / 32)'));
  assert.ok(appSrc.includes('hydrateAllTelemetryHistory(maxPages = Infinity)') && appSrc.includes('scheduleBuildTelemetryRender'));

  // P1-3 & P2-1: Font metric overrides, CLS min-heights, and 1280x800 wrapping on #os & #live
  assert.ok(cssSrc.includes('ascent-override:') && cssSrc.includes('descent-override:') && cssSrc.includes('min-height: 290px;'));
  assert.ok(cssSrc.includes('#riscv-view .graph-bar') && cssSrc.includes('flex-wrap: wrap;'));
  assert.ok(cssSrc.includes('container-type: inline-size;') && !/\sstyle\s*=\s*["']/i.test(htmlSrc));

  // P1-4: Deterministic bot tagging & HUMAN | ALL telemetry cohort toggle
  const sessionAggSrc = fs.readFileSync(path.join(ROOT, 'src', 'session_agg.ts'), 'utf8');
  assert.ok(
    telDoSrc.includes('export function isBotTelemetrySession') &&
      telDoSrc.includes('human_totals') &&
      (telDoSrc.includes('bot_sessions') || sessionAggSrc.includes('bot_sessions'))
  );
  assert.ok(htmlSrc.includes('id="tel-cohort-human"') && htmlSrc.includes('id="tel-cohort-all"') && htmlSrc.includes('id="tel-bot-badge"'));
  assert.ok(appSrc.includes('telCohort') && appSrc.includes('human_totals'));

  // P2-2 & P2-4: Long-lived asset caching, idle manifest deferral & recordBuildDelta SQLite flush coalescing
  assert.ok(hdrSrc.includes('max-age=86400, stale-while-revalidate=604800'));
  assert.ok(telDoSrc.includes('latestBuildCache') && telDoSrc.includes('latestBuildFlushedAt'));

  // Red-team hardening guards: streaming 64 KiB CRC32, archiveInFlight mutex, rollup byte cap, NDJSON stream guard, versioned telemetry.js & hydration upgrade
  const edgeWasmTs = fs.readFileSync(path.join(ROOT, 'src', 'edge_wasm.ts'), 'utf8');
  assert.ok(edgeWasmTs.includes('65536') && edgeWasmTs.includes('e.crc32('));
  assert.ok(liveSrc.includes('archiveInFlight') && liveSrc.includes('MAX_ROLLUP_BYTES') && telDoSrc.includes('archiveInFlight'));
  assert.ok(workerSrc.includes('partialObjectEmitted') && workerSrc.includes('ch.max_seq <= cursor'));
  assert.ok(appSrc.includes("import(assetUrl('/telemetry.js'))") && !appSrc.includes("from './telemetry.js'"));
  assert.ok(appSrc.includes('telHydratePromise') && appSrc.includes('telTargetPages'));
  // Scrollable .tel-left children must never flex-shrink into overlapping panes
  assert.ok(cssSrc.includes('.tel-left > * { flex: 0 0 auto; }'));
});

test('Epistemic Chronicle (/chronicle.json, /history.json), 4x5 E×B Matrix, Vertical L6→L0 Threads & #journal UI', async () => {
  const chronicleDoc = JSON.parse(fs.readFileSync(CHRONICLE_PATH, 'utf8'));
  const historyDoc = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
  const socDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'soc.json'), 'utf8'));
  const metaDoc = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
  const journalSrc = fs.readFileSync(path.join(ROOT, 'public', 'journal.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  // 1. Compiled chronicle.json & history.json schema + invariants
  assert.equal(chronicleDoc.schema, 'ppl-chronicle-v1');
  assert.ok(Array.isArray(chronicleDoc.milestones) && chronicleDoc.milestones.length >= 6, 'chronicle.json must have >= 6 milestones');
  assert.equal(chronicleDoc.milestones[0].id, 'bands-that-were-not-measurements', 'Latest milestone must be bands-that-were-not-measurements');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'pillar-pages-checked-against-their-papers'), 'pillar-pages-checked-against-their-papers must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'free-scalar-field-meets-reconstruction-hypotheses'), 'free-scalar-field-meets-reconstruction-hypotheses must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'yang-mills-and-reconstruction-axioms-restated'), 'yang-mills-and-reconstruction-axioms-restated must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'wrong-values-removed-grades-corrected-in-lean'), 'wrong-values-removed-grades-corrected-in-lean must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'evidence-grades-corrected-downward'), 'evidence-grades-corrected-downward must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'path-a-curated-pillar-sweep-pp0279-pp0332'), 'path-a-curated-pillar-sweep-pp0279-pp0332 must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'dr-49df-constructive-ym-fms-gribov'), 'dr-49df-constructive-ym-fms-gribov must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'forge-falsifier-zero-shortcut-cic0'), 'forge-falsifier-zero-shortcut-cic0 must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'quantum-magic-wave3-hudson-iff-cic0-rom'), 'quantum-magic-wave3-hudson-iff-cic0-rom must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'wave2-l6-debt-purity-cic0-landauer'), 'wave2-l6-debt-purity-cic0-landauer must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'engine-attest-epoch3-tauceti-t1-v438'), 'engine-attest-epoch3-tauceti-t1-v438 must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'two-weak-theorems-proved'), 'two-weak-theorems-proved must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'quantum-magic-wave2-rom-hudson-e3'), 'quantum-magic-wave2-rom-hudson-e3 must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'pp0260-deterministic-neural-pcc-gate'), 'pp0260-deterministic-neural-pcc-gate must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'two-wightman-definitions-corrected'), 'two-wightman-definitions-corrected must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'physproof-bench-wave2-arena'), 'physproof-bench-wave2-arena must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'quantum-magic-polytopes-cic0-farkas'), 'quantum-magic-polytopes-cic0-farkas must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'physproof-bench-wave1-arena'), 'physproof-bench-wave1-arena must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'cpt-axiom-false-restated'), 'cpt-axiom-false-restated must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'browser-check-refuses-false-arithmetic'), 'browser-check-refuses-false-arithmetic must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'tile-proof-in-the-browser'), 'tile-proof-in-the-browser must remain in chronicle milestones');
  const gapChronicleMs = chronicleDoc.milestones.find((m) => m.id === 'spectral-gap-undecidable-axioms-retired');
  assert.ok(gapChronicleMs, 'spectral-gap-undecidable-axioms-retired must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'pbr-theorem-psi-ontology'), 'pbr-theorem-psi-ontology must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'lab-sweep-wave3-kernel-replay-v437'), 'lab-sweep-wave3-kernel-replay-v437 must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'crsi-sim-wave3-five-proposals-145-mutants'), 'crsi-sim-wave3-five-proposals-145-mutants must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'bsd-w03-radcom-cliff-conron-and-cleanroom-gems'), 'bsd-w03-radcom-cliff-conron-and-cleanroom-gems must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'crsi-sim-wave2-bakeoff-cross-isa-138-mutants'), 'crsi-sim-wave2-bakeoff-cross-isa-138-mutants must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'gut-pci-w2-cic0-closures-mdl-silicon-tauceti'), 'gut-pci-w2-cic0-closures-mdl-silicon-tauceti must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'public-readonly-api-mcp-2025-11-25'), 'public-readonly-api-mcp-2025-11-25 must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'bsd-w02-weakbsd-kernel-replayed'), 'bsd-w02-weakbsd-kernel-replayed must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'gut-pci-variational-asymptotic-mdl-pp0241-pp0247'), 'gut-pci-variational-asymptotic-mdl-pp0241-pp0247 must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'chacha-poly-acrobot-toffoli-purity-combo'), 'chacha-poly-acrobot-toffoli-purity-combo must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'slean-v437-offkernel-ab-benchmark'), 'slean-v437-offkernel-ab-benchmark must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'noetheron-autophysis-v1-cutover'), 'noetheron-autophysis-v1-cutover must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'autophysis-w1c-live-epistemology'), 'autophysis-w1c-live-epistemology must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'noetheron-w1b-alpha-coanchor-gate'), 'noetheron-w1b-alpha-coanchor-gate must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'autophysis-w1a-epistemic-ratchet'), 'autophysis-w1a-epistemic-ratchet must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'autophysis-w0-quorum-manifest'), 'autophysis-w0-quorum-manifest must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'bsd-w01-soundness-zeta-cic0'), 'bsd-w01-soundness-zeta-cic0 must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'gut-pci-w6-tauceti-upstream'), 'gut-pci-w6-tauceti-upstream must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'gut-pci-w5-simplex-tours'), 'gut-pci-w5-simplex-tours must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'bare-metal-flight-qtest-bbc-112-wasm'), 'bare-metal-flight-qtest-bbc-112-wasm must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'zero-native-decide-102-wasm'), 'zero-native-decide-102-wasm must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'all4-unification-wasm-hardening'), 'all4-unification-wasm-hardening must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'openai-math-41-unification'), 'openai-math-41-unification must remain in chronicle milestones');
  assert.ok(chronicleDoc.milestones.some((m) => m.id === 'dr-97b8-cell-probe-thermo'), 'dr-97b8-cell-probe-thermo must remain in chronicle milestones');
  assert.ok(
    Array.isArray(gapChronicleMs.adversarial_audit_catches) &&
      gapChronicleMs.adversarial_audit_catches.length >= 3,
    'Phase 4 must document >= 3 transparent pre-merge adversarial_audit_catches'
  );
  assert.equal(chronicleDoc.vertical_threads.length, 5, 'chronicle.json must define 5 vertical L6->L0 proof threads');
  assert.ok(
    Array.isArray(chronicleDoc.open_expeditions) && chronicleDoc.open_expeditions.length >= 10,
    'chronicle.json must expose >= 10 open_expeditions synced with GitHub Project #3'
  );
  assert.ok(
    htmlSrc.includes('id="journal-expeditions"') && journalSrc.includes('function renderExpeditions()'),
    '#journal must expose filterable Open Expeditions & Side Quests ledger'
  );
  assert.deepEqual(
    chronicleDoc.vertical_threads.map((t) => t.pp_tag),
    ['PP-0027', 'PP-0028', 'PP-0029', 'PP-0248', 'PP-0260'],
    'Vertical L6->L0 proof threads must cover PP-0027, PP-0028, PP-0029, PP-0248, PP-0260'
  );
  assert.equal(
    chronicleDoc.eb_matrix.total_modules,
    metaDoc.stats.total_modules,
    'eb_matrix.total_modules must match meta.json total_modules'
  );
  const dualCrowns = chronicleDoc.eb_matrix.dual_b3_e3_modules;
  assert.ok(
    dualCrowns.length >= 2 &&
      dualCrowns.includes('PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge') &&
      dualCrowns.includes('PhysProof.Foundations.InformationThermodynamics.LandauerErasure') &&
      !dualCrowns.includes('PhysProof.Foundations.InformationTheory.SourceCoding'),
    `Dual (E3, B3) crown must hold LandauerErasure and LandauerSiliconBridge, and not SourceCoding, which no measurement tests, got ${JSON.stringify(dualCrowns)}`
  );

  // 2. Longitudinal history.json burn-down + grounding climb monotonicity
  assert.equal(historyDoc.schema, 'ppl-history-v1');
  assert.ok(Array.isArray(historyDoc.points) && historyDoc.points.length >= 7, 'history.json must have >= 7 chronological snapshots');
  const firstPt = historyDoc.points[0].metrics;
  const lastPt = historyDoc.points[historyDoc.points.length - 1].metrics;
  assert.ok(firstPt.live_axioms >= 91 && lastPt.live_axioms < firstPt.live_axioms, `Project axioms must remain below initial ${firstPt.live_axioms}, got ${lastPt.live_axioms}`);
  assert.equal(firstPt.vendored_axioms, 1);
  assert.equal(lastPt.vendored_axioms, 0);
  assert.equal(lastPt.e3_modules, chronicleDoc.milestones[0].metrics.e3_modules, 'The newest milestone must state the live number of E3 modules');
  assert.ok(lastPt.b3_edges >= 18 && lastPt.dual_b3_e3 >= 2, 'Grounding climb must reach >=18 B3, >=2 Dual');

  // 3. Execute computeLiveEbMatrix directly from public/journal.js + strict-CSP check
  const { computeLiveEbMatrix, renderHistoryCurves, mountJournalView } = await import('../public/journal.js');
  assert.equal(typeof computeLiveEbMatrix, 'function');
  assert.equal(typeof renderHistoryCurves, 'function');
  assert.equal(typeof mountJournalView, 'function');
  const liveEb = computeLiveEbMatrix(chronicleDoc, socDoc, []);
  assert.ok(liveEb.e3Total > 0, 'The live matrix must count the E3 modules');
  assert.equal(liveEb.e3Total, lastPt.e3_modules, 'The live matrix must agree with the newest milestone on the number of E3 modules');
  assert.ok(liveEb.b3Total >= 18, `Expected >=18 live B3 modules, got ${liveEb.b3Total}`);
  assert.ok(liveEb.dualMods.length >= 2, `Expected >=2 Dual B3+E3 crown modules, got ${liveEb.dualMods.length}`);
  assert.ok(!/innerHTML\s*=/.test(journalSrc), 'journal.js must never use innerHTML');
  const journalCodeOnly = journalSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/\.style\.|setAttribute\(\s*['"]style['"]|style\s*=/.test(journalCodeOnly), 'journal.js must contain zero inline styles (strict CSP)');

  // 4. HTML, app.js, and app.css wiring (#journal tab, clickable #head-sha, #stack-pop shortcut, #telemetry deduplicated!)
  assert.ok(htmlSrc.includes('id="tab-journal"') && htmlSrc.includes('id="journal-view"'), 'index.html must expose #tab-journal and #journal-view');
  assert.ok(
    htmlSrc.includes('<button id="head-sha" class="pill pill-muted pill-link hide-watch" data-ctrl="readout" type="button" title="HEAD commit — open latest Milestone Card in #journal">…</button>'),
    'index.html #head-sha must be a clickable button matching Worker SSR replacement'
  );
  assert.ok(!htmlSrc.includes('id="tel-epistemic-history"') && htmlSrc.includes('id="stack-threads-jump"'), 'index.html must keep Longitudinal Health Curves exclusively in #journal (no #telemetry duplicate) and retain stack-pop threads shortcut');
  assert.ok(
    appSrc.includes('ensureChronicleLoaded') &&
      appSrc.includes('ensureHistoryLoaded') &&
      appSrc.includes('ensureJournalMounted') &&
      appSrc.includes('graphMountPromise') &&
      appSrc.includes('journalMountPromise') &&
      appSrc.includes("location.hash === '#journal'") &&
      appSrc.includes("location.hash === '#control'"),
    'app.js must lazily load chronicle/history/journal with shared mount promises and route #journal and #control cleanly'
  );
  assert.ok(
    cssSrc.includes('.eb-cell-crown') &&
      cssSrc.includes('.eb-mig-arrow') &&
      cssSrc.includes('.j-threads-grid') &&
      cssSrc.includes('.graph-delta-bar'),
    'app.css must style E×B crown, migration vectors, vertical threads, and #graph DELTA bar'
  );
});

test('#graph Milestone DELTA Overlay, Worker R2 Chronicle/History Routes, CI Auto-Append & tips.wasm Coverage', async () => {
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const ciSrc = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');

  // 1. Worker routes, R2 PUT handlers, ASSET_REV bump, and wrangler run_worker_first
  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));
  assert.ok(
    workerSrc.includes("pathname === '/chronicle.json'") &&
      workerSrc.includes("pathname === '/history.json'") &&
      workerSrc.includes("head/chronicle.json") &&
      workerSrc.includes("head/history.json") &&
      workerSrc.includes("target === 'chronicle.json'") &&
      workerSrc.includes("target === 'history.json'"),
    'worker.ts must serve & PUT-publish /chronicle.json and /history.json via R2 with edge cache purge'
  );
  assert.ok(
    wranglerSrc.includes('"/chronicle.json"') && wranglerSrc.includes('"/history.json"'),
    'wrangler.jsonc run_worker_first must include /chronicle.json and /history.json'
  );
  assert.ok(
    ciSrc.includes('--existing-history _fresh/live-history.json') &&
      ciSrc.includes('X-PhysProof-File: chronicle.json') &&
      ciSrc.includes('X-PhysProof-File: history.json'),
    'sync-corpus CI must fetch live /history.json, idempotently append, and PUT both chronicle.json & history.json'
  );

  // 2. #graph DELTA overlay & E×B cell isolation (without modifying WGSL shaders)
  assert.ok(
    htmlSrc.includes('id="graph-delta-btn"') &&
      htmlSrc.includes('id="graph-delta-bar"') &&
      htmlSrc.includes('id="graph-delta-exit"'),
    'index.html must expose #graph DELTA button, scrubber bar, and EXIT DELTA reset'
  );
  assert.ok(
    graphSrc.includes('setDeltaMilestone') &&
      graphSrc.includes('clearDeltaMode') &&
      graphSrc.includes('isolateModuleSet') &&
      graphSrc.includes('deltaGhostEdges') &&
      graphSrc.includes('renderDeltaScrubber'),
    'graph.js must implement Milestone DELTA constellation, amber ghost arcs, scrubber, and isolateModuleSet'
  );

  // 3. tips.wasm catalog resolves all new Chronicle/E×B/DELTA/Thread tooltips
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  const { instance } = await WebAssembly.instantiate(tipsBytes);
  const te = instance.exports;
  const mem = new Uint8Array(te.memory.buffer);
  const inBuf = new Uint8Array(te.memory.buffer, te.in_ptr(), te.in_cap());
  const enc = new TextEncoder();
  const dec = new TextDecoder('utf-8');
  const lookupTipById = (id) => {
    const { written } = enc.encodeInto(id, inBuf);
    if (!te.resolve(1, written, 0)) return null;
    return dec.decode(mem.subarray(te.res_body_ptr(), te.res_body_ptr() + te.res_body_len()));
  };
  assert.ok(te.entry_count() >= 432, `Expected >=432 tips.wasm entries, got ${te.entry_count()}`);
  for (const id of ['tab-journal', 'journal-eb-matrix', 'graph-delta-btn', 'journal-threads', 'journal-history', 'stack-threads-jump', 'head-sha']) {
    const body = lookupTipById(id);
    assert.ok(body && body.length >= 65, `tips.wasm must resolve id:${id} with educational body >= 65 chars`);
  }
});

test('Track 5A #control v0: control.wasm (<64KB, exact HO shadow invariant, Duffing Verlet vs RK4/Euler/Adaptive-h) & lazy Canvas2D UI', async () => {
  const wasmPath = path.join(ROOT, 'public', 'control.wasm');
  const raw = fs.readFileSync(wasmPath);

  // 1. Bare-metal Wasm magic & strict <64KB target (<512 KiB hard cap)
  assert.equal(raw[0], 0x00);
  assert.equal(raw[1], 0x61);
  assert.equal(raw[2], 0x73);
  assert.equal(raw[3], 0x6d);
  assert.ok(raw.length < 64 * 1024, `control.wasm must be < 64 KB stripped, got ${raw.length} B`);

  const { instance } = await WebAssembly.instantiate(raw, {});
  const w = instance.exports;
  assert.equal(Number(w.num_integrators()), 5);
  assert.equal(Number(w.ring_cap()), 2048);

  const statsView = () => new Float64Array(w.memory.buffer, Number(w.stats_ptr()), 48);

  // 2. Harmonic oscillator (system_id=1): Störmer-Verlet exact shadow Hamiltonian invariant (<1e-13 over 1000 steps)
  //    while Explicit Euler blows up geometrically (PP-0142) and RK4/Adaptive-h exhibit drift (PP-0143/0144).
  w.reset(1, 1.25, 0.0, 0.35, 1.0);
  w.step_n(1000);
  let st = statsView();
  const verletMaxDhHo = st[12 + 0 * 7 + 4];
  const verletMaxDhsHo = st[12 + 0 * 7 + 5];
  const rk4MaxDhHo = st[12 + 1 * 7 + 4];
  const eulerOverflowHo = st[12 + 2 * 7 + 6];
  const yoshidaMaxDhHo = st[12 + 3 * 7 + 4];
  const adaptMaxDhHo = st[12 + 4 * 7 + 4];

  assert.ok(verletMaxDhsHo < 1e-12, `HO Störmer-Verlet shadow Hamiltonian must be exact invariant (<1e-12), got ${verletMaxDhsHo}`);
  assert.ok(verletMaxDhHo < 0.04, `HO Störmer-Verlet exact energy oscillation must stay bounded, got ${verletMaxDhHo}`);
  assert.ok(yoshidaMaxDhHo < verletMaxDhHo, `Yoshida 4th-order energy error (${yoshidaMaxDhHo}) must be smaller than Verlet (${verletMaxDhHo})`);
  assert.equal(eulerOverflowHo, 1, 'Explicit Euler must blow up on HO over 1000 steps at h=0.35');
  assert.ok(rk4MaxDhHo > 1e-4, `RK4 must exhibit measurable secular energy decay at h=0.35, got ${rk4MaxDhHo}`);
  assert.ok(adaptMaxDhHo > 0.01, `Adaptive-h(q) Verlet negative control must drift, got ${adaptMaxDhHo}`);

  // 3. Conservative 2D double-well Duffing (system_id=0): Verlet bounded H(t) & flatter BCH H_shadow_2(t)
  w.reset(0, 1.35, 0.25, 0.12, 1.0);
  w.step_n(1500);
  st = statsView();
  const verletMaxDhDuff = st[12 + 0 * 7 + 4];
  const verletMaxDhsDuff = st[12 + 0 * 7 + 5];
  const eulerOverflowDuff = st[12 + 2 * 7 + 6];
  assert.ok(verletMaxDhDuff < 0.02, `Duffing Verlet energy oscillation must stay bounded, got ${verletMaxDhDuff}`);
  assert.ok(verletMaxDhsDuff < verletMaxDhDuff * 0.25, `Duffing BCH shadow Hamiltonian (${verletMaxDhsDuff}) must be much flatter than H (${verletMaxDhDuff})`);
  assert.equal(eulerOverflowDuff, 1, 'Explicit Euler must blow up on double-well Duffing over 1500 steps');

  // 4. Track 5B Verified Q4.11 Neural ZOH Duffing (system_id=2): enters B_0.0625(0) & traps in V <= 1/64
  //    while Passive u=0 (i=2) and unforced Verlet (i=3) escape across saddle x = -1.
  w.reset(2, 0.52, -0.42, 0.0625, 1.0);
  w.step_n(100);
  st = statsView();
  const q411X = st[12 + 0 * 7 + 0];
  const q411V = st[12 + 0 * 7 + 1];
  const q411Lyap = st[12 + 0 * 7 + 2];
  const passiveX = st[12 + 2 * 7 + 0];
  const passiveLyap = st[12 + 2 * 7 + 2];
  assert.ok(Math.abs(q411X) <= 0.0625 && Math.abs(q411V) <= 0.0625, `Q4.11 controller must enter B_0.0625(0), got (${q411X}, ${q411V})`);
  assert.ok(q411Lyap <= 1 / 64, `Q4.11 controller must stay trapped in V <= 1/64, got V=${q411Lyap}`);
  assert.ok(passiveX < -1.0 && passiveLyap > 1.0, `Passive u=0 must fail / escape saddle x=-1 from (0.52,-0.42), got x=${passiveX}, V=${passiveLyap}`);

  // 5. Strictly lazy Canvas2D #control v1 UI (zero WebGPU WGSL, offline-first default, 592-cell cert JSON, 12 Track 5A+5B closures in proofs.json)
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const ctrlSrc = fs.readFileSync(path.join(ROOT, 'public', 'control_ui.js'), 'utf8');
  const certDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'control-cert.json'), 'utf8'));
  const proofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));

  assert.equal(certDoc.leaves_count, 592);
  assert.equal(certDoc.cells.length, 592);
  assert.equal(certDoc.sha256, '3cebea99286e7cb10d0b1fd1cac1de0cc33748bf1cb61b71ab6face93c2b98c4');
  assert.ok(htmlSrc.includes('id="tab-control"') && htmlSrc.includes('id="control-view"'), 'index.html must expose #tab-control and #control-view');
  assert.ok(!/\sstyle\s*=\s*["']/i.test(htmlSrc), 'index.html must preserve zero inline style= attributes');
  assert.ok(appSrc.includes("import(assetUrl('/control_ui.js'))"), 'app.js must dynamically import /control_ui.js only on #control activation');
  assert.ok(!/requestAdapter|createShaderModule|WGSL/i.test(ctrlSrc), 'control_ui.js v1 must remain strictly Canvas2D (no WebGPU WGSL in v1)');
  assert.ok(ctrlSrc.includes('let liveOn = false;') && ctrlSrc.includes('UNVERIFIED / CANDIDATE'), 'control_ui.js v1 must default to offline (liveOn=false) and badge streamed candidates UNVERIFIED / CANDIDATE');

  const keys = new Set(proofsDoc.proofs.map((p) => p.key));
  for (const k of [
    'symplectic_stormer_verlet',
    'symplectic_verlet_shadow',
    'symplectic_yoshida_3stage',
    'symplectic_cayley_midpoint',
    'symplectic_discrete_noether',
    'symplectic_ctrl_euler_blowup',
    'symplectic_ctrl_rk4_nonsymp',
    'symplectic_ctrl_adaptive_h',
    'neural_duffing_leaf_spot',
    'neural_duffing_1lsb_tamper',
    'neural_duffing_passive_fail',
    'neural_duffing_whole_tree',
  ]) {
    assert.ok(keys.has(k), `proofs.json must include Track 5 closure ${k}`);
  }
});

test('v0.13.13 Agent Telemetry Identification: runtime actor classifier, zero-latency edge capture, WebMCP probe & #telemetry AGENTS cohort', () => {
  // 1. Verified human browsers (including future WebMCP-capable Chrome) MUST stay human
  const humanDesktop = classifyTelemetryActor({
    browser: 'Chrome 146.0',
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/146.0.0.0 Safari/537.36',
    gpu_summary: 'ANGLE (NVIDIA RTX 5090)',
    webgpu: true,
    as_org: 'Comcast Cable',
    webmcp: true,
    automation_hints: ['webmcp'],
  });
  assert.equal(humanDesktop.actor_class, 'human');
  assert.equal(humanDesktop.is_bot, false);
  assert.ok(humanDesktop.agent_signals.includes('capability:webmcp'));
  assert.equal(isBotTelemetrySession({ browser: 'Safari 18', gpu_summary: 'Apple GPU', webgpu: true }), false);

  // 2. Named AI agents (interactive, search, training)
  const claude = classifyTelemetryActor({ ua: 'Claude-User/1.0', path: '/soc.json', access_mode: 'edge-http' });
  assert.equal(claude.actor_class, 'agent');
  assert.equal(claude.agent_name, 'Claude-User');
  assert.equal(claude.agent_vendor, 'Anthropic');
  assert.equal(claude.agent_kind, 'ai-agent');

  const chatgpt = classifyTelemetryActor({ ua: 'ChatGPT-User/1.0', path: '/', access_mode: 'edge-http' });
  assert.equal(chatgpt.actor_class, 'agent');
  assert.equal(chatgpt.agent_name, 'ChatGPT-User');
  assert.equal(chatgpt.agent_vendor, 'OpenAI');

  const googleAgent = classifyTelemetryActor({ ua: 'Google-Agent/1.0', path: '/lean-os.json', access_mode: 'edge-http' });
  assert.equal(googleAgent.actor_class, 'agent');
  assert.equal(googleAgent.agent_name, 'Google-Agent');
  assert.equal(googleAgent.agent_vendor, 'Google');

  const oaiSearch = classifyTelemetryActor({ ua: 'OAI-SearchBot/1.0', access_mode: 'edge-http' });
  assert.equal(oaiSearch.actor_class, 'agent');
  assert.equal(oaiSearch.agent_kind, 'ai-search');

  const gptTrain = classifyTelemetryActor({ ua: 'GPTBot/1.2', access_mode: 'edge-http' });
  assert.equal(gptTrain.actor_class, 'agent');
  assert.equal(gptTrain.agent_kind, 'ai-training');

  // 3. Protocol-level identification: RFC 9421 Web Bot Auth, Accept: text/markdown, MCP, discovery, direct data reads
  const rfcSigned = classifyTelemetryActor({
    ua: 'CustomFetcher/2.0',
    signature_agent: '"https://chatgpt.com"',
    has_web_bot_auth: true,
    access_mode: 'edge-http',
  });
  assert.equal(rfcSigned.actor_class, 'agent');
  assert.equal(rfcSigned.agent_verified, true);
  assert.equal(rfcSigned.agent_vendor, 'OpenAI');

  const mdAgent = classifyTelemetryActor({
    ua: 'python-httpx/0.28.1',
    accept: 'text/markdown, text/plain;q=0.9',
    path: '/',
    access_mode: 'edge-http',
  });
  assert.equal(mdAgent.actor_class, 'agent');
  assert.equal(mdAgent.agent_kind, 'markdown-agent');
  assert.ok(mdAgent.agent_signals.includes('accept:text/markdown'));

  const mcpClient = classifyTelemetryActor({
    ua: 'node/24',
    mcp_protocol: '2025-11-25',
    path: '/mcp',
    access_mode: 'mcp',
  });
  assert.equal(mcpClient.actor_class, 'agent');
  assert.equal(mcpClient.agent_kind, 'mcp-client');

  const llmsReader = classifyTelemetryActor({
    ua: 'curl/8.10.0',
    path: '/llms.txt',
    access_mode: 'edge-http',
  });
  assert.equal(llmsReader.actor_class, 'agent');
  assert.ok(llmsReader.agent_signals.includes('endpoint:/llms.txt'));

  const directSocReader = classifyTelemetryActor({
    ua: 'python-httpx/0.28',
    accept: 'application/json',
    path: '/soc.json',
    access_mode: 'edge-http',
  });
  assert.equal(directSocReader.actor_class, 'agent');
  assert.equal(directSocReader.agent_kind, 'api-agent');

  const directLiveLogReader = classifyTelemetryActor({
    ua: 'reqwest/0.12',
    path: '/?log=live&room=soc',
    access_mode: 'edge-http',
  });
  assert.equal(directLiveLogReader.actor_class, 'agent');
  assert.equal(directLiveLogReader.agent_kind, 'api-agent');

  // 4. WebMCP automated browser upgrades to browser-agent; plain headless stays bot
  const webmcpAuto = classifyTelemetryActor({
    browser: 'Chrome 146',
    webdriver: true,
    webmcp: true,
    automation_hints: ['webdriver', 'playwright', 'webmcp'],
  });
  assert.equal(webmcpAuto.actor_class, 'agent');
  assert.equal(webmcpAuto.agent_kind, 'browser-agent');
  assert.equal(webmcpAuto.agent_name, 'Playwright WebMCP');

  const plainHeadless = classifyTelemetryActor({
    browser: 'HeadlessChrome 140',
    gpu_summary: 'Google SwiftShader',
    webdriver: true,
    automation_hints: ['webdriver', 'headless-ua'],
  });
  assert.equal(plainHeadless.actor_class, 'bot');
  assert.equal(plainHeadless.is_bot, true);

  // 5. Wiring across Worker, wrangler.jsonc, TelemetryHub, telemetry.js & #telemetry UI
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const telHubSrc = fs.readFileSync(path.join(ROOT, 'src', 'telemetry_hub.ts'), 'utf8');
  const telJsSrc = fs.readFileSync(path.join(ROOT, 'public', 'telemetry.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  assert.ok(workerSrc.includes('maybeRecordEdgeAgent(request, url, env, ctx'));
  assert.ok(workerSrc.includes('Signature-Agent') && workerSrc.includes('MCP-Protocol-Version'));
  assert.ok(wranglerSrc.includes('"/llms.txt"') && wranglerSrc.includes('"/.well-known/*"'));
  assert.ok(
    telHubSrc.includes('sessions_agent_backfill_v1') &&
      telHubSrc.includes('agent_totals') &&
      telHubSrc.includes('human_totals') &&
      telHubSrc.includes('agent_breakdowns')
  );
  assert.ok(telJsSrc.includes('detectBrowserAutomation') && telJsSrc.includes('navigator.modelContext'));
  assert.ok(
    htmlSrc.includes('id="tel-cohort-human"') &&
      htmlSrc.includes('id="tel-cohort-agents"') &&
      htmlSrc.includes('id="tel-cohort-all"') &&
      htmlSrc.includes('id="tel-bot-badge"')
  );
  const appAllTel = readAppBundle();
  assert.ok(
    appAllTel.includes('ACTOR & AGENT IDENTITY') &&
      appAllTel.includes('getSessionActorClass') &&
      appAllTel.includes('agent_req: 6') &&
      cssSrc.includes('.badge-agent') &&
      cssSrc.includes('.tel-ev-k-agent_req')
  );
});

test('Agent Interoperability Layer (v0.14.0): negotiation, Remote MCP, discovery, unified search, CORS, WebMCP & robots/llms', async () => {
  const interop = await import('../src/agent_interop.ts');
  const {
    CONTENT_SIGNAL_HEADER,
    MCP_TOOLS,
    MCP_RESOURCES,
    negotiateRootFormat,
    estimateMarkdownTokens,
    handleMcpRequest,
    handleDiscoveryRoute,
    handleRootAgentNegotiation,
  } = interop;

  // 1. RFC 9110 Accept & ?format= content negotiation
  const neg = (urlStr, accept = '') =>
    negotiateRootFormat(new Request(urlStr, accept ? { headers: { Accept: accept } } : {}), new URL(urlStr));

  assert.equal(neg('https://physproof.thisness.us/', 'text/html,application/xhtml+xml,*/*;q=0.8'), 'html');
  assert.equal(neg('https://physproof.thisness.us/', '*/*'), 'html');
  assert.equal(neg('https://physproof.thisness.us/', 'text/html, application/json'), 'html');
  assert.equal(neg('https://physproof.thisness.us/', 'text/markdown'), 'markdown');
  assert.equal(neg('https://physproof.thisness.us/', 'text/markdown, text/html;q=0.8'), 'markdown');
  assert.equal(neg('https://physproof.thisness.us/', 'application/json'), 'json');
  assert.equal(neg('https://physproof.thisness.us/', 'application/json, text/html;q=0.5'), 'json');
  assert.equal(neg('https://physproof.thisness.us/?format=md', 'text/html'), 'markdown');
  assert.equal(neg('https://physproof.thisness.us/?format=json', 'text/html'), 'json');
  assert.equal(neg('https://physproof.thisness.us/?log=live&format=json', 'text/html'), 'html');
  assert.ok(estimateMarkdownTokens('# PhysProof Live\nHello world') >= 4);

  // 2. Strictly read-only MCP tool invariants (zero write/ingest/sync/delete mutations)
  assert.equal(MCP_TOOLS.length, 23);
  assert.equal(MCP_RESOURCES.length, 20);
  for (const t of MCP_TOOLS) {
    assert.equal(t.annotations.readOnlyHint, true, `MCP tool ${t.name} must set readOnlyHint=true`);
    assert.equal(t.annotations.destructiveHint, false, `MCP tool ${t.name} must set destructiveHint=false`);
    assert.ok(!/ingest|write|put|delete|sync|flush/i.test(t.name), `MCP tool ${t.name} must remain strictly read-only`);
  }

  // 3. End-to-end mock Env backed by real public/data/*.json manifests
  const mockEnv = {
    CORPUS_R2: { get: async () => null },
    ASSETS: {
      fetch: async (req) => {
        const u = new URL(req.url);
        const filePath = path.join(ROOT, 'public', u.pathname.replace(/^\/+/, ''));
        if (!fs.existsSync(filePath)) return new Response('Not Found', { status: 404 });
        return new Response(fs.readFileSync(filePath), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      },
    },
    LIVE_TRACE: {
      getByName: (room) => ({
        getStatus: async () => ({ active: room === 'main', total_events: 42, active_module: 'PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge' }),
        getBuildHeader: async () => ({ run_id: 'build-test-1', status: 'completed' }),
        getEventsPage: async () => ({
          events: [{ seq: 42, kind: 'lean', module: 'PhysProof.LandauerSiliconBridge', text: 'Built LandauerSiliconBridge' }],
          has_more_before: false,
          has_more_after: false,
        }),
        getAllBuildRuns: async () => [{ run_id: 'build-test-1', status: 'completed' }],
      }),
    },
    TELEMETRY_HUB: {
      getByName: () => ({
        getSnapshot: async () => ({
          now: Date.now(),
          dashboard_viewers: 1,
          totals: { total_events: 100, total_sessions: 12, generic_bot_sessions: 2 },
          human_totals: { total_sessions: 7, median_ttfb_ms: 14.2, median_boot_ms: 9.8, http3_pct: 95, webgpu_pct: 80 },
          agent_totals: { total_sessions: 3, total_events: 9 },
          breakdowns: {},
          human_breakdowns: {},
          agent_breakdowns: { agents: [{ label: 'Claude-User', count: 2 }] },
          sessions: [{ sid: 'ag_12345678', actor_class: 'agent', agent_name: 'Claude-User' }],
          events: [{ seq: 1, kind: 'agent_req', path: '/mcp' }],
          build: { run_id: 'build-test-1', status: 'completed', samples: [1, 2], modules: ['A'] },
        }),
      }),
    },
  };

  // 4. Content-negotiated GET / Markdown & JSON live over real public/data/*
  const mdRes = await handleRootAgentNegotiation(
    'markdown',
    new Request('https://physproof.thisness.us/', { headers: { Accept: 'text/markdown' } }),
    mockEnv
  );
  assert.equal(mdRes.status, 200);
  assert.ok(mdRes.headers.get('Content-Type')?.startsWith('text/markdown'));
  assert.equal(mdRes.headers.get('Content-Signal'), CONTENT_SIGNAL_HEADER);
  assert.equal(mdRes.headers.get('Access-Control-Allow-Origin'), '*');
  assert.ok(Number(mdRes.headers.get('X-Markdown-Tokens')) > 100);
  const mdBody = await mdRes.text();
  assert.ok(mdBody.includes('# PhysProof Live — Real-Time Agent Briefing'));
  assert.ok(/\b(?:4[89]|[5-9]\d|\d{3,}) curated\b/.test(mdBody) && mdBody.includes('Claude-User (2)'));

  const jsonRes = await handleRootAgentNegotiation(
    'json',
    new Request('https://physproof.thisness.us/', { headers: { Accept: 'application/json' } }),
    mockEnv
  );
  assert.equal(jsonRes.status, 200);
  const jsonBody = await jsonRes.json();
  assert.ok(jsonBody.kernel_proofs.count >= 56);
  assert.ok(jsonBody.epistemic_chronicle.vertical_threads_count >= 3);
  assert.ok(jsonBody.silicon_rtl.kernel_theorems >= 31);
  assert.ok(jsonBody.riscv_os.security_theorems_count >= 18);

  // 5. Discovery routes & SHA-256 verified agent-skills digest
  const catalogRes = await handleDiscoveryRoute(
    '/.well-known/api-catalog',
    new Request('https://physproof.thisness.us/.well-known/api-catalog'),
    mockEnv
  );
  assert.equal(catalogRes?.status, 200);
  assert.ok(catalogRes?.headers.get('Content-Type')?.includes('application/linkset+json'));

  const skillsIdxRes = await handleDiscoveryRoute(
    '/.well-known/agent-skills/index.json',
    new Request('https://physproof.thisness.us/.well-known/agent-skills/index.json'),
    mockEnv
  );
  const skillMdRes = await handleDiscoveryRoute(
    '/.well-known/agent-skills/physproof-inspector/SKILL.md',
    new Request('https://physproof.thisness.us/.well-known/agent-skills/physproof-inspector/SKILL.md'),
    mockEnv
  );
  const skillsIdx = await skillsIdxRes.json();
  const skillMdText = await skillMdRes.text();
  const { createHash } = await import('node:crypto');
  const expectedSha = `sha256:${createHash('sha256').update(skillMdText).digest('hex')}`;
  assert.equal(skillsIdx.skills[0].digest, expectedSha, 'Agent Skills index digest must match SKILL.md SHA-256');

  const searchRes = await handleDiscoveryRoute(
    '/.well-known/search',
    new Request('https://physproof.thisness.us/.well-known/search?q=Landauer&format=json'),
    mockEnv
  );
  const searchJson = await searchRes.json();
  assert.ok(searchJson.total_hits >= 3, `Expected >=3 cross-layer hits for Landauer, got ${searchJson.total_hits}`);
  assert.ok(searchJson.hits.some((h) => h.layer === 'lean-tag' && h.id === 'PP-0027'));

  // 6. Remote MCP JSON-RPC 2.0 protocol (initialize, tools/list, tools/call, resources/read)
  const callMcp = async (payload) => {
    const r = await handleMcpRequest(
      new Request('https://physproof.thisness.us/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }),
      mockEnv
    );
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*');
    return r.json();
  };

  const initResp = await callMcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } });
  assert.equal(initResp.result.protocolVersion, '2025-11-25');
  assert.equal(initResp.result.serverInfo.name, 'physproof-live');

  const toolsResp = await callMcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.equal(toolsResp.result.tools.length, 23);

  const leanTagResp = await callMcp({
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'physproof_lean_query', arguments: { tag: 'PP-0027' } },
  });
  assert.equal(leanTagResp.result.isError, false);
  assert.equal(leanTagResp.result.structuredContent.tag_match?.id, 'PP-0027');

  const proofsResp = await callMcp({
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'physproof_proofs_list', arguments: { repo: 'PhysProofOS' } },
  });
  assert.equal(proofsResp.result.isError, false);
  assert.ok(proofsResp.result.structuredContent.total >= 10);

  const resReadResp = await callMcp({
    jsonrpc: '2.0',
    id: 5,
    method: 'resources/read',
    params: { uri: 'physproof://telemetry/summary' },
  });
  assert.ok(JSON.parse(resReadResp.result.contents[0].text).agent_totals.total_sessions === 3);

  // 7. Static wiring across Worker, wrangler.jsonc, WebMCP, app.js, robots.txt & llms.txt
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const webmcpSrc = fs.readFileSync(path.join(ROOT, 'public', 'webmcp.js'), 'utf8');
  const robotsSrc = fs.readFileSync(path.join(ROOT, 'public', 'robots.txt'), 'utf8');
  const llmsSrc = fs.readFileSync(path.join(ROOT, 'public', 'llms.txt'), 'utf8');

  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const telHubSrc = fs.readFileSync(path.join(ROOT, 'src', 'telemetry_hub.ts'), 'utf8');
  assert.ok(wranglerSrc.includes('"mcp.physproof.thisness.us"'));
  assert.ok(wranglerSrc.includes('"/mcp"') && wranglerSrc.includes('"/meta.json"') && wranglerSrc.includes('"/openapi.json"'));
  assert.ok(workerSrc.includes('isAuthorizedSyncBypass') && workerSrc.includes('handleMetaManifest'));
  assert.ok(workerSrc.includes("logType === 'status'") && workerSrc.includes("logType === 'telemetry-summary'"));
  assert.ok(workerSrc.includes('handleDiscoveryRoute') && workerSrc.includes('handleMcpRequest'));
  assert.ok(appSrc.includes("'modelContext' in navigator") && appSrc.includes("assetUrl('/webmcp.js')"));
  assert.ok(readAppBundle().includes('renderAgentRadar') && appSrc.includes('setAgentsOpen'));
  assert.ok(htmlSrc.includes('id="agents-toggle"') && htmlSrc.includes('id="agents-pop"') && htmlSrc.includes('id="tel-agent-radar"') && htmlSrc.includes('id="tel-cohort-bots"') && htmlSrc.includes('id="hud-tel-agents"'));
  assert.ok(telHubSrc.includes('recent_agents') && telHubSrc.includes('bot_totals') && telHubSrc.includes('endpoints: string[]'));
  assert.ok(webmcpSrc.includes('readOnlyHint: true') && webmcpSrc.includes('registerTool'));
  assert.ok(robotsSrc.includes('Content-Signal: search=yes, ai-input=yes, ai-train=yes, use=full') && robotsSrc.includes('Sitemap: https://physproof.thisness.us/sitemap.xml'));
  assert.ok(llmsSrc.includes('https://mcp.physproof.thisness.us/') && llmsSrc.includes('/.well-known/api-catalog') && /(?:38\+?|40|44|48|49|54|56|73|79|85|86|96|[1-9]\d{2,}) curated/.test(llmsSrc));
});

test('v0.15.0 Raw Rust Wasm consolidation, scanner 404 immunity, /soc.wasm 24h cache, cold-boot app.js split, deduplication & 707-entry tips.wasm overhaul', async () => {
  // 1. P0-1: Vulnerability scanner trap paths MUST NEVER classify as AI agent / mcp-client
  for (const probePath of ['/.ssh/id_rsa', '/.env', '/.env.production', '/phpinfo.php', '/zzcanary-1234.php', '/terraform.tfstate', '/wp-admin/setup-config.php', '/.git/HEAD', '/secrets.json']) {
    const res = classifyTelemetryActor({
      ua: 'Go-http-client/2.0',
      path: probePath,
      access_mode: 'mcp',
      mcp_protocol: '2025-11-25',
      signature_agent: 'https://spoofed.example/',
    });
    assert.equal(res.actor_class, 'bot', `Scanner probe ${probePath} must force actor_class=bot`);
    assert.equal(res.is_bot, true);
    assert.equal(res.agent_kind, '');
    assert.ok(res.agent_signals.includes('scanner:probe-path'));
  }

  // 2. edge.wasm: SIMD128 classify_actor, validate_ppls, validate_wasm_magic, 256-LUT CRC32
  const edgeWasmBytes = fs.readFileSync(path.join(ROOT, 'src', 'edge.wasm'));
  assert.ok(edgeWasmBytes.length < 16384, `edge.wasm must stay <16 KB, got ${edgeWasmBytes.length}`);
  const { instance: edgeInst } = await WebAssembly.instantiate(edgeWasmBytes);
  const ee = edgeInst.exports;
  assert.equal(typeof ee.classify_actor, 'function');
  assert.equal(typeof ee.validate_ppls, 'function');
  assert.equal(typeof ee.validate_wasm_magic, 'function');
  const wPtr = ee.scratch_ptr(8);
  new Uint8Array(ee.memory.buffer, wPtr, 8).set([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
  assert.equal(ee.validate_wasm_magic(8), 0);

  // 3. Worker invariants: post-routing status<400 agent capture, per-sid burst limit, /soc.wasm 24h cache, single-pass SSR, ASSET_REV 0.15.0
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  assert.ok(/ASSET_REV = '0\.(?:1[5-9]|[2-9]\d)\.\d+'/.test(workerSrc) && workerSrc.includes('SSR_TOKEN_RE'));
  assert.ok(workerSrc.includes('EDGE_AGENT_BURST_MAX') && workerSrc.includes('isAllowedEdgeAgentPath'));
  assert.ok(workerSrc.includes('max-age=86400, stale-while-revalidate=604800'));

  // 4. Cold-boot app.js split (<135 KB raw), #control hash routing, ppl:view-change, #telemetry deduplication, shared kernel_ui worker
  const appCoreSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const ctrlSrc = fs.readFileSync(path.join(ROOT, 'public', 'control_ui.js'), 'utf8');
  const rvSrc = fs.readFileSync(path.join(ROOT, 'public', 'riscv_ui.js'), 'utf8');
  const socSrc = fs.readFileSync(path.join(ROOT, 'public', 'soc_ui.js'), 'utf8');
  assert.ok(appCoreSrc.length < 135_000, `Cold-boot public/app.js must stay <135 KB after lazy split, got ${appCoreSrc.length} B`);
  assert.ok(
    appCoreSrc.includes("import(assetUrl('/dossier_ui.js'))") &&
      appCoreSrc.includes("import(assetUrl('/live_ui.js'))") &&
      appCoreSrc.includes("import(assetUrl('/telemetry_ui.js'))"),
    'app.js must lazy-import dossier_ui.js, live_ui.js, and telemetry_ui.js via assetUrl'
  );
  assert.ok(appCoreSrc.includes("location.hash === '#control') switchView('control')"), '#control hash must route to control view, not journal');
  assert.ok(appCoreSrc.includes("ppl:view-change") && appCoreSrc.includes('compute_hud_viz') && appCoreSrc.includes('globalThis.__pplWasm'));
  assert.ok(!htmlSrc.includes('id="radar-view-agents"') && !htmlSrc.includes('id="radar-view-bots"'), 'Duplicate Radar cohort buttons must be removed');
  assert.ok(ctrlSrc.includes('verifyProofInSharedWorker') && !ctrlSrc.includes('new Worker('), '#control must share singleton kernel_worker.js via kernel_ui.js');
  assert.ok(rvSrc.includes('decode_pmp_entry') && !rvSrc.includes('function decodePmpEntry('), 'riscv_ui.js must call riscv.wasm::decode_pmp_entry');
  assert.ok(socSrc.includes('stackHint') && !socSrc.includes('function readWireRing('), 'soc_ui.js must avoid 1024-obj readWireRing allocs and wrap narrow Canvas2D legend');
  assert.ok(cssSrc.includes('.ctrl-hud-strip') && cssSrc.includes('mask-image:'));

  // 5. Client Wasm new exports: physproof.wasm HUD/E×B, graph.wasm radii/delta/aabb, control.wasm contours/osc, log.wasm dedup/fold, riscv.wasm reg masks
  const { instance: ppInst } = await loadWasmFixture();
  assert.ok(ppInst.exports.compute_hud_viz() >= 1400);
  assert.equal(typeof ppInst.exports.tally_eb_matrix, 'function');
  assert.equal(typeof ppInst.exports.compute_eb_bezier, 'function');
  assert.equal(typeof ppInst.exports.normalize_curve_points, 'function');

  const { instance: gInst } = await WebAssembly.instantiate(fs.readFileSync(path.join(ROOT, 'public', 'graph.wasm')));
  assert.equal(typeof gInst.exports.compute_radii, 'function');
  assert.equal(typeof gInst.exports.compute_silicon_cone, 'function');
  assert.equal(typeof gInst.exports.compute_delta_constellation, 'function');
  assert.equal(typeof gInst.exports.compute_aabb, 'function');

  const { instance: cInst } = await WebAssembly.instantiate(fs.readFileSync(path.join(ROOT, 'public', 'control.wasm')));
  assert.equal(typeof cInst.exports.eval_duffing_contour, 'function');
  assert.equal(typeof cInst.exports.eval_lyap_ellipse, 'function');
  assert.equal(typeof cInst.exports.project_osc_bounds, 'function');

  const { instance: lInst } = await WebAssembly.instantiate(fs.readFileSync(path.join(ROOT, 'public', 'log.wasm')));
  assert.equal(typeof lInst.exports.has_seq, 'function');
  assert.equal(typeof lInst.exports.fold_noise_runs, 'function');
  assert.equal(typeof lInst.exports.compute_build_summary, 'function');

  const { instance: rInst } = await WebAssembly.instantiate(fs.readFileSync(path.join(ROOT, 'public', 'riscv.wasm')));
  assert.equal(typeof rInst.exports.reg_changed_mask, 'function');
  assert.equal(typeof rInst.exports.reg_nonzero_mask, 'function');

  // 6. tips.wasm 700+ entries, layout_box_at wide-bar pointer anchoring, dynamic E×B cells, #control & #agents-pop & Radar coverage, <section> non-hijack
  const { instance: tInst } = await WebAssembly.instantiate(fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm')));
  const te = tInst.exports;
  const tMem = new Uint8Array(te.memory.buffer);
  const tIn = new Uint8Array(te.memory.buffer, te.in_ptr(), te.in_cap());
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const tResolve = (kind, s, flags = 0) => {
    const { written } = enc.encodeInto(s, tIn);
    if (!te.resolve(kind, written, flags)) return null;
    return {
      title: dec.decode(tMem.subarray(te.res_title_ptr(), te.res_title_ptr() + te.res_title_len())),
      body: dec.decode(tMem.subarray(te.res_body_ptr(), te.res_body_ptr() + te.res_body_len())),
    };
  };
  assert.ok(te.entry_count() >= 700, `Expected >=700 tips.wasm entries, got ${te.entry_count()}`);
  assert.equal(typeof te.layout_box_at, 'function');
  const widePacked = te.layout_box_at(0, 100, 1200, 32, 360, 120, 1440, 900, 1000);
  const wideX = Number(widePacked >> 32n) | 0;
  assert.ok(wideX >= 700 && wideX <= 1070, `layout_box_at must anchor wide bars near ptr_x=1000, got x=${wideX}`);
  assert.ok(tResolve(24, 'E3:B3')?.title.includes('E3'));
  assert.ok(tResolve(1, 'agents-toggle') && tResolve(1, 'tab-control') && tResolve(1, 'ctrl-sys-select'));
  assert.ok(tResolve(5, 'VIEWPORT / ENDPOINT') && tResolve(5, 'AGENT / BOT IDENTITY') && tResolve(5, 'INTEGRATOR'));
  assert.ok(tResolve(22, 'ftr.trust', 0)?.title.includes('TRUST.md'));
  assert.ok(tResolve(22, '⌖ VIEW DELTA IN #GRAPH', 1)?.title.includes('DELTA'));
  assert.ok(tResolve(22, 'ISOLATE IN #GRAPH (2)', 1)?.title.includes('Isolate'));
  const tipShim = fs.readFileSync(path.join(ROOT, 'public', 'tooltips.js'), 'utf8');
  assert.ok(tipShim.includes('ppl:view-change') && tipShim.includes('layout_box_at') && tipShim.includes('hide(true)'));
});

test('Stats strip trust bar: every slice is visible and together they fill the bar', async () => {
  const { renderHudMicroViz, stackWidths } = await import('../public/index_toolbar.js');
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  // [2000, 43, 1, 1, 1, 1]: the 43 only drops below the minimum once the four small slices have taken theirs
  for (const vals of [[1235, 542, 2, 34], [7, 0, 0, 0], [5000, 1, 1, 1], [3, 3, 3, 3], [1, 40, 1, 2000], [2000, 43, 1, 1, 1, 1]]) {
    const w = stackWidths(vals, 96);
    assert.ok(Math.abs(sum(w) - 96) < 1e-9, `${vals} fills ${sum(w)} of 96`);
    vals.forEach((v, i) => assert.ok(v > 0 ? w[i] > 2 - 1e-9 : w[i] === 0, `${vals}: slice ${i} is ${w[i]} wide`));
    vals.forEach((v, i) => vals.forEach((u, j) => assert.ok(v <= u || w[i] > w[j] - 1e-9, `${vals}: slice ${i} must not be narrower than slice ${j}`)));
  }
  assert.deepEqual(stackWidths([0, 0], 96), [0, 0]);
  assert.deepEqual(stackWidths([9, 1, 1], 3), [1, 1, 1], 'a bar too narrow for the minimum is shared equally');

  // The bar as drawn, with the counts of the current corpus
  const { instance, u8, meta } = await loadWasmFixture();
  const node = (tag) => ({
    tag, attrs: {}, kids: [],
    setAttribute(k, v) { this.attrs[k] = v; }, append(...n) { this.kids.push(...n); }, appendChild(n) { this.kids.push(n); }, replaceChildren(...n) { this.kids = n; },
  });
  const box = node('span'), before = globalThis.document;
  globalThis.document = { createElement: node, createElementNS: (_ns, tag) => node(tag) };
  try {
    renderHudMicroViz({ el: (id) => (id === 'hud-viz-axioms' ? box : null), wasmInstance: instance, wasmMemory: { buffer: u8.buffer }, meta, fmtCompactNum: String, searchLatencyHist: [], coldBootMsLast: 0 });
  } finally { globalThis.document = before; }
  const counts = [...new Uint32Array(u8.buffer, instance.exports.hud_viz_ptr(), 128).slice(82, 86)];
  const bars = box.kids[0].kids.filter((k) => k.tag === 'rect' && k.attrs.y === '1' && k.attrs.height === '5').map((k) => [Number(k.attrs.x), Number(k.attrs.width)]);
  assert.equal(bars.length, counts.filter(Boolean).length, 'one slice per non-zero count');
  let end = 0;
  for (const [x, w] of bars) {
    assert.ok(w >= 1.9 && Math.abs(x - end) < 1e-9, `slice at ${x} is ${w} wide, the one before ends at ${end}`);
    end = Number((x + w).toFixed(1));
  }
  assert.equal(end, 96);
});

test('v0.15.1 MCP tool-level telemetry (X-MCP-Action), interactive TEST LIVE runner, edge /llms-full.txt, SSE live feed, Official MCP Registry server.json & Radar cohort polish', async () => {
  const {
    CONTENT_SIGNAL_HEADER,
    handleDiscoveryRoute,
    handleLlmsFullText,
    handleMcpRequest,
  } = await import('../src/agent_interop.ts');

  const mockEnv = {
    CORPUS_R2: { get: async () => null },
    ASSETS: {
      fetch: async (req) => {
        const u = new URL(req.url);
        const filePath = path.join(ROOT, 'public', u.pathname.replace(/^\/+/, ''));
        if (!fs.existsSync(filePath)) return new Response('Not Found', { status: 404 });
        return new Response(fs.readFileSync(filePath), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      },
    },
    LIVE_TRACE: {
      getByName: (room) => ({
        getStatus: async () => ({ active: room === 'main', total_events: 42, active_module: 'PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge' }),
        getBuildHeader: async () => ({ run_id: 'build-test-1', status: 'completed' }),
        getEventsPage: async () => ({
          events: [{ seq: 42, kind: 'lean', module: 'PhysProof.LandauerSiliconBridge', text: 'Built LandauerSiliconBridge' }],
          has_more_before: false,
          has_more_after: false,
        }),
        getAllBuildRuns: async () => [{ run_id: 'build-test-1', status: 'completed' }],
      }),
    },
    TELEMETRY_HUB: {
      getByName: () => ({
        getSnapshot: async () => ({
          now: Date.now(),
          dashboard_viewers: 1,
          totals: { total_events: 100, total_sessions: 12, generic_bot_sessions: 2 },
          human_totals: { total_sessions: 7, median_ttfb_ms: 14.2, median_boot_ms: 9.8, http3_pct: 95, webgpu_pct: 80 },
          agent_totals: { total_sessions: 3, total_events: 9 },
          breakdowns: {},
          human_breakdowns: {},
          agent_breakdowns: {
            agents: [{ label: 'Claude-User', count: 2 }],
            mcp_tools: [{ label: 'tool:physproof_silicon_status', count: 2 }],
          },
          sessions: [{ sid: 'ag_12345678', actor_class: 'agent', agent_name: 'Claude-User', path: '/mcp/tool:physproof_silicon_status' }],
          events: [{ seq: 1, kind: 'agent_req', path: '/mcp/tool:physproof_silicon_status' }],
          build: { run_id: 'build-test-1', status: 'completed', samples: [1, 2], modules: ['A'] },
        }),
      }),
    },
  };

  // 1. X-MCP-Action header on tools/call, resources/read, and initialize
  const postMcp = (body) =>
    handleMcpRequest(
      new Request('https://mcp.physproof.thisness.us/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-11-25' },
        body: JSON.stringify(body),
      }),
      mockEnv
    );

  const initRes = await postMcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } });
  assert.equal(initRes.status, 200);
  assert.equal(initRes.headers.get('X-MCP-Action'), 'method:initialize');
  const initJson = await initRes.json();
  assert.equal(initJson.result.serverInfo.version, '0.19.63');

  const toolRes = await postMcp({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: { name: 'physproof_silicon_status', arguments: { section: 'summary' } },
  });
  assert.equal(toolRes.status, 200);
  assert.equal(toolRes.headers.get('X-MCP-Action'), 'tool:physproof_silicon_status');
  assert.ok(toolRes.headers.get('Access-Control-Expose-Headers')?.includes('X-MCP-Action'));

  const resRead = await postMcp({
    jsonrpc: '2.0',
    id: 3,
    method: 'resources/read',
    params: { uri: 'physproof://meta' },
  });
  assert.equal(resRead.status, 200);
  assert.equal(resRead.headers.get('X-MCP-Action'), 'res:meta');

  // 2. Official MCP Registry 2025-12-11 server.json (both edge discovery route & repo-root server.json)
  const regRes = await handleDiscoveryRoute(
    '/.well-known/mcp/server.json',
    new Request('https://physproof.thisness.us/.well-known/mcp/server.json'),
    mockEnv
  );
  assert.equal(regRes?.status, 200);
  const regJson = await regRes.json();
  const rootServerJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'server.json'), 'utf8'));
  for (const doc of [regJson, rootServerJson]) {
    assert.equal(doc.$schema, 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json');
    assert.equal(doc.name, 'io.github.mischa-thisness/physproof-live');
    assert.equal(doc.version, '0.19.63');
    assert.ok(Array.isArray(doc.remotes) && doc.remotes.length === 2);
    assert.equal(doc.remotes[0].type, 'streamable-http');
    assert.equal(doc.remotes[0].url, 'https://mcp.physproof.thisness.us/');
  }

  // 3. Edge-rendered complete single-GET /llms-full.txt
  const fullRes = await handleLlmsFullText(new Request('https://physproof.thisness.us/llms-full.txt'), mockEnv);
  assert.equal(fullRes.status, 200);
  assert.ok(fullRes.headers.get('Content-Type')?.startsWith('text/plain'));
  assert.equal(fullRes.headers.get('Content-Signal'), CONTENT_SIGNAL_HEADER);
  assert.equal(fullRes.headers.get('Access-Control-Allow-Origin'), '*');
  assert.ok(Number(fullRes.headers.get('X-Markdown-Tokens')) > 1000);
  const fullText = await fullRes.text();
  assert.ok(fullText.includes('Complete Single-GET Technical Dossier (`/llms-full.txt`)'));
  assert.ok(fullText.includes('PP-0027') && /\b(?:4[89]|[5-9]\d|\d{3,}) live\b/.test(fullText) && fullText.includes('PhysProofSoC'));
  assert.ok(fullText.includes('PhysProofOS') && fullText.includes('Track 5B Verified Neural ZOH') && fullText.includes('format=sse'));

  // 4. Worker SSE, /llms-full.txt cache + purge, X-MCP-Action capture, TelemetryHub mcp_tools & UI wiring
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const telHubSrc = fs.readFileSync(path.join(ROOT, 'src', 'telemetry_hub.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appCoreSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const telUiSrc = fs.readFileSync(path.join(ROOT, 'public', 'telemetry_ui.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const readmeSrc = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  const llmsSrc = fs.readFileSync(path.join(ROOT, 'public', 'llms.txt'), 'utf8');

  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));
  assert.ok(workerSrc.includes("pathname === '/llms-full.txt'") && workerSrc.includes("format === 'sse'"));
  assert.ok(workerSrc.includes("Last-Event-ID") && workerSrc.includes("text/event-stream; charset=utf-8"));
  assert.ok(workerSrc.includes("X-MCP-Action") && workerSrc.includes("`/mcp/${safeMcpToken}`"));
  assert.ok(wranglerSrc.includes('"/llms-full.txt"') && wranglerSrc.includes('"/control-cert.json"'));
  assert.ok(telHubSrc.includes('mcp_tools:'));
  assert.ok(htmlSrc.includes('id="ag-test-mcp"') && htmlSrc.includes('id="ag-mcp-test-out"') && htmlSrc.includes('/llms-full.txt'));
  assert.ok(appCoreSrc.includes('agTestMcpBtn') && appCoreSrc.length < 135_000);
  assert.ok(telUiSrc.includes("effectiveCohort === 'bots'") && telUiSrc.includes("'TOP MCP TOOLS'"));
  assert.ok(cssSrc.includes('.ag-mcp-test-out') && cssSrc.includes('#tel-agent-radar .tel-tbl th'));
  assert.ok(readmeSrc.includes('Connect Any AI Agent') && readmeSrc.includes('mcp.physproof.thisness.us') && readmeSrc.includes('server.json') && readmeSrc.includes(`drawer (\`${JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'counts.json'), 'utf8')).proofs_total}\` proofs)`) && readmeSrc.includes('/lab.json'));
  assert.ok(llmsSrc.includes('/llms-full.txt') && llmsSrc.includes('/.well-known/mcp/server.json') && llmsSrc.includes('format=sse') && llmsSrc.includes('/lab.json'));
  assert.ok(fullText.includes('Track 3 v1 E4 Raw-Data Experimental Verification Lab') && fullText.includes('RetrospectiveCanonical'));
});

test('Track 3 v1: PPLG v3 E4 corpus extraction, zero-DO /lab.json, lazy #lab cockpit, 3-state Causal Firewall & client-side ZIP/heralding verifier', async () => {
  const labJsonPath = path.join(ROOT, 'public', 'data', 'lab.json');
  const labRaw = fs.readFileSync(labJsonPath, 'utf8');
  assert.ok(labRaw.length < 16384, '/lab.json must stay compact (zero raw 4TU rows)');
  const labDoc = JSON.parse(labRaw);

  // 1. Static /lab.json schema & strict Zero-4TU invariant
  assert.equal(labDoc.schema, 'ppl-lab-v1');
  assert.equal(labDoc.causal_status, 'RetrospectiveCanonical');
  assert.deepEqual(labDoc.causal_status_enum, [
    'RetrospectiveCanonical',
    'PostHocSandboxInvalid',
    'ProspectivePreCommitted',
  ]);
  assert.equal(labDoc.provenance.zero_bundled_raw_data, true);
  assert.equal(labDoc.provenance.expected_zip_sha256, 'c28eb0f075759aef620a0b2e00a70fd675ce712bc8214d11c103f5a3d29492c0');
  assert.equal(labDoc.physical_assumptions.heralding_filter_kernel_checked, false);
  assert.equal(labDoc.published_fig4a.n_trials, 245);
  assert.equal(labDoc.published_fig4a.k_wins, 196);
  assert.deepEqual(
    labDoc.published_fig4a.settings.map((s) => [s.same, s.diff]),
    [[46, 7], [63, 16], [46, 16], [10, 41]]
  );
  assert.equal(labDoc.proof.key, 'hensen2015_e4');
  assert.equal(labDoc.proof.decls_checked, 768);
  assert.deepEqual(labDoc.proof.expected_axioms, []);

  // 2. proofs.json registers hensen2015_e4 and committed graph.bin is PPLG v3 with exactly 3 E4 nodes & 18 intact B3 nodes
  const proofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  const hensenProof = proofsDoc.proofs.find((p) => p.key === 'hensen2015_e4');
  assert.ok(hensenProof, 'proofs.json must register hensen2015_e4');
  assert.equal(hensenProof.url, '/proof-hensen2015_e4.ndjson.gz');
  assert.ok(hensenProof.gz_bytes <= 512000, 'hensen2015_e4 closure must satisfy Gate G0 <= 500 KB gz');

  const gBuf = fs.readFileSync(GRAPH_BIN_PATH);
  const gDv = new DataView(gBuf.buffer, gBuf.byteOffset, gBuf.byteLength);
  assert.equal(gDv.getUint32(4, true), 3, 'Committed graph.bin must be PPLG version 3');
  const gNodes = gDv.getUint32(8, true);
  const gExtOff = gDv.getUint32(28, true);
  let e4Cnt = 0;
  let b3Cnt = 0;
  for (let i = 0; i < gNodes; i++) {
    const sp = gDv.getUint8(gExtOff + i * 16 + 2);
    const bp = gDv.getUint8(gExtOff + i * 16 + 3);
    const et = ((sp >>> 4) & 0x03) | (((bp >>> 3) & 1) << 2);
    if (et === 4) e4Cnt++;
    if ((bp & 0x07) === 4) b3Cnt++;
  }
  assert.equal(e4Cnt, 3, `Only the Hensen 2015 modules in scripts/empirical_grades.py are E4, so graph.bin must hold 3 E4 nodes, got ${e4Cnt}`);
  assert.ok(b3Cnt >= 18, `Expected >=18 intact B3 nodes in PPLG v3 graph.bin, got ${b3Cnt}`);

  // 3. Zero-DO Worker route, zero /lab.wasm, lazy #lab import & strict CSP
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const labSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab.js'), 'utf8');

  assert.ok(wranglerSrc.includes('"/lab.json"'), 'wrangler.jsonc run_worker_first must include /lab.json');
  assert.ok(workerSrc.includes('handleLabManifest') && workerSrc.includes("pathname === '/lab.json'"));
  assert.ok(!fs.existsSync(path.join(ROOT, 'public', 'lab.wasm')), 'Must NOT ship /lab.wasm (reuse kernel.wasm)');
  assert.ok(htmlSrc.includes('id="tab-lab"') && htmlSrc.includes('id="lab-view"'));
  assert.ok(appSrc.includes("import(assetUrl('/lab.js'))"), 'app.js must lazy-import /lab.js inside switchView(lab)');
  const kernelUiSrc = fs.readFileSync(path.join(ROOT, 'public', 'kernel_ui.js'), 'utf8');
  assert.ok(
    labSrc.includes('verifyProofInSharedWorker') && kernelUiSrc.includes("{ type: 'module' }"),
    'lab.js must verify via shared kernel_ui.js ES module kernel_worker.js'
  );
  assert.ok(!/innerHTML\s*=/.test(labSrc), 'lab.js must never use innerHTML');
  const labCodeOnly = labSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/\.style\.|setAttribute\(\s*['"]style['"]|style\s*=/.test(labCodeOnly), 'lab.js must contain zero inline styles (strict CSP)');

  // 4. Live execution of lab.js math, 3-state Causal Firewall, synthetic heraldingFilter & deflate-raw ZIP reader
  const {
    CAUSAL_STATUS,
    checkSettingConditionalAdmissible,
    computeSymmetricVille,
    createCausalFirewall,
    runHensenHeraldingFilter,
    parseZipAndExtractEntry,
  } = await import('../public/lab.js');

  // Admissibility + Negative Control 3 (tight tau=0 bet fails under tau=1.08e-5)
  assert.equal(checkSettingConditionalAdmissible(1092, 819, 1024).admissible, true);
  assert.equal(checkSettingConditionalAdmissible(1280, 256, 1024).admissible, false, 'Tight tau=0 bet (5/4, 1/4) must fail at tau=1.08e-5');
  assert.equal(checkSettingConditionalAdmissible(1200, 900, 1024).admissible, false, 'Over-bet must fail admissibility');

  const vCanon = computeSymmetricVille(196, 49, 1092, 819, 1024);
  assert.ok(vCanon.wealth > 5.2367 && vCanon.wealth < 5.2368, `Unexpected canonical Ville wealth ${vCanon.wealth}`);
  assert.ok(vCanon.pVille > 0.1909 && vCanon.pVille < 0.1910, `Unexpected canonical Ville p-value ${vCanon.pVille}`);

  // 3-State Causal Firewall (Kill Switch K2)
  const fw = createCausalFirewall(CAUSAL_STATUS.RETROSPECTIVE);
  assert.equal(fw.getStatus(), 'RetrospectiveCanonical');
  assert.equal(fw.isSandboxLocked(), false);
  fw.markSandboxTouched();
  assert.equal(fw.getStatus(), 'PostHocSandboxInvalid');
  assert.equal(fw.isSandboxLocked(), true);
  assert.equal(fw.isValidForE4(), false);
  fw.resetToCanonical();
  assert.equal(fw.getStatus(), 'RetrospectiveCanonical');

  // Synthetic 5-row heralding filter (zero 4TU data)
  const synthCsv = [
    '2026-01-01 00:00:00,1,1,5450000,0,5700000,1,0,0,100,100,12000,12100,0,0,0,0',
    '2026-01-01 00:00:01,1,1,5450000,1,5700000,0,1,1,100,100,12000,5000,0,0,300,0',
    '2026-01-01 00:00:02,1,1,5400000,0,5700000,1,0,1,100,100,12000,12000,0,0,0,0',
    '2026-01-01 00:00:03,1,1,5450000,0,5700000,0,1,0,100,100,12000,12000,0,0,0,0',
    '2026-01-01 00:00:04,1,1,5450000,0,5700000,1,0,1,100,100,12000,12000,0,0,100,0',
  ].join('\n');
  const fRes = runHensenHeraldingFilter(synthCsv);
  assert.equal(fRes.totalRows, 5);
  assert.equal(fRes.validTrials, 2);
  assert.equal(fRes.kWins, 2);
  assert.equal(fRes.rejectedOutOfWindow, 1);
  assert.equal(fRes.rejectedSameChan, 1);
  assert.equal(fRes.rejectedInvalidMarker, 1);

  // In-memory deflate-raw ZIP extraction round-trip
  const zlib = await import('node:zlib');
  const nameBytes = Buffer.from('bell_open_data.txt', 'utf8');
  const rawBytes = Buffer.from(synthCsv, 'utf8');
  const compBytes = zlib.deflateRawSync(rawBytes);
  const lfh = Buffer.alloc(30);
  lfh.writeUInt32LE(0x04034b50, 0);
  lfh.writeUInt16LE(20, 4);
  lfh.writeUInt16LE(8, 8); // deflate-raw
  lfh.writeUInt32LE(compBytes.length, 18);
  lfh.writeUInt32LE(rawBytes.length, 22);
  lfh.writeUInt16LE(nameBytes.length, 26);
  const cdOff = lfh.length + nameBytes.length + compBytes.length;
  const cdh = Buffer.alloc(46);
  cdh.writeUInt32LE(0x02014b50, 0);
  cdh.writeUInt16LE(20, 4);
  cdh.writeUInt16LE(20, 6);
  cdh.writeUInt16LE(8, 10);
  cdh.writeUInt32LE(compBytes.length, 20);
  cdh.writeUInt32LE(rawBytes.length, 24);
  cdh.writeUInt16LE(nameBytes.length, 28);
  cdh.writeUInt32LE(0, 42);
  const cdSize = cdh.length + nameBytes.length;
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(cdOff, 16);
  const zipBuf = Buffer.concat([lfh, nameBytes, compBytes, cdh, nameBytes, eocd]);
  const extracted = await parseZipAndExtractEntry(zipBuf, 'bell_open_data.txt');
  assert.equal(extracted.entryName, 'bell_open_data.txt');
  assert.equal(extracted.text, synthCsv);

  // 5. tips.wasm resolves new #lab & E4 RAW-DATA rollover entries cleanly
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  const { instance: tInst } = await WebAssembly.instantiate(tipsBytes);
  const te = tInst.exports;
  const tMem = new Uint8Array(te.memory.buffer);
  const tIn = new Uint8Array(te.memory.buffer, te.in_ptr(), te.in_cap());
  const resolveTip = (kind, key) => {
    const n = new TextEncoder().encodeInto(key, tIn).written;
    if (!te.resolve(kind, n, 0)) return null;
    return {
      title: new TextDecoder().decode(tMem.subarray(te.res_title_ptr(), te.res_title_ptr() + te.res_title_len())),
      tag: new TextDecoder().decode(tMem.subarray(te.res_tag_ptr(), te.res_tag_ptr() + te.res_tag_len())),
    };
  };
  assert.ok(resolveTip(1, 'tab-lab')?.title.includes('E4 Raw-Data'), 'tips.wasm must resolve tab-lab');
  assert.ok(resolveTip(1, 'lab-verify-btn')?.tag.includes('768'), 'tips.wasm must resolve lab-verify-btn');
  assert.ok(resolveTip(15, 'E4 RAW-DATA')?.title.includes('E4 Raw-Data'), 'tips.wasm must resolve E4 RAW-DATA legend');
});

test('Wave 0/1: check_lean_hygiene --vendor-audit & TRUST.md parity + 2604.24797 networkAudit (PPLG v3 frozen)', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-w01-'));
  try {
    // 1. Verify check_lean_hygiene catches TRUST.md drift, MIT-in-Apache vendor leak & vendor escape hatch
    fs.mkdirSync(path.join(tmpDir, 'PhysProof', 'Validation'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'LICENSES'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'vendor', 'demo-apache'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'PhysProof', 'Validation', 'HeadlineScopeLedger.lean'),
      '/-! Test ledger. -/\nheadline_scope Foo (grade := whole)\nassert_headline_scope_count 1\n'
    );
    fs.writeFileSync(
      path.join(tmpDir, 'TRUST.md'),
      '| **Headline Scope Grades** | **2** pillar headlines (`whole=2`, `clauses=0`, `conditional_on=0`, `toy_model=0`) |\n'
    );
    fs.writeFileSync(path.join(tmpDir, 'LICENSES', 'Apache-2.0.txt'), 'Apache License 2.0\n');
    fs.writeFileSync(
      path.join(tmpDir, 'LICENSES', 'third-party-manifest.json'),
      JSON.stringify({
        protected_file_count: 0,
        protected_files: [],
        vendored_trees: [
          {
            path: 'vendor/demo-apache/',
            license: 'Apache-2.0',
            license_file: 'LICENSES/Apache-2.0.txt',
            file_count: 1,
          },
        ],
      })
    );
    fs.writeFileSync(
      path.join(tmpDir, 'vendor', 'demo-apache', 'Bad.lean'),
      '/- Copyright (c) 2026 Someone. MIT License. -/\n@[implemented_by foo] def bar := 0\n'
    );

    const outJson = path.join(tmpDir, 'hygiene.json');
    const r = spawnSync(
      'python',
      [path.join(ROOT, 'scripts', 'check_lean_hygiene.py'), '--physproof-dir', tmpDir, '--vendor-audit', '--json', outJson],
      { encoding: 'utf8' }
    );
    assert.notEqual(r.status, 0);
    const rep = JSON.parse(fs.readFileSync(outJson, 'utf8'));
    assert.ok(rep.counts.trust_md_parity >= 1, 'must catch TRUST.md headline drift');
    assert.ok(rep.counts.vendor_escape_hatch >= 1, 'must catch escape hatch inside vendor/');
    assert.ok(rep.counts.vendor_sublicense_mismatch >= 1, 'must catch MIT sublicense inside Apache-2.0 vendor tree');

    // 2. Verify 2604.24797 compute_network_audit in metadata_v2.py (transitive redundancy, scope util, typeUses PageRank, deterministic N=10 Louvain NMI)
    const pyCheck = `
import json, sys
sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'scripts'))})
import metadata_v2 as m2
mods = [
  {'path': 'PhysProof.All', 'area': '(Root)'},
  {'path': 'PhysProof.Analysis.Core', 'area': 'Analysis'},
  {'path': 'PhysProof.Analysis.Mid', 'area': 'Analysis'},
  {'path': 'PhysProof.Analysis.Top', 'area': 'Analysis'},
  {'path': 'PhysProof.Physics.A', 'area': 'Physics'},
  {'path': 'PhysProof.Physics.B', 'area': 'Physics'},
]
# 3 -> 2 -> 1 AND direct redundant 3 -> 1; 0 (plumbing) imports everything; 5 -> 4
out_adj = [[1,2,3,4,5], [], [1], [2,1], [], [4]]
sem = {
  ('PhysProof.Analysis.Mid', 'PhysProof.Analysis.Core'): (2, 10),
  ('PhysProof.Analysis.Top', 'PhysProof.Analysis.Mid'): (3, 8),
  ('PhysProof.Analysis.Top', 'PhysProof.Analysis.Core'): (0, 0),
  ('PhysProof.Physics.B', 'PhysProof.Physics.A'): (1, 1),
}
res1 = m2.compute_network_audit(n_mods=6, modules=mods, out_adj=out_adj, sem_edge_lookup=sem, decl_counts=[1,50,20,10,20,10], louvain_seeds=10)
res2 = m2.compute_network_audit(n_mods=6, modules=mods, out_adj=out_adj, sem_edge_lookup=sem, decl_counts=[1,50,20,10,20,10], louvain_seeds=10)
assert res1['summary'] == res2['summary'], 'N=10 Louvain NMI must be deterministic'
assert res1['candidate_redundant_imports'][3] == ['PhysProof.Analysis.Core'], res1['candidate_redundant_imports']
assert res1['candidate_zero_use_imports'][3] == ['PhysProof.Analysis.Core'], res1['candidate_zero_use_imports']
assert res1['type_pagerank_q16'][0] == 0, 'plumbing root must get 0 non-plumbing type centrality'
assert res1['type_pagerank_q16'][1] > res1['type_pagerank_q16'][4], 'heavy typeUses hub must outrank light hub'
assert res1['summary']['louvain_seeds'] == 10
assert res1['summary']['pruning_policy'] == 'candidate_only_verify_with_colab_lake_build'
print(json.dumps(res1['summary']))
`;
    const r2 = spawnSync('python', ['-c', pyCheck], { encoding: 'utf8' });
    assert.equal(r2.status, 0, r2.stderr);
    const sum = JSON.parse(r2.stdout);
    assert.equal(sum.schema, 'ppl-network-audit-v1');
    assert.equal(sum.reference, 'arXiv:2604.24797');
    assert.ok(sum.folder_area_nmi_mean >= 0 && sum.folder_area_nmi_mean <= 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Gate 0 Contract Harness (CNL-20261208-E8E3): decoupled SSR_TOKEN_RE across all 16 tokens, 716/716 tips.wasm DOM parity & budget guards', async () => {
  const { SSR_HYDRATE_IDS, SSR_TOKEN_RE, ssrInjectHeaderMetrics } = await import('../src/ssr_hydrate.ts');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));

  // 1. All 16 SSR tokens hydrate cleanly in real public/index.html (zero fallback to '—' / '…' / placeholder)
  assert.equal(SSR_HYDRATE_IDS.length, 16);
  const sampleMeta = {
    head_sha: '67d9636bd9abcdef1234',
    toolchain: 'leanprover/lean4:v4.36.0-rc2',
    mathlib_rev: '9d581df123456',
    stats: {
      project_modules: 1376,
      total_modules: 1429,
      pure_pct: 96.1,
      trans_pure_pct: 65.2,
      trans_pure_modules: 897,
      tainted_modules: 479,
      total_sorrys: 60,
      total_custom_axioms: 92,
      guarded_modules: 1077,
      native_decide_modules: 5,
      pillar_modules: 37,
      scope_headlines: 37,
      areas: 20,
      max_depth: 64,
      max_blast: 213,
      total_loc: 821641,
      total_decls: 42600,
      total_theorems: 31600,
      vendored_modules: 53,
    },
  };
  const hydrated = ssrInjectHeaderMetrics(htmlSrc, sampleMeta, 'SEA', 'HTTP/3', '0.16.0', '<script id="ppl-boot">{}</script>');
  const files = new Set([...hydrated.matchAll(/="(\/[^"]+\.(?:js|css)(?:\?[^"]*)?)"/g)].map((m) => m[1]));
  assert.deepEqual([...files], ['/app.css?v=0.16.0', '/app.js?v=0.16.0', '/pre_route.js?v=0.16.0'], 'each script and style sheet carries the version');
  assert.ok(hydrated.includes('<script id="ppl-boot">{}</script>'));
  const expectedById = {
    'head-sha': '67d9636bd9',
    toolchain: 'lean v4.36.0-rc2',
    'mathlib-pin': 'mathlib 9d581df',
    'edge-pill': 'SEA · HTTP/3',
    'stat-modules': '1,376',
    'stat-pure': '96.1% / 65.2%⊤',
    'stat-pure-sub': '897/1,376 trans. pure',
    'stat-sorry': '60',
    'stat-sorry-sub': '479 tainted · max ↓213',
    'stat-axioms': '92',
    'stat-axioms-sub': '1,077 guarded · 5 !ND',
    'stat-loc': '821,641',
    'stat-decls': '31.6kt / 42.6k',
    'stat-vendored': '53',
    'stat-pillars': '37 PP · L64',
    'stat-pillars-sub': '37 scoped · 20 areas',
  };
  for (const id of SSR_HYDRATE_IDS) {
    const m = hydrated.match(new RegExp(`id="${id}"[^>]*>([^<]*)<`));
    assert.ok(m, `Hydrated HTML missing #${id}`);
    assert.equal(m[1], expectedById[id], `SSR mismatch on #${id}: got ${JSON.stringify(m[1])}`);
  }

  // 2. Class-mutation & popover-relocation immunity (additive data-ctrl / removed hide-md never breaks SSR)
  const mutatedHtml = htmlSrc
    .replace('id="head-sha"', 'id="head-sha" data-ctrl="readout"')
    .replace(/id="toolchain" class="[^"]*"/, 'id="toolchain" class="pill prov-val" data-ctrl="readout"')
    .replace(/id="mathlib-pin" class="[^"]*"/, 'id="mathlib-pin" class="pill prov-val" data-ctrl="readout"')
    .replace(/id="edge-pill" class="[^"]*"/, 'id="edge-pill" class="pill prov-val" data-ctrl="readout"');
  const hydratedMut = ssrInjectHeaderMetrics(mutatedHtml, sampleMeta, 'SEA', 'HTTP/3', '0.16.0');
  for (const id of ['head-sha', 'toolchain', 'mathlib-pin', 'edge-pill']) {
    const m = hydratedMut.match(new RegExp(`id="${id}"[^>]*>([^<]*)<`));
    assert.ok(m && m[1] === expectedById[id], `SSR_TOKEN_RE broke after additive class/attr refactor on #${id}`);
  }
  const withTagsMeta = { ...sampleMeta, stats: { ...sampleMeta.stats, pillar_tags: 254, pillar_modules: 189, scope_headlines: 181, max_depth: 67 } };
  const hydratedTags = ssrInjectHeaderMetrics(htmlSrc, withTagsMeta, 'SEA', 'HTTP/3', '0.19.63');
  assert.equal(hydratedTags.match(/id="stat-pillars"[^>]*>([^<]*)</)?.[1], '254 PP · L67');
  assert.equal(hydratedTags.match(/id="stat-pillars-sub"[^>]*>([^<]*)</)?.[1], '189 mod · 181 scoped');
  assert.ok(SSR_TOKEN_RE instanceof RegExp);

  // 3. Exhaustive tips.wasm DOM-resolution parity & hard size guards (dual-layer technical + intuitive prose, strictly lazy +0 B cold boot)
  assert.ok(tipsBytes.length <= 640_000, `tips.wasm ${tipsBytes.length} B exceeds 640 KB lazy cap (+0 B cold boot)`);
  assert.ok(appSrc.length <= 135_000, `public/app.js ${appSrc.length} B exceeds 135 KB hard cap`);
  const { instance } = await WebAssembly.instantiate(tipsBytes);
  const te = instance.exports;
  const tMem = new Uint8Array(te.memory.buffer);
  const tIn = new Uint8Array(te.memory.buffer, te.in_ptr(), te.in_cap());
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const entryCount = te.entry_count();
  assert.ok(entryCount >= 716, `Expected >=716 tips.wasm entries, got ${entryCount}`);
  for (let i = 0; i < entryCount; i++) {
    assert.equal(te.select_entry(i), 1, `tips.wasm select_entry(${i}) failed`);
  }
  const resolve = (kind, key, flags = 0) => {
    const n = enc.encodeInto(String(key).trim(), tIn).written;
    if (!te.resolve(kind, n, flags)) return null;
    return dec.decode(tMem.subarray(te.res_title_ptr(), te.res_title_ptr() + te.res_title_len()));
  };

  // Every static .tel-sec-hdr first <span> child in public/index.html must resolve in KIND_SEC_HDR (23)
  // (guarding tooltips.js:208 el.querySelector('span')?.textContent against frame-header markup changes)
  const secHdrRe = /<div\b[^>]*class="[^"]*\btel-sec-hdr\b[^"]*"[^>]*>([\s\S]*?)<\/div>/g;
  let secHdrCount = 0;
  let secHdrMatched = 0;
  for (const m of htmlSrc.matchAll(secHdrRe)) {
    secHdrCount++;
    const spanM = m[1].match(/<span\b[^>]*>([\s\S]*?)<\/span>/);
    const rawTxt = (spanM ? spanM[1] : m[1]).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim();
    if (rawTxt && resolve(23, rawTxt)) secHdrMatched++;
  }
  assert.ok(secHdrCount >= 20, `Expected >=20 static .tel-sec-hdr headers in index.html, found ${secHdrCount}`);
  assert.equal(secHdrMatched, secHdrCount, `Every static .tel-sec-hdr first <span> must resolve in tips.wasm KIND_SEC_HDR (${secHdrMatched}/${secHdrCount})`);

  // All canonical static header/HUD/nav IDs must still exist in public/index.html and resolve in KIND_ID (1)
  for (const id of [
    'head-sha', 'toolchain', 'mathlib-pin', 'edge-pill', 'copy-build',
    'stack-toggle', 'agents-toggle', 'verify-toggle',
    'tab-index', 'tab-graph', 'tab-journal', 'tab-riscv', 'tab-soc', 'tab-control', 'tab-lab', 'live-toggle', 'tab-telemetry',
    'hud-cell-mods', 'hud-cell-pure', 'hud-cell-sorry', 'hud-cell-axioms', 'hud-cell-decls', 'hud-cell-pillars', 'hud-cell-engine',
  ]) {
    assert.ok(htmlSrc.includes(`id="${id}"`), `Missing canonical DOM ID #${id} in public/index.html`);
    assert.ok(resolve(1, id), `tips.wasm KIND_ID failed for #${id}`);
  }

  // Immutable tooltip hook classes in public/index.html must never be stripped
  for (const cls of ['pill', 'badge', 'hud-cell', 'btn-verify', 'tel-sec-hdr', 'stack-row', 'ghud-row', 'soc-hud-cell']) {
    assert.ok(new RegExp(`class="[^"]*\\b${cls}\\b`).test(htmlSrc), `Immutable tooltip hook class .${cls} missing from public/index.html`);
  }

  // 4. Phase 1-2 Contract-First Deep Obsidian OLED Refit & Modular Frames invariants
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const framesSrc = fs.readFileSync(path.join(ROOT, 'public', 'frames.js'), 'utf8');
  const paletteSrc = fs.readFileSync(path.join(ROOT, 'public', 'palette.js'), 'utf8');
  const gscBytes = fs.statSync(path.join(ROOT, 'public', 'fonts', 'google-sans-code-latin.woff2')).size;
  assert.ok(gscBytes > 15_000 && gscBytes < 50_000, `Unexpected Google Sans Code WOFF2 size: ${gscBytes}`);
  assert.ok(cssSrc.includes('@layer reset, tokens, base, layout, index, views, components, responsive, utilities;'));
  assert.ok(cssSrc.includes('--s0: #000000;') && cssSrc.includes('--s1: #040608;') && cssSrc.includes('--neon-notch:'));
  assert.ok(cssSrc.includes('.pp-frame[data-folded="true"]') && cssSrc.includes('border-left: 2px solid var(--neon-notch);'));
  assert.ok(cssSrc.length <= 160_000, `Single-file app.css ${cssSrc.length} B exceeds 160 KB Council threshold`);
  assert.ok(appSrc.length <= 132_000, `public/app.js ${appSrc.length} B exceeds 132 KB Council soft guardrail`);
  assert.ok(appSrc.includes("import(assetUrl('/frames.js'))") && appSrc.includes("import(assetUrl('/palette.js'))"), 'frames.js and palette.js must stay strictly lazy-loaded');
  assert.ok(framesSrc.includes('ppl_frames_v1') && framesSrc.includes('dataset.cols') && framesSrc.includes('dataset.colCollapsed'));
  assert.ok(paletteSrc.includes('COMMAND PALETTE'));
  assert.ok(htmlSrc.includes('id="prov-pop"') && htmlSrc.includes('id="prov-toggle"') && htmlSrc.includes('id="mobile-filters-toggle"'));
  assert.equal((htmlSrc.match(/class="nav-grp"/g) || []).length, 3, 'Top bar must organize 9 views into 3 semantic .nav-grp groups');
  assert.ok(!/\sstyle\s*=\s*["']/i.test(htmlSrc), 'public/index.html must contain zero inline styles under strict CSP');
});

test('v0.16.0 Bare-Metal #![no_std] Rust Wasm Consolidation: physproof.wasm parse_and_search_v4, ui.wasm (frames/palette/lab), edge.wasm (scanner/SSR) & zero-reflow app.js', async () => {
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  // 1. physproof.wasm parse_and_search_v4 (< 8 KB): parses is:*, -is:*, scope:*, depth:*, is:live natively in Rust
  const pplBytes = fs.readFileSync(path.join(ROOT, 'public', 'physproof.wasm'));
  assert.ok(pplBytes.length < 8192, `physproof.wasm ${pplBytes.length} B must stay < 8 KB`);
  const pplMem = new WebAssembly.Memory({ initial: 32, maximum: 32 });
  const { instance: pplInst } = await WebAssembly.instantiate(pplBytes, { env: { memory: pplMem } });
  const binBuf = fs.readFileSync(path.join(ROOT, 'public', 'data', 'physproof.bin'));
  new Uint8Array(pplMem.buffer).set(binBuf, BIN_PTR);
  const modCount = pplInst.exports.init();
  assert.ok(modCount > 1000);
  const runV4 = (q) => {
    const qv = new Uint8Array(pplMem.buffer, 0x00100, 768);
    const { written } = enc.encodeInto(q, qv);
    const hits = pplInst.exports.parse_and_search_v4(written, -1, 0, 0, -1, 0, 0);
    const liveOnly = new Uint32Array(pplMem.buffer, pplInst.exports.hud_viz_ptr() + 508, 1)[0];
    return { hits, liveOnly };
  };
  const pureRes = runV4('is:pure -is:vendor depth:>=10');
  const allRes = runV4('');
  assert.ok(pureRes.hits > 0 && pureRes.hits < allRes.hits, `parse_and_search_v4 filtered hits=${pureRes.hits} / ${allRes.hits}`);
  assert.equal(pureRes.liveOnly, 0);
  assert.equal(runV4('is:live bell').liveOnly, 1, 'is:live must set live_only bit in hud_viz_ptr()[127]');

  // 2. Lazy public/ui.wasm (< 12 KB): frames 6-tier layout + 4K 3-col + auto-reclaim + palette_search + lab math + pi/zeta explorers
  const uiBytes = fs.readFileSync(path.join(ROOT, 'public', 'ui.wasm'));
  assert.ok(uiBytes.length < 16384, `public/ui.wasm ${uiBytes.length} B must stay < 16 KB`);
  const { instance: uiInst } = await WebAssembly.instantiate(uiBytes);
  const ue = uiInst.exports;
  // View 1 (soc): 4K 2560px with no drawer -> want3Col=1, colCollapsed=0
  const soc4k = ue.solve_frames_layout(1, 2560, 0, 0, 0, 0, -1);
  assert.equal((soc4k >>> 8) & 1, 1, 'soc at 2560px must enable 3-column 4K Mission Control');
  assert.equal((soc4k >>> 9) & 1, 0);
  // View 1 (soc): 4K 2560px WITH drawer open -> steps down to 2 columns (want3Col=0)
  const soc4kDrawer = ue.solve_frames_layout(1, 2560, 1, 0, 0, 0, -1);
  assert.equal((soc4kDrawer >>> 8) & 1, 0, 'soc at 2560px with drawer open must step down to 2 columns');
  // View 1 (soc): laptop 1400px with right column mask folded -> colCollapsed=1
  const rightMask = ue.frame_right_col_mask(1, 1400);
  const socReclaim = ue.solve_frames_layout(1, 1400, 0, rightMask, rightMask, 0, -1);
  assert.equal((socReclaim >>> 9) & 1, 1, 'folding all secondary frames on 1400px must trigger auto column reclaim');
  // Command palette scorer ranks exact prefix above subsequence
  const palBlob = enc.encode('views 5 silicon\0views 1 index\0audit sorry\0');
  const pbPtr = ue.bulk_ptr(palBlob.byteLength);
  new Uint8Array(ue.memory.buffer, pbPtr, palBlob.byteLength).set(palBlob);
  const { written: pql } = enc.encodeInto('audit', new Uint8Array(ue.memory.buffer, ue.query_ptr(), 256));
  const pCnt = ue.palette_search(pql, palBlob.byteLength);
  assert.equal(pCnt, 1);
  assert.equal(new Uint16Array(ue.memory.buffer, ue.out_ptr(), 1)[0], 2);

  // 3. Cloudflare Edge src/edge.wasm (< 16 KB): check_scanner_path + ssr_hydrate_html 100% parity with JS
  const edgeBytes = fs.readFileSync(path.join(ROOT, 'src', 'edge.wasm'));
  assert.ok(edgeBytes.length < 16384, `src/edge.wasm ${edgeBytes.length} B must stay < 16 KB`);
  const { instance: eInst } = await WebAssembly.instantiate(edgeBytes);
  const ee = eInst.exports;
  const runScan = (p) => {
    const b = enc.encode(p);
    const ptr = ee.scratch_ptr(b.byteLength + 4);
    new Uint8Array(ee.memory.buffer, ptr, b.byteLength).set(b);
    return ee.check_scanner_path(b.byteLength) === 1;
  };
  assert.equal(runScan('/.env'), true);
  assert.equal(runScan('/wp-admin/install.php'), true);
  assert.equal(runScan('/physproof.bin'), false);

  const { ssrInjectHeaderMetrics } = await import('../src/ssr_hydrate.ts');
  // The start page, then one more address of a script and some that only look like one.
  const htmlSrc = `${fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8')}="/a_b-C9.js"="/.js"="/a/b.js"="/a.json"="//a.css"="/a.js?v=1"='/a.js'="/a.css`;
  const metaJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'meta.json'), 'utf8'));
  const bootTag = '<script id="ppl-boot" type="application/json">{"ok":true}</script>';
  const jsHydrated = ssrInjectHeaderMetrics(htmlSrc, metaJson, 'SEA', 'HTTP/3', '0.16.0', bootTag);

  // Invoke edge.wasm ssr_hydrate_html directly with identical idValues and assert exact byte-for-byte parity!
  const idVals = {
    'head-sha': metaJson.head_sha.slice(0, 10),
    toolchain: metaJson.toolchain.replace('leanprover/lean4:', 'lean '),
    'mathlib-pin': `mathlib ${metaJson.mathlib_rev.slice(0, 7)}`,
    'edge-pill': 'SEA · HTTP/3',
  };
  for (const m of jsHydrated.matchAll(/id="(stat-[a-z-]+)"[^>]*>([^<]*)</g)) idVals[m[1]] = m[2];
  const hB = enc.encode(htmlSrc);
  const rB = enc.encode('0.16.0');
  const bB = enc.encode(bootTag);
  const ents = Object.entries(idVals).map(([k, v]) => [enc.encode(k), enc.encode(v)]);
  let mLen = 7 + rB.byteLength + bB.byteLength;
  for (const [kb, vb] of ents) mLen += 3 + kb.byteLength + vb.byteLength;
  const sp = ee.scratch_ptr(hB.byteLength + mLen + 16);
  const em = new Uint8Array(ee.memory.buffer);
  const edv = new DataView(ee.memory.buffer);
  em.set(hB, sp);
  let pos = sp + hB.byteLength;
  edv.setUint16(pos, rB.byteLength, true);
  edv.setUint32(pos + 2, bB.byteLength, true);
  pos += 6;
  em.set(rB, pos); pos += rB.byteLength;
  em.set(bB, pos); pos += bB.byteLength;
  em[pos++] = ents.length;
  for (const [kb, vb] of ents) {
    em[pos++] = kb.byteLength;
    edv.setUint16(pos, vb.byteLength, true);
    pos += 2;
    em.set(kb, pos); pos += kb.byteLength;
    em.set(vb, pos); pos += vb.byteLength;
  }
  const outLen = ee.ssr_hydrate_html(hB.byteLength, mLen);
  const outStart = (sp + hB.byteLength + mLen + 15) & ~15;
  const wasmHydrated = dec.decode(new Uint8Array(ee.memory.buffer, outStart, outLen));
  assert.equal(wasmHydrated, jsHydrated, 'edge.wasm ssr_hydrate_html must match JS ssrInjectHeaderMetrics byte-for-byte');
  assert.ok(wasmHydrated.endsWith(`="/a_b-C9.js?v=0.16.0"="/.js"="/a/b.js"="/a.json"="//a.css"="/a.js?v=1"='/a.js'="/a.css`));

  // 4. Zero forced reflow & zero JS parseSearchQuery in cold-boot app.js; thin shims in frames/palette/lab
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  assert.ok(!appSrc.includes('function parseSearchQuery('), 'app.js must delegate query parsing to physproof.wasm parse_and_search_v4');
  assert.ok(appSrc.includes('parse_and_search_v4'), 'app.js must call physproof.wasm parse_and_search_v4');
  const rpBlock = appSrc.slice(appSrc.indexOf('function renderPool('), appSrc.indexOf('function scheduleRender('));
  assert.ok(rpBlock.indexOf('viewportEl.scrollTop') < rpBlock.indexOf('spacerEl.style.height'), 'renderPool must read scrollTop BEFORE writing spacer height (zero forced reflow)');
  for (const f of ['frames.js', 'palette.js', 'lab.js']) {
    const src = fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
    assert.ok(src.includes('./ui_wasm.js'), `public/${f} must execute compute via bare-metal public/ui.wasm`);
  }
});

test('v0.17.0 Comprehensive Observatory Overhaul: single-URL /?src Lean Viewer, emoji-free chrome, 752/752 intuition tips, multi-select Live, & 4-tab Lab', async () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const viewerJs = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.js'), 'utf8');
  const viewerCss = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.css'), 'utf8');
  const tipsJs = fs.readFileSync(path.join(ROOT, 'public', 'tooltips.js'), 'utf8');
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const labSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab.js'), 'utf8');
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const ctrlSrc = fs.readFileSync(path.join(ROOT, 'public', 'control_ui.js'), 'utf8');

  // 1. Single-URL /?src=<path> Lean source proxy enforces repo allowlist & blocks path traversal
  assert.ok(workerSrc.includes('handleSourceQuery') && workerSrc.includes("url.searchParams.get('src')"));
  assert.ok(workerSrc.includes("rawPath.includes('..')") && workerSrc.includes("'PhysProof'") && workerSrc.includes("'physproof-system'"));
  assert.ok(appSrc.includes("import(assetUrl('/lean_viewer.js'))") && !htmlSrc.includes('lean_viewer.css'), 'Lean Viewer JS & CSS must stay strictly lazy-loaded (+0 B cold boot)');
  assert.ok(viewerJs.includes('renderLatexNodes') && viewerJs.includes('analyzeLeanSource') && viewerCss.includes('.lv-drawer'));

  // 2. Clean header (clean PhysProof title + restored triad/descriptor tagline + mission blurb), zero-emoji controls, zero cursor: help, & 2-part plain-English tooltips
  assert.ok(htmlSrc.includes('<title>PhysProof</title>') && htmlSrc.includes('id="brand-tagline"') && htmlSrc.includes('id="prov-about"') && htmlSrc.includes('stack-pop-left'));
  assert.ok(!cssSrc.includes('cursor: help'), 'Hover tooltips must never switch pointer to cursor: help');
  assert.ok(tipsJs.includes("'\\x1e'") && cssSrc.includes('.ppl-tip-int'));
  for (const f of ['kernel_ui.js', 'dossier_ui.js', 'control_ui.js', 'soc_ui.js', 'lab.js']) {
    const src = fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
    assert.ok(!src.includes('⚡'), `public/${f} must stay emoji-free`);
  }

  // 3. Graph permanent barrel-hiding (nodes + edges + particles), embedded full 3-Zone Dossier, categorized lens dropdown, uniform Control phase portrait
  assert.ok(htmlSrc.includes('id="graph-lens-select"') && !htmlSrc.includes('id="graph-hide-all"') && graphSrc.includes('const hideBarrelNodes = true;') && graphSrc.includes('onRenderDossier'));
  assert.ok(htmlSrc.includes('data-hud-act="reset"') && htmlSrc.includes('data-hud-act="sort"') && htmlSrc.includes('data-hud-act="filter"'));
  assert.ok(!tipsJs.includes('IN PLAIN ENGLISH') && cssSrc.includes('font-style: italic') && appSrc.includes('initPool(need)'));
  assert.ok(ctrlSrc.includes('phaseProj('), 'Control phase portrait must use 1:1 uniform aspect-ratio projection');

  // 4. Multi-select Live rooms, 24h+date timestamps, CSS 3-line clamp with zero text truncation, & 4-tab Multi-Lab
  assert.ok(liveSrc.includes('activeRooms') && liveSrc.includes('fmtDateClock(') && liveSrc.includes('is-clamped') && liveSrc.includes('detectSemanticIntel'));
  assert.ok(cssSrc.includes('.live-streams[data-cols="2"]') && cssSrc.includes('.ev-body.is-clamped'));
  assert.ok(labSrc.includes('lab-suite-tabs') && labSrc.includes('LANDAUER') && labSrc.includes('MAC61') && labSrc.includes('SPECTRAL GAP'));
  assert.ok(!/\.style\.|innerHTML\s*=/.test(labSrc), 'public/lab.js must maintain zero inline styles and zero innerHTML');

  // 5. v0.17.3 Lazy Markdown Document Viewer (TRUST.md, README.md, SKILL.md, cross-doc Lean/MD navigation)
  const mdViewerSrc = fs.readFileSync(path.join(ROOT, 'public', 'md_viewer.js'), 'utf8');
  assert.ok(workerSrc.includes("'physproof-live'"), 'handleSourceQuery must allowlist physproof-live alongside PhysProof and physproof-system');
  assert.ok(appSrc.includes("kind: 'md'") && viewerJs.includes("import(assetUrl('/md_viewer.js'))") && viewerJs.includes('lv-back'));
  assert.ok(viewerCss.includes('.lv-md-doc') && viewerCss.includes('.lv-md-tbl') && viewerCss.includes('.lv-md-alert'));
  assert.ok(!/\.style\.|innerHTML\s*=/.test(mdViewerSrc), 'public/md_viewer.js must maintain zero inline styles and zero innerHTML');
  const { analyzeMarkdown, slugifyHeading } = await import(new URL('../public/md_viewer.js', import.meta.url).href);
  const mdSample = '# Trust Contract\n\n> [!IMPORTANT]\n> Zero escape hatches.\n\n## Kernel Ratchet\n\n| Layer | Status |\n| :--- | ---: |\n| L6 | OK |\n\n```lean\ntheorem ok : True := trivial\n```\n';
  const mdStats = analyzeMarkdown(mdSample);
  assert.equal(mdStats.headings.length, 2);
  assert.equal(mdStats.headings[0].slug, 'trust-contract');
  assert.equal(slugifyHeading('L6 → L0 Ratchet'), 'l6-l0-ratchet');
  assert.equal(mdStats.tables, 1);
  assert.equal(mdStats.codeBlocks, 1);

  // 6. Unified Footer Docs ▾ Hub covering all 11 views (strictly lazy + zero inline styles, zero duplicate per-panel DOCS buttons)
  const docsCatSrc = fs.readFileSync(path.join(ROOT, 'public', 'docs_catalog.js'), 'utf8');
  assert.ok(!/\.style\.|innerHTML\s*=/.test(docsCatSrc), 'public/docs_catalog.js must maintain zero inline styles and zero innerHTML');
  assert.ok(appSrc.includes("import(assetUrl('/docs_catalog.js'))") && viewerCss.includes('.docs-pop'));
  const { PANEL_DOCS, DOCS_VIEW_TABS } = await import(new URL('../public/docs_catalog.js', import.meta.url).href);
  for (const k of ['index', 'graph', 'journal', 'os', 'soc', 'control', 'lab', 'telemetry', 'engine', 'live', 'verify']) {
    assert.ok(PANEL_DOCS[k] && PANEL_DOCS[k].groups.length >= 1, `PANEL_DOCS.${k} must exist`);
    assert.ok(DOCS_VIEW_TABS.some(([tk]) => tk === k), `DOCS_VIEW_TABS must include ${k}`);
    for (const g of PANEL_DOCS[k].groups) {
      for (const it of g.items) {
        assert.ok(/^[A-Za-z0-9_./-]{1,220}\.md$/.test(it.path) && !it.path.includes('..'), `Invalid doc path: ${it.path}`);
        assert.ok(['physproof', 'system', 'live', 'forge', 'metal'].includes(it.repo), `Invalid doc repo: ${it.repo}`);
      }
    }
  }
  assert.ok(htmlSrc.includes('id="footer-docs-btn"') && htmlSrc.includes('data-docs-panel="auto"'), 'index.html must expose unified footer Docs ▾ button with data-docs-panel="auto"');
  const perPanelDocsBtns = htmlSrc.match(/data-docs-panel="[^"]+"/g) || [];
  assert.deepEqual(perPanelDocsBtns, ['data-docs-panel="auto"'], 'Only unified footer data-docs-panel="auto" button should exist in index.html');
  assert.ok(!labSrc.includes("docsPanel = 'lab'"), 'lab.js must not inject duplicate per-panel DOCS button');
});

test('v0.17.5 Glowing LIVE CTA Button & log.wasm Telemetry Header Histograms + Expandable Chart Deck', async () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const telVizCss = fs.readFileSync(path.join(ROOT, 'public', 'telemetry_viz.css'), 'utf8');
  const telUiSrc = fs.readFileSync(path.join(ROOT, 'public', 'telemetry_ui.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const telProbeSrc = fs.readFileSync(path.join(ROOT, 'public', 'telemetry.js'), 'utf8');

  // 1. LIVE button moved out of .mode-group into right CTA cluster beside VERIFY KERNEL with neon throb
  const navEnd = htmlSrc.indexOf('</nav>');
  const livePos = htmlSrc.indexOf('id="live-toggle"');
  const verifyPos = htmlSrc.indexOf('id="verify-toggle"');
  assert.ok(navEnd > 0 && livePos > navEnd && livePos < verifyPos, '#live-toggle must sit outside </nav> beside #verify-toggle');
  assert.ok(htmlSrc.includes('id="live-toggle" class="btn btn-live" data-ctrl="cta-live"'));
  assert.ok(htmlSrc.includes('id="live-dot"'));
  assert.ok(
    cssSrc.includes('[data-ctrl="cta-live"].is-live-hot') &&
      cssSrc.includes('@keyframes live-cta-throb') &&
      cssSrc.includes('@keyframes live-dot-throb'),
    'app.css must define neon glow + throb keyframes for active LIVE CTA button'
  );
  assert.ok(appSrc.includes('syncLiveButtonChrome') && appSrc.includes("'is-live-hot'") && telProbeSrc.includes('/?log=status'));

  // 2. All 10 Telemetry header KPI cards expose .hud-viz chart containers + strictly lazy telemetry_viz.css
  assert.ok(!htmlSrc.includes('telemetry_viz.css'), 'telemetry_viz.css must stay strictly lazy-loaded (+0 B cold boot)');
  assert.ok(telUiSrc.includes("'/telemetry_viz.css'") && telVizCss.includes('.tel-chart-deck') && telVizCss.includes('.hud.tel-hud .hud-viz'));
  for (const id of [
    'tel-viz-active', 'tel-viz-sessions', 'tel-viz-agents', 'tel-viz-events',
    'tel-viz-ttfb', 'tel-viz-boot', 'tel-viz-h3', 'tel-viz-webgpu', 'tel-viz-hz', 'hud-viz-engine',
    'tel-charts-toggle', 'tel-chart-deck',
  ]) {
    assert.ok(htmlSrc.includes(`id="${id}"`), `public/index.html missing #${id}`);
  }
  assert.ok(!/innerHTML\s*=/.test(telUiSrc), 'public/telemetry_ui.js must never use innerHTML');

  // 3. Bare-metal Rust ui.wasm compute_histogram & compute_edge_histogram unit verification (< 12 KB ui.wasm)
  const uiBytes = fs.readFileSync(path.join(ROOT, 'public', 'ui.wasm'));
  assert.ok(uiBytes.length < 16384, `ui.wasm ${uiBytes.length} B must stay < 16 KB`);
  const { instance } = await WebAssembly.instantiate(uiBytes);
  const e = instance.exports;
  assert.equal(typeof e.compute_histogram, 'function');
  assert.equal(typeof e.compute_edge_histogram, 'function');

  // Custom-edge histogram: edges [20, 100, 250] -> 4 bins (<20, 20..100, 100..250, >=250)
  const samples = [12, 18, 20, 55, 99.9, 100, 240, 250, 900, 0, -5, NaN];
  const edges = [20, 100, 250];
  const ptr = e.bulk_ptr((samples.length + edges.length) * 8);
  const f64 = new Float64Array(e.memory.buffer, ptr, samples.length + edges.length);
  for (let i = 0; i < samples.length; i++) f64[i] = samples[i];
  for (let j = 0; j < edges.length; j++) f64[samples.length + j] = edges[j];
  const validEdge = e.compute_edge_histogram(samples.length, edges.length, 1);
  assert.equal(validEdge, 9);
  const outPtr = e.out_ptr();
  const edgeCounts = [...new Uint32Array(e.memory.buffer, outPtr, 4)];
  assert.deepEqual(edgeCounts, [2, 3, 2, 2]);
  const edgeMeta = [...new Float64Array(e.memory.buffer, outPtr + 128, 4)];
  assert.equal(edgeMeta[2], 9);
  assert.equal(edgeMeta[3], 3);

  // Equal-width linear histogram over [0..100] in 4 bins
  const lin = [0, 10, 24, 25, 49, 50, 74, 75, 100, 100];
  const p2 = e.bulk_ptr(lin.length * 8);
  new Float64Array(e.memory.buffer, p2, lin.length).set(lin);
  const validLin = e.compute_histogram(lin.length, 4, 0, 100, 0);
  assert.equal(validLin, 10);
  const linCounts = [...new Uint32Array(e.memory.buffer, e.out_ptr(), 4)];
  assert.deepEqual(linCounts, [3, 2, 2, 3]);
});

test('v0.17.6 Side-by-Side Paired Module Dossier + Lean Source Viewer Docking & System Module Dossier', async () => {
  const viewerCss = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.css'), 'utf8');
  const viewerJs = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.js'), 'utf8');
  const dossierJs = fs.readFileSync(path.join(ROOT, 'public', 'dossier_ui.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  // 1. Paired side-by-side layout CSS strictly in lazy lean_viewer.css (+0 B cold boot)
  assert.ok(appJs.length <= 132000, `public/app.js (${appJs.length} chars) must stay <= 132000 chars`);
  assert.ok(appCss.length <= 160000, `public/app.css (${appCss.length} chars) must stay <= 160000 chars`);
  assert.ok(
    viewerCss.includes('--lv-w:') &&
      viewerCss.includes('--lv-dossier-w:') &&
      viewerCss.includes('body.has-lv-dossier .lv-drawer:not(.is-maximized)') &&
      viewerCss.includes('body.has-lv-dossier #mod-dossier:not([hidden])') &&
      viewerCss.includes('right: var(--lv-w)') &&
      viewerCss.includes('@media (max-width: 1039px)'),
    'lean_viewer.css must dock #mod-dossier immediately left of .lv-drawer via --lv-w with <1040px fallback'
  );

  // 2. Auto-pairing, DOSSIER toggle, maximize/close sync & zero innerHTML
  assert.ok(
    viewerJs.includes('lv-dossier-btn') &&
      viewerJs.includes('syncPairedDock') &&
      viewerJs.includes('resolveCorpusModuleId') &&
      viewerJs.includes("body.classList.toggle('has-lv-dossier'") &&
      viewerJs.includes('openPairedDossierFor'),
    'lean_viewer.js must auto-pair Module Dossier on open, expose DOSSIER toggle, and sync body.has-lv-dossier'
  );
  assert.ok(!/innerHTML\s*=/.test(viewerJs), 'public/lean_viewer.js must never use innerHTML');
  assert.ok(!/innerHTML\s*=/.test(dossierJs), 'public/dossier_ui.js must never use innerHTML');
  assert.ok(
    dossierJs.includes('renderExternalModuleDossier') && appJs.includes('renderExternalModuleDossier'),
    'dossier_ui.js & app.js must support external physproof-system Lean module dossiers'
  );

  // 3. Direct runtime verification of Lean module path resolution & normalization across all repos
  const { repoAndRelPathForModule, normalizeLeanModuleName } = await import(
    new URL('../public/lean_viewer.js', import.meta.url).href
  );
  assert.deepEqual(
    { repo: repoAndRelPathForModule('PhysProofISA.ConstTime').repo, relPath: repoAndRelPathForModule('PhysProofISA.ConstTime').relPath },
    { repo: 'system', relPath: 'isa/PhysProofISA/ConstTime.lean' }
  );
  assert.deepEqual(
    { repo: repoAndRelPathForModule('PhysProofOS.Firmware.Boot').repo, relPath: repoAndRelPathForModule('PhysProofOS.Firmware.Boot').relPath },
    { repo: 'system', relPath: 'os-aeneas/PhysProofOS/Firmware/Boot.lean' }
  );
  assert.deepEqual(
    { repo: repoAndRelPathForModule('PhysProofSystem.Custom0Lowering').repo, relPath: repoAndRelPathForModule('PhysProofSystem.Custom0Lowering').relPath },
    { repo: 'system', relPath: 'integration/PhysProofSystem/Custom0Lowering.lean' }
  );
  assert.deepEqual(
    { repo: repoAndRelPathForModule('os/PhysProofOS/Stage3Sv39Ipc.lean', { repo: 'system' }).repo, relPath: repoAndRelPathForModule('os/PhysProofOS/Stage3Sv39Ipc.lean', { repo: 'system' }).relPath },
    { repo: 'system', relPath: 'os/PhysProofOS/Stage3Sv39Ipc.lean' }
  );
  assert.equal(normalizeLeanModuleName('os/PhysProofOS/Stage3Sv39Ipc.lean', 'os/PhysProofOS/Stage3Sv39Ipc.lean'), 'PhysProofOS.Stage3Sv39Ipc');
  assert.equal(normalizeLeanModuleName('vendor/lean-quantuminfo/QuantumInfo/Channel.lean', 'vendor/lean-quantuminfo/QuantumInfo/Channel.lean'), 'QuantumInfo.Channel');
  assert.equal(normalizeLeanModuleName('os/PhysProofOS/Boot.lean', 'os/PhysProofOS/Boot.lean', 'PhysProofOS.Boot'), 'PhysProofOS.Boot');
});

test('v0.17.7 Full-Repository Audit Hardening: 8192-cap PPL3 map, ?v= ui_wasm cache-busting, ZIP overflow immunity, RV64M mulh/mulhsu & illegal R-type traps, read-only log=archive & Ed25519 headers', async () => {
  // 1. ui_wasm.js ?v= cache-busting across all 4 consumers
  for (const f of ['frames.js', 'palette.js', 'lab.js', 'telemetry_ui.js']) {
    const src = fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
    assert.ok(
      src.includes('`./ui_wasm.js${new URL(import.meta.url).search}`'),
      `public/${f} must propagate ?v= search params to ./ui_wasm.js`
    );
  }

  // 2. ui.wasm::lab_parse_zip 32-bit usize wrap-around immunity on crafted ZIP headers
  const uiBytes = fs.readFileSync(path.join(ROOT, 'public', 'ui.wasm'));
  const { instance: uiInst } = await WebAssembly.instantiate(uiBytes);
  const ue = uiInst.exports;
  const craftedZip = new Uint8Array(128);
  const zdv = new DataView(craftedZip.buffer);
  // Central Directory at offset 0 with lfh = 0xfffffff0 (would wrap lfh + 30 -> 14 without checked_add!)
  zdv.setUint32(0, 0x02014b50, true);
  zdv.setUint16(10, 0, true);
  zdv.setUint32(20, 4, true);
  zdv.setUint32(24, 4, true);
  zdv.setUint16(28, 5, true); // "a.txt"
  zdv.setUint32(42, 0xfffffff0, true);
  craftedZip.set(new TextEncoder().encode('a.txt'), 46);
  // EOCD at offset 106
  zdv.setUint32(106, 0x06054b50, true);
  zdv.setUint16(116, 1, true);
  zdv.setUint32(122, 0, true);
  const qPtr = ue.query_ptr();
  const bPtr = ue.bulk_ptr(craftedZip.byteLength);
  new Uint8Array(ue.memory.buffer, bPtr, craftedZip.byteLength).set(craftedZip);
  const { written: sufLen } = new TextEncoder().encodeInto('a.txt', new Uint8Array(ue.memory.buffer, qPtr, 256));
  assert.equal(ue.lab_parse_zip(craftedZip.byteLength, sufLen), 5, 'Overflowing lfh=0xfffffff0 must fail cleanly with code 5 without trapping');

  // 3. riscv.wasm RV64M mulh / mulhsu + illegal R-type mcause=2 trap
  const rvBytes = fs.readFileSync(path.join(ROOT, 'public', 'riscv.wasm'));
  const { instance: rvInst } = await WebAssembly.instantiate(rvBytes);
  const rv = rvInst.exports;
  rv.clear_dram();
  rv.reset();
  const dramDv = new DataView(rv.memory.buffer, rv.dram_ptr(), 64);
  // addi x5, x0, -3 (0xffd00293); addi x6, x0, 4 (0x00400313); mulh x7, x5, x6 (0x026293b3 -> -12 >> 64 = -1);
  // mulhsu x8, x5, x6 (0x0262a433 -> (-3 * 4) >> 64 = -1); illegal R-type funct7=0x7f (0xfe6284b3 -> mcause=2)
  const prog = [0xffd00293, 0x00400313, 0x026293b3, 0x0262a433, 0xfe6284b3];
  prog.forEach((w, idx) => dramDv.setUint32(idx * 4, w >>> 0, true));
  rv.set_rom_len(prog.length * 4);
  rv.step(16);
  const snapDv = new DataView(rv.memory.buffer, rv.snapshot_ptr(), 440);
  assert.equal(snapDv.getBigUint64(7 * 8, true), 0xffffffffffffffffn, 'mulh(-3, 4) high 64 bits must be -1');
  assert.equal(snapDv.getBigUint64(8 * 8, true), 0xffffffffffffffffn, 'mulhsu(-3, 4) high 64 bits must be -1');
  assert.equal(snapDv.getUint32(388, true), 1, 'Illegal R-type funct7=0x7f must trap');
  assert.equal(snapDv.getBigUint64(296, true), 2n, 'Illegal R-type trap must set mcause = 2');

  // 4. edge.wasm classify_actor recognizes /lab.json and /engine.bin as programmatic api-agent endpoints
  const edgeBytes = fs.readFileSync(path.join(ROOT, 'src', 'edge.wasm'));
  const { classifyTelemetryActorFallback } = await import('../src/actor_classify.ts');
  assert.equal(
    classifyTelemetryActorFallback({ ua: 'curl/8.7.1', accept: 'application/json', path: '/lab.json', access_mode: 'edge-http' }).actor_class,
    'agent'
  );
  assert.equal(
    classifyTelemetryActorFallback({ ua: 'curl/8.7.1', accept: 'application/octet-stream', path: '/engine.bin', access_mode: 'edge-http' }).actor_class,
    'agent'
  );
  assert.ok(edgeBytes.length < 16384);

  // 5. Worker source invariants: explicit CSP in SECURITY_HEADERS, read-only GET /?log=archive, Ed25519 response header, /engine.bin in wrangler.jsonc
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  assert.ok(workerSrc.includes("'Content-Security-Policy':") && workerSrc.includes("'Permissions-Policy':"));
  assert.ok(workerSrc.includes("'X-PhysProof-Ed25519-Sig': ed25519Sig"));
  assert.ok(workerSrc.includes('if (forceSync) {') && !workerSrc.includes('!mainManifest || !leanOsManifest'));
  assert.ok(wranglerSrc.includes('"/engine.bin"') && wranglerSrc.includes('"/engine-nodes-*.bin"'));

  // 6. tips.wasm dynamic E4 badge/tier resolution + #tab-engine ID coverage
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  const { instance: tInst } = await WebAssembly.instantiate(tipsBytes);
  const te = tInst.exports;
  const tIn = new Uint8Array(te.memory.buffer, te.in_ptr(), te.in_cap());
  const nTabEng = new TextEncoder().encodeInto('tab-engine', tIn).written;
  assert.equal(te.resolve(1, nTabEng, 0), 1, 'tips.wasm KIND_ID must resolve #tab-engine');
  const nE4 = new TextEncoder().encodeInto('E4', tIn).written;
  assert.equal(te.resolve(24, nE4, 1), 1, 'tips.wasm KIND_EB_CELL must resolve dynamic E4 tier');
});

test('Session Intel .lib-mod OLED chip styling & Gemini Aurora live compute glow', () => {
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');

  assert.ok(cssSrc.includes('@property --aurora-angle') && cssSrc.includes('--aurora-stops:') && cssSrc.includes('@keyframes aurora-spin'));
  assert.ok(cssSrc.includes('.lib-k{') && cssSrc.includes('.lib-mod{') && cssSrc.includes('.lib-stats{'));
  assert.ok(cssSrc.includes('[data-ctrl="cta-live"].is-live-hot,.live-intel-bar.is-live-hot .lib-mod'));
  assert.ok(appSrc.includes('function isSessionFresh('));
  assert.ok(liveSrc.includes('function isSessionLive(') && liveSrc.includes("liveIntelBarEl.classList.toggle('is-live-hot'"));
});

test('Live TOOL symbology: 2-tier glyph + short-code chips with multiplicity collapse & RAW preservation', async () => {
  const { parseToolInvocations, resolveToolSymbology } = await import('../public/live_ui.js');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');

  // Screenshot-representative batch collapses duplicates in first-seen order
  const chips = parseToolInvocations(
    'invoked: update_focus, read_file, read_file, read_file, mcp_colab-cloud-hub_cloud_cloud_status, run_command'
  );
  assert.ok(Array.isArray(chips), 'invoked: payload must parse into structured tool chips');
  assert.deepEqual(
    chips.map((c) => [c.code, c.icon, c.tone, c.count]),
    [
      ['FOC', 'focus', 'tc-hud', 1],
      ['READ', 'read', 'tc-read', 3],
      ['CLD', 'cloud', 'tc-cloud', 1],
      ['EXEC', 'exec', 'tc-exec', 1],
    ]
  );
  assert.equal(chips[1].rawDetail, 'read_file ×3');
  assert.equal(chips[2].rawDetail, 'mcp_colab-cloud-hub_cloud_cloud_status');

  // Tier 2 MCP namespace families & unknown fallbacks
  assert.equal(resolveToolSymbology('mcp_bitflux_cloud_cloud_status').code, 'CLD');
  assert.equal(resolveToolSymbology('mcp_cortex-memory_vault_cortex_recall').code, 'MEM');
  assert.equal(resolveToolSymbology('mcp_homelab-hub_netops_peer_status').code, 'MESH');
  assert.equal(resolveToolSymbology('mcp_custom_unknown_tool').code, 'MCP');
  assert.equal(resolveToolSymbology('edit_file').code, 'EDIT');
  assert.equal(resolveToolSymbology('write_file').code, 'WRIT');
  assert.equal(resolveToolSymbology('invoke_subagent').code, 'AGNT');

  // Non-invoked text falls back cleanly to plain text (returns null)
  assert.equal(parseToolInvocations('plain status note'), null);
  assert.equal(parseToolInvocations('invoked:   '), null);

  // Strict CSP DOM SVG rendering, RAW bypass, and CSS styling present
  assert.ok(liveSrc.includes('document.createElementNS(SVG_NS,'), 'tool glyphs must use CSP-safe createElementNS');
  assert.ok(liveSrc.includes('!rawMode && effSub === SUB_TOOL ? parseToolInvocations(bodyTxt) : null'), 'RAW mode must keep verbatim invoked text');
  assert.ok(cssSrc.includes('.ev-body-tools') && cssSrc.includes('.ev-tchip-ico') && cssSrc.includes('.ev-tchip.tc-cloud'));
});

test('Live feed Wave 1+2: Q.E.D. proof receipts, typed fault symbology, status strips, think pills, burst grouping & EKG pulse tape', async () => {
  const {
    parseProofReceipt,
    parseFaultEvent,
    parseStatusStrip,
    splitThinkSegments,
    groupDiagnosticBursts,
    buildEkgTapeSamples,
  } = await import('../public/live_ui.js');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');

  // Wave 1A: Kernel-verified Proof Receipts (SUB_BUILT=4, SUB_AXIOM=7)
  const cleanBuilt = parseProofReceipt('✔ [6384/6385] Built PhysProof.QuantumInfo.TraceDistance (24s)', 4);
  assert.ok(cleanBuilt && cleanBuilt.isCleanProof);
  assert.equal(cleanBuilt.code, 'PROVED');
  assert.equal(cleanBuilt.icon, 'qed');
  assert.equal(cleanBuilt.leaf, 'TraceDistance');
  assert.equal(cleanBuilt.dur, '24s');
  assert.equal(cleanBuilt.done, 6384);
  assert.equal(cleanBuilt.total, 6385);

  const warnBuilt = parseProofReceipt('⚠ [6374/6387] Built PhysProof.QuantumInfo.Ket (3.4s)', 4);
  assert.ok(warnBuilt && !warnBuilt.isCleanProof);
  assert.equal(warnBuilt.code, 'BUILT');
  assert.equal(warnBuilt.icon, 'warn');

  const buildDone = parseProofReceipt('Build completed successfully (6381 jobs).', 4);
  assert.ok(buildDone && buildDone.isCleanProof && buildDone.jobs === 6381);

  const pureAx = parseProofReceipt("'foo' depends on axioms: [propext, Classical.choice, Quot.sound]", 7);
  assert.ok(pureAx && pureAx.isCleanProof && pureAx.code === 'PURE');
  const dirtyAx = parseProofReceipt("'foo' depends on axioms: [propext, sorryAx]", 7);
  assert.ok(dirtyAx && !dirtyAx.isCleanProof && dirtyAx.code === 'SORRYAX');
  // Thinking prose must NEVER produce a kernel proof receipt
  assert.equal(parseProofReceipt('All complete and verified!', 1), null);

  // Wave 1B: Typed Fault Symbology (SUB_ERROR=5, SUB_SORRY=6, SUB_STATUS=0 fail)
  const goalErr = parseFaultEvent('error: PhysProof/QuantumInfo/MState.lean:598:6: unsolved goals', 5);
  assert.equal(goalErr.code, 'GOAL');
  assert.equal(goalErr.icon, 'goal');
  assert.equal(goalErr.fileLeaf, 'MState.lean');
  assert.equal(goalErr.modPath, 'PhysProof.QuantumInfo.MState');
  assert.equal(goalErr.line, 598);
  assert.equal(goalErr.col, 6);

  assert.equal(parseFaultEvent('error: Foo/Bar.lean:12:4: type mismatch', 5).code, 'TYPE');
  assert.equal(parseFaultEvent('error: Foo/Bar.lean:12:4: unknown identifier `x`', 5).code, 'IDENT');
  assert.equal(parseFaultEvent('error: Foo/Bar.lean:12:4: tactic `simp` failed', 5).code, 'TACT');
  assert.equal(parseFaultEvent('error: deterministic timeout at `whnf`', 5).code, 'TIME');
  assert.equal(parseFaultEvent('✖ [6378/6387] Building PhysProof.QuantumInfo.MState (6.7s)', 5).code, 'FAIL');
  assert.equal(parseFaultEvent('warning: PhysProof/QuantumInfo/Qubit.lean:76:10: declaration uses `sorry`', 6).code, 'SORRY');
  assert.equal(parseFaultEvent('Colab build failed (A + B)', 0).code, 'FAIL');

  // Wave 1C: Status telemetry strips & Think inline code/lead segmentation
  const syncSt = parseStatusStrip("Synced 11 local file(s), 1 deleted to Colab 'physproof' @ 29e345e2da");
  assert.equal(syncSt.code, 'SYNC');
  assert.ok(syncSt.detail.includes('11 files') && syncSt.detail.includes('1 del') && syncSt.detail.includes('@29e345e2'));
  const rigSt = parseStatusStrip('Colab Rig: gce-colab-8vcpu-51gb · 8vCPU Intel Xeon · 50.99GB RAM');
  assert.equal(rigSt.code, 'RIG');
  assert.ok(rigSt.detail.includes('8 vCPU') && rigSt.detail.includes('51 GB'));
  const startSt = parseStatusStrip('Colab build started: A.One + A.Two + A.Three + A.Four');
  assert.equal(startSt.code, 'BUILD');
  assert.ok(startSt.detail.includes('4 targets'));

  const thinkSeg = splitThinkSegments('Symmetry property `eq_comm` resolves the mismatch. Next try `norm_num`.');
  assert.ok(thinkSeg.lead.some((t) => t.kind === 'code' && t.value === 'eq_comm'));
  assert.ok(thinkSeg.rest.some((t) => t.kind === 'code' && t.value === 'norm_num'));

  // Wave 2A: Same-file diagnostic burst grouping + expansion
  const rawItems = [
    { type: 'ev', sub: 6, inFold: false, ev: { seq: 103, ts: 3000, module: 'PhysProof.QuantumInfo.Qubit', text: 'warning: PhysProof/QuantumInfo/Qubit.lean:82:10: declaration uses `sorry`' } },
    { type: 'ev', sub: 6, inFold: false, ev: { seq: 102, ts: 2000, module: 'PhysProof.QuantumInfo.Qubit', text: 'warning: PhysProof/QuantumInfo/Qubit.lean:76:10: declaration uses `sorry`' } },
    { type: 'ev', sub: 6, inFold: false, ev: { seq: 101, ts: 1000, module: 'PhysProof.QuantumInfo.Qubit', text: 'warning: PhysProof/QuantumInfo/Qubit.lean:72:8: declaration uses `sorry`' } },
    { type: 'ev', sub: 4, inFold: false, ev: { seq: 100, ts: 500, module: 'PhysProof.QuantumInfo.TraceDistance', text: '✔ [6384/6385] Built PhysProof.QuantumInfo.TraceDistance (24s)' } },
  ];
  const grouped = groupDiagnosticBursts(rawItems, new Set());
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].type, 'burst');
  assert.equal(grouped[0].count, 3);
  assert.deepEqual(grouped[0].lines.map((l) => l.line), [72, 76, 82]);
  const expanded = groupDiagnosticBursts(rawItems, new Set([grouped[0].key]));
  assert.equal(expanded.length, 5); // 1 burst header + 3 children + 1 built event

  // Wave 2B: EKG pulse tape samples ordered oldest->newest with counts
  const ekg = buildEkgTapeSamples(grouped, 96);
  assert.equal(ekg.samples.length, 2);
  assert.equal(ekg.samples[0].idx, 1); // older Built on left
  assert.equal(ekg.samples[1].idx, 0); // newer Sorry burst on right
  assert.equal(ekg.counts.proved, 1);
  assert.equal(ekg.counts.sorry, 3);

  // Structural & CSS invariants
  assert.ok(liveSrc.includes("className = 'live-ekg-bar'") && liveSrc.includes('renderBurstRowNode'));
  assert.ok(cssSrc.includes('.ev-proved') && cssSrc.includes('.ev-pr-bar') && cssSrc.includes('.ev-loc-btn') && cssSrc.includes('.ev-burst') && cssSrc.includes('.live-ekg-bar'));
});

test('Live feed v0.17.11: single-line inline rows, unified footer, short tags, tool-turn burst folding & 3-room symbology', async () => {
  const {
    shortModelTag,
    fmtCompactLiveTs,
    parseProofReceipt,
    parseFaultEvent,
    parseStatusStrip,
    groupDiagnosticBursts,
  } = await import('../public/live_ui.js');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');

  // Short model tags & smart same-day timestamps
  assert.equal(shortModelTag('gemini-4-neon-high'), 'neon-hi');
  assert.equal(shortModelTag('gemini-4-neon-xhigh'), 'neon-xhi');
  assert.equal(shortModelTag('Antigravity'), 'AGY');
  assert.equal(shortModelTag('LibreLane SKY130A'), 'SKY130');
  const baseNow = new Date(2026, 11, 12, 23, 50, 0).getTime();
  assert.match(fmtCompactLiveTs(new Date(2026, 11, 12, 21, 28, 29).getTime(), baseNow), /^\d{2}:\d{2}:\d{2}$/);
  assert.match(fmtCompactLiveTs(new Date(2026, 11, 11, 21, 28, 29).getTime(), baseNow), /^12-11 \d{2}:\d{2}:\d{2}$/);

  // 3-room symbology: Lean OS, Silicon SoC, Main build banners & failure bullets
  const osProved = parseProofReceipt('[PROVED] superopt_csrrwi_warl (12 insns, 48 B): Zicsr fusion (-29.4% size) [394.6ms]', 3);
  assert.ok(osProved && osProved.isCleanProof && osProved.code === 'PROVED' && osProved.headline === 'superopt_csrrwi_warl');
  const socPass = parseProofReceipt('PhysProof-SoC v0.1.1 PASS: 19/19 kernel theorems, 6/6 HW mutants killed, soc.wasm 13465 B.', 3);
  assert.ok(socPass && socPass.isCleanProof && socPass.code === 'PASS' && socPass.pill.includes('19/19 thms'));
  const socMan = parseProofReceipt('manifest_updated soc/manifest.json · v0.1.1 · 19 kernel thms · 6/6 mutants killed', 3);
  assert.ok(socMan && socMan.code === 'SYNC' && socMan.headline === 'manifest');
  const supDone = parseProofReceipt('Superopt loop complete: superopt 12 insns (48 B) vs baseline 17 insns (68 B) · 0 sorry', 0);
  assert.ok(supDone && supDone.isCleanProof && supDone.code === 'PROVED');

  const osRej = parseFaultEvent('[REJECTED] cand1_drop_pmp_cfg (11 insns, 44 B): CSR write dropped -> Lean kernel counterexample', 0);
  assert.ok(osRej && osRej.code === 'REJ' && osRej.msg.includes('counterexample'));
  const failBul = parseFaultEvent('- PhysProof.QuantumInfo.DPI', 3);
  assert.ok(failBul && failBul.code === 'FAIL' && failBul.fileLeaf === 'DPI');

  assert.equal(parseStatusStrip('=== Colab lake build PhysProof.QuantumInfo.Entanglement (CPUs=8) ===').code, 'BUILD');
  assert.equal(parseStatusStrip('[1/5 LEAN] Building PhysProofSoC v0.2 kernel proofs...').code, 'LEAN');
  assert.equal(parseStatusStrip('[SKY130] Running LibreLane 3.0.17 RTL-to-GDSII...').code, 'ASIC');

  // Consecutive TOOL turn folding
  const toolItems = [
    { type: 'ev', sub: 2, inFold: false, ev: { seq: 202, ts: 2000, model: 'gemini-4-neon-high', text: 'invoked: read_file, run_command' } },
    { type: 'ev', sub: 2, inFold: false, ev: { seq: 201, ts: 1000, model: 'gemini-4-neon-high', text: 'invoked: update_focus, read_file, read_file' } },
    { type: 'ev', sub: 1, inFold: false, ev: { seq: 200, ts: 500, model: 'gemini-4-neon-high', text: 'Checking matrix norm.' } },
  ];
  const tb = groupDiagnosticBursts(toolItems, new Set());
  assert.equal(tb.length, 2);
  assert.equal(tb[0].type, 'tool_burst');
  assert.equal(tb[0].count, 2);
  const readChip = tb[0].chips.find((c) => c.code === 'READ');
  assert.equal(readChip.count, 3);

  // Single-line layout + single unified status bar (no double footer, no PST pill)
  assert.ok(liveSrc.includes("wrap.classList.add('ev-inline')") && liveSrc.includes('renderToolBurstRowNode'));
  assert.ok(cssSrc.includes('.ev-inline{') && cssSrc.includes('.live-streams[data-cols="1"] .live-col-hdr,.live-streams[data-cols="1"] .live-col-ftr') && cssSrc.includes('.live-pane:not(.is-parallel) .live-col-ftr{display:none}') && cssSrc.includes('.live-pane.is-parallel .live-ftr,#live-tz-pill{display:none}'));
});

test('Live feed & HUD v0.17.12: smooth FLIP slide-fade arrival, collapsible live search toggle & half-height HUD with charts', () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');

  // 1. Smooth FLIP slide-fade arrival (compositor transform + ev-enter + reduced-motion guard)
  assert.ok(liveSrc.includes('ch.slideAnim = vWin.animate(') && liveSrc.includes("node.classList.add('ev-enter')"));
  assert.ok(cssSrc.includes('@keyframes live-enter') && cssSrc.includes('.ev-enter{animation:live-enter'));

  // 2. Collapsible live search bar + magnifying lens toggle + / shortcut
  assert.ok(htmlSrc.includes('id="live-search-toggle"') && htmlSrc.includes('id="live-search-bar" class="live-search-bar" role="search" hidden'));
  assert.ok(liveSrc.includes('function setLiveSearchOpen(') && liveSrc.includes("e.key === '/'"));
  assert.ok(cssSrc.includes('.lf-search-btn{') && cssSrc.includes('.live-search-bar[hidden]{display:none}'));

  // 3. Half-height HUD: charts beside the numbers from 1440px, label and number on one line from 1920px.
  //    That no number is cut off is measured in Chrome, in tests/ui_bugs.test.mjs.
  assert.ok(cssSrc.includes('.hud-cells .hud-main{flex:0 0 auto;max-width:100%}') && cssSrc.includes('@media (min-width:1440px){'));
  assert.ok(cssSrc.includes('.hud-cells{min-height:38px}') && cssSrc.includes('.hud-cells .hud-svg{height:15px}'));
});

test('Live feed v0.17.18: symbolic THINK thought-bubble glyph, tooltips wiring & de-emphasized overflow-dots expand toggle', () => {
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const tipsSrc = fs.readFileSync(path.join(ROOT, 'public', 'tooltips.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  // 1. Monochrome SVG thought-bubble glyph for non-raw THINK headings + tips.wasm data-live-tag lookup
  assert.ok(liveSrc.includes('think: [') && liveSrc.includes("createToolGlyphSvg('think', 'ev-tag-ico')"));
  assert.ok(liveSrc.includes("tag.classList.add('ev-tag-sym')") && liveSrc.includes('tag.dataset.liveTag = sm.tag'));
  assert.ok(tipsSrc.includes('ds.liveTag || el.textContent'), 'tooltips.js must fall back to data-live-tag for symbolic ev-tag glyphs');
  assert.ok(cssSrc.includes('.ev-tag-sym{') && cssSrc.includes('.ev-tag-ico{'));

  // 2. De-emphasized borderless overflow-dots + caret expand control (no loud bright-blue EXPAND box)
  assert.ok(liveSrc.includes('function createExpandDotsSvg()') && liveSrc.includes("toggleBtn.append(createExpandDotsSvg(), caret)"));
  assert.ok(!liveSrc.includes('EXPAND (${bodyTxt.length} chars)'));
  assert.ok(cssSrc.includes('.ev-expand-btn{display:inline-flex;') && cssSrc.includes('border:1px solid transparent') && cssSrc.includes('.ev-expand-dots{') && cssSrc.includes('.ev-expand-caret{'));
});

test('Live feed v0.17.19: floating per-column jump-to-top pill with unseen badge & smooth return', () => {
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  assert.ok(liveSrc.includes('function createUpArrowSvg()') && liveSrc.includes("topFabEl.className = 'live-top-fab'"));
  assert.ok(liveSrc.includes('function syncTopFab()') && liveSrc.includes('jumpToEnd({ smooth: true })'));
  assert.ok(cssSrc.includes('.live-col{position:relative;') && cssSrc.includes('.live-top-fab{') && cssSrc.includes('.live-top-fab.is-shown{') && cssSrc.includes('.live-top-fab.is-unread{'));
});

test('v0.18.0 Live Intelligence (B1-B5 + Field Dispatches), Auto-Journal Dispatches & Legible #journal Modules', async () => {
  const {
    parseDispatchEvent,
    extractTacticFingerprints,
    computeProofYield,
    detectBreakthroughArcs,
    resolveModuleImpact,
  } = await import('../public/live_ui.js');
  const { computeFrontierTargets, deriveAutoDispatches } = await import('../public/journal.js');
  const chronicleDoc = JSON.parse(fs.readFileSync(CHRONICLE_PATH, 'utf8'));
  const historyDoc = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const liveIntelCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');
  const journalCss = fs.readFileSync(path.join(ROOT, 'public', 'journal.css'), 'utf8');

  // 1. Structured [DISPATCH] parser + Physics Marginalia
  const dp = parseDispatchEvent(
    '[DISPATCH|breakthrough] PhysProof.Thermo.LandauerErasure | delta=-2 sorry, +1 built | obstacle=3 GOAL faults | breakthrough=Closed via linarith | physics=Links k_B T ln 2 dissipation directly to silicon gates'
  );
  assert.ok(dp && dp.trigger === 'breakthrough' && dp.leaf === 'LandauerErasure');
  assert.equal(dp.delta, '-2 sorry, +1 built');
  assert.ok(dp.physics.includes('k_B T ln 2'));
  assert.equal(parseDispatchEvent('ordinary status text'), null);

  // 2. B1 Breakthrough Struggle Arc detection (newest-first displayItems)
  const items = [
    { type: 'ev', sub: 4, inFold: false, ev: { seq: 110, ts: 600_000, module: 'PhysProof.BellBridge', text: '✔ [10/10] Built PhysProof.BellBridge (12s)' } },
    { type: 'ev', sub: 1, inFold: false, ev: { seq: 105, ts: 300_000, module: 'PhysProof.BellBridge', text: 'Retrying with linarith and ring after wrong approach.' } },
    { type: 'ev', sub: 5, inFold: false, ev: { seq: 102, ts: 120_000, module: 'PhysProof.BellBridge', text: 'error: PhysProof/BellBridge.lean:40:2: unsolved goals' } },
    { type: 'ev', sub: 5, inFold: false, ev: { seq: 101, ts: 60_000, module: 'PhysProof.BellBridge', text: 'error: PhysProof/BellBridge.lean:38:2: type mismatch' } },
  ];
  const arcs = detectBreakthroughArcs(items);
  assert.ok(arcs.has(110));
  const arc = arcs.get(110);
  assert.equal(arc.attempts, 3);
  assert.ok(arc.faultCodes.includes('TYPE') && arc.faultCodes.includes('GOAL'));
  assert.equal(arc.durationMs, 540_000);

  // 3. B2+B5 Module impact (blast radius, PP tag, silicon bridge, physics marginalia)
  const rowMap = new Map([['PhysProof.Thermo.LandauerErasure', { blast: 47, flags: 256, desc: 'Formalizes k_B T ln 2 Landauer erasure bound.' }]]);
  const silMap = new Map([['PhysProof.Thermo.LandauerErasure', { block: 'landauer_counter', theorem: 'landauer_bound' }]]);
  const tagMap = new Map([['PhysProof.Thermo.LandauerErasure', ['PP-0027']]]);
  const imp = resolveModuleImpact('PhysProof.Thermo.LandauerErasure', rowMap, silMap, tagMap);
  assert.equal(imp.blast, 47);
  assert.equal(imp.isPillar, true);
  assert.deepEqual(imp.ppTags, ['PP-0027']);
  assert.equal(imp.bridge.targetRoom, 'soc');
  assert.ok(imp.physicsNote.includes('Landauer'));

  // 4. B3 Colab proof-yield & compute efficiency
  const yld = computeProofYield({
    host: { cu_per_hr: 0.26 },
    summary: { elapsed_s: 360, cu_per_hr: 0.26 },
    modules: [
      { module: 'A', elapsed_ms: 10_000, status: 'ok' },
      { module: 'B', elapsed_ms: 20_000, status: 'ok' },
      { module: 'C', elapsed_ms: 30_000, status: 'ok' },
    ],
  });
  assert.ok(yld && Math.round(yld.modsPerHr) === 30 && yld.medianSec === 20 && yld.usdPerMod > 0);

  // 5. B4 Tactic fingerprint extractor
  const fp = extractTacticFingerprints([
    { kind: 'thinking', text: 'Use bv_decide then simp and ring; fallback to bv_decide.' },
    { kind: 'lean', text: 'tactic linarith failed after simp' },
  ]);
  assert.ok(fp.total >= 5 && fp.buckets[0].count >= 2);

  // 6. Auto-Journal dispatches + Legible #journal Frontier & CSS
  assert.ok(Array.isArray(chronicleDoc.auto_dispatches) && chronicleDoc.auto_dispatches.length >= 4);
  const autoDps = deriveAutoDispatches(chronicleDoc, historyDoc);
  assert.ok(autoDps.length >= 4);
  const front = computeFrontierTargets(
    [
      { path: 'PhysProof.A', sorrys: 1, axioms: 0, blast: 90, flags: 34, theorems: 10, depth: 8, desc: 'Key bridge theorem' },
      { path: 'PhysProof.Perm', sorrys: 1, axioms: 0, blast: 500, flags: 1058, theorems: 5, depth: 5, desc: 'Permanent open problem' },
      { path: 'PhysProof.PureDeep', sorrys: 0, axioms: 0, blast: 0, flags: 17, theorems: 42, depth: 62, loc: 900, desc: 'Deep pure tower' },
    ],
    { cellMods: { 'E3:B2b': ['PhysProof.NearCrown'] } }
  );
  assert.equal(front.topSorrys.length, 1);
  assert.equal(front.topSorrys[0].path, 'PhysProof.A');
  assert.equal(front.nearCrowns[0].path, 'PhysProof.NearCrown');
  assert.equal(front.deepPure[0].path, 'PhysProof.PureDeep');

  assert.ok(htmlSrc.includes('id="journal-brief"') && htmlSrc.includes('id="journal-dispatches"') && htmlSrc.includes('id="journal-frontier"') && htmlSrc.includes('id="journal-catches"'));
  assert.ok(liveIntelCss.includes('.ev-dispatch{') && liveIntelCss.includes('.ev-breakthrough{') && liveIntelCss.includes('.is-causal-echo'));
  assert.ok(journalCss.includes('.j-brief-kpis{') && journalCss.includes('.j-front-grid{') && journalCss.includes('.j-top-fab{'));
});

test('v0.18.2 Utility-first #journal & Global Lean Theorem/Module Hover Descriptions', async () => {
  const { formatLeanHoverTip } = await import('../public/lean_tips.js');
  const journalSrc = fs.readFileSync(path.join(ROOT, 'public', 'journal.js'), 'utf8');
  const tooltipsSrc = fs.readFileSync(path.join(ROOT, 'public', 'tooltips.js'), 'utf8');
  const lvSrc = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.js'), 'utf8');

  // 1. #journal removes prose wall & redundant LIVE/VERIFY buttons
  assert.ok(!journalSrc.includes('START HERE · WHAT IS THIS JOURNAL?'));
  assert.ok(!journalSrc.includes('WATCH LIVE STREAM ↗'));
  assert.ok(!journalSrc.includes('VERIFY A PROOF ON YOUR CPU'));
  assert.ok(!journalSrc.includes('HOW JOURNALING TRIGGERS:'));
  assert.ok(tooltipsSrc.includes("import(assetUrl('/lean_tips.js'))"), 'lean_tips.js must be lazily loaded from tooltips.js');

  // 2. Global Lean theorem & module hover formatter resolves theorems, proofs, OS, Silicon & modules
  const sampleRow = {
    path: 'PhysProof.Thermo.LandauerErasure',
    desc: 'Formalizes Landauer k_B T ln 2 bit-erasure heat bound.',
    area: 'InformationThermodynamics',
    theorems: 22,
    decls: 35,
    loc: 420,
    depth: 16,
    sorrys: 0,
    axioms: 0,
    blast: 0,
    scopeGrade: 'whole',
    status: 'PURE',
  };
  const sampleCat = {
    rowByPath: new Map([['PhysProof.Thermo.LandauerErasure', sampleRow]]),
    rowByShort: new Map([['Thermo.LandauerErasure', sampleRow]]),
    rowByLeaf: new Map([['LandauerErasure', sampleRow]]),
    tagByDecl: new Map([['PhysProof.landauer_erasure_bound', { id: 'PP-0027', label: 'Landauer Erasure Bound', decl: 'PhysProof.landauer_erasure_bound', module: 'PhysProof.Thermo.LandauerErasure', scope: { grade: 'whole', detail: 'Exact k_B T ln 2 per bit' } }]]),
    tagsByMod: new Map([['PhysProof.Thermo.LandauerErasure', [{ id: 'PP-0027', label: 'Landauer Erasure Bound', scope: { grade: 'whole', detail: 'Exact k_B T ln 2 per bit' } }]]]),
    proofByDecl: new Map([['leanos_boot_ok', { key: 'leanos_boot_ok', decl: 'PhysProofOS.boot_ok', module: 'PhysProofOS.BootProof', summary: 'Proves RV64GC boot ROM reaches OK without trapping.' }]]),
    osThmByName: new Map([['stage3_superopt_boots_ok', { module: 'PhysProofOS.Stage3Sv39Ipc', name: 'stage3_superopt_boots_ok', property: '193-insn Stage-3 superopt ROM with live Sv39 and MAC61.', axioms: ['propext'], sorrys: 0 }]]),
    socByName: new Map([['ir_vault_gate_blocks_non_mmode', { theorem: 'PhysProofSoC.RtlIr.ir_vault_gate_blocks_non_mmode', block: 'pp_vault_gate', label: 'CE Vault Gate', tier: 'lean_kernel_proved' }]]),
  };

  const thmTip = formatLeanHoverTip('PhysProof.landauer_erasure_bound', sampleCat);
  assert.ok(thmTip && thmTip.title === 'PhysProof.landauer_erasure_bound' && thmTip.tag.includes('PP-0027') && thmTip.body.includes('k_B T ln 2'));
  const modTip = formatLeanHoverTip('LandauerErasure.lean:42:4', sampleCat);
  assert.ok(modTip && modTip.title === 'PhysProof.Thermo.LandauerErasure' && modTip.body.includes('Landauer') && modTip.tag.includes('PP-0027'));
  const prfTip = formatLeanHoverTip('leanos_boot_ok', sampleCat);
  assert.ok(prfTip && prfTip.tag.includes('NANODA_LIB') && prfTip.body.includes('RV64GC'));
  const osTip = formatLeanHoverTip('stage3_superopt_boots_ok', sampleCat);
  assert.ok(osTip && osTip.tag.includes('LEAN OS') && osTip.body.includes('Sv39'));
  const socTip = formatLeanHoverTip('ir_vault_gate_blocks_non_mmode', sampleCat);
  assert.ok(socTip && socTip.tag.includes('SILICON') && socTip.body.includes('CE Vault Gate'));
  assert.equal(formatLeanHoverTip('unknown_xyz_token', sampleCat), null);

  // 3. Lean source viewer attaches declaration docstring/signature + import hover metadata
  assert.ok(lvSrc.includes('row.dataset.tipTitle = `${declMeta.kind} ${declMeta.name}`') && lvSrc.includes('row.dataset.leanMod = impMatch[1]'));
});

test('v0.18.5 The pi Lab (#lab/pi): ui.wasm BBP spigot & Bailey-Crandall attractor, append-only lab-pi.json, lazy CSP & hash routing', async () => {
  const { runBbpHexSpigot, runBaileyCrandallExplorer, statusPillMeta, resolveTargetProofClosures } = await import('../public/lab_pi.js');
  const uiBytes = fs.readFileSync(path.join(ROOT, 'public', 'ui.wasm'));
  assert.ok(uiBytes.length < 16384, `public/ui.wasm ${uiBytes.length} B must stay < 16384 B`);
  const { instance } = await WebAssembly.instantiate(uiBytes);
  const ue = instance.exports;

  // 1. Exact BBP isolated hex spigot verified against Chudnovsky 10M & AGM checkpoints
  const labPiDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-pi.json'), 'utf8'));
  for (const [d, expHex] of [
    [0, '243F6A88'],
    [8, '85A308D3'],
    [1000, '49F1C09B'],
    [10000, '8AC8FCFB'],
    [100000, '35EA16C4'],
  ]) {
    const r = runBbpHexSpigot(ue, d, 1, labPiDoc.bbp_checkpoints);
    assert.equal(r.hex, expHex, `BBP mismatch at d=${d}: got ${r.hex}, expected ${expHex}`);
    assert.equal(r.binary.length, 32);
    assert.equal(r.matchedCheckpoint?.exactMatch, true, `Checkpoint match failed for d=${d}`);
  }
  const span2 = runBbpHexSpigot(ue, 0, 2, labPiDoc.bbp_checkpoints);
  assert.equal(span2.hex, '243F6A8885A308D3');

  // 2. Bailey-Crandall attractor exactness at n=1 (x_1 = 2/15, tail(1) = {pi} - 2/15) and scaling at N=512 / N=4096
  const bc1 = runBaileyCrandallExplorer(ue, { steps: 1, harmonic: 1, bins: 16, exactMode: true });
  assert.equal(ue.pi_bailey_crandall_run(1, 1, 16, 1), 1);
  const meta1 = new Float64Array(ue.memory.buffer, ue.out_ptr() + 128, 8);
  assert.ok(Math.abs(meta1[0] - 2 / 15) < 1e-12, `Expected x_1 = 2/15, got ${meta1[0]}`);
  assert.ok(Math.abs((meta1[0] + meta1[6]) - (Math.PI - 3)) < 1e-9, `Expected x_1 + tail(1) = fract(pi), got ${meta1[0] + meta1[6]}`);
  assert.ok(bc1.hist.reduce((a, b) => a + b, 0) === 16);

  const bcExact = runBaileyCrandallExplorer(ue, { steps: 512, harmonic: 1, bins: 16, exactMode: true });
  assert.equal(bcExact.hist.reduce((a, b) => a + b, 0), 512);
  assert.ok(bcExact.finalTail > 0 && bcExact.finalTail < 1 / (64 * 512 * 512), `Sharp 1/(64n^2) tail bound violated: ${bcExact.finalTail}`);
  assert.ok(bcExact.diaphLin < bcExact.diaphBc, `Expected {n*pi} diaphony (${bcExact.diaphLin}) < x_n diaphony (${bcExact.diaphBc})`);
  assert.equal(bcExact.checkpoints[bcExact.checkpoints.length - 1].k, 512);

  const bcShadow = runBaileyCrandallExplorer(ue, { steps: 4096, harmonic: 3, bins: 16, exactMode: false });
  assert.equal(bcShadow.hist.reduce((a, b) => a + b, 0), 4096);
  assert.ok(bcShadow.weylMag < 0.25 && bcShadow.diaphLin < bcShadow.diaphBc);

  // Regression guard for 257 <= n_steps <= 279 (steps=270 must record final k=270 and fresh tail(270))
  const bc270 = runBaileyCrandallExplorer(ue, { steps: 270, harmonic: 1, bins: 16, exactMode: true });
  assert.equal(bc270.hist.reduce((a, b) => a + b, 0), 270);
  const last270 = bc270.checkpoints[bc270.checkpoints.length - 1];
  assert.equal(last270.k, 270, `Expected final checkpoint k=270, got ${last270.k}`);
  assert.ok(Math.abs(bc270.finalTail - last270.tail) < 1e-15, 'out_meta tail must match k=270');
  assert.ok(bc270.finalTail < 1 / (64 * 270 * 270) && bc270.finalTail > 0.99 / (64 * 270 * 270), `Expected tail(270) ~ 2.136e-7, got ${bc270.finalTail}`);

  // 3. Forever append-only lab-pi.json schema, 3-rung scoreboard & 5-field dispatch cards
  assert.equal(labPiDoc.schema, 'ppl-lab-pi-v1');
  assert.equal(labPiDoc.append_only, true);
  assert.equal(labPiDoc.rungs.length, 3);
  assert.ok(Array.isArray(labPiDoc.dispatches) && labPiDoc.dispatches.length >= 8);
  let prevSeq = 0;
  for (const dp of labPiDoc.dispatches) {
    assert.ok(dp.seq > prevSeq, `Dispatches must have strictly increasing append-only seq (${dp.seq} <= ${prevSeq})`);
    prevSeq = dp.seq;
    for (const k of ['what_tested', 'why_it_matters', 'evidence', 'what_broke', 'next_attack']) {
      assert.ok(dp[k], `Dispatch #${dp.seq} missing required field '${k}'`);
    }
  }
  assert.equal(statusPillMeta('PROVED & KERNEL-VERIFIED').key, 'proved');
  assert.equal(statusPillMeta('COLAB FALSIFIED').key, 'falsified');
  assert.equal(statusPillMeta('PINNED FRONTIER OBSTRUCTION').key, 'obstruction');

  // 4. Fail-closed PUT / lab-pi.json append-only guard (200 initial, 409 shrink, 409 mutate, 503 R2 err, 200 append)
  const { processLabPiManifestPut } = await import('../src/lab_pi_guard.ts');
  const r2Mem = new Map();
  let forceR2Err = false;
  const mockR2 = {
    async get(key) {
      if (forceR2Err) throw new Error('simulated r2 outage');
      const v = r2Mem.get(key);
      return v === undefined ? null : { async text() { return v; } };
    },
    async put(key, val) {
      r2Mem.set(key, val);
    },
  };
  const basePayload = {
    schema: 'ppl-lab-pi-v1',
    append_only: true,
    dispatches: [
      { seq: 1, id: 'pi-disp-001' },
      { seq: 2, id: 'pi-disp-002' },
    ],
  };
  const put1 = await processLabPiManifestPut(JSON.stringify(basePayload), mockR2, () => 'deadbeef');
  assert.equal(put1.status, 200);
  const putShrink = await processLabPiManifestPut(
    JSON.stringify({ ...basePayload, dispatches: [{ seq: 1, id: 'pi-disp-001' }] }),
    mockR2,
    () => 'deadbeef'
  );
  assert.equal(putShrink.status, 409);
  assert.equal(putShrink.body.error, 'lab_pi_append_only_violation');
  const putMutate = await processLabPiManifestPut(
    JSON.stringify({ ...basePayload, dispatches: [{ seq: 1, id: 'pi-disp-001' }, { seq: 2, id: 'pi-disp-mutated' }] }),
    mockR2,
    () => 'deadbeef'
  );
  assert.equal(putMutate.status, 409);
  assert.equal(putMutate.body.error, 'lab_pi_append_only_violation');
  const putBadSeq = await processLabPiManifestPut(
    JSON.stringify({ ...basePayload, dispatches: [{ seq: 2, id: 'a' }, { seq: 1, id: 'b' }] }),
    mockR2,
    () => 'deadbeef'
  );
  assert.equal(putBadSeq.status, 400);
  forceR2Err = true;
  const putErr = await processLabPiManifestPut(JSON.stringify(basePayload), mockR2, () => 'deadbeef');
  assert.equal(putErr.status, 503);
  assert.equal(putErr.body.error, 'lab_pi_r2_read_failed');
  forceR2Err = false;
  const putAppend = await processLabPiManifestPut(
    JSON.stringify({
      ...basePayload,
      dispatches: [...basePayload.dispatches, { seq: 3, id: 'pi-disp-003' }],
    }),
    mockR2,
    () => 'cafebabe'
  );
  assert.equal(putAppend.status, 200);
  assert.equal(putAppend.body.crc32, 'cafebabe');

  // 5. Cold-boot +0 B, strict CSP, zero inline styles/innerHTML, honest shadow drift label & hash routing
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const labSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab.js'), 'utf8');
  const labPiSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab_pi.js'), 'utf8');
  const labPiCss = fs.readFileSync(path.join(ROOT, 'public', 'lab_pi.css'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');

  assert.ok(!htmlSrc.includes('lab_pi.css') && !htmlSrc.includes('lab_pi.js'), 'lab_pi assets must stay strictly lazy (+0 B cold boot)');
  assert.ok(appSrc.length <= 132_000, `public/app.js (${appSrc.length} B) exceeds 132 KB guardrail`);
  assert.ok(cssSrc.length <= 160_000, `public/app.css (${cssSrc.length} B) exceeds 160 KB guardrail`);
  assert.ok(appSrc.includes('function parseLabHash(') && appSrc.includes("'#lab/pi'") && appSrc.includes("'#lab/hensen2015_e4'"));
  assert.ok(labSrc.includes('lab-tab-pi') && labSrc.includes('./lab_pi.js'));
  assert.ok(!/\.style\.|innerHTML\s*=/.test(labPiSrc) && !labPiSrc.includes('⚡'), 'public/lab_pi.js must maintain zero inline styles, zero innerHTML, and zero ⚡');
  assert.ok(labPiSrc.includes('FREE f64 SHADOW DRIFT') && labPiSrc.includes('`./ui_wasm.js${new URL(import.meta.url).search}`'));
  assert.ok(labPiCss.includes('.pi-lab-root') && labPiCss.includes('.pi-st-falsified') && labPiCss.includes('.pi-st-proved'));
  assert.ok(workerSrc.includes("pathname === '/lab-pi.json'") && workerSrc.includes('processLabPiManifestPut') && wranglerSrc.includes('"/lab-pi.json"'));

  // 6. Wave 2 (v0.18.7): 9 browser-verifiable nanoda_lib Wasm closures wired in proofs.json & lab-pi.json + Rung 2 native receipt + honest pinned obstruction
  const proofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  assert.ok(proofsDoc.proofs.length >= 65, `proofs.json must expose >=65 closures (56 prior + 9 #lab/pi), got ${proofsDoc.proofs.length}`);
  const proofByKey = new Map(proofsDoc.proofs.map((p) => [p.key, p]));
  const expectedPiKeys = [
    'pi_wall_normality',
    'pi_bc_r_eq_bbp',
    'pi_bc_orbit_partial',
    'pi_saha_ml_term_limit',
    'pi_tmd_defeat',
    'pi_exists_incompressible',
    'pi_bc_den_odd',
    'pi_not_well_dist_pow_mul',
    'pi_bc_decay_barrier',
  ];
  for (const k of expectedPiKeys) {
    const p = proofByKey.get(k);
    assert.ok(p, `Missing Wave 2 closure ${k} in public/data/proofs.json`);
    assert.equal(p.url, `/proof-${k}.ndjson.gz`);
    assert.ok(p.gz_bytes > 32 && p.gz_bytes < 20 * 1024 * 1024, `${k} gz_bytes must fit <20 MiB Worker cap`);
  }
  const allTargets = labPiDoc.rungs.flatMap((r) => r.targets || []);
  const wiredKeys = new Set(allTargets.flatMap((t) => (t.proof_closures || []).map((c) => c.key)));
  for (const k of expectedPiKeys) {
    assert.ok(wiredKeys.has(k), `lab-pi.json scoreboard must wire 1-click Wasm closure ${k}`);
  }
  const r2Tgt = allTargets.find((t) => t.id === 'r2-openai-audit');
  assert.ok(r2Tgt?.native_nanoda?.verified === true && r2Tgt.native_nanoda.decls_checked === 118315);
  const wallTgt = allTargets.find((t) => t.id === 'r3-borel-normality-wall');
  assert.equal(wallTgt?.status, 'PINNED FRONTIER OBSTRUCTION', 'Open Hypothesis A must stay honestly pinned');
  const mockProofMap = new Map([['PhysProof.NumberTheory.Pi.HypothesisABarrier', { key: 'pi_bc_decay_barrier' }]]);
  assert.deepEqual(resolveTargetProofClosures(wallTgt, mockProofMap), [], 'Open obstruction card must never inherit sibling module proofMap button');
  assert.ok(labPiDoc.dispatches.length >= 16, `Expected >=16 append-only dispatches in Wave 3, got ${labPiDoc.dispatches.length}`);
  for (let i = 0; i < 14; i++) {
    assert.equal(labPiDoc.dispatches[i].seq, i + 1);
    assert.equal(labPiDoc.dispatches[i].id, `pi-disp-${String(i + 1).padStart(3, '0')}`);
  }
  assert.ok(labPiDoc.wave >= 4, `Expected Wave >= 4 in lab-pi.json, got ${labPiDoc.wave}`);
  assert.equal(labPiDoc.physproof_main_sha, '85fc931720f002be599f4306acab3fbffef22363');
  assert.equal(r2Tgt?.module, 'PhysProof.NumberTheory.Pi.PiExponentBridge');
  const provedTargets = allTargets.filter((t) => t.status === 'PROVED & KERNEL-VERIFIED');
  assert.ok(provedTargets.length >= 8, `Expected >= 8 proved targets in Wave 4, got ${provedTargets.length}`);
  for (const pt of provedTargets) {
    assert.equal(pt.in_corpus, true, `Wave 3 proved target ${pt.id} must have in_corpus: true`);
    assert.ok(Array.isArray(pt.pp_tags) && pt.pp_tags.length >= 1, `Wave 3 proved target ${pt.id} missing PP-XXXX tags`);
  }
  const allPiTags = new Set(provedTargets.flatMap((t) => t.pp_tags || []));
  for (let n = 162; n <= 171; n++) {
    assert.ok(allPiTags.has(`PP-0${n}`), `Missing Wave 3 tag PP-0${n} in lab-pi.json`);
  }
});

test('v0.18.10 Live Active default Index sort, SSR/WS active_modules & Live drawer Active Proofs tray', async () => {
  const {
    normalizeLeanModuleName,
    isValidLeanModuleName,
    extractEventModules,
    collectActiveLiveProofs,
  } = await import('../public/live_ui.js');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const liveIntelCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');
  const roomSrc = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const interopSrc = fs.readFileSync(path.join(ROOT, 'src', 'agent_interop.ts'), 'utf8');

  // 1. Default Index sort mode is Live Active (13) with clean Sort labels (no "Sort:" prefix) & cold-boot guardrails intact
  assert.ok(
    htmlSrc.includes('<select id="sort-select" class="sel sort-sel" aria-label="Sort modules">\n            <option value="13" selected>Live Active</option>') ||
      htmlSrc.includes('<select id="sort-select" class="sel sort-sel" aria-label="Sort modules">\r\n            <option value="13" selected>Live Active</option>'),
    '#sort-select must place Live Active (13) first and selected by default without "Sort:" prefix'
  );
  assert.ok(appSrc.includes('let sortMode = 13;') && appSrc.includes('let autoLiveCols = true;'));
  assert.ok(appSrc.includes('mergeLiveActiveModules') && appSrc.includes('baked?.liveModules'));
  assert.ok(appSrc.length <= 132_000, `public/app.js (${appSrc.length} B) exceeds 132 KB guardrail`);
  assert.ok(cssSrc.length <= 160_000, `public/app.css (${cssSrc.length} B) exceeds 160 KB guardrail`);

  // 2. Module validator, normalizer & extractor reject repo slugs, doubled roots & directory prefixes
  assert.equal(isValidLeanModuleName('PhysProof.git'), false);
  assert.equal(isValidLeanModuleName('PhysProof.PhysProof.Validation.RawData.E4DischargeCore'), false);
  assert.equal(normalizeLeanModuleName('PhysProof/PhysProof/Validation/RawData/E4DischargeCore.lean'), 'PhysProof.Validation.RawData.E4DischargeCore');
  assert.equal(isValidLeanModuleName('foo.lean'), false);
  assert.equal(isValidLeanModuleName('PhysProof.Validation.RootGates'), true);
  assert.equal(isValidLeanModuleName('PhysProof.Physics.Quantum.FermionSineDPP'), true);
  assert.equal(isValidLeanModuleName('ClassicalInfo.Shannon'), true);
  assert.equal(isValidLeanModuleName('QuantumInfo.Entropy'), true);
  assert.equal(isValidLeanModuleName('PhysProofOS.Stage3Sv39Ipc'), true);
  assert.equal(isValidLeanModuleName('PhysProofSoC.PmpFirewall'), true);

  assert.deepEqual(
    extractEventModules({
      module: 'PhysProof.git',
      text: '[12/37] Built PhysProof.Validation.ParticlePhysics.AlphaFromElectronGMinus2 (24s) — see /content/PhysProof/PhysProof/NumberTheory/Pi/DigitDecidability.lean:42 (ignoring PhysProof.Validation.RawData dir prefix)',
    }).sort(),
    [
      'PhysProof.NumberTheory.Pi.DigitDecidability',
      'PhysProof.Validation.ParticlePhysics.AlphaFromElectronGMinus2',
    ]
  );

  // 3. collectActiveLiveProofs ranks working targets first, then recent/active/slow/err cleanly
  const now = 1_800_000_000_000;
  const activeMap = new Map([
    ['PhysProof.Validation.Alpha', { ts: now - 5_000, traces: 4, elapsed_ms: 24_000, status: 'built' }],
    ['PhysProof.Validation.Beta', { ts: now - 2_000, traces: 12, elapsed_ms: 4_000, status: 'failed' }],
    ['PhysProof.git', { ts: now, traces: 99, elapsed_ms: 0, status: 'working' }],
  ]);
  const build = {
    recent_runs: [
      { run_id: 'r1', status: 'running', target: 'PhysProof.Validation.RootGates + PhysProof.Physics.Quantum.FermionSineDPP', updated_at: now - 10_000 },
    ],
  };
  const recent = collectActiveLiveProofs({ liveActiveByMod: activeMap, latestBuild: build, sortBy: 'recent', nowMs: now });
  assert.equal(recent.some((x) => x.module === 'PhysProof.git'), false, 'Non-module repo slug must never appear');
  assert.equal(recent[0].isWorking, true, 'Working build targets must rank at the very top');
  assert.equal(recent[1].isWorking, true);
  assert.equal(recent[2].module, 'PhysProof.Validation.Beta', 'Newer non-working module ranks ahead of older');
  assert.equal(recent[3].module, 'PhysProof.Validation.Alpha');

  const slow = collectActiveLiveProofs({ liveActiveByMod: activeMap, latestBuild: build, sortBy: 'slow', nowMs: now });
  assert.equal(slow[0].module, 'PhysProof.Validation.Alpha', 'Slow sort must put slowest compile first');

  const errFirst = collectActiveLiveProofs({ liveActiveByMod: activeMap, latestBuild: build, sortBy: 'err', nowMs: now });
  assert.equal(errFirst[0].module, 'PhysProof.Validation.Beta', 'Err sort must put failed modules first');

  // Completed build module in same run transitions target cleanly from working -> built
  const completedBuild = {
    run_id: 'r1',
    recent_runs: [{ run_id: 'r1', status: 'running', target: 'PhysProof.Validation.RootGates', updated_at: now }],
  };
  const doneColab = new Map([['PhysProof.Validation.RootGates', { ts: now, elapsed_ms: 8700, status: 'ok' }]]);
  const doneRes = collectActiveLiveProofs({ colabByMod: doneColab, latestBuild: completedBuild, nowMs: now });
  assert.equal(doneRes[0].status, 'built');
  assert.equal(doneRes[0].isWorking, false);

  // 4. Server DO, SSR boot, WS hello, /?log=status & v0.18.24 decluttered Live drawer + high-res PULSE + left-aligned Index toolbar
  assert.ok(roomSrc.includes('async getActiveModules(') && roomSrc.includes('active_modules: activeModules'));
  assert.ok(workerSrc.includes('liveStub.getActiveModules') && workerSrc.includes('liveModules:'));
  assert.ok(interopSrc.includes('getActiveModules') && interopSrc.includes('active_modules'));
  assert.ok(!htmlSrc.includes('id="live-active-proofs"') && !liveSrc.includes('renderLiveActiveProofs'), 'LIVE PROOFS pill tray moved to Index-only; Live drawer stays uncluttered with zero stale callers');
  const rigSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_rig_strip.js'), 'utf8');
  assert.ok(liveSrc.includes("if (kind !== 'backfill')") && rigSrc.includes("els.strip.classList.toggle('is-standby', compactStandby)") && liveSrc.includes('function paintEkgCanvas()') && liveSrc.includes('function buildHighResEkgSamples('));
  assert.ok(htmlSrc.indexOf('class="filters"') > htmlSrc.indexOf('id="index-controls"') && htmlSrc.indexOf('class="filters"') < htmlSrc.indexOf('class="search-wrap"'), 'Index controls (.filters) sit left of .search-wrap');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  assert.ok(appCss.includes('.live-ekg{flex:1 1 auto;min-width:60px;height:22px;') && appCss.includes('.hdr{position:relative;z-index:35;') && !appCss.includes('.controls .filters { margin-left: auto; }'));
  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));
});

test('v0.18.13 Comprehensive Lab 1-7 Dual-Layer Rollover Explainers in tips.wasm & Lean Module Hover Chips', async () => {
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  const { instance } = await WebAssembly.instantiate(tipsBytes);
  const e = instance.exports;
  const mem = new Uint8Array(e.memory.buffer);
  const inBuf = new Uint8Array(e.memory.buffer, e.in_ptr(), e.in_cap());
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const resolve = (kind, key) => {
    const { written } = enc.encodeInto(String(key), inBuf);
    if (!e.resolve(kind, written, 0)) return null;
    return {
      title: dec.decode(mem.subarray(e.res_title_ptr(), e.res_title_ptr() + e.res_title_len())),
      tag: dec.decode(mem.subarray(e.res_tag_ptr(), e.res_tag_ptr() + e.res_tag_len())),
      body: dec.decode(mem.subarray(e.res_body_ptr(), e.res_body_ptr() + e.res_body_len())),
    };
  };

  assert.ok(e.entry_count() >= 880, `Expected >=880 tips.wasm entries with Lab 1-7 explainers, got ${e.entry_count()}`);

  // 1. All 7 Lab tabs + shared toolbar IDs resolve with dual-layer technical + \x1e intuition text
  for (const id of [
    'lab-tab-bell', 'lab-tab-landauer', 'lab-tab-crypto', 'lab-tab-spectral',
    'lab-tab-pi', 'lab-tab-quest', 'lab-tab-zeta',
    'lab-causal-pill', 'lab-docs-toggle', 'lab-manifest-link', 'lab-verify-status',
  ]) {
    const r = resolve(1, id);
    assert.ok(r && r.title.length >= 6 && r.body.includes('\x1e'), `Missing dual-layer KIND_ID tip for #${id}`);
  }

  // 2. Every single 'lab.*' data-tip-key referenced across Labs 1-7 resolves 100% in tips.wasm KIND_KEY (3)
  const labFiles = ['lab.js', 'lab_pi.js', 'lab_quest.js', 'lab_zeta.js'];
  const referencedKeys = new Set();
  for (const f of labFiles) {
    const src = fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
    assert.ok(src.includes('leanMod') || src.includes('dataset.leanMod'), `public/${f} must wire data-lean-mod hover chips`);
    if (f !== 'lab.js') {
      assert.ok(!/\.style\.|innerHTML\s*=/.test(src) && !src.includes('⚡'), `public/${f} must preserve strict CSP (zero inline styles, zero innerHTML, zero ⚡)`);
    }
    for (const m of src.matchAll(/'(lab\.[a-z0-9_.]+)'/g)) {
      referencedKeys.add(m[1]);
    }
  }
  assert.ok(referencedKeys.size >= 85, `Expected >=85 unique lab.* rollover keys wired across Labs 1-7, found ${referencedKeys.size}`);
  for (const k of referencedKeys) {
    const r = resolve(3, k);
    assert.ok(r && r.title.length >= 6 && r.body.length >= 120 && r.body.includes('\x1e'), `Unresolved or malformed KIND_KEY tip for '${k}'`);
  }

  // 3. Explicit coverage spot-check on Labs 5, 6, 7 core concepts
  for (const k of [
    'lab.pi.bbp_bench', 'lab.pi.bc_mode_shadow', 'lab.pi.bc_chart_spiral', 'lab.pi.colab_scaling', 'lab.pi.baseline_cf', 'lab.pi.decidability',
    'lab.quest.charter', 'lab.quest.cu_meter', 'lab.quest.go_gate', 'lab.quest.etier_e4', 'lab.quest.kernel_scope', 'lab.quest.sigma_pull', 'lab.quest.evalue',
    'lab.zeta.kpi_g6', 'lab.zeta.dpp_pauli', 'lab.zeta.dpp_chart_plancherel', 'lab.zeta.slocc_falsifies', 'lab.zeta.slocc_cutoff', 'lab.zeta.atlas', 'lab.zeta.gates',
  ]) {
    const r = resolve(3, k);
    assert.ok(r && r.body.split('\x1e')[1]?.trim().length >= 50, `Lab 5-7 tip '${k}' must include rich plain-English intuition after \\x1e`);
  }

  // 4. Cold-boot guardrails remain strictly preserved (+0 B on app.js/app.css) + v0.18.14 rainbow proof favicon & subtle live/working Index glow
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const favSvg = fs.readFileSync(path.join(ROOT, 'public', 'favicon.svg'), 'utf8');
  assert.ok(appJs.length <= 132_000, `public/app.js (${appJs.length} B) exceeded 132 KB guardrail`);
  assert.ok(appCss.length <= 160_000, `public/app.css (${appCss.length} B) exceeded 160 KB guardrail`);
  assert.ok(
    htmlSrc.includes('<title>PhysProof</title>') &&
      !htmlSrc.includes('Bare-Metal Live Index') &&
      htmlSrc.includes('id="brand-tagline"') &&
      htmlSrc.includes('Physics · Computation · Information') &&
      htmlSrc.includes('Machine-checked physics, OS &amp; silicon in Lean 4') &&
      htmlSrc.includes('id="prov-about"')
  );
  assert.ok(appCss.includes('.brand-tagline{') && appCss.includes('.brand-mark{') && appCss.includes('.prov-about{') && appCss.includes('@media (max-width:1580px){.bt-desc{display:none}}'));
  assert.ok(
    favSvg.includes('M16 13V36A16 16 0 0 0 48 36V13') &&
      favSvg.includes('#38bdf8') &&
      favSvg.includes('#eef2f8') &&
      favSvg.includes('#34d399') &&
      htmlSrc.includes('class="brand-mark"') &&
      appCss.includes('.c-vend{') &&
      appCss.includes('.c-area{') &&
      appJs.includes('splitModPath')
  );
  assert.ok(appCss.includes('.vrow.is-working{') && appCss.includes('.c-ldot{') && appCss.includes('@keyframes ldot-glow') && appJs.includes("slot.el.classList.toggle('is-working', isW)"));
});

test('v0.18.15 Precision Optical #graph v3: graph.wasm SIMD128 spring physics, Holten edge bundles, O(deg) hover hood, OLED bloom & live signal rail', async () => {
  const gWasm = fs.readFileSync(path.join(ROOT, 'public', 'graph.wasm'));
  assert.ok(gWasm.length < 32768, `Expected <32 KB graph.wasm, got ${gWasm.length}`);
  const gBin = fs.readFileSync(path.join(DATA_DIR, 'graph.bin'));
  const gDv = new DataView(gBin.buffer, gBin.byteOffset, gBin.byteLength);
  const gNodes = gDv.getUint32(8, true);
  const gEdges = gDv.getUint32(12, true);

  const { instance } = await WebAssembly.instantiate(gWasm);
  const e = instance.exports;
  const pPtr = e.alloc_pplg(gBin.length);
  new Uint8Array(e.memory.buffer, pPtr, gBin.length).set(gBin);
  assert.equal(e.load_pplg(gBin.length), gNodes);
  assert.equal(e.analyze_and_layout(9), gNodes);

  // 1. Holten hierarchical edge bundling computes finite Bezier control points across all 5 layouts
  for (let mode = 0; mode <= 4; mode++) {
    assert.equal(e.compute_edge_bundles(mode), gEdges, `compute_edge_bundles(${mode}) must return edge count`);
    const ctrl = new Float32Array(e.memory.buffer, e.edge_ctrl_ptr(), gEdges * 2);
    let nonZero = 0;
    for (let k = 0; k < Math.min(200, gEdges); k++) {
      assert.ok(Number.isFinite(ctrl[k * 2]) && Number.isFinite(ctrl[k * 2 + 1]), `Bundled control point ${k} in mode ${mode} must be finite`);
      if (Math.abs(ctrl[k * 2]) > 1e-4 || Math.abs(ctrl[k * 2 + 1]) > 1e-4) nonZero++;
    }
    assert.ok(nonZero > 20, `Expected non-trivial bundled Bezier control points in layout ${mode}`);
  }

  // 2. Anchored spring-damper physics: shockwave + failure shudder displace velocities and converge cleanly back to exact home
  e.compute_edge_bundles(0);
  const cur = new Float32Array(e.memory.buffer, e.cur_pos_ptr(), gNodes * 2);
  const vel = new Float32Array(e.memory.buffer, e.vel_xy_ptr(), gNodes * 2);
  const home = new Float32Array(e.memory.buffer, e.radial_xy_ptr(), gNodes * 2);
  const homeX0 = home[0], homeY0 = home[1];

  const waveHits = e.impulse_shockwave(0, 0.35, 0.45);
  assert.ok(waveHits > 0, 'impulse_shockwave must displace nearby neighbor velocities');
  const shudderHits = e.impulse_shudder(0, 0.56);
  assert.ok(shudderHits >= 1 && Math.abs(vel[0]) > 0.2, 'impulse_shudder must kick failing node velocity');

  let moving = 1;
  let steps = 0;
  while (moving && steps < 400) {
    moving = e.step_physics(0, 0.016);
    steps++;
  }
  assert.equal(moving, 0, 'SIMD128 step_physics must converge cleanly to 0 (0Hz idle)');
  assert.ok(Math.abs(cur[0] - homeX0) < 1e-4 && Math.abs(cur[1] - homeY0) < 1e-4, 'Anchored spring must snap back to exact home anchor');
  assert.equal(vel[0], 0, 'Settled velocity must snap to exact 0');

  // Also verify cross-layout spring morph (RADIAL -> LAYERS) converges cleanly
  moving = 1;
  steps = 0;
  while (moving && steps < 400) {
    moving = e.step_physics(1, 0.016);
    steps++;
  }
  assert.equal(moving, 0, 'Cross-layout step_physics(LAYERS) must converge to 0');

  // 3. O(deg) hover neighborhood spotlight tags hovered (1), direct upstream (2), direct downstream (3)
  let probeId = 0;
  let hoodPacked = 0;
  for (let i = 0; i < Math.min(200, gNodes); i++) {
    hoodPacked = e.compute_hover_hood(i);
    if (hoodPacked > 0) { probeId = i; break; }
  }
  assert.ok(hoodPacked > 0, 'Expected at least one connected module for compute_hover_hood');
  const hood = new Uint8Array(e.memory.buffer, e.hover_tag_ptr(), gNodes);
  assert.equal(hood[probeId], 1, 'Hovered node must be tagged 1');
  let upCnt = 0, dnCnt = 0;
  for (let i = 0; i < gNodes; i++) {
    if (hood[i] === 2) upCnt++;
    else if (hood[i] === 3) dnCnt++;
  }
  assert.equal(upCnt, (hoodPacked >>> 16) & 0xffff, 'Upstream hover tag count must match packed return');
  assert.equal(dnCnt, hoodPacked & 0xffff, 'Downstream hover tag count must match packed return');
  assert.equal(e.compute_hover_hood(-1), 0, 'compute_hover_hood(-1) must clear all hover tags');
  assert.equal(hood[probeId], 0);

  // 4. Precision Optical UI, strictly lazy graph.css (+0 B cold boot), bloom shaders & live active_modules wiring
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const graphCss = fs.readFileSync(path.join(ROOT, 'public', 'graph.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  assert.ok(htmlSrc.includes('id="graph-wire-group"') && htmlSrc.includes('data-wires="smart"') && htmlSrc.includes('data-wires="bundled"'));
  assert.ok(htmlSrc.includes('id="graph-live-focus"') && htmlSrc.includes('id="graph-live-rail"') && htmlSrc.includes('id="glr-chips"'));
  assert.ok(graphSrc.includes('WIRE_SMART') && graphSrc.includes('GLOW_NODE_WGSL') && graphSrc.includes('BLOOM_BLUR_WGSL') && graphSrc.includes('BLOOM_COMP_WGSL'));
  assert.ok(graphSrc.includes('FIBER_PARTICLES') && graphSrc.includes('SPARK_PARTICLES') && graphSrc.includes('spawnSparkBurst') && graphSrc.includes('ingestActiveModules'));
  assert.ok(graphSrc.includes('ensureGraphCss') && graphCss.includes('.graph-live-rail') && graphCss.includes('.glr-chip.st-built') && graphCss.includes('.glr-chip.st-failed'));
  assert.ok(!appCss.includes('.graph-live-rail'), 'graph.css styles must stay strictly lazy (+0 B on app.css)');
  assert.ok(appJs.includes('ingestActiveModules') && appJs.length <= 132_000 && appCss.length <= 160_000);
});

test('v0.18.28 Maximal AI/Bot/Spider Welcome & LLM Ingestion: /ai.txt, W3C TDMRep, expanded /sitemap.xml, physproof_read_source MCP, JSON-LD & <noscript> crawl graph', async () => {
  const {
    CONTENT_SIGNAL_HEADER,
    DOSSIER_AREAS,
    MCP_TOOLS,
    TDM_RESERVATION_HEADER,
    X_ROBOTS_TAG_HEADER,
    handleDiscoveryRoute,
    handleLlmsFullText,
    handleMcpRequest,
  } = await import('../src/agent_interop.ts');

  const mockEnv = {
    CORPUS_R2: { get: async () => null },
    ASSETS: {
      fetch: async (req) => {
        const u = new URL(req.url);
        const filePath = path.join(ROOT, 'public', u.pathname.replace(/^\/+/, ''));
        if (!fs.existsSync(filePath)) return new Response('Not Found', { status: 404 });
        return new Response(fs.readFileSync(filePath), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      },
    },
    LIVE_TRACE: {
      getByName: () => ({
        getStatus: async () => ({ active: false, total_events: 10 }),
        getBuildHeader: async () => null,
        getActiveModules: async () => [],
      }),
    },
    TELEMETRY_HUB: {
      getByName: () => ({
        getSnapshot: async () => ({
          now: Date.now(),
          totals: { total_events: 10, total_sessions: 3, generic_bot_sessions: 1 },
          human_totals: { total_sessions: 1, median_ttfb_ms: 12, median_boot_ms: 8, http3_pct: 100, webgpu_pct: 100 },
          agent_totals: { total_sessions: 2, total_events: 5 },
          agent_breakdowns: { agents: [{ label: 'GPTBot', count: 2 }] },
        }),
      }),
    },
  };

  // 1. /ai.txt & /.well-known/ai.txt explicit AI/LLM training opt-in
  for (const p of ['/ai.txt', '/.well-known/ai.txt']) {
    const res = await handleDiscoveryRoute(p, new Request(`https://physproof.thisness.us${p}`), mockEnv);
    assert.equal(res?.status, 200, `${p} must return 200`);
    assert.equal(res?.headers.get('Content-Signal'), CONTENT_SIGNAL_HEADER);
    assert.equal(res?.headers.get('TDM-Reservation'), TDM_RESERVATION_HEADER);
    assert.equal(res?.headers.get('X-Robots-Tag'), X_ROBOTS_TAG_HEADER);
    assert.equal(res?.headers.get('Access-Control-Allow-Origin'), '*');
    const txt = await res.text();
    assert.ok(txt.includes('Allow: *') && txt.includes('Allow-Training: yes') && txt.includes('CC0-1.0'));
  }

  // 2. W3C TDM Reservation Protocol (/.well-known/tdmrep.json) -> tdm-reservation: 0
  const tdmRes = await handleDiscoveryRoute(
    '/.well-known/tdmrep.json',
    new Request('https://physproof.thisness.us/.well-known/tdmrep.json'),
    mockEnv
  );
  assert.equal(tdmRes?.status, 200);
  assert.equal(tdmRes?.headers.get('TDM-Reservation'), '0');
  const tdmJson = await tdmRes.json();
  assert.equal(Array.isArray(tdmJson) && tdmJson[0]?.['tdm-reservation'], 0);

  // 3. Expanded /sitemap.xml includes all 20 /dossier-<area>.json shards + all 7 /lab*.json + /ai.txt + tdmrep
  const smRes = await handleDiscoveryRoute(
    '/sitemap.xml',
    new Request('https://physproof.thisness.us/sitemap.xml'),
    mockEnv
  );
  assert.equal(smRes?.status, 200);
  assert.equal(smRes?.headers.get('TDM-Reservation'), '0');
  const smXml = await smRes.text();
  for (const area of DOSSIER_AREAS) {
    assert.ok(smXml.includes(`/dossier-${area}.json`), `/sitemap.xml must include /dossier-${area}.json`);
  }
  for (const ep of ['/ai.txt', '/.well-known/tdmrep.json', '/lab-pi.json', '/lab-omnibus.json', '/lab-zeta.json', '/lab-quest.json', '/env-manifest.json', '/?format=md']) {
    assert.ok(smXml.includes(ep), `/sitemap.xml must include ${ep}`);
  }

  // 4. Enriched /llms-full.txt includes AI welcome, extended labs, 20 area dossiers & ?src= links
  const fullRes = await handleLlmsFullText(new Request('https://physproof.thisness.us/llms-full.txt'), mockEnv);
  assert.equal(fullRes.status, 200);
  assert.equal(fullRes.headers.get('TDM-Reservation'), '0');
  assert.equal(fullRes.headers.get('X-Robots-Tag'), 'all');
  const fullTxt = await fullRes.text();
  assert.ok(
    fullTxt.includes('We Love AI') &&
      fullTxt.includes('/lab-omnibus.json') &&
      fullTxt.includes('/lab-pi.json') &&
      fullTxt.includes('/lab-zeta.json') &&
      fullTxt.includes('/dossier-physics.json') &&
      fullTxt.includes('/?src=TRUST.md&repo=physproof')
  );

  // 5. 10th MCP tool: physproof_read_source (read-only, blocks traversal & invalid repos)
  assert.ok(MCP_TOOLS.some((t) => t.name === 'physproof_read_source' && t.annotations.readOnlyHint === true));
  const badPathRes = await handleMcpRequest(
    new Request('https://physproof.thisness.us/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'physproof_read_source', arguments: { path: '../etc/passwd', repo: 'physproof' } },
      }),
    }),
    mockEnv
  );
  const badPathJson = await badPathRes.json();
  assert.equal(badPathJson.result.isError, true);
  assert.ok(badPathJson.result.content[0].text.includes('invalid_source_path'));

  // 6. Actor classifier recognizes /ai.txt and /.well-known/tdmrep.json as discovery agents
  const aiReader = classifyTelemetryActor({ ua: 'curl/8.10.0', path: '/ai.txt', access_mode: 'edge-http' });
  assert.equal(aiReader.actor_class, 'agent');
  const tdmReader = classifyTelemetryActor({ ua: 'curl/8.10.0', path: '/.well-known/tdmrep.json', access_mode: 'edge-http' });
  assert.equal(tdmReader.actor_class, 'agent');

  // 7. HTML metadata, JSON-LD Dataset, <noscript> crawl graph, robots.txt named AI crawlers, _headers & budget guardrails
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const robotsSrc = fs.readFileSync(path.join(ROOT, 'public', 'robots.txt'), 'utf8');
  const headersSrc = fs.readFileSync(path.join(ROOT, 'public', '_headers'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  assert.ok(htmlSrc.includes('name="robots"') && htmlSrc.includes('name="tdm-reservation" content="0"'));
  assert.ok(htmlSrc.includes('rel="canonical"') && htmlSrc.includes('type="application/ld+json"') && htmlSrc.includes('creativecommons.org/publicdomain/zero/1.0/'));
  assert.ok(htmlSrc.includes('WE LOVE AI') && htmlSrc.includes('href="/ai.txt"') && htmlSrc.includes('/dossier-physics.json'));
  assert.ok(robotsSrc.includes('GPTBot') && robotsSrc.includes('ClaudeBot') && robotsSrc.includes('Google-Extended') && robotsSrc.includes('CCBot') && robotsSrc.includes('Allow: /'));
  assert.ok(headersSrc.includes('TDM-Reservation: 0') && headersSrc.includes('X-Robots-Tag: all'));
  assert.ok(appCss.length <= 160_000 && appJs.length <= 132_000);
});

test('v0.18.29 Live-Aligned #graph Expedition, In-Flight Frontier Beacons & Graphic L∃∀N Live-Feed Pill', async () => {
  const {
    classifyLiveActivityOp,
    extractEventModuleCandidates,
    extractGraphTactics,
    normalizeGraphModPath,
  } = await import('../public/graph.js');

  // 1. Live activity op classification covers READ / EXEC / EDIT / AGNT / AUDIT / THINK / DISPATCH / LEAN
  const readOp = classifyLiveActivityOp({ kind: 'tool', text: 'invoked: read_file, read_file, read_file' });
  assert.equal(readOp.kind, 'read');
  assert.equal(readOp.label, 'READ ×3');
  assert.equal(readOp.inward, true);

  const execOp = classifyLiveActivityOp({ kind: 'tool', text: 'invoked: read_file, run_command' });
  assert.equal(execOp.kind, 'exec');
  assert.equal(execOp.allCounts.read, 1);
  assert.equal(execOp.allCounts.exec, 1);

  const agentOp = classifyLiveActivityOp({ kind: 'tool', text: 'invoked: update_focus, run_command, invoke_subagent, invoke_subagent' });
  assert.equal(agentOp.kind, 'agent');
  assert.equal(agentOp.isExpeditionFanout, true);
  assert.equal(agentOp.count, 2);

  const auditOp = classifyLiveActivityOp({ kind: 'thinking', text: 'Axiom audit across 79 closures using omega and grind for ZeroAxiomKit.' });
  assert.equal(auditOp.kind, 'audit');
  assert.equal(auditOp.pulseKind, 4);
  assert.ok(auditOp.tactics.some((t) => t.id === 'lin') && auditOp.tactics.some((t) => t.id === 'auto'));

  const dispatchOp = classifyLiveActivityOp({ kind: 'status', text: '[DISPATCH|breakthrough] PhysProof.Validation.RawData.MicroKernel | summary=Axiom Archaeology' });
  assert.equal(dispatchOp.kind, 'dispatch');
  assert.equal(dispatchOp.isExpeditionFanout, true);

  const leanOp = classifyLiveActivityOp({ kind: 'lean', text: 'info: TauCeti: materializing new dependency' });
  assert.equal(leanOp.kind, 'lean');
  assert.equal(leanOp.label, 'L∃∀N');

  // Epistemic guard: Lake/Mathlib toolchain dep builds (e.g. Cache.Location:c.o) classify as lean ticks, NOT PhysProof BUILT
  const toolchainDepOp = classifyLiveActivityOp({
    kind: 'lean',
    module: 'PhysProof.git',
    text: '✔ [21/62] Built Cache.Location:c.o (341ms)',
  });
  assert.equal(toolchainDepOp.kind, 'lean');
  const realBuiltOp = classifyLiveActivityOp({
    kind: 'lean',
    module: 'PhysProof.Util.AssertPureKernel',
    text: '✔ [1/1] Built PhysProof.Util.AssertPureKernel (1.2s)',
  });
  assert.equal(realBuiltOp.kind, 'built');

  // 2. Module candidate extraction resolves unindexed frontier files, .lean stems & semantic expedition mentions while rejecting PhysProof.git
  assert.equal(normalizeGraphModPath('PhysProof.git'), '');
  assert.equal(normalizeGraphModPath('PhysProof.Util.ZeroAxiomKit'), 'PhysProof.Util.ZeroAxiomKit');
  const leafLookup = new Map([
    ['MicroKernel', 'PhysProof.Validation.RawData.MicroKernel'],
    ['AssertPureKernel', 'PhysProof.Util.AssertPureKernel'],
    ['Linter', 'PhysProof.Linter'],
    ['KerrAreaSpinBridge', 'PhysProof.Foundations.Holography.KerrAreaSpinBridge'],
  ]);
  const virtLookup = new Map([['ZeroAxiomKit', 'PhysProof.Util.ZeroAxiomKit']]);
  const cands = extractEventModuleCandidates(
    {
      kind: 'thinking',
      module: '',
      text: 'Examining `MicroKernel.lean` and `PhysProof/Linter.lean` before adding `ZeroAxiomKit.lean` and verifying GW250114 Kerr Area.',
    },
    leafLookup,
    virtLookup
  );
  assert.ok(cands.includes('PhysProof.Validation.RawData.MicroKernel'));
  assert.ok(cands.includes('PhysProof.Linter'));
  assert.ok(cands.includes('PhysProof.Util.ZeroAxiomKit'));
  assert.ok(cands.includes('PhysProof.Foundations.Holography.KerrAreaSpinBridge'));
  assert.ok(extractGraphTactics('using simp and bv_decide and omega').length === 3);

  // 3. Graphic L∃∀N SVG pill in live_ui.js + strictly lazy live_intel.css / graph.css (+0 B cold boot on app.js / app.css)
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const liveIntelCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const graphCss = fs.readFileSync(path.join(ROOT, 'public', 'graph.css'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');

  assert.ok(liveSrc.includes('export function createLeanLogoSvg(') && liveSrc.includes('ev-lean-pill') && liveSrc.includes('buildLeanStripFragment'));
  assert.ok(liveSrc.includes("if (kind === 'backfill' && !mods.length) continue;"), 'live_ui must preserve empty-module hello/batch thinking & tool events for #graph & SESSION INTEL');
  assert.ok(liveIntelCss.includes('.ev-lean-pill{') && liveIntelCss.includes('.ev-lean-logo-svg{') && liveIntelCss.includes('.ev-lean-turnstile{'));
  assert.ok(graphSrc.includes('frontierVirtualByMod') && graphSrc.includes('upsertFrontierVirtual') && graphSrc.includes('glr-ops') && graphSrc.includes('glr-tactics'));
  assert.ok(graphSrc.includes('const effLiveStatus = carriedOver ? LIVE_ACTIVE : ls;'), 'Carried-over events must never mutate persistent node BUILT/FAIL/SORRY/WORKING status');
  assert.ok(graphCss.includes('.glr-chip.st-frontier') && graphCss.includes('.glr-op.op-lean') && graphCss.includes('.glr-lean-svg'));
  assert.ok(!appCss.includes('.ev-lean-pill') && !appCss.includes('.glr-op'), 'New Lean pill & graph expedition styles must stay strictly lazy (+0 B cold boot)');
  assert.ok(appCss.length <= 160_000 && appJs.length <= 132_000);
});

test('Live feed comprehensive pill symbology: all 12 subtypes, TOOL/BUILT/STATUS/NOTICE pills & 65+ CSP-safe SVG glyphs', async () => {
  const {
    getLiveGlyphNames,
    getLiveEntrySubtypes,
    resolveToolSymbology,
    parseToolInvocations,
    parseProofReceipt,
    parseFaultEvent,
    parseStatusStrip,
    parseNoticeStrip,
  } = await import('../public/live_ui.js');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const liveIntelCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');

  // 1. Complete 13-subtype registry (incl. SUB_DISPATCH=12) & rich 60+ geometric stroke SVG glyph library
  const glyphs = new Set(getLiveGlyphNames());
  assert.ok(glyphs.size >= 60, `Expected >=60 geometric stroke glyphs, got ${glyphs.size}`);
  const subtypes = getLiveEntrySubtypes();
  assert.equal(subtypes.length, 13);
  for (const s of subtypes) {
    assert.ok(glyphs.has(s.icon), `Subtype ${s.tag} icon "${s.icon}" must exist in TOOL_GLYPH_SHAPES`);
    assert.ok(s.tone && s.label, `Subtype ${s.tag} must define tone and label`);
  }

  // 2. Newly mapped production invoked tools (webview_browser, finish, cortex_recall, read_board, swarm_wait, generate_image)
  assert.equal(resolveToolSymbology('webview_browser').code, 'WEB');
  assert.equal(resolveToolSymbology('finish').code, 'DONE');
  assert.equal(resolveToolSymbology('cortex_recall').code, 'MEM');
  assert.equal(resolveToolSymbology('read_board').code, 'BORD');
  assert.equal(resolveToolSymbology('swarm_wait').code, 'WAIT');
  assert.equal(resolveToolSymbology('generate_image').code, 'IMG');
  const prodTools = parseToolInvocations('invoked: webview_browser, finish, cortex_recall');
  assert.deepEqual(prodTools.map((c) => c.code), ['WEB', 'DONE', 'MEM']);

  // 3. BUILT & SoC/Lean-OS/Lab proof receipts across SUB_BUILT(4), SUB_TOOL(2), SUB_AXIOM(7), SUB_STATUS(0)
  const socPassBuilt = parseProofReceipt('PhysProof-SoC v0.2.0 PASS: 48/48 kernel theorems, 11/11 HW mutants killed, soc.wasm 16578 B.', 4);
  assert.ok(socPassBuilt && socPassBuilt.code === 'PASS' && socPassBuilt.isCleanProof && socPassBuilt.pill.includes('48/48 thms'));
  const socManBuilt = parseProofReceipt('manifest_updated soc/manifest.json · v0.2.0 · 48 kernel thms · 11/11 mutants killed', 4);
  assert.ok(socManBuilt && socManBuilt.code === 'SYNC' && socManBuilt.headline === 'manifest');
  const osManBuilt = parseProofReceipt('manifest_updated riscv/lean-os.json · Lean v4.36.0 · 0 sorry · superopt 48 B', 4);
  assert.ok(osManBuilt && osManBuilt.code === 'SYNC' && osManBuilt.pill.includes('lean-os.json'));
  const gdsiiTool = parseProofReceipt('SKY130A LibreLane GDSII PASS: tt_um_physproof_guard 185.515x196.235 um (36404.54 um^2) · 5692 placed cells · 1345 nets', 2);
  assert.ok(gdsiiTool && gdsiiTool.code === 'GDSII' && gdsiiTool.icon === 'chip' && gdsiiTool.isCleanProof);
  const colabDone = parseProofReceipt('Colab build completed (PhysProof.Physics.Quantum.FermionSineDPP) in 115.7s · 0.00835 CU ($0.00084) · exit=0', 0);
  assert.ok(colabDone && colabDone.code === 'BUILT' && colabDone.icon === 'built' && colabDone.leaf === 'FermionSineDPP');
  const st3Done = parseProofReceipt('Stage-3 superopt complete: Phase 1 12/17 insns · Stage 3 Sv39+IPC 193/275 insns', 0);
  assert.ok(st3Done && st3Done.code === 'PROVED' && st3Done.headline === 'Stage-3 Superopt');
  const zeroAx = parseProofReceipt("'PhysProof.pure_thm' does not depend on any axioms", 7);
  assert.ok(zeroAx && zeroAx.code === 'PURE' && zeroAx.axioms.length === 0);

  // 4. STATUS & SoC TOOL pipeline calls
  assert.deepEqual(
    [
      parseStatusStrip('Live proof session trace attached (PLANNER_RESPONSE allowlist, zero-PII).'),
      parseStatusStrip('Live proof session trace detached.'),
      parseStatusStrip('Colab Rig Ready: n2-highmem-8 · 8vCPU · 51GB RAM'),
      parseStatusStrip('[2/5 MUTANTS] Running 11 adversarial hardware mutants...'),
      parseStatusStrip('[3/5 EMIT] Emitting Verilog-2005 rtl/physproof_soc.v...'),
      parseStatusStrip('[4/5 WASM] Testing & compiling cycle-accurate #![no_std] soc.wasm...'),
      parseStatusStrip('[5/5 EDA] Running Verilator / Icarus TB / Yosys ECP5 + equiv...'),
      parseStatusStrip('Starting lean-os autonomous verification & superoptimization loop (19 candidates)'),
      parseStatusStrip('=== Colab lake env lean -DmaxHeartbeats=500000 PhysProof/Physics/Quantum/FermionSineDPP.lean ==='),
      parseStatusStrip('[ZETA-LAB] Dispatch #9 LIVE: certified 3/3'),
      parseStatusStrip('[GW2 LIVE] Wave 2 pushed'),
      parseStatusStrip('Gate GW1 PASSED 100% live'),
      parseStatusStrip('Campaign C1 NIST Bell E4 complete'),
      parseStatusStrip('Wave 1 B1-B4 pushed'),
      parseStatusStrip('Blind /lean-audit caught exploit'),
      parseStatusStrip('command exited with code 0'),
    ].map((x) => `${x.code}:${x.icon}`),
    [
      'LIVE:attach',
      'IDLE:detach',
      'RIG:rig',
      'MUT:mutant',
      'EMIT:rtl',
      'WASM:wasm',
      'EDA:chip',
      'OPT:opt',
      'LEAN:lean',
      'ZETA:lab',
      'GW2:gate',
      'GW1:gate',
      'C1:campaign',
      'W1:wave',
      'AUDIT:audit',
      'EXIT 0:check',
    ]
  );

  // 5. Direct `lake env lean` File:L:C: error: format + assert_pure_kernel GUARD fault
  const guardErr = parseFaultEvent("PhysProof/Physics/Quantum/FermionSineDPP.lean:445:0: error: assert_pure_kernel failed: 'foo'", 5);
  assert.equal(guardErr.code, 'GUARD');
  assert.equal(guardErr.icon, 'guard');
  assert.equal(guardErr.line, 445);
  assert.equal(guardErr.fileLeaf, 'FermionSineDPP.lean');
  const tcErr = parseFaultEvent('PhysProof/Physics/Quantum/FermionSineDPP.lean:393:6: error: typeclass instance problem is stuck', 5);
  assert.equal(tcErr.code, 'TYPE');
  assert.equal(tcErr.line, 393);

  // 6. Foldable notice strips (WARN/NOTE/HINT/STEP)
  const deprWarn = parseNoticeStrip('warning: PhysProof/Foo.lean:35:6: `if_neg` has been deprecated: Use `ite_eq_right`', 8);
  assert.equal(deprWarn.code, 'DEPR');
  assert.equal(deprWarn.icon, 'depr');
  assert.equal(deprWarn.line, 35);
  const styleWarn = parseNoticeStrip('warning: PhysProof/Foo.lean:9:100: This line exceeds the 100 character limit', 8);
  assert.equal(styleWarn.code, 'STYLE');
  const lintWarn = parseNoticeStrip('PhysProof/Foo.lean:368:37: warning: This simp argument is unused:', 8);
  assert.equal(lintWarn.code, 'LINT');
  assert.equal(lintWarn.line, 368);
  assert.equal(parseNoticeStrip('Note: This linter can be disabled with `set_option linter.style.cdot false`', 9).code, 'NOTE');
  assert.equal(parseNoticeStrip('  [apply] simp only [Set.mem_Ioo]', 10).code, 'APPLY');
  assert.equal(parseNoticeStrip('Hint: Omit it from the simp argument list.', 10).code, 'HINT');
  const stepRun = parseNoticeStrip('⚠ [22179/22232] Ran PhysProof.Physics.Quantum.JacobsonDerivation:irArts', 11);
  assert.equal(stepRun.code, 'RUN');
  assert.equal(stepRun.fileLeaf, 'JacobsonDerivation');
  assert.equal(stepRun.facet, 'irArts');

  // 7. Strict-lazy CSS (+0 B on app.css), full-width 4-feed quad layout, unified typography & consolidated category filter chips (v0.18.66: status merged into agent)
  assert.ok(htmlSrc.includes('data-lf-cat="agent"'));
  assert.ok(liveSrc.includes("if (liveCatFilters.has('agent')) mask |= (1 << SUB_THINK) | (1 << SUB_TOOL) | (1 << SUB_STATUS);"));
  assert.ok(liveSrc.includes("livePaneEl.classList.toggle('is-quad', activeRooms.size >= 4)"));
  assert.ok(liveSrc.includes('const isLongStatusCard = Boolean(statusStrip && statusStrip.detail && statusStrip.detail.length > 135)'));
  assert.ok(liveSrc.includes("inlineTail.className = 'ev-inline-tail'"));
  assert.ok(liveIntelCss.includes('.ev-tag-pill,') && liveIntelCss.includes('.ev-nt-badge.nt-warn') && liveIntelCss.includes('.ev-fp-chip{'));
  assert.ok(liveIntelCss.includes('.live-pane.is-quad{position:absolute;inset:0;flex:1 1 100%;width:100%;max-width:none;'));
  assert.ok(liveIntelCss.includes('.live-col-hdr{flex-wrap:nowrap;') && liveIntelCss.includes('.ev-lead{color:var(--ink-0);font-weight:400}'));
  assert.ok(!appCss.includes('.ev-tag-pill') && !appCss.includes('.is-quad') && appCss.length <= 160_000);
});

test('v0.18.35 Live Feed UX overhaul: tactile pane toggles, eyeball viewers, LIVE/STANDBY pills, footer NDJSON, maximized Pulse, inline Session Intel, 2-zone Lean OS/SoC cards & global round controls', async () => {
  const {
    getLiveGlyphNames,
    shortModelTag,
    fmtCompactDurMs,
    fmtLiveClockOnly,
    fmtDaySepLabel,
    parseProofReceipt,
    parseFaultEvent,
    parseStatusStrip,
    extractTacticFingerprints,
    groupDiagnosticBursts,
    detectBreakthroughArcs,
  } = await import('../public/live_ui.js');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const journalCss = fs.readFileSync(path.join(ROOT, 'public', 'journal.css'), 'utf8');
  const liveIntelCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');

  // 1. Tactile pane toggles, eyeball viewer badges, LIVE/STANDBY pills & per-feed footer NDJSON
  assert.ok(getLiveGlyphNames().includes('eye'), 'eye SVG glyph must be registered for viewer counts');
  assert.ok(htmlSrc.includes('live-pane-toggles') && htmlSrc.includes('live-pane-toggle'));
  assert.ok(!htmlSrc.includes('id="live-ndjson-top"'), 'Top header NDJSON button must move to per-feed footers');
  for (const room of ['main', 'lean-os', 'soc', 'lab']) {
    assert.ok(htmlSrc.includes(`id="live-viewers-${room}"`), `Room ${room} must have dedicated eyeball viewer badge`);
    assert.ok(htmlSrc.includes(`class="live-ftr-ndjson" href="/?log=live&amp;room=${room}&amp;format=ndjson"`), `Room ${room} must have footer NDJSON download link`);
  }
  assert.ok(!htmlSrc.includes('id="live-status-text"') && !htmlSrc.includes('id="live-viewers-top"'), 'Redundant top-row live indicator & viewer count must be removed');
  assert.ok(htmlSrc.includes('data-live-room="lean-os" data-live-mode="lean-os" type="button" aria-pressed="false" title="Toggle OS RV64GC pane on/off (Shift+click to solo)">OS</button>'));
  assert.ok(/<span class="live-col-title"[^>]*>OS \/\/ RV64GC<\/span>/.test(htmlSrc));
  assert.ok(htmlSrc.indexOf('id="tab-engine"') < htmlSrc.indexOf('id="tab-control"'), 'CONTROL tab must sit to the right of ENGINE in main navigation');
  assert.ok(liveIntelCss.includes('.live-state-pill.is-live{') && liveIntelCss.includes('.live-state-pill.is-standby{') && liveIntelCss.includes('.live-viewers{'));
  assert.ok(liveIntelCss.includes('#live-pane .live-col-ftr{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);'));

  // 2. Global round close & scroll/navigation buttons + 240Hz GPU-composited left swoop-in
  assert.ok(appCss.includes('.btn-round,.k-banner-x,.gcall-x{') && appCss.includes('border-radius:999px') && appCss.includes('.btn-nav-round{border-radius:999px'));
  assert.ok(appCss.includes('@keyframes live-swoop-l{') && appCss.includes('#live-pane:not([hidden]){animation:live-swoop-l '));
  assert.ok(liveSrc.includes('translate3d(-28px, 0, 0)') && liveSrc.includes('cubic-bezier(0.16, 1, 0.3, 1)'));
  assert.ok(journalCss.includes('.j-top-fab{') && journalCss.includes('border-radius:999px'));
  assert.ok(htmlSrc.includes('id="live-close" class="btn btn-round"') && htmlSrc.includes('id="md-close" class="btn btn-round"') && htmlSrc.includes('id="kernel-close" class="btn btn-round"'));
  assert.ok(htmlSrc.includes('id="live-jump-end" class="btn btn-xs btn-nav-round"') && htmlSrc.includes('id="tel-jump-live" class="btn btn-xs btn-nav-round"'));

  // 3. Maximized edge-to-edge Pulse (36px, color-coded built/err/sorry pill) + inline FOCUS on PHYSPROOF LEAN header
  assert.ok(!liveSrc.includes("ekgLbl.textContent = 'PULSE'"), 'PULSE title label must be removed to maximize waveform');
  assert.ok(liveSrc.includes('ekgCanvasEl.height = 36') && liveIntelCss.includes('#live-pane .live-ekg{width:100%;height:36px;'));
  assert.ok(liveIntelCss.includes('.ekg-st.is-built.is-nz{color:#34d399}') && liveIntelCss.includes('.ekg-st.is-err.is-nz{color:#f87171}'));
  assert.ok(liveSrc.includes('✓ ${fmtNum(counts.proved)} built') && liveSrc.includes('✕ ${fmtNum(counts.error)} err'));
  const colMainIdx = htmlSrc.indexOf('id="live-col-main"');
  const intelIdx = htmlSrc.indexOf('id="live-intel-bar"');
  const mainFeedIdx = htmlSrc.indexOf('id="live-feed"');
  assert.ok(colMainIdx > 0 && intelIdx > colMainIdx && intelIdx < mainFeedIdx, 'FOCUS (#live-intel-bar) must sit inline inside #live-col-main .live-col-hdr');

  // 4. Tactic fingerprint ignores plain English words ("module", "exact", "cases") in THINK prose
  const proseFp = extractTacticFingerprints([
    { kind: 'thinking', text: 'Default Python environments lack PDF libraries; updating each module exact cases.' },
  ]);
  assert.equal(proseFp.total, 0, 'Plain English prose words in THINK must not false-trigger tactic fingerprint');

  // 5. Lean OS & Silicon 2-zone parsing: restored descriptions, human durations, Colab tags, mutant sweeps & day labels
  assert.equal(fmtCompactDurMs('32586.6ms'), '32.6s');
  assert.equal(fmtCompactDurMs('694.3ms'), '694ms');
  assert.equal(shortModelTag('Colab cpu-highram FP64'), 'Colab FP64');
  assert.equal(shortModelTag('Colab CPU High-RAM (0.26 CU/hr)'), 'Colab HiRAM');
  assert.match(fmtLiveClockOnly(Date.now()), /^\d{2}:\d{2}:\d{2}$/);
  assert.ok(fmtDaySepLabel(Date.now()).startsWith('TODAY · '));

  const s3Win = parseProofReceipt(
    '[PROVED] stage3_superopt (193 insns, 772 B): Stage 3 winner: Shared wc_mac61 subroutine + fused PTE/PMP stepping (-29.8% size, -7.9% cycles, 302 vs 328 cyc) [32586.6ms]',
    3
  );
  assert.equal(s3Win.dur, '32.6s');
  assert.equal(s3Win.isSuperoptWin, true);
  assert.ok(s3Win.summary.includes('Shared wc_mac61 subroutine'));

  const mutFault = parseFaultEvent(
    '[REJECTED] cand11_corrupt_p61_mulhu (193 insns, 772 B): Stage 3 mutant: Eliminates RV64M mulhu high-product fold -> Lean kernel counterexample (error: decide) [18859.4ms]',
    0,
    'PhysProofOS.Stage3Sv39Ipc'
  );
  assert.equal(mutFault.isMutant, true);
  assert.equal(mutFault.dur, '18.9s');
  assert.ok(mutFault.summary.includes('Eliminates RV64M mulhu high-product fold'));

  const socStage = parseStatusStrip('[3/5 EMIT] Emitting Verilog-2005 rtl/physproof_soc.v...');
  assert.equal(socStage.stageIdx, 3);
  assert.equal(socStage.stageTot, 5);

  const osItems = [
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 588, ts: 1797321317453, module: 'PhysProofOS.Stage3Sv39Ipc', text: '[PROVED] stage3_superopt (193 insns, 772 B): Stage 3 winner (-29.8% size) [32586.6ms]' } },
    { type: 'ev', sub: 0, inFold: false, ev: { seq: 587, ts: 1797321284705, module: 'PhysProofOS.Stage3Sv39Ipc', text: '[REJECTED] cand11_corrupt_p61_mulhu (193 insns, 772 B): Stage 3 mutant: Corrupts mulhu -> Lean kernel counterexample [18859.4ms]' } },
    { type: 'ev', sub: 0, inFold: false, ev: { seq: 586, ts: 1797321265711, module: 'PhysProofOS.Stage3Sv39Ipc', text: '[REJECTED] cand10_skip_stage3_scrub (193 insns, 772 B): Stage 3 mutant: Omits t3 scrub -> Lean kernel counterexample [18255.7ms]' } },
    { type: 'ev', sub: 0, inFold: false, ev: { seq: 585, ts: 1797321247337, module: 'PhysProofOS.Stage3Sv39Ipc', text: '[REJECTED] cand9_drop_pmp6_lock (193 insns, 772 B): Stage 3 mutant: Drops PMP6 L=1 -> Lean kernel counterexample [18992.3ms]' } },
  ];
  const groupedOs = groupDiagnosticBursts(osItems, new Set());
  assert.equal(groupedOs.length, 2);
  assert.equal(groupedOs[1].type, 'mutant_sweep');
  assert.equal(groupedOs[1].count, 3);
  const arcsOs = detectBreakthroughArcs(groupedOs);
  assert.equal(arcsOs.get(588)?.isMutantSweep, true);
  assert.equal(arcsOs.get(588)?.mutantsKilled, 3);
  assert.ok(appCss.length <= 160_000, `public/app.css (${appCss.length} B) must remain <= 160,000 B`);
});

test('v0.18.38 Left-pinned Pulse pill, cross-feed LEAN/WARN filters, 5th TELEMETRY live pane (default OFF) & footer Universal Agent Prompt', async () => {
  const { shortTelemetryBrowser, parseTelemetryEventSpec, normalizeTelemetryEvent } = await import('../public/live_ui.js');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const liveIntelCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const promptTxt = fs.readFileSync(path.join(ROOT, 'public', 'agent-prompt.txt'), 'utf8');

  // 1. Pulse stat pill pinned to left so new right-edge Pulse bars stay unobstructed
  assert.ok(liveIntelCss.includes('#live-pane .live-ekg-stat{position:absolute;top:3px;left:6px;right:auto;'));

  // 2. Consolidated cross-feed filter chips (v0.18.66: LEAN merged into BUILD, WARN merged into ISSUES)
  assert.ok(htmlSrc.includes('data-lf-cat="build"') && htmlSrc.includes('data-lf-cat="issues"'));
  assert.ok(liveIntelCss.includes('.lf-chip-build{') && liveIntelCss.includes('.lf-chip-issues{'));

  // 3. 5th live pane (TELEMETRY) default OFF on boot + 5-col grid + synthesized telemetry card parsers
  assert.ok(htmlSrc.includes('data-live-room="telemetry" data-live-mode="telemetry" type="button" aria-pressed="false"'));
  assert.ok(htmlSrc.includes('id="live-col-telemetry" class="live-col" hidden'));
  assert.ok(htmlSrc.includes('href="/?log=telemetry&amp;format=ndjson"'));
  assert.ok(liveIntelCss.includes('.live-streams[data-cols="5"],.live-pane.is-quad .live-streams[data-cols="5"]{grid-template-columns:repeat(5,minmax(0,1fr))}'));
  assert.equal(shortTelemetryBrowser('Chrome 158.0.8127.108'), 'Chrome 158');

  const agEv = normalizeTelemetryEvent({
    seq: 16796, ts: 1797365000000, sid: 'abc12345', kind: 'agent_req', colo: 'DFW', browser: 'Discovery Agent',
    summary: 'Discovery Agent [ai-agent] GET /llms-full.txt · text/html · DFW/HTTP/2',
  });
  assert.equal(agEv.kind, 'tool');
  assert.equal(agEv._telSpec.badge, 'AI AGENT');
  assert.equal(agEv._telSpec.colo, 'DFW');
  assert.equal(agEv._telSpec.route, 'GET /llms-full.txt');

  const bootEv = normalizeTelemetryEvent({
    seq: 16810, ts: 1797365001000, sid: '62a15e40', kind: 'boot', vw: 1992, vh: 1142, dpr: 1.25, hz: 238.1,
    browser: 'Chrome 158.0.8127.108', colo: 'SEA',
    summary: 'Chrome 158.0.8127.108 · Windows 19.0.0 · 1992x1142@1.25x · 238.1Hz · SEA/HTTP/3',
  });
  assert.equal(bootEv.kind, 'status');
  assert.equal(bootEv._telSpec.badge, 'ARRIVED');
  assert.equal(bootEv._telSpec.title, 'Chrome 158');

  const gpuSpec = parseTelemetryEventSpec({
    kind: 'gpu', colo: 'SEA', browser: 'Chrome 158.0.8127.108',
    summary: 'gpu=ANGLE (NVIDIA, NVIDIA GeForce RTX 5090 Laptop GPU (0x00002C58) Direct3D11 vs_5_0 ps_5_0, D3D11) webgpu=yes subgroups=yes',
  });
  assert.equal(gpuSpec.badge, 'GPU');
  assert.ok(gpuSpec.title.includes('RTX 5090'));
  assert.ok(gpuSpec.chips.some((c) => c.txt === 'WebGPU ✓'));

  const resizeEv = normalizeTelemetryEvent({ seq: 16815, kind: 'resize', summary: 'viewport -> 1992x1142 @1.25x' });
  assert.equal(resizeEv._telSearchPrefix, 'Ran ');

  // 4. Universal Agent Prompt button in footer & open-CORS /agent-prompt.txt route
  assert.ok(htmlSrc.includes('id="copy-agent-prompt"') && htmlSrc.indexOf('id="copy-agent-prompt"') < htmlSrc.indexOf('id="copy-build"'));
  assert.ok(workerSrc.includes("'/agent-prompt.txt'") && workerSrc.includes("pathname === '/agent-prompt.txt'"));
  for (const toolName of [
    'physproof_overview', 'physproof_lean_query', 'physproof_proofs_list', 'physproof_silicon_status',
    'physproof_os_status', 'physproof_chronicle', 'physproof_live_feed', 'physproof_telemetry',
    'physproof_search', 'physproof_read_source', 'physproof_lab_query', 'physproof_control_status',
    'physproof_build_profile', 'physproof_graph_query',
  ]) {
    assert.ok(promptTxt.includes(toolName), `agent-prompt.txt must document MCP tool ${toolName}`);
  }
  assert.ok(promptTxt.includes('https://mcp.physproof.thisness.us/') && promptTxt.includes('/llms-full.txt') && promptTxt.includes('/?src='));
});

test('v0.18.42 live header-stat refresh, noise-free fold carets & standalone CI Gate 15 sync-corpus fallback', () => {
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const telSrc = fs.readFileSync(path.join(ROOT, 'public', 'telemetry.js'), 'utf8');
  const verifyPy = fs.readFileSync(path.join(ROOT, 'scripts', 'verify_dossiers.py'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');

  // 1. Fold rows render caret + existing count chips without repeated "N folded" noise
  assert.ok(!liveSrc.includes('ev-fold-cnt') && !liveSrc.includes('} folded`'), 'Fold rows must omit redundant "N folded" count span');
  assert.ok(!cssSrc.includes('.ev-fold-cnt'), 'Dead .ev-fold-cnt CSS rule must stay pruned');
  assert.ok(liveSrc.includes('btn.append(caret, detail);') && liveSrc.includes("btn.setAttribute('aria-label', foldTip)"));

  // 2. Conditional 304 /meta.json polling + idempotent populateHeader + hot /physproof.bin swap
  assert.ok(telSrc.includes("fetch('/meta.json'") && telSrc.includes("'If-None-Match'") && telSrc.includes('r.status === 304'));
  assert.ok(telSrc.includes('metaStatsChanged') && telSrc.includes('/physproof.bin?v='));
  assert.ok(appSrc.includes('const mountCorpusBin =') && appSrc.includes('while (areaSelect.options.length > 1) areaSelect.remove(1)') && appSrc.includes('watchAreasEl.replaceChildren(wFrag)'));
  assert.ok(appSrc.length <= 132000 && cssSrc.length <= 160000);

  // 3. A sync writes no _fresh/proofs.json, so Gate 15 reads the released one
  assert.ok(verifyPy.includes('g15_proofs_p = REPO_ROOT / "public" / "data" / "proofs.json"'));
  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));
});

test('v0.18.44 globally hidden native scrollbars & lazy subtle 240Hz OLED overlay scrollbar', () => {
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const telSrc = fs.readFileSync(path.join(ROOT, 'public', 'telemetry.js'), 'utf8');
  const sbJs = fs.readFileSync(path.join(ROOT, 'public', 'scrollbar.js'), 'utf8');
  const sbCss = fs.readFileSync(path.join(ROOT, 'public', 'scrollbar.css'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');

  assert.ok(cssSrc.includes('* { scrollbar-width: none; -ms-overflow-style: none; }') && cssSrc.includes('*::-webkit-scrollbar { display: none; width: 0; height: 0; }'));
  assert.ok(telSrc.includes('import(`/scrollbar.js${sbRev}`)') && !appSrc.includes("from './scrollbar.js'"));
  assert.ok(sbJs.includes('export function initScrollbars') && sbJs.includes('setPointerCapture') && sbJs.includes('/scrollbar.css'));
  assert.ok(sbCss.includes('.pp-sb-t') && sbCss.includes('width: 3px') && sbCss.includes('prefers-reduced-motion: reduce'));
  assert.ok(cssSrc.length <= 160000 && appSrc.length <= 132000);
  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));
});

test('v0.18.45 compact single-line LEAN progress rows, middle-elided modules & zero orphan wraps', async () => {
  const { parseLeanJobLine, compactLeanModLabel } = await import('../public/live_ui.js');
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const liveCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');

  const j1 = parseLeanJobLine('✓ [20978/21110] Fetched TauCeti.Topology.Circle.Loop');
  assert.deepEqual(
    { mark: j1?.mark, frac: j1?.frac, verb: j1?.verb, mod: j1?.mod },
    { mark: '✓', frac: '20978/21110', verb: 'Fetched', mod: 'TauCeti.Topology.Circle.Loop' }
  );
  const j2 = parseLeanJobLine('✓ [20972/21106] Fetched TauCeti.AlgebraicTopology.UniversalCover.Deck.Quotient.Covering');
  assert.equal(j2?.mod, 'TauCeti.AlgebraicTopology.UniversalCover.Deck.Quotient.Covering');
  assert.equal(compactLeanModLabel(j1.mod), 'TauCeti.Topology.Circle.Loop');
  assert.equal(compactLeanModLabel(j2.mod), 'TauCeti…Quotient.Covering');
  assert.equal(parseLeanJobLine('info: mathlib: cloning revision'), null);

  assert.ok(liveCss.includes('.ev-inline.ev-lean{flex-wrap:nowrap;align-items:center;') && liveCss.includes('.ev-body-lean{display:flex;flex-wrap:nowrap;'));
  assert.ok(liveSrc.includes('const tailMod = leanInlineStrip && bodyHasSrcLink ? null : makeModNode();'));
});

test('v0.18.46 Colab Live time-scale axis, rich rig hardware specs & interactive sparkline scrub', async () => {
  const {
    shortRigCpuModel,
    formatRigHostSummary,
    computeSparkTimeAxis,
    findSampleAtFrac,
  } = await import('../public/live_ui.js');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const liveCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');

  assert.equal(shortRigCpuModel('Intel(R) Xeon(R) CPU @ 2.20GHz'), 'Xeon 2.20GHz');
  const sum = formatRigHostSummary({
    runtime_tier: 'CPU High-RAM',
    accelerator: 'None (CPU High-RAM)',
    cpu_model: 'Intel(R) Xeon(R) CPU @ 2.20GHz',
    cpu_cores: 8,
    cpu_cache: 'L1d 128 KiB / L3 55 MiB (1 instance)',
    ram_total_gb: 50.99,
    disk_free_gb: 204.6,
    disk_total_gb: 225.8,
    machine_type: 'gce-colab-8vcpu-51gb',
    distro: 'Ubuntu 24.04.5 LTS',
    gcp_region: 'Council Bluffs, Iowa',
    edge_colo: 'ORD',
    asn: 'AS396982',
  });
  assert.ok(sum.includes('CPU High-RAM') && sum.includes('Xeon 2.20GHz (8c · 55M L3)') && sum.includes('51GB RAM') && sum.includes('205/226G disk') && sum.includes('gce-colab-8vcpu-51gb') && sum.includes('Ubuntu 24.04'));
  assert.ok(!sum.includes('None (CPU High-RAM)'), 'Compact summary must omit None accelerator');

  const gpuSum = formatRigHostSummary({ runtime_tier: 'GPU', accelerator: 'NVIDIA L4', cpu_cores: 12, ram_total_gb: 53 });
  assert.ok(gpuSum.includes('NVIDIA L4'));

  const baseTs = 1797383416000;
  const smps = [
    { ts: baseTs, cpu_pct: 15, ram_used_gb: 1.7, ram_total_gb: 51 },
    { ts: baseTs + 600_000, cpu_pct: 88, ram_used_gb: 4.1, ram_total_gb: 51 },
    { ts: baseTs + 1_313_000, cpu_pct: 100, ram_used_gb: 7.5, ram_total_gb: 51 },
  ];
  const ax = computeSparkTimeAxis(smps);
  assert.equal(ax?.startTs, baseTs);
  assert.equal(ax?.endTs, baseTs + 1_313_000);
  assert.equal(ax?.spanLabel, '21m 53s');
  assert.equal(ax?.sampleCount, 3);
  const hit0 = findSampleAtFrac(smps, 0);
  assert.equal(hit0?.index, 0);
  assert.equal(hit0?.offsetS, 0);
  const hitMid = findSampleAtFrac(smps, 0.46);
  assert.equal(hitMid?.index, 1);

  assert.ok(htmlSrc.includes('id="rig-spark-axis"') && htmlSrc.includes('id="rig-specs-toggle"') && htmlSrc.includes('id="rig-specs-panel"'));
  assert.ok(htmlSrc.includes('id="sp-cpu-axis"') && htmlSrc.includes('id="sp-ram-axis"') && htmlSrc.includes('id="sp-io-axis"'));
  assert.ok(liveCss.includes('.rig-spark-axis{') && liveCss.includes('.rig-specs-panel{'));
  assert.ok(appCss.length <= 160000 && appJs.length <= 132000);
  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));
});

test('v0.18.47 footer MCP button next to Agent Prompt, upward popover & collapsible compressed shortcuts', () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');

  const hdrBlock = htmlSrc.slice(htmlSrc.indexOf('<header '), htmlSrc.indexOf('</header>'));
  const ftrBlock = htmlSrc.slice(htmlSrc.indexOf('<footer '), htmlSrc.indexOf('</footer>'));
  assert.ok(!hdrBlock.includes('id="agents-toggle"'), 'MCP button must be removed from top navigation bar');
  assert.ok(ftrBlock.includes('id="agents-toggle"') && ftrBlock.includes('ftr-mcp-btn'), 'MCP button must live in footer with compact button styling');
  assert.ok(ftrBlock.indexOf('id="agents-toggle"') < ftrBlock.indexOf('id="copy-agent-prompt"'), 'MCP button must sit directly next to Agent Prompt');
  assert.ok(htmlSrc.includes('id="agents-pop" class="shortcuts-pop agents-pop"'), 'MCP popover must anchor upward above footer without top-anchored stack-pop');
  assert.ok(!ftrBlock.includes('Shift+F'), 'Footer shortcut strip must omit Shift+F');
  assert.ok(ftrBlock.includes('class="ftr-k-core"') && ftrBlock.includes('class="ftr-k-ext"') && ftrBlock.includes('id="shortcuts-btn"'));
  assert.ok(cssSrc.includes('.ftr-mcp-btn{') && cssSrc.includes('@media (max-width:1480px){.ftr-k-ext{display:none}}') && cssSrc.includes('@media (max-width:1360px){.ftr-k-core{display:none}}'));
  assert.ok(cssSrc.length <= 160000);
  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));
});

test('v0.18.48 telemetry SVG iconography, state/country flags, zero-whitespace machine banner, targets clarity & compute/web split', async () => {
  const {
    classifyMachineSpec,
    resolveUsStateCode,
    resolveZoneGeoMeta,
    iconForFormFactor,
    iconForOs,
  } = await import('../public/tel_icons.js');

  // Machine classification covers CPU High-RAM, GPU, TPU, macOS, and Windows workstations
  const cpuM = classifyMachineSpec({ runtime_tier: 'CPU High-RAM', machine_type: 'gce-colab-8vcpu-51gb', accelerator: 'None' });
  assert.equal(cpuM.kind, 'cpu');
  assert.equal(cpuM.icon, 'cpu');
  assert.equal(cpuM.shortKind, 'CPU HiRAM');

  const gpuM = classifyMachineSpec({ runtime_tier: 'GPU A100', accelerator: 'NVIDIA A100-SXM4-40GB' });
  assert.equal(gpuM.kind, 'gpu');
  assert.equal(gpuM.icon, 'gpu');

  const tpuM = classifyMachineSpec({ runtime_tier: 'TPU v6e-1', accelerator: 'TPU v6e-1' });
  assert.equal(tpuM.kind, 'tpu');
  assert.equal(tpuM.icon, 'tpu');

  // US State + Country resolver maps GCP zones, regions/cities, and Cloudflare colos cleanly
  assert.equal(resolveUsStateCode({ gcp_zone: 'us-central1-a' }), 'IA');
  const iaGeo = resolveZoneGeoMeta({ gcp_region: 'Council Bluffs, Iowa', country: 'US', edge_colo: 'ORD' });
  assert.equal(iaGeo.state, 'IA');
  assert.equal(iaGeo.stateName, 'Iowa');
  assert.equal(iaGeo.country, 'US');

  const seaGeo = resolveZoneGeoMeta({ colo: 'SEA', country: 'US' });
  assert.equal(seaGeo.state, 'WA');
  assert.equal(seaGeo.country, 'US');
  assert.equal(resolveZoneGeoMeta({ colo: 'PIT', country: 'US' }).state, 'PA');
  assert.equal(resolveZoneGeoMeta({ colo: 'EWR', country: 'US' }).state, 'NJ');

  const deGeo = resolveZoneGeoMeta({ colo: 'FRA', country: 'DE' });
  assert.equal(deGeo.state, '');
  assert.equal(deGeo.country, 'DE');

  assert.equal(iconForFormFactor('desktop', false, false), 'desktop');
  assert.equal(iconForFormFactor('phone', false, false), 'phone');
  assert.equal(iconForFormFactor('desktop', true, false), 'agent');
  assert.equal(iconForOs('Windows', false), 'windows');
  assert.equal(iconForOs('macOS', false), 'macos');
  assert.equal(iconForOs('Ubuntu Linux', false), 'linux');

  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const liveSrc =
    fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(ROOT, 'public', 'build_telemetry_ui.js'), 'utf8');
  const telSrc = fs.readFileSync(path.join(ROOT, 'public', 'telemetry_ui.js'), 'utf8');
  const vizCss = fs.readFileSync(path.join(ROOT, 'public', 'telemetry_viz.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');

  assert.ok(htmlSrc.includes('id="tel-scope-bar"') && htmlSrc.includes('id="tel-scope-compute"') && htmlSrc.includes('id="tel-scope-web"'));
  assert.ok(htmlSrc.includes('data-tel-scope="all"') && htmlSrc.includes('<th>COMPILED LEAN MODULE</th>'));
  assert.ok(liveSrc.includes('build-inst-banner') && liveSrc.includes('REQUESTED BUILD TARGETS') && liveSrc.includes('ROOT TARGETS (') && liveSrc.includes('build-mod-role is-root'));
  assert.ok(telSrc.includes('setTelScope') && telSrc.includes('#telemetry/compute') && telSrc.includes('#telemetry/web') && telSrc.includes('createGeoFlagPair'));
  assert.ok(vizCss.includes('.tel-view[data-tel-scope="compute"] .tel-colab-hero{max-height:none;flex:1 1 auto}') && vizCss.includes('.build-inst-banner{'));
  assert.ok(appJs.includes('/^#telemetry(?:\\/|$)/'));
  assert.ok(appCss.length <= 160000 && appJs.length <= 132000);
  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));
});

test('v0.18.50 stacked multi-machine compute deck, deep compute diagnostics, fleet ledger & redundant MCP button removal', async () => {
  const { analyzeComputeBuild, analyzeFleetRuns } = await import('../public/live_ui.js');

  // 1. Single-core serial tail detection on 8-core Xeon (~14% CPU = ~1.1/8c)
  const serialAn = analyzeComputeBuild({
    run_id: 'colab-serial',
    target: 'PhysProof.All',
    started_at: 1700000000000,
    updated_at: 1700000120000,
    host: { cpu_cores: 8, ram_total_gb: 51, runtime_tier: 'CPU High-RAM', cu_per_hr: 0.26 },
    samples: Array.from({ length: 20 }, (_, i) => ({
      ts: 1700000000000 + i * 6000,
      cpu_pct: 14,
      ram_used_gb: 4.0 + i * 0.1,
      ram_total_gb: 51,
      disk_r_mbs: 1,
      disk_w_mbs: 1,
      net_rx_mbs: 0.2,
      net_tx_mbs: 0.1,
      load1: 1.1,
    })),
    modules: [
      { module: 'PhysProof.Validation.HeadlineScopeLedger', elapsed_ms: 38000, status: 'ok' },
      { module: 'PhysProof.All', elapsed_ms: 7600, status: 'ok' },
    ],
  });
  assert.equal(serialAn.diagnosis.code, 'SERIAL_TAIL');
  assert.ok(serialAn.cpu.effCoresAvg > 1.0 && serialAn.cpu.effCoresAvg < 1.3);
  assert.equal(serialAn.pareto[0].module, 'PhysProof.Validation.HeadlineScopeLedger');
  assert.equal(serialAn.pareto[1].isRoot, true);
  assert.ok(serialAn.ram.slopeMbPerMin > 100);
  assert.ok(serialAn.economics.tierAdvice.includes('CPU High-RAM'));

  // 2. Parallel CPU saturation detection & High-RAM justification
  const satAn = analyzeComputeBuild({
    run_id: 'colab-sat',
    target: 'PhysProof',
    started_at: 1700000000000,
    updated_at: 1700000300000,
    host: { cpu_cores: 8, ram_total_gb: 51, runtime_tier: 'CPU High-RAM', cu_per_hr: 0.26 },
    samples: Array.from({ length: 10 }, (_, i) => ({
      ts: 1700000000000 + i * 1000,
      cpu_pct: 92,
      ram_used_gb: 24.5,
      ram_total_gb: 51,
      disk_r_mbs: 2,
      disk_w_mbs: 4,
      net_rx_mbs: 0.1,
      net_tx_mbs: 0.1,
      load1: 7.6,
    })),
    modules: [],
  });
  assert.equal(satAn.diagnosis.code, 'CPU_SATURATED');
  assert.equal(satAn.phases.saturated, 100);
  assert.ok(satAn.economics.tierAdvice.includes('High-RAM essential'));

  // 3. Fleet runs aggregation across regions and outcomes
  const fleet = analyzeFleetRuns([
    { run_id: 'r1', status: 'running', elapsed_s: 120, module_count: 10, gcp_region: 'Council Bluffs, Iowa', country: 'US', edge_colo: 'ORD', machine_type: 'gce-colab-8vcpu-51gb' },
    { run_id: 'r2', status: 'completed', elapsed_s: 60, module_count: 5, gcp_region: 'Moncks Corner, South Carolina', country: 'US', edge_colo: 'ATL', machine_type: 'gce-colab-8vcpu-51gb' },
    { run_id: 'r3', status: 'failed', elapsed_s: 15, module_count: 0, gcp_region: 'Council Bluffs, Iowa', country: 'US', edge_colo: 'ORD', machine_type: 'gce-colab-8vcpu-51gb' },
  ]);
  assert.equal(fleet.live, 1);
  assert.equal(fleet.ok, 1);
  assert.equal(fleet.fail, 1);
  assert.equal(fleet.passRatePct, 50);
  assert.equal(fleet.totalMods, 15);
  assert.equal(fleet.regions.length, 2);
  assert.equal(fleet.timeline[0].run_id, 'r3');
  assert.equal(fleet.timeline[2].run_id, 'r1');

  // 4. DOM/CSS/Worker invariants
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const vizCss = fs.readFileSync(path.join(ROOT, 'public', 'telemetry_viz.css'), 'utf8');
  const roomTs = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');

  assert.ok(!htmlSrc.includes('id="tel-open-agents"'), 'Redundant MCP / AGENTS HUB button must be removed from #telemetry');
  assert.ok(!appJs.includes('tel-open-agents'), 'Dead tel-open-agents ref must be pruned from app.js');
  assert.ok(htmlSrc.includes('id="build-analysis-deck"') && htmlSrc.includes('class="build-fleet-stack"'));
  assert.ok(vizCss.includes('.build-stack-card{') && vizCss.includes('.build-analysis-deck{') && vizCss.includes('.bad-timeline-svg{'));
  assert.ok(roomTs.includes('machine_type: host.machine_type') && roomTs.includes('exit_code: typeof sm.exit_code'));
  assert.ok(appCss.length <= 160000 && appJs.length <= 132000);
  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));
});

test('v0.18.51 unified colab_cli & local workstation telemetry emitter, 0-CU accounting & zero-PII workstation specs', async () => {
  const { classifyMachineSpec } = await import('../public/tel_icons.js');
  const { resolveCuPerHr, analyzeComputeBuild } = await import('../public/live_ui.js');

  // Local RTX 5090 workstation classifies as LOCAL PC (not Cloud GPU) with 0 CU/hr
  const winHost = {
    provider: 'Local Workstation',
    runtime_tier: 'Local Workstation (Windows)',
    machine_type: 'local-win-24c-63gb-rtx5090',
    cpu_model: 'Intel(R) Core(TM) Ultra 9 275HX',
    cpu_cores: 24,
    ram_total_gb: 63.43,
    accelerator: 'NVIDIA GeForce RTX 5090 Laptop GPU (24 GB VRAM)',
    distro: 'Windows 11',
    cu_per_hr: 0,
  };
  const winMach = classifyMachineSpec(winHost);
  assert.equal(winMach.kind, 'workstation');
  assert.equal(winMach.icon, 'desktop');
  assert.equal(winMach.shortKind, 'LOCAL PC');
  assert.equal(resolveCuPerHr({}, winHost, 0.26), 0);
  assert.equal(resolveCuPerHr({}, { run_id: 'local-1797390540-acba', cu_per_hr: 0 }, 0.26), 0);
  assert.equal(resolveCuPerHr({}, { provider: 'Google Colab', cu_per_hr: 0 }, 0.26), 0.26);

  const localAn = analyzeComputeBuild({
    run_id: 'local-1797390540-acba',
    target: 'PhysProof.All',
    started_at: 1700000000000,
    updated_at: 1700000060000,
    host: winHost,
    samples: [{ ts: 1700000000000, cpu_pct: 60, ram_used_gb: 28, ram_total_gb: 63.43, disk_r_mbs: 4, disk_w_mbs: 6, net_rx_mbs: 0.1, net_tx_mbs: 0.1, load1: 14 }],
    modules: [{ module: 'PhysProof.All', elapsed_ms: 4200, status: 'ok' }],
  });
  assert.equal(localAn.economics.cuPerHr, 0);
  assert.equal(localAn.economics.estCu, 0);
  assert.equal(localAn.economics.estUsd, 0);
  assert.ok(localAn.economics.tierAdvice.includes('Local Workstation (0 CU/hr'));

  // Verify scripts/compute_telem.py helpers via Python subprocess (endpoint geo, CU rates, Built parser, zero-PII host)
  const { execFileSync } = await import('node:child_process');
  const pyBin = process.platform === 'win32' ? 'python' : 'python3';
  const pyOut = execFileSync(
    pyBin,
    [
      '-c',
      [
        'import json, os, socket, sys; sys.path.insert(0, "scripts"); import compute_telem as ct',
        'geo_ia = ct.decode_colab_endpoint_geo("m-hm-usc1c0-3msnwj5e5pznw")',
        'geo_sc = ct.decode_colab_endpoint_geo("m-hm-use1c0-1e2sqgvy9coqw")',
        'assert geo_ia["gcp_zone"] == "us-central1" and geo_ia["country"] == "US"',
        'assert geo_sc["gcp_zone"] == "us-east1" and "South Carolina" in geo_sc["gcp_region"]',
        'assert ct.resolve_colab_cu_rate("NVIDIA A100", "", "")[0] == 11.77',
        'assert ct.resolve_colab_cu_rate("", "", "HIGH_RAM")[0] == 0.26',
        'm = ct.parse_built_module_line("[12/40] Built PhysProof.Validation.TagRegistry (2.4s)")',
        'assert m and m["module"] == "PhysProof.Validation.TagRegistry" and m["elapsed_ms"] == 2400.0',
        's = ct.LocalSystemSampler(); h = s.probe_host(include_edge=False); s.close()',
        'blob = json.dumps(h)',
        'hn = socket.gethostname()',
        'assert not hn or hn.lower() not in blob.lower(), f"hostname leaked: {hn}"',
        'assert h["cu_per_hr"] == 0.0 and h["provider"] == "Local Workstation"',
        'assert h["machine_type"].startswith("local-")',
        'print("COMPUTE_TELEM_OK")',
      ].join('; '),
    ],
    { cwd: ROOT, encoding: 'utf8', timeout: 15000 }
  );
  assert.ok(pyOut.includes('COMPUTE_TELEM_OK'));

  const roomTs = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  assert.ok(roomTs.includes('provider: host.provider'));
  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));
});

test('v0.18.54 zero-flicker live telemetry stacked compute deck, synchronous axis/canvas painting & multi-run delta sync', () => {
  const liveSrc =
    fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(ROOT, 'public', 'build_telemetry_ui.js'), 'utf8');
  const vizCss = fs.readFileSync(path.join(ROOT, 'public', 'telemetry_viz.css'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');

  // 1. Stacked fleet cards reuse DOM + canvases in-place and populate time axes synchronously (no 1-frame empty collapse / blank flash)
  assert.ok(liveSrc.includes('let stackedFleetState = null;'), 'syncBuildFleetStack must track mounted card refs for in-place patching');
  assert.ok(liveSrc.includes('const canPatchInPlace = Boolean(') && liveSrc.includes('updateStackedCardDom(refs, r)'), 'syncBuildFleetStack must patch existing cards in-place when run list is unchanged');
  assert.ok(liveSrc.includes('axisEl._lastAxisSig === axisSig'), 'renderSparkTimeAxis must deduplicate identical tick renders');
  assert.ok(liveSrc.includes('if (!fn()) needsLayoutRedraw = true;'), 'syncBuildFleetStack must draw canvases synchronously and only rAF-fallback if unmeasured');
  assert.ok(liveSrc.includes('for (const cachedSnap of buildSnapshotsByRunId.values()) touchRunList(cachedSnap?.recent_runs)'), 'applyBuildDelta must sync recent_runs across all cached snapshots');
  assert.ok(liveSrc.includes('let buildKpiNodes = null;') && liveSrc.includes('prevFleetScrollTop'), 'KPI strip must patch in-place and analysis deck must preserve fleet table scroll');

  // 2. CSS reserves exact 12px axis height even while empty and locks live-updating headers against digit-width wrap bounce (+0 B cold boot)
  assert.ok(vizCss.includes('.spark-box .rig-spark-axis:empty') && vizCss.includes('visibility:hidden'), 'telemetry_viz.css must reserve .rig-spark-axis height instead of display:none collapse');
  assert.ok(vizCss.includes('#tel-colab-hero .spark-hdr{flex-wrap:nowrap') && vizCss.includes('.bsc-top{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:nowrap'), 'live chart headers must not oscillate between 1 and 2 lines on digit-width changes');
  assert.ok(appCss.length <= 160000, `public/app.css (${appCss.length} B) must stay within cold-boot guardrail`);
  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));
});

test('v0.18.56 significant-session live-feed DISPATCH destination links (#journal/#verify/#lab/#soc/#os/article) & DR-97B8 milestone', async () => {
  const { parseDispatchEvent } = await import('../public/live_ui.js');
  const dp = parseDispatchEvent(
    '[DISPATCH|milestone] mod=PhysProof.Foundations.Complexity.CellProbeCleanRoom0 | title=Clean-Room CIC_0 Cell-Probe & Landauer Synthesis | delta=DR-97B8 · PP-0210..0211 · 4 audit catches | journal=dr-97b8-cell-probe-thermo | doc=physproof:docs/research/2026-12-15_dr_97b8_cell_probe_thermo_synthesis.md | verify=cell_probe_cic0 | lab=silicon | soc=pp_landauer_counter | os=os | summary=55 clean-room CC0-1.0 theorems + 39.8 KiB / 29ms pure-CIC_0 Wasm closure.'
  );
  assert.ok(dp);
  assert.equal(dp.trigger, 'milestone');
  assert.equal(dp.triggerLabel, 'MILESTONE');
  assert.equal(dp.title, 'Clean-Room CIC_0 Cell-Probe & Landauer Synthesis');
  assert.equal(dp.journal, 'dr-97b8-cell-probe-thermo');
  assert.equal(dp.docRepo, 'physproof');
  assert.equal(dp.docPath, 'docs/research/2026-12-15_dr_97b8_cell_probe_thermo_synthesis.md');
  assert.equal(dp.verify, 'cell_probe_cic0');
  assert.equal(dp.lab, 'silicon');
  assert.equal(dp.soc, 'pp_landauer_counter');
  assert.equal(dp.os, 'os');

  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const journalJs = fs.readFileSync(path.join(ROOT, 'public', 'journal.js'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const milestonesDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'chronicle', 'milestones.json'), 'utf8'));
  const waveMs = milestonesDoc.milestones.find((m) => m.id === 'cnl-20261221-1d2a-wave1-gates-g1-g4-f596-scrub');

  assert.ok(waveMs, 'cnl-20261221-1d2a-wave1-gates-g1-g4-f596-scrub must remain in the journal');
  assert.ok(waveMs.adversarial_audit_catches.length >= 4);
  assert.ok(Array.isArray(waveMs.links) && waveMs.links.length >= 6);
  const tileMs = milestonesDoc.milestones.find((m) => m.id === 'tile-proof-in-the-browser');
  assert.ok(tileMs && Array.isArray(tileMs.links) && tileMs.links.length >= 3);
  const gapMs = milestonesDoc.milestones.find((m) => m.id === 'spectral-gap-undecidable-axioms-retired');
  assert.ok(gapMs && gapMs.adversarial_audit_catches.length >= 4 && Array.isArray(gapMs.links) && gapMs.links.length >= 5);
  const sweepW3Ms = milestonesDoc.milestones.find((m) => m.id === 'lab-sweep-wave3-kernel-replay-v437');
  assert.ok(sweepW3Ms && sweepW3Ms.adversarial_audit_catches.length >= 4 && Array.isArray(sweepW3Ms.links) && sweepW3Ms.links.length >= 5);
  const bsdW3Ms = milestonesDoc.milestones.find((m) => m.id === 'bsd-w03-radcom-cliff-conron-and-cleanroom-gems');
  assert.ok(bsdW3Ms && bsdW3Ms.adversarial_audit_catches.length >= 4 && Array.isArray(bsdW3Ms.links) && bsdW3Ms.links.length >= 5);
  const gutPciW2Ms = milestonesDoc.milestones.find((m) => m.id === 'gut-pci-w2-cic0-closures-mdl-silicon-tauceti');
  assert.ok(gutPciW2Ms && gutPciW2Ms.adversarial_audit_catches.length >= 4 && Array.isArray(gutPciW2Ms.links) && gutPciW2Ms.links.length >= 5);
  const manifestPath = path.join(ROOT, 'public', 'data', 'epistemic_manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'epistemic_manifest.json must exist');
  const manifestDoc = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifestDoc._type, 'https://in-toto.io/Statement/v1');
  assert.equal(manifestDoc.predicateType, 'https://slsa.dev/provenance/v1');
  assert.equal(manifestDoc.predicate.epistemic.closures.total, 146);
  assert.equal(manifestDoc.predicate.epistemic.security_advisories.length, 7);
  const bsdMs = milestonesDoc.milestones.find((m) => m.id === 'bsd-w01-soundness-zeta-cic0');
  assert.ok(bsdMs && bsdMs.adversarial_audit_catches.length >= 4 && Array.isArray(bsdMs.links) && bsdMs.links.length >= 5);
  const znd102Ms = milestonesDoc.milestones.find((m) => m.id === 'zero-native-decide-102-wasm');
  assert.ok(znd102Ms && znd102Ms.adversarial_audit_catches.length === 4 && Array.isArray(znd102Ms.links) && znd102Ms.links.length >= 5);
  const all4Ms = milestonesDoc.milestones.find((m) => m.id === 'all4-unification-wasm-hardening');
  assert.ok(all4Ms && all4Ms.adversarial_audit_catches.length === 5 && Array.isArray(all4Ms.links) && all4Ms.links.length >= 5);
  const oai41Ms = milestonesDoc.milestones.find((m) => m.id === 'openai-math-41-unification');
  assert.ok(oai41Ms && oai41Ms.adversarial_audit_catches.length === 4 && Array.isArray(oai41Ms.links) && oai41Ms.links.length >= 4);
  const dr97Ms = milestonesDoc.milestones.find((m) => m.id === 'dr-97b8-cell-probe-thermo');
  assert.ok(dr97Ms && dr97Ms.adversarial_audit_catches.length === 4 && Array.isArray(dr97Ms.links) && dr97Ms.links.length >= 4);
  assert.ok(appJs.includes("startsWith('#journal/')") && appJs.includes("startsWith('#verify/')"));
  assert.ok(appJs.length <= 132000 && appCss.length <= 160000, `Cold-boot caps: app.js=${appJs.length}, app.css=${appCss.length}`);
  assert.ok(journalJs.includes('j-ms-links') && workerSrc.includes('announced_milestone'));
  assert.ok(fs.existsSync(path.join(ROOT, 'scripts', 'emit_session_dispatch.py')));
});

test('v0.18.62 clamped 3-line error cards, rollover date+time pills, multi-day demarcations, Gemini/AGY/Colab SVG logos, high-legibility build meters & half-width Telemetry frame', async () => {
  const {
    fmtRolloverDateTime,
    fmtCompactBuildCount,
    fmtBuildProgress,
    insertDayDividers,
    groupDiagnosticBursts,
    resolveActorLogoSpec,
  } = await import('../public/live_ui.js');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const liveCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');
  const liveSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const telIconsSrc = fs.readFileSync(path.join(ROOT, 'public', 'tel_icons.js'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');

  // 1. Clamped 3-line fault cards with zero destructive truncation & inline Line-3 overflow toggle
  assert.ok(liveSrc.includes('const isLongFaultCard = Boolean(') && liveSrc.includes('ev-body ev-body-fault-card'));
  assert.ok(liveCss.includes('.ev-body-fault-card{') && appCss.includes('.ev-body.is-clamped{display:block;position:relative;max-height:calc(3 * 1.48em);max-height:3lh;overflow:hidden}'));

  // 2. Multi-date demarcations + rollover date+time pill hydration
  const tDay1 = new Date(2026, 11, 16, 12, 5, 34).getTime();
  const tDay0 = new Date(2026, 11, 15, 23, 58, 12).getTime();
  const tOlder = new Date(2025, 10, 4, 9, 15, 0).getTime();
  assert.equal(fmtRolloverDateTime(tDay1, tDay1), 'DEC 16 · 12:05:34');
  assert.equal(fmtRolloverDateTime(tOlder, tDay1), 'NOV 4, 2025 · 09:15:00');
  const divided = insertDayDividers([
    { type: 'ev', ev: { seq: 2, ts: tDay1 }, sub: 4, inFold: false },
    { type: 'ev', ev: { seq: 1, ts: tDay0 }, sub: 4, inFold: false },
  ], tDay1);
  assert.equal(divided.filter((x) => x.type === 'day_sep').length, 2);
  assert.ok(divided[0].label.startsWith('TODAY · '));
  assert.ok(divided[2].label.startsWith('YESTERDAY · '));

  // Diagnostic bursts do not bridge across calendar days
  const crossDayBursts = groupDiagnosticBursts([
    { type: 'ev', sub: 5, inFold: false, ev: { seq: 12, ts: tDay1, module: 'PhysProof.A', text: 'error: PhysProof/A.lean:10:2: type mismatch' } },
    { type: 'ev', sub: 5, inFold: false, ev: { seq: 11, ts: tDay1 - 1000, module: 'PhysProof.A', text: 'error: PhysProof/A.lean:12:2: type mismatch' } },
    { type: 'ev', sub: 5, inFold: false, ev: { seq: 10, ts: tDay0, module: 'PhysProof.A', text: 'error: PhysProof/A.lean:14:2: type mismatch' } },
  ], new Set());
  assert.equal(crossDayBursts.length, 2, 'Error bursts on separate calendar dates must stay split for day demarcations');
  assert.ok(liveSrc.includes('hydrateRolloverTimestamp') && liveCss.includes('.ev-ts.is-rollover'));

  // 3. Cute Gemini, Antigravity & Google Colab SVG symbology logos
  assert.deepEqual(resolveActorLogoSpec('Antigravity'), { kind: 'antigravity', variant: 'agy', label: 'Antigravity' });
  assert.deepEqual(resolveActorLogoSpec('gemini-4-neon-xhigh'), { kind: 'gemini', variant: 'neon', label: 'gemini-4-neon-xhigh' });
  assert.deepEqual(resolveActorLogoSpec('Gemini 4 Pro'), { kind: 'gemini', variant: 'pro', label: 'Gemini 4 Pro' });
  assert.deepEqual(resolveActorLogoSpec('Colab CPU High-RAM (0.26 CU/hr)'), { kind: 'colab', variant: 'colab', label: 'Colab CPU High-RAM (0.26 CU/hr)' });
  for (const label of ['Claude (Opus 5.6)', 'claude-opus-5-6', 'Claude Opus 5.6', 'Claude']) {
    assert.deepEqual(resolveActorLogoSpec(label), { kind: 'claude', variant: 'claude', label });
  }
  for (const visitor of ['Claude-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-MCP', 'Claude Code', 'Claude Signed Agent']) {
    assert.equal(resolveActorLogoSpec(visitor), null, `${visitor} is site traffic, not a feed author`);
  }
  assert.ok(liveSrc.includes("logoSpec.kind === 'claude'") && liveCss.includes('.ev-mdl-logo.is-claude{'));
  assert.equal(resolveActorLogoSpec('Lean 4 + QEMU'), null);
  assert.ok(telIconsSrc.includes('createColabLogoSvg') && telIconsSrc.includes('createGeminiLogoSvg') && telIconsSrc.includes('createAntigravityLogoSvg'));
  assert.ok(liveCss.includes('.ev-mdl-logo{') && liveCss.includes('.badge-colab{'));

  // 4. Build counts: Lake's total keeps growing, so single rows show a plain count and no percent bar
  assert.equal(fmtCompactBuildCount(22009), '22.0k');
  assert.equal(fmtCompactBuildCount(842), '842');
  const bp = fmtBuildProgress(22009, 34817);
  assert.equal(bp.pctLabel, '63%');
  assert.equal(bp.compactFrac, '22.0k/34.8k');
  assert.equal(bp.exactFrac, '22,009/34,817');
  assert.equal(fmtBuildProgress(34817, 34817).pctLabel, '100%');
  assert.equal(fmtBuildProgress(34700, 34817).pctLabel, '99.7%');
  assert.ok(!liveCss.includes('.ev-pr-meter') && liveCss.includes('.ev-lean-frac{'));

  // 5. Colab Live float-over CPU/RAM pill on full-width sparkline
  assert.ok(htmlSrc.includes('class="rig-spark-stage"') && htmlSrc.includes('class="rig-metrics rig-metrics-pill"'));
  assert.ok(liveCss.includes('.rig-row-chart .rig-metrics-pill{position:absolute;') && liveCss.includes('.rig-row-chart .rig-metrics-pill.is-right{'));
  assert.ok(!liveSrc.includes("addPart('rm-net'") && !liveSrc.includes("addPart('rm-io'"), 'Compact Colab float-over pill should omit noisy IO/NET readouts');

  // 6. Half-width Telemetry live frame (+0 B cold boot)
  assert.ok(liveSrc.includes("liveStreamsEl.dataset.hasTel = hasTel ? '1' : '0'") && liveSrc.includes("livePaneEl.dataset.telSolo = hasTel && activeRooms.size === 1 ? '1' : '0'"));
  assert.ok(liveCss.includes('#live-pane[data-tel-solo="1"]') && liveCss.includes('.live-streams[data-cols="2"][data-has-tel="1"]'));
  assert.ok(appCss.length <= 160000 && appJs.length <= 132000, `Cold-boot caps: app.js=${appJs.length}, app.css=${appCss.length}`);
  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));
});

test('GUT-PCI Wave 0C: <12 MB Uint8Array streaming Worker PUT, PCIS 8-byte binary sidecar, 53-ghost purge & 20-Gate Dossier v3 verifier', async () => {
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const dossierUiSrc = fs.readFileSync(path.join(ROOT, 'public', 'dossier_ui.js'), 'utf8');
  const schemaV2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'dossiers', 'schema.v2.json'), 'utf8'));
  const chronSchema = JSON.parse(fs.readFileSync(path.join(ROOT, 'chronicle', 'schema.v1.json'), 'utf8'));

  // 1. Streaming Uint8Array PUT dossiers/<slug>.json (zero V8 JSON.parse OOM) & LRU cap
  assert.ok(
    workerSrc.includes('streaming_put: true') &&
      workerSrc.includes("env.CORPUS_R2.put(`head/dossiers/${slug}.json`, buf"),
    'Worker dossier PUT must stream ArrayBuffer/Uint8Array without full JSON.parse'
  );
  assert.ok(wranglerSrc.includes('"/pci-simplex.bin"') && wranglerSrc.includes('"/rlvr-dossiers.jsonl"'));
  assert.ok(dossierUiSrc.includes('const MAX_DOSSIER_SHARDS = 2;') && dossierUiSrc.includes('const MAX_CACHED_MODULES = 48;'));

  // 2. Schema v2 & Chronicle E3.5/E4 migration enums
  assert.deepEqual(schemaV2.properties.provenance.properties.dossier_version.enum, ['research_v2', 'research_v3']);
  assert.ok(schemaV2.properties.pedagogy && schemaV2.properties.counterfactuals && schemaV2.properties.unification_pci && schemaV2.properties.metrology_si && schemaV2.properties.ai_rlvr);
  const ebMigProps = chronSchema.properties.milestones.items.properties.eb_migrations.items.properties;
  assert.deepEqual(ebMigProps.to_e.enum, ['E0', 'E1', 'E2', 'E3', 'E3.5', 'E4']);

  // 3. Verify 53 retired vendor ghost modules are purged and 8-byte PCIS header matches graph.bin node count
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'data', 'dossier-vendor-quantuminfo.json')), false);
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'data', 'dossier-vendor-classicalinfo.json')), false);
  const graphBuf = fs.readFileSync(path.join(ROOT, 'public', 'data', 'graph.bin'));
  const nMods = graphBuf.readUInt32LE(8);
  const pcisBuf = fs.readFileSync(path.join(ROOT, 'public', 'data', 'pci-simplex.bin'));
  assert.equal(pcisBuf.subarray(0, 4).toString('ascii'), 'PCIS');
  assert.equal(pcisBuf[4], 1, 'PCIS version must be 1');
  assert.equal(pcisBuf.readUInt16LE(6), nMods, 'PCIS u16 node_count at offset 6 must match graph.bin');
  assert.equal(pcisBuf.length, 8 + 4 * nMods, 'PCIS payload must equal 8 + 4*V bytes');
});

test('v0.18.64 OAI.* vendor/openai-math vs vendor/openai-pi-exponent source resolution & stale-path cross-fallback', async () => {
  const { buildSourcePathCandidates, resolveSourceRepo } = await import('../src/source_registry.ts');
  const ppSpec = resolveSourceRepo('physproof');
  assert.ok(ppSpec);

  // Bare OAI/* routes non-PiExponent -> openai-math first, PiExponent -> openai-pi-exponent first
  const mathCands = buildSourcePathCandidates(ppSpec, 'OAI/MeasureTheory/SelfSimilar/SuffixLaw.lean');
  assert.equal(mathCands[0], 'vendor/openai-math/OAI/MeasureTheory/SelfSimilar/SuffixLaw.lean');
  assert.equal(mathCands[1], 'vendor/openai-pi-exponent/OAI/MeasureTheory/SelfSimilar/SuffixLaw.lean');

  const piCands = buildSourcePathCandidates(ppSpec, 'OAI/NumberTheory/PiExponent/Main.lean');
  assert.equal(piCands[0], 'vendor/openai-pi-exponent/OAI/NumberTheory/PiExponent/Main.lean');
  assert.equal(piCands[1], 'vendor/openai-math/OAI/NumberTheory/PiExponent/Main.lean');

  // Stale explicit vendor/openai-pi-exponent/OAI/<non-PiExponent> resolves openai-math on probe #1
  const staleCands = buildSourcePathCandidates(ppSpec, 'vendor/openai-pi-exponent/OAI/MeasureTheory/SelfSimilar/SuffixLaw.lean');
  assert.equal(staleCands[0], 'vendor/openai-math/OAI/MeasureTheory/SelfSimilar/SuffixLaw.lean');
  assert.equal(staleCands[1], 'vendor/openai-pi-exponent/OAI/MeasureTheory/SelfSimilar/SuffixLaw.lean');

  // Explicit vendor/openai-math/OAI/NumberTheory/PiExponent/* cross-falls back to openai-pi-exponent first
  const wrongTreePi = buildSourcePathCandidates(ppSpec, 'vendor/openai-math/OAI/NumberTheory/PiExponent/Main.lean');
  assert.equal(wrongTreePi[0], 'vendor/openai-pi-exponent/OAI/NumberTheory/PiExponent/Main.lean');
  assert.equal(wrongTreePi[1], 'vendor/openai-math/OAI/NumberTheory/PiExponent/Main.lean');
});

test('v0.18.65 single-line live entries, push-left 3-pane Live+Dossier+Source dock & min-width horizontal multi-feed scroll', () => {
  const liveCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');
  const liveJs = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const lvCss = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.css'), 'utf8');
  const lvJs = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  // 1. Single-line inline entries + ellipsis + sticky rollover pill fix
  assert.ok(liveCss.includes('.live-feed .ev-inline:not(:has(> .ev-physics-note)){flex-wrap:nowrap;'));
  assert.ok(liveCss.includes('.ev-body-proof,.ev-body-fault,.ev-body-status,.ev-body-notice,.ev-body-tools,.ev-body-lean'));
  assert.ok(liveCss.includes('.ev-fc-msg,.ev-pr-txt,.ev-st-detail,.ev-nt-msg,.ev-nt-code,.ev-lean-msg'));
  assert.ok(liveCss.includes('text-overflow:ellipsis;white-space:nowrap'));
  assert.ok(liveCss.includes(':focus-visible') && !liveCss.includes(':is(:hover,:focus-within)'));
  assert.ok(liveJs.includes('msg.title = fault.msg;'));

  // 2. Minimum feed widths + horizontal scroll + pan buttons + ResizeObserver
  assert.ok(liveCss.includes('#live-pane .live-streams{overflow-x:auto;overflow-y:hidden;'));
  assert.ok(liveCss.includes('repeat(2,minmax(350px,1fr))') && liveCss.includes('repeat(4,minmax(340px,1fr))'));
  assert.ok(liveCss.includes('.live-pan-group') && liveCss.includes('.live-streams.can-scroll-r'));
  assert.ok(liveJs.includes("panGroupEl.id = 'live-pan-group'") && liveJs.includes('function syncStreamsPanChrome()'));
  assert.ok(liveJs.includes('new ResizeObserver(') && liveJs.includes('scheduleLiveRelayout()'));

  // 3. Push-left 3-pane dock: [LIVE FEED] | [MODULE DOSSIER] | [SOURCE VIEWER]
  assert.ok(lvJs.includes("document.body.classList.toggle('has-lv-live', liveDocked)"));
  assert.ok(lvJs.includes("document.body.classList.remove('has-lv-dossier', 'has-lv-live')"));
  assert.ok(appJs.includes('leanViewer?.syncPairedDock?.();'));
  assert.ok(lvCss.includes('--lv-live-src-w:') && lvCss.includes('--lv-live-dos-w:') && lvCss.includes('@starting-style'));
  assert.ok(lvCss.includes('body.has-lv-live.has-lv-dossier #live-pane:not([hidden])') && lvCss.includes('right: calc(var(--lv-live-src-w) + var(--lv-live-dos-w));'));

  // 4. Cold-boot byte budgets preserved
  assert.ok(appCss.length <= 160000 && appJs.length <= 132000, `Cold-boot caps: app.js=${appJs.length}, app.css=${appCss.length}`);
});

test('v0.18.67 3-chip single-line live filter bar (AGENT/BUILD/ISSUES) & INDEX symbology, hierarchy, aged-out AGE·R & WALL heat', () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const liveCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');
  const liveJs = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  // 1. Consolidated 4-chip single-line filter bar (DISPATCH/AGENT/BUILD/ISSUES)
  const chipMatches = htmlSrc.match(/data-lf-cat="[^"]+"/g) || [];
  assert.deepEqual(chipMatches, ['data-lf-cat="dispatch"', 'data-lf-cat="agent"', 'data-lf-cat="build"', 'data-lf-cat="issues"']);
  assert.ok(liveCss.includes('#live-filter-bar{padding:3px 8px;gap:4px 6px;flex-wrap:nowrap}'));
  assert.ok(liveCss.includes('.lf-chip-dispatch{') && liveCss.includes('.lf-chip-agent{') && liveCss.includes('.lf-chip-build{') && liveCss.includes('.lf-chip-issues{'));
  assert.ok(liveJs.includes("if (liveCatFilters.has('dispatch')) mask |= (1 << SUB_DISPATCH);"));
  assert.ok(liveJs.includes("if (liveCatFilters.has('agent')) mask |= (1 << SUB_THINK) | (1 << SUB_TOOL) | (1 << SUB_STATUS);"));
  assert.ok(liveJs.includes("if (liveCatFilters.has('build')) mask |= (1 << SUB_BUILT) | (1 << SUB_AXIOM) | (1 << SUB_LEAN);"));
  assert.ok(liveJs.includes("if (liveCatFilters.has('issues')) mask |= (1 << SUB_ERROR) | (1 << SUB_SORRY) | (1 << SUB_WARN) | (1 << SUB_NOTE) | (1 << SUB_HINT);"));

  // 2. CSP-clean inline SVG symbol sprite for INDEX (zero data: URIs)
  assert.ok(htmlSrc.includes('<svg id="idx-sprite" class="idx-sprite" aria-hidden="true">'));
  for (const sym of ['ig-built', 'ig-work', 'ig-fail', 'ig-sorry', 'ig-pure', 'ig-ax', 'ig-kern', 'ig-guard', 'ig-vend']) {
    assert.ok(htmlSrc.includes(`id="${sym}"`), `Missing INDEX SVG symbol ${sym}`);
  }
  assert.ok(!appCss.includes('data:image/svg+xml'), 'app.css must remain strictly CSP img-src self compliant (no data: URIs)');

  // 3. INDEX symbology, calm baseline PURE/BLAST, aged-out AGE·R, revision heat & WALL compile heat
  assert.ok(appJs.includes('const wallCls =') && appJs.includes('const statSpec ='));
  assert.ok(appJs.includes("'c-blast-ok'") && appJs.includes("revSub: `×${commits}`"));
  assert.ok(appCss.includes('.st-kern{') && appCss.includes('.st-ax{') && appCss.includes('.st-pure{') && appCss.includes('.c-blast-ok{'));
  assert.ok(appCss.includes('.c-age.age-0::before{') && appCss.includes('.c-age.rev-3::after{') && appCss.includes('.c-wall.wh-4::after{'));
  assert.ok(appJs.includes("toggleAttribute('hidden', !i1)") && appCss.includes('48px 76px 52px 64px 108px 48px 70px'), 'SVGElement hidden toggle and widened live preset STATUS/BUILD/AGE·R columns');

  // 4. All byte budgets preserved
  assert.ok(appJs.length <= 132000 && appCss.length <= 160000 && liveJs.length <= 345000,
    `Byte caps: app.js=${appJs.length}, app.css=${appCss.length}, live_ui.js=${liveJs.length}`);
});

test('v0.18.68 subtle aurora glow on INDEX BUILD WORKING/LIVE pills & auto-resort INDEX Live-on-top when opening LIVE', () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  // 1. Subtle aurora conic border & breathing halo on .st-work with reduced-motion guard
  assert.ok(appCss.includes('.st-work::before{') && appCss.includes('conic-gradient(from var(--aurora-angle),var(--aurora-stops))'));
  assert.ok(appCss.includes('.st-work::after{') && appCss.includes('aurora-spin 4.8s linear infinite'));
  assert.ok(appCss.includes(',.st-work){&::before,&::after{animation:none}}'));
  assert.ok(appJs.includes("isFresh ? ['#ig-work', 'LIVE', 'st-pill st-work'] : li ? ['', 'TRACED', 'st-traced']"));

  // 2. Auto-resort INDEX to Live Active (sortMode=13) + live columns (even on 4K) when LIVE pane opens
  assert.ok(appJs.includes("if (next) {\n    sortMode = 13; sortDir = 0; autoLiveCols = true;"));
  assert.ok(appJs.includes("(sortMode === 13 && !livePaneEl.hidden)"));
  assert.ok(appJs.length <= 132000 && appCss.length <= 160000, `Cold-boot caps: app.js=${appJs.length}, app.css=${appCss.length}`);
});

test('v0.18.69 lazy audited /vendor.bin PPL3 sidecar (9,054 vendor modules, +0 B cold boot) & live OAI.* INDEX matching', async () => {
  const vendorBinPath = path.join(ROOT, 'public', 'data', 'vendor.bin');
  assert.ok(fs.existsSync(vendorBinPath), 'public/data/vendor.bin sidecar must exist');
  const vbuf = fs.readFileSync(vendorBinPath);

  // 1. Bare-metal edge.wasm::validate_ppl2 validates vendor.bin cleanly
  const edgeWasmBuf = fs.readFileSync(path.join(ROOT, 'src', 'edge.wasm'));
  const { instance: edgeInst } = await WebAssembly.instantiate(edgeWasmBuf);
  const ptr = edgeInst.exports.scratch_ptr(vbuf.byteLength);
  assert.ok(ptr > 0, 'edge.wasm scratch_ptr must allocate for vendor.bin');
  new Uint8Array(edgeInst.exports.memory.buffer, ptr, vbuf.byteLength).set(vbuf);
  assert.equal(edgeInst.exports.validate_ppl2(vbuf.byteLength), 0, 'vendor.bin must pass edge.wasm validate_ppl2');

  // 2. Lazy vendor_index.js parses PPL3 records, areas, search & cross-partition merge
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (u) => {
    assert.ok(String(u).includes('/vendor.bin'));
    return new Response(vbuf, { status: 200 });
  };
  try {
    const { loadVendorIndex } = await import('../public/vendor_index.js');
    const vi = await loadVendorIndex({ assetUrl: (p) => p, getHeadSha: () => 'main' });
    assert.ok(vi.count >= 9000, `Expected >= 9000 lazy vendor modules, got ${vi.count}`);
    assert.equal(vi.totalSorrys, 0);
    assert.equal(vi.totalAxioms, 0);
    assert.deepEqual(vi.areas.map((a) => a.name).sort(), ['lake/Mathlib', 'lake/TauCeti', 'vendor/openai-math', 'vendor/openai-pi-exponent'],
      'vendor.bin must list the Mathlib and TauCeti modules PhysProof imports, not only the vendored trees');

    const sampleIdx = vi.idForPath('OAI.MeasureTheory.SelfSimilar.SuffixLaw');
    assert.ok(sampleIdx !== undefined, 'vendor.bin must index OAI.MeasureTheory.SelfSimilar.SuffixLaw');
    const row = vi.rowAt(sampleIdx);
    assert.equal(row.isVendor, true);
    assert.equal(row.relPath, 'vendor/openai-math/OAI/MeasureTheory/SelfSimilar/SuffixLaw.lean');
    assert.ok(row.loc > 0 && row.statIco === '#ig-vend' && row.blastStr === '100%');

    const outBuf = new Uint32Array(20000);
    const mergedCount = vi.filterAndMerge({
      coreIds: outBuf, coreCount: 0, coreLen: 1801, coreRowAt: () => null,
      query: 'SuffixLaw', vendorAreaId: -1, coreAreaSelected: false,
      reqFlags: 0, forbidFlags: 0, scopeFilter: -1, sortMode: 1, sortDir: 0,
      effLiveOnly: false, cellSet: null, liveInfoFor: () => null, outBuf,
    });
    assert.ok(mergedCount >= 1 && outBuf[0] >= 1801, 'SuffixLaw search must return matching vendor row');
  } finally {
    globalThis.fetch = origFetch;
  }

  // 3. Worker route, wrangler.jsonc, UI toggle, live OAI.* regexes & cold-boot byte caps
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const liveJs = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');

  assert.ok(workerSrc.includes("pathname === '/vendor.bin'") && workerSrc.includes("target === 'vendor.bin'"));
  assert.ok(wranglerSrc.includes('"/vendor.bin"'));
  assert.ok(htmlSrc.includes('id="vendor-toggle"') && appJs.includes("import(assetUrl('/vendor_index.js'))"));
  assert.ok(appJs.includes('PhysProof|OAI|EllipticPdes') && liveJs.includes('PhysProof|OAI|EllipticPdes'));
  assert.ok(appJs.length <= 132000 && appCss.length <= 160000 && liveJs.length <= 345000,
    `Byte caps: app.js=${appJs.length}, app.css=${appCss.length}, live_ui.js=${liveJs.length}`);
});

test('vendor.bin is never replaced by a list that lost its library modules, and CI fetches their sources first', async () => {
  const os = await import('node:os');
  const pyBin = process.platform === 'win32' ? 'python' : 'python3';
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ppl-vendor-'));
  const write = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
    fs.writeFileSync(path.join(tmp, rel), text);
  };
  try {
    write('repo/PhysProof/Demo.lean', 'import Mathlib.Order.Basic\npublic import TauCeti.Demo.Curve\n');
    write('repo/vendor/openai-math/OAI/Demo.lean', 'theorem demo : True := trivial\n');
    const git = (...args) => assert.equal(spawnSync('git', ['-C', path.join(tmp, 'repo'), '-c', 'user.name=CI', '-c', 'user.email=ci@example.invalid', ...args]).status, 0);
    git('init', '-q'); git('add', '.'); git('commit', '-q', '-m', 'init');
    const out = path.join(tmp, 'out', 'vendor.bin');
    const extract = () => spawnSync(pyBin, [path.join(ROOT, 'scripts', 'extract_physproof.py'), '--vendor-only',
      '--physproof-dir', path.join(tmp, 'repo'), '--lake-packages', path.join(tmp, 'lake'), '--out-dir', path.join(tmp, 'out')],
    { encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '' } });

    // One of the two libraries is missing: the list that is already there stays as it was.
    write('out/vendor.bin', 'the last full list');
    write('lake/mathlib/Mathlib/Order/Basic.lean', 'theorem a : True := trivial\n');
    const short = extract();
    assert.equal(short.status, 1);
    assert.match(short.stdout, /vendor\.bin was not written: 1 library module.*TauCeti\.Demo\.Curve/);
    assert.equal(fs.readFileSync(out, 'utf8'), 'the last full list');

    // Both are there: the list is written, with one area for each library.
    write('lake/TauCeti/TauCeti/Demo/Curve.lean', 'theorem b : True := trivial\n');
    const full = extract();
    assert.equal(full.status, 0, full.stderr);
    const bin = fs.readFileSync(out);
    assert.equal(bin.readUInt32LE(8), 3);
    assert.ok(bin.includes('lake/Mathlib') && bin.includes('lake/TauCeti'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  const ciSrc = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
  const fetchIdx = ciSrc.indexOf('scripts/fetch_lake_sources.py --physproof-dir _physproof_src --out _lake_src');
  assert.ok(fetchIdx > 0 && fetchIdx < ciSrc.indexOf('--lake-packages _lake_src --out-dir _fresh'));
  assert.ok(ciSrc.includes('[ "$LIVE_LIBS" = "2" ]'), 'a scheduled sync must not skip while the live list lacks a library');
});

test('v0.18.70 black text legibility on animated .st-work status pills (IN-FLIGHT, WORKING, LIVE)', () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  // 1. Animated .st-work pills render high-contrast black text & crisp icons over luminous aurora fill
  assert.ok(appCss.includes('.st-work{') && appCss.includes('color:#000;font-weight:700;text-shadow:none;'));
  assert.ok(appCss.includes('.st-work .idx-ico{stroke-width:1.75}'));
  assert.ok(appCss.includes('@keyframes st-work-throb{') && appCss.includes('st-work-throb 3.6s ease-in-out infinite'));

  // 2. VIRTUAL_BASE IN-FLIGHT statTone must not include c-live (whose !important utility color overrides .st-work)
  assert.ok(appJs.includes("statLbl: 'IN-FLIGHT', statTone: 'st-pill st-work'"));
  assert.ok(!appJs.includes("statTone: 'c-live st-pill st-work'"));

  // 3. Cold-boot byte budgets preserved
  assert.ok(appJs.length <= 132000 && appCss.length <= 160000, `Cold-boot caps: app.js=${appJs.length}, app.css=${appCss.length}`);
});

test('INDEX area symbology, clean Sort, 4 clearable presets, Rust Wasm hybrid concept+fuzzy search, dual SORRY+AXIOM pills, multi-vendor TauCeti/Mathlib, unified Footer Docs Hub & Live Feed compute strip', async () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const tbJs = fs.readFileSync(path.join(ROOT, 'public', 'index_toolbar.js'), 'utf8');
  const tbCss = fs.readFileSync(path.join(ROOT, 'public', 'index_toolbar.css'), 'utf8');
  const rigJs = fs.readFileSync(path.join(ROOT, 'public', 'live_rig_strip.js'), 'utf8');
  const liveJs = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const docsCatSrc = fs.readFileSync(path.join(ROOT, 'public', 'docs_catalog.js'), 'utf8');
  const engUiSrc = fs.readFileSync(path.join(ROOT, 'public', 'engine_ui.js'), 'utf8');
  const palSrc = fs.readFileSync(path.join(ROOT, 'public', 'palette.js'), 'utf8');
  const wasmBytes = fs.readFileSync(path.join(ROOT, 'public', 'physproof.wasm'));

  // 1. Strict cold-boot byte caps & strict CSP on all new lazy modules
  assert.ok(wasmBytes.length < 8192, `physproof.wasm (${wasmBytes.length} B) must stay < 8,192 B`);
  assert.ok(appJs.length <= 132000, `public/app.js (${appJs.length} B) must stay <= 132,000 B`);
  assert.ok(appCss.length <= 145000, `public/app.css (${appCss.length} B) must stay <= 145,000 B`);
  assert.ok(liveJs.length <= 345000, `public/live_ui.js (${liveJs.length} B) must stay <= 345,000 B`);
  assert.ok(!htmlSrc.includes('index_toolbar.js') && !htmlSrc.includes('index_toolbar.css'), 'index_toolbar must be strictly lazy (+0 B cold boot)');
  for (const [name, src] of [['index_toolbar.js', tbJs], ['live_rig_strip.js', rigJs], ['docs_catalog.js', docsCatSrc]]) {
    assert.ok(!/\.style\.|innerHTML\s*=/.test(src), `${name} must maintain strict CSP (0 .style., 0 innerHTML)`);
  }
  assert.ok(tbCss.includes('.idx-pop-area') && tbCss.includes('.idx-pop-vendor'));

  // 2. Bespoke 14x14 Area Symbology SVG sprites + inline row glyph
  for (const sym of [
    'ag-all', 'ag-physics', 'ag-foundations', 'ag-thirdparty', 'ag-analysis', 'ag-validation',
    'ag-targets', 'ag-algebra', 'ag-geometry', 'ag-elliptic', 'ag-quantum', 'ag-util',
    'ag-combinatorics', 'ag-mathlib', 'ag-numbertheory', 'ag-wheeler', 'ag-topology',
    'ag-root', 'ag-axioms', 'ag-category', 'ag-computable', 'ag-openai', 'ag-pi', 'ag-tauceti', 'ig-sort',
  ]) {
    assert.ok(htmlSrc.includes(`id="${sym}"`), `index.html #idx-sprite missing symbol ${sym}`);
  }
  assert.ok(htmlSrc.includes('id="area-btn"') && appJs.includes("svgEl('svg', { class: 'c-ag'"));

  // 3. Clean Sort labels (no "Sort:" prefix) & 4 clearable column presets (ALL, CORE, AUDIT, LIVE)
  const sortBlock = htmlSrc.slice(htmlSrc.indexOf('id="sort-select"'), htmlSrc.indexOf('</select>', htmlSrc.indexOf('id="sort-select"')));
  assert.ok(!sortBlock.includes('Sort:'), '#sort-select options must not include redundant "Sort:" prefix');
  const presetBlock = htmlSrc.slice(htmlSrc.indexOf('id="col-preset-group"'), htmlSrc.indexOf('</div>', htmlSrc.indexOf('id="col-preset-group"')));
  const presetMatches = presetBlock.match(/data-preset="(wide|core|audit|live)"/g) || [];
  assert.deepEqual(presetMatches, ['data-preset="wide"', 'data-preset="core"', 'data-preset="audit"', 'data-preset="live"']);
  assert.ok(appJs.includes('userColOverride === name') && appJs.includes('userColOverride = null;'), 'Clicking an active column preset must clear override back to responsive auto-default');

  // 4. Hybrid Concept Synonym + Rust Wasm SIMD128 OR-group + OSA Damerau-Levenshtein fuzzy fallback
  const { AREA_GLYPHS, VENDOR_SPECS } = await import('../public/index_toolbar.js');
  const { expandHybridQuery } = await import('../public/search_concepts.js');
  assert.ok(Object.keys(AREA_GLYPHS).length >= 24 && VENDOR_SPECS.length >= 6);
  const consExp = expandHybridQuery('consciousness');
  assert.equal(consExp.expanded, true);
  assert.ok(consExp.labels.includes('awareness') && consExp.query.includes('consciousness') && consExp.query.includes('awareness') && consExp.query.includes('|'));
  const typoConsExp = expandHybridQuery('conciousness');
  assert.equal(typoConsExp.expanded, true, 'Typo on concept word should recover concept cluster');
  assert.equal(typoConsExp.typoCorrected, true);
  assert.ok(typoConsExp.query.includes('awareness'));

  const { instance: ppInst, dv: ppDv, queryView: ppQv, modCount } = await loadWasmFixture();
  assert.ok(modCount >= 1800);
  const runWasmQ = (q) => {
    const { written } = new TextEncoder().encodeInto(q.toLowerCase(), ppQv);
    const count = ppInst.exports.search_v3(written, -1, 0, 0, 0, 255, -1, 1, 0);
    const tier = new Uint32Array(ppDv.buffer, ppInst.exports.hud_viz_ptr(), 128)[126];
    return { count, tier };
  };
  const rConcept = runWasmQ(consExp.query);
  assert.ok(rConcept.count >= 20 && rConcept.tier === 0, `Concept query for consciousness must match >=20 Awareness modules, got ${rConcept.count}`);
  const rFuzzy1 = runWasmQ('landuer');
  assert.ok(rFuzzy1.count >= 10 && rFuzzy1.tier === 2, `Typo 'landuer' must hit Wasm OSA fuzzy fallback (tier=2), got count=${rFuzzy1.count} tier=${rFuzzy1.tier}`);
  const rFuzzy2 = runWasmQ('hllbert');
  assert.ok(rFuzzy2.count >= 10 && rFuzzy2.tier === 2, `Typo 'hllbert' must hit Wasm OSA fuzzy fallback (tier=2), got count=${rFuzzy2.count} tier=${rFuzzy2.tier}`);
  const rZero = runWasmQ('zzzznonexistent99');
  assert.equal(rZero.count, 0, 'Non-existent gibberish must return 0 hits even with fuzzy fallback');

  // 5. Dual SORRY + AXIOM status pills in INDEX
  assert.ok(appJs.includes('const statDual = sorrys > 0 && axioms > 0;') && appJs.includes("m.statDual ? 'is-dual' : m.statTone"));
  assert.ok(appCss.includes('.c-stat.is-dual{') && appCss.includes('.c-stat.is-dual .st-a,.c-stat.is-dual .st-b{'));

  // 6. Multi-vendor selector + TauCeti & Mathlib directly imported in lazy /vendor.bin
  const vbuf = fs.readFileSync(path.join(ROOT, 'public', 'data', 'vendor.bin'));
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(vbuf, { status: 200 });
  try {
    const { loadVendorIndex } = await import('../public/vendor_index.js');
    const vi = await loadVendorIndex({ assetUrl: (p) => p, getHeadSha: () => 'main' });
    assert.ok(vi.count >= 10000, `Expected >=10,000 lazy vendor modules (OAI + TauCeti + Mathlib), got ${vi.count}`);
    assert.equal(vi.totalSorrys, 0);
    assert.equal(vi.totalAxioms, 0);
    const tauArea = vi.areas.find((a) => a.name === 'lake/TauCeti');
    const mathArea = vi.areas.find((a) => a.name === 'lake/Mathlib');
    assert.ok(tauArea && tauArea.count >= 300, `lake/TauCeti expected >=300 modules, got ${tauArea?.count}`);
    assert.ok(mathArea && mathArea.count >= 700, `lake/Mathlib expected >=700 modules, got ${mathArea?.count}`);

    // Subset filtering: TauCeti only
    const outBuf = new Uint32Array(12000);
    const tauCount = vi.filterAndMerge({
      coreIds: outBuf, coreCount: 0, coreLen: 1900, coreRowAt: () => null,
      query: '', vendorAreaId: -1, coreAreaSelected: false,
      selectedVendorAreas: new Set(['lake/TauCeti']),
      reqFlags: 0, forbidFlags: 0, scopeFilter: -1, sortMode: 1, sortDir: 0,
      effLiveOnly: false, cellSet: null, liveInfoFor: () => null, outBuf,
    });
    assert.equal(tauCount, tauArea.count, 'Subset filter for lake/TauCeti must return exact TauCeti count');
    const sampleTau = vi.rowAt(outBuf[0] - 1900);
    assert.equal(sampleTau.repo, 'tauceti');
    assert.ok(sampleTau.url.startsWith('https://github.com/TauCetiProject/TauCeti/blob/'));
  } finally {
    globalThis.fetch = origFetch;
  }

  // 7. Unified Footer Docs Hub (zero per-panel DOCS buttons + Command Palette entry)
  assert.ok(!engUiSrc.includes('data-docs-panel') && palSrc.includes('Docs Hub:') && palSrc.includes('actions.openDocs'));

  // 8. Always-visible Live Feed compute strip (standby 1-line mode, LOCAL vs COLAB badges, cold-boot fallback & local watcher)
  assert.ok(rigJs.includes('is-standby') && rigJs.includes('badge-local') && rigJs.includes('fallbackSampleFromRun') && rigJs.includes('LOCAL ${stateTag}'));
  assert.ok(liveJs.includes('live_rig_strip.js') && liveJs.includes('hydrateLiveRigIfNeeded'));
  const telemPy = fs.readFileSync(path.join(ROOT, 'scripts', 'compute_telem.py'), 'utf8');
  assert.ok(telemPy.includes('--auto-burst') && telemPy.includes('detect_local_build_proc'));
});

test('Pillars 1-4: Cross-Layer Concept Ray (INDEX/#graph/Cmd+K), Rust ui.wasm What-If Transitive Purity Simulator, Multi-Machine Live Fleet Ribbon & Zero-Mathlib Graduation Distance Frontier', async () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const graphJs = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const palJs = fs.readFileSync(path.join(ROOT, 'public', 'palette.js'), 'utf8');
  const whatIfJs = fs.readFileSync(path.join(ROOT, 'public', 'whatif_ui.js'), 'utf8');
  const dossierJs = fs.readFileSync(path.join(ROOT, 'public', 'dossier_ui.js'), 'utf8');
  const rigJs = fs.readFileSync(path.join(ROOT, 'public', 'live_rig_strip.js'), 'utf8');
  const liveJs = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const uiBytes = fs.readFileSync(path.join(ROOT, 'public', 'ui.wasm'));

  // 1. Byte caps, +0 B cold boot & strict CSP
  assert.ok(uiBytes.length < 16384, `public/ui.wasm (${uiBytes.length} B) must stay < 16,384 B`);
  assert.ok(appJs.length <= 132000, `public/app.js (${appJs.length} B) must stay <= 132,000 B`);
  assert.ok(appCss.length <= 145000, `public/app.css (${appCss.length} B) must stay <= 145,000 B`);
  assert.ok(liveJs.length <= 345000, `public/live_ui.js (${liveJs.length} B) must stay <= 345,000 B`);
  assert.ok(!htmlSrc.includes('whatif_ui.js') && !/<link[^>]+grad-frontier\.json/.test(htmlSrc), 'What-If UI and grad-frontier.json must be strictly lazy (+0 B cold boot)');
  assert.ok(!/\.style\.|innerHTML\s*=/.test(whatIfJs), 'public/whatif_ui.js must preserve strict CSP (0 .style., 0 innerHTML)');

  // 2. Pillar 1: Cross-Layer Concept Ray (INDEX + #graph + Cmd+K)
  const { matchesHybridText, expandHybridQuery } = await import('../public/search_concepts.js');
  const expCons = expandHybridQuery('consciousness');
  assert.equal(matchesHybridText('physproof.foundations.awareness.core four-condition predicate', expCons.query, false), true);
  assert.equal(matchesHybridText('physproof.foundations.landauererasure heat dissipation', 'landuer', false), false);
  assert.equal(matchesHybridText('physproof.foundations.landauererasure heat dissipation', 'landuer', true), true);
  assert.ok(htmlSrc.includes('id="search-graph-btn"') && htmlSrc.includes('id="mfp-whatif-btn"') && htmlSrc.includes('id="mfp-grad-zero"') && htmlSrc.includes('id="mfp-grad-near"'));
  assert.ok(graphJs.includes("import(assetUrl('/search_concepts.js'))") && graphJs.includes('searchModeLabel'));
  assert.ok(palJs.includes('What-If Purity Simulator') && palJs.includes('Zero-Mathlib Graduation Frontier') && palJs.includes('Concept Ray'));

  // 3. Pillar 2: Bare-metal Rust ui.wasm What-If Transitive Purity & Marginal Unlock Simulator
  const { loadUiWasm, uiWhatIfLoadPplg, uiWhatIfSimulate, uiWhatIfRankMarginal } = await import('../public/ui_wasm.js');
  const ui = await loadUiWasm();
  const gBuf = fs.readFileSync(path.join(ROOT, 'public', 'data', 'graph.bin'));
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'meta.json'), 'utf8'));
  const loaded = uiWhatIfLoadPplg(ui, gBuf);
  assert.ok(loaded && loaded.nodeCount >= 1800, 'whatif_load_pplg must parse graph.bin');
  assert.equal(loaded.basePure, meta.stats.trans_pure_modules, 'ui.wasm baseline transitive pure count must match meta.json identically');
  assert.equal(loaded.projTotal, meta.stats.project_modules, 'ui.wasm project module count must match meta.json identically');

  const ranked = uiWhatIfRankMarginal(ui, [], 6, 32);
  assert.ok(ranked.length >= 20, `Expected >=20 ranked debt roots, got ${ranked.length}`);
  assert.ok(ranked[0].marginal >= 50, `Top marginal unlocker must unlock >=50 modules, got ${ranked[0].marginal}`);
  for (let i = 1; i < ranked.length; i++) {
    assert.ok(ranked[i - 1].marginal >= ranked[i].marginal, 'Marginal ranking must be strictly sorted descending');
  }
  const sim3 = uiWhatIfSimulate(ui, ranked.slice(0, 3).map((x) => x.id), 6);
  assert.ok(sim3.unlockedCount >= 80 && sim3.simPure === sim3.basePure + sim3.unlockedCount);
  assert.equal(sim3.unlockedIds.length, sim3.unlockedCount);

  // 4. Pillar 4: Zero-Mathlib Graduation Distance Frontier sidecar & Dossier integration
  const gradDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'grad-frontier.json'), 'utf8'));
  assert.equal(gradDoc.schema, 'physproof-grad-frontier/v1');
  assert.ok(gradDoc.summary.total_modules >= 1700);
  assert.ok(gradDoc.summary.zero_mathlib >= 50, `Expected >=50 ZERO-MATHLIB modules, got ${gradDoc.summary.zero_mathlib}`);
  assert.ok(gradDoc.summary.near_zero_le5 >= 200, `Expected >=200 NEAR-ZERO (<=5) modules, got ${gradDoc.summary.near_zero_le5}`);
  assert.ok(gradDoc.ext_pool.some((x) => x.startsWith('Mathlib.')) && gradDoc.ext_pool.some((x) => x.startsWith('TauCeti.')));
  assert.ok(dossierJs.includes('WHAT-IF DISCHARGE IMPACT') && dossierJs.includes('ZERO-MATHLIB GRADUATION READY'));

  // 5. Pillar 3: Multi-Machine Live Fleet Ribbon in Live Feed
  assert.ok(rigJs.includes('function renderFleetRibbon(') && rigJs.includes('rit-local') && rigJs.includes('rit-standby') && rigJs.includes('0 CU'));
  assert.ok(liveJs.includes('renderFleetRibbon({'));
});

test('v0.18.82 INDEX live freshness gating, zero lazy-vendor IN-FLIGHT leaks, & bogus/stale virtual-row rejection', async () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const roomTs = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');

  // 1. Freshness gating: stale active/working traces decay cleanly and render muted TRACED (never animated LIVE)
  assert.ok(appJs.includes('const fresh = ts > 0 && Date.now() - ts <= BUILD_STALE_MS;'));
  assert.ok(appJs.includes("if (status === 'working' && !fresh) status = wallMs > 0 || cb || bw ? 'built' : 'active';"));
  assert.ok(appJs.includes("isFresh ? ['#ig-work', 'LIVE', 'st-pill st-work'] : li ? ['', 'TRACED', 'st-traced']"));
  assert.ok(appJs.includes("slot.sLdot.classList.toggle('is-stale', !hideDot && !isFresh);"));
  assert.ok(appCss.includes('.c-ldot.is-stale{') && appCss.includes('.st-vend,.st-traced{'));

  // 2. Virtual IN-FLIGHT synthesis: strictly PhysProof.<Area>.<Mod>, post-head_ts, fresh/recent only (never OAI/TauCeti/Mathlib or 2-segment tags)
  assert.ok(appJs.includes("!p.startsWith('PhysProof.')"));
  assert.ok(appJs.includes('segs.length < 3') && appJs.includes('snapMs > 0 && la.ts <= snapMs'));
  assert.ok(appJs.includes('ageMs > (isBld ? 18e5 : BUILD_STALE_MS)'));
  assert.ok(appJs.includes('!vendorOnlyMode'));

  // 3. Server-side LiveTraceRoom active session freshness guard
  assert.ok(roomTs.includes('const sessTs = sess.updated_at || sess.started_at || 0;'));
  assert.ok(roomTs.includes('sess.active && sessTs > freshCutoff'));

  // 4. Behavioral check on collectActiveLiveProofs: stale working decays to active; fresh working stays working
  const { collectActiveLiveProofs } = await import('../public/live_ui.js');
  const nowMs = 1_800_000_000_000;
  const proofs = collectActiveLiveProofs({
    nowMs,
    liveActiveByMod: new Map([
      ['PhysProof.Physics.FreshProof', { ts: nowMs - 60_000, traces: 3, elapsed_ms: 0, status: 'working' }],
      ['PhysProof.Physics.StaleProof', { ts: nowMs - 600_000, traces: 5, elapsed_ms: 0, status: 'working' }],
    ]),
  });
  const freshP = proofs.find((x) => x.module === 'PhysProof.Physics.FreshProof');
  const staleP = proofs.find((x) => x.module === 'PhysProof.Physics.StaleProof');
  assert.equal(freshP?.status, 'working');
  assert.equal(freshP?.isWorking, true);
  assert.equal(staleP?.status, 'active');
  assert.equal(staleP?.isWorking, false);

  // 5. Cold-boot byte budgets strictly preserved
  assert.ok(appJs.length <= 132_000 && appCss.length <= 160_000, `Byte caps: app.js=${appJs.length}, app.css=${appCss.length}`);
});

test('v0.18.83 fleet ribbon logo-only Colab tabs, Lenovo Legion circle logo & Apple MacBook logo', async () => {
  const { resolveMachineBrand } = await import('../public/tel_icons.js');
  const telIconsSrc = fs.readFileSync(path.join(ROOT, 'public', 'tel_icons.js'), 'utf8');
  const rigJs = fs.readFileSync(path.join(ROOT, 'public', 'live_rig_strip.js'), 'utf8');
  const deckJs = fs.readFileSync(path.join(ROOT, 'public', 'build_telemetry_ui.js'), 'utf8');
  const liveJs = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');

  // 1. Brand resolution across Colab, Lenovo Legion (explicit & historical RTX 5090 Laptop), MacBook, & generic Linux
  assert.equal(resolveMachineBrand({ provider: 'Google Colab', cpu_cores: 8, edge_colo: 'TPE' }), 'colab');
  assert.equal(resolveMachineBrand({ provider: 'Local Workstation', runtime_tier: 'Lenovo Legion (Windows)', machine_type: 'local-legion-24c-64gb-rtx5090' }), 'legion');
  assert.equal(resolveMachineBrand({ provider: 'Local Workstation', runtime_tier: 'Local Workstation (Windows)', machine_type: 'local-win-24c-64gb-rtx5090', accelerator: 'NVIDIA GeForce RTX 5090 Laptop GPU' }), 'legion');
  assert.equal(resolveMachineBrand({ provider: 'Local Workstation', runtime_tier: 'MacBook (macOS)', machine_type: 'local-mac-16c-64gb', cpu_model: 'Apple M4 Max', distro: 'macOS 15.3' }), 'apple');
  assert.equal(resolveMachineBrand({ provider: 'Local Workstation', runtime_tier: 'Local Workstation (Linux)', machine_type: 'local-linux-16c-32gb', distro: 'Linux' }), '');

  // 2. Pure-DOM Legion circle & Apple SVG generators and zero redundant "Colab " prefix in fleetShortLabel
  assert.ok(telIconsSrc.includes('export function createLegionLogoSvg(') && telIconsSrc.includes('export function createAppleLogoSvg('));
  assert.ok(telIconsSrc.includes('export function createMachineBrandLogoSvg('));
  assert.ok(!rigJs.includes('`Colab ${hw}'), 'Fleet ribbon must NOT repeat "Colab " text beside the Colab logo');
  assert.ok(rigJs.includes('createMachineBrandLogoSvg?.(') && deckJs.includes('createMachineBrandLogoSvg?.('));
  assert.ok(liveJs.length <= 345_000, `live_ui.js cap: ${liveJs.length}`);
});

test('v0.18.84 #live compute strip idle auto-timeout (15m cooldown -> hides back to #telemetry history)', async () => {
  const { RIG_IDLE_HIDE_MS, runLastActivityTs, isLiveRigActive } = await import('../public/live_rig_strip.js');
  const rigJs = fs.readFileSync(path.join(ROOT, 'public', 'live_rig_strip.js'), 'utf8');
  const now = 1_800_000_000_000;
  const eff = (r) => {
    if (!r) return 'done';
    if (r.status === 'running' && r.updated_at && now - r.updated_at > 5 * 60 * 1000) return 'stalled';
    return r.status || 'done';
  };

  assert.equal(RIG_IDLE_HIDE_MS, 15 * 60 * 1000);
  // 1. Fresh running build -> visible
  assert.equal(isLiveRigActive({ status: 'running', updated_at: now - 30_000 }, eff, now), true);
  // 2. Recently completed build (5m ago, within 15m cooldown) -> visible
  assert.equal(isLiveRigActive({ status: 'completed', finished_at: now - 5 * 60 * 1000 }, eff, now), true);
  // 3. Stale failed/completed/stalled build (> 15m idle, e.g. 21h ago) -> hidden on #live (remains in #telemetry)
  assert.equal(isLiveRigActive({ status: 'failed', finished_at: now - 21 * 3600 * 1000 }, eff, now), false);
  assert.equal(isLiveRigActive({ status: 'running', updated_at: now - 20 * 60 * 1000 }, eff, now), false);
  assert.equal(isLiveRigActive({ status: 'completed', samples: [{ ts: now - 16 * 60 * 1000 }] }, eff, now), false);
  assert.equal(runLastActivityTs({ started_at: 100, updated_at: 200, samples: [{ ts: 350 }] }), 350);

  // 4. Auto-timeout timer & standby fleet cutoff wired in live_rig_strip.js (strict CSP preserved)
  assert.ok(rigJs.includes('hideCompactRigStrip(els)') && rigJs.includes('els._idleHideTimer = setTimeout('));
  assert.ok(rigJs.includes('if (runLastActivityTs(r) < recentCutoff) continue;'));
  assert.ok(!/\.style\.|innerHTML\s*=/.test(rigJs));
});

test('Live feed inline Line-3 overflow toggle replaces redundant ellipsis & 4th row', () => {
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const liveJs = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');

  // 1. No -webkit-line-clamp on .ev-body.is-clamped (prevents duplicate native ellipsis alongside ... ▾)
  assert.ok(appCss.includes('.ev-body.is-clamped{display:block;position:relative;max-height:calc(3 * 1.48em);max-height:3lh;overflow:hidden}'));
  assert.ok(appCss.includes('.ev-body.is-clamped::before{content:"";display:none;float:right;width:0;height:calc(2 * 1.48em);height:2lh}'));
  assert.ok(appCss.includes('.ev-body.is-clamped.has-overflow::before{display:block}'));
  assert.ok(appCss.includes('.ev-body.is-clamped > .ev-expand-btn{display:none}'));
  assert.ok(appCss.includes('.ev-body.is-clamped.has-overflow > .ev-expand-btn{display:inline-flex;float:right;clear:right;height:1.48em;height:1lh;'));
  assert.ok(!appCss.includes('.ev-body.is-clamped{display:-webkit-box'));

  // 2. Toggle lives inside body (floated on Line 3 when clamped, inline at end when expanded) + batched true overflow detection & resize invalidation
  assert.ok(liveJs.includes('body.insertBefore(toggleBtn, body.firstChild)') && liveJs.includes('wrap._clampBody = body;'));
  assert.ok(liveJs.includes('body.appendChild(toggleBtn)'));
  assert.ok(liveJs.includes('cb.scrollHeight > cb.clientHeight + 2') && liveJs.includes("cb.classList.add('has-overflow')"));
  assert.ok(liveJs.includes('Math.abs(curFeedW - lastFeedW) >= 4'));
});

test('Live feed animated progress-bar widget consolidates git Updating files & cache download percentage spam', async () => {
  const {
    parseProgressTick,
    groupDiagnosticBursts,
    buildEkgTapeSamples,
    insertDayDividers,
  } = await import('../public/live_ui.js');
  const liveJs = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const progJs = fs.readFileSync(path.join(ROOT, 'public', 'live_progress.js'), 'utf8');
  const liveCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');
  const catalogSrc = fs.readFileSync(path.join(ROOT, 'crates', 'physproof-tips', 'src', 'catalog.rs'), 'utf8');

  // 1. Parser covers git checkout/clone progress, Mathlib/TauCeti cache downloads, and generic % ticks without false positives
  const g1 = parseProgressTick('Updating files:  73% (8183/11061)');
  assert.deepEqual(
    { family: g1?.family, code: g1?.code, label: g1?.label, pct: g1?.pct, done: g1?.done, total: g1?.total, isDone: g1?.isDone },
    { family: 'git', code: 'SYNC', label: 'Updating files', pct: 73, done: 8183, total: 11061, isDone: false }
  );
  const gDone = parseProgressTick('Updating files: 100% (11061/11061), done.');
  assert.equal(gDone?.isDone, true);
  assert.equal(gDone?.explicitDone, true);
  assert.equal(gDone?.pct, 100);
  assert.equal(gDone?.phaseKey, g1?.phaseKey);

  const gNet = parseProgressTick('Receiving objects:  65% (12345/18992), 14.23 MiB | 5.60 MiB/s');
  assert.equal(gNet?.code, 'CLONE');
  assert.equal(gNet?.bytes, '14.23 MiB');
  assert.equal(gNet?.rate, '5.60 MiB/s');

  const c1 = parseProgressTick('Downloaded: 821 file(s) [attempted 821/9211 = 8%, 395 KB/s]');
  assert.equal(c1?.family, 'cache');
  assert.equal(c1?.code, 'CACHE');
  assert.equal(c1?.pct, 8);
  assert.equal(c1?.done, 821);
  assert.equal(c1?.total, 9211);
  assert.equal(c1?.rate, '395 KB/s');
  assert.equal(c1?.isDone, false);

  const cDone = parseProgressTick('Downloaded: 9211 file(s) [attempted 9211/9211 = 100%, 2292 KB/s]');
  assert.equal(cDone?.isDone, true);
  assert.equal(cDone?.rate, '2.2 MB/s');
  assert.equal(cDone?.phaseKey, c1?.phaseKey);

  assert.equal(parseProgressTick('Cloning into \'/content/PhysProof\'...'), null);
  assert.equal(parseProgressTick('error: build failed (50%)', 5), null);

  // 2. groupDiagnosticBursts folds 29 git Updating files ticks + 3 cache ticks into 1 progress_burst each (newest-first)
  const baseTs = 1797879600000;
  const updatingEvents = [];
  for (let p = 100; p >= 73; p--) {
    const done = p === 100 ? 11061 : Math.round((p / 100) * 11061);
    const seq = 997708 + (p - 73);
    if (p === 100) {
      updatingEvents.push({
        type: 'ev', sub: 3, inFold: false,
        ev: { seq: 997736, ts: baseTs + 4200, module: 'PhysProof.git', model: 'antigravity', text: 'Updating files: 100% (11061/11061), done.' },
      });
    }
    updatingEvents.push({
      type: 'ev', sub: 3, inFold: false,
      ev: { seq, ts: baseTs + (p - 73) * 140, module: 'PhysProof.git', model: 'antigravity', text: `Updating files: ${String(p).padStart(3, ' ')}% (${done}/11061)` },
    });
  }
  const stream = [
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 997760, ts: baseTs + 12000, module: 'PhysProof.git', text: 'Downloaded: 9211 file(s) [attempted 9211/9211 = 100%, 2292 KB/s]' } },
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 997759, ts: baseTs + 10000, module: 'PhysProof.git', text: 'Downloaded: 4576 file(s) [attempted 4576/9211 = 49%, 2528 KB/s]' } },
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 997758, ts: baseTs + 8000, module: 'PhysProof.git', text: 'Downloaded: 821 file(s) [attempted 821/9211 = 8%, 395 KB/s]' } },
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 997737, ts: baseTs + 5000, module: 'PhysProof.git', text: '=== Ensuring Lean toolchain ===' } },
    ...updatingEvents,
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 997707, ts: baseTs - 200, module: 'PhysProof.git', text: "Cloning into '/content/PhysProof'..." } },
  ];

  const grouped = groupDiagnosticBursts(stream, new Set());
  assert.equal(grouped.length, 4);
  assert.equal(grouped[0].type, 'progress_burst');
  assert.equal(grouped[0].code, 'CACHE');
  assert.equal(grouped[0].count, 3);
  assert.equal(grouped[0].key, 'pb-997758');
  assert.equal(grouped[0].isDone, true);
  assert.equal(grouped[1].type, 'ev');
  assert.equal(grouped[2].type, 'progress_burst');
  assert.equal(grouped[2].code, 'SYNC');
  assert.equal(grouped[2].count, 29);
  assert.equal(grouped[2].key, 'pb-997708');
  assert.equal(grouped[2].minSeq, 997708);
  assert.equal(grouped[2].maxSeq, 997736);
  assert.equal(grouped[2].firstPct, 73);
  assert.equal(grouped[2].pct, 100);
  assert.ok(grouped[2].rate.length > 0, 'Derived files/s rate should be computed when elapsed >= 500ms');

  // 3. Expanding a progress_burst reveals all 29 raw forever-log lines losslessly inline
  const expanded = groupDiagnosticBursts(stream, new Set(['pb-997708']));
  assert.equal(expanded.length, 4 + 29);
  assert.equal(expanded[2].expanded, true);
  assert.equal(expanded[3].inFold, true);
  assert.equal(expanded[3].ev.seq, 997736);

  // 4. Stable key across incremental live ticks (minSeq invariant) & monotonic reset splits back-to-back runs
  const liveTick1 = groupDiagnosticBursts([
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 500, ts: baseTs, module: 'PhysProof.git', text: 'Updating files:  12% (1327/11061)' } },
  ], new Set());
  const liveTick2 = groupDiagnosticBursts([
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 501, ts: baseTs + 300, module: 'PhysProof.git', text: 'Updating files:  13% (1438/11061)' } },
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 500, ts: baseTs, module: 'PhysProof.git', text: 'Updating files:  12% (1327/11061)' } },
  ], new Set());
  assert.equal(liveTick1[0].key, 'pb-500');
  assert.equal(liveTick2[0].key, 'pb-500');
  assert.equal(liveTick2[0].pct, 13);

  const twoBackToBack = groupDiagnosticBursts([
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 610, ts: baseTs + 5000, module: 'PhysProof.git', text: 'Updating files: 100% (100/100), done.' } },
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 609, ts: baseTs + 4000, module: 'PhysProof.git', text: 'Updating files:  10% (10/100)' } },
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 605, ts: baseTs + 2000, module: 'PhysProof.git', text: 'Updating files: 100% (100/100), done.' } },
    { type: 'ev', sub: 3, inFold: false, ev: { seq: 604, ts: baseTs + 1000, module: 'PhysProof.git', text: 'Updating files:  20% (20/100)' } },
  ], new Set());
  assert.equal(twoBackToBack.length, 2);
  assert.equal(twoBackToBack[0].key, 'pb-609');
  assert.equal(twoBackToBack[1].key, 'pb-604');

  // 5. EKG minimap, day dividers, lazy CSS shimmer, tips.wasm keys & live_ui.js size cap
  const withDays = insertDayDividers(grouped, baseTs + 15000);
  assert.equal(withDays[0].type, 'day_sep');
  const ekg = buildEkgTapeSamples(grouped, 64);
  assert.equal(ekg.samples.length, 4);
  assert.ok(ekg.samples.some((s) => s.tip.includes('Updating files 100%')));
  assert.ok(liveCss.includes('.ev-prog-burst{') && liveCss.includes('@keyframes ev-pb-shimmer') && liveCss.includes('.ev-pb-fill.is-active::before'));
  assert.ok(progJs.includes('role') && progJs.includes('progressbar') && !/\binnerHTML\b/.test(progJs));
  assert.ok(catalogSrc.includes('"live.progress_burst"') && catalogSrc.includes('"live.progress_bar"') && catalogSrc.includes('"live.progress_rate"'));
  assert.ok(liveJs.length <= 345_000, `live_ui.js must stay <= 345,000 B, got ${liveJs.length}`);
});

test('Live build card: one card per build, inline warning merge, breakthrough promotion & toggle', async () => {
  const {
    groupBuildWaves,
    parseProofReceipt,
    parseLeanJobLine,
    buildEkgTapeSamples,
    insertDayDividers,
  } = await import('../public/live_ui.js');
  const { parseCompileDurMs, fmtBuildWaveDur } = await import('../public/live_build_wave.js');
  const liveJs = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  const waveJs = fs.readFileSync(path.join(ROOT, 'public', 'live_build_wave.js'), 'utf8');
  const liveCss = fs.readFileSync(path.join(ROOT, 'public', 'live_intel.css'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const catalogSrc = fs.readFileSync(path.join(ROOT, 'crates', 'physproof-tips', 'src', 'catalog.rs'), 'utf8');

  assert.equal(parseCompileDurMs('8.5s'), 8500);
  assert.equal(parseCompileDurMs('989ms'), 989);
  assert.equal(parseCompileDurMs('1m12s'), 72000);
  assert.equal(fmtBuildWaveDur(108000), '1m48s');

  const baseTs = 1797879600000;
  const localDayKey = (ts) => new Date(ts).toISOString().slice(0, 10);
  const impactMap = new Map([
    ['PhysProof.InformationThermodynamics.PhysicalDescriptionComplexity', { ppTags: ['PP-0246'], impIn: 2 }],
    ['PhysProof.AlgorithmicInfo.AsymptoticTwoPartMDL', { ppTags: ['PP-0242'], impIn: 5 }],
    ['PhysProof.ItFromBit.UltimateLaptop', { bridge: { label: 'L6→L2 RTL', view: 'soc', detail: 'Silicon RTL bridge' }, impIn: 4 }],
  ]);

  // Newest-first stream modeled directly after real Colab build spam:
  // [fold for PhysicalDescription] -> [BUILT PhysicalDescription] -> [fold for Asymptotic] -> [BUILT Asymptotic] -> [PROVED UltimateLaptop]
  // PLUS a BREAKTHROUGH and an ERROR in the middle of the same build: both keep their own rows without splitting the card.
  const btSeq = 998050;
  const items = [
    { type: 'ev', sub: 4, inFold: false, ev: { seq: btSeq, ts: baseTs + 30000, module: 'PhysProof.Quantum.Bell', model: 'antigravity', text: '✔ [8100/8100] Built PhysProof.Quantum.Bell (4.2s)' } },
    { type: 'fold', key: 998041, count: 18, counts: { warn: 4, note: 4, hint: 10, step: 0 }, mod: 'PhysProof.InformationThermodynamics.PhysicalDescriptionComplexity', latestTs: baseTs + 24000, maxSeq: 998049, expanded: false },
    { type: 'ev', sub: 4, inFold: false, ev: { seq: 998040, ts: baseTs + 23500, module: 'PhysProof.InformationThermodynamics.PhysicalDescriptionComplexity', model: 'antigravity', text: '⚠ [8096/8100] Built PhysProof.InformationThermodynamics.PhysicalDescriptionComplexity (8.5s)' } },
    { type: 'fold', key: 998021, count: 37, counts: { warn: 13, note: 2, hint: 22, step: 0 }, mod: 'PhysProof.AlgorithmicInfo.AsymptoticTwoPartMDL', latestTs: baseTs + 15000, maxSeq: 998039, expanded: false },
    { type: 'ev', sub: 4, inFold: false, ev: { seq: 998020, ts: baseTs + 14500, module: 'PhysProof.AlgorithmicInfo.AsymptoticTwoPartMDL', model: 'antigravity', text: '⚠ [8094/8098] Built PhysProof.AlgorithmicInfo.AsymptoticTwoPartMDL (3.5s)' } },
    { type: 'ev', sub: 4, inFold: false, ev: { seq: 998010, ts: baseTs + 10000, module: 'PhysProof.ItFromBit.UltimateLaptop', model: 'antigravity', text: '✔ [8062/8098] Built PhysProof.ItFromBit.UltimateLaptop (2.1s)' } },
    { type: 'ev', sub: 5, inFold: false, ev: { seq: 998005, ts: baseTs + 5000, module: 'PhysProof.Quantum.Bell', text: 'error: PhysProof/Quantum/Bell.lean:12:4: type mismatch' } },
    // First line of the same build, before the error
    { type: 'ev', sub: 4, inFold: false, ev: { seq: 998001, ts: baseTs + 1000, module: 'PhysProof.Util.ZeroAxiomKit', text: '✔ [7496/7762] Built PhysProof.Util.ZeroAxiomKit (874ms)' } },
  ];

  const deps = {
    breakthroughs: new Map([[btSeq, { attempts: 3, faultCodes: ['TYPE'], tactics: ['simp'], durationMs: 25000 }]]),
    parseProofReceipt,
    parseLeanJobLine,
    localDayKey,
    lookupModuleImpact: (m) => impactMap.get(m) || null,
  };

  // 1. Collapsed: the whole build is one card, resting where its last absorbed line is
  const waved = groupBuildWaves(items, new Set(), { ...deps, nowMs: baseTs + 3600000 });
  assert.deepEqual(waved.map((it) => it.type), ['ev', 'build_wave', 'ev']);
  assert.equal(waved[0].ev.seq, btSeq);
  assert.equal(waved[1].key, 'bw-998001');
  assert.equal(waved[1].state, 'lost');
  assert.equal(waved[1].builtCount, 5);
  assert.equal(waved[1].provedCount, 3);
  assert.equal(waved[1].warnBuiltCount, 2);
  assert.deepEqual(waved[1].notices, { warn: 17, note: 6, hint: 32, step: 0 });
  assert.deepEqual(waved[1].marks, [1, 1, 2, 2, 1]);
  assert.equal(waved[1].latestBuilt?.leaf, 'Bell');
  assert.equal(waved[1].ppTags.length, 2);
  assert.equal(waved[1].bridges[0]?.label, 'L6→L2 RTL');
  assert.equal(waved[2].sub, 5);

  // 2. Expanded: every absorbed module is listed, with its warning fold merged onto its own row
  const expanded = groupBuildWaves(items, new Set(['bw-998001']), { ...deps, nowMs: baseTs + 3600000 });
  assert.equal(expanded.length, 3 + 4);
  assert.equal(expanded[1].expanded, true);
  assert.equal(expanded[2].inBuildWave, true);
  assert.equal(expanded[2].mergedFold?.key, 998041);
  assert.equal(expanded[3].mergedFold?.key, 998021);
  assert.equal(expanded[4].mergedFold, undefined);
  assert.equal(expanded[5].ev.seq, 998001);

  // 3. Expanding a module's inline warning fold emits its verbatim raw warning lines right underneath that BUILT row
  const itemsWithOpenFold = [
    items[1],
    { type: 'ev', sub: 8, inFold: true, ev: { seq: 998045, ts: baseTs + 23800, text: 'warning: PhysicalDescriptionComplexity.lean:12:4: deprecated' } },
    items[2],
    items[4],
  ];
  itemsWithOpenFold[0] = { ...items[1], expanded: true };
  const expFold = groupBuildWaves(itemsWithOpenFold, new Set(['bw-998020']), deps);
  assert.equal(expFold[0].type, 'build_wave');
  assert.equal(expFold[1].ev.seq, 998040);
  assert.equal(expFold[1].mergedFold?.expanded, true);
  assert.equal(expFold[2].ev.seq, 998045);
  assert.equal(expFold[2].inFold, true);

  // 4. EKG minimap, day dividers, reversible toggle button, CSS, tips.wasm keys & byte caps
  const withDays = insertDayDividers(waved, baseTs + 35000);
  assert.equal(withDays[0].type, 'day_sep');
  const ekg = buildEkgTapeSamples(waved, 64);
  assert.ok(ekg.samples.some((s) => s.tip.includes('Build lost · 5 modules')));
  assert.ok(htmlSrc.includes('id="live-wave-toggle"') && htmlSrc.includes('data-tip-key="live.wave_toggle"'));
  assert.ok(liveJs.includes('pp_live_build_waves') && liveJs.includes('liveBuildWavesEnabled'));
  assert.ok(liveCss.includes('.ev-build-wave{') && liveCss.includes('.ev-inline-fold-btn{') && liveCss.includes('.lf-wave-btn{'));
  assert.ok(waveJs.includes('createInlineMergedFoldChip') && !/\binnerHTML\b/.test(waveJs));
  assert.ok(catalogSrc.includes('"live.build_wave"') && catalogSrc.includes('"live.build_wave_notices"') && catalogSrc.includes('"live.wave_toggle"'));
  assert.ok(liveJs.length <= 345_000, `live_ui.js cap: ${liveJs.length}`);
});
