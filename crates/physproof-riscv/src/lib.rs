#![no_std]

//! Bare-metal `#![no_std]` WebAssembly RISC-V RV64IM (+ Zicsr + PMP + Sv39 + NS16550A UART, no A, F, D or C)
//! emulator executing the byte-identical Lean 4 `bv_decide`-verified `lean-os` reset-vector ROMs
//! directly in the browser.
//!
//! It follows the instruction-set model `PhysProofISA.Stage3Isa` of physproof-system, with one difference: an exception
//! while `mtvec` is 0 stops the machine (`trapped`), and the model goes on at address 0. No proof connects the two.
//! `tests/riscv_model.test.mjs` runs programs whose results come from the Lean model.

use core::arch::wasm32::unreachable;
use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    unreachable()
}

pub const RESET_PC: u64 = 0x8000_0000;
pub const DRAM_SIZE: usize = 65536;
pub const UART0_BASE: u64 = 0x1000_0000;
pub const UART_BUF_CAP: usize = 4096;

// CSR addresses (RISC-V Privileged Spec v1.12)
const CSR_SSTATUS: u16 = 0x100;
const CSR_STVEC: u16 = 0x105;
const CSR_SENVCFG: u16 = 0x10A;
const CSR_SSCRATCH: u16 = 0x140;
const CSR_SEPC: u16 = 0x141;
const CSR_SCAUSE: u16 = 0x142;
const CSR_STVAL: u16 = 0x143;
const CSR_SATP: u16 = 0x180;
const CSR_MSTATUS: u16 = 0x300;
const CSR_MISA: u16 = 0x301;
const CSR_MTVEC: u16 = 0x305;
const CSR_MENVCFG: u16 = 0x30A;
const CSR_MSCRATCH: u16 = 0x340;
const CSR_MEPC: u16 = 0x341;
const CSR_MCAUSE: u16 = 0x342;
const CSR_MTVAL: u16 = 0x343;
const CSR_PMPCFG0: u16 = 0x3A0;
const CSR_PMPADDR0: u16 = 0x3B0;
const CSR_PMPADDR7: u16 = 0x3B7;
const CSR_MCYCLE: u16 = 0xB00;
const CSR_MINSTRET: u16 = 0xB02;

/// The bits of `mstatus` that S-mode sees in `sstatus`.
const SSTATUS_MASK: u64 = 0x0000_0002_000D_E122;
/// The bits of `mstatus` that can be written.
const MSTATUS_FIELDS: u64 = 0x7E_19AA;
const MSTATUS_MPRV: u64 = 1 << 17;
const MSTATUS_SUM: u64 = 1 << 18;
const MSTATUS_MXR: u64 = 1 << 19;
const MSTATUS_TVM: u64 = 1 << 20;
const MSTATUS_TW: u64 = 1 << 21;
const MSTATUS_TSR: u64 = 1 << 22;
/// The bits of `menvcfg` and `senvcfg` that can be written.
const ENVCFG_MASK: u64 = 1;

/// Flat C-layout architectural snapshot readable zero-copy by JS from Wasm linear memory.
/// Offsets 0..408 are strictly backward-compatible with Stage-1/2 snapshots;
/// Stage-3 appends `pmpaddr4..7` at naturally 8-byte-aligned offsets 408..440.
/// Total size: 32*8 (256) + 15*8 (120) + 8*4 (32) + 4*8 (32) = 440 bytes.
#[repr(C)]
pub struct CpuSnapshot {
    pub regs: [u64; 32],        // offset 0..256
    pub pc: u64,                // offset 256
    pub mstatus: u64,           // offset 264
    pub misa: u64,              // offset 272
    pub mtvec: u64,             // offset 280
    pub mepc: u64,              // offset 288
    pub mcause: u64,            // offset 296
    pub mtval: u64,             // offset 304
    pub pmpcfg0: u64,           // offset 312
    pub pmpaddr0: u64,          // offset 320
    pub pmpaddr1: u64,          // offset 328
    pub pmpaddr2: u64,          // offset 336
    pub pmpaddr3: u64,          // offset 344
    pub satp: u64,              // offset 352
    pub mcycle: u64,            // offset 360
    pub minstret: u64,          // offset 368
    pub last_word: u32,         // offset 376
    pub priv_mode: u32,         // offset 380 (3=M, 1=S, 0=U)
    pub halted: u32,            // offset 384
    pub trapped: u32,           // offset 388
    pub uart_len: u32,          // offset 392
    pub rom_len: u32,           // offset 396
    pub pmp_checks: u32,        // offset 400
    pub mmu_walks: u32,         // offset 404
    pub pmpaddr4: u64,          // offset 408
    pub pmpaddr5: u64,          // offset 416
    pub pmpaddr6: u64,          // offset 424
    pub pmpaddr7: u64,          // offset 432
}

const _: () = assert!(core::mem::size_of::<CpuSnapshot>() == 440);

static mut SNAP: CpuSnapshot = CpuSnapshot {
    regs: [0; 32],
    pc: RESET_PC,
    mstatus: 0x0000_000A_0000_1800,
    misa: 0x8000_0000_0014_1100, // RV64IM + S + U
    mtvec: 0,
    mepc: 0,
    mcause: 0,
    mtval: 0,
    pmpcfg0: 0,
    pmpaddr0: 0,
    pmpaddr1: 0,
    pmpaddr2: 0,
    pmpaddr3: 0,
    satp: 0,
    mcycle: 0,
    minstret: 0,
    last_word: 0,
    priv_mode: 3,
    halted: 0,
    trapped: 0,
    uart_len: 0,
    rom_len: 0,
    pmp_checks: 0,
    mmu_walks: 0,
    pmpaddr4: 0,
    pmpaddr5: 0,
    pmpaddr6: 0,
    pmpaddr7: 0,
};

static mut DRAM: [u8; DRAM_SIZE] = [0; DRAM_SIZE];
static mut UART_TX: [u8; UART_BUF_CAP] = [0; UART_BUF_CAP];
static mut MSCRATCH: u64 = 0;
static mut MENVCFG: u64 = 0;
/// `stvec`, `sscratch`, `sepc`, `scause`, `stval` and `senvcfg`.
static mut SUPERVISOR: [u64; 6] = [0; 6];
static mut REG_CHANGED_MASK: u32 = 0;
static mut REG_NONZERO_MASK: u32 = 0;

/// Pre-decoded 8-entry PMP hardware bounds cache (rebuilt ONLY on `reset()` or `pmpcfg0`/`pmpaddr*` CSR writes).
/// Eliminates per-byte trailing_zeros/NAPOT bit decoding on every instruction fetch & load/store.
#[derive(Copy, Clone)]
struct PmpDecoded {
    lo: u64,
    hi: u64,
    cfg: u8,
    active: bool,
    full_range: bool,
}

const EMPTY_PMP: PmpDecoded = PmpDecoded {
    lo: 0,
    hi: 0,
    cfg: 0,
    active: false,
    full_range: false,
};

static mut PMP_CACHE: [PmpDecoded; 8] = [EMPTY_PMP; 8];
static mut PMP_ANY_ACTIVE: bool = false;

#[inline(never)]
unsafe fn rebuild_pmp_cache() {
    let mut prev_addr: u64 = 0;
    let mut any = false;
    for i in 0..8usize {
        let pmp = pmp_addr_at(i);
        let cfg = ((SNAP.pmpcfg0 >> (i * 8)) & 0xFF) as u8;
        let a_mode = (cfg >> 3) & 0x3;
        let dec = match a_mode {
            1 => {
                // TOR: [prev_addr << 2, pmp << 2)
                let lo = prev_addr << 2;
                let hi = pmp << 2;
                PmpDecoded { lo, hi, cfg, active: lo < hi, full_range: false }
            }
            2 => {
                // NA4: 4-byte naturally aligned region
                let lo = pmp << 2;
                let hi = lo.saturating_add(4);
                PmpDecoded { lo, hi, cfg, active: lo < hi, full_range: false }
            }
            3 => {
                // NAPOT: naturally aligned power-of-two region
                let ones = (!pmp).trailing_zeros() as u64;
                if ones >= 53 {
                    PmpDecoded { lo: 0, hi: u64::MAX, cfg, active: true, full_range: true }
                } else {
                    let size = 1u64 << (ones + 3);
                    let lo = (pmp & !((1u64 << ones) - 1)) << 2;
                    let hi = lo.saturating_add(size);
                    PmpDecoded { lo, hi, cfg, active: lo < hi, full_range: false }
                }
            }
            _ => EMPTY_PMP,
        };
        if dec.active {
            any = true;
        }
        PMP_CACHE[i] = dec;
        prev_addr = pmp;
    }
    PMP_ANY_ACTIVE = any;
}

