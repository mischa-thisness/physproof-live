import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

import {
  BoundedDirector,
  LiveChoreographyState,
  computeLandauerEfficiency,
  computeSynchrotronGamma,
  createGraph3DEngine,
  efficiencyColorRGB,
  isBreakthroughLiveEvent,
  sanitizeMonumentLinks,
} from '../public/graph_3d.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Wave 1: graph.wasm 3D Minkowski monotonic Z (4,610/4,610), barrel exclusion, 1,155 trunks & <40 us SIMD pick', async () => {
  const wasmBytes = fs.readFileSync(path.join(ROOT, 'public', 'graph.wasm'));
  const brBytes = zlib.brotliCompressSync(wasmBytes, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
  });
  assert.ok(wasmBytes.byteLength < 32768, `public/graph.wasm raw ${wasmBytes.byteLength} B >= 32,768 B`);
  assert.ok(brBytes.byteLength < 12288, `public/graph.wasm Br-11 ${brBytes.byteLength} B >= 12,288 B`);

  const binBuf = fs.readFileSync(path.join(ROOT, 'public', 'data', 'graph.bin'));
  const ab = binBuf.buffer.slice(binBuf.byteOffset, binBuf.byteOffset + binBuf.byteLength);
  const dv = new DataView(ab);
  const V = dv.getUint32(8, true);
  const E = dv.getUint32(12, true);
  const nodesOff = dv.getUint32(20, true);
  const edgesOff = dv.getUint32(24, true);
  const extOff = dv.getUint32(28, true);

  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const ge = instance.exports;
  const pPtr = ge.alloc_pplg(ab.byteLength);
  new Uint8Array(ge.memory.buffer, pPtr, ab.byteLength).set(new Uint8Array(ab));
  // [MEDIUM-1] Reject oversized len > pplg_cap and verify clean heap_top reset on repeated load_pplg
  assert.equal(ge.load_pplg(ab.byteLength + 128), 0, 'load_pplg must reject len > pplg_cap');
  assert.equal(ge.load_pplg(ab.byteLength), V);
  assert.equal(ge.load_pplg(ab.byteLength), V, 'Repeated load_pplg must reset heap_top without leaking');

  const subSec = new Uint16Array(ge.memory.buffer, ge.sub_sector_ptr(), V);
  const subBounds = new Float32Array(ge.memory.buffer, ge.sub_bounds_ptr(), 128);
  for (let s = 0; s < 19; s++) {
    subBounds[s * 2] = (s / 19) * Math.PI * 2;
    subBounds[s * 2 + 1] = ((Math.PI * 2) / 19) * 0.94;
  }
  for (let i = 0; i < V; i++) {
    subSec[i] = (dv.getUint32(nodesOff + i * 16 + 8, true) & 0xffff) % 19;
  }
  ge.analyze_and_layout(9);

  // Verify barrel exclusion (auto-detect mega-barrel aggregator with out_degree > V / 2)
  const bmask = new Uint8Array(ge.memory.buffer, ge.barrel_mask_ptr(), V);
  const outDeg = new Uint32Array(V);
  for (let e = 0; e < E; e++) {
    if (dv.getUint8(extOff + V * 16 + e * 4 + 2) >= 5) continue;
    const s = dv.getUint32(edgesOff + e * 8, true);
    if (s < V) outDeg[s]++;
  }
  let megaBarrels = 0;
  for (let i = 0; i < V; i++) {
    if (outDeg[i] > (V >> 1)) {
      assert.equal(bmask[i], 1, `Mega-barrel aggregator node ${i} (outDeg=${outDeg[i]}) must be auto-excluded`);
      megaBarrels++;
    }
  }
  assert.ok(megaBarrels >= 1, 'Expected at least one mega-barrel aggregator in corpus');

  // Verify all 3 z_modes produce finite coordinates + consistent bundled trunks in [900, 1800]
  let refTrunks = -1;
  for (const zm of [0, 1, 2]) {
    assert.equal(ge.compute_layout_3d(zm), V);
    const pos3d = new Float32Array(ge.memory.buffer, ge.pos3d_ptr(), V * 4);
    let minR = Infinity;
    for (let i = 0; i < V; i++) {
      const x = pos3d[i * 4];
      const y = pos3d[i * 4 + 1];
      const z = pos3d[i * 4 + 2];
      assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
      assert.ok(z >= 0 && z <= 1.16, `z_mode=${zm} z=${z} out of [0, 1.16]`);
      const r = Math.hypot(x, y);
      if (r < minR) minR = r;
    }
    assert.ok(minR >= 0.245, `z_mode=${zm} violated open CIC_0 core (minR=${minR})`);
    const tc = ge.compute_trunks_3d(zm);
    assert.ok(tc >= 900 && tc <= 1800, `Expected bundled trunks in [900, 1800] for z_mode=${zm}, got ${tc}`);
    if (refTrunks < 0) refTrunks = tc;
    else assert.equal(tc, refTrunks, 'Trunk count must stay deterministic across all 3 z_modes');
  }

  // Verify strict monotonicity dz > 0 across 100% of non-barrel DAG edges in z_mode = 0
  ge.compute_layout_3d(0);
  const pos3d = new Float32Array(ge.memory.buffer, ge.pos3d_ptr(), V * 4);
  let monoOk = 0;
  let monoBad = 0;
  for (let e = 0; e < E; e++) {
    if (dv.getUint8(extOff + V * 16 + e * 4 + 2) >= 5) continue;
    const s = dv.getUint32(edgesOff + e * 8, true);
    const d = dv.getUint32(edgesOff + e * 8 + 4, true);
    if (bmask[s] || bmask[d]) continue;
    if (pos3d[s * 4 + 2] > pos3d[d * 4 + 2]) monoOk++;
    else monoBad++;
  }
  assert.ok(monoOk > 3500, `Expected > 3,500 monotonic non-barrel DAG edges, got ${monoOk}`);
  assert.equal(monoBad, 0, 'Strictly 0 non-monotonic edges allowed in Minkowski causal mode');

  // Verify SIMD128 pick_node_3d accuracy & < 40 us latency
  const cam = [0.0, -2.5, 1.8];
  const radii = new Float32Array(ge.memory.buffer, ge.radii_ptr(), V);
  const sphere = (i) => Math.max(0.012, radii[i] * 0.002);
  for (let i = 0; i < V; i += 11) {
    if (bmask[i]) continue;
    const hit = ge.pick_node_3d(
      cam[0], cam[1], cam[2],
      pos3d[i * 4] - cam[0], pos3d[i * 4 + 1] - cam[1], pos3d[i * 4 + 2] - cam[2],
      1.0, 1.0, 0.998
    );
    assert.ok(hit >= 0 && bmask[hit] === 0, `Expected non-barrel hit for ray toward node ${i}`);
    // The ray goes through the middle of node i. Only a node that the ray also meets, and that is nearer, may be hit instead.
    const at = (n) => [0, 1, 2].map((k) => pos3d[n * 4 + k] - cam[k]);
    const aim = at(i);
    const far = Math.hypot(...aim);
    const got = at(hit);
    const along = (got[0] * aim[0] + got[1] * aim[1] + got[2] * aim[2]) / far;
    const aside = Math.sqrt(Math.max(0, got[0] ** 2 + got[1] ** 2 + got[2] ** 2 - along ** 2));
    assert.ok(aside <= sphere(hit) + 1e-3, `ray toward node ${i} hit node ${hit}, ${aside.toFixed(3)} beside the ray`);
    assert.ok(along - sphere(hit) <= far + 1e-3, `ray toward node ${i} hit node ${hit}, which is behind it`);
  }

  const t0 = performance.now();
  for (let k = 0; k < 2000; k++) {
    const a = k * 0.017;
    ge.pick_node_3d(Math.cos(a) * 2.2, Math.sin(a) * 2.2, 1.4, -Math.cos(a), -Math.sin(a), -0.45, 1.0, 1.0, 0.999);
  }
  const usPerPick = ((performance.now() - t0) * 1000) / 2000;
  assert.ok(usPerPick < 40, `pick_node_3d must be < 40 us (got ${usPerPick.toFixed(2)} us)`);

  // [MEDIUM-2] Verify set_z_clip_3d excludes Z-clipped crystals from pick_node_3d
  let lowId = -1;
  for (let i = 0; i < V; i++) {
    if (!bmask[i] && pos3d[i * 4 + 2] < 0.08) { lowId = i; break; }
  }
  assert.ok(lowId >= 0, 'Expected at least one low-Z non-barrel node');
  ge.set_z_clip_3d(0.60, 1.15);
  const clippedHit = ge.pick_node_3d(
    cam[0], cam[1], cam[2],
    pos3d[lowId * 4] - cam[0], pos3d[lowId * 4 + 1] - cam[1], pos3d[lowId * 4 + 2] - cam[2],
    1.0, 1.0, 0.998
  );
  assert.ok(clippedHit < 0 || pos3d[clippedHit * 4 + 2] >= 0.60, 'pick_node_3d must never hit Z-clipped crystals');
  ge.set_z_clip_3d(-1e6, 1e6);
});

