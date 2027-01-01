//! Arithmetic and seeded Haar-random pure state sampling for `#lab/tent`:
//! complex Gaussian / Haar-random pure states on `2^N` dimensions (`N <= 10`),
//! reduced density matrices `rho_A` across all cuts `k = 0..N`, exact eigenvalues
//! via complex Hermitian Householder tridiagonalization + implicit QL (`tql1`),
//! von Neumann entropy `S(rho_A)` (in nats), purity `tr(rho_A^2)`, analytic theorem
//! bounds, Page (1993) reference formula, and a fixed product-state `|0...0>` control.
//! Ordinary IEEE-754 floating-point code; no Lean proof covers this Wasm core.
#![no_std]
#![allow(static_mut_refs)]

use core::arch::wasm32::*;
use core::f64::consts::LN_2;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const MAX_QUBITS: usize = 10;
const MAX_DIM: usize = 1 << MAX_QUBITS; // 1024
const MAX_CUTS: usize = MAX_QUBITS + 1; // 11
const MAX_RANK: usize = 1 << (MAX_QUBITS / 2); // 32
const MAX_DRAWS: u32 = 64;

/* ---------------------------------------------------------------- elementary math */

#[inline]
fn f64_sqrt(x: f64) -> f64 {
    if x <= 0.0 {
        0.0
    } else {
        f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x)))
    }
}

#[inline]
fn hypot(a: f64, b: f64) -> f64 {
    let ax = a.abs();
    let ay = b.abs();
    if ax == 0.0 {
        ay
    } else if ay == 0.0 {
        ax
    } else if ax > ay {
        let r = ay / ax;
        ax * f64_sqrt(1.0 + r * r)
    } else {
        let r = ax / ay;
        ay * f64_sqrt(1.0 + r * r)
    }
}

#[inline]
fn copysign_f64(mag: f64, sign_src: f64) -> f64 {
    let m = mag.abs();
    if sign_src.is_sign_negative() { -m } else { m }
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

    #[inline]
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

    #[inline]
    fn uniform(&mut self) -> f64 {
        ((self.next_u64() >> 11) as f64) * (1.0 / 9_007_199_254_740_992.0)
    }

    /// Marsaglia polar transform: two independent standard normal N(0, 1) draws.
    #[inline]
    fn normal_pair(&mut self) -> (f64, f64) {
        loop {
            let u = 2.0 * self.uniform() - 1.0;
            let v = 2.0 * self.uniform() - 1.0;
            let s = u * u + v * v;
            if s > 0.0 && s < 1.0 {
                let scale = f64_sqrt(-2.0 * ln(s) / s);
                return (u * scale, v * scale);
            }
        }
    }
}

/* ---------------------------------------------------------------- analytic formulas */

/// Exact Haar mean subsystem purity `(m + n) / (m * n + 1)` (Lubkin 1978; proved in Lean).
#[unsafe(no_mangle)]
pub extern "C" fn haar_mean_purity(m: u32, n: u32) -> f64 {
    let mf = m as f64;
    let nf = n as f64;
    if mf <= 0.0 || nf <= 0.0 {
        return 0.0;
    }
    (mf + nf) / (mf * nf + 1.0)
}

/// Proved upper ceiling `min(ln m, ln n)` in nats.
#[unsafe(no_mangle)]
pub extern "C" fn tent_upper_bound(m: u32, n: u32) -> f64 {
    let r = if m < n { m } else { n };
    if r <= 1 { 0.0 } else { ln(r as f64) }
}

/// Proved tent lower bound `min(ln m, ln n) - ln 2` in nats (equals `-ln 2` at `m = 1` or `n = 1`).
#[unsafe(no_mangle)]
pub extern "C" fn tent_lower_bound(m: u32, n: u32) -> f64 {
    tent_upper_bound(m, n) - LN_2
}

