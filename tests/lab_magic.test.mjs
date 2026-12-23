import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  BLOCH_PRESETS,
  MAGIC_LEAN_CLAIMS,
  QUTRIT_SYMPLECTIC_OPS,
  blochToSpherical,
  evaluateBlochMagic,
  evaluatePeresMermin,
  evaluateQutritWigner,
  sphericalToBloch,
} from '../public/lab_magic.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const EMOJI_RE = /\p{Extended_Pictographic}/u;

test('lab_magic Bloch octahedron, Farkas hyperplane, and RoM math', () => {
  const tEval = evaluateBlochMagic(BLOCH_PRESETS.find((p) => p.id === 'T').r);
  assert.equal(tEval.isMagic, true);
  assert.ok(Math.abs(tEval.rom - Math.sqrt(3)) < 1e-6);
  assert.ok(Math.abs(tEval.facetNegativity - (Math.sqrt(3) - 1) / 2) < 1e-6);
  assert.deepEqual(tEval.dualY, [1, 1, 1]);
  assert.equal(tEval.rationalValidBall, true);
  assert.equal(tEval.rationalSeparated, true);

  const hEval = evaluateBlochMagic(BLOCH_PRESETS.find((p) => p.id === 'H').r);
  assert.equal(hEval.isMagic, true);
  assert.ok(Math.abs(hEval.rom - Math.sqrt(2)) < 1e-6);

  for (const stabId of ['0', 'plus', 'mixed', 'face']) {
    const sEval = evaluateBlochMagic(BLOCH_PRESETS.find((p) => p.id === stabId).r);
    assert.equal(sEval.isMagic, false, `${stabId} must lie inside or on octahedron`);
    assert.equal(sEval.rom, 1, `${stabId} must have RoM = 1`);
    assert.equal(sEval.facetNegativity, 0, `${stabId} must have 0 facet negativity`);
  }

  // Round-trip spherical <-> Bloch
  const sph = blochToSpherical(tEval.r);
  const back = sphericalToBloch(sph.thetaDeg, sph.phiDeg, sph.radius);
  assert.ok(Math.hypot(back[0] - tEval.r[0], back[1] - tEval.r[1], back[2] - tEval.r[2]) < 1e-9);
});

test('lab_magic Peres-Mermin: every +-1 classical NCHV assignment is strictly <= 4', () => {
  let maxScore = -Infinity;
  let maxSatisfied = 0;
  for (let mask = 0; mask < 512; mask++) {
    const grid = [0, 1, 2].map((r) =>
      [0, 1, 2].map((c) => (((mask >> (3 * r + c)) & 1) === 0 ? 1 : -1))
    );
    const ev = evaluatePeresMermin(grid);
    if (ev.score > maxScore) maxScore = ev.score;
    if (ev.satisfied > maxSatisfied) maxSatisfied = ev.satisfied;
    assert.ok(ev.score <= 4, `mask ${mask} exceeded classical bound 4`);
    assert.equal(ev.violatesClassicalBound, false);
  }
  assert.equal(maxScore, 4, 'classical bound 4 must be tight');
  assert.equal(maxSatisfied, 5, '5 of 6 contexts are classically satisfiable');
});

test('lab_magic qutrit discrete Wigner: symplectic invariance & stochastic monotonicity', () => {
  for (let idx = 0; idx < QUTRIT_SYMPLECTIC_OPS.length; idx++) {
    const s = evaluateQutritWigner('strange', idx, 0);
    assert.ok(Math.abs(s.sum - 1) < 1e-12);
    assert.ok(Math.abs(s.negativity - 1 / 3) < 1e-12, `SL(2,Z/3Z) op ${idx} must preserve negativity 1/3`);
    assert.ok(Math.abs(s.l1 - 5 / 3) < 1e-12);

    const z = evaluateQutritWigner('zero', idx, 0);
    assert.ok(Math.abs(z.sum - 1) < 1e-12);
    assert.equal(z.negativity, 0, `|0> must stay Wigner-nonnegative under op ${idx}`);
  }
  const s0 = evaluateQutritWigner('strange', 0, 0).negativity;
  const sMid = evaluateQutritWigner('strange', 0, 0.5).negativity;
  const sFull = evaluateQutritWigner('strange', 0, 1.0).negativity;
  assert.ok(s0 > sMid && sMid > sFull && sFull === 0, 'depolarizing noise must reduce negativity monotonically');

  // All 12 manifest qutrit stabilizer affine lines remain W >= 0 (negativity = 0) under every SL(2, Z/3Z) op
  const manifest = JSON.parse(read('public/data/lab-magic.json'));
  assert.equal(manifest.qutrit_hudson_witness.lines.length, 12);
  for (const line of manifest.qutrit_hudson_witness.lines) {
    for (let idx = 0; idx < QUTRIT_SYMPLECTIC_OPS.length; idx++) {
      const st = evaluateQutritWigner('stab', idx, 0, line.coords);
      assert.ok(Math.abs(st.sum - 1) < 1e-12, `line ${line.label} sum=1 under op ${idx}`);
      assert.equal(st.negativity, 0, `line ${line.label} must stay W >= 0 under op ${idx}`);
    }
  }
});

