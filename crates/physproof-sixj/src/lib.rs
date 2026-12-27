#![no_std]
#![no_main]
#![allow(static_mut_refs)]

//! Exact SU(2) Wigner 6j symbols for the page #lab/sixj. Spin labels are doubled spins n = 2j.
//! A value is kept as sign * r * prod p^(e_p / 2) with a big integer r and half-integer prime exponents, so that
//! products and sums of 6j symbols that share one radical are decided exactly. Floats are only read off at the end.

use core::arch::wasm32::{f64x2_extract_lane, f64x2_floor, f64x2_splat, f64x2_sqrt, unreachable};
use core::panic::PanicInfo;

#[panic_handler]
fn panic(_: &PanicInfo) -> ! {
    unreachable()
}

fn f64_sqrt(x: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x)))
}
fn f64_floor(x: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_floor(f64x2_splat(x)))
}

const LIMBS: usize = 40;
const PRIMES: [u32; 23] = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73, 79, 83];
const NP: usize = PRIMES.len();
const MAX_SPIN: u32 = 40;
const SIDE: usize = 25;
const PI: f64 = core::f64::consts::PI;

#[derive(Clone, Copy)]
struct Big {
    len: usize,
    limb: [u32; LIMBS],
}

static mut OVERFLOW: bool = false;

impl Big {
    const ZERO: Big = Big { len: 0, limb: [0; LIMBS] };
    fn one() -> Big {
        let mut b = Big::ZERO;
        b.len = 1;
        b.limb[0] = 1;
        b
    }
    fn mul_small(&mut self, m: u32) {
        let mut carry = 0u64;
        for x in self.limb[..self.len].iter_mut() {
            let v = *x as u64 * m as u64 + carry;
            *x = v as u32;
            carry = v >> 32;
        }
        self.push(carry as u32);
    }
    fn push(&mut self, x: u32) {
        if x == 0 {
            return;
        }
        if self.len == LIMBS {
            unsafe { OVERFLOW = true };
            return;
        }
        self.limb[self.len] = x;
        self.len += 1;
    }
    fn div_small(&mut self, d: u32) -> u32 {
        let mut rest = 0u64;
        for x in self.limb[..self.len].iter_mut().rev() {
            let v = (rest << 32) | *x as u64;
            *x = (v / d as u64) as u32;
            rest = v % d as u64;
        }
        self.trim();
        rest as u32
    }
    fn trim(&mut self) {
        while self.len > 0 && self.limb[self.len - 1] == 0 {
            self.len -= 1;
        }
    }
    fn less(&self, o: &Big) -> bool {
        if self.len != o.len {
            return self.len < o.len;
        }
        for i in (0..self.len).rev() {
            if self.limb[i] != o.limb[i] {
                return self.limb[i] < o.limb[i];
            }
        }
        false
    }
    fn add(&mut self, o: &Big) {
        let n = self.len.max(o.len);
        let mut carry = 0u64;
        for i in 0..n {
            let v = self.limb[i] as u64 + o.limb[i] as u64 + carry;
            self.limb[i] = v as u32;
            carry = v >> 32;
        }
        self.len = n;
        self.push(carry as u32);
    }
    /// self - o for o <= self
    fn sub(&mut self, o: &Big) {
        let mut borrow = 0i64;
        for i in 0..self.len {
            let v = self.limb[i] as i64 - o.limb[i] as i64 - borrow;
            borrow = (v < 0) as i64;
            self.limb[i] = v as u32;
        }
        self.trim();
    }
    fn mul(&self, o: &Big) -> Big {
        let mut out = Big::ZERO;
        if self.len == 0 || o.len == 0 {
            return out;
        }
        if self.len + o.len > LIMBS {
            unsafe { OVERFLOW = true };
            return out;
        }
        for i in 0..self.len {
            let mut carry = 0u64;
            for j in 0..o.len {
                let v = self.limb[i] as u64 * o.limb[j] as u64 + out.limb[i + j] as u64 + carry;
                out.limb[i + j] = v as u32;
                carry = v >> 32;
            }
            out.limb[i + o.len] = carry as u32;
        }
        out.len = self.len + o.len;
        out.trim();
        out
    }
    fn mul_pow(&mut self, p: u32, n: i32) {
        for _ in 0..n {
            self.mul_small(p);
        }
    }
    fn float(&self) -> f64 {
        let mut v = 0.0;
        for &x in self.limb[..self.len].iter().rev() {
            v = v * 4294967296.0 + x as f64;
        }
        v
    }
}

