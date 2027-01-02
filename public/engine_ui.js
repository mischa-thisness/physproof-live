// The ENGINE page (#engine): six stages, propose, refute, prove, audit, attack and admit. Loaded on demand.
// This file holds the readers for engine.bin and its node files (PPLE v1: CRC32, SHA-256 chain, trust tiers), the
// figures it takes from the status files, and the frame of the page. engine_stages.js draws the stages.
// Class A (checked by nanoda_lib) and class C (measured) are never mixed: see classifyTrustTier (CNL-20261208-2E61).
// No inline styles, no innerHTML (strict CSP).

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

// Prototypes, and runs of the tools themselves. Early files flagged some of them as kernel verified, but no kernel checked a theorem here.
const TOOL_RUN_TARGET_RE =
  /^(?:VerifiedMetal\.Stage0\.(?:AArch64El2Vcg|X86_64VmxVcg)|PhysProofSystem\.Noetheron\.|PhysProofForge\.CoAnchors\.|PhysProofLive\.)/;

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
    CLASS_C_TARGET_RE.test(target) ||
    TOOL_RUN_TARGET_RE.test(target)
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

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isBool = (value) => typeof value === 'boolean';
const allNumbers = (...values) => values.every(Number.isFinite);

/** The figures the page shows from /forge-status.json, or null if the file is missing or lacks any of them. */
export function summarizeForgeStatus(doc) {
  if (doc?.schema !== 'ppl-forge-status-v1') return null;
  const { kernel_authority: authority, sim_memory: sim = {}, autonomous_rsi_default_enabled: rsi } = doc;
  const { audit_distiller: rules = {}, frontier_burndown: frontier = {} } = sim.wave3_upgrades ?? {};
  const open = Array.isArray(frontier.open) ? frontier.open : [];
  const complete =
    allNumbers(authority, rules.distilled_count, rules.covered_count, frontier.open_sorry_count, frontier.live_axiom_count) &&
    isBool(rsi) &&
    [sim.default_model, doc.generated_at_utc, doc.head_sha_short].every(isText) &&
    open.length === frontier.open_sorry_count + frontier.live_axiom_count &&
    open.every((o) => isText(o?.name) && isText(o.module) && isText(o.kind));
  return complete
    ? {
        authority,
        rsi,
        proposer: sim.default_model,
        distilled: rules.distilled_count,
        covered: rules.covered_count,
        frontier: { sorries: frontier.open_sorry_count, axioms: frontier.live_axiom_count, open },
        time: Date.parse(doc.generated_at_utc),
        head: doc.head_sha_short,
      }
    : null;
}

