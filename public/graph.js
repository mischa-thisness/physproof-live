// PhysProof Live — Lazy-Loaded WebGPU (WGSL + enable subgroups;, WebGL2 fallback)
// 1,422-Module Import Dependency DAG & Live Thought-Trace Visual Blueprinter (240Hz OLED #000000).

const FLAG_PURE = 1;
const FLAG_SORRY = 2;
const FLAG_AXIOM = 4;
const FLAG_VENDOR = 8;

function makeComputeWgsl(useSubgroups) {
  const enableLine = useSubgroups ? 'enable subgroups;\n' : '';
  const sgLine = useSubgroups
    ? 'let safe_i = min(i, params.count - 1u); let active_lane = select(0u, 1u, (state[safe_i].y > 0.05) & in_bounds); let sg_hits = subgroupAdd(active_lane);'
    : 'let sg_hits = 0u;';
  return `${enableLine}
struct Node {
  x: f32,
  y: f32,
  meta: u32,
  radius: f32,
};
struct Params {
  count: u32,
  relax: f32,
  time: f32,
  pad: f32,
};
@group(0) @binding(0) var<storage, read_write> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> home: array<vec2<f32>>;
@group(0) @binding(2) var<storage, read_write> state: array<vec4<f32>>;
@group(0) @binding(3) var<uniform> params: Params;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  let in_bounds = i < params.count;
  ${sgLine}
  if (!in_bounds) { return; }
  var n = nodes[i];
  let h = home[i];
  if (params.relax > 0.5) {
    var fx: f32 = (h.x - n.x) * 0.06;
    var fy: f32 = (h.y - n.y) * 0.06;
    let stride = max(1u, params.count / 96u);
    var j: u32 = i % stride;
    loop {
      if (j >= params.count) { break; }
      if (j != i) {
        let dx = n.x - nodes[j].x;
        let dy = n.y - nodes[j].y;
        let d2 = dx * dx + dy * dy + 0.00045;
        if (d2 < 0.025) {
          let push = 0.000018 / d2;
          fx += dx * push;
          fy += dy * push;
        }
      }
      j += stride;
    }
    n.x = clamp(n.x + fx, -1.18, 1.18);
    n.y = clamp(n.y + fy, -1.18, 1.18);
  } else {
    n.x = mix(n.x, h.x, 0.16);
    n.y = mix(n.y, h.y, 0.16);
  }
  nodes[i] = n;
  // Smooth decay of live pulse ring on channel .y
  state[i].y = max(0.0, state[i].y * 0.985);
  if (sg_hits > 0u && i == 0u) { state[0].w = f32(sg_hits); }
}
`;
}

const EDGE_WGSL = `
struct Node {
  x: f32,
  y: f32,
  meta: u32,
  radius: f32,
};
struct View {
  pan: vec2<f32>,
  zoom: f32,
  aspect: f32,
  has_sel: f32,
  time: f32,
  p0: f32,
  p1: f32,
};
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> edges: array<vec2<u32>>;
@group(0) @binding(2) var<storage, read> state: array<vec4<f32>>;
@group(0) @binding(3) var<uniform> view: View;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) col: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VSOut {
  let e_idx = vid >> 1u;
  let end = vid & 1u;
  let e = edges[e_idx];
  let src_id = e.x;
  let dst_id = e.y;
  let nid = select(src_id, dst_id, end == 1u);
  let n = nodes[nid];
  let cx = (n.x + view.pan.x) * view.zoom / view.aspect;
  let cy = (n.y + view.pan.y) * view.zoom;

  let s_cone = state[src_id].x;
  let d_cone = state[dst_id].x;
  let live_heat = max(state[src_id].y, state[dst_id].y);

  var col = vec4<f32>(0.22, 0.30, 0.42, 0.36);
  if (view.has_sel > 0.5) {
    if ((s_cone > 0.5 && s_cone < 1.5) && (d_cone > 0.5 && d_cone < 1.5)) {
      col = vec4<f32>(0.22, 0.74, 0.97, 0.78); // upstream cone (cyan)
    } else if ((s_cone > 1.5) && (d_cone > 1.5 || (d_cone > 0.5 && d_cone < 1.5 && abs(d_cone - 1.0) < 0.1))) {
      col = vec4<f32>(0.20, 0.83, 0.60, 0.78); // downstream dependents (emerald)
    } else {
      col = vec4<f32>(0.08, 0.10, 0.14, 0.05);
    }
  } else if (live_heat > 0.08) {
    col = vec4<f32>(0.22, 0.74, 0.97, 0.35 + live_heat * 0.55);
  }
  var out: VSOut;
  out.pos = vec4<f32>(cx, cy, 0.0, 1.0);
  out.col = col;
  return out;
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4<f32> {
  return in.col;
}
`;

