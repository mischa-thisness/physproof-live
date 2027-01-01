//! Arithmetic and causal-order analysis of `#lab/which`: reconstructs the exact conformally flat
//! 4D causal partial order from coordinates, extracts comparable pairs (`C_2`, `f_2`), 3-chains
//! (`C_3`, `f_3`), Hasse cover links (`N_0`), 1-intervals (`N_1`), a coordinate-free Hasse layout,
//! Wilson 95% confidence intervals, power-law scaling evaluations, and deterministic `xoshiro256++`
//! seeded cloud draws. Ordinary floating-point browser code; no Lean proof covers it.
#![no_std]
#![allow(static_mut_refs)]

use core::arch::wasm32::*;
use core::f64::consts::LN_2;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const MAX_N: usize = 160;
const WORDS: usize = 3; // 3 * 64 = 192 >= 160
const MAX_LINKS: usize = 1600;
const WILSON_Z95: f64 = 1.959963984540054;

static mut PTS: [f64; MAX_N * 4] = [0.0; MAX_N * 4];
static mut FUT: [[u64; WORDS]; MAX_N] = [[0; WORDS]; MAX_N];
static mut PAST: [[u64; WORDS]; MAX_N] = [[0; WORDS]; MAX_N];
static mut OUT_DEG: [u32; MAX_N] = [0; MAX_N];
static mut IN_DEG: [u32; MAX_N] = [0; MAX_N];
static mut PAST_DEPTH: [u32; MAX_N] = [0; MAX_N];
static mut FUT_DEPTH: [u32; MAX_N] = [0; MAX_N];
static mut ON_CHAIN: [u8; MAX_N] = [0; MAX_N];
static mut POS_X: [f64; MAX_N] = [0.0; MAX_N];
static mut POS_Y: [f64; MAX_N] = [0.0; MAX_N];

static mut LINK_U: [u16; MAX_LINKS] = [0; MAX_LINKS];
static mut LINK_V: [u16; MAX_LINKS] = [0; MAX_LINKS];
static mut LINK_CHAIN: [u8; MAX_LINKS] = [0; MAX_LINKS];

static mut N_CUR: usize = 0;
static mut C2_CUR: u32 = 0;
static mut C3_CUR: u32 = 0;
static mut N_LINKS_CUR: u32 = 0;
static mut N_1INT_CUR: u32 = 0;
static mut LINKS_STORED: usize = 0;
static mut MAX_CHAIN_CUR: u32 = 0;

/* ---------------------------------------------------------------- elementary math */

fn f64_nearest(x: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_nearest(f64x2_splat(x)))
}

fn f64_sqrt(x: f64) -> f64 {
    if x <= 0.0 {
        return 0.0;
    }
    f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x)))
}

#[unsafe(no_mangle)]
pub extern "C" fn exp(x: f64) -> f64 {
    if x < -700.0 {
        return 0.0;
    }
    if x > 700.0 {
        return f64::INFINITY;
    }
    const HI: f64 = 6.931_471_803_691_238e-1;
    const LO: f64 = 1.908_214_929_270_587_7e-10;
    let k = f64_nearest(x / LN_2);
    let r = (x - k * HI) - k * LO;
    let mut sum = 1.0;
    let mut n = 14.0;
    while n > 0.0 {
        sum = 1.0 + r * sum / n;
        n -= 1.0;
    }
    sum * f64::from_bits(((k as i64 + 1023) as u64) << 52)
}

#[unsafe(no_mangle)]
pub extern "C" fn ln(x: f64) -> f64 {
    if x <= 0.0 {
        return f64::NEG_INFINITY;
    }
    let bits = x.to_bits();
    let mut e = ((bits >> 52) & 0x7ff) as i64 - 1023;
    let mut m = f64::from_bits((bits & 0x000f_ffff_ffff_ffff) | (1023 << 52));
    if m > core::f64::consts::SQRT_2 {
        m *= 0.5;
        e += 1;
    }
    let s = (m - 1.0) / (m + 1.0);
    let z = s * s;
    let mut sum = 0.0;
    let mut n = 23.0;
    while n > 0.0 {
        sum = sum * z + 1.0 / n;
        n -= 2.0;
    }
    2.0 * s * sum + e as f64 * LN_2
}

