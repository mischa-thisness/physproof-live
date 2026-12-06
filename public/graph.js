// PhysProof Live — Lazy-Loaded WebGPU (WGSL + enable subgroups;, WebGL2/2D fallback)
// 240Hz Live Proof Observatory: 3 Morphing Layouts, 3 Epistemic Lenses, Curved Bundled Edges,
// GPU Compute Flow Particles, Persistent Heat Trails, Topological LEAN Ripples, PP-XXXX Pillars,
// 3-Tier Semantic Zoom, In-Graph Search, Anchored Live Callouts & Standby Trace Replay Scrubber.

const FLAG_PURE = 1;
const FLAG_SORRY = 2;
const FLAG_AXIOM = 4;
const FLAG_VENDOR = 8;
const FLAG_GUARDED = 64;
const FLAG_ND = 128;
const FLAG_PILLAR = 256;
const FLAG_PERM_GAP = 1024;
const FLAG_UNSAFE = 2048;

const SHAPE_CIRCLE = 0;  // ● Standard PhysProof module
const SHAPE_DIAMOND = 1; // ◆ PP-XXXX Pillar milestone
const SHAPE_HEX = 2;     // ⬡ Wasm nanoda_lib / Silicon RTL verified
const SHAPE_TRI = 3;     // ▲ Direct Sorry / Open Problem Gap
const SHAPE_SQUARE = 4;  // ■ Custom Axiom / !ND / Unsafe trust boundary
const SHAPE_RING = 5;    // ○ Vendored external library

const SHAPE_META = [
  { id: SHAPE_DIAMOND, sym: '◆', cls: 'c-pillar', label: 'PP-XXXX pillar', title: 'Canonical Stacks-style PP-XXXX landmark module' },
  { id: SHAPE_HEX, sym: '⬡', cls: 'c-pure', label: 'Wasm / SoC', title: 'Independently verifiable in browser nanoda_lib Wasm kernel or PhysProof-SoC RTL' },
  { id: SHAPE_TRI, sym: '▲', cls: 'c-sorry', label: 'Sorry / Gap', title: 'Direct sorry or permanent open-problem / formalization gap' },
  { id: SHAPE_SQUARE, sym: '■', cls: 'c-ax', label: 'Axiom / !ND', title: 'Custom axiom, native_decide (!ND), or unsafe trust boundary' },
  { id: SHAPE_CIRCLE, sym: '●', cls: '', label: 'Standard', title: 'Standard first-party PhysProof theorem module' },
  { id: SHAPE_RING, sym: '○', cls: '', label: 'Vendored', title: 'External vendored dependency (QuantumInfo / ClassicalInfo)' },
];

const LAYOUT_RADIAL = 0;
const LAYOUT_LAYERS = 1;
const LAYOUT_DEBT = 2;

const LENS_STATUS = 0;
const LENS_BLAST = 1;
const LENS_HEAT = 2;
const LENS_SILICON = 3;

const EDGE_SEGS = 4; // Quadratic Bezier segments per edge (8 vertices/edge)
const PARTICLE_COUNT = 768;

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
  dt: f32,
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
  let lerp_k = clamp(params.dt * 8.5, 0.05, 0.35);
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
        let d2 = dx * dx + dy * dy + 0.0005;
        if (d2 < 0.024) {
          let push = 0.000018 / d2;
          fx += dx * push;
          fy += dy * push;
        }
      }
      j += stride;
    }
    n.x = clamp(n.x + fx, -1.45, 1.45);
    n.y = clamp(n.y + fy, -1.35, 1.35);
  } else {
    n.x = mix(n.x, h.x, lerp_k);
    n.y = mix(n.y, h.y, lerp_k);
  }
  nodes[i] = n;
  // Smooth decay of live surge pulse (.y) and slow afterglow decay of thermal trail (.w)
  let pulse_decay = pow(0.46, params.dt);
  let heat_decay = pow(0.994, params.dt);
  state[i].y = max(0.0, state[i].y * pulse_decay);
  state[i].w = max(0.0, state[i].w * heat_decay);
  if (sg_hits > 0u && i == 0u) { state[0].z = state[0].z; }
}
`;
}

const PARTICLE_COMPUTE_WGSL = `
struct Particle {
  edge_idx: u32,
  t: f32,
  speed: f32,
  kind: f32,
};
struct PParams {
  count: u32,
  dt: f32,
  time: f32,
  pad: f32,
};
@group(0) @binding(0) var<storage, read_write> particles: array<Particle>;
@group(0) @binding(1) var<uniform> pparams: PParams;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= pparams.count) { return; }
  var p = particles[i];
  if (p.speed <= 0.0) { return; }
  p.t = fract(p.t + p.speed * pparams.dt);
  particles[i] = p;
}
`;

// View uniform (48 bytes = 12 f32s):
// [0..1] pan.xy, [2] zoom, [3] aspect, [4] has_sel, [5] time, [6] vp_w, [7] vp_h,
// [8] layout_mode, [9] lens_mode, [10] has_search, [11] reserved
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
  vp_w: f32,
  vp_h: f32,
  layout_mode: f32,
  lens_mode: f32,
  has_search: f32,
  pad: f32,
};
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> edges: array<vec2<u32>>;
@group(0) @binding(2) var<storage, read> state: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> epist: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> view: View;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) col: vec4<f32>,
};

fn bezier_pt(p0: vec2<f32>, p1: vec2<f32>, t: f32, layout_mode: f32) -> vec2<f32> {
  var c = (p0 + p1) * 0.5;
  if (layout_mode > 0.5 && layout_mode < 1.5) {
    // Topological layers: lane-aligned horizontal sweep reduces spider-webbing
    c = vec2<f32>(p0.x * 0.35 + p1.x * 0.65, p0.y * 0.82 + p1.y * 0.18);
  } else {
    // Radial & Debt gravity: bundle smoothly toward center
    c = c * 0.72;
  }
  let u = 1.0 - t;
  return u * u * p0 + 2.0 * u * t * c + t * t * p1;
}

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VSOut {
  let e_idx = vid / 8u;
  let local = vid % 8u;
  let seg = local / 2u;
  let end = local % 2u;
  let t = f32(seg + end) * 0.25;

  let e = edges[e_idx];
  let src_id = e.x;
  let dst_id = e.y;
  let ns = nodes[src_id];
  let nd = nodes[dst_id];
  // p0 = dst (dependency), p1 = src (dependent)
  let pt = bezier_pt(vec2<f32>(nd.x, nd.y), vec2<f32>(ns.x, ns.y), t, view.layout_mode);
  let cx = (pt.x + view.pan.x) * view.zoom / view.aspect;
  let cy = (pt.y + view.pan.y) * view.zoom;

  let s_cone = state[src_id].x;
  let d_cone = state[dst_id].x;
  let live_heat = max(state[src_id].y, state[dst_id].y);
  let trail_heat = max(state[src_id].w, state[dst_id].w);
  let s_bits = u32(state[src_id].z + 0.5);
  let d_bits = u32(state[dst_id].z + 0.5);
  let s_si_dir = (s_bits & 64u) != 0u;
  let d_si_dir = (d_bits & 64u) != 0u;
  let s_si_any = (s_bits & 192u) != 0u;
  let d_si_any = (d_bits & 192u) != 0u;

  var col = vec4<f32>(0.20, 0.28, 0.40, 0.24);
  if (view.layout_mode > 0.5 && view.layout_mode < 1.5) {
    let cross_lane = abs(ns.y - nd.y) > 0.22;
    col.a = select(0.16, 0.08, cross_lane);
  }
  if (view.lens_mode > 0.5 && view.lens_mode < 1.5) {
    // BLAST lens: highlight sorry/axiom contagion paths
    let sc = epist[src_id].x;
    let dc = epist[dst_id].x;
    if ((dc == 3.0 || dc == 1.0) && (sc == 1.0 || sc == 3.0)) {
      col = vec4<f32>(0.98, 0.75, 0.14, 0.34);
    } else if ((dc == 4.0 || dc == 2.0) && (sc == 2.0 || sc == 4.0)) {
      col = vec4<f32>(0.97, 0.44, 0.44, 0.30);
    } else {
      col = vec4<f32>(0.12, 0.32, 0.26, 0.14);
    }
    if (view.layout_mode > 0.5 && view.layout_mode < 1.5 && abs(ns.y - nd.y) > 0.22) {
      col.a = col.a * 0.55;
    }
  } else if (view.lens_mode > 1.5 && view.lens_mode < 2.5) {
    // HEAT lens
    let h = max(trail_heat, max(epist[src_id].z, epist[dst_id].z));
    col = vec4<f32>(0.14 + h * 0.20, 0.20 + h * 0.54, 0.30 + h * 0.67, 0.10 + h * 0.45);
  } else if (view.lens_mode > 2.5) {
    // SILICON lens: highlight PhysProof-SoC RTL theory modules & their upstream proof cone
    if (s_si_any && d_si_any) {
      if (s_si_dir || d_si_dir) {
        col = vec4<f32>(0.13, 0.85, 0.96, 0.76);
      } else {
        col = vec4<f32>(0.20, 0.83, 0.60, 0.42);
      }
    } else {
      col = vec4<f32>(0.08, 0.11, 0.16, 0.04);
    }
  }

  if (view.has_sel > 0.5) {
    if ((s_cone > 0.5 && s_cone < 1.5) && (d_cone > 0.5 && d_cone < 1.5)) {
      col = vec4<f32>(0.22, 0.74, 0.97, 0.76);
    } else if ((s_cone > 1.5) && (d_cone > 1.5 || (d_cone > 0.5 && d_cone < 1.5))) {
      col = vec4<f32>(0.20, 0.83, 0.60, 0.76);
    } else {
      col = vec4<f32>(0.08, 0.10, 0.14, 0.04);
    }
  } else if (live_heat > 0.08) {
    col = vec4<f32>(0.22, 0.74, 0.97, 0.28 + live_heat * 0.62);
  } else if (trail_heat > 0.15 && view.lens_mode < 0.5) {
    col = vec4<f32>(0.22, 0.74, 0.97, 0.18 + trail_heat * 0.32);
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

const PARTICLE_RENDER_WGSL = `
struct Node {
  x: f32,
  y: f32,
  meta: u32,
  radius: f32,
};
struct Particle {
  edge_idx: u32,
  t: f32,
  speed: f32,
  kind: f32,
};
struct View {
  pan: vec2<f32>,
  zoom: f32,
  aspect: f32,
  has_sel: f32,
  time: f32,
  vp_w: f32,
  vp_h: f32,
  layout_mode: f32,
  lens_mode: f32,
  has_search: f32,
  pad: f32,
};
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> edges: array<vec2<u32>>;
@group(0) @binding(2) var<storage, read> particles: array<Particle>;
@group(0) @binding(3) var<uniform> view: View;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) col: vec4<f32>,
};

fn bezier_pt(p0: vec2<f32>, p1: vec2<f32>, t: f32, layout_mode: f32) -> vec2<f32> {
  var c = (p0 + p1) * 0.5;
  if (layout_mode > 0.5 && layout_mode < 1.5) {
    c = vec2<f32>(p0.x * 0.35 + p1.x * 0.65, p0.y * 0.82 + p1.y * 0.18);
  } else {
    c = c * 0.72;
  }
  let u = 1.0 - t;
  return u * u * p0 + 2.0 * u * t * c + t * t * p1;
}