const NODE_WGSL = `
struct Node {
  x: f32,
  y: f32,
  meta: u32,
  radius: f32,
};
struct View {
  pan: vec2<f32>,
  zoom: f32,
  aspect: f32,
  has_sel: f32,
  time: f32,
  vp_w: f32,
  vp_h: f32,
};
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> state: array<vec4<f32>>;
@group(0) @binding(2) var<uniform> view: View;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) col: vec4<f32>,
  @location(2) pulse: f32,
};

@vertex
fn vs(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VSOut {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>(-1.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>( 1.0, 1.0)
  );
  let q = quad[vid];
  let n = nodes[iid];
  let st = state[iid];
  let flags = (n.meta >> 16u) & 0xffffu;
  let cone = st.x;
  let live = st.y;
  let is_focus = st.z > 0.5;

  var base_col = vec3<f32>(0.20, 0.83, 0.60); // pure emerald
  if ((flags & 2u) != 0u) { base_col = vec3<f32>(0.98, 0.75, 0.14); } // sorry amber
  else if ((flags & 4u) != 0u) { base_col = vec3<f32>(0.97, 0.44, 0.44); } // axiom red
  else if ((flags & 8u) != 0u) { base_col = vec3<f32>(0.45, 0.52, 0.64); } // vendor slate

  var alpha = 0.94;
  var r_px = max(2.8, n.radius * clamp(sqrt(view.zoom), 0.9, 2.5));
  if (view.has_sel > 0.5) {
    if (is_focus) {
      base_col = vec3<f32>(1.0, 1.0, 1.0);
      r_px = r_px * 1.65;
      alpha = 1.0;
    } else if (cone > 0.5) {
      r_px = r_px * 1.15;
      alpha = 0.96;
    } else {
      alpha = 0.14;
    }
  }
  if (live > 0.05) {
    base_col = mix(base_col, vec3<f32>(0.22, 0.74, 0.97), clamp(live, 0.0, 1.0));
    r_px = r_px + live * 5.0;
    alpha = 1.0;
  }

  let cx = (n.x + view.pan.x) * view.zoom / view.aspect;
  let cy = (n.y + view.pan.y) * view.zoom;
  let rx = (r_px * 2.0) / max(1.0, view.vp_w);
  let ry = (r_px * 2.0) / max(1.0, view.vp_h);

  var out: VSOut;
  out.pos = vec4<f32>(cx + q.x * rx, cy + q.y * ry, 0.0, 1.0);
  out.uv = q;
  out.col = vec4<f32>(base_col, alpha);
  out.pulse = live;
  return out;
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4<f32> {
  let d = length(in.uv);
  if (d > 1.0) { discard; }
  let edge = smoothstep(1.0, 0.72, d);
  let ring = select(0.0, smoothstep(0.62, 0.85, d) * (1.0 - smoothstep(0.85, 1.0, d)), in.pulse > 0.08);
  let c = mix(in.col.rgb, vec3<f32>(0.35, 0.86, 1.0), ring * 0.9);
  return vec4<f32>(c, in.col.a * edge);
}
`;

