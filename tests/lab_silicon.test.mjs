import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const EMOJI_RE = /[\u{2600}-\u{27BF}\u{1F300}-\u{1FAFF}]/u;

test('#lab/silicon: ui.wasm SKY130 CMOS VTC, butterfly margins, 6 hardware mutants & Landauer ratio', async () => {
  const { runSiliconCmosVtc, runSiliconDffWaveform, siliconStatusMeta, filterSiliconLiveEvents } = await import(
    '../public/lab_silicon.js'
  );
  const uiBytes = fs.readFileSync(path.join(ROOT, 'public', 'ui.wasm'));
  assert.ok(uiBytes.length < 16384, `public/ui.wasm ${uiBytes.length} B must stay < 16384 B`);

  const { instance } = await WebAssembly.instantiate(uiBytes);
  const ue = instance.exports;

  // 0. Healthy SKY130 1.8 V inverter: wide butterfly eye, static discipline PASS, exact Landauer ratio
  const healthyLowIn = runSiliconCmosVtc(ue, { vddMv: 1800, vtnMv: 520, vtpMv: 540, vinMv: 0, fanout: 1, mutantId: 0, samples: 97 });
  assert.equal(healthyLowIn.samples, 97);
  assert.equal(healthyLowIn.points.length, 97);
  assert.equal(healthyLowIn.staticOk, true, 'Healthy SKY130 must pass static discipline');
  assert.ok(0 <= healthyLowIn.vOl && healthyLowIn.vOl < healthyLowIn.vIl && healthyLowIn.vIl < healthyLowIn.vIh && healthyLowIn.vIh < healthyLowIn.vOh && healthyLowIn.vOh <= 1800);
  assert.ok(healthyLowIn.nmL > 400 && healthyLowIn.nmH > 400, `Expected healthy noise margins > 400 mV, got NM_L=${healthyLowIn.nmL}, NM_H=${healthyLowIn.nmH}`);
  assert.equal(healthyLowIn.latticeName, 'High1', 'Healthy inverter at Vin=0 must output High1');
  assert.ok(Math.abs(healthyLowIn.eSwFj - 1.62) < 1e-6, `Expected SKY130 E_sw = 1.62 fJ, got ${healthyLowIn.eSwFj}`);
  assert.ok(Math.abs(healthyLowIn.landauerRatio - 564346) < 2, `Expected SKY130/Landauer ratio ~564,346, got ${healthyLowIn.landauerRatio}`);

  const healthyHighIn = runSiliconCmosVtc(ue, { vddMv: 1800, vtnMv: 520, vtpMv: 540, vinMv: 1800, fanout: 1, mutantId: 0 });
  assert.equal(healthyHighIn.latticeName, 'Low0', 'Healthy inverter at Vin=V_DD must output Low0');

  const healthyMidIn = runSiliconCmosVtc(ue, { vddMv: 1800, vtnMv: 520, vtpMv: 540, vinMv: healthyLowIn.vM, fanout: 1, mutantId: 0 });
  assert.equal(healthyMidIn.latticeName, 'MetaX', 'Healthy inverter inside Buridan chasm Vin=V_M must output MetaX');

  // 1. MutantC1: Swapped NMOS Pull-Up Rail Drop (V_OH <= V_DD - V_tn)
  const mutC1Low = runSiliconCmosVtc(ue, { vddMv: 1800, vtnMv: 520, vtpMv: 540, vinMv: 0, mutantId: 1 });
  assert.equal(mutC1Low.staticOk, false, 'MutantC1 must fail static discipline');
  assert.ok(mutC1Low.vOh < 0.8 * 1800, `MutantC1 V_OH=${mutC1Low.vOh} must violate 0.8*V_DD`);
  assert.equal(mutC1Low.latticeName, 'MetaX', 'MutantC1 degraded high must resolve to MetaX');
  const mutC1High = runSiliconCmosVtc(ue, { vddMv: 1800, vtnMv: 520, vtpMv: 540, vinMv: 1800, mutantId: 1 });
  assert.equal(mutC1High.latticeName, 'Low0', 'MutantC1 NMOS pull-down still pulls Low0 at Vin=V_DD');

  // 2. MutantC2: Missing Pull-Up Floating High-Z
  const mutC2 = runSiliconCmosVtc(ue, { vddMv: 1800, vtnMv: 520, vtpMv: 540, vinMv: 0, mutantId: 2 });
  assert.equal(mutC2.staticOk, false, 'MutantC2 must fail static discipline');
  assert.equal(mutC2.opIp, 0, 'MutantC2 missing PMOS pull-up must have I_p = 0');
  assert.equal(mutC2.latticeName, 'MetaX', 'MutantC2 undriven node must float in MetaX');

  // 3. MutantC3: Crowbar Short-Circuit Contention
  const mutC3 = runSiliconCmosVtc(ue, { vddMv: 1800, vtnMv: 520, vtpMv: 540, vinMv: 180, mutantId: 3 });
  assert.equal(mutC3.staticOk, false);
  assert.equal(mutC3.latticeName, 'ShortConflict', 'MutantC3 must trigger ShortConflict');
  assert.ok(mutC3.opIshort >= 1450, `MutantC3 crowbar current must surge >= 1450 uA, got ${mutC3.opIshort}`);
  assert.ok(mutC3.nmL < 0 && mutC3.nmH < 0, 'MutantC3 butterfly noise margins must collapse below 0');

  // 4. MutantC4: Collapsed Noise Margin (V_OH < V_IH)
  const mutC4 = runSiliconCmosVtc(ue, { vddMv: 1800, vtnMv: 520, vtpMv: 540, vinMv: 0, mutantId: 4 });
  assert.equal(mutC4.staticOk, false);
  assert.ok(mutC4.vOh < mutC4.vIh, `MutantC4 must satisfy V_OH (${mutC4.vOh}) < V_IH (${mutC4.vIh})`);
  assert.ok(mutC4.nmL < 0 && mutC4.nmH < 0);
  assert.equal(mutC4.latticeName, 'MetaX');

  // 5. MutantC5: Buridan Metastable Input Forgery (locks operating point onto V_M)
  const mutC5 = runSiliconCmosVtc(ue, { vddMv: 1800, vtnMv: 520, vtpMv: 540, vinMv: 0, mutantId: 5 });
  assert.ok(Math.abs(mutC5.opVin - mutC5.vM) < 1e-3, 'MutantC5 must lock opVin at Buridan midpoint V_M');
  assert.equal(mutC5.latticeName, 'MetaX');

  // 6. MutantC6: DC static discipline PASSES, proving DC checks are blind to DFF clock overlap!
  const mutC6Dc = runSiliconCmosVtc(ue, { vddMv: 1800, vtnMv: 520, vtpMv: 540, vinMv: 0, mutantId: 6 });
  assert.equal(mutC6Dc.staticOk, true, 'MutantC6 inverter DC VTC must pass static discipline');

  // Dual-Phase Master-Slave DFF Timing Oscilloscope (`ui.wasm::silicon_dff_waveform`)
  const dffOkHi = runSiliconDffWaveform(ue, { tSetupPs: 50, tHoldPs: 40, dataEdgePs: 240, overlapPs: 0, mutantId: 0, steps: 121 });
  assert.equal(dffOkHi.steps, 121);
  assert.equal(dffOkHi.deterministicOk, true);
  assert.equal(dffOkHi.finalLatticeName, 'High1');
  assert.equal(dffOkHi.setupViol, false);
  assert.equal(dffOkHi.holdViol, false);
  assert.equal(dffOkHi.overlapViol, false);
  assert.equal(dffOkHi.trace.at(-1).qSlave, 1);

  const dffOkLo = runSiliconDffWaveform(ue, { tSetupPs: 50, tHoldPs: 40, dataEdgePs: 620, overlapPs: 0, mutantId: 0, steps: 121 });
  assert.equal(dffOkLo.deterministicOk, true);
  assert.equal(dffOkLo.finalLatticeName, 'Low0');
  assert.equal(dffOkLo.trace.at(-1).qSlave, 0);

  const dffSetup = runSiliconDffWaveform(ue, { tSetupPs: 50, tHoldPs: 40, dataEdgePs: 455, overlapPs: 0, mutantId: 0, steps: 121 });
  assert.equal(dffSetup.setupViol, true);
  assert.equal(dffSetup.deterministicOk, false);
  assert.equal(dffSetup.finalLatticeName, 'MetaX');
  const postEdgeSamples = dffSetup.trace.filter((s) => s.tPs > dffSetup.phi1EndPs + 15);
  assert.ok(postEdgeSamples.some((s) => s.qMaster > 0.5) && postEdgeSamples.some((s) => s.qMaster < 0.5), 'Setup violation must exhibit metastable ringing around 0.5');

  const dffHold = runSiliconDffWaveform(ue, { tSetupPs: 50, tHoldPs: 40, dataEdgePs: 495, overlapPs: 0, mutantId: 0, steps: 121 });
  assert.equal(dffHold.holdViol, true);
  assert.equal(dffHold.deterministicOk, false);
  assert.equal(dffHold.finalLatticeName, 'MetaX');

  const dffC6 = runSiliconDffWaveform(ue, { tSetupPs: 50, tHoldPs: 40, dataEdgePs: 240, overlapPs: 0, mutantId: 6, steps: 121 });
  assert.ok(dffC6.effOverlapPs >= 60, `MutantC6 must force >= 60 ps clock overlap, got ${dffC6.effOverlapPs}`);
  assert.equal(dffC6.overlapViol, true);
  assert.equal(dffC6.deterministicOk, false);
  assert.equal(dffC6.finalLatticeName, 'ShortConflict');

  // Status badges & live PULSE filter
  assert.equal(siliconStatusMeta('PROVED & KERNEL-VERIFIED').key, 'proved');
  assert.equal(siliconStatusMeta('BLOCKER HIT — PIVOTING').key, 'blocker');
  assert.equal(siliconStatusMeta('UNDER BLIND AUDIT').key, 'audit');
  assert.equal(siliconStatusMeta('QUARANTINED TCB BOUNDARY').key, 'obstruction');
  const filtered = filterSiliconLiveEvents([
    { module: 'PhysProofSoC.Cmos0', text: 'compiled' },
    { module: 'PhysProofSoC.CmosMutants0', text: '6/6 mutants killed' },
    { module: 'PhysProof.ZeroAxiomKit', text: 'checked' },
    { module: 'Other', text: '[SILICON-LAB] 36 pure CIC_0 closures live' },
    { module: 'PhysProof.NumberTheory.Pi.BorelNormality', text: 'unrelated pi event' },
  ]);
  assert.equal(filtered.length, 4);
});

