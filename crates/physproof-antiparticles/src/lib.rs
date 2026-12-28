//! Arithmetic of `#lab/antiparticles`: charges that move right at light speed on a line, a sender around 0 and a
//! receiver around `d`. Both devices are the smooth bump of `FourWorlds.here`, equal to 1 on |x| ≤ 1/2 and to 0 for
//! |x| ≥ 1, and act on the field in one short pulse: the sender at time 0, the receiver at time `t`. Only s = d − t
//! matters. Worlds: 0 with antiparticles, 1 without them, 2 empty sea, 3 charges that never move.
//!
//! Overlap of the two waves: I(s) = ∫₀^∞ p·f̂(p)²·e^(2πips) dp. With R(y) = ∫ f(x)·f(x+y) dx,
//! Im I(s) = −R′(s)/4π, which is exactly 0 for |s| ≥ 2, and Re I(s) = (1/4π²)·PV∫ R′(y)/(s−y) dy, which is not.
#![no_std]
#![allow(static_mut_refs)]

use core::arch::wasm32::*;
use core::f64::consts::{FRAC_2_PI, LN_2, PI, SQRT_2};

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

// ---------------------------------------------------------------- elementary functions

fn sqrt(x: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x)))
}
fn nearest(x: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_nearest(f64x2_splat(x)))
}
fn abs(x: f64) -> f64 {
    f64::from_bits(x.to_bits() & !(1 << 63))
}
fn exp(x: f64) -> f64 {
    if x < -700.0 {
        return 0.0;
    }
    const HI: f64 = 6.931_471_803_691_238e-1;
    const LO: f64 = 1.908_214_929_270_587_7e-10;
    let k = nearest(x / LN_2);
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
    if m > SQRT_2 {
        m *= 0.5;
        e += 1;
    }
    let s = (m - 1.0) / (m + 1.0);
    let z = s * s;
    let mut sum = 0.0;
    let mut n = 25.0;
    while n > 0.0 {
        sum = sum * z + 1.0 / n;
        n -= 2.0;
    }
    2.0 * s * sum + e as f64 * LN_2
}
fn sincos(x: f64) -> (f64, f64) {
    let q = nearest(x * FRAC_2_PI);
    let r = (x - q * 1.570_796_326_794_896_6) - q * 6.123_233_995_736_766e-17;
    let z = r * r;
    let (mut s, mut c) = (1.0, 1.0);
    let mut n = 18.0;
    while n > 0.0 {
        s = 1.0 - z * s / (n * (n + 1.0));
        c = 1.0 - z * c / (n * (n - 1.0));
        n -= 2.0;
    }
    s *= r;
    match (q as i64) & 3 {
        0 => (s, c),
        1 => (c, -s),
        2 => (-s, -c),
        _ => (-c, s),
    }
}

// ---------------------------------------------------------------- the devices and the overlap of their waves

const PER: usize = 128; // table points per unit of s
const FAR: usize = 13; // |s| up to this value
const SIZE: usize = PER * FAR + 4;
const HALF: usize = 2 * PER; // grid of step 1/256 on [0, 1]
static mut BUMP: [f64; HALF + 1] = [0.0; HALF + 1];
static mut SLOPE: [f64; HALF + 1] = [0.0; HALF + 1];
/// Re I(s)/I(0), Im I(s)/I(0) and R(s)/R(0) for s = i/PER.
static mut RE: [f64; SIZE] = [0.0; SIZE];
static mut IM: [f64; SIZE] = [0.0; SIZE];
static mut SEA: [f64; SIZE] = [0.0; SIZE];
static mut NORM: [f64; 2] = [0.0; 2];