#[unsafe(no_mangle)]
pub extern "C" fn predict_n95(h_tau: f64, prefactor: f64, slope: f64) -> f64 {
    if h_tau <= 0.0 || prefactor <= 0.0 {
        return 0.0;
    }
    prefactor * exp(slope * ln(h_tau))
}

/* ---------------------------------------------------------------- deterministic xoshiro256++ */

fn splitmix64(state: &mut u64) -> u64 {
    *state = state.wrapping_add(0x9e37_79b9_7f4a_7c15);
    let mut z = *state;
    z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
    z ^ (z >> 31)
}

struct Rng {
    s: [u64; 4],
}

impl Rng {
    fn from_seed(seed: u64) -> Self {
        let mut sm = seed ^ 0x243f_6a88_85a3_08d3;
        Self {
            s: [
                splitmix64(&mut sm),
                splitmix64(&mut sm),
                splitmix64(&mut sm),
                splitmix64(&mut sm),
            ],
        }
    }

    fn next_u64(&mut self) -> u64 {
        let res = self.s[0]
            .wrapping_add(self.s[3])
            .rotate_left(23)
            .wrapping_add(self.s[0]);
        let t = self.s[1] << 17;
        self.s[2] ^= self.s[0];
        self.s[3] ^= self.s[1];
        self.s[1] ^= self.s[2];
        self.s[0] ^= self.s[3];
        self.s[2] ^= t;
        self.s[3] = self.s[3].rotate_left(45);
        res
    }

    fn next_f64(&mut self) -> f64 {
        ((self.next_u64() >> 11) as f64) * (1.0 / ((1u64 << 53) as f64))
    }
}

/* ---------------------------------------------------------------- Wilson 95% CI & classifier */

#[unsafe(no_mangle)]
pub extern "C" fn wilson_lo(k: u32, n: u32) -> f64 {
    if n == 0 {
        return 0.0;
    }
    let nf = n as f64;
    let kf = (k.min(n)) as f64;
    let p = kf / nf;
    let z2 = WILSON_Z95 * WILSON_Z95;
    let denom = 1.0 + z2 / nf;
    let center = p + z2 / (2.0 * nf);
    let half = WILSON_Z95 * f64_sqrt((p * (1.0 - p) + z2 / (4.0 * nf)) / nf);
    let v = (center - half) / denom;
    if v < 0.0 { 0.0 } else { v }
}

#[unsafe(no_mangle)]
pub extern "C" fn wilson_hi(k: u32, n: u32) -> f64 {
    if n == 0 {
        return 1.0;
    }
    let nf = n as f64;
    let kf = (k.min(n)) as f64;
    let p = kf / nf;
    let z2 = WILSON_Z95 * WILSON_Z95;
    let denom = 1.0 + z2 / nf;
    let center = p + z2 / (2.0 * nf);
    let half = WILSON_Z95 * f64_sqrt((p * (1.0 - p) + z2 / (4.0 * nf)) / nf);
    let v = (center + half) / denom;
    if v > 1.0 { 1.0 } else { v }
}

#[unsafe(no_mangle)]
pub extern "C" fn classify_f2(f2: f64, threshold: f64) -> u32 {
    if f2 > threshold { 1 } else { 0 }
}

