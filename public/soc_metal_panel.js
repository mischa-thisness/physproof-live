// PhysProof Live — Consolidated Bare-Metal Commercial Silicon Workbench (#soc · physproof-system/metal)
// Lazy-loaded strictly inside #soc (0 B cold boot, 0 inline styles, 0 innerHTML).
// Runs real #![no_std] Rust Wasm cores:
//   - /metal-smt.wasm   (QF_BV CDCL + binary LRAT checked by physproof-system/metal/tcb/stage0-lrat-check)
//   - /metal-trace.wasm (Trace2FSM 32-byte .vmt MMIO/DMA classifier & Mealy automaton verifier)

const SMT_RULE_NAMES = ['NONE', 'ARENA_BOUNDS', 'FB_MMIO_WRAP', 'CAP_MMIO_FIREWALL', 'DMA_RING_ALIAS', 'WCET_LOOP_BOUND'];
const TRACE_STATE_NAMES = ['RESET', 'INIT', 'IOMMU_LOCK', 'ARMED', 'IO_ACTIVE', 'IRQ_ACK', 'FAULT'];

const SMT_PRESETS = [
  { id: 'safe', label: 'CHECK SAFE LIMITS (0x1F)', mask: 0x1f, arena: 262144, pkt: 1500, fb: 1024, wcet: 4096, cls: 'btn btn-xs btn-verify' },
  { id: 'm1', label: 'MUTANT 1 · DROP CLAMP', mask: 0x1e, arena: 262144, pkt: 1500, fb: 1024, wcet: 4096, cls: 'btn btn-xs' },
  { id: 'm2', label: 'MUTANT 2 · ROGUE MMIO', mask: 0x1d, arena: 262144, pkt: 1500, fb: 1024, wcet: 4096, cls: 'btn btn-xs' },
  { id: 'm3', label: 'MUTANT 3 · DMA ALIAS', mask: 0x1b, arena: 262144, pkt: 1500, fb: 1024, wcet: 4096, cls: 'btn btn-xs' },
  { id: 'm4', label: 'MUTANT 4 · LOOP WCET', mask: 0x17, arena: 262144, pkt: 1500, fb: 1024, wcet: 4096, cls: 'btn btn-xs' },
  { id: 'm5', label: 'MUTANT 5 · FB WRAP', mask: 0x0f, arena: 262144, pkt: 1500, fb: 1024, wcet: 4096, cls: 'btn btn-xs' },
];

const TRACE_PRESETS = [
  { id: 'apple_ok', label: 'APPLE DART ADDRESSES (CLEAN)', profile: 0, fault: 0, cls: 'btn btn-xs btn-verify' },
  { id: 'cx7_bar', label: 'CONNECTX-7 (MISSING BARRIER)', profile: 1, fault: 1, cls: 'btn btn-xs' },
  { id: 'nvme_dma', label: 'PCIE GEN5 NVME (DMA ALIAS)', profile: 2, fault: 2, cls: 'btn btn-xs' },
  { id: 'qcom_ok', label: 'SNAPDRAGON SMMUv3 ADDRESSES (CLEAN)', profile: 3, fault: 0, cls: 'btn btn-xs btn-verify' },
];

