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
unsafe fn rd_u16_le(ptr: *const u8, off: usize) -> u16 {
    unsafe {
        let p = ptr.add(off);
        u16::from_le_bytes([*p, *p.add(1)])
    }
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
        if *base != b'P'
            || *base.add(1) != b'P'
            || *base.add(2) != b'L'
            || (ver_byte != b'2' && ver_byte != b'3')
        {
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
            let total_len = rd_u16_le(base, r + 22) as usize;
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
/// 6=edge endpoint OOB or self-loop, 7=unsupported version, 8=v2/v3 extension misaligned or OOB.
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
        if version == 0 || version >= 4 {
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
        if version >= 2 || ext_off != 0 {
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
            let ext_end = match ext_off
                .checked_add(node_ext_bytes)
                .and_then(|v| v.checked_add(edge_ext_bytes))
            {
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

/// Validate a PPLS SKY130 die geometry header at `scratch_base()[0..24]` against total byte length `len`.
/// Returns 0 if valid, else: 1=too small (<24 B), 2=bad PPLS magic, 3=cell table OOB or overflow.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn validate_ppls(len: u32) -> u32 {
    let n = len as usize;
    if n < 24 {
        return 1;
    }
    unsafe {
        let base = scratch_base() as *const u8;
        if *base != b'P' || *base.add(1) != b'P' || *base.add(2) != b'L' || *base.add(3) != b'S' {
            return 2;
        }
        let cell_count = rd_u32_le(base, 8) as usize;
        let payload_bytes = match cell_count.checked_mul(28) {
            Some(v) => v,
            None => return 3,
        };
        let min_bytes = match 24usize.checked_add(payload_bytes) {
            Some(v) => v,
            None => return 3,
        };
        if n < min_bytes {
            return 3;
        }
        0
    }
}

/// Validate WebAssembly binary magic + version 1 (`\0asm\x01\0\0\0`) at `scratch_base()[0..8]`.
/// Returns 0 if valid, else: 1=too small (<8 B), 2=bad Wasm magic/version.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn validate_wasm_magic(len: u32) -> u32 {
    if len < 8 {
        return 1;
    }
    unsafe {
        let base = scratch_base() as *const u8;
        if *base != 0x00
            || *base.add(1) != 0x61
            || *base.add(2) != 0x73
            || *base.add(3) != 0x6d
            || *base.add(4) != 0x01
            || *base.add(5) != 0x00
            || *base.add(6) != 0x00
            || *base.add(7) != 0x00
        {
            return 2;
        }
        0
    }
}

/// Validate a split `PPLE v1` binary artifact sitting at `scratch_base()[0..len]`:
///   - `kind = 0`: rolling index (`engine.bin`): 64B header (with 32B chain_tip_sha256),
///     96B episode records, 32B MAP-Elites cells, UTF-8 string pool, 4B IEEE 802.3 CRC32 trailer.
///   - `kind = 1`: lazy epoch node shard (`engine-nodes-<epoch>.bin`): 64B header (with 32B shard_sha256),
///     48B node records, UTF-8 string pool, 4B IEEE 802.3 CRC32 trailer.
/// Returns 0 if valid, else:
///   1=too small (<68 B), 2=bad PPLE magic, 3=bad version/kind, 4=primary table misaligned/OOB,
///   5=cells table misaligned/OOB, 6=string pool/trailer size mismatch, 7=record ref/string OOB,
///   8=CRC32 trailer mismatch, 9=invalid UTF-8 string pool.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn validate_pple(len: u32) -> u32 {
    let n = len as usize;
    if n < 68 {
        return 1;
    }
    unsafe {
        let base = scratch_base() as *const u8;
        if *base != b'P' || *base.add(1) != b'P' || *base.add(2) != b'L' || *base.add(3) != b'E' {
            return 2;
        }
        let version = rd_u16_le(base, 4);
        let kind = rd_u16_le(base, 6);
        if version != 1 || kind > 1 {
            return 3;
        }

        // Verify 4-byte IEEE 802.3 CRC32 trailer over [0 .. n - 4]
        let payload_len = n - 4;
        let expected_crc = rd_u32_le(base, payload_len);
        let actual_crc = crc32(payload_len as u32, 0);
        if actual_crc != expected_crc {
            return 8;
        }

        if kind == 0 {
            let ep_count = rd_u32_le(base, 8) as usize;
            let cell_count = rd_u32_le(base, 12) as usize;
            let ep_off = rd_u32_le(base, 16) as usize;
            let cells_off = rd_u32_le(base, 20) as usize;
            let str_off = rd_u32_le(base, 24) as usize;
            let str_len = rd_u32_le(base, 28) as usize;

            if ep_count > 500_000 || cell_count > 250_000 {
                return 4;
            }
            let ep_bytes = match ep_count.checked_mul(96) {
                Some(v) => v,
                None => return 4,
            };
            let ep_end = match ep_off.checked_add(ep_bytes) {
                Some(v) => v,
                None => return 4,
            };
            if ep_off < 64 || (ep_off & 7) != 0 || ep_end > payload_len {
                return 4;
            }

            let cell_bytes = match cell_count.checked_mul(32) {
                Some(v) => v,
                None => return 5,
            };
            let cells_end = match cells_off.checked_add(cell_bytes) {
                Some(v) => v,
                None => return 5,
            };
            if cells_off < ep_end || (cells_off & 7) != 0 || cells_end > payload_len {
                return 5;
            }

            let str_end = match str_off.checked_add(str_len) {
                Some(v) => v,
                None => return 6,
            };
            if str_off < cells_end || str_end != payload_len {
                return 6;
            }

            if str_len > 0 {
                let pool = core::slice::from_raw_parts(base.add(str_off), str_len);
                if core::str::from_utf8(pool).is_err() {
                    return 9;
                }
            }

            let mut i = 0usize;
            while i < ep_count {
                let r = ep_off + i * 96;
                let s_off = rd_u32_le(base, r + 20) as usize;
                let s_len = rd_u16_le(base, r + 24) as usize;
                if s_off.saturating_add(s_len) > str_len {
                    return 7;
                }
                i += 1;
            }

            let mut c = 0usize;
            while c < cell_count {
                let r = cells_off + c * 32;
                let best_ep = rd_u32_le(base, r + 4) as usize;
                if ep_count == 0 || best_ep >= ep_count {
                    return 7;
                }
                let s_off = rd_u32_le(base, r + 16) as usize;
                let s_len = rd_u16_le(base, r + 20) as usize;
                if s_off.saturating_add(s_len) > str_len {
                    return 7;
                }
                c += 1;
            }
            0
        } else {
            // kind == 1: lazy epoch node shard (`engine-nodes-<epoch>.bin`)
            let node_count = rd_u32_le(base, 8) as usize;
            let nodes_off = rd_u32_le(base, 16) as usize;
            let str_off = rd_u32_le(base, 20) as usize;
            let str_len = rd_u32_le(base, 24) as usize;
            let reserved = rd_u32_le(base, 28);
            if reserved != 0 {
                return 3;
            }
            if node_count > 1_000_000 {
                return 4;
            }
            let node_bytes = match node_count.checked_mul(48) {
                Some(v) => v,
                None => return 4,
            };
            let nodes_end = match nodes_off.checked_add(node_bytes) {
                Some(v) => v,
                None => return 4,
            };
            if nodes_off < 64 || (nodes_off & 7) != 0 || nodes_end > payload_len {
                return 4;
            }
            let str_end = match str_off.checked_add(str_len) {
                Some(v) => v,
                None => return 6,
            };
            if str_off < nodes_end || str_end != payload_len {
                return 6;
            }
            if str_len > 0 {
                let pool = core::slice::from_raw_parts(base.add(str_off), str_len);
                if core::str::from_utf8(pool).is_err() {
                    return 9;
                }
            }
            let mut i = 0usize;
            while i < node_count {
                let r = nodes_off + i * 48;
                let s_off = rd_u32_le(base, r + 16) as usize;
                let s_len = rd_u16_le(base, r + 20) as usize;
                if s_off.saturating_add(s_len) > str_len {
                    return 7;
                }
                i += 1;
            }
            0
        }
    }
}

// Compile-time 256-entry IEEE 802.3 CRC32 byte LUT (1024 B .rodata, 3-4x faster than nibble LUT on 8 MiB R2 rollups).
const fn make_crc32_table() -> [u32; 256] {
    let mut table = [0u32; 256];
    let mut i = 0usize;
    while i < 256 {
        let mut c = i as u32;
        let mut k = 0;
        while k < 8 {
            if (c & 1) != 0 {
                c = 0xEDB8_8320 ^ (c >> 1);
            } else {
                c >>= 1;
            }
            k += 1;
        }
        table[i] = c;
        i += 1;
    }
    table
}

static CRC32_LUT: [u32; 256] = make_crc32_table();

/// Fast 4x-unrolled byte-LUT IEEE 802.3 CRC32 over `scratch_base()[0..len]`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn crc32(len: u32, seed: u32) -> u32 {
    unsafe {
        let base = scratch_base() as *const u8;
        let lut = CRC32_LUT.as_ptr();
        let mut crc = !seed;
        let mut i = 0usize;
        let n = len as usize;
        while i + 4 <= n {
            crc = *lut.add(((crc ^ (*base.add(i) as u32)) & 0xFF) as usize) ^ (crc >> 8);
            crc = *lut.add(((crc ^ (*base.add(i + 1) as u32)) & 0xFF) as usize) ^ (crc >> 8);
            crc = *lut.add(((crc ^ (*base.add(i + 2) as u32)) & 0xFF) as usize) ^ (crc >> 8);
            crc = *lut.add(((crc ^ (*base.add(i + 3) as u32)) & 0xFF) as usize) ^ (crc >> 8);
            i += 4;
        }
        while i < n {
            crc = *lut.add(((crc ^ (*base.add(i) as u32)) & 0xFF) as usize) ^ (crc >> 8);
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
        *out.add(0) = min_v;
        *out.add(1) = p50;
        *out.add(2) = p95;
        *out.add(3) = p99;
        *out.add(4) = max_v;
        *out.add(5) = sum / (clean as f64);
        clean as u32
    }
}

// ---------------------------------------------------------------------------
// Bare-Metal Deterministic Actor / Agent / Bot / Scanner Classifier (Zero Alloc)
// ---------------------------------------------------------------------------

const FLAG_WEBGPU: u16 = 1 << 0;
const FLAG_HAS_WEB_BOT_AUTH: u16 = 1 << 1;
const FLAG_WEBDRIVER: u16 = 1 << 2;
const FLAG_WEBMCP: u16 = 1 << 3;
const FLAG_HINT_WEBDRIVER: u16 = 1 << 4;
const FLAG_HINT_PLAYWRIGHT: u16 = 1 << 5;
const FLAG_HINT_PUPPETEER: u16 = 1 << 6;
const FLAG_HINT_PHANTOM: u16 = 1 << 7;
const FLAG_HINT_HEADLESS_UA: u16 = 1 << 8;
const FLAG_HINT_WEBMCP: u16 = 1 << 9;

const ACCESS_EDGE_HTTP: u16 = 2;
const ACCESS_MCP: u16 = 3;

const CLASS_HUMAN: u64 = 0;
const CLASS_AGENT: u64 = 1;
const CLASS_BOT: u64 = 2;

const KIND_NONE: u8 = 0;
const KIND_AI_AGENT: u8 = 1;
const KIND_AI_SEARCH: u8 = 2;
const KIND_AI_TRAINING: u8 = 3;
const KIND_MCP_CLIENT: u8 = 4;
const KIND_MARKDOWN_AGENT: u8 = 5;
const KIND_BROWSER_AGENT: u8 = 6;
const KIND_API_AGENT: u8 = 7;

const VENDOR_NONE: u8 = 0;
const VENDOR_ANTHROPIC: u8 = 1;
const VENDOR_OPENAI: u8 = 2;
const VENDOR_GOOGLE: u8 = 3;
const VENDOR_PERPLEXITY: u8 = 4;
const VENDOR_MISTRAL: u8 = 5;
const VENDOR_AMAZON: u8 = 6;
const VENDOR_MOONSHOT: u8 = 7;
const VENDOR_META: u8 = 8;
const VENDOR_DUCKDUCKGO: u8 = 9;
const VENDOR_FIRECRAWL: u8 = 10;
const VENDOR_MCP: u8 = 11;
const VENDOR_AGENTIC_BROWSER: u8 = 12;
const VENDOR_IDE_AGENT: u8 = 13;
const VENDOR_AI_SEARCH: u8 = 14;
const VENDOR_APPLE: u8 = 15;
const VENDOR_COHERE: u8 = 16;
const VENDOR_XAI: u8 = 17;
const VENDOR_DEEPSEEK: u8 = 18;
const VENDOR_BYTEDANCE: u8 = 19;
const VENDOR_COMMONCRAWL: u8 = 20;
const VENDOR_DIFFBOT: u8 = 21;
const VENDOR_WEB_BOT_AUTH: u8 = 22;
const VENDOR_CLOUDFLARE: u8 = 23;
const VENDOR_AGENT_HTTP: u8 = 24;
const VENDOR_CF_VERIFIED: u8 = 25;
const VENDOR_PROGRAMMATIC: u8 = 26;
const VENDOR_BROWSER_AGENT: u8 = 27;
const VENDOR_MICROSOFT: u8 = 28;

// Signal bitmask (packed into bits 32..55 of returned u64)
const SIG_SCANNER_PROBE: u32 = 1 << 0;
const SIG_UA_KNOWN_AGENT: u32 = 1 << 1;
const SIG_RFC9421: u32 = 1 << 2;
const SIG_MCP: u32 = 1 << 3;
const SIG_ACCEPT_MD: u32 = 1 << 4;
const SIG_CF_VERIFIED: u32 = 1 << 5;
const SIG_DISCOVERY_EP: u32 = 1 << 6;
const SIG_EDGE_DATA: u32 = 1 << 7;
const SIG_CAP_WEBMCP: u32 = 1 << 8;
const SIG_BROWSER_WEBDRIVER: u32 = 1 << 9;
const SIG_BOT_CLI: u32 = 1 << 10;
const SIG_BOT_HEADLESS: u32 = 1 << 11;
const SIG_BOT_PLAYWRIGHT: u32 = 1 << 12;
const SIG_BOT_PUPPETEER: u32 = 1 << 13;
const SIG_BOT_LIGHTHOUSE: u32 = 1 << 14;
const SIG_BOT_GOOGLEBOT: u32 = 1 << 15;
const SIG_BOT_BINGBOT: u32 = 1 << 16;
const SIG_BOT_PATTERN: u32 = 1 << 17;
const SIG_BOT_GPU: u32 = 1 << 18;
const SIG_BOT_ASN: u32 = 1 << 19;

struct AgentSigRule {
    pat: &'static [u8],
    word_bounded: bool,
    sig_idx: u8,
    vendor_idx: u8,
    kind_idx: u8,
}

// Compile-time rule table (exact 38 KNOWN_AGENT_SIGNATURES in priority order); packed into flat .rodata blob below.
const AGENT_SIG_RULES_SRC: &[AgentSigRule] = &[
    // Interactive user-driven AI agents (1..=19)
    AgentSigRule { pat: b"claude-user", word_bounded: false, sig_idx: 1, vendor_idx: VENDOR_ANTHROPIC, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"claudecode", word_bounded: false, sig_idx: 2, vendor_idx: VENDOR_ANTHROPIC, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"claude-code", word_bounded: false, sig_idx: 2, vendor_idx: VENDOR_ANTHROPIC, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"chatgpt-user", word_bounded: false, sig_idx: 3, vendor_idx: VENDOR_OPENAI, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"openai-operator", word_bounded: false, sig_idx: 4, vendor_idx: VENDOR_OPENAI, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"chatgpt-operator", word_bounded: false, sig_idx: 4, vendor_idx: VENDOR_OPENAI, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"codex", word_bounded: true, sig_idx: 5, vendor_idx: VENDOR_OPENAI, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"antigravity", word_bounded: false, sig_idx: 6, vendor_idx: VENDOR_GOOGLE, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"google-agent", word_bounded: false, sig_idx: 7, vendor_idx: VENDOR_GOOGLE, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"google-notebooklm", word_bounded: false, sig_idx: 8, vendor_idx: VENDOR_GOOGLE, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"google-gemininotebook", word_bounded: false, sig_idx: 8, vendor_idx: VENDOR_GOOGLE, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"gemini-deep-research", word_bounded: false, sig_idx: 9, vendor_idx: VENDOR_GOOGLE, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"google-gemini", word_bounded: false, sig_idx: 9, vendor_idx: VENDOR_GOOGLE, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"perplexity-user", word_bounded: false, sig_idx: 10, vendor_idx: VENDOR_PERPLEXITY, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"mistralai-user", word_bounded: false, sig_idx: 11, vendor_idx: VENDOR_MISTRAL, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"amzn-user", word_bounded: false, sig_idx: 12, vendor_idx: VENDOR_AMAZON, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"kimi-user", word_bounded: false, sig_idx: 13, vendor_idx: VENDOR_MOONSHOT, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"meta-externalfetcher", word_bounded: false, sig_idx: 14, vendor_idx: VENDOR_META, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"duckassistbot", word_bounded: false, sig_idx: 15, vendor_idx: VENDOR_DUCKDUCKGO, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"firecrawlagent", word_bounded: false, sig_idx: 16, vendor_idx: VENDOR_FIRECRAWL, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"firecrawl", word_bounded: false, sig_idx: 16, vendor_idx: VENDOR_FIRECRAWL, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"modelcontextprotocol", word_bounded: false, sig_idx: 17, vendor_idx: VENDOR_MCP, kind_idx: KIND_MCP_CLIENT },
    AgentSigRule { pat: b"mcp-client", word_bounded: false, sig_idx: 17, vendor_idx: VENDOR_MCP, kind_idx: KIND_MCP_CLIENT },
    AgentSigRule { pat: b"mcp-remote", word_bounded: false, sig_idx: 17, vendor_idx: VENDOR_MCP, kind_idx: KIND_MCP_CLIENT },
    AgentSigRule { pat: b"mcp-inspector", word_bounded: false, sig_idx: 17, vendor_idx: VENDOR_MCP, kind_idx: KIND_MCP_CLIENT },
    AgentSigRule { pat: b"browseruse", word_bounded: false, sig_idx: 18, vendor_idx: VENDOR_AGENTIC_BROWSER, kind_idx: KIND_BROWSER_AGENT },
    AgentSigRule { pat: b"browser-use", word_bounded: false, sig_idx: 18, vendor_idx: VENDOR_AGENTIC_BROWSER, kind_idx: KIND_BROWSER_AGENT },
    AgentSigRule { pat: b"stagehand", word_bounded: false, sig_idx: 18, vendor_idx: VENDOR_AGENTIC_BROWSER, kind_idx: KIND_BROWSER_AGENT },
    AgentSigRule { pat: b"skyvern", word_bounded: false, sig_idx: 18, vendor_idx: VENDOR_AGENTIC_BROWSER, kind_idx: KIND_BROWSER_AGENT },
    AgentSigRule { pat: b"cursor", word_bounded: true, sig_idx: 19, vendor_idx: VENDOR_IDE_AGENT, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"windsurf", word_bounded: true, sig_idx: 19, vendor_idx: VENDOR_IDE_AGENT, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"devin", word_bounded: true, sig_idx: 19, vendor_idx: VENDOR_IDE_AGENT, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"cline", word_bounded: true, sig_idx: 19, vendor_idx: VENDOR_IDE_AGENT, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"aider", word_bounded: true, sig_idx: 19, vendor_idx: VENDOR_IDE_AGENT, kind_idx: KIND_AI_AGENT },
    AgentSigRule { pat: b"openclaw", word_bounded: true, sig_idx: 19, vendor_idx: VENDOR_IDE_AGENT, kind_idx: KIND_AI_AGENT },
    // AI search & retrieval agents (20..=24)
    AgentSigRule { pat: b"oai-searchbot", word_bounded: false, sig_idx: 20, vendor_idx: VENDOR_OPENAI, kind_idx: KIND_AI_SEARCH },
    AgentSigRule { pat: b"claude-searchbot", word_bounded: false, sig_idx: 21, vendor_idx: VENDOR_ANTHROPIC, kind_idx: KIND_AI_SEARCH },
    AgentSigRule { pat: b"perplexitybot", word_bounded: false, sig_idx: 22, vendor_idx: VENDOR_PERPLEXITY, kind_idx: KIND_AI_SEARCH },
    AgentSigRule { pat: b"google-cloudvertexbot", word_bounded: false, sig_idx: 23, vendor_idx: VENDOR_GOOGLE, kind_idx: KIND_AI_SEARCH },
    AgentSigRule { pat: b"exabot", word_bounded: false, sig_idx: 24, vendor_idx: VENDOR_AI_SEARCH, kind_idx: KIND_AI_SEARCH },
    AgentSigRule { pat: b"tavily", word_bounded: false, sig_idx: 24, vendor_idx: VENDOR_AI_SEARCH, kind_idx: KIND_AI_SEARCH },
    AgentSigRule { pat: b"jina", word_bounded: false, sig_idx: 24, vendor_idx: VENDOR_AI_SEARCH, kind_idx: KIND_AI_SEARCH },
    AgentSigRule { pat: b"youbot", word_bounded: false, sig_idx: 24, vendor_idx: VENDOR_AI_SEARCH, kind_idx: KIND_AI_SEARCH },
    AgentSigRule { pat: b"langchain", word_bounded: false, sig_idx: 24, vendor_idx: VENDOR_AI_SEARCH, kind_idx: KIND_AI_SEARCH },
    AgentSigRule { pat: b"llamaindex", word_bounded: false, sig_idx: 24, vendor_idx: VENDOR_AI_SEARCH, kind_idx: KIND_AI_SEARCH },
    // AI training & foundation-model crawlers (25..=38)
    AgentSigRule { pat: b"claudebot", word_bounded: false, sig_idx: 25, vendor_idx: VENDOR_ANTHROPIC, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"claude-web", word_bounded: false, sig_idx: 25, vendor_idx: VENDOR_ANTHROPIC, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"anthropic-ai", word_bounded: false, sig_idx: 25, vendor_idx: VENDOR_ANTHROPIC, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"gptbot", word_bounded: false, sig_idx: 26, vendor_idx: VENDOR_OPENAI, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"google-extended", word_bounded: false, sig_idx: 27, vendor_idx: VENDOR_GOOGLE, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"applebot-extended", word_bounded: false, sig_idx: 28, vendor_idx: VENDOR_APPLE, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"mistralai-training", word_bounded: false, sig_idx: 29, vendor_idx: VENDOR_MISTRAL, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"meta-externalagent", word_bounded: false, sig_idx: 30, vendor_idx: VENDOR_META, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"amazonbot", word_bounded: false, sig_idx: 31, vendor_idx: VENDOR_AMAZON, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"cohere-ai", word_bounded: false, sig_idx: 32, vendor_idx: VENDOR_COHERE, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"grokbot", word_bounded: false, sig_idx: 33, vendor_idx: VENDOR_XAI, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"xai-bot", word_bounded: false, sig_idx: 33, vendor_idx: VENDOR_XAI, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"xai-", word_bounded: false, sig_idx: 33, vendor_idx: VENDOR_XAI, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"deepseek", word_bounded: false, sig_idx: 34, vendor_idx: VENDOR_DEEPSEEK, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"kimibot", word_bounded: false, sig_idx: 35, vendor_idx: VENDOR_MOONSHOT, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"bytespider", word_bounded: false, sig_idx: 36, vendor_idx: VENDOR_BYTEDANCE, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"ccbot", word_bounded: false, sig_idx: 37, vendor_idx: VENDOR_COMMONCRAWL, kind_idx: KIND_AI_TRAINING },
    AgentSigRule { pat: b"diffbot", word_bounded: false, sig_idx: 38, vendor_idx: VENDOR_DIFFBOT, kind_idx: KIND_AI_TRAINING },
];

const fn agent_blob_len(rules: &[AgentSigRule]) -> usize {
    let mut sum = 0usize;
    let mut i = 0usize;
    while i < rules.len() {
        sum += 4 + rules[i].pat.len();
        i += 1;
    }
    sum
}

const AGENT_BLOB_SIZE: usize = agent_blob_len(AGENT_SIG_RULES_SRC);

const fn pack_agent_blob(rules: &[AgentSigRule]) -> [u8; AGENT_BLOB_SIZE] {
    let mut out = [0u8; AGENT_BLOB_SIZE];
    let mut pos = 0usize;
    let mut i = 0usize;
    while i < rules.len() {
        let r = &rules[i];
        out[pos] = r.pat.len() as u8;
        out[pos + 1] = r.sig_idx;
        out[pos + 2] = r.vendor_idx;
        out[pos + 3] = (r.kind_idx & 0x7F) | if r.word_bounded { 0x80 } else { 0 };
        pos += 4;
        let mut j = 0usize;
        while j < r.pat.len() {
            out[pos] = r.pat[j];
            pos += 1;
            j += 1;
        }
        i += 1;
    }
    out
}

static AGENT_RULES_BLOB: [u8; AGENT_BLOB_SIZE] = pack_agent_blob(AGENT_SIG_RULES_SRC);

// Zero-pointer NUL-delimited pattern tables in .rodata
const CLI_CLIENTS_BLOB: &[u8] = concat!(
    "curl\0wget\0python-httpx\0python-requests\0aiohttp\0urllib\0",
    "go-http-client\0node-fetch\0undici\0axios\0reqwest\0bun\0deno\0httpie\0powershell\0"
)
.as_bytes();

const SCANNER_SUBSTRS_BLOB: &[u8] = concat!(
    "/.ssh/\0/.env\0/.git/\0/.svn/\0/.npmrc\0/.vscode/\0/.bash_history\0",
    ".php\0.sql\0.tfstate\0.bak\0zzcanary-\0/wp-admin\0/wp-login\0/xmlrpc\0/phpinfo\0",
    "/actuator/\0/storage/logs/\0/docker-compose\0/secrets.json\0/server.key\0",
    "/backup.zip\0/backup.tar\0/dump.sql\0/config.xml\0/config.php\0/config.json\0",
    "/js/env.js\0/.aws/\0/.htaccess\0/.htpasswd\0/etc/passwd\0/../\0"
)
.as_bytes();

const SCANNER_ENDS_BLOB: &[u8] = b"/.ssh\0/.git\0/.svn\0/.vscode\0/actuator\0/.aws\0";

const BOT_UA_BLOB: &[u8] = concat!(
    "headlesschrome\0playwright\0puppeteer\0selenium\0phantomjs\0crawler\0spider\0",
    "lighthouse\0pagespeed\0curl/\0wget/\0python-requests\0python-httpx\0aiohttp\0",
    "go-http-client\0node-fetch\0undici\0axios/\0reqwest/\0gtmetrix\0pingdom\0",
    "uptimerobot\0statuscake\0datadog\0checkly\0"
)
.as_bytes();

const BOT_GPU_BLOB: &[u8] =
    b"swiftshader\0llvmpipe\0mesa offscreen\0microsoft basic render driver\0";

const DEDICATED_DC_BLOB: &[u8] = concat!(
    "collyer quay\0aceville\0tencent\0meta platforms\0amazon data services\0",
    "digitalocean\0hetzner\0ovh\0linode\0alibaba\0bytedance\0huawei cloud\0vultr\0choopa\0"
)
.as_bytes();

const DISCOVERY_PREFIX_BLOB: &[u8] = concat!(
    "/llms.txt\0/llms-full.txt\0/agent-prompt.txt\0/server.json\0/ai.txt\0/openapi.json\0/sitemap.xml\0",
    "/ro-crate-metadata.json\0/datasets.json\0/feed.xml\0/citation.cff\0/formalization.yaml\0",
    "/.well-known/mcp\0/.well-known/agent-skills\0/.well-known/api-catalog\0",
    "/.well-known/agent.json\0/.well-known/agent-card.json\0/.well-known/search\0",
    "/.well-known/graph\0/.well-known/ai.txt\0/.well-known/tdmrep.json\0"
)
.as_bytes();

const LIVE_DATA_JSON_STEMS: &[u8] = concat!(
    "meta\0epistemic-manifest\0soc\0metal-status\0noetheron-fixtures\0lean-os\0forge-status\0",
    "proofs\0tags\0env-manifest\0grad-frontier\0citation-lock\0chronicle\0history\0changes\0",
    "control-cert\0phase2-controllers\0tours\0lab\0lab-pi\0lab-quest\0lab-silicon\0lab-sweep\0",
    "lab-zeta\0lab-v2\0lab-omnibus\0lab-campaigns\0engine\0"
)
.as_bytes();

const LIVE_DATA_OTHER_BLOB: &[u8] = concat!(
    "/rlvr-dossiers.jsonl\0/engine.bin\0/physproof.bin\0/vendor.bin\0/graph.bin\0",
    "/pci-simplex.bin\0/soc-die.bin\0"
)
.as_bytes();

const MACHINE_ACCEPT_BLOB: &[u8] = concat!(
    "application/json\0application/ld+json\0application/atom+xml\0",
    "application/x-ndjson\0application/x-protobuf\0application/yaml\0text/yaml\0"
)
.as_bytes();

#[inline(always)]
unsafe fn ascii_lowercase_inplace(ptr: *mut u8, len: usize) {
    #[cfg(target_feature = "simd128")]
    {
        use core::arch::wasm32::{
            u8x16_ge, u8x16_le, u8x16_splat, v128, v128_and, v128_load, v128_or, v128_store,
        };
        let v_a = u8x16_splat(b'A');
        let v_z = u8x16_splat(b'Z');
        let v_bit = u8x16_splat(0x20);
        let mut i = 0usize;
        while i + 16 <= len {
            let p = unsafe { ptr.add(i) } as *mut v128;
            let v = unsafe { v128_load(p) };
            let mask = v128_and(u8x16_ge(v, v_a), u8x16_le(v, v_z));
            let lower = v128_or(v, v128_and(mask, v_bit));
            unsafe { v128_store(p, lower) };
            i += 16;
        }
        while i < len {
            let p = unsafe { ptr.add(i) };
            let b = unsafe { *p };
            if b.is_ascii_uppercase() {
                unsafe { *p = b | 0x20 };
            }
            i += 1;
        }
        return;
    }
    #[cfg(not(target_feature = "simd128"))]
    {
        let mut i = 0usize;
        while i < len {
            let p = unsafe { ptr.add(i) };
            let b = unsafe { *p };
            if b.is_ascii_uppercase() {
                unsafe { *p = b | 0x20 };
            }
            i += 1;
        }
    }
}

#[inline(always)]
fn is_word(b: u8) -> bool {
    b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_'
}

#[inline(always)]
fn is_slug_char(b: u8) -> bool {
    b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_' || b == b'-'
}

#[inline(never)]
fn find_bytes(hay: &[u8], needle: &[u8], word_mode: u8) -> usize {
    // word_mode: 0 = substring, 1 = \bneedle\b, 2 = needle\b
    let nlen = needle.len();
    let hlen = hay.len();
    if nlen == 0 || nlen > hlen {
        return usize::MAX;
    }
    let hp = hay.as_ptr();
    let np = needle.as_ptr();
    let first = unsafe { *np };
    let last = hlen - nlen;
    let mut i = 0usize;
    while i <= last {
        if unsafe { *hp.add(i) } == first {
            let left_ok = word_mode != 1 || i == 0 || !is_word(unsafe { *hp.add(i - 1) });
            let end = i + nlen;
            let right_ok = word_mode == 0 || end == hlen || !is_word(unsafe { *hp.add(end) });
            if left_ok && right_ok {
                let mut j = 1usize;
                while j < nlen && unsafe { *hp.add(i + j) == *np.add(j) } {
                    j += 1;
                }
                if j == nlen {
                    return i;
                }
            }
        }
        i += 1;
    }
    usize::MAX
}

#[inline(always)]
fn contains_bytes(hay: &[u8], needle: &[u8]) -> bool {
    find_bytes(hay, needle, 0) != usize::MAX
}

#[inline(always)]
fn contains_word(hay: &[u8], needle: &[u8]) -> bool {
    find_bytes(hay, needle, 1) != usize::MAX
}

#[inline(never)]
fn eq_bytes(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let ap = a.as_ptr();
    let bp = b.as_ptr();
    let mut i = 0usize;
    while i < a.len() {
        if unsafe { *ap.add(i) != *bp.add(i) } {
            return false;
        }
        i += 1;
    }
    true
}

#[inline(never)]
fn starts_with(hay: &[u8], prefix: &[u8]) -> bool {
    if prefix.len() > hay.len() {
        return false;
    }
    eq_bytes(unsafe { hay.get_unchecked(..prefix.len()) }, prefix)
}

#[inline(never)]
fn ends_with(hay: &[u8], suffix: &[u8]) -> bool {
    if suffix.len() > hay.len() {
        return false;
    }
    eq_bytes(unsafe { hay.get_unchecked(hay.len() - suffix.len()..) }, suffix)
}

#[inline(never)]
fn match_nul_blob(hay: &[u8], blob: &[u8], mode: u8) -> bool {
    // mode: 0 = contains, 1 = ends_with, 2 = starts_with, 3 = exact_eq, 4 = contains_word
    if hay.is_empty() {
        return false;
    }
    let bp = blob.as_ptr();
    let blen = blob.len();
    let mut start = 0usize;
    let mut i = 0usize;
    while i < blen {
        if unsafe { *bp.add(i) } == 0 {
            let seg = unsafe { core::slice::from_raw_parts(bp.add(start), i - start) };
            let hit = match mode {
                0 => contains_bytes(hay, seg),
                1 => ends_with(hay, seg),
                2 => starts_with(hay, seg),
                4 => contains_word(hay, seg),
                _ => eq_bytes(hay, seg),
            };
            if hit {
                return true;
            }
            start = i + 1;
        }
        i += 1;
    }
    false
}

#[inline(never)]
fn trim_slice(s: &[u8], strip_quotes: bool) -> &[u8] {
    let mut lo = 0usize;
    let mut hi = s.len();
    let p = s.as_ptr();
    while lo < hi {
        let b = unsafe { *p.add(lo) };
        if b.is_ascii_whitespace() || (strip_quotes && (b == b'"' || b == b'\'')) {
            lo += 1;
        } else {
            break;
        }
    }
    while hi > lo {
        let b = unsafe { *p.add(hi - 1) };
        if b.is_ascii_whitespace() || (strip_quotes && (b == b'"' || b == b'\'')) {
            hi -= 1;
        } else {
            break;
        }
    }
    unsafe { core::slice::from_raw_parts(p.add(lo), hi - lo) }
}

fn is_scanner_probe_path(path: &[u8]) -> bool {
    let mut end = path.len();
    let mut i = 0usize;
    while i < path.len() {
        let b = unsafe { *path.as_ptr().add(i) };
        if b == b'?' || b == b'#' {
            end = i;
            break;
        }
        i += 1;
    }
    let p = unsafe { core::slice::from_raw_parts(path.as_ptr(), end) };
    match_nul_blob(p, SCANNER_SUBSTRS_BLOB, 0) || match_nul_blob(p, SCANNER_ENDS_BLOB, 1)
}

fn is_agent_discovery_path(path: &[u8]) -> bool {
    if match_nul_blob(path, DISCOVERY_PREFIX_BLOB, 2) {
        return true;
    }
    if starts_with(path, b"/mcp") {
        return path.len() == 4
            || unsafe { *path.as_ptr().add(4) } == b'/'
            || !is_word(unsafe { *path.as_ptr().add(4) });
    }
    false
}

fn is_valid_slug_segment(seg: &[u8]) -> bool {
    if seg.is_empty() {
        return false;
    }
    let mut i = 0usize;
    while i < seg.len() {
        if !is_slug_char(unsafe { *seg.as_ptr().add(i) }) {
            return false;
        }
        i += 1;
    }
    true
}

fn is_live_data_path(path: &[u8]) -> bool {
    if path.len() > 6
        && unsafe { *path.as_ptr() } == b'/'
        && ends_with(path, b".json")
        && match_nul_blob(unsafe { path.get_unchecked(1..path.len() - 5) }, LIVE_DATA_JSON_STEMS, 3)
    {
        return true;
    }
    if match_nul_blob(path, LIVE_DATA_OTHER_BLOB, 3) {
        return true;
    }
    if starts_with(path, b"/dossier-") && ends_with(path, b".json") && path.len() > 14 {
        if is_valid_slug_segment(unsafe { path.get_unchecked(9..path.len() - 5) }) {
            return true;
        }
    }
    if starts_with(path, b"/proof-") && ends_with(path, b".ndjson.gz") && path.len() > 17 {
        if is_valid_slug_segment(unsafe { path.get_unchecked(7..path.len() - 10) }) {
            return true;
        }
    }
    if starts_with(path, b"/engine-nodes-") && ends_with(path, b".bin") && path.len() > 18 {
        let seg = unsafe { path.get_unchecked(14..path.len() - 4) };
        let mut ok_digits = !seg.is_empty();
        let mut di = 0usize;
        while di < seg.len() {
            let ch = unsafe { *seg.get_unchecked(di) };
            if !(ch >= b'0' && ch <= b'9') {
                ok_digits = false;
                break;
            }
            di += 1;
        }
        if ok_digits {
            return true;
        }
    }
    // ^\/*\?(?:log=|format=(?:md|markdown|json)\b)
    let mut p = 0usize;
    while p < path.len() && unsafe { *path.as_ptr().add(p) } == b'/' {
        p += 1;
    }
    if p < path.len() && unsafe { *path.as_ptr().add(p) } == b'?' {
        let q = unsafe { path.get_unchecked(p + 1..) };
        if starts_with(q, b"log=") || starts_with(q, b"src=") || starts_with(q, b"src&") {
            return true;
        }
        if starts_with(q, b"format=md") && (q.len() == 9 || !is_word(unsafe { *q.as_ptr().add(9) })) {
            return true;
        }
        if starts_with(q, b"format=markdown")
            && (q.len() == 15 || !is_word(unsafe { *q.as_ptr().add(15) }))
        {
            return true;
        }
        if starts_with(q, b"format=json")
            && (q.len() == 11 || !is_word(unsafe { *q.as_ptr().add(11) }))
        {
            return true;
        }
    }
    false
}

fn find_cli_client(combined_ua: &[u8]) -> u8 {
    let bp = CLI_CLIENTS_BLOB.as_ptr();
    let blen = CLI_CLIENTS_BLOB.len();
    let mut best_pos = usize::MAX;
    let mut best_idx = 0u8;
    let mut idx = 1u8;
    let mut start = 0usize;
    let mut i = 0usize;
    while i < blen {
        if unsafe { *bp.add(i) } == 0 {
            let seg = unsafe { core::slice::from_raw_parts(bp.add(start), i - start) };
            let pos = find_bytes(combined_ua, seg, 1);
            if pos < best_pos {
                best_pos = pos;
                best_idx = idx;
            }
            idx += 1;
            start = i + 1;
        }
        i += 1;
    }
    best_idx
}

#[inline(always)]
fn is_bot_ua(s: &[u8]) -> bool {
    !s.is_empty() && (find_bytes(s, b"bot", 2) != usize::MAX || match_nul_blob(s, BOT_UA_BLOB, 0))
}

#[inline(always)]
fn pack_actor_result(
    actor_class: u64,
    is_bot: bool,
    verified: bool,
    is_scanner: bool,
    kind_idx: u8,
    name_code: u8,
    vendor_idx: u8,
    cli_idx: u8,
    matched_sig_idx: u8,
    signal_flags: u32,
) -> u64 {
    (actor_class & 0x3)
        | ((is_bot as u64) << 2)
        | ((verified as u64) << 3)
        | ((is_scanner as u64) << 4)
        | (((kind_idx as u64) & 0x7) << 5)
        | (((name_code as u64) & 0x7F) << 8)
        | (((vendor_idx as u64) & 0x1F) << 15)
        | (((cli_idx as u64) & 0x1F) << 20)
        | (((matched_sig_idx as u64) & 0x3F) << 25)
        | (((signal_flags as u64) & 0x00FF_FFFF) << 32)
}

/// Deterministic zero-alloc actor/agent/bot/scanner classifier running natively in Cloudflare Edge Wasm.
///
/// Binary input at `buf_ptr[0..buf_len]` (typically obtained via `scratch_ptr`):
/// - 24-byte header (12 x u16 LE):
///   `[flags, browser_len, ua_len, accept_len, sig_agent_len, mcp_proto_len, verified_cat_len, path_len, gpu_len, as_org_len, 0, 0]`
/// - Payload at offset 24:
///   `browser | 0x20 | ua | accept | sig_agent | mcp_proto | verified_cat | path | gpu | as_org`
///   (payload bytes are ASCII-lowercased in place using SIMD128 when enabled).
///
/// Packed u64 return bit layout:
/// - bits 0..2:   actor_class (0=human, 1=agent, 2=bot)
/// - bit  2:      is_bot
/// - bit  3:      agent_verified
/// - bit  4:      is_scanner_probe
/// - bits 5..8:   kind_idx (0..7)
/// - bits 8..15:  name_code (0..127; 1..=38 = KNOWN_AGENT_SIGNATURES, 40..=61 = dynamic/fallback)
/// - bits 15..20: vendor_idx (0..31)
/// - bits 20..25: cli_idx (0..15)
/// - bits 25..31: matched_sig_idx (0..38)
/// - bits 32..56: signal_flags (24-bit bitmask)
#[unsafe(no_mangle)]
pub unsafe extern "C" fn classify_actor(buf_ptr: u32, buf_len: u32) -> u64 {
    let total_len = buf_len as usize;
    if buf_ptr == 0 || total_len < 25 {
        return 0;
    }
    unsafe {
        let base = buf_ptr as *mut u8;
        let flags = rd_u16_le(base, 0);
        let browser_len = rd_u16_le(base, 2) as usize;
        let ua_len = rd_u16_le(base, 4) as usize;
        let accept_len = rd_u16_le(base, 6) as usize;
        let sig_agent_len = rd_u16_le(base, 8) as usize;
        let mcp_proto_len = rd_u16_le(base, 10) as usize;
        let verified_cat_len = rd_u16_le(base, 12) as usize;
        let path_len = rd_u16_le(base, 14) as usize;
        let gpu_len = rd_u16_le(base, 16) as usize;
        let as_org_len = rd_u16_le(base, 18) as usize;

        let payload_len = browser_len
            .saturating_add(1)
            .saturating_add(ua_len)
            .saturating_add(accept_len)
            .saturating_add(sig_agent_len)
            .saturating_add(mcp_proto_len)
            .saturating_add(verified_cat_len)
            .saturating_add(path_len)
            .saturating_add(gpu_len)
            .saturating_add(as_org_len);
        if 24usize.saturating_add(payload_len) > total_len {
            return 0;
        }

        let p = base.add(24);
        ascii_lowercase_inplace(p, payload_len);

        let mut off = 0usize;
        let browser = core::slice::from_raw_parts(p.add(off), browser_len);
        let combined_ua = core::slice::from_raw_parts(p.add(off), browser_len + 1 + ua_len);
        off += browser_len + 1;
        let ua = core::slice::from_raw_parts(p.add(off), ua_len);
        off += ua_len;
        let accept = core::slice::from_raw_parts(p.add(off), accept_len);
        off += accept_len;
        let sig_agent = trim_slice(core::slice::from_raw_parts(p.add(off), sig_agent_len), false);
        off += sig_agent_len;
        let mcp_proto = trim_slice(core::slice::from_raw_parts(p.add(off), mcp_proto_len), false);
        off += mcp_proto_len;
        let verified_cat = trim_slice(core::slice::from_raw_parts(p.add(off), verified_cat_len), false);
        off += verified_cat_len;
        let path = core::slice::from_raw_parts(p.add(off), path_len);
        off += path_len;
        let gpu = core::slice::from_raw_parts(p.add(off), gpu_len);
        off += gpu_len;
        let as_org = core::slice::from_raw_parts(p.add(off), as_org_len);

        // 0. Hard vulnerability-scanner trap-path firewall: NEVER classify scanner probes as agent/mcp-client.
        if is_scanner_probe_path(path) {
            return pack_actor_result(
                CLASS_BOT,
                true,
                false,
                true,
                KIND_NONE,
                0,
                VENDOR_NONE,
                0,
                0,
                SIG_SCANNER_PROBE,
            );
        }

        let access_mode = (flags >> 10) & 0x7;
        let cli_idx = find_cli_client(combined_ua);

        let mut actor_class = CLASS_HUMAN;
        let mut name_code: u8 = 0;
        let mut vendor_idx: u8 = VENDOR_NONE;
        let mut kind_idx: u8 = KIND_NONE;
        let mut verified = false;
        let mut matched_sig_idx: u8 = 0;
        let mut signals: u32 = 0;

        // 1. Named AI Agent / AI Search / AI Training UA signatures (exact 1..=38 priority order)
        let rbp = AGENT_RULES_BLOB.as_ptr();
        let mut rpos = 0usize;
        while rpos < AGENT_BLOB_SIZE {
            let plen = *rbp.add(rpos) as usize;
            let s_idx = *rbp.add(rpos + 1);
            let v_idx = *rbp.add(rpos + 2);
            let kw = *rbp.add(rpos + 3);
            let pat = core::slice::from_raw_parts(rbp.add(rpos + 4), plen);
            rpos += 4 + plen;
            let wmode = if (kw & 0x80) != 0 { 1 } else { 0 };
            if find_bytes(combined_ua, pat, wmode) != usize::MAX {
                actor_class = CLASS_AGENT;
                name_code = s_idx;
                matched_sig_idx = s_idx;
                vendor_idx = v_idx;
                kind_idx = kw & 0x7F;
                signals |= SIG_UA_KNOWN_AGENT;
                break;
            }
        }

        // 2. RFC 9421 Web Bot Auth (Signature-Agent)
        if !sig_agent.is_empty() || (flags & FLAG_HAS_WEB_BOT_AUTH) != 0 {
            actor_class = CLASS_AGENT;
            verified = true;
            signals |= SIG_RFC9421;
            if name_code == 0 {
                let clean = trim_slice(sig_agent, true);
                if clean.is_empty() {
                    name_code = 46;
                    vendor_idx = VENDOR_WEB_BOT_AUTH;
                } else if contains_bytes(clean, b"openai") || contains_bytes(clean, b"chatgpt") {
                    name_code = 40;
                    vendor_idx = VENDOR_OPENAI;
                } else if contains_bytes(clean, b"anthropic") || contains_bytes(clean, b"claude") {
                    name_code = 41;
                    vendor_idx = VENDOR_ANTHROPIC;
                } else if contains_bytes(clean, b"google") || contains_bytes(clean, b"gemini") {
                    name_code = 42;
                    vendor_idx = VENDOR_GOOGLE;
                } else if contains_bytes(clean, b"perplexity") {
                    name_code = 43;
                    vendor_idx = VENDOR_PERPLEXITY;
                } else if contains_bytes(clean, b"cloudflare") {
                    name_code = 44;
                    vendor_idx = VENDOR_CLOUDFLARE;
                } else {
                    name_code = 45;
                    vendor_idx = VENDOR_WEB_BOT_AUTH;
                }
            }
            if kind_idx == KIND_NONE {
                kind_idx = KIND_AI_AGENT;
            }
        }

        // 3. MCP protocol signal
        if !mcp_proto.is_empty() || access_mode == ACCESS_MCP {
            actor_class = CLASS_AGENT;
            kind_idx = KIND_MCP_CLIENT;
            signals |= SIG_MCP;
            if name_code == 0 {
                name_code = 47;
                vendor_idx = VENDOR_MCP;
            }
        }

        // 4. Markdown for Agents negotiation (Accept: text/markdown)
        if contains_word(accept, b"text/markdown") {
            actor_class = CLASS_AGENT;
            signals |= SIG_ACCEPT_MD;
            if kind_idx == KIND_NONE {
                kind_idx = KIND_MARKDOWN_AGENT;
            }
            if name_code == 0 {
                name_code = 48;
                vendor_idx = VENDOR_AGENT_HTTP;
            }
        }

        // 5. Cloudflare verifiedBotCategory
        if !verified_cat.is_empty() {
            signals |= SIG_CF_VERIFIED;
            if contains_bytes(verified_cat, b"ai")
                || contains_bytes(verified_cat, b"agent")
                || contains_bytes(verified_cat, b"assistant")
                || contains_bytes(verified_cat, b"llm")
            {
                actor_class = CLASS_AGENT;
                verified = true;
                if kind_idx == KIND_NONE {
                    kind_idx = if contains_bytes(verified_cat, b"train") {
                        KIND_AI_TRAINING
                    } else if contains_bytes(verified_cat, b"search") {
                        KIND_AI_SEARCH
                    } else {
                        KIND_AI_AGENT
                    };
                }
                if name_code == 0 {
                    name_code = 49;
                    vendor_idx = VENDOR_CF_VERIFIED;
                }
            }
        }

        // 6. Agent discovery paths (/llms.txt, /.well-known/mcp*, etc.)
        if is_agent_discovery_path(path) {
            actor_class = CLASS_AGENT;
            signals |= SIG_DISCOVERY_EP;
            if kind_idx == KIND_NONE {
                kind_idx = KIND_AI_AGENT;
            }
            if name_code == 0 {
                name_code = 50;
                vendor_idx = VENDOR_AGENT_HTTP;
            }
        }

        // 7. Direct non-JS edge programmatic reads of live feeds / Silicon / OS / Lean data
        if access_mode == ACCESS_EDGE_HTTP && is_live_data_path(path) {
            let wants_machine = cli_idx != 0 || match_nul_blob(accept, MACHINE_ACCEPT_BLOB, 4);
            if wants_machine && actor_class == CLASS_HUMAN {
                actor_class = CLASS_AGENT;
                kind_idx = KIND_API_AGENT;
                name_code = 51;
                vendor_idx = VENDOR_PROGRAMMATIC;
            }
            signals |= SIG_EDGE_DATA;
        }

        // 8. Browser WebMCP / automation hints
        let has_webmcp = (flags & (FLAG_WEBMCP | FLAG_HINT_WEBMCP)) != 0;
        let has_auto = (flags
            & (FLAG_WEBDRIVER
                | FLAG_HINT_WEBDRIVER
                | FLAG_HINT_PLAYWRIGHT
                | FLAG_HINT_PUPPETEER
                | FLAG_HINT_PHANTOM
                | FLAG_HINT_HEADLESS_UA))
            != 0;
        if has_webmcp {
            signals |= SIG_CAP_WEBMCP;
        }
        if (flags & (FLAG_WEBDRIVER | FLAG_HINT_WEBDRIVER)) != 0 {
            signals |= SIG_BROWSER_WEBDRIVER;
        }
        if has_auto && has_webmcp {
            actor_class = CLASS_AGENT;
            if kind_idx == KIND_NONE {
                kind_idx = KIND_BROWSER_AGENT;
            }
            if name_code == 0 {
                name_code = if (flags & FLAG_HINT_PLAYWRIGHT) != 0 {
                    52
                } else if (flags & FLAG_HINT_PUPPETEER) != 0 {
                    53
                } else {
                    54
                };
                vendor_idx = VENDOR_BROWSER_AGENT;
            }
        }

        // 9. Fallback automated / headless bot detection (keeps human cohort pure)
        if actor_class == CLASS_HUMAN {
            let has_webgpu = (flags & FLAG_WEBGPU) != 0;
            if has_auto || is_bot_ua(browser) || is_bot_ua(ua) {
                actor_class = CLASS_BOT;
                if cli_idx != 0 {
                    name_code = 55;
                    signals |= SIG_BOT_CLI;
                } else if contains_bytes(combined_ua, b"headlesschrome") {
                    name_code = 56;
                    signals |= SIG_BOT_HEADLESS;
                } else if contains_bytes(combined_ua, b"playwright") {
                    name_code = 57;
                    signals |= SIG_BOT_PLAYWRIGHT;
                } else if contains_bytes(combined_ua, b"puppeteer") {
                    name_code = 58;
                    signals |= SIG_BOT_PUPPETEER;
                } else if contains_bytes(combined_ua, b"lighthouse")
                    || contains_bytes(combined_ua, b"pagespeed")
                {
                    name_code = 59;
                    signals |= SIG_BOT_LIGHTHOUSE;
                } else if contains_bytes(combined_ua, b"googlebot") {
                    name_code = 60;
                    vendor_idx = VENDOR_GOOGLE;
                    signals |= SIG_BOT_GOOGLEBOT;
                } else if contains_bytes(combined_ua, b"bingbot") {
                    name_code = 61;
                    vendor_idx = VENDOR_MICROSOFT;
                    signals |= SIG_BOT_BINGBOT;
                } else {
                    signals |= SIG_BOT_PATTERN;
                }
            } else if match_nul_blob(gpu, BOT_GPU_BLOB, 0) {
                actor_class = CLASS_BOT;
                signals |= SIG_BOT_GPU;
            } else if (!has_webgpu || gpu.is_empty() || eq_bytes(gpu, b"none")) && !as_org.is_empty() {
                let is_ded = match_nul_blob(as_org, DEDICATED_DC_BLOB, 0);
                let is_cloud = is_ded
                    || contains_bytes(as_org, b"google cloud")
                    || contains_bytes(as_org, b"oracle cloud");
                if is_ded || (!gpu.is_empty() && is_cloud) {
                    actor_class = CLASS_BOT;
                    signals |= SIG_BOT_ASN;
                }
            }
        }

        pack_actor_result(
            actor_class,
            actor_class != CLASS_HUMAN,
            verified,
            false,
            kind_idx,
            name_code,
            vendor_idx,
            cli_idx,
            matched_sig_idx,
            signals,
        )
    }
}

/// Exported Step-0 vulnerability-scanner trap-path firewall running natively in Cloudflare Edge Wasm.
/// Input: UTF-8 path bytes at `scratch_base()[0..len]`. Returns 1 if scanner probe path, else 0.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn check_scanner_path(len: u32) -> u32 {
    let n = (len as usize).min(2048);
    if n == 0 {
        return 0;
    }
    unsafe {
        let base = scratch_base() as *mut u8;
        ascii_lowercase_inplace(base, n);
        let slice = core::slice::from_raw_parts(base, n);
        if is_scanner_probe_path(slice) { 1 } else { 0 }
    }
}

/// Zero-RegExp single-pass Edge SSR HTML rewriter in pure #![no_std] Rust Wasm.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn ssr_hydrate_html(html_len: u32, meta_len: u32) -> u32 {
    let hlen = html_len as usize;
    let mlen = meta_len as usize;
    const MAX_SSR_IN: usize = 4 * 1024 * 1024;
    const MAX_SSR_OUT: usize = 8 * 1024 * 1024;
    if mlen < 7 || hlen > MAX_SSR_IN || mlen > MAX_SSR_IN || hlen.saturating_add(mlen) > MAX_SSR_IN {
        return 0;
    }
    let base = scratch_base();
    let in_end = match base.checked_add(hlen).and_then(|x| x.checked_add(mlen)) {
        Some(x) => x,
        None => return 0,
    };
    if !unsafe { ensure_bytes(in_end) } {
        return 0;
    }
    let out_start = (in_end + 15) & !15;
    let meta_ptr = (base + hlen) as *const u8;
    let boot_len = unsafe { rd_u32_le(meta_ptr, 2) as usize };
    let mut out_cap = hlen.saturating_add(mlen).saturating_add(1024);
    if !unsafe { ensure_bytes(out_start.saturating_add(out_cap)) } {
        return 0;
    }

    unsafe {
        let html = base as *const u8;
        let mp = (base + hlen) as *const u8;
        let mp_end = mp.add(mlen);
        let out = out_start as *mut u8;

        let rev_len = rd_u16_le(mp, 0) as usize;
        if 6usize.saturating_add(rev_len).saturating_add(boot_len) >= mlen {
            return 0;
        }
        let rev_ptr = mp.add(6);
        let boot_ptr = rev_ptr.add(rev_len);
        let ids_hdr = boot_ptr.add(boot_len);
        let num_ids = *ids_hdr as usize;

        let mut id_ptrs = [core::ptr::null::<u8>(); 24];
        let mut id_lens = [0usize; 24];
        let mut val_ptrs = [core::ptr::null::<u8>(); 24];
        let mut val_lens = [0usize; 24];
        let mut cur = ids_hdr.add(1);
        let n_ids = num_ids.min(24);
        let mut idx = 0usize;
        while idx < n_ids {
            if cur.add(3) > mp_end {
                break;
            }
            let il = *cur as usize;
            let vl = u16::from_le_bytes([*cur.add(1), *cur.add(2)]) as usize;
            let ip = cur.add(3);
            let vp = ip.add(il);
            let next_cur = vp.add(vl);
            if next_cur > mp_end {
                break;
            }
            id_ptrs[idx] = ip;
            id_lens[idx] = il;
            val_ptrs[idx] = vp;
            val_lens[idx] = vl;
            cur = next_cur;
            idx += 1;
        }
        let n_ids = idx;

        let mut i = 0usize;
        let mut o = 0usize;
        let mut boot_emitted = false;

        macro_rules! reserve_out {
            ($extra:expr) => {{
                let need = match o.checked_add($extra) {
                    Some(v) => v,
                    None => return 0,
                };
                if need > out_cap {
                    if need > MAX_SSR_OUT {
                        return 0;
                    }
                    let next_cap = need.saturating_add(4096).min(MAX_SSR_OUT);
                    let next_end = match out_start.checked_add(next_cap) {
                        Some(v) => v,
                        None => return 0,
                    };
                    if !ensure_bytes(next_end) {
                        return 0;
                    }
                    out_cap = next_cap;
                }
            }};
        }

        macro_rules! emit {
            ($src:expr, $n:expr) => {{
                let cnt = $n;
                if cnt > 0 {
                    reserve_out!(cnt);
                    core::ptr::copy_nonoverlapping($src, out.add(o), cnt);
                    o += cnt;
                }
            }};
        }

        macro_rules! emit_byte {
            ($val:expr) => {{
                reserve_out!(1);
                *out.add(o) = $val;
                o += 1;
            }};
        }

        while i < hlen {
            let b = *html.add(i);
            if b == b'h' && i + 14 <= hlen {
                let s = core::slice::from_raw_parts(html.add(i), (hlen - i).min(15));
                if s.len() >= 15 && eq_bytes(&s[..15], b"href=\"/app.css\"") {
                    emit!(b"href=\"/app.css?v=".as_ptr(), 17);
                    emit!(rev_ptr, rev_len);
                    emit_byte!(b'"');
                    i += 15;
                    continue;
                }
                if s.len() >= 14 && eq_bytes(&s[..14], b"href=\"/app.js\"") {
                    emit!(b"href=\"/app.js?v=".as_ptr(), 16);
                    emit!(rev_ptr, rev_len);
                    emit_byte!(b'"');
                    i += 14;
                    continue;
                }
            } else if b == b's' && i + 13 <= hlen {
                let s = core::slice::from_raw_parts(html.add(i), 13);
                if eq_bytes(s, b"src=\"/app.js\"") {
                    emit!(b"src=\"/app.js?v=".as_ptr(), 15);
                    emit!(rev_ptr, rev_len);
                    emit_byte!(b'"');
                    i += 13;
                    continue;
                }
            } else if b == b'<' && i + 15 <= hlen && !boot_emitted {
                let s = core::slice::from_raw_parts(html.add(i), 15);
                if eq_bytes(s, b"<!--PPL_BOOT-->") && boot_len > 0 {
                    emit!(boot_ptr, boot_len);
                    boot_emitted = true;
                    i += 15;
                    continue;
                }
            } else if b == b'i' && i + 6 < hlen && *html.add(i + 1) == b'd' && *html.add(i + 2) == b'=' && *html.add(i + 3) == b'"' {
                let id_start = i + 4;
                let mut q_end = id_start;
                while q_end < hlen && q_end - id_start < 32 && *html.add(q_end) != b'"' {
                    q_end += 1;
                }
                if q_end < hlen && *html.add(q_end) == b'"' {
                    let cand = core::slice::from_raw_parts(html.add(id_start), q_end - id_start);
                    let mut matched = usize::MAX;
                    let mut k = 0usize;
                    while k < n_ids {
                        let target = core::slice::from_raw_parts(id_ptrs[k], id_lens[k]);
                        if eq_bytes(cand, target) {
                            matched = k;
                            break;
                        }
                        k += 1;
                    }
                    if matched != usize::MAX {
                        let mut gt = q_end + 1;
                        while gt < hlen && *html.add(gt) != b'>' { gt += 1; }
                        if gt < hlen {
                            let mut lt = gt + 1;
                            while lt < hlen && *html.add(lt) != b'<' { lt += 1; }
                            if lt < hlen {
                                emit!(html.add(i), gt + 1 - i);
                                emit!(val_ptrs[matched], val_lens[matched]);
                                emit_byte!(b'<');
                                i = lt + 1;
                                continue;
                            }
                        }
                    }
                }
            }
            emit_byte!(b);
            i += 1;
        }
        o as u32
    }
}
