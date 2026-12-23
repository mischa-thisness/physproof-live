import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const LRAT_WASM = path.join(ROOT, 'public', 'stage0_lrat.wasm');
const RISCV_WASM = path.join(ROOT, 'public', 'riscv.wasm');

async function loadLrat() {
  const bytes = fs.readFileSync(LRAT_WASM);
  const { instance } = await WebAssembly.instantiate(bytes);
  const e = instance.exports;
  const ptr = e.lrat_buf_ptr();
  const cap = e.lrat_buf_cap();
  const mem = () => new Uint8Array(e.memory.buffer, ptr, cap);
  return { e, ptr, cap, mem, bytes };
}

test('PP-0260 stage0_lrat.wasm: live Split-K Q4.11 0-ULP determinism vs FP32/BF16 drift & sign flips', async () => {
  const { e, mem, bytes } = await loadLrat();
  assert.ok(bytes.length < 16 * 1024, `stage0_lrat.wasm (${bytes.length} B) must stay < 16 KiB`);
  for (const sym of [
    'q411_vs_fp_splitk_probe',
    'toploc_commit_write',
    'toploc_commit_check',
    'pcbm_exec_rv64_simplex',
    'simplex_last_decision',
    'pcc_wire_gate_audit',
  ]) {
    assert.equal(typeof e[sym], 'function', `Missing Wasm export: ${sym}`);
  }

  const readProbe = (k, seed = 0) => {
    const flagsRet = e.q411_vs_fp_splitk_probe(k, seed);
    const dv = new DataView(e.memory.buffer, e.lrat_buf_ptr(), 48);
    return {
      f32Ulp: dv.getUint32(0, true),
      bf16Ulp: dv.getUint32(4, true),
      q411Ulp: dv.getUint32(8, true),
      flags: dv.getUint32(12, true),
      flagsRet,
      qa1: dv.getInt32(40, true),
      qak: dv.getInt32(44, true),
      qbk: dv.getInt32(28, true),
    };
  };

  const k1 = readProbe(1);
  assert.equal(k1.q411Ulp, 0);
  assert.equal(k1.f32Ulp, 0);
  assert.equal(k1.bf16Ulp, 0);
  assert.equal(k1.flags, 0);
  assert.equal(k1.flagsRet, 0);

  for (const k of [2, 4, 8]) {
    const r = readProbe(k);
    assert.equal(r.flagsRet, r.flags);
    assert.equal(r.q411Ulp, 0, `Q4.11 split-K=${k} must be bit-exact 0 ULP`);
    assert.equal(r.qak, r.qa1, `Q4.11 lane A must be invariant across split-K=${k}`);
    assert.equal(r.flags & 4, 0, `Q4.11 must never flip sign across split-K=${k}`);
    assert.ok(r.f32Ulp > 0, `FP32 split-K=${k} must exhibit non-zero ULP drift`);
    assert.ok(r.bf16Ulp > 0, `BF16 split-K=${k} must exhibit non-zero ULP drift`);
  }
  // K=2 and K=4 induce genuine FP32 + BF16 boundary sign flips
  assert.equal(readProbe(2).flags & 3, 3);
  assert.equal(readProbe(4).flags & 3, 3);
  assert.ok(mem().byteLength >= 16384);
});

