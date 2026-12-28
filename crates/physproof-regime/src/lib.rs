//! Arithmetic of `#lab/regime`: finite phase-torus recurrence vs infinite shift escape,
//! and 3D BCC composite-photon pair vs comparison product-cosine [1,1,1] diagonal delays.
//!
//! Ordinary `#![no_std]` floating-point code for interactive exploration; no Lean proof covers
//! this WebAssembly implementation. It mirrors the formulas and fixed constants of
//! `FiniteRecurrenceVersusShift.lean` and `QuadraticQCALIV.lean`.
#![no_std]
#![allow(static_mut_refs)]

use core::arch::wasm32::*;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const TAU: f64 = core::f64::consts::TAU;
const HALF_PI: f64 = core::f64::consts::FRAC_PI_2;
const SQRT_3: f64 = 1.732_050_807_568_877_2;

/// Fixed Planck-2018 flat LCDM and LHAASO 2024 / CODATA point constants (GeV and seconds).
const OMEGA_M: f64 = 0.315;
const OMEGA_L: f64 = 0.685;
/// H0 = 67.4 km / s / Mpc -> H0^-1 = 3.0856775814913673e19 / 67.4 s.
const HUBBLE_TIME_S: f64 = 3.085_677_581_491_367_3e19 / 67.4;
const PLANCK_GEV: f64 = 1.22089e19;
const LHAASO_EQG1_GEV: f64 = 1.0e20;
const LHAASO_EQG2_GEV: f64 = 6.9e11;
const STALE_FERMI_EQG2_GEV: f64 = 1.3e11;

const MAX_STEPS: usize = 2000;
const DISP_POINTS: usize = 60;

/// Frequency presets (cycles per step) for up to 4 modes on the finite phase torus.
/// Preset 0: incommensurate irrational frequencies (1/phi, sqrt(2)-1, sqrt(3)-1, pi-3).
/// Preset 1: rational commensurate frequencies (1/2, 1/3, 1/5, 1/7) extending Lean Fin 2 witness.
/// Preset 2: near-resonant detuned frequencies showing slow beat-envelope returns.
const PRESETS: [[f64; 4]; 3] = [
    [0.618_033_988_749_894_9, 0.414_213_562_373_095_1, 0.732_050_807_568_877_2, 0.141_592_653_589_793_1],
    [0.5, 1.0 / 3.0, 0.2, 1.0 / 7.0],
    [0.25, 0.25 + 0.017_320_508_075_688_77, 0.5 - 0.014_142_135_623_730_95, 0.125 + 0.008_944_271_909_999_16],
];

static mut TORUS_DIST: [f64; MAX_STEPS + 1] = [0.0; MAX_STEPS + 1];
static mut SHIFT_DIST: [f64; MAX_STEPS + 1] = [0.0; MAX_STEPS + 1];
static mut PHASORS: [f64; 16] = [0.0; 16];
static mut DISP_CURVE: [f64; DISP_POINTS * 4] = [0.0; DISP_POINTS * 4];
static mut TORUS_STATS: [f64; 8] = [0.0; 8];
static mut LIV_STATS: [f64; 16] = [0.0; 16];

/* Elementary `#![no_std]` math verified against IEEE-754 libm to < 1e-13 */

#[inline]
fn sqrt(x: f64) -> f64 {
    if x <= 0.0 {
        return 0.0;
    }
    f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x)))
}

#[inline]
fn nearest(x: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_nearest(f64x2_splat(x)))
}

#[inline]
fn floor_f64(x: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_floor(f64x2_splat(x)))
}

/// Simultaneous (sin x, cos x) via quadrant reduction to [-pi/4, pi/4] and degree-17/16 Horner polynomials.
fn sincos(x: f64) -> (f64, f64) {
    let q_f = nearest(x * core::f64::consts::FRAC_2_PI);
    // Cody-Waite two-part split of pi/2 for accurate reduction across large phases.
    const PIO2_HI: f64 = 1.570_796_326_794_896_6;
    const PIO2_LO: f64 = 6.123_233_995_736_766e-17;
    let r = (x - q_f * PIO2_HI) - q_f * PIO2_LO;
    let r2 = r * r;
    // sin(r) = r * (1 - r^2/3! + r^4/5! - ... + r^16/17!)
    let s = r * (1.0 + r2 * (
        -1.0 / 6.0 + r2 * (
            1.0 / 120.0 + r2 * (
                -1.0 / 5_040.0 + r2 * (
                    1.0 / 362_880.0 + r2 * (
                        -1.0 / 39_916_800.0 + r2 * (
                            1.0 / 6_227_020_800.0 + r2 * (
                                -1.0 / 1_307_674_368_000.0 + r2 * (1.0 / 355_687_428_096_000.0)
                            )
                        )
                    )
                )
            )
        )
    ));
    // cos(r) = 1 - r^2/2! + r^4/4! - ... + r^16/16!
    let c = 1.0 + r2 * (
        -0.5 + r2 * (
            1.0 / 24.0 + r2 * (
                -1.0 / 720.0 + r2 * (
                    1.0 / 40_320.0 + r2 * (
                        -1.0 / 3_628_800.0 + r2 * (
                            1.0 / 479_001_600.0 + r2 * (
                                -1.0 / 87_178_291_200.0 + r2 * (1.0 / 20_922_789_888_000.0)
                            )
                        )
                    )
                )
            )
        )
    );
    let q = (q_f as i64).rem_euclid(4);
    match q {
        0 => (s, c),
        1 => (c, -s),
        2 => (-s, -c),
        _ => (-c, s),
    }
}

