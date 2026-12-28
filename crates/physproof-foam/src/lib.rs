//! Arithmetic of `#lab/foam`. The conventions are those of the Lean modules
//! `PhysProof.Foundations.Pregeometry.SpinNetworkFunction` and `SpinfoamBoundaryExamples`.
#![no_std]
#![allow(clippy::needless_range_loop)]

use core::arch::wasm32::{f64x2_extract_lane, f64x2_splat, f64x2_sqrt, unreachable};
use core::ops::{Add, Mul, Neg, Sub};

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

/* Numbers */

#[derive(Clone, Copy)]
struct C(f64, f64);
const O: C = C(0.0, 0.0);
const ONE: C = C(1.0, 0.0);
impl Add for C {
    type Output = C;
    fn add(self, b: C) -> C {
        C(self.0 + b.0, self.1 + b.1)
    }
}
impl Sub for C {
    type Output = C;
    fn sub(self, b: C) -> C {
        C(self.0 - b.0, self.1 - b.1)
    }
}
impl Mul for C {
    type Output = C;
    fn mul(self, b: C) -> C {
        C(self.0 * b.0 - self.1 * b.1, self.0 * b.1 + self.1 * b.0)
    }
}
impl Neg for C {
    type Output = C;
    fn neg(self) -> C {
        C(-self.0, -self.1)
    }
}
impl C {
    fn conj(self) -> C {
        C(self.0, -self.1)
    }
    fn abs(self) -> f64 {
        sqrt(self.0 * self.0 + self.1 * self.1)
    }
}

fn sqrt(x: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x)))
}

const PI: f64 = core::f64::consts::PI;

/// Cosine and sine of an angle in degrees, exact at every multiple of 90.
fn cos_sin(deg: f64) -> (f64, f64) {
    let q = (deg / 90.0 + if deg < 0.0 { -0.5 } else { 0.5 }) as i64;
    let x = (deg - 90.0 * q as f64) * PI / 180.0;
    let (mut c, mut s, mut term) = (0.0, 0.0, 1.0);
    let mut n = 0;
    while n < 20 {
        match n % 4 {
            0 => c += term,
            1 => s += term,
            2 => c -= term,
            _ => s -= term,
        }
        n += 1;
        term *= x / n as f64;
    }
    match q.rem_euclid(4) {
        0 => (c, s),
        1 => (-s, c),
        2 => (-c, -s),
        _ => (s, -c),
    }
}

/* SU(2) and its two representations */

type M2 = [[C; 2]; 2];
type M3 = [[C; 3]; 3];
const ID: M2 = [[ONE, O], [O, ONE]];

/// `pauli` in Lean.
const PAULI: [M2; 3] = [
    [[O, ONE], [ONE, O]],
    [[O, C(0.0, -1.0)], [C(0.0, 1.0), O]],
    [[ONE, O], [O, C(-1.0, 0.0)]],
];

fn mul(a: &M2, b: &M2) -> M2 {
    let mut r = [[O; 2]; 2];
    for i in 0..2 {
        for j in 0..2 {
            r[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j];
        }
    }
    r
}
/// The inverse of a special unitary matrix is its conjugate transpose.
fn inv(a: &M2) -> M2 {
    [[a[0][0].conj(), a[1][0].conj()], [a[0][1].conj(), a[1][1].conj()]]
}
/// w + i (x σ₀ + y σ₁ + z σ₂) for a unit quaternion.
fn quaternion(w: f64, x: f64, y: f64, z: f64) -> M2 {
    [[C(w, z), C(y, x)], [C(-y, x), C(w, -z)]]
}
/// `su2FundRep`, in the upper left corner.
fn fund(g: &M2) -> M3 {
    let mut r = [[O; 3]; 3];
    for i in 0..2 {
        for j in 0..2 {
            r[i][j] = g[i][j];
        }
    }
    r
}
/// `su2AdjRep`: ½ tr(σ_k g σ_l g⁻¹).
fn adj(g: &M2) -> M3 {
    let mut r = [[O; 3]; 3];
    let back = inv(g);
    for k in 0..3 {
        for l in 0..3 {
            let p = mul(&PAULI[k], &mul(&mul(g, &PAULI[l]), &back));
            r[k][l] = C(0.5, 0.0) * (p[0][0] + p[1][1]);
        }
    }
    r
}
fn transpose(m: M3) -> M3 {
    let mut r = m;
    for i in 0..3 {
        for j in 0..3 {
            r[i][j] = m[j][i];
        }
    }
    r
}

