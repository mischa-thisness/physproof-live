import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';

import {
  TRUST_TIERS,
  classifyTrustTier,
  inspectAttestationHeaders,
  parsePpleIndex,
  parsePpleShard,
  resolveEngineTargetModule,
  summarizeBench,
  summarizeForgeStatus,
  verifyCrc32,
  verifyHashChain,
} from '../public/engine_ui.js';
import { chainOf, checker, nodeKind, reordered, summarizeJournal, sweep } from '../public/engine_stages.js';
import { WITNESSES, evaluate, neighbours } from '../public/engine_witness.js';
import { STAGE0_LRAT_PRESETS, STAGE0_VCG_CNF, verifyLrat0, verifyStage0VcgLrat0 } from '../public/stage0_lrat.js';
import { buildPpleIndex, buildPpleShard, loadEdgeWasm, resealCrc, runValidatePple } from './helpers/pple.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

test('parsePpleIndex and parsePpleShard match edge.wasm::validate_pple == 0 and verify SHA-256 hash chains', async () => {
  const edgeWasm = await loadEdgeWasm();

  const idxBin = buildPpleIndex({
    episodes: [
      {
        id: 101,
        epoch: 3,
        target: 'PhysProof.Targets.NeuralControl.KernelReplay.AlphaCrown',
        flags: 0x0067, // V|N|H + L6
        cu: 0.015,
      },
      {
        id: 102,
        epoch: 3,
        target: 'wave2:mvw2/sm_null_flavio_b2sll',
        flags: 0x0065, // V|H (no nanoda_ok) + L6
        cu: 0.025,
      },
      {
        id: 103,
        epoch: 4,
        target: 'PhysProof.Targets.NeuralControl.SDPCrown.RatKernel',
        flags: 0x0060, // in-flight (not yet verified)
        cu: 0.005,
      },
    ],
    cells: [
      { cellId: 7, bestEpIdx: 0, fitness: 0.98, novelty: 0.77, label: 'L6-AlphaCrown', layerMask: 0x0040 },
      { cellId: 8, bestEpIdx: 1, fitness: 0.84, novelty: 0.91, label: 'Wave2-MVW2-ClassC', layerMask: 0x0040 },
    ],
  });

  // Cross-validate exact wire format against Rust edge.wasm!
  assert.equal(runValidatePple(edgeWasm, idxBin), 0, 'edge.wasm::validate_pple must return 0 for index');
  assert.equal(verifyCrc32(idxBin).ok, true);

  const parsed = parsePpleIndex(idxBin);
  assert.equal(parsed.header.magic, 'PPLE');
  assert.equal(parsed.header.version, 1);
  assert.equal(parsed.header.kind, 0);
  assert.equal(parsed.header.episodeCount, 3);
  assert.equal(parsed.header.cellCount, 2);
  assert.equal(parsed.episodes.length, 3);
  assert.equal(parsed.cells.length, 2);

  // Epistemic separation on parsed binary records
  assert.equal(parsed.episodes[0].trustTier.id, TRUST_TIERS.CLASS_A_KERNEL.id);
  assert.equal(parsed.episodes[0].flags.layer, 6);
  assert.equal(parsed.episodes[1].trustTier.id, TRUST_TIERS.CLASS_C_EMPIRICAL.id);
  assert.equal(parsed.episodes[2].trustTier.id, TRUST_TIERS.UNVERIFIED_IN_FLIGHT.id);

  // SHA-256 hash chain verification
  const chainOk = await verifyHashChain(parsed.episodes, parsed.header.chainTipSha256);
  assert.equal(chainOk.ok, true, `Expected valid hash chain, got ${JSON.stringify(chainOk)}`);
  assert.equal(chainOk.checked, 3);

  // Tampering chain tip or prev link must fail verifyHashChain
  const badTip = await verifyHashChain(parsed.episodes, '00'.repeat(32));
  assert.equal(badTip.ok, false);
  assert.equal(badTip.reason, 'chain_tip_mismatch');

  const brokenLinkEps = parsed.episodes.map((e, i) =>
    i === 1 ? { ...e, prevEpisodeSha256: 'ff'.repeat(32) } : e
  );
  const brokenLink = await verifyHashChain(brokenLinkEps, parsed.header.chainTipSha256);
  assert.equal(brokenLink.ok, false);
  assert.equal(brokenLink.reason, 'broken_prev_link_at_index_1');

  // Lazy epoch node shard cross-validated against edge.wasm
  const shardBin = buildPpleShard({
    epoch: 3,
    nodes: [
      { episodeId: 101, nodeId: 0, parentId: 0xffffffff, summary: 'root: AlphaCrown', score: 0.5, elapsedMs: 12 },
      { episodeId: 101, nodeId: 1, parentId: 0, summary: 'leaf: decide + assert_pure_kernel', score: 1.0, elapsedMs: 41 },
    ],
  });
  assert.equal(runValidatePple(edgeWasm, shardBin), 0, 'edge.wasm::validate_pple must return 0 for shard');

  const shard = parsePpleShard(shardBin);
  assert.equal(shard.header.kind, 1);
  assert.equal(shard.header.epochId, 3);
  assert.equal(shard.header.nodeCount, 2);
  assert.equal(shard.nodes[0].isRoot, true);
  assert.equal(shard.nodes[1].parentNodeId, 0);
  assert.equal(shard.nodes[1].summary, 'leaf: decide + assert_pure_kernel');
});

