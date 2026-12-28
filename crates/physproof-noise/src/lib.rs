//! Arithmetic of `#lab/noise`: dark energy as the counting noise of a discrete spacetime, against measured distances.
//!
//! A port of `scripts/counting_noise_test.py`, the script behind the published result. Same grid, same quadrature, same
//! likelihoods and the same sampler; `tests/lab_noise.test.mjs` compares the two. Ordinary floating-point code, no proof covers it.
//! The published numbers use steps half as long and ten times as many histories.
//!
//! Units: c = 1, `H_m^2 = Omega_m H0^2`. `E^2(a) = a^-3 + a_eq a^-4 + x(a)`, `x = x0 + (8 pi alpha / 3) S / V`.
#![no_std]
#![allow(static_mut_refs)]

use core::arch::wasm32::*;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const A_EQ: f64 = 1.0 / 3400.0;
const A_START: f64 = 1e-4;
/// Step of the random walk in ln a, and spacing of the nodes at which distances are compared with data.
const STEP: f64 = 0.01;
const NODE: f64 = STEP * PER_NODE as f64;
const PER_NODE: usize = 2;
/// Steps in ln a from A_START to today.
const STEPS: usize = 921;
/// One normal number for the start, one per step.
const NORMALS: usize = STEPS + 1;
/// The last nodes, up to redshift 4.3. Node k is at ln(1+z) = k NODE. In `distance`, `Z_LATE`, `LN_Z` and `ln_ratio` index 0
/// stands for NODE / 2 and not for today: H today depends on a random number that enters no distance.
const LATE: usize = 83;
const BAO: usize = 13;
const SN: usize = 61;
const BINS: usize = 19;
const PI: f64 = core::f64::consts::PI;
const LN10: f64 = core::f64::consts::LN_10;

/* Elementary functions */

fn sqrt(x: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x)))
}

fn exp(x: f64) -> f64 {
    if x < -700.0 {
        return 0.0;
    }
    if x > 700.0 {
        return f64::INFINITY;
    }
    const HI: f64 = 6.931_471_803_691_238e-1;
    const LO: f64 = 1.908_214_929_270_587_7e-10;
    let k = f64x2_extract_lane::<0>(f64x2_nearest(f64x2_splat(x / core::f64::consts::LN_2)));
    let r = (x - k * HI) - k * LO;
    let mut sum = 1.0;
    let mut n = 13.0;
    while n > 0.0 {
        sum = 1.0 + r * sum / n;
        n -= 1.0;
    }
    sum * f64::from_bits(((k as i64 + 1023) as u64) << 52)
}

fn ln(x: f64) -> f64 {
    let bits = x.to_bits();
    let mut e = ((bits >> 52) & 0x7ff) as i64 - 1023;
    let mut m = f64::from_bits((bits & 0x000f_ffff_ffff_ffff) | (1023 << 52));
    if m > core::f64::consts::SQRT_2 {
        m *= 0.5;
        e += 1;
    }
    let s = (m - 1.0) / (m + 1.0);
    let z = s * s;
    const C: [f64; 11] = [1.0 / 21.0, 1.0 / 19.0, 1.0 / 17.0, 1.0 / 15.0, 1.0 / 13.0, 1.0 / 11.0, 1.0 / 9.0, 1.0 / 7.0, 1.0 / 5.0, 1.0 / 3.0, 1.0];
    let mut sum = 0.0;
    for c in C {
        sum = sum * z + c;
    }
    2.0 * s * sum + e as f64 * core::f64::consts::LN_2
}

fn cbrt(x: f64) -> f64 {
    exp(ln(x) / 3.0)
}

/* Random numbers: xoshiro256++ and the 128-layer ziggurat of Marsaglia and Tsang in Doornik's form */

struct Random([u64; 4]);

static mut RNG: Random = Random([1, 2, 3, 4]);
static mut ZIG_X: [f64; 129] = [0.0; 129];
static mut ZIG_RATIO: [f64; 128] = [0.0; 128];
const ZIG_R: f64 = 3.442619855899;

