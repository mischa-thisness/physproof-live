#![no_std]
#![no_main]

use core::arch::wasm32::{
    f64x2_extract_lane, f64x2_splat, f64x2_sqrt, memory_grow, memory_size, unreachable,
};
use core::panic::PanicInfo;

unsafe extern "C" {
    static __heap_base: u8;
}

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    unreachable()
}

#[inline(always)]
fn heap_base() -> usize {
    ((core::ptr::addr_of!(__heap_base) as usize) + 15) & !15
}

// Fixed control region at heap_base():
//   +0x0000 .. +0x0100 (256 B) : query / suffix UTF-8 input
//   +0x0100 .. +0x0300 (512 B) : output buffer (frame bytes / palette u16 / lab u32[41] / zip u32[6])
//   +0x0300 .. +0x0380 (128 B) : lab heralding spec (i64[8])
//   +0x0380 .. +0x0580 (512 B) : palette score scratch (u32[128])
//   +0x0600 .. end             : growable bulk input buffer (palette blob / CSV / ZIP)
const OFF_QUERY: usize = 0x0000;
const OFF_OUT: usize = 0x0100;
const OFF_SPEC: usize = 0x0300;
const OFF_SCORES: usize = 0x0380;
const OFF_BULK: usize = 0x0600;

#[inline(always)]
unsafe fn ensure_bytes(end: usize) -> bool {
    let cur = memory_size(0) * 65536;
    if end <= cur {
        return true;
    }
    let need = (end - cur + 65535) / 65536;
    memory_grow(0, need) != usize::MAX
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn query_ptr() -> u32 {
    let base = heap_base();
    if unsafe { ensure_bytes(base + OFF_BULK + 4096) } { (base + OFF_QUERY) as u32 } else { 0 }
}

#[unsafe(no_mangle)]
pub extern "C" fn out_ptr() -> u32 {
    (heap_base() + OFF_OUT) as u32
}

#[unsafe(no_mangle)]
pub extern "C" fn spec_ptr() -> u32 {
    (heap_base() + OFF_SPEC) as u32
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn bulk_ptr(min_len: u32) -> u32 {
    let base = heap_base();
    let p = base + OFF_BULK;
    let end = p.saturating_add(min_len as usize);
    if unsafe { ensure_bytes(end) && wi_make_room(end) } { p as u32 } else { 0 }
}

// ============================================================================
// 1. Bare-Metal 6-Tier Modular Frame Layout Solver & 4K 3-Column Packer
// ============================================================================
// Packed byte: bits 0..2 = tier (0=P0, 1=P1, 2=P2), bits 2..4 = home_col (0=flow, 1=primary, 2=secondary), bits 4..6 = c4k (1|2|3)
const fn fspec(tier: u8, home: u8, c4k: u8) -> u8 {
    (tier & 3) | ((home & 3) << 2) | ((c4k & 3) << 4)
}

const VIEW_SPECS: [&[u8]; 6] = [
    // 0: riscv (os-uart, os-disasm, os-superopt, os-gprs, os-csrs, os-theorems, os-memmap)
    &[fspec(0,1,1), fspec(0,1,1), fspec(2,1,3), fspec(1,2,2), fspec(1,2,2), fspec(2,2,3), fspec(2,2,3)],
    // 1: soc (soc-viz, soc-wave, soc-ledger, soc-mutants, soc-pareto, soc-proofs, soc-landauer)
    &[fspec(0,1,1), fspec(1,1,2), fspec(2,1,1), fspec(1,2,3), fspec(2,2,2), fspec(2,2,3), fspec(2,2,3)],
    // 2: telemetry (tel-sessions, tel-radar, tel-breakdowns, tel-archive, tel-inspector, tel-stream, tel-wasm)
    &[fspec(0,1,1), fspec(1,1,1), fspec(2,1,2), fspec(2,1,2), fspec(1,2,3), fspec(1,2,3), fspec(2,2,3)],
    // 3: journal (j-eb, j-history, j-threads, j-milestones, j-areas)
    &[fspec(0,0,1), fspec(1,0,2), fspec(1,0,1), fspec(1,0,2), fspec(2,0,2)],
    // 4: control (ctrl-phase, ctrl-osc, ctrl-tbl, ctrl-proofs, ctrl-ledger, ctrl-mlp)
    &[fspec(0,1,1), fspec(1,1,2), fspec(2,1,2), fspec(1,2,3), fspec(2,2,3), fspec(2,2,3)],
    // 5: lab (lab-p1, lab-p2, lab-p3, lab-p4)
    &[fspec(0,0,1), fspec(0,0,2), fspec(1,0,1), fspec(2,0,2)],
];

/// Solve 6-tier responsive frame states, 4K 3-col routing & auto-column-reclaim in pure #![no_std] Rust.
/// Writes `n` packed bytes to `out_ptr()`:
///   bits 0..2 = target_col (0=flow, 1=primary, 2=secondary, 3=col3)
///   bit 2 = folded, bit 3 = hidden, bit 4 = maximized
/// Returns packed u32:
///   bits 0..4 = vp_tier (0=phone,1=compact,2=laptop,3=wide,4=4k)
///   bits 4..8 = bucket (0=narrow,1=laptop,2=wide)
///   bit 8 = want3Col, bit 9 = colCollapsed, bits 16..24 = frame_count
#[unsafe(no_mangle)]
pub unsafe extern "C" fn solve_frames_layout(
    view_id: u32,
    vw_px: u32,
    drawer_open: u32,
    fold_set_mask: u32,
    fold_val_mask: u32,
    hide_mask: u32,
    max_idx: i32,
) -> u32 {
    if (view_id as usize) >= VIEW_SPECS.len() {
        return 0;
    }
    let base = heap_base();
    if !unsafe { ensure_bytes(base + OFF_BULK) } {
        return 0;
    }
    let specs = VIEW_SPECS[view_id as usize];
    let n = specs.len();
    let (vp_tier, bucket): (u32, u32) = if vw_px <= 767 {
        (0, 0)
    } else if vw_px <= 1100 {
        (1, 0)
    } else if vw_px <= 1479 {
        (2, 1)
    } else if vw_px <= 2159 {
        (3, 2)
    } else {
        (4, 2)
    };

    let has_two_cols = (specs[0] & 0x0c) != 0;
    let out = (base + OFF_OUT) as *mut u8;
    let mut col3_has_open = false;
    let mut sec_total = 0u32;
    let mut sec_vis_open = 0u32;

    let mut i = 0usize;
    while i < n {
        let sp = specs[i];
        let tier = sp & 3;
        let home = (sp >> 2) & 3;
        let c4k = (sp >> 4) & 3;
        let bit = 1u32 << i;
        let hidden = (hide_mask & bit) != 0;
        let is_max = max_idx == (i as i32);
        let default_folded = if vp_tier == 0 {
            tier != 0
        } else if vp_tier <= 2 {
            tier == 2
        } else {
            false
        };
        let mut folded = if (fold_set_mask & bit) != 0 {
            (fold_val_mask & bit) != 0
        } else {
            default_folded
        };
        if is_max { folded = false; }
        if c4k == 3 && !hidden && !folded { col3_has_open = true; }
        if home == 2 {
            sec_total += 1;
            if !hidden && !folded { sec_vis_open += 1; }
        }
        unsafe { *out.add(i) = ((folded as u8) << 2) | ((hidden as u8) << 3) | ((is_max as u8) << 4); }
        i += 1;
    }

    let want3 = has_two_cols && vp_tier == 4 && drawer_open == 0 && col3_has_open;
    let col_collapsed = has_two_cols && !want3 && vp_tier != 0 && sec_total > 0 && sec_vis_open == 0;

    i = 0;
    while i < n {
        let sp = specs[i];
        let home = (sp >> 2) & 3;
        let c4k = (sp >> 4) & 3;
        let target_col = if !has_two_cols {
            0u8
        } else if want3 {
            c4k
        } else if col_collapsed && home == 2 {
            1u8
        } else {
            home
        };
        unsafe { *out.add(i) |= target_col & 3; }
        i += 1;
    }

    vp_tier
        | (bucket << 4)
        | ((want3 as u32) << 8)
        | ((col_collapsed as u32) << 9)
        | ((n as u32) << 16)
}

/// Compute preset bitmasks `(fold_val_mask << 16) | fold_set_mask` for `preset_id`:
/// 0=reset, 1=full, 2=focus(P0), 3=audit(fold P0)
#[unsafe(no_mangle)]
pub extern "C" fn frame_preset_masks(view_id: u32, preset_id: u32) -> u32 {
    if (view_id as usize) >= VIEW_SPECS.len() || preset_id == 0 {
        return 0;
    }
    let specs = VIEW_SPECS[view_id as usize];
    let mut set_mask = 0u32;
    let mut val_mask = 0u32;
    let mut i = 0usize;
    while i < specs.len() {
        let tier = specs[i] & 3;
        set_mask |= 1u32 << i;
        let fold = match preset_id {
            1 => false,
            2 => tier != 0,
            3 => tier == 0,
            _ => false,
        };
        if fold { val_mask |= 1u32 << i; }
        i += 1;
    }
    (val_mask << 16) | set_mask
}

/// Compute right-column toggle mask (`]` shortcut) for `view_id` at `vw_px`.
#[unsafe(no_mangle)]
pub extern "C" fn frame_right_col_mask(view_id: u32, vw_px: u32) -> u32 {
    if (view_id as usize) >= VIEW_SPECS.len() {
        return 0;
    }
    let specs = VIEW_SPECS[view_id as usize];
    let is_4k = vw_px >= 2160;
    let mut mask = 0u32;
    let mut i = 0usize;
    while i < specs.len() {
        let home = (specs[i] >> 2) & 3;
        let c4k = (specs[i] >> 4) & 3;
        if (is_4k && c4k == 3) || (!is_4k && home == 2) {
            mask |= 1u32 << i;
        }
        i += 1;
    }
    mask
}

// ============================================================================
// 2. Bare-Metal Command Palette Prefix/Substring/Subsequence Fuzzy Ranker
// ============================================================================

#[inline(never)]
unsafe fn bytes_contains(hay: *const u8, hlen: usize, q: *const u8, qlen: usize) -> i32 {
    if qlen == 0 { return 0; }
    if qlen > hlen { return -1; }
    let lim = hlen - qlen;
    let mut i = 0usize;
    while i <= lim {
        let mut k = 0usize;
        while k < qlen && unsafe { *hay.add(i + k) == *q.add(k) } { k += 1; }
        if k == qlen { return i as i32; }
        i += 1;
    }
    -1
}

/// Rank NUL-delimited lowercase records in `bulk_ptr()[0..items_len]` against `query_ptr()[0..qlen]`.
/// Writes top matched indices as `u16` to `out_ptr()` and returns match count.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn palette_search(qlen: u32, items_len: u32) -> u32 {
    let base = heap_base();
    unsafe {
        let q = (base + OFF_QUERY) as *mut u8;
        let ql = (qlen as usize).min(256);
        let mut i = 0usize;
        while i < ql {
            let b = *q.add(i);
            if b >= b'A' && b <= b'Z' { *q.add(i) = b | 32; }
            i += 1;
        }
        let buf = (base + OFF_BULK) as *const u8;
        let ilen = items_len as usize;
        let scores = (base + OFF_SCORES) as *mut u32;
        let mut count = 0usize;
        let mut rec_idx = 0usize;
        let mut pos = 0usize;
        while pos < ilen && count < 128 {
            let start = pos;
            while pos < ilen && *buf.add(pos) != 0 { pos += 1; }
            let rlen = pos - start;
            if pos < ilen { pos += 1; }
            let rp = buf.add(start);
            let mut score = 0u32;
            if ql == 0 {
                score = 1000u32.saturating_sub(rec_idx as u32);
            } else {
                let hit = bytes_contains(rp, rlen, q, ql);
                if hit == 0 {
                    score = 500;
                } else if hit > 0 {
                    score = 300u32.saturating_sub(hit as u32).max(150);
                } else {
                    let mut qi = 0usize;
                    let mut ri = 0usize;
                    while qi < ql && ri < rlen {
                        if *rp.add(ri) == *q.add(qi) { qi += 1; }
                        ri += 1;
                    }
                    if qi == ql { score = 100u32.saturating_sub(ri as u32).max(1); }
                }
            }
            if score > 0 {
                *scores.add(count) = (score << 16) | (rec_idx as u32 & 0xFFFF);
                count += 1;
            }
            rec_idx += 1;
        }
        let mut a = 1usize;
        while a < count {
            let v = *scores.add(a);
            let mut b = a;
            while b > 0 && (*scores.add(b - 1) >> 16) < (v >> 16) {
                *scores.add(b) = *scores.add(b - 1);
                b -= 1;
            }
            *scores.add(b) = v;
            a += 1;
        }
        let out = (base + OFF_OUT) as *mut u16;
        let mut k = 0usize;
        while k < count {
            *out.add(k) = (*scores.add(k) & 0xFFFF) as u16;
            k += 1;
        }
        count as u32
    }
}

// ============================================================================
// 3. Bare-Metal Track 3 v1 (#lab) Hensen 2015 Admissibility, Heralding & ZIP
// ============================================================================

/// Exact u64 setting-conditional LHV admissibility check matching MicroKernel.lean.
/// (xi_den <= 10^9, win/loss/den <= 10^9 -> products <= 10^18 < u64::MAX = 1.84e19, zero u128 bloat!)
#[unsafe(no_mangle)]
pub extern "C" fn lab_check_admissible(
    win_num: u32,
    loss_num: u32,
    den: u32,
    xi_num: u32,
    xi_den: u32,
) -> u32 {
    if den == 0 || xi_den == 0 || xi_num > xi_den {
        return 0;
    }
    let lhs = (xi_num as u64) * (win_num as u64) + ((xi_den - xi_num) as u64) * (loss_num as u64);
    let rhs = (xi_den as u64) * (den as u64);
    if lhs <= rhs { 1 } else { 0 }
}

/// Zero-alloc single-pass UTF-8 integer Hensen 2015 heralding filter over `bulk_ptr()[0..csv_len]`.
/// Reads `spec_ptr()` (`i64[8]`): [ch0_lo, ch0_hi, ch1_lo, ch1_hi, sep, inv_min, ro_lo, ro_hi].
/// Writes `u32[41]` to `out_ptr()`:
///   [0..7]: totalRows, validTrials, rejWindow, rejSameCh, rejInvMark, rejExcite, malformed
///   [7]: kWins, [8]: matchesPublishedFig4a (0|1)
///   [9..25]: 4 settings x [same, diff, wins, losses]
///   [25..41]: 4 settings x [pp, pm, mp, mm]
#[unsafe(no_mangle)]
pub unsafe extern "C" fn lab_heralding_filter(csv_len: u32) -> u32 {
    let base = heap_base();
    unsafe {
        let data = (base + OFF_BULK) as *const u8;
        let len = csv_len as usize;
        let sp = (base + OFF_SPEC) as *const i64;
        let ch0_lo = *sp.add(0);
        let ch0_hi = *sp.add(1);
        let ch1_lo = *sp.add(2);
        let ch1_hi = *sp.add(3);
        let sep = *sp.add(4);
        let inv_min = *sp.add(5);
        let ro_lo = *sp.add(6);
        let ro_hi = *sp.add(7);

        let out = (base + OFF_OUT) as *mut u32;
        core::ptr::write_bytes(out, 0, 41);

        let mut total_rows = 0u32;
        let mut valid_trials = 0u32;
        let mut rej_win = 0u32;
        let mut rej_ch = 0u32;
        let mut rej_inv = 0u32;
        let mut rej_exc = 0u32;
        let mut malformed = 0u32;

        let mut pos = 0usize;
        while pos < len {
            let line_start = pos;
            while pos < len && *data.add(pos) != b'\n' { pos += 1; }
            let mut line_end = pos;
            if pos < len { pos += 1; }
            while line_end > line_start && *data.add(line_end - 1) <= b' ' { line_end -= 1; }
            let mut ls = line_start;
            while ls < line_end && *data.add(ls) <= b' ' { ls += 1; }
            if ls >= line_end || *data.add(ls) == b'#' { continue; }

            let mut vals = [0i64; 17];
            let mut col = 0usize;
            let mut cp = ls;
            let mut ok = true;
            while cp <= line_end && col < 17 {
                let cstart = cp;
                while cp < line_end && *data.add(cp) != b',' { cp += 1; }
                let cend = cp;
                if cp < line_end { cp += 1; }
                if col == 3 || col == 4 || col == 5 || col == 6 || col == 7 || col == 8 || col >= 11 {
                    let mut p2 = cstart;
                    while p2 < cend && *data.add(p2) <= b' ' { p2 += 1; }
                    let mut neg = false;
                    if p2 < cend && *data.add(p2) == b'-' { neg = true; p2 += 1; }
                    let dstart = p2;
                    let mut acc = 0i64;
                    while p2 < cend {
                        let b = *data.add(p2);
                        if b < b'0' || b > b'9' { break; }
                        acc = acc * 10 + (b - b'0') as i64;
                        p2 += 1;
                    }
                    if p2 == dstart { ok = false; break; }
                    vals[col] = if neg { -acc } else { acc };
                }
                col += 1;
            }
            if !ok || col < 17 {
                malformed += 1;
                continue;
            }

            total_rows += 1;
            let (t1, ch1, t2, ch2, a, b) = (vals[3], vals[4], vals[5], vals[6], vals[7], vals[8]);
            let (ro_a, ro_b, exc_a, exc_b, inv_a, inv_b) = (vals[11], vals[12], vals[13], vals[14], vals[15], vals[16]);

            let w1_ok = (ch1 == 0 && t1 >= ch0_lo && t1 < ch0_hi) || (ch1 == 1 && t1 >= ch1_lo && t1 < ch1_hi);
            let w2_ok = (ch2 == 0 && t2 >= ch0_lo + sep && t2 < ch0_hi + sep) || (ch2 == 1 && t2 >= ch1_lo + sep && t2 < ch1_hi + sep);
            if !w1_ok || !w2_ok { rej_win += 1; continue; }
            if ch1 == ch2 { rej_ch += 1; continue; }
            if !((inv_a == 0 || inv_a > inv_min) && (inv_b == 0 || inv_b > inv_min)) { rej_inv += 1; continue; }
            if exc_a != 0 || exc_b != 0 { rej_exc += 1; continue; }
            if (a != 0 && a != 1) || (b != 0 && b != 1) { malformed += 1; continue; }

            valid_trials += 1;
            let x = if ro_a > ro_lo && ro_a <= ro_hi { 1i32 } else { -1i32 };
            let y = if ro_b > ro_lo && ro_b <= ro_hi { 1i32 } else { -1i32 };
            let idx = (a * 2 + b) as usize;
            let sb = 9 + idx * 4;
            let is_same = x == y;
            if is_same { *out.add(sb) += 1; } else { *out.add(sb + 1) += 1; }
            let is_win = if a * b == 1 { !is_same } else { is_same };
            if is_win { *out.add(sb + 2) += 1; } else { *out.add(sb + 3) += 1; }
            let cb = 25 + idx * 4 + (if x == 1 { 0 } else { 2 }) + (if y == 1 { 0 } else { 1 });
            *out.add(cb) += 1;
        }

        let kwins = *out.add(11) + *out.add(15) + *out.add(19) + *out.add(23);
        const FIG4A: [u32; 8] = [46, 7, 63, 16, 46, 16, 10, 41];
        let mut exact = valid_trials == 245 && kwins == 196;
        let mut s = 0usize;
        while s < 4 && exact {
            if *out.add(9 + s * 4) != FIG4A[s * 2] || *out.add(10 + s * 4) != FIG4A[s * 2 + 1] {
                exact = false;
            }
            s += 1;
        }
        *out.add(0) = total_rows;
        *out.add(1) = valid_trials;
        *out.add(2) = rej_win;
        *out.add(3) = rej_ch;
        *out.add(4) = rej_inv;
        *out.add(5) = rej_exc;
        *out.add(6) = malformed;
        *out.add(7) = kwins;
        *out.add(8) = exact as u32;
        valid_trials
    }
}

/// Zero-alloc ZIP EOCD + Central Directory + Local File Header parser over `bulk_ptr()[0..zip_len]`.
/// Suffix sits at `query_ptr()[0..suf_len]`. Writes `[method, comp_size, uncomp_size, data_start, name_start, name_len]`
/// into `out_ptr()` (`u32[6]`). Returns 0 on success, else error code 1..6.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn lab_parse_zip(zip_len: u32, suf_len: u32) -> u32 {
    let base = heap_base();
    unsafe {
        let u8p = (base + OFF_BULK) as *const u8;
        let n = zip_len as usize;
        if n < 22 { return 1; }
        let rd16 = |off: usize| u16::from_le_bytes([*u8p.add(off), *u8p.add(off + 1)]) as usize;
        let rd32 = |off: usize| u32::from_le_bytes([*u8p.add(off), *u8p.add(off + 1), *u8p.add(off + 2), *u8p.add(off + 3)]) as usize;

        let min_off = n.saturating_sub(65557);
        let mut eocd = usize::MAX;
        let mut i = n - 22;
        loop {
            if rd32(i) == 0x06054b50 { eocd = i; break; }
            if i == min_off { break; }
            i -= 1;
        }
        if eocd == usize::MAX { return 2; }
        let cd_entries = rd16(eocd + 10);
        let mut pos = rd32(eocd + 16);
        let suf = (base + OFF_QUERY) as *const u8;
        let sl = (suf_len as usize).min(256);

        let mut e = 0usize;
        while e < cd_entries {
            let Some(name_start) = pos.checked_add(46) else { return 3; };
            if name_start > n || rd32(pos) != 0x02014b50 { return 3; }
            let method = rd16(pos + 10);
            let comp_size = rd32(pos + 20);
            let uncomp_size = rd32(pos + 24);
            let name_len = rd16(pos + 28);
            let extra_len = rd16(pos + 30);
            let cmt_len = rd16(pos + 32);
            let lfh = rd32(pos + 42);
            let Some(name_end) = name_start.checked_add(name_len) else { return 3; };
            let Some(next_pos) = name_end.checked_add(extra_len).and_then(|v| v.checked_add(cmt_len)) else { return 3; };
            if name_end > n { return 3; }
            pos = next_pos;

            if name_len >= sl {
                let cmp_off = name_start + name_len - sl;
                let mut ok = true;
                let mut k = 0usize;
                while k < sl {
                    let mut a = *u8p.add(cmp_off + k);
                    let mut b = *suf.add(k);
                    if a >= b'A' && a <= b'Z' { a |= 32; }
                    if b >= b'A' && b <= b'Z' { b |= 32; }
                    if a != b { ok = false; break; }
                    k += 1;
                }
                if ok {
                    let Some(lfh_hdr_end) = lfh.checked_add(30) else { return 5; };
                    if lfh_hdr_end > n || rd32(lfh) != 0x04034b50 { return 5; }
                    let Some(data_start) = lfh_hdr_end
                        .checked_add(rd16(lfh + 26))
                        .and_then(|v| v.checked_add(rd16(lfh + 28)))
                    else { return 5; };
                    let Some(data_end) = data_start.checked_add(comp_size) else { return 6; };
                    if data_end > n { return 6; }
                    let out = (base + OFF_OUT) as *mut u32;
                    *out.add(0) = method as u32;
                    *out.add(1) = comp_size as u32;
                    *out.add(2) = uncomp_size as u32;
                    *out.add(3) = data_start as u32;
                    *out.add(4) = name_start as u32;
                    *out.add(5) = name_len as u32;
                    return 0;
                }
            }
            e += 1;
        }
        4
    }
}

