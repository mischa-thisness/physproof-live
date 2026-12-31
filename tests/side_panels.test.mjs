import assert from 'node:assert/strict';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

test('index in Chrome: the module page reaches up to the top bar, and figures, filters and list share the rest', { timeout: 90_000 }, async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) return t.skip('No local Chromium/Chrome binary available');
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  await Promise.all([[1994, 1100], [1440, 900], [1024, 768], [375, 812]].map(async ([width, height]) => {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#index` });
    const seen = await cdp.evalJs(`(async () => {
      const until = async (ok) => { for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 25)); };
      const box = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { top: r.top, right: r.right, bottom: r.bottom, left: r.left, mid: (r.top + r.bottom) / 2 }; };
      const isShown = (n) => n.checkVisibility() && n.getBoundingClientRect().width > 0;
      await until(() => document.querySelector('.vrow .c-path'));
      const centre = Math.abs(box('#brand-home').mid - (box('.hdr-top').top + box('.hdr-top').bottom) / 2);
      document.querySelector('.vrow .c-path').click();
      await until(() => document.querySelector('#md-body').childElementCount > 1);
      await until(() => getComputedStyle(document.querySelector('#md-body .md-kpis')).display === 'grid');
      const kpis = getComputedStyle(document.querySelector('#md-body .md-kpis')).display;
      await new Promise((r) => setTimeout(r, 300));
      const hud = box('#hud'), col = box('#index-col');
      const cut = [...document.querySelectorAll('#hud *, #index-controls *')].filter((n) => isShown(n) && n.getBoundingClientRect().right > col.right + 1).map((n) => n.id || n.className);
      document.querySelector('#md-close').click();
      await new Promise((r) => setTimeout(r, 200));
      return { centre, kpis, header: box('.hdr'), hud, col, cut, after: box('#index-col').right, list: box('#viewport'), page: innerWidth };
    })()`);
    const dossier = await cdp.evalJs(`(async () => {
      document.querySelector('.vrow .c-path').click();
      await new Promise((r) => setTimeout(r, 300));
      const r = document.querySelector('#mod-dossier').getBoundingClientRect();
      return { top: r.top, left: r.left, bottom: r.bottom };
    })()`);
    const at = `at ${width} px`;
    assert.equal(seen.kpis, 'grid', `${at}: the module page has its style sheet`);
    assert.deepEqual(seen.cut, [], `${at}: nothing beside the module page is cut off`);
    assert.equal(seen.after, seen.page, `${at}: closed, the list has the whole width again`);
    if (width < 768) return assert.ok(dossier.left === 0 && dossier.top > height * 0.25, `${at}: a sheet from below`);
    assert.ok(Math.abs(dossier.top - seen.header.bottom) <= 1, `${at}: starts at ${dossier.top}, the top bar ends at ${seen.header.bottom}`);
    assert.ok(seen.hud.right <= dossier.left + 1 && seen.hud.top <= dossier.top + 1, `${at}: the figures stand beside it`);
    if (width >= 1280) assert.ok(seen.centre <= 2, `${at}: the name is ${seen.centre} px off the middle of the bar`);
  }));
});

test('telemetry in Chrome: two pages, and an address without one opens the machines or the page seen last', { timeout: 90_000 }, async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) return t.skip('No local Chromium/Chrome binary available');
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  const state = async (address, act = '') => {
    await cdp.send('Page.navigate', { url: 'about:blank' });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${address}` });
    return cdp.evalJs(`(async () => {
      const until = async (ok) => { for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 25)); };
      const isUp = () => location.hash === "#telemetry/" + document.getElementById("telemetry-view")?.dataset.telScope && document.getElementById("telemetry-view").checkVisibility();
      await until(() => ${act ? "document.querySelector('.vrow')" : 'isUp()'});
      ${act}
      await until(isUp);
      const shown = (sel) => [...document.querySelectorAll('#telemetry-view ' + sel)].some((n) => n.checkVisibility());
      return [location.hash, document.querySelectorAll('#tel-scope-group button').length, document.querySelector('#tel-scope-group .active').textContent.trim(), shown('.tel-compute-block'), shown('.tel-web-block')];
    })()`);
  };
  const compute = ['#telemetry/compute', 2, 'COMPUTE', true, false];
  const web = ['#telemetry/web', 2, 'WEB & EDGE', false, true];
  assert.deepEqual(await state('#telemetry'), compute);
  assert.deepEqual(await state('#telemetry/web'), web);
  await cdp.evalJs(`localStorage.setItem('ppl_tel_scope', 'all')`); // kept from the time of the page that showed both
  assert.deepEqual(await state('#telemetry'), compute);
  await cdp.evalJs(`document.getElementById('tel-scope-web').click()`);
  assert.deepEqual(await state('#telemetry'), web, 'the page chosen last');
  await cdp.evalJs(`localStorage.setItem('ppl_tel_scope', 'compute')`);
  assert.deepEqual(await state('', `document.getElementById('agents-toggle').click(); await until(() => document.getElementById('ag-pop-open-tel')?.checkVisibility()); document.getElementById('ag-pop-open-tel').click();`), web, 'agents are visitors');
});

test('telemetry in Chrome: only the chosen page is visible, also before telemetry_viz.css has arrived', { timeout: 60_000 }, async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) return t.skip('No local Chromium/Chrome binary available');
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const href = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, 'href');
    Object.defineProperty(HTMLLinkElement.prototype, 'href', { get: href.get, set(v) { if (String(v).includes('telemetry_viz.css')) window.heldBack = true; else href.set.call(this, v); } });
  })()` });
  for (const [page, seen] of [['web', [false, true]], ['compute', [true, false]]]) {
    await cdp.send('Page.navigate', { url: 'about:blank' });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#telemetry/${page}` });
    assert.deepEqual(await cdp.evalJs(`(async () => {
      const view = () => document.getElementById('telemetry-view');
      for (let i = 0; i < 400 && !(window.heldBack && view()?.dataset.telScope === '${page}' && view().checkVisibility()); i++) await new Promise((r) => setTimeout(r, 25));
      const shown = (sel) => [...view().querySelectorAll(sel)].some((n) => n.checkVisibility());
      return [window.heldBack, shown('.tel-compute-block'), shown('.tel-web-block')];
    })()`), [true, ...seen], page);
  }
});
