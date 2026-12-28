import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';
import { absorption, EVENT, horizon, LISA, STEPS, wideningFor } from '../public/lab_bits.js';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const near = (a, b, tolerance, what) => assert.ok(Math.abs(a - b) <= tolerance, `${what}: ${a}, expected ${b}`);
const SUN = 4.925490947e-6;

test('#lab/bits: the closed formulas give the numbers of the analysis', () => {
  // Echo and delay in units of the mass, from the calculation of 2026-12-27.
  for (const [spin, echo, delay] of [[0, 0.83, 228], [0.3, 0.799, 233], [0.5, 0.73, 245], [0.7, 0.574, 273], [0.8, 0.41, 304], [0.9, 0.11, 375]]) {
    const h = horizon(spin);
    near(h.echo, echo, 6e-4, `echo at spin ${spin}`);
    near(h.delay, delay, 0.6, `delay at spin ${spin}`);
  }
  // Spacing at a million solar masses, in mHz.
  for (const [spin, mhz] of [[0, 0.891], [0.3, 0.87], [0.5, 0.827], [0.7, 0.743], [0.9, 0.541]]) {
    near((1000 * horizon(spin).spacing) / (2 * Math.PI) / (1e6 * SUN), mhz, 6e-4, `spacing at spin ${spin}`);
  }
  const event = horizon(EVENT.spin);
  near(event.echo, 0.605, 6e-4, 'echo of GW250114');
  near(event.delay * EVENT.mass * SUN * 1000, 89.6, 0.06, 'delay of GW250114 in ms');
  near(event.echo / EVENT.limit, 10.3, 0.06, 'over the limit');
  near(wideningFor(EVENT.limit, event.echo), 5.63, 0.005, 'widening for 5.9%');
  near(wideningFor(EVENT.looser, event.echo), 5.21, 0.005, 'widening for 7.3%');
  near(horizon(EVENT.spin, STEPS[0][1], wideningFor(EVENT.limit, event.echo)).echo, EVENT.limit, 1e-12, 'echo of the widened lines');
  for (const [i, echo, ms] of [[1, 0.728, 56.5], [2, 0.778, 44.8], [3, 0.895, 19.8], [4, 0.946, 9.9]]) {
    const h = horizon(EVENT.spin, STEPS[i][1]);
    near(h.echo, echo, 6e-4, STEPS[i][0]);
    near(h.delay * EVENT.mass * SUN * 1000, ms, 0.06, STEPS[i][0]);
  }
});

test('#lab/bits: lines and echoes are the same thing', () => {
  for (const spin of [0, 0.5, 0.6725, 0.9]) {
    const { echo, width, spacing } = horizon(spin);
    const y = (Math.PI * width) / (2 * spacing);
    let mean = 0;
    for (let i = 0; i < 400; i++) {
      const offset = i / 400;
      const closed = absorption(echo, offset);
      near(closed, Math.sinh(2 * y) / (Math.cosh(2 * y) - Math.cos(2 * Math.PI * offset)), 1e-11 * closed, 'form of the comb');
      near(closed, absorption(echo, offset, 400), 1e-10, 'sum of the echoes');
      // A horizon that reflects r with a delay, behind a barrier that reflects fully.
      const [re, im] = [1 - echo * Math.cos(2 * Math.PI * offset), echo * Math.sin(2 * Math.PI * offset)];
      near(closed, (1 - echo * echo) / (re * re + im * im), 1e-11 * closed, 'reflecting horizon');
      mean += closed / 400;
    }
    near(mean, 1, 1e-10, 'average absorption is the classical one');
  }
  assert.equal(absorption(0.6, 0.3, 0), 1);
  near(absorption(horizon(0.5, STEPS[0][1], 60).echo, 0.1), 1, 1e-8, 'very wide lines are general relativity');
});

test('#lab/bits: the LISA numbers are those of the script', () => {
  const { inspirals, needed_widening: needed } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'lab_bits_inspirals.json'), 'utf8'));
  near(needed, wideningFor(EVENT.limit, horizon(EVENT.spin).echo), 1e-6, 'widening');
  assert.equal(inspirals.length, 2 * LISA.length);
  for (const [spin, ...shown] of LISA) {
    const rows = inspirals.filter((row) => row.spin === spin);
    assert.deepEqual(shown, rows.map(({ snr }) => Number(snr.toPrecision(snr < 1 ? 2 : 3))), `spin ${spin}`);
    assert.ok(rows[0].snr >= 5 && rows[0].largest_rad >= 1, `spin ${spin} passes the rule with the published width`);
    assert.equal(rows[1].snr >= 5 && rows[1].largest_rad >= 1, spin <= 0.7, `spin ${spin} with wide lines`);
  }
});

