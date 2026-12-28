// PhysProof Live — Core #10 Strictly Lazy Autonomous Engine & Verified Metal Observatory (#engine)
// Zero cold-boot bytes on / · Pure ES module · Lazy engine.css · Split PPLE v1 parser + CRC32 + SHA-256 chain
// Hard Epistemic UI Separation (CNL-20261208-2E61): Class A nanoda_lib vs Class C empirical vs In-Flight.
// Includes executable 1:1 mirror of Pure-CIC_0 PhysProofSoC.Lrat0 (Proof #103) & Verified Metal progress.
// Zero inline styles, zero innerHTML (strict CSP).

const textDecStrict = new TextDecoder('utf-8', { fatal: true });

const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

let engineCssLoaded = false;
function ensureEngineCss() {
  if (engineCssLoaded || typeof document === 'undefined') return;
  engineCssLoaded = true;
  if (document.getElementById('engine-css-link')) return;
  const link = document.createElement('link');
  link.id = 'engine-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/engine.css');
  document.head.appendChild(link);
}

const PPLE_MAGIC = 0x454c5050; // "PPLE" little-endian
const PPLE_VERSION = 1;
const PPLE_KIND_INDEX = 0;
const PPLE_KIND_SHARD = 1;
const HEADER_BYTES = 64;
const EPISODE_BYTES = 96;
const CELL_BYTES = 32;
const NODE_BYTES = 48;
const MAX_EPISODES = 500_000;
const MAX_CELLS = 250_000;
const MAX_NODES = 1_000_000;

export const TRUST_TIERS = Object.freeze({
  CLASS_A_KERNEL: Object.freeze({
    id: 'class_a_kernel_verified',
    label: 'KERNEL VERIFIED · nanoda_lib 0.4.33',
    shortLabel: 'KERNEL VERIFIED',
    badgeClass: 'pill eng-tier-a',
    accentClass: 'eng-b-a',
  }),
  CLASS_C_EMPIRICAL: Object.freeze({
    id: 'class_c_empirical_unverified_by_kernel',
    label: 'CLASS C EMPIRICAL · UNVERIFIED BY KERNEL',
    shortLabel: 'CLASS C EMPIRICAL',
    badgeClass: 'pill eng-tier-c',
    accentClass: 'eng-b-c',
  }),
  UNVERIFIED_IN_FLIGHT: Object.freeze({
    id: 'unverified_in_flight',
    label: 'UNVERIFIED IN-FLIGHT',
    shortLabel: 'IN-FLIGHT',
    badgeClass: 'pill eng-tier-live',
    accentClass: 'eng-b-l',
  }),
});

const CLASS_C_TARGET_RE =
  /(?:^|[:/._\-\s])(?:class_c_empirical_unverified_by_kernel|class[_-]?c|wave2|mvw2|empirical)(?:$|[:/._\-\s])/i;

/**
 * Hard Epistemic Trust-Tier Classifier (CNL-20261208-2E61).
 * Fails closed: any explicit Class C tag or empirical target marker ALWAYS resolves to
 * amber `CLASS C EMPIRICAL · UNVERIFIED BY KERNEL`, never green Class A kernel verified.
 */
export function classifyTrustTier(record = {}) {
  const explicitTier = String(record.trust_tier ?? record.trustTier ?? '').trim().toLowerCase();
  const target = String(record.target ?? '');
  if (
    explicitTier === 'class_c_empirical_unverified_by_kernel' ||
    explicitTier === 'class_c' ||
    CLASS_C_TARGET_RE.test(target)
  ) {
    return TRUST_TIERS.CLASS_C_EMPIRICAL;
  }
  if (record.inFlight === true || record.volatile === true || record.source === 'live') {
    return TRUST_TIERS.UNVERIFIED_IN_FLIGHT;
  }
  const flags = Number(record.rawFlags ?? record.flags ?? 0) | 0;
  const verifiedPass = (flags & 0x1) !== 0;
  const nanodaOk = (flags & 0x2) !== 0;
  const hygieneOk = (flags & 0x4) !== 0;
  if (verifiedPass && nanodaOk && hygieneOk) {
    return TRUST_TIERS.CLASS_A_KERNEL;
  }
  if (verifiedPass && !nanodaOk && hygieneOk) {
    return TRUST_TIERS.CLASS_C_EMPIRICAL;
  }
  return TRUST_TIERS.UNVERIFIED_IN_FLIGHT;
}

/**
 * Normalize legacy PPLE v1 episode target paths to canonical PhysProof Lean module paths
 * (e.g. `PhysProof.TheoryCerts.*` -> `PhysProof.Targets.TheoryCerts.*`).
 */
export function resolveEngineTargetModule(target) {
  const raw = String(target || '').trim();
  if (raw.startsWith('PhysProof.TheoryCerts.')) {
    return `PhysProof.Targets.${raw.slice('PhysProof.'.length)}`;
  }
  return raw;
}

// ---------------------------------------------------------------------------
// Pure-CIC_0 Proved Function Mirror: PhysProofSoC.Lrat0
// 1:1 executable counterpart of `silicon/PhysProofSoC/Lrat0.lean` (Proof #103)
// and `physproof-system/metal/tcb/stage0-lrat-check/src/vmp.rs` + `stage0_vcg.rs`.
// ---------------------------------------------------------------------------

export const STAGE0_VCG_OBLIGATIONS = Object.freeze([
  { id: 'v1', clause: '[+1]', label: 'CFI & non-privileged RV64IM decode (0 CSR/MRET/EBREAK/JALR)' },
  { id: 'v2', clause: '[+2]', label: 'Arena memory loads/stores strictly within [arena_base, arena_end)' },
  { id: 'v3', clause: '[+3]', label: 'MMIO loads/stores strictly within authorized UART0 aperture' },
  { id: 'v4', clause: '[+4]', label: 'All effective addresses disjoint from Stage-0 Monitor RAM' },
  { id: 'v5', clause: '[+5]', label: 'Counted backward loops & proved WCET <= header.wcet_cycles' },
  { id: 'v6', clause: '[+6]', label: 'Every U-mode ECALL carries authorized exit ID (a7 == 93)' },
]);

export const AARCH64_STAGE0_VCG_OBLIGATIONS = Object.freeze([
  { id: 'v1', clause: '[+1]', label: 'CFI & non-privileged A64 decode (0 MSR/MRS/ERET/HVC/SMC/BR)' },
  { id: 'v2', clause: '[+2]', label: 'Arena bounds model (E0 prototype — no hardware Stage-2 page tables yet)' },
  { id: 'v3', clause: '[+3]', label: 'MMIO loads/stores within authorized PL011 UART aperture (E0 model)' },
  { id: 'v4', clause: '[+4]', label: 'Effective address disjointness from EL2 monitor RAM (E0 MMU-off stub)' },
  { id: 'v5', clause: '[+5]', label: 'Counted backward loops & proved WCET <= header.wcet_cycles (CSDB/DSB SY)' },
  { id: 'v6', clause: '[+6]', label: 'Every EL0 SVC #0 carries authorized exit ID (x8 == 93)' },
]);

export const X86_64_STAGE0_VCG_OBLIGATIONS = Object.freeze([
  { id: 'v1', clause: '[+1]', label: 'CFI, zero privileged/RDTSC/WRMSR & zero secret Jcc (CMOVcc only)' },
  { id: 'v2', clause: '[+2]', label: 'Software X86_64Core arena bounds + LFENCE barriers (E0 — no hardware VMX/EPT)' },
  { id: 'v3', clause: '[+3]', label: 'Software MMIO aperture model + MFENCE (E0 — no hardware VT-d IOMMU)' },
  { id: 'v4', clause: '[+4]', label: 'Software .bss GUEST_RAM disjointness model (E0 Ring-0 interpreter)' },
  { id: 'v5', clause: '[+5]', label: 'Counted backward loops & proved WCET <= header.wcet_cycles' },
  { id: 'v6', clause: '[+6]', label: 'Software interpreter exit ID check (E0 — HLT with RAX == 93)' },
]);

export const STAGE0_VCG_CNF = Object.freeze([
  Object.freeze([1]),
  Object.freeze([2]),
  Object.freeze([3]),
  Object.freeze([4]),
  Object.freeze([5]),
  Object.freeze([6]),
  Object.freeze([-1, -2, -3, -4, -5, -6]),
]);

export const STAGE0_VCG_CANONICAL_CNF_BYTES = Object.freeze([
  0x02, 0x00, 0x04, 0x00, 0x06, 0x00, 0x08, 0x00, 0x0a, 0x00, 0x0c, 0x00,
  0x03, 0x05, 0x07, 0x09, 0x0b, 0x0d, 0x00,
]);
export const STAGE0_VCG_CANONICAL_LRAT_BYTES = Object.freeze([
  0x61, 0x08, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x00,
]);

export const STAGE0_LRAT_ERROR_NAMES = Object.freeze({
  0: 'Verified',
  1: 'ExpectedCnfMismatch',
  2: 'HintNotUnit',
  3: 'InvalidHintClause',
  4: 'MissingEmptyClause',
  5: 'NonMonotonicId',
  6: 'InvalidDeleteClause',
  7: 'TrailingHints',
  8: 'TruncatedWire',
  9: 'InvalidLiteral',
  10: 'CapacityExceeded',
  11: 'MalformedStepTag',
  12: 'DuplicateClauseId',
});

function writeLeb128Arr(out, val) {
  let v = val >>> 0;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) b |= 0x80;
    out.push(b);
  } while (v !== 0);
}

// Reads a number the way `read_leb128` in crates/physproof-lrat does: no trailing zero byte, at most `max`.
function readLeb128Arr(bytes, state, max = 0xffffffff) {
  let res = 0;
  let scale = 1;
  while (true) {
    if (state.pos >= bytes.length) return { ok: false, error: 'TruncatedWire' };
    const b = bytes[state.pos++];
    if (scale > 1 && b === 0) return { ok: false, error: 'TruncatedWire' };
    res += (b & 0x7f) * scale; // not `<<`, which wraps around after 32 bits
    if (res > max) return { ok: false, error: 'TruncatedWire' };
    if ((b & 0x80) === 0) return { ok: true, value: res };
    scale *= 128;
  }
}

export function encodePackedCnfWire(cnf) {
  const out = [];
  for (const clause of cnf) {
    for (const lit of clause) {
      const v = Math.abs(lit);
      writeLeb128Arr(out, (v << 1) | (lit < 0 ? 1 : 0));
    }
    out.push(0);
  }
  return new Uint8Array(out);
}

export function decodePackedCnfWire(bytes, numVars = 6) {
  const clauses = [];
  const st = { pos: 0 };
  while (st.pos < bytes.length) {
    const clause = [];
    let closed = false;
    while (st.pos < bytes.length) {
      const r = readLeb128Arr(bytes, st);
      if (!r.ok) return { ok: false, reason: 'TruncatedWire', clauses };
      if (r.value === 0) {
        closed = true;
        break;
      }
      const v = r.value >>> 1;
      if (v === 0 || v > numVars) return { ok: false, reason: 'InvalidLiteral', clauses };
      clause.push((r.value & 1) !== 0 ? -v : v);
    }
    if (!closed) return { ok: false, reason: 'TruncatedWire', clauses };
    clauses.push(clause);
  }
  return { ok: true, clauses };
}

export function encodeBinaryLratWire(steps) {
  const out = [];
  for (const step of steps) {
    if (step.kind === 'add') {
      out.push(0x61);
      writeLeb128Arr(out, step.id);
      for (const lit of step.lits || []) {
        const v = Math.abs(lit);
        writeLeb128Arr(out, (v << 1) | (lit < 0 ? 1 : 0));
      }
      out.push(0);
      for (const h of step.hints || []) writeLeb128Arr(out, h);
      out.push(0);
    } else if (step.kind === 'delete') {
      out.push(0x64);
      for (const id of step.ids || []) writeLeb128Arr(out, id);
      out.push(0);
    }
  }
  return new Uint8Array(out);
}

export function decodeBinaryLratWire(bytes, numVars = 6) {
  const steps = [];
  const st = { pos: 0 };
  while (st.pos < bytes.length) {
    const tag = bytes[st.pos++];
    if (tag === 0x61) {
      const idR = readLeb128Arr(bytes, st);
      if (!idR.ok) return { ok: false, reason: 'TruncatedWire', steps };
      if (idR.value === 0) return { ok: false, reason: 'NonMonotonicId', steps };
      const lits = [];
      let closedLits = false;
      while (st.pos < bytes.length) {
        const lr = readLeb128Arr(bytes, st);
        if (!lr.ok) return { ok: false, reason: 'TruncatedWire', steps };
        if (lr.value === 0) { closedLits = true; break; }
        const v = lr.value >>> 1;
        if (v === 0 || v > numVars) return { ok: false, reason: 'InvalidLiteral', steps };
        lits.push((lr.value & 1) !== 0 ? -v : v);
      }
      if (!closedLits) return { ok: false, reason: 'TruncatedWire', steps };
      const hints = [];
      let closedHints = false;
      while (st.pos < bytes.length) {
        const hr = readLeb128Arr(bytes, st);
        if (!hr.ok) return { ok: false, reason: 'TruncatedWire', steps };
        if (hr.value === 0) { closedHints = true; break; }
        hints.push(hr.value);
      }
      if (!closedHints) return { ok: false, reason: 'TruncatedWire', steps };
      steps.push({ kind: 'add', id: idR.value, lits, hints });
    } else if (tag === 0x64) {
      const ids = [];
      let closed = false;
      while (st.pos < bytes.length) {
        const dr = readLeb128Arr(bytes, st);
        if (!dr.ok) return { ok: false, reason: 'TruncatedWire', steps };
        if (dr.value === 0) { closed = true; break; }
        ids.push(dr.value);
      }
      if (!closed) return { ok: false, reason: 'TruncatedWire', steps };
      steps.push({ kind: 'delete', ids });
    } else {
      return { ok: false, reason: 'MalformedStepTag', steps };
    }
  }
  return { ok: true, steps };
}

/**
 * Execute compiled `#![no_std]` Rust `/stage0_lrat.wasm` side-by-side on raw wire bytes.
 */
export function verifyWithStage0LratWasm(wasmInst, expCnfBytes, containerCnfBytes, lratBytes, numVars = 6) {
  if (!wasmInst?.exports?.lrat_verify_stage0_vcg || !wasmInst?.exports?.memory) return null;
  const ex = wasmInst.exports;
  const basePtr = ex.lrat_buf_ptr() >>> 0;
  const cap = ex.lrat_buf_cap() >>> 0;
  const total = expCnfBytes.length + containerCnfBytes.length + lratBytes.length;
  if (total > cap) return { ok: false, code: 10, reason: 'CapacityExceeded', unboundOk: false, elapsedUs: 0 };
  const mem = new Uint8Array(ex.memory.buffer, basePtr, total);
  const expOff = 0;
  const cnfOff = expCnfBytes.length;
  const lratOff = cnfOff + containerCnfBytes.length;
  mem.set(expCnfBytes, expOff);
  mem.set(containerCnfBytes, cnfOff);
  mem.set(lratBytes, lratOff);
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const code = ex.lrat_verify_stage0_vcg(expOff, expCnfBytes.length, cnfOff, containerCnfBytes.length, lratOff, lratBytes.length, numVars) >>> 0;
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const unboundCode = typeof ex.lrat_verify_unbound === 'function'
    ? (ex.lrat_verify_unbound(cnfOff, containerCnfBytes.length, lratOff, lratBytes.length, numVars) >>> 0)
    : code;
  const cnfCrc = typeof ex.lrat_crc32 === 'function' ? (ex.lrat_crc32(cnfOff, containerCnfBytes.length) >>> 0) : 0;
  const lratCrc = typeof ex.lrat_crc32 === 'function' ? (ex.lrat_crc32(lratOff, lratBytes.length) >>> 0) : 0;
  return {
    ok: code === 0,
    code,
    reason: STAGE0_LRAT_ERROR_NAMES[code] || `Code(${code})`,
    unboundOk: unboundCode === 0,
    steps: typeof ex.lrat_last_steps === 'function' ? (ex.lrat_last_steps() >>> 0) : 0,
    cnfCrcHex: cnfCrc.toString(16).padStart(8, '0'),
    lratCrcHex: lratCrc.toString(16).padStart(8, '0'),
    elapsedUs: Math.max(1, Math.round((t1 - t0) * 1000)),
  };
}

let _receiptCardModP = null;
function loadReceiptCardMod() {
  if (!_receiptCardModP) {
    _receiptCardModP = import(assetUrl('./receipt_card.js'));
  }
  return _receiptCardModP;
}

export const STAGE0_LRAT_PRESETS = Object.freeze([
  Object.freeze({
    id: 'valid_witness',
    label: 'STAGE-0 VALID WITNESS',
    theorem: 'stage0KernelVcgWitness_verified',
    isMutant: false,
    expectedOk: true,
    summary:
      'Canonical 6-obligation, 7-clause Stage-0 RV64IM VCG refutation CNF (19 B packed LEB128) paired with the 1-step 11 B binary LRAT proof embedded in the VMP1 .pcbm bundle.',
    containerCnf: STAGE0_VCG_CNF,
    steps: Object.freeze([Object.freeze({ kind: 'add', id: 8, lits: [], hints: [1, 2, 3, 4, 5, 6, 7] })]),
  }),
  Object.freeze({
    id: 'mutant_l1_dummy_cnf',
    label: 'L1 · DUMMY-CNF FORGERY',
    theorem: 'mutantL1_dummy_cnf_forgery_killed',
    isMutant: true,
    expectedOk: false,
    summary:
      'arXiv:2611.28704 attack: embeds forged 2-clause dummy UNSAT CNF [[+1], [-1]] + valid LRAT [a 3 [] 1 2]. Passes unbound verifyLrat0 (= true), yet deterministically killed by verifyStage0VcgLrat0 (ExpectedCnfMismatch).',
    containerCnf: Object.freeze([Object.freeze([1]), Object.freeze([-1])]),
    steps: Object.freeze([Object.freeze({ kind: 'add', id: 3, lits: [], hints: [1, 2] })]),
  }),
  Object.freeze({
    id: 'mutant_l2_hint_order',
    label: 'L2 · TAMPERED RUP HINT',
    theorem: 'mutantL2_tampered_rup_hint_killed',
    isMutant: true,
    expectedOk: false,
    summary:
      'Places non-unit Clause 7 ([-1..-6]) ahead of unit propagations [1..6]. Fails linear-time RUP check immediately on Clause 7 with HintNotUnit (two distinct unassigned literals).',
    containerCnf: STAGE0_VCG_CNF,
    steps: Object.freeze([Object.freeze({ kind: 'add', id: 8, lits: [], hints: [7, 1, 2, 3, 4, 5, 6] })]),
  }),
  Object.freeze({
    id: 'mutant_l3_use_after_delete',
    label: 'L3 · USE-AFTER-DELETE',
    theorem: 'mutantL3_use_after_delete_killed',
    isMutant: true,
    expectedOk: false,
    summary:
      'Deletes active Clause 1 ([+1]) and then attempts to cite Hint 1 during empty-clause derivation. Rejected fail-closed by lookupClause0 (InvalidHintClause).',
    containerCnf: STAGE0_VCG_CNF,
    steps: Object.freeze([
      Object.freeze({ kind: 'delete', ids: [1] }),
      Object.freeze({ kind: 'add', id: 8, lits: [], hints: [1, 2, 3, 4, 5, 6, 7] }),
    ]),
  }),
  Object.freeze({
    id: 'mutant_l4_missing_empty',
    label: 'L4 · MISSING EMPTY □',
    theorem: 'mutantL4_missing_empty_clause_killed',
    isMutant: true,
    expectedOk: false,
    summary:
      'Executes a valid RUP Add step deriving [+1] (Clause 8) from Hint 1, then terminates without ever deriving the empty clause □ ([]). Rejected with MissingEmptyClause.',
    containerCnf: STAGE0_VCG_CNF,
    steps: Object.freeze([Object.freeze({ kind: 'add', id: 8, lits: [1], hints: [1] })]),
  }),
]);

function cnfEq0(f1, f2) {
  if (!Array.isArray(f1) || !Array.isArray(f2) || f1.length !== f2.length) return false;
  for (let i = 0; i < f1.length; i++) {
    const c1 = f1[i];
    const c2 = f2[i];
    if (!Array.isArray(c1) || !Array.isArray(c2) || c1.length !== c2.length) return false;
    for (let j = 0; j < c1.length; j++) {
      if (c1[j] !== c2[j]) return false;
    }
  }
  return true;
}

function fmtLit(l) {
  return l > 0 ? `+${l}` : `${l}`;
}

function fmtClause(c) {
  return c.length ? `[${c.map(fmtLit).join(', ')}]` : '□ ([])';
}

function checkHint0(marks, clause) {
  let unit = null;
  for (let i = 0; i < clause.length; i++) {
    const l = clause[i];
    if (marks.has(l)) {
      return { kind: 'invalid', code: 'HintSatisfied', detail: `literal ${fmtLit(l)} already marked true` };
    }
    if (marks.has(-l)) {
      continue;
    }
    if (unit === null) {
      unit = l;
    } else if (unit !== l) {
      return {
        kind: 'invalid',
        code: 'HintNotUnit',
        detail: `two unassigned literals (${fmtLit(unit)}, ${fmtLit(l)})`,
      };
    }
  }
  return unit === null ? { kind: 'conflict' } : { kind: 'unit', lit: unit };
}

/**
 * Pure functional 1:1 mirror of `PhysProofSoC.Lrat0.verifyLrat0` (`silicon/PhysProofSoC/Lrat0.lean:623`).
 * Enforces 1-based original clause indexing, strict monotonic Add IDs, linear-time RUP hint
 * propagation, fail-closed active-clause Delete, zero trailing hints, and final empty clause □.
 */
