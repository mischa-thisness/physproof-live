#![no_std]
#![allow(clippy::missing_safety_doc)]

//! Bare-metal `#![no_std]` WebAssembly Stage-0 LRAT binary proof and VCG clause-binding verifier.
//!
//! Zero external crates, zero heap allocations, strictly lazy-loaded (`+0 B` cold boot).
//! Mirrors `verified-metal/crates/stage0-lrat-check` (`src/lib.rs` + `src/vmp.rs`) and
//! `physproof-system/silicon/PhysProofSoC/Lrat0.lean` (Proof `#103`, Pure `CIC_0`):
//! - Packed LEB128 original CNF decoding (`raw = (var << 1) | neg`, `0x00` clause terminator)
//! - Binary LRAT `a` (Add + ordered linear-time RUP hints) and `d` (Delete active clauses)
//! - Stage-0 VCG exact byte-for-byte CNF binding (`ExpectedCnfMismatch` kills dummy-CNF forgery)
//! - Strict monotonic clause IDs, no use-after-delete, no trailing unconsumed hints, empty clause `[]`
//! - IEEE 802.3 CRC32 (`crc32(b"123456789") == 0xCBF43926`)

use core::arch::wasm32::unreachable;
use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    unreachable()
}

/// Static linear-memory scratch buffer capacity in bytes (`>= 16384`).
pub const SCRATCH_CAP: usize = 32_768;
/// Maximum supported propositional variable index (`1..=MAX_VARS`).
pub const MAX_VARS: usize = 8_192;
/// Maximum supported 1-based clause ID (`1..=MAX_CLAUSES`).
pub const MAX_CLAUSES: usize = 16_384;

const DERIVED_TAG: u32 = 1u32 << 31;
const WIRE_TAG_ADD: u8 = b'a';
const WIRE_TAG_DELETE: u8 = b'd';

// Exact C-ABI verification return codes
pub const RC_VERIFIED: u32 = 0;
pub const RC_EXPECTED_CNF_MISMATCH: u32 = 1;
pub const RC_HINT_NOT_UNIT: u32 = 2;
pub const RC_INVALID_HINT_CLAUSE: u32 = 3;
pub const RC_MISSING_EMPTY_CLAUSE: u32 = 4;
pub const RC_NON_MONOTONIC_ID: u32 = 5;
pub const RC_INVALID_DELETE_CLAUSE: u32 = 6;
pub const RC_TRAILING_HINTS: u32 = 7;
pub const RC_TRUNCATED_WIRE: u32 = 8;
pub const RC_INVALID_LITERAL: u32 = 9;
pub const RC_CAPACITY_EXCEEDED: u32 = 10;
pub const RC_MALFORMED_STEP_TAG: u32 = 11;
pub const RC_DUPLICATE_CLAUSE_ID: u32 = 12;

// All large tables live in BSS (zero bytes in the compiled .wasm binary).
static mut SCRATCH_BUF: [u8; SCRATCH_CAP] = [0u8; SCRATCH_CAP];
static mut LIT_MARKS: [u16; 2 * (MAX_VARS + 1)] = [0u16; 2 * (MAX_VARS + 1)];
static mut CLAUSE_DIR: [u32; MAX_CLAUSES + 1] = [0u32; MAX_CLAUSES + 1];
static mut LAST_STEPS: u32 = 0;
static mut LAST_DERIVED_ID: u32 = 0;

/// IEEE 802.3 CRC32 nibble lookup table (reflected polynomial `0xEDB8_8320`, 64 B `.rodata`).
const CRC32_NIBBLE_TBL: [u32; 16] = [
    0x0000_0000, 0x1DB7_1064, 0x3B6E_20C8, 0x26D9_30AC,
    0x76DC_4190, 0x6B6B_51F4, 0x4DB2_6158, 0x5005_713C,
    0xEDB8_8320, 0xF00F_9344, 0xD6D6_A3E8, 0xCB61_B38C,
    0x9B64_C2B0, 0x86D3_D2D4, 0xA00A_E278, 0xBDBD_F21C,
];

