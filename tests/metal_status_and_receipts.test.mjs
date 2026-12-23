import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

import {
  buildReceiptSvg,
  buildReceiptMarkdown,
} from '../public/receipt_card.js';
import {
  STAGE0_VCG_CNF,
  STAGE0_VCG_CANONICAL_CNF_BYTES,
  STAGE0_VCG_CANONICAL_LRAT_BYTES,
  AARCH64_STAGE0_VCG_OBLIGATIONS,
  X86_64_STAGE0_VCG_OBLIGATIONS,
  STAGE0_LRAT_PRESETS,
  encodePackedCnfWire,
  decodePackedCnfWire,
  encodeBinaryLratWire,
  decodeBinaryLratWire,
  verifyStage0VcgLrat0,
  verifyWithStage0LratWasm,
} from '../public/engine_ui.js';
import { VERTICAL_PROOF_RAYS } from '../public/vertical_ray.js';
import {
  evalQ411Controller,
  evalLyapunovV,
  stepPhase2Dynamics,
} from '../public/phase2_sim.js';
import {
  ALLOWED_METAL_ISOLATION_MODES,
  authorizeSyncPutTarget,
  isMetalStatusTarget,
  metalStatusFeedLine,
  validateMetalStatusPayload,
} from '../src/metal_status_policy.ts';
import { lookupDocByToken } from '../public/docs_data.js';
import { readSmtResultFromMemory, readTraceStatsFromMemory } from '../public/soc_metal_panel.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('receipt_card.js builds strict-CSP XML-escaped OLED SVG and Markdown receipts', () => {
  const svg = buildReceiptSvg({
    tier: 'cic0',
    badge: 'PROOF #103 · <CIC_0>',
    title: 'PhysProofSoC.Lrat0 & Dual-ISA "Gate"',
    subtitle: '0 axioms · 0 Quot',
    rows: [
      ['KERNEL', 'nanoda_lib 0.4.33'],
      ['DUAL-ISA', 'RV64GC + AArch64 EL2'],
    ],
    url: 'https://physproof.thisness.us/#verify/soc_lrat0_stage0_cic0',
  });
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes('fill="#000000"'));
  assert.ok(svg.includes('&lt;CIC_0&gt;'));
  assert.ok(svg.includes('&amp; Dual-ISA &quot;Gate&quot;'));
  assert.ok(!svg.includes('<script'));

  const md = buildReceiptMarkdown({
    tier: 'milestone',
    badge: '103 WASM',
    title: 'Dual-ISA Stage-0 Closure',
    rows: [['WASM PROOFS', '103']],
    url: 'https://physproof.thisness.us/#journal',
  });
  assert.ok(md.includes('**PhysProof Receipt**'));
  assert.ok(md.includes('**WASM PROOFS:** `103`'));
});

test('engine_ui.js wire codecs match canonical Stage-0 19B CNF and 11B LRAT byte-for-byte', () => {
  const encCnf = encodePackedCnfWire(STAGE0_VCG_CNF);
  assert.deepEqual([...encCnf], [...STAGE0_VCG_CANONICAL_CNF_BYTES]);
  const decCnf = decodePackedCnfWire(encCnf, 6);
  assert.equal(decCnf.ok, true);
  assert.equal(decCnf.clauses.length, 7);

  const validSteps = STAGE0_LRAT_PRESETS[0].steps;
  const encLrat = encodeBinaryLratWire(validSteps);
  assert.deepEqual([...encLrat], [...STAGE0_VCG_CANONICAL_LRAT_BYTES]);
  const decLrat = decodeBinaryLratWire(encLrat, 6);
  assert.equal(decLrat.ok, true);
  assert.equal(decLrat.steps.length, 1);

  const v = verifyStage0VcgLrat0(STAGE0_VCG_CNF, decCnf.clauses, decLrat.steps);
  assert.equal(v.ok, true);
  assert.equal(AARCH64_STAGE0_VCG_OBLIGATIONS.length, 6);
  assert.equal(X86_64_STAGE0_VCG_OBLIGATIONS.length, 6);
});

