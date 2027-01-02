#![no_std]
#![no_main]

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

// ---------------------------------------------------------------------------
// Zero-dependency IEEE-754 f64 elementary math (exp, ln, sqrt, abs, floor)
// ---------------------------------------------------------------------------

#[inline(always)]
fn fabs(x: f64) -> f64 {
    if x < 0.0 { -x } else { x }
}

#[inline(always)]
fn fsqrt(x: f64) -> f64 {
    if x <= 0.0 {
        return 0.0;
    }
    let mut g = f64::from_bits((x.to_bits() >> 1) + (0x3ff0_0000_0000_0000u64 >> 1));
    let mut i = 0;
    while i < 6 {
        g = 0.5 * (g + x / g);
        i += 1;
    }
    g
}

#[inline(always)]
fn ffloor(x: f64) -> f64 {
    let i = x as i64 as f64;
    if x < i { i - 1.0 } else { i }
}

#[inline(always)]
fn fmod1(x: f64) -> f64 {
    let r = x - ffloor(x);
    if r < 0.0 { r + 1.0 } else { r }
}

fn fexp(x: f64) -> f64 {
    if x < -700.0 {
        return 0.0;
    }
    if x > 700.0 {
        return f64::INFINITY;
    }
    const LN2: f64 = 0.6931471805599453;
    let k = ffloor(x / LN2 + 0.5) as i32;
    let r = x - (k as f64) * LN2;
    let mut sum = 1.0;
    let mut term = 1.0;
    let mut n = 1;
    while n <= 16 {
        term *= r / (n as f64);
        sum += term;
        n += 1;
    }
    // Multiply by 2^k via IEEE-754 exponent adjustment
    let scale = f64::from_bits(((k + 1023) as u64) << 52);
    sum * scale
}

fn fln(x: f64) -> f64 {
    if x <= 0.0 {
        return 0.0;
    }
    const LN2: f64 = 0.6931471805599453;
    let bits = x.to_bits();
    let exp = ((bits >> 52) & 0x7ff) as i32 - 1023;
    let mant = f64::from_bits((bits & 0x000f_ffff_ffff_ffff) | 0x3ff0_0000_0000_0000);
    // Reduce mant in [1, 2) via y = (m - 1) / (m + 1)
    let y = (mant - 1.0) / (mant + 1.0);
    let y2 = y * y;
    let mut sum = 0.0;
    let mut pow = y;
    let mut k = 1;
    while k <= 21 {
        sum += pow / (k as f64);
        pow *= y2;
        k += 2;
    }
    2.0 * sum + (exp as f64) * LN2
}

fn lgamma_int(n: u32) -> f64 {
    let mut acc = 0.0;
    let mut i = 2u32;
    while i <= n {
        acc += fln(i as f64);
        i += 1;
    }
    acc
}

fn log_comb(n: u32, k: u32) -> f64 {
    if k > n {
        return f64::NEG_INFINITY;
    }
    lgamma_int(n) - lgamma_int(k) - lgamma_int(n - k)
}

// ---------------------------------------------------------------------------
// Complex 4x4 Matrix Algebra for Live 2-Qubit GKSL Reference Solver
// ---------------------------------------------------------------------------

#[derive(Copy, Clone)]
struct C64 {
    re: f64,
    im: f64,
}

impl C64 {
    const ZERO: C64 = C64 { re: 0.0, im: 0.0 };
    #[inline(always)]
    fn new(re: f64, im: f64) -> Self { C64 { re, im } }
    #[inline(always)]
    fn add(self, o: Self) -> Self { C64 { re: self.re + o.re, im: self.im + o.im } }
    #[inline(always)]
    fn sub(self, o: Self) -> Self { C64 { re: self.re - o.re, im: self.im - o.im } }
    #[inline(always)]
    fn mul(self, o: Self) -> Self {
        C64 { re: self.re * o.re - self.im * o.im, im: self.re * o.im + self.im * o.re }
    }
    #[inline(always)]
    fn scale(self, s: f64) -> Self { C64 { re: self.re * s, im: self.im * s } }
    #[inline(always)]
    fn conj(self) -> Self { C64 { re: self.re, im: -self.im } }
    #[inline(always)]
    fn norm2(self) -> f64 { self.re * self.re + self.im * self.im }
}

type Mat4 = [C64; 16];

fn mat4_mul(a: &Mat4, b: &Mat4) -> Mat4 {
    let mut out = [C64::ZERO; 16];
    let mut i = 0;
    while i < 4 {
        let mut j = 0;
        while j < 4 {
            let mut s = C64::ZERO;
            let mut k = 0;
            while k < 4 {
                s = s.add(a[i * 4 + k].mul(b[k * 4 + j]));
                k += 1;
            }
            out[i * 4 + j] = s;
            j += 1;
        }
        i += 1;
    }
    out
}

