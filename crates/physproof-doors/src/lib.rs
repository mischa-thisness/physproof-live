//! Arithmetic core of `#lab/doors` ("What could still be different about gravity"):
//! evaluates the finite-dimensional horizon entropy gap `D = ln d - S`, modular variance `V`,
//! fluctuation ratio `V / S`, Pinsker bound, and optimal tail-split bound from
//! `EntropyFluctuationBound.lean`, alongside live off-kernel physics calculators for the
//! mathematical doors beyond pointwise local-horizon curvature.
//! Ordinary IEEE-754 floating-point browser code; no Lean proof covers this Wasm crate.
#![no_std]
#![allow(static_mut_refs)]

use core::arch::wasm32::*;
use core::f64::consts::{LN_2, PI, SQRT_2};

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

// SI / CODATA 2018 & IAU constants matching opened primary-source receipts
const C_LIGHT: f64 = 299_792_458.0;
const HBAR: f64 = 1.054_571_817e-34;
const G_NEWTON: f64 = 6.674_30e-11;
const K_BOLTZ: f64 = 1.380_649e-23;
const E_CHARGE: f64 = 1.602_176_634e-19;
const GM_SUN: f64 = 1.327_124_4e20;
const LP_UNREDUCED: f64 = 1.616_255_023_928_55e-35; // sqrt(hbar * G / c^3)
const LP_REDUCED: f64 = 8.102_701_083_987_416e-35; // sqrt(8 * pi * hbar * G / c^3)
const RHO_OSMIUM: f64 = 2.26e4; // kg m^-3

// Last evaluated horizon state outputs (zero-allocation static C ABI)
static mut H_LN_D: f64 = 20.0;
static mut H_C_TARGET: f64 = 1.0;
static mut H_P0: f64 = 0.05;
static mut H_ENTROPY: f64 = 0.0;
static mut H_GAP: f64 = 0.0;
static mut H_VAR: f64 = 0.0;
static mut H_RATIO: f64 = 0.0;
static mut H_LOG_SPIKE_RATIO: f64 = 0.0;
static mut H_PINSKER_VAR: f64 = 0.0;
static mut H_TAILSPLIT_VAR: f64 = 0.0;
static mut H_TAILSPLIT_T: f64 = 2.0;
static mut H_OUT_OF_DOMAIN: u32 = 0;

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
    if x < -708.0 {
        return 0.0;
    }
    if x > 708.0 {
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
    2.0 * s * sum + e as f64 * LN_2
}

/// Accurate `ln(1 - u)` for `0 <= u < 1`, avoiding cancellation when `u` is tiny (e.g. `1/d` at `ln d = 100`).
fn ln1m(u: f64) -> f64 {
    if u <= 0.0 {
        return 0.0;
    }
    if u < 1e-4 {
        let u2 = u * u;
        let u3 = u2 * u;
        let u4 = u2 * u2;
        let u5 = u4 * u;
        return -(u + 0.5 * u2 + u3 / 3.0 + 0.25 * u4 + 0.2 * u5);
    }
    if u >= 1.0 {
        return f64::NEG_INFINITY;
    }
    ln(1.0 - u)
}

/// Minimizes the proved tail-split bound `B(t) = (t / (t - 1)) * D * L + t^2 + 1` over `t > 1`.
/// Unique stationary point solves `2 * t * (t - 1)^2 = D * L` on `(1, infinity)`.
fn optimal_tailsplit(gap: f64, ln_d: f64) -> (f64, f64) {
    let dl = gap * ln_d;
    if dl <= 0.0 {
        return (0.0, 2.0);
    }
    let mut lo = 1.0_f64;
    let mut hi = 2.0_f64;
    while 2.0 * hi * (hi - 1.0) * (hi - 1.0) < dl {
        hi *= 2.0;
        if hi > 1e12 {
            break;
        }
    }
    let mut i = 0u32;
    while i < 64 {
        let mid = 0.5 * (lo + hi);
        let lhs = 2.0 * mid * (mid - 1.0) * (mid - 1.0);
        if lhs < dl {
            lo = mid;
        } else {
            hi = mid;
        }
        i += 1;
    }
    let t = 0.5 * (lo + hi);
    let bound = (t / (t - 1.0)) * dl + t * t + 1.0;
    (bound, t)
}

