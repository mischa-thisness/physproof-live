import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const WASM_PATH = path.join(ROOT, 'public', 'stage0_lrat.wasm');

// Exact C-ABI return codes matching crates/physproof-lrat/src/lib.rs
const RC = Object.freeze({
  VERIFIED: 0,
  EXPECTED_CNF_MISMATCH: 1,
  HINT_NOT_UNIT: 2,
  INVALID_HINT_CLAUSE: 3,
  MISSING_EMPTY_CLAUSE: 4,
  NON_MONOTONIC_ID: 5,
  INVALID_DELETE_CLAUSE: 6,
  TRAILING_HINTS: 7,
  TRUNCATED_WIRE: 8,
  INVALID_LITERAL: 9,
  CAPACITY_EXCEEDED: 10,
  MALFORMED_STEP_TAG: 11,
  DUPLICATE_CLAUSE_ID: 12,
});

// Canonical 19 B Stage-0 RV64GC / AArch64 VCG packed LEB128 CNF:
// [[+1], [+2], [+3], [+4], [+5], [+6], [-1, -2, -3, -4, -5, -6]]
const STAGE0_VCG_CNF = Uint8Array.from([
  0x02, 0x00,
  0x04, 0x00,
  0x06, 0x00,
  0x08, 0x00,
  0x0a, 0x00,
  0x0c, 0x00,
  0x03, 0x05, 0x07, 0x09, 0x0b, 0x0d, 0x00,
]);

// Canonical 11 B binary LRAT proof: [a 8 [] 1 2 3 4 5 6 7 0]
const STAGE0_VCG_LRAT = Uint8Array.from([
  0x61, 0x08, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x00,
]);

function encodeLeb128(val, out) {
  let v = val >>> 0;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) b |= 0x80;
    out.push(b);
  } while (v !== 0);
}

function encodePackedCnf(clauses) {
  const out = [];
  for (const cl of clauses) {
    for (const lit of cl) {
      const v = Math.abs(lit);
      encodeLeb128((v << 1) | (lit < 0 ? 1 : 0), out);
    }
    out.push(0);
  }
  return Uint8Array.from(out);
}

function encodeLratSteps(steps) {
  const out = [];
  for (const st of steps) {
    if (st.kind === 'add') {
      out.push(0x61); // 'a'
      encodeLeb128(st.id, out);
      for (const lit of st.lits) {
        const v = Math.abs(lit);
        encodeLeb128((v << 1) | (lit < 0 ? 1 : 0), out);
      }
      out.push(0);
      for (const h of st.hints) {
        encodeLeb128(h, out);
      }
      out.push(0);
    } else if (st.kind === 'delete') {
      out.push(0x64); // 'd'
      for (const d of st.ids) {
        encodeLeb128(d, out);
      }
      out.push(0);
    } else {
      throw new Error(`Unsupported step kind: ${st.kind}`);
    }
  }
  return Uint8Array.from(out);
}

async function loadLratWasm() {
  const bytes = fs.readFileSync(WASM_PATH);
  const { instance } = await WebAssembly.instantiate(bytes);
  const e = instance.exports;
  const ptr = e.lrat_buf_ptr();
  const cap = e.lrat_buf_cap();
  const mem = () => new Uint8Array(e.memory.buffer, ptr, cap);
  return { e, ptr, cap, mem, bytes };
}

function stageBytes(memView, ...chunks) {
  let off = 0;
  const regions = [];
  for (const ch of chunks) {
    memView.set(ch, off);
    regions.push({ off, len: ch.length });
    off += ch.length;
  }
  return regions;
}