impl Random {
    fn seed(&mut self, seed: u32) {
        let mut s = seed as u64;
        for word in &mut self.0 {
            s = s.wrapping_add(0x9e37_79b9_7f4a_7c15);
            let mut z = s;
            z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
            z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
            *word = z ^ (z >> 31);
        }
    }
    fn next(&mut self) -> u64 {
        let s = &mut self.0;
        let result = s[0].wrapping_add(s[3]).rotate_left(23).wrapping_add(s[0]);
        let t = s[1] << 17;
        s[2] ^= s[0];
        s[3] ^= s[1];
        s[1] ^= s[2];
        s[0] ^= s[3];
        s[2] ^= t;
        s[3] = s[3].rotate_left(45);
        result
    }
    /// Uniform on (0, 1).
    fn uniform(&mut self) -> f64 {
        ((self.next() >> 12) as f64 + 0.5) * (1.0 / (1u64 << 52) as f64)
    }
    fn normal(&mut self) -> f64 {
        let (zx, ratio) = unsafe { (&ZIG_X, &ZIG_RATIO) };
        loop {
            let bits = self.next();
            let u = 2.0 * (((bits >> 12) as f64 + 0.5) * (1.0 / (1u64 << 52) as f64)) - 1.0;
            let i = (bits & 0x7f) as usize;
            if u.abs() < ratio[i] {
                return u * zx[i];
            }
            if i == 0 {
                loop {
                    let x = ln(self.uniform()) / ZIG_R;
                    let y = ln(self.uniform());
                    if -2.0 * y >= x * x {
                        return if u < 0.0 { x - ZIG_R } else { ZIG_R - x };
                    }
                }
            }
            let x = u * zx[i];
            let f0 = exp(-0.5 * (zx[i] * zx[i] - x * x));
            let f1 = exp(-0.5 * (zx[i + 1] * zx[i + 1] - x * x));
            if f1 + self.uniform() * (f0 - f1) < 1.0 {
                return x;
            }
        }
    }
}

fn build_ziggurat() {
    const V: f64 = 9.912_563_035_262_17e-3;
    let (zx, ratio) = unsafe { (&mut ZIG_X, &mut ZIG_RATIO) };
    let mut f = exp(-0.5 * ZIG_R * ZIG_R);
    zx[0] = V / f;
    zx[1] = ZIG_R;
    zx[128] = 0.0;
    for i in 2..128 {
        zx[i] = sqrt(-2.0 * ln(V / zx[i - 1] + f));
        f = exp(-0.5 * zx[i] * zx[i]);
    }
    for i in 0..128 {
        ratio[i] = zx[i + 1] / zx[i];
    }
}

/* Data, in the order of `pack` in scripts/build_noise_data.py */

const TRIANGLE: usize = SN * (SN + 1) / 2;
#[repr(C)]
#[derive(Clone, Copy)]
struct Data {
    z: [f64; BAO],
    value: [f64; BAO],
    kind: [f64; BAO],
    low: [f64; BAO],
    high: [f64; BAO],
    inverse: [[f64; BAO]; BAO],
    error: [f64; BAO],
    sn_matrix: [f64; TRIANGLE],
    sn_vector: [f64; SN],
    offset_vector: [f64; SN],
    sn_constant: f64,
    offset_constant: f64,
    offset_weight: f64,
    best_omega: f64,
    bin_z: [f64; BINS],
    bin_value: [f64; BINS],
    bin_error: [f64; BINS],
}
static BYTES: [u8; size_of::<Data>()] = *include_bytes!("data.bin");
static mut DATA: Data = unsafe { core::mem::zeroed() };

/* The grid and the background expansion */

#[derive(Clone, Copy)]
struct Node {
    base1: f64,
    base2: f64,
    base_end: f64,
    inv1: f64,
    inv2: f64,
    w1: f64,
    w2: f64,
}
static mut NODES: [Node; STEPS] = [Node { base1: 0.0, base2: 0.0, base_end: 0.0, inv1: 0.0, inv2: 0.0, w1: 0.0, w2: 0.0 }; STEPS];
static mut Z_LATE: [f64; LATE + 1] = [0.0; LATE + 1];
static mut LN_Z: [f64; LATE + 1] = [0.0; LATE + 1];
static mut START_ETA: f64 = 0.0;
static mut START_MOMENTS: [f64; 4] = [0.0; 4];
/// Weights of the comoving distance steps for the line-of-sight distance of each BAO point.
static mut RADIAL: [[f64; LATE]; BAO] = [[0.0; LATE]; BAO];
static mut Z_AT: [(usize, f64); BAO] = [(0, 0.0); BAO];

const T1: f64 = 0.5 - 0.288_675_134_594_812_9;
const T2: f64 = 0.5 + 0.288_675_134_594_812_9;

fn matter(a: f64) -> f64 {
    (1.0 + A_EQ / a) / (a * a * a)
}

fn volume(eta: f64, m: &[f64; 4]) -> f64 {
    4.0 * PI / 3.0 * (eta * eta * eta * m[0] - 3.0 * eta * eta * m[1] + 3.0 * eta * m[2] - m[3])
}