test('vertical_ray.js proof keys exist in public/data/proofs.json and phase2_sim.js contracts Lyapunov V(x)', () => {
  const proofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/proofs.json'), 'utf8'));
  const proofKeys = new Set((proofsDoc.proofs || []).map((p) => p.key));
  assert.equal(VERTICAL_PROOF_RAYS.length, 4);
  for (const ray of VERTICAL_PROOF_RAYS) {
    for (const lyr of ray.layers) {
      if (lyr.kind === 'nanoda') {
        assert.ok(proofKeys.has(lyr.proofKey), `Vertical ray ${ray.id} references unknown proofKey ${lyr.proofKey}`);
      }
    }
  }

  const p2Doc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/phase2-controllers.json'), 'utf8'));
  assert.equal(p2Doc.schema, 'pp-phase2-ctrl-v1');
  for (const id of ['quadrotor6d', 'symplectic4d', 'lindblad2q4d', 'acrobot_hybrid4d', 'toffoli3q6d']) {
    const sys = p2Doc.systems[id];
    let s = sys.sample_initial_state.slice();
    const v0 = evalLyapunovV(sys, s);
    for (let k = 0; k < 25; k++) {
      const u = evalQ411Controller(sys, s, 'verified');
      const sNext = stepPhase2Dynamics(sys, s, u);
      const vNext = evalLyapunovV(sys, sNext);
      const vCur = evalLyapunovV(sys, s);
      if (vCur > sys.c_trap) {
        assert.ok(vNext < sys.rho * vCur + 1e-6, `${id} failed Lyapunov contraction at step ${k}`);
      }
      s = sNext;
    }
    const vEnd = evalLyapunovV(sys, s);
    assert.ok(vEnd < v0 * 0.25, `${id} expected strong Lyapunov decay (${v0} -> ${vEnd})`);
  }
});

test('metal-status.json schema, Worker route, and lazy size budgets hold', () => {
  const metalRaw = fs.readFileSync(path.join(ROOT, 'public/data/metal-status.json'), 'utf8');
  const metalJson = JSON.parse(metalRaw);
  assert.equal(metalJson.schema, 'vm-status-v1');
  assert.ok(metalJson.crate_count >= 12);
  assert.equal(metalJson.external_deps, 0);
  assert.equal(metalJson.isas.length, 3);
  const validation = validateMetalStatusPayload(metalRaw);
  assert.equal(validation.ok, true, `Committed metal-status.json failed policy validation: ${JSON.stringify(validation)}`);

  const isaById = Object.fromEntries(metalJson.isas.map((x) => [x.id, x]));
  assert.equal(isaById.rv64gc?.maturity_stratum, 'E1');
  assert.equal(isaById.rv64gc?.isolation_mode, 'hardware_pmp_qemu');
  assert.equal(isaById.aarch64?.maturity_stratum, 'E0');
  assert.equal(isaById.aarch64?.isolation_mode, 'prototype_unisolated');
  assert.equal(isaById.x86_64?.maturity_stratum, 'E0');
  assert.equal(isaById.x86_64?.isolation_mode, 'prototype_unisolated');
  assert.ok(!/VTTBR_EL2\s+Stage-2\s+Firewall/i.test(metalRaw));
  assert.ok(!/PVH\s+32->64\s+Ring-0\s*->\s*VMX\/EPT/i.test(metalRaw));

  const workerSrc = fs.readFileSync(path.join(ROOT, 'src/worker.ts'), 'utf8');
  assert.ok(workerSrc.includes("pathname === '/metal-status.json'"));
  assert.ok(workerSrc.includes('authorizeSyncPutTarget('));
  assert.ok(workerSrc.includes('validateMetalStatusPayload('));

  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  assert.ok(wranglerSrc.includes('"/metal-status.json"'));

  const liveUiSrc = fs.readFileSync(path.join(ROOT, 'public/live_ui.js'), 'utf8');
  const liveGapSrc = fs.readFileSync(path.join(ROOT, 'public/live_gap_sync.js'), 'utf8');
  assert.ok(liveUiSrc.includes("dest.kind === 'engine'"));
  assert.ok((liveUiSrc + liveGapSrc).includes('physproof|system|live|forge|metal'));

  const engineGz = zlib.gzipSync(fs.readFileSync(path.join(ROOT, 'public/engine_ui.js'))).length;
  assert.ok(engineGz < 48 * 1024, `engine_ui.js gzip ${engineGz} exceeded 48 KiB budget`);
  const receiptGz = zlib.gzipSync(fs.readFileSync(path.join(ROOT, 'public/receipt_card.js'))).length;
  assert.ok(receiptGz < 8 * 1024, `receipt_card.js gzip ${receiptGz} exceeded 8 KiB budget`);
});

