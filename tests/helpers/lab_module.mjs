import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const EMOJI_RE = /\p{Extended_Pictographic}/u;

/** Checks what every lab page has to keep: it loads only when opened, and has no inline styles, no emojis and no endless animations. */
export function checkLabModule(name, tipKeys = []) {
  const js = read(`public/lab_${name}.js`);
  const css = read(`public/lab_${name}.css`);
  const lab = read('public/lab.js');
  for (const cold of ['public/index.html', 'public/app.js']) {
    assert.ok(!read(cold).includes(`lab_${name}`), `${cold} must not mention lab_${name} (+0 B on the first visit)`);
  }
  assert.ok(lab.includes(`lab-tab-${name}`) && lab.includes(`./lab_${name}.js`));
  assert.ok(!/\.style\.|innerHTML\s*=/.test(js), 'no inline styles and no innerHTML');
  assert.ok(!EMOJI_RE.test(js) && !EMOJI_RE.test(css), 'no emojis');
  assert.ok(css.includes('#000000') && !css.includes('@keyframes'));
  const tips = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  for (const key of tipKeys) {
    assert.ok(lab.includes(`'${key}'`) && tips.includes(`${key}\x1f`), `tips.wasm must explain ${key}`);
  }
}
