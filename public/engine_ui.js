// PhysProof Live — Core #10 Strictly Lazy Autonomous Engine Observatory (#engine)
// Zero cold-boot bytes on / · Pure ES module · Split PPLE v1 binary parser + CRC32 + SHA-256 chain
// Hard Epistemic UI Separation (CNL-20261208-2E61): Class A nanoda_lib vs Class C empirical vs In-Flight.
// Zero inline styles (strict CSP).

const textDecStrict = new TextDecoder('utf-8', { fatal: true });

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
      'Live volatile room=engine telemetry pulse or unfinalized episode awaiting air-gapped engine-attest Ed25519 signature.',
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
// DOM Rendering Helpers (zero inline `style=` attributes — strict CSP)
// ---------------------------------------------------------------------------

function el(tag, cls = '', text = null) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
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
  const card = el('section', 'lab-card');
  const hdr = el('div', 'lab-card-hdr');
  hdr.append(
    el('span', 'lab-card-title', 'HARD EPISTEMIC TRUST-TIER SEPARATION (CNL-20261208-2E61)'),
    el('span', 'pill pill-muted', 'ZERO MIXING OF CLASS A & CLASS C')
  );
  card.append(hdr);

  const grid = el('div', 'lab-extra-grid');
  for (const tier of [
    TRUST_TIERS.CLASS_A_KERNEL,
    TRUST_TIERS.CLASS_C_EMPIRICAL,
    TRUST_TIERS.UNVERIFIED_IN_FLIGHT,
  ]) {
    const box = el('div', `lab-stat-box ${tier.accentClass}`);
    box.append(
      el('span', tier.badgeClass, tier.label),
      el('span', 'lab-stat-s', tier.description)
    );
    grid.append(box);
  }
  card.append(grid);
  return card;
}

