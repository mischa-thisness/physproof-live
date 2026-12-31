//! Arithmetic of `#lab/order` ("Beat the order"): the 3-player binary game of `CausalOrderGame.lean`
//! where player `j` guesses `t_j = (!x_{j+1}) && x_{j+2}`, comparing fixed turn order (`<= 5/8`),
//! adaptive turn order (`<= 3/4`), and the consistent non-causal process `circleRule` (`8/8 = 1`),
//! together with deterministic seeded multi-round simulation, exhaustive enumeration of all fixed and
//! adaptive strategies, and exhaustive check of all 256 two-player binary processes.
#![no_std]
#![allow(static_mut_refs)]

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

const MAX_TRAJ: usize = 256;
const MAX_ROUNDS: u32 = 200_000;

/// Six permutations of `Fin 3`, ordered as `(first, second, third)`.
const PERMS: [[usize; 3]; 6] = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 2, 0],
    [1, 0, 2],
    [2, 0, 1],
    [2, 1, 0],
];

#[derive(Clone, Copy)]
struct Config {
    mode: u32,       // 0 = fixed, 1 = adaptive, 2 = loop (circleRule)
    first: usize,    // 0, 1, or 2
    choose_rev: u32, // 2-bit table for chooseReverse(x_first)
    g1: u32,         // 2-bit table for firstGuess(x_first)
    g2: u32,         // 4-bit table for secondGuess(x_first, x_sec)
    g3: u32,         // 8-bit table for thirdGuess(x_first, x_sec, x_third)
    loop_send: u32,  // 4-bit table for send(x_j, in_bit)
    loop_guess: u32, // 4-bit table for guess(x_j, in_bit)
}

static mut CFG: Config = Config {
    mode: 0,
    first: 0,
    choose_rev: 0,
    g1: 0,
    g2: 10, // x_first
    g3: 68, // !x_first && x_sec
    loop_send: 10,  // x_j (forwardAndReport)
    loop_guess: 12, // in_bit (forwardAndReport)
};

static mut OUT: [u32; 64] = [0; 64];
static mut TRAJ_K: [u32; MAX_TRAJ] = [0; MAX_TRAJ];
static mut TRAJ_W: [u32; MAX_TRAJ] = [0; MAX_TRAJ];
static mut HITS: [u32; 8] = [0; 8];

#[inline]
fn target_bit_u(j: usize, x: usize) -> usize {
    let x1 = (x >> ((j + 1) % 3)) & 1;
    let x2 = (x >> ((j + 2) % 3)) & 1;
    (1 - x1) & x2
}

#[inline]
fn target_mask_u(x: usize) -> usize {
    target_bit_u(0, x) | (target_bit_u(1, x) << 1) | (target_bit_u(2, x) << 2)
}

#[inline]
fn circle_rule_u(j: usize, a: usize) -> usize {
    target_bit_u(j, a)
}

#[inline]
fn second_player(first: usize, rev: usize) -> usize {
    if rev != 0 { (first + 2) % 3 } else { (first + 1) % 3 }
}

#[inline]
fn third_player(first: usize, rev: usize) -> usize {
    if rev != 0 { (first + 1) % 3 } else { (first + 2) % 3 }
}

/// Optimal 8-bit `thirdGuess` table for `(first, choose_rev)`: outputs `target_bit(third, x)` for every `(xf, xs, xt)`.
fn optimal_third_u(first: usize, choose_rev: u32) -> u32 {
    let p0 = first % 3;
    let mut table = 0u32;
    for idx in 0..8usize {
        let xf = idx & 1;
        let xs = (idx >> 1) & 1;
        let xt = (idx >> 2) & 1;
        let rev = ((choose_rev >> xf) & 1) as usize;
        let p1 = second_player(p0, rev);
        let p2 = third_player(p0, rev);
        let x = (xf << p0) | (xs << p1) | (xt << p2);
        if target_bit_u(p2, x) != 0 {
            table |= 1 << idx;
        }
    }
    table
}

/// Evaluates `circleRule` fixed points for input `x` and uniform `send` table: returns `(outcome_count, unique_a)`.
fn circle_fixed_points(x: usize, send_tbl: u32) -> (u32, usize) {
    let mut count = 0u32;
    let mut found = 0usize;
    for a in 0..8usize {
        let mut ok = true;
        for j in 0..3usize {
            let xj = (x >> j) & 1;
            let in_bit = circle_rule_u(j, a);
            let sent = ((send_tbl >> (xj | (in_bit << 1))) & 1) as usize;
            if ((a >> j) & 1) != sent {
                ok = false;
                break;
            }
        }
        if ok {
            count += 1;
            found = a;
        }
    }
    (count, found)
}

