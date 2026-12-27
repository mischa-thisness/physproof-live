#![no_std]
#![no_main]

mod catalog;

use catalog::*;
use core::arch::wasm32::{u8x16_bitmask, u8x16_eq, u8x16_splat, unreachable, v128_load};
use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    unreachable()
}

const IN_CAP: usize = 512;
const DYN_TITLE_CAP: usize = 160;
const DYN_BODY_CAP: usize = 1280;

static mut IN_BUF: [u8; IN_CAP] = [0; IN_CAP];
static mut NORM_BUF: [u8; IN_CAP] = [0; IN_CAP];
static mut DYN_TITLE: [u8; DYN_TITLE_CAP] = [0; DYN_TITLE_CAP];
static mut DYN_BODY: [u8; DYN_BODY_CAP] = [0; DYN_BODY_CAP];

static mut RES_TITLE_PTR: u32 = 0;
static mut RES_TITLE_LEN: u32 = 0;
static mut RES_TAG_PTR: u32 = 0;
static mut RES_TAG_LEN: u32 = 0;
static mut RES_BODY_PTR: u32 = 0;
static mut RES_BODY_LEN: u32 = 0;
static mut RES_TONE: u32 = 0;

struct FixedBuf<'a> {
    buf: &'a mut [u8],
    len: usize,
}

impl<'a> FixedBuf<'a> {
    fn new(buf: &'a mut [u8]) -> Self {
        Self { buf, len: 0 }
    }

    #[inline(never)]
    fn push_bytes(&mut self, src: &[u8]) {
        let avail = self.buf.len().saturating_sub(self.len);
        let n = if src.len() < avail { src.len() } else { avail };
        let mut i = 0;
        while i < n {
            self.buf[self.len + i] = src[i];
            i += 1;
        }
        self.len += n;
    }

    fn push_str(&mut self, s: &str) {
        self.push_bytes(s.as_bytes());
    }
}

#[inline(never)]
fn set_result_ptrs(
    title_ptr: *const u8,
    title_len: usize,
    tag_ptr: *const u8,
    tag_len: usize,
    body_ptr: *const u8,
    body_len: usize,
    tone: u8,
) {
    unsafe {
        RES_TITLE_PTR = title_ptr as u32;
        RES_TITLE_LEN = title_len as u32;
        RES_TAG_PTR = tag_ptr as u32;
        RES_TAG_LEN = tag_len as u32;
        RES_BODY_PTR = body_ptr as u32;
        RES_BODY_LEN = body_len as u32;
        RES_TONE = tone as u32;
    }
}

#[inline(never)]
fn find_byte_simd(hay: &[u8], start: usize, needle: u8) -> usize {
    let len = hay.len();
    let mut i = start;
    let ptr = hay.as_ptr();
    let v_needle = u8x16_splat(needle);
    while i + 16 <= len {
        let chunk = unsafe { v128_load(ptr.add(i) as *const _) };
        let mask = u8x16_bitmask(u8x16_eq(chunk, v_needle));
        if mask != 0 {
            return i + (mask.trailing_zeros() as usize);
        }
        i += 16;
    }
    while i < len {
        if hay[i] == needle {
            return i;
        }
        i += 1;
    }
    len
}

#[inline(never)]
fn set_pool_record(pos: usize) -> u32 {
    let tone = POOL[pos + 1];
    let k_end = find_byte_simd(POOL, pos + 2, 0x1F);
    let t_start = k_end + 1;
    let t_end = find_byte_simd(POOL, t_start, 0x1F);
    let g_start = t_end + 1;
    let g_end = find_byte_simd(POOL, g_start, 0x1F);
    let b_start = g_end + 1;
    let b_end = find_byte_simd(POOL, b_start, 0x00);
    let base = POOL.as_ptr();
    unsafe {
        set_result_ptrs(
            base.add(t_start),
            t_end.saturating_sub(t_start),
            base.add(g_start),
            g_end.saturating_sub(g_start),
            base.add(b_start),
            b_end.saturating_sub(b_start),
            tone,
        );
    }
    1
}

#[inline(never)]
fn scan_pool(kind: u8, query: &[u8], prefix_mode: bool) -> u32 {
    let ki = kind as usize;
    if ki == 0 || ki >= KIND_OFFSETS.len() {
        return 0;
    }
    let mut pos = KIND_OFFSETS[ki] as usize;
    let end = if ki + 1 < KIND_OFFSETS.len() {
        KIND_OFFSETS[ki + 1] as usize
    } else {
        POOL.len()
    };
    while pos + 2 < end {
        let k_start = pos + 2;
        let k_end = find_byte_simd(POOL, k_start, 0x1F);
        let k_slice = &POOL[k_start..k_end];
        let hit = if prefix_mode {
            starts_with(query, k_slice)
        } else {
            bytes_eq(k_slice, query)
        };
        if hit {
            return set_pool_record(pos);
        }
        pos = find_byte_simd(POOL, k_end + 1, 0x00) + 1;
    }
    0
}

#[inline(never)]
fn find_exact(kind: u8, key: &[u8]) -> u32 {
    scan_pool(kind, key, false)
}

#[inline(never)]
fn find_prefix(kind: u8, text: &[u8]) -> u32 {
    scan_pool(kind, text, true)
}

#[inline(never)]
fn bytes_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut i = 0;
    while i < a.len() {
        if a[i] != b[i] {
            return false;
        }
        i += 1;
    }
    true
}

#[inline(never)]
fn starts_with(hay: &[u8], pre: &[u8]) -> bool {
    if hay.len() < pre.len() {
        return false;
    }
    bytes_eq(&hay[..pre.len()], pre)
}

