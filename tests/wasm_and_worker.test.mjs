import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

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