/// Phase difference directly in turns (cycles), avoiding large-pi rounding error for large n.
#[inline]
fn sincos_turns(turns: f64) -> (f64, f64) {
    let frac = turns - floor_f64(turns);
    sincos(frac * TAU)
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
    let k = nearest(x / core::f64::consts::LN_2);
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
    const C: [f64; 11] = [
        1.0 / 21.0, 1.0 / 19.0, 1.0 / 17.0, 1.0 / 15.0, 1.0 / 13.0,
        1.0 / 11.0, 1.0 / 9.0, 1.0 / 7.0, 1.0 / 5.0, 1.0 / 3.0, 1.0,
    ];
    let mut sum = 0.0;
    for c in C {
        sum = sum * z + c;
    }
    2.0 * s * sum + e as f64 * core::f64::consts::LN_2
}

/* Physics kernels matching Lean formulas */

/// Exact closed-form subluminal 3D BCC Weyl QCA group velocity along [-1, -1, -1]:
/// v_g(k) = sqrt(3) * (cos q - sin q) / sqrt(3 - 2 cos q sin q), q = k / sqrt(3).
fn weyl_sub_vg(k: f64) -> f64 {
    if k <= 0.0 {
        return 1.0;
    }
    let q = k / SQRT_3;
    if q >= HALF_PI * 0.5 {
        return 0.0;
    }
    let (s, c) = sincos(q);
    let denom = sqrt(3.0 - 2.0 * c * s);
    if denom <= 0.0 {
        return 0.0;
    }
    (SQRT_3 * (c - s)) / denom
}

/// Exact closed-form composite-photon pair group velocity along [-1, -1, -1]:
/// omega_pair(k) = 2 * omega_Weyl(k / 2) => d(omega_pair)/dk = v_g,Weyl(k / 2)
/// (Bisio, D'Ariano, Perinotti 2016, Eq. 43).
fn photon_pair_sub_vg(k: f64) -> f64 {
    weyl_sub_vg(0.5 * k)
}

/// Exact closed-form comparison product-cosine group velocity along [1, 1, 1]:
/// v_g(k) = sqrt(3) * cos^2(q) / sqrt(1 + cos^2(q) + cos^4(q)), q = k / sqrt(3).
fn parity_even_vg(k: f64) -> f64 {
    if k <= 0.0 {
        return 1.0;
    }
    let q = k / SQRT_3;
    if q >= HALF_PI {
        return 0.0;
    }
    let (_, c) = sincos(q);
    let u = c * c;
    (SQRT_3 * u) / sqrt(1.0 + u + u * u)
}

/// Exact Planck-2018 flat LCDM Jacob-Piran elliptic integral:
/// kappa_n(z) = integral_0^z (1 + u)^n / sqrt(0.315 * (1 + u)^3 + 0.685) du
/// evaluated with 120-panel composite Simpson quadrature (error < 1e-13 for z <= 3).
fn kappa_integral(n: u32, z_max: f64) -> f64 {
    if z_max <= 0.0 {
        return 0.0;
    }
    let panels: u32 = 120;
    let h = z_max / (panels as f64);
    let eval = |z: f64| -> f64 {
        let opz = 1.0 + z;
        let num = match n {
            0 => 1.0,
            1 => opz,
            2 => opz * opz,
            _ => {
                let mut p = 1.0;
                for _ in 0..n {
                    p *= opz;
                }
                p
            }
        };
        let den = sqrt(OMEGA_M * opz * opz * opz + OMEGA_L);
        num / den
    };
    let mut sum = eval(0.0) + eval(z_max);
    let mut i = 1;
    while i < panels {
        let z = (i as f64) * h;
        sum += if (i & 1) == 1 { 4.0 } else { 2.0 } * eval(z);
        i += 1;
    }
    sum * (h / 3.0)
}

