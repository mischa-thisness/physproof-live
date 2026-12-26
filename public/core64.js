// Runs a program on the RV64IM circuit of physproof-system (`core64.wasm`, compiled from the printed Verilog) and on the RISC-V
// emulator of this site (`riscv.wasm`), and compares the two after every instruction. It has no DOM access.
const { ORIGIN, RAM_BYTES, CSRS: CSR_NUMBERS } = await import(`./rv64_asm.js${new URL(import.meta.url).search}`);

export const PHASES = Object.freeze(['fetch', 'decode', 'execute', 'memory', 'multiply or divide', 'halted', 'exception', 'page table: read', 'page table: check']);
const FETCH = 0;
const HALTED = 5;

/** The control registers in the order in which both programs give them, and the privilege mode behind them. */
export const CSRS = Object.freeze([
  'mstatus', 'mtvec', 'mepc', 'mcause', 'mtval', 'mscratch', 'mcycle', 'minstret', 'menvcfg', 'satp', 'pmpcfg0', ...Array.from({ length: 8 }, (_, i) => `pmpaddr${i}`),
  'stvec', 'sscratch', 'sepc', 'scause', 'stval', 'senvcfg', 'mode',
]);
export const MODES = Object.freeze({ 0: 'user mode', 1: 'supervisor mode', 3: 'machine mode' });
const [MTVEC, MCAUSE, MTVAL] = ['mtvec', 'mcause', 'mtval'].map((name) => CSRS.indexOf(name));
const CSR_NAMES = new Map(Object.entries(CSR_NUMBERS).map(([name, number]) => [number, name]));
export const csrName = (number) => CSR_NAMES.get(number) ?? `0x${number.toString(16)}`;

export const CAUSES = Object.freeze({
  0: 'jump to an address that is not a multiple of 4',
  1: 'the instruction cannot be read: no memory there, or not allowed',
  2: 'not a RISC-V instruction',
  3: 'breakpoint (ebreak)',
  5: 'load from an address without memory, or not allowed',
  7: 'store to an address without memory, or not allowed',
  8: 'call to the system (ecall) from user mode',
  9: 'call to the system (ecall) from supervisor mode',
  11: 'call to the system (ecall) from machine mode',
  12: 'the page tables do not allow this instruction to be read',
  13: 'the page tables do not allow this load',
  15: 'the page tables do not allow this store',
});

/** The address ranges that memory protection knows, from `pmpcfg0` and the eight `pmpaddr` registers. `last` is included. */
export function protectedRanges(config, addresses) {
  return addresses.flatMap((address, i) => {
    const bits = Number((config >> BigInt(8 * i)) & 255n);
    const kind = (bits >> 3) & 3;
    if (!kind) return [];
    let first = address << 2n;
    let last = first + 3n; // kind 2: four bytes
    if (kind === 1) [first, last] = [i ? addresses[i - 1] << 2n : 0n, first - 1n];
    if (kind === 3) {
      const inside = ((address ^ (address + 1n)) << 2n) | 3n; // the ones at the end of the address give the size
      [first, last] = [first & ~inside, first | inside];
    }
    const rights = ['read', 'write', 'run'].filter((_, bit) => (bits >> bit) & 1);
    return [{ entry: i, first, last, rights, locked: bits > 127 }];
  });
}

const PAGE_TABLES = 1n << 63n; // satp: translation is on
/**
 * The pages that the page tables behind `satp` give, or null if translation is off. `read(address)` gives the 8 bytes at a
 * physical address as a number, or null where there is no memory. Neighbouring pages with the same rights are one entry.
 * `complete` is false if there are more than the 32 entries or 32 tables that this function looks at.
 */
export function translatedPages(satp, read) {
  if (!(satp & PAGE_TABLES)) return null;
  const pages = [];
  let tables = 0;
  let complete = true;
  const visit = (table, level, start) => {
    if (++tables > 32) complete = false;
    for (let i = 0n; i < 512n && complete; i++) {
      const entry = read(table + 8n * i);
      if (entry === null) return;
      const [valid, readable, writable, runs, user, , accessed, dirty] = Array.from({ length: 8 }, (_, bit) => ((entry >> BigInt(bit)) & 1n) === 1n);
      if (!valid || (writable && !readable) || entry >> 54n) continue;
      const size = 4096n << BigInt(9 * level);
      const address = start + i * size;
      const physical = ((entry >> 10n) & ((1n << 44n) - 1n)) << 12n;
      if (!readable && !runs) {
        if (level && !user && !accessed && !dirty) visit(physical, level - 1, address);
        continue;
      }
      if (!accessed || physical % size) continue; // every access is an exception
      const rights = [readable && 'read', writable && dirty && 'write', runs && 'run'].filter(Boolean).join(', ');
      const signed = address >> 38n ? address | (((1n << 25n) - 1n) << 39n) : address;
      const last = pages.at(-1);
      if (last && last.rights === rights && last.user === user && last.first + last.size === signed && last.physical + last.size === physical) last.size += size;
      else if (pages.length < 32) pages.push({ first: signed, size, physical, rights, user });
      else complete = false;
    }
  };
  visit((satp & ((1n << 44n) - 1n)) << 12n, 2, 0n);
  return { pages, complete };
}

