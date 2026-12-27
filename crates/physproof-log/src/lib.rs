#![no_std]
#![no_main]

use core::arch::wasm32::*;
use core::panic::PanicInfo;
use core::ptr::addr_of_mut;

// Growable bare-metal linear-memory forever log engine (zero ring-buffer eviction, zero truncation).

unsafe extern "C" {
    static __heap_base: u8;
}

static mut QUERY_BUF: [u8; 2048] = [0; 2048];
static mut QUANT_OUT: [f64; 6] = [0.0; 6];
static mut BUILD_SUMMARY_OUT: [f64; 12] = [0.0; 12];

// Semantic event subtypes (bits 0..12 of subtype_mask in filter_v2)
const SUB_STATUS: u8 = 0;
const SUB_THINK: u8 = 1;
const SUB_TOOL: u8 = 2;
const SUB_LEAN: u8 = 3;
const SUB_BUILT: u8 = 4;
const SUB_ERROR: u8 = 5;
const SUB_SORRY: u8 = 6;
const SUB_AXIOM: u8 = 7;
const SUB_WARN: u8 = 8;
const SUB_NOTE: u8 = 9;
const SUB_HINT: u8 = 10;
const SUB_STEP: u8 = 11;
const SUB_DISPATCH: u8 = 12;

#[inline(always)]
fn is_noise_sub(sub: u8) -> bool {
    sub >= SUB_WARN && sub <= SUB_STEP
}

const META_INDENT: u8 = 1;
const META_FENCE: u8 = 2;
const META_HEADER: u8 = 4;
const META_BLANK: u8 = 8;

#[inline(always)]
fn heap_origin() -> usize {
    ((core::ptr::addr_of!(__heap_base) as usize) + 15) & !15
}

#[repr(C)]
#[derive(Copy, Clone)]
struct LogRec {
    seq: u32,
    ts_lo: u32,
    ts_hi: u32,
    kind: u8,
    flags: u8,
    subtype: u8,
    meta: u8,
    text_off: u32,
    text_len: u32,
    ext_idx: u32,
}

const REC_SIZE: usize = core::mem::size_of::<LogRec>(); // 28 bytes

struct Arena {
    heap_top: usize,
    // Growable scratch buffer for incoming raw UTF-8 text (never truncates!)
    scratch_ptr: usize,
    scratch_cap: usize,
    // Growable LogRec array
    recs_ptr: usize,
    recs_len: usize,
    recs_cap: usize,
    // Growable SIMD-lowercased UTF-8 haystack arena (append-only forever)
    text_ptr: usize,
    text_len: usize,
    text_cap: usize,
    // Growable match indices output buffer (u32 ext_idx values)
    match_ptr: usize,
    match_cap: usize,
    // Growable f64 numeric scratch for quantiles / sparkline projection
    num_ptr: usize,
    num_cap: usize,
    // Growable f32 XY sparkline output buffer
    xy_ptr: usize,
    xy_cap: usize,
    // Growable scratch buffer for O(n) merge/radix sort of LogRec
    sort_tmp_ptr: usize,
    sort_tmp_cap: usize,
    // Growable u8 lookup array indexed by ext_idx -> resolved subtype
    sub_ext_ptr: usize,
    sub_ext_cap: usize,
    max_ext_idx: usize,
    // Growable open-addressing u32 seq dedup hash table (0 = empty slot, forever append-only)
    seq_ht_ptr: usize,
    seq_ht_cap: usize,
    seq_ht_len: usize,
    // Growable folded noise runs output buffer (u32[4] per display item)
    // Track whether records are already monotonic in seq / incrementally classified
    sorted_asc: bool,
    classified_dirty: bool,
    classified_len: usize,
    last_in_fence: bool,
    last_prev_sub: u8,
    min_seq: u32,
    max_seq: u32,
}

static mut STATE: Arena = Arena {
    heap_top: 0,
    scratch_ptr: 0,
    scratch_cap: 0,
    recs_ptr: 0,
    recs_len: 0,
    recs_cap: 0,
    text_ptr: 0,
    text_len: 0,
    text_cap: 0,
    match_ptr: 0,
    match_cap: 0,
    num_ptr: 0,
    num_cap: 0,
    xy_ptr: 0,
    xy_cap: 0,
    sort_tmp_ptr: 0,
    sort_tmp_cap: 0,
    sub_ext_ptr: 0,
    sub_ext_cap: 0,
    max_ext_idx: 0,
    seq_ht_ptr: 0,
    seq_ht_cap: 0,
    seq_ht_len: 0,
    sorted_asc: true,
    classified_dirty: true,
    classified_len: 0,
    last_in_fence: false,
    last_prev_sub: SUB_STATUS,
    min_seq: u32::MAX,
    max_seq: 0,
};

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    unreachable()
}

#[inline(always)]
unsafe fn bump_alloc(bytes: usize, align: usize) -> usize {
    unsafe {
        if STATE.heap_top == 0 {
            STATE.heap_top = heap_origin();
        }
        let mask = align - 1;
        let aligned = (STATE.heap_top + mask) & !mask;
        let end = aligned.saturating_add(bytes);
        let cur_bytes = memory_size(0) * 65536;
        if end > cur_bytes {
            let grow_pages = (end - cur_bytes + 65535) / 65536;
            let prev = memory_grow(0, grow_pages);
            if prev == usize::MAX {
                return 0;
            }
        }
        STATE.heap_top = end;
        aligned
    }
}