/// Result of one history: comoving distance to the nodes, H today, x at the nodes.
#[derive(Clone, Copy)]
struct History {
    distance: [f64; LATE + 1],
    e_today: f64,
    x: [f64; LATE + 1],
    /// Last node before H^2 turned negative; -1 if the history reaches today, LATE + 1 if it ended before the late grid.
    crash: i32,
}
const NO_HISTORY: History = History { distance: [0.0; LATE + 1], e_today: 1.0, x: [0.0; LATE + 1], crash: -1 };

/// Everything a history carries from one step to the next.
#[derive(Clone, Copy)]
struct State {
    eta: f64,
    m: [f64; 4],
    vol: f64,
    walk: f64,
    x: f64,
}

fn begin(beta: f64, x0: f64, normal: f64) -> State {
    let (eta, m) = unsafe { (START_ETA, START_MOMENTS) };
    let vol = volume(eta, &m);
    let walk = sqrt(vol) * normal;
    State { eta, m, vol, walk, x: x0 + beta * walk / vol }
}

/// One step in ln a. False if H^2 turns negative.
#[inline(always)]
fn advance(s: &mut State, node: &Node, beta: f64, x0: f64, normal: f64) -> bool {
    let (r1, r2) = (node.base1 + s.x, node.base2 + s.x);
    if !(r1 > 0.0 && r2 > 0.0 && node.base_end + s.x > 0.0) {
        return false;
    }
    let roots = f64x2_div(f64x2(node.inv1, node.inv2), f64x2_sqrt(f64x2(r1, r2)));
    let (f1, f2) = (f64x2_extract_lane::<0>(roots), f64x2_extract_lane::<1>(roots));
    let slope = (f2 - f1) / (STEP * (T2 - T1));
    let f0 = f1 - slope * STEP * T1;
    let eta1 = s.eta + f0 * STEP * T1 + slope * (STEP * T1) * (STEP * T1) / 2.0;
    let eta2 = s.eta + f0 * STEP * T2 + slope * (STEP * T2) * (STEP * T2) / 2.0;
    let (w1, w2) = (node.w1 * f1, node.w2 * f2);
    s.m[0] += w1 + w2;
    s.m[1] += w1 * eta1 + w2 * eta2;
    s.m[2] += w1 * eta1 * eta1 + w2 * eta2 * eta2;
    s.m[3] += w1 * eta1 * eta1 * eta1 + w2 * eta2 * eta2 * eta2;
    s.eta += STEP / 2.0 * (f1 + f2);
    let new_vol = volume(s.eta, &s.m).max(s.vol);
    s.walk += sqrt(new_vol - s.vol) * normal;
    s.vol = new_vol;
    s.x = x0 + beta * s.walk / s.vol;
    true
}

fn simulate(alpha: f64, x0: f64, normals: &[f32; NORMALS], out: &mut History) {
    let beta = 8.0 * PI * alpha / 3.0;
    let mut s = begin(beta, x0, normals[0] as f64);
    let nodes = unsafe { &NODES };
    out.crash = -1;
    for i in 0..STEPS {
        let left = STEPS - i;
        let k = left.div_ceil(PER_NODE);
        if k <= LATE && left % PER_NODE == 0 {
            out.distance[k] = s.eta;
            out.x[k] = s.x;
        } else if left == PER_NODE / 2 {
            out.distance[0] = s.eta;
        }
        if !advance(&mut s, &nodes[i], beta, x0, normals[i + 1] as f64) {
            out.crash = k.min(LATE + 1) as i32;
            return;
        }
    }
    let e2 = 1.0 + A_EQ + s.x;
    out.x[0] = s.x;
    if e2 <= 0.0 {
        out.crash = 0;
        return;
    }
    out.e_today = sqrt(e2);
    for k in 0..=LATE {
        out.distance[k] = s.eta - out.distance[k];
    }
}

/// The same outputs for a constant Lambda.
fn constant(omega_m: f64, out: &mut History) {
    const T: [f64; 4] = [0.183_434_642_495_649_8, 0.525_532_409_916_329, 0.796_666_477_413_626_7, 0.960_289_856_497_536_2];
    const W: [f64; 4] = [0.362_683_783_378_362, 0.313_706_645_877_887_3, 0.222_381_034_453_374_48, 0.101_228_536_290_376_26];
    let x = 1.0 / omega_m - 1.0 - A_EQ;
    out.crash = -1;
    out.x = [x; LATE + 1];
    out.e_today = sqrt(1.0 + A_EQ + x);
    // Distance covered between the scale factors middle * exp(-half) and middle * exp(half).
    let piece = |middle: f64, half: f64, shift: &[f64; 4]| {
        let mut sum = 0.0;
        for i in 0..4 {
            for a in [middle * shift[i], middle / shift[i]] {
                sum += W[i] / (a * sqrt(matter(a) + x));
            }
        }
        half * sum
    };
    let shifts = |half: f64| T.map(|t| exp(-half * t));
    let (between, whole, quarter) = (exp(-NODE), shifts(NODE / 2.0), shifts(NODE / 4.0));
    out.distance[0] = piece(exp(-NODE / 4.0), NODE / 4.0, &quarter);
    out.distance[1] = out.distance[0] + piece(exp(-NODE * 0.75), NODE / 4.0, &quarter);
    let mut middle = exp(-NODE * 1.5);
    for k in 1..LATE {
        out.distance[k + 1] = out.distance[k] + piece(middle, NODE / 2.0, &whole);
        middle *= between;
    }
}

