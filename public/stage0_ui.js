// The Stage-0 proof gate as a workbench in SILICON (#soc/stage0). Loaded by soc_metal_panel.js when its fold is opened.
// One 19-byte formula and one 11-byte proof go through the Lean definition (its mirror in stage0_lrat.js) and through the
// compiled gate /stage0_lrat.wasm. Figures come from /metal-status.json. No inline styles, no innerHTML (strict CSP).

const ASSETS = (() => { try { return new URL(import.meta.url).search; } catch { return ''; } })();

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'tip') e.dataset.tipKey = v;
    else if (k === 'live') e.dataset.tipLive = v;
    else if (k === 'click') e.addEventListener('click', v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return e;
}
const btn = (label, click, attrs = {}) => h('button', { type: 'button', ...attrs, class: `btn ${attrs.class || ''}`.trim(), click }, label);
const row = (...kids) => h('div', { class: 'eng-btn-row' }, ...kids);
const hex = (b) => b.toString(16).padStart(2, '0');
const nf = (n) => n.toLocaleString('en-US');
const tone = (ok, text, tip, attrs = {}) => h('span', { class: `pill eng-tier-${ok ? 'a' : 'fail'}`, tip, ...attrs }, text);
/** Marks figures of earlier runs with the day of each run. A file that gives no day gets no mark. */
const recordedOn = (...days) => [...new Set(days)].filter(Boolean).map((d) => ` · recorded ${d}`).join('');

function table(cls, heads, rows) {
  return h('table', { class: `t-t ${cls}` },
    h('thead', null, h('tr', null, heads.map(([name, tip]) => h('th', { tip }, name)))),
    h('tbody', null, rows.map(({ tip, cells }) => h('tr', { tip }, cells.map((c) => h('td', null, c))))));
}

const GATE_STATES = {
  pass: ['PASS', 'eng-tier-a', 'eng.status.pass'],
  active: ['RUNNING', 'eng-tier-live', 'eng.status.warn'],
  warn: ['PENDING', 'eng-tier-c', 'eng.status.warn'],
  fail: ['FAIL', 'eng-tier-fail'],
  not_run: ['NOT RUN', 'pill-muted'],
  missing: ['NO DATA', 'eng-tier-fail'],
};
const NO_FILE = '/metal-status.json could not be read, so none of its figures are shown.';

/** The four checks of the ci-metal workflow, with what each measured. */
function gateRows(metal) {
  const from = (text) => (metal ? text(metal) : NO_FILE);
  return [
    ['01 · BUILD', 'eng.gate.01', 'build', from((m) => `${m.crates} zero-dep crates · RV64GC ${m.isas.rv64gc.stratum} (${m.isas.rv64gc.rom}) · AArch64 ${m.isas.aarch64.stratum} (${m.isas.aarch64.rom})`)],
    ['02 · VCG / FUZZ', 'eng.gate.02', 'vcg_fuzz', from((m) => `${nf(m.smtTotal - m.smtDisagreements)}/${nf(m.smtTotal)} QF_ABV vs Z3 5.5.0 · ${nf(m.walks)} Trace2FSM walks (${nf(m.walkMismatches)}/${nf(m.walkSteps)} mismatches)${recordedOn(m.smtDay, m.walkDay)}`)],
    ['03 · LRAT GATE', 'eng.gate.03', 'lrat', from((m) => `19 B CNF + 11 B LRAT through stage0_lrat.wasm · ${nf(m.lratProofs)} LRAT proofs (${(m.lratSteps / 1e6).toFixed(2)}M steps)${recordedOn(m.smtDay)}`)],
    ['04 · LEAN / NANODA', 'eng.gate.04', 'lean_nanoda', from(() => 'PhysProofSoC.Lrat0 · #103 · CIC₀')],
  ].map(([name, tip, id, measured]) => {
    const [text, cls, stateTip] = GATE_STATES[metal ? metal.gates[id] : 'missing'] ?? [String(metal.gates[id]).toUpperCase(), 'eng-tier-fail'];
    const why = metal?.gateReasons[id];
    return { tip, cells: [name, h('span', { class: `pill ${cls}`, tip: stateTip }, text), why ? `${measured} · ci-metal: ${why}` : measured] };
  });
}