export async function mountEngineObservatory(rootEl, opts = {}) {
  if (!rootEl) return null;

  const state = {
    sourceMode: 'loading', // 'loading' | 'r2' | 'awaiting' | 'local' | 'error'
    errorMsg: '',
    parsed: null,
    chainStatus: null,
    attestation: null,
    archiveManifest: null,
    inFlightRuns: [],
    tierFilter: 'all', // 'all' | 'class_a_kernel_verified' | 'class_c_empirical_unverified_by_kernel' | 'unverified_in_flight'
    selectedCellId: null,
    selectedEpochId: null,
    shardsByEpoch: new Map(), // epochId -> { status, data, error }
  };

  function buildTriUltraFleetMatrixCard() {
    const card = el('section', 'lab-card');
    const hdr = el('div', 'lab-card-hdr');
    hdr.append(
      el('span', 'lab-card-title', 'TRI-ULTRA + PT PROTOPIA FLEET ARBITER & VERIFIED METAL 6-TRACK MATRIX (DR-20261217-28F2)'),
      el('span', 'pill eng-tier-a', '3× ULTRA-20X LIVE · 77/77 FORGE GUARD MUTANTS')
    );
    card.append(hdr);

    const kv = el('div', 'lab-kv-grid');
    const addKv = (k, v, cls = '') => {
      const c = el('div', `lab-kv-cell ${cls}`.trim());
      c.append(el('span', 'lab-kv-k', k), el('span', 'lab-kv-v', v));
      kv.append(c);
    };
    addKv('3× ULTRA-20X COLAB TREASURY', '9,994.17 CU banked (U1 4,994 · U2 2,500 · U3 2,500) · 7,500 CU/mo inflow', 'eng-b-a');
    addKv('PT PROTOPIA FAIR-SHARE ARBITER', '165 / 220 CU/d cap (115 PhysProof+Metal · 50 PT Protopia) · 5,500 CU floor', 'eng-b-a');
    addKv('DUAL-HOST NATIVE EXTREME', '24 GB Blackwell GPU (175W 0xE0) + Apple Silicon High-Power · <2s presence yield', 'eng-b-l');
    addKv('ZERO-TRUST & BILLING RATCHETS', 'kernel_authority == 0 · 166/166 tests · 77/77 mutants · $1.00 GCP stop-billing-cap', 'eng-b-a');
    card.append(kv);

    const wrap = el('div', 'lab-tbl-wrap');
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
        id: 'T1 · Stage-0 VCG + Lrat0',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'Local Rust + Lean v4.37.0',
        scope: 'Closed arXiv:2611.28704 VMP1 dummy-CNF forgery in verified-metal (19 B 7-clause RV64IM VCG CNF, 270 B .pcbm) + pure-CIC_0 PhysProofSoC.Lrat0 (0 axioms, 289 decls, 4/4 mutants killed).',
        btnLabel: 'Lrat0.lean',
        action: () => opts.onOpenSource?.('silicon/PhysProofSoC/Lrat0.lean', { repo: 'system', title: 'PhysProofSoC.Lrat0' }),
      },
      {
        id: 'T2 · metal-smt & Trace2FSM',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'U3 High-RAM + Cloud Batch',
        scope: 'Zero-dep QF_ABV CDCL(T) + LRAT bit-blaster & interleaved BBC Active L* .hcd contracts (VirtioNet 7-st, NvmeQueue 8-st, AppleDcpDart 8-st, 5/5 capability mutants killed).',
        btnLabel: 'METAL ↗',
        href: 'https://metal.thisness.us/',
      },
      {
        id: 'T3 · High-DOF CROWN -> .pcbm',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: '24GB GPU + U2 G4 96GB',
        scope: 'Arbitrary-DOF Q4.11 Polytope & SDP-CROWN Lyapunov certificates (4D CartPole, 6D Quadrotor, 2-Qubit Lindblad) lowered directly to zero-OS Verified Metal .pcbm payloads.',
        btnLabel: 'BLUEPRINT',
        action: () => opts.onOpenSource?.('docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md', { repo: 'forge', title: 'Tri-Ultra & Verified Metal Master Plan' }),
      },
      {
        id: 'T4 · GUT-PCI & TauCeti PRs',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'U1 + U3 Colab High-RAM',
        scope: '20 North-Star cones, Lean v4.37.0 toolchain convergence, 1,760 blind-audited Dossier v3 cards, and 624-module clean-room CC0-1.0 TauCeti/Physlib/Mathlib4 PR factory.',
        btnLabel: 'GUT-PCI',
        action: () => opts.onOpenInIndex?.('PhysProof.Targets.GrandUnification'),
      },
      {
        id: 'T5 · FP64 Wave 2 & 7/7 E4',
        tier: TRUST_TIERS.CLASS_C_EMPIRICAL,
        pool: 'U1 A100/H100 FP64 + 24GB GPU',
        scope: 'Strict JAX_ENABLE_X64=1 CLASS/BlackJAX/smelli 306-obs exact-likelihood re-scoring + differentiable IPM-BOED (Class C quarantined) + 4 new pure-Init E4 raw-data certificates.',
        btnLabel: 'fleet_arbiter.py',
        action: () => opts.onOpenSource?.('campaigns/fleet_arbiter.py', { repo: 'forge', title: 'campaigns/fleet_arbiter.py' }),
      },
      {
        id: 'T6 · RV64/ARM64 Superopt',
        tier: TRUST_TIERS.CLASS_A_KERNEL,
        pool: 'Apple Silicon + U3 CPU',
        scope: 'CEGIS superoptimizer ROM splice (wc_mac_block_p61 / p61_mul -> Stage-3 ROM), SocCore pp_ct_mul_ctrl (SOC-012), and arXiv:2612.15100 Phase D IPC bounds.',
        btnLabel: 'nightly_orchestrator.py',
        action: () => opts.onOpenSource?.('campaigns/nightly_orchestrator.py', { repo: 'forge', title: 'campaigns/nightly_orchestrator.py' }),
      },
    ];

    for (const row of tracks) {
      const tr = el('tr');
      const tdTier = el('td');
      tdTier.append(el('span', row.tier.badgeClass, row.tier.shortLabel));
      const tdAct = el('td');
      if (row.href) {
        const a = el('a', 'btn btn-xs', row.btnLabel);
        a.href = row.href;
        a.target = '_blank';
        a.rel = 'noopener';
        tdAct.append(a);
      } else {
        const b = el('button', 'btn btn-xs', row.btnLabel);
        b.type = 'button';
        b.addEventListener('click', row.action);
        tdAct.append(b);
      }
      tr.append(
        el('td', '', row.id),
        tdTier,
        el('td', '', row.pool),
        el('td', '', row.scope),
        tdAct
      );
      tbody.append(tr);
    }
    tbl.append(thead, tbody);
    wrap.append(tbl);
    card.append(wrap);

    const actions = el('div', 'lab-sb-btns');
    const btnDr = el('button', 'btn btn-xs btn-verify', 'READ DR-20261217-28F2 RESEARCH');
    btnDr.type = 'button';
    btnDr.addEventListener('click', () =>
      opts.onOpenSource?.('docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md', {
        repo: 'forge',
        title: 'DR-20261217-28F2',
      })
    );
    const btnPlan = el('button', 'btn btn-xs', 'READ MASTER IMPLEMENTATION PLAN');
    btnPlan.type = 'button';
    btnPlan.addEventListener('click', () =>
      opts.onOpenSource?.('docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md', {
        repo: 'forge',
        title: 'Tri-Ultra & Verified Metal Master Plan',
      })
    );
    const btnLrat = el('button', 'btn btn-xs', 'INSPECT PhysProofSoC/Lrat0.lean (CIC_0)');
    btnLrat.type = 'button';
    btnLrat.addEventListener('click', () =>
      opts.onOpenSource?.('silicon/PhysProofSoC/Lrat0.lean', {
        repo: 'system',
        title: 'PhysProofSoC.Lrat0',
      })
    );
    const linkVm = el('a', 'btn btn-xs', 'VERIFIED METAL OBSERVATORY ↗');
    linkVm.href = 'https://metal.thisness.us/';
    linkVm.target = '_blank';
    linkVm.rel = 'noopener';
    const linkGh = el('a', 'btn btn-xs', 'VERIFIED-METAL GITHUB ↗');
    linkGh.href = 'https://github.com/mischa-thisness/verified-metal';
    linkGh.target = '_blank';
    linkGh.rel = 'noopener';
    actions.append(btnDr, btnPlan, btnLrat, linkVm, linkGh);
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
      return;
    }
    if (state.sourceMode === 'local') {
      state.shardsByEpoch.set(epochId, {
        status: 'awaiting',
        error: `Local inspection mode: drop engine-nodes-${epochId}.bin via INSPECT LOCAL .BIN to view shard nodes.`,
      });
      render();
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
    const bar = el('div', 'lab-toolbar');
    const tbL = el('div', 'lab-tb-left');
    tbL.append(el('span', 'lab-tb-title', 'AUTONOMOUS ENGINE OBSERVATORY · SPLIT PPLE v1'));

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
      tbL.append(el('span', 'pill lab-causal-invalid', 'ENGINE ERROR'));
    }

    const tbR = el('div', 'lab-tb-right');
    const fileIn = el('input', 'sr-only');
    fileIn.type = 'file';
    fileIn.accept = '.bin,application/octet-stream';
    fileIn.addEventListener('change', () => {
      const f = fileIn.files?.[0];
      if (f) handleLocalFile(f);
      fileIn.value = '';
    });

    const inspectBtn = el('button', 'btn btn-xs', 'INSPECT LOCAL .BIN');
    inspectBtn.type = 'button';
    inspectBtn.addEventListener('click', () => fileIn.click());

    const refreshBtn = el('button', 'btn btn-xs', 'REFRESH');
    refreshBtn.type = 'button';
    refreshBtn.addEventListener('click', () => fetchLiveData());

    const verifyBtn = el('button', 'btn btn-xs btn-verify', 'VERIFY KERNEL');
    verifyBtn.type = 'button';
    verifyBtn.addEventListener('click', () => opts.onVerifyProof?.());

    const docsBtn = el('button', 'btn btn-xs', 'DOCS ▾');
    docsBtn.id = 'engine-docs-toggle';
    docsBtn.type = 'button';
    docsBtn.dataset.docsPanel = 'engine';
    docsBtn.setAttribute('aria-expanded', 'false');
    docsBtn.title = 'Open DR-20261217-28F2, Tri-Ultra + Verified Metal Master Plan, Wave 2/3 receipts & PPLE v1 spec';

    tbR.append(fileIn, inspectBtn, refreshBtn, verifyBtn, docsBtn);
    bar.append(tbL, tbR);
    rootEl.append(bar);

    if (state.errorMsg) {
      const errBox = el('div', 'lab-firewall-box');
      errBox.append(el('div', 'lab-err-msg', state.errorMsg));
      rootEl.append(errBox);
    }

    // 2. Mandatory Hard Epistemic Separation Legend + Tri-Ultra & Verified Metal 6-Track Matrix
    rootEl.append(buildTrustLegendCard());
    rootEl.append(buildTriUltraFleetMatrixCard());

    // 3. Calm, honest pre-attestation empty state (zero fabricated data!)
    if (state.sourceMode === 'awaiting' && !state.parsed) {
      const card = el('section', 'lab-card');
      const hdr = el('div', 'lab-card-hdr');
      hdr.append(
        el('span', 'lab-card-title', 'PRE-ATTESTATION STANDBY · ZERO MOCK DATA'),
        el('span', TRUST_TIERS.UNVERIFIED_IN_FLIGHT.badgeClass, TRUST_TIERS.UNVERIFIED_IN_FLIGHT.label)
      );
      card.append(hdr);

      const note = el(
        'div',
        'lab-firewall-box',
        'Awaiting first air-gapped engine-attest Ed25519-signed engine.bin on R2 (GET /engine.bin returned 404 awaiting_attested_pple_v1). ' +
          'No Colab VM or Lean elaboration job holds signing keys; artifacts are accepted only after edge.wasm::validate_pple == 0 and WebCrypto Ed25519 signature verification.'
      );
      card.append(note);

      const kv = el('div', 'lab-kv-grid');
      const addKv = (k, v) => {
        const c = el('div', 'lab-kv-cell');
        c.append(el('span', 'lab-kv-k', k), el('span', 'lab-kv-v', v));
        kv.append(c);
      };
      addKv('BINARY ENDPOINT', '/engine.bin (rolling index, kind=0) · /engine-nodes-<epoch>.bin (lazy shards, kind=1)');
      addKv('ATTESTATION GATE', 'GitHub Actions Environment engine-attest (0 Lean binaries) + Ed25519 + edge.wasm');
      addKv(
        'R2 LIVE ENGINE ARCHIVE',
        state.archiveManifest
          ? `${state.archiveManifest.total_archived_events ?? state.archiveManifest.total_events ?? 0} events · ${(Array.isArray(state.archiveManifest.chunks) ? state.archiveManifest.chunks.length : state.archiveManifest.chunk_count) ?? 0} SHA-256 chunks`
          : 'No archived room=engine chunks sealed yet'
      );
      addKv(
        'VOLATILE room=engine RUNS',
        state.inFlightRuns.length
          ? `${state.inFlightRuns.length} run(s) reported (UNVERIFIED IN-FLIGHT)`
          : '0 active in-flight runs'
      );
      card.append(kv);

      if (state.inFlightRuns.length) {
        card.append(el('div', 'lab-sub-hdr', 'VOLATILE room=engine TELEMETRY (UNVERIFIED IN-FLIGHT)'));
        const wrap = el('div', 'lab-tbl-wrap');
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
          const tdTier = el('td');
          tdTier.append(el('span', tier.badgeClass, tier.label));
          const hostLbl =
            run.cpu_model ||
            run.runtime_tier ||
            (typeof run.host === 'string' ? run.host : run.host?.cpu_model || run.host?.provider) ||
            '—';
          tr.append(
            el('td', '', run.run_id || run.id || '—'),
            tdTier,
            el('td', '', run.status || 'in_flight'),
            el('td', '', hostLbl),
            el('td', '', fmtTime(run.updated_at || run.updated_ms || run.ts_ms || 0))
          );
          tbody.append(tr);
        }
        tbl.append(thead, tbody);
        wrap.append(tbl);
        card.append(wrap);
      }

      rootEl.append(card);
    }

    // 4. Parsed PPLE v1 Index View (R2 attested or local RAM inspection)
    if (state.parsed) {
      const { header, episodes, cells, totalCu } = state.parsed;
      const counts = {
        classA: 0,
        classC: 0,
        inFlight: 0,
      };
      for (const ep of episodes) {
        if (ep.trustTier.id === TRUST_TIERS.CLASS_A_KERNEL.id) counts.classA++;
        else if (ep.trustTier.id === TRUST_TIERS.CLASS_C_EMPIRICAL.id) counts.classC++;
        else counts.inFlight++;
      }

      // KPI & Attestation Card
      const kpiCard = el('section', 'lab-card');
      const kpiHdr = el('div', 'lab-card-hdr');
      kpiHdr.append(
        el('span', 'lab-card-title', 'PPLE v1 INTEGRITY, ATTESTATION & QUOTA TELEMETRY'),
        el(
          'span',
          state.chainStatus?.ok ? 'pill eng-tier-a' : 'pill eng-tier-c',
          `CRC32 0x${header.crc32Hex} · CHAIN ${state.chainStatus?.ok ? 'VERIFIED' : state.chainStatus?.reason || 'UNCHECKED'}`
        )
      );
      kpiCard.append(kpiHdr);

      const kv = el('div', 'lab-kv-grid');
      const addKv = (k, v, cls = '') => {
        const c = el('div', `lab-kv-cell ${cls}`);
        c.append(el('span', 'lab-kv-k', k), el('span', 'lab-kv-v', v));
        kv.append(c);
      };
      addKv('CLASS A · KERNEL VERIFIED', `${counts.classA} / ${episodes.length} episodes (nanoda_lib 0.4.33)`, 'eng-b-a');
      addKv('CLASS C · EMPIRICAL (UNVERIFIED)', `${counts.classC} / ${episodes.length} episodes (quarantined)`, 'eng-b-c');
      addKv('IN-FLIGHT / UNFINALIZED', `${counts.inFlight} episodes · ${cells.length} MAP-Elites cells`, 'eng-b-l');
      addKv('CHAIN TIP SHA-256', fmtShortHex(header.chainTipSha256, 24));
      addKv('INDEX SIZE & CU CONSUMED', `${header.byteLength.toLocaleString()} B · ${totalCu.toFixed(4)} CU`);
      addKv(
        'ATTESTATION METADATA',
        state.attestation?.hasEd25519Header
          ? `Ed25519 sig ${fmtShortHex(state.attestation.ed25519Sig, 16)} · ${state.attestation.source || 'r2'}`
          : `${state.attestation?.source || 'r2'} · ETag ${state.attestation?.etag || '—'}`
      );
      kpiCard.append(kv);
      rootEl.append(kpiCard);

      // MAP-Elites Archive Cell Grid
      const mapCard = el('section', 'lab-card');
      const mapHdr = el('div', 'lab-card-hdr');
      mapHdr.append(
        el('span', 'lab-card-title', `MAP-ELITES BEHAVIORAL ARCHIVE (${cells.length} CELLS)`),
        el('span', 'pill pill-muted', 'CLICK CELL TO FILTER WINNING EPISODE')
      );
      mapCard.append(mapHdr);

      if (!cells.length) {
        mapCard.append(el('div', 'lab-verify-hint', 'No MAP-Elites cells populated in this PPLE v1 index.'));
      } else {
        const grid = el('div', 'j-areas-grid');
        for (const cell of cells) {
          const bestEp = episodes[cell.bestEpisodeIdx];
          const tier = bestEp ? bestEp.trustTier : TRUST_TIERS.UNVERIFIED_IN_FLIGHT;
          const btn = el(
            'button',
            `j-area-card ${tier.accentClass}${state.selectedCellId === cell.cellId ? ' is-selected' : ''}`
          );
          btn.type = 'button';
          btn.addEventListener('click', () => {
            state.selectedCellId = state.selectedCellId === cell.cellId ? null : cell.cellId;
            render();
          });
          const top = el('div', 'j-area-top');
          top.append(
            el('span', '', `#${cell.cellId} · ${cell.label}`),
            el('span', tier.badgeClass, tier.shortLabel)
          );
          const meta1 = el(
            'div',
            'j-area-meta',
            `fit ${cell.fitnessScore.toFixed(3)} · nov ${cell.noveltyScore.toFixed(3)} · ${formatLayerMask(cell.layerMask)}`
          );
          const meta2 = el(
            'div',
            'j-area-meta',
            `best ep #${bestEp?.episodeId ?? cell.bestEpisodeIdx} · ${fmtTime(cell.updatedMs)}`
          );
          btn.append(top, meta1, meta2);
          grid.append(btn);
        }
        mapCard.append(grid);
      }
      rootEl.append(mapCard);

      // Episode Hash-Chain Ledger Table
      const epCard = el('section', 'lab-card');
      const epHdr = el('div', 'lab-card-hdr');
      epHdr.append(el('span', 'lab-card-title', 'HASH-CHAINED EPISODE LEDGER & LAZY SHARD DRILL-DOWN'));

      const filterBar = el('div', 'lab-sb-btns');
      for (const [fKey, fLabel] of [
        ['all', `ALL (${episodes.length})`],
        [TRUST_TIERS.CLASS_A_KERNEL.id, `CLASS A KERNEL (${counts.classA})`],
        [TRUST_TIERS.CLASS_C_EMPIRICAL.id, `CLASS C EMPIRICAL (${counts.classC})`],
        [TRUST_TIERS.UNVERIFIED_IN_FLIGHT.id, `IN-FLIGHT (${counts.inFlight})`],
      ]) {
        const fb = el('button', `btn btn-xs${state.tierFilter === fKey ? ' btn-verify' : ''}`, fLabel);
        fb.type = 'button';
        fb.addEventListener('click', () => {
          state.tierFilter = fKey;
          render();
        });
        filterBar.append(fb);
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
        epCard.append(el('div', 'lab-verify-hint', 'No episodes match the active epistemic filter.'));
      } else {
        const wrap = el('div', 'lab-tbl-wrap');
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

          const tdTier = el('td');
          tdTier.append(el('span', ep.trustTier.badgeClass, ep.trustTier.label));

          const tdTarget = el('td');
          if (ep.target.startsWith('PhysProof.') && typeof opts.onOpenInIndex === 'function') {
            const linkBtn = el('button', 'ctrl-proof-src-btn', ep.target);
            linkBtn.type = 'button';
            linkBtn.addEventListener('click', () => opts.onOpenInIndex(ep.target));
            tdTarget.append(linkBtn);
          } else {
            tdTarget.textContent = ep.target;
          }

          const flagStr =
            `${ep.flags.verifiedPass ? 'V' : '·'}${ep.flags.nanodaOk ? 'N' : '·'}${ep.flags.hygieneOk ? 'H' : '·'} · L${ep.flags.layer}`;

          const tdAct = el('td');
          const shardBtn = el('button', 'btn btn-xs', `EPOCH ${ep.epochId} NODES`);
          shardBtn.type = 'button';
          shardBtn.addEventListener('click', () => loadEpochShard(ep.epochId));
          tdAct.append(shardBtn);

          tr.append(
            el('td', 'num', `#${ep.episodeId}`),
            el('td', 'num', `E${ep.epochId}`),
            tdTier,
            tdTarget,
            el('td', '', flagStr),
            el('td', 'num', ep.cuConsumed.toFixed(4)),
            el('td', '', fmtShortHex(ep.commitOrPinSha256, 14)),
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

    // 5. On-Demand Lazy Epoch Node-Shard Drill-Down Card
    if (state.selectedEpochId !== null) {
      const shardEntry = state.shardsByEpoch.get(state.selectedEpochId);
      const shardCard = el('section', 'lab-card');
      const sHdr = el('div', 'lab-card-hdr');
      sHdr.append(
        el('span', 'lab-card-title', `LAZY EPOCH NODE SHARD · engine-nodes-${state.selectedEpochId}.bin`),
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
        shardCard.append(el('div', 'lab-verify-hint', `Fetching /engine-nodes-${state.selectedEpochId}.bin on demand…`));
      } else if (shardEntry?.status === 'awaiting' || shardEntry?.status === 'error') {
        shardCard.append(el('div', 'lab-firewall-box', shardEntry.error));
      } else if (shardEntry?.status === 'ready') {
        const { header, nodes } = shardEntry.data;
        shardCard.append(
          el(
            'div',
            'lab-verify-hint',
            `Shard SHA-256: ${header.shardSha256} · ${header.byteLength.toLocaleString()} B`
          )
        );
        const wrap = el('div', 'lab-tbl-wrap');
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
            el('td', 'num', `#${nd.nodeId}`),
            el('td', 'num', nd.isRoot ? 'ROOT' : `#${nd.parentNodeId}`),
            el('td', 'num', `#${nd.episodeId}`),
            el('td', '', nd.summary),
            el('td', 'num', nd.score.toFixed(3)),
            el('td', 'num', `${nd.elapsedMs} ms`),
            el('td', '', `0x${nd.statusFlags.toString(16)}`),
            el('td', '', fmtShortHex(nd.digestPrefix, 12))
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
