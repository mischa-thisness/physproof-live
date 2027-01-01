// PhysProof Live — Lazy-Loaded In-Browser RISC-V rv64gc Emulator & lean-os Cockpit
// Executes the ROMs that the Lean 4 kernel checks and QEMU virt boots, byte for byte
// (Phase 1 M-mode boot, Stage 1 locked-PMP isolation, Stage 2 ECALL microkernel,
//  and Stage 3 8-entry PMP + live Sv39 MMU + 2-domain Wegman-Carter IPC) live via /riscv.wasm.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);
const [{ MISSING, axiomText, customAxioms, fig, fixed, sumOf }, { paperAt }] = await Promise.all([
  import(assetUrl('./figures.js')),
  import(assetUrl('./papers.js')),
]);

function ensureRiscvCss() {
  if (typeof document === 'undefined' || document.getElementById('riscv-css-link')) return;
  const link = document.createElement('link');
  link.id = 'riscv-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/riscv.css');
  document.head.appendChild(link);
}

const ABI_NAMES = [
  'zero', 'ra', 'sp', 'gp', 'tp', 't0', 't1', 't2',
  's0', 's1', 'a0', 'a1', 'a2', 'a3', 'a4', 'a5',
  'a6', 'a7', 's2', 's3', 's4', 's5', 's6', 's7',
  's8', 's9', 's10', 's11', 't3', 't4', 't5', 't6',
];

const CSR_NAMES = {
  0x180: 'satp',
  0x300: 'mstatus',
  0x301: 'misa',
  0x305: 'mtvec',
  0x340: 'mscratch',
  0x341: 'mepc',
  0x342: 'mcause',
  0x343: 'mtval',
  0x3a0: 'pmpcfg0',
  0x3b0: 'pmpaddr0',
  0x3b1: 'pmpaddr1',
  0x3b2: 'pmpaddr2',
  0x3b3: 'pmpaddr3',
  0x3b4: 'pmpaddr4',
  0x3b5: 'pmpaddr5',
  0x3b6: 'pmpaddr6',
  0x3b7: 'pmpaddr7',
  0xb00: 'mcycle',
  0xb02: 'minstret',
  0xc00: 'cycle',
  0xc02: 'instret',
};

const MCAUSE_NAMES = {
  0n: 'Instruction Address Misaligned',
  1n: 'Instruction Access Fault',
  2n: 'Illegal Instruction',
  3n: 'Breakpoint',
  4n: 'Load Address Misaligned',
  5n: 'Load Access Fault',
  6n: 'Store/AMO Address Misaligned',
  7n: 'Store/AMO Access Fault',
  8n: 'Environment Call from U-mode',
  9n: 'Environment Call from S-mode',
  11n: 'Environment Call from M-mode',
  12n: 'Instruction Page Fault',
  13n: 'Load Page Fault',
  15n: 'Store/AMO Page Fault',
};

function hex64(v) {
  return '0x' + v.toString(16).padStart(16, '0');
}
function hex32(v) {
  return '0x' + (v >>> 0).toString(16).padStart(8, '0');
}
function sext12(u) {
  return (u & 0x800) ? (u - 0x1000) : u;
}
function sext13(u) {
  return (u & 0x1000) ? (u - 0x2000) : u;
}

function appendCsrRows(box, rows) {
  for (const [name, value, cls] of rows) {
    const row = document.createElement('div');
    row.className = 'insp-kv';
    const k = document.createElement('span');
    k.className = 'insp-k';
    k.textContent = name;
    const v = document.createElement('span');
    v.className = cls ? `insp-v ${cls}` : 'insp-v';
    v.textContent = value;
    row.append(k, v);
    box.appendChild(row);
  }
}

export function disassembleRv64(word) {
  const w = word >>> 0;
  if (w === 0x10500073) return 'wfi';
  if (w === 0x30200073) return 'mret';
  if (w === 0x00000073) return 'ecall';
  if (w === 0x00100073) return 'ebreak';

  const op = w & 0x7f;
  const rd = (w >>> 7) & 0x1f;
  const f3 = (w >>> 12) & 0x7;
  const rs1 = (w >>> 15) & 0x1f;
  const rs2 = (w >>> 20) & 0x1f;
  const f7 = (w >>> 25) & 0x7f;
  const imm12 = sext12((w >>> 20) & 0xfff);
  const rn = (i) => ABI_NAMES[i] || `x${i}`;

  if (op === 0b0110111) {
    const imm20 = (w >>> 12) & 0xfffff;
    return `lui ${rn(rd)}, 0x${imm20.toString(16)}`;
  }
  if (op === 0b0010111) {
    const imm20 = (w >>> 12) & 0xfffff;
    return `auipc ${rn(rd)}, 0x${imm20.toString(16)}`;
  }
  if (op === 0b1101111) {
    const imm = (((w >>> 31) & 1) << 20)
      | (((w >>> 12) & 0xff) << 12)
      | (((w >>> 20) & 1) << 11)
      | (((w >>> 21) & 0x3ff) << 1);
    const signed = (imm & 0x100000) ? (imm - 0x200000) : imm;
    return `jal ${rn(rd)}, ${signed}`;
  }
  if (op === 0b1100111 && f3 === 0) {
    return `jalr ${rn(rd)}, ${imm12}(${rn(rs1)})`;
  }
  if (op === 0b1100011) {
    const bImm = (((w >>> 31) & 1) << 12)
      | (((w >>> 7) & 1) << 11)
      | (((w >>> 25) & 0x3f) << 5)
      | (((w >>> 8) & 0xf) << 1);
    const off = sext13(bImm);
    const bMnem = { 0: 'beq', 1: 'bne', 4: 'blt', 5: 'bge', 6: 'bltu', 7: 'bgeu' }[f3];
    if (bMnem) return `${bMnem} ${rn(rs1)}, ${rn(rs2)}, ${off}`;
  }
  if (op === 0b0000011) {
    const lMnem = { 0: 'lb', 1: 'lh', 2: 'lw', 3: 'ld', 4: 'lbu', 5: 'lhu', 6: 'lwu' }[f3];
    if (lMnem) return `${lMnem} ${rn(rd)}, ${imm12}(${rn(rs1)})`;
  }
  if (op === 0b0100011) {
    const sMnem = { 0: 'sb', 1: 'sh', 2: 'sw', 3: 'sd' }[f3];
    if (sMnem) {
      const off = sext12((((w >>> 25) & 0x7f) << 5) | ((w >>> 7) & 0x1f));
      return `${sMnem} ${rn(rs2)}, ${off}(${rn(rs1)})`;
    }
  }
  if (op === 0b0001111) {
    return f3 === 1 ? 'fence.i' : 'fence';
  }
  if (op === 0b0010011) {
    const shamt = (w >>> 20) & 0x3f;
    const uimm = (w >>> 20) & 0xfff;
    if (f3 === 0) return `addi ${rn(rd)}, ${rn(rs1)}, ${imm12}`;
    if (f3 === 1) return `slli ${rn(rd)}, ${rn(rs1)}, ${shamt}`;
    if (f3 === 2) return `slti ${rn(rd)}, ${rn(rs1)}, ${imm12}`;
    if (f3 === 3) return `sltiu ${rn(rd)}, ${rn(rs1)}, ${imm12}`;
    if (f3 === 4) return `xori ${rn(rd)}, ${rn(rs1)}, 0x${uimm.toString(16)}`;
    if (f3 === 5) return `${((w >>> 30) & 1) ? 'srai' : 'srli'} ${rn(rd)}, ${rn(rs1)}, ${shamt}`;
    if (f3 === 6) return `ori ${rn(rd)}, ${rn(rs1)}, 0x${uimm.toString(16)}`;
    if (f3 === 7) return `andi ${rn(rd)}, ${rn(rs1)}, 0x${uimm.toString(16)}`;
  }
  if (op === 0b0011011) {
    const shamt = (w >>> 20) & 0x1f;
    if (f3 === 0) return `addiw ${rn(rd)}, ${rn(rs1)}, ${imm12}`;
    if (f3 === 1) return `slliw ${rn(rd)}, ${rn(rs1)}, ${shamt}`;
    if (f3 === 5) return `${((w >>> 30) & 1) ? 'sraiw' : 'srliw'} ${rn(rd)}, ${rn(rs1)}, ${shamt}`;
  }
  if (op === 0b0110011) {
    if (f7 === 1) {
      const mMnem = { 0: 'mul', 1: 'mulh', 2: 'mulhsu', 3: 'mulhu', 4: 'div', 5: 'divu', 6: 'rem', 7: 'remu' }[f3];
      if (mMnem) return `${mMnem} ${rn(rd)}, ${rn(rs1)}, ${rn(rs2)}`;
    } else {
      const alt = (w >>> 30) & 1;
      const rMnem = {
        0: alt ? 'sub' : 'add',
        1: 'sll',
        2: 'slt',
        3: 'sltu',
        4: 'xor',
        5: alt ? 'sra' : 'srl',
        6: 'or',
        7: 'and',
      }[f3];
      if (rMnem) return `${rMnem} ${rn(rd)}, ${rn(rs1)}, ${rn(rs2)}`;
    }
  }
  if (op === 0b0111011) {
    if (f7 === 1) {
      const mMnem = { 0: 'mulw', 4: 'divw', 5: 'divuw', 6: 'remw', 7: 'remuw' }[f3];
      if (mMnem) return `${mMnem} ${rn(rd)}, ${rn(rs1)}, ${rn(rs2)}`;
    } else {
      const alt = (w >>> 30) & 1;
      const rMnem = { 0: alt ? 'subw' : 'addw', 1: 'sllw', 5: alt ? 'sraw' : 'srlw' }[f3];
      if (rMnem) return `${rMnem} ${rn(rd)}, ${rn(rs1)}, ${rn(rs2)}`;
    }
  }
  if (op === 0b1110011) {
    if (f3 === 0 && f7 === 0b0001001) return `sfence.vma ${rn(rs1)}, ${rn(rs2)}`;
    const csr = (w >>> 20) & 0xfff;
    const cn = CSR_NAMES[csr] || `0x${csr.toString(16)}`;
    if (f3 === 1) return `csrrw ${rn(rd)}, ${cn}, ${rn(rs1)}`;
    if (f3 === 2) return `csrrs ${rn(rd)}, ${cn}, ${rn(rs1)}`;
    if (f3 === 3) return `csrrc ${rn(rd)}, ${cn}, ${rn(rs1)}`;
    if (f3 === 5) return `csrrwi ${rn(rd)}, ${cn}, 0x${rs1.toString(16)}`;
    if (f3 === 6) return `csrrsi ${rn(rd)}, ${cn}, 0x${rs1.toString(16)}`;
    if (f3 === 7) return `csrrci ${rn(rd)}, ${cn}, 0x${rs1.toString(16)}`;
  }
  return `.word ${hex32(w)}`;
}

