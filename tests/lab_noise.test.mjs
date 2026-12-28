import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const { instance } = await WebAssembly.instantiate(fs.readFileSync(path.join(PUB, 'lab_noise.wasm')));
const w = instance.exports;
w.init();
const reference = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'lab_noise_reference.json'), 'utf8'));
const near = (a, b, relative, what) => assert.ok(Math.abs(a / b - 1) < relative, `${what}: ${a}, expected ${b}`);
const CONSTANT = 49; // beyond the kept histories: the best constant
const CLOSEST = 48;

test('#lab/noise: the constant Λ gives the numbers of the analysis script', () => {
  const { ln_z: lnZ, omega_m: mean, best, chi2 } = reference.constant;
  near(w.constant_of(0), lnZ, 1e-9, 'ln Z');
  near(w.constant_of(1), mean, 1e-7, 'mean of Ω_m');
  near(w.constant_of(2), best, 1e-12, 'best Ω_m');
  near(w.fit_of(CONSTANT, 0), chi2[0], 1e-8, 'χ² of the BAO');
  near(w.fit_of(CONSTANT, 1), chi2[1], 1e-9, 'χ² of the supernovae');
  assert.equal(reference.supernovae, 1590);
  // DESI alone published 0.2975 ± 0.0086 and Pantheon+ alone 0.334 ± 0.018; together they lie between.
  assert.ok(best > 0.2975 && best < 0.334);
});

test('#lab/noise: histories from fixed random numbers equal those of the analysis script', () => {
  assert.equal(reference.histories.length, 56);
  for (const { alpha, x0, k, completed, chi2, ln_l: lnL, e_today: today, distance } of reference.histories) {
    const input = new Float32Array(w.memory.buffer, w.input_ptr(), 922);
    for (let i = 0; i < 922; i++) input[i] = 1.4 * Math.sin(12.9898 * (k + 1) * (i + 1));
    const slot = w.evaluate(alpha, x0);
    const name = `α = ${alpha}, x₀ = ${x0}, pattern ${k}`;
    assert.equal(w.crash_of(slot) < 0, completed, name);
    if (!completed) continue;
    // The core keeps random numbers in single precision, hence 1e-6.
    near(w.fit_of(slot, 0), chi2[0], 1e-6, `${name}, BAO`);
    near(w.fit_of(slot, 1), chi2[1], 1e-6, `${name}, supernovae`);
    near(w.fit_of(slot, 3), lnL, 1e-6, `${name}, ln L`);
    near(w.fit_of(slot, 4), today, 1e-6, `${name}, H today`);
    near(w.fit_of(slot, 5), distance, 1e-6, `${name}, distance`);
  }
});

test('#lab/noise: the supernovae do not depend on a random number that enters no distance', () => {
  // The first version read ln(D/z) at z = 0 off H today, which the last random number alone can change.
  const seen = [-2, 0, 2].map((last) => {
    const input = new Float32Array(w.memory.buffer, w.input_ptr(), 922);
    for (let i = 0; i < 922; i++) input[i] = 1.4 * Math.sin(12.9898 * (i + 1));
    input[921] = last;
    const slot = w.evaluate(0.004, 0);
    assert.ok(w.crash_of(slot) < 0);
    return [w.fit_of(slot, 4), w.fit_of(slot, 0), w.fit_of(slot, 1), w.fit_of(slot, 3)];
  });
  assert.ok(new Set(seen.map(([today]) => today)).size === 3, 'H today differs');
  for (const row of seen) assert.deepEqual(row.slice(1), seen[0].slice(1), 'χ² and ln L do not');
});

test('#lab/noise: normal numbers have the moments of a normal distribution', () => {
  w.reset(5);
  const n = 2_000_000;
  for (const [power, value, variance] of [[1, 0, 1], [2, 1, 2], [3, 0, 15], [4, 3, 96], [6, 15, 10170]]) {
    const moment = w.normal_moment(n, power);
    assert.ok(Math.abs(moment - value) < 4.5 * Math.sqrt(variance / n), `moment ${power}: ${moment}`);
  }
});

test('#lab/noise: the share of completed histories is the published one', () => {
  // Das, Nasiri, Yazdi: 99.9% at α = 0.005 and 32.3% at 0.010. The test measured 99.8% and 30.4% with steps half as long as here.
  for (const [alpha, low, high] of [[0.005, 0.99, 1], [0.01, 0.295, 0.34]]) {
    w.reset(11);
    w.draw(alpha, 0, 8000);
    const share = w.tally(1) / w.tally(0);
    assert.ok(share > low && share < high, `α = ${alpha}: ${share}`);
    const counted = new Uint32Array(w.memory.buffer, w.histogram_ptr(), 56).reduce((a, b) => a + b, 0);
    assert.equal(counted, w.tally(1), 'every completed history is in the histogram');
    assert.equal(w.tally(2), 0, 'none beats the best constant');
    assert.ok(w.crash_of(CLOSEST) < 0 && w.fit_of(CLOSEST, 2) > 0);
  }
  w.reset(11);
  w.draw(0.001, 1 / w.constant_of(2) - 1 - 1 / 3400, 2000);
  assert.ok(w.tally(2) > 20, 'a constant with weak noise often fits better: that version stays open');
});