// ============================================================================
// 4. Bare-Metal Telemetry Histogram & Distribution Engine (#telemetry KPIs)
// ============================================================================

/// Zero-alloc equal-width histogram over `f64` values in `bulk_ptr()[0..count*8]`.
/// Writes `u32[bins]` (bins <= 32) at `out_ptr() + 0` and `f64[4]` `[lo, hi, valid, max_bin]` at `out_ptr() + 128`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_histogram(
    count: u32,
    bins: u32,
    min_val: f64,
    max_val: f64,
    positive_only: u32,
) -> u32 {
    let base = heap_base();
    unsafe {
        if !ensure_bytes(base + OFF_BULK) { return 0; }
        let out = (base + OFF_OUT) as *mut u32;
        let meta = (base + OFF_OUT + 128) as *mut f64;
        core::ptr::write_bytes(out, 0, 32);
        core::ptr::write_bytes(meta, 0, 4);
        let b = (bins as usize).clamp(1, 32);
        let n = count as usize;
        if n == 0 { return 0; }
        let inp = (base + OFF_BULK) as *const f64;
        let mut lo = min_val;
        let mut hi = max_val;
        let pos_only = positive_only != 0;
        if hi <= lo {
            lo = f64::INFINITY;
            hi = f64::NEG_INFINITY;
            let mut i = 0usize;
            while i < n {
                let v = *inp.add(i);
                if v.is_finite() && (!pos_only || v > 0.0) {
                    if v < lo { lo = v; }
                    if v > hi { hi = v; }
                }
                i += 1;
            }
            if !lo.is_finite() || !hi.is_finite() { return 0; }
            if hi <= lo { hi = lo + 1.0; }
        }
        let inv_span = (b as f64) / (hi - lo);
        let mut valid = 0u32;
        let mut max_bin = 0u32;
        let mut i = 0usize;
        while i < n {
            let v = *inp.add(i);
            if v.is_finite() && (!pos_only || v > 0.0) {
                let idx = if v <= lo {
                    0usize
                } else if v >= hi {
                    b - 1
                } else {
                    (((v - lo) * inv_span) as usize).min(b - 1)
                };
                let next = *out.add(idx) + 1;
                *out.add(idx) = next;
                if next > max_bin { max_bin = next; }
                valid += 1;
            }
            i += 1;
        }
        *meta.add(0) = lo;
        *meta.add(1) = hi;
        *meta.add(2) = valid as f64;
        *meta.add(3) = max_bin as f64;
        valid
    }
}