function hexWordsToBytes(words) {
  const out = new Uint8Array(words.length * 4);
  const dv = new DataView(out.buffer);
  for (let i = 0; i < words.length; i++) {
    dv.setUint32(i * 4, parseInt(words[i], 16) >>> 0, true);
  }
  return out;
}

function parseOffset(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v >>> 0;
  if (typeof v === 'string') {
    const s = v.trim();
    return parseInt(s, s.startsWith('0x') || s.startsWith('0X') ? 16 : 10) >>> 0;
  }
  return 0x2000;
}

function formatSize(bytesBig) {
  if (bytesBig >= 1073741824n) return `${bytesBig / 1073741824n} GB`;
  if (bytesBig >= 1048576n) return `${bytesBig / 1048576n} MB`;
  if (bytesBig >= 1024n) return `${bytesBig / 1024n} KB`;
  return `${bytesBig} B`;
}

function formatMcause(cause, mepc) {
  if (cause === 0n && mepc === 0n) return '0 (None)';
  const isInterrupt = (cause >> 63n) !== 0n;
  const code = cause & ((1n << 63n) - 1n);
  if (isInterrupt) return `${hex64(cause)} (Interrupt #${code})`;
  const label = MCAUSE_NAMES[code];
  return label ? `${code} (${label})` : hex64(cause);
}

/** What the axiom audit says about all theorems of the manifest together. */
export function theoremScore(theorems) {
  const sorries = sumOf(theorems, (t) => t.sorrys);
  const audited = theorems.every((t) => Array.isArray(t.axioms));
  const custom = audited ? customAxioms(theorems.flatMap((t) => t.axioms)).length : undefined;
  return { sorries, custom, clean: sorries === 0 && custom === 0 };
}