test('Wave 4: BoundedDirector suppresses 300-module/4s burst thrash, honors breakthrough cuts & 0ms manual preemption', () => {
  const dir = new BoundedDirector();
  dir.setEnabled(true, 0);
  const cam = { az: -1.0, elev: 0.56, dist: 2.38, tx: 0, ty: 0, tz: 0.44 };

  // 300-module / 4.0 s multi-sector build burst across 12 sectors
  let now = 0;
  const dt = 1 / 60;
  for (let frame = 0; frame < 240; frame++) {
    now = frame * dt * 1000;
    if (frame % 2 === 0) {
      for (let b = 0; b < 3; b++) {
        const sec = (frame + b) % 12;
        const ang = (sec / 12) * Math.PI * 2;
        dir.recordEvent({
          clusterKey: `area:${sec}`,
          nodeId: frame * 3 + b,
          x: Math.cos(ang) * 0.7,
          y: Math.sin(ang) * 0.7,
          z: 0.5,
          weight: 1.0,
          priority: false,
          nowMs: now,
        });
      }
    }
    dir.step(cam, dt, now);
  }
  assert.ok(dir.switchCount <= 2, `Expected <= 2 switches in 4s 300-module burst, got ${dir.switchCount}`);
  assert.ok(dir.peakSlewDegPerSec <= 11.2, `Peak slew ${dir.peakSlewDegPerSec.toFixed(2)} deg/s exceeded bounded limit`);

  // Priority breakthrough on opposite side (> 45 deg jump) after > 1.5s dwell triggers < 180 ms saccadic cut
  const oppAng = cam.az + Math.PI;
  now += 2000;
  dir.recordEvent({
    clusterKey: 'kilo:breakthrough',
    nodeId: 42,
    x: Math.cos(oppAng) * 0.8,
    y: Math.sin(oppAng) * 0.8,
    z: 0.9,
    weight: 8.0,
    priority: true,
    nowMs: now,
  });
  const resCut = dir.step(cam, dt, now + 16);
  assert.equal(resCut.switched, true, 'Breakthrough must preempt active shot after 1.5s guard');
  assert.equal(resCut.didCut, true, '> 45 deg jump must trigger < 180 ms saccadic dissolve cut');
  assert.equal(dir.isCutting(now + 50), true);
  assert.equal(dir.isCutting(now + 220), false);

  // 0 ms manual preemption: camera stops slewing immediately upon user input
  dir.notifyManualInput(now + 300);
  const azBefore = cam.az;
  const resManual = dir.step(cam, dt, now + 316);
  assert.equal(resManual.slewedDegPerSec, 0);
  assert.equal(cam.az, azBefore);
});