/// Zero-alloc custom-edge histogram over `f64` values at `bulk_ptr()[0..count*8]` with ascending
/// upper edges at `bulk_ptr()[count*8..(count+edge_count)*8]`. Writes `u32[edge_count+1]` at `out_ptr()`
/// and `f64[4]` `[first_edge, last_edge, valid, max_bin]` at `out_ptr() + 128`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compute_edge_histogram(
    count: u32,
    edge_count: u32,
    positive_only: u32,
) -> u32 {
    let base = heap_base();
    unsafe {
        if !ensure_bytes(base + OFF_BULK) { return 0; }
        let out = (base + OFF_OUT) as *mut u32;
        let meta = (base + OFF_OUT + 128) as *mut f64;
        core::ptr::write_bytes(out, 0, 32);
        core::ptr::write_bytes(meta, 0, 4);
        let n = count as usize;
        let ec = (edge_count as usize).min(31);
        if n == 0 || ec == 0 { return 0; }
        let inp = (base + OFF_BULK) as *const f64;
        let edges = inp.add(n);
        let pos_only = positive_only != 0;
        let mut valid = 0u32;
        let mut max_bin = 0u32;
        let mut i = 0usize;
        while i < n {
            let v = *inp.add(i);
            if v.is_finite() && (if pos_only { v > 0.0 } else { v >= 0.0 }) {
                let mut b = 0usize;
                while b < ec && v >= *edges.add(b) { b += 1; }
                let next = *out.add(b) + 1;
                *out.add(b) = next;
                if next > max_bin { max_bin = next; }
                valid += 1;
            }
            i += 1;
        }
        *meta.add(0) = *edges.add(0);
        *meta.add(1) = *edges.add(ec - 1);
        *meta.add(2) = valid as f64;
        *meta.add(3) = max_bin as f64;
        valid
    }
}

// ============================================================================
// 5. Bare-Metal #lab/pi Engines: BBP Hex Spigot & Bailey-Crandall Attractor
// ============================================================================

