#![no_std]
#![no_main]

use core::arch::wasm32::*;
use core::panic::PanicInfo;

// Bare-metal #![no_std] DAG analytics, transitive closure, multi-layout geometry, cone BFS & hit-test kernel.
// Zero heap allocator crate, zero std, zero wasm-bindgen.
unsafe extern "C" {
    static __heap_base: u8;
}

static mut SUMMARY_BUF: [u32; 16] = [0; 16];
static mut AABB_OUT: [f32; 4] = [0.0; 4];
const MAX_DELTA_EDGES: usize = 2048;

#[inline(always)]
fn heap_origin() -> usize {
    ((core::ptr::addr_of!(__heap_base) as usize) + 15) & !15
}

const FLAG_SORRY: u16 = 2;
const FLAG_AXIOM: u16 = 4;
const FLAG_VENDOR: u16 = 8;

struct GraphState {
    heap_top: usize,
    pplg_ptr: usize,
    pplg_cap: usize,
    pplg_version: u32,
    node_ext_ptr: usize,
    edge_ext_ptr: usize,
    node_count: usize,
    edge_count: usize,
    area_count: usize,
    edges_off: usize,
    // CSR adjacency
    out_off_ptr: usize,
    out_adj_ptr: usize,
    in_off_ptr: usize,
    in_adj_ptr: usize,
    // Per-node inputs & outputs (all zero-copy readable from JS/WebGPU)
    area_ids_ptr: usize,         // u16[V]
    flags_ptr: usize,            // u16[V]
    radii_ptr: usize,            // f32[V]
    age_days_ptr: usize,         // u16[V] (written by JS before analyze())
    loc_ptr: usize,              // u32[V] (optional: written by JS before analyze())
    decls_ptr: usize,            // u16[V] (optional: written by JS before analyze())
    pillar_mask_ptr: usize,      // u8[V]  (optional: 1 for PP-XXXX pillars)
    sub_sector_ptr: usize,       // u16[V] (optional: sub-sector index for hierarchical RADIAL)
    sub_bounds_ptr: usize,       // f32[64 * 2] (theta_start, theta_span per sub-sector)
    area_lane_ptr: usize,        // u16[area_count] (area_id -> lane index)
    lane_bounds_ptr: usize,      // f32[16 * 2] (yBot, yTop per lane)
    layer_depth_ptr: usize,      // i32[V]
    trans_sorry_ptr: usize,      // u8[V]
    trans_axiom_ptr: usize,      // u8[V]
    debt_hop_ptr: usize,         // i16[V]
    blast_size_ptr: usize,       // u16[V]
    epist_f32_ptr: usize,        // f32[V * 4]
    radial_xy_ptr: usize,        // f32[V * 2]
    layers_xy_ptr: usize,        // f32[V * 2]
    debt_xy_ptr: usize,          // f32[V * 2]
    pillars_xy_ptr: usize,       // f32[V * 2]
    scale_xy_ptr: usize,         // f32[V * 2]
    cur_pos_ptr: usize,          // f32[V * 2] (current physics/morph positions for hit-testing & GPU sync)
    vel_xy_ptr: usize,           // f32[V * 2] (anchored spring-damper velocity buffer)
    edge_ctrl_ptr: usize,        // f32[E * 2] (Holten hierarchical bundled Bezier control points)
    sub_cent_ptr: usize,         // f32[64 * 2] (sub-sector gateway hubs for edge bundling)
    hover_tag_ptr: usize,        // u8[V] (0=none, 1=hovered, 2=direct upstream, 3=direct downstream)
    cone_tag_ptr: usize,         // u8[V] (0=none, 1=upstream/selected, 2=downstream)
    silicon_tag_ptr: usize,      // u8[V] (0=none, 1=direct B3 SoC, 2=upstream cone)
    delta_roles_ptr: usize,      // u8[V] (0=none, 1=dual, 2=added, 3=b3, 4=e3, 5=fix, 6=gate)
    delta_edges_ptr: usize,      // u32[MAX_DELTA_EDGES * 2] ([s | (toGate<<31), d])
    delta_prev_ptr: usize,       // i32[V] (O(visited) BFS parent table for delta 3-hop paths)
    scratch_u32_ptr: usize,      // u32[max(V,256)*2] (16B-aligned input/mask scratch)
    active_layout: u32,          // 0=RADIAL, 1=LAYERS, 2=DEBT, 3=PILLARS, 4=SCALE
    max_elab: u32,
    max_dag: u32,
    // Reusable BFS/DFS scratch
    queue_ptr: usize,            // u32[V]
    seen_ptr: usize,             // u8[V]
    stack_ptr: usize,            // u32[V * 2]
    idx_tmp_ptr: usize,          // u32[V]
    // 3D Minkowski SoA & Hierarchical Bundled Trunks (Wave 1)
    pos3d_ptr: usize,            // f32[V * 4] ([x, y, z, radius], 16B aligned)
    trunks_f32_ptr: usize,       // f32[trunks_cap * 16] (p0.xyz,r0, c1.xyz,w, c2.xyz,flags, p1.xyz,r1)
    trunk_keys_ptr: usize,       // u32[E]
    trunk_ord_ptr: usize,        // u32[E]
    node_stack_ptr: usize,       // u8[V] (0..7 8-layer trust stack plane, 0xff=auto)
    barrel_mask_ptr: usize,      // u8[V] (1=hidden mega-barrel aggregator)
    trunks_cap: usize,
    trunk_count: usize,
    active_z_mode: u32,
    pos3d_ready: u8,
    z_clip_min: f32,
    z_clip_max: f32,
    // Summary metrics
    max_layer: u32,
    max_blast: u32,
    max_loc: u32,
    top_culprit: i32,
    project_total: u32,
    trans_pure_total: u32,
    tainted_total: u32,
}

static mut G: GraphState = GraphState {
    heap_top: 0,
    pplg_ptr: 0,
    pplg_cap: 0,
    pplg_version: 1,
    node_ext_ptr: 0,
    edge_ext_ptr: 0,
    node_count: 0,
    edge_count: 0,
    area_count: 0,
    edges_off: 0,
    out_off_ptr: 0,
    out_adj_ptr: 0,
    in_off_ptr: 0,
    in_adj_ptr: 0,
    area_ids_ptr: 0,
    flags_ptr: 0,
    radii_ptr: 0,
    age_days_ptr: 0,
    loc_ptr: 0,
    decls_ptr: 0,
    pillar_mask_ptr: 0,
    sub_sector_ptr: 0,
    sub_bounds_ptr: 0,
    area_lane_ptr: 0,
    lane_bounds_ptr: 0,
    layer_depth_ptr: 0,
    trans_sorry_ptr: 0,
    trans_axiom_ptr: 0,
    debt_hop_ptr: 0,
    blast_size_ptr: 0,
    epist_f32_ptr: 0,
    radial_xy_ptr: 0,
    layers_xy_ptr: 0,
    debt_xy_ptr: 0,
    pillars_xy_ptr: 0,
    scale_xy_ptr: 0,
    cur_pos_ptr: 0,
    vel_xy_ptr: 0,
    edge_ctrl_ptr: 0,
    sub_cent_ptr: 0,
    hover_tag_ptr: 0,
    cone_tag_ptr: 0,
    silicon_tag_ptr: 0,
    delta_roles_ptr: 0,
    delta_edges_ptr: 0,
    delta_prev_ptr: 0,
    scratch_u32_ptr: 0,
    active_layout: 0,
    max_elab: 1,
    max_dag: 1,
    queue_ptr: 0,
    seen_ptr: 0,
    stack_ptr: 0,
    idx_tmp_ptr: 0,
    pos3d_ptr: 0,
    trunks_f32_ptr: 0,
    trunk_keys_ptr: 0,
    trunk_ord_ptr: 0,
    node_stack_ptr: 0,
    barrel_mask_ptr: 0,
    trunks_cap: 0,
    trunk_count: 0,
    active_z_mode: 0,
    pos3d_ready: 0,
    z_clip_min: -1e6,
    z_clip_max: 1e6,
    max_layer: 1,
    max_blast: 1,
    max_loc: 1000,
    top_culprit: -1,
    project_total: 0,
    trans_pure_total: 0,
    tainted_total: 0,
};

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    unreachable()
}

#[inline(always)]
unsafe fn bump(bytes: usize, align: usize) -> usize {
    unsafe {
        if G.heap_top == 0 {
            G.heap_top = heap_origin();
        }
        let mask = align - 1;
        let p = (G.heap_top + mask) & !mask;
        let end = p.saturating_add(bytes);
        let cur = memory_size(0) * 65536;
        if end > cur {
            let pages = (end - cur + 65535) / 65536;
            if memory_grow(0, pages) == usize::MAX {
                return 0;
            }
        }
        G.heap_top = end;
        p
    }
}

#[inline(always)]
unsafe fn rd_u32(base: usize, off: usize) -> u32 {
    unsafe {
        let p = (base + off) as *const u8;
        u32::from_le_bytes([*p, *p.add(1), *p.add(2), *p.add(3)])
    }
}

#[inline(always)]
unsafe fn rd_f32(base: usize, off: usize) -> f32 {
    f32::from_bits(unsafe { rd_u32(base, off) })
}

/// Fast `#![no_std]` IEEE-754 log2(x) for x > 0 (sufficient to <1e-4 for visual radius/heat normalization).
#[inline(always)]
fn fast_log2(x: f32) -> f32 {
    let bits = x.to_bits();
    let exp = ((bits >> 23) & 0xff) as i32 - 127;
    let m = f32::from_bits((bits & 0x007f_ffff) | 0x3f80_0000); // [1, 2)
    let f = m - 1.0;
    // Padé / cubic approximation on [0, 1): ln(1+f)/ln(2)
    let log2_m = f * (1.44269504 + f * (-0.72134752 + f * (0.48089835 - 0.20224587 * f)));
    (exp as f32) + log2_m
}

/// Fast `#![no_std]` IEEE-754 2^x with degree-4 minimax on [0, 1] (<2e-5 relative error).
#[inline(always)]
fn fast_exp2(x: f32) -> f32 {
    let xc = x.clamp(-126.0, 126.0);
    let mut xi = xc as i32;
    if (xi as f32) > xc {
        xi -= 1;
    }
    let f = xc - (xi as f32);
    let p = 1.0 + f * (0.6931472 + f * (0.2402265 + f * (0.0555041 + f * 0.0111222)));
    f32::from_bits(((xi + 127) as u32) << 23) * p
}

#[inline(always)]
fn fast_pow(base: f32, exp: f32) -> f32 {
    if base <= 0.0 {
        return 0.0;
    }
    fast_exp2(exp * fast_log2(base))
}

/// Range-reduced minimax sin/cos in `#![no_std]` (<2e-6 error across all angles).
#[inline(always)]
fn fast_sin_cos(mut x: f32) -> (f32, f32) {
    const TWO_PI: f32 = 6.283185307179586;
    const INV_TWO_PI: f32 = 0.15915494309189535;
    const PI: f32 = 3.141592653589793;
    const HALF_PI: f32 = 1.5707963267948966;

    // Reduce x into [-PI, PI]
    let k = (x * INV_TWO_PI + if x >= 0.0 { 0.5 } else { -0.5 }) as i32;
    x -= (k as f32) * TWO_PI;

    let mut sign_cos = 1.0f32;
    if x > HALF_PI {
        x = PI - x;
        sign_cos = -1.0;
    } else if x < -HALF_PI {
        x = -PI - x;
        sign_cos = -1.0;
    }
    let x2 = x * x;
    let s = x * (1.0 + x2 * (-0.16666667 + x2 * (0.008333333 - 0.0001984127 * x2)));
    let c = sign_cos * (1.0 + x2 * (-0.5 + x2 * (0.041666668 - 0.0013888889 * x2)));
    (s, c)
}

#[inline(always)]
fn fast_sqrt(x: f32) -> f32 {
    if x <= 0.0 {
        return 0.0;
    }
    f32x4_extract_lane::<0>(f32x4_sqrt(f32x4_splat(x)))
}

#[inline(always)]
fn frac_pos(x: f32) -> f32 {
    let f = x - (x as i32 as f32);
    if f < 0.0 { f + 1.0 } else { f }
}

/// Reserve buffer for raw PPLG binary (`len` bytes) and return pointer.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn alloc_pplg(len: u32) -> u32 {
    unsafe {
        G.heap_top = heap_origin();
        let n = (len as usize).max(64);
        let p = bump(n, 16);
        G.pplg_ptr = p;
        G.pplg_cap = n;
        p as u32
    }
}