test('Wave 3: LiveChoreographyState build ring (400Hz), Feynman collapse, Kilonova, Unanchored Bus & Landauer synchrotrons', () => {
  const ch = new LiveChoreographyState();

  // 5,000 events at 400 Hz into 4,096-slot pre-allocated ring
  for (let i = 0; i < 5000; i++) {
    ch.pushBuildWave(i % 1800, (i % 67) / 67, 2, i * 2.5);
  }
  assert.equal(ch.waveTotal, 5000);
  assert.ok(ch.waveEnergy > 0 && ch.waveEnergy <= 1.0);

  // Feynman path-integral arc: active -> superseded decohere -> built collapse
  const a1 = ch.pushFeynmanArc(10, 20, [0.3, 0.2, 0.2], [0.4, 0.3, 0.6], 0, 7, 1000);
  const a2 = ch.pushFeynmanArc(10, 21, [0.3, 0.2, 0.2], [0.5, 0.1, 0.7], 1, 13, 1400);
  assert.equal(a1.state, 1, 'Superseded thinking branch must enter 0.84 s decoherence');
  assert.equal(a2.state, 0);
  assert.equal(ch.collapseFeynmanOnBuilt(21, 1600), 1);
  assert.equal(a2.state, 2, 'Kernel-built target must trigger 0.16 s stationary-phase geodesic collapse');

  // Breakthrough Kilonova + Monument links
  const mon = ch.spawnKilonova({
    nodeId: 21,
    pos: [0.5, 0.1, 0.7],
    title: 'BREAKTHROUGH · ChargedScalarField',
    summary: 'Discharged sorry cone',
    links: { journal: 'ms-1', verify: 'proof_kerr' },
    seq: 999,
    nowMs: 2000,
    futureConeIds: [22, 23, 24],
  });
  assert.equal(ch.waveShells.length, 1);
  assert.equal(ch.avramiByNode.size, 4);
  assert.equal(mon.links.journal, 'ms-1');

  // Untagged stderr -> Unanchored System Bus
  ch.recordFault({ nodeId: -1, pos: [0, 0, 0], modLabel: 'System', rawText: 'lake: unexpected EOF', seq: 1001, nowMs: 2100 });
  assert.equal(ch.unanchoredFaults.length, 1);

  // Wasserstein-Landauer thermodynamic efficiency & Schwinger relativistic gamma
  const etaClean = computeLandauerEfficiency(0.014);
  const etaRetry = computeLandauerEfficiency(0.18);
  assert.ok(etaClean > 0.70, `Clean build eta=${etaClean} should be > 0.70`);
  assert.ok(etaRetry < 0.25, `Retry loop eta=${etaRetry} should be < 0.25`);
  const colClean = efficiencyColorRGB(etaClean);
  const colRetry = efficiencyColorRGB(etaRetry);
  assert.ok(colClean[2] > colClean[0], 'High efficiency should map to sapphire-cyan');
  assert.ok(colRetry[0] > colRetry[2], 'Low efficiency should map to warm amber waste heat');

  const g5090 = computeSynchrotronGamma('RTX 5090', 60, 95);
  const gCpu = computeSynchrotronGamma('CPU High-RAM', 80, 0);
  assert.ok(g5090 >= 4.5 && g5090 <= 5.05);
  assert.ok(gCpu >= 1.25 && gCpu < 2.2 && g5090 > gCpu);

  // Compute build snapshot ingestion into Synchrotron rings + Room status ingestion
  const rig = ch.ingestComputeBuild(
    {
      status: 'running',
      host: { compute_pool: 'U1', accelerator: 'NVIDIA H100 80GB', ram_total_gb: 167 },
      summary: { cu_per_hr: 14.5, cu_consumed: 0.42 },
      samples: [{ cpu_pct: 48, gpu_pct: 91, ram_used_gb: 62 }],
      modules: [{ module: 'PhysProof.Physics.QFT.FreeField.ChargedScalarField', status: 'building' }],
    },
    () => 42,
    2500
  );
  assert.equal(rig.slot, 'U1');
  assert.equal(rig.active, true);
  assert.deepEqual(rig.targetNodeIds, [42]);

  ch.ingestRoomStatus({ rooms: { soc: { active: true, active_modules: ['PhysProofSoC.Vault', 'PhysProofSoC.Pmp'] } } }, 2600);
  const socRoom = ch.roomStations.find((r) => r.id === 'soc');
  assert.equal(socRoom.activeModules.length, 2);
});