#[inline(always)]
fn sext(val: u32, bits: u32) -> u64 {
    let shift = 64 - bits;
    (((val as u64) << shift) as i64 >> shift) as u64
}

/// `mstatus` after a write of `v`. `MPP = 2` is not a mode and becomes U-mode.
fn legal_mstatus(old: u64, v: u64) -> u64 {
    let m = (old & !MSTATUS_FIELDS) | (v & MSTATUS_FIELDS);
    if (m >> 11) & 3 == 2 { m & !0x1800 } else { m }
}

/// `mtvec` or `stvec` after a write of `v`. The modes 2 and 3 are reserved and leave the mode as it is.
fn legal_tvec(old: u64, v: u64) -> u64 {
    if v & 2 != 0 { (v & !3) | (old & 3) } else { v }
}

/// One byte of `pmpcfg0` after a write: the bits 5 and 6 are 0, and W without R clears R, W and X.
fn legal_pmpcfg(b: u8) -> u8 {
    if b & 3 == 2 { b & 0x98 } else { b & 0x9F }
}

/// Whether the machine is in a mode below M that `bit` of `mstatus` or U-mode keeps from an instruction.
unsafe fn refused_below_m(bit: u64) -> bool {
    SNAP.priv_mode == 0 || (SNAP.priv_mode == 1 && SNAP.mstatus & bit != 0)
}

/// The CSRs of the machine. Those that `read_csr` doesn't list are constant 0. There are no user-level CSRs.
fn csr_exists(csr: u16) -> bool {
    matches!(csr,
        0x300..=0x306 | 0x30A | 0x320 | 0x323..=0x33F | 0x340..=0x344 | 0x3A0 | 0x3A2 | 0x3B0..=0x3BF
        | 0x100 | 0x104..=0x106 | 0x10A | 0x140..=0x144 | 0x180
        | 0xB00 | 0xB02..=0xB1F | 0xF11..=0xF15)
}

/// The value of a CSR as an instruction reads it.
unsafe fn read_csr(csr: u16) -> u64 {
    match csr {
        CSR_SSTATUS => SNAP.mstatus & SSTATUS_MASK,
        CSR_STVEC => SUPERVISOR[0],
        CSR_SSCRATCH => SUPERVISOR[1],
        CSR_SEPC => SUPERVISOR[2],
        CSR_SCAUSE => SUPERVISOR[3],
        CSR_STVAL => SUPERVISOR[4],
        CSR_SENVCFG => SUPERVISOR[5],
        CSR_MSTATUS => SNAP.mstatus,
        CSR_MISA => SNAP.misa,
        CSR_MTVEC => SNAP.mtvec,
        CSR_MENVCFG => MENVCFG,
        CSR_MSCRATCH => MSCRATCH,
        CSR_MEPC => SNAP.mepc,
        CSR_MCAUSE => SNAP.mcause,
        CSR_MTVAL => SNAP.mtval,
        CSR_PMPCFG0 => SNAP.pmpcfg0,
        CSR_PMPADDR0..=CSR_PMPADDR7 => pmp_addr_at((csr - CSR_PMPADDR0) as usize),
        CSR_SATP => SNAP.satp,
        CSR_MCYCLE => SNAP.mcycle,
        CSR_MINSTRET => SNAP.minstret,
        _ => 0,
    }
}

/// The control registers as they are now, in the order of `core_csrs` of core64.wasm. The last one is the privilege mode.
/// Every call writes them anew.
#[no_mangle]
pub unsafe extern "C" fn csrs_ptr() -> *const u64 {
    const ORDER: [u16; 25] = [
        CSR_MSTATUS, CSR_MTVEC, CSR_MEPC, CSR_MCAUSE, CSR_MTVAL, CSR_MSCRATCH, CSR_MCYCLE, CSR_MINSTRET, CSR_MENVCFG, CSR_SATP,
        CSR_PMPCFG0, CSR_PMPADDR0, 0x3B1, 0x3B2, 0x3B3, 0x3B4, 0x3B5, 0x3B6, CSR_PMPADDR7, CSR_STVEC, CSR_SSCRATCH, CSR_SEPC,
        CSR_SCAUSE, CSR_STVAL, CSR_SENVCFG,
    ];
    static mut VALUES: [u64; 26] = [0; 26];
    for (i, &number) in ORDER.iter().enumerate() {
        VALUES[i] = read_csr(number);
    }
    VALUES[25] = SNAP.priv_mode as u64;
    (&raw const VALUES).cast()
}

/// Returns true if `pmpaddr[idx]` is hardware-locked (RISC-V Priv Spec v1.12 §3.7.1):
/// either entry `idx` has L=1, or entry `idx+1` has L=1 with A=TOR.
#[inline(always)]
unsafe fn pmp_addr_locked(idx: u32) -> bool {
    let cfg = ((SNAP.pmpcfg0 >> (idx * 8)) & 0xFF) as u8;
    if (cfg & 0x80) != 0 {
        return true;
    }
    if idx < 7 {
        let next_cfg = ((SNAP.pmpcfg0 >> ((idx + 1) * 8)) & 0xFF) as u8;
        if (next_cfg & 0x80) != 0 && ((next_cfg >> 3) & 0x3) == 1 {
            return true;
        }
    }
    false
}

unsafe fn write_csr(csr: u16, val: u64) {
    match csr {
        CSR_SSTATUS => SNAP.mstatus = legal_mstatus(SNAP.mstatus, (SNAP.mstatus & !SSTATUS_MASK) | (val & SSTATUS_MASK)),
        CSR_STVEC => SUPERVISOR[0] = legal_tvec(SUPERVISOR[0], val),
        CSR_SSCRATCH => SUPERVISOR[1] = val,
        CSR_SEPC => SUPERVISOR[2] = val & !3,
        CSR_SCAUSE => SUPERVISOR[3] = val,
        CSR_STVAL => SUPERVISOR[4] = val,
        CSR_SENVCFG => SUPERVISOR[5] = val & ENVCFG_MASK,
        CSR_MSTATUS => SNAP.mstatus = legal_mstatus(SNAP.mstatus, val),
        CSR_MTVEC => SNAP.mtvec = legal_tvec(SNAP.mtvec, val),
        CSR_MENVCFG => MENVCFG = val & ENVCFG_MASK,
        CSR_MSCRATCH => MSCRATCH = val,
        CSR_MEPC => SNAP.mepc = val & !3,
        CSR_MCAUSE => SNAP.mcause = val,
        CSR_MTVAL => SNAP.mtval = val,
        CSR_PMPCFG0 => {
            // A byte whose lock bit (bit 7) is set stays as it is until the reset.
            let mut next = 0u64;
            for i in 0..8u32 {
                let old_byte = (SNAP.pmpcfg0 >> (i * 8)) as u8;
                let byte = if old_byte & 0x80 != 0 { old_byte } else { legal_pmpcfg((val >> (i * 8)) as u8) };
                next |= (byte as u64) << (i * 8);
            }
            SNAP.pmpcfg0 = next;
            rebuild_pmp_cache();
        }
        CSR_PMPADDR0..=CSR_PMPADDR7 => {
            let idx = (csr - CSR_PMPADDR0) as u32;
            if !pmp_addr_locked(idx) {
                let addr = val & 0x003F_FFFF_FFFF_FFFF;
                match idx {
                    0 => SNAP.pmpaddr0 = addr,
                    1 => SNAP.pmpaddr1 = addr,
                    2 => SNAP.pmpaddr2 = addr,
                    3 => SNAP.pmpaddr3 = addr,
                    4 => SNAP.pmpaddr4 = addr,
                    5 => SNAP.pmpaddr5 = addr,
                    6 => SNAP.pmpaddr6 = addr,
                    _ => SNAP.pmpaddr7 = addr,
                }
                rebuild_pmp_cache();
            }
        }
        // A mode other than Bare (0) and Sv39 (8) makes the write have no effect.
        CSR_SATP => {
            if matches!(val >> 60, 0 | 8) {
                SNAP.satp = val;
            }
        }
        // The next instruction reads `val` from `minstret`, since the write replaces the count of the writing
        // instruction, and `val + 1` from `mcycle`.
        CSR_MCYCLE => SNAP.mcycle = val,
        CSR_MINSTRET => SNAP.minstret = val.wrapping_sub(1),
        _ => {}
    }
}

