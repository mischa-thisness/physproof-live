//! Arithmetic of `#lab/influence`: networks ω of two to four events that send one bit each. A situation is the list a
//! of all bits sent, kept as a number whose bit i is aᵢ. Bit a of `rule[j]` is ωⱼ(a), what event j receives. No event
//! reads its own bit (`no_self_influence`). Everything is decided by looking at all cases.
#![no_std]
#![allow(static_mut_refs)]

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

const MAX: usize = 4;

#[derive(Clone, Copy)]
struct Network {
    n: usize,
    rule: [u16; MAX],
}
static mut NET: Network = Network { n: 3, rule: [0; MAX] };
static mut OUT: [u32; 16] = [0; 16];
static mut KIND: [u8; 4096] = [0; 4096];
static mut IMAGE: [u32; 4096] = [0; 4096];

impl Network {
    fn situations(&self) -> usize {
        1 << self.n
    }
    fn receives(&self, j: usize, a: usize) -> usize {
        (self.rule[j] >> a) as usize & 1
    }
    /// Events that would receive something else if only the bit of `i` changed (`ActiveAt`).
    fn active(&self, a: usize, i: usize) -> usize {
        (0..self.n).fold(0, |m, j| m | (self.receives(j, a) ^ self.receives(j, a ^ (1 << i))) << j)
    }
    /// Events that `i` influences in some situation (`Influences`).
    fn influences(&self, i: usize) -> usize {
        (0..self.situations()).fold(0, |m, a| m | self.active(a, i))
    }
    /// Situations in which every influence is active (`JointlyActive` says that there is one).
    fn all_active(&self) -> usize {
        (0..self.situations()).filter(|&a| (0..self.n).all(|i| self.active(a, i) == self.influences(i))).fold(0, |m, a| m | 1 << a)
    }
    /// Situations that agree with the reactions. Two bits of `code` per event: what it sends if it receives 0, and if 1.
    fn outcomes(&self, code: usize) -> usize {
        (0..self.situations())
            .filter(|&a| (0..self.n).all(|i| (a >> i) & 1 == (code >> (2 * i + self.receives(i, a))) & 1))
            .fold(0, |m, a| m | 1 << a)
    }
    fn consistent(&self) -> bool {
        (0..1usize << (2 * self.n)).all(|code| self.outcomes(code).count_ones() == 1)
    }
}

/// Everything that can be reached along the arrows `to`, by repeating until nothing changes.
fn closure(n: usize, mut to: [usize; MAX]) -> [usize; MAX] {
    for k in 0..n {
        for i in 0..n {
            if (to[i] >> k) & 1 == 1 {
                to[i] |= to[k];
            }
        }
    }
    to
}
fn arrows(net: &Network, of: impl Fn(usize) -> usize) -> [usize; MAX] {
    let mut to = [0; MAX];
    for (i, v) in to.iter_mut().enumerate().take(net.n) {
        *v = of(i);
    }
    to
}
fn has_loop(n: usize, to: [usize; MAX]) -> bool {
    let all = closure(n, to);
    (0..n).any(|i| (all[i] >> i) & 1 == 1)
}

fn net() -> &'static mut Network {
    unsafe { &mut NET }
}