/* Likelihood */

#[derive(Clone, Copy)]
struct Fit {
    chi2_bao: f64,
    chi2_sn: f64,
    /// Logarithm of the likelihood, with both distance scales integrated out.
    ln_l: f64,
    /// Best BAO scale c/(H_m r_d) and best supernova offset.
    scale: f64,
    offset: f64,
    model: [f64; BAO],
    ln_ratio: [f64; SN + 1],
}
const NO_FIT: Fit = Fit { chi2_bao: 0.0, chi2_sn: 0.0, ln_l: 0.0, scale: 0.0, offset: 0.0, model: [0.0; BAO], ln_ratio: [0.0; SN + 1] };

fn compare(h: &History, fit: &mut Fit) {
    let d = unsafe { &DATA };
    for k in 0..=SN {
        fit.ln_ratio[k] = ln(h.distance[k]) - unsafe { LN_Z[k] };
    }
    for j in 0..BAO {
        let (i, w) = unsafe { Z_AT[j] };
        let transverse = |z: f64| z * exp(fit.ln_ratio[i] * (1.0 - w) + fit.ln_ratio[i + 1] * w);
        let radial = || {
            let weights = unsafe { &RADIAL[j] };
            let mut sum = 0.0;
            for k in 0..LATE {
                sum += (h.distance[k + 1] - h.distance[k]) * weights[k];
            }
            sum
        };
        fit.model[j] = match d.kind[j] as u32 {
            0 => {
                let t = transverse(d.z[j]);
                cbrt(d.z[j] * t * t * radial())
            }
            1 => transverse(d.z[j]),
            _ => radial(),
        };
    }
    let (mut quadratic, mut linear, mut total) = (0.0, 0.0, 0.0);
    for i in 0..BAO {
        for j in 0..BAO {
            let c = d.inverse[i][j];
            if c != 0.0 {
                quadratic += fit.model[i] * c * fit.model[j];
                linear += fit.model[i] * c * d.value[j];
                total += d.value[i] * c * d.value[j];
            }
        }
    }
    fit.scale = linear / quadratic;
    fit.chi2_bao = total - linear * linear / quadratic;

    let (mut sum, mut shift, mut n) = (0.0, 0.0, 0);
    for i in 0..SN {
        let mut row = 0.5 * d.sn_matrix[n] * fit.ln_ratio[i];
        for (c, r) in d.sn_matrix[n + 1..n + SN - i].iter().zip(&fit.ln_ratio[i + 1..SN]) {
            row += c * r;
        }
        n += SN - i;
        sum += 2.0 * fit.ln_ratio[i] * (row - d.sn_vector[i]);
        shift += d.offset_vector[i] * fit.ln_ratio[i];
    }
    fit.chi2_sn = sum + d.sn_constant;
    fit.offset = (d.offset_constant - shift) / d.offset_weight;
    fit.ln_l = -0.5 * (fit.chi2_bao + fit.chi2_sn) - 0.5 * ln(quadratic) - ln(fit.scale);
}

/* Drawn histories. The last SLOTS are kept, and the best one so far in slot BEST. */

const SLOTS: usize = 48;
const BEST: usize = SLOTS;
const LEVELS: usize = 56;
#[derive(Clone, Copy)]
struct Drawn {
    history: History,
    fit: Fit,
    number: u32,
}
static mut KEPT: [Drawn; SLOTS + 1] = [Drawn { history: NO_HISTORY, fit: NO_FIT, number: 0 }; SLOTS + 1];
static mut REFERENCE: Drawn = Drawn { history: NO_HISTORY, fit: NO_FIT, number: 0 };
static mut DRAWN: u32 = 0;
static mut COMPLETED: u32 = 0;
/// Histories by log10 of the chi^2 excess over the best constant, 8 per decade from 1; the first also holds everything below 1.
static mut HISTOGRAM: [u32; LEVELS] = [0; LEVELS];
static mut BETTER: u32 = 0;
static mut INPUT: [f32; NORMALS] = [0.0; NORMALS];
static mut CURVE: [f64; 2 * (SN + 1)] = [0.0; 2 * (SN + 1)];

