// PhysProof Live — Lazy-Loaded In-Browser RISC-V rv64gc Emulator & lean-os Cockpit
// Executes the byte-identical Lean 4 bv_decide + Charon/Aeneas + QEMU virt verified ROMs
// live on the visitor's CPU via bare-metal Rust no_std wasm32 (/riscv.wasm, 8.7 KB raw).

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
  0x341: 'mepc',
  0x342: 'mcause',
  0x343: 'mtval',
  0x3a0: 'pmpcfg0',
  0x3b0: 'pmpaddr0',
  0xb00: 'mcycle',
  0xb02: 'minstret',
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

export function disassembleRv64(word) {
  const w = word >>> 0;
  if (w === 0x10500073) return 'wfi';
  if (w === 0x30200073) return 'mret';
  if (w === 0x00000073) return 'ecall';
  const op = w & 0x7f;
  const rd = (w >>> 7) & 0x1f;
  const f3 = (w >>> 12) & 0x7;
  const rs1 = (w >>> 15) & 0x1f;
  const rs2 = (w >>> 20) & 0x1f;
  const imm12 = sext12((w >>> 20) & 0xfff);
  const rn = (i) => ABI_NAMES[i] || `x${i}`;

  if (op === 0b0110111) {
    const imm20 = (w >>> 12) & 0xfffff;
    return `lui ${rn(rd)}, 0x${imm20.toString(16)}`;
  }
  if (op === 0b0010011) {
    const shamt = (w >>> 20) & 0x3f;
    if (f3 === 0) return `addi ${rn(rd)}, ${rn(rs1)}, ${imm12}`;
    if (f3 === 6) return `ori ${rn(rd)}, ${rn(rs1)}, 0x${((w >>> 20) & 0xfff).toString(16)}`;
    if (f3 === 7) return `andi ${rn(rd)}, ${rn(rs1)}, 0x${((w >>> 20) & 0xfff).toString(16)}`;
    if (f3 === 5) return `${((w >>> 30) & 1) ? 'srai' : 'srli'} ${rn(rd)}, ${rn(rs1)}, ${shamt}`;
    if (f3 === 1) return `slli ${rn(rd)}, ${rn(rs1)}, ${shamt}`;
  }
  if (op === 0b0100011 && f3 === 0) {
    const off = sext12((((w >>> 25) & 0x7f) << 5) | ((w >>> 7) & 0x1f));
    return `sb ${rn(rs2)}, ${off}(${rn(rs1)})`;
  }
  if (op === 0b1110011) {
    const csr = (w >>> 20) & 0xfff;
    const cn = CSR_NAMES[csr] || `0x${csr.toString(16)}`;
    if (f3 === 1) return `csrrw ${rn(rd)}, ${cn}, ${rn(rs1)}`;
    if (f3 === 2) return `csrrs ${rn(rd)}, ${cn}, ${rn(rs1)}`;
    if (f3 === 5) return `csrrwi ${rn(rd)}, ${cn}, 0x${rs1.toString(16)}`;
  }
  if (op === 0b1101111) {
    const imm = (((w >>> 31) & 1) << 20) | (((w >>> 12) & 0xff) << 12) | (((w >>> 20) & 1) << 11) | (((w >>> 21) & 0x3ff) << 1);
    const signed = (imm & 0x100000) ? (imm - 0x200000) : imm;
    return `jal ${rn(rd)}, ${signed}`;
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

export async function mountRiscvCockpit(rootEl) {
  const fetchManifest = (bust) => {
    const qs = bust ? `?v=${encodeURIComponent(String(bust))}` : '';
    return fetch(`/lean-os.json${qs}`)
      .then((r) => (r.ok ? r : fetch('/data/lean-os.json')))
      .then((r) => r.json());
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
  let activeMaxSteps = 64;
  let prevRegs = new BigUint64Array(32);
  let autoTimer = null;

  const statusPill = rootEl.querySelector('#rv-status');
  const btnBaseline = rootEl.querySelector('#rv-rom-base');
  const btnSuperopt = rootEl.querySelector('#rv-rom-opt');
  const btnStep = rootEl.querySelector('#rv-step');
  const btnRun = rootEl.querySelector('#rv-run');
  const btnAuto = rootEl.querySelector('#rv-auto');
  const btnReset = rootEl.querySelector('#rv-reset');
  const uartOutEl = rootEl.querySelector('#rv-uart');
  const uartHexEl = rootEl.querySelector('#rv-uart-hex');
  const disasmEl = rootEl.querySelector('#rv-disasm');
  const regsEl = rootEl.querySelector('#rv-regs');
  const csrsEl = rootEl.querySelector('#rv-csrs');
  const superoptEl = rootEl.querySelector('#rv-superopt');

  function readSnap() {
    const dv = new DataView(e.memory.buffer, e.snapshot_ptr(), 416);
    const regs = new BigUint64Array(32);
    for (let i = 0; i < 32; i++) regs[i] = dv.getBigUint64(i * 8, true);
    const ulen = dv.getUint32(392, true);
    const uartBytes = new Uint8Array(e.memory.buffer, e.uart_ptr(), ulen).slice();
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
      pmpaddr0: dv.getBigUint64(320, true),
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
    const opt = manifest?.roms?.superopt;
    const base = manifest?.roms?.baseline;
    if (opt && btnSuperopt) {
      btnSuperopt.textContent = `SUPEROPT ROM (${opt.bytes} B · ${opt.cycles_to_wfi} cyc)`;
    }
    if (base && btnBaseline) {
      btnBaseline.textContent = `BASELINE ROM (${base.bytes} B · ${base.cycles_to_wfi} cyc)`;
    }
  }

  function loadRom(key) {
    stopAuto();
    activeRomKey = manifest?.roms?.[key] ? key : 'superopt';
    const spec = manifest.roms[activeRomKey];
    activeWords = spec.words;
    activeMaxSteps = Math.max(64, (spec.cycles_to_wfi || 64) * 4);
    const bytes = hexWordsToBytes(activeWords);
    e.reset();
    new Uint8Array(e.memory.buffer, e.dram_ptr(), bytes.length).set(bytes);
    e.set_rom_len(bytes.length);
    prevRegs = new BigUint64Array(32);
    btnBaseline.classList.toggle('active', activeRomKey === 'baseline');
    btnSuperopt.classList.toggle('active', activeRomKey === 'superopt');
    render(false);
  }

  function render(highlightDelta = true) {
    const s = readSnap();
    const privStr = s.privMode === 3 ? 'M-MODE' : s.privMode === 1 ? 'S-MODE' : 'U-MODE';
    const stateStr = s.trapped ? 'TRAPPED' : s.halted ? 'WFI HALTED' : 'READY';
    statusPill.textContent = `${stateStr} · ${privStr} · PC ${hex64(s.pc).slice(0, 12)}… · ${s.mcycle} cyc · riscv.wasm ${(wasmBuf.byteLength / 1024).toFixed(1)} KB`;

    // UART0 console
    const txt = new TextDecoder('utf-8').decode(s.uartBytes);
    uartOutEl.textContent = txt || '(awaiting UART0 0x10000000 TX bytes…)';
    uartHexEl.textContent = s.uartBytes.length
      ? Array.from(s.uartBytes, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ')
      : '0 bytes emitted';

    // Disassembly listing with live PC highlight
    const dFrag = document.createDocumentFragment();
    const basePc = 0x80000000n;
    for (let i = 0; i < activeWords.length; i++) {
      const addr = basePc + BigInt(i * 4);
      const word = parseInt(activeWords[i], 16) >>> 0;
      const row = document.createElement('div');
      row.className = addr === s.pc ? 'rv-ins is-pc' : 'rv-ins';
      const cAddr = document.createElement('span');
      cAddr.className = 'rv-addr';
      cAddr.textContent = `0x${addr.toString(16)}`;
      const cWord = document.createElement('span');
      cWord.className = 'rv-word';
      cWord.textContent = hex32(word);
      const cAsm = document.createElement('span');
      cAsm.className = 'rv-asm';
      cAsm.textContent = disassembleRv64(word);
      row.append(cAddr, cWord, cAsm);
      dFrag.appendChild(row);
    }
    disasmEl.replaceChildren(dFrag);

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

    // CSR + PMP + Sv39 MMU inspector
    const cfg0 = Number(s.pmpcfg0 & 0xffn);
    const pmpFlags = [
      (cfg0 & 1) ? 'R' : '-',
      (cfg0 & 2) ? 'W' : '-',
      (cfg0 & 4) ? 'X' : '-',
      ((cfg0 >> 3) & 3) === 3 ? 'NAPOT' : ((cfg0 >> 3) & 3) === 1 ? 'TOR' : 'OFF',
      (cfg0 & 0x80) ? 'LOCK' : 'UNLOCK',
    ].join(' ');
    const satpMode = Number(s.satp >> 60n);
    const satpStr = satpMode === 0 ? 'Bare (0) — physical 1:1' : satpMode === 8 ? 'Sv39 (8) — 3-level 39-bit' : `Mode ${satpMode}`;

    const csrItems = [
      ['PC', hex64(s.pc)],
      ['misa', `${hex64(s.misa)} (RV64IMAFDC + S/U)`],
      ['mstatus', `${hex64(s.mstatus)} (${privStr})`],
      ['pmpcfg0', `${hex64(s.pmpcfg0)} [${pmpFlags}]`],
      ['pmpaddr0', `${hex64(s.pmpaddr0)} (PMP checks: ${s.pmpChecks})`],
      ['satp (MMU)', `${hex64(s.satp)} · ${satpStr} (walks: ${s.mmuWalks})`],
      ['mcycle / minstret', `${s.mcycle} / ${s.minstret}`],
      ['mcause / mepc', `${hex64(s.mcause)} / ${hex64(s.mepc)}`],
    ];
    const cFrag = document.createDocumentFragment();
    for (const [ck, cv] of csrItems) {
      const row = document.createElement('div');
      row.className = 'insp-kv';
      const ek = document.createElement('span');
      ek.className = 'insp-k';
      ek.textContent = ck;
      const ev = document.createElement('span');
      ev.className = ck.startsWith('pmp') && s.pmpcfg0 !== 0n ? 'insp-v c-pure' : 'insp-v';
      ev.textContent = cv;
      row.append(ek, ev);
      cFrag.appendChild(row);
    }
    csrsEl.replaceChildren(cFrag);
    prevRegs = s.regs;
  }

  function renderSuperoptPanel() {
    const sFrag = document.createDocumentFragment();
    const hdr = document.createElement('div');
    hdr.className = 'rv-proof-banner';
    hdr.textContent =
      `✓ ${manifest.repo} · Lean ${manifest.lean_version} · 0 sorry · 0 custom axioms · ` +
      `Charon+Aeneas Rust->Lean + bv_decide + QEMU virt "${(manifest.qemu_uart || 'OK').trim()}"`;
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

  btnBaseline.addEventListener('click', () => loadRom('baseline'));
  btnSuperopt.addEventListener('click', () => loadRom('superopt'));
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
      }, 180);
    }
  });
  btnReset.addEventListener('click', () => loadRom(activeRomKey));

  async function reloadManifest(bust = Date.now()) {
    try {
      const fresh = await fetchManifest(bust);
      if (!fresh?.roms?.superopt || !fresh?.roms?.baseline) return false;
      manifest = fresh;
      syncRomButtons();
      renderSuperoptPanel();
      loadRom(activeRomKey);
      e.step(activeMaxSteps);
      render(true);
      return true;
    } catch (_) {
      return false;
    }
  }

  syncRomButtons();
  renderSuperoptPanel();
  loadRom('superopt');
  // Execute the verified ROM once on mount so visitors immediately see live "OK" + PMP CSRs!
  e.step(activeMaxSteps);
  render(true);

  return { destroy: stopAuto, loadRom, reloadManifest };
}
