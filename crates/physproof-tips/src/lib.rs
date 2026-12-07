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
const DYN_BODY_CAP: usize = 576;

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
    #[inline(always)]
    fn new(buf: &'a mut [u8]) -> Self {
        Self { buf, len: 0 }
    }

    #[inline(always)]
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

    #[inline(always)]
    fn push_str(&mut self, s: &str) {
        self.push_bytes(s.as_bytes());
    }
}

#[inline(always)]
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

/// Unpack a record starting at `pos` inside `POOL` into the result pointers.
#[inline(always)]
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

fn scan_pool(kind: u8, query: &[u8], prefix_mode: bool) -> u32 {
    let len = POOL.len();
    let mut pos = 0;
    while pos + 2 < len {
        if POOL[pos] == kind {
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
        } else {
            pos = find_byte_simd(POOL, pos + 2, 0x00) + 1;
        }
    }
    0
}

#[inline(always)]
fn find_exact(kind: u8, key: &[u8]) -> u32 {
    scan_pool(kind, key, false)
}

#[inline(always)]
fn find_prefix(kind: u8, text: &[u8]) -> u32 {
    scan_pool(kind, text, true)
}

#[inline(always)]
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

#[inline(always)]
fn starts_with(hay: &[u8], pre: &[u8]) -> bool {
    if hay.len() < pre.len() {
        return false;
    }
    bytes_eq(&hay[..pre.len()], pre)
}

#[inline(always)]
fn contains(hay: &[u8], needle: &[u8]) -> bool {
    if needle.is_empty() {
        return true;
    }
    if hay.len() < needle.len() {
        return false;
    }
    let end = hay.len() - needle.len();
    let mut i = 0;
    while i <= end {
        if bytes_eq(&hay[i..i + needle.len()], needle) {
            return true;
        }
        i += 1;
    }
    false
}

