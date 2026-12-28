//! Arithmetic of `#lab/sprinkle`. Everything here is ordinary floating-point and integer code; no proof covers it.
//!
//! Conventions follow `MyrheimMeyerDiamondTransport.Diamond`: null coordinates `t + x` and `t - x`, affinely mapped to
//! `u, v` in `[0, 1]`; `p` precedes `q` iff `p.u <= q.u` and `p.v <= q.v`; the volume is `widthU * widthV / 2`.
#![no_std]
#![allow(clippy::missing_safety_doc)]

use core::arch::wasm32::*;
use core::ptr::addr_of_mut;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const MAX_POINTS: usize = 4096;
const MAX_PAIRS: usize = 32768;
const MAX_SAMPLES: usize = 100_000;
const MAX_BINS: usize = 96;
/// Expected numbers at which the mean is sampled for the curve, equally spaced on a logarithmic axis.
const GRID: usize = 14;
const GRID_MIN: f64 = 0.1;
const GRID_MAX: f64 = 2000.0;
const TIP_GRID: usize = 13;
const TIP_MAX: f64 = 100.0;
/// `unitDiamond` has past (0, 0) and future (1, 0): widthU = widthV = 1, volume 1/2.
const TIP_VOLUME: f64 = 0.5;

/* Elementary functions */

const LN2: f64 = core::f64::consts::LN_2;

#[unsafe(no_mangle)]
pub extern "C" fn exp(x: f64) -> f64 {
    if x < -700.0 {
        return 0.0;
    }
    if x > 700.0 {
        return f64::INFINITY;
    }
    const HI: f64 = 6.931_471_803_691_238e-1;
    const LO: f64 = 1.908_214_929_270_587_7e-10;
    let k = f64_nearest(x / LN2);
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
    2.0 * s * sum + e as f64 * LN2
}

fn f64_nearest(x: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_nearest(f64x2_splat(x)))
}
fn sqrt(x: f64) -> f64 {
    f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x)))
}

/* Random numbers: xoshiro256++, seeded with splitmix64 */

