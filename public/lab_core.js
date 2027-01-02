// #lab/core: a visitor types a RISC-V program, and the processor circuit of physproof-system runs it, wire by wire.
// The page loads nothing of this before the tab is opened, and draws only while something changes.

const VERSION = new URL(import.meta.url).search;
const assetUrl = (path) => `${path}${VERSION}`;
const [{ assemble, REGISTERS, ORIGIN }, { createMachine, csrName, reachOf, translatedPages, CAUSES, CSRS, MODES, PHASES, protectedRanges }, { PROGRAMS }, { MISSING }, { mountCoreClockSection }] = await Promise.all([
  import(assetUrl('./rv64_asm.js')),
  import(assetUrl('./core64.js')),
  import(assetUrl('./core64_programs.js')),
  import(assetUrl('./figures.js')),
  import(assetUrl('./lab_core_clock.js')),
]);

const REPOSITORY = 'https://github.com/mischa-thisness/physproof-system/blob/main/';
const OUTPUT_LIMIT = 65536;
const LISTING_ROWS = 15;
const SHOWN_CSRS = ['mode', 'mstatus', 'mtvec', 'mepc', 'mcause', 'mtval', 'mscratch', 'satp', 'mcycle', 'minstret'];
const PHASE_LABELS = { 0: 'FETCH', 1: 'DECODE', 2: 'EXECUTE', 3: 'MEMORY', 4: 'MULTIPLY OR DIVIDE', 6: 'EXCEPTION', 7: 'READ PAGE TABLE', 8: 'CHECK ENTRY' };

// 64-variable bitmask resolution proof checker matching integration/PhysProofSystem/ResolutionChecker64.lean
// and integration/PhysProofSystem/ResolutionCore64.lean word for word.
export const RESOLUTION_MEM = Object.freeze({
  PROG_BASE: 0x80000000,
  HEADER_BASE: 0x80001000,
  FORMULA_BASE: 0x80002000,
  WORK_BASE: 0x80004000,
  WORK_END: 0x80008000,
  PROOF_BASE: 0x80008000,
  PROOF_END: 0x8000e000,
  DRAM_END: 0x80010000,
  UART_TX_ADDR: 0x10000000,
  MAX_FORMULA_CLAUSES: 512,
  MAX_STEPS: 1024,
  UART_REFUTED: 0x52,
  UART_REJECTED: 0x46,
  LOOP_HEAD_PC: 0x80000064,
  CHECK_EMPTY_PC: 0x80000110,
  ACCEPT_PC: 0x80000118,
  REJECT_PC: 0x80000124,
});

// Exact 76-instruction (304-byte) RV64I machine-code checker from ResolutionCore64.lean (`resolutionCheckerProg`).
export const RESOLUTION_PROG_SOURCE = `# 76-instruction RV64I 64-variable resolution proof checker (ResolutionCore64.lean)
# Memory map in 64 KB DRAM (only WORK 0x80004000..0x80007fff is writable):
#   0x80000000 PROG    (4 KB RO)  this 76-instruction checker
#   0x80001000 HEADER  (4 KB RO)  numClauses (+0), numSteps (+8)
#   0x80002000 FORMULA (8 KB RO)  <= 512 x 16-byte Clause64 (pos, neg)
#   0x80004000 WORK   (16 KB RW)  <= 1024 x 16-byte derived clauses
#   0x80008000 PROOF  (24 KB RO)  <= 1024 x 24-byte ResStep64 (i, j, v)
#   0x10000000 UART TX            emits 'R' (0x52) if refuted, 'F' (0x46) if rejected
    auipc x16, 0
    lui   x10, 1
    add   x10, x16, x10       # HEADER_BASE  = 0x80001000
    lui   x8, 2
    add   x8, x16, x8         # FORMULA_BASE = 0x80002000
    lui   x9, 4
    add   x9, x16, x9         # WORK_BASE    = 0x80004000
    lui   x18, 8
    add   x18, x16, x18       # PROOF_BASE   = 0x80008000
    addi  x19, x9, 0          # rWorkPtr     = WORK_BASE
    lui   x26, 0x10000        # UART_TX_ADDR = 0x10000000
    addi  x25, x0, 64         # rLimit64     = 64
    ld    x20, 0(x10)         # rNumC        = numClauses
    ld    x22, 8(x10)         # rRem         = numSteps
    beq   x20, x0, reject     # reject if numClauses == 0
    addi  x16, x0, 512
    bltu  x16, x20, reject    # reject if numClauses > 512
    addi  x16, x0, 1024
    bltu  x16, x22, reject    # reject if numSteps > 1024
    addi  x21, x20, 0         # rTotal       = numClauses
    addi  x16, x20, -1
    slli  x16, x16, 4
    add   x10, x8, x16
    ld    x23, 0(x10)         # rLastPos     = formula[numClauses - 1].pos
    ld    x24, 8(x10)         # rLastNeg     = formula[numClauses - 1].neg
loop_head:
    beq   x22, x0, check_empty
    ld    x5, 0(x18)          # rI = step.i
    ld    x6, 8(x18)          # rJ = step.j
    ld    x7, 16(x18)         # rV = step.v
    bgeu  x7, x25, reject     # require v < 64 before shifting
    bgeu  x5, x21, reject     # require i < total
    bgeu  x6, x21, reject     # require j < total
    bltu  x5, x20, c1_form
    sub   x16, x5, x20
    slli  x16, x16, 4
    add   x10, x9, x16
    jal   x0, c1_load
c1_form:
    slli  x16, x5, 4
    add   x10, x8, x16
c1_load:
    ld    x11, 0(x10)         # c1.pos
    ld    x12, 8(x10)         # c1.neg
    bltu  x6, x20, c2_form
    sub   x16, x6, x20
    slli  x16, x16, 4
    add   x10, x9, x16
    jal   x0, c2_load
c2_form:
    slli  x16, x6, 4
    add   x10, x8, x16
c2_load:
    ld    x13, 0(x10)         # c2.pos
    ld    x14, 8(x10)         # c2.neg
    addi  x15, x0, 1
    sll   x15, x15, x7        # mask = 1 << v
    and   x16, x11, x15
    beq   x16, x0, reject     # require +x_v in c1
    and   x16, x14, x15
    beq   x16, x0, reject     # require ~x_v in c2
    xori  x15, x15, -1        # ~mask
    and   x11, x11, x15
    or    x23, x11, x13       # res.pos = (c1.pos & ~mask) | c2.pos
    and   x14, x14, x15
    or    x24, x12, x14       # res.neg = c1.neg | (c2.neg & ~mask)
    sd    x23, 0(x19)         # append derived clause into WORK_BASE
    sd    x24, 8(x19)
    addi  x19, x19, 16
    addi  x18, x18, 24
    addi  x21, x21, 1
    addi  x22, x22, -1
    jal   x0, loop_head
check_empty:
    or    x16, x23, x24
    bne   x16, x0, reject     # require final clause == (0, 0)
    addi  x16, x0, 0x52       # 'R' (refuted)
    sb    x16, 0(x26)
    wfi
reject:
    addi  x16, x0, 0x46       # 'F' (rejected)
    sb    x16, 0(x26)
    wfi
`;

// 18 directions in R^4 and 9 orthogonal tetrads of Cabello-Estebaranz-Garcia-Alcaine (1996),
// matching Cabello18KochenSpecker.lean and ResolutionCore64.lean.
export const KS18_RAYS = Object.freeze([
  [0, 0, 0, 1], [0, 0, 1, 0], [1, 1, 0, 0], [1, -1, 0, 0], [0, 1, 0, 0], [1, 0, 1, 0],
  [1, 0, -1, 0], [1, -1, 1, -1], [1, -1, -1, 1], [0, 0, 1, 1], [1, 1, 1, 1], [0, 1, 0, -1],
  [1, 0, 0, 1], [1, 0, 0, -1], [0, 1, -1, 0], [1, 1, -1, 1], [1, 1, 1, -1], [-1, 1, 1, 1],
]);
export const KS18_TETRADS = Object.freeze([
  [0, 1, 2, 3], [0, 4, 5, 6], [7, 8, 2, 9],
  [7, 10, 6, 11], [1, 4, 12, 13], [8, 10, 13, 14],
  [15, 16, 3, 9], [15, 17, 5, 11], [16, 17, 12, 14],
]);
const bitMask = (v) => 1n << BigInt(v);
export const KS18_FORMULA = Object.freeze(
  KS18_TETRADS.flatMap(([a, b, c, d]) => [
    Object.freeze({ pos: bitMask(a) | bitMask(b) | bitMask(c) | bitMask(d), neg: 0n }),
    Object.freeze({ pos: 0n, neg: bitMask(a) | bitMask(b) }),
    Object.freeze({ pos: 0n, neg: bitMask(a) | bitMask(c) }),
    Object.freeze({ pos: 0n, neg: bitMask(a) | bitMask(d) }),
    Object.freeze({ pos: 0n, neg: bitMask(b) | bitMask(c) }),
    Object.freeze({ pos: 0n, neg: bitMask(b) | bitMask(d) }),
    Object.freeze({ pos: 0n, neg: bitMask(c) | bitMask(d) }),
  ])
);
export const KS18_PROOF = Object.freeze([
  [7, 29, 4], [63, 1, 0], [28, 62, 12], [65, 41, 13], [56, 34, 12],
  [35, 67, 13], [68, 66, 14], [69, 8, 4], [0, 70, 0], [71, 64, 1],
  [72, 55, 5], [73, 54, 17], [74, 27, 6], [75, 26, 10], [35, 31, 13],
  [77, 25, 10], [0, 78, 1], [79, 10, 0], [28, 8, 4], [0, 81, 0],
  [82, 64, 1], [83, 39, 13], [21, 84, 10], [85, 80, 6], [86, 61, 14],
  [87, 60, 12], [88, 53, 5], [56, 40, 14], [90, 30, 12], [21, 91, 10],
  [92, 13, 6], [0, 93, 1], [94, 9, 0], [49, 95, 5], [96, 89, 17],
  [97, 76, 11], [98, 48, 3], [99, 47, 16], [100, 45, 15], [101, 20, 2],
  [102, 19, 8], [103, 17, 7], [56, 38, 14], [105, 30, 12], [14, 106, 8],
  [107, 4, 2], [69, 18, 8], [0, 109, 2], [110, 108, 1], [111, 25, 10],
  [112, 23, 7], [113, 12, 4], [114, 10, 0], [71, 16, 2], [21, 116, 7],
  [117, 40, 10], [118, 38, 8], [35, 22, 10], [120, 15, 8], [21, 36, 10],
  [14, 122, 8], [123, 121, 7], [124, 34, 13], [125, 2, 2], [7, 126, 0],
  [127, 32, 4], [56, 128, 12], [129, 119, 14], [130, 64, 1], [131, 115, 6],
  [132, 52, 11], [133, 51, 5], [134, 50, 17], [135, 44, 3], [136, 43, 16],
  [56, 32, 12], [7, 138, 4], [139, 55, 5], [140, 54, 17], [141, 38, 14],
  [142, 27, 6], [14, 143, 8], [144, 24, 7], [28, 37, 13], [14, 146, 8],
  [147, 23, 7], [148, 12, 4], [124, 33, 13], [7, 150, 4], [151, 149, 6],
  [152, 61, 14], [153, 60, 12], [154, 53, 5], [56, 125, 12], [156, 66, 14],
  [157, 13, 6], [158, 11, 4], [49, 159, 5], [160, 155, 17], [161, 145, 11],
  [162, 46, 16], [163, 6, 2], [164, 5, 1], [165, 3, 0], [35, 33, 13],
  [167, 18, 8], [0, 168, 2], [169, 8, 0], [147, 2, 2], [7, 171, 0],
  [172, 170, 4], [173, 64, 1], [174, 55, 5], [175, 27, 6], [176, 26, 10],
  [177, 24, 7], [124, 31, 13], [179, 4, 2], [28, 39, 13], [21, 181, 10],
  [182, 16, 7], [0, 183, 2], [184, 180, 1], [185, 13, 6], [186, 11, 4],
  [187, 9, 0], [49, 188, 5], [189, 178, 11], [190, 59, 14], [191, 58, 12],
  [192, 57, 17], [42, 193, 16], [194, 166, 3], [195, 137, 15], [196, 104, 9],
].map((step) => Object.freeze(step)));
export const KS18_PROOF_SPOILED = Object.freeze([
  ...KS18_PROOF.slice(0, -1),
  Object.freeze([196, 104, 8]),
]);

const UNSAT3_FORMULA = Object.freeze([
  Object.freeze({ pos: bitMask(0), neg: 0n }),
  Object.freeze({ pos: bitMask(1), neg: bitMask(0) }),
  Object.freeze({ pos: 0n, neg: bitMask(1) }),
]);
const BIT63_FORMULA = Object.freeze([
  Object.freeze({ pos: bitMask(63), neg: 0n }),
  Object.freeze({ pos: 0n, neg: bitMask(63) }),
]);
const SAT2_FORMULA = Object.freeze([
  Object.freeze({ pos: bitMask(0) | bitMask(1), neg: 0n }),
]);
const TAUT_FORMULA = Object.freeze([
  Object.freeze({ pos: bitMask(0), neg: bitMask(0) }),
]);
const INVALID_PIVOT_FORMULA = Object.freeze([
  Object.freeze({ pos: bitMask(0), neg: 0n }),
  Object.freeze({ pos: 0n, neg: bitMask(0) }),
]);

