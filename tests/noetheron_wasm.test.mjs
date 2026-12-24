import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const WASM_PATH = path.join(ROOT, 'public', 'noetheron.wasm');
const FIXTURES_JSON_PATH = path.join(ROOT, 'public', 'data', 'noetheron-fixtures.json');
const FIX_DIR = path.resolve(ROOT, '..', 'physproof-system', 'metal', 'integration', 'vm-stage0-bins', 'fixtures');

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

  // Verify index.html & app.js do NOT preload noetheron.wasm (+0 B cold boot invariant)
  const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.ok(!indexHtml.includes('noetheron.wasm'), 'noetheron.wasm must be strictly lazy (+0 B cold boot)');
  assert.ok(!indexHtml.includes('noetheron_ui.js'), 'noetheron_ui.js must be strictly lazy (+0 B cold boot)');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  assert.ok(!appJs.includes('noetheron.wasm'), 'app.js must not statically reference noetheron.wasm');

  // Always verify all 4 canonical Plane-1 binary fixtures via public/data/noetheron-fixtures.json (standalone CI safe)
  assert.ok(fs.existsSync(FIXTURES_JSON_PATH), 'public/data/noetheron-fixtures.json must exist');
  const fixDoc = JSON.parse(fs.readFileSync(FIXTURES_JSON_PATH, 'utf8'));
  assert.equal(fixDoc.schema, 'noetheron-plane1-fixtures/v1');

  const bdagValid = Buffer.from(fixDoc.fixtures.bdag_valid.base64, 'base64');
  mem.set(bdagValid, ptr);
  assert.equal(exports.noetheron_verify_bdag(bdagValid.length, 0), 0, 'Valid pure-CIC_0 Dual-P61+LRAT .bdag must pass');
  const hSig = Buffer.from(mem.slice(dptr, dptr + 8)).toString('hex');
  assert.equal(hSig, '76ce55b10cb8dea7', 'Wasm32 H_sig must match bare-metal RV64GC QEMU self-verify bit-for-bit');

  const spoof94 = Buffer.from(fixDoc.fixtures.bdag_spoof94.base64, 'base64');
  mem.set(spoof94, ptr);
  assert.notEqual(exports.noetheron_verify_bdag(spoof94.length, 0), 0, '#94 single-component spoof .bdag must fail closed');

  const edagClassA = Buffer.from(fixDoc.fixtures.edag_class_a.base64, 'base64');
  mem.set(edagClassA, ptr);
  assert.equal(exports.noetheron_verify_edag(edagClassA.length), 0, 'Valid CLASS A Rb-Cs .edag must pass');
  assert.equal(exports.noetheron_last_flags(), 0x0007, 'CLASS A code must be 0x0007');
  const edagDigest = Buffer.from(mem.slice(dptr, dptr + 8)).toString('hex');
  assert.equal(edagDigest, '46e62f30f9d50692', 'Wasm32 EDAG digest must match bare-metal RV64GC QEMU self-verify bit-for-bit');

  const calOverlap = Buffer.from(fixDoc.fixtures.edag_mutant.base64, 'base64');
  mem.set(calOverlap, ptr);
  assert.notEqual(exports.noetheron_verify_edag(calOverlap.length), 0, 'CalAncestorOverlap .edag mutant must fail closed');

  // If sibling physproof-system fixtures are present locally, verify byte-for-byte parity with JSON bundle
  if (fs.existsSync(path.join(FIX_DIR, 'cic0_dual_p61_lrat.bdag'))) {
    assert.deepEqual(bdagValid, fs.readFileSync(path.join(FIX_DIR, 'cic0_dual_p61_lrat.bdag')));
    assert.deepEqual(spoof94, fs.readFileSync(path.join(FIX_DIR, 'spoof94_mutant.bdag')));
    assert.deepEqual(edagClassA, fs.readFileSync(path.join(FIX_DIR, 'rb_cs_class_a.edag')));
    assert.deepEqual(calOverlap, fs.readFileSync(path.join(FIX_DIR, 'cal_overlap_mutant.edag')));
  }
});