#[inline]
fn crc32_ieee_bytes(data: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    let mut i = 0usize;
    while i < data.len() {
        let b = data[i] as u32;
        crc = CRC32_NIBBLE_TBL[((crc ^ b) & 0x0F) as usize] ^ (crc >> 4);
        crc = CRC32_NIBBLE_TBL[((crc ^ (b >> 4)) & 0x0F) as usize] ^ (crc >> 4);
        i += 1;
    }
    !crc
}

#[inline]
fn slice_bounds(off: u32, len: u32) -> Option<(usize, usize)> {
    let start = off as usize;
    let end = start.checked_add(len as usize)?;
    if end <= SCRATCH_CAP {
        Some((start, end))
    } else {
        None
    }
}

#[inline]
fn bump_epoch(marks: &mut [u16], epoch: &mut u16) {
    if *epoch == u16::MAX {
        let mut i = 0usize;
        while i < marks.len() {
            marks[i] = 0;
            i += 1;
        }
        *epoch = 1;
    } else {
        *epoch += 1;
    }
}

#[inline]
fn read_leb128(buf: &[u8], pos: &mut usize) -> Result<u64, u32> {
    let mut result = 0u64;
    let mut shift = 0u32;
    loop {
        if *pos >= buf.len() {
            return Err(RC_TRUNCATED_WIRE);
        }
        let byte = buf[*pos];
        *pos += 1;
        // Reject non-canonical (overlong) LEB128 trailing zero continuation byte
        if shift > 0 && byte == 0 {
            return Err(RC_TRUNCATED_WIRE);
        }
        let low = (byte & 0x7F) as u64;
        if shift >= 64 || (shift == 63 && low > 1) {
            return Err(RC_TRUNCATED_WIRE);
        }
        result |= low << shift;
        if (byte & 0x80) == 0 {
            return Ok(result);
        }
        shift += 7;
    }
}

#[inline]
fn read_u32_leb128(buf: &[u8], pos: &mut usize) -> Result<u32, u32> {
    let val = read_leb128(buf, pos)?;
    if val > (u32::MAX as u64) {
        return Err(RC_TRUNCATED_WIRE);
    }
    Ok(val as u32)
}

#[inline]
fn decode_wire_lit(raw: u64, num_vars: u32) -> Result<usize, u32> {
    let var = raw >> 1;
    if var == 0 || var > (num_vars as u64) {
        return Err(RC_INVALID_LITERAL);
    }
    Ok(raw as usize)
}

#[inline]
fn lookup_active(dir: &[u32], last_id: u32, id: u32) -> Option<u32> {
    if id == 0 || id > last_id {
        None
    } else {
        let entry = dir[id as usize];
        if entry == 0 { None } else { Some(entry) }
    }
}

#[inline]
fn apply_hint_binary(
    clause_buf: &[u8],
    mut pos: usize,
    num_vars: u32,
    marks: &mut [u16],
    epoch: u16,
) -> Result<bool, u32> {
    let mut unit: Option<usize> = None;
    loop {
        let raw = read_leb128(clause_buf, &mut pos)?;
        if raw == 0 {
            break;
        }
        let idx = decode_wire_lit(raw, num_vars)?;
        if marks[idx] == epoch {
            // Hint clause is already satisfied under current negated-clause assignment
            return Err(RC_HINT_NOT_UNIT);
        }
        if marks[idx ^ 1] != epoch {
            match unit {
                None => unit = Some(idx),
                Some(prev) if prev == idx => {}
                Some(_) => return Err(RC_HINT_NOT_UNIT),
            }
        }
    }
    if let Some(u) = unit {
        marks[u] = epoch;
        Ok(false)
    } else {
        Ok(true)
    }
}