/** The figures the page shows from /bench-v1.json, or null if the file is missing or lacks any of them. */
export function summarizeBench(doc) {
  if (doc?.schema !== 'physproof-bench/v1') return null;
  const list = (value) => (Array.isArray(value) && value.length ? value : null);
  const rounds = list(doc.rounds), targets = list(doc.per_target_summary), loop = list(doc.engine_loop);
  const guarded = Object.entries(doc.false_green_probes ?? {});
  const probes = (plain) => guarded.find(([id]) => /baseline/.test(id) === plain)?.[1]?.probe_results;
  const caught = list(probes(false)), plain = probes(true);
  const strict = ['evolve', 'held_out'].flatMap((k) => ['before', 'after'].map((t) => doc.strict_ood?.[k]?.[t]));
  const complete =
    rounds && targets && loop && caught && Array.isArray(plain) &&
    isText(doc.colab_verification?.stock_lean_version) &&
    Number.isFinite(Date.parse(doc.generated_at_utc)) &&
    rounds.every((r) => allNumbers(r.round, r.solved, r.total, r.cic0_solved, r.cic0_total, r.standard_solved, r.standard_total)) &&
    targets.every((t) => isText(t.target_id) && isBool(t.axis1_passed) && isBool(t.axis2_passed) && isBool(t.axis3_passed) && Number.isFinite(t.nanoda_ms)) &&
    loop.every((e) => isText(e.decl_name) && isBool(e.promoted) && allNumbers(e.rounds_executed, e.patience)) &&
    caught.every((p) => isText(p.flaw_kind) && isText(p.reason)) &&
    strict.every((s) => allNumbers(s?.solved, s?.total, s?.probes));
  if (!complete) return null;
  return {
    time: Date.parse(doc.generated_at_utc),
    lean: doc.colab_verification.stock_lean_version,
    rounds: rounds.map((r) => ({ round: r.round, solved: r.solved, total: r.total, cic0: { solved: r.cic0_solved, total: r.cic0_total }, standard: { solved: r.standard_solved, total: r.standard_total } })),
    targets: targets.map((t) => ({
      id: t.target_id,
      heldOut: t.split === 'held_out',
      cic0: t.tier === 'zero_axiom',
      ok: [t.axis1_passed, t.axis2_passed, t.axis3_passed],
      ms: t.nanoda_ms,
      rc: /\brc=(\d+)/.exec((t.axis1_violations ?? []).join())?.[1] ?? null,
    })),
    strict: doc.strict_ood,
    loop: loop.map((e) => ({ name: e.decl_name, promoted: e.promoted, replay: /replay/.test(e.execution_mode), rounds: e.rounds_executed, patience: e.patience, gates: e.gate_checks ?? {}, step: e.first_unjustified_step ?? '' })),
    faults: caught.map((p) => ({
      kind: p.flaw_kind,
      plain: plain.find((q) => q.flaw_kind === p.flaw_kind)?.caught === true,
      axes: [1, 2, 3].map((axis) => p.caught === true && p.reason.includes(`axis${axis}_`)),
    })),
  };
}

const AWAITING = 'Awaiting first air-gapped engine-attest Ed25519-signed engine.bin';
const DEFAULT_STAGE = 'refute';