/// Proved sharp purity-deficit lower bound `ln m - ln(1 + (m^2 - 1)/(m*n + 1))` in nats.
/// Algebraically symmetric: equals `-ln((m + n) / (m*n + 1))`.
#[unsafe(no_mangle)]
pub extern "C" fn sharp_lower_bound(m: u32, n: u32) -> f64 {
    let mf = m as f64;
    let nf = n as f64;
    if mf <= 1.0 || nf <= 1.0 {
        return 0.0;
    }
    ln(mf) - ln(1.0 + (mf * mf - 1.0) / (mf * nf + 1.0))
}

/// Page (1993) exact finite-dimensional mean entropy `H_{mn} - H_q - (p - 1)/(2q)`
/// where `p = min(m, n)`, `q = max(m, n)`. Computed reference only (not proved in Lean).
#[unsafe(no_mangle)]
pub extern "C" fn page_exact_formula(m: u32, n: u32) -> f64 {
    if m <= 1 || n <= 1 {
        return 0.0;
    }
    let (p, q) = if m <= n { (m, n) } else { (n, m) };
    let total = (p as u64) * (q as u64);
    let start = (q as u64) + 1;
    // Sum descending (smallest terms first) for higher floating-point accuracy.
    let mut harmonic_diff = 0.0;
    let mut j = total;
    while j >= start {
        harmonic_diff += 1.0 / (j as f64);
        j -= 1;
    }
    harmonic_diff - ((p - 1) as f64) / (2.0 * (q as f64))
}

/* ---------------------------------------------------------------- Hermitian eigensolver */

/// Scratch workspace for `r x r` Hermitian matrix (`r <= 32`) + Householder-QL vectors.
struct Scratch {
    ar: [f64; MAX_RANK * MAX_RANK],
    ai: [f64; MAX_RANK * MAX_RANK],
    ur: [f64; MAX_RANK],
    ui: [f64; MAX_RANK],
    pr: [f64; MAX_RANK],
    pi: [f64; MAX_RANK],
    d: [f64; MAX_RANK],
    e: [f64; MAX_RANK],
}