/// Makes room for `min_bytes` and keeps the first `used_bytes`. `ptr` and `cap` change only if that worked.
#[inline(always)]
unsafe fn grow_buf(ptr: *mut usize, cap: *mut usize, min_bytes: usize, used_bytes: usize, align: usize) -> bool {
    unsafe {
        if min_bytes <= *cap {
            return true;
        }
        let mut next_cap = if *cap == 0 { 4096 } else { match (*cap).checked_mul(2) { Some(v) => v, None => return false } };
        while next_cap < min_bytes {
            match next_cap.checked_mul(2) {
                Some(v) => next_cap = v,
                None => return false,
            }
        }
        let new_ptr = bump_alloc(next_cap, align);
        if new_ptr == 0 {
            return false;
        }
        if used_bytes > 0 && *ptr != 0 {
            core::ptr::copy_nonoverlapping(*ptr as *const u8, new_ptr as *mut u8, used_bytes);
        }
        *ptr = new_ptr;
        *cap = next_cap;
        true
    }
}

/// SIMD128 ASCII A-Z -> a-z lowercase fold from `src[0..len]` into `dst[0..len]` + 16-byte zero tail pad
/// so `simd_contains` can safely perform unaligned 16-byte trailing loads without ever reading past the buffer.
#[inline(always)]
unsafe fn simd_lowercase_copy(src: *const u8, dst: *mut u8, len: usize) {
    unsafe {
        let v_a = i8x16_splat(b'A' as i8);
        let v_25 = i8x16_splat(25);
        let v_32 = i8x16_splat(32);
        let mut i = 0usize;
        while i + 16 <= len {
            let v = v128_load(src.add(i) as *const v128);
            let d = i8x16_sub(v, v_a);
            let is_upper = u8x16_le(d, v_25);
            let folded = v128_or(v, v128_and(is_upper, v_32));
            v128_store(dst.add(i) as *mut v128, folded);
            i += 16;
        }
        while i < len {
            let c = *src.add(i);
            *dst.add(i) = if c >= b'A' && c <= b'Z' { c | 32 } else { c };
            i += 1;
        }
        // Zero 16 trailing guard bytes so trailing SIMD loads stay deterministic
        let mut z = 0usize;
        while z < 16 {
            *dst.add(len + z) = 0;
            z += 1;
        }
    }
}

/// Two-anchor SIMD128 substring scan with `v128_any_true` fast-path guard.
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
fn rec_le(a: &LogRec, b: &LogRec) -> bool {
    a.seq < b.seq
        || (a.seq == b.seq
            && (a.ts_hi < b.ts_hi || (a.ts_hi == b.ts_hi && a.ts_lo <= b.ts_lo)))
}

/// Merges the sorted runs `src[left..mid]` and `src[mid..right]` into `dst[left..right]`.
unsafe fn merge_runs(src: *const LogRec, dst: *mut LogRec, left: usize, mid: usize, right: usize) {
    unsafe {
        let mut a = left;
        let mut b = mid;
        let mut out = left;
        while a < mid && b < right {
            let ra = *src.add(a);
            let rb = *src.add(b);
            if rec_le(&ra, &rb) {
                *dst.add(out) = ra;
                a += 1;
            } else {
                *dst.add(out) = rb;
                b += 1;
            }
            out += 1;
        }
        core::ptr::copy_nonoverlapping(src.add(a), dst.add(out), mid - a);
        core::ptr::copy_nonoverlapping(src.add(b), dst.add(out + mid - a), right - b);
    }
}

/// Ensure records array is sorted ascending by `(seq, ts_hi, ts_lo)`.
/// - O(1) no-op when records arrived monotonically.
/// - O(n) single-pass merge when a pre-sorted historical hydration page was appended (common forever-log case).
/// - O(n log n) bottom-up natural merge sort fallback for arbitrary out-of-order batches.
#[inline(never)]
unsafe fn ensure_sorted() {
    unsafe {
        if STATE.sorted_asc || STATE.recs_len <= 1 {
            STATE.sorted_asc = true;
            return;
        }
        let n = STATE.recs_len;
        let recs = STATE.recs_ptr as *mut LogRec;

        // Grow reusable merge buffer once
        let need_tmp = n * REC_SIZE;
        if !grow_buf(addr_of_mut!(STATE.sort_tmp_ptr), addr_of_mut!(STATE.sort_tmp_cap), need_tmp, 0, 8) {
            return;
        }
        let tmp = STATE.sort_tmp_ptr as *mut LogRec;

        // Fast path: check if records consist of exactly 2 sorted runs [0..split) and [split..n)
        let mut split = 1usize;
        while split < n && rec_le(&*recs.add(split - 1), &*recs.add(split)) {
            split += 1;
        }
        let mut k = split + 1;
        while k < n && rec_le(&*recs.add(k - 1), &*recs.add(k)) {
            k += 1;
        }
        if k == n {
            merge_runs(recs, tmp, 0, split, n);
            core::ptr::copy_nonoverlapping(tmp, recs, n);
            STATE.sorted_asc = true;
            STATE.classified_len = 0;
            STATE.classified_dirty = true;
            return;
        }

        // General O(n log n) stable bottom-up merge sort
        let mut src = recs;
        let mut dst = tmp;
        let mut width = 1usize;
        while width < n {
            let mut left = 0usize;
            while left < n {
                let mid = (left + width).min(n);
                let right = (left + width * 2).min(n);
                merge_runs(src, dst, left, mid, right);
                left = right;
            }
            let sw = src;
            src = dst;
            dst = sw;
            width <<= 1;
        }
        if src != recs {
            core::ptr::copy_nonoverlapping(src, recs, n);
        }
        STATE.sorted_asc = true;
        STATE.classified_len = 0;
        STATE.classified_dirty = true;
    }
}

#[inline(never)]
unsafe fn bytes_starts_with(hay: *const u8, hlen: usize, pat: &[u8]) -> bool {
    let plen = pat.len();
    if plen > hlen {
        return false;
    }
    let mut i = 0usize;
    unsafe {
        while i < plen {
            if *hay.add(i) != pat[i] {
                return false;
            }
            i += 1;
        }
    }
    true
}

