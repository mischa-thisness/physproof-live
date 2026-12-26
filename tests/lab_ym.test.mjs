import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  YM_LEAN_CLAIMS,
  creutzRowsFromManifest,
  interpolateHorizonSample,
  summarizeYmManifest,
  tamperNdjsonTargetProof,
} from '../public/lab_ym.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const EMOJI_RE = /\p{Extended_Pictographic}/u;

test('lab_ym pure math helpers: Creutz extraction, horizon interpolation & summary', () => {
  const sample = {
    su2_4d: {
      beta_scan: [
        {
          beta: 2.0,
          creutz_mh: { '2x2': { valid: true, chi: 0.24, err: 0.01 } },
          wilson_loops_mh: { '1x1': { mean: 0.5 }, '2x2': { mean: 0.1 } },
          analytic_sigma_sc_log_beta_over_4: 0.693,
          analytic_sigma_df: 0.72,
          max_unitarity_err: 1e-15,
        },
        {
          beta: 1.0,
          creutz_mh: { '2x2': { valid: true, chi: 1.38, err: 0.02 } },
          wilson_loops_mh: { '1x1': { mean: 0.25 }, '2x2': { mean: 0.01 } },
          analytic_sigma_sc_log_beta_over_4: 1.386,
          analytic_sigma_df: 1.5,
          max_unitarity_err: 1e-15,
        },
      ],
    },
    gribov_3d: {
      slices: [
        {
          beta: 2.0,
          horizon_crossing_path: [
            { t: 0.0, lambda1: 0.42 },
            { t: 0.5, lambda1: 0.0 },
            { t: 1.0, lambda1: -0.38 },
          ],
        },
      ],
    },
    closures: {
      ym_area_law_cic0: { zero_axioms: true, raw_bytes: 439676 },
      ym_gribov_copy_cic0: { zero_axioms: true, raw_bytes: 529981 },
    },
  };

  const rows = creutzRowsFromManifest(sample, 'su2', '2x2');
  assert.equal(rows.length, 2);
  assert.equal(rows[0].beta, 1.0);
  assert.equal(rows[1].beta, 2.0);
  assert.ok(rows[0].chi > rows[1].chi);

  const mid = interpolateHorizonSample(sample.gribov_3d.slices[0].horizon_crossing_path, 0.25);
  assert.ok(Math.abs(mid.lambda1 - 0.21) < 1e-12);
  const neg = interpolateHorizonSample(sample.gribov_3d.slices[0].horizon_crossing_path, 0.75);
  assert.ok(Math.abs(neg.lambda1 - -0.19) < 1e-12);

  const sum = summarizeYmManifest(sample);
  assert.equal(sum.su2Count, 2);
  assert.equal(sum.areaClosureReady, true);
  assert.equal(sum.gribovClosureReady, true);
});

test('lab_ym module: +0 B cold boot, strict CSP, OLED black, zero emojis/keyframes, figures.js & tips parity', () => {
  const js = read('public/lab_ym.js');
  const css = read('public/lab_ym.css');
  const lab = read('public/lab.js');
  for (const cold of ['public/index.html', 'public/app.js']) {
    assert.ok(!read(cold).includes('lab_ym'), `${cold} must not mention lab_ym (+0 B cold boot)`);
  }
  assert.ok(lab.includes('lab-tab-ym') && lab.includes('./lab_ym.js'));
  assert.ok(!/\.style\.|innerHTML\s*=/.test(js), 'no inline styles and no innerHTML');
  assert.ok(!EMOJI_RE.test(js) && !EMOJI_RE.test(css), 'no emojis');
  assert.ok(css.includes('#000000') && !css.includes('@keyframes'));
  assert.ok(js.includes("await import(assetUrl('./figures.js'))"), 'must use versioned figures.js');
  assert.ok(
    js.includes('target_found') && js.includes('target_is_proof') && js.includes('proves_target === true'),
    'kernel.wasm verdict must strictly require proves_target === true'
  );
  assert.ok(js.includes('What this panel does not claim'), 'panel must state honest scope boundaries');
  assert.equal(YM_LEAN_CLAIMS.length, 5);

  const tips = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  for (const key of ['lab-tab-ym', 'lab.ym.scope']) {
    assert.ok(lab.includes(`'${key}'`) && tips.includes(`${key}\x1f`), `tips.wasm must explain ${key}`);
  }
});