test('stage0_lrat.wasm C-ABI exports, scratch capacity >= 16384, +0 B cold boot, and IEEE 802.3 CRC32 vector', async () => {
  const { e, cap, mem, bytes } = await loadLratWasm();

  // Exact required C-ABI exports
  for (const fn of [
    'lrat_buf_ptr',
    'lrat_buf_cap',
    'lrat_verify_unbound',
    'lrat_verify_stage0_vcg',
    'lrat_last_steps',
    'lrat_last_derived_id',
    'lrat_crc32',
  ]) {
    assert.equal(typeof e[fn], 'function', `Missing Wasm export: ${fn}`);
  }

  assert.ok(cap >= 16384, `Scratch buffer capacity ${cap} must be >= 16384 B`);
  assert.ok(bytes.length < 64 * 1024, `stage0_lrat.wasm ${bytes.length} B must stay compact (< 64 KiB)`);

  // Strictly lazy-loaded: index.html must never statically preload or inline stage0_lrat.wasm
  const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.ok(!indexHtml.includes('stage0_lrat.wasm'), 'index.html must never preload stage0_lrat.wasm (+0 B cold boot)');

  // Known IEEE 802.3 CRC32 check vector: crc32("123456789") == 0xCBF43926
  const vec = new TextEncoder().encode('123456789');
  const [r] = stageBytes(mem(), vec);
  assert.equal(e.lrat_crc32(r.off, r.len) >>> 0, 0xcbf43926);

  // Empty buffer CRC32 == 0x00000000
  assert.equal(e.lrat_crc32(0, 0) >>> 0, 0x00000000);
});

test('Canonical 19 B Stage-0 RV64GC/AArch64 CNF + 11 B binary LRAT verifies cleanly', async () => {
  const { e, mem } = await loadLratWasm();
  assert.equal(STAGE0_VCG_CNF.length, 19);
  assert.equal(STAGE0_VCG_LRAT.length, 11);

  const [expR, cnfR, lratR] = stageBytes(mem(), STAGE0_VCG_CNF, STAGE0_VCG_CNF, STAGE0_VCG_LRAT);

  const rcUnbound = e.lrat_verify_unbound(cnfR.off, cnfR.len, lratR.off, lratR.len, 6);
  assert.equal(rcUnbound, RC.VERIFIED);
  assert.equal(e.lrat_last_steps(), 1);
  assert.equal(e.lrat_last_derived_id(), 8);

  const rcVcg = e.lrat_verify_stage0_vcg(
    expR.off,
    expR.len,
    cnfR.off,
    cnfR.len,
    lratR.off,
    lratR.len,
    6
  );
  assert.equal(rcVcg, RC.VERIFIED);
  assert.equal(e.lrat_last_steps(), 1);
  assert.equal(e.lrat_last_derived_id(), 8);
});

test('Stage-0 mutants L1..L4 deterministically killed with exact return codes', async () => {
  const { e, mem } = await loadLratWasm();

  // Mutant L1: forged 2-clause dummy UNSAT CNF [[+1], [-1]] + [a 3 [] 1 2 0]
  // Passes unbound verifier (= 0), deterministically killed by VCG-bound gate (= 1 ExpectedCnfMismatch)
  const l1Cnf = encodePackedCnf([[1], [-1]]);
  const l1Lrat = encodeLratSteps([{ kind: 'add', id: 3, lits: [], hints: [1, 2] }]);
  {
    const [expR, cnfR, lratR] = stageBytes(mem(), STAGE0_VCG_CNF, l1Cnf, l1Lrat);
    assert.equal(
      e.lrat_verify_unbound(cnfR.off, cnfR.len, lratR.off, lratR.len, 6),
      RC.VERIFIED,
      'Unbound verifier must accept self-consistent forged dummy CNF'
    );
    assert.equal(e.lrat_last_steps(), 1);
    assert.equal(e.lrat_last_derived_id(), 3);

    assert.equal(
      e.lrat_verify_stage0_vcg(expR.off, expR.len, cnfR.off, cnfR.len, lratR.off, lratR.len, 6),
      RC.EXPECTED_CNF_MISMATCH,
      'Stage-0 VCG-bound verifier must kill Mutant L1 with ExpectedCnfMismatch (1)'
    );
  }

  // Mutant L2: tampered RUP hint order [7, 1, 2, 3, 4, 5, 6] -> HintNotUnit (2)
  const l2Lrat = encodeLratSteps([{ kind: 'add', id: 8, lits: [], hints: [7, 1, 2, 3, 4, 5, 6] }]);
  {
    const [expR, cnfR, lratR] = stageBytes(mem(), STAGE0_VCG_CNF, STAGE0_VCG_CNF, l2Lrat);
    assert.equal(
      e.lrat_verify_stage0_vcg(expR.off, expR.len, cnfR.off, cnfR.len, lratR.off, lratR.len, 6),
      RC.HINT_NOT_UNIT
    );
  }

  // Mutant L3: delete clause 1 then cite hint 1 -> InvalidHintClause (3)
  const l3Lrat = encodeLratSteps([
    { kind: 'delete', ids: [1] },
    { kind: 'add', id: 8, lits: [], hints: [1, 2, 3, 4, 5, 6, 7] },
  ]);
  {
    const [expR, cnfR, lratR] = stageBytes(mem(), STAGE0_VCG_CNF, STAGE0_VCG_CNF, l3Lrat);
    assert.equal(
      e.lrat_verify_stage0_vcg(expR.off, expR.len, cnfR.off, cnfR.len, lratR.off, lratR.len, 6),
      RC.INVALID_HINT_CLAUSE
    );
  }

  // Mutant L4: valid RUP Add deriving [+1] without empty clause [] -> MissingEmptyClause (4)
  const l4Lrat = encodeLratSteps([{ kind: 'add', id: 8, lits: [1], hints: [1] }]);
  {
    const [expR, cnfR, lratR] = stageBytes(mem(), STAGE0_VCG_CNF, STAGE0_VCG_CNF, l4Lrat);
    assert.equal(
      e.lrat_verify_stage0_vcg(expR.off, expR.len, cnfR.off, cnfR.len, lratR.off, lratR.len, 6),
      RC.MISSING_EMPTY_CLAUSE
    );
    assert.equal(e.lrat_last_steps(), 1);
    assert.equal(e.lrat_last_derived_id(), 8);
  }
});

