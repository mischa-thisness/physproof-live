// PhysProof Live — Clean-Room First-Principles WGSL & Tier-M2 WebGL2 (GLSL ES 3.00) 3D Shaders
// Wave 2–4: Analytic Ray-Cast Polyhedra + 1,155 Trunks + K=4 Ray-Capsules + Minkowski Light Cones
// + 64^3 (8 MiB) / 32^3 (0.5 MiB) L1-SH Emissive Froxel GI Compute + Top-K Analytic Specular
// + Feynman Path-Integral Thinking Filaments + WCAG-Safe 0.55 Hz Kilonova Shells + Audit UV Planes
// + 5 Equatorial Wasserstein-Landauer Compute Synchrotron Rings & 5 Sibling-Repo Room Stations.
// Zero external deps, zero WGSL reserved keywords, strict #000000 OLED contrast & TBDR Early-Z.

export const TRUNK_SEGS_3D = 8;
export const CONE_RADIAL_SEGS = 48;
export const FEYNMAN_SEGS = 12;
export const RING_SEGS = 64;

// =========================================================================
// Compute Pass: 64^3 (8.0 MiB Tier-S/A) or 32^3 (0.5 MiB Tier-M1) L1-SH Emissive Froxel GI
// =========================================================================
export const FROXEL_GI_WGSL = /* wgsl */ `
struct FroxelParams {
  grid_dim: u32,
  emitter_count: u32,
  z_morph: f32,
  time_s: f32,
  world_min: vec4<f32>,
  world_span: vec4<f32>,
};

struct Emitter3D {
  pos_rad: vec4<f32>,   // xyz world pos (already z-morphed), w = radius/falloff scale
  col_int: vec4<f32>,   // rgb linear radiance, w = intensity
};

@group(0) @binding(0) var<uniform> fp: FroxelParams;
@group(0) @binding(1) var<storage, read> emitters: array<Emitter3D>;
@group(0) @binding(2) var froxel_l0: texture_storage_3d<rgba16float, write>;
@group(0) @binding(3) var froxel_l1: texture_storage_3d<rgba16float, write>;

@compute @workgroup_size(4, 4, 4)
fn cs_froxel_gi(@builtin(global_invocation_id) gid: vec3<u32>) {
  let dim = fp.grid_dim;
  if (gid.x >= dim || gid.y >= dim || gid.z >= dim) { return; }
  let uvw = (vec3<f32>(gid) + vec3<f32>(0.5)) / f32(dim);
  let wp = fp.world_min.xyz + uvw * fp.world_span.xyz;

  var l0 = vec3<f32>(0.0);
  var dir_flux = vec3<f32>(0.0);
  var flux_w = 0.0;
  let cnt = min(fp.emitter_count, 128u);

  for (var k = 0u; k < cnt; k++) {
    let em = emitters[k];
    if (em.col_int.w <= 0.001) { continue; }
    let dvec = em.pos_rad.xyz - wp;
    let d2 = dot(dvec, dvec);
    let soft = max(0.018, em.pos_rad.w * em.pos_rad.w);
    let atten = em.col_int.w / (soft + d2 * 2.6);
    if (atten < 0.004) { continue; }
    let rad = em.col_int.rgb * atten;
    l0 += rad;
    let inv_d = inverseSqrt(d2 + 1e-4);
    let lum = dot(rad, vec3<f32>(0.299, 0.587, 0.114));
    dir_flux += (dvec * inv_d) * lum;
    flux_w += lum;
  }

  // Soft shoulder prevents HDR voxel blowout near high-energy kilonovas
  let l0_c = l0 / (vec3<f32>(1.0) + l0 * 0.45);
  let avg_dir = select(vec3<f32>(0.0, 0.0, 1.0), dir_flux / max(flux_w, 1e-4), flux_w > 1e-4);
  textureStore(froxel_l0, vec3<i32>(gid), vec4<f32>(l0_c, min(flux_w, 4.0)));
  textureStore(froxel_l1, vec3<i32>(gid), vec4<f32>(avg_dir * 0.5 + 0.5, clamp(length(dir_flux) / max(flux_w, 1e-4), 0.0, 1.0)));
}
`;