/* ---------------------------------------------------------------- Part B: Quiet vs Trembling Horizons */

/// Evaluates the `spikyUniformStateParam(c, d)` family at `L = ln(d) >= ln(3)` in IEEE-754 `f64`:
/// - Domain `0 < c < L` matching Lean's `spikyUniformProbParam`: falls back to the uniform state
///   (`D = 0, V = 0, S = L`) when `c >= L` (sets `horizon_out_of_domain() = 1`) or `c / L <= exp(-L)`.
/// - Otherwise `p_0 = c / L` and the remaining `d - 1` states share `q = (1 - p_0) / (d - 1)` equally.
/// Computes IEEE-754 `f64` entropy `S`, gap `D = L - S`, modular variance `V`, ratio `V / S`,
/// Pinsker upper bound, and optimal tail-split upper bound from `EntropyFluctuationBound.lean`.
#[unsafe(no_mangle)]
pub extern "C" fn horizon_eval(ln_d_in: f64, c_in: f64) {
    let l = if ln_d_in < 1.098_612_288_668_109_8 {
        1.098_612_288_668_109_8 // ln(3)
    } else if ln_d_in > 500.0 {
        500.0
    } else {
        ln_d_in
    };
    let c = if c_in < 0.0 { 0.0 } else { c_in };
    let inv_d = exp(-l);
    let p_raw = c / l;
    let out_of_domain = c >= l || p_raw >= 1.0;

    let (p0, s, gap, var, log_ratio) = if out_of_domain || p_raw <= inv_d {
        // Uniform (quiet) state: D = 0, V = 0, S = L
        (inv_d, l, 0.0, 0.0, 0.0)
    } else {
        let p = p_raw;
        let r = ln1m(p) - ln1m(inv_d);
        let ln_p = ln(p);
        let ln_q = -l + r;
        let diff = ln_p - ln_q; // L + ln(p) - r
        let s_val = -(p * ln_p + (1.0 - p) * ln_q);
        // Compute D = p * (L + ln p) + (1 - p) * r directly to avoid catastrophic cancellation at large L
        let d_val_raw = p * (l + ln_p) + (1.0 - p) * r;
        let d_val = if d_val_raw < 0.0 { 0.0 } else { d_val_raw };
        let v_val = p * (1.0 - p) * diff * diff;
        (p, s_val, d_val, v_val, diff)
    };

    let ratio = if s > 1e-15 { var / s } else { 0.0 };
    let sq = f64_sqrt(gap * 0.5);
    let pinsker = (gap + sq) * l + sq;
    let (tailsplit, t_opt) = optimal_tailsplit(gap, l);

    unsafe {
        H_LN_D = l;
        H_C_TARGET = c;
        H_P0 = p0;
        H_ENTROPY = s;
        H_GAP = gap;
        H_VAR = var;
        H_RATIO = ratio;
        H_LOG_SPIKE_RATIO = log_ratio;
        H_PINSKER_VAR = pinsker;
        H_TAILSPLIT_VAR = tailsplit;
        H_TAILSPLIT_T = t_opt;
        H_OUT_OF_DOMAIN = if out_of_domain { 1 } else { 0 };
    }
}