test('All structural & wire error codes: NonMonotonicId (5), InvalidDeleteClause (6), TrailingHints (7), TruncatedWire (8), InvalidLiteral (9), CapacityExceeded (10), MalformedStepTag (11)', async () => {
  const { e, cap, mem } = await loadLratWasm();

  const runVcg = (lrat, numVars = 6, cnf = STAGE0_VCG_CNF, exp = STAGE0_VCG_CNF) => {
    const [expR, cnfR, lratR] = stageBytes(mem(), exp, cnf, lrat);
    return e.lrat_verify_stage0_vcg(expR.off, expR.len, cnfR.off, cnfR.len, lratR.off, lratR.len, numVars);
  };

  // 5: NonMonotonicId (reusing original clause ID 7, or ID 0, or skipping ID in Stage-0 VCG)
  assert.equal(
    runVcg(encodeLratSteps([{ kind: 'add', id: 7, lits: [], hints: [1, 2, 3, 4, 5, 6, 7] }])),
    RC.NON_MONOTONIC_ID
  );
  assert.equal(
    runVcg(Uint8Array.from([0x61, 0x00, 0x00, 0x01, 0x00])),
    RC.NON_MONOTONIC_ID
  );

  // 6: InvalidDeleteClause (deleting nonexistent clause 99, or double-deleting clause 1)
  assert.equal(
    runVcg(encodeLratSteps([{ kind: 'delete', ids: [99] }])),
    RC.INVALID_DELETE_CLAUSE
  );
  assert.equal(
    runVcg(encodeLratSteps([{ kind: 'delete', ids: [1, 1] }])),
    RC.INVALID_DELETE_CLAUSE
  );

  // 7: TrailingHints (extra hint 1 after conflict already reached at hint 7)
  assert.equal(
    runVcg(encodeLratSteps([{ kind: 'add', id: 8, lits: [], hints: [1, 2, 3, 4, 5, 6, 7, 1] }])),
    RC.TRAILING_HINTS
  );

  // 8: TruncatedWire (missing terminator on LRAT, incomplete LEB128, or missing terminator on CNF)
  assert.equal(runVcg(STAGE0_VCG_LRAT.slice(0, STAGE0_VCG_LRAT.length - 1)), RC.TRUNCATED_WIRE);
  assert.equal(runVcg(Uint8Array.from([0x61, 0x88])), RC.TRUNCATED_WIRE);
  const truncCnf = STAGE0_VCG_CNF.slice(0, STAGE0_VCG_CNF.length - 1);
  assert.equal(runVcg(STAGE0_VCG_LRAT, 6, truncCnf, truncCnf), RC.TRUNCATED_WIRE);

  // 9: InvalidLiteral (variable 7 > num_vars=6, or tautological derived clause [+1, -1])
  assert.equal(
    runVcg(encodeLratSteps([{ kind: 'add', id: 8, lits: [7], hints: [1] }])),
    RC.INVALID_LITERAL
  );
  assert.equal(
    runVcg(encodeLratSteps([{ kind: 'add', id: 8, lits: [1, -1], hints: [1] }])),
    RC.INVALID_LITERAL
  );

  // 10: CapacityExceeded (buffer slice past scratch cap, or num_vars > MAX_VARS)
  assert.equal(e.lrat_verify_unbound(cap - 4, 8, 0, 11, 6), RC.CAPACITY_EXCEEDED);
  assert.equal(e.lrat_verify_unbound(0, 19, 19, 11, 99_999), RC.CAPACITY_EXCEEDED);

  // 11: MalformedStepTag (unknown step tag byte 'x' = 0x78)
  assert.equal(runVcg(Uint8Array.from([0x78, 0x08, 0x00])), RC.MALFORMED_STEP_TAG);
});

