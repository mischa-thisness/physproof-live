/**
 * Bare-metal #![no_std] Rust WebAssembly bridge running natively inside Cloudflare Workers.
 * Compiled ahead-of-time into a static WebAssembly.Module (`src/edge.wasm`):
 * - PPL2/PPL3, PPLG v1/v2/v3, PPLS die geometry, and Wasm magic binary validation
 * - 256-entry byte-LUT 4x-unrolled IEEE 802.3 CRC32 checksums
 * - O(n) 3-way Dutch National Flag Quickselect quantiles
 * - Zero-alloc SIMD128 deterministic actor/agent/bot/scanner classifier (`classify_actor`)
 */
import {
  decodeEdgeActorResult,
  registerEdgeActorKernel,
  registerEdgeScannerKernel,
  type ActorClassification,
  type ActorTelemetryInput,
} from './actor_classify';
import { registerEdgeSsrKernel } from './ssr_hydrate';
import edgeWasmModule from './edge.wasm';

interface EdgeWasmExports {
  memory: WebAssembly.Memory;
  scratch_ptr(minLen: number): number;
  validate_ppl2(len: number): number;
  validate_pplg(len: number): number;
  validate_pple?(len: number): number;
  validate_ppls?(len: number): number;
  validate_wasm_magic?(len: number): number;
  crc32(len: number, seed: number): number;
  quantiles_f64(count: number): number;
  classify_actor?(bufPtr: number, bufLen: number): bigint;
  check_scanner_path?(len: number): number;
  ssr_hydrate_html?(htmlLen: number, metaLen: number): number;
}

let cachedExports: EdgeWasmExports | null = null;
const textEnc = new TextEncoder();
const textDec = new TextDecoder();

function getEdge(): EdgeWasmExports {
  if (!cachedExports) {
    const inst = new WebAssembly.Instance(edgeWasmModule);
    cachedExports = inst.exports as unknown as EdgeWasmExports;
  }
  return cachedExports;
}

function writeScratch(bytes: Uint8Array): { e: EdgeWasmExports; ptr: number } {
  const e = getEdge();
  const ptr = e.scratch_ptr(bytes.byteLength);
  if (!ptr) throw new Error('edge_wasm_oom');
  new Uint8Array(e.memory.buffer, ptr, bytes.byteLength).set(bytes);
  return { e, ptr };
}

/** Validate a PPL2/PPL3 binary corpus in bare-metal Wasm (returns 0 if valid, else error code 1..6). */
export function validatePpl2Wasm(buf: ArrayBuffer | Uint8Array): number {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const { e } = writeScratch(u8);
  return e.validate_ppl2(u8.byteLength);
}

/** Validate a PPLG v1/v2/v3 dependency DAG binary in bare-metal Wasm (returns 0 if valid, else error code 1..8). */
export function validatePplgWasm(buf: ArrayBuffer | Uint8Array): number {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const { e } = writeScratch(u8);
  return e.validate_pplg(u8.byteLength);
}

/** Validate a split PPLE v1 engine.bin or engine-nodes-<epoch>.bin binary in bare-metal Wasm (returns 0 if valid, else 1..9). */
export function validatePpleWasm(buf: ArrayBuffer | Uint8Array): number {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const { e } = writeScratch(u8);
  if (typeof e.validate_pple !== 'function') {
    throw new Error('edge_wasm_missing_validate_pple');
  }
  return e.validate_pple(u8.byteLength);
}

/** Validate a PPLS SKY130 die geometry header in bare-metal Wasm in O(1) without copying full payload (0 = valid). */
export function validatePplsWasm(buf: ArrayBuffer | Uint8Array): number {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const e = getEdge();
  if (typeof e.validate_ppls === 'function') {
    const hdrLen = Math.min(u8.byteLength, 24);
    const ptr = e.scratch_ptr(24);
    if (!ptr) throw new Error('edge_wasm_oom');
    if (hdrLen > 0) {
      new Uint8Array(e.memory.buffer, ptr, hdrLen).set(u8.subarray(0, hdrLen));
    }
    return e.validate_ppls(u8.byteLength);
  }
  if (u8.byteLength < 24) return 1;
  if (u8[0] !== 0x50 || u8[1] !== 0x50 || u8[2] !== 0x4c || u8[3] !== 0x53) return 2;
  const dv = new DataView(u8.buffer, u8.byteOffset, 24);
  const cells = dv.getUint32(8, true);
  return u8.byteLength < 24 + cells * 28 ? 3 : 0;
}