/**
 * What a program in user mode can do with the page of memory at `physical`: `at` is the address that it uses for it, or null if
 * its page tables don't have the page, and `rights` is what both the page tables and the memory protection allow.
 */
export function reachOf(pages, ranges, physical) {
  const page = pages.find((p) => p.user && p.physical <= physical && physical < p.physical + p.size);
  if (!page) return { at: null, rights: '' };
  const rule = ranges.find(({ first, last }) => first <= physical && physical <= last);
  const rights = page.rights.split(', ').filter((right) => rule?.rights.includes(right));
  return { at: page.first + physical - page.physical, rights: rights.join(', ') };
}

// Offsets in the snapshot of riscv.wasm (CpuSnapshot in crates/physproof-riscv/src/lib.rs).
const SNAPSHOT = { bytes: 440, pc: 256, halted: 384, trapped: 388, uartLength: 392 };

const unsigned = (value) => BigInt.asUintN(64, value);
const hex = (value) => `0x${value.toString(16)}`;

/** Starts both programs. Each argument is the content of a .wasm file. */
export async function createMachine(coreBytes, modelBytes) {
  const wasi = Object.fromEntries(
    ['fd_close', 'fd_seek', 'fd_write', 'proc_exit', 'fd_fdstat_get'].map((name) => [name, () => 8]) // 8: no such file
  );
  const [{ instance: coreInstance }, { instance: modelInstance }] = await Promise.all([
    WebAssembly.instantiate(coreBytes, { wasi_snapshot_preview1: wasi }),
    WebAssembly.instantiate(modelBytes),
  ]);
  const core = coreInstance.exports;
  const model = modelInstance.exports;
  core._initialize();

  const wires = [];
  for (let i = 0, n = core.core_signals(); i < n; i++) {
    const memory = new Uint8Array(core.memory.buffer);
    const start = core.core_signal_name(i);
    wires.push({ name: new TextDecoder().decode(memory.subarray(start, memory.indexOf(0, start))), width: core.core_signal_width(i), index: i });
  }
  const wireIndex = new Map(wires.map((wire) => [wire.name, wire.index]));
  const wire = (name) => {
    const i = wireIndex.get(name);
    return unsigned(core.core_signal(i)) | (unsigned(core.core_signal_high(i)) << 64n);
  };

  // The memories of both programs have their final size now, so these views stay valid.
  const coreWords = new Uint32Array(core.memory.buffer, core.core_regs(), 64);
  const snapshot = new DataView(model.memory.buffer, model.snapshot_ptr(), SNAPSHOT.bytes);
  const modelWords = new Uint32Array(model.memory.buffer, model.snapshot_ptr(), 64);
  const modelRam = new Uint8Array(model.memory.buffer, model.dram_ptr(), RAM_BYTES);
  const modelUart = new Uint8Array(model.memory.buffer, model.uart_ptr(), 1);
  const coreRegisters = new BigUint64Array(core.memory.buffer, core.core_regs(), 32);
  const modelRegisters = new BigUint64Array(model.memory.buffer, model.snapshot_ptr(), 32);
  const coreCsrs = new BigUint64Array(core.memory.buffer, core.core_csrs(), CSRS.length);
  const modelCsrs = new BigUint64Array(model.memory.buffer, model.csrs_ptr(), CSRS.length);
  const coreCsrWords = new Uint32Array(coreCsrs.buffer, coreCsrs.byteOffset, 2 * CSRS.length);
  const modelCsrWords = new Uint32Array(modelCsrs.buffer, modelCsrs.byteOffset, 2 * CSRS.length);

  let program = new Uint8Array(0);
  let cycles = 0;
  let instructions = 0;
  let sent = -1; // the byte that the circuit sent during the instruction in progress
  let output = [];
  let difference = null;
  let unhandled = false; // an exception while mtvec was 0

  function reset() {
    for (let i = 0; i < RAM_BYTES; i++) core.core_poke(i, program[i] ?? 0);
    for (let i = 0; i < 32; i++) core.core_set_reg(i, 0n);
    core.core_reset();
    model.reset();
    modelRam.fill(0);
    modelRam.set(program);
    cycles = 0;
    instructions = 0;
    sent = -1;
    output = [];
    difference = null;
    unhandled = false;
    core.core_csrs();
  }

  /** What differs between the two machines now that both have finished an instruction, or null. */
  function compare(phase) {
    const trapped = snapshot.getUint32(SNAPSHOT.trapped, true) !== 0;
    const halted = snapshot.getUint32(SNAPSHOT.halted, true) !== 0;
    for (let i = 0; i < 64; i++) {
      if (coreWords[i] !== modelWords[i]) {
        const register = i >> 1;
        return { what: `x${register}`, core: hex(coreRegisters[register]), model: hex(modelRegisters[register]) };
      }
    }
    if (phase !== (halted ? HALTED : FETCH)) return { what: 'state', core: PHASES[phase], model: halted ? PHASES[HALTED] : 'running' };
    core.core_csrs();
    model.csrs_ptr();
    // The emulator stops at an exception without a handler. It then has the cause, but not the mode and the address behind it.
    unhandled = trapped && coreCsrs[MTVEC] === 0n;
    for (let i = 0; i < 2 * CSRS.length; i++) {
      if (coreCsrWords[i] !== modelCsrWords[i] && !(unhandled && (i >> 1 === 0 || i >> 1 === CSRS.length - 1))) {
        const register = i >> 1;
        return { what: CSRS[register], core: hex(coreCsrs[register]), model: hex(modelCsrs[register]) };
      }
    }
    if (trapped && !unhandled) return { what: 'state', core: 'running', model: 'stopped at an exception' };
    const [pc, modelPc] = [unsigned(core.core_pc()), unhandled ? 0n : snapshot.getBigUint64(SNAPSHOT.pc, true)];
    if (pc !== modelPc) return { what: 'pc', core: hex(pc), model: hex(modelPc) };
    const received = snapshot.getUint32(SNAPSHOT.uartLength, true) ? modelUart[0] : -1;
    snapshot.setUint32(SNAPSHOT.uartLength, 0, true);
    if (sent !== received) return { what: 'output', core: sent < 0 ? 'nothing' : hex(sent), model: received < 0 ? 'nothing' : hex(received) };
    return null;
  }

  /** The circuit is at the end of an instruction or has stopped: lets the emulator catch up. */
  function finish(phase) {
    model.step(1);
    instructions++;
    difference = compare(phase);
    if (sent >= 0) output.push(sent);
    sent = -1;
  }

  const stopped = () => difference !== null || unhandled || core.core_phase() === HALTED;

  return {
    wires,
    wire,
    disassemble(word) {
      const length = model.disassemble(word >>> 0);
      return new TextDecoder().decode(new Uint8Array(model.memory.buffer, model.disasm_ptr(), length));
    },
    /** Puts a program at 0x80000000, clears everything else and resets both machines. */
    load(bytes) {
      program = bytes;
      reset();
    },
    reset,
    stopped,
    /** One clock cycle of the circuit. */
    cycle() {
      if (stopped()) return;
      const byte = core.core_uart();
      if (byte >= 0) sent = byte;
      core.core_clock(1);
      cycles++;
      const phase = core.core_phase();
      // The phase "fetch" comes a second time when the address of the instruction has been translated.
      if (phase === HALTED || (phase === FETCH && wire('begins') === 1n)) finish(phase);
    },
    /** Up to the end of the instruction. */
    instruction() {
      if (stopped()) return;
      const byte = sent;
      const n = core.core_instruction();
      if (n === 0) throw new Error('The circuit does not finish an instruction.');
      sent = Math.max(byte, core.core_sent());
      cycles += n;
      finish(core.core_phase());
    },
    /** The bytes that the program has sent since the last call. */
    takeOutput() {
      const bytes = output;
      output = [];
      return bytes;
    },
    registers: coreRegisters,
    /** The control registers of the circuit after the last instruction, in the order of CSRS. */
    csrs: coreCsrs,
    /** Changes one bit of a register of the circuit, as a fault in a chip would. The emulator doesn't get the change. */
    flipBit(register, bit) {
      core.core_set_reg(register, coreRegisters[register] ^ (1n << BigInt(bit)));
    },
    /** The 8 bytes of the circuit's memory at a physical address that is a multiple of 8, or null where there is no memory. */
    read(address) {
      const at = Number(address) - ORIGIN;
      if (at < 0 || at >= RAM_BYTES) return null;
      let value = 0n;
      for (let i = 7; i >= 0; i--) value = (value << 8n) | BigInt(core.core_peek(at + i));
      return value;
    },
    /** The first address at which the memories differ, or -1. Only meaningful between two instructions. */
    memoryDifference() {
      for (let i = 0; i < RAM_BYTES; i++) if (core.core_peek(i) !== modelRam[i]) return ORIGIN + i;
      return -1;
    },
    get state() {
      const phase = core.core_phase();
      const pc = unsigned(core.core_pc());
      return { phase, pc: Number(pc), cycles, instructions, difference, unhandled, cause: Number(coreCsrs[MCAUSE]), value: coreCsrs[MTVAL], mode: Number(coreCsrs[CSRS.length - 1]) };
    },
  };
}