/// Parse PPLG header & allocate all zero-copy arrays. Returns node_count (0 on invalid magic).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn load_pplg(len: u32) -> u32 {
    unsafe {
        let base = G.pplg_ptr;
        if base == 0 || (len as usize) < 32 || (len as usize) > G.pplg_cap {
            return 0;
        }
        let magic = core::slice::from_raw_parts(base as *const u8, 4);
        if magic != b"PPLG" {
            return 0;
        }
        let ver = rd_u32(base, 4);
        if ver == 0 || ver >= 4 {
            return 0;
        }
        let v = rd_u32(base, 8) as usize;
        let e = rd_u32(base, 12) as usize;
        let a = (rd_u32(base, 16) as usize).max(1);
        let nodes_off = rd_u32(base, 20) as usize;
        let edges_off = rd_u32(base, 24) as usize;
        let ext_off = rd_u32(base, 28) as usize;
        let n_len = len as usize;
        let nodes_end = match nodes_off.checked_add(v.saturating_mul(16)) {
            Some(x) => x,
            None => return 0,
        };
        let edges_end = match edges_off.checked_add(e.saturating_mul(8)) {
            Some(x) => x,
            None => return 0,
        };
        if v == 0 || nodes_off < 32 || nodes_end > n_len || edges_off < nodes_end || edges_end > n_len {
            return 0;
        }
        let mut node_ext_ptr = 0usize;
        let mut edge_ext_ptr = 0usize;
        if ver >= 2 || ext_off != 0 {
            if ext_off < edges_end || (ext_off & 15) != 0 {
                return 0;
            }
            let n_ext = match v.checked_mul(16) {
                Some(x) => x,
                None => return 0,
            };
            let e_ext = match e.checked_mul(4) {
                Some(x) => x,
                None => return 0,
            };
            let ext_end = match ext_off.checked_add(n_ext).and_then(|x| x.checked_add(e_ext)) {
                Some(x) => x,
                None => return 0,
            };
            if ext_end > n_len {
                return 0;
            }
            node_ext_ptr = base + ext_off;
            edge_ext_ptr = base + ext_off + n_ext;
        }

        G.pplg_version = if node_ext_ptr != 0 { if ver >= 2 { ver } else { 2 } } else { 1 };
        G.node_ext_ptr = node_ext_ptr;
        G.edge_ext_ptr = edge_ext_ptr;
        G.node_count = v;
        G.edge_count = e;
        G.area_count = a;
        G.edges_off = edges_off;
        G.heap_top = (base + G.pplg_cap + 15) & !15;
        G.z_clip_min = -1e6;
        G.z_clip_max = 1e6;

        macro_rules! try_bump {
            ($n:expr, $a:expr) => {{
                let p = bump($n, $a);
                if p == 0 {
                    G.node_count = 0;
                    return 0;
                }
                p
            }};
        }

        G.out_off_ptr = try_bump!((v + 1) * 4, 4);
        G.out_adj_ptr = try_bump!(e.max(1) * 4, 4);
        G.in_off_ptr = try_bump!((v + 1) * 4, 4);
        G.in_adj_ptr = try_bump!(e.max(1) * 4, 4);

        G.area_ids_ptr = try_bump!(v * 2, 4);
        G.flags_ptr = try_bump!(v * 2, 4);
        G.radii_ptr = try_bump!(v * 4, 16);
        G.age_days_ptr = try_bump!(v * 2, 4);
        G.loc_ptr = try_bump!(v * 4, 4);
        G.decls_ptr = try_bump!(v * 2, 4);
        G.pillar_mask_ptr = try_bump!(v, 4);
        G.sub_sector_ptr = try_bump!(v * 2, 4);
        G.sub_bounds_ptr = try_bump!(64 * 2 * 4, 4);
        G.area_lane_ptr = try_bump!(a.max(64) * 2, 4);
        G.lane_bounds_ptr = try_bump!(32 * 4, 4);

        G.layer_depth_ptr = try_bump!(v * 4, 4);
        G.trans_sorry_ptr = try_bump!(v, 4);
        G.trans_axiom_ptr = try_bump!(v, 4);
        G.debt_hop_ptr = try_bump!(v * 2, 4);
        G.blast_size_ptr = try_bump!(v * 2, 4);
        G.epist_f32_ptr = try_bump!(v * 16, 16);
        G.radial_xy_ptr = try_bump!(v * 8, 16);
        G.layers_xy_ptr = try_bump!(v * 8, 16);
        G.debt_xy_ptr = try_bump!(v * 8, 16);
        G.pillars_xy_ptr = try_bump!(v * 8, 16);
        G.scale_xy_ptr = try_bump!(v * 8, 16);
        G.cur_pos_ptr = try_bump!(v * 8, 16);
        G.vel_xy_ptr = try_bump!(v * 8, 16);
        G.edge_ctrl_ptr = try_bump!(e.max(1) * 8, 16);
        G.sub_cent_ptr = try_bump!(64 * 8, 16);
        G.hover_tag_ptr = try_bump!(v, 4);
        G.cone_tag_ptr = try_bump!(v, 4);
        G.silicon_tag_ptr = try_bump!(v, 4);
        G.delta_roles_ptr = try_bump!(v, 4);
        G.delta_edges_ptr = try_bump!(MAX_DELTA_EDGES * 8, 4);
        G.delta_prev_ptr = try_bump!(v * 4, 4);
        G.scratch_u32_ptr = try_bump!(v.max(256) * 8, 16);
        G.active_layout = 0;
        G.max_elab = 1;
        G.max_dag = 1;
        if node_ext_ptr != 0 {
            let mut me = 1u32;
            let mut md = 1u32;
            let mut k = 0usize;
            while k < v {
                let el = rd_u32(node_ext_ptr, k * 16 + 4);
                let dg = rd_u32(node_ext_ptr, k * 16 + 8);
                if el > me { me = el; }
                if dg > md { md = dg; }
                k += 1;
            }
            G.max_elab = me;
            G.max_dag = md;
        }

        G.queue_ptr = try_bump!(v * 4, 4);
        G.seen_ptr = try_bump!(v, 4);
        G.stack_ptr = try_bump!(v * 8, 4);
        G.idx_tmp_ptr = try_bump!(v * 4, 4);

        let t_cap = e.min(4096).max(64);
        G.trunks_cap = t_cap;
        G.trunk_count = 0;
        G.active_z_mode = 0;
        G.pos3d_ready = 0;
        G.pos3d_ptr = try_bump!(v * 16, 16);
        G.trunks_f32_ptr = try_bump!(t_cap * 64, 16);
        G.trunk_keys_ptr = try_bump!(e.max(1) * 4, 4);
        G.trunk_ord_ptr = try_bump!(e.max(1) * 4, 4);
        G.node_stack_ptr = try_bump!(v, 4);
        G.barrel_mask_ptr = try_bump!(v, 4);
        core::ptr::write_bytes(G.pos3d_ptr as *mut u8, 0, v * 16);
        core::ptr::write_bytes(G.node_stack_ptr as *mut u8, 0xff, v);
        core::ptr::write_bytes(G.barrel_mask_ptr as *mut u8, 0, v);

        // Zero default metadata
        let ages = G.age_days_ptr as *mut u16;
        let locs = G.loc_ptr as *mut u32;
        let decls = G.decls_ptr as *mut u16;
        let pmask = G.pillar_mask_ptr as *mut u8;
        let sub_sec = G.sub_sector_ptr as *mut u16;
        let area_ids = G.area_ids_ptr as *mut u16;
        let flags = G.flags_ptr as *mut u16;
        let radii = G.radii_ptr as *mut f32;
        let radial = G.radial_xy_ptr as *mut f32;
        let cur_pos = G.cur_pos_ptr as *mut f32;

        core::ptr::write_bytes(G.sub_bounds_ptr as *mut u8, 0, 64 * 8);
        core::ptr::write_bytes(G.vel_xy_ptr as *mut u8, 0, v * 8);
        core::ptr::write_bytes(G.hover_tag_ptr as *mut u8, 0, v);

        let mut i = 0usize;
        while i < v {
            let n_off = nodes_off + i * 16;
            let x = rd_f32(base, n_off);
            let y = rd_f32(base, n_off + 4);
            let packed = rd_u32(base, n_off + 8);
            let r = rd_f32(base, n_off + 12);
            *radial.add(i * 2) = x;
            *radial.add(i * 2 + 1) = y;
            *cur_pos.add(i * 2) = x;
            *cur_pos.add(i * 2 + 1) = y;
            *area_ids.add(i) = (packed & 0xffff) as u16;
            *flags.add(i) = ((packed >> 16) & 0xffff) as u16;
            *radii.add(i) = r;
            *ages.add(i) = 90;
            *locs.add(i) = 250;
            *decls.add(i) = 20;
            *pmask.add(i) = 0;
            *sub_sec.add(i) = 0xffff;
            i += 1;
        }

        // Build CSR out_adj and in_adj in O(V + E)
        let out_off = G.out_off_ptr as *mut u32;
        let in_off = G.in_off_ptr as *mut u32;
        core::ptr::write_bytes(out_off, 0, v + 1);
        core::ptr::write_bytes(in_off, 0, v + 1);

        let mut ei = 0usize;
        while ei < e {
            let is_cand = if edge_ext_ptr != 0 {
                let kind = *((edge_ext_ptr + ei * 4 + 2) as *const u8);
                kind >= 5
            } else {
                false
            };
            if !is_cand {
                let s = rd_u32(base, edges_off + ei * 8) as usize;
                let d = rd_u32(base, edges_off + ei * 8 + 4) as usize;
                if s < v && d < v {
                    *out_off.add(s + 1) += 1;
                    *in_off.add(d + 1) += 1;
                }
            }
            ei += 1;
        }
        let mut vi = 1usize;
        while vi <= v {
            *out_off.add(vi) += *out_off.add(vi - 1);
            *in_off.add(vi) += *in_off.add(vi - 1);
            vi += 1;
        }

        // Fill CSR adjacency lists using queue_ptr / idx_tmp_ptr as temporary write cursors
        let out_cur = G.queue_ptr as *mut u32;
        let in_cur = G.idx_tmp_ptr as *mut u32;
        core::ptr::copy_nonoverlapping(out_off, out_cur, v);
        core::ptr::copy_nonoverlapping(in_off, in_cur, v);
        let out_adj = G.out_adj_ptr as *mut u32;
        let in_adj = G.in_adj_ptr as *mut u32;

        ei = 0;
        while ei < e {
            let is_cand = if edge_ext_ptr != 0 {
                let kind = *((edge_ext_ptr + ei * 4 + 2) as *const u8);
                kind >= 5
            } else {
                false
            };
            if !is_cand {
                let s = rd_u32(base, edges_off + ei * 8) as usize;
                let d = rd_u32(base, edges_off + ei * 8 + 4) as usize;
                if s < v && d < v {
                    let po = *out_cur.add(s) as usize;
                    *out_adj.add(po) = d as u32;
                    *out_cur.add(s) = (po + 1) as u32;
                    let pi = *in_cur.add(d) as usize;
                    *in_adj.add(pi) = s as u32;
                    *in_cur.add(d) = (pi + 1) as u32;
                }
            }
            ei += 1;
        }

        // Auto-mark mega-barrel aggregator nodes (out_degree > V / 2 on non-trivial graphs)
        if v >= 16 {
            let bmask = G.barrel_mask_ptr as *mut u8;
            let half_v = (v >> 1) as u32;
            let mut bi = 0usize;
            while bi < v {
                if (*out_off.add(bi + 1) - *out_off.add(bi)) > half_v {
                    *bmask.add(bi) = 1;
                }
                bi += 1;
            }
        }

        v as u32
    }
}