// =========================================================================
// Main 3D Render Pipeline WGSL (Passes 0..8)
// =========================================================================
export const GRAPH_3D_WGSL = /* wgsl */ `
struct Uniforms3D {
  vp: mat4x4<f32>,
  cam_pos: vec4<f32>,      // xyz = eye, w = aspect
  cam_right: vec4<f32>,    // xyz = right, w = z_morph (0..1)
  cam_up: vec4<f32>,       // xyz = up, w = time_s
  screen: vec4<f32>,       // xy = viewport px, z = has_sel, w = has_hover
  focus_pos: vec4<f32>,    // xyz = selected/hovered world pos, w = cone_strength (0..1)
  mode_info: vec4<f32>,    // x = z_mode (0|1|2), y = is_mobile (0|1), z = has_search, w = lens_mode
  clip_info: vec4<f32>,    // x = z_clip_min, y = z_clip_max, z = cam_dist, w = spec_emitter_k
  wave_info: vec4<f32>,    // x = build_wave_z, y = build_wave_energy, z = ambient_mode, w = froxel_ready
};

struct Node3D {
  pos_r: vec4<f32>,   // x, y, z (unmorphed), r_world
  col_a: vec4<f32>,   // r, g, b, alpha (active 12-lens color & visibility)
  c_info: vec4<f32>,  // x = shape_code (0..6), y = stratum (0=CIC0,1=Std,2=Taint), z = debt_hop, w = emp_tier
  d_info: vec4<f32>,  // x = cone_tag (0=none,1=past/sel,2=future), y = live_pulse, z = decl_norm, w = focus_flags
};

struct Trunk3D {
  p0_r0: vec4<f32>,
  c1_w: vec4<f32>,
  c2_f: vec4<f32>,
  p1_r1: vec4<f32>,
};

struct Capsule3D {
  pa_r: vec4<f32>,    // pa.xyz, radius
  pb_k: vec4<f32>,    // pb.xyz, kind (0=upstream, 1=downstream, 2=build wave, 3=synchrotron beam)
  col_a: vec4<f32>,   // rgb, alpha
  pad_v: vec4<f32>,   // x = flow_speed, y = beam_phase
};

struct Emitter3D {
  pos_rad: vec4<f32>,
  col_int: vec4<f32>,
};

struct FeynmanArc3D {
  p0_st: vec4<f32>,   // p0.xyz (unmorphed), w = state (0=active, 1=decohere, 2=collapse)
  c0_age: vec4<f32>,  // ctrl.xyz (unmorphed), w = age_s
  p1_ph: vec4<f32>,   // p1.xyz (unmorphed), w = phase_rad
  col_w: vec4<f32>,   // rgb, w = base_width
};

struct WaveShell3D {
  pos_r: vec4<f32>,   // xyz center (z already morphed), w = current_radius
  col_a: vec4<f32>,   // rgb, w = alpha
  k_info: vec4<f32>,  // x = kind (0=kilonova sphere, 1=audit UV plane), y = age_norm, z = thickness, w = apl_cap
};

struct Ring3D {
  pos_r: vec4<f32>,   // xyz center, w = radius
  col_a: vec4<f32>,   // rgb (Wasserstein-Landauer color temp), w = activity (0..1)
  r_info: vec4<f32>,  // x = gamma (1.25..5.0), y = phase_rad, z = kind (0=synchrotron, 1=room station, 2=sub-satellite, 3=unanchored bus), w = tube_w
};

@group(0) @binding(0) var<uniform> u: Uniforms3D;
@group(0) @binding(1) var<storage, read> nodes: array<Node3D>;
@group(0) @binding(2) var<storage, read> trunks: array<Trunk3D>;
@group(0) @binding(3) var<storage, read> capsules: array<Capsule3D>;
@group(0) @binding(4) var backdrop_tex: texture_2d<f32>;
@group(0) @binding(5) var lin_smp: sampler;
@group(0) @binding(6) var froxel_l0: texture_3d<f32>;
@group(0) @binding(7) var froxel_l1: texture_3d<f32>;
@group(0) @binding(8) var<storage, read> emitters: array<Emitter3D>;
@group(0) @binding(9) var<storage, read> feynman_arcs: array<FeynmanArc3D>;
@group(0) @binding(10) var<storage, read> wave_shells: array<WaveShell3D>;
@group(0) @binding(11) var<storage, read> rings: array<Ring3D>;

fn safe_norm(v: vec3<f32>, fb: vec3<f32>) -> vec3<f32> {
  let l2 = dot(v, v);
  return select(fb, v * inverseSqrt(l2), l2 > 1e-10);
}

// =========================================================================
// Pass 0: Bedrock LEAN 4 · CIC_0 Sun Core & 3D Astrolabe / Strata Guides
// =========================================================================
struct SunVS {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_sun(@builtin(vertex_index) vid: u32) -> SunVS {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>(-1.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>( 1.0, 1.0)
  );
  let q = quad[vid];
  let r = 0.22;
  let wp = u.cam_right.xyz * (q.x * r) + u.cam_up.xyz * (q.y * r);
  var out: SunVS;
  out.pos = u.vp * vec4<f32>(wp, 1.0);
  out.uv = q;
  return out;
}

@fragment
fn fs_sun(in: SunVS) -> @location(0) vec4<f32> {
  let d = length(in.uv);
  let pulse = 0.92 + 0.08 * sin(u.cam_up.w * 1.9);
  let core = exp(-d * d * 18.0) * 0.88;
  let corona = exp(-d * d * 4.2) * 0.32 * pulse;
  let ring = smoothstep(0.06, 0.0, abs(d - 0.88)) * 0.28;
  let col = vec3<f32>(1.0, 0.94, 0.78) * core
          + vec3<f32>(0.42, 0.84, 1.00) * corona
          + vec3<f32>(0.86, 0.76, 0.50) * ring;
  let alpha = clamp(core + corona + ring, 0.0, 1.0) * smoothstep(1.0, 0.82, d);
  return vec4<f32>(col, alpha);
}

struct FloorVS {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) layer_z: f32,
  @location(2) alpha_w: f32,
};

@vertex
fn vs_floor(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> FloorVS {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>(-1.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>( 1.0, 1.0)
  );
  let q = quad[vid];
  let zm = u.cam_right.w;
  let zmode = u.mode_info.x;
  let rad = 1.06;
  var lz = 0.0;
  var aw = 0.0;
  if (iid == 0u) {
    lz = 0.0;
    aw = 1.0;
  } else if (zmode > 0.5 && zmode < 1.5) {
    lz = (f32(iid) / 7.0) * 1.10 * zm;
    aw = 0.55 * zm;
  } else if (zmode > 1.5) {
    if (iid == 1u) { lz = 0.94 * zm; aw = 0.72 * zm; }
    else if (iid == 2u) { lz = 0.36 * zm; aw = 0.35 * zm; }
  } else {
    if (iid == 1u) { lz = 0.38 * zm; aw = 0.28 * zm; }
    else if (iid == 2u) { lz = 0.76 * zm; aw = 0.28 * zm; }
    else if (iid == 3u) { lz = 1.15 * zm; aw = 0.36 * zm; }
    else if (iid == 4u && u.wave_info.y > 0.02) {
      // Active Lake Build Wavefront $+Z$ Elevation Ring
      lz = u.wave_info.x * zm;
      aw = u.wave_info.y * 0.85 * zm;
    }
  }
  var out: FloorVS;
  if (aw <= 0.005) {
    out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    out.uv = vec2<f32>(0.0);
    out.layer_z = 0.0;
    out.alpha_w = 0.0;
    return out;
  }
  let wp = vec3<f32>(q.x * rad, q.y * rad, lz);
  out.pos = u.vp * vec4<f32>(wp, 1.0);
  out.uv = q * rad;
  out.layer_z = f32(iid);
  out.alpha_w = aw;
  return out;
}

@fragment
fn fs_floor(in: FloorVS) -> @location(0) vec4<f32> {
  let r = length(in.uv);
  if (r > 1.03 || r < 0.21) { return vec4<f32>(0.0); }
  let zmode = u.mode_info.x;
  let r_core = smoothstep(0.008, 0.0, abs(r - 0.240));
  let r_mid = smoothstep(0.006, 0.0, abs(r - 0.60));
  let r_outer = smoothstep(0.008, 0.0, abs(r - 0.97));
  if (in.layer_z < 0.5) {
    let ang = atan2(in.uv.y, in.uv.x);
    let spoke = smoothstep(0.012, 0.0, abs(sin(ang * 9.5))) * smoothstep(0.24, 0.30, r) * smoothstep(0.99, 0.94, r);
    let line_a = r_core * 0.40 + r_mid * 0.14 + r_outer * 0.28 + spoke * 0.06;
    let tint = mix(vec3<f32>(0.24, 0.44, 0.68), vec3<f32>(0.88, 0.76, 0.48), r_core);
    return vec4<f32>(tint, line_a * in.alpha_w);
  }
  if (zmode < 0.5 && in.layer_z > 3.5) {
    // Upward $+Z$ Lake build wavefront luminous emerald-cyan sheet rim
    let band = smoothstep(0.035, 0.0, abs(r - 0.96)) * 0.55 + smoothstep(0.025, 0.0, abs(r - 0.24)) * 0.35 + 0.04;
    return vec4<f32>(0.14, 0.92, 0.76, band * in.alpha_w);
  }
  let ring_a = r_outer * 0.26 + r_core * 0.14;
  var tint = vec3<f32>(0.18, 0.52, 0.78);
  if (zmode > 1.5 && in.layer_z < 1.5) {
    tint = vec3<f32>(0.16, 0.88, 0.64);
  } else if (zmode > 1.5) {
    tint = vec3<f32>(0.94, 0.60, 0.16);
  }
  return vec4<f32>(tint, ring_a * in.alpha_w);
}

// =========================================================================
// Pass 1: Opaque Inscribed-Core Depth Pre-Pass (TBDR Early-Z Firewall)
// =========================================================================
struct CoreVS {
  @builtin(position) pos: vec4<f32>,
};

@vertex
fn vs_core(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> CoreVS {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>(-1.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>( 1.0, 1.0)
  );
  let n = nodes[iid];
  let flags = u32(n.d_info.w + 0.5);
  let z = n.pos_r.z * u.cam_right.w;
  let clipped = z < u.clip_info.x || z > u.clip_info.y;
  var out: CoreVS;
  if ((flags & 8u) != 0u || n.col_a.a < 0.45 || clipped) {
    out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    return out;
  }
  let q = quad[vid];
  let r = n.pos_r.w * 0.42;
  let center = vec3<f32>(n.pos_r.x, n.pos_r.y, z);
  let away_dir = safe_norm(center - u.cam_pos.xyz, vec3<f32>(0.0, 0.0, -1.0));
  let core_center = center + away_dir * (n.pos_r.w * 0.18);
  let wp = core_center + u.cam_right.xyz * (q.x * r) + u.cam_up.xyz * (q.y * r);
  out.pos = u.vp * vec4<f32>(wp, 1.0);
  return out;
}

@fragment
fn fs_core() -> @location(0) vec4<f32> {
  return vec4<f32>(0.0, 0.0, 0.0, 1.0);
}

// =========================================================================
// Pass 2: 1,155 Bundled 3D Cubic Bezier Trunks (depth-tested, 0 discard)
// =========================================================================
struct TrunkVS {
  @builtin(position) pos: vec4<f32>,
  @location(0) col: vec4<f32>,
  @location(1) edge_v: f32,
};

fn eval_cubic(p0: vec3<f32>, c1: vec3<f32>, c2: vec3<f32>, p1: vec3<f32>, t: f32) -> vec3<f32> {
  let mt = 1.0 - t;
  return mt * mt * mt * p0 + 3.0 * mt * mt * t * c1 + 3.0 * mt * t * t * c2 + t * t * t * p1;
}

fn eval_cubic_tan(p0: vec3<f32>, c1: vec3<f32>, c2: vec3<f32>, p1: vec3<f32>, t: f32) -> vec3<f32> {
  let mt = 1.0 - t;
  return 3.0 * mt * mt * (c1 - p0) + 6.0 * mt * t * (c2 - c1) + 3.0 * t * t * (p1 - c2);
}

@vertex
fn vs_trunk(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> TrunkVS {
  let seg = vid / 6u;
  let lv = vid % 6u;
  var tri = array<vec2<f32>, 6>(
    vec2<f32>(0.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(0.0, 1.0),
    vec2<f32>(0.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0)
  );
  let tv = tri[lv];
  let tr = trunks[iid];
  let zm = u.cam_right.w;
  let p0 = vec3<f32>(tr.p0_r0.x, tr.p0_r0.y, tr.p0_r0.z * zm);
  let c1 = vec3<f32>(tr.c1_w.x, tr.c1_w.y, tr.c1_w.z * zm);
  let c2 = vec3<f32>(tr.c2_f.x, tr.c2_f.y, tr.c2_f.z * zm);
  let p1 = vec3<f32>(tr.p1_r1.x, tr.p1_r1.y, tr.p1_r1.z * zm);
  let t = (f32(seg) + tv.x) / f32(${TRUNK_SEGS_3D}u);
  let p = eval_cubic(p0, c1, c2, p1, t);
  let tan_raw = eval_cubic_tan(p0, c1, c2, p1, t);
  let tan_len = length(tan_raw);
  let tan_w = select(vec3<f32>(0.0, 0.0, 1.0), tan_raw / tan_len, tan_len > 1e-5);
  let view_dir = safe_norm(u.cam_pos.xyz - p, vec3<f32>(0.0, 0.0, 1.0));
  let side = safe_norm(cross(view_dir, tan_w), u.cam_right.xyz);

  let flags = u32(tr.c2_f.w + 0.5);
  let dom_k = flags & 7u;
  let has_sorry = (flags & 8u) != 0u;
  let has_axiom = (flags & 16u) != 0u;
  let has_si = (flags & 32u) != 0u;
  let is_cross = (flags & 64u) != 0u;

  let rad = mix(tr.p0_r0.w, tr.p1_r1.w, t) * (1.0 + 0.16 * clamp(u.clip_info.z * 0.45, 0.4, 2.0));
  let wp = p + side * (tv.y * rad);

  let dist = length(u.cam_pos.xyz - wp);
  let aerial = exp(-0.26 * max(0.0, dist - 1.1));
  let w_boost = clamp(0.32 + 0.18 * log2(tr.c1_w.w + 1.0), 0.30, 1.0);
  let lens = u.mode_info.w;

  var rgb = select(vec3<f32>(0.24, 0.52, 0.78), vec3<f32>(0.18, 0.42, 0.68), is_cross);
  var alpha = select(0.18, 0.11, is_cross) * w_boost;

  if (lens > 0.5 && lens < 1.5) {
    if (has_axiom) { rgb = vec3<f32>(0.96, 0.36, 0.42); alpha = 0.28 * w_boost; }
    else if (has_sorry) { rgb = vec3<f32>(0.98, 0.72, 0.14); alpha = 0.28 * w_boost; }
    else { rgb = vec3<f32>(0.12, 0.46, 0.34); alpha = 0.08 * w_boost; }
  } else if (lens > 2.5 && lens < 3.5) {
    if (has_si) { rgb = vec3<f32>(0.14, 0.88, 0.96); alpha = 0.42 * w_boost; }
    else { alpha = 0.015; }
  } else if (dom_k == 4u) {
    rgb = vec3<f32>(0.98, 0.80, 0.18);
    alpha = 0.36 * w_boost;
  } else if (dom_k == 3u) {
    rgb = vec3<f32>(0.08, 0.86, 0.58);
    alpha = select(0.12, 0.38, lens > 9.5) * w_boost;
  }

  // Upward $+Z$ Lake build wavefront luminance ripple along crossing trunks
  if (u.wave_info.y > 0.02) {
    let wz = u.wave_info.x * zm;
    let dz = abs(wp.z - wz);
    let wg = exp(-dz * dz * 95.0) * u.wave_info.y;
    rgb = mix(rgb, vec3<f32>(0.16, 0.94, 0.74), wg * 0.75);
    alpha += wg * 0.32;
  }

  if (u.screen.z > 0.5) {
    alpha = alpha * 0.16;
  } else if (u.screen.w > 0.5) {
    alpha = alpha * 0.38;
  }

  let dir_grad = 0.72 + 0.28 * t;
  var out: TrunkVS;
  out.pos = u.vp * vec4<f32>(wp, 1.0);
  out.col = vec4<f32>(rgb, alpha * aerial * dir_grad);
  out.edge_v = tv.y;
  return out;
}

@fragment
fn fs_trunk(in: TrunkVS) -> @location(0) vec4<f32> {
  let aa = 1.0 - smoothstep(0.35, 1.0, abs(in.edge_v));
  let core = 0.65 + 0.35 * aa;
  return vec4<f32>(in.col.rgb * core, in.col.a * aa);
}

// =========================================================================
// Pass 4: Analytic Ray-Cast Crystal Polyhedra + L1-SH Froxel GI + Top-K Specular + E3/E4 Rings
// =========================================================================
struct CrystalVS {
  @builtin(position) pos: vec4<f32>,
  @location(0) world_pos: vec3<f32>,
  @location(1) center_r: vec4<f32>,
  @location(2) col_a: vec4<f32>,
  @location(3) c_info: vec4<f32>,
  @location(4) d_info: vec4<f32>,
  @location(5) uv: vec2<f32>,
};

fn build_crystal_vs(vid: u32, iid: u32, ghost_only: bool) -> CrystalVS {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>(-1.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>( 1.0, 1.0)
  );
  let n = nodes[iid];
  let flags = u32(n.d_info.w + 0.5);
  let z = n.pos_r.z * u.cam_right.w;
  let clipped = z < u.clip_info.x || z > u.clip_info.y;
  let is_ghost = n.col_a.a < 0.45 || u.mode_info.y > 0.5;
  var out: CrystalVS;
  if ((flags & 8u) != 0u || n.col_a.a <= 0.005 || clipped || (ghost_only != is_ghost)) {
    out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    out.world_pos = vec3<f32>(0.0);
    out.center_r = vec4<f32>(0.0);
    out.col_a = vec4<f32>(0.0);
    out.c_info = vec4<f32>(0.0);
    out.d_info = vec4<f32>(0.0);
    out.uv = vec2<f32>(0.0);
    return out;
  }
  let q = quad[vid];
  let has_ring = n.c_info.w >= 2.5;
  let pad = n.pos_r.w * select(1.38, 1.56, has_ring);
  // Subtle crimson octant shudder on active failing crystals
  var center = vec3<f32>(n.pos_r.x, n.pos_r.y, z);
  if ((flags & 128u) != 0u && n.d_info.y > 0.05) {
    let sh_amp = n.d_info.y * 0.009;
    center.x += sin(u.cam_up.w * 28.0 + f32(iid)) * sh_amp;
    center.y += cos(u.cam_up.w * 24.0 + f32(iid) * 1.7) * sh_amp * 0.6;
  }
  let wp = center + u.cam_right.xyz * (q.x * pad) + u.cam_up.xyz * (q.y * pad);
  out.pos = u.vp * vec4<f32>(wp, 1.0);
  out.world_pos = wp;
  out.center_r = vec4<f32>(center, n.pos_r.w);
  out.col_a = n.col_a;
  out.c_info = n.c_info;
  out.d_info = n.d_info;
  out.uv = q;
  return out;
}

@vertex
fn vs_crystal_ghost(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> CrystalVS {
  return build_crystal_vs(vid, iid, true);
}

@vertex
fn vs_crystal(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> CrystalVS {
  return build_crystal_vs(vid, iid, false);
}

fn hit_sphere(ro: vec3<f32>, rd: vec3<f32>, r: f32) -> vec4<f32> {
  let b = dot(ro, rd);
  let c = dot(ro, ro) - r * r;
  let disc = b * b - c;
  if (disc < 0.0) { return vec4<f32>(-1.0, 0.0, 0.0, 0.0); }
  let t = -b - sqrt(disc);
  if (t <= 0.0) { return vec4<f32>(-1.0, 0.0, 0.0, 0.0); }
  return vec4<f32>(t, normalize(ro + rd * t));
}

fn hit_cube(ro: vec3<f32>, rd: vec3<f32>, h: f32) -> vec4<f32> {
  let inv_rd = 1.0 / select(rd, vec3<f32>(1e-6), abs(rd) < vec3<f32>(1e-6));
  let t0 = (-vec3<f32>(h) - ro) * inv_rd;
  let t1 = ( vec3<f32>(h) - ro) * inv_rd;
  let tmin = min(t0, t1);
  let tmax = max(t0, t1);
  let t_enter = max(max(tmin.x, tmin.y), tmin.z);
  let t_exit = min(min(tmax.x, tmax.y), tmax.z);
  if (t_enter > t_exit || t_exit < 0.0) { return vec4<f32>(-1.0, 0.0, 0.0, 0.0); }
  let t = max(t_enter, 0.0);
  let s = select(vec3<f32>(-1.0), -sign(rd), abs(rd) > vec3<f32>(1e-6));
  var n = vec3<f32>(0.0, 0.0, s.z);
  if (tmin.x >= tmin.y && tmin.x >= tmin.z) { n = vec3<f32>(s.x, 0.0, 0.0); }
  else if (tmin.y >= tmin.z) { n = vec3<f32>(0.0, s.y, 0.0); }
  return vec4<f32>(t, safe_norm(n, vec3<f32>(0.0, 0.0, 1.0)));
}

fn hit_slabs_4(
  ro: vec3<f32>, rd: vec3<f32>,
  n0: vec3<f32>, n1: vec3<f32>, n2: vec3<f32>, n3: vec3<f32>,
  d: vec4<f32>
) -> vec4<f32> {
  var t_enter = -1e9;
  var t_exit = 1e9;
  var n_hit = n0;
  let ns = array<vec3<f32>, 4>(n0, n1, n2, n3);
  let ds = array<f32, 4>(d.x, d.y, d.z, d.w);
  for (var k = 0u; k < 4u; k++) {
    let nk = ns[k];
    let dk = ds[k];
    let denom = dot(nk, rd);
    let num = dot(nk, ro);
    if (abs(denom) < 1e-6) {
      if (abs(num) > dk) { return vec4<f32>(-1.0, 0.0, 0.0, 0.0); }
    } else {
      let inv_d = 1.0 / denom;
      let t1 = (-dk - num) * inv_d;
      let t2 = ( dk - num) * inv_d;
      let ta = min(t1, t2);
      let tb = max(t1, t2);
      if (ta > t_enter) {
        t_enter = ta;
        n_hit = select(nk, -nk, t1 > t2);
      }
      t_exit = min(t_exit, tb);
    }
  }
  if (t_enter > t_exit || t_exit < 0.0) { return vec4<f32>(-1.0, 0.0, 0.0, 0.0); }
  return vec4<f32>(max(t_enter, 0.0), n_hit);
}

fn hit_tetra(ro: vec3<f32>, rd: vec3<f32>, r: f32) -> vec4<f32> {
  let k = 0.57735027;
  let ns = array<vec3<f32>, 4>(
    vec3<f32>( k,  k,  k),
    vec3<f32>(-k, -k,  k),
    vec3<f32>(-k,  k, -k),
    vec3<f32>( k, -k, -k)
  );
  var t_enter = -1e9;
  var t_exit = 1e9;
  var n_hit = ns[0];
  let d = r * 0.56;
  for (var k_i = 0u; k_i < 4u; k_i++) {
    let ni = ns[k_i];
    let denom = dot(ni, rd);
    let num = dot(ni, ro) - d;
    if (abs(denom) < 1e-6) {
      if (num > 0.0) { return vec4<f32>(-1.0, 0.0, 0.0, 0.0); }
    } else {
      let t = -num / denom;
      if (denom < 0.0) {
        if (t > t_enter) { t_enter = t; n_hit = ni; }
      } else {
        t_exit = min(t_exit, t);
      }
    }
  }
  if (t_enter > t_exit || t_exit < 0.0) { return vec4<f32>(-1.0, 0.0, 0.0, 0.0); }
  return vec4<f32>(max(t_enter, 0.0), n_hit);
}

fn hit_trunc_prism(ro: vec3<f32>, rd: vec3<f32>, r: f32) -> vec4<f32> {
  let c45 = 0.70710678;
  let waist = hit_slabs_4(
    ro, rd,
    vec3<f32>(1.0, 0.0, 0.0),
    vec3<f32>(0.0, 1.0, 0.0),
    vec3<f32>(c45, c45, 0.0),
    vec3<f32>(-c45, c45, 0.0),
    vec4<f32>(r * 0.80, r * 0.80, r * 0.82, r * 0.82)
  );
  if (waist.x < 0.0) { return waist; }
  let hz = r * 0.44;
  var t_enter = waist.x;
  var n_hit = waist.yzw;
  if (abs(rd.z) < 1e-6) {
    if (abs(ro.z) > hz) { return vec4<f32>(-1.0, 0.0, 0.0, 0.0); }
  } else {
    let inv_z = 1.0 / rd.z;
    let t1 = (-hz - ro.z) * inv_z;
    let t2 = ( hz - ro.z) * inv_z;
    let ta = min(t1, t2);
    let tb = max(t1, t2);
    if (tb < t_enter || tb < 0.0) { return vec4<f32>(-1.0, 0.0, 0.0, 0.0); }
    if (ta > t_enter) {
      let p_cap = ro + rd * ta;
      if (abs(p_cap.x) <= r * 0.805 && abs(p_cap.y) <= r * 0.805 &&
          abs(p_cap.x + p_cap.y) * c45 <= r * 0.825 && abs(p_cap.y - p_cap.x) * c45 <= r * 0.825) {
        t_enter = ta;
        n_hit = vec3<f32>(0.0, 0.0, select(1.0, -1.0, t1 > t2));
      } else {
        return vec4<f32>(-1.0, 0.0, 0.0, 0.0);
      }
    } else {
      let p_w = ro + rd * t_enter;
      if (abs(p_w.z) > hz) { return vec4<f32>(-1.0, 0.0, 0.0, 0.0); }
    }
  }
  return vec4<f32>(max(t_enter, 0.0), n_hit);
}

fn hit_emp_ring(ro: vec3<f32>, rd: vec3<f32>, r_in: f32, r_out: f32) -> vec2<f32> {
  if (abs(rd.z) < 1e-5) { return vec2<f32>(-1.0, 0.0); }
  let t = -ro.z / rd.z;
  if (t <= 0.0) { return vec2<f32>(-1.0, 0.0); }
  let p = ro + rd * t;
  let rho = length(p.xy);
  if (rho < r_in || rho > r_out) { return vec2<f32>(-1.0, 0.0); }
  let band = 1.0 - abs((rho - 0.5 * (r_in + r_out)) / (0.5 * (r_out - r_in)));
  return vec2<f32>(t, clamp(band, 0.0, 1.0));
}

@fragment
fn fs_crystal(in: CrystalVS) -> @location(0) vec4<f32> {
  let is_mobile = u.mode_info.y > 0.5;
  let ro = u.cam_pos.xyz - in.center_r.xyz;
  let rd = safe_norm(in.world_pos - u.cam_pos.xyz, vec3<f32>(0.0, 0.0, -1.0));
  let r = in.center_r.w;
  let sh = u32(in.c_info.x + 0.5);
  let stratum = in.c_info.y;
  let debt_hop = in.c_info.z;
  let emp_tier = in.c_info.w;
  let live_pulse = in.d_info.y;
  let decl_d = in.d_info.z;
  let flags = u32(in.d_info.w + 0.5);
  let is_focus = (flags & 3u) != 0u;

  // Mobile Tier-M1 conservative path: zero discard, zero depthWrite cutout, filmic shoulder + 32^3 L1-SH froxel sampling
  if (is_mobile) {
    let d2 = dot(in.uv, in.uv);
    let edge = 1.0 - smoothstep(0.56, 0.94, d2);
    let nz = sqrt(max(0.0, 1.0 - min(d2, 0.99)));
    let n_approx = safe_norm(u.cam_right.xyz * in.uv.x + u.cam_up.xyz * in.uv.y + (-rd) * nz, -rd);
    let key_l = normalize(vec3<f32>(0.42, 0.36, 0.83));
    let diff = max(dot(n_approx, key_l), 0.0);
    let fres = pow(1.0 - nz, 3.0);
    let fuvw = clamp((in.center_r.xyz - vec3<f32>(-1.35, -1.35, -0.15)) / vec3<f32>(2.70, 2.70, 1.45), vec3<f32>(0.0), vec3<f32>(1.0));
    let gi0 = textureSampleLevel(froxel_l0, lin_smp, fuvw, 0.0).rgb * u.wave_info.w;
    var col = in.col_a.rgb * (0.28 + 0.64 * diff) + gi0 * 0.34 + vec3<f32>(0.78, 0.92, 1.0) * fres * 0.42;
    col = col / (vec3<f32>(1.0) + col * 0.42);
    if (u.wave_info.z > 0.5) { col = min(col, vec3<f32>(0.65)); }
    return vec4<f32>(col, in.col_a.a * edge);
  }

  var hit: vec4<f32>;
  if (sh == 1u) {
    let k = 0.57735027;
    hit = hit_slabs_4(ro, rd, vec3<f32>(k, k, k), vec3<f32>(-k, k, k), vec3<f32>(k, -k, k), vec3<f32>(k, k, -k), vec4<f32>(r * 0.74));
  } else if (sh == 2u) {
    let s3 = 0.8660254;
    hit = hit_slabs_4(
      ro, rd,
      vec3<f32>(1.0, 0.0, 0.0),
      vec3<f32>(0.5, s3, 0.0),
      vec3<f32>(-0.5, s3, 0.0),
      vec3<f32>(0.0, 0.0, 1.0),
      vec4<f32>(r * 0.82, r * 0.82, r * 0.82, r * 0.66)
    );
  } else if (sh == 3u) {
    hit = hit_tetra(ro, rd, r * 1.18);
  } else if (sh == 4u) {
    hit = hit_cube(ro, rd, r * 0.68);
  } else if (sh == 5u) {
    hit = hit_trunc_prism(ro, rd, r * 1.02);
  } else if (sh == 6u) {
    hit = hit_sphere(ro, rd, r * 0.68);
  } else {
    hit = hit_sphere(ro, rd, r * 0.84);
  }

  var ring_hit = vec2<f32>(-1.0, 0.0);
  if (emp_tier >= 2.5) {
    ring_hit = hit_emp_ring(ro, rd, r * 1.05, r * 1.38);
  }
  let has_crys = hit.x >= 0.0;
  let has_ring = ring_hit.x >= 0.0;
  if (!has_crys && !has_ring) { discard; }

  let ring_col = select(vec3<f32>(0.08, 0.94, 0.60), vec3<f32>(0.02, 0.96, 1.00), emp_tier >= 3.5);
  if (!has_crys && has_ring) {
    let ra = smoothstep(0.0, 0.7, ring_hit.y) * in.col_a.a * 0.92;
    return vec4<f32>(ring_col * (0.95 + 0.55 * ring_hit.y), ra);
  }

  let n = safe_norm(hit.yzw, -rd);
  let v = -rd;
  let ndv = clamp(dot(n, v), 0.0, 1.0);
  let dist = length(u.cam_pos.xyz - in.center_r.xyz);
  let aerial = exp(-0.16 * max(0.0, dist - 1.5));

  let is_diamond = stratum < 0.5;
  let is_taint = stratum > 1.5;
  let r0 = select(0.035, 0.17201, is_diamond);
  let fresnel = r0 + (1.0 - r0) * pow(1.0 - ndv, 5.0);

  var tint = in.col_a.rgb;
  if (is_taint && debt_hop >= 0.0 && u.mode_info.w < 1.5) {
    let g00 = sqrt(max(0.0, 1.0 - 1.0 / (1.0 + debt_hop)));
    let redshift_w = mix(0.68, 0.24, g00);
    tint = mix(tint, vec3<f32>(0.98, 0.62, 0.14), redshift_w);
  }

  // Half-res backdrop screen-space refraction with Sellmeier RGB dispersion
  let suv = clamp(in.pos.xy / max(u.screen.xy, vec2<f32>(1.0)), vec2<f32>(0.0), vec2<f32>(1.0));
  let refr_scale = select(0.008, 0.020, is_diamond);
  let refr_vec = vec2<f32>(dot(n, u.cam_right.xyz), -dot(n, u.cam_up.xyz)) * refr_scale;
  let bg_r = textureSampleLevel(backdrop_tex, lin_smp, clamp(suv + refr_vec * 0.94, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).r;
  let bg_g = textureSampleLevel(backdrop_tex, lin_smp, clamp(suv + refr_vec, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).g;
  let bg_b = textureSampleLevel(backdrop_tex, lin_smp, clamp(suv + refr_vec * 1.07, vec2<f32>(0.0), vec2<f32>(1.0)), 0.0).b;
  let refr_col = vec3<f32>(bg_r, bg_g, bg_b);

  // Wave 4: 64^3 L1 Spherical-Harmonic Volumetric Emissive Froxel GI
  let fuvw = clamp((in.center_r.xyz - vec3<f32>(-1.35, -1.35, -0.15)) / vec3<f32>(2.70, 2.70, 1.45), vec3<f32>(0.0), vec3<f32>(1.0));
  let sh0 = textureSampleLevel(froxel_l0, lin_smp, fuvw, 0.0).rgb;
  let sh1_raw = textureSampleLevel(froxel_l1, lin_smp, fuvw, 0.0);
  let sh1_dir = safe_norm(sh1_raw.xyz * 2.0 - 1.0, vec3<f32>(0.0, 0.0, 1.0));
  let sh_dir_w = 0.45 + 0.55 * max(dot(n, sh1_dir), 0.0);
  let froxel_gi = sh0 * sh_dir_w * u.wave_info.w;

  // Wave 4: Top-K Analytic Point-Emitter Specular Reflections on Crystal Facets
  var em_spec = vec3<f32>(0.0);
  let spec_k = min(u32(u.clip_info.w + 0.5), 24u);
  let spec_pow = select(48.0, 128.0, is_diamond);
  for (var ek = 0u; ek < spec_k; ek++) {
    let em = emitters[ek];
    if (em.col_int.w <= 0.02) { continue; }
    let lv = em.pos_rad.xyz - in.center_r.xyz;
    let d2 = dot(lv, lv) + 0.04;
    let ldir = lv * inverseSqrt(d2);
    let hvec = safe_norm(ldir + v, n);
    let sp = pow(max(dot(n, hvec), 0.0), spec_pow * 0.65);
    em_spec += em.col_int.rgb * (sp * em.col_int.w / (0.18 + d2 * 2.4));
  }

  let key_l = normalize(vec3<f32>(0.52, 0.28, 0.81));
  let rim_l = normalize(vec3<f32>(-0.62, -0.58, 0.52));
  let key_diff = max(dot(n, key_l), 0.0);
  let rim_diff = max(dot(n, rim_l), 0.0);
  let half_k = safe_norm(key_l + v, n);
  let spec = pow(max(dot(n, half_k), 0.0), spec_pow);

  let core_fire = pow(ndv, 2.4) * (0.12 + 0.32 * decl_d + 0.45 * live_pulse);
  let facet_rim = pow(1.0 - ndv, 2.8) * select(0.24, 0.48, is_diamond);
  let prism = select(
    vec3<f32>(0.0),
    vec3<f32>(0.18, 0.62, 0.98) * pow(1.0 - ndv, 3.2) * 0.42 + vec3<f32>(0.98, 0.82, 0.50) * spec * 0.32,
    is_diamond
  );

  var col = tint * (0.16 + 0.66 * key_diff + 0.18 * rim_diff + core_fire)
          + froxel_gi * (0.48 + 0.36 * fresnel)
          + em_spec * select(0.45, 0.82, is_diamond)
          + refr_col * select(0.22, 0.44, is_diamond)
          + prism
          + mix(tint, vec3<f32>(0.88, 0.96, 1.0), 0.62) * (fresnel * 0.60 + facet_rim * 0.26)
          + vec3<f32>(1.0, 0.99, 0.95) * spec * select(0.58, 1.05, is_diamond);

  if (is_focus) {
    col = mix(col, vec3<f32>(1.0, 1.0, 1.0), 0.22 + 0.32 * fresnel);
  }
  // Filmic shoulder preserves crisp crystal facets & prevents OLED ABL clipping
  col = col / (vec3<f32>(1.0) + col * 0.36);
  // Subtle SDR cap in 24/7 Ambient mode (<= 65% sustained OLED ABL protection)
  let amb_scale = select(1.0, 0.84, u.wave_info.z > 0.5);
  col = col * (0.24 + 0.76 * aerial) * amb_scale;

  if (has_ring && ring_hit.x < hit.x) {
    let ra = smoothstep(0.0, 0.7, ring_hit.y) * 0.92;
    col = mix(col, ring_col * (1.05 + 0.45 * ring_hit.y) * amb_scale, ra);
  }

  return vec4<f32>(col, in.col_a.a);
}

// =========================================================================
// Pass 5: Active Unbundled K=4 Analytic Ray-Capsules (Causal Fibers & Synchrotron Beams)
// =========================================================================
struct CapVS {
  @builtin(position) pos: vec4<f32>,
  @location(0) world_pos: vec3<f32>,
  @location(1) pa_r: vec4<f32>,
  @location(2) pb_k: vec4<f32>,
  @location(3) col_a: vec4<f32>,
  @location(4) flow_info: vec2<f32>,
};

@vertex
fn vs_capsule(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> CapVS {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(0.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(0.0, 1.0),
    vec2<f32>(0.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0)
  );
  let q = quad[vid];
  let cap = capsules[iid];
  let zm = u.cam_right.w;
  let pa = vec3<f32>(cap.pa_r.x, cap.pa_r.y, cap.pa_r.z * zm);
  let pb = vec3<f32>(cap.pb_k.x, cap.pb_k.y, cap.pb_k.z * zm);
  let r = cap.pa_r.w;
  let axis = pb - pa;
  let alen = length(axis);
  var out: CapVS;
  if (alen < 1e-5 || cap.col_a.a <= 0.005) {
    out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    out.world_pos = vec3<f32>(0.0);
    out.pa_r = vec4<f32>(0.0);
    out.pb_k = vec4<f32>(0.0);
    out.col_a = vec4<f32>(0.0);
    out.flow_info = vec2<f32>(0.0);
    return out;
  }
  let dir = axis / alen;
  let mid = 0.5 * (pa + pb);
  let view_dir = safe_norm(u.cam_pos.xyz - mid, vec3<f32>(0.0, 0.0, 1.0));
  let side = safe_norm(cross(view_dir, dir), u.cam_right.xyz);
  let pad = r * 2.1;
  let p_end = mix(pa - dir * pad, pb + dir * pad, q.x);
  let wp = p_end + side * (q.y * pad);
  out.pos = u.vp * vec4<f32>(wp, 1.0);
  out.world_pos = wp;
  out.pa_r = vec4<f32>(pa, r);
  out.pb_k = vec4<f32>(pb, cap.pb_k.w);
  out.col_a = cap.col_a;
  out.flow_info = cap.pad_v.xy;
  return out;
}

@fragment
fn fs_capsule(in: CapVS) -> @location(0) vec4<f32> {
  let pa = in.pa_r.xyz;
  let pb = in.pb_k.xyz;
  let r = in.pa_r.w;
  let ro = u.cam_pos.xyz;
  let rd = safe_norm(in.world_pos - ro, vec3<f32>(0.0, 0.0, -1.0));
  let ba = pb - pa;
  let oa = ro - pa;
  let baba = dot(ba, ba);
  let bard = dot(ba, rd);
  let baoa = dot(ba, oa);
  let rdoa = dot(rd, oa);
  let oaoa = dot(oa, oa);
  let a = baba - bard * bard;
  let b = baba * rdoa - baoa * bard;
  let c = baba * oaoa - baoa * baoa - r * r * baba;
  let disc = b * b - a * c;
  var t_hit = -1.0;
  var h_hit = 0.0;
  if (disc >= 0.0 && abs(a) > 1e-8) {
    let t = (-b - sqrt(disc)) / a;
    let y = baoa + t * bard;
    if (y > 0.0 && y < baba && t > 0.0) {
      t_hit = t;
      h_hit = y / baba;
    } else {
      let oc = select(ro - pb, oa, y <= 0.0);
      let b2 = dot(rd, oc);
      let c2 = dot(oc, oc) - r * r;
      let d2 = b2 * b2 - c2;
      if (d2 >= 0.0) {
        let tc = -b2 - sqrt(d2);
        if (tc > 0.0) {
          t_hit = tc;
          h_hit = select(1.0, 0.0, y <= 0.0);
        }
      }
    }
  }
  if (t_hit < 0.0) { discard; }
  let hp = ro + rd * t_hit;
  let axis_p = pa + ba * h_hit;
  let n = safe_norm(hp - axis_p, -rd);
  let ndv = clamp(dot(n, -rd), 0.0, 1.0);
  let spd = select(5.2, in.flow_info.x, in.flow_info.x > 0.1);
  let flow = 0.72 + 0.28 * sin(h_hit * 14.0 - u.cam_up.w * spd + in.flow_info.y);
  let core = pow(ndv, 0.7);
  let col = mix(in.col_a.rgb * (0.45 + 0.55 * core), vec3<f32>(0.92, 0.98, 1.0), pow(1.0 - ndv, 2.5) * 0.55) * flow;
  return vec4<f32>(col, in.col_a.a);
}

// =========================================================================
// Pass 6: Feynman Path-Integral Thinking Filaments (Oscillatory Action Fringes)
// =========================================================================
struct FeynmanVS {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,    // x = arc t (0..1), y = ribbon across (-1..1)
  @location(1) col: vec4<f32>,
  @location(2) f_info: vec3<f32>, // x = state (0/1/2), y = age_s, z = phase
};

@vertex
fn vs_feynman(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> FeynmanVS {
  let seg = vid / 6u;
  let lv = vid % 6u;
  var tri = array<vec2<f32>, 6>(
    vec2<f32>(0.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(0.0, 1.0),
    vec2<f32>(0.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0)
  );
  let tv = tri[lv];
  let arc = feynman_arcs[iid];
  var out: FeynmanVS;
  if (arc.col_w.w <= 0.0001) {
    out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    out.uv = vec2<f32>(0.0);
    out.col = vec4<f32>(0.0);
    out.f_info = vec3<f32>(0.0);
    return out;
  }
  let zm = u.cam_right.w;
  let p0 = vec3<f32>(arc.p0_st.x, arc.p0_st.y, arc.p0_st.z * zm);
  let c0 = vec3<f32>(arc.c0_age.x, arc.c0_age.y, arc.c0_age.z * zm);
  let p1 = vec3<f32>(arc.p1_ph.x, arc.p1_ph.y, arc.p1_ph.z * zm);
  let t = (f32(seg) + tv.x) / f32(${FEYNMAN_SEGS}u);
  let mt = 1.0 - t;
  let pt = mt * mt * p0 + 2.0 * mt * t * c0 + t * t * p1;
  let tan_raw = 2.0 * mt * (c0 - p0) + 2.0 * t * (p1 - c0);
  let tan_w = safe_norm(tan_raw, vec3<f32>(1.0, 0.0, 0.0));
  let view_dir = safe_norm(u.cam_pos.xyz - pt, vec3<f32>(0.0, 0.0, 1.0));
  let side = safe_norm(cross(view_dir, tan_w), u.cam_right.xyz);

  let state = arc.p0_st.w;
  let age = arc.c0_age.w;
  // Stationary-phase geodesic collapse narrows tube 4x -> 1x over 0.16s!
  var width = arc.col_w.w;
  if (state > 1.5) {
    let col_t = clamp(age / 0.16, 0.0, 1.0);
    width = arc.col_w.w * mix(3.2, 0.85, col_t);
  }
  let wp = pt + side * (tv.y * width);
  out.pos = u.vp * vec4<f32>(wp, 1.0);
  out.uv = vec2<f32>(t, tv.y);
  out.col = vec4<f32>(arc.col_w.rgb, 1.0);
  out.f_info = vec3<f32>(state, age, arc.p1_ph.w);
  return out;
}

@fragment
fn fs_feynman(in: FeynmanVS) -> @location(0) vec4<f32> {
  let t = in.uv.x;
  let d = in.uv.y;
  let state = in.f_info.x;
  let age = in.f_info.y;
  let ph = in.f_info.z;
  let gauss = exp(-d * d * 4.5);
  let end_fade = sin(t * 3.14159265);
  var amp = 0.82;
  var rgb = in.col.rgb;

  if (state < 0.5) {
    // Active oscillatory Feynman action fringes I_k(u,t) = A_k [0.55 + 0.45 cos(S_k u - w t + phi)]
    let fringe = 0.55 + 0.45 * cos(t * 24.0 - u.cam_up.w * 7.5 + ph);
    amp = 0.72 * fringe * exp(-age * 0.25);
  } else if (state < 1.5) {
    // Superseded branch off-diagonal decoherence over 0.84s (WCAG 2.2 SC 2.3.1: 8.5/pi = 2.71 Hz < 3 Hz)
    let c = cos(age * 8.5);
    amp = exp(-age / 0.28) * (0.35 + 0.65 * c * c) * 0.72;
  } else {
    // Stationary-phase geodesic collapse: 0.16s surge to 12,000K white-cyan relaxing over 1.4s
    let surge = exp(-age / 0.65);
    rgb = mix(in.col.rgb, vec3<f32>(0.88, 0.97, 1.0), clamp(surge * 0.9, 0.0, 0.9));
    amp = 0.95 * surge;
  }
  let a = clamp(amp * gauss * (0.25 + 0.75 * end_fade), 0.0, 0.95);
  return vec4<f32>(rgb * (0.85 + 0.55 * gauss), a);
}

// =========================================================================
// Pass 7: WCAG-Safe 0.55 Hz Gaussian Kilonova Shells & /lean-audit Axial UV Scan Planes
// =========================================================================
struct ShellVS {
  @builtin(position) pos: vec4<f32>,
  @location(0) world_pos: vec3<f32>,
  @location(1) pos_r: vec4<f32>,
  @location(2) col_a: vec4<f32>,
  @location(3) k_info: vec4<f32>,
  @location(4) uv: vec2<f32>,
};

@vertex
fn vs_kilonova(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> ShellVS {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(-1.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(-1.0, 1.0),
    vec2<f32>(-1.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>( 1.0, 1.0)
  );
  let sh = wave_shells[iid];
  var out: ShellVS;
  if (sh.col_a.w <= 0.004 || sh.pos_r.w <= 0.002) {
    out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    out.world_pos = vec3<f32>(0.0);
    out.pos_r = vec4<f32>(0.0);
    out.col_a = vec4<f32>(0.0);
    out.k_info = vec4<f32>(0.0);
    out.uv = vec2<f32>(0.0);
    return out;
  }
  let q = quad[vid];
  let r = sh.pos_r.w;
  var wp: vec3<f32>;
  if (sh.k_info.x > 0.5) {
    // /lean-audit horizontal axial UV scan plane
    wp = vec3<f32>(sh.pos_r.x + q.x * r, sh.pos_r.y + q.y * r, sh.pos_r.z);
  } else {
    // Spherical Gaussian Kilonova wave shell billboard
    wp = sh.pos_r.xyz + u.cam_right.xyz * (q.x * r * 1.15) + u.cam_up.xyz * (q.y * r * 1.15);
  }
  out.pos = u.vp * vec4<f32>(wp, 1.0);
  out.world_pos = wp;
  out.pos_r = sh.pos_r;
  out.col_a = sh.col_a;
  out.k_info = sh.k_info;
  out.uv = q;
  return out;
}

@fragment
fn fs_kilonova(in: ShellVS) -> @location(0) vec4<f32> {
  if (in.k_info.x > 0.5) {
    // Translucent axial UV audit scan disk with concentric reticle rings
    let d = length(in.uv);
    if (d > 1.0) { return vec4<f32>(0.0); }
    let edge = smoothstep(1.0, 0.86, d);
    let rim = smoothstep(0.10, 0.0, abs(d - 0.92)) * 0.72;
    let inner = smoothstep(0.05, 0.0, abs(d - 0.48)) * 0.28;
    let col = vec3<f32>(0.72, 0.42, 1.00);
    let a = (0.08 * edge + rim + inner) * in.col_a.w;
    return vec4<f32>(col, a);
  }
  // Analytic ray-sphere hollow Gaussian kilonova shockwave shell: 0.0 interior fill over #000000 OLED
  let ro = u.cam_pos.xyz - in.pos_r.xyz;
  let rd = safe_norm(in.world_pos - u.cam_pos.xyz, vec3<f32>(0.0, 0.0, -1.0));
  let r = in.pos_r.w;
  let b = dot(ro, rd);
  let c = dot(ro, ro) - r * r;
  let disc = b * b - c;
  if (disc < 0.0) { return vec4<f32>(0.0); }
  let t = -b - sqrt(disc);
  if (t <= 0.0) { return vec4<f32>(0.0); }
  let hp = ro + rd * t;
  let n = safe_norm(hp, -rd);
  let ndv = clamp(dot(n, -rd), 0.0, 1.0);
  let grazing = clamp(1.0 - ndv, 0.0, 1.0);
  let shell_rim = pow(grazing, 3.8) * 0.72 + pow(grazing, 8.5) * 0.75;
  let age_n = clamp(in.k_info.y, 0.0, 1.0);
  // Monotonic thermal cooling: 10,500K electric blue-white -> 3,200K warm gold (zero strobe, zero grey core!)
  let col = mix(vec3<f32>(0.68, 0.92, 1.00), vec3<f32>(1.00, 0.70, 0.22), smoothstep(0.06, 0.86, age_n));
  let shell_a = shell_rim * in.col_a.w * in.k_info.w;
  return vec4<f32>(col * (0.95 + 0.65 * pow(grazing, 6.0)), shell_a);
}

// =========================================================================
// Pass 8: 5 Equatorial Compute Synchrotron Rings + 5 Room Stations + Sub-Satellites
// Schwinger relativistic forward beaming cone theta = 1 / gamma
// =========================================================================
struct RingVS {
  @builtin(position) pos: vec4<f32>,
  @location(0) angle_v: vec2<f32>, // x = ring azimuth rad, y = ribbon across (-1..1)
  @location(1) col_a: vec4<f32>,
  @location(2) r_info: vec4<f32>,  // x = gamma, y = phase_rad, z = kind
};

@vertex
fn vs_synchrotron(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> RingVS {
  let seg = vid / 6u;
  let lv = vid % 6u;
  var tri = array<vec2<f32>, 6>(
    vec2<f32>(0.0, -1.0), vec2<f32>(1.0, -1.0), vec2<f32>(0.0, 1.0),
    vec2<f32>(0.0,  1.0), vec2<f32>(1.0, -1.0), vec2<f32>(1.0, 1.0)
  );
  let tv = tri[lv];
  let rg = rings[iid];
  var out: RingVS;
  if (rg.col_a.w <= 0.005 || rg.pos_r.w <= 0.001) {
    out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    out.angle_v = vec2<f32>(0.0);
    out.col_a = vec4<f32>(0.0);
    out.r_info = vec4<f32>(0.0);
    return out;
  }
  let ang = ((f32(seg) + tv.x) / f32(${RING_SEGS}u)) * 6.2831853;
  let cs = cos(ang);
  let sn = sin(ang);
  let zm = u.cam_right.w;
  let center = vec3<f32>(rg.pos_r.x, rg.pos_r.y, rg.pos_r.z * zm);
  let rad = rg.pos_r.w;
  let ring_p = center + vec3<f32>(cs * rad, sn * rad, 0.0);
  let tan_w = vec3<f32>(-sn, cs, 0.0);
  let view_dir = safe_norm(u.cam_pos.xyz - ring_p, vec3<f32>(0.0, 0.0, 1.0));
  let side = safe_norm(cross(view_dir, tan_w), vec3<f32>(0.0, 0.0, 1.0));
  let wp = ring_p + side * (tv.y * rg.r_info.w);
  out.pos = u.vp * vec4<f32>(wp, 1.0);
  out.angle_v = vec2<f32>(ang, tv.y);
  out.col_a = rg.col_a;
  out.r_info = rg.r_info;
  return out;
}

@fragment
fn fs_synchrotron(in: RingVS) -> @location(0) vec4<f32> {
  let aa = 1.0 - smoothstep(0.32, 1.0, abs(in.angle_v.y));
  let ang = in.angle_v.x;
  let gamma = max(1.2, in.r_info.x);
  let phase = in.r_info.y;
  let kind = in.r_info.z;

  if (kind > 0.5) {
    // Peripheral Sibling-Repo Room Station / Sub-Satellite / Unanchored Bus halo
    let pulse = 0.72 + 0.28 * cos(ang * 2.0 - phase);
    return vec4<f32>(in.col_a.rgb * (0.75 + 0.45 * pulse), in.col_a.w * aa * 0.85);
  }
  // Relativistic Schwinger beaming cone half-angle theta = 1 / gamma along equatorial synchrotron ring
  let d1 = abs(atan2(sin(ang - phase), cos(ang - phase)));
  let d2 = abs(atan2(sin(ang - phase - 3.14159265), cos(ang - phase - 3.14159265)));
  let inv_theta = gamma;
  let beam1 = exp(-d1 * d1 * inv_theta * inv_theta * 1.4);
  let beam2 = exp(-d2 * d2 * inv_theta * inv_theta * 1.4) * 0.55;
  let beam = clamp(beam1 + beam2, 0.0, 1.35);
  let base_ring = 0.18 + 0.82 * beam;
  let col = mix(in.col_a.rgb, vec3<f32>(0.94, 0.98, 1.0), clamp(beam * 0.55, 0.0, 0.75));
  return vec4<f32>(col * base_ring, in.col_a.w * aa * clamp(0.24 + beam * 0.76, 0.0, 1.0));
}

// =========================================================================
// Pass 9: Minkowski Past J^-(u) & Future J^+(u) Double Causal Light Cones
// =========================================================================
struct ConeVS {
  @builtin(position) pos: vec4<f32>,
  @location(0) local_p: vec3<f32>,
  @location(1) world_n: vec3<f32>,
  @location(2) world_p: vec3<f32>,
  @location(3) nappe: f32,
};

@vertex
fn vs_lightcone(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> ConeVS {
  var out: ConeVS;
  let strength = u.focus_pos.w * u.cam_right.w;
  if (strength <= 0.01) {
    out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
    out.local_p = vec3<f32>(0.0);
    out.world_n = vec3<f32>(0.0, 0.0, 1.0);
    out.world_p = vec3<f32>(0.0);
    out.nappe = 0.0;
    return out;
  }
  let seg = vid / 6u;
  let lv = vid % 6u;
  var tri = array<vec2<f32>, 6>(
    vec2<f32>(0.0, 0.0), vec2<f32>(1.0, 0.0), vec2<f32>(0.0, 1.0),
    vec2<f32>(0.0, 1.0), vec2<f32>(1.0, 0.0), vec2<f32>(1.0, 1.0)
  );
  let tv = tri[lv];
  let nappe = select(1.0, -1.0, iid == 0u);
  let ang = ((f32(seg) + tv.x) / f32(${CONE_RADIAL_SEGS}u)) * 6.2831853;
  let z_top = 1.15 * u.cam_right.w;
  let dz_avail = select(max(0.06, z_top - u.focus_pos.z), max(0.06, u.focus_pos.z), iid == 0u);
  let h = min(dz_avail, 0.68);
  let frac = 0.04 + 0.96 * tv.y;
  let dz = nappe * h * frac;
  let rad = abs(dz) * 0.82;
  let cs = cos(ang);
  let sn = sin(ang);
  let lp = vec3<f32>(cs * rad, sn * rad, dz);
  let wp = u.focus_pos.xyz + lp;
  let wn = safe_norm(vec3<f32>(cs, sn, -nappe * 0.82), vec3<f32>(0.0, 0.0, 1.0));
  out.pos = u.vp * vec4<f32>(wp, 1.0);
  out.local_p = vec3<f32>(frac, ang, h);
  out.world_n = wn;
  out.world_p = wp;
  out.nappe = nappe;
  return out;
}

@fragment
fn fs_lightcone(in: ConeVS) -> @location(0) vec4<f32> {
  let v = safe_norm(u.cam_pos.xyz - in.world_p, vec3<f32>(0.0, 0.0, 1.0));
  let n = safe_norm(in.world_n, vec3<f32>(0.0, 0.0, 1.0));
  let rim = pow(clamp(1.0 - abs(dot(n, v)), 0.0, 1.0), 1.85);
  let frac = in.local_p.x;
  let lat_ring = smoothstep(0.06, 0.0, abs(fract(frac * 5.0 - u.cam_up.w * 0.22 * in.nappe) - 0.5)) * 0.35;
  let apex_fade = smoothstep(0.02, 0.14, frac) * (1.0 - smoothstep(0.74, 1.0, frac));
  let col = select(
    mix(vec3<f32>(0.14, 0.90, 0.68), vec3<f32>(0.98, 0.78, 0.24), frac * 0.65),
    vec3<f32>(0.18, 0.62, 1.00),
    in.nappe < 0.0
  );
  let alpha = (0.045 + rim * 0.24 + lat_ring * 0.18) * apex_fade * u.focus_pos.w * u.cam_right.w;
  return vec4<f32>(col, alpha);
}
`;

