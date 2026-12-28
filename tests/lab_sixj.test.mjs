import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');

const { instance } = await WebAssembly.instantiate(fs.readFileSync(path.join(PUB, 'lab_sixj.wasm')));
const wasm = instance.exports;
const u = new Uint32Array(wasm.memory.buffer, wasm.u_ptr(), 256);
const f = new Float64Array(wasm.memory.buffer, wasm.f_ptr(), 4096);
const words = () => new TextDecoder().decode(new Uint8Array(wasm.memory.buffer, wasm.text_ptr(), wasm.text_len()));
function six(...labels) {
  u.set(labels);
  const triads = wasm.tetrahedron();
  return { triads, value: f[0], text: words(), orbit: u[8], same: u[9] };
}

/** Repeatable numbers 0 <= n < below. */
function numbers(seed) {
  let state = seed;
  return (below) => {
    state = (state * 48271) % 2147483647;
    return state % below;
  };
}

/* An independent evaluation with BigInt fractions: Racah's sum over t, with the squared triangle factors. */
const factorial = (() => {
  const known = [1n];
  return (n) => {
    while (known.length <= n) known.push(known.at(-1) * BigInt(known.length));
    return known[n];
  };
})();
const gcd = (a, b) => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));
const fraction = (p, q) => {
  const g = gcd(p, q);
  return [p / g, q / g];
};
const admissible = (a, b, c) => c <= a + b && a <= b + c && b <= a + c && (a + b + c) % 2 === 0;
/** [sign, p, q] with value sign sqrt(p/q) */
function racah(a, b, c, d, e, g) {
  const faces = [[a, b, c], [a, e, g], [d, b, g], [d, e, c]];
  if (!faces.every((face) => admissible(...face))) return ['0'];
  let [p, q] = [1n, 1n];
  for (const [x, y, z] of faces) {
    p *= factorial((x + y - z) / 2) * factorial((x + z - y) / 2) * factorial((y + z - x) / 2);
    q *= factorial((x + y + z) / 2 + 1);
  }
  const s = faces.map((face) => face.reduce((sum, x) => sum + x) / 2);
  const m = [(a + b + d + e) / 2, (b + c + e + g) / 2, (a + c + d + g) / 2];
  let [num, den] = [0n, 1n];
  for (let t = Math.max(...s); t <= Math.min(...m); t++) {
    let below = 1n;
    for (const x of s) below *= factorial(t - x);
    for (const x of m) below *= factorial(x - t);
    [num, den] = fraction(num * below + (t % 2 ? -1n : 1n) * factorial(t + 1) * den, den * below);
  }
  if (num === 0n) return ['0'];
  return [num < 0n ? '-' : '+', ...fraction(p * num * num, q * den * den)];
}

test('#lab/sixj: the seven values proved in Lean', () => {
  for (const [labels, expected] of [
    [[1, 1, 2, 1, 1, 2], '+|1|6|1|1|36'],
    [[1, 1, 0, 1, 1, 0], '-|1|2|1|1|4'],
    [[1, 1, 2, 1, 1, 0], '+|1|2|1|1|4'],
    [[2, 2, 2, 2, 2, 2], '+|1|6|1|1|36'],
    [[2, 2, 0, 2, 2, 0], '+|1|3|1|1|9'],
    [[2, 2, 4, 2, 2, 4], '+|1|30|1|1|900'],
    [[2, 2, 2, 2, 2, 4], '+|1|6|1|1|36'],
  ]) assert.equal(six(...labels).text, expected, labels.join(' '));
});

test('#lab/sixj: exact values agree with a BigInt evaluation of Racah’s sum', () => {
  const check = (labels) => {
    const { text: found, value } = six(...labels);
    const [sign, num, den, rad, p, q] = found.split('|');
    const [s, pp, qq] = racah(...labels);
    assert.equal(sign, s, labels.join(' '));
    if (s === '0') return assert.equal(value, 0);
    assert.deepEqual([BigInt(p), BigInt(q)], [pp, qq], labels.join(' '));
    assert.equal(BigInt(num) ** 2n * BigInt(rad) * qq, BigInt(den) ** 2n * pp);
    const float = (s === '-' ? -1 : 1) * Math.sqrt(Number(pp) / Number(qq));
    assert.ok(Math.abs(value - float) <= 1e-14 * Math.abs(float), `${value} and ${float}`);
  };
  let nonzero = 0;
  for (let i = 0; i < 5 ** 6; i++) {
    const labels = [0, 1, 2, 3, 4, 5].map((k) => Math.floor(i / 5 ** k) % 5);
    check(labels);
    if (racah(...labels)[0] !== '0') nonzero++;
  }
  assert.ok(nonzero > 500);
  const random = numbers(5);
  for (let i = 0; i < 4000; i++) check(Array.from({ length: 6 }, () => random(41)));
  check([40, 40, 40, 40, 40, 40]);
});

