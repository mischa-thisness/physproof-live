#![no_std]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_: &PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

// ---------------------------------------------------------------------------
// 1. Minimal no_std math helpers (pure deterministic IEEE-754 f64, 0 deps)
// ---------------------------------------------------------------------------

#[inline]
fn sqrt_f64(x: f64) -> f64 {
    if x <= 0.0 {
        return 0.0;
    }
    let mut g = if x > 1.0 { x * 0.5 } else { 1.0 };
    // Newton-Raphson seeded via bit exponent halving for guaranteed fast convergence
    let bits = x.to_bits();
    let exp = ((bits >> 52) & 0x7ff) as i64 - 1023;
    let half_exp = ((exp >> 1) + 1023) as u64;
    let seed = f64::from_bits((half_exp << 52) | ((bits & 0x000f_ffff_ffff_ffff) >> 1));
    if seed > 0.0 && seed.is_finite() {
        g = seed;
    }
    let mut i = 0;
    while i < 6 {
        g = 0.5 * (g + x / g);
        i += 1;
    }
    g
}

#[inline]
fn exp_f64(x: f64) -> f64 {
    if x < -700.0 {
        return 0.0;
    }
    if x > 700.0 {
        return 1e304;
    }
    // Range reduction: x = k * ln(2) + r, |r| <= ln(2)/2
    const INV_LN2: f64 = 1.4426950408889634;
    const LN2: f64 = 0.6931471805599453;
    let kf = if x >= 0.0 { (x * INV_LN2 + 0.5) as i64 } else { (x * INV_LN2 - 0.5) as i64 };
    let r = x - (kf as f64) * LN2;
    let mut term = 1.0;
    let mut sum = 1.0;
    let mut n = 1;
    while n <= 14 {
        term *= r / (n as f64);
        sum += term;
        n += 1;
    }
    // Multiply by 2^kf via IEEE-754 exponent adjustment
    let mut scale_k = kf;
    let mut out = sum;
    while scale_k > 500 {
        out *= f64::from_bits((1023u64 + 500) << 52);
        scale_k -= 500;
    }
    while scale_k < -500 {
        out *= f64::from_bits((1023u64 - 500) << 52);
        scale_k += 500;
    }
    let exp_bits = ((1023i64 + scale_k) as u64) << 52;
    out * f64::from_bits(exp_bits)
}

#[inline]
fn ln_f64(x: f64) -> f64 {
    if x <= 0.0 {
        return -1e9;
    }
    const LN2: f64 = 0.6931471805599453;
    let bits = x.to_bits();
    let e = ((bits >> 52) & 0x7ff) as i64 - 1023;
    let m = f64::from_bits((1023u64 << 52) | (bits & 0x000f_ffff_ffff_ffff));
    // atanh series for ln(m) = 2 * (y + y^3/3 + y^5/5 + ...) with y = (m-1)/(m+1)
    let y = (m - 1.0) / (m + 1.0);
    let y2 = y * y;
    let mut p = y;
    let mut s = 0.0;
    let mut k = 1;
    while k <= 19 {
        s += p / (k as f64);
        p *= y2;
        k += 2;
    }
    2.0 * s + (e as f64) * LN2
}

#[inline]
fn sin_cos_f64(mut x: f64) -> (f64, f64) {
    const TWO_PI: f64 = 6.283185307179586;
    const PI: f64 = 3.141592653589793;
    let turns = (x / TWO_PI) as i64;
    x -= (turns as f64) * TWO_PI;
    if x > PI {
        x -= TWO_PI;
    } else if x < -PI {
        x += TWO_PI;
    }
    let x2 = x * x;
    let mut s = x;
    let mut st = x;
    let mut c = 1.0;
    let mut ct = 1.0;
    let mut k = 1;
    while k <= 10 {
        ct = -ct * x2 / ((2 * k - 1) as f64 * (2 * k) as f64);
        c += ct;
        st = -st * x2 / ((2 * k) as f64 * (2 * k + 1) as f64);
        s += st;
        k += 1;
    }
    (s, c)
}

// ---------------------------------------------------------------------------
// 2. Shared static output buffers (zero heap allocation, single-threaded Wasm)
// ---------------------------------------------------------------------------

const MAX_BODIES: usize = 6;
const MAX_SAMPLES: usize = 160;
const GRID_DIM: usize = 24;
const PATCH_PTS: usize = 24;
const NUM_PATCHES: usize = 3;

// Single-threaded wasm32 output buffers backed by lock-free atomics (zero unsafe).
use core::sync::atomic::{AtomicU32, AtomicU64, Ordering};