/// Deterministic `xoshiro256++` shuffled cloud selector: visits every cloud in `0..pool_len`
/// once per epoch without repeats before reshuffling for the next epoch.
#[unsafe(no_mangle)]
pub extern "C" fn pick_cloud(seed: u32, step: u32, pool_len: u32) -> u32 {
    let m = (pool_len as usize).clamp(1, 24);
    let epoch = step / (m as u32);
    let idx = (step % (m as u32)) as usize;
    let mut perm = [0u32; 24];
    let mut i = 0;
    while i < m {
        perm[i] = i as u32;
        i += 1;
    }
    let mix = ((seed as u64) << 32)
        ^ (epoch as u64).wrapping_mul(0x9e37_79b9_7f4a_7c15)
        ^ ((m as u64).wrapping_mul(0x517c_c1b7_2722_0a95));
    let mut rng = Rng::from_seed(mix);
    let mut k = m;
    while k > 1 {
        k -= 1;
        let j = (rng.next_u64() % ((k + 1) as u64)) as usize;
        let tmp = perm[k];
        perm[k] = perm[j];
        perm[j] = tmp;
    }
    perm[idx]
}

/* ---------------------------------------------------------------- causal order & Hasse layout */

#[inline]
fn set_bit(words: &mut [u64; WORDS], idx: usize) {
    words[idx >> 6] |= 1u64 << (idx & 63);
}

#[inline]
fn inter_popcount(a: &[u64; WORDS], b: &[u64; WORDS]) -> u32 {
    (a[0] & b[0]).count_ones() + (a[1] & b[1]).count_ones() + (a[2] & b[2]).count_ones()
}

#[unsafe(no_mangle)]
pub extern "C" fn pts_ptr() -> *mut f64 {
    unsafe { PTS.as_mut_ptr() }
}