test('lab_ym manifest and pure-CIC_0 closures pass kernel.wasm proves_target & noetheron.wasm tamper check', async () => {
  const manifestPath = path.join(ROOT, 'public', 'data', 'lab-ym.json');
  assert.ok(fs.existsSync(manifestPath), 'public/data/lab-ym.json must exist');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.schema, 'ppl-lab-ym-v1');
  assert.equal(manifest.kernel_authority, 0);
  assert.equal(manifest.compute.fp64_enabled, true);
  assert.ok(manifest.compute.estimated_cu <= 8.0);

  const zlib = await import('node:zlib');
  const { loadKernel } = await import('../scripts/publish_proofs.mjs');
  const verify = await loadKernel();

  const noethBytes = fs.readFileSync(path.join(ROOT, 'public', 'noetheron.wasm'));
  const { instance: noeth } = await WebAssembly.instantiate(noethBytes, {});
  const ex = noeth.exports;

  for (const key of ['ym_area_law_cic0', 'ym_gribov_copy_cic0']) {
    const cert = manifest.closures[key];
    assert.ok(cert, `missing closure ${key}`);
    assert.equal(cert.zero_axioms, true);
    assert.ok(cert.raw_bytes > 0 && cert.raw_bytes < 1024 * 1024, `${key} raw_bytes must be < 1 MiB`);
    assert.ok(cert.kernel_wasm_ms < 500, `${key} kernel_wasm_ms must be < 500 ms`);

    const gzPath = path.join(ROOT, 'public', 'data', cert.ndjson_gz_filename);
    const bdagPath = path.join(ROOT, 'public', 'data', cert.bdag_filename);
    assert.ok(fs.existsSync(gzPath), `missing ${gzPath}`);
    assert.ok(fs.existsSync(bdagPath), `missing ${bdagPath}`);

    const raw = zlib.gunzipSync(fs.readFileSync(gzPath));
    const rep = await verify(raw, cert.decl);
    assert.equal(rep.ok, true, `${key}: ${rep.error}`);
    assert.equal(rep.proves_target, true, `${key}: ${rep.objection}`);
    assert.deepEqual(rep.changed_builtins, [], `${key}: changed_builtins`);
    assert.deepEqual(rep.axioms, [], `${key}: axioms`);
    assert.equal(rep.quots, 0, `${key}: quots`);
    assert.equal(rep.opaques, 0, `${key}: opaques`);

    const bdag = fs.readFileSync(bdagPath);
    new Uint8Array(ex.memory.buffer).set(bdag, ex.noetheron_input_ptr());
    assert.equal(ex.noetheron_verify_bdag(bdag.length, 0), 0, `${key} noetheron.wasm accept`);
    assert.equal(ex.noetheron_last_flags(), 0, `${key} noetheron flags == 0`);

    // 2x2 Tamper Arena: BOTH kernel.wasm AND noetheron.wasm must reject mutated payloads for BOTH closures!
    const tamperedNdjson = tamperNdjsonTargetProof(raw);
    const tamRep = await verify(tamperedNdjson, cert.decl);
    assert.equal(tamRep.proves_target, false, `${key} tampered proof term must fail proves_target in kernel.wasm`);

    const tamperBdagPath = path.join(ROOT, 'public', 'data', cert.tamper_bdag_filename);
    assert.ok(fs.existsSync(tamperBdagPath), `missing tamper bdag ${tamperBdagPath}`);
    const tamperBdag = fs.readFileSync(tamperBdagPath);
    new Uint8Array(ex.memory.buffer).set(tamperBdag, ex.noetheron_input_ptr());
    assert.notEqual(ex.noetheron_verify_bdag(tamperBdag.length, 0), 0, `${key} tamper bdag must be rejected by noetheron.wasm`);
  }

  assert.equal(manifest.tamper_mutants?.length, 2, 'lab-ym.json must declare both 2x2 tamper mutants');
  const tamperPath = path.join(ROOT, 'public', 'data', manifest.tamper_bdag_filename);
  assert.ok(fs.existsSync(tamperPath), 'tamper bdag fixture must exist');
  const tamper = fs.readFileSync(tamperPath);
  new Uint8Array(ex.memory.buffer).set(tamper, ex.noetheron_input_ptr());
  assert.notEqual(ex.noetheron_verify_bdag(tamper.length, 0), 0, 'tamper bdag must be rejected');
});