test('parsePpleIndex and parsePpleShard detect corruption (magic, CRC32, truncation, OOB refs, invalid UTF-8) matching edge.wasm', async () => {
  const edgeWasm = await loadEdgeWasm();
  const baseIdx = buildPpleIndex({
    episodes: [{ id: 1, epoch: 1, target: 'PhysProof.TestA', flags: 0x0007 }],
    cells: [{ cellId: 0, bestEpIdx: 0, label: 'cellA' }],
  });
  const baseShard = buildPpleShard({
    epoch: 1,
    nodes: [{ episodeId: 1, nodeId: 0, parentId: 0xffffffff, summary: 'nodeA' }],
  });

  // 1. Truncated (< 68 B)
  const trunc = baseIdx.slice(0, 67);
  assert.equal(runValidatePple(edgeWasm, trunc), 1);
  assert.throws(() => parsePpleIndex(trunc), (err) => err.ppleCode === 1);
  assert.throws(() => parsePpleShard(baseShard.slice(0, 40)), (err) => err.ppleCode === 1);

  // 2. Bad magic
  const badMagic = baseIdx.slice();
  badMagic[0] = 0x58;
  assert.equal(runValidatePple(edgeWasm, badMagic), 2);
  assert.throws(() => parsePpleIndex(badMagic), (err) => err.ppleCode === 2);

  // 3. Bad version / kind / reserved
  const badKind = baseIdx.slice();
  new DataView(badKind.buffer).setUint16(6, 1, true);
  assert.throws(() => parsePpleIndex(badKind), (err) => err.ppleCode === 3);

  const badReserved = baseShard.slice();
  new DataView(badReserved.buffer).setUint32(28, 1, true);
  assert.equal(runValidatePple(edgeWasm, resealCrc(badReserved)), 3);
  assert.throws(() => parsePpleShard(badReserved), (err) => err.ppleCode === 3);

  // 8. CRC32 tamper
  const badCrc = baseIdx.slice();
  badCrc[48] ^= 0x80;
  assert.equal(verifyCrc32(badCrc).ok, false);
  assert.equal(runValidatePple(edgeWasm, badCrc), 8);
  assert.throws(() => parsePpleIndex(badCrc), (err) => err.ppleCode === 8);

  const badShardCrc = baseShard.slice();
  badShardCrc[36] ^= 0x01;
  assert.equal(runValidatePple(edgeWasm, badShardCrc), 8);
  assert.throws(() => parsePpleShard(badShardCrc), (err) => err.ppleCode === 8);

  // 7. OOB string slice in episode
  const badStr = baseIdx.slice();
  new DataView(badStr.buffer).setUint16(64 + 24, 4096, true);
  resealCrc(badStr);
  assert.equal(runValidatePple(edgeWasm, badStr), 7);
  assert.throws(() => parsePpleIndex(badStr), (err) => err.ppleCode === 7);

  // 7b. OOB best_episode_idx in cell
  const badCellIdx = baseIdx.slice();
  const cellsOff = new DataView(badCellIdx.buffer).getUint32(20, true);
  new DataView(badCellIdx.buffer).setUint32(cellsOff + 4, 42, true);
  resealCrc(badCellIdx);
  assert.equal(runValidatePple(edgeWasm, badCellIdx), 7);
  assert.throws(() => parsePpleIndex(badCellIdx), (err) => err.ppleCode === 7);

  // 9. Invalid UTF-8 in string pool
  const badUtf8 = baseIdx.slice();
  const strOff = new DataView(badUtf8.buffer).getUint32(24, true);
  badUtf8[strOff] = 0xff;
  resealCrc(badUtf8);
  assert.equal(runValidatePple(edgeWasm, badUtf8), 9);
  assert.throws(() => parsePpleIndex(badUtf8), (err) => err.ppleCode === 9);
});

