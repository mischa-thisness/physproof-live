import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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

test('PP-0260 stage0_lrat.wasm: live Split-K Q4.11 0-ULP determinism vs FP32/BF16 drift & a BF16 flip', async () => {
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
  // On the same numbers as the integer sum, K=2 and K=4 lose the margin in BF16. FP32 drifts but keeps the sign.
  assert.equal(readProbe(2).flags & 3, 2);
  assert.equal(readProbe(4).flags & 3, 2);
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
  // The corrected ledger names the theorem about the printed circuit. The old name is that of the
  // theorem about integers; drop it here once the corrected soc.json is bundled.
  assert.ok(
    ['PhysProofSoC.Q411Ir.ir_q411_tile_exact', 'PhysProofSoC.Q411MacTile.soc015_q411_mac_tile_headline_bundle'].includes(
      soc015.lean_theorem
    ),
    `unexpected SOC-015 theorem: ${soc015.lean_theorem}`
  );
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
  const publicWasms = fs.readdirSync(path.join(ROOT, 'public')).filter((f) => f.endsWith('.wasm') && f !== 'core64.wasm'); // core64.wasm is a circuit compiled from Verilog, not a Rust core
  // Every row of RESULT_PAGES in lab.js without `core: false` has exactly one core of its own, loaded with its tab. The 14 shared cores are counted without them.
  const pageRows = fs.readFileSync(path.join(ROOT, 'public', 'lab.js'), 'utf8').match(/const RESULT_PAGES = [\s\S]*?\n\]\);/)[0];
  const pageWasms = [...pageRows.matchAll(/\bkey: '(\w+)'(?!, core: false)/g)].map(([, key]) => `lab_${key}.wasm`).sort();
  assert.deepEqual(publicWasms.filter((f) => f.startsWith('lab_')).sort(), pageWasms, 'one lab_<key>.wasm for each page, and no other');
  const sharedWasms = publicWasms.filter((f) => !pageWasms.includes(f));
  assert.equal(sharedWasms.length, 13, `Expected 13 shared Rust cores in public/*.wasm (+ edge.wasm = 14 total), got ${sharedWasms.length}`);

  const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.ok(!indexHtml.includes('neural_gate_ui.js'), 'index.html must not cold-load neural_gate_ui.js');
  assert.ok(!indexHtml.includes('neural_gate.css'), 'index.html must not cold-load neural_gate.css');

  const ngSrc = fs.readFileSync(path.join(ROOT, 'public', 'neural_gate_ui.js'), 'utf8');
  assert.ok(!/\.innerHTML\s*=/.test(ngSrc), 'neural_gate_ui.js must not assign innerHTML');
  assert.ok(!/style\s*=\s*['"]/.test(ngSrc), 'neural_gate_ui.js must not embed inline style=');
  assert.ok(!/\.style\./.test(ngSrc), 'neural_gate_ui.js must not assign .style.* properties');
});

test('PP-0260 CI-2: true 3-way browser lockstep (stage0_lrat.wasm RV64 == soc.wasm SOC-015 == 0 LSB vs FP32/BF16 drift)', async () => {
  const { runThreeWayLockstep } = await import('../public/neural_gate_ui.js');
  const { e: lrat } = await loadLrat();
  const socBytes = fs.readFileSync(path.join(ROOT, 'public', 'soc.wasm'));
  assert.ok(socBytes.length < 32 * 1024, `public/soc.wasm (${socBytes.length} B) must stay < 32 KiB`);
  const { instance: socInst } = await WebAssembly.instantiate(socBytes);
  const soc = socInst.exports;

  for (const sym of [
    'soc_q411_mac_reset',
    'soc_q411_mac_step',
    'soc_q411_mac_finalize',
    'soc_q411_mac_acc',
    'soc_q411_mac_cycles',
    'soc_q411_mac_lanes',
    'soc_q411_mac_early_exit',
  ]) {
    assert.equal(typeof soc[sym], 'function', `soc.wasm missing SOC-015 export: ${sym}`);
  }

  for (const k of [1, 2, 4, 8]) {
    const res = runThreeWayLockstep(lrat, soc, k, 42);
    assert.ok(res, `lockstep returned null for K=${k}`);
    assert.equal(res.lockstepOk, true, `3-way lockstep failed for K=${k}`);
    assert.equal(res.lsbDiff, 0, `RV64IM vs SOC-015 LSB diff must be 0 for K=${k}`);
    assert.equal(res.accExact, true, `64-bit accumulators must match exactly for K=${k}`);
    assert.equal(res.rv64A, res.socA);
    assert.equal(res.rv64B, res.socB);
    assert.equal(res.socCyclesA, 256, '64 lanes x 4 cycles/MAC = 256 constant cycles');
    assert.equal(res.socEarlyExit, 0, 'SOC-015 early_exit_en must be permanently 0');
    assert.equal(res.q411Ulp, 0);
    if (k > 1) {
      assert.ok(res.f32Ulp > 0 && res.bf16Ulp > 0, `IEEE-754 drift expected at K=${k}`);
    }
  }
});

