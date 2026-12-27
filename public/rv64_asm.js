// A small assembler for RV64IM, for the programs that a visitor types on #lab/core. It has no DOM access.
// It follows the syntax of the GNU assembler for what it knows and reports everything else with a line number.

export const ORIGIN = 0x80000000;
export const RAM_BYTES = 65536;

export const REGISTERS = Object.freeze(
  'zero ra sp gp tp t0 t1 t2 s0 s1 a0 a1 a2 a3 a4 a5 a6 a7 s2 s3 s4 s5 s6 s7 s8 s9 s10 s11 t3 t4 t5 t6'.split(' ')
);
/** Numbers of the control registers that the processor has. */
export const CSRS = Object.freeze({
  mstatus: 0x300, misa: 0x301, medeleg: 0x302, mideleg: 0x303, mie: 0x304, mtvec: 0x305, mcounteren: 0x306, menvcfg: 0x30a, mcountinhibit: 0x320,
  mscratch: 0x340, mepc: 0x341, mcause: 0x342, mtval: 0x343, mip: 0x344, pmpcfg0: 0x3a0, ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`pmpaddr${i}`, 0x3b0 + i])),
  sstatus: 0x100, sie: 0x104, stvec: 0x105, scounteren: 0x106, senvcfg: 0x10a, sscratch: 0x140, sepc: 0x141, scause: 0x142, stval: 0x143, sip: 0x144, satp: 0x180,
  mcycle: 0xb00, minstret: 0xb02, mvendorid: 0xf11, marchid: 0xf12, mimpid: 0xf13, mhartid: 0xf14,
});
const REG_NUMBER = new Map([['fp', 8], ...REGISTERS.flatMap((name, i) => [[name, i], [`x${i}`, i]])]);

const R = (f3, f7 = 0, op = 0x33) => ({ kind: 'R', op, f3, f7 });
const I = (f3, op = 0x13) => ({ kind: 'I', op, f3 });
const SHIFT = (f3, top = 0, op = 0x13) => ({ kind: 'shift', op, f3, top, bits: op === 0x13 ? 6 : 5 });
const CSR = (f3) => ({ kind: 'csr', f3 });
const FIXED = (word) => ({ kind: 'fixed', word });
const OPS = {
  lui: { kind: 'U', op: 0x37 }, auipc: { kind: 'U', op: 0x17 }, jal: { kind: 'jal' }, jalr: { kind: 'jalr' },
  beq: { kind: 'B', f3: 0 }, bne: { kind: 'B', f3: 1 }, blt: { kind: 'B', f3: 4 }, bge: { kind: 'B', f3: 5 }, bltu: { kind: 'B', f3: 6 }, bgeu: { kind: 'B', f3: 7 },
  lb: { kind: 'load', f3: 0 }, lh: { kind: 'load', f3: 1 }, lw: { kind: 'load', f3: 2 }, ld: { kind: 'load', f3: 3 },
  lbu: { kind: 'load', f3: 4 }, lhu: { kind: 'load', f3: 5 }, lwu: { kind: 'load', f3: 6 },
  sb: { kind: 'store', f3: 0 }, sh: { kind: 'store', f3: 1 }, sw: { kind: 'store', f3: 2 }, sd: { kind: 'store', f3: 3 },
  addi: I(0), slti: I(2), sltiu: I(3), xori: I(4), ori: I(6), andi: I(7), addiw: I(0, 0x1b),
  slli: SHIFT(1), srli: SHIFT(5), srai: SHIFT(5, 0x400), slliw: SHIFT(1, 0, 0x1b), srliw: SHIFT(5, 0, 0x1b), sraiw: SHIFT(5, 0x400, 0x1b),
  add: R(0), sub: R(0, 0x20), sll: R(1), slt: R(2), sltu: R(3), xor: R(4), srl: R(5), sra: R(5, 0x20), or: R(6), and: R(7),
  addw: R(0, 0, 0x3b), subw: R(0, 0x20, 0x3b), sllw: R(1, 0, 0x3b), srlw: R(5, 0, 0x3b), sraw: R(5, 0x20, 0x3b),
  mul: R(0, 1), mulh: R(1, 1), mulhsu: R(2, 1), mulhu: R(3, 1), div: R(4, 1), divu: R(5, 1), rem: R(6, 1), remu: R(7, 1),
  mulw: R(0, 1, 0x3b), divw: R(4, 1, 0x3b), divuw: R(5, 1, 0x3b), remw: R(6, 1, 0x3b), remuw: R(7, 1, 0x3b),
  fence: FIXED(0x0ff0000f), 'fence.i': FIXED(0x0000100f), ecall: FIXED(0x00000073), ebreak: FIXED(0x00100073), wfi: FIXED(0x10500073),
  mret: FIXED(0x30200073), sret: FIXED(0x10200073), 'sfence.vma': { kind: 'sfence' },
  csrrw: CSR(1), csrrs: CSR(2), csrrc: CSR(3), csrrwi: CSR(5), csrrsi: CSR(6), csrrci: CSR(7),
};