test('PP-0260 stage0_lrat.wasm: 258-B TOPLOC commitment, Simplex PCC switching & wire gate audit', async () => {
  const { e, mem } = await loadLrat();

  // 1) TOPLOC 258-B commitment write & tamper rejection (64 i16 activations = 128 B)
  const actLen = 64;
  const actDv = new DataView(e.memory.buffer, e.lrat_buf_ptr(), actLen * 2);
  for (let i = 0; i < actLen; i++) actDv.setInt16(i * 2, ((i * 73) % 4096) - 2048, true);

  assert.equal(e.toploc_commit_write(0, actLen, 512), 0, 'TOPLOC write must succeed with rc=0');
  assert.equal(mem()[512], 1, 'TOPLOC version byte must be 1');
  assert.equal(mem()[513], 128, 'TOPLOC top_k header byte must be 128');
  assert.equal(e.toploc_commit_check(0, actLen, 512, 258), 0, 'Unmodified TOPLOC must pass');
  // 1-byte tamper in activations fails closed with code 2
  mem()[0] ^= 0x01;
  assert.equal(e.toploc_commit_check(0, actLen, 512, 258), 2, '1-byte activation tamper must fail TOPLOC');
  mem()[0] ^= 0x01;
  // Wrong commitment length or bad version fails closed with code 1
  assert.equal(e.toploc_commit_check(0, actLen, 512, 257), 1, 'Truncated commitment length must return code 1');
  mem()[512] = 99;
  assert.equal(e.toploc_commit_check(0, actLen, 512, 258), 1, 'Bad TOPLOC version header must return code 1');

  // 2) Dual-controller RV64 Simplex execution
  const uFallback = -2048;
  const epsOde = 8192;
  const rhoDecay = 32768;
  // Armed + rogue neural (+400000) -> rejected -> certified fallback (-2048), decision = 0
  assert.equal(e.pcbm_exec_rv64_simplex(9999, uFallback, 400000, epsOde, rhoDecay, 1), uFallback);
  assert.equal(e.simplex_last_decision(), 0);
  // Armed + safe neural (-65536) -> admitted (1024), decision = 1
  assert.equal(e.pcbm_exec_rv64_simplex(1024, uFallback, -65536, epsOde, rhoDecay, 1), 1024);
  assert.equal(e.simplex_last_decision(), 1);
  // Armed + border inter-sample breach (-36000; -36000 + 8192 = -27808 > -32768) -> rejected -> fallback!
  assert.equal(e.pcbm_exec_rv64_simplex(512, uFallback, -36000, epsOde, rhoDecay, 1), uFallback);
  assert.equal(e.simplex_last_decision(), 0);
  // Open-loop bypass (armed=0) passes rogue command unguarded -> 9999, decision = 2
  assert.equal(e.pcbm_exec_rv64_simplex(9999, uFallback, 400000, epsOde, rhoDecay, 0), 9999);
  assert.equal(e.simplex_last_decision(), 2);

  // 3) PccWireGate0 wire audit (bit 0 = NUL/\u0000, bit 1 = >2^53, bit 2 = duplicate key)
  const auditStr = (str) => {
    const b = new TextEncoder().encode(str);
    mem().set(b, 1024);
    return e.pcc_wire_gate_audit(1024, b.length);
  };
  assert.equal(auditStr('{"verdict":"ok","k":4,"q411_ulp":0}'), 0, 'Clean JSON must return 0');
  const dupAndBig = auditStr('{"id":9007199254740993,"ok":true,"ok":false}');
  assert.equal(dupAndBig & 2, 2, 'Integer > 2^53 must set bit 1');
  assert.equal(dupAndBig & 4, 4, 'Duplicate JSON key must set bit 2');
  assert.equal(auditStr('{"p":"a\\u0000b"}') & 1, 1, 'Escaped \\u0000 must set bit 0');
  const nulPayload = Uint8Array.from([0x7b, 0x22, 0x61, 0x22, 0x3a, 0x00, 0x7d]);
  mem().set(nulPayload, 1024);
  assert.equal(e.pcc_wire_gate_audit(1024, nulPayload.length) & 1, 1, 'Embedded NUL byte must set bit 0');
});

test('PP-0260 riscv.wasm executes Verified ROM #9 (pcc_wire_gate) to PCC_REJ_GATE_OK with PMP lock', async () => {
  const leanOs = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lean-os.json'), 'utf8'));
  const rom = leanOs.roms?.pcc_wire_gate;
  assert.ok(rom, 'public/data/lean-os.json must contain Verified ROM #9 (pcc_wire_gate)');
  assert.ok(Array.isArray(rom.words) && rom.words.length > 0, 'ROM #9 must have M-mode words');
  assert.ok(Array.isArray(rom.umode_words) && rom.umode_words.length > 0, 'ROM #9 must have U-mode words');

  const rBytes = fs.readFileSync(RISCV_WASM);
  const { instance } = await WebAssembly.instantiate(rBytes);
  const e = instance.exports;

  const toU8 = (words) => {
    const buf = new Uint8Array(words.length * 4);
    const dv = new DataView(buf.buffer);
    for (let i = 0; i < words.length; i++) dv.setUint32(i * 4, words[i] >>> 0, true);
    return buf;
  };
  const mBytes = toU8(rom.words);
  const uBytes = toU8(rom.umode_words);

  e.reset();
  e.clear_dram();
  new Uint8Array(e.memory.buffer, e.dram_ptr(), mBytes.length).set(mBytes);
  e.set_rom_len(mBytes.length);
  const uOff = Number(rom.umode_offset ?? 0x400);
  new Uint8Array(e.memory.buffer, e.dram_ptr() + uOff, uBytes.length).set(uBytes);

  const ran = e.step(512);
  const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 416);
  const pmpcfg0 = dv.getBigUint64(312, true);
  const halted = dv.getUint32(384, true);
  const trapped = dv.getUint32(388, true);
  const ulen = dv.getUint32(392, true);
  const uart = new TextDecoder().decode(new Uint8Array(e.memory.buffer, e.uart_ptr(), ulen));

  assert.ok(ran > 0 && ran < 512, `ROM #9 should halt within 512 cycles (ran=${ran})`);
  assert.equal(halted, 1, 'ROM #9 must halt cleanly via WFI');
  assert.equal(trapped, 0, 'ROM #9 must finish with zero unhandled traps');
  assert.equal(pmpcfg0, 0x9b9d1818n, 'ROM #9 must lock PMPcfg0 = 0x9b9d1818');
  assert.equal(uart, 'PCC_REJ_GATE_OK\n', 'ROM #9 UART output must match verified PCC rejection verdict');
});

