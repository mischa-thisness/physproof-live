import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const { instance } = await WebAssembly.instantiate(fs.readFileSync(path.join(PUB, 'lab_foam.wasm')));
const wasm = instance.exports;
const out = new Float64Array(wasm.memory.buffer, wasm.io(), 4096);
const [THETA, BAD, DUAL, FLIPPED] = [0, 1, 2, 4];

const evaluate = (mode, moved = 0) => {
  wasm.eval(mode, moved);
  return [out[0], out[1]];
};
const full = (source = 0, target = 0, moved = 0) => {
  wasm.eval_full(source, target, moved);
  return [out[0], out[1]];
};
const near = (a, b, message, limit = 1e-12) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < limit, `${message}: ${a} and ${b}`);
const exact = (a, b, message) => assert.ok(a[0] === b[0] && a[1] === b[1], `${message}: ${a} and ${b}`);

/* The same in the test, by closed formulas for 2 × 2 matrices instead of the sum over indices */
const c = (re, im = 0) => [re, im];
const plus = (a, b) => [a[0] + b[0], a[1] + b[1]];
const times = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const conj = ([re, im]) => [re, -im];
const mul = (...list) => list.reduce(([a, b, d, e], [p, q, r, s]) => [plus(times(a, p), times(b, r)), plus(times(a, q), times(b, s)), plus(times(d, p), times(e, r)), plus(times(d, q), times(e, s))]);
const inv = ([a, b, d, e]) => [conj(a), conj(d), conj(b), conj(e)];
const trace = ([a, , , d]) => plus(a, d);
/** ½ Σ_l tr(h₂ σ_l h₂⁻¹ h₀ σ_l h₁) with Σ_l σ_l M σ_l = 2 tr M − M. */
const thetaFormula = (h0, h1, h2) => plus(times(trace(mul(inv(h2), h0)), trace(mul(h1, h2))), times(c(-0.5), trace(mul(h1, h0))));
/** ½ (h₀ h₂⁻¹ σ_z h₂ h₁)₀₀ */
const badFormula = (h0, h1, h2) => times(c(0.5), mul(h0, inv(h2), [c(1), c(0), c(0), c(-1)], h2, h1)[0]);

let state = 5;
const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
function su2() {
  for (;;) {
    const q = Array.from({ length: 4 }, () => 2 * random() - 1);
    const n = Math.hypot(...q);
    if (n > 1 || n < 0.1) continue;
    const [w, x, y, z] = q.map((value) => value / n);
    return [c(w, z), c(y, x), c(-y, x), c(w, -z)];
  }
}
const load = (i, matrix) => {
  out.set(matrix.flat());
  wasm.load_el(i);
};
const setAll = (...angles) => angles.forEach((a, i) => wasm.set_el(i, ...a));
const [UNIT, DIAG_I, ROT_J] = [[0, 0, 0], [90, 0, 0], [90, 90, 270]];

test('#lab/foam: the values that Lean proves come out exactly', () => {
  setAll(UNIT, UNIT, UNIT, UNIT, UNIT);
  exact(evaluate(THETA), [3, 0], 'thetaSpinNetwork_eval_one');
  exact(evaluate(FLIPPED), [3, 0], 'thetaFlippedFaceFoam_source_eval_one');
  exact(full(), [9, 0], 'thetaCylinderFoam_full_eval_one');
  setAll(DIAG_I, DIAG_I, UNIT);
  wasm.matrices();
  assert.deepEqual(Array.from(out.subarray(0, 8), (x) => x + 0), [0, 1, 0, 0, 0, 0, 0, -1], 'su2DiagI');
  exact(evaluate(THETA), [1, 0], 'thetaSpinNetwork_eval_diag');
  setAll(DIAG_I, UNIT, UNIT, ROT_J, UNIT);
  wasm.matrices();
  assert.deepEqual(Array.from(out.subarray(48, 56), (x) => x + 0), [0, 0, -1, 0, 1, 0, 0, 0], 'su2RotJ');
  exact(evaluate(BAD), [0, 0.5], 'badTheta_eval_holonomy');
  exact(evaluate(BAD, 1), [0, -0.5], 'badTheta_eval_gaugeTransform');
});