// Short forms: the operands $1, $2, … go into the instruction on the right.
const PSEUDO = {
  nop: [0, 'addi zero, zero, 0'], mv: [2, 'addi $1, $2, 0'], not: [2, 'xori $1, $2, -1'], neg: [2, 'sub $1, zero, $2'], negw: [2, 'subw $1, zero, $2'],
  'sext.w': [2, 'addiw $1, $2, 0'], 'zext.b': [2, 'andi $1, $2, 255'],
  seqz: [2, 'sltiu $1, $2, 1'], snez: [2, 'sltu $1, zero, $2'], sltz: [2, 'slt $1, $2, zero'], sgtz: [2, 'slt $1, zero, $2'],
  sgt: [3, 'slt $1, $3, $2'], sgtu: [3, 'sltu $1, $3, $2'],
  beqz: [2, 'beq $1, zero, $2'], bnez: [2, 'bne $1, zero, $2'], blez: [2, 'bge zero, $1, $2'], bgez: [2, 'bge $1, zero, $2'],
  bltz: [2, 'blt $1, zero, $2'], bgtz: [2, 'blt zero, $1, $2'],
  bgt: [3, 'blt $2, $1, $3'], ble: [3, 'bge $2, $1, $3'], bgtu: [3, 'bltu $2, $1, $3'], bleu: [3, 'bgeu $2, $1, $3'],
  j: [1, 'jal zero, $1'], call: [1, 'jal ra, $1'], tail: [1, 'jal zero, $1'], jr: [1, 'jalr zero, 0($1)'], ret: [0, 'jalr zero, 0(ra)'],
  csrr: [2, 'csrrs $1, $2, zero'], csrw: [2, 'csrrw zero, $1, $2'], csrs: [2, 'csrrs zero, $1, $2'], csrc: [2, 'csrrc zero, $1, $2'],
  csrwi: [2, 'csrrwi zero, $1, $2'], csrsi: [2, 'csrrsi zero, $1, $2'], csrci: [2, 'csrrci zero, $1, $2'],
};
const DATA = { '.byte': 1, '.half': 2, '.short': 2, '.word': 4, '.dword': 8, '.quad': 8 };
const MISSING = /^rd(cycle|time|instret)$/;
export const INSTRUCTIONS = Object.freeze([...Object.keys(OPS), ...Object.keys(PSEUDO), 'li', 'la'].sort());

const sext = (value, bits) => BigInt.asIntN(bits, value);

/** The instructions that put a 64-bit constant into a register, as [name, operand] pairs. */
function constant(value) {
  if (value === sext(value, 32)) {
    const low = sext(value, 12);
    const high = BigInt.asUintN(20, (value + 0x800n) >> 12n);
    const out = high ? [['lui', high]] : [];
    if (low || !high) out.push([high ? 'addiw' : 'addi', low]);
    return out;
  }
  const low = sext(value, 12);
  let rest = sext((value - low) >> 12n, 52);
  let shift = 12n;
  while (!(rest & 1n)) {
    rest >>= 1n;
    shift += 1n;
  }
  return [...constant(rest), ['slli', shift], ...(low ? [['addi', low]] : [])];
}

const ESCAPES = { n: 10, t: 9, r: 13, 0: 0, '\\': 92, '"': 34, "'": 39 };
class SyntaxFault extends Error {}
const fault = (message) => {
  throw new SyntaxFault(message);
};