/// Evaluates `cfg` on input `x`: returns `(guess_mask, order_code, action_info)`.
fn eval_input(cfg: &Config, x: usize) -> (usize, u32, u32) {
    if cfg.mode == 2 {
        let (cnt, a) = circle_fixed_points(x, cfg.loop_send);
        let mut guess = 0usize;
        for j in 0..3usize {
            let xj = (x >> j) & 1;
            let in_bit = circle_rule_u(j, a);
            let gj = ((cfg.loop_guess >> (xj | (in_bit << 1))) & 1) as usize;
            guess |= gj << j;
        }
        return (guess, 0xFF, (cnt << 4) | (a as u32));
    }
    let p0 = cfg.first % 3;
    let xf = (x >> p0) & 1;
    let rev = ((cfg.choose_rev >> xf) & 1) as usize;
    let p1 = second_player(p0, rev);
    let p2 = third_player(p0, rev);
    let xs = (x >> p1) & 1;
    let xt = (x >> p2) & 1;
    let g_first = ((cfg.g1 >> xf) & 1) as usize;
    let g_sec = ((cfg.g2 >> (xf | (xs << 1))) & 1) as usize;
    let g_third = ((cfg.g3 >> (xf | (xs << 1) | (xt << 2))) & 1) as usize;
    let guess = (g_first << p0) | (g_sec << p1) | (g_third << p2);
    let order_code = (p0 | (p1 << 2) | (p2 << 4)) as u32;
    (guess, order_code, 0)
}

/// Checks `RespectsFixedOrder` for permutation `p` on an 8-entry `play` table.
fn respects_perm(play: &[usize; 8], perm: [usize; 3]) -> bool {
    let p0 = perm[0];
    let p1 = perm[1];
    for x in 0..8usize {
        for y in 0..8usize {
            if ((x >> p0) & 1) == ((y >> p0) & 1) {
                if ((play[x] >> p0) & 1) != ((play[y] >> p0) & 1) {
                    return false;
                }
                if ((x >> p1) & 1) == ((y >> p1) & 1) && ((play[x] >> p1) & 1) != ((play[y] >> p1) & 1) {
                    return false;
                }
            }
        }
    }
    true
}

/// Checks whether player `i`'s guess depends only on `x_i`.
fn blind_player(play: &[usize; 8], i: usize) -> bool {
    for x in 0..8usize {
        for y in 0..8usize {
            if ((x >> i) & 1) == ((y >> i) & 1) && ((play[x] >> i) & 1) != ((play[y] >> i) & 1) {
                return false;
            }
        }
    }
    true
}

// ---------------------------------------------------------------- deterministic xoshiro256++ PRNG

struct Rng {
    s: [u64; 4],
}

impl Rng {
    fn splitmix64(x: &mut u64) -> u64 {
        *x = x.wrapping_add(0x9e3779b97f4a7c15);
        let mut z = *x;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
        z ^ (z >> 31)
    }

    fn from_seed(seed: u32) -> Self {
        let mut x = (seed as u64) ^ 0x243f6a8885a308d3;
        let s = [
            Self::splitmix64(&mut x),
            Self::splitmix64(&mut x),
            Self::splitmix64(&mut x),
            Self::splitmix64(&mut x),
        ];
        Self { s }
    }

    #[inline]
    fn next_u64(&mut self) -> u64 {
        let result = self.s[0].wrapping_add(self.s[3]).rotate_left(23).wrapping_add(self.s[0]);
        let t = self.s[1] << 17;
        self.s[2] ^= self.s[0];
        self.s[3] ^= self.s[1];
        self.s[1] ^= self.s[2];
        self.s[0] ^= self.s[3];
        self.s[2] ^= t;
        self.s[3] = self.s[3].rotate_left(45);
        result
    }
}

// ---------------------------------------------------------------- exported Wasm ABI

#[unsafe(no_mangle)]
pub extern "C" fn out_ptr() -> *const u32 {
    unsafe { OUT.as_ptr() }
}

#[unsafe(no_mangle)]
pub extern "C" fn traj_k_ptr() -> *const u32 {
    unsafe { TRAJ_K.as_ptr() }
}

#[unsafe(no_mangle)]
pub extern "C" fn traj_w_ptr() -> *const u32 {
    unsafe { TRAJ_W.as_ptr() }
}