test('Hard Epistemic UI Separation (CNL-20261208-2E61): strict green Class A vs amber Class C vs cyan In-Flight', () => {
  // Class A pure-kernel proof
  const tierA = classifyTrustTier({
    target: 'PhysProof.Targets.NeuralControl.SDPCrown.RatKernel',
    flags: 0x0007,
  });
  assert.equal(tierA.id, 'class_a_kernel_verified');
  assert.equal(tierA.label, 'KERNEL VERIFIED · nanoda_lib 0.4.33');
  assert.ok(tierA.badgeClass.includes('eng-tier-a'));

  // Explicit Class C tag MUST fail closed to amber even if flags claim 0x0007!
  const tierCExplicit = classifyTrustTier({
    target: 'PhysProof.FakeClaim',
    trust_tier: 'class_c_empirical_unverified_by_kernel',
    flags: 0x0007,
  });
  assert.equal(tierCExplicit.id, 'class_c_empirical_unverified_by_kernel');
  assert.equal(tierCExplicit.label, 'CLASS C EMPIRICAL · UNVERIFIED BY KERNEL');
  assert.ok(tierCExplicit.badgeClass.includes('eng-tier-c'));

  // Wave 2 / empirical target marker MUST fail closed to amber even with 0x0007
  const tierCTarget = classifyTrustTier({
    target: 'wave2:mvw2/candl_spt3g_likelihood',
    flags: 0x0007,
  });
  assert.equal(tierCTarget.id, 'class_c_empirical_unverified_by_kernel');

  // Off-kernel hygiene-passed without nanoda_ok (0x0005) -> amber Class C
  const tierCFlags = classifyTrustTier({
    target: 'cegis:duffing_candidate',
    flags: 0x0005,
  });
  assert.equal(tierCFlags.id, 'class_c_empirical_unverified_by_kernel');

  // Volatile live telemetry -> cyan Unverified In-Flight
  const tierLive = classifyTrustTier({
    target: 'PhysProof.All',
    inFlight: true,
    flags: 0x0007,
  });
  assert.equal(tierLive.id, 'unverified_in_flight');
  assert.equal(tierLive.label, 'UNVERIFIED IN-FLIGHT');
  assert.ok(tierLive.badgeClass.includes('eng-tier-live'));

  // Attestation header inspector
  const hdrs = new Headers({
    'X-PhysProof-Ed25519-Sig': 'ab'.repeat(32),
    ETag: '"pple-v1-test"',
    'X-Corpus-Source': 'r2',
  });
  const att = inspectAttestationHeaders(hdrs);
  assert.equal(att.hasEd25519Header, true);
  assert.equal(att.etag, '"pple-v1-test"');
  assert.equal(att.source, 'r2');
});