/// Reduces an `r x r` complex Hermitian matrix `(ar, ai)` to a real symmetric tridiagonal
/// matrix `(d[0..r], e[0..r])` via complex Householder reflections, then finds all eigenvalues
/// via implicit QL (`tql1`) and sorts them descending in `d[0..r]`.
fn hermitian_eigenvalues(sc: &mut Scratch, r: usize) {
    if r == 0 {
        return;
    }
    if r == 1 {
        sc.d[0] = sc.ar[0];
        return;
    }
    if r == 2 {
        let a = sc.ar[0];
        let b = sc.ar[3];
        let cr = sc.ar[1];
        let ci = sc.ai[1];
        let mid = 0.5 * (a + b);
        let half = 0.5 * (a - b);
        let rad = f64_sqrt(half * half + cr * cr + ci * ci);
        sc.d[0] = mid + rad;
        sc.d[1] = mid - rad;
        return;
    }

    // Step 1: Complex Householder tridiagonalization on columns i = r-1 down to 2.
    let mut i = r - 1;
    while i >= 2 {
        let l = i - 1;
        let mut scale = 0.0;
        for k in 0..=l {
            let idx = k * r + i;
            scale += sc.ar[idx].abs() + sc.ai[idx].abs();
        }
        sc.d[i] = sc.ar[i * r + i];
        if scale == 0.0 {
            sc.e[i] = 0.0;
            i -= 1;
            continue;
        }

        let inv_scale = 1.0 / scale;
        let mut g2 = 0.0;
        for k in 0..=l {
            let idx = k * r + i;
            let xr = sc.ar[idx] * inv_scale;
            let xi = sc.ai[idx] * inv_scale;
            sc.ur[k] = xr;
            sc.ui[k] = xi;
            g2 += xr * xr + xi * xi;
        }
        let g = f64_sqrt(g2);
        let xl_r = sc.ur[l];
        let xl_i = sc.ui[l];
        let f = hypot(xl_r, xl_i);
        let h = g2 + g * f;
        if f > 0.0 {
            let fac = g / f;
            sc.ur[l] = xl_r + xl_r * fac;
            sc.ui[l] = xl_i + xl_i * fac;
        } else {
            sc.ur[l] = g;
            sc.ui[l] = 0.0;
        }
        sc.e[i] = scale * g;

        if h > 0.0 {
            let inv_h = 1.0 / h;
            // p = (1/h) * A_{0..=l, 0..=l} * u
            let mut u_dot_p = 0.0;
            for j in 0..=l {
                let mut sr = 0.0;
                let mut si = 0.0;
                let row = j * r;
                for k in 0..=l {
                    let ar_jk = sc.ar[row + k];
                    let ai_jk = sc.ai[row + k];
                    let uk_r = sc.ur[k];
                    let uk_i = sc.ui[k];
                    sr += ar_jk * uk_r - ai_jk * uk_i;
                    si += ar_jk * uk_i + ai_jk * uk_r;
                }
                let pj_r = sr * inv_h;
                let pj_i = si * inv_h;
                sc.pr[j] = pj_r;
                sc.pi[j] = pj_i;
                u_dot_p += sc.ur[j] * pj_r + sc.ui[j] * pj_i;
            }
            let k_val = u_dot_p * (0.5 * inv_h);
            // q = p - K * u (stored in-place in pr, pi)
            for j in 0..=l {
                sc.pr[j] -= k_val * sc.ur[j];
                sc.pi[j] -= k_val * sc.ui[j];
            }
            // A <- A - u * q^H - q * u^H (preserving exact Hermiticity)
            for j in 0..=l {
                let uj_r = sc.ur[j];
                let uj_i = sc.ui[j];
                let qj_r = sc.pr[j];
                let qj_i = sc.pi[j];
                let row_j = j * r;
                sc.ar[row_j + j] -= 2.0 * (uj_r * qj_r + uj_i * qj_i);
                sc.ai[row_j + j] = 0.0;
                for k in (j + 1)..=l {
                    let uk_r = sc.ur[k];
                    let uk_i = sc.ui[k];
                    let qk_r = sc.pr[k];
                    let qk_i = sc.pi[k];
                    let dr = (uj_r * qk_r + uj_i * qk_i) + (qj_r * uk_r + qj_i * uk_i);
                    let di = (uj_i * qk_r - uj_r * qk_i) + (qj_i * uk_r - qj_r * uk_i);
                    let nr = sc.ar[row_j + k] - dr;
                    let ni = sc.ai[row_j + k] - di;
                    sc.ar[row_j + k] = nr;
                    sc.ai[row_j + k] = ni;
                    sc.ar[k * r + j] = nr;
                    sc.ai[k * r + j] = -ni;
                }
            }
        }
        i -= 1;
    }
    sc.d[1] = sc.ar[r + 1];
    sc.e[1] = hypot(sc.ar[1], sc.ai[1]);
    sc.d[0] = sc.ar[0];
    sc.e[0] = 0.0;

    // Step 2: Implicit QL with Wilkinson shift (EISPACK tql1) on (d[0..r], e[0..r]).
    for k in 1..r {
        sc.e[k - 1] = sc.e[k];
    }
    sc.e[r - 1] = 0.0;

    for l in 0..r {
        let mut iter = 0u32;
        loop {
            let mut m = l;
            while m < r - 1 {
                let dd = sc.d[m].abs() + sc.d[m + 1].abs();
                if sc.e[m].abs() + dd == dd {
                    break;
                }
                m += 1;
            }
            if m == l || iter >= 64 {
                break;
            }
            iter += 1;

            let mut g = (sc.d[l + 1] - sc.d[l]) / (2.0 * sc.e[l]);
            let r_val = hypot(g, 1.0);
            g = sc.d[m] - sc.d[l] + sc.e[l] / (g + copysign_f64(r_val, g));

            let mut s = 1.0;
            let mut c = 1.0;
            let mut p = 0.0;
            let mut deflated = false;
            let mut k = m;
            while k > l {
                k -= 1;
                let f = s * sc.e[k];
                let b = c * sc.e[k];
                let rr = hypot(f, g);
                sc.e[k + 1] = rr;
                if rr == 0.0 {
                    sc.d[k + 1] -= p;
                    sc.e[m] = 0.0;
                    deflated = true;
                    break;
                }
                s = f / rr;
                c = g / rr;
                g = sc.d[k + 1] - p;
                let t = (sc.d[k] - g) * s + 2.0 * c * b;
                p = s * t;
                sc.d[k + 1] = g + p;
                g = c * t - b;
            }
            if !deflated {
                sc.d[l] -= p;
                sc.e[l] = g;
                sc.e[m] = 0.0;
            }
        }
    }

    // Step 3: Insertion sort eigenvalues descending.
    for a in 1..r {
        let val = sc.d[a];
        let mut b = a;
        while b > 0 && sc.d[b - 1] < val {
            sc.d[b] = sc.d[b - 1];
            b -= 1;
        }
        sc.d[b] = val;
    }
}

