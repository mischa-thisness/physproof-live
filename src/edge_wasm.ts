/**
 * Bare-metal #![no_std] Rust WebAssembly bridge running natively inside Cloudflare Workers.
 * Compiled ahead-of-time into a static WebAssembly.Module (`src/edge.wasm`, 1.7 KB raw / 887 B Brotli).
 */
import edgeWasmModule from './edge.wasm';

interface EdgeWasmExports {
  memory: WebAssembly.Memory;
  scratch_ptr(minLen: number): number;
  validate_ppl2(len: number): number;
  validate_pplg(len: number): number;
  crc32(len: number, seed: number): number;
  quantiles_f64(count: number): number;
}

let cachedExports: EdgeWasmExports | null = null;
const textEnc = new TextEncoder();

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

/** Validate a PPL2 binary corpus in bare-metal Wasm (returns 0 if valid, else error code 1..6). */
export function validatePpl2Wasm(buf: ArrayBuffer | Uint8Array): number {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const { e } = writeScratch(u8);
  return e.validate_ppl2(u8.byteLength);
}

/** Validate a PPLG dependency DAG binary in bare-metal Wasm (returns 0 if valid, else error code 1..6). */
export function validatePplgWasm(buf: ArrayBuffer | Uint8Array): number {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const { e } = writeScratch(u8);
  return e.validate_pplg(u8.byteLength);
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
