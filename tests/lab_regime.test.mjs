import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const { instance } = await WebAssembly.instantiate(fs.readFileSync(path.join(PUB, 'lab_regime.wasm')));
const w = instance.exports;
w.init();

const near = (a, b, rel, label) => {
  const err = b === 0 ? Math.abs(a) : Math.abs(a - b) / Math.abs(b);
  assert.ok(err < rel, `${label}: got ${a}, expected ${b} (rel=${err})`);
};

test('#lab/regime: Wasm closed-form 3D BCC group velocities match exact IEEE-754 formulas', () => {
  const sq3 = Math.sqrt(3);
  for (const k of [1e-4, 1e-3, 1e-2, 0.05, 0.1, 0.25, 0.45]) {
    const q = k / sq3;
    const c = Math.cos(q);
    const s = Math.sin(q);
    const expectedWeyl = (sq3 * (c - s)) / Math.sqrt(3 - 2 * c * s);
    const expectedEven = (sq3 * c * c) / Math.sqrt(1 + c * c + c ** 4);
    const qh = (0.5 * k) / sq3;
    const ch = Math.cos(qh);
    const sh = Math.sin(qh);
    const expectedPair = (sq3 * (ch - sh)) / Math.sqrt(3 - 2 * ch * sh);
    near(w.eval_weyl_sub_vg(k), expectedWeyl, 1e-13, `weyl vg at k=${k}`);
    near(w.eval_photon_pair_sub_vg(k), expectedPair, 1e-13, `photon pair vg at k=${k}`);
    near(w.eval_even_vg(k), expectedEven, 1e-13, `even vg at k=${k}`);
    // Verify finite-energy Lean bounds: Weyl 1-vg >= (2/(3*sqrt(3)))*k, Photon pair 1-vg >= (1/(3*sqrt(3)))*k, Even 1-vg <= (3/8)*k^2
    assert.ok(1 - w.eval_weyl_sub_vg(k) >= (2 / (3 * sq3)) * k - 1e-14, `Weyl linear lower bound at k=${k}`);
    assert.ok(1 - w.eval_photon_pair_sub_vg(k) >= (1 / (3 * sq3)) * k - 1e-14, `Photon pair linear lower bound at k=${k}`);
    assert.ok(1 - w.eval_even_vg(k) <= 0.375 * k * k + 1e-14, `Even quadratic upper bound at k=${k}`);
  }
  // Low-energy slopes match Lean Tendsto limits 2/(3*sqrt(3)), 1/(3*sqrt(3)), and 1/6
  const kTiny = 1e-4;
  near((1 - w.eval_weyl_sub_vg(kTiny)) / kTiny, 2 / (3 * sq3), 1e-3, 'Weyl linear slope -> 2/(3*sqrt(3))');
  near((1 - w.eval_photon_pair_sub_vg(kTiny)) / kTiny, 1 / (3 * sq3), 1e-3, 'Photon pair linear slope -> 1/(3*sqrt(3))');
  near((1 - w.eval_even_vg(kTiny)) / (kTiny * kTiny), 1 / 6, 1e-4, 'Even quadratic slope -> 1/6');
});

test('#lab/regime: Planck-2018 kappa integrals and GRB 221009A lag ratios stay inside Lean Darboux bounds', () => {
  w.eval_liv(13.0, 0.151, 1.0);
  const k1 = w.liv_stat(0);
  const k2 = w.liv_stat(1);
  // Lean 15-slice Darboux bounds: 0.1552 <= kappa1 <= 0.1575, 0.1662 <= kappa2 <= 0.1703
  assert.ok(k1 >= 0.1552 && k1 <= 0.1575, `kappa1(0.151)=${k1} outside Lean Darboux interval`);
  assert.ok(k2 >= 0.1662 && k2 <= 0.1703, `kappa2(0.151)=${k2} outside Lean Darboux interval`);
  assert.ok(k1 < k2, 'kappa1 < kappa2');

  const ratioPairOverLh1 = w.liv_stat(7);
  const ratioLh2OverEven = w.liv_stat(8);
  const ratioFermiOverLh2 = w.liv_stat(9);
  const ratioPairOverEven = w.liv_stat(10);
  // Bisio-D'Ariano-Perinotti 2016 Eq. 43 composite-photon pair: E_QG,1 = 3*sqrt(3)*E_Pl => 1.576x LHAASO
  assert.ok(ratioPairOverLh1 > 1.57 && ratioPairOverLh1 < 1.585, `PhotonPair/LHAASO1=${ratioPairOverLh1}`);
  assert.ok(ratioLh2OverEven > 2.8e15, `LHAASO2/Even=${ratioLh2OverEven}`);
  assert.ok(ratioFermiOverLh2 > 25 && ratioFermiOverLh2 < 29, `Fermi2/LHAASO2=${ratioFermiOverLh2}`);
  assert.ok(ratioPairOverEven > 5e14 && ratioPairOverEven < 1.2e15, `PhotonPair/Even at 13 TeV=${ratioPairOverEven}`);
});

