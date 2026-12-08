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
  })();
  return cachedPromise;
}