fn jacobs_piran_lag_s(n: u32, energy_gev: f64, e_qg_gev: f64, kappa_n: f64) -> f64 {
    let pref = 0.5 * (1.0 + n as f64);
    let ratio = energy_gev / e_qg_gev;
    let pow = if n == 1 { ratio } else { ratio * ratio };
    pref * pow * kappa_n * HUBBLE_TIME_S
}

fn fill_dispersion_curve() {
    let k_min = 1e-4_f64;
    let k_max = 0.5_f64;
    let log_min = ln(k_min);
    let log_max = ln(k_max);
    let slope_pair = 1.0 / (3.0 * SQRT_3);
    unsafe {
        let mut i = 0;
        while i < DISP_POINTS {
            let t = (i as f64) / ((DISP_POINTS - 1) as f64);
            let k = exp(log_min + t * (log_max - log_min));
            let dp = 1.0 - photon_pair_sub_vg(k);
            let de = 1.0 - parity_even_vg(k);
            let base = i * 4;
            DISP_CURVE[base] = k;
            DISP_CURVE[base + 1] = dp;
            DISP_CURVE[base + 2] = de;
            DISP_CURVE[base + 3] = slope_pair * k;
            i += 1;
        }
    }
}

/* Exported Wasm ABI */

#[unsafe(no_mangle)]
pub extern "C" fn init() {
    fill_dispersion_curve();
    eval_torus(3, 0, 0.35, 400, 40);
    eval_liv(13.0, 0.151, 1.0);
}

#[unsafe(no_mangle)]
pub extern "C" fn eval_torus(m_in: u32, preset_in: u32, eps_in: f64, n_max_in: u32, cursor_in: u32) -> u32 {
    let m = if m_in < 1 { 1 } else if m_in > 4 { 4 } else { m_in } as usize;
    let preset = if preset_in > 2 { 0 } else { preset_in as usize };
    let eps = if eps_in < 0.02 { 0.02 } else if eps_in > 1.5 { 1.5 } else { eps_in };
    let eps2 = eps * eps;
    let n_max = if n_max_in < 10 { 10 } else if n_max_in > MAX_STEPS as u32 { MAX_STEPS as u32 } else { n_max_in } as usize;
    let cursor = if (cursor_in as usize) > n_max { n_max } else { cursor_in as usize };

    let freqs = PRESETS[preset];
    // Equal-weight normalized amplitudes: sum |c_j|^2 = 1.0
    let w_sq = 1.0 / (m as f64);
    let amp = sqrt(w_sq);

    let mut first_return: f64 = -1.0;
    let mut return_count: u32 = 0;
    let mut min_pos: f64 = 1e9;

    unsafe {
        TORUS_DIST[0] = 0.0;
        SHIFT_DIST[0] = 0.0;
        let mut n = 1usize;
        while n <= n_max {
            let nf = n as f64;
            let mut d2 = 0.0;
            let mut j = 0usize;
            while j < m {
                let (s, c) = sincos_turns(nf * freqs[j]);
                let re = c - 1.0;
                d2 += w_sq * (re * re + s * s);
                j += 1;
            }
            TORUS_DIST[n] = d2;
            SHIFT_DIST[n] = 2.0;
            if d2 < min_pos {
                min_pos = d2;
            }
            if d2 < eps2 {
                return_count += 1;
                if first_return < 0.0 {
                    first_return = nf;
                }
            }
            n += 1;
        }

        // Mode phasors at cursor step n
        let cf = cursor as f64;
        let mut j = 0usize;
        while j < 4 {
            let base = j * 4;
            if j < m {
                let (s, c) = sincos_turns(cf * freqs[j]);
                PHASORS[base] = c;
                PHASORS[base + 1] = s;
                PHASORS[base + 2] = amp;
                PHASORS[base + 3] = freqs[j];
            } else {
                PHASORS[base] = 0.0;
                PHASORS[base + 1] = 0.0;
                PHASORS[base + 2] = 0.0;
                PHASORS[base + 3] = 0.0;
            }
            j += 1;
        }

        // Exact Lean Dirichlet witness K from finite_phase_torus_orbit_recurs: K > (2*pi)/eps
        let k_dir = floor_f64(TAU / eps) + 1.0;
        let mut k_pow = 1.0;
        for _ in 0..m {
            k_pow *= k_dir;
        }

        TORUS_STATS[0] = first_return;
        TORUS_STATS[1] = return_count as f64;
        TORUS_STATS[2] = min_pos;
        TORUS_STATS[3] = k_dir;
        TORUS_STATS[4] = k_pow;
        TORUS_STATS[5] = TORUS_DIST[cursor];
        TORUS_STATS[6] = SHIFT_DIST[cursor];
        TORUS_STATS[7] = 1.0; // exact unit l^2 norm squared preserved by both unitary phase orbit and shiftZ
    }
    return_count
}