const METAL_CRATE_ROWS = [
  {
    dir: 'metal/tcb/stage0-lrat-check',
    stratum: 'E1 · TCB',
    badge: 'c-pure',
    role: '#![no_std] #![forbid(unsafe_code)] O(|P|) VMP1 binary RUP LRAT verifier (pinned into metal-smt.wasm)',
    path: 'metal/tcb/stage0-lrat-check/src/vmp.rs',
  },
  {
    dir: 'metal/tcb/noetheron-core-bdag + noetheron-ext-edag',
    stratum: 'E1 · TCB',
    badge: 'c-pure',
    role: 'Path C-Zero Plane-1 verifier (#![no_std] #![forbid(unsafe_code)]): BLAKE3-256 + 13-op ConvCert + RegVM + Z^7 Dim + Stoch_QBS + ArbBall',
    path: 'metal/tcb/noetheron-core-bdag/src/lib.rs',
  },
  {
    dir: 'metal/tcb/vm-isa-rv64 + vm-stage0',
    stratum: 'E1 · TCB',
    badge: 'c-pure',
    role: 'Hardware NAPOT PMP (L=1 W^X) + PR-0b CFG-join/signed-Lb/BLTU VCG fixes + strict cap_flags + UNIMP trap-fill (QEMU virt)',
    path: 'metal/tcb/vm-isa-rv64/src/stage0_vcg.rs',
  },
  {
    dir: 'metal/experimental/vm-stage0-aarch64',
    stratum: 'E0 · NON-TCB',
    badge: 'c-sorry',
    role: 'Quarantined prototype_unisolated: MMU-off EL2 -> EL0 UART stub (no hardware Stage-2/DART/SMMUv3 yet)',
    path: 'metal/experimental/vm-stage0-aarch64/src/main.rs',
  },
  {
    dir: 'metal/experimental/vm-stage0-x86_64',
    stratum: 'E0 · NON-TCB',
    badge: 'c-sorry',
    role: 'Quarantined prototype_unisolated: Ring-0 Rust X86_64Core software interpreter over .bss (no hardware VMX/EPT/VT-d)',
    path: 'metal/experimental/vm-stage0-x86_64/src/main.rs',
  },
  {
    dir: 'metal/synth/metal-smt + vm-trace-learn',
    stratum: 'SYNTH · NON-TCB',
    badge: 'c-live',
    role: 'Untrusted QF_ABV + LRAT solver (fuzzed against Z3 5.5.0) & Active L* Interleaved BBC over 5 QEMU qtest devices',
    path: 'metal/synth/metal-smt/src/lib.rs',
  },
  {
    dir: 'metal/integration/noetheron-wasm',
    stratum: 'WASM32 · LAZY',
    badge: 'c-pure',
    role: 'Zero-dep #![no_std] 3-function C ABI Wasm32 sidecar (+0 B cold boot, bit-for-bit RV64GC digest parity)',
    path: 'metal/integration/noetheron-wasm/src/lib.rs',
  },
];

const METAL_STATUS_MISSING =
  'The bare-metal status file could not be read, so none of its figures are shown. Reload the page to try again.';