test('The live feed gives each gate of an uploaded bare-metal file the state from the file', () => {
  const gates = { build: 'pass', vcg_fuzz: 'fail', attest: 'not_run' };
  assert.equal(
    metalStatusFeedLine({ commit_sha: '0123456789abcdef', crate_count: 15, gates }),
    '[PHYSPROOF-METAL|SILICON-GATE] build=pass vcg_fuzz=fail attest=not_run · sha=0123456789ab · crates=15'
  );
  assert.equal(metalStatusFeedLine({}), '[PHYSPROOF-METAL|SILICON-GATE]', 'nothing stands in for missing values');
  assert.ok(fs.readFileSync(path.join(ROOT, 'src/worker.ts'), 'utf8').includes('text: metalStatusFeedLine(parsed)'));
});

test('PR-0a/PR-2: unified SYNC_TOKEN auth, fail-closed isolation_mode validation, #soc Wasm cores & zero metal.thisness.us links', async () => {
  const eq = async (a, b) => a === b;
  const syncExpected = 'sync-secret-fixture-value';

  assert.equal(isMetalStatusTarget('metal-status.json'), true);
  assert.equal(isMetalStatusTarget('head/metal-status.json'), true);
  assert.equal(isMetalStatusTarget('physproof.bin'), false);

  // Unified SYNC_TOKEN authorizes metal-status.json; wrong/missing token fails closed (401)
  assert.deepEqual(
    await authorizeSyncPutTarget({ target: 'metal-status.json', token: syncExpected, syncExpected, eq }),
    { ok: true, via: 'sync' }
  );
  assert.deepEqual(
    await authorizeSyncPutTarget({ target: 'metal-status.json', token: 'wrong-token', syncExpected, eq }),
    { ok: false, status: 401, error: 'unauthorized' }
  );
  assert.deepEqual(
    await authorizeSyncPutTarget({ target: 'metal-status.json', token: syncExpected, syncExpected: undefined, eq }),
    { ok: false, status: 503, error: 'sync_token_not_configured' }
  );

  // Allowlist rejects missing or unknown isolation_mode
  assert.equal(ALLOWED_METAL_ISOLATION_MODES.has('prototype_unisolated'), true);
  const badMode = validateMetalStatusPayload(
    JSON.stringify({
      schema: 'vm-status-v1',
      isas: [{ id: 'aarch64', isolation_mode: 'imaginary_stage2', isolation: 'test' }],
    })
  );
  assert.equal(badMode.ok, false);
  assert.equal(badMode.status, 400);
  assert.equal(badMode.error, 'invalid_metal_isolation_mode');

  // Refuted Stage-2 / VMX claims on prototype_unisolated MUST fail closed with 400
  const refutedA64 = validateMetalStatusPayload(
    JSON.stringify({
      schema: 'vm-status-v1',
      isas: [
        {
          id: 'aarch64',
          isolation_mode: 'prototype_unisolated',
          isolation: 'VTTBR_EL2 Stage-2 Firewall (4KB W^X)',
          privilege_transition: 'EL2 -> EL0',
        },
      ],
    })
  );
  assert.equal(refutedA64.ok, false);
  assert.equal(refutedA64.status, 400);
  assert.equal(refutedA64.error, 'refuted_metal_isolation_claim');

  const refutedX86 = validateMetalStatusPayload(
    JSON.stringify({
      schema: 'vm-status-v1',
      isas: [
        {
          id: 'x86_64',
          isolation_mode: 'prototype_unisolated',
          isolation: '4KB EPT W^X + Locked VT-d SLPT DMA',
          privilege_transition: 'PVH 32->64 Ring-0 -> VMX/EPT',
        },
      ],
    })
  );
  assert.equal(refutedX86.ok, false);
  assert.equal(refutedX86.status, 400);
  assert.equal(refutedX86.error, 'refuted_metal_isolation_claim');

  // Consolidation Council & Deep Research docs resolve cleanly in docs_data.js
  const cnl = lookupDocByToken('CNL-20261220-BC75');
  assert.ok(cnl, 'Expected CNL-20261220-BC75 in docs_data.js');
  assert.equal(cnl.repo, 'system');
  assert.equal(cnl.path, 'docs/council/CNL-20261220-BC75_verified_metal_consolidation.md');

  const dr = lookupDocByToken('DR-20261220-1C48');
  assert.ok(dr, 'Expected DR-20261220-1C48 in docs_data.js');
  assert.equal(dr.repo, 'system');
  assert.equal(dr.path, 'docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md');

  // Live consolidated #soc Wasm core 1: public/metal-smt.wasm (QF_BV + stage0-lrat-check)
  const smtWasm = fs.readFileSync(path.join(ROOT, 'public/metal-smt.wasm'));
  assert.ok(smtWasm.length < 48 * 1024, `metal-smt.wasm exceeded 48 KiB: ${smtWasm.length}`);
  const { instance: smtInst } = await WebAssembly.instantiate(smtWasm, {});
  assert.equal(smtInst.exports.smt_solve_pcbm(262144, 1500, 1024, 4096, 0x1f), 0);
  const safeRes = readSmtResultFromMemory(smtInst.exports.memory, smtInst.exports.smt_result_ptr());
  assert.equal(safeRes.lratVerified, 1);
  assert.ok(safeRes.numClauses > 500);
  for (const [mask, expectedRule] of [[0x1e, 1], [0x1d, 3], [0x1b, 4], [0x17, 5], [0x0f, 2]]) {
    assert.equal(smtInst.exports.smt_solve_pcbm(262144, 1500, 1024, 4096, mask), 1);
    const mutRes = readSmtResultFromMemory(smtInst.exports.memory, smtInst.exports.smt_result_ptr());
    assert.equal(mutRes.violatedRule, expectedRule);
  }

  // Live consolidated #soc Wasm core 2: public/metal-trace.wasm (Trace2FSM .vmt -> .hcd)
  const traceWasm = fs.readFileSync(path.join(ROOT, 'public/metal-trace.wasm'));
  assert.ok(traceWasm.length < 32 * 1024, `metal-trace.wasm exceeded 32 KiB: ${traceWasm.length}`);
  const { instance: traceInst } = await WebAssembly.instantiate(traceWasm, {});
  const c0 = traceInst.exports.trace_load_profile(0, 0);
  assert.equal(traceInst.exports.trace_run_classifier(c0), 1);
  const s0 = readTraceStatsFromMemory(traceInst.exports.memory, traceInst.exports.trace_stats_ptr());
  assert.equal(s0.hcdValid, 1);
  assert.equal(s0.barrierViolations, 0);
  const c1 = traceInst.exports.trace_load_profile(1, 1);
  assert.equal(traceInst.exports.trace_run_classifier(c1), 0);
  const s1 = readTraceStatsFromMemory(traceInst.exports.memory, traceInst.exports.trace_stats_ptr());
  assert.ok(s1.barrierViolations >= 1);

  // Zero outbound metal.thisness.us links anywhere in public/*.js
  for (const f of fs.readdirSync(path.join(ROOT, 'public'))) {
    if (!f.endsWith('.js')) continue;
    const src = fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
    assert.ok(!src.includes('metal.thisness.us'), `Stale metal.thisness.us reference found in public/${f}`);
  }
});