struct VerifyOutcome {
    rc: u32,
    steps: u32,
    last_derived_id: u32,
}

fn verify_packed_lrat(
    cnf_bytes: &[u8],
    lrat_bytes: &[u8],
    num_vars: u32,
    strict_contiguous_ids: bool,
    marks_full: &mut [u16],
    dir: &mut [u32],
) -> VerifyOutcome {
    let err = |rc: u32, steps: u32, last_derived_id: u32| VerifyOutcome {
        rc,
        steps,
        last_derived_id,
    };

    if (num_vars as usize) > MAX_VARS {
        return err(RC_CAPACITY_EXCEEDED, 0, 0);
    }
    if cnf_bytes.len() >= (DERIVED_TAG as usize) || lrat_bytes.len() >= (DERIVED_TAG as usize) {
        return err(RC_CAPACITY_EXCEEDED, 0, 0);
    }

    let marks_len = ((num_vars as usize) + 1) * 2;
    let marks = &mut marks_full[..marks_len];
    let mut m_i = 0usize;
    while m_i < marks_len {
        marks[m_i] = 0;
        m_i += 1;
    }

    // 1. Parse and index packed LEB128 original CNF clauses (1-based IDs)
    dir[0] = 0;
    let mut orig_count = 0usize;
    let mut cnf_pos = 0usize;
    while cnf_pos < cnf_bytes.len() {
        orig_count += 1;
        if orig_count > MAX_CLAUSES {
            return err(RC_CAPACITY_EXCEEDED, 0, 0);
        }
        let start = cnf_pos;
        loop {
            let raw = match read_leb128(cnf_bytes, &mut cnf_pos) {
                Ok(v) => v,
                Err(rc) => return err(rc, 0, 0),
            };
            if raw == 0 {
                break;
            }
            if let Err(rc) = decode_wire_lit(raw, num_vars) {
                return err(rc, 0, 0);
            }
        }
        dir[orig_count] = (start as u32) + 1;
    }

    // 2. Verify binary LRAT proof stream in linear O(|P|) time
    let mut last_id = orig_count as u32;
    let mut epoch = 0u16;
    let mut derived_empty = false;
    let mut pos = 0usize;
    let mut steps = 0u32;
    let mut last_derived_id = 0u32;

    while pos < lrat_bytes.len() {
        let tag = lrat_bytes[pos];
        pos += 1;
        match tag {
            WIRE_TAG_ADD => {
                let id = match read_u32_leb128(lrat_bytes, &mut pos) {
                    Ok(v) => v,
                    Err(rc) => return err(rc, steps, last_derived_id),
                };
                if id == 0 || id <= last_id {
                    return err(RC_NON_MONOTONIC_ID, steps, last_derived_id);
                }
                if strict_contiguous_ids && id != last_id.saturating_add(1) {
                    return err(RC_NON_MONOTONIC_ID, steps, last_derived_id);
                }
                if (id as usize) > MAX_CLAUSES {
                    return err(RC_CAPACITY_EXCEEDED, steps, last_derived_id);
                }
                // Zero any skipped gap slots before writing to prevent stale entries across calls
                let mut g = (last_id as usize) + 1;
                let id_usize = id as usize;
                while g <= id_usize {
                    dir[g] = 0;
                    g += 1;
                }
                if dir[id_usize] != 0 {
                    return err(RC_DUPLICATE_CLAUSE_ID, steps, last_derived_id);
                }

                let lit_start = pos;
                bump_epoch(marks, &mut epoch);
                let mut lit_count = 0usize;
                loop {
                    let raw = match read_leb128(lrat_bytes, &mut pos) {
                        Ok(v) => v,
                        Err(rc) => return err(rc, steps, last_derived_id),
                    };
                    if raw == 0 {
                        break;
                    }
                    let idx = match decode_wire_lit(raw, num_vars) {
                        Ok(v) => v,
                        Err(rc) => return err(rc, steps, last_derived_id),
                    };
                    // Reject tautological derived clause containing both +v and -v
                    if marks[idx] == epoch {
                        return err(RC_INVALID_LITERAL, steps, last_derived_id);
                    }
                    marks[idx ^ 1] = epoch;
                    lit_count += 1;
                }

                let mut conflict = false;
                loop {
                    let hint_id = match read_u32_leb128(lrat_bytes, &mut pos) {
                        Ok(v) => v,
                        Err(rc) => return err(rc, steps, last_derived_id),
                    };
                    if hint_id == 0 {
                        break;
                    }
                    if conflict {
                        return err(RC_TRAILING_HINTS, steps, last_derived_id);
                    }
                    let entry = match lookup_active(dir, last_id, hint_id) {
                        Some(v) => v,
                        None => return err(RC_INVALID_HINT_CLAUSE, steps, last_derived_id),
                    };
                    let step_res = if (entry & DERIVED_TAG) == 0 {
                        apply_hint_binary(
                            cnf_bytes,
                            (entry - 1) as usize,
                            num_vars,
                            marks,
                            epoch,
                        )
                    } else {
                        apply_hint_binary(
                            lrat_bytes,
                            (entry & !DERIVED_TAG) as usize,
                            num_vars,
                            marks,
                            epoch,
                        )
                    };
                    match step_res {
                        Ok(is_conflict) => conflict = is_conflict,
                        Err(rc) => return err(rc, steps, last_derived_id),
                    }
                }
                if !conflict {
                    return err(RC_HINT_NOT_UNIT, steps, last_derived_id);
                }

                dir[id_usize] = DERIVED_TAG | (lit_start as u32);
                last_id = id;
                last_derived_id = id;
                steps = steps.saturating_add(1);
                if lit_count == 0 {
                    derived_empty = true;
                }
            }
            WIRE_TAG_DELETE => {
                loop {
                    let del_id = match read_u32_leb128(lrat_bytes, &mut pos) {
                        Ok(v) => v,
                        Err(rc) => return err(rc, steps, last_derived_id),
                    };
                    if del_id == 0 {
                        break;
                    }
                    if lookup_active(dir, last_id, del_id).is_none() {
                        return err(RC_INVALID_DELETE_CLAUSE, steps, last_derived_id);
                    }
                    dir[del_id as usize] = 0;
                }
                steps = steps.saturating_add(1);
            }
            _ => return err(RC_MALFORMED_STEP_TAG, steps, last_derived_id),
        }
    }

    VerifyOutcome {
        rc: if derived_empty {
            RC_VERIFIED
        } else {
            RC_MISSING_EMPTY_CLAUSE
        },
        steps,
        last_derived_id,
    }
}

