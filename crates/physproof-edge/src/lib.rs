#![no_std]
#![no_main]

use core::arch::wasm32::{memory_grow, memory_size, unreachable};
use core::panic::PanicInfo;

unsafe extern "C" {
    static __heap_base: u8;
}

#[inline(always)]
fn scratch_base() -> usize {
    ((core::ptr::addr_of!(__heap_base) as usize) + 15) & !15
}

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    unreachable()
}

#[inline(always)]
unsafe fn ensure_bytes(end: usize) -> bool {
    let cur_bytes = memory_size(0) * 65536;
    if end <= cur_bytes {
        return true;
    }
    let need = (end - cur_bytes + 65535) / 65536;
    memory_grow(0, need) != usize::MAX
}

#[inline(always)]
unsafe fn rd_u32_le(ptr: *const u8, off: usize) -> u32 {
    unsafe {
        let p = ptr.add(off);
        u32::from_le_bytes([*p, *p.add(1), *p.add(2), *p.add(3)])
    }
}

/// Ensure at least `min_len` bytes are addressable at `scratch_base()` and return that pointer (or 0 on OOM).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn scratch_ptr(min_len: u32) -> u32 {
    let base = scratch_base();
    let end = base.saturating_add(min_len as usize);
    if unsafe { ensure_bytes(end) } {
        base as u32
    } else {
        0
    }
}

/// Validate a PPL2 (24B) or PPL3 (32B) packed binary corpus sitting at `scratch_base()[0..len]`.
/// Returns 0 if valid, or a non-zero error code:
/// 1=too small, 2=bad magic, 3=zero modules, 4=record table OOB, 5=string pool OOB, 6=record string OOB.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn validate_ppl2(len: u32) -> u32 {
    let n = len as usize;
    if n < 64 {
        return 1;
    }
    unsafe {
        let base = scratch_base() as *const u8;
        let ver_byte = *base.add(3);
        if *base != b'P' || *base.add(1) != b'P' || *base.add(2) != b'L' || (ver_byte != b'2' && ver_byte != b'3') {
            return 2;
        }
        let stride = if ver_byte == b'3' { 32usize } else { 24usize };
        let mod_count = rd_u32_le(base, 8) as usize;
        if mod_count == 0 || mod_count > 100_000 {
            return 3;
        }
        let rec_off = rd_u32_le(base, 44) as usize;
        let str_off = rd_u32_le(base, 48) as usize;
        let str_len = rd_u32_le(base, 52) as usize;
        let rec_end = match rec_off.checked_add(mod_count.saturating_mul(stride)) {
            Some(v) => v,
            None => return 4,
        };
        if rec_off < 56 || rec_end > n {
            return 4;
        }
        let str_end = match str_off.checked_add(str_len) {
            Some(v) => v,
            None => return 5,
        };
        if str_off < rec_end || str_end > n {
            return 5;
        }
        let mut i = 0usize;
        while i < mod_count {
            let r = rec_off + i * stride;
            let off = rd_u32_le(base, r) as usize;
            let total_len = u16::from_le_bytes([*base.add(r + 22), *base.add(r + 23)]) as usize;
            if off.saturating_add(total_len) > str_len {
                return 6;
            }
            i += 1;
        }
        0
    }
}

/// Validate a PPLG v1 or v2 dependency DAG binary sitting at `scratch_base()[0..len]`.
/// Returns 0 if valid, or a non-zero error code:
/// 1=too small, 2=bad magic, 3=zero nodes, 4=nodes OOB, 5=edges OOB,
/// 6=edge endpoint OOB or self-loop, 7=unsupported version, 8=v2 extension misaligned or OOB.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn validate_pplg(len: u32) -> u32 {
    let n = len as usize;
    if n < 32 {
        return 1;
    }
    unsafe {
        let base = scratch_base() as *const u8;
        if *base != b'P' || *base.add(1) != b'P' || *base.add(2) != b'L' || *base.add(3) != b'G' {
            return 2;
        }
        let version = rd_u32_le(base, 4);
        if version != 1 && version != 2 {
            return 7;
        }
        let node_count = rd_u32_le(base, 8) as usize;
        let edge_count = rd_u32_le(base, 12) as usize;
        let nodes_off = rd_u32_le(base, 20) as usize;
        let edges_off = rd_u32_le(base, 24) as usize;
        let ext_off = rd_u32_le(base, 28) as usize;
        if node_count == 0 || node_count > 100_000 {
            return 3;
        }
        let nodes_end = match nodes_off.checked_add(node_count.saturating_mul(16)) {
            Some(v) => v,
            None => return 4,
        };
        if nodes_off < 32 || nodes_end > n {
            return 4;
        }
        let edges_end = match edges_off.checked_add(edge_count.saturating_mul(8)) {
            Some(v) => v,
            None => return 5,
        };
        if edges_off < nodes_end || edges_end > n {
            return 5;
        }
        if version == 2 || ext_off != 0 {
            if ext_off < edges_end || (ext_off & 15) != 0 {
                return 8;
            }
            let node_ext_bytes = match node_count.checked_mul(16) {
                Some(v) => v,
                None => return 8,
            };
            let edge_ext_bytes = match edge_count.checked_mul(4) {
                Some(v) => v,
                None => return 8,
            };
            let ext_end = match ext_off.checked_add(node_ext_bytes).and_then(|v| v.checked_add(edge_ext_bytes)) {
                Some(v) => v,
                None => return 8,
            };
            if ext_end > n {
                return 8;
            }
        }
        let mut i = 0usize;
        while i < edge_count {
            let e = edges_off + i * 8;
            let s = rd_u32_le(base, e) as usize;
            let d = rd_u32_le(base, e + 4) as usize;
            if s >= node_count || d >= node_count || s == d {
                return 6;
            }
            i += 1;
        }
        0
    }
}