#[inline(always)]
unsafe fn pmp_addr_at(idx: usize) -> u64 {
    match idx {
        0 => SNAP.pmpaddr0,
        1 => SNAP.pmpaddr1,
        2 => SNAP.pmpaddr2,
        3 => SNAP.pmpaddr3,
        4 => SNAP.pmpaddr4,
        5 => SNAP.pmpaddr5,
        6 => SNAP.pmpaddr6,
        _ => SNAP.pmpaddr7,
    }
}

/// Checks cached 8-entry PMP bounds for physical byte `paddr` under explicit `priv_mode`.
#[inline(always)]
unsafe fn pmp_allow_byte(priv_mode: u32, paddr: u64, access_mask: u8) -> bool {
    for i in 0..8usize {
        let e = PMP_CACHE[i];
        if !e.active {
            continue;
        }
        if e.full_range || (paddr >= e.lo && paddr < e.hi) {
            if priv_mode == 3 && (e.cfg & 0x80) == 0 {
                return true;
            }
            return (e.cfg & access_mask) == access_mask;
        }
    }
    priv_mode == 3
}

/// Checks PMP coverage for every byte of physical access `[paddr, paddr + width)` using cached PMP ranges.
/// Fast path resolves whole-span matches in O(entries) with zero per-byte looping; straddling accesses fall back to byte checks.
#[inline(always)]
unsafe fn pmp_allow(priv_mode: u32, paddr: u64, access_mask: u8, width: u64) -> bool {
    SNAP.pmp_checks = SNAP.pmp_checks.wrapping_add(1);
    let Some(end) = paddr.checked_add(width) else {
        return false;
    };
    if !PMP_ANY_ACTIVE {
        return priv_mode == 3;
    }
    let mut straddles = false;
    for i in 0..8usize {
        let e = PMP_CACHE[i];
        if !e.active {
            continue;
        }
        if e.full_range || (paddr >= e.lo && end <= e.hi) {
            if priv_mode == 3 && (e.cfg & 0x80) == 0 {
                return true;
            }
            return (e.cfg & access_mask) == access_mask;
        }
        if paddr < e.hi && end > e.lo {
            straddles = true;
            break;
        }
    }
    if !straddles {
        return priv_mode == 3;
    }
    let mut off = 0u64;
    while off < width {
        if !pmp_allow_byte(priv_mode, paddr + off, access_mask) {
            return false;
        }
        off += 1;
    }
    // An aligned doubleword is one access. It fails if different entries decide its two halves.
    width != 8 || paddr & 7 != 0 || pmp_first_match(paddr) == pmp_first_match(paddr + 4)
}

/// The first PMP entry that matches the byte `paddr`, 8 if there is none.
unsafe fn pmp_first_match(paddr: u64) -> usize {
    let mut i = 0;
    while i < 8 && !(PMP_CACHE[i].active && (PMP_CACHE[i].full_range || (paddr >= PMP_CACHE[i].lo && paddr < PMP_CACHE[i].hi))) {
        i += 1;
    }
    i
}

#[derive(Copy, Clone)]
enum TransRes {
    Ok(u64),
    PageFault,
    AccessFault,
    /// The access crosses a page while Sv39 is on.
    Misaligned,
}

/// The privilege that loads and stores are translated and checked with: that in `MPP` in M-mode with `MPRV = 1`.
unsafe fn data_priv() -> u32 {
    if SNAP.priv_mode == 3 && SNAP.mstatus & MSTATUS_MPRV != 0 { ((SNAP.mstatus >> 11) & 3) as u32 } else { SNAP.priv_mode }
}

/// `mtval` after an access fault of a load or store: the address of the first byte that PMP refuses. It is `vaddr` for an
/// aligned access, if the first byte cannot be translated, and if the access is not inside DRAM.
unsafe fn access_fault_addr(priv_mode: u32, vaddr: u64, access_mask: u8, width: u64) -> u64 {
    if vaddr & (width - 1) == 0 {
        return vaddr;
    }
    let walks = SNAP.mmu_walks;
    let first = translate(priv_mode, vaddr, access_mask, 1);
    SNAP.mmu_walks = walks;
    if let TransRes::Ok(pa) = first {
        if pa >= RESET_PC && pa <= RESET_PC + (DRAM_SIZE as u64 - width) {
            let mut i = 0;
            while i < width {
                if !pmp_allow_byte(priv_mode, pa + i, access_mask) {
                    return vaddr.wrapping_add(i);
                }
                i += 1;
            }
        }
    }
    vaddr
}

/// Full RISC-V Priv Spec v1.12 §4.4 Sv39 3-level virtual-to-physical translation with
/// distinct Page Fault (`12/13/15`) vs PMP Access Fault (`1/5/7`) discrimination, as in
/// `PhysProofISA.Stage3Isa.translateStage3`.
#[inline(always)]
unsafe fn translate(priv_mode: u32, vaddr: u64, access_mask: u8, width: u64) -> TransRes {
    let mode = SNAP.satp >> 60;
    if priv_mode == 3 || mode == 0 {
        return if pmp_allow(priv_mode, vaddr, access_mask, width) {
            TransRes::Ok(vaddr)
        } else {
            TransRes::AccessFault
        };
    }
    if mode != 8 {
        return TransRes::AccessFault;
    }
    // Sv39 3-level page table walk over DRAM window
    SNAP.mmu_walks = SNAP.mmu_walks.wrapping_add(1);
    // Canonical 39-bit virtual address check: bits [63:39] must all equal bit 38
    let sign_bit = (vaddr >> 38) & 1;
    let top_bits = vaddr >> 39;
    let canonical = if sign_bit == 1 {
        top_bits == 0x01FF_FFFF
    } else {
        top_bits == 0
    };
    if !canonical {
        return TransRes::PageFault;
    }

    let mstatus_sum = SNAP.mstatus & MSTATUS_SUM != 0;
    let mstatus_mxr = SNAP.mstatus & MSTATUS_MXR != 0;
    let mut a = (SNAP.satp & 0x0FFF_FFFF_FFFF) << 12;
    for level in (0..=2u32).rev() {
        let vpn = (vaddr >> (12 + 9 * level)) & 0x1FF;
        let pte_addr = a.wrapping_add(vpn << 3);
        // Implicit PTW PTE reads check PMP with PRIV_S (1) per RISC-V Priv Spec §3.7.1
        if !pmp_allow(1, pte_addr, 0x01, 8) {
            return TransRes::AccessFault;
        }
        let Some(pte) = load_u64_phys(pte_addr) else {
            return TransRes::AccessFault;
        };
        let v = (pte & 0x01) != 0;
        let r = (pte & 0x02) != 0;
        let w = (pte & 0x04) != 0;
        let x = (pte & 0x08) != 0;
        // Reserved: W without R, the bits 54 to 63, and D, A or U in an entry that points to the next level.
        if !v || (!r && w) || pte >> 54 != 0 || (!r && !x && pte & 0xD0 != 0) {
            return TransRes::PageFault;
        }
        let ppn = (pte >> 10) & 0x0FFF_FFFF_FFFF;
        if r || x {
            // Leaf PTE: check superpage alignment
            if level == 2 && (ppn & 0x3_FFFF) != 0 {
                return TransRes::PageFault;
            }
            if level == 1 && (ppn & 0x1FF) != 0 {
                return TransRes::PageFault;
            }
            // Leaf permission check: U/S + SMEP + SMAP(SUM) + R/W/X + A/D
            let u = (pte & 0x10) != 0;
            let a_bit = (pte & 0x40) != 0;
            let d_bit = (pte & 0x80) != 0;
            let perm_ok = match access_mask {
                0x01 => r || (mstatus_mxr && x),
                0x02 => r && w,
                0x04 => x,
                _ => false,
            };
            let priv_ok = match priv_mode {
                0 => u,
                1 => {
                    if access_mask == 0x04 {
                        !u // Hardware SMEP
                    } else {
                        mstatus_sum || !u // Hardware SMAP / mstatus.SUM
                    }
                }
                _ => false,
            };
            let ad_ok = a_bit && (access_mask != 0x02 || d_bit);
            if !perm_ok || !priv_ok || !ad_ok {
                return TransRes::PageFault;
            }
            let ppn64 = ppn << 12;
            let mask = (1u64 << (12 + 9 * level)) - 1;
            let pa = (ppn64 & !mask) | (vaddr & mask);
            // Final physical-address PMP defense-in-depth
            if (vaddr & 0xFFF) + width > 4096 {
                return if pmp_allow_byte(priv_mode, pa, access_mask) { TransRes::Misaligned } else { TransRes::AccessFault };
            }
            return if pmp_allow(priv_mode, pa, access_mask, width) {
                TransRes::Ok(pa)
            } else {
                TransRes::AccessFault
            };
        }
        // Non-leaf PTE at level 0 is a Page Fault
        if level == 0 {
            return TransRes::PageFault;
        }
        a = ppn << 12;
    }
    TransRes::PageFault
}