export async function mountGraphBlueprinter({
  canvas,
  overlayCanvas,
  statusEl,
  inspectorEl,
  rows,
  meta,
  proofMap,
  onVerifyModule,
}) {
  const res = await fetch('/graph.bin').then((r) => (r.ok ? r : fetch('/data/graph.bin')));
  const bin = await res.arrayBuffer();
  const dv = new DataView(bin);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'PPLG') throw new Error(`Bad graph.bin magic: ${magic}`);

  const nodeCount = dv.getUint32(8, true);
  const edgeCount = dv.getUint32(12, true);
  const nodesOff = dv.getUint32(20, true);
  const edgesOff = dv.getUint32(24, true);

  const nodeF32 = new Float32Array(bin, nodesOff, nodeCount * 4);
  const nodeU32 = new Uint32Array(bin, nodesOff, nodeCount * 4);
  const edgesU32 = new Uint32Array(bin, edgesOff, edgeCount * 2);

  // Build adjacency lists for exact O(V+E) transitive dependency cone isolation on click
  const outAdj = Array.from({ length: nodeCount }, () => []);
  const inAdj = Array.from({ length: nodeCount }, () => []);
  for (let i = 0; i < edgeCount; i++) {
    const s = edgesU32[i * 2];
    const d = edgesU32[i * 2 + 1];
    outAdj[s].push(d);
    inAdj[d].push(s);
  }

  const pathToId = new Map();
  for (let i = 0; i < rows.length && i < nodeCount; i++) {
    pathToId.set(rows[i].path, i);
  }

  const homeXY = new Float32Array(nodeCount * 2);
  for (let i = 0; i < nodeCount; i++) {
    homeXY[i * 2] = nodeF32[i * 4];
    homeXY[i * 2 + 1] = nodeF32[i * 4 + 1];
  }

  // state[i] = (coneTag: 0=none,1=upstream,2=downstream; livePulse; isFocus; reserved)
  const stateF32 = new Float32Array(nodeCount * 4);
  const traceArcs = []; // [{ srcId, dstId, ts }]

  let panX = 0;
  let panY = 0;
  let zoom = 0.94;
  let relaxEnabled = false;
  let selectedId = -1;
  let hoveredId = -1;
  let stateDirty = true;
  let running = true;
  let backendName = 'WebGL2';
  let subgroupsEnabled = false;

  function computeCone(centerId) {
    stateF32.fill(0);
    if (centerId < 0 || centerId >= nodeCount) {
      stateDirty = true;
      return { up: 0, down: 0 };
    }
    stateF32[centerId * 4] = 1.0;
    stateF32[centerId * 4 + 2] = 1.0;

    // Upstream imports (BFS along outAdj)
    const qUp = [centerId];
    const seenUp = new Set([centerId]);
    while (qUp.length) {
      const cur = qUp.pop();
      for (const nxt of outAdj[cur]) {
        if (!seenUp.has(nxt)) {
          seenUp.add(nxt);
          stateF32[nxt * 4] = 1.0;
          qUp.push(nxt);
        }
      }
    }

    // Downstream dependents (BFS along inAdj)
    const qDn = [centerId];
    const seenDn = new Set([centerId]);
    while (qDn.length) {
      const cur = qDn.pop();
      for (const nxt of inAdj[cur]) {
        if (!seenDn.has(nxt)) {
          seenDn.add(nxt);
          if (stateF32[nxt * 4] === 0) stateF32[nxt * 4] = 2.0;
          qDn.push(nxt);
        }
      }
    }
    stateDirty = true;
    return { up: seenUp.size - 1, down: seenDn.size - 1 };
  }

  function updateInspector(id, coneStats) {
    if (!inspectorEl) return;
    if (id < 0 || id >= rows.length) {
      inspectorEl.replaceChildren();
      const p = document.createElement('div');
      p.className = 'g-hint';
      p.textContent = 'Tap or click any module node to isolate its exact upstream + downstream transitive dependency cone. Drag to pan · pinch or scroll to zoom.';
      inspectorEl.appendChild(p);
      return;
    }
    const r = rows[id];
    const frag = document.createDocumentFragment();
    const title = document.createElement('div');
    title.className = 'g-mod-title';
    title.textContent = r.path;
    const sub = document.createElement('div');
    sub.className = 'g-mod-desc';
    sub.textContent = r.desc || 'Lean 4 module';
    const metaRow = document.createElement('div');
    metaRow.className = 'g-mod-meta';
    metaRow.textContent =
      `${r.status} · ${r.locStr} LOC · ${r.declsStr} decls · direct in/out ${r.impStr}` +
      (coneStats ? ` · cone: ↑${coneStats.up} deps / ↓${coneStats.down} dependents` : '');

    const actions = document.createElement('div');
    actions.className = 'g-mod-actions';
    const gh = document.createElement('a');
    gh.className = 'btn';
    gh.href = r.url;
    gh.target = '_blank';
    gh.rel = 'noopener';
    gh.textContent = 'OPEN SOURCE';
    actions.appendChild(gh);

    const proof = proofMap?.get(r.path);
    if (proof && onVerifyModule) {
      const vb = document.createElement('button');
      vb.type = 'button';
      vb.className = 'btn btn-verify';
      vb.textContent = `VERIFY IN KERNEL (${proof.key})`;
      vb.addEventListener('click', () => onVerifyModule(proof));
      actions.appendChild(vb);
    }

    if (selectedId >= 0) {
      const clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'btn';
      clr.textContent = 'CLEAR CONE';
      clr.addEventListener('click', () => {
        selectedId = -1;
        computeCone(-1);
        updateInspector(-1, null);
      });
      actions.appendChild(clr);
    }

    frag.append(title, sub, metaRow, actions);
    inspectorEl.replaceChildren(frag);
  }

  // Screen <-> world transforms
  function resizeCanvases() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      overlayCanvas.width = w;
      overlayCanvas.height = h;
    }
    return { w, h, dpr };
  }

  function screenToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = 1 - ((clientY - rect.top) / Math.max(1, rect.height)) * 2;
    const aspect = rect.width / Math.max(1, rect.height);
    return {
      wx: (nx * aspect) / zoom - panX,
      wy: ny / zoom - panY,
    };
  }

  function pickNode(clientX, clientY, radiusScale = 1) {
    const { wx, wy } = screenToWorld(clientX, clientY);
    const thresh = ((0.028 * radiusScale) / Math.max(0.35, zoom)) ** 2;
    let best = -1;
    let bestD2 = thresh;
    for (let i = 0; i < nodeCount; i++) {
      const dx = homeXY[i * 2] - wx;
      const dy = homeXY[i * 2 + 1] - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  // Pointer pan/zoom/click interactions (mouse + single-finger pan + 2-finger pinch-zoom)
  const activePointers = new Map();
  let dragging = false;
  let moved = false;
  let lastX = 0;
  let lastY = 0;
  let lastPinchDist = 0;

  function pinchGeometry() {
    const pts = [...activePointers.values()];
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return {
      dist: Math.hypot(dx, dy),
      mx: (pts[0].x + pts[1].x) * 0.5,
      my: (pts[0].y + pts[1].y) * 0.5,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);
    if (activePointers.size === 1) {
      dragging = true;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
      lastPinchDist = 0;
    } else if (activePointers.size === 2) {
      moved = true;
      const g = pinchGeometry();
      lastPinchDist = g.dist;
      lastX = g.mx;
      lastY = g.my;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (activePointers.size >= 2) {
      const rect = canvas.getBoundingClientRect();
      const g = pinchGeometry();
      if (lastPinchDist > 4 && g.dist > 4) {
        zoom = Math.max(0.4, Math.min(18, zoom * (g.dist / lastPinchDist)));
      }
      const dx = g.mx - lastX;
      const dy = g.my - lastY;
      const aspect = rect.width / Math.max(1, rect.height);
      panX += ((dx / Math.max(1, rect.width)) * 2 * aspect) / zoom;
      panY -= ((dy / Math.max(1, rect.height)) * 2) / zoom;
      lastPinchDist = g.dist;
      lastX = g.mx;
      lastY = g.my;
    } else if (dragging) {
      const rect = canvas.getBoundingClientRect();
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      const slop = e.pointerType === 'touch' ? 6 : 2;
      if (Math.abs(dx) + Math.abs(dy) > slop) moved = true;
      lastX = e.clientX;
      lastY = e.clientY;
      const aspect = rect.width / Math.max(1, rect.height);
      panX += ((dx / Math.max(1, rect.width)) * 2 * aspect) / zoom;
      panY -= ((dy / Math.max(1, rect.height)) * 2) / zoom;
    } else if (e.pointerType !== 'touch') {
      const hit = pickNode(e.clientX, e.clientY);
      if (hit !== hoveredId) {
        hoveredId = hit;
        canvas.style.cursor = hit >= 0 ? 'pointer' : 'grab';
        if (selectedId < 0) updateInspector(hit, null);
      }
    }
  });
  function releasePointer(e, allowClick) {
    if (allowClick && activePointers.size === 1 && dragging && !moved) {
      const hit = pickNode(e.clientX, e.clientY, e.pointerType === 'touch' ? 1.65 : 1);
      selectedId = hit;
      const stats = computeCone(selectedId);
      updateInspector(selectedId, selectedId >= 0 ? stats : null);
    }
    activePointers.delete(e.pointerId);
    if (activePointers.size === 1) {
      const [rem] = activePointers.values();
      lastX = rem.x;
      lastY = rem.y;
      lastPinchDist = 0;
    } else if (activePointers.size === 0) {
      dragging = false;
      lastPinchDist = 0;
    }
  }
  canvas.addEventListener('pointerup', (e) => releasePointer(e, true));
  canvas.addEventListener('pointercancel', (e) => releasePointer(e, false));
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.88 : 1.14;
      zoom = Math.max(0.4, Math.min(18, zoom * factor));
    },
    { passive: false }
  );

  // Initialize WebGPU (with subgroups) or fallback to WebGL2
  let gpuCtx = null;
  if (navigator.gpu?.requestAdapter) {
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (adapter) {
        subgroupsEnabled = adapter.features.has('subgroups');
        const device = await adapter.requestDevice({
          requiredFeatures: subgroupsEnabled ? ['subgroups'] : [],
        });
        const format = navigator.gpu.getPreferredCanvasFormat();
        device.addEventListener('uncapturederror', (ev) => {
          console.warn('WebGPU fallback:', ev.error?.message || ev.error);
          gpuCtx = null;
          backendName = '2D Canvas Fallback';
        });

        const nodeBuf = device.createBuffer({
          size: nodeCount * 16,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(nodeBuf, 0, bin, nodesOff, nodeCount * 16);

        const homeBuf = device.createBuffer({
          size: homeXY.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(homeBuf, 0, homeXY);

        const edgeBuf = device.createBuffer({
          size: Math.max(16, edgeCount * 8),
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(edgeBuf, 0, bin, edgesOff, edgeCount * 8);

        const stateBuf = device.createBuffer({
          size: stateF32.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(stateBuf, 0, stateF32);

        const computeParamBuf = device.createBuffer({
          size: 16,
          usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
        const viewBuf = device.createBuffer({
          size: 32,
          usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        const computeMod = device.createShaderModule({ code: makeComputeWgsl(subgroupsEnabled) });
        const compInfo = await computeMod.getCompilationInfo();
        const compErr = compInfo.messages.find((m) => m.type === 'error');
        if (compErr) {
          throw new Error(`WGSL compute error: ${compErr.message}`);
        }
        const computePipe = await device.createComputePipelineAsync({
          layout: 'auto',
          compute: { module: computeMod, entryPoint: 'main' },
        });
        const computeBG = device.createBindGroup({
          layout: computePipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: nodeBuf } },
            { binding: 1, resource: { buffer: homeBuf } },
            { binding: 2, resource: { buffer: stateBuf } },
            { binding: 3, resource: { buffer: computeParamBuf } },
          ],
        });

        const blend = {
          color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
          alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
        };

        const edgeMod = device.createShaderModule({ code: EDGE_WGSL });
        const edgeErr = (await edgeMod.getCompilationInfo()).messages.find((m) => m.type === 'error');
        if (edgeErr) throw new Error(`WGSL edge error: ${edgeErr.message}`);
        const edgePipe = await device.createRenderPipelineAsync({
          layout: 'auto',
          vertex: { module: edgeMod, entryPoint: 'vs' },
          fragment: { module: edgeMod, entryPoint: 'fs', targets: [{ format, blend }] },
          primitive: { topology: 'line-list' },
        });
        const edgeBG = device.createBindGroup({
          layout: edgePipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: nodeBuf } },
            { binding: 1, resource: { buffer: edgeBuf } },
            { binding: 2, resource: { buffer: stateBuf } },
            { binding: 3, resource: { buffer: viewBuf } },
          ],
        });

        const nodeMod = device.createShaderModule({ code: NODE_WGSL });
        const nodeErr = (await nodeMod.getCompilationInfo()).messages.find((m) => m.type === 'error');
        if (nodeErr) throw new Error(`WGSL node error: ${nodeErr.message}`);
        const nodePipe = await device.createRenderPipelineAsync({
          layout: 'auto',
          vertex: { module: nodeMod, entryPoint: 'vs' },
          fragment: { module: nodeMod, entryPoint: 'fs', targets: [{ format, blend }] },
          primitive: { topology: 'triangle-list' },
        });
        const nodeBG = device.createBindGroup({
          layout: nodePipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: nodeBuf } },
            { binding: 1, resource: { buffer: stateBuf } },
            { binding: 2, resource: { buffer: viewBuf } },
          ],
        });

        resizeCanvases();
        const ctx = canvas.getContext('webgpu');
        ctx.configure({ device, format, alphaMode: 'opaque' });
        backendName = subgroupsEnabled ? 'WebGPU WGSL + enable subgroups;' : 'WebGPU WGSL';
        gpuCtx = { device, ctx, stateBuf, computeParamBuf, viewBuf, computePipe, computeBG, edgePipe, edgeBG, nodePipe, nodeBG };
      }
    } catch (err) {
      console.warn('WebGPU init skipped:', err?.message || err);
      gpuCtx = null;
    }
  }

  // Fallback WebGL2 context if WebGPU unavailable
  let glCtx = null;
  if (!gpuCtx) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (gl) {
      backendName = 'WebGL2 Fallback';
      glCtx = gl;
    } else {
      backendName = '2D Canvas Fallback';
    }
  }

  const o2d = overlayCanvas.getContext('2d');
  let frames = 0;
  let fpsTs = performance.now();
  let fps = 0;

  function drawOverlay(w, h, dpr) {
    if (!o2d) return;
    o2d.clearRect(0, 0, w, h);
    const aspect = w / Math.max(1, h);
    const toPx = (wx, wy) => [
      ((wx + panX) * zoom / aspect * 0.5 + 0.5) * w,
      (0.5 - (wy + panY) * zoom * 0.5) * h,
    ];

    // If WebGL2 / 2D fallback (no WebGPU), render edges + nodes cleanly on overlay/GL
    if (!gpuCtx) {
      o2d.fillStyle = '#000000';
      o2d.fillRect(0, 0, w, h);
      o2d.lineWidth = 1;
      for (let i = 0; i < edgeCount; i++) {
        const s = edgesU32[i * 2];
        const d = edgesU32[i * 2 + 1];
        const [x1, y1] = toPx(homeXY[s * 2], homeXY[s * 2 + 1]);
        const [x2, y2] = toPx(homeXY[d * 2], homeXY[d * 2 + 1]);
        const sc = stateF32[s * 4];
        const dc = stateF32[d * 4];
        if (selectedId >= 0) {
          if (sc === 1 && dc === 1) o2d.strokeStyle = 'rgba(56,189,248,0.75)';
          else if (sc === 2 && (dc === 2 || d === selectedId)) o2d.strokeStyle = 'rgba(52,211,153,0.75)';
          else continue;
        } else {
          o2d.strokeStyle = 'rgba(42,56,74,0.22)';
        }
        o2d.beginPath();
        o2d.moveTo(x1, y1);
        o2d.lineTo(x2, y2);
        o2d.stroke();
      }
      for (let i = 0; i < nodeCount; i++) {
        const [px, py] = toPx(homeXY[i * 2], homeXY[i * 2 + 1]);
        if (px < -12 || px > w + 12 || py < -12 || py > h + 12) continue;
        const flags = (nodeU32[i * 4 + 2] >>> 16) & 0xffff;
        const cone = stateF32[i * 4];
        const live = stateF32[i * 4 + 1];
        const rad = nodeF32[i * 4 + 3] * Math.min(2.2, Math.max(0.8, Math.sqrt(zoom))) * dpr * 0.65;
        let col = '#34d399';
        if (flags & FLAG_SORRY) col = '#fbbf24';
        else if (flags & FLAG_AXIOM) col = '#f87171';
        else if (flags & FLAG_VENDOR) col = '#64748b';
        o2d.globalAlpha = selectedId >= 0 ? (i === selectedId ? 1 : cone > 0 ? 0.95 : 0.14) : 0.9;
        o2d.fillStyle = live > 0.1 ? '#38bdf8' : col;
        o2d.beginPath();
        o2d.arc(px, py, rad + live * 4 * dpr, 0, Math.PI * 2);
        o2d.fill();
      }
      o2d.globalAlpha = 1;
    }

    // Draw live thought-trace exploration arcs & pulsing target rings on top of WebGPU/fallback
    const now = performance.now();
    for (let i = traceArcs.length - 1; i >= 0; i--) {
      const a = traceArcs[i];
      const age = (now - a.ts) / 1000;
      if (age > 45) {
        traceArcs.splice(i, 1);
        continue;
      }
      const alpha = Math.max(0.18, 1 - age / 45);
      const [x1, y1] = toPx(homeXY[a.srcId * 2], homeXY[a.srcId * 2 + 1]);
      const [x2, y2] = toPx(homeXY[a.dstId * 2], homeXY[a.dstId * 2 + 1]);
      const mx = (x1 + x2) * 0.5 + (y1 - y2) * 0.14;
      const my = (y1 + y2) * 0.5 + (x2 - x1) * 0.14;
      o2d.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(2)})`;
      o2d.lineWidth = 1.6 * dpr;
      o2d.beginPath();
      o2d.moveTo(x1, y1);
      o2d.quadraticCurveTo(mx, my, x2, y2);
      o2d.stroke();
    }

    // Crisp label for hovered/selected node + exported kernel-verifiable badges
    o2d.font = `${Math.round(11 * dpr)}px ui-monospace, monospace`;
    if (proofMap) {
      for (const [modPath] of proofMap.entries()) {
        const id = pathToId.get(modPath);
        if (id == null) continue;
        const [px, py] = toPx(homeXY[id * 2], homeXY[id * 2 + 1]);
        o2d.strokeStyle = '#34d399';
        o2d.lineWidth = 1.5 * dpr;
        o2d.beginPath();
        o2d.arc(px, py, 8 * dpr, 0, Math.PI * 2);
        o2d.stroke();
      }
    }
    const lblId = selectedId >= 0 ? selectedId : hoveredId;
    if (lblId >= 0 && lblId < rows.length) {
      const [px, py] = toPx(homeXY[lblId * 2], homeXY[lblId * 2 + 1]);
      const txt = rows[lblId].path;
      const tw = o2d.measureText(txt).width;
      o2d.fillStyle = 'rgba(0,0,0,0.88)';
      o2d.fillRect(px + 10 * dpr, py - 14 * dpr, tw + 12 * dpr, 20 * dpr);
      o2d.strokeStyle = '#38bdf8';
      o2d.lineWidth = 1;
      o2d.strokeRect(px + 10 * dpr, py - 14 * dpr, tw + 12 * dpr, 20 * dpr);
      o2d.fillStyle = '#e4e7ec';
      o2d.fillText(txt, px + 16 * dpr, py);
    }
  }

  let lastTraceNode = -1;
  function pulseModule(modPath) {
    const id = pathToId.get(modPath);
    if (id == null) return;
    stateF32[id * 4 + 1] = 1.0;
    stateDirty = true;
    if (lastTraceNode >= 0 && lastTraceNode !== id) {
      traceArcs.push({ srcId: lastTraceNode, dstId: id, ts: performance.now() });
      if (traceArcs.length > 48) traceArcs.shift();
    }
    lastTraceNode = id;
  }

  function frame(ts) {
    if (!running) return;
    const { w, h, dpr } = resizeCanvases();
    const aspect = w / Math.max(1, h);

    if (gpuCtx) {
      const { device, ctx, stateBuf, computeParamBuf, viewBuf, computePipe, computeBG, edgePipe, edgeBG, nodePipe, nodeBG } = gpuCtx;
      if (stateDirty) {
        device.queue.writeBuffer(stateBuf, 0, stateF32);
        stateDirty = false;
      }
      const cParams = new ArrayBuffer(16);
      new Uint32Array(cParams, 0, 1)[0] = nodeCount;
      new Float32Array(cParams, 4, 3).set([relaxEnabled ? 1.0 : 0.0, ts * 0.001, 0]);
      device.queue.writeBuffer(computeParamBuf, 0, cParams);

      const vParams = new Float32Array([panX, panY, zoom, aspect, selectedId >= 0 ? 1.0 : 0.0, ts * 0.001, w, h]);
      device.queue.writeBuffer(viewBuf, 0, vParams);

      const enc = device.createCommandEncoder();
      const cpass = enc.beginComputePass();
      cpass.setPipeline(computePipe);
      cpass.setBindGroup(0, computeBG);
      cpass.dispatchWorkgroups(Math.ceil(nodeCount / 64));
      cpass.end();

      const rpass = enc.beginRenderPass({
        colorAttachments: [
          {
            view: ctx.getCurrentTexture().createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 1 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      rpass.setPipeline(edgePipe);
      rpass.setBindGroup(0, edgeBG);
      rpass.draw(edgeCount * 2);
      rpass.setPipeline(nodePipe);
      rpass.setBindGroup(0, nodeBG);
      rpass.draw(6, nodeCount);
      rpass.end();
      device.queue.submit([enc.finish()]);
    }

    drawOverlay(w, h, dpr);

    frames++;
    if (ts - fpsTs >= 600) {
      fps = Math.round((frames * 1000) / (ts - fpsTs));
      frames = 0;
      fpsTs = ts;
      if (statusEl) {
        statusEl.textContent = `${backendName} · ${nodeCount.toLocaleString()} nodes · ${edgeCount.toLocaleString()} edges · ${fps} FPS`;
      }
    }
    requestAnimationFrame(frame);
  }

  updateInspector(-1, null);
  requestAnimationFrame(frame);

  return {
    pulseModule,
    setRelax(on) { relaxEnabled = Boolean(on); },
    resetView() { panX = 0; panY = 0; zoom = 0.94; selectedId = -1; computeCone(-1); updateInspector(-1, null); },
    focusModule(modPath) {
      const id = pathToId.get(modPath);
      if (id == null) return;
      selectedId = id;
      const stats = computeCone(id);
      panX = -homeXY[id * 2];
      panY = -homeXY[id * 2 + 1];
      zoom = Math.max(zoom, 2.2);
      updateInspector(id, stats);
    },
    destroy() { running = false; },
  };
}