/// The bump and its slope at x ≥ 0.
fn bump(x: f64) -> (f64, f64) {
    let u = 2.0 * (1.0 - x);
    if u >= 1.0 {
        return (1.0, 0.0);
    }
    if u <= 0.0 {
        return (0.0, 0.0);
    }
    let (a, b) = (exp(-1.0 / u), exp(-1.0 / (1.0 - u)));
    let all = a + b;
    (a / all, -2.0 * a * b * (1.0 / (u * u) + 1.0 / ((1.0 - u) * (1.0 - u))) / (all * all))
}
fn even(j: i64) -> f64 {
    unsafe { BUMP.get(j.unsigned_abs() as usize).copied().unwrap_or(0.0) }
}
fn odd(j: i64) -> f64 {
    let v = unsafe { SLOPE.get(j.unsigned_abs() as usize).copied().unwrap_or(0.0) };
    if j < 0 { -v } else { v }
}
/// R and R′ at m/256. The integrands are smooth and vanish at both ends, so the plain sum is accurate.
fn correlation(m: i64) -> (f64, f64) {
    let (mut r, mut slope) = (0.0, 0.0);
    let edge = HALF as i64;
    for j in -edge..=edge {
        let f = even(j);
        r += f * even(j + m);
        slope += f * odd(j + m);
    }
    (r / HALF as f64, slope / HALF as f64)
}

#[unsafe(no_mangle)]
pub extern "C" fn init() {
    unsafe {
        for j in 0..=HALF {
            (BUMP[j], SLOPE[j]) = bump(j as f64 / HALF as f64);
        }
        // R′ halfway between the table points: the principal value then needs no special care.
        let mut between = [0.0; 2 * PER];
        for (k, v) in between.iter_mut().enumerate() {
            *v = correlation(2 * k as i64 + 1).1;
        }
        for i in 0..SIZE {
            let s = i as f64 / PER as f64;
            let mut sum = 0.0;
            for (k, v) in between.iter().enumerate() {
                let y = (k as f64 + 0.5) / PER as f64;
                sum += v * 2.0 * y / (s * s - y * y); // y and −y together, R′ is odd
            }
            RE[i] = sum / PER as f64 / (4.0 * PI * PI);
            let (r, slope) = if i < 2 * PER { correlation(2 * i as i64) } else { (0.0, 0.0) };
            IM[i] = -slope / (4.0 * PI);
            SEA[i] = r;
        }
        IM[0] = 0.0; // R′ is odd
        NORM = [RE[0], SEA[0]];
        for i in 0..SIZE {
            RE[i] /= NORM[0];
            IM[i] /= NORM[0];
            SEA[i] /= NORM[1];
        }
    }
    pulses(PI / 2.0, PI / 2.0);
}

/// Cubic interpolation in a table that starts at 0 and continues evenly or oddly to the left.
fn read(table: &[f64], sign: f64, per: f64, s: f64) -> f64 {
    let at = |i: i64| {
        let v = table.get(i.unsigned_abs() as usize).copied().unwrap_or(0.0);
        if i < 0 { sign * v } else { v }
    };
    let x = abs(s) * per;
    let i = x as i64;
    let f = x - i as f64;
    let (a, b, c, d) = (at(i - 1), at(i), at(i + 1), at(i + 2));
    let v = b + f * ((c - a / 3.0 - b / 2.0 - d / 6.0) + f * ((a + c) / 2.0 - b + f * ((d - a) / 6.0 + (b - c) / 2.0)));
    if s < 0.0 { sign * v } else { v }
}
/// I(s)/I(0).
fn overlap(s: f64) -> (f64, f64) {
    let im = if abs(s) >= 2.0 { 0.0 } else { read(unsafe { &IM }, -1.0, PER as f64, s) };
    (read(unsafe { &RE }, 1.0, PER as f64, s), im)
}
/// R(s)/R(0), the overlap of two waves that keep their shape.
fn shape(s: f64) -> f64 {
    if abs(s) >= 2.0 { 0.0 } else { read(unsafe { &SEA }, 1.0, PER as f64, s) }
}
#[unsafe(no_mangle)]
pub extern "C" fn overlap_re(s: f64) -> f64 {
    overlap(s).0
}
#[unsafe(no_mangle)]
pub extern "C" fn overlap_im(s: f64) -> f64 {
    overlap(s).1
}
#[unsafe(no_mangle)]
pub extern "C" fn norm(which: u32) -> f64 {
    unsafe { NORM[which as usize & 1] }
}

// ---------------------------------------------------------------- the receiver with antiparticles, for any pulses

