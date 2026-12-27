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
static mut LAST_RV64_INSNS: u32 = 0;
static mut LAST_VERIFY_RC: u32 = 0;

// Bare-metal .pcbm v1 + VMP1 + RV64IM Stage-0 VCG / CPU return codes
pub const RC_PCBM_TRUNCATED: u32 = 20;
pub const RC_PCBM_BAD_HEADER: u32 = 21;
pub const RC_PCBM_HEADER_CRC: u32 = 22;
pub const RC_PCBM_PAYLOAD_CRC: u32 = 23;
pub const RC_VMP1_BAD_HEADER: u32 = 24;
pub const RC_VMP1_BINDING_CRC: u32 = 25;
pub const RC_VMP1_CONTAINER_CRC: u32 = 26;
pub const RC_RV64_VCG_REJECT: u32 = 27;
pub const RC_RV64_TRAP: u32 = 28;

const PCBM_HEADER_SIZE: usize = 72;
const PCBM_HEADER_CRC_LEN: usize = 64;
const VMP1_HEADER_SIZE: usize = 36;
const ISA_RV64GC: u32 = 3;
const CAP_WX_STRICT: u32 = 1 << 4;
const MAX_WCET_CYCLES: usize = 1_000_000;
const RV64_EXIT_SYSCALL: i64 = 93;
const RV64_MONITOR_BASE: u64 = 0x8000_0000;
const RV64_MONITOR_SIZE: u64 = 0x0001_0000;
const STAGE0_CANONICAL_CNF: [u8; 19] = [
    0x02, 0x00, 0x04, 0x00, 0x06, 0x00, 0x08, 0x00, 0x0A, 0x00, 0x0C, 0x00,
    0x03, 0x05, 0x07, 0x09, 0x0B, 0x0D, 0x00,
];
const STAGE0_NUM_VARS: u32 = 6;
const STAGE0_NUM_CLAUSES: u32 = 7;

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