unsafe fn load_u8_phys(paddr: u64) -> Option<u8> {
    if paddr >= UART0_BASE && paddr < UART0_BASE + 8 {
        let off = (paddr - UART0_BASE) as u8;
        return Some(if off == 5 { 0x60 } else { 0 }); // LSR: THRE | TEMT
    }
    if paddr >= RESET_PC && paddr < RESET_PC + DRAM_SIZE as u64 {
        return Some(DRAM[(paddr - RESET_PC) as usize]);
    }
    None
}

unsafe fn load_u16_phys(paddr: u64) -> Option<u16> {
    if paddr >= RESET_PC && paddr <= RESET_PC + (DRAM_SIZE as u64 - 2) {
        let off = (paddr - RESET_PC) as usize;
        return Some(u16::from_le_bytes([DRAM[off], DRAM[off + 1]]));
    }
    None
}

unsafe fn load_u32_phys(paddr: u64) -> Option<u32> {
    if paddr >= RESET_PC && paddr <= RESET_PC + (DRAM_SIZE as u64 - 4) {
        let off = (paddr - RESET_PC) as usize;
        return Some(u32::from_le_bytes([DRAM[off], DRAM[off + 1], DRAM[off + 2], DRAM[off + 3]]));
    }
    None
}

unsafe fn load_u64_phys(paddr: u64) -> Option<u64> {
    if paddr >= RESET_PC && paddr <= RESET_PC + (DRAM_SIZE as u64 - 8) {
        let off = (paddr - RESET_PC) as usize;
        let mut b = [0u8; 8];
        b.copy_from_slice(&DRAM[off..off + 8]);
        return Some(u64::from_le_bytes(b));
    }
    None
}

unsafe fn store_u8_phys(paddr: u64, val: u8) -> bool {
    if paddr == UART0_BASE {
        let idx = SNAP.uart_len as usize;
        if idx < UART_BUF_CAP {
            UART_TX[idx] = val;
            SNAP.uart_len = (idx + 1) as u32;
        }
        return true;
    }
    if paddr > UART0_BASE && paddr < UART0_BASE + 8 {
        return true; // Ignore UART LCR/IER/FCR config writes cleanly
    }
    if paddr >= RESET_PC && paddr < RESET_PC + DRAM_SIZE as u64 {
        DRAM[(paddr - RESET_PC) as usize] = val;
        return true;
    }
    false
}

unsafe fn store_u16_phys(paddr: u64, val: u16) -> bool {
    if paddr >= RESET_PC && paddr <= RESET_PC + (DRAM_SIZE as u64 - 2) {
        let off = (paddr - RESET_PC) as usize;
        DRAM[off..off + 2].copy_from_slice(&val.to_le_bytes());
        return true;
    }
    false
}

unsafe fn store_u32_phys(paddr: u64, val: u32) -> bool {
    if paddr >= RESET_PC && paddr <= RESET_PC + (DRAM_SIZE as u64 - 4) {
        let off = (paddr - RESET_PC) as usize;
        DRAM[off..off + 4].copy_from_slice(&val.to_le_bytes());
        return true;
    }
    false
}

unsafe fn store_u64_phys(paddr: u64, val: u64) -> bool {
    if paddr >= RESET_PC && paddr <= RESET_PC + (DRAM_SIZE as u64 - 8) {
        let off = (paddr - RESET_PC) as usize;
        DRAM[off..off + 8].copy_from_slice(&val.to_le_bytes());
        return true;
    }
    false
}

#[inline(always)]
unsafe fn set_reg(rd: usize, v: u64) {
    if rd != 0 {
        SNAP.regs[rd] = v;
    }
    SNAP.regs[0] = 0;
}

unsafe fn trap(cause: u64, tval: u64) {
    SNAP.mepc = SNAP.pc;
    SNAP.mcause = cause;
    SNAP.mtval = tval;
    // An instruction that traps does not count.
    SNAP.minstret = SNAP.minstret.wrapping_sub(1);
    if SNAP.mtvec != 0 {
        // MPP = the old mode, MPIE = MIE, MIE = 0
        SNAP.mstatus = (SNAP.mstatus & !0x1888) | ((SNAP.priv_mode as u64) << 11) | ((SNAP.mstatus & 8) << 4);
        SNAP.priv_mode = 3;
        SNAP.pc = SNAP.mtvec & !3;
    } else {
        SNAP.trapped = 1;
    }
}

#[no_mangle]
pub unsafe extern "C" fn reset() {
    SNAP.regs = [0; 32];
    SNAP.pc = RESET_PC;
    SNAP.mstatus = 0x0000_000A_0000_1800;
    SNAP.misa = 0x8000_0000_0014_1100;
    SNAP.mtvec = 0;
    MSCRATCH = 0;
    MENVCFG = 0;
    SUPERVISOR = [0; 6];
    SNAP.mepc = 0;
    SNAP.mcause = 0;
    SNAP.mtval = 0;
    SNAP.pmpcfg0 = 0;
    SNAP.pmpaddr0 = 0;
    SNAP.pmpaddr1 = 0;
    SNAP.pmpaddr2 = 0;
    SNAP.pmpaddr3 = 0;
    SNAP.pmpaddr4 = 0;
    SNAP.pmpaddr5 = 0;
    SNAP.pmpaddr6 = 0;
    SNAP.pmpaddr7 = 0;
    SNAP.satp = 0;
    SNAP.mcycle = 0;
    SNAP.minstret = 0;
    SNAP.last_word = 0;
    SNAP.priv_mode = 3;
    SNAP.halted = 0;
    SNAP.trapped = 0;
    SNAP.uart_len = 0;
    SNAP.pmp_checks = 0;
    SNAP.mmu_walks = 0;
    PMP_CACHE = [EMPTY_PMP; 8];
    PMP_ANY_ACTIVE = false;
    REG_CHANGED_MASK = 0;
    REG_NONZERO_MASK = 0;
}

/// 32-bit bitmask of GPRs (x1..x31) modified during the most recent `step()` call.
#[no_mangle]
pub unsafe extern "C" fn reg_changed_mask() -> u32 {
    REG_CHANGED_MASK
}

/// 32-bit bitmask of GPRs (x1..x31) currently non-zero.
#[no_mangle]
pub unsafe extern "C" fn reg_nonzero_mask() -> u32 {
    REG_NONZERO_MASK
}

#[no_mangle]
pub unsafe extern "C" fn dram_ptr() -> *mut u8 {
    (&raw mut DRAM).cast::<u8>()
}

#[no_mangle]
pub unsafe extern "C" fn uart_ptr() -> *const u8 {
    (&raw const UART_TX).cast::<u8>()
}

#[no_mangle]
pub unsafe extern "C" fn snapshot_ptr() -> *const CpuSnapshot {
    &raw const SNAP
}

#[no_mangle]
pub unsafe extern "C" fn clear_dram() {
    core::ptr::write_bytes((&raw mut DRAM).cast::<u8>(), 0, DRAM_SIZE);
    SNAP.rom_len = 0;
}

#[no_mangle]
pub unsafe extern "C" fn set_rom_len(len: u32) {
    let clamped = (len as usize).min(DRAM_SIZE);
    let rem = DRAM_SIZE - clamped;
    if rem > 0 {
        core::ptr::write_bytes((&raw mut DRAM).cast::<u8>().add(clamped), 0, rem);
    }
    SNAP.rom_len = clamped as u32;
}