#[inline(never)]
fn contains(hay: &[u8], needle: &[u8]) -> bool {
    if needle.is_empty() {
        return true;
    }
    if hay.len() < needle.len() {
        return false;
    }
    let first = needle[0];
    let end = hay.len() - needle.len();
    let mut i = 0;
    while i <= end {
        i = find_byte_simd(hay, i, first);
        if i > end {
            return false;
        }
        if bytes_eq(&hay[i..i + needle.len()], needle) {
            return true;
        }
        i += 1;
    }
    false
}

/// Zero-pointer packed rule tables: `[mode:u8][pat][0x1F][target][0x00]`.
/// Mode byte: `b'E'` = exact, `b'P'` = starts_with, `b'C'` = contains, or kind u8 for alias tables.
macro_rules! pack_rules {
    ($(($m:literal, $pat:literal, $tgt:literal)),* $(,)?) => {
        concat!($(concat!($m, $pat, "\x1f", $tgt, "\0")),*).as_bytes()
    };
}

#[inline(never)]
fn lookup_rules(query: &[u8], kind: u8, packed: &[u8]) -> u32 {
    let mut pos = 0;
    let len = packed.len();
    while pos + 2 < len {
        let mode = packed[pos];
        let p_end = find_byte_simd(packed, pos + 1, 0x1F);
        let t_start = p_end + 1;
        let t_end = find_byte_simd(packed, t_start, 0x00);
        let pat = &packed[pos + 1..p_end];
        let hit = match mode {
            b'E' => bytes_eq(query, pat),
            b'P' => starts_with(query, pat),
            _ => contains(query, pat),
        };
        if hit {
            return find_exact(kind, &packed[t_start..t_end]);
        }
        pos = t_end + 1;
    }
    0
}

#[inline(never)]
fn lookup_aliases(query: &[u8], packed: &[u8]) -> u32 {
    let mut pos = 0;
    let len = packed.len();
    while pos + 2 < len {
        let target_kind = packed[pos];
        let p_end = find_byte_simd(packed, pos + 1, 0x1F);
        let t_start = p_end + 1;
        let t_end = find_byte_simd(packed, t_start, 0x00);
        if bytes_eq(query, &packed[pos + 1..p_end]) {
            return find_exact(target_kind, &packed[t_start..t_end]);
        }
        pos = t_end + 1;
    }
    0
}

unsafe fn normalize_into_buf(raw_len: usize, uppercase: bool) -> usize {
    let n = if raw_len > IN_CAP { IN_CAP } else { raw_len };
    let mut i = 0;
    let mut out = 0;
    let mut pending_space = false;

    unsafe {
        while i < n {
            if i + 2 < n {
                let b0 = IN_BUF[i];
                let b1 = IN_BUF[i + 1];
                let b2 = IN_BUF[i + 2];
                if (b0 == 0xE2 && b1 == 0x96 && (b2 == 0xB2 || b2 == 0xB4 || b2 == 0xBC || b2 == 0xBE))
                    || (b0 == 0xE2 && b1 == 0x9A && (b2 == 0xA0 || b2 == 0xA1))
                    || (b0 == 0xE2 && b1 == 0x98 && b2 == 0x85)
                    || (b0 == 0xEF && b1 == 0xB8 && b2 == 0x8F)
                {
                    i += 3;
                    continue;
                }
            }
            let mut b = IN_BUF[i];
            i += 1;
            if b == b' ' || b == b'\t' || b == b'\n' || b == b'\r' {
                if out > 0 {
                    pending_space = true;
                }
                continue;
            }
            if pending_space && out < IN_CAP {
                NORM_BUF[out] = b' ';
                out += 1;
                pending_space = false;
            }
            if uppercase && b >= b'a' && b <= b'z' {
                b -= 32;
            }
            if out < IN_CAP {
                NORM_BUF[out] = b;
                out += 1;
            }
        }
    }
    out
}

fn is_pp_tag(s: &[u8]) -> bool {
    s.len() == 7
        && s[0] == b'P'
        && s[1] == b'P'
        && s[2] == b'-'
        && s[3].is_ascii_digit()
        && s[4].is_ascii_digit()
        && s[5].is_ascii_digit()
        && s[6].is_ascii_digit()
}

fn resolve_rv_gpr(norm: &[u8], flags: u32) -> u32 {
    if norm.len() < 3 || norm[0] != b'X' {
        return 0;
    }
    let mut idx: usize = 0;
    let mut digits = 0;
    let mut i = 1;
    while i < norm.len() && norm[i].is_ascii_digit() {
        idx = idx * 10 + (norm[i] - b'0') as usize;
        digits += 1;
        i += 1;
    }
    if digits == 0 || idx >= 32 || i >= norm.len() || norm[i] != b'/' {
        return 0;
    }
    let mut pos = 0usize;
    let mut cur = 0usize;
    while cur < idx && pos < RV_ABI_POOL.len() {
        pos = find_byte_simd(RV_ABI_POOL, pos, 0x00) + 1;
        cur += 1;
    }
    if pos >= RV_ABI_POOL.len() {
        return 0;
    }
    let name_end = find_byte_simd(RV_ABI_POOL, pos, 0x1F);
    let tech_start = name_end + 1;
    let tech_end = find_byte_simd(RV_ABI_POOL, tech_start, 0x1E);
    let plain_start = tech_end + 1;
    let plain_end = find_byte_simd(RV_ABI_POOL, plain_start, 0x00);
    let tone = if (flags & 1) != 0 { TONE_LIVE } else { TONE_NEUTRAL };
    unsafe {
        let title_ptr = core::ptr::addr_of_mut!(DYN_TITLE).cast::<u8>();
        let body_ptr = core::ptr::addr_of_mut!(DYN_BODY).cast::<u8>();
        let mut tw = FixedBuf::new(core::slice::from_raw_parts_mut(title_ptr, DYN_TITLE_CAP));
        tw.push_str("RISC-V Register ");
        tw.push_bytes(&RV_ABI_POOL[pos..name_end]);
        let mut bw = FixedBuf::new(core::slice::from_raw_parts_mut(body_ptr, DYN_BODY_CAP));
        bw.push_bytes(&RV_ABI_POOL[tech_start..tech_end]);
        bw.push_str(" Cyan highlight marks a 64-bit register whose value changed on the most recently retired instruction.\x1e");
        bw.push_bytes(&RV_ABI_POOL[plain_start..plain_end]);
        let tag = "RV64GC GPR";
        set_result_ptrs(title_ptr, tw.len, tag.as_ptr(), tag.len(), body_ptr, bw.len, tone);
    }
    1
}

