//! Arithmetic and seeded sampling of `#lab/law`: two-point energy measurement (TPM) work
//! distributions for a 2-level or 4-level quantum system starting in a thermal (Gibbs) state,
//! under either an isolated unitary push (`U(theta)`) or a non-unital measure-and-reset
//! feedback channel (`rho -> |0><0|`). Ordinary floating-point code; no Lean proof covers it.
#![no_std]
#![allow(static_mut_refs)]

use core::arch::wasm32::*;
use core::f64::consts::{FRAC_PI_2, FRAC_PI_4, LN_2, PI};

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const MAX_LEVELS: usize = 4;
const MAX_PAIRS: usize = MAX_LEVELS * MAX_LEVELS;
const EPS: f64 = 1e-12;
const MERGE_EPS: f64 = 1e-9;

/* ---------------------------------------------------------------- elementary functions */

fn f64_nearest(x: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_nearest(f64x2_splat(x)))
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

/// Sine on `[0, pi/4]` to full f64 precision.
fn sin_small(r: f64) -> f64 {
    let r2 = r * r;
    let mut acc = -1.0 / 1_307_674_368_000.0; // -1 / 15!
    acc = acc * r2 + 1.0 / 6_227_020_800.0; // +1 / 13!
    acc = acc * r2 - 1.0 / 39_916_800.0; // -1 / 11!
    acc = acc * r2 + 1.0 / 362_880.0; // +1 / 9!
    acc = acc * r2 - 1.0 / 5_040.0; // -1 / 7!
    acc = acc * r2 + 1.0 / 120.0; // +1 / 5!
    acc = acc * r2 - 1.0 / 6.0; // -1 / 3!
    r * (1.0 + r2 * acc)
}

/// Cosine on `[0, pi/4]` to full f64 precision.
fn cos_small(r: f64) -> f64 {
    let r2 = r * r;
    let mut acc = -1.0 / 87_178_291_200.0; // -1 / 14!
    acc = acc * r2 + 1.0 / 479_001_600.0; // +1 / 12!
    acc = acc * r2 - 1.0 / 3_628_800.0; // -1 / 10!
    acc = acc * r2 + 1.0 / 40_320.0; // +1 / 8!
    acc = acc * r2 - 1.0 / 720.0; // -1 / 6!
    acc = acc * r2 + 1.0 / 24.0; // +1 / 4!
    acc = acc * r2 - 0.5; // -1 / 2!
    1.0 + r2 * acc
}

/// Returns `(cos(u)^2, sin(u)^2)` for `u in [0, pi/2]`, exact at endpoints and `pi/4`.
fn cos2_sin2(u_raw: f64) -> (f64, f64) {
    let u = u_raw.clamp(0.0, FRAC_PI_2);
    if u == 0.0 {
        return (1.0, 0.0);
    }
    if (u - FRAC_PI_2).abs() < 1e-15 {
        return (0.0, 1.0);
    }
    if (u - FRAC_PI_4).abs() < 1e-15 {
        return (0.5, 0.5);
    }
    if u <= FRAC_PI_4 {
        let s = sin_small(u);
        let s2 = s * s;
        let c = cos_small(u);
        let c2 = c * c;
        let norm = c2 + s2;
        (c2 / norm, s2 / norm)
    } else {
        let r = FRAC_PI_2 - u;
        let c = sin_small(r);
        let s = cos_small(r);
        let c2 = c * c;
        let s2 = s * s;
        let norm = c2 + s2;
        (c2 / norm, s2 / norm)
    }
}

/* ---------------------------------------------------------------- xoshiro256++ PRNG */

struct Rng([u64; 4]);

