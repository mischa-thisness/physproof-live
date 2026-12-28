import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PUBLIC = path.resolve(import.meta.dirname, '..', 'public');

test('-is:live is read as a filter word and not searched as text', async () => {
  const memory = new WebAssembly.Memory({ initial: 32, maximum: 32 });
  const { exports: index } = (await WebAssembly.instantiate(fs.readFileSync(path.join(PUBLIC, 'physproof.wasm')), { env: { memory } })).instance;
  new Uint8Array(memory.buffer, index.bin_ptr(), index.bin_cap()).set(fs.readFileSync(path.join(PUBLIC, 'data', 'physproof.bin')));
  index.init();
  const count = (query) => {
    const { written } = new TextEncoder().encodeInto(query, new Uint8Array(memory.buffer, 0x100, 768));
    return index.parse_and_search_v4(written, -1, 0, 0, -1, 0, 0);
  };
  assert.ok(count('depth:>5') > 0);
  assert.equal(count('depth:>5 -is:live'), count('depth:>5'));
  assert.ok(count('-is:sorry') < count(''), 'other negated filters still apply');
});
