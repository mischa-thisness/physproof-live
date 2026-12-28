import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const w = (await WebAssembly.instantiate(fs.readFileSync(path.join(PUB, 'lab_posets.wasm')))).instance.exports;
const out = (count, from = 0) => [...new Uint32Array(w.memory.buffer, w.out_ptr() + 4 * from, count)];
const decimal = (kind, n) => Buffer.from(w.memory.buffer, w.text_ptr(), w.decimal(kind, n)).toString().replaceAll(',', '');
const order = (n) => Array.from({ length: n }, (_, x) => w.up(x));

// OEIS A001035 (n = 0..18) and A213434 (n = 1..16, with T_0 = 1), typed in independently of the crate.
const P = '1 1 3 19 219 4231 130023 6129859 431723379 44511042511 6611065248783 1396281677105899 414864951055853499 171850728381587059351 98484324257128207032183 77567171020440688353049939 83480529785490157813844256579 122152541250295322862941281269151 241939392597201176602897820148085023'.split(' ');
const T = '1 1 2 7 41 388 5789 133501 4682270 246348115 19213627145 2198376297964 365587270414697 87628189849380625 30044424979717359410 14633141237888767056799 10059886640779846047089825'.split(' ');

/** All strict partial orders on n elements, by testing every relation without a diagonal. */
function bruteOrders(n) {
  const pairs = [];
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) if (x !== y) pairs.push([x, y]);
  const found = [];
  for (let code = 0; code < 2 ** pairs.length; code++) {
    const less = Array.from({ length: n }, () => Array(n).fill(false));
    pairs.forEach(([x, y], i) => { less[x][y] = Boolean((code >> i) & 1); });
    if (pairs.every(([x, y]) => !less[x][y] || (!less[y][x] && less[y].every((yes, z) => !yes || less[x][z])))) found.push(less);
  }
  return found;
}
function bruteHeight(less) {
  const longest = (x) => 1 + Math.max(0, ...less.map((row, y) => (row[x] ? longest(y) : 0)));
  return Math.max(0, ...less.map((_, x) => longest(x)));
}
/** Transitive closure by repeating until nothing changes. */
function naiveClosure(less) {
  const result = less.map((row) => [...row]);
  for (let changed = true; changed;) {
    changed = false;
    result.forEach((row, x) => row.forEach((yes, y) => {
      if (!yes) return;
      result[y].forEach((next, z) => {
        if (next && !result[x][z]) changed = result[x][z] = true;
      });
    }));
  }
  return result;
}
const masks = (less) => less.map((row) => row.reduce((mask, yes, y) => mask | (yes ? 1 << y : 0), 0));

test('#lab/posets: P_1 to P_9 and T_1 to T_10 are counted exactly', () => {
  for (let n = 0; n <= 8; n++) {
    w.poset_begin(n);
    while (w.poset_step());
    assert.equal(decimal(0, n), P[n]);
    assert.equal(decimal(0, n + 1), P[n + 1]);
    assert.equal(w.source(0, n), 1);
    let sum = 0;
    for (let h = 0; h <= n; h++) sum += w.by_height(n, h);
    assert.equal(String(sum), P[n], 'heights add up');
  }
  const heights = [...Array(8).keys()].map((h) => w.by_height(8, h + 1));
  assert.equal(heights.indexOf(Math.max(...heights)) + 1, 4, 'the text says that height 4 is the most frequent at n = 8');
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
    w.graph_begin(n);
    while (w.graph_step());
    for (const m of [n, n + 1, n + 2]) {
      assert.equal(decimal(1, m), T[m]);
      assert.equal(w.agrees(1, m), 1);
    }
  }
});

