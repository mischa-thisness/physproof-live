import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  isFreshFaultCandidate,
  isFreshInFlightCandidate,
} from '../public/graph.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('Wave 1: freshness guards reject stale pre-snapshot in-flight beacons & old build failures', () => {
  const now = 1_797_750_000_000;
  const headTs = now - 6 * 3600 * 1000; // Snapshot committed 6h ago
  const horizon6h = now - 6 * 3600 * 1000;
  const horizon24h = now - 24 * 3600 * 1000;

  // Deleted Wheeler.* modules from 50.7h ago (older than head_ts and horizon) MUST be rejected
  const ts50hAgo = now - 50.7 * 3600 * 1000;
  assert.equal(isFreshInFlightCandidate(ts50hAgo, headTs, horizon6h, false), false);
  assert.equal(isFreshInFlightCandidate(ts50hAgo, headTs, horizon24h, true), false);

  // Module edited 8h ago (inside 24h, but strictly older than head_ts) MUST NOT appear as IN-FLIGHT
  const ts8hAgo = now - 8 * 3600 * 1000;
  assert.equal(isFreshInFlightCandidate(ts8hAgo, headTs, horizon24h, false), false);

  // Genuine in-flight module created 20m ago (strictly newer than head_ts & inside horizon) MUST be accepted
  const ts20mAgo = now - 20 * 60 * 1000;
  assert.equal(isFreshInFlightCandidate(ts20mAgo, headTs, horizon6h, false), true);
  assert.equal(isFreshInFlightCandidate(ts20mAgo, headTs, horizon24h, true), true);

  // Timestamp-less event accepted ONLY during an active live stream
  assert.equal(isFreshInFlightCandidate(0, headTs, horizon6h, false), false);
  assert.equal(isFreshInFlightCandidate(0, headTs, horizon6h, true), true);

  // 2.21-day-old FAIL target MUST be rejected as a live fault
  const ts53hAgo = now - 53 * 3600 * 1000;
  assert.equal(isFreshFaultCandidate(ts53hAgo, headTs, horizon6h), false);
  assert.equal(isFreshFaultCandidate(ts53hAgo, headTs, horizon24h), false);

  // Pre-snapshot FAIL inside 24h (resolved by newer head_ts) MUST be rejected
  assert.equal(isFreshFaultCandidate(ts8hAgo, headTs, horizon24h), false);

  // Post-snapshot FAIL inside active horizon MUST be surfaced immediately
  assert.equal(isFreshFaultCandidate(ts20mAgo, headTs, horizon6h), true);
});

test('Wave 1: server readActiveModules, app.js hot-reload & live_ui.js history isolation invariants', () => {
  const roomSrc = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const liveUiSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');

  // Forever append-only invariant: readActiveModules applies read-side cutoff with ZERO DELETE FROM
  assert.ok(roomSrc.includes('activeWindowCutoff'), 'live_trace_room.ts must apply read-side activeWindowCutoff');
  assert.ok(roomSrc.includes('isNewerOrSame'), 'live_trace_room.ts must guard status upgrades monotonically by timestamp');
  assert.ok(!/DELETE\s+FROM\s+(?:events|build_runs|build_modules)/i.test(roomSrc), 'live_trace_room.ts must NEVER prune append-only SQLite tables');

  // app.js monotonic merge & hot-remount on freshBin
  assert.ok(appSrc.includes('mTs >= oTs'), 'app.js mergeLiveActiveModules must compare timestamps monotonically');
  assert.ok(appSrc.includes('getMeta: () => meta'), 'app.js must pass live getMeta getter to mountGraphBlueprinter');
  assert.ok(
    appSrc.includes('getCameraState') && appSrc.includes('restoreCameraState') && appSrc.includes('announceLandedModules'),
    'app.js must preserve camera state and celebrate landed modules on freshBin graph hot-remount'
  );

  // live_ui.js must never pollute live graph status from historical run selection or multi-day recent_runs
  assert.ok(liveUiSrc.includes('!fromHistorySelect'), 'live_ui.js must skip live active module emission when viewing historical build runs');
  assert.ok(liveUiSrc.includes('recentRunHorizon'), 'live_ui.js must bound recent_runs emission window');
});

