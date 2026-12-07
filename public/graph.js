// PhysProof Live — Lazy-Loaded WebGPU (WGSL + enable subgroups;, WebGL2/2D fallback)
// 240Hz Live Proof Observatory: 3 Morphing Layouts, 3 Epistemic Lenses, Curved Bundled Edges,
// GPU Compute Flow Particles, Persistent Heat Trails, Topological LEAN Ripples, PP-XXXX Pillars,
// 3-Tier Semantic Zoom, In-Graph Search, Anchored Live Callouts & Standby Trace Replay Scrubber.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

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
const LAYOUT_PILLARS = 3;
const LAYOUT_SCALE = 4;

const LENS_STATUS = 0;
const LENS_BLAST = 1;
const LENS_HEAT = 2;
const LENS_SILICON = 3;
const LENS_MASS = 4;
const LENS_TRUST = 5;
const LENS_CHURN = 6;
const LENS_CONSTRUCTIVE = 7;
const LENS_SCOPE = 8;
const LENS_COST = 9;
const LENS_EMPIRICAL = 10;

const SIZE_LOC = 0;
const SIZE_DECLS = 1;
const SIZE_HUB = 2;
const SIZE_COST = 3;

const EDGE_KIND_IMPORT_THIN = 0;
const EDGE_KIND_IMPORT_HEAVY = 1;
const EDGE_KIND_TYPE_INTERFACE = 2;
const EDGE_KIND_EMPIRICAL_VALIDATES = 3;
const EDGE_KIND_BRIDGE_VERIFIED = 4;
const EDGE_KIND_BRIDGE_CANDIDATE = 5;
const EDGE_KIND_EMPIRICAL_CANDIDATE = 6;

const SUBSECTOR_SHORT = {
  'Physics.QFT.FreeField': 'QFT·FREE',
  'Physics.QFT.Constructive': 'QFT·CONSTR',
  'Physics.QFT.HKClustering': 'QFT·HK',
  'Physics.QFT.Axioms': 'QFT·AXIOMS',
  'Physics.Quantum': 'QUANTUM',
  'Physics.CondensedMatter': 'COND.MAT',
  'Physics.GUT': 'GUT',
  'Physics.Cosmology': 'COSMO',
  'Foundations.Complexity': 'COMPLEXITY',
  'Foundations.QuantumDarwinism': 'Q-DARWIN',
  'Foundations.Pregeometry': 'PREGEOM',
  'Foundations.Metatheory': 'METATHEORY',
  'Foundations.ItFromBit': 'IT-FROM-BIT',
  'Foundations.Awareness': 'AWARENESS',
  'Foundations.InformationTheory': 'INFO-TH',
  'Foundations.ComputableAnalysis': 'COMP.ANAL',
  'Foundations.InformationThermodynamics': 'INFO-THERM',
  'Foundations.ProofEconomy': 'PROOF-ECON',
  'Foundations.Cognition': 'COGNITION',
  'Analysis.UnboundedOperator': 'UNBOUNDED',
  'Analysis.ComplexAnalysis': 'COMPLEX',
  'Analysis.ModularTheory': 'MODULAR',
  'Analysis.Measure': 'MEASURE',
  'Analysis.SpectralTheory': 'SPECTRAL',
  'Analysis.CoulombForm': 'COULOMB',
  'Validation.ParticlePhysics': 'PARTICLE',
  'Validation.QuantumInfo': 'Q-INFO',
  'Validation.CondensedMatter': 'COND.MAT',
  'Validation.CosmologyGravity': 'COSMO/GR',
  'Validation.QuantumGravity': 'Q-GRAV',
  'Targets.Grid': 'GRID',
};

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
  flags_meta: u32,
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

