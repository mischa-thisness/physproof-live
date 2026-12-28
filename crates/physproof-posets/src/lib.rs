//! Arithmetic of `#lab/posets`. Strict orders on at most eight labelled elements are kept as bit masks: bit `y` of
//! `up[x]` says `x < y`. Counts are exact integers; only the logarithms of the chart and the layout are floats.
#![no_std]
#![allow(static_mut_refs)]

use core::arch::wasm32::*;

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    unreachable()
}

const MAX: usize = 8;
static mut OUT: [u32; 256] = [0; 256];
static mut TEXT: [u8; 64] = [0; 64];

#[unsafe(no_mangle)]
pub extern "C" fn out_ptr() -> *const u32 {
    unsafe { OUT.as_ptr() }
}
#[unsafe(no_mangle)]
pub extern "C" fn text_ptr() -> *const u8 {
    unsafe { TEXT.as_ptr() }
}

/// The indices of the bits that are set.
struct Bits(u32);
impl Iterator for Bits {
    type Item = usize;
    #[inline(always)]
    fn next(&mut self) -> Option<usize> {
        if self.0 == 0 {
            return None;
        }
        let i = self.0.trailing_zeros() as usize;
        self.0 &= self.0 - 1;
        Some(i)
    }
}

// ---------------------------------------------------------------- the order in the editor

#[derive(Clone, Copy)]
struct Order {
    n: usize,
    up: [u32; MAX],
}

impl Order {
    const fn empty(n: usize) -> Self {
        Order { n, up: [0; MAX] }
    }
    fn down(&self, x: usize) -> u32 {
        (0..self.n).fold(0, |m, y| m | ((self.up[y] >> x) & 1) << y)
    }
    fn covers(&self, x: usize) -> u32 {
        Bits(self.up[x]).fold(self.up[x], |m, z| m & !self.up[z])
    }
    /// Adjacency of the undirected cover graph.
    fn hasse(&self, x: usize) -> u32 {
        (0..self.n).fold(self.covers(x), |m, y| m | ((self.covers(y) >> x) & 1) << y)
    }
    /// Length of the longest chain that ends below `x`.
    fn levels(&self) -> [usize; MAX] {
        let mut level = [0; MAX];
        for _ in 0..self.n {
            for x in 0..self.n {
                for y in Bits(self.up[x]) {
                    level[y] = level[y].max(level[x] + 1);
                }
            }
        }
        level
    }
    /// The linear extension that always takes the smallest label among the minimal elements left.
    fn extension(&self) -> [u32; MAX] {
        let mut place = [0; MAX];
        let mut taken = 0u32;
        for k in 0..self.n {
            let x = (0..self.n).find(|&x| taken >> x & 1 == 0 && self.down(x) & !taken == 0).unwrap_or(0);
            place[x] = k as u32;
            taken |= 1 << x;
        }
        place
    }
    /// Transitive closure of a relation.
    fn close(&mut self) {
        for z in 0..self.n {
            for x in 0..self.n {
                if self.up[x] >> z & 1 == 1 {
                    self.up[x] |= self.up[z];
                }
            }
        }
    }
}

static mut ED: Order = Order::empty(5);
static mut ADDED: u32 = 0;

fn ed() -> &'static mut Order {
    unsafe { &mut ED }
}

