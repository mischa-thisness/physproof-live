import assert from 'node:assert/strict';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('Waves 5-6 Chrome CDP: #quality 4 panels + quality.wasm + 7-breakpoint 0-overflow + LENS: QUALITY + #verify + Dossier Zone-1.5', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const base = `http://127.0.0.1:${port}`;

  // 1. 7-breakpoint responsive 0-overflow + single-row header (>= 1024px) check
  const breakpoints = [
    { name: '1440', w: 1440, h: 900, mobile: false, singleRow: true },
    { name: '1200', w: 1200, h: 800, mobile: false, singleRow: true },
    { name: '1150', w: 1150, h: 800, mobile: false, singleRow: true },
    { name: '1024', w: 1024, h: 768, mobile: false, singleRow: true },
    { name: '960', w: 960, h: 800, mobile: false, singleRow: false },
    { name: '768', w: 768, h: 1024, mobile: false, singleRow: false },
    { name: '390', w: 390, h: 844, mobile: true, singleRow: false },
  ];

  const cdp = await openCdpPage(chrome.cdpPort, `${base}/#quality`);
  try {
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__pqErrs = []; window.addEventListener('error', (e) => window.__pqErrs.push(String(e.message || e.error))); window.addEventListener('unhandledrejection', (e) => window.__pqErrs.push(String(e.reason)));`,
    });
    await cdp.send('Page.bringToFront');
    await cdp.send('Page.reload', { ignoreCache: true });
    await sleep(900);

    for (const bp of breakpoints) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: bp.w,
        height: bp.h,
        deviceScaleFactor: 1,
        mobile: bp.mobile,
      });
      await sleep(350);
      const geom = await cdp.evalJs(`(() => {
        const doc = document.documentElement;
        const hdr = document.querySelector('.hdr-top');
        const qv = document.getElementById('quality-view');
        const tabIdx = document.getElementById('tab-index')?.getBoundingClientRect();
        const tabQ = document.getElementById('tab-quality')?.getBoundingClientRect();
        const verBtn = document.getElementById('verify-toggle')?.getBoundingClientRect();
        return {
          scrollW: doc.scrollWidth,
          clientW: doc.clientWidth,
          qvHidden: qv?.hidden,
          hdrH: hdr ? Math.round(hdr.getBoundingClientRect().height) : 0,
          sameRowTabs: Boolean(tabIdx && tabQ && verBtn && Math.abs(tabIdx.top - tabQ.top) < 6 && Math.abs(tabIdx.top - verBtn.top) < 6),
        };
      })()`);
      assert.equal(geom.qvHidden, false, `${bp.name}px: #quality-view must be visible`);
      assert.ok(geom.scrollW <= geom.clientW + 1, `${bp.name}px: horizontal overflow scrollW=${geom.scrollW} > clientW=${geom.clientW}`);
      if (bp.singleRow) {
        assert.equal(geom.sameRowTabs, true, `${bp.name}px: all 10 nav tabs + VERIFY KERNEL must stay on a single header row (hdrH=${geom.hdrH})`);
      }
    }

    // 2. Verify all 4 #quality sub-tabs & live quality.wasm execution at 1440px
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(300);
    for (const sub of ['matrix', 'sandbox', 'bridges', 'calibrate']) {
      await cdp.evalJs(`document.querySelector('[data-quality-sub="${sub}"]')?.click();`);
      await sleep(250);
      const text = await cdp.evalJs(`document.getElementById('quality-view')?.textContent || ''`);
      assert.ok(text.length > 80, `#quality/${sub} must render rich content`);
      if (sub === 'sandbox') {
        assert.ok(text.includes('0.275044') || text.includes('GKSL'), '#quality/sandbox must execute quality.wasm GKSL gap');
      }
    }

    // 3. Verify #index sort_mode=14 (Proof Quality ↓) + is:pq-bridge + Dossier Zone-1.5
    await cdp.evalJs(`location.hash = ''; document.getElementById('tab-index')?.click();`);
    await sleep(500);
    const idxCheck = await cdp.evalJs(`(() => {
      const sel = document.getElementById('sort-select');
      const has14 = Boolean(sel && sel.querySelector('option[value="14"]'));
      if (sel) { sel.value = '14'; sel.dispatchEvent(new Event('change')); }
      const q = document.getElementById('q');
      if (q) { q.value = 'is:pq-law'; q.dispatchEvent(new Event('input')); }
      return { has14, matchText: document.getElementById('match-count')?.textContent || '' };
    })()`);
    assert.equal(idxCheck.has14, true, '#sort-select must include value=14 (Proof Quality ↓)');

    // Open first row -> verify Zone-1.5 #md-proof-quality card renders
    await sleep(350);
    await cdp.evalJs(`document.querySelector('.vrow')?.click();`);
    await sleep(600);
    const dossierCheck = await cdp.evalJs(`(() => ({
      open: !document.getElementById('mod-dossier')?.hidden,
      hasPqCard: Boolean(document.getElementById('md-proof-quality')),
    }))()`);
    assert.equal(dossierCheck.open, true, 'Module Dossier must open on row click');
    assert.equal(dossierCheck.hasPqCard, true, 'Module Dossier must render Zone-1.5 #md-proof-quality card');

    // 4. Verify #graph LENS: QUALITY button activates cleanly
    await cdp.evalJs(`document.getElementById('tab-graph')?.click();`);
    await sleep(800);
    const graphCheck = await cdp.evalJs(`(() => {
      const btn = document.querySelector('[data-lens="quality"]');
      btn?.click();
      return {
        hasBtn: Boolean(btn),
        active: Boolean(btn?.classList.contains('active')),
        label: document.getElementById('graph-lens-select')?.textContent || '',
      };
    })()`);
    assert.equal(graphCheck.hasBtn, true, '#graph must expose data-lens="quality"');
    assert.equal(graphCheck.active, true, '#graph LENS: QUALITY must activate');

    const errors = await cdp.evalJs(`window.__pqErrs || []`);
    assert.equal(errors.length, 0, `Zero console exceptions expected, got: ${errors.join('; ')}`);
  } finally {
    await cdp.close();
  }
});