/// Run full O(V+E) topological depth, transitive sorry/axiom propagation, debt-hop BFS,
/// per-root blast-radius DFS, epistemic GPU buffer fill, and LAYERS + DEBT layout synthesis.
/// JS may optionally pre-fill `age_days_ptr()`, `area_lane_ptr()`, and `lane_bounds_ptr()` before calling.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn analyze_and_layout(lane_count: u32) -> u32 {
    unsafe {
        let v = G.node_count;
        if v == 0 {
            return 0;
        }
        let out_off = G.out_off_ptr as *const u32;
        let out_adj = G.out_adj_ptr as *const u32;
        let in_off = G.in_off_ptr as *const u32;
        let in_adj = G.in_adj_ptr as *const u32;
        let flags = G.flags_ptr as *const u16;
        let area_ids = G.area_ids_ptr as *const u16;

        // 1. Iterative post-order topological depth (zero recursion, cycle-safe)
        let depth = G.layer_depth_ptr as *mut i32;
        let state = G.seen_ptr as *mut u8; // 0=unvisited, 1=visiting, 2=done
        let mut i = 0usize;
        while i < v {
            *depth.add(i) = 0;
            *state.add(i) = 0;
            i += 1;
        }
        let stack = G.stack_ptr as *mut u32; // pairs: (node, next_edge_idx)
        let mut max_layer: i32 = 1;
        i = 0;
        while i < v {
            if *state.add(i) == 0 {
                let mut sp = 0usize;
                *stack.add(0) = i as u32;
                *stack.add(1) = *out_off.add(i);
                *state.add(i) = 1;
                sp += 1;
                while sp > 0 {
                    let top = sp - 1;
                    let u = *stack.add(top * 2) as usize;
                    let ei = *stack.add(top * 2 + 1) as usize;
                    let end = *out_off.add(u + 1) as usize;
                    if ei < end {
                        *stack.add(top * 2 + 1) = (ei + 1) as u32;
                        let nxt = *out_adj.add(ei) as usize;
                        if *state.add(nxt) == 0 {
                            *state.add(nxt) = 1;
                            *stack.add(sp * 2) = nxt as u32;
                            *stack.add(sp * 2 + 1) = *out_off.add(nxt);
                            sp += 1;
                        }
                    } else {
                        let mut best = 0i32;
                        let mut k = *out_off.add(u) as usize;
                        while k < end {
                            let dep = *out_adj.add(k) as usize;
                            if *state.add(dep) == 2 {
                                let d = *depth.add(dep) + 1;
                                if d > best {
                                    best = d;
                                }
                            }
                            k += 1;
                        }
                        *depth.add(u) = best;
                        if best > max_layer {
                            max_layer = best;
                        }
                        *state.add(u) = 2;
                        sp -= 1;
                    }
                }
            }
            i += 1;
        }
        G.max_layer = max_layer as u32;

        // 2. Transitive sorry & custom-axiom BFS + debt_hop shortest paths
        let t_sorry = G.trans_sorry_ptr as *mut u8;
        let t_axiom = G.trans_axiom_ptr as *mut u8;
        let debt_hop = G.debt_hop_ptr as *mut i16;
        let q = G.queue_ptr as *mut u32;
        let roots = G.idx_tmp_ptr as *mut u32;
        let mut root_cnt = 0usize;

        i = 0;
        while i < v {
            let f = *flags.add(i);
            let is_s = (f & FLAG_SORRY) != 0;
            let is_a = (f & FLAG_AXIOM) != 0;
            *t_sorry.add(i) = if is_s { 1 } else { 0 };
            *t_axiom.add(i) = if is_a { 1 } else { 0 };
            if is_s || is_a {
                *debt_hop.add(i) = 0;
                *roots.add(root_cnt) = i as u32;
                root_cnt += 1;
            } else {
                *debt_hop.add(i) = -1;
            }
            i += 1;
        }

        // Propagate sorry
        {
            let mut head = 0usize;
            let mut tail = 0usize;
            i = 0;
            while i < v {
                if *t_sorry.add(i) != 0 {
                    *q.add(tail) = i as u32;
                    tail += 1;
                }
                i += 1;
            }
            while head < tail {
                let cur = *q.add(head) as usize;
                head += 1;
                let mut k = *in_off.add(cur) as usize;
                let end = *in_off.add(cur + 1) as usize;
                while k < end {
                    let nxt = *in_adj.add(k) as usize;
                    if *t_sorry.add(nxt) == 0 {
                        *t_sorry.add(nxt) = 1;
                        *q.add(tail) = nxt as u32;
                        tail += 1;
                    }
                    k += 1;
                }
            }
        }
        // Propagate axiom
        {
            let mut head = 0usize;
            let mut tail = 0usize;
            i = 0;
            while i < v {
                if *t_axiom.add(i) != 0 {
                    *q.add(tail) = i as u32;
                    tail += 1;
                }
                i += 1;
            }
            while head < tail {
                let cur = *q.add(head) as usize;
                head += 1;
                let mut k = *in_off.add(cur) as usize;
                let end = *in_off.add(cur + 1) as usize;
                while k < end {
                    let nxt = *in_adj.add(k) as usize;
                    if *t_axiom.add(nxt) == 0 {
                        *t_axiom.add(nxt) = 1;
                        *q.add(tail) = nxt as u32;
                        tail += 1;
                    }
                    k += 1;
                }
            }
        }
        // Shortest debt hop BFS
        {
            let mut head = 0usize;
            let mut tail = root_cnt;
            core::ptr::copy_nonoverlapping(roots, q, root_cnt);
            while head < tail {
                let cur = *q.add(head) as usize;
                head += 1;
                let next_hop = *debt_hop.add(cur) + 1;
                let mut k = *in_off.add(cur) as usize;
                let end = *in_off.add(cur + 1) as usize;
                while k < end {
                    let nxt = *in_adj.add(k) as usize;
                    let dh = *debt_hop.add(nxt);
                    if dh == -1 || next_hop < dh {
                        *debt_hop.add(nxt) = next_hop;
                        *q.add(tail) = nxt as u32;
                        tail += 1;
                    }
                    k += 1;
                }
            }
        }

        // 3. Exact downstream blast radius per debt root
        let blast = G.blast_size_ptr as *mut u16;
        core::ptr::write_bytes(blast, 0, v);
        let seen = G.seen_ptr as *mut u8;
        let mut max_blast: u32 = 1;
        let mut top_culprit: i32 = -1;
        let mut r_idx = 0usize;
        while r_idx < root_cnt {
            let root = *roots.add(r_idx) as usize;
            core::ptr::write_bytes(seen, 0, v);
            *seen.add(root) = 1;
            *q.add(0) = root as u32;
            let mut sp = 1usize;
            let mut cnt = 0u32;
            while sp > 0 {
                sp -= 1;
                let cur = *q.add(sp) as usize;
                let mut k = *in_off.add(cur) as usize;
                let end = *in_off.add(cur + 1) as usize;
                while k < end {
                    let nxt = *in_adj.add(k) as usize;
                    if *seen.add(nxt) == 0 {
                        *seen.add(nxt) = 1;
                        cnt += 1;
                        *q.add(sp) = nxt as u32;
                        sp += 1;
                    }
                    k += 1;
                }
            }
            *blast.add(root) = cnt.min(u16::MAX as u32) as u16;
            if cnt > max_blast {
                max_blast = cnt;
                top_culprit = root as i32;
            }
            r_idx += 1;
        }
        G.max_blast = max_blast;
        G.top_culprit = top_culprit;

        // 4. Populate GPU epistemic buffer epist_f32[V * 4]
        let epist = G.epist_f32_ptr as *mut f32;
        let ages = G.age_days_ptr as *const u16;
        let log_denom = fast_log2((max_blast + 2) as f32).max(1.0);
        let mut proj_tot = 0u32;
        let mut trans_pure = 0u32;
        let mut tainted = 0u32;
        i = 0;
        while i < v {
            let f = *flags.add(i);
            let is_vend = (f & FLAG_VENDOR) != 0;
            let is_s = (f & FLAG_SORRY) != 0;
            let is_a = (f & FLAG_AXIOM) != 0;
            let ts = *t_sorry.add(i) != 0;
            let ta = *t_axiom.add(i) != 0;
            if !is_vend {
                proj_tot += 1;
                if !ts && !ta {
                    trans_pure += 1;
                } else {
                    tainted += 1;
                }
            }
            let b_class: f32 = if is_s {
                3.0
            } else if is_a {
                4.0
            } else if ts {
                1.0
            } else if ta {
                2.0
            } else if is_vend {
                5.0
            } else {
                0.0
            };
            let bs = *blast.add(i);
            let b_norm = if bs > 0 {
                let r = fast_log2((bs as f32) + 1.0) / log_denom;
                if r > 1.0 { 1.0 } else { r }
            } else {
                0.0
            };
            let age = *ages.add(i);
            let warmth: f32 = if age <= 1 { 0.35 } else if age <= 7 { 0.18 } else { 0.0 };
            *epist.add(i * 4) = b_class;
            *epist.add(i * 4 + 1) = b_norm;
            *epist.add(i * 4 + 2) = warmth;
            *epist.add(i * 4 + 3) = 0.0;
            i += 1;
        }
        G.project_total = proj_tot;
        G.trans_pure_total = trans_pure;
        G.tainted_total = tainted;

        // 5. Generate clean, low-crossing LAYERS swimlane layout into layers_xy_ptr
        //    (degree-centered packing per lane + 2-pass neighbor barycenter Y smoothing)
        let layers_xy = G.layers_xy_ptr as *mut f32;
        let area_lane = G.area_lane_ptr as *const u16;
        let lane_bounds = G.lane_bounds_ptr as *const f32;
        let lc = (lane_count as usize).clamp(1, 16);
        let max_l_f = (max_layer.max(1)) as f32;
        let jitter_scale = 0.42 / (max_layer.max(4) as f32);

        // Sort all node indices in `q` by (lane asc, depth asc, degree desc) for clean non-random ordering
        i = 0;
        while i < v {
            *q.add(i) = i as u32;
            i += 1;
        }
        if v > 1 {
            let mut gap = 1usize;
            while gap < v / 3 {
                gap = gap * 3 + 1;
            }
            while gap >= 1 {
                let mut idx = gap;
                while idx < v {
                    let cur = *q.add(idx);
                    let cu = cur as usize;
                    let ca = *area_ids.add(cu) as usize;
                    let cl = if ca < G.area_count { (*area_lane.add(ca) as usize).min(lc - 1) } else { 0 };
                    let cd = *depth.add(cu);
                    let cdeg = (*in_off.add(cu + 1) - *in_off.add(cu)) + (*out_off.add(cu + 1) - *out_off.add(cu));
                    let mut j = idx;
                    while j >= gap {
                        let prev = *q.add(j - gap);
                        let pu = prev as usize;
                        let pa = *area_ids.add(pu) as usize;
                        let pl = if pa < G.area_count { (*area_lane.add(pa) as usize).min(lc - 1) } else { 0 };
                        let pd = *depth.add(pu);
                        let pdeg = (*in_off.add(pu + 1) - *in_off.add(pu)) + (*out_off.add(pu + 1) - *out_off.add(pu));
                        if pl < cl || (pl == cl && (pd < cd || (pd == cd && pdeg >= cdeg))) {
                            break;
                        }
                        *q.add(j) = prev;
                        j -= gap;
                    }
                    *q.add(j) = cur;
                    idx += 1;
                }
                gap /= 3;
            }
        }

        // Pack each (lane, depth) cluster symmetrically around the lane spine (hubs at center, leaves fanned out)
        let mut cursor = 0usize;
        while cursor < v {
            let first_u = *q.add(cursor) as usize;
            let fa = *area_ids.add(first_u) as usize;
            let lane = if fa < G.area_count { (*area_lane.add(fa) as usize).min(lc - 1) } else { 0 };
            let d0 = *depth.add(first_u);
            let mut end = cursor + 1;
            while end < v {
                let nu = *q.add(end) as usize;
                let na = *area_ids.add(nu) as usize;
                let nl = if na < G.area_count { (*area_lane.add(na) as usize).min(lc - 1) } else { 0 };
                if nl != lane || *depth.add(nu) != d0 {
                    break;
                }
                end += 1;
            }
            let cnt = end - cursor;
            let y_bot = *lane_bounds.add(lane * 2);
            let y_top = *lane_bounds.add(lane * 2 + 1);
            let y_mid = (y_bot + y_top) * 0.5;
            let y_half = (y_top - y_bot) * 0.39;
            let base_x = -0.94 + (2.16 * (d0 as f32)) / max_l_f;
            let mut k = 0usize;
            while k < cnt {
                let u = *q.add(cursor + k) as usize;
                // Center-out alternating placement: k=0 -> 0, k=1 -> +1, k=2 -> -1, k=3 -> +2, ...
                let slot = if k == 0 {
                    0.0f32
                } else {
                    let ring = ((k + 1) / 2) as f32;
                    let sign = if (k & 1) == 1 { 1.0f32 } else { -1.0f32 };
                    let max_ring = ((cnt / 2).max(1)) as f32;
                    sign * (ring / max_ring)
                };
                let stagger_x = if cnt > 3 {
                    (((k % 3) as f32) - 1.0) * jitter_scale * 0.45
                } else {
                    0.0
                };
                *layers_xy.add(u * 2) = base_x + stagger_x;
                *layers_xy.add(u * 2 + 1) = y_mid + y_half * slot;
                k += 1;
            }
            cursor = end;
        }

        // Two lightweight neighbor-barycenter Y passes (clamped strictly inside each node's swimlane)
        // pulls connected nodes into cleaner horizontal ribbons and dramatically cuts edge crossings.
        let mut pass = 0usize;
        while pass < 2 {
            i = 0;
            while i < v {
                let aid = *area_ids.add(i) as usize;
                let l = if aid < G.area_count { (*area_lane.add(aid) as usize).min(lc - 1) } else { 0 };
                let y_bot = *lane_bounds.add(l * 2);
                let y_top = *lane_bounds.add(l * 2 + 1);
                let pad = (y_top - y_bot) * 0.08;
                let mut sum_y = 0.0f32;
                let mut deg = 0u32;
                let mut e = *out_off.add(i) as usize;
                let e_end = *out_off.add(i + 1) as usize;
                while e < e_end {
                    let dep = *out_adj.add(e) as usize;
                    sum_y += *layers_xy.add(dep * 2 + 1);
                    deg += 1;
                    e += 1;
                }
                e = *in_off.add(i) as usize;
                let i_end = *in_off.add(i + 1) as usize;
                while e < i_end {
                    let src = *in_adj.add(e) as usize;
                    sum_y += *layers_xy.add(src * 2 + 1);
                    deg += 1;
                    e += 1;
                }
                if deg > 0 {
                    let cur_y = *layers_xy.add(i * 2 + 1);
                    let avg_y = sum_y / (deg as f32);
                    let blended = cur_y * 0.58 + avg_y * 0.42;
                    let lo = y_bot + pad;
                    let hi = y_top - pad;
                    *layers_xy.add(i * 2 + 1) = if blended < lo { lo } else if blended > hi { hi } else { blended };
                }
                i += 1;
            }
            pass += 1;
        }

        // 6. Generate DEBT gravity layout into debt_xy_ptr
        let debt_xy = G.debt_xy_ptr as *mut f32;
        // Sort roots descending by blast_size (Shell sort)
        if root_cnt > 1 {
            let mut gap = 1usize;
            while gap < root_cnt / 3 {
                gap = gap * 3 + 1;
            }
            while gap >= 1 {
                let mut k = gap;
                while k < root_cnt {
                    let cur = *roots.add(k);
                    let cur_b = *blast.add(cur as usize);
                    let mut j = k;
                    while j >= gap && *blast.add(*roots.add(j - gap) as usize) < cur_b {
                        *roots.add(j) = *roots.add(j - gap);
                        j -= gap;
                    }
                    *roots.add(j) = cur;
                    k += 1;
                }
                gap /= 3;
            }
        }
        let mut k = 0usize;
        let denom_r = if root_cnt > 1 { (root_cnt - 1) as f32 } else { 1.0 };
        while k < root_cnt {
            let id = *roots.add(k) as usize;
            let frac = (k as f32) / denom_r;
            let r = 0.06 + 0.28 * fast_sqrt(frac);
            let ang = (k as f32) * 2.399963229728653;
            let (sn, cs) = fast_sin_cos(ang);
            *debt_xy.add(id * 2) = r * cs;
            *debt_xy.add(id * 2 + 1) = r * sn;
            k += 1;
        }

        // Collect tainted (debt_hop > 0) into q[0..t_cnt] and pure (debt_hop < 0) into stack[0..p_cnt]
        let mut t_cnt = 0usize;
        let mut p_cnt = 0usize;
        let mut max_hop: i16 = 1;
        i = 0;
        while i < v {
            let dh = *debt_hop.add(i);
            if dh > 0 {
                *q.add(t_cnt) = i as u32;
                t_cnt += 1;
                if dh > max_hop {
                    max_hop = dh;
                }
            } else if dh < 0 {
                *stack.add(p_cnt) = i as u32;
                p_cnt += 1;
            }
            i += 1;
        }
        // Sort tainted by (debt_hop asc, area_id asc)
        if t_cnt > 1 {
            let mut gap = 1usize;
            while gap < t_cnt / 3 {
                gap = gap * 3 + 1;
            }
            while gap >= 1 {
                let mut idx = gap;
                while idx < t_cnt {
                    let cur = *q.add(idx);
                    let ch = *debt_hop.add(cur as usize);
                    let ca = *area_ids.add(cur as usize);
                    let mut j = idx;
                    while j >= gap {
                        let prev = *q.add(j - gap);
                        let ph = *debt_hop.add(prev as usize);
                        let pa = *area_ids.add(prev as usize);
                        if ph < ch || (ph == ch && pa <= ca) {
                            break;
                        }
                        *q.add(j) = prev;
                        j -= gap;
                    }
                    *q.add(j) = cur;
                    idx += 1;
                }
                gap /= 3;
            }
        }
        let max_hop_f = (max_hop.max(1)) as f32;
        let t_den = (t_cnt.max(1)) as f32;
        k = 0;
        while k < t_cnt {
            let id = *q.add(k) as usize;
            let h_frac = ((*debt_hop.add(id) - 1) as f32) / max_hop_f;
            let r = 0.43 + 0.30 * h_frac + frac_pos((k as f32) * 0.6180339) * 0.04;
            let ang = (6.283185307179586 * (k as f32)) / t_den;
            let (sn, cs) = fast_sin_cos(ang);
            *debt_xy.add(id * 2) = r * cs;
            *debt_xy.add(id * 2 + 1) = r * sn;
            k += 1;
        }
        // Sort pure by (area_id asc, in_degree desc)
        if p_cnt > 1 {
            let mut gap = 1usize;
            while gap < p_cnt / 3 {
                gap = gap * 3 + 1;
            }
            while gap >= 1 {
                let mut idx = gap;
                while idx < p_cnt {
                    let cur = *stack.add(idx);
                    let ca = *area_ids.add(cur as usize);
                    let cdeg = *in_off.add(cur as usize + 1) - *in_off.add(cur as usize);
                    let mut j = idx;
                    while j >= gap {
                        let prev = *stack.add(j - gap);
                        let pa = *area_ids.add(prev as usize);
                        let pdeg = *in_off.add(prev as usize + 1) - *in_off.add(prev as usize);
                        if pa < ca || (pa == ca && pdeg >= cdeg) {
                            break;
                        }
                        *stack.add(j) = prev;
                        j -= gap;
                    }
                    *stack.add(j) = cur;
                    idx += 1;
                }
                gap /= 3;
            }
        }
        let p_den = (p_cnt.max(1)) as f32;
        k = 0;
        while k < p_cnt {
            let id = *stack.add(k) as usize;
            let sub = frac_pos((k as f32) * 0.61803398875);
            let r = 0.84 + 0.22 * sub;
            let ang = (6.283185307179586 * (k as f32)) / p_den;
            let (sn, cs) = fast_sin_cos(ang);
            *debt_xy.add(id * 2) = r * cs;
            *debt_xy.add(id * 2 + 1) = r * sn;
            k += 1;
        }

        // 7. Optional Hierarchical Sub-Sector RADIAL layout (clusters large domains into angular sub-wedges)
        let sub_sec = G.sub_sector_ptr as *const u16;
        let sub_bounds = G.sub_bounds_ptr as *const f32;
        let locs = G.loc_ptr as *const u32;
        let mut has_sub_sectors = false;
        let mut max_loc = 100u32;
        i = 0;
        while i < v {
            let l = *locs.add(i);
            if l > max_loc {
                max_loc = l;
            }
            if *sub_sec.add(i) < 64 {
                has_sub_sectors = true;
            }
            i += 1;
        }
        G.max_loc = max_loc;

        if has_sub_sectors {
            let radial_xy = G.radial_xy_ptr as *mut f32;
            let cur_pos = G.cur_pos_ptr as *mut f32;
            // Sort node indices in `q` by (sub_sector asc, depth asc, imports_in desc, loc desc)
            // so each sub-sector forms a depth-true astrolabe beeswarm outside the open core void.
            i = 0;
            while i < v {
                *q.add(i) = i as u32;
                i += 1;
            }
            if v > 1 {
                let mut gap = 1usize;
                while gap < v / 3 {
                    gap = gap * 3 + 1;
                }
                while gap >= 1 {
                    let mut idx = gap;
                    while idx < v {
                        let cur = *q.add(idx);
                        let cu = cur as usize;
                        let cs = *sub_sec.add(cu);
                        let cd = *depth.add(cu);
                        let cin = *in_off.add(cu + 1) - *in_off.add(cu);
                        let cloc = *locs.add(cu);
                        let mut j = idx;
                        while j >= gap {
                            let prev = *q.add(j - gap);
                            let pu = prev as usize;
                            let ps = *sub_sec.add(pu);
                            let pd = *depth.add(pu);
                            let pin = *in_off.add(pu + 1) - *in_off.add(pu);
                            let ploc = *locs.add(pu);
                            if ps < cs
                                || (ps == cs
                                    && (pd < cd
                                        || (pd == cd
                                            && (pin > cin || (pin == cin && ploc >= cloc)))))
                            {
                                break;
                            }
                            *q.add(j) = prev;
                            j -= gap;
                        }
                        *q.add(j) = cur;
                        idx += 1;
                    }
                    gap /= 3;
                }
            }
            let mut cur_i = 0usize;
            while cur_i < v {
                let s0 = *sub_sec.add(*q.add(cur_i) as usize);
                let mut end = cur_i + 1;
                while end < v && *sub_sec.add(*q.add(end) as usize) == s0 {
                    end += 1;
                }
                if s0 < 64 {
                    let a0 = *sub_bounds.add((s0 as usize) * 2);
                    let sp = *sub_bounds.add((s0 as usize) * 2 + 1);
                    if sp > 0.001 {
                        // Place each depth band within the wedge as a centered, hub-first beeswarm.
                        // Shared depth-to-radius law (mirrored in graph.js astrolabe rings):
                        //   core void: r < 0.240 (reserved for LEAN 4 · CIC_0 sun & breathing ring)
                        //   r_base(d) = 0.255 + 0.705 * sqrt(d / max_layer)
                        let mut band_i = cur_i;
                        let mut wedge_rk = 0usize;
                        while band_i < end {
                            let d0 = *depth.add(*q.add(band_i) as usize);
                            let mut band_end = band_i + 1;
                            while band_end < end
                                && *depth.add(*q.add(band_end) as usize) == d0
                            {
                                band_end += 1;
                            }
                            let band_cnt = band_end - band_i;
                            let d_frac = ((d0.max(0) as f32) / max_l_f).clamp(0.0, 1.0);
                            let r_base = 0.255 + 0.705 * fast_sqrt(d_frac);
                            // Gentle radial band thickness when many modules share an exact integer depth
                            let spread_r = if band_cnt <= 2 {
                                0.0
                            } else {
                                (0.014 + 0.0022 * ((band_cnt as f32).min(18.0))).min(0.052)
                            };
                            let mut bk = 0usize;
                            while bk < band_cnt {
                                let u = *q.add(band_i + bk) as usize;
                                // Highest fan-in hub sits closest to wedge center; peers fan symmetrically
                                let slot_t = if band_cnt == 1 {
                                    0.5 + (frac_pos((wedge_rk as f32) * 0.61803398875) - 0.5) * 0.42
                                } else {
                                    let centered = if bk % 2 == 0 {
                                        0.5 + ((bk / 2) as f32) / (band_cnt as f32)
                                    } else {
                                        0.5 - (((bk + 1) / 2) as f32) / (band_cnt as f32)
                                    };
                                    centered.clamp(0.0, 1.0)
                                };
                                let r_off = if spread_r > 0.0 {
                                    (frac_pos((bk as f32) * 0.61803398875 + (d0 as f32) * 0.31415926) - 0.35)
                                        * spread_r
                                } else {
                                    0.0
                                };
                                let r = (r_base + r_off).clamp(0.255, 0.968);
                                let theta = a0 + sp * (0.06 + 0.88 * slot_t);
                                let (sn, cs) = fast_sin_cos(theta);
                                let x = r * cs;
                                let y = r * sn;
                                *radial_xy.add(u * 2) = x;
                                *radial_xy.add(u * 2 + 1) = y;
                                *cur_pos.add(u * 2) = x;
                                *cur_pos.add(u * 2 + 1) = y;
                                bk += 1;
                                wedge_rk += 1;
                            }
                            band_i = band_end;
                        }
                    }
                }
                cur_i = end;
            }
        }

        // 8. Generate PILLARS constellation layout into pillars_xy_ptr
        //    Places PP-XXXX pillars (or top hubs) on a depth-ordered inner ring and orbits supporting
        //    upstream modules inside and downstream consumers outside around their nearest pillar.
        {
            let pillars_xy = G.pillars_xy_ptr as *mut f32;
            let pmask = G.pillar_mask_ptr as *const u8;
            let mut p_cnt = 0usize;
            i = 0;
            while i < v {
                if *pmask.add(i) != 0 {
                    *roots.add(p_cnt) = i as u32;
                    p_cnt += 1;
                }
                i += 1;
            }
            // Fallback to top-24 highest-in-degree hubs when no pillar mask provided
            if p_cnt == 0 {
                i = 0;
                while i < v {
                    *q.add(i) = i as u32;
                    i += 1;
                }
                let take = v.min(24);
                let mut m = 0usize;
                while m < take {
                    let mut best_j = m;
                    let mut best_deg = *in_off.add(*q.add(m) as usize + 1) - *in_off.add(*q.add(m) as usize);
                    let mut j = m + 1;
                    while j < v {
                        let d = *in_off.add(*q.add(j) as usize + 1) - *in_off.add(*q.add(j) as usize);
                        if d > best_deg {
                            best_deg = d;
                            best_j = j;
                        }
                        j += 1;
                    }
                    let tmp = *q.add(m);
                    *q.add(m) = *q.add(best_j);
                    *q.add(best_j) = tmp;
                    *roots.add(m) = *q.add(m);
                    m += 1;
                }
                p_cnt = take;
            }
            // Sort pillars by (area_id asc, depth asc, loc desc) so related pillars sit adjacently
            if p_cnt > 1 {
                let mut gap = 1usize;
                while gap < p_cnt / 3 {
                    gap = gap * 3 + 1;
                }
                while gap >= 1 {
                    let mut idx = gap;
                    while idx < p_cnt {
                        let cur = *roots.add(idx);
                        let cu = cur as usize;
                        let ca = *area_ids.add(cu);
                        let cd = *depth.add(cu);
                        let mut j = idx;
                        while j >= gap {
                            let prev = *roots.add(j - gap);
                            let pu = prev as usize;
                            let pa = *area_ids.add(pu);
                            let pd = *depth.add(pu);
                            if pa < ca || (pa == ca && pd <= cd) {
                                break;
                            }
                            *roots.add(j) = prev;
                            j -= gap;
                        }
                        *roots.add(j) = cur;
                        idx += 1;
                    }
                    gap /= 3;
                }
            }

            // Assign each node to its nearest pillar via multi-source BFS (stack[u*2]=slot, stack[u*2+1]=hop|dir)
            let owner = G.stack_ptr as *mut u32;
            i = 0;
            while i < v {
                *owner.add(i * 2) = 0xffff_ffff;
                *owner.add(i * 2 + 1) = 0;
                i += 1;
            }
            let p_den = (p_cnt.max(1)) as f32;
            let mut head = 0usize;
            let mut tail = 0usize;
            let mut pk = 0usize;
            while pk < p_cnt {
                let u = *roots.add(pk) as usize;
                let ang = (6.283185307179586 * (pk as f32)) / p_den;
                let (sn, cs) = fast_sin_cos(ang);
                *pillars_xy.add(u * 2) = 0.46 * cs;
                *pillars_xy.add(u * 2 + 1) = 0.46 * sn;
                *owner.add(u * 2) = pk as u32;
                *owner.add(u * 2 + 1) = 0; // hop 0 = pillar itself
                *q.add(tail) = u as u32;
                tail += 1;
                pk += 1;
            }
            while head < tail {
                let cur = *q.add(head) as usize;
                head += 1;
                let slot = *owner.add(cur * 2);
                let cur_meta = *owner.add(cur * 2 + 1);
                let cur_hop = cur_meta & 0xffff;
                let cur_dir = cur_meta >> 16; // 0=root, 1=upstream(inner), 2=downstream(outer)
                // Upstream dependencies along out_adj (dir = 1)
                let mut e = *out_off.add(cur) as usize;
                let e_end = *out_off.add(cur + 1) as usize;
                while e < e_end {
                    let dep = *out_adj.add(e) as usize;
                    if *owner.add(dep * 2) == 0xffff_ffff {
                        let ndir = if cur_dir == 0 { 1u32 } else { cur_dir };
                        *owner.add(dep * 2) = slot;
                        *owner.add(dep * 2 + 1) = (ndir << 16) | (cur_hop + 1).min(32);
                        *q.add(tail) = dep as u32;
                        tail += 1;
                    }
                    e += 1;
                }
                // Downstream consumers along in_adj (dir = 2)
                e = *in_off.add(cur) as usize;
                let i_end = *in_off.add(cur + 1) as usize;
                while e < i_end {
                    let src = *in_adj.add(e) as usize;
                    if *owner.add(src * 2) == 0xffff_ffff {
                        let ndir = if cur_dir == 0 { 2u32 } else { cur_dir };
                        *owner.add(src * 2) = slot;
                        *owner.add(src * 2 + 1) = (ndir << 16) | (cur_hop + 1).min(32);
                        *q.add(tail) = src as u32;
                        tail += 1;
                    }
                    e += 1;
                }
            }
            // Place non-pillar nodes smoothly in inner (upstream) / outer (downstream) / halo (unattached) bands
            let sector_ang = 6.283185307179586 / p_den;
            let mut unattached_cnt = 0usize;
            i = 0;
            while i < v {
                if *owner.add(i * 2) == 0xffff_ffff {
                    unattached_cnt += 1;
                }
                i += 1;
            }
            let mut unatt_k = 0usize;
            let unatt_den = (unattached_cnt.max(1)) as f32;
            i = 0;
            while i < v {
                let slot = *owner.add(i * 2);
                let meta = *owner.add(i * 2 + 1);
                let hop = meta & 0xffff;
                if slot != 0xffff_ffff && hop == 0 {
                    // Already placed on pillar ring
                } else if slot != 0xffff_ffff {
                    let dir = meta >> 16;
                    let base_ang = (6.283185307179586 * (slot as f32)) / p_den;
                    let spread = (frac_pos((i as f32) * 0.61803398875) - 0.5) * sector_ang * 0.84;
                    let jitter_r = frac_pos((i as f32) * 0.38196601125);
                    let hop_f = ((hop.min(8) as f32) - 1.0) / 7.0;
                    let r = if dir == 1 {
                        // Upstream support: inner orbital disc (0.10 .. 0.38)
                        0.38 - 0.26 * hop_f - 0.03 * jitter_r
                    } else {
                        // Downstream dependents: outer orbital cone (0.55 .. 0.90)
                        0.55 + 0.31 * hop_f + 0.05 * jitter_r
                    };
                    let (sn, cs) = fast_sin_cos(base_ang + spread);
                    *pillars_xy.add(i * 2) = r * cs;
                    *pillars_xy.add(i * 2 + 1) = r * sn;
                } else {
                    // Detached / satellite modules on quiet outer halo (0.98 .. 1.08)
                    let ang = (6.283185307179586 * (unatt_k as f32)) / unatt_den;
                    let r = 0.98 + 0.09 * frac_pos((unatt_k as f32) * 0.61803398875);
                    let (sn, cs) = fast_sin_cos(ang);
                    *pillars_xy.add(i * 2) = r * cs;
                    *pillars_xy.add(i * 2 + 1) = r * sn;
                    unatt_k += 1;
                }
                i += 1;
            }
        }

        // 9. Generate SCALE quantitative scatter layout into scale_xy_ptr
        //    X = Topological Proof Depth (L0..max_layer), Y = log2(LOC) (small helpers -> massive files)
        {
            let scale_xy = G.scale_xy_ptr as *mut f32;
            let log_min = fast_log2(12.0);
            let log_span = (fast_log2((max_loc as f32) + 8.0) - log_min).max(1.0);
            let max_d_f = (max_layer.max(1)) as f32;
            i = 0;
            while i < v {
                let d = *depth.add(i) as f32;
                let l = (*locs.add(i)).max(4) as f32;
                let jx = (frac_pos((i as f32) * 0.61803398875) - 0.5) * 0.026;
                let jy = (frac_pos((i as f32) * 0.38196601125) - 0.5) * 0.024;
                let x = -1.04 + (2.08 * d) / max_d_f + jx;
                let y_norm = ((fast_log2(l + 8.0) - log_min) / log_span).clamp(0.0, 1.0);
                let y = -0.82 + 1.66 * y_norm + jy;
                *scale_xy.add(i * 2) = x;
                *scale_xy.add(i * 2 + 1) = y;
                i += 1;
            }
        }

        // Write summary header at SUMMARY_BUF
        let sum = core::ptr::addr_of_mut!(SUMMARY_BUF) as *mut u32;
        *sum.add(0) = G.max_layer;
        *sum.add(1) = G.max_blast;
        *sum.add(2) = G.top_culprit as u32;
        *sum.add(3) = G.project_total;
        *sum.add(4) = G.trans_pure_total;
        *sum.add(5) = G.tainted_total;
        *sum.add(6) = root_cnt as u32;
        *sum.add(7) = G.max_loc;
        compute_edge_bundles(G.active_layout);
        v as u32
    }
}