test('PP-0260 CI-3: Break-the-Gate live tamper sandbox (PCA1 MAC, non-canonical P61, RV64 VCG, dummy CNF, PccWireGate0)', async () => {
  const { buildCanonicalSignedPcbmDemo, verifySignedPcbmHexWasm, auditWireJsonWasm } = await import('../public/neural_gate_ui.js');
  const { e: lrat } = await loadLrat();
  const toHex = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');

  // 1) Valid canonical signed bundle passes both PCA1 and Stage-0 VCG/LRAT (RC=0)
  const validBytes = buildCanonicalSignedPcbmDemo(lrat, 'valid');
  assert.equal(validBytes.length, 182);
  const vOk = verifySignedPcbmHexWasm(lrat, toHex(validBytes));
  assert.equal(vOk.ok, true, `Valid canonical bundle failed: ${JSON.stringify(vOk)}`);
  assert.equal(vOk.rc, 0);

  // 2) 1-bit flip in .text fails closed at PCA1 MAC (RC=35)
  const flipRes = verifySignedPcbmHexWasm(lrat, toHex(buildCanonicalSignedPcbmDemo(lrat, 'flip_text_bit')));
  assert.equal(flipRes.ok, false);
  assert.equal(flipRes.rc, 35);
  assert.equal(flipRes.theoremKey, 'leanos_p61_rv64_mac');

  // 3) Non-canonical tag >= P61 fails closed (RC=34)
  const nonCanonRes = verifySignedPcbmHexWasm(lrat, toHex(buildCanonicalSignedPcbmDemo(lrat, 'noncanonical_p61')));
  assert.equal(nonCanonRes.ok, false);
  assert.equal(nonCanonRes.rc, 34);
  assert.equal(nonCanonRes.theoremKey, 'leanos_p61_rv64_mac');

  // 4) Rogue BEQ branch even with re-signed valid PCA1 MAC fails closed at Stage-0 RV64 VCG (RC=27)
  const branchRes = verifySignedPcbmHexWasm(lrat, toHex(buildCanonicalSignedPcbmDemo(lrat, 'rogue_branch_resign')));
  assert.equal(branchRes.ok, false);
  assert.equal(branchRes.rc, 27);
  assert.equal(branchRes.theoremKey, 'stage0_lrat_rv64_cic0');

  // 5) Dummy CNF swap even with re-signed valid PCA1 MAC fails closed at VCG CNF binding (RC=1)
  const cnfRes = verifySignedPcbmHexWasm(lrat, toHex(buildCanonicalSignedPcbmDemo(lrat, 'dummy_cnf_resign')));
  assert.equal(cnfRes.ok, false);
  assert.equal(cnfRes.rc, 1);
  assert.equal(cnfRes.theoremKey, 'stage0_lrat_rv64_cic0');

  // 6) PccWireGate0 live wire audit
  assert.equal(auditWireJsonWasm(lrat, '{"ok":true,"nonce":42}').ok, true);
  const badWire = auditWireJsonWasm(lrat, '{"role":"user","role":"admin","nonce":9007199254740993,"p":"a\\u0000b"}');
  assert.equal(badWire.ok, false);
  assert.equal(badWire.flags, 7);
});