test('noetheron_ui.js enforces strict CSP (0 innerHTML, 0 .style.) and lazy wiring in #verify & #soc', async () => {
  const uiPath = path.join(ROOT, 'public', 'noetheron_ui.js');
  const uiSrc = fs.readFileSync(uiPath, 'utf8');
  assert.ok(!uiSrc.includes('innerHTML'), 'noetheron_ui.js must never use innerHTML');
  assert.ok(!uiSrc.includes('.style.'), 'noetheron_ui.js must never mutate inline .style.*');
  assert.ok(uiSrc.includes("'/epistemic-manifest.json'") && !uiSrc.includes('/data/epistemic_manifest.json'), 'the panel must read the live certificate');
  assert.ok(uiSrc.includes('/noetheron.wasm'));
  assert.ok(uiSrc.includes('/data/noetheron-fixtures.json'));

  const { summarizeManifest } = await import('file:///' + uiPath.replace(/\\/g, '/'));
  const manifestDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'epistemic_manifest.json'), 'utf8'));
  const sum = summarizeManifest(manifestDoc);
  assert.equal(sum.nanodaPass, 143);
  assert.equal(sum.mm0Count, 17);
  assert.equal(sum.cakeCount, 8);
  assert.equal(sum.ethosCount, 12);
  assert.equal(sum.carcaraCount, 10);
  assert.equal(sum.bvDecideLeft, 0);
  assert.equal(sum.mutantsKilled, 40);

  const kernelUi = fs.readFileSync(path.join(ROOT, 'public', 'kernel_ui.js'), 'utf8');
  assert.ok(kernelUi.includes('noetheron_ui.js'), 'kernel_ui.js must lazily wire noetheron_ui.js');
  const socMetal = fs.readFileSync(path.join(ROOT, 'public', 'soc_metal_panel.js'), 'utf8');
  assert.ok(socMetal.includes('noetheron_ui.js'), 'soc_metal_panel.js must lazily wire noetheron_ui.js');
});

test('certificate panel: every figure comes from the certificate, or none is shown', async () => {
  const { summarizeManifest } = await import('../public/noetheron_ui.js');
  const certificate = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'epistemic_manifest.json'), 'utf8'));
  const figures = summarizeManifest(certificate);
  assert.ok(figures, 'the released certificate has every figure the panel shows');
  assert.equal(summarizeManifest(null), null, 'no figures without a certificate');

  // Record every value the panel reads, then take away one at a time.
  const read = [];
  const recording = (node, at) =>
    new Proxy(node, {
      get(_, key) {
        const value = node[key];
        read.push([...at, key]);
        return value && typeof value === 'object' && !Array.isArray(value) ? recording(value, [...at, key]) : value;
      },
    });
  summarizeManifest(recording(certificate, []));
  assert.ok(read.length > Object.keys(figures).length, 'the reads were recorded');
  for (const at of read) {
    const partial = structuredClone(certificate);
    delete at.slice(0, -1).reduce((node, key) => node[key], partial)[at.at(-1)];
    assert.equal(summarizeManifest(partial), null, `no built-in number stands in for a missing ${at.join('.')}`);
  }

  // If a checker accepted fewer files than there are, the panel has to say how many of them it just has not checked yet.
  const behind = structuredClone(certificate);
  const conRon = behind.predicate.epistemic.arena_quorum.con_ron_verified;
  Object.assign(conRon, { pass: conRon.total - 5, declined: 2, not_checked: 3 });
  assert.equal(summarizeManifest(behind).conRonUnchecked, 3);
  delete conRon.not_checked;
  assert.equal(summarizeManifest(behind), null, 'it does not guess that number');

  // A count that is really 0 is shown as 0.
  const empty = structuredClone(certificate);
  Object.assign(empty.predicate.noetheron_epistemology.justification_logic.justification_logic, { claims: [], defeaters: [] });
  const { claimsCount, defeatersCount, quarantinedCount } = summarizeManifest(empty);
  assert.deepEqual([claimsCount, defeatersCount, quarantinedCount], [0, 0, 0], 'no built-in number stands in for a real 0');
});