#[no_mangle]
pub unsafe extern "C" fn step(max_cycles: u32) -> u32 {
    let prev_regs = SNAP.regs;
    let mut ran: u32 = 0;
    while ran < max_cycles && SNAP.halted == 0 && SNAP.trapped == 0 {
        SNAP.last_word = 0;
        SNAP.mcycle = SNAP.mcycle.wrapping_add(1);
        SNAP.minstret = SNAP.minstret.wrapping_add(1);
        ran += 1;
        if (SNAP.pc & 3) != 0 {
            trap(0, SNAP.pc);
            continue;
        }
        let paddr = match translate(SNAP.priv_mode, SNAP.pc, 0x04, 4) {
            TransRes::Ok(pa) => pa,
            TransRes::PageFault => {
                trap(12, SNAP.pc);
                continue;
            }
            TransRes::AccessFault | TransRes::Misaligned => {
                trap(1, SNAP.pc);
                continue;
            }
        };
        let Some(word) = load_u32_phys(paddr) else {
            trap(1, SNAP.pc);
            continue;
        };
        SNAP.last_word = word;

        let opcode = word & 0x7F;
        let rd = ((word >> 7) & 0x1F) as usize;
        let funct3 = (word >> 12) & 0x7;
        let rs1 = ((word >> 15) & 0x1F) as usize;
        let rs2 = ((word >> 20) & 0x1F) as usize;
        let funct7 = (word >> 25) & 0x7F;
        let mut next_pc = SNAP.pc.wrapping_add(4);

        match opcode {
            // LUI
            0b0110111 => {
                set_reg(rd, sext(word & 0xFFFF_F000, 32));
            }
            // AUIPC
            0b0010111 => {
                set_reg(rd, SNAP.pc.wrapping_add(sext(word & 0xFFFF_F000, 32)));
            }
            // JAL
            0b1101111 => {
                let imm = ((word >> 31) << 20)
                    | (((word >> 12) & 0xFF) << 12)
                    | (((word >> 20) & 1) << 11)
                    | (((word >> 21) & 0x3FF) << 1);
                let target = SNAP.pc.wrapping_add(sext(imm, 21));
                if target & 3 != 0 {
                    trap(0, target);
                    continue;
                }
                set_reg(rd, next_pc);
                next_pc = target;
            }
            // JALR
            0b1100111 => {
                if funct3 != 0 {
                    trap(2, word as u64);
                    continue;
                }
                let imm = sext(word >> 20, 12);
                let target = SNAP.regs[rs1].wrapping_add(imm) & !1;
                if target & 3 != 0 {
                    trap(0, target);
                    continue;
                }
                set_reg(rd, next_pc);
                next_pc = target;
            }
            // BRANCH
            0b1100011 => {
                let imm = ((word >> 31) << 12)
                    | (((word >> 7) & 1) << 11)
                    | (((word >> 25) & 0x3F) << 5)
                    | (((word >> 8) & 0xF) << 1);
                let a = SNAP.regs[rs1];
                let b = SNAP.regs[rs2];
                let take = match funct3 {
                    0 => a == b,
                    1 => a != b,
                    4 => (a as i64) < (b as i64),
                    5 => (a as i64) >= (b as i64),
                    6 => a < b,
                    7 => a >= b,
                    _ => {
                        trap(2, word as u64);
                        continue;
                    }
                };
                if take {
                    let target = SNAP.pc.wrapping_add(sext(imm, 13));
                    if target & 3 != 0 {
                        trap(0, target);
                        continue;
                    }
                    next_pc = target;
                }
            }
            // LOAD
            0b0000011 => {
                let addr = SNAP.regs[rs1].wrapping_add(sext(word >> 20, 12));
                let width: u64 = match funct3 {
                    0 | 4 => 1,
                    1 | 5 => 2,
                    2 | 6 => 4,
                    3 => 8,
                    _ => {
                        trap(2, word as u64);
                        continue;
                    }
                };
                let as_priv = data_priv();
                let pa = match translate(as_priv, addr, 0x01, width) {
                    TransRes::Ok(pa) => pa,
                    TransRes::PageFault => {
                        trap(13, addr);
                        continue;
                    }
                    TransRes::AccessFault => {
                        trap(5, access_fault_addr(as_priv, addr, 0x01, width));
                        continue;
                    }
                    TransRes::Misaligned => {
                        trap(4, addr);
                        continue;
                    }
                };
                let val = match funct3 {
                    0 => load_u8_phys(pa).map(|x| (x as i8) as i64 as u64),
                    1 => load_u16_phys(pa).map(|x| (x as i16) as i64 as u64),
                    2 => load_u32_phys(pa).map(|x| (x as i32) as i64 as u64),
                    3 => load_u64_phys(pa),
                    4 => load_u8_phys(pa).map(|x| x as u64),
                    5 => load_u16_phys(pa).map(|x| x as u64),
                    6 => load_u32_phys(pa).map(|x| x as u64),
                    _ => None,
                };
                if let Some(v) = val {
                    set_reg(rd, v);
                } else {
                    trap(5, addr);
                    continue;
                }
            }
            // STORE
            0b0100011 => {
                let imm = ((word >> 25) << 5) | ((word >> 7) & 0x1F);
                let addr = SNAP.regs[rs1].wrapping_add(sext(imm, 12));
                let width: u64 = match funct3 {
                    0 => 1,
                    1 => 2,
                    2 => 4,
                    3 => 8,
                    _ => {
                        trap(2, word as u64);
                        continue;
                    }
                };
                let as_priv = data_priv();
                let pa = match translate(as_priv, addr, 0x02, width) {
                    TransRes::Ok(pa) => pa,
                    TransRes::PageFault => {
                        trap(15, addr);
                        continue;
                    }
                    TransRes::AccessFault => {
                        trap(7, access_fault_addr(as_priv, addr, 0x02, width));
                        continue;
                    }
                    TransRes::Misaligned => {
                        trap(6, addr);
                        continue;
                    }
                };
                let ok = match funct3 {
                    0 => store_u8_phys(pa, (SNAP.regs[rs2] & 0xFF) as u8),
                    1 => store_u16_phys(pa, (SNAP.regs[rs2] & 0xFFFF) as u16),
                    2 => store_u32_phys(pa, (SNAP.regs[rs2] & 0xFFFF_FFFF) as u32),
                    3 => store_u64_phys(pa, SNAP.regs[rs2]),
                    _ => false,
                };
                if !ok {
                    trap(7, addr);
                    continue;
                }
            }
            // MISC-MEM (FENCE / FENCE.I)
            0b0001111 => {
                if funct3 > 1 {
                    trap(2, word as u64);
                    continue;
                }
            }
            // OP-IMM (64-bit)
            0b0010011 => {
                let imm = sext(word >> 20, 12);
                let shamt = ((word >> 20) & 0x3F) as u32;
                // The six bits above the distance select the shift: 0, or 0x10 for `srai`.
                let kind = word >> 26;
                if (funct3 == 1 && kind != 0) || (funct3 == 5 && kind != 0 && kind != 0x10) {
                    trap(2, word as u64);
                    continue;
                }
                let a = SNAP.regs[rs1];
                let res = match funct3 {
                    0 => a.wrapping_add(imm),
                    1 => a << shamt,
                    2 => u64::from((a as i64) < (imm as i64)),
                    3 => u64::from(a < imm),
                    4 => a ^ imm,
                    5 => {
                        if (word >> 30) & 1 == 1 {
                            ((a as i64) >> shamt) as u64
                        } else {
                            a >> shamt
                        }
                    }
                    6 => a | imm,
                    7 => a & imm,
                    _ => 0,
                };
                set_reg(rd, res);
            }
            // OP-IMM-32 (RV64I 32-bit sign-extended)
            0b0011011 => {
                let imm = sext(word >> 20, 12) as u32;
                let shamt = ((word >> 20) & 0x1F) as u32;
                if (funct3 == 1 && funct7 != 0) || (funct3 == 5 && funct7 != 0 && funct7 != 0b0100000) {
                    trap(2, word as u64);
                    continue;
                }
                let a = SNAP.regs[rs1] as u32;
                let res32 = match funct3 {
                    0 => a.wrapping_add(imm),
                    1 => a << shamt,
                    5 => {
                        if (word >> 30) & 1 == 1 {
                            ((a as i32) >> shamt) as u32
                        } else {
                            a >> shamt
                        }
                    }
                    _ => {
                        trap(2, word as u64);
                        continue;
                    }
                };
                set_reg(rd, (res32 as i32) as i64 as u64);
            }
            // OP (64-bit RV64I + RV64M)
            0b0110011 => {
                let a = SNAP.regs[rs1];
                let b = SNAP.regs[rs2];
                let res = if funct7 == 1 {
                    match funct3 {
                        0 => a.wrapping_mul(b),
                        1 => (((a as i64 as i128) * (b as i64 as i128)) >> 64) as u64,
                        2 => (((a as i64 as i128) * (b as u64 as i128)) >> 64) as u64,
                        3 => (((a as u128) * (b as u128)) >> 64) as u64,
                        4 => if b == 0 { u64::MAX } else { ((a as i64).wrapping_div(b as i64)) as u64 },
                        5 => if b == 0 { u64::MAX } else { a / b },
                        6 => if b == 0 { a } else { ((a as i64).wrapping_rem(b as i64)) as u64 },
                        7 => if b == 0 { a } else { a % b },
                        _ => {
                            trap(2, word as u64);
                            continue;
                        }
                    }
                } else if funct7 == 0 || funct7 == 0b0100000 {
                    match (funct3, funct7) {
                        (0, 0) => a.wrapping_add(b),
                        (0, 0b0100000) => a.wrapping_sub(b),
                        (1, 0) => a << (b & 0x3F),
                        (2, 0) => u64::from((a as i64) < (b as i64)),
                        (3, 0) => u64::from(a < b),
                        (4, 0) => a ^ b,
                        (5, 0) => a >> (b & 0x3F),
                        (5, 0b0100000) => ((a as i64) >> (b & 0x3F)) as u64,
                        (6, 0) => a | b,
                        (7, 0) => a & b,
                        _ => {
                            trap(2, word as u64);
                            continue;
                        }
                    }
                } else {
                    trap(2, word as u64);
                    continue;
                };
                set_reg(rd, res);
            }
            // OP-32 (RV64I + RV64M 32-bit sign-extended)
            0b0111011 => {
                let a = SNAP.regs[rs1] as u32;
                let b = SNAP.regs[rs2] as u32;
                let res32 = if funct7 == 1 {
                    match funct3 {
                        0 => a.wrapping_mul(b),
                        4 => if b == 0 { u32::MAX } else { ((a as i32).wrapping_div(b as i32)) as u32 },
                        5 => if b == 0 { u32::MAX } else { a / b },
                        6 => if b == 0 { a } else { ((a as i32).wrapping_rem(b as i32)) as u32 },
                        7 => if b == 0 { a } else { a % b },
                        _ => {
                            trap(2, word as u64);
                            continue;
                        }
                    }
                } else if funct7 == 0 || funct7 == 0b0100000 {
                    match (funct3, funct7) {
                        (0, 0) => a.wrapping_add(b),
                        (0, 0b0100000) => a.wrapping_sub(b),
                        (1, 0) => a << (b & 0x1F),
                        (5, 0) => a >> (b & 0x1F),
                        (5, 0b0100000) => ((a as i32) >> (b & 0x1F)) as u32,
                        _ => {
                            trap(2, word as u64);
                            continue;
                        }
                    }
                } else {
                    trap(2, word as u64);
                    continue;
                };
                set_reg(rd, (res32 as i32) as i64 as u64);
            }
            // SYSTEM + Zicsr
            0b1110011 => {
                let csr = ((word >> 20) & 0xFFF) as u16;
                match funct3 {
                    0 => {
                        if word == 0x1050_0073 {
                            if refused_below_m(MSTATUS_TW) {
                                trap(2, word as u64);
                                continue;
                            }
                            SNAP.halted = 1;
                        } else if word == 0x3020_0073 {
                            // MRET: M-mode only
                            if SNAP.priv_mode < 3 {
                                trap(2, word as u64);
                                continue;
                            }
                            next_pc = SNAP.mepc;
                            let m = SNAP.mstatus;
                            SNAP.priv_mode = ((m >> 11) & 3) as u32;
                            // MIE = MPIE, MPIE = 1, MPP = 0, and MPRV = 0 on the way to a lower mode
                            SNAP.mstatus = (m & !0x1888) | 0x80 | ((m & 0x80) >> 4);
                            if SNAP.priv_mode != 3 {
                                SNAP.mstatus &= !MSTATUS_MPRV;
                            }
                        } else if word == 0x1020_0073 {
                            if refused_below_m(MSTATUS_TSR) {
                                trap(2, word as u64);
                                continue;
                            }
                            next_pc = SUPERVISOR[2];
                            let m = SNAP.mstatus;
                            SNAP.priv_mode = ((m >> 8) & 1) as u32;
                            // SIE = SPIE, SPIE = 1, SPP = 0, MPRV = 0
                            SNAP.mstatus = (m & !(MSTATUS_MPRV | 0x122)) | 0x20 | ((m & 0x20) >> 4);
                        } else if word == 0x0000_0073 {
                            // ECALL: 8=U, 9=S, 11=M
                            let cause = match SNAP.priv_mode {
                                0 => 8,
                                1 => 9,
                                _ => 11,
                            };
                            trap(cause, 0);
                            continue;
                        } else if word == 0x0010_0073 {
                            // EBREAK
                            trap(3, 0);
                            continue;
                        } else if (word >> 25) == 0b0001001 && rd == 0 {
                            if refused_below_m(MSTATUS_TVM) {
                                trap(2, word as u64);
                                continue;
                            }
                        } else {
                            trap(2, word as u64);
                            continue;
                        }
                    }
                    1 | 2 | 3 | 5 | 6 | 7 => {
                        // CSR privilege enforcement: bits [9:8] encode lowest privilege level
                        let min_priv = if csr == CSR_SATP && SNAP.mstatus & MSTATUS_TVM != 0 { 3 } else { ((csr >> 8) & 3) as u32 };
                        let is_write = matches!(funct3, 1 | 5) || rs1 != 0;
                        let is_ro = ((csr >> 10) & 3) == 3;
                        if SNAP.priv_mode < min_priv || (is_write && is_ro) || !csr_exists(csr) {
                            trap(2, word as u64);
                            continue;
                        }
                        let old = read_csr(csr);
                        match funct3 {
                            1 => {
                                // CSRRW
                                let src = SNAP.regs[rs1];
                                write_csr(csr, src);
                            }
                            2 => {
                                // CSRRS
                                if rs1 != 0 {
                                    write_csr(csr, old | SNAP.regs[rs1]);
                                }
                            }
                            3 => {
                                // CSRRC
                                if rs1 != 0 {
                                    write_csr(csr, old & !SNAP.regs[rs1]);
                                }
                            }
                            5 => {
                                // CSRRWI
                                write_csr(csr, rs1 as u64);
                            }
                            6 => {
                                // CSRRSI
                                if rs1 != 0 {
                                    write_csr(csr, old | (rs1 as u64));
                                }
                            }
                            7 => {
                                // CSRRCI
                                if rs1 != 0 {
                                    write_csr(csr, old & !(rs1 as u64));
                                }
                            }
                            _ => {}
                        }
                        set_reg(rd, old);
                    }
                    _ => {
                        trap(2, word as u64);
                        continue;
                    }
                }
            }
            _ => {
                trap(2, word as u64);
                continue;
            }
        }
        SNAP.pc = next_pc;
    }
    let mut ch_mask: u32 = 0;
    let mut nz_mask: u32 = 0;
    let mut ri = 1usize;
    while ri < 32 {
        let cur = SNAP.regs[ri];
        if cur != prev_regs[ri] {
            ch_mask |= 1u32 << ri;
        }
        if cur != 0 {
            nz_mask |= 1u32 << ri;
        }
        ri += 1;
    }
    REG_CHANGED_MASK = ch_mask;
    REG_NONZERO_MASK = nz_mask;
    ran
}