#[inline(never)]
fn fract01(x: f64) -> f64 {
    let mut f = x - ((x as i64) as f64);
    if f < 0.0 {
        f += 1.0;
    }
    if f >= 1.0 {
        f -= 1.0;
    }
    f
}

#[inline(always)]
fn sqrt_f64(x: f64) -> f64 {
    if x <= 0.0 {
        0.0
    } else {
        f64x2_extract_lane::<0>(f64x2_sqrt(f64x2_splat(x)))
    }
}

#[inline(never)]
fn sin_cos_turns(u: f64) -> (f64, f64) {
    const TAU: f64 = 6.283185307179586476925286766559;
    let f = fract01(u);
    let q = (f * 4.0 + 0.5) as u32;
    let r = (f - (q as f64) * 0.25) * TAU;
    let r2 = r * r;
    let s = r * (1.0 - r2 * (1.0 / 6.0 - r2 * (1.0 / 120.0 - r2 * (1.0 / 5040.0 - r2 * (1.0 / 362880.0 - r2 / 39916800.0)))));
    let c = 1.0 - r2 * (0.5 - r2 * (1.0 / 24.0 - r2 * (1.0 / 720.0 - r2 * (1.0 / 40320.0 - r2 / 3628800.0))));
    match q & 3 {
        0 => (s, c),
        1 => (c, -s),
        2 => (-s, -c),
        _ => (-c, s),
    }
}

#[inline(never)]
fn mul_mod_u64(mut a: u64, mut b: u64, m: u64) -> u64 {
    let mut res = 0u64;
    while b > 0 {
        if (b & 1) != 0 {
            res = res.wrapping_add(a);
            if res >= m {
                res -= m;
            }
        }
        a <<= 1;
        if a >= m {
            a -= m;
        }
        b >>= 1;
    }
    res
}

#[inline(never)]
fn pow16_mod(exp: u64, m: u64) -> u64 {
    if m <= 1 {
        return 0;
    }
    if exp == 0 {
        return 1;
    }
    let mut res = 1u64;
    let mut bit = 1u64 << (63 - exp.leading_zeros());
    let fast = m < (1u64 << 32);
    while bit > 0 {
        res = if fast { (res * res) % m } else { mul_mod_u64(res, res, m) };
        if (exp & bit) != 0 {
            res = if fast { (res << 4) % m } else { mul_mod_u64(res, 16 % m, m) };
        }
        bit >>= 1;
    }
    res
}

#[inline(never)]
fn bbp_s(j: u64, d: u64) -> f64 {
    let mut s = 0.0f64;
    let mut c = 0.0f64;
    let mut k = 0u64;
    while k <= d {
        let m = (k << 3) + j;
        let t = (pow16_mod(d - k, m) as f64) / (m as f64);
        let y = t - c;
        let next = s + y;
        c = (next - s) - y;
        s = next;
        if s >= 1.0 {
            s -= 1.0;
        }
        k += 1;
    }
    s -= c;
    let mut p = 0.0625f64;
    let mut i = 1u64;
    while i <= 15 {
        let t = p / (((d + i) << 3) + j) as f64;
        if t < 1e-17 {
            break;
        }
        s += t;
        p *= 0.0625;
        i += 1;
    }
    fract01(s)
}

#[inline(never)]
fn bbp_pi_fract(d: u64) -> f64 {
    fract01(4.0 * bbp_s(1, d) - 2.0 * bbp_s(4, d) - bbp_s(5, d) - bbp_s(6, d))
}

#[inline(never)]
fn pack_hex8(mut rem: f64) -> u32 {
    let mut bits = 0u32;
    let mut i = 0u32;
    while i < 8 {
        rem *= 16.0;
        let nib = (rem as u32) & 15;
        rem -= nib as f64;
        bits = (bits << 4) | nib;
        i += 1;
    }
    bits
}

/// Compute `chunks` (1..=16) consecutive 8-hex-digit words of pi starting at hex offset `d`,
/// writing packed big-endian `u32[chunks]` to `out_ptr()`. Returns chunks written.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn pi_bbp_span(d_lo: u32, d_hi: u32, chunks: u32) -> u32 {
    let base = heap_base();
    if !unsafe { ensure_bytes(base + OFF_BULK) } {
        return 0;
    }
    let d0 = ((d_hi as u64) << 32) | (d_lo as u64);
    let c = chunks.clamp(1, 16);
    let out = (base + OFF_OUT) as *mut u32;
    let mut i = 0u32;
    while i < c {
        unsafe { *out.add(i as usize) = pack_hex8(bbp_pi_fract(d0 + (i as u64) * 8)); }
        i += 1;
    }
    c
}

#[inline(never)]
fn bc_r(n: u64) -> f64 {
    let nf = n as f64;
    ((120.0 * nf - 89.0) * nf + 16.0)
        / ((((512.0 * nf - 1024.0) * nf + 712.0) * nf - 206.0) * nf + 21.0)
}

#[inline(never)]
fn bc_tail(n: u64) -> f64 {
    let mut sum = 0.0f64;
    let mut p = 0.0625f64;
    let mut j = 1u64;
    while j <= 14 {
        let t = bc_r(n + j) * p;
        sum += t;
        if t < 1e-17 {
            break;
        }
        p *= 0.0625;
        j += 1;
    }
    sum
}

#[inline(never)]
fn accum_harmonics(u: f64, re: &mut [f64; 8], im: &mut [f64; 8]) {
    let (s1, c1) = sin_cos_turns(u);
    let mut cr = c1;
    let mut ci = s1;
    let mut m = 0usize;
    while m < 8 {
        re[m] += cr;
        im[m] += ci;
        let nr = cr * c1 - ci * s1;
        ci = cr * s1 + ci * c1;
        cr = nr;
        m += 1;
    }
}

#[inline(never)]
fn diaphony8(re: &[f64; 8], im: &[f64; 8], inv_k2: f64) -> f64 {
    const SIX_OVER_PI2: f64 = 0.6079271018540266;
    let mut acc = 0.0f64;
    let mut j = 0usize;
    while j < 8 {
        let jf = (j + 1) as f64;
        acc += (re[j] * re[j] + im[j] * im[j]) / (jf * jf);
        j += 1;
    }
    sqrt_f64(SIX_OVER_PI2 * inv_k2 * acc)
}

#[inline(never)]
fn bc_step_pi(k: u32, x: f64, exact: bool) -> f64 {
    let k64 = k as u64;
    if exact && (k == 1 || (k & 7) == 0) {
        fract01(bbp_pi_fract(k64 - 1) - bc_tail(k64))
    } else {
        fract01(16.0 * x + bc_r(k64))
    }
}

#[inline(never)]
fn chi2_and_empty(hist: *const u32, b: usize, n_steps: u32) -> (f64, u32) {
    let exp_bin = (n_steps as f64) / (b as f64);
    let mut chi2 = 0.0f64;
    let mut empty = 0u32;
    let mut bi = 0usize;
    while bi < b {
        let c = unsafe { *hist.add(bi) };
        if c == 0 {
            empty += 1;
        }
        let diff = (c as f64) - exp_bin;
        chi2 += (diff * diff) / exp_bin;
        bi += 1;
    }
    (chi2, empty)
}

#[inline(never)]
fn pow16_neg(shift: u64) -> f64 {
    let bits_neg = shift << 2;
    if bits_neg <= 1022 {
        f64::from_bits((1023 - bits_neg) << 52)
    } else if bits_neg <= 1074 {
        f64::from_bits(1u64 << (1074 - bits_neg))
    } else {
        0.0
    }
}

#[inline(never)]
fn barrier_orbit_at(m: u64, k0: &mut u64) -> f64 {
    let n = m - 1;
    while (*k0) * (*k0) + 3 * (*k0) + 3 <= n {
        *k0 += 1;
    }
    let mut acc = 0.0f64;
    let mut j = 0u64;
    while j < 4 {
        let k = *k0 + j;
        if k > n {
            break;
        }
        let ek = k * k + 3 * k + 3;
        acc += pow16_neg(ek - n);
        j += 1;
    }
    acc
}

