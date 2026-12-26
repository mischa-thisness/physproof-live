// Runs a program on the RV64IM circuit of physproof-system (`core64.wasm`, compiled from the printed Verilog) and on the RISC-V
// emulator of this site (`riscv.wasm`), and compares the two after every instruction. It has no DOM access.
const { ORIGIN, RAM_BYTES } = await import(`./rv64_asm.js${new URL(import.meta.url).search}`);

export const PHASES = Object.freeze(['fetch', 'decode', 'execute', 'memory', 'multiply or divide', 'halted', 'trapped', 'unsupported']);
const FETCH = 0;
const HALTED = 5;
const TRAPPED = 6;
const UNSUPPORTED = 7;

export const CAUSES = Object.freeze({
  0: 'jump to an address that is not a multiple of 4',
  1: 'no memory at the address of the instruction',
  2: 'not a RISC-V instruction',
  3: 'breakpoint (ebreak)',
  5: 'load from an address without memory',
  7: 'store to an address without memory',
  11: 'call to the system (ecall)',
});

// Offsets in the snapshot of riscv.wasm (CpuSnapshot in crates/physproof-riscv/src/lib.rs).
const SNAPSHOT = { bytes: 440, pc: 256, mcause: 296, mtval: 304, halted: 384, trapped: 388, uartLength: 392 };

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

  let program = new Uint8Array(0);
  let cycles = 0;
  let instructions = 0;
  let sent = -1; // the byte that the circuit sent during the instruction in progress
  let output = [];
  let difference = null;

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
    const state = trapped ? TRAPPED : halted ? HALTED : FETCH;
    if (phase !== state) return { what: 'state', core: PHASES[phase], model: state === FETCH ? 'running' : PHASES[state] };
    const pairs =
      phase === TRAPPED
        ? [['cause', wire('cause_o'), SNAPSHOT.mcause], ['trap value', wire('tval_o'), SNAPSHOT.mtval]]
        : phase === FETCH
          ? [['pc', unsigned(core.core_pc()), SNAPSHOT.pc]]
          : [];
    for (const [what, mine, offset] of pairs) {
      const theirs = snapshot.getBigUint64(offset, true);
      if (mine !== theirs) return { what, core: hex(mine), model: hex(theirs) };
    }
    const received = snapshot.getUint32(SNAPSHOT.uartLength, true) ? modelUart[0] : -1;
    snapshot.setUint32(SNAPSHOT.uartLength, 0, true);
    if (sent !== received) return { what: 'output', core: sent < 0 ? 'nothing' : hex(sent), model: received < 0 ? 'nothing' : hex(received) };
    return null;
  }

  /** The circuit is at the end of an instruction or has stopped: lets the emulator catch up. */
  function finish(phase) {
    if (phase !== UNSUPPORTED) {
      model.step(1);
      instructions++;
      difference = compare(phase);
    }
    if (sent >= 0) output.push(sent);
    sent = -1;
  }

  const stopped = () => difference !== null || core.core_phase() >= HALTED;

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
      if (phase === FETCH || phase >= HALTED) finish(phase);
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
    /** Changes one bit of a register of the circuit, as a fault in a chip would. The emulator doesn't get the change. */
    flipBit(register, bit) {
      core.core_set_reg(register, coreRegisters[register] ^ (1n << BigInt(bit)));
    },
    /** The first address at which the memories differ, or -1. Only meaningful between two instructions. */
    memoryDifference() {
      for (let i = 0; i < RAM_BYTES; i++) if (core.core_peek(i) !== modelRam[i]) return ORIGIN + i;
      return -1;
    },
    get state() {
      const phase = core.core_phase();
      return { phase, pc: Number(unsigned(core.core_pc())), cycles, instructions, difference, cause: Number(wire('cause_o')), value: wire('tval_o') };
    },
  };
}