#[inline(never)]
unsafe fn bytes_contains(hay: *const u8, hlen: usize, pat: &[u8]) -> bool {
    unsafe { simd_contains(hay, hlen, pat.as_ptr(), pat.len()) }
}

/// Match `[dispatch]` or `[dispatch|<a-z0-9_-]+]` at the start of a lowercased status body.
#[inline(always)]
unsafe fn is_dispatch_prefix(tp: *const u8, tl: usize) -> bool {
    unsafe {
        if tl < 10 || !bytes_starts_with(tp, tl, b"[dispatch") {
            return false;
        }
        if *tp.add(9) == b']' {
            return true;
        }
        if *tp.add(9) == b'|' {
            let mut i = 10usize;
            while i < tl && i < 64 {
                let b = *tp.add(i);
                if b == b']' {
                    return i > 10;
                }
                let ok = (b >= b'a' && b <= b'z')
                    || (b >= b'0' && b <= b'9')
                    || b == b'_'
                    || b == b'-';
                if !ok {
                    return false;
                }
                i += 1;
            }
        }
        false
    }
}

/// Length of `<raw_text>` before the `\x1f` separator (or all `tlen` bytes if there is none).
#[inline(never)]
unsafe fn len_before(stop: u8, hay: *const u8, tlen: usize) -> usize {
    let mut blen = 0usize;
    unsafe {
        while blen < tlen && *hay.add(blen) != stop {
            blen += 1;
        }
    }
    blen
}

/// Deterministic zero-alloc semantic classifier for lowercased UTF-8 record body (`hay[0..body_len]`).
/// If search text encodes `<raw_text>\x1f<meta_suffix>`, only `<raw_text>` before `\x1f` is inspected.
#[inline(never)]
unsafe fn classify_raw(kind: u8, hay: *const u8, tlen: usize) -> (u8, u8) {
    if kind == 0 {
        unsafe {
            let blen = len_before(0x1f, hay, tlen);
            let mut lead = 0usize;
            while lead < blen {
                let c = *hay.add(lead);
                if c == b' ' || c == b'\t' || c == b'\r' || c == b'\n' {
                    lead += 1;
                } else {
                    break;
                }
            }
            let tl = blen - lead;
            if is_dispatch_prefix(hay.add(lead), tl) {
                return (SUB_DISPATCH, META_HEADER);
            }
        }
        return (SUB_STATUS, 0);
    }
    if kind == 1 {
        return (SUB_THINK, 0);
    }
    if kind == 2 {
        return (SUB_TOOL, 0);
    }
    if kind != 3 || tlen == 0 {
        return (SUB_LEAN, 0);
    }
    unsafe {
        // Slice raw message body up to 0x1F unit separator (if present)
        let blen = len_before(0x1f, hay, tlen);
        let mut lead = 0usize;
        while lead < blen && (*hay.add(lead) == b' ' || *hay.add(lead) == b'\t') {
            lead += 1;
        }
        let mut meta = 0u8;
        if lead >= 1 {
            meta |= META_INDENT;
        }
        let tp = hay.add(lead);
        let tl = blen - lead;
        if tl == 0 {
            return (SUB_LEAN, meta | META_BLANK);
        }
        if bytes_starts_with(tp, tl, b"```") {
            meta |= META_FENCE;
            return (SUB_HINT, meta);
        }
        // Mark known column-0 top-level line headers so indented/body continuations stay inside diagnostic blocks
        let b0 = *tp;
        if lead == 0
            && (b0 == b'$'
                || b0 == b'['
                || b0 == b'\''
                || bytes_starts_with(tp, tl, b"\xe2\x9a\xa0")
                || bytes_starts_with(tp, tl, b"\xe2\x9c\x94")
                || bytes_starts_with(tp, tl, b"\xe2\x9c\x96")
                || bytes_starts_with(tp, tl, b"\xe2\x84\xb9")
                || bytes_starts_with(tp, tl, b"info:")
                || bytes_starts_with(tp, tl, b"error:")
                || bytes_starts_with(tp, tl, b"warning:")
                || bytes_starts_with(tp, tl, b"note:")
                || bytes_starts_with(tp, tl, b"hint:")
                || bytes_starts_with(tp, tl, b"built ")
                || bytes_starts_with(tp, tl, b"building ")
                || bytes_starts_with(tp, tl, b"ran ")
                || bytes_starts_with(tp, tl, b"replayed ")
                || bytes_starts_with(tp, tl, b"manifest_updated")
                || bytes_starts_with(tp, tl, b"physproof")
                || bytes_starts_with(tp, tl, b"leanos")
                || bytes_starts_with(tp, tl, b"sky130")
                || bytes_starts_with(tp, tl, b"cumulative "))
        {
            meta |= META_HEADER;
        }
        // A whole message can come as one record. Its first line says what it is, and the rest are its goal and its notes.
        let tl = if (meta & META_HEADER) != 0 {
            len_before(b'\n', tp, tl)
        } else {
            tl
        };
        // 1. Errors (highest priority — Signal)
        if bytes_starts_with(tp, tl, b"error:")
            || bytes_starts_with(tp, tl, b"\xe2\x9c\x96")
            || bytes_contains(tp, tl, b": error:")
            || bytes_contains(tp, tl, b"build failed")
            || bytes_contains(tp, tl, b"lake failed")
            || bytes_contains(tp, tl, b"fatal error")
        {
            return (SUB_ERROR, meta);
        }
        // 2. Sorry warnings (promoted Signal)
        if bytes_contains(tp, tl, b"declaration uses 'sorry'")
            || bytes_contains(tp, tl, b"declaration uses `sorry`")
        {
            return (SUB_SORRY, meta);
        }
        // 3. Axiom probes, kernel audit passes & SKY130 signoff milestones (Signal)
        if bytes_contains(tp, tl, b"depends on axioms:")
            || bytes_contains(tp, tl, b"does not depend on any axioms")
            || bytes_contains(tp, tl, b"uncached pass")
            || bytes_contains(tp, tl, b"uncached audit")
            || bytes_contains(tp, tl, b"sky130a ")
            || bytes_contains(tp, tl, b"gdsii pass")
        {
            return (SUB_AXIOM, meta);
        }
        // 4. Built / Pass / Manifest milestones (Signal)
        if bytes_contains(tp, tl, b"] built ")
            || bytes_starts_with(tp, tl, b"built ")
            || bytes_contains(tp, tl, b"build completed successfully")
            || bytes_contains(tp, tl, b"manifest_updated")
            || bytes_contains(tp, tl, b" pass:")
        {
            return (SUB_BUILT, meta);
        }
        // 5. Intermediate Lake/cache steps (Foldable Noise)
        if bytes_contains(tp, tl, b"] ran ")
            || bytes_contains(tp, tl, b"] replayed ")
            || bytes_contains(tp, tl, b"] building ")
            || bytes_starts_with(tp, tl, b"ran ")
            || bytes_starts_with(tp, tl, b"replayed ")
            || bytes_starts_with(tp, tl, b"building ")
            || bytes_contains(tp, tl, b"attempting to download")
            || bytes_contains(tp, tl, b"decompressed ")
        {
            return (SUB_STEP, meta);
        }
        // 6. Linter notes (Foldable Noise)
        if bytes_starts_with(tp, tl, b"note:")
            || bytes_contains(tp, tl, b"this linter can be disabled")
        {
            return (SUB_NOTE, meta);
        }
        // 7. Hints / Try this / [apply] simp / deprecation macro help (Foldable Noise)
        if bytes_starts_with(tp, tl, b"hint:")
            || bytes_contains(tp, tl, b"try this:")
            || bytes_starts_with(tp, tl, b"[apply]")
            || bytes_contains(tp, tl, b"[apply] simp")
            || (bytes_starts_with(tp, tl, b"info:")
                && (bytes_contains(tp, tl, b"try this") || bytes_contains(tp, tl, b": `")))
            || bytes_starts_with(tp, tl, b"if you'd rather continue using")
            || bytes_starts_with(tp, tl, b"open lean.parser")
            || bytes_starts_with(tp, tl, b"macro \"")
            || bytes_starts_with(tp, tl, b"`(tactic|")
        {
            return (SUB_HINT, meta);
        }
        // 8. Compiler warnings (Foldable Noise)
        if bytes_starts_with(tp, tl, b"warning:")
            || bytes_contains(tp, tl, b": warning:")
            || bytes_contains(tp, tl, b"has been deprecated")
            || bytes_contains(tp, tl, b"designed for use with the module system")
        {
            return (SUB_WARN, meta);
        }
        (SUB_LEAN, meta)
    }
}

