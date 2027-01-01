import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { visitLab } from './helpers/lab_page.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const w = (await WebAssembly.instantiate(fs.readFileSync(path.join(PUB, 'lab_cliff.wasm')))).instance.exports;

test('#lab/cliff: lab_cliff.wasm conserved orbits, limit algebra, exact decoder, Kraft sum, and det J = 1 stamp', () => {
  for (const n of [2, 3, 4, 5, 6]) {
    const samples = w.cliff_run_nbody(n, 0.0, 1.0);
    assert.equal(samples, 160);
    assert.ok(w.cliff_nbody_summary(6) < 1e-3, `N=${n} unsoftened energy drift must stay < 1e-3`);
    w.cliff_run_nbody(n, 0.35, 1.0);
    assert.ok(w.cliff_nbody_summary(6) < 1e-9, `N=${n} softened energy drift must stay < 1e-9`);
    assert.ok(w.cliff_nbody_summary(2) > 0, `N=${n} max diameter positive`);
  }

  // Semiclassical limit square: commutes iff N <= 5, splits iff N >= 6
  w.cliff_eval_semiclassical(5, 100.0, 0.01);
  assert.equal(w.cliff_semi_summary(0), 1.0);
  assert.equal(w.cliff_semi_summary(4), 0.0);
  w.cliff_eval_semiclassical(6, 100.0, 0.01);
  assert.ok(w.cliff_semi_summary(0) < 1.0 && w.cliff_semi_summary(4) > 0.0);

  // Exact v2(log2(e)) coordinate decoder matching Nat.padicValNat 2 (Nat.log 2 e)
  for (const [e, expK, expW] of [[1, 0, 0], [4, 2, 1], [16, 4, 2], [64, 6, 1], [256, 8, 3], [1024, 10, 1]]) {
    const gotW = w.cliff_decode_exp(e);
    assert.equal(w.cliff_dec_out(1), expK, `k for e=${e}`);
    assert.equal(gotW, expW, `w for e=${e}`);
  }

  // Prefix-free Kraft sum & real conflict check
  assert.equal(w.cliff_eval_kraft(0b000000), 0.0);
  assert.equal(w.cliff_kraft_out(3), 0.0);
  assert.equal(w.cliff_eval_kraft(0b000111), 0.875);
  assert.equal(w.cliff_kraft_out(3), 0.0);
  assert.equal(w.cliff_eval_kraft(0b111111), 63 / 64);
  assert.equal(w.cliff_kraft_out(3), 0.0);

  // Entanglement curve zeroed for N != 6, populated for N = 6
  w.cliff_eval_semiclassical(5, 100.0, 0.01);
  assert.equal(w.cliff_semi_summary(5), 0.0);
  w.cliff_eval_semiclassical(6, 100.0, 0.01);
  assert.ok(w.cliff_semi_summary(5) > 0.0);

  // Symplectic patch stamp preserves area & checks disjointness
  assert.equal(w.cliff_eval_stamp(5, 0.28), 72);
  assert.ok(w.cliff_stamp_summary(2) < 1e-3, 'area preservation error < 1e-3');
  assert.equal(w.cliff_stamp_summary(4), 1.0, 'image patches disjoint at n=5, kappa=0.28');
});