function text(source) {
  const body = /^"((?:[^"\\]|\\.)*)"$/.exec(source.trim())?.[1] ?? fault('A text needs double quotes.');
  const out = [];
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '\\') out.push(ESCAPES[body[++i]] ?? fault(`Unknown escape \\${body[i]}.`));
    else out.push(...new TextEncoder().encode(String.fromCodePoint(body.codePointAt(i))));
    if (body.codePointAt(i) > 0xffff) i++;
  }
  return out;
}

/** Cuts a line at `separator` or at the start of a comment, but not inside quotes. */
function split(line, separator) {
  const parts = [''];
  let quote = '';
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === '\\') parts[parts.length - 1] += line[i++];
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '#' || (c === '/' && line[i + 1] === '/')) break;
    else if (c === separator) {
      parts.push('');
      continue;
    }
    parts[parts.length - 1] += line[i] ?? '';
  }
  return parts.map((part) => part.trim());
}

/** Value of a number, a character, a name, or a sum or difference of them. */
function evaluate(source, symbols) {
  const tokens = source.match(/'(?:\\.|[^\\])'|0[xX][\da-fA-F_]+|0[bB][01_]+|\d[\d_]*|[A-Za-z_.$][\w.$]*|\S/g) ?? [];
  let total = 0n;
  let sign = 1n;
  let expectsValue = true;
  for (const token of tokens) {
    if (token === '+' || token === '-') {
      if (token === '-') sign = -sign;
      expectsValue = true;
      continue;
    }
    if (!expectsValue) fault(`I don't understand "${source}".`);
    let value;
    if (/^\d/.test(token)) value = BigInt(token.replaceAll('_', ''));
    else if (token.length > 2 && token[0] === "'") value = BigInt(token[1] === '\\' ? (ESCAPES[token[2]] ?? fault(`Unknown escape ${token}.`)) : token.codePointAt(1));
    else if (/^[A-Za-z_.$]/.test(token)) value = symbols.get(token) ?? fault(`There is no label or constant "${token}".`);
    else fault(`I don't understand "${source}".`);
    total += sign * value;
    sign = 1n;
    expectsValue = false;
  }
  if (expectsValue) fault(source ? `I don't understand "${source}".` : 'A value is missing.');
  return total;
}

function register(source) {
  return REG_NUMBER.get(source ?? '') ?? fault(source ? `"${source}" is not a register.` : 'A register is missing.');
}

function within(value, low, high, what) {
  if (value < low || value > high) fault(`${what} ${value} is outside ${low} to ${high}.`);
  return Number(value);
}

/** "8(sp)" as [offset, register]. The offset may be left out. */
function address(source, symbols) {
  const match = /^(.*)\(\s*([\w]+)\s*\)$/.exec(source ?? '') ?? fault('This needs an address such as 8(sp).');
  return [within(match[1].trim() ? evaluate(match[1], symbols) : 0n, -2048n, 2047n, 'The offset'), register(match[2])];
}