test('differential parity: compiled public/stage0_lrat.wasm agrees 100% with Lean CIC_0 mirror across all 5 presets', async () => {
  const wasmBytes = fs.readFileSync(path.join(ROOT, 'public/stage0_lrat.wasm'));
  assert.ok(wasmBytes.length < 16 * 1024, `stage0_lrat.wasm (${wasmBytes.length} B) should stay tiny`);
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const expBytes = new Uint8Array(STAGE0_VCG_CANONICAL_CNF_BYTES);

  for (const preset of STAGE0_LRAT_PRESETS) {
    const jsRes = verifyStage0VcgLrat0(STAGE0_VCG_CNF, preset.containerCnf, preset.steps);
    const cnfWire = encodePackedCnfWire(preset.containerCnf);
    const lratWire = encodeBinaryLratWire(preset.steps);
    const wasmRes = verifyWithStage0LratWasm(instance, expBytes, cnfWire, lratWire, 6);
    assert.ok(wasmRes, `wasmRes missing for ${preset.id}`);
    assert.equal(wasmRes.ok, jsRes.ok, `bound verdict mismatch on ${preset.id}`);
    assert.equal(wasmRes.unboundOk, jsRes.lratOk, `unbound LRAT verdict mismatch on ${preset.id}`);
    assert.equal(wasmRes.ok, preset.expectedOk, `unexpected verdict on ${preset.id}`);
  }
});