test('#lab/cliff keeps to site rules, strict CSP, attribution, and honest wording', () => {
  for (const name of ['index.html', 'app.js']) assert.ok(!text(name).includes('lab_cliff'), `${name} must not mention this page`);
  const page = text('lab_cliff.js');
  assert.ok(!/\.style\b|innerHTML|\beval\(|setInterval/.test(page), 'no inline styles, no innerHTML, no polling');
  assert.ok(!/^import /m.test(page), 'no static top-level import');
  assert.ok(page.includes('kit.sources(['), 'kit.sources([ must stay on one line');
  assert.ok(!/@keyframes|gradient|font-family:(?!var\(--font\))/.test(text('lab_cliff.css')));
  assert.match(page, /OpenAI/);
  assert.match(page, /not derived/);
  assert.match(page, /No Lean proof covers the Wasm code/);
  assert.match(page, /Evidence grade E0/);
  assert.match(page, /VALUES INVENTED TO SHOW THE SHAPE/);
  assert.doesNotMatch(page, /HORIZON CUTOFF|Max C\^0 offset/);
  assert.doesNotMatch(page, /\bnovel\b|\bnew result\b|\bunique\b|breakthrough|revolutionary|gravity from information|first (formal|machine|ever|proof)|PP-\d|—/i);
});

test('#lab/cliff in Chrome: body cliff, cutoff toggle, semiclassical split, decoder, and Kraft toggles', async (t) => {
  await visitLab(t, '#lab/cliff', `get('cl-orb')?.querySelector('.cl-trail') && get('cl-heat')?.querySelector('rect') && get('cl-stamp')?.querySelector('.cl-patch-img')`, `
    const seen = {};
    seen.initDiam = value('cliff-nbody-diam');
    seen.initGap = value('cliff-semi-gap');
    seen.initW = value('cl-dec-w');
    await press('cliff-n-4');
    seen.n4Diam = value('cliff-nbody-diam');
    await press('cliff-r-0.35');
    seen.softDrift = value('cliff-nbody-derr');
    await press('cliff-sn-5');
    seen.n5Gap = value('cliff-semi-gap');
    await press('cliff-decp-256');
    seen.dec256 = [value('cl-dec-k'), value('cl-dec-w')];
    await press('cliff-kp-3');
    seen.kraftText = value('cl-kraft-read');
    return seen;`, (seen) => {
    assert.ok(Number(seen.initDiam) > 1);
    assert.match(seen.initGap, /> 0 \(N >= 6, splits\)/);
    assert.equal(seen.initW, '2');
    assert.ok(Number(seen.n4Diam) > 1);
    assert.match(seen.softDrift, /e-/);
    assert.match(seen.n5Gap, /^0 \(N <= 5\)$/);
    assert.deepEqual(seen.dec256, ['8', '3']);
    assert.match(seen.kraftText, /0\.937500/);
  });
});

test('#lab/exhibits/gravity-halting in Chrome: renders OpenAI attribution, cutoff regime, decoder, and browser verify button', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) { t.skip('no Chrome binary'); return; }
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  for (const size of [{ width: 1280, height: 800, mobile: false }, { width: 375, height: 812, mobile: true }]) {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    await cdp.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1 });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.problems = [];
      addEventListener('error', (e) => problems.push(String(e.message)));
      addEventListener('unhandledrejection', (e) => problems.push(String(e.reason)));
      const ce = console.error;
      console.error = (...a) => { problems.push(a.join(' ')); ce(...a); };` });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/exhibits/gravity-halting` });
    const ready = await cdp.evalJs(`(async () => {
      for (let i = 0; i < 400; i++) {
        if (document.querySelector('#lab-exhibits-panel .exh-detail') && document.querySelector('#lab-exhibits-panel .exh-kv')) return true;
        await new Promise((r) => setTimeout(r, 25));
      }
      return false;
    })()`);
    assert.equal(ready, true, `exhibit mounted at ${size.width}px`);
    const seen = await cdp.evalJs(`(() => {
      const panel = document.querySelector('#lab-exhibits-panel .exh-detail');
      const view = document.getElementById('lab-view');
      const txt = panel.textContent;
      return {
        hasOpenAI: txt.includes('OpenAI'),
        hasCutoff: txt.includes('r_min > 0'),
        hasNotDerived: txt.includes('not derived'),
        hasVerify: Boolean(panel.querySelector('.btn-verify')),
        hasLabLink: txt.includes('SIX-BODY CLIFF LAB'),
        overflow: view.scrollWidth - view.clientWidth,
        problems: window.problems,
      };
    })()`);
    assert.equal(seen.hasOpenAI, true);
    assert.equal(seen.hasCutoff, true);
    assert.equal(seen.hasNotDerived, true);
    assert.equal(seen.hasVerify, true);
    assert.equal(seen.hasLabLink, true);
    assert.equal(seen.overflow, 0, `overflow at ${size.width}px`);
    assert.deepEqual(seen.problems, [], `console problems at ${size.width}px`);
    await cdp.close();
  }
});