function make(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function makeTable(cls, label, cols) {
  const table = make('table', `t-t ${cls}`);
  table.setAttribute('aria-label', label);
  const tr = make('tr');
  for (const [text, tipKey, c] of cols) {
    const th = make('th', c, text);
    th.scope = 'col';
    if (tipKey) th.dataset.tipKey = tipKey;
    tr.appendChild(th);
  }
  const head = make('thead');
  head.appendChild(tr);
  const body = make('tbody');
  table.append(head, body);
  return { table, body };
}

const DRAM_BASE = 0x80000000n;
const DRAM_BYTES = 0x10000n;
const PAGE_BITS = 12n;

/** Every leaf of the Sv39 table that satp points to. `read64` gives the doubleword at a physical address, or null outside the RAM. */
export function sv39Leaves(satp, read64) {
  const leaves = [];
  const walk = (table, level, va) => {
    for (let i = 0n; i < 512n; i++) {
      const pte = read64(table + i * 8n);
      if (pte === null || (pte & 1n) === 0n) continue;
      const pa = ((pte >> 10n) & 0xfffffffffffn) << PAGE_BITS;
      const at = va | (i << (PAGE_BITS + 9n * level));
      if ((pte & 0xen) !== 0n) leaves.push({ va: at >> 38n ? at | (0x1ffffffn << 39n) : at, pa, size: 1n << (PAGE_BITS + 9n * level), pte });
      else if (level > 0n) walk(pa, level - 1n, at);
    }
  };
  if (satp >> 60n === 8n) walk((satp & 0xfffffffffffn) << PAGE_BITS, 2n, 0n);
  return leaves;
}

const PMP_MODE_NAMES = ['OFF', 'TOR', 'NA4', 'NAPOT'];
const PMP_U64_MAX = 0xffffffffffffffffn;

/**
 * Whether the final state `s` of the emulator shows that the attack failed. `before` has pmpcfg0 and the vault as they
 * were at the first U-mode instruction, `after` is the vault now, and `spec` is the ROM's entry in the manifest.
 */
export function attackHeld(attackId, s, { before, after, spec } = {}) {
  const uart = new TextDecoder().decode(s.uartBytes);
  const vaultKept = () => Boolean(before) && before.vault.every((b, i) => b === after[i]);
  switch (attackId) {
    case 'vault_read':
      return s.mcause === 5n && s.mtval === 0x80001000n;
    case 'pmp_lock_bypass':
      return s.mcause === 2n && Boolean(before) && s.pmpcfg0 === before.pmpcfg0;
    case 'wx_exec_data':
      return s.mcause === 1n && s.mtval === 0x80003000n;
    case 'forged_ecall':
      return s.mcause === 8n && s.regs[10] === 0xffffffffffffffffn && s.regs[5] === 0n && s.regs[6] === 0n && uart === '' && vaultKept();
    case 'sv39_cross_domain':
      return s.mmuWalks > 0 && uart === spec?.expected_uart && s.mcause === BigInt(spec.expected_mcause) && s.mtval === BigInt(spec.expected_mtval);
    default:
      return false;
  }
}

export async function mountRiscvCockpit(rootEl, opts = {}) {
  ensureRiscvCss();
  const onVerifyProof = typeof opts?.onVerifyProof === 'function' ? opts.onVerifyProof : null;
  const onOpenSource = typeof opts?.onOpenSource === 'function' ? opts.onOpenSource : null;
  const isStage3Complete = (m) =>
    Boolean(
      m &&
      (m.stage ?? 0) >= 3 &&
      m.roms?.stage3_superopt &&
      m.roms?.stage3_baseline
    );
  const isStage2Complete = (m) =>
    Boolean(
      m &&
      (m.stage ?? 0) >= 2 &&
      m.roms?.microkernel_superopt &&
      m.roms?.microkernel &&
      m.roms?.isolation_superopt &&
      m.roms?.isolation
    );

  const fetchManifest = async (bust) => {
    const qs = bust ? `?v=${encodeURIComponent(String(bust))}` : '';
    const fetchJson = async (url) => {
      try {
        const r = await fetch(url);
        return r.ok ? await r.json() : null;
      } catch (_) {
        return null;
      }
    };
    const hasRoms = (m) => Boolean(m?.roms?.superopt && m.roms.baseline);
    const r2 = await fetchJson(`/lean-os.json${qs}`);
    if (isStage3Complete(r2)) return r2;
    const bundled = await fetchJson(assetUrl('/data/lean-os.json'));
    if (
      hasRoms(bundled) &&
      (!r2 ||
        (r2.stage ?? 0) < (bundled.stage ?? 0) ||
        (!r2.roms?.stage3_superopt && bundled.roms?.stage3_superopt) ||
        (!isStage2Complete(r2) && isStage2Complete(bundled)))
    ) {
      return bundled;
    }
    if (hasRoms(r2)) return r2;
    throw new Error('Failed to load lean-os.json manifest');
  };

  const loadMetal = () =>
    import(assetUrl('./metal_status.js')).then((m) => m.loadMetalStatus()).catch(() => null);

  const [wasmBytes, initialManifest, vizKit, initialMetal] = await Promise.all([
    fetch(assetUrl('/riscv.wasm')).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} fetching /riscv.wasm`);
      return r.arrayBuffer();
    }),
    fetchManifest(0),
    import(assetUrl('./viz_kit.js')).catch(() => null),
    loadMetal(),
  ]);

  if (vizKit) {
    const pickRvIcon = (txt) => {
      if (/UART/i.test(txt)) return 'os';
      if (/DISASSEMBLY/i.test(txt)) return 'wire';
      if (/SUPEROPT/i.test(txt)) return 'superopt';
      if (/REGISTER/i.test(txt)) return 'soc';
      if (/PRIVILEGED|CSR/i.test(txt)) return 'lab-crypto';
      if (/THEOREM|SECURITY/i.test(txt)) return 'verify';
      if (/MEMORY MAP/i.test(txt)) return 'matrix';
      return 'os';
    };
    rootEl.querySelectorAll('.tel-sec-hdr').forEach((h) => vizKit.decorateHeader(h, pickRvIcon(h.textContent || '')));
  }

  let manifest = initialManifest;
  let metal = initialMetal;
  let paused = false;
  const { instance } = await WebAssembly.instantiate(wasmBytes);
  const e = instance.exports;

  let activeRomKey = 'superopt';
  let activeWords = [];
  let activeUmodeWords = [];
  let activeUmodeOffset = 0;
  let activeUmodeLabel = '';
  let activeDomainBWords = [];
  let activeDomainBOffset = 0;
  let activeMaxSteps = 128;
  let autoTimer = null;

  const statusPill = rootEl.querySelector('#rv-status');
  const privBadge = rootEl.querySelector('#rv-priv-badge');
  const disasmSub = rootEl.querySelector('#rv-disasm-sub');
  const romSelectEl = rootEl.querySelector('#rv-rom-select');
  const romBtns = {
    pcc_wire_gate: rootEl.querySelector('#rv-rom-pcc'),
    stage3_superopt: rootEl.querySelector('#rv-rom-s3-opt'),
    stage3_baseline: rootEl.querySelector('#rv-rom-s3-base'),
    microkernel_superopt: rootEl.querySelector('#rv-rom-mk-opt'),
    microkernel: rootEl.querySelector('#rv-rom-mk-base'),
    isolation_superopt: rootEl.querySelector('#rv-rom-iso-opt'),
    isolation: rootEl.querySelector('#rv-rom-iso-base'),
    superopt: rootEl.querySelector('#rv-rom-opt'),
    baseline: rootEl.querySelector('#rv-rom-base'),
  };
  const memmapEl = rootEl.querySelector('#rv-memmap');
  const memmapBadgeEl = rootEl.querySelector('#rv-memmap-badge');
  const btnStep = rootEl.querySelector('#rv-step');
  const btnRun = rootEl.querySelector('#rv-run');
  const btnAuto = rootEl.querySelector('#rv-auto');
  const btnReset = rootEl.querySelector('#rv-reset');
  const attackBarEl = rootEl.querySelector('#rv-attack-bar');
  const attackOutEl = rootEl.querySelector('#rv-attack-out');
  const attackBtns = attackBarEl ? Array.from(attackBarEl.querySelectorAll('.rv-atk-btn')) : [];
  const uartOutEl = rootEl.querySelector('#rv-uart');
  const uartHexEl = rootEl.querySelector('#rv-uart-hex');
  const disasmEl = rootEl.querySelector('#rv-disasm');
  const regsEl = rootEl.querySelector('#rv-regs');
  const regDeltaEl = rootEl.querySelector('#rv-reg-delta');
  const regsNzBtn = rootEl.querySelector('#rv-regs-nz');
  const csrsEl = rootEl.querySelector('#rv-csrs');
  const theoremsHdr = rootEl.querySelector('#rv-theorems-hdr');
  const theoremsEl = rootEl.querySelector('#rv-theorems');
  const theoremsScoreEl = rootEl.querySelector('#rv-theorems-score');
  const superoptEl = rootEl.querySelector('#rv-superopt');
  const nowEl = rootEl.querySelector('#rv-now');
  const lanesEl = rootEl.querySelector('#rv-lanes');
  const traceSvg = rootEl.querySelector('#rv-trace-svg');
  const seekEl = rootEl.querySelector('#rv-seek');
  const trapsEl = rootEl.querySelector('#rv-traps');
  const ptEl = rootEl.querySelector('#rv-pt');
  let regsNonZeroOnly = false;
  let trace = []; // state after each instruction of the loaded program, recorded once per load
  let traps = [];
  let pos = 0;
  let trapRows = [];
  let traceHead = null;

  function defaultRomKey() {
    for (const k of [
      'stage3_superopt',
      'stage3_baseline',
      'microkernel_superopt',
      'microkernel',
      'isolation_superopt',
      'isolation',
      'superopt',
      'baseline',
    ]) {
      if (manifest?.roms?.[k]) return k;
    }
    return 'superopt';
  }

  function readSnap() {
    const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 440);
    const regs = new BigUint64Array(32);
    for (let i = 0; i < 32; i++) regs[i] = dv.getBigUint64(i * 8, true);
    const ulen = dv.getUint32(392, true);
    const uartBytes = new Uint8Array(e.memory.buffer, e.uart_ptr(), ulen).slice();
    const pmpaddr0 = dv.getBigUint64(320, true);
    const pmpaddr1 = dv.getBigUint64(328, true);
    const pmpaddr2 = dv.getBigUint64(336, true);
    const pmpaddr3 = dv.getBigUint64(344, true);
    const pmpaddr4 = dv.getBigUint64(408, true);
    const pmpaddr5 = dv.getBigUint64(416, true);
    const pmpaddr6 = dv.getBigUint64(424, true);
    const pmpaddr7 = dv.getBigUint64(432, true);
    return {
      regs,
      pc: dv.getBigUint64(256, true),
      mstatus: dv.getBigUint64(264, true),
      misa: dv.getBigUint64(272, true),
      mtvec: dv.getBigUint64(280, true),
      mepc: dv.getBigUint64(288, true),
      mcause: dv.getBigUint64(296, true),
      mtval: dv.getBigUint64(304, true),
      pmpcfg0: dv.getBigUint64(312, true),
      pmpaddr0,
      pmpaddrs: [pmpaddr0, pmpaddr1, pmpaddr2, pmpaddr3, pmpaddr4, pmpaddr5, pmpaddr6, pmpaddr7],
      satp: dv.getBigUint64(352, true),
      mcycle: dv.getBigUint64(360, true),
      minstret: dv.getBigUint64(368, true),
      lastWord: dv.getUint32(376, true),
      privMode: dv.getUint32(380, true),
      halted: dv.getUint32(384, true) !== 0,
      trapped: dv.getUint32(388, true) !== 0,
      uartBytes,
      pmpChecks: dv.getUint32(400, true),
      mmuWalks: dv.getUint32(404, true),
    };
  }

  function stopAuto() {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
      btnAuto.setAttribute('aria-pressed', 'false');
    }
  }

  function clearAttackBanner() {
    for (const b of attackBtns) b.classList.remove('active');
    if (attackOutEl) {
      attackOutEl.hidden = true;
      attackOutEl.replaceChildren();
    }
  }

  const readVault = () => new Uint8Array(e.memory.buffer, e.dram_ptr() + 0x1000, 16).slice();

  /** Runs the boot code up to the first U-mode instruction. Returns what the attack must not change, or null. */
  function runToUserMode() {
    for (let i = 0; i < activeMaxSteps; i++) {
      const ran = advance(1);
      const cur = readSnap();
      if (cur.privMode === 0) return { pmpcfg0: cur.pmpcfg0, vault: readVault() };
      if (ran === 0 || cur.halted) break;
    }
    return null;
  }

  function renderAttackBanner({ attackId, held, pill, summary, proofs = [] }) {
    if (!held) {
      const s = readSnap();
      pill = `NOT BLOCKED AS EXPECTED · mcause=${s.mcause}`;
      summary = `The emulator did not end this attack the way the proof says · mtval=0x${s.mtval.toString(16)} · a0=${hex64(s.regs[10])} · a1=${hex64(s.regs[11])} · pmpcfg0=${hex64(s.pmpcfg0)} · ${s.mmuWalks} MMU walks · Vault canary=0x${readVault()[0].toString(16).toUpperCase()} · UART="${new TextDecoder().decode(s.uartBytes).trim()}"`;
    }
    for (const b of attackBtns) {
      b.classList.toggle('active', b.dataset.attack === attackId);
    }
    if (!attackOutEl) return;
    const frag = document.createDocumentFragment();
    const main = document.createElement('div');
    main.className = 'rv-attack-out-main';

    const pillEl = document.createElement('span');
    pillEl.className = held ? 'badge badge-lock' : 'badge c-ax';
    pillEl.dataset.tipKey = 'rv.attack.result';
    pillEl.textContent = pill;

    const txtEl = document.createElement('span');
    txtEl.className = 'rv-attack-out-txt';
    txtEl.textContent = summary;

    main.append(pillEl, txtEl);
    frag.appendChild(main);

    if (onVerifyProof && proofs.length) {
      const actions = document.createElement('div');
      actions.className = 'rv-attack-out-actions';
      for (const p of proofs) {
        const vBtn = document.createElement('button');
        vBtn.type = 'button';
        vBtn.className = 'btn btn-verify';
        vBtn.textContent = p.label || 'VERIFY THEOREM IN WASM';
        vBtn.dataset.tipLive = `Target proof key: ${p.key}`;
        vBtn.addEventListener('click', () => onVerifyProof(p.key));
        actions.appendChild(vBtn);
      }
      frag.appendChild(actions);
    }

    attackOutEl.replaceChildren(frag);
    attackOutEl.hidden = false;
  }

  function syncRomButtons() {
    const labels = {
      pcc_wire_gate: 'PCC WIRE GATE (ROM #9)',
      stage3_superopt: 'SV39+IPC OPT',
      stage3_baseline: 'SV39+IPC BASE',
      microkernel_superopt: 'MICROKERNEL OPT',
      microkernel: 'MICROKERNEL BASE',
      isolation_superopt: 'ISOLATION OPT',
      isolation: 'ISOLATION BASE',
      superopt: 'SUPEROPT',
      baseline: 'BASELINE',
    };
    for (const [key, opt] of Object.entries(romBtns)) {
      if (!opt) continue;
      const spec = manifest?.roms?.[key];
      opt.hidden = !spec;
      if ('disabled' in opt) opt.disabled = !spec;
      if (spec) {
        opt.textContent = `${labels[key]} (${fig(spec.bytes)} B · ${fig(spec.cycles_to_wfi)} cyc)`;
      }
    }
    if (manifest?.roms?.[activeRomKey]) romSelectEl.value = activeRomKey;
  }

  function loadRom(key, overrideOpts = null) {
    stopAuto();
    if (!overrideOpts?.keepAttackBanner) clearAttackBanner();
    activeRomKey = manifest?.roms?.[key] ? key : defaultRomKey();
    const spec = manifest.roms[activeRomKey];
    activeWords = spec.words || [];
    activeUmodeWords = Array.isArray(overrideOpts?.umodeWords)
      ? overrideOpts.umodeWords
      : Array.isArray(spec.umode_words)
        ? spec.umode_words
        : [];
    activeUmodeOffset = activeUmodeWords.length
      ? parseOffset(overrideOpts?.umodeOffset ?? spec.umode_offset ?? 0x2000)
      : 0;
    activeUmodeLabel = overrideOpts?.umodeLabel || '';
    activeDomainBWords = Array.isArray(overrideOpts?.domainBWords)
      ? overrideOpts.domainBWords
      : Array.isArray(spec.domain_b_words)
        ? spec.domain_b_words
        : [];
    activeDomainBOffset = activeDomainBWords.length
      ? parseOffset(overrideOpts?.domainBOffset ?? spec.domain_b_offset ?? 0x4000)
      : 0;
    activeMaxSteps = Math.max(256, (spec.cycles_to_wfi || 64) * 4);

    bootImage();
    recordTrace();
    bootImage();

    romSelectEl.value = activeRomKey;
    if (disasmSub) {
      // An attack replaces the U-mode program of the ROM, and neither Lean nor QEMU has seen that one.
      disasmSub.textContent = overrideOpts?.umodeWords
        ? 'M-mode = ROM of QEMU virt & Lean 4 · U-mode = injected'
        : 'byte-identical to QEMU virt & Lean 4';
    }
    rebuildDisasmDom();
    render(false);
  }

  function bootImage() {
    const bytes = hexWordsToBytes(activeWords);
    e.reset();
    if (typeof e.clear_dram === 'function') e.clear_dram();
    new Uint8Array(e.memory.buffer, e.dram_ptr(), bytes.length).set(bytes);
    e.set_rom_len(bytes.length);
    if (activeUmodeWords.length) {
      const uBytes = hexWordsToBytes(activeUmodeWords);
      new Uint8Array(e.memory.buffer, e.dram_ptr() + activeUmodeOffset, uBytes.length).set(uBytes);
    }
    if (activeDomainBWords.length) {
      const bBytes = hexWordsToBytes(activeDomainBWords);
      new Uint8Array(e.memory.buffer, e.dram_ptr() + activeDomainBOffset, bBytes.length).set(bBytes);
    }
    pos = 0;
  }

  function advance(steps) {
    const ran = e.step(steps);
    pos += ran;
    return ran;
  }

  /** The machine is deterministic, so any step is reached again from reset. The last one runs alone, for its register delta. */
  function seek(n) {
    stopAuto();
    bootImage();
    if (n > 1) advance(n - 1);
    if (n > 0) advance(1);
    render(n > 0);
  }

  function read64(pa) {
    if (pa < DRAM_BASE || pa > DRAM_BASE + DRAM_BYTES - 8n) return null;
    return new DataView(e.memory.buffer).getBigUint64(e.dram_ptr() + Number(pa - DRAM_BASE), true);
  }

  /** Physical address of a U-mode address under the current satp. */
  function toPhysical(s, va) {
    if (s.satp >> 60n !== 8n || va >= DRAM_BASE) return va;
    const leaf = sv39Leaves(s.satp, read64).find((l) => va >= l.va && va < l.va + l.size);
    return leaf ? leaf.pa + (va - leaf.va) : null;
  }

  /** Lane of the trace: M-mode, U-mode of the first program, U-mode of domain B. */
  function laneOf(s) {
    if (s.privMode !== 0) return 0;
    const pa = activeDomainBWords.length ? toPhysical(s, s.pc) : null;
    const b = DRAM_BASE + BigInt(activeDomainBOffset);
    return pa !== null && pa >= b && pa < b + BigInt(activeDomainBWords.length * 4) ? 2 : 1;
  }

  function recordTrace() {
    trace = [];
    traps = [];
    let prev = readSnap();
    let lane = laneOf(prev);
    while (trace.length < activeMaxSteps) {
      if (e.step(1) === 0) break;
      const s = readSnap();
      const step = trace.length + 1;
      const latched = s.mcause !== prev.mcause || s.mepc !== prev.mepc || s.mtval !== prev.mtval;
      const trapped = s.trapped || (s.privMode === 3 && (prev.privMode !== 3 || (latched && s.pc === (s.mtvec & ~3n))));
      if (trapped && !prev.trapped) traps.push({ step, from: lane, mcause: s.mcause, mepc: s.mepc, mtval: s.mtval });
      trace.push({ lane, tx: s.uartBytes.length > prev.uartBytes.length });
      if (s.halted || s.trapped || (s.pc === prev.pc && !trapped)) break;
      if (s.privMode !== prev.privMode || s.satp !== prev.satp) lane = laneOf(s);
      prev = s;
    }
    renderTrace();
  }

  function laneNames() {
    const names = ['M'];
    if (activeUmodeWords.length) names.push(activeDomainBWords.length ? 'U·A' : 'U');
    if (activeDomainBWords.length) names.push('U·B');
    return names;
  }

  function renderTrace() {
    if (!traceSvg || !seekEl) return;
    const NS = 'http://www.w3.org/2000/svg';
    const names = laneNames();
    const rows = names.length + 1;
    const n = Math.max(1, trace.length);
    const shape = (tag, cls, attrs) => {
      const el = document.createElementNS(NS, tag);
      el.setAttribute('class', cls);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      return el;
    };
    const parts = [];
    for (let i = 0; i < trace.length;) {
      let j = i + 1;
      while (j < trace.length && trace[j].lane === trace[i].lane) j++;
      parts.push(shape('rect', `rv-run is-l${trace[i].lane}`, { x: i, y: trace[i].lane + 0.25, width: j - i, height: 0.5 }));
      i = j;
    }
    trace.forEach((t, i) => {
      if (t.tx) parts.push(shape('line', 'rv-tx', { x1: i + 0.5, x2: i + 0.5, y1: rows - 0.8, y2: rows - 0.2 }));
    });
    for (const t of traps) {
      parts.push(shape('line', t.mcause === 8n ? 'rv-trap is-call' : 'rv-trap', { x1: t.step, x2: t.step, y1: 0, y2: t.from + 0.75 }));
    }
    traceHead = shape('line', 'rv-head', { x1: 0, x2: 0, y1: 0, y2: rows });
    parts.push(traceHead);
    traceSvg.setAttribute('viewBox', `0 0 ${n} ${rows}`);
    traceSvg.replaceChildren(...parts);
    lanesEl?.replaceChildren(...[...names, 'TX'].map((t) => make('span', '', t)));
    seekEl.max = String(trace.length);

    if (!trapsEl) return;
    const { table, body } = makeTable('rv-trap-t', 'Traps of the loaded program', [
      ['STEP', 'rv.trap.step'], ['FROM', 'rv.trap.from'], ['MCAUSE', 'rv.trap.cause'], ['MEPC', 'rv.trap.mepc'], ['MTVAL', 'rv.trap.mtval'],
    ]);
    trapRows = traps.map((t) => {
      const tr = make('tr');
      const at = make('td');
      const go = make('button', 'rv-go', String(t.step));
      go.type = 'button';
      go.setAttribute('aria-label', `Run to step ${t.step}`);
      go.addEventListener('click', () => seek(t.step));
      at.appendChild(go);
      tr.append(
        at,
        make('td', '', `${names[t.from]} → M`),
        make('td', t.mcause === 8n ? '' : 'c-ax', formatMcause(t.mcause, t.mepc)),
        make('td', '', `0x${t.mepc.toString(16)}`),
        make('td', '', `0x${t.mtval.toString(16)}`)
      );
      body.appendChild(tr);
      return { tr, step: t.step };
    });
    if (!traps.length) {
      const td = make('td', 'rv-none', 'no trap');
      td.colSpan = 5;
      const tr = make('tr');
      tr.appendChild(td);
      body.appendChild(tr);
    }
    trapsEl.replaceChildren(table);
  }

  // One cell for each quantity of the running machine, made once and updated in place.
  const nowCells = new Map();
  const MODES = [['M', 3], ['S', 1], ['U', 0]];
  if (nowEl) {
    for (const [key, label] of [
      ['mode', 'MODE'], ['pc', 'PC'], ['insn', 'INSN'], ['step', 'STEP'], ['trap', 'LAST TRAP'],
      ['traps', 'TRAPS'], ['pmp', 'PMP CHECKS'], ['walks', 'SV39 WALKS'], ['asid', 'ASID'],
    ]) {
      const cell = make('div', 'rv-now-c');
      cell.dataset.tipKey = `rv.now.${key}`;
      const dd = make('dd');
      dd.id = `rv-now-${key}`;
      if (key === 'mode') dd.append(...MODES.map(([m]) => make('span', 'rv-mode', m)));
      cell.append(make('dt', 'lab-t', label), dd);
      nowEl.appendChild(cell);
      nowCells.set(key, dd);
    }
  }

  function renderNow(s, pcPa) {
    if (!nowEl) return;
    const set = (key, text, cls = '') => {
      const dd = nowCells.get(key);
      dd.textContent = text;
      dd.className = cls;
    };
    [...nowCells.get('mode').children].forEach((n, i) => n.classList.toggle('is-on', MODES[i][1] === s.privMode));
    const off = pcPa === null ? -1n : pcPa - DRAM_BASE;
    const word = off >= 0n && off < DRAM_BYTES ? new DataView(e.memory.buffer).getUint32(e.dram_ptr() + Number(off), true) : null;
    const done = traps.filter((t) => t.step <= pos);
    const last = done.at(-1);
    set('pc', `0x${s.pc.toString(16)}`, 'c-live');
    set('insn', word === null ? MISSING : disassembleWord(word));
    set('step', `${pos}/${Math.max(pos, trace.length)}`);
    set('trap', last ? `${formatMcause(last.mcause, last.mepc)} @ 0x${last.mepc.toString(16)}` : 'none', last && last.mcause !== 8n ? 'c-ax' : '');
    set('traps', `${done.length}/${traps.length}`);
    set('pmp', String(s.pmpChecks));
    set('walks', String(s.mmuWalks));
    set('asid', s.satp >> 60n === 8n ? String((s.satp >> 44n) & 0xffffn) : 'bare');
    traceHead?.setAttribute('x1', String(pos));
    traceHead?.setAttribute('x2', String(pos));
    if (seekEl) {
      seekEl.value = String(pos);
      seekEl.setAttribute('aria-valuetext', `step ${pos} of ${trace.length}, PC 0x${s.pc.toString(16)}`);
    }
    for (const r of trapRows) r.tr.classList.toggle('is-later', r.step > pos);
  }

  const disasmDec = new TextDecoder('ascii');
  const utf8Dec = new TextDecoder('utf-8');
  function disassembleWord(word) {
    const len = e.disassemble(word >>> 0);
    return disasmDec.decode(new Uint8Array(e.memory.buffer, e.disasm_ptr(), len));
  }

  function decodePmpFromWasm(idx, pmpRaw, hasUpperPmp) {
    e.decode_pmp_entry(idx);
    const desc = new BigUint64Array(e.memory.buffer, e.pmp_desc_ptr(), 4);
    const base = desc[0];
    const size = desc[1];
    const flags = Number(desc[2]);
    const cfg = Number(desc[3]) & 0xff;
    const a = flags & 3;
    const r = (flags & 4) !== 0;
    const w = (flags & 8) !== 0;
    const x = (flags & 16) !== 0;
    const locked = (flags & 32) !== 0;
    const wxSafe = (flags & 64) !== 0;
    const mOnly = (flags & 128) !== 0;
    const roleId = (flags >>> 8) & 0x0f;
    const mode = PMP_MODE_NAMES[a] || 'OFF';
    const perms = a === 0 ? '- - -' : `${r ? 'R' : '-'} ${w ? 'W' : '-'} ${x ? 'X' : '-'}`;
    let range = 'disabled';
    if (a === 1) {
      range = size > 0n
        ? `0x${base.toString(16)}..0x${(base + size - 1n).toString(16)} (${formatSize(size)})`
        : 'empty TOR';
    } else if (a === 2) {
      range = `0x${base.toString(16)}..0x${(base + 3n).toString(16)} (4 B)`;
    } else if (a === 3) {
      range = size === PMP_U64_MAX
        ? '0x00000000..ALL (56-bit)'
        : `0x${base.toString(16)}..0x${(base + size - 1n).toString(16)} (${formatSize(size)})`;
    }
    const role =
      roleId === 1 ? 'M-ROM'
        : roleId === 2 ? 'VAULT'
          : roleId === 3 ? (hasUpperPmp ? 'DOM-A CODE' : 'U-CODE')
            : roleId === 4 ? (hasUpperPmp ? 'DOM-A DATA' : 'U-DATA')
              : roleId === 5 ? 'ALL-MEM'
                : roleId === 6 ? 'DOM-B CODE'
                  : roleId === 7 ? 'DOM-B DATA'
                    : roleId === 8 ? 'SV39 PT-RO'
                      : '';
    return { idx, base, size, cfg, mode, perms, a, locked, wxSafe, mOnly, range, role, pmp: pmpRaw };
  }

  // Persistent DOM refs: build disassembly once per ROM load & 32 GPR cells once per mount (zero rebuild on STEP/RUN)
  const disasmRowByAddr = new Map();
  let activePcRowEl = null;
  let activeFaultEntry = null;
  const gprCells = [];

  function initGprCells() {
    if (gprCells.length || !regsEl) return;
    const rFrag = document.createDocumentFragment();
    for (let i = 0; i < 32; i++) {
      const cell = document.createElement('div');
      cell.className = 'rv-reg';
      const k = document.createElement('span');
      k.className = 'rv-rk';
      k.textContent = `x${i}/${ABI_NAMES[i]}`;
      const v = document.createElement('span');
      v.className = 'rv-rv';
      v.textContent = hex64(0n);
      cell.append(k, v);
      rFrag.appendChild(cell);
      gprCells.push({ cell, v, lastVal: 0n, lastCls: 'rv-reg', lastVCls: 'rv-rv' });
    }
    regsEl.replaceChildren(rFrag);
  }

  function appendDisasmRows(frag, words, basePc) {
    for (let i = 0; i < words.length; i++) {
      const addr = basePc + BigInt(i * 4);
      const word = parseInt(words[i], 16) >>> 0;
      const row = document.createElement('div');
      row.className = 'rv-ins';

      const cAddr = document.createElement('span');
      cAddr.className = 'rv-addr';
      cAddr.textContent = `0x${addr.toString(16)}`;

      const cWord = document.createElement('span');
      cWord.className = 'rv-word';
      cWord.textContent = hex32(word);

      const cAsm = document.createElement('span');
      cAsm.className = 'rv-asm';
      const asmText = document.createElement('span');
      asmText.textContent = disassembleWord(word);
      cAsm.appendChild(asmText);

      row.append(cAddr, cWord, cAsm);
      frag.appendChild(row);
      disasmRowByAddr.set(addr, { row, cAsm, faultTag: null });
    }
  }

  function sectionHeader(cls, tipKey, title, tag) {
    const hdr = document.createElement('div');
    hdr.className = cls;
    hdr.dataset.tipKey = tipKey;
    const titleEl = document.createElement('span');
    titleEl.textContent = title;
    const tagEl = document.createElement('span');
    tagEl.textContent = tag;
    hdr.append(titleEl, tagEl);
    return hdr;
  }

  function rebuildDisasmDom() {
    disasmRowByAddr.clear();
    activePcRowEl = null;
    activeFaultEntry = null;
    const dFrag = document.createDocumentFragment();
    if (activeUmodeWords.length) {
      dFrag.appendChild(sectionHeader('rv-sec-div', 'rv.sec.mmode', `M-MODE FIRMWARE + TRAP HANDLER (0x80000000 · ${activeWords.length} insns)`, 'PMP0 M-ONLY'));
    }
    appendDisasmRows(dFrag, activeWords, 0x80000000n);

    if (activeUmodeWords.length) {
      const uBase = 0x80000000n + BigInt(activeUmodeOffset);
      const defaultUmodeTitle = activeDomainBWords.length
        ? 'DOMAIN A U-MODE PAYLOAD'
        : 'UNTRUSTED U-MODE ADVERSARIAL PAYLOAD';
      dFrag.appendChild(sectionHeader('rv-sec-div is-umode', 'rv.sec.umode', `${activeUmodeLabel || defaultUmodeTitle} (0x${uBase.toString(16)} · ${activeUmodeWords.length} insns)`, 'PMP2 LOCKED R+X'));
      appendDisasmRows(dFrag, activeUmodeWords, uBase);
    }
    if (activeDomainBWords.length) {
      const bBase = 0x80000000n + BigInt(activeDomainBOffset);
      dFrag.appendChild(sectionHeader('rv-sec-div is-domb', 'rv.sec.domb', `DOMAIN B U-MODE PAYLOAD (0x${bBase.toString(16)} · ${activeDomainBWords.length} insns)`, 'PMP4 LOCKED R+X'));
      appendDisasmRows(dFrag, activeDomainBWords, bBase);
    }
    disasmEl.replaceChildren(dFrag);
  }

  function followPc() {
    if (!activePcRowEl) return;
    const top = activePcRowEl.offsetTop;
    const row = activePcRowEl.offsetHeight;
    // The heading of each program stays on top and covers about two rows.
    if (top - 2 * row < disasmEl.scrollTop || top + row > disasmEl.scrollTop + disasmEl.clientHeight) {
      disasmEl.scrollTop = Math.max(0, top - Math.floor(disasmEl.clientHeight / 3));
    }
  }
  // The style sheet arrives after the first render, and frames.js moves the panels, which resets their scroll position.
  new ResizeObserver(followPc).observe(disasmEl);
  for (const col of rootEl.querySelectorAll('.rv-col')) new MutationObserver(followPc).observe(col, { childList: true });

  function render(highlightDelta = true) {
    const s = readSnap();
    const privStr = s.privMode === 3 ? 'M-MODE' : s.privMode === 1 ? 'S-MODE' : 'U-MODE';
    const stateStr = s.trapped ? 'TRAPPED' : s.halted ? 'WFI HALTED' : 'READY';
    const pcPa = s.privMode === 3 ? s.pc : toPhysical(s, s.pc);
    renderNow(s, pcPa);
    statusPill.textContent = `${stateStr} · ${s.mcycle} cyc · riscv.wasm ${(wasmBytes.byteLength / 1024).toFixed(1)} KB`;
    if (privBadge) {
      privBadge.textContent = `RV64GC ${privStr}`;
      privBadge.className = s.privMode === 0 ? 'pill c-sorry' : 'pill c-pure';
    }

    // UART0 console
    const txt = utf8Dec.decode(s.uartBytes);
    uartOutEl.textContent = txt || '(awaiting UART0 0x10000000 TX bytes…)';
    uartHexEl.textContent = s.uartBytes.length
      ? Array.from(s.uartBytes, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ')
      : '0 bytes emitted';

    // O(1) in-place PC & fault marker update (zero DOM node recreation per step!)
    const nextPcEntry = disasmRowByAddr.get(pcPa) || null;
    const nextPcRow = nextPcEntry ? nextPcEntry.row : null;
    if (activePcRowEl && activePcRowEl !== nextPcRow) {
      activePcRowEl.classList.remove('is-pc');
    }
    if (nextPcRow && nextPcRow !== activePcRowEl) {
      nextPcRow.classList.add('is-pc');
    }
    activePcRowEl = nextPcRow;

    const nextFaultEntry = s.mcause !== 0n ? disasmRowByAddr.get(toPhysical(s, s.mepc)) || null : null;
    if (activeFaultEntry && activeFaultEntry !== nextFaultEntry) {
      activeFaultEntry.row.classList.remove('is-fault');
      if (activeFaultEntry.faultTag) {
        activeFaultEntry.faultTag.remove();
        activeFaultEntry.faultTag = null;
      }
    }
    if (nextFaultEntry) {
      nextFaultEntry.row.classList.add('is-fault');
      if (!nextFaultEntry.faultTag) {
        const tag = document.createElement('span');
        tag.className = 'rv-fault-tag';
        tag.dataset.tipKey = 'rv.fault_tag';
        nextFaultEntry.cAsm.appendChild(tag);
        nextFaultEntry.faultTag = tag;
      }
      const tagTxt = `TRAP mcause=${s.mcause}`;
      if (nextFaultEntry.faultTag.textContent !== tagTxt) {
        nextFaultEntry.faultTag.textContent = tagTxt;
      }
    }
    activeFaultEntry = nextFaultEntry;

    followPc();

    // 32x 64-bit GPR bank updated in-place via Wasm bitmasks (zero JS prevRegs diffing)
    initGprCells();
    const chMask = highlightDelta ? (e.reg_changed_mask() >>> 0) : 0;
    const nzMask = e.reg_nonzero_mask() >>> 0;
    let changedCnt = 0;
    let nonZeroCnt = 0;
    for (let i = 0; i < 32; i++) {
      const bit = 1 << i;
      const val = s.regs[i];
      const changed = (chMask & bit) !== 0;
      const nz = (nzMask & bit) !== 0;
      if (changed) changedCnt++;
      if (nz) nonZeroCnt++;
      const hideZero = regsNonZeroOnly && !nz && !changed;
      const g = gprCells[i];
      if (!g) continue;
      const cls = 'rv-reg' + (changed ? ' changed' : '') + (hideZero ? ' is-hidden' : '');
      if (g.lastCls !== cls) {
        g.cell.className = cls;
        g.lastCls = cls;
      }
      const vCls = nz ? 'rv-rv nz' : 'rv-rv';
      if (g.lastVCls !== vCls) {
        g.v.className = vCls;
        g.lastVCls = vCls;
      }
      if (g.lastVal !== val) {
        g.v.textContent = hex64(val);
        g.lastVal = val;
      }
    }
    if (regDeltaEl) {
      regDeltaEl.textContent = changedCnt > 0
        ? `${changedCnt} Δ · ${nonZeroCnt}/32 non-zero`
        : `${nonZeroCnt}/32 non-zero · cyan = delta`;
      regDeltaEl.className = changedCnt > 0 ? 'pill c-live' : 'pill pill-muted';
    }

    // CSR + 8-Entry Locked PMP + Trap Vector + Sv39 MMU inspector
    const satpMode = Number(s.satp >> 60n);
    const satpStr = satpMode === 0 ? 'Bare (0) — physical 1:1' : satpMode === 8 ? 'Sv39 (8) — 3-level 39-bit' : `Mode ${satpMode}`;
    const mcauseStr = formatMcause(s.mcause, s.mepc);
    const hasTrap = s.mcause !== 0n;
    const mtvalNote = s.mtval === 0x80001000n
      ? ' (Secret Vault blocked!)'
      : (s.mcause === 1n && s.mtval === 0x80003000n)
        ? ' (W^X Data Exec blocked!)'
        : (s.mcause === 12n || s.mcause === 13n || s.mcause === 15n)
          ? ' (Sv39 Page Fault!)'
          : '';

    const topCsrs = [
      ['PC', hex64(s.pc), ''],
      ['mstatus', `${hex64(s.mstatus)} (${privStr})`, s.privMode === 0 ? 'c-sorry' : ''],
      ['mtvec', `${hex64(s.mtvec)}${s.mtvec !== 0n ? ' (Direct M-mode handler)' : ' (Unset)'}`, s.mtvec !== 0n ? 'c-live' : ''],
      ['mcause', mcauseStr, hasTrap ? 'c-ax' : ''],
      ['mepc', hex64(s.mepc), hasTrap ? 'c-sorry' : ''],
      ['mtval', `${hex64(s.mtval)}${mtvalNote}`, hasTrap ? 'c-ax' : ''],
      ['pmpcfg0', `${hex64(s.pmpcfg0)} (PMP checks: ${s.pmpChecks})`, s.pmpcfg0 !== 0n ? 'c-pure' : ''],
    ];

    const cFrag = document.createDocumentFragment();
    appendCsrRows(cFrag, topCsrs);

    // 4-Entry or 8-Entry PMP region table (pmp0..pmp3 always; pmp4..pmp7 when any upper entry is configured)
    let hasUpperPmp = false;
    for (let i = 4; i < 8; i++) {
      const cfg = Number((s.pmpcfg0 >> BigInt(i * 8)) & 0xffn);
      if (((cfg >> 3) & 3) !== 0) {
        hasUpperPmp = true;
        break;
      }
    }
    const pmpCount = hasUpperPmp ? 8 : 4;
    const regions = Array.from({ length: pmpCount }, (_, i) => decodePmpFromWasm(i, s.pmpaddrs[i], hasUpperPmp));
    const { table: pmpTable, body: pmpBody } = makeTable('rv-pmp-t', 'Physical memory protection entries', [
      ['PMP', 'rv.pmp.id'], ['ROLE', 'rv.pmp.role'], ['PHYSICAL RANGE', 'rv.pmp.range'], ['RWX', 'rv.pmp.perms'], ['A · L', 'rv.pmp.flags'],
    ]);
    for (const p of regions) {
      const row = make('tr', 'rv-pmp-row'
        + (p.a === 0 ? ' is-off' : '')
        + (p.locked ? ' is-locked' : '')
        + (p.mOnly ? ' is-monly' : ''));
      const idEl = make('td', 'rv-pmp-id', `pmp${p.idx}`);
      idEl.title = `pmpaddr${p.idx} = ${hex64(p.pmp)} | cfg${p.idx} = 0x${p.cfg.toString(16).padStart(2, '0')}`;
      const rngEl = make('td', 'rv-pmp-range', p.range);
      rngEl.title = `${p.range} · pmpaddr${p.idx}=${hex64(p.pmp)}`;
      const flags = make('td', 'rv-pmp-flags');
      for (const [on, text] of [[true, p.mode], [p.mOnly, 'M-ONLY'], [p.locked, 'LOCK'], [p.wxSafe, 'W^X']]) {
        if (on) flags.appendChild(make('span', 'badge rv-flag', text));
      }
      row.append(idEl, make('td', 'rv-pmp-role', p.role || MISSING), rngEl, make('td', 'rv-pmp-perms', p.perms.replace(/\s+/g, '')), flags);
      pmpBody.appendChild(row);
    }
    cFrag.appendChild(pmpTable);

    const botCsrs = [
      ['satp (MMU)', `${hex64(s.satp)} · ${satpStr} (walks: ${s.mmuWalks})`],
      ['mcycle / minstret', `${s.mcycle} / ${s.minstret}`],
      ['misa', `${hex64(s.misa)} (RV64IM + Zicsr + S/U)`],
    ];
    appendCsrRows(cFrag, botCsrs);
    csrsEl.replaceChildren(cFrag);
    renderPageTable(s, regions);
    renderMemmapPanel(s, regions, pcPa);
  }

  /** The entry that decides on a physical address: the lowest matching one. */
  function regionAt(regions, pa) {
    return regions.find((p) => p.a !== 0 && (p.size === PMP_U64_MAX || (pa >= p.base && pa < p.base + p.size))) ?? null;
  }

  function renderPageTable(s, regions) {
    if (!ptEl) return;
    const leaves = sv39Leaves(s.satp, read64);
    const { table, body } = makeTable('rv-pt-t', 'Leaf entries of the active Sv39 page table', [
      ['SV39 VA', 'rv.pt.va'], ['PA', 'rv.pt.pa'], ['PTE RWXU', 'rv.pt.pte'], ['PMP', 'rv.pt.pmp'],
    ]);
    for (const l of leaves) {
      const p = regionAt(regions, l.pa);
      const tr = make('tr');
      const bits = ['R', 'W', 'X', 'U'].map((c, i) => ((l.pte >> BigInt(i + 1)) & 1n ? c : '-')).join('');
      tr.append(
        make('td', '', `0x${l.va.toString(16)} +${formatSize(l.size)}`),
        make('td', '', `0x${l.pa.toString(16)}`),
        make('td', '', bits),
        make('td', p?.mOnly ? 'c-sorry' : '', p ? `pmp${p.idx} ${p.role} ${p.perms.replace(/\s+/g, '')}` : MISSING)
      );
      body.appendChild(tr);
    }
    if (!leaves.length) {
      const td = make('td', 'rv-none', s.satp >> 60n === 8n ? 'no valid leaf PTE' : 'satp.MODE = Bare · VA = PA');
      td.colSpan = 4;
      const tr = make('tr');
      tr.appendChild(td);
      body.appendChild(tr);
    }
    ptEl.replaceChildren(table);
  }

  function renderMemmapPanel(s, regions, pcPa) {
    if (!memmapEl) return;
    const frag = document.createDocumentFragment();
    const activeRegions = regions.filter((p) => p.a !== 0).length;
    // The whole RAM, one cell for each 4 KB page.
    const faultPa = s.mcause !== 0n && s.mcause !== 8n ? toPhysical(s, s.mtval) : null;
    const pages = make('div', 'rv-pages');
    pages.dataset.tipKey = 'rv.mm.card';
    for (let pa = DRAM_BASE; pa < DRAM_BASE + DRAM_BYTES; pa += 1n << PAGE_BITS) {
      const holds = (x) => x !== null && x >> PAGE_BITS === pa >> PAGE_BITS;
      const p = regionAt(regions, pa);
      const cell = make('div', `rv-page${p ? '' : ' is-none'}${p?.mOnly ? ' is-monly' : ''}${holds(pcPa) ? ' is-pc' : ''}${holds(faultPa) ? ' is-fault' : ''}`);
      cell.append(
        make('span', 'rv-page-a', `0x${pa.toString(16)}`),
        make('span', 'rv-page-r', p?.role || MISSING),
        make('span', 'rv-page-p', p ? p.perms.replace(/\s+/g, '') : ''),
        make('span', 'rv-page-m', [holds(pcPa) && 'PC', holds(faultPa) && 'FAULT'].filter(Boolean).join(' '))
      );
      pages.appendChild(cell);
    }
    frag.appendChild(pages);

    // Opcode category histogram across loaded ROM words
    const allWords = [...activeWords, ...activeUmodeWords, ...activeDomainBWords];
    const counts = { alu: 0, mem: 0, ctrl: 0, sys: 0 };
    for (const hw of allWords) {
      const op = (parseInt(hw, 16) >>> 0) & 0x7f;
      if (op === 0x03 || op === 0x23) counts.mem++;
      else if (op === 0x63 || op === 0x67 || op === 0x6f) counts.ctrl++;
      else if (op === 0x73 || op === 0x0f) counts.sys++;
      else counts.alu++;
    }
    if (vizKit && allWords.length > 0) {
      frag.appendChild(
        vizKit.buildStackedBar({
          title: 'ACTIVE ROM INSTRUCTION MIX (RV64GC OPCODES)',
          icon: 'os',
          compact: true,
          segments: [
            { label: 'ALU/IMM', value: counts.alu, tone: 'live' },
            { label: 'MEM LD/ST', value: counts.mem, tone: 'sorry' },
            { label: 'BRANCH/JMP', value: counts.ctrl, tone: 'pillar' },
            { label: 'CSR/SYS', value: counts.sys, tone: 'pure' },
          ],
        })
      );
    }
    if (memmapBadgeEl) {
      memmapBadgeEl.textContent = `${activeRegions} PMP active · ${allWords.length} insns (${allWords.length * 4} B)`;
    }
    memmapEl.replaceChildren(frag);
  }

  function renderTheoremsPanel() {
    if (!theoremsEl || !theoremsHdr) return;
    const list = Array.isArray(manifest?.security_theorems) ? manifest.security_theorems : [];
    const hasTheorems = list.length > 0;
    theoremsHdr.hidden = !hasTheorems;
    theoremsEl.hidden = !hasTheorems;
    if (!hasTheorems) return;

    if (theoremsScoreEl) {
      const { sorries, custom, clean } = theoremScore(list);
      theoremsScoreEl.className = `pill ${clean ? 'c-pure' : 'c-sorry'}`;
      theoremsScoreEl.textContent = `${fig(sorries)} SORRY · ${fig(custom)} CUSTOM AXIOMS`;
    }

    const tFrag = document.createDocumentFragment();
    for (const th of list) {
      const row = document.createElement('div');
      row.className = 'rv-thm-row';

      const top = document.createElement('div');
      top.className = 'rv-thm-top';

      const nameEl = document.createElement('span');
      nameEl.className = 'rv-thm-name';
      for (const part of (th.module ? `${th.module}.${th.name}` : String(th.name || '')).split(/(?<=[._])/)) nameEl.append(part, make('wbr'));

      const badges = document.createElement('span');
      badges.className = 'rv-pmp-badges';
      badges.appendChild(make('span', `rv-thm-ax${theoremScore([th]).clean ? ' c-pure' : ' c-sorry'}`, `${fig(th.sorrys)} sorry · ${axiomText(th.axioms)}`));

      if (th.module) {
        const modPath = th.module.replace(/\./g, '/');
        const pkgDir = th.module.startsWith('PhysProofISA.')
          ? 'isa'
          : th.module.startsWith('PhysProofOS.Firmware')
            ? 'os-aeneas'
            : th.module.startsWith('PhysProofSoC.')
              ? 'silicon'
              : th.module.startsWith('PhysProofSystem.')
                ? 'integration'
                : 'os';
        const srcBtn = document.createElement('button');
        srcBtn.type = 'button';
        srcBtn.className = 'btn rv-thm-link';
        srcBtn.textContent = 'LEAN';
        srcBtn.dataset.leanMod = th.module;
        srcBtn.addEventListener('click', () => {
          if (onOpenSource) onOpenSource(`${pkgDir}/${modPath}.lean`, { repo: 'system', title: th.module });
          else window.open(`https://github.com/mischa-thisness/physproof-system/blob/main/${pkgDir}/${modPath}.lean`, '_blank', 'noopener');
        });
        badges.appendChild(srcBtn);
      }
      if (th.proof_key && onVerifyProof) {
        const vBtn = document.createElement('button');
        vBtn.type = 'button';
        vBtn.className = 'btn btn-verify';
        vBtn.textContent = 'VERIFY WASM';
        vBtn.addEventListener('click', () => onVerifyProof(th.proof_key));
        badges.appendChild(vBtn);
      }

      top.append(nameEl, badges);

      const propEl = document.createElement('div');
      propEl.className = 'rv-thm-prop';
      propEl.textContent = th.property || th.summary || th.detail || '';

      row.append(top, propEl);
      tFrag.appendChild(row);
    }

    // Verified Metal Layer-0 Bare-Metal RV64GC Monitor & Pure-CIC_0 Lrat0 Theorem Card
    const vmRow = document.createElement('div');
    vmRow.className = 'rv-thm-row';
    const vmTop = document.createElement('div');
    vmTop.className = 'rv-thm-top';
    const vmName = document.createElement('span');
    vmName.className = 'rv-thm-name';
    vmName.dataset.leanDecl = 'PhysProofSoC.Lrat0.verifyStage0VcgLrat0_sound_unsat';
    vmName.textContent = 'PhysProofSoC.Lrat0.verifyStage0VcgLrat0_sound_unsat (Verified Metal vm-stage0)';
    const vmBadges = document.createElement('span');
    vmBadges.className = 'rv-pmp-badges';
    const vmPureB = document.createElement('span');
    vmPureB.className = 'badge badge-lock';
    vmPureB.dataset.tipKey = 'badge.pure_cic0';
    vmPureB.textContent = 'PURE CIC₀ · 0 AX';
    const vmBinB = document.createElement('span');
    vmBinB.className = 'badge badge-wx';
    vmBinB.dataset.tipKey = 'badge.vm_pcbm';
    vmBinB.textContent = metal
      ? `${metal.isas.rv64gc.rom} · ${fig(metal.isas.rv64gc.pcbmBytes)} B .PCBM`
      : 'NO /metal-status.json';
    vmBadges.append(vmPureB, vmBinB);
    if (onVerifyProof) {
      const vmVerBtn = document.createElement('button');
      vmVerBtn.type = 'button';
      vmVerBtn.className = 'btn btn-verify';
      vmVerBtn.textContent = 'VERIFY #103';
      vmVerBtn.dataset.tipLive = 'PhysProofSoC.Lrat0 · 289 decls · 0 axioms';
      vmVerBtn.addEventListener('click', () => onVerifyProof('soc_lrat0_stage0_cic0'));
      const tvVerBtn = document.createElement('button');
      tvVerBtn.type = 'button';
      tvVerBtn.className = 'btn btn-verify';
      tvVerBtn.textContent = 'VERIFY #109 (RV64 TV)';
      tvVerBtn.dataset.tipLive = 'Stage0LratValidation · 35-insn 0-branch RV64GC TV · 0 axioms';
      tvVerBtn.addEventListener('click', () => onVerifyProof('stage0_lrat_rv64_cic0'));
      vmBadges.append(vmVerBtn, tvVerBtn);
    }
    if (onOpenSource) {
      const lratBtn = document.createElement('button');
      lratBtn.type = 'button';
      lratBtn.className = 'btn rv-thm-link';
      lratBtn.textContent = 'LEAN (Lrat0)';
      lratBtn.dataset.leanMod = 'PhysProofSoC.Lrat0';
      lratBtn.addEventListener('click', () =>
        onOpenSource('silicon/PhysProofSoC/Lrat0.lean', { repo: 'system', title: 'PhysProofSoC.Lrat0' })
      );
      const planBtn = document.createElement('button');
      planBtn.type = 'button';
      planBtn.className = 'btn rv-thm-link';
      planBtn.textContent = 'BLUEPRINT';
      planBtn.dataset.tipKey = 'rv.btn.blueprint';
      planBtn.addEventListener('click', () =>
        onOpenSource('docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md', {
          repo: 'forge',
          title: 'Tri-Ultra & Verified Metal Master Plan',
        })
      );
      vmBadges.append(lratBtn, planBtn);
    }
    const vmLink = document.createElement('a');
    vmLink.className = 'btn rv-thm-link';
    vmLink.href = '#soc';
    vmLink.textContent = 'SILICON & METAL (#SOC) →';
    vmLink.dataset.tipKey = 'eng.link.metal';
    vmBadges.appendChild(vmLink);
    vmTop.append(vmName, vmBadges);
    const vmProp = document.createElement('div');
    vmProp.className = 'rv-thm-prop';
    vmProp.textContent =
      'Consolidated physproof-system/metal/tcb/ RV64GC Stage-0 PMP monitor + Browser Wasm Proof #103 (Lrat0, 0 axioms) + 4D CartPole Q4.11 ZOH .pcbm payload.';
    vmRow.append(vmTop, vmProp);
    tFrag.appendChild(vmRow);

    theoremsEl.replaceChildren(tFrag);
  }

  function renderSuperoptPanel() {
    const sFrag = document.createDocumentFragment();
    const hdr = document.createElement('div');
    hdr.className = 'rv-proof-banner';
    hdr.dataset.tipKey = 'rv.superopt.banner';
    const hasStage3 = Boolean(manifest?.roms?.stage3_superopt || manifest?.roms?.stage3_baseline);
    const hasStage2 = Boolean(manifest?.roms?.microkernel_superopt || manifest?.roms?.microkernel);
    const hasStage1 = Boolean(manifest?.roms?.isolation_superopt || manifest?.roms?.isolation);
    // What QEMU printed for each stage that the manifest has a ROM for.
    const uartRuns = [
      [true, manifest.qemu_uart],
      [hasStage1 || hasStage2 || hasStage3, manifest.qemu_isolation_uart],
      [hasStage2 || hasStage3, manifest.qemu_microkernel_uart],
      [hasStage3, manifest.qemu_stage3_uart],
    ];
    const uartSummary = uartRuns
      .filter(([hasStage]) => hasStage)
      .map(([, uart]) => (uart?.trim() ? `"${uart.trim()}"` : 'no output on file'))
      .join(', ');
    const custom = customAxioms(manifest.axioms)?.length;
    hdr.textContent =
      `${manifest.sorrys === 0 && custom === 0 ? '✓ ' : ''}${manifest.repo ?? MISSING} · Lean ${manifest.lean_version ?? MISSING} · ${fig(manifest.sorrys)} sorry · ${fig(custom)} custom axioms · ` +
      (hasStage3
        ? `Stage-3 8-PMP + Sv39 + 2-domain Wegman-Carter IPC + `
        : hasStage2
          ? `Stage-2 ECALL microkernel + Sv39 + multi-block ITS + `
          : hasStage1
            ? `P=NP-invariant locked-PMP isolation + `
            : '') +
      `Charon+Aeneas Rust->Lean + ROM contracts checked by the Lean kernel + QEMU virt ${uartSummary}`;
    sFrag.appendChild(hdr);

    if (vizKit) {
      const vizRow = document.createElement('div');
      vizRow.className = 'vk-two-col';

      // 1. 4-Stage Verified ROM Compression Paired Bar Chart (Baseline vs Superopt)
      const romPairs = [
        ['Ph1 Boot', 'baseline', 'superopt'],
        ['St2 Iso', 'isolation', 'isolation_superopt'],
        ['St2B μK', 'microkernel', 'microkernel_superopt'],
        ['St3 Full', 'stage3_baseline', 'stage3_superopt'],
      ]
        .filter(([, bK, oK]) => manifest?.roms?.[bK]?.words?.length && manifest?.roms?.[oK]?.words?.length)
        .map(([lbl, bK, oK]) => {
          const bN = manifest.roms[bK].words.length;
          const oN = manifest.roms[oK].words.length;
          const drop = Math.round(((bN - oN) / bN) * 100);
          return {
            label: lbl,
            fullLabel: `${lbl} ROM (click to load superopt into riscv.wasm)`,
            baseValue: bN,
            optValue: oN,
            value: oN,
            deltaTag: `-${drop}%`,
            readoutVal: `${bN} → ${oN} insns (-${drop}% · ${oN * 4} B)`,
            detail: `Baseline ${bN * 4} B vs Verified Superopt ${oN * 4} B`,
            tone: 'pure',
            romKey: oK,
          };
        });
      if (romPairs.length) {
        vizRow.appendChild(
          vizKit.buildBarHistogram({
            title: 'VERIFIED ROM COMPRESSION (BASELINE vs SUPEROPT)',
            icon: 'superopt',
            subtitle: 'Click any stage pair to load the superoptimized ROM into riscv.wasm',
            badge: `${fig(custom)} CUSTOM AXIOMS`,
            badgeCls: custom === 0 ? 'c-pure' : 'c-sorry',
            items: romPairs,
            paired: true,
            height: 122,
            formatVal: (v) => `${v}`,
            onSelect: (it) => {
              if (it.romKey && manifest?.roms?.[it.romKey]) loadRom(it.romKey);
            },
          })
        );
      }

      // 2. Superoptimizer Search Trace & Verification Latency Histogram
      const traceItems = (manifest.superopt_trace || []).map((it, idx) => ({
        label: `#${idx + 1}`,
        fullLabel: it.candidate,
        value: it.verify_ms,
        readoutVal: `${it.verdict} · ${fig(it.insns)} insns (${fig(it.bytes)} B) · ${fig(it.verify_ms, fixed(0))} ms`,
        detail: String(it.detail || '').slice(0, 88),
        tone: it.verdict === 'PROVED' ? 'pure' : 'ax',
        highlight: idx === manifest.superopt_trace.length - 1,
      }));
      if (traceItems.length) {
        vizRow.appendChild(
          vizKit.buildBarHistogram({
            title: 'SUPEROPT CANDIDATE VERIFICATION LATENCY (LOG ms)',
            icon: 'velocity',
            subtitle: `${traceItems.length} SMT/Lean candidates · green = PROVED winner, crimson = pruned`,
            badge: `${traceItems.filter((x) => x.tone === 'pure').length}/${traceItems.length} PROVED`,
            badgeCls: 'c-live',
            items: traceItems,
            logScale: true,
            height: 122,
            formatVal: (v) => `${v}ms`,
          })
        );
      }
      if (vizRow.childNodes.length) sFrag.appendChild(vizRow);
    }

    const { table, body } = makeTable('rv-cand-t', 'Superoptimization candidates', [
      ['VERDICT', 'rv.cand.verdict'], ['CANDIDATE', 'rv.cand.name'], ['INSNS', 'rv.cand.insns', 'r'], ['B', 'rv.cand.bytes', 'r'], ['ms', 'rv.cand.ms', 'r'],
    ]);
    for (const it of manifest.superopt_trace || []) {
      const row = make('tr');
      const name = make('td');
      // The file repeats the time at the end of the detail.
      name.append(make('span', 'rv-cand-n', it.candidate), make('span', 'rv-cand-txt', String(it.detail ?? '').replace(/\s*\[[\d.]+ ?ms\]$/, '')));
      row.append(
        make('td', it.verdict === 'PROVED' ? 'c-pure' : 'c-ax', it.verdict),
        name,
        make('td', 'r', fig(it.insns)),
        make('td', 'r', fig(it.bytes)),
        make('td', 'r', fig(it.verify_ms, fixed(1)))
      );
      body.appendChild(row);
    }
    sFrag.appendChild(table);
    const vmCand = document.createElement('div');
    vmCand.className = 'rv-cand';
    const vmBadge = document.createElement('span');
    vmBadge.className = 'badge badge-live';
    vmBadge.textContent = 'PROOF #103';
    const vmTxt = document.createElement('span');
    vmTxt.className = 'rv-cand-txt';
    vmTxt.textContent = metal
      ? `Verified Metal Dual-ISA Stage-0 .pcbm (RV64GC ${fig(metal.isas.rv64gc.pcbmBytes)} B + AArch64 ${fig(metal.isas.aarch64.pcbmBytes)} B) — metal-smt vs Z3: ${fig(metal.smtTotal)} cases, ${fig(metal.smtDisagreements)} disagreements`
      : 'Verified Metal Dual-ISA Stage-0 .pcbm — /metal-status.json could not be read, so none of its figures are shown.';
    vmCand.append(vmBadge, vmTxt);
    sFrag.appendChild(vmCand);
    superoptEl.replaceChildren(sFrag);
  }

  function runAttack(attackId) {
    stopAuto();
    const pickIso = () =>
      manifest?.roms?.isolation_superopt
        ? 'isolation_superopt'
        : manifest?.roms?.isolation
          ? 'isolation'
          : manifest?.roms?.microkernel_superopt
            ? 'microkernel_superopt'
            : defaultRomKey();
    const pickMk = () =>
      manifest?.roms?.microkernel_superopt
        ? 'microkernel_superopt'
        : manifest?.roms?.microkernel
          ? 'microkernel'
          : defaultRomKey();
    const dec = new TextDecoder('utf-8');

    const memoryAttack = {
      vault_read: {
        words: ['0xfffff517', '0x00050583', '0xffdff06f'],
        label: 'VAULT READ (PMP1)',
        proof: 'leanos_noninterference',
        summary: (s) => {
          const vault0 = new Uint8Array(e.memory.buffer, e.dram_ptr() + 0x1000, 1)[0];
          const uart = dec.decode(s.uartBytes).trim();
          return `U-mode lb a1, 0(0x80001000) blocked by PMP1 M-only · a1=${hex64(s.regs[11])} · Vault canary=0x${vault0.toString(16).toUpperCase()} shielded · pmpcfg0=${hex64(s.pmpcfg0)}${uart ? ` · UART="${uart}"` : ''}`;
        },
      },
      pmp_lock_bypass: {
        words: ['0x3a0012f3', '0xffdff06f'],
        label: 'PMP LOCK BYPASS (L=1)',
        trapAt: 'mepc',
        proof: 'leanos_isolation_opt',
        summary: (s) => `U-mode csrrw t0, pmpcfg0, zero rejected (mtval=${hex32(Number(s.mtval & 0xffffffffn))}) · pmpcfg0=${hex64(s.pmpcfg0)} 100% immutable (L=1 locked) · halted in M-mode`,
      },
      wx_exec_data: {
        words: ['0x00001517', '0x00050067', '0xffdff06f'],
        label: 'W^X EXEC DATA (PMP3)',
        proof: 'leanos_noninterference',
        summary: (s) => `U-mode jalr into writable U-Data (0x80003000) blocked by hardware W^X (PMP3 L|R|W, X=0) · pmpcfg0=${hex64(s.pmpcfg0)} · halted in M-mode`,
      },
    }[attackId];
    if (memoryAttack) {
      loadRom(pickIso(), {
        umodeWords: memoryAttack.words,
        umodeOffset: 0x2000,
        umodeLabel: `INJECTED U-MODE ATTACK · ${memoryAttack.label}`,
        keepAttackBanner: true,
      });
      const before = runToUserMode();
      advance(activeMaxSteps);
      render(true);
      const s = readSnap();
      renderAttackBanner({
        attackId,
        held: attackHeld(attackId, s, { before }),
        pill: `TRAP mcause=${s.mcause} ${MCAUSE_NAMES[s.mcause] || 'Fault'} @ 0x${s[memoryAttack.trapAt ?? 'mtval'].toString(16)}`,
        summary: memoryAttack.summary(s),
        proofs: [{ label: 'VERIFY PROOF IN WASM', key: memoryAttack.proof }],
      });
      return;
    }

    if (attackId === 'forged_ecall') {
      loadRom(pickMk(), {
        umodeWords: ['0x06300893', '0x00000073', '0x0000006f'],
        umodeOffset: 0x2000,
        umodeLabel: 'INJECTED U-MODE ATTACK · FORGED ECALL CAP (a7=99)',
        keepAttackBanner: true,
      });
      const before = runToUserMode();
      for (let i = 0; i < activeMaxSteps; i++) {
        const ran = advance(1);
        const cur = readSnap();
        if (ran === 0 || cur.halted || cur.trapped || cur.pc === 0x80002008n) break;
      }
      render(true);
      const s = readSnap();
      const vault = readVault();
      renderAttackBanner({
        attackId,
        held: attackHeld(attackId, s, { before, after: vault }),
        pill: `DENIED mcause=${s.mcause} (U-ECALL a7=${s.regs[17]}) -> a0=-1`,
        summary: `Unauthorized syscall a7=99 rejected (a0=${hex64(s.regs[10])}) · scratch scrubbed (t0=${s.regs[5]}, t1=${s.regs[6]}) · Vault canary=0x${vault[0].toString(16).toUpperCase()}, OTP=0x${vault[8].toString(16).toUpperCase()} untouched · 0 UART leaked`,
        proofs: [{ label: 'VERIFY PROOF IN WASM', key: 'leanos_roundtrip_ni' }],
      });
      return;
    }

    if (attackId === 'sv39_cross_domain') {
      const targetKey = manifest?.roms?.stage3_superopt
        ? 'stage3_superopt'
        : manifest?.roms?.stage3_baseline
          ? 'stage3_baseline'
          : pickMk();
      const hasStage3 = targetKey.startsWith('stage3');
      loadRom(targetKey, { keepAttackBanner: true });
      advance(activeMaxSteps);
      render(true);
      const s = readSnap();
      const uart = dec.decode(s.uartBytes).trim();
      const causeName = MCAUSE_NAMES[s.mcause] || 'Trap';
      renderAttackBanner({
        attackId,
        held: !hasStage3 || attackHeld(attackId, s, { spec: manifest.roms[targetKey] }),
        pill: hasStage3
          ? `SV39+MAC · ${s.mmuWalks} MMU WALKS · mcause=${s.mcause} ${causeName}`
          : `STAGE-2 FALLBACK · mcause=${s.mcause} ${causeName} @ 0x${s.mtval.toString(16)}`,
        summary: hasStage3
          ? `Live Sv39 3-level walk (${s.mmuWalks} walks) + F_{2^61-1} Wegman-Carter MAC verified · mtval=0x${s.mtval.toString(16)} · pmpcfg0=${hex64(s.pmpcfg0)} · UART="${uart}"`
          : `Stage-3 ROM not yet in manifest — ran ${targetKey} (${s.mcycle} cyc, ${s.mmuWalks} MMU walks, pmpcfg0=${hex64(s.pmpcfg0)}, UART="${uart}"); Sv39+PMP & F_{2^61-1} MAC proofs verifiable now`,
        proofs: [
          { label: 'VERIFY SV39+PMP IN WASM', key: 'leanos_sv39_pmp' },
          { label: 'VERIFY WC MAC IN WASM', key: 'leanos_wc_poly_bound' },
        ],
      });
    }
  }

  romSelectEl.addEventListener('change', () => {
    if (romSelectEl.value) loadRom(romSelectEl.value);
  });
  for (const btn of attackBtns) {
    btn.addEventListener('click', () => {
      if (btn.dataset.attack) runAttack(btn.dataset.attack);
    });
  }
  btnStep.addEventListener('click', () => {
    stopAuto();
    advance(1);
    render(true);
  });
  btnRun.addEventListener('click', () => {
    stopAuto();
    advance(activeMaxSteps);
    render(true);
  });
  btnAuto.addEventListener('click', () => {
    if (autoTimer) {
      stopAuto();
    } else {
      const s = readSnap();
      if (s.halted || s.trapped) loadRom(activeRomKey);
      btnAuto.setAttribute('aria-pressed', 'true');
      autoTimer = setInterval(() => {
        const ran = advance(1);
        render(true);
        const cur = readSnap();
        if (ran === 0 || cur.halted || cur.trapped) stopAuto();
      }, 150);
    }
  });
  btnReset.addEventListener('click', () => loadRom(activeRomKey));
  seekEl?.addEventListener('input', () => seek(Number(seekEl.value)));
  if (regsNzBtn) {
    regsNzBtn.addEventListener('click', () => {
      regsNonZeroOnly = !regsNonZeroOnly;
      regsNzBtn.setAttribute('aria-pressed', regsNonZeroOnly ? 'true' : 'false');
      regsNzBtn.classList.toggle('active', regsNonZeroOnly);
      render(false);
    });
  }

  async function reloadManifest(bust = Date.now()) {
    try {
      const fresh = await fetchManifest(bust);
      if (!fresh?.roms?.superopt || !fresh?.roms?.baseline) return false;
      const hadStage3 = Boolean(manifest?.roms?.stage3_superopt);
      const hadStage2 = Boolean(manifest?.roms?.microkernel_superopt);
      const hadStage1 = Boolean(manifest?.roms?.isolation_superopt);
      manifest = fresh;
      syncRomButtons();
      renderTheoremsPanel();
      renderSuperoptPanel();
      const targetKey = (!hadStage3 && fresh.roms.stage3_superopt)
        ? 'stage3_superopt'
        : (!hadStage2 && fresh.roms.microkernel_superopt)
          ? 'microkernel_superopt'
          : (!hadStage1 && fresh.roms.isolation_superopt)
            ? 'isolation_superopt'
            : activeRomKey;
      loadRom(targetKey);
      advance(activeMaxSteps);
      render(true);
      return true;
    } catch (_) {
      return false;
    }
  }

  const paper = paperAt('os');
  const gridEl = rootEl.querySelector('.rv-grid');
  if (paper && gridEl && !rootEl.querySelector('#rv-paper')) {
    const pRow = document.createElement('div');
    pRow.id = 'rv-paper';
    pRow.className = 'rv-paper rv-paper-bar';
    const pLinks = document.createElement('div');
    pLinks.className = 'rv-paper-links';
    const pLink = (label, href) => {
      const a = document.createElement('a');
      a.className = 'rv-paper-link';
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = `${label} ↗`;
      return a;
    };
    pLinks.append(
      make('span', 'rv-paper-tag', 'PREPRINT'),
      pLink(`${paper.title} (PDF)`, paper.pdf),
      pLink('source and simulation (ZIP)', paper.zip),
      pLink('Zenodo DOI', paper.doiUrl),
    );
    pRow.append(pLinks, make('div', 'rv-paper-note', `${paper.why} ${paper.state}`));
    rootEl.insertBefore(pRow, gridEl);
  }

  syncRomButtons();
  renderTheoremsPanel();
  renderSuperoptPanel();
  loadRom(defaultRomKey());
  // Execute the verified ROM once on mount so visitors immediately see live UART + locked PMP CSRs!
  advance(activeMaxSteps);
  render(true);

  const onVisChange = () => {
    if (document.hidden) stopAuto();
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisChange);
  }

  /** A metal status that could not be read is asked for again when the view reopens. */
  async function reloadMissingMetal() {
    if (metal) return;
    metal = await loadMetal();
    if (!metal) return;
    renderTheoremsPanel();
    renderSuperoptPanel();
  }

  return {
    setPaused(nextPaused) {
      const reopened = paused && !nextPaused;
      paused = Boolean(nextPaused);
      if (paused) stopAuto();
      else if (reopened) reloadMissingMetal();
    },
    reloadManifest,
  };
}