test('#lab/posets: brute force over all relations agrees for n up to 4, over all graphs for n up to 5', () => {
  for (let n = 1; n <= 4; n++) {
    const all = bruteOrders(n);
    assert.equal(String(all.length), P[n]);
    for (let h = 1; h <= n; h++) assert.equal(w.by_height(n, h), all.filter((less) => bruteHeight(less) === h).length);
    const ranked = new Set();
    for (let rank = 0; rank < all.length; rank++) {
      w.load_rank(n, rank);
      ranked.add(order(n).join());
    }
    assert.deepEqual([...ranked].sort(), all.map((less) => masks(less).join()).sort(), 'the enumeration behind the random draw');
  }
  for (let n = 1; n <= 5; n++) {
    const pairs = [];
    for (let x = 0; x < n; x++) for (let y = 0; y < x; y++) pairs.push([y, x]);
    let count = 0;
    for (let code = 0; code < 2 ** pairs.length; code++) {
      const joined = new Set(pairs.filter((_, i) => (code >> i) & 1).map(String));
      const triangle = pairs.some(([a, b]) => joined.has(`${a},${b}`) && [...Array(n).keys()].some((c) => c > b && joined.has(`${a},${c}`) && joined.has(`${b},${c}`)));
      if (!triangle) count++;
    }
    assert.equal(decimal(1, n), String(count));
  }
});

test('#lab/posets: literature values, bounds and logarithms of the chart', () => {
  for (let n = 1; n <= 18; n++) {
    assert.equal(decimal(0, n), P[n]);
    assert.equal(w.source(0, n), n <= 9 ? 1 : 2);
    assert.equal(w.source(1, n), n <= 10 ? 1 : n <= 16 ? 2 : 0);
    const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-13, `n = ${n}: ${a} and ${b}`);
    close(w.ratio(0, n), Math.log2(Number(P[n])) / n ** 2);
    close(w.ratio(3, n), (1 - 1 / n ** 2) / 4);
    assert.ok(w.ratio(3, n) <= w.ratio(0, n) && w.ratio(0, n) >= (n === 1 ? 0 : 0.25), 'above the lower bound');
    assert.equal(decimal(3, n), String(2n ** BigInt(Math.floor(n ** 2 / 4))));
    if (n > 16) {
      assert.equal(w.ratio(2, n), -1, 'no upper bound without T_n');
      continue;
    }
    let codes = BigInt(T[n]);
    for (let k = 2n; k <= n; k++) codes *= k;
    assert.equal(decimal(2, n), String(codes));
    assert.ok(BigInt(P[n]) <= codes && 2n ** BigInt(Math.floor(n ** 2 / 4)) <= BigInt(P[n]));
    close(w.ratio(2, n), Math.log2(Number(codes)) / n ** 2);
  }
  assert.equal(w.ratio(0, 18).toFixed(3), '0.363');
});

test('#lab/posets: closure, covers and refusals agree with a naive implementation', () => {
  let state = 5;
  const random = (bound) => {
    state = (state * 48271) % 2147483647;
    return state % bound;
  };
  let cycles = 0;
  for (let round = 0; round < 400; round++) {
    const n = 2 + random(7);
    w.reset(n);
    let less = Array.from({ length: n }, () => Array(n).fill(false));
    for (let k = 0; k < 14; k++) {
      const [x, y] = [random(n), random(n)];
      const expected = x === y ? 3 : less[x][y] ? 1 : less[y][x] ? 2 : 0;
      cycles += expected === 2;
      const before = masks(less).join();
      assert.equal(w.add(x, y), expected);
      if (expected === 0) {
        less[x][y] = true;
        less = naiveClosure(less);
      } else assert.equal(order(n).join(), before, 'a refused pair changes nothing');
      assert.deepEqual(order(n), masks(less));
      const cover = (a, b) => less[a][b] && !less.some((row, z) => less[a][z] && row[b]);
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) assert.equal(Boolean((w.covers(a) >> b) & 1), Boolean(cover(a, b)));
      assert.equal(w.triangles(), 0);
      assert.equal(w.height(), bruteHeight(less));
      if (expected === 2) {
        const chain = out(w.chain(y, x));
        assert.deepEqual([chain[0], chain.at(-1)], [y, x]);
        for (let i = 1; i < chain.length; i++) assert.ok(cover(chain[i - 1], chain[i]));
      }
      const [a, b] = [random(n), random(n)];
      const code = less[a][b] ? (cover(a, b) ? 0 : 2) : 1;
      if (k % 4 === 3) {
        assert.equal(w.remove(a, b), code);
        if (code === 0) less[a][b] = false;
        assert.deepEqual(masks(naiveClosure(less)), masks(less), 'without one cover it is still transitive');
        assert.deepEqual(order(n), masks(less));
      }
    }
  }
  assert.ok(cycles > 100);
});