test('#lab/bits loads nothing before the tab is opened, keeps to the rules of the site and says what it is', () => {
  for (const name of ['index.html', 'app.js']) assert.ok(!/lab_bits|lab\/bits/.test(text(name)), `${name} must not mention this page`);
  const page = text('lab_bits.js');
  assert.ok(!/\.style\b|innerHTML|eval\(|^import /m.test(page));
  const [, module] = page.match(/FIRST_LAW = '([\w.]+)'/);
  assert.ok(JSON.parse(text('data/env-manifest.json')).moduleMetrics[module], module);
  assert.ok(!text('lab_bits.css').includes('@keyframes'));
  assert.ok(text('lab.js').includes("badge: 'OLD IDEA, TESTED BY US, IN TROUBLE'"));
  for (const said of [
    'Bekenstein 1974, Mukhanov 1986; not ours',
    'nobody outside the project has checked it, no Lean proof covers it',
    'limit from a preprint without peer review',
    'the idea isn’t refuted: a freshly merged black hole may wash the echo out',
    'Then GW250114 says nothing about whole bits.',
    'The comparison with GW250114 was added afterwards.',
    'Constant reflection at spin 0.9, failed',
    '10.1007/BF02762768', '2610.12429', '2105.11140', '10.1088/1361-6382/ac4618', '2602.11039',
  ]) assert.ok(page.includes(said), said);
  assert.doesNotMatch(page.replace('isn’t refuted', '') + text('lab.js').match(/key: 'bits'[\s\S]*?\] \},/)[0], /refuted|ruled out|disproved|breakthrough|\bnovel\b|PP-\d/i);
});