/// Resolve multi-line continuations in chronological `seq` order and populate `sub_ext_ptr[ext_idx]`.
/// - O(delta) incremental classification on monotonic live appends (`classified_len..n`).
/// - Full O(n) re-classification automatically triggered when out-of-order backfill re-sorts records.
#[inline(never)]
unsafe fn ensure_classified() {
    unsafe {
        ensure_sorted();
        let n = STATE.recs_len;
        if !STATE.classified_dirty && STATE.classified_len == n {
            return;
        }
        if n == 0 {
            STATE.classified_len = 0;
            STATE.last_in_fence = false;
            STATE.last_prev_sub = SUB_STATUS;
            STATE.classified_dirty = false;
            return;
        }
        let incremental = STATE.classified_len > 0 && STATE.classified_len <= n;
        let need_sub = STATE.max_ext_idx.saturating_add(1);
        let preserve = if incremental { STATE.sub_ext_cap } else { 0 };
        if !grow_buf(addr_of_mut!(STATE.sub_ext_ptr), addr_of_mut!(STATE.sub_ext_cap), need_sub, preserve, 4) {
            return;
        }

        let recs = STATE.recs_ptr as *mut LogRec;
        let text_base = STATE.text_ptr as *const u8;
        let sub_out = STATE.sub_ext_ptr as *mut u8;

        let mut in_fence: bool;
        let mut prev_sub: u8;
        let mut i: usize;
        if incremental {
            in_fence = STATE.last_in_fence;
            prev_sub = STATE.last_prev_sub;
            i = STATE.classified_len;
        } else {
            in_fence = false;
            prev_sub = SUB_STATUS;
            i = 0;
        }
        while i < n {
            let r = &mut *recs.add(i);
            let (mut sub, meta) = classify_raw(
                r.kind,
                text_base.add(r.text_off as usize),
                r.text_len as usize,
            );
            if r.kind == 3 {
                let prev_noise = is_noise_sub(prev_sub);
                if (meta & META_FENCE) != 0 {
                    in_fence = !in_fence;
                } else if sub == SUB_LEAN {
                    if in_fence || ((meta & META_BLANK) != 0 && prev_noise) {
                        sub = SUB_HINT;
                    } else if prev_sub == SUB_AXIOM && (meta & META_INDENT) != 0 {
                        sub = SUB_AXIOM;
                    } else if prev_sub == SUB_ERROR && (meta & META_HEADER) == 0 {
                        sub = SUB_ERROR;
                    } else if prev_noise && (meta & META_HEADER) == 0 {
                        sub = SUB_HINT;
                    }
                }
                prev_sub = sub;
            } else {
                in_fence = false;
                prev_sub = sub;
            }
            r.subtype = sub;
            r.meta = meta;
            let idx = r.ext_idx as usize;
            if idx < STATE.sub_ext_cap {
                *sub_out.add(idx) = sub;
            }
            i += 1;
        }
        STATE.classified_len = n;
        STATE.last_in_fence = in_fence;
        STATE.last_prev_sub = prev_sub;
        STATE.classified_dirty = false;
    }
}

