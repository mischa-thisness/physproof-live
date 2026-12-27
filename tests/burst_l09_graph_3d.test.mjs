import assert from 'node:assert/strict';
import test from 'node:test';

import { BoundedDirector, LiveChoreographyState, createGraph3DEngine } from '../public/graph_3d.js';
import { GL2_CRYSTAL_FS, GRAPH_3D_WGSL } from '../public/graph_3d_shaders.js';

const DAY_MS = 24 * 3600 * 1000;

test('a build that finished days ago does not light its compute ring', () => {
  const build = (updated_at, status = 'success') => ({ status, updated_at, host: { compute_pool: 'U1' }, modules: [] });
  const rigFor = (b) => new LiveChoreographyState().ingestComputeBuild(b, () => -1, 2500);
  assert.equal(rigFor(build(Date.now() - 3 * DAY_MS)).active, false);
  assert.equal(rigFor(build(Date.now() - 60_000)).active, true);
  assert.equal(rigFor(build(Date.now() - 3 * DAY_MS, 'running')).active, true);
});

test('a room without active_modules lights its station from its session status', () => {
  const ch = new LiveChoreographyState();
  const station = (id) => ch.roomStations.find((r) => r.id === id);
  ch.ingestRoomStatus({
    rooms: {
      soc: { status: { active: true, active_module: 'PhysProofSoC.Vault' } },
      engine: { status: { active: true, active_module: '' } },
      control: { status: { active: false, active_module: 'Old.Module' } },
      'lean-os': { status: null },
    },
  }, 1000);
  assert.equal(station('soc').active, true);
  assert.deepEqual(station('soc').activeModules, ['PhysProofSoC.Vault']);
  assert.equal(station('engine').active, true);
  assert.deepEqual(station('engine').activeModules, []);
  assert.equal(station('control').active, false);
  assert.deepEqual(station('control').activeModules, []);
  assert.equal(station('lean-os').active, false);
});

test('the director lets go of a target whose event has died out', () => {
  const dir = new BoundedDirector();
  dir.setEnabled(true, 0);
  const cam = { az: 0, elev: 0.5, dist: 2, tx: 0, ty: 0, tz: 0.4 };
  dir.recordEvent({ clusterKey: 'kilo', x: 0.7, y: 0.1, z: 0.5, weight: 6, priority: true, nowMs: 0 });
  let now = 0;
  while (dir.candidates.has('kilo')) {
    now += 16;
    dir.step(cam, 0.016, now);
    assert.ok(now < 60_000, 'the event must die out');
  }
  dir.recordEvent({ clusterKey: 'area:1', x: -0.7, y: 0.1, z: 0.5, weight: 1.4, nowMs: now });
  dir.step(cam, 0.016, now + 16);
  assert.equal(dir.activeTarget?.key, 'area:1');
});

test('slab intersection returns the normal that faces the viewer', () => {
  const inWgsl = [...GRAPH_3D_WGSL.matchAll(/select\((-?nk), (-?nk), t1 > t2\)/g)];
  const cap = [...GRAPH_3D_WGSL.matchAll(/select\((-?1\.0), (-?1\.0), t1 > t2\)/g)];
  const inGlsl = [...GL2_CRYSTAL_FS.matchAll(/nh = \(t1 > t2\) \? (-?)ns\[k\] : (-?)ns\[k\];/g)];
  assert.equal(inWgsl.length, 1);
  assert.equal(cap.length, 1);
  assert.equal(inGlsl.length, 1);
  const sign = (s) => (s.startsWith('-') ? -1 : 1);
  const pick = {
    slabs: (swap) => sign(swap ? inWgsl[0][2] : inWgsl[0][1]),
    cap: (swap) => sign(swap ? cap[0][2] : cap[0][1]),
    webgl2: (swap) => sign(swap ? inGlsl[0][1] : inGlsl[0][2]),
  };
  // One slab |x| <= 1 along its own normal, seen from both sides.
  for (const [name, normal] of Object.entries(pick)) {
    for (const [ro, rd] of [[-3, 1], [3, -1]]) {
      const t1 = (-1 - ro) / rd;
      const t2 = (1 - ro) / rd;
      assert.ok(normal(t1 > t2) * rd < 0, `${name}: the entry normal must point against the ray (ro=${ro})`);
    }
  }
});

const NODES = 4;
/** Every property is a function that returns another such object. */
const thing = () => new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => thing()) });