fn excess(fit: &Fit) -> f64 {
    let best = unsafe { &REFERENCE.fit };
    fit.chi2_bao + fit.chi2_sn - best.chi2_bao - best.chi2_sn
}

fn keep(alpha: f64, x0: f64) -> usize {
    unsafe {
        let slot = DRAWN as usize % SLOTS;
        DRAWN += 1;
        let drawn = &mut KEPT[slot];
        drawn.number = DRAWN;
        simulate(alpha, x0, &INPUT, &mut drawn.history);
        if drawn.history.crash < 0 {
            COMPLETED += 1;
            compare(&drawn.history, &mut drawn.fit);
            let e = excess(&drawn.fit);
            if e < 0.0 {
                BETTER += 1;
            }
            let level = if e > 1.0 { (ln(e) / LN10 * 8.0) as usize } else { 0 };
            HISTOGRAM[level.min(LEVELS - 1)] += 1;
            if KEPT[BEST].number == 0 || e < excess(&KEPT[BEST].fit) {
                KEPT[BEST] = KEPT[slot];
            }
        }
        slot
    }
}

fn kept(slot: u32) -> &'static Drawn {
    unsafe { KEPT.get(slot as usize).unwrap_or(&REFERENCE) }
}

/// Clears everything drawn so far.
#[unsafe(no_mangle)]
pub extern "C" fn reset(seed: u32) {
    unsafe {
        RNG.seed(seed);
        DRAWN = 0;
        COMPLETED = 0;
        BETTER = 0;
        HISTOGRAM = [0; LEVELS];
        for d in KEPT.iter_mut() {
            d.number = 0;
        }
    }
}

/// Draws `n` histories; returns the slot of the last one.
#[unsafe(no_mangle)]
pub extern "C" fn draw(alpha: f64, x0: f64, n: u32) -> u32 {
    let mut slot = 0;
    for _ in 0..n {
        for v in unsafe { INPUT.iter_mut() } {
            *v = unsafe { RNG.normal() } as f32;
        }
        slot = keep(alpha, x0);
    }
    slot as u32
}

