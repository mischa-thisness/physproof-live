import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const MAX_WASM_CLOSURE_BYTES = 64 * 1024 * 1024;

const WAVE2_CLOSURES = [
  {
    key: 'nist_19_45_e4',
    decl: 'PhysProof.Validation.RawData.NistBell2015Cert.nist_19_45_certificate',
    url: '/proof-nist_19_45_e4.ndjson.gz',
    gz_bytes: 398750,
    raw_bytes: 2514495,
  },
  {
    key: 'nist_17_04_e4',
    decl: 'PhysProof.Validation.RawData.NistBell2015Cert.nist_17_04_completeblind_certificate',
    url: '/proof-nist_17_04_e4.ndjson.gz',
    gz_bytes: 396865,
    raw_bytes: 2504062,
  },
  {
    key: 'nist_neg_lhv_100m',
    decl: 'PhysProof.Validation.RawData.NistBell2015Cert.nist_negControl_lhv_biased_100M_certificate',
    url: '/proof-nist_neg_lhv_100m.ndjson.gz',
    gz_bytes: 89154,
    raw_bytes: 553940,
  },
  {
    key: 'c5_qpu_dual_sdp_e35',
    decl: 'PhysProof.Validation.RawData.QpuShotCert.c5_qpu_dual_sdp_e35_certificate',
    url: '/proof-c5_qpu_dual_sdp_e35.ndjson.gz',
    gz_bytes: 215926,
    raw_bytes: 1361028,
  },
  {
    key: 'c3a_cms_bg_free_e4',
    decl: 'PhysProof.Validation.RawData.CmsDimuonBMinusLCert.c3a_cms_dimuon_bg_free_certificate',
    url: '/proof-c3a_cms_bg_free_e4.ndjson.gz',
    gz_bytes: 67935,
    raw_bytes: 428802,
  },
  {
    key: 'c3a_cms_drell_yan_e35',
    decl: 'PhysProof.Validation.RawData.CmsDimuonBMinusLCert.c3a_cms_dimuon_drell_yan_e35_certificate',
    url: '/proof-c3a_cms_drell_yan_e35.ndjson.gz',
    gz_bytes: 75042,
    raw_bytes: 471730,
  },
];

test('Wave 2 Closures Manifest (6 closures registered below 64 MiB raw, combined NIST closure not registered, every proof below 20 MiB gz)', () => {
  const proofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  assert.ok(Array.isArray(proofsDoc.proofs) && proofsDoc.proofs.length >= 71, `Expected >=71 proofs, got ${proofsDoc.proofs?.length}`);

  const byKey = new Map(proofsDoc.proofs.map((p) => [p.key, p]));
  for (const exp of WAVE2_CLOSURES) {
    const p = byKey.get(exp.key);
    assert.ok(p, `Missing Wave 2 closure ${exp.key} in public/data/proofs.json`);
    assert.equal(p.decl, exp.decl, `Decl mismatch for ${exp.key}`);
    assert.equal(p.url, exp.url, `URL mismatch for ${exp.key}`);
    assert.equal(p.gz_bytes, exp.gz_bytes, `gz_bytes mismatch for ${exp.key}`);
    assert.equal(p.raw_bytes, exp.raw_bytes, `raw_bytes mismatch for ${exp.key}`);
    assert.ok(p.raw_bytes < MAX_WASM_CLOSURE_BYTES, `${exp.key} raw_bytes must stay < 64 MiB`);
  }

  // The combined NIST closure stays out; its parts are registered above. The 64 MiB limit is only for these six Wave 2
  // closures, other registered proofs are larger. What holds for every proof is the limit on the compressed file.
  for (const p of proofsDoc.proofs) {
    assert.ok(!/nist_combined/i.test(String(p.key || '')) && !/nist_combined/i.test(String(p.decl || '')),
      `The nist_combined closure must NOT be registered in proofs.json: ${p.key}`);
    assert.ok(Number(p.gz_bytes || 0) <= 20 * 1024 * 1024, `Proof ${p.key} exceeds 20 MiB browser gz cap`);
  }
});