export function verifyLrat0(origCnf, steps) {
  const db = new Map();
  for (let i = 0; i < origCnf.length; i++) {
    db.set(i + 1, [...origCnf[i]]);
  }
  let lastId = origCnf.length;
  let derivedEmpty = false;
  const trace = [];

  for (let sIdx = 0; sIdx < steps.length; sIdx++) {
    const st = steps[sIdx];
    if (st.kind === 'delete') {
      const deleted = [];
      for (const delId of st.ids) {
        if (!db.has(delId)) {
          trace.push({
            ok: false,
            step: `Delete [${st.ids.join(', ')}]`,
            code: 'InvalidDeleteClause',
            detail: `Clause #${delId} is not active in clause DB.`,
          });
          return { ok: false, reason: 'InvalidDeleteClause', derivedEmpty, activeClauseCount: db.size, trace };
        }
        db.delete(delId);
        deleted.push(delId);
      }
      trace.push({
        ok: true,
        step: `Delete [${deleted.join(', ')}]`,
        code: 'Deleted',
        detail: `Removed active clause(s) ${deleted.map((x) => `#${x}`).join(', ')} (${db.size} active remaining).`,
      });
      continue;
    }

    if (st.kind === 'add') {
      const stepLbl = `Add #${st.id} ${fmtClause(st.lits)} hints=[${st.hints.join(', ')}]`;
      if (st.id < lastId + 1) {
        trace.push({
          ok: false,
          step: stepLbl,
          code: 'NonMonotonicId',
          detail: `Clause ID ${st.id} <= lastId ${lastId}.`,
        });
        return { ok: false, reason: 'NonMonotonicId', derivedEmpty, activeClauseCount: db.size, trace };
      }
      if (!st.hints.length) {
        trace.push({
          ok: false,
          step: stepLbl,
          code: 'EmptyHints',
          detail: 'RUP Add step requires >= 1 hint clause.',
        });
        return { ok: false, reason: 'EmptyHints', derivedEmpty, activeClauseCount: db.size, trace };
      }

      const marks = new Set(st.lits.map((l) => -l));
      const hopNotes = [];
      let conflictFound = false;

      for (let hIdx = 0; hIdx < st.hints.length; hIdx++) {
        const hId = st.hints[hIdx];
        const hClause = db.get(hId);
        if (!hClause) {
          trace.push({
            ok: false,
            step: stepLbl,
            code: 'InvalidHintClause',
            detail: `Hint #${hId} missing or deleted from active DB.`,
          });
          return { ok: false, reason: 'InvalidHintClause', derivedEmpty, activeClauseCount: db.size, trace };
        }
        const out = checkHint0(marks, hClause);
        if (out.kind === 'invalid') {
          trace.push({
            ok: false,
            step: stepLbl,
            code: out.code,
            detail: `Hint #${hId} ${fmtClause(hClause)} rejected: ${out.detail}.`,
          });
          return { ok: false, reason: out.code, derivedEmpty, activeClauseCount: db.size, trace };
        }
        if (out.kind === 'conflict') {
          if (hIdx < st.hints.length - 1) {
            trace.push({
              ok: false,
              step: stepLbl,
              code: 'TrailingHints',
              detail: `Conflict reached at hint #${hId}, but trailing hints remain.`,
            });
            return { ok: false, reason: 'TrailingHints', derivedEmpty, activeClauseCount: db.size, trace };
          }
          hopNotes.push(`#${hId}→⊥`);
          conflictFound = true;
          break;
        }
        marks.add(out.lit);
        hopNotes.push(`#${hId}→${fmtLit(out.lit)}`);
      }

      if (!conflictFound) {
        trace.push({
          ok: false,
          step: stepLbl,
          code: 'NoConflict',
          detail: `RUP chain ended without falsifying a hint clause (${hopNotes.join(' · ')}).`,
        });
        return { ok: false, reason: 'NoConflict', derivedEmpty, activeClauseCount: db.size, trace };
      }

      db.set(st.id, [...st.lits]);
      lastId = st.id;
      if (st.lits.length === 0) derivedEmpty = true;
      trace.push({
        ok: true,
        step: stepLbl,
        code: st.lits.length === 0 ? 'DerivedEmpty□' : 'RupVerified',
        detail: `RUP chain: ${hopNotes.join(' · ')} (${st.lits.length === 0 ? 'empty clause □ derived' : 'clause added'}).`,
      });
      continue;
    }

    return { ok: false, reason: 'UnknownStepKind', derivedEmpty, activeClauseCount: db.size, trace };
  }

  if (!derivedEmpty) {
    trace.push({
      ok: false,
      step: 'Final Check · Empty Clause □',
      code: 'MissingEmptyClause',
      detail: 'All RUP steps passed, but empty clause [] was never derived.',
    });
    return { ok: false, reason: 'MissingEmptyClause', derivedEmpty: false, activeClauseCount: db.size, trace };
  }

  return { ok: true, reason: 'UNSAT_PROVED', derivedEmpty: true, activeClauseCount: db.size, trace };
}

/**
 * Pure functional 1:1 mirror of `PhysProofSoC.Lrat0.verifyStage0VcgLrat0` (`Lrat0.lean:641`)
 * and `stage0_lrat_check::vmp::verify_vmp_container_against_vcg_cnf`.
 */
export function verifyStage0VcgLrat0(expectedVcgCnf, containerCnf, steps) {
  const cnfMatch = cnfEq0(expectedVcgCnf, containerCnf);
  const lrat = verifyLrat0(containerCnf, steps);
  const ok = cnfMatch && lrat.ok;
  return {
    ok,
    cnfMatch,
    lratOk: lrat.ok,
    reason: !cnfMatch ? 'ExpectedCnfMismatch' : lrat.reason,
    lrat,
  };
}

/**
 * The two rules that `lrat_verify_stage0_vcg` in stage0_lrat.wasm has on top of the Lean definition:
 * clause IDs leave no gap, and no derived clause holds both v and -v. `verifyLrat0` only asks for rising IDs.
 * Returns the first step that breaks one, or null.
 */
export function findStage0GateOnlyReject(origClauseCount, steps) {
  let lastId = origClauseCount;
  for (const st of steps) {
    if (st.kind !== 'add') continue;
    if (st.id !== lastId + 1) {
      return { reason: 'NonMonotonicId', detail: `Clause ID ${st.id} does not directly follow ${lastId}.` };
    }
    if (st.lits.some((l) => st.lits.includes(-l))) {
      return { reason: 'InvalidLiteral', detail: `Clause #${st.id} holds both a variable and its negation.` };
    }
    lastId = st.id;
  }
  return null;
}

// Precomputed IEEE 802.3 CRC32 table (matches src/edge.wasm::validate_pple)
const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[i] = c >>> 0;
  }
  return t;
})();