/// Step the Bailey-Crandall (2001) chaotic recurrence `x_n = (16 * x_{n-1} + R(n)) mod 1`
/// alongside the Weyl exponential-sum spiral `(1/k) sum e^{2 pi i h x_n}` and multi-harmonic
/// Weyl diaphony discrepancy comparing `{16^n * pi}` (via `x_n`) against linear `{n * pi}`.
/// `mode = 0`: free-running f64 chaotic shadow (up to 50,000 steps).
/// `mode = 1`: BBP-anchored exact Bailey-Crandall orbit of pi (re-anchored every 8 steps, up to 2,048 steps).
/// Writes `u32[32]` histogram at `out_ptr() + 0`, `f64[8]` summary at `out_ptr() + 128`,
/// and `M <= 256` checkpoint tuples `[k, wh_re, wh_im, diaph_bc, diaph_lin, tail_k]` at `bulk_ptr()`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn pi_bailey_crandall_run(
    steps: u32,
    harmonic: u32,
    bins: u32,
    mode: u32,
) -> u32 {
    const PI: f64 = 3.141592653589793;

    let base = heap_base();
    if !unsafe { ensure_bytes(base + OFF_BULK + 256 * 48) } {
        return 0;
    }
    let exact_mode = mode != 0;
    let n_steps = steps.clamp(1, if exact_mode { 2048 } else { 50_000 });
    let h = harmonic.clamp(1, 32) as f64;
    let b = (bins as usize).clamp(4, 32);

    let out_hist = (base + OFF_OUT) as *mut u32;
    let out_meta = (base + OFF_OUT + 128) as *mut f64;
    let out_pts = (base + OFF_BULK) as *mut f64;

    unsafe {
        core::ptr::write_bytes(out_hist, 0, 32);
        core::ptr::write_bytes(out_meta, 0, 8);
    }

    let mut x = 0.0f64;
    let mut wh_re = 0.0f64;
    let mut wh_im = 0.0f64;
    let mut bc_re = [0.0f64; 8];
    let mut bc_im = [0.0f64; 8];
    let mut lin_re = [0.0f64; 8];
    let mut lin_im = [0.0f64; 8];

    let stride = ((n_steps + 139) / 140).max(if n_steps > 256 { 2 } else { 1 });
    let mut next_sample = 1u32;
    let mut sample_cnt = 0usize;

    let mut k = 1u32;
    while k <= n_steps {
        let k64 = k as u64;
        x = bc_step_pi(k, x, exact_mode);

        let bin = ((x * (b as f64)) as usize).min(b - 1);
        unsafe { *out_hist.add(bin) += 1; }

        let (sh, ch) = sin_cos_turns(h * x);
        wh_re += ch;
        wh_im += sh;

        let kf = k as f64;
        accum_harmonics(x, &mut bc_re, &mut bc_im);
        accum_harmonics(kf * PI, &mut lin_re, &mut lin_im);

        if k == n_steps || ((k <= 24 || k >= next_sample) && sample_cnt < 255) {
            let inv_k = 1.0 / kf;
            let inv_k2 = inv_k * inv_k;
            let p = sample_cnt * 6;
            unsafe {
                *out_pts.add(p) = kf;
                *out_pts.add(p + 1) = wh_re * inv_k;
                *out_pts.add(p + 2) = wh_im * inv_k;
                *out_pts.add(p + 3) = diaphony8(&bc_re, &bc_im, inv_k2);
                *out_pts.add(p + 4) = diaphony8(&lin_re, &lin_im, inv_k2);
                *out_pts.add(p + 5) = bc_tail(k64);
            }
            sample_cnt += 1;
            next_sample = k.saturating_add((k / 10).max(1).min(stride));
        }
        k += 1;
    }

    let inv_n = 1.0 / (n_steps as f64);
    let inv_n2 = inv_n * inv_n;
    let wre = wh_re * inv_n;
    let wim = wh_im * inv_n;
    let (chi2, _) = chi2_and_empty(out_hist, b, n_steps);

    unsafe {
        *out_meta.add(0) = x;
        *out_meta.add(1) = wre;
        *out_meta.add(2) = wim;
        *out_meta.add(3) = sqrt_f64(wre * wre + wim * wim);
        *out_meta.add(4) = diaphony8(&bc_re, &bc_im, inv_n2);
        *out_meta.add(5) = diaphony8(&lin_re, &lin_im, inv_n2);
        *out_meta.add(6) = bc_tail(n_steps as u64);
        *out_meta.add(7) = chi2;
    }
    sample_cnt as u32
}

/// Side-by-side bare-metal simulator comparing real pi's `baileyCrandallOrbit` against the
/// exact Lean-proved `HypothesisABarrier.barrierOrbit` (`barrierKick(n) = 1/16^(n^2+2)`,
/// `barrierAlpha = sum 1/16^(k^2+3k+3)`), illustrating `decay_and_irrationality_insufficient_for_hypothesisA`
/// and Pyateckii-Shapiro Hot-Spot cylinder blowup.
/// Writes `u32[16]` pi_hist at `out_ptr() + 0`, `u32[16]` barrier_hist at `out_ptr() + 64`,
/// `f64[18]` summary at `out_ptr() + 128`, and `M <= 256` tuples
/// `[k, pi_re, pi_im, bar_re, bar_im, pi_hs_k1, bar_hs_k1, bar_x]` at `bulk_ptr()`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn pi_counter_barrier_run(
    steps: u32,
    harmonic: u32,
    exact_pi: u32,
) -> u32 {
    let base = heap_base();
    if !unsafe { ensure_bytes(base + OFF_BULK + 256 * 64) } {
        return 0;
    }
    let exact = exact_pi != 0;
    let n_steps = steps.clamp(1, if exact { 2048 } else { 16_384 });
    let h = harmonic.clamp(1, 32) as f64;

    let pi_hist = (base + OFF_OUT) as *mut u32;
    let bar_hist = (base + OFF_OUT + 64) as *mut u32;
    let out_meta = (base + OFF_OUT + 128) as *mut f64;
    let out_pts = (base + OFF_BULK) as *mut f64;

    unsafe {
        core::ptr::write_bytes(pi_hist, 0, 32);
        core::ptr::write_bytes(out_meta, 0, 18);
    }

    let mut x_pi = 0.0f64;
    let mut x_bar = 0.0f64;
    let mut k0 = 0u64;
    let mut pi_re = 0.0f64;
    let mut pi_im = 0.0f64;
    let mut bar_re = 0.0f64;
    let mut bar_im = 0.0f64;
    let mut pi_max_bin = 0u32;
    let mut bar_max_bin = 0u32;
    let mut pi_z2 = 0u32;
    let mut bar_z2 = 0u32;
    let mut bar_max_x = 0.0f64;
    let mut bar_bin1 = 0u32;

    let stride = ((n_steps + 139) / 140).max(if n_steps > 256 { 2 } else { 1 });
    let mut next_sample = 1u32;
    let mut sample_cnt = 0usize;

    let mut k = 1u32;
    while k <= n_steps {
        let k64 = k as u64;
        x_pi = bc_step_pi(k, x_pi, exact);
        x_bar = barrier_orbit_at(k64, &mut k0);

        let b_pi = ((x_pi * 16.0) as usize).min(15);
        let b_bar = ((x_bar * 16.0) as usize).min(15);
        unsafe {
            let np = *pi_hist.add(b_pi) + 1;
            *pi_hist.add(b_pi) = np;
            if np > pi_max_bin { pi_max_bin = np; }
            let nb = *bar_hist.add(b_bar) + 1;
            *bar_hist.add(b_bar) = nb;
            if nb > bar_max_bin { bar_max_bin = nb; }
        }
        if x_pi < (1.0 / 256.0) { pi_z2 += 1; }
        if x_bar < (1.0 / 256.0) { bar_z2 += 1; }
        if x_bar > bar_max_x { bar_max_x = x_bar; }
        if b_bar >= 1 { bar_bin1 += 1; }

        let (sp, cp) = sin_cos_turns(h * x_pi);
        pi_re += cp;
        pi_im += sp;
        let (sb, cb) = sin_cos_turns(h * x_bar);
        bar_re += cb;
        bar_im += sb;

        if k == n_steps || ((k <= 24 || k >= next_sample) && sample_cnt < 255) {
            let kf = k as f64;
            let inv_k = 1.0 / kf;
            let p = sample_cnt * 8;
            unsafe {
                *out_pts.add(p) = kf;
                *out_pts.add(p + 1) = pi_re * inv_k;
                *out_pts.add(p + 2) = pi_im * inv_k;
                *out_pts.add(p + 3) = bar_re * inv_k;
                *out_pts.add(p + 4) = bar_im * inv_k;
                *out_pts.add(p + 5) = 16.0 * (pi_max_bin as f64) * inv_k;
                *out_pts.add(p + 6) = 16.0 * (bar_max_bin as f64) * inv_k;
                *out_pts.add(p + 7) = x_bar;
            }
            sample_cnt += 1;
            next_sample = k.saturating_add((k / 10).max(1).min(stride));
        }
        k += 1;
    }

    let inv_n = 1.0 / (n_steps as f64);
    let pi_wre = pi_re * inv_n;
    let pi_wim = pi_im * inv_n;
    let bar_wre = bar_re * inv_n;
    let bar_wim = bar_im * inv_n;
    let (pi_chi2, _) = chi2_and_empty(pi_hist, 16, n_steps);
    let (bar_chi2, bar_empty) = chi2_and_empty(bar_hist, 16, n_steps);

    unsafe {
        *out_meta.add(0) = x_pi;
        *out_meta.add(1) = pi_wre;
        *out_meta.add(2) = pi_wim;
        *out_meta.add(3) = sqrt_f64(pi_wre * pi_wre + pi_wim * pi_wim);
        *out_meta.add(4) = pi_chi2;
        *out_meta.add(5) = 16.0 * (pi_max_bin as f64) * inv_n;
        *out_meta.add(6) = 256.0 * (pi_z2 as f64) * inv_n;
        *out_meta.add(7) = bc_r(n_steps as u64);
        *out_meta.add(8) = x_bar;
        *out_meta.add(9) = bar_wre;
        *out_meta.add(10) = bar_wim;
        *out_meta.add(11) = sqrt_f64(bar_wre * bar_wre + bar_wim * bar_wim);
        *out_meta.add(12) = bar_chi2;
        *out_meta.add(13) = 16.0 * (bar_max_bin as f64) * inv_n;
        *out_meta.add(14) = 256.0 * (bar_z2 as f64) * inv_n;
        *out_meta.add(15) = bar_max_x;
        *out_meta.add(16) = bar_bin1 as f64;
        *out_meta.add(17) = bar_empty as f64;
    }
    sample_cnt as u32
}

// ============================================================================
// 6. Bare-Metal #lab/zeta Engines: 1D Ring Fermion Slater DPP & SLOCC/Prime-Box
// ============================================================================

