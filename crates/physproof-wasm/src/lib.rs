#![no_std]
#![no_main]

use core::arch::wasm32::*;
use core::panic::PanicInfo;

// Fixed linear memory layout inside imported 2 MiB (32 pages, non-growing) WebAssembly.Memory.
// Address 0x00000..0x000FF is intentionally reserved so pointers are strictly non-null in LLVM IR.
const QUERY_PTR: usize = 0x00100;       // 768 B UTF-8 lowercased query scratch
const OUT_PTR: usize = 0x00400;         // up to 8192 u32 matched module indices (32 KiB)
const OUT_CAP: usize = 8192;
const BIN_PTR: usize = 0x08400;         // PPL3 packed binary corpus (up to 896 KiB = 0xE0000 B)
const BIN_CAP: usize = 0xE0000;
const LOWER_PTR: usize = 0xE8400;       // SIMD128 lowercased UTF-8 string pool shadow (up to 768 KiB = 0xC0000 B)
const LOWER_CAP: usize = 0xC0000;
const RADIX_A: usize = 0x1A8400;        // 8192 x u64 (64 KiB) LSD radix ping buffer
const RADIX_B: usize = 0x1B8400;        // 8192 x u64 (64 KiB) LSD radix pong buffer
const RADIX_CNT: usize = 0x1C8400;      // 256 x u32 (1 KiB) counting histogram
const HUD_VIZ_PTR: usize = 0x1C9000;    // 128 x u32 (512 B) flat #index HUD micro-viz stats
const EB_COUNTS_PTR: usize = 0x1C9800;  // 32 x u32 (128 B) 4x5 E x B matrix + row/col sums
const SCRATCH_A_PTR: usize = 0x1CA000;  // 16 KiB input scratch A (emp u8 / curve f32)
const SCRATCH_B_PTR: usize = 0x1CE000;  // 16 KiB input scratch B (br u8)
const SCRATCH_OUT_PTR: usize = 0x1D2000;// 16 KiB output scratch (bezier f32[6] / curve xy f32[2*N])

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    unreachable()
}

#[inline(always)]
unsafe fn rd_u32(addr: usize) -> u32 {
    unsafe { *(addr as *const u32) }
}

#[inline(always)]
unsafe fn rd_u16(addr: usize) -> u16 {
    unsafe { *(addr as *const u16) }
}

#[inline(always)]
unsafe fn rd_u8(addr: usize) -> u8 {
    unsafe { *(addr as *const u8) }
}

/// Vectorized SIMD128 ASCII A-Z -> a-z lowercase fold from BIN_PTR strings pool into LOWER_PTR.
/// Runs once on load (~0.18 ms for 224 KiB), avoiding duplicate text bytes over the network.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn init() -> u32 {
    unsafe {
        let mod_count = rd_u32(BIN_PTR + 8);
        let str_off = rd_u32(BIN_PTR + 48) as usize;
        let str_len = (rd_u32(BIN_PTR + 52) as usize).min(LOWER_CAP);

        let src = (BIN_PTR + str_off) as *const u8;
        let dst = LOWER_PTR as *mut u8;

        let v_a = i8x16_splat(b'A' as i8);
        let v_25 = i8x16_splat(25);
        let v_32 = i8x16_splat(32);

        let mut i = 0usize;
        while i + 16 <= str_len {
            let v = v128_load(src.add(i) as *const v128);
            let d = i8x16_sub(v, v_a);
            let is_upper = u8x16_le(d, v_25);
            let folded = v128_or(v, v128_and(is_upper, v_32));
            v128_store(dst.add(i) as *mut v128, folded);
            i += 16;
        }
        while i < str_len {
            let c = *src.add(i);
            *dst.add(i) = if c >= b'A' && c <= b'Z' { c | 32 } else { c };
            i += 1;
        }
        mod_count
    }
}

/// Two-anchor SIMD128 substring scan with `v128_any_true` fast-path guard
/// (avoids ARM64 NEON multi-instruction bitmask penalty on non-matching blocks).
#[inline(never)]
unsafe fn simd_contains(hay: *const u8, hlen: usize, q: *const u8, qlen: usize) -> bool {
    unsafe {
        if qlen == 0 {
            return true;
        }
        if qlen > hlen {
            return false;
        }
        let limit = hlen - qlen + 1;
        let last_off = qlen - 1;
        let vfirst = i8x16_splat(*q as i8);
        let vlast = i8x16_splat(*q.add(last_off) as i8);

        let mut pos = 0usize;
        while pos < limit {
            let c0 = v128_load(hay.add(pos) as *const v128);
            let c1 = v128_load(hay.add(pos + last_off) as *const v128);
            let eq = v128_and(i8x16_eq(c0, vfirst), i8x16_eq(c1, vlast));
            if v128_any_true(eq) {
                let rem = limit - pos;
                let mut mask = i8x16_bitmask(eq) as u32;
                if rem < 16 {
                    mask &= (1u32 << rem) - 1;
                }
                while mask != 0 {
                    let cand = pos + (mask.trailing_zeros() as usize);
                    let mut k = 1usize;
                    while k < last_off && *hay.add(cand + k) == *q.add(k) {
                        k += 1;
                    }
                    if k >= last_off {
                        return true;
                    }
                    mask &= mask - 1;
                }
            }
            pos += 16;
        }
        false
    }
}