fn mat4_dag(a: &Mat4) -> Mat4 {
    let mut out = [C64::ZERO; 16];
    let mut i = 0;
    while i < 4 {
        let mut j = 0;
        while j < 4 {
            out[i * 4 + j] = a[j * 4 + i].conj();
            j += 1;
        }
        i += 1;
    }
    out
}

fn gksl_rhs_4(h: &Mat4, l1: &Mat4, l1_dag: &Mat4, l1_dl: &Mat4, rho: &Mat4) -> Mat4 {
    let hr = mat4_mul(h, rho);
    let rh = mat4_mul(rho, h);
    let l_rho = mat4_mul(l1, rho);
    let l_rho_ld = mat4_mul(&l_rho, l1_dag);
    let ldl_r = mat4_mul(l1_dl, rho);
    let r_ldl = mat4_mul(rho, l1_dl);
    let minus_i = C64::new(0.0, -1.0);
    let mut out = [C64::ZERO; 16];
    let mut i = 0;
    while i < 16 {
        let comm = hr[i].sub(rh[i]).mul(minus_i);
        let anti = ldl_r[i].add(r_ldl[i]).scale(0.5);
        out[i] = comm.add(l_rho_ld[i].sub(anti));
        i += 1;
    }
    out
}

fn gksl_evolve_4(gamma: f64, dt: f64, j_coupling: f64, drive: f64, rho0: &Mat4) -> Mat4 {
    let mut h = [C64::ZERO; 16];
    h[1] = C64::new(drive, 0.0);
    h[2] = C64::new(drive, 0.0);
    h[3] = C64::new(j_coupling, 0.0);
    h[4] = C64::new(drive, 0.0);
    h[6] = C64::new(j_coupling, 0.0);
    h[7] = C64::new(drive, 0.0);
    h[8] = C64::new(drive, 0.0);
    h[9] = C64::new(j_coupling, 0.0);
    h[11] = C64::new(drive, 0.0);
    h[12] = C64::new(j_coupling, 0.0);
    h[13] = C64::new(drive, 0.0);
    h[14] = C64::new(drive, 0.0);

    let sg = fsqrt(if gamma > 0.0 { gamma } else { 0.0 });
    let mut l1 = [C64::ZERO; 16];
    l1[1] = C64::new(sg, 0.0);
    l1[11] = C64::new(sg, 0.0);
    let l1_dag = mat4_dag(&l1);
    let l1_dl = mat4_mul(&l1_dag, &l1);

    let mut term = *rho0;
    let mut acc = *rho0;
    let mut k = 1;
    while k <= 16 {
        let rhs = gksl_rhs_4(&h, &l1, &l1_dag, &l1_dl, &term);
        let factor = dt / (k as f64);
        let mut i = 0;
        while i < 16 {
            term[i] = rhs[i].scale(factor);
            acc[i] = acc[i].add(term[i]);
            i += 1;
        }
        k += 1;
    }
    acc
}

/// Export 1: Frobenius error of H=0 5-Kraus pure-dephasing surrogate vs true 2Q interacting GKSL
/// on Bell state |Phi+>. Reproduces 0.275044 at (gamma=0.2, dt=0.25, j=0.3, drive=0.4).
#[unsafe(no_mangle)]
pub extern "C" fn gksl_frob_gap(gamma: f64, dt: f64, j_coupling: f64, drive: f64) -> f64 {
    let mut rho_bell = [C64::ZERO; 16];
    rho_bell[0] = C64::new(0.5, 0.0);
    rho_bell[3] = C64::new(0.5, 0.0);
    rho_bell[12] = C64::new(0.5, 0.0);
    rho_bell[15] = C64::new(0.5, 0.0);

    let true_out = gksl_evolve_4(gamma, dt, j_coupling, drive, &rho_bell);
    let p_keep = fexp(-gamma * dt);
    let mut surr = rho_bell;
    surr[3] = surr[3].scale(p_keep);
    surr[12] = surr[12].scale(p_keep);

    let mut sq = 0.0;
    let mut i = 0;
    while i < 16 {
        sq += true_out[i].sub(surr[i]).norm2();
        i += 1;
    }
    fsqrt(sq)
}