for (const [name, width, height, mobile] of [['desktop', 1280, 800, false], ['phone', 375, 812, true]]) {
  test(`#lab/bits in Chrome, ${name}: sliders, steps, presets, and stand still afterwards`, { timeout: 90_000 }, async (t) => {
    const chromeBin = findChromeBinary();
    if (!chromeBin) return t.skip('No local Chromium/Chrome binary available');
    const { srv, port } = await startStaticServer();
    t.after(() => closeServer(srv));
    const chrome = await launchChrome(chromeBin);
    t.after(() => chrome.shutdown());
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.problems = [];
      addEventListener('error', (e) => problems.push(String(e.message)));
      addEventListener('unhandledrejection', (e) => problems.push(String(e.reason)));
      addEventListener('securitypolicyviolation', (e) => problems.push('CSP ' + e.violatedDirective));` });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/bits` });
    await cdp.evalJs(`(async () => {
      window.until = async (ready, tries = 400) => { for (let i = 0; i < tries && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); return Boolean(ready()); };
      window.get = (id) => document.getElementById(id);
      // Texts of the two charts with bars that a bar, a point or another text runs through.
      window.crossed = () => ['wb-train', 'wb-estimate'].flatMap((id) => {
        const texts = [...get(id).querySelectorAll('text')];
        const marks = [...get(id).querySelectorAll('.wb-stem path, .wb-stem circle, .wb-bar, circle.wb-dot'), ...texts];
        return texts.flatMap((n) => {
          const p = n.getBoundingClientRect();
          return marks.filter((m) => m !== n).map((m) => [m, m.getBoundingClientRect()])
            .filter(([, q]) => p.left < q.right - 1 && q.left < p.right - 1 && p.top + 3 < q.bottom && q.top < p.bottom - 3)
            .map(([m]) => id + ': ' + n.textContent + ' / ' + (m.textContent || m.tagName));
        });
      });
      window.frames2 = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    })()`);
    assert.ok(await cdp.evalJs(`until(() => document.querySelector('#wb-comb .wb-now')?.getAttribute('d') && document.querySelector('#wb-estimate .wb-dot'))`));
    // The drawings take their size from the stylesheet. A curve from before it arrives differs from every later one.
    assert.ok(await cdp.evalJs(`until(() => get('lab-bits-css-link').sheet).then(async (ready) => { await frames2(); return ready; })`));
    const seen = await cdp.evalJs(`(async () => {
      const out = {};
      const numbers = () => [...get('wb-numbers').rows].map((row) => row.cells[1].textContent);
      const told = () => get('wb-status').textContent;
      const set = async (id, value) => { get(id).value = value; get(id).dispatchEvent(new Event('input')); await frames2(); };
      const press = async (id) => { get(id).click(); await frames2(); };
      out.start = [numbers(), told(), document.querySelectorAll('#wb-train .wb-limit').length];
      const curve = () => document.querySelector('#wb-comb .wb-now').getAttribute('d');
      const full = curve();
      await set('wb-echoes', 0);
      out.flat = new Set([...curve().matchAll(/ ([\\d.]+)(?=L|$)/g)].map((m) => m[1])).size;
      await set('wb-echoes', 24);
      out.same = curve() === full;
      await set('wb-width', 5.7);
      out.wide = [told(), document.querySelectorAll('#wb-against .wb-published').length];
      await set('wb-width', 1);
      await press('wb-step-4');
      out.early = [told(), get('wb-step-4').getAttribute('aria-pressed'), document.querySelectorAll('#wb-train .wb-limit').length];
      await press('wb-lisa');
      out.lisa = [numbers(), told(), get('wb-spin').value];
      out.crossed = [];
      for (const spin of [0, 0.6725, 0.9]) for (const width of [1, 2, 4, 5.7, 8]) {
        await press('wb-event');
        await set('wb-spin', spin);
        await set('wb-width', width);
        out.crossed.push(...crossed().map((what) => 'spin ' + spin + ', width ' + width + ', ' + what));
      }
      await press('wb-event');
      out.back = numbers();
      return out;
    })()`);
    assert.deepEqual(seen.start, [['11.2 Hz', '0.16', '60%, energy 37%', '89.6 ms', '× 5.63'], 'GW250114: r is 10 times the limit of 5.9%.', 2]);
    assert.equal(seen.flat, 1, 'without echoes the absorption is flat');
    assert.ok(seen.same);
    assert.deepEqual(seen.wide, ['GW250114: r is below the limit of 5.9%: no conflict.', 1]);
    assert.deepEqual(seen.early, ['GW250114: the delay lies outside the searched 12 to 300 ms, so the limit does not apply.', 'true', 0]);
    assert.equal(seen.lisa[0][0], '743 µHz');
    assert.match(seen.lisa[1], /^No measured limit for this black hole\./);
    assert.equal(seen.lisa[2], '0.7');
    assert.deepEqual(seen.back, seen.start[0]);
    assert.deepEqual(seen.crossed, []);

    const end = await cdp.evalJs(`(async () => {
      const out = {};
      const root = document.querySelector('.wb-root');
      const view = get('lab-view');
      out.overflow = view.scrollWidth - view.clientWidth;
      out.clipped = [...root.querySelectorAll('p,h3,li,button,a,th,td,dt,dd,span')].filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline').map((n) => n.textContent.slice(0, 40));
      out.outside = [...root.querySelectorAll('svg text')].filter((n) => { const a = n.getBoundingClientRect(), b = n.ownerSVGElement.getBoundingClientRect(); return a.left < b.left - 1 || a.right > b.right + 1 || a.bottom > b.bottom + 1; }).map((n) => n.textContent);
      out.overlap = [...root.querySelectorAll('svg')].flatMap((s) => { const list = [...s.querySelectorAll('text')].map((n) => [n.textContent, n.getBoundingClientRect()]); return list.flatMap(([a, p], i) => list.slice(i + 1).filter(([, q]) => p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 3 && q.top < p.bottom - 3).map(([b]) => a + ' / ' + b)); });
      out.small = [...root.querySelectorAll('p,li,td,th,dt,dd,text')].filter((n) => parseFloat(getComputedStyle(n).fontSize) < 11).length;
      out.noTip = [...root.querySelectorAll('button,input,tbody tr,svg path:not(.wb-grid),svg circle')].filter((n) => !n.closest('[data-tip],[data-lean-mod]')).length;
      out.tabTip = [get('lab-tab-bits').dataset.tipTitle, document.querySelector('.lab-tb-title').dataset.tip?.includes('nobody outside the project')];
      let changes = 0;
      const watch = new MutationObserver((list) => (changes += list.length));
      watch.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
      await new Promise((r) => setTimeout(r, 400));
      out.changes = changes;
      out.problems = [...problems]; // of this page, not of the next one
      get('lab-tab-cone').click();
      for (let i = 0; i < 100 && !get('lab-tab-cone').classList.contains('active'); i += 1) await new Promise((r) => setTimeout(r, 20));
      out.left = document.querySelector('.lab-tb-title').dataset.tip ?? '';
      return out;
    })()`);
    assert.equal(end.overflow, 0);
    assert.deepEqual([end.clipped, end.outside, end.overlap, end.small, end.noTip], [[], [], [], 0, 0]);
    assert.deepEqual(end.tabTip, ['Does a black hole store whole bits?', true]);
    assert.equal(end.changes, 0, 'nothing is drawn while nothing changes');
    assert.equal(end.left, '', 'the rollover of this page does not stay on another tab');
    assert.deepEqual(end.problems, []);
  });
}