/// Exact zero-alloc OSA (Damerau-Levenshtein) distance <= max_d (max_d <= 2).
#[inline(never)]
unsafe fn osa_le(a: *const u8, al: usize, b: *const u8, bl: usize, max_d: usize) -> bool {
    unsafe {
        if al.abs_diff(bl) > max_d {
            return false;
        }
        let mut i = 0usize;
        let m = al.min(bl);
        while i < m && *a.add(i) == *b.add(i) {
            i += 1;
        }
        if i == m {
            return true;
        }
        if max_d == 0 {
            return false;
        }
        let (ra, rb, d1) = (al - i, bl - i, max_d - 1);
        let (ap, bp) = (a.add(i), b.add(i));
        osa_le(ap.add(1), ra - 1, bp.add(1), rb - 1, d1)
            || osa_le(ap.add(1), ra - 1, bp, rb, d1)
            || osa_le(ap, ra, bp.add(1), rb - 1, d1)
            || (ra > 1 && rb > 1 && *ap == *bp.add(1) && *ap.add(1) == *bp && osa_le(ap.add(2), ra - 2, bp.add(2), rb - 2, d1))
    }
}

#[inline(never)]
unsafe fn fuzzy_word_hit(hay: *const u8, hlen: usize, sp: *const u8, slen: usize) -> bool {
    unsafe {
        if slen < 4 {
            return false;
        }
        let max_d = if slen >= 7 { 2usize } else { 1usize };
        let mut wi = 0usize;
        while wi < hlen {
            let ws = wi;
            while wi < hlen {
                let c = *hay.add(wi);
                if c.wrapping_sub(b'a') > 25 && c.wrapping_sub(b'0') > 9 { break; }
                wi += 1;
            }
            let wl = wi - ws;
            if wl >= 3 {
                let wp = hay.add(ws);
                let (cl, d) = if wl > slen + max_d && slen >= 5 { (slen, 1) } else { (wl, max_d) };
                if osa_le(sp, slen, wp, cl, d) {
                    return true;
                }
            }
            wi += 1;
        }
        false
    }
}

/// Multi-term whitespace-separated AND search across QUERY_PTR[0..qlen].
/// Supports `|`-separated OR alternatives within any token and optional typo-tolerant fuzzy mode.
#[inline(never)]
unsafe fn matches_all_terms(hay: *const u8, hlen: usize, q: *const u8, qlen: usize, fuzzy: bool) -> bool {
    unsafe {
        let mut p = 0usize;
        while p < qlen {
            while p < qlen && *q.add(p) <= b' ' { p += 1; }
            if p >= qlen { break; }
            let start = p;
            while p < qlen && *q.add(p) > b' ' { p += 1; }
            let mut ok = false;
            let mut a = start;
            while a < p {
                let mut b = a;
                while b < p && *q.add(b) != b'|' { b += 1; }
                let slen = b - a;
                if slen > 0 {
                    let sp = q.add(a);
                    if simd_contains(hay, hlen, sp, slen) || (fuzzy && fuzzy_word_hit(hay, hlen, sp, slen)) {
                        ok = true;
                        break;
                    }
                }
                a = if b < p { b + 1 } else { p };
            }
            if !ok { return false; }
        }
        true
    }
}

#[inline(always)]
unsafe fn sort_key(rec_base: usize, idx: u32, sort_mode: u32, is_v3: bool) -> u32 {
    unsafe {
        let stride = if is_v3 { 32 } else { 24 };
        let r = rec_base + (idx as usize) * stride;
        if !is_v3 {
            return match sort_mode {
                1 => rd_u32(r + 8),
                2 => rd_u16(r + 12) as u32,
                3 => rd_u8(r + 19) as u32,
                4 => 255u32.saturating_sub(rd_u8(r + 21) as u32),
                5 => ((rd_u8(r + 16) as u32) << 16) | ((rd_u8(r + 17) as u32) << 8),
                _ => 0,
            };
        }
        match sort_mode {
            1 => rd_u32(r + 8),                                      // LOC desc
            2 => rd_u16(r + 12) as u32,                              // Decls desc
            3 => rd_u8(r + 27) as u32,                               // Imports In (rev-deps) desc
            4 => 255u32.saturating_sub(rd_u8(r + 28) as u32),        // Newest (lowest age_days)
            5 => {
                // Honesty debt first: root sorrys -> root axioms -> transitive taint (fewest hops first) -> pure
                let s = rd_u8(r + 24) as u32;
                let a = rd_u8(r + 25) as u32;
                let flags = rd_u16(r + 18) as u32;
                let hop = (rd_u8(r + 31) & 0x0f) as u32;
                let taint_score = if (flags & 32) != 0 && s == 0 && a == 0 {
                    16u32.saturating_sub(hop)
                } else {
                    0
                };
                (s << 16) | (a << 8) | taint_score
            }
            6 => {
                // Blast radius desc: root culprits by downstream blast_size, then tainted by closeness
                let blast = rd_u16(r + 20) as u32;
                let flags = rd_u16(r + 18) as u32;
                let hop = (rd_u8(r + 31) & 0x0f) as u32;
                if (flags & (2 | 4)) != 0 {
                    (2u32 << 20) | (blast << 4) | 15
                } else if (flags & 32) != 0 {
                    (1u32 << 20) | 16u32.saturating_sub(hop)
                } else {
                    0
                }
            }
            7 => rd_u8(r + 29) as u32,                               // Proof Depth (L0..L255) desc
            8 => rd_u16(r + 16) as u32,                              // Theorems+Lemmas desc
            9 => {
                // Theorem density ratio (0..1000) desc; tie-break by theorems
                let thms = rd_u16(r + 16) as u32;
                let decls = rd_u16(r + 12) as u32;
                if decls == 0 { 0 } else { ((thms.saturating_mul(1000) / decls) << 12) | (thms & 0xfff) }
            }
            10 => rd_u8(r + 30) as u32,                              // Git Churn (commits) desc
            11 => {
                // PP-XXXX Pillars first, then theorems desc
                let flags = rd_u16(r + 18) as u32;
                let is_pillar = if (flags & 256) != 0 { 1u32 } else { 0u32 };
                let thms = rd_u16(r + 16) as u32;
                (is_pillar << 20) | thms
            }
            _ => 0,
        }
    }
}

