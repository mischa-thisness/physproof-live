import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');

test('Wave 1 Shard Budgets & Epistemic Anti-Theater Integrity (lab-v2, lab-omnibus, lab-campaigns)', () => {
  const v2Raw = fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-v2.json'));
  const omnRaw = fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-omnibus.json'));
  const campRaw = fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-campaigns.json'));

  const v2Gz = zlib.gzipSync(v2Raw, { level: 9 }).length;
  const omnGz = zlib.gzipSync(omnRaw, { level: 9 }).length;
  const campGz = zlib.gzipSync(campRaw, { level: 9 }).length;

  assert.ok(v2Gz <= 36 * 1024, `lab-v2.json gz ${v2Gz} B exceeded 36 KiB budget`);
  assert.ok(omnGz <= 65 * 1024, `lab-omnibus.json gz ${omnGz} B exceeded 65 KiB budget`);
  assert.ok(campGz <= 25 * 1024, `lab-campaigns.json gz ${campGz} B exceeded 25 KiB budget`);

  const v2 = JSON.parse(v2Raw.toString('utf8'));
  const omn = JSON.parse(omnRaw.toString('utf8'));
  const camp = JSON.parse(campRaw.toString('utf8'));

  assert.equal(v2.schema, 'ppl-lab-v2');
  assert.equal(omn.schema, 'ppl-lab-omnibus-v1');
  assert.equal(camp.schema, 'ppl-lab-campaigns-v1');
  for (const [name, raw] of [['lab_omnibus', omnRaw], ['lab_campaigns', campRaw]]) {
    const { raw_bytes, sha256 } = v2.shards[name];
    assert.deepEqual({ raw_bytes, sha256 }, { raw_bytes: raw.length, sha256: createHash('sha256').update(raw).digest('hex') }, `lab-v2.json describes an older ${name}`);
  }
  assert.equal(v2.provenance.cold_boot_delta_bytes, 0);
  assert.equal(v2.provenance.pplg_v3_abi_drift_bytes, 0);
  assert.equal(v2.provenance.zero_bundled_raw_data, true);
  assert.equal(v2.lenses.length, 5);

  // Omnibus counts & zero GlobalFitQuarantined invariant
  assert.equal(omn.predictions.length, omn.counts.predictions);
  assert.equal(omn.refutations.length, omn.counts.refutations);
  assert.equal(omn.bands.length, omn.counts.bands);
  assert.equal(omn.raw_discharges.length, omn.counts.raw_discharges);
  // The same registry as in the Lean build, name by name: an entry that leaves Lean has to leave this page too.
  const { empiricalDump: lean, omnibus } = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'env-manifest.json'), 'utf8'));
  const names = (rows, key) => rows.map((row) => row[key].split('.').at(-1)).sort();
  assert.deepEqual(names(omn.predictions, 'id'), names(lean.predictions, 'experiment'));
  assert.deepEqual(names(omn.refutations, 'thm'), names(lean.refutations, 'refutedTheorem'));
  assert.equal(omn.bands.length, omnibus.bands);
  assert.equal(v2.omnibus_summary.predictions_count, omn.predictions.length);
  assert.equal(v2.omnibus_summary.refutations_count, omn.refutations.length);
  assert.equal(v2.omnibus_summary.bands_count, omn.bands.length);
  assert.ok(omn.raw_discharges.length >= 1, 'Expected >=1 raw E4 discharge');
  assert.equal(v2.physproof_sha, 'da3f649308d91ed54517cbc60d1e81264cd93993');
  assert.match(omn.physproof_sha, /^[0-9a-f]{40}$/);
  assert.equal(camp.physproof_sha, 'da3f649308d91ed54517cbc60d1e81264cd93993');

  for (const p of omn.predictions) {
    assert.ok(
      p.containment_mode === 'strict_subset' || p.containment_mode === 'interval_overlap',
      `Unexpected containment_mode on ${p.id}: ${p.containment_mode}`
    );
    assert.ok(
      p.padding_ratio === null || (typeof p.padding_ratio === 'number' && p.padding_ratio >= 0),
      `Invalid padding_ratio on ${p.id}: ${p.padding_ratio}`
    );
    assert.notEqual(
      p.prior_regime,
      'GlobalFitQuarantined',
      `Quarantined prior_regime leaked into validationRegistry: ${p.id}`
    );
  }
  for (const b of omn.bands) {
    assert.ok(
      b.containment_mode === 'strict_subset' || b.containment_mode === 'interval_overlap',
      `Unexpected band containment_mode on ${b.datum}`
    );
  }

  // Campaigns C1-C5 (with C3a/C3b split) 4-tuple & SPDX firewall honesty
  const campIds = camp.campaigns.map((c) => c.id);
  for (const expectedId of ['C1', 'C2', 'C3a', 'C3b', 'C4', 'C5']) {
    assert.ok(campIds.includes(expectedId), `Missing campaign ${expectedId} in lab-campaigns.json`);
  }
  assert.equal(camp.spdx_firewall.zero_non_cc0_in_physproof_and_r2, true);
  assert.ok(camp.lane_b_budget.per_run_cap_cu <= 15.0);
  assert.ok(camp.lane_b_budget.daily_cap_cu <= 25.0);
  assert.ok(camp.lane_b_budget.program_cap_cu <= 40.0);
  assert.ok(camp.lane_b_budget.reserve_floor_cu >= 3500.0);

  const proofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  const proofKeySet = new Set((proofsDoc.proofs || []).map((p) => p.key));

  for (const c of camp.campaigns) {
    assert.equal(c.causal_status, 'RetrospectiveCanonical', `${c.id} must be RetrospectiveCanonical`);
    assert.ok(typeof c.kernel_scope === 'string' && c.kernel_scope.length > 10, `${c.id} missing kernel_scope`);
    assert.ok(typeof c.off_kernel_scope === 'string' && c.off_kernel_scope.length > 3, `${c.id} missing off_kernel_scope`);
    assert.ok(typeof c.spdx_tier === 'string' && c.spdx_tier.length > 3, `${c.id} missing spdx_tier`);
    const targetTier = c.target_etier ?? c.etier;
    if (c.id === 'C1' || c.id === 'C3a') {
      assert.equal(targetTier, 5, `${c.id} counts its data outside the kernel, so target_etier must be 5`);
      assert.equal(c.status, 'VERIFIED', `${c.id} Wave 2 campaign must be VERIFIED`);
      assert.equal(c.achieved_etier, 5, `${c.id} counts its data outside the kernel, so achieved_etier must be 5`);
      assert.ok(typeof c.run_receipt === 'string' && c.run_receipt.includes('colab:exp-'), `${c.id} must carry Colab run_receipt`);
      assert.equal(c.attestation_receipt, null, `${c.id} must keep attestation_receipt null until Ed25519 sign`);
      assert.ok(Array.isArray(c.proof_keys) && c.proof_keys.length >= 2, `${c.id} must wire >=2 Wasm proof_keys`);
      for (const pk of c.proof_keys) assert.ok(proofKeySet.has(pk), `${c.id} proof_key ${pk} missing from proofs.json`);
    } else if (c.id === 'C5') {
      assert.equal(targetTier, 5, 'C5 target_etier must stay strictly 5');
      assert.equal(c.status, 'VERIFIED', 'C5 Wave 2 campaign must be VERIFIED');
      assert.equal(c.achieved_etier, 5, 'C5 achieved_etier must stay strictly 5');
      assert.ok(typeof c.run_receipt === 'string' && c.run_receipt.includes('colab:exp-'), 'C5 must carry Colab run_receipt');
      assert.equal(c.attestation_receipt, null, 'C5 must keep attestation_receipt null until Ed25519 sign');
      assert.ok(Array.isArray(c.proof_keys) && c.proof_keys.includes('c5_qpu_dual_sdp_e35'));
      assert.ok(proofKeySet.has('c5_qpu_dual_sdp_e35'));
    } else if (c.id === 'C3b') {
      assert.equal(targetTier, 5, 'C3b target_etier must stay strictly 5');
      assert.equal(c.status, 'gated_g1_human', 'C3b must stay gated_g1_human (0 Turnstile bypass)');
      assert.equal(c.achieved_etier, null, 'C3b must not claim achieved_etier while gated');
      assert.equal(c.run_receipt, null, 'C3b must have null run_receipt');
    } else if (c.id === 'C2' || c.id === 'C4') {
      assert.equal(targetTier, 5, `${c.id} off-kernel FP64 campaign target_etier must stay strictly 5`);
      assert.equal(c.status, 'VERIFIED', `${c.id} Wave 3 campaign must be VERIFIED`);
      assert.equal(c.achieved_etier, 5, `${c.id} Wave 3 achieved_etier must stay strictly 5`);
      assert.ok(typeof c.run_receipt === 'string' && c.run_receipt.includes('colab:exp-'), `${c.id} must carry Colab run_receipt`);
      assert.equal(c.attestation_receipt, null, `${c.id} must keep attestation_receipt null until Ed25519 sign`);
      assert.equal(c.fp64_hardware, 'x86_64_native_ieee754_float64', `${c.id} must honestly disclose native x86_64 IEEE-754 FP64`);
      assert.equal(c.gpu_fallback_reason, 'colab_a100_h100_http_503_service_unavailable', `${c.id} must disclose Colab A100/H100 503 fallback`);
      assert.ok(typeof c.proof_key === 'string' && proofKeySet.has(c.proof_key), `${c.id} proof_key missing from proofs.json`);
    } else {
      assert.equal(targetTier, 5, `${c.id} off-kernel GPU campaign target_etier must stay strictly 5`);
    }
  }
  assert.equal(camp.bridges.length, 4);
  assert.deepEqual(
    camp.bridges.map((b) => b.id),
    ['B1', 'B2', 'B3', 'B4']
  );
  for (const b of [...camp.bridges, ...v2.bridge_cards]) {
    assert.equal(b.etier, 3, `${b.id} formal published-summary bridge must be etier=3 (not etier=5)`);
    assert.equal(b.lean_status, 'merged', `${b.id} post-W1 bridge must record lean_status="merged"`);
    assert.ok(Array.isArray(b.theorems) && b.theorems.length >= 5, `${b.id} must list >=5 proved theorems`);
    assert.ok(Array.isArray(b.lean_modules) && b.lean_modules.length >= 1, `${b.id} must list primary Lean module`);
    assert.ok(!/9\s+mass\s+decades/i.test(b.title), `${b.id} title must use exact 8.02 mass / 16 curvature decades`);
  }
});