// ============================================================================
// Bare-Metal #![no_std] RV64IM Instruction Disassembler & PMP Range Decoder
// (Moves 100% of ISA bit-decoding out of JS into riscv.wasm)
// ============================================================================

static mut DISASM_BUF: [u8; 64] = [0; 64];

struct BufWriter {
    len: usize,
}

impl BufWriter {
    #[inline(always)]
    fn new() -> Self {
        Self { len: 0 }
    }
    #[inline(always)]
    fn push_byte(&mut self, b: u8) {
        unsafe {
            if self.len < 64 {
                DISASM_BUF[self.len] = b;
                self.len += 1;
            }
        }
    }
    #[inline(always)]
    fn push_str(&mut self, s: &[u8]) {
        let mut i = 0;
        while i < s.len() {
            self.push_byte(s[i]);
            i += 1;
        }
    }
    #[inline(always)]
    fn push_reg(&mut self, r: u32) {
        const ABI: [&[u8]; 32] = [
            b"zero", b"ra", b"sp", b"gp", b"tp", b"t0", b"t1", b"t2",
            b"s0", b"s1", b"a0", b"a1", b"a2", b"a3", b"a4", b"a5",
            b"a6", b"a7", b"s2", b"s3", b"s4", b"s5", b"s6", b"s7",
            b"s8", b"s9", b"s10", b"s11", b"t3", b"t4", b"t5", b"t6",
        ];
        self.push_str(ABI[(r & 31) as usize]);
    }
    #[inline(always)]
    fn push_hex(&mut self, v: u32, min_digits: usize) {
        const HEX: &[u8; 16] = b"0123456789abcdef";
        self.push_str(b"0x");
        let mut tmp = [0u8; 8];
        let mut n = 0usize;
        let mut x = v;
        loop {
            tmp[n] = HEX[(x & 0xf) as usize];
            n += 1;
            x >>= 4;
            if x == 0 && n >= min_digits {
                break;
            }
        }
        while n > 0 {
            n -= 1;
            self.push_byte(tmp[n]);
        }
    }
    #[inline(always)]
    fn push_i32(&mut self, v: i32) {
        let mut x = if v < 0 {
            self.push_byte(b'-');
            v.wrapping_neg() as u32
        } else {
            v as u32
        };
        let mut tmp = [0u8; 12];
        let mut n = 0usize;
        loop {
            tmp[n] = b'0' + (x % 10) as u8;
            n += 1;
            x /= 10;
            if x == 0 {
                break;
            }
        }
        while n > 0 {
            n -= 1;
            self.push_byte(tmp[n]);
        }
    }
    #[inline(always)]
    fn push_csr(&mut self, csr: u32) {
        let name: Option<&[u8]> = match csr {
            0x100 => Some(b"sstatus"),
            0x105 => Some(b"stvec"),
            0x10a => Some(b"senvcfg"),
            0x140 => Some(b"sscratch"),
            0x141 => Some(b"sepc"),
            0x142 => Some(b"scause"),
            0x143 => Some(b"stval"),
            0x180 => Some(b"satp"),
            0x300 => Some(b"mstatus"),
            0x301 => Some(b"misa"),
            0x305 => Some(b"mtvec"),
            0x30a => Some(b"menvcfg"),
            0x340 => Some(b"mscratch"),
            0x341 => Some(b"mepc"),
            0x342 => Some(b"mcause"),
            0x343 => Some(b"mtval"),
            0x3a0 => Some(b"pmpcfg0"),
            0x3b0 => Some(b"pmpaddr0"),
            0x3b1 => Some(b"pmpaddr1"),
            0x3b2 => Some(b"pmpaddr2"),
            0x3b3 => Some(b"pmpaddr3"),
            0x3b4 => Some(b"pmpaddr4"),
            0x3b5 => Some(b"pmpaddr5"),
            0x3b6 => Some(b"pmpaddr6"),
            0x3b7 => Some(b"pmpaddr7"),
            0xb00 => Some(b"mcycle"),
            0xb02 => Some(b"minstret"),
            0xc00 => Some(b"cycle"),
            0xc02 => Some(b"instret"),
            _ => None,
        };
        if let Some(s) = name {
            self.push_str(s);
        } else {
            self.push_hex(csr, 1);
        }
    }
}