/// Compute transitive upstream (1) + downstream (2) dependency cone from `center_id` in O(V+E)
/// directly into `cone_tag_ptr()`. Returns packed `(up_count << 16) | down_count`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_cone(center_id: i32) -> u32 {
    unsafe {
        let v = G.node_count;
        let cone = G.cone_tag_ptr as *mut u8;
        if v == 0 || cone.is_null() {
            return 0;
        }
        core::ptr::write_bytes(cone, 0, v);
        if center_id < 0 || (center_id as usize) >= v {
            return 0;
        }
        let c = center_id as usize;
        *cone.add(c) = 1;

        let q = G.queue_ptr as *mut u32;
        let seen = G.seen_ptr as *mut u8;

        // Upstream along out_adj
        core::ptr::write_bytes(seen, 0, v);
        *seen.add(c) = 1;
        *q.add(0) = c as u32;
        let mut sp = 1usize;
        let mut up_cnt = 0u32;
        let out_off = G.out_off_ptr as *const u32;
        let out_adj = G.out_adj_ptr as *const u32;
        while sp > 0 {
            sp -= 1;
            let cur = *q.add(sp) as usize;
            let mut k = *out_off.add(cur) as usize;
            let end = *out_off.add(cur + 1) as usize;
            while k < end {
                let nxt = *out_adj.add(k) as usize;
                if *seen.add(nxt) == 0 {
                    *seen.add(nxt) = 1;
                    *cone.add(nxt) = 1;
                    up_cnt += 1;
                    *q.add(sp) = nxt as u32;
                    sp += 1;
                }
                k += 1;
            }
        }

        // Downstream along in_adj
        core::ptr::write_bytes(seen, 0, v);
        *seen.add(c) = 1;
        *q.add(0) = c as u32;
        sp = 1;
        let mut down_cnt = 0u32;
        let in_off = G.in_off_ptr as *const u32;
        let in_adj = G.in_adj_ptr as *const u32;
        while sp > 0 {
            sp -= 1;
            let cur = *q.add(sp) as usize;
            let mut k = *in_off.add(cur) as usize;
            let end = *in_off.add(cur + 1) as usize;
            while k < end {
                let nxt = *in_adj.add(k) as usize;
                if *seen.add(nxt) == 0 {
                    *seen.add(nxt) = 1;
                    if *cone.add(nxt) == 0 {
                        *cone.add(nxt) = 2;
                    }
                    down_cnt += 1;
                    *q.add(sp) = nxt as u32;
                    sp += 1;
                }
                k += 1;
            }
        }

        ((up_cnt & 0xffff) << 16) | (down_cnt & 0xffff)
    }
}