test('Wave 1 #lab v2 Pure Logic, Anti-Theater Badges, Bridge Evaluators (B1-B4) & Omnibus Filter', async () => {
  const mod = await import('../public/lab_v2.js');
  const {
    V2_LENSES,
    etierV2Meta,
    campaignTierMeta,
    bridgeTierMeta,
    spdxTierMeta,
    classifyPaddingBand,
    filterOmnibusRows,
    computeBridgeMetrics,
  } = mod;

  assert.deepEqual(
    V2_LENSES.map((l) => l.id),
    ['campaigns', 'bridges', 'omnibus', 'micro_labs', 'telemetry']
  );

  // Epistemic tier & anti-theater planned/pending honesty (#90 GW1)
  assert.ok(etierV2Meta(4).label.includes('E4') && etierV2Meta(4).label.includes('COUNTS IN KERNEL'));
  assert.ok(etierV2Meta(5).label.includes('E3.5') && etierV2Meta(5).label.includes('OFF-KERNEL'));
  assert.ok(etierV2Meta(3).label.includes('E3'));
  const unrunC1 = campaignTierMeta({ id: 'C1', wave: 'W2', etier: 4, status: 'planned_w2' });
  assert.equal(unrunC1.achieved, false);
  assert.ok(unrunC1.label.includes('TARGET etier=4') && unrunC1.label.includes('PLANNED W2'));
  const achievedC1 = campaignTierMeta({ id: 'C1', wave: 'W2', etier: 4, status: 'VERIFIED', attestation_receipt: 'ed25519:abc' });
  assert.equal(achievedC1.achieved, true);
  assert.ok(achievedC1.label.includes('E4 · COUNTS IN KERNEL'));
  const pendingB1 = bridgeTierMeta({ id: 'B1', wave: 'W1', etier: 3, lean_status: 'pending' });
  assert.equal(pendingB1.merged, false);
  assert.ok(pendingB1.label.includes('LEAN PENDING') && pendingB1.label.includes('ILLUSTRATIVE UI PREVIEW'));
  const mergedB1 = bridgeTierMeta({ id: 'B1', wave: 'W1', etier: 3, lean_status: 'merged', theorems: ['alpha_four_way_bridge'] });
  assert.equal(mergedB1.merged, true);
  assert.ok(mergedB1.label.includes('etier=3'));
  for (const tier of ['CC0_PUBLIC_DOMAIN', 'PERMISSIVE_RUNTIME', 'CC_BY_4_RUNTIME_ONLY', 'SPDX_NULL_EPHEMERAL_TMP_ONLY']) {
    assert.ok(spdxTierMeta(tier).label.startsWith('G0-SPDX:'));
  }

  // Padding bands & Omnibus filtering on real extracted 258-entry corpus
  assert.equal(classifyPaddingBand(null).band, 'na');
  assert.equal(classifyPaddingBand(1.5).band, 'tight');
  assert.equal(classifyPaddingBand(6.25).band, 'moderate');
  assert.equal(classifyPaddingBand(42.0).band, 'padded');
  assert.equal(classifyPaddingBand(250.0).band, 'wide');

  const omn = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-omnibus.json'), 'utf8'));
  const gt10 = filterOmnibusRows(omn.predictions, { paddingBand: 'gt10' });
  assert.equal(gt10.length, omn.counts.padded_gt_10x, 'gt10 filter must match padded_gt_10x count exactly');
  const condOnly = filterOmnibusRows(omn.predictions, { priorRegime: 'ConditionalBranch' });
  // Eight since the repeated entry for the energy of GW150914 left the registry.
  assert.equal(condOnly.length, 8, 'ConditionalBranch predictions');
  const strictOnly = filterOmnibusRows(omn.predictions, { containmentMode: 'strict_subset' });
  assert.equal(strictOnly.length, omn.predictions.length);

  // Bridge B1: alpha 4-way dual 5-loop QED (Volkov24 ...1593) & 5.49 sigma Rb-Cs split
  const b1Akn = computeBridgeMetrics('B1', { branch: 'akn' });
  const b1Vol = computeBridgeMetrics('B1', { branch: 'volkov' });
  assert.equal(b1Akn.sigmaRbCs, 5.49);
  assert.ok(b1Akn.sigmaAknVolkov >= 0.40 && b1Akn.sigmaAknVolkov <= 0.48);
  assert.equal(b1Vol.points.find((p) => p.id === 'ae_volkov').val, 137.0359991593);
  assert.notEqual(b1Akn.sigmaAeRb, b1Vol.sigmaAeRb, 'Switching AKN19/24 vs Volkov24 must update a_e vs Rb pull');
  assert.ok(b1Akn.negativeControl.startsWith('PLANNED negative control'));

  // Bridge B2: Delta_R^V-cancelling neutron-to-0+ ratio (f_n(1+delta_R')=1.71386, exact ln(2))
  const b2 = computeBridgeMetrics('B2');
  assert.ok(b2.sigmaBottleBeam >= 4.4 && b2.sigmaBottleBeam <= 5.1, `Expected 4.4-5.1 sigma bottle/beam tension, got ${b2.sigmaBottleBeam}`);
  assert.ok(b2.ratioBottle > 0.999 && b2.ratioBottle < 1.003, `Bottle Delta_R^V-free ratio should be ~1.0008, got ${b2.ratioBottle}`);
  assert.ok(b2.ratioBeam < b2.ratioBottle, 'Beam tau_n=887.7 s must pull ratio below bottle 877.75 s');
  assert.ok(b2.deficitBeam > b2.deficitBottle, 'Beam tau_n must produce larger CKM first-row deficit');
  assert.ok(b2.negativeControl.startsWith('PLANNED negative control'));

  // Bridge B3: exact 8.02 mass / 16.0 curvature decades & GRMHD alpha_1 in [1.06, 1.15]
  const b3In = computeBridgeMetrics('B3', { alpha1: 1.10, spinChi: 0.68 });
  const b3Out = computeBridgeMetrics('B3', { alpha1: 1.02, spinChi: 0.68 });
  assert.equal(b3In.inGrmhdBand, true);
  assert.equal(b3Out.inGrmhdBand, false);
  assert.equal(b3In.massDecades, 8.02);
  assert.equal(b3In.curvatureDecades, 16);
  assert.ok(b3In.leanModules.includes('PhysProof.Foundations.Holography.AreaTheoremGW250114'));
  assert.ok(!b3In.leanModules.includes('PhysProof.Validation.CosmologyGravity.AreaTheoremGW250114'));

  // Bridge B4: Wave 3 C4 kernel-certified rational LDL^T witness & exact 4.29 sigma H_0
  const b4Zero = computeBridgeMetrics('B4', { deltaMzp: 0.0 });
  const b4Shift = computeBridgeMetrics('B4', { deltaMzp: -0.036 });
  const b4WrongSign = computeBridgeMetrics('B4', { deltaMzp: 0.036 });
  assert.equal(b4Zero.illustrative, false);
  assert.equal(b4Zero.ldltCertified, true);
  assert.equal(b4Zero.sigmaH0, 4.29);
  assert.ok(b4Zero.placeholderNote.includes('C4 KERNEL-CERTIFIED LDL^T') && b4Zero.placeholderNote.includes('3629/330000'));
  assert.ok(b4Zero.efstathiouOffset.includes('7.4 -> 2.5') && !b4Zero.efstathiouOffset.includes('12.5->2.5'));
  assert.ok(b4Zero.leanModules.includes('PhysProof.Validation.RawData.CosmologyLDLCert'));
  assert.ok(!b4Zero.leanModules.includes('PhysProof.Validation.CosmologyGravity.DistanceDualityTest'));
  assert.equal(b4Zero.lcdmExcluded2Sig, true, 'At Delta M_zp=0, C4 DESY5 v1.2 center is outside 95% LambdaCDM (d^2=18.82)');
  assert.equal(b4Shift.lcdmExcluded2Sig, false, 'At Efstathiou -0.036 mag, C4 LDL^T center collapses inside 95% LambdaCDM (d^2=3.64)');
  assert.ok(b4Zero.mahalanobisD2 > 18.8 && b4Zero.mahalanobisD2 < 18.9);
  assert.ok(b4Shift.mahalanobisD2 > 3.6 && b4Shift.mahalanobisD2 < 3.7);
  assert.ok(b4WrongSign.mahalanobisD2 > 47.0, 'Wrong-sign +0.036 mag mutant must worsen d^2 > 47');
});