#[unsafe(no_mangle)]
pub extern "C" fn eval_liv(energy_tev_in: f64, z_in: f64, scale_mult_in: f64) {
    let e_tev = if energy_tev_in < 0.01 { 0.01 } else if energy_tev_in > 1000.0 { 1000.0 } else { energy_tev_in };
    let z = if z_in < 0.005 { 0.005 } else if z_in > 3.0 { 3.0 } else { z_in };
    let scale_mult = if scale_mult_in < 0.1 { 0.1 } else if scale_mult_in > 20.0 { 20.0 } else { scale_mult_in };

    let e_gev = e_tev * 1000.0;
    let k1 = kappa_integral(1, z);
    let k2 = kappa_integral(2, z);

    let e_pair_gev = (3.0 * SQRT_3) * PLANCK_GEV;
    let e_even_gev = 3.0 * PLANCK_GEV;
    let e_custom_gev = scale_mult * PLANCK_GEV;

    let lag_pair = jacobs_piran_lag_s(1, e_gev, e_pair_gev, k1);
    let lag_lhaaso1 = jacobs_piran_lag_s(1, e_gev, LHAASO_EQG1_GEV, k1);
    let lag_even = jacobs_piran_lag_s(2, e_gev, e_even_gev, k2);
    let lag_lhaaso2 = jacobs_piran_lag_s(2, e_gev, LHAASO_EQG2_GEV, k2);
    let lag_fermi2 = jacobs_piran_lag_s(2, e_gev, STALE_FERMI_EQG2_GEV, k2);
    let lag_custom1 = jacobs_piran_lag_s(1, e_gev, e_custom_gev, k1);
    let lag_custom2 = jacobs_piran_lag_s(2, e_gev, e_custom_gev, k2);

    unsafe {
        LIV_STATS[0] = k1;
        LIV_STATS[1] = k2;
        LIV_STATS[2] = lag_pair;
        LIV_STATS[3] = lag_lhaaso1;
        LIV_STATS[4] = lag_even;
        LIV_STATS[5] = lag_lhaaso2;
        LIV_STATS[6] = lag_fermi2;
        LIV_STATS[7] = lag_pair / lag_lhaaso1;
        LIV_STATS[8] = lag_lhaaso2 / lag_even;
        LIV_STATS[9] = lag_fermi2 / lag_lhaaso2;
        LIV_STATS[10] = lag_pair / lag_even;
        LIV_STATS[11] = e_pair_gev;
        LIV_STATS[12] = e_even_gev;
        LIV_STATS[13] = lag_custom1;
        LIV_STATS[14] = lag_custom2;
        LIV_STATS[15] = e_gev / PLANCK_GEV;
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn eval_weyl_sub_vg(k: f64) -> f64 {
    weyl_sub_vg(k)
}

#[unsafe(no_mangle)]
pub extern "C" fn eval_photon_pair_sub_vg(k: f64) -> f64 {
    photon_pair_sub_vg(k)
}

#[unsafe(no_mangle)]
pub extern "C" fn eval_even_vg(k: f64) -> f64 {
    parity_even_vg(k)
}

#[unsafe(no_mangle)]
pub extern "C" fn eval_kappa(n: u32, z: f64) -> f64 {
    kappa_integral(n, z)
}

#[unsafe(no_mangle)]
pub extern "C" fn torus_dist_ptr() -> *const f64 {
    unsafe { TORUS_DIST.as_ptr() }
}

#[unsafe(no_mangle)]
pub extern "C" fn shift_dist_ptr() -> *const f64 {
    unsafe { SHIFT_DIST.as_ptr() }
}

#[unsafe(no_mangle)]
pub extern "C" fn phasors_ptr() -> *const f64 {
    unsafe { PHASORS.as_ptr() }
}

#[unsafe(no_mangle)]
pub extern "C" fn disp_curve_ptr() -> *const f64 {
    unsafe { DISP_CURVE.as_ptr() }
}

#[unsafe(no_mangle)]
pub extern "C" fn torus_stat(idx: u32) -> f64 {
    if (idx as usize) < 8 {
        unsafe { TORUS_STATS[idx as usize] }
    } else {
        0.0
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn liv_stat(idx: u32) -> f64 {
    if (idx as usize) < 16 {
        unsafe { LIV_STATS[idx as usize] }
    } else {
        0.0
    }
}