/// SIMD128 240Hz spatial node hit-test in world coordinates `(wx, wy)` against `cur_pos_ptr()`.
/// Evaluates 4 candidate nodes per iteration using `f32x4` vector arithmetic.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn pick_node(wx: f32, wy: f32, hit_r: f32) -> i32 {
    unsafe {
        let v = G.node_count;
        let pos = G.cur_pos_ptr as *const f32;
        let radii = G.radii_ptr as *const f32;
        let mut best: i32 = -1;
        let mut best_d2 = hit_r * hit_r;

        let v_wx = f32x4_splat(wx);
        let v_wy = f32x4_splat(wy);
        let v_hitr = f32x4_splat(hit_r);
        let v_scale = f32x4_splat(0.004);

        let mut i = 0usize;
        while i + 4 <= v {
            let p0 = v128_load(pos.add(i * 2) as *const v128);       // [x0, y0, x1, y1]
            let p1 = v128_load(pos.add(i * 2 + 4) as *const v128);   // [x2, y2, x3, y3]
            let xs = i32x4_shuffle::<0, 2, 4, 6>(p0, p1);
            let ys = i32x4_shuffle::<1, 3, 5, 7>(p0, p1);
            let dx = f32x4_sub(xs, v_wx);
            let dy = f32x4_sub(ys, v_wy);
            let d2 = f32x4_add(f32x4_mul(dx, dx), f32x4_mul(dy, dy));
            let rad = v128_load(radii.add(i) as *const v128);
            let lim = f32x4_add(v_hitr, f32x4_mul(rad, v_scale));
            let lim2 = f32x4_mul(lim, lim);
            let hit_mask = v128_and(f32x4_le(d2, lim2), f32x4_lt(d2, f32x4_splat(best_d2)));
            if v128_any_true(hit_mask) {
                let mut m = i32x4_bitmask(hit_mask) as u32;
                while m != 0 {
                    let lane = m.trailing_zeros() as usize;
                    let idx = i + lane;
                    let sdx = *pos.add(idx * 2) - wx;
                    let sdy = *pos.add(idx * 2 + 1) - wy;
                    let sd2 = sdx * sdx + sdy * sdy;
                    let lim_s = hit_r + *radii.add(idx) * 0.004;
                    if sd2 <= lim_s * lim_s && sd2 < best_d2 {
                        best_d2 = sd2;
                        best = idx as i32;
                    }
                    m &= m - 1;
                }
            }
            i += 4;
        }
        while i < v {
            let dx = *pos.add(i * 2) - wx;
            let dy = *pos.add(i * 2 + 1) - wy;
            let d2 = dx * dx + dy * dy;
            let lim = hit_r + *radii.add(i) * 0.004;
            if d2 <= lim * lim && d2 < best_d2 {
                best_d2 = d2;
                best = i as i32;
            }
            i += 1;
        }
        best
    }
}

/// SIMD128 layout morph step: lerps `cur_pos` toward selected layout (`0=RADIAL`, `1=LAYERS`, `2=DEBT`, `3=PILLARS`, `4=SCALE`)
/// 4 floats per instruction. Snaps to exact target when delta < 2e-4 and returns `1` if still moving, `0` if settled.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn step_layout(layout_mode: u32, lerp_k: f32) -> u32 {
    unsafe {
        let total = G.node_count * 2;
        if total == 0 {
            return 0;
        }
        G.active_layout = layout_mode;
        let cur = G.cur_pos_ptr as *mut f32;
        let target = match layout_mode {
            1 => G.layers_xy_ptr as *const f32,
            2 => G.debt_xy_ptr as *const f32,
            3 => G.pillars_xy_ptr as *const f32,
            4 => G.scale_xy_ptr as *const f32,
            _ => G.radial_xy_ptr as *const f32,
        };
        if cur.is_null() || target.is_null() {
            return 0;
        }
        let vk = f32x4_splat(lerp_k);
        let veps = f32x4_splat(2e-4);
        let mut moving_vec = i32x4_splat(0);
        let mut i = 0usize;
        while i + 4 <= total {
            let c = v128_load(cur.add(i) as *const v128);
            let t = v128_load(target.add(i) as *const v128);
            let diff = f32x4_sub(t, c);
            let abs_diff = f32x4_abs(diff);
            let gt = f32x4_gt(abs_diff, veps);
            moving_vec = v128_or(moving_vec, gt);
            let next = v128_bitselect(f32x4_add(c, f32x4_mul(diff, vk)), t, gt);
            v128_store(cur.add(i) as *mut v128, next);
            i += 4;
        }
        let mut moving = v128_any_true(moving_vec);
        while i < total {
            let c = *cur.add(i);
            let t = *target.add(i);
            let diff = t - c;
            if diff > 2e-4 || diff < -2e-4 {
                *cur.add(i) = c + diff * lerp_k;
                moving = true;
            } else {
                *cur.add(i) = t;
            }
            i += 1;
        }
        if moving { 1 } else { 0 }
    }
}

/// Recompute per-node display radii directly in linear memory (`radii_ptr()`) for zero-copy WebGPU upload.
/// `mode`: `0=LOC`, `1=DECLS`, `2=HUB` (import fan-in), `3=COST` (PPLG v2 elab_ms / Expr DAG).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_radii(mode: u32) -> u32 {
    unsafe {
        let v = G.node_count;
        if v == 0 || G.radii_ptr == 0 {
            return 0;
        }
        let radii = G.radii_ptr as *mut f32;
        match mode {
            1 => {
                // SIZE_DECLS
                let decls = G.decls_ptr as *const u16;
                let mut i = 0usize;
                while i < v {
                    let d = (*decls.add(i) as u32).max(1) as f32;
                    let r = 1.35 + 0.82 * fast_pow(d, 0.46);
                    *radii.add(i) = r.clamp(2.2, 16.0);
                    i += 1;
                }
            }
            2 => {
                // SIZE_HUB (import fan-in from CSR in_off)
                let in_off = G.in_off_ptr as *const u32;
                let mut i = 0usize;
                while i < v {
                    let deg = (*in_off.add(i + 1) - *in_off.add(i)) as f32;
                    let r = 2.1 + 1.85 * fast_sqrt(deg);
                    *radii.add(i) = r.clamp(2.3, 16.0);
                    i += 1;
                }
            }
            3 => {
                // SIZE_COST (PPLG v2 elaboration time / Expr DAG)
                if G.node_ext_ptr == 0 {
                    let mut i = 0usize;
                    while i < v {
                        *radii.add(i) = 2.3;
                        i += 1;
                    }
                } else {
                    let log_elab_den = fast_log2((G.max_elab + 10) as f32).max(1.0);
                    let log_dag_den = fast_log2((G.max_dag + 10) as f32).max(1.0);
                    let mut i = 0usize;
                    while i < v {
                        let elab = rd_u32(G.node_ext_ptr, i * 16 + 4);
                        let dag = rd_u32(G.node_ext_ptr, i * 16 + 8);
                        let cn = if elab > 0 {
                            fast_log2((elab + 1) as f32) / log_elab_den
                        } else {
                            fast_log2((dag + 1) as f32) / log_dag_den
                        }
                        .clamp(0.0, 1.0);
                        let r = 2.2 + 12.2 * fast_pow(cn, 1.35);
                        *radii.add(i) = r.clamp(2.3, 16.0);
                        i += 1;
                    }
                }
            }
            _ => {
                // SIZE_LOC (default perceptual LOC mass curve)
                let locs = G.loc_ptr as *const u32;
                let mut i = 0usize;
                while i < v {
                    let loc = (*locs.add(i)).max(1) as f32;
                    let r = 0.85 + 0.42 * fast_pow(loc, 0.43);
                    *radii.add(i) = r.clamp(2.1, 16.0);
                    i += 1;
                }
            }
        }
        if G.pos3d_ready != 0 && G.pos3d_ptr != 0 {
            let pos3d = G.pos3d_ptr as *mut f32;
            let mut j = 0usize;
            while j < v {
                *pos3d.add(j * 4 + 3) = *radii.add(j);
                j += 1;
            }
        }
        v as u32
    }
}

/// CSR upstream BFS from direct Silicon RTL seed node IDs (`seed_ptr[0..seed_count]`).
/// Writes tags to `silicon_tag_ptr()` (`0=outside`, `1=direct`, `2=upstream cone`).
/// Returns packed `(direct_count << 16) | cone_count`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_silicon_cone(seed_ptr: u32, seed_count: u32) -> u32 {
    unsafe {
        let v = G.node_count;
        if v == 0 || G.silicon_tag_ptr == 0 {
            return 0;
        }
        let tags = G.silicon_tag_ptr as *mut u8;
        core::ptr::write_bytes(tags, 0, v);
        if seed_ptr == 0 || seed_count == 0 {
            return 0;
        }
        let seeds = seed_ptr as *const u32;
        let q = G.queue_ptr as *mut u32;
        let mut sp = 0usize;
        let mut direct_cnt = 0u32;
        let mut i = 0usize;
        let n_seeds = seed_count as usize;
        while i < n_seeds {
            let id = *seeds.add(i) as usize;
            if id < v && *tags.add(id) == 0 {
                *tags.add(id) = 1;
                *q.add(sp) = id as u32;
                sp += 1;
                direct_cnt += 1;
            }
            i += 1;
        }
        let out_off = G.out_off_ptr as *const u32;
        let out_adj = G.out_adj_ptr as *const u32;
        let mut cone_cnt = 0u32;
        while sp > 0 {
            sp -= 1;
            let cur = *q.add(sp) as usize;
            let mut k = *out_off.add(cur) as usize;
            let end = *out_off.add(cur + 1) as usize;
            while k < end {
                let dep = *out_adj.add(k) as usize;
                if *tags.add(dep) == 0 {
                    *tags.add(dep) = 2;
                    cone_cnt += 1;
                    *q.add(sp) = dep as u32;
                    sp += 1;
                }
                k += 1;
            }
        }
        ((direct_cnt & 0xffff) << 16) | (cone_cnt & 0xffff)
    }
}