test('Core #10 strictly lazy #engine invariants: +0 B cold boot, dynamic import only, zero inline styles, byte caps', () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const engBuf = fs.readFileSync(path.join(ROOT, 'public', 'engine_ui.js'));
  const engSrc = engBuf.toString('utf8');
  const engGz = zlib.gzipSync(engBuf).length;

  // 1. Lazy-loading & +0 B cold-boot invariants
  assert.ok(htmlSrc.includes('id="tab-engine"') && htmlSrc.includes('id="engine-view"'), 'index.html must expose #tab-engine and #engine-view');
  assert.ok(!htmlSrc.includes('engine_ui.js'), 'index.html must NEVER statically load or preload engine_ui.js');
  assert.ok(!htmlSrc.includes('/engine.bin'), 'index.html must NEVER preload /engine.bin on cold boot /');
  assert.ok(
    appSrc.includes("import(assetUrl('/engine_ui.js'))") || appSrc.includes("import('./engine_ui.js')"),
    'app.js must load engine_ui.js strictly via dynamic import()'
  );
  assert.ok(!/^import\s+.*engine_ui\.js/m.test(appSrc), 'app.js must NOT statically import engine_ui.js at top level');
  assert.ok(appSrc.includes("location.hash === '#engine'") && appSrc.includes("n: 'engine'"), 'app.js must wire #engine hash route and N hotkey');

  // 2. Strict CSP zero inline styles, zero innerHTML, in every script of the page and of the parts that moved away from it
  for (const file of ['engine_ui.js', 'engine_stages.js', 'engine_witness.js', 'engine_plain.js', 'stage0_lrat.js', 'stage0_ui.js', 'stack_ray.js']) {
    const src = fs.readFileSync(path.join(ROOT, 'public', file), 'utf8');
    assert.doesNotMatch(src, /\sstyle\s*=\s*["'`]|\.style\.|innerHTML\s*=/i, `${file} must not set inline styles or innerHTML`);
    assert.ok(!htmlSrc.includes(file) && !new RegExp(`^import\\s.*${file}`, 'm').test(appSrc), `${file} must load only when it is needed`);
  }
  assert.ok(!/\sstyle\s*=\s*["']/i.test(htmlSrc), 'index.html must contain ZERO inline style= attributes');

  // 3. Hard bundle size ratchets
  assert.ok(engGz <= 48 * 1024, `gzip(public/engine_ui.js) ${engGz} B exceeds 48 KiB budget`);

  // 4. Honest pre-attestation wording (never fabricates attested data)
  assert.ok(
    engSrc.includes('Awaiting first air-gapped engine-attest Ed25519-signed engine.bin'),
    'engine_ui.js must display honest pre-attestation standby message on 404'
  );

  // 5. Dedicated strictly lazy engine.css (+0 B cold boot, scrollable container, zero innerHTML)
  assert.ok(!htmlSrc.includes('engine.css'), 'index.html must NEVER statically preload engine.css on cold boot');
  assert.ok(engSrc.includes("assetUrl('/engine.css')"), 'engine_ui.js must lazy-load /engine.css with cache-busting');
  const engCss = fs.readFileSync(path.join(ROOT, 'public', 'engine.css'), 'utf8');
  assert.ok(engCss.includes('.engine-view') && engCss.includes('overflow-y: auto'), 'engine.css must style scrollable .engine-view');
});

test('Proved Function Mirror (PhysProofSoC.Lrat0): valid Stage-0 witness & 4/4 mutants killed + target normalization', async () => {
  // 1. Canonical valid witness passes both unbound verifyLrat0 and VCG-bound verifyStage0VcgLrat0
  const valid = STAGE0_LRAT_PRESETS.find((p) => p.id === 'valid_witness');
  assert.ok(valid, 'valid_witness preset must exist');
  const validRes = verifyStage0VcgLrat0(STAGE0_VCG_CNF, valid.containerCnf, valid.steps);
  assert.equal(validRes.ok, true);
  assert.equal(validRes.cnfMatch, true);
  assert.equal(validRes.lratOk, true);
  assert.equal(validRes.reason, 'UNSAT_PROVED');

  // 2. Mutant L1 (arXiv:2611.28704 dummy-CNF forgery): passes unbound verifyLrat0, killed by verifyStage0VcgLrat0
  const l1 = STAGE0_LRAT_PRESETS.find((p) => p.id === 'mutant_l1_dummy_cnf');
  const l1Res = verifyStage0VcgLrat0(STAGE0_VCG_CNF, l1.containerCnf, l1.steps);
  assert.equal(l1Res.lratOk, true, 'Unbound verifyLrat0 must accept forged [[+1],[-1]]');
  assert.equal(l1Res.cnfMatch, false, 'cnfEq must reject dummy CNF mismatch');
  assert.equal(l1Res.ok, false, 'verifyStage0VcgLrat0 must deterministically kill L1 dummy-CNF forgery');
  assert.equal(l1Res.reason, 'ExpectedCnfMismatch');

  // 3. Mutant L2 (tampered RUP hint order -> HintNotUnit)
  const l2 = STAGE0_LRAT_PRESETS.find((p) => p.id === 'mutant_l2_hint_order');
  const l2Res = verifyStage0VcgLrat0(STAGE0_VCG_CNF, l2.containerCnf, l2.steps);
  assert.equal(l2Res.ok, false);
  assert.equal(l2Res.reason, 'HintNotUnit');

  // 4. Mutant L3 (use-after-delete -> InvalidHintClause)
  const l3 = STAGE0_LRAT_PRESETS.find((p) => p.id === 'mutant_l3_use_after_delete');
  const l3Res = verifyStage0VcgLrat0(STAGE0_VCG_CNF, l3.containerCnf, l3.steps);
  assert.equal(l3Res.ok, false);
  assert.equal(l3Res.reason, 'InvalidHintClause');

  // 5. Mutant L4 (valid RUP Add missing empty clause [] -> MissingEmptyClause)
  const l4 = STAGE0_LRAT_PRESETS.find((p) => p.id === 'mutant_l4_missing_empty');
  const l4Res = verifyStage0VcgLrat0(STAGE0_VCG_CNF, l4.containerCnf, l4.steps);
  assert.equal(l4Res.ok, false);
  assert.equal(l4Res.reason, 'MissingEmptyClause');

  // 6. Extra fail-closed checks: trailing hints, non-monotonic ID, delete of nonexistent clause
  assert.equal(
    verifyLrat0(STAGE0_VCG_CNF, [{ kind: 'add', id: 8, lits: [], hints: [1, 2, 3, 4, 5, 6, 7, 1] }]).reason,
    'TrailingHints'
  );
  assert.equal(
    verifyLrat0(STAGE0_VCG_CNF, [{ kind: 'add', id: 7, lits: [], hints: [1, 2, 3, 4, 5, 6, 7] }]).reason,
    'NonMonotonicId'
  );
  assert.equal(
    verifyLrat0(STAGE0_VCG_CNF, [{ kind: 'delete', ids: [99] }]).reason,
    'InvalidDeleteClause'
  );

  // 7. Legacy TheoryCerts episode target normalization
  assert.equal(
    resolveEngineTargetModule('PhysProof.TheoryCerts.Mvw2Pilot.Cert'),
    'PhysProof.Targets.TheoryCerts.Mvw2Pilot.Cert'
  );
  assert.equal(
    resolveEngineTargetModule('PhysProof.TheoryCerts.UvZPrimeLeptoquark.Cert'),
    'PhysProof.Targets.TheoryCerts.UvZPrimeLeptoquark.Cert'
  );
  assert.equal(
    resolveEngineTargetModule('PhysProof.Targets.GrandUnification'),
    'PhysProof.Targets.GrandUnification'
  );

  // 8. Consolidated metal alias resolves to physproof-system behind SENSITIVE_SRC_DENY_RE
  const { resolveSourceRepo, isValidSourcePath } = await import('../src/source_registry.ts');
  const metalSpec = resolveSourceRepo('metal');
  assert.ok(metalSpec && metalSpec.fullName === 'mischa-thisness/physproof-system');
  assert.equal(isValidSourcePath('metal/tcb/stage0-lrat-check/src/vmp.rs', metalSpec), true);
  assert.equal(isValidSourcePath('metal/tcb/vm-isa-rv64/src/stage0_vcg.rs', metalSpec), true);
  assert.equal(isValidSourcePath('wrangler.jsonc', metalSpec), false);
  assert.equal(isValidSourcePath('.github/workflows/ci-metal.yml', metalSpec), false);
});

const publicJson = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', name), 'utf8'));

test('A run of our own tools is never shown as proved by a kernel', () => {
  for (const target of ['VerifiedMetal.Stage0.AArch64El2Vcg', 'VerifiedMetal.Stage0.X86_64VmxVcg', 'PhysProofSystem.Noetheron.CoreBdagExtEdag', 'PhysProofForge.CoAnchors.mm0c', 'PhysProofLive.KernelWasm.ProvesTargetBuiltinAudit']) {
    assert.equal(classifyTrustTier({ target, flags: 0x0067 }).id, TRUST_TIERS.CLASS_C_EMPIRICAL.id, target);
  }
  for (const target of ['VerifiedMetal.Stage0.Rv64VcgLrat', 'PhysProofForge.CartPole4D.Aff4Pcbm242', 'PhysProof.Targets.GrandUnification']) {
    assert.equal(classifyTrustTier({ target, flags: 0x0067 }).id, TRUST_TIERS.CLASS_A_KERNEL.id, target);
  }
});

test('ENGINE shows /forge-status.json only if it has every figure', () => {
  const doc = publicJson('forge-status.json');
  const sim = summarizeForgeStatus(doc);
  assert.ok(sim);
  assert.equal(sim.authority, 0);
  assert.equal(sim.rsi, false);
  assert.equal(sim.frontier.open.length, sim.frontier.sorries + sim.frontier.axioms);
  assert.equal(summarizeForgeStatus(null), null);
  const cut = structuredClone(doc);
  delete cut.sim_memory.wave3_upgrades.audit_distiller.covered_count;
  assert.equal(summarizeForgeStatus(cut), null);
});

test('ENGINE shows /bench-v1.json only if it has every figure, and nothing loads it on cold boot', () => {
  const doc = publicJson('bench-v1.json');
  const bench = summarizeBench(doc);
  assert.ok(bench);
  assert.equal(bench.rounds.at(-1).solved, bench.targets.filter((t) => t.ok.every(Boolean)).length, 'the last round and the table of targets must agree');
  assert.equal(bench.targets.length, bench.rounds.at(-1).total);
  assert.equal(bench.faults.length, 8);
  assert.ok(bench.faults.every((f) => f.axes.some(Boolean)), 'every planted fault was caught by a gate');
  assert.equal(bench.faults.filter((f) => f.plain).length, 1);
  assert.equal(summarizeBench(null), null);
  assert.equal(summarizeBench({ schema: 'wrong' }), null);
  for (const key of ['rounds', 'per_target_summary', 'engine_loop', 'strict_ood', 'false_green_probes']) {
    const cut = structuredClone(doc);
    delete cut[key];
    assert.equal(summarizeBench(cut), null, key);
  }
  for (const file of ['index.html', 'app.js']) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'public', file), 'utf8'), /bench-v1\.json/, file);
  }
});

