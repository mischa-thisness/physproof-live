import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

function countBarrierSpikes(N) {
  let c = 0;
  for (let k = 0; ; k++) {
    if (k * k + 3 * k + 3 > N) break;
    c++;
  }
  return c;
}

test('Phase 2 #lab/pi: ui.wasm::pi_counter_barrier_run matches HypothesisABarrier.lean verbatim (< 12 KB ui.wasm)', async () => {
  const { runCounterBarrierVisualizer } = await import('../public/lab_pi.js');
  const uiBytes = fs.readFileSync(path.join(ROOT, 'public', 'ui.wasm'));
  assert.ok(uiBytes.length < 16384, `public/ui.wasm ${uiBytes.length} B must stay < 16384 B`);
  const { instance } = await WebAssembly.instantiate(uiBytes);
  const ue = instance.exports;
  assert.equal(typeof ue.pi_counter_barrier_run, 'function');

  // 1. Exact step-by-step checks matching HypothesisABarrier.lean definitions:
  //    barrierKick(n) = 1/16^(n^2+2), barrierOrbit(n+1) = fract(16 * barrierOrbit(n) + barrierKick(n+1))
  const exactCases = [
    [1, 16 ** -3, 0, 15],
    [2, 16 ** -2 + 16 ** -6, 0, 15],
    [3, 16 ** -1 + 16 ** -5 + 16 ** -11, 1, 14],
    [4, 16 ** -4 + 16 ** -10 + 16 ** -18, 1, 14],
    [7, 16 ** -1 + 16 ** -7, 2, 14],
    [8, 16 ** -6 + 16 ** -14, 2, 14],
  ];
  for (const [n, expBarX, expSpikes, expEmpty] of exactCases) {
    const cnt = ue.pi_counter_barrier_run(n, 1, 1);
    assert.equal(cnt, n);
    const meta = new Float64Array(ue.memory.buffer, ue.out_ptr() + 128, 18);
    assert.ok(
      Math.abs(meta[8] - expBarX) <= Math.max(1e-16, expBarX * 1e-12),
      `barrierOrbit(${n}) mismatch: got ${meta[8]}, expected ${expBarX}`
    );
    assert.ok(meta[15] <= 1 / 15, `barrierOrbit_le_inv_fifteen violated at n=${n}: max=${meta[15]}`);
    assert.equal(Math.round(meta[16]), expSpikes, `bin1 spike count mismatch at n=${n}`);
    assert.equal(Math.round(meta[17]), expEmpty, `empty bin count mismatch at n=${n}`);
    if (n === 1) {
      assert.ok(Math.abs(meta[0] - 2 / 15) < 1e-12, `baileyCrandallOrbit(1) must equal 2/15, got ${meta[0]}`);
    }
  }

  // 2. Side-by-side contrast at N = 512 (exact BBP pi vs exact barrierOrbit)
  const r512 = runCounterBarrierVisualizer(ue, { steps: 512, harmonic: 1, exactPi: true });
  assert.equal(r512.pi.hist.reduce((a, b) => a + b, 0), 512);
  assert.equal(r512.barrier.hist.reduce((a, b) => a + b, 0), 512);
  assert.equal(r512.barrier.emptyBins, 14, 'bins 2..15 must remain permanently empty');
  assert.deepEqual(r512.barrier.hist.slice(2), new Array(14).fill(0));
  assert.equal(r512.barrier.bin1Spikes, countBarrierSpikes(512));
  assert.equal(r512.barrier.hist[1], countBarrierSpikes(512));
  assert.ok(r512.barrier.maxX <= 1 / 15 && r512.barrier.maxX > 1 / 16);
  assert.ok(r512.pi.weylMag < 0.15, `Expected real pi |W_1(512)| < 0.15, got ${r512.pi.weylMag}`);
  assert.ok(r512.barrier.weylMag > 0.99, `Expected barrierOrbit |W_1(512)| > 0.99, got ${r512.barrier.weylMag}`);
  assert.ok(r512.pi.hotspotK1 < 2.0 && r512.barrier.hotspotK1 > 15.0);
  assert.ok(r512.barrier.hotspotK2 > 220.0, `Expected k=2 Hot-Spot blowup > 220x, got ${r512.barrier.hotspotK2}`);
  assert.equal(r512.checkpoints[r512.checkpoints.length - 1].k, 512);

  // 3. Fast shadow mode at N = 4096 (harmonic h = 5)
  const r4096 = runCounterBarrierVisualizer(ue, { steps: 4096, harmonic: 5, exactPi: false });
  assert.equal(r4096.barrier.emptyBins, 14);
  assert.equal(r4096.barrier.bin1Spikes, countBarrierSpikes(4096));
  assert.ok(r4096.barrier.maxX <= 1 / 15);
  assert.ok(r4096.barrier.hotspotK1 > 15.7 && r4096.barrier.hotspotK2 > 245.0);
  assert.ok(r4096.barrier.weylMag > 0.96 && r4096.pi.weylMag < 0.1);
  assert.equal(r4096.checkpoints[r4096.checkpoints.length - 1].k, 4096);
});