/** What metal-status.json measured, per part of the stack. The last entry of a row is the source file. */
const PARTS = [
  ['lrat0-lean', 'Lrat0.lean', 'silicon/PhysProofSoC/Lrat0.lean'],
  ['stage0-lrat-check', 'vmp.rs', 'metal/tcb/stage0-lrat-check/src/vmp.rs'],
  ['rv64-stage0', 'vm-stage0', 'metal/tcb/vm-stage0/src/main.rs'],
  ['aarch64-stage0', 'vm-stage0-aarch64', 'metal/experimental/vm-stage0-aarch64/src/main.rs'],
  ['x86_64-stage0', 'vm-stage0-x86_64', 'metal/experimental/vm-stage0-x86_64/src/main.rs'],
  ['metal-smt', 'metal-smt', 'metal/synth/metal-smt/src/lib.rs'],
  ['trace2fsm', 'vm-trace-learn', 'metal/synth/vm-trace-learn/src/bbc.rs'],
  ['wasm-cores', 'vm-integration', 'metal/integration/vm-integration/tests/full_stack_pipeline.rs'],
];

const ISAS = [
  ['rv64gc', 'RV64GC E1', 'eng.isa.rv64', 'metal/tcb/vm-isa-rv64/src/stage0_vcg.rs'],
  ['aarch64', 'AARCH64 E0', 'eng.isa.aarch64', 'metal/experimental/vm-isa-aarch64/src/stage0_vcg.rs'],
  ['x86_64', 'X86-64 E0', 'eng.isa.x86_64', 'metal/experimental/vm-isa-x86_64/src/stage0_vcg.rs'],
];
const PRESET_TIPS = {
  valid_witness: 'eng.preset.valid',
  mutant_l1_dummy_cnf: 'eng.preset.l1',
  mutant_l2_hint_order: 'eng.preset.l2',
  mutant_l3_use_after_delete: 'eng.preset.l3',
  mutant_l4_missing_empty: 'eng.preset.l4',
};

/** Loads engine.css, which holds the .eng-* rules. Resolves once they apply, or if they can't be had. */
export function ensureStage0Css() {
  const old = document.getElementById('engine-css-link');
  if (old) return Promise.resolve();
  const link = h('link', { id: 'engine-css-link', rel: 'stylesheet', href: `/engine.css${ASSETS}` });
  return new Promise((done) => {
    link.addEventListener('load', done, { once: true });
    link.addEventListener('error', () => { link.remove(); done(); }, { once: true });
    document.head.appendChild(link);
  });
}

/**
 * Runs both checkers on the bytes. The gate admits a proof only if the Lean definition and the stricter rules of the
 * compiled gate both do.
 */
export function judge(L, cnf, lrat, gate) {
  const want = Uint8Array.from(L.STAGE0_VCG_CANONICAL_CNF_BYTES);
  const same = cnf.length === want.length && cnf.every((b, i) => b === want[i]);
  const c = L.decodePackedCnfWire(cnf, 6), p = L.decodeBinaryLratWire(lrat, 6);
  const bad = !c.ok ? c.reason : !p.ok ? p.reason : '';
  let lean;
  if (bad) {
    lean = { ok: false, cnfMatch: c.ok && same, lratOk: false, reason: bad, lrat: { ok: false, reason: bad, trace: [{ ok: false, step: c.ok ? 'Decode LRAT' : 'Decode CNF', code: bad, detail: 'The parser refuses these bytes.' }] } };
  } else {
    lean = L.verifyStage0VcgLrat0(L.STAGE0_VCG_CNF, c.clauses, p.steps);
    if (!same && lean.cnfMatch) lean = { ...lean, ok: false, cnfMatch: false, reason: 'ExpectedCnfMismatch' };
  }
  const stricter = lean.ok ? L.findStage0GateOnlyReject(c.clauses.length, p.steps) : null;
  const wasm = gate ? L.verifyWithStage0LratWasm(gate, want, cnf, lrat, 6) : null;
  const admitted = lean.ok && !stricter;
  return { lean, stricter, wasm, admitted, agree: wasm ? wasm.ok === admitted : null, reason: stricter ? stricter.reason : lean.reason, clauses: c.clauses, steps: p.steps };
}