#[unsafe(no_mangle)]
pub extern "C" fn out_ptr() -> *const u32 {
    unsafe { OUT.as_ptr() }
}
#[unsafe(no_mangle)]
pub extern "C" fn image_ptr() -> *const u32 {
    unsafe { IMAGE.as_ptr() }
}
#[unsafe(no_mangle)]
pub extern "C" fn size() -> u32 {
    net().n as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn reset(n: u32) {
    *net() = Network { n: (n as usize).clamp(2, MAX), rule: [0; MAX] };
}
/// Sets what event `j` receives in situation `a`, and in the one that differs only in its own bit.
#[unsafe(no_mangle)]
pub extern "C" fn write(j: u32, a: u32, bit: u32) {
    let net = net();
    let mask = 1u16 << a | 1 << (a ^ 1 << j);
    let rule = &mut net.rule[j as usize & 3];
    *rule = if bit & 1 == 1 { *rule | mask } else { *rule & !mask };
}
#[unsafe(no_mangle)]
pub extern "C" fn receives(j: u32, a: u32) -> u32 {
    net().receives(j as usize & 3, a as usize) as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn active(a: u32, i: u32) -> u32 {
    net().active(a as usize, i as usize) as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn influences(i: u32) -> u32 {
    net().influences(i as usize) as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn all_active() -> u32 {
    net().all_active() as u32
}
#[unsafe(no_mangle)]
pub extern "C" fn outcomes(code: u32) -> u32 {
    net().outcomes(code as usize) as u32
}
/// How many choices of reactions have no, one or several outcomes, then the first choice without and the first with
/// several, or 256.
#[unsafe(no_mangle)]
pub extern "C" fn reactions() {
    let net = net();
    let mut found = [0, 0, 0, 256, 256];
    for code in 0..1usize << (2 * net.n) {
        let k = net.outcomes(code).count_ones().min(2) as usize;
        found[k] += 1;
        let first = match k {
            0 => 3,
            2 => 4,
            _ => continue,
        };
        if found[first] == 256 {
            found[first] = code as u32;
        }
    }
    unsafe { OUT[..5].copy_from_slice(&found) };
}
/// What `i` can reach along influences: the order, if there are no loops.
#[unsafe(no_mangle)]
pub extern "C" fn later(i: u32) -> u32 {
    let net = net();
    closure(net.n, arrows(net, |k| net.influences(k)))[i as usize & 3] as u32
}
/// A shortest loop of influences in `OUT`. Returns its length, or 0. With `a` below 16 only influences that are active
/// in situation `a` count.
#[unsafe(no_mangle)]
pub extern "C" fn shortest_loop(a: u32) -> u32 {
    let net = net();
    let to = arrows(net, |i| if a < 16 { net.active(a as usize, i) } else { net.influences(i) });
    let mut path = [0usize; MAX];
    for length in 1..=net.n {
        // All sequences of `length` events, as numbers in base n.
        for word in 0..net.n.pow(length as u32) {
            let mut rest = word;
            for v in path.iter_mut().take(length) {
                *v = rest % net.n;
                rest /= net.n;
            }
            if (0..length).all(|k| (to[path[k]] >> path[(k + 1) % length]) & 1 == 1) {
                for k in 0..length {
                    unsafe { OUT[k] = path[k] as u32 };
                }
                return length as u32;
            }
        }
    }
    0
}

// ---------------------------------------------------------------- all networks of three events

/// Twelve bits: for each event the four answers to the bits of the next event and the one after it.
fn numbered(index: usize) -> Network {
    let mut net = Network { n: 3, rule: [0; MAX] };
    for j in 0..3 {
        for a in 0..8 {
            let read = (a >> ((j + 1) % 3)) & 1 | ((a >> ((j + 2) % 3)) & 1) << 1;
            net.rule[j] |= ((index >> (4 * j + read)) as u16 & 1) << a;
        }
    }
    net
}
#[unsafe(no_mangle)]
pub extern "C" fn load(index: u32) {
    *net() = numbered(index as usize & 4095);
}
#[unsafe(no_mangle)]
pub extern "C" fn index() -> u32 {
    let net = net();
    if net.n != 3 {
        return 4096;
    }
    let mut index = 0;
    for j in 0..3 {
        for read in 0..4 {
            let a = (read & 1) << ((j + 1) % 3) | (read >> 1) << ((j + 2) % 3);
            index |= net.receives(j, a) << (4 * j + read);
        }
    }
    index as u32
}
/// 0 not consistent. Consistent: 1 with the extra rule, 2 without it and without loops, 3 without it, with a loop that
/// is never active as a whole, 4 with a loop that is.
fn kind(net: &Network) -> u8 {
    if !net.consistent() {
        return 0;
    }
    if net.all_active() != 0 {
        return 1;
    }
    if !has_loop(net.n, arrows(net, |i| net.influences(i))) {
        return 2;
    }
    3 + (0..net.situations()).any(|a| has_loop(net.n, arrows(net, |i| net.active(a, i)))) as u8
}
#[unsafe(no_mangle)]
pub extern "C" fn kind_now() -> u32 {
    kind(net()) as u32
}
/// Sorts all 4,096 networks. `OUT` gets the five counts, then the number that obey the rule, then the number of those
/// that are consistent and still have a loop, then the number without loops, then of those the consistent ones.
#[unsafe(no_mangle)]
pub extern "C" fn census() {
    let mut count = [0u32; 9];
    for index in 0..4096 {
        let net = numbered(index);
        let k = kind(&net);
        let looped = has_loop(3, arrows(&net, |i| net.influences(i)));
        let rule = net.all_active() != 0;
        count[k as usize] += 1;
        count[5] += rule as u32;
        count[6] += (rule && looped && k != 0) as u32;
        count[7] += !looped as u32;
        count[8] += (!looped && k != 0) as u32;
        unsafe { KIND[index] = k };
    }
    unsafe { OUT[..9].copy_from_slice(&count) };
}
#[unsafe(no_mangle)]
pub extern "C" fn kind_of(index: u32) -> u32 {
    unsafe { KIND[index as usize & 4095] as u32 }
}
/// The next network of this kind after `index`, all the way around.
#[unsafe(no_mangle)]
pub extern "C" fn next_of(kind: u32, index: u32) -> u32 {
    (1..=4096).map(|step| (index + step) & 4095).find(|&i| kind_of(i) == kind).unwrap_or(index)
}
/// Networks in the map: 64 × 64, rows and columns in Gray code, so that neighbours differ in one entry of a table.
#[unsafe(no_mangle)]
pub extern "C" fn at(x: u32, y: u32) -> u32 {
    let gray = |v: u32| v ^ (v >> 1);
    gray(x & 63) | gray(y & 63) << 6
}
#[unsafe(no_mangle)]
pub extern "C" fn place(index: u32) -> u32 {
    let back = |v: u32| v ^ (v >> 1) ^ (v >> 2) ^ (v >> 3) ^ (v >> 4) ^ (v >> 5);
    back(index & 63) | back(index >> 6 & 63) << 6
}
#[unsafe(no_mangle)]
pub extern "C" fn paint(none: u32, order: u32, excluded: u32, circle: u32, whole: u32) {
    let colour = [none, order, excluded, circle, whole];
    for y in 0..64 {
        for x in 0..64 {
            unsafe { IMAGE[(y * 64 + x) as usize] = colour[kind_of(at(x, y)) as usize] };
        }
    }
}
