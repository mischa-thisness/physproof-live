// These tests run the compiled Wasm files, so they need a build of the crates (`npm run build:wasm`).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { loadKernel } from '../scripts/publish_proofs.mjs';
import './helpers/worker.mjs'; // lets Node import the Worker's TypeScript and Wasm files

const ROOT = path.resolve(import.meta.dirname, '..');
const load = async (rel) => (await WebAssembly.instantiate(fs.readFileSync(path.join(ROOT, rel)))).instance.exports;

/** [values, p50, p95, p99] */
const QUANTILES = [
  [[7], 7, 7, 7],
  [[20, 10], 20, 20, 20],
  [[1, 100], 100, 100, 100],
  [[5, 4, 3, 2, 1], 3, 5, 5],
  [Array.from({ length: 101 }, (_, i) => i + 1), 51, 96, 100],
];

test('edge.wasm and log.wasm: p95 and p99 of a few values are never below p50', async () => {
  const edge = await load('src/edge.wasm');
  const log = await load('public/log.wasm');
  for (const [values, ...expected] of QUANTILES) {
    const at = edge.scratch_ptr((values.length + 8) * 8);
    new Float64Array(edge.memory.buffer, at, values.length).set(values);
    edge.quantiles_f64(values.length);
    assert.deepEqual([...new Float64Array(edge.memory.buffer, at + values.length * 8, 6)].slice(1, 4), expected);

    const buf = log.num_buf_ptr(values.length);
    new Float64Array(log.memory.buffer, buf, values.length).set(values);
    log.quantiles(values.length);
    assert.deepEqual([...new Float64Array(log.memory.buffer, log.quant_out_ptr(), 6)].slice(1, 4), expected);
  }
});

test('edge.wasm: programs that read /lab-magic.json and /lab-ym.json count as API agents', async () => {
  const { classifyActorWasm } = await import('../src/edge_wasm.ts');
  for (const name of ['lab-magic', 'lab-ym', 'lab-zeta']) {
    const actor = classifyActorWasm({ ua: 'curl/8.5.0', accept: '*/*', path: `/${name}.json`, access_mode: 'edge-http' });
    assert.equal(actor.agent_kind, 'api-agent', name);
  }
});

/** A graph file in which module `from` imports module `to` for each pair in `edges`. */
async function loadGraph(nodes, edges) {
  const graph = await load('public/graph.wasm');
  const file = new DataView(new ArrayBuffer(32 + nodes.length * 16 + edges.length * 8));
  [0x474c5050, 1, nodes.length, edges.length, 1, 32, 32 + nodes.length * 16, 0].forEach((v, i) => file.setUint32(i * 4, v, true));
  nodes.forEach(({ x = 0, y = 0, sorry = false, radius = 2 }, i) => {
    file.setFloat32(32 + i * 16, x, true);
    file.setFloat32(36 + i * 16, y, true);
    file.setUint32(40 + i * 16, sorry ? 2 << 16 : 0, true);
    file.setFloat32(44 + i * 16, radius, true);
  });
  edges.flat().forEach((v, i) => file.setUint32(32 + nodes.length * 16 + i * 4, v, true));
  const at = graph.alloc_pplg(file.byteLength);
  new Uint8Array(graph.memory.buffer, at, file.byteLength).set(new Uint8Array(file.buffer));
  assert.equal(graph.load_pplg(file.byteLength), nodes.length);
  return graph;
}

test('graph.wasm names a gap on which exactly one module depends, and counts 0 without gaps', async () => {
  const worst = async (nodes) => {
    const graph = await loadGraph(nodes, [[0, 1]]);
    graph.analyze_and_layout(1);
    return [...new Int32Array(graph.memory.buffer, graph.summary_ptr(), 3)].slice(1);
  };
  assert.deepEqual(await worst([{}, { sorry: true }, {}]), [1, 1]);
  assert.deepEqual(await worst([{}, {}, {}]), [0, -1]);
});

test('graph.wasm: a click on the outer part of a large module hits it, and the nearest centre wins', async () => {
  // Module 0 goes through the SIMD path (four at a time), module 4 through the loop for the rest.
  const large = { radius: 16 }; // hit up to 0.01 + 16 * 0.004 = 0.074
  const graph = await loadGraph([{ x: -1, ...large }, { x: 3 }, { x: 3 }, { x: 3 }, { x: 1, ...large }], []);
  for (const [node, x] of [[0, -1], [4, 1]]) {
    for (const distance of [0, 0.0101, 0.05, 0.073]) assert.equal(graph.pick_node(x + distance, 0, 0.01), node);
    assert.equal(graph.pick_node(x + 0.075, 0, 0.01), -1);
  }
  const close = await loadGraph([{ x: 0, ...large }, { x: 0.05 }, { x: 3 }, { x: 3 }], []);
  assert.equal(close.pick_node(0.045, 0, 0.01), 1);
});

test('kernel.wasm answers a file with ids that are not declared above, instead of hanging or stopping', { timeout: 20_000 }, async () => {
  const verify = await loadKernel();
  const meta = { meta: { exporter: { name: 'lean4export', version: '3.1.0' }, format: { version: '3.1.0' }, lean: { githash: 'test', version: '4.36.0' } } };
  const report = (...records) => verify(Buffer.from([meta, { in: 1, str: { pre: 0, str: 'I' } }, ...records].map((r) => JSON.stringify(r)).join('\n')), 'I');

  const dangling = await report({ axiom: { name: 1, levelParams: [], type: 9, isUnsafe: false } });
  assert.match(dangling.error ?? dangling.objection, /'type' refers to id 9/);
  const ownPart = await report({ ie: 0, sort: 0 }, { ie: 1, app: { fn: 1, arg: 1 } });
  assert.match(ownPart.error ?? ownPart.objection, /'fn' refers to id 1/);
});
