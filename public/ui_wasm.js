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

export function uiWhatIfLoadPplg(e, pplgBytes) {
  if (!e || !pplgBytes || typeof e.whatif_load_pplg !== 'function') return null;
  const u8 = pplgBytes instanceof Uint8Array ? pplgBytes : new Uint8Array(pplgBytes);
  const ptr = e.bulk_ptr(u8.byteLength);
  if (!ptr) return null;
  new Uint8Array(e.memory.buffer, ptr, u8.byteLength).set(u8);
  const v = e.whatif_load_pplg(u8.byteLength);
  if (!v) return null;
  const o = new Uint32Array(e.memory.buffer, e.out_ptr(), 4);
  return { nodeCount: o[0], projTotal: o[1], basePure: o[2], debtRoots: o[3] };
}

export function uiWhatIfSimulate(e, clearIds = [], debtMask = 6) {
  if (!e || typeof e.whatif_simulate !== 'function') return null;
  const qPtr = e.query_ptr();
  const n = Math.min(64, clearIds.length);
  const q32 = new Uint32Array(e.memory.buffer, qPtr, n);
  for (let i = 0; i < n; i++) q32[i] = clearIds[i] >>> 0;
  e.whatif_simulate(n, debtMask >>> 0);
  const o = new Uint32Array(e.memory.buffer, e.out_ptr(), 5);
  const unlockedCount = o[3];
  const unlockedIds = unlockedCount > 0
    ? Array.from(new Uint32Array(e.memory.buffer, e.whatif_unlocked_ptr(), unlockedCount))
    : [];
  return { projTotal: o[0], basePure: o[1], simPure: o[2], unlockedCount, remainingRoots: o[4], unlockedIds };
}

export function uiWhatIfRankMarginal(e, clearIds = [], debtMask = 6, maxOut = 64) {
  if (!e || typeof e.whatif_rank_marginal !== 'function') return [];
  const qPtr = e.query_ptr();
  const n = Math.min(64, clearIds.length);
  const q32 = new Uint32Array(e.memory.buffer, qPtr, n);
  for (let i = 0; i < n; i++) q32[i] = clearIds[i] >>> 0;
  const cnt = e.whatif_rank_marginal(n, debtMask >>> 0, Math.min(128, maxOut));
  const raw = new Uint32Array(e.memory.buffer, e.whatif_rank_ptr(), cnt * 3);
  const out = [];
  for (let i = 0; i < cnt; i++) {
    out.push({ id: raw[i * 3], marginal: raw[i * 3 + 1], rawBlast: raw[i * 3 + 2] });
  }
  return out;
}
