// The results of Wasm functions that the pages and the Worker use, on small inputs that can be checked by hand.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import './helpers/worker.mjs'; // so that Node can load edge_wasm.ts

const ROOT = path.resolve(import.meta.dirname, '..');
const load = async (name, imports) =>
  (await WebAssembly.instantiate(fs.readFileSync(path.join(ROOT, 'public', name)), imports)).instance.exports;
const close = (actual, expected, tolerance) => {
  assert.equal(actual.length, expected.length);
  expected.forEach((value, i) => assert.ok(Math.abs(actual[i] - value) <= tolerance, `[${i}]: ${actual[i]} instead of ${value}`));
};

test('edge.wasm and the JS classifier count programs that read /lab.json and /engine.bin as api-agents', async () => {
  const { classifyTelemetryActorFallback } = await import('../src/actor_classify.ts');
  const { classifyActorWasm } = await import('../src/edge_wasm.ts');
  for (const [route, kind] of [['/lab.json', 'api-agent'], ['/engine.bin', 'api-agent'], ['/no-such-data.bin', '']]) {
    for (const classify of [classifyTelemetryActorFallback, classifyActorWasm]) {
      const actor = classify({ ua: 'curl/8.7.1', accept: '*/*', path: route, access_mode: 'edge-http' });
      assert.deepEqual([actor.actor_class, actor.agent_kind], [kind ? 'agent' : 'bot', kind], `${classify.name} ${route}`);
    }
  }
});

test('physproof.wasm: E×B matrix, migration arcs and curve points of the journal', async () => {
  const memory = new WebAssembly.Memory({ initial: 32, maximum: 32 });
  const e = await load('physproof.wasm', { env: { memory } });

  // Modules at (E0, B0), (E0, B0), (E1, B2b), (E3, B3), (E3, B1)
  new Uint8Array(memory.buffer, e.scratch_ptr(), 5).set([0, 0, 1, 3, 3]);
  new Uint8Array(memory.buffer, e.scratch_b_ptr(), 5).set([0, 0, 3, 4, 1]);
  assert.equal(e.tally_eb_matrix(e.scratch_ptr(), e.scratch_b_ptr(), 5), 5);
  assert.deepEqual(
    [...new Uint32Array(memory.buffer, e.eb_counts_ptr(), 32)],
    [
      ...[2, 0, 0, 0, 0], ...[0, 0, 0, 1, 0], ...[0, 0, 0, 0, 0], ...[0, 1, 0, 0, 1],
      ...[2, 1, 0, 2], // rows E0 to E3
      ...[2, 1, 0, 1, 1], // columns B0 to B3
      0, 2, 1, // unused, E3 and B3 in total
    ]
  );

  const out = e.scratch_out_ptr();
  const arc = (...args) => {
    e.compute_eb_bezier(...args, out);
    return new Float32Array(memory.buffer, out, 6);
  };
  close(arc(100, 100, 300, 100, 0, 1), [128, 80, 200, 66, 272, 80], 1e-3); // along a row
  close(arc(100, 40, 300, 40, 0, 1), [128, 20, 200, 21, 272, 20], 1e-3); // the arc stays inside the picture
  close(arc(100, 100, 100, 200, 0, 1), [137, 119, 155, 150, 137, 181], 1e-3); // along a column
  close(arc(100, 100, 400, 500, 1, 2), [141.2, 115.6, 285, 274.45, 363.2, 482.5], 0.05); // the second of two diagonal ones

  new Float32Array(memory.buffer, e.scratch_ptr(), 4).set([0, 5, -1, 10]);
  assert.equal(e.normalize_curve_points(e.scratch_ptr(), 4, 300, 100, 10, 20, out), 3);
  close(new Float32Array(memory.buffer, out, 8), [10, 120, 110, 70, 210, -1, 310, 20], 1e-3); // -1 is a gap
});

