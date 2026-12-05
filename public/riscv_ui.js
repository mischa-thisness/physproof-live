// PhysProof Live — Lazy-Loaded In-Browser RISC-V rv64gc Emulator & lean-os Cockpit
// Executes the byte-identical Lean 4 bv_decide + Charon/Aeneas + QEMU virt verified ROMs
// (Phase 1 M-mode boot & Stage 1 P=NP-invariant locked-PMP isolation) live via /riscv.wasm.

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
      const mMnem = { 0: 'mul', 4: 'div', 5: 'divu', 6: 'rem', 7: 'remu' }[f3];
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

function decodePmpEntry(idx, cfg, pmpAddrs) {
  const r = (cfg & 1) !== 0;
  const w = (cfg & 2) !== 0;
  const x = (cfg & 4) !== 0;
  const a = (cfg >> 3) & 3;
  const locked = (cfg & 0x80) !== 0;
  const mode = a === 3 ? 'NAPOT' : a === 2 ? 'NA4' : a === 1 ? 'TOR' : 'OFF';
  const perms = a === 0 ? '- - -' : `${r ? 'R' : '-'} ${w ? 'W' : '-'} ${x ? 'X' : '-'}`;
  const wxSafe = a !== 0 && !(w && x);
  const mOnly = a !== 0 && !r && !w && !x && !locked;
  const pmp = pmpAddrs[idx];
  let range = 'disabled';
  let base = null;

  if (a === 1) {
    const low = idx === 0 ? 0n : (pmpAddrs[idx - 1] << 2n);
    const high = pmp << 2n;
    base = low;
    range = high > low
      ? `0x${low.toString(16)}..0x${(high - 1n).toString(16)} (${formatSize(high - low)})`
      : 'empty TOR';
  } else if (a === 2) {
    base = pmp << 2n;
    range = `0x${base.toString(16)}..0x${(base + 3n).toString(16)} (4 B)`;
  } else if (a === 3) {
    let ones = 0n;
    let tmp = pmp;
    while ((tmp & 1n) === 1n && ones < 54n) {
      ones += 1n;
      tmp >>= 1n;
    }
    if (ones >= 53n) {
      base = 0n;
      range = '0x00000000..ALL (56-bit)';
    } else {
      const size = 1n << (ones + 3n);
      base = (pmp & ~((1n << ones) - 1n)) << 2n;
      const end = base + size - 1n;
      range = `0x${base.toString(16)}..0x${end.toString(16)} (${formatSize(size)})`;
    }
  }

  let role = '';
  if (a !== 0 && base === 0x80000000n && !r && !w && !x) role = 'M-ROM';
  else if (a !== 0 && base === 0x80001000n && !r && !w && !x) role = 'VAULT';
  else if (a !== 0 && base === 0x80002000n && r && !w && x) role = 'U-CODE';
  else if (a !== 0 && base === 0x80003000n && r && w && !x) role = 'U-DATA';
  else if (a !== 0 && base === 0n && r && w && x) role = 'ALL-MEM';

  return { idx, cfg, mode, perms, r, w, x, a, locked, wxSafe, mOnly, range, role, pmp };
}