test('Wave 1 Strict CSP, +0 B Cold Boot, Labs 1-8 Coexistence & tips.wasm Rollover Parity', async () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const labSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab.js'), 'utf8');
  const v2Js = fs.readFileSync(path.join(ROOT, 'public', 'lab_v2.js'), 'utf8');
  const v2Css = fs.readFileSync(path.join(ROOT, 'public', 'lab_v2.css'), 'utf8');
  const palSrc = fs.readFileSync(path.join(ROOT, 'public', 'palette.js'), 'utf8');

  // +0 B cold boot & lazy import invariants (matches Gate 0 135 KB app.js hard cap)
  assert.ok(!appSrc.includes('lab_v2'), 'app.js must NOT eager-import lab_v2.js (+0 B cold boot on /)');
  assert.ok(appSrc.length <= 135_000, `app.js ${appSrc.length} B exceeded 135 KB Gate 0 cold-boot cap`);
  assert.ok(labSrc.includes('lab-tab-v2') && labSrc.includes('./lab_v2.js'), 'lab.js must lazy-import ./lab_v2.js');

  // Full Labs 1-8 coexistence (#lab/pi, #lab/quest, #lab/zeta, #lab/v2 all preserved)
  for (const id of [
    'lab-tab-bell', 'lab-tab-landauer', 'lab-tab-crypto', 'lab-tab-spectral',
    'lab-tab-pi', 'lab-tab-quest', 'lab-tab-zeta', 'lab-tab-v2',
  ]) {
    assert.ok(labSrc.includes(id), `lab.js missing tab ${id}`);
  }
  assert.ok(palSrc.includes('#lab/v2') && palSrc.includes('#lab/bridges') && palSrc.includes('#lab/omnibus'));
  assert.ok(palSrc.includes('#lab/pi') && palSrc.includes('#lab/quest') && palSrc.includes('#lab/zeta'));

  // Strict CSP on lab_v2.js and OLED #000000 on lab_v2.css
  const v2Code = v2Js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/innerHTML\s*=/.test(v2Js), 'lab_v2.js must never use innerHTML');
  assert.ok(!/\.style\.|setAttribute\(\s*['"]style['"]|style\s*=/.test(v2Code), 'lab_v2.js must contain zero inline styles');
  assert.ok(!v2Js.includes('⚡'), 'lab_v2.js must contain zero ⚡ emoji');
  assert.ok(v2Js.includes('dataset.leanMod'), 'lab_v2.js must wire data-lean-mod hover chips');
  assert.ok(v2Css.includes('#000000'), 'lab_v2.css must preserve OLED #000000 surface');

  // Verify /lab-omnibus.json is strictly lazy-loaded inside Lens 3, not on initial mount
  const initSlice = v2Js.slice(v2Js.indexOf('export async function mountLabV2Panel'), v2Js.indexOf('function mountLens1'));
  assert.ok(!initSlice.includes('await ensureOmnibusDoc('), 'mountLabV2Panel must NOT eager-fetch /lab-omnibus.json before Lens 3 opens');
  const omnibusCalls = v2Js.match(/(?<!function\s)ensureOmnibusDoc\(/g) || [];
  assert.equal(omnibusCalls.length, 1, 'ensureOmnibusDoc() must only be called inside Lens 3 (mountLens3)');

  // Exhaustive tips.wasm dual-layer rollover parity for Lab 8 (#lab/v2)
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  assert.ok(tipsBytes.length <= 640_000, `tips.wasm ${tipsBytes.length} B exceeded 640 KB lazy cap (+0 B cold boot)`);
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
      body: dec.decode(mem.subarray(e.res_body_ptr(), e.res_body_ptr() + e.res_body_len())),
    };
  };

  const tabTip = resolve(1, 'lab-tab-v2');
  assert.ok(tabTip && tabTip.title.length >= 6 && tabTip.body.includes('\x1e'), 'Missing dual-layer KIND_ID tip for #lab-tab-v2');

  const keys = new Set();
  for (const m of v2Js.matchAll(/'(lab\.[a-z0-9_.]+)'/g)) {
    keys.add(m[1]);
  }
  assert.ok(keys.size >= 16, `Expected >=16 rollover tip keys in lab_v2.js, found ${keys.size}`);
  for (const k of keys) {
    const r = resolve(3, k);
    assert.ok(
      r && r.title.length >= 6 && r.body.length >= 120 && r.body.includes('\x1e') && r.body.split('\x1e')[1].trim().length >= 50,
      `Unresolved or thin dual-layer KIND_KEY tip for '${k}'`
    );
  }
});
