// Loads tips.wasm, which holds every tooltip of the site.
import fs from 'node:fs';
import path from 'node:path';

/** Returns the exports of the file, `readRes()` for its last answer, and `resolveTip(kind, key)`, which gives a tooltip's title, tag and body, or null. */
export async function loadTips() {
  const file = fs.readFileSync(path.resolve(import.meta.dirname, '..', '..', 'public', 'tips.wasm'));
  const { exports: tips } = (await WebAssembly.instantiate(file)).instance;
  const text = (at, length) => new TextDecoder().decode(new Uint8Array(tips.memory.buffer, at, length));
  const readRes = () => ({
    title: text(tips.res_title_ptr(), tips.res_title_len()),
    tag: text(tips.res_tag_ptr(), tips.res_tag_len()),
    body: text(tips.res_body_ptr(), tips.res_body_len()),
  });
  const resolveTip = (kind, key, flags = 0) => {
    const { written } = new TextEncoder().encodeInto(String(key), new Uint8Array(tips.memory.buffer, tips.in_ptr(), tips.in_cap()));
    return written && tips.resolve(kind, written, flags) ? readRes() : null;
  };
  return { tips, readRes, resolveTip };
}