export async function mountStage0(host, { metal, onOpenSource, onVerifyProof } = {}) {
  const [L] = await Promise.all([import(`./stage0_lrat.js${ASSETS}`), ensureStage0Css()]);
  const st = { isa: 'rv64gc', preset: L.STAGE0_LRAT_PRESETS[0], cnf: null, lrat: null, changed: false, note: '', gate: null, gateFailed: false };
  const load = (preset) => {
    Object.assign(st, { preset, cnf: L.encodePackedCnfWire(preset.containerCnf), lrat: L.encodeBinaryLratWire(preset.steps), changed: false, note: '' });
  };
  const flip = (wire, i, bit) => {
    const next = Uint8Array.from(st[wire]);
    next[i] ^= bit;
    st.note = `${wire.toUpperCase()}[${i}]: 0x${hex(st[wire][i])} → 0x${hex(next[i])}`;
    st[wire] = next;
    st.changed = true;
    draw();
  };
  const flipAny = (wire) => flip(wire, Math.floor(Math.random() * st[wire].length), 1 << Math.floor(Math.random() * 8));
  const source = (label, path) => btn(label, () => onOpenSource?.(path, { repo: 'system', title: path }), { tip: 'eng.btn.source' });

  const theorems = [
    ['verifyLrat0_sound_unsat · Lrat0.lean:623–635', 'eng.wb.sig1', 'def verifyLrat0 (orig : List (List Lit0)) (steps : List StepKind0) : Bool\ntheorem verifyLrat0_sound_unsat :\n  verifyLrat0 orig steps = true → ∀ v : Nat → Bool, evalCnf v orig = true → False'],
    ['triIsaStage0VcgCnf_eq · Lrat0.lean:641–875', 'eng.wb.sig2', 'def verifyStage0VcgLrat0 (exp c : List (List Lit0)) (steps : List StepKind0) : Bool :=\n  cnfEq exp c && verifyLrat0 c steps\ntheorem triIsaStage0VcgCnf_eq : aarch64Cnf = rv64Cnf ∧ x86_64Cnf = rv64Cnf := ⟨rfl, rfl⟩'],
  ].map(([name, tip, code]) => h('div', { class: 'eng-fn-sig-box', tip }, h('span', { class: 'eng-fn-sig-name' }, name), h('pre', { class: 'eng-fn-code' }, code)));

  const live = h('div', { class: 'eng-stack' });
  const fixed = h('div', { class: 'eng-stack' },
    table('s0-gates', [['GATE', 'eng.stepper.hdr'], ['STATE', 'eng.th.state'], ['MEASURED', 'eng.th.measured']], gateRows(metal)),
    metal && table('s0-parts', [['PART'], ['MEASURED', 'eng.th.measured'], ['SOURCE', 'eng.btn.source']], PARTS.map(([id, name, path]) => ({
      cells: [id, metal.metric[id], onOpenSource ? h('button', { type: 'button', class: 'soc-t-src', title: path, click: () => onOpenSource(path, { repo: 'system', title: path }) }, name) : path],
    }))));
  host.replaceChildren(live, fixed);

  function wire(label, id, base, tip) {
    return h('div', { class: 'eng-hex-box' }, h('span', { class: 'eng-hex-label', tip }, label), h('div', { class: 'eng-byte-grid' }, [...st[id]].map((b, i) => {
      const was = base[i];
      const moved = was !== undefined && was !== b;
      return btn(hex(b), () => flip(id, i, 1), {
        class: `eng-byte-btn${moved ? ' is-mutated' : ''}`, tip: 'eng.wire.byte', 'data-at': `${id}${i}`,
        live: `Byte [${i}]: 0x${hex(moved ? was : b)}${moved ? ` → 0x${hex(b)}` : ' (unmodified)'}`,
      });
    })));
  }

  function draw() {
    const { preset, isa, gate } = st;
    const at = document.activeElement?.dataset?.at;
    const r = judge(L, st.cnf, st.lrat, gate);
    const { lean, stricter, wasm, admitted, agree } = r;
    const [, , , vcgPath] = ISAS.find(([id]) => id === isa);
    const obligations = { rv64gc: L.STAGE0_VCG_OBLIGATIONS, aarch64: L.AARCH64_STAGE0_VCG_OBLIGATIONS, x86_64: L.X86_64_STAGE0_VCG_OBLIGATIONS }[isa];
    const prefix = { aarch64: 'aarch64', x86_64: 'x86_64' }[isa];
    const theorem = st.changed ? 'changed bytes'
      : prefix && preset.id === 'valid_witness' ? `${prefix}Stage0KernelVcgWitness_verified`
        : prefix && preset.id === 'mutant_l1_dummy_cnf' ? `mutantL${prefix === 'aarch64' ? 5 : 6}_${prefix}_dummy_cnf_forgery_killed`
          : preset.theorem;
    const steps = [
      { ok: lean.cnfMatch, step: 'Step 0 · cnfEq', code: lean.cnfMatch ? 'MATCH (7/7)' : 'ExpectedCnfMismatch', tip: 'eng.trace.bind',
        detail: lean.cnfMatch ? 'The formula is the canonical 19 B formula, byte for byte.' : `${st.cnf.length} B, ${r.clauses.length} clauses, instead of the canonical 19 B with 7 clauses.` },
      ...lean.lrat.trace,
      ...(stricter ? [{ ok: false, step: 'Compiled gate', code: stricter.reason, detail: `${stricter.detail} verifyLrat0 in Lean allows this.` }] : []),
    ];
    const receipt = () => ({
      tier: 'cic0',
      badge: 'PROOF #103 · CIC₀ · 0 AXIOMS',
      title: 'PhysProofSoC.Lrat0 · Stage-0 LRAT gate',
      subtitle: 'An accepted proof means that the formula has no solution. The gate also asks for the expected formula.',
      rows: [
        ['KERNEL', '0 axioms · nanoda_lib 0.4.33'],
        ['THREE ISAS', 'triIsaStage0VcgCnf_eq : ⟨rfl, rfl⟩'],
        ['THIS BROWSER', wasm ? `stage0_lrat.wasm ${(gate.bytes / 1024).toFixed(1)} KiB · ${wasm.ok ? 'ADMIT' : wasm.reason}` : 'stage0_lrat.wasm did not run in this browser'],
        ['WIRE', `${st.cnf.length} B CNF + ${st.lrat.length} B LRAT`],
      ],
      footer: 'physproof-system/silicon/PhysProofSoC/Lrat0.lean',
      url: 'https://physproof.thisness.us/#verify/soc_lrat0_stage0_cic0',
      filename: 'physproof-lrat0-proof-103',
    });
    const copy = (fn) => (e) => { const b = e.currentTarget; import(`./receipt_card.js${ASSETS}`).then((m) => m[fn](receipt(), b)).catch(() => {}); };

    live.replaceChildren(
      h('div', { class: 'eng-preset-bar' },
        L.STAGE0_LRAT_PRESETS.map((p) => btn(p.label, () => { load(p); draw(); }, {
          class: `eng-preset-btn${p.isMutant ? ' is-mutant' : ''}${p === preset && !st.changed ? ' is-active' : ''}`, tip: PRESET_TIPS[p.id], live: p.theorem, 'data-at': p.id, 'aria-pressed': String(p === preset && !st.changed),
        })),
        btn('FLIP CNF BIT', () => flipAny('cnf'), { tip: 'eng.chaos.cnf', 'data-at': 'any-cnf' }),
        btn('FLIP LRAT BIT', () => flipAny('lrat'), { tip: 'eng.chaos.lrat', 'data-at': 'any-lrat' }),
        btn('RESET', () => { load(preset); draw(); }, { tip: 'eng.reset', 'data-at': 'reset' })),
      h('div', { class: `eng-verdict-banner ${admitted ? 'is-pass' : 'is-reject'}` },
        h('span', { class: 'eng-verdict-title' }, `${admitted ? 'ADMITTED' : `REJECTED · ${r.reason}`} · ${theorem}`),
        h('div', { class: 'eng-verdict-gates' },
          tone(lean.ok, `LEAN ${lean.ok ? 'ADMIT' : lean.reason}`, 'eng.oracle.lean'),
          wasm ? tone(wasm.ok, `stage0_lrat.wasm ${wasm.ok ? 'ADMIT' : wasm.reason} (${wasm.elapsedUs} µs)`, 'eng.oracle.wasm')
            : h('span', { class: 'pill pill-muted', tip: 'eng.oracle.wasm' }, st.gateFailed ? '/stage0_lrat.wasm DID NOT LOAD' : 'LOADING /stage0_lrat.wasm'),
          wasm && h('span', { class: `pill eng-tier-${!agree ? 'fail' : stricter ? 'c' : 'a'}`, tip: 'eng.oracle.parity' }, !agree ? 'VERDICTS DIFFER' : stricter ? 'RUST GATE IS STRICTER HERE' : 'SAME VERDICT'),
          tone(lean.cnfMatch, `cnfEq = ${lean.cnfMatch}`, 'eng.verdict.cnfeq'),
          h('span', { class: `pill eng-tier-${lean.lratOk ? 'c' : 'fail'}`, tip: 'eng.verdict.lrat0' }, `verifyLrat0 = ${lean.lratOk}`),
          tone(admitted, `STAGE-0 GATE = ${admitted ? 'ADMIT' : 'FAIL-CLOSED'}`, 'eng.verdict.gate'),
          wasm && h('span', { class: 'eng-hint', tip: 'eng.oracle.crc' }, `${(gate.bytes / 1024).toFixed(1)} KiB · CRC32 0x${wasm.cnfCrcHex} · 0x${wasm.lratCrcHex}`)),
        st.note && h('div', { class: 'eng-verdict-note' }, st.note)),
      h('div', { class: 'eng-eval-grid' },
        h('div', { class: 'eng-sub-panel' },
          wire(`CNF · ${st.cnf.length} B`, 'cnf', L.STAGE0_VCG_CANONICAL_CNF_BYTES, 'eng.ob.hdr'),
          wire(`LRAT · ${st.lrat.length} B`, 'lrat', L.encodeBinaryLratWire(preset.steps), 'eng.ob.hdr'),
          h('div', { class: 'eng-isa-row' }, h('span', { class: 'eng-hex-label', tip: 'eng.ob.hdr' }, 'THE SIX OBLIGATIONS'), row(ISAS.map(([id, name, tip]) => btn(metal ? `${name} · ${metal.isas[id].pcbmBytes} B` : name, () => { st.isa = id; draw(); }, {
            class: `eng-preset-btn${id === isa ? ' is-active' : ''}`, tip, 'data-at': id, 'aria-pressed': String(id === isa),
          })))),
          h('div', { class: 'eng-ob-list' }, obligations.map((o) => h('div', { class: 'eng-ob-row', tip: `eng.ob.${o.id}` }, h('span', { class: 'eng-ob-id' }, `${o.id} ${o.clause}`), h('span', null, o.label))))),
        h('div', { class: 'eng-sub-panel' },
          h('span', { class: 'eng-hex-label', tip: 'eng.trace.hdr' }, `TRACE · ${r.clauses.length} CLAUSES · ${r.steps.length} STEP${r.steps.length === 1 ? '' : 'S'}`),
          h('pre', { class: 'eng-fn-code' }, r.clauses.map((c, i) => `c${i + 1}:${L.fmtClause(c)}`).join('  ')),
          h('div', { class: 'eng-trace-list' }, steps.map((t) => h('div', { class: `eng-trace-row ${t.ok ? 'is-ok' : 'is-fail'}`, tip: t.tip }, h('div', { class: 'eng-trace-head' }, h('span', null, t.step), tone(t.ok, t.code)), h('div', { class: 'eng-trace-detail' }, t.detail)))),
          theorems)),
      row(onVerifyProof && btn('VERIFY #103', () => onVerifyProof('soc_lrat0_stage0_cic0'), { class: 'btn-verify', live: 'PhysProofSoC.Lrat0 · CIC₀ · 0 axioms' }),
        onOpenSource && [source('Lrat0.lean', 'silicon/PhysProofSoC/Lrat0.lean'), source('stage0_vcg.rs', vcgPath), source('vmp.rs', 'metal/tcb/stage0-lrat-check/src/vmp.rs')],
        btn('RECEIPT SVG', copy('copyReceiptSvg'), { tip: 'receipt.copy_svg' }), btn('RECEIPT MD', copy('copyReceiptMarkdown'), { tip: 'receipt.copy_md' })));
    if (at) live.querySelector(`[data-at="${at}"]`)?.focus({ preventScroll: true });
  }

  load(st.preset);
  draw();
  L.loadStage0Gate().then((gate) => { st.gate = gate; }, () => { st.gateFailed = true; }).then(draw);
}