test('graph.wasm: node sizes, silicon cone, milestone arcs and the frame around nodes', async () => {
  const e = await load('graph.wasm');
  // Six modules: 1 imports 0, 2 imports 1, 3 imports 2, 4 imports 3, 5 imports 0.
  const edges = [[1, 0], [2, 1], [3, 2], [4, 3], [5, 0]];
  const [nodes, edgesAt, extAt, size] = [32, 128, 176, 176 + 6 * 16 + 5 * 4];
  const bin = new DataView(new ArrayBuffer(size));
  new Uint8Array(bin.buffer).set(Buffer.from('PPLG'));
  [2, 6, 5, 1, nodes, edgesAt, extAt].forEach((value, i) => bin.setUint32(4 + i * 4, value, true));
  edges.flat().forEach((id, i) => bin.setUint32(edgesAt + i * 4, id, true));
  const elabMs = [0, 1, 10, 100, 1000, 10_000];
  elabMs.forEach((ms, i) => bin.setUint32(extAt + i * 16 + 4, ms, true));
  new Uint8Array(e.memory.buffer, e.alloc_pplg(size), size).set(new Uint8Array(bin.buffer));
  assert.equal(e.load_pplg(size), 6);
  const u32 = (ptr, n) => new Uint32Array(e.memory.buffer, ptr, n);
  const u8 = (ptr) => new Uint8Array(e.memory.buffer, ptr, 6);
  const scratch = e.scratch_u32_ptr();

  const clamp = (r, least) => Math.min(16, Math.max(least, r));
  const [loc, decls] = [[1, 50, 150, 300, 1000, 1_000_000], [0, 1, 5, 20, 100, 60_000]];
  u32(e.loc_ptr(), 6).set(loc);
  new Uint16Array(e.memory.buffer, e.decls_ptr(), 6).set(decls);
  const radii = (mode) => {
    assert.equal(e.compute_radii(mode), 6);
    return [...new Float32Array(e.memory.buffer, e.radii_ptr(), 6)];
  };
  close(radii(0), loc.map((n) => clamp(0.85 + 0.42 * n ** 0.43, 2.1)), 0.05);
  close(radii(1), decls.map((n) => clamp(1.35 + 0.82 * Math.max(1, n) ** 0.46, 2.2)), 0.05);
  close(radii(2), [2, 1, 1, 1, 0, 0].map((n) => clamp(2.1 + 1.85 * Math.sqrt(n), 2.3)), 0.05); // how many import it
  close(radii(3), elabMs.map((ms) => clamp(2.2 + 12.2 * (Math.log2(ms + 1) / Math.log2(10_010)) ** 1.35, 2.3)), 0.05);

  u32(scratch, 1).set([2]);
  assert.equal(e.compute_silicon_cone(scratch, 1), (1 << 16) | 2);
  assert.deepEqual([...u8(e.silicon_tag_ptr())], [2, 2, 1, 0, 0, 0]); // 2 itself, and what it imports

  const TO_GATE = 0x80000000;
  const arcs = (changed, gates) => {
    u32(scratch, changed.length + gates.length).set([...changed.map(([id, role]) => (role << 24) | id), ...gates]);
    const count = e.compute_delta_constellation(scratch, changed.length, scratch + changed.length * 4, gates.length);
    return { roles: [...u8(e.delta_roles_ptr())], arcs: [...u32(e.delta_edges_ptr(), count * 2)] };
  };
  assert.deepEqual(arcs([[0, 2]], [3]), {
    roles: [2, 0, 0, 6, 0, 0],
    arcs: [TO_GATE + 3, 2, TO_GATE + 2, 1, TO_GATE + 1, 0], // three imports lead from the gate to the changed module
  });
  assert.deepEqual(arcs([[0, 2]], [4]), { roles: [2, 0, 0, 0, 6, 0], arcs: [] }); // four imports are too far
  assert.deepEqual(arcs([[0, 5], [1, 3], [4, 1]], []), { roles: [5, 3, 0, 0, 1, 0], arcs: [1, 0] });

  const frame = e.aabb_out_ptr();
  new Float32Array(e.memory.buffer, e.cur_pos_ptr(), 12).set([9, 9, 1, -2, -3, 4, 9, -9, 5, 0.5, -9, 9]);
  e.set_layout_mode(5); // the positions as they are now
  u8(scratch).set([0, 1, 1, 0, 1, 0]);
  assert.equal(e.compute_aabb(scratch, 6, frame), 3);
  assert.deepEqual([...new Float32Array(e.memory.buffer, frame, 4)], [-3, 5, -2, 4]);
  u8(scratch).fill(0);
  assert.equal(e.compute_aabb(scratch, 6, frame), 0);
});

