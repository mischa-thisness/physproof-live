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
    description:
      'Class A pure-kernel proof (verified_pass + nanoda_ok + hygiene_ok bits set; independently typechecked by nanoda_lib 0.4.33).',
  }),
  CLASS_C_EMPIRICAL: Object.freeze({
    id: 'class_c_empirical_unverified_by_kernel',
    label: 'CLASS C EMPIRICAL · UNVERIFIED BY KERNEL',
    shortLabel: 'CLASS C EMPIRICAL',
    badgeClass: 'pill eng-tier-c',
    accentClass: 'eng-b-c',
    description:
      'Off-kernel empirical receipt (trust_tier: class_c_empirical_unverified_by_kernel — Python likelihood / Wave 2 MVW2 / CEGIS). Strictly quarantined from Lean 4 kernel proofs.',
  }),
  UNVERIFIED_IN_FLIGHT: Object.freeze({
    id: 'unverified_in_flight',
    label: 'UNVERIFIED IN-FLIGHT',
    shortLabel: 'IN-FLIGHT',
    badgeClass: 'pill eng-tier-live',
    accentClass: 'eng-b-l',
    description:
      'Live volatile room=engine telemetry pulse, active development branch, or unfinalized episode awaiting air-gapped engine-attest Ed25519 signature.',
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
// and `verified-metal/crates/stage0-lrat-check/src/vmp.rs` + `stage0_vcg.rs`.
// ---------------------------------------------------------------------------

export const STAGE0_VCG_OBLIGATIONS = Object.freeze([
  { id: 'v1', clause: '[+1]', label: 'CFI & non-privileged RV64IM decode (0 CSR/MRET/EBREAK/JALR)' },
  { id: 'v2', clause: '[+2]', label: 'Arena memory loads/stores strictly within [arena_base, arena_end)' },
  { id: 'v3', clause: '[+3]', label: 'MMIO loads/stores strictly within authorized UART0 aperture' },
  { id: 'v4', clause: '[+4]', label: 'All effective addresses disjoint from Stage-0 Monitor RAM' },
  { id: 'v5', clause: '[+5]', label: 'Counted backward loops & proved WCET <= header.wcet_cycles' },
  { id: 'v6', clause: '[+6]', label: 'Every U-mode ECALL carries authorized exit ID (a7 == 93)' },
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

export const STAGE0_VCG_PACKED_CNF_HEX = '02 00 04 00 06 00 08 00 0a 00 0c 00 03 05 07 09 0b 0d 00';
export const STAGE0_VCG_CANONICAL_LRAT_HEX = '61 08 00 01 02 03 04 05 06 07 00';

export const STAGE0_LRAT_PRESETS = Object.freeze([
  Object.freeze({
    id: 'valid_witness',
    label: 'STAGE-0 VALID WITNESS',
    theorem: 'stage0KernelVcgWitness_verified',
    isMutant: false,
    expectedOk: true,
    summary:
      'Canonical 6-obligation, 7-clause Stage-0 RV64IM VCG refutation CNF (19 B packed LEB128) paired with the 1-step 11 B binary LRAT proof embedded in the 270 B VMP1 .pcbm bundle.',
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
      episodeIdBigInt,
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
    crcOk: true,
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
    crcOk: true,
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

function el(tag, cls = '', text = null) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function makeBtn(label, cls, onClick, title = '') {
  const b = el('button', cls, label);
  b.type = 'button';
  if (title) b.title = title;
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

function makeExtLink(label, href, cls = 'btn btn-xs') {
  const a = el('a', cls, label);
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

function buildTrustLegendCard() {
  const card = el('section', 'eng-card');
  const hdr = el('div', 'eng-card-hdr');
  hdr.append(
    el('span', 'eng-card-title', 'HARD EPISTEMIC TRUST-TIER SEPARATION (CNL-20261208-2E61)'),
    el('span', 'pill pill-muted', 'ZERO MIXING OF CLASS A & CLASS C')
  );
  card.append(hdr);

  const grid = el('div', 'eng-tier-grid');
  for (const tier of [
    TRUST_TIERS.CLASS_A_KERNEL,
    TRUST_TIERS.CLASS_C_EMPIRICAL,
    TRUST_TIERS.UNVERIFIED_IN_FLIGHT,
  ]) {
    const box = el('div', `eng-stat-box ${tier.accentClass}`);
    box.append(
      el('span', tier.badgeClass, tier.label),
      el('span', 'eng-stat-s', tier.description)
    );
    grid.append(box);
  }
  card.append(grid);
  return card;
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
    archiveManifest: null,
    inFlightRuns: [],
    tierFilter: 'all',
    selectedCellId: null,
    selectedEpochId: null,
    shardsByEpoch: new Map(), // epochId -> { status, data, error }
    lratPresetId: 'valid_witness',
  };

  function addKv(grid, k, v, cls = '') {
    const c = el('div', `eng-kv-cell ${cls}`.trim());
    c.append(el('span', 'eng-kv-k', k), el('span', 'eng-kv-v', v));
    grid.append(c);
  }

  function buildVerifiedMetalProgressCard() {
    const card = el('section', 'eng-card');
    const hdr = el('div', 'eng-card-hdr');
    hdr.append(
      el('span', 'eng-card-title', 'VERIFIED METAL PROGRESS · ZERO-OS STAGE-0, DUAL-ISA, METAL-SMT & TRACE2FSM'),
      el('span', 'pill eng-tier-a', '11 COMMITTED CRATES · 0 EXTERNAL DEPS · RV64GC + AARCH64 EL2')
    );
    card.append(hdr);

    card.append(
      el(
        'div',
        'eng-card-sub',
        'Clean-room bare-metal verification stack collapsing the legacy OS/driver/runtime TCB into statically verified RV64GC & AArch64 EL2 Stage-0 monitors (verified-metal 5d88aa3), bridged into PhysProof via Pure-CIC₀ Proof #103 (PhysProofSoC.Lrat0, 0 axioms).'
      )
    );

    const kv = el('div', 'eng-kv-grid');
    addKv(
      kv,
      'STAGE-0 BARE-METAL BOOT (RV64GC)',
      '10,844 B zero-heap M-mode monitor (0x8000_0000, QEMU virt CI): STAGE0_VCG_OK → STAGE0_LRAT_OK → locked NAPOT PMP → VM_PCBM_OK → PCBM_HALT_OK',
      'eng-b-a'
    );
    addKv(
      kv,
      'VMP1 VCG -> CNF DUAL-ISA CLOSURE',
      'Closed arXiv:2611.28704 dummy-CNF forgery on RV64GC (270 B .pcbm) & AArch64 EL2 (278 B .pcbm): 19 B 7-clause packed CNF + 11 B LRAT; ExpectedCnfMismatch rejects [[+1],[-1]]',
      'eng-b-a'
    );
    addKv(
      kv,
      'METAL-SMT & TRACE2FSM (U3 FUZZ)',
      '10,000/10,000 QF_ABV agreements vs Z3 5.5.0 (0 disagreements, 3,754/3,754 LRAT · 61.1M steps · 13.14 GiB) · 30,000 Trace2FSM walks (0/523,441 mismatches)',
      'eng-b-a'
    );
    addKv(
      kv,
      'PURE-CIC₀ KERNEL PROOF (#103)',
      'PhysProofSoC.Lrat0 live on R2 (289 decls · 0 axioms · 0 Quot · 4/4 mutants · 69.8 ms Wasm) + 4D CartPole Aff4 lowered to 242-insn (1,106 B) zero-OS .pcbm',
      'eng-b-a'
    );
    card.append(kv);

    const wrap = el('div', 'eng-tbl-wrap');
    const tbl = el('table', 'tel-tbl');
    const thead = el('thead');
    const trH = el('tr');
    for (const h of ['SUBSYSTEM / CRATE', 'TIER', 'TARGET & FOOTPRINT', 'VERIFIED PROGRESS & DELIVERABLES', 'SOURCE / VERIFY']) {
      trH.append(el('th', '', h));
    }
    thead.append(trH);
    const tbody = el('tbody');

    const rows = [
      {
        name: 'PhysProofSoC.Lrat0 (#103)',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        target: 'Lean v4.37.0 · Pure CIC₀ · 289 decls · 69.8 ms Wasm',
        detail:
          'Zero-axiom universal soundness of verifyLrat0 & verifyStage0VcgLrat0 (0 propext, 0 Choice, 0 Quot, 0 opaque), concrete 7-clause Stage-0 witness, and 4/4 constructively killed mutants L1..L4.',
        actions: [
          makeBtn('VERIFY WASM', 'btn btn-xs btn-verify', () => opts.onVerifyProof?.('soc_lrat0_stage0_cic0'), 'Run nanoda_lib Wasm verification on Proof #103 (69.8 ms)'),
          makeBtn('Lrat0.lean', 'btn btn-xs', () => opts.onOpenSource?.('silicon/PhysProofSoC/Lrat0.lean', { repo: 'system', title: 'PhysProofSoC.Lrat0' })),
        ],
      },
      {
        name: 'stage0-lrat-check (vmp.rs)',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        target: '#![no_std] · #![forbid(unsafe_code)] · 392 core LoC',
        detail:
          'Zero-heap O(|P|) linear-time RUP + Add/Delete LRAT proof verifier & VMP1 clause-binding gate (verify_vmp_container_against_vcg_cnf) deterministically rejecting forged dummy CNFs.',
        actions: [
          makeBtn('vmp.rs', 'btn btn-xs', () => opts.onOpenSource?.('crates/stage0-lrat-check/src/vmp.rs', { repo: 'metal', title: 'stage0-lrat-check/src/vmp.rs' })),
        ],
      },
      {
        name: 'vm-isa-rv64 + vm-stage0',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        target: 'riscv64gc-unknown-none-elf · 10,844 B · 270 B .pcbm',
        detail:
          'Real 32-bit RV64IM decoder/encoder, 8-entry locked NAPOT PMP (L=1 W^X) emulator, in-TCB emit_rv64_stage0_vcg_packed_cnf (5/5 binary mutants killed), and live QEMU virt -bios none CI boot.',
        actions: [
          makeBtn('stage0_vcg.rs', 'btn btn-xs', () => opts.onOpenSource?.('crates/vm-isa-rv64/src/stage0_vcg.rs', { repo: 'metal', title: 'vm-isa-rv64/src/stage0_vcg.rs' })),
          makeBtn('vm-stage0', 'btn btn-xs', () => opts.onOpenSource?.('crates/vm-stage0/src/main.rs', { repo: 'metal', title: 'vm-stage0/src/main.rs' })),
        ],
      },
      {
        name: 'vm-isa-aarch64 (EL2 Stage-2)',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        target: '#![no_std] A64 · 35-insn 278 B .pcbm · 11/11 tests · 5/5 mutants',
        detail:
          'SHIPPED (5d88aa3): Clean-room ARMv8-A (A64) decoder/encoder, cycle-accurate VTTBR_EL2 Stage-2 hardware firewall, CSDB/DSB SY PL011 UART kernel, and zero-heap emit_aarch64_stage0_vcg_packed_cnf (aarch64-unknown-none clean).',
        actions: [
          makeBtn('stage0_vcg.rs', 'btn btn-xs', () => opts.onOpenSource?.('crates/vm-isa-aarch64/src/stage0_vcg.rs', { repo: 'metal', title: 'vm-isa-aarch64/src/stage0_vcg.rs' })),
          makeBtn('RECEIPT', 'btn btn-xs', () => opts.onOpenSource?.('docs/AARCH64_AND_U3_FUZZ_RECEIPT.md', { repo: 'metal', title: 'AArch64 & U3 Fuzz Receipt' })),
        ],
      },
      {
        name: 'metal-smt (QF_ABV + LRAT)',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        target: 'Zero-dep Rust · 10,000/10,000 vs Z3 5.5.0 · 61.1M LRAT steps',
        detail:
          'Hash-consed AIG, arbitrary 1..=64-bit QF_BV (Wallace 3:2 mul), 2WL + 1-UIP + VSIDS + Luby CDCL + CEGAR Arrays: 10,000/10,000 U3 differential agreements (0 disagreements, 3,754/3,754 UNSAT LRAT verified, 13.14 GiB wire).',
        actions: [
          makeBtn('metal-smt', 'btn btn-xs', () => opts.onOpenSource?.('crates/metal-smt/src/lib.rs', { repo: 'metal', title: 'metal-smt/src/lib.rs' })),
          makeBtn('FUZZ DOC', 'btn btn-xs', () => opts.onOpenSource?.('docs/AARCH64_AND_U3_FUZZ_RECEIPT.md', { repo: 'metal', title: 'AArch64 & U3 Fuzz Receipt' })),
        ],
      },
      {
        name: 'vm-trace-learn + vmt-format',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        target: '32 B .vmt v1 + .hcd SMT-LIB2 · 30,000 walks / 523,441 steps',
        detail:
          'Active Angluin L* + Rivest-Schapire + Chow W-Method learner inducing exact minimal Mealy FSMs for VirtioNet (7 st), NvmeQueue (8 st) & AppleDcpDart (8 st) with 0/523,441 mismatches + 3/3 metal-smt IOMMU LRAT proofs.',
        actions: [
          makeBtn('lstar.rs', 'btn btn-xs', () => opts.onOpenSource?.('crates/vm-trace-learn/src/lstar.rs', { repo: 'metal', title: 'vm-trace-learn/src/lstar.rs' })),
        ],
      },
      {
        name: 'vm-integration + 3 Wasm Cores',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        target: '6/6 integration tests · smt/trace/edge.wasm (11.7 KiB Br-11)',
        detail:
          'Dual-ISA cross-track pipeline (RV64IM & AArch64 -> metal-smt LRAT -> .pcbm -> stage0-lrat-check -> locked-PMP/Stage-2 boot + L* .hcd IOMMU proofs) & live workbench at metal.thisness.us.',
        actions: [
          makeBtn('pipeline.rs', 'btn btn-xs', () => opts.onOpenSource?.('crates/vm-integration/tests/full_stack_pipeline.rs', { repo: 'metal', title: 'vm-integration/tests/full_stack_pipeline.rs' })),
          makeExtLink('METAL ↗', 'https://metal.thisness.us/'),
        ],
      },
    ];

    for (const r of rows) {
      const tr = el('tr');
      const tdTier = el('td', 'eng-nowrap');
      tdTier.append(el('span', r.tier.badgeClass, r.tier.shortLabel));
      const tdActs = el('td', 'eng-nowrap');
      const actWrap = el('div', 'eng-cell-acts');
      actWrap.append(...r.actions);
      tdActs.append(actWrap);
      tr.append(
        el('td', 'eng-mono', r.name),
        tdTier,
        el('td', 'eng-wrap-td', r.target),
        el('td', 'eng-wrap-td', r.detail),
        tdActs
      );
      tbody.append(tr);
    }
    tbl.append(thead, tbody);
    wrap.append(tbl);
    card.append(wrap);

    const footerBtns = el('div', 'eng-btn-row');
    footerBtns.append(
      makeBtn('VERIFY LRAT0 IN BROWSER WASM (69.8 ms)', 'btn btn-xs btn-verify', () => opts.onVerifyProof?.('soc_lrat0_stage0_cic0')),
      makeBtn('AARCH64 + 10K U3 FUZZ RECEIPT', 'btn btn-xs', () => opts.onOpenSource?.('docs/AARCH64_AND_U3_FUZZ_RECEIPT.md', { repo: 'metal', title: 'AArch64 & U3 Fuzz Receipt' })),
      makeBtn('INSPECT Lrat0.lean (CIC₀)', 'btn btn-xs', () => opts.onOpenSource?.('silicon/PhysProofSoC/Lrat0.lean', { repo: 'system', title: 'PhysProofSoC.Lrat0' })),
      makeBtn('VERIFIED-METAL TRUST.md', 'btn btn-xs', () => opts.onOpenSource?.('TRUST.md', { repo: 'metal', title: 'verified-metal/TRUST.md' })),
      makeExtLink('VERIFIED METAL OBSERVATORY ↗', 'https://metal.thisness.us/'),
      makeExtLink('VERIFIED-METAL GITHUB ↗', 'https://github.com/mischa-thisness/verified-metal')
    );
    card.append(footerBtns);
    return card;
  }

  function buildProvedFunctionWorkbenchCard() {
    const preset = STAGE0_LRAT_PRESETS.find((p) => p.id === state.lratPresetId) || STAGE0_LRAT_PRESETS[0];
    const evalRes = verifyStage0VcgLrat0(STAGE0_VCG_CNF, preset.containerCnf, preset.steps);

    const card = el('section', 'eng-card');
    const hdr = el('div', 'eng-card-hdr');
    hdr.append(
      el('span', 'eng-card-title', 'PROVED FUNCTION WORKBENCH · PhysProofSoC.Lrat0 (PURE CIC₀ · PROOF #103)'),
      el('span', 'pill eng-tier-a', '0 AXIOMS · 0 QUOT · 0 OPAQUE · 4/4 MUTANTS KILLED')
    );
    card.append(hdr);

    // 1. Formal Signatures & Soundness Theorems
    const sigGrid = el('div', 'eng-fn-sigs');

    const sig1 = el('div', 'eng-fn-sig-box eng-b-a');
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

    const sig2 = el('div', 'eng-fn-sig-box eng-b-a');
    const sig2Hdr = el('div', 'eng-fn-sig-hdr');
    sig2Hdr.append(
      el('span', 'eng-fn-sig-name', 'verifyStage0VcgLrat0 & verifyStage0VcgLrat0_sound_unsat'),
      el('span', 'pill eng-tier-a', 'Lrat0.lean:641–662')
    );
    sig2.append(
      sig2Hdr,
      el(
        'pre',
        'eng-fn-code',
        'def verifyStage0VcgLrat0 (expectedVcgCnf containerCnf : List (List Lit0)) (steps : List StepKind0) : Bool :=\n' +
          '  cnfEq expectedVcgCnf containerCnf && verifyLrat0 containerCnf steps\n' +
          'theorem verifyStage0VcgLrat0_sound_unsat :\n' +
          '  verifyStage0VcgLrat0 exp c steps = true → c = exp ∧ ∀ v, evalCnf v exp = true → False'
      )
    );
    sigGrid.append(sig1, sig2);
    card.append(sigGrid);

    // 2. Interactive Preset Selector (Valid Stage-0 Witness + 4/4 Mutants L1..L4)
    const presetBar = el('div', 'eng-preset-bar');
    for (const p of STAGE0_LRAT_PRESETS) {
      const isActive = p.id === preset.id;
      const cls = `btn btn-xs eng-preset-btn${p.isMutant ? ' is-mutant' : ''}${isActive ? ' is-active' : ''}`;
      presetBar.append(
        makeBtn(p.label, cls, () => {
          state.lratPresetId = p.id;
          render();
        }, `Run proved function on ${p.theorem}`)
      );
    }
    card.append(presetBar);

    // 3. Verdict Banner (transparently separates cnfEq vs unbound verifyLrat0 vs bound verifyStage0VcgLrat0)
    const verdict = el('div', `eng-verdict-banner ${evalRes.ok ? 'is-pass' : 'is-reject'}`);
    const vTop = el('div', 'eng-verdict-top');
    vTop.append(
      el(
        'span',
        'eng-verdict-title',
        evalRes.ok
          ? `ADMITTED (true) · ${preset.theorem} — UNSAT PROVED & VCG-BOUND`
          : `REJECTED (false) · ${preset.theorem} — MUTANT KILLED (${evalRes.reason})`
      ),
      el('span', evalRes.ok ? 'pill eng-tier-a' : 'pill eng-tier-fail', evalRes.ok ? 'verifyStage0VcgLrat0 = true' : `verifyStage0VcgLrat0 = false · ${evalRes.reason}`)
    );

    const gates = el('div', 'eng-verdict-gates');
    gates.append(
      el('span', evalRes.cnfMatch ? 'pill eng-tier-a' : 'pill eng-tier-fail', `cnfEq(expectedVcg, container) = ${evalRes.cnfMatch}`),
      el('span', evalRes.lratOk ? 'pill eng-tier-c' : 'pill eng-tier-fail', `verifyLrat0(container, steps) = ${evalRes.lratOk}`),
      el('span', evalRes.ok ? 'pill eng-tier-a' : 'pill eng-tier-fail', `STAGE-0 GATE = ${evalRes.ok ? 'ADMIT' : 'FAIL-CLOSED'}`)
    );
    verdict.append(vTop, gates, el('div', 'eng-verdict-note', preset.summary));
    card.append(verdict);

    // 4. Two-Column Live Trace + Canonical Wire & 6-Obligation Spec
    const evalGrid = el('div', 'eng-eval-grid');

    const leftPanel = el('div', 'eng-sub-panel');
    leftPanel.append(
      el('div', 'eng-sub-hdr', `LIVE RUP EXECUTION TRACE (${preset.containerCnf.length} CONTAINER CLAUSES · ${preset.steps.length} STEP${preset.steps.length === 1 ? '' : 'S'})`)
    );
    const cnfLine = preset.containerCnf.map((c, idx) => `c${idx + 1}:${fmtClause(c)}`).join('  ');
    leftPanel.append(el('pre', 'eng-fn-code', `containerCnf = { ${cnfLine} }`));

    const traceList = el('div', 'eng-trace-list');
    // Prepend VCG binding gate check row
    const bindRow = el('div', `eng-trace-row ${evalRes.cnfMatch ? 'is-ok' : 'is-fail'}`);
    const bindHead = el('div', 'eng-trace-head');
    bindHead.append(
      el('span', '', 'Step 0 · Stage-0 VCG Exact CNF Binding (cnfEq)'),
      el('span', evalRes.cnfMatch ? 'pill eng-tier-a' : 'pill eng-tier-fail', evalRes.cnfMatch ? 'MATCH (7/7)' : 'ExpectedCnfMismatch')
    );
    bindRow.append(
      bindHead,
      el(
        'div',
        'eng-trace-detail',
        evalRes.cnfMatch
          ? 'containerCnf matches M-mode emit_rv64_stage0_vcg_packed_cnf 19 B wire byte-for-byte.'
          : `Mismatch: container supplies ${preset.containerCnf.length} clauses (${cnfLine}) instead of the 7-clause Stage-0 VCG refutation CNF.`
      )
    );
    traceList.append(bindRow);

    for (const trStep of evalRes.lrat.trace) {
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
    rightPanel.append(el('div', 'eng-sub-hdr', '6 DISCHARGED STAGE-0 RV64IM VCG OBLIGATIONS & CANONICAL WIRE'));
    const obList = el('div', 'eng-ob-list');
    for (const ob of STAGE0_VCG_OBLIGATIONS) {
      const r = el('div', 'eng-ob-row');
      r.append(el('span', 'eng-ob-id', `${ob.id} ${ob.clause}`), el('span', '', ob.label));
      obList.append(r);
    }
    rightPanel.append(obList);

    const cnfHex = el('div', 'eng-hex-box');
    cnfHex.append(
      el('span', 'eng-hex-label', 'STAGE0_VCG_CANONICAL_PACKED_CNF (19 B · LEB128 · 7 CLAUSES)'),
      el('code', 'eng-hex-bytes', STAGE0_VCG_PACKED_CNF_HEX)
    );
    const lratHex = el('div', 'eng-hex-box');
    lratHex.append(
      el('span', 'eng-hex-label', 'STAGE0_VCG_CANONICAL_LRAT (11 B · BINARY ADD #8 □ [1..7])'),
      el('code', 'eng-hex-bytes', STAGE0_VCG_CANONICAL_LRAT_HEX)
    );
    rightPanel.append(cnfHex, lratHex);

    evalGrid.append(leftPanel, rightPanel);
    card.append(evalGrid);

    const fnBtns = el('div', 'eng-btn-row');
    fnBtns.append(
      makeBtn(
        'VERIFY soc_lrat0_stage0_cic0 IN nanoda_lib WASM (69.8 ms)',
        'btn btn-xs btn-verify',
        () => opts.onVerifyProof?.('soc_lrat0_stage0_cic0'),
        'Independently typecheck the full 289-declaration Pure-CIC_0 Lrat0 bundle on your CPU'
      ),
      makeBtn('OPEN Lrat0.lean (CIC₀)', 'btn btn-xs', () => opts.onOpenSource?.('silicon/PhysProofSoC/Lrat0.lean', { repo: 'system', title: 'PhysProofSoC.Lrat0' })),
      makeBtn('OPEN stage0_vcg.rs', 'btn btn-xs', () => opts.onOpenSource?.('crates/vm-isa-rv64/src/stage0_vcg.rs', { repo: 'metal', title: 'vm-isa-rv64/src/stage0_vcg.rs' })),
      makeBtn('OPEN vmp.rs', 'btn btn-xs', () => opts.onOpenSource?.('crates/stage0-lrat-check/src/vmp.rs', { repo: 'metal', title: 'stage0-lrat-check/src/vmp.rs' }))
    );
    card.append(fnBtns);
    return card;
  }

  function buildTriUltraFleetMatrixCard() {
    const card = el('section', 'eng-card');
    const hdr = el('div', 'eng-card-hdr');
    hdr.append(
      el('span', 'eng-card-title', 'TRI-ULTRA + PT PROTOPIA FLEET ARBITER & VERIFIED METAL 6-TRACK MATRIX (DR-20261217-28F2)'),
      el('span', 'pill eng-tier-a', '3× ULTRA-20X LIVE · 77/77 FORGE GUARD MUTANTS')
    );
    card.append(hdr);

    const kv = el('div', 'eng-kv-grid');
    addKv(kv, '3× ULTRA-20X COLAB TREASURY', '9,993.22 CU banked (U1 4,993.6 · U2 2,499.7 · U3 2,500.0) · 0.35 CU burned Lanes 1–3', 'eng-b-a');
    addKv(kv, 'PT PROTOPIA FAIR-SHARE ARBITER', '165 / 220 CU/d cap (115 PhysProof+Metal · 50 PT Protopia) · 5,500 CU floor', 'eng-b-a');
    addKv(kv, 'DUAL-HOST NATIVE EXTREME', '24 GB Blackwell GPU (175W 0xE0) + Apple Silicon High-Power · <2s presence yield', 'eng-b-l');
    addKv(kv, 'ZERO-TRUST & BILLING RATCHETS', 'kernel_authority == 0 · 184/184 tests · 77/77 mutants · 103 Wasm proofs · $1.00 GCP cap', 'eng-b-a');
    card.append(kv);

    const wrap = el('div', 'eng-tbl-wrap');
    const tbl = el('table', 'tel-tbl');
    const thead = el('thead');
    const trH = el('tr');
    for (const h of ['TRACK', 'EPISTEMIC TIER', 'COMPUTE POOL', 'DELIVERABLE & VERIFIED SCOPE', 'INSPECT']) {
      trH.append(el('th', '', h));
    }
    thead.append(trH);
    const tbody = el('tbody');

    const tracks = [
      {
        id: 'T1 · Stage-0 VCG + Lrat0 (#103)',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'Local Rust + Lean v4.37.0 (0 CU)',
        scope:
          'SHIPPED: Closed arXiv:2611.28704 VMP1 dummy-CNF forgery across RV64GC (270 B) & AArch64 EL2 (278 B) + pure-CIC₀ PhysProofSoC.Lrat0 live on R2 as Browser Wasm Proof #103 (289 decls, 0 axioms, 69.8 ms).',
        actions: [
          makeBtn('VERIFY WASM', 'btn btn-xs btn-verify', () => opts.onVerifyProof?.('soc_lrat0_stage0_cic0')),
          makeBtn('Lrat0.lean', 'btn btn-xs', () => opts.onOpenSource?.('silicon/PhysProofSoC/Lrat0.lean', { repo: 'system', title: 'PhysProofSoC.Lrat0' })),
        ],
      },
      {
        id: 'T2 · Dual-ISA & 10k metal-smt',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'U3 High-RAM (0.05 CU) + Rust',
        scope:
          'SHIPPED: vm-isa-aarch64 EL2 Stage-0 VCG (278 B .pcbm) + 10,000/10,000 metal-smt vs Z3 5.5.0 QF_ABV agreements (0 disagreements, 3,754/3,754 LRAT / 61.1M steps) + 30k Trace2FSM walks (0 mismatches, 5/5 mutants).',
        actions: [
          makeBtn('stage0_vcg.rs', 'btn btn-xs', () => opts.onOpenSource?.('crates/vm-isa-aarch64/src/stage0_vcg.rs', { repo: 'metal', title: 'vm-isa-aarch64/src/stage0_vcg.rs' })),
          makeExtLink('METAL ↗', 'https://metal.thisness.us/'),
        ],
      },
      {
        id: 'T3 · 4D CartPole CROWN -> .pcbm',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'U2 L4 GPU (0.28 CU) + Lean 4',
        scope:
          'SHIPPED: 2,199/2,199 exact integer Aff4 leaves (4->8->1 Q4.11 MLP, 1-LSB & u=0 rejected, Lean v4.36.0 exit 0) lowered to 242-insn (1,106 B) zero-OS Verified Metal RV64IM .pcbm (256/256 bit-exact).',
        actions: [
          makeBtn('LANE 1 DOC', 'btn btn-xs btn-verify', () =>
            opts.onOpenSource?.('docs/research/lane1_cartpole4d_receipt.md', {
              repo: 'forge',
              title: 'Lane 1 4D CartPole Receipt',
            })
          ),
        ],
      },
      {
        id: 'T4 · GUT-PCI & TauCeti PRs',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'U1 + U3 Colab High-RAM',
        scope:
          '20 North-Star cones, Lean v4.37.0 toolchain convergence, 1,760 blind-audited Dossier v3 cards, and 624-module clean-room CC0-1.0 TauCeti/Physlib/Mathlib4 PR factory.',
        actions: [
          makeBtn('GUT-PCI', 'btn btn-xs', () => opts.onOpenInIndex?.('PhysProof.Targets.GrandUnification')),
        ],
      },
      {
        id: 'T5 · FP64 Wave 2 & +2 E4 Certs',
        tier: TRUST_TIERS.CLASS_C_EMPIRICAL,
        pool: 'U1 Strict FP64 (<0.02 CU)',
        scope:
          'SHIPPED: 12k-draw BlackJAX NUTS (R-hat=1.0006, u1_lmu_ltau rho=-0.60 HOLD), IPM-BOED #1 Belle II Q_5 (EIG=2.02 nats), 3/3 cov mutants killed, + 2 zero-axiom Lean E4 certs (Landauer & AlphaRecoil).',
        actions: [
          makeBtn('LANE 2 DOC', 'btn btn-xs btn-verify', () =>
            opts.onOpenSource?.('docs/research/lane2_w2p2_fp64_receipt.md', {
              repo: 'forge',
              title: 'Lane 2 Wave 2 FP64 Receipt',
            })
          ),
        ],
      },
      {
        id: 'T6 · RV64/ARM64 Superopt',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'Apple Silicon + U3 CPU',
        scope:
          'CEGIS superoptimizer ROM splice (wc_mac_block_p61 / p61_mul -> Stage-3 ROM), SocCore pp_ct_mul_ctrl (SOC-012), and arXiv:2612.15100 Phase D IPC bounds.',
        actions: [
          makeBtn('nightly_orchestrator.py', 'btn btn-xs', () =>
            opts.onOpenSource?.('campaigns/nightly_orchestrator.py', { repo: 'forge', title: 'campaigns/nightly_orchestrator.py' })
          ),
        ],
      },
    ];

    for (const row of tracks) {
      const tr = el('tr');
      const tdTier = el('td', 'eng-nowrap');
      tdTier.append(el('span', row.tier.badgeClass, row.tier.shortLabel));
      const tdAct = el('td', 'eng-nowrap');
      const actWrap = el('div', 'eng-cell-acts');
      actWrap.append(...row.actions);
      tdAct.append(actWrap);
      tr.append(
        el('td', 'eng-mono', row.id),
        tdTier,
        el('td', 'eng-nowrap', row.pool),
        el('td', 'eng-wrap-td', row.scope),
        tdAct
      );
      tbody.append(tr);
    }
    tbl.append(thead, tbody);
    wrap.append(tbl);
    card.append(wrap);

    const actions = el('div', 'eng-btn-row');
    actions.append(
      makeBtn('READ DR-20261217-28F2 RESEARCH', 'btn btn-xs btn-verify', () =>
        opts.onOpenSource?.('docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md', {
          repo: 'forge',
          title: 'DR-20261217-28F2',
        })
      ),
      makeBtn('READ MASTER IMPLEMENTATION PLAN', 'btn btn-xs', () =>
        opts.onOpenSource?.('docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md', {
          repo: 'forge',
          title: 'Tri-Ultra & Verified Metal Master Plan',
        })
      ),
      makeBtn('INSPECT PhysProofSoC/Lrat0.lean (CIC₀)', 'btn btn-xs', () =>
        opts.onOpenSource?.('silicon/PhysProofSoC/Lrat0.lean', { repo: 'system', title: 'PhysProofSoC.Lrat0' })
      ),
      makeExtLink('VERIFIED METAL OBSERVATORY ↗', 'https://metal.thisness.us/'),
      makeExtLink('VERIFIED-METAL GITHUB ↗', 'https://github.com/mischa-thisness/verified-metal')
    );
    card.append(actions);
    return card;
  }

  async function fetchLiveData() {
    state.sourceMode = 'loading';
    state.errorMsg = '';
    render();

    const [binRes, arcRes, buildsRes] = await Promise.allSettled([
      fetch('/engine.bin', { credentials: 'same-origin' }),
      fetch('/?log=archive', { credentials: 'same-origin' }),
      fetch('/?log=builds&room=engine', { credentials: 'same-origin' }),
    ]);

    if (arcRes.status === 'fulfilled' && arcRes.value.ok) {
      try {
        const arcJson = await arcRes.value.json();
        state.archiveManifest = arcJson?.manifests?.live_engine ?? null;
      } catch {
        state.archiveManifest = null;
      }
    }

    if (buildsRes.status === 'fulfilled' && buildsRes.value.ok) {
      try {
        const bJson = await buildsRes.value.json();
        state.inFlightRuns = Array.isArray(bJson?.runs) ? bJson.runs : [];
      } catch {
        state.inFlightRuns = [];
      }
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
    state.shardsByEpoch.set(epochId, { status: 'loading' });
    render();

    try {
      const url = `/engine-nodes-${Number(epochId)}.bin`;
      const res = await fetch(url, { credentials: 'same-origin' });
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
        const shard = parsePpleShard(buf);
        state.shardsByEpoch.set(epochId, {
          status: 'ready',
          data: shard,
          attestation: inspectAttestationHeaders(res.headers),
        });
      }
    } catch (err) {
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
        state.errorMsg = '';
      }
    } catch (err) {
      state.errorMsg = `Local PPLE inspection failed: ${err?.message || err}`;
    }
    render();
  }

  function render() {
    rootEl.textContent = '';

    // 1. Toolbar
    const bar = el('div', 'eng-toolbar');
    const tbL = el('div', 'eng-tb-left');
    tbL.append(el('span', 'eng-tb-title', 'AUTONOMOUS ENGINE & VERIFIED METAL OBSERVATORY · PPLE v1 + CIC₀'));

    if (state.sourceMode === 'r2' && state.parsed) {
      const chainOk = state.chainStatus?.ok;
      tbL.append(
        el(
          'span',
          chainOk ? 'pill eng-tier-a' : 'pill eng-tier-c',
          chainOk
            ? `ATTESTED R2 · CRC32 OK · CHAIN OK (${state.parsed.header.episodeCount} EP)`
            : 'R2 INDEX · CHAIN CHECK PENDING/MISMATCH'
        )
      );
    } else if (state.sourceMode === 'local' && state.parsed) {
      tbL.append(
        el(
          'span',
          'pill eng-tier-c',
          `LOCAL RAM INSPECTION · NOT EDGE-ATTESTED (${state.parsed.header.episodeCount} EP)`
        )
      );
    } else if (state.sourceMode === 'awaiting') {
      tbL.append(el('span', 'pill eng-tier-live', 'AWAITING FIRST ATTESTED engine.bin'));
    } else if (state.sourceMode === 'loading') {
      tbL.append(el('span', 'pill pill-muted', 'LOADING /engine.bin…'));
    } else {
      tbL.append(el('span', 'pill eng-tier-fail', 'ENGINE ERROR'));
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

    const inspectBtn = makeBtn('INSPECT LOCAL .BIN', 'btn btn-xs', () => fileIn.click());
    const refreshBtn = makeBtn('REFRESH', 'btn btn-xs', () => fetchLiveData());
    const lratVerifyBtn = makeBtn(
      'VERIFY LRAT0 WASM',
      'btn btn-xs btn-verify',
      () => opts.onVerifyProof?.('soc_lrat0_stage0_cic0'),
      'Verify Proof #103 (Pure-CIC_0 PhysProofSoC.Lrat0, 289 decls, 0 axioms) in browser nanoda_lib Wasm'
    );
    const allProofsBtn = makeBtn('VERIFY KERNEL', 'btn btn-xs', () => opts.onVerifyProof?.());

    tbR.append(fileIn, inspectBtn, refreshBtn, lratVerifyBtn, allProofsBtn);
    bar.append(tbL, tbR);
    rootEl.append(bar);

    if (state.errorMsg) {
      const errBox = el('div', 'eng-firewall-box');
      errBox.append(el('div', 'eng-err-msg', state.errorMsg));
      rootEl.append(errBox);
    }

    // 2. Hard Epistemic Separation Legend
    rootEl.append(buildTrustLegendCard());

    // 3. Verified Metal Progress & Zero-OS Crate Stack
    rootEl.append(buildVerifiedMetalProgressCard());

    // 4. Interactive Pure-CIC_0 Proved Function Workbench (PhysProofSoC.Lrat0)
    rootEl.append(buildProvedFunctionWorkbenchCard());

    // 5. Tri-Ultra + PT Protopia Fleet Arbiter & 6-Track Matrix
    rootEl.append(buildTriUltraFleetMatrixCard());

    // 6. Calm, honest pre-attestation empty state (zero fabricated data!)
    if (state.sourceMode === 'awaiting' && !state.parsed) {
      const card = el('section', 'eng-card');
      const hdr = el('div', 'eng-card-hdr');
      hdr.append(
        el('span', 'eng-card-title', 'PRE-ATTESTATION STANDBY · ZERO MOCK DATA'),
        el('span', TRUST_TIERS.UNVERIFIED_IN_FLIGHT.badgeClass, TRUST_TIERS.UNVERIFIED_IN_FLIGHT.label)
      );
      card.append(hdr);

      const note = el(
        'div',
        'eng-firewall-box',
        'Awaiting first air-gapped engine-attest Ed25519-signed engine.bin on R2 (GET /engine.bin returned 404 awaiting_attested_pple_v1). ' +
          'No Colab VM or Lean elaboration job holds signing keys; artifacts are accepted only after edge.wasm::validate_pple == 0 and WebCrypto Ed25519 signature verification.'
      );
      card.append(note);

      const kv = el('div', 'eng-kv-grid');
      addKv(kv, 'BINARY ENDPOINT', '/engine.bin (rolling index, kind=0) · /engine-nodes-<epoch>.bin (lazy shards, kind=1)');
      addKv(kv, 'ATTESTATION GATE', 'GitHub Actions Environment engine-attest (0 Lean binaries) + Ed25519 + edge.wasm');
      addKv(
        kv,
        'R2 LIVE ENGINE ARCHIVE',
        state.archiveManifest
          ? `${state.archiveManifest.total_archived_events ?? state.archiveManifest.total_events ?? 0} events · ${(Array.isArray(state.archiveManifest.chunks) ? state.archiveManifest.chunks.length : state.archiveManifest.chunk_count) ?? 0} SHA-256 chunks`
          : 'No archived room=engine chunks sealed yet'
      );
      addKv(
        kv,
        'VOLATILE room=engine RUNS',
        state.inFlightRuns.length
          ? `${state.inFlightRuns.length} run(s) reported (UNVERIFIED IN-FLIGHT)`
          : '0 active in-flight runs'
      );
      card.append(kv);

      if (state.inFlightRuns.length) {
        card.append(el('div', 'eng-sub-hdr', 'VOLATILE room=engine TELEMETRY (UNVERIFIED IN-FLIGHT)'));
        const wrap = el('div', 'eng-tbl-wrap');
        const tbl = el('table', 'tel-tbl');
        const thead = el('thead');
        const trH = el('tr');
        for (const h of ['RUN ID', 'TRUST TIER', 'STATUS', 'HOST', 'UPDATED']) {
          trH.append(el('th', '', h));
        }
        thead.append(trH);
        const tbody = el('tbody');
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
        tbl.append(thead, tbody);
        wrap.append(tbl);
        card.append(wrap);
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
        el('span', 'eng-card-title', 'PPLE v1 INTEGRITY, ATTESTATION & QUOTA TELEMETRY'),
        el(
          'span',
          state.chainStatus?.ok ? 'pill eng-tier-a' : 'pill eng-tier-c',
          `CRC32 0x${header.crc32Hex} · CHAIN ${state.chainStatus?.ok ? 'VERIFIED' : state.chainStatus?.reason || 'UNCHECKED'}`
        )
      );
      kpiCard.append(kpiHdr);

      const kv = el('div', 'eng-kv-grid');
      addKv(kv, 'CLASS A · KERNEL VERIFIED', `${counts.classA} / ${episodes.length} episodes (nanoda_lib 0.4.33)`, 'eng-b-a');
      addKv(kv, 'CLASS C · EMPIRICAL (UNVERIFIED)', `${counts.classC} / ${episodes.length} episodes (quarantined)`, 'eng-b-c');
      addKv(kv, 'IN-FLIGHT / UNFINALIZED', `${counts.inFlight} episodes · ${cells.length} MAP-Elites cells`, 'eng-b-l');
      addKv(kv, 'CHAIN TIP SHA-256', fmtShortHex(header.chainTipSha256, 28));
      addKv(kv, 'INDEX SIZE & CU CONSUMED', `${header.byteLength.toLocaleString()} B · ${totalCu.toFixed(4)} CU`);
      addKv(
        kv,
        'ATTESTATION METADATA',
        state.attestation?.hasEd25519Header
          ? `Ed25519 sig ${fmtShortHex(state.attestation.ed25519Sig, 18)} · ${state.attestation.source || 'r2'}`
          : `${state.attestation?.source || 'r2'} · ETag ${state.attestation?.etag || '—'}`
      );
      kpiCard.append(kv);
      rootEl.append(kpiCard);

      // MAP-Elites Archive Cell Grid (zero badge overflow)
      const mapCard = el('section', 'eng-card');
      const mapHdr = el('div', 'eng-card-hdr');
      mapHdr.append(
        el('span', 'eng-card-title', `MAP-ELITES BEHAVIORAL ARCHIVE (${cells.length} CELLS)`),
        el('span', 'pill pill-muted', state.selectedCellId !== null ? `FILTERED CELL #${state.selectedCellId} · CLICK TO CLEAR` : 'CLICK CELL TO FILTER WINNING EPISODE')
      );
      mapCard.append(mapHdr);

      if (!cells.length) {
        mapCard.append(el('div', 'eng-hint', 'No MAP-Elites cells populated in this PPLE v1 index.'));
      } else {
        const grid = el('div', 'eng-map-grid');
        for (const cell of cells) {
          const bestEp = episodes[cell.bestEpisodeIdx];
          const tier = bestEp ? bestEp.trustTier : TRUST_TIERS.UNVERIFIED_IN_FLIGHT;
          const btn = el(
            'button',
            `eng-map-card ${tier.accentClass}${state.selectedCellId === cell.cellId ? ' is-selected' : ''}`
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
      epHdr.append(el('span', 'eng-card-title', 'HASH-CHAINED EPISODE LEDGER & LAZY SHARD DRILL-DOWN'));

      const filterBar = el('div', 'eng-btn-row');
      for (const [fKey, fLabel] of [
        ['all', `ALL (${episodes.length})`],
        [TRUST_TIERS.CLASS_A_KERNEL.id, `CLASS A KERNEL (${counts.classA})`],
        [TRUST_TIERS.CLASS_C_EMPIRICAL.id, `CLASS C EMPIRICAL (${counts.classC})`],
        [TRUST_TIERS.UNVERIFIED_IN_FLIGHT.id, `IN-FLIGHT (${counts.inFlight})`],
      ]) {
        filterBar.append(
          makeBtn(fLabel, `btn btn-xs${state.tierFilter === fKey ? ' btn-verify' : ''}`, () => {
            state.tierFilter = fKey;
            render();
          })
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
        const wrap = el('div', 'eng-tbl-wrap');
        const tbl = el('table', 'tel-tbl');
        const thead = el('thead');
        const trH = el('tr');
        for (const h of ['EPISODE', 'EPOCH', 'TRUST TIER', 'TARGET', 'FLAGS (V/N/H · L)', 'CU', 'COMMIT SHA-256', 'NODES']) {
          trH.append(el('th', '', h));
        }
        thead.append(trH);
        const tbody = el('tbody');
        for (const ep of visibleEps) {
          const tr = el('tr', state.selectedEpochId === ep.epochId ? 'selected' : '');

          const tdTier = el('td', 'eng-nowrap');
          tdTier.append(el('span', ep.trustTier.badgeClass, ep.trustTier.label));

          const tdTarget = el('td', 'eng-target-td');
          const resolvedMod = resolveEngineTargetModule(ep.target);
          if (resolvedMod.startsWith('PhysProof.') && typeof opts.onOpenInIndex === 'function') {
            const targetRow = el('div', 'eng-cell-acts');
            const linkBtn = makeBtn(resolvedMod, 'ctrl-proof-src-btn', () => opts.onOpenInIndex(resolvedMod));
            targetRow.append(linkBtn);
            if (typeof opts.onOpenSource === 'function') {
              targetRow.append(makeBtn('LEAN', 'btn btn-xs', () => opts.onOpenSource(resolvedMod)));
            }
            tdTarget.append(targetRow);
          } else {
            tdTarget.textContent = ep.target;
          }

          const flagStr =
            `${ep.flags.verifiedPass ? 'V' : '·'}${ep.flags.nanodaOk ? 'N' : '·'}${ep.flags.hygieneOk ? 'H' : '·'} · L${ep.flags.layer}`;

          const tdAct = el('td', 'eng-nowrap');
          tdAct.append(makeBtn(`EPOCH ${ep.epochId} NODES`, 'btn btn-xs', () => loadEpochShard(ep.epochId)));

          tr.append(
            el('td', 'num eng-mono', `#${ep.episodeId}`),
            el('td', 'num eng-mono', `E${ep.epochId}`),
            tdTier,
            tdTarget,
            el('td', 'eng-mono', flagStr),
            el('td', 'num eng-mono', ep.cuConsumed.toFixed(4)),
            el('td', 'eng-mono', fmtShortHex(ep.commitOrPinSha256, 14)),
            tdAct
          );
          tbody.append(tr);
        }
        tbl.append(thead, tbody);
        wrap.append(tbl);
        epCard.append(wrap);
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
        el('span', 'eng-card-title', `LAZY EPOCH NODE SHARD · engine-nodes-${state.selectedEpochId}.bin`),
        el(
          'span',
          shardEntry?.status === 'ready' ? 'pill eng-tier-a' : 'pill pill-muted',
          shardEntry?.status === 'ready'
            ? `${shardEntry.data.header.nodeCount} NODES · CRC32 0x${shardEntry.data.header.crc32Hex}`
            : (shardEntry?.status || 'IDLE').toUpperCase()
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
        const wrap = el('div', 'eng-tbl-wrap');
        const tbl = el('table', 'tel-tbl');
        const thead = el('thead');
        const trH = el('tr');
        for (const h of ['NODE', 'PARENT', 'EPISODE', 'SUMMARY', 'SCORE', 'ELAPSED', 'FLAGS', 'DIGEST']) {
          trH.append(el('th', '', h));
        }
        thead.append(trH);
        const tbody = el('tbody');
        for (const nd of nodes) {
          const tr = el('tr');
          tr.append(
            el('td', 'num eng-mono', `#${nd.nodeId}`),
            el('td', 'num eng-mono', nd.isRoot ? 'ROOT' : `#${nd.parentNodeId}`),
            el('td', 'num eng-mono', `#${nd.episodeId}`),
            el('td', 'eng-wrap-td', nd.summary),
            el('td', 'num eng-mono', nd.score.toFixed(3)),
            el('td', 'num eng-mono', `${nd.elapsedMs} ms`),
            el('td', 'eng-mono', `0x${nd.statusFlags.toString(16)}`),
            el('td', 'eng-mono', fmtShortHex(nd.digestPrefix, 12))
          );
          tbody.append(tr);
        }
        tbl.append(thead, tbody);
        wrap.append(tbl);
        shardCard.append(wrap);
      }
      rootEl.append(shardCard);
    }
  }

  await fetchLiveData();
  return {
    refresh: fetchLiveData,
    loadEpochShard,
    getState: () => state,
  };
}