const DIM: [usize; 3] = [2, 2, 3];
/// `thetaSrc`, `thetaTgt`: 0 is `false`, 1 is `true`.
const SRC: [usize; 3] = [0, 1, 0];
const TGT: [usize; 3] = [1, 0, 1];

/// `thetaRep`, and with `flipped` the face labels `thetaFlippedRep`: face 0 carries `dualRep su2FundRep`.
fn face_rep(f: usize, flipped: bool, g: &M2) -> M3 {
    match f {
        0 if flipped => transpose(fund(&inv(g))),
        2 => adj(g),
        _ => fund(g),
    }
}
/// `bdryRep`: the face label if the orientations match, else its dual, g ↦ (ρ g⁻¹)ᵀ.
fn bdry_rep(f: usize, flipped: bool, g: &M2) -> M3 {
    if flipped && f == 0 { transpose(face_rep(f, flipped, &inv(g))) } else { face_rep(f, flipped, g) }
}

const THETA: u32 = 0; // thetaTensor
const BAD: u32 = 1; // badThetaBdryTensor
const DUAL: u32 = 2; // the dual network: dual representations and conjugate tensors
const FLIPPED: u32 = 4;

/// The vertex tensors, evaluated on the indices at the starts (`a`) and ends (`b`) of the edges.
fn tensor(kind: u32, v: usize, a: &[usize; 3], b: &[usize; 3]) -> C {
    if v == 1 {
        C(0.5, 0.0) * PAULI[b[2]][b[0]][a[1]]
    } else if kind == BAD {
        if a[0] == 0 && b[1] == 0 && a[2] == 2 { ONE } else { O }
    } else {
        PAULI[a[2]][b[1]][a[0]]
    }
}

/// `spinNetworkFunction`, term by term: Σ_a Σ_b (Π_e ρ_e(h_e)(a_e, b_e)) Π_v ι_v(a, b).
fn network(mode: u32, h: &[M2; 3]) -> C {
    let flipped = mode & FLIPPED != 0;
    let kind = mode & 3;
    let rep = |e: usize| if kind == DUAL { transpose(bdry_rep(e, flipped, &inv(&h[e]))) } else { bdry_rep(e, flipped, &h[e]) };
    let r = [rep(0), rep(1), rep(2)];
    let mut sum = O;
    for i in 0..12 {
        let a = [i % DIM[0], i / 2 % DIM[1], i / 4];
        for j in 0..12 {
            let b = [j % DIM[0], j / 2 % DIM[1], j / 4];
            let t = tensor(kind, 0, &a, &b) * tensor(kind, 1, &a, &b);
            let t = if kind == DUAL { t.conj() } else { t };
            sum = sum + r[0][a[0]][b[0]] * r[1][a[1]][b[1]] * r[2][a[2]][b[2]] * t;
        }
    }
    sum
}

/// `gaugeTransform`: g(src e) h_e g(tgt e)⁻¹.
fn gauge(g: &[M2; 2], h: &[M2; 3]) -> [M2; 3] {
    let mut r = *h;
    for e in 0..3 {
        r[e] = mul(&mul(&g[SRC[e]], &h[e]), &inv(&g[TGT[e]]));
    }
    r
}

/* State */