const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch (_) {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

let cssReady = null;
/** Loads /metal_soc.css, which also lays out #soc itself. Resolves to true once it applies, to false if it did not load. */
export function ensureMetalSocCss() {
  if (typeof document === 'undefined') return Promise.resolve(true);
  const present = document.querySelectorAll('#metal-soc-css-link, link[data-metal-soc-css="1"]');
  // A link that failed to load has a sheet too, but an empty one.
  if ([...present].some((link) => link.sheet?.cssRules.length > 0)) return Promise.resolve(true);
  return (cssReady ||= new Promise((resolve) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = assetUrl('/metal_soc.css');
    link.dataset.metalSocCss = '1';
    link.addEventListener('load', () => resolve(true), { once: true });
    link.addEventListener('error', () => {
      link.remove();
      cssReady = null;
      resolve(false);
    }, { once: true });
    document.head.appendChild(link);
  }));
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

const fmt = (n) => n.toLocaleString('en-US');
const recordedOn = (day) => (day ? ` · recorded ${day}` : ''); // '' for an older file, which gives no day

export function readSmtResultFromMemory(memory, ptr) {
  const dv = new DataView(memory.buffer, ptr, 80);
  const badLo = BigInt(dv.getUint32(64, true));
  const badHi = BigInt(dv.getUint32(68, true));
  const limLo = BigInt(dv.getUint32(72, true));
  const limHi = BigInt(dv.getUint32(76, true));
  return {
    status: dv.getUint32(0, true),
    violatedRule: dv.getUint32(4, true),
    numVars: dv.getUint32(8, true),
    numClauses: dv.getUint32(12, true),
    decisions: dv.getUint32(16, true),
    propagations: dv.getUint32(20, true),
    conflicts: dv.getUint32(24, true),
    learnedClauses: dv.getUint32(28, true),
    lratSteps: dv.getUint32(32, true),
    lratVerified: dv.getUint32(36, true),
    propertiesChecked: dv.getUint32(40, true),
    cexPktLen: dv.getUint32(44, true),
    cexRxOffset: dv.getUint32(48, true),
    cexCoordX: dv.getUint32(52, true),
    cexCoordY: dv.getUint32(56, true),
    cexLoopIters: dv.getUint32(60, true),
    cexBadAddr: (badHi << 32n) | badLo,
    cexLimit: (limHi << 32n) | limLo,
  };
}

export function readTraceStatsFromMemory(memory, ptr) {
  const dv = new DataView(memory.buffer, ptr, 48);
  return {
    profileId: dv.getUint32(0, true),
    eventCount: dv.getUint32(4, true),
    regCount: dv.getUint32(8, true),
    transitionCount: dv.getUint32(12, true),
    finalState: dv.getUint32(16, true),
    barrierViolations: dv.getUint32(20, true),
    iommuViolations: dv.getUint32(24, true),
    pollLoopsBounded: dv.getUint32(28, true),
    hcdValid: dv.getUint32(32, true),
    iommuApertureLo: dv.getUint32(36, true),
    iommuApertureHi: dv.getUint32(40, true),
    faultMode: dv.getUint32(44, true),
  };
}

/**
 * Mounts the panel. Resolves to false if /metal-status.json or the stylesheet could not be read, so the caller can mount it
 * again later. Without the stylesheet it stays empty, because its height would take all the room of the cockpit above it.
 */
export async function mountSocMetalPanel(hostEl, { onOpenSource, onVerifyProof } = {}) {
  if (!hostEl) return false;
  const [cssOk, metal, vizKit] = await Promise.all([
    ensureMetalSocCss(),
    import(assetUrl('./metal_status.js')).then((m) => m.loadMetalStatus()).catch(() => null),
    import(assetUrl('./viz_kit.js')).catch(() => null),
  ]);
  if (!cssOk) return false;

  let smtInst = null;
  let traceInst = null;

  async function ensureSmt() {
    if (smtInst) return smtInst;
    const res = await fetch(assetUrl('/metal-smt.wasm'), { credentials: 'same-origin' });
    const bytes = await res.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    smtInst = instance;
    return smtInst;
  }

  async function ensureTrace() {
    if (traceInst) return traceInst;
    const res = await fetch(assetUrl('/metal-trace.wasm'), { credentials: 'same-origin' });
    const bytes = await res.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes, {});
    traceInst = instance;
    return traceInst;
  }

  const frag = document.createDocumentFragment();

  // Header bar
  const hdr = el('div', 'tel-sec-hdr');
  const crateText = metal ? `${metal.crates} ZERO-DEP CRATES · ` : '';
  hdr.append(el('span', '', `BARE-METAL COMMERCIAL SILICON (physproof-system/metal · ${crateText}STAGE-0, SMT & TRACE2FSM)`));
  const hdrActs = el('span', 'tel-hdr-actions');
  if (onOpenSource) {
    const bCnl = el('button', 'btn btn-xs btn-verify', 'CNL-20261220-BC75');
    bCnl.type = 'button';
    bCnl.addEventListener('click', () =>
      onOpenSource('docs/council/CNL-20261220-BC75_verified_metal_consolidation.md', {
        repo: 'system',
        title: 'CNL-20261220-BC75 Bare-Metal Consolidation Council',
      })
    );
    const bDr = el('button', 'btn btn-xs', 'DR-20261220-1C48');
    bDr.type = 'button';
    bDr.addEventListener('click', () =>
      onOpenSource('docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md', {
        repo: 'system',
        title: 'DR-20261220-1C48 Dual-Substrate Synthesis',
      })
    );
    hdrActs.append(bCnl, bDr);
  }
  if (onVerifyProof) {
    const b103 = el('button', 'btn btn-xs btn-verify', 'VERIFY #103 (LRAT0)');
    b103.type = 'button';
    b103.addEventListener('click', () => onVerifyProof('soc_lrat0_stage0_cic0'));
    const b109 = el('button', 'btn btn-xs btn-verify', 'VERIFY #109 (RV64 TV)');
    b109.type = 'button';
    b109.addEventListener('click', () => onVerifyProof('stage0_lrat_rv64_cic0'));
    hdrActs.append(b103, b109);
  }
  if (metal) hdrActs.append(el('span', 'pill c-pure', `physproof-system@${metal.commit}`));
  hdr.append(hdrActs);
  if (vizKit) vizKit.decorateHeader(hdr, 'soc');
  frag.append(hdr);

  // 1. Figures from /metal-status.json: charts and one card per ISA
  if (metal) {
    if (vizKit) frag.append(buildStatusCharts(vizKit, metal));
    frag.append(buildStrataCards(Object.values(metal.isas)));
  } else {
    frag.append(el('div', 'soc-metal-out is-cex', METAL_STATUS_MISSING));
  }

  // 2. Dual Interactive Bare-Metal Wasm Labs (metal-smt.wasm + metal-trace.wasm)
  const labsGrid = el('div', 'soc-metal-labs');

  // Left lab: metal-smt.wasm QF_BV + stage0-lrat-check
  const smtBox = el('section', 'soc-metal-lab');
  const smtHdr = el('div', 'soc-metal-card-top');
  smtHdr.append(
    el('span', 'soc-metal-card-name', 'IN-BROWSER METAL-SMT.WASM (QF_BV CDCL + STAGE0-LRAT-CHECK)'),
    el('span', 'badge c-live', '31.7 KB RAW · 8.6 KB BR-11')
  );
  const smtBtns = el('div', 'soc-metal-btn-row');
  const smtOut = el('pre', 'soc-metal-out', 'Initializing metal-smt.wasm (pinned to physproof-system/metal/tcb/stage0-lrat-check)…');

  async function runSmtPreset(preset) {
    try {
      const t0 = performance.now();
      const inst = await ensureSmt();
      const st = inst.exports.smt_solve_pcbm(preset.arena, preset.pkt, preset.fb, preset.wcet, preset.mask);
      const dt = (performance.now() - t0).toFixed(2);
      const r = readSmtResultFromMemory(inst.exports.memory, inst.exports.smt_result_ptr());
      if (st === 0) {
        smtOut.className = 'soc-metal-out is-ok';
        smtOut.textContent =
          `[UNSAT PROVED · ${dt} ms] ${preset.label}\n` +
          `  properties=${r.propertiesChecked}/5 · vars=${r.numVars} · clauses=${r.numClauses} · decisions=${r.decisions} · conflicts=${r.conflicts}\n` +
          `  LRAT steps=${r.lratSteps} · stage0-lrat-check independent verdict=${r.lratVerified === 1 ? 'VERIFIED (empty clause □)' : 'FAILED'}\n` +
          '  scope: built-in example limits; no .pcbm file is read, and four of the five properties take their limit as an assumption';
      } else if (st !== 1) {
        smtOut.className = 'soc-metal-out is-cex';
        smtOut.textContent =
          `[NO RESULT · ${dt} ms] ${preset.label}\n` +
          `  the solver reached its search limit, or stage0-lrat-check did not accept the proof (status ${st})\n` +
          `  vars=${r.numVars} · clauses=${r.numClauses} · decisions=${r.decisions} · conflicts=${r.conflicts}`;
      } else {
        smtOut.className = 'soc-metal-out is-cex';
        const ruleName = SMT_RULE_NAMES[r.violatedRule] || `RULE_${r.violatedRule}`;
        smtOut.textContent =
          `[SAT COUNTEREXAMPLE KILLED · ${dt} ms] ${preset.label}\n` +
          `  violated_rule=${ruleName} · vars=${r.numVars} · clauses=${r.numClauses} · decisions=${r.decisions}\n` +
          `  witness: pkt_len=${r.cexPktLen} · rx_off=${r.cexRxOffset} · coord=(${r.cexCoordX},${r.cexCoordY}) · loop=${r.cexLoopIters} · bad_pa=0x${r.cexBadAddr.toString(16)}`;
      }
    } catch (err) {
      smtOut.className = 'soc-metal-out is-cex';
      smtOut.textContent = `metal-smt.wasm error: ${err?.message || err}`;
    }
  }

  for (const p of SMT_PRESETS) {
    const b = el('button', p.cls, p.label);
    b.type = 'button';
    b.addEventListener('click', () => runSmtPreset(p));
    smtBtns.append(b);
  }
  smtBox.append(smtHdr, smtBtns, smtOut);

  // Right lab: metal-trace.wasm Trace2FSM classifier
  const traceBox = el('section', 'soc-metal-lab');
  const traceHdr = el('div', 'soc-metal-card-top');
  traceHdr.append(
    el('span', 'soc-metal-card-name', 'IN-BROWSER METAL-TRACE.WASM (TRACE2FSM RULES ON A SCRIPTED TRACE)'),
    el('span', 'badge c-live', '5.5 KB RAW · 2.1 KB BR-11')
  );
  const traceBtns = el('div', 'soc-metal-btn-row');
  const traceOut = el('pre', 'soc-metal-out', 'Initializing metal-trace.wasm…');

  async function runTracePreset(preset) {
    try {
      const t0 = performance.now();
      const inst = await ensureTrace();
      const cnt = inst.exports.trace_load_profile(preset.profile, preset.fault);
      const ok = inst.exports.trace_run_classifier(cnt);
      const dt = (performance.now() - t0).toFixed(2);
      const st = readTraceStatsFromMemory(inst.exports.memory, inst.exports.trace_stats_ptr());
      const stateName = TRACE_STATE_NAMES[st.finalState] || `ST_${st.finalState}`;
      if (ok === 1) {
        traceOut.className = 'soc-metal-out is-ok';
        traceOut.textContent =
          `[SCRIPTED TRACE ACCEPTED · ${dt} ms] ${preset.label}\n` +
          `  events=${st.eventCount} · registers_classified=${st.regCount} · fsm_transitions=${st.transitionCount} · final_state=${stateName}\n` +
          `  barrier_violations=${st.barrierViolations} · iommu_violations=${st.iommuViolations} · poll_loops_bounded=${st.pollLoopsBounded}\n` +
          '  scope: the same scripted events for every chip, only the addresses differ; no trace from real hardware';
      } else {
        traceOut.className = 'soc-metal-out is-cex';
        traceOut.textContent =
          `[PLANTED FAULT CAUGHT · ${dt} ms] ${preset.label}\n` +
          `  events=${st.eventCount} · final_state=${stateName} · hcd_valid=${st.hcdValid}\n` +
          `  barrier_violations=${st.barrierViolations} · iommu_violations=${st.iommuViolations} (rejected fail-closed before Stage-0 admission)`;
      }
    } catch (err) {
      traceOut.className = 'soc-metal-out is-cex';
      traceOut.textContent = `metal-trace.wasm error: ${err?.message || err}`;
    }
  }

  for (const p of TRACE_PRESETS) {
    const b = el('button', p.cls, p.label);
    b.type = 'button';
    b.addEventListener('click', () => runTracePreset(p));
    traceBtns.append(b);
  }
  traceBox.append(traceHdr, traceBtns, traceOut);

  labsGrid.append(smtBox, traceBox);
  frag.append(labsGrid);

  // 2b. Noetheron Wasm32 Plane-1 Self-Check + 4 Non-Lean Co-Anchors Strip (lazy)
  const noethHost = el('div', 'soc-noeth-host');
  frag.append(noethHost);
  import(assetUrl('./noetheron_ui.js'))
    .then(async (mod) => {
      const mDoc = await mod.fetchEpistemicManifest();
      noethHost.replaceChildren(
        mod.buildNoetheronCoAnchorPanel({
          manifestDoc: mDoc,
          collapsible: false,
          autoRun: true,
          onOpenSource,
        })
      );
    })
    .catch(() => {});

  // 3. 4-Way Mechanical TCB Crate Matrix (pointing directly into physproof-system/metal/)
  const tblWrap = el('div', 'tel-tbl-wrap');
  const tbl = el('table', 'tel-tbl');
  const thead = el('thead');
  const trH = el('tr');
  for (const col of ['CONSOLIDATED CRATE PATH (physproof-system)', 'STRATUM', 'HONEST SCOPE & TCB BOUNDARY', 'SOURCE']) {
    trH.append(el('th', '', col));
  }
  thead.append(trH);
  const tbody = el('tbody');
  for (const row of METAL_CRATE_ROWS) {
    const tr = el('tr');
    const tdBadge = el('td');
    tdBadge.append(el('span', `badge ${row.badge}`, row.stratum));
    const tdAct = el('td');
    if (onOpenSource) {
      const bSrc = el('button', 'btn btn-xs', 'OPEN SOURCE');
      bSrc.type = 'button';
      bSrc.addEventListener('click', () => onOpenSource(row.path, { repo: 'system', title: row.path }));
      tdAct.append(bSrc);
    }
    tr.append(
      el('td', 'eng-mono', row.dir),
      tdBadge,
      el('td', 'soc-wrap-td', row.role),
      tdAct
    );
    tbody.append(tr);
  }
  tbl.append(thead, tbody);
  tblWrap.append(tbl);
  frag.append(tblWrap);

  hostEl.replaceChildren(frag);

  // Auto-run default safe PCBM proof + Apple Silicon clean trace once on mount (zero idle rAF)
  runSmtPreset(SMT_PRESETS[0]);
  runTracePreset(TRACE_PRESETS[0]);
  return Boolean(metal);
}

