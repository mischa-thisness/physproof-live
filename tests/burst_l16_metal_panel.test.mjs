import assert from 'node:assert/strict';
import test from 'node:test';

import { mountSocMetalPanel } from '../public/soc_metal_panel.js';

class FakeNode {
  constructor() { this.children = []; this.dataset = {}; this.style = {}; this.className = ''; this.textContent = ''; }
  append(...kids) { this.children.push(...kids); }
  appendChild(kid) { this.children.push(kid); return kid; }
  replaceChildren(...kids) { this.children = kids; }
  addEventListener() {}
  setAttribute() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  insertBefore(kid) { this.children.unshift(kid); return kid; }
  prepend(...kids) { this.children.unshift(...kids); }
  classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  *walk() { yield this; for (const c of this.children) if (c instanceof FakeNode) yield* c.walk(); }
}

/** Mounts the panel with a solver that answers `status` and returns the text of the solver output. */
async function solverText(status) {
  const memory = { buffer: new ArrayBuffer(4096) };
  new DataView(memory.buffer).setUint32(0, status, true);
  const exports = {
    memory,
    smt_solve_pcbm: () => status, smt_result_ptr: () => 0,
    trace_load_profile: () => 0, trace_run_classifier: () => 1, trace_stats_ptr: () => 1024,
  };
  const saved = [globalThis.document, globalThis.fetch, WebAssembly.instantiate];
  globalThis.document = {
    head: new FakeNode(),
    createElement: () => new FakeNode(), createElementNS: () => new FakeNode(), createDocumentFragment: () => new FakeNode(),
    querySelector: () => null, querySelectorAll: () => [{ sheet: { cssRules: [1] } }],
  };
  globalThis.fetch = async (url) => {
    if (!String(url).endsWith('.wasm')) throw new Error('offline');
    return { arrayBuffer: async () => new ArrayBuffer(0) };
  };
  WebAssembly.instantiate = async () => ({ instance: { exports } });
  try {
    const host = new FakeNode();
    await mountSocMetalPanel(host);
    for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve));
    return [...host.walk()].map((n) => n.textContent).find((t) => /^\[.*CHECK SAFE LIMITS/.test(t)) || '';
  } finally {
    [globalThis.document, globalThis.fetch, WebAssembly.instantiate] = saved;
  }
}

test('a solver without a result is not shown as a counterexample', async () => {
  const none = await solverText(2);
  assert.match(none, /^\[NO RESULT/);
  assert.doesNotMatch(none, /COUNTEREXAMPLE|witness/);
  assert.match(await solverText(1), /^\[SAT COUNTEREXAMPLE KILLED/);
  assert.match(await solverText(0), /^\[UNSAT PROVED/);
});