fn resolve_rv_pmp(raw: &[u8], flags: u32) -> u32 {
    let sep = find_byte_simd(raw, 0, 0x1F);
    let id = &raw[..sep];
    let role = if sep + 1 < raw.len() { &raw[sep + 1..] } else { &[] };
    let locked = (flags & 1) != 0;
    let m_only = (flags & 2) != 0;
    let is_off = (flags & 4) != 0;

    let (tag, tone) = if locked {
        ("PMP LOCKED (L=1)", TONE_PURE)
    } else if is_off {
        ("PMP INACTIVE", TONE_NEUTRAL)
    } else {
        ("PMP REGION", TONE_LIVE)
    };

    unsafe {
        let title_ptr = core::ptr::addr_of_mut!(DYN_TITLE).cast::<u8>();
        let body_ptr = core::ptr::addr_of_mut!(DYN_BODY).cast::<u8>();
        let mut tw = FixedBuf::new(core::slice::from_raw_parts_mut(title_ptr, DYN_TITLE_CAP));
        tw.push_str("Hardware Firewall Entry ");
        tw.push_bytes(id);
        if !role.is_empty() && !bytes_eq(role, "\u{2014}".as_bytes()) && !bytes_eq(role, b"-") {
            tw.push_str(" \u{00B7} ");
            tw.push_bytes(role);
        }

        let mut bw = FixedBuf::new(core::slice::from_raw_parts_mut(body_ptr, DYN_BODY_CAP));
        if is_off {
            bw.push_str("Disabled Physical Memory Protection slot (A=OFF); matches no physical address range. Hardware evaluates entries lowest-index first (pmp0 before pmp7).\x1eAn unlatched padlock sitting idle on the memory firewall: right now it imposes no rule, so the check moves on to the active higher-numbered entries.");
        } else {
            bw.push_str("Enforces hardware R/W/X permissions on this physical address window on the CPU bus before any fetch, load, or store completes. ");
            bw.push_str(if locked {
                "Hardware lock bit L=1 seals this rule permanently—even against M-mode—until physical reset."
            } else {
                "Configured by trusted M-mode boot firmware before dropping to untrusted U-mode."
            });
            if m_only {
                bw.push_str(" M-ONLY clears all U-mode permissions so untrusted code cannot touch secrets here.");
            }
            bw.push_str("\x1e");
            bw.push_str(if locked && m_only {
                "A welded steel vault wall in silicon: once boot firmware throws the lock bit, not even the kernel can loosen it, sealing user code out until power-off."
            } else if locked {
                "Once locked at boot, this boundary is frozen in hardware until restart so no later bug can rewrite read, write, or execute rules."
            } else if m_only {
                "A kernel-only safe enforced by processor circuitry on every bus cycle, immediately trapping any user program trying to inspect or alter protected state."
            } else {
                "Silicon hardware inspects this rule on every bus cycle, stopping forbidden reads, writes, or code jumps at the circuit level."
            });
        }
        set_result_ptrs(title_ptr, tw.len, tag.as_ptr(), tag.len(), body_ptr, bw.len, tone);
    }
    1
}

const E_TIER_META: [(&str, &str, &str, &str, u8); 5] = [
    ("E0", "Pure Math",
      "Pure mathematical or metatheoretic module with no physical observable claimed (honored default for foundational theories).",
      "Pure math foundations need no lab experiment\u{2014}they build the logical machinery that physical theorems rest on.", TONE_NEUTRAL),
    ("E1", "Indirect / Sim",
      "Connected indirectly to physical reality via numerical simulation, dimensional consistency checks, or downstream benchmark calculations.",
      "The equations check out dimensionally and match computer simulations, though they are not yet tied straight to raw lab measurements.", TONE_LIVE),
    ("E2", "Validation Linked",
      "Matched to published laboratory GUM error-budget data in Validation/, queued for full kernel-discharged E3 promotion.",
      "Real experimental measurements and uncertainty budgets are paired with this theory, awaiting the final step of checking the numbers inside Lean\u{2019}s kernel.", TONE_PILLAR),
    ("E3", "Kernel-Discharged",
      "Laboratory measurement coupled directly to formal theory inside the Lean 4 kernel with zero external script gap.",
      "Real-world lab measurements are verified right inside the mathematical proof checker itself, leaving no untrusted Python script bridging theory and data.", TONE_PURE),
    ("E4", "Raw-Data Verified",
      "Published trial-level experimental counts and anytime-valid martingale / likelihood bounds verified inside the Lean 4 kernel with client-RAM SHA-256 raw archive replay.",
      "Goes beyond summary error bars all the way to raw laboratory event records\u{2014}reproducing exact trial counts privately in browser RAM and checking the statistical proof in Lean.", TONE_LIVE),
];