/** Runs `body` with a small fake page. `gpuDevice` turns WebGPU on, `webgl2` turns WebGL2 on. */
async function withFakePage({ gpuDevice = null, webgl2 = false }, body) {
  const ids = new Map();
  const raf = new Map();
  let rafSeq = 0;
  let now = 1000;
  const anyCall = () => new Proxy({}, { get: (_t, k) => (/^[A-Z0-9_]+$/.test(String(k)) ? 1 : () => ({})) });
  const makeEl = () => {
    let id = '';
    const listeners = new Map();
    const el = {
      hidden: false, width: 800, height: 600, children: [], parentElement: null,
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      get id() { return id; },
      set id(v) { id = v; ids.set(v, el); },
      setAttribute() {}, setPointerCapture() {}, releasePointerCapture() {}, hasPointerCapture: () => false,
      append(...cs) { cs.forEach((c) => el.appendChild(c)); },
      appendChild(c) { if (c && typeof c === 'object') c.parentElement = el; el.children.push(c); return c; },
      prepend(c) { el.appendChild(c); },
      replaceChildren(...cs) { el.children = []; el.append(...cs); },
      insertAdjacentElement(_where, c) { el.parentElement.appendChild(c); },
      replaceWith(c) { ids.set(id, c); },
      remove() { if (ids.get(id) === el) ids.delete(id); },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
      getContext: (kind) => (kind === 'webgpu' ? (gpuDevice ? thing() : null) : kind === 'webgl2' && webgl2 ? anyCall() : null),
      addEventListener(type, fn) { listeners.set(type, [...(listeners.get(type) || []), fn]); },
      fire(type, ev) { for (const fn of listeners.get(type) || []) fn({ button: 0, pointerId: 1, pointerType: 'mouse', preventDefault() {}, ...ev }); },
    };
    return el;
  };
  const bits = new Proxy({}, { get: () => 1 });
  const globals = {
    document: {
      documentElement: makeEl(), hidden: false, fullscreenElement: null,
      createElement: makeEl, createDocumentFragment: makeEl, createTextNode: String,
      getElementById: (id) => ids.get(id) || null, addEventListener() {},
    },
    window: { innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1, matchMedia: () => ({ matches: true }), addEventListener() {} },
    navigator: gpuDevice
      ? { gpu: { requestAdapter: async () => ({ requestDevice: async () => gpuDevice }), getPreferredCanvasFormat: () => 'bgra8unorm' } }
      : {},
    requestAnimationFrame: (fn) => { raf.set(++rafSeq, fn); return rafSeq; },
    cancelAnimationFrame: (id) => raf.delete(id),
    fetch: async () => ({ ok: false }),
    GPUBufferUsage: bits, GPUTextureUsage: bits, GPUShaderStage: bits, GPUColorWrite: bits,
  };
  const before = Object.keys(globals).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  const realNow = performance.now;
  for (const [k, value] of Object.entries(globals)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  performance.now = () => now;

  const memory = new WebAssembly.Memory({ initial: 1 });
  const pos = new Float32Array(memory.buffer, 64, NODES * 4);
  for (let i = 0; i < NODES; i++) pos.set([0.4 + i * 0.1, 0.2, 0.2 + i * 0.2, 0.01], i * 4);
  const stageEl = makeEl();
  const selected = [];
  const ctx = {
    stageEl, labelsEl: null, nodeCount: NODES,
    graphWasm: {
      memory, compute_layout_3d: () => NODES, compute_trunks_3d: () => 0, pos3d_ptr: () => 64,
      trunks_f32_ptr: () => 512, barrel_mask_ptr: () => 1024, set_z_clip_3d() {}, pick_node_3d: () => 2,
    },
    nodePaths: Array.from({ length: NODES }, (_, i) => `PhysProof.Mod${i}`),
    areaIds: new Uint16Array(NODES), nodeFlags: new Uint16Array(NODES), nodeRadii: new Float32Array(NODES).fill(4),
    nodeShapes: new Uint8Array(NODES), nodeAxiomMask: new Uint8Array(NODES), nodeScopeGrade: new Uint8Array(NODES),
    nodeEmpTier: new Uint8Array(NODES), epistF32: new Float32Array(NODES * 4), metricsF32: new Float32Array(NODES * 4),
    extMetaF32: new Float32Array(NODES * 4), stateF32: new Float32Array(NODES * 4), liveF32: new Float32Array(NODES * 4),
    layerDepth: new Int32Array(NODES), debtHop: new Int16Array(NODES).fill(-1),
    outAdj: [[], [0], [1], [2]], inAdj: [[1], [2], [3], []], barrelIds: new Set(), pillarIds: new Set(), areaSectorLabels: [],
    resolveModuleId: () => -1, onHoverNode() {}, onSelectNode: (id) => selected.push(id), onStatusText() {},
    getViewState: () => ({ lensMode: 0, selectedId: -1, hoveredId: -1, hasSearch: false }),
  };
  const page = {
    ctx, ids, selected, raf,
    frame(toMs) {
      now = toMs;
      const fns = [...raf.values()];
      raf.clear();
      for (const fn of fns) fn(now);
    },
  };
  try {
    await body(page);
  } finally {
    page.engine?.destroy();
    performance.now = realNow;
    for (const [k, desc] of before) {
      if (desc) Object.defineProperty(globalThis, k, desc);
      else delete globalThis[k];
    }
  }
}

test('without WebGPU and WebGL2 the 3D view refuses to start and leaves nothing behind', async () => {
  await withFakePage({}, async ({ ctx, ids }) => {
    await assert.rejects(createGraph3DEngine(ctx), /WebGPU nor WebGL2/);
    for (const id of ['graph-canvas-3d', 'graph-hud-3d', 'graph-3d-footnote', 'graph-3d-verbatim', 'graph-3d-disambig', 'graph-3d-ambient-hud']) {
      assert.equal(ids.has(id), false, `${id} must be removed again`);
    }
  });
});

test('a slow drag is not a click, a still press is one', async () => {
  await withFakePage({ webgl2: true }, async (page) => {
    page.engine = await createGraph3DEngine(page.ctx);
    page.engine.enter3D();
    const canvas = page.ids.get('graph-canvas-3d');
    canvas.fire('pointerdown', { clientX: 100, clientY: 100 });
    for (let i = 1; i <= 30; i++) canvas.fire('pointermove', { clientX: 100 + i, clientY: 100 });
    canvas.fire('pointerup', { clientX: 130, clientY: 100 });
    assert.deepEqual(page.selected, []);
    canvas.fire('pointerdown', { clientX: 200, clientY: 100 });
    canvas.fire('pointermove', { clientX: 201, clientY: 100 });
    canvas.fire('pointerup', { clientX: 201, clientY: 100 });
    assert.deepEqual(page.selected, [2]);
  });
});

test('build-wave edges leave the screen once they are older than 4 s', async () => {
  await withFakePage({ webgl2: true }, async (page) => {
    page.engine = await createGraph3DEngine(page.ctx);
    page.engine.enter3D();
    page.engine.ingestLiveEvent({ kind: 'lean', text: 'built' }, { primaryId: 1, allIds: [1], op: { kind: 'built', label: 'BUILT' } });
    page.frame(1016);
    assert.ok(page.engine.getDebugState().activeCapsules > 0);
    for (let t = 1032; t < 5200; t += 16) page.frame(t);
    assert.equal(page.engine.getDebugState().activeCapsules, 0);
  });
});

function fakeDevice() {
  const uniforms = [];
  let lose;
  const lost = new Promise((resolve) => { lose = resolve; });
  const queue = { writeBuffer: (_b, _o, data) => { if (data.length === 64) uniforms.push(data.slice()); }, writeTexture() {}, submit() {} };
  const own = { lost, queue, addEventListener() {} };
  const device = new Proxy(own, { get: (t, k) => (k in t ? t[k] : k === 'then' ? undefined : () => thing()) });
  return { device, uniforms, lose };
}

test('the crystal shader reads no more light slots than there are live lights', async () => {
  const { device, uniforms } = fakeDevice();
  await withFakePage({ gpuDevice: device }, async (page) => {
    page.engine = await createGraph3DEngine(page.ctx);
    page.engine.enter3D();
    page.ctx.liveF32[0] = 2;
    page.frame(1016);
    assert.equal(uniforms.at(-1)[43], 2);
    page.ctx.liveF32[0] = 0;
    page.frame(1032);
    assert.equal(page.engine.getDebugState().activeEmitters, 1);
    assert.equal(uniforms.at(-1)[43], 1);
  });
});

test('a lost GPU device is reported to the page once, and not after destroy()', async () => {
  for (const destroyFirst of [false, true]) {
    const { device, lose } = fakeDevice();
    await withFakePage({ gpuDevice: device }, async (page) => {
      let reported = 0;
      page.ctx.onDeviceLost = () => { reported++; };
      page.engine = await createGraph3DEngine(page.ctx);
      assert.equal(page.engine.getDebugState().backend, 'WebGPU 3D α');
      if (destroyFirst) page.engine.destroy();
      lose({ reason: destroyFirst ? 'destroyed' : 'unknown' });
      await new Promise((r) => setImmediate(r));
      assert.equal(reported, destroyFirst ? 0 : 1);
    });
  }
});