export const RESOLUTION_PRESETS = Object.freeze([
  {
    key: 'ks18',
    label: 'KS-18 (135 steps)',
    title: '18-ray Kochen–Specker impossibility (63 clauses · 135 steps)',
    note: 'Nine orthogonal quadruples of rays in 4D: each quadruple needs exactly one YES, and every ray sits in two quadruples. The 135-step proof derives the empty clause and prints R.',
    isKs18: true,
    formula: KS18_FORMULA,
    steps: KS18_PROOF,
    expectedUart: 'R',
  },
  {
    key: 'ks18_spoiled',
    label: 'KS-18 · 1-bit spoiled',
    title: 'KS-18 with bit 0 of the final step’s pivot flipped (9 → 8)',
    note: 'Matches ks18ProofSpoiled: the first 134 steps succeed, then bit 0 of step 135’s pivot is flipped from r₉ to r₈. The core catches the missing polarity and prints F.',
    isKs18: true,
    formula: KS18_FORMULA,
    steps: KS18_PROOF_SPOILED,
    expectedUart: 'F',
  },
  {
    key: 'unsat3',
    label: '3-clause UNSAT',
    title: 'Small 3-clause chain: (x₀) ∧ (¬x₀ ∨ x₁) ∧ (¬x₁)',
    note: 'Two binary resolution steps derive (x₁) and then the empty clause □ = (0, 0). Prints R in 103 instructions.',
    isKs18: false,
    formula: UNSAT3_FORMULA,
    steps: Object.freeze([Object.freeze([0, 1, 0]), Object.freeze([3, 2, 1])]),
    expectedUart: 'R',
  },
  {
    key: 'bit63',
    label: 'Bit-63 boundary',
    title: 'High-bit sign boundary on variable 63: (x₆₃) ∧ (¬x₆₃)',
    note: 'Tests bit 63 (the sign bit of a 64-bit word, mask 0x8000000000000000) in one resolution step. Prints R.',
    isKs18: false,
    formula: BIT63_FORMULA,
    steps: Object.freeze([Object.freeze([0, 1, 63])]),
    expectedUart: 'R',
  },
  {
    key: 'sat2',
    label: 'SAT (x₀ ∨ x₁)',
    title: 'Satisfiable formula (x₀ ∨ x₁) with a bogus step',
    note: 'Satisfied by x₀ = 1. Soundness guarantees no proof list can ever make the checker accept it; this step lacks ¬x₀ and halts with F.',
    isKs18: false,
    formula: SAT2_FORMULA,
    steps: Object.freeze([Object.freeze([0, 0, 0])]),
    expectedUart: 'F',
  },
  {
    key: 'v64',
    label: 'Guard: v = 64',
    title: 'Shift-wraparound guard: pivot v = 64 on (x₀) ∧ (¬x₀)',
    note: 'RV64I sll masks shifts by 63, so 1 << 64 would wrap to bit 0 without an explicit bgeu v, 64 check. Core64 catches v = 64 before shifting and prints F.',
    isKs18: false,
    formula: INVALID_PIVOT_FORMULA,
    steps: Object.freeze([Object.freeze([0, 1, 64])]),
    expectedUart: 'F',
  },
  {
    key: 'oob',
    label: 'Guard: OOB i = 3',
    title: 'Out-of-bounds parent index: i = 3 when only 3 clauses exist',
    note: 'Tests bounds checking before reading DRAM: step 1 asks for table[3] while total = 3. Core64 rejects before loading memory and prints F.',
    isKs18: false,
    formula: UNSAT3_FORMULA,
    steps: Object.freeze([Object.freeze([3, 1, 0]), Object.freeze([3, 2, 1])]),
    expectedUart: 'F',
  },
  {
    key: 'taut',
    label: 'Guard: tautology self',
    title: 'Tautology self-resolution: (x₀ ∨ ¬x₀) resolved with itself on x₀',
    note: 'Clearing bit 0 only from c1.pos and c2.neg keeps c2.pos and c1.neg intact, so the resolvent stays (x₀ ∨ ¬x₀) instead of wrongly collapsing to □. Prints F.',
    isKs18: false,
    formula: TAUT_FORMULA,
    steps: Object.freeze([Object.freeze([0, 0, 0])]),
    expectedUart: 'F',
  },
  {
    key: 'trunc',
    label: 'Guard: truncated',
    title: 'Valid prefix that stops early before deriving □',
    note: 'Step 1 validly derives (x₁), then stops. The final check sees last.pos | last.neg ≠ 0 and prints F.',
    isKs18: false,
    formula: UNSAT3_FORMULA,
    steps: Object.freeze([Object.freeze([0, 1, 0])]),
    expectedUart: 'F',
  },
]);

let cachedResolutionProg = null;
function compiledResolutionProg() {
  if (!cachedResolutionProg) {
    const assembled = assemble(RESOLUTION_PROG_SOURCE);
    if (assembled.errors.length) throw new Error(`Internal resolution checker assembly error: ${assembled.errors[0].message}`);
    cachedResolutionProg = assembled;
  }
  return cachedResolutionProg;
}

/** Browser mirror of `PhysProofSystem.ResolutionChecker64.checkResolution64` (used for step inspection and cross-checking). */
export function checkResolution64Js(formula, steps) {
  if (formula.length === 0 || formula.length > RESOLUTION_MEM.MAX_FORMULA_CLAUSES) {
    return { accepted: false, table: formula.map((c) => ({ ...c })), trace: [], failure: { at: -1, reason: `numClauses = ${formula.length} outside 1..${RESOLUTION_MEM.MAX_FORMULA_CLAUSES}` } };
  }
  if (steps.length > RESOLUTION_MEM.MAX_STEPS) {
    return { accepted: false, table: formula.map((c) => ({ ...c })), trace: [], failure: { at: -1, reason: `numSteps = ${steps.length} exceeds ${RESOLUTION_MEM.MAX_STEPS}` } };
  }
  const table = formula.map(({ pos, neg }) => ({ pos, neg }));
  const trace = [];
  for (let k = 0; k < steps.length; k++) {
    const [i, j, v] = steps[k];
    const totalBefore = table.length;
    const vOk = Number.isInteger(v) && v >= 0 && v < 64;
    const iOk = Number.isInteger(i) && i >= 0 && i < totalBefore;
    const jOk = Number.isInteger(j) && j >= 0 && j < totalBefore;
    if (!vOk) {
      const reason = `pivot v = ${v} is out of range (must be < 64)`;
      trace.push({ k, i, j, v, totalBefore, ok: false, vOk, iOk, jOk, posOk: false, negOk: false, c1: null, c2: null, resolvent: null, outIndex: totalBefore, reason });
      return { accepted: false, table, trace, failure: { at: k, reason } };
    }
    if (!iOk || !jOk) {
      const reason = !iOk ? `parent i = ${i} is out of bounds (table size ${totalBefore})` : `parent j = ${j} is out of bounds (table size ${totalBefore})`;
      trace.push({ k, i, j, v, totalBefore, ok: false, vOk, iOk, jOk, posOk: false, negOk: false, c1: iOk ? table[i] : null, c2: jOk ? table[j] : null, resolvent: null, outIndex: totalBefore, reason });
      return { accepted: false, table, trace, failure: { at: k, reason } };
    }
    const c1 = table[i];
    const c2 = table[j];
    const mask = bitMask(v);
    const posOk = (c1.pos & mask) !== 0n;
    const negOk = (c2.neg & mask) !== 0n;
    if (!posOk || !negOk) {
      const reason = !posOk ? `table[${i}] lacks positive literal +${v}` : `table[${j}] lacks negative literal ¬${v}`;
      trace.push({ k, i, j, v, totalBefore, ok: false, vOk, iOk, jOk, posOk, negOk, c1, c2, resolvent: null, outIndex: totalBefore, reason });
      return { accepted: false, table, trace, failure: { at: k, reason } };
    }
    const invMask = BigInt.asUintN(64, ~mask);
    const resolvent = { pos: (c1.pos & invMask) | c2.pos, neg: c1.neg | (c2.neg & invMask) };
    table.push(resolvent);
    trace.push({ k, i, j, v, totalBefore, ok: true, vOk, iOk, jOk, posOk, negOk, c1, c2, resolvent, outIndex: totalBefore, reason: '' });
  }
  const last = table[table.length - 1];
  const accepted = last.pos === 0n && last.neg === 0n;
  return {
    accepted,
    table,
    trace,
    failure: accepted ? null : { at: steps.length - 1, reason: 'final clause is not empty □ = (0, 0)' },
  };
}

/** Builds a 64 KiB physical DRAM image matching `ResolutionCore64.initResolutionMem`. */
export function buildResolutionImage(formula, steps, { numClauses = formula.length, numSteps = steps.length } = {}) {
  const prog = compiledResolutionProg();
  const image = new Uint8Array(65536);
  image.set(prog.bytes, 0);
  const view = new DataView(image.buffer);
  view.setBigUint64(RESOLUTION_MEM.HEADER_BASE - ORIGIN, BigInt(numClauses), true);
  view.setBigUint64(RESOLUTION_MEM.HEADER_BASE - ORIGIN + 8, BigInt(numSteps), true);
  const maxFormula = Math.min(formula.length, RESOLUTION_MEM.MAX_FORMULA_CLAUSES);
  for (let k = 0; k < maxFormula; k++) {
    const off = RESOLUTION_MEM.FORMULA_BASE - ORIGIN + 16 * k;
    view.setBigUint64(off, BigInt.asUintN(64, formula[k].pos), true);
    view.setBigUint64(off + 8, BigInt.asUintN(64, formula[k].neg), true);
  }
  const maxSteps = Math.min(steps.length, RESOLUTION_MEM.MAX_STEPS);
  for (let k = 0; k < maxSteps; k++) {
    const [i, j, v] = steps[k];
    const off = RESOLUTION_MEM.PROOF_BASE - ORIGIN + 24 * k;
    view.setBigUint64(off, BigInt.asUintN(64, BigInt(i)), true);
    view.setBigUint64(off + 8, BigInt.asUintN(64, BigInt(j)), true);
    view.setBigUint64(off + 16, BigInt.asUintN(64, BigInt(v)), true);
  }
  return image;
}

/** Counts how many bytes outside WORK_BASE (0x80004000..0x80007fff) differ from the initial 64 KiB image. */
export function readOnlyRamDiffs(initialImage, machine) {
  const view = new DataView(initialImage.buffer, initialImage.byteOffset, initialImage.byteLength);
  let diffs = 0;
  for (let off = 0; off < 65536; off += 8) {
    const addr = ORIGIN + off;
    if (addr >= RESOLUTION_MEM.WORK_BASE && addr < RESOLUTION_MEM.WORK_END) continue;
    const expected = view.getBigUint64(off, true);
    const actual = machine.read(addr);
    if (actual !== expected) {
      let x = actual ^ expected;
      for (let b = 0; b < 8; b++) {
        if ((x & 0xffn) !== 0n) diffs++;
        x >>= 8n;
      }
    }
  }
  return diffs;
}

export function formatClause64(pos, neg, useRays = false) {
  if (pos === 0n && neg === 0n) return '□ (empty clause)';
  const prefix = useRays ? 'r' : 'x';
  const lits = [];
  for (let v = 0; v < 64; v++) {
    const m = bitMask(v);
    if ((pos & m) !== 0n) lits.push(`+${prefix}${v}`);
    if ((neg & m) !== 0n) lits.push(`¬${prefix}${v}`);
  }
  return lits.length <= 8 ? lits.join(' ∨ ') : `${lits.slice(0, 7).join(' ∨ ')} ∨ … (${lits.length} lits)`;
}

function explain(node, title, tag, technical, plain) {
  Object.assign(node.dataset, { tipTitle: title, tipTag: tag, tip: `${technical}\x1e${plain}` });
  return node;
}
// The memory of the operating system, and the tables that say what its two programs see of it.
const SYSTEM_MEMORY = [
  [0x80000000n, 'Kernel'],
  [0x80001000n, 'Vault: k₁, k₂, m, tag'],
  [0x80002000n, 'Text A'],
  [0x80003000n, 'Data A'],
  [0x80004000n, 'Text B'],
  [0x80005000n, 'Data B'],
  [0x80008000n, 'Page tables'],
];
const SYSTEM_PROGRAMS = [
  ['A', 0x8000000000080008n],
  ['B', 0x800000000008000bn],
];
const HALTED = PHASES.indexOf('halted');
const FRAME_MS = 9; // how long one frame computes at full speed
const SPEEDS = [
  { key: 'slow', label: '3 CYCLES/S' },
  { key: 'medium', label: '1 INSTRUCTION/FRAME' },
  { key: 'full', label: 'FULL SPEED' },
];

const hex = (value, digits = 1) => `0x${value.toString(16).padStart(digits, '0')}`;
const count = (value) => (Number.isFinite(value) ? value.toLocaleString('en-US') : MISSING);