test('#lab/noise: the evidence ratio agrees with the result of the test', () => {
  const page = text('lab_noise.js');
  const curve = JSON.parse(`[${page.match(/TEST_CURVE = Object\.freeze\(\[([\s\S]*?),\n\]\)/)[1]}]`);
  assert.equal(curve.length, 14);
  const [alpha, expected] = curve.find(([a]) => a === 0.009);
  w.evidence_start(alpha, 3);
  let phase = 1;
  while (phase === 1 || phase === 2) phase = w.evidence_work(1000);
  assert.equal(phase, 3);
  assert.ok(Math.abs(w.evidence_of(4) - expected) < 2.5, `ln B = ${w.evidence_of(4)}, the test has ${expected}, runs scatter by about 0.5`);

  // The mean over the prior, without the negligible part below 0.002 and with the value at 0.016 for larger α, gives the headline within the scatter.
  let sum = 0;
  for (let i = 0; i < 2400; i++) {
    const a = 0.001 + (0.024 * (i + 0.5)) / 2400;
    if (a < curve[0][0]) continue;
    const right = curve.findIndex(([b]) => b >= a);
    const [[a0, b0], [a1, b1]] = right < 0 ? [curve.at(-1), [1, curve.at(-1)[1]]] : [curve[right - 1], curve[right]];
    sum += Math.exp(b0 + ((b1 - b0) * (a - a0)) / (a1 - a0)) / 2400;
  }
  assert.ok(Math.abs(Math.log(sum) + 10.6) < 0.05, `averaged ln B = ${Math.log(sum)}`);
});