/* ---------------------------------------------------------------- global state */

struct State {
    n_qubits: u32,
    draws: u32,
    seed: u32,
    mode: u32, // 0 = Haar random, 1 = product state |0...0> control

    // Last drawn normalized pure state vector psi in C^(2^N)
    psi_re: [f64; MAX_DIM],
    psi_im: [f64; MAX_DIM],

    // Per-cut statistics across k = 0..=N
    s_mean: [f64; MAX_CUTS],
    s_std: [f64; MAX_CUTS],
    s_min: [f64; MAX_CUTS],
    s_max: [f64; MAX_CUTS],
    p_mean: [f64; MAX_CUTS],
    p_std: [f64; MAX_CUTS],

    // Averaged sorted reduced density matrix eigenvalues for each cut k
    eig_mean: [[f64; MAX_RANK]; MAX_CUTS],

    scratch: Scratch,
}

static mut STATE: State = State {
    n_qubits: 8,
    draws: 1,
    seed: 20270101,
    mode: 0,
    psi_re: [0.0; MAX_DIM],
    psi_im: [0.0; MAX_DIM],
    s_mean: [0.0; MAX_CUTS],
    s_std: [0.0; MAX_CUTS],
    s_min: [0.0; MAX_CUTS],
    s_max: [0.0; MAX_CUTS],
    p_mean: [0.0; MAX_CUTS],
    p_std: [0.0; MAX_CUTS],
    eig_mean: [[0.0; MAX_RANK]; MAX_CUTS],
    scratch: Scratch {
        ar: [0.0; MAX_RANK * MAX_RANK],
        ai: [0.0; MAX_RANK * MAX_RANK],
        ur: [0.0; MAX_RANK],
        ui: [0.0; MAX_RANK],
        pr: [0.0; MAX_RANK],
        pi: [0.0; MAX_RANK],
        d: [0.0; MAX_RANK],
        e: [0.0; MAX_RANK],
    },
};

fn st() -> &'static mut State {
    unsafe { &mut STATE }
}

