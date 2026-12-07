#![no_std]

//! Bare-metal `#![no_std]` WebAssembly 240Hz Symplectic Mechanics & Negative-Control Engine.
//!
//! Simulates five integrators in lockstep over shared linear memory (zero JS glue):
//! - 0: Störmer–Verlet (symplectic 2nd-order, exact shadow invariant on HO, PP-0030/PP-0032)
//! - 1: Classical RK4 (non-symplectic 4th-order, secular energy drift, PP-0143)
//! - 2: Explicit Euler (non-symplectic 1st-order, secular energy blowup, PP-0142)
//! - 3: Yoshida 3-stage 4th-order symplectic composition (PP-0031)
//! - 4: State-dependent adaptive-h(q) Störmer–Verlet (non-symplectic counterexample, PP-0144)
//!
//! Supported conservative Hamiltonian systems (`system_id`):
//! - 0: 2D Double-Well Duffing Oscillator, H(q,p) = 1/2 p^2 - 1/2 q^2 + 1/4 q^4
//! - 1: Harmonic Oscillator, H(q,p) = 1/2 p^2 + 1/2 omega^2 q^2

use core::arch::wasm32::unreachable;
use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    unreachable()
}

pub const NUM_INTEGRATORS: usize = 5;
pub const RING_CAP: usize = 2048;
pub const SAMPLE_STRIDE: usize = 4; // [q, p, H_exact, H_shadow]
pub const STATS_LEN: usize = 48;

// Yoshida (1990) 4th-order symmetric 3-stage composition weights:
// w1 = 1 / (2 - 2^(1/3)), w0 = 1 - 2*w1 = -2^(1/3) / (2 - 2^(1/3))
const YOSHIDA_W1: f64 = 1.3512071919596578;
const YOSHIDA_W0: f64 = -1.7024143839193153;

// Clamp threshold solely to keep diverging Explicit Euler finite for Canvas2D rendering
const OVERFLOW_LIMIT: f64 = 1.0e5;

#[repr(C)]
struct ControlState {
    system_id: u32,
    ring_head: u32,
    ring_len: u32,
    step_count: u32,
    h: f64,
    omega: f64,
    q0: f64,
    p0: f64,
    h0_exact: f64,
    h0_shadow: f64,
    sim_time: f64,
    q: [f64; NUM_INTEGRATORS],
    p: [f64; NUM_INTEGRATORS],
    max_dh: [f64; NUM_INTEGRATORS],
    max_dhs: [f64; NUM_INTEGRATORS],
    overflow: [u8; NUM_INTEGRATORS],
}

static mut STATE: ControlState = ControlState {
    system_id: 0,
    ring_head: 0,
    ring_len: 0,
    step_count: 0,
    h: 0.12,
    omega: 1.0,
    q0: 1.35,
    p0: 0.25,
    h0_exact: 0.0,
    h0_shadow: 0.0,
    sim_time: 0.0,
    q: [0.0; NUM_INTEGRATORS],
    p: [0.0; NUM_INTEGRATORS],
    max_dh: [0.0; NUM_INTEGRATORS],
    max_dhs: [0.0; NUM_INTEGRATORS],
    overflow: [0; NUM_INTEGRATORS],
};

// Flat shared ring buffers: ring[integrator][slot * 4 + field]
// field 0 = q, 1 = p, 2 = H_exact, 3 = H_shadow
static mut RING: [f64; NUM_INTEGRATORS * RING_CAP * SAMPLE_STRIDE] =
    [0.0; NUM_INTEGRATORS * RING_CAP * SAMPLE_STRIDE];

// Flat scalar telemetry snapshot for zero-copy JS Float64Array read:
// [0]=system_id, [1]=step_count, [2]=ring_head, [3]=ring_len, [4]=ring_cap,
// [5]=h, [6]=omega, [7]=sim_time, [8]=h0_exact, [9]=h0_shadow,
// For each integrator i in 0..5, base = 12 + i * 7:
//   base+0 = q, base+1 = p, base+2 = H_exact, base+3 = H_shadow,
//   base+4 = max_abs_dH, base+5 = max_abs_dH_shadow, base+6 = overflow (0/1)
static mut STATS: [f64; STATS_LEN] = [0.0; STATS_LEN];

#[inline(always)]
fn abs_f64(x: f64) -> f64 {
    if x < 0.0 { -x } else { x }
}

#[inline(always)]
fn pot_v(sys: u32, omega: f64, q: f64) -> f64 {
    if sys == 0 {
        // Double-well Duffing: V(q) = -1/2 q^2 + 1/4 q^4
        let q2 = q * q;
        -0.5 * q2 + 0.25 * q2 * q2
    } else {
        // Harmonic oscillator: V(q) = 1/2 omega^2 q^2
        0.5 * omega * omega * q * q
    }
}

#[inline(always)]
fn grad_v(sys: u32, omega: f64, q: f64) -> f64 {
    if sys == 0 {
        // V'(q) = q^3 - q
        q * q * q - q
    } else {
        // V'(q) = omega^2 * q
        omega * omega * q
    }
}