// =========================================================================
// Tier-M2 WebGL2 (GLSL ES 3.00) Clean-Room Instanced Crystal + Trunk Fallback
// =========================================================================
export const GL2_CRYSTAL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_pos_r;
layout(location = 2) in vec4 a_col_a;
layout(location = 3) in vec4 a_cinfo;
layout(location = 4) in vec4 a_dinfo;

uniform mat4 u_vp;
uniform vec3 u_cam_pos;
uniform vec3 u_cam_right;
uniform vec3 u_cam_up;
uniform float u_z_morph;
uniform vec2 u_z_clip;

out vec3 v_world_pos;
out vec4 v_center_r;
out vec4 v_col_a;
out vec4 v_cinfo;
out vec4 v_dinfo;

void main() {
  int flags = int(a_dinfo.w + 0.5);
  float z = a_pos_r.z * u_z_morph;
  if ((flags & 8) != 0 || a_col_a.a <= 0.005 || z < u_z_clip.x || z > u_z_clip.y) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    v_col_a = vec4(0.0);
    return;
  }
  float pad = a_pos_r.w * (a_cinfo.w >= 2.5 ? 1.56 : 1.38);
  vec3 center = vec3(a_pos_r.x, a_pos_r.y, z);
  vec3 wp = center + u_cam_right * (a_quad.x * pad) + u_cam_up * (a_quad.y * pad);
  gl_Position = u_vp * vec4(wp, 1.0);
  v_world_pos = wp;
  v_center_r = vec4(center, a_pos_r.w);
  v_col_a = a_col_a;
  v_cinfo = a_cinfo;
  v_dinfo = a_dinfo;
}
`;

export const GL2_CRYSTAL_FS = `#version 300 es
precision highp float;
uniform vec3 u_cam_pos;