#[inline(never)]
unsafe fn seq_rehash(min_cap: usize) -> bool {
    unsafe {
        let mut cap = if STATE.seq_ht_cap == 0 { 2048usize } else { STATE.seq_ht_cap * 2 };
        while cap < min_cap {
            cap = cap.saturating_mul(2);
        }
        let new_ptr = bump_alloc(cap * 4, 4);
        if new_ptr == 0 {
            return false;
        }
        let dst = new_ptr as *mut u32;
        core::ptr::write_bytes(dst, 0, cap);
        let mask = cap - 1;
        if STATE.seq_ht_ptr != 0 && STATE.seq_ht_cap > 0 {
            let old = STATE.seq_ht_ptr as *const u32;
            let mut i = 0usize;
            while i < STATE.seq_ht_cap {
                let s = *old.add(i);
                if s != 0 {
                    let mut idx = ((s.wrapping_mul(0x9E37_79B1) >> 11) as usize) & mask;
                    while *dst.add(idx) != 0 {
                        idx = (idx + 1) & mask;
                    }
                    *dst.add(idx) = s;
                }
                i += 1;
            }
        }
        STATE.seq_ht_ptr = new_ptr;
        STATE.seq_ht_cap = cap;
        true
    }
}

#[inline(never)]
unsafe fn seq_insert(seq: u32) -> bool {
    if seq == 0 {
        return true;
    }
    unsafe {
        if STATE.seq_ht_cap == 0 || (STATE.seq_ht_len + 1) * 4 >= STATE.seq_ht_cap * 3 {
            if !seq_rehash((STATE.seq_ht_cap * 2).max(2048)) {
                return true;
            }
        }
        let tbl = STATE.seq_ht_ptr as *mut u32;
        let mask = STATE.seq_ht_cap - 1;
        let mut idx = ((seq.wrapping_mul(0x9E37_79B1) >> 11) as usize) & mask;
        loop {
            let cur = *tbl.add(idx);
            if cur == seq {
                return false;
            }
            if cur == 0 {
                *tbl.add(idx) = seq;
                STATE.seq_ht_len += 1;
                return true;
            }
            idx = (idx + 1) & mask;
        }
    }
}

