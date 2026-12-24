import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import { loadKernel } from '../scripts/publish_proofs.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

const FALSIFIER_KEYS = [
  'falsifier_loewner_cic0',
  'falsifier_i3322_cic0',
  'falsifier_kirkwood_dirac_cic0',
  'falsifier_yoshida4_cic0',
  'falsifier_werner_holevo_cic0',
];

test('ForgeFalsifier 5 zero-shortcut pure-CIC_0 disproof closures pass kernel.wasm (500 KB Chrome stack) & noetheron.wasm + tamper .bdag rejected', async () => {
  const proofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  const byKey = new Map(proofsDoc.proofs.map((p) => [p.key, p]));

  const verify = await loadKernel();
  const noethBytes = fs.readFileSync(path.join(ROOT, 'public', 'noetheron.wasm'));
  const { instance: noeth } = await WebAssembly.instantiate(noethBytes, {});
  const ex = noeth.exports;

  for (const key of FALSIFIER_KEYS) {
    const entry = byKey.get(key);
    assert.ok(entry, `proofs.json missing ${key}`);
    assert.equal(entry.zero_axioms, true, `${key} must be zero_axioms=true`);
    assert.ok(entry.raw_bytes > 0 && entry.raw_bytes < 1024 * 1024, `${key} raw_bytes must be < 1 MiB`);

    const gzPath = path.join(ROOT, 'public', 'data', `${key}.ndjson.gz`);
    const bdagPath = path.join(ROOT, 'public', 'data', `${key}.bdag`);
    assert.ok(fs.existsSync(gzPath), `missing ${gzPath}`);
    assert.ok(fs.existsSync(bdagPath), `missing ${bdagPath}`);

    const gzBytes = fs.readFileSync(gzPath);
    assert.equal(gzBytes.length, entry.gz_bytes, `${key} gz_bytes mismatch`);
    const raw = zlib.gunzipSync(gzBytes);
    assert.equal(raw.length, entry.raw_bytes, `${key} raw_bytes mismatch`);

    const rep = await verify(raw, entry.decl);
    assert.equal(rep.ok, true, `${key}: ${rep.error}`);
    assert.equal(rep.proves_target, true, `${key}: ${rep.objection}`);
    assert.deepEqual(rep.changed_builtins, [], `${key}: changed_builtins must be []`);
    assert.deepEqual(rep.axioms, [], `${key}: axioms must be []`);
    assert.equal(rep.quots, 0, `${key}: quots must be 0`);
    assert.equal(rep.opaques, 0, `${key}: opaques must be 0`);

    const bdag = fs.readFileSync(bdagPath);
    new Uint8Array(ex.memory.buffer).set(bdag, ex.noetheron_input_ptr());
    assert.equal(ex.noetheron_verify_bdag(bdag.length, 0), 0, `${key}: noetheron.wasm must accept valid .bdag`);
    assert.equal(ex.noetheron_last_flags(), 0, `${key}: noetheron.wasm flags must be 0`);
  }

  const tamperPath = path.join(ROOT, 'public', 'data', 'falsifier_loewner_cic0_tamper.bdag');
  assert.ok(fs.existsSync(tamperPath), 'missing falsifier_loewner_cic0_tamper.bdag');
  const tamper = fs.readFileSync(tamperPath);
  new Uint8Array(ex.memory.buffer).set(tamper, ex.noetheron_input_ptr());
  assert.notEqual(ex.noetheron_verify_bdag(tamper.length, 0), 0, 'tampered falsifier .bdag must be rejected');
});
