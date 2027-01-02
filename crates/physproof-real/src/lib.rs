//! Bare-metal `#![no_std]` arithmetic for `#lab/real` ("Real spacetime or fake?"):
//! exact transitive closure, connected components, height, small intervals, and all 16 induced
//! 4-event poset pattern counts on up to 64-element causal orders via 64-bit bitmasks;
//! 16-point Gauss-Legendre quadrature for exact 2D four-event flatness tests (`fourEventStat`
//! and `orderOnlyFourEventStat`) on conformal rectangles `Omega(u, v) = 1 + c u v` and the
//! reparametrized flat control `(1 + u)(1 + v)`; Wilson 95% bounds; and deterministic side flips.
//! Ordinary IEEE-754 f64 / integer code; no Lean proof covers this Wasm crate.
#![no_std]
#![allow(static_mut_refs)]

use core::arch::wasm32::*;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const MAX_N: usize = 64;
const MAX_EDGES: usize = 2048;
const MAX_HIST: usize = 32;
const GL_N: usize = 16;

/* ---------------------------------------------------------------- helpers */

#[inline]
fn f64_sqrt(x: f64) -> f64 {
    if x <= 0.0 {
        0.0
    } else {
        f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x)))
    }
}

#[inline]
const fn comb2(n: u64) -> u64 {
    if n < 2 { 0 } else { n * (n - 1) / 2 }
}

#[inline]
const fn comb3(n: u64) -> u64 {
    if n < 3 { 0 } else { n * (n - 1) * (n - 2) / 6 }
}

#[inline]
const fn comb4(n: u64) -> u64 {
    if n < 4 { 0 } else { n * (n - 1) * (n - 2) * (n - 3) / 24 }
}

/* ---------------------------------------------------------------- 64-event poset analyzer */

/// Exact unit-upper-triangular 16x16 observation matrix mapping induced 4-poset counts
/// `c[0..15]` to raw integer observables `T[0..15]`.
const P4_OBS: [[i64; 16]; 16] = [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [0, 1, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6],
    [0, 0, 1, 0, 0, 0, 3, 1, 0, 2, 0, 2, 2, 0, 1, 0],
    [0, 0, 0, 1, 0, 0, 0, 1, 3, 0, 2, 2, 0, 2, 1, 0],
    [0, 0, 0, 0, 1, 0, 0, 1, 0, 1, 1, 2, 2, 2, 2, 3],
    [0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 2, 2, 2, 4],
    [0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1],
    [0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 4, 4, 4, 2, 5],
    [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 2, 0, 2, 3],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 2, 2, 3],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 1],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
];

struct OrderState {
    edges: [u16; MAX_EDGES * 2],
    hist_a: [f64; MAX_HIST],
    hist_b: [f64; MAX_HIST],
    n: u32,
    comp_pairs: u32,
    f2: f64,
    height: u32,
    c3: u32,
    n_components: u32,
    largest_comp: u32,
    second_comp: u32,
    intervals: [u32; 4], // N_0, N_1, N_2, N_3
    p4_counts: [u32; 16],
    in_deg: [u32; MAX_N],
    out_deg: [u32; MAX_N],
}

static mut ORDER: OrderState = OrderState {
    edges: [0; MAX_EDGES * 2],
    hist_a: [0.0; MAX_HIST],
    hist_b: [0.0; MAX_HIST],
    n: 0,
    comp_pairs: 0,
    f2: 0.0,
    height: 0,
    c3: 0,
    n_components: 0,
    largest_comp: 0,
    second_comp: 0,
    intervals: [0; 4],
    p4_counts: [0; 16],
    in_deg: [0; MAX_N],
    out_deg: [0; MAX_N],
};

#[unsafe(no_mangle)]
pub extern "C" fn edge_buf_ptr() -> *mut u16 {
    unsafe { ORDER.edges.as_mut_ptr() }
}

#[unsafe(no_mangle)]
pub extern "C" fn hist_a_ptr() -> *mut f64 {
    unsafe { ORDER.hist_a.as_mut_ptr() }
}

#[unsafe(no_mangle)]
pub extern "C" fn hist_b_ptr() -> *mut f64 {
    unsafe { ORDER.hist_b.as_mut_ptr() }
}