/// Checks the proof with the static tables and keeps the step count and last id for the page.
unsafe fn run_lrat(cnf: &[u8], lrat: &[u8], num_vars: u32, strict: bool) -> u32 {
    unsafe {
        let marks = &mut *core::ptr::addr_of_mut!(LIT_MARKS);
        let dir = &mut *core::ptr::addr_of_mut!(CLAUSE_DIR);
        let out = verify_packed_lrat(cnf, lrat, num_vars, strict, marks, dir);
        *core::ptr::addr_of_mut!(LAST_STEPS) = out.steps;
        *core::ptr::addr_of_mut!(LAST_DERIVED_ID) = out.last_derived_id;
        out.rc
    }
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
        run_lrat(&buf[c_start..c_end], &buf[l_start..l_end], num_vars, false)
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

        run_lrat(cnf_bytes, &buf[l_start..l_end], num_vars, true)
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

#[inline]
fn read_u16_le(b: &[u8], off: usize) -> u16 {
    u16::from_le_bytes([b[off], b[off + 1]])
}

#[inline]
fn read_u32_le(b: &[u8], off: usize) -> u32 {
    u32::from_le_bytes([b[off], b[off + 1], b[off + 2], b[off + 3]])
}

#[inline]
fn read_u64_le(b: &[u8], off: usize) -> u64 {
    u64::from_le_bytes([
        b[off],
        b[off + 1],
        b[off + 2],
        b[off + 3],
        b[off + 4],
        b[off + 5],
        b[off + 6],
        b[off + 7],
    ])
}

#[inline]
fn sext12(v: u32) -> i64 {
    let s = (v & 0xFFF) as i32;
    ((s << 20) >> 20) as i64
}

#[inline]
fn crc32_ieee_two(a: &[u8], b: &[u8]) -> u32 {
    let mut crc = 0xFFFF_FFFFu32;
    let mut i = 0usize;
    while i < a.len() {
        let byte = a[i] as u32;
        crc = CRC32_NIBBLE_TBL[((crc ^ byte) & 0x0F) as usize] ^ (crc >> 4);
        crc = CRC32_NIBBLE_TBL[((crc ^ (byte >> 4)) & 0x0F) as usize] ^ (crc >> 4);
        i += 1;
    }
    let mut j = 0usize;
    while j < b.len() {
        let byte = b[j] as u32;
        crc = CRC32_NIBBLE_TBL[((crc ^ byte) & 0x0F) as usize] ^ (crc >> 4);
        crc = CRC32_NIBBLE_TBL[((crc ^ (byte >> 4)) & 0x0F) as usize] ^ (crc >> 4);
        j += 1;
    }
    !crc
}

fn verify_pcbm_v1_rv64_slice(
    pcbm: &[u8],
    marks: &mut [u16],
    dir: &mut [u32],
) -> (u32, u64, u64, usize) {
    if pcbm.len() < PCBM_HEADER_SIZE {
        return (RC_PCBM_TRUNCATED, 0, 0, 0);
    }
    if &pcbm[0..4] != b"PCBM" {
        return (RC_PCBM_BAD_HEADER, 0, 0, 0);
    }
    let ver = read_u32_le(pcbm, 4);
    let isa_id = read_u32_le(pcbm, 8);
    let entry_off = read_u32_le(pcbm, 12);
    let text_sz = read_u32_le(pcbm, 16) as usize;
    let proof_sz = read_u32_le(pcbm, 20) as usize;
    let wcet = read_u32_le(pcbm, 24) as usize;
    let cap_flags = read_u32_le(pcbm, 28);
    let a_base = read_u64_le(pcbm, 32);
    let a_sz = read_u64_le(pcbm, 40);
    let m_base = read_u64_le(pcbm, 48);
    let m_sz = read_u64_le(pcbm, 56);
    let h_crc = read_u32_le(pcbm, 64);
    let p_crc = read_u32_le(pcbm, 68);

    if ver != 1 || isa_id != ISA_RV64GC || entry_off != 0 || cap_flags != CAP_WX_STRICT {
        return (RC_PCBM_BAD_HEADER, 0, 0, 0);
    }
    if m_base != 0 || m_sz != 0 || text_sz == 0 || (text_sz & 3) != 0 {
        return (RC_PCBM_BAD_HEADER, 0, 0, 0);
    }
    if wcet == 0 || wcet > MAX_WCET_CYCLES || a_sz == 0 || a_base.checked_add(a_sz).is_none() {
        return (RC_PCBM_BAD_HEADER, 0, 0, 0);
    }
    if h_crc != crc32_ieee_bytes(&pcbm[0..PCBM_HEADER_CRC_LEN]) {
        return (RC_PCBM_HEADER_CRC, 0, 0, 0);
    }
    let total_expected = match PCBM_HEADER_SIZE.checked_add(text_sz).and_then(|v| v.checked_add(proof_sz)) {
        Some(v) => v,
        None => return (RC_PCBM_TRUNCATED, 0, 0, 0),
    };
    if pcbm.len() != total_expected {
        return (RC_PCBM_TRUNCATED, 0, 0, 0);
    }

    let text_end = PCBM_HEADER_SIZE + text_sz;
    let text = &pcbm[PCBM_HEADER_SIZE..text_end];
    let proof = &pcbm[text_end..total_expected];
    if p_crc != crc32_ieee_bytes(&pcbm[PCBM_HEADER_SIZE..total_expected]) {
        return (RC_PCBM_PAYLOAD_CRC, 0, 0, 0);
    }

    // Verify VMP1 proof container envelope + binding + LRAT refutation
    if proof.len() < VMP1_HEADER_SIZE || &proof[0..4] != b"VMP1" {
        return (RC_VMP1_BAD_HEADER, 0, 0, 0);
    }
    let v_ver = read_u16_le(proof, 4);
    let v_flags = read_u16_le(proof, 6);
    let nvars = read_u32_le(proof, 8);
    let ncl = read_u32_le(proof, 12);
    let clen = read_u32_le(proof, 16) as usize;
    let llen = read_u32_le(proof, 20) as usize;
    let t_crc = read_u32_le(proof, 24);
    let hp_crc = read_u32_le(proof, 28);
    let c_crc = read_u32_le(proof, 32);

    if v_ver != 1 || v_flags != 0 {
        return (RC_VMP1_BAD_HEADER, 0, 0, 0);
    }
    if VMP1_HEADER_SIZE.saturating_add(clen).saturating_add(llen) != proof.len() {
        return (RC_VMP1_BAD_HEADER, 0, 0, 0);
    }
    if t_crc != crc32_ieee_bytes(text) || hp_crc != h_crc {
        return (RC_VMP1_BINDING_CRC, 0, 0, 0);
    }
    if c_crc != crc32_ieee_two(&proof[0..32], &proof[36..]) {
        return (RC_VMP1_CONTAINER_CRC, 0, 0, 0);
    }
    let cnf = &proof[VMP1_HEADER_SIZE..VMP1_HEADER_SIZE + clen];
    let lrat = &proof[VMP1_HEADER_SIZE + clen..];
    if cnf != STAGE0_CANONICAL_CNF {
        return (RC_EXPECTED_CNF_MISMATCH, 0, 0, 0);
    }
    if nvars != STAGE0_NUM_VARS || ncl != STAGE0_NUM_CLAUSES {
        return (RC_VMP1_BAD_HEADER, 0, 0, 0);
    }
    let out = verify_packed_lrat(cnf, lrat, nvars, true, marks, dir);
    if out.rc != RC_VERIFIED {
        return (out.rc, 0, 0, 0);
    }

    // Static RV64IM Stage-0 VCG (0 dynamic branches, exact arena memory bounds, terminal ECALL a7=93)
    let n_insns = text_sz / 4;
    if n_insns > wcet {
        return (RC_RV64_VCG_REJECT, 0, 0, 0);
    }
    let mut known: [bool; 32] = [false; 32];
    let mut vals: [u64; 32] = [0; 32];
    known[0] = true;
    let mut terminal_exit = false;

    let mut idx = 0usize;
    while idx < n_insns {
        let w = read_u32_le(text, idx * 4);
        if (w & 0b11) != 0b11 {
            return (RC_RV64_VCG_REJECT, 0, 0, 0);
        }
        let op = w & 0x7F;
        let rd = ((w >> 7) & 0x1F) as usize;
        let f3 = (w >> 12) & 0x7;
        let rs1 = ((w >> 15) & 0x1F) as usize;
        let f7 = (w >> 25) & 0x7F;
        terminal_exit = false;
        known[0] = true;
        vals[0] = 0;

        if op == 0b011_0111 {
            // LUI
            if rd != 0 {
                vals[rd] = ((w & 0xFFFF_F000) as i32 as i64) as u64;
                known[rd] = true;
            }
        } else if op == 0b001_0011 {
            // OP-IMM
            let imm = sext12(w >> 20);
            let shamt = (w >> 20) & 0x3F;
            let f6 = (w >> 26) & 0x3F;
            if f3 == 0 {
                if rd != 0 {
                    if known[rs1] {
                        vals[rd] = vals[rs1].wrapping_add(imm as u64);
                        known[rd] = true;
                    } else {
                        known[rd] = false;
                    }
                }
            } else if f3 == 1 && f6 == 0 {
                if rd != 0 {
                    if known[rs1] {
                        vals[rd] = vals[rs1].wrapping_shl(shamt);
                        known[rd] = true;
                    } else {
                        known[rd] = false;
                    }
                }
            } else if (f3 == 5 && f6 == 0b01_0000) || f3 == 4 {
                if rd != 0 {
                    known[rd] = false;
                }
            } else {
                return (RC_RV64_VCG_REJECT, 0, 0, 0);
            }
        } else if op == 0b011_0011 {
            // OP: ADD, SUB, AND, MUL
            if !((f7 == 0 && (f3 == 0 || f3 == 7)) || (f7 == 0b010_0000 && f3 == 0) || (f7 == 1 && f3 == 0)) {
                return (RC_RV64_VCG_REJECT, 0, 0, 0);
            }
            if rd != 0 {
                known[rd] = false;
            }
        } else if op == 0b000_0011 && f3 == 3 {
            // LD
            if !known[rs1] {
                return (RC_RV64_VCG_REJECT, 0, 0, 0);
            }
            let addr = vals[rs1].wrapping_add(sext12(w >> 20) as u64);
            let end_addr = match addr.checked_add(8) {
                Some(e) => e,
                None => return (RC_RV64_VCG_REJECT, 0, 0, 0),
            };
            if addr < a_base || end_addr > a_base.saturating_add(a_sz) {
                return (RC_RV64_VCG_REJECT, 0, 0, 0);
            }
            if addr < RV64_MONITOR_BASE + RV64_MONITOR_SIZE && RV64_MONITOR_BASE < end_addr {
                return (RC_RV64_VCG_REJECT, 0, 0, 0);
            }
            if rd != 0 {
                known[rd] = false;
            }
        } else if op == 0b010_0011 && f3 == 3 {
            // SD
            if !known[rs1] {
                return (RC_RV64_VCG_REJECT, 0, 0, 0);
            }
            let s_imm = (((w >> 25) & 0x7F) << 5) | ((w >> 7) & 0x1F);
            let addr = vals[rs1].wrapping_add(sext12(s_imm) as u64);
            let end_addr = match addr.checked_add(8) {
                Some(e) => e,
                None => return (RC_RV64_VCG_REJECT, 0, 0, 0),
            };
            if addr < a_base || end_addr > a_base.saturating_add(a_sz) {
                return (RC_RV64_VCG_REJECT, 0, 0, 0);
            }
            if addr < RV64_MONITOR_BASE + RV64_MONITOR_SIZE && RV64_MONITOR_BASE < end_addr {
                return (RC_RV64_VCG_REJECT, 0, 0, 0);
            }
        } else if op == 0b111_0011 && w == 0x0000_0073 {
            if !known[17] || (vals[17] as i64) != RV64_EXIT_SYSCALL {
                return (RC_RV64_VCG_REJECT, 0, 0, 0);
            }
            terminal_exit = true;
        } else {
            return (RC_RV64_VCG_REJECT, 0, 0, 0);
        }
        idx += 1;
    }

    if !terminal_exit {
        return (RC_RV64_VCG_REJECT, 0, 0, 0);
    }
    (RC_VERIFIED, a_base, a_sz, text_sz)
}

/// Verify a full Verified Metal `.pcbm` v1 + `VMP1` RV64IM payload (header CRC32, payload CRC32,
/// VMP1 text/header binding, canonical Stage-0 VCG CNF + binary LRAT refutation, and RV64IM static VCG).
#[no_mangle]
pub extern "C" fn pcbm_verify_v1_rv64(pcbm_off: u32, pcbm_len: u32) -> u32 {
    unsafe {
        *core::ptr::addr_of_mut!(LAST_RV64_INSNS) = 0;
        let (p_start, p_end) = match slice_bounds(pcbm_off, pcbm_len) {
            Some(b) => b,
            None => {
                *core::ptr::addr_of_mut!(LAST_VERIFY_RC) = RC_CAPACITY_EXCEEDED;
                return RC_CAPACITY_EXCEEDED;
            }
        };
        let buf = &*core::ptr::addr_of!(SCRATCH_BUF);
        let marks = &mut *core::ptr::addr_of_mut!(LIT_MARKS);
        let dir = &mut *core::ptr::addr_of_mut!(CLAUSE_DIR);
        let (rc, _, _, _) = verify_pcbm_v1_rv64_slice(&buf[p_start..p_end], marks, dir);
        *core::ptr::addr_of_mut!(LAST_VERIFY_RC) = rc;
        rc
    }
}

/// Execute a Verified Metal RV64IM `.pcbm` v1 ZOH neural controller directly on a `#![no_std]`
/// 64-bit RV64IM CPU core in Wasm. When `bypass_stage0 == 0` (default), enforces full Stage-0
/// `pcbm_verify_v1_rv64` BEFORE executing a single instruction; any 1-bit tamper or dummy CNF halts
/// admission with `0` instructions executed. Reads `in_dim` `i64` Q20 states from `state_off` and
/// writes `out_dim` `i64` Q20 outputs to `state_off + in_dim * 8`.
#[no_mangle]
pub extern "C" fn pcbm_exec_rv64_zoh(
    pcbm_off: u32,
    pcbm_len: u32,
    state_off: u32,
    in_dim: u32,
    out_dim: u32,
    bypass_stage0: u32,
) -> u32 {
    unsafe {
        *core::ptr::addr_of_mut!(LAST_RV64_INSNS) = 0;
        if in_dim == 0 || in_dim > 8 || out_dim == 0 || out_dim > 4 {
            return RC_CAPACITY_EXCEEDED;
        }
        let (p_start, p_end) = match slice_bounds(pcbm_off, pcbm_len) {
            Some(b) => b,
            None => return RC_CAPACITY_EXCEEDED,
        };
        let total_slots = (in_dim + out_dim) as usize;
        let (s_start, s_end) = match slice_bounds(state_off, (total_slots * 8) as u32) {
            Some(b) => b,
            None => return RC_CAPACITY_EXCEEDED,
        };
        // Reject overlapping pcbm and state regions
        if p_start < s_end && s_start < p_end {
            return RC_CAPACITY_EXCEEDED;
        }

        let buf = &mut *core::ptr::addr_of_mut!(SCRATCH_BUF);
        let marks = &mut *core::ptr::addr_of_mut!(LIT_MARKS);
        let dir = &mut *core::ptr::addr_of_mut!(CLAUSE_DIR);

        let (v_rc, a_base, a_sz, text_sz) = {
            let pcbm = &buf[p_start..p_end];
            if pcbm.len() < PCBM_HEADER_SIZE {
                *core::ptr::addr_of_mut!(LAST_VERIFY_RC) = RC_PCBM_TRUNCATED;
                return RC_PCBM_TRUNCATED;
            }
            let (rc, ab, asz, tsz) = verify_pcbm_v1_rv64_slice(pcbm, marks, dir);
            if rc == RC_VERIFIED {
                (rc, ab, asz, tsz)
            } else {
                let raw_tsz = read_u32_le(pcbm, 16) as usize;
                let raw_ab = read_u64_le(pcbm, 32);
                let raw_asz = read_u64_le(pcbm, 40);
                (rc, raw_ab, raw_asz, raw_tsz)
            }
        };
        *core::ptr::addr_of_mut!(LAST_VERIFY_RC) = v_rc;
        if bypass_stage0 == 0 && v_rc != RC_VERIFIED {
            return v_rc;
        }

        let pcbm_len_usize = p_end - p_start;
        if text_sz == 0 || (text_sz & 3) != 0 || text_sz > pcbm_len_usize - PCBM_HEADER_SIZE {
            return RC_PCBM_TRUNCATED;
        }

        // Load Arena Q20 state slots (16 x i64 = 128 B U-mode arena window at a_base)
        let mut arena: [u64; 16] = [0; 16];
        let mut i = 0usize;
        while i < (in_dim as usize) {
            arena[i] = read_u64_le(buf, s_start + i * 8);
            i += 1;
        }

        let mut regs: [u64; 32] = [0; 32];
        let n_insns = text_sz / 4;
        let text_base = p_start + PCBM_HEADER_SIZE;
        let mut executed: u32 = 0;
        let mut halted = false;

        let mut idx = 0usize;
        while idx < n_insns {
            let w = read_u32_le(buf, text_base + idx * 4);
            let op = w & 0x7F;
            let rd = ((w >> 7) & 0x1F) as usize;
            let f3 = (w >> 12) & 0x7;
            let rs1 = ((w >> 15) & 0x1F) as usize;
            let rs2 = ((w >> 20) & 0x1F) as usize;
            let f7 = (w >> 25) & 0x7F;
            regs[0] = 0;
            executed += 1;

            if op == 0b011_0111 {
                regs[rd] = ((w & 0xFFFF_F000) as i32 as i64) as u64;
            } else if op == 0b001_0011 {
                let imm = sext12(w >> 20);
                let shamt = (w >> 20) & 0x3F;
                let f6 = (w >> 26) & 0x3F;
                if f3 == 0 {
                    regs[rd] = regs[rs1].wrapping_add(imm as u64);
                } else if f3 == 4 {
                    regs[rd] = regs[rs1] ^ (imm as u64);
                } else if f3 == 1 && f6 == 0 {
                    regs[rd] = regs[rs1].wrapping_shl(shamt);
                } else if f3 == 5 && f6 == 0b01_0000 {
                    regs[rd] = ((regs[rs1] as i64).wrapping_shr(shamt)) as u64;
                } else {
                    *core::ptr::addr_of_mut!(LAST_RV64_INSNS) = executed;
                    return RC_RV64_TRAP;
                }
            } else if op == 0b011_0011 {
                if f7 == 0 && f3 == 0 {
                    regs[rd] = regs[rs1].wrapping_add(regs[rs2]);
                } else if f7 == 0b010_0000 && f3 == 0 {
                    regs[rd] = regs[rs1].wrapping_sub(regs[rs2]);
                } else if f7 == 0 && f3 == 7 {
                    regs[rd] = regs[rs1] & regs[rs2];
                } else if f7 == 1 && f3 == 0 {
                    regs[rd] = ((regs[rs1] as i64).wrapping_mul(regs[rs2] as i64)) as u64;
                } else {
                    *core::ptr::addr_of_mut!(LAST_RV64_INSNS) = executed;
                    return RC_RV64_TRAP;
                }
            } else if op == 0b000_0011 && f3 == 3 {
                let addr = regs[rs1].wrapping_add(sext12(w >> 20) as u64);
                if addr < a_base || addr + 8 > a_base.saturating_add(a_sz) || ((addr - a_base) & 7) != 0 {
                    *core::ptr::addr_of_mut!(LAST_RV64_INSNS) = executed;
                    return RC_RV64_TRAP;
                }
                // Compared as u64: a 32-bit usize would wrap a far address onto a real slot.
                let slot = (addr - a_base) / 8;
                if slot >= arena.len() as u64 {
                    *core::ptr::addr_of_mut!(LAST_RV64_INSNS) = executed;
                    return RC_RV64_TRAP;
                }
                regs[rd] = arena[slot as usize];
            } else if op == 0b010_0011 && f3 == 3 {
                let s_imm = (((w >> 25) & 0x7F) << 5) | ((w >> 7) & 0x1F);
                let addr = regs[rs1].wrapping_add(sext12(s_imm) as u64);
                if addr < a_base || addr + 8 > a_base.saturating_add(a_sz) || ((addr - a_base) & 7) != 0 {
                    *core::ptr::addr_of_mut!(LAST_RV64_INSNS) = executed;
                    return RC_RV64_TRAP;
                }
                // Compared as u64: a 32-bit usize would wrap a far address onto a real slot.
                let slot = (addr - a_base) / 8;
                if slot >= arena.len() as u64 {
                    *core::ptr::addr_of_mut!(LAST_RV64_INSNS) = executed;
                    return RC_RV64_TRAP;
                }
                arena[slot as usize] = regs[rs2];
            } else if op == 0b111_0011 && w == 0x0000_0073 {
                if (regs[17] as i64) != RV64_EXIT_SYSCALL {
                    *core::ptr::addr_of_mut!(LAST_RV64_INSNS) = executed;
                    return RC_RV64_TRAP;
                }
                halted = true;
                break;
            } else {
                *core::ptr::addr_of_mut!(LAST_RV64_INSNS) = executed;
                return RC_RV64_TRAP;
            }
            regs[0] = 0;
            idx += 1;
        }

        *core::ptr::addr_of_mut!(LAST_RV64_INSNS) = executed;
        if !halted {
            return RC_RV64_TRAP;
        }

        // Write out_dim Q20 results back into SCRATCH_BUF[state_off + in_dim*8 ..]
        let mut m = 0usize;
        while m < (out_dim as usize) {
            let val = arena[(in_dim as usize) + m].to_le_bytes();
            let dst = s_start + ((in_dim as usize) + m) * 8;
            buf[dst..dst + 8].copy_from_slice(&val);
            m += 1;
        }
        RC_VERIFIED
    }
}

/// Exact count of RV64IM machine instructions executed on the last `pcbm_exec_rv64_zoh` call.
#[no_mangle]
pub extern "C" fn pcbm_last_rv64_insns() -> u32 {
    unsafe { *core::ptr::addr_of!(LAST_RV64_INSNS) }
}

/// Last Stage-0 `.pcbm` v1 verification return code (`0` = `RC_VERIFIED`).
#[no_mangle]
pub extern "C" fn pcbm_last_verify_rc() -> u32 {
    unsafe { *core::ptr::addr_of!(LAST_VERIFY_RC) }
}

// ===========================================================================
// PP-0260 Vertical Thread #4 Extensions (kept inside stage0_lrat.wasm so
// wasm_cores stays locked at 14 with +0 B cold-boot delta):
//   1. q411_vs_fp_splitk_probe   — real IEEE-754 FP32/BF16 vs Q4.11 Int64 split-K
//   2. toploc_commit_write/check — 258-byte TOPLOC provenance commitment
//   3. pcbm_exec_rv64_simplex    — ModelPlex Q20 runtime Simplex gate
//   4. pcc_wire_gate_audit       — PccWireGate0 JSON duplicate-key / >2^53 / NUL
// ===========================================================================

static mut LAST_SIMPLEX_DECISION: u32 = 0;

#[inline]
fn round_bf16(x: f32) -> f32 {
    let bits = x.to_bits();
    let lsb = (bits >> 16) & 1;
    let rounded = bits.wrapping_add(0x7FFF + lsb) & 0xFFFF_0000;
    f32::from_bits(rounded)
}

#[inline]
fn f32_ulp_distance(a: f32, b: f32) -> u32 {
    let ba = a.to_bits();
    let bb = b.to_bits();
    let oa = if (ba & 0x8000_0000) != 0 { !ba } else { ba ^ 0x8000_0000 };
    let ob = if (bb & 0x8000_0000) != 0 { !bb } else { bb ^ 0x8000_0000 };
    if oa >= ob { oa - ob } else { ob - oa }
}

#[inline]
fn sat_q411_i64(x: i64) -> i32 {
    if x < -32768 {
        -32768
    } else if x > 32767 {
        32767
    } else {
        x as i32
    }
}

#[inline]
fn write_u32_le(buf: &mut [u8], off: usize, v: u32) {
    let b = v.to_le_bytes();
    buf[off] = b[0];
    buf[off + 1] = b[1];
    buf[off + 2] = b[2];
    buf[off + 3] = b[3];
}

/// Real IEEE-754 FP32 / BF16 vs exact Int64 Q4.11 MAC (`SOC-015` `Q411MacTile`) split-K probe.
///
/// Both sides add the same numbers. Runs a 64-element near-boundary logit pair `(wA · x, wB · x)` with opposing large/small terms
/// whose sum sits near the argmax tie boundary, reduced sequentially (`split_k=1`) vs across `K`
/// parallel split-K trees (`K in {1, 2, 4, 8}`). Writes a 48-byte telemetry struct to `SCRATCH_BUF[0..48]`
/// and returns flip flags (`bit0=fp32_flip`, `bit1=bf16_flip`, `bit2=q411_flip` [always 0]).
/// A margin that becomes exactly 0 counts as a flip too.
#[no_mangle]
pub extern "C" fn q411_vs_fp_splitk_probe(split_k: u32, seed: u32) -> u32 {
    let k: usize = match split_k {
        1 | 2 | 4 | 8 => split_k as usize,
        _ => 1,
    };

    // Deterministic 64-term Q4.11 weights & activations with exact cancellation + subtle residual
    // so sequential vs split-K reduction rounds differently in FP32 and BF16 (and changes the argmax in BF16),
    // while Int64 Q4.11 accumulation is algebraically invariant across all split-K partitions.
    let mut wa: [i32; 64] = [0; 64];
    let mut wb: [i32; 64] = [0; 64];
    let mut xs: [i32; 64] = [0; 64];

    let mut st = seed.wrapping_mul(1664525).wrapping_add(1013904223) ^ 0x5050_0260;
    let mut i = 0usize;
    while i < 64 {
        st = st.wrapping_mul(1664525).wrapping_add(1013904223);
        let small = (((st >> 16) & 0x3F) as i32) - 31; // tiny Q4.11 residual
        if i % 8 == 0 {
            // Large positive anchor (+15.99 in Q4.11)
            wa[i] = 32752;
            wb[i] = 32752;
            xs[i] = 32752;
        } else if i % 8 == 1 {
            // Opposing negative anchor (-15.99 in Q4.11) — cancels term i-1 in exact arithmetic
            wa[i] = -32752;
            wb[i] = -32752;
            xs[i] = 32752;
        } else if i % 8 == 2 {
            // Large mid-magnitude positive term that swaps FP rounding bin under split-K regrouping
            wa[i] = 16384 + small;
            wb[i] = 16384 + small;
            xs[i] = 24576;
        } else if i % 8 == 3 {
            wa[i] = -16384 - small;
            wb[i] = -16384 - small;
            xs[i] = 24576;
        } else {
            // Small signal terms that decide the true argmax (logitA slightly > logitB in exact math)
            wa[i] = 129 + (small & 7);
            wb[i] = 128 + (small & 7);
            xs[i] = 2048 + ((i as i32) * 19);
        }
        i += 1;
    }

    let reduce_all = |partitions: usize| -> (f32, f32, f32, f32, i32, i32) {
        let mut f32_a = [0.0f32; 8];
        let mut f32_b = [0.0f32; 8];
        let mut bf16_a = [0.0f32; 8];
        let mut bf16_b = [0.0f32; 8];
        let mut q_a = [0i64; 8];
        let mut q_b = [0i64; 8];

        let mut idx = 0usize;
        while idx < 64 {
            let p = idx % partitions;
            // The same Q4.11 numbers as below, in real units (1/2048)
            let x_f = (xs[idx] as f32) * (1.0f32 / 2048.0f32);
            let wa_f = (wa[idx] as f32) * (1.0f32 / 2048.0f32);
            let wb_f = (wb[idx] as f32) * (1.0f32 / 2048.0f32);
            let pa = wa_f * x_f;
            let pb = wb_f * x_f;
            f32_a[p] = f32_a[p] + pa;
            f32_b[p] = f32_b[p] + pb;

            let pa16 = round_bf16(round_bf16(wa_f) * round_bf16(x_f));
            let pb16 = round_bf16(round_bf16(wb_f) * round_bf16(x_f));
            bf16_a[p] = round_bf16(bf16_a[p] + pa16);
            bf16_b[p] = round_bf16(bf16_b[p] + pb16);

            q_a[p] += (wa[idx] as i64) * (xs[idx] as i64);
            q_b[p] += (wb[idx] as i64) * (xs[idx] as i64);
            idx += 1;
        }

        let mut fa = 0.0f32;
        let mut fb = 0.0f32;
        let mut ba = 0.0f32;
        let mut bb = 0.0f32;
        let mut qa = 0i64;
        let mut qb = 0i64;
        let mut p = 0usize;
        while p < partitions {
            fa = fa + f32_a[p];
            fb = fb + f32_b[p];
            ba = round_bf16(ba + bf16_a[p]);
            bb = round_bf16(bb + bf16_b[p]);
            qa += q_a[p];
            qb += q_b[p];
            p += 1;
        }
        (fa, fb, ba, bb, sat_q411_i64(qa >> 11), sat_q411_i64(qb >> 11))
    };

    let (fa1, fb1, ba1, bb1, qa1, qb1) = reduce_all(1);
    let (fak, fbk, bak, bbk, qak, qbk) = reduce_all(k);

    let f32_ulp = f32_ulp_distance(fa1, fak).max(f32_ulp_distance(fb1, fbk));
    let bf16_ulp = (f32_ulp_distance(ba1, bak).max(f32_ulp_distance(bb1, bbk))) >> 16;
    let q411_ulp = qa1.abs_diff(qak) + qb1.abs_diff(qbk);

    let m_f1 = fa1 - fb1;
    let m_fk = fak - fbk;
    let m_b1 = ba1 - bb1;
    let m_bk = bak - bbk;

    let f32_flip: u32 = if (m_f1 >= 0.0) != (m_fk >= 0.0) || (k > 1 && m_fk == 0.0 && m_f1 != 0.0) { 1 } else { 0 };
    let bf16_flip: u32 = if (m_b1 >= 0.0) != (m_bk >= 0.0) || (k > 1 && m_bk == 0.0 && m_b1 != 0.0) { 1 } else { 0 };
    let q411_flip: u32 = if (qa1 >= qb1) != (qak >= qbk) { 1 } else { 0 };
    let flags = f32_flip | (bf16_flip << 1) | (q411_flip << 2);

    unsafe {
        let buf = &mut *core::ptr::addr_of_mut!(SCRATCH_BUF);
        write_u32_le(buf, 0, f32_ulp);
        write_u32_le(buf, 4, bf16_ulp);
        write_u32_le(buf, 8, q411_ulp);
        write_u32_le(buf, 12, flags);
        write_u32_le(buf, 16, m_fk.to_bits());
        write_u32_le(buf, 20, m_bk.to_bits());
        write_u32_le(buf, 24, qak as u32);
        write_u32_le(buf, 28, qbk as u32);
        write_u32_le(buf, 32, m_f1.to_bits());
        write_u32_le(buf, 36, m_b1.to_bits());
        write_u32_le(buf, 40, qa1 as u32);
        write_u32_le(buf, 44, qak as u32);
        // Export exact 64-lane i16_le Q4.11 vectors for 3-way RV64IM / SOC-015 / IEEE-754 lockstep
        let mut lane = 0usize;
        while lane < 64 {
            let aw = (wa[lane] as i16).to_le_bytes();
            let bw = (wb[lane] as i16).to_le_bytes();
            let xv = (xs[lane] as i16).to_le_bytes();
            buf[64 + lane * 2] = aw[0];
            buf[64 + lane * 2 + 1] = aw[1];
            buf[192 + lane * 2] = bw[0];
            buf[192 + lane * 2 + 1] = bw[1];
            buf[320 + lane * 2] = xv[0];
            buf[320 + lane * 2 + 1] = xv[1];
            lane += 1;
        }
    }
    flags
}

/// Widened `Int64` Q4.11 dot-product: the sum that `PhysProofOS.Q411PcbmCompiler0` compiles for RV64IM
/// and `SOC-015` `pp_q411_mac_tile` computes. This is a Rust loop. In spite of the name it runs no RV64
/// instruction, so it leaves the instruction count of `pcbm_last_rv64_insns` alone. Reads `len` signed `i16_le` weights at `w_off` and inputs at
/// `x_off`, writes the exact 64-bit accumulator to `SCRATCH_BUF[48..56]`, and returns the saturated Q4.11 `i16` result (`sat_q411_i64(acc >> 11)`).
#[no_mangle]
pub extern "C" fn q411_rv64_dot_exec(w_off: u32, x_off: u32, len: u32) -> i32 {
    if len == 0 || len > 1024 {
        return 0;
    }
    let byte_len = len * 2;
    let (ws, _) = match slice_bounds(w_off, byte_len) {
        Some(b) => b,
        None => return 0,
    };
    let (xs_s, _) = match slice_bounds(x_off, byte_len) {
        Some(b) => b,
        None => return 0,
    };
    unsafe {
        let buf = &mut *core::ptr::addr_of_mut!(SCRATCH_BUF);
        let mut acc: i64 = 0;
        let mut i = 0usize;
        while i < (len as usize) {
            let wv = i16::from_le_bytes([buf[ws + i * 2], buf[ws + i * 2 + 1]]) as i64;
            let xv = i16::from_le_bytes([buf[xs_s + i * 2], buf[xs_s + i * 2 + 1]]) as i64;
            acc = acc.wrapping_add(wv.wrapping_mul(xv));
            i += 1;
        }
        let ab = acc.to_le_bytes();
        let mut k = 0usize;
        while k < 8 {
            buf[48 + k] = ab[k];
            k += 1;
        }
        sat_q411_i64(acc >> 11)
    }
}

/// Write a deterministic 258-byte TOPLOC-compatible activation commitment into `SCRATCH_BUF[out_off..out_off+258]`.
/// Input: `act_len` signed `i16_le` Q4.11 activations at `SCRATCH_BUF[act_off..act_off + act_len*2]`.
/// Shows nothing about `y = f_W(x)` unless the activations come from a run of that model; NEVER proves safety (`Safe(y)`).
#[no_mangle]
pub extern "C" fn toploc_commit_write(act_off: u32, act_len: u32, out_off: u32) -> u32 {
    if act_len == 0 || act_len > 2048 {
        return 1;
    }
    let a_bytes = act_len * 2;
    let (a_start, a_end) = match slice_bounds(act_off, a_bytes) {
        Some(b) => b,
        None => return 1,
    };
    let (o_start, o_end) = match slice_bounds(out_off, 258) {
        Some(b) => b,
        None => return 1,
    };
    if a_start < o_end && o_start < a_end {
        return 1;
    }
    unsafe {
        let buf = &mut *core::ptr::addr_of_mut!(SCRATCH_BUF);
        let n = act_len as usize;
        // Deterministic top-128 magnitude selection + IEEE CRC32 polynomial fold over all activations
        let mut top_vals: [i16; 128] = [0; 128];
        let mut top_mags: [u32; 128] = [0; 128];
        let mut i = 0usize;
        while i < n {
            let v = i16::from_le_bytes([buf[a_start + i * 2], buf[a_start + i * 2 + 1]]);
            let mag = (v as i32).unsigned_abs();
            // Insert into sorted top-128 array if larger than minimum slot
            if mag > top_mags[127] || i < 128 {
                let mut pos = 127usize;
                while pos > 0 && mag > top_mags[pos - 1] {
                    top_mags[pos] = top_mags[pos - 1];
                    top_vals[pos] = top_vals[pos - 1];
                    pos -= 1;
                }
                if mag >= top_mags[pos] || i < 128 {
                    top_mags[pos] = mag;
                    top_vals[pos] = v;
                }
            }
            i += 1;
        }
        let poly_crc = crc32_ieee_bytes(&buf[a_start..a_end]);
        let mix_lo = (poly_crc & 0xFFFF) as u16;
        let mix_hi = (poly_crc >> 16) as u16;
        buf[o_start] = 1;   // TOPLOC v1
        buf[o_start + 1] = 128; // top_k = 128
        let mut k = 0usize;
        while k < 128 {
            let mut lane = top_vals[k] as u16;
            if k == 126 {
                lane ^= mix_lo;
            } else if k == 127 {
                lane ^= mix_hi;
            }
            let lb = lane.to_le_bytes();
            buf[o_start + 2 + k * 2] = lb[0];
            buf[o_start + 2 + k * 2 + 1] = lb[1];
            k += 1;
        }
    }
    0
}

/// Verify a 258-byte TOPLOC commitment against activations in `SCRATCH_BUF`.
/// Returns `0` iff the commitment belongs to these activations, `1` on bad length/header, `2` on mismatch.
#[no_mangle]
pub extern "C" fn toploc_commit_check(
    act_off: u32,
    act_len: u32,
    commit_off: u32,
    commit_len: u32,
) -> u32 {
    if commit_len != 258 {
        return 1;
    }
    let (c_start, c_end) = match slice_bounds(commit_off, 258) {
        Some(b) => b,
        None => return 1,
    };
    let tmp_off = (SCRATCH_CAP - 264) as u32;
    if c_end > (tmp_off as usize) {
        return 1;
    }
    if toploc_commit_write(act_off, act_len, tmp_off) != 0 {
        return 1;
    }
    unsafe {
        let buf = &*core::ptr::addr_of!(SCRATCH_BUF);
        let t_start = tmp_off as usize;
        if buf[c_start] != 1 || buf[c_start + 1] != 128 {
            return 1;
        }
        let mut diff: u8 = 0;
        let mut i = 0usize;
        while i < 258 {
            diff |= buf[c_start + i] ^ buf[t_start + i];
            i += 1;
        }
        if diff == 0 { 0 } else { 2 }
    }
}

/// The ModelPlex Q20 runtime Simplex gate (`SimplexEnvelope0.simplexControl0`) in `#![no_std]` Wasm. This is one
/// comparison in Rust. In spite of the name it reads no `.pcbm` file and runs no RV64 instruction.
/// - `armed == 1`: admits `u_nn_q20` iff `(dv_nn_q20 + eps_ode_q20) <= -rho_q20`; else overrides to `u_fb_q20`.
/// - `armed == 0`: open-loop un-gated neural execution (records `LAST_SIMPLEX_DECISION = 2` if unsafe).
#[no_mangle]
pub extern "C" fn pcbm_exec_rv64_simplex(
    u_nn_q20: i32,
    u_fb_q20: i32,
    dv_nn_q20: i32,
    eps_ode_q20: i32,
    rho_q20: i32,
    armed: u32,
) -> i32 {
    let lhs = (dv_nn_q20 as i64) + (eps_ode_q20 as i64);
    let rhs = -(rho_q20 as i64);
    let safe_nn = lhs <= rhs;
    if armed == 0 {
        unsafe {
            *core::ptr::addr_of_mut!(LAST_SIMPLEX_DECISION) = if safe_nn { 1 } else { 2 };
        }
        return u_nn_q20;
    }
    if safe_nn {
        unsafe { *core::ptr::addr_of_mut!(LAST_SIMPLEX_DECISION) = 1; }
        u_nn_q20
    } else {
        unsafe { *core::ptr::addr_of_mut!(LAST_SIMPLEX_DECISION) = 0; }
        u_fb_q20
    }
}

/// Last Simplex gate decision (`0` = overridden to certified fallback, `1` = neural admitted, `2` = open-loop unsafe breach).
#[no_mangle]
pub extern "C" fn simplex_last_decision() -> u32 {
    unsafe { *core::ptr::addr_of!(LAST_SIMPLEX_DECISION) }
}

// The shortest key with its colon is `"":`, and the shortest scope is one byte.
static mut WIRE_KEYS: [u16; SCRATCH_CAP / 3 + 1] = [0; SCRATCH_CAP / 3 + 1];
static mut WIRE_SCOPES: [u16; SCRATCH_CAP + 1] = [0; SCRATCH_CAP + 1];

/// The four hex digits of the `\u` escape at `at`.
fn json_u_escape(buf: &[u8], at: usize) -> Option<u32> {
    if buf.len() < at + 6 || buf[at] != b'\\' || buf[at + 1] != b'u' {
        return None;
    }
    let mut v = 0u32;
    let mut i = at + 2;
    while i < at + 6 {
        v = v << 4 | (buf[i] as char).to_digit(16)?;
        i += 1;
    }
    Some(v)
}

/// The character of a JSON string at `at`, with escapes resolved, and the position after it.
fn json_char(buf: &[u8], at: usize) -> (u32, usize) {
    let b = buf[at];
    if b == b'\\' {
        if let Some(hi) = json_u_escape(buf, at) {
            if hi & 0xFC00 == 0xD800 {
                if let Some(lo) = json_u_escape(buf, at + 6) {
                    if lo & 0xFC00 == 0xDC00 {
                        return (0x1_0000 + ((hi & 0x3FF) << 10 | (lo & 0x3FF)), at + 12);
                    }
                }
            }
            return (hi, at + 6);
        }
        let c = match buf[at + 1] {
            b'b' => 8,
            b't' => 9,
            b'n' => 10,
            b'f' => 12,
            b'r' => 13,
            c => c,
        };
        return (c as u32, at + 2);
    }
    // UTF-8: the ones at the front of the first byte give the length
    let len = (b.leading_ones() as usize).min(4);
    if len < 2 {
        return (b as u32, at + 1);
    }
    let mut c = (b as u32) & (0x7F >> len);
    let mut i = at + 1;
    while i < at + len && i < buf.len() && buf[i] & 0xC0 == 0x80 {
        c = c << 6 | (buf[i] & 0x3F) as u32;
        i += 1;
    }
    (c, i)
}

/// Whether the JSON strings that start at `a` and `b`, after their quotes, mean the same. Both have to end in a quote.
fn same_json_string(buf: &[u8], mut a: usize, mut b: usize) -> bool {
    loop {
        if buf[a] == b'"' || buf[b] == b'"' {
            return buf[a] == buf[b];
        }
        let (ca, na) = json_char(buf, a);
        let (cb, nb) = json_char(buf, b);
        if ca != cb {
            return false;
        }
        a = na;
        b = nb;
    }
}

/// Fail-closed wire boundary auditor matching `PhysProofOS.PccWireGate0` (`#verify/leanos_pcc_wire_gate_cic0`).
/// Scans a JSON/wire payload in `SCRATCH_BUF[buf_off..buf_off+buf_len]` for:
///   - `bit 0 (1)`: embedded NUL byte (`0x00`) or `\u0000` JSON escape (C-string path truncation)
///   - `bit 1 (2)`: integer literal exceeding IEEE-754 safe integer bound `2^53 = 9007199254740992`
///   - `bit 2 (4)`: the same key twice in one object, also if one is spelled with escapes (JSON parser differential)
#[no_mangle]
pub extern "C" fn pcc_wire_gate_audit(buf_off: u32, buf_len: u32) -> u32 {
    let (start, end) = match slice_bounds(buf_off, buf_len) {
        Some(b) => b,
        None => return 0x8000_0000,
    };
    unsafe {
        let all_buf = &*core::ptr::addr_of!(SCRATCH_BUF);
        let buf = &all_buf[start..end];
        let mut flags: u32 = 0;
        let n = buf.len();
        let mut i = 0usize;

        // Pass 1: embedded NUL or \u0000 escape
        while i < n {
            if buf[i] == 0 {
                flags |= 1;
            }
            if i + 5 < n
                && buf[i] == b'\\'
                && (buf[i + 1] == b'u' || buf[i + 1] == b'U')
                && buf[i + 2] == b'0'
                && buf[i + 3] == b'0'
                && buf[i + 4] == b'0'
                && buf[i + 5] == b'0'
            {
                flags |= 1;
            }
            i += 1;
        }

        // Pass 2: integer literals > 2^53 outside strings
        i = 0;
        let mut in_str = false;
        let mut esc = false;
        while i < n {
            let b = buf[i];
            if in_str {
                if esc {
                    esc = false;
                } else if b == b'\\' {
                    esc = true;
                } else if b == b'"' {
                    in_str = false;
                }
                i += 1;
                continue;
            }
            if b == b'"' {
                in_str = true;
                i += 1;
                continue;
            }
            if b >= b'0' && b <= b'9' {
                let mut val: u128 = 0;
                while i < n && buf[i] >= b'0' && buf[i] <= b'9' {
                    val = val.saturating_mul(10).saturating_add((buf[i] - b'0') as u128);
                    i += 1;
                }
                if val > 9_007_199_254_740_992u128 {
                    flags |= 2;
                }
                // The digits of a fraction are not an integer.
                if i < n && buf[i] == b'.' {
                    i += 1;
                    while i < n && buf[i] >= b'0' && buf[i] <= b'9' {
                        i += 1;
                    }
                }
                continue;
            }
            i += 1;
        }

        // Pass 3: duplicate keys in the same JSON object. Every `{` and `[` opens a scope, whose keys start at
        // `scopes[depth]` in `keys`. Both tables have room for all that fits into the buffer.
        let keys = &mut *core::ptr::addr_of_mut!(WIRE_KEYS);
        let scopes = &mut *core::ptr::addr_of_mut!(WIRE_SCOPES);
        let mut key_count = 0usize;
        let mut depth = 0usize;
        i = 0;
        in_str = false;
        esc = false;
        let mut str_start = 0usize;
        while i < n {
            let b = buf[i];
            if in_str {
                if esc {
                    esc = false;
                } else if b == b'\\' {
                    esc = true;
                } else if b == b'"' {
                    in_str = false;
                    if depth > 0 {
                        let mut j = i + 1;
                        while j < n && (buf[j] == b' ' || buf[j] == b'\t' || buf[j] == b'\r' || buf[j] == b'\n') {
                            j += 1;
                        }
                        if j < n && buf[j] == b':' {
                            let mut prev = scopes[depth] as usize;
                            while prev < key_count {
                                if same_json_string(buf, keys[prev] as usize, str_start) {
                                    flags |= 4;
                                }
                                prev += 1;
                            }
                            keys[key_count] = str_start as u16;
                            key_count += 1;
                        }
                    }
                }
                i += 1;
                continue;
            }
            if b == b'"' {
                in_str = true;
                str_start = i + 1;
            } else if b == b'{' || b == b'[' {
                depth += 1;
                scopes[depth] = key_count as u16;
            } else if (b == b'}' || b == b']') && depth > 0 {
                key_count = scopes[depth] as usize;
                depth -= 1;
            }
            i += 1;
        }
        flags
    }
}

// ===========================================================================
// CI-3: Constant-time #![no_std] PCA1 Wegman-Carter F_{2^61-1} MAC Gate
// Mirrors `physproof-system/metal/tcb/vm-pcbm-auth/src/lib.rs` & `PhysProofOS.P61Rv64Mac`
// ===========================================================================

const P61: u64 = 0x1FFF_FFFF_FFFF_FFFF;
const PCA1_BASE_LEN: usize = 32;
const DEMO_PCA1_KEY_ID: u64 = 0x5050_0260_0000_0001;
const DEMO_K1_A: u64 = 0x0515_2535_4555_6575;
const DEMO_K2_A: u64 = 0x0123_4567_89AB_CDEF;
const DEMO_K1_B: u64 = 0x0A1B_2C3D_4E5F_6071;
const DEMO_K2_B: u64 = 0x0FED_CBA9_8765_4321;

pub const RC_PCA1_TRUNCATED: u32 = 30;
pub const RC_PCA1_BAD_MAGIC_OR_VER: u32 = 31;
pub const RC_PCA1_KEY_ID_MISMATCH: u32 = 32;
pub const RC_PCA1_NON_CANONICAL_TAG: u32 = 34;
pub const RC_PCA1_MAC_MISMATCH: u32 = 35;

#[inline]
const fn p61_cond_sub(x: u64) -> u64 {
    let mask = ((x < P61) as u64).wrapping_sub(1) & P61;
    x.wrapping_sub(mask)
}

#[inline]
const fn p61_mul(a: u64, b: u64) -> u64 {
    let prod = (a as u128) * (b as u128);
    let (lo, hi) = (prod as u64, (prod >> 64) as u64);
    let s = (lo & P61) + ((hi << 3) | (lo >> 61));
    p61_cond_sub((s & P61) + (s >> 61))
}

#[inline]
const fn p61_add(a: u64, b: u64) -> u64 {
    p61_cond_sub(a + b)
}

#[inline]
const fn horner_feed_p61(mut acc: u64, k1: u64, data: &[u8]) -> u64 {
    let mut i = 0usize;
    while i < data.len() {
        let mut limb = 0u64;
        let mut j = 0usize;
        while j < 7 && i + j < data.len() {
            limb |= (data[i + j] as u64) << (j * 8);
            j += 1;
        }
        acc = p61_add(p61_mul(acc, k1), limb);
        i += 7;
    }
    acc
}

#[inline]
const fn wc_poly_mac61_two(k1: u64, k2: u64, first: &[u8], second: &[u8]) -> u64 {
    let acc = horner_feed_p61(horner_feed_p61(0, k1, first), k1, second);
    let len_limb = ((first.len() as u64) ^ ((second.len() as u64) << 32)) & P61;
    p61_add(p61_mul(p61_add(p61_mul(acc, k1), len_limb), k1), k2)
}

#[inline]
const fn ct_eq_u64(a: u64, b: u64) -> bool {
    let d = a ^ b;
    ((d | d.wrapping_neg()) >> 63) == 0
}

#[inline]
fn write_u64_le(buf: &mut [u8], off: usize, v: u64) {
    let b = v.to_le_bytes();
    let mut i = 0usize;
    while i < 8 {
        buf[off + i] = b[i];
        i += 1;
    }
}

/// Sign `SCRATCH_BUF[pcbm_off..pcbm_off+pcbm_len]` with the deterministic sandbox demo `PCA1`
/// dual-key Wegman-Carter `F_{2^61-1}` MAC trailer, writing 32 bytes at `out_trailer_off`.
#[no_mangle]
pub extern "C" fn pca1_mac61_sign_demo(
    pcbm_off: u32,
    pcbm_len: u32,
    out_trailer_off: u32,
) -> u32 {
    let (ps, pe) = match slice_bounds(pcbm_off, pcbm_len) {
        Some(b) => b,
        None => return RC_CAPACITY_EXCEEDED,
    };
    let (os, oe) = match slice_bounds(out_trailer_off, PCA1_BASE_LEN as u32) {
        Some(b) => b,
        None => return RC_CAPACITY_EXCEEDED,
    };
    if ps < oe && os < pe {
        return RC_CAPACITY_EXCEEDED;
    }
    unsafe {
        let buf = &mut *core::ptr::addr_of_mut!(SCRATCH_BUF);
        let mut meta = [0u8; 16];
        meta[0] = b'P';
        meta[1] = b'C';
        meta[2] = b'A';
        meta[3] = b'1';
        meta[4] = 1; // version = 1
        meta[5] = 0;
        meta[6] = 1; // AUTH_FLAG_WC_P61
        meta[7] = 0;
        let kb = DEMO_PCA1_KEY_ID.to_le_bytes();
        let mut i = 0usize;
        while i < 8 {
            meta[8 + i] = kb[i];
            i += 1;
        }
        let tag_a = wc_poly_mac61_two(DEMO_K1_A, DEMO_K2_A, &buf[ps..pe], &meta);
        let tag_b = wc_poly_mac61_two(DEMO_K1_B, DEMO_K2_B, &buf[ps..pe], &meta);
        let mut j = 0usize;
        while j < 16 {
            buf[os + j] = meta[j];
            j += 1;
        }
        write_u64_le(buf, os + 16, tag_a);
        write_u64_le(buf, os + 24, tag_b);
    }
    RC_VERIFIED
}

/// Fail-closed `PCA1` MAC + full Stage-0 `.pcbm` v1 / `VMP1` / LRAT / RV64IM VCG verifier.
/// Checks `PCA1` envelope BEFORE parsing/admitting `.pcbm`; returns `0` iff BOTH pass.
#[no_mangle]
pub extern "C" fn pca1_mac61_verify(env_off: u32, env_len: u32) -> u32 {
    let (es, ee) = match slice_bounds(env_off, env_len) {
        Some(b) => b,
        None => return RC_CAPACITY_EXCEEDED,
    };
    unsafe {
        let buf = &*core::ptr::addr_of!(SCRATCH_BUF);
        let env = &buf[es..ee];
        if env.len() < PCBM_HEADER_SIZE + PCA1_BASE_LEN {
            return RC_PCA1_TRUNCATED;
        }
        let text_sz = read_u32_le(env, 16) as usize;
        let proof_sz = read_u32_le(env, 20) as usize;
        let pcbm_len = match PCBM_HEADER_SIZE.checked_add(text_sz).and_then(|v| v.checked_add(proof_sz)) {
            Some(v) => v,
            None => return RC_PCA1_TRUNCATED,
        };
        if env.len() - PCA1_BASE_LEN < pcbm_len {
            return RC_PCA1_TRUNCATED;
        }
        let raw_pcbm = &env[..pcbm_len];
        let t = &env[pcbm_len..];
        if t.len() != PCA1_BASE_LEN || &t[0..4] != b"PCA1" {
            return RC_PCA1_BAD_MAGIC_OR_VER;
        }
        let ver = read_u16_le(t, 4);
        let flags = read_u16_le(t, 6);
        if ver != 1 || flags != 1 {
            return RC_PCA1_BAD_MAGIC_OR_VER;
        }
        let key_id = read_u64_le(t, 8);
        if key_id != DEMO_PCA1_KEY_ID {
            return RC_PCA1_KEY_ID_MISMATCH;
        }
        let tag_a = read_u64_le(t, 16);
        let tag_b = read_u64_le(t, 24);
        if tag_a >= P61 || tag_b >= P61 {
            return RC_PCA1_NON_CANONICAL_TAG;
        }
        let calc_a = wc_poly_mac61_two(DEMO_K1_A, DEMO_K2_A, raw_pcbm, &t[..16]);
        let calc_b = wc_poly_mac61_two(DEMO_K1_B, DEMO_K2_B, raw_pcbm, &t[..16]);
        if !(ct_eq_u64(tag_a, calc_a) & ct_eq_u64(tag_b, calc_b)) {
            return RC_PCA1_MAC_MISMATCH;
        }
        let marks = &mut *core::ptr::addr_of_mut!(LIT_MARKS);
        let dir = &mut *core::ptr::addr_of_mut!(CLAUSE_DIR);
        let (rc, _, _, _) = verify_pcbm_v1_rv64_slice(raw_pcbm, marks, dir);
        *core::ptr::addr_of_mut!(LAST_VERIFY_RC) = rc;
        rc
    }
}