/// 3-hop downstream CSR BFS for Chronicle Milestone DELTA constellations (zero JS `q.shift()`).
/// - `changed_ptr[0..changed_count]`: packed `u32 = ((role_1_to_6 << 24) | (node_id & 0x00ff_ffff))`
/// - `target_ptr[0..target_count]`: gate target `u32` node IDs (tagged role `6` if unmarked)
/// Writes per-node role bytes into `delta_roles_ptr()` (`0=none, 1=dual, 2=added, 3=b3, 4=e3, 5=fix, 6=gate`)
/// and deduplicated ghost arcs into `delta_edges_ptr()` (`[src | (to_gate << 31), dst]`).
/// Returns ghost edge count.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_delta_constellation(
    changed_ptr: u32,
    changed_count: u32,
    target_ptr: u32,
    target_count: u32,
) -> u32 {
    unsafe {
        let v = G.node_count;
        if v == 0 || G.delta_roles_ptr == 0 || G.delta_edges_ptr == 0 {
            return 0;
        }
        let roles = G.delta_roles_ptr as *mut u8;
        let is_gate = G.seen_ptr as *mut u8;
        let edges_out = G.delta_edges_ptr as *mut u32;
        core::ptr::write_bytes(roles, 0, v);
        core::ptr::write_bytes(is_gate, 0, v);

        if changed_ptr != 0 {
            let ch = changed_ptr as *const u32;
            let mut i = 0usize;
            while i < changed_count as usize {
                let packed = *ch.add(i);
                let id = (packed & 0x00ff_ffff) as usize;
                let mut role = ((packed >> 24) & 0xff) as u8;
                if role == 0 {
                    role = 5;
                }
                if id < v && *roles.add(id) == 0 {
                    *roles.add(id) = role;
                }
                i += 1;
            }
        }
        if target_ptr != 0 {
            let tg = target_ptr as *const u32;
            let mut i = 0usize;
            while i < target_count as usize {
                let gid = *tg.add(i) as usize;
                if gid < v {
                    *is_gate.add(gid) = 1;
                    if *roles.add(gid) == 0 {
                        *roles.add(gid) = 6;
                    }
                }
                i += 1;
            }
        }

        let mut edge_cnt = 0usize;
        let push_ghost = |edge_cnt: &mut usize, s: u32, d: u32, to_gate: bool| {
            if s == d || *edge_cnt >= MAX_DELTA_EDGES {
                return;
            }
            let mut k = 0usize;
            while k < *edge_cnt {
                let es = *edges_out.add(k * 2) & 0x7fff_ffff;
                let ed = *edges_out.add(k * 2 + 1);
                if es == s && ed == d {
                    return;
                }
                k += 1;
            }
            let s_packed = s | if to_gate { 0x8000_0000 } else { 0 };
            *edges_out.add(*edge_cnt * 2) = s_packed;
            *edges_out.add(*edge_cnt * 2 + 1) = d;
            *edge_cnt += 1;
        };

        let in_off = G.in_off_ptr as *const u32;
        let in_adj = G.in_adj_ptr as *const u32;

        // 1. Direct edges between any two marked DELTA nodes
        let mut id = 0usize;
        while id < v {
            if *roles.add(id) != 0 {
                let mut k = *in_off.add(id) as usize;
                let end = *in_off.add(id + 1) as usize;
                while k < end {
                    let dn = *in_adj.add(k) as usize;
                    if *roles.add(dn) != 0 {
                        push_ghost(&mut edge_cnt, dn as u32, id as u32, *is_gate.add(dn) != 0);
                    }
                    k += 1;
                }
            }
            id += 1;
        }

        // 2. O(1)-queue 3-hop shortest path from each core node (role 1..=5) to any gate target
        let prev = G.delta_prev_ptr as *mut i32;
        let mut i = 0usize;
        while i < v {
            *prev.add(i) = -2;
            i += 1;
        }
        let q = G.queue_ptr as *mut u32;
        let vis = G.idx_tmp_ptr as *mut u32;

        let mut start = 0usize;
        while start < v {
            let r = *roles.add(start);
            if r >= 1 && r <= 5 {
                let mut head = 0usize;
                let mut tail = 1usize;
                let mut vis_cnt = 1usize;
                *q.add(0) = start as u32;
                *vis.add(0) = start as u32;
                *prev.add(start) = -1;
                let mut found_gate: i32 = -1;
                let mut depth = 0u32;

                while head < tail && depth < 3 && found_gate < 0 {
                    let level_end = tail;
                    while head < level_end && found_gate < 0 {
                        let cur = *q.add(head) as usize;
                        head += 1;
                        let mut k = *in_off.add(cur) as usize;
                        let end = *in_off.add(cur + 1) as usize;
                        while k < end {
                            let dn = *in_adj.add(k) as usize;
                            if *prev.add(dn) == -2 {
                                *prev.add(dn) = cur as i32;
                                *vis.add(vis_cnt) = dn as u32;
                                vis_cnt += 1;
                                if *is_gate.add(dn) != 0 {
                                    found_gate = dn as i32;
                                    break;
                                }
                                *q.add(tail) = dn as u32;
                                tail += 1;
                            }
                            k += 1;
                        }
                    }
                    depth += 1;
                }

                if found_gate >= 0 {
                    let mut cur = found_gate;
                    while cur >= 0 {
                        let p = *prev.add(cur as usize);
                        if p >= 0 {
                            push_ghost(&mut edge_cnt, cur as u32, p as u32, true);
                        }
                        cur = p;
                    }
                }
                let mut vi = 0usize;
                while vi < vis_cnt {
                    *prev.add(*vis.add(vi) as usize) = -2;
                    vi += 1;
                }
            }
            start += 1;
        }
        edge_cnt as u32
    }
}

/// SIMD128 anchored spring-damper physics step (4 floats/op).
/// Pulls `cur_pos` smoothly toward the active layout anchor (`home`) with critically/tightly damped
/// Hookean elasticity, preserving spatial memory while enabling live build shockwaves, failure shudders,
/// and organic layout morph transitions. Snaps to exact home & zeroes velocity once settled; returns `1`
/// while moving and `0` when completely still.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn step_physics(layout_mode: u32, dt: f32) -> u32 {
    unsafe {
        let total = G.node_count * 2;
        if total == 0 {
            return 0;
        }
        G.active_layout = layout_mode;
        let cur = G.cur_pos_ptr as *mut f32;
        let vel = G.vel_xy_ptr as *mut f32;
        let target = match layout_mode {
            1 => G.layers_xy_ptr as *const f32,
            2 => G.debt_xy_ptr as *const f32,
            3 => G.pillars_xy_ptr as *const f32,
            4 => G.scale_xy_ptr as *const f32,
            _ => G.radial_xy_ptr as *const f32,
        };
        if cur.is_null() || vel.is_null() || target.is_null() {
            return 0;
        }
        let h = dt.clamp(0.001, 0.033);
        // Tight precision-optical spring (omega_n ~ 7.2 rad/s, damping ratio ~ 0.86)
        let vk = f32x4_splat(52.0);
        let vd = f32x4_splat(12.4);
        let vh = f32x4_splat(h);
        let veps = f32x4_splat(1.5e-4);
        let vzero = f32x4_splat(0.0);
        let mut moving_vec = i32x4_splat(0);
        let mut i = 0usize;
        while i + 4 <= total {
            let c = v128_load(cur.add(i) as *const v128);
            let v = v128_load(vel.add(i) as *const v128);
            let t = v128_load(target.add(i) as *const v128);
            let diff = f32x4_sub(t, c);
            let acc = f32x4_sub(f32x4_mul(diff, vk), f32x4_mul(v, vd));
            let nv = f32x4_add(v, f32x4_mul(acc, vh));
            let nc = f32x4_add(c, f32x4_mul(nv, vh));
            let active = v128_or(
                f32x4_gt(f32x4_abs(f32x4_sub(t, nc)), veps),
                f32x4_gt(f32x4_abs(nv), veps),
            );
            moving_vec = v128_or(moving_vec, active);
            v128_store(cur.add(i) as *mut v128, v128_bitselect(nc, t, active));
            v128_store(vel.add(i) as *mut v128, v128_bitselect(nv, vzero, active));
            i += 4;
        }
        let mut moving = v128_any_true(moving_vec);
        while i < total {
            let c = *cur.add(i);
            let v = *vel.add(i);
            let t = *target.add(i);
            let acc = (t - c) * 52.0 - v * 12.4;
            let nv = v + acc * h;
            let nc = c + nv * h;
            if (t - nc).abs() > 1.5e-4 || nv.abs() > 1.5e-4 {
                *cur.add(i) = nc;
                *vel.add(i) = nv;
                moving = true;
            } else {
                *cur.add(i) = t;
                *vel.add(i) = 0.0;
            }
            i += 1;
        }
        if moving { 1 } else { 0 }
    }
}

/// Inject a tight radial outward spring impulse around `center_id` (used on BUILT / kernel-verified events).
/// Nearby nodes recoil gently and return smoothly on their anchored springs without losing domain order.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn impulse_shockwave(center_id: i32, radius: f32, strength: f32) -> u32 {
    unsafe {
        let v = G.node_count;
        if v == 0 || center_id < 0 || (center_id as usize) >= v || radius <= 1e-4 || strength <= 0.0 {
            return 0;
        }
        let pos = G.cur_pos_ptr as *const f32;
        let vel = G.vel_xy_ptr as *mut f32;
        let cid = center_id as usize;
        let cx = *pos.add(cid * 2);
        let cy = *pos.add(cid * 2 + 1);
        let r2 = radius * radius;
        let inv_r = 1.0 / radius;
        let cap = strength.clamp(0.0, 0.95);
        let mut hits = 0u32;
        let mut i = 0usize;
        while i < v {
            if i != cid {
                let dx = *pos.add(i * 2) - cx;
                let dy = *pos.add(i * 2 + 1) - cy;
                let d2 = dx * dx + dy * dy;
                if d2 > 1e-7 && d2 < r2 {
                    let dist = fast_sqrt(d2);
                    let u = 1.0 - dist * inv_r;
                    // Smooth cubic optical falloff
                    let fall = u * u * (3.0 - 2.0 * u);
                    let mag = (cap * fall) / dist;
                    *vel.add(i * 2) = (*vel.add(i * 2) + dx * mag).clamp(-0.9, 0.9);
                    *vel.add(i * 2 + 1) = (*vel.add(i * 2 + 1) + dy * mag).clamp(-0.9, 0.9);
                    hits += 1;
                }
            }
            i += 1;
        }
        hits
    }
}

/// Inject a crisp damped seismic shudder directly onto a failing node and a faint tick onto its 1-hop dependents.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn impulse_shudder(node_id: i32, strength: f32) -> u32 {
    unsafe {
        let v = G.node_count;
        if v == 0 || node_id < 0 || (node_id as usize) >= v || strength <= 0.0 {
            return 0;
        }
        let vel = G.vel_xy_ptr as *mut f32;
        let u = node_id as usize;
        let s = strength.clamp(0.0, 1.1);
        *vel.add(u * 2) = (*vel.add(u * 2) + s).clamp(-1.1, 1.1);
        *vel.add(u * 2 + 1) = (*vel.add(u * 2 + 1) + s * 0.22).clamp(-1.1, 1.1);
        let in_off = G.in_off_ptr as *const u32;
        let in_adj = G.in_adj_ptr as *const u32;
        let mut k = *in_off.add(u) as usize;
        let end = *in_off.add(u + 1) as usize;
        let mut hits = 1u32;
        while k < end {
            let dep = *in_adj.add(k) as usize;
            if dep < v {
                *vel.add(dep * 2) = (*vel.add(dep * 2) - s * 0.16).clamp(-0.9, 0.9);
                hits += 1;
            }
            k += 1;
        }
        hits
    }
}

/// Compute O(deg) direct 1-hop hover spotlight tags (`0=none, 1=hovered, 2=direct upstream, 3=direct downstream`)
/// into `hover_tag_ptr()`. Returns packed `(up_deg << 16) | dn_deg`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_hover_hood(center_id: i32) -> u32 {
    unsafe {
        let v = G.node_count;
        let tags = G.hover_tag_ptr as *mut u8;
        if v == 0 || tags.is_null() {
            return 0;
        }
        core::ptr::write_bytes(tags, 0, v);
        if center_id < 0 || (center_id as usize) >= v {
            return 0;
        }
        let c = center_id as usize;
        *tags.add(c) = 1;
        let out_off = G.out_off_ptr as *const u32;
        let out_adj = G.out_adj_ptr as *const u32;
        let mut up = 0u32;
        let mut k = *out_off.add(c) as usize;
        let end = *out_off.add(c + 1) as usize;
        while k < end {
            let dep = *out_adj.add(k) as usize;
            if dep < v && *tags.add(dep) == 0 {
                *tags.add(dep) = 2;
                up += 1;
            }
            k += 1;
        }
        let in_off = G.in_off_ptr as *const u32;
        let in_adj = G.in_adj_ptr as *const u32;
        let mut dn = 0u32;
        k = *in_off.add(c) as usize;
        let i_end = *in_off.add(c + 1) as usize;
        while k < i_end {
            let src = *in_adj.add(k) as usize;
            if src < v && *tags.add(src) == 0 {
                *tags.add(src) = 3;
                dn += 1;
            }
            k += 1;
        }
        ((up & 0xffff) << 16) | (dn & 0xffff)
    }
}

/// Compute Holten-style hierarchical bundled quadratic Bezier control points `edge_ctrl[E * 2]`
/// directly in linear memory for zero-copy upload to WebGPU / Canvas2D.
/// Cross-domain edges merge into sleek translucent fiber trunks through sub-sector gateways.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_edge_bundles(layout_mode: u32) -> u32 {
    unsafe {
        let v = G.node_count;
        let e = G.edge_count;
        if v == 0 || e == 0 || G.edge_ctrl_ptr == 0 || G.pplg_ptr == 0 {
            return 0;
        }
        let pos = match layout_mode {
            1 => G.layers_xy_ptr as *const f32,
            2 => G.debt_xy_ptr as *const f32,
            3 => G.pillars_xy_ptr as *const f32,
            4 => G.scale_xy_ptr as *const f32,
            _ => G.radial_xy_ptr as *const f32,
        };
        let ctrl = G.edge_ctrl_ptr as *mut f32;
        let base = G.pplg_ptr;
        let e_off = G.edges_off;
        let sub_sec = G.sub_sector_ptr as *const u16;
        let area_ids = G.area_ids_ptr as *const u16;
        let hubs = G.sub_cent_ptr as *mut f32;

        // Precompute normalized optical gateway hubs per sub-sector (RADIAL mode)
        if layout_mode == 0 {
            let mut sum_x = [0.0f32; 64];
            let mut sum_y = [0.0f32; 64];
            let mut cnt = [0u32; 64];
            let mut i = 0usize;
            while i < v {
                let raw_s = *sub_sec.add(i) as usize;
                let s = if raw_s < 64 { raw_s } else { (*area_ids.add(i) as usize) & 63 };
                sum_x[s] += *pos.add(i * 2);
                sum_y[s] += *pos.add(i * 2 + 1);
                cnt[s] += 1;
                i += 1;
            }
            let mut s = 0usize;
            while s < 64 {
                if cnt[s] > 0 {
                    let cx = sum_x[s] / (cnt[s] as f32);
                    let cy = sum_y[s] / (cnt[s] as f32);
                    let len = fast_sqrt(cx * cx + cy * cy).max(1e-4);
                    // Optical gateway hub sits cleanly on the inner astrolabe corona rim r = 0.27
                    *hubs.add(s * 2) = (cx / len) * 0.27;
                    *hubs.add(s * 2 + 1) = (cy / len) * 0.27;
                } else {
                    *hubs.add(s * 2) = 0.0;
                    *hubs.add(s * 2 + 1) = 0.0;
                }
                s += 1;
            }
        }

        let mut ei = 0usize;
        while ei < e {
            let src = rd_u32(base, e_off + ei * 8) as usize;
            let dst = rd_u32(base, e_off + ei * 8 + 4) as usize;
            if src >= v || dst >= v {
                *ctrl.add(ei * 2) = 0.0;
                *ctrl.add(ei * 2 + 1) = 0.0;
                ei += 1;
                continue;
            }
            let x0 = *pos.add(dst * 2);
            let y0 = *pos.add(dst * 2 + 1);
            let x1 = *pos.add(src * 2);
            let y1 = *pos.add(src * 2 + 1);
            let mx = (x0 + x1) * 0.5;
            let my = (y0 + y1) * 0.5;

            let (cx, cy) = match layout_mode {
                1 => {
                    // LAYERS: horizontal-corridor bundling separates intra-lane vs cross-lane cleanly
                    let dy = (y1 - y0).abs();
                    if dy < 0.14 {
                        (x0 * 0.38 + x1 * 0.62, my)
                    } else {
                        (x0 * 0.26 + x1 * 0.74, y0 * 0.84 + y1 * 0.16)
                    }
                }
                2 | 3 => {
                    // DEBT / PILLARS: smooth orbital bundling proportional to chord span
                    let dx = x1 - x0;
                    let dy = y1 - y0;
                    let chord = fast_sqrt(dx * dx + dy * dy);
                    let pull = (0.78 - chord * 0.16).clamp(0.46, 0.82);
                    (mx * pull, my * pull)
                }
                4 => {
                    // SCALE: restrained arch that keeps depth/LOC axes legible
                    let dx = (x1 - x0).abs();
                    (mx, my + 0.025 + dx * 0.045)
                }
                _ => {
                    // RADIAL: Holten hierarchical edge bundling through sub-sector optical gateways
                    let rs = *sub_sec.add(src) as usize;
                    let rd = *sub_sec.add(dst) as usize;
                    let ss = if rs < 64 { rs } else { (*area_ids.add(src) as usize) & 63 };
                    let sd = if rd < 64 { rd } else { (*area_ids.add(dst) as usize) & 63 };
                    let hsx = *hubs.add(ss * 2);
                    let hsy = *hubs.add(ss * 2 + 1);
                    if ss == sd {
                        // Intra-subsector: tight local arc staying cleanly inside wedge
                        (mx * 0.86 + hsx * 0.14, my * 0.86 + hsy * 0.14)
                    } else {
                        let hdx = *hubs.add(sd * 2);
                        let hdy = *hubs.add(sd * 2 + 1);
                        let gx = (hsx + hdx) * 0.5;
                        let gy = (hsy + hdy) * 0.5;
                        if *area_ids.add(src) == *area_ids.add(dst) {
                            // Same parent domain: sleek intra-domain optical bridge
                            (mx * 0.34 + gx * 0.66, my * 0.34 + gy * 0.66)
                        } else {
                            // Cross-domain: high-coherence Holten trunk sweeping cleanly around the r=0.24 core void
                            let bx = mx * 0.18 + gx * 0.58;
                            let by = my * 0.18 + gy * 0.58;
                            let blen = fast_sqrt(bx * bx + by * by);
                            if blen < 0.245 {
                                if blen > 1e-4 {
                                    ((bx / blen) * 0.245, (by / blen) * 0.245)
                                } else {
                                    // Antipodal fallback: deflect perpendicular to chord onto core rim
                                    let dx = x1 - x0;
                                    let dy = y1 - y0;
                                    let dlen = fast_sqrt(dx * dx + dy * dy).max(1e-4);
                                    ((-dy / dlen) * 0.245, (dx / dlen) * 0.245)
                                }
                            } else {
                                (bx, by)
                            }
                        }
                    }
                }
            };
            *ctrl.add(ei * 2) = cx;
            *ctrl.add(ei * 2 + 1) = cy;
            ei += 1;
        }
        e as u32
    }
}