#[inline(always)]
fn hess_v(sys: u32, omega: f64, q: f64) -> f64 {
    if sys == 0 {
        // V''(q) = 3 q^2 - 1
        3.0 * q * q - 1.0
    } else {
        // V''(q) = omega^2
        omega * omega
    }
}

#[inline(always)]
fn exact_energy(sys: u32, omega: f64, q: f64, p: f64) -> f64 {
    0.5 * p * p + pot_v(sys, omega, q)
}

#[inline(always)]
fn shadow_energy(sys: u32, omega: f64, h: f64, q: f64, p: f64) -> f64 {
    if sys == 1 {
        // Exact closed-form modified Hamiltonian for kick-drift-kick Störmer–Verlet
        // (PhysProof.Symplectic.verletHO_shadowHamiltonian_invariant, PP-0032):
        // H_tilde(q, p; h) = 1/2 p^2 + 1/2 omega^2 (1 - (h*omega)^2 / 4) q^2
        let hw = h * omega;
        0.5 * p * p + 0.5 * omega * omega * (1.0 - 0.25 * hw * hw) * q * q
    } else {
        // 2nd-order BCH modified (shadow) Hamiltonian for kick-drift-kick Störmer–Verlet
        // (Hairer, Lubich & Wanner 2006, IX.3):
        // H_tilde_2(q, p; h) = H(q, p) + (h^2 / 12) V''(q) p^2 - (h^2 / 24) (V'(q))^2
        let vp = grad_v(sys, omega, q);
        let vpp = hess_v(sys, omega, q);
        let h2 = h * h;
        exact_energy(sys, omega, q, p) + (h2 / 12.0) * vpp * p * p - (h2 / 24.0) * vp * vp
    }
}

#[inline(always)]
fn step_verlet(sys: u32, omega: f64, h: f64, q: f64, p: f64) -> (f64, f64) {
    let p_half = p - 0.5 * h * grad_v(sys, omega, q);
    let q_next = q + h * p_half;
    let p_next = p_half - 0.5 * h * grad_v(sys, omega, q_next);
    (q_next, p_next)
}

#[inline(always)]
fn step_rk4(sys: u32, omega: f64, h: f64, q: f64, p: f64) -> (f64, f64) {
    let k1q = p;
    let k1p = -grad_v(sys, omega, q);

    let q2 = q + 0.5 * h * k1q;
    let p2 = p + 0.5 * h * k1p;
    let k2q = p2;
    let k2p = -grad_v(sys, omega, q2);

    let q3 = q + 0.5 * h * k2q;
    let p3 = p + 0.5 * h * k2p;
    let k3q = p3;
    let k3p = -grad_v(sys, omega, q3);

    let q4 = q + h * k3q;
    let p4 = p + h * k3p;
    let k4q = p4;
    let k4p = -grad_v(sys, omega, q4);

    let q_next = q + (h / 6.0) * (k1q + 2.0 * k2q + 2.0 * k3q + k4q);
    let p_next = p + (h / 6.0) * (k1p + 2.0 * k2p + 2.0 * k3p + k4p);
    (q_next, p_next)
}

#[inline(always)]
fn step_euler(sys: u32, omega: f64, h: f64, q: f64, p: f64) -> (f64, f64) {
    let q_next = q + h * p;
    let p_next = p - h * grad_v(sys, omega, q);
    (q_next, p_next)
}

#[inline(always)]
fn step_yoshida4(sys: u32, omega: f64, h: f64, q: f64, p: f64) -> (f64, f64) {
    let (q1, p1) = step_verlet(sys, omega, YOSHIDA_W1 * h, q, p);
    let (q2, p2) = step_verlet(sys, omega, YOSHIDA_W0 * h, q1, p1);
    step_verlet(sys, omega, YOSHIDA_W1 * h, q2, p2)
}

#[inline(always)]
fn step_adaptive_verlet(sys: u32, omega: f64, h: f64, q: f64, p: f64) -> (f64, f64) {
    // Track 5A negative control (PP-0144): state-dependent step size h_eff(q) = h * (0.5 + 0.5 q^2)
    // capped at 2.5*h for numerical finiteness; breaks canonical symplectic 2-form immediately.
    let mut scale = 0.5 + 0.5 * q * q;
    if scale > 2.5 {
        scale = 2.5;
    }
    step_verlet(sys, omega, h * scale, q, p)
}