/** One real instruction as a 32-bit word. */
function encode(name, args, pc, symbols) {
  const spec = OPS[name];
  const need = (n) => args.length === n || fault(`${name} needs ${n === 1 ? '1 operand' : `${n} operands`}, not ${args.length}.`);
  const value = (i) => evaluate(args[i], symbols);
  const distance = (i, reach) => {
    const d = value(i) - BigInt(pc);
    if (d & 1n) fault('The target is at an odd address.');
    if (d < -reach || d >= reach) fault(`The target is ${d} bytes away, which is too far for ${name}.`);
    return Number(d);
  };
  switch (spec.kind) {
    case 'fixed':
      if (name !== 'fence') need(0);
      return spec.word;
    case 'U':
      need(2);
      return (within(value(1), 0n, 0xfffffn, 'The value') << 12) | (register(args[0]) << 7) | spec.op;
    case 'jal': {
      if (args.length === 1) args = ['ra', args[0]];
      need(2);
      const d = distance(1, 1n << 20n);
      return (((d >> 20) & 1) << 31) | (((d >> 1) & 0x3ff) << 21) | (((d >> 11) & 1) << 20) | (((d >> 12) & 0xff) << 12) | (register(args[0]) << 7) | 0x6f;
    }
    case 'jalr': {
      if (args.length === 1) args = ['ra', args[0].includes('(') ? args[0] : `0(${args[0]})`];
      if (args.length === 3) args = [args[0], `${args[2]}(${args[1]})`];
      need(2);
      const [offset, base] = address(args[1], symbols);
      return (offset << 20) | (base << 15) | (register(args[0]) << 7) | 0x67;
    }
    case 'B': {
      need(3);
      const d = distance(2, 1n << 12n);
      return (((d >> 12) & 1) << 31) | (((d >> 5) & 0x3f) << 25) | (register(args[1]) << 20) | (register(args[0]) << 15) | (spec.f3 << 12) | (((d >> 1) & 0xf) << 8) | (((d >> 11) & 1) << 7) | 0x63;
    }
    case 'load': {
      need(2);
      const [offset, base] = address(args[1], symbols);
      return (offset << 20) | (base << 15) | (spec.f3 << 12) | (register(args[0]) << 7) | 0x03;
    }
    case 'store': {
      need(2);
      const [offset, base] = address(args[1], symbols);
      return (((offset >> 5) & 0x7f) << 25) | (register(args[0]) << 20) | (base << 15) | (spec.f3 << 12) | ((offset & 0x1f) << 7) | 0x23;
    }
    case 'I':
      need(3);
      return (within(value(2), -2048n, 2047n, 'The value') << 20) | (register(args[1]) << 15) | (spec.f3 << 12) | (register(args[0]) << 7) | spec.op;
    case 'csr': {
      need(3);
      const number = CSRS[args[1]] ?? (/^\d/.test(args[1]) ? within(value(1), 0n, 0xfffn, 'The number') : fault(`The processor has no control register "${args[1]}".`));
      const source = spec.f3 & 4 ? within(value(2), 0n, 31n, 'The value') : register(args[2]);
      return (number << 20) | (source << 15) | (spec.f3 << 12) | (register(args[0]) << 7) | 0x73;
    }
    case 'sfence':
      if (args.length) need(2);
      return (0x09 << 25) | (register(args[1] ?? 'zero') << 20) | (register(args[0] ?? 'zero') << 15) | 0x73;
    case 'shift':
      need(3);
      return ((within(value(2), 0n, BigInt(2 ** spec.bits - 1), 'The distance') | spec.top) << 20) | (register(args[1]) << 15) | (spec.f3 << 12) | (register(args[0]) << 7) | spec.op;
    default:
      need(3);
      return (spec.f7 << 25) | (register(args[2]) << 20) | (register(args[1]) << 15) | (spec.f3 << 12) | (register(args[0]) << 7) | spec.op;
  }
}

/** What one statement puts into memory: its size in bytes, and a function that gives the bytes once all labels are known. */
function statement(name, rest, args, pc, symbols) {
  const words = (list) => ({
    size: 4 * list.length,
    isCode: true,
    bytes: () =>
      list.flatMap(([op, ...operands], i) => {
        const word = encode(op, operands, pc + 4 * i, symbols);
        return [word & 255, (word >>> 8) & 255, (word >>> 16) & 255, word >>> 24];
      }),
  });
  if (Object.hasOwn(DATA, name)) {
    const width = DATA[name];
    const bits = 8 * width;
    return {
      size: width * args.length,
      bytes: () =>
        args.flatMap((arg) => {
          const value = evaluate(arg, symbols);
          if (value < -(1n << BigInt(bits - 1)) || value >= 1n << BigInt(bits)) fault(`${value} does not fit into ${width === 1 ? '1 byte' : `${width} bytes`}.`);
          return Array.from({ length: width }, (_, i) => Number(BigInt.asUintN(8, value >> BigInt(8 * i))));
        }),
    };
  }
  if (name === '.ascii' || name === '.asciz' || name === '.string') {
    const data = args.flatMap((arg) => [...text(arg), ...(name === '.ascii' ? [] : [0])]);
    return { size: data.length, bytes: () => data };
  }
  if (name === '.zero' || name === '.space' || name === '.align' || name === '.balign') {
    const n = within(evaluate(rest, symbols), 0n, name === '.align' ? 12n : BigInt(RAM_BYTES), 'The number');
    const unit = name === '.align' ? 2 ** n : n;
    const size = name === '.zero' || name === '.space' ? n : unit ? (unit - (pc % unit)) % unit : 0;
    return { size, bytes: () => new Array(size).fill(0) };
  }
  if (name === 'li') {
    if (args.length !== 2) fault('li needs a register and a number.');
    const value = evaluate(args[1], symbols);
    if (value < -(1n << 63n) || value >= 1n << 64n) fault(`${value} has more than 64 bits.`);
    const list = constant(sext(value, 64));
    return words(list.map(([op, operand], i) => (op === 'lui' ? [op, args[0], `${operand}`] : [op, args[0], i ? args[0] : 'zero', `${operand}`])));
  }
  if (name === 'la') {
    if (args.length !== 2) fault('la needs a register and a label.');
    register(args[0]);
    return {
      size: 8,
      isCode: true,
      bytes: () => {
        const distance = evaluate(args[1], symbols) - BigInt(pc);
        const high = BigInt.asUintN(20, (distance + 0x800n) >> 12n);
        return words([['auipc', args[0], `${high}`], ['addi', args[0], args[0], `${sext(distance, 12)}`]]).bytes();
      },
    };
  }
  if (Object.hasOwn(PSEUDO, name)) {
    const [count, pattern] = PSEUDO[name];
    if (args.length !== count) fault(`${name} needs ${count === 1 ? '1 operand' : `${count} operands`}, not ${args.length}.`);
    const [op, operands] = [pattern.slice(0, pattern.indexOf(' ')), pattern.slice(pattern.indexOf(' ') + 1)];
    return words([[op, ...operands.split(', ').map((o) => o.replace(/\$(\d)/, (_, i) => args[i - 1]))]]);
  }
  if (Object.hasOwn(OPS, name)) return words([[name, ...args]]);
  if (MISSING.test(name)) fault(`This processor has no ${name}. The number of instructions so far is in minstret: csrr a0, minstret`);
  return fault(`I don't know "${name}".`);
}