/// Strip UTF-8 sort arrows (▲▼▴▾), collapse ASCII whitespace, trim ends, and optionally ASCII-uppercase.
unsafe fn normalize_into_buf(raw_len: usize, uppercase: bool) -> usize {
    let n = if raw_len > IN_CAP { IN_CAP } else { raw_len };
    let mut i = 0;
    let mut out = 0;
    let mut pending_space = false;

    unsafe {
        while i < n {
            // Skip 3-byte UTF-8 sort/disclosure triangles: ▲(B2) ▴(B4) ▼(BC) ▾(BE)
            if i + 2 < n && IN_BUF[i] == 0xE2 && IN_BUF[i + 1] == 0x96 {
                let b2 = IN_BUF[i + 2];
                if b2 == 0xB2 || b2 == 0xB4 || b2 == 0xBC || b2 == 0xBE {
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
    // Expects normalized uppercase like "X17/A7" or "X0/ZERO"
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
    let (abi_name, abi_desc) = RV_ABI[idx];
    let tone = if (flags & 1) != 0 { TONE_LIVE } else { TONE_NEUTRAL };
    unsafe {
        let title_ptr = core::ptr::addr_of_mut!(DYN_TITLE).cast::<u8>();
        let body_ptr = core::ptr::addr_of_mut!(DYN_BODY).cast::<u8>();
        let mut tw = FixedBuf::new(core::slice::from_raw_parts_mut(title_ptr, DYN_TITLE_CAP));
        tw.push_str("RISC-V Register ");
        tw.push_str(abi_name);
        let title_len = tw.len;

        let mut bw = FixedBuf::new(core::slice::from_raw_parts_mut(body_ptr, DYN_BODY_CAP));
        bw.push_str(abi_desc);
        bw.push_str(" Cyan highlight indicates this register\u{2019}s 64-bit value changed on the most recently executed instruction.");
        let body_len = bw.len;

        let tag = "RV64GC GPR";
        set_result_ptrs(
            title_ptr,
            title_len,
            tag.as_ptr(),
            tag.len(),
            body_ptr,
            body_len,
            tone,
        );
    }
    1
}

fn resolve_rv_pmp(raw: &[u8], flags: u32) -> u32 {
    // Input: "pmp0\x1f<role>" where flags: bit0=locked, bit1=mOnly, bit2=isOff
    let mut sep = raw.len();
    let mut i = 0;
    while i < raw.len() {
        if raw[i] == 0x1F {
            sep = i;
            break;
        }
        i += 1;
    }
    let id = &raw[..sep];
    let role = if sep + 1 < raw.len() { &raw[sep + 1..] } else { &[] };
    let locked = (flags & 1) != 0;
    let m_only = (flags & 2) != 0;
    let is_off = (flags & 4) != 0;

    let tag = if locked {
        "PMP LOCKED (L=1)"
    } else if is_off {
        "PMP INACTIVE"
    } else {
        "PMP REGION"
    };
    let tone = if locked {
        TONE_PURE
    } else if is_off {
        TONE_NEUTRAL
    } else {
        TONE_LIVE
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
        let title_len = tw.len;

        let mut bw = FixedBuf::new(core::slice::from_raw_parts_mut(body_ptr, DYN_BODY_CAP));
        if is_off {
            bw.push_str("This Physical Memory Protection slot is currently disabled (OFF) and does not restrict address matching. Lower-numbered active PMP entries take priority in RISC-V hardware.");
        } else {
            bw.push_str("Enforces hardware-level read/write/execute permissions on this physical memory window before any instruction or load completes. ");
            if locked {
                bw.push_str("Its hardware L=1 lock bit makes this rule immutable\u{2014}even to M-mode firmware\u{2014}until full chip reset.");
            } else {
                bw.push_str("Configured by M-mode firmware before dropping to untrusted U-mode.");
            }
            if m_only {
                bw.push_str(" M-ONLY denies every U-mode access to protect secrets.");
            }
        }
        let body_len = bw.len;

        set_result_ptrs(
            title_ptr,
            title_len,
            tag.as_ptr(),
            tag.len(),
            body_ptr,
            body_len,
            tone,
        );
    }
    1
}

fn resolve_badge(norm: &[u8]) -> u32 {
    if find_exact(KIND_BADGE, norm) != 0 {
        return 1;
    }
    if is_pp_tag(norm) {
        return find_exact(KIND_KEY, b"row.badge.pp");
    }
    let key: Option<&[u8]> = if contains(norm, b"SORRY") && contains(norm, b"AX") {
        Some(b"AXIOM_AUDIT")
    } else if contains(norm, b"TRANSITIVE KERNEL PURE") {
        Some(b"TRANS_PURE")
    } else if starts_with(norm, b"ROOT SORRY") {
        Some(b"ROOT_SORRY")
    } else if starts_with(norm, b"ROOT AXIOM") {
        Some(b"ROOT_AXIOM")
    } else if starts_with(norm, b"TRANSITIVELY TAINTED") {
        Some(b"TRANS_TAINT")
    } else if starts_with(norm, b"ASSERT_PURE_KERNEL") {
        Some(b"GUARDED")
    } else if contains(norm, b"NATIVE_DECIDE") {
        Some(b"NATIVE_DECIDE")
    } else if starts_with(norm, "SCOPE \u{00B7}".as_bytes()) {
        Some(b"SCOPE_GRADE")
    } else if contains(norm, b"NANODA_LIB WASM VERIFIABLE") {
        Some(b"WASM_VERIFIABLE")
    } else if starts_with(norm, "SILICON \u{00B7}".as_bytes()) {
        Some(b"SILICON_LINK")
    } else {
        None
    };
    if let Some(k) = key {
        return find_exact(KIND_BADGE, k);
    }
    0
}

fn resolve_action(norm: &[u8], raw: &[u8], flags: u32) -> u32 {
    // flags == 0: direct action key (e.g. "verify.cpu", "live.fold", "ftr.llms")
    // flags == 1: dossier/inspector button label text (normalized uppercase)
    // flags == 2: section pill text (normalized uppercase)
    if flags == 0 {
        return find_exact(KIND_ACTION, raw);
    }
    if flags == 1 {
        if contains(norm, b"VERIFY")
            && (contains(norm, b"WASM")
                || contains(norm, b"KERNEL")
                || contains(norm, b"RTL")
                || contains(norm, b"VAULT")
                || contains(norm, b"THEOREM")
                || contains(norm, b"PROOF"))
        {
            return find_exact(KIND_ACTION, b"verify.cpu");
        }
        if contains(norm, b"GRAPH") {
            return find_exact(KIND_KEY, b"row.act.graph");
        }
        if contains(norm, b"SILICON") {
            return find_exact(KIND_KEY, b"row.badge.silicon");
        }
        if contains(norm, b"SOURCE") {
            return find_exact(KIND_KEY, b"row.act.github");
        }
        let key: Option<&[u8]> = if contains(norm, b"LIVE FEED") {
            Some(b"act.live")
        } else if contains(norm, b"INDEX") {
            Some(b"act.index")
        } else if contains(norm, b"RISC-V") {
            Some(b"act.riscv")
        } else if contains(norm, b"RESET ZOOM") {
            Some(b"act.resetzoom")
        } else {
            None
        };
        if let Some(k) = key {
            return find_exact(KIND_ACTION, k);
        }
        return 0;
    }
    if flags == 2 {
        let key: Option<&[u8]> = if bytes_eq(norm, b"4-PHASE FSM") {
            Some(b"pill.fsm")
        } else if contains(norm, b"ULX3S-85F") {
            Some(b"pill.ecp5")
        } else if contains(norm, b"LEAN4EXPORT") {
            Some(b"pill.export")
        } else if bytes_eq(norm, b"LEAN 4 KERNEL") {
            Some(b"pill.leankernel")
        } else {
            None
        };
        if let Some(k) = key {
            return find_exact(KIND_ACTION, k);
        }
    }
    0
}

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

/// Resolve a tooltip by lookup domain (`kind`), UTF-8 bytes in `IN_BUF[..len]`, and optional `flags`.
/// Returns 1 if matched (populate res_* getters), or 0 on miss.
#[unsafe(no_mangle)]
pub extern "C" fn resolve(kind: u32, len: u32, flags: u32) -> u32 {
    let n = if (len as usize) > IN_CAP { IN_CAP } else { len as usize };
    let k = kind as u8;

    unsafe {
        let raw = core::slice::from_raw_parts(core::ptr::addr_of!(IN_BUF).cast::<u8>(), n);
        if k == KIND_ID || k == KIND_ATTR || k == KIND_KEY {
            return find_exact(k, raw);
        }
        if k == KIND_RV_PMP {
            return resolve_rv_pmp(raw, flags);
        }

        let norm_len = normalize_into_buf(n, true);
        let norm = core::slice::from_raw_parts(core::ptr::addr_of!(NORM_BUF).cast::<u8>(), norm_len);

        match k {
            KIND_RV_GPR => resolve_rv_gpr(norm, flags),
            KIND_BADGE => resolve_badge(norm),
            KIND_ACTION => resolve_action(norm, raw, flags),
            KIND_BUILD_SPEC => {
                if starts_with(norm, b"BUILD TARGETS") {
                    return find_exact(KIND_BUILD_SPEC, b"BUILD TARGETS");
                }
                find_exact(KIND_BUILD_SPEC, norm)
            }
            KIND_BUILD_PILL | KIND_SEC_HDR => find_prefix(k, norm),
            _ => find_exact(k, norm),
        }
    }
}

/// Return 1 if `IN_BUF[..len]` is a genuine live runtime footnote (not an unhydrated static placeholder).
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

/// Pure integer viewport placement, bottom-to-top flip, and edge clamping.
/// Returns packed `((x as u32 as u64) << 32) | (y as u32 as u64)`.
#[unsafe(no_mangle)]
pub extern "C" fn layout_box(
    rx: i32,
    ry: i32,
    rw: i32,
    rh: i32,
    tip_w: i32,
    tip_h: i32,
    vw: i32,
    vh: i32,
) -> u64 {
    let pad = 10;
    let gap = 8;
    let tw = if tip_w > 0 { tip_w } else { 340 };
    let th = if tip_h > 0 { tip_h } else { 96 };
    let w = if vw > 0 { vw } else { 1280 };
    let h = if vh > 0 { vh } else { 720 };

    // Prefer directly below the target; flip above if bottom overflows
    let bottom = ry + rh;
    let mut y = bottom + gap;
    if y + th > h - pad {
        let above = ry - th - gap;
        if above >= pad {
            y = above;
        } else {
            let mid = ry + (rh - th) / 2;
            let max_y = if h - th - pad > pad { h - th - pad } else { pad };
            y = if mid < pad {
                pad
            } else if mid > max_y {
                max_y
            } else {
                mid
            };
        }
    }

    // Center bias clamped cleanly within viewport margins
    let half_w = rw / 2;
    let anchor_off = if half_w < 140 { half_w } else { 140 };
    let mut x = rx + anchor_off - (tw * 35) / 100;
    let max_x = if w - tw - pad > pad { w - tw - pad } else { pad };
    if x > max_x {
        x = max_x;
    }
    if x < pad {
        x = pad;
    }

    (((x as u32) as u64) << 32) | ((y as u32) as u64)
}