in vec3 v_world_pos;
in vec4 v_center_r;
in vec4 v_col_a;
in vec4 v_cinfo;
in vec4 v_dinfo;

out vec4 outColor;

vec3 safeNorm(vec3 v, vec3 fb) {
  float l2 = dot(v, v);
  return (l2 > 1e-10) ? (v * inversesqrt(l2)) : fb;
}

vec4 hitSphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - r * r;
  float disc = b * b - c;
  if (disc < 0.0) return vec4(-1.0, 0.0, 0.0, 0.0);
  float t = -b - sqrt(disc);
  if (t <= 0.0) return vec4(-1.0, 0.0, 0.0, 0.0);
  return vec4(t, safeNorm(ro + rd * t, -rd));
}

vec4 hitSlabs4(vec3 ro, vec3 rd, vec3 n0, vec3 n1, vec3 n2, vec3 n3, vec4 d) {
  float te = -1e9, tx = 1e9;
  vec3 nh = n0;
  vec3 ns[4] = vec3[4](n0, n1, n2, n3);
  float ds[4] = float[4](d.x, d.y, d.z, d.w);
  for (int k = 0; k < 4; k++) {
    float den = dot(ns[k], rd);
    float num = dot(ns[k], ro);
    if (abs(den) < 1e-6) {
      if (abs(num) > ds[k]) return vec4(-1.0, 0.0, 0.0, 0.0);
    } else {
      float inv = 1.0 / den;
      float t1 = (-ds[k] - num) * inv;
      float t2 = ( ds[k] - num) * inv;
      float ta = min(t1, t2);
      float tb = max(t1, t2);
      if (ta > te) { te = ta; nh = (t1 > t2) ? -ns[k] : ns[k]; }
      tx = min(tx, tb);
    }
  }
  if (te > tx || tx < 0.0) return vec4(-1.0, 0.0, 0.0, 0.0);
  return vec4(max(te, 0.0), nh);
}

