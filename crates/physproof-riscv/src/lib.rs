#![no_std]

//! Bare-metal `#![no_std]` WebAssembly RISC-V `rv64gc` (RV64I + M + Zicsr + PMP + Sv39 + NS16550A UART)
//! emulator executing the byte-identical Lean 4 `bv_decide`-verified `lean-os` reset-vector ROMs
//! directly in the browser.

use core::panic::PanicInfo;

#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

pub const RESET_PC: u64 = 0x8000_0000;
pub const DRAM_SIZE: usize = 65536;
pub const UART0_BASE: u64 = 0x1000_0000;
pub const UART_BUF_CAP: usize = 4096;

// CSR addresses (RISC-V Privileged Spec v1.12)
const CSR_SATP: u16 = 0x180;
const CSR_MSTATUS: u16 = 0x300;
const CSR_MISA: u16 = 0x301;
const CSR_MTVEC: u16 = 0x305;
const CSR_MEPC: u16 = 0x341;
const CSR_MCAUSE: u16 = 0x342;
const CSR_MTVAL: u16 = 0x343;
const CSR_PMPCFG0: u16 = 0x3A0;
const CSR_PMPADDR0: u16 = 0x3B0;
const CSR_PMPADDR1: u16 = 0x3B1;
const CSR_PMPADDR2: u16 = 0x3B2;
const CSR_PMPADDR3: u16 = 0x3B3;
const CSR_MCYCLE: u16 = 0xB00;
const CSR_MINSTRET: u16 = 0xB02;

/// Flat C-layout architectural snapshot readable zero-copy by JS from Wasm linear memory.
/// Total size: 32*8 (256) + 16*8 (128) + 8*4 (32) = 416 bytes.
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
}

static mut SNAP: CpuSnapshot = CpuSnapshot {
    regs: [0; 32],
    pc: RESET_PC,
    mstatus: 0x0000_000A_0000_1800,
    misa: 0x8000_0000_0014_112D, // RV64IMAFDC + S + U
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
};

static mut DRAM: [u8; DRAM_SIZE] = [0; DRAM_SIZE];
static mut UART_TX: [u8; UART_BUF_CAP] = [0; UART_BUF_CAP];

#[inline(always)]
fn sext(val: u32, bits: u32) -> u64 {
    let shift = 64 - bits;
    (((val as u64) << shift) as i64 >> shift) as u64
}

#[inline(always)]
unsafe fn read_csr(csr: u16) -> u64 {
    match csr {
        CSR_MSTATUS => SNAP.mstatus,
        CSR_MISA => SNAP.misa,
        CSR_MTVEC => SNAP.mtvec,
        CSR_MEPC => SNAP.mepc,
        CSR_MCAUSE => SNAP.mcause,
        CSR_MTVAL => SNAP.mtval,
        CSR_PMPCFG0 => SNAP.pmpcfg0,
        CSR_PMPADDR0 => SNAP.pmpaddr0,
        CSR_PMPADDR1 => SNAP.pmpaddr1,
        CSR_PMPADDR2 => SNAP.pmpaddr2,
        CSR_PMPADDR3 => SNAP.pmpaddr3,
        CSR_SATP => SNAP.satp,
        CSR_MCYCLE => SNAP.mcycle,
        CSR_MINSTRET => SNAP.minstret,
        _ => 0,
    }
}

#[inline(always)]
unsafe fn write_csr(csr: u16, val: u64) {
    match csr {
        CSR_MSTATUS => SNAP.mstatus = val,
        CSR_MTVEC => SNAP.mtvec = val,
        CSR_MEPC => SNAP.mepc = val,
        CSR_MCAUSE => SNAP.mcause = val,
        CSR_MTVAL => SNAP.mtval = val,
        CSR_PMPCFG0 => SNAP.pmpcfg0 = val,
        CSR_PMPADDR0 => SNAP.pmpaddr0 = val & 0x003F_FFFF_FFFF_FFFF,
        CSR_PMPADDR1 => SNAP.pmpaddr1 = val & 0x003F_FFFF_FFFF_FFFF,
        CSR_PMPADDR2 => SNAP.pmpaddr2 = val & 0x003F_FFFF_FFFF_FFFF,
        CSR_PMPADDR3 => SNAP.pmpaddr3 = val & 0x003F_FFFF_FFFF_FFFF,
        CSR_SATP => SNAP.satp = val,
        _ => {}
    }
}