/// Evaluates the `perturbedUniformState(d)` witness (`p_0 = (d+1)/d^2`, `p_1 = (d-1)/d^2`,
/// rest `1/d`) for `d >= 2` from `EntropyFluctuationBound.lean` in IEEE-754 `f64`.
#[unsafe(no_mangle)]
pub extern "C" fn horizon_eval_perturbed(d_in: u32) {
    let d = if d_in < 2 { 2 } else { d_in } as f64;
    let l = ln(d);
    let p0 = (d + 1.0) / (d * d);
    let p1 = (d - 1.0) / (d * d);
    let q = 1.0 / d;
    let rest_mass = (d - 2.0) / d;
    let ln_p0 = ln(p0);
    let ln_p1 = ln(p1);
    let ln_q = -l;
    let s = -(p0 * ln_p0 + p1 * ln_p1 + rest_mass * ln_q);
    let gap_raw = p0 * ln(d * p0) + p1 * ln(d * p1);
    let gap = if gap_raw < 0.0 { 0.0 } else { gap_raw };
    let e2 = p0 * ln_p0 * ln_p0 + p1 * ln_p1 * ln_p1 + rest_mass * ln_q * ln_q;
    let var_raw = e2 - s * s;
    let var = if var_raw < 0.0 { 0.0 } else { var_raw };
    let ratio = if s > 1e-15 { var / s } else { 0.0 };
    let sq = f64_sqrt(gap * 0.5);
    let pinsker = (gap + sq) * l + sq;
    let (tailsplit, t_opt) = optimal_tailsplit(gap, l);

    unsafe {
        H_LN_D = l;
        H_C_TARGET = 0.0;
        H_P0 = p0;
        H_ENTROPY = s;
        H_GAP = gap;
        H_VAR = var;
        H_RATIO = ratio;
        H_LOG_SPIKE_RATIO = ln_p0 - ln(q);
        H_PINSKER_VAR = pinsker;
        H_TAILSPLIT_VAR = tailsplit;
        H_TAILSPLIT_T = t_opt;
        H_OUT_OF_DOMAIN = 0;
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn horizon_ln_d() -> f64 { unsafe { H_LN_D } }
#[unsafe(no_mangle)]
pub extern "C" fn horizon_c_target() -> f64 { unsafe { H_C_TARGET } }
#[unsafe(no_mangle)]
pub extern "C" fn horizon_p0() -> f64 { unsafe { H_P0 } }
#[unsafe(no_mangle)]
pub extern "C" fn horizon_s() -> f64 { unsafe { H_ENTROPY } }
#[unsafe(no_mangle)]
pub extern "C" fn horizon_gap() -> f64 { unsafe { H_GAP } }
#[unsafe(no_mangle)]
pub extern "C" fn horizon_var() -> f64 { unsafe { H_VAR } }
#[unsafe(no_mangle)]
pub extern "C" fn horizon_ratio() -> f64 { unsafe { H_RATIO } }
#[unsafe(no_mangle)]
pub extern "C" fn horizon_log_spike_ratio() -> f64 { unsafe { H_LOG_SPIKE_RATIO } }
#[unsafe(no_mangle)]
pub extern "C" fn horizon_pinsker_var() -> f64 { unsafe { H_PINSKER_VAR } }
#[unsafe(no_mangle)]
pub extern "C" fn horizon_tailsplit_var() -> f64 { unsafe { H_TAILSPLIT_VAR } }
#[unsafe(no_mangle)]
pub extern "C" fn horizon_tailsplit_t() -> f64 { unsafe { H_TAILSPLIT_T } }
#[unsafe(no_mangle)]
pub extern "C" fn horizon_out_of_domain() -> u32 { unsafe { H_OUT_OF_DOMAIN } }

/// Direct tail-split upper bound on `V / S` for an arbitrary gap `gap >= 0` and `ln_d > gap`.
#[unsafe(no_mangle)]
pub extern "C" fn tailsplit_ratio_bound(gap: f64, ln_d: f64) -> f64 {
    if gap <= 0.0 || ln_d <= gap {
        return 0.0;
    }
    let s = ln_d - gap;
    let (v_ub, _) = optimal_tailsplit(gap, ln_d);
    v_ub / s
}

/* ---------------------------------------------------------------- Part A: Door Physics Calculators */

/// Door 0: Rescaled Newton constant ratio `G_eff / G = 1 / (1 + x)` where `x = 4 * G * hbar * c`.
/// Returns `0.0` outside the physical positivity region `1 + x > 0`.
#[unsafe(no_mangle)]
pub extern "C" fn rescaled_g_ratio(x: f64) -> f64 {
    let denom = 1.0 + x;
    if denom <= 0.0 {
        0.0
    } else {
        1.0 / denom
    }
}

/// Door 1: Signed cosmological-constant share `Delta Lambda_max / Lambda_obs`.
/// `is_loss != 0` gives `+xi_bound / xi_needed` (matter energy loss raises Lambda);
/// `is_loss == 0` gives `-xi_bound / xi_needed` (energy gain lowers Lambda: wrong sign).
#[unsafe(no_mangle)]
pub extern "C" fn unimodular_signed_share(xi_bound: f64, xi_needed: f64, is_loss: u32) -> f64 {
    if xi_needed <= 0.0 || xi_bound < 0.0 {
        return 0.0;
    }
    let mag = xi_bound / xi_needed;
    if is_loss != 0 { mag } else { -mag }
}

/// Door 2: Quadratic `f(R) = R + (a_2 / 2) R^2` coupling `|a_2| = lambda_R^2 / 3` from Yukawa range `lambda_R` (m).
#[unsafe(no_mangle)]
pub extern "C" fn fr_a2_from_lambda(lambda_m: f64) -> f64 {
    if lambda_m <= 0.0 {
        return 0.0;
    }
    (lambda_m * lambda_m) / 3.0
}

/// Door 2: Scalaron mass `m_0 = hbar * c / (e * lambda_R) * 1e3` in meV from Yukawa range `lambda_R` (m).
#[unsafe(no_mangle)]
pub extern "C" fn fr_m0_mev_from_lambda(lambda_m: f64) -> f64 {
    if lambda_m <= 0.0 {
        return 0.0;
    }
    ((HBAR * C_LIGHT) / E_CHARGE) / lambda_m * 1.0e3
}

/// Door 3 (resonant subclass): Parameter-free osmium phonon heating floor `Gamma_G` (Hz)
/// and required mechanical quality factor `Q_req = r * k_B * T / (hbar * Gamma_G)`.
#[unsafe(no_mangle)]
pub extern "C" fn osmium_heating_gamma_hz(freq_hz: f64) -> f64 {
    if freq_hz <= 0.0 {
        return 0.0;
    }
    (G_NEWTON * RHO_OSMIUM) / (24.0 * freq_hz)
}

#[unsafe(no_mangle)]
pub extern "C" fn osmium_heating_q_req(temp_k: f64, sub_frac_r: f64, freq_hz: f64) -> f64 {
    let gamma = osmium_heating_gamma_hz(freq_hz);
    if gamma <= 0.0 || temp_k <= 0.0 || sub_frac_r <= 0.0 {
        return 0.0;
    }
    (sub_frac_r * K_BOLTZ * temp_k) / (HBAR * gamma)
}

/// Door 4: Pixellon displacement ASD peak `sqrt(alpha * l_p * L^2 / (8 * pi^2 * c))` in `m / sqrt(Hz)`.
#[unsafe(no_mangle)]
pub extern "C" fn gquest_peak_asd(alpha: f64, arm_m: f64) -> f64 {
    if alpha <= 0.0 || arm_m <= 0.0 {
        return 0.0;
    }
    f64_sqrt((alpha * LP_REDUCED * arm_m * arm_m) / (8.0 * PI * PI * C_LIGHT))
}

/// Door 5: Single-point cosmological causal-set smearing floor `l_k = l_P^(1 - alpha) * R^alpha` (m).
#[unsafe(no_mangle)]
pub extern "C" fn causal_set_lk_floor(alpha: f64, r_cosmo_m: f64) -> f64 {
    if r_cosmo_m <= 0.0 || alpha <= 0.0 || alpha >= 1.0 {
        return 0.0;
    }
    exp((1.0 - alpha) * ln(LP_UNREDUCED) + alpha * ln(r_cosmo_m))
}

/// Door 6: Fractional log-area shift `4 * gamma_log * l_P^2 / A` for a Schwarzschild black hole of `mass_solar` solar masses.
#[unsafe(no_mangle)]
pub extern "C" fn log_area_shift_solar(mass_solar: f64, gamma_log: f64) -> f64 {
    if mass_solar <= 0.0 {
        return 0.0;
    }
    let rs = (2.0 * GM_SUN * mass_solar) / (C_LIGHT * C_LIGHT);
    let area = 4.0 * PI * rs * rs;
    (4.0 * gamma_log * LP_UNREDUCED * LP_UNREDUCED) / area
}
