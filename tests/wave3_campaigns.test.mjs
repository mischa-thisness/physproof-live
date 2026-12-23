import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const MAX_WASM_CLOSURE_BYTES = 64 * 1024 * 1024;

const WAVE3_CLOSURES = [
  {
    key: 'c4_cosmology_ldlt_e35',
    decl: 'PhysProof.Validation.RawData.CosmologyLDLCert.c4_cosmology_ldlt_e35_certificate',
    url: '/proof-c4_cosmology_ldlt_e35.ndjson.gz',
    gz_bytes: 37557,
    raw_bytes: 235860,
  },
  {
    key: 'c2_lvk_kerr_area_e35',
    decl: 'PhysProof.Validation.RawData.LvkKerrAreaCert.c2_lvk_kerr_area_e35_certificate',
    url: '/proof-c2_lvk_kerr_area_e35.ndjson.gz',
    gz_bytes: 28092,
    raw_bytes: 176829,
  },
];

test('Wave 3 Gate G3 Wasm Closures Manifest (C4 + C2 registered, 73 total proofs, chronicle synced)', () => {
  const proofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  assert.ok(Array.isArray(proofsDoc.proofs) && proofsDoc.proofs.length >= 73, `Expected >=73 proofs, got ${proofsDoc.proofs?.length}`);

  const byKey = new Map(proofsDoc.proofs.map((p) => [p.key, p]));
  for (const exp of WAVE3_CLOSURES) {
    const p = byKey.get(exp.key);
    assert.ok(p, `Missing Wave 3 closure ${exp.key} in public/data/proofs.json`);
    assert.equal(p.decl, exp.decl, `Decl mismatch for ${exp.key}`);
    assert.equal(p.url, exp.url, `URL mismatch for ${exp.key}`);
    assert.equal(p.gz_bytes, exp.gz_bytes, `gz_bytes mismatch for ${exp.key}`);
    assert.equal(p.raw_bytes, exp.raw_bytes, `raw_bytes mismatch for ${exp.key}`);
    assert.ok(p.raw_bytes < MAX_WASM_CLOSURE_BYTES, `${exp.key} raw_bytes must stay < 64 MiB Wasm cap`);
  }

  const ms = JSON.parse(fs.readFileSync(path.join(ROOT, 'chronicle', 'milestones.json'), 'utf8'));
  const chr = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'chronicle.json'), 'utf8'));
  const hist = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'history.json'), 'utf8'));
  assert.ok(ms.milestones[0].metrics.wasm_proofs >= 73);
  assert.ok(chr.head.metrics.wasm_proofs >= 73);
  assert.ok(hist.points[hist.points.length - 1].metrics.wasm_proofs >= 73);
});

test('Wave 3 Kernel-Certified B4 LDL^T Ray, B3 C2 Metrics, FP64 Fallback Disclosure & #lab/quest Key Lookup', async () => {
  const { computeBridgeMetrics } = await import('../public/lab_v2.js');

  // Exact CosmologyLDLCert rational LDL^T verification at 0, -0.02688, -0.036, -0.040, +0.036 mag
  const b4Zero = computeBridgeMetrics('B4', { deltaMzp: 0.0 });
  const b4Crit = computeBridgeMetrics('B4', { deltaMzp: -0.02688 });
  const b4Efst = computeBridgeMetrics('B4', { deltaMzp: -0.036 });
  const b4Neg04 = computeBridgeMetrics('B4', { deltaMzp: -0.04 });
  const b4Pos036 = computeBridgeMetrics('B4', { deltaMzp: 0.036 });

  assert.equal(b4Zero.ldltCertified, true);
  assert.equal(b4Zero.proofKey, 'c4_cosmology_ldlt_e35');
  assert.equal(b4Zero.criticalDeltaMzpStar, -0.02688);
  assert.ok(Math.abs(b4Zero.mahalanobisD2 - 18.82) <= 0.02, `Expected d^2(0)~18.82, got ${b4Zero.mahalanobisD2}`);
  assert.ok(Math.abs(b4Crit.mahalanobisD2 - 6.18) <= 0.05, `Expected d^2(-0.02688)~6.18, got ${b4Crit.mahalanobisD2}`);
  assert.ok(Math.abs(b4Efst.mahalanobisD2 - 3.64) <= 0.02, `Expected d^2(-0.036)~3.64, got ${b4Efst.mahalanobisD2}`);
  assert.ok(Math.abs(b4Neg04.mahalanobisD2 - 2.81) <= 0.02, `Expected d^2(-0.040)~2.81, got ${b4Neg04.mahalanobisD2}`);
  assert.ok(Math.abs(b4Pos036.mahalanobisD2 - 47.83) <= 0.05, `Expected d^2(+0.036)~47.83, got ${b4Pos036.mahalanobisD2}`);
  assert.equal(b4Zero.lcdmExcluded2Sig, true);
  assert.equal(b4Efst.lcdmExcluded2Sig, false);

  // B3 C2 live witness linkage: the measured figures come from the campaign file
  const campaigns = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-campaigns.json'), 'utf8')).campaigns;
  const run = campaigns.find((c) => c.id === 'C2').headline_metrics;
  const b3 = computeBridgeMetrics('B3', { alpha1: 1.10, spinChi: 0.68, run });
  assert.equal(b3.proofKey, 'c2_lvk_kerr_area_e35');
  assert.ok(b3.c2LiveSummary.includes('+15.473 ms') && b3.c2LiveSummary.includes('0.652104'));
  assert.ok(b3.leanModules.includes('PhysProof.Validation.RawData.LvkKerrAreaCert'));
  assert.ok(b3.leanModules.includes('PhysProof.Foundations.Holography.KerrAreaSpinBridge'));

  // Source invariants: FP64 fallback disclosure in lab_v2.js, proofsByKey lazy fetch in lab_quest.js, palette 73
  const v2Js = fs.readFileSync(path.join(ROOT, 'public', 'lab_v2.js'), 'utf8');
  const questJs = fs.readFileSync(path.join(ROOT, 'public', 'lab_quest.js'), 'utf8');
  const palJs = fs.readFileSync(path.join(ROOT, 'public', 'palette.js'), 'utf8');
  assert.ok(v2Js.includes('c.fp64_hardware') && v2Js.includes('A100/H100 503 fallback'));
  assert.ok(questJs.includes('proofsByKey') && questJs.includes("fetch('/proofs.json')"));
  assert.ok(questJs.includes('item.etier !== undefined && item.etier !== null'), 'lab_quest.js must not fabricate etier=0 when item.etier is null');
  assert.ok(questJs.includes('btn btn-xs btn-verify\', `VERIFY ${ek} (nanoda_lib)`'), 'Secondary proof_keys in #lab/quest must render crisp 1-click verify buttons');
  assert.ok(palJs.includes('COUNTS.proofs_total') && palJs.includes('Proofs in Browser (nanoda_lib)'));
});