/// O(1) sequence-ID deduplication lookup inside Wasm linear memory (replaces JS `Set`).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn has_seq(seq: u32) -> u32 {
    if seq == 0 {
        return 0;
    }
    unsafe {
        if STATE.seq_ht_cap == 0 || STATE.seq_ht_ptr == 0 {
            return 0;
        }
        let tbl = STATE.seq_ht_ptr as *const u32;
        let mask = STATE.seq_ht_cap - 1;
        let mut idx = ((seq.wrapping_mul(0x9E37_79B1) >> 11) as usize) & mask;
        loop {
            let cur = *tbl.add(idx);
            if cur == seq {
                return 1;
            }
            if cur == 0 {
                return 0;
            }
            idx = (idx + 1) & mask;
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn query_ptr() -> u32 {
    core::ptr::addr_of!(QUERY_BUF) as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn quant_out_ptr() -> u32 {
    core::ptr::addr_of!(QUANT_OUT) as u32
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn record_count() -> u32 {
    unsafe { STATE.recs_len as u32 }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn min_seq() -> u32 {
    unsafe {
        if STATE.recs_len == 0 { 0 } else { STATE.min_seq }
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn max_seq() -> u32 {
    unsafe { STATE.max_seq }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn matches_ptr() -> u32 {
    unsafe { STATE.match_ptr as u32 }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn subtypes_ptr() -> u32 {
    unsafe {
        ensure_classified();
        STATE.sub_ext_ptr as u32
    }
}

/// Return pointer to scratch buffer guaranteed to hold at least `min_len` bytes.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn scratch_ptr(min_len: u32) -> u32 {
    unsafe {
        let need = (min_len as usize).saturating_add(32);
        if !grow_buf(addr_of_mut!(STATE.scratch_ptr), addr_of_mut!(STATE.scratch_cap), need, 0, 16) {
            return 0;
        }
        STATE.scratch_ptr as u32
    }
}

/// Stores `rec` at `index`, directly after the last record, and keeps the order flag and the limits up to date.
#[inline(always)]
unsafe fn append(rec: LogRec, index: usize) {
    unsafe {
        let recs = STATE.recs_ptr as *mut LogRec;
        *recs.add(index) = rec;
        STATE.max_ext_idx = STATE.max_ext_idx.max(rec.ext_idx as usize);
        if index > 0 && !rec_le(&*recs.add(index - 1), &rec) {
            STATE.sorted_asc = false;
        }
        STATE.min_seq = STATE.min_seq.min(rec.seq);
        STATE.max_seq = STATE.max_seq.max(rec.seq);
    }
}

/// Append a forever record whose searchable UTF-8 text is in `scratch[0..text_len]`.
/// Never overwrites or evicts previous records. Returns total record count (0 on OOM).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn push_record(
    seq: u32,
    ts_lo: u32,
    ts_hi: u32,
    kind: u32,
    flags: u32,
    text_len: u32,
    ext_idx: u32,
) -> u32 {
    unsafe {
        if seq > 0 && has_seq(seq) != 0 {
            return STATE.recs_len as u32;
        }
        let tlen = text_len as usize;
        // 1. Reserve all 3 arenas BEFORE mutating seq_ht or text_len (OOM-atomic)
        let need_text = STATE.text_len.saturating_add(tlen).saturating_add(16);
        if !grow_buf(addr_of_mut!(STATE.text_ptr), addr_of_mut!(STATE.text_cap), need_text, STATE.text_len, 16) {
            return 0;
        }

        let next_recs = STATE.recs_len + 1;
        let need_recs = next_recs * REC_SIZE;
        if !grow_buf(addr_of_mut!(STATE.recs_ptr), addr_of_mut!(STATE.recs_cap), need_recs, STATE.recs_len * REC_SIZE, 8) {
            return 0;
        }

        let need_match = next_recs * 4;
        if !grow_buf(addr_of_mut!(STATE.match_ptr), addr_of_mut!(STATE.match_cap), need_match, 0, 4) {
            return 0;
        }

        if seq > 0 && !seq_insert(seq) {
            return STATE.recs_len as u32;
        }

        let text_off = STATE.text_len;
        if tlen > 0 && STATE.scratch_ptr != 0 {
            simd_lowercase_copy(
                STATE.scratch_ptr as *const u8,
                (STATE.text_ptr + text_off) as *mut u8,
                tlen,
            );
            STATE.text_len = text_off + tlen;
        }

        let rec = LogRec {
            seq,
            ts_lo,
            ts_hi,
            kind: kind as u8,
            flags: flags as u8,
            subtype: kind as u8,
            meta: 0,
            text_off: text_off as u32,
            text_len: tlen as u32,
            ext_idx,
        };
        append(rec, STATE.recs_len);
        STATE.classified_dirty = true;
        STATE.recs_len = next_recs;
        next_recs as u32
    }
}

/// Bulk append `count` packed records from `scratch_ptr` in a SINGLE JS->Wasm boundary crossing!
/// Wire layout in `scratch_ptr`: repeated `count` times:
///   24-byte header `[seq:u32, ts_lo:u32, ts_hi:u32, kind_flags:u32, text_len:u32, ext_idx:u32]`
///   followed immediately by `text_len` raw UTF-8 bytes (kind = bits 0..7, flags = bits 8..15).
/// Pre-grows haystack, record table, and match buffer ONCE up front -> 10-20x faster hydration.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn push_batch(count: u32, total_text_bytes: u32) -> u32 {
    unsafe {
        let cnt = count as usize;
        if cnt == 0 || STATE.scratch_ptr == 0 {
            return STATE.recs_len as u32;
        }

        // Pre-grow seq dedup hash table ONCE for the batch
        let need_ht = ((STATE.seq_ht_len + cnt) * 4) / 3 + 16;
        if STATE.seq_ht_cap < need_ht && !seq_rehash(need_ht) {
            return 0;
        }

        // Pre-grow all 3 arenas ONCE for the entire batch
        let need_text = STATE.text_len.saturating_add(total_text_bytes as usize).saturating_add(32);
        if !grow_buf(addr_of_mut!(STATE.text_ptr), addr_of_mut!(STATE.text_cap), need_text, STATE.text_len, 16) {
            return 0;
        }

        let next_total = STATE.recs_len + cnt;
        if !grow_buf(addr_of_mut!(STATE.recs_ptr), addr_of_mut!(STATE.recs_cap), next_total * REC_SIZE, STATE.recs_len * REC_SIZE, 8) {
            return 0;
        }

        if !grow_buf(addr_of_mut!(STATE.match_ptr), addr_of_mut!(STATE.match_cap), next_total * 4, 0, 4) {
            return 0;
        }

        let base = STATE.scratch_ptr as *const u8;
        let mut off = 0usize;
        let mut cur_len = STATE.recs_len;
        let mut text_pos = STATE.text_len;
        let mut i = 0usize;

        while i < cnt {
            let h = base.add(off);
            let seq = u32::from_le_bytes([*h, *h.add(1), *h.add(2), *h.add(3)]);
            let ts_lo = u32::from_le_bytes([*h.add(4), *h.add(5), *h.add(6), *h.add(7)]);
            let ts_hi = u32::from_le_bytes([*h.add(8), *h.add(9), *h.add(10), *h.add(11)]);
            let kf = u32::from_le_bytes([*h.add(12), *h.add(13), *h.add(14), *h.add(15)]);
            let tlen = u32::from_le_bytes([*h.add(16), *h.add(17), *h.add(18), *h.add(19)]) as usize;
            let ext_idx = u32::from_le_bytes([*h.add(20), *h.add(21), *h.add(22), *h.add(23)]);
            off += 24;

            if seq > 0 && !seq_insert(seq) {
                off += tlen;
                i += 1;
                continue;
            }

            let text_off = text_pos;
            if tlen > 0 {
                if text_pos.saturating_add(tlen).saturating_add(16) > STATE.text_cap {
                    break;
                }
                simd_lowercase_copy(base.add(off), (STATE.text_ptr + text_off) as *mut u8, tlen);
                text_pos = text_off + tlen;
                off += tlen;
            }

            let rec = LogRec {
                seq,
                ts_lo,
                ts_hi,
                kind: (kf & 0xFF) as u8,
                flags: ((kf >> 8) & 0xFF) as u8,
                subtype: (kf & 0xFF) as u8,
                meta: 0,
                text_off: text_off as u32,
                text_len: tlen as u32,
                ext_idx,
            };
            append(rec, cur_len);
            cur_len += 1;
            i += 1;
        }
        STATE.recs_len = cur_len;
        STATE.text_len = text_pos;
        STATE.classified_dirty = true;
        cur_len as u32
    }
}

/// Writes the `ext_idx` of each record that `keep` accepts and that contains every word of the query to
/// `matches_ptr()`, oldest first unless `newest_first`. Returns the number of hits.
#[inline(always)]
unsafe fn scan(qlen: u32, newest_first: bool, keep: impl Fn(&LogRec) -> bool) -> u32 {
    unsafe {
        let n = STATE.recs_len;
        let q = addr_of_mut!(QUERY_BUF) as *mut u8;
        let qlen = (qlen as usize).min(2000);
        if qlen > 0 {
            simd_lowercase_copy(q as *const u8, q, qlen);
        }
        let recs = STATE.recs_ptr as *const LogRec;
        let text_base = STATE.text_ptr as *const u8;
        let out = STATE.match_ptr as *mut u32;
        let mut hits = 0usize;
        let mut i = 0usize;
        while i < n {
            let r = &*recs.add(if newest_first { n - 1 - i } else { i });
            if keep(r)
                && (qlen == 0 || matches_all_terms(text_base.add(r.text_off as usize), r.text_len as usize, q, qlen))
            {
                *out.add(hits) = r.ext_idx;
                hits += 1;
            }
            i += 1;
        }
        hits as u32
    }
}

/// Filter ALL stored records from #1 to latest using SIMD128 multi-term AND search + kind bitmask.
/// - `qlen`: UTF-8 lowercased query bytes in QUERY_PTR[0..qlen]
/// - `kind_mask`: bitmask of allowed `kind` values (`0` = all kinds)
/// - `order_desc`: `0` = oldest-to-newest (live feed chronological), `1` = newest-to-oldest (telemetry stream)
/// Writes matched `ext_idx` u32 values into `matches_ptr()` and returns hit count.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn filter(qlen: u32, kind_mask: u32, order_desc: u32) -> u32 {
    unsafe {
        ensure_sorted();
        scan(qlen, order_desc != 0, |r| kind_mask == 0 || (kind_mask >> r.kind) & 1 != 0)
    }
}

/// Filter ALL stored records using SIMD128 multi-term AND search + semantic subtype include/exclude bitmasks.
/// Automatically runs chronological multi-line classification (`ensure_classified`) when dirty.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn filter_v2(
    qlen: u32,
    subtype_mask: u32,
    exclude_mask: u32,
    order_desc: u32,
) -> u32 {
    unsafe {
        ensure_classified();
        scan(qlen, order_desc != 0, |r| {
            let bit = 1u32 << r.subtype;
            (subtype_mask == 0 || subtype_mask & bit != 0) && exclude_mask & bit == 0
        })
    }
}

/// Reserve a growable f64 buffer for `count` telemetry numbers and return its pointer.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn num_buf_ptr(count: u32) -> u32 {
    unsafe {
        let need = (count as usize).saturating_mul(8).max(64);
        if !grow_buf(addr_of_mut!(STATE.num_ptr), addr_of_mut!(STATE.num_cap), need, 0, 8) {
            return 0;
        }
        STATE.num_ptr as u32
    }
}

#[inline(always)]
unsafe fn select_kth_f64(arr: *mut f64, mut lo: usize, mut hi: usize, k: usize) -> f64 {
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

/// Compute exact `[min, p50, p95, p99, max, mean]` over positive finite f64s in `num_buf_ptr[0..count]` in O(n).
/// Writes 6 f64s to `quant_out_ptr()`. Returns positive count.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn quantiles(count: u32) -> u32 {
    unsafe {
        let arr = STATE.num_ptr as *mut f64;
        let out = addr_of_mut!(QUANT_OUT) as *mut f64;
        let total = count as usize;
        if arr.is_null() || total == 0 {
            let mut k = 0;
            while k < 6 {
                *out.add(k) = 0.0;
                k += 1;
            }
            return 0;
        }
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
        if clean == 0 {
            let mut k = 0;
            while k < 6 {
                *out.add(k) = 0.0;
                k += 1;
            }
            return 0;
        }
        let k50 = clean / 2;
        // All three ranks round up, so that p95 and p99 are never below p50.
        let k95 = ((clean - 1) * 95 + 99) / 100;
        let k99 = ((clean - 1) * 99 + 99) / 100;
        let p50 = select_kth_f64(arr, 0, clean - 1, k50);
        let p95 = if k95 == k50 { p50 } else { select_kth_f64(arr, k50, clean - 1, k95) };
        let p99 = if k99 == k95 { p95 } else { select_kth_f64(arr, k95, clean - 1, k99) };
        *out.add(0) = min_v;
        *out.add(1) = p50;
        *out.add(2) = p95;
        *out.add(3) = p99;
        *out.add(4) = max_v;
        *out.add(5) = sum / (clean as f64);
        clean as u32
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn xy_buf_ptr() -> u32 {
    unsafe { STATE.xy_ptr as u32 }
}

/// Project arbitrary-length f64 series in `num_buf_ptr[0..count]` into packed `(x, y)` f32 coordinates
/// at `xy_buf_ptr()`. Uses peak-preserving min/max decimation when `count > max_bins` so 10,000+
/// forever build samples render accurately in 1 pass without dropping spikes.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn project_sparkline(
    count: u32,
    max_bins: u32,
    width: f32,
    height: f32,
    max_val: f32,
) -> u32 {
    unsafe {
        let n = count as usize;
        if n < 2 || STATE.num_ptr == 0 {
            return 0;
        }
        let bins = (max_bins as usize).max(2);
        let out_pts = if n <= bins { n } else { bins * 2 };
        let need_xy = out_pts * 8;
        if !grow_buf(addr_of_mut!(STATE.xy_ptr), addr_of_mut!(STATE.xy_cap), need_xy, 0, 4) {
            return 0;
        }

        let vals = STATE.num_ptr as *const f64;
        let out = STATE.xy_ptr as *mut f32;
        let mut top = max_val as f64;
        if top <= 0.0 {
            let mut i = 0usize;
            while i < n {
                let v = *vals.add(i);
                if v > top {
                    top = v;
                }
                i += 1;
            }
            top = (top * 1.15).max(1.0);
        }
        let h_span = (height - 6.0).max(1.0) as f64;
        let h_base = (height - 3.0) as f64;

        if n <= bins {
            let step = (width as f64) / ((n - 1) as f64);
            let mut i = 0usize;
            while i < n {
                let v = (*vals.add(i)).clamp(0.0, top);
                *out.add(i * 2) = (i as f64 * step) as f32;
                *out.add(i * 2 + 1) = (h_base - (v / top) * h_span) as f32;
                i += 1;
            }
            return n as u32;
        }

        // Peak-preserving min/max envelope per bin
        let mut written = 0usize;
        let mut b = 0usize;
        while b < bins {
            let start = ((b as u64) * (n as u64) / (bins as u64)) as usize;
            let end = ((((b + 1) as u64) * (n as u64) / (bins as u64)) as usize).max(start + 1).min(n);
            let mut lo = *vals.add(start);
            let mut hi = lo;
            let mut lo_i = start;
            let mut hi_i = start;
            let mut i = start + 1;
            while i < end {
                let v = *vals.add(i);
                if v < lo {
                    lo = v;
                    lo_i = i;
                }
                if v > hi {
                    hi = v;
                    hi_i = i;
                }
                i += 1;
            }
            let x0 = ((b as f64 + 0.25) * (width as f64)) / (bins as f64);
            let x1 = ((b as f64 + 0.75) * (width as f64)) / (bins as f64);
            let (v0, v1) = if lo_i <= hi_i { (lo, hi) } else { (hi, lo) };
            *out.add(written * 2) = x0 as f32;
            *out.add(written * 2 + 1) = (h_base - (v0.clamp(0.0, top) / top) * h_span) as f32;
            written += 1;
            *out.add(written * 2) = x1 as f32;
            *out.add(written * 2 + 1) = (h_base - (v1.clamp(0.0, top) / top) * h_span) as f32;
            written += 1;
            b += 1;
        }
        written as u32
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn build_summary_ptr() -> u32 {
    core::ptr::addr_of!(BUILD_SUMMARY_OUT) as u32
}

/// Compute Colab build telemetry aggregates over `count` interleaved 4-f64 tuples
/// `[cpu_pct, ram_used_gb, ram_total_gb, io_mb_s]` at `samples_ptr`.
/// Writes 12 f64s to `out_ptr` (or `build_summary_ptr()` if `out_ptr == 0`):
///   [0]=cpu_mean, [1]=cpu_peak, [2]=cpu_last,
///   [3]=ram_mean, [4]=ram_peak, [5]=ram_last,
///   [6]=ram_pct_peak, [7]=ram_pct_last,
///   [8]=io_mean, [9]=io_peak, [10]=io_last,
///   [11]=valid_count
/// Returns `valid_count`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_build_summary(samples_ptr: u32, count: u32, out_ptr: u32) -> u32 {
    unsafe {
        let dst = if out_ptr != 0 {
            out_ptr as *mut f64
        } else {
            addr_of_mut!(BUILD_SUMMARY_OUT) as *mut f64
        };
        core::ptr::write_bytes(dst, 0, 12);
        let n = count as usize;
        if samples_ptr == 0 || n == 0 {
            return 0;
        }
        let inp = samples_ptr as *const f64;
        let mut cpu_sum = 0.0f64;
        let mut cpu_pk = 0.0f64;
        let mut cpu_last = 0.0f64;
        let mut ram_sum = 0.0f64;
        let mut ram_pk = 0.0f64;
        let mut ram_last = 0.0f64;
        let mut rpct_pk = 0.0f64;
        let mut rpct_last = 0.0f64;
        let mut io_sum = 0.0f64;
        let mut io_pk = 0.0f64;
        let mut io_last = 0.0f64;
        let mut valid = 0u32;

        let mut i = 0usize;
        while i < n {
            let cpu = *inp.add(i * 4);
            let ram = *inp.add(i * 4 + 1);
            let rtot = *inp.add(i * 4 + 2);
            let io = *inp.add(i * 4 + 3);
            if cpu >= 0.0 && ram >= 0.0 && cpu < 1e12 && ram < 1e12 {
                let io_v = if io > 0.0 && io < 1e12 { io } else { 0.0 };
                cpu_sum += cpu;
                if cpu > cpu_pk { cpu_pk = cpu; }
                cpu_last = cpu;
                ram_sum += ram;
                if ram > ram_pk { ram_pk = ram; }
                ram_last = ram;
                let rpct = if rtot > 0.0 && rtot < 1e12 { (ram * 100.0) / rtot } else { 0.0 };
                if rpct > rpct_pk { rpct_pk = rpct; }
                rpct_last = rpct;
                io_sum += io_v;
                if io_v > io_pk { io_pk = io_v; }
                io_last = io_v;
                valid += 1;
            }
            i += 1;
        }
        if valid > 0 {
            let inv = 1.0 / (valid as f64);
            *dst.add(0) = cpu_sum * inv;
            *dst.add(1) = cpu_pk;
            *dst.add(2) = cpu_last;
            *dst.add(3) = ram_sum * inv;
            *dst.add(4) = ram_pk;
            *dst.add(5) = ram_last;
            *dst.add(6) = rpct_pk;
            *dst.add(7) = rpct_last;
            *dst.add(8) = io_sum * inv;
            *dst.add(9) = io_pk;
            *dst.add(10) = io_last;
            *dst.add(11) = valid as f64;
        }
        valid
    }
}