struct Rng([u64; 4]);
impl Rng {
    fn seed(&mut self, stream: u32, seed: u32) {
        let mut z = ((stream as u64) << 32) | seed as u64;
        for word in &mut self.0 {
            z = z.wrapping_add(0x9e37_79b9_7f4a_7c15);
            let mut x = z;
            x = (x ^ (x >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
            x = (x ^ (x >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
            *word = x ^ (x >> 31);
        }
    }
    fn next(&mut self) -> u64 {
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
    /// Uniform in the open interval (0, 1).
    fn uniform(&mut self) -> f64 {
        ((self.next() >> 12) as f64 + 0.5) / 4_503_599_627_370_496.0
    }
    /// Poisson number by additivity: independent parts of mean at most 16, each by multiplying uniform numbers
    /// until the product falls below exp(-mean). Exact in law up to rounding, with no underflow at large means.
    fn poisson(&mut self, mean: f64) -> usize {
        let mut rest = mean;
        let mut count = 0;
        while rest > 0.0 {
            let part = if rest > 16.0 { 16.0 } else { rest };
            rest -= part;
            let limit = exp(-part);
            let mut product = self.uniform();
            while product > limit {
                count += 1;
                product *= self.uniform();
            }
        }
        count
    }
}

/* One causal set */

struct Set {
    n: usize,
    /// `(u, v)`, sorted by `u`, then `v`.
    at: [(f64, f64); MAX_POINTS],
    /// Rank of `v`, ties by `u`. With both orders, `i` precedes `j` iff `i < j` and `rank[i] < rank[j]`.
    rank: [u16; MAX_POINTS + 8],
    order: [u16; MAX_POINTS],
}

impl Set {
    fn sprinkle(&mut self, rng: &mut Rng, mean: f64) {
        let n = rng.poisson(mean);
        self.n = if n > MAX_POINTS { MAX_POINTS } else { n };
        for p in &mut self.at[..self.n] {
            *p = (rng.uniform(), rng.uniform());
        }
        self.sort();
    }
    fn sort(&mut self) {
        let n = self.n;
        self.at[..n].sort_unstable_by(|a, b| a.0.total_cmp(&b.0).then(a.1.total_cmp(&b.1)));
        for (i, slot) in self.order[..n].iter_mut().enumerate() {
            *slot = i as u16;
        }
        let at = &self.at;
        self.order[..n].sort_unstable_by(|&a, &b| at[a as usize].1.total_cmp(&at[b as usize].1).then(a.cmp(&b)));
        for i in 0..n {
            self.rank[self.order[i] as usize] = i as u16;
        }
        for pad in &mut self.rank[n..n + 8] {
            *pad = 0;
        }
    }
    /// Calls `found(i, j, k)` for each related pair with `k <= 2` elements strictly between, and returns how many there are.
    /// For fixed `i`, `j` runs upwards in `u`; the interval holds the earlier points with a rank between those of `i` and `j`,
    /// so the three smallest ranks above `i` seen so far decide whether it has 0, 1, 2 or more elements.
    #[inline(always)]
    fn pairs(&self, mut found: impl FnMut(usize, usize, usize)) -> [u32; 3] {
        let mut total = [0u32; 3];
        for i in 0..self.n {
            let low = self.rank[i];
            let mut least = [u16::MAX; 3];
            let mut j = i + 1;
            while j < self.n {
                // `rank` has eight zeros behind the last point, so the load stays inside and they never count.
                let block = unsafe { v128_load(self.rank.as_ptr().add(j) as *const v128) };
                let hit = v128_and(u16x8_gt(block, u16x8_splat(low)), u16x8_lt(block, u16x8_splat(least[2])));
                let mut mask = u16x8_bitmask(hit) as u32;
                while mask != 0 {
                    let at = j + mask.trailing_zeros() as usize;
                    mask &= mask - 1;
                    let r = self.rank[at];
                    if r >= least[2] {
                        continue;
                    }
                    let k = (r > least[0]) as usize + (r > least[1]) as usize;
                    if k == 0 {
                        least = [r, least[0], least[1]];
                    } else if k == 1 {
                        least = [least[0], r, least[1]];
                    } else {
                        least[2] = r;
                    }
                    total[k] += 1;
                    found(i, at, k);
                }
                j += 8;
            }
        }
        total
    }
    /// Sums `u^2 v^2` over the points with 0, 1 and 2 points above them: the layers below the tip.
    fn tip_layers(&self) -> [f64; 3] {
        let mut sums = [0.0; 3];
        let mut most = [-1i32; 3];
        for i in (0..self.n).rev() {
            let r = self.rank[i] as i32;
            if r < most[2] {
                continue;
            }
            let k = (r < most[0]) as usize + (r < most[1]) as usize;
            if k == 0 {
                most = [r, most[0], most[1]];
            } else if k == 1 {
                most = [most[0], r, most[1]];
            } else {
                most[2] = r;
            }
            let (u, v) = self.at[i];
            sums[k] += u * u * v * v;
        }
        sums
    }
    fn between(&self, a: usize, b: usize, z: usize) -> bool {
        a < z && z < b && self.rank[a] < self.rank[z] && self.rank[z] < self.rank[b]
    }
}

fn action(n: usize, c: [u32; 3]) -> i64 {
    n as i64 - 2 * c[0] as i64 + 4 * c[1] as i64 - 2 * c[2] as i64
}

/* Running mean and variance (Welford) */

#[derive(Clone, Copy)]
struct Stat {
    count: f64,
    mean: f64,
    squares: f64,
}
const EMPTY: Stat = Stat { count: 0.0, mean: 0.0, squares: 0.0 };
impl Stat {
    fn add(&mut self, x: f64) {
        self.count += 1.0;
        let d = x - self.mean;
        self.mean += d / self.count;
        self.squares += d * (x - self.mean);
    }
    /// 0 count, 1 mean, 2 standard deviation, 3 standard error of the mean.
    fn read(&self, what: u32) -> f64 {
        let sd = if self.count > 1.0 { sqrt(self.squares / (self.count - 1.0)) } else { f64::NAN };
        match what {
            0 => self.count,
            1 => self.mean,
            2 => sd,
            _ => sd / sqrt(self.count),
        }
    }
}

struct World {
    show: Set,
    counts: [u32; 3],
    pair_count: usize,
    /// Triples `(earlier, later, k)`.
    pair: [[u16; 3]; MAX_PAIRS],
    screen: [f32; 2 * MAX_POINTS],
    corner: [f32; 8],
    class: [u8; MAX_POINTS],
    work: Set,
    rng: Rng,
    mean: f64,
    run: [Stat; 5],
    sample: [i32; MAX_SAMPLES],
    bins: [u32; MAX_BINS],
    bin_low: i32,
    bin_width: i32,
    grid_rng: Rng,
    grid: [[Stat; 5]; GRID],
    tip_rng: Rng,
    tip: [Stat; TIP_GRID],
}

const NO_SET: Set = Set { n: 0, at: [(0.0, 0.0); MAX_POINTS], rank: [0; MAX_POINTS + 8], order: [0; MAX_POINTS] };
static mut WORLD: World = World {
    show: NO_SET,
    counts: [0; 3],
    pair_count: 0,
    pair: [[0; 3]; MAX_PAIRS],
    screen: [0.0; 2 * MAX_POINTS],
    corner: [0.0; 8],
    class: [0; MAX_POINTS],
    work: NO_SET,
    rng: Rng([0; 4]),
    mean: 0.0,
    run: [EMPTY; 5],
    sample: [0; MAX_SAMPLES],
    bins: [0; MAX_BINS],
    bin_low: 0,
    bin_width: 1,
    grid_rng: Rng([0; 4]),
    grid: [[EMPTY; 5]; GRID],
    tip_rng: Rng([0; 4]),
    tip: [EMPTY; TIP_GRID],
};

/// The module has one thread, and no exported function calls another one while it holds this reference.
fn world() -> &'static mut World {
    unsafe { &mut *addr_of_mut!(WORLD) }
}

/* The sprinkling on the picture */

fn analyse(w: &mut World) {
    let mut stored = 0;
    let pair = &mut w.pair;
    w.counts = w.show.pairs(|i, j, k| {
        if stored < MAX_PAIRS {
            pair[stored] = [i as u16, j as u16, k as u16];
            stored += 1;
        }
    });
    w.pair_count = stored;
}

#[unsafe(no_mangle)]
pub extern "C" fn sprinkle(mean: f64, seed: u32) -> u32 {
    let w = world();
    let mut rng = Rng([0; 4]);
    rng.seed(1, seed);
    w.show.sprinkle(&mut rng, mean);
    analyse(w);
    w.show.n as u32
}
/// For the tests: a set given by hand, in null coordinates. The points must be distinct.
#[unsafe(no_mangle)]
pub extern "C" fn set_point(i: u32, u: f64, v: f64) {
    world().show.at[i as usize] = (u, v);
}
#[unsafe(no_mangle)]
pub extern "C" fn set_count(n: u32) {
    let w = world();
    w.show.n = n as usize;
    w.show.sort();
    analyse(w);
}
#[unsafe(no_mangle)]
pub extern "C" fn count(k: u32) -> u32 {
    world().counts[k as usize]
}
#[unsafe(no_mangle)]
pub extern "C" fn action_shown() -> i32 {
    let w = world();
    action(w.show.n, w.counts) as i32
}
#[unsafe(no_mangle)]
pub extern "C" fn point_u(i: u32) -> f64 {
    world().show.at[i as usize].0
}
#[unsafe(no_mangle)]
pub extern "C" fn point_v(i: u32) -> f64 {
    world().show.at[i as usize].1
}
#[unsafe(no_mangle)]
pub extern "C" fn pair_total() -> u32 {
    world().pair_count as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn pairs_ptr() -> *const u16 {
    world().pair.as_ptr() as *const u16
}
#[unsafe(no_mangle)]
pub extern "C" fn screen_ptr() -> *const f32 {
    world().screen.as_ptr()
}
#[unsafe(no_mangle)]
pub extern "C" fn corner_ptr() -> *const f32 {
    world().corner.as_ptr()
}
#[unsafe(no_mangle)]
pub extern "C" fn class_ptr() -> *const u8 {
    world().class.as_ptr()
}

/// Null widths of a diamond of volume 1 with rapidity `eta`: `widthU * widthV / 2 = 1`.
#[unsafe(no_mangle)]
pub extern "C" fn width_u(eta: f64) -> f64 {
    core::f64::consts::SQRT_2 * exp(eta)
}
#[unsafe(no_mangle)]
pub extern "C" fn width_v(eta: f64) -> f64 {
    core::f64::consts::SQRT_2 * exp(-eta)
}
/// Pixel position of every point and of the four corners (past, right, future, left). Time runs up; returns pixels per unit.
#[unsafe(no_mangle)]
pub extern "C" fn project(width: f64, height: f64, margin: f64, eta: f64) -> f64 {
    let w = world();
    let (wu, wv) = (width_u(eta), width_v(eta));
    let extent = (wu + wv) / 2.0;
    let room = if width < height { width } else { height } - 2.0 * margin;
    let unit = room / extent;
    // t = (U + V)/2 and x = (U - V)/2. The box of the diamond is as wide as it is high.
    let place = |u: f64, v: f64| {
        let (t, x) = ((u * wu + v * wv) / 2.0, (u * wu - v * wv) / 2.0);
        let middle = (wu - wv) / 4.0;
        ((width / 2.0 + unit * (x - middle)) as f32, (height / 2.0 - unit * (t - extent / 2.0)) as f32)
    };
    for i in 0..w.show.n {
        let (u, v) = w.show.at[i];
        (w.screen[2 * i], w.screen[2 * i + 1]) = place(u, v);
    }
    for (i, (u, v)) in [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)].into_iter().enumerate() {
        (w.corner[2 * i], w.corner[2 * i + 1]) = place(u, v);
    }
    unit
}
/// The point nearest to a pixel, or -1 beyond `reach`.
#[unsafe(no_mangle)]
pub extern "C" fn nearest(x: f32, y: f32, reach: f32) -> i32 {
    let w = world();
    let mut best = (-1, reach * reach);
    for i in 0..w.show.n {
        let (dx, dy) = (w.screen[2 * i] - x, w.screen[2 * i + 1] - y);
        let d = dx * dx + dy * dy;
        if d < best.1 {
            best = (i as i32, d);
        }
    }
    best.0
}
/// The nearest point in a direction (unit vector in pixels) from point `from`, sideways distance counted double.
#[unsafe(no_mangle)]
pub extern "C" fn neighbour(from: u32, dx: f32, dy: f32) -> i32 {
    let w = world();
    let i0 = from as usize;
    let mut best = (-1, f32::INFINITY);
    for i in 0..w.show.n {
        let (x, y) = (w.screen[2 * i] - w.screen[2 * i0], w.screen[2 * i + 1] - w.screen[2 * i0 + 1]);
        let ahead = x * dx + y * dy;
        let aside = x * dy - y * dx;
        if i != i0 && ahead > 0.0 && ahead * ahead + 4.0 * aside * aside < best.1 {
            best = (i as i32, ahead * ahead + 4.0 * aside * aside);
        }
    }
    best.0
}
/// Marks each point relative to `q`: 0 unrelated, 1 past, 2 future, 3 `q`, 4 + k for layer k of the past.
/// Returns the size of class `what` (1 = whole past).
#[unsafe(no_mangle)]
pub extern "C" fn classify(q: u32, what: u32) -> u32 {
    let w = world();
    let q = q as usize;
    let s = &w.show;
    let mut size = 0;
    let mut most = [-1i32; 3];
    let top = s.rank[q] as i32;
    for i in (0..s.n).rev() {
        let r = s.rank[i] as i32;
        let class = if i == q {
            3
        } else if i > q && r > top {
            2
        } else if i < q && r < top {
            // The three largest ranks below that of `q` seen so far decide the size of the interval.
            let k = most.iter().filter(|&&m| r < m).count();
            if k == 0 {
                most = [r, most[0], most[1]];
            } else if k == 1 {
                most = [most[0], r, most[1]];
            } else if k == 2 {
                most[2] = r;
            }
            if k < 3 { 4 + k as u8 } else { 1 }
        } else {
            0
        };
        w.class[i] = class;
        size += (class as u32 == what || (what == 1 && class > 3)) as u32;
    }
    size
}
/// Elements strictly between two points, or -1 if they are unrelated. Bit 7 of the class marks those elements.
#[unsafe(no_mangle)]
pub extern "C" fn interval(a: u32, b: u32) -> i32 {
    let w = world();
    let (a, b) = if a < b { (a as usize, b as usize) } else { (b as usize, a as usize) };
    let related = a != b && w.show.rank[a] < w.show.rank[b];
    let mut size = 0;
    for z in 0..w.show.n {
        let inside = related && w.show.between(a, b, z);
        w.class[z] = (w.class[z] & 127) | ((inside as u8) << 7);
        size += inside as i32;
    }
    if related { size } else { -1 }
}

/* Many sprinklings */

fn sample(set: &mut Set, rng: &mut Rng, mean: f64, to: &mut [Stat; 5]) -> i32 {
    set.sprinkle(rng, mean);
    let c = set.pairs(|_, _, _| {});
    let s = action(set.n, c);
    for (stat, x) in to.iter_mut().zip([set.n as f64, c[0] as f64, c[1] as f64, c[2] as f64, s as f64]) {
        stat.add(x);
    }
    s as i32
}

#[unsafe(no_mangle)]
pub extern "C" fn run_reset(mean: f64, seed: u32) {
    let w = world();
    w.rng.seed(2, seed);
    w.mean = mean;
    w.run = [EMPTY; 5];
}
/// Adds up to `times` sprinklings; returns how many there are now.
#[unsafe(no_mangle)]
pub extern "C" fn run_step(times: u32) -> u32 {
    let w = world();
    for _ in 0..times {
        let at = w.run[4].count as usize;
        if at >= MAX_SAMPLES {
            break;
        }
        w.sample[at] = sample(&mut w.work, &mut w.rng, w.mean, &mut w.run);
    }
    w.run[4].count as u32
}
/// `of`: 0 N, 1..3 N_0..N_2, 4 S. `what`: 0 count, 1 mean, 2 standard deviation, 3 standard error.
#[unsafe(no_mangle)]
pub extern "C" fn run_stat(of: u32, what: u32) -> f64 {
    world().run[of as usize].read(what)
}
/// Histogram of S over mean +- 4 standard deviations in bins of whole width; returns the number of bins.
#[unsafe(no_mangle)]
pub extern "C" fn histogram(most: u32) -> u32 {
    let w = world();
    let n = w.run[4].count as usize;
    if n < 2 {
        return 0;
    }
    let (mean, sd) = (w.run[4].mean, w.run[4].read(2));
    let half = if 4.0 * sd < 4.0 { 4.0 } else { 4.0 * sd };
    let most = if most as usize > MAX_BINS { MAX_BINS as i32 } else { most as i32 };
    let width = (2.0 * half) as i32 / (most - 1) + 1;
    // Bins are centred on 1 + a multiple of the width, so that the limit 1 always has one of its own.
    let bin_of = |s: i32| (s - 1 + width / 2).div_euclid(width);
    let first = bin_of(f64_nearest(mean - half) as i32);
    let last = bin_of(f64_nearest(mean + half) as i32);
    let bins = (last - first + 1).min(MAX_BINS as i32);
    w.bin_low = 1 + first * width - width / 2;
    w.bin_width = width;
    w.bins = [0; MAX_BINS];
    for &s in &w.sample[..n] {
        let b = bin_of(s) - first;
        if b >= 0 && b < bins {
            w.bins[b as usize] += 1;
        }
    }
    bins as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn bin(i: u32) -> u32 {
    world().bins[i as usize]
}
#[unsafe(no_mangle)]
pub extern "C" fn bin_low() -> i32 {
    world().bin_low
}
#[unsafe(no_mangle)]
pub extern "C" fn bin_width() -> i32 {
    world().bin_width
}

fn spaced(i: u32, points: usize, most: f64) -> f64 {
    GRID_MIN * exp(ln(most / GRID_MIN) * i as f64 / (points - 1) as f64)
}
#[unsafe(no_mangle)]
pub extern "C" fn grid_size() -> u32 {
    GRID as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn grid_mean(i: u32) -> f64 {
    spaced(i, GRID, GRID_MAX)
}
#[unsafe(no_mangle)]
pub extern "C" fn grid_reset(seed: u32) {
    let w = world();
    w.grid_rng.seed(3, seed);
    w.grid = [[EMPTY; 5]; GRID];
}
#[unsafe(no_mangle)]
pub extern "C" fn grid_step(i: u32, times: u32) -> u32 {
    let w = world();
    let mean = spaced(i, GRID, GRID_MAX);
    for _ in 0..times {
        sample(&mut w.work, &mut w.grid_rng, mean, &mut w.grid[i as usize]);
    }
    w.grid[i as usize][4].count as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn grid_stat(i: u32, of: u32, what: u32) -> f64 {
    world().grid[i as usize][of as usize].read(what)
}

/* The discrete d'Alembertian at the future tip of `unitDiamond`, for `quarticWaveField` = (t^2 - x^2)^2 = (u v)^2 */

#[unsafe(no_mangle)]
pub extern "C" fn tip_size() -> u32 {
    TIP_GRID as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn tip_mean(i: u32) -> f64 {
    spaced(i, TIP_GRID, TIP_MAX)
}
#[unsafe(no_mangle)]
pub extern "C" fn tip_reset(seed: u32) {
    let w = world();
    w.tip_rng.seed(4, seed);
    w.tip = [EMPTY; TIP_GRID];
}
#[unsafe(no_mangle)]
pub extern "C" fn tip_step(i: u32, times: u32) -> u32 {
    let w = world();
    let mean = spaced(i, TIP_GRID, TIP_MAX);
    for _ in 0..times {
        w.work.sprinkle(&mut w.tip_rng, mean);
        let l = w.work.tip_layers();
        w.tip[i as usize].add(2.0 * mean / TIP_VOLUME * (-1.0 + 2.0 * l[0] - 4.0 * l[1] + 2.0 * l[2]));
    }
    w.tip[i as usize].count as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn tip_stat(i: u32, what: u32) -> f64 {
    world().tip[i as usize].read(what)
}

/* The proved formulas, evaluated in floating point */

/// Integral over (0, 1) by the tanh-sinh rule, which copes with the logarithm at 0.
fn integrate(f: impl Fn(f64) -> f64) -> f64 {
    const STEP: f64 = 1.0 / 64.0;
    let mut sum = 0.0;
    for i in -288..=288 {
        let t = i as f64 * STEP;
        let (up, down) = (exp(t), exp(-t));
        let q = core::f64::consts::FRAC_PI_4 * (up - down);
        let e = exp(-2.0 * q);
        let w = 1.0 / (1.0 + e);
        if w > 0.0 && w < 1.0 {
            sum += f(w) * 2.0 * e * w * w * core::f64::consts::FRAC_PI_4 * (up + down);
        }
    }
    sum * STEP
}
/// `expected_sprinkledIntervalCount`: r^2 times the double integral of (1-x)(1-y) (rxy)^k/k! exp(-rxy). With w = xy, one
/// integral is elementary: the integral of (1-x)(1-w/x)/x over x in (w, 1) is -(1+w) ln w - 2(1-w).
#[unsafe(no_mangle)]
pub extern "C" fn expected_count(r: f64, k: u32) -> f64 {
    r * r
        * integrate(|w| {
            let z = r * w;
            let weight = [1.0, z, z * z / 2.0][k as usize];
            (-(1.0 + w) * ln(w) - 2.0 * (1.0 - w)) * weight * exp(-z)
        })
}
/// `expected_sprinkledAction`: 1 - exp(-r).
#[unsafe(no_mangle)]
pub extern "C" fn expected_action(r: f64) -> f64 {
    1.0 - exp(-r)
}
/// `expected_discreteDAlembertian2d_integral` for `quarticWaveField` on `unitDiamond`, with the same substitution:
/// the integral of (1-x)^2 (1-w/x)^2 / x over x in (w, 1) is -(1+4w+w^2) ln w - 3(1-w^2).
#[unsafe(no_mangle)]
pub extern "C" fn expected_tip(r: f64) -> f64 {
    let inner = integrate(|w| {
        let z = r * w;
        (-(1.0 + 4.0 * w + w * w) * ln(w) - 3.0 * (1.0 - w * w)) * (1.0 - 2.0 * z + z * z / 2.0) * exp(-z)
    });
    2.0 * r / TIP_VOLUME * (-1.0 + 2.0 * r * inner)
}