const B_TIER_META: [(&str, &str, &str, &str, u8); 5] = [
    ("B0", "Pure Theory",
      "Pure continuum or abstract mathematical theory with no hardware RTL or RISC-V ISA bridge claimed (honored default).",
      "Stays cleanly in continuous or abstract physics without claiming a direct wire into microchip logic.", TONE_NEUTRAL),
    ("B1", "Candidate Bridge",
      "Identified theoretical candidate with a clear semantic target inside the verified OS, RISC-V ISA, or Silicon RTL stack.",
      "Researchers have mapped out how this abstract physics principle could one day enforce a real guarantee in computer hardware or firmware.", TONE_SORRY),
    ("B2a", "Bridge Sketch",
      "Carries a falsifiable Lean 4 bridge sketch specifying how the theorem couples down into ISA instructions or RTL circuit logic.",
      "A concrete blueprint already exists in Lean showing how the physics equation translates into digital hardware behavior, though the final cross-repo proof is still open.", TONE_PILLAR),
    ("B2b", "Bridge Ready",
      "Formally aligned interface ready for final cross-repo wiring into physproof-system OS firmware or PhysProof-SoC RTL proofs.",
      "Both sides of the plug fit together cleanly; only the final cross-repository proof lock remains before this theorem applies to the hardware model.", TONE_PILLAR),
    ("B3", "Circuit Model",
      "Machine-checked against the physproof-system Lean models of the RV64 instruction set and the cycle-accurate circuit. Nothing is proved about the SKY130A layout.",
      "This theorem is proved about the mathematical model of the chip\u{2019}s circuits, not about a manufactured chip.", TONE_LIVE),
];

fn parse_e_idx(s: &[u8]) -> Option<usize> {
    if s.len() >= 2 && s[0] == b'E' && s[1] >= b'0' && s[1] <= b'4' { Some((s[1] - b'0') as usize) } else { None }
}

fn parse_b_idx(s: &[u8]) -> Option<usize> {
    if s.len() < 2 || s[0] != b'B' { return None; }
    match s[1] {
        b'0' => Some(0),
        b'1' => Some(1),
        b'2' => Some(if s.len() >= 3 && s[2] == b'B' { 3 } else { 2 }),
        b'3' => Some(4),
        _ => None,
    }
}

#[inline(never)]
fn set_dyn_str(title: &str, tag: &str, body: &str, tone: u8) -> u32 {
    unsafe {
        let tp = core::ptr::addr_of_mut!(DYN_TITLE).cast::<u8>();
        let bp = core::ptr::addr_of_mut!(DYN_BODY).cast::<u8>();
        let mut tw = FixedBuf::new(core::slice::from_raw_parts_mut(tp, DYN_TITLE_CAP));
        tw.push_str(title);
        let mut bw = FixedBuf::new(core::slice::from_raw_parts_mut(bp, DYN_BODY_CAP));
        bw.push_str(body);
        set_result_ptrs(tp, tw.len, tag.as_ptr(), tag.len(), bp, bw.len, tone);
    }
    1
}

fn resolve_eb_cell(norm: &[u8], flags: u32) -> u32 {
    if flags == 0 {
        let sep = find_byte_simd(norm, 0, b':');
        if sep >= norm.len() { return 0; }
        let Some(ei) = parse_e_idx(&norm[..sep]) else { return 0 };
        let Some(bi) = parse_b_idx(&norm[sep + 1..]) else { return 0 };
        if ei == 3 && bi == 4 {
            return set_dyn_str(
                "E3 \u{00D7} B3 \u{00B7} Double-Grounded Crown",
                "DUAL B3+E3 CROWN",
                "Highest grounding tier: proved about the cycle-accurate Lean model of the PhysProof-SoC circuit (B3) AND kernel-discharged against measured lab GUM witnesses (E3). Click to inspect modules below, filter #index, or isolate in #graph.\x1eThis is the gold standard of PhysProof: the same mathematical theorem is anchored to reality at both ends\u{2014}tested against real laboratory instruments above and tied to the model of a circuit below.",
                TONE_PURE,
            );
        }
        let (ec, el, ed, ep, _) = E_TIER_META[ei];
        let (bc, bl, bd, bp_txt, _) = B_TIER_META[bi];
        let tone = if ei == 3 { TONE_PURE } else if bi == 4 { TONE_LIVE } else if ei == 2 || bi >= 2 { TONE_PILLAR } else { TONE_NEUTRAL };
        unsafe {
            let tp = core::ptr::addr_of_mut!(DYN_TITLE).cast::<u8>();
            let bp = core::ptr::addr_of_mut!(DYN_BODY).cast::<u8>();
            let mut tw = FixedBuf::new(core::slice::from_raw_parts_mut(tp, DYN_TITLE_CAP));
            tw.push_str(ec); tw.push_str(" \u{00D7} "); tw.push_str(bc); tw.push_str(" \u{00B7} "); tw.push_str(el); tw.push_str(" \u{00D7} "); tw.push_str(bl);
            let mut bw = FixedBuf::new(core::slice::from_raw_parts_mut(bp, DYN_BODY_CAP));
            bw.push_str(ec); bw.push_str(": "); bw.push_str(ed); bw.push_str(" "); bw.push_str(bc); bw.push_str(": "); bw.push_str(bd); bw.push_str(" Click to drill down in #index or #graph.\x1e");
            bw.push_str(ep); bw.push_str(" "); bw.push_str(bp_txt);
            let tag = "E\u{00D7}B FRONTIER";
            set_result_ptrs(tp, tw.len, tag.as_ptr(), tag.len(), bp, bw.len, tone);
        }
        return 1;
    }

    if starts_with(norm, "\u{03A3}".as_bytes()) {
        return set_dyn_str(
            "E\u{00D7}B Matrix Marginal Total",
            "MATRIX TOTAL",
            "Live sum of all indexed Lean 4 modules in this Empirical grounding row (E0\u{2013}E3) or Hardware Bridge column (B0\u{2013}B3) across the corpus.\x1eThese row and column totals show at a glance how much of the entire physics library has reached each rung of experimental lab confirmation or verified hardware grounding.",
            TONE_LIVE,
        );
    }
    let tier = if let Some(ei) = parse_e_idx(norm) {
        let (c, l, d, p, t) = E_TIER_META[ei];
        Some(("Empirical Tier ", "EMPIRICAL TIER", c, l, d, p, t))
    } else if let Some(bi) = parse_b_idx(norm) {
        let (c, l, d, p, t) = B_TIER_META[bi];
        Some(("Hardware Bridge ", "SILICON BRIDGE", c, l, d, p, t))
    } else {
        None
    };
    if let Some((pre, tag, c, l, d, p, tone)) = tier {
        unsafe {
            let tp = core::ptr::addr_of_mut!(DYN_TITLE).cast::<u8>();
            let bp = core::ptr::addr_of_mut!(DYN_BODY).cast::<u8>();
            let mut tw = FixedBuf::new(core::slice::from_raw_parts_mut(tp, DYN_TITLE_CAP));
            tw.push_str(pre); tw.push_str(c); tw.push_str(" \u{00B7} "); tw.push_str(l);
            let mut bw = FixedBuf::new(core::slice::from_raw_parts_mut(bp, DYN_BODY_CAP));
            bw.push_str(d); bw.push_str("\x1e"); bw.push_str(p);
            set_result_ptrs(tp, tw.len, tag.as_ptr(), tag.len(), bp, bw.len, tone);
        }
        return 1;
    }
    0
}