/**
 * Translates a program. Gives { bytes, lines, symbols, errors }: the memory contents from address 0x80000000, the source line
 * (from 1) of every instruction address (also of each .word behind an instruction), the labels, and what is wrong as [{ line, message }].
 */
export function assemble(source) {
  const symbols = new Map();
  const errors = [];
  const items = [];
  let pc = ORIGIN;
  const guard = (line, action) => {
    try {
      return action();
    } catch (error) {
      if (!(error instanceof SyntaxFault)) throw error;
      errors.push({ line, message: error.message });
      return null;
    }
  };
  source.split(/\r?\n/).forEach((raw, index) => {
    const line = index + 1;
    for (let part of split(raw, ';')) {
      guard(line, () => {
        for (let label; (label = /^([A-Za-z_.$][\w.$]*)\s*:/.exec(part)); part = part.slice(label[0].length).trim()) {
          if (symbols.has(label[1])) fault(`The name "${label[1]}" is taken.`);
          symbols.set(label[1], BigInt(pc));
        }
        if (!part) return;
        symbols.set('.', BigInt(pc)); // the address of this statement
        const [, name, rest] = /^(\S+)\s*(.*)$/s.exec(part);
        const args = rest ? split(rest, ',') : [];
        if (/^\.(text|data|globl|global|section|option|type|size)$/.test(name)) return;
        if (name === '.equ' || name === '.set') {
          if (args.length !== 2 || !/^[A-Za-z_.$][\w.$]*$/.test(args[0])) fault(`${name} needs a name and a value.`);
          symbols.set(args[0], evaluate(args[1], symbols));
          return;
        }
        const item = { ...statement(name.toLowerCase(), rest, args, pc, symbols), name, line, pc };
        items.push(item);
        pc += item.size;
        if (pc > ORIGIN + RAM_BYTES) fault('The program does not fit into the 64 KB of memory.');
      });
      if (pc > ORIGIN + RAM_BYTES) return;
    }
  });
  const lines = new Map();
  const bytes = new Uint8Array(Math.min(pc - ORIGIN, RAM_BYTES));
  let behindCode = true;
  for (const item of items) {
    // A .word behind an instruction can be one that the assembler does not know.
    item.isCode ||= behindCode && item.name === '.word' && item.pc % 4 === 0;
    behindCode = item.isCode;
    symbols.set('.', BigInt(item.pc));
    const data = guard(item.line, item.bytes);
    if (data && item.pc + data.length <= ORIGIN + bytes.length) bytes.set(data, item.pc - ORIGIN);
    if (item.isCode) for (let at = 0; at < item.size; at += 4) lines.set(item.pc + at, item.line);
  }
  symbols.delete('.');
  errors.sort((x, y) => x.line - y.line);
  return { bytes, lines, symbols, errors };
}