@vertex
fn vs(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VSOut {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>(-1.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>( 1.0, 1.0)
  );
  let q = quad[vid];
  let p = particles[iid];
  var out: VSOut;
  if (p.speed <= 0.0) {
    out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    out.uv = q;
    out.col = vec4<f32>(0.0);
    return out;
  }
  let e = edges[p.edge_idx];
  let ns = nodes[e.x];
  let nd = nodes[e.y];
  let pt = bezier_pt(vec2<f32>(nd.x, nd.y), vec2<f32>(ns.x, ns.y), p.t, view.layout_mode);

  var col = vec4<f32>(0.22, 0.74, 0.97, 0.92); // 0: upstream cyan
  var r_px = 3.1;
  if (p.kind > 0.5 && p.kind < 1.5) {
    col = vec4<f32>(0.20, 0.83, 0.60, 0.92); // 1: downstream emerald
  } else if (p.kind > 1.5 && p.kind < 2.5) {
    col = vec4<f32>(0.75, 0.52, 0.99, 0.68); // 2: ambient pillar violet
    r_px = 2.4;
  } else if (p.kind > 2.5) {
    col = vec4<f32>(0.98, 0.75, 0.14, 0.95); // 3: debt/tool amber
  }
  let fade = sin(p.t * 3.14159265);
  col.a = col.a * (0.35 + 0.65 * fade);

  let cx = (pt.x + view.pan.x) * view.zoom / view.aspect;
  let cy = (pt.y + view.pan.y) * view.zoom;
  let rx = (r_px * 2.0) / max(1.0, view.vp_w);
  let ry = (r_px * 2.0) / max(1.0, view.vp_h);

  out.pos = vec4<f32>(cx + q.x * rx, cy + q.y * ry, 0.0, 1.0);
  out.uv = q;
  out.col = col;
  return out;
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4<f32> {
  let d = length(in.uv);
  if (d > 1.0) { discard; }
  let glow = pow(1.0 - d, 1.6);
  return vec4<f32>(in.col.rgb, in.col.a * glow);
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
  layout_mode: f32,
  lens_mode: f32,
  has_search: f32,
  pad: f32,
};
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> state: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> epist: array<vec4<f32>>;
@group(0) @binding(3) var<uniform> view: View;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) col: vec4<f32>,
  @location(2) pulse: f32,
  @location(3) heat: f32,
  @location(4) shape: f32,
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
  let ep = epist[iid];
  let flags = (n.meta >> 16u) & 0xffffu;
  let cone = st.x;
  let live = st.y;
  let z_bits = u32(st.z + 0.5);
  let is_focus = (z_bits & 1u) != 0u;
  let is_match = (z_bits & 2u) != 0u;
  let is_pillar = (z_bits & 4u) != 0u;
  let shape_id = (z_bits >> 3u) & 7u;
  let is_si_dir = (z_bits & 64u) != 0u;
  let is_si_cone = (z_bits & 128u) != 0u;
  let trail = st.w;

  var base_col = vec3<f32>(0.20, 0.83, 0.60);
  var r_mult = 1.0;
  var alpha = 0.92;

  if (view.lens_mode < 0.5) {
    // STATUS lens
    if ((flags & 2u) != 0u) { base_col = vec3<f32>(0.98, 0.75, 0.14); }
    else if ((flags & 4u) != 0u) { base_col = vec3<f32>(0.97, 0.44, 0.44); }
    else if ((flags & 8u) != 0u) { base_col = vec3<f32>(0.45, 0.52, 0.64); }
    if (is_pillar) { r_mult = 1.28; }
  } else if (view.lens_mode < 1.5) {
    // BLAST lens (ep.x: 0=transPure, 1=transSorry, 2=transAxiom, 3=rootSorry, 4=rootAxiom, 5=vendor)
    if (ep.x > 3.5 && ep.x < 4.5) {
      base_col = vec3<f32>(0.98, 0.34, 0.38);
      r_mult = 1.25 + ep.y * 1.45;
    } else if (ep.x > 2.5 && ep.x < 3.5) {
      base_col = vec3<f32>(0.99, 0.76, 0.12);
      r_mult = 1.25 + ep.y * 1.45;
    } else if (ep.x > 1.5 && ep.x < 2.5) {
      base_col = vec3<f32>(0.68, 0.30, 0.34);
    } else if (ep.x > 0.5 && ep.x < 1.5) {
      base_col = vec3<f32>(0.68, 0.52, 0.16);
    } else if (ep.x > 4.5) {
      base_col = vec3<f32>(0.36, 0.43, 0.54);
    } else {
      base_col = vec3<f32>(0.18, 0.84, 0.58);
    }
  } else if (view.lens_mode < 2.5) {
    // HEAT lens (session trail + Colab compile heat)
    let h = clamp(max(trail, ep.z), 0.0, 1.0);
    if (h < 0.04) {
      base_col = vec3<f32>(0.16, 0.22, 0.30);
    } else if (h < 0.45) {
      base_col = mix(vec3<f32>(0.18, 0.40, 0.68), vec3<f32>(0.22, 0.74, 0.97), (h - 0.04) / 0.41);
    } else {
      base_col = mix(vec3<f32>(0.22, 0.74, 0.97), vec3<f32>(0.99, 0.82, 0.28), (h - 0.45) / 0.55);
    }
    r_mult = 0.88 + h * 1.15;
  } else {
    // SILICON lens (PhysProof-SoC direct RTL modules + upstream theorem proof cone)
    if (is_si_dir) {
      base_col = vec3<f32>(0.13, 0.88, 0.98);
      r_mult = 1.65;
      alpha = 1.0;
    } else if (is_si_cone) {
      base_col = vec3<f32>(0.20, 0.83, 0.60);
      r_mult = 1.12;
      alpha = 0.92;
    } else {
      base_col = vec3<f32>(0.15, 0.20, 0.28);
      r_mult = 0.82;
      alpha = 0.14;
    }
  }

  let shape_boost = select(1.24, 1.0, shape_id == 0u);
  var r_px = max(2.8, n.radius * r_mult * shape_boost * clamp(sqrt(view.zoom), 0.88, 2.4));

  if (view.has_search > 0.5) {
    if (is_match) {
      base_col = vec3<f32>(1.0, 1.0, 1.0);
      r_px = r_px * 1.45;
      alpha = 1.0;
    } else {
      alpha = 0.14;
    }
  }
  if (view.has_sel > 0.5) {
    if (is_focus) {
      base_col = vec3<f32>(1.0, 1.0, 1.0);
      r_px = r_px * 1.65;
      alpha = 1.0;
    } else if (cone > 0.5) {
      r_px = r_px * 1.16;
      alpha = 0.97;
    } else if (view.has_search < 0.5) {
      alpha = 0.13;
    }
  }

  // Persistent session heat glow + live pulse kind tint
  if (trail > 0.08 && view.lens_mode < 1.5) {
    base_col = mix(base_col, vec3<f32>(0.22, 0.74, 0.97), clamp(trail * 0.42, 0.0, 0.42));
    r_px = r_px + trail * 1.8;
  }
  if (live > 0.04) {
    var pcol = vec3<f32>(0.22, 0.74, 0.97); // thinking cyan
    if (ep.w > 0.5 && ep.w < 1.5) { pcol = vec3<f32>(0.98, 0.75, 0.14); } // tool amber
    else if (ep.w > 1.5 && ep.w < 2.5) { pcol = vec3<f32>(0.20, 0.88, 0.62); } // lean emerald
    else if (ep.w > 2.5) { pcol = vec3<f32>(0.99, 0.36, 0.40); } // error red
    base_col = mix(base_col, pcol, clamp(live, 0.0, 1.0));
    r_px = r_px + live * 5.8;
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
  out.heat = trail;
  out.shape = f32(shape_id);
  return out;
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4<f32> {
  let sh = u32(in.shape + 0.5);
  var d: f32 = length(in.uv);
  var inner_mask: f32 = 1.0;

  if (sh == 1u) {
    // Diamond (PP-XXXX Pillar)
    d = (abs(in.uv.x) + abs(in.uv.y)) * 0.98;
  } else if (sh == 2u) {
    // Flat-top Hexagon (Wasm / SoC Verified)
    let p = abs(in.uv);
    d = max(p.y * 1.12, p.x * 0.96 + p.y * 0.56);
  } else if (sh == 3u) {
    // Up-Triangle (Direct Sorry / Open Gap)
    d = max(-in.uv.y / 0.65, (abs(in.uv.x) * 0.8660254 + in.uv.y * 0.5) / 0.48);
  } else if (sh == 4u) {
    // Square (Axiom / !ND / Unsafe trust boundary)
    d = max(abs(in.uv.x), abs(in.uv.y)) * 1.18;
  } else if (sh == 5u) {
    // Hollow Ring (Vendored external library)
    if (d < 0.40) { discard; }
    inner_mask = smoothstep(0.40, 0.56, d);
  }

  if (d > 1.0) { discard; }
  let edge = smoothstep(1.0, 0.72, d) * inner_mask;
  let rim = select(0.0, smoothstep(0.68, 0.90, d) * 0.35, sh != 0u && sh != 5u);
  let ring = select(0.0, smoothstep(0.56, 0.84, d) * (1.0 - smoothstep(0.84, 1.0, d)), in.pulse > 0.06);
  let halo = select(0.0, (1.0 - d) * 0.35 * in.heat, in.heat > 0.12);
  let c = mix(in.col.rgb, vec3<f32>(0.72, 0.95, 1.0), clamp(ring * 0.95 + halo + rim, 0.0, 1.0));
  return vec4<f32>(c, in.col.a * edge);
}
`;

function shortModName(path) {
  const parts = path.split('.');
  return parts.length > 2 ? parts.slice(-2).join('.') : path;
}

function pulseKindForEvent(ev) {
  const k = (ev?.kind || 'status').toLowerCase();
  const txt = (ev?.text || '').toLowerCase();
  if (txt.includes('error') || txt.includes('failed') || txt.includes('exit=1')) return 3;
  if (k === 'lean') return 2;
  if (k === 'tool') return 1;
  return 0; // thinking / status
}

function colorForPulseKind(pk, alpha = 1) {
  if (pk === 1) return `rgba(251, 191, 36, ${alpha})`; // amber
  if (pk === 2) return `rgba(52, 211, 153, ${alpha})`; // emerald
  if (pk === 3) return `rgba(248, 113, 113, ${alpha})`; // red
  return `rgba(56, 189, 248, ${alpha})`; // cyan
}

function kindClassName(ev) {
  const pk = pulseKindForEvent(ev);
  if (pk === 1) return 'kind-tool';
  if (pk === 2) return 'kind-lean';
  if (pk === 3) return 'kind-error';
  return 'kind-thinking';
}

export async function mountGraphBlueprinter({
  canvas,
  overlayCanvas,
  statusEl,
  inspectorEl,
  rows,
  meta,
  proofMap,
  siliconMap,
  onVerifyModule,
  onOpenSilicon,
  onOpenInIndex,
  onOpenLiveFeed,
}) {
  const [res, tagsDoc, graphWasmMod] = await Promise.all([
    fetch('/graph.bin').then((r) => (r.ok ? r : fetch('/data/graph.bin'))),
    fetch('/tags.json')
      .then((r) => (r.ok ? r : fetch('/data/tags.json')))
      .then((r) => (r.ok ? r.json() : { tags: [] }))
      .catch(() => ({ tags: [] })),
    (async () => {
      try {
        if (typeof WebAssembly.compileStreaming === 'function') {
          try {
            return await WebAssembly.compileStreaming(fetch('/graph.wasm'));
          } catch (_) {}
        }
        const r = await fetch('/graph.wasm');
        return r.ok ? await WebAssembly.compile(await r.arrayBuffer()) : null;
      } catch (_) {
        return null;
      }
    })(),
  ]);

  const bin = await res.arrayBuffer();
  const dv = new DataView(bin);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'PPLG') throw new Error(`Bad graph.bin magic: ${magic}`);

  const nodeCount = dv.getUint32(8, true);
  const edgeCount = dv.getUint32(12, true);
  const areaCount = dv.getUint32(16, true);
  const nodesOff = dv.getUint32(20, true);
  const edgesOff = dv.getUint32(24, true);

  let graphWasm = null;
  if (graphWasmMod) {
    try {
      const instance = await WebAssembly.instantiate(graphWasmMod);
      const ge = instance.exports;
      const pPtr = ge.alloc_pplg(bin.byteLength);
      if (pPtr) {
        new Uint8Array(ge.memory.buffer, pPtr, bin.byteLength).set(new Uint8Array(bin));
        if (ge.load_pplg(bin.byteLength) === nodeCount) {
          graphWasm = ge;
        }
      }
    } catch (_) {}
  }

  const nodeF32 = new Float32Array(bin, nodesOff, nodeCount * 4);
  const nodeU32 = new Uint32Array(bin, nodesOff, nodeCount * 4);
  const edgesU32 = new Uint32Array(bin, edgesOff, edgeCount * 2);

  // DOM controls inside #graph-view
  const el = (id) => document.getElementById(id);
  const barEl = el('graph-bar');
  const searchInput = el('graph-search');
  const searchCntEl = el('graph-search-cnt');
  const layoutGroupEl = el('graph-layout-group');
  const lensGroupEl = el('graph-lens-group');
  const moreBtn = el('graph-more-toggle');
  const followBtn = el('graph-follow');
  const hudDotEl = el('ghud-dot');
  const hudStreamEl = el('ghud-stream');
  const hudPureEl = el('ghud-pure');
  const hudBlastEl = el('ghud-blast');
  const hudPillarsEl = el('ghud-pillars');
  const hudColorHdrEl = el('ghud-color-hdr');
  const hudLegendEl = el('ghud-legend');
  const hudShapesEl = el('ghud-shapes');
  const hudLegendWrapEl = el('ghud-legend-wrap');
  const hudLegendToggleBtn = el('ghud-legend-toggle');
  const calloutEl = el('graph-callout');
  const callTagEl = el('gcall-tag');
  const callMetaEl = el('gcall-meta');
  const callModEl = el('gcall-mod');
  const callTxtEl = el('gcall-txt');
  const callCloseBtn = el('gcall-close');
  const scrubPlayBtn = el('gscrub-play');
  const scrubSpeedBtn = el('gscrub-speed');
  const scrubRangeEl = el('gscrub-range');
  const scrubInfoEl = el('gscrub-info');
  const scrubLiveBtn = el('gscrub-live');

  // Build adjacency lists (src imports dst => outAdj[src] has dst; inAdj[dst] has src)
  const outAdj = Array.from({ length: nodeCount }, () => []);
  const inAdj = Array.from({ length: nodeCount }, () => []);
  const areaIds = new Uint16Array(nodeCount);
  const nodeFlags = new Uint16Array(nodeCount);
  const nodeRadii = new Float32Array(nodeCount);

  for (let i = 0; i < nodeCount; i++) {
    const packed = nodeU32[i * 4 + 2];
    areaIds[i] = packed & 0xffff;
    nodeFlags[i] = (packed >>> 16) & 0xffff;
    nodeRadii[i] = nodeF32[i * 4 + 3];
  }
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

  // Index PP-XXXX pillar tags onto module IDs
  const allTags = Array.isArray(tagsDoc?.tags) ? tagsDoc.tags : [];
  const tagsByModId = new Map();
  const pillarIds = new Set();
  for (const tag of allTags) {
    const id = pathToId.get(tag.module);
    if (id == null) continue;
    pillarIds.add(id);
    if (!tagsByModId.has(id)) tagsByModId.set(id, []);
    tagsByModId.get(id).push(tag);
  }

  // =========================================================================
  // O(V+E) Graph Analytics + Layouts via Bare-Metal #![no_std] `graph.wasm`
  // =========================================================================
  const topLanes = [];
  const sortedAreas = (meta?.areas || []).slice().sort((a, b) => b.count - a.count);
  const areaToLane = new Map();
  const MAX_LANES = 8;
  for (let k = 0; k < sortedAreas.length; k++) {
    const laneIdx = Math.min(k, MAX_LANES);
    areaToLane.set(sortedAreas[k].id, laneIdx);
    if (k < MAX_LANES) {
      topLanes.push({ name: sortedAreas[k].name.replace('vendor/', '').toUpperCase(), count: sortedAreas[k].count });
    } else {
      if (!topLanes[MAX_LANES]) topLanes.push({ name: 'OTHER', count: 0 });
      topLanes[MAX_LANES].count += sortedAreas[k].count;
    }
  }
  const totalW = topLanes.reduce((s, l) => s + Math.max(24, l.count), 0) || 1;
  let yCursor = 0.92;
  const laneBounds = [];
  const laneGuides = [];
  for (let l = 0; l < topLanes.length; l++) {
    const h = (1.84 * Math.max(24, topLanes[l].count)) / totalW;
    const yTop = yCursor;
    const yBot = yCursor - h;
    laneBounds.push({ yTop, yBot, yMid: (yTop + yBot) * 0.5 });
    laneGuides.push({ name: topLanes[l].name, count: topLanes[l].count, yTop, yBot, yMid: (yTop + yBot) * 0.5 });
    yCursor = yBot;
  }

  let layerDepth;
  let transSorry;
  let transAxiom;
  let debtHop;
  let blastSize;
  let epistF32;
  let radialXY;
  let layersXY;
  let debtXY;
  let maxLayer = 1;
  let maxBlast = 1;
  let topCulpritId = -1;
  let projectTotal = 0;
  let transPureTotal = 0;
  let taintedTotal = 0;

  if (graphWasm) {
    const agesU16 = new Uint16Array(graphWasm.memory.buffer, graphWasm.age_days_ptr(), nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const a = rows[i]?.ageStr === '0d' ? 0 : rows[i]?.ageStr?.endsWith('d') ? parseInt(rows[i].ageStr, 10) : 90;
      agesU16[i] = Number.isFinite(a) ? Math.min(65535, Math.max(0, a)) : 90;
    }
    const alU16 = new Uint16Array(graphWasm.memory.buffer, graphWasm.area_lane_ptr(), Math.max(areaCount, 1));
    for (let a = 0; a < areaCount; a++) alU16[a] = areaToLane.get(a) ?? 0;
    const lbF32 = new Float32Array(graphWasm.memory.buffer, graphWasm.lane_bounds_ptr(), 32);
    for (let l = 0; l < laneBounds.length && l < 16; l++) {
      lbF32[l * 2] = laneBounds[l].yBot;
      lbF32[l * 2 + 1] = laneBounds[l].yTop;
    }
    graphWasm.analyze_and_layout(Math.max(1, laneBounds.length));
    const sumU32 = new Uint32Array(graphWasm.memory.buffer, graphWasm.summary_ptr(), 8);
    maxLayer = sumU32[0] || 1;
    maxBlast = sumU32[1] || 1;
    topCulpritId = sumU32[2] | 0;
    projectTotal = sumU32[3];
    transPureTotal = sumU32[4];
    taintedTotal = sumU32[5];

    layerDepth = new Int32Array(graphWasm.memory.buffer, graphWasm.layer_depth_ptr(), nodeCount);
    transSorry = new Uint8Array(graphWasm.memory.buffer, graphWasm.trans_sorry_ptr(), nodeCount);
    transAxiom = new Uint8Array(graphWasm.memory.buffer, graphWasm.trans_axiom_ptr(), nodeCount);
    debtHop = new Int16Array(graphWasm.memory.buffer, graphWasm.debt_hop_ptr(), nodeCount);
    blastSize = new Uint16Array(graphWasm.memory.buffer, graphWasm.blast_size_ptr(), nodeCount);
    epistF32 = new Float32Array(graphWasm.memory.buffer, graphWasm.epist_f32_ptr(), nodeCount * 4);
    radialXY = new Float32Array(graphWasm.memory.buffer, graphWasm.radial_xy_ptr(), nodeCount * 2);
    layersXY = new Float32Array(graphWasm.memory.buffer, graphWasm.layers_xy_ptr(), nodeCount * 2);
    debtXY = new Float32Array(graphWasm.memory.buffer, graphWasm.debt_xy_ptr(), nodeCount * 2);
  } else {
    layerDepth = new Int32Array(nodeCount).fill(-1);
    const visiting = new Uint8Array(nodeCount);
    const computeDepth = (u) => {
      if (layerDepth[u] >= 0) return layerDepth[u];
      if (visiting[u]) return 0;
      visiting[u] = 1;
      let best = 0;
      for (const dep of outAdj[u]) {
        const d = computeDepth(dep) + 1;
        if (d > best) best = d;
      }
      visiting[u] = 0;
      layerDepth[u] = best;
      return best;
    };
    for (let i = 0; i < nodeCount; i++) {
      const d = computeDepth(i);
      if (d > maxLayer) maxLayer = d;
    }
    transSorry = new Uint8Array(nodeCount);
    transAxiom = new Uint8Array(nodeCount);
    debtHop = new Int16Array(nodeCount).fill(-1);
    blastSize = new Uint16Array(nodeCount);
    const sorryRoots = [];
    const axiomRoots = [];
    const debtRoots = [];
    for (let i = 0; i < nodeCount; i++) {
      const isS = (nodeFlags[i] & FLAG_SORRY) !== 0;
      const isA = (nodeFlags[i] & FLAG_AXIOM) !== 0;
      if (isS) { transSorry[i] = 1; sorryRoots.push(i); }
      if (isA) { transAxiom[i] = 1; axiomRoots.push(i); }
      if (isS || isA) { debtHop[i] = 0; debtRoots.push(i); }
    }
    const propagateFlag = (seeds, targetArr) => {
      const q = seeds.slice();
      for (let qi = 0; qi < q.length; qi++) {
        for (const nxt of inAdj[q[qi]]) {
          if (!targetArr[nxt]) { targetArr[nxt] = 1; q.push(nxt); }
        }
      }
    };
    propagateFlag(sorryRoots, transSorry);
    propagateFlag(axiomRoots, transAxiom);
    {
      const q = debtRoots.slice();
      for (let qi = 0; qi < q.length; qi++) {
        const nextHop = debtHop[q[qi]] + 1;
        for (const nxt of inAdj[q[qi]]) {
          if (debtHop[nxt] === -1 || nextHop < debtHop[nxt]) { debtHop[nxt] = nextHop; q.push(nxt); }
        }
      }
    }
    for (const root of debtRoots) {
      const seen = new Uint8Array(nodeCount);
      seen[root] = 1;
      const stack = [root];
      let cnt = 0;
      while (stack.length) {
        const cur = stack.pop();
        for (const nxt of inAdj[cur]) {
          if (!seen[nxt]) { seen[nxt] = 1; cnt++; stack.push(nxt); }
        }
      }
      blastSize[root] = cnt;
      if (cnt > maxBlast) { maxBlast = cnt; topCulpritId = root; }
    }
    epistF32 = new Float32Array(nodeCount * 4);
    for (let i = 0; i < nodeCount; i++) {
      const isVend = (nodeFlags[i] & FLAG_VENDOR) !== 0;
      const isS = (nodeFlags[i] & FLAG_SORRY) !== 0;
      const isA = (nodeFlags[i] & FLAG_AXIOM) !== 0;
      if (!isVend) {
        projectTotal++;
        if (!transSorry[i] && !transAxiom[i]) transPureTotal++;
        else taintedTotal++;
      }
      epistF32[i * 4] = isS ? 3 : isA ? 4 : transSorry[i] ? 1 : transAxiom[i] ? 2 : isVend ? 5 : 0;
      epistF32[i * 4 + 1] = blastSize[i] > 0 ? Math.min(1, Math.log2(blastSize[i] + 1) / Math.log2(maxBlast + 2)) : 0;
      const ageDays = rows[i]?.ageStr === '0d' ? 0 : rows[i]?.ageStr?.endsWith('d') ? parseInt(rows[i].ageStr, 10) : 90;
      epistF32[i * 4 + 2] = ageDays <= 1 ? 0.35 : ageDays <= 7 ? 0.18 : 0.0;
    }
    radialXY = new Float32Array(nodeCount * 2);
    for (let i = 0; i < nodeCount; i++) { radialXY[i * 2] = nodeF32[i * 4]; radialXY[i * 2 + 1] = nodeF32[i * 4 + 1]; }
    layersXY = new Float32Array(radialXY);
    debtXY = new Float32Array(radialXY);
  }

  // Update corner Mini-HUD structural KPIs
  const purePct = ((100 * transPureTotal) / Math.max(1, projectTotal)).toFixed(1);
  if (hudPureEl) hudPureEl.textContent = `${transPureTotal}/${projectTotal} (${purePct}%)`;
  if (hudBlastEl) {
    const fullTop = topCulpritId >= 0 ? rows[topCulpritId]?.path || '' : '';
    const leafTop = fullTop ? fullTop.split('.').slice(-2).join('.') : 'none';
    hudBlastEl.textContent = `${taintedTotal} tainted · ↑${maxBlast} ${leafTop}`;
    if (fullTop) hudBlastEl.title = `Top blast root: ${fullTop} (↓${maxBlast} downstream modules)`;
  }
  // Index PhysProof-SoC Silicon RTL grounded modules & their full transitive upstream proof cone (dynamically refreshable)
  const siliconDirectIds = new Set();
  const siliconConeIds = new Set();
  const siliconEdges = [];
  const nodeShapes = new Uint8Array(nodeCount);
  const shapeCounts = new Uint32Array(6);

  function rebuildSiliconAndShapes(nextMap = siliconMap) {
    if (nextMap && nextMap !== siliconMap) {
      siliconMap = nextMap;
    }
    siliconDirectIds.clear();
    siliconConeIds.clear();
    siliconEdges.length = 0;
    if (siliconMap) {
      for (const [modPath] of siliconMap.entries()) {
        const id = pathToId.get(modPath);
        if (id != null) siliconDirectIds.add(id);
      }
      const qSi = [...siliconDirectIds];
      while (qSi.length) {
        const cur = qSi.pop();
        for (const dep of outAdj[cur]) {
          if (!siliconDirectIds.has(dep) && !siliconConeIds.has(dep)) {
            siliconConeIds.add(dep);
            qSi.push(dep);
          }
        }
      }
    }
    for (let i = 0; i < edgeCount; i++) {
      const s = edgesU32[i * 2];
      const d = edgesU32[i * 2 + 1];
      if ((siliconDirectIds.has(s) || siliconConeIds.has(s)) && (siliconDirectIds.has(d) || siliconConeIds.has(d))) {
        siliconEdges.push(i);
      }
    }
    if (hudPillarsEl) {
      const kPureTags = allTags.filter((t) => t.tier === 'kernel_pure').length;
      const nanoSuffix = proofMap?.size ? ` · ${proofMap.size} wasm` : '';
      const siSuffix = siliconDirectIds.size ? ` · ${siliconDirectIds.size} soc` : '';
      hudPillarsEl.textContent = `${allTags.length} tags · ${kPureTags} pure${nanoSuffix}${siSuffix}`;
    }
    shapeCounts.fill(0);
    for (let i = 0; i < nodeCount; i++) {
      const r = rows[i];
      const rFlags = r?.flags || 0;
      const gFlags = nodeFlags[i];
      const p = r?.path || '';
      let sh = SHAPE_CIRCLE;
      if (pillarIds.has(i) || (rFlags & FLAG_PILLAR)) {
        sh = SHAPE_DIAMOND;
      } else if ((proofMap && proofMap.has(p)) || (siliconMap && siliconMap.has(p))) {
        sh = SHAPE_HEX;
      } else if ((gFlags & FLAG_SORRY) || (rFlags & FLAG_PERM_GAP)) {
        sh = SHAPE_TRI;
      } else if ((gFlags & FLAG_AXIOM) || (rFlags & (FLAG_ND | FLAG_UNSAFE))) {
        sh = SHAPE_SQUARE;
      } else if (gFlags & FLAG_VENDOR) {
        sh = SHAPE_RING;
      }
      nodeShapes[i] = sh;
      shapeCounts[sh]++;
    }
  }
  rebuildSiliconAndShapes(siliconMap);

  // Sector metadata for RADIAL outer arc labels
  const areaNames = new Map((meta?.areas || []).map((a) => [a.id, a.name]));
  const areaSectorLabels = [];
  {
    const buckets = Array.from({ length: Math.max(areaCount, meta?.areas?.length || 0) }, () => []);
    for (let i = 0; i < nodeCount; i++) {
      const a = areaIds[i];
      if (buckets[a]) buckets[a].push(i);
    }
    for (let a = 0; a < buckets.length; a++) {
      const mems = buckets[a];
      if (mems.length < 8) continue;
      let sx = 0;
      let sy = 0;
      let maxR = 0.5;
      for (const id of mems) {
        const x = radialXY[id * 2];
        const y = radialXY[id * 2 + 1];
        const r = Math.hypot(x, y) || 1;
        sx += x / r;
        sy += y / r;
        if (r > maxR) maxR = r;
      }
      const ang = Math.atan2(sy, sx);
      areaSectorLabels.push({
        aid: a,
        name: (areaNames.get(a) || `Area ${a}`).replace('vendor/', '').toUpperCase(),
        count: mems.length,
        ang,
        r: Math.min(1.06, maxR + 0.11),
      });
    }
  }

  const layouts = [radialXY, layersXY, debtXY];
  const curPos = graphWasm
    ? new Float32Array(graphWasm.memory.buffer, graphWasm.cur_pos_ptr(), nodeCount * 2)
    : new Float32Array(radialXY);
  let targetPos = radialXY;

  // Per-node live/selection/heat state: [coneTag, livePulse, flagsBits(focus|match|pillar), heatTrail]
  const stateF32 = new Float32Array(nodeCount * 4);
  const searchMatchMask = new Uint8Array(nodeCount);
  const nodeHeat = new Float32Array(nodeCount);
  const colabModStats = new Map(); // modPath -> BuildModule
  const tracesByModId = new Map(); // modId -> recent events[]
  const freshTraceAt = new Map(); // seq -> performance.now()
  const FRESH_TRACE_MS = 2600;

function fmtLocalClock(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function isNoiseTraceEvent(ev) {
  if (!ev || ev.kind !== 'lean') return false;
  const raw = String(ev.text || '');
  const low = raw.trimStart().toLowerCase();
  if (!low) return true;
  if (
    low.startsWith('error:') ||
    low.startsWith('✖') ||
    low.includes(': error:') ||
    low.includes("declaration uses 'sorry'") ||
    low.includes('declaration uses `sorry`') ||
    low.includes('depends on axioms:') ||
    low.includes('does not depend on any axioms') ||
    low.includes('uncached pass') ||
    low.includes('uncached audit') ||
    low.includes('] built ') ||
    low.startsWith('built ') ||
    low.includes('manifest_updated')
  ) {
    return false;
  }
  return (
    low.startsWith('warning:') ||
    low.startsWith('note:') ||
    low.startsWith('hint:') ||
    low.startsWith('[apply]') ||
    low.startsWith('```') ||
    low.includes('] ran ') ||
    low.includes('] replayed ') ||
    low.includes('] building ') ||
    low.includes('this linter can be disabled') ||
    low.includes('has been deprecated') ||
    low.includes('designed for use with the module system') ||
    low.includes('try this:') ||
    (low.startsWith('info:') && low.includes(': `')) ||
    raw.startsWith('  ')
  );
}

  // Orthogonal geometric shape dimension (6 shapes) computed in rebuildSiliconAndShapes() above
  let activeShapeFilter = -1; // -1 = all, 0..5 = isolate shape

  function refreshFlagBits() {
    const useShapeIso = activeShapeFilter >= 0 && !searchInput?.value?.trim();
    for (let i = 0; i < nodeCount; i++) {
      let bits = (nodeShapes[i] & 7) << 3;
      if (i === selectedId) bits |= 1;
      const isMatch = useShapeIso
        ? nodeShapes[i] === activeShapeFilter
        : Boolean(searchMatchMask[i]) && (activeShapeFilter < 0 || nodeShapes[i] === activeShapeFilter);
      if (isMatch) bits |= 2;
      if (pillarIds.has(i)) bits |= 4;
      if (siliconDirectIds.has(i)) bits |= 64;
      else if (siliconConeIds.has(i)) bits |= 128;
      stateF32[i * 4 + 2] = bits;
    }
    stateDirty = true;
  }

  // Dynamic GPU/CPU Particle Pool (768 particles)
  // Particle layout (16B): u32 edge_idx, f32 t, f32 speed, f32 kind
  const particleBufRaw = new ArrayBuffer(PARTICLE_COUNT * 16);
  const particleU32 = new Uint32Array(particleBufRaw);
  const particleF32 = new Float32Array(particleBufRaw);
  let particlesDirty = true;

  // Pre-collect pillar-connected edges for subtle ambient standby proof-flow
  const pillarEdges = [];
  for (let i = 0; i < edgeCount; i++) {
    const s = edgesU32[i * 2];
    const d = edgesU32[i * 2 + 1];
    if (pillarIds.has(s) || pillarIds.has(d)) pillarEdges.push(i);
  }
  const fallbackAmbientEdges = pillarEdges.length ? pillarEdges : Array.from({ length: Math.min(240, edgeCount) }, (_, i) => i);

  function rebuildParticles() {
    let pIdx = 0;
    if (selectedId >= 0) {
      const upEdges = [];
      const dnEdges = [];
      for (let i = 0; i < edgeCount; i++) {
        const s = edgesU32[i * 2];
        const d = edgesU32[i * 2 + 1];
        const sc = stateF32[s * 4];
        const dc = stateF32[d * 4];
        if (sc === 1 && dc === 1) upEdges.push(i);
        else if (sc === 2 && (dc === 2 || dc === 1)) dnEdges.push(i);
      }
      const total = upEdges.length + dnEdges.length;
      if (total > 0) {
        const upQuota = Math.min(PARTICLE_COUNT, Math.round((PARTICLE_COUNT * upEdges.length) / total));
        for (let k = 0; k < upQuota && upEdges.length; k++) {
          const eIdx = upEdges[k % upEdges.length];
          particleU32[pIdx * 4] = eIdx;
          particleF32[pIdx * 4 + 1] = (k * 0.6180339) % 1;
          particleF32[pIdx * 4 + 2] = 0.28 + ((k * 17) % 11) * 0.025;
          particleF32[pIdx * 4 + 3] = 0; // cyan upstream
          pIdx++;
        }
        for (let k = 0; pIdx < PARTICLE_COUNT && dnEdges.length; k++) {
          const eIdx = dnEdges[k % dnEdges.length];
          particleU32[pIdx * 4] = eIdx;
          particleF32[pIdx * 4 + 1] = (k * 0.381966) % 1;
          particleF32[pIdx * 4 + 2] = 0.28 + ((k * 13) % 11) * 0.025;
          particleF32[pIdx * 4 + 3] = 1; // emerald downstream
          pIdx++;
        }
      }
    } else if (lensMode === LENS_SILICON) {
      // Flow luminous cyan/emerald particles up the PhysProof -> PhysProof-SoC RTL proof cone
      const pool = siliconEdges.length ? siliconEdges : fallbackAmbientEdges;
      const n = Math.min(420, PARTICLE_COUNT);
      for (let k = 0; k < n; k++) {
        const eIdx = pool[k % pool.length];
        const s = edgesU32[eIdx * 2];
        const d = edgesU32[eIdx * 2 + 1];
        particleU32[pIdx * 4] = eIdx;
        particleF32[pIdx * 4 + 1] = (k * 0.6180339) % 1;
        particleF32[pIdx * 4 + 2] = 0.24 + ((k * 13) % 9) * 0.022;
        particleF32[pIdx * 4 + 3] = siliconDirectIds.has(s) || siliconDirectIds.has(d) ? 0 : 1; // cyan direct / emerald cone
        pIdx++;
      }
    } else if (lensMode === LENS_BLAST) {
      // Flow particles outward from top sorry/axiom culprits along contagion edges
      const debtEdges = [];
      for (let i = 0; i < edgeCount; i++) {
        const d = edgesU32[i * 2 + 1];
        if (debtHop[d] === 0 || debtHop[d] === 1) debtEdges.push(i);
      }
      const pool = debtEdges.length ? debtEdges : fallbackAmbientEdges;
      const n = Math.min(360, PARTICLE_COUNT);
      for (let k = 0; k < n; k++) {
        particleU32[pIdx * 4] = pool[k % pool.length];
        particleF32[pIdx * 4 + 1] = (k * 0.6180339) % 1;
        particleF32[pIdx * 4 + 2] = 0.22 + ((k * 7) % 9) * 0.02;
        particleF32[pIdx * 4 + 3] = 3; // amber contagion
        pIdx++;
      }
    } else {
      // Ambient gentle proof flow along PP-XXXX pillar cones
      const n = Math.min(260, PARTICLE_COUNT);
      for (let k = 0; k < n; k++) {
        particleU32[pIdx * 4] = fallbackAmbientEdges[k % fallbackAmbientEdges.length];
        particleF32[pIdx * 4 + 1] = (k * 0.6180339) % 1;
        particleF32[pIdx * 4 + 2] = 0.14 + ((k * 11) % 7) * 0.018;
        particleF32[pIdx * 4 + 3] = k % 3 === 0 ? 2 : 1; // pillar violet / emerald
        pIdx++;
      }
    }
    while (pIdx < PARTICLE_COUNT) {
      particleU32[pIdx * 4] = 0;
      particleF32[pIdx * 4 + 1] = 0;
      particleF32[pIdx * 4 + 2] = 0; // inactive
      particleF32[pIdx * 4 + 3] = 0;
      pIdx++;
    }
    particlesDirty = true;
  }

  // Live arcs, active comets, topological shockwave ripples, expanding burst rings & replay timeline
  const traceArcs = []; // [{ srcId, dstId, ts, pulseKind }]
  const burstRings = []; // [{ nodeId, ts, pulseKind, maxR }]
  const rippleQueue = []; // [{ nodeId, fireAt, strength, pulseKind }]
  const traceTimeline = []; // Chronological events resolved to a module node
  const seenSeqs = new Set();

  let layoutMode = LAYOUT_RADIAL;
  let lensMode = LENS_STATUS;
  let panX = 0;
  let panY = 0.04;
  let zoom = 0.82;
  let camTarget = null; // { panX, panY, zoom } for smooth spring fly-to / follow-cam
  let relaxEnabled = false;
  let followEnabled = false;
  let selectedId = -1;
  let hoveredId = -1;
  let activeCalloutEvent = null;
  let calloutDismissed = false;
  let searchMatches = [];
  let hasSearch = false;
  let stateDirty = true;
  let epistDirty = true;
  let homeDirty = true;
  let running = true;
  let backendName = 'Canvas 2D';
  let subgroupsEnabled = false;

  function defaultCameraForLayout(idx) {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || window.innerWidth || 1000);
    const cssH = Math.max(1, rect.height || window.innerHeight || 700);
    const aspect = Math.max(0.35, cssW / cssH);
    const panYBias = 0.04; // Clearance above bottom replay scrubber
    if (idx === LAYOUT_LAYERS) {
      const fitX = aspect / 1.38;
      const fitY = 0.84;
      return { panX: -0.02, panY: panYBias, zoom: Math.max(0.36, Math.min(fitX, fitY)) };
    }
    const fitX = aspect / 1.18;
    const fitY = idx === LAYOUT_DEBT ? 0.79 : 0.81;
    return { panX: 0, panY: panYBias, zoom: Math.max(0.42, Math.min(fitX, fitY)) };
  }

  // Replay scrubber state
  let isPlaying = false;
  const SPEEDS = [1, 2, 4, 8];
  let speedIdx = 1; // default 2x
  let replayCursor = -1;
  let lastReplayStepTs = 0;
  let liveStreamActive = false;

  // Smart module path resolver (handles exact, suffix, or .lean paths)
  function resolveModuleId(modPath) {
    if (!modPath) return -1;
    const direct = pathToId.get(modPath);
    if (direct != null) return direct;
    const cleaned = modPath.replace(/\.lean$/i, '').replace(/[\\/]/g, '.');
    const cHit = pathToId.get(cleaned);
    if (cHit != null) return cHit;
    for (let i = 0; i < rows.length && i < nodeCount; i++) {
      if (rows[i].path.endsWith(`.${cleaned}`)) return i;
    }
    return -1;
  }

  function computeCone(centerId) {
    if (graphWasm) {
      const packed = graphWasm.compute_cone(centerId);
      const tags = new Uint8Array(graphWasm.memory.buffer, graphWasm.cone_tag_ptr(), nodeCount);
      for (let i = 0; i < nodeCount; i++) stateF32[i * 4] = tags[i];
      refreshFlagBits();
      rebuildParticles();
      return { up: (packed >>> 16) & 0xffff, down: packed & 0xffff };
    }
    for (let i = 0; i < nodeCount; i++) stateF32[i * 4] = 0;
    if (centerId < 0 || centerId >= nodeCount) {
      refreshFlagBits();
      rebuildParticles();
      return { up: 0, down: 0 };
    }
    stateF32[centerId * 4] = 1.0;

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
    refreshFlagBits();
    rebuildParticles();
    return { up: seenUp.size - 1, down: seenDn.size - 1 };
  }

  function triggerTopologicalRipple(centerId, pulseKind, now) {
    const visited = new Uint8Array(nodeCount);
    visited[centerId] = 1;
    let frontier = [centerId];
    for (let hop = 1; hop <= 3 && frontier.length; hop++) {
      const next = [];
      for (const u of frontier) {
        for (const v of inAdj[u]) {
          if (!visited[v]) { visited[v] = 1; next.push(v); }
        }
        for (const v of outAdj[u]) {
          if (!visited[v]) { visited[v] = 1; next.push(v); }
        }
      }
      const fireAt = now + hop * 115;
      const strength = Math.max(0.32, 0.9 - hop * 0.22);
      for (const v of next.slice(0, 96)) {
        rippleQueue.push({ nodeId: v, fireAt, strength, pulseKind });
      }
      frontier = next;
    }
  }

  function showCallout(ev, nodeId) {
    activeCalloutEvent = { ev, nodeId };
    if (!calloutEl || calloutDismissed) return;
    if (selectedId >= 0 && window.matchMedia('(max-width: 767px)').matches) {
      calloutEl.hidden = true;
      return;
    }
    calloutEl.hidden = false;
    calloutEl.className = `graph-callout ${kindClassName(ev)}`;
    if (callTagEl) callTagEl.textContent = (ev.kind || 'status').toUpperCase();
    const clock = ev.ts ? fmtLocalClock(ev.ts) : '';
    const bits = [ev.seq ? `#${ev.seq}` : '', clock, ev.model || ''].filter(Boolean);
    if (callMetaEl) callMetaEl.textContent = bits.join(' · ');
    if (callModEl) callModEl.textContent = ev.module || rows[nodeId]?.path || '';
    if (callTxtEl) callTxtEl.textContent = (ev.text || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  }

  function flyToNode(id, targetZoom = 2.6, select = false) {
    if (id < 0 || id >= nodeCount) return;
    const wx = curPos[id * 2];
    const wy = curPos[id * 2 + 1];
    const isMobile = window.matchMedia('(max-width: 767px)').matches;
    const finalZoom = Math.max(zoom, targetZoom);
    // On mobile, shift selected node into the upper visible half above the <=44% bottom sheet
    const yShift = isMobile && select ? 0.44 / finalZoom : 0;
    camTarget = { panX: -wx, panY: -wy + yShift, zoom: finalZoom };
    if (select) {
      selectedId = id;
      const stats = computeCone(id);
      updateInspector(id, stats);
    }
  }

  let lastTraceNode = -1;
  function animateEventOnGraph(ev, { followCamera = false, paintCallout = true } = {}) {
    const id = resolveModuleId(ev?.module);
    if (id < 0) return -1;
    const now = performance.now();
    const pk = pulseKindForEvent(ev);

    stateF32[id * 4 + 1] = 1.0;
    nodeHeat[id] = Math.min(1.0, Math.max(nodeHeat[id], 0.35) + 0.35);
    stateF32[id * 4 + 3] = nodeHeat[id];
    epistF32[id * 4 + 3] = pk;
    stateDirty = true;
    epistDirty = true;

    if (lastTraceNode >= 0 && lastTraceNode !== id) {
      traceArcs.push({ srcId: lastTraceNode, dstId: id, ts: now, pulseKind: pk });
      if (traceArcs.length > 64) traceArcs.shift();
    }
    lastTraceNode = id;

    // Expanding concentric burst shockwave ring (surges outward then fades cleanly)
    burstRings.push({ nodeId: id, ts: now, pulseKind: pk, maxR: pk === 2 ? 36 : 26 });
    if (burstRings.length > 48) burstRings.shift();

    // Animated topological shockwave ripple: 3-hop wave on LEAN compile, subtle 1-hop surge on tool/thinking
    if (pk === 2) {
      triggerTopologicalRipple(id, pk, now);
    } else {
      const nbrs = [...inAdj[id].slice(0, 12), ...outAdj[id].slice(0, 12)];
      for (const v of nbrs) {
        rippleQueue.push({ nodeId: v, fireAt: now + 90, strength: 0.42, pulseKind: pk });
      }
    }
    if (paintCallout) {
      calloutDismissed = false;
      showCallout(ev, id);
    }
    if (followCamera) {
      camTarget = { panX: -curPos[id * 2], panY: -curPos[id * 2 + 1], zoom: Math.max(zoom, 1.9) };
    }
    return id;
  }

  function syncScrubberUi() {
    if (!scrubRangeEl || !scrubInfoEl) return;
    const n = traceTimeline.length;
    scrubRangeEl.max = String(Math.max(0, n - 1));
    scrubRangeEl.value = String(Math.max(0, Math.min(replayCursor, Math.max(0, n - 1))));
    if (n === 0) {
      scrubInfoEl.textContent = liveStreamActive ? 'LIVE · awaiting module trace…' : 'STANDBY · no module trace yet';
    } else {
      const idx = Math.max(0, Math.min(replayCursor, n - 1));
      const ev = traceTimeline[idx];
      const tag = (ev.kind || 'status').toUpperCase();
      scrubInfoEl.textContent = `${idx + 1}/${n} · #${ev.seq || 0} ${tag} · ${shortModName(ev.module)}`;
    }
    if (scrubPlayBtn) {
      scrubPlayBtn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
      scrubPlayBtn.textContent = isPlaying ? '❚❚ PAUSE' : '▶ PLAY';
    }
    if (scrubSpeedBtn) {
      scrubSpeedBtn.textContent = `${SPEEDS[speedIdx]}×`;
    }
    if (scrubLiveBtn) {
      const atHead = n === 0 || replayCursor >= n - 1;
      scrubLiveBtn.classList.toggle('active', atHead && !isPlaying);
    }
  }

  function updateInspector(id, coneStats) {
    if (!inspectorEl) return;
    const isMobile = window.matchMedia('(max-width: 767px)').matches;
    if (id < 0 || id >= rows.length) {
      inspectorEl.classList.remove('is-open');
      inspectorEl.replaceChildren();
      const p = document.createElement('div');
      p.className = 'g-hint';
      p.textContent = 'Tap or click any module node to inspect transitive blast radius, PP-XXXX tags & live traces. Drag to pan · scroll/pinch to zoom.';
      inspectorEl.appendChild(p);
      if (isMobile && activeCalloutEvent && !calloutDismissed && calloutEl) {
        showCallout(activeCalloutEvent.ev, activeCalloutEvent.nodeId);
      }
      return;
    }

    inspectorEl.classList.add('is-open');
    if (isMobile && calloutEl) calloutEl.hidden = true;

    const r = rows[id];
    const frag = document.createDocumentFragment();

    const hdrRow = document.createElement('div');
    hdrRow.className = 'g-mod-hdr';
    const title = document.createElement('div');
    title.className = 'g-mod-title';
    title.textContent = r.path.replace(/\./g, '.\u200b');
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'gcall-x';
    closeBtn.setAttribute('aria-label', 'Close module dossier');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => {
      selectedId = -1;
      computeCone(-1);
      updateInspector(-1, null);
    });
    hdrRow.append(title, closeBtn);

    const sub = document.createElement('div');
    sub.className = 'g-mod-desc';
    sub.textContent = r.desc || 'Lean 4 module';

    const metaRow = document.createElement('div');
    metaRow.className = 'g-mod-meta';
    metaRow.textContent =
      `${r.status} · L${layerDepth[id]}/${maxLayer} · ${r.locStr} LOC · ${r.declsStr} decls · in/out ${r.impStr}` +
      (coneStats ? ` · cone ↑${coneStats.up} / ↓${coneStats.down}` : '');

    // Transitive epistemic blast badge row
    const blastRow = document.createElement('div');
    blastRow.className = 'g-mod-blast';
    const bPill = document.createElement('span');
    if ((nodeFlags[id] & FLAG_SORRY) !== 0) {
      bPill.className = 'badge c-sorry';
      bPill.textContent = `ROOT SORRY · BLAST RADIUS ↓${blastSize[id]} MODULES`;
    } else if ((nodeFlags[id] & FLAG_AXIOM) !== 0) {
      bPill.className = 'badge c-ax';
      bPill.textContent = `ROOT AXIOM · BLAST RADIUS ↓${blastSize[id]} MODULES`;
    } else if (transSorry[id] || transAxiom[id]) {
      const reasons = [transSorry[id] ? 'sorry' : '', transAxiom[id] ? 'custom axiom' : ''].filter(Boolean).join(' + ');
      bPill.className = transSorry[id] ? 'badge c-sorry' : 'badge c-ax';
      bPill.textContent = `TRANSITIVELY TAINTED (${reasons} · ${debtHop[id]} hop${debtHop[id] === 1 ? '' : 's'} upstream)`;
    } else if ((nodeFlags[id] & FLAG_VENDOR) !== 0) {
      bPill.className = 'badge';
      bPill.textContent = 'VENDORED TRANSITIVE CLOSURE';
    } else {
      bPill.className = 'badge c-pure';
      bPill.textContent = '✓ 100% TRANSITIVE KERNEL PURE';
    }
    blastRow.appendChild(bPill);
    const silInfo = siliconMap?.get(r.path);
    if (silInfo) {
      const sPill = document.createElement('span');
      sPill.className = 'badge badge-live';
      sPill.textContent = `SILICON · ${silInfo.label.toUpperCase()}`;
      blastRow.appendChild(sPill);
    }

    frag.append(hdrRow, sub, metaRow, blastRow);

    // PP-XXXX Pillar Tags & Literature Citations
    const modTags = tagsByModId.get(id);
    if (modTags && modTags.length) {
      const tagBox = document.createElement('div');
      tagBox.className = 'g-mod-tags';
      for (const t of modTags) {
        const item = document.createElement('div');
        item.className = 'g-tag-item';
        const top = document.createElement('div');
        top.className = 'g-tag-top';
        const idBadge = document.createElement('span');
        idBadge.className = 'g-tag-id';
        idBadge.textContent = t.id;
        const lbl = document.createElement('span');
        lbl.className = 'g-tag-lbl';
        lbl.textContent = `${t.label} (${t.tier})`;
        top.append(idBadge, lbl);
        if (t.scope?.grade) {
          const sb = document.createElement('span');
          sb.className = `badge ${t.scope.grade === 'whole' || t.scope.grade === 'more_general' ? 'c-pure' : t.scope.grade === 'clauses' || t.scope.grade === 'special_case' ? 'c-pillar' : 'c-sorry'}`;
          sb.textContent = t.scope.grade;
          sb.title = t.scope.detail || '';
          top.appendChild(sb);
        }
        item.appendChild(top);
        if (t.refs && t.refs.length) {
          const refWrap = document.createElement('div');
          refWrap.className = 'g-tag-refs';
          for (const rf of t.refs) {
            if (rf.url) {
              const a = document.createElement('a');
              a.className = 'g-ref-chip';
              a.href = rf.url;
              a.target = '_blank';
              a.rel = 'noopener';
              if (rf.citation) a.title = rf.citation;
              a.textContent = `${rf.kind}:${rf.id}${rf.note ? ' · ' + rf.note : ''} ↗`;
              refWrap.appendChild(a);
            } else {
              const sp = document.createElement('span');
              sp.className = 'g-ref-chip';
              if (rf.citation) sp.title = rf.citation;
              sp.textContent = `${rf.kind} ${rf.id}${rf.note ? ' · ' + rf.note : ''}`;
              refWrap.appendChild(sp);
            }
          }
          item.appendChild(refWrap);
        }
        tagBox.appendChild(item);
      }
      frag.appendChild(tagBox);
    }

    // Latest Colab profiler metrics for this module
    const cb = colabModStats.get(r.path);
    if (cb) {
      const cBox = document.createElement('div');
      cBox.className = 'g-mod-colab';
      const axTxt = Array.isArray(cb.axioms) && cb.axioms.length ? cb.axioms.join(', ') : 'standard';
      cBox.textContent = `COLAB PROFILER: ${(cb.elapsed_ms / 1000).toFixed(2)}s wall · elab ${Math.round(cb.elab_ms || 0)}ms · kernel ${Math.round(cb.kernel_ms || 0)}ms · ${(cb.heartbeats || 0).toLocaleString()} hb · axioms [${axTxt}]`;
      frag.appendChild(cBox);
    }

    // Recent live trace events on this module
    const recent = tracesByModId.get(id);
    if (recent && recent.length) {
      const trBox = document.createElement('div');
      trBox.className = 'g-mod-traces';
      for (const ev of recent.slice(-3).reverse()) {
        const row = document.createElement('div');
        row.className = `g-trace-mini ${kindClassName(ev)}`;
        if (ev.seq > 0) {
          const bornAt = freshTraceAt.get(ev.seq);
          if (bornAt !== undefined) {
            const age = performance.now() - bornAt;
            if (age < FRESH_TRACE_MS) {
              row.classList.add('ev-fresh');
              row.style.setProperty('--fresh-delay', `-${Math.max(0, Math.round(age))}ms`);
            } else {
              freshTraceAt.delete(ev.seq);
            }
          }
        }
        const st = document.createElement('strong');
        st.textContent = `${(ev.kind || 'status').toUpperCase()} #${ev.seq || 0} `;
        const txt = document.createTextNode((ev.text || '').replace(/\s+/g, ' ').slice(0, 120));
        row.append(st, txt);
        row.title = 'Click to pulse this trace event';
        row.addEventListener('click', () => animateEventOnGraph(ev, { followCamera: false, paintCallout: true }));
        trBox.appendChild(row);
      }
      frag.appendChild(trBox);
    }

    // Action Buttons
    const actions = document.createElement('div');
    actions.className = 'g-mod-actions';
    const gh = document.createElement('a');
    gh.className = 'btn';
    gh.href = r.url;
    gh.target = '_blank';
    gh.rel = 'noopener';
    gh.textContent = 'SOURCE ↗';
    actions.appendChild(gh);

    const proof = proofMap?.get(r.path);
    if (proof && onVerifyModule) {
      const vb = document.createElement('button');
      vb.type = 'button';
      vb.className = 'btn btn-verify';
      vb.textContent = `VERIFY KERNEL (${proof.key})`;
      vb.addEventListener('click', () => onVerifyModule(proof));
      actions.appendChild(vb);
    }
    if (silInfo && onOpenSilicon) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'btn btn-verify';
      sb.textContent = `SILICON (${silInfo.label})`;
      sb.addEventListener('click', () => onOpenSilicon(silInfo.block));
      actions.appendChild(sb);
    }
    if (onOpenInIndex) {
      const ib = document.createElement('button');
      ib.type = 'button';
      ib.className = 'btn';
      ib.textContent = 'INDEX';
      ib.addEventListener('click', () => onOpenInIndex(r.path));
      actions.appendChild(ib);
    }
    if (onOpenLiveFeed) {
      const lb = document.createElement('button');
      lb.type = 'button';
      lb.className = 'btn btn-live';
      lb.textContent = 'LIVE FEED';
      lb.addEventListener('click', () => onOpenLiveFeed());
      actions.appendChild(lb);
    }
    if (selectedId >= 0) {
      const clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'btn';
      clr.textContent = 'CLEAR';
      clr.addEventListener('click', () => {
        selectedId = -1;
        computeCone(-1);
        updateInspector(-1, null);
      });
      actions.appendChild(clr);
    }

    frag.appendChild(actions);
    inspectorEl.replaceChildren(frag);
  }

  // Cached viewport + callout dimensions updated via ResizeObserver (ZERO getBoundingClientRect/offsetWidth in 240Hz rAF!)
  let cachedDims = { w: 1, h: 1, dpr: 1, cssW: 1, cssH: 1 };
  let cachedCalloutW = 300;
  let cachedCalloutH = 68;
  let paused = false;
  let rafId = 0;
  let lastOverlayTs = 0;
  let lastCamKey = '';
  let layoutMoving = true;

  // Pre-allocated WebGPU uniform scratch buffers (ZERO per-frame ArrayBuffer allocations!)
  const cParamsBuf = new ArrayBuffer(16);
  const cParamsU32 = new Uint32Array(cParamsBuf, 0, 1);
  const cParamsF32 = new Float32Array(cParamsBuf, 4, 3);
  const pParamsBuf = new ArrayBuffer(16);
  const pParamsU32 = new Uint32Array(pParamsBuf, 0, 1);
  const pParamsF32 = new Float32Array(pParamsBuf, 4, 3);
  const vParamsF32 = new Float32Array(12);

  function resizeCanvases() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      overlayCanvas.width = w;
      overlayCanvas.height = h;
      lastOverlayTs = 0;
    }
    cachedDims = { w, h, dpr, cssW, cssH };
    return cachedDims;
  }

  let canvasRO = null;
  let calloutRO = null;
  if (typeof ResizeObserver !== 'undefined') {
    canvasRO = new ResizeObserver(() => {
      if (!paused) resizeCanvases();
    });
    canvasRO.observe(canvas);
    if (calloutEl) {
      calloutRO = new ResizeObserver((entries) => {
        const cr = entries[0]?.contentRect;
        if (cr && cr.width > 0) {
          cachedCalloutW = cr.width;
          cachedCalloutH = cr.height || 68;
        }
      });
      calloutRO.observe(calloutEl);
    }
  }
  const onWinResize = () => {
    if (!paused) resizeCanvases();
  };
  window.addEventListener('resize', onWinResize, { passive: true });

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
    const hitR = (0.030 * radiusScale) / Math.max(0.35, zoom);
    if (graphWasm) {
      return graphWasm.pick_node(wx, wy, hitR);
    }
    const thresh = hitR * hitR;
    let best = -1;
    let bestD2 = thresh;
    for (let i = 0; i < nodeCount; i++) {
      const dx = curPos[i * 2] - wx;
      const dy = curPos[i * 2 + 1] - wy;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  function disableFollowOnUserInput() {
    camTarget = null;
    if (followEnabled) setFollow(false);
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
      disableFollowOnUserInput();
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
      if (Math.abs(dx) + Math.abs(dy) > slop) {
        moved = true;
        disableFollowOnUserInput();
      }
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
      disableFollowOnUserInput();
      const hit = pickNode(e.clientX, e.clientY, e.pointerType === 'touch' ? 1.75 : 1);
      selectedId = hit;
      const stats = computeCone(selectedId);
      updateInspector(selectedId, selectedId >= 0 ? stats : null);
      if (selectedId >= 0 && window.matchMedia('(max-width: 767px)').matches) {
        const rect = canvas.getBoundingClientRect();
        if (e.clientY - rect.top > rect.height * 0.50) {
          camTarget = {
            panX: -curPos[selectedId * 2],
            panY: -curPos[selectedId * 2 + 1] + 0.44 / zoom,
            zoom,
          };
        }
      }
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
      disableFollowOnUserInput();
      const factor = e.deltaY > 0 ? 0.88 : 1.14;
      zoom = Math.max(0.4, Math.min(18, zoom * factor));
    },
    { passive: false }
  );

  // Wire Graph Cockpit Controls
  function setLayout(name) {
    const idx = name === 'layers' ? LAYOUT_LAYERS : name === 'debt' ? LAYOUT_DEBT : LAYOUT_RADIAL;
    layoutMode = idx;
    targetPos = layouts[idx];
    homeDirty = true;
    if (layoutGroupEl) {
      for (const b of layoutGroupEl.querySelectorAll('.fbtn')) {
        b.classList.toggle('active', b.dataset.layout === name);
      }
    }
    if (!followEnabled) {
      camTarget = defaultCameraForLayout(idx);
    }
  }

  function renderShapeLegend() {
    if (!hudShapesEl) return;
    const frag = document.createDocumentFragment();
    for (const sm of SHAPE_META) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ghud-shape-btn' + (activeShapeFilter === sm.id ? ' active' : '');
      btn.title = `${sm.title} — click to isolate/unisolate`;
      const glyph = document.createElement('span');
      glyph.className = `ghud-shape-glyph ${sm.cls}`.trim();
      glyph.textContent = sm.sym;
      const lbl = document.createElement('span');
      lbl.className = 'ghud-shape-lbl';
      lbl.textContent = sm.label;
      const cnt = document.createElement('span');
      cnt.className = 'ghud-shape-cnt';
      cnt.textContent = String(shapeCounts[sm.id]);
      btn.append(glyph, lbl, cnt);
      btn.addEventListener('click', () => {
        activeShapeFilter = activeShapeFilter === sm.id ? -1 : sm.id;
        hasSearch = Boolean(searchInput?.value?.trim()) || activeShapeFilter >= 0;
        refreshFlagBits();
        renderShapeLegend();
      });
      frag.appendChild(btn);
    }
    hudShapesEl.replaceChildren(frag);
  }

  function setLens(name) {
    lensMode =
      name === 'blast' ? LENS_BLAST
        : name === 'heat' ? LENS_HEAT
          : name === 'silicon' ? LENS_SILICON
            : LENS_STATUS;
    if (lensGroupEl) {
      for (const b of lensGroupEl.querySelectorAll('.fbtn')) {
        b.classList.toggle('active', b.dataset.lens === name);
      }
    }
    if (hudColorHdrEl) {
      hudColorHdrEl.textContent =
        lensMode === LENS_BLAST
          ? 'COLOR · BLAST LENS (TRANSITIVE TAINT)'
          : lensMode === LENS_HEAT
            ? 'COLOR · HEAT LENS (LIVE & COLAB)'
            : lensMode === LENS_SILICON
              ? 'COLOR · SILICON LENS (PHYSPROOF-SOC RTL)'
              : 'COLOR · STATUS LENS (LOCAL EPISTEMIC)';
    }
    if (hudLegendEl) {
      const items =
        lensMode === LENS_BLAST
          ? [
              ['c-pure', '●', '100% pure', 'zero upstream debt'],
              ['c-sorry', '●', 'sorry blast', 'root / tainted'],
              ['c-ax', '●', 'axiom blast', 'custom ax cone'],
              ['', '●', 'vendored', 'external closure'],
            ]
          : lensMode === LENS_HEAT
            ? [
                ['c-live', '●', 'live trace', 'active stream'],
                ['c-sorry', '●', 'hot / Colab', 'heavy compile'],
                ['c-pure', '●', 'warm recent', 'edited ≤7d'],
                ['', '●', 'cool / idle', 'unchanged'],
              ]
            : lensMode === LENS_SILICON
              ? [
                  ['c-live', '⬡', 'RTL direct', `${siliconDirectIds.size} SoC tiles`],
                  ['c-pure', '●', 'proof cone', `${siliconConeIds.size} upstream`],
                  ['c-pillar', '◆', 'PP-XXXX', 'pillar milestone'],
                  ['', '●', 'context', 'outside SoC cone'],
                ]
              : [
                  ['c-pure', '●', 'pure', '0 local sorry/ax'],
                  ['c-sorry', '●', 'sorry', 'open proof'],
                  ['c-ax', '●', 'axiom', 'custom axiom'],
                  ['c-live', '⬡', 'silicon RTL', `${siliconDirectIds.size} SoC modules`],
                ];
      const frag = document.createDocumentFragment();
      for (const [cls, sym, txt, sub] of items) {
        const sp = document.createElement('span');
        sp.className = 'ghud-leg-item';
        sp.title = `${txt}: ${sub}`;
        const dot = document.createElement('span');
        dot.className = cls;
        dot.textContent = sym;
        const main = document.createElement('span');
        main.textContent = txt;
        const note = document.createElement('span');
        note.className = 'ghud-leg-sub';
        note.textContent = sub;
        sp.append(dot, main, note);
        frag.appendChild(sp);
      }
      hudLegendEl.replaceChildren(frag);
    }
    renderShapeLegend();
    rebuildParticles();
  }

  if (hudLegendToggleBtn && hudLegendWrapEl) {
    hudLegendToggleBtn.addEventListener('click', () => {
      const nextHidden = !hudLegendWrapEl.hidden;
      hudLegendWrapEl.hidden = nextHidden;
      hudLegendToggleBtn.setAttribute('aria-expanded', nextHidden ? 'false' : 'true');
      hudLegendToggleBtn.textContent = nextHidden ? 'KEY ▾' : 'KEY ▴';
    });
  }

  function setFollow(enabled) {
    followEnabled = Boolean(enabled);
    if (followBtn) followBtn.setAttribute('aria-pressed', followEnabled ? 'true' : 'false');
    if (followEnabled && activeCalloutEvent?.nodeId >= 0) {
      flyToNode(activeCalloutEvent.nodeId, 1.9, false);
    }
  }

  function runGraphSearch(flyToFirst = false) {
    const q = (searchInput?.value || '').trim().toLowerCase();
    searchMatchMask.fill(0);
    searchMatches = [];
    hasSearch = q.length > 0 || activeShapeFilter >= 0;
    if (q.length > 0) {
      const terms = q.split(/\s+/).filter(Boolean);
      for (let i = 0; i < rows.length && i < nodeCount; i++) {
        const modTags = tagsByModId.get(i);
        const tagHay = modTags ? modTags.map((t) => `${t.id} ${t.label} ${t.group} ${t.tier}`).join(' ') : '';
        const silMeta = siliconMap?.get(rows[i].path);
        const silHay = silMeta ? `silicon soc rtl ${silMeta.block} ${silMeta.label}` : '';
        const hay = `${rows[i].path} ${rows[i].desc} ${tagHay} ${silHay}`.toLowerCase();
        if (terms.every((t) => hay.includes(t))) {
          searchMatchMask[i] = 1;
          searchMatches.push(i);
        }
      }
    }
    if (searchCntEl) searchCntEl.textContent = hasSearch ? `${searchMatches.length}` : '';
    refreshFlagBits();
    if (flyToFirst && searchMatches.length > 0) {
      flyToNode(searchMatches[0], 2.5, true);
    }
  }

  if (layoutGroupEl) {
    layoutGroupEl.addEventListener('click', (e) => {
      const b = e.target.closest('.fbtn');
      if (b?.dataset.layout) setLayout(b.dataset.layout);
    });
  }
  if (lensGroupEl) {
    lensGroupEl.addEventListener('click', (e) => {
      const b = e.target.closest('.fbtn');
      if (b?.dataset.lens) setLens(b.dataset.lens);
    });
  }
  if (moreBtn && barEl) {
    moreBtn.addEventListener('click', () => {
      const open = barEl.classList.toggle('is-expanded');
      moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  if (followBtn) {
    followBtn.addEventListener('click', () => setFollow(!followEnabled));
  }
  if (searchInput) {
    searchInput.addEventListener('input', () => runGraphSearch(false));
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runGraphSearch(true);
      } else if (e.key === 'Escape') {
        searchInput.value = '';
        runGraphSearch(false);
        searchInput.blur();
      }
    });
  }
  if (callCloseBtn && calloutEl) {
    callCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      calloutDismissed = true;
      calloutEl.hidden = true;
    });
  }
  if (calloutEl) {
    calloutEl.addEventListener('click', () => {
      if (activeCalloutEvent?.nodeId >= 0) {
        flyToNode(activeCalloutEvent.nodeId, 2.4, true);
      }
    });
  }
  if (scrubPlayBtn) {
    scrubPlayBtn.addEventListener('click', () => {
      if (!traceTimeline.length) return;
      isPlaying = !isPlaying;
      if (isPlaying && replayCursor >= traceTimeline.length - 1) {
        replayCursor = -1;
        traceArcs.length = 0;
        lastTraceNode = -1;
      }
      lastReplayStepTs = performance.now();
      syncScrubberUi();
    });
  }
  if (scrubSpeedBtn) {
    scrubSpeedBtn.addEventListener('click', () => {
      speedIdx = (speedIdx + 1) % SPEEDS.length;
      syncScrubberUi();
    });
  }
  if (scrubRangeEl) {
    scrubRangeEl.addEventListener('input', () => {
      if (!traceTimeline.length) return;
      isPlaying = false;
      const idx = Math.max(0, Math.min(traceTimeline.length - 1, parseInt(scrubRangeEl.value, 10) || 0));
      replayCursor = idx;
      // Rebuild trailing window of up to 16 arcs leading up to cursor
      traceArcs.length = 0;
      lastTraceNode = -1;
      const start = Math.max(0, idx - 16);
      for (let k = start; k <= idx; k++) {
        animateEventOnGraph(traceTimeline[k], { followCamera: k === idx && followEnabled, paintCallout: k === idx });
      }
      syncScrubberUi();
    });
  }
  if (scrubLiveBtn) {
    scrubLiveBtn.addEventListener('click', () => {
      isPlaying = false;
      if (traceTimeline.length) {
        replayCursor = traceTimeline.length - 1;
        animateEventOnGraph(traceTimeline[replayCursor], { followCamera: followEnabled, paintCallout: true });
      }
      syncScrubberUi();
    });
  }

  // Initialize WebGPU (with subgroups) or fallback to WebGL2 / 2D Canvas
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
          size: radialXY.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(homeBuf, 0, radialXY);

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

        const epistBuf = device.createBuffer({
          size: epistF32.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(epistBuf, 0, epistF32);

        const particleBuf = device.createBuffer({
          size: particleBufRaw.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(particleBuf, 0, particleBufRaw);

        const computeParamBuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        const particleParamBuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        const viewBuf = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

        const computeMod = device.createShaderModule({ code: makeComputeWgsl(subgroupsEnabled) });
        const compErr = (await computeMod.getCompilationInfo()).messages.find((m) => m.type === 'error');
        if (compErr) throw new Error(`WGSL compute error: ${compErr.message}`);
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

        const pCompMod = device.createShaderModule({ code: PARTICLE_COMPUTE_WGSL });
        const pCompErr = (await pCompMod.getCompilationInfo()).messages.find((m) => m.type === 'error');
        if (pCompErr) throw new Error(`WGSL particle compute error: ${pCompErr.message}`);
        const pCompPipe = await device.createComputePipelineAsync({
          layout: 'auto',
          compute: { module: pCompMod, entryPoint: 'main' },
        });
        const pCompBG = device.createBindGroup({
          layout: pCompPipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: particleBuf } },
            { binding: 1, resource: { buffer: particleParamBuf } },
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
            { binding: 3, resource: { buffer: epistBuf } },
            { binding: 4, resource: { buffer: viewBuf } },
          ],
        });

        const pRendMod = device.createShaderModule({ code: PARTICLE_RENDER_WGSL });
        const pRendErr = (await pRendMod.getCompilationInfo()).messages.find((m) => m.type === 'error');
        if (pRendErr) throw new Error(`WGSL particle render error: ${pRendErr.message}`);
        const pRendPipe = await device.createRenderPipelineAsync({
          layout: 'auto',
          vertex: { module: pRendMod, entryPoint: 'vs' },
          fragment: { module: pRendMod, entryPoint: 'fs', targets: [{ format, blend }] },
          primitive: { topology: 'triangle-list' },
        });
        const pRendBG = device.createBindGroup({
          layout: pRendPipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: nodeBuf } },
            { binding: 1, resource: { buffer: edgeBuf } },
            { binding: 2, resource: { buffer: particleBuf } },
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
            { binding: 2, resource: { buffer: epistBuf } },
            { binding: 3, resource: { buffer: viewBuf } },
          ],
        });

        resizeCanvases();
        const ctx = canvas.getContext('webgpu');
        ctx.configure({ device, format, alphaMode: 'opaque' });
        backendName = subgroupsEnabled ? 'WebGPU WGSL+SG' : 'WebGPU WGSL';
        gpuCtx = {
          device, ctx, homeBuf, stateBuf, epistBuf, particleBuf,
          computeParamBuf, particleParamBuf, viewBuf,
          computePipe, computeBG, pCompPipe, pCompBG,
          edgePipe, edgeBG, pRendPipe, pRendBG, nodePipe, nodeBG,
        };
      }
    } catch (err) {
      console.warn('WebGPU init skipped:', err?.message || err);
      gpuCtx = null;
    }
  }

  if (!gpuCtx) {
    backendName = 'Canvas 2D';
  }

  const o2d = overlayCanvas.getContext('2d');
  let frames = 0;
  let fpsTs = performance.now();
  let lastFrameTs = fpsTs;
  let fps = 0;

  // Pre-sorted hub/pillar label priority list for O(k) Meso semantic zoom
  const mesoLabelIds = [];
  {
    const scored = [];
    for (let i = 0; i < nodeCount && i < rows.length; i++) {
      const isPillar = pillarIds.has(i);
      const isCulprit = debtHop[i] === 0 && blastSize[i] >= 3;
      const hubScore = inAdj[i].length;
      if (isPillar || isCulprit || hubScore >= 14) {
        const prio = (isPillar ? 2000 : 0) + (isCulprit ? 800 + blastSize[i] * 5 : 0) + hubScore * 10;
        scored.push([prio, i]);
      }
    }
    scored.sort((a, b) => b[0] - a[0]);
    for (const [, id] of scored.slice(0, 140)) mesoLabelIds.push(id);
  }

  function bezierCpu(x0, y0, x1, y1, t) {
    let cx = (x0 + x1) * 0.5;
    let cy = (y0 + y1) * 0.5;
    if (layoutMode === LAYOUT_LAYERS) {
      cx = x0 * 0.35 + x1 * 0.65;
      cy = y0 * 0.82 + y1 * 0.18;
    } else {
      cx *= 0.72;
      cy *= 0.72;
    }
    const u = 1 - t;
    return [u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1];
  }

  function traceNodeShape2d(ctx2d, px, py, r, shapeId) {
    ctx2d.beginPath();
    if (shapeId === SHAPE_DIAMOND) {
      const s = r * 1.24;
      ctx2d.moveTo(px, py - s);
      ctx2d.lineTo(px + s, py);
      ctx2d.lineTo(px, py + s);
      ctx2d.lineTo(px - s, py);
      ctx2d.closePath();
    } else if (shapeId === SHAPE_HEX) {
      const s = r * 1.18;
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k;
        const hx = px + Math.cos(ang) * s;
        const hy = py + Math.sin(ang) * s;
        if (k === 0) ctx2d.moveTo(hx, hy);
        else ctx2d.lineTo(hx, hy);
      }
      ctx2d.closePath();
    } else if (shapeId === SHAPE_TRI) {
      const s = r * 1.28;
      ctx2d.moveTo(px, py - s);
      ctx2d.lineTo(px + s * 0.93, py + s * 0.68);
      ctx2d.lineTo(px - s * 0.93, py + s * 0.68);
      ctx2d.closePath();
    } else if (shapeId === SHAPE_SQUARE) {
      const s = r * 0.98;
      ctx2d.rect(px - s, py - s, s * 2, s * 2);
    } else {
      ctx2d.arc(px, py, r, 0, Math.PI * 2);
    }
  }

  function drawOverlay(w, h, dpr, cssW, cssH, dt) {
    if (!o2d) return;
    o2d.clearRect(0, 0, w, h);
    const aspect = w / Math.max(1, h);
    const toPx = (wx, wy) => [
      (((wx + panX) * zoom) / aspect * 0.5 + 0.5) * w,
      (0.5 - (wy + panY) * zoom * 0.5) * h,
    ];

    // 1. Full-parity 2D fallback renderer when WebGPU is unavailable
    if (!gpuCtx) {
      o2d.fillStyle = '#000000';
      o2d.fillRect(0, 0, w, h);
      o2d.lineWidth = Math.max(1, dpr * 0.75);
      for (let i = 0; i < edgeCount; i++) {
        const s = edgesU32[i * 2];
        const d = edgesU32[i * 2 + 1];
        const x0 = curPos[d * 2];
        const y0 = curPos[d * 2 + 1];
        const x1 = curPos[s * 2];
        const y1 = curPos[s * 2 + 1];
        const sc = stateF32[s * 4];
        const dc = stateF32[d * 4];
        let stroke = layoutMode === LAYOUT_LAYERS
          ? (Math.abs(y1 - y0) > 0.22 ? 'rgba(48, 66, 92, 0.08)' : 'rgba(48, 66, 92, 0.16)')
          : 'rgba(48, 66, 92, 0.22)';
        if (selectedId >= 0) {
          if (sc === 1 && dc === 1) stroke = 'rgba(56, 189, 248, 0.78)';
          else if (sc === 2 && (dc === 2 || dc === 1)) stroke = 'rgba(52, 211, 153, 0.78)';
          else continue;
        } else if (lensMode === LENS_BLAST) {
          const dcls = epistF32[d * 4];
          const scls = epistF32[s * 4];
          if ((dcls === 3 || dcls === 1) && (scls === 1 || scls === 3)) stroke = 'rgba(251, 191, 36, 0.34)';
          else if ((dcls === 4 || dcls === 2) && (scls === 2 || scls === 4)) stroke = 'rgba(248, 113, 113, 0.30)';
          else stroke = 'rgba(28, 74, 58, 0.14)';
        } else if (lensMode === LENS_HEAT) {
          const ht = Math.max(stateF32[s * 4 + 3], stateF32[d * 4 + 3], epistF32[s * 4 + 2], epistF32[d * 4 + 2]);
          if (ht < 0.08) stroke = 'rgba(34, 48, 68, 0.12)';
          else stroke = `rgba(56, 189, 248, ${(0.18 + ht * 0.45).toFixed(2)})`;
        } else if (lensMode === LENS_SILICON) {
          const sSi = siliconDirectIds.has(s) || siliconConeIds.has(s);
          const dSi = siliconDirectIds.has(d) || siliconConeIds.has(d);
          if (sSi && dSi) {
            stroke = siliconDirectIds.has(s) || siliconDirectIds.has(d)
              ? 'rgba(34, 211, 238, 0.72)'
              : 'rgba(52, 211, 153, 0.42)';
          } else {
            continue;
          }
        }
        const [p0x, p0y] = toPx(x0, y0);
        const [p1x, p1y] = toPx(x1, y1);
        if ((p0x < -40 && p1x < -40) || (p0x > w + 40 && p1x > w + 40) || (p0y < -40 && p1y < -40) || (p0y > h + 40 && p1y > h + 40)) continue;
        let cx = (x0 + x1) * 0.5;
        let cy = (y0 + y1) * 0.5;
        if (layoutMode === LAYOUT_LAYERS) { cx = x0 * 0.35 + x1 * 0.65; cy = y0 * 0.82 + y1 * 0.18; }
        else { cx *= 0.72; cy *= 0.72; }
        const [cpx, cpy] = toPx(cx, cy);
        o2d.strokeStyle = stroke;
        o2d.beginPath();
        o2d.moveTo(p0x, p0y);
        o2d.quadraticCurveTo(cpx, cpy, p1x, p1y);
        o2d.stroke();
      }

      // 2D fallback directional flow particles
      for (let k = 0; k < PARTICLE_COUNT; k++) {
        const sp = particleF32[k * 4 + 2];
        if (sp <= 0) continue;
        const t = (particleF32[k * 4 + 1] + sp * dt) % 1;
        particleF32[k * 4 + 1] = t;
        const eIdx = particleU32[k * 4];
        const s = edgesU32[eIdx * 2];
        const d = edgesU32[eIdx * 2 + 1];
        const [wx, wy] = bezierCpu(curPos[d * 2], curPos[d * 2 + 1], curPos[s * 2], curPos[s * 2 + 1], t);
        const [px, py] = toPx(wx, wy);
        if (px < -8 || px > w + 8 || py < -8 || py > h + 8) continue;
        const pk = particleF32[k * 4 + 3];
        const fade = 0.35 + 0.65 * Math.sin(t * Math.PI);
        o2d.fillStyle =
          pk === 0 ? `rgba(56,189,248,${(0.9 * fade).toFixed(2)})`
            : pk === 1 ? `rgba(52,211,153,${(0.9 * fade).toFixed(2)})`
              : pk === 2 ? `rgba(192,132,252,${(0.75 * fade).toFixed(2)})`
                : `rgba(251,191,36,${(0.9 * fade).toFixed(2)})`;
        o2d.beginPath();
        o2d.arc(px, py, (pk === 2 ? 2.1 : 2.7) * dpr, 0, Math.PI * 2);
        o2d.fill();
      }

      // 2D fallback nodes
      for (let i = 0; i < nodeCount; i++) {
        const [px, py] = toPx(curPos[i * 2], curPos[i * 2 + 1]);
        if (px < -16 || px > w + 16 || py < -16 || py > h + 16) continue;
        const flags = nodeFlags[i];
        const cone = stateF32[i * 4];
        const live = stateF32[i * 4 + 1];
        const trail = stateF32[i * 4 + 3];
        const epClass = epistF32[i * 4];
        const epBlast = epistF32[i * 4 + 1];
        const epColab = epistF32[i * 4 + 2];
        let col = '#34d399';
        let rMult = 1;
        let alpha = 0.92;
        if (lensMode === LENS_STATUS) {
          if (flags & FLAG_SORRY) col = '#fbbf24';
          else if (flags & FLAG_AXIOM) col = '#f87171';
          else if (flags & FLAG_VENDOR) col = '#64748b';
          if (pillarIds.has(i)) rMult = 1.25;
        } else if (lensMode === LENS_BLAST) {
          if (epClass === 4) { col = '#f85a62'; rMult = 1.25 + epBlast * 1.4; }
          else if (epClass === 3) { col = '#fcc220'; rMult = 1.25 + epBlast * 1.4; }
          else if (epClass === 2) col = '#9c434b';
          else if (epClass === 1) col = '#a67d26';
          else if (epClass === 5) col = '#55657e';
          else col = '#30d494';
        } else if (lensMode === LENS_HEAT) {
          const ht = Math.min(1, Math.max(trail, epColab));
          col = ht < 0.05 ? '#263448' : ht < 0.45 ? '#38bdf8' : '#fbbf24';
          rMult = 0.85 + ht * 1.1;
        } else {
          if (siliconDirectIds.has(i)) { col = '#22d3ee'; rMult = 1.65; alpha = 1.0; }
          else if (siliconConeIds.has(i)) { col = '#34d399'; rMult = 1.12; alpha = 0.92; }
          else { col = '#263448'; rMult = 0.82; alpha = 0.14; }
        }

        const isMatched = (stateF32[i * 4 + 2] & 2) !== 0;
        if (hasSearch) alpha = isMatched ? 1 : 0.14;
        if (selectedId >= 0) alpha = i === selectedId ? 1 : cone > 0 ? 0.96 : hasSearch ? alpha : 0.13;
        const sh = nodeShapes[i];
        const rad = Math.max(2.4, nodeRadii[i] * rMult * (sh === SHAPE_CIRCLE ? 1 : 1.15) * Math.min(2.2, Math.max(0.8, Math.sqrt(zoom))) * dpr * 0.65);

        if (trail > 0.12 && alpha > 0.2) {
          o2d.globalAlpha = Math.min(0.42, trail * 0.45);
          o2d.fillStyle = '#38bdf8';
          o2d.beginPath();
          o2d.arc(px, py, rad + trail * 6 * dpr, 0, Math.PI * 2);
          o2d.fill();
        }
        o2d.globalAlpha = alpha;
        const drawCol = live > 0.12 ? colorForPulseKind(epistF32[i * 4 + 3], 1) : (i === selectedId || (hasSearch && isMatched)) ? '#ffffff' : col;
        const drawR = rad + live * 4.5 * dpr;
        if (sh === SHAPE_RING) {
          o2d.strokeStyle = drawCol;
          o2d.lineWidth = Math.max(1.4, drawR * 0.38);
          o2d.beginPath();
          o2d.arc(px, py, drawR * 0.82, 0, Math.PI * 2);
          o2d.stroke();
        } else {
          o2d.fillStyle = drawCol;
          traceNodeShape2d(o2d, px, py, drawR, sh);
          o2d.fill();
        }
      }
      o2d.globalAlpha = 1;
    }

    // 2. Backdrop Structural Guides & Domain Headers (always legible, non-intrusive)
    o2d.save();
    o2d.font = `600 ${Math.round(10 * dpr)}px ui-monospace, monospace`;
    if (layoutMode === LAYOUT_RADIAL) {
      o2d.textAlign = 'center';
      o2d.textBaseline = 'middle';
      for (const sec of areaSectorLabels) {
        const [sx, sy] = toPx(sec.r * Math.cos(sec.ang), sec.r * Math.sin(sec.ang));
        if (sx < -60 || sx > w + 60 || sy < -20 || sy > h + 20) continue;
        o2d.fillStyle = 'rgba(139, 148, 165, 0.72)';
        o2d.fillText(`${sec.name} ${sec.count}`, sx, sy);
      }
    } else if (layoutMode === LAYOUT_LAYERS) {
      // Horizontal domain swimlanes + vertical topological depth strata
      o2d.strokeStyle = 'rgba(48, 55, 68, 0.45)';
      o2d.lineWidth = 1;
      const [xGutterRight] = toPx(-0.99, 0);
      const useRightAlign = xGutterRight > 108 * dpr;
      for (const ln of laneGuides) {
        const [, yTopPx] = toPx(0, ln.yTop);
        const [, yMidPx] = toPx(0, ln.yMid);
        o2d.beginPath();
        o2d.moveTo(0, yTopPx);
        o2d.lineTo(w, yTopPx);
        o2d.stroke();
        const txt = `${ln.name} (${ln.count})`;
        const tw = o2d.measureText(txt).width;
        o2d.textBaseline = 'middle';
        if (useRightAlign) {
          o2d.textAlign = 'right';
          o2d.fillStyle = 'rgba(0, 0, 0, 0.72)';
          o2d.fillRect(xGutterRight - tw - 6 * dpr, yMidPx - 7 * dpr, tw + 8 * dpr, 14 * dpr);
          o2d.fillStyle = 'rgba(148, 163, 184, 0.85)';
          o2d.fillText(txt, xGutterRight - 2 * dpr, yMidPx);
        } else {
          o2d.textAlign = 'left';
          o2d.fillStyle = 'rgba(0, 0, 0, 0.78)';
          o2d.fillRect(4 * dpr, yMidPx - 7 * dpr, tw + 8 * dpr, 14 * dpr);
          o2d.fillStyle = 'rgba(148, 163, 184, 0.88)';
          o2d.fillText(txt, 8 * dpr, yMidPx);
        }
      }
      o2d.textAlign = 'center';
      o2d.textBaseline = 'top';
      const steps = [0, Math.round(maxLayer * 0.33), Math.round(maxLayer * 0.66), maxLayer];
      for (const st of steps) {
        const wx = -0.94 + (2.16 * st) / Math.max(1, maxLayer);
        const [gx] = toPx(wx, 0);
        o2d.strokeStyle = 'rgba(56, 189, 248, 0.14)';
        o2d.beginPath();
        o2d.moveTo(gx, 0);
        o2d.lineTo(gx, h);
        o2d.stroke();
        o2d.fillStyle = 'rgba(56, 189, 248, 0.65)';
        const lbl = st === 0 ? 'L0 FOUNDATIONS' : st === maxLayer ? `L${st} TARGETS` : `L${st}`;
        o2d.fillText(lbl, gx, 8 * dpr);
      }
    } else if (layoutMode === LAYOUT_DEBT) {
      const [cx, cy] = toPx(0, 0);
      const ringSpecs = [
        [0.37, 'ROOT DEBT EPICENTER', 'rgba(251, 191, 36, 0.45)'],
        [0.78, 'TRANSITIVE TAINT SHELL', 'rgba(248, 113, 113, 0.35)'],
        [1.08, '100% TRANSITIVE PURE HALO', 'rgba(52, 211, 153, 0.42)'],
      ];
      o2d.textAlign = 'center';
      o2d.textBaseline = 'bottom';
      for (const [radW, lbl, col] of ringSpecs) {
        const [rx] = toPx(radW, 0);
        const rPx = Math.abs(rx - cx);
        o2d.strokeStyle = col;
        o2d.lineWidth = 1;
        o2d.setLineDash([4 * dpr, 4 * dpr]);
        o2d.beginPath();
        o2d.arc(cx, cy, rPx, 0, Math.PI * 2);
        o2d.stroke();
        o2d.setLineDash([]);
        o2d.fillStyle = col;
        o2d.fillText(lbl, cx, cy - rPx - 4 * dpr);
      }
    }
    o2d.restore();

    // 3. Live Exploration Curved Arcs + Shooting Trace Comets
    const now = performance.now();
    for (let i = traceArcs.length - 1; i >= 0; i--) {
      const a = traceArcs[i];
      const age = (now - a.ts) / 1000;
      if (age > 60) {
        traceArcs.splice(i, 1);
        continue;
      }
      const alpha = Math.max(0.18, 1 - age / 60);
      const [x1, y1] = toPx(curPos[a.srcId * 2], curPos[a.srcId * 2 + 1]);
      const [x2, y2] = toPx(curPos[a.dstId * 2], curPos[a.dstId * 2 + 1]);
      const mx = (x1 + x2) * 0.5 + (y1 - y2) * 0.16;
      const my = (y1 + y2) * 0.5 + (x2 - x1) * 0.16;
      o2d.strokeStyle = colorForPulseKind(a.pulseKind, +(alpha * 0.85).toFixed(2));
      o2d.lineWidth = (age < 1.2 ? 2.4 : 1.5) * dpr;
      o2d.beginPath();
      o2d.moveTo(x1, y1);
      o2d.quadraticCurveTo(mx, my, x2, y2);
      o2d.stroke();

      // Animated bright comet travelling src -> dst over first 700ms
      if (age < 0.7) {
        const t = age / 0.7;
        const u = 1 - t;
        const bx = u * u * x1 + 2 * u * t * mx + t * t * x2;
        const by = u * u * y1 + 2 * u * t * my + t * t * y2;
        o2d.fillStyle = '#ffffff';
        o2d.beginPath();
        o2d.arc(bx, by, 3.6 * dpr, 0, Math.PI * 2);
        o2d.fill();
      }
    }

    // 3b. Expanding Live Burst Shockwave Rings (surges outward then dissolves cleanly)
    for (let i = burstRings.length - 1; i >= 0; i--) {
      const br = burstRings[i];
      const age = (now - br.ts) / 1000;
      if (age > 1.65) {
        burstRings.splice(i, 1);
        continue;
      }
      const p = age / 1.65;
      const ease = 1 - Math.pow(1 - p, 3);
      const [bx, by] = toPx(curPos[br.nodeId * 2], curPos[br.nodeId * 2 + 1]);
      if (bx < -40 || bx > w + 40 || by < -40 || by > h + 40) continue;
      const ringR = (5 + ease * br.maxR) * dpr;
      const ringAlpha = Math.max(0, (1 - p) * (1 - p) * 0.88);
      o2d.strokeStyle = colorForPulseKind(br.pulseKind, +ringAlpha.toFixed(3));
      o2d.lineWidth = Math.max(1, (2.2 - p * 1.4) * dpr);
      o2d.beginPath();
      o2d.arc(bx, by, ringR, 0, Math.PI * 2);
      o2d.stroke();
    }

    // 4. Special Node Beacons: PP-XXXX Diamond Pillars, nanoda_lib Kernel Rings, Search Reticles
    o2d.lineWidth = 1.4 * dpr;
    for (const pid of pillarIds) {
      const [px, py] = toPx(curPos[pid * 2], curPos[pid * 2 + 1]);
      if (px < -16 || px > w + 16 || py < -16 || py > h + 16) continue;
      const s = (selectedId >= 0 && pid !== selectedId && stateF32[pid * 4] === 0 ? 4.5 : 6.8) * dpr;
      o2d.strokeStyle = selectedId >= 0 && stateF32[pid * 4] === 0 && pid !== selectedId ? 'rgba(192,132,252,0.22)' : '#c084fc';
      o2d.beginPath();
      o2d.moveTo(px, py - s);
      o2d.lineTo(px + s, py);
      o2d.lineTo(px, py + s);
      o2d.lineTo(px - s, py);
      o2d.closePath();
      o2d.stroke();
    }
    if (proofMap) {
      for (const [modPath] of proofMap.entries()) {
        const id = pathToId.get(modPath);
        if (id == null) continue;
        const [px, py] = toPx(curPos[id * 2], curPos[id * 2 + 1]);
        o2d.strokeStyle = lensMode === LENS_SILICON && !siliconDirectIds.has(id) ? 'rgba(52,211,153,0.22)' : '#34d399';
        o2d.lineWidth = 1.5 * dpr;
        traceNodeShape2d(o2d, px, py, 8.2 * dpr, SHAPE_HEX);
        o2d.stroke();
      }
    }
    if (siliconDirectIds.size > 0) {
      for (const sid of siliconDirectIds) {
        const [px, py] = toPx(curPos[sid * 2], curPos[sid * 2 + 1]);
        if (px < -20 || px > w + 20 || py < -20 || py > h + 20) continue;
        const dimmed = selectedId >= 0 && sid !== selectedId && stateF32[sid * 4] === 0;
        o2d.strokeStyle = dimmed ? 'rgba(34,211,238,0.24)' : '#22d3ee';
        o2d.lineWidth = (lensMode === LENS_SILICON ? 2.0 : 1.5) * dpr;
        traceNodeShape2d(o2d, px, py, (lensMode === LENS_SILICON ? 10.2 : 8.5) * dpr, SHAPE_HEX);
        o2d.stroke();
        if (lensMode === LENS_SILICON && !dimmed) {
          o2d.strokeStyle = 'rgba(52, 211, 153, 0.55)';
          o2d.lineWidth = 1.1 * dpr;
          traceNodeShape2d(o2d, px, py, 14.5 * dpr, SHAPE_HEX);
          o2d.stroke();
        }
      }
    }
    if (hasSearch) {
      o2d.strokeStyle = '#ffffff';
      o2d.lineWidth = 1.6 * dpr;
      for (const mid of searchMatches.slice(0, 80)) {
        const [px, py] = toPx(curPos[mid * 2], curPos[mid * 2 + 1]);
        o2d.beginPath();
        o2d.arc(px, py, 8.5 * dpr, 0, Math.PI * 2);
        o2d.stroke();
      }
    }

    // 5. 3-Tier Collision-Culled Semantic Zoom Labels
    const placed = [];
    const padX = 5 * dpr;
    const boxH = 16 * dpr;
    const isMobileCanvas = cssW <= 767;
    const maxLabelY = isMobileCanvas && selectedId >= 0 ? h * 0.54 : h - 48 * dpr;
    function tryLabel(id, text, borderCol, textCol, force = false) {
      const [px, py] = toPx(curPos[id * 2], curPos[id * 2 + 1]);
      if (px < 4 * dpr || px > w - 4 * dpr || py < 18 * dpr || py > (force ? h - 44 * dpr : maxLabelY)) return false;
      let labelTxt = text;
      const maxBoxW = Math.max(80 * dpr, w - 16 * dpr);
      let tw = o2d.measureText(labelTxt).width;
      if (tw + padX * 2 > maxBoxW) {
        while (labelTxt.length > 8 && o2d.measureText(`${labelTxt}…`).width + padX * 2 > maxBoxW) {
          labelTxt = labelTxt.slice(0, -2);
        }
        labelTxt = `${labelTxt}…`;
        tw = o2d.measureText(labelTxt).width;
      }
      const boxW = tw + padX * 2;
      let x1 = px + 9 * dpr;
      if (x1 + boxW > w - 6 * dpr) x1 = px - 9 * dpr - boxW;
      x1 = Math.max(6 * dpr, Math.min(w - boxW - 6 * dpr, x1));
      const y1 = Math.max(6 * dpr, Math.min(h - boxH - 42 * dpr, py - 11 * dpr));
      const x2 = x1 + boxW;
      const y2 = y1 + boxH;
      if (!force) {
        for (let k = 0; k < placed.length; k++) {
          const b = placed[k];
          if (x1 < b[2] && x2 > b[0] && y1 < b[3] && y2 > b[1]) return false;
        }
      }
      placed.push([x1 - 3 * dpr, y1 - 2 * dpr, x2 + 3 * dpr, y2 + 2 * dpr]);
      o2d.fillStyle = 'rgba(0, 0, 0, 0.86)';
      o2d.fillRect(x1, y1, boxW, boxH);
      if (borderCol) {
        o2d.strokeStyle = borderCol;
        o2d.lineWidth = 1;
        o2d.strokeRect(x1, y1, boxW, boxH);
      }
      o2d.fillStyle = textCol;
      o2d.textAlign = 'left';
      o2d.textBaseline = 'middle';
      o2d.fillText(labelTxt, x1 + padX, y1 + boxH * 0.5);
      return true;
    }

    o2d.font = `${Math.round(10.5 * dpr)}px ui-monospace, monospace`;
    // Priority 1: Focused / hovered / active live node
    const focusId = selectedId >= 0 ? selectedId : hoveredId;
    if (focusId >= 0 && focusId < rows.length) {
      const mTags = tagsByModId.get(focusId);
      const tagPrefix = mTags?.length ? `[${mTags[0].id}] ` : '';
      tryLabel(focusId, `${tagPrefix}${rows[focusId].path}`, '#38bdf8', '#ffffff', true);
    }
    if (hasSearch) {
      for (const mid of searchMatches.slice(0, 12)) {
        if (mid === focusId) continue;
        tryLabel(mid, shortModName(rows[mid].path), 'rgba(255,255,255,0.65)', '#ffffff', false);
      }
    }
    // Priority 1.5: Always label PhysProof-SoC Silicon RTL modules when SILICON lens is active
    if (lensMode === LENS_SILICON && siliconDirectIds.size > 0) {
      o2d.font = `600 ${Math.round(9.5 * dpr)}px ui-monospace, monospace`;
      for (const sid of siliconDirectIds) {
        if (sid === focusId) continue;
        const silMeta = siliconMap?.get(rows[sid]?.path);
        const leaf = (rows[sid]?.path || '').split('.').slice(-1)[0] || '';
        const lbl = silMeta ? `SoC · ${silMeta.label} (${leaf})` : `SoC · ${leaf}`;
        tryLabel(sid, lbl, '#22d3ee', '#e0f2fe', false);
      }
    }
    // Priority 2: Meso zoom (>= 1.25) -> PP-XXXX pillars, top debt culprits, major hubs
    if (zoom >= 1.22) {
      o2d.font = `${Math.round(9.5 * dpr)}px ui-monospace, monospace`;
      for (const id of mesoLabelIds) {
        if (id === focusId) continue;
        if (selectedId >= 0 && stateF32[id * 4] === 0) continue;
        const mTags = tagsByModId.get(id);
        const lbl = mTags?.length ? `${mTags[0].id} ${mTags[0].label}` : shortModName(rows[id].path);
        const bCol = mTags?.length ? 'rgba(192,132,252,0.75)' : debtHop[id] === 0 ? 'rgba(251,191,36,0.65)' : 'rgba(48,55,68,0.85)';
        const tCol = mTags?.length ? '#e9d5ff' : '#cbd5e1';
        tryLabel(id, lbl, bCol, tCol, false);
        if (placed.length >= 26) break;
      }
    }
    // Priority 3: Micro zoom (>= 2.55) -> visible individual modules
    if (zoom >= 2.55) {
      o2d.font = `${Math.round(9 * dpr)}px ui-monospace, monospace`;
      for (let i = 0; i < nodeCount && i < rows.length && placed.length < 44; i++) {
        if (i === focusId) continue;
        if (selectedId >= 0 && stateF32[i * 4] === 0) continue;
        tryLabel(i, shortModName(rows[i].path), null, '#94a3b8', false);
      }
    }

    // 6. Position Floating Anchored Live Callout on Desktop (uses ResizeObserver-cached dims: ZERO layout reflow!)
    if (calloutEl && !calloutEl.hidden && activeCalloutEvent?.nodeId >= 0 && cssW > 767) {
      const id = activeCalloutEvent.nodeId;
      const [px, py] = toPx(curPos[id * 2], curPos[id * 2 + 1]);
      const cssX = px / dpr;
      const cssY = py / dpr;
      const cw = cachedCalloutW || 300;
      const ch = cachedCalloutH || 68;
      let tx = cssX + 18;
      let ty = cssY - ch * 0.5;
      if (tx + cw > cssW - 12) tx = cssX - cw - 18;
      tx = Math.max(10, Math.min(cssW - cw - 10, tx));
      ty = Math.max(10, Math.min(cssH - ch - 52, ty));
      calloutEl.style.transform = `translate3d(${Math.round(tx)}px,${Math.round(ty)}px,0)`;
    }
  }

  function scheduleNextFrame() {
    if (!running || paused || document.hidden || rafId) return;
    rafId = requestAnimationFrame(frame);
  }

  const onVisibilityChange = () => {
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    } else if (running && !paused) {
      lastFrameTs = performance.now();
      lastOverlayTs = 0;
      scheduleNextFrame();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  function frame(ts) {
    rafId = 0;
    if (!running || paused || document.hidden) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    // Step smooth camera glide (Fly-To / Follow-Cam)
    if (camTarget) {
      const k = 1 - Math.exp(-dt * 8.5);
      panX += (camTarget.panX - panX) * k;
      panY += (camTarget.panY - panY) * k;
      zoom += (camTarget.zoom - zoom) * k;
      if (
        Math.abs(camTarget.panX - panX) < 0.002 &&
        Math.abs(camTarget.panY - panY) < 0.002 &&
        Math.abs(camTarget.zoom - zoom) < 0.01
      ) {
        panX = camTarget.panX;
        panY = camTarget.panY;
        zoom = camTarget.zoom;
        camTarget = null;
      }
    }

    // Fire queued topological LEAN shockwave ripples
    if (rippleQueue.length) {
      for (let i = rippleQueue.length - 1; i >= 0; i--) {
        if (ts >= rippleQueue[i].fireAt) {
          const r = rippleQueue[i];
          rippleQueue.splice(i, 1);
          stateF32[r.nodeId * 4 + 1] = Math.max(stateF32[r.nodeId * 4 + 1], r.strength);
          epistF32[r.nodeId * 4 + 3] = r.pulseKind;
          stateDirty = true;
          epistDirty = true;
        }
      }
    }

    // Step Standby Replay Scrubber when playing
    if (isPlaying && traceTimeline.length > 0) {
      const intervalMs = 950 / SPEEDS[speedIdx];
      if (ts - lastReplayStepTs >= intervalMs) {
        lastReplayStepTs = ts;
        replayCursor++;
        if (replayCursor >= traceTimeline.length) {
          isPlaying = false;
          replayCursor = traceTimeline.length - 1;
        } else {
          animateEventOnGraph(traceTimeline[replayCursor], { followCamera: followEnabled, paintCallout: true });
        }
        syncScrubberUi();
      }
    }

    // SIMD128 layout morph in graph.wasm (4 floats/op) + convergence detection
    const lerpK = Math.min(0.35, Math.max(0.05, dt * 8.5));
    if (homeDirty) layoutMoving = true;
    if (layoutMoving) {
      if (graphWasm && typeof graphWasm.step_layout === 'function') {
        layoutMoving = graphWasm.step_layout(layoutMode, lerpK) !== 0;
      } else {
        let moved = false;
        for (let i = 0; i < nodeCount; i++) {
          const dx = targetPos[i * 2] - curPos[i * 2];
          const dy = targetPos[i * 2 + 1] - curPos[i * 2 + 1];
          if (Math.abs(dx) > 2e-4 || Math.abs(dy) > 2e-4) {
            curPos[i * 2] += dx * lerpK;
            curPos[i * 2 + 1] += dy * lerpK;
            moved = true;
          } else {
            curPos[i * 2] = targetPos[i * 2];
            curPos[i * 2 + 1] = targetPos[i * 2 + 1];
          }
        }
        layoutMoving = moved;
      }
    }
    if (!gpuCtx) {
      const pulseDecay = Math.pow(0.46, dt);
      const heatDecay = Math.pow(0.994, dt);
      for (let i = 0; i < nodeCount; i++) {
        stateF32[i * 4 + 1] *= pulseDecay;
        stateF32[i * 4 + 3] *= heatDecay;
        nodeHeat[i] = stateF32[i * 4 + 3];
      }
    }

    const { w, h, dpr, cssW, cssH } = cachedDims;
    const aspect = w / Math.max(1, h);

    if (gpuCtx) {
      const {
        device, ctx, homeBuf, stateBuf, epistBuf, particleBuf,
        computeParamBuf, particleParamBuf, viewBuf,
        computePipe, computeBG, pCompPipe, pCompBG,
        edgePipe, edgeBG, pRendPipe, pRendBG, nodePipe, nodeBG,
      } = gpuCtx;
      if (homeDirty) {
        device.queue.writeBuffer(homeBuf, 0, targetPos);
        homeDirty = false;
      }
      if (stateDirty) {
        device.queue.writeBuffer(stateBuf, 0, stateF32);
        stateDirty = false;
      }
      if (epistDirty) {
        device.queue.writeBuffer(epistBuf, 0, epistF32);
        epistDirty = false;
      }
      if (particlesDirty) {
        device.queue.writeBuffer(particleBuf, 0, particleBufRaw);
        particlesDirty = false;
      }

      cParamsU32[0] = nodeCount;
      cParamsF32[0] = relaxEnabled ? 1.0 : 0.0;
      cParamsF32[1] = ts * 0.001;
      cParamsF32[2] = dt;
      device.queue.writeBuffer(computeParamBuf, 0, cParamsBuf);

      pParamsU32[0] = PARTICLE_COUNT;
      pParamsF32[0] = dt;
      pParamsF32[1] = ts * 0.001;
      pParamsF32[2] = 0;
      device.queue.writeBuffer(particleParamBuf, 0, pParamsBuf);

      vParamsF32[0] = panX;
      vParamsF32[1] = panY;
      vParamsF32[2] = zoom;
      vParamsF32[3] = aspect;
      vParamsF32[4] = selectedId >= 0 ? 1.0 : 0.0;
      vParamsF32[5] = ts * 0.001;
      vParamsF32[6] = w;
      vParamsF32[7] = h;
      vParamsF32[8] = layoutMode;
      vParamsF32[9] = lensMode;
      vParamsF32[10] = hasSearch ? 1.0 : 0.0;
      vParamsF32[11] = 0;
      device.queue.writeBuffer(viewBuf, 0, vParamsF32);

      const enc = device.createCommandEncoder();
      const cpass = enc.beginComputePass();
      cpass.setPipeline(computePipe);
      cpass.setBindGroup(0, computeBG);
      cpass.dispatchWorkgroups(Math.ceil(nodeCount / 64));
      cpass.setPipeline(pCompPipe);
      cpass.setBindGroup(0, pCompBG);
      cpass.dispatchWorkgroups(Math.ceil(PARTICLE_COUNT / 64));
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
      rpass.draw(edgeCount * EDGE_SEGS * 2);
      rpass.setPipeline(pRendPipe);
      rpass.setBindGroup(0, pRendBG);
      rpass.draw(6, PARTICLE_COUNT);
      rpass.setPipeline(nodePipe);
      rpass.setBindGroup(0, nodeBG);
      rpass.draw(6, nodeCount);
      rpass.end();
      device.queue.submit([enc.finish()]);
    }

    // Throttle Canvas2D text-measurement overlay to 30Hz when WebGPU is active & camera is static
    // (immediate redraw on pan/zoom/hover/selection/layout-morph -> zero 240Hz measureText LoAFs!)
    const camKey = `${panX.toFixed(4)}|${panY.toFixed(4)}|${zoom.toFixed(4)}|${hoveredId}|${selectedId}|${layoutMode}|${lensMode}|${activeShapeFilter}|${w}x${h}`;
    const overlayDirty = !gpuCtx || layoutMoving || dragging || camTarget !== null || burstRings.length > 0 || camKey !== lastCamKey;
    if (overlayDirty || ts - lastOverlayTs >= 33) {
      drawOverlay(w, h, dpr, cssW, cssH, dt);
      lastOverlayTs = ts;
      lastCamKey = camKey;
    }

    frames++;
    if (ts - fpsTs >= 600) {
      fps = Math.round((frames * 1000) / (ts - fpsTs));
      frames = 0;
      fpsTs = ts;
      if (statusEl) {
        statusEl.textContent = `${backendName} · ${nodeCount.toLocaleString()}n · ${edgeCount.toLocaleString()}e · ${fps} FPS`;
      }
    }
    scheduleNextFrame();
  }

  // Ingestion APIs from LiveTraceRoom & Colab Build Telemetry
  let lastSessionObj = null;
  function updateStreamSession(session) {
    if (!session) return;
    lastSessionObj = session;
    liveStreamActive = Boolean(session.active);
    if (hudDotEl) hudDotEl.className = liveStreamActive ? 'dot streaming' : 'dot online';
    if (hudStreamEl) {
      const v = session.viewers || 0;
      const mdl = session.model ? ` · ${session.model}` : '';
      hudStreamEl.textContent = liveStreamActive ? `LIVE (${v}v${mdl})` : `STANDBY (${v}v · ${traceTimeline.length} ev)`;
    }
    syncScrubberUi();
  }

  function ingestTraceEvents(events, kind = 'batch', session = null) {
    if (session) lastSessionObj = session;
    if (kind === 'reset') {
      traceTimeline.length = 0;
      seenSeqs.clear();
      traceArcs.length = 0;
      tracesByModId.clear();
      nodeHeat.fill(0);
      for (let i = 0; i < nodeCount; i++) stateF32[i * 4 + 3] = 0;
      replayCursor = -1;
      lastTraceNode = -1;
      stateDirty = true;
    }
    if (!Array.isArray(events) || !events.length) {
      syncScrubberUi();
      return;
    }

    const newlyResolved = [];
    for (const ev of events) {
      if (!ev || !ev.module) continue;
      if (ev.seq && seenSeqs.has(ev.seq)) continue;
      const id = resolveModuleId(ev.module);
      if (id < 0) continue;
      if (ev.seq) seenSeqs.add(ev.seq);
      if (kind === 'batch' && ev.seq && !isNoiseTraceEvent(ev)) freshTraceAt.set(ev.seq, performance.now());
      traceTimeline.push(ev);
      if (!tracesByModId.has(id)) tracesByModId.set(id, []);
      tracesByModId.get(id).push(ev);
      newlyResolved.push({ ev, id });
    }
    if (traceTimeline.length > 1) {
      traceTimeline.sort((a, b) => (a.seq || 0) - (b.seq || 0));
    }

    if (!newlyResolved.length) {
      syncScrubberUi();
      return;
    }

    if (kind === 'hello' || kind === 'reset') {
      // Auto-paint the last session's glowing heat trail + last 12 exploration arcs without hijacking camera
      const total = traceTimeline.length;
      const now = performance.now();
      for (let k = 0; k < total; k++) {
        const ev = traceTimeline[k];
        const id = resolveModuleId(ev.module);
        if (id < 0) continue;
        const recency = 0.25 + 0.75 * ((k + 1) / total);
        nodeHeat[id] = Math.min(1.0, Math.max(nodeHeat[id], recency * 0.85));
        stateF32[id * 4 + 3] = nodeHeat[id];
        epistF32[id * 4 + 3] = pulseKindForEvent(ev);
      }
      stateDirty = true;
      epistDirty = true;

      // Seed recent exploration trail arcs
      traceArcs.length = 0;
      lastTraceNode = -1;
      const tailStart = Math.max(0, total - 14);
      for (let k = tailStart; k < total; k++) {
        const ev = traceTimeline[k];
        const id = resolveModuleId(ev.module);
        if (id < 0) continue;
        if (lastTraceNode >= 0 && lastTraceNode !== id) {
          traceArcs.push({ srcId: lastTraceNode, dstId: id, ts: now - (total - k) * 900, pulseKind: pulseKindForEvent(ev) });
        }
        lastTraceNode = id;
      }
      replayCursor = total - 1;
      let chosenEv = traceTimeline[replayCursor];
      for (let k = total - 1; k >= 0; k--) {
        if (!isNoiseTraceEvent(traceTimeline[k])) {
          chosenEv = traceTimeline[k];
          break;
        }
      }
      const latestId = resolveModuleId(chosenEv.module);
      if (latestId >= 0) {
        stateF32[latestId * 4 + 1] = 0.85;
        showCallout(chosenEv, latestId);
      }
    } else {
      // Live incoming batch
      const pinnedAtHead = !isPlaying && replayCursor >= traceTimeline.length - newlyResolved.length - 1;
      for (const { ev } of newlyResolved) {
        if (pinnedAtHead) {
          animateEventOnGraph(ev, { followCamera: followEnabled, paintCallout: !isNoiseTraceEvent(ev) });
        }
      }
      if (pinnedAtHead) replayCursor = traceTimeline.length - 1;
    }

    if (selectedId >= 0) {
      updateInspector(selectedId, computeCone(selectedId));
    }
    if (lastSessionObj) updateStreamSession(lastSessionObj);
    else syncScrubberUi();
  }

  function ingestBuildSnapshot(build) {
    if (!build || !Array.isArray(build.modules)) return;
    let maxMs = 100;
    for (const m of build.modules) {
      const ms = (m.elab_ms || 0) + (m.kernel_ms || 0) + (m.elapsed_ms || 0) * 0.25;
      if (ms > maxMs) maxMs = ms;
    }
    let lastId = -1;
    const now = performance.now();
    for (const m of build.modules) {
      if (!m?.module) continue;
      colabModStats.set(m.module, m);
      const id = resolveModuleId(m.module);
      if (id < 0) continue;
      const ms = (m.elab_ms || 0) + (m.kernel_ms || 0) + (m.elapsed_ms || 0) * 0.25;
      const norm = Math.min(1, 0.35 + (0.65 * Math.log2(ms + 1)) / Math.log2(maxMs + 2));
      epistF32[id * 4 + 2] = Math.max(epistF32[id * 4 + 2], norm);
      nodeHeat[id] = Math.max(nodeHeat[id], norm * 0.72);
      stateF32[id * 4 + 3] = nodeHeat[id];
      stateF32[id * 4 + 1] = Math.max(stateF32[id * 4 + 1], 0.7);
      epistF32[id * 4 + 3] = m.status === 'failed' ? 3 : 2;
      if (lastId >= 0 && lastId !== id) {
        traceArcs.push({ srcId: lastId, dstId: id, ts: now - 1500, pulseKind: m.status === 'failed' ? 3 : 2 });
        if (traceArcs.length > 64) traceArcs.shift();
      }
      lastId = id;
    }
    stateDirty = true;
    epistDirty = true;
    if (selectedId >= 0) {
      updateInspector(selectedId, computeCone(selectedId));
    }
  }

  resizeCanvases();
  {
    const initCam = defaultCameraForLayout(layoutMode);
    panX = initCam.panX;
    panY = initCam.panY;
    zoom = initCam.zoom;
  }
  refreshFlagBits();
  setLens('status');
  rebuildParticles();
  updateInspector(-1, null);
  syncScrubberUi();
  scheduleNextFrame();

  return {
    setPaused(nextPaused) {
      const p = Boolean(nextPaused);
      if (paused === p) return;
      paused = p;
      if (paused) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        resizeCanvases();
        lastFrameTs = performance.now();
        fpsTs = lastFrameTs;
        frames = 0;
        lastOverlayTs = 0;
        scheduleNextFrame();
      }
    },
    pulseModule(modPath) {
      animateEventOnGraph({ seq: 0, ts: Date.now(), kind: 'thinking', module: modPath, text: 'Active module pulse' }, { followCamera: followEnabled, paintCallout: false });
    },
    ingestTraceEvents,
    ingestBuildSnapshot,
    updateStreamSession,
    refreshSiliconMap(nextMap) {
      rebuildSiliconAndShapes(nextMap);
      refreshFlagBits();
      renderShapeLegend();
      if (selectedId >= 0) updateInspector(selectedId, null);
    },
    flyToModule(modPath, { select = true, targetZoom = 2.5 } = {}) {
      const id = resolveModuleId(modPath);
      if (id >= 0) {
        flyToNode(id, targetZoom, select);
        return true;
      }
      return false;
    },
    setLayout,
    setLens,
    setFollow,
    setRelax(enabled) {
      relaxEnabled = Boolean(enabled);
    },
    togglePlay() {
      scrubPlayBtn?.click();
    },
    focusSearch() {
      searchInput?.focus();
      searchInput?.select();
    },
    resetView() {
      const def = defaultCameraForLayout(layoutMode);
      panX = def.panX;
      panY = def.panY;
      zoom = def.zoom;
      camTarget = null;
      selectedId = -1;
      activeShapeFilter = -1;
      renderShapeLegend();
      if (searchInput && searchInput.value) {
        searchInput.value = '';
        runGraphSearch(false);
      } else {
        hasSearch = false;
      }
      computeCone(-1);
      updateInspector(-1, null);
    },
    destroy() {
      running = false;
      paused = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', onWinResize);
      canvasRO?.disconnect();
      calloutRO?.disconnect();
    },
  };
}