test('Every witness on the REFUTE stage refutes its statement in exact arithmetic', () => {
  assert.ok(WITNESSES.length >= 8);
  for (const w of WITNESSES) {
    const r = evaluate(w);
    assert.equal(r.ok, true, w.id);
    const near = neighbours(w);
    assert.ok(near.total > 0 && near.still <= near.total, w.id);
  }
});

test('ATTACK counts every forgery of one, two and three bits, and only reordered hints get through', async () => {
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(path.join(ROOT, 'public', 'stage0_lrat.wasm')));
  const check = checker(instance.exports), out = {};
  assert.equal(check.run(), 0, 'the real file is admitted');
  await sweep(check, out, async () => {});
  const count = (key) => [out[key].n, out[key].a, out[key].done];
  assert.deepEqual(count('one'), [240, 0, true]);
  assert.deepEqual(count('two'), [28_680, 7, true]);
  assert.deepEqual(count('three'), [2_275_280, 0, true]);
  assert.deepEqual(count('orders'), [5_040, 1_440, true]);
  assert.equal(out.others, 0, 'no admitted forgery changes more than the order of the hints');
  assert.ok(out.pairs.every((bits) => reordered(bits)));
  assert.equal(check.run(), 0, 'the file is whole again');
});

test('ADMIT recalculates the chain of engine.bin', async () => {
  const { header, episodes } = parsePpleIndex(fs.readFileSync(path.join(ROOT, 'fixtures', 'engine.bin')));
  assert.equal((await verifyHashChain(episodes, header.chainTipSha256)).ok, true);
  const commits = episodes.map((e) => e.commitOrPinSha256);
  assert.equal((await chainOf(commits)).tip, header.chainTipSha256);
  const forged = [...commits];
  forged[3] = forged[3].replace(/^./, (c) => (c === '0' ? '1' : '0'));
  assert.notEqual((await chainOf(forged)).tip, header.chainTipSha256);
});

test('The journal gives AUDIT its catches and ADMIT the number of axioms', () => {
  const doc = publicJson('chronicle.json');
  const journal = summarizeJournal(doc);
  assert.equal(journal.entries, doc.milestones.length);
  assert.equal(journal.catches.length, doc.milestones.reduce((n, m) => n + (m.adversarial_audit_catches?.length ?? 0), 0));
  assert.equal(journal.days.reduce((n, d) => n + d.before + d.after, 0), journal.catches.length);
  assert.equal(journal.now, journal.steps.at(-1).to);
  assert.equal(summarizeJournal(null), null);
});

test('PROPOSE names what a node of the search was', () => {
  const kinds = { 'root: x': 'root', 'neg: forged': 'neg', 'class_c: fit': 'num', 'cert: accepted': 'cert', 'bench round 2': 'run' };
  for (const [summary, kind] of Object.entries(kinds)) assert.equal(nodeKind(summary), kind, summary);
});