/// Reconstructs transitive closure, degrees, height, components, small intervals `N_0..N_3`,
/// 3-chains `C_3`, and all 16 exact induced 4-event poset counts from directed cover edges
/// stored as flat `(u, v)` pairs in `edge_buf_ptr()`.
#[unsafe(no_mangle)]
pub extern "C" fn analyze_order64(n_raw: u32, n_edges_raw: u32) {
    let n = (n_raw as usize).min(MAX_N);
    let m_edges = (n_edges_raw as usize).min(MAX_EDGES);
    let st = unsafe { &mut ORDER };
    st.n = n as u32;
    st.comp_pairs = 0;
    st.f2 = 0.0;
    st.height = 0;
    st.c3 = 0;
    st.n_components = 0;
    st.largest_comp = 0;
    st.second_comp = 0;
    st.intervals = [0; 4];
    st.p4_counts = [0; 16];
    st.in_deg = [0; MAX_N];
    st.out_deg = [0; MAX_N];
    if n == 0 {
        return;
    }

    let mut reach = [0u64; MAX_N];
    for e in 0..m_edges {
        let u = st.edges[2 * e] as usize;
        let v = st.edges[2 * e + 1] as usize;
        if u < n && v < n && u != v {
            reach[u] |= 1u64 << v;
        }
    }

    // Floyd-Warshall transitive closure in O(n^2) bitmask ops
    for k in 0..n {
        let rk = reach[k];
        if rk == 0 {
            continue;
        }
        let bit_k = 1u64 << k;
        for i in 0..n {
            if (reach[i] & bit_k) != 0 {
                reach[i] |= rk;
            }
        }
    }
    // Enforce strict irreflexivity
    for i in 0..n {
        reach[i] &= !(1u64 << i);
    }

    // Build past bitmasks and degrees
    let mut past = [0u64; MAX_N];
    let mut din = [0u64; MAX_N];
    let mut dout = [0u64; MAX_N];
    let mut total_pairs: u64 = 0;
    for u in 0..n {
        let ru = reach[u];
        let od = ru.count_ones() as u64;
        dout[u] = od;
        st.out_deg[u] = od as u32;
        total_pairs += od;
        let mut mask = ru;
        while mask != 0 {
            let v = mask.trailing_zeros() as usize;
            past[v] |= 1u64 << u;
            mask &= mask - 1;
        }
    }
    for v in 0..n {
        let id = past[v].count_ones() as u64;
        din[v] = id;
        st.in_deg[v] = id as u32;
    }
    st.comp_pairs = total_pairs as u32;
    let max_pairs = comb2(n as u64);
    st.f2 = if max_pairs > 0 {
        (total_pairs as f64) / (max_pairs as f64)
    } else {
        0.0
    };

    // Longest chain height via relaxation along DAG order (sorted by out_deg ascending)
    let mut order_idx = [0usize; MAX_N];
    for i in 0..n {
        order_idx[i] = i;
    }
    for i in 1..n {
        let key = order_idx[i];
        let key_od = dout[key];
        let mut j = i;
        while j > 0 && dout[order_idx[j - 1]] > key_od {
            order_idx[j] = order_idx[j - 1];
            j -= 1;
        }
        order_idx[j] = key;
    }
    let mut dp = [1u32; MAX_N];
    let mut max_h = 1u32;
    for idx in 0..n {
        let u = order_idx[idx];
        let mut mask = reach[u];
        let mut best = 1u32;
        while mask != 0 {
            let v = mask.trailing_zeros() as usize;
            if dp[v] + 1 > best {
                best = dp[v] + 1;
            }
            mask &= mask - 1;
        }
        dp[u] = best;
        if best > max_h {
            max_h = best;
        }
    }
    st.height = max_h;

    // Undirected connected components via bitmask BFS
    let mut und = [0u64; MAX_N];
    for i in 0..n {
        und[i] = reach[i] | past[i];
    }
    let mut seen = 0u64;
    let mut n_comp = 0u32;
    let mut top1 = 0u32;
    let mut top2 = 0u32;
    for start in 0..n {
        let bit = 1u64 << start;
        if (seen & bit) != 0 {
            continue;
        }
        n_comp += 1;
        let mut frontier = bit;
        let mut comp_mask = bit;
        seen |= bit;
        while frontier != 0 {
            let cur = frontier.trailing_zeros() as usize;
            frontier &= frontier - 1;
            let nb = und[cur] & !seen;
            seen |= nb;
            comp_mask |= nb;
            frontier |= nb;
        }
        let sz = comp_mask.count_ones();
        if sz >= top1 {
            top2 = top1;
            top1 = sz;
        } else if sz > top2 {
            top2 = sz;
        }
    }
    st.n_components = n_comp;
    st.largest_comp = top1;
    st.second_comp = top2;

    // Exact 16 observables T[0..15] + small Alexandrov intervals N_0..N_3
    let mut sum_comb2_din: u64 = 0;
    let mut sum_comb2_dout: u64 = 0;
    let mut sum_comb3_din: u64 = 0;
    let mut sum_comb3_dout: u64 = 0;
    let mut c3: u64 = 0;
    let mut t12: u64 = 0;
    let mut t13: u64 = 0;
    for v in 0..n {
        let id = din[v];
        let od = dout[v];
        let c2i = comb2(id);
        let c2o = comb2(od);
        sum_comb2_din += c2i;
        sum_comb2_dout += c2o;
        sum_comb3_din += comb3(id);
        sum_comb3_dout += comb3(od);
        c3 += id * od;
        t12 += od * c2i;
        t13 += id * c2o;
    }
    st.c3 = c3 as u32;

    let mut t7_raw: i64 = 0;
    let mut t9: i64 = 0;
    let mut t10: i64 = 0;
    let mut t11: u64 = 0;
    let mut t14: u64 = 0;
    let mut t15: u64 = 0;

    for u in 0..n {
        let ru = reach[u];
        let od_u = dout[u];
        let id_u = din[u];

        // e_out[u] = sum_{w in reach[u]} dout[w]
        let mut e_out_u: u64 = 0;
        let mut mask = ru;
        while mask != 0 {
            let v = mask.trailing_zeros() as usize;
            let id_v = din[v];
            let od_v = dout[v];
            e_out_u += od_v;
            t7_raw += ((od_u as i64) - 1) * ((id_v as i64) - 1);
            t15 += id_u * od_v;

            // Exact interval |I(u, v)| = popcnt(reach[u] & past[v])
            let between = (ru & past[v]).count_ones() as u64;
            if between < 4 {
                st.intervals[between as usize] += 1;
            }
            t14 += comb2(between);
            mask &= mask - 1;
        }
        if od_u >= 2 {
            t10 += (e_out_u as i64) * ((od_u as i64) - 2);
        }

        // e_in[u] = sum_{p in past[u]} din[p]
        let mut e_in_u: u64 = 0;
        let mut pmask = past[u];
        while pmask != 0 {
            let p = pmask.trailing_zeros() as usize;
            e_in_u += din[p];
            pmask &= pmask - 1;
        }
        if id_u >= 2 {
            t9 += (e_in_u as i64) * ((id_u as i64) - 2);
        }

        // T[11] = sum_{a < b} comb(popcnt(reach[a] & reach[b]), 2)
        for b in (u + 1)..n {
            let common = (ru & reach[b]).count_ones() as u64;
            t11 += comb2(common);
        }
    }

    if n < 4 {
        return;
    }
    let n_u64 = n as u64;
    let lam3 = sum_comb2_din - c3;
    let vee3 = sum_comb2_dout - c3;
    let mut obs = [0i64; 16];
    obs[0] = comb4(n_u64) as i64;
    obs[1] = (total_pairs * comb2(n_u64 - 2)) as i64;
    obs[2] = (lam3 * (n_u64 - 3)) as i64;
    obs[3] = (vee3 * (n_u64 - 3)) as i64;
    obs[4] = (comb2(total_pairs) as i64)
        - (sum_comb2_dout as i64)
        - (sum_comb2_din as i64)
        - (c3 as i64);
    obs[5] = (c3 * (n_u64 - 3)) as i64;
    obs[6] = sum_comb3_din as i64;
    obs[7] = t7_raw - (c3 as i64);
    obs[8] = sum_comb3_dout as i64;
    obs[9] = t9;
    obs[10] = t10;
    obs[11] = t11 as i64;
    obs[12] = t12 as i64;
    obs[13] = t13 as i64;
    obs[14] = t14 as i64;
    obs[15] = t15 as i64;

    // Exact back-substitution on unit-upper-triangular P4_OBS
    let mut counts = [0i64; 16];
    let mut i = 16usize;
    while i > 0 {
        i -= 1;
        let mut acc = obs[i];
        let mut j = i + 1;
        while j < 16 {
            let coeff = P4_OBS[i][j];
            if coeff != 0 {
                acc -= coeff * counts[j];
            }
            j += 1;
        }
        counts[i] = acc;
        st.p4_counts[i] = if acc > 0 { acc as u32 } else { 0 };
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn order_comp_pairs() -> u32 {
    unsafe { ORDER.comp_pairs }
}
#[unsafe(no_mangle)]
pub extern "C" fn order_f2() -> f64 {
    unsafe { ORDER.f2 }
}
#[unsafe(no_mangle)]
pub extern "C" fn order_height() -> u32 {
    unsafe { ORDER.height }
}
#[unsafe(no_mangle)]
pub extern "C" fn order_c3() -> u32 {
    unsafe { ORDER.c3 }
}
#[unsafe(no_mangle)]
pub extern "C" fn order_n_components() -> u32 {
    unsafe { ORDER.n_components }
}
#[unsafe(no_mangle)]
pub extern "C" fn order_largest_comp() -> u32 {
    unsafe { ORDER.largest_comp }
}
#[unsafe(no_mangle)]
pub extern "C" fn order_second_comp() -> u32 {
    unsafe { ORDER.second_comp }
}
#[unsafe(no_mangle)]
pub extern "C" fn order_interval(k: u32) -> u32 {
    let idx = (k as usize).min(3);
    unsafe { ORDER.intervals[idx] }
}
#[unsafe(no_mangle)]
pub extern "C" fn order_p4_count(idx: u32) -> u32 {
    let k = (idx as usize).min(15);
    unsafe { ORDER.p4_counts[k] }
}
#[unsafe(no_mangle)]
pub extern "C" fn order_in_deg(i: u32) -> u32 {
    let k = (i as usize).min(MAX_N - 1);
    unsafe { ORDER.in_deg[k] }
}
#[unsafe(no_mangle)]
pub extern "C" fn order_out_deg(i: u32) -> u32 {
    let k = (i as usize).min(MAX_N - 1);
    unsafe { ORDER.out_deg[k] }
}
#[unsafe(no_mangle)]
pub extern "C" fn pattern_l1_distance(n_raw: u32) -> f64 {
    let n = (n_raw as usize).min(MAX_HIST);
    let st = unsafe { &ORDER };
    let mut acc = 0.0;
    for i in 0..n {
        let d = st.hist_a[i] - st.hist_b[i];
        acc += if d < 0.0 { -d } else { d };
    }
    acc
}

/* ---------------------------------------------------------------- 2D four-event diamond quadrature */

// Positive half of 16-point Gauss-Legendre nodes and weights on [-1, 1]
const GL8_X: [f64; 8] = [
    0.09501250983763744,
    0.28160355077925891,
    0.45801677765722739,
    0.61787624440264375,
    0.75540440835500303,
    0.86563120238783174,
    0.94457502307323258,
    0.98940093499164993,
];
const GL8_W: [f64; 8] = [
    0.18945061045506850,
    0.18260341504492359,
    0.16915651939500254,
    0.14959598881657673,
    0.12462897125553387,
    0.09515851168249278,
    0.06225352393864789,
    0.02715245941175409,
];

// 4-point Gauss-Legendre nodes and weights on [0, 1] (exact for polynomials up to degree 7)
const GL4_T: [f64; 4] = [
    0.06943184420297371,
    0.33000947820757187,
    0.66999052179242813,
    0.93056815579702629,
];
const GL4_W: [f64; 4] = [
    0.17392742256872693,
    0.32607257743127307,
    0.32607257743127307,
    0.17392742256872693,
];

struct DiamondState {
    four_event_stat: f64,
    order_only_stat: f64,
    two_valued_stat: f64,
    kendall_tau: f64,
    six_pattern_excess: f64,
}

static mut DIAMOND: DiamondState = DiamondState {
    four_event_stat: 0.0,
    order_only_stat: 0.0,
    two_valued_stat: 0.0,
    kendall_tau: 0.0,
    six_pattern_excess: 0.0,
};

#[inline]
fn clamp_c(c: f64) -> f64 {
    if !c.is_finite() || c <= 0.0 {
        0.0
    } else if c > 10.0 {
        10.0
    } else {
        c
    }
}

#[inline]
fn omega_and_partials(u: f64, v: f64, c: f64, mode: u32) -> (f64, f64, f64, f64) {
    if mode == 1 {
        ((1.0 + u) * (1.0 + v), 1.0 + v, 1.0 + u, 1.0)
    } else {
        (1.0 + c * u * v, c * v, c * u, c)
    }
}

/// Normalized conformal volume density `Omega(u, v) / Z` on `[0, 1]^2`.
/// `mode == 0`: `Omega(u, v) = 1 + c * u * v` (`Z = 1 + c/4`).
/// `mode == 1`: reparametrized flat control `Omega(u, v) = (1 + u) * (1 + v)` (`Z = 9/4`).
#[unsafe(no_mangle)]
pub extern "C" fn diamond_density(u: f64, v: f64, c_raw: f64, mode: u32) -> f64 {
    let c = clamp_c(c_raw);
    let (om, _, _, _) = omega_and_partials(u, v, c, mode);
    let z = if mode == 1 { 2.25 } else { 1.0 + 0.25 * c };
    om / z
}

/// Inverse marginal CDF `u(x) = F_X^{-1}(x)` on `[0, 1]` (no early-return branch for `c == 0`).
#[unsafe(no_mangle)]
pub extern "C" fn diamond_inv_marginal(x: f64, c_raw: f64, mode: u32) -> f64 {
    let xc = if x <= 0.0 {
        0.0
    } else if x >= 1.0 {
        1.0
    } else {
        x
    };
    if mode == 1 {
        // F_X(u) = (u + u^2/2) / (3/2) => u^2 + 2u - 3x = 0 => u = 3x / (1 + sqrt(1 + 3x))
        (3.0 * xc) / (1.0 + f64_sqrt(1.0 + 3.0 * xc))
    } else {
        let c = clamp_c(c_raw);
        let z = 1.0 + 0.25 * c;
        (2.0 * z * xc) / (1.0 + f64_sqrt(1.0 + c * z * xc))
    }
}

/// Exact 2D conformal Gauss curvature `K(u, v) = -(2 / Omega) * d_u d_v ln(Omega)`
/// computed directly from `Omega` and its partial derivatives with zero shortcut branches.
#[unsafe(no_mangle)]
pub extern "C" fn diamond_gauss_curvature(u: f64, v: f64, c_raw: f64, mode: u32) -> f64 {
    let c = clamp_c(c_raw);
    let (om, om_u, om_v, om_uv) = omega_and_partials(u, v, c, mode);
    let d_uv_ln = (om * om_uv - om_u * om_v) / (om * om);
    -(2.0 / om) * d_uv_ln
}

/// Evaluates `fourEventStat`, `orderOnlyFourEventStat`, `orderOnlyTwoValuedStat`,
/// `kendallTau`, and `sixPatternStat - 11/24` via 16x16 Gauss-Legendre quadrature for EVERY
/// `(c_raw, mode)` — including flat (`c = 0`) and reparametrized flat (`mode = 1`) — with zero
/// shortcut branches. `perturb_eps != 0` shifts the rank-to-coordinate marginal as a negative test.
#[unsafe(no_mangle)]
pub extern "C" fn eval_diamond_2d_perturbed(c_raw: f64, mode: u32, perturb_eps: f64) {
    let st = unsafe { &mut DIAMOND };
    let c = clamp_c(c_raw);
    let eps = if perturb_eps.is_finite() { perturb_eps } else { 0.0 };

    let mut t = [0.0f64; GL_N];
    let mut w = [0.0f64; GL_N];
    for k in 0..8 {
        let xk = GL8_X[k];
        let wk = 0.5 * GL8_W[k];
        t[7 - k] = 0.5 * (1.0 - xk);
        w[7 - k] = wk;
        t[8 + k] = 0.5 * (1.0 + xk);
        w[8 + k] = wk;
    }

    // Total volume Z = int_0^1 int_0^1 Omega(r, s) dr ds via 16x16 Gauss-Legendre quadrature
    let mut z = 0.0;
    for a in 0..GL_N {
        let wa = w[a];
        let ra = t[a];
        for b in 0..GL_N {
            let (om, _, _, _) = omega_and_partials(ra, t[b], c, mode);
            z += wa * w[b] * om;
        }
    }

    // Map uniform rank quantiles t[i] through inverse marginal CDF (optionally perturbed for control tests)
    let mut u = [0.0f64; GL_N];
    for i in 0..GL_N {
        let ti = t[i];
        let q = ti + eps * ti * (1.0 - ti);
        u[i] = diamond_inv_marginal(q, c, mode);
    }

    // Marginal densities p_X(u_i) and p_Y(u_j) computed live via 16-point Gauss-Legendre quadrature
    let mut px = [0.0f64; GL_N];
    let mut py = [0.0f64; GL_N];
    for i in 0..GL_N {
        let ui = u[i];
        let mut sx = 0.0;
        let mut sy = 0.0;
        for b in 0..GL_N {
            let (om_x, _, _, _) = omega_and_partials(ui, t[b], c, mode);
            let (om_y, _, _, _) = omega_and_partials(t[b], ui, c, mode);
            sx += w[b] * om_x;
            sy += w[b] * om_y;
        }
        px[i] = sx / z;
        py[i] = sy / z;
    }

    let mut d_mat = [[0.0f64; GL_N]; GL_N];
    let mut cd = [[0.0f64; GL_N]; GL_N];
    let mut int_d2_vol = 0.0;
    let mut int_d2_mu = 0.0;
    let mut int_c_mu = 0.0;

    for i in 0..GL_N {
        let ui = u[i];
        let xi = t[i];
        let wi = w[i];
        let pxi = px[i];
        for j in 0..GL_N {
            let vj = u[j];
            let yj = t[j];
            let wij = wi * w[j];

            // Live 2D Gauss-Legendre integral of Omega on [0, u_i] x [0, v_j]
            let mut raw_cdf = 0.0;
            for a in 0..4 {
                let r = ui * GL4_T[a];
                let wa = GL4_W[a];
                for b in 0..4 {
                    let s = vj * GL4_T[b];
                    let (om_rs, _, _, _) = omega_and_partials(r, s, c, mode);
                    raw_cdf += wa * GL4_W[b] * om_rs;
                }
            }
            let cop_c = (ui * vj * raw_cdf) / z;
            let diff = cop_c - xi * yj;
            let (om_uv, _, _, _) = omega_and_partials(ui, vj, c, mode);
            let dens = (om_uv / z) / (pxi * py[j]);

            d_mat[i][j] = diff;
            cd[i][j] = dens;
            let d2 = diff * diff;
            int_d2_vol += wij * d2;
            int_d2_mu += wij * dens * d2;
            int_c_mu += wij * dens * cop_c;
        }
    }

    st.four_event_stat = int_d2_mu + 2.0 * int_d2_vol;
    st.kendall_tau = 4.0 * int_c_mu - 1.0;

    // Centered copula discrepancy Phi(x, y)
    let mut row_m = [0.0f64; GL_N];
    let mut col_m = [0.0f64; GL_N];
    let mut grand_m = 0.0;
    for i in 0..GL_N {
        let mut rs = 0.0;
        for j in 0..GL_N {
            rs += w[j] * d_mat[i][j];
            col_m[j] += w[i] * d_mat[i][j];
        }
        row_m[i] = rs;
        grand_m += w[i] * rs;
    }

    let mut phi = [[0.0f64; GL_N]; GL_N];
    let mut t1 = 0.0;
    let mut t2 = 0.0;
    let mut t3_m = 0.0;
    for i in 0..GL_N {
        let wi = w[i];
        for j in 0..GL_N {
            let p = d_mat[i][j] - row_m[i] - col_m[j] + grand_m;
            phi[i][j] = p;
            let wij = wi * w[j];
            let p2 = p * p;
            let cij = cd[i][j];
            t1 += wij * p2;
            t2 += wij * cij * p2;
            t3_m += wij * cij * p;
        }
    }

    // 4th term = 2*t1 + 2 * sum_{i,k} w_i w_k A[i,k] A[k,i], A[i,k] = sum_j w_j cd[i,j] phi[k,j]
    let mut a_mat = [[0.0f64; GL_N]; GL_N];
    for i in 0..GL_N {
        for k in 0..GL_N {
            let mut acc = 0.0;
            for j in 0..GL_N {
                acc += w[j] * cd[i][j] * phi[k][j];
            }
            a_mat[i][k] = acc;
        }
    }
    let mut cross = 0.0;
    for i in 0..GL_N {
        let wi = w[i];
        for k in 0..GL_N {
            cross += wi * w[k] * a_mat[i][k] * a_mat[k][i];
        }
    }
    let t4 = 2.0 * t1 + 2.0 * cross;
    let oo = 96.0 * t1 + 64.0 * t2 + 32.0 * (t3_m * t3_m) + 16.0 * t4;

    st.order_only_stat = oo;
    st.two_valued_stat = oo / 16.0;
    st.six_pattern_excess = (3.0 / 16.0) * oo + (3.0 / 8.0) * (st.kendall_tau * st.kendall_tau);
}

#[unsafe(no_mangle)]
pub extern "C" fn eval_diamond_2d(c_raw: f64, mode: u32) {
    eval_diamond_2d_perturbed(c_raw, mode, 0.0);
}

#[unsafe(no_mangle)]
pub extern "C" fn diamond_four_event_stat() -> f64 {
    unsafe { DIAMOND.four_event_stat }
}
#[unsafe(no_mangle)]
pub extern "C" fn diamond_order_only_stat() -> f64 {
    unsafe { DIAMOND.order_only_stat }
}
#[unsafe(no_mangle)]
pub extern "C" fn diamond_two_valued_stat() -> f64 {
    unsafe { DIAMOND.two_valued_stat }
}
#[unsafe(no_mangle)]
pub extern "C" fn diamond_kendall_tau() -> f64 {
    unsafe { DIAMOND.kendall_tau }
}
#[unsafe(no_mangle)]
pub extern "C" fn diamond_six_pattern_excess() -> f64 {
    unsafe { DIAMOND.six_pattern_excess }
}

/* ---------------------------------------------------------------- deterministic shuffle & Wilson 95% CI */

/// Deterministic splitmix-style bit (0 or 1) deciding left/right placement of the real network.
#[unsafe(no_mangle)]
pub extern "C" fn side_flip(seed: u32, pair_idx: u32) -> u32 {
    let mut z = (seed as u64)
        .wrapping_mul(0x9e37_79b9_7f4a_7c15)
        .wrapping_add((pair_idx as u64).wrapping_add(1).wrapping_mul(0xbf58_476d_1ce4_e5b9));
    z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
    ((z ^ (z >> 31)) & 1) as u32
}

fn wilson_bounds(k: u32, n: u32) -> (f64, f64) {
    if n == 0 {
        return (0.0, 1.0);
    }
    let nf = n as f64;
    let p = (k.min(n) as f64) / nf;
    let z = 1.959963984540054f64;
    let z2 = z * z;
    let denom = 1.0 + z2 / nf;
    let center = (p + z2 / (2.0 * nf)) / denom;
    let margin = (z / denom) * f64_sqrt((p * (1.0 - p)) / nf + z2 / (4.0 * nf * nf));
    let lo = (center - margin).max(0.0);
    let hi = (center + margin).min(1.0);
    (lo, hi)
}

#[unsafe(no_mangle)]
pub extern "C" fn wilson_lo(k: u32, n: u32) -> f64 {
    wilson_bounds(k, n).0
}

#[unsafe(no_mangle)]
pub extern "C" fn wilson_hi(k: u32, n: u32) -> f64 {
    wilson_bounds(k, n).1
}
