import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { uiWhatIfLoadPplg, uiWhatIfRankMarginal, uiWhatIfSimulate } from '../public/ui_wasm.js';

const PUBLIC = path.resolve(import.meta.dirname, '..', 'public');
const loadUi = async () => (await WebAssembly.instantiate(fs.readFileSync(path.join(PUBLIC, 'ui.wasm')))).instance.exports;
const graph = fs.readFileSync(path.join(PUBLIC, 'data', 'graph.bin'));

test('a bulk input over 2 MiB leaves the loaded What-If graph intact', async () => {
  const ui = await loadUi();
  assert.ok(uiWhatIfLoadPplg(ui, graph));
  const roots = uiWhatIfRankMarginal(ui).slice(0, 3).map((root) => root.id);
  const answers = () => [uiWhatIfSimulate(ui, roots), uiWhatIfRankMarginal(ui, roots)];
  const before = answers();
  for (const size of [3 << 20, (5 << 20) + 1, 1 << 20]) {
    const ptr = ui.bulk_ptr(size);
    assert.ok(ptr > 0);
    new Uint8Array(ui.memory.buffer, ptr, size).fill(0xff);
    assert.deepEqual(answers(), before, `after ${size} bytes`);
  }
});

test('a graph file over 2 MiB is not overwritten while it is read', async () => {
  const small = uiWhatIfLoadPplg(await loadUi(), graph);
  // The same graph, with its three tables moved behind 2 MiB of padding.
  const PAD = 2 << 20;
  const large = new Uint8Array(graph.length + PAD);
  large.set(graph.subarray(0, 32));
  large.set(graph, PAD);
  const view = new DataView(large.buffer);
  for (const at of [20, 24, 28]) {
    const offset = view.getUint32(at, true);
    if (offset) view.setUint32(at, offset + PAD, true);
  }
  assert.deepEqual(uiWhatIfLoadPplg(await loadUi(), large), small);
});
