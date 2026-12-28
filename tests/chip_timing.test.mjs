// The demo tile's layout is clean but misses its target clock. Every place that shows the tile has to say so.
import assert from 'node:assert/strict';
import test from 'node:test';

import { conveyorStages, dieResultLines, dieTiming, liveStageText } from '../public/soc_ui.js';

const tile = {
  status: 'timing_missed', fmax_mhz: 28.94, clock_period_ns: 20, setup_wns_ns: -14.55, ppls_cell_count: 5692,
  die_w_um: 185.515, die_h_um: 196.235, magic_drc_errors: 0, netgen_lvs_errors: 0,
};
const manifest = (sky) => ({
  eda: {
    sky130_librelane: sky,
    yosys_equiv: { status: 'pass', modules: { a: { status: 'proved_equiv' } } },
    yosys_ecp5: { status: 'pass', modules: { a: {} } },
  },
});

test('a missed clock is named wherever the tile is shown', () => {
  assert.equal(dieTiming(tile), 'TIMING NOT MET: 28.94 of 50 MHz');
  assert.match(dieResultLines(manifest(tile))[0], /TIMING NOT MET/);
  assert.match(conveyorStages(manifest(tile)).at(-1).sub, /TIMING NOT MET/);
});

test('a tile that keeps its clock, and one without a result, are not called late', () => {
  const pass = { ...tile, status: 'pass', fmax_mhz: 51.2 };
  assert.equal(dieTiming(pass), 'timing met, up to 51.2 MHz');
  assert.match(conveyorStages(manifest(pass)).at(-1).sub, /TIMING MET/);
  assert.equal(dieTiming({ status: 'incomplete' }), 'timing not known');
  assert.doesNotMatch(conveyorStages(manifest(undefined)).at(-1).sub, /TIMING/);
});

test('the message of a finished run is not shown as the state of the chip', () => {
  const old = [{ text: 'PhysProof-SoC v0.2.0 PASS: 48/48 kernel theorems, 11/11 HW mutants killed, soc.wasm 16578 B.' }];
  assert.equal(liveStageText(old, { active: false }), '');
  assert.equal(liveStageText(old, null, 'an earlier step'), '', 'no session, no run');
  assert.equal(liveStageText([], { active: true }, 'an earlier step'), 'an earlier step');
  const running = liveStageText(old, { active: true });
  assert.ok(running.length === 48 && running.endsWith('…'), 'a cut message says that it is cut');
  assert.equal(liveStageText([{ text: 'yosys equiv 3/11' }], { active: true }), 'yosys equiv 3/11');
  const shown = (session) => conveyorStages(manifest(undefined), { liveStage: liveStageText(old, session) }).at(-1).sub;
  assert.equal(shown({ active: false }), 'SKY130 PPLS not loaded');
  assert.equal(shown({ active: true }), running);
});