const BADGE_RULES: &[u8] = pack_rules![
    ("P", "LIVE ", "SESSION_LIVE"),
    ("E", "LIVE", "SESSION_LIVE"),
    ("P", "IDLE ", "SESSION_IDLE"),
    ("E", "IDLE", "SESSION_IDLE"),
    ("E", "REJECTED", "SUPEROPT_REJECTED"),
    ("E", "KERNEL PROVED", "PROVED"),
    ("E", "YOSYS EQUIV", "EQUIV"),
    ("E", "PHYSICAL TCB", "TCB"),
    ("C", "TRANSITIVE KERNEL PURE", "TRANS_PURE"),
    ("P", "ROOT SORRY", "ROOT_SORRY"),
    ("P", "ROOT AXIOM", "ROOT_AXIOM"),
    ("P", "TRANSITIVELY TAINTED", "TRANS_TAINT"),
    ("P", "ASSERT_PURE_KERNEL", "GUARDED"),
    ("C", "NATIVE_DECIDE", "NATIVE_DECIDE"),
    ("C", "FORMALIZATION GAP", "PERM_GAP"),
    ("C", "UNSAFE", "UNSAFE_BADGE"),
    ("P", "VENDORED", "VENDOR_BADGE"),
    ("P", "SCOPE \u{00B7}", "SCOPE_GRADE"),
    ("E", "WHOLE", "SCOPE_GRADE"),
    ("E", "MORE_GENERAL", "SCOPE_GRADE"),
    ("E", "CLAUSES", "SCOPE_GRADE"),
    ("E", "SPECIAL_CASE", "SCOPE_GRADE"),
    ("E", "CONDITIONAL_ON", "SCOPE_GRADE"),
    ("E", "TOY_MODEL", "SCOPE_GRADE"),
    ("E", "STATEMENT_ONLY", "SCOPE_GRADE"),
    ("E", "REFUTES", "SCOPE_GRADE"),
    ("C", "NANODA_LIB WASM VERIFIABLE", "WASM_VERIFIABLE"),
    ("P", "B3 SILICON", "SILICON_LINK"),
    ("P", "SILICON \u{00B7}", "SILICON_LINK"),
];

/// Whether every sorry count in the badge is zero and every axiom count is zero or counts standard axioms only.
fn is_clean_audit(norm: &[u8]) -> bool {
    let is_none = |t: &[u8]| bytes_eq(t, b"0") || bytes_eq(t, b"NO") || bytes_eq(t, b"ZERO");
    let (mut before, mut prev): (&[u8], &[u8]) = (b"", b"");
    let mut at = 0usize;
    while at < norm.len() {
        let end = find_byte_simd(norm, at, b' ').min(norm.len());
        let tok = &norm[at..end];
        let dirty = if starts_with(tok, b"SORRY") {
            !is_none(prev)
        } else if starts_with(tok, b"AX") {
            !(is_none(prev) || bytes_eq(prev, b"STD") || (bytes_eq(prev, b"CUSTOM") && is_none(before)))
        } else {
            false
        };
        if dirty { return false; }
        before = prev;
        prev = tok;
        at = end + 1;
    }
    true
}

fn resolve_badge(norm: &[u8], flags: u32) -> u32 {
    if flags == 1 {
        if bytes_eq(norm, b"PROVED") {
            return find_exact(KIND_BADGE, b"SUPEROPT_PROVED");
        }
    }
    if find_exact(KIND_BADGE, norm) != 0 {
        return 1;
    }
    if is_pp_tag(norm) {
        return find_exact(KIND_KEY, b"row.badge.pp");
    }
    // The metal panel uses E0 and E1 for something else than the empirical tiers.
    if (starts_with(norm, b"E0 ") || starts_with(norm, b"E1 ")) && contains(norm, b"TCB") {
        return if contains(norm, b"NON-TCB") {
            set_dyn_str(
                "Metal Stratum E0 \u{00B7} Outside the Trusted Base",
                "METAL STRATUM",
                "Quarantined prototype code in metal/experimental. It is not part of the trusted computing base and has no hardware isolation yet.\x1eAn experiment kept apart from the trusted code: no security claim rests on it. This E0 is not an empirical tier.",
                TONE_SORRY,
            )
        } else {
            set_dyn_str(
                "Metal Stratum E1 \u{00B7} Trusted Computing Base",
                "METAL STRATUM",
                "Code in metal/tcb, the trusted computing base of the metal stack: the proof checkers and the RV64GC monitor, which uses hardware Physical Memory Protection.\x1eThis is code you have to trust, because the guarantees of the metal stack rest on it. This E1 is not an empirical tier.",
                TONE_PURE,
            )
        };
    }
    if (norm.len() >= 3 && norm[0] == b'E' && norm[1] >= b'0' && norm[1] <= b'4' && norm[2] == b' ')
        || contains(norm, b"CANDIDATE BRIDGE")
    {
        return resolve_eb_cell(norm, 1);
    }
    if contains(norm, b"SORRY") && contains(norm, b"AX") {
        if is_clean_audit(norm) {
            return find_exact(KIND_BADGE, b"AXIOM_AUDIT");
        }
        return set_dyn_str(
            "Axiom & Proof Completeness Audit",
            "READ THE COUNTS",
            "Counts the unfinished steps (sorry) and the axioms this proof rests on. It is complete only with zero sorry and with no axioms beyond Lean\u{2019}s standard ones (propext, Classical.choice, Quot.sound), which the badge marks as std. A dash means that the value was not recorded.\x1eThis badge is not a clean result: it reports an open step, an extra axiom or a missing value.",
            TONE_SORRY,
        );
    }
    if starts_with(norm, b"E3.5") {
        return find_exact(KIND_KEY, b"graph.badge_e35");
    }
    if contains(norm, b"PURE CIC") {
        return find_exact(KIND_KEY, b"badge.pure_cic0");
    }
    lookup_rules(norm, KIND_BADGE, BADGE_RULES)
}