/// sign * r * prod p^(e_p / 2); r has no factor in PRIMES.
#[derive(Clone, Copy)]
struct Exact {
    neg: bool,
    r: Big,
    e: [i16; NP],
}

impl Exact {
    const ZERO: Exact = Exact { neg: false, r: Big::ZERO, e: [0; NP] };
    fn one() -> Exact {
        Exact { neg: false, r: Big::one(), e: [0; NP] }
    }
    fn is_zero(&self) -> bool {
        self.r.len == 0
    }
    fn times(&self, o: &Exact) -> Exact {
        if self.is_zero() || o.is_zero() {
            return Exact::ZERO;
        }
        let mut out = Exact { neg: self.neg != o.neg, r: self.r.mul(&o.r), e: self.e };
        for i in 0..NP {
            out.e[i] += o.e[i];
        }
        out
    }
    /// times n^(half / 2)
    fn times_root(mut self, mut n: u32, half: i16) -> Exact {
        for i in 0..NP {
            while n % PRIMES[i] == 0 {
                n /= PRIMES[i];
                self.e[i] += half;
            }
        }
        self
    }
    /// numerator, denominator and squarefree radicand of |value|
    fn parts(&self) -> (Big, Big, Big) {
        let (mut num, mut den, mut rad) = (self.r, Big::one(), Big::one());
        for i in 0..NP {
            let e = self.e[i] as i32;
            let whole = e.div_euclid(2);
            num.mul_pow(PRIMES[i], whole);
            den.mul_pow(PRIMES[i], -whole);
            rad.mul_pow(PRIMES[i], e.rem_euclid(2));
        }
        (num, den, rad)
    }
    fn float(&self) -> f64 {
        if self.is_zero() {
            return 0.0;
        }
        let (n, d, r) = self.parts();
        let v = n.float() / d.float() * f64_sqrt(r.float());
        if self.neg { -v } else { v }
    }
}

/// The sum of terms with one common radical. None if two terms have different radicals.
fn exact_sum(terms: &[Exact]) -> Option<Exact> {
    let mut low: Option<[i16; NP]> = None;
    for t in terms.iter().filter(|t| !t.is_zero()) {
        match low.as_mut() {
            None => low = Some(t.e),
            Some(l) => {
                for i in 0..NP {
                    if (l[i] - t.e[i]) % 2 != 0 {
                        return None;
                    }
                    l[i] = l[i].min(t.e[i]);
                }
            }
        }
    }
    let Some(low) = low else { return Some(Exact::ZERO) };
    let (mut plus, mut minus) = (Big::ZERO, Big::ZERO);
    for t in terms.iter().filter(|t| !t.is_zero()) {
        let mut r = t.r;
        for i in 0..NP {
            r.mul_pow(PRIMES[i], ((t.e[i] - low[i]) / 2) as i32);
        }
        if t.neg { minus.add(&r) } else { plus.add(&r) }
    }
    Some(reduced(plus, minus, low))
}

/// (plus - minus) * prod p^(e_p / 2), with the small primes moved into the exponents
fn reduced(mut plus: Big, mut minus: Big, mut e: [i16; NP]) -> Exact {
    let neg = plus.less(&minus);
    if neg {
        minus.sub(&plus);
        plus = minus;
    } else {
        plus.sub(&minus);
    }
    if plus.len == 0 {
        return Exact::ZERO;
    }
    for i in 0..NP {
        loop {
            let mut q = plus;
            if q.div_small(PRIMES[i]) != 0 {
                break;
            }
            plus = q;
            e[i] += 2;
        }
    }
    Exact { neg, r: plus, e }
}

/// Adds k times the prime exponents of n!.
fn factorial(e: &mut [i16; NP], n: u32, k: i16) {
    for i in 0..NP {
        let mut m = n / PRIMES[i];
        while m > 0 {
            e[i] += k * m as i16;
            m /= PRIMES[i];
        }
    }
}

fn triad(a: u32, b: u32, c: u32) -> bool {
    c <= a + b && a <= b + c && b <= a + c && (a + b + c) % 2 == 0
}

