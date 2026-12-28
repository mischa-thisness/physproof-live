import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const { instance } = await WebAssembly.instantiate(fs.readFileSync(path.join(PUB, 'lab_sprinkle.wasm')));
const w = instance.exports;

/** The definition itself, in O(N^3): ordered pairs p != q with p <= q in both null coordinates, by the number strictly between. */
function bruteForce(points) {
  const below = ([a, b], [c, d]) => a <= c && b <= d && (a !== c || b !== d);
  const counts = [0, 0, 0];
  for (const p of points) for (const q of points) {
    if (!below(p, q)) continue;
    const between = points.filter((z) => below(p, z) && below(z, q)).length;
    if (between < 3) counts[between]++;
  }
  return counts;
}
function load(points) {
  points.forEach(([u, v], i) => w.set_point(i, u, v));
  w.set_count(points.length);
  return [0, 1, 2].map((k) => w.count(k));
}
const actionOf = (n, [a, b, c]) => n - 2 * a + 4 * b - 2 * c;
const shownPoints = (n) => Array.from({ length: n }, (_, i) => [w.point_u(i), w.point_v(i)]);
/** Midpoint rule on a grid that is fine near the axes: x = s^3, y = t^3. Independent of the quadrature in the module. */
function doubleIntegral(f, steps = 700) {
  let sum = 0;
  for (let i = 0; i < steps; i++) for (let j = 0; j < steps; j++) {
    const [s, t] = [(i + 0.5) / steps, (j + 0.5) / steps];
    sum += 9 * s * s * t * t * f(s ** 3, t ** 3);
  }
  return sum / steps ** 2;
}

test('#lab/sprinkle: small sets by hand', () => {
  const cases = [
    [[], [0, 0, 0], 0],
    [[[0.5, 0.5]], [0, 0, 0], 1],
    [[[0.2, 0.3], [0.6, 0.7]], [1, 0, 0], 0],
    [[[0.2, 0.7], [0.6, 0.3]], [0, 0, 0], 2],
    [[[0.2, 0.3], [0.2, 0.7]], [1, 0, 0], 0], // lightlike pairs are ordered: Precedes is |dx| <= dt
    [[[0.1, 0.1], [0.5, 0.5], [0.9, 0.9]], [2, 1, 0], 3],
    [[[0.9, 0.9], [0.1, 0.1], [0.6, 0.4], [0.4, 0.6]], [4, 0, 1], -6],
    [[[0.1, 0.1], [0.3, 0.3], [0.6, 0.6], [0.9, 0.9]], [3, 2, 1], 4],
  ];
  for (const [points, counts, action] of cases) {
    assert.deepEqual(load(points), counts);
    assert.equal(w.action_shown(), action);
  }
});

test('#lab/sprinkle: interval counts, layers and intervals equal the definition, by brute force', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const n = w.sprinkle(seed % 3 ? 40 : 120, seed);
    const points = shownPoints(n);
    const counts = [0, 1, 2].map((k) => w.count(k));
    assert.deepEqual(counts, bruteForce(points), `seed ${seed}`);
    assert.equal(w.action_shown(), actionOf(n, counts));
    assert.equal(w.pair_total(), counts[0] + counts[1] + counts[2]);
    if (!n) continue;
    const q = seed % n;
    const below = (a, b) => a !== b && points[a][0] <= points[b][0] && points[a][1] <= points[b][1];
    const all = points.map((_, i) => i);
    const past = all.filter((y) => below(y, q));
    const size = (a, b) => all.filter((z) => below(a, z) && below(z, b)).length;
    assert.deepEqual([4, 5, 6].map((what) => w.classify(q, what)), [0, 1, 2].map((k) => past.filter((y) => size(y, q) === k).length));
    assert.equal(w.classify(q, 1), past.length);
    assert.equal(w.classify(q, 2), all.filter((z) => below(q, z)).length);
    for (const y of all) assert.equal(w.interval(q, y), below(q, y) ? size(q, y) : below(y, q) ? size(y, q) : -1);
  }
  // A lattice has many equal coordinates.
  const lattice = Array.from({ length: 36 }, (_, i) => [(i % 6) / 6, Math.floor(i / 6) / 6]);
  assert.deepEqual(load(lattice), bruteForce(lattice));
});