impl Rng {
    fn from_seed(seed: u32) -> Self {
        let mut z = (seed as u64) ^ 0x517c_c1b7_2722_0a95;
        let mut s = [0u64; 4];
        for word in &mut s {
            z = z.wrapping_add(0x9e37_79b9_7f4a_7c15);
            let mut x = z;
            x = (x ^ (x >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
            x = (x ^ (x >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
            *word = x ^ (x >> 31);
        }
        Self(s)
    }
    fn next_u64(&mut self) -> u64 {
        let s = &mut self.0;
        let out = s[0].wrapping_add(s[3]).rotate_left(23).wrapping_add(s[0]);
        let t = s[1] << 17;
        s[2] ^= s[0];
        s[3] ^= s[1];
        s[1] ^= s[2];
        s[0] ^= s[3];
        s[2] ^= t;
        s[3] = s[3].rotate_left(45);
        out
    }
    fn uniform(&mut self) -> f64 {
        ((self.next_u64() >> 11) as f64) * (1.0 / 9_007_199_254_740_992.0)
    }
}

/* ---------------------------------------------------------------- model state */

struct State {
    levels: usize,
    protocol: u32, // 0 = isolated unitary, 1 = ground-state feedback reset
    beta: f64,
    gap: f64,
    theta: f64,

    e0: [f64; MAX_LEVELS],
    e1: [f64; MAX_LEVELS],

    z0: f64,
    z1: f64,
    delta_f: f64,
    exp_neg_beta_df: f64,
    exact_prob_sum: f64,
    exact_mean_work: f64,
    exact_exp_work_avg: f64,
    exact_strict_viol: f64,

    pair_count: usize,
    pair_n: [u8; MAX_PAIRS],
    pair_m: [u8; MAX_PAIRS],
    pair_work: [f64; MAX_PAIRS],
    pair_prob: [f64; MAX_PAIRS],
    pair_cdf: [f64; MAX_PAIRS],
    pair_hits: [u32; MAX_PAIRS],

    bin_count: usize,
    bin_work: [f64; MAX_PAIRS],
    bin_prob: [f64; MAX_PAIRS],
    bin_hits: [u32; MAX_PAIRS],

    emp_trials: u32,
    emp_seed: u32,
    emp_mean_work: f64,
    emp_exp_work_avg: f64,
    emp_strict_viol: f64,
    emp_viol_count: u32,
}

static mut STATE: State = State {
    levels: 2,
    protocol: 0,
    beta: 1.0,
    gap: 2.0,
    theta: FRAC_PI_2,
    e0: [0.0; MAX_LEVELS],
    e1: [0.0; MAX_LEVELS],
    z0: 0.0,
    z1: 0.0,
    delta_f: 0.0,
    exp_neg_beta_df: 0.0,
    exact_prob_sum: 0.0,
    exact_mean_work: 0.0,
    exact_exp_work_avg: 0.0,
    exact_strict_viol: 0.0,
    pair_count: 0,
    pair_n: [0; MAX_PAIRS],
    pair_m: [0; MAX_PAIRS],
    pair_work: [0.0; MAX_PAIRS],
    pair_prob: [0.0; MAX_PAIRS],
    pair_cdf: [0.0; MAX_PAIRS],
    pair_hits: [0; MAX_PAIRS],
    bin_count: 0,
    bin_work: [0.0; MAX_PAIRS],
    bin_prob: [0.0; MAX_PAIRS],
    bin_hits: [0; MAX_PAIRS],
    emp_trials: 0,
    emp_seed: 0,
    emp_mean_work: 0.0,
    emp_exp_work_avg: 0.0,
    emp_strict_viol: 0.0,
    emp_viol_count: 0,
};

fn st() -> &'static mut State {
    unsafe { &mut STATE }
}

fn rebuild_bins(s: &mut State) {
    // Collect distinct work values sorted ascending, merging pairs within MERGE_EPS.
    let mut b_count = 0usize;
    let mut b_work = [0.0f64; MAX_PAIRS];
    let mut b_prob = [0.0f64; MAX_PAIRS];
    let mut b_hits = [0u32; MAX_PAIRS];

    for k in 0..s.pair_count {
        let w = s.pair_work[k];
        let p = s.pair_prob[k];
        let h = s.pair_hits[k];
        let mut found = false;
        for b in 0..b_count {
            if (b_work[b] - w).abs() < MERGE_EPS {
                b_prob[b] += p;
                b_hits[b] += h;
                found = true;
                break;
            }
        }
        if !found {
            b_work[b_count] = w;
            b_prob[b_count] = p;
            b_hits[b_count] = h;
            b_count += 1;
        }
    }

    // Insertion sort by work value ascending (at most 16 bins).
    for i in 1..b_count {
        let w = b_work[i];
        let p = b_prob[i];
        let h = b_hits[i];
        let mut j = i;
        while j > 0 && b_work[j - 1] > w {
            b_work[j] = b_work[j - 1];
            b_prob[j] = b_prob[j - 1];
            b_hits[j] = b_hits[j - 1];
            j -= 1;
        }
        b_work[j] = w;
        b_prob[j] = p;
        b_hits[j] = h;
    }

    s.bin_count = b_count;
    s.bin_work = b_work;
    s.bin_prob = b_prob;
    s.bin_hits = b_hits;
}

/// Configures the quantum system and computes exact TPM probabilities, free-energy difference,
/// mean work, exponential work average, and strict violation probability.
#[unsafe(no_mangle)]
pub extern "C" fn configure(levels: u32, beta: f64, gap: f64, theta: f64, protocol: u32) {
    let s = st();
    let d = if levels >= 4 { 4 } else { 2 };
    s.levels = d;
    s.protocol = if protocol == 0 { 0 } else { 1 };
    s.beta = beta.clamp(0.05, 10.0);
    s.gap = gap.clamp(0.1, 10.0);
    s.theta = theta.clamp(0.0, PI);

    for i in 0..d {
        s.e0[i] = i as f64;
        s.e1[i] = (i as f64) * s.gap;
    }

    let mut z0 = 0.0;
    let mut z1 = 0.0;
    let mut w0 = [0.0f64; MAX_LEVELS];
    for i in 0..d {
        let b0 = exp(-s.beta * s.e0[i]);
        let b1 = exp(-s.beta * s.e1[i]);
        w0[i] = b0;
        z0 += b0;
        z1 += b1;
    }
    s.z0 = z0;
    s.z1 = z1;
    s.exp_neg_beta_df = z1 / z0;
    s.delta_f = -ln(z1 / z0) / s.beta;

    let (c2, s2) = cos2_sin2(0.5 * s.theta);

    let mut prob_sum = 0.0;
    let mut mean_w = 0.0;
    let mut exp_w = 0.0;
    let mut strict_v = 0.0;
    let mut k = 0usize;

    for n in 0..d {
        let p0 = w0[n] / z0;
        for m in 0..d {
            let trans = if s.protocol == 1 {
                if m == 0 { 1.0 } else { 0.0 }
            } else if d == 2 {
                if n == m { c2 } else { s2 }
            } else {
                // Tensor product U_2(theta) x U_2(theta) on 2 qubits (4 levels).
                let t_hi = if (n >> 1) == (m >> 1) { c2 } else { s2 };
                let t_lo = if (n & 1) == (m & 1) { c2 } else { s2 };
                t_hi * t_lo
            };
            let p = p0 * trans;
            let work = s.e1[m] - s.e0[n];
            prob_sum += p;
            mean_w += p * work;
            exp_w += p * exp(-s.beta * work);
            if work < s.delta_f - EPS {
                strict_v += p;
            }
            s.pair_n[k] = n as u8;
            s.pair_m[k] = m as u8;
            s.pair_work[k] = work;
            s.pair_prob[k] = p;
            s.pair_cdf[k] = prob_sum;
            s.pair_hits[k] = 0;
            k += 1;
        }
    }
    if k > 0 {
        s.pair_cdf[k - 1] = 1.0;
    }

    s.pair_count = k;
    s.exact_prob_sum = prob_sum;
    s.exact_mean_work = mean_w;
    s.exact_exp_work_avg = exp_w;
    s.exact_strict_viol = strict_v;
    s.emp_trials = 0;
    s.emp_mean_work = 0.0;
    s.emp_exp_work_avg = 0.0;
    s.emp_strict_viol = 0.0;
    s.emp_viol_count = 0;
    rebuild_bins(s);
}

/// Runs `trials` deterministic draws using `xoshiro256++` seeded with `seed`.
#[unsafe(no_mangle)]
pub extern "C" fn sample(trials: u32, seed: u32) {
    let s = st();
    let count = trials.clamp(1, 200_000);
    s.emp_trials = count;
    s.emp_seed = seed;
    for k in 0..s.pair_count {
        s.pair_hits[k] = 0;
    }

    let mut rng = Rng::from_seed(seed);
    let last = s.pair_count.saturating_sub(1);
    for _ in 0..count {
        let u = rng.uniform();
        let mut idx = last;
        for k in 0..s.pair_count {
            if u < s.pair_cdf[k] {
                idx = k;
                break;
            }
        }
        s.pair_hits[idx] += 1;
    }

    let mut sum_w = 0.0;
    let mut sum_exp = 0.0;
    let mut viol_cnt = 0u32;
    let inv_n = 1.0 / (count as f64);
    for k in 0..s.pair_count {
        let h = s.pair_hits[k];
        if h == 0 {
            continue;
        }
        let hf = h as f64;
        let w = s.pair_work[k];
        sum_w += hf * w;
        sum_exp += hf * exp(-s.beta * w);
        if w < s.delta_f - EPS {
            viol_cnt += h;
        }
    }
    s.emp_mean_work = sum_w * inv_n;
    s.emp_exp_work_avg = sum_exp * inv_n;
    s.emp_viol_count = viol_cnt;
    s.emp_strict_viol = (viol_cnt as f64) * inv_n;
    rebuild_bins(s);
}

/* ---------------------------------------------------------------- exact & empirical getters */

#[unsafe(no_mangle)]
pub extern "C" fn z0() -> f64 {
    st().z0
}
#[unsafe(no_mangle)]
pub extern "C" fn z1() -> f64 {
    st().z1
}
#[unsafe(no_mangle)]
pub extern "C" fn delta_f() -> f64 {
    st().delta_f
}
#[unsafe(no_mangle)]
pub extern "C" fn exp_neg_beta_df() -> f64 {
    st().exp_neg_beta_df
}
#[unsafe(no_mangle)]
pub extern "C" fn exact_prob_sum() -> f64 {
    st().exact_prob_sum
}
#[unsafe(no_mangle)]
pub extern "C" fn exact_mean_work() -> f64 {
    st().exact_mean_work
}
#[unsafe(no_mangle)]
pub extern "C" fn exact_exp_work_avg() -> f64 {
    st().exact_exp_work_avg
}
#[unsafe(no_mangle)]
pub extern "C" fn exact_strict_viol() -> f64 {
    st().exact_strict_viol
}

#[unsafe(no_mangle)]
pub extern "C" fn emp_trials() -> u32 {
    st().emp_trials
}
#[unsafe(no_mangle)]
pub extern "C" fn emp_seed() -> u32 {
    st().emp_seed
}
#[unsafe(no_mangle)]
pub extern "C" fn emp_mean_work() -> f64 {
    st().emp_mean_work
}
#[unsafe(no_mangle)]
pub extern "C" fn emp_exp_work_avg() -> f64 {
    st().emp_exp_work_avg
}
#[unsafe(no_mangle)]
pub extern "C" fn emp_strict_viol() -> f64 {
    st().emp_strict_viol
}
#[unsafe(no_mangle)]
pub extern "C" fn emp_viol_count() -> u32 {
    st().emp_viol_count
}

#[unsafe(no_mangle)]
pub extern "C" fn tail_bound(x: f64) -> f64 {
    exp(-st().beta * x)
}
#[unsafe(no_mangle)]
pub extern "C" fn exact_tail(x: f64) -> f64 {
    let s = st();
    let cutoff = s.delta_f - x + EPS;
    let mut sum = 0.0;
    for b in 0..s.bin_count {
        if s.bin_work[b] <= cutoff {
            sum += s.bin_prob[b];
        }
    }
    sum
}
#[unsafe(no_mangle)]
pub extern "C" fn emp_tail(x: f64) -> f64 {
    let s = st();
    if s.emp_trials == 0 {
        return 0.0;
    }
    let cutoff = s.delta_f - x + EPS;
    let mut hits = 0u32;
    for b in 0..s.bin_count {
        if s.bin_work[b] <= cutoff {
            hits += s.bin_hits[b];
        }
    }
    (hits as f64) / (s.emp_trials as f64)
}

/// Largest excess `exact_tail(x) - exp(-beta * x)` over `x >= 0`.
/// Achieved at the positive jump points `x = delta_f - W_b` (<= 0 for any isolated unitary).
#[unsafe(no_mangle)]
pub extern "C" fn exact_max_tail_excess() -> f64 {
    let s = st();
    let mut best = 0.0f64;
    for b in 0..s.bin_count {
        let x = s.delta_f - s.bin_work[b];
        if x > 0.0 {
            let ex = exact_tail(x) - exp(-s.beta * x);
            if ex > best {
                best = ex;
            }
        }
    }
    best
}

/// Margin `x >= 0` at which `exact_tail(x) - exp(-beta * x)` attains its maximum (0 if none).
#[unsafe(no_mangle)]
pub extern "C" fn exact_max_tail_excess_x() -> f64 {
    let s = st();
    let mut best = 0.0f64;
    let mut best_x = 0.0f64;
    for b in 0..s.bin_count {
        let x = s.delta_f - s.bin_work[b];
        if x > 0.0 {
            let ex = exact_tail(x) - exp(-s.beta * x);
            if ex > best {
                best = ex;
                best_x = x;
            }
        }
    }
    best_x
}

/// Largest empirical excess `emp_tail(x) - exp(-beta * x)` over `x >= 0`.
#[unsafe(no_mangle)]
pub extern "C" fn emp_max_tail_excess() -> f64 {
    let s = st();
    let mut best = 0.0f64;
    for b in 0..s.bin_count {
        let x = s.delta_f - s.bin_work[b];
        if x > 0.0 {
            let ex = emp_tail(x) - exp(-s.beta * x);
            if ex > best {
                best = ex;
            }
        }
    }
    best
}

/// Margin `x >= 0` at which `emp_tail(x) - exp(-beta * x)` attains its maximum (0 if none).
#[unsafe(no_mangle)]
pub extern "C" fn emp_max_tail_excess_x() -> f64 {
    let s = st();
    let mut best = 0.0f64;
    let mut best_x = 0.0f64;
    for b in 0..s.bin_count {
        let x = s.delta_f - s.bin_work[b];
        if x > 0.0 {
            let ex = emp_tail(x) - exp(-s.beta * x);
            if ex > best {
                best = ex;
                best_x = x;
            }
        }
    }
    best_x
}

/* ---------------------------------------------------------------- bin & pair accessors */

#[unsafe(no_mangle)]
pub extern "C" fn bin_count() -> u32 {
    st().bin_count as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn bin_work(i: u32) -> f64 {
    let s = st();
    let idx = i as usize;
    if idx < s.bin_count { s.bin_work[idx] } else { 0.0 }
}
#[unsafe(no_mangle)]
pub extern "C" fn bin_prob(i: u32) -> f64 {
    let s = st();
    let idx = i as usize;
    if idx < s.bin_count { s.bin_prob[idx] } else { 0.0 }
}
#[unsafe(no_mangle)]
pub extern "C" fn bin_hits(i: u32) -> u32 {
    let s = st();
    let idx = i as usize;
    if idx < s.bin_count { s.bin_hits[idx] } else { 0 }
}

#[unsafe(no_mangle)]
pub extern "C" fn pair_count() -> u32 {
    st().pair_count as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn pair_n(i: u32) -> u32 {
    let s = st();
    let idx = i as usize;
    if idx < s.pair_count { s.pair_n[idx] as u32 } else { 0 }
}
#[unsafe(no_mangle)]
pub extern "C" fn pair_m(i: u32) -> u32 {
    let s = st();
    let idx = i as usize;
    if idx < s.pair_count { s.pair_m[idx] as u32 } else { 0 }
}
#[unsafe(no_mangle)]
pub extern "C" fn pair_work(i: u32) -> f64 {
    let s = st();
    let idx = i as usize;
    if idx < s.pair_count { s.pair_work[idx] } else { 0.0 }
}
#[unsafe(no_mangle)]
pub extern "C" fn pair_prob(i: u32) -> f64 {
    let s = st();
    let idx = i as usize;
    if idx < s.pair_count { s.pair_prob[idx] } else { 0.0 }
}
#[unsafe(no_mangle)]
pub extern "C" fn pair_hits(i: u32) -> u32 {
    let s = st();
    let idx = i as usize;
    if idx < s.pair_count { s.pair_hits[idx] } else { 0 }
}