const HREF_RULES: &[u8] = pack_rules![
    ("C", "TRUST.md", "ftr.trust"),
    ("C", "users/mischa-thisness/projects/3", "journal.projects3"),
    ("C", "physproof-system/tree/main/os", "ftr.leanos"),
    ("C", "physproof-system/tree/main/silicon", "ftr.soc"),
    ("E", "/?log=archive", "dl.archive"),
    ("E", "/llms.txt", "ftr.llms"),
    ("E", "/llms-full.txt", "ag.llms_full"),
    ("E", "/agent-prompt.txt", "ag.agent_prompt"),
    ("E", "/ai.txt", "ag.ai_txt"),
    ("E", "/.well-known/tdmrep.json", "ag.tdmrep"),
    ("E", "/.well-known/mcp/server.json", "ag.server_json"),
    ("C", "format=sse", "ag.live_sse"),
    ("E", "/openapi.json", "ftr.openapi"),
    ("E", "/.well-known/api-catalog", "ftr.apicatalog"),
    ("C", "/.well-known/mcp/server-card.json", "ag.server_card"),
    ("C", "/.well-known/agent-skills", "ag.skills"),
    ("E", "/.well-known/agent.json", "ag.a2a"),
    ("C", "/.well-known/search", "ag.search"),
    ("C", "/.well-known/graph", "ag.graph"),
    ("E", "/meta.json", "ag.meta"),
    ("E", "/epistemic-manifest.json", "ag.epistemic"),
    ("E", "/ro-crate-metadata.json", "ag.rocrate"),
    ("E", "/datasets.json", "ag.datasets"),
    ("E", "/rlvr-dossiers.jsonl", "ag.rlvr"),
    ("E", "/metal-status.json", "ag.metal"),
    ("E", "/forge-status.json", "ag.forge"),
    ("E", "/engine.json", "ag.engine"),
    ("E", "/phase2-controllers.json", "ag.phase2"),
    ("E", "/grad-frontier.json", "ag.grad_frontier"),
    ("E", "/citation-lock.json", "ag.citations"),
    ("E", "/lab-sweep.json", "ag.lab_sweep"),
    ("E", "/changes.json", "ag.changes"),
    ("E", "/feed.xml", "ag.feed_xml"),
    ("E", "/CITATION.cff", "ag.citation_cff"),
    ("E", "/formalization.yaml", "ag.formalization_yaml"),
    ("E", "/?format=md", "ag.md"),
    ("E", "/?format=json", "ag.json"),
    ("E", "/?log=status", "ag.status"),
    ("E", "/?log=telemetry-summary", "ag.tel_summary"),
    ("E", "/robots.txt", "ag.robots"),
    ("E", "/sitemap.xml", "ag.sitemap"),
    ("E", "/history.json", "ag.history_json"),
    ("E", "/chronicle.json", "ag.chronicle_json"),
];

const FTR_REPO_RULES: &[u8] = pack_rules![
    ("C", "physproof-live", "ftr.live"),
    ("C", "physproof-system", "ftr.system"),
    ("C", "physproof-soc", "ftr.soc"),
    ("C", "lean-os", "ftr.leanos"),
    ("C", "/PhysProof", "ftr.physproof"),
];

fn resolve_href(raw: &[u8], in_footer: bool) -> u32 {
    if contains(raw, b"format=ndjson") {
        let k: &[u8] = if contains(raw, b"log=sessions") {
            b"dl.sessions"
        } else if contains(raw, b"log=telemetry") {
            b"dl.telemetry"
        } else {
            b"dl.live"
        };
        return find_exact(KIND_ACTION, k);
    }
    let hit = lookup_rules(raw, KIND_ACTION, HREF_RULES);
    if hit != 0 || !in_footer {
        return hit;
    }
    lookup_rules(raw, KIND_ACTION, FTR_REPO_RULES)
}

const ACT_BTN_RULES: &[u8] = pack_rules![
    ("C", "ALL 592", "act.verify_592"),
    ("C", "VERIFY 592", "act.verify_592"),
    ("C", "VERIFY", "verify.cpu"),
    ("P", "\u{2713}", "verify.cpu"),
    ("C", "3-ZONE DOSSIER", "act.dossier3z"),
    ("C", "MODULE DOSSIER", "act.mod_dossier"),
    ("C", "FILTER IN #INDEX", "act.filter_index"),
    ("C", "VECTORS", "act.eb_vectors"),
    ("E", "DRAWER", "act.open_drawer"),
    ("E", "CLEAR", "act.clear_sel"),
    ("C", "LIVE FEED", "act.live"),
    ("C", "INDEX", "act.index"),
    ("C", "RISC-V", "act.riscv"),
    ("C", "RISCV", "act.riscv"),
    ("C", "RESET ZOOM", "act.resetzoom"),
];