test('#lab/posets: the code is injective and decodes, over all orders for n up to 5', () => {
  for (let n = 1; n <= 5; n++) {
    const codes = new Set();
    for (let rank = 0; rank < Number(P[n]); rank++) {
      w.load_rank(n, rank);
      const less = order(n);
      w.encode();
      const [place, graph] = [out(n), out(n, 8)];
      codes.add(`${place} ${graph}`);
      assert.deepEqual([...place].sort(), [...Array(n).keys()]);
      less.forEach((mask, x) => place.forEach((_, y) => assert.ok(!((mask >> y) & 1) || place[x] < place[y], 'a linear extension')));
      graph.forEach((mask, x) => assert.equal(graph.findIndex((other, y) => (mask >> y) & 1 && other & mask), -1, `no triangle at ${x}`));
      assert.equal(w.decode(), 1);
      assert.deepEqual(out(n, 24), less);
    }
    assert.equal(codes.size, Number(P[n]));
  }
  w.reset(4);
  assert.equal(w.extensions(), 24);
  w.add(0, 1);
  w.add(2, 3);
  assert.equal(w.extensions(), 6);
});

test('#lab/posets: all two-layer relations are different orders for n up to 5', () => {
  for (let n = 1; n <= 5; n++) {
    const [a, b] = [Math.floor(n / 2), Math.ceil(n / 2)];
    const all = new Set();
    for (let index = 0; index < 2 ** Math.floor(n ** 2 / 4); index++) {
      w.reset(n);
      w.layer_set(index);
      const less = Array.from({ length: n }, (_, x) => Array.from({ length: n }, (__, y) => x < a && y >= a && Boolean((index >> (x * b + y - a)) & 1)));
      assert.deepEqual(order(n), masks(less), 'the matrix of finToBipartiteMatrix');
      assert.deepEqual(masks(naiveClosure(less)), masks(less));
      assert.equal(w.layer_index(), index);
      all.add(order(n).join());
    }
    assert.equal(w.layer_bits(), Math.floor(n ** 2 / 4));
    assert.equal(all.size, 2 ** w.layer_bits());
  }
});

test('#lab/posets: random orders follow the exact distribution of heights', () => {
  w.seed(1, 2);
  for (const n of [3, 5, 7]) {
    const tally = Array(9).fill(0);
    for (let i = 0; i < 20; i++) {
      assert.equal(w.sample(n, 1000), 1000);
      out(9).forEach((value, h) => { tally[h] += value; });
    }
    for (let h = 1; h <= n; h++) {
      const p = w.by_height(n, h) / Number(P[n]);
      assert.ok(Math.abs(tally[h] - 20000 * p) <= 5 * Math.sqrt(20000 * p * (1 - p)) + 2, `n = ${n}, height ${h}: ${tally[h]}`);
    }
  }
  assert.equal(w.sample(8, 1), 0);
});