test('#lab/regime: finite phase torus recurs while infinite bilateral shift stays fixed at D = 2', () => {
  // Rational preset (1/2, 1/3) on m=2: exact period 6, so n=6 returns to D = 0
  const retCount = w.eval_torus(2, 1, 0.1, 60, 6);
  assert.ok(retCount >= 10, `expected >= 10 returns on period-6 rational torus, got ${retCount}`);
  assert.equal(w.torus_stat(0), 6, 'first return of (1/2, 1/3) torus must be n=6');
  assert.ok(w.torus_stat(5) < 1e-12, `at n=6 torus D(6)=${w.torus_stat(5)} should vanish`);
  assert.equal(w.torus_stat(6), 2.0, 'infinite shift D(6) must be identically 2.0');

  // Irrational preset on m=3 still recurs in [1, 400] for eps=0.35 while shift stays flat at 2.0
  const irrCount = w.eval_torus(3, 0, 0.35, 400, 1);
  assert.ok(irrCount >= 1, 'irrational 3-torus must return inside eps=0.35 within 400 steps');
  const shiftBuf = new Float64Array(w.memory.buffer, w.shift_dist_ptr(), 401);
  assert.equal(shiftBuf[0], 0);
  for (let n = 1; n <= 400; n++) assert.equal(shiftBuf[n], 2.0, `shift D(${n}) != 2`);
});

test('#lab/regime loads nothing before tab open, obeys strict CSP, and states honest scope', () => {
  for (const name of ['index.html', 'app.js']) {
    assert.ok(!/lab_regime|lab\/regime/.test(text(name)), `${name} must not cold-load lab_regime`);
  }
  const page = text('lab_regime.js');
  assert.ok(!/\.style\b|innerHTML|eval\(|^import /m.test(page), 'lab_regime.js must obey strict CSP and lazy ?v= rules');
  assert.ok(!text('lab_regime.css').includes('@keyframes'), 'lab_regime.css must avoid continuous animations');
  for (const phrase of [
    'no Lean proof covers the browser implementation',
    'fits raw burst light curves',
    'vanishes on coordinate planes',
    'our own comparison formula',
    '73% of sky directions pass',
    '10.1016/j.aop.2016.02.009',
    'arXiv:1305.3463',
    'FiniteRecurrenceVersusShift.lean',
    '10.1103/PhysRevLett.133.071501',
    '10.1103/PhysRevA.90.062106',
    '10.1103/PhysRev.107.337',
    '10.1088/1475-7516/2008/01/031',
  ]) {
    assert.ok(page.includes(phrase), `missing required disclosure/citation: ${phrase}`);
  }
  assert.doesNotMatch(page, /refuted|disproved|breakthrough|\bnovel\b|PP-\d/i);
});

for (const [name, width, height, mobile] of [['desktop', 1280, 800, false], ['phone', 375, 812, true]]) {
  test(`#lab/regime in Chrome, ${name}: render, toggle presets/sliders, zero errors and zero overflow`, { timeout: 90_000 }, async (t) => {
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
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/regime` });

    const ok = await cdp.evalJs(`(async () => {
      for (let i = 0; i < 300; i++) {
        const s = document.getElementById('rg-liv-status');
        if (s && s.textContent.includes('13.0 TeV')) return true;
        await new Promise((r) => setTimeout(r, 25));
      }
      return false;
    })()`);
    assert.equal(ok, true, '#lab/regime did not mount and populate within timeout');

    // Interactive checks: click Rational preset and 100 TeV GRB preset
    const afterInteract = await cdp.evalJs(`(() => {
      document.getElementById('rg-preset-1').click();
      document.getElementById('rg-grb-100').click();
      const overflow = document.documentElement.scrollWidth > window.innerWidth + 2;
      return {
        torusFirst: document.getElementById('rg-torus-first').textContent,
        livStatus: document.getElementById('rg-liv-status').textContent,
        svgPaths: document.querySelectorAll('#rg-root svg path').length,
        overflow,
        problems: window.problems,
      };
    })()`);
    assert.deepEqual(afterInteract.problems, [], `console/CSP problems: ${JSON.stringify(afterInteract.problems)}`);
    assert.equal(afterInteract.overflow, false, `horizontal overflow on ${name}`);
    assert.ok(afterInteract.svgPaths >= 15, `expected SVG curves drawn, got ${afterInteract.svgPaths}`);
    assert.ok(afterInteract.livStatus.includes('100.0 TeV'), `preset click did not update LIV readout: ${afterInteract.livStatus}`);

    // Every label of the charts is readable and stands inside its chart, at the presets and at both ends of the sliders.
    const cut = await cdp.evalJs(`(() => {
      const found = [];
      const look = (when) => {
        for (const chart of document.querySelectorAll('#rg-root svg[id]')) {
          const box = chart.getBoundingClientRect(), scale = chart.getScreenCTM().a;
          for (const label of chart.querySelectorAll('text')) {
            const b = label.getBoundingClientRect(), px = parseFloat(getComputedStyle(label).fontSize) * scale;
            if (b.left < box.left - 0.5 || b.right > box.right + 0.5 || b.top < box.top - 0.5 || b.bottom > box.bottom + 0.5) found.push(when + ': cut off: ' + label.textContent);
            if (px < 10) found.push(when + ': ' + px.toFixed(1) + ' px high: ' + label.textContent);
          }
        }
      };
      for (const id of ['rg-grb-7', 'rg-grb-13', 'rg-grb-100']) { document.getElementById(id).click(); look(id); }
      for (const end of ['min', 'max']) {
        for (const input of document.querySelectorAll('#rg-root input[type=range]')) { input.value = input[end]; input.dispatchEvent(new Event('input', { bubbles: true })); }
        look('sliders at ' + end);
      }
      return [...new Set(found)];
    })()`);
    assert.deepEqual(cut, []);
  });
}