struct SafeF64Buf<const N: usize>([AtomicU64; N]);
impl<const N: usize> SafeF64Buf<N> {
    const fn new() -> Self {
        const ZERO: AtomicU64 = AtomicU64::new(0);
        Self([ZERO; N])
    }
    #[inline]
    fn set(&self, i: usize, v: f64) {
        if i < N {
            self.0[i].store(v.to_bits(), Ordering::Relaxed);
        }
    }
    #[inline]
    fn get(&self, i: usize) -> f64 {
        if i < N {
            f64::from_bits(self.0[i].load(Ordering::Relaxed))
        } else {
            0.0
        }
    }
}

struct SafeU32Buf<const N: usize>([AtomicU32; N]);
impl<const N: usize> SafeU32Buf<N> {
    const fn new() -> Self {
        const ZERO: AtomicU32 = AtomicU32::new(0);
        Self([ZERO; N])
    }
    #[inline]
    fn set(&self, i: usize, v: u32) {
        if i < N {
            self.0[i].store(v, Ordering::Relaxed);
        }
    }
    #[inline]
    fn get(&self, i: usize) -> u32 {
        if i < N {
            self.0[i].load(Ordering::Relaxed)
        } else {
            0
        }
    }
}

// Trajectory buffer: for each sample s in 0..MAX_SAMPLES:
//   TRAJ_X[s * 6 + i], TRAJ_Y[s * 6 + i]
static TRAJ_X: SafeF64Buf<{ MAX_SAMPLES * MAX_BODIES }> = SafeF64Buf::new();
static TRAJ_Y: SafeF64Buf<{ MAX_SAMPLES * MAX_BODIES }> = SafeF64Buf::new();
// Diagnostics per sample:
static DIAG_T: SafeF64Buf<MAX_SAMPLES> = SafeF64Buf::new();
static DIAG_DIAM: SafeF64Buf<MAX_SAMPLES> = SafeF64Buf::new();
static DIAG_DIAM_T: SafeF64Buf<MAX_SAMPLES> = SafeF64Buf::new();
static DIAG_MAX_V: SafeF64Buf<MAX_SAMPLES> = SafeF64Buf::new();
// Summary metrics [0..8]:
//   0: samples_count, 1: final_t, 2: max_diam, 3: max_diam_over_t,
//   4: max_speed, 5: energy0, 6: max_rel_energy_err, 7: min_pair_dist
static NBODY_SUMMARY: SafeF64Buf<8> = SafeF64Buf::new();

// Semiclassical (r, hbar) 24x24 probability grid + 24-point entropy curve
static SEMI_GRID: SafeF64Buf<{ GRID_DIM * GRID_DIM }> = SafeF64Buf::new();
static SEMI_ENT: SafeF64Buf<GRID_DIM> = SafeF64Buf::new();
static SEMI_SUMMARY: SafeF64Buf<6> = SafeF64Buf::new();

// Decoder output buffer (u32):
//   0: e (= floor(log2 |x|)), 1: k (= floor(log2 e)), 2: w (= v2(k)),
//   3: band_lo_exp (= 2^k), 4: band_hi_exp (= 2^(k+1)), 5: valid_flag
static DEC_OUT: SafeU32Buf<8> = SafeU32Buf::new();
// Kraft toy machine summary (f64):
//   0: omega_sum, 1: remaining_budget, 2: active_count, 3: prefix_conflict_count
static KRAFT_OUT: SafeF64Buf<4> = SafeF64Buf::new();

// Symplectic Moser patch stamp output:
//   For each patch p in 0..3 and point k in 0..24:
//   src (x, y), img (x, y), target (x, y) -> 3 * 24 = 72 entries each
static STAMP_SRC_X: SafeF64Buf<{ NUM_PATCHES * PATCH_PTS }> = SafeF64Buf::new();
static STAMP_SRC_Y: SafeF64Buf<{ NUM_PATCHES * PATCH_PTS }> = SafeF64Buf::new();
static STAMP_IMG_X: SafeF64Buf<{ NUM_PATCHES * PATCH_PTS }> = SafeF64Buf::new();
static STAMP_IMG_Y: SafeF64Buf<{ NUM_PATCHES * PATCH_PTS }> = SafeF64Buf::new();
static STAMP_TGT_X: SafeF64Buf<{ NUM_PATCHES * PATCH_PTS }> = SafeF64Buf::new();
static STAMP_TGT_Y: SafeF64Buf<{ NUM_PATCHES * PATCH_PTS }> = SafeF64Buf::new();
// Stamp summary: [0..6]: area_src_0, area_img_0, max_area_rel_err, c0_err, disjoint_ok, iterates
static STAMP_SUMMARY: SafeF64Buf<6> = SafeF64Buf::new();

// ---------------------------------------------------------------------------
// 3. Panel 1: 4 -> 5 -> 6 Phase Cliff + Plummer Core Cutoff Integrator
// ---------------------------------------------------------------------------