/** The ENGINE page: a strip of six stages, one of them open below it. */
export async function mountEngineObservatory(rootEl, opts = {}) {
  if (!rootEl) return null;
  ensureEngineCss();
  const [parts, witness, words, r7mod] = await Promise.all([import(assetUrl('./engine_stages.js')), import(assetUrl('./engine_witness.js')), import(assetUrl('./engine_plain.js')), import(assetUrl('./engine_r7.js'))]);
  const { h, nf, day } = parts;

  const state = {
    sourceMode: 'loading', // 'loading' | 'r2' | 'awaiting' | 'local' | 'error'
    errorMsg: '',
    parsed: null,
    chainStatus: null,
    attestation: null,
    selectedEpochId: null,
    shardsByEpoch: new Map(), // epochId -> { status, data, error }
    // undefined: still loading, null: could not be read.
    sim: undefined, // the figures of /forge-status.json
    bench: undefined, // the figures of /bench-v1.json
    journal: undefined, // the catches and axiom counts of /chronicle.json
    r7: undefined, // the Round 7 funnel & paired benchmark of /data/engine-r7.json
    attack: undefined, // the forgeries that this browser tried on stage0_lrat.wasm
  };
  let destroyed = false, paused = false, loads = 0;
  const waiting = []; // steps of the forgery run that go on when the page is shown again

  // ── The frame ──
  const chip = (text, tip) => h('span', { tip, tabindex: 0 }, text);
  const plain = words.createPlain({ h, state, W: witness, root: rootEl });
  const about = h('div', { class: 'eg-about' }), returned = plain.tell('rail');
  const facts = h('p');
  const alert = h('p', { class: 'eg-r', role: 'alert', hidden: true });
  const stageEl = h('section', { class: 'eg-stage', role: 'tabpanel', id: 'eg-stage', tabindex: -1 });
  const rail = h('p', { class: 'eg-rail', tip: 'eng.rail', tabindex: 0 });
  const wholeLine = h('span', { class: 'eg-dim' });
  const wholeFacts = h('div', { class: 'eg-kv' });
  const localFile = h('input', { type: 'file', accept: '.bin', hidden: true, on: { change: () => { handleLocalFile(localFile.files?.[0]); localFile.value = ''; } } });
  const button = (label, tip, click) => h('button', { type: 'button', class: 'btn', tip, on: { click } }, label);
  const integrity = h('details', { class: 'eg-integrity' },
    h('summary', null, chip('INTEGRITY', 'eng.integrity'), ' ', wholeLine),
    plain.say('integrity'), wholeFacts,
    h('div', { class: 'eg-row' }, button('REFRESH', 'eng.tb.refresh', refresh), button('INSPECT LOCAL .BIN', 'eng.tb.inspect', () => localFile.click()), localFile));
  const moved = h('p', { class: 'eg-moved' }, chip('MOVED', 'eng.moved'),
    h('a', { class: 'eg-link', href: '#soc/stage0' }, 'stage-0 monitor and gates 01–04: SILICON'),
    h('a', { class: 'eg-link', href: '#control' }, 'neural gate and hybrid simulator: CONTROL'),
    opts.onOpenStack ? h('button', { type: 'button', class: 'eg-link', on: { click: (e) => { e.stopPropagation(); opts.onOpenStack(); } } }, 'vertical proof ray: STACK') : null);

  const stage0 = { rest };
  const S = parts.createStages({ state, witness, stage0, refresh, r7mod, opts: { ...opts, plain, root: rootEl, targetModule: resolveEngineTargetModule, awaiting: AWAITING } });
  const { stages } = S;
  const cells = stages.map(({ id, name }, i) => {
    const mini = h('span', { class: 'eg-mini' }), n = h('span', { class: 'eg-n' }, '…'), unit = h('span', { class: 'eg-u' }), extra = h('span');
    const tab = h('button', { type: 'button', class: 'eg-st', role: 'tab', id: `eg-tab-${id}`, 'aria-controls': 'eg-stage', 'aria-selected': 'false', tabindex: -1, tip: `eng.s.${id}`, on: { click: () => open(i, true) } }, h('b', null, name), plain.tell(`stage.${id}`), mini, n, unit, extra);
    return { tab, mini, n, unit, extra };
  });
  const strip = h('div', { class: 'eg-strip', role: 'tablist', 'aria-label': 'Stages of the engine', on: { keydown: (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.key], end = { Home: 0, End: stages.length - 1 }[e.key];
    if (step == null && end == null) return;
    e.preventDefault();
    const i = end ?? (shown + step + stages.length) % stages.length;
    open(i);
    cells[i].tab.focus();
  } } }, cells.map((c) => c.tab));
  const rounds = h('section', { class: 'eg-r9' });
  rootEl.replaceChildren(h('header', { class: 'eg-head' }, h('h2', null, 'ENGINE'), plain.button, facts), about, alert, strip, rail, stageEl, rounds, integrity, moved);
  let stopRounds = null;
  import(assetUrl('./engine_rounds.js')).then((m) => !destroyed && (stopRounds = m.mountEngineRounds(rounds, { h, assetUrl }))).catch(() => {});

  /** The number, the drawing and the notes of one stage in the strip. */
  function fill(i) {
    const { cell, mini } = stages[i], at = cells[i], [n, of, unit, extra, tone] = cell();
    at.n.replaceChildren(n == null ? '…' : String(n), of ? h('small', null, of) : '');
    at.unit.textContent = unit;
    at.extra.textContent = extra;
    at.extra.className = `eg-x ${tone || ''}`;
    // The map of the forgeries is drawn once, not again with every step of the count.
    if (at.drawn === state.attack && stages[i].id === 'attack') return;
    const drawing = mini();
    at.mini.replaceChildren(drawing || '');
    if (drawing) at.drawn = state.attack;
  }

  function drawFrame() {
    const { sim, bench, parsed, attestation: seal } = state;
    facts.replaceChildren(...[
      sim && chip(`kernel_authority = ${sim.authority}`, 'eng.head.authority'),
      sim && chip(`autonomous_rsi = ${sim.rsi ? 'on' : 'off'}`, 'eng.head.rsi'),
      sim && chip(`proposer: ${sim.proposer}`, 'eng.head.proposer'),
      chip(`judge: Lean ${bench ? `${bench.lean} ` : ''}+ nanoda_lib 0.4.33`, 'eng.head.judge'),
    ].filter(Boolean));
    alert.textContent = state.errorMsg;
    alert.hidden = !state.errorMsg;
    rail.replaceChildren(h('span', null, 'RETURNS TO PROPOSE'), ...S.returns().map(([from, text, open]) => h('span', null, h('i', null, `${from} `), text, open ? h('span', { class: 'eg-a' }, open) : '')), returned);
    about.replaceChildren(plain.say('page'), plain.tell('touch'));

    const chain = state.chainStatus, head = parsed?.header;
    const links = !chain ? '' : chain.ok ? `${chain.checked} of ${head.episodeCount} links` : chain.available ? `chain broken: ${chain.reason}` : 'chain not checked, no SHA-256 here';
    const signed = seal?.source === 'local-ram' ? 'local file' : seal?.hasEd25519Header ? 'Ed25519' : 'no signature header';
    wholeLine.textContent = head ? `/engine.bin ${nf(head.byteLength)} B, CRC32 ${head.crc32Hex}, ${links}, ${signed}` : state.sourceMode === 'awaiting' ? AWAITING : state.sourceMode === 'loading' ? 'Loading /engine.bin…' : '/engine.bin could not be read, so none of its figures are shown.';
    const raw = ['/engine.bin', ...(parsed ? [...new Set(parsed.episodes.map((e) => e.epochId))].map((e) => `/engine-nodes-${e}.bin`) : []), '/forge-status.json', '/bench-v1.json', '/data/engine-r7.json', '/chronicle.json'];
    wholeFacts.replaceChildren(...[
      head && ['container', `PPLE v${head.version}, ${head.episodeCount} episodes, ${head.cellCount} cells`],
      head && ['chain tip', head.chainTipSha256],
      head && ['signature', seal?.source === 'local-ram' ? `none checked, ${seal.etag} was opened from this computer` : seal?.hasEd25519Header ? 'Ed25519 over the whole file, checked by the Worker at upload' : 'the server sent none'],
      sim && ['forge status', `${new Date(sim.time).toISOString().slice(0, 10)}, commit ${sim.head}`],
      bench && ['benchmark', new Date(bench.time).toISOString().slice(0, 10)],
      ['raw files', raw.flatMap((path) => [h('a', { class: 'eg-link', href: path, target: '_blank', rel: 'noopener' }, path), ' '])],
    ].filter(Boolean).flatMap(([k, v]) => [h('span', null, k), h('span', null, v)]));
  }

  // ── One stage open at a time ──
  let shown = -1, progress = null;
  const inAddress = () => { const id = /^#engine\/([a-z]+)$/.exec(globalThis.location?.hash || '')?.[1]; return stages.findIndex((s) => s.id === id); };
  function open(i, byHand) {
    if (globalThis.location) location.hash = `#engine/${stages[i].id}`;
    show(i);
    if (byHand && rootEl.clientWidth <= 700) stageEl.scrollIntoView?.({ block: 'start' });
  }
  function show(i) {
    if (i === shown) return;
    shown = i;
    cells.forEach(({ tab }, k) => { tab.setAttribute('aria-selected', String(k === i)); tab.setAttribute('tabindex', k === i ? '0' : '-1'); });
    stageEl.setAttribute('aria-labelledby', cells[i].tab.id);
    drawStage();
  }
  function drawStage() {
    // New data draws the open stage again, so the focused control is found again by its place among the same labels.
    const controls = () => [...(stageEl.querySelectorAll?.('button,input,a,[tabindex="0"]') || [])];
    const label = (n) => n.getAttribute('aria-label') || n.textContent;
    const active = globalThis.document?.activeElement, inside = active && stageEl.contains?.(active) && active !== stageEl;
    const place = inside && controls().filter((n) => label(n) === label(active)).indexOf(active);
    S.release();
    stageEl.replaceChildren(plain.say(`s.${stages[shown].id}`));
    progress = stages[shown].draw(stageEl) || null;
    if (inside) controls().filter((n) => label(n) === label(active))[Math.max(0, place)]?.focus({ preventScroll: true });
  }
  const route = () => {
    if (!/^#engine(?:\/|$)/.test(globalThis.location?.hash || '') && shown >= 0) return;
    const i = inAddress();
    if (i >= 0) show(i);
    else if (shown < 0) show(stages.findIndex((s) => s.id === DEFAULT_STAGE));
  };
  // The tab of the page leads to #engine. The address then gets the stage that is open, so that it can be shared.
  const nameStage = (e) => { if (e.detail?.view === 'engine' && location.hash === '#engine' && shown >= 0) history.replaceState(null, '', `#engine/${stages[shown].id}`); };
  /** Something arrived: redraws what shows it, and nothing else. */
  function arrived(...what) {
    if (destroyed) return;
    const shows = (s) => s.needs.some((need) => what.includes(need));
    stages.forEach((s, i) => { if (shows(s)) fill(i); });
    drawFrame();
    if (shown >= 0 && shows(stages[shown])) drawStage();
  }

  // ── Files ──
  const json = (res) => (res.ok ? res.json() : null);
  const FILES = {
    sim: () => fetch('/forge-status.json', { credentials: 'same-origin' }).then(json).then(summarizeForgeStatus),
    bench: () => fetch('/bench-v1.json', { credentials: 'same-origin' }).then(json).then(summarizeBench),
    journal: () => Promise.resolve(opts.loadChronicle ? opts.loadChronicle() : fetch('/chronicle.json', { credentials: 'same-origin' }).then(json)).then(parts.summarizeJournal),
    r7: () => fetch('/data/engine-r7.json', { credentials: 'same-origin' }).then(json).then(r7mod.summarizeEngineR7),
  };
  const loadFile = async (key) => { state[key] = await FILES[key]().catch(() => null); arrived(key); };

  async function loadIndex() {
    const mine = ++loads;
    state.sourceMode = 'loading';
    state.errorMsg = '';
    drawFrame();
    let next;
    try {
      const res = await fetch('/engine.bin', { credentials: 'same-origin' });
      if (res.status === 404) next = { sourceMode: 'awaiting', parsed: null, chainStatus: null, attestation: inspectAttestationHeaders(res.headers) };
      else if (!res.ok) next = { sourceMode: 'error', errorMsg: `/engine.bin returned HTTP ${res.status}` };
      else {
        const parsed = parsePpleIndex(await res.arrayBuffer());
        next = { sourceMode: 'r2', parsed, chainStatus: await verifyHashChain(parsed.episodes, parsed.header.chainTipSha256), attestation: inspectAttestationHeaders(res.headers), selectedEpochId: null };
      }
    } catch (err) {
      next = { sourceMode: 'error', errorMsg: `/engine.bin: ${err?.message || err}` };
    }
    if (mine !== loads || destroyed) return; // a newer refresh or a local file took its place
    Object.assign(state, next);
    if (state.sourceMode === 'r2') state.shardsByEpoch.clear();
    const shards = loadShards();
    arrived('index', 'nodes');
    await shards;
  }
  const loadShards = () => Promise.all([...new Set((state.parsed?.episodes || []).map((e) => e.epochId))].map(loadShard));

  async function loadShard(epochId) {
    const status = state.shardsByEpoch.get(epochId)?.status;
    if (status === 'ready' || status === 'loading') return;
    if (state.sourceMode === 'local') {
      state.shardsByEpoch.set(epochId, { status: 'awaiting', error: `Local inspection mode: drop engine-nodes-${epochId}.bin via INSPECT LOCAL .BIN to view shard nodes.` });
      return;
    }
    const pending = { status: 'loading' };
    state.shardsByEpoch.set(epochId, pending);
    const url = `/engine-nodes-${Number(epochId)}.bin`;
    let next;
    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      if (res.status === 404) next = { status: 'awaiting', error: `Shard ${url} not yet published (404 awaiting_attested_pple_v1).` };
      else if (!res.ok) next = { status: 'error', error: `Shard ${url} returned HTTP ${res.status}.` };
      else next = { status: 'ready', data: parsePpleShard(await res.arrayBuffer()), attestation: inspectAttestationHeaders(res.headers) };
    } catch (err) {
      next = { status: 'error', error: err?.message || String(err) };
    }
    // A local index or a refresh drops the pending entry; what arrives after that belongs to the old index.
    if (state.shardsByEpoch.get(epochId) !== pending) return;
    state.shardsByEpoch.set(epochId, next);
    arrived('nodes');
  }
  async function loadEpochShard(epochId) {
    state.selectedEpochId = epochId;
    await loadShard(epochId);
    arrived('nodes');
  }

  async function handleLocalFile(file) {
    if (!file) return;
    const local = { source: 'local-ram', hasEd25519Header: false, ed25519Sig: '', etag: file.name };
    try {
      const buf = await file.arrayBuffer();
      if (buf.byteLength < HEADER_BYTES + 4) throw ppleError(1, 'File smaller than 68-byte minimum PPLE v1 binary');
      if (new DataView(buf).getUint16(6, true) === PPLE_KIND_SHARD) {
        const shard = parsePpleShard(buf);
        state.shardsByEpoch.set(shard.header.epochId, { status: 'ready', data: shard, attestation: local });
        state.selectedEpochId = shard.header.epochId;
      } else {
        const parsed = parsePpleIndex(buf);
        const chainStatus = await verifyHashChain(parsed.episodes, parsed.header.chainTipSha256);
        loads++;
        Object.assign(state, { sourceMode: 'local', parsed, chainStatus, attestation: local });
        // Shards from R2 belong to the published index, not to this file. Shards opened from disk stay.
        for (const [id, shard] of state.shardsByEpoch) {
          if (shard.attestation?.source !== 'local-ram') state.shardsByEpoch.delete(id);
        }
        if (!state.shardsByEpoch.has(state.selectedEpochId)) state.selectedEpochId = null;
        loadShards();
      }
      state.errorMsg = '';
    } catch (err) {
      state.errorMsg = `Local PPLE inspection failed: ${err?.message || err}`;
    }
    arrived('index', 'nodes');
  }

  function refresh() { return Promise.all([loadIndex(), ...Object.keys(FILES).map(loadFile)]); }

  // ── The forgeries run in short pieces after the first paint, and stop while the page is hidden ──
  function rest(phase) {
    if (phase === 'two') arrived('attack');
    else {
      fill(stages.findIndex((s) => s.id === 'attack'));
      progress?.();
      if (phase === 'three' && state.attack.three.done && stages[shown]?.id === 'attack') stageEl.firstChild?.replaceWith(plain.say('s.attack')); // it now knows the count
    }
    return new Promise((go, stop) => {
      const next = () => { if (destroyed) stop(new Error('closed')); else if (paused) waiting.push(next); else go(); };
      setTimeout(next, 0);
    });
  }
  async function attack() {
    try {
      Object.assign(stage0, await parts.loadStage0());
      if (destroyed) return;
      state.attack = {};
      await parts.sweep(stage0.runner, state.attack, rest);
    } catch {
      if (!destroyed && !state.attack?.two?.done) { state.attack = null; arrived('attack'); }
    }
  }

  stages.forEach((_, i) => fill(i));
  drawFrame();
  route();
  globalThis.window?.addEventListener?.('hashchange', route);
  globalThis.window?.addEventListener?.('ppl:view-change', nameStage);
  setTimeout(() => { if (!destroyed) attack(); }, 60);
  await refresh();
  return {
    refresh,
    loadEpochShard,
    getState: () => state,
    setPaused: (nextPaused) => {
      const reopened = paused && !nextPaused;
      paused = Boolean(nextPaused);
      if (!reopened) return;
      waiting.splice(0).forEach((next) => next());
      for (const key of Object.keys(FILES)) if (state[key] === null) loadFile(key);
      if (state.sourceMode === 'error') loadIndex();
    },
    destroy: () => {
      destroyed = true;
      stopRounds?.();
      waiting.splice(0).forEach((next) => next());
      S.release();
      globalThis.window?.removeEventListener?.('hashchange', route);
      globalThis.window?.removeEventListener?.('ppl:view-change', nameStage);
      rootEl.textContent = '';
    },
  };
}
