// Shared lazy loader for bare-metal #![no_std] Rust `public/ui.wasm` (0 B cold-boot overhead).
const ASSET_V = (() => {
  try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; }
})();

let cachedPromise = null;

export function loadUiWasm() {
  if (cachedPromise) return cachedPromise;
  cachedPromise = (async () => {
    let bytes;
    if (typeof process !== 'undefined' && process.versions?.node) {
      const fs = await import('node:fs');
      bytes = fs.readFileSync(new URL('./ui.wasm', import.meta.url));
    } else {
      const url = ASSET_V ? `/ui.wasm?v=${encodeURIComponent(ASSET_V)}` : '/ui.wasm';
      const res = await fetch(url);
      if (!res.ok) throw new Error(`ui.wasm HTTP ${res.status}`);
      bytes = await res.arrayBuffer();
    }
    const { instance } = await WebAssembly.instantiate(bytes);
    return instance.exports;
  })().catch((err) => {
    cachedPromise = null;
    throw err;
  });
  return cachedPromise;
}

export function uiHistogramLinear(e, values, bins = 12, minVal = 0, maxVal = 0, positiveOnly = false) {
  const b = Math.max(1, Math.min(32, bins | 0));
  if (!e || !values || !values.length || typeof e.compute_histogram !== 'function') {
    return { counts: new Uint32Array(b), valid: 0, maxBin: 0, minVal: 0, maxVal: 0 };
  }
  const ptr = e.bulk_ptr(values.length * 8);
  if (!ptr) return { counts: new Uint32Array(b), valid: 0, maxBin: 0, minVal: 0, maxVal: 0 };
  const f64 = new Float64Array(e.memory.buffer, ptr, values.length);
  for (let i = 0; i < values.length; i++) f64[i] = Number.isFinite(values[i]) ? values[i] : NaN;
  const valid = e.compute_histogram(values.length, b, minVal, maxVal, positiveOnly ? 1 : 0);
  const outPtr = e.out_ptr();
  const counts = new Uint32Array(new Uint32Array(e.memory.buffer, outPtr, b));
  const meta = new Float64Array(e.memory.buffer, outPtr + 128, 4);
  return { counts, valid, maxBin: Math.round(meta[3]), minVal: meta[0], maxVal: meta[1] };
}

export function uiHistogramEdges(e, values, edges, positiveOnly = true) {
  const ec = Array.isArray(edges) ? Math.min(31, edges.length) : 0;
  const b = ec + 1;
  if (!e || !values || !values.length || !ec || typeof e.compute_edge_histogram !== 'function') {
    return { counts: new Uint32Array(b), valid: 0, maxBin: 0 };
  }
  const ptr = e.bulk_ptr((values.length + ec) * 8);
  if (!ptr) return { counts: new Uint32Array(b), valid: 0, maxBin: 0 };
  const f64 = new Float64Array(e.memory.buffer, ptr, values.length + ec);
  for (let i = 0; i < values.length; i++) f64[i] = Number.isFinite(values[i]) ? values[i] : NaN;
  for (let j = 0; j < ec; j++) f64[values.length + j] = edges[j];
  const valid = e.compute_edge_histogram(values.length, ec, positiveOnly ? 1 : 0);
  const outPtr = e.out_ptr();
  const counts = new Uint32Array(new Uint32Array(e.memory.buffer, outPtr, b));
  const meta = new Float64Array(e.memory.buffer, outPtr + 128, 4);
  return { counts, valid, maxBin: Math.round(meta[3]) };
}
