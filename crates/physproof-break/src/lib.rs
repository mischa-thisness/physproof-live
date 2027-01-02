//! Bare-metal `#![no_std]` arithmetic for `#lab/break` ("Where the area rule breaks"):
//! exact lattice box-boundary geometry, piecewise curve interpolation for the box-size slider,
//! OLS growth-basis fits (constant, log, linear, sqrt, periodic-ring chord), gapped range-3
//! cap-vs-gap logarithmic slope regression, and 3-spacing 3D slab sharing-decay spread and fit
//! checks. Ordinary IEEE-754 f64 code; no Lean proof covers this Wasm crate.
#![no_std]
#![allow(static_mut_refs)]

use core::arch::wasm32::*;
use core::f64::consts::{LN_2, PI, SQRT_2};

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const MAX_PTS: usize = 32;

/* ---------------------------------------------------------------- elementary math */

#[inline]
fn f64_sqrt(x: f64) -> f64 {
    if x <= 0.0 {
        0.0
    } else {
        f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x)))
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn ln_f64(x: f64) -> f64 {
    if x <= 0.0 || !x.is_finite() {
        return f64::NAN;
    }
    let bits = x.to_bits();
    let mut e = ((bits >> 52) & 0x7ff) as i64 - 1023;
    let mut m = f64::from_bits((bits & 0x000f_ffff_ffff_ffff) | (1023 << 52));
    if m > SQRT_2 {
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
    2.0 * s * sum + (e as f64) * LN_2
}

#[unsafe(no_mangle)]
pub extern "C" fn exp_f64(x: f64) -> f64 {
    if !x.is_finite() {
        return if x.is_nan() {
            f64::NAN
        } else if x > 0.0 {
            f64::INFINITY
        } else {
            0.0
        };
    }
    if x > 709.78 {
        return f64::INFINITY;
    }
    if x < -745.13 {
        return 0.0;
    }
    let kf = (x / LN_2) + if x >= 0.0 { 0.5 } else { -0.5 };
    let k = kf as i64;
    let r = x - (k as f64) * LN_2;
    let mut term = 1.0;
    let mut sum = 1.0;
    let mut i = 1.0;
    while i <= 18.0 {
        term *= r / i;
        sum += term;
        i += 1.0;
    }
    if k >= -1022 && k <= 1023 {
        let pow2 = f64::from_bits(((k + 1023) as u64) << 52);
        sum * pow2
    } else if k < -1022 {
        // Subnormal scaling in two steps
        let half = f64::from_bits(((-512i64 + 1023) as u64) << 52);
        let rem = f64::from_bits((((k + 512) + 1023).max(1) as u64) << 52);
        sum * half * rem
    } else {
        f64::INFINITY
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn sin_f64(x: f64) -> f64 {
    if !x.is_finite() {
        return f64::NAN;
    }
    // Range-reduce to [-PI, PI], then [-PI/2, PI/2]
    let two_pi = 2.0 * PI;
    let mut y = x - two_pi * ((x / two_pi) + if x >= 0.0 { 0.5 } else { -0.5 }) as i64 as f64;
    if y > PI {
        y -= two_pi;
    } else if y < -PI {
        y += two_pi;
    }
    if y > 0.5 * PI {
        y = PI - y;
    } else if y < -0.5 * PI {
        y = -PI - y;
    }
    let y2 = y * y;
    let mut term = y;
    let mut sum = y;
    let mut k = 1.0;
    while k <= 9.0 {
        term *= -y2 / ((2.0 * k) * (2.0 * k + 1.0));
        sum += term;
        k += 1.0;
    }
    sum
}

#[inline]
fn pow_f64(base: f64, exp: f64) -> f64 {
    if base <= 0.0 {
        if exp == 0.0 { 1.0 } else { 0.0 }
    } else {
        exp_f64(exp * ln_f64(base))
    }
}

/* ---------------------------------------------------------------- lattice geometry & growth basis */

/// Boundary wall cell count `|∂A|` for a `dim`-dimensional box of side `l`.
/// `cut_kind == 1` marks a 1D half-chain single cut (`|∂A| = 1`); otherwise `2 * dim * l^(dim - 1)`.
#[unsafe(no_mangle)]
pub extern "C" fn boundary_cells(dim: u32, l: f64, cut_kind: u32) -> f64 {
    if l <= 0.0 {
        return 0.0;
    }
    if cut_kind == 1 {
        return 1.0;
    }
    match dim {
        1 => 2.0,
        2 => 4.0 * l,
        3 => 6.0 * l * l,
        d => 2.0 * (d as f64) * pow_f64(l, (d.saturating_sub(1)) as f64),
    }
}

/// Bulk cell count `|A| = l^dim`.
#[unsafe(no_mangle)]
pub extern "C" fn bulk_cells(dim: u32, l: f64) -> f64 {
    if l <= 0.0 {
        return 0.0;
    }
    match dim {
        1 => l,
        2 => l * l,
        3 => l * l * l,
        d => pow_f64(l, d as f64),
    }
}

/// Evaluates the pre-registered or exploratory growth basis `g(L)`:
/// `0` = constant `1`, `1` = `ln L`, `2` = `L`, `3` = `sqrt(L)`,
/// `4` = periodic-ring chord `ln((N / pi) * sin(pi * L / N))`.
#[unsafe(no_mangle)]
pub extern "C" fn basis_val(l: f64, basis_kind: u32, ring_n: f64) -> f64 {
    if l <= 0.0 {
        return 0.0;
    }
    match basis_kind {
        0 => 1.0,
        1 => ln_f64(l),
        2 => l,
        3 => f64_sqrt(l),
        4 => {
            if ring_n <= 0.0 || l >= ring_n {
                return ln_f64(l);
            }
            let s = sin_f64(PI * l / ring_n);
            let chord = (ring_n / PI) * if s > 1e-12 { s } else { 1e-12 };
            ln_f64(chord)
        }
        _ => ln_f64(l),
    }
}

/* ---------------------------------------------------------------- linear-memory buffers & state */

struct Buffers {
    x: [f64; MAX_PTS],
    y0: [f64; MAX_PTS],
    y1: [f64; MAX_PTS],
    y2: [f64; MAX_PTS],
}

struct CurveFit {
    intercept: f64,
    slope: f64,
    r2: f64,
    growth_ratio: f64,
    delta_span: f64,
}

struct DecaySummary {
    max_ptwise_spread: f64,
    param_spread: f64,
    prefactor_spread: f64,
    param: [f64; 3],
    prefactor: [f64; 3],
    r2: [f64; 3],
    total_ratio: [f64; 3],
}

static mut BUFS: Buffers = Buffers {
    x: [0.0; MAX_PTS],
    y0: [0.0; MAX_PTS],
    y1: [0.0; MAX_PTS],
    y2: [0.0; MAX_PTS],
};

static mut CURVE: CurveFit = CurveFit {
    intercept: 0.0,
    slope: 0.0,
    r2: 0.0,
    growth_ratio: 1.0,
    delta_span: 0.0,
};

static mut CAPGAP: CurveFit = CurveFit {
    intercept: 0.0,
    slope: 0.0,
    r2: 0.0,
    growth_ratio: 1.0,
    delta_span: 0.0,
};

static mut DECAY: DecaySummary = DecaySummary {
    max_ptwise_spread: 0.0,
    param_spread: 0.0,
    prefactor_spread: 0.0,
    param: [0.0; 3],
    prefactor: [0.0; 3],
    r2: [0.0; 3],
    total_ratio: [1.0; 3],
};

#[unsafe(no_mangle)]
pub extern "C" fn x_buf_ptr() -> *mut f64 {
    unsafe { BUFS.x.as_mut_ptr() }
}
#[unsafe(no_mangle)]
pub extern "C" fn y0_buf_ptr() -> *mut f64 {
    unsafe { BUFS.y0.as_mut_ptr() }
}
#[unsafe(no_mangle)]
pub extern "C" fn y1_buf_ptr() -> *mut f64 {
    unsafe { BUFS.y1.as_mut_ptr() }
}
#[unsafe(no_mangle)]
pub extern "C" fn y2_buf_ptr() -> *mut f64 {
    unsafe { BUFS.y2.as_mut_ptr() }
}

/// Ordinary least squares fit `y = intercept + slope * u`, returning `(intercept, slope, r2)`.
fn ols_fit(us: &[f64], ys: &[f64], n: usize) -> (f64, f64, f64) {
    if n == 0 {
        return (0.0, 0.0, 0.0);
    }
    let nf = n as f64;
    let mut su = 0.0;
    let mut sy = 0.0;
    for i in 0..n {
        su += us[i];
        sy += ys[i];
    }
    let mu = su / nf;
    let my = sy / nf;
    let mut sxx = 0.0;
    let mut sxy = 0.0;
    let mut syy = 0.0;
    for i in 0..n {
        let du = us[i] - mu;
        let dy = ys[i] - my;
        sxx += du * du;
        sxy += du * dy;
        syy += dy * dy;
    }
    if sxx <= 1e-30 {
        return (my, 0.0, if syy <= 1e-30 { 1.0 } else { 0.0 });
    }
    let slope = sxy / sxx;
    let intercept = my - slope * mu;
    let mut rss = 0.0;
    for i in 0..n {
        let r = ys[i] - (intercept + slope * us[i]);
        rss += r * r;
    }
    let r2 = if syy <= 1e-30 { 1.0 } else { 1.0 - rss / syy };
    (intercept, slope, r2)
}

/* ---------------------------------------------------------------- system curve analysis & slider */

/// Fits `Y0[0..n]` against `basis_val(X[i], basis_kind, ring_n)` and records span metrics.
#[unsafe(no_mangle)]
pub extern "C" fn analyze_curve(n: u32, basis_kind: u32, ring_n: f64) {
    let count = (n as usize).min(MAX_PTS);
    let b = unsafe { &BUFS };
    let c = unsafe { &mut CURVE };
    if count == 0 {
        c.intercept = 0.0;
        c.slope = 0.0;
        c.r2 = 0.0;
        c.growth_ratio = 1.0;
        c.delta_span = 0.0;
        return;
    }
    let mut us = [0.0f64; MAX_PTS];
    for i in 0..count {
        us[i] = basis_val(b.x[i], basis_kind, ring_n);
    }
    let (a, m, r2) = ols_fit(&us, &b.y0, count);
    c.intercept = a;
    c.slope = m;
    c.r2 = r2;
    let y_first = b.y0[0];
    let y_last = b.y0[count - 1];
    c.delta_span = y_last - y_first;
    c.growth_ratio = if y_first.abs() > 1e-12 {
        y_last / y_first
    } else if y_last.abs() <= 1e-12 {
        1.0
    } else {
        0.0
    };
}

#[unsafe(no_mangle)]
pub extern "C" fn fit_intercept() -> f64 {
    unsafe { CURVE.intercept }
}
#[unsafe(no_mangle)]
pub extern "C" fn fit_slope() -> f64 {
    unsafe { CURVE.slope }
}
#[unsafe(no_mangle)]
pub extern "C" fn fit_r2() -> f64 {
    unsafe { CURVE.r2 }
}
#[unsafe(no_mangle)]
pub extern "C" fn fit_growth_ratio() -> f64 {
    unsafe { CURVE.growth_ratio }
}
#[unsafe(no_mangle)]
pub extern "C" fn fit_delta_span() -> f64 {
    unsafe { CURVE.delta_span }
}
#[unsafe(no_mangle)]
pub extern "C" fn fit_eval(l: f64, basis_kind: u32, ring_n: f64) -> f64 {
    let c = unsafe { &CURVE };
    c.intercept + c.slope * basis_val(l, basis_kind, ring_n)
}

/// Piecewise interpolation of `(X[0..n], Y0[0..n])` at box size `l_query`.
/// Uses `ln(L)` interpolation when `log_x != 0`, linear `L` interpolation otherwise.
#[unsafe(no_mangle)]
pub extern "C" fn interp_curve(n: u32, l_query: f64, log_x: u32) -> f64 {
    let count = (n as usize).min(MAX_PTS);
    if count == 0 {
        return 0.0;
    }
    let b = unsafe { &BUFS };
    if count == 1 || l_query <= b.x[0] {
        return b.y0[0];
    }
    if l_query >= b.x[count - 1] {
        return b.y0[count - 1];
    }
    let mut hi = 1usize;
    while hi < count && b.x[hi] < l_query {
        hi += 1;
    }
    let lo = hi - 1;
    let x0 = b.x[lo];
    let x1 = b.x[hi];
    let t = if log_x != 0 && x0 > 0.0 && x1 > 0.0 && l_query > 0.0 {
        let lx0 = ln_f64(x0);
        let lx1 = ln_f64(x1);
        let denom = lx1 - lx0;
        if denom.abs() > 1e-15 { (ln_f64(l_query) - lx0) / denom } else { 0.0 }
    } else {
        let denom = x1 - x0;
        if denom.abs() > 1e-15 { (l_query - x0) / denom } else { 0.0 }
    };
    b.y0[lo] + t * (b.y0[hi] - b.y0[lo])
}

/* ---------------------------------------------------------------- gapped range-3 cap x gap */

/// Fits `Y0[0..n]` (`sigma`) against `ln(1 / X[i])` for unsaturated gap rungs `X[0..n]`.
#[unsafe(no_mangle)]
pub extern "C" fn analyze_cap_gap(n: u32) {
    let count = (n as usize).min(MAX_PTS);
    let b = unsafe { &BUFS };
    let cg = unsafe { &mut CAPGAP };
    if count == 0 {
        cg.intercept = 0.0;
        cg.slope = 0.0;
        cg.r2 = 0.0;
        cg.growth_ratio = 1.0;
        cg.delta_span = 0.0;
        return;
    }
    let mut us = [0.0f64; MAX_PTS];
    for i in 0..count {
        us[i] = if b.x[i] > 0.0 { -ln_f64(b.x[i]) } else { 0.0 };
    }
    let (a, m, r2) = ols_fit(&us, &b.y0, count);
    cg.intercept = a;
    cg.slope = m;
    cg.r2 = r2;
    cg.delta_span = b.y0[count - 1] - b.y0[0];
    cg.growth_ratio = if b.y0[0] > 1e-12 { b.y0[count - 1] / b.y0[0] } else { 1.0 };
}

#[unsafe(no_mangle)]
pub extern "C" fn cg_intercept() -> f64 {
    unsafe { CAPGAP.intercept }
}
#[unsafe(no_mangle)]
pub extern "C" fn cg_slope() -> f64 {
    unsafe { CAPGAP.slope }
}
#[unsafe(no_mangle)]
pub extern "C" fn cg_r2() -> f64 {
    unsafe { CAPGAP.r2 }
}
#[unsafe(no_mangle)]
pub extern "C" fn cg_eval(gap: f64) -> f64 {
    let cg = unsafe { &CAPGAP };
    if gap <= 0.0 {
        return cg.intercept;
    }
    cg.intercept + cg.slope * (-ln_f64(gap))
}

/* ---------------------------------------------------------------- 3D slab sharing decay (3 spacings) */

/// Analyzes three lattice-spacing curves `Y0, Y1, Y2` over common physical distances `X[0..n]`.
/// `mode == 0`: power-law fit `ln eta = ln C - alpha * ln d`.
/// `mode == 1`: exponential fit `ln eta = ln C - gamma * d`.
#[unsafe(no_mangle)]
pub extern "C" fn analyze_decay_tier(n: u32, mode: u32) {
    let count = (n as usize).min(MAX_PTS);
    let b = unsafe { &BUFS };
    let d = unsafe { &mut DECAY };

    let mut max_ptwise = 0.0;
    for i in 0..count {
        let v0 = b.y0[i];
        let v1 = b.y1[i];
        let v2 = b.y2[i];
        let mx = v0.max(v1).max(v2);
        let mn = v0.min(v1).min(v2);
        if mx > 0.0 {
            let sp = (mx - mn) / mx;
            if sp > max_ptwise {
                max_ptwise = sp;
            }
        }
    }
    d.max_ptwise_spread = max_ptwise;

    let series: [&[f64; MAX_PTS]; 3] = [&b.y0, &b.y1, &b.y2];
    for s in 0..3 {
        let ys_raw = series[s];
        let mut us = [0.0f64; MAX_PTS];
        let mut lys = [0.0f64; MAX_PTS];
        let mut valid = 0usize;
        for i in 0..count {
            let dist = b.x[i];
            let val = ys_raw[i];
            if dist > 0.0 && val > 0.0 {
                us[valid] = if mode == 0 { ln_f64(dist) } else { dist };
                lys[valid] = ln_f64(val);
                valid += 1;
            }
        }
        let (ln_c, neg_p, r2) = ols_fit(&us, &lys, valid);
        d.param[s] = -neg_p;
        d.prefactor[s] = exp_f64(ln_c);
        d.r2[s] = r2;
        d.total_ratio[s] = if count >= 2 && ys_raw[count - 1] > 0.0 {
            ys_raw[0] / ys_raw[count - 1]
        } else {
            1.0
        };
    }

    let p_max = d.param[0].max(d.param[1]).max(d.param[2]);
    let p_min = d.param[0].min(d.param[1]).min(d.param[2]);
    d.param_spread = if p_max.abs() > 1e-12 { (p_max - p_min) / p_max.abs() } else { 0.0 };

    let c_max = d.prefactor[0].max(d.prefactor[1]).max(d.prefactor[2]);
    let c_min = d.prefactor[0].min(d.prefactor[1]).min(d.prefactor[2]);
    d.prefactor_spread = if c_max > 0.0 { (c_max - c_min) / c_max } else { 0.0 };
}

#[unsafe(no_mangle)]
pub extern "C" fn decay_max_ptwise_spread() -> f64 {
    unsafe { DECAY.max_ptwise_spread }
}
#[unsafe(no_mangle)]
pub extern "C" fn decay_param_spread() -> f64 {
    unsafe { DECAY.param_spread }
}
#[unsafe(no_mangle)]
pub extern "C" fn decay_prefactor_spread() -> f64 {
    unsafe { DECAY.prefactor_spread }
}
#[unsafe(no_mangle)]
pub extern "C" fn decay_param(s: u32) -> f64 {
    let idx = (s as usize).min(2);
    unsafe { DECAY.param[idx] }
}
#[unsafe(no_mangle)]
pub extern "C" fn decay_prefactor(s: u32) -> f64 {
    let idx = (s as usize).min(2);
    unsafe { DECAY.prefactor[idx] }
}
#[unsafe(no_mangle)]
pub extern "C" fn decay_r2(s: u32) -> f64 {
    let idx = (s as usize).min(2);
    unsafe { DECAY.r2[idx] }
}
#[unsafe(no_mangle)]
pub extern "C" fn decay_total_ratio(s: u32) -> f64 {
    let idx = (s as usize).min(2);
    unsafe { DECAY.total_ratio[idx] }
}
#[unsafe(no_mangle)]
pub extern "C" fn decay_eval_fit(s: u32, dist: f64, mode: u32) -> f64 {
    let idx = (s as usize).min(2);
    let d = unsafe { &DECAY };
    if dist <= 0.0 {
        return 0.0;
    }
    if mode == 0 {
        d.prefactor[idx] * pow_f64(dist, -d.param[idx])
    } else {
        d.prefactor[idx] * exp_f64(-d.param[idx] * dist)
    }
}