/// Strict O(n) stable LSD Radix Sort on OUT_PTR[0..n] by precomputed sort_key
/// (`sort_dir`: 0=desc, 1=asc; preserves ascending `idx` tie-breaking automatically).
/// Skips zero-entropy bytes so 1-byte keys (depth/age/churn) finish in a single counting pass (~4-12 us).
#[inline(never)]
unsafe fn sort_hits(rec_base: usize, out: *mut u32, n: usize, sort_mode: u32, sort_dir: u32, is_v3: bool) {
    unsafe {
        if sort_mode == 0 {
            if sort_dir == 1 {
                // Reverse path order (Z-A) in O(n)
                let mut l = 0usize;
                let mut r = n.saturating_sub(1);
                while l < r {
                    let tmp = *out.add(l);
                    *out.add(l) = *out.add(r);
                    *out.add(r) = tmp;
                    l += 1;
                    r -= 1;
                }
            }
            return;
        }
        let asc = sort_dir == 1;
        let cap = n.min(OUT_CAP);
        let mut src = RADIX_A as *mut u64;
        let mut dst = RADIX_B as *mut u64;
        let cnt = RADIX_CNT as *mut u32;

        // Precompute sort_key ONCE per hit (eliminates O(n^1.3) key recomputation & divisions)
        let first_idx = *out.add(0);
        let first_raw = sort_key(rec_base, first_idx, sort_mode, is_v3);
        let first_ord = if asc { first_raw } else { !first_raw };
        *src.add(0) = ((first_ord as u64) << 16) | ((first_idx as u64) & 0xFFFF);

        let mut or_diff = 0u32;
        let mut i = 1usize;
        while i < cap {
            let idx = *out.add(i);
            let raw = sort_key(rec_base, idx, sort_mode, is_v3);
            let k_ord = if asc { raw } else { !raw };
            or_diff |= k_ord ^ first_ord;
            *src.add(i) = ((k_ord as u64) << 16) | ((idx as u64) & 0xFFFF);
            i += 1;
        }

        // All keys equal -> input is already sorted by ascending idx!
        if or_diff == 0 {
            return;
        }

        // Stable 8-bit LSD radix passes only over bytes that actually vary
        let mut byte_idx = 0u32;
        while byte_idx < 4 {
            if ((or_diff >> (byte_idx * 8)) & 0xFF) != 0 {
                core::ptr::write_bytes(cnt, 0, 256);
                let shift = 16 + byte_idx * 8;
                let mut j = 0usize;
                while j < cap {
                    let b = ((*src.add(j) >> shift) & 0xFF) as usize;
                    *cnt.add(b) += 1;
                    j += 1;
                }
                let mut sum = 0u32;
                let mut b = 0usize;
                while b < 256 {
                    let c = *cnt.add(b);
                    *cnt.add(b) = sum;
                    sum += c;
                    b += 1;
                }
                j = 0;
                while j < cap {
                    let v = *src.add(j);
                    let bucket = ((v >> shift) & 0xFF) as usize;
                    let pos = *cnt.add(bucket) as usize;
                    *cnt.add(bucket) = (pos + 1) as u32;
                    *dst.add(pos) = v;
                    j += 1;
                }
                let tmp = src;
                src = dst;
                dst = tmp;
            }
            byte_idx += 1;
        }

        let mut k = 0usize;
        while k < cap {
            *out.add(k) = (*src.add(k) & 0xFFFF) as u32;
            k += 1;
        }
    }
}