test('#lab/sixj: triads, the 24 symmetries and the closed formulas', () => {
  const random = numbers(9);
  let full = 0;
  for (let i = 0; i < 3000; i++) {
    const [a, b, c, d, e, g] = Array.from({ length: 6 }, () => random(12));
    const { triads, text: exact, orbit, same } = six(a, b, c, d, e, g);
    const expected = [[a, b, c], [a, e, g], [d, b, g], [d, e, c]].reduce((bits, face, k) => bits | (admissible(...face) << k), 0);
    assert.equal(triads, expected);
    assert.equal(same, 1);
    assert.equal(24 % orbit, 0);
    if (orbit === 24) full++;
    const images = [[b, a, c, e, d, g], [a, c, b, d, g, e], [c, b, a, g, e, d], [b, c, a, e, g, d], [d, e, c, a, b, g], [d, b, g, a, e, c], [a, e, g, d, b, c]];
    images.forEach((image, k) => {
      u.set([a, b, c, d, e, g]);
      wasm.symmetry(k);
      assert.deepEqual([...u.subarray(0, 6)], image);
      assert.equal(six(...image).text, exact);
    });
  }
  assert.ok(full > 1000);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-14, `${a} and ${b}`);
  const sign = (n) => (n % 2 ? -1 : 1);
  for (let b = 0; b < 12; b++) for (let c = 0; c < 12; c++) for (let d = 0; d < 24; d++) {
    if (admissible(b, c, d)) near(six(0, b, b, d, c, c).value, sign((b + c + d) / 2) * Math.sqrt(1 / ((b + 1) * (c + 1))));
    const [x, z, w] = [b, c, d];
    const below = (x + 1) * (x + 2) * (z + 1) * (z + 2);
    const p = (w + z + x + 2) / 2;
    if (admissible(w, x, z)) near(six(1, x, x + 1, w, z + 1, z).value, sign(p) * Math.sqrt((((x + z + 2 - w) / 2) * (p + 1)) / below));
    if (admissible(w, z, x + 1) && admissible(w, x, z + 1)) near(six(1, x, x + 1, w, z, z + 1).value, sign((w + z + 1 + x) / 2) * Math.sqrt((((w + x + 1 - z) / 2) * ((w + z + 1 - x) / 2)) / below));
  }
});

test('#lab/sixj: the pentagon identity on random spins, and its failure without phase or with one sign reversed', () => {
  wasm.seed(12345);
  let broken = 0;
  for (let i = 0; i < 1500; i++) {
    wasm.random_pentagon(i % 3 ? 10 : 16, 3);
    const n = [...u.subarray(0, 9)];
    const [n1, n2, n3, n4, n12, n34, n123, n234, N] = n;
    for (const face of [[n1, n2, n12], [n3, n4, n34], [n12, n3, n123], [n123, n4, N], [n2, n34, n234], [n1, n234, N], [n12, n34, N]]) assert.ok(admissible(...face), n.join(' '));
    const count = wasm.pentagon(0, 0);
    assert.equal(count, Math.min(n2, n3) + 1);
    assert.equal(u[10], 1, `exact equality for ${n.join(' ')}`);
    assert.ok(Math.abs(f[4]) < 1e-14, `float difference ${f[4]}`);
    const left = f[0];
    const terms = Array.from({ length: count }, (_, k) => [...f.subarray(8 + 7 * k, 15 + 7 * k)]);
    if (i < 200) {
      const v = (...labels) => {
        const [s, p, q] = racah(...labels);
        return s === '0' ? 0 : (s === '-' ? -1 : 1) * Math.sqrt(Number(p) / Number(q));
      };
      const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-14, `${a} and ${b}`);
      near(left, v(n12, n3, n123, n4, N, n34) * v(n1, n2, n12, n34, N, n234));
      let sum = 0;
      for (const [x, amount, partial] of terms) {
        const own = (((n.reduce((a, b) => a + b) + x) >> 1) % 2 ? -1 : 1) * (x + 1) * v(n1, n2, n12, n3, n123, x) * v(n1, x, n123, n4, N, n234) * v(n2, n3, x, n4, n234, n34);
        near(amount, own);
        near(partial, (sum += own));
      }
    }
    const k = terms.findIndex((one) => one[1] !== 0);
    u.set(n);
    wasm.pentagon(2, k);
    assert.equal(u[10], 0);
    assert.ok(Math.abs(f[4] + 2 * terms[k][1]) < 1e-14);
    u.set(n);
    wasm.pentagon(1, 0);
    if (!u[10]) broken++;
  }
  assert.ok(broken > 1300, `without the phase the sum misses in ${broken} of 1500 cases`);
  // Without hypotheses: arbitrary labels, mostly inadmissible.
  const random = numbers(3);
  for (let i = 0; i < 2000; i++) {
    u.set(Array.from({ length: 9 }, () => random(6)));
    wasm.pentagon(0, 0);
    assert.equal(u[10], 1);
  }
});