#[inline(never)]
fn clamp_f64(x: f64, lo: f64, hi: f64) -> f64 {
    if x != x || x < lo { lo } else if x > hi { hi } else { x }
}

#[inline(never)]
fn ln_f64(x: f64) -> f64 {
    if x <= 0.0 { return 0.0; }
    let bits = x.to_bits();
    let mut e = ((bits >> 52) & 0x7ff) as i32 - 1023;
    let mut m = f64::from_bits((bits & 0x000f_ffff_ffff_ffff) | 0x3ff0_0000_0000_0000);
    if m > 1.4142135623730951 { m *= 0.5; e += 1; }
    let t = (m - 1.0) / (m + 1.0);
    let t2 = t * t;
    let p = 1.0 + t2 * (1.0 / 3.0 + t2 * (0.2 + t2 * (1.0 / 7.0 + t2 * (1.0 / 9.0 + t2 / 11.0))));
    (e as f64) * 0.6931471805599453 + 2.0 * t * p
}

#[inline(never)]
fn exp_neg_f64(x: f64) -> f64 {
    const LN2: f64 = 0.6931471805599453;
    if x <= 0.0 { return 1.0; }
    if x >= 709.0 { return 0.0; }
    let k = (x / LN2 + 0.5) as i32;
    let r = (k as f64) * LN2 - x;
    let p = 1.0 + r * (1.0 + r * (0.5 + r * (1.0 / 6.0 + r * (1.0 / 24.0 + r / 120.0))));
    p * f64::from_bits(((1023 - k) as u64) << 52)
}

#[inline(never)]
fn h2_nats(p: f64) -> f64 {
    if p <= 1e-15 || p >= 1.0 - 1e-15 { 0.0 } else { -(p * ln_f64(p) + (1.0 - p) * ln_f64(1.0 - p)) }
}

#[inline(never)]
fn pos0(x: f64) -> f64 {
    if x > 0.0 { x } else { 0.0 }
}

/// Bare-metal 1D ring N-fermion Slater 2-point DPP correlation R_2^(N)(0, r/N) vs Dyson 1 - sinc^2(pi*r).
/// Writes `samples` tuples `[r, r2_finite_n, r2_dyson, sinc2_val]` (`f64[4]`) at `bulk_ptr()`,
/// and `f64[6]` summary `[r2_at_0, quad_coeff_n, quad_coeff_inf, max_abs_diff, poisson_ctrl, n]` at `out_ptr()`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn zeta_fermion_dpp_sweep(
    n_fermions: u32,
    r_max: f64,
    samples: u32,
) -> u32 {
    const PI: f64 = 3.141592653589793;
    const PI2_OVER_3: f64 = 3.289868133696453;
    let base = heap_base();
    let m = if samples < 2 { 2 } else if samples > 256 { 256 } else { samples } as usize;
    if !unsafe { ensure_bytes(base + OFF_BULK + m * 32) } { return 0; }
    let n = (if n_fermions < 2 { 2 } else if n_fermions > 128 { 128 } else { n_fermions }) as f64;
    let rmax = clamp_f64(r_max, 0.05, 8.0);
    let pts = (base + OFF_BULK) as *mut f64;
    let out = (base + OFF_OUT) as *mut f64;
    let step = rmax / ((m - 1) as f64);
    let mut max_diff = 0.0f64;
    let mut i = 0usize;
    while i < m {
        let r = (i as f64) * step;
        let (mut r2_n, mut r2_inf, mut sinc2) = (0.0, 0.0, 1.0);
        if r > 1e-12 {
            let sp = sin_cos_turns(0.5 * r).0;
            let sn = sin_cos_turns(0.5 * r / n).0;
            let kn = if sn.abs() < 1e-15 { 1.0 } else { sp / (n * sn) };
            let sc = sp / (PI * r);
            sinc2 = sc * sc;
            r2_n = pos0(1.0 - kn * kn);
            r2_inf = pos0(1.0 - sinc2);
            let d = (r2_n - r2_inf).abs();
            if d > max_diff { max_diff = d; }
        }
        unsafe {
            *pts.add(i * 4) = r;
            *pts.add(i * 4 + 1) = r2_n;
            *pts.add(i * 4 + 2) = r2_inf;
            *pts.add(i * 4 + 3) = sinc2;
        }
        i += 1;
    }
    unsafe {
        *out.add(0) = 0.0;
        *out.add(1) = PI2_OVER_3 * (1.0 - 1.0 / (n * n));
        *out.add(2) = PI2_OVER_3;
        *out.add(3) = max_diff;
        *out.add(4) = 1.0;
        *out.add(5) = n;
    }
    m as u32
}

/// Bare-metal Procrustean 2-qubit SLOCC filter, unit-diagonal Schur-Hadamard CPTPMap dephasing contrast,
/// and Fin 3 x Fin 2 (2^a * 3^b <= C) multiplicative prime-box vs additive-cutoff entanglement inspector.
/// Writes `f64[16]` summary at `out_ptr()` and `65` sweep points `[phi, s_post_nats, p_succ]` (`f64[3]`) at `bulk_ptr()`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn zeta_slocc_prime_bench(
    theta: f64,
    filter_phi: f64,
    hadamard_c: f64,
    cutoff_c: u32,
    beta: f64,
) -> u32 {
    const INV_TAU: f64 = 0.15915494309189535;
    const HALF_PI: f64 = 1.5707963267948966;
    const QUART_PI: f64 = 0.7853981633974483;
    const CURVE_N: usize = 65;

    let base = heap_base();
    if !unsafe { ensure_bytes(base + OFF_BULK + CURVE_N * 24) } { return 0; }
    let th = clamp_f64(theta, 0.01, QUART_PI);
    let ph = clamp_f64(filter_phi, 0.0, HALF_PI);
    let c = clamp_f64(hadamard_c, -1.0, 1.0);
    let b_param = clamp_f64(beta, 0.0, 4.0);

    let (st, ct) = sin_cos_turns(th * INV_TAU);
    let p0 = ct * ct;
    let p1 = st * st;
    let s_init = h2_nats(p0);

    let mut q0_sel = 0.0f64;
    let mut sp_sel = 0.0f64;
    let mut ps_sel = 0.0f64;
    let pts = (base + OFF_BULK) as *mut f64;
    let mut k = 0usize;
    while k <= CURVE_N {
        let phi_k = if k == CURVE_N { ph } else { HALF_PI * (k as f64) * (1.0 / 64.0) };
        let (sf, cf) = sin_cos_turns(phi_k * INV_TAU);
        let m = if sf > cf { sf } else { cf };
        let inv_m = if m > 1e-15 { 1.0 / m } else { 1.0 };
        let w0 = (sf * inv_m * ct) * (sf * inv_m * ct);
        let w1 = (cf * inv_m * st) * (cf * inv_m * st);
        let ps = w0 + w1;
        let q0 = if ps > 1e-30 { w0 / ps } else { 0.0 };
        let sp = h2_nats(q0);
        if k == CURVE_N {
            q0_sel = q0;
            sp_sel = sp;
            ps_sel = ps;
        } else {
            let p = k * 3;
            unsafe {
                *pts.add(p) = phi_k;
                *pts.add(p + 1) = sp;
                *pts.add(p + 2) = ps;
            }
        }
        k += 1;
    }

    let diff = p0 - p1;
    let s_had_deph = h2_nats(0.5 * (1.0 + sqrt_f64(diff * diff + 4.0 * c * c * p0 * p1)));
    let mi_had = pos0(2.0 * s_init - s_had_deph);

    let w2 = exp_neg_f64(0.34657359027997264 * b_param);
    let w3 = exp_neg_f64(0.5493061443340549 * b_param);
    let cut = if cutoff_c < 1 { 1 } else { cutoff_c };
    let (mut g00, mut g11, mut g01) = (0.0f64, 0.0f64, 0.0f64);
    let (mut mask, mut active_cnt) = (0u32, 0u32);
    let (mut pow2, mut wa, mut a) = (1u32, 1.0f64, 0usize);
    while a < 3 {
        let m0 = if pow2 <= cut { mask |= 1u32 << a; active_cnt += 1; wa } else { 0.0 };
        let m1 = if pow2 * 3 <= cut { mask |= 1u32 << (a + 3); active_cnt += 1; wa * w3 } else { 0.0 };
        g00 += m0 * m0;
        g11 += m1 * m1;
        g01 += m0 * m1;
        pow2 <<= 1;
        wa *= w2;
        a += 1;
    }
    let tr = g00 + g11;
    let inv_tr = if tr > 1e-30 { 1.0 / tr } else { 0.0 };
    let det = pos0((g00 * g11 - g01 * g01) * inv_tr * inv_tr);
    let eb0 = 0.5 * (1.0 + sqrt_f64(pos0(1.0 - 4.0 * det)));
    let s_prime = h2_nats(eb0);

    let out = (base + OFF_OUT) as *mut f64;
    unsafe {
        *out.add(0) = s_init;
        *out.add(1) = sp_sel;
        *out.add(2) = ps_sel;
        *out.add(3) = q0_sel;
        *out.add(4) = if p0 > 1e-12 && p1 > 1e-12 { 2.0 } else { 1.0 };
        *out.add(5) = if q0_sel > 1e-12 && q0_sel < 1.0 - 1e-12 { 2.0 } else { 1.0 };
        *out.add(6) = s_had_deph;
        *out.add(7) = mi_had;
        *out.add(8) = s_prime;
        *out.add(9) = 2.0 * s_prime;
        *out.add(10) = det;
        *out.add(11) = if det > 1e-12 { 2.0 } else { 1.0 };
        *out.add(12) = active_cnt as f64;
        *out.add(13) = mask as f64;
        *out.add(14) = eb0;
        *out.add(15) = 1.0 - eb0;
    }
    CURVE_N as u32
}