test('#lab/foam: 500 random holonomies and gauge transforms', () => {
  let moved = 0;
  for (let n = 0; n < 500; n++) {
    const h = [su2(), su2(), su2()];
    const g = [su2(), su2()];
    h.forEach((matrix, i) => load(i, matrix));
    g.forEach((matrix, i) => load(3 + i, matrix));
    const value = evaluate(THETA);
    near(value, thetaFormula(...h), 'closed formula');
    near(evaluate(THETA, 1), value, 'gauge invariance');
    near(evaluate(FLIPPED), value, 'flipped face');
    near(evaluate(FLIPPED, 1), value, 'flipped face, transformed');
    near(evaluate(DUAL), conj(value), 'dual_eval');
    near(full(1, 0, 1), times(conj(value), value), 'fullOrientedBoundary_eval');
    const transformed = [[0, 1], [1, 0], [0, 1]].map(([s, t], e) => mul(g[s], h[e], inv(g[t])));
    near(evaluate(BAD), badFormula(...h), 'closed formula, bad tensor');
    near(evaluate(BAD, 1), badFormula(...transformed), 'closed formula, bad tensor, transformed');
    assert.ok(Math.hypot(...evaluate(BAD, 1)) <= 0.5 + 1e-12);
    if (Math.hypot(evaluate(BAD, 1)[0] - evaluate(BAD)[0], evaluate(BAD, 1)[1] - evaluate(BAD)[1]) > 0.01) moved++;
    load(3, [c(1), c(0), c(0), c(1)]);
    near(evaluate(BAD, 1), evaluate(BAD), 'the tensor at vertex true is still an intertwiner');
  }
  assert.ok(moved > 480, `the bad tensor must not be invariant, moved in ${moved} of 500`);
});

test('#lab/foam: sweeps, sliders and the state sum', () => {
  setAll([50, 60, 40], [110, 100, 200], [70, 35, 300], [60, 50, 120], [40, 110, 30]);
  wasm.seed(12345);
  const sweep = (which) => {
    wasm.trail_clear();
    wasm.trail_random(400, which);
    wasm.trail_info();
    return Array.from(out.subarray(0, 3));
  };
  const both = sweep(3);
  assert.equal(both[0], 400);
  assert.ok(both[1] < 1e-13 && both[2] > 0.1, String(both));
  assert.ok(sweep(2)[2] < 1e-13);
  assert.equal(wasm.trail_points(1, 300, 200, 0.62), 400);
  for (let deg = 0; deg <= 360; deg++) {
    wasm.set_el(0, deg, 0, 0);
    wasm.matrices();
    near([out[0], out[1]], [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)], `cos, sin ${deg}`, 1e-14);
  }

  const table = (which) => {
    wasm.amplitudes(which);
    return Array.from(out.subarray(0, 64));
  };
  assert.deepEqual(table(0), Array.from({ length: 64 }, (_, i) => (i % 9 ? 0 : 1)), 'unit weights give the identity');
  const w = [[2, -1], [3, 1]];
  w.forEach((row, layer) => row.forEach((value, label) => wasm.set_weight(layer, label, value)));
  const weight = (layer, l) => [0, 1, 2].reduce((product, f) => product * w[layer][(l >> f) & 1], 1);
  const product = Array.from({ length: 64 }, (_, i) => (i % 9 ? 0 : weight(0, i / 9) * weight(1, i / 9)));
  assert.deepEqual(table(2).map((x) => x + 0), product);
  assert.deepEqual(table(3).map((x) => x + 0), product);
  assert.equal(wasm.amplitudes_equal(), 64);
  w.flat().forEach((_, i) => wasm.set_weight(i >> 1, i & 1, 1));
});