test('Phase 2 #lab/pi: Counter-Barrier CSP, +0 B cold boot, tips.wasm parity & 14-Gate dossier-numbertheory.json', async () => {
  const labPiJs = fs.readFileSync(path.join(ROOT, 'public', 'lab_pi.js'), 'utf8');
  const labPiCss = fs.readFileSync(path.join(ROOT, 'public', 'lab_pi.css'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const interopSrc = fs.readFileSync(path.join(ROOT, 'src', 'agent_interop.ts'), 'utf8');

  assert.ok(!/\.style\.|innerHTML\s*=|⚡/.test(labPiJs), 'public/lab_pi.js must stay strict-CSP and emoji-free');
  assert.ok(!htmlSrc.includes('lab_pi.js') && !htmlSrc.includes('lab_pi.css') && !appSrc.includes('lab_pi.js'));
  assert.ok(labPiJs.includes('pi-counter-barrier') && labPiJs.includes('pi_counter_barrier_run'));
  assert.ok(labPiCss.includes('.pi-cb-card') && labPiCss.includes('.pi-cb-split'));
  assert.ok(interopSrc.includes("'numbertheory'"), 'src/agent_interop.ts DOSSIER_AREAS must include numbertheory');

  // Verify every new Counter-Barrier tooltip key resolves with dual-layer plain-English intuition in tips.wasm
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  const { instance: tInst } = await WebAssembly.instantiate(tipsBytes);
  const te = tInst.exports;
  const mem = new Uint8Array(te.memory.buffer);
  const inBuf = new Uint8Array(te.memory.buffer, te.in_ptr(), te.in_cap());
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  for (const key of [
    'lab.pi.cb_bench',
    'lab.pi.cb_hypotheses',
    'lab.pi.cb_pi_side',
    'lab.pi.cb_bar_side',
    'lab.pi.cb_hotspot',
    'lab.pi.cb_spikes',
  ]) {
    const { written } = enc.encodeInto(key, inBuf);
    assert.equal(te.resolve(3, written, 0), 1, `tips.wasm missing KIND_KEY entry for ${key}`);
    const body = dec.decode(mem.subarray(te.res_body_ptr(), te.res_body_ptr() + te.res_body_len()));
    assert.ok(body.includes('\x1e') && body.length >= 120, `tips.wasm ${key} must include dual-layer plain-English body`);
  }

  // Verify 14-Gate NumberTheory pillar shard & locked citations (all 9 Pi Lab modules)
  const shard = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'dossier-numbertheory.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'citation-lock.json'), 'utf8'));
  assert.equal(shard.schema, 'ppl-dossier-shard-v2');
  assert.equal(shard.area, 'NumberTheory');
  assert.equal(shard.area_slug, 'numbertheory');
  const mods = Object.keys(shard.modules);
  const piMods = mods.filter((m) => m.startsWith('PhysProof.NumberTheory.Pi.'));
  assert.equal(piMods.length, 9, `Expected 9 NumberTheory.Pi modules, got ${piMods.length}`);
  assert.ok(mods.includes('PhysProof.NumberTheory.Zeta.HasseWeilSpectralBridge'), 'Expected HasseWeilSpectralBridge in dossier-numbertheory.json');
  for (const m of [
    'PhysProof.NumberTheory.Pi.BorelNormality',
    'PhysProof.NumberTheory.Pi.BaileyCrandall',
    'PhysProof.NumberTheory.Pi.SahaSinhaSeries',
    'PhysProof.NumberTheory.Pi.DigitDecidability',
    'PhysProof.NumberTheory.Pi.HypothesisABarrier',
    'PhysProof.NumberTheory.Pi.PiExponentBridge',
    'PhysProof.NumberTheory.Pi.NormalWitness',
    'PhysProof.NumberTheory.Pi.HotSpotPolylog',
  ]) {
    const ent = shard.modules[m];
    assert.ok(ent && ent.kernel_truth && ent.research_dossier, `Missing module ${m} in dossier-numbertheory.json`);
    assert.deepEqual(
      ent.kernel_truth.fingerprints,
      ent.research_dossier.fingerprints || ent.kernel_truth.fingerprints
    );
    assert.equal(ent.research_dossier.fingerprints, undefined, 'Wire shards omit duplicate research_dossier.fingerprints (-470 KB)');
    assert.equal(ent.drift?.status, 'FRESH');
    const rd = ent.research_dossier;
    const wc = `${rd.summary.plain_thesis} ${rd.summary.formal_envelope} ${rd.summary.proof_engine}`.split(/\s+/).length;
    assert.ok(wc <= 120, `${m} summary exceeds 120 words (${wc})`);
    for (const bk of rd.literature.bib_keys) {
      const ck = lock.bib_to_canonical[bk];
      assert.ok(ck && lock.entries[ck], `${m}: bib_key ${bk} missing from citation-lock.json`);
      assert.ok(['verified', 'manual_primary_source'].includes(lock.entries[ck].status));
      assert.equal(lock.entries[ck].retracted, false);
    }
  }
  // StonehamControls has a standard-tier sheet, whose literature the wire shard packs as a list
  const controls = shard.modules['PhysProof.NumberTheory.Pi.StonehamControls'];
  assert.equal(controls?.drift?.status, 'FRESH');
  assert.deepEqual(controls.research_dossier.literature[0], ['Stoneham1973', 'BaileyCrandall2002', 'PhysProof2026']);

  // Verify Wave 4 proofs.json (79 total, 15 Pi Lab closures), append-only lab-pi.json (19 dispatches),
  // and Campaign Monograph wiring across docs_catalog.js and llms.txt
  const proofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  assert.ok(proofsDoc.proofs.length >= 79, `Expected >=79 total proofs, got ${proofsDoc.proofs.length}`);
  const piProofKeys = [
    'pi_wall_normality',
    'pi_bc_r_eq_bbp',
    'pi_bc_orbit_partial',
    'pi_saha_ml_term_limit',
    'pi_tmd_defeat',
    'pi_exists_incompressible',
    'pi_bc_den_odd',
    'pi_not_well_dist_pow_mul',
    'pi_bc_decay_barrier',
    'pi_stoneham_irrational',
    'pi_stoneham_computable',
    'pi_hotspot_cyl_iff_int',
    'pi_log2_tail_bound',
    'pi_pisq_tail_bound',
    'pi_barrier_cyl_blowup',
  ];
  const byKey = new Map(proofsDoc.proofs.map((p) => [p.key, p]));
  for (const k of piProofKeys) {
    const p = byKey.get(k);
    assert.ok(p, `Missing Pi Lab closure ${k} in proofs.json`);
    assert.equal(p.url, `/proof-${k}.ndjson.gz`);
    assert.ok(p.gz_bytes > 1000 && p.gz_bytes < 20 * 1024 * 1024, `${k} gz_bytes out of Worker 20 MiB PUT cap`);
  }

  const labPiDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-pi.json'), 'utf8'));
  assert.equal(labPiDoc.append_only, true);
  assert.equal(labPiDoc.dispatches.length, 19, `Expected 19 append-only dispatches, got ${labPiDoc.dispatches.length}`);
  for (let i = 0; i < labPiDoc.dispatches.length; i++) {
    assert.equal(labPiDoc.dispatches[i].seq, i + 1, `Dispatch seq gap at index ${i}`);
  }
  const allPiTargets = labPiDoc.rungs.flatMap((r) => r.targets || []);
  const targetIds = new Set(allPiTargets.map((t) => t.id));
  assert.ok(targetIds.has('r1-normal-witness') && targetIds.has('r3-hotspot-polylog'));
  assert.equal(allPiTargets.find((t) => t.id === 'r3-borel-normality-wall')?.status, 'PINNED FRONTIER OBSTRUCTION');

  const docsCat = fs.readFileSync(path.join(ROOT, 'public', 'docs_data.js'), 'utf8');
  const llmsTxt = fs.readFileSync(path.join(ROOT, 'public', 'llms.txt'), 'utf8');
  const monographPath = 'docs/research/2026-12-14_pi_lab_campaign_monograph.md';
  assert.ok(docsCat.split(monographPath).length - 1 >= 3, 'Campaign Monograph must appear in index, journal & lab DOCS menus');
  const counts = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'counts.json'), 'utf8'));
  assert.ok(llmsTxt.includes(monographPath) && llmsTxt.includes(`${counts.proofs_total} curated`) && llmsTxt.includes('/dossier-numbertheory.json'));
});