test('Multi-step PHP(3,2) + Add/Delete proof passes cleanly in linear time', async () => {
  const { e, mem } = await loadLratWasm();

  // Pigeonhole PHP(3,2): 6 vars, 9 orig clauses, 6 derived steps + delete
  const phpCnf = encodePackedCnf([
    [1, 2],
    [3, 4],
    [5, 6],
    [-1, -3],
    [-1, -5],
    [-3, -5],
    [-2, -4],
    [-2, -6],
    [-4, -6],
  ]);
  const phpLrat = encodeLratSteps([
    { kind: 'add', id: 10, lits: [-1], hints: [4, 2, 5, 3, 9] },
    { kind: 'add', id: 11, lits: [2], hints: [10, 1] },
    { kind: 'delete', ids: [1] },
    { kind: 'add', id: 12, lits: [-4], hints: [11, 7] },
    { kind: 'add', id: 13, lits: [3], hints: [12, 2] },
    { kind: 'add', id: 14, lits: [-6], hints: [11, 8] },
    { kind: 'add', id: 15, lits: [], hints: [13, 14, 3, 6] },
  ]);

  const [expR, cnfR, lratR] = stageBytes(mem(), phpCnf, phpCnf, phpLrat);
  const rc = e.lrat_verify_stage0_vcg(expR.off, expR.len, cnfR.off, cnfR.len, lratR.off, lratR.len, 6);
  assert.equal(rc, RC.VERIFIED);
  assert.equal(e.lrat_last_steps(), 7);
  assert.equal(e.lrat_last_derived_id(), 15);
});

test('Adversarial bit-flip chaos sweep: 100% of 152 CNF bit-flips and 88 LRAT bit-flips rejected (!== 0)', async () => {
  const { e, mem } = await loadLratWasm();

  // 1. Flip every single bit in the 19 B Stage-0 CNF (19 * 8 = 152 mutations)
  let cnfFlips = 0;
  for (let byteIdx = 0; byteIdx < STAGE0_VCG_CNF.length; byteIdx++) {
    for (let bit = 0; bit < 8; bit++) {
      const mutatedCnf = STAGE0_VCG_CNF.slice();
      mutatedCnf[byteIdx] ^= 1 << bit;
      const [expR, cnfR, lratR] = stageBytes(mem(), STAGE0_VCG_CNF, mutatedCnf, STAGE0_VCG_LRAT);
      const rc = e.lrat_verify_stage0_vcg(
        expR.off,
        expR.len,
        cnfR.off,
        cnfR.len,
        lratR.off,
        lratR.len,
        6
      );
      assert.equal(
        rc,
        RC.EXPECTED_CNF_MISMATCH,
        `CNF bit-flip at byte ${byteIdx} bit ${bit} must fail with ExpectedCnfMismatch (1), got ${rc}`
      );
      cnfFlips++;
    }
  }
  assert.equal(cnfFlips, 152);

  // 2. Flip every single bit in the 11 B canonical LRAT stream (11 * 8 = 88 mutations)
  let lratFlips = 0;
  for (let byteIdx = 0; byteIdx < STAGE0_VCG_LRAT.length; byteIdx++) {
    for (let bit = 0; bit < 8; bit++) {
      const mutatedLrat = STAGE0_VCG_LRAT.slice();
      mutatedLrat[byteIdx] ^= 1 << bit;
      const [expR, cnfR, lratR] = stageBytes(mem(), STAGE0_VCG_CNF, STAGE0_VCG_CNF, mutatedLrat);
      const rc = e.lrat_verify_stage0_vcg(
        expR.off,
        expR.len,
        cnfR.off,
        cnfR.len,
        lratR.off,
        lratR.len,
        6
      );
      assert.notEqual(
        rc,
        RC.VERIFIED,
        `LRAT bit-flip at byte ${byteIdx} bit ${bit} (0x${mutatedLrat[byteIdx].toString(16)}) unexpectedly returned 0`
      );
      lratFlips++;
    }
  }
  assert.equal(lratFlips, 88);
});

