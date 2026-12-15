import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import {
  derivePpleTargetFile,
  parseArtifactPaths,
  runEngineAttest,
} from '../scripts/engine_attest.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const EDGE_WASM_PATH = path.join(ROOT, 'src', 'edge.wasm');
const KERNEL_WASM_PATH = path.join(ROOT, 'public', 'kernel.wasm');

async function loadEdgeWasm() {
  const bytes = fs.readFileSync(EDGE_WASM_PATH);
  const { instance } = await WebAssembly.instantiate(bytes);
  return instance.exports;
}

function ieeeCrc32(u8) {
  let crc = 0xffffffff;
  for (let i = 0; i < u8.length; i++) {
    crc ^= u8[i];
    for (let k = 0; k < 8; k++) {
      crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Build a valid split PPLE v1 rolling index (`engine.bin`, kind=0). */
export function buildPpleIndex({ episodes = [], cells = [] } = {}) {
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
  dv.setUint16(4, 1, true); // version = 1
  dv.setUint16(6, 0, true); // kind = 0 (engine.bin)
  dv.setUint32(8, episodes.length, true);
  dv.setUint32(12, cells.length, true);
  dv.setUint32(16, epOff, true);
  dv.setUint32(20, cellsOff, true);
  dv.setUint32(24, strOff, true);
  dv.setUint32(28, strCursor, true);

  // Chain tip SHA-256 in header [32..64]
  let chain = Buffer.alloc(32, 0);
  for (let i = 0; i < episodes.length; i++) {
    const ep = episodes[i];
    const base = epOff + i * 96;
    dv.setBigUint64(base + 0, BigInt(ep.id ?? i + 1), true);
    dv.setBigUint64(base + 8, BigInt(ep.ts ?? Date.now()), true);
    dv.setUint32(base + 16, ep.epoch ?? 1, true);
    dv.setUint32(base + 20, epStrs[i].off, true);
    dv.setUint16(base + 24, epStrs[i].len, true);
    dv.setUint16(base + 26, ep.flags ?? 0x0007, true);
    dv.setFloat32(base + 28, ep.cu ?? 0.01167, true);
    const commitHash = crypto.createHash('sha256').update(`commit-${i}`).digest();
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
    dv.setFloat32(base + 8, cell.fitness ?? 1.0, true);
    dv.setFloat32(base + 12, cell.novelty ?? 0.5, true);
    dv.setUint32(base + 16, cellStrs[c].off, true);
    dv.setUint16(base + 20, cellStrs[c].len, true);
    dv.setUint16(base + 22, cell.layerMask ?? 0x0040, true);
    dv.setBigUint64(base + 24, BigInt(cell.updatedMs ?? Date.now()), true);
  }

  let p = strOff;
  for (const ch of strChunks) {
    u8.set(ch, p);
    p += ch.length;
  }
  const crc = ieeeCrc32(u8.subarray(0, totalLen - 4));
  dv.setUint32(totalLen - 4, crc, true);
  return u8;
}

/** Build a valid split PPLE v1 epoch node shard (`engine-nodes-<epoch>.bin`, kind=1). */
export function buildPpleShard({ epoch = 1, nodes = [] } = {}) {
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
  const nodeStrs = nodes.map((nd) => intern(nd.summary || 'tactic: grind'));
  const nodesOff = 64;
  const strOff = nodesOff + nodes.length * 48;
  const totalLen = strOff + strCursor + 4;
  const buf = new ArrayBuffer(totalLen);
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);

  u8[0] = 0x50; u8[1] = 0x50; u8[2] = 0x4c; u8[3] = 0x45; // "PPLE"
  dv.setUint16(4, 1, true);
  dv.setUint16(6, 1, true); // kind = 1 (epoch node shard)
  dv.setUint32(8, nodes.length, true);
  dv.setUint32(12, epoch, true);
  dv.setUint32(16, nodesOff, true);
  dv.setUint32(20, strOff, true);
  dv.setUint32(24, strCursor, true);
  dv.setUint32(28, 0, true); // reserved = 0
  u8.set(crypto.createHash('sha256').update(`shard-${epoch}`).digest(), 32);

  for (let i = 0; i < nodes.length; i++) {
    const nd = nodes[i];
    const base = nodesOff + i * 48;
    dv.setBigUint64(base + 0, BigInt(nd.episodeId ?? 1), true);
    dv.setUint32(base + 8, nd.nodeId ?? i, true);
    dv.setUint32(base + 12, nd.parentId ?? 0xffffffff, true);
    dv.setUint32(base + 16, nodeStrs[i].off, true);
    dv.setUint16(base + 20, nodeStrs[i].len, true);
    dv.setUint16(base + 22, nd.flags ?? 1, true);
    dv.setFloat32(base + 24, nd.score ?? 0.9, true);
    dv.setUint32(base + 28, nd.elapsedMs ?? 120, true);
  }

  let p = strOff;
  for (const ch of strChunks) {
    u8.set(ch, p);
    p += ch.length;
  }
  const crc = ieeeCrc32(u8.subarray(0, totalLen - 4));
  dv.setUint32(totalLen - 4, crc, true);
  return u8;
}

function runValidatePple(e, u8) {
  const ptr = e.scratch_ptr(Math.max(1, u8.length));
  assert.ok(ptr > 0, 'scratch_ptr must succeed');
  new Uint8Array(e.memory.buffer, ptr, u8.length).set(u8);
  return e.validate_pple(u8.length);
}

test('edge.wasm validate_pple accepts valid split PPLE v1 index and epoch shards', async () => {
  const e = await loadEdgeWasm();
  assert.equal(typeof e.validate_pple, 'function');

  const idx = buildPpleIndex({
    episodes: [
      { id: 1, epoch: 1, target: 'PhysProof.Analysis.UnboundedOperator.StonesTheorem', cu: 0.011 },
      { id: 2, epoch: 1, target: 'PhysProof.Physics.Classical.Symplectic.Integrators', cu: 0.012 },
    ],
    cells: [{ cellId: 0, bestEpIdx: 1, fitness: 0.95, novelty: 0.8, label: 'L6-pure-kernel' }],
  });
  assert.equal(runValidatePple(e, idx), 0, 'Valid PPLE v1 index must return 0');

  const emptyIdx = buildPpleIndex({ episodes: [], cells: [] });
  assert.equal(runValidatePple(e, emptyIdx), 0, 'Empty valid PPLE v1 index must return 0');

  const shard = buildPpleShard({
    epoch: 1,
    nodes: [
      { episodeId: 1, nodeId: 0, parentId: 0xffffffff, summary: 'root: StonesTheorem' },
      { episodeId: 1, nodeId: 1, parentId: 0, summary: 'leaf: grind + kernel ok' },
    ],
  });
  assert.equal(runValidatePple(e, shard), 0, 'Valid PPLE v1 epoch shard must return 0');
});

test('edge.wasm validate_pple rejects malformed headers, OOB tables, bad CRC32, invalid UTF-8, and fuzz mutations', async () => {
  const e = await loadEdgeWasm();
  const baseIdx = buildPpleIndex({
    episodes: [{ id: 1, target: 'PhysProof.TargetA' }],
    cells: [{ cellId: 0, bestEpIdx: 0, label: 'cellA' }],
  });

  // 1. Too small (< 68B)
  assert.equal(runValidatePple(e, baseIdx.slice(0, 67)), 1);

  // 2. Bad magic
  const badMagic = baseIdx.slice();
  badMagic[3] = 0x58;
  assert.equal(runValidatePple(e, badMagic), 2);

  // 3. Bad version / kind
  const badVer = baseIdx.slice();
  new DataView(badVer.buffer).setUint16(4, 2, true);
  assert.equal(runValidatePple(e, badVer), 3);

  const badKind = baseIdx.slice();
  new DataView(badKind.buffer).setUint16(6, 9, true);
  assert.equal(runValidatePple(e, badKind), 3);

  // 8. Flipped payload byte without updating CRC32
  const badCrc = baseIdx.slice();
  badCrc[40] ^= 0x01;
  assert.equal(runValidatePple(e, badCrc), 8);

  // Helper to re-seal CRC32 after structural corruption
  const reseal = (arr) => {
    const dv = new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
    dv.setUint32(arr.length - 4, ieeeCrc32(arr.subarray(0, arr.length - 4)), true);
    return arr;
  };

  // 4. Misaligned ep_off
  const badAlign = baseIdx.slice();
  new DataView(badAlign.buffer).setUint32(16, 66, true);
  assert.equal(runValidatePple(e, reseal(badAlign)), 4);

  // 5. cells_off overlapping episodes
  const badCellsOff = baseIdx.slice();
  new DataView(badCellsOff.buffer).setUint32(20, 64, true);
  assert.equal(runValidatePple(e, reseal(badCellsOff)), 5);

  // 6. String pool trailing size mismatch
  const badStrLen = baseIdx.slice();
  new DataView(badStrLen.buffer).setUint32(28, 1, true);
  assert.equal(runValidatePple(e, reseal(badStrLen)), 6);

  // 7. best_episode_idx out of bounds
  const badBestEp = baseIdx.slice();
  const cellsOff = new DataView(badBestEp.buffer).getUint32(20, true);
  new DataView(badBestEp.buffer).setUint32(cellsOff + 4, 99, true);
  assert.equal(runValidatePple(e, reseal(badBestEp)), 7);

  // 7b. Record string slice OOB
  const badStrSlice = baseIdx.slice();
  new DataView(badStrSlice.buffer).setUint16(64 + 24, 9999, true);
  assert.equal(runValidatePple(e, reseal(badStrSlice)), 7);

  // 9. Invalid UTF-8 in string pool
  const badUtf8 = baseIdx.slice();
  const strOff = new DataView(badUtf8.buffer).getUint32(24, true);
  badUtf8[strOff] = 0xff;
  assert.equal(runValidatePple(e, reseal(badUtf8)), 9);

  // Deterministic fuzz: 200 pseudo-random malformed buffers must NEVER trap Wasm and must return non-zero
  let seed = 0x1337c0de;
  const nextByte = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed & 0xff;
  };
  for (let trial = 0; trial < 200; trial++) {
    const len = 68 + (nextByte() % 200);
    const fuzz = new Uint8Array(len);
    for (let i = 0; i < len; i++) fuzz[i] = nextByte();
    if (trial % 2 === 0) {
      fuzz[0] = 0x50; fuzz[1] = 0x50; fuzz[2] = 0x4c; fuzz[3] = 0x45;
      fuzz[4] = 1; fuzz[5] = 0; fuzz[6] = trial % 4 === 0 ? 0 : 1; fuzz[7] = 0;
      reseal(fuzz);
    }
    const rc = runValidatePple(e, fuzz);
    assert.notEqual(rc, 0, `Random fuzz trial ${trial} unexpectedly returned 0`);
  }
});

test('Gate 0 P0-C source invariants: fail-closed auth, ALLOWED_ROOMS, LIMIT 50, immutable runs, air-gapped engine-attest', () => {
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const roomSrc = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  const attestYml = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'engine-attest.yml'), 'utf8');

  assert.ok(
    workerSrc.includes("ALLOWED_ROOMS = new Set(['main', 'lean-os', 'soc', 'control', 'engine', 'lab']"),
    'ALLOWED_ROOMS must restrict strictly to the 6 canonical rooms (main, lean-os, soc, control, engine, lab)'
  );
  assert.ok(workerSrc.includes('if (!expected) return false;'), 'isAuthorizedSyncBypass must fail closed');
  assert.ok(workerSrc.includes('ENGINE_INGEST_TOKEN'), 'worker must enforce room-scoped ENGINE_INGEST_TOKEN');
  assert.ok(workerSrc.includes("crypto.subtle.verify('Ed25519'"), 'worker must verify Ed25519 via workerd WebCrypto');
  assert.ok(workerSrc.includes("env.LIVE_TRACE.getByName('engine').syncArchiveToR2('engine', true)"), 'engine room must be registered in archive/flush');
  assert.ok(!roomSrc.includes('reset_run'), 'dead reset_run field must be removed');
  assert.ok(roomSrc.includes("WHERE build_runs.status NOT IN ('completed', 'failed')"), 'ON CONFLICT must lock terminal runs');
  assert.ok(roomSrc.includes('MAX_RUN_SUMMARIES = 50'), 'readAllRunSummaries must be capped at LIMIT 50');
  assert.ok(roomSrc.includes('prev_sha256'), 'R2 archive chunks must be SHA-256 hash chained');
  assert.ok(attestYml.includes('environment: engine-attest'), 'Stage-2 workflow must target protected engine-attest Environment');
  assert.ok(attestYml.includes('command -v lean'), 'Stage-2 workflow must assert zero Lean binaries on runner');
  assert.ok(attestYml.includes('node scripts/engine_attest.mjs'), 'Stage-2 workflow must run scripts/engine_attest.mjs');
  assert.ok(
    attestYml.includes('steps.attest.outputs.upload_paths') &&
      attestYml.includes("steps.attest.outputs.receipt_written == 'true'"),
    'Stage-2 upload-artifact step must consume validated multiline upload_paths output'
  );
  assert.ok(!attestYml.includes('path.basename'), 'Stage-2 workflow must never derive R2 target keys from path.basename');
  const usesMatches = [...attestYml.matchAll(/^\s*uses:\s*([^\s#]+)/gm)];
  assert.ok(usesMatches.length >= 4, 'Stage-2 workflow must declare SHA-pinned GitHub Actions');
  for (const [, actionRef] of usesMatches) {
    assert.match(actionRef, /@[0-9a-f]{40}$/, `Action '${actionRef}' in engine-attest.yml must be 40-char SHA-pinned`);
  }
});

async function verifyWebCryptoEd25519(pubRawHex, sigHex, payloadBytes) {
  const pubKey = await crypto.subtle.importKey(
    'raw',
    Buffer.from(pubRawHex, 'hex'),
    'Ed25519',
    false,
    ['verify']
  );
  return crypto.subtle.verify('Ed25519', pubKey, Buffer.from(sigHex, 'hex'), payloadBytes);
}

test('Stage-2 engine_attest derivePpleTargetFile & parseArtifactPaths enforce wire-format R2 keys and workspace confinement', () => {
  // Real dry-run Wave 2 rolling index with non-canonical local filename must map to canonical engine/engine.bin
  const wave2DryRun = fs.readFileSync(path.join(ROOT, 'fixtures', 'pple_v1_wave2_dry_run_engine.bin'));
  assert.deepEqual(derivePpleTargetFile(wave2DryRun), {
    version: 1,
    kind: 0,
    epochId: null,
    targetFile: 'engine/engine.bin',
  });

  // Synthesized kind=0 index -> engine/engine.bin
  const idx = buildPpleIndex({ episodes: [{ id: 1, epoch: 1 }], cells: [{ cellId: 0, bestEpIdx: 0 }] });
  assert.deepEqual(derivePpleTargetFile(idx), {
    version: 1,
    kind: 0,
    epochId: null,
    targetFile: 'engine/engine.bin',
  });

  // Synthesized kind=1 shards -> engine/engine-nodes-<epoch>.bin matching Worker regex [0-9]{1,8}
  for (const epoch of [1, 42, 99_999_999]) {
    const shard = buildPpleShard({ epoch, nodes: [{ episodeId: 1, nodeId: 0 }] });
    assert.deepEqual(derivePpleTargetFile(shard), {
      version: 1,
      kind: 1,
      epochId: epoch,
      targetFile: `engine/engine-nodes-${epoch}.bin`,
    });
  }

  // Out-of-range epoch_id (> 8 digits, rejected by Worker regex) must fail closed
  const badEpochShard = buildPpleShard({ epoch: 100_000_000, nodes: [] });
  assert.throws(() => derivePpleTargetFile(badEpochShard), /out-of-range R2 target/);

  // Bad magic / version / kind / size must fail closed
  assert.throws(() => derivePpleTargetFile(new Uint8Array(67)), /too small/);
  const badMagic = idx.slice();
  badMagic[0] = 0x58;
  assert.throws(() => derivePpleTargetFile(badMagic), /Invalid PPLE v1 magic/);
  const badVer = idx.slice();
  new DataView(badVer.buffer).setUint16(4, 2, true);
  assert.throws(() => derivePpleTargetFile(badVer), /Unsupported PPLE version/);
  const badKind = idx.slice();
  new DataView(badKind.buffer).setUint16(6, 2, true);
  assert.throws(() => derivePpleTargetFile(badKind), /Unsupported PPLE v1 kind/);

  // Multi-artifact path parser: empty, single, comma-separated with whitespace
  assert.deepEqual(parseArtifactPaths('', ROOT), []);
  assert.deepEqual(parseArtifactPaths('   ', ROOT), []);
  const multi = parseArtifactPaths(' fixtures/engine.bin , fixtures/engine-nodes-1.bin ', ROOT);
  assert.deepEqual(
    multi.map((p) => p.relativePath),
    ['fixtures/engine.bin', 'fixtures/engine-nodes-1.bin']
  );

  // Path traversal, absolute paths, drive letters, backslashes, control chars, globs, empty segments, duplicates MUST fail closed
  for (const bad of [
    '../secret.bin',
    'fixtures/../../etc/passwd',
    'fixtures/../engine.bin',
    '/etc/passwd',
    'D:/outside/engine.bin',
    'fixtures\\engine.bin',
    '-fixtures/engine.bin',
    'fixtures/a.bin\nfixtures/b.bin',
    'fixtures/*.bin',
    'fixtures/engine.bin,',
    ',fixtures/engine.bin',
    'fixtures/engine.bin,,fixtures/engine-nodes-1.bin',
    'fixtures/engine.bin,fixtures/engine.bin',
    '.',
  ]) {
    assert.throws(() => parseArtifactPaths(bad, ROOT), `Expected parseArtifactPaths to reject '${bad}'`);
  }
});

test('Stage-2 engine_attest end-to-end: single dry-run, multi-artifact live PUT order, WebCrypto Ed25519 parity & fail-closed collisions', async () => {
  const { privateKey } = crypto.generateKeyPairSync('ed25519');
  const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const fakeSha = 'a'.repeat(40);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'physproof-attest-test-'));

  try {
    const stagedDir = path.join(tmpDir, 'fixtures');
    fs.mkdirSync(stagedDir, { recursive: true });

    // Copy real Wave 2 dry-run rolling index under its non-canonical filename
    const wave2Bytes = fs.readFileSync(path.join(ROOT, 'fixtures', 'pple_v1_wave2_dry_run_engine.bin'));
    fs.writeFileSync(path.join(stagedDir, 'pple_v1_wave2_dry_run_engine.bin'), wave2Bytes);

    // 1. Single-artifact DRY_RUN=true preserves backward-compatible receipt + emits GITHUB_OUTPUT/SUMMARY
    const ghOut1 = path.join(tmpDir, 'gh_out_1.txt');
    const ghSum1 = path.join(tmpDir, 'gh_sum_1.md');
    let fetchCalls = 0;
    const res1 = await runEngineAttest({
      workspaceRoot: tmpDir,
      edgeWasmPath: EDGE_WASM_PATH,
      kernelWasmPath: KERNEL_WASM_PATH,
      log: () => {},
      fetchImpl: async () => {
        fetchCalls += 1;
        throw new Error('fetch must never be called during DRY_RUN=true');
      },
      env: {
        TARGET_SHA: fakeSha,
        PPLE_PATH: 'fixtures/pple_v1_wave2_dry_run_engine.bin',
        DRY_RUN: 'true',
        RUN_ID: '1001',
        RUN_ATTEMPT: '1',
        ENGINE_ATTEST_ED25519_PRIVKEY: privPem,
        GITHUB_OUTPUT: ghOut1,
        GITHUB_STEP_SUMMARY: ghSum1,
      },
    });
    assert.equal(fetchCalls, 0);
    assert.equal(res1.status, 'dry_run_signed');
    const receipt1 = JSON.parse(fs.readFileSync(path.join(tmpDir, 'engine-attest-receipt.json'), 'utf8'));
    assert.equal(receipt1.schema, 'pple-attestation-receipt/v1');
    assert.equal(receipt1.dry_run, true);
    assert.equal(receipt1.r2_published, false);
    assert.equal(receipt1.artifact_count, 1);
    assert.equal(receipt1.pple_artifact_path, 'fixtures/pple_v1_wave2_dry_run_engine.bin');
    assert.equal(receipt1.r2_target_file, 'engine/engine.bin');
    assert.equal(receipt1.pple_bytes, wave2Bytes.length);
    assert.equal(receipt1.edge_wasm_validate_pple, 0);
    assert.equal(receipt1.ed25519_self_verified, true);
    assert.equal(receipt1.artifacts.length, 1);
    assert.equal(receipt1.artifacts[0].r2_target_file, 'engine/engine.bin');
    assert.equal(
      await verifyWebCryptoEd25519(receipt1.ed25519_pubkey_hex, receipt1.ed25519_sig_hex, wave2Bytes),
      true,
      'Ed25519 signature must verify identically under workerd-compatible WebCrypto'
    );
    const outText1 = fs.readFileSync(ghOut1, 'utf8');
    assert.ok(outText1.includes('receipt_written=true'));
    assert.ok(outText1.includes('engine-attest-receipt.json\nfixtures/pple_v1_wave2_dry_run_engine.bin\n'));
    assert.ok(fs.readFileSync(ghSum1, 'utf8').includes('Dry-Run Attestation Receipt'));

    // 2. Multi-artifact live publish (DRY_RUN=false): arbitrary filenames -> header-derived canonical keys,
    //    leaf epoch shard (kind=1) uploaded BEFORE root rolling index (kind=0)
    const idxBytes = buildPpleIndex({
      episodes: [{ id: 1, epoch: 1, target: 'PhysProof.Wave2.Index' }],
      cells: [{ cellId: 0, bestEpIdx: 0, label: 'L6-wave2' }],
    });
    const shardBytes = buildPpleShard({
      epoch: 1,
      nodes: [
        { episodeId: 1, nodeId: 0, parentId: 0xffffffff, summary: 'root: wave2' },
        { episodeId: 1, nodeId: 1, parentId: 0, summary: 'leaf: kernel ok' },
      ],
    });
    fs.writeFileSync(path.join(stagedDir, 'custom_index_name.bin'), idxBytes);
    fs.writeFileSync(path.join(stagedDir, 'custom_shard_name.bin'), shardBytes);

    const ghOut2 = path.join(tmpDir, 'gh_out_2.txt');
    const ghSum2 = path.join(tmpDir, 'gh_sum_2.md');
    const puts = [];
    const res2 = await runEngineAttest({
      workspaceRoot: tmpDir,
      edgeWasmPath: EDGE_WASM_PATH,
      kernelWasmPath: KERNEL_WASM_PATH,
      log: () => {},
      fetchImpl: async (url, init) => {
        puts.push({
          url,
          method: init.method,
          headers: init.headers,
          body: Buffer.from(init.body),
        });
        return new Response(JSON.stringify({ ok: true, file: init.headers['X-PhysProof-File'] }), { status: 200 });
      },
      env: {
        TARGET_SHA: fakeSha,
        PPLE_PATH: 'fixtures/custom_index_name.bin, fixtures/custom_shard_name.bin',
        DRY_RUN: 'false',
        RUN_ID: '1002',
        RUN_ATTEMPT: '1',
        ENGINE_ATTEST_ED25519_PRIVKEY: privPem,
        SYNC_TOKEN: 'test-sync-token',
        SYNC_URL: 'https://physproof.thisness.us/',
        GITHUB_OUTPUT: ghOut2,
        GITHUB_STEP_SUMMARY: ghSum2,
      },
    });
    assert.equal(res2.status, 'published');
    assert.equal(puts.length, 2);
    assert.deepEqual(
      puts.map((p) => p.headers['X-PhysProof-File']),
      ['engine/engine-nodes-1.bin', 'engine/engine.bin'],
      'Sequential PUTs must upload leaf epoch shard (kind=1) before rolling index (kind=0) using header-derived keys'
    );
    const receipt2 = JSON.parse(fs.readFileSync(path.join(tmpDir, 'engine-attest-receipt.json'), 'utf8'));
    assert.equal(receipt2.r2_published, true);
    assert.equal(receipt2.artifact_count, 2);
    assert.equal(receipt2.pple_artifact_path, undefined, 'Multi-artifact receipt omits single-file alias fields');
    assert.deepEqual(
      receipt2.artifacts.map((a) => [a.pple_artifact_path, a.r2_target_file, a.pple_kind, a.pple_epoch_id, a.r2_published]),
      [
        ['fixtures/custom_index_name.bin', 'engine/engine.bin', 0, null, true],
        ['fixtures/custom_shard_name.bin', 'engine/engine-nodes-1.bin', 1, 1, true],
      ]
    );
    for (const p of puts) {
      assert.equal(p.url, 'https://physproof.thisness.us/');
      assert.equal(p.method, 'PUT');
      assert.equal(p.headers.Authorization, 'Bearer test-sync-token');
      assert.equal(p.headers['X-PhysProof-Sha'], fakeSha);
      assert.equal(
        await verifyWebCryptoEd25519(receipt2.ed25519_pubkey_hex, p.headers['X-PhysProof-Ed25519-Sig'], p.body),
        true,
        `PUT signature for ${p.headers['X-PhysProof-File']} must verify via WebCrypto`
      );
    }
    const outText2 = fs.readFileSync(ghOut2, 'utf8');
    assert.ok(
      outText2.includes(
        'engine-attest-receipt.json\nfixtures/custom_index_name.bin\nfixtures/custom_shard_name.bin\n'
      )
    );

    // 3. Duplicate canonical targetFile collision (two distinct kind=0 files) MUST fail BEFORE any PUT
    let collisionPuts = 0;
    await assert.rejects(
      () =>
        runEngineAttest({
          workspaceRoot: tmpDir,
          edgeWasmPath: EDGE_WASM_PATH,
          kernelWasmPath: KERNEL_WASM_PATH,
          log: () => {},
          fetchImpl: async () => {
            collisionPuts += 1;
            return new Response('ok', { status: 200 });
          },
          env: {
            TARGET_SHA: fakeSha,
            PPLE_PATH: 'fixtures/pple_v1_wave2_dry_run_engine.bin,fixtures/custom_index_name.bin',
            DRY_RUN: 'false',
            ENGINE_ATTEST_ED25519_PRIVKEY: privPem,
            SYNC_TOKEN: 'test-sync-token',
            SYNC_URL: 'https://physproof.thisness.us',
          },
        }),
      /Duplicate R2 targetFile 'engine\/engine\.bin' collision/
    );
    assert.equal(collisionPuts, 0);

    // 4. Corrupt second artifact MUST fail via edge.wasm BEFORE any PUT executes
    const badShard = shardBytes.slice();
    badShard[40] ^= 0x01; // breaks CRC32 (code=8)
    fs.writeFileSync(path.join(stagedDir, 'corrupt_shard.bin'), badShard);
    let corruptPuts = 0;
    await assert.rejects(
      () =>
        runEngineAttest({
          workspaceRoot: tmpDir,
          edgeWasmPath: EDGE_WASM_PATH,
          kernelWasmPath: KERNEL_WASM_PATH,
          log: () => {},
          fetchImpl: async () => {
            corruptPuts += 1;
            return new Response('ok', { status: 200 });
          },
          env: {
            TARGET_SHA: fakeSha,
            PPLE_PATH: 'fixtures/custom_index_name.bin,fixtures/corrupt_shard.bin',
            DRY_RUN: 'false',
            ENGINE_ATTEST_ED25519_PRIVKEY: privPem,
            SYNC_TOKEN: 'test-sync-token',
            SYNC_URL: 'https://physproof.thisness.us',
          },
        }),
      /validate_pple rejected 'fixtures\/corrupt_shard\.bin' with code=8/
    );
    assert.equal(corruptPuts, 0);

    // 5. Dry-run without signing key validates all artifacts cleanly and marks receipt_written=false
    const ghOut3 = path.join(tmpDir, 'gh_out_3.txt');
    const res3 = await runEngineAttest({
      workspaceRoot: tmpDir,
      edgeWasmPath: EDGE_WASM_PATH,
      kernelWasmPath: KERNEL_WASM_PATH,
      log: () => {},
      env: {
        TARGET_SHA: fakeSha,
        PPLE_PATH: 'fixtures/custom_index_name.bin,fixtures/custom_shard_name.bin',
        DRY_RUN: 'true',
        GITHUB_OUTPUT: ghOut3,
      },
    });
    assert.equal(res3.status, 'dry_run_unsigned');
    assert.equal(res3.validatedCount, 2);
    assert.ok(fs.readFileSync(ghOut3, 'utf8').includes('receipt_written=false'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Gate 0 P0-B check_lean_hygiene.py negative controls & dot-safe FormalizationManifest check', () => {
  const py = path.join(ROOT, 'scripts', 'check_lean_hygiene.py');
  const out = execFileSync(
    'python',
    [
      '-c',
      `
import importlib.util, collections, sys
spec = importlib.util.spec_from_file_location('h', r'${py.replace(/\\/g, '\\\\')}')
h = importlib.util.module_from_spec(spec); sys.modules['h'] = h; spec.loader.exec_module(h)

# 1. FormalizationManifest backtick literal must NOT false-positive
v = collections.defaultdict(list)
h.check_file(
    'PhysProof/Util/FormalizationManifest.lean',
    '/-! Manifest. -/\\ndef f (n : Name) := n == \`Lean.ofReduceBool || n == \`Lean.trustCompiler\\n',
    set(),
    v,
)
assert not v['escape_hatch'], f'Unexpected FP: {v}'

# 2. Live escape hatches MUST fail closed (incl. dot-qualified, Char/raw-string lexer tricks & nested attrs)
for sample in [
    'theorem t : True := by bv_decide',
    'def x := Lean.ofReduceBool',
    'def y := ofReduceNat',
    'def z := Environment.addDeclCore (doCheck := false)',
    'def z2 := env.addDeclCore 0 d none false',
    'def s := setEnv env',
    'def s2 := MonadEnv.setEnv env',
    'def m := modifyEnv f',
    'def m2 := MonadEnv.modifyEnv f',
    'def a := sorryAx Prop false',
    'add_aesop_rules unsafe ; unsafe def pwn := 0',
    '@[aesop safe [apply], extern "system"] opaque badExt : Nat',
    'def q : Char := \\'\"\\' -- \" /-\\nunsafe def hiddenAfterChar : Nat := 0\\n-- -/',
    'def rs := r#\"\\\\\"#\\nunsafe def hiddenAfterRaw : Nat := 0',
    'def e := mkEmptyEnvironment',
    'def k := Kernel.Environment.addDecl e {} d',
    'def k2 := env.toKernelEnv',
    'def initHook := Lean.enableInitializersExecution',
]:
    v2 = collections.defaultdict(list)
    h.check_file('PhysProof/Target/Test.lean', '/-! T. -/\\n' + sample + '\\n', set(), v2)
    assert v2['escape_hatch'], f'Missed escape hatch: {sample}'

# 2b. Empty-environment \`prelude\` header directives (lean4#17202) MUST fail closed
for prelude_src in [
    'prelude\\n/-! T. -/\\ninductive Bool.true.{u} : Type (u + 1)\\n',
    '/-! T. -/\\nprelude\\ninductive Bool.true.{u} : Type (u + 1)\\n',
    'module prelude\\n/-! T. -/\\ninductive Bool.true.{u} : Type (u + 1)\\n',
]:
    v2b = collections.defaultdict(list)
    h.check_file('PhysProof/Target/Test.lean', prelude_src, set(), v2b)
    assert v2b['escape_hatch'], f'Missed prelude escape hatch: {prelude_src!r}'

# 3. Non-TCB run_elab / initialize / elab / #eval / IO. (incl. _root_.IO., guillemets, s! interp) MUST fail closed
for sample in [
    'run_elab do pure ()',
    'initialize x : IO.Ref Nat ← IO.mkRef 0',
    'def sneak := _root_.IO.Process.run { cmd := \"sh\" }',
    'def sneak2 := «IO».«Process».run { cmd := \"sh\" }',
    'def sneak3 := do pure s!\"{← IO.mkRef 0}\"',
    'elab \"pwn\" : command => pure ()',
    '#eval (1 + 1)',
]:
    v3 = collections.defaultdict(list)
    h.check_file('PhysProof/Target/Test.lean', '/-! T. -/\\n' + sample + '\\n', set(), v3)
    assert v3['non_tcb_meta_io'], f'Missed non-TCB meta/IO: {sample}'

# 4. Leading '-' filename injection MUST raise ValueError
try:
    h.is_immutable_path('--help')
    raise AssertionError('Expected --help path to fail closed')
except ValueError:
    pass

# 4. IMMUTABLE_PATHS must catch GapCorrectness*, Linter, TRUST.md, lakefile.toml, .github/*
for p in [
    'PhysProof/Foundations/ItFromBit/GapCorrectnessFrames.lean',
    'PhysProof/Validation/RootGates.lean',
    'PhysProof/Linter.lean',
    'TRUST.md',
    'lakefile.toml',
    '.github/workflows/hygiene-gate.yml',
]:
    assert h.is_immutable_path(p), f'Expected immutable: {p}'
print('HYGIENE_SELF_TESTS_OK')
      `,
    ],
    { encoding: 'utf8' }
  );
  assert.ok(out.includes('HYGIENE_SELF_TESTS_OK'));
});
