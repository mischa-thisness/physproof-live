import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

test('v0.18.7 #lab/zeta: ui.wasm Fermion Slater DPP, Procrustean SLOCC & Fin 3x2 Prime-Box engines', async () => {
  const { runFermionDppSweep, runSloccPrimeBench, zetaStatusMeta, filterZetaLiveEvents } = await import(
    '../public/lab_zeta.js'
  );
  const uiBytes = fs.readFileSync(path.join(ROOT, 'public', 'ui.wasm'));
  assert.ok(uiBytes.length < 12288, `public/ui.wasm ${uiBytes.length} B must stay < 12288 B`);
  const { instance } = await WebAssembly.instantiate(uiBytes);
  const ue = instance.exports;

  // 1. Explorer 1: 1D ring N-fermion Slater 2-point DPP vs Dyson 1 - sinc^2(pi*r)
  const dpp4 = runFermionDppSweep(ue, 4, 3.5, 141);
  const dpp16 = runFermionDppSweep(ue, 16, 3.5, 141);
  const dpp128 = runFermionDppSweep(ue, 128, 3.5, 141);

  assert.equal(dpp16.samples, 141);
  assert.equal(dpp16.r2At0, 0, 'Pauli exclusion R_2^(N)(0) must be identically 0');
  assert.equal(dpp16.poissonCtrl, 1, 'Poisson / distinguishable coincidence control must be 1');
  assert.equal(dpp16.points[0].r2N, 0);
  assert.equal(dpp16.points[0].r2Inf, 0);
  assert.equal(dpp16.points[0].sinc2, 1);

  const pi2Over3 = (Math.PI * Math.PI) / 3;
  assert.ok(Math.abs(dpp16.quadCoeffInf - pi2Over3) < 1e-12);
  assert.ok(Math.abs(dpp16.quadCoeffN - pi2Over3 * (1 - 1 / 256)) < 1e-12);
  assert.ok(dpp128.maxAbsDiff < dpp16.maxAbsDiff && dpp16.maxAbsDiff < dpp4.maxAbsDiff, 'Finite-N Slater DPP must converge monotonically to Dyson sine kernel');
  assert.ok(dpp128.maxAbsDiff < 0.002, `Expected N=128 convergence < 0.002, got ${dpp128.maxAbsDiff}`);

  // Exact check at r = 1.0: sin(pi) = 0 -> R_2^(N)(0, 1/N) = 1.0 and 1 - sinc^2(pi) = 1.0
  const ptAt1 = dpp16.points.find((p) => Math.abs(p.r - 1.0) < 1e-9);
  assert.ok(ptAt1 && Math.abs(ptAt1.r2N - 1.0) < 1e-8 && Math.abs(ptAt1.r2Inf - 1.0) < 1e-8);

  // 2. Explorer 2A: Procrustean 2-qubit SLOCC filter counterexample (3/5, 4/5) -> Bell state ln 2
  const thetaWitness = Math.asin(0.6); // cos = 4/5, sin = 3/5 -> p0 = 16/25, p1 = 9/25
  const slBell = runSloccPrimeBench(ue, {
    theta: thetaWitness,
    filterPhi: thetaWitness,
    hadamardC: 0.0,
    cutoffC: 6,
    beta: 0.0,
  });
  const expectedSInit = -(0.64 * Math.log(0.64) + 0.36 * Math.log(0.36));
  assert.ok(Math.abs(slBell.sInitNats - expectedSInit) < 1e-8, `sInit mismatch: ${slBell.sInitNats} vs ${expectedSInit}`);
  assert.ok(Math.abs(slBell.sPostNats - Math.LN2) < 1e-8, `Procrustean filter at phi=theta must reach ln 2, got ${slBell.sPostNats}`);
  assert.ok(Math.abs(slBell.sPostBits - 1.0) < 1e-8);
  assert.ok(slBell.sPostNats > slBell.sInitNats + 0.03, 'Procrustean SLOCC filter must strictly increase S_vN(rho_A)');
  assert.ok(Math.abs(slBell.pSucc - 0.72) < 1e-8, `Expected Bennett optimal p_succ = 2*(3/5)^2 = 0.72, got ${slBell.pSucc}`);
  assert.equal(slBell.rankInit, 2);
  assert.equal(slBell.rankPost, 2, 'Discrete Schmidt rank stays monotone (= 2)');
  assert.equal(slBell.curve.length, 65);

  // Identity filter (phi = pi/4) leaves S_vN unchanged with p_succ = 1
  const slId = runSloccPrimeBench(ue, {
    theta: thetaWitness,
    filterPhi: Math.PI / 4,
    hadamardC: 1.0,
    cutoffC: 12,
    beta: 0.0,
  });
  assert.ok(Math.abs(slId.sPostNats - slId.sInitNats) < 1e-8);
  assert.ok(Math.abs(slId.pSucc - 1.0) < 1e-8);
  // Schur-Hadamard CPTPMap calibration controls: c = 1 (CPTPMap.id) vs c = 0 (projective diagonal dephasing)
  assert.ok(slId.sHadamardDephNats < 1e-8, 'Hadamard C = all-ones (c=1) must be CPTPMap.id with 0 entropy gain');
  assert.ok(Math.abs(slId.miHadamardNats - 2 * slId.sInitNats) < 1e-8);
  assert.ok(Math.abs(slBell.sHadamardDephNats - slBell.sInitNats) < 1e-8, 'Hadamard C = I (c=0) must give projective diagonal entropy h2(p0)');
  assert.ok(slBell.miHadamardNats < 2 * slBell.sInitNats - 0.1, 'Hadamard CPTPMap must satisfy mutual-info DPI');

  // 3. Explorer 2B: Fin 3 x Fin 2 (2^a * 3^b <= C) multiplicative prime-box vs additive cutoff
  assert.equal(slId.primeSeparable, true, 'Full prime-box C=12 must be separable');
  assert.equal(slId.primeRank, 1);
  assert.equal(slId.activeCount, 6);
  assert.ok(slId.miPrimeNats < 1e-12, 'Full prime-box must have I(A:B) = 0');

  const slBoxWeighted = runSloccPrimeBench(ue, { theta: thetaWitness, filterPhi: thetaWitness, hadamardC: 0, cutoffC: 12, beta: 1.5 });
  assert.equal(slBoxWeighted.primeSeparable, true, 'Weighted multiplicative prime-box must stay separable for all beta');
  assert.ok(slBoxWeighted.miPrimeNats < 1e-12);

  assert.equal(slBell.activeCount, 5, 'Additive cutoff C=6 selects {1,2,4,3,6}');
  assert.ok(Math.abs(slBell.primeDet - 0.08) < 1e-10, `Expected det(rho_B) = 2/25 = 0.08 at C=6, got ${slBell.primeDet}`);
  assert.equal(slBell.primeRank, 2);
  assert.equal(slBell.primeSeparable, false, 'Additive cutoff C=6 must be entangled');
  assert.ok(slBell.miPrimeBits > 0.85 && slBell.miPrimeBits < 0.87, `Expected I(A:B) ~ 0.8569 bits at C=6, got ${slBell.miPrimeBits}`);

  // 4. Status metadata & LiveTraceRoom filter helpers
  assert.equal(zetaStatusMeta('PROVED & KERNEL-VERIFIED').key, 'proved');
  assert.equal(zetaStatusMeta('BLOCKER HIT — PIVOTING').key, 'blocker');
  assert.equal(zetaStatusMeta('UNDER BLIND AUDIT').key, 'audit');
  assert.equal(zetaStatusMeta('QUARANTINED FRONTIER AXIOM').key, 'obstruction');
  const filtered = filterZetaLiveEvents([
    { module: 'PhysProof.Physics.Quantum.MultipartiteGramEntropy', text: 'compiled' },
    { module: 'PhysProof.Physics.Quantum.FermionSineDPP', text: 'checked' },
    { module: 'Other', text: '[ZETA-LAB] Dispatch #4 live' },
    { module: 'PhysProof.ThirdParty.DeepMind.BerryKeatingDilation.Dilation', text: 'pinned' },
    { module: 'PhysProof.NumberTheory.Pi.BorelNormality', text: 'unrelated pi event' },
  ]);
  assert.equal(filtered.length, 4);
});