// View uniform (64 bytes = 16 f32s):
// [0..1] pan.xy, [2] zoom, [3] aspect, [4] has_sel, [5] time, [6] vp_w, [7] vp_h,
// [8] layout_mode, [9] lens_mode, [10] has_search, [11] size_mode, [12] show_candidates, [13..15] pad
const EDGE_WGSL = `
struct Node {
  x: f32,
  y: f32,
  flags_meta: u32,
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
  size_mode: f32,
  show_candidates: f32,
  pad1: f32,
  pad2: f32,
  pad3: f32,
};
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> edges: array<vec2<u32>>;
@group(0) @binding(2) var<storage, read> state: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> epist: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> view: View;
@group(0) @binding(5) var<storage, read> metrics: array<vec4<f32>>;
@group(0) @binding(6) var<storage, read> edge_ext: array<u32>;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) col: vec4<f32>,
};

fn bezier_pt(p0: vec2<f32>, p1: vec2<f32>, t: f32, layout_mode: f32) -> vec2<f32> {
  var c = (p0 + p1) * 0.5;
  if (layout_mode > 0.5 && layout_mode < 1.5) {
    // Topological layers: lane-aligned horizontal sweep reduces spider-webbing
    c = vec2<f32>(p0.x * 0.35 + p1.x * 0.65, p0.y * 0.82 + p1.y * 0.18);
  } else if (layout_mode > 3.5) {
    // SCALE scatter: gentle upward bow keeps depth/LOC axes clean
    c = c + vec2<f32>(0.0, 0.05);
  } else {
    // Radial, Debt & Pillar orbits: bundle smoothly toward center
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
  let e_pack = edge_ext[e_idx];
  let e_kind = (e_pack >> 16u) & 255u;
  // Hide candidate edges (kind >= 5) from WebGPU solid pass (opt-in dashed candidates render crisply on 2D overlay)
  if (e_kind >= 5u) {
    var hidden_out: VSOut;
    hidden_out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    hidden_out.col = vec4<f32>(0.0);
    return hidden_out;
  }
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
  } else if (view.layout_mode > 3.5) {
    col.a = 0.11;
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
  } else if (view.lens_mode > 2.5 && view.lens_mode < 3.5) {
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
  } else if (view.lens_mode > 3.5 && view.lens_mode < 4.5) {
    // MASS lens: brighten edges connecting heavy LOC/decl modules
    let mw = max(metrics[src_id].x, metrics[dst_id].x);
    col = vec4<f32>(0.16 + mw * 0.65, 0.32 + mw * 0.38, 0.48 + mw * 0.36, 0.08 + mw * 0.26);
  } else if (view.lens_mode > 4.5 && view.lens_mode < 5.5) {
    // TRUST lens: tint edges toward guarded emerald / wasm cyan / warning coral
    let st = metrics[src_id].z;
    let dt = metrics[dst_id].z;
    if ((st > 4.5 && st < 5.5) || (dt > 4.5 && dt < 5.5)) {
      col = vec4<f32>(0.97, 0.44, 0.44, 0.30);
    } else if ((st > 2.5 && st < 3.5) || (dt > 2.5 && dt < 3.5)) {
      col = vec4<f32>(0.18, 0.84, 0.96, 0.32);
    } else if (st > 0.5 && st < 2.5 && dt > 0.5 && dt < 2.5) {
      col = vec4<f32>(0.20, 0.78, 0.58, 0.18);
    } else {
      col = vec4<f32>(0.14, 0.18, 0.25, 0.10);
    }
  } else if (view.lens_mode > 5.5 && view.lens_mode < 6.5) {
    // CHURN lens: illuminate active frontier edges
    let ch = max(metrics[src_id].w, metrics[dst_id].w);
    col = vec4<f32>(0.16 + ch * 0.82, 0.24 + ch * 0.42, 0.42 - ch * 0.18, 0.07 + ch * 0.36);
  } else if (view.lens_mode > 9.5) {
    // EMPIRICAL lens: dim ordinary import edges so solid emerald E3 witnesses & magenta E2 arcs dominate
    col = vec4<f32>(0.10, 0.14, 0.20, 0.06);
  } else if (view.lens_mode > 6.5) {
    // CONSTRUCTIVE / SCOPE / KERNEL COST lenses: highlight type-interface coupling
    col = select(vec4<f32>(0.14, 0.20, 0.30, 0.12), vec4<f32>(0.24, 0.48, 0.72, 0.26), e_kind == 2u);
  }

  // Verified semantic edges always stand out clearly: solid Emerald = E3 kernel-discharged, solid Gold = B3 verified
  if (e_kind == 3u) {
    col = vec4<f32>(0.06, 0.82, 0.56, 0.92);
  } else if (e_kind == 4u) {
    col = vec4<f32>(0.98, 0.80, 0.12, 0.92);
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
  flags_meta: u32,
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
  size_mode: f32,
  show_candidates: f32,
  pad1: f32,
  pad2: f32,
  pad3: f32,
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
  } else if (layout_mode > 3.5) {
    c = c + vec2<f32>(0.0, 0.05);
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
  flags_meta: u32,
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
  size_mode: f32,
  show_candidates: f32,
  pad1: f32,
  pad2: f32,
  pad3: f32,
};
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> state: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> epist: array<vec4<f32>>;
@group(0) @binding(3) var<uniform> view: View;
@group(0) @binding(4) var<storage, read> metrics: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> dyn_radii: array<f32>;
@group(0) @binding(6) var<storage, read> ext_meta: array<vec4<f32>>;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) col: vec4<f32>,
  @location(2) pulse: f32,
  @location(3) heat: f32,
  @location(4) shape: f32,
  @location(5) decl_d: f32,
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
  let mt = metrics[iid];
  let em = ext_meta[iid];
  let flags = (n.flags_meta >> 16u) & 0xffffu;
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
    if (is_pillar) { r_mult = 1.18; }
  } else if (view.lens_mode < 1.5) {
    // BLAST lens (ep.x: 0=transPure, 1=transSorry, 2=transAxiom, 3=rootSorry, 4=rootAxiom, 5=vendor)
    if (ep.x > 3.5 && ep.x < 4.5) {
      base_col = vec3<f32>(0.98, 0.34, 0.38);
      r_mult = 1.20 + ep.y * 1.25;
    } else if (ep.x > 2.5 && ep.x < 3.5) {
      base_col = vec3<f32>(0.99, 0.76, 0.12);
      r_mult = 1.20 + ep.y * 1.25;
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
    r_mult = 0.88 + h * 0.95;
  } else if (view.lens_mode < 3.5) {
    // SILICON lens (PhysProof-SoC direct RTL modules + upstream theorem proof cone)
    if (is_si_dir) {
      base_col = vec3<f32>(0.13, 0.88, 0.98);
      r_mult = 1.45;
      alpha = 1.0;
    } else if (is_si_cone) {
      base_col = vec3<f32>(0.20, 0.83, 0.60);
      r_mult = 1.08;
      alpha = 0.92;
    } else {
      base_col = vec3<f32>(0.15, 0.20, 0.28);
      r_mult = 0.78;
      alpha = 0.14;
    }
  } else if (view.lens_mode < 4.5) {
    // MASS lens (LOC & Declaration Density Plasma/Viridis Spectrum)
    let m = clamp(mt.x * 0.65 + mt.y * 0.35, 0.0, 1.0);
    if (m < 0.28) {
      base_col = mix(vec3<f32>(0.18, 0.24, 0.38), vec3<f32>(0.14, 0.62, 0.66), m / 0.28);
    } else if (m < 0.62) {
      base_col = mix(vec3<f32>(0.14, 0.62, 0.66), vec3<f32>(0.24, 0.84, 0.98), (m - 0.28) / 0.34);
    } else if (m < 0.84) {
      base_col = mix(vec3<f32>(0.24, 0.84, 0.98), vec3<f32>(0.99, 0.78, 0.22), (m - 0.62) / 0.22);
    } else {
      base_col = mix(vec3<f32>(0.99, 0.78, 0.22), vec3<f32>(0.98, 0.45, 0.86), (m - 0.84) / 0.16);
    }
    r_mult = 0.92 + m * 0.36;
  } else if (view.lens_mode < 5.5) {
    // TRUST lens (0=std, 1=guarded, 2=scoped_ledger, 3=wasm, 4=perm_gap, 5=!ND/unsafe, 6=vendor)
    let tc = mt.z;
    if (tc > 5.5) {
      base_col = vec3<f32>(0.38, 0.44, 0.54);
      alpha = 0.65;
    } else if (tc > 4.5) {
      base_col = vec3<f32>(0.98, 0.36, 0.42);
      r_mult = 1.38;
      alpha = 1.0;
    } else if (tc > 3.5) {
      base_col = vec3<f32>(0.98, 0.75, 0.14);
      r_mult = 1.28;
      alpha = 1.0;
    } else if (tc > 2.5) {
      base_col = vec3<f32>(0.16, 0.88, 0.98);
      r_mult = 1.42;
      alpha = 1.0;
    } else if (tc > 1.5) {
      base_col = vec3<f32>(0.76, 0.52, 0.99);
      r_mult = 1.24;
      alpha = 1.0;
    } else if (tc > 0.5) {
      base_col = vec3<f32>(0.20, 0.83, 0.60);
    } else {
      base_col = vec3<f32>(0.36, 0.46, 0.60);
      alpha = 0.72;
    }
  } else if (view.lens_mode < 6.5) {
    // CHURN lens (Git evolution & frontier velocity)
    let ch = clamp(mt.w, 0.0, 1.0);
    if (ch < 0.22) {
      base_col = mix(vec3<f32>(0.16, 0.20, 0.34), vec3<f32>(0.20, 0.48, 0.76), ch / 0.22);
      alpha = 0.62 + ch;
    } else if (ch < 0.58) {
      base_col = mix(vec3<f32>(0.20, 0.48, 0.76), vec3<f32>(0.22, 0.82, 0.96), (ch - 0.22) / 0.36);
    } else {
      base_col = mix(vec3<f32>(0.22, 0.82, 0.96), vec3<f32>(0.99, 0.64, 0.16), (ch - 0.58) / 0.42);
      r_mult = 1.0 + (ch - 0.58) * 0.85;
    }
  } else if (view.lens_mode < 7.5) {
    // CONSTRUCTIVE lens (em.x: -1 = Prop-only, 0..1 = data_computable ratio)
    if (em.x < -0.5) {
      base_col = vec3<f32>(0.62, 0.48, 0.96);
      alpha = 0.72;
    } else if (em.x >= 0.80) {
      base_col = vec3<f32>(0.20, 0.86, 0.62);
      r_mult = 1.18;
      alpha = 0.98;
    } else if (em.x >= 0.30) {
      base_col = vec3<f32>(0.22, 0.76, 0.97);
      r_mult = 1.05;
    } else {
      base_col = vec3<f32>(0.98, 0.72, 0.18);
      alpha = 0.86;
    }
  } else if (view.lens_mode < 8.5) {
    // SCOPE lens (em.y: 0=ungraded, 1=whole, 2=more_general, 3=clauses, 4=special_case, 5=conditional_on, 6=toy_model, 7=statement_only, 8=refutes)
    let sg = em.y;
    if (sg > 7.5) {
      base_col = vec3<f32>(0.76, 0.52, 0.99);
      r_mult = 1.35;
    } else if (sg > 5.5) {
      base_col = vec3<f32>(0.98, 0.38, 0.44);
      r_mult = 1.42;
      alpha = 1.0;
    } else if (sg > 4.5) {
      base_col = vec3<f32>(0.98, 0.75, 0.14);
      r_mult = 1.35;
      alpha = 1.0;
    } else if (sg > 2.5) {
      base_col = vec3<f32>(0.18, 0.84, 0.98);
      r_mult = 1.35;
      alpha = 1.0;
    } else if (sg > 0.5) {
      base_col = vec3<f32>(0.18, 0.86, 0.58);
      r_mult = 1.35;
      alpha = 1.0;
    } else {
      base_col = vec3<f32>(0.22, 0.28, 0.38);
      alpha = 0.32;
    }
  } else if (view.lens_mode < 9.5) {
    // KERNEL COST lens (em.z: normalized log2(elab_ms) or log2(expr_dag_nodes))
    let kc = clamp(em.z, 0.0, 1.0);
    if (kc < 0.28) {
      base_col = mix(vec3<f32>(0.14, 0.20, 0.34), vec3<f32>(0.14, 0.62, 0.74), kc / 0.28);
    } else if (kc < 0.62) {
      base_col = mix(vec3<f32>(0.14, 0.62, 0.74), vec3<f32>(0.99, 0.78, 0.22), (kc - 0.28) / 0.34);
    } else {
      base_col = mix(vec3<f32>(0.99, 0.78, 0.22), vec3<f32>(0.98, 0.34, 0.76), (kc - 0.62) / 0.38);
      r_mult = 1.08 + (kc - 0.62) * 0.85;
    }
  } else {
    // EMPIRICAL lens (em.w packs: emp_tier 0..3 + 8*has_citation_defect + 16*has_deep_dossier)
    let epk = u32(em.w + 0.5);
    let etier = epk & 3u;
    let has_cdef = (epk & 8u) != 0u;
    if (etier == 3u) {
      base_col = vec3<f32>(0.06, 0.88, 0.56);
      r_mult = 1.52;
      alpha = 1.0;
    } else if (etier == 2u) {
      base_col = select(vec3<f32>(0.88, 0.34, 0.94), vec3<f32>(0.99, 0.44, 0.36), has_cdef);
      r_mult = 1.32;
      alpha = 0.98;
    } else if (etier == 1u) {
      base_col = vec3<f32>(0.22, 0.78, 0.98);
      r_mult = 1.24;
      alpha = 0.95;
    } else {
      base_col = vec3<f32>(0.20, 0.26, 0.36);
      r_mult = 0.82;
      alpha = 0.24;
    }
  }

  let shape_boost = select(1.16, 1.0, shape_id == 0u);
  let base_rad = dyn_radii[iid];
  // Secondary orthogonal dimensionality: Declarations when sized by LOC/HUB, LOC when sized by DECLS
  let sec_dim = select(mt.y, mt.x, view.size_mode > 0.5 && view.size_mode < 1.5);
  var r_px = max(2.2, base_rad * r_mult * shape_boost * clamp(sqrt(view.zoom), 0.76, 2.35));

  if (view.has_search > 0.5) {
    if (is_match) {
      base_col = vec3<f32>(1.0, 1.0, 1.0);
      r_px = r_px * 1.38;
      alpha = 1.0;
    } else {
      alpha = 0.14;
    }
  }
  if (view.has_sel > 0.5) {
    if (is_focus) {
      base_col = vec3<f32>(1.0, 1.0, 1.0);
      r_px = r_px * 1.48;
      alpha = 1.0;
    } else if (cone > 0.5) {
      r_px = r_px * 1.12;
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
  out.decl_d = sec_dim;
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
  let edge = smoothstep(1.0, 0.74, d) * inner_mask;
  let rim = select(0.0, smoothstep(0.68, 0.90, d) * 0.35, sh != 0u && sh != 5u);
  let ring = select(0.0, smoothstep(0.56, 0.84, d) * (1.0 - smoothstep(0.84, 1.0, d)), in.pulse > 0.06);
  let halo = select(0.0, (1.0 - d) * 0.35 * in.heat, in.heat > 0.12);
  // Orthogonal secondary dimensionality (Declaration density / LOC mass):
  // - Luminous inner nucleus scales continuously with decl_d
  // - Dense high-declaration modules (decl_d >= 0.54) gain a crisp concentric double-shell ring
  let dd = clamp(in.decl_d, 0.0, 1.0);
  let core_glow = select(0.0, smoothstep(0.54, 0.10, d) * dd * dd * 0.58, sh != 5u);
  let has_shell = sh != 5u && dd > 0.54;
  let shell_groov = select(1.0, 1.0 - 0.46 * smoothstep(0.54, 0.65, d) * (1.0 - smoothstep(0.70, 0.80, d)), has_shell);
  let shell_hi = select(0.0, smoothstep(0.74, 0.88, d) * (1.0 - smoothstep(0.92, 1.0, d)) * ((dd - 0.54) / 0.46) * 0.55, has_shell);
  let body_col = in.col.rgb * shell_groov;
  let c = mix(body_col, vec3<f32>(0.84, 0.97, 1.0), clamp(ring * 0.95 + halo + rim + core_glow + shell_hi, 0.0, 1.0));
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
  tagsDocPromise = null,
  loadChronicle = null,
  onVerifyModule,
  onOpenSilicon,
  onOpenRiscv,
  onOpenDossier,
  onOpenInIndex,
  onOpenLiveFeed,
}) {
  const graphWasmUrl = assetUrl('/graph.wasm');
  const [res, tagsDoc, graphWasmMod] = await Promise.all([
    fetch('/graph.bin').then((r) => (r.ok ? r : fetch('/data/graph.bin'))),
    (tagsDocPromise
      ? Promise.resolve(tagsDocPromise).then((d) => d || { tags: [] })
      : fetch('/tags.json')
          .then((r) => (r.ok ? r : fetch('/data/tags.json')))
          .then((r) => (r.ok ? r.json() : { tags: [] })))
      .catch(() => ({ tags: [] })),
    (async () => {
      try {
        if (typeof WebAssembly.compileStreaming === 'function') {
          try {
            return await WebAssembly.compileStreaming(fetch(graphWasmUrl));
          } catch (_) {}
        }
        const r = await fetch(graphWasmUrl);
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

  const pplgVersion = dv.getUint32(4, true);
  const nodeCount = dv.getUint32(8, true);
  const edgeCount = dv.getUint32(12, true);
  const areaCount = dv.getUint32(16, true);
  const nodesOff = dv.getUint32(20, true);
  const edgesOff = dv.getUint32(24, true);
  const extOff = dv.getUint32(28, true);
  const hasPplgV2 =
    pplgVersion === 2 &&
    extOff >= edgesOff + edgeCount * 8 &&
    (extOff & 15) === 0 &&
    extOff + nodeCount * 16 + edgeCount * 4 <= bin.byteLength;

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
  const sizeGroupEl = el('graph-size-group');
  const legFootEl = el('ghud-leg-foot');
  const moreBtn = el('graph-more-toggle');
  const followBtn = el('graph-follow');
  const candidatesBtn = el('graph-candidates');
  const groupSelectEl = el('graph-group-select');
  const frontierBtn = el('graph-frontier');
  const deltaBtn = el('graph-delta-btn');
  const deltaBarEl = el('graph-delta-bar');
  const deltaPillsEl = el('graph-delta-pills');
  const deltaMetaEl = el('graph-delta-meta');
  const deltaExitBtn = el('graph-delta-exit');
  let showCandidates = false;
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
  const outEdgesByNode = Array.from({ length: nodeCount }, () => []);
  const inEdgesByNode = Array.from({ length: nodeCount }, () => []);
  const areaIds = new Uint16Array(nodeCount);
  const nodeFlags = new Uint16Array(nodeCount);
  const nodeRadii = new Float32Array(nodeCount);

  // PPLG v2 per-node (16B) & per-edge (4B) metadata tables
  const nodeConstrPct = new Uint8Array(nodeCount).fill(255);
  const nodeAxiomMask = new Uint8Array(nodeCount);
  const nodeScopeGrade = new Uint8Array(nodeCount);
  const nodeEmpTier = new Uint8Array(nodeCount);
  const nodeHasRefut = new Uint8Array(nodeCount);
  const nodeCitDefect = new Uint8Array(nodeCount);
  const nodeBridgeTier = new Uint8Array(nodeCount);
  const nodeArtic = new Uint8Array(nodeCount);
  const nodeHasDossier = new Uint8Array(nodeCount);
  const nodeElabMs = new Uint32Array(nodeCount);
  const nodeDagNodes = new Uint32Array(nodeCount);
  const nodeNanodaKb = new Uint16Array(nodeCount);
  const nodePagerankQ16 = new Uint16Array(nodeCount);
  const edgeKindArr = new Uint8Array(edgeCount);
  const edgeConstUses = new Uint16Array(edgeCount);
  const edgeExtU32 = new Uint32Array(Math.max(1, edgeCount));
  const extMetaF32 = new Float32Array(nodeCount * 4);
  const b3VerifiedIds = new Set();
  const bCandidateIds = new Set();
  const e3NodeIds = new Set();
  const e2CandEdgeIds = [];
  const e3EdgeIds = [];

  for (let i = 0; i < nodeCount; i++) {
    const packed = nodeU32[i * 4 + 2];
    areaIds[i] = packed & 0xffff;
    nodeFlags[i] = (packed >>> 16) & 0xffff;
    nodeRadii[i] = nodeF32[i * 4 + 3];
  }
  if (hasPplgV2) {
    let maxElab = 1;
    let maxDag = 1;
    for (let i = 0; i < nodeCount; i++) {
      const o = extOff + i * 16;
      nodeConstrPct[i] = dv.getUint8(o);
      nodeAxiomMask[i] = dv.getUint8(o + 1);
      const sp = dv.getUint8(o + 2);
      const bp = dv.getUint8(o + 3);
      nodeScopeGrade[i] = sp & 0x0f;
      nodeEmpTier[i] = (sp >>> 4) & 0x03;
      nodeHasRefut[i] = (sp >>> 6) & 1;
      nodeCitDefect[i] = (sp >>> 7) & 1;
      nodeBridgeTier[i] = bp & 0x07;
      nodeArtic[i] = (bp >>> 4) & 1;
      nodeHasDossier[i] = (bp >>> 7) & 1;
      nodeElabMs[i] = dv.getUint32(o + 4, true);
      nodeDagNodes[i] = dv.getUint32(o + 8, true);
      nodeNanodaKb[i] = dv.getUint16(o + 12, true);
      nodePagerankQ16[i] = dv.getUint16(o + 14, true);
      if (nodeElabMs[i] > maxElab) maxElab = nodeElabMs[i];
      if (nodeDagNodes[i] > maxDag) maxDag = nodeDagNodes[i];
      if (nodeBridgeTier[i] === 4) b3VerifiedIds.add(i);
      else if (nodeBridgeTier[i] >= 1 && nodeBridgeTier[i] <= 3) bCandidateIds.add(i);
      if (nodeEmpTier[i] === 3) e3NodeIds.add(i);
    }
    const logElabDen = Math.max(1, Math.log2(maxElab + 10));
    const logDagDen = Math.max(1, Math.log2(maxDag + 10));
    for (let i = 0; i < nodeCount; i++) {
      const cPct = nodeConstrPct[i];
      extMetaF32[i * 4] = cPct === 255 ? -1.0 : cPct / 100.0;
      extMetaF32[i * 4 + 1] = nodeScopeGrade[i];
      const costVal = nodeElabMs[i] > 0
        ? Math.log2(nodeElabMs[i] + 1) / logElabDen
        : Math.log2(nodeDagNodes[i] + 1) / logDagDen;
      extMetaF32[i * 4 + 2] = Math.max(0, Math.min(1, costVal));
      extMetaF32[i * 4 + 3] =
        (nodeEmpTier[i] & 3) |
        (nodeCitDefect[i] ? 8 : 0) |
        (nodeHasDossier[i] ? 16 : 0);
    }
    const edgeExtOff = extOff + nodeCount * 16;
    for (let i = 0; i < edgeCount; i++) {
      const eo = edgeExtOff + i * 4;
      const cu = dv.getUint16(eo, true);
      const ek = dv.getUint8(eo + 2);
      const tu = dv.getUint8(eo + 3);
      edgeConstUses[i] = cu;
      edgeKindArr[i] = ek;
      edgeExtU32[i] = ((tu & 255) << 24) | ((ek & 255) << 16) | (cu & 65535);
      if (ek === EDGE_KIND_EMPIRICAL_VALIDATES) e3EdgeIds.push(i);
      else if (ek === EDGE_KIND_EMPIRICAL_CANDIDATE) e2CandEdgeIds.push(i);
    }
  }
  for (let i = 0; i < edgeCount; i++) {
    // Candidate edges (kind >= 5) must NOT enter CSR adjacency / topological depth / taint BFS
    if (edgeKindArr[i] >= EDGE_KIND_BRIDGE_CANDIDATE) continue;
    const s = edgesU32[i * 2];
    const d = edgesU32[i * 2 + 1];
    outAdj[s].push(d);
    inAdj[d].push(s);
    const tu = (edgeExtU32[i] >>> 24) & 255;
    outEdgesByNode[s].push({ target: d, kind: edgeKindArr[i], constUses: edgeConstUses[i], typeUses: tu });
    inEdgesByNode[d].push({ target: s, kind: edgeKindArr[i], constUses: edgeConstUses[i], typeUses: tu });
  }

  const pathToId = new Map();
  const suffixToId = new Map();
  const resolvedModCache = new Map();
  const nodePaths = new Array(nodeCount);
  for (let i = 0; i < rows.length && i < nodeCount; i++) {
    const p = rows[i].path;
    nodePaths[i] = p;
    pathToId.set(p, i);
    // Index trailing dot-separated suffixes once for O(1) resolution without linear scans
    let dot = p.indexOf('.');
    while (dot >= 0) {
      const suf = p.slice(dot + 1);
      if (suf && !suffixToId.has(suf)) suffixToId.set(suf, i);
      dot = p.indexOf('.', dot + 1);
    }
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
  // Hierarchical Sub-Sectors + Rich Dimensional Metrics (LOC, Decls, Trust, Churn)
  // =========================================================================
  const areaNames = new Map((meta?.areas || []).map((a) => [a.id, a.name]));
  const subSectorOfNode = new Uint16Array(nodeCount);
  const subSectorMeta = []; // [{ id, aid, areaName, label, isSub, count, a0, span, ang }]
  const parentSectorMeta = []; // [{ aid, name, count, a0, span, ang, hasSubs }]
  {
    const byArea = new Map();
    for (let i = 0; i < nodeCount; i++) {
      const aid = areaIds[i];
      if (!byArea.has(aid)) byArea.set(aid, []);
      byArea.get(aid).push(i);
    }
    const orderedAreaIds = [...byArea.keys()].sort((a, b) => (byArea.get(b)?.length || 0) - (byArea.get(a)?.length || 0));
    const subGroupsByArea = []; // [{ aid, areaName, total, groups: [{ key, label, members, isSub }] }]
    let totalSubSlots = 0;
    const MAX_SUB_SLOTS = 64;

    for (const aid of orderedAreaIds) {
      const mems = byArea.get(aid) || [];
      const areaName = (areaNames.get(aid) || `Area ${aid}`).replace('vendor/', '');
      const canSplit = mems.length >= 65 && !areaName.includes('vendor') && areaName !== 'Algebra' && areaName !== 'Geometry';
      if (!canSplit) {
        subGroupsByArea.push({
          aid,
          areaName,
          total: mems.length,
          groups: [{ key: areaName, label: areaName.toUpperCase(), members: mems, isSub: false }],
        });
        totalSubSlots += 1;
        continue;
      }
      const buckets = new Map();
      for (const id of mems) {
        const p = rows[id]?.path || '';
        const parts = p.split('.');
        let subKey = `${areaName}.(core)`;
        if (parts[0] === 'PhysProof' && parts.length >= 4) {
          if (parts[1] === 'Physics' && parts[2] === 'QFT' && parts.length >= 5) {
            subKey = `Physics.QFT.${parts[3]}`;
          } else {
            subKey = `${parts[1]}.${parts[2]}`;
          }
        }
        if (!buckets.has(subKey)) buckets.set(subKey, []);
        buckets.get(subKey).push(id);
      }
      const major = [];
      const misc = [];
      const sortedSubs = [...buckets.entries()].sort((a, b) => b[1].length - a[1].length);
      for (const [k, arr] of sortedSubs) {
        if (arr.length >= 9 && major.length < 11) {
          const shortLbl =
            SUBSECTOR_SHORT[k] ||
            (k.endsWith('.(core)') ? `${areaName.slice(0, 3).toUpperCase()}·CORE` : k.split('.').slice(-1)[0].slice(0, 10).toUpperCase());
          major.push({ key: k, label: shortLbl, members: arr, isSub: true });
        } else {
          for (const id of arr) misc.push(id);
        }
      }
      if (misc.length > 0) {
        major.push({
          key: `${areaName}.Other`,
          label: `${areaName.slice(0, 3).toUpperCase()}·MISC`,
          members: misc,
          isSub: major.length > 0,
        });
      }
      if (major.length <= 1) {
        subGroupsByArea.push({
          aid,
          areaName,
          total: mems.length,
          groups: [{ key: areaName, label: areaName.toUpperCase(), members: mems, isSub: false }],
        });
        totalSubSlots += 1;
      } else {
        subGroupsByArea.push({ aid, areaName, total: mems.length, groups: major });
        totalSubSlots += major.length;
      }
    }

    // Cap to MAX_SUB_SLOTS if future corpus ever grows past 64 sub-sectors
    while (totalSubSlots > MAX_SUB_SLOTS) {
      const biggest = subGroupsByArea.find((a) => a.groups.length > 2);
      if (!biggest) break;
      const tail = biggest.groups.pop();
      biggest.groups[biggest.groups.length - 1].members.push(...tail.members);
      totalSubSlots--;
    }

    const domainGap = 0.042;
    const subGap = 0.014;
    const totalDomainGaps = subGroupsByArea.length * domainGap;
    let totalSubGaps = 0;
    for (const a of subGroupsByArea) totalSubGaps += Math.max(0, a.groups.length - 1) * subGap;
    const usableTau = Math.max(0.8, Math.PI * 2 - totalDomainGaps - totalSubGaps);
    const weightSum = subGroupsByArea.reduce(
      (acc, a) => acc + a.groups.reduce((s, g) => s + Math.max(6, g.members.length), 0),
      0
    ) || 1;

    let angCursor = -Math.PI * 0.5;
    let sid = 0;
    for (const a of subGroupsByArea) {
      const domStart = angCursor;
      for (let gi = 0; gi < a.groups.length; gi++) {
        const g = a.groups[gi];
        const span = (usableTau * Math.max(6, g.members.length)) / weightSum;
        const a0 = angCursor;
        const mid = a0 + span * 0.5;
        subSectorMeta.push({
          id: sid,
          aid: a.aid,
          areaName: a.areaName.toUpperCase(),
          label: g.label,
          isSub: g.isSub,
          count: g.members.length,
          a0,
          span,
          ang: mid,
        });
        for (const nid of g.members) subSectorOfNode[nid] = sid;
        sid++;
        angCursor += span + (gi < a.groups.length - 1 ? subGap : 0);
      }
      const domSpan = angCursor - domStart;
      if (a.total >= 8) {
        parentSectorMeta.push({
          aid: a.aid,
          name: a.areaName.toUpperCase(),
          count: a.total,
          a0: domStart,
          span: domSpan,
          ang: domStart + domSpan * 0.5,
          hasSubs: a.groups.length > 1,
        });
      }
      angCursor += domainGap;
    }
  }

  // Per-node quantitative metrics buffer for GPU shaders & Canvas2D:
  // [0] loc_norm (0..1), [1] decl_norm (0..1), [2] trust_class (0..6), [3] churn_norm (0..1)
  const metricsF32 = new Float32Array(nodeCount * 4);
  let maxLocVal = 100;
  let maxDeclVal = 20;
  let maxCommitsVal = 4;
  for (let i = 0; i < nodeCount; i++) {
    const r = rows[i];
    if (!r) continue;
    if ((r.loc || 0) > maxLocVal) maxLocVal = r.loc;
    if ((r.decls || 0) > maxDeclVal) maxDeclVal = r.decls;
    if ((r.commits || 1) > maxCommitsVal) maxCommitsVal = r.commits;
  }
  const logLocMin = Math.log2(16);
  const logLocSpan = Math.max(1, Math.log2(maxLocVal + 8) - logLocMin);
  const logDeclDen = Math.max(1, Math.log2(maxDeclVal + 2));
  const logCommitDen = Math.max(1, Math.log2(maxCommitsVal + 1));

  function rebuildMetricsAndTrust() {
    for (let i = 0; i < nodeCount; i++) {
      const r = rows[i];
      const loc = r?.loc || 0;
      const decls = r?.decls || 0;
      const commits = r?.commits || 1;
      const age = typeof r?.age === 'number' ? r.age : 90;
      const fl = r?.flags || 0;
      const gfl = nodeFlags[i];

      const locNorm = Math.max(0, Math.min(1, (Math.log2(Math.max(16, loc + 8)) - logLocMin) / logLocSpan));
      const declNorm = Math.max(0, Math.min(1, Math.log2(decls + 1) / logDeclDen));

      // trust_class: 0=std, 1=guarded, 2=scoped_ledger, 3=wasm, 4=perm_gap, 5=!ND/unsafe, 6=vendor
      let tClass = 0;
      if (gfl & FLAG_VENDOR) tClass = 6;
      else if (fl & (FLAG_ND | FLAG_UNSAFE)) tClass = 5;
      else if (fl & FLAG_PERM_GAP) tClass = 4;
      else if (proofMap && proofMap.has(r?.path)) tClass = 3;
      else if (fl & 512) tClass = 2; // FLAG_SCOPED
      else if (fl & FLAG_GUARDED) tClass = 1;

      const cBase = Math.log2(commits) / logCommitDen;
      const recBoost = age <= 3 ? 0.32 : age <= 14 ? 0.16 : age <= 30 ? 0.06 : 0;
      const churnNorm = Math.max(0, Math.min(1, cBase * 0.78 + recBoost));

      metricsF32[i * 4] = locNorm;
      metricsF32[i * 4 + 1] = declNorm;
      metricsF32[i * 4 + 2] = tClass;
      metricsF32[i * 4 + 3] = churnNorm;
    }
  }
  rebuildMetricsAndTrust();

  let sizeMode = SIZE_LOC;
  let radiiDirty = true;
  let metricsDirty = true;
  function computeNodeRadii(mode) {
    for (let i = 0; i < nodeCount; i++) {
      const r = rows[i];
      if (mode === SIZE_DECLS) {
        const d = r?.decls || 0;
        nodeRadii[i] = Math.min(16.0, Math.max(2.2, 1.35 + 0.82 * Math.pow(Math.max(1, d), 0.46)));
      } else if (mode === SIZE_HUB) {
        const deg = inAdj[i].length;
        nodeRadii[i] = Math.min(16.0, Math.max(2.3, 2.1 + 1.85 * Math.sqrt(deg)));
      } else if (mode === SIZE_COST) {
        const cn = extMetaF32[i * 4 + 2];
        nodeRadii[i] = Math.min(16.0, Math.max(2.3, 2.2 + 12.2 * Math.pow(cn, 1.35)));
      } else {
        // Default perceptual LOC mass curve: 179 LOC -> 4.8px, 1000 LOC -> 9.0px, 3000+ LOC -> 14..16px
        const loc = r?.loc || 0;
        nodeRadii[i] = Math.min(16.0, Math.max(2.1, 0.85 + 0.42 * Math.pow(Math.max(1, loc), 0.43)));
      }
    }
    if (graphWasm && typeof graphWasm.radii_ptr === 'function') {
      new Float32Array(graphWasm.memory.buffer, graphWasm.radii_ptr(), nodeCount).set(nodeRadii);
    }
    radiiDirty = true;
  }
  computeNodeRadii(SIZE_LOC);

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
  let pillarsXY;
  let scaleXY;
  let maxLayer = 1;
  let maxBlast = 1;
  let topCulpritId = -1;
  let projectTotal = 0;
  let transPureTotal = 0;
  let taintedTotal = 0;

  if (graphWasm) {
    const agesU16 = new Uint16Array(graphWasm.memory.buffer, graphWasm.age_days_ptr(), nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const a = typeof rows[i]?.age === 'number'
        ? rows[i].age
        : rows[i]?.ageStr === '0d' ? 0 : rows[i]?.ageStr?.endsWith('d') ? parseInt(rows[i].ageStr, 10) : 90;
      agesU16[i] = Number.isFinite(a) ? Math.min(65535, Math.max(0, a)) : 90;
    }
    if (typeof graphWasm.loc_ptr === 'function') {
      const locU32 = new Uint32Array(graphWasm.memory.buffer, graphWasm.loc_ptr(), nodeCount);
      const declU16 = new Uint16Array(graphWasm.memory.buffer, graphWasm.decls_ptr(), nodeCount);
      const pMask = new Uint8Array(graphWasm.memory.buffer, graphWasm.pillar_mask_ptr(), nodeCount);
      const subU16 = new Uint16Array(graphWasm.memory.buffer, graphWasm.sub_sector_ptr(), nodeCount);
      const sbF32 = new Float32Array(graphWasm.memory.buffer, graphWasm.sub_bounds_ptr(), 128);
      for (let i = 0; i < nodeCount; i++) {
        locU32[i] = Math.max(1, rows[i]?.loc || 1);
        declU16[i] = Math.min(65535, rows[i]?.decls || 0);
        pMask[i] = pillarIds.has(i) || ((rows[i]?.flags || 0) & FLAG_PILLAR) ? 1 : 0;
        subU16[i] = subSectorOfNode[i];
      }
      for (let s = 0; s < subSectorMeta.length && s < 64; s++) {
        sbF32[s * 2] = subSectorMeta[s].a0;
        sbF32[s * 2 + 1] = subSectorMeta[s].span;
      }
      if (typeof graphWasm.radii_ptr === 'function') {
        new Float32Array(graphWasm.memory.buffer, graphWasm.radii_ptr(), nodeCount).set(nodeRadii);
      }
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
    if (sumU32[7] > 0) maxLocVal = sumU32[7];

    layerDepth = new Int32Array(graphWasm.memory.buffer, graphWasm.layer_depth_ptr(), nodeCount);
    transSorry = new Uint8Array(graphWasm.memory.buffer, graphWasm.trans_sorry_ptr(), nodeCount);
    transAxiom = new Uint8Array(graphWasm.memory.buffer, graphWasm.trans_axiom_ptr(), nodeCount);
    debtHop = new Int16Array(graphWasm.memory.buffer, graphWasm.debt_hop_ptr(), nodeCount);
    blastSize = new Uint16Array(graphWasm.memory.buffer, graphWasm.blast_size_ptr(), nodeCount);
    epistF32 = new Float32Array(graphWasm.memory.buffer, graphWasm.epist_f32_ptr(), nodeCount * 4);
    radialXY = new Float32Array(graphWasm.memory.buffer, graphWasm.radial_xy_ptr(), nodeCount * 2);
    layersXY = new Float32Array(graphWasm.memory.buffer, graphWasm.layers_xy_ptr(), nodeCount * 2);
    debtXY = new Float32Array(graphWasm.memory.buffer, graphWasm.debt_xy_ptr(), nodeCount * 2);
    pillarsXY = typeof graphWasm.pillars_xy_ptr === 'function'
      ? new Float32Array(graphWasm.memory.buffer, graphWasm.pillars_xy_ptr(), nodeCount * 2)
      : radialXY;
    scaleXY = typeof graphWasm.scale_xy_ptr === 'function'
      ? new Float32Array(graphWasm.memory.buffer, graphWasm.scale_xy_ptr(), nodeCount * 2)
      : radialXY;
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
    pillarsXY = new Float32Array(radialXY);
    scaleXY = new Float32Array(nodeCount * 2);
    const lMin = Math.log2(12);
    const lSpan = Math.max(1, Math.log2(maxLocVal + 8) - lMin);
    for (let i = 0; i < nodeCount; i++) {
      scaleXY[i * 2] = -1.04 + (2.08 * layerDepth[i]) / Math.max(1, maxLayer);
      scaleXY[i * 2 + 1] = -0.82 + 1.66 * Math.min(1, Math.max(0, (Math.log2((rows[i]?.loc || 4) + 8) - lMin) / lSpan));
    }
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

  // Sector metadata for RADIAL outer arc + sub-sector labels (computed cleanly from hierarchical subSectorMeta)
  const areaSectorLabels = parentSectorMeta.map((p) => ({
    aid: p.aid,
    name: p.name,
    count: p.count,
    a0: p.a0,
    span: p.span,
    ang: p.ang,
    hasSubs: p.hasSubs,
    r: p.hasSubs ? 1.13 : 1.07,
  }));

  const layouts = [radialXY, layersXY, debtXY, pillarsXY, scaleXY];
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

  // Orthogonal geometric shape dimension (6 shapes), domain group filter, open-frontier isolate & Milestone DELTA
  let activeShapeFilter = -1; // -1 = all, 0..5 = isolate shape
  let activeGroupFilter = ''; // '' = all, 'pillars' = PP-XXXX pillars, or String(areaId)
  let frontierOnly = false;
  let customIsolateSet = null; // { label: string, ids: Set<number> } | null
  let deltaChronicle = null;
  let deltaMilestone = null;
  const deltaRoleById = new Map(); // nodeId -> 'dual' | 'added' | 'b3' | 'e3' | 'fix' | 'gate'
  let deltaGhostEdges = []; // Array<{ s: number, d: number, toGate: boolean }>

  function isFrontierNode(i) {
    const gFlags = nodeFlags[i];
    const rFlags = rows[i]?.flags || 0;
    return Boolean(
      (gFlags & (FLAG_SORRY | FLAG_AXIOM)) ||
      (rFlags & (FLAG_PERM_GAP | FLAG_ND | FLAG_UNSAFE))
    );
  }

  function matchesActiveFilters(i) {
    const hasQuery = Boolean(searchInput?.value?.trim());
    if (hasQuery && !searchMatchMask[i]) return false;
    if (customIsolateSet && !customIsolateSet.ids.has(i)) return false;
    if (activeShapeFilter >= 0 && nodeShapes[i] !== activeShapeFilter) return false;
    if (frontierOnly && !isFrontierNode(i)) return false;
    if (activeGroupFilter) {
      if (activeGroupFilter === 'pillars') {
        if (!pillarIds.has(i) && !((rows[i]?.flags || 0) & FLAG_PILLAR)) return false;
      } else if (String(areaIds[i]) !== activeGroupFilter) {
        return false;
      }
    }
    return true;
  }

  function refreshFlagBits() {
    const anyFilter =
      Boolean(searchInput?.value?.trim()) ||
      activeShapeFilter >= 0 ||
      frontierOnly ||
      Boolean(activeGroupFilter) ||
      Boolean(customIsolateSet);
    const inDeltaDim = Boolean(deltaMilestone) && !anyFilter;
    hasSearch = anyFilter || inDeltaDim;
    let matchCount = 0;
    for (let i = 0; i < nodeCount; i++) {
      let bits = (nodeShapes[i] & 7) << 3;
      if (i === selectedId) bits |= 1;
      const isMatch = anyFilter ? matchesActiveFilters(i) : false;
      if (isMatch) {
        bits |= 2;
        matchCount++;
      }
      if (pillarIds.has(i)) bits |= 4;
      if (siliconDirectIds.has(i)) bits |= 64;
      else if (siliconConeIds.has(i)) bits |= 128;
      stateF32[i * 4 + 2] = bits;
    }
    if (searchCntEl) {
      if (customIsolateSet) searchCntEl.textContent = `${customIsolateSet.label}`;
      else searchCntEl.textContent = anyFilter ? `${matchCount}` : '';
    }
    stateDirty = true;
    return matchCount;
  }

  function frameNodeIdSet(idSet) {
    if (!idSet || idSet.size === 0) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let cnt = 0;
    const src = targetPos || curPos;
    for (const i of idSet) {
      if (i < 0 || i >= nodeCount) continue;
      const x = src[i * 2];
      const y = src[i * 2 + 1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      cnt++;
    }
    if (cnt === 0) return;
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const spanX = Math.max(0.24, maxX - minX);
    const spanY = Math.max(0.24, maxY - minY);
    const rect = canvas.getBoundingClientRect();
    const aspect = Math.max(0.4, (rect.width || 1000) / Math.max(1, rect.height || 700));
    const zx = (1.45 * aspect) / spanX;
    const zy = 1.35 / spanY;
    const z = Math.max(0.75, Math.min(3.6, Math.min(zx, zy)));
    camTarget = { panX: -cx, panY: -cy + 0.04 / z, zoom: z };
  }

  const GATE_TARGETS = [
    'PhysProof.Omnibus',
    'PhysProof.Meta.HeadlineScopeLedger',
    'PhysProof.Meta.TagRegistry',
    'PhysProof.Meta.RootGates',
  ];

  function rebuildDeltaConstellation() {
    deltaRoleById.clear();
    deltaGhostEdges = [];
    if (!deltaMilestone) return;

    const tm = deltaMilestone.touched_modules || {};
    const addRole = (list, role) => {
      for (const p of list || []) {
        const id = resolveModuleId(p);
        if (id >= 0 && !deltaRoleById.has(id)) deltaRoleById.set(id, role);
      }
    };
    // Highest visual priority first: Dual B3+E3 > New > B3 > E3 > Fix > Root Gates
    addRole(tm.dual_b3_e3, 'dual');
    addRole(tm.added, 'added');
    addRole(tm.b3_promoted, 'b3');
    addRole(tm.e3_promoted, 'e3');
    addRole(tm.refactored_or_repaired, 'fix');
    addRole(tm.root_gates, 'gate');

    // Resolve gate target IDs so we trace dependency cone into Omnibus/HeadlineScopeLedger/TagRegistry/RootGates
    const gateIds = new Set();
    for (const gp of GATE_TARGETS) {
      const gid = resolveModuleId(gp);
      if (gid >= 0) {
        gateIds.add(gid);
        if (!deltaRoleById.has(gid)) deltaRoleById.set(gid, 'gate');
      }
    }

    // Collect direct edges between touched modules + 1-2 hop amber ghost arcs into root gates
    const seenEdge = new Set();
    const pushGhost = (s, d, toGate) => {
      if (s === d) return;
      const k = s * 65536 + d;
      if (seenEdge.has(k)) return;
      seenEdge.add(k);
      deltaGhostEdges.push({ s, d, toGate });
    };

    const touchedIds = Array.from(deltaRoleById.keys());
    const touchedCore = touchedIds.filter((id) => deltaRoleById.get(id) !== 'gate');
    // Reverse adjacency: inAdj[dst] are modules `src` that import `dst` (downstream toward Omnibus/RootGates)
    for (const id of touchedIds) {
      for (const dn of inAdj[id] || []) {
        if (deltaRoleById.has(dn)) {
          pushGhost(dn, id, gateIds.has(dn));
        }
      }
    }
    // Trace shortest downstream path (up to 3 hops) from each core touched module into any RootGate/Omnibus
    for (const startId of touchedCore) {
      const prev = new Map([[startId, -1]]);
      const q = [startId];
      let foundGate = -1;
      let depth = 0;
      while (q.length && depth < 3 && foundGate < 0) {
        const levelLen = q.length;
        for (let k = 0; k < levelLen; k++) {
          const cur = q.shift();
          for (const dn of inAdj[cur] || []) {
            if (prev.has(dn)) continue;
            prev.set(dn, cur);
            if (gateIds.has(dn)) {
              foundGate = dn;
              break;
            }
            q.push(dn);
          }
          if (foundGate >= 0) break;
        }
        depth++;
      }
      if (foundGate >= 0) {
        let cur = foundGate;
        while (cur >= 0) {
          const p = prev.get(cur);
          if (p >= 0) pushGhost(cur, p, true);
          cur = p;
        }
      }
    }
  }

  function renderDeltaScrubber() {
    if (!deltaBarEl || !deltaPillsEl) return;
    const active = Boolean(deltaMilestone);
    deltaBarEl.hidden = !active;
    if (deltaBtn) {
      deltaBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      deltaBtn.classList.toggle('active', active);
    }
    if (!active || !deltaChronicle?.milestones) return;

    // Chronological left-to-right scrubber: Wave 1/2 -> Metadata v2 -> Phase 1.5 -> Phase 2 -> Phase 3 -> Phase 4
    const chrono = deltaChronicle.milestones.slice().reverse();
    const frag = document.createDocumentFragment();
    for (const m of chrono) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = m.id === deltaMilestone.id ? 'fbtn active' : 'fbtn';
      b.textContent = m.short_label;
      b.title = `${m.short_label}: ${m.title}`;
      b.addEventListener('click', () => applyDeltaMilestone(m.id, true));
      frag.appendChild(b);
    }
    deltaPillsEl.replaceChildren(frag);
    if (deltaMetaEl) {
      deltaMetaEl.textContent = `${deltaMilestone.short_label} · ${deltaRoleById.size} nodes · ${deltaGhostEdges.length} ghost arcs → RootGates`;
    }
  }

  function applyDeltaMilestone(msId, frameConstellation = true) {
    const list = deltaChronicle?.milestones || [];
    if (!list.length) return;
    const target = list.find((m) => m.id === msId) || list[0];
    customIsolateSet = null;
    deltaMilestone = target;
    rebuildDeltaConstellation();
    renderDeltaScrubber();
    refreshFlagBits();
    if (frameConstellation && deltaRoleById.size > 0) {
      frameNodeIdSet(new Set(deltaRoleById.keys()));
    }
    lastOverlayTs = 0;
  }

  function clearDeltaMode() {
    if (!deltaMilestone && !customIsolateSet) return;
    deltaMilestone = null;
    customIsolateSet = null;
    deltaRoleById.clear();
    deltaGhostEdges = [];
    renderDeltaScrubber();
    refreshFlagBits();
    lastOverlayTs = 0;
  }

  async function ensureDeltaChronicle(providedDoc = null) {
    if (providedDoc?.milestones) {
      deltaChronicle = providedDoc;
      return deltaChronicle;
    }
    if (deltaChronicle?.milestones) return deltaChronicle;
    try {
      const doc = loadChronicle
        ? await loadChronicle()
        : await fetch('/chronicle.json')
            .then((r) => (r.ok ? r : fetch('/data/chronicle.json')))
            .then((r) => (r.ok ? r.json() : null));
      if (doc?.milestones) deltaChronicle = doc;
    } catch (_) {}
    return deltaChronicle;
  }

  function frameMatchingNodes() {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let cnt = 0;
    const src = targetPos || curPos;
    for (let i = 0; i < nodeCount; i++) {
      if ((stateF32[i * 4 + 2] & 2) === 0) continue;
      const x = src[i * 2];
      const y = src[i * 2 + 1];
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      cnt++;
    }
    if (cnt === 0) return;
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const spanX = Math.max(0.18, maxX - minX);
    const spanY = Math.max(0.18, maxY - minY);
    const rect = canvas.getBoundingClientRect();
    const aspect = Math.max(0.4, (rect.width || 1000) / Math.max(1, rect.height || 700));
    const zx = (1.55 * aspect) / spanX;
    const zy = 1.45 / spanY;
    const z = Math.max(0.75, Math.min(4.8, Math.min(zx, zy)));
    camTarget = { panX: -cx, panY: -cy + 0.04 / z, zoom: z };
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
    if (idx === LAYOUT_LAYERS || idx === LAYOUT_SCALE) {
      const fitX = aspect / 1.38;
      const fitY = 0.84;
      return { panX: idx === LAYOUT_LAYERS ? -0.02 : 0, panY: panYBias, zoom: Math.max(0.32, Math.min(fitX, fitY)) };
    }
    const fitX = aspect < 0.85 ? aspect / 1.48 : aspect / 1.28;
    const fitY = idx === LAYOUT_DEBT || idx === LAYOUT_PILLARS ? 0.78 : 0.75;
    return { panX: 0, panY: panYBias, zoom: Math.max(0.28, Math.min(fitX, fitY)) };
  }

  // Replay scrubber state
  let isPlaying = false;
  const SPEEDS = [1, 2, 4, 8];
  let speedIdx = 1; // default 2x
  let replayCursor = -1;
  let lastReplayStepTs = 0;
  let liveStreamActive = false;

  // Smart O(1) memoized module path resolver (caches both hits and -1 misses; zero Proxy/linear scans)
  function resolveModuleId(modPath) {
    if (!modPath) return -1;
    const cached = resolvedModCache.get(modPath);
    if (cached !== undefined) return cached;
    let id = pathToId.get(modPath);
    if (id == null) {
      const cleaned = modPath.replace(/\.lean$/i, '').replace(/[\\/]/g, '.');
      id = pathToId.get(cleaned);
      if (id == null) id = suffixToId.get(cleaned);
    }
    const res = id != null ? id : -1;
    if (resolvedModCache.size < 8192) resolvedModCache.set(modPath, res);
    return res;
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
      sPill.textContent = `B3 SILICON · ${silInfo.label.toUpperCase()}`;
      blastRow.appendChild(sPill);
    } else if (hasPplgV2 && nodeBridgeTier[id] >= 1 && nodeBridgeTier[id] <= 3) {
      const bLbl = ['', 'B1', 'B2a', 'B2b'][nodeBridgeTier[id]];
      const cPill = document.createElement('span');
      cPill.className = 'badge c-pillar';
      cPill.textContent = `${bLbl} CANDIDATE BRIDGE`;
      blastRow.appendChild(cPill);
    }
    if (hasPplgV2 && nodeEmpTier[id] > 0) {
      const ePill = document.createElement('span');
      const et = nodeEmpTier[id];
      ePill.className = `badge ${et === 3 ? 'c-pure' : et === 2 ? 'c-pillar' : 'badge-live'}`;
      ePill.textContent = et === 3 ? 'E3 KERNEL-DISCHARGED' : et === 2 ? 'E2 VALIDATION LINKED' : 'E1 INDIRECT/BENCHMARK';
      blastRow.appendChild(ePill);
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

    // Expandable "Why connected?" Semantic Edge Inspector (imports, dependents & silicon rationale)
    const outList = outEdgesByNode[id] || [];
    const inList = inEdgesByNode[id] || [];
    if (outList.length || inList.length || silInfo) {
      const edgeWeight = (e) =>
        (e.kind === EDGE_KIND_BRIDGE_VERIFIED ? 100000 : e.kind === EDGE_KIND_EMPIRICAL_VALIDATES ? 90000 : 0) +
        (e.kind === EDGE_KIND_TYPE_INTERFACE || e.typeUses > 0 ? 10000 : 0) +
        (e.constUses || 0);
      const edgeRationale = (e) => {
        if (e.kind === EDGE_KIND_BRIDGE_VERIFIED) return { txt: 'B3 BRIDGE', cls: 'c-live' };
        if (e.kind === EDGE_KIND_EMPIRICAL_VALIDATES) return { txt: 'E3 VALIDATES', cls: 'c-pure' };
        if (e.kind === EDGE_KIND_TYPE_INTERFACE || e.typeUses > 0) {
          return { txt: `TYPE${e.constUses ? `·${e.constUses}u` : ''}`, cls: 'c-pillar' };
        }
        if (e.constUses > 0) return { txt: `PROOF·${e.constUses}u`, cls: '' };
        return { txt: 'IMPORT', cls: '' };
      };

      const whyBox = document.createElement('details');
      whyBox.className = 'g-why-box';
      const whySum = document.createElement('summary');
      whySum.className = 'g-why-sum';
      whySum.textContent = `WHY CONNECTED? · ↑${outList.length} imports · ↓${inList.length} used by`;
      whyBox.appendChild(whySum);

      const whyBody = document.createElement('div');
      whyBody.className = 'g-why-body';
      if (silInfo) {
        const sbNote = document.createElement('div');
        sbNote.className = 'g-why-sil';
        sbNote.textContent = `B3 Silicon Bridge → ${silInfo.block} (${silInfo.label})`;
        whyBody.appendChild(sbNote);
      }
      const addDirGroup = (label, list) => {
        if (!list.length) return;
        const sec = document.createElement('div');
        sec.className = 'g-why-sec';
        const hdr = document.createElement('div');
        hdr.className = 'g-why-lbl';
        hdr.textContent = `${label} (${list.length})`;
        const wrap = document.createElement('div');
        wrap.className = 'g-why-list';
        const sorted = list.slice().sort((a, b) => edgeWeight(b) - edgeWeight(a));
        for (const e of sorted.slice(0, 8)) {
          const targetRow = rows[e.target];
          if (!targetRow) continue;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'g-why-chip';
          btn.title = `${targetRow.path} — click to jump in #graph`;
          const nm = document.createElement('span');
          nm.className = 'g-why-nm';
          nm.textContent = shortModName(targetRow.path);
          const rt = edgeRationale(e);
          const tag = document.createElement('span');
          tag.className = `g-why-tag ${rt.cls}`.trim();
          tag.textContent = rt.txt;
          btn.append(nm, tag);
          btn.addEventListener('click', () => flyToNode(e.target, 2.5, true));
          wrap.appendChild(btn);
        }
        if (sorted.length > 8) {
          const more = document.createElement('span');
          more.className = 'g-why-more';
          more.textContent = `+${sorted.length - 8} more`;
          wrap.appendChild(more);
        }
        sec.append(hdr, wrap);
        whyBody.appendChild(sec);
      };
      addDirGroup('UPSTREAM IMPORTS', outList);
      addDirGroup('DOWNSTREAM DEPENDENTS', inList);
      whyBox.appendChild(whyBody);
      frag.appendChild(whyBox);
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
      vb.textContent = `⚡ VERIFY KERNEL (${proof.key})`;
      vb.addEventListener('click', () => onVerifyModule(proof));
      actions.appendChild(vb);
    }
    if (onOpenDossier) {
      const db = document.createElement('button');
      db.type = 'button';
      db.className = 'btn btn-verify';
      db.textContent = hasPplgV2 && nodeHasDossier[id] ? '3-ZONE DOSSIER ★' : '3-ZONE DOSSIER';
      db.addEventListener('click', () => onOpenDossier(id));
      actions.appendChild(db);
    }
    if (silInfo && onOpenSilicon) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'btn btn-verify';
      sb.textContent = `SILICON (${silInfo.label})`;
      sb.addEventListener('click', () => onOpenSilicon(silInfo.block));
      actions.appendChild(sb);
    } else if (hasPplgV2 && nodeBridgeTier[id] >= 1 && nodeBridgeTier[id] <= 3 && onOpenRiscv) {
      const rb = document.createElement('button');
      rb.type = 'button';
      rb.className = 'btn';
      rb.textContent = 'RISC-V / OS BRIDGE ↗';
      rb.addEventListener('click', () => onOpenRiscv());
      actions.appendChild(rb);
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
  const vParamsF32 = new Float32Array(16);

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
    const idx =
      name === 'layers' ? LAYOUT_LAYERS
        : name === 'debt' ? LAYOUT_DEBT
          : name === 'pillars' ? LAYOUT_PILLARS
            : name === 'scale' ? LAYOUT_SCALE
              : LAYOUT_RADIAL;
    layoutMode = idx;
    targetPos = layouts[idx] || radialXY;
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

  function setSizeMetric(name) {
    const next =
      name === 'decls' ? SIZE_DECLS
        : name === 'hub' ? SIZE_HUB
          : name === 'cost' ? SIZE_COST
            : SIZE_LOC;
    sizeMode = next;
    computeNodeRadii(next);
    if (sizeGroupEl) {
      for (const b of sizeGroupEl.querySelectorAll('.fbtn')) {
        b.classList.toggle('active', b.dataset.sizeMetric === name);
      }
    }
    if (legFootEl) {
      legFootEl.textContent =
        next === SIZE_DECLS
          ? 'Diameter = declarations · Core/ring = LOC mass · Ring = live burst'
          : next === SIZE_HUB
            ? 'Diameter = import fan-in · Core/ring = declarations · Ring = live burst'
            : next === SIZE_COST
              ? 'Diameter = kernel cost (elab_ms / Expr DAG) · Solid Emerald = E3 · Solid Gold = B3'
              : 'Diameter = LOC mass · Core/ring = declarations · Ring = live burst';
    }
    lastOverlayTs = 0;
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
            : name === 'mass' ? LENS_MASS
              : name === 'trust' ? LENS_TRUST
                : name === 'churn' ? LENS_CHURN
                  : name === 'constructive' ? LENS_CONSTRUCTIVE
                    : name === 'scope' ? LENS_SCOPE
                      : name === 'cost' ? LENS_COST
                        : name === 'empirical' ? LENS_EMPIRICAL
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
              : lensMode === LENS_MASS
                ? 'COLOR · MASS LENS (LOC & DECLARATIONS)'
                : lensMode === LENS_TRUST
                  ? 'COLOR · TRUST SURFACE (GUARDS & SCOPE)'
                  : lensMode === LENS_CHURN
                    ? 'COLOR · CHURN LENS (GIT VELOCITY)'
                    : lensMode === LENS_CONSTRUCTIVE
                      ? 'COLOR · CONSTRUCTIVE (DATA VS PROP)'
                      : lensMode === LENS_SCOPE
                        ? 'COLOR · SCOPE LEDGER (HONEST GRADES)'
                        : lensMode === LENS_COST
                          ? 'COLOR · KERNEL COST (ELAB / EXPR DAG)'
                          : lensMode === LENS_EMPIRICAL
                            ? 'COLOR · EMPIRICAL TIERS (E0..E3)'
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
                  ['c-sorry', '⬡', 'B3 verified', `${b3VerifiedIds.size || siliconDirectIds.size} SoC Gold`],
                  ['c-pure', '●', 'proof cone', `${siliconConeIds.size} upstream`],
                  ['c-live', '┄', 'B1–B2 cand', `${bCandidateIds.size} opt-in`],
                  ['', '●', 'context', 'outside SoC cone'],
                ]
              : lensMode === LENS_MASS
                ? [
                    ['c-pillar', '●', '3k+ LOC', 'mega monolith'],
                    ['c-sorry', '●', '1k–3k LOC', 'heavy module'],
                    ['c-live', '●', '300–1k LOC', 'core theory'],
                    ['', '●', '<150 LOC', 'light helper'],
                  ]
                : lensMode === LENS_TRUST
                  ? [
                      ['c-live', '⬡', 'Wasm ⚡', 'nanoda_lib check'],
                      ['c-pure', '●', 'guarded', 'assert_pure_kernel'],
                      ['c-pillar', '●', 'scoped', 'HeadlineScopeLedger'],
                      ['c-ax', '■', '!ND / gap', 'compiler / perm gap'],
                    ]
                  : lensMode === LENS_CHURN
                    ? [
                        ['c-sorry', '●', 'hot frontier', '20+ rev / ≤3d'],
                        ['c-live', '●', 'active', '5–20 rev / ≤14d'],
                        ['c-pure', '●', 'evolving', '2–5 revisions'],
                        ['', '●', 'settled', 'stable bedrock'],
                      ]
                    : lensMode === LENS_CONSTRUCTIVE
                      ? [
                          ['c-pure', '●', '≥80% comp', 'extractable data'],
                          ['c-live', '●', '30–79%', 'mixed data'],
                          ['c-sorry', '●', '<30% comp', 'noncomputable'],
                          ['c-pillar', '●', 'Prop-only', 'pure theorem file'],
                        ]
                      : lensMode === LENS_SCOPE
                        ? [
                            ['c-pure', '●', 'whole / gen', 'full formalization'],
                            ['c-live', '●', 'clauses / spec', 'partial / special'],
                            ['c-sorry', '●', 'conditional', 'explicit hyps'],
                            ['c-ax', '●', 'toy / stmt', 'C4 E3-ceiling'],
                          ]
                        : lensMode === LENS_COST
                          ? [
                              ['c-pillar', '●', 'top cost', 'heavy elab / DAG'],
                              ['c-sorry', '●', 'high cost', 'non-trivial kernel'],
                              ['c-live', '●', 'moderate', 'typical theorem'],
                              ['', '●', 'light', 'fast kernel check'],
                            ]
                          : lensMode === LENS_EMPIRICAL
                            ? [
                                ['c-pure', '━', 'E3 kernel', `${e3NodeIds.size} discharged`],
                                ['c-pillar', '┄', 'E2 linked', 'Validation/ match'],
                                ['c-live', '●', 'E1 indirect', 'sim / computation'],
                                ['c-ax', '●', 'cit. defect', 'missing / bad DOI'],
                              ]
                            : [
                                ['c-pure', '●', 'pure', '0 local sorry/ax'],
                                ['c-sorry', '●', 'sorry / B3★', 'debt / Gold B3'],
                                ['c-ax', '●', 'axiom', 'custom axiom'],
                                ['c-live', '⬡', 'silicon / E3', `${siliconDirectIds.size} SoC · ${e3NodeIds.size} E3`],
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
    refreshFlagBits();
    if (flyToFirst && searchMatches.length > 0) {
      flyToNode(searchMatches[0], 2.5, true);
    }
  }

  // Populate Group View selector (domain clusters + PP-XXXX Pillars)
  if (groupSelectEl) {
    const opts = document.createDocumentFragment();
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = `ALL GROUPS (${nodeCount})`;
    opts.appendChild(allOpt);
    const pilOpt = document.createElement('option');
    pilOpt.value = 'pillars';
    pilOpt.textContent = `PP-XXXX Pillars (${pillarIds.size})`;
    opts.appendChild(pilOpt);
    const sortedAreas = (meta?.areas || []).slice().sort((a, b) => (b.count || 0) - (a.count || 0));
    for (const ar of sortedAreas) {
      if (!ar || !ar.count) continue;
      const o = document.createElement('option');
      o.value = String(ar.id);
      o.textContent = `${ar.name} (${ar.count})`;
      opts.appendChild(o);
    }
    groupSelectEl.replaceChildren(opts);
    groupSelectEl.addEventListener('change', () => {
      activeGroupFilter = groupSelectEl.value || '';
      disableFollowOnUserInput();
      const matched = refreshFlagBits();
      if (activeGroupFilter && matched > 0) {
        frameMatchingNodes();
      } else if (!activeGroupFilter && !frontierOnly && activeShapeFilter < 0 && !searchInput?.value?.trim()) {
        camTarget = defaultCameraForLayout(layoutMode);
      }
      lastOverlayTs = 0;
    });
  }
  if (frontierBtn) {
    let fCnt = 0;
    for (let i = 0; i < nodeCount; i++) {
      if (isFrontierNode(i)) fCnt++;
    }
    frontierBtn.textContent = `FRONTIER (${fCnt})`;
    frontierBtn.addEventListener('click', () => {
      frontierOnly = !frontierOnly;
      frontierBtn.setAttribute('aria-pressed', frontierOnly ? 'true' : 'false');
      frontierBtn.classList.toggle('active', frontierOnly);
      disableFollowOnUserInput();
      const matched = refreshFlagBits();
      if (frontierOnly && matched > 0) {
        frameMatchingNodes();
      } else if (!frontierOnly && !activeGroupFilter && activeShapeFilter < 0 && !searchInput?.value?.trim()) {
        camTarget = defaultCameraForLayout(layoutMode);
      }
      lastOverlayTs = 0;
    });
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
  if (sizeGroupEl) {
    sizeGroupEl.addEventListener('click', (e) => {
      const b = e.target.closest('.fbtn');
      if (b?.dataset.sizeMetric) setSizeMetric(b.dataset.sizeMetric);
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
  if (candidatesBtn) {
    candidatesBtn.addEventListener('click', () => {
      showCandidates = !showCandidates;
      candidatesBtn.setAttribute('aria-pressed', showCandidates ? 'true' : 'false');
      candidatesBtn.classList.toggle('active', showCandidates);
      lastOverlayTs = 0;
    });
  }
  if (deltaBtn) {
    deltaBtn.addEventListener('click', async () => {
      if (deltaMilestone) {
        clearDeltaMode();
        return;
      }
      const doc = await ensureDeltaChronicle();
      if (doc?.milestones?.length) {
        applyDeltaMilestone(doc.milestones[0].id, true);
      }
    });
  }
  if (deltaExitBtn) {
    deltaExitBtn.addEventListener('click', () => clearDeltaMode());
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

        const nodeInitBuf = bin.slice(nodesOff, nodesOff + nodeCount * 16);
        const nodeInitF32 = new Float32Array(nodeInitBuf);
        for (let i = 0; i < nodeCount; i++) {
          nodeInitF32[i * 4] = radialXY[i * 2];
          nodeInitF32[i * 4 + 1] = radialXY[i * 2 + 1];
          nodeInitF32[i * 4 + 3] = nodeRadii[i];
        }
        const nodeBuf = device.createBuffer({
          size: nodeCount * 16,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(nodeBuf, 0, nodeInitBuf);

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

        const metricsBuf = device.createBuffer({
          size: metricsF32.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(metricsBuf, 0, metricsF32);
        metricsDirty = false;

        const radiiBuf = device.createBuffer({
          size: nodeRadii.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(radiiBuf, 0, nodeRadii);
        radiiDirty = false;

        const extMetaBuf = device.createBuffer({
          size: Math.max(16, extMetaF32.byteLength),
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(extMetaBuf, 0, extMetaF32);

        const edgeExtBuf = device.createBuffer({
          size: Math.max(16, edgeExtU32.byteLength),
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(edgeExtBuf, 0, edgeExtU32);

        const particleBuf = device.createBuffer({
          size: particleBufRaw.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(particleBuf, 0, particleBufRaw);

        const computeParamBuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        const particleParamBuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        const viewBuf = device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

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
            { binding: 5, resource: { buffer: metricsBuf } },
            { binding: 6, resource: { buffer: edgeExtBuf } },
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
            { binding: 4, resource: { buffer: metricsBuf } },
            { binding: 5, resource: { buffer: radiiBuf } },
            { binding: 6, resource: { buffer: extMetaBuf } },
          ],
        });

        resizeCanvases();
        const ctx = canvas.getContext('webgpu');
        ctx.configure({ device, format, alphaMode: 'opaque' });
        backendName = subgroupsEnabled ? 'WebGPU WGSL+SG' : 'WebGPU WGSL';
        gpuCtx = {
          device, ctx, homeBuf, stateBuf, epistBuf, metricsBuf, radiiBuf, particleBuf,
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

  // Reused Canvas2D edge-stroke buckets (eliminates 3,179 per-frame stroke() calls & array allocations)
  const edgeBuckets = new Map();
  const HEAT_EDGE_COLORS = Array.from({ length: 16 }, (_, b) => `rgba(56, 189, 248, ${(0.18 + (b / 15) * 0.45).toFixed(2)})`);
  const PARTICLE_PALETTES = [
    Array.from({ length: 16 }, (_, b) => `rgba(56,189,248,${(0.9 * (0.35 + (0.65 * b) / 15)).toFixed(2)})`),
    Array.from({ length: 16 }, (_, b) => `rgba(52,211,153,${(0.9 * (0.35 + (0.65 * b) / 15)).toFixed(2)})`),
    Array.from({ length: 16 }, (_, b) => `rgba(192,132,252,${(0.75 * (0.35 + (0.65 * b) / 15)).toFixed(2)})`),
    Array.from({ length: 16 }, (_, b) => `rgba(251,191,36,${(0.9 * (0.35 + (0.65 * b) / 15)).toFixed(2)})`),
  ];

  function drawOverlay(w, h, dpr, cssW, cssH, dt) {
    if (!o2d) return;
    o2d.clearRect(0, 0, w, h);
    const aspect = w / Math.max(1, h);
    const sxMul = (zoom / aspect) * 0.5 * w;
    const syMul = zoom * 0.5 * h;
    const halfW = 0.5 * w;
    const halfH = 0.5 * h;
    const toPxX = (wx) => (wx + panX) * sxMul + halfW;
    const toPxY = (wy) => halfH - (wy + panY) * syMul;
    const toPx = (wx, wy) => [toPxX(wx), toPxY(wy)];

    // 1. Full-parity 2D fallback renderer when WebGPU is unavailable (zero per-edge allocations, batched strokes)
    if (!gpuCtx) {
      o2d.fillStyle = '#000000';
      o2d.fillRect(0, 0, w, h);
      o2d.lineWidth = Math.max(1, dpr * 0.75);
      for (const arr of edgeBuckets.values()) arr.length = 0;
      const isLayers = layoutMode === LAYOUT_LAYERS;
      const isScale = layoutMode === LAYOUT_SCALE;

      for (let i = 0; i < edgeCount; i++) {
        const ek = edgeKindArr[i];
        if (ek >= EDGE_KIND_BRIDGE_CANDIDATE) continue;
        const s = edgesU32[i * 2];
        const d = edgesU32[i * 2 + 1];
        const x0 = curPos[d * 2];
        const y0 = curPos[d * 2 + 1];
        const x1 = curPos[s * 2];
        const y1 = curPos[s * 2 + 1];
        const sc = stateF32[s * 4];
        const dc = stateF32[d * 4];
        let stroke = deltaMilestone
          ? 'rgba(48, 66, 92, 0.06)'
          : isLayers
            ? (Math.abs(y1 - y0) > 0.22 ? 'rgba(48, 66, 92, 0.08)' : 'rgba(48, 66, 92, 0.16)')
            : isScale ? 'rgba(48, 66, 92, 0.11)' : 'rgba(48, 66, 92, 0.22)';
        if (deltaMilestone) {
          // Keep background wireframe uniformly dimmed (~6%) while DELTA ghost arcs shine on top
        } else if (ek === EDGE_KIND_EMPIRICAL_VALIDATES) {
          stroke = 'rgba(16, 210, 142, 0.92)';
        } else if (ek === EDGE_KIND_BRIDGE_VERIFIED) {
          stroke = 'rgba(250, 204, 21, 0.92)';
        } else if (selectedId >= 0) {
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
          else stroke = HEAT_EDGE_COLORS[Math.min(15, Math.max(0, (ht * 15) | 0))];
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
        } else if (lensMode === LENS_MASS) {
          const mw = Math.max(metricsF32[s * 4], metricsF32[d * 4]);
          stroke = mw > 0.72 ? 'rgba(251, 191, 36, 0.24)' : mw > 0.45 ? 'rgba(56, 189, 248, 0.18)' : 'rgba(42, 62, 86, 0.10)';
        } else if (lensMode === LENS_TRUST) {
          const stc = metricsF32[s * 4 + 2];
          const dtc = metricsF32[d * 4 + 2];
          if (stc === 5 || dtc === 5) stroke = 'rgba(248, 113, 113, 0.28)';
          else if (stc === 3 || dtc === 3) stroke = 'rgba(34, 211, 238, 0.28)';
          else stroke = 'rgba(42, 92, 74, 0.14)';
        } else if (lensMode === LENS_CHURN) {
          const ch = Math.max(metricsF32[s * 4 + 3], metricsF32[d * 4 + 3]);
          stroke = ch > 0.62 ? 'rgba(251, 163, 40, 0.30)' : ch > 0.30 ? 'rgba(56, 189, 248, 0.18)' : 'rgba(36, 48, 70, 0.09)';
        } else if (lensMode === LENS_EMPIRICAL) {
          stroke = 'rgba(30, 42, 60, 0.06)';
        } else if (lensMode >= LENS_CONSTRUCTIVE) {
          stroke = ek === EDGE_KIND_TYPE_INTERFACE ? 'rgba(56, 148, 212, 0.24)' : 'rgba(34, 48, 68, 0.11)';
        }
        const p0x = toPxX(x0);
        const p0y = toPxY(y0);
        const p1x = toPxX(x1);
        const p1y = toPxY(y1);
        if ((p0x < -40 && p1x < -40) || (p0x > w + 40 && p1x > w + 40) || (p0y < -40 && p1y < -40) || (p0y > h + 40 && p1y > h + 40)) continue;
        let cx = (x0 + x1) * 0.5;
        let cy = (y0 + y1) * 0.5;
        if (isLayers) { cx = x0 * 0.35 + x1 * 0.65; cy = y0 * 0.82 + y1 * 0.18; }
        else if (isScale) { cy += 0.05; }
        else { cx *= 0.72; cy *= 0.72; }
        let bucket = edgeBuckets.get(stroke);
        if (!bucket) { bucket = []; edgeBuckets.set(stroke, bucket); }
        bucket.push(p0x, p0y, toPxX(cx), toPxY(cy), p1x, p1y);
      }
      for (const [stroke, pts] of edgeBuckets.entries()) {
        if (!pts.length) continue;
        o2d.strokeStyle = stroke;
        o2d.beginPath();
        for (let j = 0; j < pts.length; j += 6) {
          o2d.moveTo(pts[j], pts[j + 1]);
          o2d.quadraticCurveTo(pts[j + 2], pts[j + 3], pts[j + 4], pts[j + 5]);
        }
        o2d.stroke();
      }

      // 2D fallback directional flow particles (zero allocations)
      for (let k = 0; k < PARTICLE_COUNT; k++) {
        const sp = particleF32[k * 4 + 2];
        if (sp <= 0) continue;
        const t = (particleF32[k * 4 + 1] + sp * dt) % 1;
        particleF32[k * 4 + 1] = t;
        const eIdx = particleU32[k * 4];
        const s = edgesU32[eIdx * 2];
        const d = edgesU32[eIdx * 2 + 1];
        const x0 = curPos[d * 2];
        const y0 = curPos[d * 2 + 1];
        const x1 = curPos[s * 2];
        const y1 = curPos[s * 2 + 1];
        let cx = (x0 + x1) * 0.5;
        let cy = (y0 + y1) * 0.5;
        if (isLayers) { cx = x0 * 0.35 + x1 * 0.65; cy = y0 * 0.82 + y1 * 0.18; }
        else if (isScale) { cy += 0.05; }
        else { cx *= 0.72; cy *= 0.72; }
        const u = 1 - t;
        const uu = u * u;
        const ut2 = 2 * u * t;
        const tt = t * t;
        const px = toPxX(uu * x0 + ut2 * cx + tt * x1);
        const py = toPxY(uu * y0 + ut2 * cy + tt * y1);
        if (px < -8 || px > w + 8 || py < -8 || py > h + 8) continue;
        const pk = particleF32[k * 4 + 3] | 0;
        const pal = PARTICLE_PALETTES[pk] || PARTICLE_PALETTES[3];
        const bin = Math.min(15, Math.max(0, (Math.sin(t * Math.PI) * 15) | 0));
        o2d.fillStyle = pal[bin];
        o2d.beginPath();
        o2d.arc(px, py, (pk === 2 ? 2.1 : 2.7) * dpr, 0, Math.PI * 2);
        o2d.fill();
      }

      // 2D fallback nodes
      for (let i = 0; i < nodeCount; i++) {
        const px = toPxX(curPos[i * 2]);
        const py = toPxY(curPos[i * 2 + 1]);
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
        } else if (lensMode === LENS_SILICON) {
          if (siliconDirectIds.has(i)) { col = '#22d3ee'; rMult = 1.45; alpha = 1.0; }
          else if (siliconConeIds.has(i)) { col = '#34d399'; rMult = 1.08; alpha = 0.92; }
          else { col = '#263448'; rMult = 0.78; alpha = 0.14; }
        } else if (lensMode === LENS_MASS) {
          const mv = metricsF32[i * 4] * 0.65 + metricsF32[i * 4 + 1] * 0.35;
          col = mv < 0.28 ? '#2b4f6e' : mv < 0.62 ? '#22c7e8' : mv < 0.84 ? '#fbbf24' : '#f472b6';
          rMult = 0.92 + mv * 0.36;
        } else if (lensMode === LENS_TRUST) {
          const tc = metricsF32[i * 4 + 2];
          if (tc === 6) { col = '#61708a'; alpha = 0.65; }
          else if (tc === 5) { col = '#f85a68'; rMult = 1.38; alpha = 1.0; }
          else if (tc === 4) { col = '#fbbf24'; rMult = 1.28; alpha = 1.0; }
          else if (tc === 3) { col = '#22d3ee'; rMult = 1.42; alpha = 1.0; }
          else if (tc === 2) { col = '#c084fc'; rMult = 1.24; alpha = 1.0; }
          else if (tc === 1) { col = '#34d399'; }
          else { col = '#5c7599'; alpha = 0.72; }
        } else if (lensMode === LENS_CHURN) {
          const ch = metricsF32[i * 4 + 3];
          col = ch < 0.22 ? '#2a3d66' : ch < 0.58 ? '#38bdf8' : '#fb923c';
          if (ch >= 0.58) rMult = 1.0 + (ch - 0.58) * 0.85;
        } else if (lensMode === LENS_CONSTRUCTIVE) {
          const cp = extMetaF32[i * 4];
          if (cp < -0.5) { col = '#9e7af5'; alpha = 0.72; }
          else if (cp >= 0.80) { col = '#34db9e'; rMult = 1.18; alpha = 0.98; }
          else if (cp >= 0.30) { col = '#38c2f8'; rMult = 1.05; }
          else { col = '#fab82e'; alpha = 0.86; }
        } else if (lensMode === LENS_SCOPE) {
          const sg = nodeScopeGrade[i];
          if (sg === 8) { col = '#c084fc'; rMult = 1.35; }
          else if (sg >= 6) { col = '#fa6170'; rMult = 1.42; alpha = 1.0; }
          else if (sg === 5) { col = '#fbbf24'; rMult = 1.35; alpha = 1.0; }
          else if (sg >= 3) { col = '#2ed6fa'; rMult = 1.35; alpha = 1.0; }
          else if (sg >= 1) { col = '#2edb94'; rMult = 1.35; alpha = 1.0; }
          else { col = '#384761'; alpha = 0.32; }
        } else if (lensMode === LENS_COST) {
          const kc = extMetaF32[i * 4 + 2];
          col = kc < 0.28 ? '#24486b' : kc < 0.62 ? '#fbbf24' : '#fa57c2';
          if (kc >= 0.62) rMult = 1.08 + (kc - 0.62) * 0.85;
        } else {
          const et = nodeEmpTier[i];
          if (et === 3) { col = '#10e08f'; rMult = 1.52; alpha = 1.0; }
          else if (et === 2) { col = nodeCitDefect[i] ? '#fc705c' : '#e057f0'; rMult = 1.32; alpha = 0.98; }
          else if (et === 1) { col = '#38c7fa'; rMult = 1.24; alpha = 0.95; }
          else { col = '#33425c'; rMult = 0.82; alpha = 0.24; }
        }

        const isMatched = (stateF32[i * 4 + 2] & 2) !== 0;
        if (deltaMilestone) alpha = 0.1;
        else if (hasSearch) alpha = isMatched ? 1 : 0.14;
        if (selectedId >= 0) alpha = i === selectedId ? 1 : cone > 0 ? 0.96 : hasSearch ? alpha : 0.13;
        const sh = nodeShapes[i];
        const rad = Math.max(2.1, nodeRadii[i] * rMult * (sh === SHAPE_CIRCLE ? 1 : 1.12) * Math.min(2.2, Math.max(0.76, Math.sqrt(zoom))) * dpr * 0.62);
        const secDim = sizeMode === SIZE_DECLS ? metricsF32[i * 4] : metricsF32[i * 4 + 1];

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
          // Orthogonal secondary dimensionality (Declaration density / LOC): luminous core + double-shell ring
          if (secDim > 0.45 && drawR >= 3.0 * dpr) {
            o2d.fillStyle = 'rgba(224, 247, 255, 0.55)';
            o2d.beginPath();
            o2d.arc(px, py, drawR * (0.24 + secDim * 0.20), 0, Math.PI * 2);
            o2d.fill();
          }
          if (secDim > 0.54 && drawR >= 4.2 * dpr) {
            o2d.strokeStyle = 'rgba(206, 244, 255, 0.55)';
            o2d.lineWidth = Math.max(0.8, 0.9 * dpr);
            o2d.beginPath();
            o2d.arc(px, py, drawR * 0.86, 0, Math.PI * 2);
            o2d.stroke();
          }
        }
      }
      o2d.globalAlpha = 1;
    } else if (deltaMilestone) {
      // Subtle OLED veil over WebGPU's 14% dimmed background nodes so untouched ~1,650 nodes sit at ~10% wireframe
      o2d.fillStyle = 'rgba(0, 0, 0, 0.32)';
      o2d.fillRect(0, 0, w, h);
    }

    // 2. Backdrop Structural Guides & Domain Headers (always legible, non-intrusive)
    o2d.save();
    o2d.font = `600 ${Math.round(10 * dpr)}px ui-monospace, monospace`;
    if (layoutMode === LAYOUT_RADIAL) {
      // Subtle radial sub-sector divider rays + parent domain bracket arcs + crisp 2-tier labels
      const [cx0, cy0] = toPx(0, 0);
      const [rSubArcX] = toPx(0.985, 0);
      const rSubArcPx = Math.abs(rSubArcX - cx0);
      o2d.lineWidth = 1;
      o2d.setLineDash([3 * dpr, 4 * dpr]);
      o2d.strokeStyle = 'rgba(139, 148, 165, 0.16)';
      for (const ss of subSectorMeta) {
        if (!ss.isSub) continue;
        const [xIn, yIn] = toPx(0.20 * Math.cos(ss.a0), 0.20 * Math.sin(ss.a0));
        const [xOut, yOut] = toPx(0.98 * Math.cos(ss.a0), 0.98 * Math.sin(ss.a0));
        o2d.beginPath();
        o2d.moveTo(xIn, yIn);
        o2d.lineTo(xOut, yOut);
        o2d.stroke();
      }
      o2d.setLineDash([]);

      // Subtle outer domain arc brackets for multi-subcategory domains (PHYSICS, FOUNDATIONS, ANALYSIS, VALIDATION, TARGETS)
      o2d.strokeStyle = 'rgba(148, 163, 184, 0.24)';
      o2d.lineWidth = Math.max(1, 1.1 * dpr);
      for (const sec of areaSectorLabels) {
        if (!sec.hasSubs) continue;
        // Canvas Y is flipped relative to world Y, so world angle `a` maps to canvas angle `-a`
        o2d.beginPath();
        o2d.arc(cx0, cy0, rSubArcPx * 1.07, -sec.a0 - sec.span, -sec.a0, false);
        o2d.stroke();
      }

      // Collision-free 2-tier labels: place macro domain headers first, then largest sub-sectors that fit cleanly
      const placedBoxes = [];
      const padBox = 3 * dpr;
      const tryPlaceBox = (cx, cy, tw, th) => {
        const x1 = cx - tw * 0.5 - padBox;
        const y1 = cy - th * 0.5 - padBox;
        const x2 = cx + tw * 0.5 + padBox;
        const y2 = cy + th * 0.5 + padBox;
        for (let b = 0; b < placedBoxes.length; b++) {
          const o = placedBoxes[b];
          if (x1 < o[2] && x2 > o[0] && y1 < o[3] && y2 > o[1]) return false;
        }
        placedBoxes.push([x1, y1, x2, y2]);
        return true;
      };
      const isNarrow = cachedDims.cssW < 640;

      // Outer macro domain headers (clamped gently inside viewport edges so portrait mobile never slices them)
      o2d.textAlign = 'center';
      o2d.textBaseline = 'middle';
      const domFs = Math.round((isNarrow ? 9.5 : 10.5) * dpr);
      o2d.font = `700 ${domFs}px ui-monospace, monospace`;
      const sortedDomains = areaSectorLabels.slice().sort((a, b) => b.count - a.count);
      for (const sec of sortedDomains) {
        const [rawX, rawY] = toPx(sec.r * Math.cos(sec.ang), sec.r * Math.sin(sec.ang));
        if (rawX < -80 || rawX > w + 80 || rawY < -24 || rawY > h + 24) continue;
        const txt = `${sec.name} ${sec.count}`;
        const tw = o2d.measureText(txt).width;
        const sx = Math.max(tw * 0.5 + 6 * dpr, Math.min(w - tw * 0.5 - 6 * dpr, rawX));
        const sy = Math.max(domFs + 4 * dpr, Math.min(h - 44 * dpr, rawY));
        if (!tryPlaceBox(sx, sy, tw, domFs + 2 * dpr)) continue;
        o2d.fillStyle = sec.hasSubs ? 'rgba(226, 232, 240, 0.90)' : 'rgba(148, 163, 184, 0.78)';
        o2d.fillText(txt, sx, sy);
      }

      // Inner-rim subcategory labels (largest first; automatic collision culling prevents any overlap)
      const subFs = Math.round((isNarrow ? 8.0 : 8.8) * dpr);
      o2d.font = `600 ${subFs}px ui-monospace, monospace`;
      const minSpan = isNarrow && zoom < 0.65 ? 0.14 : 0.042;
      const sortedSubs = subSectorMeta.filter((ss) => ss.isSub && ss.span >= minSpan).sort((a, b) => b.count - a.count);
      for (const ss of sortedSubs) {
        const [rawX, rawY] = toPx(1.015 * Math.cos(ss.ang), 1.015 * Math.sin(ss.ang));
        if (rawX < -60 || rawX > w + 60 || rawY < -20 || rawY > h + 20) continue;
        const txt = `${ss.label} ${ss.count}`;
        const tw = o2d.measureText(txt).width;
        const sx = Math.max(tw * 0.5 + 4 * dpr, Math.min(w - tw * 0.5 - 4 * dpr, rawX));
        const sy = Math.max(subFs + 4 * dpr, Math.min(h - 42 * dpr, rawY));
        if (!tryPlaceBox(sx, sy, tw, subFs + 2 * dpr)) continue;
        o2d.fillStyle = 'rgba(125, 211, 252, 0.78)';
        o2d.fillText(txt, sx, sy);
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
    } else if (layoutMode === LAYOUT_PILLARS) {
      const [cx, cy] = toPx(0, 0);
      const ringSpecs = [
        [0.46, 'PP-XXXX PILLAR CONSTELLATION', 'rgba(192, 132, 252, 0.62)'],
        [0.88, 'DOWNSTREAM DEPENDENTS', 'rgba(52, 211, 153, 0.34)'],
        [1.06, 'UNATTACHED SATELLITES', 'rgba(148, 163, 184, 0.28)'],
      ];
      o2d.textAlign = 'center';
      o2d.textBaseline = 'bottom';
      for (const [radW, lbl, col] of ringSpecs) {
        const [rx] = toPx(radW, 0);
        const rPx = Math.abs(rx - cx);
        o2d.strokeStyle = col;
        o2d.lineWidth = radW === 0.46 ? 1.3 * dpr : 1;
        o2d.setLineDash([4 * dpr, 4 * dpr]);
        o2d.beginPath();
        o2d.arc(cx, cy, rPx, 0, Math.PI * 2);
        o2d.stroke();
        o2d.setLineDash([]);
        o2d.fillStyle = col;
        o2d.fillText(lbl, cx, cy - rPx - 4 * dpr);
      }
      o2d.fillStyle = 'rgba(56, 189, 248, 0.45)';
      o2d.textBaseline = 'middle';
      o2d.fillText('UPSTREAM PROOF BEDROCK', cx, cy);
    } else if (layoutMode === LAYOUT_SCALE) {
      // Quantitative 2D scatter axes: X = Topological Proof Depth (L0..maxLayer), Y = log2(LOC)
      const logMin = Math.log2(12);
      const logSpan = Math.max(1, Math.log2(maxLocVal + 8) - logMin);
      const locTicks = [30, 100, 300, 1000, 3000];
      o2d.lineWidth = 1;
      o2d.textAlign = 'left';
      o2d.textBaseline = 'bottom';
      for (const lt of locTicks) {
        if (lt > maxLocVal * 1.15) continue;
        const yn = Math.min(1, Math.max(0, (Math.log2(lt + 8) - logMin) / logSpan));
        const wy = -0.82 + 1.66 * yn;
        const [, gy] = toPx(0, wy);
        o2d.strokeStyle = lt === 1000 ? 'rgba(251, 191, 36, 0.24)' : 'rgba(48, 55, 68, 0.48)';
        o2d.beginPath();
        o2d.moveTo(0, gy);
        o2d.lineTo(w, gy);
        o2d.stroke();
        o2d.fillStyle = lt === 1000 ? 'rgba(251, 191, 36, 0.80)' : 'rgba(148, 163, 184, 0.72)';
        const lbl = lt >= 1000 ? `${lt / 1000}k LOC` : `${lt} LOC`;
        o2d.fillText(lbl, 10 * dpr, gy - 3 * dpr);
      }
      o2d.textAlign = 'center';
      o2d.textBaseline = 'bottom';
      const axisY = h - 46 * dpr;
      const dSteps = [0, Math.round(maxLayer * 0.25), Math.round(maxLayer * 0.5), Math.round(maxLayer * 0.75), maxLayer];
      for (const st of dSteps) {
        const wx = -1.04 + (2.08 * st) / Math.max(1, maxLayer);
        const [gx] = toPx(wx, 0);
        o2d.strokeStyle = 'rgba(56, 189, 248, 0.14)';
        o2d.beginPath();
        o2d.moveTo(gx, 0);
        o2d.lineTo(gx, h);
        o2d.stroke();
        const lbl = st === 0 ? 'L0 LEAVES' : st === maxLayer ? `L${st} DEEPEST` : `L${st}`;
        const tw = o2d.measureText(lbl).width;
        const lx = Math.max(tw * 0.5 + 8 * dpr, Math.min(w - tw * 0.5 - 8 * dpr, gx));
        o2d.fillStyle = 'rgba(0, 0, 0, 0.78)';
        o2d.fillRect(lx - tw * 0.5 - 4 * dpr, axisY - 13 * dpr, tw + 8 * dpr, 15 * dpr);
        o2d.fillStyle = 'rgba(56, 189, 248, 0.82)';
        o2d.fillText(lbl, lx, axisY);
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
    // 4b. Verified E3 Emerald Edges, Verified B3 Solid Gold Anchors & Opt-In Candidate Arcs (suppressed in DELTA mode)
    if (hasPplgV2 && !deltaMilestone) {
      o2d.save();
      // Solid Emerald E3 witness arcs (always visible on EMPIRICAL lens or when endpoint selected/unfiltered)
      if (e3EdgeIds.length && (lensMode === LENS_EMPIRICAL || lensMode === LENS_STATUS || selectedId >= 0)) {
        o2d.strokeStyle = 'rgba(16, 224, 143, 0.88)';
        o2d.lineWidth = (lensMode === LENS_EMPIRICAL ? 2.2 : 1.5) * dpr;
        o2d.setLineDash([]);
        o2d.beginPath();
        for (const ei of e3EdgeIds) {
          const s = edgesU32[ei * 2];
          const d = edgesU32[ei * 2 + 1];
          if (selectedId >= 0 && s !== selectedId && d !== selectedId) continue;
          const [x0, y0] = toPx(curPos[d * 2], curPos[d * 2 + 1]);
          const [x1, y1] = toPx(curPos[s * 2], curPos[s * 2 + 1]);
          const [cx, cy] = toPx((curPos[d * 2] + curPos[s * 2]) * 0.36, (curPos[d * 2 + 1] + curPos[s * 2 + 1]) * 0.36);
          o2d.moveTo(x0, y0);
          o2d.quadraticCurveTo(cx, cy, x1, y1);
        }
        o2d.stroke();
      }
      // Solid Gold B3 verified hardware anchors (strictly B3!)
      if (b3VerifiedIds.size) {
        o2d.strokeStyle = '#facc15';
        o2d.lineWidth = (lensMode === LENS_SILICON ? 2.2 : 1.6) * dpr;
        o2d.setLineDash([]);
        for (const bid of b3VerifiedIds) {
          const [px, py] = toPx(curPos[bid * 2], curPos[bid * 2 + 1]);
          if (px < -20 || px > w + 20 || py < -20 || py > h + 20) continue;
          traceNodeShape2d(o2d, px, py, 10.6 * dpr, SHAPE_HEX);
          o2d.stroke();
        }
      }
      // Opt-in SHOW CANDIDATES: dashed Magenta E2 closure arcs + dashed Cyan/Amber B1-B2 candidate bridge arcs
      if (showCandidates) {
        if (e2CandEdgeIds.length) {
          o2d.strokeStyle = 'rgba(232, 84, 240, 0.85)';
          o2d.lineWidth = 1.6 * dpr;
          o2d.setLineDash([5 * dpr, 4 * dpr]);
          o2d.beginPath();
          for (const ei of e2CandEdgeIds) {
            const s = edgesU32[ei * 2];
            const d = edgesU32[ei * 2 + 1];
            const [x0, y0] = toPx(curPos[d * 2], curPos[d * 2 + 1]);
            const [x1, y1] = toPx(curPos[s * 2], curPos[s * 2 + 1]);
            const mx = (x0 + x1) * 0.5 + (y0 - y1) * 0.14;
            const my = (y0 + y1) * 0.5 + (x1 - x0) * 0.14;
            o2d.moveTo(x0, y0);
            o2d.quadraticCurveTo(mx, my, x1, y1);
          }
          o2d.stroke();
        }
        if (bCandidateIds.size) {
          o2d.setLineDash([4 * dpr, 4 * dpr]);
          o2d.lineWidth = 1.5 * dpr;
          for (const cid of bCandidateIds) {
            const bt = nodeBridgeTier[cid];
            const wx = curPos[cid * 2];
            const wy = curPos[cid * 2 + 1];
            const [px, py] = toPx(wx, wy);
            const ang = Math.atan2(wy, wx);
            const [ox, oy] = toPx(1.06 * Math.cos(ang), 1.06 * Math.sin(ang));
            o2d.strokeStyle = bt >= 2 ? 'rgba(34, 211, 238, 0.82)' : 'rgba(251, 191, 36, 0.82)';
            o2d.beginPath();
            o2d.moveTo(px, py);
            o2d.lineTo(ox, oy);
            o2d.stroke();
            o2d.setLineDash([]);
            o2d.beginPath();
            o2d.arc(ox, oy, 4.2 * dpr, 0, Math.PI * 2);
            o2d.stroke();
            o2d.setLineDash([4 * dpr, 4 * dpr]);
          }
        }
      }
      o2d.setLineDash([]);
      o2d.restore();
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
    // 4b. Milestone DELTA Overlay Constellation (or Verified E3/B3 + Opt-In Candidates)
    if (deltaMilestone && deltaRoleById.size > 0) {
      o2d.save();
      // Subtle Amber ghost arcs tracing touched modules -> Omnibus / HeadlineScopeLedger / TagRegistry / RootGates
      if (deltaGhostEdges.length) {
        o2d.strokeStyle = 'rgba(251, 191, 36, 0.44)';
        o2d.lineWidth = 1.45 * dpr;
        o2d.setLineDash([4.5 * dpr, 4 * dpr]);
        o2d.beginPath();
        for (const ge of deltaGhostEdges) {
          const x0 = curPos[ge.d * 2];
          const y0 = curPos[ge.d * 2 + 1];
          const x1 = curPos[ge.s * 2];
          const y1 = curPos[ge.s * 2 + 1];
          const [p0x, p0y] = toPx(x0, y0);
          const [p1x, p1y] = toPx(x1, y1);
          const [cx, cy] = toPx((x0 + x1) * 0.42, (y0 + y1) * 0.42);
          o2d.moveTo(p0x, p0y);
          o2d.quadraticCurveTo(cx, cy, p1x, p1y);
        }
        o2d.stroke();
        o2d.setLineDash([]);
      }

      const ROLE_STYLES = {
        dual: { fill: '#10e08f', ring: '#facc15', text: '#fde68a', tag: 'B3+E3', rad: 10.5 },
        added: { fill: '#22d3ee', ring: '#67e8f9', text: '#cffafe', tag: '+NEW', rad: 8.2 },
        b3: { fill: '#facc15', ring: '#fde047', text: '#fef08a', tag: 'B3', rad: 8.8 },
        e3: { fill: '#10e08f', ring: '#34d399', text: '#a7f3d0', tag: 'E3', rad: 8.4 },
        fix: { fill: '#c084fc', ring: '#d8b4fe', text: '#f3e8ff', tag: 'FIX', rad: 7.4 },
        gate: { fill: '#fbbf24', ring: 'rgba(251,191,36,0.75)', text: '#fde68a', tag: 'GATE', rad: 7.6 },
      };

      const roleOrder = ['gate', 'fix', 'e3', 'b3', 'added', 'dual'];
      const idsByRole = new Map(roleOrder.map((r) => [r, []]));
      for (const [id, role] of deltaRoleById.entries()) {
        (idsByRole.get(role) || idsByRole.get('fix')).push(id);
      }

      for (const role of roleOrder) {
        const st = ROLE_STYLES[role];
        for (const id of idsByRole.get(role)) {
          const [px, py] = toPx(curPos[id * 2], curPos[id * 2 + 1]);
          if (px < -24 || px > w + 24 || py < -24 || py > h + 24) continue;
          const rPx = st.rad * dpr;
          if (role === 'dual') {
            // Dual Gold+Emerald Crown: luminous halo + Gold outer hex + Emerald inner core
            o2d.fillStyle = 'rgba(250, 204, 21, 0.22)';
            o2d.beginPath();
            o2d.arc(px, py, rPx * 1.65, 0, Math.PI * 2);
            o2d.fill();
            o2d.strokeStyle = '#facc15';
            o2d.lineWidth = 2.6 * dpr;
            traceNodeShape2d(o2d, px, py, rPx * 1.18, SHAPE_HEX);
            o2d.stroke();
            o2d.fillStyle = '#10e08f';
            o2d.beginPath();
            o2d.arc(px, py, rPx * 0.68, 0, Math.PI * 2);
            o2d.fill();
          } else {
            o2d.fillStyle = st.fill;
            o2d.globalAlpha = role === 'gate' ? 0.85 : 0.98;
            traceNodeShape2d(o2d, px, py, rPx * 0.86, role === 'b3' ? SHAPE_HEX : SHAPE_CIRCLE);
            o2d.fill();
            o2d.globalAlpha = 1;
            o2d.strokeStyle = st.ring;
            o2d.lineWidth = 1.6 * dpr;
            o2d.beginPath();
            o2d.arc(px, py, rPx * 1.12, 0, Math.PI * 2);
            o2d.stroke();
          }
        }
      }
      o2d.restore();

      // Priority DELTA labels (Dual -> New -> B3 -> E3 -> Fix -> Gates)
      o2d.font = `600 ${Math.round(9.5 * dpr)}px ui-monospace, monospace`;
      for (const role of ['dual', 'added', 'b3', 'e3', 'fix', 'gate']) {
        const st = ROLE_STYLES[role];
        for (const id of idsByRole.get(role)) {
          if (id === focusId) continue;
          const leaf = (rows[id]?.path || '').split('.').slice(-1)[0] || '';
          tryLabel(id, `[${st.tag}] ${leaf}`, st.ring, st.text, role === 'dual');
        }
      }
    }
    if (customIsolateSet && customIsolateSet.ids.size > 0 && !deltaMilestone) {
      o2d.font = `600 ${Math.round(9.5 * dpr)}px ui-monospace, monospace`;
      let shown = 0;
      for (const cid of customIsolateSet.ids) {
        if (cid === focusId) continue;
        if (tryLabel(cid, shortModName(rows[cid]?.path || ''), '#facc15', '#fde68a', false)) {
          if (++shown >= 16) break;
        }
      }
    }
    if (hasSearch && !deltaMilestone) {
      for (const mid of searchMatches.slice(0, 12)) {
        if (mid === focusId) continue;
        tryLabel(mid, shortModName(rows[mid].path), 'rgba(255,255,255,0.65)', '#ffffff', false);
      }
    }
    // Priority 1.5: Always label PhysProof-SoC Silicon RTL modules when SILICON lens is active
    if (!deltaMilestone && lensMode === LENS_SILICON && siliconDirectIds.size > 0) {
      o2d.font = `600 ${Math.round(9.5 * dpr)}px ui-monospace, monospace`;
      for (const sid of siliconDirectIds) {
        if (sid === focusId) continue;
        const silMeta = siliconMap?.get(rows[sid]?.path);
        const leaf = (rows[sid]?.path || '').split('.').slice(-1)[0] || '';
        const lbl = silMeta ? `SoC · ${silMeta.label} (${leaf})` : `SoC · ${leaf}`;
        tryLabel(sid, lbl, '#22d3ee', '#e0f2fe', false);
      }
    }
    // Priority 2: Meso zoom (>= 1.22, or always in PILLARS layout) -> PP-XXXX pillars, top debt culprits, major hubs
    if (!deltaMilestone && (zoom >= 1.22 || layoutMode === LAYOUT_PILLARS)) {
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
    if (!deltaMilestone && zoom >= 2.55) {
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
        device, ctx, homeBuf, stateBuf, epistBuf, metricsBuf, radiiBuf, particleBuf,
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
      if (metricsDirty) {
        device.queue.writeBuffer(metricsBuf, 0, metricsF32);
        metricsDirty = false;
      }
      if (radiiDirty) {
        device.queue.writeBuffer(radiiBuf, 0, nodeRadii);
        radiiDirty = false;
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
      vParamsF32[11] = sizeMode;
      vParamsF32[12] = showCandidates ? 1.0 : 0.0;
      vParamsF32[13] = 0;
      vParamsF32[14] = 0;
      vParamsF32[15] = 0;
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

    // Only redraw Canvas2D label/HUD overlay when WebGPU is absent or visual state actually changed (0Hz idle overlay cost!)
    const camKey = `${panX.toFixed(4)}|${panY.toFixed(4)}|${zoom.toFixed(4)}|${hoveredId}|${selectedId}|${layoutMode}|${lensMode}|${sizeMode}|${showCandidates ? 1 : 0}|${activeShapeFilter}|${deltaMilestone?.id || ''}|${customIsolateSet?.label || ''}|${w}x${h}`;
    const hasAnimOverlay = traceArcs.length > 0 || burstRings.length > 0 || activeCalloutEvent !== null;
    const overlayDirty = !gpuCtx || layoutMoving || dragging || camTarget !== null || camKey !== lastCamKey;
    if (overlayDirty || (hasAnimOverlay && ts - lastOverlayTs >= 33)) {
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
    let needsSort = false;
    let maxExistingSeq = traceTimeline.length ? (traceTimeline[traceTimeline.length - 1].seq || 0) : 0;
    for (const ev of events) {
      if (!ev || !ev.module) continue;
      if (ev.seq && seenSeqs.has(ev.seq)) continue;
      const id = resolveModuleId(ev.module);
      if (id < 0) continue;
      if (ev.seq) seenSeqs.add(ev.seq);
      const pk = pulseKindForEvent(ev);
      if (kind === 'batch' && ev.seq && !isNoiseTraceEvent(ev)) freshTraceAt.set(ev.seq, performance.now());
      const seqNum = ev.seq || 0;
      if (seqNum < maxExistingSeq) needsSort = true;
      else maxExistingSeq = seqNum;
      traceTimeline.push(ev);
      if (!tracesByModId.has(id)) tracesByModId.set(id, []);
      tracesByModId.get(id).push(ev);
      newlyResolved.push({ ev, id, pk });
    }
    if (needsSort && traceTimeline.length > 1) {
      traceTimeline.sort((a, b) => (a.seq || 0) - (b.seq || 0));
    }

    if (!newlyResolved.length) {
      syncScrubberUi();
      return;
    }

    if (kind === 'hello' || kind === 'reset') {
      // Paint glowing heat trail incrementally across newly resolved events (O(new) instead of O(total)!)
      const total = traceTimeline.length;
      const now = performance.now();
      const batchLen = newlyResolved.length;
      for (let k = 0; k < batchLen; k++) {
        const { id, pk } = newlyResolved[k];
        const recency = 0.25 + 0.75 * ((k + 1) / batchLen);
        if (recency * 0.85 > nodeHeat[id]) {
          nodeHeat[id] = Math.min(1.0, recency * 0.85);
          stateF32[id * 4 + 3] = nodeHeat[id];
        }
        epistF32[id * 4 + 3] = pk;
      }
      stateDirty = true;
      epistDirty = true;

      // Seed recent exploration trail arcs (tail 14 only)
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
    setSizeMetric,
    setFollow,
    async setDeltaMilestone(msId, chronicleDoc = null) {
      const doc = await ensureDeltaChronicle(chronicleDoc);
      if (doc?.milestones?.length) {
        applyDeltaMilestone(msId, true);
        return true;
      }
      return false;
    },
    clearDeltaMode,
    isolateModuleSet(paths, label = 'E×B Cell') {
      deltaMilestone = null;
      deltaRoleById.clear();
      deltaGhostEdges = [];
      renderDeltaScrubber();
      const ids = new Set();
      for (const p of paths || []) {
        const id = resolveModuleId(p);
        if (id >= 0) ids.add(id);
      }
      customIsolateSet = ids.size > 0 ? { label: String(label), ids } : null;
      refreshFlagBits();
      if (ids.size > 0) frameNodeIdSet(ids);
      lastOverlayTs = 0;
      return ids.size;
    },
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
      activeGroupFilter = '';
      frontierOnly = false;
      customIsolateSet = null;
      deltaMilestone = null;
      deltaRoleById.clear();
      deltaGhostEdges = [];
      renderDeltaScrubber();
      if (groupSelectEl) groupSelectEl.value = '';
      if (frontierBtn) {
        frontierBtn.setAttribute('aria-pressed', 'false');
        frontierBtn.classList.remove('active');
      }
      renderShapeLegend();
      if (searchInput && searchInput.value) {
        searchInput.value = '';
        runGraphSearch(false);
      } else {
        refreshFlagBits();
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