const PILL_RULES: &[u8] = pack_rules![
    ("E", "4-PHASE FSM", "pill.fsm"),
    ("C", "ULX3S-85F", "pill.ecp5"),
    ("C", "LEAN4EXPORT", "pill.export"),
    ("E", "LEAN 4 KERNEL", "pill.leankernel"),
    ("C", "23 TOOLS", "pill.mcp_tools"),
    ("E", "DELTA OVERLAY", "pill.delta_overlay"),
    ("C", "RATCHET", "pill.ratchet"),
    ("C", "FRONTIER", "pill.frontier"),
    ("E", "LOCKSTEP F64", "pill.lockstep"),
    ("P", "PP-0030..", "pill.ctrl_pp"),
    ("C", "PLANE 2 SPOT", "pill.ctrl_spot"),
    ("C", "NEG CTRL", "pill.ctrl_neg"),
    ("C", "FULL 592", "pill.ctrl_592"),
    ("C", "POSITIVE", "pill.ctrl_pos"),
    ("P", "BRIDGE ", "pill.thread_bridge"),
    ("C", " \u{00B7} CRITICAL", "journal.audit"),
    ("C", " \u{00B7} HIGH", "journal.audit"),
    ("C", " \u{00B7} MEDIUM", "journal.audit"),
    ("C", "ESCAPE HATCHES", "pill.audit_pass"),
    ("E", "LATEST VERIFIED HEAD", "pill.latest_head"),
    ("C", "5B", "kcard.ctrl"),
    ("C", "5A", "kcard.ctrl"),
    ("C", "PHYSPROOF-SOC", "kcard.soc"),
    ("C", "PHYSPROOFSOC", "kcard.soc"),
    ("C", "PHYSPROOFOS", "kcard.os"),
    ("C", "RTL", "kcard.soc"),
    ("C", "PHYSPROOF OS", "kcard.os"),
    ("C", "PHYSPROOF ISA", "kcard.isa"),
    ("C", "PHYSPROOF SYSTEM", "kcard.sys"),
    ("C", "THE \u{03C0} LAB", "kcard.pi"),
    ("C", "WAVE 2", "kcard.wave2"),
    ("C", "WAVE 3", "kcard.wave3"),
    ("P", "PHYSPROOF", "kcard.phys"),
];

fn resolve_action(norm: &[u8], raw: &[u8], flags: u32) -> u32 {
    match flags {
        0 => find_exact(KIND_ACTION, raw),
        3 | 5 => resolve_href(raw, flags == 5),
        4 => find_exact(KIND_ACTION, norm),
        1 => {
            if contains(norm, b"GRAPH") {
                if contains(norm, b"ISOLATE") {
                    return find_exact(KIND_ACTION, b"act.isolate_graph");
                }
                if contains(norm, b"DELTA") {
                    return find_exact(KIND_ACTION, b"act.delta_graph");
                }
                return find_exact(KIND_KEY, b"row.act.graph");
            }
            if contains(norm, b"SILICON") || contains(norm, b"#SOC") {
                return find_exact(KIND_KEY, b"row.badge.silicon");
            }
            if contains(norm, b"SOURCE") {
                return find_exact(KIND_KEY, b"row.act.github");
            }
            lookup_rules(norm, KIND_ACTION, ACT_BTN_RULES)
        }
        2 => {
            if is_pp_tag(norm) {
                return find_exact(KIND_KEY, b"row.badge.pp");
            }
            if contains(norm, b"B3+E3") || contains(norm, b"DUAL B3") {
                return find_exact(KIND_GRAPH_LEGEND, b"DUAL B3+E3");
            }
            if contains(norm, b"B3 SILICON") {
                return find_exact(KIND_GRAPH_LEGEND, b"B3 SILICON");
            }
            if contains(norm, b"NEEDS") && contains(norm, b"RTL") {
                return 0;
            }
            lookup_rules(norm, KIND_ACTION, PILL_RULES)
        }
        _ => 0,
    }
}

const ID_ALIASES: &[u8] = pack_rules![
    ("\x17", "journal-eb-matrix", "4 \u{00D7} 5 E \u{00D7} B VERIFICATION FRONTIER"),
    ("\x17", "journal-history", "LONGITUDINAL EPISTEMIC HEALTH"),
    ("\x17", "journal-threads", "VERTICAL FULL-STACK PROOF THREADS"),
    ("\x01", "live-rate-main", "live-rate"),
    ("\x01", "live-rate-lean-os", "live-rate"),
    ("\x01", "live-rate-soc", "live-rate"),
    ("\x01", "live-rate-lab", "live-rate"),
    ("\x01", "live-rate-telemetry", "live-rate"),
    ("\x01", "ctrl-h-val", "ctrl-h-slider"),
    ("\x01", "index-cell-clear", "index-cell-pill"),
    ("\x01", "shortcuts-close", "shortcuts-btn"),
];

const TH_ALIASES: &[u8] = pack_rules![
    ("E", "INTEGRATOR", "TRAJECTORY"),
    ("E", "(Q, P)", "(X/Q, V/P)"),
    ("E", "V(X,V)", "V(T)"),
    ("E", "V(T) / \u{0394}H", "V(T)"),
    ("E", "U(X,V)", "U(T)"),
    ("E", "U(T) / MAX|\u{0394}H|", "U(T)"),
    ("E", "STATUS / \u{0394}H\u{0303}", "BASIN / TRAP"),
    ("E", "COMPILED LEAN MODULE", "LEAN MODULE"),
    ("P", "GUM MEASURED", "GUM MEASURED"),
];

// ---------------------------------------------------------------------------
// Exported Bare-Metal Wasm C-ABI
// ---------------------------------------------------------------------------