test('Wave 2: depth-true astrolabe graph.wasm maintains open CIC_0 core, positive depth-radius trend & core-clearing bundles', async () => {
  const wasmBytes = fs.readFileSync(path.join(ROOT, 'public', 'graph.wasm'));
  assert.ok(
    wasmBytes.byteLength < 32768,
    `public/graph.wasm must remain strictly < 32,768 B (got ${wasmBytes.byteLength} B)`
  );

  const binPath = path.join(ROOT, 'public', 'data', 'graph.bin');
  const binBuf = fs.readFileSync(binPath);
  const ab = binBuf.buffer.slice(binBuf.byteOffset, binBuf.byteOffset + binBuf.byteLength);
  const dv = new DataView(ab);
  assert.equal(String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)), 'PPLG');

  const nodeCount = dv.getUint32(8, true);
  const edgeCount = dv.getUint32(12, true);
  const areaCount = dv.getUint32(16, true);
  const nodesOff = dv.getUint32(20, true);
  assert.ok(nodeCount > 100 && edgeCount > 100 && areaCount > 0);

  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const ge = instance.exports;
  const pPtr = ge.alloc_pplg(ab.byteLength);
  assert.ok(pPtr > 0);
  new Uint8Array(ge.memory.buffer, pPtr, ab.byteLength).set(new Uint8Array(ab));
  assert.equal(ge.load_pplg(ab.byteLength), nodeCount);

  const nodeU32 = new Uint32Array(ab, nodesOff, nodeCount * 4);
  const locs = new Uint32Array(ge.memory.buffer, ge.loc_ptr(), nodeCount);
  const decls = new Uint16Array(ge.memory.buffer, ge.decls_ptr(), nodeCount);
  const subSec = new Uint16Array(ge.memory.buffer, ge.sub_sector_ptr(), nodeCount);
  const subBounds = new Float32Array(ge.memory.buffer, ge.sub_bounds_ptr(), 128);
  const lb = new Float32Array(ge.memory.buffer, ge.lane_bounds_ptr(), 18);
  const secCount = Math.min(64, Math.max(1, areaCount));
  const wedgeSpan = (Math.PI * 2) / secCount;
  for (let s = 0; s < secCount; s++) {
    subBounds[s * 2] = s * wedgeSpan;
    subBounds[s * 2 + 1] = wedgeSpan * 0.94;
  }
  for (let i = 0; i < nodeCount; i++) {
    locs[i] = 50 + ((i * 53) % 1800);
    decls[i] = 4 + ((i * 17) % 90);
    const aid = nodeU32[i * 4 + 2] & 0xffff;
    subSec[i] = aid % secCount;
  }
  for (let l = 0; l < 9; l++) {
    lb[l * 2] = -0.9 + l * 0.2;
    lb[l * 2 + 1] = -0.7 + l * 0.2;
  }

  assert.equal(ge.analyze_and_layout(9), nodeCount);

  const radXy = new Float32Array(ge.memory.buffer, ge.radial_xy_ptr(), nodeCount * 2);
  const layerDepth = new Int32Array(ge.memory.buffer, ge.layer_depth_ptr(), nodeCount);

  let minR = Infinity;
  let maxR = 0;
  let shallowSumR = 0;
  let shallowCnt = 0;
  let deepSumR = 0;
  let deepCnt = 0;
  let maxDepth = 0;
  for (let i = 0; i < nodeCount; i++) {
    if (layerDepth[i] > maxDepth) maxDepth = layerDepth[i];
  }
  const deepThresh = Math.max(4, Math.floor(maxDepth * 0.65));

  for (let i = 0; i < nodeCount; i++) {
    const x = radXy[i * 2];
    const y = radXy[i * 2 + 1];
    assert.ok(Number.isFinite(x) && Number.isFinite(y), `Non-finite radial coord at node ${i}`);
    const r = Math.hypot(x, y);
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    if (layerDepth[i] <= 2) {
      shallowSumR += r;
      shallowCnt++;
    } else if (layerDepth[i] >= deepThresh) {
      deepSumR += r;
      deepCnt++;
    }
  }

  assert.ok(minR >= 0.245, `Radial astrolabe must preserve open CIC_0 core (minR=${minR.toFixed(4)})`);
  assert.ok(maxR <= 0.985, `Radial astrolabe must remain inside unit disk (maxR=${maxR.toFixed(4)})`);
  assert.ok(shallowCnt > 0 && deepCnt > 0, 'Expected both shallow and deep topological modules');
  assert.ok(
    deepSumR / deepCnt > shallowSumR / shallowCnt + 0.12,
    `Depth-true radial ordering failed: shallow avg r=${(shallowSumR / shallowCnt).toFixed(3)} vs deep avg r=${(deepSumR / deepCnt).toFixed(3)}`
  );

  // Verify bundled Bezier control points in Radial mode deflect cleanly around the core (no origin knot)
  assert.equal(ge.compute_edge_bundles(0), edgeCount);
  const ctrlXy = new Float32Array(ge.memory.buffer, ge.edge_ctrl_ptr(), edgeCount * 2);
  let minCtrlR = Infinity;
  for (let e = 0; e < edgeCount; e++) {
    const cx = ctrlXy[e * 2];
    const cy = ctrlXy[e * 2 + 1];
    assert.ok(Number.isFinite(cx) && Number.isFinite(cy), `Non-finite edge ctrl at ${e}`);
    const cr = Math.hypot(cx, cy);
    if (cr < minCtrlR) minCtrlR = cr;
  }
  assert.ok(minCtrlR >= 0.23, `Bundled Bezier control points must clear central core (minCtrlR=${minCtrlR.toFixed(4)})`);
});