// ============================================================================
// 7. Bare-Metal #lab/silicon Engines: SKY130 CMOS VTC & Dual-Phase DFF Scope
// ============================================================================

/// SKY130 CMOS inverter VTC & 4-valued switch lattice (`f32` normalized `vout/vdd`).
/// Writes `samples + 1` normalized `vout/vdd` (`f32`) at `bulk_ptr()` (slot `samples` = operating point).
/// Returns `(lattice << 16) | samples` (`lattice` in `0..=3`: Low0, High1, MetaX, ShortConflict).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn silicon_cmos_vtc(
    vdd: f32, vtn: f32, vtp: f32, vin: f32, _fo: u32, mut_id: u32, samples: u32,
) -> u32 {
    let m = if samples > 128 { 128 } else { samples };
    let pts = (heap_base() + OFF_BULK) as *mut f32;
    let col = mut_id.wrapping_sub(3) < 2;
    let h = 0.5 / vdd;
    let mid = (if mut_id == 2 { 0.25 } else { 0.5 }) - (if mut_id == 1 { vtn * h } else { 0.0 });
    let hdv = if col { 0.0625 } else { mid };
    let u_m = mid + (vtn - vtp) * h;
    let k = if col { 8.0 } else { 48.0 };
    let op_u = if mut_id == 5 { u_m } else { vin * (h + h) };
    let du = 1.0 / (m - 1) as f32;
    let mut uo = 0.0f32;
    let mut i = 0u32;
    while i <= m {
        let u = if i == m { op_u } else { i as f32 * du };
        let z = k * (u_m - u);
        uo = mid + hdv * z / (1.0 + z.abs());
        unsafe { *pts.add(i as usize) = uo; }
        i += 1;
    }
    let mut lat: u32 = 2;
    if uo <= 0.35 { lat = 0; }
    if (mut_id.wrapping_sub(1) > 3) & (uo >= 0.65) { lat = 1; }
    if mut_id == 3 { lat = 3; }
    m | (lat << 16)
}

/// Dual-phase master-slave DFF timing oscilloscope (`Q_master` in quarter-steps `0..=4` -> `0.0..=1.0`).
/// Writes `steps` quarter-step `u8` samples at `bulk_ptr()`.
/// Returns `(p1_end_ps << 16) | (final_lattice << 8) | steps`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn silicon_dff_waveform(
    ts: u32, th: u32, de: u32, ov_in: u32, mut_id: u32, steps: u32,
) -> u32 {
    let n = if steps > 160 { 160 } else { steps };
    let pts = (heap_base() + OFF_BULK) as *mut u8;
    let ov = if (mut_id == 6) & (ov_in < 60) { 60 } else { ov_in };
    let p1 = if ov > 0 { 500 + (ov >> 1) } else { 480 };
    let p2 = 1000 - p1;
    let flat = mut_id.wrapping_sub(2) < 3;
    let mut fl: u32 = ((de + ts < p1) as u32) << ((mut_id == 1) as u32);
    if ((de + ts >= p1) & (de <= p1 + th)) | flat | (mut_id == 5) { fl = 2; }
    if (mut_id == 3) | (ov > 0) { fl = 3; }
    let dt = 1000.0 / (n - 1) as f32;
    let mut i = 0u32;
    while i < n {
        let t = (i as f32 * dt) as u32;
        let mut q: u8 = if fl < 2 { (fl as u8) << 2 } else { ((i & 2) | 1) as u8 };
        if t <= p1 { q = ((t >= de) as u8) << 2; }
        if flat | ((fl == 3) & (t >= p2)) { q = 2; }
        unsafe { *pts.add(i as usize) = q; }
        i += 1;
    }
    (p1 << 16) | (fl << 8) | n
}

// ============================================================================
// 8. Bare-Metal What-If Transitive Purity & Marginal Debt Unlock Simulator
// ============================================================================

/// Lowest start of the arena. A larger bulk input moves it up, see `wi_make_room`.
const OFF_WHATIF_ARENA: usize = 0x20_0000;
const WI_MAX_RANK: usize = 128;

struct WhatIfState {
    v: usize,
    proj_total: u32,
    flags_ptr: usize,
    in_off_ptr: usize,
    in_adj_ptr: usize,
    base_taint_ptr: usize,
    sim_taint_ptr: usize,
    cleared_ptr: usize,
    queue_ptr: usize,
    unlocked_ptr: usize,
    rank_ptr: usize,
    end: usize,
}

static mut WI: WhatIfState = WhatIfState {
    v: 0, proj_total: 0,
    flags_ptr: 0, in_off_ptr: 0, in_adj_ptr: 0,
    base_taint_ptr: 0, sim_taint_ptr: 0, cleared_ptr: 0,
    queue_ptr: 0, unlocked_ptr: 0, rank_ptr: 0, end: 0,
};

/// Moves a loaded arena above `bulk_end`, so that a large bulk input does not overwrite it.
unsafe fn wi_make_room(bulk_end: usize) -> bool {
    unsafe {
        let start = WI.flags_ptr;
        if WI.v == 0 || bulk_end <= start { return true; }
        // `bulk_end` is inside the memory here, so this cannot overflow.
        let by = ((bulk_end + 3) & !3) - start;
        if !ensure_bytes(WI.end + by) { return false; }
        core::ptr::copy(start as *const u8, (start + by) as *mut u8, WI.end - start);
        WI.flags_ptr += by;
        WI.in_off_ptr += by;
        WI.in_adj_ptr += by;
        WI.base_taint_ptr += by;
        WI.sim_taint_ptr += by;
        WI.cleared_ptr += by;
        WI.queue_ptr += by;
        WI.unlocked_ptr += by;
        WI.rank_ptr += by;
        WI.end += by;
        true
    }
}

#[inline(always)]
unsafe fn wi_rd32(base: usize, off: usize) -> u32 {
    unsafe {
        let p = (base + off) as *const u8;
        u32::from_le_bytes([*p, *p.add(1), *p.add(2), *p.add(3)])
    }
}

/// Marks everything downstream of the first `tail` queue entries in `seen`. Returns the new queue length.
unsafe fn wi_drain(seen: *mut u8, mut tail: usize) -> usize {
    unsafe {
        let in_off = WI.in_off_ptr as *const u32;
        let in_adj = WI.in_adj_ptr as *const u32;
        let q = WI.queue_ptr as *mut u32;
        let mut head = 0usize;
        while head < tail {
            let cur = *q.add(head) as usize;
            head += 1;
            let mut k = *in_off.add(cur) as usize;
            let end = *in_off.add(cur + 1) as usize;
            while k < end {
                let nxt = *in_adj.add(k) as usize;
                if *seen.add(nxt) == 0 {
                    *seen.add(nxt) = 1;
                    *q.add(tail) = nxt as u32;
                    tail += 1;
                }
                k += 1;
            }
        }
        tail
    }
}

/// Reads the ids that count as proved from `query_ptr()` into the `cleared` table.
unsafe fn wi_load_cleared(clear_count: u32) -> *mut u8 {
    unsafe {
        let cleared = WI.cleared_ptr as *mut u8;
        core::ptr::write_bytes(cleared, 0, WI.v);
        let ids = (heap_base() + OFF_QUERY) as *const u32;
        let cc = (clear_count as usize).min(64);
        let mut i = 0usize;
        while i < cc {
            let id = *ids.add(i) as usize;
            if id < WI.v { *cleared.add(id) = 1; }
            i += 1;
        }
        cleared
    }
}

/// Run reverse-CSR taint BFS from all uncleared roots with `(flags[i] & debt_mask) != 0`.
/// Writes `taint_out[0..v]` (1=tainted, 0=clean) and returns count of transitively pure project modules.
unsafe fn wi_bfs_pure(debt_mask: u32, use_cleared: bool, taint_out: *mut u8) -> u32 {
    unsafe {
        let v = WI.v;
        let flags = WI.flags_ptr as *const u16;
        let cleared = WI.cleared_ptr as *const u8;
        let q = WI.queue_ptr as *mut u32;
        core::ptr::write_bytes(taint_out, 0, v);
        let mut tail = 0usize;
        let mut i = 0usize;
        while i < v {
            let f = *flags.add(i) as u32;
            if (f & debt_mask) != 0 && (!use_cleared || *cleared.add(i) == 0) {
                *taint_out.add(i) = 1;
                *q.add(tail) = i as u32;
                tail += 1;
            }
            i += 1;
        }
        wi_drain(taint_out, tail);
        let mut pure = 0u32;
        i = 0;
        while i < v {
            if ((*flags.add(i) & 8) == 0) && (*taint_out.add(i) == 0) {
                pure += 1;
            }
            i += 1;
        }
        pure
    }
}

/// Count raw downstream project blast radius from a single node `root`.
unsafe fn wi_single_blast(root: usize) -> u32 {
    unsafe {
        let v = WI.v;
        let flags = WI.flags_ptr as *const u16;
        let seen = WI.sim_taint_ptr as *mut u8;
        let q = WI.queue_ptr as *mut u32;
        core::ptr::write_bytes(seen, 0, v);
        *seen.add(root) = 1;
        *q = root as u32;
        let reached = wi_drain(seen, 1);
        let mut cnt = 0u32;
        let mut i = 0usize;
        while i < reached {
            if (*flags.add(*q.add(i) as usize) & 8) == 0 {
                cnt += 1;
            }
            i += 1;
        }
        cnt
    }
}