test('#lab/foam keeps to the rules of the site and says what is proved', () => {
  for (const name of ['index.html', 'app.js']) assert.ok(!/lab_foam/.test(text(name)), `${name} must not mention this page`);
  const js = text('lab_foam.js');
  assert.ok(!/\.style\b|innerHTML|\beval\(|Math\.random|\btoLocale/.test(js.replace(/wasm\.eval\(/g, '').replace(/(['`])(?:(?!\1)[^\\\n])*\1/g, "''")), 'no inline styles, no innerHTML, no eval');
  assert.ok(!/^import /m.test(js));
  assert.ok(!text('lab_foam.css').includes('@keyframes'));
  for (const part of ['PROVED IN LEAN', 'NUMERICAL ILLUSTRATION', 'NOT COVERED', 'No proof covers this computation', '[propext, Classical.choice, Quot.sound]', 'IsEdgeIntertwiner on every non-free edge', 'every face representation is unitary', 'Any particular model of quantum gravity']) assert.ok(js.includes(part), part);
  assert.doesNotMatch(js, /\bunique\b|\bnovel\b|breakthrough|PP-\d|first (formal|machine|ever)|—/i);
});

for (const [name, width, height, mobile] of [['a desktop', 1280, 800, false], ['a phone', 375, 812, true]]) {
  test(`#lab/foam in Chrome on ${name}`, async (t) => {
    const chromeBin = findChromeBinary();
    if (!chromeBin) return t.skip('No local Chromium/Chrome binary available');
    const { srv, port } = await startStaticServer();
    t.after(() => closeServer(srv));
    const chrome = await launchChrome(chromeBin);
    t.after(() => chrome.shutdown());
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.problems = []; addEventListener('error', (e) => problems.push(e.message)); addEventListener('unhandledrejection', (e) => problems.push(String(e.reason))); { const old = console.error; console.error = (...a) => { problems.push(a.join(' ')); old(...a); }; }` });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    if (mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/foam` });
    await cdp.evalJs(`(() => {
      window.get = (id) => document.getElementById('sf-' + id);
      window.frames2 = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
      window.until = async (ready) => { for (let i = 0; i < 400 && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); return Boolean(ready()); };
      window.press = async (id) => { get(id).click(); await frames2(); };
      window.values = (k) => [...document.querySelectorAll('.sf-plot')[k].querySelectorAll('dd')].map((n) => n.textContent);
      window.facts = () => [...get('facts').querySelectorAll('dd')].map((n) => n.textContent);
      window.key = async (node, name) => { node.focus(); node.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); await frames2(); };
    })()`);
    assert.ok(await cdp.evalJs(`until(() => document.querySelector('#sf-foam .sf-line')?.hasAttribute('d') && getComputedStyle(document.querySelector('.sf-root')).containerType === 'inline-size')`), 'the page must mount');
    await cdp.evalJs(`get('foam').scrollIntoView({ block: 'center' }); frames2().then(() => true)`);

    // Drag sideways from the middle of the picture.
    const before = await cdp.evalJs(`(() => { const b = get('foam').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, d: document.querySelector('.sf-line').getAttribute('d') }; })()`);
    if (mobile) {
      const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: before.y }] });
      await touch('touchStart', before.x);
      for (let i = 1; i <= 6; i++) await touch('touchMove', before.x + 12 * i);
      await touch('touchEnd');
    } else {
      const mouse = (type, x) => cdp.send('Input.dispatchMouseEvent', { type, x, y: before.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
      await mouse('mousePressed', before.x);
      for (let i = 1; i <= 6; i++) await mouse('mouseMoved', before.x + 12 * i);
      await mouse('mouseReleased', before.x + 72);
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 3, y: 3 });
    }
    assert.notEqual(await cdp.evalJs(`frames2().then(() => document.querySelector('.sf-line').getAttribute('d'))`), before.d, 'dragging must turn the foam');

    const seen = await cdp.evalJs(`(async () => {
      const o = {};
      await press('view');
      await press('trivial');
      o.trivial = [values(0)[0], facts()];
      await press('diag');
      o.diag = values(0)[0];
      await press('bad');
      o.bad = [values(1)[0], values(1)[1], get('el-3').getAttribute('aria-pressed')];
      await press('random-h');
      await press('sweep');
      o.sweep = [values(0), values(1), get('plot-1').querySelector('.sf-trail').getAttribute('d').split('M').length - 1];
      get('psi').value = 37;
      get('psi').dispatchEvent(new Event('input'));
      await frames2();
      o.slider = values(0);
      await press('glue');
      o.glued = [facts()[0], facts()[1], [...document.querySelectorAll('.sf-side:not(.is-off)')].map((n) => n.textContent), document.querySelectorAll('.sf-sheet:not(.is-off)').length];
      await press('flip');
      o.mixed = [facts()[0], get('info').textContent];
      const turned = document.querySelector('.sf-line').getAttribute('d');
      await key(get('foam'), 'ArrowLeft');
      o.turned = turned !== document.querySelector('.sf-line').getAttribute('d');
      for (let i = 0; i < 9; i++) await key(get('foam'), 'PageDown');
      o.seam = get('info').textContent;
      await press('mixed-weights');
      await key(get('grid-2'), 'ArrowRight');
      o.sum = [get('agreement').textContent, get('entry').textContent];
      const view = document.getElementById('lab-view');
      o.overflow = view.scrollWidth - view.clientWidth;
      o.clipped = [...document.querySelectorAll('.sf-root p, .sf-root dd, .sf-root td, .sf-root th, .sf-root span, .sf-root .btn, .sf-root figcaption')].filter((n) => n.scrollWidth > n.clientWidth + 1 && n.clientWidth > 0 && getComputedStyle(n).display !== 'inline').map((n) => n.className + ':' + n.textContent.slice(0, 40));
      o.untold = [...document.querySelectorAll('.sf-root button, .sf-root input, .sf-root a, .sf-theorems tbody tr')].filter((n) => !n.closest('[data-tip]')).map((n) => n.id || n.textContent);
      o.problems = window.problems;
      let changes = 0;
      new MutationObserver((list) => (changes += list.length)).observe(document.querySelector('.sf-root'), { subtree: true, childList: true, attributes: true, characterData: true });
      await new Promise((r) => setTimeout(r, 300));
      o.changes = changes;
      return o;
    })()`);
    assert.equal(seen.trivial[0], '3.000000 + 0.000000 i');
    assert.deepEqual(seen.trivial[1], ['thetaCylinderFoam', '4 / 8 / 3', '3.000 + 0.000 i', '3.000 + 0.000 i', '9.000 + 0.000 i']);
    assert.equal(seen.diag, '1.000000 + 0.000000 i');
    assert.deepEqual(seen.bad, ['0.000000 + 0.500000 i', '0.000000 − 0.500000 i', 'true']);
    assert.equal(seen.sweep[0][0], seen.sweep[0][1]);
    assert.match(seen.sweep[0][2], /^(0|\d\.\de−1[4-7]) over 400 g$/);
    assert.match(seen.sweep[1][2], /^0\.\d+ over 400 g$/);
    assert.equal(seen.sweep[2], 400);
    assert.equal(seen.slider[0], seen.slider[1]);
    assert.deepEqual(seen.glued, ['thetaGluedFoam', '6 / 13 / 6', ['SOURCE', 'SEAM', 'TARGET'], 6]);
    assert.equal(seen.mixed[0], 'thetaMixedGluedFoam');
    assert.match(seen.mixed[1], /dualRep su2FundRep/);
    assert.ok(seen.turned, 'arrow keys must turn the foam');
    assert.match(seen.seam, /^SEAM EDGE e₀.*\(incoming, incoming\)/);
    assert.deepEqual(seen.sum, ['64 of 64 entries equal', '(000, 001): glued 0, product 0']);
    assert.equal(seen.overflow, 0);
    assert.deepEqual(seen.clipped, []);
    assert.deepEqual(seen.untold, [], 'every control and theorem has a rollover');
    assert.deepEqual(seen.problems, []);
    assert.equal(seen.changes, 0, 'nothing is drawn while nothing changes');
  });
}
