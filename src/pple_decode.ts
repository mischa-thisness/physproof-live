/**
 * PhysProof Live — Zero-Dependency Split PPLE v1 Binary Decoder (for Edge /engine.json & MCP)
 *
 * Strictly read-only, bounds-checked decoder for split PPLE v1 rolling indexes
 * (`engine.bin`, kind=0) and epoch node shards (`engine-nodes-<epoch>.bin`, kind=1),
 * matching `src/edge.wasm::validate_pple` and `public/engine_ui.js::parsePpleIndex/Shard`.
 *
 * Enforces CNL-20261208-2E61 hard epistemic trust-tier separation:
 *   - `class_a_kernel_verified`: verified_pass + nanoda_ok + hygiene_ok (and zero Class-C target marker)
 *   - `class_c_empirical_unverified_by_kernel`: explicit Class C / Wave 2 / empirical markers or !nanoda_ok
 *   - `unverified_in_flight`: unfinalized / volatile episodes
 */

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

const textDecStrict = new TextDecoder('utf-8', { fatal: true });

const CLASS_C_TARGET_RE =
  /(?:^|[:/._\-\s])(?:class_c_empirical_unverified_by_kernel|class[_-]?c|wave2|mvw2|empirical)(?:$|[:/._\-\s])/i;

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

function toUint8Array(buf: ArrayBuffer | ArrayBufferView): Uint8Array {
  if (buf instanceof Uint8Array) return buf;
  if (ArrayBuffer.isView(buf)) return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  return new Uint8Array(buf);
}

function bytesToHex(u8: Uint8Array): string {
  let out = '';
  for (let i = 0; i < u8.length; i++) {
    out += u8[i].toString(16).padStart(2, '0');
  }
  return out;
}