/// The receiver ends in its upper level with probability ⟨sin²(θ′|b|)⟩, where b = b(t) is the normal operator that it
/// absorbs with. Before that the sender has turned the vacuum into cos(θ|a|)Ω or a†/|a|·sin(θ|a|)Ω. The commutator
/// [b, a†] = 2i·Im I(s) makes e^(ir(b+b†)) shift a by −2·Im I(s)·r, and what is left is a Gaussian integral over the
/// complex plane. tests/lab_antiparticles.test.mjs compares the result with an evolution in a cut-off Fock space.
const STEP: f64 = 0.4;
fn characteristic(r: f64, g: (f64, f64), theta: f64) -> f64 {
    let shift = 2.0 * g.1 * r;
    let mut sum = 0.0;
    for i in -15..=15 {
        let x = i as f64 * STEP;
        let moved = x - shift;
        let mut column = 0.0;
        for j in 0..=13 {
            let y = j as f64 * STEP;
            let (p, q) = (sqrt(x * x + y * y), sqrt(moved * moved + y * y));
            let ((s1, c1), (s2, c2)) = (sincos(theta * p), sincos(theta * q));
            let along = if p * q > 0.0 { (x * moved + y * y) / (p * q) } else { 0.0 };
            let twice = if j == 0 { 1.0 } else { 2.0 };
            column += twice * exp(-y * y) * (c1 * c2 + s1 * s2 * along);
        }
        sum += column * exp(shift * x - x * x) * sincos(2.0 * g.0 * r * (x - g.1 * r)).1;
    }
    sum * exp(r * r * (g.0 * g.0 - g.1 * g.1 - 1.0)) * STEP * STEP / PI
}

/// Nodes and weights of the 10-point Gauss rule on [0, 1].
const NODES: [f64; 5] = [0.148_874_338_981_631_2, 0.433_395_394_129_247_2, 0.679_409_568_299_024_4, 0.865_063_366_688_984_5, 0.973_906_528_517_171_7];
const WEIGHTS: [f64; 5] = [0.295_524_224_714_752_9, 0.269_266_719_309_996_4, 0.219_086_362_515_982_04, 0.149_451_349_150_580_6, 0.066_671_344_308_688_14];

/// ⟨cos 2θ′|b|⟩ = χ(θ′) − ∫₀¹ (χ(θ′√(1−v²)) − χ(θ′))/v² dv, from cos kρ = d/dk ∫₀^k J₀(uρ)·u/√(k²−u²) du.
fn clicks_with(s: f64, theta: f64, reading: f64) -> f64 {
    let g = overlap(s);
    let end = characteristic(reading, g, theta);
    let mut mean = end;
    for (node, weight) in NODES.iter().zip(WEIGHTS) {
        for v in [0.5 - 0.5 * node, 0.5 + 0.5 * node] {
            mean -= 0.5 * weight * (characteristic(reading * sqrt(1.0 - v * v), g, theta) - end) / (v * v);
        }
    }
    0.5 * (1.0 - mean)
}

// ---------------------------------------------------------------- the four worlds

const FINE: f64 = 48.0;
static mut THETA: f64 = 0.0;
static mut READING: f64 = 0.0;
static mut DARK: f64 = 0.0;
/// Change by the sender with antiparticles, for s = i/FINE.
static mut WITH: [f64; 100] = [0.0; 100];

/// Sets the strength of both pulses. π/2 moves a lone charge from one device to the other for certain.
#[unsafe(no_mangle)]
pub extern "C" fn pulses(theta: f64, reading: f64) {
    unsafe {
        THETA = theta;
        READING = reading;
        DARK = clicks_with(2.0, 0.0, reading);
        for (i, v) in WITH.iter_mut().enumerate() {
            let s = i as f64 / FINE;
            *v = if i == 0 || s >= 2.0 { 0.0 } else { clicks_with(s, theta, reading) - DARK };
        }
    }
}

/// Chance of a click if the sender does nothing.
#[unsafe(no_mangle)]
pub extern "C" fn idle(world: u32) -> f64 {
    if world == 0 { unsafe { DARK } } else { 0.0 }
}