test('#lab/posets keeps to the rules of the site and says what is not proved', () => {
  for (const name of ['index.html', 'app.js']) assert.ok(!text(name).includes('lab_posets'), `${name} must not mention this page`);
  const page = text('lab_posets.js');
  const css = text('lab_posets.css');
  assert.ok(!/\.style\b|innerHTML|\beval\(/.test(page), 'no inline styles, no innerHTML');
  assert.ok(!/^import /m.test(page));
  assert.ok(!/@keyframes|gradient|font-family:(?!var\(--font\))/.test(css));
  assert.match(page, /NOT PROVED HERE: Kleitman and Rothschild 1975/);
  assert.match(page, /Lean checks only P₀ = 1, P₁ = 1, P₂ = 3 and P₃ = 19/);
  assert.match(page, /Convergence is the content of the theorem, not of the chart/);
  assert.match(page, /N₀\(ε\) is of tower type/);
  assert.match(page, /\[propext, Classical\.choice, Quot\.sound\]/);
  assert.doesNotMatch(page, /\bnovel\b|\bunique\b|breakthrough|first (formal|machine|ever)|PP-\d|quantum|—/i);
});

test('#lab/posets in Chrome: edit by pointer, touch and keyboard, then stand still', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  for (const { width, height, mobile } of [{ width: 1280, height: 800, mobile: false }, { width: 375, height: 812, mobile: true }]) {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    if (mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.problems = [];
      addEventListener('error', (event) => problems.push(String(event.message)));
      addEventListener('unhandledrejection', (event) => problems.push(String(event.reason)));
      addEventListener('securitypolicyviolation', (event) => problems.push(event.violatedDirective));
      const log = console.error;
      console.error = (...args) => { problems.push(args.join(' ')); log(...args); };` });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/posets` });
    await cdp.evalJs(`(async () => {
      window.until = async (ready) => { for (let i = 0; i < 600 && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); return Boolean(ready()); };
      window.get = (id) => document.getElementById(id);
      window.frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
      window.centre = (x) => { const b = get('po-node-' + x).querySelector('.po-disc').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
      window.press = async (id) => { get(id).click(); await frames(); };
      window.value = (id) => get(id).textContent;
      window.key = async (node, name) => { node.focus(); node.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); await frames(); };
    })()`);
    assert.ok(await cdp.evalJs(`until(() => /counted in/.test(get('po-counting')?.textContent) && get('po-node-6').hasAttribute('transform'))`), 'the page mounts and counts');
    assert.match(await cdp.evalJs(`value('po-counting')`), /All equal the OEIS values/);
    assert.equal(await cdp.evalJs(`value('po-count')`), 'P₇ = 6,129,859');
    assert.equal(await cdp.evalJs(`value('po-pairs')`), '12');

    await cdp.evalJs(`get('po-hasse').scrollIntoView({ block: 'center' }); press('po-preset-0').then(() => true)`);
    // Under load this browser sometimes gives the picture the capture and takes it back during the same drag. Here the page is told so
    // at the first move of every drag. A real loss can't be had each time: with the mouse, the browser often gives no capture at all.
    const loseCapture = () => cdp.evalJs(`(() => {
      window.lost = 0;
      const picture = get('po-hasse');
      addEventListener('pointerdown', () => {
        // On the window and after the page's own listener, so that the page can't take it back before.
        addEventListener('pointermove', ({ pointerId, pointerType }) => {
          if (picture.hasPointerCapture(pointerId)) picture.releasePointerCapture(pointerId);
          picture.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true, pointerId, pointerType, buttons: 1 }));
          lost += 1;
        }, { once: true });
      });
    })()`);
    const drag = async (x, y) => {
      const [a, b] = await cdp.evalJs(`[centre(${x}), centre(${y})]`);
      const points = [0, 0.3, 0.6, 1].map((s) => ({ x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s }));
      if (mobile) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[0]] });
        for (const point of points.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, ...points[0] });
        for (const point of points.slice(1)) await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', buttons: 1, ...point });
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...points[3] });
      }
      return cdp.evalJs(`frames().then(() => [value('po-pairs'), value('po-covers'), value('po-message')])`);
    };
    assert.deepEqual((await drag(0, 3)).slice(0, 2), ['1', '1']);
    assert.deepEqual(await drag(3, 5), ['3', '2', '3 < 5 added. 1 more pair by transitivity.']);
    assert.deepEqual(await drag(5, 0), ['3', '2', '5 < 0 refused, it closes a cycle: 0 < 3 < 5 holds, and antisymmetry would give 5 = 0.']);

    await cdp.evalJs(`press('po-preset-0').then(() => true)`);
    await loseCapture();
    const without = await drag(0, 3);
    assert.deepEqual(without, ['1', '1', '0 < 3 added.'], 'the drag goes on without the capture');
    assert.deepEqual((await drag(3, 5)).slice(0, 2), ['3', '2']);
    assert.equal(await cdp.evalJs('lost'), 2, 'the capture was lost in both drags');
    if (!mobile) {
      const [a, b] = await cdp.evalJs('[centre(1), centre(4)]');
      const mouse = (type, point, buttons) => cdp.send('Input.dispatchMouseEvent', { type, buttons, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1, ...point });
      const click = async (point) => {
        await mouse('mousePressed', point, 1);
        await mouse('mouseReleased', point, 0);
        return cdp.evalJs(`frames().then(() => [value('po-pairs'), value('po-message')])`);
      };
      await mouse('mousePressed', a, 1);
      await mouse('mouseMoved', { x: a.x + 30, y: a.y }, 1);
      // Released outside the window, where the page isn't told: the mouse comes back without a button. Then a click is only a click.
      await mouse('mouseMoved', b, 0);
      assert.deepEqual(await click(b), ['3', '4 < ? Select the larger element.'], 'such a drag has ended and adds nothing');
      assert.deepEqual(await click(b), ['3', 'Selection cancelled.']);
    }

    const seen = await cdp.evalJs(`(async () => {
      const seen = {};
      await key(get('po-node-1'), 'Enter');
      await key(get('po-node-5'), 'Enter');
      seen.keys = [value('po-pairs'), value('po-message')];
      const edge = [...document.querySelectorAll('.po-edge:not([hidden])')].find((node) => node.getAttribute('aria-label').startsWith('0 < 3'));
      await key(edge, 'Delete');
      seen.deleted = [value('po-pairs'), value('po-covers')];
      await key(get('po-matrix'), 'Enter');
      seen.matrix = value('po-message');
      seen.steps = [];
      for (const step of [1, 2, 3, 4]) { await press('po-step-' + step); seen.steps.push(value('po-step-text')); }
      await press('po-mode-layers');
      await press('po-next');
      const before = value('po-bits');
      [...document.querySelectorAll('.po-edge:not([hidden])')][0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await frames();
      seen.layers = [before !== value('po-bits'), document.querySelectorAll('.po-edge:not([hidden])').length, value('po-height')];
      await press('po-mode-any');
      seen.back = value('po-pairs');
      await press('po-random');
      seen.random = value('po-message');
      await press('po-draw-1000');
      seen.heights = value('po-heights');
      await key(get('po-chart'), 'End');
      seen.chart = value('po-reading');
      await press('po-more');
      seen.more = [value('po-n'), get('po-random').disabled, value('po-count')];
      seen.hash = location.hash;
      const view = get('lab-view');
      seen.overflow = view.scrollWidth - view.clientWidth;
      seen.clipped = [...document.querySelectorAll('.po-root :is(p,li,td,th,dt,dd,button,a,h3,h4,.po-bits)')].filter((node) => node.clientWidth && node.scrollWidth > node.clientWidth + 1).map((node) => node.textContent);
      seen.small = [...document.querySelectorAll('.po-root :is(p,li,td,dd)')].filter((node) => parseFloat(getComputedStyle(node).fontSize) < 11).length;
      seen.bare = [...document.querySelectorAll('.po-root :is(button,a,.po-fact,tbody tr,.po-key li[tabindex])')].filter((node) => !node.dataset.tip?.includes('\\x1e')).map((node) => node.textContent);
      let changes = 0;
      const watch = new MutationObserver((list) => (changes += list.length));
      watch.observe(document.querySelector('.po-root'), { subtree: true, childList: true, attributes: true, characterData: true });
      await new Promise((r) => setTimeout(r, 400));
      seen.changes = changes;
      seen.problems = problems;
      return seen;
    })()`);
    assert.deepEqual(seen.keys, ['4', '1 < 5 added.']);
    assert.deepEqual(seen.deleted, ['3', '3'], 'only one pair goes, 0 < 5 becomes a cover');
    assert.match(seen.matrix, /^0 < 1 added/);
    assert.match(seen.steps[0], /^π = \(0, 1, .* linear extensions/);
    assert.match(seen.steps[1], /0 of 35 triples are triangles/);
    assert.match(seen.steps[3], /The decoded relation equals P\./);
    assert.deepEqual(seen.layers.slice(0, 2), [true, 12]);
    assert.match(seen.layers[2], /^[12]$/);
    assert.equal(seen.back, '4', 'the edited order comes back');
    assert.match(seen.random, /^One of the 6,129,859 orders on 7 elements/);
    assert.match(seen.heights, /1,001 draws/);
    assert.match(seen.chart, /241,939,392,597,201,176,602,897,820,148,085,023/);
    assert.match(seen.chart, /0\.3628/);
    assert.deepEqual(seen.more, ['n = 8', true, 'P₈ = 431,723,379']);
    assert.equal(seen.hash, '#lab/posets');
    assert.equal(seen.overflow, 0);
    assert.deepEqual(seen.clipped, []);
    assert.equal(seen.small, 0);
    assert.deepEqual(seen.bare, [], 'every control and theorem has a rollover');
    assert.equal(seen.changes, 0, 'nothing is drawn while nothing changes');
    assert.deepEqual(seen.problems, []);
    await cdp.close();
  }
});