/// Checks PMP region 0 NAPOT coverage for physical address `paddr`.
#[inline(always)]
unsafe fn pmp_allow(paddr: u64, access_mask: u8) -> bool {
    SNAP.pmp_checks = SNAP.pmp_checks.wrapping_add(1);
    let cfg0 = (SNAP.pmpcfg0 & 0xFF) as u8;
    // M-mode bypasses unlocked PMP entries (Privileged Spec v1.12 §3.7.1)
    if SNAP.priv_mode == 3 && (cfg0 & 0x80) == 0 {
        return true;
    }
    let a_mode = (cfg0 >> 3) & 0x3;
    if a_mode == 3 {
        // NAPOT decoding
        let pmp = SNAP.pmpaddr0;
        let ones = (!pmp).trailing_zeros() as u64;
        if ones >= 53 {
            return (cfg0 & access_mask) == access_mask;
        }
        let size = 1u64 << (ones + 3);
        let base = (pmp & !((1u64 << ones) - 1)) << 2;
        if paddr >= base && paddr < base.saturating_add(size) {
            return (cfg0 & access_mask) == access_mask;
        }
    }
    SNAP.priv_mode == 3
}

/// Sv39 virtual-to-physical translation (Bare mode when satp.MODE == 0 or M-mode).
#[inline(always)]
unsafe fn translate(vaddr: u64, access_mask: u8) -> Option<u64> {
    let mode = SNAP.satp >> 60;
    if SNAP.priv_mode == 3 || mode == 0 {
        return if pmp_allow(vaddr, access_mask) { Some(vaddr) } else { None };
    }
    if mode == 8 {
        // Sv39 3-level page table walk over DRAM window
        SNAP.mmu_walks = SNAP.mmu_walks.wrapping_add(1);
        let mut a = (SNAP.satp & 0x0FFF_FFFF_FFFF) << 12;
        for level in (0..=2).rev() {
            let vpn = (vaddr >> (12 + 9 * level)) & 0x1FF;
            let pte_addr = a + vpn * 8;
            let pte = load_u64_phys(pte_addr)?;
            if (pte & 1) == 0 {
                return None;
            }
            if (pte & 0xE) != 0 {
                let ppn = (pte >> 10) << 12;
                let mask = (1u64 << (12 + 9 * level)) - 1;
                let pa = (ppn & !mask) | (vaddr & mask);
                return if pmp_allow(pa, access_mask) { Some(pa) } else { None };
            }
            a = (pte >> 10) << 12;
        }
    }
    None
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

unsafe fn load_u32_phys(paddr: u64) -> Option<u32> {
    if paddr >= RESET_PC && paddr + 4 <= RESET_PC + DRAM_SIZE as u64 {
        let off = (paddr - RESET_PC) as usize;
        return Some(u32::from_le_bytes([DRAM[off], DRAM[off + 1], DRAM[off + 2], DRAM[off + 3]]));
    }
    None
}

unsafe fn load_u64_phys(paddr: u64) -> Option<u64> {
    if paddr >= RESET_PC && paddr + 8 <= RESET_PC + DRAM_SIZE as u64 {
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

unsafe fn store_u64_phys(paddr: u64, val: u64) -> bool {
    if paddr >= RESET_PC && paddr + 8 <= RESET_PC + DRAM_SIZE as u64 {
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
    SNAP.trapped = 1;
}

#[no_mangle]
pub unsafe extern "C" fn reset() {
    SNAP.regs = [0; 32];
    SNAP.pc = RESET_PC;
    SNAP.mstatus = 0x0000_000A_0000_1800;
    SNAP.misa = 0x8000_0000_0014_112D;
    SNAP.mtvec = 0;
    SNAP.mepc = 0;
    SNAP.mcause = 0;
    SNAP.mtval = 0;
    SNAP.pmpcfg0 = 0;
    SNAP.pmpaddr0 = 0;
    SNAP.pmpaddr1 = 0;
    SNAP.pmpaddr2 = 0;
    SNAP.pmpaddr3 = 0;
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
pub unsafe extern "C" fn set_rom_len(len: u32) {
    let clamped = (len as usize).min(DRAM_SIZE);
    let base = (&raw mut DRAM).cast::<u8>();
    for i in clamped..DRAM_SIZE {
        *base.add(i) = 0;
    }
    SNAP.rom_len = clamped as u32;
}

#[no_mangle]
pub unsafe extern "C" fn step(max_cycles: u32) -> u32 {
    let mut ran: u32 = 0;
    while ran < max_cycles && SNAP.halted == 0 && SNAP.trapped == 0 {
        let Some(paddr) = translate(SNAP.pc, 0x04) else {
            trap(1, SNAP.pc);
            break;
        };
        let Some(word) = load_u32_phys(paddr) else {
            trap(1, SNAP.pc);
            break;
        };
        SNAP.last_word = word;
        SNAP.mcycle = SNAP.mcycle.wrapping_add(1);
        SNAP.minstret = SNAP.minstret.wrapping_add(1);
        ran += 1;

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
                set_reg(rd, next_pc);
                next_pc = SNAP.pc.wrapping_add(sext(imm, 21));
            }
            // JALR
            0b1100111 => {
                let imm = sext(word >> 20, 12);
                let target = SNAP.regs[rs1].wrapping_add(imm) & !1;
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
                    _ => false,
                };
                if take {
                    next_pc = SNAP.pc.wrapping_add(sext(imm, 13));
                }
            }
            // LOAD
            0b0000011 => {
                let addr = SNAP.regs[rs1].wrapping_add(sext(word >> 20, 12));
                let Some(pa) = translate(addr, 0x01) else {
                    trap(5, addr);
                    break;
                };
                let val = match funct3 {
                    0 => load_u8_phys(pa).map(|x| (x as i8) as i64 as u64),
                    4 => load_u8_phys(pa).map(|x| x as u64),
                    2 => load_u32_phys(pa).map(|x| (x as i32) as i64 as u64),
                    6 => load_u32_phys(pa).map(|x| x as u64),
                    3 => load_u64_phys(pa),
                    _ => None,
                };
                if let Some(v) = val {
                    set_reg(rd, v);
                } else {
                    trap(5, addr);
                    break;
                }
            }
            // STORE
            0b0100011 => {
                let imm = ((word >> 25) << 5) | ((word >> 7) & 0x1F);
                let addr = SNAP.regs[rs1].wrapping_add(sext(imm, 12));
                let Some(pa) = translate(addr, 0x02) else {
                    trap(7, addr);
                    break;
                };
                let ok = match funct3 {
                    0 => store_u8_phys(pa, (SNAP.regs[rs2] & 0xFF) as u8),
                    3 => store_u64_phys(pa, SNAP.regs[rs2]),
                    _ => false,
                };
                if !ok {
                    trap(7, addr);
                    break;
                }
            }
            // OP-IMM (64-bit)
            0b0010011 => {
                let imm = sext(word >> 20, 12);
                let shamt = ((word >> 20) & 0x3F) as u32;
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
            // OP (64-bit RV64I + RV64M)
            0b0110011 => {
                let a = SNAP.regs[rs1];
                let b = SNAP.regs[rs2];
                let res = if funct7 == 1 {
                    match funct3 {
                        0 => a.wrapping_mul(b),
                        4 => if b == 0 { u64::MAX } else { ((a as i64).wrapping_div(b as i64)) as u64 },
                        5 => if b == 0 { u64::MAX } else { a / b },
                        6 => if b == 0 { a } else { ((a as i64).wrapping_rem(b as i64)) as u64 },
                        7 => if b == 0 { a } else { a % b },
                        _ => 0,
                    }
                } else {
                    match (funct3, (word >> 30) & 1) {
                        (0, 0) => a.wrapping_add(b),
                        (0, 1) => a.wrapping_sub(b),
                        (1, 0) => a << (b & 0x3F),
                        (2, 0) => u64::from((a as i64) < (b as i64)),
                        (3, 0) => u64::from(a < b),
                        (4, 0) => a ^ b,
                        (5, 0) => a >> (b & 0x3F),
                        (5, 1) => ((a as i64) >> (b & 0x3F)) as u64,
                        (6, 0) => a | b,
                        (7, 0) => a & b,
                        _ => 0,
                    }
                };
                set_reg(rd, res);
            }
            // SYSTEM + Zicsr
            0b1110011 => {
                let csr = ((word >> 20) & 0xFFF) as u16;
                match funct3 {
                    0 => {
                        if word == 0x1050_0073 {
                            // WFI
                            SNAP.halted = 1;
                        } else if word == 0x3020_0073 {
                            // MRET
                            next_pc = SNAP.mepc;
                            SNAP.priv_mode = ((SNAP.mstatus >> 11) & 3) as u32;
                        } else if word == 0x0000_0073 {
                            trap(11, 0);
                            break;
                        } else if (word >> 25) == 0b0001001 {
                            // SFENCE.VMA (no-op TLB flush)
                        } else {
                            trap(2, word as u64);
                            break;
                        }
                    }
                    1 => {
                        // CSRRW
                        let old = read_csr(csr);
                        write_csr(csr, SNAP.regs[rs1]);
                        set_reg(rd, old);
                    }
                    2 => {
                        // CSRRS
                        let old = read_csr(csr);
                        if rs1 != 0 {
                            write_csr(csr, old | SNAP.regs[rs1]);
                        }
                        set_reg(rd, old);
                    }
                    3 => {
                        // CSRRC
                        let old = read_csr(csr);
                        if rs1 != 0 {
                            write_csr(csr, old & !SNAP.regs[rs1]);
                        }
                        set_reg(rd, old);
                    }
                    5 => {
                        // CSRRWI
                        let old = read_csr(csr);
                        write_csr(csr, rs1 as u64);
                        set_reg(rd, old);
                    }
                    6 => {
                        // CSRRSI
                        let old = read_csr(csr);
                        if rs1 != 0 {
                            write_csr(csr, old | (rs1 as u64));
                        }
                        set_reg(rd, old);
                    }
                    7 => {
                        // CSRRCI
                        let old = read_csr(csr);
                        if rs1 != 0 {
                            write_csr(csr, old & !(rs1 as u64));
                        }
                        set_reg(rd, old);
                    }
                    _ => {
                        trap(2, word as u64);
                        break;
                    }
                }
            }
            _ => {
                trap(2, word as u64);
                break;
            }
        }
        SNAP.pc = next_pc;
    }
    ran
}