test('Wave 3: Atlas DOM parity, strict CSP zero-innerHTML, lazy graph.css isolation & tips.wasm coverage', async () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const graphJs = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const graphCss = fs.readFileSync(path.join(ROOT, 'public', 'graph.css'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');

  // Strict CSP & security invariants
  assert.ok(!/\.\s*innerHTML\s*=/.test(graphJs), 'public/graph.js must have ZERO innerHTML assignments');

  // All new CSS lives in lazy graph.css (+0 B cold-boot delta on app.css)
  for (const sel of ['.graph-context-bar', '.graph-atlas-drawer', '.graph-labels', '.graph-zoom-ctrls', '.graph-live-rail.is-compact']) {
    assert.ok(graphCss.includes(sel), `public/graph.css missing selector ${sel}`);
    assert.ok(!appCss.includes(sel), `public/app.css must NOT contain lazy graph selector ${sel} (+0 B cold boot)`);
  }

  // All legacy and new #graph-* IDs exist in index.html
  const requiredIds = [
    'graph-view', 'graph-bar', 'graph-search', 'graph-search-cnt', 'graph-layout-group',
    'graph-lens-select', 'graph-lens-group', 'graph-size-group', 'graph-wire-group',
    'graph-group-select', 'graph-frontier', 'graph-live-focus', 'graph-follow',
    'graph-candidates', 'graph-delta-btn', 'graph-tours-btn', 'graph-stage', 'graph-canvas',
    'graph-overlay', 'graph-labels', 'graph-atlas-drawer', 'graph-atlas-tree', 'gatlas-pct',
    'gatlas-bar-fill', 'gatlas-meta', 'graph-context-bar', 'graph-atlas-toggle',
    'graph-breadcrumb', 'graph-back-btn', 'graph-horizon-group', 'graph-freshness-pill',
    'graph-zoom-ctrls', 'graph-zoom-in', 'graph-zoom-out', 'graph-zoom-fit',
    'graph-live-rail', 'graph-callout', 'graph-hud', 'ghud-legend', 'graph-inspector', 'graph-scrubber',
  ];
  for (const id of requiredIds) {
    assert.ok(htmlSrc.includes(`id="${id}"`), `public/index.html missing #${id}`);
  }

  // Every new graph.* tooltip key resolves cleanly in compiled public/tips.wasm with dual-layer \x1e copy
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  const { instance } = await WebAssembly.instantiate(tipsBytes);
  const te = instance.exports;
  const mem = new Uint8Array(te.memory.buffer);
  const inBuf = new Uint8Array(te.memory.buffer, te.in_ptr(), te.in_cap());
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const newKeys = [
    'graph.atlas_toggle',
    'graph.breadcrumb',
    'graph.back_atlas',
    'graph.horizon',
    'graph.freshness',
    'graph.zoom_in',
    'graph.zoom_out',
    'graph.zoom_fit',
    'graph.sector_title',
    'graph.core_anchor',
    'graph.atlas_item',
  ];
  for (const key of newKeys) {
    const { written } = enc.encodeInto(key, inBuf);
    const ok = te.resolve(3, written, 0);
    assert.equal(ok, 1, `public/tips.wasm missing KIND_KEY entry for ${key}`);
    const bPtr = te.res_body_ptr();
    const bLen = te.res_body_len();
    const body = dec.decode(mem.subarray(bPtr, bPtr + bLen));
    assert.ok(body.includes('\x1e'), `tips.wasm entry ${key} must contain dual-layer \\x1e separator`);
    assert.ok(body.length >= 120 && body.length <= 680, `tips.wasm entry ${key} body len ${body.length} out of [120,680]`);
  }
});