test('PP-0260 CI-5a: splitk-empirical.json zero-PII Class-C fixture schema & Q4.11 0-ULP invariant', () => {
  const empPath = path.join(ROOT, 'public', 'data', 'splitk-empirical.json');
  const raw = fs.readFileSync(empPath, 'utf8');
  const doc = JSON.parse(raw);
  assert.equal(doc.schema, 'physproof-splitk-empirical-v1');
  assert.equal(doc.kernel_authority, 0, 'Class-C empirical fixture MUST declare kernel_authority === 0');
  assert.match(doc.epistemic_class, /Class-C/i);
  assert.ok(Array.isArray(doc.runs) && doc.runs.length >= 2, 'Expected >= 2 real hardware classes');
  // Zero-PII check: no home paths, hostnames, or personal identifiers
  assert.doesNotMatch(raw, /\/home\/|C:\\Users|m-legion|m-book|RTX|GeForce|NVIDIA Corporation/i);

  for (const run of doc.runs) {
    assert.ok(/^(CPU|GPU)-[A-Za-z0-9_-]+$/.test(run.hardware_class), `Invalid anonymized label: ${run.hardware_class}`);
    for (const k of ['1', '2', '4', '8']) {
      assert.equal(run.duffing_width8_mlp.q411_int64[k].max_ulp, 0);
      assert.equal(run.duffing_width8_mlp.q411_int64[k].sign_flips, 0);
      assert.equal(run.boundary_64lane_probe.q411_int64[k].ulp, 0);
      assert.equal(run.boundary_64lane_probe.q411_int64[k].argmax_flip, false);
    }
    assert.equal(run.batch_gemm_invariance.q411_int64.b1_vs_b256_max_ulp, 0);
  }
});

