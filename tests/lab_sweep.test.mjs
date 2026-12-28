import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLabModule } from './helpers/lab_module.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('lab_sweep module: strict CSP, zero cold-boot overhead, OLED #000000, zero emojis, zero keyframes', () => {
  checkLabModule('sweep');
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  assert.ok(!read('public/app.js').includes('lab-sweep.json') && read('public/lab.js').includes('/lab-sweep.json'), 'only lab.js may load the results');
  assert.ok(read('public/lab_sweep.js').includes('prefers-reduced-motion'));
  assert.ok(read('src/worker.ts').includes("pathname === '/lab-sweep.json'"));
});

test('The sweep results hold nothing that the run did not measure', () => {
  const text = fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-sweep.json'), 'utf8');
  const doc = JSON.parse(text);
  const page = fs.readFileSync(path.join(ROOT, 'public', 'lab_sweep.js'), 'utf8');
  // Withdrawn on 2026-12-26: typed in, computed in a circle, or compared across different data.
  for (const field of ['savi_log10_wealth', 'savi_trajectory', 'delta_a_km2', 'a_final_km2', 'm_rew', 'schw_overest_pct', 'witness_rational', 'rhat', 'fp64_vs_fp32_ratio', 'fp64_eps', 'dm_zp_star', 'var_ut', 'kl_collapse_ratio', 'bdag_mdl_bits']) {
    assert.ok(!text.includes(`"${field}"`), `${field} is back in lab-sweep.json`);
    assert.ok(!page.includes(field), `${field} is back on the page`);
  }
  assert.deepEqual(doc.c4.ellipsoid.grid.filter((g) => 'delta_ln_b' in g).map((g) => g.dm_zp), [0], 'the models share their data only at zero shift');
  assert.equal(doc.c3a.cls_grid.kind, 'expected');
  assert.ok(page.includes('NO OBSERVED COUNTS'));
  assert.equal(doc.ctrl.leaves_checked_by_lean, 338);
  assert.equal(doc.ctrl.leaves_total, 338);
  assert.equal(doc.ctrl.forward_invariance_checked, true);
  assert.equal(doc.ctrl.preregistered_margins_locked, true);
  assert.ok(!/certifies 100%/.test(doc.ctrl.readout) && doc.ctrl.readout.includes('check 338 of them'));
});
