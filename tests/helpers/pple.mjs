// Builds engine files in the PPLE v1 format and checks them with the real edge.wasm.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const EDGE_WASM_PATH = path.resolve(import.meta.dirname, '..', '..', 'src', 'edge.wasm');

// Written separately from the one in public/engine_ui.js, so that the files also check that one.
export function ieeeCrc32(u8) {
  let crc = 0xffffffff;
  for (let i = 0; i < u8.length; i++) {
    crc ^= u8[i];
    for (let k = 0; k < 8; k++) {
      crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export async function loadEdgeWasm() {
  const bytes = fs.readFileSync(EDGE_WASM_PATH);
  const { instance } = await WebAssembly.instantiate(bytes);
  return instance.exports;
}

export function runValidatePple(e, u8) {
  const ptr = e.scratch_ptr(Math.max(1, u8.length));
  assert.ok(ptr > 0, 'edge.wasm scratch_ptr must succeed');
  new Uint8Array(e.memory.buffer, ptr, u8.length).set(u8);
  return e.validate_pple(u8.length);
}

/** Writes the checksum again after a test has changed the bytes. */
export function resealCrc(arr) {
  const dv = new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
  dv.setUint32(arr.length - 4, ieeeCrc32(arr.subarray(0, arr.length - 4)), true);
  return arr;
}

/** Build a split PPLE v1 rolling index (`engine.bin`, kind=0) matching PPLE_V1_SPEC.md. */
export function buildPpleIndex({ episodes = [], cells = [] } = {}) {
  const enc = new TextEncoder();
  const strChunks = [];
  let strCursor = 0;
  const intern = (s) => {
    const b = enc.encode(s);
    const off = strCursor;
    strChunks.push(b);
    strCursor += b.length;
    return { off, len: b.length };
  };

  const epStrs = episodes.map((ep) => intern(ep.target || 'PhysProof.All'));
  const cellStrs = cells.map((c) => intern(c.label || 'cell-0'));

  const epOff = 64;
  const cellsOff = epOff + episodes.length * 96;
  const strOff = cellsOff + cells.length * 32;
  const totalLen = strOff + strCursor + 4;
  const buf = new ArrayBuffer(totalLen);
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);

  u8[0] = 0x50; u8[1] = 0x50; u8[2] = 0x4c; u8[3] = 0x45; // "PPLE"
  dv.setUint16(4, 1, true);
  dv.setUint16(6, 0, true);
  dv.setUint32(8, episodes.length, true);
  dv.setUint32(12, cells.length, true);
  dv.setUint32(16, epOff, true);
  dv.setUint32(20, cellsOff, true);
  dv.setUint32(24, strOff, true);
  dv.setUint32(28, strCursor, true);

  let chain = Buffer.alloc(32, 0);
  for (let i = 0; i < episodes.length; i++) {
    const ep = episodes[i];
    const base = epOff + i * 96;
    dv.setBigUint64(base + 0, BigInt(ep.id ?? i + 1), true);
    dv.setBigUint64(base + 8, BigInt(ep.ts ?? 1765240000000 + i * 1000), true);
    dv.setUint32(base + 16, ep.epoch ?? 1, true);
    dv.setUint32(base + 20, epStrs[i].off, true);
    dv.setUint16(base + 24, epStrs[i].len, true);
    dv.setUint16(base + 26, ep.flags ?? 0x0067, true);
    dv.setFloat32(base + 28, ep.cu ?? 0.0125, true);
    const commitHash = crypto.createHash('sha256').update(`engine-commit-${i}`).digest();
    u8.set(commitHash, base + 32);
    u8.set(chain, base + 64);
    chain = crypto.createHash('sha256').update(chain).update(commitHash).digest();
  }
  u8.set(chain, 32);

  for (let c = 0; c < cells.length; c++) {
    const cell = cells[c];
    const base = cellsOff + c * 32;
    dv.setUint32(base + 0, cell.cellId ?? c, true);
    dv.setUint32(base + 4, cell.bestEpIdx ?? 0, true);
    dv.setFloat32(base + 8, cell.fitness ?? 0.92, true);
    dv.setFloat32(base + 12, cell.novelty ?? 0.71, true);
    dv.setUint32(base + 16, cellStrs[c].off, true);
    dv.setUint16(base + 20, cellStrs[c].len, true);
    dv.setUint16(base + 22, cell.layerMask ?? 0x0040, true);
    dv.setBigUint64(base + 24, BigInt(cell.updatedMs ?? 1765240005000), true);
  }

  let p = strOff;
  for (const ch of strChunks) {
    u8.set(ch, p);
    p += ch.length;
  }
  return resealCrc(u8);
}

/** Build a split PPLE v1 lazy epoch node shard (`engine-nodes-<epoch>.bin`, kind=1). */
export function buildPpleShard({ epoch = 1, nodes = [] } = {}) {
  const enc = new TextEncoder();
  const strChunks = [];
  let strCursor = 0;
  const intern = (s) => {
    const b = enc.encode(s);
    const off = strCursor;
    strChunks.push(b);
    strCursor += b.length;
    return { off, len: b.length };
  };
  const nodeStrs = nodes.map((nd) => intern(nd.summary || 'tactic: decide'));
  const nodesOff = 64;
  const strOff = nodesOff + nodes.length * 48;
  const totalLen = strOff + strCursor + 4;
  const buf = new ArrayBuffer(totalLen);
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);

  u8[0] = 0x50; u8[1] = 0x50; u8[2] = 0x4c; u8[3] = 0x45;
  dv.setUint16(4, 1, true);
  dv.setUint16(6, 1, true);
  dv.setUint32(8, nodes.length, true);
  dv.setUint32(12, epoch, true);
  dv.setUint32(16, nodesOff, true);
  dv.setUint32(20, strOff, true);
  dv.setUint32(24, strCursor, true);
  dv.setUint32(28, 0, true);
  u8.set(crypto.createHash('sha256').update(`engine-shard-${epoch}`).digest(), 32);

  for (let i = 0; i < nodes.length; i++) {
    const nd = nodes[i];
    const base = nodesOff + i * 48;
    dv.setBigUint64(base + 0, BigInt(nd.episodeId ?? 1), true);
    dv.setUint32(base + 8, nd.nodeId ?? i, true);
    dv.setUint32(base + 12, nd.parentId ?? 0xffffffff, true);
    dv.setUint32(base + 16, nodeStrs[i].off, true);
    dv.setUint16(base + 20, nodeStrs[i].len, true);
    dv.setUint16(base + 22, nd.flags ?? 0x0007, true);
    dv.setFloat32(base + 24, nd.score ?? 0.95, true);
    dv.setUint32(base + 28, nd.elapsedMs ?? 85, true);
    u8.set(crypto.createHash('sha256').update(`node-${i}`).digest().subarray(0, 16), base + 32);
  }

  let p = strOff;
  for (const ch of strChunks) {
    u8.set(ch, p);
    p += ch.length;
  }
  return resealCrc(u8);
}