test('#lab/sixj: recoupling matrices are orthogonal and bounded', () => {
  const random = numbers(17);
  let seen = 0;
  for (let i = 0; i < 300; i++) {
    const four = i ? Array.from({ length: 4 }, () => random(i < 250 ? 10 : 25)) : [24, 24, 24, 24];
    u.set(four);
    const n = wasm.matrix();
    if (!n) continue;
    seen++;
    assert.equal(u[10], 1);
    assert.ok(f[0] < 1e-13 && f[1] < 1e-13 && f[2] <= 1 + 1e-15);
    const [c, g, m] = [u[16], u[64], f[8]];
    const [a, b, d, e] = four;
    const own = ((a + b + d + e) / 2) % 2 ? -1 : 1;
    assert.ok(Math.abs(m - own * Math.sqrt((c + 1) * (g + 1)) * six(a, b, c, d, e, g).value) < 1e-14);
  }
  assert.ok(seen > 80);
  assert.equal(wasm.overflowed(), 0, 'no integer outgrew its 1280 bits');
});

test('#lab/sixj: the amber estimate approaches the symbol for large spins', () => {
  u.set([40, 40, 40, 40, 40, 40]);
  wasm.view(0, 0);
  const side = 20.5;
  assert.ok(Math.abs(f[12] - side ** 3 / (6 * Math.SQRT2)) < 1e-9, 'volume of the regular tetrahedron');
  const count = wasm.scan(5);
  const k = [...u.subarray(16, 16 + count)].indexOf(40);
  const regular = Math.cos(6 * side * (Math.PI - Math.acos(1 / 3)) + Math.PI / 4) / Math.sqrt(12 * Math.PI * (side ** 3 / (6 * Math.SQRT2)));
  assert.ok(Math.abs(f[2 * k + 1] - regular) < 1e-12);
  assert.ok(Math.abs(f[2 * k] - regular) < 2e-4);
});