/// Evaluates reduced density matrix `G` (of size `r = min(m, n)`), returns `(purity, entropy)`
/// and leaves the sorted eigenvalues in `s.scratch.d[0..r]`.
fn evaluate_cut(s: &mut State, m: usize, n: usize) -> (f64, f64) {
    if m <= 1 || n <= 1 {
        s.scratch.d[0] = 1.0;
        return (1.0, 0.0);
    }

    let r = if m <= n { m } else { n };
    let mut purity = 0.0;

    if m <= n {
        // rho_A = C * C^H where C is m x n row-major: C[a, j] = psi[a * n + j].
        for a in 0..m {
            let base_a = a * n;
            let mut diag = 0.0;
            for j in 0..n {
                let re = s.psi_re[base_a + j];
                let im = s.psi_im[base_a + j];
                diag += re * re + im * im;
            }
            s.scratch.ar[a * r + a] = diag;
            s.scratch.ai[a * r + a] = 0.0;
            purity += diag * diag;

            for b in (a + 1)..m {
                let base_b = b * n;
                let mut gr = 0.0;
                let mut gi = 0.0;
                for j in 0..n {
                    let ar = s.psi_re[base_a + j];
                    let ai = s.psi_im[base_a + j];
                    let br = s.psi_re[base_b + j];
                    let bi = s.psi_im[base_b + j];
                    gr += ar * br + ai * bi;
                    gi += ai * br - ar * bi;
                }
                s.scratch.ar[a * r + b] = gr;
                s.scratch.ai[a * r + b] = gi;
                s.scratch.ar[b * r + a] = gr;
                s.scratch.ai[b * r + a] = -gi;
                purity += 2.0 * (gr * gr + gi * gi);
            }
        }
    } else {
        // rho_B = C^H * C where C is m x n row-major: C[i, a] = psi[i * n + a].
        for a in 0..n {
            let mut diag = 0.0;
            for i in 0..m {
                let idx = i * n + a;
                let re = s.psi_re[idx];
                let im = s.psi_im[idx];
                diag += re * re + im * im;
            }
            s.scratch.ar[a * r + a] = diag;
            s.scratch.ai[a * r + a] = 0.0;
            purity += diag * diag;

            for b in (a + 1)..n {
                let mut gr = 0.0;
                let mut gi = 0.0;
                for i in 0..m {
                    let row = i * n;
                    let ar = s.psi_re[row + a];
                    let ai = s.psi_im[row + a];
                    let br = s.psi_re[row + b];
                    let bi = s.psi_im[row + b];
                    gr += ar * br + ai * bi;
                    gi += ar * bi - ai * br;
                }
                s.scratch.ar[a * r + b] = gr;
                s.scratch.ai[a * r + b] = gi;
                s.scratch.ar[b * r + a] = gr;
                s.scratch.ai[b * r + a] = -gi;
                purity += 2.0 * (gr * gr + gi * gi);
            }
        }
    }

    hermitian_eigenvalues(&mut s.scratch, r);

    let mut entropy = 0.0;
    for idx in 0..r {
        let lam = s.scratch.d[idx];
        if lam > 1e-15 {
            entropy -= lam * ln(lam);
        }
    }
    (purity, entropy)
}