test('v0.18.7 #lab/zeta: fail-closed processLabZetaManifestPut append-only guard & schema invariants', async () => {
  const { processLabZetaManifestPut } = await import('../src/lab_zeta_guard.ts');

  const r2Mem = new Map();
  let forceErr = false;
  const mockR2 = {
    async get(key) {
      if (forceErr) throw new Error('simulated r2 error');
      const v = r2Mem.get(key);
      return v === undefined ? null : { async text() { return v; } };
    },
    async put(key, val) {
      r2Mem.set(key, val);
    },
  };

  const base = {
    schema: 'ppl-lab-zeta-v1',
    append_only: true,
    dispatches: [
      { seq: 1, id: 'zeta-disp-001' },
      { seq: 2, id: 'zeta-disp-002' },
    ],
  };

  // Valid seed
  const rSeed = await processLabZetaManifestPut(JSON.stringify(base), mockR2, () => '11223344');
  assert.equal(rSeed.status, 200);
  assert.equal(rSeed.body.file, 'lab/zeta-manifest.json');
  assert.equal(rSeed.body.crc32, '11223344');

  // Valid append
  const rAppend = await processLabZetaManifestPut(
    JSON.stringify({ ...base, dispatches: [...base.dispatches, { seq: 3, id: 'zeta-disp-003' }] }),
    mockR2,
    () => '55667788'
  );
  assert.equal(rAppend.status, 200);
  assert.equal(rAppend.body.crc32, '55667788');

  // 400 schema / JSON / seq / size rejections
  assert.equal((await processLabZetaManifestPut('{bad', mockR2, () => '0')).status, 400);
  assert.equal((await processLabZetaManifestPut('x'.repeat(524289), mockR2, () => '0')).status, 400);
  assert.equal((await processLabZetaManifestPut(JSON.stringify({ ...base, schema: 'wrong' }), mockR2, () => '0')).status, 400);
  assert.equal((await processLabZetaManifestPut(JSON.stringify({ ...base, append_only: false }), mockR2, () => '0')).status, 400);
  assert.equal(
    (await processLabZetaManifestPut(
      JSON.stringify({ ...base, dispatches: [{ seq: 2, id: 'a' }, { seq: 2, id: 'b' }] }),
      mockR2,
      () => '0'
    )).status,
    400
  );
  assert.equal(
    (await processLabZetaManifestPut(
      JSON.stringify({ ...base, dispatches: [{ seq: 1, id: '  ' }] }),
      mockR2,
      () => '0'
    )).status,
    400
  );

  // 409 rollback (shrink) & prior entry mutation
  const rShrink = await processLabZetaManifestPut(JSON.stringify(base), mockR2, () => '0');
  assert.equal(rShrink.status, 409);
  assert.equal(rShrink.body.error, 'lab_zeta_append_only_violation');

  const rMutate = await processLabZetaManifestPut(
    JSON.stringify({
      ...base,
      dispatches: [
        { seq: 1, id: 'zeta-disp-001' },
        { seq: 2, id: 'zeta-disp-mutated' },
        { seq: 3, id: 'zeta-disp-003' },
      ],
    }),
    mockR2,
    () => '0'
  );
  assert.equal(rMutate.status, 409);
  assert.equal(rMutate.body.error, 'lab_zeta_append_only_violation');

  // 503 R2 read failure & corrupt prior manifest
  forceErr = true;
  const rErr = await processLabZetaManifestPut(JSON.stringify(base), mockR2, () => '0');
  assert.equal(rErr.status, 503);
  assert.equal(rErr.body.error, 'lab_zeta_r2_read_failed');
  forceErr = false;

  r2Mem.set('lab/zeta-manifest.json', 'not-json');
  const rCorrupt = await processLabZetaManifestPut(JSON.stringify(base), mockR2, () => '0');
  assert.equal(rCorrupt.status, 503);
  assert.equal(rCorrupt.body.error, 'lab_zeta_r2_corrupt');
});