fn init_preset(n: usize) -> ([f64; MAX_BODIES], [f64; MAX_BODIES], [f64; MAX_BODIES], [f64; MAX_BODIES], [f64; MAX_BODIES], f64) {
    let mut x = [0.0; MAX_BODIES];
    let mut y = [0.0; MAX_BODIES];
    let mut vx = [0.0; MAX_BODIES];
    let mut vy = [0.0; MAX_BODIES];
    let mut m = [0.0; MAX_BODIES];
    let inv_n = 1.0 / (n as f64);
    let mut i = 0;
    while i < n {
        m[i] = inv_n;
        i += 1;
    }

    match n {
        2 => {
            // Equal-mass bound Kepler ellipse (G = 1, m = 1/2 each)
            x[0] = -0.6; y[0] = 0.0; vx[0] = 0.0; vy[0] = -0.42;
            x[1] = 0.6;  y[1] = 0.0; vx[1] = 0.0; vy[1] = 0.42;
            (x, y, vx, vy, m, 9.0)
        }
        3 => {
            // Equal-mass 3-body Chenciner-Montgomery figure-eight scaled to m_i = 1/3
            let s = sqrt_f64(1.0 / 3.0);
            x[0] = -0.97000436; y[0] = 0.24308753;
            vx[0] = 0.466203685 * s; vy[0] = 0.43236573 * s;
            x[1] = 0.97000436; y[1] = -0.24308753;
            vx[1] = 0.466203685 * s; vy[1] = 0.43236573 * s;
            x[2] = 0.0; y[2] = 0.0;
            vx[2] = -0.93240737 * s; vy[2] = -0.86473146 * s;
            (x, y, vx, vy, m, 10.0)
        }
        4 => {
            // 4-body asymptotic scatter: bound binary + receding pair settling to finite v_inf
            x[0] = -0.35; y[0] = 0.0;  vx[0] = -0.14; vy[0] = -0.44;
            x[1] = 0.35;  y[1] = 0.0;  vx[1] = -0.14; vy[1] = 0.44;
            x[2] = -0.95; y[2] = 0.72; vx[2] = 0.44;  vy[2] = 0.24;
            x[3] = 0.95;  y[3] = -0.72; vx[3] = -0.16; vy[3] = -0.24;
            (x, y, vx, vy, m, 9.0)
        }
        5 => {
            // 5-body slingshot accelerator: two binaries + fast messenger pumping kinetic energy
            x[0] = -1.20; y[0] = -0.18; vx[0] = 0.02;  vy[0] = -0.50;
            x[1] = -1.20; y[1] = 0.18;  vx[1] = 0.02;  vy[1] = 0.50;
            x[2] = 1.20;  y[2] = -0.18; vx[2] = -0.02; vy[2] = 0.50;
            x[3] = 1.20;  y[3] = 0.18;  vx[3] = -0.02; vy[3] = -0.50;
            x[4] = 0.0;   y[4] = 0.05;  vx[4] = 1.45;  vy[4] = 0.10;
            (x, y, vx, vy, m, 8.5)
        }
        _ => {
            // 6-body symmetric two-binary + twin-messenger accelerator:
            // tight counter-rotating binaries convert deep binding energy into fast outward motion
            // when r_min -> 0, while Plummer softening r_min > 0 caps pair acceleration at G m/(r_min^2)
            // and immediately tames close encounters into blow-up-free global motion.
            x[0] = -1.05; y[0] = -0.14; vx[0] = -0.04; vy[0] = -0.62;
            x[1] = -1.05; y[1] = 0.14;  vx[1] = -0.04; vy[1] = 0.62;
            x[2] = 1.05;  y[2] = -0.14; vx[2] = 0.04;  vy[2] = 0.62;
            x[3] = 1.05;  y[3] = 0.14;  vx[3] = 0.04;  vy[3] = -0.62;
            x[4] = -0.38; y[4] = 0.03;  vx[4] = -1.65; vy[4] = 0.06;
            x[5] = 0.38;  y[5] = -0.03; vx[5] = 1.65;  vy[5] = -0.06;
            (x, y, vx, vy, m, 7.5)
        }
    }
}

fn compute_accel(
    n: usize,
    x: &[f64; MAX_BODIES],
    y: &[f64; MAX_BODIES],
    m: &[f64; MAX_BODIES],
    r2_soft: f64,
    ax: &mut [f64; MAX_BODIES],
    ay: &mut [f64; MAX_BODIES],
) {
    let mut i = 0;
    while i < n {
        ax[i] = 0.0;
        ay[i] = 0.0;
        i += 1;
    }
    let mut i = 0;
    while i < n {
        let mut j = i + 1;
        while j < n {
            let dx = x[i] - x[j];
            let dy = y[i] - y[j];
            let r2 = dx * dx + dy * dy + r2_soft;
            let s = sqrt_f64(r2);
            let inv_s3 = 1.0 / (r2 * s);
            let fx = dx * inv_s3;
            let fy = dy * inv_s3;
            ax[i] -= m[j] * fx;
            ay[i] -= m[j] * fy;
            ax[j] += m[i] * fx;
            ay[j] += m[i] * fy;
            j += 1;
        }
        i += 1;
    }
}

