#![no_std]
#![no_main]

use core::arch::wasm32::*;
use core::panic::PanicInfo;

// Fixed linear memory layout inside imported 2 MiB (32 pages, non-growing) WebAssembly.Memory.
// Address 0x00000..0x000FF is intentionally reserved so pointers are strictly non-null in LLVM IR.
const QUERY_PTR: usize = 0x00100; // 768 B UTF-8 lowercased query scratch
const OUT_PTR: usize = 0x00400;   // up to 2048 u32 matched module indices (8 KiB)
const BIN_PTR: usize = 0x03000;   // PPL2 packed binary corpus (~258 KiB)
const LOWER_PTR: usize = 0x80000; // SIMD128 lowercased UTF-8 string pool shadow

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
unsafe fn sort_key(rec_base: usize, idx: u32, sort_mode: u32) -> u32 {
    unsafe {
        let r = rec_base + (idx as usize) * 24;
        match sort_mode {
            1 => rd_u32(r + 8),                           // LOC descending
            2 => rd_u16(r + 12) as u32,                   // Decls descending
            3 => rd_u8(r + 19) as u32,                    // Reverse imports (in-degree) descending
            4 => 255u32.saturating_sub(rd_u8(r + 21) as u32), // Most recently modified (lowest age)
            5 => {
                // Honesty debt first: sorrys (high), custom axioms (mid), pure (0)
                let s = rd_u8(r + 16) as u32;
                let a = rd_u8(r + 17) as u32;
                (s << 16) | (a << 8)
            }
            _ => 0,
        }
    }
}

/// In-place Shell sort on OUT_PTR[0..n] descending by sort_key (tie-breaking by idx ascending).
/// Zero heap allocation, ~10-20 us for 1,422 elements.
#[inline(never)]
unsafe fn sort_hits(rec_base: usize, out: *mut u32, n: usize, sort_mode: u32) {
    unsafe {
        let mut gap = 1usize;
        while gap < n / 3 {
            gap = gap * 3 + 1;
        }
        while gap >= 1 {
            let mut i = gap;
            while i < n {
                let cur = *out.add(i);
                let cur_k = sort_key(rec_base, cur, sort_mode);
                let mut j = i;
                while j >= gap {
                    let prev = *out.add(j - gap);
                    let prev_k = sort_key(rec_base, prev, sort_mode);
                    if prev_k > cur_k || (prev_k == cur_k && prev <= cur) {
                        break;
                    }
                    *out.add(j) = prev;
                    j -= gap;
                }
                *out.add(j) = cur;
                i += 1;
            }
            gap /= 3;
        }
    }
}

/// Filter + optional sort across all modules in PPL2 linear memory.
/// - `qlen`: UTF-8 lowercased query byte length at QUERY_PTR (supports multi-term space AND)
/// - `area_filter`: -1 for all areas, or 0..area_count-1
/// - `flag_mask`: bit0=pure, bit1=has_sorry, bit2=has_axiom, bit3=vendored (0=all)
/// - `sort_mode`: 0=path(A-Z), 1=LOC desc, 2=decls desc, 3=in-degree desc, 4=newest, 5=debt first
#[unsafe(no_mangle)]
pub unsafe extern "C" fn search(
    qlen: u32,
    area_filter: i32,
    flag_mask: u32,
    sort_mode: u32,
) -> u32 {
    unsafe {
        let mod_count = rd_u32(BIN_PTR + 8);
        let rec_base = BIN_PTR + rd_u32(BIN_PTR + 44) as usize;
        let q = QUERY_PTR as *const u8;
        let out = OUT_PTR as *mut u32;
        let low = LOWER_PTR as *const u8;
        let qlen_u = qlen as usize;

        let mut hits = 0u32;
        let mut i = 0u32;
        while i < mod_count {
            let r = rec_base + (i as usize) * 24;
            if area_filter >= 0 && (rd_u16(r + 14) as i32) != area_filter {
                i += 1;
                continue;
            }
            if flag_mask != 0 && ((rd_u8(r + 20) as u32) & flag_mask) != flag_mask {
                i += 1;
                continue;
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
        if sort_mode != 0 && hits > 1 {
            sort_hits(rec_base, out, hits as usize, sort_mode);
        }
        hits
    }
}