/** 3-ISA .pcbm wire footprint and fuzzing receipts. */
function buildStatusCharts(vizKit, metal) {
  const [rv64gc, aarch64, x86] = ['rv64gc', 'aarch64', 'x86_64'].map((id) => metal.isas[id].pcbmBytes);
  const agreed = metal.smtTotal - metal.smtDisagreements;
  const matched = metal.walks - metal.walkMismatches;
  const share = (part, total) => (total > 0 ? (100 * part) / total : 0);
  const row = el('div', 'vk-two-col');
  row.append(
    vizKit.buildBarHistogram({
      title: '3-ISA .PCBM STAGE-0 BINARY FOOTPRINT (BYTES)',
      icon: 'wire',
      subtitle: 'RV64GC E1 TCB vs quarantined AArch64 / x86_64 E0 prototypes',
      badge: '3 ISAs',
      badgeCls: 'c-live',
      height: 112,
      formatVal: (v) => `${v}B`,
      items: [
        { label: 'RV64GC E1', fullLabel: 'RV64GC Stage-0 (E1 · TCB)', value: rv64gc, readoutVal: `${rv64gc} B · E1 Hardware PMP`, detail: 'QEMU virt hardware NAPOT PMP boot verified', tone: 'pure' },
        { label: 'AArch64 E0', fullLabel: 'AArch64 Stage-0 (E0 · Experimental)', value: aarch64, readoutVal: `${aarch64} B · E0 Prototype`, detail: 'Quarantined in metal/experimental/ (MMU-off EL2)', tone: 'sorry' },
        { label: 'x86_64 E0', fullLabel: 'x86_64 Stage-0 (E0 · Experimental)', value: x86, readoutVal: `${x86} B · E0 Prototype`, detail: 'Quarantined in metal/experimental/ (PVH Ring-0)', tone: 'sorry' },
      ],
    }),
    vizKit.buildGoalStrip([
      {
        icon: 'audit',
        label: 'QF_ABV SMT vs Z3',
        valueText: `${fmt(agreed)} / ${fmt(metal.smtTotal)}`,
        subText: `${fmt(metal.lratProofs)} LRAT${recordedOn(metal.smtDay)}`,
        deltaText: `${fmt(metal.smtDisagreements)} DIS`,
        pct: share(agreed, metal.smtTotal),
        tone: metal.smtDisagreements ? 'sorry' : 'pure',
      },
      {
        icon: 'velocity',
        label: 'TRACE2FSM WALKS',
        valueText: `${fmt(metal.walks)} walks`,
        subText: `${fmt(metal.walkSteps)} steps${recordedOn(metal.walkDay)}`,
        deltaText: `${fmt(metal.walkMismatches)} MIS`,
        pct: share(matched, metal.walks),
        tone: metal.walkMismatches ? 'sorry' : 'live',
      },
    ])
  );
  return row;
}

/** One card per ISA with its maturity stratum (E1 vs E0). */
function buildStrataCards(isas) {
  const grid = el('div', 'soc-metal-strata');
  for (const isa of isas) {
    const isE1 = isa.stratum === 'E1';
    const card = el('article', `soc-metal-card ${isE1 ? 'is-e1' : 'is-e0'}`);
    const top = el('div', 'soc-metal-card-top');
    top.append(
      el('span', 'soc-metal-card-name', isa.name),
      el('span', `badge ${isE1 ? 'c-pure' : 'c-sorry'}`, isE1 ? 'E1 · HARDWARE PMP (TCB)' : 'E0 · PROTOTYPE (NON-TCB)')
    );
    card.append(
      top,
      el('div', 'soc-metal-card-meta', `${isa.target} · ${isa.rom} · ${isa.pcbmBytes} B .pcbm · mode=${isa.mode}`),
      el('div', 'soc-metal-card-desc', isa.isolation)
    );
    grid.append(card);
  }
  return grid;
}