fn push_ring_and_sync_stats() {
    unsafe {
        let st = &mut *core::ptr::addr_of_mut!(STATE);
        let ring = &mut *core::ptr::addr_of_mut!(RING);
        let stats = &mut *core::ptr::addr_of_mut!(STATS);

        let slot = (st.ring_head as usize) % RING_CAP;
        for i in 0..NUM_INTEGRATORS {
            let qi = st.q[i];
            let pi = st.p[i];
            let he = exact_energy(st.system_id, st.omega, qi, pi);
            let hs = shadow_energy(st.system_id, st.omega, st.h, qi, pi);

            let dh = abs_f64(he - st.h0_exact);
            if dh > st.max_dh[i] && st.overflow[i] == 0 {
                st.max_dh[i] = dh;
            }
            let dhs = abs_f64(hs - st.h0_shadow);
            if dhs > st.max_dhs[i] && st.overflow[i] == 0 {
                st.max_dhs[i] = dhs;
            }

            let off = (i * RING_CAP + slot) * SAMPLE_STRIDE;
            ring[off] = qi;
            ring[off + 1] = pi;
            ring[off + 2] = he;
            ring[off + 3] = hs;

            let sb = 12 + i * 7;
            stats[sb] = qi;
            stats[sb + 1] = pi;
            stats[sb + 2] = he;
            stats[sb + 3] = hs;
            stats[sb + 4] = st.max_dh[i];
            stats[sb + 5] = st.max_dhs[i];
            stats[sb + 6] = if st.overflow[i] != 0 { 1.0 } else { 0.0 };
        }

        st.ring_head = ((slot + 1) % RING_CAP) as u32;
        if (st.ring_len as usize) < RING_CAP {
            st.ring_len += 1;
        }

        stats[0] = st.system_id as f64;
        stats[1] = st.step_count as f64;
        stats[2] = st.ring_head as f64;
        stats[3] = st.ring_len as f64;
        stats[4] = RING_CAP as f64;
        stats[5] = st.h;
        stats[6] = st.omega;
        stats[7] = st.sim_time;
        stats[8] = st.h0_exact;
        stats[9] = st.h0_shadow;
        stats[10] = st.q0;
        stats[11] = st.p0;
    }
}

#[no_mangle]
pub extern "C" fn reset(system_id: u32, q0: f64, p0: f64, h: f64, omega: f64) {
    let sys = if system_id == 1 { 1 } else { 0 };
    let h_safe = if h > 0.001 && h < 1.95 { h } else { 0.12 };
    let w_safe = if omega > 0.05 && omega < 10.0 { omega } else { 1.0 };

    unsafe {
        let st = &mut *core::ptr::addr_of_mut!(STATE);
        st.system_id = sys;
        st.ring_head = 0;
        st.ring_len = 0;
        st.step_count = 0;
        st.h = h_safe;
        st.omega = w_safe;
        st.q0 = q0;
        st.p0 = p0;
        st.sim_time = 0.0;
        st.h0_exact = exact_energy(sys, w_safe, q0, p0);
        st.h0_shadow = shadow_energy(sys, w_safe, h_safe, q0, p0);

        for i in 0..NUM_INTEGRATORS {
            st.q[i] = q0;
            st.p[i] = p0;
            st.max_dh[i] = 0.0;
            st.max_dhs[i] = 0.0;
            st.overflow[i] = 0;
        }
    }
    push_ring_and_sync_stats();
}

#[no_mangle]
pub extern "C" fn step_n(count: u32) -> u32 {
    let n = if count > 4096 { 4096 } else { count };
    for _ in 0..n {
        unsafe {
            let st = &mut *core::ptr::addr_of_mut!(STATE);
            let sys = st.system_id;
            let w = st.omega;
            let h = st.h;

            for i in 0..NUM_INTEGRATORS {
                if st.overflow[i] != 0 {
                    continue;
                }
                let (qn, pn) = match i {
                    0 => step_verlet(sys, w, h, st.q[i], st.p[i]),
                    1 => step_rk4(sys, w, h, st.q[i], st.p[i]),
                    2 => step_euler(sys, w, h, st.q[i], st.p[i]),
                    3 => step_yoshida4(sys, w, h, st.q[i], st.p[i]),
                    _ => step_adaptive_verlet(sys, w, h, st.q[i], st.p[i]),
                };
                if !qn.is_finite()
                    || !pn.is_finite()
                    || abs_f64(qn) > OVERFLOW_LIMIT
                    || abs_f64(pn) > OVERFLOW_LIMIT
                {
                    st.overflow[i] = 1;
                } else {
                    st.q[i] = qn;
                    st.p[i] = pn;
                }
            }
            st.step_count = st.step_count.wrapping_add(1);
            st.sim_time += h;
        }
        push_ring_and_sync_stats();
    }
    unsafe { (*core::ptr::addr_of!(STATE)).step_count }
}

#[no_mangle]
pub extern "C" fn ring_ptr() -> *const f64 {
    core::ptr::addr_of!(RING) as *const f64
}

#[no_mangle]
pub extern "C" fn stats_ptr() -> *const f64 {
    core::ptr::addr_of!(STATS) as *const f64
}

#[no_mangle]
pub extern "C" fn ring_cap() -> u32 {
    RING_CAP as u32
}

#[no_mangle]
pub extern "C" fn num_integrators() -> u32 {
    NUM_INTEGRATORS as u32
}

#[no_mangle]
pub extern "C" fn eval_hamiltonian(system_id: u32, omega: f64, q: f64, p: f64) -> f64 {
    let sys = if system_id == 1 { 1 } else { 0 };
    exact_energy(sys, omega, q, p)
}

#[no_mangle]
pub extern "C" fn eval_shadow(system_id: u32, omega: f64, h: f64, q: f64, p: f64) -> f64 {
    let sys = if system_id == 1 { 1 } else { 0 };
    shadow_energy(sys, omega, h, q, p)
}
