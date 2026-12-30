// The Stage-0 proof gate in JavaScript: the packed wire format, a mirror of `silicon/PhysProofSoC/Lrat0.lean` (proof #103)
// and the call into /stage0_lrat.wasm, the compiled Rust gate. No DOM. Used by stage0_ui.js (#soc) and stack_ray.js (STACK).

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

export function cnfEq0(f1, f2) {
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

export function fmtClause(c) {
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

const ASSET_V = (() => { try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; } })();

let gateP = null;
/** The compiled gate: { exports, bytes }. A failed load isn't kept, so the next call tries again. */
export function loadStage0Gate() {
  return (gateP ||= fetch(`/stage0_lrat.wasm${ASSET_V ? `?v=${encodeURIComponent(ASSET_V)}` : ''}`)
    .then((res) => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.arrayBuffer(); })
    .then(async (buf) => ({ exports: (await WebAssembly.instantiate(buf)).instance.exports, bytes: buf.byteLength }))
    .catch((err) => { gateP = null; throw err; }));
}