/// Reconstructs the conformally flat 4D causal order from `PTS[0..4*n]`, counts comparable pairs
/// (`C_2`), 3-chains (`C_3`), Hasse cover links (`N_0`), 1-intervals (`N_1`), marks one longest
/// chain, and computes a purely coordinate-free 2D Hasse layout using deterministic `seed`.
#[unsafe(no_mangle)]
pub extern "C" fn analyze(n_in: u32, seed: u32) {
    let n = (n_in as usize).min(MAX_N);
    unsafe {
        N_CUR = n;
        C2_CUR = 0;
        C3_CUR = 0;
        N_LINKS_CUR = 0;
        N_1INT_CUR = 0;
        LINKS_STORED = 0;
        MAX_CHAIN_CUR = 0;

        let mut i = 0;
        while i < n {
            FUT[i] = [0; WORDS];
            PAST[i] = [0; WORDS];
            OUT_DEG[i] = 0;
            IN_DEG[i] = 0;
            PAST_DEPTH[i] = 0;
            FUT_DEPTH[i] = 0;
            ON_CHAIN[i] = 0;
            POS_X[i] = 0.0;
            POS_Y[i] = 0.5;
            i += 1;
        }
        if n == 0 {
            return;
        }

        // 1. Exact chronological relation: a < b iff t_b > t_a and dt^2 > dx^2 + dy^2 + dz^2.
        let mut c2 = 0u32;
        let mut a = 0usize;
        while a < n {
            let ta = PTS[4 * a];
            let xa = PTS[4 * a + 1];
            let ya = PTS[4 * a + 2];
            let za = PTS[4 * a + 3];
            let mut b = a + 1;
            while b < n {
                let dt = PTS[4 * b] - ta;
                let dx = PTS[4 * b + 1] - xa;
                let dy = PTS[4 * b + 2] - ya;
                let dz = PTS[4 * b + 3] - za;
                if dt * dt > dx * dx + dy * dy + dz * dz {
                    if dt > 0.0 {
                        set_bit(&mut FUT[a], b);
                        set_bit(&mut PAST[b], a);
                        OUT_DEG[a] += 1;
                        IN_DEG[b] += 1;
                    } else {
                        set_bit(&mut FUT[b], a);
                        set_bit(&mut PAST[a], b);
                        OUT_DEG[b] += 1;
                        IN_DEG[a] += 1;
                    }
                    c2 += 1;
                }
                b += 1;
            }
            a += 1;
        }
        C2_CUR = c2;

        // 2. Count 3-chains, Hasse links (0 between), and 1-intervals (1 between), storing links.
        let mut c3 = 0u32;
        let mut links = 0u32;
        let mut one_int = 0u32;
        let mut stored = 0usize;
        a = 0;
        while a < n {
            let mut w = 0usize;
            while w < WORDS {
                let mut bits = FUT[a][w];
                while bits != 0 {
                    let tz = bits.trailing_zeros() as usize;
                    let b = (w << 6) + tz;
                    bits &= bits - 1;
                    let between = inter_popcount(&FUT[a], &PAST[b]);
                    c3 += between;
                    if between == 0 {
                        links += 1;
                        if stored < MAX_LINKS {
                            LINK_U[stored] = a as u16;
                            LINK_V[stored] = b as u16;
                            LINK_CHAIN[stored] = 0;
                            stored += 1;
                        }
                    } else if between == 1 {
                        one_int += 1;
                    }
                }
                w += 1;
            }
            a += 1;
        }
        C3_CUR = c3;
        N_LINKS_CUR = links;
        N_1INT_CUR = one_int;
        LINKS_STORED = stored;

        // 3. Topological order purely from the partial order (Kahn's algorithm on IN_DEG).
        let mut rem_in = [0u32; MAX_N];
        let mut topo = [0usize; MAX_N];
        let mut head = 0usize;
        let mut tail = 0usize;
        i = 0;
        while i < n {
            rem_in[i] = IN_DEG[i];
            if rem_in[i] == 0 {
                topo[tail] = i;
                tail += 1;
            }
            i += 1;
        }
        while head < tail {
            let u = topo[head];
            head += 1;
            let mut w = 0usize;
            while w < WORDS {
                let mut bits = FUT[u][w];
                while bits != 0 {
                    let tz = bits.trailing_zeros() as usize;
                    let v = (w << 6) + tz;
                    bits &= bits - 1;
                    if PAST_DEPTH[u] + 1 > PAST_DEPTH[v] {
                        PAST_DEPTH[v] = PAST_DEPTH[u] + 1;
                    }
                    rem_in[v] -= 1;
                    if rem_in[v] == 0 {
                        topo[tail] = v;
                        tail += 1;
                    }
                }
                w += 1;
            }
        }

        // Reverse pass for future depths and one deterministic longest causal chain.
        let mut next_on_chain = [MAX_N; MAX_N];
        let mut idx = tail;
        while idx > 0 {
            idx -= 1;
            let u = topo[idx];
            let mut best_d = 0u32;
            let mut best_v = MAX_N;
            let mut w = 0usize;
            while w < WORDS {
                let mut bits = FUT[u][w];
                while bits != 0 {
                    let tz = bits.trailing_zeros() as usize;
                    let v = (w << 6) + tz;
                    bits &= bits - 1;
                    let cand = FUT_DEPTH[v] + 1;
                    if cand > best_d {
                        best_d = cand;
                        best_v = v;
                    }
                }
                w += 1;
            }
            FUT_DEPTH[u] = best_d;
            next_on_chain[u] = best_v;
        }

        let mut max_chain = 0u32;
        let mut start_v = 0usize;
        i = 0;
        while i < n {
            let len = PAST_DEPTH[i] + FUT_DEPTH[i];
            if len > max_chain {
                max_chain = len;
                start_v = i;
            }
            i += 1;
        }
        // Walk back to a minimal predecessor on that longest chain, then forward.
        let mut cur = start_v;
        while PAST_DEPTH[cur] > 0 {
            let target = PAST_DEPTH[cur] - 1;
            let mut found = cur;
            let mut w = 0usize;
            'back: while w < WORDS {
                let mut bits = PAST[cur][w];
                while bits != 0 {
                    let tz = bits.trailing_zeros() as usize;
                    let p = (w << 6) + tz;
                    bits &= bits - 1;
                    if PAST_DEPTH[p] == target {
                        found = p;
                        break 'back;
                    }
                }
                w += 1;
            }
            if found == cur {
                break;
            }
            cur = found;
        }
        MAX_CHAIN_CUR = max_chain + 1;
        let mut chain_nodes = [MAX_N; MAX_N];
        let mut chain_len = 0usize;
        while cur < n && chain_len < n {
            ON_CHAIN[cur] = 1;
            chain_nodes[chain_len] = cur;
            chain_len += 1;
            // Pick next vertex v with u < v and FUT_DEPTH[v] + 1 == FUT_DEPTH[u] (prefers Hasse link).
            if FUT_DEPTH[cur] == 0 {
                break;
            }
            let want = FUT_DEPTH[cur] - 1;
            let mut nxt = next_on_chain[cur];
            let mut e = 0usize;
            while e < stored {
                if LINK_U[e] as usize == cur && FUT_DEPTH[LINK_V[e] as usize] == want {
                    nxt = LINK_V[e] as usize;
                    LINK_CHAIN[e] = 1;
                    break;
                }
                e += 1;
            }
            cur = nxt;
        }

        // 4. Coordinate-free 2D Hasse layout using ONLY order rank (past/future depth) and seeded x.
        // Rank score s_i = past_depth - fut_depth + max_chain in [0, 2*max_chain] strictly increases along every edge.
        let mut rng = Rng::from_seed(((seed as u64) << 16) ^ (n as u64) ^ (c2 as u64).wrapping_mul(0x9e37_79b9));
        let denom = if max_chain > 0 { (2 * max_chain) as f64 } else { 1.0 };
        let mut rank = [0u32; MAX_N];
        i = 0;
        while i < n {
            let r = PAST_DEPTH[i] + max_chain - FUT_DEPTH[i];
            rank[i] = r;
            let y = if max_chain > 0 {
                (r as f64) / denom
            } else {
                0.5
            };
            POS_Y[i] = y;
            POS_X[i] = rng.next_f64() * 2.0 - 1.0;
            i += 1;
        }

        // Two gentle barycenter passes along Hasse cover links to untangle crossings while staying coordinate-free.
        let mut pass = 0usize;
        while pass < 2 {
            let mut sum_x = [0.0f64; MAX_N];
            let mut deg_x = [0u32; MAX_N];
            let mut e = 0usize;
            while e < stored {
                let u = LINK_U[e] as usize;
                let v = LINK_V[e] as usize;
                sum_x[u] += POS_X[v];
                deg_x[u] += 1;
                sum_x[v] += POS_X[u];
                deg_x[v] += 1;
                e += 1;
            }
            i = 0;
            while i < n {
                if deg_x[i] > 0 {
                    POS_X[i] = 0.45 * POS_X[i] + 0.55 * (sum_x[i] / (deg_x[i] as f64));
                }
                i += 1;
            }
            pass += 1;
        }

        // Evenly space vertices that share the same order rank inside a diamond-shaped horizontal envelope.
        let max_r = (2 * max_chain) as usize;
        let mut r = 0usize;
        while r <= max_r {
            let mut bucket = [0usize; MAX_N];
            let mut cnt = 0usize;
            i = 0;
            while i < n {
                if rank[i] as usize == r {
                    bucket[cnt] = i;
                    cnt += 1;
                }
                i += 1;
            }
            if cnt > 0 {
                // Insertion sort bucket by POS_X
                let mut p = 1usize;
                while p < cnt {
                    let key = bucket[p];
                    let kx = POS_X[key];
                    let mut q = p;
                    while q > 0 && POS_X[bucket[q - 1]] > kx {
                        bucket[q] = bucket[q - 1];
                        q -= 1;
                    }
                    bucket[q] = key;
                    p += 1;
                }
                let y = if max_chain > 0 { (r as f64) / denom } else { 0.5 };
                let dist = if y >= 0.5 { 2.0 * y - 1.0 } else { 1.0 - 2.0 * y };
                let env = 0.30 + 0.68 * (1.0 - 0.82 * dist);
                let mut k = 0usize;
                while k < cnt {
                    let v = bucket[k];
                    let u = if cnt == 1 {
                        0.0
                    } else {
                        -1.0 + 2.0 * (k as f64) / ((cnt - 1) as f64)
                    };
                    POS_X[v] = u * env;
                    // Tiny deterministic vertical jitter only when a layer is crowded, preserving strict layer gap.
                    let span = if max_chain > 0 { 0.16 / denom } else { 0.0 };
                    let alt = if (k & 1) == 0 { -span } else { span };
                    let yj = y + if cnt > 3 { alt } else { 0.0 };
                    POS_Y[v] = if yj < 0.02 { 0.02 } else if yj > 0.98 { 0.98 } else { yj };
                    k += 1;
                }
            }
            r += 1;
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn point_count() -> u32 {
    unsafe { N_CUR as u32 }
}
#[unsafe(no_mangle)]
pub extern "C" fn c2_pairs() -> u32 {
    unsafe { C2_CUR }
}
#[unsafe(no_mangle)]
pub extern "C" fn c3_chains() -> u32 {
    unsafe { C3_CUR }
}
#[unsafe(no_mangle)]
pub extern "C" fn n_links() -> u32 {
    unsafe { N_LINKS_CUR }
}
#[unsafe(no_mangle)]
pub extern "C" fn n_1intervals() -> u32 {
    unsafe { N_1INT_CUR }
}
#[unsafe(no_mangle)]
pub extern "C" fn f2_fraction() -> f64 {
    unsafe {
        if N_CUR < 2 {
            return 0.0;
        }
        let nf = N_CUR as f64;
        (2.0 * (C2_CUR as f64)) / (nf * (nf - 1.0))
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn f3_fraction() -> f64 {
    unsafe {
        if N_CUR < 3 {
            return 0.0;
        }
        let nf = N_CUR as f64;
        (6.0 * (C3_CUR as f64)) / (nf * (nf - 1.0) * (nf - 2.0))
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn out_deg(i: u32) -> u32 {
    unsafe {
        let idx = i as usize;
        if idx < N_CUR { OUT_DEG[idx] } else { 0 }
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn in_deg(i: u32) -> u32 {
    unsafe {
        let idx = i as usize;
        if idx < N_CUR { IN_DEG[idx] } else { 0 }
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn pos_x(i: u32) -> f64 {
    unsafe {
        let idx = i as usize;
        if idx < N_CUR { POS_X[idx] } else { 0.0 }
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn pos_y(i: u32) -> f64 {
    unsafe {
        let idx = i as usize;
        if idx < N_CUR { POS_Y[idx] } else { 0.5 }
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn on_longest_chain(i: u32) -> u32 {
    unsafe {
        let idx = i as usize;
        if idx < N_CUR { ON_CHAIN[idx] as u32 } else { 0 }
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn longest_chain_len() -> u32 {
    unsafe { MAX_CHAIN_CUR }
}
#[unsafe(no_mangle)]
pub extern "C" fn link_count() -> u32 {
    unsafe { LINKS_STORED as u32 }
}
#[unsafe(no_mangle)]
pub extern "C" fn link_u(k: u32) -> u32 {
    unsafe {
        let idx = k as usize;
        if idx < LINKS_STORED { LINK_U[idx] as u32 } else { 0 }
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn link_v(k: u32) -> u32 {
    unsafe {
        let idx = k as usize;
        if idx < LINKS_STORED { LINK_V[idx] as u32 } else { 0 }
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn link_on_chain(k: u32) -> u32 {
    unsafe {
        let idx = k as usize;
        if idx < LINKS_STORED { LINK_CHAIN[idx] as u32 } else { 0 }
    }
}