#[unsafe(no_mangle)]
pub extern "C" fn hits_ptr() -> *const u32 {
    unsafe { HITS.as_ptr() }
}

#[unsafe(no_mangle)]
pub extern "C" fn target_bit(j: u32, x: u32) -> u32 {
    target_bit_u((j % 3) as usize, (x & 7) as usize) as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn target_mask(x: u32) -> u32 {
    target_mask_u((x & 7) as usize) as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn optimal_third(first: u32, choose_rev: u32) -> u32 {
    optimal_third_u((first % 3) as usize, choose_rev & 3)
}

#[unsafe(no_mangle)]
pub extern "C" fn configure(
    mode: u32,
    first: u32,
    choose_rev: u32,
    g1: u32,
    g2: u32,
    g3: u32,
    loop_send: u32,
    loop_guess: u32,
) {
    let m = if mode > 2 { 2 } else { mode };
    let rev = if m == 0 {
        if choose_rev != 0 { 3 } else { 0 }
    } else {
        choose_rev & 3
    };
    unsafe {
        CFG = Config {
            mode: m,
            first: (first % 3) as usize,
            choose_rev: rev,
            g1: g1 & 3,
            g2: g2 & 15,
            g3: g3 & 255,
            loop_send: loop_send & 15,
            loop_guess: loop_guess & 15,
        };
    }
}

/// Evaluates the currently configured strategy on all 8 inputs and fills `OUT[0..40]`.
#[unsafe(no_mangle)]
pub extern "C" fn eval_all() -> u32 {
    let cfg = unsafe { CFG };
    let mut play = [0usize; 8];
    let mut win_count = 0u32;
    let mut win_mask = 0u32;
    let mut min_out = 99u32;
    let mut max_out = 0u32;

    for x in 0..8usize {
        let (guess, order_code, action_info) = eval_input(&cfg, x);
        let tgt = target_mask_u(x);
        play[x] = guess;
        if guess == tgt {
            win_count += 1;
            win_mask |= 1 << x;
        }
        let cnt = if cfg.mode == 2 { action_info >> 4 } else { 1 };
        if cnt < min_out { min_out = cnt; }
        if cnt > max_out { max_out = cnt; }
        let base = 8 + 4 * x;
        unsafe {
            OUT[base] = guess as u32;
            OUT[base + 1] = tgt as u32;
            OUT[base + 2] = order_code;
            OUT[base + 3] = action_info;
        }
    }

    let mut fixed_mask = 0u32;
    for (p_idx, perm) in PERMS.iter().enumerate() {
        if respects_perm(&play, *perm) {
            fixed_mask |= 1 << p_idx;
        }
    }
    let mut blind_mask = 0u32;
    for i in 0..3usize {
        if blind_player(&play, i) {
            blind_mask |= 1 << i;
        }
    }
    unsafe {
        OUT[0] = win_count;
        OUT[1] = win_mask;
        OUT[2] = fixed_mask;
        OUT[3] = blind_mask;
        OUT[4] = min_out;
        OUT[5] = max_out;
    }
    win_count
}

/// Runs `rounds` deterministic random rounds with `seed` against the current configuration.
/// Writes per-input hits to `HITS[0..8]`, trajectory checkpoints to `TRAJ_K` / `TRAJ_W`,
/// and summary `[wins, rounds, traj_len, seed]` to `OUT[40..44]`.
#[unsafe(no_mangle)]
pub extern "C" fn simulate(seed: u32, rounds: u32) -> u32 {
    let n = rounds.clamp(1, MAX_ROUNDS);
    let _ = eval_all();
    let win_mask = unsafe { OUT[1] };

    // Build sorted unique checkpoint indices in 1..=n (dense early, smooth to n).
    let mut marks = [0u32; MAX_TRAJ];
    let mut m_len = 0usize;
    let push_mark = |marks: &mut [u32; MAX_TRAJ], m_len: &mut usize, k: u32| {
        if k >= 1 && k <= n && (*m_len == 0 || marks[*m_len - 1] < k) && *m_len < MAX_TRAJ {
            marks[*m_len] = k;
            *m_len += 1;
        }
    };

    let early = if n < 24 { n } else { 24 };
    for k in 1..=early {
        push_mark(&mut marks, &mut m_len, k);
    }
    if n > early {
        let slots = (MAX_TRAJ - m_len - 1) as u64;
        if slots > 0 {
            let span = (n - early) as u64;
            for i in 1..=slots {
                // Quadratic spacing so early convergence and late settling are both crisp.
                let k = early + ((span * i * i) / (slots * slots)) as u32;
                push_mark(&mut marks, &mut m_len, k);
            }
        }
        push_mark(&mut marks, &mut m_len, n);
    }

    let mut rng = Rng::from_seed(seed);
    let mut hits = [0u32; 8];
    let mut wins = 0u32;
    let mut next_idx = 0usize;

    for r in 1..=n {
        let x = (rng.next_u64() & 7) as usize;
        hits[x] += 1;
        wins += (win_mask >> x) & 1;
        if next_idx < m_len && r == marks[next_idx] {
            unsafe {
                TRAJ_K[next_idx] = r;
                TRAJ_W[next_idx] = wins;
            }
            next_idx += 1;
        }
    }

    unsafe {
        HITS = hits;
        OUT[40] = wins;
        OUT[41] = n;
        OUT[42] = next_idx as u32;
        OUT[43] = seed;
    }
    wins
}

/// Exhaustive enumeration over all 98,304 `FixedOrderStrategy`, all 196,608 `AdaptiveOrderStrategy`,
/// all 64 `circleRule` reaction profiles, and all 256 two-player binary processes.
/// Writes 12 counts to `OUT[0..12]`.
#[unsafe(no_mangle)]
pub extern "C" fn census() {
    // 1. All 98,304 FixedOrderStrategy structs (6 perms x 4 g1 x 16 g2 x 256 g3)
    let mut fixed_max = 0u32;
    let mut fixed_at_max = 0u32;
    let mut fixed_total = 0u32;

    for first in 0..3usize {
        for &choose_rev in &[0u32, 3u32] {
            let t3 = optimal_third_u(first, choose_rev);
            for g1 in 0..4u32 {
                for g2 in 0..16u32 {
                    // 8-bit mask indexed by (xf, xs, xt) where player 1 and player 2 both match target.
                    let mut m12 = 0u32;
                    for idx in 0..8usize {
                        let xf = idx & 1;
                        let xs = (idx >> 1) & 1;
                        let xt = (idx >> 2) & 1;
                        let rev = ((choose_rev >> xf) & 1) as usize;
                        let p1 = second_player(first, rev);
                        let p2 = third_player(first, rev);
                        let x = (xf << first) | (xs << p1) | (xt << p2);
                        let ok1 = (((g1 >> xf) & 1) as usize) == target_bit_u(first, x);
                        let ok2 = (((g2 >> (xf | (xs << 1))) & 1) as usize) == target_bit_u(p1, x);
                        if ok1 && ok2 {
                            m12 |= 1 << idx;
                        }
                    }
                    for g3 in 0..256u32 {
                        let w = (m12 & !(g3 ^ t3)).count_ones();
                        fixed_total += 1;
                        if w > fixed_max {
                            fixed_max = w;
                            fixed_at_max = 1;
                        } else if w == fixed_max {
                            fixed_at_max += 1;
                        }
                    }
                }
            }
        }
    }

    // 2. All 196,608 AdaptiveOrderStrategy structs (3 first x 4 chooseReverse x 4 g1 x 16 g2 x 256 g3)
    let mut adapt_max = 0u32;
    let mut adapt_at_max = 0u32;
    let mut adapt_total = 0u32;

    for first in 0..3usize {
        for choose_rev in 0..4u32 {
            let t3 = optimal_third_u(first, choose_rev);
            for g1 in 0..4u32 {
                for g2 in 0..16u32 {
                    let mut m12 = 0u32;
                    for idx in 0..8usize {
                        let xf = idx & 1;
                        let xs = (idx >> 1) & 1;
                        let xt = (idx >> 2) & 1;
                        let rev = ((choose_rev >> xf) & 1) as usize;
                        let p1 = second_player(first, rev);
                        let p2 = third_player(first, rev);
                        let x = (xf << first) | (xs << p1) | (xt << p2);
                        let ok1 = (((g1 >> xf) & 1) as usize) == target_bit_u(first, x);
                        let ok2 = (((g2 >> (xf | (xs << 1))) & 1) as usize) == target_bit_u(p1, x);
                        if ok1 && ok2 {
                            m12 |= 1 << idx;
                        }
                    }
                    for g3 in 0..256u32 {
                        let w = (m12 & !(g3 ^ t3)).count_ones();
                        adapt_total += 1;
                        if w > adapt_max {
                            adapt_max = w;
                            adapt_at_max = 1;
                        } else if w == adapt_max {
                            adapt_at_max += 1;
                        }
                    }
                }
            }
        }
    }

    // 3. circleRule consistency across all 64 local reaction profiles (Bool -> Bool)^3
    let mut circle_ok = 0u32;
    for rcode in 0..64usize {
        let mut outcomes = 0u32;
        for a in 0..8usize {
            let mut fits = true;
            for j in 0..3usize {
                let in_bit = circle_rule_u(j, a);
                let react = (rcode >> (2 * j)) & 3;
                let sent = (react >> in_bit) & 1;
                if ((a >> j) & 1) != sent {
                    fits = false;
                    break;
                }
            }
            if fits {
                outcomes += 1;
            }
        }
        if outcomes == 1 {
            circle_ok += 1;
        }
    }

    // circleRule + forwardAndReport wins on all 8 inputs
    let mut circle_wins = 0u32;
    for x in 0..8usize {
        let (cnt, a) = circle_fixed_points(x, 10);
        if cnt == 1 && a == x {
            let mut ok = true;
            for j in 0..3usize {
                if circle_rule_u(j, a) != target_bit_u(j, x) {
                    ok = false;
                }
            }
            if ok {
                circle_wins += 1;
            }
        }
    }

    // 4. All 256 two-player binary processes omega : Fin 2 -> (Fin 2 -> Bool) -> Bool
    // Bits 0..4 encode omega_0(a) for a in 0..4; bits 4..8 encode omega_1(a).
    let mut two_at_most_one = 0u32;
    let mut two_consistent = 0u32;
    let mut two_non_fixed = 0u32;
    for rule in 0..256usize {
        let w0 = |a: usize| (rule >> a) & 1;
        let w1 = |a: usize| (rule >> (4 + a)) & 1;
        let mut amo = true;
        let mut cons = true;
        for f in 0..16usize {
            let f0 = f & 3;
            let f1 = (f >> 2) & 3;
            let mut cnt = 0u32;
            for a in 0..4usize {
                let a0 = a & 1;
                let a1 = (a >> 1) & 1;
                if a0 == ((f0 >> w0(a)) & 1) && a1 == ((f1 >> w1(a)) & 1) {
                    cnt += 1;
                }
            }
            if cnt > 1 {
                amo = false;
            }
            if cnt != 1 {
                cons = false;
            }
        }
        if amo {
            two_at_most_one += 1;
            // Fixed order 0 -> 1: w0 constant AND w1 depends only on a0.
            let ord01 = (0..4).all(|a| w0(a) == w0(0))
                && (0..4).all(|a| (0..4).all(|b| (a & 1) != (b & 1) || w1(a) == w1(b)));
            // Fixed order 1 -> 0: w1 constant AND w0 depends only on a1.
            let ord10 = (0..4).all(|a| w1(a) == w1(0))
                && (0..4).all(|a| (0..4).all(|b| ((a >> 1) & 1) != ((b >> 1) & 1) || w0(a) == w0(b)));
            if !ord01 && !ord10 {
                two_non_fixed += 1;
            }
        }
        if cons {
            two_consistent += 1;
        }
    }

    unsafe {
        OUT[0] = fixed_max;
        OUT[1] = fixed_total;
        OUT[2] = fixed_at_max;
        OUT[3] = adapt_max;
        OUT[4] = adapt_total;
        OUT[5] = adapt_at_max;
        OUT[6] = circle_ok;
        OUT[7] = circle_wins;
        OUT[8] = 256;
        OUT[9] = two_at_most_one;
        OUT[10] = two_consistent;
        OUT[11] = two_non_fixed;
    }
}

/// Interactive 2-player witness check (`rule_id = 0` for `oneWayBit`, `1` for `twoPlayerSwap`).
/// Returns a 4-bit mask of consistent outcomes `a = a0 | (a1 << 1)` for reactions `react0`, `react1` in `0..4`.
#[unsafe(no_mangle)]
pub extern "C" fn two_player_outcomes(rule_id: u32, react0: u32, react1: u32) -> u32 {
    let r0 = react0 & 3;
    let r1 = react1 & 3;
    let mut mask = 0u32;
    for a in 0..4u32 {
        let a0 = a & 1;
        let a1 = (a >> 1) & 1;
        let (in0, in1) = if rule_id == 0 { (0, a0) } else { (a1, a0) };
        if a0 == ((r0 >> in0) & 1) && a1 == ((r1 >> in1) & 1) {
            mask |= 1 << a;
        }
    }
    mask
}
