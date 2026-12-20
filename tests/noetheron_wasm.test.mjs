import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const WASM_PATH = path.join(ROOT, 'public', 'noetheron.wasm');
const FIX_DIR = path.resolve(ROOT, '..', 'physproof-system', 'metal', 'tcb', 'vm-stage0', 'fixtures');

async function loadNoetheronWasm() {
  const bytes = fs.readFileSync(WASM_PATH);
  const { instance } = await WebAssembly.instantiate(bytes);
  return { bytes, exports: instance.exports };
}

test('public/noetheron.wasm meets <= 450 KiB gz cap (+0 B cold boot) and verifies Plane-1 BDAG + EDAG + rejects mutants', async () => {
  const { bytes, exports } = await loadNoetheronWasm();
  const gz = zlib.gzipSync(bytes, { level: 9 });
  assert.ok(gz.length <= 450 * 1024, `noetheron.wasm.gz (${gz.length} B) exceeded 450 KiB cap`);
  assert.ok(gz.length <= 16 * 1024, `Expected ultra-compact noetheron.wasm.gz <= 16 KiB, got ${gz.length} B`);

  const mem = new Uint8Array(exports.memory.buffer);
  const ptr = exports.noetheron_input_ptr();
  const dptr = exports.noetheron_digest_ptr();

  // Verify index.html does NOT preload noetheron.wasm (+0 B cold boot invariant)
  const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.ok(!indexHtml.includes('noetheron.wasm'), 'noetheron.wasm must be strictly lazy (+0 B cold boot)');

  // If sibling physproof-system fixtures are present locally, verify all 4 canonical binary fixtures
  if (fs.existsSync(FIX_DIR)) {
    const validBdag = fs.readFileSync(path.join(FIX_DIR, 'cic0_dual_p61_lrat.bdag'));
    mem.set(validBdag, ptr);
    assert.equal(exports.noetheron_verify_bdag(validBdag.length, 0), 0, 'Valid pure-CIC_0 Dual-P61+LRAT .bdag must pass');
    const hSig = Buffer.from(mem.slice(dptr, dptr + 8)).toString('hex');
    assert.equal(hSig, '76ce55b10cb8dea7', 'Wasm32 H_sig must match bare-metal RV64GC QEMU self-verify bit-for-bit');

    const spoof94 = fs.readFileSync(path.join(FIX_DIR, 'spoof94_mutant.bdag'));
    mem.set(spoof94, ptr);
    assert.notEqual(exports.noetheron_verify_bdag(spoof94.length, 0), 0, '#94 single-component spoof .bdag must fail closed');

    const validEdag = fs.readFileSync(path.join(FIX_DIR, 'rb_cs_class_a.edag'));
    mem.set(validEdag, ptr);
    assert.equal(exports.noetheron_verify_edag(validEdag.length), 0, 'Valid CLASS A Rb-Cs .edag must pass');
    assert.equal(exports.noetheron_last_flags(), 0x0007, 'CLASS A code must be 0x0007');
    const edagDigest = Buffer.from(mem.slice(dptr, dptr + 8)).toString('hex');
    assert.equal(edagDigest, '46e62f30f9d50692', 'Wasm32 EDAG digest must match bare-metal RV64GC QEMU self-verify bit-for-bit');

    const overlapEdag = fs.readFileSync(path.join(FIX_DIR, 'cal_overlap_mutant.edag'));
    mem.set(overlapEdag, ptr);
    assert.notEqual(exports.noetheron_verify_edag(overlapEdag.length), 0, 'CalAncestorOverlap .edag mutant must fail closed');
  }
});