test('#lab/sprinkle: a boost keeps the volume and every count', () => {
  const n = w.sprinkle(150, 5);
  const before = [0, 1, 2].map((k) => w.count(k));
  const null2 = shownPoints(n);
  for (const eta of [-1.2, -0.4, 0.3, 1.2]) {
    const [wu, wv] = [w.width_u(eta), w.width_v(eta)];
    assert.ok(Math.abs((wu * wv) / 2 - 1) < 1e-12);
    const events = null2.map(([u, v]) => ({ t: (u * wu + v * wv) / 2, x: (u * wu - v * wv) / 2 }));
    assert.deepEqual(bruteForce(events.map(({ t, x }) => [t + x, t - x])), before, `rapidity ${eta}`);
    // The picture is this diamond: a pixel up is a step in time.
    const unit = w.project(600, 500, 20, eta);
    const xy = new Float32Array(w.memory.buffer, w.screen_ptr(), 2 * n);
    for (const i of [0, 7, n - 1]) {
      assert.ok(Math.abs((xy[2 * i] - xy[2]) / unit - (events[i].x - events[1].x)) < 1e-4);
      assert.ok(Math.abs((xy[3] - xy[2 * i + 1]) / unit - (events[i].t - events[1].t)) < 1e-4);
    }
    assert.ok(xy.every((value, i) => value > 19 && value < (i % 2 ? 481 : 581)));
  }
});

test('#lab/sprinkle: formulas against independent integration', () => {
  for (const x of [-30, -1, -1e-3, 0.5, 7]) assert.ok(Math.abs(w.exp(x) / Math.exp(x) - 1) < 1e-13);
  for (const x of [1e-6, 0.3, 1, 5, 2000]) assert.ok(Math.abs(w.ln(x) - Math.log(x)) < 1e-13 * Math.max(1, Math.abs(Math.log(x))));
  for (const r of [0.1, 1, 10, 100]) {
    [1, 1, 2].forEach((factorial, k) => {
      const direct = r * r * doubleIntegral((x, y) => ((1 - x) * (1 - y) * (r * x * y) ** k * Math.exp(-r * x * y)) / factorial);
      assert.ok(Math.abs(w.expected_count(r, k) / direct - 1) < 1e-4, `E[N_${k}] at ${r}`);
    });
    const field = (s, t) => (1 - s) ** 2 * (1 - t) ** 2;
    const kernel = (z) => (1 - 2 * z + (z * z) / 2) * Math.exp(-z);
    const direct = 4 * r * (-1 + 2 * r * doubleIntegral((s, t) => field(s, t) * kernel(r * s * t)));
    assert.ok(Math.abs(w.expected_tip(r) - direct) < 0.01, `d'Alembertian at ${r}: ${w.expected_tip(r)} and ${direct}`);
  }
  for (const r of [0.1, 1, 10, 100, 2000]) {
    const alternating = r - 2 * w.expected_count(r, 0) + 4 * w.expected_count(r, 1) - 2 * w.expected_count(r, 2);
    assert.ok(Math.abs(alternating - (1 - Math.exp(-r))) < 1e-9 && Math.abs(w.expected_action(r) - (1 - Math.exp(-r))) < 1e-14);
  }
  assert.ok(Math.abs(w.expected_tip(1e5) + 16) < 0.01, 'the limit is -16');
});

test('#lab/sprinkle: with a fixed seed, sample means lie within 4 standard errors, and N is Poisson', () => {
  for (const [r, times] of [[0.1, 40000], [1, 40000], [10, 40000], [100, 10000], [1000, 2000]]) {
    w.run_reset(r, 11);
    assert.equal(w.run_step(times), times);
    const exact = [r, w.expected_count(r, 0), w.expected_count(r, 1), w.expected_count(r, 2), 1 - Math.exp(-r)];
    exact.forEach((value, i) => {
      const [mean, error] = [w.run_stat(i, 1), w.run_stat(i, 3)];
      if (mean > 0) assert.ok(Math.abs(mean - value) < 4 * error, `quantity ${i} at ${r}: ${mean} +- ${error}, not ${value}`);
    });
    const variance = w.run_stat(0, 2) ** 2;
    assert.ok(Math.abs(variance / r - 1) < 4 * Math.sqrt((2 + 1 / r) / times), `variance of N at ${r}: ${variance}`);
    const bins = w.histogram(61);
    const inside = Array.from({ length: bins }, (_, i) => w.bin(i)).reduce((a, b) => a + b, 0);
    assert.ok(inside <= times && inside > 0.98 * times);
  }
  w.tip_reset(5);
  for (let i = 0; i < w.tip_size(); i++) {
    w.tip_step(i, 20000);
    assert.ok(Math.abs(w.tip_stat(i, 1) - w.expected_tip(w.tip_mean(i))) < 4 * w.tip_stat(i, 3), `tip at ${w.tip_mean(i)}`);
  }
  w.grid_reset(9);
  assert.equal(w.grid_step(3, 50), 50);
  assert.ok(Math.abs(w.grid_mean(0) - 0.1) < 1e-12 && Math.abs(w.grid_mean(w.grid_size() - 1) - 2000) < 1e-8);
});