function ieeeCrc32(u8: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < u8.length; i++) {
    crc = CRC32_TABLE[(crc ^ u8[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function decodePoolString(
  u8: Uint8Array,
  strOff: number,
  strLen: number,
  relOff: number,
  byteLen: number
): string {
  if (relOff + byteLen > strLen) {
    throw new Error(`pple_string_oob:${relOff}+${byteLen}>${strLen}`);
  }
  return textDecStrict.decode(u8.subarray(strOff + relOff, strOff + relOff + byteLen));
}

export type PpleTrustTierId =
  | 'class_a_kernel_verified'
  | 'class_c_empirical_unverified_by_kernel'
  | 'unverified_in_flight';

// Prototypes, and runs of the tools themselves. Early files flagged some of them as kernel verified, but no kernel checked a theorem here.
const TOOL_RUN_TARGET_RE =
  /^(?:VerifiedMetal\.Stage0\.(?:AArch64El2Vcg|X86_64VmxVcg)|PhysProofSystem\.Noetheron\.|PhysProofForge\.CoAnchors\.|PhysProofLive\.)/;

export function classifyPpleTrustTier(target: string, rawFlags: number): PpleTrustTierId {
  if (CLASS_C_TARGET_RE.test(target) || TOOL_RUN_TARGET_RE.test(target)) {
    return 'class_c_empirical_unverified_by_kernel';
  }
  const verifiedPass = (rawFlags & 0x1) !== 0;
  const nanodaOk = (rawFlags & 0x2) !== 0;
  const hygieneOk = (rawFlags & 0x4) !== 0;
  if (verifiedPass && nanodaOk && hygieneOk) {
    return 'class_a_kernel_verified';
  }
  if (verifiedPass && !nanodaOk && hygieneOk) {
    return 'class_c_empirical_unverified_by_kernel';
  }
  return 'unverified_in_flight';
}

export interface DecodedPpleEpisode {
  index: number;
  episode_id: number;
  timestamp_ms: number;
  timestamp_iso: string | null;
  epoch_id: number;
  target: string;
  trust_tier: PpleTrustTierId;
  flags: {
    raw: number;
    verified_pass: boolean;
    nanoda_ok: boolean;
    hygiene_ok: boolean;
    layer: number;
  };
  cu_consumed: number;
  commit_or_pin_sha256: string;
  prev_episode_sha256: string;
}

export interface DecodedPpleCell {
  cell_id: number;
  best_episode_idx: number;
  fitness_score: number;
  novelty_score: number;
  label: string;
  layer_mask: number;
  updated_ms: number;
}

export interface DecodedPpleIndex {
  schema: 'pple-v1-json';
  header: {
    magic: 'PPLE';
    version: number;
    kind: number;
    episode_count: number;
    cell_count: number;
    chain_tip_sha256: string;
    crc32_hex: string;
    crc_ok: boolean;
    byte_length: number;
  };
  summary: {
    total_episodes: number;
    total_cells: number;
    total_cu: number;
    epochs: number[];
    tier_counts: Record<PpleTrustTierId, number>;
  };
  episodes: DecodedPpleEpisode[];
  cells: DecodedPpleCell[];
}

export interface DecodedPpleNode {
  episode_id: number;
  node_id: number;
  parent_node_id: number;
  is_root: boolean;
  summary: string;
  status_flags: number;
  score: number;
  elapsed_ms: number;
  digest_prefix: string;
}

export interface DecodedPpleShard {
  schema: 'pple-v1-shard-json';
  header: {
    magic: 'PPLE';
    version: number;
    kind: number;
    epoch_id: number;
    node_count: number;
    shard_sha256: string;
    crc32_hex: string;
    crc_ok: boolean;
    byte_length: number;
  };
  nodes: DecodedPpleNode[];
}

export function decodePpleIndex(buffer: ArrayBuffer | ArrayBufferView): DecodedPpleIndex {
  const u8 = toUint8Array(buffer);
  const len = u8.byteLength;
  if (len < HEADER_BYTES + 4) throw new Error(`pple_buffer_too_small:${len}`);
  const dv = new DataView(u8.buffer, u8.byteOffset, len);
  if (dv.getUint32(0, true) !== PPLE_MAGIC) throw new Error('pple_invalid_magic');
  const version = dv.getUint16(4, true);
  const kind = dv.getUint16(6, true);
  if (version !== PPLE_VERSION || kind !== PPLE_KIND_INDEX) {
    throw new Error(`pple_invalid_version_or_kind:${version}/${kind}`);
  }

  const episodeCount = dv.getUint32(8, true);
  const cellCount = dv.getUint32(12, true);
  const episodesOff = dv.getUint32(16, true);
  const cellsOff = dv.getUint32(20, true);
  const strOff = dv.getUint32(24, true);
  const strLen = dv.getUint32(28, true);

  if (episodeCount > MAX_EPISODES) throw new Error(`pple_episode_count_exceeds_cap:${episodeCount}`);
  if (cellCount > MAX_CELLS) throw new Error(`pple_cell_count_exceeds_cap:${cellCount}`);

  const payloadLimit = len - 4;
  const episodesEnd = episodesOff + episodeCount * EPISODE_BYTES;
  if (episodesOff < HEADER_BYTES || (episodesOff & 7) !== 0 || episodesEnd > payloadLimit) {
    throw new Error('pple_episodes_oob');
  }
  const cellsEnd = cellsOff + cellCount * CELL_BYTES;
  if (cellsOff < episodesEnd || (cellsOff & 7) !== 0 || cellsEnd > payloadLimit) {
    throw new Error('pple_cells_oob');
  }
  if (strOff < cellsEnd || strOff + strLen + 4 !== len) {
    throw new Error('pple_string_pool_oob');
  }

  const expectedCrc = dv.getUint32(payloadLimit, true);
  const actualCrc = ieeeCrc32(u8.subarray(0, payloadLimit));
  if (actualCrc !== expectedCrc) {
    throw new Error(`pple_crc32_mismatch:${actualCrc.toString(16)}!=${expectedCrc.toString(16)}`);
  }

  // Validate full UTF-8 pool up front
  textDecStrict.decode(u8.subarray(strOff, strOff + strLen));

  const chainTipSha256 = bytesToHex(u8.subarray(32, 64));
  const episodes: DecodedPpleEpisode[] = new Array(episodeCount);
  const epochSet = new Set<number>();
  const tierCounts: Record<PpleTrustTierId, number> = {
    class_a_kernel_verified: 0,
    class_c_empirical_unverified_by_kernel: 0,
    unverified_in_flight: 0,
  };
  let totalCu = 0;

  for (let i = 0; i < episodeCount; i++) {
    const base = episodesOff + i * EPISODE_BYTES;
    const episodeId = Number(dv.getBigUint64(base + 0, true));
    const timestampMs = Number(dv.getBigUint64(base + 8, true));
    const epochId = dv.getUint32(base + 16, true);
    const targetStrOff = dv.getUint32(base + 20, true);
    const targetStrLen = dv.getUint16(base + 24, true);
    const rawFlags = dv.getUint16(base + 26, true);
    const cuRaw = dv.getFloat32(base + 28, true);
    const cuConsumed = Number.isFinite(cuRaw) ? Math.round(cuRaw * 1e6) / 1e6 : 0;
    const target = decodePoolString(u8, strOff, strLen, targetStrOff, targetStrLen);
    const commitOrPinSha256 = bytesToHex(u8.subarray(base + 32, base + 64));
    const prevEpisodeSha256 = bytesToHex(u8.subarray(base + 64, base + 96));
    const trustTier = classifyPpleTrustTier(target, rawFlags);

    epochSet.add(epochId);
    tierCounts[trustTier] += 1;
    totalCu += cuConsumed;

    let tsIso: string | null = null;
    if (timestampMs > 0 && Number.isFinite(timestampMs)) {
      try {
        tsIso = new Date(timestampMs).toISOString();
      } catch (_) {}
    }

    episodes[i] = {
      index: i,
      episode_id: episodeId,
      timestamp_ms: timestampMs,
      timestamp_iso: tsIso,
      epoch_id: epochId,
      target,
      trust_tier: trustTier,
      flags: {
        raw: rawFlags,
        verified_pass: (rawFlags & 0x1) !== 0,
        nanoda_ok: (rawFlags & 0x2) !== 0,
        hygiene_ok: (rawFlags & 0x4) !== 0,
        layer: (rawFlags >>> 4) & 0xf,
      },
      cu_consumed: cuConsumed,
      commit_or_pin_sha256: commitOrPinSha256,
      prev_episode_sha256: prevEpisodeSha256,
    };
  }

  const cells: DecodedPpleCell[] = new Array(cellCount);
  for (let c = 0; c < cellCount; c++) {
    const base = cellsOff + c * CELL_BYTES;
    const cellId = dv.getUint32(base + 0, true);
    const bestEpisodeIdx = dv.getUint32(base + 4, true);
    if (episodeCount === 0 || bestEpisodeIdx >= episodeCount) {
      throw new Error(`pple_cell_best_idx_oob:${bestEpisodeIdx}>=${episodeCount}`);
    }
    const fitRaw = dv.getFloat32(base + 8, true);
    const novRaw = dv.getFloat32(base + 12, true);
    const labelStrOff = dv.getUint32(base + 16, true);
    const labelStrLen = dv.getUint16(base + 20, true);
    const layerMask = dv.getUint16(base + 22, true);
    const updatedMs = Number(dv.getBigUint64(base + 24, true));
    const label = decodePoolString(u8, strOff, strLen, labelStrOff, labelStrLen);
    cells[c] = {
      cell_id: cellId,
      best_episode_idx: bestEpisodeIdx,
      fitness_score: Number.isFinite(fitRaw) ? Math.round(fitRaw * 1e6) / 1e6 : 0,
      novelty_score: Number.isFinite(novRaw) ? Math.round(novRaw * 1e6) / 1e6 : 0,
      label,
      layer_mask: layerMask,
      updated_ms: updatedMs,
    };
  }

  return {
    schema: 'pple-v1-json',
    header: {
      magic: 'PPLE',
      version,
      kind,
      episode_count: episodeCount,
      cell_count: cellCount,
      chain_tip_sha256: chainTipSha256,
      crc32_hex: actualCrc.toString(16).padStart(8, '0'),
      crc_ok: true,
      byte_length: len,
    },
    summary: {
      total_episodes: episodeCount,
      total_cells: cellCount,
      total_cu: Math.round(totalCu * 1e6) / 1e6,
      epochs: [...epochSet].sort((a, b) => a - b),
      tier_counts: tierCounts,
    },
    episodes,
    cells,
  };
}

export function decodePpleShard(buffer: ArrayBuffer | ArrayBufferView): DecodedPpleShard {
  const u8 = toUint8Array(buffer);
  const len = u8.byteLength;
  if (len < HEADER_BYTES + 4) throw new Error(`pple_shard_too_small:${len}`);
  const dv = new DataView(u8.buffer, u8.byteOffset, len);
  if (dv.getUint32(0, true) !== PPLE_MAGIC) throw new Error('pple_shard_invalid_magic');
  const version = dv.getUint16(4, true);
  const kind = dv.getUint16(6, true);
  const reserved = dv.getUint32(28, true);
  if (version !== PPLE_VERSION || kind !== PPLE_KIND_SHARD || reserved !== 0) {
    throw new Error(`pple_shard_invalid_header:${version}/${kind}/${reserved}`);
  }

  const nodeCount = dv.getUint32(8, true);
  const epochId = dv.getUint32(12, true);
  const nodesOff = dv.getUint32(16, true);
  const strOff = dv.getUint32(20, true);
  const strLen = dv.getUint32(24, true);

  if (nodeCount > MAX_NODES) throw new Error(`pple_shard_node_count_exceeds_cap:${nodeCount}`);
  const payloadLimit = len - 4;
  const nodesEnd = nodesOff + nodeCount * NODE_BYTES;
  if (nodesOff < HEADER_BYTES || (nodesOff & 7) !== 0 || nodesEnd > payloadLimit) {
    throw new Error('pple_shard_nodes_oob');
  }
  if (strOff < nodesEnd || strOff + strLen + 4 !== len) {
    throw new Error('pple_shard_string_pool_oob');
  }

  const expectedCrc = dv.getUint32(payloadLimit, true);
  const actualCrc = ieeeCrc32(u8.subarray(0, payloadLimit));
  if (actualCrc !== expectedCrc) {
    throw new Error(`pple_shard_crc32_mismatch:${actualCrc.toString(16)}!=${expectedCrc.toString(16)}`);
  }

  textDecStrict.decode(u8.subarray(strOff, strOff + strLen));
  const shardSha256 = bytesToHex(u8.subarray(32, 64));
  const nodes: DecodedPpleNode[] = new Array(nodeCount);

  for (let i = 0; i < nodeCount; i++) {
    const base = nodesOff + i * NODE_BYTES;
    const episodeId = Number(dv.getBigUint64(base + 0, true));
    const nodeId = dv.getUint32(base + 8, true);
    const parentNodeId = dv.getUint32(base + 12, true);
    const summaryStrOff = dv.getUint32(base + 16, true);
    const summaryStrLen = dv.getUint16(base + 20, true);
    const statusFlags = dv.getUint16(base + 22, true);
    const scoreRaw = dv.getFloat32(base + 24, true);
    const elapsedMs = dv.getUint32(base + 28, true);
    const digestPrefix = bytesToHex(u8.subarray(base + 32, base + 48));
    const summary = decodePoolString(u8, strOff, strLen, summaryStrOff, summaryStrLen);

    nodes[i] = {
      episode_id: episodeId,
      node_id: nodeId,
      parent_node_id: parentNodeId,
      is_root: parentNodeId === 0xffffffff,
      summary,
      status_flags: statusFlags,
      score: Number.isFinite(scoreRaw) ? Math.round(scoreRaw * 1e6) / 1e6 : 0,
      elapsed_ms: elapsedMs,
      digest_prefix: digestPrefix,
    };
  }

  return {
    schema: 'pple-v1-shard-json',
    header: {
      magic: 'PPLE',
      version,
      kind,
      epoch_id: epochId,
      node_count: nodeCount,
      shard_sha256: shardSha256,
      crc32_hex: actualCrc.toString(16).padStart(8, '0'),
      crc_ok: true,
      byte_length: len,
    },
    nodes,
  };
}