#[unsafe(no_mangle)]
pub extern "C" fn reset(n: u32) {
    *ed() = Order::empty((n as usize).clamp(1, MAX));
    unsafe { SLOT = [0, 2, 4, 6, 8, 10, 12, 14] }
}
#[unsafe(no_mangle)]
pub extern "C" fn size() -> u32 {
    ed().n as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn up(x: u32) -> u32 {
    ed().up[x as usize & 7]
}
#[unsafe(no_mangle)]
pub extern "C" fn set_up(x: u32, mask: u32) {
    ed().up[x as usize & 7] = mask & ((1 << ed().n) - 1);
}
#[unsafe(no_mangle)]
pub extern "C" fn covers(x: u32) -> u32 {
    ed().covers(x as usize & 7)
}
/// 0: allowed, 1: already related, 2: would close a cycle, 3: the same element.
#[unsafe(no_mangle)]
pub extern "C" fn can_add(x: u32, y: u32) -> u32 {
    if x == y {
        3
    } else if up(x) >> y & 1 == 1 {
        1
    } else if up(y) >> x & 1 == 1 {
        2
    } else {
        0
    }
}
/// Adds `x < y` with the transitive closure. `added` then gives the number of new pairs.
#[unsafe(no_mangle)]
pub extern "C" fn add(x: u32, y: u32) -> u32 {
    let code = can_add(x, y);
    if code == 0 {
        let before = pairs();
        let p = ed();
        let below = p.down(x as usize) | 1 << x;
        let above = p.up[y as usize] | 1 << y;
        for a in Bits(below) {
            p.up[a] |= above;
        }
        unsafe { ADDED = pairs() - before }
    }
    code
}
#[unsafe(no_mangle)]
pub extern "C" fn added() -> u32 {
    unsafe { ADDED }
}
/// Deletes the single pair `x < y`. 0: done, 1: not related, 2: refused, because it follows from other pairs.
#[unsafe(no_mangle)]
pub extern "C" fn remove(x: u32, y: u32) -> u32 {
    if up(x) >> y & 1 == 0 {
        1
    } else if covers(x) >> y & 1 == 0 {
        2
    } else {
        ed().up[x as usize] &= !(1 << y);
        0
    }
}
/// A chain of covers from `x` up to `y`, both included. Returns its length, or 0 without `x < y`.
#[unsafe(no_mangle)]
pub extern "C" fn chain(x: u32, y: u32) -> u32 {
    if up(x) >> y & 1 == 0 {
        return 0;
    }
    let p = ed();
    let (mut at, mut len) = (x as usize, 0);
    loop {
        unsafe { OUT[len] = at as u32 }
        len += 1;
        if at == y as usize {
            return len as u32;
        }
        at = Bits(p.covers(at)).find(|&z| z == y as usize || p.up[z] >> y & 1 == 1).unwrap_or(y as usize);
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn pairs() -> u32 {
    ed().up.iter().map(|m| m.count_ones()).sum()
}
#[unsafe(no_mangle)]
pub extern "C" fn cover_count() -> u32 {
    (0..ed().n).map(|x| ed().covers(x).count_ones()).sum()
}
/// Triangles of the cover graph, by looking at every triple.
#[unsafe(no_mangle)]
pub extern "C" fn triangles() -> u32 {
    let p = ed();
    let mut count = 0;
    for a in 0..p.n {
        for b in a + 1..p.n {
            for c in b + 1..p.n {
                count += p.hasse(a) >> b & p.hasse(b) >> c & p.hasse(a) >> c & 1;
            }
        }
    }
    count
}
#[unsafe(no_mangle)]
pub extern "C" fn triples() -> u32 {
    let n = ed().n as u32;
    if n < 3 { 0 } else { n * (n - 1) * (n - 2) / 6 }
}
#[unsafe(no_mangle)]
pub extern "C" fn level(x: u32) -> u32 {
    ed().levels()[x as usize & 7] as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn height() -> u32 {
    let p = ed();
    p.levels()[..p.n].iter().max().map_or(0, |l| *l as u32 + 1)
}
/// The number of linear extensions, summed over down-sets.
#[unsafe(no_mangle)]
pub extern "C" fn extensions() -> u32 {
    let p = ed();
    let mut ways = [0u32; 256];
    ways[0] = 1;
    for m in 1..1usize << p.n {
        for x in Bits(m as u32) {
            if p.up[x] & m as u32 == 0 && p.down(x) & !(m as u32) == 0 {
                ways[m] += ways[m & !(1 << x)];
            }
        }
    }
    ways[(1 << p.n) - 1]
}
/// Writes the code of the order: places `e(x)` at OUT[0..8], cover graph at OUT[8..16].
#[unsafe(no_mangle)]
pub extern "C" fn encode() {
    let p = ed();
    let place = p.extension();
    for x in 0..MAX {
        unsafe {
            OUT[x] = place[x];
            OUT[8 + x] = if x < p.n { p.hasse(x) } else { 0 };
        }
    }
}
/// Rebuilds an order from OUT[0..16] alone: directed edges to OUT[16..24], closure to OUT[24..32].
/// Returns 1 if the closure is the order in the editor.
#[unsafe(no_mangle)]
pub extern "C" fn decode() -> u32 {
    let p = ed();
    let mut q = Order::empty(p.n);
    unsafe {
        for x in 0..p.n {
            q.up[x] = Bits(OUT[8 + x]).filter(|&y| OUT[x] < OUT[y]).fold(0, |m, y| m | 1 << y);
        }
        OUT[16..24].copy_from_slice(&q.up);
        q.close();
        OUT[24..32].copy_from_slice(&q.up);
    }
    (q.up == p.up) as u32
}
/// 0: antichain, 1: chain, 2: subsets by inclusion, 3: divisibility on 1..n, 4: three layers.
#[unsafe(no_mangle)]
pub extern "C" fn preset(kind: u32) {
    let n = ed().n;
    reset(n as u32);
    let layer = |x: usize| if x < n.div_ceil(4) { 0 } else if x < n - n.div_ceil(4) { 1 } else { 2 };
    for x in 0..n {
        for y in x + 1..n {
            let below = match kind {
                1 => true,
                2 => x & y == x,
                3 => (y + 1) % (x + 1) == 0,
                4 => layer(x) + 1 == layer(y) || layer(x) + 2 == layer(y),
                _ => false,
            };
            ed().up[x] |= (below as u32) << y;
        }
    }
    ed().close();
}

// ---------------------------------------------------------------- two layers, as in `finToBipartiteMatrix`

/// Bits of the family: ⌊n/2⌋·⌈n/2⌉.
#[unsafe(no_mangle)]
pub extern "C" fn layer_bits() -> u32 {
    let n = ed().n as u32;
    (n / 2) * n.div_ceil(2)
}
#[unsafe(no_mangle)]
pub extern "C" fn layer_set(index: u32) {
    let p = ed();
    let (a, b) = (p.n / 2, p.n.div_ceil(2));
    p.up = [0; MAX];
    for u in 0..a {
        p.up[u] = (index >> (u * b) & ((1 << b) - 1)) << a;
    }
}
/// The index of the order within the family, or -1 if it does not belong to it.
#[unsafe(no_mangle)]
pub extern "C" fn layer_index() -> i32 {
    let p = ed();
    let (a, b) = (p.n / 2, p.n.div_ceil(2));
    let mut index = 0;
    for x in 0..p.n {
        if x >= a && p.up[x] != 0 || p.up[x] & ((1 << a) - 1) != 0 {
            return -1;
        }
        if x < a {
            index |= p.up[x] >> a << (x * b);
        }
    }
    index as i32
}

// ---------------------------------------------------------------- layout of the Hasse diagram

static mut SLOT: [i32; MAX] = [0, 2, 4, 6, 8, 10, 12, 14];

/// Crossings, edges close to an element, crowding and length of the edges.
fn cost(p: &Order, level: &[usize; MAX], edges: &[(usize, usize)], slot: &[i32; MAX]) -> f32 {
    let at = |x: usize| (slot[x] as f32, level[x] as f32 * 4.0);
    let mut sum = 0.0;
    for x in 0..p.n {
        let centre = slot[x] as f32 - 7.0;
        sum += 0.004 * centre * centre;
        for y in x + 1..p.n {
            if level[x] == level[y] {
                let d = (slot[x] - slot[y]).abs();
                sum += if d < 2 { 100.0 } else { 1.2 / d as f32 };
            }
        }
    }
    for (i, &(a, b)) in edges.iter().enumerate() {
        let ((ax, ay), (bx, by)) = (at(a), at(b));
        sum += 0.012 * (ax - bx) * (ax - bx);
        for z in 0..p.n {
            let (zx, zy) = at(z);
            if zy > ay && zy < by {
                let d = ax + (bx - ax) * (zy - ay) / (by - ay) - zx;
                let d = if d < 0.0 { -d } else { d };
                if d < 1.4 {
                    sum += 6.0 * (1.5 - d);
                }
            }
        }
        for &(c, d) in &edges[i + 1..] {
            if a == c || a == d || b == c || b == d {
                continue;
            }
            let ((cx, cy), (dx, dy)) = (at(c), at(d));
            let side = |px: f32, py: f32, qx: f32, qy: f32, rx: f32, ry: f32| (qx - px) * (ry - py) - (qy - py) * (rx - px);
            if side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0.0
                && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0.0
            {
                sum += 1.0;
            }
        }
    }
    sum
}

/// Horizontal places, in hundredths of 0..=14, at OUT[0..8] and levels at OUT[8..16]. `fixed` keeps the two layers apart and evenly spaced.
#[unsafe(no_mangle)]
pub extern "C" fn layout(fixed: u32) {
    let p = ed();
    let mut level = p.levels();
    let slot = unsafe { &mut SLOT };
    // An antichain stands in one evenly spaced row.
    let even = fixed != 0 || pairs() == 0;
    if even {
        let a = if fixed != 0 { p.n / 2 } else { 0 };
        let b = p.n - a;
        for x in 0..p.n {
            let (i, m) = if x < a { (x, a) } else { (x - a, b) };
            level[x] = (fixed != 0 && x >= a) as usize;
            let place = 700 + (2 * i as i32 + 1 - m as i32) * 700 / b.max(2) as i32;
            slot[x] = place / 100;
            unsafe { OUT[x] = place as u32 }
        }
    } else {
        let mut list = [(0, 0); 32];
        let mut count = 0;
        for x in 0..p.n {
            for y in Bits(p.covers(x)) {
                list[count] = (x, y);
                count += 1;
            }
        }
        let edges = &list[..count];
        let mut best = cost(p, &level, edges, slot);
        for _ in 0..12 {
            let before = best;
            for x in 0..p.n {
                for s in 0..=14 {
                    let old = *slot;
                    let from = slot[x];
                    // Whoever stands there changes places.
                    for y in 0..p.n {
                        if y != x && level[y] == level[x] && (slot[y] - s).abs() < 2 {
                            slot[y] = from;
                        }
                    }
                    slot[x] = s;
                    let now = cost(p, &level, edges, slot);
                    if now + 1e-4 < best { best = now } else { *slot = old }
                }
            }
            if best == before {
                break;
            }
        }
    }
    for x in 0..MAX {
        unsafe {
            if !even {
                // The drawing is centred.
                let used = &slot[..p.n];
                let middle = used.iter().min().unwrap_or(&7) + used.iter().max().unwrap_or(&7);
                OUT[x] = (slot[x] * 100 + 700 - middle * 50).max(0) as u32;
            }
            OUT[8 + x] = level[x] as u32;
        }
    }
}

// ---------------------------------------------------------------- numbers

/// OEIS A001035, n = 0..18. Literature values: the chart marks them as such.
const LIT_P: [u128; 19] = [
    1, 1, 3, 19, 219, 4231, 130023, 6129859, 431723379, 44511042511, 6611065248783, 1396281677105899,
    414864951055853499, 171850728381587059351, 98484324257128207032183, 77567171020440688353049939,
    83480529785490157813844256579, 122152541250295322862941281269151, 241939392597201176602897820148085023,
];
/// OEIS A213434, n = 1..16, with T_0 = 1.
const LIT_T: [u128; 17] = [
    1, 1, 2, 7, 41, 388, 5789, 133501, 4682270, 246348115, 19213627145, 2198376297964, 365587270414697,
    87628189849380625, 30044424979717359410, 14633141237888767056799, 10059886640779846047089825,
];
/// Counted here. Zero means not yet.
static mut OWN: [[u64; 19]; 2] = [[0; 19]; 2];

fn value(kind: usize, n: usize) -> u128 {
    let own = unsafe { OWN[kind & 1][n.min(18)] };
    if own != 0 { own as u128 } else { *(if kind == 0 { &LIT_P[..] } else { &LIT_T[..] }).get(n).unwrap_or(&0) }
}
/// Kind 0: partial orders, 1: triangle-free graphs. 0: no value, 1: counted here, 2: literature.
#[unsafe(no_mangle)]
pub extern "C" fn source(kind: u32, n: u32) -> u32 {
    if n < 19 && unsafe { OWN[kind as usize & 1][n as usize] } != 0 {
        1
    } else if value(kind as usize, n as usize) != 0 {
        2
    } else {
        0
    }
}
/// 1 if the count made here is the literature value.
#[unsafe(no_mangle)]
pub extern "C" fn agrees(kind: u32, n: u32) -> u32 {
    let lit = if kind == 0 { LIT_P.get(n as usize) } else { LIT_T.get(n as usize) };
    (lit == Some(&(unsafe { OWN[kind as usize & 1][n as usize % 19] } as u128))) as u32
}
fn factorial(n: usize) -> u128 {
    (1..=n as u128).product()
}
/// Writes a decimal number with commas to TEXT and returns its length.
fn write(mut v: u128) -> u32 {
    let mut back = [0u8; 64];
    let mut len = 0;
    let mut digits = 0;
    loop {
        if digits > 0 && digits % 3 == 0 {
            back[len] = b',';
            len += 1;
        }
        back[len] = b'0' + (v % 10) as u8;
        v /= 10;
        len += 1;
        digits += 1;
        if v == 0 {
            break;
        }
    }
    for i in 0..len {
        unsafe { TEXT[i] = back[len - 1 - i] }
    }
    len as u32
}
/// Kind 0: P_n, 1: T_n, 2: n!·T_n, 3: 2^⌊n²/4⌋, 4: n!.
#[unsafe(no_mangle)]
pub extern "C" fn decimal(kind: u32, n: u32) -> u32 {
    let m = n as usize;
    write(match kind {
        0 | 1 => value(kind as usize, m),
        2 => factorial(m) * value(1, m),
        3 => 1 << (n * n / 4),
        _ => factorial(m),
    })
}
fn log2(v: u128) -> f64 {
    let bits = (v as f64).to_bits();
    let mut e = (bits >> 52) as i64 - 1023;
    let mut m = f64::from_bits(bits & ((1 << 52) - 1) | 1023 << 52);
    if m > core::f64::consts::SQRT_2 {
        m /= 2.0;
        e += 1;
    }
    let s = (m - 1.0) / (m + 1.0);
    let (mut sum, mut power) = (0.0, s);
    let mut k = 1.0;
    while k < 28.0 {
        sum += power / k;
        power *= s * s;
        k += 2.0;
    }
    e as f64 + 2.0 * sum / core::f64::consts::LN_2
}
/// Divided by n². Kind 0: log₂ P_n, 1: log₂ T_n, 2: log₂(n!·T_n), 3: (n²−1)/4, 4: n²/4 + 3n/2. Negative: no value.
#[unsafe(no_mangle)]
pub extern "C" fn ratio(kind: u32, n: u32) -> f64 {
    let (m, x) = (n as usize, n as f64);
    let v = match kind {
        0 | 1 if value(kind as usize, m) != 0 => log2(value(kind as usize, m)),
        2 if value(1, m) != 0 => log2(factorial(m) * value(1, m)),
        3 => (x * x - 1.0) / 4.0,
        4 => x * x / 4.0 + 1.5 * x,
        _ => return -1.0,
    };
    v / (x * x)
}

// ---------------------------------------------------------------- counting partial orders

const FACT: [usize; 9] = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const PREFIX: usize = 5;

/// A naturally labelled order: every element has a larger label than those below it. It is built by adding one maximal
/// element at a time, given by its down-set. `ways[M]` counts the linear extensions of the down-set M, 0 for other sets.
struct Natural {
    k: usize,
    up: [u32; MAX],
    high: [u8; MAX],
    sets: [u8; 272],
    len: [usize; MAX + 1],
    ways: [u32; 256],
}

impl Natural {
    const fn new() -> Self {
        let mut ways = [0; 256];
        ways[0] = 1;
        let mut len = [0; MAX + 1];
        len[0] = 1;
        Natural { k: 0, up: [0; MAX], high: [0; MAX], sets: [0; 272], len, ways }
    }
    #[inline(always)]
    fn push(&mut self, below: u8) {
        let v = self.k;
        let bit = 1usize << v;
        let mut high = 0;
        for d in Bits(below as u32) {
            self.up[d] |= bit as u32;
            high = high.max(self.high[d]);
        }
        self.high[v] = high + 1;
        self.up[v] = 0;
        let mut len = self.len[v];
        for i in 0..self.len[v] {
            let m = self.sets[i];
            if m & below == below {
                let with = m as usize | bit;
                let mut ways = self.ways[m as usize];
                for x in Bits(m as u32) {
                    ways += self.ways[with & !(1 << x)];
                }
                self.ways[with] = ways;
                self.sets[len] = with as u8;
                len += 1;
            }
        }
        self.k = v + 1;
        self.len[v + 1] = len;
    }
    #[inline(always)]
    fn pop(&mut self) {
        let v = self.k - 1;
        for i in self.len[v]..self.len[v + 1] {
            self.ways[self.sets[i] as usize] = 0;
            self.sets[i] = 0;
        }
        for d in 0..v {
            self.up[d] &= !(1 << v);
        }
        self.k = v;
    }
    /// The ways to add one element with any label: a down-set D and an up-set U with d < u for all d in D, u in U.
    #[inline(always)]
    fn one_more(&self) -> u32 {
        let full = (1u32 << self.k) - 1;
        let len = self.len[self.k];
        let mut above = [0u32; 256]; // common upper bounds of D
        above[0] = full;
        let mut sum = len as u32;
        for i in 1..len {
            let d = self.sets[i] as u32;
            let top = 31 - d.leading_zeros(); // the largest label is maximal in D
            let bounds = above[(d ^ 1 << top) as usize] & self.up[top as usize];
            above[d as usize] = bounds;
            if bounds == 0 {
                sum += 1;
                continue;
            }
            // U lies within the bounds exactly if its complement, a down-set, contains all the rest.
            let rest = u8x16_splat((full & !bounds) as u8);
            let mut j = 0;
            while j < len {
                // SAFETY: `sets` has 16 bytes to spare, and unused entries are 0. `rest` is never 0, as it contains D.
                let set = unsafe { v128_load(self.sets.as_ptr().add(j) as *const v128) };
                sum += u8x16_bitmask(u8x16_eq(v128_and(set, rest), rest)).count_ones();
                j += 16;
            }
        }
        sum
    }
}

static mut NAT: Natural = Natural::new();
static mut HEIGHTS: [[u32; 40321]; MAX + 1] = [[0; 40321]; MAX + 1]; // by height and number of linear extensions
static mut MORE: [u64; 40321] = [0; 40321];
static mut BY_HEIGHT: [[u64; MAX + 1]; MAX + 1] = [[0; MAX + 1]; MAX + 1];
static mut STARTS: [[u8; PREFIX]; 400] = [[0; PREFIX]; 400];
static mut START_COUNT: usize = 0;
static mut NEXT: usize = 0;
static mut TARGET: usize = 0;

fn grow(s: &mut Natural, target: usize) {
    if s.k == target {
        let full = (1usize << target) - 1;
        let ways = s.ways[full] as usize;
        let high = s.high[..target].iter().max().map_or(0, |h| *h as usize);
        unsafe {
            HEIGHTS[high][ways] += 1;
            MORE[ways] += s.one_more() as u64;
        }
        return;
    }
    for i in 0..s.len[s.k] {
        s.push(s.sets[i]);
        grow(s, target);
        s.pop();
    }
}
fn collect(s: &mut Natural, path: &mut [u8; PREFIX]) {
    if s.k == PREFIX {
        unsafe {
            STARTS[START_COUNT] = *path;
            START_COUNT += 1;
        }
        return;
    }
    for i in 0..s.len[s.k] {
        path[s.k] = s.sets[i];
        s.push(s.sets[i]);
        collect(s, path);
        s.pop();
    }
}
/// Every labelled order P with e(P) linear extensions belongs to n!/e(P) pairs (extension, label of each place), so
/// P_n = n!·Σ 1/e(R) over the naturally labelled orders R. With equal e taken together, each term is an integer.
fn finish_posets(n: usize) {
    let f = FACT[n] as u64;
    let (mut now, mut next) = (0, 0);
    unsafe {
        for ways in 1..=FACT[n] {
            for h in 0..=n {
                let part = f * HEIGHTS[h][ways] as u64 / ways as u64;
                BY_HEIGHT[n][h] += part;
                now += part;
            }
            next += f * MORE[ways] / ways as u64;
        }
        OWN[0][n] = now;
        OWN[0][n + 1] = next;
    }
}
/// Begins to count P_n and P_{n+1} for n ≤ 8. Returns the number of parts for `poset_step`.
#[unsafe(no_mangle)]
pub extern "C" fn poset_begin(n: u32) -> u32 {
    let n = (n as usize).min(MAX);
    unsafe {
        for row in HEIGHTS.iter_mut() {
            row[..=FACT[n]].fill(0);
        }
        MORE[..=FACT[n]].fill(0);
        BY_HEIGHT[n] = [0; MAX + 1];
        OWN[0][n] = 0;
        OWN[0][n + 1] = 0;
        NAT = Natural::new();
        TARGET = n;
        NEXT = 0;
        START_COUNT = 0;
        if n >= PREFIX {
            collect(&mut NAT, &mut [0; PREFIX]);
        } else {
            START_COUNT = 1;
        }
        START_COUNT as u32
    }
}
/// Does one part. Returns the number of parts left.
#[unsafe(no_mangle)]
pub extern "C" fn poset_step() -> u32 {
    unsafe {
        if NEXT < START_COUNT {
            let depth = if TARGET >= PREFIX { PREFIX } else { 0 };
            for &below in &STARTS[NEXT][..depth] {
                NAT.push(below);
            }
            grow(&mut NAT, TARGET);
            for _ in 0..depth {
                NAT.pop();
            }
            NEXT += 1;
            if NEXT == START_COUNT {
                finish_posets(TARGET);
            }
        }
        (START_COUNT - NEXT) as u32
    }
}
/// Partial orders on n elements with this height, once `poset_begin(n)` has run to its end.
#[unsafe(no_mangle)]
pub extern "C" fn by_height(n: u32, h: u32) -> f64 {
    unsafe { BY_HEIGHT[n as usize & 15][h as usize & 15] as f64 }
}

// ---------------------------------------------------------------- counting triangle-free graphs

/// A new vertex may be joined to any independent set. `within[M]` counts the independent subsets of M.
struct Graph {
    k: usize,
    sets: [u16; 512],
    len: [usize; 10],
    within: [u16; 256],
    total: [u64; 3],
}
static mut GRAPH: Graph = Graph { k: 0, sets: [0; 512], len: [0; 10], within: [0; 256], total: [0; 3] };

fn grow_graph(g: &mut Graph, target: usize) {
    let k = g.k;
    let len = g.len[k];
    let bit = 1usize << k;
    if k + 1 == target {
        // The last vertex: `within` is not extended, only looked up.
        let full = bit - 1;
        for i in 0..len {
            let joined = g.sets[i] as usize;
            let mut all = len;
            let mut apart = 0u32;
            for j in 0..len {
                let s = g.sets[j] as usize;
                let rest = full & !s;
                apart += g.within[rest] as u32 + g.within[rest & !joined] as u32;
                if s & joined == 0 {
                    all += 1;
                    apart += g.within[rest] as u32;
                }
            }
            g.total[0] += 1;
            g.total[1] += all as u64;
            g.total[2] += (all * all) as u64 + apart as u64;
        }
        return;
    }
    for i in 0..len {
        let joined = g.sets[i] as usize;
        let mut end = len;
        for j in 0..len {
            let s = g.sets[j];
            if s as usize & joined == 0 {
                g.sets[end] = s | bit as u16;
                end += 1;
            }
        }
        for m in 0..bit {
            g.within[m | bit] = g.within[m] + g.within[m & !joined];
        }
        g.k = k + 1;
        g.len[k + 1] = end;
        grow_graph(g, target);
        g.k = k;
    }
}
/// Counts T_n, T_{n+1} and T_{n+2} from all triangle-free graphs on n vertices, 1 ≤ n ≤ 8. Each triangle-free graph on
/// the first four vertices (or on n − 1, if that is fewer) gives one part.
fn graph_part(g: &mut Graph, target: usize, part: &mut i32) {
    if g.k == 4 || g.k + 1 == target {
        *part -= 1;
        if *part == -1 {
            grow_graph(g, target);
        }
        return;
    }
    let k = g.k;
    let len = g.len[k];
    let bit = 1usize << k;
    for i in 0..len {
        let joined = g.sets[i] as usize;
        let mut end = len;
        for j in 0..len {
            let s = g.sets[j];
            if s as usize & joined == 0 {
                g.sets[end] = s | bit as u16;
                end += 1;
            }
        }
        for m in 0..bit {
            g.within[m | bit] = g.within[m] + g.within[m & !joined];
        }
        g.k = k + 1;
        g.len[k + 1] = end;
        graph_part(g, target, part);
        g.k = k;
    }
}
static mut GRAPH_NEXT: i32 = 0;
static mut GRAPH_TARGET: usize = 0;

#[unsafe(no_mangle)]
pub extern "C" fn graph_begin(n: u32) {
    unsafe {
        GRAPH_TARGET = (n as usize).clamp(1, MAX);
        GRAPH_NEXT = 0;
        GRAPH.total = [0; 3];
        for i in 0..3 {
            OWN[1][GRAPH_TARGET + i] = 0;
        }
        OWN[1][0] = 1;
    }
}
/// Does one part. Returns 0 when the count is complete.
#[unsafe(no_mangle)]
pub extern "C" fn graph_step() -> u32 {
    unsafe {
        GRAPH.k = 0;
        GRAPH.sets[0] = 0;
        GRAPH.len[0] = 1;
        GRAPH.within[0] = 1;
        let mut part = GRAPH_NEXT;
        graph_part(&mut GRAPH, GRAPH_TARGET, &mut part);
        GRAPH_NEXT += 1;
        if part >= 0 {
            for i in 0..3 {
                OWN[1][GRAPH_TARGET + i] = GRAPH.total[i];
            }
            return 0;
        }
        1
    }
}

// ---------------------------------------------------------------- uniformly random orders

/// All labelled orders on k elements, each once: element k is put above a down-set and below an up-set.
struct Labelled {
    up: [u32; MAX],
    down: [u32; MAX],
    n: usize,
    seen: u32,
    at: usize,
    count: usize,
}
const DRAWS: usize = 1000;
static mut RANK: [u32; DRAWS] = [0; DRAWS];
static mut WHO: [u16; DRAWS] = [0; DRAWS];
static mut DRAWN: [[u8; MAX]; DRAWS] = [[0; MAX]; DRAWS];
static mut SEED: u64 = 1;

fn random() -> u64 {
    unsafe {
        SEED = SEED.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = SEED;
        z = (z ^ z >> 30).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ z >> 27).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ z >> 31
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn seed(low: u32, high: u32) {
    unsafe { SEED = (high as u64) << 32 | low as u64 }
}
/// Uniform in 0..bound, without the bias of a plain remainder.
fn below(bound: u32) -> u32 {
    let b = bound as u64;
    let limit = u64::MAX / b * b;
    loop {
        let r = random();
        if r < limit {
            return (r % b) as u32;
        }
    }
}

fn labelled(s: &mut Labelled, k: usize) {
    let full = (1u32 << k) - 1;
    let last = k + 1 == s.n;
    // Down-sets, their common upper bounds, and up-sets.
    let mut lows = [0u8; 128];
    let mut bounds = [0u8; 128];
    let mut ups = [0u8; 128];
    let (mut low_len, mut up_len) = (0, 0);
    let mut need = [0u32; 128];
    let mut want = [0u32; 128];
    let mut above = [full; 128];
    for m in 0..=full {
        let i = m as usize;
        if m != 0 {
            let (rest, x) = ((m & (m - 1)) as usize, m.trailing_zeros() as usize);
            need[i] = need[rest] | s.down[x];
            want[i] = want[rest] | s.up[x];
            above[i] = above[rest] & s.up[x];
        }
        if need[i] & !m == 0 {
            lows[low_len] = m as u8;
            bounds[low_len] = above[i] as u8;
            low_len += 1;
        }
        if want[i] & !m == 0 {
            ups[up_len] = m as u8;
            up_len += 1;
        }
    }
    if last {
        // Skip all extensions at once if no rank falls among them.
        let mut count = 0;
        for i in 0..low_len {
            count += ups[..up_len].iter().filter(|&&u| u & !bounds[i] == 0).count() as u32;
        }
        if s.at < s.count && unsafe { RANK[s.at] } >= s.seen + count {
            s.seen += count;
            return;
        }
    }
    for i in 0..low_len {
        for j in 0..up_len {
            let (d, u) = (lows[i] as u32, ups[j] as u32);
            if u & !(bounds[i] as u32) != 0 || s.at == s.count {
                continue;
            }
            s.up[k] = u;
            s.down[k] = d;
            for x in Bits(d) {
                s.up[x] |= 1 << k;
            }
            for y in Bits(u) {
                s.down[y] |= 1 << k;
            }
            if last {
                unsafe {
                    while s.at < s.count && RANK[s.at] == s.seen {
                        for x in 0..s.n {
                            DRAWN[WHO[s.at] as usize][x] = s.up[x] as u8;
                        }
                        s.at += 1;
                    }
                }
                s.seen += 1;
            } else {
                labelled(s, k + 1);
            }
            for x in Bits(d) {
                s.up[x] &= !(1 << k);
            }
            for y in Bits(u) {
                s.down[y] &= !(1 << k);
            }
        }
    }
}
fn fetch(n: usize, count: usize) {
    unsafe {
        for i in 0..count {
            WHO[i] = i as u16;
        }
        // Insertion sort with gaps, by rank.
        for gap in [301, 132, 57, 23, 10, 4, 1] {
            for i in gap..count {
                let mut j = i;
                while j >= gap && RANK[j - gap] > RANK[j] {
                    RANK.swap(j - gap, j);
                    WHO.swap(j - gap, j);
                    j -= gap;
                }
            }
        }
    }
    labelled(&mut Labelled { up: [0; MAX], down: [0; MAX], n, seen: 0, at: 0, count }, 0);
}
/// Draws `count` orders on n ≤ 7 elements, each of the P_n with the same probability. Heights are counted at OUT[0..8].
#[unsafe(no_mangle)]
pub extern "C" fn sample(n: u32, count: u32) -> u32 {
    let (n, count) = (n as usize, (count as usize).min(DRAWS));
    if n == 0 || n > 7 {
        return 0;
    }
    for i in 0..count {
        unsafe { RANK[i] = below(LIT_P[n] as u32) }
    }
    fetch(n, count);
    unsafe {
        OUT[..9].fill(0);
        for i in 0..count {
            let mut p = Order::empty(n);
            for x in 0..n {
                p.up[x] = DRAWN[i][x] as u32;
            }
            OUT[p.levels()[..n].iter().max().map_or(0, |l| l + 1)] += 1;
        }
    }
    count as u32
}
/// Puts draw `i` of the last sample into the editor.
#[unsafe(no_mangle)]
pub extern "C" fn load_draw(n: u32, i: u32) {
    reset(n);
    for x in 0..ed().n {
        ed().up[x] = unsafe { DRAWN[i as usize % DRAWS][x] as u32 };
    }
}
/// Puts the order with this rank in the enumeration into the editor, n ≤ 7.
#[unsafe(no_mangle)]
pub extern "C" fn load_rank(n: u32, rank: u32) {
    unsafe { RANK[0] = rank }
    fetch((n as usize).clamp(1, 7), 1);
    load_draw(n, 0);
}