/** Validate WebAssembly binary magic + version 1 (`\0asm\x01\0\0\0`) in bare-metal Wasm (0 = valid). */
export function validateWasmMagicWasm(buf: ArrayBuffer | Uint8Array): number {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const e = getEdge();
  if (typeof e.validate_wasm_magic === 'function') {
    const hdrLen = Math.min(u8.byteLength, 8);
    const ptr = e.scratch_ptr(8);
    if (!ptr) throw new Error('edge_wasm_oom');
    if (hdrLen > 0) {
      new Uint8Array(e.memory.buffer, ptr, hdrLen).set(u8.subarray(0, hdrLen));
    }
    return e.validate_wasm_magic(u8.byteLength);
  }
  if (u8.byteLength < 8) return 1;
  if (
    u8[0] !== 0x00 ||
    u8[1] !== 0x61 ||
    u8[2] !== 0x73 ||
    u8[3] !== 0x6d ||
    u8[4] !== 0x01 ||
    u8[5] !== 0x00 ||
    u8[6] !== 0x00 ||
    u8[7] !== 0x00
  ) {
    return 2;
  }
  return 0;
}

const CRC32_CHUNK_BYTES = 65536;

/** Compute IEEE 802.3 CRC32 (8-char lowercase hex) in bare-metal Wasm for immutable R2 archive integrity. */
export function crc32HexWasm(data: string | Uint8Array): string {
  const u8 = typeof data === 'string' ? textEnc.encode(data) : data;
  const e = getEdge();
  const chunkCap = Math.min(u8.byteLength, CRC32_CHUNK_BYTES);
  let crc = 0;
  if (chunkCap > 0) {
    const ptr = e.scratch_ptr(chunkCap);
    if (!ptr) throw new Error('edge_wasm_oom');
    const dst = new Uint8Array(e.memory.buffer, ptr, chunkCap);
    for (let off = 0; off < u8.byteLength; off += CRC32_CHUNK_BYTES) {
      const slice = u8.subarray(off, Math.min(off + CRC32_CHUNK_BYTES, u8.byteLength));
      dst.set(slice);
      crc = e.crc32(slice.byteLength, crc) >>> 0;
    }
  }
  return crc.toString(16).padStart(8, '0');
}

export interface QuantileSummary {
  count: number;
  min: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  mean: number;
}

/** Compute exact min/p50/p95/p99/max/mean over positive finite f64s in bare-metal Wasm. */
export function quantilesWasm(values: number[]): QuantileSummary {
  if (!values.length) {
    return { count: 0, min: 0, p50: 0, p95: 0, p99: 0, max: 0, mean: 0 };
  }
  const e = getEdge();
  const needBytes = (values.length + 8) * 8;
  const ptr = e.scratch_ptr(needBytes);
  if (!ptr) throw new Error('edge_wasm_oom');
  const f64 = new Float64Array(e.memory.buffer, ptr, values.length + 6);
  for (let i = 0; i < values.length; i++) {
    f64[i] = Number.isFinite(values[i]) ? values[i] : 0;
  }
  const clean = e.quantiles_f64(values.length);
  const out = new Float64Array(e.memory.buffer, ptr + values.length * 8, 6);
  const r2 = (v: number) => (Number.isFinite(v) ? +v.toFixed(2) : 0);
  return {
    count: clean,
    min: r2(out[0]),
    p50: r2(out[1]),
    p95: r2(out[2]),
    p99: r2(out[3]),
    max: r2(out[4]),
    mean: r2(out[5]),
  };
}

/** Classify telemetry actor/agent/bot/scanner in bare-metal #![no_std] Rust Wasm (zero-alloc hot path). */
export function classifyActorWasm(info: ActorTelemetryInput): ActorClassification | null {
  const e = getEdge();
  if (typeof e.classify_actor !== 'function') return null;

  const sBrowser = (info.browser || '').slice(0, 1024);
  const sUa = (info.ua || '').slice(0, 1024);
  const sAccept = (info.accept || '').slice(0, 1024);
  const sSigAgent = (info.signature_agent || '').slice(0, 512);
  const sMcpProto = (info.mcp_protocol || '').slice(0, 128);
  const sVerifiedCat = (info.verified_bot_category || '').slice(0, 256);
  const sPath = (info.path || '').slice(0, 1024);
  const sGpu = (info.gpu_summary || '').slice(0, 512);
  const sAsOrg = (info.as_org || '').slice(0, 512);

  const maxBytes =
    25 +
    (sBrowser.length +
      sUa.length +
      sAccept.length +
      sSigAgent.length +
      sMcpProto.length +
      sVerifiedCat.length +
      sPath.length +
      sGpu.length +
      sAsOrg.length) *
      3;

  const ptr = e.scratch_ptr(maxBytes);
  if (!ptr) return null;

  const mem = e.memory.buffer;
  const u8 = new Uint8Array(mem, ptr, maxBytes);
  const dv = new DataView(mem, ptr, 24);

  let flags = 0;
  if (info.webgpu) flags |= 1 << 0;
  if (info.has_web_bot_auth) flags |= 1 << 1;
  if (info.webdriver) flags |= 1 << 2;
  if (info.webmcp) flags |= 1 << 3;
  if (Array.isArray(info.automation_hints)) {
    for (let i = 0; i < info.automation_hints.length; i++) {
      const h = info.automation_hints[i];
      if (h === 'webdriver') flags |= 1 << 4;
      else if (h === 'playwright') flags |= 1 << 5;
      else if (h === 'puppeteer') flags |= 1 << 6;
      else if (h === 'phantom') flags |= 1 << 7;
      else if (h === 'headless-ua') flags |= 1 << 8;
      else if (h === 'webmcp') flags |= 1 << 9;
    }
  }
  const modeCode =
    info.access_mode === 'browser-js'
      ? 1
      : info.access_mode === 'edge-http'
        ? 2
        : info.access_mode === 'mcp'
          ? 3
          : info.access_mode === 'websocket'
            ? 4
            : 0;
  flags |= (modeCode & 0x7) << 10;

  let pos = 24;
  const putStr = (s: string): number => {
    if (!s) return 0;
    const { written } = textEnc.encodeInto(s, u8.subarray(pos));
    pos += written;
    return written;
  };

  const lBrowser = putStr(sBrowser);
  u8[pos++] = 0x20; // space separator between browser and ua for combined_ua slice
  const lUa = putStr(sUa);
  const lAccept = putStr(sAccept);
  const lSigAgent = putStr(sSigAgent);
  const lMcpProto = putStr(sMcpProto);
  const lVerifiedCat = putStr(sVerifiedCat);
  const lPath = putStr(sPath);
  const lGpu = putStr(sGpu);
  const lAsOrg = putStr(sAsOrg);

  dv.setUint16(0, flags, true);
  dv.setUint16(2, lBrowser, true);
  dv.setUint16(4, lUa, true);
  dv.setUint16(6, lAccept, true);
  dv.setUint16(8, lSigAgent, true);
  dv.setUint16(10, lMcpProto, true);
  dv.setUint16(12, lVerifiedCat, true);
  dv.setUint16(14, lPath, true);
  dv.setUint16(16, lGpu, true);
  dv.setUint16(18, lAsOrg, true);
  dv.setUint32(20, 0, true);

  const packed = BigInt.asUintN(64, e.classify_actor(ptr, pos));
  return decodeEdgeActorResult(packed, info);
}