/// Pointer to the static scratch buffer in Wasm linear memory.
#[no_mangle]
pub extern "C" fn lrat_buf_ptr() -> *mut u8 {
    core::ptr::addr_of_mut!(SCRATCH_BUF) as *mut u8
}

/// Byte capacity of the static scratch buffer (`32768 >= 16384`).
#[no_mangle]
pub extern "C" fn lrat_buf_cap() -> u32 {
    SCRATCH_CAP as u32
}

/// Verify an unbound packed LEB128 CNF + binary LRAT stream located in the scratch buffer.
#[no_mangle]
pub extern "C" fn lrat_verify_unbound(
    cnf_off: u32,
    cnf_len: u32,
    lrat_off: u32,
    lrat_len: u32,
    num_vars: u32,
) -> u32 {
    unsafe {
        *core::ptr::addr_of_mut!(LAST_STEPS) = 0;
        *core::ptr::addr_of_mut!(LAST_DERIVED_ID) = 0;

        let (c_start, c_end) = match slice_bounds(cnf_off, cnf_len) {
            Some(b) => b,
            None => return RC_CAPACITY_EXCEEDED,
        };
        let (l_start, l_end) = match slice_bounds(lrat_off, lrat_len) {
            Some(b) => b,
            None => return RC_CAPACITY_EXCEEDED,
        };

        let buf = &*core::ptr::addr_of!(SCRATCH_BUF);
        let marks = &mut *core::ptr::addr_of_mut!(LIT_MARKS);
        let dir = &mut *core::ptr::addr_of_mut!(CLAUSE_DIR);

        let out = verify_packed_lrat(
            &buf[c_start..c_end],
            &buf[l_start..l_end],
            num_vars,
            false,
            marks,
            dir,
        );
        *core::ptr::addr_of_mut!(LAST_STEPS) = out.steps;
        *core::ptr::addr_of_mut!(LAST_DERIVED_ID) = out.last_derived_id;
        out.rc
    }
}

