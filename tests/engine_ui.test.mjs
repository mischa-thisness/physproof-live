import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';

import {
  STAGE0_LRAT_PRESETS,
  STAGE0_VCG_CNF,
  TRUST_TIERS,
  classifyTrustTier,
  ieeeCrc32,
  inspectAttestationHeaders,
  parsePpleIndex,
  parsePpleShard,
  resolveEngineTargetModule,
  summarizeBenchArena,
  summarizeSimMemory,
  verifyCrc32,
  verifyHashChain,
  verifyLrat0,
  verifyStage0VcgLrat0,
} from '../public/engine_ui.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const EDGE_WASM_PATH = path.join(ROOT, 'src', 'edge.wasm');

async function loadEdgeWasm() {
  const bytes = fs.readFileSync(EDGE_WASM_PATH);
  const { instance } = await WebAssembly.instantiate(bytes);
  return instance.exports;
}

function runEdgeValidatePple(e, u8) {
  const ptr = e.scratch_ptr(Math.max(1, u8.length));
  assert.ok(ptr > 0, 'edge.wasm scratch_ptr must succeed');
  new Uint8Array(e.memory.buffer, ptr, u8.length).set(u8);
  return e.validate_pple(u8.length);
}

function resealCrc(arr) {
  const dv = new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
  dv.setUint32(arr.length - 4, ieeeCrc32(arr.subarray(0, arr.length - 4)), true);
  return arr;
}

/** Build a split PPLE v1 rolling index (`engine.bin`, kind=0) matching PPLE_V1_SPEC.md. */
function buildPpleIndex({ episodes = [], cells = [] } = {}) {
  const enc = new TextEncoder();
  const strChunks = [];
  let strCursor = 0;
  const intern = (s) => {
    const b = enc.encode(s);
    const off = strCursor;
    strChunks.push(b);
    strCursor += b.length;
    return { off, len: b.length };
  };

  const epStrs = episodes.map((ep) => intern(ep.target || 'PhysProof.All'));
  const cellStrs = cells.map((c) => intern(c.label || 'cell-0'));

  const epOff = 64;
  const cellsOff = epOff + episodes.length * 96;
  const strOff = cellsOff + cells.length * 32;
  const totalLen = strOff + strCursor + 4;
  const buf = new ArrayBuffer(totalLen);
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);

  u8[0] = 0x50; u8[1] = 0x50; u8[2] = 0x4c; u8[3] = 0x45; // "PPLE"
  dv.setUint16(4, 1, true);
  dv.setUint16(6, 0, true);
  dv.setUint32(8, episodes.length, true);
  dv.setUint32(12, cells.length, true);
  dv.setUint32(16, epOff, true);
  dv.setUint32(20, cellsOff, true);
  dv.setUint32(24, strOff, true);
  dv.setUint32(28, strCursor, true);

  let chain = Buffer.alloc(32, 0);
  for (let i = 0; i < episodes.length; i++) {
    const ep = episodes[i];
    const base = epOff + i * 96;
    dv.setBigUint64(base + 0, BigInt(ep.id ?? i + 1), true);
    dv.setBigUint64(base + 8, BigInt(ep.ts ?? 1765240000000 + i * 1000), true);
    dv.setUint32(base + 16, ep.epoch ?? 1, true);
    dv.setUint32(base + 20, epStrs[i].off, true);
    dv.setUint16(base + 24, epStrs[i].len, true);
    dv.setUint16(base + 26, ep.flags ?? 0x0067, true);
    dv.setFloat32(base + 28, ep.cu ?? 0.0125, true);
    const commitHash = crypto.createHash('sha256').update(`engine-commit-${i}`).digest();
    u8.set(commitHash, base + 32);
    u8.set(chain, base + 64);
    chain = crypto.createHash('sha256').update(chain).update(commitHash).digest();
  }
  u8.set(chain, 32);

  for (let c = 0; c < cells.length; c++) {
    const cell = cells[c];
    const base = cellsOff + c * 32;
    dv.setUint32(base + 0, cell.cellId ?? c, true);
    dv.setUint32(base + 4, cell.bestEpIdx ?? 0, true);
    dv.setFloat32(base + 8, cell.fitness ?? 0.92, true);
    dv.setFloat32(base + 12, cell.novelty ?? 0.71, true);
    dv.setUint32(base + 16, cellStrs[c].off, true);
    dv.setUint16(base + 20, cellStrs[c].len, true);
    dv.setUint16(base + 22, cell.layerMask ?? 0x0040, true);
    dv.setBigUint64(base + 24, BigInt(cell.updatedMs ?? 1765240005000), true);
  }

  let p = strOff;
  for (const ch of strChunks) {
    u8.set(ch, p);
    p += ch.length;
  }
  return resealCrc(u8);
}