test('#lab/sprinkle keeps to the rules of the site and says what is proved', () => {
  for (const name of ['index.html', 'app.js']) assert.ok(!text(name).includes('lab_sprinkle'), `${name} must not mention this page`);
  const js = text('lab_sprinkle.js');
  const css = text('lab_sprinkle.css');
  assert.ok(!/\.style\b|innerHTML|eval\(/.test(js) && !/^import /m.test(js));
  assert.ok(css.includes('@layer views{') && css.includes('var(--s0)') && !css.includes('@keyframes'));
  assert.ok(!/Math\.random/.test(js), 'random numbers come from the module');
  for (const sentence of [
    'Variance, almost sure convergence, or convergence of single sprinklings. Only expectations are proved to converge.',
    'No proof covers this code.',
    'evaluated in floating point without error bounds',
    '[propext, Classical.choice, Quot.sound]',
    'PROVED IN LEAN', 'NUMERICAL ILLUSTRATION', 'NOT COVERED',
  ]) assert.ok(js.includes(sentence), sentence);
  assert.doesNotMatch(js, /\b(novel|unique|breakthrough|quantum gravity solved)\b|\bthe first\b|first (formal|ever)|PP-\d|—/i);
});

for (const [name, width, height, mobile] of [['desktop', 1280, 800, false], ['phone', 375, 812, true]]) {
  test(`#lab/sprinkle in Chrome, ${name}: select, hover, keyboard, sliders, and stand still afterwards`, { timeout: 120_000 }, async (t) => {
    const chromeBin = findChromeBinary();
    if (!chromeBin) return t.skip('No local Chromium/Chrome binary available');
    const { srv, port } = await startStaticServer();
    t.after(() => closeServer(srv));
    const chrome = await launchChrome(chromeBin);
    t.after(() => chrome.shutdown());
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.problems = [];
      addEventListener('error', (e) => problems.push(String(e.message)));
      addEventListener('unhandledrejection', (e) => problems.push(String(e.reason)));
      addEventListener('securitypolicyviolation', (e) => problems.push('CSP ' + e.violatedDirective));
      const log = console.error; console.error = (...a) => { problems.push(a.join(' ')); log(...a); };` });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/sprinkle` });
    await cdp.evalJs(`(async () => {
      window.until = async (ready, tries = 400) => { for (let i = 0; i < tries && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); return Boolean(ready()); };
      window.get = (id) => document.getElementById(id);
      window.frames2 = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
      window.numbers = () => [...document.querySelectorAll('#bd-sum .bd-term-v')].map((n) => Number(n.textContent.replace(/,/g, '').replace('−', '-')));
      window.told = () => get('bd-status').textContent;
    })()`);
    assert.ok(await cdp.evalJs(`until(() => get('bd-figure')?.clientHeight > 200 && get('bd-figure').querySelector('canvas').width > 300 && numbers()[0] > 0)`));
    assert.equal(await cdp.evalJs('location.hash'), '#lab/sprinkle');
    const first = await cdp.evalJs('numbers()');
    assert.equal(first[4], actionOf(first[0], first.slice(1, 4)));

    // Pointer: select a point, then point at (or tap) others until one is related to it.
    await cdp.evalJs(`get('bd-figure').scrollIntoView({ block: 'center' }); frames2().then(() => true)`);
    const box = await cdp.evalJs(`(() => { const b = get('bd-figure').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const go = async (fx, fy, press) => {
      const [x, y] = [box.x + fx * box.w, box.y + fy * box.h];
      if (mobile) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
        if (press) for (const type of ['mousePressed', 'mouseReleased']) await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
      }
      await cdp.evalJs('frames2().then(() => true)');
    };
    await go(0.5, 0.45, true);
    assert.ok(await cdp.evalJs(`until(() => /^q: \\|past\\| = \\d+/.test(told()))`), await cdp.evalJs('told()'));
    let pair = '';
    for (let i = 0; i < 40 && !/between\./.test(pair); i++) {
      await go(0.5, 0.52 + 0.008 * i, false);
      pair = await cdp.evalJs('told()');
    }
    assert.match(pair, /Second element: in the (past|future) of q, \d+ elements? between\./);

    const seen = await cdp.evalJs(`(async () => {
      const out = {};
      const figure = get('bd-figure');
      const key = async (name, shiftKey = false) => { figure.dispatchEvent(new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true, cancelable: true })); await frames2(); return told(); };
      figure.focus({ preventScroll: true });
      out.clear = await key('Escape');
      out.start = await key('ArrowUp');
      out.moved = await key('ArrowRight');
      out.pair = await key('ArrowDown', true);
      const set = async (id, value) => { get(id).value = value; get(id).dispatchEvent(new Event('input')); await frames2(); };
      const before = numbers().join();
      await set('bd-boost', 1);
      out.boostKeeps = numbers().join() === before;
      get('bd-new').click();
      await frames2();
      out.fresh = numbers().join() !== before;
      await set('bd-density', -1);
      out.small = numbers();
      await set('bd-density', 1);
      out.ten = numbers();
      return out;
    })()`);
    // One request to the browser may take 20 s, the whole run longer.
    let finished = false;
    for (let i = 0; i < 6 && !finished; i++) finished = await cdp.evalJs(`until(() => get('bd-run').textContent === '10,000 MORE', 600)`);
    assert.ok(finished, 'the run ends by itself');
    const end = await cdp.evalJs(`(async () => {
      const out = {};
      await frames2();
      out.rows = [...get('bd-counts').rows].map((r) => [...r.cells].map((c) => c.textContent.replace(/−/g, '-')));
      out.marks = ['bd-histogram', 'bd-curve', 'bd-spread', 'bd-wave'].map((id) => get(id).querySelectorAll('path').length);
      const root = document.querySelector('.bd-root');
      const view = get('lab-view');
      out.overflow = view.scrollWidth - view.clientWidth;
      out.clipped = [...root.querySelectorAll('p,h3,h4,li,button,a,th,td,span')].filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline').map((n) => n.textContent.slice(0, 40));
      out.outside = [...root.querySelectorAll('svg.bd-chart text')].filter((n) => { const a = n.getBoundingClientRect(), b = n.ownerSVGElement.getBoundingClientRect(); return a.left < b.left - 1 || a.right > b.right + 1 || a.bottom > b.bottom + 1; }).map((n) => n.textContent);
      out.small11 = [...root.querySelectorAll('p,li,td,th,text')].filter((n) => parseFloat(getComputedStyle(n).fontSize) < 11).length;
      out.noTip = [...root.querySelectorAll('button,a,input,tbody tr')].filter((n) => !n.closest('[data-tip]')).length;
      let changes = 0;
      const watch = new MutationObserver((list) => (changes += list.length));
      watch.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
      await new Promise((r) => setTimeout(r, 400));
      out.changes = changes;
      out.problems = problems;
      return out;
    })()`);
    assert.match(seen.clear, /^Select a point/);
    assert.match(seen.start, /^q: /);
    assert.notEqual(seen.moved, seen.start);
    assert.match(seen.pair, /Second element/);
    assert.ok(seen.boostKeeps && seen.fresh, 'a boost keeps the counts, a new sprinkling changes them');
    assert.ok(seen.small[0] < 5 && seen.ten[0] > 0 && seen.ten[0] < 30);
    for (const row of end.rows.slice(1)) assert.ok(Math.abs(Number(row[4])) < 4.5, row.join(' | '));
    assert.equal(Number(end.rows[1][3]).toFixed(1), '10.0');
    assert.ok(end.marks.every((n) => n >= 4), String(end.marks));
    assert.equal(end.overflow, 0);
    assert.deepEqual([end.clipped, end.outside, end.small11, end.noTip], [[], [], 0, 0]);
    assert.equal(end.changes, 0, 'nothing is drawn while nothing changes');
    assert.deepEqual(end.problems, []);
  });
}