/// Configures total qubits `n_qubits in [2, 10]`, draw count `draws in [1, 64]`,
/// deterministic PRNG `seed`, and `mode` (`0` = Haar random, `1` = product state `|0...0>`),
/// then computes exact purity, von Neumann entropy, and sorted eigenspectra across all cuts `k = 0..=N`.
#[unsafe(no_mangle)]
pub extern "C" fn configure_and_run(n_qubits: u32, draws: u32, seed: u32, mode: u32) {
    let s = st();
    let nq = n_qubits.clamp(2, MAX_QUBITS as u32);
    let dr = draws.clamp(1, MAX_DRAWS);
    let md = if mode == 0 { 0 } else { 1 };
    s.n_qubits = nq;
    s.draws = dr;
    s.seed = seed;
    s.mode = md;

    let dim = 1usize << (nq as usize);
    let cuts = (nq as usize) + 1;

    let mut sum_s = [0.0f64; MAX_CUTS];
    let mut sum_s2 = [0.0f64; MAX_CUTS];
    let mut min_s = [f64::INFINITY; MAX_CUTS];
    let mut max_s = [f64::NEG_INFINITY; MAX_CUTS];
    let mut sum_p = [0.0f64; MAX_CUTS];
    let mut sum_p2 = [0.0f64; MAX_CUTS];

    for k in 0..MAX_CUTS {
        for j in 0..MAX_RANK {
            s.eig_mean[k][j] = 0.0;
        }
    }

    if md == 1 {
        // Fixed product basis state |0...0> (non-typical, non-unitary-invariant control).
        s.psi_re[0] = 1.0;
        s.psi_im[0] = 0.0;
        for i in 1..dim {
            s.psi_re[i] = 0.0;
            s.psi_im[i] = 0.0;
        }
        for k in 0..cuts {
            let m = 1usize << k;
            let n = 1usize << ((nq as usize) - k);
            let r = if m <= n { m } else { n };
            let (pur, ent) = evaluate_cut(s, m, n);
            s.s_mean[k] = ent;
            s.s_std[k] = 0.0;
            s.s_min[k] = ent;
            s.s_max[k] = ent;
            s.p_mean[k] = pur;
            s.p_std[k] = 0.0;
            for j in 0..r {
                let lam = s.scratch.d[j];
                s.eig_mean[k][j] = if lam > 0.0 { lam } else { 0.0 };
            }
        }
        return;
    }

    let mut rng = Rng::from_seed(seed);
    for _ in 0..dr {
        // Draw i.i.d. complex standard Gaussian vector and normalize to unit norm -> exact Haar state.
        let mut norm2 = 0.0;
        for i in 0..dim {
            let (gr, gi) = rng.normal_pair();
            s.psi_re[i] = gr;
            s.psi_im[i] = gi;
            norm2 += gr * gr + gi * gi;
        }
        let inv_norm = if norm2 > 0.0 { 1.0 / f64_sqrt(norm2) } else { 1.0 };
        for i in 0..dim {
            s.psi_re[i] *= inv_norm;
            s.psi_im[i] *= inv_norm;
        }

        for k in 0..cuts {
            let m = 1usize << k;
            let n = 1usize << ((nq as usize) - k);
            let r = if m <= n { m } else { n };
            let (pur, ent) = evaluate_cut(s, m, n);
            sum_s[k] += ent;
            sum_s2[k] += ent * ent;
            if ent < min_s[k] {
                min_s[k] = ent;
            }
            if ent > max_s[k] {
                max_s[k] = ent;
            }
            sum_p[k] += pur;
            sum_p2[k] += pur * pur;
            for j in 0..r {
                let lam = s.scratch.d[j];
                s.eig_mean[k][j] += if lam > 0.0 { lam } else { 0.0 };
            }
        }
    }

    let inv_dr = 1.0 / (dr as f64);
    for k in 0..cuts {
        let m = 1usize << k;
        let n = 1usize << ((nq as usize) - k);
        let r = if m <= n { m } else { n };
        let ms = sum_s[k] * inv_dr;
        let mp = sum_p[k] * inv_dr;
        s.s_mean[k] = ms;
        s.s_min[k] = min_s[k];
        s.s_max[k] = max_s[k];
        s.p_mean[k] = mp;
        if dr > 1 {
            let var_s = (sum_s2[k] - (dr as f64) * ms * ms) / ((dr - 1) as f64);
            let var_p = (sum_p2[k] - (dr as f64) * mp * mp) / ((dr - 1) as f64);
            s.s_std[k] = if var_s > 0.0 { f64_sqrt(var_s) } else { 0.0 };
            s.p_std[k] = if var_p > 0.0 { f64_sqrt(var_p) } else { 0.0 };
        } else {
            s.s_std[k] = 0.0;
            s.p_std[k] = 0.0;
        }
        for j in 0..r {
            s.eig_mean[k][j] *= inv_dr;
        }
    }
}

/* ---------------------------------------------------------------- getters */

#[unsafe(no_mangle)]
pub extern "C" fn n_qubits() -> u32 {
    st().n_qubits
}
#[unsafe(no_mangle)]
pub extern "C" fn draws() -> u32 {
    st().draws
}
#[unsafe(no_mangle)]
pub extern "C" fn seed() -> u32 {
    st().seed
}
#[unsafe(no_mangle)]
pub extern "C" fn mode() -> u32 {
    st().mode
}

#[inline]
fn cut_dims(k: u32) -> (u32, u32) {
    let nq = st().n_qubits;
    if k > nq {
        return (1, 1);
    }
    (1u32 << k, 1u32 << (nq - k))
}