/// The history that belongs to the numbers in `input_ptr`.
#[unsafe(no_mangle)]
pub extern "C" fn evaluate(alpha: f64, x0: f64) -> u32 {
    keep(alpha, x0) as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn input_ptr() -> *mut f32 {
    unsafe { INPUT.as_mut_ptr() }
}
/// 0 drawn, 1 completed, 2 better than the best constant.
#[unsafe(no_mangle)]
pub extern "C" fn tally(which: u32) -> u32 {
    unsafe { [DRAWN, COMPLETED, BETTER][which as usize % 3] }
}
#[unsafe(no_mangle)]
pub extern "C" fn histogram_ptr() -> *const u32 {
    unsafe { HISTOGRAM.as_ptr() }
}
/// Any slot number beyond the kept ones means the best constant.
#[unsafe(no_mangle)]
pub extern "C" fn number_of(slot: u32) -> u32 {
    kept(slot).number
}
#[unsafe(no_mangle)]
pub extern "C" fn crash_of(slot: u32) -> i32 {
    kept(slot).history.crash
}
/// x at the nodes, index 0 is today; before a crash only the entries above `crash_of` are set.
#[unsafe(no_mangle)]
pub extern "C" fn x_ptr(slot: u32) -> *const f64 {
    kept(slot).history.x.as_ptr()
}
/// 0 chi^2 BAO, 1 chi^2 supernovae, 2 excess over the best constant, 3 ln L, 4 H today in units of H_m, 5 distance to node 60.
#[unsafe(no_mangle)]
pub extern "C" fn fit_of(slot: u32, which: u32) -> f64 {
    let d = kept(slot);
    [d.fit.chi2_bao, d.fit.chi2_sn, excess(&d.fit), d.fit.ln_l, d.history.e_today, d.history.distance[60]][which as usize % 6]
}
/// Differences from the best constant at the nodes, each model at its own best scale:
/// 62 supernova magnitudes, then 62 ratios of transverse BAO distances minus 1.
#[unsafe(no_mangle)]
pub extern "C" fn curve(slot: u32) -> *const f64 {
    let (d, r) = (kept(slot), unsafe { &REFERENCE });
    let out = unsafe { &mut CURVE };
    for k in 0..=SN {
        let difference = d.fit.ln_ratio[k] - r.fit.ln_ratio[k];
        out[k] = 5.0 / LN10 * difference + d.fit.offset - r.fit.offset;
        out[SN + 1 + k] = d.fit.scale / r.fit.scale * exp(difference) - 1.0;
    }
    out.as_ptr()
}
/// Prediction for BAO point `j` over that of the best constant, minus 1.
#[unsafe(no_mangle)]
pub extern "C" fn bao_model(slot: u32, j: u32) -> f64 {
    let (d, r) = (kept(slot), unsafe { &REFERENCE });
    d.fit.scale * d.fit.model[j as usize] / (r.fit.scale * r.fit.model[j as usize]) - 1.0
}
/// BAO point `j`: 0 redshift, 1 kind (0 D_V, 1 D_M, 2 D_H), 2 measured over best constant minus 1, 3 its error.
#[unsafe(no_mangle)]
pub extern "C" fn bao_data(j: u32, which: u32) -> f64 {
    let (d, r, j) = (unsafe { &DATA }, unsafe { &REFERENCE }, j as usize);
    let model = r.fit.scale * r.fit.model[j];
    [d.z[j], d.kind[j], d.value[j] / model - 1.0, d.error[j] / model][which as usize % 4]
}
/// Supernova bin `j`: 0 redshift, 1 magnitude minus the best constant, 2 its error.
#[unsafe(no_mangle)]
pub extern "C" fn sn_data(j: u32, which: u32) -> f64 {
    let (d, j) = (unsafe { &DATA }, j as usize);
    [d.bin_z[j], d.bin_value[j], d.bin_error[j]][which as usize % 3]
}

/* Evidence of a constant: Omega_m uniform on [0.01, 1]. The likelihood is negligible outside [0.2, 0.42]. */

static mut CONSTANT: [f64; 2] = [0.0; 2];

fn evidence_of_constant() {
    const N: usize = 881;
    const BY: f64 = 0.22 / (N - 1) as f64;
    let mut h = NO_HISTORY;
    let mut fit = NO_FIT;
    let top = unsafe { REFERENCE.fit.ln_l };
    let (mut sum, mut mean) = (0.0, 0.0);
    for i in 0..N {
        let omega = 0.2 + BY * i as f64;
        constant(omega, &mut h);
        compare(&h, &mut fit);
        let w = exp(fit.ln_l - top);
        sum += w;
        mean += w * omega;
    }
    unsafe { CONSTANT = [ln(sum * BY / 0.99) + top, mean / sum] };
}

/// The best constant: 0 ln Z, 1 mean of Omega_m, 2 Omega_m with the smallest chi^2.
#[unsafe(no_mangle)]
pub extern "C" fn constant_of(which: u32) -> f64 {
    unsafe { [CONSTANT[0], CONSTANT[1], DATA.best_omega][which as usize % 3] }
}

/* Evidence of the noise at one alpha: tempered sequential Monte Carlo over the random numbers themselves */

const PARTICLES: usize = 1000;
const MOVES: usize = 12;
/// Noise since redshift 3.
const RECENT: usize = 138;
/// Stops looking for completed histories after this many.
const MOST_TRIES: u32 = 400_000;

struct Sampler {
    phase: u32, // 0 idle, 1 collecting completed histories, 2 moving, 3 done, 4 too few completed
    alpha: f64,
    filled: usize,
    tried: u32,
    found: u32,
    temperature: f64,
    ln_z: f64,
    scale: f64,
    step: f64,
    at: usize,
    round: usize,
    accepted: u32,
}
static mut SMC: Sampler = Sampler { phase: 0, alpha: 0.0, filled: 0, tried: 0, found: 0, temperature: 0.0, ln_z: 0.0, scale: 0.5, step: 0.0, at: 0, round: 0, accepted: 0 };
static mut PARTICLE: [[f32; NORMALS]; PARTICLES] = [[0.0; NORMALS]; PARTICLES];
static mut RESAMPLED: [[f32; NORMALS]; PARTICLES] = [[0.0; NORMALS]; PARTICLES];
static mut LN_L: [f64; PARTICLES] = [0.0; PARTICLES];
static mut RESAMPLED_LN_L: [f64; PARTICLES] = [0.0; PARTICLES];
static mut WEIGHT: [f64; PARTICLES] = [0.0; PARTICLES];
static mut PROPOSAL: [f32; NORMALS] = [0.0; NORMALS];
static mut SMC_RNG: Random = Random([1, 2, 3, 4]);
static mut WORK: Drawn = Drawn { history: NO_HISTORY, fit: NO_FIT, number: 0 };

fn ln_likelihood(alpha: f64, normals: &[f32; NORMALS]) -> f64 {
    let work = unsafe { &mut WORK };
    simulate(alpha, 0.0, normals, &mut work.history);
    if work.history.crash >= 0 {
        return f64::NEG_INFINITY;
    }
    compare(&work.history, &mut work.fit);
    work.fit.ln_l
}

/// Fills the weights for a rise `delta` of the temperature; returns the effective share of particles and the largest ln L.
fn weigh(delta: f64) -> (f64, f64) {
    let (values, weights) = unsafe { (&LN_L, &mut WEIGHT) };
    let mut top = f64::NEG_INFINITY;
    for v in values {
        top = top.max(*v);
    }
    let (mut sum, mut squares) = (0.0, 0.0);
    for (w, v) in weights.iter_mut().zip(values) {
        *w = exp(delta * (v - top));
        sum += *w;
        squares += *w * *w;
    }
    (sum * sum / squares / PARTICLES as f64, top)
}

fn heat() {
    let (s, rng) = unsafe { (&mut SMC, &mut SMC_RNG) };
    let mut delta = 1.0 - s.temperature;
    if weigh(delta).0 < 0.5 {
        let (mut low, mut high) = (0.0, delta);
        for _ in 0..40 {
            let middle = (low + high) / 2.0;
            if weigh(middle).0 > 0.5 { low = middle } else { high = middle }
        }
        delta = low;
    }
    let top = weigh(delta).1;
    let weights = unsafe { &WEIGHT };
    let sum: f64 = weights.iter().sum();
    s.ln_z += ln(sum / PARTICLES as f64) + delta * top;
    s.temperature = if 1.0 - s.temperature - delta < 1e-12 { 1.0 } else { s.temperature + delta };
    let first = rng.uniform();
    let (mut reached, mut j) = (weights[0], 0);
    unsafe {
        for i in 0..PARTICLES {
            let position = (first + i as f64) / PARTICLES as f64 * sum;
            while reached < position && j + 1 < PARTICLES {
                j += 1;
                reached += weights[j];
            }
            RESAMPLED[i] = PARTICLE[j];
            RESAMPLED_LN_L[i] = LN_L[j];
        }
        PARTICLE = RESAMPLED;
        LN_L = RESAMPLED_LN_L;
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn evidence_start(alpha: f64, seed: u32) {
    unsafe {
        SMC_RNG.seed(seed);
        SMC = Sampler { phase: 1, alpha, filled: 0, tried: 0, found: 0, temperature: 0.0, ln_z: 0.0, scale: 0.5, step: 0.0, at: 0, round: 0, accepted: 0 };
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn evidence_stop() {
    unsafe { SMC.phase = 0 };
}

/// Works through `n` histories; returns the phase.
#[unsafe(no_mangle)]
pub extern "C" fn evidence_work(n: u32) -> u32 {
    let (s, rng) = unsafe { (&mut SMC, &mut SMC_RNG) };
    for _ in 0..n {
        match s.phase {
            1 => {
                let p = unsafe { &mut PARTICLE[s.filled] };
                for v in p.iter_mut() {
                    *v = rng.normal() as f32;
                }
                let value = ln_likelihood(s.alpha, p);
                s.tried += 1;
                if value > f64::NEG_INFINITY {
                    unsafe { LN_L[s.filled] = value };
                    s.found += 1;
                    s.filled += 1;
                    if s.filled == PARTICLES {
                        next_temperature();
                        s.phase = 2;
                    }
                } else if s.tried >= MOST_TRIES {
                    s.phase = 4;
                }
            }
            2 => {
                move_one();
                s.at += 1;
                if s.at == PARTICLES {
                    s.at = 0;
                    if s.round % 4 != 3 {
                        s.scale = (s.scale * exp(0.6 * (s.accepted as f64 / PARTICLES as f64 - 0.25))).clamp(1e-3, 1.0);
                    }
                    s.accepted = 0;
                    s.round += 1;
                    if s.round == MOVES {
                        if s.temperature >= 1.0 {
                            s.phase = 3;
                        } else {
                            next_temperature();
                        }
                    }
                    new_step();
                }
            }
            _ => return s.phase,
        }
    }
    s.phase
}

fn next_temperature() {
    let s = unsafe { &mut SMC };
    heat();
    s.round = 0;
    s.at = 0;
    new_step();
}

fn new_step() {
    let (s, rng) = unsafe { (&mut SMC, &mut SMC_RNG) };
    let base = if s.round % 4 == 3 { (3.0 * s.scale).min(1.0) } else { s.scale };
    s.step = (base * exp(0.7 * rng.normal())).min(1.0);
}

/// One preconditioned Crank-Nicolson step of particle `at`: on the noise since redshift 3, on all of it, or on the noise before.
fn move_one() {
    let (s, rng) = unsafe { (&mut SMC, &mut SMC_RNG) };
    let (state, value, proposal) = unsafe { (&mut PARTICLE[s.at], &mut LN_L[s.at], &mut PROPOSAL) };
    let (from, to) = match s.round % 4 {
        1 => (0, NORMALS),
        3 => (0, NORMALS - RECENT),
        _ => (NORMALS - RECENT, NORMALS),
    };
    *proposal = *state;
    let stay = sqrt(1.0 - s.step * s.step);
    for v in &mut proposal[from..to] {
        *v = (stay * *v as f64 + s.step * rng.normal()) as f32;
    }
    let proposed = ln_likelihood(s.alpha, proposal);
    if ln(rng.uniform()) < s.temperature * (proposed - *value) {
        *state = *proposal;
        *value = proposed;
        s.accepted += 1;
    }
}

/// 0 phase, 1 completed share, 2 temperature, 3 ln Z, 4 ln B against the constant, 5 histories tried for the start, 6 round of moves.
#[unsafe(no_mangle)]
pub extern "C" fn evidence_of(which: u32) -> f64 {
    let s = unsafe { &SMC };
    let share = if s.tried > 0 { s.found as f64 / s.tried as f64 } else { 0.0 };
    [s.phase as f64, share, s.temperature, s.ln_z, s.ln_z - unsafe { CONSTANT[0] }, s.tried as f64, s.round as f64][which as usize % 7]
}

/// `n` normal numbers: sum of their p-th powers, to test the generator.
#[unsafe(no_mangle)]
pub extern "C" fn normal_moment(n: u32, p: u32) -> f64 {
    let mut sum = 0.0;
    for _ in 0..n {
        let x = unsafe { RNG.normal() };
        let mut power = 1.0;
        for _ in 0..p {
            power *= x;
        }
        sum += power;
    }
    sum / n as f64
}

/// Tables and the best constant. Call once, before anything else.
#[unsafe(no_mangle)]
pub extern "C" fn init() {
    build_ziggurat();
    unsafe {
        DATA = core::ptr::read_unaligned(BYTES.as_ptr().cast());
        for (i, node) in NODES.iter_mut().enumerate() {
            let start = -STEP * (STEPS - i) as f64;
            let (a1, a2, a_end) = (exp(start + STEP * T1), exp(start + STEP * T2), exp(start + STEP));
            let a_end = if i == STEPS - 1 { 1.0 } else { a_end };
            let fourth = |a: f64| STEP / 2.0 * a * a * a * a;
            *node = Node { base1: matter(a1), base2: matter(a2), base_end: matter(a_end), inv1: 1.0 / a1, inv2: 1.0 / a2, w1: fourth(a1), w2: fourth(a2) };
        }
        for k in 0..=LATE {
            Z_LATE[k] = exp(NODE * if k > 0 { k as f64 } else { 0.5 }) - 1.0;
            LN_Z[k] = ln(Z_LATE[k]);
        }
        // Matter and radiation only up to A_START: trapezoidal rule on 4,001 points, as in the script.
        let eta = |i: usize| {
            let q = i as f64 / 4000.0;
            let a = q * q * A_START;
            (2.0 * (sqrt(a + A_EQ) - sqrt(A_EQ)), a * a * a * a)
        };
        let mut before = eta(0);
        for i in 1..=4000 {
            let now = eta(i);
            let (mut p, mut q) = (before.1, now.1);
            for m in START_MOMENTS.iter_mut() {
                *m += 0.5 * (now.0 - before.0) * (p + q);
                p *= before.0;
                q *= now.0;
            }
            before = now;
        }
        START_ETA = before.0;

        // The line-of-sight distance is averaged over each tracer's redshift range, relative to a constant with Omega_m = 0.3.
        constant(0.3, &mut REFERENCE.history);
        for j in 0..BAO {
            let (z, low, high) = (DATA.z[j], DATA.low[j], DATA.high[j]);
            let u = ln(1.0 + z) / NODE;
            Z_AT[j] = (u as usize, u - (u as usize) as f64);
            let mut total = 0.0;
            for k in 0..LATE {
                let overlap = (Z_LATE[k + 1].min(high) - Z_LATE[k].max(low)).max(0.0);
                RADIAL[j][k] = overlap;
                total += overlap;
            }
            let at = 1.0 + z;
            let reference = 1.0 / sqrt(at * at * at * (1.0 + A_EQ * at) + 1.0 / 0.3 - 1.0 - A_EQ);
            for k in 0..LATE {
                RADIAL[j][k] *= reference / total / (REFERENCE.history.distance[k + 1] - REFERENCE.history.distance[k]);
            }
        }
        constant(DATA.best_omega, &mut REFERENCE.history);
        compare(&REFERENCE.history, &mut REFERENCE.fit);
    }
    evidence_of_constant();
    reset(1);
}