#[no_mangle]
pub extern "C" fn disasm_ptr() -> *const u8 {
    core::ptr::addr_of!(DISASM_BUF) as *const u8
}

/// Disassemble a 32-bit RV64IM instruction word into `DISASM_BUF` and return ASCII byte length.
#[no_mangle]
pub extern "C" fn disassemble(w: u32) -> u32 {
    let mut out = BufWriter::new();
    match w {
        0x1050_0073 => { out.push_str(b"wfi"); return out.len as u32; }
        0x3020_0073 => { out.push_str(b"mret"); return out.len as u32; }
        0x1020_0073 => { out.push_str(b"sret"); return out.len as u32; }
        0x0000_0073 => { out.push_str(b"ecall"); return out.len as u32; }
        0x0010_0073 => { out.push_str(b"ebreak"); return out.len as u32; }
        _ => {}
    }

    let op = w & 0x7f;
    let rd = (w >> 7) & 0x1f;
    let f3 = (w >> 12) & 0x7;
    let rs1 = (w >> 15) & 0x1f;
    let rs2 = (w >> 20) & 0x1f;
    let f7 = (w >> 25) & 0x7f;
    let imm12 = ((w as i32) >> 20) as i32;

    // The bits above the shift amount or the second register must choose an operation that exists.
    let subtracts_or_keeps_sign = f7 == 0b0100000 && (f3 == 5 || (f3 == 0 && op & 0b0100000 != 0));
    let known = match op {
        0b0010011 if f3 == 1 => f7 >> 1 == 0,
        0b0010011 if f3 == 5 => f7 >> 1 == 0 || f7 >> 1 == 0b010000,
        0b0011011 if f3 != 0 => f7 == 0 || subtracts_or_keeps_sign,
        0b0110011 | 0b0111011 => f7 <= 1 || subtracts_or_keeps_sign,
        0b0001111 => f3 <= 1,
        0b1110011 if f3 == 0 => f7 == 0b0001001 && rd == 0,
        _ => true,
    };

    match op {
        _ if !known => {}
        0b0110111 | 0b0010111 => {
            out.push_str(if op == 0b0110111 { b"lui " } else { b"auipc " });
            out.push_reg(rd);
            out.push_str(b", ");
            out.push_hex((w >> 12) & 0xfffff, 1);
            return out.len as u32;
        }
        0b1101111 => {
            let imm = (((w >> 31) & 1) << 20)
                | (((w >> 12) & 0xff) << 12)
                | (((w >> 20) & 1) << 11)
                | (((w >> 21) & 0x3ff) << 1);
            let signed = if (imm & 0x10_0000) != 0 { (imm as i32) - 0x20_0000 } else { imm as i32 };
            out.push_str(b"jal ");
            out.push_reg(rd);
            out.push_str(b", ");
            out.push_i32(signed);
            return out.len as u32;
        }
        0b1100111 if f3 == 0 => {
            out.push_str(b"jalr ");
            out.push_reg(rd);
            out.push_str(b", ");
            out.push_i32(imm12);
            out.push_byte(b'(');
            out.push_reg(rs1);
            out.push_byte(b')');
            return out.len as u32;
        }
        0b1100011 => {
            let mnem: Option<&[u8]> = match f3 {
                0 => Some(b"beq "),
                1 => Some(b"bne "),
                4 => Some(b"blt "),
                5 => Some(b"bge "),
                6 => Some(b"bltu "),
                7 => Some(b"bgeu "),
                _ => None,
            };
            if let Some(m) = mnem {
                let b_imm = (((w >> 31) & 1) << 12)
                    | (((w >> 7) & 1) << 11)
                    | (((w >> 25) & 0x3f) << 5)
                    | (((w >> 8) & 0xf) << 1);
                let off = if (b_imm & 0x1000) != 0 { (b_imm as i32) - 0x2000 } else { b_imm as i32 };
                out.push_str(m);
                out.push_reg(rs1);
                out.push_str(b", ");
                out.push_reg(rs2);
                out.push_str(b", ");
                out.push_i32(off);
                return out.len as u32;
            }
        }
        0b0000011 => {
            let mnem: Option<&[u8]> = match f3 {
                0 => Some(b"lb "),
                1 => Some(b"lh "),
                2 => Some(b"lw "),
                3 => Some(b"ld "),
                4 => Some(b"lbu "),
                5 => Some(b"lhu "),
                6 => Some(b"lwu "),
                _ => None,
            };
            if let Some(m) = mnem {
                out.push_str(m);
                out.push_reg(rd);
                out.push_str(b", ");
                out.push_i32(imm12);
                out.push_byte(b'(');
                out.push_reg(rs1);
                out.push_byte(b')');
                return out.len as u32;
            }
        }
        0b0100011 => {
            let mnem: Option<&[u8]> = match f3 {
                0 => Some(b"sb "),
                1 => Some(b"sh "),
                2 => Some(b"sw "),
                3 => Some(b"sd "),
                _ => None,
            };
            if let Some(m) = mnem {
                let raw_off = (((w >> 25) & 0x7f) << 5) | ((w >> 7) & 0x1f);
                let off = if (raw_off & 0x800) != 0 { (raw_off as i32) - 0x1000 } else { raw_off as i32 };
                out.push_str(m);
                out.push_reg(rs2);
                out.push_str(b", ");
                out.push_i32(off);
                out.push_byte(b'(');
                out.push_reg(rs1);
                out.push_byte(b')');
                return out.len as u32;
            }
        }
        0b0001111 => {
            out.push_str(if f3 == 1 { b"fence.i" } else { b"fence" });
            return out.len as u32;
        }
        0b0010011 => {
            let shamt = (w >> 20) & 0x3f;
            let uimm = (w >> 20) & 0xfff;
            let mnem: &[u8] = match f3 {
                0 => b"addi ",
                1 => b"slli ",
                2 => b"slti ",
                3 => b"sltiu ",
                4 => b"xori ",
                5 => if ((w >> 30) & 1) != 0 { b"srai " } else { b"srli " },
                6 => b"ori ",
                _ => b"andi ",
            };
            out.push_str(mnem);
            out.push_reg(rd);
            out.push_str(b", ");
            out.push_reg(rs1);
            out.push_str(b", ");
            match f3 {
                1 | 5 => out.push_i32(shamt as i32),
                4 | 6 | 7 => out.push_hex(uimm, 1),
                _ => out.push_i32(imm12),
            }
            return out.len as u32;
        }
        0b0011011 => {
            let shamt = (w >> 20) & 0x1f;
            let mnem: Option<&[u8]> = match f3 {
                0 => Some(b"addiw "),
                1 => Some(b"slliw "),
                5 => Some(if ((w >> 30) & 1) != 0 { b"sraiw " } else { b"srliw " }),
                _ => None,
            };
            if let Some(m) = mnem {
                out.push_str(m);
                out.push_reg(rd);
                out.push_str(b", ");
                out.push_reg(rs1);
                out.push_str(b", ");
                if f3 == 0 { out.push_i32(imm12); } else { out.push_i32(shamt as i32); }
                return out.len as u32;
            }
        }
        0b0110011 | 0b0111011 => {
            let is_w = op == 0b0111011;
            let alt = ((w >> 30) & 1) != 0;
            let mnem: Option<&[u8]> = if f7 == 1 {
                match (is_w, f3) {
                    (false, 0) => Some(b"mul "), (false, 1) => Some(b"mulh "),
                    (false, 2) => Some(b"mulhsu "), (false, 3) => Some(b"mulhu "),
                    (false, 4) => Some(b"div "),
                    (false, 5) => Some(b"divu "), (false, 6) => Some(b"rem "),
                    (false, 7) => Some(b"remu "),
                    (true, 0) => Some(b"mulw "), (true, 4) => Some(b"divw "),
                    (true, 5) => Some(b"divuw "), (true, 6) => Some(b"remw "),
                    (true, 7) => Some(b"remuw "),
                    _ => None,
                }
            } else {
                match (is_w, f3, alt) {
                    (false, 0, false) => Some(b"add "), (false, 0, true) => Some(b"sub "),
                    (false, 1, _) => Some(b"sll "), (false, 2, _) => Some(b"slt "),
                    (false, 3, _) => Some(b"sltu "), (false, 4, _) => Some(b"xor "),
                    (false, 5, false) => Some(b"srl "), (false, 5, true) => Some(b"sra "),
                    (false, 6, _) => Some(b"or "), (false, 7, _) => Some(b"and "),
                    (true, 0, false) => Some(b"addw "), (true, 0, true) => Some(b"subw "),
                    (true, 1, _) => Some(b"sllw "), (true, 5, false) => Some(b"srlw "),
                    (true, 5, true) => Some(b"sraw "),
                    _ => None,
                }
            };
            if let Some(m) = mnem {
                out.push_str(m);
                out.push_reg(rd);
                out.push_str(b", ");
                out.push_reg(rs1);
                out.push_str(b", ");
                out.push_reg(rs2);
                return out.len as u32;
            }
        }
        0b1110011 => {
            if f3 == 0 && f7 == 0b0001001 {
                out.push_str(b"sfence.vma ");
                out.push_reg(rs1);
                out.push_str(b", ");
                out.push_reg(rs2);
                return out.len as u32;
            }
            let csr = (w >> 20) & 0xfff;
            let mnem: Option<&[u8]> = match f3 {
                1 => Some(b"csrrw "),
                2 => Some(b"csrrs "),
                3 => Some(b"csrrc "),
                5 => Some(b"csrrwi "),
                6 => Some(b"csrrsi "),
                7 => Some(b"csrrci "),
                _ => None,
            };
            if let Some(m) = mnem {
                out.push_str(m);
                out.push_reg(rd);
                out.push_str(b", ");
                out.push_csr(csr);
                out.push_str(b", ");
                if f3 >= 5 { out.push_hex(rs1, 1); } else { out.push_reg(rs1); }
                return out.len as u32;
            }
        }
        _ => {}
    }

    out.push_str(b".word ");
    out.push_hex(w, 8);
    out.len as u32
}

