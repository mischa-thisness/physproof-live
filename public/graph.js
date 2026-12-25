// PhysProof Live — Lazy-Loaded WebGPU (WGSL + enable subgroups;, WebGL2/2D fallback)
// 240Hz Live Proof Observatory: 3 Morphing Layouts, 3 Epistemic Lenses, Curved Bundled Edges,
// GPU Compute Flow Particles, Persistent Heat Trails, Topological LEAN Ripples, PP-XXXX Pillars,
// 3-Tier Semantic Zoom, In-Graph Search, Anchored Live Callouts & Standby Trace Replay Scrubber.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);
const { buildText, fig, plain } = await import(`./figures.js${new URL(import.meta.url).search}`);

function ensureGraphCss() {
  if (typeof document === 'undefined' || document.getElementById('graph-css-link')) return;
  const link = document.createElement('link');
  link.id = 'graph-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/graph.css');
  document.head.appendChild(link);
}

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
const LENS_UNIFICATION = 11;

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

const DOMAIN_TITLES = {
  Physics: 'Physics',
  Foundations: 'Foundations',
  ThirdParty: 'Vendored & Audits',
  Validation: 'Empirical Validation',
  Analysis: 'Analysis',
  Targets: 'Targets & Lattice',
  Algebra: 'Algebra',
  Geometry: 'Geometry',
  EllipticPdes: 'Elliptic PDEs',
  QuantumInfo: 'Quantum Info',
  Combinatorics: 'Combinatorics',
  NumberTheory: 'Number Theory',
  Util: 'Kernel Utilities',
  Meta: 'Meta & Ledgers',
  Mathlib: 'Mathlib Bridges',
  Topology: 'Topology',
  Probability: 'Probability',
  CategoryTheory: 'Category Theory',
  Logic: 'Logic',
};

const SUBSECTOR_TITLES = {
  'Physics.QFT.FreeField': 'Free-Field QFT',
  'Physics.QFT.Constructive': 'Constructive QFT',
  'Physics.QFT.HKClustering': 'Haag-Kastler & Clustering',
  'Physics.QFT.Axioms': 'QFT Axioms',
  'Physics.Quantum': 'Quantum Mechanics',
  'Physics.CondensedMatter': 'Condensed Matter',
  'Physics.Classical': 'Classical Mechanics',
  'Physics.GUT': 'Grand Unification',
  'Physics.Cosmology': 'Cosmology & GR',
  'Foundations.Complexity': 'Complexity Theory',
  'Foundations.QuantumDarwinism': 'Quantum Darwinism',
  'Foundations.Pregeometry': 'Pregeometry',
  'Foundations.Metatheory': 'Metatheory',
  'Foundations.ItFromBit': 'It From Bit',
  'Foundations.Awareness': 'Awareness & Observers',
  'Foundations.InformationTheory': 'Information Theory',
  'Foundations.ComputableAnalysis': 'Computable Analysis',
  'Foundations.InformationThermodynamics': 'Info Thermodynamics',
  'Foundations.ProofEconomy': 'Proof Economy',
  'Foundations.Cognition': 'Cognition',
  'Analysis.UnboundedOperator': 'Unbounded Operators',
  'Analysis.ComplexAnalysis': 'Complex Analysis',
  'Analysis.ModularTheory': 'Modular Theory',
  'Analysis.Measure': 'Measure & Integration',
  'Analysis.SpectralTheory': 'Spectral Theory',
  'Analysis.CoulombForm': 'Coulomb Forms',
  'Validation.ParticlePhysics': 'Particle Physics',
  'Validation.QuantumInfo': 'Quantum Info Certs',
  'Validation.CondensedMatter': 'Condensed Matter Certs',
  'Validation.CosmologyGravity': 'Cosmology & Gravity',
  'Validation.QuantumGravity': 'Quantum Gravity',
  'Validation.RawData': 'Measurement Certs',
  'Targets.Grid': 'Lattice Grid',
};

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

function formatDomainTitle(rawArea) {
  const clean = String(rawArea || '').replace(/^vendor\//, '');
  return DOMAIN_TITLES[clean] || clean.replace(/([a-z])([A-Z])/g, '$1 $2');
}

function formatSubsectorTitle(key, areaName) {
  if (SUBSECTOR_TITLES[key]) return SUBSECTOR_TITLES[key];
  if (key.endsWith('.(core)')) return `${formatDomainTitle(areaName)} Core`;
  if (key.endsWith('.Other')) return `Other ${formatDomainTitle(areaName)}`;
  const leaf = key.split('.').slice(-1)[0] || key;
  return leaf.replace(/([a-z])([A-Z])/g, '$1 $2');
}

export function isFreshInFlightCandidate(tsMs, headTsMs, horizonStartMs, liveStreamActive = false) {
  const ts = Number(tsMs) || 0;
  const head = Number(headTsMs) || 0;
  const horiz = Number(horizonStartMs) || 0;
  if (ts <= 0) return Boolean(liveStreamActive);
  if (head > 0 && ts <= head) return false;
  if (horiz > 0 && ts < horiz) return false;
  return true;
}

export function isFreshFaultCandidate(tsMs, headTsMs, horizonStartMs) {
  const ts = Number(tsMs) || 0;
  const head = Number(headTsMs) || 0;
  const horiz = Number(horizonStartMs) || 0;
  if (ts <= 0) return false;
  if (horiz > 0 && ts < horiz) return false;
  if (head > 0 && ts < head) return false;
  return true;
}

function fmtRelAgeShort(tsMs, nowMs = Date.now()) {
  if (!tsMs || tsMs <= 0) return '';
  const diffS = Math.max(0, Math.round((nowMs - tsMs) / 1000));
  if (diffS < 90) return 'just now';
  const diffM = Math.round(diffS / 60);
  if (diffM < 60) return `${diffM}m ago`;
  const diffH = diffS / 3600;
  if (diffH < 48) return `${diffH < 10 ? diffH.toFixed(1) : Math.round(diffH)}h ago`;
  return `${Math.round(diffH / 24)}d ago`;
}

function fmtShortClockSpan(minTs, maxTs) {
  if (!minTs || !maxTs) return '';
  const pad = (n) => String(n).padStart(2, '0');
  const d1 = new Date(minTs);
  const d2 = new Date(maxTs);
  const t1 = `${pad(d1.getHours())}:${pad(d1.getMinutes())}`;
  const t2 = `${pad(d2.getHours())}:${pad(d2.getMinutes())}`;
  const mNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = `${mNames[d2.getMonth()]} ${d2.getDate()}`;
  return t1 === t2 ? `${day} · ${t2}` : `${day} · ${t1}–${t2}`;
}

const WIRE_SMART = 0;
const WIRE_BUNDLED = 1;
const WIRE_ALL = 2;

const LIVE_NONE = 0;
const LIVE_ACTIVE = 1;
const LIVE_WORKING = 2;
const LIVE_BUILT = 3;
const LIVE_FAILED = 4;
const LIVE_SORRY = 5;

const EDGE_SEGS = 6; // Smooth bundled quadratic Bezier segments per edge (12 vertices/edge)
const FIBER_PARTICLES = 1024;
const SPARK_PARTICLES = 1024;
const PARTICLE_COUNT = FIBER_PARTICLES + SPARK_PARTICLES;

function makeComputeWgsl(useSubgroups) {
  const enableLine = useSubgroups ? 'enable subgroups;\n' : '';
  const sgLine = useSubgroups
    ? 'let safe_i = min(i, params.count - 1u); let active_lane = select(0u, 1u, ((state[safe_i].y > 0.05) || (live[safe_i].y > 0.05)) & in_bounds); let sg_hits = subgroupAdd(active_lane);'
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
@group(0) @binding(4) var<storage, read_write> live: array<vec4<f32>>;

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
    // Bit-identical sync with graph.wasm SIMD128 anchored spring-damper physics
    n.x = h.x;
    n.y = h.y;
  }
  nodes[i] = n;
  // Crisp decay of transient surge pulse (.y) & live event flash (live.y); persistent status (live.x/.w) stays intact
  let pulse_decay = pow(0.36, params.dt);
  let flash_decay = pow(0.24, params.dt);
  let heat_decay = pow(0.996, params.dt);
  state[i].y = max(0.0, state[i].y * pulse_decay);
  state[i].w = max(0.0, state[i].w * heat_decay);
  live[i].y = max(0.0, live[i].y * flash_decay);
  if (sg_hits > 0u && i == 0u) { state[0].z = state[0].z; }
}
`;
}

// Dual-mode 2,048 GPU particle compute shader:
// mode=0: edge-guided fiber photon (p0 = [edge_idx, t, speed, kind], p1 = [0, 0, 0, dir])
// mode=1: free-physics optical spark (p0 = [x, y, vx, vy], p1 = [1, life, max_life, kind_size])
const PARTICLE_COMPUTE_WGSL = `
struct Particle {
  p0: vec4<f32>,
  p1: vec4<f32>,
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
  if (p.p1.x < 0.5) {
    if (p.p0.z <= 0.0) { return; }
    p.p0.y = fract(p.p0.y + p.p0.z * pparams.dt);
  } else {
    if (p.p1.y <= 0.0) { return; }
    let drag = exp(-4.1 * pparams.dt);
    p.p0.z = p.p0.z * drag;
    p.p0.w = p.p0.w * drag;
    p.p0.x = p.p0.x + p.p0.z * pparams.dt;
    p.p0.y = p.p0.y + p.p0.w * pparams.dt;
    p.p1.y = max(0.0, p.p1.y - pparams.dt);
  }
  particles[i] = p;
}
`;

// View uniform (64 bytes = 16 f32s):
// [0..1] pan.xy, [2] zoom, [3] aspect, [4] has_sel, [5] time, [6] vp_w, [7] vp_h,
// [8] layout_mode, [9] lens_mode, [10] has_search, [11] size_mode, [12] show_candidates,
// [13] wire_mode (0=SMART,1=BUNDLED,2=ALL), [14] has_hover, [15] live_focus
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
  wire_mode: f32,
  has_hover: f32,
  live_focus: f32,
};
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> edges: array<vec2<u32>>;
@group(0) @binding(2) var<storage, read> state: array<vec4<f32>>;
@group(0) @binding(3) var<storage, read> epist: array<vec4<f32>>;
@group(0) @binding(4) var<uniform> view: View;
@group(0) @binding(5) var<storage, read> metrics: array<vec4<f32>>;
@group(0) @binding(6) var<storage, read> edge_ext: array<u32>;
@group(0) @binding(7) var<storage, read> edge_ctrl: array<vec2<f32>>;
@group(0) @binding(8) var<storage, read> live: array<vec4<f32>>;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) col: vec4<f32>,
};

fn bezier_bundled(p0: vec2<f32>, p1: vec2<f32>, c: vec2<f32>, t: f32) -> vec2<f32> {
  let u = 1.0 - t;
  return u * u * p0 + 2.0 * u * t * c + t * t * p1;
}

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VSOut {
  let e_idx = vid / 12u;
  let local = vid % 12u;
  let seg = local / 2u;
  let end = local % 2u;
  let t = f32(seg + end) * (1.0 / 6.0);

  let e = edges[e_idx];
  let e_pack = edge_ext[e_idx];
  let e_kind = (e_pack >> 16u) & 255u;
  if (e_kind >= 5u) {
    var hidden_out: VSOut;
    hidden_out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    hidden_out.col = vec4<f32>(0.0);
    return hidden_out;
  }
  let src_id = e.x;
  let dst_id = e.y;
  let s_bits = u32(state[src_id].z + 0.5);
  let d_bits = u32(state[dst_id].z + 0.5);
  if (((s_bits | d_bits) & 256u) != 0u) {
    var hide_e: VSOut;
    hide_e.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    hide_e.col = vec4<f32>(0.0);
    return hide_e;
  }

  let ns = nodes[src_id];
  let nd = nodes[dst_id];
  let s_cone = state[src_id].x;
  let d_cone = state[dst_id].x;
  let s_live = live[src_id];
  let d_live = live[dst_id];
  let s_st = u32(s_live.x + 0.5);
  let d_st = u32(d_live.x + 0.5);
  let s_hov = u32(s_live.z + 0.5);
  let d_hov = u32(d_live.z + 0.5);
  let live_flash = max(s_live.y, d_live.y);
  let trail_heat = max(state[src_id].w, state[dst_id].w);
  let s_si_dir = (s_bits & 64u) != 0u;
  let d_si_dir = (d_bits & 64u) != 0u;
  let s_si_any = (s_bits & 192u) != 0u;
  let d_si_any = (d_bits & 192u) != 0u;

  let is_smart = view.wire_mode < 0.5;
  let is_bundled = view.wire_mode >= 0.5 && view.wire_mode < 1.5;

  // Base optical background fiber density: serene dark OLED sky in SMART, sleek Holten trunks in BUNDLED, classic in ALL
  var base_a = select(select(0.15, 0.095, is_bundled), 0.011, is_smart);
  if (view.layout_mode > 0.5 && view.layout_mode < 1.5) {
    let cross_lane = abs(ns.y - nd.y) > 0.18;
    base_a = base_a * select(1.15, 0.45, cross_lane);
  } else if (view.layout_mode > 3.5) {
    base_a = base_a * 0.65;
  }
  var col = vec4<f32>(0.22, 0.36, 0.54, base_a);

  // Lens-specific semantic tinting (kept clean in SMART so background never clogs)
  let lens_scale = select(1.0, 0.38, is_smart);
  if (view.lens_mode > 0.5 && view.lens_mode < 1.5) {
    // BLAST lens: sorry/axiom contagion paths
    let sc = epist[src_id].x;
    let dc = epist[dst_id].x;
    if ((dc == 3.0 || dc == 1.0) && (sc == 1.0 || sc == 3.0)) {
      col = vec4<f32>(0.98, 0.75, 0.14, select(0.30, 0.20, is_smart));
    } else if ((dc == 4.0 || dc == 2.0) && (sc == 2.0 || sc == 4.0)) {
      col = vec4<f32>(0.97, 0.44, 0.44, select(0.28, 0.20, is_smart));
    } else {
      col = vec4<f32>(0.12, 0.30, 0.24, base_a * 0.7);
    }
  } else if (view.lens_mode > 1.5 && view.lens_mode < 2.5) {
    let h = max(trail_heat, max(epist[src_id].z, epist[dst_id].z));
    col = vec4<f32>(0.14 + h * 0.22, 0.22 + h * 0.54, 0.34 + h * 0.64, base_a + h * 0.36);
  } else if (view.lens_mode > 2.5 && view.lens_mode < 3.5) {
    if (s_si_any && d_si_any) {
      if (s_si_dir || d_si_dir) {
        col = vec4<f32>(0.13, 0.85, 0.96, 0.74);
      } else {
        col = vec4<f32>(0.20, 0.83, 0.60, select(0.42, 0.28, is_smart));
      }
    } else {
      col = vec4<f32>(0.08, 0.11, 0.16, 0.0);
    }
  } else if (view.lens_mode > 3.5 && view.lens_mode < 4.5) {
    let mw = max(metrics[src_id].x, metrics[dst_id].x);
    col = vec4<f32>(0.16 + mw * 0.65, 0.32 + mw * 0.38, 0.48 + mw * 0.36, base_a + mw * 0.20 * lens_scale);
  } else if (view.lens_mode > 4.5 && view.lens_mode < 5.5) {
    let st = metrics[src_id].z;
    let dt = metrics[dst_id].z;
    if ((st > 4.5 && st < 5.5) || (dt > 4.5 && dt < 5.5)) {
      col = vec4<f32>(0.97, 0.44, 0.44, 0.26 * lens_scale);
    } else if ((st > 2.5 && st < 3.5) || (dt > 2.5 && dt < 3.5)) {
      col = vec4<f32>(0.18, 0.84, 0.96, 0.28 * lens_scale);
    } else {
      col = vec4<f32>(0.14, 0.20, 0.28, base_a);
    }
  } else if (view.lens_mode > 5.5 && view.lens_mode < 6.5) {
    let ch = max(metrics[src_id].w, metrics[dst_id].w);
    col = vec4<f32>(0.16 + ch * 0.82, 0.24 + ch * 0.42, 0.42 - ch * 0.18, base_a + ch * 0.28 * lens_scale);
  } else if (view.lens_mode > 9.5) {
    col = vec4<f32>(0.10, 0.14, 0.20, select(0.04, 0.014, is_smart));
  } else if (view.lens_mode > 6.5) {
    col = select(vec4<f32>(0.14, 0.20, 0.30, base_a), vec4<f32>(0.24, 0.48, 0.72, base_a + 0.10 * lens_scale), e_kind == 2u);
  }

  // Verified semantic edges: restrained in default STATUS/SMART (zero green diagonal wall!), luminous in EMPIRICAL/SILICON lenses
  let is_emp_lens = view.lens_mode > 9.5;
  let is_si_lens = view.lens_mode > 2.5 && view.lens_mode < 3.5;
  if (e_kind == 3u) {
    let ea = select(select(0.22, 0.055, is_smart), 0.54, is_emp_lens);
    col = vec4<f32>(0.08, 0.86, 0.58, ea);
  } else if (e_kind == 4u) {
    col = vec4<f32>(0.98, 0.80, 0.14, select(0.50, 0.86, is_si_lens));
  }

  // Live Build / Fail / Working causality edges (persistent session accomplishment fibers)
  var is_signal_edge = (e_kind == 4u) || (e_kind == 3u && is_emp_lens);
  if (s_st == 4u || d_st == 4u) {
    // FAILED fault causality: crisp crimson
    col = vec4<f32>(0.99, 0.34, 0.38, 0.70 + live_flash * 0.25);
    is_signal_edge = true;
  } else if (s_st == 2u) {
    // WORKING node's upstream imports: cyan-amber dependency inflow
    col = vec4<f32>(0.28, 0.82, 0.99, 0.52 + live_flash * 0.32);
    is_signal_edge = true;
  } else if (d_st == 2u) {
    // Downstream dependents waiting on a WORKING node
    col = vec4<f32>(0.98, 0.74, 0.20, 0.34 + live_flash * 0.26);
    is_signal_edge = true;
  } else if (s_st == 3u && d_st == 3u) {
    // Both BUILT this session: luminous emerald verified bridge
    col = vec4<f32>(0.14, 0.88, 0.58, 0.54 + live_flash * 0.34);
    is_signal_edge = true;
  } else if (d_st == 3u && d_live.y > 0.05) {
    // Freshly BUILT downstream unlock ripple
    col = vec4<f32>(0.14, 0.90, 0.62, 0.18 + d_live.y * 0.68);
    is_signal_edge = true;
  } else if (s_st == 3u && s_live.y > 0.05) {
    col = vec4<f32>(0.22, 0.80, 0.98, 0.16 + s_live.y * 0.52);
    is_signal_edge = true;
  }

  // Selection cone & zero-click Hover 1-hop X-ray spotlight override
  if (view.has_sel > 0.5) {
    if ((s_cone > 0.5 && s_cone < 1.5) && (d_cone > 0.5 && d_cone < 1.5)) {
      col = vec4<f32>(0.22, 0.80, 0.99, 0.78);
    } else if ((s_cone > 1.5) && (d_cone > 1.5 || (d_cone > 0.5 && d_cone < 1.5))) {
      col = vec4<f32>(0.16, 0.88, 0.60, 0.78);
    } else {
      col.a = select(0.016, 0.0, is_smart);
    }
  } else if (view.has_hover > 0.5) {
    if (s_hov == 1u && d_hov == 2u) {
      // Direct upstream import of hovered node (cyan)
      col = vec4<f32>(0.24, 0.84, 1.00, 0.84);
    } else if (d_hov == 1u && s_hov == 3u) {
      // Direct downstream dependent of hovered node (emerald)
      col = vec4<f32>(0.16, 0.90, 0.62, 0.84);
    } else if (!is_signal_edge) {
      col.a = col.a * 0.35;
    }
  } else if (view.live_focus > 0.5 && !is_signal_edge) {
    col.a = 0.0;
  }

  if (col.a <= 0.002) {
    var skip_e: VSOut;
    skip_e.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    skip_e.col = vec4<f32>(0.0);
    return skip_e;
  }

  // Subtle directional gradient along fiber (dimmer at dependency base, crisper arriving at dependent)
  col.a = col.a * (0.76 + 0.24 * t);

  let pt = bezier_bundled(vec2<f32>(nd.x, nd.y), vec2<f32>(ns.x, ns.y), edge_ctrl[e_idx], t);
  let cx = (pt.x + view.pan.x) * view.zoom / view.aspect;
  let cy = (pt.y + view.pan.y) * view.zoom;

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

// Dual-mode optical particle renderer (additive blended):
// mode=0: tangent-aligned tapered light streaks gliding along Holten-bundled Bezier fibers
// mode=1: velocity-stretched free-physics micro-sparks emitted on BUILT / FAILED / WORKING events
const PARTICLE_RENDER_WGSL = `
struct Node {
  x: f32,
  y: f32,
  flags_meta: u32,
  radius: f32,
};
struct Particle {
  p0: vec4<f32>,
  p1: vec4<f32>,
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
  wire_mode: f32,
  has_hover: f32,
  live_focus: f32,
};
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> edges: array<vec2<u32>>;
@group(0) @binding(2) var<storage, read> particles: array<Particle>;
@group(0) @binding(3) var<uniform> view: View;
@group(0) @binding(4) var<storage, read> edge_ctrl: array<vec2<f32>>;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) col: vec4<f32>,
};

fn particle_color(kind: f32) -> vec3<f32> {
  if (kind < 0.5) { return vec3<f32>(0.24, 0.84, 1.00); } // 0: optical cyan (upstream / inflow)
  if (kind < 1.5) { return vec3<f32>(0.16, 0.92, 0.64); } // 1: pure emerald (downstream / built)
  if (kind < 2.5) { return vec3<f32>(0.99, 0.84, 0.26); } // 2: radiant gold (milestone / B3)
  if (kind < 3.5) { return vec3<f32>(1.00, 0.36, 0.40); } // 3: crisp crimson (fail / fault)
  return vec3<f32>(0.99, 0.74, 0.18);                     // 4: warm amber (working / sorry)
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
  out.uv = q;

  let inv_w = 2.0 / max(1.0, view.vp_w);
  let inv_h = 2.0 / max(1.0, view.vp_h);

  if (p.p1.x < 0.5) {
    // Fiber-guided optical photon streak
    if (p.p0.z <= 0.0) {
      out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
      out.col = vec4<f32>(0.0);
      return out;
    }
    let e_idx = u32(p.p0.x + 0.5);
    let e = edges[e_idx];
    let ns = nodes[e.x];
    let nd = nodes[e.y];
    let p0 = vec2<f32>(nd.x, nd.y);
    let p1 = vec2<f32>(ns.x, ns.y);
    let c = edge_ctrl[e_idx];
    let t_raw = p.p0.y;
    let t = select(t_raw, 1.0 - t_raw, p.p1.w < 0.0);
    let u = 1.0 - t;
    let pt = u * u * p0 + 2.0 * u * t * c + t * t * p1;
    var tan_w = 2.0 * u * (c - p0) + 2.0 * t * (p1 - c);
    if (p.p1.w < 0.0) { tan_w = -tan_w; }
    // Convert world tangent to pixel tangent for crisp directional streak orientation
    let tan_px = vec2<f32>(tan_w.x * view.zoom * view.vp_w / max(0.1, view.aspect), tan_w.y * view.zoom * view.vp_h);
    let tlen = length(tan_px);
    let dir = select(vec2<f32>(1.0, 0.0), tan_px / tlen, tlen > 1e-4);
    let perp = vec2<f32>(-dir.y, dir.x);

    let len_px = 7.5;
    let wid_px = 2.1;
    let off_px = dir * (q.x * len_px) + perp * (q.y * wid_px);
    let cx = (pt.x + view.pan.x) * view.zoom / view.aspect;
    let cy = (pt.y + view.pan.y) * view.zoom;
    let fade = sin(t_raw * 3.14159265);
    let rgb = particle_color(p.p0.w);
    out.pos = vec4<f32>(cx + off_px.x * inv_w, cy + off_px.y * inv_h, 0.0, 1.0);
    out.col = vec4<f32>(rgb, 0.88 * (0.20 + 0.80 * fade));
    return out;
  } else {
    // Free-physics optical spark (BUILT starburst / FAILED snap / WORKING tick)
    let life = p.p1.y;
    let max_l = max(0.01, p.p1.z);
    if (life <= 0.0) {
      out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
      out.col = vec4<f32>(0.0);
      return out;
    }
    let lf = clamp(life / max_l, 0.0, 1.0);
    let kind_sz = p.p1.w;
    let kind = floor(kind_sz);
    let sz_frac = fract(kind_sz);
    let base_r = 2.0 + sz_frac * 3.2;
    let vel_px = vec2<f32>(p.p0.z * view.zoom * view.vp_w / max(0.1, view.aspect), p.p0.w * view.zoom * view.vp_h);
    let vlen = length(vel_px);
    let dir = select(vec2<f32>(1.0, 0.0), vel_px / vlen, vlen > 1e-4);
    let perp = vec2<f32>(-dir.y, dir.x);
    let stretch = min(11.0, base_r + vlen * 0.022);
    let off_px = dir * (q.x * stretch) + perp * (q.y * base_r);
    let cx = (p.p0.x + view.pan.x) * view.zoom / view.aspect;
    let cy = (p.p0.y + view.pan.y) * view.zoom;
    let rgb = particle_color(kind);
    let alpha = lf * lf * 0.96;
    out.pos = vec4<f32>(cx + off_px.x * inv_w, cy + off_px.y * inv_h, 0.0, 1.0);
    out.col = vec4<f32>(rgb, alpha);
    return out;
  }
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4<f32> {
  // Elliptical optical core + soft exponential tail
  let r2 = in.uv.x * in.uv.x + in.uv.y * in.uv.y;
  if (r2 > 1.0) { discard; }
  let core = exp(-r2 * 4.8);
  let hot = exp(-r2 * 14.0) * 0.65;
  let rgb = mix(in.col.rgb, vec3<f32>(1.0, 1.0, 1.0), hot);
  return vec4<f32>(rgb, in.col.a * core);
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
  wire_mode: f32,
  has_hover: f32,
  live_focus: f32,
};
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> state: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> epist: array<vec4<f32>>;
@group(0) @binding(3) var<uniform> view: View;
@group(0) @binding(4) var<storage, read> metrics: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> dyn_radii: array<f32>;
@group(0) @binding(6) var<storage, read> ext_meta: array<vec4<f32>>;
@group(0) @binding(7) var<storage, read> live: array<vec4<f32>>;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) col: vec4<f32>,
  @location(2) pulse: f32,
  @location(3) heat: f32,
  @location(4) shape: f32,
  @location(5) decl_d: f32,
  @location(6) live_st: f32,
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
  let lv = live[iid];
  let flags = (n.flags_meta >> 16u) & 0xffffu;
  let cone = st.x;
  let live_p = max(st.y, lv.y);
  let lv_st = u32(lv.x + 0.5);
  let hov_tag = u32(lv.z + 0.5);
  let z_bits = u32(st.z + 0.5);
  if ((z_bits & 256u) != 0u) {
    var hide_n: VSOut;
    hide_n.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    hide_n.uv = vec2<f32>(0.0);
    hide_n.col = vec4<f32>(0.0);
    hide_n.pulse = 0.0;
    hide_n.heat = 0.0;
    hide_n.shape = 0.0;
    hide_n.decl_d = 0.0;
    hide_n.live_st = 0.0;
    return hide_n;
  }
  let is_focus = (z_bits & 1u) != 0u;
  let is_match = (z_bits & 2u) != 0u;
  let is_pillar = (z_bits & 4u) != 0u;
  let shape_id = (z_bits >> 3u) & 7u;
  let is_si_dir = (z_bits & 64u) != 0u;
  let is_si_cone = (z_bits & 128u) != 0u;
  let trail = st.w;

  var base_col = vec3<f32>(0.15, 0.66, 0.49);
  var r_mult = 1.0;
  var alpha = 0.82;

  if (view.lens_mode < 0.5) {
    if ((flags & 2u) != 0u) { base_col = vec3<f32>(0.92, 0.68, 0.18); alpha = 0.90; }
    else if ((flags & 4u) != 0u) { base_col = vec3<f32>(0.88, 0.40, 0.44); alpha = 0.90; }
    else if ((flags & 8u) != 0u) { base_col = vec3<f32>(0.36, 0.43, 0.54); alpha = 0.68; }
    if (is_pillar) { r_mult = 1.16; alpha = 0.92; }
  } else if (view.lens_mode < 1.5) {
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
    let h = clamp(max(max(trail, lv.w), ep.z), 0.0, 1.0);
    if (h < 0.04) {
      base_col = vec3<f32>(0.16, 0.22, 0.30);
    } else if (h < 0.45) {
      base_col = mix(vec3<f32>(0.18, 0.40, 0.68), vec3<f32>(0.22, 0.74, 0.97), (h - 0.04) / 0.41);
    } else {
      base_col = mix(vec3<f32>(0.22, 0.74, 0.97), vec3<f32>(0.99, 0.82, 0.28), (h - 0.45) / 0.55);
    }
    r_mult = 0.88 + h * 0.95;
  } else if (view.lens_mode < 3.5) {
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
    let tc = mt.z;
    if (tc > 5.5) { base_col = vec3<f32>(0.38, 0.44, 0.54); alpha = 0.65; }
    else if (tc > 4.5) { base_col = vec3<f32>(0.98, 0.36, 0.42); r_mult = 1.38; alpha = 1.0; }
    else if (tc > 3.5) { base_col = vec3<f32>(0.98, 0.75, 0.14); r_mult = 1.28; alpha = 1.0; }
    else if (tc > 2.5) { base_col = vec3<f32>(0.16, 0.88, 0.98); r_mult = 1.42; alpha = 1.0; }
    else if (tc > 1.5) { base_col = vec3<f32>(0.76, 0.52, 0.99); r_mult = 1.24; alpha = 1.0; }
    else if (tc > 0.5) { base_col = vec3<f32>(0.20, 0.83, 0.60); }
    else { base_col = vec3<f32>(0.36, 0.46, 0.60); alpha = 0.72; }
  } else if (view.lens_mode < 6.5) {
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
    if (em.x < -0.5) { base_col = vec3<f32>(0.62, 0.48, 0.96); alpha = 0.72; }
    else if (em.x >= 0.80) { base_col = vec3<f32>(0.20, 0.86, 0.62); r_mult = 1.18; alpha = 0.98; }
    else if (em.x >= 0.30) { base_col = vec3<f32>(0.22, 0.76, 0.97); r_mult = 1.05; }
    else { base_col = vec3<f32>(0.98, 0.72, 0.18); alpha = 0.86; }
  } else if (view.lens_mode < 8.5) {
    let sg = em.y;
    if (sg > 7.5) { base_col = vec3<f32>(0.76, 0.52, 0.99); r_mult = 1.35; }
    else if (sg > 5.5) { base_col = vec3<f32>(0.98, 0.38, 0.44); r_mult = 1.42; alpha = 1.0; }
    else if (sg > 4.5) { base_col = vec3<f32>(0.98, 0.75, 0.14); r_mult = 1.35; alpha = 1.0; }
    else if (sg > 2.5) { base_col = vec3<f32>(0.18, 0.84, 0.98); r_mult = 1.35; alpha = 1.0; }
    else if (sg > 0.5) { base_col = vec3<f32>(0.18, 0.86, 0.58); r_mult = 1.35; alpha = 1.0; }
    else { base_col = vec3<f32>(0.22, 0.28, 0.38); alpha = 0.32; }
  } else if (view.lens_mode < 9.5) {
    let kc = clamp(em.z, 0.0, 1.0);
    if (kc < 0.28) { base_col = mix(vec3<f32>(0.14, 0.20, 0.34), vec3<f32>(0.14, 0.62, 0.74), kc / 0.28); }
    else if (kc < 0.62) { base_col = mix(vec3<f32>(0.14, 0.62, 0.74), vec3<f32>(0.99, 0.78, 0.22), (kc - 0.28) / 0.34); }
    else { base_col = mix(vec3<f32>(0.99, 0.78, 0.22), vec3<f32>(0.98, 0.34, 0.76), (kc - 0.62) / 0.38); r_mult = 1.08 + (kc - 0.62) * 0.85; }
  } else if (view.lens_mode < 10.5) {
    let epk = u32(em.w + 0.5);
    let etier = epk & 7u;
    let has_cdef = (epk & 8u) != 0u;
    if (etier == 4u) { base_col = vec3<f32>(0.02, 0.96, 1.00); r_mult = 1.66; alpha = 1.0; }
    else if (etier == 5u) { base_col = vec3<f32>(0.16, 0.88, 0.92); r_mult = 1.56; alpha = 1.0; }
    else if (etier == 3u) { base_col = vec3<f32>(0.06, 0.88, 0.56); r_mult = 1.52; alpha = 1.0; }
    else if (etier == 2u) { base_col = select(vec3<f32>(0.88, 0.34, 0.94), vec3<f32>(0.99, 0.44, 0.36), has_cdef); r_mult = 1.32; alpha = 0.98; }
    else if (etier == 1u) { base_col = vec3<f32>(0.22, 0.78, 0.98); r_mult = 1.24; alpha = 0.95; }
    else { base_col = vec3<f32>(0.20, 0.26, 0.36); r_mult = 0.82; alpha = 0.24; }
  } else {
    let pk = u32(em.w + 0.5);
    let wp = f32((pk >> 4u) & 63u);
    let wc = f32((pk >> 10u) & 63u);
    let wi = f32((pk >> 16u) & 63u);
    let role2 = (pk >> 22u) & 3u;
    let wsum = wp + wc + wi;
    if (wsum > 0.5) {
      let inv = 1.0 / wsum;
      base_col = (wp * inv) * vec3<f32>(0.961, 0.620, 0.043)
               + (wc * inv) * vec3<f32>(0.133, 0.827, 0.933)
               + (wi * inv) * vec3<f32>(0.659, 0.333, 0.969);
      r_mult = select(1.06, 1.48, role2 == 3u);
      alpha = select(0.92, 1.0, role2 == 3u);
    } else {
      base_col = vec3<f32>(0.24, 0.30, 0.42);
      alpha = 0.45;
    }
  }

  let shape_boost = select(0.90, 1.0, shape_id == 0u);
  let base_rad = dyn_radii[iid];
  let sec_dim = select(mt.y, mt.x, view.size_mode > 0.5 && view.size_mode < 1.5);
  var r_px = max(1.85, base_rad * 0.75 * r_mult * shape_boost * clamp(sqrt(view.zoom), 0.72, 2.15));

  // Persistent Live Session Status (WORKING / BUILT / FAILED / SORRY / ACTIVE)
  if (lv_st == 4u) {
    base_col = vec3<f32>(1.00, 0.34, 0.38);
    r_px = max(r_px * 1.44, 5.8);
    alpha = 1.0;
  } else if (lv_st == 2u) {
    let breath = 0.5 + 0.5 * sin(view.time * 4.2 + f32(iid) * 0.7);
    base_col = mix(vec3<f32>(0.22, 0.84, 1.00), vec3<f32>(0.99, 0.80, 0.24), breath * 0.42);
    r_px = max(r_px * 1.38, 5.4) + breath * 1.1;
    alpha = 1.0;
  } else if (lv_st == 3u) {
    // BUILT accomplishment jewel: crisp luminous emerald-mint
    base_col = mix(vec3<f32>(0.12, 0.92, 0.62), vec3<f32>(0.95, 0.99, 0.76), clamp(lv.y * 0.65, 0.0, 0.65));
    r_px = max(r_px * 1.26, 4.6) + lv.y * 3.4;
    alpha = 1.0;
  } else if (lv_st == 5u) {
    base_col = vec3<f32>(0.99, 0.75, 0.14);
    r_px = max(r_px * 1.24, 4.5);
    alpha = 1.0;
  } else if (lv_st == 1u) {
    base_col = mix(base_col, vec3<f32>(0.24, 0.82, 0.99), 0.58);
    r_px = r_px * 1.12;
    alpha = 0.98;
  }

  // Live Focus spotlight: softly dim untouched modules so accomplishments & live work own the screen
  if (view.live_focus > 0.5 && lv_st == 0u && hov_tag == 0u && !is_focus && !is_match) {
    alpha = min(alpha, 0.17);
  }

  // Hover 1-hop X-ray spotlight (zero node movement — rock-steady under pointer!)
  if (view.has_hover > 0.5 && view.has_sel < 0.5) {
    if (hov_tag == 1u) {
      base_col = vec3<f32>(1.0, 1.0, 1.0);
      r_px = r_px * 1.40;
      alpha = 1.0;
    } else if (hov_tag == 2u) {
      base_col = mix(base_col, vec3<f32>(0.24, 0.84, 1.00), 0.65);
      r_px = r_px * 1.16;
      alpha = 1.0;
    } else if (hov_tag == 3u) {
      base_col = mix(base_col, vec3<f32>(0.16, 0.90, 0.62), 0.65);
      r_px = r_px * 1.16;
      alpha = 1.0;
    } else if (lv_st == 0u && view.has_search < 0.5) {
      alpha = min(alpha, 0.24);
    }
  }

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

  if (live_p > 0.04) {
    var pcol = vec3<f32>(0.24, 0.82, 1.00);
    if (ep.w > 0.5 && ep.w < 1.5) { pcol = vec3<f32>(0.98, 0.75, 0.14); }
    else if (ep.w > 1.5 && ep.w < 2.5) { pcol = vec3<f32>(0.16, 0.92, 0.62); }
    else if (ep.w > 2.5) { pcol = vec3<f32>(1.00, 0.34, 0.38); }
    base_col = mix(base_col, pcol, clamp(live_p * 0.85, 0.0, 0.85));
    r_px = r_px + live_p * 4.2;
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
  out.pulse = live_p;
  out.heat = max(trail, lv.w);
  out.shape = f32(shape_id);
  out.decl_d = sec_dim;
  out.live_st = f32(lv_st);
  return out;
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4<f32> {
  let sh = u32(in.shape + 0.5);
  var d: f32 = length(in.uv);
  var inner_mask: f32 = 1.0;

  if (sh == 1u) {
    d = (abs(in.uv.x) + abs(in.uv.y)) * 0.98;
  } else if (sh == 2u) {
    let p = abs(in.uv);
    d = max(p.y * 1.12, p.x * 0.96 + p.y * 0.56);
  } else if (sh == 3u) {
    d = max(-in.uv.y / 0.65, (abs(in.uv.x) * 0.8660254 + in.uv.y * 0.5) / 0.48);
  } else if (sh == 4u) {
    d = max(abs(in.uv.x), abs(in.uv.y)) * 1.18;
  } else if (sh == 5u) {
    if (d < 0.40) { discard; }
    inner_mask = smoothstep(0.40, 0.56, d);
  }

  if (d > 1.0) { discard; }
  let edge = smoothstep(1.0, 0.74, d) * inner_mask;
  let rim = select(0.0, smoothstep(0.68, 0.90, d) * 0.35, sh != 0u && sh != 5u);
  let ring = select(0.0, smoothstep(0.56, 0.84, d) * (1.0 - smoothstep(0.84, 1.0, d)), in.pulse > 0.06 || in.live_st > 1.5);
  let dd = clamp(in.decl_d, 0.0, 1.0);
  let core_glow = select(0.0, smoothstep(0.54, 0.10, d) * (dd * dd * 0.52 + select(0.0, 0.32, in.live_st > 1.5)), sh != 5u);
  let has_shell = sh != 5u && dd > 0.54;
  let shell_groov = select(1.0, 1.0 - 0.44 * smoothstep(0.54, 0.65, d) * (1.0 - smoothstep(0.70, 0.80, d)), has_shell);
  let shell_hi = select(0.0, smoothstep(0.74, 0.88, d) * (1.0 - smoothstep(0.92, 1.0, d)) * ((dd - 0.54) / 0.46) * 0.52, has_shell);
  let body_col = in.col.rgb * shell_groov;
  let hi_tint = select(vec3<f32>(0.86, 0.98, 1.0), vec3<f32>(1.0, 0.95, 0.86), in.live_st > 2.5 && in.live_st < 3.5);
  let c = mix(body_col, hi_tint, clamp(ring * 0.85 + rim + core_glow + shell_hi, 0.0, 1.0));
  return vec4<f32>(c, in.col.a * edge);
}
`;

// Restrained Half-Res OLED Bloom Emitter Pass (renders ONLY active live / hover / landmark optical halos)
const GLOW_NODE_WGSL = `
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
  wire_mode: f32,
  has_hover: f32,
  live_focus: f32,
};
@group(0) @binding(0) var<storage, read> nodes: array<Node>;
@group(0) @binding(1) var<storage, read> state: array<vec4<f32>>;
@group(0) @binding(2) var<uniform> view: View;
@group(0) @binding(3) var<storage, read> dyn_radii: array<f32>;
@group(0) @binding(4) var<storage, read> ext_meta: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> live: array<vec4<f32>>;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) col: vec4<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VSOut {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>(-1.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>( 1.0, 1.0)
  );
  let q = quad[vid];
  let st = state[iid];
  let z_bits = u32(st.z + 0.5);
  var out: VSOut;
  out.uv = q;
  if ((z_bits & 256u) != 0u) {
    out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    out.col = vec4<f32>(0.0);
    return out;
  }

  let lv = live[iid];
  let lv_st = u32(lv.x + 0.5);
  let hov_tag = u32(lv.z + 0.5);
  let is_focus = (z_bits & 1u) != 0u;
  let is_match = (z_bits & 2u) != 0u;
  let is_pillar = (z_bits & 4u) != 0u;
  let is_si_dir = (z_bits & 64u) != 0u;
  let epk = u32(ext_meta[iid].w + 0.5);
  let etier = epk & 7u;
  let flash = max(st.y, lv.y);

  var glow_rgb = vec3<f32>(0.0);
  var energy = 0.0;
  var r_scale = 2.8;

  if (lv_st == 4u) {
    let pulse = 0.80 + 0.20 * sin(view.time * 5.2);
    glow_rgb = vec3<f32>(1.00, 0.24, 0.30);
    energy = 0.82 * pulse + flash * 0.45;
    r_scale = 4.2;
  } else if (lv_st == 2u) {
    let breath = 0.72 + 0.28 * sin(view.time * 3.8 + f32(iid) * 0.7);
    glow_rgb = vec3<f32>(0.22, 0.82, 1.00);
    energy = 0.64 * breath + flash * 0.35;
    r_scale = 3.8;
  } else if (lv_st == 3u) {
    glow_rgb = mix(vec3<f32>(0.10, 0.90, 0.58), vec3<f32>(0.98, 0.86, 0.32), clamp(flash * 0.55, 0.0, 0.55));
    energy = 0.44 + flash * 0.75;
    r_scale = 3.6 + flash * 1.4;
  } else if (lv_st == 5u) {
    glow_rgb = vec3<f32>(0.98, 0.72, 0.14);
    energy = 0.40 + flash * 0.35;
    r_scale = 3.2;
  } else if (is_focus || hov_tag == 1u || is_match) {
    glow_rgb = vec3<f32>(0.36, 0.86, 1.00);
    energy = 0.52;
    r_scale = 3.5;
  } else if (lv_st == 1u || flash > 0.08) {
    glow_rgb = vec3<f32>(0.22, 0.78, 0.98);
    energy = 0.20 + flash * 0.45;
    r_scale = 3.0;
  } else if (view.live_focus < 0.5 && view.has_sel < 0.5 && view.has_hover < 0.5) {
    // Whisper-quiet starlight on verified landmarks when idle/standby so live activity owns HDR bloom
    let role2 = (epk >> 22u) & 3u;
    if (view.lens_mode > 10.5 && role2 == 3u) {
      glow_rgb = vec3<f32>(1.00, 0.94, 0.54);
      energy = 0.24;
      r_scale = 3.1;
    } else if (etier == 4u) {
      glow_rgb = vec3<f32>(0.02, 0.96, 1.00);
      energy = select(0.14, 0.24, view.lens_mode > 9.5);
      r_scale = 2.9;
    } else if (is_si_dir) {
      glow_rgb = vec3<f32>(0.98, 0.80, 0.14);
      energy = select(0.12, 0.24, view.lens_mode > 2.5 && view.lens_mode < 3.5);
      r_scale = 2.8;
    } else if (is_pillar) {
      glow_rgb = vec3<f32>(0.72, 0.48, 0.98);
      energy = select(0.07, 0.15, view.zoom >= 1.15);
      r_scale = 2.3;
    }
  }

  if (energy <= 0.01) {
    out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    out.col = vec4<f32>(0.0);
    return out;
  }

  let n = nodes[iid];
  let r_px = max(4.0, dyn_radii[iid] * clamp(sqrt(view.zoom), 0.74, 2.15)) * r_scale;
  let cx = (n.x + view.pan.x) * view.zoom / view.aspect;
  let cy = (n.y + view.pan.y) * view.zoom;
  let rx = (r_px * 2.0) / max(1.0, view.vp_w);
  let ry = (r_px * 2.0) / max(1.0, view.vp_h);

  out.pos = vec4<f32>(cx + q.x * rx, cy + q.y * ry, 0.0, 1.0);
  out.col = vec4<f32>(glow_rgb, energy);
  return out;
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4<f32> {
  let r2 = dot(in.uv, in.uv);
  if (r2 > 1.0) { discard; }
  let fall = exp(-r2 * 4.2) * (1.0 - r2);
  return vec4<f32>(in.col.rgb, in.col.a * fall);
}
`;

// 9-tap separable Gaussian blur for half-res OLED HDR bloom
const BLOOM_BLUR_WGSL = `
struct BlurDir {
  step: vec2<f32>,
  pad: vec2<f32>,
};
@group(0) @binding(0) var src_tex: texture_2d<f32>;
@group(0) @binding(1) var src_smp: sampler;
@group(0) @binding(2) var<uniform> bdir: BlurDir;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VSOut {
  var p = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0)
  );
  let xy = p[vid];
  var out: VSOut;
  out.pos = vec4<f32>(xy, 0.0, 1.0);
  out.uv = vec2<f32>(xy.x * 0.5 + 0.5, 0.5 - xy.y * 0.5);
  return out;
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4<f32> {
  let d = bdir.step;
  var acc = textureSample(src_tex, src_smp, in.uv) * 0.227027;
  acc += (textureSample(src_tex, src_smp, in.uv + d * 1.384615) + textureSample(src_tex, src_smp, in.uv - d * 1.384615)) * 0.316216;
  acc += (textureSample(src_tex, src_smp, in.uv + d * 3.230769) + textureSample(src_tex, src_smp, in.uv - d * 3.230769)) * 0.070270;
  return acc;
}
`;

// Restrained tone-mapped additive composite onto #000000 OLED swapchain
const BLOOM_COMP_WGSL = `
@group(0) @binding(0) var bloom_tex: texture_2d<f32>;
@group(0) @binding(1) var bloom_smp: sampler;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs(@builtin(vertex_index) vid: u32) -> VSOut {
  var p = array<vec2<f32>, 3>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0)
  );
  let xy = p[vid];
  var out: VSOut;
  out.pos = vec4<f32>(xy, 0.0, 1.0);
  out.uv = vec2<f32>(xy.x * 0.5 + 0.5, 0.5 - xy.y * 0.5);
  return out;
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4<f32> {
  let raw = textureSample(bloom_tex, bloom_smp, in.uv).rgb;
  // Soft shoulder prevents overlapping blooms from washing out into harsh blobs
  let toned = (raw / (vec3<f32>(1.0) + raw * 0.55)) * 0.58;
  return vec4<f32>(toned, 1.0);
}
`;

function shortModName(path) {
  const parts = path.split('.');
  return parts.length > 2 ? parts.slice(-2).join('.') : path;
}

const GRAPH_SVG_NS = 'http://www.w3.org/2000/svg';
const GRAPH_LEAN_MOD_RE = /^(?:PhysProof|QuantumInfo|ClassicalInfo)(?:\.[A-Z][A-Za-z0-9_'-]*)+$/;
const GRAPH_DUP_ROOT_RE = /^(PhysProof|QuantumInfo|ClassicalInfo)\.\1\./;
const GRAPH_TEXT_DOTTED_RE = /\b((?:PhysProof|QuantumInfo|ClassicalInfo)(?:\.[A-Z][A-Za-z0-9_'-]*)+)\b/g;
const GRAPH_TEXT_SLASH_RE = /(?:^|[\s(`'"[\]:,/])((?:(?:PhysProof|QuantumInfo|ClassicalInfo)\/)+[A-Z][A-Za-z0-9_'-]*(?:\/[A-Z][A-Za-z0-9_'-]*)*)\.lean\b/g;
const GRAPH_TEXT_LEAF_RE = /(?:^|[\s(`'"[\]:,/])([A-Z][A-Za-z0-9_]{2,})\.lean\b/g;

const GRAPH_TACTIC_SPECS = [
  { id: 'bv', label: 'bv_decide', cls: 'glr-tac-bv', re: /\b(?:bv_decide|native_decide|decide)\b/g },
  { id: 'simp', label: 'simp', cls: 'glr-tac-simp', re: /\b(?:simp_all|dsimp|simp)\b/g },
  { id: 'alg', label: 'ring/alg', cls: 'glr-tac-alg', re: /\b(?:field_simp|norm_num|ring|abel|module)\b/g },
  { id: 'lin', label: 'omega/lin', cls: 'glr-tac-lin', re: /\b(?:nlinarith|linarith|positivity|gcongr|omega)\b/g },
  { id: 'auto', label: 'aesop/grind', cls: 'glr-tac-auto', re: /\b(?:aesop|grind|tauto)\b/g },
  { id: 'term', label: 'rw/exact', cls: 'glr-tac-term', re: /\b(?:refine|induction|cases|exact|apply|rw)\b/g },
];

const GRAPH_AUDIT_RE = /\b(?:audit|axiom|axioms|cic_0|propext|zero[-_ ]?axiom|assert_pure_kernel|pure_kernel|linter|opaque|closure|closures|guard|gate|escape hatch)\b/i;
const GRAPH_EXPED_RE = /\b(?:parallel execution|independent tracks|purification sweep|expedition|breakthrough|subagent|swarm|five .* tracks|all \d+ closures)\b/i;
const GRAPH_SEMANTIC_HINTS = [
  [/\bkerr\b.*\barea\b|\bgw250114\b/i, ['KerrAreaSpinBridge', 'KerrRingdownShadowBridge']],
  [/\bcosmolog\w*\b.*\bldl|\bdesi\b|\bexpansion\s*growth/i, ['ExpansionGrowthBridge']],
  [/\bcms\b.*\bdimuon|\bdrell[- ]?yan/i, ['CmsDimuon', 'CMSDimuon', 'MicroKernel']],
  [/\bnist\b.*\b(?:100m|lhv|bell)/i, ['Hensen2015', 'MicroKernel']],
  [/\bzero[-_ ]?axiom\s*kit\b/i, ['PhysProof.Util.ZeroAxiomKit']],
  [/\bassert_pure_kernel\b|\bassertpurekernel\b/i, ['PhysProof.Util.AssertPureKernel']],
  [/\bheadline\s*scope\s*ledger\b/i, ['PhysProof.Validation.HeadlineScopeLedger']],
  [/\broot\s*gates?\b/i, ['PhysProof.Validation.RootGates']],
  [/\btag\s*registry\b/i, ['PhysProof.Validation.TagRegistry']],
  [/\bmicro\s*kernel\b/i, ['PhysProof.Validation.RawData.MicroKernel']],
];

export function normalizeGraphModPath(name) {
  if (typeof name !== 'string') return '';
  let s = name.trim().replace(/\.lean$/i, '').replace(/[\\/]/g, '.');
  while (GRAPH_DUP_ROOT_RE.test(s)) s = s.replace(GRAPH_DUP_ROOT_RE, '$1.');
  if (s === 'PhysProof.git') return '';
  return GRAPH_LEAN_MOD_RE.test(s) ? s : '';
}

export function extractGraphTactics(text) {
  if (typeof text !== 'string' || !text) return [];
  const hits = [];
  for (const sp of GRAPH_TACTIC_SPECS) {
    sp.re.lastIndex = 0;
    let cnt = 0;
    while (sp.re.exec(text) !== null) cnt++;
    if (cnt > 0) hits.push({ id: sp.id, label: sp.label, cls: sp.cls, count: cnt });
  }
  return hits;
}

export function extractEventModuleCandidates(ev, leafLookup = null, virtualLeafLookup = null) {
  if (!ev) return [];
  const out = [];
  const seen = new Set();
  const push = (m) => {
    const clean = normalizeGraphModPath(m);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  };
  if (ev.module) push(ev.module);
  const text = typeof ev.text === 'string' ? ev.text : '';
  if (!text) return out;

  let m;
  GRAPH_TEXT_DOTTED_RE.lastIndex = 0;
  while ((m = GRAPH_TEXT_DOTTED_RE.exec(text)) !== null) push(m[1]);
  GRAPH_TEXT_SLASH_RE.lastIndex = 0;
  while ((m = GRAPH_TEXT_SLASH_RE.exec(text)) !== null) push(m[1]);

  if (leafLookup || virtualLeafLookup) {
    GRAPH_TEXT_LEAF_RE.lastIndex = 0;
    while ((m = GRAPH_TEXT_LEAF_RE.exec(text)) !== null) {
      const stem = m[1];
      const hit = leafLookup?.get(stem) || virtualLeafLookup?.get(stem);
      if (hit) push(hit);
    }
    if (ev.kind === 'thinking' || (ev.kind === 'status' && text.startsWith('[DISPATCH'))) {
      for (const [re, targets] of GRAPH_SEMANTIC_HINTS) {
        if (!re.test(text)) continue;
        for (const t of targets) {
          if (t.includes('.')) push(t);
          else {
            const hit = leafLookup?.get(t) || virtualLeafLookup?.get(t);
            if (hit) push(hit);
          }
        }
      }
    }
  }
  return out;
}

export function classifyLiveActivityOp(ev) {
  const k = (ev?.kind || 'status').toLowerCase();
  const text = String(ev?.text || '');
  const low = text.trimStart().toLowerCase();
  const tactics = k === 'thinking' || k === 'lean' ? extractGraphTactics(text) : [];
  const isAudit = GRAPH_AUDIT_RE.test(text);
  const isExpeditionFanout = GRAPH_EXPED_RE.test(text);

  if (k === 'status' && low.startsWith('[dispatch')) {
    return {
      kind: 'dispatch',
      code: 'DISPATCH',
      label: 'DISPATCH',
      count: 1,
      pulseKind: 4,
      inward: false,
      tactics,
      isAudit,
      isExpeditionFanout: true,
    };
  }
  if (low.startsWith('error:') || low.startsWith('✖') || low.includes(': error:') || low.includes('build failed') || low.includes('exit=1')) {
    return { kind: 'fail', code: 'FAIL', label: 'FAIL ✕', count: 1, pulseKind: 3, inward: false, tactics, isAudit, isExpeditionFanout: false };
  }
  if (low.includes("declaration uses 'sorry'") || low.includes('declaration uses `sorry`')) {
    return { kind: 'sorry', code: 'SORRY', label: 'SORRY', count: 1, pulseKind: 1, inward: false, tactics, isAudit, isExpeditionFanout: false };
  }
  if (
    low.includes('] built ') ||
    low.startsWith('built ') ||
    low.includes('build completed successfully') ||
    low.includes('uncached pass') ||
    low.includes('does not depend on any axioms')
  ) {
    const mBuiltMod = /(?:\[\d+\/\d+\]\s+)?built\s+([A-Za-z0-9_.:-]+)/i.exec(text);
    const builtTarget = mBuiltMod ? mBuiltMod[1] : '';
    const isToolchainDep =
      Boolean(builtTarget) &&
      !/^(?:PhysProof|QuantumInfo|ClassicalInfo|PhysProofOS|PhysProofISA|PhysProofSoC|PhysProofSystem|LeanOS)(?:\.|$)/.test(builtTarget);
    if (isToolchainDep) {
      return { kind: 'lean', code: 'LEAN', label: 'L∃∀N', count: 1, pulseKind: 2, inward: false, tactics, isAudit, isExpeditionFanout: false };
    }
    return { kind: 'built', code: 'BUILT', label: 'BUILT ✓', count: 1, pulseKind: 2, inward: false, tactics, isAudit, isExpeditionFanout: false };
  }
  if (low.includes('] building ') || low.startsWith('building ') || low.includes('] compiling ')) {
    return { kind: 'working', code: 'BUILD', label: 'BUILDING', count: 1, pulseKind: 0, inward: false, tactics, isAudit, isExpeditionFanout: false };
  }
  if (k === 'tool') {
    const mInv = /^invoked:\s*(.+)$/i.exec(text.trim());
    const rawNames = mInv ? mInv[1].split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : [];
    const counts = { agent: 0, edit: 0, exec: 0, read: 0, other: 0 };
    for (const nm of rawNames) {
      if (nm.includes('subagent') || nm === 'swarm' || nm === 'run_workflow' || nm === 'send_message') counts.agent++;
      else if (nm.includes('edit') || nm.includes('write') || nm.includes('replace')) counts.edit++;
      else if (nm.includes('command') || nm.includes('exec')) counts.exec++;
      else if (nm.includes('read') || nm.includes('view') || nm.includes('grep') || nm.includes('find') || nm.includes('list') || nm.includes('search')) counts.read++;
      else counts.other++;
    }
    const total = rawNames.length || 1;
    if (counts.agent > 0) {
      return {
        kind: 'agent',
        code: 'AGNT',
        label: counts.agent > 1 ? `AGNT ×${counts.agent}` : 'AGNT',
        count: counts.agent,
        allCounts: counts,
        pulseKind: 4,
        inward: false,
        tactics,
        isAudit: false,
        isExpeditionFanout: true,
      };
    }
    if (counts.edit > 0) {
      return {
        kind: 'edit',
        code: 'EDIT',
        label: counts.edit > 1 ? `EDIT ×${counts.edit}` : 'EDIT',
        count: counts.edit,
        allCounts: counts,
        pulseKind: 1,
        inward: false,
        tactics,
        isAudit: false,
        isExpeditionFanout: false,
      };
    }
    if (counts.exec > 0) {
      return {
        kind: 'exec',
        code: 'EXEC',
        label: counts.exec > 1 ? `EXEC ×${counts.exec}` : 'EXEC',
        count: counts.exec,
        allCounts: counts,
        pulseKind: 2,
        inward: false,
        tactics,
        isAudit: false,
        isExpeditionFanout: false,
      };
    }
    if (counts.read > 0) {
      return {
        kind: 'read',
        code: 'READ',
        label: counts.read > 1 ? `READ ×${counts.read}` : 'READ',
        count: counts.read,
        allCounts: counts,
        pulseKind: 0,
        inward: true,
        tactics,
        isAudit: false,
        isExpeditionFanout: false,
      };
    }
    return {
      kind: 'read',
      code: 'TOOL',
      label: total > 1 ? `TOOL ×${total}` : 'TOOL',
      count: total,
      allCounts: counts,
      pulseKind: 0,
      inward: true,
      tactics,
      isAudit: false,
      isExpeditionFanout: false,
    };
  }
  if (k === 'thinking') {
    if (isAudit) {
      return { kind: 'audit', code: 'AUDIT', label: 'AUDIT', count: 1, pulseKind: 4, inward: false, tactics, isAudit: true, isExpeditionFanout };
    }
    return { kind: 'think', code: 'THINK', label: 'THINK', count: 1, pulseKind: 0, inward: false, tactics, isAudit: false, isExpeditionFanout };
  }
  if (k === 'lean') {
    return { kind: 'lean', code: 'LEAN', label: 'L∃∀N', count: 1, pulseKind: 2, inward: false, tactics, isAudit, isExpeditionFanout: false };
  }
  return { kind: 'status', code: 'LIVE', label: 'LIVE', count: 1, pulseKind: 0, inward: false, tactics, isAudit, isExpeditionFanout };
}

function createGraphLeanSvg(cls = 'glr-lean-svg') {
  const svg = document.createElementNS(GRAPH_SVG_NS, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', '0 0 44.5 11');
  svg.setAttribute('width', '36');
  svg.setAttribute('height', '9');
  svg.setAttribute('aria-hidden', 'true');
  const t = document.createElementNS(GRAPH_SVG_NS, 'path');
  t.setAttribute('class', 'glr-lean-turnstile');
  t.setAttribute('d', 'M1.6 1.7V9.3M1.6 5.5H5.2');
  const w = document.createElementNS(GRAPH_SVG_NS, 'path');
  w.setAttribute('class', 'glr-lean-word');
  w.setAttribute('d', 'M9.5 1.8V9.2H14.8M17.4 1.8H22.8V9.2H17.4M18.3 5.5H22.8M25.4 1.8L29.0 9.2L32.6 1.8M26.9 4.9H31.1M35.5 9.2V1.8L41.8 9.2V1.8');
  svg.append(t, w);
  return svg;
}

function classifyLiveStatusForEvent(ev, preOp = null) {
  if (!ev) return LIVE_ACTIVE;
  const op = preOp || classifyLiveActivityOp(ev);
  if (op.kind === 'fail') return LIVE_FAILED;
  if (op.kind === 'sorry') return LIVE_SORRY;
  if (op.kind === 'built') return LIVE_BUILT;
  if (op.kind === 'working') return LIVE_WORKING;
  return LIVE_ACTIVE;
}

function statusStringToLiveCode(st) {
  if (st === 'failed' || st === 'error') return LIVE_FAILED;
  if (st === 'working' || st === 'building' || st === 'running') return LIVE_WORKING;
  if (st === 'built' || st === 'ok' || st === 'verified') return LIVE_BUILT;
  if (st === 'sorry') return LIVE_SORRY;
  if (st === 'active') return LIVE_ACTIVE;
  return LIVE_NONE;
}

function pulseKindForEvent(ev) {
  return classifyLiveActivityOp(ev).pulseKind;
}

function colorForPulseKind(pk, alpha = 1) {
  if (pk === 1) return `rgba(251, 191, 36, ${alpha})`; // amber (edit / sorry)
  if (pk === 2) return `rgba(52, 211, 153, ${alpha})`; // emerald (built / exec / lean)
  if (pk === 3) return `rgba(248, 113, 113, ${alpha})`; // crimson (fail)
  if (pk === 4) return `rgba(192, 132, 252, ${alpha})`; // violet (audit / agent / dispatch)
  return `rgba(56, 189, 248, ${alpha})`; // cyan (think / read / working)
}

function kindClassName(ev) {
  const op = classifyLiveActivityOp(ev);
  if (op.kind === 'fail') return 'kind-error';
  if (op.kind === 'built' || op.kind === 'exec' || op.kind === 'lean') return 'kind-lean';
  if (op.kind === 'edit' || op.kind === 'sorry') return 'kind-tool';
  if (op.kind === 'audit' || op.kind === 'agent' || op.kind === 'dispatch') return 'kind-audit';
  return 'kind-thinking';
}

export async function mountGraphBlueprinter({
  canvas,
  overlayCanvas,
  statusEl,
  inspectorEl,
  rows,
  meta,
  getMeta = null,
  proofMap,
  siliconMap,
  tagsDocPromise = null,
  loadChronicle = null,
  onVerifyModule,
  onOpenSilicon,
  onOpenRiscv,
  onOpenDossier,
  onRenderDossier,
  onOpenSource,
  onOpenInIndex,
  onOpenLiveFeed,
}) {
  ensureGraphCss();
  let curMeta = meta || (typeof getMeta === 'function' ? getMeta() : null);
  const graphBinRev = curMeta?.bin_sha256 || curMeta?.head_sha || '';
  const graphBinUrl = graphBinRev ? `/graph.bin?v=${encodeURIComponent(graphBinRev)}` : '/graph.bin';
  const graphWasmUrl = assetUrl('/graph.wasm');
  const [res, tagsDoc, graphWasmMod] = await Promise.all([
    fetch(graphBinUrl).then((r) => (r.ok ? r : fetch('/data/graph.bin'))),
    (tagsDocPromise
      ? Promise.resolve(tagsDocPromise)
      : fetch('/tags.json')
          .then((r) => (r.ok ? r : fetch('/data/tags.json')))
          .then((r) => (r.ok ? r.json() : null)))
      .catch(() => null),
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
    pplgVersion >= 2 &&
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

  if (!graphWasm) {
    throw new Error('Failed to instantiate bare-metal graph.wasm');
  }

  const nodeF32 = new Float32Array(bin, nodesOff, nodeCount * 4);
  const nodeU32 = new Uint32Array(bin, nodesOff, nodeCount * 4);
  const edgesU32 = new Uint32Array(bin, edgesOff, edgeCount * 2);

  // DOM controls inside #graph-view
  const mountAbort = new AbortController();
  const sig = mountAbort.signal;
  const el = (id) => document.getElementById(id);
  const barEl = el('graph-bar');
  const stageEl = el('graph-stage');
  const labelsEl = el('graph-labels');
  const atlasToggleBtn = el('graph-atlas-toggle');
  const atlasDrawerEl = el('graph-atlas-drawer');
  const atlasTreeEl = el('graph-atlas-tree');
  const atlasPctEl = el('gatlas-pct');
  const atlasBarFillEl = el('gatlas-bar-fill');
  const atlasMetaEl = el('gatlas-meta');
  const crumbEl = el('graph-breadcrumb');
  const backBtn = el('graph-back-btn');
  const horizonGroupEl = el('graph-horizon-group');
  const freshnessEl = el('graph-freshness-pill');
  const zoomInBtn = el('graph-zoom-in');
  const zoomOutBtn = el('graph-zoom-out');
  const zoomFitBtn = el('graph-zoom-fit');
  const searchInput = el('graph-search');
  const searchCntEl = el('graph-search-cnt');
  const layoutGroupEl = el('graph-layout-group');
  const lensSelectBtn = el('graph-lens-select');
  const lensGroupEl = el('graph-lens-group');
  const sizeGroupEl = el('graph-size-group');
  const legFootEl = el('ghud-leg-foot');
  const moreBtn = el('graph-more-toggle');
  const wireGroupEl = el('graph-wire-group');
  const liveFocusBtn = el('graph-live-focus');
  const liveRailEl = el('graph-live-rail');
  const liveRailTitleEl = el('glr-title');
  const liveRailCountsEl = el('glr-counts');
  const liveRailChipsEl = el('glr-chips');
  const liveRailFocusBtn = el('glr-focus-btn');
  const followBtn = el('graph-follow');
  const candidatesBtn = el('graph-candidates');
  const groupSelectEl = el('graph-group-select');
  const frontierBtn = el('graph-frontier');
  const deltaBtn = el('graph-delta-btn');
  const deltaBarEl = el('graph-delta-bar');
  const deltaPillsEl = el('graph-delta-pills');
  const deltaMetaEl = el('graph-delta-meta');
  const deltaExitBtn = el('graph-delta-exit');
  const toursBtn = el('graph-tours-btn');
  const tourBarEl = el('graph-tour-bar');
  let showCandidates = false;
  let beaconTimer = 0;
  let idleUntilTs = performance.now() + 900;
  let lastIdleStatus = false;
  let lastFrameTs = performance.now();
  let graph3d = null;
  let graph3dLoading = false;
  let want3DAlpha = false;
  let pendingDirectorOn = null;
  let pendingAmbientOn = null;
  let activeZMode3D = 0;
  function notify3DDirty(opts) {
    if (graph3d?.isActive()) graph3d.markDirty(opts);
  }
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
  const nodeRadii = new Float32Array(graphWasm.memory.buffer, graphWasm.radii_ptr(), nodeCount);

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
  const e4NodeIds = new Set();
  const e3NodeIds = new Set();
  const e2CandEdgeIds = [];
  const e3EdgeIds = [];

  for (let i = 0; i < nodeCount; i++) {
    const packed = nodeU32[i * 4 + 2];
    areaIds[i] = packed & 0xffff;
    nodeFlags[i] = (packed >>> 16) & 0xffff;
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
      const empHi = pplgVersion >= 3 ? (((bp >>> 3) & 1) << 2) : 0;
      nodeEmpTier[i] = ((sp >>> 4) & 0x03) | empHi;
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
      if (nodeEmpTier[i] === 4) e4NodeIds.add(i);
      else if (nodeEmpTier[i] === 3) e3NodeIds.add(i);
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
        (nodeEmpTier[i] & 7) |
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
  const leafToPath = new Map();
  const leafAmbiguous = new Set();
  const resolvedModCache = new Map();
  const nodePaths = new Array(nodeCount);
  for (let i = 0; i < rows.length && i < nodeCount; i++) {
    const p = rows[i].path;
    nodePaths[i] = p;
    pathToId.set(p, i);
    const lastDot = p.lastIndexOf('.');
    const leaf = lastDot >= 0 ? p.slice(lastDot + 1) : p;
    if (leaf && leaf.length >= 4) {
      const existing = leafToPath.get(leaf);
      if (!existing) {
        leafToPath.set(leaf, p);
      } else if (existing.startsWith('PhysProof.') && !p.startsWith('PhysProof.')) {
        // Keep first-party PhysProof module over vendored duplicate
      } else if (!existing.startsWith('PhysProof.') && p.startsWith('PhysProof.')) {
        leafToPath.set(leaf, p);
      } else {
        leafAmbiguous.add(leaf);
      }
    }
    // Index trailing dot-separated suffixes once for O(1) resolution without linear scans
    let dot = p.indexOf('.');
    while (dot >= 0) {
      const suf = p.slice(dot + 1);
      if (suf && !suffixToId.has(suf)) suffixToId.set(suf, i);
      dot = p.indexOf('.', dot + 1);
    }
  }
  for (const amb of leafAmbiguous) leafToPath.delete(amb);

  // Index PP-XXXX pillar tags onto module IDs
  const allTags = Array.isArray(tagsDoc?.tags) ? tagsDoc.tags : undefined;
  const tagsByModId = new Map();
  const pillarIds = new Set();
  for (const tag of allTags || []) {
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
      const domMembers = [];
      let domPure = 0;
      const domSubs = [];
      for (let gi = 0; gi < a.groups.length; gi++) {
        const g = a.groups[gi];
        const span = (usableTau * Math.max(6, g.members.length)) / weightSum;
        const a0 = angCursor;
        const mid = a0 + span * 0.5;
        let subPure = 0;
        for (const nid of g.members) {
          subSectorOfNode[nid] = sid;
          domMembers.push(nid);
          const nf = nodeFlags[nid];
          if ((nf & (FLAG_SORRY | FLAG_AXIOM)) === 0) subPure++;
        }
        domPure += subPure;
        const subRec = {
          id: sid,
          aid: a.aid,
          areaName: a.areaName.toUpperCase(),
          key: g.key,
          title: formatSubsectorTitle(g.key, a.areaName),
          label: g.label,
          isSub: g.isSub,
          count: g.members.length,
          pureCount: subPure,
          purePct: g.members.length ? Math.round((100 * subPure) / g.members.length) : 100,
          memberIds: g.members,
          a0,
          span,
          ang: mid,
        };
        subSectorMeta.push(subRec);
        domSubs.push(subRec);
        sid++;
        angCursor += span + (gi < a.groups.length - 1 ? subGap : 0);
      }
      const domSpan = angCursor - domStart;
      // Seamless full-span tint covers half the domain gap on either side so adjacent sectors meet cleanly on hairlines
      const fullA0 = domStart - domainGap * 0.5;
      const fullSpan = domSpan + domainGap;
      parentSectorMeta.push({
        aid: a.aid,
        rawName: a.areaName,
        name: a.areaName.toUpperCase(),
        title: formatDomainTitle(a.areaName),
        count: a.total,
        pureCount: domPure,
        purePct: a.total ? Math.round((100 * domPure) / a.total) : 100,
        memberIds: domMembers,
        subs: domSubs,
        a0: domStart,
        span: domSpan,
        fullA0,
        fullSpan,
        ang: domStart + domSpan * 0.5,
        hasSubs: a.groups.length > 1,
        showMacroLabel: a.total >= 8,
      });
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
    graphWasm.compute_radii(mode);
    radiiDirty = true;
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

  const agesU16 = new Uint16Array(graphWasm.memory.buffer, graphWasm.age_days_ptr(), nodeCount);
  for (let i = 0; i < nodeCount; i++) {
    const a = typeof rows[i]?.age === 'number'
      ? rows[i].age
      : rows[i]?.ageStr === '0d' ? 0 : rows[i]?.ageStr?.endsWith('d') ? parseInt(rows[i].ageStr, 10) : 90;
    agesU16[i] = Number.isFinite(a) ? Math.min(65535, Math.max(0, a)) : 90;
  }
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
  // Zero-copy radii calculation in graph.wasm directly into linear memory (radii_ptr)
  computeNodeRadii(SIZE_LOC);

  const alU16 = new Uint16Array(graphWasm.memory.buffer, graphWasm.area_lane_ptr(), Math.max(areaCount, 1));
  for (let a = 0; a < areaCount; a++) alU16[a] = areaToLane.get(a) ?? 0;
  const lbF32 = new Float32Array(graphWasm.memory.buffer, graphWasm.lane_bounds_ptr(), 32);
  for (let l = 0; l < laneBounds.length && l < 16; l++) {
    lbF32[l * 2] = laneBounds[l].yBot;
    lbF32[l * 2 + 1] = laneBounds[l].yTop;
  }
  // Populate 8-Layer Silicon-to-Cosmos Trust Stack plane indices in graph.wasm (0..7)
  if (graphWasm.node_stack_ptr) {
    const nsU8 = new Uint8Array(graphWasm.memory.buffer, graphWasm.node_stack_ptr(), nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const aRaw = (areaNames.get(areaIds[i]) || '').replace(/^vendor\//, '');
      const p = nodePaths[i] || '';
      let plane = 0;
      if (aRaw === 'Util' || aRaw === 'Axioms' || aRaw === 'Mathlib' || aRaw === '(Root)' || aRaw === 'Computable' || aRaw === 'ThirdParty') {
        plane = 0;
      } else if (aRaw === 'Logic' || aRaw === 'Meta' || aRaw === 'CategoryTheory') {
        plane = 1;
      } else if (aRaw === 'Algebra' || aRaw === 'NumberTheory' || aRaw === 'Combinatorics') {
        plane = 2;
      } else if (aRaw === 'Topology' || aRaw === 'Geometry' || aRaw === 'Probability' || aRaw === 'Targets') {
        plane = 3;
      } else if (aRaw === 'Analysis' || aRaw === 'EllipticPdes') {
        plane = 4;
      } else if (aRaw === 'QuantumInfo' || aRaw === 'Foundations') {
        plane = 5;
      } else if (aRaw === 'Validation' || p.startsWith('PhysProof.Physics.QFT.') || p.startsWith('PhysProof.Physics.Cosmology.') || p.startsWith('PhysProof.Physics.GUT.')) {
        plane = 7;
      } else if (aRaw === 'Physics') {
        plane = 6;
      } else {
        plane = 3;
      }
      nsU8[i] = plane;
    }
  }
  graphWasm.analyze_and_layout(Math.max(1, laneBounds.length));
  const sumU32 = new Uint32Array(graphWasm.memory.buffer, graphWasm.summary_ptr(), 8);
  const maxLayer = sumU32[0] || 1;
  const maxBlast = sumU32[1] || 1;
  const topCulpritId = sumU32[2] | 0;
  const projectTotal = sumU32[3];
  const transPureTotal = sumU32[4];
  const taintedTotal = sumU32[5];
  if (sumU32[7] > 0) maxLocVal = sumU32[7];

  const layerDepth = new Int32Array(graphWasm.memory.buffer, graphWasm.layer_depth_ptr(), nodeCount);
  const transSorry = new Uint8Array(graphWasm.memory.buffer, graphWasm.trans_sorry_ptr(), nodeCount);
  const transAxiom = new Uint8Array(graphWasm.memory.buffer, graphWasm.trans_axiom_ptr(), nodeCount);
  const debtHop = new Int16Array(graphWasm.memory.buffer, graphWasm.debt_hop_ptr(), nodeCount);
  const blastSize = new Uint16Array(graphWasm.memory.buffer, graphWasm.blast_size_ptr(), nodeCount);
  const epistF32 = new Float32Array(graphWasm.memory.buffer, graphWasm.epist_f32_ptr(), nodeCount * 4);
  const radialXY = new Float32Array(graphWasm.memory.buffer, graphWasm.radial_xy_ptr(), nodeCount * 2);
  const layersXY = new Float32Array(graphWasm.memory.buffer, graphWasm.layers_xy_ptr(), nodeCount * 2);
  const debtXY = new Float32Array(graphWasm.memory.buffer, graphWasm.debt_xy_ptr(), nodeCount * 2);
  const pillarsXY = new Float32Array(graphWasm.memory.buffer, graphWasm.pillars_xy_ptr(), nodeCount * 2);
  const scaleXY = new Float32Array(graphWasm.memory.buffer, graphWasm.scale_xy_ptr(), nodeCount * 2);
  const wasmScratchPtr = graphWasm.scratch_u32_ptr();
  const wasmAabbOutPtr = graphWasm.aabb_out_ptr();
  const wasmAabbOut = new Float32Array(graphWasm.memory.buffer, wasmAabbOutPtr, 4);

  // Update corner Mini-HUD structural KPIs
  const purePct = ((100 * transPureTotal) / Math.max(1, projectTotal)).toFixed(1);
  if (hudPureEl) hudPureEl.textContent = `${transPureTotal}/${projectTotal} (${purePct}%)`;
  if (hudBlastEl) {
    const fullTop = topCulpritId >= 0 ? rows[topCulpritId]?.path || '' : '';
    const leafTop = fullTop ? fullTop.split('.').slice(-2).join('.') : 'none';
    hudBlastEl.textContent = `${taintedTotal} tainted · ↑${maxBlast} ${leafTop}`;
    if (fullTop) hudBlastEl.title = `Top blast root: ${fullTop} (↓${maxBlast} downstream modules)`;
  }
  // Permanently hide mega-barrel aggregator nodes (PhysProof.All / Omnibus) & all incident edges/particles (#6)
  const hideBarrelNodes = true;
  const barrelIds = new Set();
  for (let i = 0; i < nodeCount; i++) {
    const p = nodePaths[i];
    if (p === 'PhysProof.All' || p === 'PhysProof.Omnibus') barrelIds.add(i);
  }
  const isHiddenBarrel = (i) => hideBarrelNodes && barrelIds.has(i);
  // Index PhysProof-SoC Silicon RTL grounded modules & their full transitive upstream proof cone (dynamically refreshable)
  const siliconDirectIds = new Set();
  const siliconConeIds = new Set();
  const siliconEdges = [];
  const nodeShapes = new Uint8Array(nodeCount);
  const shapeCounts = new Uint32Array(6);
  // The shapes follow from the tags, the proof list and /soc.json. Without one of them, no count is right.
  const shapeCount = (id) => (allTags && proofMap?.size && siliconMap?.size ? shapeCounts[id] : undefined);
  const socCount = (ids) => fig(siliconMap?.size ? ids.size : undefined);

  function rebuildSiliconAndShapes(nextMap = siliconMap) {
    if (nextMap && nextMap !== siliconMap) {
      siliconMap = nextMap;
    }
    siliconDirectIds.clear();
    siliconConeIds.clear();
    siliconEdges.length = 0;
    const seedU32 = new Uint32Array(graphWasm.memory.buffer, wasmScratchPtr, nodeCount);
    let seedCnt = 0;
    if (siliconMap) {
      for (const [modPath] of siliconMap.entries()) {
        const id = pathToId.get(modPath);
        if (id != null && seedCnt < nodeCount) seedU32[seedCnt++] = id;
      }
    }
    graphWasm.compute_silicon_cone(wasmScratchPtr, seedCnt);
    const siTags = new Uint8Array(graphWasm.memory.buffer, graphWasm.silicon_tag_ptr(), nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const t = siTags[i];
      if (t === 1) siliconDirectIds.add(i);
      else if (t === 2) siliconConeIds.add(i);
    }
    for (let i = 0; i < edgeCount; i++) {
      const s = edgesU32[i * 2];
      const d = edgesU32[i * 2 + 1];
      if (siTags[s] !== 0 && siTags[d] !== 0 && !isHiddenBarrel(s) && !isHiddenBarrel(d)) {
        siliconEdges.push(i);
      }
    }
    if (hudPillarsEl) {
      const kPureTags = allTags?.filter((t) => t.tier === 'kernel_pure').length;
      const nanoSuffix = proofMap?.size ? ` · ${proofMap.size} wasm` : '';
      const siSuffix = siliconDirectIds.size ? ` · ${siliconDirectIds.size} soc` : '';
      hudPillarsEl.textContent = `${fig(allTags?.length)} tags · ${fig(kPureTags)} pure${nanoSuffix}${siSuffix}`;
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

  // Sector metadata for RADIAL astrolabe sectors, seamless washes & editorial headers
  const areaSectorLabels = parentSectorMeta.map((p) => ({
    aid: p.aid,
    rawName: p.rawName,
    name: p.name,
    title: p.title,
    count: p.count,
    pureCount: p.pureCount,
    purePct: p.purePct,
    memberIds: p.memberIds,
    subs: p.subs,
    a0: p.a0,
    span: p.span,
    fullA0: p.fullA0,
    fullSpan: p.fullSpan,
    ang: p.ang,
    hasSubs: p.hasSubs,
    showMacroLabel: p.showMacroLabel,
    r: p.hasSubs ? 1.07 : 1.04,
  }));

  const layouts = [radialXY, layersXY, debtXY, pillarsXY, scaleXY];
  const curPos = new Float32Array(graphWasm.memory.buffer, graphWasm.cur_pos_ptr(), nodeCount * 2);
  const edgeCtrlF32 = new Float32Array(graphWasm.memory.buffer, graphWasm.edge_ctrl_ptr(), Math.max(1, edgeCount) * 2);
  const hoverTagU8 = new Uint8Array(graphWasm.memory.buffer, graphWasm.hover_tag_ptr(), nodeCount);
  let targetPos = radialXY;

  // Per-node live/selection/heat state: [coneTag, livePulse, flagsBits(focus|match|pillar), heatTrail]
  const stateF32 = new Float32Array(nodeCount * 4);
  // Persistent live session state buffer: [liveStatus(0..5), eventFlash(0..1), hoverTag(0..3), recency(0..1)]
  const liveF32 = new Float32Array(nodeCount * 4);
  const sessionLiveById = new Map(); // id -> { status: number, ts: number, elapsed_ms: number, traces: number, text: string }
  const builtToasts = []; // [{ nodeId, ts, label }]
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
      if (isHiddenBarrel(i)) bits |= 256;
      stateF32[i * 4 + 2] = bits;
    }
    if (searchCntEl) {
      searchCntEl.dataset.tipKey = 'graph.search_cnt';
      if (customIsolateSet) searchCntEl.textContent = `${customIsolateSet.label}`;
      else if (anyFilter) searchCntEl.textContent = searchModeLabel ? `${searchModeLabel} · ${matchCount}` : `${matchCount}`;
      else searchCntEl.textContent = '';
    }
    stateDirty = true;
    notify3DDirty({ nodes: true });
    return matchCount;
  }

  function atlasPanOffset(z, cssW, cssH) {
    if (!atlasOpen || cssW <= 1020) return 0;
    return 252 / (Math.max(1, cssH) * Math.max(0.25, z));
  }

  function frameNodeIdSet(idSet) {
    if (!idSet || idSet.size === 0) return;
    const maskU8 = new Uint8Array(graphWasm.memory.buffer, wasmScratchPtr, nodeCount);
    maskU8.fill(0);
    for (const i of idSet) {
      if (i >= 0 && i < nodeCount) maskU8[i] = 1;
    }
    const cnt = graphWasm.compute_aabb(wasmScratchPtr, nodeCount, wasmAabbOutPtr);
    if (cnt === 0) return;
    const minX = wasmAabbOut[0];
    const maxX = wasmAabbOut[1];
    const minY = wasmAabbOut[2];
    const maxY = wasmAabbOut[3];
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const spanX = Math.max(0.24, maxX - minX);
    const spanY = Math.max(0.24, maxY - minY);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || window.innerWidth || 1000);
    const cssH = Math.max(1, rect.height || window.innerHeight || 700);
    const effW = atlasOpen && cssW > 1020 ? Math.max(360, cssW - 252) : cssW;
    const aspect = Math.max(0.4, effW / cssH);
    const zx = (1.42 * aspect) / spanX;
    const zy = 1.32 / spanY;
    const z = Math.max(0.75, Math.min(3.6, Math.min(zx, zy)));
    camTarget = { panX: -cx + atlasPanOffset(z, cssW, cssH), panY: -cy + 0.04 / z, zoom: z };
  }

  const GATE_TARGETS = [
    'PhysProof.Omnibus',
    'PhysProof.Meta.HeadlineScopeLedger',
    'PhysProof.Meta.TagRegistry',
    'PhysProof.Meta.RootGates',
  ];
  const DELTA_ROLE_NAMES = ['', 'dual', 'added', 'b3', 'e3', 'fix', 'gate'];

  function rebuildDeltaConstellation() {
    deltaRoleById.clear();
    deltaGhostEdges = [];
    if (!deltaMilestone) return;

    const tm = deltaMilestone.touched_modules || {};
    const scratchU32 = new Uint32Array(graphWasm.memory.buffer, wasmScratchPtr, Math.max(nodeCount, 256) * 2);
    let chCnt = 0;
    const pushRoleList = (list, roleCode) => {
      for (const p of list || []) {
        const id = resolveModuleId(p);
        if (id >= 0 && chCnt < nodeCount) {
          scratchU32[chCnt++] = ((roleCode & 0xff) << 24) | (id & 0x00ffffff);
        }
      }
    };
    // Highest visual priority first: Dual B3+E3 (1) > New (2) > B3 (3) > E3 (4) > Fix (5) > Root Gates (6)
    pushRoleList(tm.dual_b3_e3, 1);
    pushRoleList(tm.added, 2);
    pushRoleList(tm.b3_promoted, 3);
    pushRoleList(tm.e3_promoted, 4);
    pushRoleList(tm.refactored_or_repaired, 5);
    pushRoleList(tm.root_gates, 6);

    const tgtOffU32 = chCnt;
    let tgtCnt = 0;
    for (const gp of GATE_TARGETS) {
      const gid = resolveModuleId(gp);
      if (gid >= 0) scratchU32[tgtOffU32 + tgtCnt++] = gid;
    }

    const edgeCnt = graphWasm.compute_delta_constellation(
      wasmScratchPtr,
      chCnt,
      wasmScratchPtr + tgtOffU32 * 4,
      tgtCnt
    );
    const rolesU8 = new Uint8Array(graphWasm.memory.buffer, graphWasm.delta_roles_ptr(), nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const rc = rolesU8[i];
      if (rc > 0 && rc < DELTA_ROLE_NAMES.length) deltaRoleById.set(i, DELTA_ROLE_NAMES[rc]);
    }
    const edgesU32Out = new Uint32Array(graphWasm.memory.buffer, graphWasm.delta_edges_ptr(), edgeCnt * 2);
    for (let k = 0; k < edgeCnt; k++) {
      const sp = edgesU32Out[k * 2];
      const sId = sp & 0x7fffffff;
      const dId = edgesU32Out[k * 2 + 1];
      if (isHiddenBarrel(sId) || isHiddenBarrel(dId)) continue;
      deltaGhostEdges.push({
        s: sId,
        d: dId,
        toGate: (sp & 0x80000000) !== 0,
      });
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
      b.dataset.tipKey = 'graph.delta_pill';
      b.dataset.tipLive = `${m.short_label}: ${m.title}`;
      b.addEventListener('click', () => applyDeltaMilestone(m.id, true));
      frag.appendChild(b);
    }
    deltaPillsEl.replaceChildren(frag);
    if (deltaMetaEl) {
      deltaMetaEl.dataset.tipKey = 'graph.delta_meta';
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
    const maskU8 = new Uint8Array(graphWasm.memory.buffer, wasmScratchPtr, nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      maskU8[i] = (stateF32[i * 4 + 2] & 2) !== 0 ? 1 : 0;
    }
    const cnt = graphWasm.compute_aabb(wasmScratchPtr, nodeCount, wasmAabbOutPtr);
    if (cnt === 0) return;
    const minX = wasmAabbOut[0];
    const maxX = wasmAabbOut[1];
    const minY = wasmAabbOut[2];
    const maxY = wasmAabbOut[3];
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

  // Dual-Mode GPU/CPU Particle Pool (2,048 particles × 32B = 64 KB):
  // [0..FIBER_PARTICLES-1]: fiber photons (p0=[edge_idx, t, speed, kind], p1=[0, 0, 0, dir])
  // [FIBER_PARTICLES..PARTICLE_COUNT-1]: free-physics optical sparks (p0=[x, y, vx, vy], p1=[1, life, maxLife, kind+szFrac])
  const particleBufRaw = new ArrayBuffer(PARTICLE_COUNT * 32);
  const particleF32 = new Float32Array(particleBufRaw);
  let particlesDirty = true;
  let sparkCursor = FIBER_PARTICLES;
  let sparksActiveUntil = 0;
  const pendingSparkSlices = [];

  function spawnSparkBurst(nodeId, kind, count = 28, speedScale = 1.0) {
    if (nodeId < 0 || nodeId >= nodeCount || count <= 0) return;
    const x0 = curPos[nodeId * 2];
    const y0 = curPos[nodeId * 2 + 1];
    const n = Math.min(count, SPARK_PARTICLES);
    const startSlot = sparkCursor;
    let firstCount = 0;
    let wrapCount = 0;
    for (let k = 0; k < n; k++) {
      const slot = sparkCursor;
      sparkCursor++;
      if (sparkCursor >= PARTICLE_COUNT) sparkCursor = FIBER_PARTICLES;
      if (slot >= startSlot) firstCount++;
      else wrapCount++;
      const ang = (k / n) * Math.PI * 2 + ((k * 0.6180339) % 1) * 0.35;
      const spd = (0.10 + ((k * 17) % 13) * 0.016) * speedScale;
      const life = 0.55 + ((k * 11) % 7) * 0.075;
      const szFrac = 0.15 + ((k * 7) % 10) * 0.07;
      const pKind = kind === 1 && k % 4 === 0 ? 2 : kind; // subtle gold accent sparks on BUILT
      const base = slot * 8;
      particleF32[base] = x0;
      particleF32[base + 1] = y0;
      particleF32[base + 2] = Math.cos(ang) * spd;
      particleF32[base + 3] = Math.sin(ang) * spd;
      particleF32[base + 4] = 1.0; // mode=1 free-physics spark
      particleF32[base + 5] = life;
      particleF32[base + 6] = life;
      particleF32[base + 7] = pKind + Math.min(0.95, szFrac);
    }
    if (firstCount > 0) pendingSparkSlices.push({ start: startSlot, count: firstCount });
    if (wrapCount > 0) pendingSparkSlices.push({ start: FIBER_PARTICLES, count: wrapCount });
    sparksActiveUntil = Math.max(sparksActiveUntil, performance.now() + 1450);
  }

  function writeFiberParticle(pIdx, eIdx, t0, speed, kind, dir = 1) {
    const base = pIdx * 8;
    particleF32[base] = eIdx;
    particleF32[base + 1] = t0;
    particleF32[base + 2] = speed;
    particleF32[base + 3] = kind;
    particleF32[base + 4] = 0.0; // mode=0 fiber photon
    particleF32[base + 5] = 0.0;
    particleF32[base + 6] = 0.0;
    particleF32[base + 7] = dir;
  }

  function rebuildParticles() {
    let pIdx = 0;
    const cap = FIBER_PARTICLES;

    if (selectedId >= 0) {
      const upEdges = [];
      const dnEdges = [];
      for (let i = 0; i < edgeCount; i++) {
        if (edgeKindArr[i] >= EDGE_KIND_BRIDGE_CANDIDATE) continue;
        const s = edgesU32[i * 2];
        const d = edgesU32[i * 2 + 1];
        if (isHiddenBarrel(s) || isHiddenBarrel(d)) continue;
        const sc = stateF32[s * 4];
        const dc = stateF32[d * 4];
        if (sc === 1 && dc === 1) upEdges.push(i);
        else if (sc === 2 && (dc === 2 || dc === 1)) dnEdges.push(i);
      }
      const total = upEdges.length + dnEdges.length;
      if (total > 0) {
        const budget = Math.min(cap, Math.max(48, total * 3));
        const upQuota = Math.min(budget, Math.round((budget * upEdges.length) / total));
        for (let k = 0; k < upQuota && upEdges.length && pIdx < cap; k++) {
          writeFiberParticle(pIdx++, upEdges[k % upEdges.length], (k * 0.6180339) % 1, 0.26 + ((k * 17) % 9) * 0.022, 0, 1);
        }
        for (let k = 0; pIdx < budget && dnEdges.length && pIdx < cap; k++) {
          writeFiberParticle(pIdx++, dnEdges[k % dnEdges.length], (k * 0.381966) % 1, 0.26 + ((k * 13) % 9) * 0.022, 1, 1);
        }
      }
    } else if (hoveredId >= 0) {
      // Zero-click hover spotlight: crisp directional photons along immediate 1-hop fibers
      const upEdges = [];
      const dnEdges = [];
      for (let i = 0; i < edgeCount; i++) {
        if (edgeKindArr[i] >= EDGE_KIND_BRIDGE_CANDIDATE) continue;
        const s = edgesU32[i * 2];
        const d = edgesU32[i * 2 + 1];
        if (isHiddenBarrel(s) || isHiddenBarrel(d)) continue;
        if (s === hoveredId) upEdges.push(i);
        else if (d === hoveredId) dnEdges.push(i);
      }
      const upN = Math.min(260, upEdges.length * 4);
      const dnN = Math.min(260, dnEdges.length * 4);
      for (let k = 0; k < upN && upEdges.length && pIdx < cap; k++) {
        writeFiberParticle(pIdx++, upEdges[k % upEdges.length], (k * 0.6180339) % 1, 0.34 + ((k * 7) % 7) * 0.025, 0, 1);
      }
      for (let k = 0; k < dnN && dnEdges.length && pIdx < cap; k++) {
        writeFiberParticle(pIdx++, dnEdges[k % dnEdges.length], (k * 0.381966) % 1, 0.34 + ((k * 11) % 7) * 0.025, 1, 1);
      }
    } else {
      // Active Live Build & Live Expedition Causality Photons (converging into WORKING / live focus nodes, pulsing FAILED faults)
      // Standby stays completely still when nothing is actively streaming/working/failing!
      const workEdges = [];
      const failEdges = [];
      const focusInEdges = [];
      const focusOutEdges = [];
      const hotFocusIds = new Set();
      if (isLiveExpeditionHot()) {
        if (lastFocusTarget.id >= 0) hotFocusIds.add(lastFocusTarget.id);
        for (const ft of recentFocusRing) {
          if (ft.id >= 0) hotFocusIds.add(ft.id);
          else if (ft.virtualMod) {
            const v = frontierVirtualByMod.get(ft.virtualMod);
            if (v?.anchorIds?.length) hotFocusIds.add(v.anchorIds[0]);
          }
          if (hotFocusIds.size >= 6) break;
        }
        for (const v of frontierVirtualByMod.values()) {
          if (v.anchorIds?.length) hotFocusIds.add(v.anchorIds[0]);
        }
      }
      for (let i = 0; i < edgeCount; i++) {
        if (edgeKindArr[i] >= EDGE_KIND_BRIDGE_CANDIDATE) continue;
        const s = edgesU32[i * 2];
        const d = edgesU32[i * 2 + 1];
        if (isHiddenBarrel(s) || isHiddenBarrel(d)) continue;
        const sst = liveF32[s * 4];
        const dst = liveF32[d * 4];
        if (sst === LIVE_FAILED || dst === LIVE_FAILED) failEdges.push(i);
        else if (sst === LIVE_WORKING) workEdges.push(i);
        else if (hotFocusIds.size > 0) {
          if (hotFocusIds.has(s)) focusInEdges.push(i);
          else if (hotFocusIds.has(d)) focusOutEdges.push(i);
        }
      }
      if (workEdges.length || failEdges.length || focusInEdges.length || focusOutEdges.length) {
        const wN = Math.min(320, workEdges.length * 4);
        for (let k = 0; k < wN && pIdx < cap; k++) {
          writeFiberParticle(pIdx++, workEdges[k % workEdges.length], (k * 0.6180339) % 1, 0.38 + ((k * 11) % 9) * 0.024, 0, 1);
        }
        const fN = Math.min(220, failEdges.length * 4);
        for (let k = 0; k < fN && pIdx < cap; k++) {
          writeFiberParticle(pIdx++, failEdges[k % failEdges.length], (k * 0.381966) % 1, 0.32 + ((k * 7) % 7) * 0.022, 3, 1);
        }
        const inN = Math.min(220, focusInEdges.length * 3);
        for (let k = 0; k < inN && pIdx < cap; k++) {
          writeFiberParticle(pIdx++, focusInEdges[k % focusInEdges.length], (k * 0.6180339) % 1, 0.28 + ((k * 9) % 8) * 0.02, 0, 1);
        }
        const outN = Math.min(220, focusOutEdges.length * 3);
        for (let k = 0; k < outN && pIdx < cap; k++) {
          writeFiberParticle(pIdx++, focusOutEdges[k % focusOutEdges.length], (k * 0.381966) % 1, 0.26 + ((k * 13) % 8) * 0.02, 1, 1);
        }
      } else if (lensMode === LENS_SILICON && siliconEdges.length) {
        const n = Math.min(280, siliconEdges.length * 2, cap);
        for (let k = 0; k < n && pIdx < cap; k++) {
          const eIdx = siliconEdges[k % siliconEdges.length];
          const s = edgesU32[eIdx * 2];
          const d = edgesU32[eIdx * 2 + 1];
          writeFiberParticle(pIdx++, eIdx, (k * 0.6180339) % 1, 0.22 + ((k * 13) % 7) * 0.018, siliconDirectIds.has(s) || siliconDirectIds.has(d) ? 0 : 1, 1);
        }
      } else if (lensMode === LENS_BLAST) {
        const debtEdges = [];
        for (let i = 0; i < edgeCount; i++) {
          if (edgeKindArr[i] >= EDGE_KIND_BRIDGE_CANDIDATE) continue;
          const s = edgesU32[i * 2];
          const d = edgesU32[i * 2 + 1];
          if (isHiddenBarrel(s) || isHiddenBarrel(d)) continue;
          if (debtHop[d] === 0 || debtHop[d] === 1) debtEdges.push(i);
        }
        const n = Math.min(240, debtEdges.length * 2, cap);
        for (let k = 0; k < n && pIdx < cap; k++) {
          writeFiberParticle(pIdx++, debtEdges[k % debtEdges.length], (k * 0.6180339) % 1, 0.20 + ((k * 7) % 7) * 0.018, 4, 1);
        }
      }
    }

    while (pIdx < cap) {
      writeFiberParticle(pIdx++, 0, 0, 0, 0, 1);
    }
    particlesDirty = true;
  }

  // Live focus comets (short-lived), tight optical burst shockwaves, downstream ripples & replay timeline
  const traceArcs = []; // [{ srcId, srcVirt, dstId, dstVirt, ts, pulseKind }] — up to 10 short-lived (3.0s) tactical comets
  const burstRings = []; // [{ nodeId, virtualMod, ts, pulseKind, maxR, doubleRing, inward }]
  const rippleQueue = []; // [{ nodeId, fireAt, strength, pulseKind }]
  const traceTimeline = []; // Chronological live events resolved to indexed nodes or in-flight frontier beacons
  const seenSeqs = new Set();

  // In-Flight Frontier Satellite Beacons (for genuinely new modules with ts > meta.head_ts pending next PPLG extract)
  const frontierVirtualByMod = new Map();
  const virtualLeafToPath = new Map();
  const tracesByVirtualMod = new Map();
  const liveOpCounts = { think: 0, audit: 0, read: 0, exec: 0, edit: 0, agent: 0, lean: 0 };
  const liveOpPulseAt = { think: 0, audit: 0, read: 0, exec: 0, edit: 0, agent: 0, lean: 0 };
  const liveTacticCounts = new Map();
  const recentFocusRing = []; // [{ id, virtualMod, ts, opKind }] newest first, max 8
  const lastToastAtByKey = new Map();
  let latestExpeditionHeadline = null; // { code, mod, text, ts, kind }
  let lastFocusTarget = { id: -1, virtualMod: '' };
  let lastLiveBatchAt = 0;
  let selectedVirtualMod = '';
  let hoveredVirtualMod = '';

  // Lossless raw live stores + explicit Session Horizon projection ('session' [6h or active run] | '24h' | 'commit')
  const rawActiveByMod = new Map();
  const rawTraceEvents = [];
  const rawSeenSeqs = new Set();
  let rawLatestBuild = null;
  let horizonMode = 'session';
  let liveRailExpanded = null; // null=auto (compact in quiet standby, open on live/fail/in-flight), true=open, false=compact

  // Atlas navigation state (left drawer, breadcrumbs, hovered sector highlight)
  let drilledDomainAid = -1;
  let drilledSubSectorId = -1;
  let hoveredSectorAid = -1;
  let hoveredSubSectorId = -1;
  let atlasOpen = false;
  let atlasAuto = false; // opened by default, not by the visitor
  let homeCam = null; // last default camera, to tell whether the visitor has moved the view
  let lastPaneW = 0;

  function getHeadTsMs() {
    const m = curMeta || (typeof getMeta === 'function' ? getMeta() : null);
    const ts = Number(m?.head_ts || 0);
    return ts > 0 ? (ts > 1e12 ? ts : ts * 1000) : 0;
  }

  function computeHorizonStartMs(nowMs = Date.now()) {
    const headMs = getHeadTsMs();
    if (horizonMode === 'commit') {
      return headMs > 0 ? headMs : nowMs - 6 * 3600 * 1000;
    }
    if (horizonMode === '24h') {
      return nowMs - 24 * 3600 * 1000;
    }
    // Default 'session': active session start (clamped <=12h) or rolling 6h window in standby
    const sessStart = Number(lastSessionObj?.started_at || 0);
    if (liveStreamActive && sessStart > nowMs - 12 * 3600 * 1000 && sessStart <= nowMs) {
      return Math.min(sessStart, nowMs - 30 * 60 * 1000);
    }
    return nowMs - 6 * 3600 * 1000;
  }

  function renderFreshnessPill() {
    const m = curMeta || (typeof getMeta === 'function' ? getMeta() : null);
    const sha = String(m?.head_sha || '').slice(0, 8);
    const headMs = getHeadTsMs();
    const age = headMs ? fmtRelAgeShort(headMs) : '';
    const horLbl = horizonMode === '24h' ? '24h' : horizonMode === 'commit' ? 'commit' : '6h';
    if (freshnessEl) {
      freshnessEl.textContent = sha ? `${sha}${age ? ` · ${age}` : ''}` : 'snapshot live';
      freshnessEl.classList.toggle('is-live', liveStreamActive);
      freshnessEl.dataset.tipLive = sha
        ? `Corpus snapshot ${sha}${age ? ` (${age})` : ''} · active live horizon: ${horLbl}`
        : `Active live horizon: ${horLbl}`;
    }
    if (atlasMetaEl) {
      const stats = m?.stats || {};
      atlasMetaEl.textContent = `${transPureTotal.toLocaleString()}/${projectTotal.toLocaleString()} pure · ${plain(stats.total_sorrys)} sorry · ${plain(stats.total_custom_axioms)} ax${sha ? ` · ${sha}${age ? ` (${age})` : ''}` : ''}`;
    }
  }

  function isLiveExpeditionHot() {
    return (
      liveStreamActive ||
      workingLiveCount > 0 ||
      (lastLiveBatchAt > 0 && performance.now() - lastLiveBatchAt < 120000)
    );
  }

  function findAnchorSiblings(modPath) {
    const parts = modPath.split('.');
    const anchors = [];
    const seen = new Set();
    for (let depth = parts.length - 1; depth >= 2 && anchors.length < 3; depth--) {
      const pref = `${parts.slice(0, depth).join('.')}.`;
      for (let i = 0; i < nodeCount && anchors.length < 3; i++) {
        if (isHiddenBarrel(i) || seen.has(i)) continue;
        if (nodePaths[i]?.startsWith(pref)) {
          seen.add(i);
          anchors.push(i);
        }
      }
    }
    if (!anchors.length) {
      const areaKey = (parts[1] || '').toLowerCase();
      for (const [aid, name] of areaNames.entries()) {
        if (name.toLowerCase() === areaKey) {
          for (let i = 0; i < nodeCount && anchors.length < 3; i++) {
            if (!isHiddenBarrel(i) && areaIds[i] === aid) {
              anchors.push(i);
            }
          }
          break;
        }
      }
    }
    if (!anchors.length && nodeCount > 0) anchors.push(0);
    return anchors;
  }

  function upsertFrontierVirtual(modPath, patch = {}) {
    const clean = normalizeGraphModPath(modPath);
    if (!clean || resolveModuleId(clean) >= 0) return null;
    const candTs = Number(patch.ts || 0);
    if (!isFreshInFlightCandidate(candTs, getHeadTsMs(), computeHorizonStartMs(), liveStreamActive)) {
      return null;
    }
    let rec = frontierVirtualByMod.get(clean);
    const isNew = !rec;
    if (!rec) {
      const leaf = clean.split('.').slice(-1)[0] || clean;
      rec = {
        module: clean,
        leaf,
        status: LIVE_WORKING,
        ts: candTs || Date.now(),
        elapsed_ms: 0,
        traces: 0,
        text: '',
        lastOp: 'LIVE',
        lastImpulseAt: 0,
        anchorIds: findAnchorSiblings(clean),
        slotIdx: frontierVirtualByMod.size,
      };
      frontierVirtualByMod.set(clean, rec);
      virtualLeafToPath.set(leaf, clean);
    }
    if ((patch.ts || 0) > rec.ts) rec.ts = patch.ts;
    if ((patch.traces || 0) > rec.traces) rec.traces = patch.traces;
    if ((patch.elapsed_ms || 0) > 0) rec.elapsed_ms = patch.elapsed_ms;
    if (patch.text) rec.text = patch.text;
    if (patch.lastOp) rec.lastOp = patch.lastOp;
    if (patch.status && patch.status !== LIVE_NONE) {
      if (patch.status === LIVE_FAILED || patch.status === LIVE_BUILT || patch.status === LIVE_WORKING || patch.status === LIVE_SORRY) {
        rec.status = patch.status;
      } else if (isNew) {
        rec.status = LIVE_WORKING;
      }
    }
    if (Array.isArray(patch.coAnchorIds)) {
      for (const aid of patch.coAnchorIds) {
        if (aid >= 0 && aid < nodeCount && !isHiddenBarrel(aid) && !rec.anchorIds.includes(aid) && rec.anchorIds.length < 4) {
          rec.anchorIds.push(aid);
        }
      }
    }
    return rec;
  }

  function computeVirtualPos(v) {
    if (!v || !v.anchorIds?.length) return [0, 0.92];
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let k = 0; k < Math.min(3, v.anchorIds.length); k++) {
      const id = v.anchorIds[k];
      if (id >= 0 && id < nodeCount) {
        sx += curPos[id * 2];
        sy += curPos[id * 2 + 1];
        n++;
      }
    }
    if (!n) return [0, 0.92];
    const cx = sx / n;
    const cy = sy / n;
    const mag = Math.hypot(cx, cy);
    const spread = ((v.slotIdx || 0) - 0.5) * 0.22;
    const baseAng = mag > 0.05 ? Math.atan2(cy, cx) + spread : -Math.PI * 0.5 + spread;
    const push = layoutMode === LAYOUT_LAYERS || layoutMode === LAYOUT_SCALE ? 0.08 : 0.095;
    return [
      Math.max(-1.32, Math.min(1.32, cx + Math.cos(baseAng) * push)),
      Math.max(-1.12, Math.min(1.12, cy + Math.sin(baseAng) * push)),
    ];
  }

  function resolveEndpointWorld(id, virtualMod) {
    if (id >= 0 && id < nodeCount) return [curPos[id * 2], curPos[id * 2 + 1]];
    if (virtualMod) {
      const v = frontierVirtualByMod.get(virtualMod);
      if (v) return computeVirtualPos(v);
    }
    return null;
  }

  function recordFocusTarget(id, virtualMod, ts, opKind = '') {
    if (id < 0 && !virtualMod) return;
    lastFocusTarget = { id, virtualMod: virtualMod || '' };
    const idx = recentFocusRing.findIndex((x) => (id >= 0 ? x.id === id : x.virtualMod === virtualMod));
    if (idx >= 0) recentFocusRing.splice(idx, 1);
    recentFocusRing.unshift({ id, virtualMod: virtualMod || '', ts: ts || Date.now(), opKind });
    if (recentFocusRing.length > 8) recentFocusRing.length = 8;
  }

  function recordOpTelemetry(ev, op, primaryMod, isLivePulse = false) {
    const now = performance.now();
    const bump = (k, n = 1) => {
      if (!(k in liveOpCounts)) return;
      liveOpCounts[k] += n;
      if (isLivePulse) liveOpPulseAt[k] = now;
    };
    if (op.kind === 'audit') bump('audit', 1);
    else if (op.kind === 'think') bump('think', 1);
    else if (op.kind === 'lean' || op.kind === 'built' || op.kind === 'working' || op.kind === 'fail' || op.kind === 'sorry') bump('lean', 1);
    else if (op.allCounts) {
      if (op.allCounts.read > 0) bump('read', op.allCounts.read);
      if (op.allCounts.exec > 0) bump('exec', op.allCounts.exec);
      if (op.allCounts.edit > 0) bump('edit', op.allCounts.edit);
      if (op.allCounts.agent > 0) bump('agent', op.allCounts.agent);
      if (!op.allCounts.read && !op.allCounts.exec && !op.allCounts.edit && !op.allCounts.agent) bump('read', op.count || 1);
    } else if (op.kind === 'read' || op.kind === 'exec' || op.kind === 'edit' || op.kind === 'agent') {
      bump(op.kind, op.count || 1);
    } else if (op.kind === 'dispatch') {
      bump('audit', 1);
    }
    if (op.tactics?.length) {
      for (const tc of op.tactics) {
        liveTacticCounts.set(tc.id, (liveTacticCounts.get(tc.id) || 0) + tc.count);
      }
    }
    if (op.kind === 'dispatch' || op.kind === 'audit' || op.kind === 'think') {
      const cleanTxt = String(ev.text || '')
        .replace(/^\[DISPATCH(?:\|[a-z0-9_-]+)?\]\s*/i, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleanTxt) {
        latestExpeditionHeadline = {
          code: op.code,
          kind: op.kind,
          mod: primaryMod || '',
          text: cleanTxt.slice(0, 120),
          ts: ev.ts || Date.now(),
        };
      }
    }
  }

  function resolveEventTargets(ev) {
    const op = classifyLiveActivityOp(ev);
    const cands = extractEventModuleCandidates(ev, leafToPath, virtualLeafToPath);
    const allIds = [];
    const allVirts = [];
    const seenIds = new Set();
    const seenVirts = new Set();

    for (const modPath of cands) {
      const id = resolveModuleId(modPath);
      if (id >= 0 && !isHiddenBarrel(id)) {
        if (!seenIds.has(id)) {
          seenIds.add(id);
          allIds.push(id);
        }
      } else {
        const v = upsertFrontierVirtual(modPath, { ts: ev.ts || Date.now(), lastOp: op.code });
        if (v && !seenVirts.has(v.module)) {
          seenVirts.add(v.module);
          allVirts.push(v.module);
        }
      }
    }
    for (const vm of allVirts) {
      if (allIds.length) upsertFrontierVirtual(vm, { coAnchorIds: allIds });
    }

    let primaryId = allIds.length ? allIds[0] : -1;
    let primaryVirt = primaryId < 0 && allVirts.length ? allVirts[0] : '';
    let carriedOver = false;

    if (primaryId < 0 && !primaryVirt) {
      if (lastFocusTarget.id >= 0 || lastFocusTarget.virtualMod) {
        primaryId = lastFocusTarget.id;
        primaryVirt = lastFocusTarget.virtualMod;
        carriedOver = true;
      } else if (frontierVirtualByMod.size > 0) {
        const newestV = [...frontierVirtualByMod.values()].sort((a, b) => (b.ts || 0) - (a.ts || 0))[0];
        if (newestV) {
          primaryVirt = newestV.module;
          carriedOver = true;
        }
      } else if (sessionLiveById.size > 0) {
        let bestId = -1;
        let bestTs = -1;
        for (const [sid, info] of sessionLiveById.entries()) {
          if (!isHiddenBarrel(sid) && (info.ts || 0) > bestTs) {
            bestTs = info.ts || 0;
            bestId = sid;
          }
        }
        if (bestId >= 0) {
          primaryId = bestId;
          carriedOver = true;
        }
      }
    }
    return { primaryId, primaryVirt, allIds, allVirts, op, carriedOver };
  }

  let layoutMode = LAYOUT_RADIAL;
  let lensMode = LENS_STATUS;
  let wireMode = WIRE_SMART;
  let liveFocusEnabled = false;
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
  let liveDirty = true;
  let epistDirty = true;
  let homeDirty = true;
  let edgeCtrlDirty = true;
  let running = true;
  let backendName = 'Canvas 2D';
  let subgroupsEnabled = false;
  let workingLiveCount = 0;
  let failedLiveCount = 0;

  function defaultCameraForLayout(idx) {
    homeCam = fitCameraForLayout(idx);
    return homeCam;
  }

  function fitCameraForLayout(idx) {
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width || window.innerWidth || 1000);
    const cssH = Math.max(1, rect.height || window.innerHeight || 700);
    const effW = atlasOpen && cssW > 1020 ? Math.max(360, cssW - 252) : cssW;
    const aspect = Math.max(0.35, effW / cssH);
    const panYBias = 0.04; // Clearance above bottom replay scrubber
    if (idx === LAYOUT_LAYERS || idx === LAYOUT_SCALE) {
      const fitX = aspect / 1.38;
      const fitY = 0.84;
      const z = Math.max(0.32, Math.min(fitX, fitY));
      return { panX: (idx === LAYOUT_LAYERS ? -0.02 : 0) + atlasPanOffset(z, cssW, cssH), panY: panYBias, zoom: z };
    }
    const fitX = aspect < 0.85 ? aspect / 1.48 : aspect / 1.28;
    const fitY = idx === LAYOUT_DEBT || idx === LAYOUT_PILLARS ? 0.78 : 0.75;
    const z = Math.max(0.28, Math.min(fitX, fitY));
    return { panX: atlasPanOffset(z, cssW, cssH), panY: panYBias, zoom: z };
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
    const packed = graphWasm.compute_cone(centerId);
    const tags = new Uint8Array(graphWasm.memory.buffer, graphWasm.cone_tag_ptr(), nodeCount);
    for (let i = 0; i < nodeCount; i++) stateF32[i * 4] = tags[i];
    refreshFlagBits();
    rebuildParticles();
    notify3DDirty({ nodes: true, capsules: true });
    return { up: (packed >>> 16) & 0xffff, down: packed & 0xffff };
  }

  function triggerTopologicalRipple(centerId, pulseKind, now, downstreamOnly = false) {
    const visited = new Uint8Array(nodeCount);
    visited[centerId] = 1;
    let frontier = [centerId];
    for (let hop = 1; hop <= 2 && frontier.length; hop++) {
      const next = [];
      for (const u of frontier) {
        for (const v of inAdj[u]) {
          if (!visited[v]) { visited[v] = 1; next.push(v); }
        }
        if (!downstreamOnly) {
          for (const v of outAdj[u]) {
            if (!visited[v]) { visited[v] = 1; next.push(v); }
          }
        }
      }
      const fireAt = now + hop * 95;
      const strength = Math.max(0.28, 0.78 - hop * 0.24);
      for (const v of next.slice(0, 64)) {
        rippleQueue.push({ nodeId: v, fireAt, strength, pulseKind });
      }
      frontier = next;
    }
  }

  function fmtDurShort(ms) {
    if (!ms || ms <= 0) return '';
    return ms >= 1000 ? `${(ms / 1000).toFixed(ms >= 10000 ? 0 : 1)}s` : `${Math.round(ms)}ms`;
  }

  let liveRailOpsEl = null;
  let liveRailTacticsEl = null;
  let liveRailTickerEl = null;
  let liveRailFeedBtn = null;
  let liveRailExpandBtn = null;
  if (liveRailEl) {
    for (const old of liveRailEl.querySelectorAll('.glr-feed-btn, .glr-expand-btn, .glr-ops, .glr-tactics, .glr-ticker')) {
      old.remove();
    }
    const hdr = liveRailEl.querySelector('.glr-hdr');
    if (hdr) {
      if (onOpenLiveFeed) {
        liveRailFeedBtn = document.createElement('button');
        liveRailFeedBtn.type = 'button';
        liveRailFeedBtn.className = 'glr-focus-btn glr-feed-btn';
        liveRailFeedBtn.textContent = 'FEED ↗';
        liveRailFeedBtn.dataset.tipKey = 'graph.rail_feed';
        liveRailFeedBtn.addEventListener('click', (ev) => { ev.stopPropagation(); onOpenLiveFeed(); }, { signal: sig });
        hdr.appendChild(liveRailFeedBtn);
      }
      liveRailExpandBtn = document.createElement('button');
      liveRailExpandBtn.type = 'button';
      liveRailExpandBtn.className = 'glr-expand-btn';
      liveRailExpandBtn.textContent = '▾';
      liveRailExpandBtn.dataset.tipKey = 'graph.rail_title';
      liveRailExpandBtn.setAttribute('aria-label', 'Toggle live signal details');
      liveRailExpandBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const curCompact = liveRailEl.classList.contains('is-compact');
        liveRailExpanded = curCompact ? true : false;
        renderLiveSignalRail();
      }, { signal: sig });
      hdr.appendChild(liveRailExpandBtn);
      liveRailEl.addEventListener('click', (ev) => {
        if (liveRailEl.classList.contains('is-compact') && !ev.target.closest('button')) {
          liveRailExpanded = true;
          renderLiveSignalRail();
        }
      }, { signal: sig });
    }
    liveRailOpsEl = document.createElement('div');
    liveRailOpsEl.className = 'glr-ops';
    liveRailOpsEl.hidden = true;
    liveRailTacticsEl = document.createElement('div');
    liveRailTacticsEl.className = 'glr-tactics';
    liveRailTacticsEl.hidden = true;
    liveRailTickerEl = document.createElement('button');
    liveRailTickerEl.type = 'button';
    liveRailTickerEl.className = 'glr-ticker';
    liveRailTickerEl.hidden = true;
    liveRailTickerEl.dataset.tipKey = 'graph.rail_ticker';
    liveRailTickerEl.addEventListener('click', () => onOpenLiveFeed?.(), { signal: sig });
    if (liveRailChipsEl) {
      liveRailEl.insertBefore(liveRailOpsEl, liveRailChipsEl);
      liveRailEl.insertBefore(liveRailTacticsEl, liveRailChipsEl);
      liveRailEl.insertBefore(liveRailTickerEl, liveRailChipsEl);
    } else {
      liveRailEl.append(liveRailOpsEl, liveRailTacticsEl, liveRailTickerEl);
    }
  }

  function renderLiveSignalRail() {
    workingLiveCount = 0;
    failedLiveCount = 0;
    let builtCnt = 0;
    let sorryCnt = 0;
    let activeCnt = 0;
    for (const entry of sessionLiveById.values()) {
      if (entry.status === LIVE_FAILED) failedLiveCount++;
      else if (entry.status === LIVE_WORKING) workingLiveCount++;
      else if (entry.status === LIVE_BUILT) builtCnt++;
      else if (entry.status === LIVE_SORRY) sorryCnt++;
      else if (entry.status === LIVE_ACTIVE) activeCnt++;
    }
    const frontierCnt = frontierVirtualByMod.size;
    const totalOps =
      liveOpCounts.think +
      liveOpCounts.audit +
      liveOpCounts.read +
      liveOpCounts.exec +
      liveOpCounts.edit +
      liveOpCounts.agent +
      liveOpCounts.lean;
    if (!liveRailEl) return;
    if (sessionLiveById.size === 0 && frontierCnt === 0 && totalOps === 0) {
      liveRailEl.hidden = true;
      return;
    }
    const hot = isLiveExpeditionHot();
    const hasUrgent = hot || failedLiveCount > 0 || workingLiveCount > 0 || frontierCnt > 0;
    const isCompact = liveRailExpanded === false || (liveRailExpanded === null && !hasUrgent);
    liveRailEl.hidden = false;
    liveRailEl.classList.toggle('has-fail', failedLiveCount > 0);
    liveRailEl.classList.toggle('is-live', hot);
    liveRailEl.classList.toggle('is-compact', isCompact);
    if (liveRailExpandBtn) {
      liveRailExpandBtn.textContent = isCompact ? '▸' : '▾';
      liveRailExpandBtn.setAttribute('aria-expanded', isCompact ? 'false' : 'true');
    }
    if (liveRailTitleEl) {
      liveRailTitleEl.dataset.tipKey = 'graph.rail_title';
      const horTag = horizonMode === '24h' ? '24H' : horizonMode === 'commit' ? 'SINCE COMMIT' : 'SESSION';
      liveRailTitleEl.textContent =
        failedLiveCount > 0
          ? 'FAULT DETECTED'
          : hot && (frontierCnt > 0 || totalOps > 0)
            ? 'LIVE EXPEDITION'
            : hot
              ? 'LIVE SIGNAL'
              : horTag;
    }
    if (liveRailCountsEl) {
      liveRailCountsEl.dataset.tipKey = 'graph.rail_counts';
      const frag = document.createDocumentFragment();
      const pushStat = (cls, txt) => {
        const sp = document.createElement('span');
        sp.className = cls;
        sp.textContent = txt;
        frag.appendChild(sp);
      };
      if (frontierCnt > 0) pushStat('glr-stat-frontier', `✦ ${frontierCnt} IN-FLIGHT`);
      if (workingLiveCount > 0) pushStat('glr-stat-work', `◉ ${workingLiveCount} WORKING`);
      if (builtCnt > 0) pushStat('glr-stat-built', `✓ ${builtCnt} BUILT`);
      if (failedLiveCount > 0) pushStat('glr-stat-fail', `✕ ${failedLiveCount} FAIL`);
      if (sorryCnt > 0) pushStat('glr-stat-sorry', `▲ ${sorryCnt} SORRY`);
      if (!frontierCnt && !builtCnt && !workingLiveCount && !failedLiveCount && !sorryCnt && activeCnt > 0) {
        pushStat('glr-stat-work', `· ${activeCnt} TOUCHED`);
      }
      liveRailCountsEl.replaceChildren(frag);
    }
    if (liveRailFocusBtn) {
      liveRailFocusBtn.setAttribute('aria-pressed', liveFocusEnabled ? 'true' : 'false');
    }
    if (liveRailOpsEl) {
      if (totalOps > 0) {
        const now = performance.now();
        const opSpecs = [
          ['think', 'THINK', 'op-think', 'AI reasoning & synthesis traces'],
          ['audit', 'AUDIT', 'op-audit', 'Axiom / kernel / purity audit events'],
          ['read', 'READ', 'op-read', 'File & repository read / search tool calls'],
          ['exec', 'EXEC', 'op-exec', 'Command & verification execution runs'],
          ['edit', 'EDIT', 'op-edit', 'Source file edits & module creation'],
          ['agent', 'AGNT', 'op-agent', 'Parallel subagent / expedition orchestration'],
          ['lean', 'LEAN', 'op-lean', 'Lean 4 compiler & Lake toolchain events'],
        ];
        const oFrag = document.createDocumentFragment();
        for (const [key, lbl, cls, tip] of opSpecs) {
          const val = liveOpCounts[key] || 0;
          if (!val) continue;
          const chip = document.createElement('span');
          const pulsing = liveOpPulseAt[key] > 0 && now - liveOpPulseAt[key] < 1600;
          chip.className = `glr-op ${cls}${pulsing ? ' is-pulsing' : ''}`;
          chip.dataset.tipKey = 'graph.rail_op';
          chip.dataset.tipLive = `${tip} (${val})`;
          if (key === 'lean') {
            chip.appendChild(createGraphLeanSvg('glr-lean-svg'));
          } else {
            const kEl = document.createElement('span');
            kEl.className = 'glr-op-k';
            kEl.textContent = lbl;
            chip.appendChild(kEl);
          }
          const vEl = document.createElement('span');
          vEl.className = 'glr-op-v';
          vEl.textContent = String(val);
          chip.appendChild(vEl);
          oFrag.appendChild(chip);
        }
        liveRailOpsEl.replaceChildren(oFrag);
        liveRailOpsEl.hidden = false;
      } else {
        liveRailOpsEl.hidden = true;
      }
    }
    if (liveRailTacticsEl) {
      let tacTotal = 0;
      const tacBuckets = [];
      for (const sp of GRAPH_TACTIC_SPECS) {
        const c = liveTacticCounts.get(sp.id) || 0;
        if (c > 0) {
          tacTotal += c;
          tacBuckets.push({ ...sp, count: c });
        }
      }
      if (tacTotal > 0) {
        tacBuckets.sort((a, b) => b.count - a.count);
        const tFrag = document.createDocumentFragment();
        const lbl = document.createElement('span');
        lbl.className = 'glr-tac-k';
        lbl.textContent = 'TACTIC PATHS';
        const svg = document.createElementNS(GRAPH_SVG_NS, 'svg');
        svg.setAttribute('class', 'glr-tac-svg');
        svg.setAttribute('viewBox', '0 0 54 6');
        svg.setAttribute('width', '54');
        svg.setAttribute('height', '6');
        svg.setAttribute('aria-hidden', 'true');
        let curX = 0;
        for (const b of tacBuckets) {
          const bw = Math.max(2, (54 * b.count) / tacTotal);
          const rect = document.createElementNS(GRAPH_SVG_NS, 'rect');
          rect.setAttribute('x', curX.toFixed(1));
          rect.setAttribute('y', '0');
          rect.setAttribute('width', Math.min(54 - curX, bw).toFixed(1));
          rect.setAttribute('height', '6');
          rect.setAttribute('class', b.cls);
          svg.appendChild(rect);
          curX += bw;
          if (curX >= 54) break;
        }
        const txt = document.createElement('span');
        txt.className = 'glr-tac-txt';
        txt.textContent = tacBuckets.slice(0, 3).map((b) => `${b.label} ${b.count}`).join(' · ');
        tFrag.append(lbl, svg, txt);
        liveRailTacticsEl.dataset.tipKey = 'graph.rail_tactics';
        liveRailTacticsEl.dataset.tipLive = `Tactics (${tacTotal}): ${tacBuckets.map((b) => `${b.label} ${b.count}`).join(' · ')}`;
        liveRailTacticsEl.replaceChildren(tFrag);
        liveRailTacticsEl.hidden = false;
      } else {
        liveRailTacticsEl.hidden = true;
      }
    }
    if (liveRailTickerEl) {
      if (latestExpeditionHeadline && latestExpeditionHeadline.text) {
        const tFrag = document.createDocumentFragment();
        const tag = document.createElement('span');
        tag.className = `glr-tick-tag tk-${latestExpeditionHeadline.kind || 'think'}`;
        tag.textContent = latestExpeditionHeadline.code || 'LIVE';
        const txt = document.createElement('span');
        txt.className = 'glr-tick-txt';
        txt.textContent = latestExpeditionHeadline.text;
        tFrag.append(tag, txt);
        liveRailTickerEl.replaceChildren(tFrag);
        liveRailTickerEl.hidden = false;
      } else {
        liveRailTickerEl.hidden = true;
      }
    }
    if (liveRailChipsEl) {
      const frag = document.createDocumentFragment();
      const virtualList = [...frontierVirtualByMod.values()]
        .sort((a, b) => (b.ts || 0) - (a.ts || 0))
        .slice(0, 3);
      for (const v of virtualList) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'glr-chip st-frontier';
        btn.dataset.tipKey = 'graph.rail_frontier';
        btn.dataset.tipLive = v.module;
        const dot = document.createElement('span');
        dot.className = 'glr-chip-dot';
        const nm = document.createElement('span');
        nm.className = 'glr-chip-nm';
        nm.textContent = `✦ ${v.leaf}`;
        const tag = document.createElement('span');
        tag.className = 'glr-chip-ms';
        tag.textContent = 'LIVE';
        btn.append(dot, nm, tag);
        if (onOpenSource) {
          const sBtn = document.createElement('span');
          sBtn.className = 'glr-chip-src';
          sBtn.textContent = '⊢';
          sBtn.dataset.tipKey = 'graph.rail_src';
          sBtn.dataset.tipLive = v.module;
          sBtn.addEventListener('click', (ev) => { ev.stopPropagation(); onOpenSource(v.module); });
          btn.appendChild(sBtn);
        }
        btn.addEventListener('click', (ev) => {
          if (ev.shiftKey && onOpenSource) { onOpenSource(v.module); return; }
          flyToVirtual(v.module, 2.4, true);
        });
        frag.appendChild(btn);
      }
      const prio = (st) => (st === LIVE_FAILED ? 5 : st === LIVE_WORKING ? 4 : st === LIVE_SORRY ? 3 : st === LIVE_BUILT ? 2 : 1);
      const maxIndexed = Math.max(3, 7 - virtualList.length);
      const ranked = [...sessionLiveById.entries()]
        .filter(([id]) => !isHiddenBarrel(id) && rows[id])
        .sort((a, b) => prio(b[1].status) - prio(a[1].status) || (b[1].ts || 0) - (a[1].ts || 0))
        .slice(0, maxIndexed);
      for (const [id, info] of ranked) {
        const btn = document.createElement('button');
        btn.type = 'button';
        const stCls =
          info.status === LIVE_FAILED
            ? 'st-failed'
            : info.status === LIVE_WORKING
              ? 'st-working'
              : info.status === LIVE_BUILT
                ? 'st-built'
                : info.status === LIVE_SORRY
                  ? 'st-sorry'
                  : 'st-active';
        btn.className = `glr-chip ${stCls}`;
        btn.dataset.leanMod = rows[id].path;
        btn.dataset.tipLive = `${rows[id].path} — click to fly & inspect cone (Shift+click for Lean source)`;
        const dot = document.createElement('span');
        dot.className = 'glr-chip-dot';
        const nm = document.createElement('span');
        nm.className = 'glr-chip-nm';
        nm.textContent = (rows[id].path || '').split('.').slice(-1)[0] || shortModName(rows[id].path);
        btn.append(dot, nm);
        const dur = fmtDurShort(info.elapsed_ms);
        if (dur) {
          const msEl = document.createElement('span');
          msEl.className = 'glr-chip-ms';
          msEl.textContent = dur;
          btn.appendChild(msEl);
        }
        if (onOpenSource) {
          const sBtn = document.createElement('span');
          sBtn.className = 'glr-chip-src';
          sBtn.textContent = '⊢';
          sBtn.dataset.tipKey = 'graph.rail_src';
          sBtn.dataset.tipLive = rows[id].path;
          sBtn.addEventListener('click', (ev) => { ev.stopPropagation(); onOpenSource(rows[id].path); });
          btn.appendChild(sBtn);
        }
        btn.addEventListener('click', (ev) => {
          if (ev.shiftKey && onOpenSource) { onOpenSource(rows[id].path); return; }
          flyToNode(id, 2.5, true);
        });
        frag.appendChild(btn);
      }
      liveRailChipsEl.replaceChildren(frag);
    }
  }

  function setNodeLiveStatus(id, nextCode, { ts = Date.now(), elapsed_ms = 0, traces = 0, flash = 0, triggerImpulse = false, text = '' } = {}) {
    if (id < 0 || id >= nodeCount || isHiddenBarrel(id) || nextCode === LIVE_NONE) return false;
    const horizonStartMs = computeHorizonStartMs();
    const headTsMs = getHeadTsMs();
    if (ts > 0 && ts < horizonStartMs) return false;
    if (nextCode === LIVE_FAILED && !isFreshFaultCandidate(ts, headTsMs, horizonStartMs)) return false;
    const prev = sessionLiveById.get(id);
    if (prev && ts > 0 && prev.ts > 0 && ts < prev.ts - 2000 && nextCode !== LIVE_WORKING) {
      return false;
    }
    let effCode = nextCode;
    // Preserve high-signal outcomes unless explicitly superseded by a newer build/working/fail state
    if (prev && prev.status !== LIVE_NONE) {
      if (nextCode === LIVE_ACTIVE && prev.status >= LIVE_WORKING) {
        effCode = prev.status;
      } else if (prev.status === LIVE_BUILT && nextCode === LIVE_SORRY && ts < prev.ts) {
        effCode = LIVE_BUILT;
      }
    }
    const statusChanged = !prev || prev.status !== effCode;
    const nextRec = {
      status: effCode,
      ts: Math.max(prev?.ts || 0, ts || 0),
      elapsed_ms: elapsed_ms || prev?.elapsed_ms || 0,
      traces: Math.max(prev?.traces || 0, traces || 0),
      text: text || prev?.text || '',
      lastImpulseAt: prev?.lastImpulseAt || 0,
    };
    sessionLiveById.set(id, nextRec);

    const recency = effCode === LIVE_FAILED || effCode === LIVE_WORKING || effCode === LIVE_BUILT ? 1.0 : 0.65;
    liveF32[id * 4] = effCode;
    if (flash > 0) liveF32[id * 4 + 1] = Math.max(liveF32[id * 4 + 1], flash);
    liveF32[id * 4 + 3] = Math.max(liveF32[id * 4 + 3], recency);
    liveDirty = true;
    notify3DDirty({ nodes: true });

    const now = performance.now();
    if (triggerImpulse && (statusChanged || now - nextRec.lastImpulseAt > 450)) {
      nextRec.lastImpulseAt = now;
      if (effCode === LIVE_BUILT) {
        graphWasm.impulse_shockwave?.(id, 0.25, 0.40);
        layoutMoving = true;
        spawnSparkBurst(id, 1, 34, 1.0);
        burstRings.push({ nodeId: id, ts: now, pulseKind: 2, maxR: 34, doubleRing: true });
        if (burstRings.length > 40) burstRings.shift();
        const dur = fmtDurShort(nextRec.elapsed_ms);
        builtToasts.push({ nodeId: id, ts: now, label: dur ? `✓ BUILT ${dur}` : '✓ BUILT' });
        if (builtToasts.length > 12) builtToasts.shift();
        triggerTopologicalRipple(id, 2, now, true);
      } else if (effCode === LIVE_FAILED) {
        graphWasm.impulse_shudder?.(id, 0.56);
        layoutMoving = true;
        spawnSparkBurst(id, 3, 26, 0.88);
        burstRings.push({ nodeId: id, ts: now, pulseKind: 3, maxR: 32, doubleRing: true });
        if (burstRings.length > 40) burstRings.shift();
      } else if (effCode === LIVE_WORKING) {
        spawnSparkBurst(id, 0, 12, 0.52);
        burstRings.push({ nodeId: id, ts: now, pulseKind: 0, maxR: 22, doubleRing: false });
        if (burstRings.length > 40) burstRings.shift();
      } else if (effCode === LIVE_SORRY) {
        spawnSparkBurst(id, 4, 14, 0.60);
        burstRings.push({ nodeId: id, ts: now, pulseKind: 1, maxR: 24, doubleRing: false });
        if (burstRings.length > 40) burstRings.shift();
      }
    }
    return statusChanged;
  }

  function ingestActiveModules(list, { triggerImpulses = false, skipRawStore = false } = {}) {
    if (!Array.isArray(list) || !list.length) return;
    const horizonStartMs = computeHorizonStartMs();
    const headTsMs = getHeadTsMs();
    let changed = false;
    let newestTs = 0;
    let newestTarget = null;
    for (const m of list) {
      if (!m?.module) continue;
      const cleanMod = normalizeGraphModPath(m.module);
      if (!cleanMod) continue;
      const code = statusStringToLiveCode(m.status || 'active');
      if (code === LIVE_NONE) continue;
      const mTs = +m.ts || 0;
      if (!skipRawStore) {
        const prevRaw = rawActiveByMod.get(cleanMod);
        const isNewerRaw = !prevRaw || mTs >= (prevRaw.ts || 0);
        rawActiveByMod.set(cleanMod, {
          module: cleanMod,
          ts: Math.max(prevRaw?.ts || 0, mTs),
          traces: Math.max(prevRaw?.traces || 0, +m.traces || 0),
          elapsed_ms: isNewerRaw ? (+m.elapsed_ms || prevRaw?.elapsed_ms || 0) : (prevRaw?.elapsed_ms || +m.elapsed_ms || 0),
          status: isNewerRaw ? (m.status || prevRaw?.status || 'active') : (prevRaw?.status || m.status || 'active'),
        });
      }
      if (mTs > 0 && mTs < horizonStartMs) continue;
      const id = resolveModuleId(cleanMod);
      if (id < 0) {
        // Only spawn an in-flight frontier beacon when strictly newer than graph.bin head_ts & inside horizon
        if (!isFreshInFlightCandidate(mTs, headTsMs, horizonStartMs, liveStreamActive)) continue;
        const prevV = frontierVirtualByMod.get(cleanMod);
        const vRec = upsertFrontierVirtual(cleanMod, {
          status: code === LIVE_ACTIVE ? LIVE_WORKING : code,
          ts: mTs || Date.now(),
          elapsed_ms: +m.elapsed_ms || 0,
          traces: +m.traces || 0,
          lastOp: code === LIVE_BUILT ? 'BUILT' : code === LIVE_FAILED ? 'FAIL' : 'IN-FLIGHT',
        });
        if (vRec) {
          if (!prevV || prevV.status !== vRec.status) changed = true;
          if (triggerImpulses) {
            burstRings.push({ nodeId: -1, virtualMod: cleanMod, ts: performance.now(), pulseKind: code === LIVE_FAILED ? 3 : code === LIVE_BUILT ? 2 : 0, maxR: 26, doubleRing: true, inward: false });
            if (burstRings.length > 48) burstRings.shift();
          }
          if (mTs >= newestTs) {
            newestTs = mTs;
            newestTarget = { id: -1, virtualMod: cleanMod };
          }
        }
        continue;
      }
      const prev = sessionLiveById.get(id);
      const isFreshTransition = triggerImpulses && (!prev || prev.status !== code);
      if (
        setNodeLiveStatus(id, code, {
          ts: mTs || Date.now(),
          elapsed_ms: +m.elapsed_ms || 0,
          traces: +m.traces || 0,
          flash: isFreshTransition ? 1.0 : 0,
          triggerImpulse: isFreshTransition,
        })
      ) {
        changed = true;
      }
      if (mTs >= newestTs && !isHiddenBarrel(id)) {
        newestTs = mTs;
        newestTarget = { id, virtualMod: '' };
      }
    }
    if (newestTarget && lastFocusTarget.id < 0 && !lastFocusTarget.virtualMod) {
      recordFocusTarget(newestTarget.id, newestTarget.virtualMod, newestTs, 'active');
    }
    renderLiveSignalRail();
    if (changed) {
      rebuildParticles();
      lastOverlayTs = 0;
    }
  }

  function showCallout(ev, nodeId, virtualMod = '') {
    activeCalloutEvent = { ev, nodeId, virtualMod: virtualMod || '' };
    if (!calloutEl || calloutDismissed) return;
    if ((selectedId >= 0 || selectedVirtualMod) && window.matchMedia('(max-width: 767px)').matches) {
      calloutEl.hidden = true;
      return;
    }
    calloutEl.hidden = false;
    calloutEl.className = `graph-callout ${kindClassName(ev)}`;
    const op = classifyLiveActivityOp(ev);
    if (callTagEl) {
      callTagEl.dataset.tipKey = 'graph.callout_tag';
      if (op.kind === 'lean') {
        callTagEl.replaceChildren(createGraphLeanSvg('glr-lean-svg'));
      } else {
        callTagEl.textContent = op.label || op.code || (ev.kind || 'status').toUpperCase();
      }
    }
    const clock = ev.ts ? fmtLocalClock(ev.ts) : '';
    const bits = [ev.seq ? `#${ev.seq}` : '', clock, ev.model || ''].filter(Boolean);
    if (callMetaEl) {
      callMetaEl.dataset.tipKey = 'graph.callout_meta';
      callMetaEl.textContent = bits.join(' · ');
    }
    const shownMod = virtualMod
      ? `✦ ${virtualMod} (IN-FLIGHT)`
      : (normalizeGraphModPath(ev.module) || rows[nodeId]?.path || '');
    if (callModEl) callModEl.textContent = shownMod;
    if (callTxtEl) callTxtEl.textContent = (ev.text || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  }

  function flyToNode(id, targetZoom = 2.6, select = false) {
    if (id < 0 || id >= nodeCount) return;
    selectedVirtualMod = '';
    const wx = curPos[id * 2];
    const wy = curPos[id * 2 + 1];
    const isMobile = window.matchMedia('(max-width: 767px)').matches;
    const finalZoom = Math.max(zoom, targetZoom);
    const yShift = isMobile && select ? 0.44 / finalZoom : 0;
    camTarget = { panX: -wx, panY: -wy + yShift, zoom: finalZoom };
    if (select) {
      selectedId = id;
      drilledDomainAid = areaIds[id];
      const ssId = subSectorOfNode[id];
      drilledSubSectorId = ssId < subSectorMeta.length && subSectorMeta[ssId]?.isSub ? ssId : -1;
      const stats = computeCone(id);
      updateInspector(id, stats);
      updateBreadcrumbs();
    }
    if (graph3d?.isActive()) graph3d.flyToNode(id);
  }

  function updateVirtualInspector(modPath) {
    if (!inspectorEl) return;
    const v = frontierVirtualByMod.get(modPath);
    if (!v) {
      selectedVirtualMod = '';
      updateInspector(-1, null);
      return;
    }
    selectedId = -1;
    selectedVirtualMod = modPath;
    computeCone(-1);
    inspectorEl.classList.add('is-open');
    const isMobile = window.matchMedia('(max-width: 767px)').matches;
    if (isMobile && calloutEl) calloutEl.hidden = true;
    if (hudLegendWrapEl && !hudLegendWrapEl.hidden && hudLegendToggleBtn) {
      hudLegendWrapEl.hidden = true;
      hudLegendToggleBtn.setAttribute('aria-expanded', 'false');
      hudLegendToggleBtn.textContent = 'KEY ▾';
    }
    const frag = document.createDocumentFragment();
    const hdrRow = document.createElement('div');
    hdrRow.className = 'g-mod-hdr';
    const title = document.createElement('div');
    title.className = 'g-mod-title';
    title.textContent = `✦ ${v.module.replace(/\./g, '.\u200b')}`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'gcall-x';
    closeBtn.dataset.tipKey = 'graph.insp_close';
    closeBtn.setAttribute('aria-label', 'Close in-flight frontier dossier');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => {
      selectedVirtualMod = '';
      updateInspector(-1, null);
    });
    hdrRow.append(title, closeBtn);

    const sub = document.createElement('div');
    sub.className = 'g-mod-desc';
    sub.textContent = 'In-flight frontier Lean 4 module forged in the active live expedition (pending next PPLG graph snapshot). Anchored structurally to its namespace siblings.';

    const badgeRow = document.createElement('div');
    badgeRow.className = 'g-mod-blast';
    const pill = document.createElement('span');
    pill.className = 'badge badge-live';
    pill.dataset.tipKey = 'graph.badge_frontier';
    pill.textContent = `✦ IN-FLIGHT FRONTIER · ${v.lastOp || 'LIVE'}`;
    badgeRow.appendChild(pill);
    if (v.traces > 0) {
      const trPill = document.createElement('span');
      trPill.className = 'badge';
      trPill.dataset.tipKey = 'graph.badge_traces';
      trPill.textContent = `${v.traces} LIVE TRACES`;
      badgeRow.appendChild(trPill);
    }
    frag.append(hdrRow, sub, badgeRow);

    if (v.anchorIds?.length) {
      const sec = document.createElement('div');
      sec.className = 'g-why-sec';
      const lbl = document.createElement('div');
      lbl.className = 'g-why-lbl';
      lbl.dataset.tipKey = 'graph.virtual_anchors';
      lbl.textContent = `STRUCTURAL ANCHOR SIBLINGS (${v.anchorIds.length})`;
      const list = document.createElement('div');
      list.className = 'g-why-list';
      for (const aid of v.anchorIds) {
        const r = rows[aid];
        if (!r) continue;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'g-why-chip';
        const nm = document.createElement('span');
        nm.className = 'g-why-nm';
        nm.textContent = shortModName(r.path);
        const tg = document.createElement('span');
        tg.className = 'g-why-tag c-live';
        tg.textContent = 'ANCHOR';
        b.append(nm, tg);
        b.addEventListener('click', () => flyToNode(aid, 2.5, true));
        list.appendChild(b);
      }
      sec.append(lbl, list);
      frag.appendChild(sec);
    }

    const vTraces = tracesByVirtualMod.get(v.module);
    if (vTraces?.length) {
      const trBox = document.createElement('div');
      trBox.className = 'g-mod-traces';
      for (const ev of vTraces.slice(-4).reverse()) {
        const row = document.createElement('div');
        row.className = `g-trace-mini ${kindClassName(ev)}`;
        row.dataset.tipKey = 'graph.trace_mini';
        const st = document.createElement('strong');
        st.textContent = `${classifyLiveActivityOp(ev).code} #${ev.seq || 0} `;
        row.append(st, document.createTextNode((ev.text || '').replace(/\s+/g, ' ').slice(0, 140)));
        trBox.appendChild(row);
      }
      frag.appendChild(trBox);
    }

    const actions = document.createElement('div');
    actions.className = 'g-mod-actions';
    if (onOpenSource) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'btn btn-verify';
      sb.textContent = 'SOURCE';
      sb.dataset.tipKey = 'graph.mod_source';
      sb.dataset.tipLive = v.module;
      sb.addEventListener('click', () => onOpenSource(v.module));
      actions.appendChild(sb);
    }
    if (onOpenLiveFeed) {
      const lb = document.createElement('button');
      lb.type = 'button';
      lb.className = 'btn btn-live';
      lb.textContent = 'LIVE FEED';
      lb.addEventListener('click', () => onOpenLiveFeed());
      actions.appendChild(lb);
    }
    if (onOpenInIndex) {
      const ib = document.createElement('button');
      ib.type = 'button';
      ib.className = 'btn';
      ib.textContent = 'INDEX';
      ib.addEventListener('click', () => onOpenInIndex(v.module));
      actions.appendChild(ib);
    }
    frag.appendChild(actions);
    inspectorEl.replaceChildren(frag);
  }

  function flyToVirtual(modPath, targetZoom = 2.4, select = false) {
    const v = frontierVirtualByMod.get(modPath);
    if (!v) return false;
    const [wx, wy] = computeVirtualPos(v);
    const isMobile = window.matchMedia('(max-width: 767px)').matches;
    const finalZoom = Math.max(zoom, targetZoom);
    const yShift = isMobile && select ? 0.44 / finalZoom : 0;
    camTarget = { panX: -wx, panY: -wy + yShift, zoom: finalZoom };
    if (select) updateVirtualInspector(modPath);
    lastOverlayTs = 0;
    return true;
  }

  function pushOpToast(id, virtualMod, label, pulseKind, now) {
    if (!label) return;
    const key = id >= 0 ? `n:${id}` : `v:${virtualMod}`;
    const lastAt = lastToastAtByKey.get(key) || 0;
    const isMajor = pulseKind === 2 || pulseKind === 3 || label.startsWith('✓') || label === 'DISPATCH';
    if (!isMajor && now - lastAt < 720) return;
    lastToastAtByKey.set(key, now);
    builtToasts.push({ nodeId: id, virtualMod: virtualMod || '', ts: now, label, pulseKind });
    if (builtToasts.length > 16) builtToasts.shift();
  }

  function pushTraceArc(srcId, srcVirt, dstId, dstVirt, pulseKind, now) {
    if (srcId === dstId && (srcVirt || '') === (dstVirt || '')) return;
    if (srcId < 0 && !srcVirt) return;
    if (dstId < 0 && !dstVirt) return;
    traceArcs.push({ srcId, srcVirt: srcVirt || '', dstId, dstVirt: dstVirt || '', ts: now, pulseKind });
    if (traceArcs.length > 10) traceArcs.shift();
  }

  let lastTraceNode = -1;
  let lastTraceVirt = '';
  const BUILT_MS_RE = /\(([\d.]+)(ms|s)\)/;
  function animateEventOnGraph(ev, { followCamera = false, paintCallout = true, resolved = null } = {}) {
    const res = resolved || resolveEventTargets(ev);
    const { primaryId: id, primaryVirt: vMod, allIds, allVirts, op, carriedOver } = res;
    if (graph3d?.isActive() && (id >= 0 || op.kind === 'fail' || op.kind === 'dispatch')) {
      graph3d.ingestLiveEvent(ev, { primaryId: id, allIds, op });
    }
    if (id < 0 && !vMod) return -1;
    const now = performance.now();
    const pk = op.pulseKind;
    const ls = classifyLiveStatusForEvent(ev, op);
    const noise = isNoiseTraceEvent(ev);
    const dm = typeof ev?.text === 'string' ? BUILT_MS_RE.exec(ev.text) : null;
    const durMs = dm ? Math.round(parseFloat(dm[1]) * (dm[2] === 's' ? 1000 : 1)) : 0;

    if (!noise) {
      let focusChanged = false;
      if (!carriedOver || (lastFocusTarget.id < 0 && !lastFocusTarget.virtualMod)) {
        const prevFocusId = lastFocusTarget.id;
        const prevFocusVirt = lastFocusTarget.virtualMod;
        recordFocusTarget(id, vMod, ev.ts || Date.now(), op.kind);
        focusChanged = prevFocusId !== id || prevFocusVirt !== vMod;
      }

      const effLiveStatus = carriedOver ? LIVE_ACTIVE : ls;
      if (id >= 0) {
        stateF32[id * 4 + 1] = Math.max(stateF32[id * 4 + 1], op.kind === 'read' || op.kind === 'lean' ? 0.65 : 1.0);
        nodeHeat[id] = Math.min(1.0, Math.max(nodeHeat[id], 0.35) + (carriedOver ? 0.12 : 0.25));
        stateF32[id * 4 + 3] = nodeHeat[id];
        epistF32[id * 4 + 3] = Math.min(3, pk);
        stateDirty = true;
        epistDirty = true;

        const statusChanged = setNodeLiveStatus(id, effLiveStatus, {
          ts: ev.ts || Date.now(),
          elapsed_ms: effLiveStatus === LIVE_BUILT ? durMs : 0,
          flash: carriedOver ? 0.65 : 1.0,
          triggerImpulse: !carriedOver && (effLiveStatus === LIVE_BUILT || effLiveStatus === LIVE_FAILED || effLiveStatus === LIVE_WORKING || effLiveStatus === LIVE_SORRY),
          text: carriedOver ? '' : (ev.text || ''),
        });
        if (statusChanged || focusChanged) rebuildParticles();
      } else if (vMod) {
        upsertFrontierVirtual(vMod, {
          status: effLiveStatus === LIVE_ACTIVE ? LIVE_WORKING : effLiveStatus,
          ts: ev.ts || Date.now(),
          elapsed_ms: effLiveStatus === LIVE_BUILT ? durMs : 0,
          lastOp: op.code,
          text: carriedOver ? '' : (ev.text || ''),
        });
        if (focusChanged) rebuildParticles();
      }

      // Connect tactical focus comets whenever focus moves across nodes/frontier or multiple modules co-appear
      if (lastTraceNode >= 0 || lastTraceVirt) {
        if (lastTraceNode !== id || lastTraceVirt !== vMod) {
          pushTraceArc(lastTraceNode, lastTraceVirt, id, vMod, pk, now);
        }
      }
      // Co-mentioned modules in thinking / audit / dispatch form tactical bridge arcs
      for (const coId of allIds.slice(1, 5)) {
        pushTraceArc(id, vMod, coId, '', pk, now);
        stateF32[coId * 4 + 1] = Math.max(stateF32[coId * 4 + 1], 0.75);
        stateDirty = true;
      }
      for (const coV of allVirts) {
        if (coV !== vMod) pushTraceArc(id, vMod, -1, coV, pk, now);
      }

      // Multi-track expedition fan-out (invoke_subagent / swarm / [DISPATCH] / parallel tracks)
      if (op.isExpeditionFanout) {
        let fanned = 0;
        for (const ft of recentFocusRing) {
          if (ft.id === id && ft.virtualMod === vMod) continue;
          pushTraceArc(id, vMod, ft.id, ft.virtualMod, 4, now);
          if (++fanned >= 4) break;
        }
        for (const v of frontierVirtualByMod.values()) {
          if (v.module !== vMod && fanned < 4) {
            pushTraceArc(id, vMod, -1, v.module, 4, now);
            fanned++;
          }
        }
      }

      lastTraceNode = id;
      lastTraceVirt = vMod;

      // Operation-specific precision optical pulse signatures (READ inward scan, EXEC ripple, EDIT forge, AUDIT violet sonar, THINK wave)
      if (effLiveStatus === LIVE_ACTIVE || vMod) {
        const isAuditOrDispatch = op.kind === 'audit' || op.kind === 'dispatch' || op.kind === 'agent';
        const maxR = isAuditOrDispatch ? 32 : op.kind === 'exec' ? 28 : op.kind === 'read' ? 24 : 22;
        burstRings.push({
          nodeId: id,
          virtualMod: vMod,
          ts: now,
          pulseKind: pk,
          maxR,
          doubleRing: isAuditOrDispatch || op.kind === 'exec',
          inward: Boolean(op.inward),
        });
        if (burstRings.length > 48) burstRings.shift();

        if (id >= 0) {
          if (op.kind === 'exec' || op.kind === 'lean') {
            spawnSparkBurst(id, 1, op.kind === 'lean' ? 6 : 10, 0.56);
            if (op.kind === 'exec') triggerTopologicalRipple(id, 2, now, true);
          } else if (op.kind === 'edit') {
            spawnSparkBurst(id, 4, 14, 0.62);
          } else if (isAuditOrDispatch) {
            spawnSparkBurst(id, 0, 12, 0.64);
            triggerTopologicalRipple(id, 0, now, false);
          }
        }
        pushOpToast(id, vMod, op.label, pk, now);
      }

      renderLiveSignalRail();
    }

    if (paintCallout && !noise) {
      calloutDismissed = false;
      showCallout(ev, id, vMod);
    }
    if (followCamera && !noise) {
      const pt = resolveEndpointWorld(id, vMod);
      if (pt) camTarget = { panX: -pt[0], panY: -pt[1], zoom: Math.max(zoom, 1.9) };
    }
    lastOverlayTs = 0;
    return id;
  }

  function syncScrubberUi() {
    if (!scrubRangeEl || !scrubInfoEl) return;
    const n = traceTimeline.length;
    scrubRangeEl.max = String(Math.max(0, n - 1));
    scrubRangeEl.value = String(Math.max(0, Math.min(replayCursor, Math.max(0, n - 1))));
    scrubInfoEl.dataset.tipKey = 'graph.scrub_info';
    if (n === 0) {
      const horTag = horizonMode === '24h' ? '24h' : horizonMode === 'commit' ? 'since commit' : '6h session';
      scrubInfoEl.textContent = liveStreamActive ? 'LIVE · awaiting expedition trace…' : `STANDBY · no trace received · ${horTag}`;
    } else {
      const idx = Math.max(0, Math.min(replayCursor, n - 1));
      const item = traceTimeline[idx];
      const ev = item?.ev || item;
      const op = classifyLiveActivityOp(ev);
      const shownMod = item?.virtualMod
        ? `✦ ${item.virtualMod.split('.').slice(-1)[0]}`
        : item?.id >= 0 && rows[item.id]
          ? shortModName(rows[item.id].path)
          : shortModName(ev.module || 'PhysProof');
      const minTs = traceTimeline[0]?.ev?.ts || 0;
      const maxTs = traceTimeline[n - 1]?.ev?.ts || 0;
      const span = minTs && maxTs ? fmtShortClockSpan(minTs, maxTs) : '';
      scrubInfoEl.textContent = `${span ? `${span} · ` : ''}${idx + 1}/${n} · ${op.label} · ${shownMod}`;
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
    // Auto-collapse bottom-right legend when inspecting a full 3-Zone Dossier so it gets generous height (#7-#8)
    if (hudLegendWrapEl && !hudLegendWrapEl.hidden && hudLegendToggleBtn) {
      hudLegendWrapEl.hidden = true;
      hudLegendToggleBtn.setAttribute('aria-expanded', 'false');
      hudLegendToggleBtn.textContent = 'KEY ▾';
    }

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
    closeBtn.dataset.tipKey = 'graph.insp_close';
    closeBtn.setAttribute('aria-label', 'Close module dossier');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => {
      selectedId = -1;
      computeCone(-1);
      updateInspector(-1, null);
      updateBreadcrumbs();
    });
    hdrRow.append(title, closeBtn);

    const sub = document.createElement('div');
    sub.className = 'g-mod-desc';
    sub.textContent = r.desc || 'Lean 4 module';

    const metaRow = document.createElement('div');
    metaRow.className = 'g-mod-meta';
    metaRow.dataset.tipKey = 'graph.mod_meta';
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
      ePill.className = `badge ${et === 4 || et === 5 ? 'badge-live' : et === 3 ? 'c-pure' : et === 2 ? 'c-pillar' : 'badge-live'}`;
      ePill.textContent =
        et === 4
          ? 'E4 RAW-DATA VERIFIED'
          : et === 5
            ? 'E3.5 PUBLIC PIPELINE'
            : et === 3
              ? 'E3 KERNEL-DISCHARGED'
              : et === 2
                ? 'E2 VALIDATION LINKED'
                : 'E1 INDIRECT/BENCHMARK';
      if (et === 5) ePill.dataset.tipKey = 'graph.badge_e35';
      blastRow.appendChild(ePill);
    }

    if (onRenderDossier) {
      frag.append(hdrRow, metaRow);
    } else {
      frag.append(hdrRow, sub, metaRow, blastRow);
    }

    // PP-XXXX Pillar Tags & Literature Citations (shown by embedded 3-Zone Dossier when onRenderDossier is active)
    const modTags = onRenderDossier ? null : tagsByModId.get(id);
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
        idBadge.dataset.tipKey = 'row.badge.pp';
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
              a.dataset.tipKey = 'graph.ref_chip';
              if (rf.citation) a.dataset.tipLive = rf.citation;
              a.textContent = `${rf.kind}:${rf.id}${rf.note ? ' · ' + rf.note : ''} ↗`;
              refWrap.appendChild(a);
            } else {
              const sp = document.createElement('span');
              sp.className = 'g-ref-chip';
              sp.dataset.tipKey = 'graph.ref_chip';
              if (rf.citation) sp.dataset.tipLive = rf.citation;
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

    // Expandable "Why connected?" Semantic Edge Inspector (imports, dependents & silicon rationale, minus hidden barrels)
    const outList = (outEdgesByNode[id] || []).filter((e) => !isHiddenBarrel(e.target));
    const inList = (inEdgesByNode[id] || []).filter((e) => !isHiddenBarrel(e.target));
    if (outList.length || inList.length || silInfo) {
      const edgeWeight = (e) =>
        (e.kind === EDGE_KIND_BRIDGE_VERIFIED ? 100000 : e.kind === EDGE_KIND_EMPIRICAL_VALIDATES ? 90000 : 0) +
        (e.kind === EDGE_KIND_TYPE_INTERFACE || e.typeUses > 0 ? 10000 : 0) +
        (e.constUses || 0);
      const edgeRationale = (e) => {
        if (e.kind === EDGE_KIND_BRIDGE_VERIFIED) return { txt: 'B3 BRIDGE', cls: 'c-live' };
        if (e.kind === EDGE_KIND_EMPIRICAL_VALIDATES) {
          const isE4 = nodeEmpTier[id] === 4 || nodeEmpTier[e.target] === 4;
          return isE4 ? { txt: 'E4 RAW-DATA', cls: 'c-live' } : { txt: 'E3 VALIDATES', cls: 'c-pure' };
        }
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
        sbNote.dataset.tipKey = 'graph.why_sil';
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
        const renderChipRange = (slice) => {
          for (const e of slice) {
            const targetRow = rows[e.target];
            if (!targetRow) continue;
            const pair = document.createElement('span');
            pair.className = 'g-why-item';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'g-why-chip';
            btn.dataset.leanMod = targetRow.path;
            btn.title = `${targetRow.path} — click to jump in #graph (Shift+click for Lean source)`;
            const nm = document.createElement('span');
            nm.className = 'g-why-nm';
            nm.textContent = shortModName(targetRow.path);
            const rt = edgeRationale(e);
            const tag = document.createElement('span');
            tag.className = `g-why-tag ${rt.cls}`.trim();
            tag.textContent = rt.txt;
            btn.append(nm, tag);
            btn.addEventListener('click', (ev) => {
              if (ev.shiftKey && onOpenSource) { onOpenSource(targetRow.path); return; }
              flyToNode(e.target, 2.5, true);
            });
            pair.appendChild(btn);
            if (onOpenSource) {
              const sBtn = document.createElement('button');
              sBtn.type = 'button';
              sBtn.className = 'g-why-src';
              sBtn.dataset.leanMod = targetRow.path;
              sBtn.textContent = '⊢';
              sBtn.title = `Open ${targetRow.path} in Lean 4 Source Viewer`;
              sBtn.addEventListener('click', (ev) => { ev.stopPropagation(); onOpenSource(targetRow.path); });
              pair.appendChild(sBtn);
            }
            wrap.appendChild(pair);
          }
        };
        renderChipRange(sorted.slice(0, 8));
        if (sorted.length > 8) {
          const more = document.createElement('button');
          more.type = 'button';
          more.className = 'g-why-more g-why-more-btn';
          more.textContent = `+${sorted.length - 8} more`;
          more.dataset.tipKey = 'graph.why_more';
          more.dataset.tipLive = `Show all ${sorted.length} ${label.toLowerCase()}`;
          more.addEventListener('click', () => {
            more.remove();
            renderChipRange(sorted.slice(8));
          });
          wrap.appendChild(more);
        }
        sec.append(hdr, wrap);
        whyBody.appendChild(sec);
      };
      addDirGroup('UPSTREAM IMPORTS', outList);
      addDirGroup('DOWNSTREAM DEPENDENTS', inList);
      if (onOpenSource) {
        const igTools = document.createElement('div');
        igTools.className = 'g-why-tools';
        const igSrc = document.createElement('button');
        igSrc.type = 'button';
        igSrc.className = 'g-why-tool-btn';
        igSrc.textContent = '⊢ ImportGraph.lean';
        igSrc.dataset.tipKey = 'graph.why_importgraph';
        igSrc.addEventListener('click', () => onOpenSource('ImportGraph', { repo: 'import-graph' }));
        const igGloss = document.createElement('button');
        igGloss.type = 'button';
        igGloss.className = 'g-why-tool-btn';
        igGloss.textContent = '? Import Graph Glossary';
        igGloss.dataset.tipKey = 'graph.why_glossary';
        igGloss.addEventListener('click', () => onOpenSource('glossary', { kind: 'glossary', term: 'import-graph' }));
        igTools.append(igSrc, igGloss);
        whyBody.appendChild(igTools);
      }
      whyBox.appendChild(whyBody);
      frag.appendChild(whyBox);
    }

    // Latest Colab profiler metrics for this module
    const cb = colabModStats.get(r.path);
    if (cb) {
      const cBox = document.createElement('div');
      cBox.className = 'g-mod-colab';
      cBox.dataset.tipKey = 'graph.mod_colab';
      cBox.textContent = buildText(cb);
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
        row.dataset.tipKey = 'graph.trace_mini';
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
        row.dataset.tipKey = 'graph.trace_mini';
        row.addEventListener('click', () => animateEventOnGraph(ev, { followCamera: false, paintCallout: true }));
        trBox.appendChild(row);
      }
      frag.appendChild(trBox);
    }

    // Action Buttons
    const actions = document.createElement('div');
    actions.className = 'g-mod-actions';
    if (onOpenSource) {
      const sbSrc = document.createElement('button');
      sbSrc.type = 'button';
      sbSrc.className = 'btn';
      sbSrc.textContent = 'SOURCE';
      sbSrc.dataset.tipKey = 'graph.mod_source';
      sbSrc.dataset.tipLive = r.path;
      sbSrc.addEventListener('click', () => onOpenSource(r.path));
      actions.appendChild(sbSrc);
    } else {
      const gh = document.createElement('a');
      gh.className = 'btn';
      gh.href = r.url;
      gh.target = '_blank';
      gh.rel = 'noopener';
      gh.textContent = 'SOURCE ↗';
      actions.appendChild(gh);
    }

    const proof = proofMap?.get(r.path);
    if (proof && onVerifyModule) {
      const vb = document.createElement('button');
      vb.type = 'button';
      vb.className = 'btn btn-verify';
      vb.textContent = `VERIFY KERNEL (${proof.key})`;
      vb.addEventListener('click', () => onVerifyModule(proof));
      actions.appendChild(vb);
    }
    if (onOpenDossier && !onRenderDossier) {
      const db = document.createElement('button');
      db.type = 'button';
      db.className = 'btn btn-verify';
      db.textContent = '3-ZONE DOSSIER';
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
    if (selectedId >= 0) {
      const clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'btn';
      clr.textContent = 'CLEAR';
      clr.addEventListener('click', () => {
        selectedId = -1;
        computeCone(-1);
        updateInspector(-1, null);
        updateBreadcrumbs();
      });
      actions.appendChild(clr);
    }

    frag.appendChild(actions);
    // Embed the full 3-Zone Module Dossier directly inside #graph-inspector (#7-#8)
    if (onRenderDossier) {
      const emb = document.createElement('div');
      emb.className = 'g-embedded-dossier';
      frag.appendChild(emb);
      inspectorEl.replaceChildren(frag);
      onRenderDossier(id, emb).catch(() => {});
    } else {
      inspectorEl.replaceChildren(frag);
    }
  }

  // Cached viewport + callout dimensions updated via ResizeObserver (ZERO getBoundingClientRect/offsetWidth in 240Hz rAF!)
  let cachedDims = { w: 1, h: 1, dpr: 1, cssW: 1, cssH: 1 };
  let cachedCalloutW = 300;
  let cachedCalloutH = 68;
  let paused = false;
  let rafId = 0;
  // The set-up waits for the GPU. A filter or a resize during that wait must not start the frame loop.
  let frameLoopReady = false;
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

  // When a docked drawer changes the width: close the Atlas if it opened by default and no longer fits (and reopen it
  // later), and re-center the graph unless the visitor has moved it, selected something or is following the build.
  function fitPane() {
    const w = cachedDims.cssW;
    if (w < 200 || w === lastPaneW) return;
    const first = lastPaneW === 0;
    lastPaneW = w;
    const near = (a, b) => Math.abs(a - b) < 0.002;
    const home = homeCam && (camTarget ? camTarget === homeCam : near(panX, homeCam.panX) && near(panY, homeCam.panY) && near(zoom, homeCam.zoom))
      && selectedId < 0 && drilledDomainAid < 0 && drilledSubSectorId < 0 && !followEnabled;
    if (atlasAuto && atlasOpen !== w > 1020) setAtlasOpen(w > 1020, false, false);
    if (home && !first) camTarget = defaultCameraForLayout(layoutMode);
    lastOverlayTs = 0;
    wakeGraph(400);
  }

  let canvasRO = null;
  let calloutRO = null;
  if (typeof ResizeObserver !== 'undefined') {
    canvasRO = new ResizeObserver(() => {
      if (paused) return;
      resizeCanvases();
      fitPane();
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
  window.addEventListener('resize', onWinResize, { passive: true, signal: sig });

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
    const id = graphWasm.pick_node(wx, wy, hitR);
    return id >= 0 && isHiddenBarrel(id) ? -1 : id;
  }

  function pickFrontierVirtual(clientX, clientY, radiusScale = 1) {
    if (!frontierVirtualByMod.size || deltaMilestone) return '';
    const { wx, wy } = screenToWorld(clientX, clientY);
    const hitR = (0.042 * radiusScale) / Math.max(0.35, zoom);
    const hitR2 = hitR * hitR;
    let bestMod = '';
    let bestD2 = hitR2;
    for (const [mod, v] of frontierVirtualByMod.entries()) {
      const [vx, vy] = computeVirtualPos(v);
      const dx = wx - vx;
      const dy = wy - vy;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD2) {
        bestD2 = d2;
        bestMod = mod;
      }
    }
    return bestMod;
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
  }, { signal: sig });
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
      const vHit = pickFrontierVirtual(e.clientX, e.clientY);
      if (vHit !== hoveredVirtualMod) {
        hoveredVirtualMod = vHit;
        lastOverlayTs = 0;
      }
      const hit = vHit ? -1 : pickNode(e.clientX, e.clientY);
      canvas.style.cursor = (vHit || hit >= 0) ? 'pointer' : 'grab';
      if (hit !== hoveredId) {
        hoveredId = hit;
        // O(deg) zero-drift hover 1-hop spotlight in graph.wasm (nodes stay rock-steady for clicking!)
        if (graphWasm.compute_hover_hood) {
          graphWasm.compute_hover_hood(selectedId < 0 ? hit : -1);
          for (let i = 0; i < nodeCount; i++) liveF32[i * 4 + 2] = hoverTagU8[i];
          liveDirty = true;
        }
        if (selectedId < 0 && !selectedVirtualMod) {
          rebuildParticles();
          updateInspector(hit, null);
        }
      }
    }
  }, { signal: sig });
  canvas.addEventListener('pointerleave', () => {
    if (hoveredVirtualMod) {
      hoveredVirtualMod = '';
      lastOverlayTs = 0;
    }
    if (hoveredId >= 0) {
      hoveredId = -1;
      if (graphWasm.compute_hover_hood) {
        graphWasm.compute_hover_hood(-1);
        for (let i = 0; i < nodeCount; i++) liveF32[i * 4 + 2] = 0;
        liveDirty = true;
      }
      if (selectedId < 0 && !selectedVirtualMod) {
        rebuildParticles();
        updateInspector(-1, null);
      }
    }
  }, { signal: sig });
  function releasePointer(e, allowClick) {
    if (allowClick && activePointers.size === 1 && dragging && !moved) {
      disableFollowOnUserInput();
      const rScale = e.pointerType === 'touch' ? 1.75 : 1;
      const vHit = pickFrontierVirtual(e.clientX, e.clientY, rScale);
      if (vHit) {
        updateVirtualInspector(vHit);
        updateBreadcrumbs();
        lastOverlayTs = 0;
      } else {
        selectedVirtualMod = '';
        const hit = pickNode(e.clientX, e.clientY, rScale);
        selectedId = hit;
        if (hit >= 0) {
          drilledDomainAid = areaIds[hit];
          const ssId = subSectorOfNode[hit];
          drilledSubSectorId = ssId < subSectorMeta.length && subSectorMeta[ssId]?.isSub ? ssId : -1;
        }
        const stats = computeCone(selectedId);
        updateInspector(selectedId, selectedId >= 0 ? stats : null);
        updateBreadcrumbs();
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
  canvas.addEventListener('pointerup', (e) => releasePointer(e, true), { signal: sig });
  canvas.addEventListener('pointercancel', (e) => releasePointer(e, false), { signal: sig });
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      disableFollowOnUserInput();
      const factor = e.deltaY > 0 ? 0.88 : 1.14;
      zoom = Math.max(0.4, Math.min(18, zoom * factor));
    },
    { passive: false, signal: sig }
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
    graphWasm.set_layout_mode(idx);
    graphWasm.compute_edge_bundles?.(idx);
    edgeCtrlDirty = true;
    homeDirty = true;
    layoutMoving = true;
    if (layoutGroupEl) {
      for (const b of layoutGroupEl.querySelectorAll('.fbtn')) {
        const on = b.dataset.layout === name;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    if (!followEnabled) {
      camTarget = defaultCameraForLayout(idx);
    }
    lastOverlayTs = 0;
  }

  function setWireMode(name) {
    const next = name === 'bundled' ? WIRE_BUNDLED : name === 'all' ? WIRE_ALL : WIRE_SMART;
    wireMode = next;
    if (wireGroupEl) {
      for (const b of wireGroupEl.querySelectorAll('.fbtn')) {
        const on = b.dataset.wires === name;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    lastOverlayTs = 0;
  }

  function setLiveFocus(enabled) {
    liveFocusEnabled = Boolean(enabled);
    if (liveFocusBtn) {
      liveFocusBtn.setAttribute('aria-pressed', liveFocusEnabled ? 'true' : 'false');
      liveFocusBtn.classList.toggle('active', liveFocusEnabled);
    }
    if (liveRailFocusBtn) {
      liveRailFocusBtn.setAttribute('aria-pressed', liveFocusEnabled ? 'true' : 'false');
    }
    lastOverlayTs = 0;
    notify3DDirty({ nodes: true });
  }

  function setSizeMetric(name) {
    const next =
      name === 'decls' ? SIZE_DECLS
        : name === 'hub' ? SIZE_HUB
          : name === 'cost' ? SIZE_COST
            : SIZE_LOC;
    sizeMode = next;
    computeNodeRadii(next);
    notify3DDirty({ nodes: true });
    if (sizeGroupEl) {
      for (const b of sizeGroupEl.querySelectorAll('.fbtn')) {
        const on = b.dataset.sizeMetric === name;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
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
      const glyph = document.createElement('span');
      glyph.className = `ghud-shape-glyph ${sm.cls}`.trim();
      glyph.textContent = sm.sym;
      const lbl = document.createElement('span');
      lbl.className = 'ghud-shape-lbl';
      lbl.textContent = sm.label;
      const cnt = document.createElement('span');
      cnt.className = 'ghud-shape-cnt';
      cnt.textContent = plain(shapeCount(sm.id));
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
                          : name === 'unification' ? LENS_UNIFICATION
                            : LENS_STATUS;
    if (lensMode === LENS_UNIFICATION) {
      ensurePciSimplexLoaded();
    }
    notify3DDirty({ nodes: true, trunks: true });
    if (lensGroupEl) {
      let activeLabel = name.toUpperCase();
      for (const b of lensGroupEl.querySelectorAll('.fbtn')) {
        const isAct = b.dataset.lens === name;
        b.classList.toggle('active', isAct);
        if (isAct) activeLabel = b.textContent.trim();
      }
      if (lensSelectBtn) lensSelectBtn.textContent = `LENS: ${activeLabel} ▾`;
    }
    if (hudColorHdrEl) {
      hudColorHdrEl.dataset.tipKey = 'graph.color_hdr';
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
                            ? (e4NodeIds.size > 0 ? 'COLOR · EMPIRICAL TIERS (E0..E4)' : 'COLOR · EMPIRICAL TIERS (E0..E3)')
                            : lensMode === LENS_UNIFICATION
                              ? 'COLOR · UNIFICATION SIMPLEX (GUT-PCI)'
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
                  ['c-sorry', '⬡', 'B3 verified', `${b3VerifiedIds.size || socCount(siliconDirectIds)} SoC Gold`],
                  ['c-pure', '●', 'proof cone', `${socCount(siliconConeIds)} upstream`],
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
                            ? (e4NodeIds.size > 0
                                ? [
                                    ['c-live', '◆', 'E4 raw-data', `${e4NodeIds.size} verified`],
                                    ['c-pure', '━', 'E3 kernel', `${e3NodeIds.size} discharged`],
                                    ['c-pillar', '┄', 'E2 linked', 'Validation/ match'],
                                    ['c-ax', '●', 'cit. defect', 'missing / bad DOI'],
                                  ]
                                : [
                                    ['c-pure', '━', 'E3 kernel', `${e3NodeIds.size} discharged`],
                                    ['c-pillar', '┄', 'E2 linked', 'Validation/ match'],
                                    ['c-live', '●', 'E1 indirect', 'sim / computation'],
                                    ['c-ax', '●', 'cit. defect', 'missing / bad DOI'],
                                  ])
                            : lensMode === LENS_UNIFICATION
                              ? [
                                  ['c-pci-crown', '◆', 'triadic nexus', pciCrownIds.size > 0 ? `${pciCrownIds.size} crowns` : 'P+C+I crown'],
                                  ['c-pci-p', '●', 'physics (P)', 'dynamics & field'],
                                  ['c-pci-c', '●', 'computation (C)', 'complexity & RTL'],
                                  ['c-pci-i', '●', 'information (I)', 'entropy & coding'],
                                ]
                              : [
                                ['c-pure', '●', 'pure', '0 local sorry/ax'],
                                ['c-sorry', '●', 'sorry / B3★', 'debt / Gold B3'],
                                ['c-ax', '●', 'axiom', 'custom axiom'],
                                ['c-live', '⬡', 'silicon / emp', e4NodeIds.size > 0 ? `${socCount(siliconDirectIds)} SoC · ${e4NodeIds.size} E4 · ${e3NodeIds.size} E3` : `${socCount(siliconDirectIds)} SoC · ${e3NodeIds.size} E3`],
                              ];
      const frag = document.createDocumentFragment();
      for (const [cls, sym, txt, sub] of items) {
        const sp = document.createElement('span');
        sp.className = 'ghud-leg-item';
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
    }, { signal: sig });
  }

  function setFollow(enabled) {
    followEnabled = Boolean(enabled);
    if (followBtn) followBtn.setAttribute('aria-pressed', followEnabled ? 'true' : 'false');
    if (followEnabled && activeCalloutEvent?.nodeId >= 0) {
      flyToNode(activeCalloutEvent.nodeId, 1.9, false);
    } else if (followEnabled && activeCalloutEvent?.virtualMod) {
      flyToVirtual(activeCalloutEvent.virtualMod, 1.9, false);
    }
  }

  let graphHybridMod = null;
  let graphHybridP = null;
  let searchModeLabel = '';
  function ensureGraphHybrid() {
    if (graphHybridMod) return Promise.resolve(graphHybridMod);
    graphHybridP ||= import(assetUrl('/search_concepts.js')).then((m) => {
      graphHybridMod = m;
      if (searchInput?.value?.trim()) runGraphSearch(false);
      return m;
    }).catch(() => { graphHybridP = null; return null; });
    return graphHybridP;
  }

  function runGraphSearch(flyToFirst = false) {
    const rawQ = (searchInput?.value || '').trim();
    const q = rawQ.toLowerCase();
    if (q.length > 0 && customIsolateSet) customIsolateSet = null;
    searchMatchMask.fill(0);
    searchMatches = [];
    searchModeLabel = '';
    if (q.length > 0) {
      if (!graphHybridMod && !graphHybridP) ensureGraphHybrid();
      const hq = graphHybridMod ? graphHybridMod.expandHybridQuery(rawQ) : { query: q, expanded: false, labels: [] };
      const matchFn = graphHybridMod?.matchesHybridText;
      const effQ = hq.query;
      const terms = effQ.toLowerCase().split(/\s+/).filter(Boolean);
      const runPass = (fuzzy) => {
        for (let i = 0; i < rows.length && i < nodeCount; i++) {
          if (isHiddenBarrel(i)) continue;
          const modTags = tagsByModId.get(i);
          const tagHay = modTags ? modTags.map((t) => `${t.id} ${t.label} ${t.group} ${t.tier}`).join(' ') : '';
          const silMeta = siliconMap?.get(rows[i].path);
          const silHay = silMeta ? `silicon soc rtl ${silMeta.block} ${silMeta.label}` : '';
          const hay = `${rows[i].path} ${rows[i].desc} ${tagHay} ${silHay}`.toLowerCase();
          const ok = matchFn ? matchFn(hay, effQ, fuzzy) : terms.every((t) => hay.includes(t));
          if (ok) {
            searchMatchMask[i] = 1;
            searchMatches.push(i);
          }
        }
      };
      runPass(false);
      if (searchMatches.length === 0 && matchFn && q.length >= 4) {
        runPass(true);
        if (searchMatches.length > 0) searchModeLabel = '≈ fuzzy';
      } else if (hq.expanded && hq.labels.length && searchMatches.length > 0) {
        searchModeLabel = `~ ${hq.labels[0]}`;
      }
    }
    refreshFlagBits();
    if (flyToFirst && searchMatches.length > 0) {
      if (searchMatches.length > 1 && searchMatches.length <= 120) frameNodeIdSet(new Set(searchMatches));
      else flyToNode(searchMatches[0], 2.5, true);
    }
  }

  // =========================================================================
  // Tau-Ceti-Inspired Atlas Drawer, Breadcrumbs, Session Horizon & Zoom Controls
  // =========================================================================
  function updateBreadcrumbs() {
    if (!crumbEl) return;
    const frag = document.createDocumentFragment();
    const hasDrill = drilledDomainAid >= 0 || drilledSubSectorId >= 0 || selectedId >= 0;
    const rootBtn = document.createElement('button');
    rootBtn.type = 'button';
    rootBtn.className = `gctx-crumb-btn${!hasDrill ? ' is-cur' : ''}`;
    rootBtn.dataset.crumb = 'root';
    rootBtn.textContent = 'Atlas';
    rootBtn.addEventListener('click', () => exitDrillToAtlas());
    frag.appendChild(rootBtn);

    const activeAid =
      selectedId >= 0
        ? areaIds[selectedId]
        : drilledDomainAid >= 0
          ? drilledDomainAid
          : drilledSubSectorId >= 0 && subSectorMeta[drilledSubSectorId]
            ? subSectorMeta[drilledSubSectorId].aid
            : -1;
    const domSec = activeAid >= 0 ? areaSectorLabels.find((s) => s.aid === activeAid) : null;
    if (domSec) {
      const sep1 = document.createElement('span');
      sep1.className = 'gctx-crumb-sep';
      sep1.textContent = '›';
      const dBtn = document.createElement('button');
      dBtn.type = 'button';
      dBtn.className = `gctx-crumb-btn${drilledSubSectorId < 0 && selectedId < 0 ? ' is-cur' : ''}`;
      dBtn.textContent = domSec.title;
      dBtn.addEventListener('click', () => drillToDomain(domSec.aid));
      frag.append(sep1, dBtn);
    }

    const activeSubId =
      selectedId >= 0
        ? (subSectorOfNode[selectedId] < subSectorMeta.length && subSectorMeta[subSectorOfNode[selectedId]]?.isSub
            ? subSectorOfNode[selectedId]
            : -1)
        : drilledSubSectorId >= 0
          ? drilledSubSectorId
          : -1;
    const subSec = activeSubId >= 0 ? subSectorMeta[activeSubId] : null;
    if (subSec && subSec.isSub) {
      const sep2 = document.createElement('span');
      sep2.className = 'gctx-crumb-sep';
      sep2.textContent = '›';
      const sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = `gctx-crumb-btn${selectedId < 0 ? ' is-cur' : ''}`;
      sBtn.textContent = subSec.title;
      sBtn.addEventListener('click', () => drillToSubSector(subSec.id));
      frag.append(sep2, sBtn);
    }

    if (selectedId >= 0 && rows[selectedId]) {
      const sep3 = document.createElement('span');
      sep3.className = 'gctx-crumb-sep';
      sep3.textContent = '›';
      const mBtn = document.createElement('button');
      mBtn.type = 'button';
      mBtn.className = 'gctx-crumb-btn is-cur';
      const mTags = tagsByModId.get(selectedId);
      mBtn.textContent = mTags?.length ? mTags[0].label : shortModName(rows[selectedId].path);
      mBtn.addEventListener('click', () => flyToNode(selectedId, Math.max(zoom, 2.5), true));
      frag.append(sep3, mBtn);
    }
    crumbEl.replaceChildren(frag);

    if (backBtn) {
      backBtn.hidden = !hasDrill;
      if (selectedId >= 0 && subSec?.isSub) {
        backBtn.textContent = `← ${subSec.title.slice(0, 18).trim()}`;
      } else if (selectedId >= 0 && domSec) {
        backBtn.textContent = `← ${domSec.title.slice(0, 18).trim()}`;
      } else if (drilledSubSectorId >= 0 && domSec) {
        backBtn.textContent = `← ${domSec.title.slice(0, 18).trim()}`;
      } else {
        backBtn.textContent = '← Atlas';
      }
    }
    syncAtlasActiveRow();
  }

  function exitDrillToAtlas() {
    drilledDomainAid = -1;
    drilledSubSectorId = -1;
    selectedId = -1;
    selectedVirtualMod = '';
    activeGroupFilter = '';
    if (groupSelectEl) groupSelectEl.value = '';
    computeCone(-1);
    updateInspector(-1, null);
    refreshFlagBits();
    camTarget = defaultCameraForLayout(layoutMode);
    updateBreadcrumbs();
    lastOverlayTs = 0;
    wakeGraph(900);
  }

  function drillToDomain(aid) {
    const sec = areaSectorLabels.find((s) => s.aid === aid);
    if (!sec) return;
    disableFollowOnUserInput();
    drilledDomainAid = aid;
    drilledSubSectorId = -1;
    selectedId = -1;
    selectedVirtualMod = '';
    computeCone(-1);
    updateInspector(-1, null);
    if (layoutMode !== LAYOUT_RADIAL) setLayout('radial');
    frameNodeIdSet(new Set(sec.memberIds));
    updateBreadcrumbs();
    lastOverlayTs = 0;
    wakeGraph(900);
  }

  function drillToSubSector(sid) {
    const ss = subSectorMeta[sid];
    if (!ss) return;
    disableFollowOnUserInput();
    drilledDomainAid = ss.aid;
    drilledSubSectorId = sid;
    selectedId = -1;
    selectedVirtualMod = '';
    computeCone(-1);
    updateInspector(-1, null);
    if (layoutMode !== LAYOUT_RADIAL) setLayout('radial');
    frameNodeIdSet(new Set(ss.memberIds));
    updateBreadcrumbs();
    lastOverlayTs = 0;
    wakeGraph(900);
  }

  function syncAtlasActiveRow() {
    if (!atlasTreeEl) return;
    for (const row of atlasTreeEl.querySelectorAll('.gatlas-row')) {
      const rAid = row.dataset.aid != null ? Number(row.dataset.aid) : -1;
      const rSid = row.dataset.sid != null ? Number(row.dataset.sid) : -1;
      const active =
        (rSid >= 0 && rSid === drilledSubSectorId) ||
        (rSid < 0 && rAid >= 0 && rAid === drilledDomainAid && drilledSubSectorId < 0);
      row.classList.toggle('is-active', active);
    }
    for (const domEl of atlasTreeEl.querySelectorAll('.gatlas-dom')) {
      const dAid = Number(domEl.dataset.aid ?? -1);
      if (dAid === drilledDomainAid && dAid >= 0) domEl.classList.add('is-open');
    }
  }

  function renderAtlasDrawer() {
    if (atlasPctEl) atlasPctEl.textContent = `${purePct}%`;
    if (atlasBarFillEl) atlasBarFillEl.style.width = `${Math.max(0, Math.min(100, Number(purePct) || 0))}%`;
    renderFreshnessPill();
    if (!atlasTreeEl) return;
    const frag = document.createDocumentFragment();
    for (const sec of areaSectorLabels) {
      const domWrap = document.createElement('div');
      domWrap.className = 'gatlas-dom';
      domWrap.dataset.aid = String(sec.aid);

      const rowBtn = document.createElement('button');
      rowBtn.type = 'button';
      rowBtn.className = 'gatlas-row';
      rowBtn.dataset.aid = String(sec.aid);
      rowBtn.dataset.tipKey = 'graph.atlas_item';
      rowBtn.dataset.tipLive = `${sec.title} (${sec.count} modules · ${sec.purePct}% local pure)`;

      const caret = document.createElement('span');
      caret.className = 'gatlas-caret';
      caret.textContent = sec.hasSubs ? '▸' : '·';
      const nm = document.createElement('span');
      nm.className = 'gatlas-nm';
      nm.textContent = sec.title;
      const pip = document.createElement('span');
      pip.className = 'gatlas-pip';
      const pipFill = document.createElement('span');
      pipFill.className = 'gatlas-pip-fill';
      pipFill.style.width = `${sec.purePct}%`;
      pip.appendChild(pipFill);
      const cnt = document.createElement('span');
      cnt.className = 'gatlas-cnt';
      cnt.textContent = String(sec.count);
      rowBtn.append(caret, nm, pip, cnt);

      rowBtn.addEventListener('pointerenter', () => {
        hoveredSectorAid = sec.aid;
        hoveredSubSectorId = -1;
        lastOverlayTs = 0;
        wakeGraph(350);
      });
      rowBtn.addEventListener('pointerleave', () => {
        if (hoveredSectorAid === sec.aid) {
          hoveredSectorAid = -1;
          lastOverlayTs = 0;
          wakeGraph(350);
        }
      });
      rowBtn.addEventListener('click', () => {
        if (sec.hasSubs) domWrap.classList.toggle('is-open');
        drillToDomain(sec.aid);
      });
      domWrap.appendChild(rowBtn);

      if (sec.hasSubs && sec.subs?.length) {
        const subBox = document.createElement('div');
        subBox.className = 'gatlas-subs';
        for (const ss of sec.subs) {
          const sBtn = document.createElement('button');
          sBtn.type = 'button';
          sBtn.className = 'gatlas-row gatlas-sub-row';
          sBtn.dataset.aid = String(sec.aid);
          sBtn.dataset.sid = String(ss.id);
          sBtn.dataset.tipKey = 'graph.atlas_item';
          sBtn.dataset.tipLive = `${ss.title} · ${ss.key} (${ss.count} modules · ${ss.purePct}% pure)`;
          const sNm = document.createElement('span');
          sNm.className = 'gatlas-nm';
          sNm.textContent = ss.title;
          const sCnt = document.createElement('span');
          sCnt.className = 'gatlas-cnt';
          sCnt.textContent = String(ss.count);
          sBtn.append(sNm, sCnt);
          sBtn.addEventListener('pointerenter', () => {
            hoveredSectorAid = sec.aid;
            hoveredSubSectorId = ss.id;
            lastOverlayTs = 0;
            wakeGraph(350);
          });
          sBtn.addEventListener('pointerleave', () => {
            if (hoveredSubSectorId === ss.id) {
              hoveredSubSectorId = -1;
              hoveredSectorAid = -1;
              lastOverlayTs = 0;
              wakeGraph(350);
            }
          });
          sBtn.addEventListener('click', () => drillToSubSector(ss.id));
          subBox.appendChild(sBtn);
        }
        domWrap.appendChild(subBox);
      }
      frag.appendChild(domWrap);
    }
    atlasTreeEl.replaceChildren(frag);
    syncAtlasActiveRow();
  }

  function setAtlasOpen(nextOpen, persist = false, recenter = true) {
    const prev = atlasOpen;
    atlasOpen = Boolean(nextOpen);
    if (atlasDrawerEl) atlasDrawerEl.hidden = !atlasOpen;
    if (stageEl) stageEl.classList.toggle('has-atlas', atlasOpen);
    if (atlasToggleBtn) {
      atlasToggleBtn.setAttribute('aria-expanded', atlasOpen ? 'true' : 'false');
      atlasToggleBtn.classList.toggle('active', atlasOpen);
    }
    if (persist) {
      atlasAuto = false;
      try { localStorage.setItem('ppl_graph_atlas_open', atlasOpen ? '1' : '0'); } catch (_) {}
    }
    if (recenter && prev !== atlasOpen && selectedId < 0 && drilledDomainAid < 0 && drilledSubSectorId < 0 && !followEnabled) {
      camTarget = defaultCameraForLayout(layoutMode);
    }
    lastOverlayTs = 0;
    wakeGraph(400);
  }

  function recomputeSessionProjection() {
    traceTimeline.length = 0;
    seenSeqs.clear();
    tracesByModId.clear();
    tracesByVirtualMod.clear();
    sessionLiveById.clear();
    frontierVirtualByMod.clear();
    virtualLeafToPath.clear();
    recentFocusRing.length = 0;
    lastFocusTarget = { id: -1, virtualMod: '' };
    liveTacticCounts.clear();
    for (const k of Object.keys(liveOpCounts)) liveOpCounts[k] = 0;
    latestExpeditionHeadline = null;
    nodeHeat.fill(0);
    liveF32.fill(0);
    for (let i = 0; i < nodeCount; i++) stateF32[i * 4 + 3] = 0;
    replayCursor = -1;
    lastTraceNode = -1;
    lastTraceVirt = '';

    if (rawActiveByMod.size > 0) {
      ingestActiveModules([...rawActiveByMod.values()], { triggerImpulses: false, skipRawStore: true });
    }
    if (rawLatestBuild) {
      ingestBuildSnapshot(rawLatestBuild, { skipRawStore: true });
    }
    if (rawTraceEvents.length > 0) {
      ingestTraceEvents(rawTraceEvents, 'hello', lastSessionObj, { skipRawStore: true });
    }
    stateDirty = true;
    liveDirty = true;
    epistDirty = true;
    renderFreshnessPill();
    renderLiveSignalRail();
    rebuildParticles();
    syncScrubberUi();
    lastOverlayTs = 0;
    wakeGraph(600);
  }

  function setHorizon(mode) {
    const next = mode === '24h' ? '24h' : mode === 'commit' ? 'commit' : 'session';
    horizonMode = next;
    if (horizonGroupEl) {
      for (const b of horizonGroupEl.querySelectorAll('.fbtn')) {
        const on = b.dataset.horizon === next;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    recomputeSessionProjection();
  }

  if (atlasToggleBtn) {
    atlasToggleBtn.addEventListener('click', () => setAtlasOpen(!atlasOpen, true), { signal: sig });
  }
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      if (selectedId >= 0) {
        selectedId = -1;
        computeCone(-1);
        updateInspector(-1, null);
        if (drilledSubSectorId >= 0) drillToSubSector(drilledSubSectorId);
        else if (drilledDomainAid >= 0) drillToDomain(drilledDomainAid);
        else exitDrillToAtlas();
      } else if (drilledSubSectorId >= 0 && drilledDomainAid >= 0) {
        drillToDomain(drilledDomainAid);
      } else {
        exitDrillToAtlas();
      }
    }, { signal: sig });
  }
  if (horizonGroupEl) {
    horizonGroupEl.addEventListener('click', (e) => {
      const b = e.target.closest('.fbtn');
      if (b?.dataset.horizon) setHorizon(b.dataset.horizon);
    }, { signal: sig });
  }
  if (zoomInBtn) {
    zoomInBtn.addEventListener('click', () => {
      if (graph3d?.isActive()) {
        graph3d.zoomStep(0.76);
        return;
      }
      disableFollowOnUserInput();
      camTarget = { panX, panY, zoom: Math.min(18, zoom * 1.38) };
      wakeGraph(700);
    }, { signal: sig });
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener('click', () => {
      if (graph3d?.isActive()) {
        graph3d.zoomStep(1.32);
        return;
      }
      disableFollowOnUserInput();
      camTarget = { panX, panY, zoom: Math.max(0.35, zoom / 1.38) };
      wakeGraph(700);
    }, { signal: sig });
  }
  if (zoomFitBtn) {
    zoomFitBtn.addEventListener('click', () => {
      if (graph3d?.isActive()) {
        graph3d.resetCamera();
        return;
      }
      exitDrillToAtlas();
    }, { signal: sig });
  }
  const onGraphKeyDown = (e) => {
    if (paused || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
    if (e.key === 'b' || e.key === 'B') {
      e.preventDefault();
      setAtlasOpen(!atlasOpen, true);
    }
  };
  document.addEventListener('keydown', onGraphKeyDown, { signal: sig });

  // Populate Group View selector (domain clusters + PP-XXXX Pillars)
  if (groupSelectEl) {
    const opts = document.createDocumentFragment();
    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = `ALL GROUPS (${nodeCount - barrelIds.size})`;
    opts.appendChild(allOpt);
    const pilOpt = document.createElement('option');
    pilOpt.value = 'pillars';
    pilOpt.textContent = `PP-XXXX Pillars (${fig(allTags && pillarIds.size)})`;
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
    }, { signal: sig });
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
    }, { signal: sig });
  }

  if (layoutGroupEl) {
    layoutGroupEl.addEventListener('click', (e) => {
      const b = e.target.closest('.fbtn');
      if (b?.dataset.layout) setLayout(b.dataset.layout);
    }, { signal: sig });
  }
  if (lensSelectBtn && lensGroupEl) {
    lensSelectBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = lensGroupEl.hidden;
      lensGroupEl.hidden = !open;
      lensSelectBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }, { signal: sig });
    document.addEventListener('click', (e) => {
      if (!lensGroupEl.hidden && !e.target.closest('.g-lens-menu-wrap')) {
        lensGroupEl.hidden = true;
        lensSelectBtn.setAttribute('aria-expanded', 'false');
      }
    }, { signal: sig });
  }
  if (lensGroupEl) {
    lensGroupEl.addEventListener('click', (e) => {
      const b = e.target.closest('.fbtn');
      if (b?.dataset.lens) {
        setLens(b.dataset.lens);
        lensGroupEl.hidden = true;
        lensSelectBtn?.setAttribute('aria-expanded', 'false');
      }
    }, { signal: sig });
  }
  if (sizeGroupEl) {
    sizeGroupEl.addEventListener('click', (e) => {
      const b = e.target.closest('.fbtn');
      if (b?.dataset.sizeMetric) setSizeMetric(b.dataset.sizeMetric);
    }, { signal: sig });
  }
  if (wireGroupEl) {
    wireGroupEl.addEventListener('click', (e) => {
      const b = e.target.closest('.fbtn');
      if (b?.dataset.wires) setWireMode(b.dataset.wires);
    }, { signal: sig });
  }
  if (liveFocusBtn) {
    liveFocusBtn.addEventListener('click', () => setLiveFocus(!liveFocusEnabled), { signal: sig });
  }
  if (liveRailFocusBtn) {
    liveRailFocusBtn.addEventListener('click', () => setLiveFocus(!liveFocusEnabled), { signal: sig });
  }
  if (moreBtn && barEl) {
    moreBtn.addEventListener('click', () => {
      const open = barEl.classList.toggle('is-expanded');
      moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }, { signal: sig });
  }
  if (followBtn) {
    followBtn.addEventListener('click', () => setFollow(!followEnabled), { signal: sig });
  }
  if (candidatesBtn) {
    candidatesBtn.addEventListener('click', () => {
      showCandidates = !showCandidates;
      candidatesBtn.setAttribute('aria-pressed', showCandidates ? 'true' : 'false');
      candidatesBtn.classList.toggle('active', showCandidates);
      lastOverlayTs = 0;
    }, { signal: sig });
  }
  let pcisBytes = null;
  let pcisPromise = null;
  const pciCrownIds = new Set();

  async function ensurePciSimplexLoaded() {
    if (pcisBytes) return pcisBytes;
    if (pcisPromise) return pcisPromise;
    pcisPromise = (async () => {
      for (const path of ['/pci-simplex.bin', '/data/pci-simplex.bin']) {
        try {
          const resp = await fetch(assetUrl(path));
          if (!resp.ok) continue;
          const buf = new Uint8Array(await resp.arrayBuffer());
          if (
            buf.length < 8 ||
            buf[0] !== 0x50 ||
            buf[1] !== 0x43 ||
            buf[2] !== 0x49 ||
            buf[3] !== 0x53 ||
            buf[4] !== 1
          ) {
            continue;
          }
          const count = Math.min(nodeCount, Math.floor((buf.length - 8) / 4));
          pciCrownIds.clear();
          for (let i = 0; i < count; i++) {
            const off = 8 + i * 4;
            const wp6 = buf[off] >> 2;
            const wc6 = buf[off + 1] >> 2;
            const wi6 = buf[off + 2] >> 2;
            const rp = buf[off + 3];
            const crown = (rp >> 3) & 1;
            const roleIdx = rp & 7;
            const role2 = crown ? 3 : roleIdx > 0 ? 2 : 1;
            if (crown) pciCrownIds.add(i);
            const low4 = Math.round(extMetaF32[i * 4 + 3]) & 0x0f;
            extMetaF32[i * 4 + 3] = low4 | (wp6 << 4) | (wc6 << 10) | (wi6 << 16) | (role2 << 22);
          }
          pcisBytes = buf;
          if (gpuCtx?.extMetaBuf) {
            gpuCtx.device.queue.writeBuffer(gpuCtx.extMetaBuf, 0, extMetaF32);
          }
          if (lensMode === LENS_UNIFICATION) setLens('unification');
          lastOverlayTs = 0;
          wakeGraph(600);
          return buf;
        } catch (_) {
          // try fallback path
        }
      }
      return null;
    })();
    return pcisPromise;
  }

  let toursDoc = null;
  let toursPromise = null;
  let activeTourIdx = -1;
  let activeTourStopIdx = 0;

  async function ensureToursLoaded() {
    if (toursDoc) return toursDoc;
    if (toursPromise) return toursPromise;
    toursPromise = (async () => {
      try {
        const resp = await fetch(assetUrl('/data/tours.json'));
        if (!resp.ok) return null;
        const data = await resp.json();
        if (data && Array.isArray(data.tours) && data.tours.length > 0) {
          toursDoc = data;
          return data;
        }
      } catch (_) {
        // graceful offline fallback
      }
      return null;
    })();
    return toursPromise;
  }

  function syncTourButtonsState() {
    const active = activeTourIdx >= 0 && Boolean(toursDoc?.tours?.[activeTourIdx]);
    if (toursBtn) {
      toursBtn.setAttribute('aria-pressed', active ? 'true' : 'false');
      toursBtn.classList.toggle('active', active);
    }
    if (tourBarEl) {
      tourBarEl.hidden = !active;
    }
  }

  function clearTourMode() {
    activeTourIdx = -1;
    activeTourStopIdx = 0;
    syncTourButtonsState();
    if (tourBarEl) tourBarEl.replaceChildren();
    lastOverlayTs = 0;
    wakeGraph(400);
  }

  function renderTourBar() {
    syncTourButtonsState();
    if (!tourBarEl || activeTourIdx < 0 || !toursDoc?.tours?.[activeTourIdx]) return;
    const tours = toursDoc.tours;
    const tour = tours[activeTourIdx];
    const stops = Array.isArray(tour.stops) ? tour.stops : [];
    const stop = stops[activeTourStopIdx] || stops[0] || null;
    const stopNodeId = stop?.module ? resolveModuleId(stop.module) : -1;

    const topRow = document.createElement('div');
    topRow.className = 'gtb-top';

    const tourGroup = document.createElement('div');
    tourGroup.className = 'gtb-tours flag-group g-seg';
    tourGroup.setAttribute('role', 'group');
    tourGroup.setAttribute('aria-label', 'Select Guided Unification Curriculum Tour');
    for (let ti = 0; ti < tours.length; ti++) {
      const t = tours[ti];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `fbtn${ti === activeTourIdx ? ' active' : ''}`;
      b.textContent = t.short_label || `TOUR ${ti + 1}`;
      b.dataset.tipKey = 'graph.tour_tab';
      b.dataset.tipLive = t.title || t.short_label || '';
      b.addEventListener('click', () => selectTourStop(ti, 0, true));
      tourGroup.appendChild(b);
    }

    const stopGroup = document.createElement('div');
    stopGroup.className = 'gtb-stops flag-group g-seg';
    stopGroup.setAttribute('role', 'group');
    stopGroup.setAttribute('aria-label', 'Tour Stops');
    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'fbtn';
    prevBtn.textContent = '◀ PREV';
    prevBtn.dataset.tipKey = 'graph.tour_prev';
    prevBtn.disabled = activeTourStopIdx <= 0;
    prevBtn.addEventListener('click', () => {
      if (activeTourStopIdx > 0) selectTourStop(activeTourIdx, activeTourStopIdx - 1, false);
    });
    stopGroup.appendChild(prevBtn);

    for (let si = 0; si < stops.length; si++) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = `fbtn${si === activeTourStopIdx ? ' active' : ''}`;
      sb.textContent = String(si + 1);
      sb.dataset.tipKey = 'graph.tour_stop';
      sb.dataset.tipLive = `${stops[si].headline || stops[si].module}`;
      sb.addEventListener('click', () => selectTourStop(activeTourIdx, si, false));
      stopGroup.appendChild(sb);
    }

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'fbtn';
    nextBtn.textContent = 'NEXT ▶';
    nextBtn.dataset.tipKey = 'graph.tour_next';
    nextBtn.disabled = activeTourStopIdx >= stops.length - 1;
    nextBtn.addEventListener('click', () => {
      if (activeTourStopIdx < stops.length - 1) selectTourStop(activeTourIdx, activeTourStopIdx + 1, false);
    });
    stopGroup.appendChild(nextBtn);

    const actGroup = document.createElement('div');
    actGroup.className = 'gtb-acts';
    if (stopNodeId >= 0 && onOpenDossier) {
      const dosBtn = document.createElement('button');
      dosBtn.type = 'button';
      dosBtn.className = 'btn btn-xs btn-verify';
      dosBtn.textContent = 'DOSSIER ⊢';
      dosBtn.dataset.tipKey = 'graph.tour_dossier';
      dosBtn.addEventListener('click', () => onOpenDossier(stopNodeId));
      actGroup.appendChild(dosBtn);
    }
    if (stop?.module && onOpenSource) {
      const srcBtn = document.createElement('button');
      srcBtn.type = 'button';
      srcBtn.className = 'btn btn-xs';
      srcBtn.textContent = 'SOURCE ↗';
      srcBtn.dataset.tipKey = 'graph.tour_source';
      srcBtn.addEventListener('click', () => onOpenSource(stop.module));
      actGroup.appendChild(srcBtn);
    }
    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'btn btn-xs';
    exitBtn.textContent = 'EXIT TOUR';
    exitBtn.dataset.tipKey = 'graph.tour_exit';
    exitBtn.addEventListener('click', () => clearTourMode());
    actGroup.appendChild(exitBtn);

    topRow.append(tourGroup, stopGroup, actGroup);

    const bodyRow = document.createElement('div');
    bodyRow.className = 'gtb-body';
    const titleEl = document.createElement('span');
    titleEl.className = 'gtb-title';
    titleEl.textContent = stop
      ? `[${activeTourStopIdx + 1}/${stops.length}] ${stop.headline || stop.module} · ${stop.module}`
      : tour.title || '';
    const noteEl = document.createElement('span');
    noteEl.className = 'gtb-note';
    noteEl.textContent = stop?.note || tour.title || '';
    bodyRow.append(titleEl, noteEl);

    const progHost = document.createElement('div');
    progHost.className = 'gtb-prog-host';
    import(assetUrl('./viz_kit.js'))
      .then((vk) => {
        if (!vk || !stops.length) return;
        const pct = Math.round(((activeTourStopIdx + 1) / stops.length) * 100);
        progHost.replaceChildren(vk.buildProgressBarSvg(pct, 'neon', `Tour stop ${activeTourStopIdx + 1} of ${stops.length}`));
      })
      .catch(() => {});

    tourBarEl.replaceChildren(topRow, progHost, bodyRow);
  }

  function selectTourStop(tourIdx, stopIdx, switchLens = false) {
    if (!toursDoc?.tours?.[tourIdx]) return;
    activeTourIdx = tourIdx;
    const tour = toursDoc.tours[tourIdx];
    const stops = Array.isArray(tour.stops) ? tour.stops : [];
    activeTourStopIdx = Math.max(0, Math.min(stops.length - 1, stopIdx));
    if (switchLens && tour.lens) {
      setLens(tour.lens);
    }
    const stop = stops[activeTourStopIdx];
    if (stop?.module) {
      const id = resolveModuleId(stop.module);
      if (id >= 0) {
        flyToNode(id, 2.7, true);
      }
    }
    renderTourBar();
    wakeGraph(1000);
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
    }, { signal: sig });
  }
  if (deltaExitBtn) {
    deltaExitBtn.addEventListener('click', () => clearDeltaMode(), { signal: sig });
  }
  if (toursBtn) {
    toursBtn.addEventListener('click', async () => {
      if (activeTourIdx >= 0) {
        clearTourMode();
        return;
      }
      const doc = await ensureToursLoaded();
      if (doc?.tours?.length) {
        selectTourStop(0, 0, true);
      }
    }, { signal: sig });
  }
  if (searchInput) {
    searchInput.addEventListener('input', () => runGraphSearch(false), { signal: sig });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runGraphSearch(true);
      } else if (e.key === 'Escape') {
        searchInput.value = '';
        runGraphSearch(false);
        searchInput.blur();
      }
    }, { signal: sig });
  }
  if (callCloseBtn && calloutEl) {
    callCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      calloutDismissed = true;
      calloutEl.hidden = true;
    }, { signal: sig });
  }
  if (calloutEl) {
    calloutEl.addEventListener('click', () => {
      if (activeCalloutEvent?.nodeId >= 0) {
        flyToNode(activeCalloutEvent.nodeId, 2.4, true);
      } else if (activeCalloutEvent?.virtualMod) {
        flyToVirtual(activeCalloutEvent.virtualMod, 2.4, true);
      }
    }, { signal: sig });
  }
  if (scrubPlayBtn) {
    scrubPlayBtn.addEventListener('click', () => {
      if (!traceTimeline.length) return;
      isPlaying = !isPlaying;
      if (isPlaying && replayCursor >= traceTimeline.length - 1) {
        replayCursor = -1;
        traceArcs.length = 0;
        lastTraceNode = -1;
        lastTraceVirt = '';
      }
      lastReplayStepTs = performance.now();
      syncScrubberUi();
    }, { signal: sig });
  }
  if (scrubSpeedBtn) {
    scrubSpeedBtn.addEventListener('click', () => {
      speedIdx = (speedIdx + 1) % SPEEDS.length;
      syncScrubberUi();
    }, { signal: sig });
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
      lastTraceVirt = '';
      const start = Math.max(0, idx - 16);
      for (let k = start; k <= idx; k++) {
        const item = traceTimeline[k];
        const ev = item?.ev || item;
        animateEventOnGraph(ev, { followCamera: k === idx && followEnabled, paintCallout: k === idx, resolved: item?.resolved || null });
      }
      syncScrubberUi();
    }, { signal: sig });
  }
  if (scrubLiveBtn) {
    scrubLiveBtn.addEventListener('click', () => {
      isPlaying = false;
      if (traceTimeline.length) {
        replayCursor = traceTimeline.length - 1;
        const item = traceTimeline[replayCursor];
        animateEventOnGraph(item?.ev || item, { followCamera: followEnabled, paintCallout: true, resolved: item?.resolved || null });
      }
      syncScrubberUi();
    }, { signal: sig });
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
        device.lost?.then((info) => {
          if (info?.reason === 'destroyed') return;
          console.warn('WebGPU device lost:', info?.message || info?.reason || 'unknown');
          gpuCtx = null;
          backendName = '2D Canvas Fallback';
        }).catch(() => {});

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

        const liveBuf = device.createBuffer({
          size: liveF32.byteLength,
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(liveBuf, 0, liveF32);
        liveDirty = false;

        const edgeCtrlBuf = device.createBuffer({
          size: Math.max(16, edgeCtrlF32.byteLength),
          usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(edgeCtrlBuf, 0, edgeCtrlF32);
        edgeCtrlDirty = false;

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
        const blurDirHBuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        const blurDirVBuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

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
            { binding: 4, resource: { buffer: liveBuf } },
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
        const blendAdd = {
          color: { srcFactor: 'src-alpha', dstFactor: 'one', operation: 'add' },
          alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
        };
        const blendCompAdd = {
          color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
          alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' },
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
            { binding: 7, resource: { buffer: edgeCtrlBuf } },
            { binding: 8, resource: { buffer: liveBuf } },
          ],
        });

        const pRendMod = device.createShaderModule({ code: PARTICLE_RENDER_WGSL });
        const pRendErr = (await pRendMod.getCompilationInfo()).messages.find((m) => m.type === 'error');
        if (pRendErr) throw new Error(`WGSL particle render error: ${pRendErr.message}`);
        const pRendPipe = await device.createRenderPipelineAsync({
          layout: 'auto',
          vertex: { module: pRendMod, entryPoint: 'vs' },
          fragment: { module: pRendMod, entryPoint: 'fs', targets: [{ format, blend: blendAdd }] },
          primitive: { topology: 'triangle-list' },
        });
        const pRendBG = device.createBindGroup({
          layout: pRendPipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: nodeBuf } },
            { binding: 1, resource: { buffer: edgeBuf } },
            { binding: 2, resource: { buffer: particleBuf } },
            { binding: 3, resource: { buffer: viewBuf } },
            { binding: 4, resource: { buffer: edgeCtrlBuf } },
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
            { binding: 7, resource: { buffer: liveBuf } },
          ],
        });

        // Restrained Half-Res Separable OLED HDR Bloom Pipeline (gracefully optional)
        let bloom = null;
        try {
          const bloomFormat = 'rgba8unorm';
          const glowMod = device.createShaderModule({ code: GLOW_NODE_WGSL });
          const blurMod = device.createShaderModule({ code: BLOOM_BLUR_WGSL });
          const compMod = device.createShaderModule({ code: BLOOM_COMP_WGSL });
          const [ge, be, ce] = await Promise.all([
            glowMod.getCompilationInfo(),
            blurMod.getCompilationInfo(),
            compMod.getCompilationInfo(),
          ]);
          if (
            !ge.messages.some((m) => m.type === 'error') &&
            !be.messages.some((m) => m.type === 'error') &&
            !ce.messages.some((m) => m.type === 'error')
          ) {
            const glowPipe = await device.createRenderPipelineAsync({
              layout: 'auto',
              vertex: { module: glowMod, entryPoint: 'vs' },
              fragment: { module: glowMod, entryPoint: 'fs', targets: [{ format: bloomFormat, blend: blendAdd }] },
              primitive: { topology: 'triangle-list' },
            });
            const pBloomPipe = await device.createRenderPipelineAsync({
              layout: 'auto',
              vertex: { module: pRendMod, entryPoint: 'vs' },
              fragment: { module: pRendMod, entryPoint: 'fs', targets: [{ format: bloomFormat, blend: blendAdd }] },
              primitive: { topology: 'triangle-list' },
            });
            const blurPipe = await device.createRenderPipelineAsync({
              layout: 'auto',
              vertex: { module: blurMod, entryPoint: 'vs' },
              fragment: { module: blurMod, entryPoint: 'fs', targets: [{ format: bloomFormat }] },
              primitive: { topology: 'triangle-list' },
            });
            const compPipe = await device.createRenderPipelineAsync({
              layout: 'auto',
              vertex: { module: compMod, entryPoint: 'vs' },
              fragment: { module: compMod, entryPoint: 'fs', targets: [{ format, blend: blendCompAdd }] },
              primitive: { topology: 'triangle-list' },
            });
            const glowBG = device.createBindGroup({
              layout: glowPipe.getBindGroupLayout(0),
              entries: [
                { binding: 0, resource: { buffer: nodeBuf } },
                { binding: 1, resource: { buffer: stateBuf } },
                { binding: 2, resource: { buffer: viewBuf } },
                { binding: 3, resource: { buffer: radiiBuf } },
                { binding: 4, resource: { buffer: extMetaBuf } },
                { binding: 5, resource: { buffer: liveBuf } },
              ],
            });
            const pBloomBG = device.createBindGroup({
              layout: pBloomPipe.getBindGroupLayout(0),
              entries: [
                { binding: 0, resource: { buffer: nodeBuf } },
                { binding: 1, resource: { buffer: edgeBuf } },
                { binding: 2, resource: { buffer: particleBuf } },
                { binding: 3, resource: { buffer: viewBuf } },
                { binding: 4, resource: { buffer: edgeCtrlBuf } },
              ],
            });
            const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
            bloom = {
              format: bloomFormat,
              glowPipe, glowBG, pBloomPipe, pBloomBG, blurPipe, compPipe, sampler,
              blurDirHBuf, blurDirVBuf,
              bw: 0, bh: 0, texA: null, texB: null, viewA: null, viewB: null,
              blurHBG: null, blurVBG: null, compBG: null,
            };
          }
        } catch (_) {
          bloom = null;
        }

        resizeCanvases();
        const ctx = canvas.getContext('webgpu');
        ctx.configure({ device, format, alphaMode: 'opaque' });
        device.lost?.then?.(() => {
          if (!running) return;
          gpuCtx = null;
          backendName = 'Canvas 2D';
          lastOverlayTs = 0;
          wakeGraph(600);
        }).catch?.(() => {});
        backendName = subgroupsEnabled ? 'WebGPU WGSL+SG' : 'WebGPU WGSL';
        gpuCtx = {
          device, ctx, homeBuf, stateBuf, liveBuf, edgeCtrlBuf, epistBuf, metricsBuf, radiiBuf, extMetaBuf, particleBuf,
          computeParamBuf, particleParamBuf, viewBuf,
          buffers: [
            nodeBuf, homeBuf, edgeBuf, stateBuf, liveBuf, edgeCtrlBuf, epistBuf, metricsBuf,
            radiiBuf, extMetaBuf, edgeExtBuf, particleBuf, computeParamBuf, particleParamBuf,
            viewBuf, blurDirHBuf, blurDirVBuf,
          ],
          computePipe, computeBG, pCompPipe, pCompBG,
          edgePipe, edgeBG, pRendPipe, pRendBG, nodePipe, nodeBG, bloom,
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
  lastFrameTs = fpsTs;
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
      const s = r * 1.04;
      ctx2d.moveTo(px, py - s);
      ctx2d.lineTo(px + s, py);
      ctx2d.lineTo(px, py + s);
      ctx2d.lineTo(px - s, py);
      ctx2d.closePath();
    } else if (shapeId === SHAPE_HEX) {
      const s = r * 1.00;
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k;
        const hx = px + Math.cos(ang) * s;
        const hy = py + Math.sin(ang) * s;
        if (k === 0) ctx2d.moveTo(hx, hy);
        else ctx2d.lineTo(hx, hy);
      }
      ctx2d.closePath();
    } else if (shapeId === SHAPE_TRI) {
      const s = r * 1.06;
      ctx2d.moveTo(px, py - s);
      ctx2d.lineTo(px + s * 0.90, py + s * 0.65);
      ctx2d.lineTo(px - s * 0.90, py + s * 0.65);
      ctx2d.closePath();
    } else if (shapeId === SHAPE_SQUARE) {
      const s = r * 0.84;
      ctx2d.rect(px - s, py - s, s * 2, s * 2);
    } else {
      ctx2d.arc(px, py, r, 0, Math.PI * 2);
    }
  }

  // Reused Canvas2D edge-stroke buckets (eliminates 3,179 per-frame stroke() calls & array allocations)
  const edgeBuckets = new Map();
  const HEAT_EDGE_COLORS = Array.from({ length: 16 }, (_, b) => `rgba(56, 189, 248, ${(0.18 + (b / 15) * 0.45).toFixed(2)})`);
  const PARTICLE_PALETTES = [
    Array.from({ length: 16 }, (_, b) => `rgba(56,214,255,${(0.9 * (0.25 + (0.75 * b) / 15)).toFixed(2)})`),
    Array.from({ length: 16 }, (_, b) => `rgba(38,234,162,${(0.9 * (0.25 + (0.75 * b) / 15)).toFixed(2)})`),
    Array.from({ length: 16 }, (_, b) => `rgba(252,214,66,${(0.9 * (0.25 + (0.75 * b) / 15)).toFixed(2)})`),
    Array.from({ length: 16 }, (_, b) => `rgba(255,92,102,${(0.95 * (0.25 + (0.75 * b) / 15)).toFixed(2)})`),
    Array.from({ length: 16 }, (_, b) => `rgba(251,191,36,${(0.9 * (0.25 + (0.75 * b) / 15)).toFixed(2)})`),
  ];

  function ensureBloomTargets(w, h) {
    if (!gpuCtx?.bloom) return null;
    const b = gpuCtx.bloom;
    const bw = Math.max(2, Math.floor(w / 2));
    const bh = Math.max(2, Math.floor(h / 2));
    if (b.bw === bw && b.bh === bh && b.texA && b.texB) return b;
    try { b.texA?.destroy?.(); b.texB?.destroy?.(); } catch (_) {}
    const { device } = gpuCtx;
    const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
    b.texA = device.createTexture({ size: [bw, bh], format: b.format, usage });
    b.texB = device.createTexture({ size: [bw, bh], format: b.format, usage });
    b.viewA = b.texA.createView();
    b.viewB = b.texB.createView();
    b.bw = bw;
    b.bh = bh;
    device.queue.writeBuffer(b.blurDirHBuf, 0, new Float32Array([1.35 / bw, 0, 0, 0]));
    device.queue.writeBuffer(b.blurDirVBuf, 0, new Float32Array([0, 1.35 / bh, 0, 0]));
    b.blurHBG = device.createBindGroup({
      layout: b.blurPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: b.viewA },
        { binding: 1, resource: b.sampler },
        { binding: 2, resource: { buffer: b.blurDirHBuf } },
      ],
    });
    b.blurVBG = device.createBindGroup({
      layout: b.blurPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: b.viewB },
        { binding: 1, resource: b.sampler },
        { binding: 2, resource: { buffer: b.blurDirVBuf } },
      ],
    });
    b.compBG = device.createBindGroup({
      layout: b.compPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: b.viewA },
        { binding: 1, resource: b.sampler },
      ],
    });
    return b;
  }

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
    const hasHover = hoveredId >= 0 && selectedId < 0;

    // 1. Full-parity 2D fallback renderer when WebGPU is unavailable (Holten bundles, SMART/BUNDLED/ALL, hover X-ray, additive sparks)
    if (!gpuCtx) {
      o2d.fillStyle = '#000000';
      o2d.fillRect(0, 0, w, h);
      o2d.lineWidth = Math.max(1, dpr * 0.75);
      for (const arr of edgeBuckets.values()) arr.length = 0;
      const isSmart = wireMode === WIRE_SMART;
      const isBundled = wireMode === WIRE_BUNDLED;
      const isLayers = layoutMode === LAYOUT_LAYERS;

      for (let i = 0; i < edgeCount; i++) {
        const ek = edgeKindArr[i];
        if (ek >= EDGE_KIND_BRIDGE_CANDIDATE) continue;
        const s = edgesU32[i * 2];
        const d = edgesU32[i * 2 + 1];
        if (isHiddenBarrel(s) || isHiddenBarrel(d)) continue;
        const sc = stateF32[s * 4];
        const dc = stateF32[d * 4];
        const sst = liveF32[s * 4];
        const dst = liveF32[d * 4];
        const shv = liveF32[s * 4 + 2];
        const dhv = liveF32[d * 4 + 2];
        const x0 = curPos[d * 2];
        const y0 = curPos[d * 2 + 1];
        const x1 = curPos[s * 2];
        const y1 = curPos[s * 2 + 1];

        let stroke = null;
        let isSig = ek === EDGE_KIND_BRIDGE_VERIFIED || (ek === EDGE_KIND_EMPIRICAL_VALIDATES && lensMode === LENS_EMPIRICAL);
        if (deltaMilestone) {
          stroke = isSmart ? null : 'rgba(48, 66, 92, 0.05)';
        } else if (selectedId >= 0) {
          if (sc === 1 && dc === 1) stroke = 'rgba(56, 204, 252, 0.78)';
          else if (sc === 2 && (dc === 2 || dc === 1)) stroke = 'rgba(42, 224, 154, 0.78)';
          else continue;
        } else if (hasHover) {
          if (shv === 1 && dhv === 2) stroke = 'rgba(60, 214, 255, 0.84)';
          else if (dhv === 1 && shv === 3) stroke = 'rgba(40, 230, 158, 0.84)';
          else if (sst === LIVE_FAILED || dst === LIVE_FAILED) stroke = 'rgba(252, 86, 96, 0.74)';
          else if (sst === LIVE_WORKING) stroke = 'rgba(72, 208, 252, 0.56)';
          else if (sst === LIVE_BUILT && dst === LIVE_BUILT) stroke = 'rgba(36, 224, 148, 0.50)';
          else if (ek === EDGE_KIND_BRIDGE_VERIFIED) stroke = 'rgba(250, 204, 21, 0.52)';
          else continue;
        } else {
          if (ek === EDGE_KIND_EMPIRICAL_VALIDATES) {
            stroke =
              lensMode === LENS_EMPIRICAL
                ? ((nodeEmpTier[s] === 4 || nodeEmpTier[d] === 4) ? 'rgba(5, 245, 255, 0.88)' : 'rgba(16, 218, 148, 0.48)')
                : isSmart ? 'rgba(16, 218, 148, 0.055)' : 'rgba(16, 218, 148, 0.22)';
          } else if (ek === EDGE_KIND_BRIDGE_VERIFIED) {
            stroke = lensMode === LENS_SILICON ? 'rgba(250, 204, 21, 0.86)' : 'rgba(250, 204, 21, 0.50)';
          } else if (sst === LIVE_FAILED || dst === LIVE_FAILED) {
            stroke = 'rgba(252, 86, 96, 0.74)';
            isSig = true;
          } else if (sst === LIVE_WORKING) {
            stroke = 'rgba(72, 208, 252, 0.56)';
            isSig = true;
          } else if (dst === LIVE_WORKING) {
            stroke = 'rgba(250, 188, 52, 0.36)';
            isSig = true;
          } else if (sst === LIVE_BUILT && dst === LIVE_BUILT) {
            stroke = 'rgba(36, 224, 148, 0.52)';
            isSig = true;
          } else if (dst === LIVE_BUILT && liveF32[d * 4 + 1] > 0.05) {
            stroke = 'rgba(36, 228, 156, 0.62)';
            isSig = true;
          } else if (lensMode === LENS_SILICON) {
            const sSi = siliconDirectIds.has(s) || siliconConeIds.has(s);
            const dSi = siliconDirectIds.has(d) || siliconConeIds.has(d);
            if (sSi && dSi) stroke = siliconDirectIds.has(s) || siliconDirectIds.has(d) ? 'rgba(34, 211, 238, 0.72)' : 'rgba(52, 211, 153, 0.36)';
            else continue;
          } else if (lensMode === LENS_BLAST) {
            const dcls = epistF32[d * 4];
            const scls = epistF32[s * 4];
            if ((dcls === 3 || dcls === 1) && (scls === 1 || scls === 3)) stroke = isSmart ? 'rgba(251, 191, 36, 0.22)' : 'rgba(251, 191, 36, 0.32)';
            else if ((dcls === 4 || dcls === 2) && (scls === 2 || scls === 4)) stroke = isSmart ? 'rgba(248, 113, 113, 0.22)' : 'rgba(248, 113, 113, 0.30)';
            else stroke = isSmart ? null : 'rgba(28, 74, 58, 0.10)';
          } else if (liveFocusEnabled && !isSig) {
            continue;
          } else if (isSmart) {
            stroke = 'rgba(56, 86, 128, 0.011)';
          } else if (isBundled) {
            stroke = isLayers && Math.abs(y1 - y0) > 0.18 ? 'rgba(56, 86, 128, 0.045)' : 'rgba(56, 86, 128, 0.085)';
          } else {
            stroke = isLayers && Math.abs(y1 - y0) > 0.18 ? 'rgba(56, 86, 128, 0.08)' : 'rgba(56, 86, 128, 0.16)';
          }
        }
        if (!stroke) continue;
        const p0x = toPxX(x0);
        const p0y = toPxY(y0);
        const p1x = toPxX(x1);
        const p1y = toPxY(y1);
        if ((p0x < -40 && p1x < -40) || (p0x > w + 40 && p1x > w + 40) || (p0y < -40 && p1y < -40) || (p0y > h + 40 && p1y > h + 40)) continue;
        const cx = edgeCtrlF32[i * 2];
        const cy = edgeCtrlF32[i * 2 + 1];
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

      // 2D fallback dual-mode optical particles (additive glow)
      o2d.save();
      o2d.globalCompositeOperation = 'lighter';
      const sparkDrag = Math.exp(-4.1 * dt);
      for (let k = 0; k < PARTICLE_COUNT; k++) {
        const base = k * 8;
        const mode = particleF32[base + 4];
        if (mode < 0.5) {
          const sp = particleF32[base + 2];
          if (sp <= 0) continue;
          const tRaw = (particleF32[base + 1] + sp * dt) % 1;
          particleF32[base + 1] = tRaw;
          const t = particleF32[base + 7] < 0 ? 1 - tRaw : tRaw;
          const eIdx = Math.round(particleF32[base]);
          const s = edgesU32[eIdx * 2];
          const d = edgesU32[eIdx * 2 + 1];
          if (isHiddenBarrel(s) || isHiddenBarrel(d)) continue;
          const x0 = curPos[d * 2];
          const y0 = curPos[d * 2 + 1];
          const x1 = curPos[s * 2];
          const y1 = curPos[s * 2 + 1];
          const cx = edgeCtrlF32[eIdx * 2];
          const cy = edgeCtrlF32[eIdx * 2 + 1];
          const u = 1 - t;
          const px = toPxX(u * u * x0 + 2 * u * t * cx + t * t * x1);
          const py = toPxY(u * u * y0 + 2 * u * t * cy + t * t * y1);
          if (px < -10 || px > w + 10 || py < -10 || py > h + 10) continue;
          const pk = Math.min(4, Math.max(0, Math.round(particleF32[base + 3])));
          const pal = PARTICLE_PALETTES[pk] || PARTICLE_PALETTES[0];
          const bin = Math.min(15, Math.max(0, (Math.sin(tRaw * Math.PI) * 15) | 0));
          o2d.fillStyle = pal[bin];
          o2d.beginPath();
          o2d.arc(px, py, 2.2 * dpr, 0, Math.PI * 2);
          o2d.fill();
        } else {
          let life = particleF32[base + 5];
          if (life <= 0) continue;
          const maxL = Math.max(0.01, particleF32[base + 6]);
          particleF32[base + 2] *= sparkDrag;
          particleF32[base + 3] *= sparkDrag;
          particleF32[base] += particleF32[base + 2] * dt;
          particleF32[base + 1] += particleF32[base + 3] * dt;
          life = Math.max(0, life - dt);
          particleF32[base + 5] = life;
          const px = toPxX(particleF32[base]);
          const py = toPxY(particleF32[base + 1]);
          if (px < -10 || px > w + 10 || py < -10 || py > h + 10) continue;
          const lf = life / maxL;
          const pk = Math.min(4, Math.max(0, Math.floor(particleF32[base + 7])));
          const pal = PARTICLE_PALETTES[pk] || PARTICLE_PALETTES[1];
          const bin = Math.min(15, Math.max(0, (lf * lf * 15) | 0));
          o2d.fillStyle = pal[bin];
          o2d.beginPath();
          o2d.arc(px, py, (1.6 + lf * 1.8) * dpr, 0, Math.PI * 2);
          o2d.fill();
        }
      }
      o2d.restore();

      // 2D fallback nodes (with persistent live states, hover spotlight & restrained additive glow)
      for (let i = 0; i < nodeCount; i++) {
        if (isHiddenBarrel(i)) continue;
        const px = toPxX(curPos[i * 2]);
        const py = toPxY(curPos[i * 2 + 1]);
        if (px < -16 || px > w + 16 || py < -16 || py > h + 16) continue;
        const flags = nodeFlags[i];
        const cone = stateF32[i * 4];
        const live = Math.max(stateF32[i * 4 + 1], liveF32[i * 4 + 1]);
        const lvSt = liveF32[i * 4];
        const hovTag = liveF32[i * 4 + 2];
        const trail = Math.max(stateF32[i * 4 + 3], liveF32[i * 4 + 3]);
        const epClass = epistF32[i * 4];
        const epBlast = epistF32[i * 4 + 1];
        const epColab = epistF32[i * 4 + 2];
        let col = '#2bb886';
        let rMult = 1;
        let alpha = 0.90;
        if (lensMode === LENS_STATUS) {
          if (flags & FLAG_SORRY) col = '#eab308';
          else if (flags & FLAG_AXIOM) col = '#ef4444';
          else if (flags & FLAG_VENDOR) col = '#475569';
          if (pillarIds.has(i)) rMult = 1.2;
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
        } else if (lensMode === LENS_EMPIRICAL) {
          const et = nodeEmpTier[i];
          if (et === 4) { col = '#05f5ff'; rMult = 1.66; alpha = 1.0; }
          else if (et === 5) { col = '#29e0eb'; rMult = 1.56; alpha = 1.0; }
          else if (et === 3) { col = '#10e08f'; rMult = 1.52; alpha = 1.0; }
          else if (et === 2) { col = nodeCitDefect[i] ? '#fc705c' : '#e057f0'; rMult = 1.32; alpha = 0.98; }
          else if (et === 1) { col = '#38c7fa'; rMult = 1.24; alpha = 0.95; }
          else { col = '#33425c'; rMult = 0.82; alpha = 0.24; }
        } else {
          if (pcisBytes && 8 + i * 4 + 3 < pcisBytes.length) {
            const off = 8 + i * 4;
            const wp = pcisBytes[off];
            const wc = pcisBytes[off + 1];
            const wi = pcisBytes[off + 2];
            const crown = (pcisBytes[off + 3] >> 3) & 1;
            const wsum = wp + wc + wi;
            if (wsum > 0) {
              const rC = Math.round((wp * 245 + wc * 34 + wi * 168) / wsum);
              const gC = Math.round((wp * 158 + wc * 211 + wi * 85) / wsum);
              const bC = Math.round((wp * 11 + wc * 238 + wi * 247) / wsum);
              col = `rgb(${rC},${gC},${bC})`;
              rMult = crown ? 1.48 : 1.06;
              alpha = crown ? 1.0 : 0.92;
            } else {
              col = '#3d4c6b';
              alpha = 0.45;
            }
          } else {
            col = '#3d4c6b';
            alpha = 0.45;
          }
        }

        if (lvSt === LIVE_FAILED) { col = '#ff5761'; rMult = Math.max(rMult, 1.44); alpha = 1.0; }
        else if (lvSt === LIVE_WORKING) { col = '#38d2ff'; rMult = Math.max(rMult, 1.38); alpha = 1.0; }
        else if (lvSt === LIVE_BUILT) { col = '#1ee89c'; rMult = Math.max(rMult, 1.28); alpha = 1.0; }
        else if (lvSt === LIVE_SORRY) { col = '#fbbf24'; rMult = Math.max(rMult, 1.22); alpha = 1.0; }

        const isMatched = (stateF32[i * 4 + 2] & 2) !== 0;
        if (liveFocusEnabled && lvSt === LIVE_NONE && hovTag === 0 && i !== selectedId && !isMatched) alpha = Math.min(alpha, 0.17);
        if (hasHover) {
          if (hovTag === 1) { col = '#ffffff'; rMult *= 1.38; alpha = 1; }
          else if (hovTag === 2) { col = '#38d2ff'; rMult *= 1.15; alpha = 1; }
          else if (hovTag === 3) { col = '#2ae69e'; rMult *= 1.15; alpha = 1; }
          else if (lvSt === LIVE_NONE && !hasSearch) alpha = Math.min(alpha, 0.24);
        }
        if (deltaMilestone) alpha = 0.1;
        else if (hasSearch) alpha = isMatched ? 1 : 0.14;
        if (selectedId >= 0) alpha = i === selectedId ? 1 : cone > 0 ? 0.96 : hasSearch ? alpha : 0.13;
        const sh = nodeShapes[i];
        const rad = Math.max(1.9, nodeRadii[i] * rMult * (sh === SHAPE_CIRCLE ? 0.90 : 0.84) * Math.min(2.0, Math.max(0.74, Math.sqrt(zoom))) * dpr * 0.58);
        const secDim = sizeMode === SIZE_DECLS ? metricsF32[i * 4] : metricsF32[i * 4 + 1];

        // Restrained optical halo on Canvas2D for live/built/failed nodes
        if (lvSt >= LIVE_WORKING && alpha > 0.4) {
          o2d.save();
          o2d.globalCompositeOperation = 'lighter';
          o2d.globalAlpha = lvSt === LIVE_FAILED ? 0.30 : lvSt === LIVE_WORKING ? 0.26 : 0.20 + live * 0.22;
          o2d.fillStyle = lvSt === LIVE_FAILED ? '#ff3d47' : lvSt === LIVE_WORKING ? '#38bdf8' : '#16e094';
          o2d.beginPath();
          o2d.arc(px, py, rad * 2.5, 0, Math.PI * 2);
          o2d.fill();
          o2d.restore();
        }
        o2d.globalAlpha = alpha;
        const drawCol = (i === selectedId || (hasSearch && isMatched)) ? '#ffffff' : col;
        const drawR = rad + live * 3.2 * dpr;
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
      o2d.fillStyle = 'rgba(0, 0, 0, 0.32)';
      o2d.fillRect(0, 0, w, h);
    }

    // 2. Backdrop Structural Guides & Astrolabe Geometry (Tau-Ceti-inspired depth rings + open LEAN 4 · CIC_0 core)
    o2d.save();
    o2d.font = `600 ${Math.round(9.5 * dpr)}px "Google Sans Code", ui-monospace, monospace`;
    if (layoutMode === LAYOUT_RADIAL) {
      const [cx0, cy0] = toPx(0, 0);
      const [rCoreX] = toPx(0.24, 0);
      const rCorePx = Math.abs(rCoreX - cx0);
      const [rOuterX] = toPx(0.99, 0);
      const rOuterPx = Math.abs(rOuterX - cx0);

      // Seamless alternating full-span domain sector washes meeting cleanly on hairline dividers from r=0.24 core rim
      for (let si = 0; si < areaSectorLabels.length; si++) {
        const sec = areaSectorLabels[si];
        const isHovDom = hoveredSectorAid === sec.aid && hoveredSubSectorId < 0;
        const isDrillDom = drilledDomainAid === sec.aid && drilledSubSectorId < 0;
        if (!isHovDom && !isDrillDom && si % 2 !== 0) continue;
        o2d.fillStyle = isHovDom
          ? 'rgba(56, 189, 248, 0.068)'
          : isDrillDom
            ? 'rgba(223, 193, 134, 0.042)'
            : 'rgba(148, 178, 214, 0.022)';
        o2d.beginPath();
        o2d.arc(cx0, cy0, rOuterPx, -sec.fullA0 - sec.fullSpan, -sec.fullA0, false);
        o2d.arc(cx0, cy0, rCorePx, -sec.fullA0, -sec.fullA0 - sec.fullSpan, true);
        o2d.closePath();
        o2d.fill();
      }
      // Subtle hovered/drilled sub-sector wedge highlight
      const hiSubId = hoveredSubSectorId >= 0 ? hoveredSubSectorId : drilledSubSectorId;
      if (hiSubId >= 0 && subSectorMeta[hiSubId]) {
        const ss = subSectorMeta[hiSubId];
        o2d.fillStyle = hoveredSubSectorId >= 0 ? 'rgba(56, 189, 248, 0.085)' : 'rgba(223, 193, 134, 0.048)';
        o2d.beginPath();
        o2d.arc(cx0, cy0, rOuterPx, -ss.a0 - ss.span, -ss.a0, false);
        o2d.arc(cx0, cy0, rCorePx, -ss.a0, -ss.a0 - ss.span, true);
        o2d.closePath();
        o2d.fill();
      }

      // Clean radial hairline dividers separating domains (starting right at the r=0.24 core rim)
      o2d.lineWidth = 1;
      o2d.strokeStyle = 'rgba(148, 163, 184, 0.11)';
      for (const sec of areaSectorLabels) {
        const aEdge = sec.fullA0;
        const [xIn, yIn] = toPx(0.24 * Math.cos(aEdge), 0.24 * Math.sin(aEdge));
        const [xOut, yOut] = toPx(0.99 * Math.cos(aEdge), 0.99 * Math.sin(aEdge));
        o2d.beginPath();
        o2d.moveTo(xIn, yIn);
        o2d.lineTo(xOut, yOut);
        o2d.stroke();
      }
      o2d.setLineDash([2 * dpr, 5 * dpr]);
      o2d.strokeStyle = 'rgba(139, 148, 165, 0.09)';
      for (const ss of subSectorMeta) {
        if (!ss.isSub) continue;
        const [xIn, yIn] = toPx(0.24 * Math.cos(ss.a0), 0.24 * Math.sin(ss.a0));
        const [xOut, yOut] = toPx(0.98 * Math.cos(ss.a0), 0.98 * Math.sin(ss.a0));
        o2d.beginPath();
        o2d.moveTo(xIn, yIn);
        o2d.lineTo(xOut, yOut);
        o2d.stroke();
      }
      o2d.setLineDash([]);

      // Concentric depth-true astrolabe rings matching graph.wasm law: r(d) = 0.255 + 0.705 * sqrt(d / maxLayer)
      o2d.strokeStyle = 'rgba(223, 193, 134, 0.18)';
      o2d.lineWidth = 1;
      o2d.beginPath();
      o2d.arc(cx0, cy0, rCorePx, 0, Math.PI * 2);
      o2d.stroke();

      const depthTicks = [15, 30, 45, 60].filter((d) => d < maxLayer);
      o2d.textAlign = 'center';
      o2d.textBaseline = 'bottom';
      o2d.font = `500 ${Math.round(8.5 * dpr)}px "Google Sans Code", ui-monospace, monospace`;
      for (const dTick of depthTicks) {
        const rw = 0.255 + 0.705 * Math.sqrt(dTick / Math.max(1, maxLayer));
        const [rx] = toPx(rw, 0);
        const rPx = Math.abs(rx - cx0);
        o2d.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        o2d.beginPath();
        o2d.arc(cx0, cy0, rPx, 0, Math.PI * 2);
        o2d.stroke();
        const [, topY] = toPx(0, rw);
        if (topY > 14 * dpr && topY < h - 48 * dpr && cx0 > 24 * dpr && cx0 < w - 24 * dpr) {
          o2d.fillStyle = 'rgba(148, 163, 184, 0.42)';
          o2d.fillText(`L${dTick}`, cx0, topY - 2 * dpr);
        }
      }
      o2d.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      o2d.beginPath();
      o2d.arc(cx0, cy0, rOuterPx, 0, Math.PI * 2);
      o2d.stroke();

      // Luminous minimal LEAN 4 · CIC_0 sun disk inside the calm central void
      if (cx0 > -40 && cx0 < w + 40 && cy0 > -40 && cy0 < h + 40) {
        const sunR = Math.max(3.5, Math.min(7.5, 4.8 * Math.sqrt(zoom))) * dpr;
        const sunGrad = o2d.createRadialGradient(cx0, cy0, sunR * 0.15, cx0, cy0, sunR * 4.2);
        sunGrad.addColorStop(0, 'rgba(255, 248, 226, 0.92)');
        sunGrad.addColorStop(0.28, 'rgba(223, 193, 134, 0.34)');
        sunGrad.addColorStop(0.62, 'rgba(52, 211, 153, 0.09)');
        sunGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        o2d.fillStyle = sunGrad;
        o2d.beginPath();
        o2d.arc(cx0, cy0, sunR * 4.2, 0, Math.PI * 2);
        o2d.fill();
        o2d.fillStyle = '#fef7e4';
        o2d.beginPath();
        o2d.arc(cx0, cy0, sunR * 0.65, 0, Math.PI * 2);
        o2d.fill();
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

    // 3. Short-Lived Optical Focus & Expedition Comets (max 10, dissolve cleanly in 3.0s — zero 60s noodle clutter!)
    const now = performance.now();
    for (let i = traceArcs.length - 1; i >= 0; i--) {
      const a = traceArcs[i];
      const age = (now - a.ts) / 1000;
      if (age > 3.0) {
        traceArcs.splice(i, 1);
        continue;
      }
      const sp = resolveEndpointWorld(a.srcId, a.srcVirt);
      const dp = resolveEndpointWorld(a.dstId, a.dstVirt);
      if (!sp || !dp) {
        traceArcs.splice(i, 1);
        continue;
      }
      const p = age / 3.0;
      const alpha = (1 - p) * (1 - p) * 0.68;
      const [x1, y1] = toPx(sp[0], sp[1]);
      const [x2, y2] = toPx(dp[0], dp[1]);
      const mx = (x1 + x2) * 0.5 + (y1 - y2) * 0.12;
      const my = (y1 + y2) * 0.5 + (x2 - x1) * 0.12;
      o2d.strokeStyle = colorForPulseKind(a.pulseKind, +alpha.toFixed(3));
      o2d.lineWidth = (a.pulseKind === 4 ? 1.55 : 1.3) * dpr;
      o2d.beginPath();
      o2d.moveTo(x1, y1);
      o2d.quadraticCurveTo(mx, my, x2, y2);
      o2d.stroke();

      if (age < 0.72) {
        const t = age / 0.72;
        const u = 1 - t;
        const bx = u * u * x1 + 2 * u * t * mx + t * t * x2;
        const by = u * u * y1 + 2 * u * t * my + t * t * y2;
        o2d.fillStyle = colorForPulseKind(a.pulseKind, 0.38);
        o2d.beginPath();
        o2d.arc(bx, by, 5.2 * dpr, 0, Math.PI * 2);
        o2d.fill();
        o2d.fillStyle = '#ffffff';
        o2d.beginPath();
        o2d.arc(bx, by, 2.7 * dpr, 0, Math.PI * 2);
        o2d.fill();
      }
    }

    // 3b. Tight Optical Burst & Inward-READ Scan Rings (precision single or concentric double rings)
    for (let i = burstRings.length - 1; i >= 0; i--) {
      const br = burstRings[i];
      const age = (now - br.ts) / 1000;
      if (age > 1.15) {
        burstRings.splice(i, 1);
        continue;
      }
      const pt = resolveEndpointWorld(br.nodeId, br.virtualMod);
      if (!pt) {
        burstRings.splice(i, 1);
        continue;
      }
      const p = age / 1.15;
      const ease = 1 - Math.pow(1 - p, 3);
      const [bx, by] = toPx(pt[0], pt[1]);
      if (bx < -48 || bx > w + 48 || by < -48 || by > h + 48) continue;
      const ringR = br.inward
        ? (4 + (1 - ease) * br.maxR) * dpr
        : (5 + ease * br.maxR) * dpr;
      const ringAlpha = Math.max(0, (1 - p) * (1 - p) * (br.inward ? 0.78 : 0.92));
      o2d.strokeStyle = colorForPulseKind(br.pulseKind, +ringAlpha.toFixed(3));
      o2d.lineWidth = Math.max(1, (1.8 - p * 1.0) * dpr);
      if (br.inward) o2d.setLineDash([3 * dpr, 3 * dpr]);
      o2d.beginPath();
      o2d.arc(bx, by, ringR, 0, Math.PI * 2);
      o2d.stroke();
      if (br.inward) o2d.setLineDash([]);
      if (br.doubleRing && p > 0.08) {
        const p2 = (p - 0.08) / 0.92;
        const r2 = (4 + (1 - Math.pow(1 - p2, 2.5)) * (br.maxR * 0.64)) * dpr;
        const a2 = Math.max(0, (1 - p2) * (1 - p2) * 0.65);
        o2d.strokeStyle = br.pulseKind === 2 ? `rgba(250, 204, 21, ${a2.toFixed(3)})` : colorForPulseKind(br.pulseKind, +a2.toFixed(3));
        o2d.lineWidth = Math.max(0.8, 1.1 * dpr);
        o2d.beginPath();
        o2d.arc(bx, by, r2, 0, Math.PI * 2);
        o2d.stroke();
      }
    }

    // 3c. Persistent Session Accomplishment, Live Focus Scanner & Fault Optical Reticles
    const spin = (now * 0.0022) % (Math.PI * 2);
    const liveHotNow = isLiveExpeditionHot();
    if ((sessionLiveById.size > 0 || frontierVirtualByMod.size > 0 || builtToasts.length > 0) && !deltaMilestone) {
      o2d.save();
      for (const [id, info] of sessionLiveById.entries()) {
        if (isHiddenBarrel(id)) continue;
        const [px, py] = toPx(curPos[id * 2], curPos[id * 2 + 1]);
        if (px < -32 || px > w + 32 || py < -32 || py > h + 32) continue;
        const baseR = Math.max(4.6, nodeRadii[id] * Math.min(2.0, Math.max(0.74, Math.sqrt(zoom))) * dpr * 0.66);
        const isCurrentFocus = liveHotNow && id === lastFocusTarget.id;
        if (info.status === LIVE_WORKING || isCurrentFocus) {
          // Precision 3-segment rotating optical compilation / live-expedition scanner reticle
          const r = baseR + 5.6 * dpr;
          o2d.strokeStyle = info.status === LIVE_WORKING ? 'rgba(56, 212, 255, 0.94)' : 'rgba(125, 211, 252, 0.88)';
          o2d.lineWidth = 1.6 * dpr;
          for (let seg = 0; seg < 3; seg++) {
            const a0 = spin + seg * ((Math.PI * 2) / 3);
            o2d.beginPath();
            o2d.arc(px, py, r, a0, a0 + 1.25);
            o2d.stroke();
          }
          if (info.status === LIVE_BUILT) {
            o2d.strokeStyle = 'rgba(24, 232, 152, 0.86)';
            o2d.lineWidth = 1.4 * dpr;
            o2d.beginPath();
            o2d.arc(px, py, baseR + 2.8 * dpr, 0, Math.PI * 2);
            o2d.stroke();
          }
        } else if (info.status === LIVE_FAILED) {
          // Crisp crimson fault crosshair + outer warning diamond
          const r = baseR + 6.0 * dpr;
          o2d.strokeStyle = 'rgba(255, 82, 92, 0.96)';
          o2d.lineWidth = 1.8 * dpr;
          traceNodeShape2d(o2d, px, py, r, SHAPE_DIAMOND);
          o2d.stroke();
          o2d.strokeStyle = 'rgba(255, 82, 92, 0.55)';
          o2d.lineWidth = 1.0 * dpr;
          o2d.beginPath();
          o2d.moveTo(px - r - 4 * dpr, py); o2d.lineTo(px - r + 2 * dpr, py);
          o2d.moveTo(px + r - 2 * dpr, py); o2d.lineTo(px + r + 4 * dpr, py);
          o2d.moveTo(px, py - r - 4 * dpr); o2d.lineTo(px, py - r + 2 * dpr);
          o2d.moveTo(px, py + r - 2 * dpr); o2d.lineTo(px, py + r + 4 * dpr);
          o2d.stroke();
        } else if (info.status === LIVE_BUILT) {
          // Persistent luminous emerald accomplishment bezel ring
          const r = baseR + 3.6 * dpr;
          o2d.strokeStyle = 'rgba(24, 232, 152, 0.86)';
          o2d.lineWidth = 1.45 * dpr;
          o2d.beginPath();
          o2d.arc(px, py, r, 0, Math.PI * 2);
          o2d.stroke();
        } else if (info.status === LIVE_SORRY) {
          const r = baseR + 4.0 * dpr;
          o2d.strokeStyle = 'rgba(251, 191, 36, 0.82)';
          o2d.lineWidth = 1.3 * dpr;
          traceNodeShape2d(o2d, px, py, r, SHAPE_TRI);
          o2d.stroke();
        }
      }

      // 3d. In-Flight Frontier Satellite Beacons (brand-new modules like PhysProof.Util.ZeroAxiomKit pending next PPLG extract)
      if (frontierVirtualByMod.size > 0) {
        const breath = 0.5 + 0.5 * Math.sin(now * 0.0042);
        for (const [mod, v] of frontierVirtualByMod.entries()) {
          const [vwx, vwy] = computeVirtualPos(v);
          const [vpx, vpy] = toPx(vwx, vwy);
          if (vpx < -60 || vpx > w + 60 || vpy < -60 || vpy > h + 60) continue;

          // Dashed luminous aurora tether filaments to structural namespace anchor siblings
          o2d.strokeStyle = 'rgba(56, 232, 255, 0.52)';
          o2d.lineWidth = 1.2 * dpr;
          o2d.setLineDash([4 * dpr, 3.5 * dpr]);
          for (const aid of v.anchorIds || []) {
            if (aid < 0 || aid >= nodeCount) continue;
            const [ax, ay] = toPx(curPos[aid * 2], curPos[aid * 2 + 1]);
            const mx = (vpx + ax) * 0.5 + (vpy - ay) * 0.08;
            const my = (vpy + ay) * 0.5 + (ax - vpx) * 0.08;
            o2d.beginPath();
            o2d.moveTo(ax, ay);
            o2d.quadraticCurveTo(mx, my, vpx, vpy);
            o2d.stroke();
          }
          o2d.setLineDash([]);

          // Restrained OLED aurora bloom halo
          const isHovV = hoveredVirtualMod === mod || selectedVirtualMod === mod;
          const coreR = (isHovV ? 7.6 : 6.2 + breath * 1.0) * dpr;
          const haloGrad = o2d.createRadialGradient(vpx, vpy, coreR * 0.3, vpx, vpy, coreR * 3.4);
          haloGrad.addColorStop(0, 'rgba(56, 232, 255, 0.44)');
          haloGrad.addColorStop(0.55, 'rgba(192, 132, 252, 0.16)');
          haloGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          o2d.fillStyle = haloGrad;
          o2d.beginPath();
          o2d.arc(vpx, vpy, coreR * 3.4, 0, Math.PI * 2);
          o2d.fill();

          // Rotating 3-arc orbital scanner reticle (spins continuously while live!)
          const retR = coreR + 5.8 * dpr;
          o2d.strokeStyle = isHovV ? '#ffffff' : 'rgba(56, 232, 255, 0.92)';
          o2d.lineWidth = (isHovV ? 1.9 : 1.55) * dpr;
          const vSpin = liveHotNow ? spin : 0.4;
          for (let seg = 0; seg < 3; seg++) {
            const a0 = vSpin + seg * ((Math.PI * 2) / 3);
            o2d.beginPath();
            o2d.arc(vpx, vpy, retR, a0, a0 + 1.18);
            o2d.stroke();
          }

          // Diamond-star frontier core
          o2d.fillStyle = v.status === LIVE_FAILED ? '#ff5761' : v.status === LIVE_BUILT ? '#1ee89c' : '#38e8ff';
          traceNodeShape2d(o2d, vpx, vpy, coreR, SHAPE_DIAMOND);
          o2d.fill();
          o2d.strokeStyle = '#e0f2fe';
          o2d.lineWidth = 1.1 * dpr;
          o2d.stroke();
          o2d.fillStyle = '#ffffff';
          o2d.beginPath();
          o2d.arc(vpx, vpy, coreR * 0.34, 0, Math.PI * 2);
          o2d.fill();
        }
      }

      // Ephemeral rising optical activity & confirmation tags ("✓ BUILT 1.4s", "READ ×5", "EXEC", "AUDIT", "THINK", "DISPATCH")
      o2d.font = `700 ${Math.round(9.2 * dpr)}px "Google Sans Code", ui-monospace, monospace`;
      o2d.textAlign = 'center';
      o2d.textBaseline = 'bottom';
      for (let i = builtToasts.length - 1; i >= 0; i--) {
        const bt = builtToasts[i];
        const age = (now - bt.ts) / 1000;
        const maxAge = bt.label.startsWith('✓') || bt.label === 'DISPATCH' ? 3.2 : 2.1;
        if (age > maxAge) {
          builtToasts.splice(i, 1);
          continue;
        }
        const pt = resolveEndpointWorld(bt.nodeId, bt.virtualMod);
        if (!pt) continue;
        const [px, py] = toPx(pt[0], pt[1]);
        const lift = Math.min(1, age / 0.5) * 13 * dpr;
        const fadeStart = maxAge - 0.85;
        const alpha = age < fadeStart ? 0.94 : Math.max(0, 1 - (age - fadeStart) / 0.85);
        const pk = bt.pulseKind ?? 2;
        const bgCol = pk === 3 ? 'rgba(24, 4, 8, 0.90)' : pk === 4 ? 'rgba(16, 6, 26, 0.90)' : pk === 1 ? 'rgba(22, 14, 2, 0.90)' : pk === 2 ? 'rgba(2, 14, 10, 0.90)' : 'rgba(2, 12, 22, 0.90)';
        const fgCol = pk === 3 ? '#fecaca' : pk === 4 ? '#e9d5ff' : pk === 1 ? '#fde68a' : pk === 2 ? '#a7f3d0' : '#bae6fd';
        const tw = o2d.measureText(bt.label).width;
        const bw = tw + 10 * dpr;
        const bh = 14.5 * dpr;
        const ty = py - 14 * dpr - lift;
        o2d.globalAlpha = alpha;
        o2d.fillStyle = bgCol;
        o2d.fillRect(px - bw * 0.5, ty - bh, bw, bh);
        o2d.strokeStyle = colorForPulseKind(pk, 0.82);
        o2d.lineWidth = 1;
        o2d.strokeRect(px - bw * 0.5, ty - bh, bw, bh);
        o2d.fillStyle = fgCol;
        o2d.fillText(bt.label, px, ty - 2 * dpr);
      }
      o2d.globalAlpha = 1;
      o2d.restore();
    }

    // 4. Special Node Beacons: PP-XXXX Diamond Pillars, nanoda_lib Kernel Rings, Search Reticles
    const isDimmedBeacon = (id) => {
      if (deltaMilestone) return true;
      if (selectedId >= 0) return id !== selectedId && stateF32[id * 4] === 0;
      if (hasHover) return liveF32[id * 4 + 2] === 0 && liveF32[id * 4] === LIVE_NONE;
      if (liveFocusEnabled) return liveF32[id * 4] === LIVE_NONE;
      return false;
    };
    // Soften static resting landmark rings at Universe overview (zoom < 1.15) in default STATUS lens so live signal pops!
    const calmOverview =
      lensMode === LENS_STATUS &&
      layoutMode === LAYOUT_RADIAL &&
      zoom < 1.15 &&
      selectedId < 0 &&
      !hasHover &&
      !deltaMilestone &&
      !hasSearch;
    o2d.lineWidth = (calmOverview ? 0.95 : 1.3) * dpr;
    for (const pid of pillarIds) {
      const [px, py] = toPx(curPos[pid * 2], curPos[pid * 2 + 1]);
      if (px < -16 || px > w + 16 || py < -16 || py > h + 16) continue;
      const dim = isDimmedBeacon(pid);
      const s = (dim ? 4.4 : calmOverview ? 5.2 : 6.4) * dpr;
      o2d.strokeStyle = dim ? 'rgba(192,132,252,0.14)' : calmOverview ? 'rgba(192,132,252,0.34)' : 'rgba(192,132,252,0.85)';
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
        const dim = isDimmedBeacon(id) || (lensMode === LENS_SILICON && !siliconDirectIds.has(id));
        o2d.strokeStyle = dim ? 'rgba(52,211,153,0.14)' : calmOverview ? 'rgba(52,211,153,0.34)' : 'rgba(52,211,153,0.88)';
        o2d.lineWidth = (calmOverview ? 1.0 : 1.4) * dpr;
        traceNodeShape2d(o2d, px, py, (calmOverview ? 6.2 : 7.6) * dpr, SHAPE_HEX);
        o2d.stroke();
      }
    }
    if (siliconDirectIds.size > 0) {
      for (const sid of siliconDirectIds) {
        const [px, py] = toPx(curPos[sid * 2], curPos[sid * 2 + 1]);
        if (px < -20 || px > w + 20 || py < -20 || py > h + 20) continue;
        const dimmed = isDimmedBeacon(sid);
        o2d.strokeStyle = dimmed ? 'rgba(34,211,238,0.16)' : calmOverview ? 'rgba(34,211,238,0.42)' : '#22d3ee';
        o2d.lineWidth = (lensMode === LENS_SILICON ? 1.9 : calmOverview ? 1.0 : 1.4) * dpr;
        traceNodeShape2d(o2d, px, py, (lensMode === LENS_SILICON ? 9.8 : calmOverview ? 6.6 : 8.0) * dpr, SHAPE_HEX);
        o2d.stroke();
        if (lensMode === LENS_SILICON && !dimmed) {
          o2d.strokeStyle = 'rgba(52, 211, 153, 0.55)';
          o2d.lineWidth = 1.1 * dpr;
          traceNodeShape2d(o2d, px, py, 14.0 * dpr, SHAPE_HEX);
          o2d.stroke();
        }
      }
    }
    // Warm gold-ivory Aperture Ring framing selected module's neighborhood (Tau-Ceti-inspired focus reticle)
    if (selectedId >= 0 && selectedId < nodeCount && !deltaMilestone) {
      const [spx, spy] = toPx(curPos[selectedId * 2], curPos[selectedId * 2 + 1]);
      const apR = Math.max(46, Math.min(132, 34 * Math.sqrt(zoom) + 24)) * dpr;
      o2d.save();
      o2d.fillStyle = 'rgba(223, 193, 134, 0.032)';
      o2d.beginPath();
      o2d.arc(spx, spy, apR, 0, Math.PI * 2);
      o2d.fill();
      o2d.strokeStyle = 'rgba(223, 193, 134, 0.48)';
      o2d.lineWidth = 1.15 * dpr;
      o2d.beginPath();
      o2d.arc(spx, spy, apR, 0, Math.PI * 2);
      o2d.stroke();
      o2d.restore();
    }
    // 4b. Verified E3/E4 Empirical Arcs (cleanly scoped to EMPIRICAL lens or focused node — zero green wall on default STATUS!),
    //     Verified B3 Solid Gold Anchors & Opt-In Candidate Arcs (suppressed in DELTA mode)
    if (hasPplgV2 && !deltaMilestone) {
      o2d.save();
      const wantAllE3 = lensMode === LENS_EMPIRICAL && !hasHover && selectedId < 0 && !liveFocusEnabled;
      const focusNode = selectedId >= 0 ? selectedId : hasHover ? hoveredId : -1;
      if (e3EdgeIds.length && (wantAllE3 || focusNode >= 0)) {
        o2d.lineWidth = (wantAllE3 ? 1.2 : 1.5) * dpr;
        o2d.setLineDash([]);
        o2d.strokeStyle = wantAllE3 ? 'rgba(16, 224, 143, 0.44)' : 'rgba(16, 224, 143, 0.85)';
        o2d.beginPath();
        let hasE4Arc = false;
        for (const ei of e3EdgeIds) {
          const s = edgesU32[ei * 2];
          const d = edgesU32[ei * 2 + 1];
          if (focusNode >= 0 && s !== focusNode && d !== focusNode) continue;
          if (nodeEmpTier[s] === 4 || nodeEmpTier[d] === 4) { hasE4Arc = true; continue; }
          const [x0, y0] = toPx(curPos[d * 2], curPos[d * 2 + 1]);
          const [x1, y1] = toPx(curPos[s * 2], curPos[s * 2 + 1]);
          const [cx, cy] = toPx(edgeCtrlF32[ei * 2], edgeCtrlF32[ei * 2 + 1]);
          o2d.moveTo(x0, y0);
          o2d.quadraticCurveTo(cx, cy, x1, y1);
        }
        o2d.stroke();
        if (hasE4Arc) {
          o2d.strokeStyle = 'rgba(5, 245, 255, 0.92)';
          o2d.lineWidth = (wantAllE3 ? 2.0 : 1.8) * dpr;
          o2d.beginPath();
          for (const ei of e3EdgeIds) {
            const s = edgesU32[ei * 2];
            const d = edgesU32[ei * 2 + 1];
            if (focusNode >= 0 && s !== focusNode && d !== focusNode) continue;
            if (nodeEmpTier[s] !== 4 && nodeEmpTier[d] !== 4) continue;
            const [x0, y0] = toPx(curPos[d * 2], curPos[d * 2 + 1]);
            const [x1, y1] = toPx(curPos[s * 2], curPos[s * 2 + 1]);
            const [cx, cy] = toPx(edgeCtrlF32[ei * 2], edgeCtrlF32[ei * 2 + 1]);
            o2d.moveTo(x0, y0);
            o2d.quadraticCurveTo(cx, cy, x1, y1);
          }
          o2d.stroke();
        }
      }
      // Electric-Cyan E4 raw-data verified halos (strictly E4 under PPLG v3!)
      if (e4NodeIds.size && (lensMode === LENS_EMPIRICAL || lensMode === LENS_STATUS || selectedId >= 0)) {
        o2d.lineWidth = (lensMode === LENS_EMPIRICAL ? 2.2 : 1.5) * dpr;
        o2d.setLineDash([]);
        for (const eid of e4NodeIds) {
          const dim = isDimmedBeacon(eid);
          o2d.strokeStyle = dim ? 'rgba(5, 245, 255, 0.18)' : '#05f5ff';
          const [px, py] = toPx(curPos[eid * 2], curPos[eid * 2 + 1]);
          const r = Math.max(4.5, nodeRadii[eid] * Math.min(2.2, Math.max(0.76, Math.sqrt(zoom))) * dpr * 0.68) + 3.0 * dpr;
          o2d.beginPath();
          o2d.arc(px, py, r, 0, Math.PI * 2);
          o2d.stroke();
        }
      }
      // White-Gold Triadic Nexus crowns in UNIFICATION lens
      if (lensMode === LENS_UNIFICATION && pciCrownIds.size) {
        o2d.lineWidth = 1.8 * dpr;
        o2d.setLineDash([]);
        for (const cid of pciCrownIds) {
          const [px, py] = toPx(curPos[cid * 2], curPos[cid * 2 + 1]);
          if (px < -20 || px > w + 20 || py < -20 || py > h + 20) continue;
          const dim = isDimmedBeacon(cid);
          o2d.strokeStyle = dim ? 'rgba(254, 240, 138, 0.18)' : '#fef08a';
          const r = Math.max(4.5, nodeRadii[cid] * Math.min(2.2, Math.max(0.76, Math.sqrt(zoom))) * dpr * 0.68) + 2.8 * dpr;
          o2d.beginPath();
          o2d.arc(px, py, r, 0, Math.PI * 2);
          o2d.stroke();
        }
      }
      // Solid Gold B3 verified hardware anchors (strictly B3!)
      if (b3VerifiedIds.size) {
        o2d.lineWidth = (lensMode === LENS_SILICON ? 2.1 : 1.5) * dpr;
        o2d.setLineDash([]);
        for (const bid of b3VerifiedIds) {
          const [px, py] = toPx(curPos[bid * 2], curPos[bid * 2 + 1]);
          if (px < -20 || px > w + 20 || py < -20 || py > h + 20) continue;
          const dim = isDimmedBeacon(bid);
          o2d.strokeStyle = dim ? 'rgba(250, 204, 21, 0.18)' : '#facc15';
          traceNodeShape2d(o2d, px, py, 9.8 * dpr, SHAPE_HEX);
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

    o2d.font = `${Math.round(10.5 * dpr)}px "Google Sans Code", ui-monospace, monospace`;
    // Priority 1: Focused / hovered / active live node
    const focusId = selectedId >= 0 ? selectedId : hoveredId;
    if (focusId >= 0 && focusId < rows.length) {
      const mTags = tagsByModId.get(focusId);
      const tagPrefix = mTags?.length ? `[${mTags[0].id}] ` : '';
      tryLabel(focusId, `${tagPrefix}${rows[focusId].path}`, '#38bdf8', '#ffffff', true);
    }
    // Priority 1.1: Always pin crisp optical labels for In-Flight Frontier Satellites, FAILED, WORKING, & Live Focus nodes
    if (!deltaMilestone && frontierVirtualByMod.size > 0) {
      o2d.font = `700 ${Math.round(9.5 * dpr)}px "Google Sans Code", ui-monospace, monospace`;
      for (const [, v] of frontierVirtualByMod.entries()) {
        const [vwx, vwy] = computeVirtualPos(v);
        const [px, py] = toPx(vwx, vwy);
        if (px < 4 * dpr || px > w - 4 * dpr || py < 18 * dpr || py > h - 44 * dpr) continue;
        const labelTxt = `✦ ${v.leaf} · IN-FLIGHT`;
        const tw = o2d.measureText(labelTxt).width;
        const boxW = tw + padX * 2;
        let x1 = px + 11 * dpr;
        if (x1 + boxW > w - 6 * dpr) x1 = px - 11 * dpr - boxW;
        x1 = Math.max(6 * dpr, Math.min(w - boxW - 6 * dpr, x1));
        const y1 = Math.max(6 * dpr, Math.min(h - boxH - 42 * dpr, py - 11 * dpr));
        placed.push([x1 - 3 * dpr, y1 - 2 * dpr, x1 + boxW + 3 * dpr, y1 + boxH + 2 * dpr]);
        o2d.fillStyle = 'rgba(4, 12, 22, 0.92)';
        o2d.fillRect(x1, y1, boxW, boxH);
        o2d.strokeStyle = 'rgba(56, 232, 255, 0.88)';
        o2d.lineWidth = 1.1;
        o2d.strokeRect(x1, y1, boxW, boxH);
        o2d.fillStyle = '#e0f2fe';
        o2d.textAlign = 'left';
        o2d.textBaseline = 'middle';
        o2d.fillText(labelTxt, x1 + padX, y1 + boxH * 0.5);
      }
    }
    if (!deltaMilestone && sessionLiveById.size > 0) {
      o2d.font = `600 ${Math.round(9.5 * dpr)}px "Google Sans Code", ui-monospace, monospace`;
      for (const [id, info] of sessionLiveById.entries()) {
        if (id === focusId || isHiddenBarrel(id) || !rows[id]) continue;
        const leaf = (rows[id].path || '').split('.').slice(-1)[0] || shortModName(rows[id].path);
        if (info.status === LIVE_FAILED) {
          tryLabel(id, `[FAIL] ${leaf}`, 'rgba(255, 82, 92, 0.92)', '#fecaca', true);
        } else if (info.status === LIVE_WORKING) {
          tryLabel(id, `[BUILD] ${leaf}`, 'rgba(56, 212, 255, 0.88)', '#e0f2fe', false);
        } else if (liveHotNow && id === lastFocusTarget.id) {
          tryLabel(id, `[LIVE] ${leaf}`, 'rgba(56, 212, 255, 0.82)', '#bae6fd', false);
        } else if (info.status === LIVE_BUILT && liveFocusEnabled) {
          const dur = fmtDurShort(info.elapsed_ms);
          tryLabel(id, dur ? `✓ ${leaf} ${dur}` : `✓ ${leaf}`, 'rgba(24, 232, 152, 0.72)', '#a7f3d0', false);
        }
      }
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
      o2d.font = `600 ${Math.round(9.5 * dpr)}px "Google Sans Code", ui-monospace, monospace`;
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
      o2d.font = `600 ${Math.round(9.5 * dpr)}px "Google Sans Code", ui-monospace, monospace`;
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
      o2d.font = `600 ${Math.round(9.5 * dpr)}px "Google Sans Code", ui-monospace, monospace`;
      for (const sid of siliconDirectIds) {
        if (sid === focusId) continue;
        const silMeta = siliconMap?.get(rows[sid]?.path);
        const leaf = (rows[sid]?.path || '').split('.').slice(-1)[0] || '';
        const lbl = silMeta ? `SoC · ${silMeta.label} (${leaf})` : `SoC · ${leaf}`;
        tryLabel(sid, lbl, '#22d3ee', '#e0f2fe', false);
      }
    }
    // Priority 2 & 3: Render crisp vector/DOM two-line editorial sector headers + haloed borderless landmark labels in #graph-labels
    if (labelsEl) {
      const lFrag = document.createDocumentFragment();
      const cssBoxes = [];
      const padC = 6;
      const tryCssBox = (cx, cy, bw, bh) => {
        const x1 = cx - bw * 0.5 - padC;
        const y1 = cy - bh * 0.5 - padC;
        const x2 = cx + bw * 0.5 + padC;
        const y2 = cy + bh * 0.5 + padC;
        for (let b = 0; b < cssBoxes.length; b++) {
          const o = cssBoxes[b];
          if (x1 < o[2] && x2 > o[0] && y1 < o[3] && y2 > o[1]) return false;
        }
        cssBoxes.push([x1, y1, x2, y2]);
        return true;
      };
      // Reserve space for already-pinned Canvas2D tactical badges (and focus aperture) so DOM labels never collide
      for (const b of placed) {
        cssBoxes.push([b[0] / dpr - 8, b[1] / dpr - 6, b[2] / dpr + 8, b[3] / dpr + 6]);
      }
      if (focusId >= 0 && focusId < nodeCount) {
        const [fpx, fpy] = toPx(curPos[focusId * 2], curPos[focusId * 2 + 1]);
        cssBoxes.push([fpx / dpr - 48, fpy / dpr - 42, fpx / dpr + 48, fpy / dpr + 42]);
      }
      const leftSafe = atlasOpen && cssW > 1020 ? 264 : 12;
      const rightSafe = cssW - 14;
      const topSafe = 18;
      const botSafe = cssH - 52;

      if (layoutMode === LAYOUT_RADIAL && !deltaMilestone) {
        // Clickable central LEAN 4 · CIC_0 sun anchor
        const [cpx, cpy] = toPx(0, 0);
        const cxCss = cpx / dpr;
        const cyCss = cpy / dpr;
        if (cxCss > leftSafe + 30 && cxCss < rightSafe - 30 && cyCss > topSafe + 20 && cyCss < botSafe - 20 && zoom < 2.6) {
          const coreBtn = document.createElement('button');
          coreBtn.type = 'button';
          coreBtn.className = 'glbl-core';
          coreBtn.dataset.tipKey = 'graph.core_anchor';
          coreBtn.textContent = 'LEAN 4 · CIC₀';
          coreBtn.style.left = `${Math.round(cxCss)}px`;
          coreBtn.style.top = `${Math.round(cyCss + 16)}px`;
          coreBtn.addEventListener('click', () => exitDrillToAtlas());
          lFrag.appendChild(coreBtn);
          cssBoxes.push([cxCss - 46, cyCss + 4, cxCss + 46, cyCss + 28]);
        }

        // Tier 0 & Tier 1 Macro Two-Line Editorial Domain Headers (clickable to drill into sector!)
        const mutedMacro = zoom >= 1.45 || selectedId >= 0;
        const sortedDom = areaSectorLabels.filter((s) => s.showMacroLabel).sort((a, b) => b.count - a.count);
        for (const sec of sortedDom) {
          // Place inside outer open territory of the sector so it stays crisp and grounded like Tau Ceti Atlas
          const rLbl = zoom >= 1.35 ? 0.96 : sec.r;
          const [rawX, rawY] = toPx(rLbl * Math.cos(sec.ang), rLbl * Math.sin(sec.ang));
          const xCss = rawX / dpr;
          const yCss = rawY / dpr;
          if (xCss < leftSafe - 40 || xCss > rightSafe + 40 || yCss < topSafe - 16 || yCss > botSafe + 16) continue;
          const estW = Math.max(76, sec.title.length * 7.6);
          const estH = 26;
          const sx = Math.max(leftSafe + estW * 0.5, Math.min(rightSafe - estW * 0.5, xCss));
          const sy = Math.max(topSafe + 12, Math.min(botSafe - 12, yCss));
          if (!tryCssBox(sx, sy, estW, estH)) continue;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `glbl-sector${mutedMacro && drilledDomainAid !== sec.aid ? ' is-muted' : ''}`;
          btn.dataset.tipKey = 'graph.sector_title';
          btn.dataset.tipLive = `${sec.title} (${sec.count} modules · ${sec.purePct}% pure) — click to zoom in`;
          btn.style.left = `${Math.round(sx)}px`;
          btn.style.top = `${Math.round(sy)}px`;
          const tSpan = document.createElement('span');
          tSpan.className = 'glbl-sec-t';
          tSpan.textContent = sec.title.toUpperCase();
          const sSpan = document.createElement('span');
          sSpan.className = 'glbl-sec-s';
          sSpan.textContent = `${sec.count} · ${sec.purePct}% pure`;
          btn.append(tSpan, sSpan);
          btn.addEventListener('click', () => drillToDomain(sec.aid));
          lFrag.appendChild(btn);
        }

        // Reserve collision boxes around the 12-o'clock depth-ring labels (L15/L30/L45/L60) so sub-sector titles never collide
        for (const frac of [0.25, 0.5, 0.75, 1.0]) {
          const rr = 0.255 + 0.705 * Math.sqrt(frac);
          const [rx, ry] = toPx(0, rr);
          const rxCss = rx / dpr;
          const ryCss = ry / dpr;
          cssBoxes.push([rxCss - 18, ryCss - 10, rxCss + 24, ryCss + 10]);
        }

        // Tier 1 Sub-Sector Editorial Titles (emerge softly at wide Tier 0 and bloom cleanly at Tier 1 zoom)
        const minSubSpan = zoom >= 1.2 ? 0.032 : cssW >= 1100 ? 0.095 : 0.16;
        const sortedSub = subSectorMeta.filter((ss) => ss.isSub && ss.span >= minSubSpan).sort((a, b) => b.count - a.count);
        for (const ss of sortedSub) {
          const rSub = zoom >= 1.3 ? 0.80 : 0.90;
          const [rawX, rawY] = toPx(rSub * Math.cos(ss.ang), rSub * Math.sin(ss.ang));
          const xCss = rawX / dpr;
          const yCss = rawY / dpr;
          if (xCss < leftSafe || xCss > rightSafe || yCss < topSafe || yCss > botSafe) continue;
          const estW = Math.max(70, ss.title.length * 6.5);
          if (!tryCssBox(xCss, yCss, estW, 22)) continue;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `glbl-sector is-sub${zoom < 1.15 ? ' is-overview' : ''}${selectedId >= 0 && drilledSubSectorId !== ss.id ? ' is-muted' : ''}`;
          btn.dataset.tipKey = 'graph.sector_title';
          btn.dataset.tipLive = `${ss.title} · ${ss.key} (${ss.count} modules · ${ss.purePct}% pure) — click to zoom in`;
          btn.style.left = `${Math.round(xCss)}px`;
          btn.style.top = `${Math.round(yCss)}px`;
          const tSpan = document.createElement('span');
          tSpan.className = 'glbl-sec-t';
          tSpan.textContent = ss.title;
          const sSpan = document.createElement('span');
          sSpan.className = 'glbl-sec-s';
          sSpan.textContent = `${ss.count}`;
          btn.append(tSpan, sSpan);
          btn.addEventListener('click', () => drillToSubSector(ss.id));
          lFrag.appendChild(btn);
        }
      }

      // Tier 1/2 Haloed Borderless Landmark Labels (PP-XXXX human titles, debt roots, hubs — ZERO black boxes!)
      if (!deltaMilestone && (zoom >= 1.15 || layoutMode === LAYOUT_PILLARS)) {
        let lmCount = 0;
        const lmCap = zoom >= 2.1 ? 36 : 24;
        for (const id of mesoLabelIds) {
          if (id === focusId || isHiddenBarrel(id) || !rows[id]) continue;
          if (selectedId >= 0 && stateF32[id * 4] === 0) continue;
          const [px, py] = toPx(curPos[id * 2], curPos[id * 2 + 1]);
          const xCss = px / dpr;
          const yCss = py / dpr - 7;
          if (xCss < leftSafe + 20 || xCss > rightSafe - 20 || yCss < topSafe + 12 || yCss > botSafe - 8) continue;
          const mTags = tagsByModId.get(id);
          const lbl = mTags?.length ? mTags[0].label : shortModName(rows[id].path);
          const estW = Math.min(200, Math.max(58, lbl.length * 6.4));
          if (!tryCssBox(xCss, yCss - 7, estW, 16)) continue;
          const sp = document.createElement('span');
          sp.className = `glbl-landmark${mTags?.length ? ' is-pillar' : debtHop[id] === 0 ? ' is-debt' : ''}`;
          sp.textContent = lbl;
          sp.style.left = `${Math.round(xCss)}px`;
          sp.style.top = `${Math.round(yCss)}px`;
          lFrag.appendChild(sp);
          if (++lmCount >= lmCap) break;
        }
      }

      // Tier 2/3 Micro Zoom (>= 2.25) -> borderless individual module leaves around visible neighborhood
      if (!deltaMilestone && zoom >= 2.25) {
        let mCount = 0;
        for (let i = 0; i < nodeCount && i < rows.length && mCount < 38; i++) {
          if (i === focusId || isHiddenBarrel(i) || !rows[i]) continue;
          if (selectedId >= 0 && stateF32[i * 4] === 0) continue;
          const [px, py] = toPx(curPos[i * 2], curPos[i * 2 + 1]);
          const xCss = px / dpr;
          const yCss = py / dpr - 6;
          if (xCss < leftSafe + 16 || xCss > rightSafe - 16 || yCss < topSafe + 10 || yCss > botSafe - 8) continue;
          const lbl = (rows[i].path || '').split('.').slice(-1)[0] || shortModName(rows[i].path);
          const estW = Math.min(180, Math.max(48, lbl.length * 5.8));
          if (!tryCssBox(xCss, yCss - 6, estW, 14)) continue;
          const sp = document.createElement('span');
          sp.className = 'glbl-landmark is-micro';
          sp.textContent = lbl;
          sp.style.left = `${Math.round(xCss)}px`;
          sp.style.top = `${Math.round(yCss)}px`;
          lFrag.appendChild(sp);
          mCount++;
        }
      }

      // Tier 3 Deep Focus Declaration Badge below selected node when zoomed deep (>= 3.2)
      if (!deltaMilestone && selectedId >= 0 && selectedId < rows.length && zoom >= 3.2) {
        const r = rows[selectedId];
        const [px, py] = toPx(curPos[selectedId * 2], curPos[selectedId * 2 + 1]);
        const xCss = px / dpr;
        const yCss = py / dpr + 20;
        if (xCss > leftSafe + 20 && xCss < rightSafe - 20 && yCss > topSafe + 16 && yCss < botSafe - 10) {
          const sp = document.createElement('span');
          sp.className = 'glbl-landmark is-focus';
          sp.textContent = `${r.theorems || 0} thms · ${r.decls || 0} decls · L${layerDepth[selectedId]}/${maxLayer}`;
          sp.style.left = `${Math.round(xCss)}px`;
          sp.style.top = `${Math.round(yCss)}px`;
          lFrag.appendChild(sp);
        }
      }

      labelsEl.replaceChildren(lFrag);
    }

    // 6. Position Floating Anchored Live Callout on Desktop (supports both indexed nodes and in-flight frontier beacons!)
    if (calloutEl && !calloutEl.hidden && activeCalloutEvent && cssW > 767) {
      const pt = resolveEndpointWorld(activeCalloutEvent.nodeId, activeCalloutEvent.virtualMod);
      if (pt) {
        const [px, py] = toPx(pt[0], pt[1]);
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
  }

  const reducedMotion = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  const BEACON_THROTTLE_MS = 55; // ~18 FPS for passive live-beacon pulsing when user is idle

  function clearBeaconTimer() {
    if (beaconTimer) {
      clearTimeout(beaconTimer);
      beaconTimer = 0;
    }
  }

  // =========================================================================
  // Lazy 3D α Minkowski Causal Observatory Toggle & Toolbar Controls (+0 B cold boot)
  // =========================================================================
  let btn3dAlpha = el('graph-3d-alpha');
  let zGroup3dEl = el('graph-3d-z-group');
  let btnDirector3d = el('graph-director');
  let btnAmbient3d = el('graph-ambient');
  if (layoutGroupEl && !btn3dAlpha) {
    btn3dAlpha = document.createElement('button');
    btn3dAlpha.id = 'graph-3d-alpha';
    btn3dAlpha.className = 'btn g-3d-alpha-btn';
    btn3dAlpha.type = 'button';
    btn3dAlpha.setAttribute('aria-pressed', 'false');
    btn3dAlpha.title = '3D α Ray-Traced Minkowski Causal Observatory (lazy WebGPU / WebGL2)';
    btn3dAlpha.textContent = '3D α';
    layoutGroupEl.insertAdjacentElement('afterend', btn3dAlpha);
  }
  if (btn3dAlpha && !zGroup3dEl) {
    zGroup3dEl = document.createElement('div');
    zGroup3dEl.id = 'graph-3d-z-group';
    zGroup3dEl.className = 'flag-group g-seg g-3d-z-group';
    zGroup3dEl.setAttribute('role', 'group');
    zGroup3dEl.setAttribute('aria-label', '3D Z-axis invariant');
    zGroup3dEl.hidden = true;
    for (const [zm, lbl, tip] of [
      [0, 'Z: CAUSAL', 'Minkowski Causal DAG Depth (67 strictly monotonic strata)'],
      [1, '8-STACK', '8-Layer Silicon-to-Cosmos Trust Stack planes'],
      [2, 'DEBT', 'Epistemic Debt Potential Well (pure upper crown, debt pulled downward)'],
    ]) {
      const b = document.createElement('button');
      b.className = zm === 0 ? 'fbtn active' : 'fbtn';
      b.type = 'button';
      b.dataset.zmode = String(zm);
      b.setAttribute('aria-pressed', zm === 0 ? 'true' : 'false');
      b.title = tip;
      b.textContent = lbl;
      zGroup3dEl.appendChild(b);
    }
    btn3dAlpha.insertAdjacentElement('afterend', zGroup3dEl);
  }
  if (zGroup3dEl && !btnDirector3d) {
    btnDirector3d = document.createElement('button');
    btnDirector3d.id = 'graph-director';
    btnDirector3d.className = 'btn g-3d-sub-btn';
    btnDirector3d.type = 'button';
    btnDirector3d.setAttribute('aria-pressed', 'false');
    btnDirector3d.title = 'Bounded Kinematic Hysteresis Auto-Director (D)';
    btnDirector3d.textContent = 'DIRECTOR';
    btnDirector3d.hidden = true;
    zGroup3dEl.insertAdjacentElement('afterend', btnDirector3d);
  }
  if (btnDirector3d && !btnAmbient3d) {
    btnAmbient3d = document.createElement('button');
    btnAmbient3d.id = 'graph-ambient';
    btnAmbient3d.className = 'btn g-3d-sub-btn g-3d-ambient-btn';
    btnAmbient3d.type = 'button';
    btnAmbient3d.setAttribute('aria-pressed', 'false');
    btnAmbient3d.title = '32-inch 4K Chromeless Ambient Active-Screensaver Mode (V)';
    btnAmbient3d.textContent = '⛶ AMBIENT';
    btnDirector3d.insertAdjacentElement('afterend', btnAmbient3d);
  }

  function sync3DToolbarUi(on) {
    if (btn3dAlpha) {
      btn3dAlpha.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn3dAlpha.classList.toggle('active', on);
    }
    if (zGroup3dEl) zGroup3dEl.hidden = !on;
    if (btnDirector3d) {
      btnDirector3d.hidden = !on;
      if (!on) {
        btnDirector3d.classList.remove('active');
        btnDirector3d.setAttribute('aria-pressed', 'false');
      }
    }
  }

  function syncDirectorBtn(on) {
    if (!btnDirector3d) return;
    btnDirector3d.classList.toggle('active', Boolean(on));
    btnDirector3d.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function syncAmbientBtn(on) {
    if (!btnAmbient3d) return;
    btnAmbient3d.classList.toggle('active', Boolean(on));
    btnAmbient3d.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function set3DZMode(mode) {
    const m = mode === 1 ? 1 : mode === 2 ? 2 : 0;
    activeZMode3D = m;
    if (zGroup3dEl) {
      for (const b of zGroup3dEl.querySelectorAll('.fbtn')) {
        const isAct = Number(b.dataset.zmode) === m;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      }
    }
    graph3d?.setZMode(m);
  }

  async function set3DAlpha(enable, { directorOn = null, ambientOn = null } = {}) {
    const next = Boolean(enable);
    want3DAlpha = next;
    if (next) {
      if (directorOn !== null) pendingDirectorOn = directorOn;
      if (ambientOn !== null) pendingAmbientOn = ambientOn;
      sync3DToolbarUi(true);
      if (!graph3d && !graph3dLoading) {
        graph3dLoading = true;
        try {
          const { createGraph3DEngine } = await import(`./graph_3d.js${new URL(import.meta.url).search}`);
          if (!running) return;
          graph3d = await createGraph3DEngine({
            stageEl,
            labelsEl,
            calloutEl,
            graphWasm,
            nodeCount,
            edgeCount,
            rows,
            nodePaths,
            areaIds,
            nodeFlags,
            nodeRadii,
            nodeShapes,
            nodeAxiomMask,
            nodeScopeGrade,
            nodeEmpTier,
            nodeBridgeTier,
            nodeConstrPct,
            nodeElabMs,
            nodeDagNodes,
            epistF32,
            metricsF32,
            extMetaF32,
            stateF32,
            liveF32,
            layerDepth,
            debtHop,
            blastSize,
            outAdj,
            inAdj,
            barrelIds,
            pillarIds,
            siliconDirectIds,
            siliconConeIds,
            areaSectorLabels,
            subSectorMeta,
            resolveModuleId,
            onOpenLiveFeed,
            onOpenSource,
            onDirectorChange: syncDirectorBtn,
            onAmbientChange: syncAmbientBtn,
            getViewState: () => ({
              lensMode,
              sizeMode,
              selectedId,
              hoveredId,
              hasSearch,
              liveFocusEnabled,
            }),
            getActiveCallout: () => activeCalloutEvent,
            onHoverNode: (hit) => {
              if (hit === hoveredId) return;
              hoveredId = hit;
              if (graphWasm.compute_hover_hood) {
                graphWasm.compute_hover_hood(selectedId < 0 ? hit : -1);
                for (let i = 0; i < nodeCount; i++) liveF32[i * 4 + 2] = hoverTagU8[i];
                liveDirty = true;
              }
              if (selectedId < 0 && !selectedVirtualMod) {
                updateInspector(hit, null);
              }
              notify3DDirty({ nodes: true, capsules: true });
            },
            onSelectNode: (hit) => {
              selectedVirtualMod = '';
              selectedId = hit;
              if (hit >= 0) {
                drilledDomainAid = areaIds[hit];
                const ssId = subSectorOfNode[hit];
                drilledSubSectorId = ssId < subSectorMeta.length && subSectorMeta[ssId]?.isSub ? ssId : -1;
              }
              const stats = computeCone(selectedId);
              updateInspector(selectedId, selectedId >= 0 ? stats : null);
              updateBreadcrumbs();
              notify3DDirty({ nodes: true, capsules: true });
            },
            onStatusText: (txt) => {
              if (statusEl) statusEl.textContent = txt;
            },
          });
          if (!running) {
            graph3d.destroy();
            graph3d = null;
            return;
          }
          if (activeZMode3D !== 0) graph3d.setZMode(activeZMode3D);
          if (rawLatestBuild) graph3d.ingestBuildSnapshot(rawLatestBuild);
        } catch (err) {
          console.warn('[graph] Failed to mount 3D α:', err?.message || err);
          want3DAlpha = false;
          pendingDirectorOn = null;
          pendingAmbientOn = null;
          sync3DToolbarUi(false);
          return;
        } finally {
          graph3dLoading = false;
        }
      }
      if (graph3d && want3DAlpha) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        graph3d.setPaused(paused);
        if (!graph3d.isActive() || graph3d.isExiting()) graph3d.enter3D({ panX, panY, zoom });
        if (pendingDirectorOn !== null) {
          const dVal = pendingDirectorOn;
          pendingDirectorOn = null;
          graph3d.setDirectorEnabled(dVal);
        }
        if (pendingAmbientOn !== null) {
          const aVal = pendingAmbientOn;
          pendingAmbientOn = null;
          graph3d.setAmbientMode(aVal);
        }
      }
    } else {
      pendingDirectorOn = null;
      pendingAmbientOn = null;
      sync3DToolbarUi(false);
      syncAmbientBtn(false);
      if (graph3d?.isActive()) {
        graph3d.exit3D({ panX, panY, zoom }, () => {
          lastOverlayTs = 0;
          lastCamKey = '';
          wakeGraph(900);
        });
      }
    }
  }

  btn3dAlpha?.addEventListener('click', () => {
    set3DAlpha(!want3DAlpha);
  }, { signal: sig });
  zGroup3dEl?.addEventListener('click', (e) => {
    const b = e.target.closest('.fbtn');
    if (b?.dataset.zmode != null) set3DZMode(Number(b.dataset.zmode));
  }, { signal: sig });
  btnDirector3d?.addEventListener('click', () => {
    if (!graph3d?.isActive() || graph3d.isExiting()) {
      set3DAlpha(true, { directorOn: true });
    } else {
      graph3d.setDirectorEnabled(!graph3d.isDirectorEnabled());
    }
  }, { signal: sig });
  btnAmbient3d?.addEventListener('click', () => {
    if (graph3d?.isAmbientMode()) {
      graph3d.setAmbientMode(false);
    } else {
      set3DAlpha(true, { directorOn: true, ambientOn: true });
    }
  }, { signal: sig });

  function scheduleNextFrame() {
    if (!frameLoopReady || !running || paused || document.hidden || rafId || graph3d?.isActive()) return;
    clearBeaconTimer();
    rafId = requestAnimationFrame(frame);
  }

  function wakeGraph(lingerMs = 500) {
    if (!frameLoopReady || !running || paused) return;
    clearBeaconTimer();
    idleUntilTs = Math.max(idleUntilTs, performance.now() + lingerMs);
    lastIdleStatus = false;
    lastFrameTs = performance.now();
    scheduleNextFrame();
  }

  const graphViewRoot = document.getElementById('graph-view');
  const onGraphActivity = () => wakeGraph(550);
  if (graphViewRoot) {
    for (const evName of ['pointerdown', 'pointermove', 'wheel', 'click', 'keydown', 'input', 'change']) {
      graphViewRoot.addEventListener(evName, onGraphActivity, { passive: true, capture: true, signal: sig });
    }
  }
  window.addEventListener('resize', onGraphActivity, { passive: true, signal: sig });

  const onVisibilityChange = () => {
    if (document.hidden) {
      clearBeaconTimer();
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
  document.addEventListener('visibilitychange', onVisibilityChange, { signal: sig });

  function frame(ts) {
    rafId = 0;
    if (!running || paused || document.hidden) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    // Step smooth camera glide (Fly-To / Follow-Cam)
    if (camTarget) {
      if (reducedMotion) {
        panX = camTarget.panX;
        panY = camTarget.panY;
        zoom = camTarget.zoom;
        camTarget = null;
      } else {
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
          const item = traceTimeline[replayCursor];
          animateEventOnGraph(item?.ev || item, { followCamera: followEnabled, paintCallout: true, resolved: item?.resolved || null });
        }
        syncScrubberUi();
      }
    }

    // SIMD128 anchored spring-damper physics in graph.wasm (0Hz idle once settled; preserves step_layout fallback)
    const lerpK = Math.min(0.35, Math.max(0.05, dt * 8.5));
    if (homeDirty) layoutMoving = true;
    const wasMoving = layoutMoving;
    if (layoutMoving) {
      layoutMoving = graphWasm.step_physics
        ? graphWasm.step_physics(layoutMode, dt) !== 0
        : graphWasm.step_layout(layoutMode, lerpK) !== 0;
    }
    if (!gpuCtx) {
      const pulseDecay = Math.pow(0.36, dt);
      const flashDecay = Math.pow(0.24, dt);
      const heatDecay = Math.pow(0.996, dt);
      for (let i = 0; i < nodeCount; i++) {
        stateF32[i * 4 + 1] *= pulseDecay;
        stateF32[i * 4 + 3] *= heatDecay;
        liveF32[i * 4 + 1] *= flashDecay;
        nodeHeat[i] = stateF32[i * 4 + 3];
      }
    } else if (sessionLiveById.size > 0) {
      // Mirror GPU flash decay in CPU shadow array for active session nodes so hover/cone uploads never re-fire expired flashes
      const pulseDecay = Math.pow(0.36, dt);
      const flashDecay = Math.pow(0.24, dt);
      for (const id of sessionLiveById.keys()) {
        if (liveF32[id * 4 + 1] > 1e-3) liveF32[id * 4 + 1] *= flashDecay;
        else liveF32[id * 4 + 1] = 0;
        if (stateF32[id * 4 + 1] > 1e-3) stateF32[id * 4 + 1] *= pulseDecay;
        else stateF32[id * 4 + 1] = 0;
      }
    }

    const { w, h, dpr, cssW, cssH } = cachedDims;
    const aspect = w / Math.max(1, h);

    if (gpuCtx) {
      const {
        device, ctx, homeBuf, stateBuf, liveBuf, edgeCtrlBuf, epistBuf, metricsBuf, radiiBuf, particleBuf,
        computeParamBuf, particleParamBuf, viewBuf,
        computePipe, computeBG, pCompPipe, pCompBG,
        edgePipe, edgeBG, pRendPipe, pRendBG, nodePipe, nodeBG,
      } = gpuCtx;
      // Sync bit-identical SIMD128 physics curPos ONLY while moving (0 bytes uploaded at rest!)
      if (homeDirty || wasMoving) {
        device.queue.writeBuffer(homeBuf, 0, relaxEnabled ? targetPos : curPos);
        homeDirty = false;
      }
      if (edgeCtrlDirty) {
        device.queue.writeBuffer(edgeCtrlBuf, 0, edgeCtrlF32);
        edgeCtrlDirty = false;
      }
      if (stateDirty) {
        device.queue.writeBuffer(stateBuf, 0, stateF32);
        stateDirty = false;
      }
      if (liveDirty) {
        device.queue.writeBuffer(liveBuf, 0, liveF32);
        liveDirty = false;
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
        // Upload only the fiber photon half [0..FIBER_PARTICLES) so in-flight burst sparks keep gliding smoothly
        device.queue.writeBuffer(particleBuf, 0, particleF32, 0, FIBER_PARTICLES * 8);
        particlesDirty = false;
      }
      if (pendingSparkSlices.length) {
        for (let si = 0; si < pendingSparkSlices.length; si++) {
          const sl = pendingSparkSlices[si];
          device.queue.writeBuffer(particleBuf, sl.start * 32, particleF32, sl.start * 8, sl.count * 8);
        }
        pendingSparkSlices.length = 0;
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
      vParamsF32[13] = wireMode;
      vParamsF32[14] = hoveredId >= 0 && selectedId < 0 ? 1.0 : 0.0;
      vParamsF32[15] = liveFocusEnabled ? 1.0 : 0.0;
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

      // Restrained Half-Res Separable OLED HDR Bloom (glow emitters + sparks -> H-blur -> V-blur)
      const b = ensureBloomTargets(w, h);
      if (b) {
        const gpass = enc.beginRenderPass({
          colorAttachments: [{ view: b.viewA, clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }],
        });
        gpass.setPipeline(b.glowPipe);
        gpass.setBindGroup(0, b.glowBG);
        gpass.draw(6, nodeCount);
        gpass.setPipeline(b.pBloomPipe);
        gpass.setBindGroup(0, b.pBloomBG);
        gpass.draw(6, PARTICLE_COUNT);
        gpass.end();

        const hpass = enc.beginRenderPass({
          colorAttachments: [{ view: b.viewB, clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }],
        });
        hpass.setPipeline(b.blurPipe);
        hpass.setBindGroup(0, b.blurHBG);
        hpass.draw(3);
        hpass.end();

        const vpass = enc.beginRenderPass({
          colorAttachments: [{ view: b.viewA, clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }],
        });
        vpass.setPipeline(b.blurPipe);
        vpass.setBindGroup(0, b.blurVBG);
        vpass.draw(3);
        vpass.end();
      }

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
      rpass.setPipeline(nodePipe);
      rpass.setBindGroup(0, nodeBG);
      rpass.draw(6, nodeCount);
      rpass.setPipeline(pRendPipe);
      rpass.setBindGroup(0, pRendBG);
      rpass.draw(6, PARTICLE_COUNT);
      if (b) {
        rpass.setPipeline(b.compPipe);
        rpass.setBindGroup(0, b.compBG);
        rpass.draw(3);
      }
      rpass.end();
      device.queue.submit([enc.finish()]);
    }

    // Only redraw Canvas2D overlay when WebGPU is absent or visual state/reticles actually animate (0Hz idle Standby!)
    const camKey = `${panX.toFixed(4)}|${panY.toFixed(4)}|${zoom.toFixed(4)}|${hoveredId}|${selectedId}|${hoveredVirtualMod}|${selectedVirtualMod}|${layoutMode}|${lensMode}|${sizeMode}|${wireMode}|${liveFocusEnabled ? 1 : 0}|${showCandidates ? 1 : 0}|${activeShapeFilter}|${deltaMilestone?.id || ''}|${customIsolateSet?.label || ''}|${sessionLiveById.size}|${frontierVirtualByMod.size}|${drilledDomainAid}|${drilledSubSectorId}|${hoveredSectorAid}|${hoveredSubSectorId}|${horizonMode}|${atlasOpen ? 1 : 0}|${w}x${h}`;
    const hasAnimOverlay =
      traceArcs.length > 0 ||
      burstRings.length > 0 ||
      builtToasts.length > 0 ||
      workingLiveCount > 0 ||
      (isLiveExpeditionHot() && (frontierVirtualByMod.size > 0 || lastFocusTarget.id >= 0 || Boolean(lastFocusTarget.virtualMod))) ||
      (!gpuCtx && ts < sparksActiveUntil);
    const overlayDirty = !gpuCtx || layoutMoving || wasMoving || dragging || camTarget !== null || camKey !== lastCamKey;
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
    const needsFullRate = Boolean(
      layoutMoving ||
      wasMoving ||
      dragging ||
      camTarget !== null ||
      rippleQueue.length > 0 ||
      isPlaying ||
      traceArcs.length > 0 ||
      burstRings.length > 0 ||
      stateDirty ||
      liveDirty ||
      epistDirty ||
      homeDirty ||
      ts < idleUntilTs ||
      (!reducedMotion && ts < sparksActiveUntil)
    );
    const passiveBeaconOnly = Boolean(
      !needsFullRate &&
      !reducedMotion &&
      (workingLiveCount > 0 || builtToasts.length > 0 || isLiveExpeditionHot())
    );
    if (needsFullRate) {
      scheduleNextFrame();
    } else if (passiveBeaconOnly) {
      clearBeaconTimer();
      beaconTimer = setTimeout(() => {
        beaconTimer = 0;
        scheduleNextFrame();
      }, BEACON_THROTTLE_MS);
    } else if (!lastIdleStatus) {
      lastIdleStatus = true;
      if (statusEl) {
        statusEl.textContent = `${backendName} · ${nodeCount.toLocaleString()}n · ${edgeCount.toLocaleString()}e · 0Hz IDLE`;
      }
    }
  }

  // Ingestion APIs from LiveTraceRoom & Colab Build Telemetry
  let lastSessionObj = null;
  function updateStreamSession(session) {
    if (!session) return;
    lastSessionObj = session;
    const prevLive = liveStreamActive;
    liveStreamActive = Boolean(session.active);
    if (session.active_module) {
      const clean = normalizeGraphModPath(session.active_module);
      if (clean) {
        const sid = resolveModuleId(clean);
        if (sid >= 0) recordFocusTarget(sid, '', session.updated_at || Date.now(), 'working');
        else if (upsertFrontierVirtual(clean, { status: LIVE_WORKING, ts: session.updated_at || Date.now(), lastOp: 'ACTIVE' })) {
          recordFocusTarget(-1, clean, session.updated_at || Date.now(), 'working');
        }
      }
    }
    if (hudDotEl) hudDotEl.className = liveStreamActive ? 'dot streaming' : 'dot online';
    if (hudStreamEl) {
      const v = plain(session.viewers);
      const mdl = session.model ? ` · ${session.model}` : '';
      hudStreamEl.textContent = liveStreamActive ? `LIVE (${v}v${mdl})` : `STANDBY (${v}v · ${traceTimeline.length} ev)`;
    }
    if (prevLive !== liveStreamActive) rebuildParticles();
    renderFreshnessPill();
    renderLiveSignalRail();
    syncScrubberUi();
  }

  function ingestTraceEvents(events, kind = 'batch', session = null, { skipRawStore = false } = {}) {
    if (session) {
      lastSessionObj = session;
      liveStreamActive = Boolean(session.active);
    }
    if (kind === 'reset') {
      if (!skipRawStore) {
        rawTraceEvents.length = 0;
        rawSeenSeqs.clear();
      }
      traceTimeline.length = 0;
      seenSeqs.clear();
      traceArcs.length = 0;
      builtToasts.length = 0;
      tracesByModId.clear();
      tracesByVirtualMod.clear();
      sessionLiveById.clear();
      frontierVirtualByMod.clear();
      virtualLeafToPath.clear();
      recentFocusRing.length = 0;
      lastFocusTarget = { id: -1, virtualMod: '' };
      liveTacticCounts.clear();
      for (const k of Object.keys(liveOpCounts)) liveOpCounts[k] = 0;
      latestExpeditionHeadline = null;
      nodeHeat.fill(0);
      liveF32.fill(0);
      for (let i = 0; i < nodeCount; i++) stateF32[i * 4 + 3] = 0;
      replayCursor = -1;
      lastTraceNode = -1;
      lastTraceVirt = '';
      stateDirty = true;
      liveDirty = true;
      renderLiveSignalRail();
      rebuildParticles();
    }
    if (!Array.isArray(events) || !events.length) {
      syncScrubberUi();
      return;
    }

    // Preserve every incoming event losslessly in rawTraceEvents so toggling Session Horizon (6h / 24h / Commit) projects faithfully without data loss
    if (!skipRawStore) {
      for (const ev of events) {
        if (!ev) continue;
        if (ev.seq && rawSeenSeqs.has(ev.seq)) continue;
        if (ev.seq) rawSeenSeqs.add(ev.seq);
        rawTraceEvents.push(ev);
      }
    }

    const isLiveBatch = kind === 'batch';
    if (isLiveBatch) lastLiveBatchAt = performance.now();
    const horizonStartMs = computeHorizonStartMs();

    const newlyResolved = [];
    let needsSort = false;
    let maxExistingSeq = traceTimeline.length ? (traceTimeline[traceTimeline.length - 1].ev?.seq || 0) : 0;
    for (const ev of events) {
      if (!ev) continue;
      if (ev.seq && seenSeqs.has(ev.seq)) continue;
      // Project only events inside the active Session Horizon during hello/reset/reprojection (never deletes rawTraceEvents!)
      if (!isLiveBatch && ev.ts > 0 && ev.ts < horizonStartMs) {
        if (ev.seq) seenSeqs.add(ev.seq);
        continue;
      }
      const resolved = resolveEventTargets(ev);
      const { primaryId: id, primaryVirt: vMod, op } = resolved;
      const primaryMod = id >= 0 && rows[id] ? rows[id].path : vMod || normalizeGraphModPath(ev.module);
      const noise = isNoiseTraceEvent(ev);
      if (!noise) {
        recordOpTelemetry(ev, op, primaryMod, isLiveBatch);
      }
      if (id < 0 && !vMod) {
        if (ev.seq) seenSeqs.add(ev.seq);
        continue;
      }
      if (ev.seq) seenSeqs.add(ev.seq);
      if (!resolved.carriedOver) {
        recordFocusTarget(id, vMod, ev.ts || Date.now(), op.kind);
      }
      if (isLiveBatch && ev.seq && !noise) freshTraceAt.set(ev.seq, performance.now());
      const seqNum = ev.seq || 0;
      if (seqNum < maxExistingSeq) needsSort = true;
      else maxExistingSeq = seqNum;
      const item = { ev, id, virtualMod: vMod, pk: op.pulseKind, resolved };
      traceTimeline.push(item);
      if (id >= 0) {
        if (!tracesByModId.has(id)) tracesByModId.set(id, []);
        tracesByModId.get(id).push(ev);
      } else if (vMod) {
        if (!tracesByVirtualMod.has(vMod)) tracesByVirtualMod.set(vMod, []);
        tracesByVirtualMod.get(vMod).push(ev);
      }
      newlyResolved.push(item);
    }
    if (needsSort && traceTimeline.length > 1) {
      traceTimeline.sort((a, b) => (a.ev?.seq || 0) - (b.ev?.seq || 0));
    }

    if (!newlyResolved.length) {
      renderLiveSignalRail();
      syncScrubberUi();
      return;
    }

    if (kind === 'hello' || kind === 'reset') {
      // Populate Session Accomplishment Map + Live Expedition state from recent history
      const total = traceTimeline.length;
      const batchLen = newlyResolved.length;
      let statusChanged = false;
      for (let k = 0; k < batchLen; k++) {
        const { ev, id, virtualMod, pk, resolved } = newlyResolved[k];
        const recency = 0.25 + 0.75 * ((k + 1) / batchLen);
        const noise = isNoiseTraceEvent(ev);
        if (id >= 0) {
          if (recency * 0.85 > nodeHeat[id]) {
            nodeHeat[id] = Math.min(1.0, recency * 0.85);
            stateF32[id * 4 + 3] = nodeHeat[id];
          }
          epistF32[id * 4 + 3] = Math.min(3, pk);
          if (!noise && !resolved?.carriedOver) {
            const ls = classifyLiveStatusForEvent(ev, resolved?.op);
            const dm = typeof ev?.text === 'string' ? BUILT_MS_RE.exec(ev.text) : null;
            const durMs = dm ? Math.round(parseFloat(dm[1]) * (dm[2] === 's' ? 1000 : 1)) : 0;
            if (
              setNodeLiveStatus(id, ls, {
                ts: ev.ts || 0,
                elapsed_ms: ls === LIVE_BUILT ? durMs : 0,
                flash: 0,
                triggerImpulse: false,
                text: ev.text || '',
              })
            ) {
              statusChanged = true;
            }
          }
        } else if (virtualMod && !noise && !resolved?.carriedOver) {
          const vls = classifyLiveStatusForEvent(ev, resolved?.op);
          upsertFrontierVirtual(virtualMod, {
            status: vls === LIVE_ACTIVE ? LIVE_WORKING : vls,
            ts: ev.ts || 0,
            lastOp: resolved?.op?.code || 'LIVE',
            text: ev.text || '',
          });
          statusChanged = true;
        }
      }
      stateDirty = true;
      epistDirty = true;
      traceArcs.length = 0;
      lastTraceNode = -1;
      lastTraceVirt = '';
      replayCursor = total - 1;
      renderLiveSignalRail();
      if (statusChanged || isLiveExpeditionHot()) rebuildParticles();

      // When entering #graph during an actively running live expedition, animate the last few live ticks so action is visible on frame 1!
      if (liveStreamActive) {
        const tailStart = Math.max(0, total - 6);
        let chosenItem = traceTimeline[replayCursor];
        for (let k = tailStart; k < total; k++) {
          const it = traceTimeline[k];
          if (!isNoiseTraceEvent(it.ev)) {
            chosenItem = it;
            animateEventOnGraph(it.ev, { followCamera: false, paintCallout: false, resolved: it.resolved });
          }
        }
        if (chosenItem) {
          showCallout(chosenItem.ev, chosenItem.id, chosenItem.virtualMod);
        }
      }
      lastOverlayTs = 0;
    } else {
      // Live incoming batch
      const pinnedAtHead = !isPlaying && replayCursor >= traceTimeline.length - newlyResolved.length - 1;
      for (const item of newlyResolved) {
        if (pinnedAtHead) {
          animateEventOnGraph(item.ev, {
            followCamera: followEnabled,
            paintCallout: !isNoiseTraceEvent(item.ev),
            resolved: item.resolved,
          });
        }
      }
      if (pinnedAtHead) replayCursor = traceTimeline.length - 1;
    }

    if (selectedId >= 0) {
      updateInspector(selectedId, computeCone(selectedId));
    } else if (selectedVirtualMod) {
      updateVirtualInspector(selectedVirtualMod);
    }
    if (lastSessionObj) updateStreamSession(lastSessionObj);
    else syncScrubberUi();
  }

  function ingestBuildSnapshot(build, { skipRawStore = false } = {}) {
    if (!build || !Array.isArray(build.modules)) return;
    if (!skipRawStore) rawLatestBuild = build;
    let maxMs = 100;
    for (const m of build.modules) {
      const ms = (m.elab_ms || 0) + (m.kernel_ms || 0) + (m.elapsed_ms || 0) * 0.25;
      if (ms > maxMs) maxMs = ms;
    }
    const isRunning = build.status === 'running';
    const horizonStartMs = computeHorizonStartMs();
    let statusChanged = false;
    for (const m of build.modules) {
      if (!m?.module) continue;
      colabModStats.set(m.module, m);
      const id = resolveModuleId(m.module);
      if (id < 0) continue;
      const modTs = Number(m.ts || build.updated_at || 0);
      const inHorizon = isRunning || (modTs > 0 && modTs >= horizonStartMs);
      if (!inHorizon) continue;
      const ms = (m.elab_ms || 0) + (m.kernel_ms || 0) + (m.elapsed_ms || 0) * 0.25;
      const norm = Math.min(1, 0.35 + (0.65 * Math.log2(ms + 1)) / Math.log2(maxMs + 2));
      epistF32[id * 4 + 2] = Math.max(epistF32[id * 4 + 2], norm);
      nodeHeat[id] = Math.max(nodeHeat[id], norm * 0.72);
      stateF32[id * 4 + 3] = nodeHeat[id];
      const nextCode = m.status === 'failed' ? LIVE_FAILED : m.status === 'building' || m.status === 'running' ? LIVE_WORKING : LIVE_BUILT;
      const prev = sessionLiveById.get(id);
      const isFresh = isRunning && (!prev || prev.status !== nextCode);
      if (
        setNodeLiveStatus(id, nextCode, {
          ts: modTs || Date.now(),
          elapsed_ms: m.elapsed_ms || 0,
          flash: isFresh ? 1.0 : 0,
          triggerImpulse: isFresh,
        })
      ) {
        statusChanged = true;
      }
      epistF32[id * 4 + 3] = nextCode === LIVE_FAILED ? 3 : 2;
    }
    stateDirty = true;
    epistDirty = true;
    renderLiveSignalRail();
    if (statusChanged) rebuildParticles();
    if (selectedId >= 0) {
      updateInspector(selectedId, computeCone(selectedId));
    }
    lastOverlayTs = 0;
    if (graph3d?.isActive()) graph3d.ingestBuildSnapshot(build);
    wakeGraph(600);
  }

  resizeCanvases();
  {
    let initAtlasOpen = typeof window !== 'undefined' && window.innerWidth >= 1360;
    try {
      const saved = localStorage.getItem('ppl_graph_atlas_open');
      atlasAuto = initAtlasOpen && saved !== '1' && saved !== '0';
      if (saved === '1') initAtlasOpen = true;
      else if (saved === '0') initAtlasOpen = false;
    } catch (_) {}
    setAtlasOpen(initAtlasOpen, false, false);
    const initCam = defaultCameraForLayout(layoutMode);
    panX = initCam.panX;
    panY = initCam.panY;
    zoom = initCam.zoom;
  }
  refreshFlagBits();
  setLens('status');
  rebuildParticles();
  renderAtlasDrawer();
  updateInspector(-1, null);
  updateBreadcrumbs();
  renderFreshnessPill();
  syncScrubberUi();
  frameLoopReady = true;
  scheduleNextFrame();
  if (typeof location !== 'undefined') {
    const sp = new URLSearchParams(location.search);
    if (sp.get('ambient') === '1' || sp.get('tv') === '1') {
      set3DAlpha(true, { directorOn: true, ambientOn: true });
    } else if (sp.get('3d') === '1') {
      set3DAlpha(true);
    }
  }

  return {
    setPaused(nextPaused) {
      const p = Boolean(nextPaused);
      if (paused === p) return;
      paused = p;
      graph3d?.setPaused(p);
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
        wakeGraph(700);
      }
    },
    set3DAlpha,
    set3DZMode,
    get3DState: () => graph3d?.getDebugState() || null,
    pulseModule(modPath) {
      animateEventOnGraph({ seq: 0, ts: Date.now(), kind: 'thinking', module: modPath, text: 'Active module pulse' }, { followCamera: followEnabled, paintCallout: false });
      wakeGraph(800);
    },
    ingestTraceEvents(...a) { ingestTraceEvents(...a); wakeGraph(800); },
    ingestBuildSnapshot(...a) { ingestBuildSnapshot(...a); wakeGraph(600); },
    ingestActiveModules,
    updateStreamSession(...a) { updateStreamSession(...a); wakeGraph(600); },
    refreshSiliconMap(nextMap) {
      rebuildSiliconAndShapes(nextMap);
      refreshFlagBits();
      renderShapeLegend();
      if (selectedId >= 0) updateInspector(selectedId, null);
      wakeGraph(500);
    },
    flyToModule(modPath, { select = true, targetZoom = 2.5 } = {}) {
      const id = resolveModuleId(modPath);
      if (id >= 0) {
        flyToNode(id, targetZoom, select);
        wakeGraph(1000);
        return true;
      }
      const clean = normalizeGraphModPath(modPath);
      if (clean && frontierVirtualByMod.has(clean)) {
        const ok = flyToVirtual(clean, targetZoom, select);
        wakeGraph(1000);
        return ok;
      }
      return false;
    },
    setLayout(...a) { setLayout(...a); wakeGraph(1200); },
    setLens(...a) { setLens(...a); wakeGraph(600); },
    setSizeMetric(...a) { setSizeMetric(...a); wakeGraph(600); },
    setWireMode,
    setLiveFocus,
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
      homeDirty = true;
    },
    togglePlay() {
      scrubPlayBtn?.click();
    },
    focusSearch() {
      searchInput?.focus();
      searchInput?.select();
    },
    updateCorpusMeta(nextMeta) {
      if (!nextMeta) return;
      curMeta = nextMeta;
      renderFreshnessPill();
      recomputeSessionProjection();
    },
    getCameraState() {
      const layoutNames = ['radial', 'layers', 'debt', 'pillars', 'scale'];
      const lensNames = ['status', 'blast', 'heat', 'silicon', 'mass', 'trust', 'churn', 'constructive', 'scope', 'cost', 'empirical', 'unification'];
      const sizeNames = ['loc', 'decls', 'hub', 'cost'];
      const wireNames = ['smart', 'bundled', 'all'];
      return {
        panX,
        panY,
        zoom,
        layout: layoutNames[layoutMode] || 'radial',
        lens: lensNames[lensMode] || 'status',
        sizeMetric: sizeNames[sizeMode] || 'loc',
        wireMode: wireNames[wireMode] || 'smart',
        liveFocusEnabled,
        horizonMode,
        atlasOpen,
        drilledDomainAid,
        drilledSubSectorId,
        selectedPath: selectedId >= 0 && rows[selectedId] ? rows[selectedId].path : '',
      };
    },
    restoreCameraState(st) {
      if (!st) return;
      if (typeof st.atlasOpen === 'boolean' && !atlasAuto) setAtlasOpen(st.atlasOpen, false, false);
      if (st.layout && st.layout !== 'radial') setLayout(st.layout);
      if (st.lens && st.lens !== 'status') setLens(st.lens);
      if (st.sizeMetric && st.sizeMetric !== 'loc') setSizeMetric(st.sizeMetric);
      if (st.wireMode && st.wireMode !== 'smart') setWireMode(st.wireMode);
      if (typeof st.liveFocusEnabled === 'boolean') setLiveFocus(st.liveFocusEnabled);
      if (st.horizonMode) setHorizon(st.horizonMode);
      if (typeof st.drilledDomainAid === 'number') drilledDomainAid = st.drilledDomainAid;
      if (typeof st.drilledSubSectorId === 'number') drilledSubSectorId = st.drilledSubSectorId;
      if (st.selectedPath) {
        const sid = resolveModuleId(st.selectedPath);
        if (sid >= 0) {
          selectedId = sid;
          const stats = computeCone(sid);
          updateInspector(sid, stats);
        }
      }
      if (Number.isFinite(st.panX) && Number.isFinite(st.panY) && Number.isFinite(st.zoom)) {
        panX = st.panX;
        panY = st.panY;
        zoom = st.zoom;
        camTarget = null;
      }
      updateBreadcrumbs();
      lastOverlayTs = 0;
      wakeGraph(500);
    },
    getInFlightModules() {
      return [...frontierVirtualByMod.keys()];
    },
    announceLandedModules(prevInFlightList) {
      if (!Array.isArray(prevInFlightList) || !prevInFlightList.length) return 0;
      let landed = 0;
      const now = performance.now();
      const landedIds = [];
      for (const modPath of prevInFlightList) {
        const id = resolveModuleId(modPath);
        if (id < 0 || isHiddenBarrel(id)) continue;
        landed++;
        landedIds.push(id);
        setNodeLiveStatus(id, LIVE_BUILT, {
          ts: Date.now(),
          flash: 1.0,
          triggerImpulse: true,
          text: 'Landed in live corpus snapshot',
        });
        builtToasts.push({ nodeId: id, ts: now, label: '✦ LANDED' });
        if (builtToasts.length > 12) builtToasts.shift();
      }
      if (landed > 0) {
        if (graph3d?.isActive()) graph3d.celebrateLanded(landedIds);
        renderLiveSignalRail();
        rebuildParticles();
        lastOverlayTs = 0;
        wakeGraph(1400);
      }
      return landed;
    },
    setHorizon,
    setAtlasOpen,
    resetView() {
      drilledDomainAid = -1;
      drilledSubSectorId = -1;
      const def = defaultCameraForLayout(layoutMode);
      panX = def.panX;
      panY = def.panY;
      zoom = def.zoom;
      camTarget = null;
      selectedId = -1;
      hoveredId = -1;
      selectedVirtualMod = '';
      hoveredVirtualMod = '';
      activeShapeFilter = -1;
      activeGroupFilter = '';
      frontierOnly = false;
      setLiveFocus(false);
      customIsolateSet = null;
      deltaMilestone = null;
      deltaRoleById.clear();
      deltaGhostEdges = [];
      renderDeltaScrubber();
      if (graphWasm.compute_hover_hood) {
        graphWasm.compute_hover_hood(-1);
        for (let i = 0; i < nodeCount; i++) liveF32[i * 4 + 2] = 0;
        liveDirty = true;
      }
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
      updateBreadcrumbs();
      if (graph3d?.isActive()) {
        graph3d.resetCamera();
        notify3DDirty({ nodes: true, capsules: true });
      }
    },
    destroy() {
      running = false;
      paused = true;
      clearBeaconTimer();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      try { graph3d?.destroy(); } catch (_) {}
      graph3d = null;
      try { btn3dAlpha?.remove(); } catch (_) {}
      try { zGroup3dEl?.remove(); } catch (_) {}
      try { btnDirector3d?.remove(); } catch (_) {}
      try { btnAmbient3d?.remove(); } catch (_) {}
      mountAbort.abort();
      if (labelsEl) labelsEl.replaceChildren();
      canvasRO?.disconnect();
      calloutRO?.disconnect();
      try {
        gpuCtx?.bloom?.texA?.destroy?.();
        gpuCtx?.bloom?.texB?.destroy?.();
        if (Array.isArray(gpuCtx?.buffers)) {
          for (const b of gpuCtx.buffers) b?.destroy?.();
        }
        gpuCtx?.device?.destroy?.();
        gpuCtx = null;
      } catch (_) {}
    },
  };
}
