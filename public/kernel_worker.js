// Dedicated Web Worker running the lazy-loaded upstream nanoda_lib (wasm32) Lean 4 Kernel.
// Keeps the 240Hz OLED UI main thread at 0% load while typechecking real lean4export v3.1.0 proofs.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const KERNEL_WASM_URL = ASSET_V ? `/kernel.wasm?v=${encodeURIComponent(ASSET_V)}` : '/kernel.wasm';

let cachedWasmPromise = null;

function getWasmModule() {
  if (!cachedWasmPromise) {
    cachedWasmPromise = (async () => {
      if (typeof WebAssembly.compileStreaming === 'function') {
        try {
          return await WebAssembly.compileStreaming(fetch(KERNEL_WASM_URL));
        } catch (_) {}
      }
      const res = await fetch(KERNEL_WASM_URL);
      if (!res.ok) throw new Error(`Failed to fetch /kernel.wasm (HTTP ${res.status})`);
      const bytes = await res.arrayBuffer();
      return WebAssembly.compile(bytes);
    })().catch((err) => {
      cachedWasmPromise = null;
      throw err;
    });
  }
  return cachedWasmPromise;
}

async function gunzipBytes(gzBuf) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser lacks native DecompressionStream(gzip)');
  }
  const ds = new DecompressionStream('gzip');
  const stream = new Blob([gzBuf]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

const NAME_SCAN_MAX = 48 * 1048576; // larger files are the heavy ones, which need the memory themselves

/**
 * The names of a file's declarations, in the order in which the kernel checks them, so a count can be shown as a constant.
 * Returns a function from position to name.
 */
export function declarationNames(bytes) {
  const lineAt = (from) => {
    const end = bytes.indexOf(10, from);
    return JSON.parse(new TextDecoder().decode(bytes.subarray(from, end < 0 ? bytes.length : end)));
  };
  const nameAt = new Map(); // number of a name -> start of its line
  const order = [];
  for (let at = 0; at >= 0 && at < bytes.length; ) {
    const [a, b, c, d] = [bytes[at + 2], bytes[at + 3], bytes[at + 4], bytes[at + 5]];
    if (a === 105 && b === 110 && c === 34) {
      // {"in":123,
      let n = 0;
      for (let i = at + 6; bytes[i] >= 48 && bytes[i] <= 57; i++) n = n * 10 + bytes[i] - 48;
      nameAt.set(n, at);
    } else if ((a === 116 && b === 104) || (a === 100 && b === 101) || (a === 97 && b === 120) || (a === 111 && b === 112) || (a === 113 && b === 117) || (a === 105 && b === 110 && c === 100 && d === 117)) {
      // thm, def, axiom, opaque, quot, inductive
      const [kind, value] = Object.entries(lineAt(at))[0];
      if (kind === 'inductive') for (const part of [value.types, value.ctors, value.recs]) order.push(...part.map((x) => x.name));
      else order.push(value.name);
    }
    const end = bytes.indexOf(10, at);
    at = end < 0 ? -1 : end + 1;
  }
  const full = (n) => {
    const parts = [];
    while (n && nameAt.has(n)) {
      const { str, num } = lineAt(nameAt.get(n));
      parts.unshift(str ? str.str : num.i);
      n = (str || num).pre;
    }
    return parts.join('.');
  };
  return { total: order.length, at: (i) => full(order[i]) };
}

// Serialize verification jobs so concurrent clicks never allocate two ~1 GiB nanoda_lib memories at once
let verifyQueue = Promise.resolve();

async function runVerifyJob(ev) {
  const { id, url, targetDecl, rawBytes: directRawBytes, names: wantNames } = ev.data || {};
  const tStart = performance.now();
  try {
    self.postMessage({ id, type: 'stage', stage: 'fetching_wasm_and_proof' });
    let mod;
    let rawBytes;
    let gzByteLen = 0;
    let tFetch;
    let tDecomp;
    if (directRawBytes instanceof Uint8Array && directRawBytes.byteLength > 0) {
      mod = await getWasmModule();
      rawBytes = directRawBytes;
      gzByteLen = directRawBytes.byteLength;
      tFetch = performance.now();
      tDecomp = tFetch;
    } else {
      const [loadedMod, proofRes] = await Promise.all([getWasmModule(), fetch(url)]);
      mod = loadedMod;
      if (!proofRes.ok) throw new Error(`Failed to fetch proof ${url} (HTTP ${proofRes.status})`);
      const gzBuf = await proofRes.arrayBuffer();
      gzByteLen = gzBuf.byteLength;
      tFetch = performance.now();

      self.postMessage({
        id,
        type: 'stage',
        stage: 'decompressing',
        gzBytes: gzByteLen,
        fetchMs: +(tFetch - tStart).toFixed(1),
      });

      const isGzip = new URL(url, self.location.origin).pathname.endsWith('.gz');
      rawBytes = isGzip ? await gunzipBytes(gzBuf) : new Uint8Array(gzBuf);
      tDecomp = performance.now();
    }

    self.postMessage({
      id,
      type: 'stage',
      stage: 'typechecking',
      rawBytes: rawBytes.byteLength,
      decompressMs: +(tDecomp - tFetch).toFixed(1),
    });

    let names = null;
    if (wantNames && rawBytes.byteLength <= NAME_SCAN_MAX) {
      try { names = declarationNames(rawBytes); } catch (_) {} // the names are only shown, the check goes on without them
    }

    let lastTick = 0;
    let tCheck0 = 0;
    const instance = await WebAssembly.instantiate(mod, {
      env: {
        on_progress(checked, total) {
          const now = performance.now();
          if (checked === total || now - lastTick >= 40) {
            lastTick = now;
            // The kernel counts only every 32nd declaration. Without the same total the names would be the wrong ones.
            const name = names?.total === total ? names.at(checked - 1) : undefined;
            self.postMessage({ id, type: 'progress', checked, total, ms: now - tCheck0, name });
          }
        },
      },
    });

    const { memory, alloc, dealloc, verify_ndjson } = instance.exports;
    const targetBytes = new TextEncoder().encode(targetDecl || '');

    const dataPtr = alloc(rawBytes.byteLength);
    if (!dataPtr) throw new Error('Wasm OOM: failed to allocate proof buffer');
    const tgtPtr = alloc(Math.max(1, targetBytes.byteLength));
    if (!tgtPtr) {
      dealloc(dataPtr, rawBytes.byteLength);
      throw new Error('Wasm OOM: failed to allocate target buffer');
    }
    new Uint8Array(memory.buffer, dataPtr, rawBytes.byteLength).set(rawBytes);
    if (targetBytes.byteLength > 0) {
      new Uint8Array(memory.buffer, tgtPtr, targetBytes.byteLength).set(targetBytes);
    }

    tCheck0 = performance.now();
    const packed = verify_ndjson(dataPtr, rawBytes.byteLength, tgtPtr, targetBytes.byteLength);
    const tCheck1 = performance.now();

    const outPtr = Number(packed >> 32n);
    const outLen = Number(packed & 0xffffffffn);
    const jsonBytes = new Uint8Array(memory.buffer, outPtr, outLen).slice();
    dealloc(dataPtr, rawBytes.byteLength);
    dealloc(tgtPtr, Math.max(1, targetBytes.byteLength));
    dealloc(outPtr, outLen);

    const report = JSON.parse(new TextDecoder('utf-8').decode(jsonBytes));
    self.postMessage({
      id,
      type: 'done',
      report,
      timings: {
        fetchMs: +(tFetch - tStart).toFixed(1),
        decompressMs: +(tDecomp - tFetch).toFixed(1),
        verifyMs: +(tCheck1 - tCheck0).toFixed(1),
        totalMs: +(tCheck1 - tStart).toFixed(1),
        gzBytes: gzByteLen,
        rawBytes: rawBytes.byteLength,
      },
    });
  } catch (err) {
    const reason = String(err && err.message ? err.message : err);
    // Firefox throws an InternalError when the stack is full, other browsers a RangeError.
    const noRoom = err instanceof RangeError || err?.name === 'InternalError';
    self.postMessage({
      id,
      type: 'error',
      // The kernel was running and stopped on this file, unlike an error while loading.
      trapped: err instanceof WebAssembly.RuntimeError,
      error: noRoom ? `this browser has too little stack or memory to check this file, which says nothing about the proof (${reason})` : reason,
    });
  }
}

if (typeof self !== 'undefined') self.onmessage = (ev) => {
  verifyQueue = verifyQueue.then(() => runVerifyJob(ev));
};