/** Build a split PPLE v1 lazy epoch node shard (`engine-nodes-<epoch>.bin`, kind=1). */
function buildPpleShard({ epoch = 1, nodes = [] } = {}) {
  const enc = new TextEncoder();
  const strChunks = [];
  let strCursor = 0;
  const intern = (s) => {
    const b = enc.encode(s);
    const off = strCursor;
    strChunks.push(b);
    strCursor += b.length;
    return { off, len: b.length };
  };
  const nodeStrs = nodes.map((nd) => intern(nd.summary || 'tactic: decide'));
  const nodesOff = 64;
  const strOff = nodesOff + nodes.length * 48;
  const totalLen = strOff + strCursor + 4;
  const buf = new ArrayBuffer(totalLen);
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);

  u8[0] = 0x50; u8[1] = 0x50; u8[2] = 0x4c; u8[3] = 0x45;
  dv.setUint16(4, 1, true);
  dv.setUint16(6, 1, true);
  dv.setUint32(8, nodes.length, true);
  dv.setUint32(12, epoch, true);
  dv.setUint32(16, nodesOff, true);
  dv.setUint32(20, strOff, true);
  dv.setUint32(24, strCursor, true);
  dv.setUint32(28, 0, true);
  u8.set(crypto.createHash('sha256').update(`engine-shard-${epoch}`).digest(), 32);

  for (let i = 0; i < nodes.length; i++) {
    const nd = nodes[i];
    const base = nodesOff + i * 48;
    dv.setBigUint64(base + 0, BigInt(nd.episodeId ?? 1), true);
    dv.setUint32(base + 8, nd.nodeId ?? i, true);
    dv.setUint32(base + 12, nd.parentId ?? 0xffffffff, true);
    dv.setUint32(base + 16, nodeStrs[i].off, true);
    dv.setUint16(base + 20, nodeStrs[i].len, true);
    dv.setUint16(base + 22, nd.flags ?? 0x0007, true);
    dv.setFloat32(base + 24, nd.score ?? 0.95, true);
    dv.setUint32(base + 28, nd.elapsedMs ?? 85, true);
    u8.set(crypto.createHash('sha256').update(`node-${i}`).digest().subarray(0, 16), base + 32);
  }

  let p = strOff;
  for (const ch of strChunks) {
    u8.set(ch, p);
    p += ch.length;
  }
  return resealCrc(u8);
}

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
  assert.equal(runEdgeValidatePple(edgeWasm, idxBin), 0, 'edge.wasm::validate_pple must return 0 for index');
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
  assert.equal(runEdgeValidatePple(edgeWasm, shardBin), 0, 'edge.wasm::validate_pple must return 0 for shard');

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
  assert.equal(runEdgeValidatePple(edgeWasm, trunc), 1);
  assert.throws(() => parsePpleIndex(trunc), (err) => err.ppleCode === 1);
  assert.throws(() => parsePpleShard(baseShard.slice(0, 40)), (err) => err.ppleCode === 1);

  // 2. Bad magic
  const badMagic = baseIdx.slice();
  badMagic[0] = 0x58;
  assert.equal(runEdgeValidatePple(edgeWasm, badMagic), 2);
  assert.throws(() => parsePpleIndex(badMagic), (err) => err.ppleCode === 2);

  // 3. Bad version / kind / reserved
  const badKind = baseIdx.slice();
  new DataView(badKind.buffer).setUint16(6, 1, true);
  assert.throws(() => parsePpleIndex(badKind), (err) => err.ppleCode === 3);

  const badReserved = baseShard.slice();
  new DataView(badReserved.buffer).setUint32(28, 1, true);
  assert.equal(runEdgeValidatePple(edgeWasm, resealCrc(badReserved)), 3);
  assert.throws(() => parsePpleShard(badReserved), (err) => err.ppleCode === 3);

  // 8. CRC32 tamper
  const badCrc = baseIdx.slice();
  badCrc[48] ^= 0x80;
  assert.equal(verifyCrc32(badCrc).ok, false);
  assert.equal(runEdgeValidatePple(edgeWasm, badCrc), 8);
  assert.throws(() => parsePpleIndex(badCrc), (err) => err.ppleCode === 8);

  const badShardCrc = baseShard.slice();
  badShardCrc[36] ^= 0x01;
  assert.equal(runEdgeValidatePple(edgeWasm, badShardCrc), 8);
  assert.throws(() => parsePpleShard(badShardCrc), (err) => err.ppleCode === 8);

  // 7. OOB string slice in episode
  const badStr = baseIdx.slice();
  new DataView(badStr.buffer).setUint16(64 + 24, 4096, true);
  resealCrc(badStr);
  assert.equal(runEdgeValidatePple(edgeWasm, badStr), 7);
  assert.throws(() => parsePpleIndex(badStr), (err) => err.ppleCode === 7);

  // 7b. OOB best_episode_idx in cell
  const badCellIdx = baseIdx.slice();
  const cellsOff = new DataView(badCellIdx.buffer).getUint32(20, true);
  new DataView(badCellIdx.buffer).setUint32(cellsOff + 4, 42, true);
  resealCrc(badCellIdx);
  assert.equal(runEdgeValidatePple(edgeWasm, badCellIdx), 7);
  assert.throws(() => parsePpleIndex(badCellIdx), (err) => err.ppleCode === 7);

  // 9. Invalid UTF-8 in string pool
  const badUtf8 = baseIdx.slice();
  const strOff = new DataView(badUtf8.buffer).getUint32(24, true);
  badUtf8[strOff] = 0xff;
  resealCrc(badUtf8);
  assert.equal(runEdgeValidatePple(edgeWasm, badUtf8), 9);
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
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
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

  // 2. Strict CSP zero inline styles
  assert.ok(!/\sstyle\s*=\s*["'`]/i.test(engSrc), 'engine_ui.js must contain ZERO inline style= attributes');
  assert.ok(!/\.style\./.test(engSrc), 'engine_ui.js must not mutate inline element.style properties');
  assert.ok(!/\sstyle\s*=\s*["']/i.test(htmlSrc), 'index.html must contain ZERO inline style= attributes');

  // 3. Hard bundle size ratchets
  assert.ok(appSrc.length <= 132_000, `public/app.js ${appSrc.length} chars exceeds 132 KB budget`);
  assert.ok(cssSrc.length <= 160_000, `public/app.css ${cssSrc.length} chars exceeds 160 KB budget`);
  assert.ok(engGz <= 48 * 1024, `gzip(public/engine_ui.js) ${engGz} B exceeds 48 KiB budget`);

  // 4. Honest pre-attestation wording (never fabricates attested data)
  assert.ok(
    engSrc.includes('Awaiting first air-gapped engine-attest Ed25519-signed engine.bin'),
    'engine_ui.js must display honest pre-attestation standby message on 404'
  );

  // 5. Dedicated strictly lazy engine.css (+0 B cold boot, scrollable container, zero innerHTML)
  assert.ok(!htmlSrc.includes('engine.css'), 'index.html must NEVER statically preload engine.css on cold boot');
  assert.ok(engSrc.includes("assetUrl('/engine.css')"), 'engine_ui.js must lazy-load /engine.css with cache-busting');
  assert.ok(!/innerHTML\s*=/.test(engSrc), 'engine_ui.js must contain ZERO innerHTML assignments');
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

test('Proposal #3B: #engine Amber Class C Self-Improvement Memory panel strictly quarantined from Class A', () => {
  const forgeDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'forge-status.json'), 'utf8'));
  const sim = summarizeSimMemory(forgeDoc);
  assert.ok(sim, 'summarizeSimMemory must decode /forge-status.json sim_memory');
  assert.equal(sim.trustTier.id, TRUST_TIERS.CLASS_C_EMPIRICAL.id, 'SIM memory MUST stay strictly Class C amber');
  assert.equal(sim.kernelAuthority, 0);
  assert.equal(sim.forgeSchema, 'physproof-forge-sim/v1');
  assert.equal(sim.systemSchema, 'physproof-system-sim/v1');
  assert.equal(sim.evolvePruned, '12/12');
  assert.equal(sim.heldoutDelta, '+7');
  assert.equal(summarizeSimMemory(null), null);

  const engSrc = fs.readFileSync(path.join(ROOT, 'public', 'engine_ui.js'), 'utf8');
  assert.ok(engSrc.includes("id = 'eng-sim-memory-card'"), 'engine_ui.js must render #eng-sim-memory-card');
  assert.ok(engSrc.includes("fetch('/forge-status.json'"), 'engine_ui.js must lazily hydrate /forge-status.json');
  assert.ok(engSrc.includes("el('section', 'eng-card eng-b-c')"), 'SIM card must use amber Class C border');
});

test('Expedition #4: #engine Anti-Goodhart Arena card strictly lazy (+0 B cold boot) & zero hardcoded fallback numbers', () => {
  const benchDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'bench-v1.json'), 'utf8'));
  const bench = summarizeBenchArena(benchDoc);
  assert.ok(bench, 'summarizeBenchArena must decode /bench-v1.json');
  assert.equal(bench.trustTier.id, TRUST_TIERS.CLASS_C_EMPIRICAL.id, 'Bench Arena aggregate stays Class C amber');
  assert.equal(bench.kernelAuthority, 0);
  assert.equal(bench.falseGreens, 0);
  assert.equal(bench.trapsKilled, bench.trapsTotal);
  assert.ok(bench.trapsTotal >= 9, 'Wave 2 must kill >= 9/9 planted anti-Goodhart traps');
  assert.ok(bench.leaderboard.length >= 2, 'Expected head-to-head leaderboard entries');
  assert.ok(bench.waveHistory.length >= 2, 'Wave 2 must archive Wave 1 -> Wave 2 wave_history[]');
  assert.equal(bench.ablationSummary?.forgesimHeldoutLeakagePct, 0, 'ForgeSIM ablation must enforce 0% X_heldout leakage');
  assert.equal(benchDoc.frontier_tier_meta?.frontier_targets_total, 8, 'Wave 2 must include 8 real-corpus Frontier obligations');
  // Backward compatibility: Wave-1 payload without wave_history/ablation_summary must still decode cleanly
  const w1Compat = structuredClone(benchDoc);
  delete w1Compat.wave_history;
  delete w1Compat.ablation_summary;
  delete w1Compat.frontier_tier_meta;
  const w1Parsed = summarizeBenchArena(w1Compat);
  assert.ok(w1Parsed && w1Parsed.waveHistory.length === 0 && w1Parsed.ablationSummary === null);
  assert.equal(summarizeBenchArena(null), null);
  assert.equal(summarizeBenchArena({ schema: 'wrong' }), null);

  const engSrc = fs.readFileSync(path.join(ROOT, 'public', 'engine_ui.js'), 'utf8');
  assert.ok(engSrc.includes("id = 'eng-bench-arena-card'"), 'engine_ui.js must render #eng-bench-arena-card');
  assert.ok(engSrc.includes("fetch('/bench-v1.json'"), 'engine_ui.js must lazily fetch /bench-v1.json');
  assert.ok(!/\.innerHTML\s*=/.test(engSrc), 'engine_ui.js must never assign innerHTML');

  // +0 B cold boot invariant on /
  const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  assert.ok(!indexHtml.includes('bench-v1.json'), 'index.html must never preload /bench-v1.json (+0 B cold boot)');
  assert.ok(!appJs.includes('bench-v1.json'), 'app.js must never preload /bench-v1.json (+0 B cold boot)');
});