/** Step-0 vulnerability-scanner trap-path firewall running natively in bare-metal Rust `edge.wasm`. */
export function checkScannerPathWasm(path: string): boolean {
  const e = getEdge();
  if (typeof e.check_scanner_path !== 'function') return false;
  const s = path.slice(0, 2048);
  const maxBytes = s.length * 3 + 4;
  const ptr = e.scratch_ptr(maxBytes);
  if (!ptr) return false;
  const { written } = textEnc.encodeInto(s, new Uint8Array(e.memory.buffer, ptr, maxBytes));
  return e.check_scanner_path(written) !== 0;
}

/** Single-pass zero-RegExp Edge SSR HTML rewriter running natively in bare-metal Rust `edge.wasm`. */
export function ssrHydrateHtmlWasm(
  html: string,
  idValues: Record<string, string>,
  assetRev: string,
  bootScriptTag?: string
): string | null {
  const e = getEdge();
  if (typeof e.ssr_hydrate_html !== 'function') return null;

  const htmlBytes = textEnc.encode(html);
  const revBytes = textEnc.encode(assetRev);
  const bootBytes = bootScriptTag ? textEnc.encode(bootScriptTag) : new Uint8Array(0);
  const entries = Object.entries(idValues).map(([id, val]) => [textEnc.encode(id), textEnc.encode(val)] as const);

  let metaLen = 7 + revBytes.byteLength + bootBytes.byteLength;
  for (const [idB, valB] of entries) metaLen += 3 + idB.byteLength + valB.byteLength;

  const totalIn = htmlBytes.byteLength + metaLen;
  const ptr = e.scratch_ptr(totalIn + 16);
  if (!ptr) return null;

  const mem = new Uint8Array(e.memory.buffer);
  mem.set(htmlBytes, ptr);
  let pos = ptr + htmlBytes.byteLength;
  const dv = new DataView(e.memory.buffer);
  dv.setUint16(pos, revBytes.byteLength, true);
  dv.setUint32(pos + 2, bootBytes.byteLength, true);
  pos += 6;
  mem.set(revBytes, pos);
  pos += revBytes.byteLength;
  if (bootBytes.byteLength) {
    mem.set(bootBytes, pos);
    pos += bootBytes.byteLength;
  }
  mem[pos++] = entries.length;
  for (const [idB, valB] of entries) {
    mem[pos++] = idB.byteLength;
    dv.setUint16(pos, valB.byteLength, true);
    pos += 2;
    mem.set(idB, pos);
    pos += idB.byteLength;
    mem.set(valB, pos);
    pos += valB.byteLength;
  }

  const outLen = e.ssr_hydrate_html(htmlBytes.byteLength, metaLen);
  if (!outLen) return null;
  const outStart = (ptr + totalIn + 15) & ~15;
  return textDec.decode(new Uint8Array(e.memory.buffer, outStart, outLen));
}

// Wire bare-metal Rust edge.wasm kernels into Worker + TelemetryHub DO at startup.
registerEdgeActorKernel(classifyActorWasm);
registerEdgeScannerKernel(checkScannerPathWasm);
registerEdgeSsrKernel(ssrHydrateHtmlWasm);