test('lab_magic module: +0 B cold boot, strict CSP, OLED black, zero emojis/keyframes, tips & manifest parity', () => {
  const js = read('public/lab_magic.js');
  const css = read('public/lab_magic.css');
  const lab = read('public/lab.js');
  for (const cold of ['public/index.html', 'public/app.js']) {
    assert.ok(!read(cold).includes('lab_magic'), `${cold} must not mention lab_magic (+0 B cold boot)`);
  }
  assert.ok(lab.includes('lab-tab-magic') && lab.includes('./lab_magic.js'));
  assert.ok(!/\.style\.|innerHTML\s*=/.test(js), 'no inline styles and no innerHTML');
  assert.ok(!EMOJI_RE.test(js) && !EMOJI_RE.test(css), 'no emojis');
  assert.ok(css.includes('#000000') && !css.includes('@keyframes'));
  assert.ok(js.includes('prefers-reduced-motion'));
  assert.ok(js.includes('target_found') && js.includes('target_is_proof') && js.includes('proves_target === true'), 'kernel.wasm verdict must strictly require proves_target === true');
  assert.ok(js.includes('What it does not say'), 'panel must state honest scope boundaries');
  assert.ok(MAGIC_LEAN_CLAIMS.length >= 4);

  const tips = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  for (const key of ['lab-tab-magic', 'lab.magic.scope']) {
    assert.ok(lab.includes(`'${key}'`) && tips.includes(`${key}\x1f`), `tips.wasm must explain ${key}`);
  }

  const manifest = JSON.parse(read('public/data/lab-magic.json'));
  assert.equal(manifest.schema, 'physproof-magic-farkas-cert/v1');
  assert.equal(manifest.kernel_authority, 0);
  assert.equal(manifest.certificates.length, 5);
  const sdCert = manifest.certificates.find((c) => c.id === 'magic_2q_cs_exact_rom');
  assert.ok(sdCert, 'manifest must include full 60-vertex strong-duality closure magic_2q_cs_exact_rom');
  assert.equal(sdCert.full_vertex_count, 60);
  assert.equal(sdCert.projected_vertex_count, 60);
  assert.equal(sdCert.full_dim, 15);
  assert.equal(sdCert.projected_dim, 15);
  assert.equal(sdCert.primal_support_vertices, 10);
  assert.equal(sdCert.duality_gap, 0);
  for (const cert of manifest.certificates) {
    assert.equal(cert.tier, 'zero_axiom');
    assert.deepEqual(cert.axioms, []);
    assert.equal(cert.kernel_proves_target, true);
    assert.deepEqual(cert.kernel_changed_builtins, []);
    assert.equal(cert.noetheron_flags, 0);
    assert.ok(cert.kernel_wasm_ms < 200);
    assert.ok(cert.noetheron_wasm_ms < 200);
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'data', cert.ndjson_gz_filename)));
    assert.ok(fs.existsSync(path.join(ROOT, 'public', 'data', cert.bdag_filename)));
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'public', 'data', manifest.tamper_bdag_filename)));
  assert.equal(manifest.primal_dual_cs_2q.duality_gap, 0);
  assert.equal(manifest.primal_dual_cs_2q.support_vertices, 10);
  assert.equal(manifest.primal_dual_cs_2q.rom_exact_label, '11/5');
  assert.equal(manifest.primal_dual_cs_2q.strong_duality_cert_id, 'magic_2q_cs_exact_rom');
  assert.equal(manifest.peres_mermin_e3_benchmarks.measurements.length, 2);
  assert.equal(manifest.qutrit_hudson_witness.stabilizer_states, 12);
  assert.equal(manifest.qutrit_hudson_witness.converse_proved, true);
  assert.equal(manifest.qutrit_hudson_witness.lines.length, 12);
});

test('lab_magic pure-CIC_0 closures pass v0.19.28 kernel.wasm proves_target at browser stack limit', async () => {
  const zlib = await import('node:zlib');
  const { loadKernel } = await import('../scripts/publish_proofs.mjs');
  const verify = await loadKernel();
  const manifest = JSON.parse(read('public/data/lab-magic.json'));
  for (const cert of manifest.certificates) {
    const raw = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'public', 'data', cert.ndjson_gz_filename)));
    const rep = await verify(raw, cert.decl);
    assert.equal(rep.ok, true, `${cert.id}: ${rep.error}`);
    assert.equal(rep.proves_target, true, `${cert.id}: ${rep.objection}`);
    assert.deepEqual(rep.changed_builtins, [], `${cert.id}: changed_builtins`);
    assert.deepEqual(rep.axioms, [], `${cert.id}: axioms`);
    assert.equal(rep.quots, 0, `${cert.id}: quots`);
    assert.equal(rep.opaques, 0, `${cert.id}: opaques`);
  }
});