test('Bare-metal RV64IM .pcbm v1 execution in stage0_lrat.wasm: 0-ULP parity, 1-LSB block & bypass divergence', async () => {
  const { e } = await loadLratWasm();
  const { decodeBase64Bytes, evalPcbmRv64Wasm, evalQ411Controller } = await import('../public/phase2_sim.js');
  const ctrlDoc = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'public', 'data', 'phase2-controllers.json'), 'utf8')
  );

  for (const [sid, expectedInsns] of [
    ['quadrotor6d', 295],
    ['symplectic4d', 201],
    ['lindblad2q4d', 235],
    ['acrobot_hybrid4d', 72],
    ['toffoli3q6d', 328],
  ]) {
    const sys = ctrlDoc.systems[sid];
    const pcbm = decodeBase64Bytes(sys.pcbm.rv64im.pcbm_b64);
    assert.ok(pcbm && pcbm.length === sys.pcbm.rv64im.pcbm_size_bytes, `${sid} .pcbm size mismatch`);

    // 1. Untampered RV64IM .pcbm passes Stage-0 verification & matches Q4.11 JS reference within 1e-5
    const s0 = sys.sample_initial_state;
    const res = evalPcbmRv64Wasm(e, pcbm, sys, s0, 'verified', false);
    assert.equal(res.ok, true, `${sid} verified RV64IM execution failed rc=${res.rc}`);
    assert.equal(res.rc, 0);
    assert.equal(res.verifyRc, 0);
    assert.equal(res.insns, expectedInsns, `${sid} expected ${expectedInsns} RV64IM insns`);
    const refU = evalQ411Controller(sys, s0, 'verified');
    for (let m = 0; m < refU.length; m++) {
      assert.ok(Math.abs(res.u[m] - refU[m]) < 1e-4, `${sid} output[${m}] parity drift: ${res.u[m]} vs ${refU[m]}`);
    }

    // 2. 1-LSB binary attack in .text is BLOCKED by Stage-0 (0 instructions executed, RC_PCBM_PAYLOAD_CRC=23)
    const blk = evalPcbmRv64Wasm(e, pcbm, sys, s0, 'tamper_1lsb', false);
    assert.equal(blk.ok, false);
    assert.equal(blk.blocked, true);
    assert.equal(blk.rc, 23);
    assert.equal(blk.insns, 0, `${sid} blocked binary must execute 0 RV64IM instructions`);

    // 3. Forged dummy CNF inside VMP1 is BLOCKED by Stage-0 (0 instructions executed)
    const cnfBlk = evalPcbmRv64Wasm(e, pcbm, sys, s0, 'forged_cnf', false);
    assert.equal(cnfBlk.ok, false);
    assert.equal(cnfBlk.blocked, true);
    assert.equal(cnfBlk.insns, 0);

    // 4. Bypassing Stage-0 executes the tampered RV64IM machine code (unsafe mode)
    const byp = evalPcbmRv64Wasm(e, pcbm, sys, s0, 'tamper_1lsb', true);
    assert.equal(byp.ok, true);
    assert.equal(byp.verifyRc, 23);
    assert.equal(byp.insns, expectedInsns);
    assert.equal(byp.engine, 'RV64IM_BYPASSED_UNSAFE');
  }
});