test('control.wasm: level curves, Lyapunov ellipse and the scale of the oscilloscope', async () => {
  const e = await load('control.wasm');
  const f64 = (ptr, n) => new Float64Array(e.memory.buffer, ptr, n);

  // H = p²/2 - q²/2 + q⁴/4 = 1/4 at q = -2, -1, 0, 1, 2; at ±2 the potential is higher than that
  assert.equal(e.eval_duffing_contour(0, 1, 0.25, -2, 2, 5), 5);
  close(f64(e.contour_ptr(), 5), [-1, 1, Math.SQRT1_2, 1, -1], 1e-12);

  assert.equal(e.eval_lyap_ellipse(0.5, 96), 97);
  const points = f64(e.contour_ptr(), 194);
  let turned = 0;
  for (let i = 0; i < 97; i++) {
    const [x, v] = [points[i * 2], points[i * 2 + 1]];
    assert.ok(Math.abs(e.eval_lyap(x, v) - 0.5) < 1e-9, `point ${i} is not on the level set`);
    if (i > 0) {
      const [x0, v0] = [points[i * 2 - 2], points[i * 2 - 1]];
      turned += Math.atan2(x0 * v - v0 * x, x0 * x + v0 * v);
    }
  }
  assert.ok(Math.abs(turned - 2 * Math.PI) < 1e-9, 'goes round once');

  const cap = e.ring_cap();
  const energies = (id, win) => {
    const head = f64(e.stats_ptr(), 3)[2];
    const ring = f64(e.ring_ptr(), e.num_integrators() * cap * 4);
    return Array.from({ length: win }, (_, k) => ring[(id * cap + ((head - 1 - k + cap) % cap)) * 4 + 2]);
  };
  const bounds = (mask, win) => {
    assert.equal(e.project_osc_bounds(mask, win), win);
    return f64(e.osc_bounds_ptr(), 4);
  };
  e.reset(1, 1, 0, 0.5, 1);
  e.step_n(50);
  const h0 = 0.5;
  const drift = (id, win) => Math.max(...energies(id, win).map((h) => Math.abs(h - h0)));
  assert.ok(drift(0, 20) > drift(3, 20), 'the integrators differ');
  for (const [mask, win, largest] of [
    [1 << 0, 20, drift(0, 20)],
    [1 << 1, 20, drift(1, 20)],
    [1 << 1, 5, drift(1, 5)],
    [(1 << 0) | (1 << 3), 51, Math.max(drift(0, 51), drift(3, 51))],
  ]) close(bounds(mask, win), [largest * 1.18, largest * 1.18, h0, e.eval_shadow(1, 1, 0.5, 1, 0)], 1e-12);

  e.reset(2, 0.2, 0.1, 0, 1); // here the scale is the Lyapunov value itself, and at least 0.55
  e.step_n(10);
  const largest = Math.max(0.55, 1.15 * e.eval_lyap(0.2, 0.1), ...energies(0, 11));
  close(bounds(1, 11).slice(0, 3), [largest * 1.08, largest * 1.08, e.eval_lyap(0.2, 0.1)], 1e-12);
});

test('log.wasm: known sequence numbers and the summary of a build', async () => {
  const e = await load('log.wasm');
  assert.equal(e.has_seq(7), 0);
  assert.ok(e.scratch_ptr(8));
  e.push_record(7, 1, 0, 0, 0, 0, 0);
  assert.deepEqual([e.has_seq(7), e.has_seq(8), e.has_seq(0)], [1, 0, 0]);

  const samples = (e.scratch_ptr(136) + 7) & ~7;
  // CPU %, RAM used and in total, disk speed; the third sample has no CPU value
  new Float64Array(e.memory.buffer, samples, 16).set([10, 2, 8, 1, 30, 4, 8, -5, -1, 7, 8, 9, 20, 3, 8, 2]);
  assert.equal(e.compute_build_summary(samples, 4, 0), 3);
  close(new Float64Array(e.memory.buffer, e.build_summary_ptr(), 12), [20, 30, 20, 3, 4, 3, 50, 37.5, 1, 2, 2, 3], 1e-12);
});

test('riscv.wasm: which registers the last step changed, and which are not zero', async () => {
  const e = await load('riscv.wasm');
  e.clear_dram();
  e.reset();
  const addi = (rd, value) => ((value << 20) | (rd << 7) | 0x13) >>> 0;
  const program = [addi(5, 3), addi(6, 4), addi(5, 0), addi(6, 4)];
  const dram = new DataView(e.memory.buffer, e.dram_ptr(), 16);
  program.forEach((word, i) => dram.setUint32(i * 4, word, true));
  e.set_rom_len(16);
  const masks = () => [e.reg_changed_mask() >>> 0, e.reg_nonzero_mask() >>> 0];
  e.step(2);
  assert.deepEqual(masks(), [(1 << 5) | (1 << 6), (1 << 5) | (1 << 6)]);
  e.step(2); // x5 goes back to zero, x6 keeps its value
  assert.deepEqual(masks(), [1 << 5, 1 << 6]);
});