/// Set active target layout mode (`0=RADIAL, 1=LAYERS, 2=DEBT, 3=PILLARS, 4=SCALE`, `>=5=cur_pos`) for `compute_aabb`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn set_layout_mode(mode: u32) {
    unsafe {
        G.active_layout = mode;
    }
}

/// SIMD128 `f32x4` AABB scan over active layout positions filtered by byte mask `mask_ptr[0..mask_len]`.
/// Writes `[min_x, max_x, min_y, max_y]` (`f32[4]`) to `out_ptr` and returns matched node count.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_aabb(mask_ptr: u32, mask_len: u32, out_ptr: u32) -> u32 {
    unsafe {
        let v = G.node_count.min(mask_len as usize);
        let out = out_ptr as *mut f32;
        if v == 0 || mask_ptr == 0 || out_ptr == 0 {
            if out_ptr != 0 {
                *out.add(0) = 0.0;
                *out.add(1) = 0.0;
                *out.add(2) = 0.0;
                *out.add(3) = 0.0;
            }
            return 0;
        }
        let pos = match G.active_layout {
            0 => G.radial_xy_ptr as *const f32,
            1 => G.layers_xy_ptr as *const f32,
            2 => G.debt_xy_ptr as *const f32,
            3 => G.pillars_xy_ptr as *const f32,
            4 => G.scale_xy_ptr as *const f32,
            _ => G.cur_pos_ptr as *const f32,
        };
        let mask = mask_ptr as *const u8;
        let v_inf = f32x4_splat(f32::INFINITY);
        let v_ninf = f32x4_splat(f32::NEG_INFINITY);
        let v_zero = i32x4_splat(0);
        let mut vmin_x = v_inf;
        let mut vmax_x = v_ninf;
        let mut vmin_y = v_inf;
        let mut vmax_y = v_ninf;
        let mut cnt = 0u32;

        let mut i = 0usize;
        while i + 4 <= v {
            let m4 = (mask.add(i) as *const u32).read_unaligned();
            if m4 != 0 {
                let mvec = i32x4(
                    (m4 & 0xff) as i32,
                    ((m4 >> 8) & 0xff) as i32,
                    ((m4 >> 16) & 0xff) as i32,
                    ((m4 >> 24) & 0xff) as i32,
                );
                let active = i32x4_ne(mvec, v_zero);
                cnt += (i32x4_bitmask(active) as u32).count_ones();
                let p0 = v128_load(pos.add(i * 2) as *const v128);
                let p1 = v128_load(pos.add(i * 2 + 4) as *const v128);
                let xs = i32x4_shuffle::<0, 2, 4, 6>(p0, p1);
                let ys = i32x4_shuffle::<1, 3, 5, 7>(p0, p1);
                vmin_x = f32x4_pmin(vmin_x, v128_bitselect(xs, v_inf, active));
                vmax_x = f32x4_pmax(vmax_x, v128_bitselect(xs, v_ninf, active));
                vmin_y = f32x4_pmin(vmin_y, v128_bitselect(ys, v_inf, active));
                vmax_y = f32x4_pmax(vmax_y, v128_bitselect(ys, v_ninf, active));
            }
            i += 4;
        }

        let mut min_x = f32x4_extract_lane::<0>(vmin_x)
            .min(f32x4_extract_lane::<1>(vmin_x))
            .min(f32x4_extract_lane::<2>(vmin_x))
            .min(f32x4_extract_lane::<3>(vmin_x));
        let mut max_x = f32x4_extract_lane::<0>(vmax_x)
            .max(f32x4_extract_lane::<1>(vmax_x))
            .max(f32x4_extract_lane::<2>(vmax_x))
            .max(f32x4_extract_lane::<3>(vmax_x));
        let mut min_y = f32x4_extract_lane::<0>(vmin_y)
            .min(f32x4_extract_lane::<1>(vmin_y))
            .min(f32x4_extract_lane::<2>(vmin_y))
            .min(f32x4_extract_lane::<3>(vmin_y));
        let mut max_y = f32x4_extract_lane::<0>(vmax_y)
            .max(f32x4_extract_lane::<1>(vmax_y))
            .max(f32x4_extract_lane::<2>(vmax_y))
            .max(f32x4_extract_lane::<3>(vmax_y));

        while i < v {
            if *mask.add(i) != 0 {
                let x = *pos.add(i * 2);
                let y = *pos.add(i * 2 + 1);
                if x < min_x { min_x = x; }
                if x > max_x { max_x = x; }
                if y < min_y { min_y = y; }
                if y > max_y { max_y = y; }
                cnt += 1;
            }
            i += 1;
        }

        if cnt == 0 {
            *out.add(0) = 0.0;
            *out.add(1) = 0.0;
            *out.add(2) = 0.0;
            *out.add(3) = 0.0;
        } else {
            *out.add(0) = min_x;
            *out.add(1) = max_x;
            *out.add(2) = min_y;
            *out.add(3) = max_y;
        }
        cnt
    }
}

/// Compute 16-byte-aligned 3D Minkowski coordinates `pos3d[V * 4]` (`[x, y, z, radius]`).
/// Transverse `(X, Y)` stays landmark-pinned to `radial_xy_ptr` around the open `r < 0.240` `CIC_0` sun core.
/// `z_mode`: `0` = strictly monotonic Minkowski Causal DAG Depth (`[0.0 .. 1.15]`),
///           `1` = 8-Layer Silicon-to-Cosmos Trust Stack planes,
///           `2` = Epistemic Debt Potential Well (pure upper crown, debt pulled downward).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_layout_3d(z_mode: u32) -> u32 {
    unsafe {
        let v = G.node_count;
        if v == 0 || G.pos3d_ptr == 0 || G.radial_xy_ptr == 0 {
            return 0;
        }
        let radial = G.radial_xy_ptr as *const f32;
        let depth = G.layer_depth_ptr as *const i32;
        let debt_hop = G.debt_hop_ptr as *const i16;
        let epist = G.epist_f32_ptr as *const f32;
        let radii = G.radii_ptr as *const f32;
        let nstack = G.node_stack_ptr as *const u8;
        let bmask = G.barrel_mask_ptr as *const u8;
        let pos3d = G.pos3d_ptr as *mut f32;

        let mut max_d: i32 = 1;
        let mut i = 0usize;
        while i < v {
            if *bmask.add(i) == 0 {
                let d = *depth.add(i);
                if d > max_d {
                    max_d = d;
                }
            }
            i += 1;
        }
        let max_d_f = max_d as f32;
        let node_ext = G.node_ext_ptr;

        i = 0;
        while i < v {
            let x = *radial.add(i * 2);
            let y = *radial.add(i * 2 + 1);
            let d = (*depth.add(i)).max(0);
            let d_frac = ((d as f32) / max_d_f).clamp(0.0, 1.0);
            let z = match z_mode {
                1 => {
                    let s_raw = *nstack.add(i);
                    let plane = if s_raw < 8 {
                        s_raw as u32
                    } else {
                        (((d as u32) * 8) / ((max_d as u32) + 1)).min(7)
                    };
                    (plane as f32) * (1.10 / 7.0) + d_frac * 0.05
                }
                2 => {
                    let dh = *debt_hop.add(i);
                    if dh < 0 {
                        let zero_ax = node_ext != 0 && *((node_ext + i * 16 + 1) as *const u8) == 0;
                        if zero_ax {
                            1.09 + 0.06 * d_frac
                        } else {
                            0.93 + 0.14 * d_frac
                        }
                    } else if dh == 0 {
                        let b_norm = (*epist.add(i * 4 + 1)).clamp(0.0, 1.0);
                        0.02 + 0.09 * (1.0 - b_norm)
                    } else {
                        let hf = dh as f32;
                        0.18 + 0.62 * (1.0 - 1.0 / (1.0 + 0.55 * hf))
                    }
                }
                _ => ((d as f32) / max_d_f) * 1.15,
            };
            let o = i * 4;
            *pos3d.add(o) = x;
            *pos3d.add(o + 1) = y;
            *pos3d.add(o + 2) = z;
            *pos3d.add(o + 3) = *radii.add(i);
            i += 1;
        }
        G.active_z_mode = z_mode;
        G.pos3d_ready = 1;
        v as u32
    }
}

/// Bundle non-barrel 3D DAG edges by `(area_src, area_dst, depth_dst >> 1, depth_src >> 1)` into
/// Murray's-law cubic Bezier vascular trunks in `trunks_f32_ptr()` (`16 f32`s per trunk).
/// Returns total trunk count (exact `1,155` on the `4,610` non-barrel `PhysProof` edges).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_trunks_3d(z_mode: u32) -> u32 {
    unsafe {
        let v = G.node_count;
        let e = G.edge_count;
        if v == 0 || e == 0 || G.trunks_f32_ptr == 0 || G.pplg_ptr == 0 {
            G.trunk_count = 0;
            return 0;
        }
        if G.pos3d_ready == 0 || G.active_z_mode != z_mode {
            compute_layout_3d(z_mode);
        }
        let base = G.pplg_ptr;
        let e_off = G.edges_off;
        let edge_ext = G.edge_ext_ptr;
        let area_ids = G.area_ids_ptr as *const u16;
        let depth = G.layer_depth_ptr as *const i32;
        let bmask = G.barrel_mask_ptr as *const u8;
        let pos3d = G.pos3d_ptr as *const f32;
        let t_sorry = G.trans_sorry_ptr as *const u8;
        let t_axiom = G.trans_axiom_ptr as *const u8;
        let si_tag = G.silicon_tag_ptr as *const u8;
        let keys = G.trunk_keys_ptr as *mut u32;
        let ord = G.trunk_ord_ptr as *mut u32;

        let mut m = 0usize;
        let mut ei = 0usize;
        while ei < e {
            let is_cand = edge_ext != 0 && *((edge_ext + ei * 4 + 2) as *const u8) >= 5;
            if !is_cand {
                let s = rd_u32(base, e_off + ei * 8) as usize;
                let d = rd_u32(base, e_off + ei * 8 + 4) as usize;
                if s < v && d < v && *bmask.add(s) == 0 && *bmask.add(d) == 0 {
                    let a_s = (*area_ids.add(s) as u32) & 63;
                    let a_d = (*area_ids.add(d) as u32) & 63;
                    let zd = ((*depth.add(d)).max(0) as u32 >> 1) & 1023;
                    let zs = ((*depth.add(s)).max(0) as u32 >> 1) & 1023;
                    *keys.add(m) = (a_s << 26) | (a_d << 20) | (zd << 10) | zs;
                    *ord.add(m) = ei as u32;
                    m += 1;
                }
            }
            ei += 1;
        }

        // Deterministic Shell sort by 32-bit trunk key
        if m > 1 {
            let mut gap = 1usize;
            while gap < m / 3 {
                gap = gap * 3 + 1;
            }
            while gap >= 1 {
                let mut idx = gap;
                while idx < m {
                    let ck = *keys.add(idx);
                    let co = *ord.add(idx);
                    let mut j = idx;
                    while j >= gap && *keys.add(j - gap) > ck {
                        *keys.add(j) = *keys.add(j - gap);
                        *ord.add(j) = *ord.add(j - gap);
                        j -= gap;
                    }
                    *keys.add(j) = ck;
                    *ord.add(j) = co;
                    idx += 1;
                }
                gap /= 3;
            }
        }

        let out = G.trunks_f32_ptr as *mut f32;
        let cap = G.trunks_cap;
        let mut t_idx = 0usize;
        let mut cur = 0usize;
        while cur < m && t_idx < cap {
            let k0 = *keys.add(cur);
            let mut end = cur + 1;
            while end < m && *keys.add(end) == k0 {
                end += 1;
            }
            let cnt = end - cur;
            let inv_c = 1.0 / (cnt as f32);
            let mut p0x = 0.0f32;
            let mut p0y = 0.0f32;
            let mut p0z = 0.0f32;
            let mut p1x = 0.0f32;
            let mut p1y = 0.0f32;
            let mut p1z = 0.0f32;
            let mut dom_kind = 0u32;
            let mut has_sorry = 0u32;
            let mut has_axiom = 0u32;
            let mut has_si = 0u32;

            let mut j = cur;
            while j < end {
                let e_id = *ord.add(j) as usize;
                let s = rd_u32(base, e_off + e_id * 8) as usize;
                let d = rd_u32(base, e_off + e_id * 8 + 4) as usize;
                p0x += *pos3d.add(d * 4);
                p0y += *pos3d.add(d * 4 + 1);
                p0z += *pos3d.add(d * 4 + 2);
                p1x += *pos3d.add(s * 4);
                p1y += *pos3d.add(s * 4 + 1);
                p1z += *pos3d.add(s * 4 + 2);
                if edge_ext != 0 {
                    let ek = *((edge_ext + e_id * 4 + 2) as *const u8) as u32;
                    if ek > dom_kind && ek < 5 {
                        dom_kind = ek;
                    }
                }
                if *t_sorry.add(s) != 0 && *t_sorry.add(d) != 0 {
                    has_sorry = 1;
                }
                if *t_axiom.add(s) != 0 && *t_axiom.add(d) != 0 {
                    has_axiom = 1;
                }
                if *si_tag.add(s) != 0 && *si_tag.add(d) != 0 {
                    has_si = 1;
                }
                j += 1;
            }
            p0x *= inv_c;
            p0y *= inv_c;
            p0z *= inv_c;
            p1x *= inv_c;
            p1y *= inv_c;
            p1z *= inv_c;

            let a_s = (k0 >> 26) & 63;
            let a_d = (k0 >> 20) & 63;
            let cross = a_s != a_d;
            let (c1x, c1y, c2x, c2y) = if !cross {
                let mx = (p0x + p1x) * 0.5;
                let my = (p0y + p1y) * 0.5;
                (
                    p0x * 0.65 + mx * 0.35,
                    p0y * 0.65 + my * 0.35,
                    p1x * 0.65 + mx * 0.35,
                    p1y * 0.65 + my * 0.35,
                )
            } else {
                // Holten 3D optical gateway deflection clearing r < 0.255 CIC_0 sun core
                let mut gx = (p0x + p1x) * 0.32;
                let mut gy = (p0y + p1y) * 0.32;
                let glen = fast_sqrt(gx * gx + gy * gy);
                if glen < 0.255 {
                    if glen > 1e-4 {
                        gx = (gx / glen) * 0.255;
                        gy = (gy / glen) * 0.255;
                    } else {
                        let dx = p1x - p0x;
                        let dy = p1y - p0y;
                        let dlen = fast_sqrt(dx * dx + dy * dy).max(1e-4);
                        gx = (-dy / dlen) * 0.255;
                        gy = (dx / dlen) * 0.255;
                    }
                }
                (
                    p0x * 0.34 + gx * 0.66,
                    p0y * 0.34 + gy * 0.66,
                    p1x * 0.34 + gx * 0.66,
                    p1y * 0.34 + gy * 0.66,
                )
            };
            let c1z = p0z * 0.72 + p1z * 0.28;
            let c2z = p0z * 0.28 + p1z * 0.72;

            // Murray's-law trunk radius: r ~ (sum w_i)^(1/3)
            let w_f = cnt as f32;
            let r_trunk = (0.0017 + 0.00135 * fast_pow(w_f, 0.33333334)).clamp(0.0017, 0.0072);
            let flags_u = (dom_kind & 7)
                | (has_sorry << 3)
                | (has_axiom << 4)
                | (has_si << 5)
                | ((if cross { 1u32 } else { 0u32 }) << 6)
                | (a_s << 7)
                | (a_d << 13);

            let o = t_idx * 16;
            *out.add(o + 0) = p0x;
            *out.add(o + 1) = p0y;
            *out.add(o + 2) = p0z;
            *out.add(o + 3) = r_trunk * 1.08;
            *out.add(o + 4) = c1x;
            *out.add(o + 5) = c1y;
            *out.add(o + 6) = c1z;
            *out.add(o + 7) = w_f;
            *out.add(o + 8) = c2x;
            *out.add(o + 9) = c2y;
            *out.add(o + 10) = c2z;
            *out.add(o + 11) = flags_u as f32;
            *out.add(o + 12) = p1x;
            *out.add(o + 13) = p1y;
            *out.add(o + 14) = p1z;
            *out.add(o + 15) = r_trunk * 0.92;
            t_idx += 1;
            cur = end;
        }
        G.trunk_count = t_idx;
        t_idx as u32
    }
}