/// Decoded hardware PMP descriptor for entry 0..7 written into static linear memory:
/// [0]=base, [1]=size (0 if disabled/empty, u64::MAX for 56-bit all-mem),
/// [2]=flags_word: bits[1:0]=mode(0=OFF,1=TOR,2=NA4,3=NAPOT), bit2=R, bit3=W, bit4=X, bit5=L,
///                 bit6=wx_safe, bit7=m_only, bits[11:8]=role(0=none,1=M-ROM,2=VAULT,3=U-CODE/DOM-A CODE,
///                 4=U-DATA/DOM-A DATA,5=ALL-MEM,6=DOM-B CODE,7=DOM-B DATA,8=SV39 PT-RO).
static mut PMP_DESC: [u64; 4] = [0; 4];

#[no_mangle]
pub extern "C" fn pmp_desc_ptr() -> *const u64 {
    core::ptr::addr_of!(PMP_DESC) as *const u64
}

#[no_mangle]
pub extern "C" fn decode_pmp_entry(idx: u32) -> u32 {
    unsafe {
        if idx >= 8 {
            PMP_DESC = [0; 4];
            return 0;
        }
        let i = idx as usize;
        let cfg = ((SNAP.pmpcfg0 >> (i * 8)) & 0xff) as u32;
        let addrs = [
            SNAP.pmpaddr0,
            SNAP.pmpaddr1,
            SNAP.pmpaddr2,
            SNAP.pmpaddr3,
            SNAP.pmpaddr4,
            SNAP.pmpaddr5,
            SNAP.pmpaddr6,
            SNAP.pmpaddr7,
        ];
        let pmp = addrs[i];
        let r = (cfg & 1) != 0;
        let w = (cfg & 2) != 0;
        let x = (cfg & 4) != 0;
        let a = (cfg >> 3) & 3;
        let locked = (cfg & 0x80) != 0;
        let wx_safe = a != 0 && !(w && x);
        let m_only = a != 0 && !r && !w && !x && !locked;

        let (base, size): (u64, u64) = match a {
            1 => {
                let low = if i == 0 { 0 } else { addrs[i - 1] << 2 };
                let high = pmp << 2;
                if high > low { (low, high - low) } else { (low, 0) }
            }
            2 => (pmp << 2, 4),
            3 => {
                let ones = pmp.trailing_ones().min(54);
                if ones >= 53 {
                    (0, u64::MAX)
                } else {
                    let sz = 1u64 << (ones + 3);
                    let mask = !((1u64 << ones) - 1);
                    ((pmp & mask) << 2, sz)
                }
            }
            _ => (0, 0),
        };

        let role: u32 = if a != 0 && base == 0x8000_0000 && !r && !w && !x {
            1
        } else if a != 0 && base == 0x8000_1000 && !r && !w && !x {
            2
        } else if a != 0 && base == 0x8000_2000 && r && !w && x {
            3
        } else if a != 0 && base == 0x8000_3000 && r && w && !x {
            4
        } else if a != 0 && base == 0x8000_4000 && r && !w && x {
            6
        } else if a != 0 && base == 0x8000_5000 && r && w && !x {
            7
        } else if a != 0 && (base == 0x8000_8000 || base == 0x8000_4000) && r && !w && !x {
            8
        } else if a != 0 && base == 0 && r && w && x {
            5
        } else {
            0
        };

        let flags = (a as u64)
            | ((r as u64) << 2)
            | ((w as u64) << 3)
            | ((x as u64) << 4)
            | ((locked as u64) << 5)
            | ((wx_safe as u64) << 6)
            | ((m_only as u64) << 7)
            | ((role as u64) << 8);

        PMP_DESC[0] = base;
        PMP_DESC[1] = size;
        PMP_DESC[2] = flags;
        PMP_DESC[3] = cfg as u64;
        1
    }
}