/// Parse PPLG v1..v3 from `bulk_ptr(len)` into persistent isolated What-If CSR arena.
/// Writes `[V, proj_total, baseline_trans_pure, debt_roots]` (`u32[4]`) to `out_ptr()`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn whatif_load_pplg(len: u32) -> u32 {
    unsafe {
        let src = heap_base() + OFF_BULK;
        let n_len = len as usize;
        if n_len < 32 { return 0; }
        let magic = core::slice::from_raw_parts(src as *const u8, 4);
        if magic != b"PPLG" { return 0; }
        let ver = wi_rd32(src, 4);
        if ver == 0 || ver >= 4 { return 0; }
        let v = wi_rd32(src, 8) as usize;
        let e = wi_rd32(src, 12) as usize;
        let nodes_off = wi_rd32(src, 20) as usize;
        let edges_off = wi_rd32(src, 24) as usize;
        let ext_off = wi_rd32(src, 28) as usize;
        if v == 0 || v > 16384 || nodes_off + v * 16 > n_len || edges_off + e * 8 > n_len {
            return 0;
        }
        let edge_ext_ptr = if (ver >= 2 || ext_off != 0) && ext_off + v * 16 + e * 4 <= n_len {
            src + ext_off + v * 16
        } else {
            0
        };

        let mut p = (heap_base() + OFF_WHATIF_ARENA).max(src + n_len);
        let alloc = |p: &mut usize, bytes: usize| -> usize {
            let a = (*p + 3) & !3;
            *p = a + bytes;
            a
        };
        let flags_ptr = alloc(&mut p, v * 2);
        let in_off_ptr = alloc(&mut p, (v + 1) * 4);
        let in_adj_ptr = alloc(&mut p, e.max(1) * 4);
        let base_taint_ptr = alloc(&mut p, v);
        let sim_taint_ptr = alloc(&mut p, v);
        let cleared_ptr = alloc(&mut p, v);
        let queue_ptr = alloc(&mut p, v * 4);
        let unlocked_ptr = alloc(&mut p, v * 4);
        let rank_ptr = alloc(&mut p, WI_MAX_RANK * 12);
        if !ensure_bytes(p + 64) { return 0; }

        let flags = flags_ptr as *mut u16;
        let mut proj_total = 0u32;
        let mut debt_roots = 0u32;
        let mut i = 0usize;
        while i < v {
            let f = ((wi_rd32(src, nodes_off + i * 16 + 8) >> 16) & 0xffff) as u16;
            *flags.add(i) = f;
            if (f & 8) == 0 { proj_total += 1; }
            if (f & 6) != 0 { debt_roots += 1; }
            i += 1;
        }

        let in_off = in_off_ptr as *mut u32;
        core::ptr::write_bytes(in_off, 0, v + 1);
        let mut ei = 0usize;
        while ei < e {
            let skip = edge_ext_ptr != 0 && *((edge_ext_ptr + ei * 4 + 2) as *const u8) >= 5;
            if !skip {
                let s = wi_rd32(src, edges_off + ei * 8) as usize;
                let d = wi_rd32(src, edges_off + ei * 8 + 4) as usize;
                if s < v && d < v { *in_off.add(d + 1) += 1; }
            }
            ei += 1;
        }
        i = 1;
        while i <= v {
            *in_off.add(i) += *in_off.add(i - 1);
            i += 1;
        }
        let cur = queue_ptr as *mut u32;
        core::ptr::copy_nonoverlapping(in_off, cur, v);
        let in_adj = in_adj_ptr as *mut u32;
        ei = 0;
        while ei < e {
            let skip = edge_ext_ptr != 0 && *((edge_ext_ptr + ei * 4 + 2) as *const u8) >= 5;
            if !skip {
                let s = wi_rd32(src, edges_off + ei * 8) as usize;
                let d = wi_rd32(src, edges_off + ei * 8 + 4) as usize;
                if s < v && d < v {
                    let pos = *cur.add(d) as usize;
                    *in_adj.add(pos) = s as u32;
                    *cur.add(d) = (pos + 1) as u32;
                }
            }
            ei += 1;
        }

        WI = WhatIfState {
            v, proj_total,
            flags_ptr, in_off_ptr, in_adj_ptr,
            base_taint_ptr, sim_taint_ptr, cleared_ptr,
            queue_ptr, unlocked_ptr, rank_ptr,
            end: p,
        };
        let base_pure = wi_bfs_pure(6, false, base_taint_ptr as *mut u8);
        let out = (heap_base() + OFF_OUT) as *mut u32;
        *out.add(0) = v as u32;
        *out.add(1) = proj_total;
        *out.add(2) = base_pure;
        *out.add(3) = debt_roots;
        v as u32
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn whatif_unlocked_ptr() -> u32 {
    unsafe { WI.unlocked_ptr as u32 }
}

#[unsafe(no_mangle)]
pub extern "C" fn whatif_rank_ptr() -> u32 {
    unsafe { WI.rank_ptr as u32 }
}

/// Simulate discharging `clear_count` module IDs (u32[] written at `query_ptr()`) under `debt_mask` (6=sorry+axiom, 2=sorry, 4=axiom).
/// Writes `[proj_total, base_pure, sim_pure, unlocked_cnt, rem_roots]` to `out_ptr()`, and unlocked IDs to `whatif_unlocked_ptr()`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn whatif_simulate(clear_count: u32, debt_mask: u32) -> u32 {
    unsafe {
        let v = WI.v;
        if v == 0 { return 0; }
        let cleared = wi_load_cleared(clear_count);
        let mask = if debt_mask == 0 { 6 } else { debt_mask };
        let base_taint = WI.base_taint_ptr as *mut u8;
        let sim_taint = WI.sim_taint_ptr as *mut u8;
        let base_pure = wi_bfs_pure(mask, false, base_taint);
        let sim_pure = wi_bfs_pure(mask, true, sim_taint);
        let flags = WI.flags_ptr as *const u16;
        let unl = WI.unlocked_ptr as *mut u32;
        let mut uc = 0u32;
        let mut rem = 0u32;
        let mut i = 0usize;
        while i < v {
            let f = *flags.add(i) as u32;
            if (f & 8) == 0 && *base_taint.add(i) != 0 && *sim_taint.add(i) == 0 {
                *unl.add(uc as usize) = i as u32;
                uc += 1;
            }
            if (f & mask) != 0 && *cleared.add(i) == 0 { rem += 1; }
            i += 1;
        }
        let out = (heap_base() + OFF_OUT) as *mut u32;
        *out.add(0) = WI.proj_total;
        *out.add(1) = base_pure;
        *out.add(2) = sim_pure;
        *out.add(3) = uc;
        *out.add(4) = rem;
        uc
    }
}

/// Rank every remaining uncleared debt root by true marginal transitive unlock Δ(r | cleared) in <0.5 ms.
/// Writes up to `max_out` triples `(mod_id, marginal_unlock, raw_blast)` (`u32[3]`) to `whatif_rank_ptr()`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn whatif_rank_marginal(clear_count: u32, debt_mask: u32, max_out: u32) -> u32 {
    unsafe {
        let v = WI.v;
        if v == 0 { return 0; }
        let cleared = wi_load_cleared(clear_count);
        let mask = if debt_mask == 0 { 6 } else { debt_mask };
        let cur_pure = wi_bfs_pure(mask, true, WI.base_taint_ptr as *mut u8);
        let flags = WI.flags_ptr as *const u16;
        let rank = WI.rank_ptr as *mut u32;
        let cap = (max_out as usize).min(WI_MAX_RANK);
        let mut rc = 0usize;
        let mut i = 0usize;
        while i < v && rc < WI_MAX_RANK {
            if ((*flags.add(i) as u32) & mask) != 0 && *cleared.add(i) == 0 {
                *cleared.add(i) = 1;
                let nxt_pure = wi_bfs_pure(mask, true, WI.sim_taint_ptr as *mut u8);
                *cleared.add(i) = 0;
                let marg = nxt_pure.saturating_sub(cur_pure);
                let blast = wi_single_blast(i);
                *rank.add(rc * 3) = i as u32;
                *rank.add(rc * 3 + 1) = marg;
                *rank.add(rc * 3 + 2) = blast;
                rc += 1;
            }
            i += 1;
        }
        // Insertion sort by (marginal DESC, raw_blast DESC, id ASC)
        let mut a = 1usize;
        while a < rc {
            let k0 = *rank.add(a * 3);
            let k1 = *rank.add(a * 3 + 1);
            let k2 = *rank.add(a * 3 + 2);
            let mut b = a;
            while b > 0 {
                let p0 = *rank.add((b - 1) * 3);
                let p1 = *rank.add((b - 1) * 3 + 1);
                let p2 = *rank.add((b - 1) * 3 + 2);
                let better = k1 > p1 || (k1 == p1 && (k2 > p2 || (k2 == p2 && k0 < p0)));
                if !better { break; }
                *rank.add(b * 3) = p0;
                *rank.add(b * 3 + 1) = p1;
                *rank.add(b * 3 + 2) = p2;
                b -= 1;
            }
            *rank.add(b * 3) = k0;
            *rank.add(b * 3 + 1) = k1;
            *rank.add(b * 3 + 2) = k2;
            a += 1;
        }
        rc.min(cap) as u32
    }
}