test('Wave 2–4: Strict CSP (zero innerHTML, zero .style.* in graph_3d.js) & +0 B cold-boot isolation', () => {
  const g3dSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph_3d.js'), 'utf8');
  const shSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph_3d_shaders.js'), 'utf8');
  const gCss = fs.readFileSync(path.join(ROOT, 'public', 'graph.css'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  assert.ok(!/\.\s*innerHTML\s*=/.test(g3dSrc), 'public/graph_3d.js must have ZERO innerHTML assignments');
  assert.ok(!/\.\s*style\s*\./.test(g3dSrc), 'public/graph_3d.js must have ZERO inline .style.* mutations (strict CSP)');
  assert.ok(!/setAttribute\s*\(\s*['"]style['"]/.test(g3dSrc), 'public/graph_3d.js must have ZERO setAttribute("style") calls');
  assert.ok(!/data-tip-key/.test(g3dSrc), 'public/graph_3d.js must not add unregistered data-tip-key attributes');

  // Verify WGSL reserved keyword 'meta' is absent from shader struct fields
  assert.ok(!/\bmeta\s*:/.test(shSrc), 'WGSL shaders must never use reserved keyword "meta"');

  // Verify all new 3D/Ambient/Verbatim CSS lives strictly in lazy graph.css (+0 B on app.css)
  for (const sel of ['.g-3d-alpha-btn', '.graph-canvas-3d', '.graph-3d-footnote', '.graph-3d-verbatim', '.graph-3d-ambient-hud', '@keyframes ppl-ambient-lissajous']) {
    assert.ok(gCss.includes(sel), `public/graph.css missing selector ${sel}`);
    assert.ok(!appCss.includes(sel), `public/app.css must NOT contain lazy 3D selector ${sel}`);
  }
});

test('Red-Team Regressions: fullscreenchange exit, ON->OFF->ON race, link sanitization & breakthrough guard', async () => {
  // 1. Pure sanitizer & breakthrough predicate checks
  assert.equal(sanitizeMonumentLinks({ src: 'javascript:alert(1)' }).src, '');
  assert.equal(sanitizeMonumentLinks({ src: '//evil.com/payload.js' }).src, '');
  assert.equal(sanitizeMonumentLinks({ src: '?src=../../etc/passwd' }).src, '');
  assert.equal(sanitizeMonumentLinks({ src: '?src=docs/research/DR-20261225.md' }).src, 'docs/research/DR-20261225.md');
  assert.equal(sanitizeMonumentLinks({ journal: '../escape', verify: 'proof_ok-1' }).journal, '');
  assert.equal(sanitizeMonumentLinks({ verify: 'proof_ok-1' }).verify, 'proof_ok-1');

  assert.equal(isBreakthroughLiveEvent({ kind: 'lean', text: 'improved elaboration speed by 40%' }, { kind: 'built' }), false);
  assert.equal(isBreakthroughLiveEvent({ kind: 'status', text: '4 goals remain unproved' }, { kind: 'status' }), false);
  assert.equal(isBreakthroughLiveEvent({ kind: 'thinking', text: '[DISPATCH|breakthrough] proved inside thought trace' }, { kind: 'think' }), false);
  assert.equal(isBreakthroughLiveEvent({ kind: 'status', text: '[DISPATCH|breakthrough] zero-sorry closure' }, { kind: 'dispatch' }), true);
  assert.equal(isBreakthroughLiveEvent({ kind: 'proved', text: 'theorem proved' }, { kind: 'built' }), true);

  // 2. WCAG 2.2 SC 2.3.1 >= 400 ms waveShell cooldown & smooth waveFrontZ slew
  const ch = new LiveChoreographyState();
  ch.pushBuildWave(1, 0.1, 1, 100);
  ch.pushBuildWave(2, 0.9, 1, 105);
  assert.ok(Math.abs(ch.waveFrontZ - 0.1) < 1e-6, 'waveFrontZ must time-slew in prune(), not jump instantaneously on burst');
  ch.prune(0.2, 305);
  assert.ok(ch.waveFrontZ > 0.3 && ch.waveFrontZ < 0.7, `waveFrontZ should slew smoothly (got ${ch.waveFrontZ})`);
  ch.spawnKilonova({ nodeId: 1, pos: [0.3, 0.3, 0.3], title: 'A', summary: 'a', nowMs: 1000 });
  ch.spawnKilonova({ nodeId: 2, pos: [0.4, 0.4, 0.4], title: 'B', summary: 'b', nowMs: 1150 });
  assert.equal(ch.waveShells.length, 1, 'Second waveShell within 400 ms must be WCAG cooldown-throttled');
  ch.spawnKilonova({ nodeId: 3, pos: [0.5, 0.5, 0.5], title: 'C', summary: 'c', nowMs: 1450 });
  assert.equal(ch.waveShells.length, 2, 'WaveShell after >= 400 ms cooldown must spawn cleanly');

  // 3. Minimal in-process DOM harness for createGraph3DEngine lifecycle & DOM assertions
  const elementsById = new Map();
  const docListeners = new Map();
  const winListeners = new Map();
  let rafSeq = 0;
  const rafQueue = new Map();
  let fakeNow = 1000;

  function makeClassList() {
    const set = new Set();
    return {
      add: (...cs) => cs.forEach((c) => set.add(c)),
      remove: (...cs) => cs.forEach((c) => set.delete(c)),
      toggle: (c, force) => (force === undefined ? (set.has(c) ? (set.delete(c), false) : (set.add(c), true)) : (force ? (set.add(c), true) : (set.delete(c), false))),
      contains: (c) => set.has(c),
    };
  }
  // The engine refuses to start without a drawing backend, so give it a WebGL2 context that accepts every call.
  const fakeGl = new Proxy({}, { get: (_t, k) => (/^[A-Z0-9_]+$/.test(String(k)) ? 1 : () => ({})) });
  function makeEl(tag) {
    let _id = '';
    const listeners = new Map();
    const el = {
      tagName: String(tag).toUpperCase(),
      className: '',
      classList: makeClassList(),
      hidden: false,
      textContent: '',
      href: '',
      type: '',
      width: 800,
      height: 600,
      parentElement: null,
      children: [],
      childNodes: [],
      attributes: new Map(),
      get id() { return _id; },
      set id(v) {
        if (_id) elementsById.delete(_id);
        _id = String(v || '');
        if (_id) elementsById.set(_id, el);
      },
      setAttribute(k, v) { el.attributes.set(k, String(v)); },
      getAttribute(k) { return el.attributes.get(k) ?? null; },
      appendChild(c) { c.parentElement = el; el.children.push(c); el.childNodes.push(c); return c; },
      append(...cs) { cs.forEach((c) => el.appendChild(c)); },
      prepend(c) { c.parentElement = el; el.children.unshift(c); el.childNodes.unshift(c); },
      replaceChildren(...cs) { el.children.length = 0; el.childNodes.length = 0; cs.forEach((c) => el.appendChild(c)); },
      insertAdjacentElement(_pos, c) { el.parentElement?.appendChild(c); return c; },
      replaceWith(c) { if (el.parentElement) { const i = el.parentElement.children.indexOf(el); if (i >= 0) el.parentElement.children[i] = c; c.parentElement = el.parentElement; } },
      remove() { if (_id) elementsById.delete(_id); },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
      getContext: (kind) => (kind === 'webgl2' ? fakeGl : null),
      addEventListener(type, fn, opts) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
        opts?.signal?.addEventListener?.('abort', () => listeners.get(type)?.delete(fn));
      },
      click() { for (const fn of listeners.get('click') || []) fn({ preventDefault() {}, stopPropagation() {} }); },
    };
    return el;
  }

  const docEl = makeEl('html');
  let fsEl = null;
  docEl.requestFullscreen = () => {
    fsEl = docEl;
    return Promise.resolve();
  };

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevNav = globalThis.navigator;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;
  const prevFetch = globalThis.fetch;
  const prevPerfNow = performance.now.bind(performance);

  const stageEl = makeEl('div');
  stageEl.id = 'graph-stage';
  const graphViewEl = makeEl('section');
  graphViewEl.id = 'graph-view';
  graphViewEl.appendChild(stageEl);

  const addGlobalListener = (map, type, fn, opts) => {
    if (!map.has(type)) map.set(type, new Set());
    map.get(type).add(fn);
    opts?.signal?.addEventListener?.('abort', () => map.get(type)?.delete(fn));
  };
  const dispatchGlobal = (map, type, ev = {}) => {
    for (const fn of [...(map.get(type) || [])]) fn(ev);
  };

  globalThis.document = {
    documentElement: docEl,
    hidden: false,
    get fullscreenElement() { return fsEl; },
    exitFullscreen: () => { fsEl = null; return Promise.resolve(); },
    createElement: (t) => makeEl(t),
    createDocumentFragment: () => makeEl('fragment'),
    getElementById: (id) => elementsById.get(id) || null,
    addEventListener: (t, fn, o) => addGlobalListener(docListeners, t, fn, o),
  };
  globalThis.window = {
    innerWidth: 1440,
    innerHeight: 900,
    devicePixelRatio: 1,
    matchMedia: () => ({ matches: false }),
    addEventListener: (t, fn, o) => addGlobalListener(winListeners, t, fn, o),
  };
  Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
  globalThis.requestAnimationFrame = (fn) => {
    const id = ++rafSeq;
    rafQueue.set(id, fn);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => { rafQueue.delete(id); };
  globalThis.fetch = () => Promise.resolve({ ok: false });
  performance.now = () => fakeNow;

  const pumpRaf = (toMs) => {
    fakeNow = toMs;
    const fns = [...rafQueue.values()];
    rafQueue.clear();
    for (const fn of fns) fn(fakeNow);
  };

  let eng = null;
  try {
    const N = 4;
    const wasmMem = new WebAssembly.Memory({ initial: 1 });
    const posOff = 64;
    const posView = new Float32Array(wasmMem.buffer, posOff, N * 4);
    for (let i = 0; i < N; i++) {
      posView[i * 4] = 0.4 + i * 0.1;
      posView[i * 4 + 1] = 0.2;
      posView[i * 4 + 2] = 0.2 + i * 0.2;
      posView[i * 4 + 3] = 0.01;
    }
    const fakeWasm = {
      memory: wasmMem,
      compute_layout_3d: () => N,
      compute_trunks_3d: () => 0,
      pos3d_ptr: () => posOff,
      trunks_f32_ptr: () => 512,
      barrel_mask_ptr: () => 1024,
      set_z_clip_3d: () => {},
      pick_node_3d: () => -1,
    };
    const openedSources = [];
    eng = await createGraph3DEngine({
      stageEl,
      labelsEl: null,
      calloutEl: null,
      graphWasm: fakeWasm,
      nodeCount: N,
      edgeCount: 0,
      rows: Array.from({ length: N }, (_, i) => ({ path: `PhysProof.Mod${i}`, loc: 100, decls: 10 })),
      nodePaths: Array.from({ length: N }, (_, i) => `PhysProof.Mod${i}`),
      areaIds: new Uint16Array(N),
      nodeFlags: new Uint16Array(N),
      nodeRadii: new Float32Array(N).fill(4),
      nodeShapes: new Uint8Array(N),
      nodeAxiomMask: new Uint8Array(N),
      nodeScopeGrade: new Uint8Array(N),
      nodeEmpTier: new Uint8Array(N),
      nodeBridgeTier: new Uint8Array(N),
      nodeConstrPct: new Uint8Array(N),
      nodeElabMs: new Uint32Array(N),
      nodeDagNodes: new Uint32Array(N),
      epistF32: new Float32Array(N * 4),
      metricsF32: new Float32Array(N * 4),
      extMetaF32: new Float32Array(N * 4),
      stateF32: new Float32Array(N * 4),
      liveF32: new Float32Array(N * 4),
      layerDepth: new Int32Array([1, 2, 3, 4]),
      debtHop: new Int16Array(N).fill(-1),
      blastSize: new Uint16Array(N),
      outAdj: Array.from({ length: N }, () => []),
      inAdj: Array.from({ length: N }, () => []),
      barrelIds: new Set(),
      pillarIds: new Set(),
      siliconDirectIds: new Set(),
      siliconConeIds: new Set(),
      areaSectorLabels: [],
      subSectorMeta: [],
      resolveModuleId: () => 0,
      onOpenLiveFeed: () => {},
      onOpenSource: (s) => openedSources.push(s),
      onDirectorChange: () => {},
      onAmbientChange: () => {},
      getViewState: () => ({ lensMode: 0, sizeMode: 0, selectedId: -1, hoveredId: -1, hasSearch: false, liveFocusEnabled: false }),
      getActiveCallout: () => null,
      onHoverNode: () => {},
      onSelectNode: () => {},
      onStatusText: () => {},
    });

    // (a) [HIGH-1] Native fullscreen Escape -> fullscreenchange exits ambientMode cleanly
    eng.enter3D();
    eng.setAmbientMode(true);
    await Promise.resolve();
    assert.equal(eng.isAmbientMode(), true);
    assert.equal(docEl.classList.contains('is-graph-ambient-css'), false, 'Native fullscreen must not set is-graph-ambient-css');
    fsEl = null;
    dispatchGlobal(docListeners, 'fullscreenchange');
    assert.equal(eng.isAmbientMode(), false, 'fullscreenchange leaving native fullscreen must exit ambientMode');

    // (b) [HIGH-2] Rapid ON -> OFF -> ON during 550 ms exit3D morph stays active past 650 ms
    pumpRaf(1900); // finish initial enter3D morph
    let exitCbFired = false;
    eng.exit3D({}, () => { exitCbFired = true; });
    assert.equal(eng.isActive(), true);
    assert.equal(eng.isExiting(), true);
    pumpRaf(2050); // mid-exit morph (150 ms in)
    eng.enter3D(); // toggle back ON before 550 ms exit completes!
    assert.equal(eng.isExiting(), false);
    pumpRaf(2750); // +700 ms later: old exit must NOT have hidden 3D or fired exitCb
    assert.equal(eng.isActive(), true, 'Rapid ON->OFF->ON must keep 3D active after 650 ms');
    assert.equal(exitCbFired, false, 'Cancelled exit3D callback must not fire');
    pumpRaf(3600);
    assert.equal(eng.getDebugState().zMorph, 1, 'Resumed enter3D morph must settle at zMorph = 1');

    // (c) [HIGH-4] openVerbatimCard rejects javascript: / //evil.com and routes clean src via onOpenSource button
    eng.openVerbatimCard({
      title: 'Test Monument',
      kind: 'dispatch',
      rawText: 'payload',
      links: { src: 'javascript:alert(1)', journal: '../bad', verify: 'proof_good' },
      seq: 1,
      nodeId: 0,
    });
    const vEl = elementsById.get('graph-3d-verbatim');
    const actsEl = vEl.children[2];
    const collectHrefs = (node) => [node.href || '', ...(node.children || []).flatMap(collectHrefs)].filter(Boolean);
    assert.ok(!collectHrefs(vEl).some((h) => /javascript:|evil\.com|\.\./i.test(h)), 'Verbatim card must never emit untrusted href');
    assert.ok(!actsEl.children.some((c) => c.textContent === 'ARTICLE ↗'), 'javascript: src must not create ARTICLE button');

    eng.openVerbatimCard({
      title: 'Clean Article',
      kind: 'dispatch',
      rawText: 'ok',
      links: { src: '?src=docs/research/clean_doc.md' },
      seq: 2,
      nodeId: 0,
    });
    const artBtn = vEl.children[2].children.find((c) => c.textContent === 'ARTICLE ↗');
    assert.ok(artBtn && artBtn.tagName === 'BUTTON', 'Valid src must render a safe <button>, never raw <a> href');
    artBtn.click();
    assert.deepEqual(openedSources, ['docs/research/clean_doc.md']);

    // (d) [HIGH-4] "improved" / "unproved" / kind: 'thinking' must NOT spawn Breakthrough Kilonovas
    eng.ingestLiveEvent({ seq: 10, kind: 'lean', text: 'improved proof term size' }, { primaryId: 1, allIds: [1], op: { kind: 'built', label: 'BUILT' } });
    eng.ingestLiveEvent({ seq: 11, kind: 'status', text: 'lemma still unproved' }, { primaryId: 1, allIds: [1], op: { kind: 'status', label: 'STATUS' } });
    eng.ingestLiveEvent({ seq: 12, kind: 'thinking', text: '[DISPATCH|breakthrough] proved inside thought trace' }, { primaryId: 1, allIds: [1], op: { kind: 'think', label: 'THINK' } });
    assert.equal(eng.getDebugState().monuments, 0, 'False-positive phrases and thinking traces must NOT spawn breakthrough monuments');

    eng.ingestLiveEvent(
      { seq: 13, kind: 'status', text: '[DISPATCH|breakthrough] Verified closure #journal/ms-42' },
      { primaryId: 2, allIds: [2], op: { kind: 'dispatch', code: 'DISPATCH', label: 'BREAKTHROUGH' } }
    );
    assert.equal(eng.getDebugState().monuments, 1, 'Genuine [DISPATCH|breakthrough] must spawn monument');
  } finally {
    eng?.destroy();
    performance.now = prevPerfNow;
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    Object.defineProperty(globalThis, 'navigator', { value: prevNav, configurable: true });
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCaf;
    globalThis.fetch = prevFetch;
  }
});
