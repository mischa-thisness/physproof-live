import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EMOJI_RE = /\p{Extended_Pictographic}/u;

test('lab_sweep module: strict CSP, zero cold-boot overhead, OLED #000000, zero emojis, zero keyframes', () => {
  const jsSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab_sweep.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab_sweep.css'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const labSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab.js'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');

  assert.ok(!htmlSrc.includes('lab_sweep.js') && !htmlSrc.includes('lab_sweep.css'), 'strictly lazy (+0 B cold boot)');
  assert.ok(!appSrc.includes('lab_sweep.js') && !appSrc.includes('lab-sweep.json'), 'app.js must not eagerly load #lab/sweep');
  assert.ok(labSrc.includes('lab-tab-sweep') && labSrc.includes('./lab_sweep.js') && labSrc.includes('/lab-sweep.json'));
  assert.ok(!/\.style\.|innerHTML\s*=/.test(jsSrc), 'public/lab_sweep.js must have zero inline styles and zero innerHTML');
  assert.ok(!EMOJI_RE.test(jsSrc) && !EMOJI_RE.test(cssSrc), 'zero emojis in lab_sweep assets');
  assert.ok(cssSrc.includes('#000000'), 'OLED #000000 base required');
  assert.ok(!cssSrc.includes('@keyframes'), '0 Hz CSS: zero @keyframes in lab_sweep.css');
  assert.ok(jsSrc.includes('prefers-reduced-motion'), 'must honor prefers-reduced-motion');
  assert.ok(workerSrc.includes("pathname === '/lab-sweep.json'"));

  // Wave 3 Creative-Intelligence interactive controls & Click-to-Drop physics invariants
  assert.ok(jsSrc.includes('BREAK: LINEAR GAUSSIAN SCORE') && jsSrc.includes('HARDENED: EXACT POISSON LLR'), 'Inst 3 Break-the-Physics toggle required');
  assert.ok(jsSrc.includes('BREAK: NAIVE IBP') && jsSrc.includes('HARDENED: BACK-SUBSTITUTING CROWN'), 'Inst 4 Break-the-Physics toggle required');
  assert.ok(jsSrc.includes('BREAK: NON-KRAFT AST DEPTH') && jsSrc.includes('HARDENED: PREFIX-FREE .bdag + UnitChart'), 'Inst 5 Break-the-Physics toggle required');
  assert.ok(jsSrc.includes('evalQ411MlpJs') && jsSrc.includes('rolloutPhaseDrop') && jsSrc.includes('babCanvas.addEventListener(\'click\''), 'Inst 4 Click-to-Drop live Q4.11 phase trajectories required');
  assert.ok(jsSrc.includes('Wave3UnstableCtrlCert') && jsSrc.includes('KERNEL AUTH = 1'), 'Lean v4.37.0 kernel_authority=1 link required');
  assert.ok(jsSrc.includes('wave3_unstable_ctrl_cic0') && jsSrc.includes('VERIFY IN WASM (#126)'), 'Direct #126 nanoda_lib Wasm verify pill required on Instrument 4');
});