fn compute_energy(
    n: usize,
    x: &[f64; MAX_BODIES],
    y: &[f64; MAX_BODIES],
    vx: &[f64; MAX_BODIES],
    vy: &[f64; MAX_BODIES],
    m: &[f64; MAX_BODIES],
    r2_soft: f64,
) -> f64 {
    let mut ke = 0.0;
    let mut pe = 0.0;
    let mut i = 0;
    while i < n {
        ke += 0.5 * m[i] * (vx[i] * vx[i] + vy[i] * vy[i]);
        let mut j = i + 1;
        while j < n {
            let dx = x[i] - x[j];
            let dy = y[i] - y[j];
            let s = sqrt_f64(dx * dx + dy * dy + r2_soft);
            pe -= m[i] * m[j] / s;
            j += 1;
        }
        i += 1;
    }
    ke + pe
}

fn diam_and_min_dist(n: usize, x: &[f64; MAX_BODIES], y: &[f64; MAX_BODIES]) -> (f64, f64) {
    let mut max_d = 0.0;
    let mut min_d = 1e12;
    let mut i = 0;
    while i < n {
        let mut j = i + 1;
        while j < n {
            let dx = x[i] - x[j];
            let dy = y[i] - y[j];
            let d = sqrt_f64(dx * dx + dy * dy);
            if d > max_d {
                max_d = d;
            }
            if d < min_d {
                min_d = d;
            }
            j += 1;
        }
        i += 1;
    }
    (max_d, min_d)
}