/// Full PPL3 SIMD128 filter + sort with composable AND/NOT bitmasks, depth bounds, scope-grade filter, and asc/desc.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn search_v3(
    qlen: u32,
    area_filter: i32,
    req_flags: u32,
    forbid_flags: u32,
    min_depth: u32,
    max_depth: u32,
    scope_filter: i32,
    sort_mode: u32,
    sort_dir: u32,
) -> u32 {
    unsafe {
        let ver = rd_u32(BIN_PTR + 4);
        let is_v3 = ver >= 3;
        let stride = if is_v3 { 32usize } else { 24usize };
        let mod_count = rd_u32(BIN_PTR + 8);
        let rec_base = BIN_PTR + rd_u32(BIN_PTR + 44) as usize;
        let q = QUERY_PTR as *const u8;
        let out = OUT_PTR as *mut u32;
        let low = LOWER_PTR as *const u8;
        let qlen_u = qlen as usize;

        let mut match_tier = 0u32;
        let mut pass = 0u32;
        let mut hits = 0u32;
        loop {
            let mut i = 0u32;
            while i < mod_count {
                let r = rec_base + (i as usize) * stride;
                if area_filter >= 0 && (rd_u16(r + 14) as i32) != area_filter {
                    i += 1;
                    continue;
                }
                let flags = if is_v3 {
                    rd_u16(r + 18) as u32
                } else {
                    rd_u8(r + 20) as u32
                };
                if req_flags != 0 && (flags & req_flags) != req_flags {
                    i += 1;
                    continue;
                }
                if forbid_flags != 0 && (flags & forbid_flags) != 0 {
                    i += 1;
                    continue;
                }
                if is_v3 {
                    let d = rd_u8(r + 29) as u32;
                    if d < min_depth || d > max_depth {
                        i += 1;
                        continue;
                    }
                    if scope_filter >= 0 {
                        let scope_nib = ((rd_u8(r + 31) >> 4) & 0x0f) as i32;
                        if scope_nib != scope_filter + 1 {
                            i += 1;
                            continue;
                        }
                    }
                }
                if qlen_u > 0 {
                    let off = rd_u32(r) as usize;
                    let len = rd_u16(r + 22) as usize;
                    if off.saturating_add(len) > LOWER_CAP
                        || !matches_all_terms(low.add(off), len, q, qlen_u, pass != 0)
                    {
                        i += 1;
                        continue;
                    }
                }
                if (hits as usize) < OUT_CAP {
                    *out.add(hits as usize) = i;
                    hits += 1;
                }
                i += 1;
            }
            if hits > 0 || pass > 0 || qlen_u < 4 {
                break;
            }
            pass = 1;
            match_tier = 2;
        }
        *(HUD_VIZ_PTR as *mut u32).add(126) = if hits > 0 { match_tier } else { 0 };
        if hits > 1 && (sort_mode != 0 || sort_dir != 0) {
            sort_hits(rec_base, out, hits as usize, sort_mode, sort_dir, is_v3);
        }
        hits
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn out_ptr() -> u32 {
    OUT_PTR as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn out_cap() -> u32 {
    OUT_CAP as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn bin_ptr() -> u32 {
    BIN_PTR as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn bin_cap() -> u32 {
    BIN_CAP as u32
}

/// Legacy v2 entrypoint (forwards to search_v3 for full backward compatibility).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn search(
    qlen: u32,
    area_filter: i32,
    flag_mask: u32,
    sort_mode: u32,
) -> u32 {
    unsafe { search_v3(qlen, area_filter, flag_mask, 0, 0, 255, -1, sort_mode, 0) }
}

// ============================================================================
// Bare-Metal #index HUD Micro-Viz, 4x5 E x B Matrix, Bezier Arcs & Curve Norm
// ============================================================================

#[inline(always)]
fn simd_sqrt_f32(x: f32) -> f32 {
    f32x4_extract_lane::<0>(f32x4_sqrt(f32x4_splat(x)))
}

/// Compact Q3 integer log2(x) for x >= 1 (returns 8 * log2(x) with 3-bit linear mantissa).
#[inline(never)]
fn log2_q3(x: u32) -> u32 {
    let v = x.max(1);
    let e = 31 - v.leading_zeros();
    let frac = ((v << (31 - e)) >> 28) & 7;
    (e << 3) | frac
}

#[unsafe(no_mangle)]
pub extern "C" fn hud_viz_ptr() -> u32 {
    HUD_VIZ_PTR as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn eb_counts_ptr() -> u32 {
    EB_COUNTS_PTR as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn scratch_ptr() -> u32 {
    SCRATCH_A_PTR as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn scratch_b_ptr() -> u32 {
    SCRATCH_B_PTR as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn scratch_out_ptr() -> u32 {
    SCRATCH_OUT_PTR as u32
}

// Compact packed token tables for zero-alloc query parsing (`is:*`, `-is:*`, `scope:*`, `depth:*`)
// Format: each entry is `<bit_shift_byte><ascii_token>\0` (shift 0..11 -> 1 << shift; shift 12 = live_only)
const FLAG_TOK_BLOB: &[u8] = concat!(
    "\x04pure\0\x04trans-pure\0\x00local\0\x00local-pure\0\x05tainted\0",
    "\x01sorry\0\x02axiom\0\x03vendor\0\x06guarded\0\x06guard\0",
    "\x07nd\0\x07native_decide\0\x08pillar\0\x08tag\0\x09scoped\0\x09scope\0",
    "\x0agap\0\x0aperm\0\x0bunsafe\0\x0clive\0\x0cbuilt\0\x0ccolab\0"
).as_bytes();

const SCOPE_TOK_BLOB: &[u8] =
    b"whole\0more_general\0clauses\0special_case\0conditional_on\0toy_model\0statement_only\0refutes\0";

#[inline(never)]
unsafe fn lookup_flag_blob(ptr: *const u8, len: usize) -> i32 {
    let mut i = 0usize;
    while i < FLAG_TOK_BLOB.len() {
        let code = FLAG_TOK_BLOB[i] as i32;
        i += 1;
        let start = i;
        while i < FLAG_TOK_BLOB.len() && FLAG_TOK_BLOB[i] != 0 { i += 1; }
        let elen = i - start;
        i += 1;
        if elen == len {
            let mut k = 0usize;
            while k < len && unsafe { *ptr.add(k) } == FLAG_TOK_BLOB[start + k] { k += 1; }
            if k == len { return code; }
        }
    }
    -1
}

#[inline(never)]
unsafe fn lookup_scope_blob(ptr: *const u8, len: usize) -> i32 {
    let mut i = 0usize;
    let mut idx = 0i32;
    while i < SCOPE_TOK_BLOB.len() {
        let start = i;
        while i < SCOPE_TOK_BLOB.len() && SCOPE_TOK_BLOB[i] != 0 { i += 1; }
        let elen = i - start;
        i += 1;
        if elen == len {
            let mut k = 0usize;
            while k < len {
                let mut b = unsafe { *ptr.add(k) };
                if b == b'-' { b = b'_'; }
                if b != SCOPE_TOK_BLOB[start + k] { break; }
                k += 1;
            }
            if k == len { return idx; }
        }
        idx += 1;
    }
    -1
}

#[inline(never)]
unsafe fn parse_u32_ascii(ptr: *const u8, len: usize) -> i32 {
    if len == 0 { return -1; }
    let mut v = 0i32;
    let mut i = 0usize;
    while i < len {
        let b = unsafe { *ptr.add(i) };
        if b < b'0' || b > b'9' { return -1; }
        v = v.saturating_mul(10).saturating_add((b - b'0') as i32);
        i += 1;
    }
    v
}

#[inline(never)]
unsafe fn has_prefix(ptr: *const u8, len: usize, pfx: &[u8]) -> bool {
    if len <= pfx.len() { return false; }
    let mut k = 0usize;
    while k < pfx.len() {
        if unsafe { *ptr.add(k) } != pfx[k] { return false; }
        k += 1;
    }
    true
}

/// Zero-alloc single-pass query tokenizer (`is:*`, `-is:*`, `scope:*`, `depth:*`) + SIMD128 PPL3 search + LSD radix sort.
/// Writes `live_only` (`0 | 1`) into `hud_viz_ptr()[127]` (`HUD_VIZ_PTR + 508`).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn parse_and_search_v4(
    raw_qlen: u32,
    area_filter: i32,
    ui_req: u32,
    ui_forbid: u32,
    ui_scope: i32,
    sort_mode: u32,
    sort_dir: u32,
) -> u32 {
    unsafe {
        let q = QUERY_PTR as *mut u8;
        let n = (raw_qlen as usize).min(768);
        let mut i = 0usize;
        while i < n {
            let b = *q.add(i);
            if b >= b'A' && b <= b'Z' { *q.add(i) = b | 32; }
            i += 1;
        }

        let mut q_req = 0u32;
        let mut q_forbid = 0u32;
        let mut min_depth = 0u32;
        let mut max_depth = 255u32;
        let mut q_scope = -1i32;
        let mut live_only = 0u32;
        let mut free_len = 0usize;

        let mut p = 0usize;
        while p < n {
            while p < n && *q.add(p) <= b' ' { p += 1; }
            if p >= n { break; }
            let start = p;
            while p < n && *q.add(p) > b' ' { p += 1; }
            let tlen = p - start;
            let tp = q.add(start);
            let mut consumed = false;

            if has_prefix(tp, tlen, b"is:") {
                let code = lookup_flag_blob(tp.add(3), tlen - 3);
                if code == 12 { live_only = 1; consumed = true; }
                else if code >= 0 { q_req |= 1u32 << (code as u32); consumed = true; }
            } else if has_prefix(tp, tlen, b"-is:") {
                let code = lookup_flag_blob(tp.add(4), tlen - 4);
                if code >= 0 && code < 12 { q_forbid |= 1u32 << (code as u32); consumed = true; }
            } else if has_prefix(tp, tlen, b"scope:") {
                let idx = lookup_scope_blob(tp.add(6), tlen - 6);
                if idx >= 0 { q_scope = idx; consumed = true; }
            } else if has_prefix(tp, tlen, b"depth:") {
                let vp = tp.add(6);
                let vl = tlen - 6;
                let b0 = *vp;
                let b1 = if vl >= 2 { *vp.add(1) } else { 0 };
                if b0 == b'>' && b1 == b'=' {
                    let v = parse_u32_ascii(vp.add(2), vl - 2);
                    if v >= 0 { min_depth = min_depth.max(v as u32); }
                    consumed = true;
                } else if b0 == b'>' {
                    let v = parse_u32_ascii(vp.add(1), vl - 1);
                    if v >= 0 { min_depth = min_depth.max((v as u32).saturating_add(1)); }
                    consumed = true;
                } else if b0 == b'<' && b1 == b'=' {
                    let v = parse_u32_ascii(vp.add(2), vl - 2);
                    if v >= 0 { max_depth = max_depth.min(v as u32); }
                    consumed = true;
                } else if b0 == b'<' {
                    let v = parse_u32_ascii(vp.add(1), vl - 1);
                    if v >= 0 { max_depth = max_depth.min((v as u32).saturating_sub(1)); }
                    consumed = true;
                } else {
                    let v = parse_u32_ascii(vp, vl);
                    if v >= 0 { min_depth = v as u32; max_depth = v as u32; consumed = true; }
                }
            }

            if !consumed {
                if free_len > 0 && free_len < 768 {
                    *q.add(free_len) = b' ';
                    free_len += 1;
                }
                let mut k = 0usize;
                while k < tlen && free_len < 768 {
                    *q.add(free_len) = *tp.add(k);
                    free_len += 1;
                    k += 1;
                }
            }
        }

        *(HUD_VIZ_PTR as *mut u32).add(127) = live_only;
        let eff_scope = if q_scope >= 0 { q_scope } else { ui_scope };
        search_v3(
            free_len as u32,
            area_filter,
            ui_req | q_req,
            ui_forbid | q_forbid,
            min_depth,
            max_depth,
            eff_scope,
            sort_mode,
            sort_dir,
        )
    }
}

/// Compute all #index HUD micro-viz histograms, quantiles, trust counts, area purity,
/// and change-over-time activity bins directly over BIN_PTR in linear memory (zero JS sorts/allocs).
///
/// Output layout at `hud_viz_ptr()` (`u32[128]` = 512 B):
///   [0..16]   : loc_bins[16]     (log2 LOC histogram across 2^3..2^13, project modules)
///   [16]      : loc_p50          (exact median LOC, project modules)
///   [17]      : loc_p90          (exact 90th-percentile LOC, project modules)
///   [18..30]  : depth_bins[12]   (DAG depth histogram across 0..depth_max)
///   [30]      : depth_max        (max DAG depth, project modules)
///   [31]      : depth_p50        (exact median DAG depth)
///   [32..40]  : hop_bins[8]      (debt hop histogram: 0=root, 1..6=hops, 7=7+)
///   [40]      : hop_max          (max finite debt hop < 15)
///   [41..47]  : trust_counts[6]  ([pure, vendored, taint, sorry, axiom, perm_gap])
///   [47..79]  : area_purity[32]  (packed (pure_count << 16) | total_count for area_id 0..31)
///   [79]      : proj_count       (total non-vendored project modules)
///   [80]      : depth_p90        (exact 90th-percentile DAG depth)
///   [81]      : hop_p50          (exact median finite debt hop)
///   [82..86]  : [guarded, std_only, nd_cnt, ax_unsafe] (disjoint trust ribbon counts)
///   [86..89]  : [recent14, total_commits, max_age]
///   [89..105] : age_bins[16]     (activity sparkline weights x100, oldest -> today)
///   [105..125]: eb_counts[20]    (4x5 E0..E3 x B0..B3 mirrored from tally_eb_matrix)
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_hud_viz() -> u32 {
    unsafe {
        let ver = rd_u32(BIN_PTR + 4);
        let is_v3 = ver >= 3;
        let stride = if is_v3 { 32usize } else { 24usize };
        let mod_count = rd_u32(BIN_PTR + 8) as usize;
        let rec_base = BIN_PTR + rd_u32(BIN_PTR + 44) as usize;
        let out = HUD_VIZ_PTR as *mut u32;
        core::ptr::write_bytes(out, 0, 105);

        let loc_tmp = RADIX_A as *mut u32;
        let depth_hist = RADIX_CNT as *mut u32;
        let hop_hist = RADIX_B as *mut u32;
        let age_hist = (RADIX_B + 64) as *mut u32;
        core::ptr::write_bytes(depth_hist, 0, 256);
        core::ptr::write_bytes(hop_hist, 0, 272); // hop_hist[16] + age_hist[256]

        let mut proj = 0usize;
        let mut vend = 0u32;
        let mut pure_cnt = 0u32;
        let mut taint_cnt = 0u32;
        let mut sorry_cnt = 0u32;
        let mut axiom_cnt = 0u32;
        let mut perm_gap_cnt = 0u32;
        let mut guarded_cnt = 0u32;
        let mut std_cnt = 0u32;
        let mut nd_cnt = 0u32;
        let mut ax_unsafe_cnt = 0u32;
        let mut recent14 = 0u32;
        let mut total_commits = 0u32;
        let mut max_age = 1u32;
        let mut max_depth = 0u32;
        let mut max_hop = 0u32;
        let mut hop_total = 0u32;

        let mut i = 0usize;
        while i < mod_count {
            let r = rec_base + i * stride;
            let flags = if is_v3 { rd_u16(r + 18) as u32 } else { rd_u8(r + 20) as u32 };
            if (flags & 8) != 0 {
                vend += 1;
                i += 1;
                continue;
            }
            let loc = rd_u32(r + 8);
            let area = rd_u16(r + 14) as usize;
            let (age, depth, commits, hop) = if is_v3 {
                (
                    rd_u8(r + 28) as u32,
                    rd_u8(r + 29) as u32,
                    (rd_u8(r + 30) as u32).max(1),
                    (rd_u8(r + 31) & 0x0f) as u32,
                )
            } else {
                (rd_u8(r + 21) as u32, 0u32, 1u32, 15u32)
            };

            if proj < 8192 {
                *loc_tmp.add(proj) = loc;
            }
            proj += 1;

            // Log2 LOC bin (16 bins spanning log2(8)=3 .. log2(8192)=13)
            let lq = log2_q3(loc.max(8));
            let lbin = ((lq.saturating_sub(24)) / 5).min(15) as usize;
            *out.add(lbin) += 1;

            *depth_hist.add(depth as usize) += 1;
            if depth > max_depth { max_depth = depth; }
            if age > max_age { max_age = age; }
            if age <= 14 { recent14 += 1; }
            total_commits = total_commits.saturating_add(commits);
            *age_hist.add(age as usize) += 100 + 5 * log2_q3(1 + commits);

            pure_cnt += (flags >> 4) & 1;
            taint_cnt += (flags >> 5) & 1;
            sorry_cnt += (flags >> 1) & 1;
            axiom_cnt += (flags >> 2) & 1;
            perm_gap_cnt += (flags >> 10) & 1;

            if (flags & (4 | 2048)) != 0 { ax_unsafe_cnt += 1; }
            else if (flags & 128) != 0 { nd_cnt += 1; }
            else if (flags & 64) != 0 { guarded_cnt += 1; }
            else { std_cnt += 1; }

            if (flags & 6) != 0 {
                *out.add(32) += 1; // hop_bins[0] = debt roots
            } else if (flags & 32) != 0 && hop < 15 {
                *out.add(32 + hop.min(7) as usize) += 1;
                *hop_hist.add(hop as usize) += 1;
                hop_total += 1;
                if hop > max_hop { max_hop = hop; }
            }

            if area < 32 {
                *out.add(47 + area) += (((flags >> 4) & 1) << 16) | 1;
            }
            i += 1;
        }

        // Single 256-entry fold for depth_bins[12], depth_p50/p90, and age_bins[16]
        let d_span = max_depth.max(1);
        let a_span = max_age.max(14);
        let d_half = (proj as u32) >> 1;
        let d_90 = ((proj as u32) * 9) / 10;
        let mut d_acc = 0u32;
        let mut depth_p50 = 0u32;
        let mut depth_p90 = 0u32;
        let mut d = 0u32;
        while d < 256 {
            let c = *depth_hist.add(d as usize);
            if c > 0 {
                *out.add(18 + ((d * 11) / d_span).min(11) as usize) += c;
                if d_acc <= d_half && d_acc + c > d_half { depth_p50 = d; }
                if d_acc <= d_90 && d_acc + c > d_90 { depth_p90 = d; }
                d_acc += c;
            }
            let aw = *age_hist.add(d as usize);
            if aw > 0 {
                let ab = (((a_span.saturating_sub(d)) * 15) / a_span).min(15) as usize;
                *out.add(89 + ab) += aw;
            }
            d += 1;
        }

        // Exact hop_p50 from 16-bucket histogram
        let mut hop_p50 = 0u32;
        if hop_total > 0 {
            let h_half = hop_total >> 1;
            let mut h_acc = 0u32;
            let mut h = 0u32;
            while h < 15 {
                h_acc += *hop_hist.add(h as usize);
                if h_acc > h_half {
                    hop_p50 = h;
                    break;
                }
                h += 1;
            }
        }

        // Exact loc_p50 and loc_p90 via compact binary-gap Shell sort on RADIX_A[0..n_loc]
        let n_loc = proj.min(8192);
        let mut gap = n_loc >> 1;
        while gap > 0 {
            let mut k = gap;
            while k < n_loc {
                let cur = *loc_tmp.add(k);
                let mut j = k;
                while j >= gap && *loc_tmp.add(j - gap) > cur {
                    *loc_tmp.add(j) = *loc_tmp.add(j - gap);
                    j -= gap;
                }
                *loc_tmp.add(j) = cur;
                k += 1;
            }
            gap >>= 1;
        }
        let loc_p50 = if n_loc > 0 { *loc_tmp.add(n_loc >> 1) } else { 0 };
        let loc_p90 = if n_loc > 0 { *loc_tmp.add(((n_loc - 1) * 9) / 10) } else { 0 };

        *out.add(16) = loc_p50;
        *out.add(17) = loc_p90;
        *out.add(30) = max_depth;
        *out.add(31) = depth_p50;
        *out.add(40) = max_hop;
        *out.add(41) = pure_cnt;
        *out.add(42) = vend;
        *out.add(43) = taint_cnt;
        *out.add(44) = sorry_cnt;
        *out.add(45) = axiom_cnt;
        *out.add(46) = perm_gap_cnt;
        *out.add(79) = proj as u32;
        *out.add(80) = depth_p90;
        *out.add(81) = hop_p50;
        *out.add(82) = guarded_cnt;
        *out.add(83) = std_cnt;
        *out.add(84) = nd_cnt;
        *out.add(85) = ax_unsafe_cnt;
        *out.add(86) = recent14;
        *out.add(87) = total_commits;
        *out.add(88) = max_age;

        proj as u32
    }
}

/// Tally 4x5 (E0..E3) x (B0, B1, B2a, B2b, B3) cell counts + row/col sums from u8 coordinate arrays.
/// Writes 32 u32s at `eb_counts_ptr()`:
///   [0..20]  = cell[e * 5 + b]  (e in 0..4 for E0..E3, b in 0..5 for B0..B3)
///   [20..24] = row sums E0..E3
///   [24..29] = col sums B0..B3
///   [29]     = grand total
///   [30]     = E3 total (= [23])
///   [31]     = B3 total (= [28])
/// Also mirrors [0..20] into `hud_viz_ptr()[105..125]`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn tally_eb_matrix(emp_ptr: u32, br_ptr: u32, count: u32) -> u32 {
    unsafe {
        let out = EB_COUNTS_PTR as *mut u32;
        core::ptr::write_bytes(out, 0, 32);
        let emp = emp_ptr as *const u8;
        let br = br_ptr as *const u8;
        let n = count as usize;
        let mut i = 0usize;
        while i < n {
            let e = (*emp.add(i) as usize).min(3);
            let b = (*br.add(i) as usize).min(4);
            *out.add(e * 5 + b) += 1;
            *out.add(20 + e) += 1;
            *out.add(24 + b) += 1;
            i += 1;
        }
        *out.add(29) = count;
        *out.add(30) = *out.add(23);
        *out.add(31) = *out.add(28);
        core::ptr::copy_nonoverlapping(out, (HUD_VIZ_PTR as *mut u32).add(105), 20);
        count
    }
}

/// Compute non-overlapping quadratic Bezier migration arc routed cleanly along cell perimeter gutters
/// so dashed arrows avoid cell center numbers and bottom `DUAL B3+E3` labels.
/// Writes 6 f32s `[p0x, p0y, cpx, cpy, p1x, p1y]` to `out_ptr`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_eb_bezier(
    sx: f32,
    sy: f32,
    ex: f32,
    ey: f32,
    idx: u32,
    total: u32,
    out_ptr: u32,
) {
    unsafe {
        let dx = ex - sx;
        let dy = ey - sy;
        let abs_dx = if dx < 0.0 { -dx } else { dx };
        let abs_dy = if dy < 0.0 { -dy } else { dy };
        let fan = (idx as f32) - 0.5 * (total.saturating_sub(1) as f32);
        let slot_f = idx as f32;

        let (p0x, p0y, cpx, mut cpy, p1x, p1y) = if abs_dy < 4.0 {
            // Horizontal row migration: arch along the empty top perimeter strip above cell numbers
            let dir_x = if dx >= 0.0 { 1.0f32 } else { -1.0f32 };
            let x0 = sx + dir_x * 28.0 + fan * 6.0;
            let y0 = sy - 20.0;
            let x1 = ex - dir_x * 28.0 + fan * 6.0;
            let y1 = ey - 20.0;
            let cx = (x0 + x1) * 0.5;
            let cy = sy - 34.0 - slot_f * 8.0;
            (x0, y0, cx, cy, x1, y1)
        } else if abs_dx < 4.0 {
            // Vertical column migration: bow along the side gutter clear of centered cell counts
            let dir_y = if dy >= 0.0 { 1.0f32 } else { -1.0f32 };
            let side = if sx > 560.0 { -1.0f32 } else { 1.0f32 };
            let x0 = sx + side * (37.0 + fan * 5.0);
            let y0 = sy + dir_y * 19.0;
            let x1 = ex + side * (37.0 + fan * 5.0);
            let y1 = ey - dir_y * 19.0;
            let cx = x0 + side * (18.0 + slot_f * 9.0);
            let cy = (y0 + y1) * 0.5;
            (x0, y0, cx, cy, x1, y1)
        } else {
            // Diagonal migration: anchor at cell corners & bow upward into inter-row gutter
            let len = simd_sqrt_f32(dx * dx + dy * dy).max(1.0);
            let ux = dx / len;
            let uy = dy / len;
            let dir_x = if dx >= 0.0 { 1.0f32 } else { -1.0f32 };
            let dir_y = if dy >= 0.0 { 1.0f32 } else { -1.0f32 };
            // Choose normal pointing upward (negative SVG y) so curves arch above cell text
            let mut nx = -uy;
            let mut ny = ux;
            if ny > 0.0 {
                nx = -nx;
                ny = -ny;
            }
            let x0 = sx + dir_x * 38.0 + nx * (fan * 8.0);
            let y0 = sy + dir_y * 18.0 + ny * (fan * 8.0);
            let x1 = ex - dir_x * 40.0 + nx * (fan * 8.0);
            let y1 = ey - 16.0 + ny * (fan * 5.0);
            let bend = 28.0 + slot_f * 13.0;
            let cx = (x0 + x1) * 0.5 + nx * bend;
            let cy = (y0 + y1) * 0.5 + ny * bend;
            (x0, y0, cx, cy, x1, y1)
        };

        if cpy < 21.0 {
            cpy = 21.0;
        }
        let out = out_ptr as *mut f32;
        *out.add(0) = p0x;
        *out.add(1) = p0y;
        *out.add(2) = cpx;
        *out.add(3) = cpy;
        *out.add(4) = p1x;
        *out.add(5) = p1y;
    }
}

/// Normalize a time-series of f32 values at `vals_ptr[0..count]` (negative/NaN = missing gap)
/// into SVG `(x, y)` coordinates at `out_ptr[0..count*2]` using plot box `(pad_x, pad_y, w, h)`.
/// Missing points emit `y = -1.0` so caller splits polyline segments cleanly. Returns valid point count.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn normalize_curve_points(
    vals_ptr: u32,
    count: u32,
    w: f32,
    h: f32,
    pad_x: f32,
    pad_y: f32,
    out_ptr: u32,
) -> u32 {
    unsafe {
        let n = count as usize;
        if n == 0 {
            return 0;
        }
        let vals = vals_ptr as *const f32;
        let out = out_ptr as *mut f32;
        let mut mx = 1.0f32;
        let mut i = 0usize;
        while i < n {
            let v = *vals.add(i);
            if v > mx && v < 1e30 {
                mx = v;
            }
            i += 1;
        }
        let inv_mx = 1.0 / mx;
        let denom = if n > 1 { (n - 1) as f32 } else { 1.0 };
        let mut valid = 0u32;
        i = 0;
        while i < n {
            let x = if n <= 1 { pad_x + w * 0.5 } else { pad_x + (w * (i as f32)) / denom };
            let v = *vals.add(i);
            let y = if v >= 0.0 && v < 1e30 {
                valid += 1;
                let mut frac = v * inv_mx;
                if frac > 1.0 { frac = 1.0; }
                pad_y + h * (1.0 - frac)
            } else {
                -1.0
            };
            *out.add(i * 2) = x;
            *out.add(i * 2 + 1) = y;
            i += 1;
        }
        valid
    }
}