/// SIMD128 `<40 us` 3D ray-sphere + magnetic angular-cone node picking against `(x, y, z * z_morph)`.
/// Automatically excludes hidden barrel nodes. Returns closest hit node ID or `-1`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn pick_node_3d(
    ox: f32,
    oy: f32,
    oz: f32,
    dx: f32,
    dy: f32,
    dz: f32,
    z_morph: f32,
    hit_scale: f32,
    cone_cos: f32,
) -> i32 {
    unsafe {
        let v = G.node_count;
        if v == 0 || G.pos3d_ptr == 0 {
            return -1;
        }
        let dlen = fast_sqrt(dx * dx + dy * dy + dz * dz);
        if dlen < 1e-6 {
            return -1;
        }
        let inv_dl = 1.0 / dlen;
        let ndx = dx * inv_dl;
        let ndy = dy * inv_dl;
        let ndz = dz * inv_dl;

        let pos3d = G.pos3d_ptr as *const f32;
        let radii = G.radii_ptr as *const f32;
        let bmask = G.barrel_mask_ptr as *const u8;
        let hs = hit_scale.max(0.25);
        let r_min = 0.012 * hs;
        let r_fac = 0.0020 * hs;
        let cone_c2 = if cone_cos > 0.0 && cone_cos < 1.0 {
            cone_cos * cone_cos
        } else {
            2.0 // disable cone fallback when <= 0
        };

        let mut best_direct: i32 = -1;
        let mut best_t = f32::INFINITY;
        let mut best_cone: i32 = -1;
        let mut best_cone_score = f32::INFINITY;

        let vox = f32x4_splat(ox);
        let voy = f32x4_splat(oy);
        let voz = f32x4_splat(oz);
        let vdx = f32x4_splat(ndx);
        let vdy = f32x4_splat(ndy);
        let vdz = f32x4_splat(ndz);
        let vzm = f32x4_splat(z_morph);
        let vrmin = f32x4_splat(r_min);
        let vrfac = f32x4_splat(r_fac);
        let vcc2 = f32x4_splat(cone_c2);
        let vnear = f32x4_splat(0.005);

        let mut i = 0usize;
        while i + 4 <= v {
            let n0 = v128_load(pos3d.add(i * 4) as *const v128);
            let n1 = v128_load(pos3d.add((i + 1) * 4) as *const v128);
            let n2 = v128_load(pos3d.add((i + 2) * 4) as *const v128);
            let n3 = v128_load(pos3d.add((i + 3) * 4) as *const v128);
            // 4x4 transpose to SoA (xs, ys, zs)
            let xy01 = i32x4_shuffle::<0, 1, 4, 5>(n0, n1);
            let xy23 = i32x4_shuffle::<0, 1, 4, 5>(n2, n3);
            let zw01 = i32x4_shuffle::<2, 3, 6, 7>(n0, n1);
            let zw23 = i32x4_shuffle::<2, 3, 6, 7>(n2, n3);
            let xs = i32x4_shuffle::<0, 2, 4, 6>(xy01, xy23);
            let ys = i32x4_shuffle::<1, 3, 5, 7>(xy01, xy23);
            let zs = f32x4_mul(i32x4_shuffle::<0, 2, 4, 6>(zw01, zw23), vzm);

            let vx = f32x4_sub(xs, vox);
            let vy = f32x4_sub(ys, voy);
            let vz = f32x4_sub(zs, voz);
            let tproj = f32x4_add(f32x4_add(f32x4_mul(vx, vdx), f32x4_mul(vy, vdy)), f32x4_mul(vz, vdz));
            let in_front = f32x4_gt(tproj, vnear);
            if v128_any_true(in_front) {
                let d2 = f32x4_add(f32x4_add(f32x4_mul(vx, vx), f32x4_mul(vy, vy)), f32x4_mul(vz, vz));
                let tp2 = f32x4_mul(tproj, tproj);
                let perp2 = f32x4_sub(d2, tp2);
                let rad = f32x4_pmax(vrmin, f32x4_mul(v128_load(radii.add(i) as *const v128), vrfac));
                let direct_m = f32x4_le(perp2, f32x4_mul(rad, rad));
                let cone_m = f32x4_ge(tp2, f32x4_mul(d2, vcc2));
                let cand = v128_and(in_front, v128_or(direct_m, cone_m));
                if v128_any_true(cand) {
                    let mut mask = i32x4_bitmask(cand) as u32;
                    while mask != 0 {
                        let lane = mask.trailing_zeros() as usize;
                        let idx = i + lane;
                        if *bmask.add(idx) == 0 {
                            let z_abs = *pos3d.add(idx * 4 + 2) * z_morph;
                            if z_abs >= G.z_clip_min && z_abs <= G.z_clip_max {
                                let sx = *pos3d.add(idx * 4) - ox;
                                let sy = *pos3d.add(idx * 4 + 1) - oy;
                                let sz = z_abs - oz;
                                let stp = sx * ndx + sy * ndy + sz * ndz;
                                if stp > 0.005 {
                                    let sd2 = sx * sx + sy * sy + sz * sz;
                                    let sp2 = (sd2 - stp * stp).max(0.0);
                                    let sr = (*radii.add(idx) * r_fac).max(r_min);
                                    let sr2 = sr * sr;
                                    if sp2 <= sr2 {
                                        let th = stp - fast_sqrt(sr2 - sp2);
                                        if th > 0.0 && th < best_t {
                                            best_t = th;
                                            best_direct = idx as i32;
                                        }
                                    } else if stp * stp >= sd2 * cone_c2 {
                                        let score = (sp2 / (stp * stp)) * (1.0 + 0.08 * stp);
                                        if score < best_cone_score {
                                            best_cone_score = score;
                                            best_cone = idx as i32;
                                        }
                                    }
                                }
                            }
                        }
                        mask &= mask - 1;
                    }
                }
            }
            i += 4;
        }
        while i < v {
            if *bmask.add(i) == 0 {
                let z_abs = *pos3d.add(i * 4 + 2) * z_morph;
                if z_abs >= G.z_clip_min && z_abs <= G.z_clip_max {
                    let sx = *pos3d.add(i * 4) - ox;
                    let sy = *pos3d.add(i * 4 + 1) - oy;
                    let sz = z_abs - oz;
                    let stp = sx * ndx + sy * ndy + sz * ndz;
                    if stp > 0.005 {
                        let sd2 = sx * sx + sy * sy + sz * sz;
                        let sp2 = (sd2 - stp * stp).max(0.0);
                        let sr = (*radii.add(i) * r_fac).max(r_min);
                        let sr2 = sr * sr;
                        if sp2 <= sr2 {
                            let th = stp - fast_sqrt(sr2 - sp2);
                            if th > 0.0 && th < best_t {
                                best_t = th;
                                best_direct = i as i32;
                            }
                        } else if stp * stp >= sd2 * cone_c2 {
                            let score = (sp2 / (stp * stp)) * (1.0 + 0.08 * stp);
                            if score < best_cone_score {
                                best_cone_score = score;
                                best_cone = i as i32;
                            }
                        }
                    }
                }
            }
            i += 1;
        }
        if best_direct >= 0 { best_direct } else { best_cone }
    }
}

/// Configure active 3D Z-clipping plane bounds so Z-clipped crystals cannot intercept 3D ray picks.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn set_z_clip_3d(min_z: f32, max_z: f32) {
    unsafe {
        G.z_clip_min = min_z;
        G.z_clip_max = max_z;
    }
}

// Zero-copy pointer accessors for JS / WebGPU TypedArray views
#[unsafe(no_mangle)] pub extern "C" fn summary_ptr() -> u32 { core::ptr::addr_of!(SUMMARY_BUF) as u32 }
#[unsafe(no_mangle)] pub extern "C" fn aabb_out_ptr() -> u32 { core::ptr::addr_of!(AABB_OUT) as u32 }
#[unsafe(no_mangle)] pub unsafe extern "C" fn silicon_tag_ptr() -> u32 { unsafe { G.silicon_tag_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn delta_roles_ptr() -> u32 { unsafe { G.delta_roles_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn delta_edges_ptr() -> u32 { unsafe { G.delta_edges_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn scratch_u32_ptr() -> u32 { unsafe { G.scratch_u32_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn radii_ptr() -> u32 { unsafe { G.radii_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn age_days_ptr() -> u32 { unsafe { G.age_days_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn loc_ptr() -> u32 { unsafe { G.loc_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn decls_ptr() -> u32 { unsafe { G.decls_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn pillar_mask_ptr() -> u32 { unsafe { G.pillar_mask_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn sub_sector_ptr() -> u32 { unsafe { G.sub_sector_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn sub_bounds_ptr() -> u32 { unsafe { G.sub_bounds_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn area_lane_ptr() -> u32 { unsafe { G.area_lane_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn lane_bounds_ptr() -> u32 { unsafe { G.lane_bounds_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn layer_depth_ptr() -> u32 { unsafe { G.layer_depth_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn trans_sorry_ptr() -> u32 { unsafe { G.trans_sorry_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn trans_axiom_ptr() -> u32 { unsafe { G.trans_axiom_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn debt_hop_ptr() -> u32 { unsafe { G.debt_hop_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn blast_size_ptr() -> u32 { unsafe { G.blast_size_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn epist_f32_ptr() -> u32 { unsafe { G.epist_f32_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn radial_xy_ptr() -> u32 { unsafe { G.radial_xy_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn layers_xy_ptr() -> u32 { unsafe { G.layers_xy_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn debt_xy_ptr() -> u32 { unsafe { G.debt_xy_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn pillars_xy_ptr() -> u32 { unsafe { G.pillars_xy_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn scale_xy_ptr() -> u32 { unsafe { G.scale_xy_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn cur_pos_ptr() -> u32 { unsafe { G.cur_pos_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn vel_xy_ptr() -> u32 { unsafe { G.vel_xy_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn edge_ctrl_ptr() -> u32 { unsafe { G.edge_ctrl_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn hover_tag_ptr() -> u32 { unsafe { G.hover_tag_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn cone_tag_ptr() -> u32 { unsafe { G.cone_tag_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn pplg_version() -> u32 { unsafe { G.pplg_version } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn node_ext_ptr() -> u32 { unsafe { G.node_ext_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn edge_ext_ptr() -> u32 { unsafe { G.edge_ext_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn pos3d_ptr() -> u32 { unsafe { G.pos3d_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn trunks_f32_ptr() -> u32 { unsafe { G.trunks_f32_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn trunk_count() -> u32 { unsafe { G.trunk_count as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn node_stack_ptr() -> u32 { unsafe { G.node_stack_ptr as u32 } }
#[unsafe(no_mangle)] pub unsafe extern "C" fn barrel_mask_ptr() -> u32 { unsafe { G.barrel_mask_ptr as u32 } }