/// racah6j of SU2Racah6j.lean
fn sixj(a: u32, b: u32, c: u32, d: u32, e: u32, f: u32) -> Exact {
    let faces = [(a, b, c), (a, e, f), (d, b, f), (d, e, c)];
    if faces.iter().any(|&(x, y, z)| !triad(x, y, z)) {
        return Exact::ZERO;
    }
    let mut half = [0i16; NP];
    for &(x, y, z) in &faces {
        factorial(&mut half, (x + y - z) / 2, 1);
        factorial(&mut half, (x + z - y) / 2, 1);
        factorial(&mut half, (y + z - x) / 2, 1);
        factorial(&mut half, (x + y + z) / 2 + 1, -1);
    }
    let s = faces.map(|(x, y, z)| (x + y + z) / 2);
    let p = [(a + b + d + e) / 2, (b + c + e + f) / 2, (a + c + d + f) / 2];
    let from = s.into_iter().max().unwrap_or(0);
    let to = p.into_iter().min().unwrap_or(0);
    let exponents = |t: u32| {
        let mut v = [0i16; NP];
        factorial(&mut v, t + 1, 1);
        for x in s {
            factorial(&mut v, t - x, -1);
        }
        for x in p {
            factorial(&mut v, x - t, -1);
        }
        v
    };
    let mut low = [i16::MAX; NP];
    for t in from..=to {
        let v = exponents(t);
        for i in 0..NP {
            low[i] = low[i].min(v[i]);
        }
    }
    let (mut plus, mut minus) = (Big::ZERO, Big::ZERO);
    for t in from..=to {
        let v = exponents(t);
        let mut r = Big::one();
        for i in 0..NP {
            r.mul_pow(PRIMES[i], (v[i] - low[i]) as i32);
        }
        if t % 2 == 1 { minus.add(&r) } else { plus.add(&r) }
    }
    for i in 0..NP {
        half[i] += 2 * low[i];
    }
    reduced(plus, minus, half)
}

/* Exchange with the page: one text buffer, one buffer of f64, one of u32. */

static mut TEXT: [u8; 4096] = [0; 4096];
static mut TEXT_LEN: usize = 0;
static mut F: [f64; 4096] = [0.0; 4096];
static mut U: [u32; 256] = [0; 256];

#[unsafe(no_mangle)]
pub extern "C" fn text_ptr() -> *const u8 {
    core::ptr::addr_of!(TEXT) as *const u8
}
#[unsafe(no_mangle)]
pub extern "C" fn text_len() -> usize {
    unsafe { TEXT_LEN }
}
#[unsafe(no_mangle)]
pub extern "C" fn f_ptr() -> *const f64 {
    core::ptr::addr_of!(F) as *const f64
}
/// The page writes spin labels here; results that are integers come back here.
#[unsafe(no_mangle)]
pub extern "C" fn u_ptr() -> *mut u32 {
    core::ptr::addr_of_mut!(U) as *mut u32
}
#[unsafe(no_mangle)]
pub extern "C" fn overflowed() -> u32 {
    unsafe { OVERFLOW as u32 }
}

fn put(x: u8) {
    unsafe {
        if TEXT_LEN < TEXT.len() {
            TEXT[TEXT_LEN] = x;
            TEXT_LEN += 1;
        }
    }
}
fn put_big(mut b: Big) {
    let mut digits = [0u8; 400];
    let mut n = 0;
    loop {
        digits[n] = b'0' + b.div_small(10) as u8;
        n += 1;
        if b.len == 0 {
            break;
        }
    }
    for &d in digits[..n].iter().rev() {
        put(d);
    }
}
/// sign|num|den|rad|p|q with value = sign num/den sqrt(rad) = sign sqrt(p/q), both in lowest terms
fn put_exact(v: &Exact) {
    unsafe { TEXT_LEN = 0 };
    put(if v.is_zero() { b'0' } else if v.neg { b'-' } else { b'+' });
    if v.is_zero() {
        return;
    }
    let (n, d, r) = v.parts();
    let (mut p, mut q) = (v.r.mul(&v.r), Big::one());
    for i in 0..NP {
        p.mul_pow(PRIMES[i], v.e[i] as i32);
        q.mul_pow(PRIMES[i], -v.e[i] as i32);
    }
    for b in [n, d, r, p, q] {
        put(b'|');
        put_big(b);
    }
}

fn labels<const N: usize>() -> [u32; N] {
    let mut out = [0; N];
    for (i, x) in out.iter_mut().enumerate() {
        *x = unsafe { U[i] }.min(MAX_SPIN);
    }
    out
}