/// Chance of a click if the sender acts, minus the chance if it doesn't.
#[unsafe(no_mangle)]
pub extern "C" fn change(world: u32, t: f64, d: f64) -> f64 {
    let s = d - t;
    if world == 0 {
        return if abs(s) >= 2.0 { 0.0 } else { read(unsafe { &WITH }, 1.0, FINE, s) };
    }
    let size = match world {
        1 => {
            let (re, im) = overlap(s);
            re * re + im * im
        }
        2 => shape(s) * shape(s),
        _ => shape(d) * shape(d),
    };
    let (a, b) = unsafe { (sincos(THETA).0, sincos(READING).0) };
    size * a * a * b * b
}

/// Number of copies after which at least one click is missed with a chance of at most `error`.
#[unsafe(no_mangle)]
pub extern "C" fn copies(p: f64, error: f64) -> f64 {
    let x = p / (2.0 - p); // ln(1 − p) without loss for small p
    let z = x * x;
    let log = if p < 0.01 { -2.0 * x * (1.0 + z * (1.0 / 3.0 + z / 5.0)) } else { ln(1.0 - p) };
    let n = ln(error) / log;
    let whole = nearest(n);
    if whole < n { whole + 1.0 } else { whole }
}

// ---------------------------------------------------------------- pictures

const PIXELS: usize = 420 * 300;
static mut IMAGE: [u32; PIXELS] = [0; PIXELS];
static mut CURVE: [f64; 1024] = [0.0; 1024];

#[unsafe(no_mangle)]
pub extern "C" fn image_ptr() -> *const u32 {
    unsafe { IMAGE.as_ptr() }
}
#[unsafe(no_mangle)]
pub extern "C" fn curve_ptr() -> *const f64 {
    unsafe { CURVE.as_ptr() }
}

/// `change` for `n` times from 0 to `end`.
#[unsafe(no_mangle)]
pub extern "C" fn curve(world: u32, d: f64, end: f64, n: u32) {
    let n = (n as usize).clamp(2, 1024);
    for i in 0..n {
        unsafe { CURVE[i] = change(world, end * i as f64 / (n - 1) as f64, d) };
    }
}

fn shade(colour: u32, level: f64) -> u32 {
    let part = |by: u32| ((((colour >> by) & 255) as f64 * level) as u32) << by;
    0xff00_0000 | part(0) | part(8) | part(16)
}

/// Size of the change for a receiver at every place `x` (across) and time (upwards), on a logarithmic scale from
/// 10⁻⁵ to 1. `early` colours the readings that light from the sender could not have reached.
#[unsafe(no_mangle)]
pub extern "C" fn map(world: u32, w: u32, h: u32, x0: f64, x1: f64, end: f64, early: u32, late: u32) {
    let (w, h) = (w as usize, h as usize);
    if w * h > PIXELS {
        return;
    }
    for row in 0..h {
        let t = end * (1.0 - (row as f64 + 0.5) / h as f64);
        for column in 0..w {
            let x = x0 + (x1 - x0) * (column as f64 + 0.5) / w as f64;
            let v = abs(change(world, t, x));
            let level = if v > 1e-5 { 1.0 + ln(v) / (5.0 * core::f64::consts::LN_10) } else { 0.0 };
            let colour = if abs(x) - 2.0 > t { early } else { late };
            unsafe { IMAGE[row * w + column] = shade(colour, if level > 1.0 { 1.0 } else { level }) };
        }
    }
}

struct Random(u64);
impl Random {
    /// SplitMix64, as a number in [0, 1).
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        ((z ^ (z >> 31)) >> 11) as f64 / (1u64 << 53) as f64
    }
}

/// Reads `side`² copies of the receiver, each of which clicks with chance `p`, as one pixel per copy.
#[unsafe(no_mangle)]
pub extern "C" fn readings(p: f64, side: u32, seed: u32, stream: u32, on: u32, off: u32) -> u32 {
    let mut rng = Random(((seed as u64) << 32) | stream as u64);
    let mut clicks = 0;
    for i in 0..(side as usize * side as usize).min(PIXELS) {
        let click = rng.next() < p;
        clicks += click as u32;
        unsafe { IMAGE[i] = 0xff00_0000 | if click { on } else { off } };
    }
    clicks
}