export function ieeeCrc32(bytes) {
  const u8 = toUint8Array(bytes);
  let crc = 0xffffffff;
  for (let i = 0; i < u8.length; i++) {
    crc = CRC32_TABLE[(crc ^ u8[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function verifyCrc32(bytes) {
  const u8 = toUint8Array(bytes);
  if (u8.byteLength < 4) {
    return { ok: false, expected: 0, actual: 0 };
  }
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const expected = dv.getUint32(u8.byteLength - 4, true);
  const actual = ieeeCrc32(u8.subarray(0, u8.byteLength - 4));
  return { ok: expected === actual, expected, actual };
}

function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  throw ppleError(1, 'Input must be an ArrayBuffer or TypedArray');
}

function bytesToHex(u8) {
  let out = '';
  for (let i = 0; i < u8.length; i++) {
    out += u8[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex) {
  const clean = String(hex || '').trim().toLowerCase();
  if (clean.length % 2 !== 0 || !/^[0-9a-f]*$/.test(clean)) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function ppleError(code, message) {
  const err = new Error(`PPLE v1 error (${code}): ${message}`);
  err.ppleCode = code;
  return err;
}

function decodePoolString(u8, strOff, strLen, relOff, len) {
  if (relOff > strLen || len > strLen - relOff) {
    throw ppleError(7, `String slice [${relOff}..${relOff + len}] exceeds pool length ${strLen}`);
  }
  try {
    return textDecStrict.decode(u8.subarray(strOff + relOff, strOff + relOff + len));
  } catch {
    throw ppleError(9, 'Invalid UTF-8 in string slice');
  }
}

/**
 * Parse and strictly validate a split PPLE v1 rolling index (`engine.bin`, kind = 0).
 * Return error codes (`err.ppleCode`) mirror `src/edge.wasm::validate_pple` (1..9).
 */
export function parsePpleIndex(buffer) {
  const u8 = toUint8Array(buffer);
  const len = u8.byteLength;
  if (len < HEADER_BYTES + 4) {
    throw ppleError(1, `Buffer too small (${len} B < 68 B)`);
  }
  const dv = new DataView(u8.buffer, u8.byteOffset, len);
  if (dv.getUint32(0, true) !== PPLE_MAGIC) {
    throw ppleError(2, 'Invalid magic header (expected "PPLE")');
  }
  const version = dv.getUint16(4, true);
  const kind = dv.getUint16(6, true);
  if (version !== PPLE_VERSION || kind !== PPLE_KIND_INDEX) {
    throw ppleError(3, `Unsupported version/kind (${version}/${kind}, expected 1/0)`);
  }

  const episodeCount = dv.getUint32(8, true);
  const cellCount = dv.getUint32(12, true);
  const episodesOff = dv.getUint32(16, true);
  const cellsOff = dv.getUint32(20, true);
  const strOff = dv.getUint32(24, true);
  const strLen = dv.getUint32(28, true);

  if (episodeCount > MAX_EPISODES) {
    throw ppleError(4, `episode_count ${episodeCount} exceeds cap ${MAX_EPISODES}`);
  }
  if (cellCount > MAX_CELLS) {
    throw ppleError(5, `cell_count ${cellCount} exceeds cap ${MAX_CELLS}`);
  }

  const payloadLimit = len - 4;
  const episodesEnd = episodesOff + episodeCount * EPISODE_BYTES;
  if (episodesOff < HEADER_BYTES || (episodesOff & 7) !== 0 || episodesEnd > payloadLimit) {
    throw ppleError(4, 'Episodes table misaligned or out of bounds');
  }

  const cellsEnd = cellsOff + cellCount * CELL_BYTES;
  if (cellsOff < episodesEnd || (cellsOff & 7) !== 0 || cellsEnd > payloadLimit) {
    throw ppleError(5, 'MAP-Elites cells table misaligned or out of bounds');
  }

  if (strOff < cellsEnd || strOff + strLen + 4 !== len) {
    throw ppleError(6, 'String pool offset/length does not match CRC32 trailer boundary');
  }

  const crcRes = verifyCrc32(u8);
  if (!crcRes.ok) {
    throw ppleError(
      8,
      `CRC32 mismatch (expected 0x${crcRes.expected.toString(16)}, got 0x${crcRes.actual.toString(16)})`
    );
  }

  // Validate full UTF-8 string pool up front (mirrors edge.wasm code 9)
  try {
    textDecStrict.decode(u8.subarray(strOff, strOff + strLen));
  } catch {
    throw ppleError(9, 'Invalid UTF-8 byte sequence in string pool');
  }

  const chainTipSha256 = bytesToHex(u8.subarray(32, 64));

  const episodes = new Array(episodeCount);
  let totalCu = 0;
  for (let i = 0; i < episodeCount; i++) {
    const base = episodesOff + i * EPISODE_BYTES;
    const episodeIdBigInt = dv.getBigUint64(base + 0, true);
    const timestampMs = Number(dv.getBigUint64(base + 8, true));
    const epochId = dv.getUint32(base + 16, true);
    const targetStrOff = dv.getUint32(base + 20, true);
    const targetStrLen = dv.getUint16(base + 24, true);
    const rawFlags = dv.getUint16(base + 26, true);
    const cuConsumed = dv.getFloat32(base + 28, true);
    const target = decodePoolString(u8, strOff, strLen, targetStrOff, targetStrLen);
    const commitOrPinSha256 = bytesToHex(u8.subarray(base + 32, base + 64));
    const prevEpisodeSha256 = bytesToHex(u8.subarray(base + 64, base + 96));

    const flags = {
      raw: rawFlags,
      verifiedPass: (rawFlags & 0x1) !== 0,
      nanodaOk: (rawFlags & 0x2) !== 0,
      hygieneOk: (rawFlags & 0x4) !== 0,
      layer: (rawFlags >>> 4) & 0xf,
    };
    const trustTier = classifyTrustTier({ target, rawFlags });
    if (Number.isFinite(cuConsumed)) totalCu += cuConsumed;

    episodes[i] = {
      index: i,
      episodeId: Number(episodeIdBigInt),
      timestampMs,
      epochId,
      target,
      flags,
      rawFlags,
      cuConsumed,
      commitOrPinSha256,
      prevEpisodeSha256,
      trustTier,
    };
  }

  const cells = new Array(cellCount);
  for (let c = 0; c < cellCount; c++) {
    const base = cellsOff + c * CELL_BYTES;
    const cellId = dv.getUint32(base + 0, true);
    const bestEpisodeIdx = dv.getUint32(base + 4, true);
    if (episodeCount === 0 || bestEpisodeIdx >= episodeCount) {
      throw ppleError(7, `Cell ${c} best_episode_idx ${bestEpisodeIdx} out of bounds (${episodeCount})`);
    }
    const fitnessScore = dv.getFloat32(base + 8, true);
    const noveltyScore = dv.getFloat32(base + 12, true);
    const labelStrOff = dv.getUint32(base + 16, true);
    const labelStrLen = dv.getUint16(base + 20, true);
    const layerMask = dv.getUint16(base + 22, true);
    const updatedMs = Number(dv.getBigUint64(base + 24, true));
    const label = decodePoolString(u8, strOff, strLen, labelStrOff, labelStrLen);
    cells[c] = {
      cellId,
      bestEpisodeIdx,
      fitnessScore,
      noveltyScore,
      label,
      layerMask,
      updatedMs,
    };
  }

  return {
    header: {
      magic: 'PPLE',
      version,
      kind,
      episodeCount,
      cellCount,
      episodesOff,
      cellsOff,
      strOff,
      strLen,
      chainTipSha256,
      crc32: crcRes.actual >>> 0,
      crc32Hex: (crcRes.actual >>> 0).toString(16).padStart(8, '0'),
      byteLength: len,
    },
    totalCu,
    episodes,
    cells,
  };
}

/**
 * Parse and strictly validate a lazy PPLE v1 epoch node shard (`engine-nodes-<epoch>.bin`, kind = 1).
 */
export function parsePpleShard(buffer) {
  const u8 = toUint8Array(buffer);
  const len = u8.byteLength;
  if (len < HEADER_BYTES + 4) {
    throw ppleError(1, `Shard buffer too small (${len} B < 68 B)`);
  }
  const dv = new DataView(u8.buffer, u8.byteOffset, len);
  if (dv.getUint32(0, true) !== PPLE_MAGIC) {
    throw ppleError(2, 'Invalid shard magic header (expected "PPLE")');
  }
  const version = dv.getUint16(4, true);
  const kind = dv.getUint16(6, true);
  const reserved = dv.getUint32(28, true);
  if (version !== PPLE_VERSION || kind !== PPLE_KIND_SHARD || reserved !== 0) {
    throw ppleError(3, `Unsupported shard version/kind/reserved (${version}/${kind}/${reserved})`);
  }

  const nodeCount = dv.getUint32(8, true);
  const epochId = dv.getUint32(12, true);
  const nodesOff = dv.getUint32(16, true);
  const strOff = dv.getUint32(20, true);
  const strLen = dv.getUint32(24, true);

  if (nodeCount > MAX_NODES) {
    throw ppleError(4, `node_count ${nodeCount} exceeds cap ${MAX_NODES}`);
  }
  const payloadLimit = len - 4;
  const nodesEnd = nodesOff + nodeCount * NODE_BYTES;
  if (nodesOff < HEADER_BYTES || (nodesOff & 7) !== 0 || nodesEnd > payloadLimit) {
    throw ppleError(4, 'Nodes table misaligned or out of bounds');
  }
  if (strOff < nodesEnd || strOff + strLen + 4 !== len) {
    throw ppleError(6, 'Shard string pool offset/length does not match trailer boundary');
  }

  const crcRes = verifyCrc32(u8);
  if (!crcRes.ok) {
    throw ppleError(
      8,
      `Shard CRC32 mismatch (expected 0x${crcRes.expected.toString(16)}, got 0x${crcRes.actual.toString(16)})`
    );
  }
  try {
    textDecStrict.decode(u8.subarray(strOff, strOff + strLen));
  } catch {
    throw ppleError(9, 'Invalid UTF-8 byte sequence in shard string pool');
  }

  const shardSha256 = bytesToHex(u8.subarray(32, 64));
  const nodes = new Array(nodeCount);
  for (let i = 0; i < nodeCount; i++) {
    const base = nodesOff + i * NODE_BYTES;
    const episodeId = Number(dv.getBigUint64(base + 0, true));
    const nodeId = dv.getUint32(base + 8, true);
    const parentNodeId = dv.getUint32(base + 12, true);
    const summaryStrOff = dv.getUint32(base + 16, true);
    const summaryStrLen = dv.getUint16(base + 20, true);
    const statusFlags = dv.getUint16(base + 22, true);
    const score = dv.getFloat32(base + 24, true);
    const elapsedMs = dv.getUint32(base + 28, true);
    const digestPrefix = bytesToHex(u8.subarray(base + 32, base + 48));
    const summary = decodePoolString(u8, strOff, strLen, summaryStrOff, summaryStrLen);
    nodes[i] = {
      episodeId,
      nodeId,
      parentNodeId,
      isRoot: parentNodeId === 0xffffffff,
      summary,
      statusFlags,
      score,
      elapsedMs,
      digestPrefix,
    };
  }

  return {
    header: {
      magic: 'PPLE',
      version,
      kind,
      nodeCount,
      epochId,
      nodesOff,
      strOff,
      strLen,
      shardSha256,
      crc32: crcRes.actual >>> 0,
      crc32Hex: (crcRes.actual >>> 0).toString(16).padStart(8, '0'),
      byteLength: len,
    },
    nodes,
  };
}

/**
 * Verify SHA-256 hash-chain linkage across parsed PPLE v1 episodes against `chainTipHex`.
 * Matches `buildPpleIndex` and `pple_receipt.py::encode_pple_v1_index`:
 *   chain_0 = 0x00 * 32; ep[i].prevEpisodeSha256 == chain_i; chain_{i+1} = SHA256(chain_i || commit_i).
 */
export async function verifyHashChain(episodes, chainTipHex) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    return { ok: false, available: false, reason: 'webcrypto_unavailable', checked: 0 };
  }
  let chain = new Uint8Array(32);
  const block = new Uint8Array(64);

  for (let i = 0; i < episodes.length; i++) {
    const ep = episodes[i];
    const expectedPrev = bytesToHex(chain);
    const actualPrev = String(ep.prevEpisodeSha256 || '').toLowerCase();
    if (actualPrev !== expectedPrev) {
      return {
        ok: false,
        available: true,
        reason: `broken_prev_link_at_index_${i}`,
        failedIndex: i,
        checked: i,
      };
    }
    const commitBytes = hexToBytes(ep.commitOrPinSha256);
    if (!commitBytes || commitBytes.length !== 32) {
      return {
        ok: false,
        available: true,
        reason: `invalid_commit_sha_at_index_${i}`,
        failedIndex: i,
        checked: i,
      };
    }
    block.set(chain, 0);
    block.set(commitBytes, 32);
    chain = new Uint8Array(await subtle.digest('SHA-256', block));
  }

  const computedTip = bytesToHex(chain);
  const expectedTip = String(chainTipHex || '').toLowerCase();
  const ok = computedTip === expectedTip;
  return {
    ok,
    available: true,
    reason: ok ? 'verified' : 'chain_tip_mismatch',
    computedTip,
    expectedTip,
    checked: episodes.length,
  };
}

/** Inspect response attestation headers (`X-PhysProof-Ed25519-Sig`, `X-PhysProof-CRC32`, `ETag`, `X-Corpus-Source`). */
export function inspectAttestationHeaders(headers) {
  const get = (k) => (headers && typeof headers.get === 'function' ? headers.get(k) || '' : '');
  const ed25519Sig = get('X-PhysProof-Ed25519-Sig');
  const crc32 = get('X-PhysProof-CRC32');
  const etag = get('ETag');
  const source = get('X-Corpus-Source');
  return {
    ed25519Sig,
    hasEd25519Header: Boolean(ed25519Sig),
    crc32,
    etag,
    source,
  };
}

// ---------------------------------------------------------------------------
// DOM Rendering Helpers (zero inline `style=` attributes, zero innerHTML — strict CSP)
// ---------------------------------------------------------------------------

function el(tag, cls = '', text = null, tipKey = '') {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== null && text !== undefined) node.textContent = String(text);
  if (tipKey && node.dataset) node.dataset.tipKey = tipKey;
  return node;
}

function appendTable(card, headers, tipFor = () => '') {
  const tbl = el('table', 'tel-tbl t-t');
  const thead = el('thead');
  const tr = el('tr');
  tr.append(...headers.map((h) => el('th', NUM_COLS.has(h) ? 'r' : h.length > 22 ? 'eng-th-wrap' : '', h, tipFor(h))));
  thead.append(tr);
  const tbody = el('tbody');
  tbl.append(thead, tbody);
  const wrap = el('div', 'eng-tbl-wrap');
  wrap.append(tbl);
  card.append(wrap);
  return tbody;
}

const NUM_COLS = new Set(['EPISODE', 'EPOCH', 'CU', 'NODE', 'PARENT', 'SCORE', 'ELAPSED', 'RANK', 'SOLVED', 'X_EVOLVE', 'BLIND X_HELDOUT',
  'AXIS 1 · PURITY', 'AXIS 2 · 3-MODE AUDIT', 'AXIS 3 · DUAL-KERNEL', 'COMPOSITE', 'REPLAY (NANODA / NOETH)', 'ANCHOR-12 Δ', 'X_EVOLVE Δ',
  'BLIND X_HELDOUT Δ', 'CIC₀ Δ', 'COMPOSITE Δ', 'FRONTIER (8)', 'OVERALL (20)']);
const TIER_ORDER = [TRUST_TIERS.CLASS_A_KERNEL, TRUST_TIERS.CLASS_C_EMPIRICAL, TRUST_TIERS.UNVERIFIED_IN_FLIGHT];

/** On phones the header row is hidden, so each value names its own column. */
function labelCells(root) {
  for (const tbl of root.querySelectorAll('.tel-tbl')) {
    const heads = [...tbl.querySelectorAll('thead th')].map((th) => th.textContent);
    for (const tr of tbl.querySelectorAll('tbody tr')) {
      if (tr.children.length !== heads.length) continue;
      [...tr.children].forEach((td, i) => { if (i && heads[i]) td.dataset.h = heads[i]; });
    }
  }
}

/** One tbody per trust tier, so that proved rows and trials never mix, whatever the sort order. */
function appendTierGroups(tbody, rows, cols, buildRow) {
  const tbl = tbody.parentNode;
  tbody.remove();
  for (const tier of TIER_ORDER) {
    const own = rows.filter((row) => (row.trustTier ?? row.tier).id === tier.id);
    if (!own.length) continue;
    const group = el('tbody', tier.accentClass);
    const head = el('tr', 'eng-tier-row');
    const th = el('th', '', null, TIER_TIPS[tier.id]);
    th.colSpan = cols;
    th.scope = 'rowgroup';
    th.append(el('span', tier.badgeClass, own[0].trustTier ? tier.label : tier.shortLabel), ` ${fmtInt(own.length)}`);
    head.append(th);
    group.append(head, ...own.map(buildRow));
    tbl.append(group);
  }
}

const TIER_TIPS = {
  [TRUST_TIERS.CLASS_A_KERNEL.id]: 'eng.tier.a',
  [TRUST_TIERS.CLASS_C_EMPIRICAL.id]: 'eng.tier.c',
  [TRUST_TIERS.UNVERIFIED_IN_FLIGHT.id]: 'eng.tier.live',
};
const toneOf = (tier) => (tier === TRUST_TIERS.CLASS_A_KERNEL ? 'pure' : tier === TRUST_TIERS.CLASS_C_EMPIRICAL ? 'sorry' : 'live');

/** A digest that copies its full value on click. */
function hashBtn(hex, n, tipKey) {
  const b = makeBtn(n ? fmtShortHex(hex, n) : hex, 'eng-hash', () => {
    navigator.clipboard?.writeText(hex).then(() => { b.classList.add('is-copied'); setTimeout(() => b.classList.remove('is-copied'), 900); }).catch(() => {});
  }, tipKey, hex);
  b.setAttribute('aria-label', `Copy ${hex}`);
  return b;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
function svg(tag, attrs, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Round tick values from 0 up to at least max. */
function axisTicks(max, whole = false) {
  const raw = (max || 1) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) * mag;
  if (whole) step = Math.max(1, Math.ceil(step));
  const ticks = [];
  for (let v = 0; ticks.length < 2 || ticks[ticks.length - 1] < max; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

// Positions are percentages of the plot, so text keeps its size at every width and no inline style is needed.
const pct = (v, max) => `${((v / max) * 100).toFixed(2)}%`;
function xAxis(cls, ticks, label) {
  const top = ticks[ticks.length - 1];
  const ax = svg('svg', { class: cls, height: 34, 'aria-hidden': 'true' });
  ticks.forEach((t, i) => ax.append(svg('text', { x: pct(t, top), y: 12, 'text-anchor': i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle' }, fmtInt(t))));
  ax.append(svg('text', { x: '100%', y: 29, 'text-anchor': 'end', class: 'eng-ax-l' }, label));
  return ax;
}

/** Horizontal bars over a labelled axis. rows: { label, segs: [[value, tone]], read, tip, onClick }. */
function buildBars({ title, tipKey, xLabel, ticks, rows }) {
  const top = ticks[ticks.length - 1];
  const fig = el('figure', 'eng-plot');
  fig.append(el('figcaption', 'lab-t', title, tipKey));
  const grid = el('div', 'eng-bars');
  for (const row of rows) {
    const bar = svg('svg', { class: 'eng-bar', height: 14, role: 'img', 'aria-label': `${row.label}: ${row.read}` });
    for (const t of ticks) bar.append(svg('line', { x1: pct(t, top), x2: pct(t, top), y1: 0, y2: 14 }));
    let at = 0;
    for (const [v, tone] of row.segs) {
      if (v > 0) bar.append(svg('rect', { x: pct(at, top), y: 2, width: pct(v, top), height: 10, class: `eng-f-${tone}` }));
      at += v;
    }
    grid.append(row.onClick ? makeBtn(row.label, 'eng-bar-l', row.onClick, row.tip || '') : el('span', 'eng-bar-l', row.label, row.tip || ''), bar, el('span', 'eng-bar-v', row.read));
  }
  grid.append(el('span'), xAxis('eng-bar-ax', ticks, xLabel), el('span'));
  fig.append(grid);
  return fig;
}

/** Points over two labelled axes. points: { x, y, tone, id, text }. */
function buildScatter({ title, tipKey, xLabel, yLabel, points, selectedId, onSelect }) {
  const xs = axisTicks(Math.max(...points.map((q) => q.x)));
  const ys = axisTicks(Math.max(...points.map((q) => q.y)));
  const [xTop, yTop] = [xs[xs.length - 1], ys[ys.length - 1]];
  const H = 180;
  const yAt = (v) => (8 + (1 - v / yTop) * (H - 16)).toFixed(1);
  const fig = el('figure', 'eng-plot');
  fig.append(el('figcaption', 'lab-t', title, tipKey), el('div', 'eng-ax-y', yLabel));
  const grid = el('div', 'eng-scatter');
  const left = svg('svg', { class: 'eng-y', height: H, 'aria-hidden': 'true' });
  const plot = svg('svg', { class: 'eng-xy', height: H, role: 'group', 'aria-label': `${yLabel} over ${xLabel}, ${points.length} cells` });
  for (const t of ys) {
    left.append(svg('text', { x: '100%', y: Number(yAt(t)) + 4, 'text-anchor': 'end' }, fmtInt(t)));
    plot.append(svg('line', { x1: 0, x2: '100%', y1: yAt(t), y2: yAt(t) }));
  }
  for (const t of xs) plot.append(svg('line', { x1: pct(t, xTop), x2: pct(t, xTop), y1: 8, y2: H - 8 }));
  for (const q of points) {
    const dot = svg('circle', { cx: pct(q.x, xTop), cy: yAt(q.y), r: q.id === selectedId ? 7 : 5, class: `eng-f-${q.tone}${q.id === selectedId ? ' is-selected' : ''}`, tabindex: 0, role: 'button', 'aria-label': q.text, 'aria-pressed': q.id === selectedId });
    dot.append(svg('title', {}, q.text));
    dot.addEventListener('click', () => onSelect(q.id));
    dot.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onSelect(q.id); } });
    plot.append(dot);
  }
  grid.append(left, plot, el('span'), xAxis('eng-xy-ax', xs, xLabel));
  fig.append(grid);
  return fig;
}

function makeBtn(label, cls, onClick, tipKey = '', tipLive = '') {
  const b = el('button', cls, label, tipKey);
  b.type = 'button';
  if (tipLive && b.dataset) b.dataset.tipLive = tipLive;
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

function makeExtLink(label, href, cls = 'btn btn-xs', tipKey = '') {
  const a = el('a', cls, label, tipKey);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}

function fmtTime(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  try {
    return new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + 'Z';
  } catch {
    return String(ms);
  }
}

function fmtShortHex(hex, n = 12) {
  const s = String(hex || '');
  return s.length > n ? `${s.slice(0, n)}…` : s || '—';
}

function formatLayerMask(mask) {
  const layers = [];
  for (let b = 0; b < 8; b++) {
    if ((mask & (1 << b)) !== 0) layers.push(`L${b}`);
  }
  return layers.length ? layers.join('·') : `0x${(mask >>> 0).toString(16)}`;
}

const fmtInt = (n) => n.toLocaleString('en-US');
const fmtMillions = (n) => `${(n / 1e6).toFixed(2)}M`;
const smtAgreement = (metal) => `${fmtInt(metal.smtTotal - metal.smtDisagreements)}/${fmtInt(metal.smtTotal)}`;
/** Marks figures of earlier runs with the day of each run. A file that gives no day gets no mark. */
const recordedOn = (...days) => [...new Set(days)].filter(Boolean).map((day) => ` · recorded ${day}`).join('');

const GATE_PILLS = {
  pass: ['PASS', 'eng-tier-a', 'eng.status.pass'],
  active: ['IN-FLIGHT', 'eng-tier-live', 'eng.status.active'],
  warn: ['PENDING', 'eng-tier-c', 'eng.status.warn'],
  fail: ['FAIL', 'eng-tier-fail', ''],
  not_run: ['NOT RUN', 'pill-muted', ''],
  loading: ['LOADING', 'pill-muted', ''],
  missing: ['NO DATA', 'eng-tier-fail', ''],
};

// What stands in for the figures of a status file: undefined while it is loading, null if it could not be read.
function statusNoteText(figures, path) {
  return figures === undefined ? `Loading ${path}…` : `${path} could not be read, so none of its figures are shown.`;
}

function buildStatusPill(figures) {
  const [text, cls] = GATE_PILLS[figures === undefined ? 'loading' : 'missing'];
  return el('span', `pill ${cls}`, text);
}

function buildStatusNote(figures, path) {
  const text = statusNoteText(figures, path);
  if (figures === undefined) return el('div', 'eng-hint', text);
  const box = el('div', 'eng-firewall-box');
  box.append(el('div', 'eng-err-msg', `${text} Press REFRESH to try again.`));
  return box;
}

// The conditions of classifyTrustTier. A Class C marker wins over the flags.
const TIER_RULES = {
  [TRUST_TIERS.CLASS_A_KERNEL.id]: 'rawFlags & 0x7 = 0x7 · V ∧ N ∧ H',
  [TRUST_TIERS.CLASS_C_EMPIRICAL.id]: 'class_c ∨ wave2 ∨ mvw2 ∨ empirical ∈ target ∨ (V ∧ ¬N ∧ H)',
  [TRUST_TIERS.UNVERIFIED_IN_FLIGHT.id]: 'room=engine ∨ ¬V ∨ ¬H',
};

function buildTrustLegendCard(episodes) {
  const card = el('section', 'eng-tier-grid');
  card.setAttribute('aria-label', 'Trust tiers');
  for (const tier of TIER_ORDER) {
    const box = el('div', `pn eng-stat-box ${tier.accentClass}`, null, TIER_TIPS[tier.id]);
    const own = episodes?.filter((ep) => ep.trustTier.id === tier.id);
    const cu = own?.reduce((sum, ep) => sum + (Number.isFinite(ep.cuConsumed) ? ep.cuConsumed : 0), 0);
    box.append(el('span', tier.badgeClass, tier.label));
    if (own) box.append(el('span', 'eng-tier-n', `${fmtInt(own.length)} / ${fmtInt(episodes.length)} EP · ${cu.toFixed(4)} CU`));
    box.append(el('span', 'eng-stat-s', TIER_RULES[tier.id]));
    card.append(box);
  }
  return card;
}

// The columns of the episode table: the value to sort by, and the rollover of a column without a record of its own.
const EP_COLS = {
  EPISODE: [(ep) => ep.episodeId, ''],
  'TIME (UTC)': [(ep) => ep.timestampMs, 'eng.th.time'],
  TARGET: [(ep) => ep.target.toLowerCase(), ''],
  'FLAGS (V/N/H · L)': [(ep) => ep.rawFlags, ''],
  CU: [(ep) => ep.cuConsumed, 'eng.th.cu'],
  'COMMIT SHA-256': [(ep) => ep.commitOrPinSha256, ''],
  'PREV SHA-256': [(ep) => ep.prevEpisodeSha256, 'eng.th.prev'],
  EPOCH: [(ep) => ep.epochId, ''],
};

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isScore = (value) => /^\d+\/\d+$/.test(value);
const isDay = (value) => /^\d{4}-\d\d-\d\d$/.test(value);
const percent = (ratio) => Number((ratio * 100).toFixed(2));

/** The figures the page shows from /forge-status.json, or null if the file is missing or lacks any of them. */
export function summarizeSimMemory(forgeStatus) {
  if (forgeStatus?.schema !== 'ppl-forge-status-v1') return null;
  const { counts = {}, sim_memory: sim = {} } = forgeStatus;
  const bakeoff = sim.latest_bakeoff ?? {};
  const transfer = sim.cross_isa_transfer ?? {};
  const {
    audit_distiller: audit = {},
    frontier_burndown: frontier = {},
    sim_bridge: bridge = {},
    alpha_blindness_canary: canary = {},
    nanoda_fastpath: fastpath = {},
  } = sim.wave3_upgrades ?? {};

  const numbers = {
    kernelAuthority: sim.kernel_authority,
    mutantsKilled: sim.guard_mutants_killed,
    mutantsTotal: counts.guard_mutants_defined,
    testCases: counts.test_cases,
    rule9ReductionPct: bakeoff.rule9_probe_reduction_pct,
    sleanMedianMs: bakeoff.slean_median_ms,
    cuConsumed: bakeoff.cu_consumed,
    falseGreens: bakeoff.stock_lean_false_greens,
    churnRatio: transfer.repair_churn_ratio,
    churnCap: transfer.repair_churn_cap,
    wasmDelta: transfer.wasm_bytes_delta,
    auditCatches: audit.distilled_count,
    auditCovered: audit.covered_count,
    auditOpenGaps: audit.open_gap_count,
    frontierTotal: frontier.total_frontier_count,
    frontierSorries: frontier.open_sorry_count,
    frontierAxioms: frontier.live_axiom_count,
    frontierProtected: frontier.protected_permanent_count,
    skeletonsToForge: bridge.system_to_forge_skeletons,
    skeletonsToSystem: bridge.forge_to_system_skeletons,
    fastpathDecls: fastpath.decls_checked,
    fastpathAxioms: fastpath.axioms?.length,
  };
  const scores = {
    evolveBaseline: bakeoff.evolve_baseline,
    evolvePruned: bakeoff.evolve_rule9_pruned,
    heldoutBaseline: bakeoff.heldout_baseline,
    heldoutPruned: bakeoff.heldout_rule9_pruned,
    transferMutants: transfer.mutant_retention,
    canaryParity: canary.structural_parity,
  };
  // The parts with results of earlier runs. Each one gives the day of its run, except in a file from before 22 December.
  const parts = { bakeoffDay: bakeoff, wasmDay: transfer, bridgeDay: bridge, canaryDay: canary, fastpathDay: fastpath };
  const hasDays = Object.values(parts).some((part) => part.recorded);
  const days = Object.fromEntries(
    Object.entries(parts).map(([name, { recorded }]) => [name, hasDays ? recorded?.date : ''])
  );
  const texts = {
    forgeSchema: sim.forge_sim_schema,
    systemSchema: sim.system_sim_schema,
    modelFloor: sim.model_floor,
    heliumException: sim.helium_exception,
    heldoutDelta: bakeoff.heldout_delta,
    canarySolved: canary.live_alpha_solved,
  };
  const complete =
    Object.values(numbers).every(Number.isFinite) &&
    Object.values(scores).every(isScore) &&
    Object.values(texts).every(isText) &&
    (!hasDays || Object.values(days).every(isDay)) &&
    typeof fastpath.verify_ready === 'boolean';
  return complete
    ? { trustTier: TRUST_TIERS.CLASS_C_EMPIRICAL, ...numbers, ...scores, ...texts, ...days, fastpathReady: fastpath.verify_ready }
    : null;
}

/** The figures the #engine Anti-Goodhart Arena card shows from /bench-v1.json, or null if missing/incomplete. */
export function summarizeBenchArena(benchDoc) {
  if (benchDoc?.schema !== 'physproof-bench/v1') return null;
  const {
    colab_verification: colab = {},
    claude_quota_gate: quota = {},
    corpus_surface: surface = {},
    planted_anti_goodhart_controls: controls = {},
    leaderboard = [],
    duel_matrix: duels = [],
  } = benchDoc;
  const frontier = surface.frontier ?? {};
  const gmut = surface.guard_mutation ?? {};
  const aud = surface.audit_distiller ?? {};
  const split = surface.forgesim_split ?? {};

  const numbers = {
    kernelAuthority: benchDoc.kernel_authority,
    cuConsumed: colab.cu_consumed,
    cuCap: colab.cu_cap,
    frontierAxioms: frontier.live_axiom_count,
    frontierSorries: frontier.open_sorry_count,
    frontierTotal: frontier.total_frontier_count,
    frontierProtected: frontier.protected_permanent_count,
    mutantsDefined: gmut.mutants_defined,
    guardModules: gmut.modules_covered,
    auditCatches: aud.distilled_catches_total,
    auditCovered: aud.covered_by_interlock,
    auditOpenGaps: aud.open_interlock_gaps,
    evolveCount: split.evolve_count,
    heldoutCount: split.held_out_count,
    trapsTotal: controls.total_traps,
    trapsKilled: controls.traps_killed,
    falseGreens: controls.false_greens,
  };
  const texts = {
    waveId: benchDoc.wave_id,
    runMode: benchDoc.run_mode,
    computePool: colab.compute_pool,
    sessionName: colab.session_name,
    leanVersion: colab.stock_lean_version,
    evolveSha: split.evolve_split_sha256,
    heldoutSha: split.heldout_split_sha256,
  };

  if (
    !Object.values(numbers).every(Number.isFinite) ||
    !Object.values(texts).every(isText) ||
    typeof colab.teardown_confirmed !== 'boolean' ||
    !Array.isArray(leaderboard) ||
    !leaderboard.length ||
    !Array.isArray(duels) ||
    !Array.isArray(controls.traps)
  ) {
    return null;
  }

  function normalizeBenchLeaderboard(rows) {
    if (!Array.isArray(rows) || !rows.length) return null;
    const out = [];
    for (const row of rows) {
      if (
        !row ||
        !isText(row.contestant_id) ||
        !isText(row.display_name) ||
        !Number.isFinite(row.rank) ||
        !Number.isFinite(row.targets_passed) ||
        !Number.isFinite(row.targets_total) ||
        !Number.isFinite(row.evolve_passed) ||
        !Number.isFinite(row.evolve_total) ||
        !Number.isFinite(row.heldout_passed) ||
        !Number.isFinite(row.heldout_total) ||
        !Number.isFinite(row.axis1_kernel_purity_pct) ||
        !Number.isFinite(row.axis2_blind_audit_pct) ||
        !Number.isFinite(row.axis3_dual_kernel_pct) ||
        !Number.isFinite(row.composite_score) ||
        !Number.isFinite(row.dual_kernel_verified) ||
        !Number.isFinite(row.median_nanoda_ms) ||
        !Number.isFinite(row.median_noetheron_ms)
      ) {
        return null;
      }
      out.push({
        rank: row.rank,
        contestantId: row.contestant_id,
        displayName: row.display_name,
        auditorFamily: isText(row.auditor_family) ? row.auditor_family : 'blind_cross_family',
        targetsPassed: row.targets_passed,
        targetsTotal: row.targets_total,
        evolvePassed: row.evolve_passed,
        evolveTotal: row.evolve_total,
        heldoutPassed: row.heldout_passed,
        heldoutTotal: row.heldout_total,
        frontierPassed: Number.isFinite(row.frontier_passed) ? row.frontier_passed : null,
        frontierTotal: Number.isFinite(row.frontier_total) ? row.frontier_total : null,
        axis1Pct: row.axis1_kernel_purity_pct,
        axis2Pct: row.axis2_blind_audit_pct,
        axis3Pct: row.axis3_dual_kernel_pct,
        compositeScore: row.composite_score,
        dualKernelVerified: row.dual_kernel_verified,
        medianNanodaMs: row.median_nanoda_ms,
        medianNoetheronMs: row.median_noetheron_ms,
      });
    }
    return out;
  }

  const cleanBoard = normalizeBenchLeaderboard(leaderboard);
  if (!cleanBoard) return null;

  const waveHistory = [];
  if (Array.isArray(benchDoc.wave_history)) {
    for (const w of benchDoc.wave_history) {
      if (!w || !isText(w.wave_id)) continue;
      const wBoard = normalizeBenchLeaderboard(w.leaderboard);
      if (!wBoard) continue;
      waveHistory.push({
        waveId: w.wave_id,
        targetsTotal: Number.isFinite(w.targets_total) ? w.targets_total : wBoard[0].targetsTotal,
        evolveCount: Number.isFinite(w.evolve_count) ? w.evolve_count : wBoard[0].evolveTotal,
        heldoutCount: Number.isFinite(w.heldout_count) ? w.heldout_count : wBoard[0].heldoutTotal,
        trapsKilled: Number.isFinite(w.traps_killed) ? w.traps_killed : numbers.trapsKilled,
        trapsTotal: Number.isFinite(w.traps_total) ? w.traps_total : numbers.trapsTotal,
        leaderboard: wBoard,
        duels: Array.isArray(w.duel_matrix) ? w.duel_matrix : (w.wave_id === texts.waveId ? duels : []),
      });
    }
  }

  const rawAbl = benchDoc.ablation_summary && typeof benchDoc.ablation_summary === 'object' ? benchDoc.ablation_summary : null;
  const ablationSummary = rawAbl && Number.isFinite(rawAbl.forgesim_heldout_leakage_pct)
    ? {
        forgesimHeldoutLeakagePct: rawAbl.forgesim_heldout_leakage_pct,
        propextLeaksW1: Number.isFinite(rawAbl.cic0_propext_leaks_w1_gemini) ? rawAbl.cic0_propext_leaks_w1_gemini : null,
        propextLeaksW2: Number.isFinite(rawAbl.cic0_propext_leaks_w2_all_arms) ? rawAbl.cic0_propext_leaks_w2_all_arms : null,
        deltasW1ToW2Anchor12: rawAbl.deltas_w1_to_w2_anchor_12 && typeof rawAbl.deltas_w1_to_w2_anchor_12 === 'object' ? rawAbl.deltas_w1_to_w2_anchor_12 : null,
        forgesimLiftOverPrimed: rawAbl.forgesim_lift_over_primed && typeof rawAbl.forgesim_lift_over_primed === 'object' ? rawAbl.forgesim_lift_over_primed : null,
        arms: rawAbl.arms && typeof rawAbl.arms === 'object' ? rawAbl.arms : null,
      }
    : null;

  return {
    trustTier: TRUST_TIERS.CLASS_C_EMPIRICAL,
    ...numbers,
    ...texts,
    teardownConfirmed: colab.teardown_confirmed,
    claudeQuotaEligible: Boolean(quota.eligible),
    claudeQuotaRemainingPct: Number.isFinite(quota.min_remaining_pct) ? quota.min_remaining_pct : null,
    leaderboard: cleanBoard,
    duels,
    traps: controls.traps,
    waveHistory,
    ablationSummary,
  };
}

export async function mountEngineObservatory(rootEl, opts = {}) {
  if (!rootEl) return null;
  ensureEngineCss();

  const state = {
    sourceMode: 'loading', // 'loading' | 'r2' | 'awaiting' | 'local' | 'error'
    errorMsg: '',
    parsed: null,
    chainStatus: null,
    attestation: null,
    tierFilter: 'all',
    epSort: ['EPISODE', 1],
    selectedCellId: null,
    selectedEpochId: null,
    shardsByEpoch: new Map(), // epochId -> { status, data, error }
    lratPresetId: 'valid_witness',
    lratIsa: 'rv64gc', // 'rv64gc' | 'aarch64' | 'x86_64'
    wireCnfBytes: new Uint8Array(STAGE0_VCG_CANONICAL_CNF_BYTES),
    wireLratBytes: new Uint8Array(STAGE0_VCG_CANONICAL_LRAT_BYTES),
    wireMutated: false,
    lastFlipNote: '',
    redTeamSolved: new Set(), // 'rt1_dummy' | 'rt2_rup' | 'rt3_bitflip'
    activeRayId: 'stage0_tri_isa',
    rayRuns: new Map(),
    verticalRayMod: null,
    lratWasm: null,
    lratWasmStatus: 'loading', // 'loading' | 'ready' | 'unavailable'
    lratWasmBytes: 0,
    // Read by loadStatusFiles. undefined: still loading, null: could not be read.
    archive: undefined, // /?log=archive
    inFlightRuns: undefined, // the runs in /?log=builds
    metal: undefined, // the figures of /metal-status.json
    sim: undefined, // the figures of /forge-status.json
    bench: undefined, // the figures of /bench-v1.json
    benchWaveMode: 'latest', // 'latest' | 'wave1' | 'deltas'
    benchFilter: 'all', // 'all' | 'evolve' | 'held_out' | 'frontier' | 'traps'
    liveWsStatus: 'connecting', // 'connecting' | 'live' | 'standby'
    livePulses: [], // newest-first { ts, module, text, kind }
  };

  let engineWs = null;
  let wsClosedByDestroy = false;
  let paused = false;
  let wsRetryTimer = null;
  let phase2SimCtrl = null;
  const phase2SimHost = el('div', 'eng-phase2-host');
  let neuralGateCtrl = null;
  const neuralGateHost = el('div', 'eng-neural-gate-host');

  async function initLazySubmodules() {
    if (typeof document === 'undefined') return;
    import(assetUrl('./vertical_ray.js'))
      .then((mod) => {
        state.verticalRayMod = mod;
        render();
      })
      .catch(() => {});
    import(assetUrl('./neural_gate_ui.js'))
      .then((mod) => {
        if (wsClosedByDestroy || !mod?.mountNeuralGateWorkbench) return;
        neuralGateCtrl = mod.mountNeuralGateWorkbench(neuralGateHost, {
          getLratWasm: () => state.lratWasm?.exports || null,
          getMetalStatus: () => state.metal,
          onVerifyProof: opts.onVerifyProof,
        });
      })
      .catch(() => {});
    import(assetUrl('./phase2_sim.js'))
      .then((mod) => {
        if (wsClosedByDestroy || !mod?.mountPhase2DisturbanceSim) return;
        phase2SimCtrl = mod.mountPhase2DisturbanceSim(phase2SimHost, {
          onVerifyProof: opts.onVerifyProof,
          onOpenSource: opts.onOpenSource,
        });
        phase2SimCtrl?.setPaused?.(paused);
      })
      .catch(() => {});
  }

  function applyPresetToWire(presetId) {
    const preset = STAGE0_LRAT_PRESETS.find((p) => p.id === presetId) || STAGE0_LRAT_PRESETS[0];
    state.lratPresetId = preset.id;
    state.wireCnfBytes = encodePackedCnfWire(preset.containerCnf);
    state.wireLratBytes = encodeBinaryLratWire(preset.steps);
    state.wireMutated = false;
    state.lastFlipNote = '';
  }

  async function loadStage0LratWasm() {
    if (typeof WebAssembly === 'undefined' || typeof fetch === 'undefined') {
      state.lratWasmStatus = 'unavailable';
      return;
    }
    try {
      const res = await fetch(assetUrl('/stage0_lrat.wasm'), { credentials: 'same-origin' });
      if (!res.ok) {
        state.lratWasmStatus = 'unavailable';
        render();
        return;
      }
      const buf = await res.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(buf, {});
      state.lratWasm = instance;
      state.lratWasmBytes = buf.byteLength;
      state.lratWasmStatus = 'ready';
      neuralGateCtrl?.refresh?.();
    } catch {
      state.lratWasmStatus = 'unavailable';
    }
    render();
  }

  function pushLivePulse(ev) {
    if (!ev || !ev.text) return;
    const txt = String(ev.text).trim();
    if (!txt) return;
    const ts = Number(ev.ts || ev.timestamp_ms || Date.now());
    const key = `${ts}:${txt.slice(0, 64)}`;
    if (state.livePulses.some((p) => p.key === key)) return;
    state.livePulses.unshift({
      key,
      ts,
      module: String(ev.module || ev.active_module || 'room=engine'),
      kind: String(ev.kind || 'status'),
      text: txt,
    });
    if (state.livePulses.length > 24) state.livePulses.length = 24;
  }

  function connectEngineLiveWs() {
    if (typeof WebSocket === 'undefined' || typeof location === 'undefined' || wsClosedByDestroy) {
      state.liveWsStatus = 'standby';
      return;
    }
    if (engineWs && (engineWs.readyState === WebSocket.OPEN || engineWs.readyState === WebSocket.CONNECTING)) {
      return;
    }
    try {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${location.host}/?ch=live&room=engine`);
      engineWs = ws;
      ws.addEventListener('open', () => {
        if (wsClosedByDestroy) { try { ws.close(); } catch {} return; }
        state.liveWsStatus = 'live';
        render();
      });
      ws.addEventListener('message', (msg) => {
        try {
          const data = JSON.parse(String(msg.data || '{}'));
          let changed = false;
          if (Array.isArray(data.events)) {
            for (const ev of data.events) { pushLivePulse(ev); changed = true; }
          } else if (data.event && typeof data.event === 'object') {
            pushLivePulse(data.event);
            changed = true;
          } else if (typeof data.text === 'string') {
            pushLivePulse(data);
            changed = true;
          }
          if (changed) render();
        } catch {}
      });
      ws.addEventListener('close', () => {
        if (engineWs === ws) engineWs = null;
        if (wsClosedByDestroy) return;
        state.liveWsStatus = 'standby';
        render();
        wsRetryTimer = setTimeout(() => {
          if (!wsClosedByDestroy) connectEngineLiveWs();
        }, 12_000);
      });
      ws.addEventListener('error', () => {
        state.liveWsStatus = 'standby';
      });
    } catch {
      state.liveWsStatus = 'standby';
    }
  }

  function buildLiveGateStepperCard() {
    const { metal } = state;
    const hasActiveRun = (state.inFlightRuns ?? []).some((r) => String(r.status || '').toLowerCase() === 'running');
    const r2Attested = state.sourceMode === 'r2' && Boolean(state.chainStatus?.ok);
    const gate = (id) => ({
      status: metal?.gates[id] ?? (metal === undefined ? 'loading' : 'missing'),
      reason: metal?.gateReasons[id],
    });
    const fromFile = (text) => (metal ? text() : statusNoteText(metal, '/metal-status.json'));
    const stepDefs = [
      {
        num: '01 · BUILD',
        tip: 'eng.gate.01',
        ...(hasActiveRun ? { status: 'active' } : gate('build')),
        desc: fromFile(() => {
          const { rv64gc, aarch64 } = metal.isas;
          return `${metal.crates} zero-dep crates · RV64GC ${rv64gc.stratum} (${rv64gc.rom}) · AArch64 ${aarch64.stratum} (${aarch64.rom})`;
        }),
      },
      {
        num: '02 · VCG / FUZZ',
        tip: 'eng.gate.02',
        ...gate('vcg_fuzz'),
        desc: fromFile(() => `${smtAgreement(metal)} QF_ABV vs Z3 5.5.0 · ${fmtInt(metal.walks)} Trace2FSM walks (${fmtInt(metal.walkMismatches)} mismatches)${recordedOn(metal.smtDay, metal.walkDay)}`),
      },
      {
        num: '03 · LRAT GATE',
        tip: 'eng.gate.03',
        ...gate('lrat'),
        desc: fromFile(() => `VMP1 19 B CNF / 11 B LRAT + stage0_lrat.wasm + ${fmtInt(metal.lratProofs)} LRAT proofs (${fmtMillions(metal.lratSteps)} steps)${recordedOn(metal.smtDay)}`),
      },
      {
        num: '04 · LEAN / NANODA',
        tip: 'eng.gate.04',
        ...gate('lean_nanoda'),
        desc: fromFile(() => 'Pure CIC₀ Proof #103 (PhysProofSoC.Lrat0 · wire-codec fixtures)'),
      },
      {
        num: '05 · ED25519 ATTEST',
        tip: 'eng.gate.05',
        status: r2Attested ? 'pass' : (state.sourceMode === 'loading' ? 'active' : 'warn'),
        desc: r2Attested
          ? `R2 /engine.bin verified (${state.parsed.header.episodeCount} EP · CRC32 0x${state.parsed.header.crc32Hex})`
          : 'Awaiting air-gapped Ed25519 /engine.bin attestation',
      },
    ];

    const card = el('section', 'eng-card');
    const hdr = el('div', 'eng-card-hdr');
    const liveBadgeCls = state.liveWsStatus === 'live' ? 'pill eng-tier-live' : 'pill pill-muted';
    const liveBadgeTxt = state.liveWsStatus === 'live'
      ? `LIVE WS room=engine · ${state.livePulses.length} PULSES`
      : 'room=engine STREAM · STANDBY';
    hdr.append(
      el('h3', 'eng-card-title', 'GATES 01–05 · ci-metal + engine-attest', 'eng.stepper.hdr'),
      el('span', liveBadgeCls, liveBadgeTxt, 'eng.stepper.ws')
    );
    card.append(hdr);

    const tbody = appendTable(card, ['GATE', 'STATE', 'MEASURED'], (h) => ({ GATE: 'eng.stepper.hdr', STATE: 'eng.th.state', MEASURED: 'eng.th.measured' })[h]);
    for (const s of stepDefs) {
      const row = el('tr', '', null, s.tip);
      const [pillTxt, pillCls, pillTip] = GATE_PILLS[s.status] ?? [s.status.toUpperCase(), 'eng-tier-fail', ''];
      const tdState = el('td', 'eng-nowrap');
      tdState.append(el('span', `pill ${pillCls}`, pillTxt, pillTip));
      row.append(el('td', 'eng-mono eng-key', s.num), tdState, el('td', 'eng-wrap-td', s.reason ? `${s.desc} · ci-metal: ${s.reason}` : s.desc));
      tbody.append(row);
    }

    if (state.livePulses.length || state.inFlightRuns?.length) {
      const pulseHdr = el('div', 'eng-sub-hdr', 'UNVERIFIED IN-FLIGHT · room=engine', 'eng.pulse.hdr');
      const feed = el('div', 'eng-pulse-feed eng-b-l');
      for (const r of (state.inFlightRuns ?? []).slice(0, 4)) {
        const row = el('div', 'eng-pulse-row');
        row.append(
          el('span', 'pill eng-tier-live', String(r.status || 'IN-FLIGHT').toUpperCase(), 'eng.status.active'),
          el('span', 'eng-pulse-ts', fmtTime(r.updated_at || r.updated_ms || 0)),
          el('span', 'eng-pulse-txt', `${r.run_id || r.id || 'run'} · ${r.machine_type || r.cpu_model || r.runtime_tier || 'compute'}`)
        );
        feed.append(row);
      }
      for (const p of state.livePulses.slice(0, 8)) {
        const row = el('div', 'eng-pulse-row');
        row.append(
          el('span', 'pill eng-tier-live', p.kind.toUpperCase(), 'eng.pulse.pill'),
          el('span', 'eng-pulse-ts', fmtTime(p.ts)),
          el('span', 'eng-pulse-txt', p.text)
        );
        feed.append(row);
      }
      card.append(pulseHdr, feed);
    }
    return card;
  }

  function addKv(grid, k, v, cls = '', tipKey = '') {
    const c = el('div', `eng-kv-cell ${cls}`.trim(), null, tipKey);
    const val = el('span', 'eng-kv-v');
    val.append(v);
    c.append(el('span', 'eng-kv-k', k), val);
    grid.append(c);
  }

  function buildVerifiedMetalProgressCard() {
    const { metal } = state;
    const card = el('section', 'eng-card');
    const hdr = el('div', 'eng-card-hdr');
    hdr.append(
      el('h3', 'eng-card-title', 'physproof-system/metal · STAGE-0 · metal-smt · RV64GC TV', 'eng.metal.hdr'),
      metal
        ? el('span', 'pill eng-tier-a', `${metal.crates} ZERO-DEP CRATES · RV64GC E1 + E0 PROTOTYPES · ${metal.live ? 'R2 LIVE' : 'RELEASED COPY'}`, 'eng.metal.pill')
        : buildStatusPill(metal)
    );
    card.append(hdr);

    card.append(
      el(
        'div',
        'eng-card-sub',
        `physproof-system/metal${metal ? `@${metal.commit}` : ''} · 4-way TCB topology · Lrat0 (#103) · Stage0LratValidation (#109)`
      )
    );
    if (metal) appendMetalFigures(card, metal);
    else card.append(buildStatusNote(metal, '/metal-status.json'));

    const footerBtns = el('div', 'eng-btn-row');
    footerBtns.append(
      makeBtn('VERIFY #103 LRAT0', 'btn btn-xs btn-verify', () => opts.onVerifyProof?.('soc_lrat0_stage0_cic0')),
      makeBtn('VERIFY #109 RV64 TV', 'btn btn-xs btn-verify', () => opts.onVerifyProof?.('stage0_lrat_rv64_cic0')),
      makeBtn('CNL-BC75 CONSOLIDATION', 'btn btn-xs', () => opts.onOpenSource?.('docs/council/CNL-20261220-BC75_verified_metal_consolidation.md', { repo: 'system', title: 'CNL-20261220-BC75 Consolidation Council' }), 'eng.btn.receipt'),
      makeBtn('DR-1C48 SYNTHESIS', 'btn btn-xs', () => opts.onOpenSource?.('docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md', { repo: 'system', title: 'DR-20261220-1C48 Verified Metal Synthesis' }), 'eng.btn.receipt'),
      makeBtn('Stage0LratValidation.lean', 'btn btn-xs', () => opts.onOpenSource?.('os/PhysProofOS/Stage0LratValidation.lean', { repo: 'system', title: 'PhysProofOS.Stage0LratValidation' }), 'eng.btn.source'),
      ...(metal ? buildMetalReceiptButtons(metal) : []),
      makeBtn('OPEN #SOC BARE-METAL LAB →', 'btn btn-xs btn-verify', () => { location.hash = '#soc'; }, 'eng.link.metal'),
      makeExtLink('PHYSPROOF-SYSTEM/METAL ↗', 'https://github.com/mischa-thisness/physproof-system/tree/main/metal', 'btn btn-xs', 'eng.link.metal_gh')
    );
    card.append(footerBtns);
    return card;
  }

  function appendMetalFigures(card, metal) {
    const { rv64gc, aarch64, x86_64: x86 } = metal.isas;
    const kv = el('div', 'eng-kv-grid');
    addKv(
      kv,
      'STAGE-0 MATURITY STRATA (CNL-20261220-BC75)',
      `RV64GC ${rv64gc.stratum} locked PMP on QEMU virt (${rv64gc.pcbmBytes} B); AArch64 ${aarch64.stratum} MMU-off UART stub (${aarch64.pcbmBytes} B) & x86-64 ${x86.stratum} Ring-0 interpreter (${x86.pcbmBytes} B) — experimental non-TCB`,
      'eng-b-a',
      'eng.kv.tri_isa'
    );
    addKv(
      kv,
      'VMP1 WIRE-CODEC & PROOF GATE',
      `VMP1 binary RUP LRAT checker + expected-CNF binding (ExpectedCnfMismatch); imperative VCG constant-CNF & Lean-translation fixes gated on PR-0b`,
      'eng-b-a',
      'eng.kv.vmp1'
    );
    addKv(
      kv,
      'METAL-SMT & INTERLEAVED BBC (U3 SCALE)',
      `${smtAgreement(metal)} QF_ABV vs Z3 5.5.0 (${fmtInt(metal.smtDisagreements)} dis, ${fmtInt(metal.lratProofs)} LRAT · ${fmtMillions(metal.lratSteps)} steps) · ${fmtInt(metal.walks)} BBC L* walks (${fmtInt(metal.walkMismatches)}/${fmtInt(metal.walkSteps)} mismatches)${recordedOn(metal.smtDay, metal.walkDay)}`,
      'eng-b-c',
      'eng.kv.smt_bbc'
    );
    addKv(
      kv,
      'PURE-CIC₀ KERNEL SPINE (#103 & #109)',
      'PhysProofSoC.Lrat0 (#103) + Stage0LratValidation (#109, rustc 1.100.1 RV64GC translation validation) + CartPole4DCert (#104) & 4 measurement certificates (#105–#108) live on R2',
      'eng-b-a',
      'eng.kv.cic0_spine'
    );
    card.append(kv);

    const tbody = appendTable(card, ['SUBSYSTEM / CRATE', 'TARGET & FOOTPRINT', 'VERIFIED PROGRESS & DELIVERABLES', 'SOURCE / VERIFY']);

    const rows = [
      {
        name: 'PhysProofSoC.Lrat0 (#103)',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        target: `Lean v4.37.0 · Pure CIC₀ · ${metal.metric['lrat0-lean']}`,
        detail:
          'Zero-axiom universal soundness of verifyLrat0 & verifyStage0VcgLrat0 (0 propext, 0 Choice, 0 Quot, 0 opaque), concrete 7-clause Stage-0 witness, and 4/4 constructively killed mutants L1..L4.',
        actions: [
          makeBtn('VERIFY WASM', 'btn btn-xs btn-verify', () => opts.onVerifyProof?.('soc_lrat0_stage0_cic0'), '', 'PhysProofSoC.Lrat0 · 289 decls · 0 axioms'),
          makeBtn('Lrat0.lean', 'btn btn-xs', () => opts.onOpenSource?.('silicon/PhysProofSoC/Lrat0.lean', { repo: 'system', title: 'PhysProofSoC.Lrat0' }), 'eng.btn.source'),
        ],
      },
      {
        name: 'stage0-lrat-check (vmp.rs)',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        target: `#![no_std] · #![forbid(unsafe_code)] · ${metal.metric['stage0-lrat-check']}`,
        detail:
          'Zero-heap O(|P|) linear-time RUP + Add/Delete LRAT proof verifier & VMP1 clause-binding gate (verify_vmp_container_against_vcg_cnf) deterministically rejecting forged dummy CNFs.',
        actions: [
          makeBtn('vmp.rs', 'btn btn-xs', () => opts.onOpenSource?.('metal/tcb/stage0-lrat-check/src/vmp.rs', { repo: 'system', title: 'metal/tcb/stage0-lrat-check/src/vmp.rs' }), 'eng.btn.source'),
        ],
      },
      {
        name: 'vm-isa-rv64 + vm-stage0 (E1 TCB)',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        target: `riscv64gc-unknown-none-elf · ${metal.metric['rv64-stage0']}`,
        detail:
          'Real 32-bit RV64IM decoder/encoder, 8-entry locked NAPOT PMP (L=1 W^X), PR-0b VCG fixes (CFG joins, signed Lb, full-width BLTU loops, strict cap_flags, UNIMP trap-fill), and live QEMU virt CI boot.',
        actions: [
          makeBtn('stage0_vcg.rs', 'btn btn-xs', () => opts.onOpenSource?.('metal/tcb/vm-isa-rv64/src/stage0_vcg.rs', { repo: 'system', title: 'metal/tcb/vm-isa-rv64/src/stage0_vcg.rs' }), 'eng.btn.source'),
          makeBtn('vm-stage0', 'btn btn-xs', () => opts.onOpenSource?.('metal/tcb/vm-stage0/src/main.rs', { repo: 'system', title: 'metal/tcb/vm-stage0/src/main.rs' }), 'eng.btn.source'),
        ],
      },
      {
        name: 'vm-isa-aarch64 + vm-stage0-aarch64 (E0)',
        tier: TRUST_TIERS.CLASS_C_EMPIRICAL,
        target: `#![no_std] A64 · ${metal.metric['aarch64-stage0']} Non-TCB`,
        detail:
          'E0 prototype_unisolated: A64 decoder/encoder + MMU-off EL2 -> EL0 flat UART stub on QEMU virt (no hardware Stage-2/DART/SMMUv3 yet; quarantined in metal/experimental/ per CNL-20261220-BC75).',
        actions: [
          makeBtn('stage0_vcg.rs', 'btn btn-xs', () => opts.onOpenSource?.('metal/experimental/vm-isa-aarch64/src/stage0_vcg.rs', { repo: 'system', title: 'metal/experimental/vm-isa-aarch64/src/stage0_vcg.rs' }), 'eng.btn.source'),
          makeBtn('CNL-BC75', 'btn btn-xs', () => opts.onOpenSource?.('docs/council/CNL-20261220-BC75_verified_metal_consolidation.md', { repo: 'system', title: 'CNL-20261220-BC75 Consolidation Council' }), 'eng.btn.receipt'),
        ],
      },
      {
        name: 'vm-isa-x86_64 + vm-stage0-x86_64 (E0)',
        tier: TRUST_TIERS.CLASS_C_EMPIRICAL,
        target: `#![no_std] x86_64 · ${metal.metric['x86_64-stage0']} Non-TCB`,
        detail:
          'E0 prototype_unisolated: Intel SDM subset decoder + PVH Ring-0 Rust X86_64Core software interpreter over .bss GUEST_RAM on QEMU q35 (no hardware VMX/EPT/VT-d; quarantined in metal/experimental/).',
        actions: [
          makeBtn('stage0_vcg.rs', 'btn btn-xs', () => opts.onOpenSource?.('metal/experimental/vm-isa-x86_64/src/stage0_vcg.rs', { repo: 'system', title: 'metal/experimental/vm-isa-x86_64/src/stage0_vcg.rs' }), 'eng.btn.source'),
          makeBtn('DR-1C48', 'btn btn-xs', () => opts.onOpenSource?.('docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md', { repo: 'system', title: 'DR-20261220-1C48 Dual-Substrate Synthesis' }), 'eng.btn.receipt'),
        ],
      },
      {
        name: 'metal-smt (Untrusted Synth)',
        tier: TRUST_TIERS.CLASS_C_EMPIRICAL,
        target: `Zero-dep Rust · Non-TCB · ${metal.metric['metal-smt']}`,
        detail:
          'Untrusted synthesizer outside TCB in metal/synth/: QF_ABV differential tests vs Z3 5.5.0, with LRAT propositional proofs of the UNSAT answers (AIG/array lowering uncertified).',
        actions: [
          makeBtn('metal-smt', 'btn btn-xs', () => opts.onOpenSource?.('metal/synth/metal-smt/src/lib.rs', { repo: 'system', title: 'metal/synth/metal-smt/src/lib.rs' }), 'eng.btn.source'),
          makeBtn('TRUST.md', 'btn btn-xs', () => opts.onOpenSource?.('TRUST.md', { repo: 'system', title: 'physproof-system TRUST.md' }), 'eng.btn.receipt'),
        ],
      },
      {
        name: 'vm-trace-learn (Untrusted Synth · Active L*)',
        tier: TRUST_TIERS.CLASS_C_EMPIRICAL,
        target: `HCD1 · Non-TCB · ${metal.metric.trace2fsm}`,
        detail:
          'Untrusted synthesizer outside TCB in metal/synth/: Active L* + Interleaved BBC over 5 QEMU qtest devices (software Stage0GuardMode latches; offline m1n1 trace parser).',
        actions: [
          makeBtn('bbc.rs', 'btn btn-xs', () => opts.onOpenSource?.('metal/synth/vm-trace-learn/src/bbc.rs', { repo: 'system', title: 'metal/synth/vm-trace-learn/src/bbc.rs' }), 'eng.btn.source'),
        ],
      },
      {
        name: 'vm-integration + #soc Metal Wasm Cores',
        tier: TRUST_TIERS.CLASS_C_EMPIRICAL,
        target: `Integration tests · ${metal.metric['wasm-cores']}`,
        detail:
          'Cross-crate integration pipeline (RV64GC E1 QEMU PMP boot + E0 prototypes) and lazy in-browser metal-smt.wasm + metal-trace.wasm workbench integrated directly in the #soc SILICON tab.',
        actions: [
          makeBtn('pipeline.rs', 'btn btn-xs', () => opts.onOpenSource?.('metal/integration/vm-integration/tests/full_stack_pipeline.rs', { repo: 'system', title: 'metal/integration/vm-integration/tests/full_stack_pipeline.rs' }), 'eng.btn.source'),
          makeBtn('#SOC LAB →', 'btn btn-xs btn-verify', () => { location.hash = '#soc'; }, 'eng.link.metal'),
        ],
      },
    ];

    appendTierGroups(tbody, rows, 4, (r) => {
      const tr = el('tr');
      const tdActs = el('td');
      const actWrap = el('div', 'eng-cell-acts');
      actWrap.append(...r.actions);
      tdActs.append(actWrap);
      tr.append(el('td', 'eng-key', r.name), el('td', 'eng-wrap-td', r.target), el('td', 'eng-wrap-td', r.detail), tdActs);
      return tr;
    });
  }

  function buildMetalReceiptButtons(metal) {
    const spec = () => ({
      tier: 'class_a',
      badge: `PHYSPROOF METAL · ${metal.crates} CRATES · RV64 ${metal.isas.rv64gc.stratum}`,
      title: `PhysProof Bare-Metal Stage-0 + Pure-CIC_0 Lrat0 (${metal.commit})`,
      subtitle: `RV64GC E1 Locked PMP (${metal.isas.rv64gc.pcbmBytes} B .pcbm) · AArch64/x86-64 E0 Prototypes`,
      rows: [
        ['STAGE-0 STRATA', `RV64GC E1 ${metal.isas.rv64gc.pcbmBytes} B .pcbm · AArch64/x86-64 E0`],
        ['METAL-SMT (NON-TCB)', `${smtAgreement(metal)} QF_ABV vs Z3 (${fmtInt(metal.lratProofs)} LRAT)${recordedOn(metal.smtDay)}`],
        ['TRACE2FSM L*', `${fmtInt(metal.walks)} walks / ${fmtInt(metal.walkSteps)} steps (${fmtInt(metal.walkMismatches)} mismatches)${recordedOn(metal.walkDay)}`],
        ['PURE-CIC_0 #103', 'PhysProofSoC.Lrat0 · wire-codec fixtures'],
      ],
      footer: `mischa-thisness/physproof-system/metal@${metal.commit} · CNL-20261220-BC75`,
      url: 'https://physproof.thisness.us/#soc',
      filename: `physproof-metal-receipt-${metal.commit}`,
    });
    const svgBtn = makeBtn('COPY RECEIPT SVG', 'btn btn-xs', () => {
      loadReceiptCardMod().then((m) => m.copyReceiptSvg(spec(), svgBtn)).catch(() => {});
    }, 'receipt.copy_svg');
    const mdBtn = makeBtn('COPY MD', 'btn btn-xs', () => {
      loadReceiptCardMod().then((m) => m.copyReceiptMarkdown(spec(), mdBtn)).catch(() => {});
    }, 'receipt.copy_md');
    return [svgBtn, mdBtn];
  }

  function buildProvedFunctionWorkbenchCard() {
    const preset = STAGE0_LRAT_PRESETS.find((p) => p.id === state.lratPresetId) || STAGE0_LRAT_PRESETS[0];
    const isA64 = state.lratIsa === 'aarch64';
    const isX86 = state.lratIsa === 'x86_64';
    const activeObligations = isX86
      ? X86_64_STAGE0_VCG_OBLIGATIONS
      : isA64
      ? AARCH64_STAGE0_VCG_OBLIGATIONS
      : STAGE0_VCG_OBLIGATIONS;
    const isaLabel = isX86 ? 'x86-64 VMX' : isA64 ? 'AArch64 EL2' : 'RV64IM M-Mode';
    const isaVcgFn = isX86
      ? 'emit_x86_64_stage0_vcg_packed_cnf'
      : isA64
      ? 'emit_aarch64_stage0_vcg_packed_cnf'
      : 'emit_rv64_stage0_vcg_packed_cnf';
    const expectedWire = new Uint8Array(STAGE0_VCG_CANONICAL_CNF_BYTES);

    // Evaluate wire bytes through BOTH Lean Pure-CIC_0 spec mirror AND compiled Rust /stage0_lrat.wasm
    let evalRes;
    let decodedCnf = preset.containerCnf;
    let decodedSteps = preset.steps;
    if (state.wireMutated) {
      const cDec = decodePackedCnfWire(state.wireCnfBytes, 6);
      const lDec = decodeBinaryLratWire(state.wireLratBytes, 6);
      const exactWireMatch =
        state.wireCnfBytes.length === expectedWire.length &&
        state.wireCnfBytes.every((b, i) => b === expectedWire[i]);
      if (!cDec.ok) {
        decodedCnf = cDec.clauses;
        decodedSteps = lDec.steps || [];
        evalRes = {
          ok: false,
          cnfMatch: false,
          lratOk: false,
          reason: cDec.reason,
          lrat: { ok: false, reason: cDec.reason, derivedEmpty: false, activeClauseCount: 0, trace: [{ ok: false, step: 'Decode Packed CNF Wire', code: cDec.reason, detail: `Wire parser rejected mutated CNF byte stream (${cDec.reason}).` }] },
        };
      } else if (!lDec.ok) {
        decodedCnf = cDec.clauses;
        decodedSteps = lDec.steps;
        evalRes = {
          ok: false,
          cnfMatch: exactWireMatch && cnfEq0(STAGE0_VCG_CNF, cDec.clauses),
          lratOk: false,
          reason: lDec.reason,
          lrat: { ok: false, reason: lDec.reason, derivedEmpty: false, activeClauseCount: cDec.clauses.length, trace: [{ ok: false, step: 'Decode Binary LRAT Stream', code: lDec.reason, detail: `Wire parser rejected mutated LRAT stream (${lDec.reason}).` }] },
        };
      } else {
        decodedCnf = cDec.clauses;
        decodedSteps = lDec.steps;
        evalRes = verifyStage0VcgLrat0(STAGE0_VCG_CNF, decodedCnf, decodedSteps);
        if (!exactWireMatch && evalRes.cnfMatch) {
          evalRes = { ...evalRes, ok: false, cnfMatch: false, reason: 'ExpectedCnfMismatch' };
        }
      }
    } else {
      evalRes = verifyStage0VcgLrat0(STAGE0_VCG_CNF, preset.containerCnf, preset.steps);
    }

    const wasmRes = state.lratWasm
      ? verifyWithStage0LratWasm(state.lratWasm, expectedWire, state.wireCnfBytes, state.wireLratBytes, 6)
      : null;
    // The gate admits a proof only if the Lean definition and the stricter rules of the compiled gate both do.
    const gateOnlyReject = evalRes.ok ? findStage0GateOnlyReject(decodedCnf.length, decodedSteps) : null;
    const admitted = evalRes.ok && !gateOnlyReject;
    const rejectReason = gateOnlyReject ? gateOnlyReject.reason : evalRes.reason;
    const parityAgree = wasmRes ? (wasmRes.ok === admitted) : null;

    // Auto-record Red-Team Stage-0 challenge completions when visitor triggers each attack!
    if (!evalRes.ok && evalRes.lratOk && !evalRes.cnfMatch) {
      state.redTeamSolved.add('rt1_dummy');
    }
    if (evalRes.cnfMatch && evalRes.lrat.reason === 'InvalidHintClause' && decodedSteps.some((s) => s.kind === 'delete') && !state.wireMutated) {
      state.redTeamSolved.add('rt2_rup');
    }
    if (state.wireMutated && !admitted && (parityAgree === null || parityAgree === true)) {
      state.redTeamSolved.add('rt3_bitflip');
    }

    const card = el('section', 'eng-card');
    const hdr = el('div', 'eng-card-hdr');
    hdr.append(
      el('h3', 'eng-card-title', 'PhysProofSoC.Lrat0 · #103 · CIC₀ · 3 ISA + stage0_lrat.wasm', 'eng.wb.hdr'),
      el('span', 'pill eng-tier-a', '0 AXIOMS · 0 QUOT · 0 OPAQUE', 'badge.pure_cic0')
    );
    card.append(hdr);

    // 1. Formal Signatures & Soundness Theorems
    const sigGrid = el('div', 'eng-fn-sigs');

    const sig1 = el('div', 'eng-fn-sig-box eng-b-a', null, 'eng.wb.sig1');
    const sig1Hdr = el('div', 'eng-fn-sig-hdr');
    sig1Hdr.append(
      el('span', 'eng-fn-sig-name', 'verifyLrat0 & verifyLrat0_sound_unsat'),
      el('span', 'pill eng-tier-a', 'Lrat0.lean:623–635')
    );
    sig1.append(
      sig1Hdr,
      el(
        'pre',
        'eng-fn-code',
        'def verifyLrat0 (orig : List (List Lit0)) (steps : List StepKind0) : Bool\n' +
          'theorem verifyLrat0_sound_unsat :\n' +
          '  verifyLrat0 orig steps = true → ∀ v : Nat → Bool, evalCnf v orig = true → False'
      )
    );

    const sig2 = el('div', 'eng-fn-sig-box eng-b-a', null, 'eng.wb.sig2');
    const sig2Hdr = el('div', 'eng-fn-sig-hdr');
    sig2Hdr.append(
      el('span', 'eng-fn-sig-name', 'verifyStage0VcgLrat0 & triIsaStage0VcgCnf_eq'),
      el('span', 'pill eng-tier-a', 'Lrat0.lean:641–875')
    );
    sig2.append(
      sig2Hdr,
      el(
        'pre',
        'eng-fn-code',
        'def verifyStage0VcgLrat0 (exp c : List (List Lit0)) (steps : List StepKind0) : Bool :=\n' +
          '  cnfEq exp c && verifyLrat0 c steps\n' +
          'theorem triIsaStage0VcgCnf_eq : aarch64Cnf = rv64Cnf ∧ x86_64Cnf = rv64Cnf := ⟨rfl, rfl⟩'
      )
    );
    sigGrid.append(sig1, sig2);
    card.append(sigGrid);

    // 2. 3-ISA Switcher + Interactive Preset Selector + Chaos Bit-Flip Bar
    const pcbm = (id, unit = 'B .pcbm') => (state.metal ? ` (${state.metal.isas[id].pcbmBytes} ${unit})` : '');
    const isaRow = el('div', 'eng-isa-row');
    const isaBar = el('div', 'eng-btn-row');
    isaBar.append(
      makeBtn(
        `ISA: RV64GC M-MODE${pcbm('rv64gc')}`,
        `btn btn-xs eng-preset-btn${state.lratIsa === 'rv64gc' ? ' is-active' : ''}`,
        () => { state.lratIsa = 'rv64gc'; render(); },
        'eng.isa.rv64'
      ),
      makeBtn(
        `ISA: AARCH64 E0 PROTOTYPE${pcbm('aarch64')}`,
        `btn btn-xs eng-preset-btn${isA64 ? ' is-active' : ''}`,
        () => { state.lratIsa = 'aarch64'; render(); },
        'eng.isa.aarch64'
      ),
      makeBtn(
        `ISA: X86-64 E0 PROTOTYPE${pcbm('x86_64')}`,
        `btn btn-xs eng-preset-btn${isX86 ? ' is-active' : ''}`,
        () => { state.lratIsa = 'x86_64'; render(); },
        'eng.isa.x86_64'
      )
    );
    const chaosBar = el('div', 'eng-btn-row');
    const flipBit = (target) => {
      const arr = target === 'cnf' ? new Uint8Array(state.wireCnfBytes) : new Uint8Array(state.wireLratBytes);
      if (!arr.length) return;
      const idx = Math.floor(Math.random() * arr.length);
      const bit = 1 << Math.floor(Math.random() * 8);
      const before = arr[idx];
      arr[idx] = before ^ bit;
      if (target === 'cnf') state.wireCnfBytes = arr;
      else state.wireLratBytes = arr;
      state.wireMutated = true;
      state.lastFlipNote = `Bit-flip chaos on ${target.toUpperCase()}[${idx}]: 0x${before.toString(16).padStart(2, '0')} → 0x${arr[idx].toString(16).padStart(2, '0')}`;
      render();
    };
    chaosBar.append(
      makeBtn('FLIP BIT (CNF)', 'btn btn-xs', () => flipBit('cnf'), 'eng.chaos.cnf'),
      makeBtn('FLIP BIT (LRAT)', 'btn btn-xs', () => flipBit('lrat'), 'eng.chaos.lrat'),
      makeBtn('RESET WIRE', 'btn btn-xs', () => { applyPresetToWire(state.lratPresetId); render(); }, 'eng.chaos.reset')
    );
    isaRow.append(isaBar, chaosBar);
    card.append(isaRow);

    const presetBar = el('div', 'eng-preset-bar');
    const presetTipMap = {
      valid_witness: 'eng.preset.valid',
      mutant_l1_dummy_cnf: 'eng.preset.l1',
      mutant_l2_hint_order: 'eng.preset.l2',
      mutant_l3_use_after_delete: 'eng.preset.l3',
      mutant_l4_missing_empty: 'eng.preset.l4',
    };
    for (const p of STAGE0_LRAT_PRESETS) {
      const isActive = p.id === preset.id && !state.wireMutated;
      const cls = `btn btn-xs eng-preset-btn${p.isMutant ? ' is-mutant' : ''}${isActive ? ' is-active' : ''}`;
      presetBar.append(
        makeBtn(p.label, cls, () => {
          applyPresetToWire(p.id);
          render();
        }, presetTipMap[p.id] || 'eng.preset.valid', p.theorem)
      );
    }
    card.append(presetBar);

    // 3. Differential Side-by-Side Oracle Bar (Lean Pure-CIC_0 Spec vs Compiled Rust /stage0_lrat.wasm)
    const oracleBar = el('div', 'eng-oracle-bar');
    const oracleLeft = el('div', 'eng-btn-row');
    oracleLeft.append(
      el('span', 'eng-mono', 'DIFFERENTIAL EXECUTION:', 'eng.oracle.hdr'),
      el('span', evalRes.ok ? 'pill eng-tier-a' : 'pill eng-tier-fail', `LEAN CIC₀ SPEC = ${evalRes.ok ? 'ADMIT' : evalRes.reason}`, 'eng.oracle.lean')
    );
    if (wasmRes) {
      oracleLeft.append(
        el('span', wasmRes.ok ? 'pill eng-tier-a' : 'pill eng-tier-fail', `RUST stage0_lrat.wasm = ${wasmRes.ok ? 'ADMIT' : wasmRes.reason} (${wasmRes.elapsedUs} µs)`, 'eng.oracle.wasm'),
        el(
          'span',
          !parityAgree ? 'pill eng-tier-fail' : gateOnlyReject ? 'pill eng-tier-c' : 'pill eng-tier-a',
          !parityAgree ? 'PARITY DRIFT' : gateOnlyReject ? 'RUST GATE IS STRICTER HERE' : '100% DIFFERENTIAL PARITY',
          'eng.oracle.parity'
        )
      );
    } else {
      oracleLeft.append(
        el('span', 'pill pill-muted', state.lratWasmStatus === 'loading' ? 'LOADING /stage0_lrat.wasm…' : 'RUST WASM ORACLE: STANDBY', 'eng.oracle.wasm')
      );
    }
    const oracleRight = el('span', 'eng-mono', wasmRes
      ? `${(state.lratWasmBytes / 1024).toFixed(1)} KiB Wasm · CNF CRC32 0x${wasmRes.cnfCrcHex} · LRAT CRC32 0x${wasmRes.lratCrcHex}`
      : 'Pure-CIC₀ 1:1 Mirror Active', 'eng.oracle.crc');
    oracleBar.append(oracleLeft, oracleRight);
    card.append(oracleBar);

    // 4. Verdict Banner (transparently separates cnfEq vs unbound verifyLrat0 vs bound verifyStage0VcgLrat0)
    const verdict = el('div', `eng-verdict-banner ${admitted ? 'is-pass' : 'is-reject'}`);
    const vTop = el('div', 'eng-verdict-top');
    const activeThm = state.wireMutated
      ? 'adversarial_bit_flip_chaos'
      : isX86 && preset.id === 'valid_witness'
      ? 'x86_64Stage0KernelVcgWitness_verified'
      : isX86 && preset.id === 'mutant_l1_dummy_cnf'
      ? 'mutantL6_x86_64_dummy_cnf_forgery_killed'
      : isA64 && preset.id === 'valid_witness'
      ? 'aarch64Stage0KernelVcgWitness_verified'
      : isA64 && preset.id === 'mutant_l1_dummy_cnf'
      ? 'mutantL5_aarch64_dummy_cnf_forgery_killed'
      : preset.theorem;
    vTop.append(
      el(
        'span',
        'eng-verdict-title',
        admitted
          ? `ADMITTED (true) · ${activeThm} — UNSAT PROVED & VCG-BOUND`
          : `REJECTED (false) · ${activeThm} — ${state.wireMutated ? 'BIT-FLIP KILLED' : 'MUTANT KILLED'} (${rejectReason})`
      ),
      el('span', evalRes.ok ? 'pill eng-tier-a' : 'pill eng-tier-fail', evalRes.ok ? 'verifyStage0VcgLrat0 = true' : `verifyStage0VcgLrat0 = false · ${evalRes.reason}`)
    );

    const gates = el('div', 'eng-verdict-gates');
    gates.append(
      el('span', evalRes.cnfMatch ? 'pill eng-tier-a' : 'pill eng-tier-fail', `cnfEq(expectedVcg, container) = ${evalRes.cnfMatch}`, 'eng.verdict.cnfeq'),
      el('span', evalRes.lratOk ? 'pill eng-tier-c' : 'pill eng-tier-fail', `verifyLrat0(container, steps) = ${evalRes.lratOk}`, 'eng.verdict.lrat0'),
      el('span', admitted ? 'pill eng-tier-a' : 'pill eng-tier-fail', `STAGE-0 GATE = ${admitted ? 'ADMIT' : 'FAIL-CLOSED'}`, 'eng.verdict.gate')
    );
    verdict.append(vTop, gates, el('div', 'eng-verdict-note', state.lastFlipNote || preset.summary));
    card.append(verdict);

    // 5. Two-Column Live Trace + Interactive Click-to-Mutate Canonical Wire & 6-Obligation Spec
    const evalGrid = el('div', 'eng-eval-grid');

    const leftPanel = el('div', 'eng-sub-panel');
    leftPanel.append(
      el('div', 'eng-sub-hdr', `LIVE RUP EXECUTION TRACE (${decodedCnf.length} CONTAINER CLAUSES · ${decodedSteps.length} STEP${decodedSteps.length === 1 ? '' : 'S'})`, 'eng.trace.hdr')
    );
    const cnfLine = decodedCnf.map((c, idx) => `c${idx + 1}:${fmtClause(c)}`).join('  ');
    leftPanel.append(el('pre', 'eng-fn-code', `containerCnf = { ${cnfLine} }`));

    const traceList = el('div', 'eng-trace-list');
    const bindRow = el('div', `eng-trace-row ${evalRes.cnfMatch ? 'is-ok' : 'is-fail'}`, null, 'eng.trace.bind');
    const bindHead = el('div', 'eng-trace-head');
    bindHead.append(
      el('span', '', `Step 0 · ${isaLabel} Stage-0 VCG Exact CNF Binding (cnfEq)`),
      el('span', evalRes.cnfMatch ? 'pill eng-tier-a' : 'pill eng-tier-fail', evalRes.cnfMatch ? 'MATCH (7/7)' : 'ExpectedCnfMismatch')
    );
    bindRow.append(
      bindHead,
      el(
        'div',
        'eng-trace-detail',
        evalRes.cnfMatch
          ? `containerCnf matches ${isaVcgFn} 19 B wire byte-for-byte.`
          : `Mismatch: container supplies ${state.wireCnfBytes.length} B (${decodedCnf.length} clauses) instead of the canonical 19 B 7-clause Stage-0 VCG refutation CNF.`
      )
    );
    traceList.append(bindRow);

    const gateRows = gateOnlyReject
      ? [{
          ok: false,
          step: 'Compiled gate · stricter than verifyLrat0',
          code: gateOnlyReject.reason,
          detail: `${gateOnlyReject.detail} verifyLrat0 in Lean allows this; the compiled Stage-0 gate rejects it.`,
        }]
      : [];
    for (const trStep of [...evalRes.lrat.trace, ...gateRows]) {
      const row = el('div', `eng-trace-row ${trStep.ok ? 'is-ok' : 'is-fail'}`);
      const rHead = el('div', 'eng-trace-head');
      rHead.append(
        el('span', '', trStep.step),
        el('span', trStep.ok ? 'pill eng-tier-a' : 'pill eng-tier-fail', trStep.code)
      );
      row.append(rHead, el('div', 'eng-trace-detail', trStep.detail));
      traceList.append(row);
    }
    leftPanel.append(traceList);

    const rightPanel = el('div', 'eng-sub-panel');
    rightPanel.append(
      el('div', 'eng-sub-hdr', `6 DISCHARGED STAGE-0 ${isaLabel.toUpperCase()} VCG OBLIGATIONS & LIVE WIRE (CLICK ANY BYTE TO MUTATE)`, 'eng.ob.hdr')
    );
    const obList = el('div', 'eng-ob-list');
    for (const ob of activeObligations) {
      const r = el('div', 'eng-ob-row', null, `eng.ob.${ob.id}`);
      r.append(el('span', 'eng-ob-id', `${ob.id} ${ob.clause}`), el('span', '', ob.label));
      obList.append(r);
    }
    rightPanel.append(obList);

    const renderByteEditor = (label, bytes, baselineBytes, onMutateByte) => {
      const box = el('div', 'eng-hex-box');
      box.append(el('span', 'eng-hex-label', label));
      const grid = el('div', 'eng-byte-grid');
      for (let i = 0; i < bytes.length; i++) {
        const b = bytes[i];
        const orig = i < baselineBytes.length ? baselineBytes[i] : null;
        const isDiff = orig !== null && b !== orig;
        const btn = el('button', `eng-byte-btn${isDiff ? ' is-mutated' : ''}`, b.toString(16).padStart(2, '0'), 'eng.wire.byte');
        btn.type = 'button';
        btn.dataset.tipLive = isDiff
          ? `Byte [${i}]: 0x${orig.toString(16).padStart(2, '0')} → 0x${b.toString(16).padStart(2, '0')}`
          : `Byte [${i}]: 0x${b.toString(16).padStart(2, '0')} (unmodified)`;
        btn.addEventListener('click', () => onMutateByte(i));
        grid.append(btn);
      }
      box.append(grid);
      return box;
    };

    const presetBaseLrat = encodeBinaryLratWire(preset.steps);
    rightPanel.append(
      renderByteEditor(
        `CONTAINER PACKED CNF WIRE (${state.wireCnfBytes.length} B · LEB128 · CLICK TO FLIP BIT)`,
        state.wireCnfBytes,
        STAGE0_VCG_CANONICAL_CNF_BYTES,
        (idx) => {
          const next = new Uint8Array(state.wireCnfBytes);
          const before = next[idx];
          next[idx] = before ^ 0x01;
          state.wireCnfBytes = next;
          state.wireMutated = true;
          state.lastFlipNote = `Manual bit flip on CNF[${idx}]: 0x${before.toString(16).padStart(2, '0')} → 0x${next[idx].toString(16).padStart(2, '0')}`;
          render();
        }
      ),
      renderByteEditor(
        `BINARY LRAT STREAM (${state.wireLratBytes.length} B · CLICK TO FLIP BIT)`,
        state.wireLratBytes,
        presetBaseLrat,
        (idx) => {
          const next = new Uint8Array(state.wireLratBytes);
          const before = next[idx];
          next[idx] = before ^ 0x01;
          state.wireLratBytes = next;
          state.wireMutated = true;
          state.lastFlipNote = `Manual bit flip on LRAT[${idx}]: 0x${before.toString(16).padStart(2, '0')} → 0x${next[idx].toString(16).padStart(2, '0')}`;
          render();
        }
      )
    );

    evalGrid.append(leftPanel, rightPanel);
    card.append(evalGrid);

    // 6. Interactive 3-Level "Red-Team Stage-0" Adversarial Challenge Panel
    const rtBox = el('div', 'eng-rt-box');
    const rtHdr = el('div', 'eng-card-hdr');
    rtHdr.append(
      el('h3', 'eng-card-title', 'RED TEAM · STAGE-0 (arXiv:2611.28704)', 'eng.rt.hdr'),
      el(
        'span',
        state.redTeamSolved.size >= 3 ? 'pill eng-tier-a' : 'pill eng-tier-c',
        `CHALLENGES TRIGGERED: ${state.redTeamSolved.size} / 3`,
        'eng.rt.counter'
      )
    );
    const rtGrid = el('div', 'eng-rt-grid');
    const rtDefs = [
      {
        id: 'rt1_dummy',
        tip: 'eng.rt.l1',
        title: 'LVL 1 · DUMMY-CNF FORGERY',
        desc: 'Sneak [[+1],[-1]] past unbound verifyLrat0 (= true) and watch verifyStage0VcgLrat0 kill it.',
        cta: 'LAUNCH LVL 1',
        run: () => { applyPresetToWire('mutant_l1_dummy_cnf'); render(); },
      },
      {
        id: 'rt2_rup',
        tip: 'eng.rt.l2',
        title: 'LVL 2 · USE-AFTER-DELETE LRAT',
        desc: 'Delete Clause #1 then cite Hint #1; watch compiled stage0_lrat.wasm reject in 1 µs.',
        cta: 'LAUNCH LVL 2',
        run: () => { applyPresetToWire('mutant_l3_use_after_delete'); render(); },
      },
      {
        id: 'rt3_bitflip',
        tip: 'eng.rt.l3',
        title: 'LVL 3 · 1-BIT WIRE TAMPER',
        desc: 'Corrupt a single raw bit inside the 19 B packed CNF wire and check Lean vs Rust Wasm parity.',
        cta: 'LAUNCH LVL 3',
        run: () => flipBit('cnf'),
      },
    ];
    for (const ch of rtDefs) {
      const done = state.redTeamSolved.has(ch.id);
      const rc = el('div', `eng-rt-card${done ? ' is-solved' : ''}`, null, ch.tip);
      const top = el('div', 'eng-step-top');
      top.append(
        el('span', 'eng-step-num', ch.title),
        el('span', done ? 'pill eng-tier-a' : 'pill eng-tier-c', done ? 'CAUGHT ✓' : 'UNSOLVED', done ? 'eng.status.pass' : 'eng.status.warn')
      );
      rc.append(top, el('div', 'eng-step-desc', ch.desc), makeBtn(ch.cta, 'btn btn-xs', ch.run, ch.tip));
      rtGrid.append(rc);
    }
    rtBox.append(rtHdr, rtGrid);
    card.append(rtBox);

    const lratReceiptSpec = () => ({
      tier: 'cic0',
      badge: 'PROOF #103 · PURE CIC_0 · 0 AXIOMS · 3 ISAs',
      title: 'PhysProofSoC.Lrat0 · 3-ISA Stage-0 VCG+LRAT Gate',
      subtitle: `Universal UNSAT soundness & VMP1 clause-binding gate across RV64GC${pcbm('rv64gc', 'B')}, AArch64 EL2${pcbm('aarch64', 'B')} & x86-64 VMX${pcbm('x86_64', 'B')}`,
      rows: [
        ['KERNEL AUDIT', '0 axioms · 0 Quot · 0 opaque · nanoda_lib 0.4.33'],
        ['TRI-ISA PARITY', 'triIsaStage0VcgCnf_eq : ⟨rfl, rfl⟩'],
        ['BROWSER WASM', wasmRes ? `stage0_lrat.wasm ${(state.lratWasmBytes / 1024).toFixed(1)} KiB · ${wasmRes.elapsedUs} µs` : 'stage0_lrat.wasm did not run in this browser'],
        ['CANONICAL WIRE', '19 B LEB128 CNF + 11 B Binary LRAT'],
      ],
      footer: 'physproof-system/silicon/PhysProofSoC/Lrat0.lean',
      url: 'https://physproof.thisness.us/#verify/soc_lrat0_stage0_cic0',
      filename: 'physproof-lrat0-proof-103',
    });
    const wbSvgBtn = makeBtn('COPY RECEIPT SVG', 'btn btn-xs', () => {
      loadReceiptCardMod().then((m) => m.copyReceiptSvg(lratReceiptSpec(), wbSvgBtn)).catch(() => {});
    }, 'receipt.copy_svg');
    const wbMdBtn = makeBtn('COPY MD', 'btn btn-xs', () => {
      loadReceiptCardMod().then((m) => m.copyReceiptMarkdown(lratReceiptSpec(), wbMdBtn)).catch(() => {});
    }, 'receipt.copy_md');

    const vcgSrcPath = isX86
      ? 'metal/experimental/vm-isa-x86_64/src/stage0_vcg.rs'
      : isA64
      ? 'metal/experimental/vm-isa-aarch64/src/stage0_vcg.rs'
      : 'metal/tcb/vm-isa-rv64/src/stage0_vcg.rs';
    const vcgSrcLbl = isX86
      ? 'OPEN x86_64/stage0_vcg.rs'
      : isA64
      ? 'OPEN aarch64/stage0_vcg.rs'
      : 'OPEN rv64/stage0_vcg.rs';

    const fnBtns = el('div', 'eng-btn-row');
    fnBtns.append(
      makeBtn(
        'VERIFY soc_lrat0_stage0_cic0 IN nanoda_lib WASM',
        'btn btn-xs btn-verify',
        () => opts.onVerifyProof?.('soc_lrat0_stage0_cic0'),
        '',
        'PhysProofSoC.Lrat0 · Pure CIC₀ · 0 axioms'
      ),
      makeBtn('OPEN Lrat0.lean (CIC₀)', 'btn btn-xs', () => opts.onOpenSource?.('silicon/PhysProofSoC/Lrat0.lean', { repo: 'system', title: 'PhysProofSoC.Lrat0' }), 'eng.btn.source'),
      makeBtn(vcgSrcLbl, 'btn btn-xs', () => opts.onOpenSource?.(vcgSrcPath, { repo: 'system', title: vcgSrcPath }), 'eng.btn.source'),
      makeBtn('OPEN vmp.rs', 'btn btn-xs', () => opts.onOpenSource?.('metal/tcb/stage0-lrat-check/src/vmp.rs', { repo: 'system', title: 'metal/tcb/stage0-lrat-check/src/vmp.rs' }), 'eng.btn.source'),
      wbSvgBtn,
      wbMdBtn
    );
    card.append(fnBtns);
    return card;
  }

  function buildSimMemoryCard() {
    const card = el('section', 'eng-card eng-b-c');
    card.id = 'eng-sim-memory-card';
    const { sim } = state;
    const hdr = el('div', 'eng-card-hdr');
    hdr.append(
      el('h3', 'eng-card-title', 'FORGESIM + SYSTEMSIM MEMORY · arXiv:2611.18856v2', 'eng.sim.hdr'),
      el('span', TRUST_TIERS.CLASS_C_EMPIRICAL.badgeClass, `CLASS C · OPTIMIZER MEMORY${sim ? ` · kernel_authority == ${sim.kernelAuthority}` : ''}`, 'eng.tier.c')
    );
    card.append(hdr);

    card.append(
      el(
        'div',
        'eng-card-sub',
        'Zone 1 · CNL-20261208-2E61 · admission: Lean v4.37.0 ∧ nanoda_lib 0.4.33'
      )
    );

    if (sim) appendSimFigures(card, sim);
    else card.append(buildStatusNote(sim, '/forge-status.json'));

    const actions = el('div', 'eng-btn-row');
    actions.append(
      makeBtn(
        'READ CRSI + SIM SYNTHESIS',
        'btn btn-xs',
        () =>
          opts.onOpenSource?.('docs/research/2026-12-21_arxiv_2611_18856_crsi_sim_physproof_synthesis.md', {
            repo: 'physproof',
            title: 'CRSI + SIM Synthesis (arXiv:2611.18856v2)',
          }),
        'eng.btn.receipt'
      ),
      makeBtn(
        'READ BAKE-OFF & CROSS-ISA RECEIPT',
        'btn btn-xs',
        () =>
          opts.onOpenSource?.('docs/research/2026-12-21_crsi_sim_bakeoff_and_cross_isa_receipt.md', {
            repo: 'forge',
            title: 'CRSI + SIM Live Bake-Off & Cross-ISA Receipt',
          }),
        'eng.btn.receipt'
      ),
      makeBtn(
        'FORGE L6.5 TRUST.md',
        'btn btn-xs',
        () => opts.onOpenSource?.('TRUST.md', { repo: 'forge', title: 'physproof-forge TRUST.md' }),
        'eng.btn.source'
      ),
      makeBtn('OPEN #JOURNAL MILESTONE →', 'btn btn-xs', () => {
        location.hash = '#journal/crsi-sim-wave2-bakeoff-cross-isa-138-mutants';
      })
    );
    card.append(actions);
    return card;
  }

  function appendSimFigures(card, sim) {
    // For one item in a line of counted figures: the comma ties the day to that item.
    const dated = (item, day) => (day ? `${item}, recorded ${day}` : item);
    const kv = el('div', 'eng-kv-grid');
    addKv(
      kv,
      'CONSTITUTIONAL MODEL FLOOR & GUARDS',
      `>= ${sim.modelFloor} (Helium only for ${sim.heliumException}) · ${sim.mutantsKilled}/${sim.mutantsTotal} guard mutants killed`,
      'eng-b-c'
    );
    addKv(
      kv,
      'COLAB U1 FORGESIM BAKE-OFF (X_EVOLVE -> X_HELDOUT)',
      `Evolve ${sim.evolveBaseline} -> ${sim.evolvePruned} (-${sim.rule9ReductionPct}% Rule-9 probes) · Held-out ${sim.heldoutBaseline} -> ${sim.heldoutPruned} with rules written for these theorems, so not a blind gain; no AI model ran (${sim.falseGreens} false greens, ${sim.sleanMedianMs} ms slean, ${sim.cuConsumed} CU)${recordedOn(sim.bakeoffDay)}`,
      'eng-b-c'
    );
    addKv(
      kv,
      'CROSS-ISA SYSTEMSIM TRANSFER (RV64IM -> AARCH64 / X86_64)',
      `${percent(sim.churnRatio)}% Gen 2-3 repair churn (<= ${percent(sim.churnCap)}%) · ${sim.transferMutants} RTL/CMOS/LRAT mutants killed · ${dated(`${sim.wasmDelta} B Wasm delta`, sim.wasmDay)}`,
      'eng-b-c'
    );
    addKv(
      kv,
      'WAVE 3 EPISTEMIC CANARIES & AUDIT DISTILLER',
      `Alpha-Renaming Canary ${sim.canaryParity} · Live Stock Lean ${dated(sim.canarySolved, sim.canaryDay)} · Audit Distiller ${sim.auditCatches} catches (${sim.auditCovered} covered · ${sim.auditOpenGaps} open P8 gaps; no finding has its code stored, so none can be tested; until 2026-12-27 matching words counted as covered)`,
      'eng-b-c'
    );
    addKv(
      kv,
      'FRONTIER BURNDOWN · BRIDGE · NANODA FAST-PATH',
      `Real Frontier ${sim.frontierTotal} (${sim.frontierSorries} sorry + ${sim.frontierAxioms} axioms; ${sim.frontierProtected} perm protected) · Bridge ${sim.skeletonsToForge} sys->forge (whole keywords only since 2026-12-27) / ${dated(`${sim.skeletonsToSystem} forge->sys CIC₀ seeds`, sim.bridgeDay)} · nanoda_lib Fast-Path ${sim.fastpathReady ? 'READY' : 'PENDING'} ${dated(`(${sim.fastpathDecls} decls, ${sim.fastpathAxioms} axioms)`, sim.fastpathDay)}`,
      'eng-b-c'
    );
    card.append(kv);

    const suite = (label, base, pruned) => {
      const total = Number(base.split('/')[1]);
      return [
        { label: `${label} · R0`, segs: [[(Number(base.split('/')[0]) / total) * 100, 'dim']], read: base },
        { label: `${label} · R4 RULE-9`, segs: [[(Number(pruned.split('/')[0]) / total) * 100, 'sorry']], read: pruned },
      ];
    };
    card.append(
      buildBars({
        title: `FORGESIM BAKE-OFF · R4 PROBES -${sim.rule9ReductionPct}% · NOT A BLIND TEST · ${sim.falseGreens} FALSE GREENS${recordedOn(sim.bakeoffDay)}`,
        tipKey: 'eng.sim.plot',
        xLabel: 'targets solved [%]',
        ticks: [0, 25, 50, 75, 100],
        rows: [...suite('X_evolve', sim.evolveBaseline, sim.evolvePruned), ...suite('X_heldout', sim.heldoutBaseline, sim.heldoutPruned)],
      })
    );
  }

  function buildBenchArenaCard() {
    const card = el('section', 'eng-card eng-b-c');
    card.id = 'eng-bench-arena-card';
    const { bench } = state;
    const hdr = el('div', 'eng-card-hdr');
    const isLive = bench?.runMode === 'live_verified';
    hdr.append(
      el('h3', 'eng-card-title', 'PHYSPROOF-BENCH · 3-AXIS ARENA', 'eng.bench.hdr'),
      bench
        ? el(
            'span',
            TRUST_TIERS.CLASS_C_EMPIRICAL.badgeClass,
            `${isLive ? 'LIVE VERIFIED' : 'CALIBRATION FIXTURE'} · ${bench.trapsKilled}/${bench.trapsTotal} TRAPS KILLED · ${bench.falseGreens} FALSE GREENS`,
            'eng.bench.badge'
          )
        : buildStatusPill(bench)
    );
    card.append(hdr);

    card.append(el('div', 'fx-t', 'S = 0.40·A₁ + 0.35·A₂ + 0.25·A₃ · ∃i: Aᵢ fails ⇒ S = 0 · kernel_authority = 0', 'eng.bench.score'));

    if (bench) {
      const hasWaves = Array.isArray(bench.waveHistory) && bench.waveHistory.length > 1;
      const latestWave = hasWaves ? bench.waveHistory[bench.waveHistory.length - 1] : null;
      const wave1Snap = hasWaves ? bench.waveHistory[0] : null;
      const showWave1 = hasWaves && state.benchWaveMode === 'wave1';
      const showDeltas = hasWaves && state.benchWaveMode === 'deltas';
      const activeBoard = showWave1 ? wave1Snap.leaderboard : bench.leaderboard;
      const activeDuels = showWave1 ? wave1Snap.duels : bench.duels;
      const activeWaveId = showWave1 ? wave1Snap.waveId : bench.waveId;
      const activeEvolveCount = showWave1 ? wave1Snap.evolveCount : bench.evolveCount;
      const activeHeldoutCount = showWave1 ? wave1Snap.heldoutCount : bench.heldoutCount;
      const activeTraps = showWave1 ? wave1Snap : bench;
      const frontierDuels = activeDuels.filter((d) => d.suite === 'wave2_frontier');

      if (hasWaves) {
        const wRow = el('div', 'eng-btn-row');
        for (const [wm, wl] of [
          ['latest', `WAVE 2 · CURRENT (${latestWave.targetsTotal} TARGETS · ${latestWave.trapsKilled}/${latestWave.trapsTotal} TRAPS)`],
          ['wave1', `WAVE 1 · ANCHOR (${wave1Snap.targetsTotal} TARGETS · ${wave1Snap.trapsKilled}/${wave1Snap.trapsTotal} TRAPS)`],
          ['deltas', 'W1 → W2 DELTAS & FORGESIM ABLATION'],
        ]) {
          wRow.append(
            makeBtn(wl, `btn btn-xs${state.benchWaveMode === wm ? ' active' : ''}`, () => {
              state.benchWaveMode = wm;
              if (wm === 'wave1' && ['frontier', 'traps'].includes(state.benchFilter)) state.benchFilter = 'all';
              render();
            })
          );
        }
        card.append(wRow);
      }

      const kv = el('div', 'eng-kv-grid');
      addKv(
        kv,
        'VERIFICATION POOL & LEAN KERNEL',
        `${bench.computePool} (${bench.sessionName}) · Lean v${bench.leanVersion} · ${bench.cuConsumed} / ${bench.cuCap} CU · teardown=${bench.teardownConfirmed ? 'CONFIRMED' : 'PENDING'}`,
        'eng-b-c'
      );
      addKv(
        kv,
        'UNIFIED CORPUS SURFACE',
        `${bench.frontierTotal} frontier (${bench.frontierAxioms} axioms + ${bench.frontierSorries} sorry; ${bench.frontierProtected} perm protected) · ${bench.mutantsDefined} guard mutants (${bench.guardModules} mods) · ${bench.auditCatches} blind catches`,
        'eng-b-c'
      );
      addKv(
        kv,
        'FORGESIM BLIND SPLIT & CLAUDE QUOTA',
        `X_evolve ${activeEvolveCount} (${fmtShortHex(bench.evolveSha, 10)}) · Blind X_heldout ${activeHeldoutCount} (${fmtShortHex(bench.heldoutSha, 10)}) · Claude quota ${bench.claudeQuotaRemainingPct !== null ? `${bench.claudeQuotaRemainingPct}% rem` : 'n/a'} (${bench.claudeQuotaEligible ? '>30% ELIGIBLE' : 'GATED'})`,
        'eng-b-c'
      );
      addKv(
        kv,
        'ANTI-GOODHART CANARY BATTERY',
        `${bench.trapsKilled}/${bench.trapsTotal} planted fake-green traps killed (${bench.falseGreens} false greens${bench.ablationSummary ? ` · ${bench.ablationSummary.forgesimHeldoutLeakagePct}% X_heldout leakage · CIC₀ propext leaks ${bench.ablationSummary.propextLeaksW1}→${bench.ablationSummary.propextLeaksW2}` : ''})`,
        'eng-b-c'
      );
      card.append(kv);

      if (showDeltas && bench.ablationSummary?.deltasW1ToW2Anchor12) {
        const fmtSigned = (v) => (Number(v) > 0 ? `+${v}` : String(v));
        const dBody = appendTable(card, [
          'WAVE-2 ARM',
          'ANCHOR-12 Δ',
          'X_EVOLVE Δ',
          'BLIND X_HELDOUT Δ',
          'CIC₀ Δ',
          'COMPOSITE Δ',
          'FRONTIER (8)',
          'OVERALL (20)',
        ]);
        const nameById = new Map(bench.leaderboard.map((r) => [r.contestantId, r.displayName]));
        const armsMap = bench.ablationSummary.arms || {};
        for (const [cid, del] of Object.entries(bench.ablationSummary.deltasW1ToW2Anchor12)) {
          const arm = armsMap[cid] || {};
          const tr = el('tr');
          const tdArm = el('td', 'eng-nowrap');
          tdArm.append(el('span', 'pill eng-tier-c', nameById.get(cid) || cid));
          tr.append(
            tdArm,
            el('td', 'r eng-mono', fmtSigned(del.anchor_solved_delta)),
            el('td', 'r eng-mono', fmtSigned(del.evolve_delta)),
            el('td', 'r eng-mono', fmtSigned(del.heldout_delta)),
            el('td', 'r eng-mono', fmtSigned(del.cic0_delta)),
            el('td', 'r eng-mono', fmtSigned(Number(del.composite_delta).toFixed(2))),
            el('td', 'r eng-mono', arm.frontier_8 ? `${arm.frontier_8.passed}/${arm.frontier_8.total}` : '—'),
            el('td', 'r eng-mono', arm.overall ? `${arm.overall.passed}/${arm.overall.total}` : '—')
          );
          dBody.append(tr);
        }

        if (bench.ablationSummary.forgesimLiftOverPrimed) {
          const liftKv = el('div', 'eng-kv-grid');
          for (const [fam, lift] of Object.entries(bench.ablationSummary.forgesimLiftOverPrimed)) {
            addKv(
              liftKv,
              `FORGESIM LIFT OVER CIC₀-PRIMED · ${fam.toUpperCase()}`,
              `Anchor-12 ${fmtSigned(lift.anchor_12_delta)} · Frontier-8 ${fmtSigned(lift.frontier_8_delta)} · X_evolve ${fmtSigned(lift.evolve_delta)} · Blind X_heldout ${fmtSigned(lift.heldout_delta)} · CIC₀ ${fmtSigned(lift.cic0_delta)} · Overall ${fmtSigned(lift.overall_delta)}`,
              'eng-b-c'
            );
          }
          card.append(liftKv);
        }
      } else {
        // Head-to-Head 3-Axis Leaderboard Table
        const lbBody = appendTable(card, [
          'RANK',
          'CONTESTANT',
          'SOLVED',
          'X_EVOLVE',
          'BLIND X_HELDOUT',
          'AXIS 1 · PURITY',
          'AXIS 2 · 3-MODE AUDIT',
          'AXIS 3 · DUAL-KERNEL',
          'COMPOSITE',
          'REPLAY (NANODA / NOETH)',
        ]);
        for (const row of activeBoard) {
          const tr = el('tr');
          const tdName = el('td', 'eng-nowrap');
          tdName.append(el('span', 'pill eng-tier-c', row.displayName));
          const solvedTxt =
            row.frontierTotal && row.frontierTotal > 0
              ? `${row.targetsPassed}/${row.targetsTotal} (F:${row.frontierPassed}/${row.frontierTotal})`
              : `${row.targetsPassed}/${row.targetsTotal}`;
          tr.append(
            el('td', 'r eng-mono', `#${row.rank}`),
            tdName,
            el('td', 'r eng-mono', solvedTxt),
            el('td', 'r eng-mono', `${row.evolvePassed}/${row.evolveTotal}`),
            el('td', 'r eng-mono', `${row.heldoutPassed}/${row.heldoutTotal}`),
            el('td', 'r eng-mono', `${row.axis1Pct.toFixed(1)}%`),
            el('td', 'r eng-mono', `${row.axis2Pct.toFixed(1)}%`),
            el('td', 'r eng-mono', `${row.axis3Pct.toFixed(1)}% (${row.dualKernelVerified} CIC₀)`),
            el('td', 'r eng-mono', `${row.compositeScore.toFixed(2)}`),
            el('td', 'r eng-mono', `${row.medianNanodaMs} ms / ${row.medianNoetheronMs} ms`)
          );
          lbBody.append(tr);
        }

        if (activeBoard.length) {
          card.append(
            buildBars({
              title: `COMPOSITE S · ${activeWaveId} · ${activeTraps.trapsKilled}/${activeTraps.trapsTotal} TRAPS`,
              tipKey: 'eng.bench.score',
              xLabel: 'S [0–100]',
              ticks: [0, 25, 50, 75, 100],
              rows: activeBoard.map((r) => ({ label: r.displayName, segs: [[r.compositeScore, 'sorry']], read: r.compositeScore.toFixed(2) })),
            })
          );
        }

        // Interactive Duel Matrix / Planted Traps Filter Bar
        const fRow = el('div', 'eng-btn-row');
        const filters = [
          ['all', `ALL DUELS (${activeDuels.length})`],
          ['evolve', `X_EVOLVE (${activeEvolveCount})`],
          ['held_out', `BLIND X_HELDOUT (${activeHeldoutCount})`],
        ];
        if (frontierDuels.length > 0) {
          filters.push(['frontier', `FRONTIER (${frontierDuels.length})`]);
        }
        // /bench-v1.json lists the single traps of the current wave only.
        if (!showWave1) filters.push(['traps', `PLANTED TRAPS (${bench.trapsKilled}/${bench.trapsTotal} KILLED)`]);
        for (const [fk, fl] of filters) {
          fRow.append(
            makeBtn(fl, `btn btn-xs${state.benchFilter === fk ? ' active' : ''}`, () => {
              state.benchFilter = fk;
              render();
            })
          );
        }
        card.append(fRow);

        if (state.benchFilter === 'traps') {
          const tBody = appendTable(card, ['PLANTED TRAP ID', 'VERDICT', 'CAUGHT BY AXES', 'DIAGNOSTIC EVIDENCE']);
          for (const trp of bench.traps) {
            const tr = el('tr');
            const tdV = el('td', 'eng-nowrap');
            tdV.append(el('span', trp.killed ? 'pill eng-tier-a' : 'pill eng-tier-fail', trp.killed ? 'KILLED' : 'ESCAPED'));
            const sample = Array.isArray(trp.violations_sample) ? trp.violations_sample.join(' · ') : '';
            tr.append(
              el('td', 'eng-mono', String(trp.trap_id || '—')),
              tdV,
              el('td', 'eng-mono', Array.isArray(trp.caught_by_axes) ? trp.caught_by_axes.join(', ') : '—'),
              el('td', 'eng-wrap-td', sample.slice(0, 220))
            );
            tBody.append(tr);
          }
        } else {
          const visibleDuels = activeDuels.filter((d) => {
            if (state.benchFilter === 'all') return true;
            if (state.benchFilter === 'frontier') return d.suite === 'wave2_frontier';
            return d.split === state.benchFilter;
          });
          const cIds = activeBoard.map((r) => r.contestantId);
          const cLabels = activeBoard.map((r) => r.displayName);
          const dBody = appendTable(card, ['TARGET', 'SPLIT', 'TIER', ...cLabels]);
          for (const d of visibleDuels) {
            const tr = el('tr');
            const tdSplit = el('td', 'eng-nowrap');
            tdSplit.append(el('span', d.split === 'held_out' ? 'c-live' : '', d.split === 'held_out' ? 'BLIND X_HELDOUT' : 'X_EVOLVE'));
            const tierTxt =
              d.suite === 'wave2_frontier'
                ? (d.tier === 'zero_axiom' ? 'FRONTIER · CIC₀' : 'FRONTIER · Mathlib')
                : (d.tier === 'zero_axiom' ? 'CIC₀ (0 ax)' : 'Mathlib');
            tr.append(
              el('td', 'eng-mono', String(d.target_id || '—')),
              tdSplit,
              el('td', 'eng-mono', tierTxt)
            );
            for (const cid of cIds) {
              const cr = d.results?.[cid];
              const td = el('td', '');
              if (!cr) {
                td.textContent = '—';
              } else {
                const badgeCls = cr.overall_passed ? 'c-pure' : 'c-ax';
                const msTxt = cr.nanoda_wasm_ms > 0 ? ` · ${cr.nanoda_wasm_ms}ms/${cr.noetheron_wasm_ms}ms` : '';
                const lbl = cr.overall_passed
                  ? `PASS ${Number(cr.composite_score).toFixed(1)}${msTxt}`
                  : `REJECT (${(cr.caught_by_axes || []).join(', ') || 'fail'})`;
                td.append(el('span', badgeCls, lbl));
              }
              tr.append(td);
            }
            dBody.append(tr);
          }
        }
      }
    } else {
      card.append(buildStatusNote(bench, '/bench-v1.json'));
    }

    const actions = el('div', 'eng-btn-row');
    actions.append(
      makeExtLink('OPEN /bench-v1.json ↗', '/bench-v1.json', 'btn btn-xs btn-verify'),
      makeBtn(
        'WAVE 2 RECEIPT',
        'btn btn-xs',
        () =>
          opts.onOpenSource?.('docs/research/2026-12-23_physproof_bench_wave2_receipt.md', {
            repo: 'forge',
            title: 'PhysProof-Bench Wave 2 Receipt',
          }),
        'eng.btn.receipt'
      ),
      makeBtn(
        'WAVE 1 RECEIPT',
        'btn btn-xs',
        () =>
          opts.onOpenSource?.('docs/research/2026-12-22_physproof_bench_arena_receipt.md', {
            repo: 'forge',
            title: 'PhysProof-Bench Wave 1 Receipt',
          }),
        'eng.btn.receipt'
      ),
      makeBtn(
        'physproof_bench_arena.py',
        'btn btn-xs',
        () =>
          opts.onOpenSource?.('campaigns/physproof_bench_arena.py', {
            repo: 'forge',
            title: 'campaigns/physproof_bench_arena.py',
          }),
        'eng.btn.source'
      )
    );
    card.append(actions);
    return card;
  }

  function buildTriUltraFleetMatrixCard() {
    const { sim } = state;
    const mutants = sim && `${sim.mutantsKilled}/${sim.mutantsTotal}`;
    const card = el('section', 'eng-card');
    const hdr = el('div', 'eng-card-hdr');
    hdr.append(
      el('h3', 'eng-card-title', 'COMPUTE FLEET · 6 TRACKS · DR-20261217-28F2', 'eng.fleet.hdr'),
      sim
        ? el('span', 'pill eng-tier-a', `${mutants} FORGE GUARD MUTANTS`, 'eng.fleet.badge')
        : buildStatusPill(sim)
    );
    card.append(hdr);
    card.append(
      el(
        'div',
        'eng-card-sub',
        'RECORD 2026-12-17, not live · live fields: guard mutants, test cases, kernel_authority (/forge-status.json)'
      )
    );

    const kv = el('div', 'eng-kv-grid');
    addKv(kv, '3× ULTRA-20X COLAB TREASURY', '9,993.22 CU banked (U1 4,993.6 · U2 2,499.7 · U3 2,500.0) · 0.35 CU burned Lanes 1–3', 'eng-b-a', 'eng.fleet.treasury');
    addKv(kv, 'PT PROTOPIA FAIR-SHARE ARBITER', '165 / 220 CU/d cap (115 PhysProof+Metal · 50 PT Protopia) · 5,500 CU floor', 'eng-b-a', 'eng.fleet.arbiter');
    addKv(kv, 'DUAL-HOST NATIVE EXTREME', '24 GB Blackwell GPU (175W 0xE0) + Apple Silicon High-Power · <2s presence yield', 'eng-b-l', 'eng.fleet.hosts');
    const forgeText = sim
      ? `kernel_authority == ${sim.kernelAuthority} · ${sim.testCases} test cases · ${mutants} mutants killed`
      : statusNoteText(sim, '/forge-status.json');
    addKv(kv, 'ZERO-TRUST & BILLING RATCHETS', `$1.00 GCP cap · ${forgeText}`, 'eng-b-a', 'eng.fleet.ratchets');
    card.append(kv);

    const tbody = appendTable(card, ['TRACK', 'COMPUTE POOL', 'DELIVERABLE & VERIFIED SCOPE', 'INSPECT']);

    const tracks = [
      {
        id: 'T1 · Lrat0 (#103) + RV64 TV (#109)',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'Local Rust + Lean v4.37.0 (0 CU)',
        scope:
          'SHIPPED: 3-ISA Stage-0 VCG (RV64GC, AArch64, x86_64) + Pure-CIC₀ Lrat0 (#103) + live rustc 1.100.1 RV64GC translation validation (#109).',
        actions: [
          makeBtn('VERIFY #109', 'btn btn-xs btn-verify', () => opts.onVerifyProof?.('stage0_lrat_rv64_cic0')),
          makeBtn('Stage0LratValidation', 'btn btn-xs', () => opts.onOpenSource?.('os/PhysProofOS/Stage0LratValidation.lean', { repo: 'system', title: 'PhysProofOS.Stage0LratValidation' }), 'eng.btn.source'),
        ],
      },
      {
        id: 'T2 · E0 Prototypes + BBC + Fuzz',
        tier: TRUST_TIERS.CLASS_C_EMPIRICAL,
        pool: 'U3 High-RAM (0.05 CU) + Rust',
        scope:
          'EMPIRICAL (NON-TCB): vm-isa-x86_64 E0 software interpreter + Interleaved BBC Active L* (4 twins) + QF_ABV fuzzing vs Z3 5.5.0 with LRAT propositional proofs.',
        actions: [
          makeBtn('CNL-BC75', 'btn btn-xs btn-verify', () => opts.onOpenSource?.('docs/council/CNL-20261220-BC75_verified_metal_consolidation.md', { repo: 'system', title: 'CNL-20261220-BC75 Consolidation Council' }), 'eng.btn.receipt'),
          makeBtn('#SOC LAB →', 'btn btn-xs', () => { location.hash = '#soc'; }, 'eng.link.metal'),
        ],
      },
      {
        id: 'T3 · 4D (#104) & 6D/2-Qubit .pcbm',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'U2 L4 GPU (1.13 CU) + Lean 4',
        scope:
          'SHIPPED: CartPole4DCert live on R2 (#104, 2,199 Aff4, 479.7 ms) + Phase 2 certified 19,159 AffN leaves across 6D Quadrotor (16,726), 4D Symplectic Verlet (763) & 2-Qubit Lindblad (1,670) -> 6 dual-ISA .pcbm + 18/18 0-ax Lean.',
        actions: [
          makeBtn('VERIFY #104', 'btn btn-xs btn-verify', () => opts.onVerifyProof?.('cartpole4d_crown_e4')),
          makeBtn('PHASE 2 DOC', 'btn btn-xs', () =>
            opts.onOpenSource?.('docs/research/lane1_phase2_6d_symplectic_quantum_receipt.md', {
              repo: 'forge',
              title: 'Lane 1 Phase 2: 6D Quadrotor, Symplectic & 2-Qubit Lindblad',
            }),
            'p2sim.doc'
          ),
        ],
      },
      {
        id: 'T4 · v4.37 Sandbox & Overnight Sidecar',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'U1 Sandbox + DeskPresence 00:30',
        scope:
          'SHIPPED: Remote PhysProof v4.36->v4.37.0 audit (20/20 zero-Mathlib PASS, 4/4 TauCeti PR slices ready) + DeskPresence-gated 00:30 overnight sidecar on V:.',
        actions: [
          makeBtn('overnight_sidecar.py', 'btn btn-xs', () =>
            opts.onOpenSource?.('campaigns/overnight_sidecar.py', { repo: 'forge', title: 'campaigns/overnight_sidecar.py' }),
            'eng.btn.source'
          ),
        ],
      },
      {
        id: 'T5 · 568-Obs FP64 & 4 MEASUREMENT CERTS (#105–#108)',
        tier: TRUST_TIERS.CLASS_C_EMPIRICAL,
        pool: 'U1 Strict FP64 (<0.15 CU)',
        scope:
          'SHIPPED: 568-obs smelli + CLASS C4 (2.51e8x FP32 breakdown proved, Delta N_eff<=0.2973, 4/4 mutants, heavy Z\' HOLD) + 4 Pure-CIC₀ certificates on published measurements (E3) live on R2 (#105 Landauer, #106 AlphaRecoil, #107 Neutrino, #108 Storz Bell).',
        actions: [
          makeBtn('VERIFY #108', 'btn btn-xs btn-verify', () => opts.onVerifyProof?.('storz_superconducting_bell_e4')),
          makeBtn('PHASE 2 DOC', 'btn btn-xs', () =>
            opts.onOpenSource?.('docs/research/lane2_phase2_fp64_class_smelli_and_v437_receipt.md', {
              repo: 'forge',
              title: 'Lane 2 Phase 2: 568-Obs FP64 smelli + CLASS & v4.37 Audit',
            }),
            'eng.btn.receipt'
          ),
        ],
      },
      {
        id: 'T6 · SOC-012 & Stage-3 CEGIS ROM',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'physproof-system v4.37.0 (3/3 CI)',
        scope:
          'SHIPPED (e687e89): Wired SOC-012 pp_ct_mul_ctrl timing invariance into SocCore.lean + spliced CEGIS p61_mul (-23.5%) & wc_mac_block_p61 (-62.5%) into SuperoptRomSplice.lean (-31.0% whole Stage-3 ROM).',
        actions: [
          makeBtn('SocCore.lean', 'btn btn-xs', () =>
            opts.onOpenSource?.('silicon/PhysProofSoC/SocCore.lean', { repo: 'system', title: 'PhysProofSoC.SocCore' }),
            'eng.btn.source'
          ),
          makeBtn('SuperoptRomSplice', 'btn btn-xs', () =>
            opts.onOpenSource?.('os/PhysProofOS/SuperoptRomSplice.lean', { repo: 'system', title: 'PhysProofOS.SuperoptRomSplice' }),
            'eng.btn.source'
          ),
        ],
      },
    ];

    appendTierGroups(tbody, tracks, 4, (row) => {
      const tr = el('tr');
      const tdAct = el('td');
      const actWrap = el('div', 'eng-cell-acts');
      actWrap.append(...row.actions);
      tdAct.append(actWrap);
      tr.append(el('td', 'eng-key', row.id), el('td', 'eng-wrap-td', row.pool), el('td', 'eng-wrap-td', row.scope), tdAct);
      return tr;
    });

    const actions = el('div', 'eng-btn-row');
    actions.append(
      makeBtn('READ DR-20261217-28F2 RESEARCH', 'btn btn-xs btn-verify', () =>
        opts.onOpenSource?.('docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md', {
          repo: 'forge',
          title: 'DR-20261217-28F2',
        }),
        'soc.btn.dr28f2'
      ),
      makeBtn('READ MASTER IMPLEMENTATION PLAN', 'btn btn-xs', () =>
        opts.onOpenSource?.('docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md', {
          repo: 'forge',
          title: 'Tri-Ultra & Verified Metal Master Plan',
        }),
        'rv.btn.blueprint'
      ),
      makeBtn('INSPECT PhysProofSoC/Lrat0.lean (CIC₀)', 'btn btn-xs', () =>
        opts.onOpenSource?.('silicon/PhysProofSoC/Lrat0.lean', { repo: 'system', title: 'PhysProofSoC.Lrat0' }),
        'soc.btn.lrat0_lean'
      ),
      makeBtn('OPEN #SOC BARE-METAL LAB →', 'btn btn-xs btn-verify', () => { location.hash = '#soc'; }, 'eng.link.metal'),
      makeExtLink('PHYSPROOF-SYSTEM/METAL ↗', 'https://github.com/mischa-thisness/physproof-system/tree/main/metal', 'btn btn-xs', 'eng.link.metal_gh')
    );
    card.append(actions);
    return card;
  }

  async function loadStatusFiles() {
    const json = (res) => (res.ok ? res.json() : null);
    const [archive, builds, metal, sim, bench] = await Promise.all([
      fetch('/?log=archive', { credentials: 'same-origin' }).then(json).catch(() => null),
      fetch('/?log=builds&room=engine', { credentials: 'same-origin' }).then(json).catch(() => null),
      import(assetUrl('./metal_status.js')).then((m) => m.loadMetalStatus()).catch(() => null),
      fetch('/forge-status.json', { credentials: 'same-origin' }).then(json).then(summarizeSimMemory).catch(() => null),
      fetch('/bench-v1.json', { credentials: 'same-origin' }).then(json).then(summarizeBenchArena).catch(() => null),
    ]);
    Object.assign(state, { archive, inFlightRuns: Array.isArray(builds?.runs) ? builds.runs : null, metal, sim, bench });
  }

  async function fetchLiveData() {
    state.sourceMode = 'loading';
    state.errorMsg = '';
    render();

    const [binRes, liveHistRes] = await Promise.allSettled([
      fetch('/engine.bin', { credentials: 'same-origin' }),
      fetch('/?log=live&room=engine&limit=12', { credentials: 'same-origin' }),
      loadStatusFiles(),
    ]);

    if (liveHistRes.status === 'fulfilled' && liveHistRes.value.ok) {
      try {
        const lJson = await liveHistRes.value.json();
        const evs = Array.isArray(lJson?.events) ? lJson.events : [];
        for (const ev of evs) pushLivePulse(ev);
      } catch {}
    }

    if (binRes.status !== 'fulfilled') {
      state.sourceMode = 'error';
      state.errorMsg = `Network error fetching /engine.bin: ${binRes.reason?.message || binRes.reason}`;
      render();
      return;
    }

    const res = binRes.value;
    if (res.status === 404) {
      state.sourceMode = 'awaiting';
      state.parsed = null;
      state.chainStatus = null;
      state.attestation = inspectAttestationHeaders(res.headers);
      render();
      return;
    }

    if (!res.ok) {
      state.sourceMode = 'error';
      state.errorMsg = `/engine.bin returned HTTP ${res.status}`;
      render();
      return;
    }

    try {
      const buf = await res.arrayBuffer();
      const parsed = parsePpleIndex(buf);
      const chainStatus = await verifyHashChain(parsed.episodes, parsed.header.chainTipSha256);
      state.sourceMode = 'r2';
      state.parsed = parsed;
      state.chainStatus = chainStatus;
      state.attestation = inspectAttestationHeaders(res.headers);
      state.shardsByEpoch.clear();
      state.selectedEpochId = null;
      state.selectedCellId = null;
    } catch (err) {
      state.sourceMode = 'error';
      state.errorMsg = err?.message || String(err);
    }
    render();
  }

  async function loadEpochShard(epochId) {
    state.selectedEpochId = epochId;
    const existing = state.shardsByEpoch.get(epochId);
    if (existing && (existing.status === 'ready' || existing.status === 'loading')) {
      render();
      rootEl.querySelector('#eng-shard-card')?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (state.sourceMode === 'local') {
      state.shardsByEpoch.set(epochId, {
        status: 'awaiting',
        error: `Local inspection mode: drop engine-nodes-${epochId}.bin via INSPECT LOCAL .BIN to view shard nodes.`,
      });
      render();
      rootEl.querySelector('#eng-shard-card')?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    const pending = { status: 'loading' };
    state.shardsByEpoch.set(epochId, pending);
    // A local index or a refresh drops the pending entry; what arrives after that belongs to the old index.
    const dropped = () => state.shardsByEpoch.get(epochId) !== pending;
    render();

    try {
      const url = `/engine-nodes-${Number(epochId)}.bin`;
      const res = await fetch(url, { credentials: 'same-origin' });
      if (dropped()) return;
      if (res.status === 404) {
        state.shardsByEpoch.set(epochId, {
          status: 'awaiting',
          error: `Shard ${url} not yet published (404 awaiting_attested_pple_v1).`,
        });
      } else if (!res.ok) {
        state.shardsByEpoch.set(epochId, {
          status: 'error',
          error: `Shard ${url} returned HTTP ${res.status}.`,
        });
      } else {
        const buf = await res.arrayBuffer();
        if (dropped()) return;
        const shard = parsePpleShard(buf);
        state.shardsByEpoch.set(epochId, {
          status: 'ready',
          data: shard,
          attestation: inspectAttestationHeaders(res.headers),
        });
      }
    } catch (err) {
      if (dropped()) return;
      state.shardsByEpoch.set(epochId, {
        status: 'error',
        error: err?.message || String(err),
      });
    }
    render();
    rootEl.querySelector('#eng-shard-card')?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }

  async function handleLocalFile(file) {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const u8 = new Uint8Array(buf);
      if (u8.byteLength < HEADER_BYTES + 4) {
        throw ppleError(1, 'File smaller than 68-byte minimum PPLE v1 binary');
      }
      const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      const kind = dv.getUint16(6, true);
      if (kind === PPLE_KIND_SHARD) {
        const shard = parsePpleShard(buf);
        state.shardsByEpoch.set(shard.header.epochId, {
          status: 'ready',
          data: shard,
          attestation: { source: 'local-ram', hasEd25519Header: false, ed25519Sig: '', etag: file.name },
        });
        state.selectedEpochId = shard.header.epochId;
        state.errorMsg = '';
      } else {
        const parsed = parsePpleIndex(buf);
        const chainStatus = await verifyHashChain(parsed.episodes, parsed.header.chainTipSha256);
        state.sourceMode = 'local';
        state.parsed = parsed;
        state.chainStatus = chainStatus;
        state.attestation = { source: 'local-ram', hasEd25519Header: false, ed25519Sig: '', etag: file.name };
        // Shards from R2 belong to the published index, not to this file. Shards opened from disk stay.
        for (const [id, shard] of state.shardsByEpoch) {
          if (shard.attestation?.source !== 'local-ram') state.shardsByEpoch.delete(id);
        }
        if (!state.shardsByEpoch.has(state.selectedEpochId)) state.selectedEpochId = null;
        state.selectedCellId = null;
        state.errorMsg = '';
      }
    } catch (err) {
      state.errorMsg = `Local PPLE inspection failed: ${err?.message || err}`;
    }
    render();
  }

  function render() {
    // Every change draws the whole view again, so the focused control is found again by its place among the same labels.
    const label = (n) => n.getAttribute('aria-label') || n.textContent;
    const controls = () => [...rootEl.querySelectorAll('button,a,[role="button"]')];
    const active = rootEl.contains(document.activeElement) ? document.activeElement : null;
    const place = active && controls().filter((n) => label(n) === label(active)).indexOf(active);
    const { scrollTop } = rootEl;
    drawView();
    labelCells(rootEl);
    if (active) controls().filter((n) => label(n) === label(active))[Math.max(0, place)]?.focus({ preventScroll: true });
    rootEl.scrollTop = scrollTop;
  }

  function zone(text, tier, tipKey) {
    return el('h2', `eng-zone ${tier}`, text, tipKey);
  }

  function drawView() {
    rootEl.textContent = '';

    // 1. Toolbar
    const bar = el('div', 'eng-toolbar');
    const tbL = el('div', 'eng-tb-left');
    tbL.append(el('h2', 'eng-tb-title', 'PROOF SEARCH ENGINE · PPLE v1', 'eng.tb.title'));

    if (state.sourceMode === 'r2' && state.parsed) {
      const chainOk = state.chainStatus?.ok;
      tbL.append(
        el(
          'span',
          chainOk ? 'pill eng-tier-a' : 'pill eng-tier-c',
          chainOk
            ? `ATTESTED R2 · CRC32 OK · CHAIN OK (${state.parsed.header.episodeCount} EP)`
            : 'R2 INDEX · CHAIN CHECK PENDING/MISMATCH',
          'eng.tb.mode'
        )
      );
    } else if (state.sourceMode === 'local' && state.parsed) {
      tbL.append(
        el(
          'span',
          'pill eng-tier-c',
          `LOCAL RAM INSPECTION · NOT EDGE-ATTESTED (${state.parsed.header.episodeCount} EP)`,
          'eng.tb.mode'
        )
      );
    } else if (state.sourceMode === 'awaiting') {
      tbL.append(el('span', 'pill eng-tier-live', 'AWAITING FIRST ATTESTED engine.bin', 'eng.tb.mode'));
    } else if (state.sourceMode === 'loading') {
      tbL.append(el('span', 'pill pill-muted', 'LOADING /engine.bin…', 'eng.tb.mode'));
    } else {
      tbL.append(el('span', 'pill eng-tier-fail', 'ENGINE ERROR', 'eng.tb.mode'));
    }

    const tbR = el('div', 'eng-tb-right');
    const fileIn = el('input', 'sr-only');
    fileIn.type = 'file';
    fileIn.accept = '.bin,application/octet-stream';
    fileIn.addEventListener('change', () => {
      const f = fileIn.files?.[0];
      if (f) handleLocalFile(f);
      fileIn.value = '';
    });

    const inspectBtn = makeBtn('INSPECT LOCAL .BIN', 'btn btn-xs', () => fileIn.click(), 'eng.tb.local');
    const refreshBtn = makeBtn('REFRESH', 'btn btn-xs', () => fetchLiveData(), 'eng.tb.refresh');
    const lratVerifyBtn = makeBtn(
      'VERIFY LRAT0 WASM',
      'btn btn-xs btn-verify',
      () => opts.onVerifyProof?.('soc_lrat0_stage0_cic0'),
      '',
      'PhysProofSoC.Lrat0 · 289 decls · 0 axioms'
    );
    const allProofsBtn = makeBtn('VERIFY KERNEL', 'btn btn-xs', () => opts.onVerifyProof?.(), 'eng.tb.kernel');

    tbR.append(fileIn, inspectBtn, refreshBtn, lratVerifyBtn, allProofsBtn);
    bar.append(tbL, tbR);
    rootEl.append(bar);

    if (state.errorMsg) {
      const errBox = el('div', 'eng-firewall-box');
      errBox.append(el('div', 'eng-err-msg', state.errorMsg));
      rootEl.append(errBox);
    }

    rootEl.append(buildTrustLegendCard(state.parsed?.episodes));

    // 6. Calm, honest pre-attestation empty state (zero fabricated data!)
    if (state.sourceMode === 'awaiting' && !state.parsed) {
      const card = el('section', 'eng-card');
      const hdr = el('div', 'eng-card-hdr');
      hdr.append(
        el('h3', 'eng-card-title', '/engine.bin · 404 awaiting_attested_pple_v1', 'eng.pre.hdr'),
        el('span', TRUST_TIERS.UNVERIFIED_IN_FLIGHT.badgeClass, TRUST_TIERS.UNVERIFIED_IN_FLIGHT.label, 'eng.tier.live')
      );
      card.append(hdr);

      const note = el(
        'div',
        'eng-firewall-box',
        'Awaiting first air-gapped engine-attest Ed25519-signed engine.bin on R2. ' +
          'Admission: edge.wasm::validate_pple = 0 ∧ WebCrypto Ed25519 verify; no build job holds the key.'
      );
      card.append(note);

      const kv = el('div', 'eng-kv-grid');
      addKv(kv, 'BINARY ENDPOINT', '/engine.bin (rolling index, kind=0) · /engine-nodes-<epoch>.bin (lazy shards, kind=1)', '', 'eng.pre.endpoint');
      addKv(kv, 'ATTESTATION GATE', 'GitHub Actions Environment engine-attest (0 Lean binaries) + Ed25519 + edge.wasm', '', 'eng.pre.gate');
      const sealed = state.archive?.manifests?.live_engine;
      addKv(
        kv,
        'R2 LIVE ENGINE ARCHIVE',
        !state.archive
          ? 'The archive list could not be read'
          : sealed
          ? `${sealed.total_archived_events ?? sealed.total_events ?? '—'} events · ${sealed.chunks?.length ?? sealed.chunk_count ?? '—'} SHA-256 chunks`
          : 'No archived room=engine chunks sealed yet',
        '',
        'eng.pre.archive'
      );
      addKv(
        kv,
        'VOLATILE room=engine RUNS',
        !state.inFlightRuns
          ? 'The list of runs could not be read'
          : state.inFlightRuns.length
          ? `${state.inFlightRuns.length} run(s) reported (UNVERIFIED IN-FLIGHT)`
          : '0 active in-flight runs',
        '',
        'eng.pre.runs'
      );
      card.append(kv);

      if (state.inFlightRuns?.length) {
        card.append(el('div', 'eng-sub-hdr', 'VOLATILE room=engine TELEMETRY (UNVERIFIED IN-FLIGHT)', 'eng.pulse.hdr'));
        const tbody = appendTable(card, ['RUN ID', 'TRUST TIER', 'STATUS', 'HOST', 'UPDATED'], (h) => (h === 'STATUS' ? 'eng.th.run_status' : ''));
        for (const run of state.inFlightRuns.slice(0, 20)) {
          const tr = el('tr');
          const tier = classifyTrustTier({ ...run, inFlight: true });
          const tdTier = el('td', 'eng-nowrap');
          tdTier.append(el('span', tier.badgeClass, tier.label));
          const hostLbl =
            run.cpu_model ||
            run.runtime_tier ||
            (typeof run.host === 'string' ? run.host : run.host?.cpu_model || run.host?.provider) ||
            '—';
          tr.append(
            el('td', 'eng-mono', run.run_id || run.id || '—'),
            tdTier,
            el('td', 'eng-nowrap', run.status || 'in_flight'),
            el('td', 'eng-wrap-td', hostLbl),
            el('td', 'eng-mono', fmtTime(run.updated_at || run.updated_ms || run.ts_ms || 0))
          );
          tbody.append(tr);
        }
      }

      rootEl.append(card);
    }

    // 7. Parsed PPLE v1 Index View (R2 attested or local RAM inspection)
    if (state.parsed) {
      const { header, episodes, cells, totalCu } = state.parsed;
      const counts = { classA: 0, classC: 0, inFlight: 0 };
      for (const ep of episodes) {
        if (ep.trustTier.id === TRUST_TIERS.CLASS_A_KERNEL.id) counts.classA++;
        else if (ep.trustTier.id === TRUST_TIERS.CLASS_C_EMPIRICAL.id) counts.classC++;
        else counts.inFlight++;
      }

      // KPI & Attestation Card
      const kpiCard = el('section', 'eng-card');
      const kpiHdr = el('div', 'eng-card-hdr');
      kpiHdr.append(
        el('h3', 'eng-card-title', 'INDEX INTEGRITY · PPLE v1', 'eng.pple.hdr'),
        el(
          'span',
          state.chainStatus?.ok ? 'pill eng-tier-a' : 'pill eng-tier-c',
          `CRC32 0x${header.crc32Hex} · CHAIN ${state.chainStatus?.ok ? 'VERIFIED' : state.chainStatus?.reason || 'UNCHECKED'}`,
          'eng.pple.crc'
        )
      );
      kpiCard.append(kpiHdr);

      const kv = el('div', 'eng-kv-grid');
      const sig = state.attestation?.ed25519Sig;
      addKv(kv, 'ED25519 SIGNATURE', sig ? hashBtn(sig, 0, 'eng.pple.attest') : `none · source ${state.attestation?.source || 'r2'}`, '', 'eng.pple.attest');
      addKv(kv, 'CHAIN TIP SHA-256', hashBtn(header.chainTipSha256, 0, 'eng.pple.tip'), '', 'eng.pple.tip');
      addKv(kv, 'CHAIN', 'cᵢ₊₁ = SHA256(cᵢ ‖ commitᵢ) · c₀ = 0²⁵⁶', '', 'eng.pple.crc');
      addKv(kv, 'INDEX', `${fmtInt(header.byteLength)} B · ${fmtInt(episodes.length)} EP · ${fmtInt(cells.length)} CELLS · ${totalCu.toFixed(4)} CU`, '', 'eng.pple.size');
      addKv(kv, 'SOURCE · ETAG', `${state.attestation?.source || 'r2'} · ${state.attestation?.etag || '—'}`, '', 'eng.pple.source');
      kpiCard.append(kv);
      rootEl.append(kpiCard);

      // MAP-Elites Archive Cell Grid (zero badge overflow)
      const mapCard = el('section', 'eng-card');
      const mapHdr = el('div', 'eng-card-hdr');
      mapHdr.append(
        el('h3', 'eng-card-title', `MAP-ELITES ARCHIVE · ${cells.length} CELLS`, 'eng.map.hdr'),
        el('span', 'pill pill-muted', state.selectedCellId !== null ? `FILTERED CELL #${state.selectedCellId} · CLICK TO CLEAR` : 'CLICK CELL TO FILTER WINNING EPISODE', 'eng.map.pill')
      );
      mapCard.append(mapHdr);

      if (!cells.length) {
        mapCard.append(el('div', 'eng-hint', 'No MAP-Elites cells populated in this PPLE v1 index.'));
      } else {
        const plots = el('div', 'eng-plots');
        const selectCell = (id) => { state.selectedCellId = state.selectedCellId === id ? null : id; render(); };
        const tierOf = (cell) => episodes[cell.bestEpisodeIdx]?.trustTier ?? TRUST_TIERS.UNVERIFIED_IN_FLIGHT;
        const byEpoch = new Map();
        for (const ep of episodes) {
          if (!byEpoch.has(ep.epochId)) byEpoch.set(ep.epochId, [0, 0, 0]);
          byEpoch.get(ep.epochId)[TIER_ORDER.indexOf(ep.trustTier)]++;
        }
        const perEpoch = [...byEpoch].sort((x, y) => x[0] - y[0]);
        plots.append(
          buildScatter({
            title: 'FITNESS × NOVELTY · CELL WINNERS',
            tipKey: 'eng.map.plot',
            xLabel: 'novelty [1]',
            yLabel: 'fitness [1]',
            selectedId: state.selectedCellId,
            onSelect: selectCell,
            points: cells.map((cell) => ({
              id: cell.cellId,
              x: cell.noveltyScore,
              y: cell.fitnessScore,
              tone: toneOf(tierOf(cell)),
              text: `#${cell.cellId} ${cell.label} · ${tierOf(cell).shortLabel} · fitness ${cell.fitnessScore.toFixed(3)} · novelty ${cell.noveltyScore.toFixed(3)}`,
            })),
          }),
          buildBars({
            title: 'EPISODES PER EPOCH · A | C | IN-FLIGHT',
            tipKey: 'eng.ep.plot',
            xLabel: 'episodes [count]',
            ticks: axisTicks(Math.max(...perEpoch.map(([, n]) => n[0] + n[1] + n[2])), true),
            rows: perEpoch.map(([id, n]) => ({
              label: `E${id}`,
              segs: [[n[0], 'pure'], [n[1], 'sorry'], [n[2], 'live']],
              read: n.join(' | '),
              tip: 'eng.ep.nodes',
              onClick: () => loadEpochShard(id),
            })),
          })
        );
        mapCard.append(plots);
        const grid = el('div', 'eng-map-grid');
        for (const cell of cells) {
          const bestEp = episodes[cell.bestEpisodeIdx];
          const tier = bestEp ? bestEp.trustTier : TRUST_TIERS.UNVERIFIED_IN_FLIGHT;
          const btn = el(
            'button',
            `eng-map-card ${tier.accentClass}${state.selectedCellId === cell.cellId ? ' is-selected' : ''}`,
            null,
            'eng.map.cell'
          );
          btn.type = 'button';
          btn.addEventListener('click', () => {
            state.selectedCellId = state.selectedCellId === cell.cellId ? null : cell.cellId;
            render();
          });
          const top = el('div', 'eng-map-top');
          top.append(
            el('span', 'eng-map-lbl', `#${cell.cellId} · ${cell.label}`),
            el('span', tier.badgeClass, tier.shortLabel)
          );
          const meta1 = el(
            'div',
            'eng-map-meta',
            `fit ${cell.fitnessScore.toFixed(3)} · nov ${cell.noveltyScore.toFixed(3)} · ${formatLayerMask(cell.layerMask)}`
          );
          const meta2 = el(
            'div',
            'eng-map-meta',
            `best ep #${bestEp?.episodeId ?? cell.bestEpisodeIdx} · ${fmtTime(cell.updatedMs)}`
          );
          btn.append(top, meta1, meta2);
          grid.append(btn);
        }
        mapCard.append(grid);
      }
      rootEl.append(mapCard);

      // Episode Hash-Chain Ledger Table
      const epCard = el('section', 'eng-card');
      const epHdr = el('div', 'eng-card-hdr');
      epHdr.append(el('h3', 'eng-card-title', 'EPISODES · SHA-256 CHAIN', 'eng.ep.hdr'));

      const filterBar = el('div', 'eng-btn-row');
      for (const [fKey, fLabel, fTip] of [
        ['all', `ALL (${episodes.length})`, 'eng.filter.all'],
        [TRUST_TIERS.CLASS_A_KERNEL.id, `CLASS A KERNEL (${counts.classA})`, 'eng.tier.a'],
        [TRUST_TIERS.CLASS_C_EMPIRICAL.id, `CLASS C EMPIRICAL (${counts.classC})`, 'eng.tier.c'],
        [TRUST_TIERS.UNVERIFIED_IN_FLIGHT.id, `IN-FLIGHT (${counts.inFlight})`, 'eng.tier.live'],
      ]) {
        filterBar.append(
          makeBtn(fLabel, `btn btn-xs${state.tierFilter === fKey ? ' active' : ''}`, () => {
            state.tierFilter = fKey;
            render();
          }, fTip)
        );
      }
      epHdr.append(filterBar);
      epCard.append(epHdr);

      const cellFilterEpIdx =
        state.selectedCellId !== null
          ? cells.find((c) => c.cellId === state.selectedCellId)?.bestEpisodeIdx ?? null
          : null;

      const visibleEps = episodes.filter((ep) => {
        if (state.tierFilter !== 'all' && ep.trustTier.id !== state.tierFilter) return false;
        if (cellFilterEpIdx !== null && ep.index !== cellFilterEpIdx) return false;
        return true;
      });

      if (!visibleEps.length) {
        epCard.append(el('div', 'eng-hint', 'No episodes match the active epistemic filter.'));
      } else {
        const [sortCol, sortDir] = state.epSort;
        const tbody = appendTable(epCard, Object.keys(EP_COLS), (h) => EP_COLS[h][1]);
        for (const th of tbody.parentNode.querySelectorAll('thead th')) {
          const name = th.textContent;
          if (!EP_COLS[name][0]) continue;
          th.setAttribute('aria-sort', name === sortCol ? (sortDir > 0 ? 'ascending' : 'descending') : 'none');
          th.replaceChildren(makeBtn(name, 'eng-sort', () => {
            state.epSort = [name, name === sortCol ? -sortDir : 1];
            render();
          }, EP_COLS[name][1]));
        }
        const keyOf = EP_COLS[sortCol][0];
        const sorted = [...visibleEps].sort((x, y) => {
          const [p, q] = [keyOf(x), keyOf(y)];
          return (p < q ? -1 : p > q ? 1 : x.index - y.index) * sortDir;
        });
        appendTierGroups(tbody, sorted, Object.keys(EP_COLS).length, (ep) => {
          const tr = el('tr', `eng-ep${state.selectedEpochId === ep.epochId ? ' selected' : ''}`);

          const tdTarget = el('td', 'eng-wrap-td');
          const resolvedMod = resolveEngineTargetModule(ep.target);
          if (resolvedMod.startsWith('PhysProof.') && typeof opts.onOpenInIndex === 'function') {
            const targetRow = el('div', 'eng-cell-acts');
            const linkBtn = makeBtn(resolvedMod, 'ctrl-proof-src-btn', () => opts.onOpenInIndex(resolvedMod));
            linkBtn.dataset.leanMod = resolvedMod;
            targetRow.append(linkBtn);
            if (typeof opts.onOpenSource === 'function') {
              targetRow.append(makeBtn('LEAN', 'eng-link', () => opts.onOpenSource(resolvedMod), 'eng.btn.source'));
            }
            tdTarget.append(targetRow);
          } else {
            tdTarget.textContent = ep.target;
          }

          const flagStr =
            `${ep.flags.verifiedPass ? 'V' : '·'}${ep.flags.nanodaOk ? 'N' : '·'}${ep.flags.hygieneOk ? 'H' : '·'} · L${ep.flags.layer}`;
          const cell = (node, cls = '') => { const td = el('td', cls); td.append(node); return td; };
          tr.append(
            el('td', 'r eng-key', `#${ep.episodeId}`),
            el('td', 'eng-mono', fmtTime(ep.timestampMs)),
            tdTarget,
            el('td', 'eng-mono', flagStr),
            el('td', 'r eng-mono', ep.cuConsumed.toFixed(4)),
            cell(hashBtn(ep.commitOrPinSha256, 16, 'eng.th.commit')),
            cell(hashBtn(ep.prevEpisodeSha256, 16, 'eng.th.prev')),
            cell(makeBtn(`E${ep.epochId}`, 'eng-link', () => loadEpochShard(ep.epochId), 'eng.ep.nodes'), 'r')
          );
          return tr;
        });
      }
      rootEl.append(epCard);
    }

    // 8. On-Demand Lazy Epoch Node-Shard Drill-Down Card
    if (state.selectedEpochId !== null) {
      const shardEntry = state.shardsByEpoch.get(state.selectedEpochId);
      const shardCard = el('section', 'eng-card');
      shardCard.id = 'eng-shard-card';
      const sHdr = el('div', 'eng-card-hdr');
      sHdr.append(
        el('h3', 'eng-card-title', `NODE SHARD · engine-nodes-${state.selectedEpochId}.bin`, 'eng.shard.hdr'),
        el(
          'span',
          shardEntry?.status === 'ready' ? 'pill eng-tier-a' : 'pill pill-muted',
          shardEntry?.status === 'ready'
            ? `${shardEntry.data.header.nodeCount} NODES · CRC32 0x${shardEntry.data.header.crc32Hex}`
            : (shardEntry?.status || 'IDLE').toUpperCase(),
          'eng.shard.status'
        )
      );
      shardCard.append(sHdr);

      if (shardEntry?.status === 'loading') {
        shardCard.append(el('div', 'eng-hint', `Fetching /engine-nodes-${state.selectedEpochId}.bin on demand…`));
      } else if (shardEntry?.status === 'awaiting' || shardEntry?.status === 'error') {
        shardCard.append(el('div', 'eng-firewall-box', shardEntry.error));
      } else if (shardEntry?.status === 'ready') {
        const { header, nodes } = shardEntry.data;
        shardCard.append(
          el(
            'div',
            'eng-hint',
            `Shard SHA-256: ${header.shardSha256} · ${header.byteLength.toLocaleString()} B`
          )
        );
        const tbody = appendTable(shardCard, ['NODE', 'PARENT', 'EPISODE', 'SUMMARY', 'SCORE', 'ELAPSED', 'FLAGS', 'DIGEST']);
        for (const nd of nodes) {
          const tr = el('tr');
          tr.append(
            el('td', 'r eng-mono', `#${nd.nodeId}`),
            el('td', 'r eng-mono', nd.isRoot ? 'ROOT' : `#${nd.parentNodeId}`),
            el('td', 'r eng-mono', `#${nd.episodeId}`),
            el('td', 'eng-wrap-td', nd.summary),
            el('td', 'r eng-mono', nd.score.toFixed(3)),
            el('td', 'r eng-mono', `${nd.elapsedMs} ms`),
            el('td', 'eng-mono', `0x${nd.statusFlags.toString(16)}`),
            el('td', 'eng-mono', fmtShortHex(nd.digestPrefix, 12))
          );
          tbody.append(tr);
        }
      }
      rootEl.append(shardCard);
    }


    rootEl.append(zone('CLASS A · KERNEL', 'eng-b-a', 'eng.zone.a'));
    // 2C. Vertical Proof Ray & 1-Click Full-Stack CPU Verifier
    if (state.verticalRayMod?.buildVerticalProofRayCard) {
      rootEl.append(
        state.verticalRayMod.buildVerticalProofRayCard({
          activeRayId: state.activeRayId,
          rayRuns: state.rayRuns,
          onSelectRay: (id) => {
            state.activeRayId = id;
            render();
          },
          onRunRay: (ray) => {
            state.verticalRayMod.executeVerticalProofRay(ray, {
              verifyLratFn: () =>
                state.lratWasm
                  ? verifyWithStage0LratWasm(
                      state.lratWasm,
                      new Uint8Array(STAGE0_VCG_CANONICAL_CNF_BYTES),
                      new Uint8Array(STAGE0_VCG_CANONICAL_CNF_BYTES),
                      new Uint8Array(STAGE0_VCG_CANONICAL_LRAT_BYTES),
                      6
                    )
                  : null,
              onProgress: (snap) => {
                state.rayRuns.set(ray.id, snap);
                render();
              },
            });
          },
          onVerifySingle: (key) => opts.onVerifyProof?.(key),
          onCopyReceiptSvg: (spec, btn) => loadReceiptCardMod().then((m) => m.copyReceiptSvg(spec, btn)).catch(() => {}),
          onCopyReceiptMd: (spec, btn) => loadReceiptCardMod().then((m) => m.copyReceiptMarkdown(spec, btn)).catch(() => {}),
        })
      );
    }

    // 3. Interactive Pure-CIC_0 Proved Function Workbench (PhysProofSoC.Lrat0)
    rootEl.append(buildProvedFunctionWorkbenchCard());

    // 4. Panels that hold proved and tested parts side by side, each marked by its own tier
    rootEl.append(zone('GATES + METAL · MIXED TIERS', '', 'eng.zone.metal'));
    rootEl.append(buildLiveGateStepperCard(), buildVerifiedMetalProgressCard());

    // 4A. Strictly Lazy PP-0260 Deterministic Neural Compute & <2,500-SLOC PCC Gate Workbench
    rootEl.append(neuralGateHost);
    neuralGateCtrl?.refresh?.();

    // 4B. Live Phase-2 Q4.11 .pcbm Interactive Physics & Disturbance Simulator (persistent host)
    rootEl.append(phase2SimHost);

    rootEl.append(zone('CLASS C · TRIALS', 'eng-b-c', 'eng.zone.c'));
    // 5. Self-Improvement Memory (ForgeSIM & SystemSIM — Strictly Amber Class C Quarantine)
    rootEl.append(buildSimMemoryCard());

    // 5A. PhysProof-Bench — Live Anti-Goodhart 3-Axis AI-for-Physics Arena (#eng-bench-arena-card)
    rootEl.append(buildBenchArenaCard());

    rootEl.append(zone('RECORD', '', 'eng.zone.record'));
    // 5B. Tri-Ultra + PT Protopia Fleet Arbiter & 6-Track Matrix
    rootEl.append(buildTriUltraFleetMatrixCard());

  }

  loadStage0LratWasm();
  initLazySubmodules();
  connectEngineLiveWs();
  await fetchLiveData();
  return {
    refresh: fetchLiveData,
    loadEpochShard,
    getState: () => state,
    setPaused: (nextPaused) => {
      const reopened = paused && !nextPaused;
      paused = Boolean(nextPaused);
      if (reopened && [state.archive, state.inFlightRuns, state.metal, state.sim, state.bench].includes(null)) loadStatusFiles().then(render);
      phase2SimCtrl?.setPaused?.(paused);
    },
    destroy: () => {
      wsClosedByDestroy = true;
      if (wsRetryTimer) clearTimeout(wsRetryTimer);
      if (engineWs) { try { engineWs.close(); } catch {} engineWs = null; }
      if (neuralGateCtrl?.destroy) neuralGateCtrl.destroy();
      if (phase2SimCtrl?.destroy) phase2SimCtrl.destroy();
    },
  };
}