function el(tag, className = '', text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null) node.textContent = text;
  return node;
}
function svg(tag, attributes = {}, text = null) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== null) node.textContent = text;
  return node;
}
/** Marks a node for its rollover. */
function tip(node, key) {
  node.dataset.tipKey = `core.${key}`;
  return node;
}
function button(label, action, className = '') {
  const node = el('button', `btn btn-xs ${className}`.trim(), label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
/** Sets the text only if it differs, so that an unchanged value costs no layout. */
function put(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

// Boxes and connections of the drawing. A connection is lit in the cycles in which the circuit uses its value.
const BOXES = {
  pc: { x: 16, y: 36, w: 164, h: 68, title: 'PROGRAM COUNTER' },
  next: { x: 16, y: 222, w: 164, h: 68, title: 'NEXT ADDRESS' },
  memory: { x: 244, y: 36, w: 164, h: 254, title: 'MEMORY · 8 BANKS' },
  instruction: { x: 474, y: 36, w: 206, h: 68, title: 'INSTRUCTION' },
  registers: { x: 474, y: 150, w: 206, h: 140, title: 'REGISTERS' },
  output: { x: 746, y: 36, w: 198, h: 68, title: 'OUTPUT' },
  alu: { x: 746, y: 150, w: 198, h: 140, title: 'ARITHMETIC' },
  pages: { x: 244, y: 392, w: 436, h: 68, title: 'ADDRESS TRANSLATION' },
};
const CONNECTIONS = {
  fetch: 'M180 70H244',
  word: 'M408 70H474',
  numbers: 'M577 104V150',
  operands: 'M680 220H746',
  loaded: 'M408 200H474',
  stored: 'M474 258H408',
  address: 'M790 290V318H326V290',
  result: 'M860 290V340H577V290',
  target: 'M920 290V362H98V290',
  advance: 'M98 222V104',
  sent: 'M845 150V104',
  entry: 'M268 290V392',
  table: 'M296 392V290',
};

/** Which connections carry a value in this cycle. `translate` has no line: the walk through the page tables starts. */
export function activeConnections(phase, on) {
  if (on('start_walk')) return phase === 0 ? ['translate'] : ['operands', 'translate'];
  if (phase === 0) return ['fetch'];
  if (phase === 1) return ['word', 'numbers'];
  if (phase === 3) return ['loaded', 'advance'];
  if (phase === 4) return on('md_done') ? ['operands', 'result', 'advance'] : ['operands', 'result'];
  if (phase === 6) return ['advance'];
  if (phase === 7) return ['table'];
  if (phase === 8) return ['entry'];
  if (phase !== 2) return [];
  const active = ['operands'];
  if (on('is_load') || on('is_store')) active.push('address');
  if (on('store')) active.push('stored');
  if (on('uart_we')) active.push('sent');
  if (on('write_rd')) active.push('result');
  if (on('jump')) active.push('target');
  if (!on('trap') && !on('start_load') && !on('md_start')) active.push('advance');
  return active;
}

const modeName = (wire) => MODES[Number(wire('priv'))];
/** Why a load or store of this cycle is an exception. */
function refusal(wire) {
  const store = wire('is_store') === 1n;
  if (wire('permitted') === 1n) return `There is no memory at ${hex(wire('addr'))}.`;
  if (wire('need_walk') === 1n) return `Page tables cannot contain the address ${hex(wire('vaddr'))}.`;
  if (wire('crosses') === 1n) return `The access at ${hex(wire('vaddr'))} would go on in the next page.`;
  return `Memory protection does not allow ${MODES[Number(wire('acc_priv'))]} to ${store ? 'write to' : 'read'} ${hex(wire('fault_addr'))}.`;
}

/** The address that a page of an entry at `level` gives for the address `virtual`. */
const inPage = (entry, level, virtual) => {
  const inside = (1n << (12n + 9n * level)) - 1n;
  return ((((entry >> 10n) & ((1n << 44n) - 1n)) << 12n) & ~inside) | (virtual & inside);
};
/** One sentence on a cycle of the walk through the page tables. */
function describeWalk(wire, checks) {
  const level = wire('level');
  const table = `Page table ${3n - level} of 3 for the address ${hex(wire('vaddr'))}`;
  if (!checks) {
    if (wire('permitted') === 0n) return `${table}: memory protection does not allow the entry at ${hex(wire('addr'))} to be read. This is an exception.`;
    if (wire('in_ram') === 0n) return `${table}: there is no memory at ${hex(wire('addr'))}. This is an exception.`;
    return `${table}: the memory reads the entry at ${hex(wire('addr'))}.`;
  }
  const entry = wire('pte');
  if (!(entry & 1n)) return `${table}: the entry ${hex(entry)} is not valid, so there is no such page. This is an exception.`;
  const wanted = wire('data') === 0n ? 'run' : wire('is_store') === 1n ? 'write to' : 'read';
  if (wire('pte_fault') === 1n) return `${table}: the entry ${hex(entry)} does not allow ${MODES[Number(wire('acc_priv'))]} to ${wanted} this address. This is an exception.`;
  if (wire('pte_leaf') === 1n) return `${table}: the entry ${hex(entry)} allows this. In the memory the address is ${hex(inPage(entry, level, wire('vaddr')))}.`;
  return `${table}: the entry ${hex(entry)} leads to the next table, at ${hex(((entry >> 10n) & ((1n << 44n) - 1n)) << 12n)}.`;
}

/** One sentence on what the circuit does in this cycle. */
export function describeCycle({ phase, wire, disassemble, unhandled = false }) {
  const on = (name) => wire(name) === 1n;
  const name = (number) => REGISTERS[Number(number)];
  const destination = () => (wire('rd') === 0n ? 'nowhere, because zero always stays 0' : `to ${name(wire('rd'))}`);
  switch (PHASES[phase]) {
    case 'fetch':
      if (unhandled) return 'Stopped: the program has no handler for the exception. The circuit itself would go on at address 0, where there is no memory.';
      if (on('start_walk')) return `Fetch: the next instruction is at ${hex(wire('pc'))} for ${modeName(wire)}. The page tables have to say where that is in the memory.`;
      if (on('need_walk')) return `Fetch: page tables cannot contain the address ${hex(wire('pc'))}. This is an exception.`;
      if (on('physical') && on('permitted') && on('in_ram')) return `Fetch: the memory reads the instruction at ${hex(wire('addr'))}, which the program knows as ${hex(wire('pc'))}.`;
      if (!on('permitted')) return `Fetch: memory protection does not allow ${modeName(wire)} to run the instruction at ${hex(wire('addr'))}. This is an exception.`;
      if (!on('in_ram')) return `Fetch: there is no memory at ${hex(wire('addr'))}. This is an exception.`;
      return `Fetch: the memory reads the instruction at ${hex(wire('pc'))}.`;
    case 'decode': {
      const word = Number(wire('word'));
      return `Decode: ${hex(word, 8)} means "${disassemble(word)}". The registers ${name((word >>> 15) & 31)} and ${name((word >>> 20) & 31)} are read.`;
    }
    case 'execute': {
      const at = hex(wire('addr'));
      if (on('start_walk')) return `Execute: the program wants to ${on('is_store') ? 'write to' : 'read'} its address ${hex(wire('vaddr'))}. The page tables have to say where that is in the memory.`;
      if (on('trap')) return `Execute: this is an exception. ${on('mem_fault') ? `${refusal(wire)} ` : ''}The instruction changes nothing, and the next cycle prepares the handler.`;
      if (on('is_mret') || on('is_sret')) return `Execute: back from the exception. The program goes on at ${hex(wire('npc'))}.`;
      if (on('is_csr')) {
        const csr = csrName(Number(wire('csr_no')));
        return `Execute: the value ${hex(wire('csr_rd'))} of ${csr} goes ${destination()}${on('csr_writes') ? `, and ${hex(wire('csr_new'))} is written to ${csr}` : ''}.`;
      }
      if (on('is_wfi')) return 'Execute: wfi stops the processor.';
      if (on('is_fence')) return 'Execute: a fence has nothing to do here, because the memory is always in order.';
      if (on('uart_we')) return `Execute: the byte ${hex(wire('uart_data'), 2)} goes to the output.`;
      if (on('md_start')) return 'Execute: the unit for multiplication and division takes the absolute values of both numbers. 64 rounds with one bit each follow.';
      if (on('is_store')) return on('store') ? `Execute: ${count(Number(wire('size')) + 1)} byte${on('is_byte') ? '' : 's'} of ${hex(wire('b'))} go to address ${at}.` : `Execute: the store to ${at} has no effect.`;
      if (on('start_load')) return `Execute: the address is ${at}. The memory starts to read there.`;
      if (on('is_branch')) return on('taken') ? `Execute: the condition holds. The program goes on at ${hex(wire('target'))}.` : 'Execute: the condition does not hold. The program goes on with the next instruction.';
      if (on('jump')) return `Execute: jump to ${hex(wire('target'))}. The address after this instruction goes ${destination()}.`;
      return `Execute: the result ${hex(wire('result'))} goes ${destination()}.`;
    }
    case 'memory':
      return `Memory: the loaded value ${hex(wire('loaded'))} goes ${destination()}.`;
    case 'multiply or divide': {
      const round = `Round ${65 - Number(wire('cnt'))} of 64`;
      if (on('md_done')) return `Last cycle: the result ${hex(wire('md_val'))}, with its sign, goes ${destination()}.`;
      if (wire('f3') & 4n) return on('md_fits') ? `${round}: the divisor ${hex(wire('b'))} fits into ${hex(wire('md_rest'))} and is subtracted. The next bit of the quotient is 1.` : `${round}: the divisor ${hex(wire('b'))} does not fit into ${hex(wire('md_rest'))}. The next bit of the quotient is 0.`;
      return `${round}: the lowest bit of a is ${wire('a') & 1n}, so ${wire('a') & 1n ? hex(wire('b')) : 'nothing'} is added to hi. Then hi and a move one place to the right.`;
    }
    case 'halted':
      return 'The program has ended with wfi.';
    case 'exception':
      return `Exception: cause ${wire('cause')} (${CAUSES[Number(wire('cause'))]}) goes to mcause, ${hex(wire('tval'))} to mtval and ${hex(wire('pc'))} to mepc. The handler starts at the address in mtvec, ${hex(wire('mtvec') & ~3n)}.`;
    case 'page table: read':
      return describeWalk(wire, false);
    default:
      return describeWalk(wire, true);
  }
}

function drawCircuit() {
  const root = svg('svg', { viewBox: '0 20 960 456', class: 'cr-svg', role: 'img', 'aria-label': 'Drawing of the processor with the values of this clock cycle' });
  const defs = svg('defs');
  for (const kind of ['off', 'on']) {
    const marker = svg('marker', { id: `cr-arrow-${kind}`, viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 8, markerHeight: 8, markerUnits: 'userSpaceOnUse', orient: 'auto' });
    marker.append(svg('path', { d: 'M0 0.5L8 4L0 7.5Z', class: `cr-arrow-${kind}` }));
    defs.append(marker);
  }
  root.append(defs);
  const connections = {};
  for (const [key, d] of Object.entries(CONNECTIONS)) root.append((connections[key] = svg('path', { d, class: 'cr-wire', 'data-wire': key })));
  const boxes = {};
  for (const [key, box] of Object.entries(BOXES)) {
    const group = svg('g', { class: 'cr-box', 'data-box': key });
    group.append(svg('rect', { x: box.x, y: box.y, width: box.w, height: box.h }), svg('text', { x: box.x + 10, y: box.y + 18, class: 'cr-box-title' }, box.title));
    root.append(group);
    boxes[key] = group;
  }
  const values = {};
  const value = (key, box, line, className = 'cr-box-value') => {
    const { x, y } = BOXES[box];
    boxes[box].append((values[key] = svg('text', { x: x + 10, y: y + 18 + 20 * line, class: className })));
  };
  value('pc', 'pc', 1);
  value('phase', 'pc', 2, 'cr-box-note');
  value('next', 'next', 1);
  value('nextNote', 'next', 2, 'cr-box-note');
  for (let i = 0; i < 8; i++) value(`bank${i}`, 'memory', 1.4 + 1.25 * i, 'cr-box-note');
  value('word', 'instruction', 1);
  value('text', 'instruction', 2, 'cr-box-note');
  value('a', 'registers', 1.3);
  value('aNote', 'registers', 2.2, 'cr-box-note');
  value('b', 'registers', 3.7);
  value('bNote', 'registers', 4.6, 'cr-box-note');
  value('result', 'alu', 1.3);
  value('resultNote', 'alu', 2.2, 'cr-box-note');
  value('address', 'alu', 3.7);
  value('addressNote', 'alu', 4.6, 'cr-box-note');
  value('pages', 'pages', 1);
  value('pagesNote', 'pages', 2, 'cr-box-note');
  value('sent', 'output', 1);
  value('sentNote', 'output', 2, 'cr-box-note');
  return { root, connections, boxes, values };
}

function addStylesheet() {
  if (document.getElementById('lab-core-css-link')) return;
  const link = el('link');
  link.id = 'lab-core-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_core.css');
  document.head.append(link);
}

async function load(path, kind = 'arrayBuffer') {
  const response = await fetch(assetUrl(path), { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`${path} could not be loaded (HTTP ${response.status}).`);
  return response[kind]();
}

export async function mountCoreLabPanel(container) {
  addStylesheet();
  const [coreBytes, modelBytes, record] = await Promise.all([load('/core64.wasm'), load('/riscv.wasm'), load('/core64.json', 'json').catch(() => null)]);
  const machine = await createMachine(coreBytes, modelBytes);
  const on = (name) => machine.wire(name) === 1n;

  let speed = 'full';
  let running = false;
  let paused = false;
  let dirty = false;
  let timer = 0;
  let frame = 0;
  let printed = 0;
  let decoder = new TextDecoder();
  let listing = [];
  let flipped = '';
  let fault = '';
  let protectionShown = null;
  let pagesShown = null;
  let system = null; // the example with steps, while its program is loaded
  let done = []; // what each finished step has shown
  let stepStart = null;
  let resolutionMode = false; // true while the 64 KiB resolution checker image is loaded on machine
  let resolutionImage = null;
  let activePreset = RESOLUTION_PRESETS[0];
  let activeSteps = activePreset.steps.map((s) => [...s]);
  let mutation = null; // { stepIndex, field: 'v'|'i'|'j', before, after }
  let inspectedStep = activeSteps.length - 1;
  let resRunSteps = 0; // how many resolution steps Core64 has completed in the current run
  let resRoDiffs = null;
  let resUart = '';
  let resLogKey = '';
  let ksGuess = new Set([0, 7, 12, 15]); // default 8-of-9 assignment illustrating the parity wall

  const card = (title, tipKey) => {
    const section = el('section', 'pn cr-card');
    const head = el('div', 'cr-head');
    head.append(tip(el('h3', 'cr-title', title), tipKey));
    section.append(head);
    return { section, head };
  };

  // Intro: plain friend-friendly explanation first; formal Lean statements stay collapsed below screen 1.
  const intro = card('core64 · RV64IM · M/S/U · PMP · Sv39 · 64 KB RAM · UART TX', 'soc');
  const introActions = el('div', 'cr-row');
  const ksButton = explain(
    button('CHECK KS-18 PROOF', () => {
      selectPreset(RESOLUTION_PRESETS[0]);
      runResolutionOnCore();
      resCard.section.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }, 'cr-main'),
    'Run the 18-ray Kochen–Specker proof on Core64',
    'COMPUTED IN WASM',
    'Loads the exact 76-instruction RV64I resolutionCheckerProg plus the 63-clause KS-18 CNF and 135-step refutation into core64.wasm and riscv.wasm, runs to wfi, and checks UART and read-only DRAM.',
    'Runs the 135-step impossibility proof for 18 quantum directions directly on this processor circuit and checks every step.'
  );
  ksButton.id = 'cr-check-ks18';
  const bootButton = tip(button('BOOT THE OPERATING SYSTEM', () => choose(PROGRAMS.find(({ steps }) => steps)), 'cr-main'), 'boot');
  bootButton.id = 'cr-boot';
  introActions.append(ksButton, bootButton);
  intro.head.append(introActions);

  const introPlain = el(
    'p',
    'cr-intro',
    'Write a RISC-V program, boot a tiny operating system, or hand this 64-bit processor circuit a logic proof and watch every wire tick alongside a separate emulator. To test whether a yes-or-no puzzle truly has no solution, a 76-instruction checker reads each deduction step in order, writes derived lines only into its scratch area, and sends R (refuted) only if the last line reaches an empty contradiction. Break a step (for instance, flip any bit in the KS-18 proof below), ask for a variable past 63, or give it a puzzle that still has an answer, and it stops with F (rejected).'
  );
  const verdictStrip = el('dl', 'cr-verdict');
  for (const [kind, label, copy, tipData] of [
    [
      'is-yes',
      'CIRCUIT MATCHES ITS SPEC',
      'Starting from reset, every instruction of this 64-bit circuit is proved to match our Lean RISC-V model within 75 clock cycles.',
      ['ISA refinement', 'PROVED IN LEAN', 'From reset (s.reg r = core.init r), core64_correct (axioms: propext, Classical.choice, Quot.sound): ∀ RAM, registers, n, Core64 stays in lockstep with runStage3 within n ≤ c ≤ 75·n cycles.', 'Whatever program you feed the circuit, its registers, memory, and output match the instruction-set rulebook.'],
    ],
    [
      'is-yes',
      '64-VAR CHECKER: PROVED',
      'For any puzzle of up to 64 yes/no variables and any proof list, even nonsense, the checker says yes only when no solution exists.',
      ['Resolution checker soundness', 'PROVED IN LEAN', 'PhysProofSystem.ResolutionChecker64.checkResolution64_sound (import Init only, axioms: propext, Classical.choice, Quot.sound): checkResolution64 formula steps = true → ¬ FormulaSat formula.', 'Even if someone feeds garbage steps, out-of-range indices, or tautologies, a passing verdict guarantees the puzzle is impossible.'],
    ],
    [
      'is-yes',
      'CORE64 CHECKER: PROVED',
      'From reset with the 76-instruction checker at 0x80000000 (any GPRs/DRAM), emitting R proves the RAM formula is UNSAT (1–512 clauses, ≤ 1,024 steps) and RO DRAM never changes; KS-18 (135 steps) and controls are proved.',
      [
        'Machine-code checker on Core64',
        'PROVED IN LEAN',
        'PhysProofSystem.ResolutionCore64 (import PhysProofSoC.Core64Correct + PhysProofSystem.ResolutionChecker64; zero Mathlib; axioms = {propext, Classical.choice, Quot.sound}; 0 sorry, 0 escape hatches) proves resolutionCore64_uart_refuted_implies_unsat, resolutionCore64_bounded_steps_uart_refuted_implies_unsat, and resolutionCore64_ks18_refutation_and_controls. Browser runs execute core64.wasm ∥ riscv.wasm (computed in browser Wasm, not a formal kernel proof).',
        'If Core64 starts from hardware reset with the 76-instruction RV64I (+ wfi) checker at 0x80000000 and arbitrary initial registers and DRAM, emitting UART R (0x52) implies the decoded RAM formula is unsatisfiable, checkResolution64 = true with valid header bounds (1–512 clauses, ≤ 1,024 steps), and every DRAM byte outside WORK_BASE stays unchanged at every cycle; the 63-clause, 135-step KS-18 refutation and spoiled-pivot/SAT/OOB/v=64 controls (UART F) are proved too. Browser runs below are computed in browser Wasm, not a formal kernel proof.',
      ],
    ],
    [
      'is-warn',
      'BROWSER RUNS ARE COMPUTED',
      'Runs on this page execute compiled Verilog and a Rust emulator in browser WebAssembly (not a formal kernel proof); no physical chip was fabricated.',
      ['Browser execution scope', 'COMPUTED IN WASM', 'core64.wasm is compiled from printed Verilog via Yosys and clang (unverified toolchain) and cross-checked against riscv.wasm in your browser. Browser runs are computed in browser Wasm, not formal kernel proofs.', 'Watching the circuit run here checks the compiled model live, but a browser run is a test computed in browser Wasm, not a formal kernel proof or a silicon chip.'],
    ],
  ]) {
    const item = el('div', 'cr-vitem');
    const dt = explain(el('dt', kind, label), ...tipData);
    dt.tabIndex = 0;
    item.append(dt, el('dd', '', copy));
    verdictStrip.append(item);
  }

  const theoremBox = el('details', 'cr-theorems');
  theoremBox.id = 'cr-theorems';
  theoremBox.append(el('summary', 'cr-theorems-summary', 'FORMAL LEAN STATEMENTS & AXIOMS'));
  const statement = (key, text) => tip(el('p', 'fx-t cr-fx', text), key);
  theoremBox.append(
    statement('correct', 'core64_correct : (∀ {w} (r : R w), s.reg r = core.init r) → ∀ n, ∃ c, n ≤ c ∧ c ≤ 75 * n ∧ Sync (core.run c s) (runStage3 n (modelOf s)) ∧ (runStage3 n (modelOf s)).uartTx = sent c s'),
    statement('boots', 'baseline_boots : Loaded s bootStage3BaselineRom domAPayload domBPayload → ∃ c, c ≤ 75 * STAGE3_FUEL ∧ ∀ d, c ≤ d → Booted s d'),
    explain(
      el('p', 'fx-t cr-fx', 'checkResolution64_sound : checkResolution64 formula steps = true → ¬ FormulaSat formula ∧ ∀ α : BitVec 64, ∃ c ∈ formula, ¬ ClauseSat α c'),
      'checkResolution64_sound',
      'PROVED IN LEAN (ZERO-MATHLIB)',
      'PhysProofSystem.ResolutionChecker64.checkResolution64_sound (import Init only; axioms = {propext, Classical.choice, Quot.sound} from Init BitVec definitions; 0 sorry). Paired with resolutionChecker64_controls.',
      'Proved theorem for the 64-variable bitmask resolution checker: accepting any step list guarantees no truth assignment satisfies the formula.'
    ),
    explain(
      el('p', 'fx-t cr-fx', 'PhysProofSystem.ResolutionCore64.resolutionCore64_uart_refuted_implies_unsat : Core64ResolutionReset s → UART_REFUTED_BYTE ∈ sent T s → ¬ FormulaSat (decodeFormula64FromMem (ramByte s)) ∧ checkResolution64 ... = true ∧ 1 ≤ numClauses ≤ 512 ∧ numSteps ≤ 1024 ∧ (∀ d a, inDram a = true → inWorkRegion a = false → ramByte (core.run d s) a = ramByte s a)'),
      'PhysProofSystem.ResolutionCore64.resolutionCore64_uart_refuted_implies_unsat',
      'PROVED IN LEAN (ZERO-MATHLIB)',
      'Proved in PhysProofSystem.ResolutionCore64 (import PhysProofSoC.Core64Correct + PhysProofSystem.ResolutionChecker64; zero Mathlib; axioms = {propext, Classical.choice, Quot.sound}; 0 sorry, 0 escape hatches). From Core64 hardware reset with the 76-instruction RV64I (+ wfi) resolutionCheckerProg at 0x80000000 and arbitrary initial GPRs/DRAM, emitting UART R (0x52) at any cycle horizon T implies the decoded RAM formula is UNSAT, checkResolution64 = true with valid header bounds (1 ≤ numClauses ≤ 512, numSteps ≤ 1024), and every DRAM byte outside WORK_BASE (0x80004000..0x80007FFF) stays unchanged at every cycle.',
      'If Core64 starts from hardware reset with the 76-instruction checker loaded at 0x80000000 (any initial registers or DRAM), emitting UART R guarantees the decoded RAM formula has no solution, checkResolution64 accepted it within 1–512 clauses and ≤ 1,024 steps, and no read-only DRAM byte ever changed.'
    ),
    explain(
      el('p', 'fx-t cr-fx', 'PhysProofSystem.ResolutionCore64.resolutionCore64_bounded_steps_uart_refuted_implies_unsat : Core64ResolutionReset s → bound ≤ 1024 → numSteps ≤ bound → (∃ c ≤ 75 * (32 + 39 * bound), ∀ d ≥ c, halted ∧ ((1 ≤ numClauses ≤ 512 ∧ checkResolution64 = true) → sent = [\'R\'] ∧ ¬ FormulaSat formula) ∧ (otherwise → sent = [\'F\'] ∧ ∀ t, \'R\' ∉ sent t)) ∧ (FormulaSat → ∀ t, \'R\' ∉ sent t) ∧ RO DRAM unchanged ∀ d'),
      'PhysProofSystem.ResolutionCore64.resolutionCore64_bounded_steps_uart_refuted_implies_unsat',
      'PROVED IN LEAN (ZERO-MATHLIB)',
      'Proved in PhysProofSystem.ResolutionCore64 (import PhysProofSoC.Core64Correct + PhysProofSystem.ResolutionChecker64; zero Mathlib; axioms = {propext, Classical.choice, Quot.sound}; 0 sorry, 0 escape hatches). Assuming Core64 starts from reset with resolutionCheckerProg at 0x80000000 and numSteps ≤ bound ≤ 1024, Core64 halts within 75 · (32 + 39 · bound) cycles with UART R iff 1 ≤ numClauses ≤ 512 and checkResolution64 = true (else UART F, never R), never emits R on any SAT formula, and preserves all DRAM outside WORK_BASE at every cycle.',
      'Assuming Core64 starts from reset with the checker at 0x80000000 and at most bound ≤ 1,024 proof steps, it halts within 75 × (32 + 39 × bound) cycles, printing R if and only if header bounds (1–512 clauses) and the checker succeed (else F), never printing R on any solvable formula, and leaving read-only RAM untouched.'
    ),
    explain(
      el('p', 'fx-t cr-fx', 'PhysProofSystem.ResolutionCore64.resolutionCore64_ks18_refutation_and_controls (r0 bg) : ks18Formula (63 clauses) ∧ ks18Proof (135 steps) → halted with [\'R\'] in ≤ 75 * (32 + 39 * 135) cycles ∧ ¬ ∃ α, IsKs18Coloring α; spoiled-pivot, SAT (∀ reset states), OOB i = 3, and v = 64 controls halt with [\'F\'], never emit \'R\', and preserve RO DRAM'),
      'PhysProofSystem.ResolutionCore64.resolutionCore64_ks18_refutation_and_controls',
      'PROVED IN LEAN (ZERO-MATHLIB)',
      'Proved in PhysProofSystem.ResolutionCore64 (import PhysProofSoC.Core64Correct + PhysProofSystem.ResolutionChecker64; zero Mathlib; axioms = {propext, Classical.choice, Quot.sound}; 0 sorry, 0 escape hatches) for arbitrary initial GPRs r0 and background DRAM bg. Proves the 63-clause, 135-step KS-18 refutation halts with UART R and four negative controls (1-bit spoiled final pivot, SAT formula + missing negative pivot, out-of-bounds index i = 3, and pivot v = 64) halt with UART F (0x46) while preserving read-only DRAM at every cycle.',
      'For any starting registers and background RAM, Core64 is proved to accept the 63-clause, 135-step KS-18 refutation with R and reject the spoiled-pivot, satisfiable, out-of-bounds, and v = 64 controls with F without modifying read-only RAM.'
    ),
    tip(el('p', 'cr-note', 'All proved theorems above use axioms = {propext, Classical.choice, Quot.sound} (0 custom axioms, 0 sorry, 0 escape hatches; zero Mathlib in ResolutionChecker64 and ResolutionCore64). Browser runs below execute core64.wasm ∥ riscv.wasm (computed in browser Wasm, not a formal kernel proof).'), 'axioms')
  );
  intro.section.append(introPlain, verdictStrip, theoremBox);

  // 64-variable resolution proof checker running on Core64
  const resCard = { section: el('section', 'pn cr-card cr-res'), head: el('div', 'cr-head') };
  resCard.section.id = 'cr-res-card';
  resCard.head.append(
    explain(
      el('h3', 'cr-title', '64-VARIABLE RESOLUTION PROOF CHECKER · RV64I ON CORE64'),
      '64-variable resolution proof checker',
      'COMPUTED IN WASM',
      'Runs the exact 76-instruction resolutionCheckerProg from ResolutionCore64.lean directly on core64.wasm lockstep with riscv.wasm. Every preset matches a fixture in ResolutionChecker64.lean or ResolutionCore64.lean.',
      'Load a logic puzzle and its step-by-step refutation into this processor’s 64 KB memory, spoil any single bit, and watch whether the circuit prints R (refuted) or F (rejected).'
    ),
    explain(
      el('span', 'cr-res-badge', 'COMPUTED IN WASM · CORE64 ∥ RISCV'),
      'Browser execution provenance',
      'TESTED, NOT PROVED',
      'core64.wasm (compiled Verilog) and riscv.wasm (Rust emulator) execute the 76-instruction checker live in your browser. Browser runs are computed in browser Wasm (not a formal kernel proof) and verify the compiled artifact experimentally.',
      'Computed live in browser WebAssembly (not a formal kernel proof) by running the compiled circuit and emulator side by side.'
    )
  );
  resCard.section.append(resCard.head);

  const resPresetRow = el('div', 'cr-row');
  resPresetRow.id = 'cr-res-presets';
  const resPresetButtons = new Map();
  for (const preset of RESOLUTION_PRESETS) {
    const chip = button(preset.label, () => selectPreset(preset), 'cr-res-chip');
    chip.dataset.preset = preset.key;
    resPresetButtons.set(preset.key, chip);
    resPresetRow.append(chip);
  }
  const resPresetNote = el('p', 'cr-note');
  resPresetNote.id = 'cr-res-note';

  const resActionBar = el('div', 'cr-res-controls');
  const resRunBtn = button('RUN ON CORE64', runResolutionOnCore, 'cr-main');
  resRunBtn.id = 'cr-res-run';
  const resStepBtn = button('STEP 1 PROOF STEP', stepResolutionOnCore);
  resStepBtn.id = 'cr-res-step';
  const resResetBtn = button('RESET CHECKER', () => resetResolutionState(false));
  resResetBtn.id = 'cr-res-reset';

  const resStepPick = el('select', 'cr-select');
  resStepPick.id = 'cr-res-step-pick';
  resStepPick.setAttribute('aria-label', 'Resolution step to inspect or mutate');
  resStepPick.addEventListener('change', () => {
    inspectedStep = Number(resStepPick.value);
    drawResolution();
  });
  const resFieldPick = el('select', 'cr-select');
  resFieldPick.id = 'cr-res-field-pick';
  resFieldPick.setAttribute('aria-label', 'Step field to bit-flip');
  for (const [val, text] of [['v', 'pivot v'], ['i', 'parent i'], ['j', 'parent j']]) {
    const opt = el('option', '', text);
    opt.value = val;
    resFieldPick.append(opt);
  }
  const resSpoilBtn = button('FLIP BIT 0 & RUN', spoilAndRunResolution, 'cr-fault');
  resSpoilBtn.id = 'cr-res-spoil';
  const resRestoreBtn = button('RESTORE PROOF', () => {
    mutation = null;
    activeSteps = activePreset.steps.map((s) => [...s]);
    resetResolutionState(false);
  });
  resRestoreBtn.id = 'cr-res-restore';

  const resMutateGroup = el('div', 'cr-row cr-res-mutate');
  resMutateGroup.append(el('span', 'cr-res-lbl', 'SPOIL:'), resStepPick, resFieldPick, resSpoilBtn, resRestoreBtn);
  const resPrimaryGroup = el('div', 'cr-row');
  resPrimaryGroup.append(resRunBtn, resStepBtn, resResetBtn);
  resActionBar.append(resPrimaryGroup, resMutateGroup);

  const resVerdict = el('div', 'cr-status');
  resVerdict.id = 'cr-res-verdict';
  const resVerdictTitle = el('div', 'cr-status-title');
  const resVerdictText = el('div', 'cr-status-text');
  const resVerdictCounts = el('div', 'cr-counts');
  resVerdict.append(resVerdictTitle, resVerdictText, resVerdictCounts);
  resVerdictText.setAttribute('aria-live', 'polite');

  // 64 KiB physical DRAM layout strip (responsive CSS grid: 6 cols desktop -> 3x2 tablet -> 2x3 phone; zero inline CSS)
  const memWrap = el('div', 'cr-res-mem');
  const memGrid = el('div', 'cr-mem-grid');
  const MEM_SEGMENTS = [
    { key: 'prog', name: 'PROG · 4 KB', addr: '0x80000000', tag: 'RO', cls: 'is-ro' },
    { key: 'hdr', name: 'HEADER · 4 KB', addr: '0x80001000', tag: 'RO', cls: 'is-ro' },
    { key: 'formula', name: 'FORMULA · 8 KB', addr: '0x80002000', tag: 'RO', cls: 'is-ro' },
    { key: 'work', name: 'WORK · 16 KB', addr: '0x80004000', tag: 'RW', cls: 'is-rw' },
    { key: 'proof', name: 'PROOF · 24 KB', addr: '0x80008000', tag: 'RO', cls: 'is-ro' },
    { key: 'spare', name: 'SPARE · 8 KB', addr: '0x8000E000', tag: 'RO', cls: 'is-ro' },
  ];
  let workFillRect = null;
  for (const seg of MEM_SEGMENTS) {
    const cell = el('div', `cr-mem-cell ${seg.cls}`);
    const top = el('div', 'cr-mem-top');
    top.append(el('span', 'cr-mem-name', seg.name), el('span', 'cr-mem-tag', seg.tag));
    cell.append(top, el('div', 'cr-mem-addr', seg.addr));
    if (seg.key === 'work') {
      const bar = svg('svg', { viewBox: '0 0 100 4', preserveAspectRatio: 'none', class: 'cr-work-bar', 'aria-hidden': 'true' });
      bar.append(svg('rect', { x: 0, y: 0, width: 100, height: 4, class: 'cr-work-track' }));
      workFillRect = svg('rect', { x: 0, y: 0, width: 0, height: 4, class: 'cr-work-fill' });
      bar.append(workFillRect);
      cell.append(bar);
    }
    memGrid.append(cell);
  }
  const memCaption = el('div', 'cr-note cr-mem-caption');
  memCaption.id = 'cr-res-mem-caption';
  memWrap.append(memGrid, memCaption);

  // Two-column resolution workbench: Left = KS-18 18-ray / 9-tetrad try-it OR formula clauses; Right = step inspector & log
  const resWorkbench = el('div', 'cr-pair');
  const resLeft = el('div', 'cr-res-pane');
  resLeft.id = 'cr-res-puzzle';
  const resRight = el('div', 'cr-res-pane');
  resRight.id = 'cr-res-inspector';
  resWorkbench.append(resLeft, resRight);

  // KS-18 interactive sub-elements (shown when activePreset.isKs18)
  const ksBox = el('div', 'cr-ks-box');
  const ksHead = el('div', 'cr-res-subhead');
  const ksTitle = el('div', 'lab-t', '18-RAY KOCHEN–SPECKER PUZZLE · TRY TO COLOR ALL 9 TETRADS');
  const ksBtns = el('div', 'cr-row');
  const ksEightBtn = button('TRY 8-OF-9', () => {
    ksGuess = new Set([0, 7, 12, 15]);
    drawResolution();
  });
  ksEightBtn.id = 'cr-ks-eight';
  const ksClearBtn = button('CLEAR', () => {
    ksGuess = new Set();
    drawResolution();
  });
  ksClearBtn.id = 'cr-ks-clear';
  ksBtns.append(ksEightBtn, ksClearBtn);
  ksHead.append(ksTitle, ksBtns);
  const ksParity = el('div', 'cr-ks-parity');
  ksParity.id = 'cr-ks-parity';
  const ksRayGrid = el('div', 'cr-ks-rays');
  const ksRayBtns = KS18_RAYS.map((vec, idx) => {
    const inTetrads = KS18_TETRADS.map((t, ti) => (t.includes(idx) ? `T${ti}` : '')).filter(Boolean).join(', ');
    const btn = explain(
      el('button', 'cr-ks-ray', `r${idx}: 0`),
      `Ray r${idx} = (${vec.join(', ')})`,
      'KS-18 DIRECTION IN R⁴',
      `Cabello18.rayInt ${idx} = (${vec.join(', ')}), squared norm ${vec.reduce((a, b) => a + b * b, 0)}, appears in exactly two tetrads: ${inTetrads}.`,
      `Direction #${idx} in four dimensions. It sits in ${inTetrads}, so toggling it flips the count in two quadruples at once.`
    );
    btn.type = 'button';
    btn.addEventListener('click', () => {
      if (ksGuess.has(idx)) ksGuess.delete(idx);
      else ksGuess.add(idx);
      drawResolution();
    });
    btn.dataset.ray = String(idx);
    ksRayGrid.append(btn);
    return btn;
  });
  const ksTetradGrid = el('div', 'cr-ks-tetrads');
  const ksTetradRows = KS18_TETRADS.map((t, ti) => {
    const row = el('div', 'cr-ks-tetrad');
    const name = el('span', 'cr-ks-tname', `T${ti}`);
    const rays = el('span', 'cr-ks-trays', `{${t.map((r) => `r${r}`).join(',')}}`);
    const badge = el('span', 'cr-ks-tbadge');
    row.append(name, rays, badge);
    ksTetradGrid.append(row);
    return { row, rays: t, badge };
  });
  ksBox.append(ksHead, ksParity, ksRayGrid, ksTetradGrid);

  // Generic formula clause table (shown for non-KS-18 presets)
  const clauseBox = el('div', 'cr-clause-box');
  clauseBox.append(el('div', 'lab-t', 'INPUT FORMULA CLAUSES · FORMULA_BASE (0x80002000)'));
  const clauseList = el('div', 'cr-clause-list');
  clauseBox.append(clauseList);
  resLeft.append(ksBox, clauseBox);

  // Right pane: Inspected step detail + scrollable resolution log
  const stepDetailHead = el('div', 'lab-t', 'RESOLUTION STEP INSPECTOR');
  const stepDetail = el('div', 'cr-res-detail');
  stepDetail.id = 'cr-res-detail';
  const stepLogHead = el('div', 'lab-t', 'PROOF CERTIFICATE STEPS · PROOF_BASE (0x80008000)');
  const stepLog = el('div', 'cr-res-log');
  stepLog.id = 'cr-res-log';
  resRight.append(stepDetailHead, stepDetail, stepLogHead, stepLog);

  resCard.section.append(resPresetRow, resPresetNote, resActionBar, resVerdict, memWrap, resWorkbench);

  // Program
  const program = card('PROGRAM · RV64IM ASSEMBLY', 'program');
  const examples = el('div', 'cr-row');
  const exampleButtons = new Map();
  for (const example of PROGRAMS) {
    const chip = button(example.label, () => choose(example), 'cr-chip');
    exampleButtons.set(example.key, chip);
    examples.append(chip);
  }
  const editor = el('textarea', 'cr-editor');
  editor.id = 'cr-editor';
  editor.spellcheck = false;
  editor.autocapitalize = 'off';
  editor.setAttribute('autocorrect', 'off');
  editor.setAttribute('aria-label', 'Program in RISC-V assembly language');
  editor.addEventListener('input', () => {
    stop();
    resolutionMode = false;
    dirty = true;
    for (const chip of exampleButtons.values()) chip.classList.remove('active');
    check();
    drawControls();
  });
  const errors = el('ul', 'cr-errors');
  errors.id = 'cr-errors';
  errors.setAttribute('aria-live', 'polite');
  program.section.append(examples, editor, errors);

  // Controls, state and output
  const run = card('CIRCUIT ∥ EMULATOR, LOCKSTEP', 'lockstep');
  const runButton = button('RUN', () => (running ? stop() : start()), 'cr-main');
  runButton.id = 'cr-run';
  const cycleButton = button('ONE CYCLE', () => step('cycle'));
  tip(cycleButton, 'cycle').id = 'cr-cycle';
  const instructionButton = button('ONE INSTRUCTION', () => step('instruction'));
  tip(instructionButton, 'instruction').id = 'cr-instruction';
  const resetButton = button('RESET', () => reload());
  resetButton.id = 'cr-reset';
  const flipButton = button('FLIP A BIT', flip, 'cr-fault');
  flipButton.id = 'cr-flip';
  tip(flipButton, 'flip');
  const controls = el('div', 'cr-row');
  controls.append(runButton, cycleButton, instructionButton, resetButton, flipButton);
  const speeds = el('div', 'cr-row');
  speeds.setAttribute('role', 'group');
  speeds.setAttribute('aria-label', 'Speed');
  const speedButtons = SPEEDS.map(({ key, label }) => {
    const chip = button(label, () => {
      speed = key;
      drawControls();
      if (running) schedule();
    }, 'cr-chip');
    speeds.append(chip);
    return [key, chip];
  });
  const status = el('div', 'cr-status');
  status.id = 'cr-status';
  const statusTitle = el('div', 'cr-status-title');
  const statusText = el('div', 'cr-status-text');
  const counts = el('div', 'cr-counts');
  status.append(statusTitle, statusText, counts);
  statusText.setAttribute('aria-live', 'polite');
  const output = el('pre', 'cr-output');
  output.id = 'cr-output';
  output.tabIndex = 0;
  output.setAttribute('aria-label', 'Output of the program');
  run.section.append(controls, speeds, status, tip(el('div', 'lab-t', 'UART TX · 0x10000000'), 'uart'), output);

  // The boot, step by step
  const boot = card('BOOT TRACE · STAGE-3 KERNEL · DOMAINS A, B', 'boot');
  boot.section.id = 'cr-steps';
  const nextButton = button('NEXT STEP', nextStep, 'cr-main');
  nextButton.id = 'cr-next';
  boot.head.append(nextButton);
  const stepList = el('ol', 'cr-step-list');
  const stepItems = PROGRAMS.find(({ steps }) => steps).steps.map(({ title, text }, i) => {
    const item = tip(el('li', 'cr-step'), `step${i + 1}`);
    const shown = el('div', 'cr-step-shown');
    const cost = el('span', 'cr-step-cost');
    const head = el('div', 'cr-step-title');
    head.append(el('span', '', `${i + 1} · ${title}`), cost);
    item.append(head, el('p', 'cr-step-text', text), shown);
    stepList.append(item);
    return { item, cost, shown };
  });
  const reach = el('table', 't-t cr-reach');
  reach.id = 'cr-reach';
  const reachHead = el('tr');
  for (const text of ['PA', ...SYSTEM_PROGRAMS.map(([name, satp]) => `${name} · satp ${hex(satp)}`)]) reachHead.append(Object.assign(el('th', '', text), { scope: 'col' }));
  const reachRows = SYSTEM_MEMORY.map(([address, name]) => {
    const row = el('tr');
    const first = el('th');
    first.scope = 'row';
    first.append(el('span', '', name), el('span', 'cr-reach-address', hex(address)));
    const cells = SYSTEM_PROGRAMS.map(() => el('td'));
    row.append(first, ...cells);
    return { row, address, cells };
  });
  const reachBody = el('tbody');
  reachBody.append(...reachRows.map(({ row }) => row));
  const reachTop = el('thead');
  reachTop.append(reachHead);
  reach.append(reachTop, reachBody);
  const side = el('div', 'cr-side');
  const stepOutput = el('pre', 'cr-step-output');
  stepOutput.id = 'cr-step-output';
  side.append(tip(el('div', 'lab-t', 'REACH(U) = Sv39(satp) ∩ PMP · CELL = VA: RIGHTS'), 'reach'), reach, tip(el('div', 'lab-t', 'UART TX'), 'uart'), stepOutput);
  const bootBody = el('div', 'cr-pair');
  bootBody.append(stepList, side);
  boot.section.append(bootBody);

  // Circuit
  const circuit = card('DATAPATH, CYCLE t', 'datapath');
  const phases = el('ol', 'cr-phases');
  const phaseItems = Object.entries(PHASE_LABELS).map(([phase, label]) => ({ phase: Number(phase), item: el('li', 'cr-phase', label) }));
  phases.append(...phaseItems.map(({ item }) => item));
  circuit.head.append(phases);
  const sentence = el('p', 'cr-sentence');
  sentence.id = 'cr-sentence';
  const drawing = drawCircuit();
  const canvas = el('div', 'cr-canvas');
  canvas.append(drawing.root);
  circuit.section.append(sentence, canvas);

  // Registers, trap state and listing
  const registerCell = (grid, name) => {
    const cell = el('div', 'cr-register');
    const label = el('span', 'cr-register-name', name);
    const value = el('span', 'cr-register-value', '0');
    cell.append(label, value);
    grid.append(cell);
    return { cell, label, value, last: 0n };
  };
  const registers = card('x0..x31', 'gpr');
  const registerGrid = el('div', 'cr-registers cr-gpr');
  const registerCells = REGISTERS.map((name, i) => {
    const register = registerCell(registerGrid, name);
    register.label.dataset.x = `x${i}`;
    return register;
  });
  registers.section.append(registerGrid);

  const traps = card('TRAP STATE', 'trap');
  const trapNow = el('p', 'cr-trap');
  trapNow.id = 'cr-trap';
  const controlGrid = el('div', 'cr-registers');
  controlGrid.id = 'cr-control';
  const controlCells = SHOWN_CSRS.map((name) => {
    const register = registerCell(controlGrid, name);
    tip(register.cell, name);
    return { ...register, index: CSRS.indexOf(name) };
  });
  const protection = el('div', 'cr-protection');
  protection.id = 'cr-protection';
  const pages = el('div', 'cr-protection');
  pages.id = 'cr-pages';
  traps.section.append(trapNow, el('p', 'fx-t', 'trap: mepc ← pc, mcause ← cause, mtval ← tval, priv ← M, pc ← mtvec & ~3'), controlGrid, tip(el('div', 'lab-t', 'PMP · pmpaddr0..7 · RIGHTS IN S, U'), 'pmp'), protection, tip(el('div', 'lab-t', 'Sv39 LEAVES · VA → PA'), 'sv39'), pages);

  const instructions = card('IMEM · ADDRESS, WORD, DISASSEMBLY', 'imem');
  const table = el('table', 'cr-listing');
  const body = el('tbody');
  const listingRows = Array.from({ length: LISTING_ROWS }, () => {
    const row = el('tr');
    const cells = [el('td'), el('td'), el('td')];
    row.append(...cells);
    body.append(row);
    return { row, cells };
  });
  table.append(body);
  instructions.section.append(table);

  // All wires
  const wires = el('details', 'pn cr-card cr-wires');
  const summary = tip(el('summary', 'cr-title', `NETLIST · ${count(machine.wires.length)} WIRES AND REGISTERS · pp_rv64im_core.v`), 'netlist');
  const filter = el('input', 'cr-filter');
  filter.type = 'search';
  filter.placeholder = 'Name';
  filter.setAttribute('aria-label', 'Show only wires whose name contains this');
  const wireGrid = el('div', 'cr-wire-grid');
  const wireCells = machine.wires.map(({ name, width }) => {
    const cell = el('div', 'cr-wire-cell');
    const value = el('span', 'cr-wire-value');
    cell.append(el('span', 'cr-wire-name', width === 1 ? name : `${name}[${width}]`), value);
    wireGrid.append(cell);
    return { name, width, cell, value };
  });
  filter.addEventListener('input', () => {
    const wanted = filter.value.trim().toLowerCase();
    for (const { name, cell } of wireCells) cell.hidden = !name.includes(wanted);
  });
  wires.addEventListener('toggle', drawWires);
  wires.append(summary, filter, wireGrid);

  // What is known
  const claims = card('PROVED / MEASURED / OPEN', 'claims');
  const compared = record?.compared;
  const ledger = el('table', 't-t cr-claims');
  const ledgerHead = el('thead');
  const ledgerTop = el('tr');
  for (const text of ['STATUS', 'PROPERTY', 'STATEMENT', 'BOUND / VALUE', 'SOURCE']) ledgerTop.append(Object.assign(el('th', '', text), { scope: 'col' }));
  ledgerHead.append(ledgerTop);
  const ledgerBody = el('tbody');
  const claim = (status, property, text, bound, source) => {
    const row = el('tr');
    row.append(el('td', `cr-${status.toLowerCase()}`, status), el('td', 'cr-property', property), el('td', '', text), el('td', '', bound), el('td', 'cr-source', source));
    ledgerBody.append(row);
  };
  claim('PROVED', 'ISA refinement', '∀ RAM, registers, n: pc, x0..x31, RAM, CSRs, mode and UART after n instructions equal those of stepStage3. Traps and handler, M/S/U, PMP, Sv39 included', 'n ≤ c ≤ 75 · n cycles', 'core64_correct');
  claim('PROVED', 'Boot', 'RAM = kernel ‖ A ‖ B ‖ 0, x = 0: UART = IPC_MAC_REJ_MMU_OK, wfi, stable for all later cycles; mcause = load access fault of B on the vault, canary unchanged. This image only', 'c ≤ 26,625 cycles; 1,625 here', 'baseline_boots');
  claim('PROVED', 'Kernel calls', 'send, check and every refused call return as specified ∀ caller registers and memory, on the RISC-V model, for the shorter kernel. The verdict of check is in the next row. k₁, k₂ are in the image', MISSING, 'Stage3Sv39Ipc.lean');
  claim('PROVED', 'Verdict of check', 'on the same model and kernel, while the vault holds m with its tag: check confirms m′ to B if and only if m′ ≡ m mod (2⁶¹ − 1). So the tag does not show every change: for m = 1 the kernel also confirms 2⁶¹. A kernel that confirms only m is proved, but is not the one on this page', '7 or 8 other 64-bit values per m', 'confirmed_exactly');
  claim('PROVED', 'Isolation of A and B', '∀ code and data of A and B, x = 0, rest of RAM 0, shorter kernel: neither changes the memory of the other or of the kernel; A learns nothing about B, and B only one 64-bit message. A can keep B from ever running. What a program learns is compared at the starts of instructions; timing seen from outside is not covered', 'memory: ∀ cycles', 'CoreIsolation.lean');
  claim('PROVED', 'Constant-time M extension', 'cycles(mul*, div*, rem*) independent of the operands, divisor 0 included; plus the Sv39 walk of the fetch', '68 cycles', 'core_muldiv');
  claim('PROVED', 'Interrupts, larger circuit', 'not the circuit on this page, but one that contains it unchanged: ∀ RAM, registers, n and interrupt signals in each cycle, the state and UART after n steps equal those of stepIrq. Software, timer and external; all go to M-mode. The same kernel boots', 'n ≤ c ≤ 75 · n cycles', 'core64_irq_correct');
  claim('PROVED', 'Programmable timer', 'msip, mtimecmp and mtime in a second circuit around that one', 'n ≤ c ≤ 75 · n cycles', 'core64_clint_correct');
  claim('PROVED', 'Timer ends the turn of A', 'another kernel, on the circuit with the timer, not on this page: ∀ code and data of A and B, any registers and rest of RAM, B always starts, and neither changes the memory of the other. B learns only the message and its tag; A learns nothing about B if the timer expires at the same instruction in both runs. One switch from A to B, none back', 'B starts at c ≤ 1,014,000 cycles', 'core_preempt_anti_starvation');
  claim('PROVED', 'Programs take turns', 'a third kernel, on the circuit with the timer, not on this page: ∀ code and data of A and B, any registers and rest of RAM, any number of switches: pc and x1..x31 come back unchanged, and neither changes the memory of the other. Compared at the n-th instruction that the watched program carries out, for every n that both runs reach, whenever the timer expires: A learns nothing about B. For B, the mailbox must hold the same at each of its instructions; then all else it sees is the same. UART bytes: under the same conditions, all bytes agree while B runs; for A, the records of sent messages agree, and all bytes if B never asks for a check. A program can still show its own secret there: two examples are proved. Elapsed time not compared; k₁, k₂ are public', '8,192 cycles per turn; B starts at c ≤ 1,347,300 cycles', 'CoreRoundRobinIsolation.lean, CoreRoundRobinNoTimer.lean, CoreRoundRobinUart.lean');
  claim('PROVED', 'Printed Verilog', 'the text that Lean prints for this circuit and the two larger ones: read with our own Lean model of a small part of Verilog, it gives the same state after reset and after n cycles. 0 and 1 only, definite start values, reset as a step of its own, right-hand sides without sign. UART bytes are compared on the Lean circuit, not on the output wires', '∀ n cycles', 'core64_verilog_sound');
  claim('PROVED', 'Taking turns, on that Verilog', 'the same about A and B, now stated on the text of the circuit with the timer and read with the same model: A learns nothing about B, and B learns only the mailbox. Both runs get equally far within a stated bound, and B starts even if A loops forever. Compared at instructions, not in elapsed time. That our .v file equals this text is tested, not proved', 'B starts at c ≤ 1,347,300 cycles', 'verilog_roundRobin_A_learns_nothing_no_timer');
  claim('PROVED', '64-var resolution checker', '∀ formula : Array Clause64, ∀ steps : List ResStep64: if checkResolution64 formula steps = true, then ¬ FormulaSat formula and every assignment α : BitVec 64 falsifies at least one clause. Zero-Mathlib (import Init only); axioms = {propext, Classical.choice, Quot.sound}. Bundled controls check unsatFormula3, bit-63 boundary, SAT/empty/tautology non-refutability, OOB indices, v = 64, flipped/swapped/missing pivots, and truncated prefixes', '≤ 64 variables · 0 sorry', 'checkResolution64_sound, resolutionChecker64_controls');
  claim('PROVED', 'KS-18 non-colorability', '18 directions in ℝ⁴ in 9 orthogonal tetrads (each ray in 2 tetrads): every 4-level quantum state\'s Born probabilities sum to 1 per tetrad, yet no noncontextual 0/1 coloring satisfies all 9 tetrads; dropping any 1 tetrad or letting 1 ray flip in 1 tetrad admits a coloring. Axioms = {propext, Classical.choice, Quot.sound}', '18 rays · 9 tetrads · 0 sorry', 'cabello18_no_noncontextual_value_assignment, cabello18_quantum_completeness_and_controls');
  claim('PROVED', 'Resolution checker on Core64', 'From Core64 hardware reset with the 76-instruction RV64I (+ wfi) resolutionCheckerProg at 0x80000000 and arbitrary initial GPRs/DRAM: emitting UART R (0x52) implies the decoded RAM formula is UNSAT, checkResolution64 = true, valid header bounds (1 ≤ numClauses ≤ 512, numSteps ≤ 1024), and every DRAM byte outside WORK_BASE (0x80004000..0x80007FFF) is unchanged at every cycle; assuming numSteps ≤ bound ≤ 1024, Core64 halts within 75 · (32 + 39 · bound) cycles with R iff 1 ≤ numClauses ≤ 512 and checkResolution64 = true (else F, never R, and never R on any SAT formula); for all initial GPRs and background DRAM, the 63-clause, 135-step KS-18 refutation halts with R while the spoiled-pivot, SAT, OOB (i = 3), and v = 64 controls halt with F (0x46). Imports PhysProofSoC.Core64Correct + PhysProofSystem.ResolutionChecker64 (zero Mathlib); axioms = {propext, Classical.choice, Quot.sound}, 0 sorry, 0 escape hatches', '76 insns · ≤ 512 clauses · ≤ 1,024 steps · 0 sorry', 'PhysProofSystem.ResolutionCore64.resolutionCore64_uart_refuted_implies_unsat, resolutionCore64_bounded_steps_uart_refuted_implies_unsat, resolutionCore64_ks18_refutation_and_controls');
  claim('MEASURED', 'CPI', 'most other instructions; + 3, 5 or 7 per translated address (3-level walk, no TLB)', '3 cycles', 'core64.wasm');
  claim('MEASURED', 'Area, ECP5', 'synthesis only', '≈ 18,300 LUT4 · 1,760 FF', 'Yosys 0.33');
  claim('TESTED', 'KS-18 & guards in browser Wasm', 'Exact 76-instruction resolutionCheckerProg on core64.wasm lockstep with riscv.wasm: KS-18 refutation (63 clauses, 135 steps → R in 5,044 insns / 16,081 cycles), 1-bit spoiled final pivot (9 → 8 → F in 5,027 insns / 16,030 cycles), plus bit-63, SAT, v = 64, OOB, tautology, and truncated controls; 0 lockstep diffs and 0 read-only DRAM bytes changed. Computed in browser Wasm (not a formal kernel proof)', '5,044 insns · 16,081 cycles · 0 diffs', 'core64.wasm ∥ riscv.wasm');
  claim('TESTED', 'Lean → Verilog → Yosys → clang → wasm', 'Yosys and clang are not verified, and our model of Verilog is only tested against other programs. core64.wasm against the Lean model after each instruction, mostly random programs', `${count(compared?.programs)} programs · ${count(compared?.instructions)} instructions · ${count(compared?.differences)} differences`, 'core64.json');
  claim('TESTED', 'Lockstep on this page', 'riscv.wasm (Rust emulator, not the Lean model): x0..x31, CSRs, pc, UART after each instruction; RAM at halt', '64 KB RAM', 'riscv.wasm');
  claim('TESTED', 'Verilog of the larger circuit', 'Verilator against stepIrq after each step, mostly random programs with random interrupts', '4,583 programs · 1,345,423 steps · 0 differences', 'core_irq_lockstep.py');
  claim('TESTED', 'Verilog of the circuit with the timer', 'Verilator against stepIrq with the timer registers after each step', '534 programs · 103,662 steps · 0 differences · 34 of 34 planted faults found', 'core_clint_lockstep.py');
  claim('TESTED', 'Kernels on the printed Verilog', 'three kernels, the one that takes turns included, in Verilator against the Lean model after each step. Timer and interrupt values are taken from the run of the circuit', '7 runs · 88,966 steps · 0 differences · 7 of 7 planted faults found', 'core_kernel_verilog.py');
  claim('OPEN', 'Interrupts here, taking turns', 'core64.wasm on this page runs without interrupts, and its kernel uses none: a program without ecall keeps the core. The kernels with a timer are not on this page. mcycle and minstret count instructions', MISSING, MISSING);
  claim('OPEN', 'Trap with mtvec = 0', 'this page halts; the circuit goes on at pc = 0', MISSING, MISSING);
  claim('OPEN', 'Hardware', 'none of these circuits has run on an FPGA or was fabricated', MISSING, MISSING);
  ledger.append(ledgerHead, ledgerBody);
  const links = el('div', 'cr-row');
  for (const [label, path] of [['CIRCUIT IN LEAN ↗', 'silicon/PhysProofSoC/Core64.lean'], ['THEOREM ↗', 'silicon/PhysProofSoC/Core64Correct.lean'], ['BOOT THEOREM ↗', 'integration/PhysProofSystem/CoreBoot.lean'], ['INTERRUPTS ↗', 'silicon/PhysProofSoC/Core64IrqCorrect.lean'], ['KERNEL ↗', 'os/PhysProofOS/Stage3Sv39Ipc.lean'], ['VERILOG ↗', 'silicon/rtl/pp_rv64im_core.v']]) {
    const link = el('a', 'btn btn-xs', label);
    link.href = REPOSITORY + path;
    link.target = '_blank';
    link.rel = 'noopener';
    links.append(link);
  }
  claims.section.append(ledger, links);

  const pair = (...sections) => {
    const node = el('div', 'cr-pair cr-wide');
    node.append(...sections.map(({ section }) => section));
    return node;
  };
  const turnClock = mountCoreClockSection();
  const root = el('div', 'cr-root');
  root.append(intro.section, turnClock.section, resCard.section, pair(program, run), boot.section, pair(circuit, traps), pair(registers, instructions), wires, claims.section);
  container.replaceChildren(root);

  /* Actions */

  function check() {
    const result = assemble(editor.value);
    errors.replaceChildren(
      ...result.errors.slice(0, 8).map(({ line, message }) => {
        const item = el('li');
        item.append(button(`LINE ${line}`, () => selectLine(line)), el('span', '', message));
        return item;
      })
    );
    if (result.errors.length > 8) errors.append(el('li', '', `and ${result.errors.length - 8} more`));
    return result;
  }

  function selectLine(line) {
    const lines = editor.value.split('\n');
    const start = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
    editor.focus();
    editor.setSelectionRange(start, start + lines[line - 1].length);
  }

  function choose(example) {
    stop();
    resolutionMode = false;
    editor.value = example.source;
    editor.scrollTop = 0;
    for (const [key, chip] of exampleButtons) chip.classList.toggle('active', key === example.key);
    reload();
  }

  function populateStepPicker() {
    resStepPick.replaceChildren();
    const countSteps = activeSteps.length;
    for (let k = 0; k < countSteps; k++) {
      const [i, j, v] = activeSteps[k];
      const opt = el('option', '', `#${k + 1} (${i},${j},v=${v})`);
      opt.value = String(k);
      resStepPick.append(opt);
    }
    if (inspectedStep < 0 || inspectedStep >= countSteps) inspectedStep = Math.max(0, countSteps - 1);
    resStepPick.value = String(inspectedStep);
  }

  function selectPreset(preset) {
    activePreset = preset;
    activeSteps = preset.steps.map((s) => [...s]);
    mutation = null;
    inspectedStep = Math.max(0, activeSteps.length - 1);
    populateStepPicker();
    resetResolutionState(false);
  }

  function resetResolutionState(loadIntoCore) {
    stop();
    resRunSteps = 0;
    resRoDiffs = null;
    resUart = '';
    if (loadIntoCore) {
      loadResolutionIntoMachine();
    } else {
      resolutionImage = null;
      if (resolutionMode) resolutionMode = false;
      drawResolution();
    }
  }

  function loadResolutionIntoMachine() {
    stop();
    const prog = compiledResolutionProg();
    resolutionImage = buildResolutionImage(activePreset.formula, activeSteps);
    resolutionMode = true;
    system = null;
    done = [];
    stepStart = { instructions: 0, cycles: 0 };
    for (const chip of exampleButtons.values()) chip.classList.remove('active');
    editor.value = RESOLUTION_PROG_SOURCE;
    editor.scrollTop = 0;
    errors.replaceChildren();
    machine.load(resolutionImage);
    const view = new DataView(prog.bytes.buffer);
    listing = [...prog.lines.keys()].map((address) => {
      const word = view.getUint32(address - ORIGIN, true);
      return { address, word, text: machine.disassemble(word) };
    });
    dirty = false;
    flipped = '';
    fault = '';
    printed = 0;
    decoder = new TextDecoder();
    output.textContent = '';
    resRunSteps = 0;
    resRoDiffs = 0;
    resUart = '';
    for (const register of registerCells) register.last = 0n;
    for (const register of controlCells) register.last = machine.csrs[register.index];
    draw();
  }

  function runResolutionOnCore() {
    loadResolutionIntoMachine();
    const maxInsns = 64 + 45 * Math.max(1, activeSteps.length);
    while (!machine.stopped() && machine.state.instructions < maxInsns) machine.instruction();
    syncResolutionFromCore();
    draw();
  }

  function stepResolutionOnCore() {
    stop();
    if (!resolutionMode || dirty || machine.stopped() || fault) {
      loadResolutionIntoMachine();
    }
    const targetTotal = Math.max(activePreset.formula.length, Number(machine.registers[21])) + 1;
    let guard = 0;
    while (!machine.stopped() && guard < 160) {
      machine.instruction();
      guard++;
      const totalNow = Number(machine.registers[21]);
      if (machine.state.pc === RESOLUTION_MEM.LOOP_HEAD_PC && totalNow >= targetTotal && machine.registers[22] > 0n) break;
    }
    syncResolutionFromCore();
    if (activeSteps.length > 0) {
      if (machine.stopped() && resRunSteps < activeSteps.length && !checkResolution64Js(activePreset.formula, activeSteps).accepted) {
        inspectedStep = Math.min(resRunSteps, activeSteps.length - 1);
      } else if (resRunSteps > 0) {
        inspectedStep = Math.min(resRunSteps - 1, activeSteps.length - 1);
      } else {
        inspectedStep = 0;
      }
      resStepPick.value = String(inspectedStep);
    }
    draw();
  }

  function spoilAndRunResolution() {
    if (!activeSteps.length) return;
    const stepIdx = Math.max(0, Math.min(activeSteps.length - 1, Number(resStepPick.value) || 0));
    const field = resFieldPick.value;
    const fieldIdx = field === 'i' ? 0 : field === 'j' ? 1 : 2;
    activeSteps = activePreset.steps.map((s) => [...s]);
    const before = activeSteps[stepIdx][fieldIdx];
    const after = before ^ 1;
    activeSteps[stepIdx][fieldIdx] = after;
    mutation = { stepIndex: stepIdx, field, before, after };
    inspectedStep = stepIdx;
    populateStepPicker();
    runResolutionOnCore();
  }

  function syncResolutionFromCore() {
    if (!resolutionMode || !resolutionImage) return;
    const numC = activePreset.formula.length;
    const totalReg = Number(machine.registers[21]);
    resRunSteps = totalReg >= numC ? Math.min(activeSteps.length, totalReg - numC) : 0;
    resRoDiffs = readOnlyRamDiffs(resolutionImage, machine);
  }

  /** Puts the typed program into both machines. False if it has errors. */
  function reload() {
    if (resolutionMode && !dirty) {
      loadResolutionIntoMachine();
      return true;
    }
    stop();
    resolutionMode = false;
    const result = check();
    if (result.errors.length) {
      dirty = true;
      drawControls();
      return false;
    }
    machine.load(result.bytes);
    const view = new DataView(result.bytes.buffer);
    listing = [...result.lines.keys()].map((address) => {
      const word = view.getUint32(address - ORIGIN, true);
      return { address, word, text: machine.disassemble(word) };
    });
    dirty = false;
    flipped = '';
    fault = '';
    printed = 0;
    decoder = new TextDecoder();
    system = PROGRAMS.find(({ steps, source }) => steps && source === editor.value) ?? null;
    done = [];
    stepStart = { instructions: 0, cycles: 0 };
    output.textContent = '';
    for (const register of registerCells) register.last = 0n;
    for (const register of controlCells) register.last = machine.csrs[register.index];
    draw();
    return true;
  }

  function start() {
    if ((dirty || machine.stopped() || fault) && !reload()) return;
    running = true;
    drawControls();
    schedule();
  }

  function stop() {
    if (!running) return;
    running = false;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    draw();
  }

  function step(kind) {
    stop();
    if ((dirty || machine.stopped() || fault) && !reload()) return;
    clock(kind);
    draw();
  }

  /** One cycle or instruction of the circuit. Notes the end of a step of the boot. */
  function clock(kind) {
    machine[kind]();
    if (!system || done.length === system.steps.length) return;
    const state = machine.state;
    if (machine.stopped() ? state.phase !== HALTED : state.instructions === stepStart.instructions || state.pc !== system.steps[done.length + 1]?.at) return;
    const { memory, csr, register } = system.steps[done.length].shows;
    const value = memory ? machine.read(memory) : csr ? machine.csrs[CSRS.indexOf(csr)] : machine.registers[register];
    done.push({ value, instructions: state.instructions - stepStart.instructions, cycles: state.cycles - stepStart.cycles });
    stepStart = state;
  }

  function nextStep() {
    stop();
    if ((dirty || machine.stopped() || fault) && !reload()) return;
    if (!system) return;
    for (const before = done.length; done.length === before && !machine.stopped(); ) clock('instruction');
    draw();
  }

  function flip() {
    if (dirty || machine.stopped()) return;
    const used = registerCells.map((_, i) => i).filter((i) => i && machine.registers[i] !== 0n);
    const register = used.length ? used[Math.floor(Math.random() * used.length)] : 10;
    const bit = Math.floor(Math.random() * 64);
    machine.flipBit(register, bit);
    flipped = `Bit ${bit} of ${REGISTERS[register]} was flipped in the circuit only.`;
    draw();
  }

  function schedule() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    if (!running || paused) return;
    if (speed === 'slow') timer = setTimeout(advance, 333);
    else frame = requestAnimationFrame(advance);
  }

  function advance() {
    try {
      if (speed === 'slow') clock('cycle');
      else if (speed === 'medium') clock('instruction');
      else for (const end = performance.now() + FRAME_MS; performance.now() < end && !machine.stopped() && printed < OUTPUT_LIMIT; ) for (let i = 0; i < 200 && !machine.stopped(); i++) clock('instruction');
      takeOutput();
      if (printed >= OUTPUT_LIMIT) fault = `The program has printed more than ${count(OUTPUT_LIMIT)} bytes. The page stops here.`;
    } catch (error) {
      fault = error.message;
    }
    if (machine.stopped() || fault) running = false;
    draw();
    schedule();
  }

  /* Drawing */

  function takeOutput() {
    const bytes = machine.takeOutput();
    if (!bytes.length) return;
    printed += bytes.length;
    const chunk = decoder.decode(new Uint8Array(bytes), { stream: true });
    if (resolutionMode) resUart += chunk;
    output.append(chunk);
    output.scrollTop = output.scrollHeight;
  }

  function drawControls() {
    put(runButton, running ? 'PAUSE' : 'RUN');
    flipButton.disabled = dirty || machine.stopped();
    for (const [key, chip] of speedButtons) {
      chip.classList.toggle('active', key === speed);
      chip.setAttribute('aria-pressed', String(key === speed));
    }
    drawStatus();
  }

  function drawStatus() {
    const state = machine.state;
    const { difference } = state;
    let kind = '';
    let title = 'READY';
    let text = `reset · pc = ${hex(ORIGIN)}`;
    if (fault) [kind, title, text] = ['is-warn', 'STOPPED', fault];
    else if (dirty) [kind, title, text] = ['is-warn', 'CHANGED', errors.childElementCount ? 'The program has errors.' : 'RUN loads the new program.'];
    else if (difference) [kind, title, text] = ['is-bad', 'THE CIRCUIT AND THE EMULATOR DIFFER', `${/^x\d/.test(difference.what) ? REGISTERS[Number(difference.what.slice(1))] : difference.what} is ${difference.core} in the circuit and ${difference.model} in the emulator, after instruction ${count(state.instructions)}.`];
    else if (machine.stopped()) {
      const at = machine.memoryDifference();
      const memory = at < 0 ? 'All registers and all 64 KB of memory agree with the emulator.' : `The memories differ at ${hex(at)}.`;
      kind = at < 0 ? 'is-good' : 'is-bad';
      title = state.unhandled ? 'STOPPED AT AN EXCEPTION' : 'FINISHED';
      text = state.unhandled ? `Cause: ${CAUSES[state.cause] ?? state.cause}, value ${hex(state.value)}. The program has set no handler in mtvec. ${memory}` : memory;
    } else if (running) [kind, title, text] = ['is-good', 'RUNNING', 'The emulator agrees after every instruction so far.'];
    else if (state.cycles) [kind, title, text] = ['', 'PAUSED', 'The emulator agrees after every instruction so far.'];
    status.className = `cr-status ${kind}`.trim();
    put(statusTitle, title);
    put(statusText, [dirty ? '' : flipped, text].filter(Boolean).join(' '));
    put(counts, `${count(state.instructions)} instructions · ${count(state.cycles)} clock cycles${state.instructions ? ` · CPI ${(state.cycles / state.instructions).toFixed(2)}` : ''}`);
  }

  function drawCircuitValues() {
    const state = machine.state;
    const { wire } = machine;
    const { values, connections, boxes } = drawing;
    const word = Number(wire(state.phase === 1 ? 'word' : 'ir'));
    const text = machine.disassemble(word);
    const register = (shift) => REGISTERS[(word >>> shift) & 31];
    const executing = state.phase === 2;
    const inRounds = PHASES[state.phase] === 'multiply or divide';
    const isAccess = executing && (on('is_load') || on('is_store'));
    put(values.pc, hex(wire('pc')));
    put(values.phase, PHASES[state.phase]);
    const handles = PHASES[state.phase] === 'exception';
    put(values.next, hex(handles ? wire('mtvec') & ~3n : wire('npc')));
    put(values.nextNote, handles ? 'handler, from mtvec' : executing && on('returns') ? 'back from the handler' : executing && on('jump') ? 'jump' : 'address + 4');
    for (let i = 0; i < 8; i++) put(values[`bank${i}`], `bank ${i} reads ${hex(wire(`q${i}`), 2)}`);
    put(values.word, state.cycles ? hex(word, 8) : MISSING);
    put(values.text, state.cycles ? text : 'nothing read yet');
    put(values.a, hex(wire('a')));
    put(values.aNote, inRounds ? 'a: lower half of the pair' : `a: value of ${register(15)}`);
    put(values.b, hex(wire('b')));
    put(values.bNote, inRounds ? (wire('f3') & 4n ? 'b: divisor' : 'b: added number') : `b: value of ${register(20)}`);
    put(values.result, hex(wire('result')));
    put(values.resultNote, on('write_rd') ? `result, goes to ${REGISTERS[Number(wire('rd'))]}` : 'result, not stored');
    put(values.address, hex(wire(inRounds ? 'hi' : 'addr')));
    put(values.addressNote, inRounds ? 'hi: upper half of the pair' : isAccess ? 'address in memory' : PHASES[state.phase].startsWith('page table') ? 'address of the entry' : 'address, not used');
    put(values.sent, on('uart_we') ? hex(wire('uart_data'), 2) : 'nothing');
    put(values.sentNote, on('uart_we') ? 'byte sent' : 'in this cycle');
    const walks = state.phase === 7 || state.phase === 8;
    const seen = hex(wire('vaddr'));
    if (walks) [values.pages.textContent, values.pagesNote.textContent] = [`${seen}: page table ${3n - wire('level')} of 3`, state.phase === 7 ? `reads the entry at ${hex(wire('addr'))}` : `entry ${hex(wire('pte'))}`];
    else if (on('start_walk')) [values.pages.textContent, values.pagesNote.textContent] = [`${seen}: where is it?`, 'starts with page table 1 of 3'];
    else if (on('physical')) [values.pages.textContent, values.pagesNote.textContent] = [`${seen} is ${hex(wire('pa'))}`, 'found in the page tables'];
    else [values.pages.textContent, values.pagesNote.textContent] = wire('satp') >> 63n ? ['not needed', 'in this cycle'] : ['off', 'satp is 0'];
    const active = new Set(activeConnections(state.phase, on));
    for (const [key, path] of Object.entries(connections)) path.classList.toggle('is-on', active.has(key));
    const lit = { pc: ['fetch', 'advance'], next: ['target', 'advance'], memory: ['fetch', 'word', 'loaded', 'stored', 'address', 'table', 'entry'], instruction: ['word', 'numbers'], registers: ['numbers', 'operands', 'loaded', 'stored', 'result'], alu: ['operands', 'result', 'address'], output: ['sent'], pages: ['translate', 'table', 'entry'] };
    for (const [key, group] of Object.entries(boxes)) group.classList.toggle('is-on', lit[key].some((name) => active.has(name)));
    for (const { phase, item } of phaseItems) item.classList.toggle('active', phase === state.phase && !state.unhandled);
    put(sentence, describeCycle({ phase: state.phase, wire, disassemble: machine.disassemble, unhandled: state.unhandled }));
  }

  function drawRegisters() {
    const show = (register, value, text = value === 0n ? '0' : hex(value)) => {
      register.cell.classList.toggle('is-new', value !== register.last);
      register.cell.classList.toggle('is-zero', value === 0n);
      register.last = value;
      put(register.value, text);
    };
    registerCells.forEach((register, i) => show(register, machine.registers[i]));
    for (const register of controlCells) {
      const value = machine.csrs[register.index];
      const name = CSRS[register.index];
      show(register, value, name === 'mode' ? MODES[Number(value)] : name === 'mcycle' || name === 'minstret' ? count(Number(value)) : undefined);
    }
  }

  function drawTrap() {
    const csr = (name) => machine.csrs[CSRS.indexOf(name)];
    const cause = csr('mcause');
    trapNow.classList.toggle('is-trap', PHASES[machine.state.phase] === 'exception' || machine.state.unhandled);
    put(trapNow, `priv = ${MODES[Number(csr('mode'))] ?? MISSING} · mcause = ${cause}${cause ? ` (${CAUSES[Number(cause)] ?? MISSING})` : ''} · satp ${csr('satp') >> 63n ? 'Sv39' : 'Bare'}`);
  }

  function drawProtection() {
    const at = CSRS.indexOf('pmpcfg0');
    const key = machine.csrs.slice(at, at + 9).join();
    if (key === protectionShown) return;
    protectionShown = key;
    const ranges = protectedRanges(machine.csrs[at], [...machine.csrs.slice(at + 1, at + 9)]);
    const lines = ranges.map(({ first, last, rights, locked }) => {
      const line = el('div', 'cr-range');
      line.append(el('span', '', last < first ? 'empty range' : `${hex(first)} to ${hex(last)}`), el('span', '', `${rights.join(', ') || 'nothing'}${locked ? ' (machine mode too)' : ''}`));
      return line;
    });
    protection.replaceChildren(...(lines.length ? lines : [el('div', 'cr-note', 'No rules. Machine mode may do everything, the other modes nothing.')]));
  }

  function drawPages() {
    const found = translatedPages(machine.csrs[CSRS.indexOf('satp')], machine.read);
    const key = found ? [found.complete, ...found.pages.flatMap(Object.values)].join() : 'off';
    if (key === pagesShown) return found?.pages ?? [];
    pagesShown = key;
    const lines = (found?.pages ?? []).map(({ first, size, physical, rights, user }) => {
      const line = el('div', 'cr-range');
      line.append(el('span', '', `${hex(first)} to ${hex(first + size - 1n)} at ${hex(physical)}`), el('span', '', `${user ? 'user mode' : 'supervisor mode'}: ${rights}`));
      return line;
    });
    if (found && !found.complete) lines.push(el('div', 'cr-note', 'There are more pages.'));
    if (!lines.length) lines.push(el('div', 'cr-note', found ? 'The page tables give no pages.' : 'Address translation is off. Every address is one of the memory.'));
    pages.replaceChildren(...lines);
    return found?.pages ?? [];
  }

  function drawBoot() {
    boot.section.hidden = !system;
    if (!system) return;
    stepItems.forEach(({ item, cost, shown }, i) => {
      const result = done[i];
      const { label, csr } = system.steps[i].shows;
      const current = i === done.length;
      item.classList.toggle('is-done', Boolean(result));
      item.classList.toggle('active', current);
      if (current) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      put(cost, result ? `${count(result.instructions)} instructions, ${count(result.cycles)} cycles` : '');
      put(shown, result ? `${label}: ${csr === 'mcause' ? `${result.value}, ${CAUSES[Number(result.value)]}` : hex(result.value)}` : '');
    });
    put(stepOutput, output.textContent.trimEnd() || '\u00a0');
    put(nextButton, machine.stopped() ? 'START AGAIN' : 'NEXT STEP');
    const at = CSRS.indexOf('pmpcfg0');
    const ranges = protectedRanges(machine.csrs[at], [...machine.csrs.slice(at + 1, at + 9)]);
    const views = SYSTEM_PROGRAMS.map(([, satp]) => translatedPages(satp, machine.read).pages);
    for (const { address, cells } of reachRows) {
      cells.forEach((cell, i) => {
        const { at: seen, rights } = reachOf(views[i], ranges, address);
        cell.className = rights ? 'can' : seen === null ? '' : 'refused';
        put(cell, seen === null ? 'nothing' : `${hex(seen)}: ${rights || 'refused by the memory protection'}`);
      });
    }
  }

  function drawListing(found) {
    const state = machine.state;
    const { phase, unhandled } = state;
    const page = state.mode === 3 ? null : found.find(({ first, size }) => first <= state.pc && state.pc < first + size);
    const pc = page ? Number(page.physical - page.first) + state.pc : state.pc;
    // wfi has moved the program counter on. After an exception without a handler it is 0.
    const executed = unhandled ? Number(machine.csrs[CSRS.indexOf('mepc')]) : PHASES[phase] === 'halted' ? pc - 4 : pc;
    const current = listing.findIndex(({ address }) => address === executed);
    const first = Math.max(0, Math.min(current - (LISTING_ROWS >> 1), listing.length - LISTING_ROWS));
    listingRows.forEach(({ row, cells }, i) => {
      const entry = listing[first + i];
      row.classList.toggle('active', Boolean(entry) && entry.address === executed);
      put(cells[0], entry ? hex(entry.address) : '\u00a0');
      put(cells[1], entry ? hex(entry.word, 8).slice(2) : '');
      put(cells[2], entry ? entry.text : '');
    });
  }

  function drawWires() {
    if (!wires.open) return;
    for (const entry of wireCells) {
      const value = entry.width === 1 ? `${machine.wire(entry.name)}` : hex(machine.wire(entry.name));
      entry.cell.classList.toggle('is-new', entry.value.textContent !== '' && entry.value.textContent !== value);
      put(entry.value, value);
    }
  }

  function drawResolution() {
    for (const [key, chip] of resPresetButtons) chip.classList.toggle('active', key === activePreset.key);
    put(resPresetNote, `${activePreset.title} — ${activePreset.note}`);
    resRestoreBtn.disabled = !mutation;

    const mirror = checkResolution64Js(activePreset.formula, activeSteps);
    const bound = 75 * (32 + 39 * activeSteps.length);
    const state = machine.state;
    if (resolutionMode && resolutionImage) syncResolutionFromCore();

    // Verdict status box
    let vKind = '';
    let vTitle = `READY · ${activePreset.formula.length} CLAUSES · ${activeSteps.length} STEPS`;
    let vText = `Click RUN ON CORE64 or STEP 1 PROOF STEP to execute the 76-instruction checker on core64.wasm ∥ riscv.wasm (computed in browser Wasm, not a formal kernel proof). Browser mirror predicts ${mirror.accepted ? 'R (refuted)' : `F (rejected: ${mirror.failure?.reason})`}.`;
    let vCounts = `Expected cycle bound ≤ ${count(bound)} · WORK_BASE writable only (0x80004000..0x80007fff)`;

    if (resolutionMode && resolutionImage) {
      const uartChar = resUart.trim();
      const lockstepText = state.difference ? `lockstep DIFF (${state.difference.what})` : 'lockstep 0 diffs';
      const roText = resRoDiffs === 0 ? 'RO DRAM 0 / 49,152 B changed' : `RO DRAM ${resRoDiffs} B changed`;
      vCounts = `${count(state.instructions)} instructions · ${count(state.cycles)} clock cycles (bound ≤ ${count(bound)}) · ${lockstepText} · ${roText}`;
      const mutNote = mutation ? `Bit 0 flipped in step ${mutation.stepIndex + 1} ${mutation.field} (${mutation.before} → ${mutation.after}). ` : '';
      if (state.difference) {
        vKind = 'is-bad';
        vTitle = 'LOCKSTEP DIVERGENCE ON CORE64';
        vText = `${mutNote}Circuit and emulator diverged at ${state.difference.what} after ${count(state.instructions)} instructions.`;
      } else if (machine.stopped() && uartChar === 'R') {
        vKind = 'is-good';
        vTitle = 'UART R (0x52) · REFUTED ON CORE64';
        vText = `${mutNote}Core64 validated all ${activeSteps.length} resolution steps, derived the empty clause □ = (0, 0) in WORK_BASE, sent 'R' (0x52) to UART, and halted with wfi.`;
      } else if (machine.stopped() && uartChar === 'F') {
        vKind = 'is-bad';
        vTitle = 'UART F (0x46) · REJECTED ON CORE64';
        const failReason = mirror.failure
          ? `${mirror.trace[mirror.failure.at]?.ok ? 'after ' : ''}step ${mirror.failure.at + 1}: ${mirror.failure.reason}`
          : 'invalid header or final clause';
        vText = `${mutNote}Core64 rejected the certificate (${failReason}), sent 'F' (0x46) to UART, and halted with wfi.`;
      } else {
        vKind = 'is-warn';
        vTitle = `STEPPING ON CORE64 · ${resRunSteps} / ${activeSteps.length} STEPS DERIVED`;
        vText = `${mutNote}PC ${hex(state.pc)} · ${resRunSteps} resolvent${resRunSteps === 1 ? '' : 's'} written to WORK_BASE so far. Click STEP 1 PROOF STEP or RUN ON CORE64 to continue.`;
      }
    }
    resVerdict.className = `cr-status ${vKind}`.trim();
    put(resVerdictTitle, vTitle);
    put(resVerdictText, vText);
    put(resVerdictCounts, vCounts);

    // Memory map fill bar for WORK_BASE
    const derivedCount = resolutionMode ? resRunSteps : mirror.trace.filter((t) => t.ok).length;
    const workPct = Math.min(100, Math.round((derivedCount / RESOLUTION_MEM.MAX_STEPS) * 100));
    workFillRect.setAttribute('width', String(workPct));
    put(
      memCaption,
      resolutionMode
        ? `Core64 WORK_BASE: ${derivedCount} / 1,024 derived clauses (${count(derivedCount * 16)} B written) · Read-only regions (PROG, HDR, FORMULA, PROOF, SPARE): ${resRoDiffs === 0 ? '0 bytes modified' : `${resRoDiffs} bytes modified`}.`
        : `Layout preview: ${activePreset.formula.length} input clauses (${count(activePreset.formula.length * 16)} B in FORMULA) · ${activeSteps.length} proof steps (${count(activeSteps.length * 24)} B in PROOF) · up to 1,024 derived clauses in WORK.`
    );

    // Left pane: KS-18 interactive puzzle OR generic 64-bit clause table
    ksBox.hidden = !activePreset.isKs18;
    clauseBox.hidden = activePreset.isKs18;
    const curTrace = mirror.trace[Math.min(inspectedStep, Math.max(0, mirror.trace.length - 1))] ?? null;
    if (activePreset.isKs18) {
      let satisfied = 0;
      let totalMarks = 0;
      ksTetradRows.forEach(({ row, rays, badge }) => {
        const ones = rays.filter((r) => ksGuess.has(r)).length;
        totalMarks += ones;
        const ok = ones === 1;
        if (ok) satisfied++;
        row.classList.toggle('is-ok', ok);
        row.classList.toggle('is-bad', !ok);
        put(badge, ok ? '= 1 OK' : `= ${ones}`);
      });
      ksRayBtns.forEach((btn, idx) => {
        const onRay = ksGuess.has(idx);
        btn.classList.toggle('is-on', onRay);
        btn.classList.toggle('is-pivot', Boolean(curTrace && curTrace.v === idx));
        btn.setAttribute('aria-pressed', String(onRay));
        put(btn, `r${idx}: ${onRay ? '1' : '0'}`);
      });
      put(
        ksParity,
        `Tetrads with exactly one YES: ${satisfied} / 9 · Sum of YES marks across all 9 tetrads = 2 × ${ksGuess.size} = ${totalMarks} (always even, never 9).`
      );
    } else {
      clauseList.replaceChildren(
        ...activePreset.formula.map((c, idx) => {
          const item = el('div', 'cr-clause-row');
          item.append(
            el('span', 'cr-clause-idx', `C[${idx}]`),
            el('span', 'cr-clause-lit', formatClause64(c.pos, c.neg, false)),
            el('span', 'cr-clause-hex', `pos ${hex(c.pos)} · neg ${hex(c.neg)}`)
          );
          return item;
        })
      );
    }

    // Right pane: step detail + clickable log
    const detailNodes = [];
    if (curTrace) {
      const prefix = activePreset.isKs18 ? 'r' : 'x';
      const headLine = el(
        'div',
        `cr-res-dhead ${curTrace.ok ? 'is-ok' : 'is-bad'}`,
        `STEP ${curTrace.k + 1} / ${activeSteps.length} · resolve table[${curTrace.i}] & table[${curTrace.j}] on pivot ${prefix}${curTrace.v}`
      );
      detailNodes.push(headLine);
      const maskVal = curTrace.vOk ? bitMask(curTrace.v) : 0n;
      const line = (tag, text, sub, cls = '') => {
        const r = el('div', `cr-res-drow ${cls}`.trim());
        r.append(el('span', 'cr-res-dtag', tag), el('span', 'cr-res-dval', text), el('span', 'cr-res-dsub', sub));
        return r;
      };
      detailNodes.push(
        line(
          `c1 = table[${curTrace.i}]`,
          curTrace.c1 ? formatClause64(curTrace.c1.pos, curTrace.c1.neg, activePreset.isKs18) : 'OUT OF BOUNDS',
          curTrace.c1 ? `pos ${hex(curTrace.c1.pos)} · +${prefix}${curTrace.v} ${curTrace.posOk ? '✓' : '✗'}` : 'blocked before DRAM read',
          curTrace.iOk && curTrace.posOk ? '' : 'is-bad'
        ),
        line(
          `c2 = table[${curTrace.j}]`,
          curTrace.c2 ? formatClause64(curTrace.c2.pos, curTrace.c2.neg, activePreset.isKs18) : 'OUT OF BOUNDS',
          curTrace.c2 ? `neg ${hex(curTrace.c2.neg)} · ¬${prefix}${curTrace.v} ${curTrace.negOk ? '✓' : '✗'}` : 'blocked before DRAM read',
          curTrace.jOk && curTrace.negOk ? '' : 'is-bad'
        )
      );
      if (curTrace.ok) {
        const empty = curTrace.resolvent.pos === 0n && curTrace.resolvent.neg === 0n;
        const workAddr = RESOLUTION_MEM.WORK_BASE + 16 * curTrace.k;
        const liveMatch = resolutionMode && curTrace.k < resRunSteps
          ? (machine.read(workAddr) === curTrace.resolvent.pos && machine.read(workAddr + 8) === curTrace.resolvent.neg ? ' · verified in Core64 DRAM' : ' · DRAM mismatch')
          : '';
        detailNodes.push(
          line(
            `→ table[${curTrace.outIndex}]`,
            formatClause64(curTrace.resolvent.pos, curTrace.resolvent.neg, activePreset.isKs18),
            `mask ${hex(maskVal)} · ${hex(workAddr)}${liveMatch}`,
            empty ? 'is-ok' : ''
          )
        );
      } else {
        detailNodes.push(line('REJECTED', curTrace.reason, 'Core64 branches to REJECT (0x80000124) → UART F', 'is-bad'));
      }
    } else {
      detailNodes.push(el('div', 'cr-note', 'No resolution steps in this certificate.'));
    }
    stepDetail.replaceChildren(...detailNodes);

    // Compact step log (memoized so animation frames of other programs do not rebuild DOM nodes)
    const nextLogKey = `${activePreset.key}|${mutation ? `${mutation.stepIndex}:${mutation.field}:${mutation.after}` : 'clean'}|${inspectedStep}|${resolutionMode ? resRunSteps : -1}`;
    if (nextLogKey !== resLogKey) {
      resLogKey = nextLogKey;
      stepLog.replaceChildren(
        ...mirror.trace.map((entry) => {
          const isDoneOnCore = resolutionMode && entry.k < resRunSteps;
          const isSelected = entry.k === inspectedStep;
          const btn = el(
            'button',
            `cr-res-logrow ${isSelected ? 'active' : ''} ${!entry.ok ? 'is-bad' : isDoneOnCore ? 'is-done' : ''}`.trim()
          );
          btn.type = 'button';
          const prefix = activePreset.isKs18 ? 'r' : 'x';
          const outText = entry.ok
            ? formatClause64(entry.resolvent.pos, entry.resolvent.neg, activePreset.isKs18)
            : `REJECT: ${entry.reason}`;
          btn.append(
            el('span', 'cr-res-lnum', `#${entry.k + 1}`),
            el('span', 'cr-res-lstep', `(${entry.i},${entry.j},${prefix}${entry.v})`),
            el('span', 'cr-res-lout', outText)
          );
          btn.addEventListener('click', () => {
            inspectedStep = entry.k;
            resStepPick.value = String(entry.k);
            drawResolution();
          });
          return btn;
        })
      );
      const selectedRow = stepLog.querySelector('.cr-res-logrow.active');
      if (selectedRow) {
        const idx = Math.max(0, inspectedStep);
        const rowH = selectedRow.offsetHeight || 22;
        stepLog.scrollTop = Math.max(0, idx * (rowH + 2) - Math.max(0, (stepLog.clientHeight - rowH) / 2));
      }
    }
  }

  function draw() {
    takeOutput();
    drawControls();
    drawCircuitValues();
    drawRegisters();
    drawTrap();
    drawProtection();
    drawListing(drawPages());
    drawBoot();
    drawWires();
    drawResolution();
  }

  populateStepPicker();
  choose(PROGRAMS[0]);

  return {
    setPaused(next) {
      if (paused === Boolean(next)) return;
      paused = Boolean(next);
      schedule();
      turnClock.setPaused(paused);
    },
    destroy() {
      stop();
      turnClock.destroy();
    },
  };
}