// Compact 16-entry nibble IEEE 802.3 CRC32 LUT (64 bytes in .rodata, 4x faster than bit-by-bit
// while keeping src/edge.wasm tiny for sub-millisecond Cloudflare Worker AOT cold start).
const CRC32_NIB: [u32; 16] = [
    0x0000_0000, 0x1DB7_1064, 0x3B6E_20C8, 0x26D9_30AC,
    0x76DC_4190, 0x6B6B_51F4, 0x4DB2_6158, 0x5005_713C,
    0xEDB8_8320, 0xF00F_9344, 0xD6D6_A3E8, 0xCB61_B38C,
    0x9B64_C2B0, 0x86D3_D2D4, 0xA00A_E278, 0xBDBDF21C,
];

/// Fast half-byte (nibble) LUT IEEE 802.3 CRC32 over `scratch_base()[0..len]`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn crc32(len: u32, seed: u32) -> u32 {
    unsafe {
        let base = scratch_base() as *const u8;
        let lut = CRC32_NIB.as_ptr();
        let mut crc = !seed;
        let mut i = 0usize;
        let n = len as usize;
        while i < n {
            let b = *base.add(i) as u32;
            crc = *lut.add(((crc ^ b) & 0x0F) as usize) ^ (crc >> 4);
            crc = *lut.add(((crc ^ (b >> 4)) & 0x0F) as usize) ^ (crc >> 4);
            i += 1;
        }
        !crc
    }
}

/// 3-way Dutch National Flag Quickselect (`O(n)` average, immune to all-equal inputs).
#[inline(always)]
unsafe fn select_kth(arr: *mut f64, mut lo: usize, mut hi: usize, k: usize) -> f64 {
    unsafe {
        while lo < hi {
            // Median-of-three pivot
            let mid = lo + ((hi - lo) >> 1);
            let a = *arr.add(lo);
            let b = *arr.add(mid);
            let c = *arr.add(hi);
            let pivot = if (a <= b && b <= c) || (c <= b && b <= a) {
                b
            } else if (b <= a && a <= c) || (c <= a && a <= b) {
                a
            } else {
                c
            };

            let mut lt = lo;
            let mut i = lo;
            let mut gt = hi;
            while i <= gt {
                let v = *arr.add(i);
                if v < pivot {
                    let tmp = *arr.add(lt);
                    *arr.add(lt) = v;
                    *arr.add(i) = tmp;
                    lt += 1;
                    i += 1;
                } else if v > pivot {
                    let tmp = *arr.add(gt);
                    *arr.add(gt) = v;
                    *arr.add(i) = tmp;
                    if gt == 0 {
                        break;
                    }
                    gt -= 1;
                } else {
                    i += 1;
                }
            }
            if k < lt {
                if lt == 0 {
                    break;
                }
                hi = lt - 1;
            } else if k > gt {
                lo = gt + 1;
            } else {
                return *arr.add(k);
            }
        }
        *arr.add(k)
    }
}

/// Exact O(n) Quickselect quantiles on `f64` values at `scratch_base()[0..count*8]` (filtering > 0)
/// and write 6 summary f64 metrics `[min, p50, p95, p99, max, mean]` starting at `scratch_base() + count*8`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn quantiles_f64(count: u32) -> u32 {
    unsafe {
        let arr = scratch_base() as *mut f64;
        let total = count as usize;
        let mut clean = 0usize;
        let mut sum = 0.0f64;
        let mut min_v = f64::INFINITY;
        let mut max_v = 0.0f64;
        let mut i = 0usize;
        while i < total {
            let v = *arr.add(i);
            if v > 0.0 && v.is_finite() {
                *arr.add(clean) = v;
                sum += v;
                if v < min_v {
                    min_v = v;
                }
                if v > max_v {
                    max_v = v;
                }
                clean += 1;
            }
            i += 1;
        }
        let out = arr.add(total);
        if clean == 0 {
            let mut k = 0;
            while k < 6 {
                *out.add(k) = 0.0;
                k += 1;
            }
            return 0;
        }
        let k50 = clean / 2;
        let k95 = ((clean - 1) * 95) / 100;
        let k99 = ((clean - 1) * 99) / 100;
        let p50 = select_kth(arr, 0, clean - 1, k50);
        let p95 = if k95 == k50 {
            p50
        } else {
            select_kth(arr, k50, clean - 1, k95)
        };
        let p99 = if k99 == k95 {
            p95
        } else {
            select_kth(arr, k95, clean - 1, k99)
        };
        *out.add(0) = min_v;                 // min
        *out.add(1) = p50;                   // p50 (median)
        *out.add(2) = p95;                   // p95
        *out.add(3) = p99;                   // p99
        *out.add(4) = max_v;                 // max
        *out.add(5) = sum / (clean as f64);  // mean
        clean as u32
    }
}
