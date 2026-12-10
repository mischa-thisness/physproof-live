import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const EDGE_WASM_PATH = path.join(ROOT, 'src', 'edge.wasm');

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
    workerSrc.includes("ALLOWED_ROOMS = new Set(['main', 'lean-os', 'soc', 'control', 'engine']"),
    'ALLOWED_ROOMS must restrict strictly to the 5 canonical rooms (main, lean-os, soc, control, engine)'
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
]:
    v2 = collections.defaultdict(list)
    h.check_file('PhysProof/Target/Test.lean', '/-! T. -/\\n' + sample + '\\n', set(), v2)
    assert v2['escape_hatch'], f'Missed escape hatch: {sample}'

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