test('#lab/silicon: fail-closed processLabSiliconManifestPut append-only guard & ETag conflict checks', async () => {
  const { processLabSiliconManifestPut } = await import('../src/lab_silicon_guard.ts');

  const r2Mem = new Map();
  let forceErr = false;
  let forceEtagConflict = false;
  let etagCounter = 1;
  const mockR2 = {
    async get(key) {
      if (forceErr) throw new Error('simulated r2 error');
      const v = r2Mem.get(key);
      return v === undefined ? null : { etag: v.etag, async text() { return v.text; } };
    },
    async put(key, val) {
      if (forceEtagConflict) return null;
      const etag = `etag-${etagCounter++}`;
      r2Mem.set(key, { text: val, etag });
      return { etag };
    },
  };

  const base = {
    schema: 'ppl-lab-silicon-v1',
    append_only: true,
    dispatches: [
      { seq: 1, id: 'silicon-disp-001' },
      { seq: 2, id: 'silicon-disp-002' },
    ],
  };

  // Valid initial seed
  const rSeed = await processLabSiliconManifestPut(JSON.stringify(base), mockR2, () => 'aabbccdd');
  assert.equal(rSeed.status, 200);
  assert.equal(rSeed.body.file, 'lab/silicon-manifest.json');
  assert.equal(rSeed.body.crc32, 'aabbccdd');

  // Valid append
  const rAppend = await processLabSiliconManifestPut(
    JSON.stringify({ ...base, dispatches: [...base.dispatches, { seq: 3, id: 'silicon-disp-003' }] }),
    mockR2,
    () => '11223344'
  );
  assert.equal(rAppend.status, 200);
  assert.equal(rAppend.body.crc32, '11223344');

  // 400 invalid JSON / oversized / wrong schema / append_only=false / non-monotonic seq / blank id
  assert.equal((await processLabSiliconManifestPut('{bad', mockR2, () => '0')).status, 400);
  assert.equal((await processLabSiliconManifestPut('x'.repeat(524289), mockR2, () => '0')).status, 400);
  assert.equal((await processLabSiliconManifestPut(JSON.stringify({ ...base, schema: 'wrong' }), mockR2, () => '0')).status, 400);
  assert.equal((await processLabSiliconManifestPut(JSON.stringify({ ...base, append_only: false }), mockR2, () => '0')).status, 400);
  assert.equal(
    (await processLabSiliconManifestPut(
      JSON.stringify({ ...base, dispatches: [{ seq: 2, id: 'a' }, { seq: 2, id: 'b' }] }),
      mockR2,
      () => '0'
    )).status,
    400
  );
  assert.equal(
    (await processLabSiliconManifestPut(
      JSON.stringify({ ...base, dispatches: [{ seq: 1, id: '   ' }] }),
      mockR2,
      () => '0'
    )).status,
    400
  );

  // 409 shrink / prior entry mutation / concurrent ETag conflict
  const rShrink = await processLabSiliconManifestPut(JSON.stringify(base), mockR2, () => '0');
  assert.equal(rShrink.status, 409);
  assert.equal(rShrink.body.error, 'lab_silicon_append_only_violation');

  const rMutate = await processLabSiliconManifestPut(
    JSON.stringify({
      ...base,
      dispatches: [
        { seq: 1, id: 'silicon-disp-001' },
        { seq: 2, id: 'silicon-disp-mutated' },
        { seq: 3, id: 'silicon-disp-003' },
      ],
    }),
    mockR2,
    () => '0'
  );
  assert.equal(rMutate.status, 409);
  assert.equal(rMutate.body.error, 'lab_silicon_append_only_violation');

  forceEtagConflict = true;
  const rRace = await processLabSiliconManifestPut(
    JSON.stringify({ ...base, dispatches: [...base.dispatches, { seq: 3, id: 'silicon-disp-003' }, { seq: 4, id: 'silicon-disp-004' }] }),
    mockR2,
    () => '0'
  );
  assert.equal(rRace.status, 409);
  assert.equal(rRace.body.error, 'lab_silicon_concurrent_write_conflict');
  forceEtagConflict = false;

  // 503 R2 read failure & corrupt prior manifest
  forceErr = true;
  const rErr = await processLabSiliconManifestPut(JSON.stringify(base), mockR2, () => '0');
  assert.equal(rErr.status, 503);
  assert.equal(rErr.body.error, 'lab_silicon_r2_read_failed');
  forceErr = false;

  r2Mem.set('lab/silicon-manifest.json', { text: 'not-json', etag: 'etag-bad' });
  const rCorrupt = await processLabSiliconManifestPut(JSON.stringify(base), mockR2, () => '0');
  assert.equal(rCorrupt.status, 503);
  assert.equal(rCorrupt.body.error, 'lab_silicon_r2_corrupt');
});