test('#lab/sixj keeps to the rules of the site and says what is proved', () => {
  for (const name of ['index.html', 'app.js']) assert.ok(!/lab_sixj/.test(text(name)), `${name} must not mention this page`);
  const page = text('lab_sixj.js');
  assert.ok(!/\.style\b|innerHTML|eval\(/.test(page), 'no inline styles, no innerHTML');
  assert.ok(!/^import /m.test(page));
  assert.ok(!/Math\.random/.test(page), 'random numbers come from the wasm');
  const css = text('lab_sixj.css');
  assert.ok(!/@keyframes|gradient|box-shadow/.test(css));
  for (const sentence of ['PROVED IN LEAN', 'NUMERICAL ILLUSTRATION', 'NOT COVERED', 'Ponzano–Regge asymptotics for large spins.', 'Regge symmetries beyond the 24 tetrahedral ones.', 'back-coupling sum rule', 'The program is not verified in Lean.', '[propext, Classical.choice, Quot.sound]', 'PhysProof.Algebra.LieGroup.SU2Wigner6j']) assert.ok(page.includes(sentence), sentence);
  assert.doesNotMatch(page, /PP-\d|\bnovel\b|\bunique\b|breakthrough|for the first time|first (formal|machine|ever)|—/i);
});

for (const [name, width, height, mobile] of [['desktop', 1280, 800, false], ['phone', 375, 812, true]]) {
  test(`#lab/sixj in Chrome, ${name}: pointer, keyboard, no overflow, still when idle`, async (t) => {
    const chromeBin = findChromeBinary();
    if (!chromeBin) return t.skip('No local Chromium/Chrome binary available');
    const { srv, port } = await startStaticServer();
    t.after(() => closeServer(srv));
    const chrome = await launchChrome(chromeBin);
    t.after(() => chrome.shutdown());
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    if (mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.problems = []; addEventListener('error', (e) => problems.push(e.message)); addEventListener('unhandledrejection', (e) => problems.push(String(e.reason)));
        addEventListener('securitypolicyviolation', (e) => problems.push('CSP ' + e.violatedDirective));
        const old = console.error; console.error = (...a) => { problems.push(a.join(' ')); old(...a); };`,
    });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/sixj` });
    await cdp.evalJs(`(() => {
      window.until = async (ready) => { for (let i = 0; i < 400 && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); return Boolean(ready()); };
      window.get = (id) => document.getElementById(id);
      window.frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
      window.key = async (id, value, shiftKey = false) => { get(id).focus(); get(id).dispatchEvent(new KeyboardEvent('keydown', { key: value, shiftKey, bubbles: true, cancelable: true })); await frames(); };
      window.press = async (id) => { get(id).click(); await frames(); };
    })()`);
    assert.ok(await cdp.evalJs(`until(() => get('sj-exact')?.textContent.startsWith('=') && document.querySelector('.sj-face')?.hasAttribute('d') && getComputedStyle(document.querySelector('.sj-root')).containerType === 'inline-size')`), 'the page mounts');

    // Turn the tetrahedron by a horizontal drag beside the edges.
    const from = await cdp.evalJs(`(async () => { get('sj-solid').scrollIntoView({ block: 'center' }); await frames(); const b = get('sj-solid').getBoundingClientRect(); return { x: b.left + 30, y: b.bottom - 24, d: document.querySelector('.sj-face').getAttribute('d') }; })()`);
    for (let i = 0; i <= 5; i++) {
      const x = from.x + 20 * i;
      if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x, y: from.y }] });
      else await cdp.send('Input.dispatchMouseEvent', { type: i ? 'mouseMoved' : 'mousePressed', x, y: from.y, button: 'left', buttons: 1, clickCount: 1 });
    }
    if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: from.x + 100, y: from.y, button: 'left', clickCount: 1 });
    assert.notEqual(await cdp.evalJs(`frames().then(() => document.querySelector('.sj-face').getAttribute('d'))`), from.d, 'a drag turns the tetrahedron');

    const seen = await cdp.evalJs(`(async () => {
      const out = {};
      out.start = [get('sj-exact').textContent, get('sj-orbit').textContent, get('sj-status').textContent];
      await press('sj-sym-flip12');
      out.flipped = [get('sj-exact').textContent, get('sj-spin-a').textContent];
      await key('sj-spin-a', 'ArrowUp');
      out.odd = [get('sj-exact').textContent, get('sj-status').textContent, document.querySelectorAll('.sj-triad.is-bad').length];
      const turned = document.querySelector('.sj-face').getAttribute('d');
      await key('sj-solid', 'ArrowLeft');
      out.turned = document.querySelector('.sj-face').getAttribute('d') !== turned;
      await press('sj-val-half_all_singlet');
      out.proved = [get('sj-exact').textContent, get('sj-status').textContent];
      out.pent = [get('sj-gap-exact').textContent, get('sj-verdict').textContent];
      await press('sj-flip');
      out.altered = [get('sj-gap-exact').textContent, get('sj-verdict').textContent, get('sj-flip').getAttribute('aria-pressed')];
      await press('sj-flip');
      await press('sj-random');
      out.random = [get('sj-gap-exact').textContent, document.querySelectorAll('.sj-term-bar').length >= 4];
      const term = get('sj-term').textContent;
      await key('sj-sum', 'ArrowRight');
      if (get('sj-term').textContent === term) await key('sj-sum', 'ArrowLeft');
      out.term = get('sj-term').textContent !== term;
      out.matrix = [get('sj-exact-mat').textContent, get('sj-heat').querySelectorAll('.sj-cell').length];
      const entry = get('sj-cell').textContent;
      await key('sj-heat', 'ArrowDown');
      out.entry = get('sj-cell').textContent !== entry;
      await press('sj-load');
      out.loaded = get('sj-cell').textContent.includes(get('sj-exact').textContent.slice(2));
      // In every proved example and from many sides: the labels keep off each other and off the note, and nothing leaves the drawing.
      out.crowded = [];
      const solid = get('sj-solid');
      for (const id of [...document.querySelectorAll('[id^="sj-val-"]')].map((n) => n.id)) {
        await press(id);
        for (let turn = 0; turn < 12; turn++) {
          const frame = solid.getBoundingClientRect();
          const notes = [...solid.children].filter((n) => n.matches('text') && n.textContent).map((n) => n.getBoundingClientRect());
          const boxes = [...solid.querySelectorAll('.sj-tag rect')].map((n) => n.getBoundingClientRect()).concat(notes);
          const apart = (p, q) => p.right <= q.left || q.right <= p.left || p.bottom <= q.top || q.bottom <= p.top;
          if (boxes.length !== 6 + notes.length || !notes.length || boxes.some((p, i) => p.left < frame.left || p.right > frame.right || p.top < frame.top || p.bottom > frame.bottom || boxes.slice(0, i).some((q) => !apart(p, q)))) out.crowded.push(id + ' ' + turn);
          await key('sj-solid', turn % 4 === 3 ? 'ArrowUp' : 'ArrowLeft');
        }
      }
      get('lab-view').scrollTop = 0;
      const view = get('lab-view');
      out.overflow = view.scrollWidth - view.clientWidth;
      out.clipped = [...document.querySelectorAll('.sj-root *')].filter((n) => !n.closest('svg') && n.clientWidth && n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent.slice(0, 40));
      out.tips = [...document.querySelectorAll('.sj-root button, .sj-root a, .sj-root tbody tr, .sj-root [tabindex]')].filter((n) => !/\\x1e/.test(n.dataset.tip ?? '')).map((n) => n.outerHTML.slice(0, 80));
      out.small = [...document.querySelectorAll('.sj-root *')].filter((n) => !n.closest('.btn') && !n.children.length && n.textContent && parseFloat(getComputedStyle(n).fontSize) < 11).map((n) => n.textContent.slice(0, 40));
      await new Promise((r) => setTimeout(r, 300));
      let changes = 0;
      const watch = new MutationObserver((list) => (changes += list.length));
      watch.observe(document.querySelector('.sj-root'), { subtree: true, childList: true, attributes: true, characterData: true });
      await new Promise((r) => setTimeout(r, 400));
      out.changes = changes;
      out.problems = problems.filter((p) => !/WebSocket/.test(p));
      return out;
    })()`);
    assert.deepEqual(seen.start.slice(0, 2), ['= √5 / 247', '24 labelings, one value']);
    assert.match(seen.start[2], /^COMPUTED/);
    assert.deepEqual(seen.flipped, ['= √5 / 247', 'a9']);
    assert.deepEqual(seen.odd, ['= 0', 'PROVED: wigner6j_eq_zero_of_not_tetAdmissible', 2]);
    assert.ok(seen.turned);
    assert.deepEqual(seen.proved, ['= −1 / 2', 'PROVED: wigner6j_half_all_singlet']);
    assert.equal(seen.pent[0], '0');
    assert.match(seen.pent[1], /^PROVED: wigner6j_biedenharn_elliott/);
    assert.equal(seen.altered[0], '≠ 0');
    assert.match(seen.altered[1], /^ALTERED SUM, not the theorem/);
    assert.equal(seen.altered[2], 'true');
    assert.deepEqual(seen.random, ['0', true]);
    assert.ok(seen.term && seen.entry && seen.loaded, JSON.stringify(seen));
    assert.deepEqual(seen.matrix, ['yes, 6 × 6', 36]);
    assert.equal(seen.overflow, 0);
    assert.deepEqual(seen.clipped, []);
    assert.deepEqual(seen.crowded, [], 'no label of the tetrahedron covers another or is cut off');
    assert.deepEqual(seen.tips, [], 'every control has a rollover');
    assert.deepEqual(seen.small, [], 'no text below 11 px');
    assert.deepEqual(seen.problems, []);
    assert.equal(seen.changes, 0, 'nothing is drawn while nothing changes');
  });
}