const TRAIL: usize = 2000;
struct State {
    io: [f64; 4096],
    el: [M2; 5], // h₀, h₁, h₂, g(false), g(true)
    ang: [[f64; 3]; 5],
    rng: u64,
    trail: [[C; 2]; TRAIL],
    len: usize,
    total: usize,
    dev: [f64; 2],
    amp: [[f64; 2]; 2],
}
static mut STATE: State = State {
    io: [0.0; 4096],
    el: [ID; 5],
    ang: [[0.0; 3]; 5],
    rng: 0x9e37_79b9_7f4a_7c15,
    trail: [[O; 2]; TRAIL],
    len: 0,
    total: 0,
    dev: [0.0; 2],
    amp: [[1.0; 2]; 2],
};
fn st() -> &'static mut State {
    // One thread, and no export calls another one.
    unsafe { &mut *(&raw mut STATE) }
}
struct Out {
    n: usize,
}
impl Out {
    fn put(&mut self, x: f64) {
        if self.n < 4096 {
            unsafe { io().add(self.n).write(x) };
            self.n += 1;
        }
    }
    fn c(&mut self, z: C) {
        self.put(z.0);
        self.put(z.1);
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn io() -> *mut f64 {
    unsafe { (&raw mut STATE.io) as *mut f64 }
}
#[unsafe(no_mangle)]
pub extern "C" fn seed(x: f64) {
    st().rng = (x as u64).wrapping_mul(0x2545_f491_4f6c_dd1d) | 1;
}
fn random() -> f64 {
    let s = st();
    s.rng ^= s.rng << 13;
    s.rng ^= s.rng >> 7;
    s.rng ^= s.rng << 17;
    (s.rng.wrapping_mul(0x2545_f491_4f6c_dd1d) >> 11) as f64 / (1u64 << 53) as f64
}
/// Haar measure: a uniform point of the 4-ball, scaled to length one.
fn haar() -> M2 {
    loop {
        let q = [0; 4].map(|_: i32| 2.0 * random() - 1.0);
        let n = q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3];
        if n > 0.01 && n < 1.0 {
            let s = 1.0 / sqrt(n);
            return quaternion(q[0] * s, q[1] * s, q[2] * s, q[3] * s);
        }
    }
}

/// Element i = exp(iψ n·σ), with the axis n at polar angle `pol` and azimuth `az`; all in degrees.
#[unsafe(no_mangle)]
pub extern "C" fn set_el(i: usize, psi: f64, pol: f64, az: f64) {
    if i > 4 {
        return;
    }
    let ((c, s), (cp, sp), (ca, sa)) = (cos_sin(psi), cos_sin(pol), cos_sin(az));
    st().el[i] = quaternion(c, s * sp * ca, s * sp * sa, s * cp);
    st().ang[i] = [psi, pol, az];
}
/// Random slider positions, not Haar measure.
#[unsafe(no_mangle)]
pub extern "C" fn random_el(i: usize) {
    let whole = |top: f64| (random() * (top + 1.0)) as i64 as f64;
    let (a, b, c) = (whole(180.0), whole(180.0), whole(359.0));
    set_el(i, a, b, c);
}
#[unsafe(no_mangle)]
pub extern "C" fn get_el(i: usize) {
    if i > 4 {
        return;
    }
    let mut out = Out { n: 0 };
    for x in st().ang[i] {
        out.put(x);
    }
}
/// Takes element i as a matrix from the buffer. The tests use it.
#[unsafe(no_mangle)]
pub extern "C" fn load_el(i: usize) {
    let s = st();
    let at = |k: usize| C(s.io[2 * k], s.io[2 * k + 1]);
    s.el[i.min(4)] = [[at(0), at(1)], [at(2), at(3)]];
}
fn parts() -> ([M2; 3], [M2; 2]) {
    let e = &st().el;
    ([e[0], e[1], e[2]], [e[3], e[4]])
}

/// The evaluation of the network `mode` on the holonomies, after the gauge transform if `moved`.
#[unsafe(no_mangle)]
pub extern "C" fn eval(mode: u32, moved: u32) {
    let (h, g) = parts();
    let h = if moved != 0 { gauge(&g, &h) } else { h };
    let mut out = Out { n: 0 };
    out.c(network(mode, &h));
}
/// The evaluation of `sourceBoundary.dual ⊗ targetBoundary`, with the same holonomies at both ends.
#[unsafe(no_mangle)]
pub extern "C" fn eval_full(source_flipped: u32, target_flipped: u32, moved: u32) {
    let (h, g) = parts();
    let h = if moved != 0 { gauge(&g, &h) } else { h };
    let mut out = Out { n: 0 };
    out.c(network(DUAL | if source_flipped != 0 { FLIPPED } else { 0 }, &h) * network(if target_flipped != 0 { FLIPPED } else { 0 }, &h));
}
/// h_e, then g(src e) h_e g(tgt e)⁻¹: 6 matrices of 4 complex numbers; then g(false), g(true).
#[unsafe(no_mangle)]
pub extern "C" fn matrices() {
    let (h, g) = parts();
    let mut out = Out { n: 0 };
    for m in h.iter().chain(gauge(&g, &h).iter()).chain(g.iter()) {
        for z in m.iter().flatten() {
            out.c(*z);
        }
    }
}

/* The values under gauge transforms */

fn remember(g: &[M2; 2]) {
    let (h, _) = parts();
    let moved = gauge(g, &h);
    let s = st();
    let now = [network(THETA, &moved), network(BAD, &moved)];
    for (k, kind) in [THETA, BAD].into_iter().enumerate() {
        let d = (now[k] - network(kind, &h)).abs();
        if d > s.dev[k] {
            s.dev[k] = d;
        }
    }
    s.trail[s.total % TRAIL] = now;
    s.total += 1;
    s.len = s.total.min(TRAIL);
}
#[unsafe(no_mangle)]
pub extern "C" fn trail_clear() {
    let s = st();
    s.len = 0;
    s.total = 0;
    s.dev = [0.0; 2];
}
/// Adds the value for the g of the sliders.
#[unsafe(no_mangle)]
pub extern "C" fn trail_add() {
    let (_, g) = parts();
    remember(&g);
}
/// Adds the values for n Haar-random g; `which` 1: only at vertex false, 2: only at vertex true, 3: at both.
#[unsafe(no_mangle)]
pub extern "C" fn trail_random(n: usize, which: u32) {
    for _ in 0..n.min(TRAIL) {
        let g = [if which & 1 != 0 { haar() } else { ID }, if which & 2 != 0 { haar() } else { ID }];
        remember(&g);
    }
}
/// Number of transforms, and the largest distance from the untransformed value for both tensors.
#[unsafe(no_mangle)]
pub extern "C" fn trail_info() {
    let s = st();
    let mut out = Out { n: 0 };
    out.put(s.total as f64);
    out.put(s.dev[0]);
    out.put(s.dev[1]);
}
/// Pixels of the values k = 0 (thetaTensor) or 1 (badThetaBdryTensor); `half` is the number at the edge of the shorter side.
#[unsafe(no_mangle)]
pub extern "C" fn trail_points(k: usize, w: f64, h: f64, half: f64) -> usize {
    let s = st();
    let unit = w.min(h) / 2.0 / half;
    let mut out = Out { n: 0 };
    for t in 0..s.len {
        let z = s.trail[t][k.min(1)];
        out.put(w / 2.0 + unit * z.0);
        out.put(h / 2.0 - unit * z.1);
    }
    s.len
}
#[unsafe(no_mangle)]
pub extern "C" fn plot_point(re: f64, im: f64, w: f64, h: f64, half: f64) {
    let unit = w.min(h) / 2.0 / half;
    let mut out = Out { n: 0 };
    out.put(w / 2.0 + unit * re);
    out.put(h / 2.0 - unit * im);
}

/* State sum with labels {0, 1} on the three faces of the theta cylinder. Whole numbers below 2⁵³, so exact. */

#[unsafe(no_mangle)]
pub extern "C" fn set_weight(layer: usize, label: usize, value: f64) {
    st().amp[layer.min(1)][label.min(1)] = value as i32 as f64;
}
fn weight(layer: usize, l: usize) -> f64 {
    let a = st().amp[layer];
    (0..3).map(|f| a[l >> f & 1]).product()
}
/// `Foam.amplitude`: the sum over the face labels l with l = a at the source and l = b at the target.
fn amplitude(layer: usize, a: usize, b: usize) -> f64 {
    (0..8).filter(|&l| l == a && l == b).map(|l| weight(layer, l)).sum()
}
/// which 0, 1: the layers. 2: `seamContinuousAmplitude`, over all 2⁶ labels of the glued foam. 3: the matrix product.
#[unsafe(no_mangle)]
pub extern "C" fn amplitudes(which: u32) {
    let mut out = Out { n: 0 };
    for a in 0..8 {
        for c in 0..8 {
            let x: f64 = match which {
                0 | 1 => amplitude(which as usize, a, c),
                2 => {
                    let mut sum = 0.0;
                    for l in 0..64usize {
                        let (l1, l2) = (l & 7, l >> 3);
                        if l1 == a && l2 == c && l1 == l2 {
                            sum += weight(0, l1) * weight(1, l2);
                        }
                    }
                    sum
                }
                _ => (0..8).map(|b| amplitude(0, a, b) * amplitude(1, b, c)).sum(),
            };
            out.put(x + 0.0); // a sum of no terms is −0
        }
    }
}

/* Projection */

const ARC: usize = 24;
const LOOP: usize = 48;
const RAISED: f64 = 1.15;

struct Camera {
    cy: f64,
    sy: f64,
    cp: f64,
    sp: f64,
    unit: f64,
    w: f64,
    h: f64,
    mid: f64,
}
impl Camera {
    fn at(&self, p: [f64; 3]) -> (f64, f64, f64) {
        let across = p[0] * self.cy + p[1] * self.sy;
        let depth = p[1] * self.cy - p[0] * self.sy;
        let up = (p[2] - self.mid) * self.cp + depth * self.sp;
        (self.w / 2.0 + self.unit * across, self.h / 2.0 - self.unit * up, depth * self.cp - p[2] * self.sp)
    }
    fn put(&self, out: &mut Out, p: [f64; 3]) {
        let (x, y, _) = self.at(p);
        out.put(x);
        out.put(y);
    }
    /// An open arrow head at p that points to q.
    fn head(&self, out: &mut Out, p: [f64; 3], q: [f64; 3], size: f64) {
        let ((x, y, _), (u, v, _)) = (self.at(p), self.at(q));
        let n = sqrt((u - x) * (u - x) + (v - y) * (v - y)).max(1e-9);
        let short = size * (n / (0.02 * self.unit)).min(1.0);
        let (dx, dy) = ((u - x) / n * short, (v - y) / n * short);
        for (s, t) in [(-1.0, 0.55), (0.0, 0.0), (-1.0, -0.55)] {
            out.put(x + s * dx - t * dy);
            out.put(y + s * dy + t * dx);
        }
    }
}
/// The point u ∈ [0, 1] of theta edge e, from vertex false to vertex true.
fn arc(e: usize, u: f64, z: f64) -> [f64; 3] {
    let bulge = [-0.72, 0.72, 0.0][e];
    [2.0 * u - 1.0, bulge * cos_sin(180.0 * u).1, z]
}
/// The cycle of a face: along the source edge, up, back along the target edge, down. Backwards if the face is flipped.
fn cycle(e: usize, t: f64, z: f64, reversed: bool) -> [f64; 3] {
    let t = if reversed { 1.0 - t } else { t };
    let (u, v) = match t * 4.0 {
        x if x < 1.0 => (x, 0.0),
        x if x < 2.0 => (1.0, x - 1.0),
        x if x < 3.0 => (3.0 - x, 1.0),
        x => (0.0, 4.0 - x),
    };
    // The cycle goes round a small rectangle in the middle of the sheet.
    let u = if SRC[e] == 0 { u } else { 1.0 - u };
    let centre = [0.5, 0.74, 0.3][e];
    arc(e, centre + 0.09 * (2.0 * u - 1.0), z + RAISED * (0.5 + 0.2 * (2.0 * v - 1.0)))
}

/// Writes for each of `layers` layers and each edge e: depth, five arcs from bottom to top, the cycle with its arrow head,
/// the arrow heads of the lower and the upper edge, the anchors of the two edge labels and of the face label;
/// then for each layer both collar edges with their arrow heads. Returns the number of values.
#[unsafe(no_mangle)]
pub extern "C" fn scene(yaw: f64, pitch: f64, w: f64, h: f64, layers: usize, gap: f64, grown: f64, flipped: u32) -> usize {
    let layers = layers.clamp(1, 2);
    let ((cy, sy), (cp, sp)) = (cos_sin(yaw), cos_sin(pitch));
    let tall = RAISED * (1.0 + grown);
    let unit = ((w - 88.0) / 2.0).min((h - 64.0) / (tall * cp + 1.44 * sp + 0.0001));
    let cam = Camera { cy, sy, cp, sp, unit, w, h, mid: tall / 2.0 };
    let mut out = Out { n: 0 };
    for k in 0..layers {
        let z = k as f64 * (RAISED + gap);
        for e in 0..3 {
            out.put(cam.at(arc(e, 0.5, z)).2);
            for level in 0..5 {
                for i in 0..=ARC {
                    cam.put(&mut out, arc(e, i as f64 / ARC as f64, z + RAISED * level as f64 / 4.0));
                }
            }
            let reversed = flipped != 0 && k == 0 && e == 0;
            for i in 0..=LOOP {
                cam.put(&mut out, cycle(e, i as f64 / LOOP as f64, z, reversed));
            }
            cam.head(&mut out, cycle(e, 0.64, z, reversed), cycle(e, 0.645, z, reversed), 6.0);
            let forward = if SRC[e] == 0 { 0.01 } else { -0.01 };
            for level in [0.0, RAISED] {
                let u = [0.36, 0.64, 0.6][e];
                cam.head(&mut out, arc(e, u, z + level), arc(e, u + forward, z + level), 8.0);
            }
            let u = [0.14, 0.92, 0.45][e];
            cam.put(&mut out, arc(e, u, z));
            cam.put(&mut out, arc(e, u, z + RAISED));
            cam.put(&mut out, arc(e, [0.5, 0.74, 0.3][e], z + RAISED * 0.5));
        }
    }
    for k in 0..layers {
        let z = k as f64 * (RAISED + gap);
        for v in 0..2 {
            let x = v as f64;
            cam.put(&mut out, arc(2, x, z));
            cam.put(&mut out, arc(2, x, z + RAISED));
            cam.head(&mut out, arc(2, x, z + RAISED * 0.55), arc(2, x, z + RAISED * 0.56), 8.0);
        }
    }
    out.n
}

/// How many of the 64 entries of `seamContinuousAmplitude` equal those of the matrix product.
#[unsafe(no_mangle)]
pub extern "C" fn amplitudes_equal() -> usize {
    let entry = |which: u32| {
        amplitudes(which);
        let mut r = [0.0; 64];
        for (i, x) in r.iter_mut().enumerate() {
            *x = unsafe { io().add(i).read() };
        }
        r
    };
    let (sum, product) = (entry(2), entry(3));
    (0..64).filter(|&i| sum[i] == product[i]).count()
}
