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
  STAGE0_LRAT_PRESETS,
  encodePackedCnfWire,
  decodePackedCnfWire,
  encodeBinaryLratWire,
  decodeBinaryLratWire,
  verifyStage0VcgLrat0,
  verifyWithStage0LratWasm,
} from '../public/engine_ui.js';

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
});

test('metal-status.json schema, Worker route, and lazy size budgets hold', () => {
  const metalJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/metal-status.json'), 'utf8'));
  assert.equal(metalJson.schema, 'vm-status-v1');
  assert.ok(metalJson.crate_count >= 12);
  assert.equal(metalJson.external_deps, 0);
  assert.equal(metalJson.isas.length, 2);

  const workerSrc = fs.readFileSync(path.join(ROOT, 'src/worker.ts'), 'utf8');
  assert.ok(workerSrc.includes("pathname === '/metal-status.json'"));
  assert.ok(workerSrc.includes("target === 'metal-status.json'"));
  assert.ok(workerSrc.includes("parsed.schema !== 'vm-status-v1'"));

  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  assert.ok(wranglerSrc.includes('"/metal-status.json"'));

  const liveUiSrc = fs.readFileSync(path.join(ROOT, 'public/live_ui.js'), 'utf8');
  assert.ok(liveUiSrc.includes("dest.kind === 'engine'"));
  assert.ok(liveUiSrc.includes('physproof|system|live|forge|metal|quantuminfo'));

  const engineGz = zlib.gzipSync(fs.readFileSync(path.join(ROOT, 'public/engine_ui.js'))).length;
  assert.ok(engineGz < 48 * 1024, `engine_ui.js gzip ${engineGz} exceeded 48 KiB budget`);
  const receiptGz = zlib.gzipSync(fs.readFileSync(path.join(ROOT, 'public/receipt_card.js'))).length;
  assert.ok(receiptGz < 8 * 1024, `receipt_card.js gzip ${receiptGz} exceeded 8 KiB budget`);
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