const SYMMETRIES: [[usize; 6]; 7] = [
    [1, 0, 2, 4, 3, 5], // swap12
    [0, 2, 1, 3, 5, 4], // swap23
    [2, 1, 0, 5, 4, 3], // swap13
    [1, 2, 0, 4, 5, 3], // cycle_cols
    [3, 4, 2, 0, 1, 5], // flip12
    [3, 1, 5, 0, 4, 2], // flip13
    [0, 4, 5, 3, 1, 2], // flip23
];

/// U[0..6] := the labels after symmetry k, in the order of the Lean theorems
#[unsafe(no_mangle)]
pub extern "C" fn symmetry(k: usize) {
    let s = labels::<6>();
    for i in 0..6 {
        unsafe { U[i] = s[SYMMETRIES[k % 7][i]] };
    }
}

/// Reads U[0..6]. Text: exact value. F: value, (c+1)(f+1) value^2, largest |difference| over the orbit.
/// U[8]: number of different labelings in the orbit of the 24 symmetries, U[9]: 1 if all have exactly this value.
/// Returns four bits, one for each admissible triad (abc, aef, dbf, dec).
#[unsafe(no_mangle)]
pub extern "C" fn tetrahedron() -> u32 {
    let [a, b, c, d, e, f] = labels::<6>();
    let v = sixj(a, b, c, d, e, f);
    put_exact(&v);
    let x = v.float();
    let mut orbit = [[0u32; 6]; 24];
    orbit[0] = [a, b, c, d, e, f];
    let (mut n, mut i) = (1, 0);
    while i < n {
        for k in [0, 1, 4] {
            let next = SYMMETRIES[k].map(|j| orbit[i][j]);
            if !orbit[..n].contains(&next) {
                orbit[n] = next;
                n += 1;
            }
        }
        i += 1;
    }
    let same = orbit[..n].iter().all(|&[a, b, c, d, e, f]| {
        let w = sixj(a, b, c, d, e, f);
        w.neg == v.neg && w.e == v.e && w.r.len == v.r.len && w.r.limb == v.r.limb
    });
    unsafe {
        F[0] = x;
        F[1] = (c + 1) as f64 * (f + 1) as f64 * x * x;
        U[8] = n as u32;
        U[9] = same as u32;
    }
    [(a, b, c), (a, e, f), (d, b, f), (d, e, c)].iter().enumerate().map(|(i, &(x, y, z))| (triad(x, y, z) as u32) << i).sum()
}

/* Geometry with edge lengths j + 1/2 */

