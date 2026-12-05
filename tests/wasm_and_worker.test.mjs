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
