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
  // The chance for a false signal is left out: simulation and formula answered different questions.
  for (const field of ['lee_curve', 'p_global_gv', 'p_global_gv_56bin', 'u_max_obs', 'mc_trials_done', 'mc_trials_target']) {
    assert.ok(!text.includes(`"${field}"`), `${field} is back in lab-sweep.json`);
    assert.ok(!page.includes(field), `${field} is back on the page`);
  }
  const { observed_cls_grid: observed, readout, look_elsewhere: reason } = doc.c3a;
  assert.equal(observed.kind, 'observed');
  assert.deepEqual([observed.cls_95_g_curve.filter((pt) => pt.excluded_020).length, observed.cls_95_g_curve.length], [17, 55]);
  assert.ok(observed.cls_95_g_curve.every((pt) => pt.excluded_020 === (pt.cls_at_020 < 0.05)));
  const tested = observed.g_values.reduce((best, g) => (Math.abs(g - 0.2) < Math.abs(best - 0.2) ? g : best));
  assert.ok(page.includes(`TESTED_G = ${tested};`) && readout.includes(`(g = ${tested})`), `the tested coupling is ${tested}`);
  assert.ok(readout.startsWith('17 of 55 masses excluded') && readout.includes('No significant excess') && reason.startsWith('Left out'));
  assert.ok(readout.includes('27.05 and 5.78 signal events, the reference values are 39.12 and 6.85'), 'the signal formula of the scan stands beside its reference value');
  assert.equal(doc.ctrl.leaves_checked_by_lean, 338);
  assert.equal(doc.ctrl.leaves_total, 338);
  assert.equal(doc.ctrl.forward_invariance_checked, true);
  assert.equal(doc.ctrl.preregistered_margins_locked, true);
  assert.ok(!/certifies 100%/.test(doc.ctrl.readout) && doc.ctrl.readout.includes('the checker accepts 338 of them') && doc.ctrl.readout.includes('That the checker is right is not proved'));
});

test('The preset start of the control panel lies in the checked safe set, and a start outside is marked', async () => {
  const { rolloutPhaseDrop } = await import('../public/lab_sweep.js');
  const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
  const systems = JSON.parse(read('public/data/lab-sweep.json')).ctrl.systems;
  const preset = /ctrlDrops: \[\{ q0: ([\d.]+), v0: ([\d.]+) \}\]/.exec(read('public/lab_sweep.js'));
  for (const system of Object.values(systems)) {
    assert.equal(rolloutPhaseDrop(system, Number(preset[1]), Number(preset[2])).inSafeSet, true);
    assert.equal(rolloutPhaseDrop(system, 0.58, 0.42).inSafeSet, false);
  }
});