vec4 hitTetra(vec3 ro, vec3 rd, float r) {
  float k = 0.57735027;
  vec3 ns[4] = vec3[4](vec3(k,k,k), vec3(-k,-k,k), vec3(-k,k,-k), vec3(k,-k,-k));
  float te = -1e9, tx = 1e9, d = r * 0.56;
  vec3 nh = ns[0];
  for (int i = 0; i < 4; i++) {
    float den = dot(ns[i], rd);
    float num = dot(ns[i], ro) - d;
    if (abs(den) < 1e-6) { if (num > 0.0) return vec4(-1.0, 0.0, 0.0, 0.0); }
    else {
      float t = -num / den;
      if (den < 0.0) { if (t > te) { te = t; nh = ns[i]; } }
      else { tx = min(tx, t); }
    }
  }
  if (te > tx || tx < 0.0) return vec4(-1.0, 0.0, 0.0, 0.0);
  return vec4(max(te, 0.0), nh);
}

void main() {
  if (v_col_a.a <= 0.005) discard;
  vec3 ro = u_cam_pos - v_center_r.xyz;
  vec3 rd = safeNorm(v_world_pos - u_cam_pos, vec3(0.0, 0.0, -1.0));
  float r = v_center_r.w;
  int sh = int(v_cinfo.x + 0.5);
  vec4 hit;
  if (sh == 1) {
    float k = 0.57735027;
    hit = hitSlabs4(ro, rd, vec3(k,k,k), vec3(-k,k,k), vec3(k,-k,k), vec3(k,k,-k), vec4(r * 0.74));
  } else if (sh == 2) {
    float s3 = 0.8660254;
    hit = hitSlabs4(ro, rd, vec3(1,0,0), vec3(0.5,s3,0), vec3(-0.5,s3,0), vec3(0,0,1), vec4(r*0.82, r*0.82, r*0.82, r*0.66));
  } else if (sh == 3) {
    hit = hitTetra(ro, rd, r * 1.18);
  } else if (sh == 4) {
    hit = hitSlabs4(ro, rd, vec3(1,0,0), vec3(0,1,0), vec3(0,0,1), vec3(0,0,1), vec4(r * 0.68));
  } else if (sh == 5) {
    float c45 = 0.70710678;
    hit = hitSlabs4(ro, rd, vec3(1,0,0), vec3(0,1,0), vec3(c45,c45,0), vec3(0,0,1), vec4(r*0.80, r*0.80, r*0.82, r*0.46));
  } else if (sh == 6) {
    hit = hitSphere(ro, rd, r * 0.68);
  } else {
    hit = hitSphere(ro, rd, r * 0.84);
  }
  float ringT = -1.0, ringBand = 0.0;
  if (v_cinfo.w >= 2.5 && abs(rd.z) > 1e-5) {
    float t = -ro.z / rd.z;
    if (t > 0.0) {
      float rho = length((ro + rd * t).xy);
      if (rho >= r * 1.05 && rho <= r * 1.38) {
        ringT = t;
        ringBand = 1.0 - abs((rho - r * 1.215) / (r * 0.165));
      }
    }
  }
  if (hit.x < 0.0 && ringT < 0.0) discard;
  vec3 ringCol = (v_cinfo.w >= 3.5) ? vec3(0.02, 0.96, 1.0) : vec3(0.08, 0.94, 0.60);
  if (hit.x < 0.0) {
    outColor = vec4(ringCol * (0.95 + 0.5 * ringBand), smoothstep(0.0, 0.7, ringBand) * v_col_a.a * 0.9);
    return;
  }
  vec3 n = safeNorm(hit.yzw, -rd);
  vec3 v = -rd;
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  bool isDia = v_cinfo.y < 0.5;
  float r0 = isDia ? 0.17201 : 0.035;
  float fres = r0 + (1.0 - r0) * pow(1.0 - ndv, 5.0);
  vec3 keyL = normalize(vec3(0.52, 0.28, 0.81));
  float diff = max(dot(n, keyL), 0.0);
  float spec = pow(max(dot(n, safeNorm(keyL + v, n)), 0.0), isDia ? 96.0 : 38.0);
  vec3 col = v_col_a.rgb * (0.20 + 0.68 * diff) + vec3(0.86, 0.96, 1.0) * fres * 0.62 + vec3(1.0) * spec * (isDia ? 1.05 : 0.62);
  col = col / (vec3(1.0) + col * 0.34);
  if (ringT >= 0.0 && ringT < hit.x) {
    col = mix(col, ringCol * 1.2, smoothstep(0.0, 0.7, ringBand) * 0.9);
  }
  outColor = vec4(col, v_col_a.a);
}
`;

export const GL2_LINE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec4 a_col;
uniform mat4 u_vp;
uniform float u_z_morph;
out vec4 v_col;
void main() {
  gl_Position = u_vp * vec4(a_pos.x, a_pos.y, a_pos.z * u_z_morph, 1.0);
  v_col = a_col;
}
`;

export const GL2_LINE_FS = `#version 300 es
precision highp float;
in vec4 v_col;
out vec4 outColor;
void main() {
  outColor = v_col;
}
`;