#[unsafe(no_mangle)]
pub extern "C" fn cut_m(k: u32) -> u32 {
    cut_dims(k).0
}
#[unsafe(no_mangle)]
pub extern "C" fn cut_n(k: u32) -> u32 {
    cut_dims(k).1
}
#[unsafe(no_mangle)]
pub extern "C" fn cut_rank(k: u32) -> u32 {
    let (m, n) = cut_dims(k);
    if m < n { m } else { n }
}

#[unsafe(no_mangle)]
pub extern "C" fn cut_entropy_mean(k: u32) -> f64 {
    let s = st();
    let idx = k as usize;
    if idx <= s.n_qubits as usize { s.s_mean[idx] } else { 0.0 }
}
#[unsafe(no_mangle)]
pub extern "C" fn cut_entropy_std(k: u32) -> f64 {
    let s = st();
    let idx = k as usize;
    if idx <= s.n_qubits as usize { s.s_std[idx] } else { 0.0 }
}
#[unsafe(no_mangle)]
pub extern "C" fn cut_entropy_min(k: u32) -> f64 {
    let s = st();
    let idx = k as usize;
    if idx <= s.n_qubits as usize { s.s_min[idx] } else { 0.0 }
}
#[unsafe(no_mangle)]
pub extern "C" fn cut_entropy_max(k: u32) -> f64 {
    let s = st();
    let idx = k as usize;
    if idx <= s.n_qubits as usize { s.s_max[idx] } else { 0.0 }
}
#[unsafe(no_mangle)]
pub extern "C" fn cut_purity_mean(k: u32) -> f64 {
    let s = st();
    let idx = k as usize;
    if idx <= s.n_qubits as usize { s.p_mean[idx] } else { 0.0 }
}
#[unsafe(no_mangle)]
pub extern "C" fn cut_purity_std(k: u32) -> f64 {
    let s = st();
    let idx = k as usize;
    if idx <= s.n_qubits as usize { s.p_std[idx] } else { 0.0 }
}

#[unsafe(no_mangle)]
pub extern "C" fn cut_haar_purity(k: u32) -> f64 {
    let (m, n) = cut_dims(k);
    haar_mean_purity(m, n)
}
#[unsafe(no_mangle)]
pub extern "C" fn cut_upper_bound(k: u32) -> f64 {
    let (m, n) = cut_dims(k);
    tent_upper_bound(m, n)
}
#[unsafe(no_mangle)]
pub extern "C" fn cut_tent_lower(k: u32) -> f64 {
    let (m, n) = cut_dims(k);
    tent_lower_bound(m, n)
}
#[unsafe(no_mangle)]
pub extern "C" fn cut_sharp_lower(k: u32) -> f64 {
    let (m, n) = cut_dims(k);
    sharp_lower_bound(m, n)
}
#[unsafe(no_mangle)]
pub extern "C" fn cut_page_ref(k: u32) -> f64 {
    let (m, n) = cut_dims(k);
    page_exact_formula(m, n)
}

#[unsafe(no_mangle)]
pub extern "C" fn cut_eig(k: u32, idx: u32) -> f64 {
    let s = st();
    let ki = k as usize;
    let ji = idx as usize;
    if ki <= s.n_qubits as usize && ji < MAX_RANK {
        s.eig_mean[ki][ji]
    } else {
        0.0
    }
}

/// Real and imaginary parts of the last drawn normalized state vector (for independent test verification).
#[unsafe(no_mangle)]
pub extern "C" fn state_re(idx: u32) -> f64 {
    let s = st();
    let i = idx as usize;
    let dim = 1usize << (s.n_qubits as usize);
    if i < dim { s.psi_re[i] } else { 0.0 }
}
#[unsafe(no_mangle)]
pub extern "C" fn state_im(idx: u32) -> f64 {
    let s = st();
    let i = idx as usize;
    let dim = 1usize << (s.n_qubits as usize);
    if i < dim { s.psi_im[i] } else { 0.0 }
}
