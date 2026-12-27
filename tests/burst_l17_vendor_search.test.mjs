import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const DEPTH = 29;
const AGE = 28;

/** The committed vendor.bin, with `patch(record, index)` applied to each 32-byte record. */
async function loadVendor(patch = () => {}) {
  const bytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public/data/vendor.bin')));
  const dv = new DataView(bytes.buffer);
  const count = dv.getUint32(8, true);
  const base = dv.getUint32(44, true);
  const records = Array.from({ length: count }, (_, i) => new DataView(bytes.buffer, base + i * 32, 32));
  records.forEach(patch);
  const before = globalThis.fetch;
  globalThis.fetch = async () => new Response(bytes);
  try {
    const { loadVendorIndex } = await import('../public/vendor_index.js');
    return { index: await loadVendorIndex({ assetUrl: (p) => p }), records };
  } finally {
    globalThis.fetch = before;
  }
}

function search(index, query, liveInfoFor = () => null) {
  const outBuf = new Uint32Array(index.count);
  const n = index.filterAndMerge({
    coreIds: outBuf, coreCount: 0, coreLen: 0, coreRowAt: () => null, query, vendorAreaId: -1, coreAreaSelected: false,
    reqFlags: 0, forbidFlags: 0, scopeFilter: -1, sortMode: 0, sortDir: 0, effLiveOnly: false, cellSet: null, liveInfoFor, outBuf,
  });
  return [...outBuf.subarray(0, n)];
}

test('the vendor search knows the depth and is: filters of the core search', async () => {
  // Give a few rows other flags, because the committed ones are nearly all alike.
  const { index, records } = await loadVendor((r, i) => {
    if (i < 40) r.setUint16(18, (r.getUint16(18, true) & ~(1 | 16)) | (i % 2 ? 1 : 0) | (i % 3 ? 16 : 0), true);
  });
  const where = (pred) => records.flatMap((r, i) => (pred(r.getUint8(DEPTH), r.getUint16(18, true)) ? [i] : []));
  for (const [query, pred] of [
    ['depth:>3', (d) => d > 3], ['depth:>=4', (d) => d >= 4], ['depth:<4', (d) => d < 4], ['depth:<=4', (d) => d <= 4], ['depth:4', (d) => d === 4],
    ['depth:>=2 depth:<5', (d) => d >= 2 && d < 5],
    ['is:local', (_d, f) => f & 1], ['is:local-pure', (_d, f) => f & 1], ['-is:local', (_d, f) => !(f & 1)],
    ['is:pure', (_d, f) => f & 16], ['is:trans-pure', (_d, f) => f & 16], ['-is:pure', (_d, f) => !(f & 16)],
    ['is:tag', () => false], ['is:perm', () => false],
  ]) {
    assert.deepEqual(search(index, query), where(pred), query);
  }
  assert.ok(search(index, 'depth:>=4').length > 1000);
  const live = index.rowAt(7).path;
  for (const k of ['live', 'built', 'colab']) assert.deepEqual(search(index, `is:${k}`, (p) => p === live), [7], `is:${k}`);
});

test('an is: token of the core search is a filter in the vendor search too', async () => {
  const lib = fs.readFileSync(path.join(ROOT, 'crates/physproof-wasm/src/lib.rs'), 'utf8');
  const blob = lib.slice(lib.indexOf('const FLAG_TOK_BLOB'), lib.indexOf('const SCOPE_TOK_BLOB'));
  const tokens = [...blob.matchAll(/\\x([0-9a-f]{2})([a-z_-]+)\\0/g)].map((m) => [m[2], parseInt(m[1], 16)]);
  assert.ok(tokens.length >= 20);
  for (const [name, shift] of tokens) {
    if (shift === 12 || shift === 3) continue; // live (tested above) and vendor (true for every row)
    // Only row 0 has the flag of this token.
    const { index } = await loadVendor((r, i) => { if (i < 3) r.setUint16(18, i ? 0 : 1 << shift, true); });
    // Rows of the areas with a ledger exist only in the core, so these filters give no vendor row at all.
    const want = shift >= 8 && shift <= 10 ? [] : [0];
    assert.deepEqual(search(index, `is:${name}`).filter((i) => i < 3), want, `is:${name}`);
  }
});

test('the age of a vendor row reads like that of a core row', async () => {
  const app = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  const fmtAge = new Function(`return ${/const fmtAge = (.+);\n/.exec(app)[1]}`)();
  const { index } = await loadVendor((r, i) => { if (i < 256) r.setUint8(AGE, i); });
  assert.equal(index.rowAt(45).ageStr, '1mo');
  for (let days = 0; days < 256; days++) assert.equal(index.rowAt(days).ageStr, fmtAge(days));
});