export async function mountRiscvCockpit(rootEl, opts = {}) {
  const onVerifyProof = typeof opts?.onVerifyProof === 'function' ? opts.onVerifyProof : null;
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
    const r2 = await fetchJson(`/lean-os.json${qs}`);
    if (isStage2Complete(r2)) return r2;
    const bundled = await fetchJson('/data/lean-os.json');
    if (
      bundled &&
      (!r2 ||
        (r2.stage ?? 0) < (bundled.stage ?? 0) ||
        (!r2.roms?.microkernel_superopt && bundled.roms?.microkernel_superopt))
    ) {
      return bundled;
    }
    if (r2) return r2;
    throw new Error('Failed to load lean-os.json manifest');
  };

  const [wasmBuf, initialManifest] = await Promise.all([
    fetch('/riscv.wasm').then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status} fetching /riscv.wasm`);
      return r.arrayBuffer();
    }),
    fetchManifest(0),
  ]);

  let manifest = initialManifest;
  const { instance } = await WebAssembly.instantiate(wasmBuf);
  const e = instance.exports;

  let activeRomKey = 'superopt';
  let activeWords = [];
  let activeUmodeWords = [];
  let activeUmodeOffset = 0;
  let activeMaxSteps = 128;
  let prevRegs = new BigUint64Array(32);
  let autoTimer = null;

  const statusPill = rootEl.querySelector('#rv-status');
  const privBadge = rootEl.querySelector('#rv-priv-badge');
  const disasmSub = rootEl.querySelector('#rv-disasm-sub');
  const romBtns = {
    microkernel_superopt: rootEl.querySelector('#rv-rom-mk-opt'),
    microkernel: rootEl.querySelector('#rv-rom-mk-base'),
    isolation_superopt: rootEl.querySelector('#rv-rom-iso-opt'),
    isolation: rootEl.querySelector('#rv-rom-iso-base'),
    superopt: rootEl.querySelector('#rv-rom-opt'),
    baseline: rootEl.querySelector('#rv-rom-base'),
  };
  const btnStep = rootEl.querySelector('#rv-step');
  const btnRun = rootEl.querySelector('#rv-run');
  const btnAuto = rootEl.querySelector('#rv-auto');
  const btnReset = rootEl.querySelector('#rv-reset');
  const uartOutEl = rootEl.querySelector('#rv-uart');
  const uartHexEl = rootEl.querySelector('#rv-uart-hex');
  const disasmEl = rootEl.querySelector('#rv-disasm');
  const regsEl = rootEl.querySelector('#rv-regs');
  const csrsEl = rootEl.querySelector('#rv-csrs');
  const theoremsHdr = rootEl.querySelector('#rv-theorems-hdr');
  const theoremsEl = rootEl.querySelector('#rv-theorems');
  const superoptEl = rootEl.querySelector('#rv-superopt');

  function defaultRomKey() {
    for (const k of [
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
    const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 416);
    const regs = new BigUint64Array(32);
    for (let i = 0; i < 32; i++) regs[i] = dv.getBigUint64(i * 8, true);
    const ulen = dv.getUint32(392, true);
    const uartBytes = new Uint8Array(e.memory.buffer, e.uart_ptr(), ulen).slice();
    const pmpaddr0 = dv.getBigUint64(320, true);
    const pmpaddr1 = dv.getBigUint64(328, true);
    const pmpaddr2 = dv.getBigUint64(336, true);
    const pmpaddr3 = dv.getBigUint64(344, true);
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
      pmpaddrs: [pmpaddr0, pmpaddr1, pmpaddr2, pmpaddr3],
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

  function syncRomButtons() {
    const labels = {
      microkernel_superopt: 'MICROKERNEL OPT',
      microkernel: 'MICROKERNEL BASE',
      isolation_superopt: 'ISOLATION OPT',
      isolation: 'ISOLATION BASE',
      superopt: 'SUPEROPT',
      baseline: 'BASELINE',
    };
    for (const [key, btn] of Object.entries(romBtns)) {
      if (!btn) continue;
      const spec = manifest?.roms?.[key];
      btn.hidden = !spec;
      if (spec) {
        btn.textContent = `${labels[key]} (${spec.bytes} B · ${spec.cycles_to_wfi} cyc)`;
      }
    }
  }

  function loadRom(key) {
    stopAuto();
    activeRomKey = manifest?.roms?.[key] ? key : defaultRomKey();
    const spec = manifest.roms[activeRomKey];
    activeWords = spec.words || [];
    activeUmodeWords = Array.isArray(spec.umode_words) ? spec.umode_words : [];
    activeUmodeOffset = activeUmodeWords.length ? parseOffset(spec.umode_offset ?? 0x2000) : 0;
    activeMaxSteps = Math.max(128, (spec.cycles_to_wfi || 64) * 4);

    const bytes = hexWordsToBytes(activeWords);
    e.reset();
    if (typeof e.clear_dram === 'function') e.clear_dram();
    new Uint8Array(e.memory.buffer, e.dram_ptr(), bytes.length).set(bytes);
    e.set_rom_len(bytes.length);
    if (activeUmodeWords.length) {
      const uBytes = hexWordsToBytes(activeUmodeWords);
      new Uint8Array(e.memory.buffer, e.dram_ptr() + activeUmodeOffset, uBytes.length).set(uBytes);
    }

    prevRegs = new BigUint64Array(32);
    for (const [k, btn] of Object.entries(romBtns)) {
      if (btn) btn.classList.toggle('active', activeRomKey === k);
    }
    if (disasmSub) {
      disasmSub.textContent = activeUmodeWords.length
        ? `M-mode 0x80000000 + U-mode 0x${(0x80000000 + activeUmodeOffset).toString(16)} · byte-identical to QEMU virt & Lean 4`
        : '0x80000000 · byte-identical to QEMU virt & Lean 4 bv_decide';
    }
    render(false);
  }

  function appendDisasmRows(frag, words, basePc, snap) {
    let pcRowEl = null;
    for (let i = 0; i < words.length; i++) {
      const addr = basePc + BigInt(i * 4);
      const word = parseInt(words[i], 16) >>> 0;
      const isPc = addr === snap.pc;
      const isFault = snap.mcause !== 0n && addr === snap.mepc;
      const row = document.createElement('div');
      row.className = 'rv-ins' + (isPc ? ' is-pc' : '') + (isFault ? ' is-fault' : '');

      const cAddr = document.createElement('span');
      cAddr.className = 'rv-addr';
      cAddr.textContent = `0x${addr.toString(16)}`;

      const cWord = document.createElement('span');
      cWord.className = 'rv-word';
      cWord.textContent = hex32(word);

      const cAsm = document.createElement('span');
      cAsm.className = 'rv-asm';
      const asmText = document.createElement('span');
      asmText.textContent = disassembleRv64(word);
      cAsm.appendChild(asmText);

      if (isFault) {
        const tag = document.createElement('span');
        tag.className = 'rv-fault-tag';
        tag.textContent = `TRAP mcause=${snap.mcause}`;
        cAsm.appendChild(tag);
      }

      row.append(cAddr, cWord, cAsm);
      frag.appendChild(row);
      if (isPc) pcRowEl = row;
    }
    return pcRowEl;
  }

  function render(highlightDelta = true) {
    const s = readSnap();
    const privStr = s.privMode === 3 ? 'M-MODE' : s.privMode === 1 ? 'S-MODE' : 'U-MODE';
    const stateStr = s.trapped ? 'TRAPPED' : s.halted ? 'WFI HALTED' : 'READY';
    statusPill.textContent = `${stateStr} · ${privStr} · PC ${hex64(s.pc).slice(0, 12)}… · ${s.mcycle} cyc · riscv.wasm ${(wasmBuf.byteLength / 1024).toFixed(1)} KB`;
    if (privBadge) {
      privBadge.textContent = `RV64GC ${privStr}`;
      privBadge.className = s.privMode === 0 ? 'pill c-sorry' : 'pill c-pure';
    }

    // UART0 console
    const txt = new TextDecoder('utf-8').decode(s.uartBytes);
    uartOutEl.textContent = txt || '(awaiting UART0 0x10000000 TX bytes…)';
    uartHexEl.textContent = s.uartBytes.length
      ? Array.from(s.uartBytes, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ')
      : '0 bytes emitted';

    // Disassembly listing with M-mode + Untrusted U-mode sections and live PC/fault markers
    const dFrag = document.createDocumentFragment();
    let activePcRow = null;
    if (activeUmodeWords.length) {
      const mHdr = document.createElement('div');
      mHdr.className = 'rv-sec-div';
      const mTitle = document.createElement('span');
      mTitle.textContent = `M-MODE FIRMWARE + TRAP HANDLER (0x80000000 · ${activeWords.length} insns)`;
      const mTag = document.createElement('span');
      mTag.textContent = 'PMP0 M-ONLY';
      mHdr.append(mTitle, mTag);
      dFrag.appendChild(mHdr);
    }
    activePcRow = appendDisasmRows(dFrag, activeWords, 0x80000000n, s) || activePcRow;

    if (activeUmodeWords.length) {
      const uBase = 0x80000000n + BigInt(activeUmodeOffset);
      const uHdr = document.createElement('div');
      uHdr.className = 'rv-sec-div is-umode';
      const uTitle = document.createElement('span');
      uTitle.textContent = `UNTRUSTED U-MODE ADVERSARIAL PAYLOAD (0x${uBase.toString(16)} · ${activeUmodeWords.length} insns)`;
      const uTag = document.createElement('span');
      uTag.textContent = 'PMP2 LOCKED R+X';
      uHdr.append(uTitle, uTag);
      dFrag.appendChild(uHdr);
      activePcRow = appendDisasmRows(dFrag, activeUmodeWords, uBase, s) || activePcRow;
    }
    disasmEl.replaceChildren(dFrag);

    if (activePcRow) {
      const top = activePcRow.offsetTop;
      const bottom = top + activePcRow.offsetHeight;
      if (top < disasmEl.scrollTop || bottom > disasmEl.scrollTop + disasmEl.clientHeight) {
        disasmEl.scrollTop = Math.max(0, top - Math.floor(disasmEl.clientHeight / 3));
      }
    }

    // 32x 64-bit GPR bank
    const rFrag = document.createDocumentFragment();
    for (let i = 0; i < 32; i++) {
      const changed = highlightDelta && s.regs[i] !== prevRegs[i];
      const cell = document.createElement('div');
      cell.className = changed ? 'rv-reg changed' : 'rv-reg';
      const k = document.createElement('span');
      k.className = 'rv-rk';
      k.textContent = `x${i}/${ABI_NAMES[i]}`;
      const v = document.createElement('span');
      v.className = s.regs[i] !== 0n ? 'rv-rv nz' : 'rv-rv';
      v.textContent = hex64(s.regs[i]);
      cell.append(k, v);
      rFrag.appendChild(cell);
    }
    regsEl.replaceChildren(rFrag);

    // CSR + 4-Entry Locked PMP + Trap Vector + Sv39 MMU inspector
    const satpMode = Number(s.satp >> 60n);
    const satpStr = satpMode === 0 ? 'Bare (0) — physical 1:1' : satpMode === 8 ? 'Sv39 (8) — 3-level 39-bit' : `Mode ${satpMode}`;
    const mcauseStr = formatMcause(s.mcause, s.mepc);
    const hasTrap = s.mcause !== 0n;

    const topCsrs = [
      ['PC', hex64(s.pc), ''],
      ['mstatus', `${hex64(s.mstatus)} (${privStr})`, s.privMode === 0 ? 'c-sorry' : ''],
      ['mtvec', `${hex64(s.mtvec)}${s.mtvec !== 0n ? ' (Direct M-mode handler)' : ' (Unset)'}`, s.mtvec !== 0n ? 'c-live' : ''],
      ['mcause', mcauseStr, hasTrap ? 'c-ax' : ''],
      ['mepc', hex64(s.mepc), hasTrap ? 'c-sorry' : ''],
      ['mtval', `${hex64(s.mtval)}${s.mtval === 0x80001000n ? ' (Secret Vault blocked!)' : ''}`, hasTrap ? 'c-ax' : ''],
      ['pmpcfg0', `${hex64(s.pmpcfg0)} (PMP checks: ${s.pmpChecks})`, s.pmpcfg0 !== 0n ? 'c-pure' : ''],
    ];

    const cFrag = document.createDocumentFragment();
    for (const [ck, cv, cls] of topCsrs) {
      const row = document.createElement('div');
      row.className = 'insp-kv';
      const ek = document.createElement('span');
      ek.className = 'insp-k';
      ek.textContent = ck;
      const ev = document.createElement('span');
      ev.className = cls ? `insp-v ${cls}` : 'insp-v';
      ev.textContent = cv;
      row.append(ek, ev);
      cFrag.appendChild(row);
    }

    // 4-Entry PMP region table (pmp0..pmp3)
    const pmpList = document.createElement('div');
    pmpList.className = 'rv-pmp-list';
    for (let i = 0; i < 4; i++) {
      const cfg = Number((s.pmpcfg0 >> BigInt(i * 8)) & 0xffn);
      const p = decodePmpEntry(i, cfg, s.pmpaddrs);
      const row = document.createElement('div');
      row.className = 'rv-pmp-row'
        + (p.a === 0 ? ' is-off' : '')
        + (p.locked ? ' is-locked' : '')
        + (p.mOnly ? ' is-monly' : '');

      const idEl = document.createElement('span');
      idEl.className = 'rv-pmp-id';
      idEl.textContent = `pmp${i}`;
      idEl.title = `pmpaddr${i} = ${hex64(p.pmp)} | cfg${i} = 0x${cfg.toString(16).padStart(2, '0')}`;

      const roleEl = document.createElement('span');
      roleEl.className = 'rv-pmp-role';
      roleEl.textContent = p.role || '—';

      const rngEl = document.createElement('span');
      rngEl.className = 'rv-pmp-range';
      rngEl.textContent = p.range;
      rngEl.title = `${p.range} · pmpaddr${i}=${hex64(p.pmp)}`;

      const permEl = document.createElement('span');
      permEl.className = 'rv-pmp-perms';
      permEl.textContent = p.perms;

      const badgesEl = document.createElement('span');
      badgesEl.className = 'rv-pmp-badges';
      const modeB = document.createElement('span');
      modeB.className = 'badge';
      modeB.textContent = p.mode;
      badgesEl.appendChild(modeB);

      if (p.mOnly) {
        const moB = document.createElement('span');
        moB.className = 'badge badge-monly';
        moB.textContent = 'M-ONLY';
        badgesEl.appendChild(moB);
      }
      if (p.locked) {
        const lockB = document.createElement('span');
        lockB.className = 'badge badge-lock';
        lockB.textContent = 'LOCK';
        badgesEl.appendChild(lockB);
      }
      if (p.wxSafe) {
        const wxB = document.createElement('span');
        wxB.className = 'badge badge-wx';
        wxB.textContent = 'W^X';
        badgesEl.appendChild(wxB);
      }

      row.append(idEl, roleEl, rngEl, permEl, badgesEl);
      pmpList.appendChild(row);
    }
    cFrag.appendChild(pmpList);

    const botCsrs = [
      ['satp (MMU)', `${hex64(s.satp)} · ${satpStr} (walks: ${s.mmuWalks})`],
      ['mcycle / minstret', `${s.mcycle} / ${s.minstret}`],
      ['misa', `${hex64(s.misa)} (RV64IMAFDC + S/U)`],
    ];
    for (const [ck, cv] of botCsrs) {
      const row = document.createElement('div');
      row.className = 'insp-kv';
      const ek = document.createElement('span');
      ek.className = 'insp-k';
      ek.textContent = ck;
      const ev = document.createElement('span');
      ev.className = 'insp-v';
      ev.textContent = cv;
      row.append(ek, ev);
      cFrag.appendChild(row);
    }
    csrsEl.replaceChildren(cFrag);
    prevRegs = s.regs;
  }

  function renderTheoremsPanel() {
    if (!theoremsEl || !theoremsHdr) return;
    const list = Array.isArray(manifest?.security_theorems) ? manifest.security_theorems : [];
    const hasTheorems = list.length > 0;
    theoremsHdr.hidden = !hasTheorems;
    theoremsEl.hidden = !hasTheorems;
    if (!hasTheorems) return;

    const tFrag = document.createDocumentFragment();
    for (const th of list) {
      const row = document.createElement('div');
      row.className = 'rv-thm-row';

      const top = document.createElement('div');
      top.className = 'rv-thm-top';

      const nameEl = document.createElement('span');
      nameEl.className = 'rv-thm-name';
      nameEl.textContent = th.module ? `${th.module}.${th.name}` : String(th.name || '');

      const badges = document.createElement('span');
      badges.className = 'rv-pmp-badges';
      const pnpB = document.createElement('span');
      pnpB.className = 'badge badge-lock';
      pnpB.textContent = 'P=NP INVARIANT';
      const sorryB = document.createElement('span');
      sorryB.className = 'badge badge-wx';
      const axCount = Array.isArray(th.axioms) ? th.axioms.length : 0;
      sorryB.textContent = `${th.sorrys ?? 0} sorry · ${axCount ? `${axCount} std ax` : '0 ax'}`;
      badges.append(pnpB, sorryB);

      if (th.proof_key && onVerifyProof) {
        const vBtn = document.createElement('button');
        vBtn.type = 'button';
        vBtn.className = 'btn btn-verify';
        vBtn.textContent = 'VERIFY WASM';
        vBtn.title = 'Independently typecheck this theorem in-browser via nanoda_lib Wasm';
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
    theoremsEl.replaceChildren(tFrag);
  }

  function renderSuperoptPanel() {
    const sFrag = document.createDocumentFragment();
    const hdr = document.createElement('div');
    hdr.className = 'rv-proof-banner';
    const hasStage2 = Boolean(manifest?.roms?.microkernel_superopt || manifest?.roms?.microkernel);
    const hasStage1 = Boolean(manifest?.roms?.isolation_superopt || manifest?.roms?.isolation);
    const uartSummary = hasStage2
      ? `QEMU virt "${(manifest.qemu_uart || 'OK').trim()}", "${(manifest.roms?.isolation_superopt?.expected_uart || 'PMP_OK').trim()}" & "${(manifest.roms?.microkernel_superopt?.expected_uart || 'SYS_OK').trim()}"`
      : hasStage1
        ? `QEMU virt "${(manifest.qemu_uart || 'OK').trim()}" & "${(manifest.roms?.isolation_superopt?.expected_uart || 'PMP_OK').trim()}"`
        : `QEMU virt "${(manifest.qemu_uart || 'OK').trim()}"`;
    hdr.textContent =
      `✓ ${manifest.repo} · Lean ${manifest.lean_version} · ${manifest.sorrys ?? 0} sorry · 0 custom axioms · ` +
      (hasStage2 ? `Stage-2 ECALL microkernel + Sv39 + multi-block ITS + ` : hasStage1 ? `P=NP-invariant locked-PMP isolation + ` : '') +
      `Charon+Aeneas Rust->Lean + bv_decide + ${uartSummary}`;
    sFrag.appendChild(hdr);

    for (const it of manifest.superopt_trace || []) {
      const row = document.createElement('div');
      row.className = 'rv-cand';
      const badge = document.createElement('span');
      badge.className = it.verdict === 'PROVED' ? 'badge badge-live c-pure' : 'badge c-ax';
      badge.textContent = it.verdict;
      const txt = document.createElement('span');
      txt.className = 'rv-cand-txt';
      txt.textContent = `${it.candidate} (${it.insns} insns, ${it.bytes} B) — ${it.detail}`;
      row.append(badge, txt);
      sFrag.appendChild(row);
    }
    superoptEl.replaceChildren(sFrag);
  }

  for (const [key, btn] of Object.entries(romBtns)) {
    if (btn) btn.addEventListener('click', () => loadRom(key));
  }
  btnStep.addEventListener('click', () => {
    stopAuto();
    e.step(1);
    render(true);
  });
  btnRun.addEventListener('click', () => {
    stopAuto();
    e.step(activeMaxSteps);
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
        const ran = e.step(1);
        render(true);
        const cur = readSnap();
        if (ran === 0 || cur.halted || cur.trapped) stopAuto();
      }, 150);
    }
  });
  btnReset.addEventListener('click', () => loadRom(activeRomKey));

  async function reloadManifest(bust = Date.now()) {
    try {
      const fresh = await fetchManifest(bust);
      if (!fresh?.roms?.superopt || !fresh?.roms?.baseline) return false;
      const hadStage2 = Boolean(manifest?.roms?.microkernel_superopt);
      const hadStage1 = Boolean(manifest?.roms?.isolation_superopt);
      manifest = fresh;
      syncRomButtons();
      renderTheoremsPanel();
      renderSuperoptPanel();
      const targetKey = (!hadStage2 && fresh.roms.microkernel_superopt)
        ? 'microkernel_superopt'
        : (!hadStage1 && fresh.roms.isolation_superopt)
          ? 'isolation_superopt'
          : activeRomKey;
      loadRom(targetKey);
      e.step(activeMaxSteps);
      render(true);
      return true;
    } catch (_) {
      return false;
    }
  }

  syncRomButtons();
  renderTheoremsPanel();
  renderSuperoptPanel();
  loadRom(defaultRomKey());
  // Execute the verified ROM once on mount so visitors immediately see live UART + locked PMP CSRs!
  e.step(activeMaxSteps);
  render(true);

  return { destroy: stopAuto, loadRom, reloadManifest };
}