/// Export 2: Max population divergence between Bell state |Phi+> and identical-diagonal decohered mix.
#[unsafe(no_mangle)]
pub extern "C" fn gksl_pop_gap(gamma: f64, dt: f64, j_coupling: f64, drive: f64) -> f64 {
    let mut rho_bell = [C64::ZERO; 16];
    rho_bell[0] = C64::new(0.5, 0.0);
    rho_bell[3] = C64::new(0.5, 0.0);
    rho_bell[12] = C64::new(0.5, 0.0);
    rho_bell[15] = C64::new(0.5, 0.0);

    let mut rho_diag = [C64::ZERO; 16];
    rho_diag[0] = C64::new(0.5, 0.0);
    rho_diag[15] = C64::new(0.5, 0.0);

    let ob = gksl_evolve_4(gamma, dt, j_coupling, drive, &rho_bell);
    let od = gksl_evolve_4(gamma, dt, j_coupling, drive, &rho_diag);
    let mut mx = 0.0;
    let mut i = 0;
    while i < 4 {
        let d = fabs(ob[i * 4 + i].re - od[i * 4 + i].re);
        if d > mx { mx = d; }
        i += 1;
    }
    mx
}

/// Export 3: 1-bit Landauer + W2 transport heat (`surrogate_mode=0` true vs `1` target-anchored wMin).
#[unsafe(no_mangle)]
pub extern "C" fn landauer_w2_heat(
    p0: f64, p1: f64, kbt: f64, mu: f64, tau: f64, length: f64, surrogate_mode: u32,
) -> f64 {
    let h2 = |p: f64| -> f64 {
        if p <= 0.0 || p >= 1.0 { 0.0 } else { -p * fln(p) - (1.0 - p) * fln(1.0 - p) }
    };
    let dh = h2(p0) - h2(p1);
    let landauer = if dh > 0.0 { kbt * dh } else { 0.0 };
    let denom = if mu * tau > 1e-12 { mu * tau } else { 1e-12 };
    let dp = if surrogate_mode == 0 { p1 - p0 } else { p1 - 0.5 };
    landauer + (length * dp) * (length * dp) / denom
}

/// Export 4: 3D Kronecker torus minimum distance to subtorus-void probe (0.25, 0.25, 0.0).
#[unsafe(no_mangle)]
pub extern "C" fn kronecker_torus_min_dist(w1: f64, w2: f64, w3: f64, steps: u32) -> f64 {
    let mut min_d = 999.0;
    let dt = 0.3719;
    let cap = if steps > 50_000 { 50_000 } else { steps };
    let mut n = 1u32;
    while n <= cap {
        let t = (n as f64) * dt;
        let a1 = fabs(fmod1(t * w1) - 0.25);
        let d1 = if a1 < 1.0 - a1 { a1 } else { 1.0 - a1 };
        let a2 = fabs(fmod1(t * w2) - 0.25);
        let d2 = if a2 < 1.0 - a2 { a2 } else { 1.0 - a2 };
        let a3 = fabs(fmod1(t * w3));
        let d3 = if a3 < 1.0 - a3 { a3 } else { 1.0 - a3 };
        let dist = fsqrt(d1 * d1 + d2 * d2 + d3 * d3);
        if dist < min_d { min_d = dist; }
        n += 1;
    }
    min_d
}

/// Export 5: Erdos-Turan asymptotic log-log slope gap vs claimed decay exponent.
#[unsafe(no_mangle)]
pub extern "C" fn discrepancy_slope_gap(claimed_exp: f64) -> f64 {
    let ref_slope = -fln((1.0 / 1_000_001.0) / (1.0 / 11.0)) / fln(100_000.0);
    fabs(ref_slope - claimed_exp)
}

/// Export 6: ZOH post-horizon trajectory max excursion beyond safe_r (demonstrates k+1 escape).
#[unsafe(no_mangle)]
pub extern "C" fn zoh_post_horizon_escape(x0: f64, kick: f64, safe_r: f64) -> f64 {
    let x1 = x0 * 0.54;
    let x2 = x1 * 0.14;
    let x3 = x2 - kick;
    let mut mx = 0.0;
    for v in [x0, x1, x2, x3] {
        let exc = fabs(v) - safe_r;
        if exc > mx { mx = exc; }
    }
    mx
}

/// Export 7: Exact Binomial(n, p_null) upper tail P[X >= k] (Delft N=245, K=196 -> 0.039078).
#[unsafe(no_mangle)]
pub extern "C" fn bell_binomial_tail(n: u32, k: u32, p_null: f64) -> f64 {
    if k == 0 { return 1.0; }
    if k > n || p_null <= 0.0 { return 0.0; }
    if p_null >= 1.0 { return 1.0; }
    let lp = fln(p_null);
    let lq = fln(1.0 - p_null);
    let mut sum = 0.0;
    let mut j = k;
    while j <= n {
        sum += fexp(log_comb(n, j) + (j as f64) * lp + ((n - j) as f64) * lq);
        j += 1;
    }
    if sum > 1.0 { 1.0 } else { sum }
}

