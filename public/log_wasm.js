// Thin syscall wrapper around bare-metal #![no_std] SIMD128 `public/log.wasm` (9 KB raw / 3.3 KB Br-11).
// Provides an unbounded, zero-truncation forever log store with single-call push_batch(),
// microsecond SIMD128 search, O(n) Quickselect quantiles, and peak-preserving sparkline projection.

const textEnc = new TextEncoder();
const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const LOG_WASM_URL = ASSET_V ? `/log.wasm?v=${encodeURIComponent(ASSET_V)}` : '/log.wasm';
let compiledModulePromise = null;

function getLogWasmModule() {
  if (!compiledModulePromise) {
    compiledModulePromise = (async () => {
      if (typeof WebAssembly.compileStreaming === 'function') {
        try {
          return await WebAssembly.compileStreaming(fetch(LOG_WASM_URL));
        } catch (_) {}
      }
      const r = await fetch(LOG_WASM_URL);
      if (!r.ok) throw new Error(`log.wasm HTTP ${r.status}`);
      return WebAssembly.compile(await r.arrayBuffer());
    })();
  }
  return compiledModulePromise;
}

export async function createWasmLogStore() {
  const mod = await getLogWasmModule();
  const inst = await WebAssembly.instantiate(mod);
  const e = inst.exports;
  const records = []; // original JS objects indexed by ext_idx
  const seqSet = new Set();

  function push(seq, ts, kindNum, flags, searchText, obj) {
    if (seq > 0 && seqSet.has(seq)) return false;
    if (seq > 0) seqSet.add(seq);
    const extIdx = records.length;
    records.push(obj);

    const encoded = textEnc.encode(searchText || '');
    const sPtr = e.scratch_ptr(encoded.byteLength);
    if (!sPtr) throw new Error('log_wasm_oom');
    if (encoded.byteLength > 0) {
      new Uint8Array(e.memory.buffer, sPtr, encoded.byteLength).set(encoded);
    }
    const tsNum = Number(ts) || 0;
    const tsLo = tsNum >>> 0;
    const tsHi = Math.floor(tsNum / 0x100000000) >>> 0;
    e.push_record(seq >>> 0, tsLo, tsHi, kindNum >>> 0, flags >>> 0, encoded.byteLength, extIdx);
    return true;
  }

  /**
   * Bulk-append an array of `{ seq, ts, kindNum, flags, searchText, obj }` in ONE JS->Wasm call.
   * Returns number of new (non-duplicate) records inserted.
   */
  function pushBatch(items) {
    if (!items || !items.length) return 0;
    if (typeof e.push_batch !== 'function') {
      let added = 0;
      for (const it of items) {
        if (push(it.seq, it.ts, it.kindNum, it.flags, it.searchText, it.obj)) added++;
      }
      return added;
    }

    const prepared = [];
    let totalBytes = 0;
    let totalTextBytes = 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const seq = Number(it.seq) || 0;
      if (seq > 0 && seqSet.has(seq)) continue;
      if (seq > 0) seqSet.add(seq);
      const extIdx = records.length;
      records.push(it.obj);
      const encoded = it.searchText ? textEnc.encode(it.searchText) : null;
      const tlen = encoded ? encoded.byteLength : 0;
      prepared.push({
        seq: seq >>> 0,
        tsNum: Number(it.ts) || 0,
        kf: ((it.kindNum >>> 0) & 0xff) | (((it.flags >>> 0) & 0xff) << 8),
        encoded,
        tlen,
        extIdx,
      });
      totalBytes += 24 + tlen;
      totalTextBytes += tlen;
    }
    if (!prepared.length) return 0;

    const sPtr = e.scratch_ptr(totalBytes);
    if (!sPtr) throw new Error('log_wasm_oom');
    const u8 = new Uint8Array(e.memory.buffer, sPtr, totalBytes);
    const dv = new DataView(e.memory.buffer, sPtr, totalBytes);
    let off = 0;
    for (let i = 0; i < prepared.length; i++) {
      const p = prepared[i];
      dv.setUint32(off, p.seq, true);
      dv.setUint32(off + 4, p.tsNum >>> 0, true);
      dv.setUint32(off + 8, Math.floor(p.tsNum / 0x100000000) >>> 0, true);
      dv.setUint32(off + 12, p.kf, true);
      dv.setUint32(off + 16, p.tlen, true);
      dv.setUint32(off + 20, p.extIdx, true);
      off += 24;
      if (p.encoded && p.tlen > 0) {
        u8.set(p.encoded, off);
        off += p.tlen;
      }
    }
    e.push_batch(prepared.length, totalTextBytes);
    return prepared.length;
  }

  function filter(query = '', kindMask = 0, orderDesc = false) {
    const qPtr = e.query_ptr();
    const qBytes = textEnc.encode(query.trim().slice(0, 1900));
    if (qBytes.byteLength > 0) {
      new Uint8Array(e.memory.buffer, qPtr, qBytes.byteLength).set(qBytes);
    }
    const hits = e.filter(qBytes.byteLength, kindMask >>> 0, orderDesc ? 1 : 0);
    const mPtr = e.matches_ptr();
    const view = hits > 0 ? new Uint32Array(e.memory.buffer, mPtr, hits) : new Uint32Array(0);
    return { hits, view };
  }

  function filterV2(query = '', subtypeMask = 0, excludeMask = 0, orderDesc = false) {
    if (typeof e.filter_v2 !== 'function') {
      return filter(query, 0, orderDesc);
    }
    const qPtr = e.query_ptr();
    const qBytes = textEnc.encode(query.trim().slice(0, 1900));
    if (qBytes.byteLength > 0) {
      new Uint8Array(e.memory.buffer, qPtr, qBytes.byteLength).set(qBytes);
    }
    const hits = e.filter_v2(qBytes.byteLength, subtypeMask >>> 0, excludeMask >>> 0, orderDesc ? 1 : 0);
    const mPtr = e.matches_ptr();
    const view = hits > 0 ? new Uint32Array(e.memory.buffer, mPtr, hits) : new Uint32Array(0);
    return { hits, view };
  }

  function subtypesView() {
    if (typeof e.subtypes_ptr !== 'function' || !records.length) return null;
    const ptr = e.subtypes_ptr();
    if (!ptr) return null;
    return new Uint8Array(e.memory.buffer, ptr, records.length);
  }

  function subtypeCounts() {
    if (typeof e.subtype_counts_ptr !== 'function') return new Uint32Array(16);
    const ptr = e.subtype_counts_ptr();
    return new Uint32Array(e.memory.buffer, ptr, 16);
  }

  function quantiles(values) {
    if (!values || !values.length) {
      return { count: 0, min: 0, p50: 0, p95: 0, p99: 0, max: 0, mean: 0 };
    }
    const ptr = e.num_buf_ptr(values.length);
    if (!ptr) return { count: 0, min: 0, p50: 0, p95: 0, p99: 0, max: 0, mean: 0 };
    const f64 = new Float64Array(e.memory.buffer, ptr, values.length);
    for (let i = 0; i < values.length; i++) f64[i] = Number.isFinite(values[i]) ? values[i] : 0;
    const clean = e.quantiles(values.length);
    const out = new Float64Array(e.memory.buffer, e.quant_out_ptr(), 6);
    return {
      count: clean,
      min: out[0],
      p50: out[1],
      p95: out[2],
      p99: out[3],
      max: out[4],
      mean: out[5],
    };
  }

  function projectSparkline(values, maxBins, width, height, maxVal = 0) {
    if (!values || values.length < 2) return null;
    const ptr = e.num_buf_ptr(values.length);
    if (!ptr) return null;
    const f64 = new Float64Array(e.memory.buffer, ptr, values.length);
    for (let i = 0; i < values.length; i++) f64[i] = Number.isFinite(values[i]) ? values[i] : 0;
    const pts = e.project_sparkline(values.length, maxBins, width, height, maxVal);
    if (!pts) return null;
    return {
      pts,
      xy: new Float32Array(e.memory.buffer, e.xy_buf_ptr(), pts * 2),
    };
  }

  return {
    push,
    pushBatch,
    filter,
    filterV2,
    subtypesView,
    subtypeCounts,
    quantiles,
    projectSparkline,
    get: (idx) => records[idx],
    hasSeq: (seq) => seqSet.has(seq),
    count: () => e.record_count(),
    minSeq: () => e.min_seq(),
    maxSeq: () => e.max_seq(),
  };
}