type V3 = [f64; 3];
fn minus(a: V3, b: V3) -> V3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn dot(a: V3, b: V3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn cross(a: V3, b: V3) -> V3 {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn sin_cos(x: f64) -> (f64, f64) {
    let turns = f64_floor(x / (2.0 * PI) + 0.5);
    let y = (x - turns * 2.0 * PI) / 8.0;
    let (mut s, mut c, mut ts, mut tc) = (0.0, 0.0, y, 1.0);
    let mut k = 0.0;
    while k < 20.0 {
        s += ts;
        c += tc;
        ts *= -y * y / ((k + 2.0) * (k + 3.0));
        tc *= -y * y / ((k + 1.0) * (k + 2.0));
        k += 2.0;
    }
    for _ in 0..3 {
        (s, c) = (2.0 * s * c, c * c - s * s);
    }
    (s, c)
}
/// angle in [0, pi] with this cosine and sine (sine >= 0), up to a common factor
fn angle(mut c: f64, mut s: f64) -> f64 {
    let n = f64_sqrt(c * c + s * s);
    c /= n;
    s /= n;
    // three half angles, then the series of atan
    for _ in 0..4 {
        c = f64_sqrt(((1.0 + c) / 2.0).max(0.0));
        s /= 2.0 * c;
    }
    let t = s / c;
    let (mut sum, mut term, mut k) = (0.0, t, 1.0);
    while k < 32.0 {
        sum += term / k;
        term *= -t * t;
        k += 2.0;
    }
    16.0 * sum
}

const EDGES: [(usize, usize); 6] = [(0, 1), (1, 2), (0, 2), (2, 3), (0, 3), (1, 3)];

fn lengths(n: [u32; 6]) -> [f64; 6] {
    n.map(|x| (x + 1) as f64 / 2.0)
}

/// Vertices and volume of the Euclidean tetrahedron with these edge lengths, if there is one.
fn embed([a, b, c, d, e, f]: [f64; 6]) -> Option<([V3; 4], f64)> {
    let x3 = (a * a + c * c - b * b) / (2.0 * a);
    let y3 = c * c - x3 * x3;
    if y3 <= 1e-9 {
        return None;
    }
    let y3 = f64_sqrt(y3);
    let x4 = (a * a + e * e - f * f) / (2.0 * a);
    let y4 = (e * e - d * d + x3 * x3 + y3 * y3 - 2.0 * x3 * x4) / (2.0 * y3);
    let z4 = e * e - x4 * x4 - y4 * y4;
    if z4 <= 1e-9 {
        return None;
    }
    let z4 = f64_sqrt(z4);
    Some(([[0.0; 3], [a, 0.0, 0.0], [x3, y3, 0.0], [x4, y4, z4]], a * y3 * z4 / 6.0))
}

/// The Ponzano-Regge estimate cos(sum (j + 1/2) theta + pi/4) / sqrt(12 pi V), theta = exterior dihedral angles.
fn ponzano_regge(l: [f64; 6]) -> f64 {
    let Some((v, volume)) = embed(l) else { return f64::NAN };
    let mut phase = PI / 4.0;
    for (i, &(p, q)) in EDGES.iter().enumerate() {
        let (r, s) = EDGES[(i + 3) % 6];
        let axis = minus(v[q], v[p]);
        let (m, k) = (cross(axis, minus(v[r], v[p])), cross(axis, minus(v[s], v[p])));
        let turned = cross(m, k);
        phase += l[i] * (PI - angle(dot(m, k), f64_sqrt(dot(turned, turned))));
    }
    sin_cos(phase).1 / f64_sqrt(12.0 * PI * volume)
}

/// Reads U[0..6]. F: x, y, depth of the four vertices, seen after a turn; then the volume.
/// Returns bit 0: the Euclidean tetrahedron exists (else a regular one is given); bits 1..6: edge is behind;
/// bits 7..10: the face abc, aef, dbf, dec looks away.
#[unsafe(no_mangle)]
pub extern "C" fn view(yaw: f64, pitch: f64) -> u32 {
    let n = labels::<6>();
    let found = embed(lengths(n));
    let mut flags = found.is_some() as u32;
    let (mut v, volume) = found.unwrap_or_else(|| (embed([1.0; 6]).unwrap().0, f64::NAN));
    // Centre of the smallest ball around the four vertices, so that no turn leaves the picture.
    let mut mid = v[0];
    for i in 0..400 {
        let far = |p: &V3| dot(minus(*p, mid), minus(*p, mid));
        let mut last = v[0];
        for p in &v {
            if far(p) > far(&last) {
                last = *p;
            }
        }
        for k in 0..3 {
            mid[k] += (last[k] - mid[k]) / (i + 2) as f64;
        }
    }
    let ((sy, cy), (sp, cp)) = (sin_cos(yaw), sin_cos(pitch));
    let mut size: f64 = 0.0;
    for p in v.iter_mut() {
        let [x, y, z] = minus(*p, mid);
        size = size.max(f64_sqrt(x * x + y * y + z * z));
        let (x, z) = (x * cy + z * sy, z * cy - x * sy);
        *p = [x, y * cp - z * sp, z * cp + y * sp];
    }
    unsafe {
        for (i, p) in v.iter().enumerate() {
            for k in 0..3 {
                F[3 * i + k] = p[k] / size;
            }
        }
        F[12] = volume;
    }
    // Faces as vertex triples, with the fourth vertex; a face looks away if that vertex is in front of it.
    let faces = [(0, 1, 2, 3), (0, 1, 3, 2), (1, 2, 3, 0), (0, 2, 3, 1)];
    let mut away = [false; 4];
    for (i, &(p, q, r, s)) in faces.iter().enumerate() {
        let normal = cross(minus(v[q], v[p]), minus(v[r], v[p]));
        away[i] = (dot(normal, minus(v[s], v[p])) > 0.0) == (normal[2] > 0.0);
        flags |= (away[i] as u32) << (7 + i);
    }
    for (i, &(p, q)) in EDGES.iter().enumerate() {
        let behind = faces.iter().enumerate().all(|(k, &(x, y, z, _))| ![x, y, z].contains(&p) || ![x, y, z].contains(&q) || away[k]);
        flags |= (behind as u32) << (1 + i);
    }
    flags
}

/// Varies label k of U[0..6] over all admissible values. U[16..]: the values; F: 6j, Ponzano-Regge estimate (or NaN).
/// F[256..]: 241 samples of the estimate as a function of a real label from the first to the last value.
/// Returns the number of labels.
#[unsafe(no_mangle)]
pub extern "C" fn scan(k: usize) -> usize {
    let mut n = labels::<6>();
    let mut count = 0;
    for x in 0..=2 * MAX_SPIN {
        n[k % 6] = x;
        let [a, b, c, d, e, f] = n;
        if !(triad(a, b, c) && triad(a, e, f) && triad(d, b, f) && triad(d, e, c)) || x > MAX_SPIN {
            continue;
        }
        unsafe {
            U[16 + count] = x;
            F[2 * count] = sixj(a, b, c, d, e, f).float();
            F[2 * count + 1] = ponzano_regge(lengths(n));
        }
        count += 1;
    }
    if count > 0 {
        let mut l = lengths(n);
        let (from, to) = unsafe { (U[16] as f64, U[15 + count] as f64) };
        for i in 0..=240 {
            l[k % 6] = (from + (to - from) * i as f64 / 240.0 + 1.0) / 2.0;
            unsafe { F[256 + i] = ponzano_regge(l) };
        }
    }
    count
}

/* Biedenharn-Elliott */

static mut TERMS: [Exact; 2 * SIDE + 2] = [Exact::ZERO; 2 * SIDE + 2];

fn clebsch_gordan(a: u32, b: u32) -> impl Iterator<Item = u32> {
    (a.abs_diff(b)..=a + b).step_by(2)
}

/// U[0..9] = n1 n2 n3 n4 n12 n34 n123 n234 N (each at most 24). change: 0 = the theorem, 1 = without the phase,
/// 2 = the sign of term `which` reversed. F: left side, its two factors, right side, difference;
/// from F[8] on, for each term: n23, term, sum so far, the three 6j symbols, sign of the phase.
/// U[10] = 1 if both sides agree exactly, 0 if not. Returns the number of terms.
#[unsafe(no_mangle)]
pub extern "C" fn pentagon(change: u32, which: usize) -> usize {
    let n = labels::<9>().map(|x| x.min(24));
    let [n1, n2, n3, n4, n12, n34, n123, n234, nn] = n;
    let (l1, l2) = (sixj(n12, n3, n123, n4, nn, n34), sixj(n1, n2, n12, n34, nn, n234));
    let left = l1.times(&l2);
    let mut count = 0;
    let mut sum = 0.0;
    for x in clebsch_gordan(n2, n3) {
        let three = [sixj(n1, n2, n12, n3, n123, x), sixj(n1, x, n123, n4, nn, n234), sixj(n2, n3, x, n4, n234, n34)];
        let odd = (n.iter().sum::<u32>() + x) / 2 % 2 == 1;
        let mut term = three[0].times(&three[1]).times(&three[2]).times_root(x + 1, 2);
        if change != 1 {
            term.neg ^= odd;
        }
        if change == 2 && which == count {
            term.neg ^= true;
        }
        let value = term.float();
        sum += value;
        unsafe {
            TERMS[count] = term;
            let at = 8 + 7 * count;
            F[at] = x as f64;
            F[at + 1] = value;
            F[at + 2] = sum;
            for k in 0..3 {
                F[at + 3 + k] = three[k].float();
            }
            F[at + 6] = if odd { -1.0 } else { 1.0 };
        }
        count += 1;
    }
    unsafe {
        let mut minus_left = left;
        minus_left.neg ^= true;
        TERMS[count] = minus_left;
        F[0] = left.float();
        F[1] = l1.float();
        F[2] = l2.float();
        F[3] = sum;
        F[4] = sum - F[0];
        U[10] = exact_sum(&TERMS[..count + 1]).is_some_and(|d| d.is_zero()) as u32;
    }
    count
}

static mut SEED: u32 = 0x2545_f491;
#[unsafe(no_mangle)]
pub extern "C" fn seed(s: u32) {
    unsafe { SEED = s | 1 };
}
fn random(below: u32) -> u32 {
    unsafe {
        SEED ^= SEED << 13;
        SEED ^= SEED >> 17;
        SEED ^= SEED << 5;
        (SEED >> 8) % below
    }
}
fn pick(a: u32, b: u32) -> u32 {
    a.abs_diff(b) + 2 * random(a.min(b) + 1)
}

/// U[0..9] := labels up to `max` for which all fixed triads hold, with at least `least` nonzero terms (if soon found).
#[unsafe(no_mangle)]
pub extern "C" fn random_pentagon(max: u32, least: usize) {
    let max = max.clamp(1, 24);
    for attempt in 0..400 {
        let leaf = || 1 + random(max);
        let (n1, n2, n3, n4) = (leaf(), leaf(), leaf(), leaf());
        let n12 = pick(n1, n2);
        let n34 = pick(n3, n4);
        let n123 = pick(n12, n3);
        let nn = pick(n123, n4);
        let n234 = pick(n2, n34);
        let n = [n1, n2, n3, n4, n12, n34, n123, n234, nn];
        if n.iter().any(|&x| x > max) || !triad(n12, n34, nn) || !triad(n1, n234, nn) {
            continue;
        }
        unsafe { U[..9].copy_from_slice(&n) };
        let count = pentagon(0, 0);
        let used = (0..count).filter(|&i| unsafe { !TERMS[i].is_zero() }).count();
        if used >= least && unsafe { F[0] } != 0.0 || attempt == 399 {
            return;
        }
    }
    unsafe { U[..9].copy_from_slice(&[2, 2, 2, 2, 2, 2, 2, 2, 2]) };
}

/* Recoupling matrix */

static mut CELLS: [[Exact; SIDE]; SIDE] = [[Exact::ZERO; SIDE]; SIDE];

/// U[0..4] = a b d e (each at most 24). Matrix M(c, f) = (-1)^((a+b+d+e)/2) sqrt((c+1)(f+1)) {a b c; d e f}.
/// U[16..]: the labels c, U[64..]: the labels f. F[0]: largest |M M^T - 1|, F[1]: largest |M^T M - 1|,
/// F[2]: largest (c+1)(f+1){}^2; from F[8]: M by rows, from F[1024]: M M^T, from F[2048]: M^T M.
/// U[10] = 1 if M M^T = 1 and M^T M = 1 exactly. Returns the side of the matrix.
#[unsafe(no_mangle)]
pub extern "C" fn matrix() -> usize {
    let [a, b, d, e] = labels::<4>().map(|x| x.min(24));
    let (mut rows, mut cols) = (0, 0);
    unsafe {
        for c in clebsch_gordan(a, b).filter(|&c| triad(d, e, c)) {
            U[16 + rows] = c;
            rows += 1;
        }
        for f in clebsch_gordan(b, d).filter(|&f| triad(a, e, f)) {
            U[64 + cols] = f;
            cols += 1;
        }
    }
    let n = rows.min(cols);
    let odd = (a + b + d + e) / 2 % 2 == 1;
    let mut most: f64 = 0.0;
    for i in 0..n {
        for j in 0..n {
            let (c, f) = unsafe { (U[16 + i], U[64 + j]) };
            let mut m = sixj(a, b, c, d, e, f).times_root(c + 1, 1).times_root(f + 1, 1);
            m.neg ^= odd;
            let x = m.float();
            most = most.max(x * x);
            unsafe {
                CELLS[i][j] = m;
                F[8 + i * n + j] = x;
            }
        }
    }
    let mut exact = rows == cols;
    let mut worst = [0.0f64; 2];
    let mut terms = [Exact::ZERO; SIDE + 1];
    for side in 0..2 {
        for i in 0..n {
            for k in 0..n {
                let mut sum = 0.0;
                for j in 0..n {
                    let (x, y) = unsafe { if side == 0 { (&CELLS[i][j], &CELLS[k][j]) } else { (&CELLS[j][i], &CELLS[j][k]) } };
                    terms[j] = x.times(y);
                    sum += unsafe { if side == 0 { F[8 + i * n + j] * F[8 + k * n + j] } else { F[8 + j * n + i] * F[8 + j * n + k] } };
                }
                let target = (i == k) as u32 as f64;
                terms[n] = if i == k { Exact::one() } else { Exact::ZERO };
                terms[n].neg = true;
                exact &= exact_sum(&terms[..n + 1]).is_some_and(|v| v.is_zero());
                let off = sum - target;
                worst[side] = worst[side].max(if off < 0.0 { -off } else { off });
                unsafe { F[1024 * (side + 1) + i * n + k] = sum };
            }
        }
    }
    unsafe {
        F[0] = worst[0];
        F[1] = worst[1];
        F[2] = most;
        U[10] = exact as u32;
    }
    n
}