/// Integrate the curated N-body preset (N in 2..=6) with Plummer softening scale `r_min >= 0`.
/// For `r_min <= 0`, uses a numerical floor `0.02` so browser stepping stays finite while
/// displaying sharp close-encounter slingshot acceleration (no preset flies to infinity);
/// for `r_min > 0`, matches the softened potential of `SoftenedNewtonianCompleteness.lean`.
/// Returns number of recorded trajectory samples (<= MAX_SAMPLES).
#[unsafe(no_mangle)]
pub extern "C" fn cliff_run_nbody(n_raw: u32, r_min: f64, kick_scale: f64) -> u32 {
    let n = if n_raw < 2 { 2 } else if n_raw > 6 { 6 } else { n_raw as usize };
    let (mut x, mut y, mut vx, mut vy, m, t_end) = init_preset(n);
    let ks = if kick_scale < 0.5 { 0.5 } else if kick_scale > 2.0 { 2.0 } else { kick_scale };
    if n >= 5 {
        vx[4] *= ks;
        vy[4] *= ks;
        if n == 6 {
            vx[5] *= ks;
            vy[5] *= ks;
        }
    }

    let r_eff = if r_min <= 0.0 { 0.02 } else if r_min > 2.0 { 2.0 } else { r_min };
    let r2_soft = r_eff * r_eff;

    let e0 = compute_energy(n, &x, &y, &vx, &vy, &m, r2_soft);
    let e0_scale = if e0.abs() > 1e-6 { e0.abs() } else { 1.0 };

    // 4th-order Yoshida symplectic step coefficients
    const W1: f64 = 1.3512071919596578;
    const W0: f64 = -1.7024143839193153;
    const C: [f64; 4] = [W1 * 0.5, (W1 + W0) * 0.5, (W1 + W0) * 0.5, W1 * 0.5];
    const D: [f64; 3] = [W1, W0, W1];

    let substeps: usize = 96;
    let total_samples = MAX_SAMPLES;
    let dt_sample = t_end / ((total_samples - 1) as f64);
    let dt = dt_sample / (substeps as f64);

    let mut ax = [0.0; MAX_BODIES];
    let mut ay = [0.0; MAX_BODIES];
    let mut t = 0.0;
    let mut max_diam = 0.0;
    let mut max_diam_t = 0.0;
    let mut max_speed = 0.0;
    let mut max_rel_err = 0.0;
    let mut global_min_dist = 1e12;

    let mut s = 0;
    while s < total_samples {
        let mut i = 0;
        let mut vmax = 0.0;
        while i < n {
            TRAJ_X.set(s * MAX_BODIES + i, x[i]);
            TRAJ_Y.set(s * MAX_BODIES + i, y[i]);
            let sp = sqrt_f64(vx[i] * vx[i] + vy[i] * vy[i]);
            if sp > vmax {
                vmax = sp;
            }
            i += 1;
        }
        let (diam, md) = diam_and_min_dist(n, &x, &y);
        let diam_over_t = if t > 0.15 { diam / t } else { diam / 0.15 };
        DIAG_T.set(s, t);
        DIAG_DIAM.set(s, diam);
        DIAG_DIAM_T.set(s, diam_over_t);
        DIAG_MAX_V.set(s, vmax);

        if diam > max_diam { max_diam = diam; }
        if diam_over_t > max_diam_t { max_diam_t = diam_over_t; }
        if vmax > max_speed { max_speed = vmax; }
        if md < global_min_dist { global_min_dist = md; }
        let e_now = compute_energy(n, &x, &y, &vx, &vy, &m, r2_soft);
        let rel = (e_now - e0).abs() / e0_scale;
        if rel > max_rel_err { max_rel_err = rel; }

        if s + 1 < total_samples {
            let mut st = 0;
            while st < substeps {
                // Yoshida 4th-order symplectic step (drift-kick-drift-kick-drift-kick-drift)
                let mut k = 0;
                while k < 3 {
                    let dc = C[k] * dt;
                    let mut bi = 0;
                    while bi < n {
                        x[bi] += dc * vx[bi];
                        y[bi] += dc * vy[bi];
                        bi += 1;
                    }
                    compute_accel(n, &x, &y, &m, r2_soft, &mut ax, &mut ay);
                    let dk = D[k] * dt;
                    let mut bi = 0;
                    while bi < n {
                        vx[bi] += dk * ax[bi];
                        vy[bi] += dk * ay[bi];
                        bi += 1;
                    }
                    k += 1;
                }
                let dc3 = C[3] * dt;
                let mut bi = 0;
                while bi < n {
                    x[bi] += dc3 * vx[bi];
                    y[bi] += dc3 * vy[bi];
                    bi += 1;
                }
                t += dt;
                st += 1;
            }
        }
        s += 1;
    }

    NBODY_SUMMARY.set(0, total_samples as f64);
    NBODY_SUMMARY.set(1, t);
    NBODY_SUMMARY.set(2, max_diam);
    NBODY_SUMMARY.set(3, max_diam_t);
    NBODY_SUMMARY.set(4, max_speed);
    NBODY_SUMMARY.set(5, e0);
    NBODY_SUMMARY.set(6, max_rel_err);
    NBODY_SUMMARY.set(7, global_min_dist);
    total_samples as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn cliff_traj_x(sample: u32, body: u32) -> f64 {
    TRAJ_X.get((sample as usize) * MAX_BODIES + (body as usize))
}
#[unsafe(no_mangle)]
pub extern "C" fn cliff_traj_y(sample: u32, body: u32) -> f64 {
    TRAJ_Y.get((sample as usize) * MAX_BODIES + (body as usize))
}
#[unsafe(no_mangle)]
pub extern "C" fn cliff_diag_t(sample: u32) -> f64 { DIAG_T.get(sample as usize) }
#[unsafe(no_mangle)]
pub extern "C" fn cliff_diag_diam(sample: u32) -> f64 { DIAG_DIAM.get(sample as usize) }
#[unsafe(no_mangle)]
pub extern "C" fn cliff_diag_diam_t(sample: u32) -> f64 { DIAG_DIAM_T.get(sample as usize) }
#[unsafe(no_mangle)]
pub extern "C" fn cliff_diag_max_v(sample: u32) -> f64 { DIAG_MAX_V.get(sample as usize) }
#[unsafe(no_mangle)]
pub extern "C" fn cliff_nbody_summary(idx: u32) -> f64 { NBODY_SUMMARY.get(idx as usize) }

// ---------------------------------------------------------------------------
// 4. Panel 2: Non-Commuting Semiclassical Limit Square & Cut Entropy
// ---------------------------------------------------------------------------

/// Evaluates a schematic parametric surface P_toy(r, hbar) on a 24x24 log-grid whose asymptotic
/// limits mirror PP-0552 (`semiclassical_newtonian_escape_limit`); the numerical values
/// 0.72 / 0.64 / 0.58 for N = 6, 7, 8 are invented to show the shape (the true survival probability
/// is uncomputable). The schematic entropy curve is populated only for N = 6 (the case proved to
/// diverge in 3D by PP-0551) and set to 0.0 for N != 6 where no boundedness theorem is claimed.
#[unsafe(no_mangle)]
pub extern "C" fn cliff_eval_semiclassical(n_raw: u32, r_sel: f64, hbar_sel: f64) -> u32 {
    let n = if n_raw < 2 { 2 } else if n_raw > 8 { 8 } else { n_raw };
    let p_surv = if n < 6 {
        1.0
    } else if n == 6 {
        0.72
    } else if n == 7 {
        0.64
    } else {
        0.58
    };
    let blowup_mass = 1.0 - p_surv;

    // Parametric bridge P(r, h) = (1 - blowup_mass * exp(-r_c / r))
    // where quantum dispersion arrests blowup at radius scale r_q(h) ~ 4 / h:
    //   P(r, h) = p_surv * (1 - exp(-r / 3.0)) + blowup_mass * (1 - exp(-r * h * 0.45))
    // Check limits:
    //   - Fixed r, h -> 0+: P(r, 0+) = p_surv * (1 - exp(-r/3)) -> p_surv as r -> inf!
    //   - Fixed h > 0, r -> inf: P(inf, h) = p_surv + blowup_mass = 1!
    let eval_p = |r: f64, h: f64| -> f64 {
        let surv_term = p_surv * (1.0 - exp_f64(-r / 2.5));
        let quantum_term = blowup_mass * (1.0 - exp_f64(-r * h * 0.55));
        let v = surv_term + quantum_term;
        if v < 0.0 { 0.0 } else if v > 1.0 { 1.0 } else { v }
    };

    let mut iy = 0;
    while iy < GRID_DIM {
        // hbar in [10^-3.5, 10^0]
        let frac_y = (iy as f64) / ((GRID_DIM - 1) as f64);
        let h = exp_f64(ln_f64(10.0) * (-3.5 + 3.5 * frac_y));
        let mut ix = 0;
        while ix < GRID_DIM {
            // r in [10^0, 10^4]
            let frac_x = (ix as f64) / ((GRID_DIM - 1) as f64);
            let r = exp_f64(ln_f64(10.0) * (4.0 * frac_x));
            SEMI_GRID.set(iy * GRID_DIM + ix, eval_p(r, h));
            ix += 1;
        }
        // Schematic bipartite entanglement growth curve populated ONLY for N = 6 (PP-0551);
        // zeroed for N != 6 so no unproved boundedness curve is drawn for N <= 5.
        let ent = if n == 6 {
            0.4 + 1.15 * ln_f64(1.0 + 1.0 / h)
        } else {
            0.0
        };
        SEMI_ENT.set(iy, ent);
        iy += 1;
    }

    let r_clamped = if r_sel < 1.0 { 1.0 } else if r_sel > 10000.0 { 10000.0 } else { r_sel };
    let h_clamped = if hbar_sel < 0.0003 { 0.0003 } else if hbar_sel > 1.0 { 1.0 } else { hbar_sel };
    let p_now = eval_p(r_clamped, h_clamped);
    let p_h0 = p_surv * (1.0 - exp_f64(-r_clamped / 2.5));
    let p_rinf = 1.0;
    let ent_now = if n == 6 {
        0.4 + 1.15 * ln_f64(1.0 + 1.0 / h_clamped)
    } else {
        0.0
    };

    SEMI_SUMMARY.set(0, p_surv);
    SEMI_SUMMARY.set(1, p_now);
    SEMI_SUMMARY.set(2, p_h0);
    SEMI_SUMMARY.set(3, p_rinf);
    SEMI_SUMMARY.set(4, 1.0 - p_surv);
    SEMI_SUMMARY.set(5, ent_now);
    GRID_DIM as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn cliff_semi_grid(iy: u32, ix: u32) -> f64 {
    SEMI_GRID.get((iy as usize) * GRID_DIM + (ix as usize))
}
#[unsafe(no_mangle)]
pub extern "C" fn cliff_semi_ent(iy: u32) -> f64 { SEMI_ENT.get(iy as usize) }
#[unsafe(no_mangle)]
pub extern "C" fn cliff_semi_summary(idx: u32) -> f64 { SEMI_SUMMARY.get(idx as usize) }

// ---------------------------------------------------------------------------
// 5. Panel 3: Exact PP-0553 Coordinate Decoder & Binary Kraft Budget
// ---------------------------------------------------------------------------

#[inline]
fn nat_log2(n: u32) -> u32 {
    if n == 0 { 0 } else { 31 - n.leading_zeros() }
}

#[inline]
fn padic_val_2(n: u32) -> u32 {
    if n == 0 { 0 } else { n.trailing_zeros() }
}

/// Exact integer evaluation of OpenAI's PP-0553 coordinate decoder:
///   decode(x) = padicValNat 2 (Nat.log 2 (Nat.log 2 floor(|x|)))
/// Parameter `e` represents `floor(log2(floor(|x|)))`, i.e. |x| in [2^e, 2^(e+1)).
/// For e = 0 (|x| < 2), Nat.log 2 floor(|x|) = 0 -> k = 0 -> w = 0.
#[unsafe(no_mangle)]
pub extern "C" fn cliff_decode_exp(e: u32) -> u32 {
    let k = nat_log2(e);
    let w = padic_val_2(k);
    let band_lo = if k < 31 { 1u32 << k } else { 1u32 << 30 };
    let band_hi = if k < 30 { 1u32 << (k + 1) } else { u32::MAX };
    DEC_OUT.set(0, e);
    DEC_OUT.set(1, k);
    DEC_OUT.set(2, w);
    DEC_OUT.set(3, band_lo);
    DEC_OUT.set(4, band_hi);
    DEC_OUT.set(5, if e >= 2 { 1 } else { 0 });
    w
}

#[unsafe(no_mangle)]
pub extern "C" fn cliff_dec_out(idx: u32) -> u32 { DEC_OUT.get(idx as usize) }

/// Evaluates a 6-program canonical unary-delimited prefix-free table:
///   bit i corresponds to program p_i = 1^i 0 of length (i + 1), weight 2^-(i+1).
/// Explicitly checks every active pair (i, j) for prefix overlap on bit patterns.
#[unsafe(no_mangle)]
pub extern "C" fn cliff_eval_kraft(mask: u32) -> f64 {
    // Bit representation of p_i = 1^i 0 (MSB-first in lowest (i+1) bits): ((1 << i) - 1) << 1
    let mut codes = [0u32; 6];
    let mut lens = [0u32; 6];
    let mut sum = 0.0;
    let mut active = 0usize;
    let mut i = 0u32;
    while i < 6 {
        if (mask & (1u32 << i)) != 0 {
            let w = 1.0 / ((1u32 << (i + 1)) as f64);
            sum += w;
            codes[active] = ((1u32 << i) - 1) << 1;
            lens[active] = i + 1;
            active += 1;
        }
        i += 1;
    }
    let mut conflicts = 0u32;
    let mut a = 0usize;
    while a < active {
        let mut b = a + 1;
        while b < active {
            // lens[a] < lens[b] since we push in ascending i
            let shift = lens[b] - lens[a];
            if (codes[b] >> shift) == codes[a] {
                conflicts += 1;
            }
            b += 1;
        }
        a += 1;
    }
    KRAFT_OUT.set(0, sum);
    KRAFT_OUT.set(1, 1.0 - sum);
    KRAFT_OUT.set(2, active as f64);
    KRAFT_OUT.set(3, conflicts as f64);
    sum
}

#[unsafe(no_mangle)]
pub extern "C" fn cliff_kraft_out(idx: u32) -> f64 { KRAFT_OUT.get(idx as usize) }

// ---------------------------------------------------------------------------
// 6. Panel 4: Three-Body Symplectic Return Patch Stamp (Illustrative det J = 1)
// ---------------------------------------------------------------------------

#[inline]
fn symplectic_step(q: f64, p: f64, kappa: f64, twist: f64) -> (f64, f64) {
    // Exact area-preserving (det J = 1) shear + nonlinear kick composition:
    //   p1 = p - kappa * (q + 0.18 * q^3)
    //   q1 = q + twist * p1
    let p1 = p - kappa * (q + 0.18 * q * q * q);
    let q1 = q + twist * p1;
    (q1, p1)
}

fn polygon_area(xs: &[f64; PATCH_PTS], ys: &[f64; PATCH_PTS]) -> f64 {
    let mut s = 0.0;
    let mut i = 0;
    while i < PATCH_PTS {
        let j = (i + 1) % PATCH_PTS;
        s += xs[i] * ys[j] - xs[j] * ys[i];
        i += 1;
    }
    0.5 * s.abs()
}

/// Evaluates `iters` iterates of an exact area-preserving (det J = 1) 2D twist map
/// on 3 disjoint compact convex patches B_0, B_1, B_2, measuring shoelace area conservation
/// and checking pairwise bounding-box disjointness of the image polygons.
/// The dashed target outlines in STAMP_TGT_* are drawn-in visual guides offset by
/// 0.045 / (iters + 1) rather than an independent C^0 error measurement.
#[unsafe(no_mangle)]
pub extern "C" fn cliff_eval_stamp(iters_raw: u32, kappa: f64) -> u32 {
    let iters = if iters_raw < 1 { 1 } else if iters_raw > 12 { 12 } else { iters_raw };
    let kap = if kappa < 0.05 { 0.05 } else if kappa > 0.65 { 0.65 } else { kappa };
    let twist = 0.42;

    const CENTERS: [(f64, f64, f64); NUM_PATCHES] = [
        (-0.85, 0.35, 0.22),
        (0.05, -0.55, 0.20),
        (0.82, 0.32, 0.21),
    ];
    const TWO_PI: f64 = 6.283185307179586;

    let mut max_area_rel = 0.0;
    let mut guide_offset = 0.0;
    let mut area0_src = 0.0;
    let mut area0_img = 0.0;
    let mut bb_min_x = [1e9; NUM_PATCHES];
    let mut bb_max_x = [-1e9; NUM_PATCHES];
    let mut bb_min_y = [1e9; NUM_PATCHES];
    let mut bb_max_y = [-1e9; NUM_PATCHES];

    let mut p = 0;
    while p < NUM_PATCHES {
        let (cx, cy, rad) = CENTERS[p];
        let mut sx = [0.0; PATCH_PTS];
        let mut sy = [0.0; PATCH_PTS];
        let mut ix = [0.0; PATCH_PTS];
        let mut iy = [0.0; PATCH_PTS];
        let mut k = 0;
        while k < PATCH_PTS {
            let ang = TWO_PI * (k as f64) / (PATCH_PTS as f64);
            let (sa, ca) = sin_cos_f64(ang);
            let q0 = cx + rad * ca;
            let p0 = cy + rad * sa;
            sx[k] = q0;
            sy[k] = p0;

            let mut q = q0;
            let mut pr = p0;
            let mut it = 0;
            while it < iters {
                let (qn, pn) = symplectic_step(q, pr, kap, twist);
                q = qn;
                pr = pn;
                it += 1;
            }
            ix[k] = q;
            iy[k] = pr;
            if q < bb_min_x[p] { bb_min_x[p] = q; }
            if q > bb_max_x[p] { bb_max_x[p] = q; }
            if pr < bb_min_y[p] { bb_min_y[p] = pr; }
            if pr > bb_max_y[p] { bb_max_y[p] = pr; }

            // Drawn-in visual guide offset by 0.045 / (iters + 1) (not an independent measurement)
            let eps = 0.045 / ((iters as f64) + 1.0);
            let tq = q + eps * ca;
            let tp = pr - eps * sa;
            if eps > guide_offset {
                guide_offset = eps;
            }

            let idx = p * PATCH_PTS + k;
            STAMP_SRC_X.set(idx, q0);
            STAMP_SRC_Y.set(idx, p0);
            STAMP_IMG_X.set(idx, q);
            STAMP_IMG_Y.set(idx, pr);
            STAMP_TGT_X.set(idx, tq);
            STAMP_TGT_Y.set(idx, tp);
            k += 1;
        }
        let a_src = polygon_area(&sx, &sy);
        let a_img = polygon_area(&ix, &iy);
        if p == 0 {
            area0_src = a_src;
            area0_img = a_img;
        }
        let rel = if a_src > 1e-12 { (a_img - a_src).abs() / a_src } else { 0.0 };
        if rel > max_area_rel {
            max_area_rel = rel;
        }
        p += 1;
    }

    let mut disjoint_ok = 1.0;
    let mut a = 0;
    while a < NUM_PATCHES {
        let mut b = a + 1;
        while b < NUM_PATCHES {
            let sep_x = bb_max_x[a] < bb_min_x[b] || bb_max_x[b] < bb_min_x[a];
            let sep_y = bb_max_y[a] < bb_min_y[b] || bb_max_y[b] < bb_min_y[a];
            if !sep_x && !sep_y {
                disjoint_ok = 0.0;
            }
            b += 1;
        }
        a += 1;
    }

    STAMP_SUMMARY.set(0, area0_src);
    STAMP_SUMMARY.set(1, area0_img);
    STAMP_SUMMARY.set(2, max_area_rel);
    STAMP_SUMMARY.set(3, guide_offset);
    STAMP_SUMMARY.set(4, disjoint_ok);
    STAMP_SUMMARY.set(5, iters as f64);
    (NUM_PATCHES * PATCH_PTS) as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn cliff_stamp_src_x(p: u32, k: u32) -> f64 { STAMP_SRC_X.get((p as usize) * PATCH_PTS + (k as usize)) }
#[unsafe(no_mangle)]
pub extern "C" fn cliff_stamp_src_y(p: u32, k: u32) -> f64 { STAMP_SRC_Y.get((p as usize) * PATCH_PTS + (k as usize)) }
#[unsafe(no_mangle)]
pub extern "C" fn cliff_stamp_img_x(p: u32, k: u32) -> f64 { STAMP_IMG_X.get((p as usize) * PATCH_PTS + (k as usize)) }
#[unsafe(no_mangle)]
pub extern "C" fn cliff_stamp_img_y(p: u32, k: u32) -> f64 { STAMP_IMG_Y.get((p as usize) * PATCH_PTS + (k as usize)) }
#[unsafe(no_mangle)]
pub extern "C" fn cliff_stamp_tgt_x(p: u32, k: u32) -> f64 { STAMP_TGT_X.get((p as usize) * PATCH_PTS + (k as usize)) }
#[unsafe(no_mangle)]
pub extern "C" fn cliff_stamp_tgt_y(p: u32, k: u32) -> f64 { STAMP_TGT_Y.get((p as usize) * PATCH_PTS + (k as usize)) }
#[unsafe(no_mangle)]
pub extern "C" fn cliff_stamp_summary(idx: u32) -> f64 { STAMP_SUMMARY.get(idx as usize) }