test('Wave 2 Anti-Theater Campaign State Machine (achieved, gated and planned records; released campaigns are off-kernel)', async () => {
  const { campaignTierMeta } = await import('../public/lab_v2.js');

  // Released campaigns: C3b waits for a person, the others are verified at etier=5, which does not count in the kernel
  const { campaigns } = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-campaigns.json'), 'utf8'));
  assert.deepEqual(campaigns.map((c) => c.id).sort(), ['C1', 'C2', 'C3a', 'C3b', 'C4', 'C5']);
  for (const c of campaigns) {
    const meta = campaignTierMeta(c);
    assert.equal(meta.achieved, c.id !== 'C3b', c.id);
    assert.equal(meta.gated, c.id === 'C3b', c.id);
    if (meta.achieved) assert.ok(meta.label.includes('E3.5') && meta.label.includes('OFF-KERNEL'), `${c.id}: ${meta.label}`);
  }

  // Made-up records for each state, not the released campaigns
  const e4 = campaignTierMeta({ id: 'made_up_e4', wave: 'W2', etier: 4, achieved_etier: 4, status: 'VERIFIED', run_receipt: 'sha256:abc123' });
  assert.equal(e4.achieved, true);
  assert.equal(e4.gated, false);
  assert.ok(e4.label.includes('E4') && e4.label.includes('COUNTS IN KERNEL'));

  const e35 = campaignTierMeta({ id: 'made_up_e35', wave: 'W2', etier: 5, achieved_etier: 5, status: 'VERIFIED', run_receipt: 'sha256:def456' });
  assert.equal(e35.achieved, true);
  assert.equal(e35.gated, false);
  assert.ok(e35.label.includes('E3.5') && e35.label.includes('OFF-KERNEL'));

  // Gated by a person (0 Turnstile bypass)
  const gated = campaignTierMeta({ id: 'made_up_gated', wave: 'W2', etier: 5, achieved_etier: null, status: 'gated_g1_human', run_receipt: null });
  assert.equal(gated.achieved, false);
  assert.equal(gated.gated, true);
  assert.ok(gated.label.includes('G1-HUMAN GATED') && gated.label.includes('0 Turnstile bypass'));
  assert.ok(gated.cardCls.includes('is-gated'));

  // Planned
  const planned = campaignTierMeta({ id: 'made_up_planned', wave: 'W3', etier: 5, achieved_etier: null, status: 'planned_w3', run_receipt: null });
  assert.equal(planned.achieved, false);
  assert.equal(planned.gated, false);
  assert.ok(planned.label.includes('TARGET etier=5') && planned.label.includes('PLANNED W3'));

  // Anti-theater negative controls: VERIFIED without receipt must NEVER render as achieved
  const fakeNoReceipt = campaignTierMeta({ id: 'made_up_no_receipt', wave: 'W2', etier: 4, achieved_etier: 4, status: 'VERIFIED', run_receipt: null, attestation_receipt: null });
  assert.equal(fakeNoReceipt.achieved, false, 'Campaign without receipt must NEVER claim achieved tier');

  const fakeUnverifiedWithReceipt = campaignTierMeta({ id: 'made_up_unverified', wave: 'W3', etier: 5, achieved_etier: null, status: 'planned_w3', run_receipt: 'sha256:tmp' });
  assert.equal(fakeUnverifiedWithReceipt.achieved, false, 'Planned campaign with null achieved_etier must NEVER claim achieved tier');
});

test('Wave 2 Multi-Closure UI Wiring, Receipt Honesty & DataCite DOI Fallback', () => {
  const v2Js = fs.readFileSync(path.join(ROOT, 'public', 'lab_v2.js'), 'utf8');
  const questJs = fs.readFileSync(path.join(ROOT, 'public', 'lab_quest.js'), 'utf8');
  const palJs = fs.readFileSync(path.join(ROOT, 'public', 'palette.js'), 'utf8');
  const vdPy = fs.readFileSync(path.join(ROOT, 'scripts', 'verify_dossiers.py'), 'utf8');

  // Honest receipt separation in lab_v2.js (Colab run receipt vs cryptographic Ed25519 attestation)
  assert.ok(v2Js.includes('Colab run receipt'), 'lab_v2.js must label non-Ed25519 run_receipt honestly');
  assert.ok(v2Js.includes('Ed25519 attested'), 'lab_v2.js must distinguish Ed25519 attestation_receipt');
  assert.ok(v2Js.includes('proof_keys') && v2Js.includes('wasm_proofs'), 'lab_v2.js must support multi-closure proof_keys/wasm_proofs');
  assert.ok(v2Js.includes('dataset.proofKey') && v2Js.includes('dataset.campaignId'), 'lab_v2.js must annotate campaign & proof-key hooks');

  // lab_quest.js auto-resolution via /proofs.json, compact Wave 2 detail/title support, anti-fabrication guards & strict CSP
  assert.ok(questJs.includes('extractCardProofKeys') && questJs.includes('resolveCardClosure') && questJs.includes('loadProofs()'), 'lab_quest.js must resolve closures by proof key or theorem');
  assert.ok(questJs.includes('item.plain_english || item.detail'), 'lab_quest.js must render compact detail fields on append-only Wave 2 cards');
  assert.ok(questJs.includes('w.name || w.title || w.id'), 'lab_quest.js must render wave title fallback cleanly');
  assert.ok(questJs.includes('hasTupleMeta'), 'lab_quest.js must never fabricate default etier=0 badges when card omits etier');
  assert.ok(questJs.includes('proof_keys'), 'lab_quest.js must render extra proof_keys buttons');
  const qCode = questJs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/innerHTML\s*=/.test(questJs), 'lab_quest.js must never use innerHTML');
  assert.ok(!/\.style\.|setAttribute\(\s*['"]style['"]|style\s*=/.test(qCode), 'lab_quest.js must contain zero inline styles');

  // Palette reads live proof count from single-source COUNTS & verify_dossiers.py supports DataCite DOI fallback
  assert.ok(palJs.includes('COUNTS.proofs_total') && palJs.includes('Proofs in Browser (nanoda_lib)'));
  assert.ok(vdPy.includes('def _fetch_datacite_doi') && vdPy.includes('api.datacite.org/dois/'));
});