/// Export 8: Critical setting-bias delta_crit solving E_{P_bias}[F] = 1 across 4 bias corners.
#[unsafe(no_mangle)]
pub extern "C" fn bell_nist_delta_crit(f00: f64, f01: f64, f10: f64, f11: f64) -> f64 {
    let c0 = 0.25 * (f00 + f01 + f10 + f11);
    if c0 >= 1.0 {
        return 0.0;
    }
    let mut best = 0.5;
    for sx in [-1.0f64, 1.0] {
        for sy in [-1.0f64, 1.0] {
            let c1 = 0.5 * (sx * (f00 + f01 - f10 - f11) + sy * (f00 - f01 + f10 - f11));
            let c2 = sx * sy * (f00 - f01 - f10 + f11);
            let c = c0 - 1.0;
            if fabs(c2) < 1e-15 {
                if c1 > 0.0 {
                    let r = -c / c1;
                    if r > 0.0 && r < best { best = r; }
                }
            } else {
                let disc = c1 * c1 - 4.0 * c2 * c;
                if disc >= 0.0 {
                    let sq = fsqrt(disc);
                    for r in [(-c1 - sq) / (2.0 * c2), (-c1 + sq) / (2.0 * c2)] {
                        if r > 0.0 && r < best { best = r; }
                    }
                }
            }
        }
    }
    best
}

/// Export 9: Finite-population hypergeometric LQAS 95% upper defect rate (smallest K/N with P[X<=k_obs]<=alpha).
#[unsafe(no_mangle)]
pub extern "C" fn hypergeom_upper_bound(pop_n: u32, sample_n: u32, k_obs: u32, alpha: f64) -> f64 {
    if pop_n == 0 || sample_n == 0 {
        return 1.0;
    }
    let n = if sample_n > pop_n { pop_n } else { sample_n };
    let denom = log_comb(pop_n, n);
    let mut big_k = k_obs + 1;
    while big_k <= pop_n {
        let mut p_le = 0.0;
        let mut j = 0u32;
        while j <= k_obs && j <= big_k {
            if n >= j && pop_n - big_k >= n - j {
                p_le += fexp(log_comb(big_k, j) + log_comb(pop_n - big_k, n - j) - denom);
            }
            j += 1;
        }
        if p_le <= alpha {
            return (big_k as f64) / (pop_n as f64);
        }
        big_k += 1;
    }
    1.0
}

/// Export 10: Anytime-valid Beta-Binomial(0.5, 19.5) Ville confidence sequence upper bound.
/// Uses 64-point Gauss-midpoint integration of Beta(0.5, 19.5) mixture likelihood ratio E[p^k (1-p)^(n-k)] / (q^k (1-q)^(n-k)) >= 1/alpha.
#[unsafe(no_mangle)]
pub extern "C" fn ville_beta_binom_upper(n: u32, k_obs: u32, alpha: f64) -> f64 {
    if n == 0 || alpha <= 0.0 {
        return 1.0;
    }
    let target = fln(1.0 / alpha);
    // Compute log-marginal under Beta(a=0.5, b=19.5) via midpoint quadrature on (0, 1)
    let mut w_sum = 0.0;
    let mut m_sum = 0.0;
    let grid = 80u32;
    let mut i = 0u32;
    while i < grid {
        let p = ((i as f64) + 0.5) / (grid as f64);
        let lp = -0.5 * fln(p) + 18.5 * fln(1.0 - p);
        let w = fexp(lp);
        w_sum += w;
        let lik = fexp((k_obs as f64) * fln(p) + ((n - k_obs) as f64) * fln(1.0 - p));
        m_sum += w * lik;
        i += 1;
    }
    let log_marg = fln(m_sum / w_sum);

    // Binary search smallest q in [k_obs/n, 1.0] where log_marg - log_lik(q) >= log(1/alpha)
    let mut lo = (k_obs as f64) / (n as f64);
    let mut hi = 1.0;
    let mut it = 0;
    while it < 40 {
        let mid = 0.5 * (lo + hi);
        let log_q = if mid <= 0.0 {
            if k_obs == 0 { 0.0 } else { f64::NEG_INFINITY }
        } else if mid >= 1.0 {
            if k_obs == n { 0.0 } else { f64::NEG_INFINITY }
        } else {
            (k_obs as f64) * fln(mid) + ((n - k_obs) as f64) * fln(1.0 - mid)
        };
        if log_marg - log_q >= target {
            hi = mid;
        } else {
            lo = mid;
        }
        it += 1;
    }
    hi
}