test('v0.18.7 #lab/zeta: manifest schema, +0 B cold boot, strict CSP, routing & additive composition', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-zeta.json'), 'utf8'));
  assert.equal(doc.schema, 'ppl-lab-zeta-v1');
  assert.equal(doc.append_only, true);
  assert.equal(doc.strogatz_atlas.length, 7);
  assert.equal(doc.rh_gates.length, 6);
  assert.equal(doc.stages.length, 4);
  assert.ok(Array.isArray(doc.dispatches) && doc.dispatches.length >= 3);
  let prevSeq = 0;
  for (const dp of doc.dispatches) {
    assert.ok(dp.seq > prevSeq && typeof dp.id === 'string' && dp.id.length > 0);
    prevSeq = dp.seq;
    for (const k of ['hypothesis', 'why_cool', 'blocker', 'aha_pivot', 'evidence', 'next_attack']) {
      assert.ok(dp[k], `Dispatch #${dp.seq} missing required section '${k}'`);
    }
  }

  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const labSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab.js'), 'utf8');
  const palSrc = fs.readFileSync(path.join(ROOT, 'public', 'palette.js'), 'utf8');
  const labZetaSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab_zeta.js'), 'utf8');
  const labZetaCss = fs.readFileSync(path.join(ROOT, 'public', 'lab_zeta.css'), 'utf8');
  const docsCatSrc = fs.readFileSync(path.join(ROOT, 'public', 'docs_catalog.js'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

  assert.ok(!htmlSrc.includes('lab_zeta.css') && !htmlSrc.includes('lab_zeta.js'), 'lab_zeta assets must stay strictly lazy (+0 B cold boot)');
  assert.ok(!appSrc.includes('lab_zeta.js') && !appSrc.includes('lab_zeta.css') && !appSrc.includes('lab-zeta.json'), 'app.js must not eagerly load #lab/zeta assets');
  assert.ok(appSrc.includes("'#lab/zeta'") && appSrc.includes("'#lab/pi'") && appSrc.includes("'#lab/quest'"));
  assert.ok(labSrc.includes('lab-tab-zeta') && labSrc.includes('./lab_zeta.js') && labSrc.includes('./lab_pi.js') && labSrc.includes('./lab_quest.js'));
  assert.ok(palSrc.includes("'#lab/zeta'"));
  assert.ok(!/\.style\.|innerHTML\s*=/.test(labZetaSrc) && !labZetaSrc.includes('⚡'), 'public/lab_zeta.js must have zero inline styles, zero innerHTML, and zero ⚡');
  assert.ok(labZetaCss.includes('.zt-lab-root') && labZetaCss.includes('.zt-unseen-badge') && labZetaCss.includes('.zt-atlas-foot .zt-pill'));
  for (const docPath of [
    'docs/research/DR-20261214-6434_rh_quantum_chaos_atg_physproof.md',
    'docs/council/CNL-20261214-1A9F_rh_quantum_chaos_pivot.md',
    'docs/blueprints/2026-12-14_zeta_quantum_chaos_lab_master_plan.md',
    'docs/blueprints/2026-12-14_zeta_quantum_chaos_lab_launch_prompts.md',
  ]) {
    assert.ok(docsCatSrc.includes(docPath), `public/docs_catalog.js must index ${docPath}`);
  }
  assert.ok(
    /ASSET_REV = '0\.(?:18\.(?:[9]|[1-9]\d)|19\.\d+|[2-9]\d\.\d+)'/.test(workerSrc) &&
      workerSrc.includes("pathname === '/lab-zeta.json'") &&
      workerSrc.includes('processLabZetaManifestPut') &&
      workerSrc.includes("target === 'lab/zeta-manifest.json' || target === 'lab-zeta.json'") &&
      wranglerSrc.includes('"/lab-zeta.json"') &&
      /^0\.(?:18\.(?:[9]|[1-9]\d)|19\.\d+|[2-9]\d\.\d+)$/.test(pkg.version)
  );
});