test('PP-0260 CI-1: scripts/deploy_check.mjs passes on healthy parity mirror and fails closed on stale/tampered endpoints', async () => {
  const { runDeployVerify } = await import('../scripts/deploy_check.mjs');
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const rev = pkg.version;

  // The four manifests of one sync: the same commit everywhere, and the hashes of the served files in the certificate
  const servedFile = (name) => fs.readFileSync(path.join(ROOT, 'public', 'data', name));
  const sha256 = (data) => createHash('sha256').update(data).digest('hex');
  const commit = JSON.parse(servedFile('chronicle.json')).head.physproof_sha;
  const metaText = JSON.stringify({ head_sha: commit, stats: { project_modules: 1833, total_modules: 1874 }, trust_surface: { physproof: { forbidden_total: 0 } } });
  const certificateText = JSON.stringify({
    _type: 'https://in-toto.io/Statement/v1',
    predicateType: 'https://slsa.dev/provenance/v1',
    subject: [{ name: 'physproof.thisness.us:meta.json', digest: { sha256: sha256(metaText) } }],
    predicate: {
      buildDefinition: { externalParameters: { physproof_sha: commit } },
      epistemic: { schema: 'physproof-epistemic-manifest/v1', closures: { proofs_json_sha256: sha256(servedFile('proofs.json')) } },
    },
  });

  const makeMockFetch = (overrides = {}) => async (urlStr) => {
    const u = new URL(urlStr);
    const p = u.pathname;
    if (overrides[p]) return overrides[p](u);
    const hdr = (ct, extra = {}) => new Headers({ 'Content-Type': ct, 'X-Content-Type-Options': 'nosniff', ...extra });
    if (p === '/') {
      const html = fs
        .readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8')
        .replace(/\/app\.js(?:\?v=[^"']+)?/, `/app.js?v=${rev}`);
      return new Response(html, {
        status: 200,
        headers: hdr('text/html; charset=utf-8', {
          'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'",
        }),
      });
    }
    if (p === '/app.js' || p === '/neural_gate_ui.js' || p === '/neural_gate.css' || p === '/kernel_worker.js') {
      return new Response(fs.readFileSync(path.join(ROOT, 'public', p.slice(1))), { status: 200, headers: hdr('text/plain') });
    }
    if (p === '/stage0_lrat.wasm' || p === '/soc.wasm') {
      return new Response(fs.readFileSync(path.join(ROOT, 'public', p.slice(1))), {
        status: 200,
        headers: hdr('application/wasm', { 'X-Corpus-Source': 'r2' }),
      });
    }
    if (p === '/meta.json') {
      return new Response(metaText, { status: 200, headers: hdr('application/json', { 'X-Corpus-Source': 'r2' }) });
    }
    if (p === '/epistemic-manifest.json') {
      return new Response(certificateText, { status: 200, headers: hdr('application/json', { 'X-Corpus-Source': 'r2' }) });
    }
    if (p === '/proofs.json' || p === '/soc.json' || p === '/chronicle.json' || p === '/splitk-empirical.json') {
      return new Response(fs.readFileSync(path.join(ROOT, 'public', 'data', p.slice(1))), { status: 200, headers: hdr('application/json', { 'X-Corpus-Source': 'r2' }) });
    }
    if (p === '/metal-status.json') {
      return new Response(
        JSON.stringify({ schema: 'vm-status-v1', external_deps: 0, metrics: { stage0_tcb_verifier_sloc: 2117 } }),
        { status: 200, headers: hdr('application/json', { 'X-Corpus-Source': 'r2' }) }
      );
    }
    if (/^\/proof-.*\.ndjson\.gz$/.test(p)) {
      const gz = new Uint8Array(64);
      gz[0] = 0x1f;
      gz[1] = 0x8b;
      return new Response(gz, { status: 200, headers: hdr('application/gzip', { 'X-Corpus-Source': 'r2' }) });
    }
    return new Response('not found', { status: 404 });
  };

  const good = await runDeployVerify({ baseUrl: 'https://mock.physproof.test', fetchImpl: makeMockFetch() });
  assert.equal(good.ok, true, `Expected healthy mock deploy:verify to pass: ${JSON.stringify(good.checks.filter((c) => !c.ok))}`);
  assert.equal(good.assetRev, rev);

  // Negative 1: stale soc.wasm without SOC-015 exports fails closed
  const badSoc = await runDeployVerify({
    baseUrl: 'https://mock.physproof.test',
    fetchImpl: makeMockFetch({
      '/soc.wasm': () => new Response(fs.readFileSync(path.join(ROOT, 'public', 'control.wasm')), { status: 200 }),
    }),
  });
  assert.equal(badSoc.ok, false);
  assert.equal(badSoc.checks.find((c) => c.name === 'wasm_soc_soc015')?.ok, false);

  // Negative 2: Stage-0 SLOC >= 2500 fails closed
  const badSloc = await runDeployVerify({
    baseUrl: 'https://mock.physproof.test',
    fetchImpl: makeMockFetch({
      '/metal-status.json': () =>
        new Response(JSON.stringify({ schema: 'vm-status-v1', external_deps: 0, metrics: { stage0_tcb_verifier_sloc: 2501 } }), { status: 200 }),
    }),
  });
  assert.equal(badSloc.ok, false);
  assert.equal(badSloc.checks.find((c) => c.name === 'manifest_metal_status')?.ok, false);

  // Negative 3: manifests of different syncs, a certificate without content, and a meta.json without the count of escape hatches
  const failedWith = async (overrides) => {
    const report = await runDeployVerify({ baseUrl: 'https://mock.physproof.test', fetchImpl: makeMockFetch(overrides) });
    return report.checks.filter((c) => !c.ok).map((c) => c.name);
  };
  const json = (doc, source = 'r2') => () => new Response(typeof doc === 'string' ? doc : JSON.stringify(doc), { status: 200, headers: { 'X-Corpus-Source': source } });
  assert.deepEqual(await failedWith({ '/meta.json': json({ ...JSON.parse(metaText), head_sha: 'b'.repeat(40) }) }), ['manifest_parity']);
  assert.deepEqual(await failedWith({ '/meta.json': json({ ...JSON.parse(metaText), stats: { project_modules: 1832 } }) }), ['manifest_parity']);
  assert.deepEqual(await failedWith({ '/meta.json': json(metaText, 'assets') }), ['manifest_parity']);
  assert.deepEqual(await failedWith({ '/proofs.json': json({ ...JSON.parse(servedFile('proofs.json')), engine: 'x' }) }), ['manifest_parity']);
  assert.deepEqual(await failedWith({ '/chronicle.json': json({ milestones: [{}], head: { physproof_sha: 'b'.repeat(40) } }) }), ['manifest_parity']);
  assert.deepEqual(await failedWith({ '/epistemic-manifest.json': json({ generated_at: 'now' }) }), ['manifest_epistemic', 'manifest_parity']);
  assert.deepEqual(await failedWith({ '/meta.json': json({ ...JSON.parse(metaText), trust_surface: {} }) }), ['manifest_meta', 'manifest_parity']);
});
