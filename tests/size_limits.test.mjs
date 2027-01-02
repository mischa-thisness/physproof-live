import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

// The largest size in bytes that each of these files may have. No other test repeats a limit from this list.
// scripts/extract_physproof.py reads the ones for app.js, app.css and tips.wasm from here for TRUST.md.
const LIMITS = {
  // Loaded with the first view
  'public/app.js': 132_000,
  'public/app.css': 145_000,
  'public/physproof.wasm': 8_191,

  // Loaded when a view needs them
  'public/live_ui.js': 345_000,
  'public/live_intel.css': 104_999,
  'public/tooltips.js': 23_999,
  'public/data/lab.json': 16_383,
  'public/engine_ui.js': 40_000,
  'public/engine_stages.js': 60_000,
  'public/engine_witness.js': 17_000,
  'public/engine_plain.js': 21_000,
  'public/tip_touch.js': 9_000,
  'public/tip_hint.js': 2_500,
  'public/tips.wasm': 640_000,
  'public/ui.wasm': 16_383,
  'public/log.wasm': 16_383,
  'public/graph.wasm': 32_767,
  'public/riscv.wasm': 102_399,
  'public/soc.wasm': 32_767,
  'public/control.wasm': 65_535,
  'public/stage0_lrat.wasm': 16_383,
  'public/metal-smt.wasm': 49_151,
  'public/metal-trace.wasm': 32_767,
  'public/quality.wasm': 16_383,

  // Runs on the server
  'src/edge.wasm': 16_383,
};

test('no file is larger than its limit', () => {
  const tooLarge = Object.entries(LIMITS)
    .map(([file, limit]) => ({ file, limit, size: fs.statSync(path.join(ROOT, file)).size }))
    .filter(({ size, limit }) => size > limit)
    .map(({ file, size, limit }) => `${file} has ${size} bytes, at most ${limit} are allowed`);
  assert.deepEqual(tooLarge, []);
});
