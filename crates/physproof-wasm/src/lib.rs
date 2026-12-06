#![no_std]
#![no_main]

use core::arch::wasm32::*;
use core::panic::PanicInfo;

// Fixed linear memory layout inside imported 2 MiB (32 pages, non-growing) WebAssembly.Memory.
// Address 0x00000..0x000FF is intentionally reserved so pointers are strictly non-null in LLVM IR.
const QUERY_PTR: usize = 0x00100;   // 768 B UTF-8 lowercased query scratch
const OUT_PTR: usize = 0x00400;     // up to 2816 u32 matched module indices
const BIN_PTR: usize = 0x03000;     // PPL3 packed binary corpus (~272 KiB)
const LOWER_PTR: usize = 0x80000;   // SIMD128 lowercased UTF-8 string pool shadow
const RADIX_A: usize = 0x100000;    // 4096 x u64 (32 KiB) LSD radix ping buffer
const RADIX_B: usize = 0x108000;    // 4096 x u64 (32 KiB) LSD radix pong buffer
const RADIX_CNT: usize = 0x110000;  // 256 x u32 (1 KiB) counting histogram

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
        let str_len = rd_u32(BIN_PTR + 52) as usize;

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
#[inline(always)]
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
        while pos + 16 <= limit {
            let c0 = v128_load(hay.add(pos) as *const v128);
            let c1 = v128_load(hay.add(pos + last_off) as *const v128);
            let eq = v128_and(i8x16_eq(c0, vfirst), i8x16_eq(c1, vlast));
            if v128_any_true(eq) {
                let mut mask = i8x16_bitmask(eq) as u32;
                while mask != 0 {
                    let bit = mask.trailing_zeros() as usize;
                    let cand = pos + bit;
                    if qlen <= 2 {
                        return true;
                    }
                    let mut k = 1usize;
                    while k < last_off && *hay.add(cand + k) == *q.add(k) {
                        k += 1;
                    }
                    if k == last_off {
                        return true;
                    }
                    mask &= mask - 1;
                }
            }
            pos += 16;
        }
        if pos < limit {
            let rem = limit - pos;
            let c0 = v128_load(hay.add(pos) as *const v128);
            let c1 = v128_load(hay.add(pos + last_off) as *const v128);
            let eq = v128_and(i8x16_eq(c0, vfirst), i8x16_eq(c1, vlast));
            if v128_any_true(eq) {
                let mut mask = (i8x16_bitmask(eq) as u32) & ((1u32 << rem) - 1);
                while mask != 0 {
                    let bit = mask.trailing_zeros() as usize;
                    let cand = pos + bit;
                    if qlen <= 2 {
                        return true;
                    }
                    let mut k = 1usize;
                    while k < last_off && *hay.add(cand + k) == *q.add(k) {
                        k += 1;
                    }
                    if k == last_off {
                        return true;
                    }
                    mask &= mask - 1;
                }
            }
        }
        false
    }
}

/// Multi-term whitespace-separated AND search across QUERY_PTR[0..qlen].
#[inline(always)]
unsafe fn matches_all_terms(hay: *const u8, hlen: usize, q: *const u8, qlen: usize) -> bool {
    unsafe {
        let mut p = 0usize;
        while p < qlen {
            while p < qlen && *q.add(p) <= b' ' {
                p += 1;
            }
            if p >= qlen {
                break;
            }
            let start = p;
            while p < qlen && *q.add(p) > b' ' {
                p += 1;
            }
            let tlen = p - start;
            if !simd_contains(hay, hlen, q.add(start), tlen) {
                return false;
            }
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
        let cap = n.min(4096);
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

        let mut hits = 0u32;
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
                if !matches_all_terms(low.add(off), len, q, qlen_u) {
                    i += 1;
                    continue;
                }
            }
            *out.add(hits as usize) = i;
            hits += 1;
            i += 1;
        }
        if hits > 1 && (sort_mode != 0 || sort_dir != 0) {
            sort_hits(rec_base, out, hits as usize, sort_mode, sort_dir, is_v3);
        }
        hits
    }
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