test('PP-0260 manifests, cold-boot budget, and CSP/DOM hygiene', () => {
  // 1) soc.json SOC-015 + Mutant12..15 + theorem_to_silicon_chain
  const soc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'soc.json'), 'utf8'));
  const soc015 = (soc.silicon_scope_ledger || []).find((x) => x.id === 'SOC-015');
  assert.ok(soc015, 'soc.json must include SOC-015 ledger entry');
  assert.equal(soc015.lean_theorem, 'PhysProofSoC.Q411MacTile.soc015_q411_mac_tile_headline_bundle');
  const q411Chain = (soc.theorem_to_silicon_chain || []).find((x) => x.proof_key === 'soc_q411_mac_tile_cic0');
  assert.ok(q411Chain, 'soc.json theorem_to_silicon_chain must link SOC-015 to SimplexEnvelope0');
  assert.equal(q411Chain.physproof_module, 'PhysProof.Foundations.NeuralControl.SimplexEnvelope0');
  for (const mid of [
    'Mutant12_Q411TruncateToI16',
    'Mutant13_Q411SkipSaturation',
    'Mutant14_Q411EarlyExitZeroWeight',
    'Mutant15_Q411SplitKNonAssocRound',
  ]) {
    const found = (soc.mutant_kill_feed?.mutants || []).find((m) => m.id === mid);
    assert.ok(found && found.killed_by_lean === true, `soc.json must report killed mutant ${mid}`);
  }

  // 2) proofs.json all 4 PP-0260 pure-CIC_0 closures
  const proofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  const plist = proofsDoc.proofs || [];
  for (const key of [
    'simplex_envelope0_cic0',
    'soc_q411_mac_tile_cic0',
    'leanos_pcc_wire_gate_cic0',
    'leanos_q411_pcbm_compiler_cic0',
  ]) {
    const entry = plist.find((p) => p.key === key);
    assert.ok(entry, `proofs.json missing PP-0260 closure ${key}`);
    assert.equal(entry.zero_axioms, true, `${key} must be zero_axioms=true`);
  }

  // 3) Cold-boot + 14-core cap + CSP invariants
  const appJsBytes = fs.statSync(path.join(ROOT, 'public', 'app.js')).size;
  assert.ok(appJsBytes <= 132000, `public/app.js (${appJsBytes} B) exceeded 132,000 B cold-boot ratchet`);
  const publicWasms = fs.readdirSync(path.join(ROOT, 'public')).filter((f) => f.endsWith('.wasm'));
  assert.equal(publicWasms.length, 13, `Expected 13 public/*.wasm (+ edge.wasm = 14 total), got ${publicWasms.length}`);

  const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.ok(!indexHtml.includes('neural_gate_ui.js'), 'index.html must not cold-load neural_gate_ui.js');
  assert.ok(!indexHtml.includes('neural_gate.css'), 'index.html must not cold-load neural_gate.css');

  const ngSrc = fs.readFileSync(path.join(ROOT, 'public', 'neural_gate_ui.js'), 'utf8');
  assert.ok(!/\.innerHTML\s*=/.test(ngSrc), 'neural_gate_ui.js must not assign innerHTML');
  assert.ok(!/style\s*=\s*['"]/.test(ngSrc), 'neural_gate_ui.js must not embed inline style=');
});