#[unsafe(no_mangle)]
pub extern "C" fn in_ptr() -> u32 {
    core::ptr::addr_of!(IN_BUF) as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn in_cap() -> u32 {
    IN_CAP as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn res_title_ptr() -> u32 {
    unsafe { RES_TITLE_PTR }
}

#[unsafe(no_mangle)]
pub extern "C" fn res_title_len() -> u32 {
    unsafe { RES_TITLE_LEN }
}

#[unsafe(no_mangle)]
pub extern "C" fn res_tag_ptr() -> u32 {
    unsafe { RES_TAG_PTR }
}

#[unsafe(no_mangle)]
pub extern "C" fn res_tag_len() -> u32 {
    unsafe { RES_TAG_LEN }
}

#[unsafe(no_mangle)]
pub extern "C" fn res_body_ptr() -> u32 {
    unsafe { RES_BODY_PTR }
}

#[unsafe(no_mangle)]
pub extern "C" fn res_body_len() -> u32 {
    unsafe { RES_BODY_LEN }
}

#[unsafe(no_mangle)]
pub extern "C" fn res_tone() -> u32 {
    unsafe { RES_TONE }
}

#[unsafe(no_mangle)]
pub extern "C" fn entry_count() -> u32 {
    ENTRY_COUNT
}

#[unsafe(no_mangle)]
pub extern "C" fn select_entry(idx: u32) -> u32 {
    let mut cur = 0u32;
    let mut pos = 0usize;
    let len = POOL.len();
    while pos + 2 < len {
        if cur == idx {
            return set_pool_record(pos);
        }
        pos = find_byte_simd(POOL, pos + 2, 0x00) + 1;
        cur += 1;
    }
    0
}

#[unsafe(no_mangle)]
pub extern "C" fn resolve(kind: u32, len: u32, flags: u32) -> u32 {
    let n = if (len as usize) > IN_CAP { IN_CAP } else { len as usize };
    let k = kind as u8;

    unsafe {
        let raw = core::slice::from_raw_parts(core::ptr::addr_of!(IN_BUF).cast::<u8>(), n);
        if k == KIND_ID {
            let h = find_exact(KIND_ID, raw);
            return if h != 0 { h } else { lookup_aliases(raw, ID_ALIASES) };
        }
        if k == KIND_KEY || k == KIND_ATTR {
            return find_exact(k, raw);
        }
        if k == KIND_RV_PMP {
            return resolve_rv_pmp(raw, flags);
        }

        let norm_len = normalize_into_buf(n, true);
        let norm = core::slice::from_raw_parts(core::ptr::addr_of!(NORM_BUF).cast::<u8>(), norm_len);

        match k {
            KIND_RV_GPR => resolve_rv_gpr(norm, flags),
            KIND_EB_CELL => resolve_eb_cell(norm, flags),
            KIND_BADGE => resolve_badge(norm, flags),
            KIND_ACTION => resolve_action(norm, raw, flags),
            KIND_TH => {
                if flags == 1 && bytes_eq(norm, b"CLASS") {
                    return find_exact(KIND_TH, b"CTRL_CLASS");
                }
                let h = find_exact(KIND_TH, norm);
                if h != 0 { h } else { lookup_rules(norm, KIND_TH, TH_ALIASES) }
            }
            KIND_SEC_HDR => find_prefix(KIND_SEC_HDR, norm),
            KIND_BUILD_SPEC => {
                if starts_with(norm, b"BUILD TARGETS") || starts_with(norm, b"REQUESTED BUILD TARGETS") {
                    return find_exact(KIND_BUILD_SPEC, b"BUILD TARGETS");
                }
                find_exact(KIND_BUILD_SPEC, norm)
            }
            KIND_BUILD_PILL => find_prefix(k, norm),
            _ => find_exact(k, norm),
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn is_live_footnote(len: u32) -> u32 {
    let n = if (len as usize) > IN_CAP { IN_CAP } else { len as usize };
    if n < 4 {
        return 0;
    }
    let s = unsafe { core::slice::from_raw_parts(core::ptr::addr_of!(IN_BUF).cast::<u8>(), n) };
    if bytes_eq(s, b"HEAD commit")
        || bytes_eq(s, "HEAD commit \u{2014} open latest Milestone Card in #journal".as_bytes())
        || bytes_eq(s, b"Live trace touches and Colab Lean 4 profiler timings")
        || bytes_eq(s, b"Timestamps synced to browser local timezone (exact UTC ISO on hover)")
    {
        return 0;
    }
    1
}

#[unsafe(no_mangle)]
pub extern "C" fn layout_box_at(
    rx: i32,
    ry: i32,
    rw: i32,
    rh: i32,
    tip_w: i32,
    tip_h: i32,
    vw: i32,
    vh: i32,
    ptr_x: i32,
) -> u64 {
    let pad = 10;
    let gap = 8;
    let tw = if tip_w > 0 { tip_w } else { 340 };
    let th = if tip_h > 0 { tip_h } else { 96 };
    let w = if vw > 0 { vw } else { 1280 };
    let h = if vh > 0 { vh } else { 720 };

    let bottom = ry + rh;
    let mut y = bottom + gap;
    if y + th > h - pad {
        let above = ry - th - gap;
        if above >= pad {
            y = above;
        } else {
            let mid = ry + (rh - th) / 2;
            let max_y = if h - th - pad > pad { h - th - pad } else { pad };
            y = if mid < pad { pad } else if mid > max_y { max_y } else { mid };
        }
    }

    let anchor_x = if rw > 280 && ptr_x >= 0 {
        let lo = rx + 24;
        let hi = rx + rw - 24;
        if ptr_x < lo {
            lo
        } else if ptr_x > hi {
            hi
        } else {
            ptr_x
        }
    } else {
        let half_w = rw / 2;
        rx + if half_w < 140 { half_w } else { 140 }
    };

    let mut x = anchor_x - (tw * 35) / 100;
    let max_x = if w - tw - pad > pad { w - tw - pad } else { pad };
    if x > max_x { x = max_x; }
    if x < pad { x = pad; }

    (((x as u32) as u64) << 32) | ((y as u32) as u64)
}