test('#lab/noise loads nothing before the tab is opened, keeps to the rules of the site and says what it is', () => {
  for (const name of ['index.html', 'app.js']) assert.ok(!/lab_noise|lab\/noise/.test(text(name)), `${name} must not mention this page`);
  const page = text('lab_noise.js');
  assert.ok(!/\.style\b|innerHTML|eval\(|^import /m.test(page));
  // The one Lean file it links to exists.
  const [, module] = page.match(/COUNT_MODULE = '([\w.]+)'/);
  assert.ok(JSON.parse(text('data/env-manifest.json')).moduleMetrics[module], module);
  assert.ok(!text('lab_noise.css').includes('@keyframes'));
  for (const said of [
    'no Lean proof covers it',
    'nobody outside the project has checked it',
    'counts against Model 1 of Ahmed et al. 2004, not against discrete spacetime',
    'The result does not count against causal sets or discrete spacetime as such.',
    'was fixed before any data were loaded',
    'CORRECTED 2026-12-28', 'EARLIER TESTS BY OTHERS', 'Not the first', '10.5281/zenodo.21870908',
    'R. D. Sorkin', '10.1103/tr6y-kpc6', '10.3847/1538-4357/ac8e04', '10.1103/PhysRevD.69.103523',
  ]) assert.ok(page.includes(said), said);
  assert.doesNotMatch(page, /refuted|ruled out|disproved|breakthrough|\bnovel\b|PP-\d/i);
  const notice = fs.readFileSync(path.join(PUB, '..', 'NOTICE.md'), 'utf8');
  assert.ok(notice.includes('public/lab_noise.wasm') && notice.includes('10.1103/tr6y-kpc6') && notice.includes('10.3847/1538-4357/ac8e04'));
});

for (const [name, width, height, mobile] of [['desktop', 1280, 800, false], ['phone', 375, 812, true]]) {
  test(`#lab/noise in Chrome, ${name}: draw, select, sliders, evidence run, and stand still afterwards`, { timeout: 90_000 }, async (t) => {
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
      addEventListener('securitypolicyviolation', (e) => problems.push('CSP ' + e.violatedDirective));` });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/noise` });
    await cdp.evalJs(`(async () => {
      window.until = async (ready, tries = 400) => { for (let i = 0; i < tries && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); return Boolean(ready()); };
      window.get = (id) => document.getElementById(id);
      window.frames2 = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
      window.told = () => get('cd-status').textContent;
    })()`);
    assert.ok(await cdp.evalJs(`until(() => get('cd-figure')?.clientHeight > 300 && document.querySelector('.cd-chosen')?.getAttribute('d') && get('cd-chi').rows[3].cells[1].textContent !== '')`));
    assert.equal(await cdp.evalJs('location.hash'), '#lab/noise');

    // Pointing at, or tapping, the picture selects the history that passes there.
    await cdp.evalJs(`get('cd-figure').scrollIntoView({ block: 'center' }); frames2().then(() => true)`);
    const box = await cdp.evalJs(`(() => { const b = get('cd-figure').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const picked = new Set();
    for (let i = 0; i < 8; i++) {
      const [x, y] = [box.x + box.w * 0.62, box.y + 30 + i * 18];
      if (mobile) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      picked.add(await cdp.evalJs('frames2().then(() => told())'));
    }
    assert.ok(picked.size > 2, [...picked].join(' | '));

    const seen = await cdp.evalJs(`(async () => {
      const out = {};
      const figure = get('cd-figure');
      const before = told();
      figure.focus({ preventScroll: true });
      figure.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
      await frames2();
      out.moved = told() !== before && /^History \\d+\\./.test(told());
      get('cd-one').click();
      await frames2();
      out.one = [told(), get('cd-tally').textContent];
      get('cd-many').click();
      out.busy = get('cd-many').disabled;
      out.many = await until(() => !get('cd-many').disabled, 600) && get('cd-tally').textContent;
      get('cd-closest').click();
      await frames2();
      out.closest = [told(), get('cd-chi').rows[3].cells[3].textContent];
      const set = async (id, value) => { get(id).value = value; get(id).dispatchEvent(new Event('input')); await frames2(); };
      await set('cd-alpha', 0.001);
      await set('cd-share', 1);
      out.constant = [get('cd-tally').textContent, get('cd-run').disabled];
      await set('cd-share', 0);
      await set('cd-alpha', 0.012);
      return out;
    })()`);
    assert.ok(seen.moved);
    assert.match(seen.one[0], /^History 49\./);
    assert.match(seen.one[1], /^49 drawn, /);
    assert.ok(seen.busy);
    assert.match(seen.many, /^10,049 drawn, 3,\d{3} complete \(3\d\.\d%\), 0 fit better than the best constant\.$/);
    assert.match(seen.closest[0], /^Closest of 3,\d{3} completed: history [\d,]+\. Reaches today/);
    assert.match(seen.closest[1], /^\+\d+\.\d$/);
    assert.match(seen.constant[0], /^48 drawn, 48 complete/);
    assert.equal(seen.constant[1], true, 'the evidence run is for H1 only');

    // The desktop run repeats the whole calculation, the phone run is stopped: both ends work.
    await cdp.evalJs(`get('cd-run').click(); until(() => /inverse temperature/.test(get('cd-progress').textContent), 600)`);
    if (mobile) await cdp.evalJs(`get('cd-run').click(); frames2().then(() => true)`);
    else {
      let done = false;
      for (let i = 0; i < 4 && !done; i++) done = await cdp.evalJs(`until(() => /ln B/.test(get('cd-progress').textContent), 600)`);
      assert.match(await cdp.evalJs(`get('cd-progress').textContent`), /^α = 0\.012: ln B = −(8|9|1[0-3])\.\d, \d\.\d% complete$/);
      assert.equal(await cdp.evalJs(`document.querySelectorAll('.cd-run-dot').length`), 1);
    }
    const end = await cdp.evalJs(`(async () => {
      await frames2();
      const out = { run: get('cd-run').textContent };
      const root = document.querySelector('.cd-root');
      const view = get('lab-view');
      out.overflow = view.scrollWidth - view.clientWidth;
      out.clipped = [...root.querySelectorAll('p,h3,li,button,a,th,td,dt,dd,span')].filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline').map((n) => n.textContent.slice(0, 40));
      out.outside = [...root.querySelectorAll('svg text')].filter((n) => { const a = n.getBoundingClientRect(), b = n.ownerSVGElement.getBoundingClientRect(); return a.left < b.left - 1 || a.right > b.right + 1 || a.bottom > b.bottom + 1; }).map((n) => n.textContent);
      out.small = [...root.querySelectorAll('p,li,td,th,dt,dd,text')].filter((n) => parseFloat(getComputedStyle(n).fontSize) < 11).length;
      out.noTip = [...root.querySelectorAll('button,input,tbody tr')].filter((n) => !n.closest('[data-tip],[data-lean-mod]')).length;
      out.tabTip = [get('lab-tab-noise').dataset.tipTitle, document.querySelector('.lab-tb-title').dataset.tip?.includes('Nobody outside the project')];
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
    assert.equal(end.run, 'RUN THE TEST AT α = 0.012');
    assert.equal(end.overflow, 0);
    assert.deepEqual([end.clipped, end.outside, end.small, end.noTip], [[], [], 0, 0]);
    assert.deepEqual(end.tabTip, ['Is dark energy counting noise?', true]);
    assert.equal(end.changes, 0, 'nothing is drawn while nothing changes');
    assert.equal(end.left, '', 'the rollover of this page does not stay on another tab');
    assert.deepEqual(end.problems, []);
  });
}