/// Zero-trust Stage-0 VCG-bound LRAT gate:
/// Enforces exact byte-for-byte equality between `exp` and `cnf` (`RC_EXPECTED_CNF_MISMATCH = 1`),
/// then verifies the binary LRAT stream with strict contiguous clause IDs and RUP soundness.
#[no_mangle]
pub extern "C" fn lrat_verify_stage0_vcg(
    exp_off: u32,
    exp_len: u32,
    cnf_off: u32,
    cnf_len: u32,
    lrat_off: u32,
    lrat_len: u32,
    num_vars: u32,
) -> u32 {
    unsafe {
        *core::ptr::addr_of_mut!(LAST_STEPS) = 0;
        *core::ptr::addr_of_mut!(LAST_DERIVED_ID) = 0;

        let (e_start, e_end) = match slice_bounds(exp_off, exp_len) {
            Some(b) => b,
            None => return RC_CAPACITY_EXCEEDED,
        };
        let (c_start, c_end) = match slice_bounds(cnf_off, cnf_len) {
            Some(b) => b,
            None => return RC_CAPACITY_EXCEEDED,
        };
        let (l_start, l_end) = match slice_bounds(lrat_off, lrat_len) {
            Some(b) => b,
            None => return RC_CAPACITY_EXCEEDED,
        };

        let buf = &*core::ptr::addr_of!(SCRATCH_BUF);
        let exp_bytes = &buf[e_start..e_end];
        let cnf_bytes = &buf[c_start..c_end];
        if exp_bytes != cnf_bytes {
            return RC_EXPECTED_CNF_MISMATCH;
        }

        let marks = &mut *core::ptr::addr_of_mut!(LIT_MARKS);
        let dir = &mut *core::ptr::addr_of_mut!(CLAUSE_DIR);

        let out = verify_packed_lrat(
            cnf_bytes,
            &buf[l_start..l_end],
            num_vars,
            true,
            marks,
            dir,
        );
        *core::ptr::addr_of_mut!(LAST_STEPS) = out.steps;
        *core::ptr::addr_of_mut!(LAST_DERIVED_ID) = out.last_derived_id;
        out.rc
    }
}

/// Number of LRAT steps (`a` / `d`) processed in the last verification call.
#[no_mangle]
pub extern "C" fn lrat_last_steps() -> u32 {
    unsafe { *core::ptr::addr_of!(LAST_STEPS) }
}

/// Last derived clause ID registered in the last verification call.
#[no_mangle]
pub extern "C" fn lrat_last_derived_id() -> u32 {
    unsafe { *core::ptr::addr_of!(LAST_DERIVED_ID) }
}

/// Canonical IEEE 802.3 CRC32 over `SCRATCH_BUF[off..off+len]` (`b"123456789"` -> `0xCBF43926`).
#[no_mangle]
pub extern "C" fn lrat_crc32(off: u32, len: u32) -> u32 {
    let (start, end) = match slice_bounds(off, len) {
        Some(b) => b,
        None => return 0,
    };
    unsafe {
        let buf = &*core::ptr::addr_of!(SCRATCH_BUF);
        crc32_ieee_bytes(&buf[start..end])
    }
}
