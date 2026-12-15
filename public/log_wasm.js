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
    })().catch((err) => {
      compiledModulePromise = null;
      throw err;
    });
  }
  return compiledModulePromise;
}

export async function createWasmLogStore() {
  const mod = await getLogWasmModule();
  const inst = await WebAssembly.instantiate(mod);
  const e = inst.exports;
  const records = []; // original JS objects indexed by ext_idx

  function hasSeq(seq) {
    const s = Number(seq) >>> 0;
    return s > 0 && e.has_seq(s) !== 0;
  }

  function push(seq, ts, kindNum, flags, searchText, obj) {
    const s = Number(seq) >>> 0;
    if (s > 0 && e.has_seq(s) !== 0) return false;
    const extIdx = records.length;
    records.push(obj);

    const str = searchText || '';
    const maxLen = str.length * 3;
    const sPtr = e.scratch_ptr(maxLen);
    if (!sPtr) throw new Error('log_wasm_oom');
    let tlen = 0;
    if (maxLen > 0) {
      tlen = textEnc.encodeInto(str, new Uint8Array(e.memory.buffer, sPtr, maxLen)).written;
    }
    const tsNum = Number(ts) || 0;
    const tsLo = tsNum >>> 0;
    const tsHi = Math.floor(tsNum / 0x100000000) >>> 0;
    const before = e.record_count();
    const after = e.push_record(s, tsLo, tsHi, kindNum >>> 0, flags >>> 0, tlen, extIdx);
    if (after <= before) {
      records.length = extIdx;
      return false;
    }
    return true;
  }

  /**
   * Bulk-append an array of `{ seq, ts, kindNum, flags, searchText, obj }` in ONE JS->Wasm call
   * using direct `TextEncoder.encodeInto` into `log.wasm` linear memory (0 intermediate Uint8Arrays, 0 JS Set).
   * Returns number of new (non-duplicate) records inserted.
   */
  function pushBatch(items) {
    if (!items || !items.length) return 0;
    let maxBytes = 0;
    let candCount = 0;
    const seenBatch = new Set();
    const recStart = records.length;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const seq = Number(it.seq) >>> 0;
      if (seq > 0) {
        if (seenBatch.has(seq) || e.has_seq(seq) !== 0) continue;
        seenBatch.add(seq);
      }
      candCount++;
      const str = it.searchText;
      maxBytes += 24 + (str ? str.length * 3 : 0);
    }
    if (!candCount) return 0;

    const sPtr = e.scratch_ptr(maxBytes);
    if (!sPtr) throw new Error('log_wasm_oom');
    const u8 = new Uint8Array(e.memory.buffer, sPtr, maxBytes);
    const dv = new DataView(e.memory.buffer, sPtr, maxBytes);
    let off = 0;
    let totalTextBytes = 0;
    let packedCount = 0;
    const packedBatch = new Set();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const seq = Number(it.seq) >>> 0;
      if (seq > 0) {
        if (packedBatch.has(seq) || e.has_seq(seq) !== 0) continue;
        packedBatch.add(seq);
      }
      const extIdx = records.length;
      records.push(it.obj);
      const tsNum = Number(it.ts) || 0;
      const kf = ((it.kindNum >>> 0) & 0xff) | (((it.flags >>> 0) & 0xff) << 8);
      const hdrOff = off;
      dv.setUint32(hdrOff, seq, true);
      dv.setUint32(hdrOff + 4, tsNum >>> 0, true);
      dv.setUint32(hdrOff + 8, Math.floor(tsNum / 0x100000000) >>> 0, true);
      dv.setUint32(hdrOff + 12, kf, true);
      dv.setUint32(hdrOff + 20, extIdx, true);
      off += 24;
      let tlen = 0;
      const str = it.searchText;
      if (str && str.length > 0) {
        tlen = textEnc.encodeInto(str, u8.subarray(off, off + str.length * 3)).written;
        off += tlen;
        totalTextBytes += tlen;
      }
      dv.setUint32(hdrOff + 16, tlen, true);
      packedCount++;
    }
    const before = e.record_count();
    const after = e.push_batch(packedCount, totalTextBytes);
    if (after <= before) {
      records.length = recStart;
      return 0;
    }
    return after - before;
  }

  function filter(query = '', kindMask = 0, orderDesc = false) {
    const qPtr = e.query_ptr();
    const { written } = textEnc.encodeInto(query.trim(), new Uint8Array(e.memory.buffer, qPtr, 2000));
    const hits = e.filter(written, kindMask >>> 0, orderDesc ? 1 : 0);
    const mPtr = e.matches_ptr();
    const view = hits > 0 ? new Uint32Array(e.memory.buffer, mPtr, hits) : new Uint32Array(0);
    return { hits, view };
  }

  function filterV2(query = '', subtypeMask = 0, excludeMask = 0, orderDesc = false) {
    if (typeof e.filter_v2 !== 'function') {
      return filter(query, 0, orderDesc);
    }
    const qPtr = e.query_ptr();
    const { written } = textEnc.encodeInto(query.trim(), new Uint8Array(e.memory.buffer, qPtr, 2000));
    const hits = e.filter_v2(written, subtypeMask >>> 0, excludeMask >>> 0, orderDesc ? 1 : 0);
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

  function foldNoiseRuns(matchCount, noiseMask = (1 << 8) | (1 << 9) | (1 << 10) | (1 << 11)) {
    if (!matchCount || typeof e.fold_noise_runs !== 'function') {
      return { count: 0, view: new Uint32Array(0) };
    }
    const count = e.fold_noise_runs(matchCount >>> 0, noiseMask >>> 0);
    const view = count > 0 ? new Uint32Array(e.memory.buffer, e.fold_runs_ptr(), count * 4) : new Uint32Array(0);
    return { count, view };
  }

  function computeBuildSummary(samples) {
    if (!samples || !samples.length || typeof e.compute_build_summary !== 'function') {
      return {
        valid: 0, cpuMean: 0, cpuPeak: 0, cpuLast: 0,
        ramMean: 0, ramPeak: 0, ramLast: 0, ramPctPeak: 0, ramPctLast: 0,
        ioMean: 0, ioPeak: 0, ioLast: 0,
      };
    }
    const n = samples.length;
    const ptr = e.num_buf_ptr(n * 4);
    if (!ptr) return null;
    const f64 = new Float64Array(e.memory.buffer, ptr, n * 4);
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      f64[i * 4] = Number(s?.cpu_pct ?? s?.cpu ?? 0);
      f64[i * 4 + 1] = Number(s?.ram_used_gb ?? s?.ram_gb ?? 0);
      f64[i * 4 + 2] = Number(s?.ram_total_gb ?? s?.ram_tot_gb ?? 0);
      f64[i * 4 + 3] = Number(s?.io_mb_s ?? s?.disk_mb_s ?? 0);
    }
    const outPtr = e.build_summary_ptr();
    const valid = e.compute_build_summary(ptr, n, outPtr);
    const out = new Float64Array(e.memory.buffer, outPtr, 12);
    return {
      valid,
      cpuMean: out[0],
      cpuPeak: out[1],
      cpuLast: out[2],
      ramMean: out[3],
      ramPeak: out[4],
      ramLast: out[5],
      ramPctPeak: out[6],
      ramPctLast: out[7],
      ioMean: out[8],
      ioPeak: out[9],
      ioLast: out[10],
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
    foldNoiseRuns,
    computeBuildSummary,
    get: (idx) => records[idx],
    hasSeq,
    count: () => e.record_count(),
    minSeq: () => e.min_seq(),
    maxSeq: () => e.max_seq(),
  };
}