test('#lab/silicon: manifest telemetry, +0 B cold boot, strict CSP, zero emoji & Worker/Lab wiring', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-silicon.json'), 'utf8'));
  assert.equal(doc.schema, 'ppl-lab-silicon-v1');
  assert.equal(doc.append_only, true);
  assert.equal(doc.archaeology.total_manifest, 79);
  assert.equal(doc.archaeology.scanned, 79);
  assert.equal(doc.archaeology.cic0_count, 12);
  assert.equal(doc.archaeology.propext_only_count, 7);
  assert.equal(doc.kpis.cic0_current, 36);
  assert.equal(doc.mutants.length, 7);
  assert.equal(doc.energy_ladder.length, 4);
  assert.equal(doc.archaeology.cmos0_verified_closures.length, 6);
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
  const labSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab.js'), 'utf8');
  const labSiSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab_silicon.js'), 'utf8');
  const labSiCss = fs.readFileSync(path.join(ROOT, 'public', 'lab_silicon.css'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');

  assert.ok(!htmlSrc.includes('lab_silicon.css') && !htmlSrc.includes('lab_silicon.js'), 'lab_silicon assets must stay strictly lazy (+0 B cold boot)');
  assert.ok(!appSrc.includes('lab_silicon.js') && !appSrc.includes('lab_silicon.css') && !appSrc.includes('lab-silicon.json'), 'app.js must not eagerly load #lab/silicon assets');
  assert.ok(labSrc.includes('lab-tab-silicon') && labSrc.includes('./lab_silicon.js') && labSrc.includes('/lab-silicon.json'));
  assert.ok(!/\.style\.|innerHTML\s*=/.test(labSiSrc), 'public/lab_silicon.js must have zero inline styles and zero innerHTML');
  assert.ok(!EMOJI_RE.test(labSiSrc), 'public/lab_silicon.js must contain zero emojis');
  assert.ok(!EMOJI_RE.test(labSiCss), 'public/lab_silicon.css must contain zero emojis');
  assert.ok(labSiCss.includes('.si-lab-root') && labSiCss.includes('.si-kill-grid') && labSiCss.includes('.si-disp-card'));
  assert.ok(
    workerSrc.includes("pathname === '/lab-silicon.json'") &&
      workerSrc.includes('processLabSiliconManifestPut') &&
      workerSrc.includes("target === 'lab/silicon-manifest.json' || target === 'lab-silicon.json'")
  );
});

test('#lab (ALL 9 Labs): exhaustive tips.wasm dual-layer tooltip parity, canvas opt-in, lean_tips & <=640 KB lazy cap', async () => {
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  assert.ok(tipsBytes.length <= 640_000, `public/tips.wasm ${tipsBytes.length} B exceeds 640,000 B lazy cap (+0 B cold boot)`);

  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  assert.ok(appJs.length <= 132_000, `public/app.js ${appJs.length} B exceeds 132,000 B cold-boot cap`);
  assert.ok(appCss.length <= 160_000, `public/app.css ${appCss.length} B exceeds 160,000 B cold-boot cap`);

  const tooltipsSrc = fs.readFileSync(path.join(ROOT, 'public', 'tooltips.js'), 'utf8');
  assert.ok(
    tooltipsSrc.includes('!cur.dataset?.tipKey && !cur.dataset?.tip'),
    'public/tooltips.js must allow opt-in data-tip-key / data-tip on <canvas>'
  );

  const { instance } = await WebAssembly.instantiate(tipsBytes);
  const e = instance.exports;
  const mem = new Uint8Array(e.memory.buffer);
  const inBuf = new Uint8Array(e.memory.buffer, e.in_ptr(), e.in_cap());
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const resolve = (kind, key) => {
    const { written } = enc.encodeInto(String(key), inBuf);
    if (!e.resolve(kind, written, 0)) return null;
    return {
      title: dec.decode(mem.subarray(e.res_title_ptr(), e.res_title_ptr() + e.res_title_len())),
      tag: dec.decode(mem.subarray(e.res_tag_ptr(), e.res_tag_ptr() + e.res_tag_len())),
      body: dec.decode(mem.subarray(e.res_body_ptr(), e.res_body_ptr() + e.res_body_len())),
    };
  };

  // 1. All 9 Lab tab IDs (including #lab-tab-silicon & #lab-tab-v2) resolve in KIND_ID (1) with dual-layer plain-English intuition
  for (const id of [
    'lab-tab-bell',
    'lab-tab-landauer',
    'lab-tab-crypto',
    'lab-tab-spectral',
    'lab-tab-pi',
    'lab-tab-quest',
    'lab-tab-zeta',
    'lab-tab-v2',
    'lab-tab-silicon',
  ]) {
    const r = resolve(1, id);
    assert.ok(r && r.title.length >= 6 && r.body.length >= 120, `tips.wasm KIND_ID malformed for #${id}`);
    const parts = r.body.split('\x1e');
    assert.equal(parts.length, 2, `tips.wasm KIND_ID #${id} must include \\x1e dual-layer separator`);
    assert.ok(parts[1].trim().length >= 50, `tips.wasm KIND_ID #${id} plain-English intuition < 50 chars`);
    assert.ok(!EMOJI_RE.test(r.title) && !EMOJI_RE.test(r.body), `tips.wasm KIND_ID #${id} must contain zero emojis`);
  }

  // 2. Every 'lab.*' key referenced across ALL 6 lab files resolves 100% in KIND_KEY (3) with rich \x1e intuition
  const allLabFiles = ['lab.js', 'lab_pi.js', 'lab_quest.js', 'lab_zeta.js', 'lab_v2.js', 'lab_silicon.js'];
  const allKeys = new Set();
  const siliconKeys = new Set();
  for (const f of allLabFiles) {
    const src = fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
    assert.ok(src.includes('dataset.leanMod'), `public/${f} must wire data-lean-mod hover chips`);
    assert.ok(!/\.style\.|innerHTML\s*=/.test(src), `public/${f} must keep strict CSP (0 .style., 0 innerHTML)`);
    for (const m of src.matchAll(/'(lab\.[a-z0-9_.]+)'/g)) {
      allKeys.add(m[1]);
      if (f === 'lab_silicon.js' && m[1].startsWith('lab.silicon.')) siliconKeys.add(m[1]);
    }
  }

  assert.ok(siliconKeys.size >= 30, `Expected >=30 unique lab.silicon.* keys in public/lab_silicon.js, found ${siliconKeys.size}`);
  assert.ok(allKeys.size >= 135, `Expected >=135 unique lab.* keys across all 6 lab files, found ${allKeys.size}`);

  const TIP_EMOJI_RE = /[\u{2600}-\u{2608}\u{260A}-\u{27BF}\u{1F300}-\u{1FAFF}]/u;
  for (const k of allKeys) {
    const r = resolve(3, k);
    assert.ok(r, `tips.wasm KIND_KEY missing entry for '${k}'`);
    assert.ok(r.title.length >= 6, `tips.wasm '${k}' title too short: '${r.title}'`);
    assert.ok(r.body.length >= 120, `tips.wasm '${k}' body < 120 chars (${r.body.length})`);
    const parts = r.body.split('\x1e');
    assert.equal(parts.length, 2, `tips.wasm '${k}' missing \\x1e plain-English intuition split`);
    assert.ok(parts[1].trim().length >= 50, `tips.wasm '${k}' plain-English intuition < 50 chars (${parts[1].trim().length})`);
    assert.ok(!TIP_EMOJI_RE.test(r.title) && !TIP_EMOJI_RE.test(r.body), `tips.wasm '${k}' contains forbidden emoji`);
    if (k.startsWith('lab.silicon.')) {
      assert.ok(!EMOJI_RE.test(r.title) && !EMOJI_RE.test(r.body), `tips.wasm '${k}' contains symbol in EMOJI_RE range`);
    }
  }

  // 3. Verify lab_silicon.js wires data-lean-mod, data-lean-decl, dynamic dual-layer data-tip, and canvas opt-in tips
  const labSiSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab_silicon.js'), 'utf8');
  assert.ok(
    labSiSrc.includes('dataset.leanMod') &&
      labSiSrc.includes('dataset.leanDecl') &&
      labSiSrc.includes("'lab.silicon.die_canvas'") &&
      labSiSrc.includes("'lab.silicon.butterfly_canvas'") &&
      labSiSrc.includes("'lab.silicon.dff_scope'") &&
      labSiSrc.includes("'lab.silicon.energy_ladder'") &&
      labSiSrc.includes("'lab.silicon.infection_vectors'") &&
      labSiSrc.includes('data-tip-title') &&
      labSiSrc.includes('\\x1e'),
    'public/lab_silicon.js must wire canvas tips, Lean hover chips, and per-item dual-layer data-tip explainers'
  );

  // 4. Verify lean_tips.js resolves PhysProofSoC.Cmos0 & CmosMutants0 via proofByMod fallback
  const { formatLeanHoverTip } = await import('../public/lean_tips.js');
  const proofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  const mockCat = {
    rowByPath: new Map(),
    rowByShort: new Map(),
    rowByLeaf: new Map(),
    tagByDecl: new Map(),
    tagsByMod: new Map(),
    proofByDecl: new Map(),
    proofByMod: new Map(),
    osThmByName: new Map(),
    socByName: new Map(),
    socByMod: new Map(),
  };
  for (const p of proofsDoc.proofs || []) {
    if (p.key) mockCat.proofByDecl.set(p.key, p);
    if (p.decl) mockCat.proofByDecl.set(p.decl, p);
    if (p.module) {
      const arr = mockCat.proofByMod.get(p.module) || [];
      arr.push(p);
      mockCat.proofByMod.set(p.module, arr);
    }
  }
  const cmos0Tip = formatLeanHoverTip('PhysProofSoC.Cmos0', mockCat);
  assert.ok(cmos0Tip && cmos0Tip.body.includes('\x1e') && cmos0Tip.tag.includes('CIC'), 'lean_tips.js must resolve PhysProofSoC.Cmos0 richly');
  const mutTip = formatLeanHoverTip('PhysProofSoC.CmosMutants0', mockCat);
  assert.ok(mutTip && mutTip.body.includes('\x1e') && mutTip.tag.includes('CIC'), 'lean_tips.js must resolve PhysProofSoC.CmosMutants0 richly');
});
