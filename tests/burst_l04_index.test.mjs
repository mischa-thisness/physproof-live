// The index page: filters, the vendor menu, lazy files that failed to load once, copy buttons and the keys of the docs sidebar.
import assert from 'node:assert/strict';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openIndex(t) {
  const live = {};
  const { srv, port } = await startStaticServer(live);
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(findChromeBinary());
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
  const until = async (expression, what) => {
    for (let i = 0; i < 150; i++) {
      if (await cdp.evalJs(`Boolean(${expression})`).catch(() => false)) return;
      await sleep(100);
    }
    assert.fail(`${what}, but #match-count is "${await cdp.evalJs(`document.getElementById('match-count')?.textContent`)}"`);
  };
  await until(`/^[1-9]/.test(document.getElementById('match-count').textContent) && document.querySelector('#hud-viz-axioms svg')`, 'the index should be filled');
  return { cdp, live, until };
}
const noChrome = findChromeBinary() ? false : 'No local Chromium/Chrome binary available';

const COUNT = `document.getElementById('match-count').textContent.split('/')[0]`;
const ROWS = `[...document.querySelectorAll('#viewport [aria-rowindex]')].filter((r) => !/-9999px/.test(r.style.transform)).map((r) => r.textContent.match(/VENDOR(.*?)⌖/)?.[1]).join('\\n')`; // the names of the modules
const click = (selector) => `document.querySelector(${JSON.stringify(selector)}).click()`;
const type = (text) => `(() => { const q = document.getElementById('q'); q.value = ${JSON.stringify(text)}; q.dispatchEvent(new Event('input', { bubbles: true })); })()`;
const solo = (label) => `[...document.querySelectorAll('.idx-vrow')].find((r) => r.textContent.includes(${JSON.stringify(label)})).querySelector('.idx-solo').click()`;

test('index in Chrome: the vendor menu, SOLO and an area filter leave the rows and the area button right', { skip: noChrome }, async (t) => {
  const { cdp, until } = await openIndex(t);

  // Opening the vendor menu loads vendor.bin. The rows must stay what they were.
  const before = await cdp.evalJs(ROWS);
  assert.ok(new Set(before.split('\n')).size > 5, 'the table starts with different rows');
  await cdp.evalJs(`document.getElementById('area-btn').dispatchEvent(new PointerEvent('pointerenter')); ${click('#vendor-toggle')}`);
  await until(`document.querySelector('.idx-vrow')`, 'the vendor menu should open');
  await until(`performance.getEntriesByType('resource').some((r) => /vendor\\.bin/.test(r.name) && r.responseEnd > 0)`, 'vendor.bin should load');
  await sleep(500);
  await cdp.evalJs(`document.getElementById('viewport').dispatchEvent(new Event('scroll'))`);
  await cdp.evalJs(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))`);
  await sleep(300);
  assert.equal(await cdp.evalJs(ROWS), before, 'the rows are the same after opening the vendor menu');

  // SOLO on a package of the vendor file: an excluded word is not a filter for it
  await cdp.evalJs(`document.querySelector('.idx-vrow') || ${click('#vendor-toggle')}`);
  await cdp.evalJs(solo('TauCeti'));
  await until(`${COUNT} !== '0' && /VENDOR: 1/.test(document.getElementById('vendor-toggle').textContent)`, 'TauCeti should be shown alone');
  const alone = await cdp.evalJs(COUNT);
  await cdp.evalJs(type('-is:live'));
  await sleep(400);
  assert.equal(await cdp.evalJs(COUNT), alone, '-is:live keeps every module that is not live');
  await cdp.evalJs(type(''));
  await sleep(300);

  // A list of modules from elsewhere on the page replaces SOLO
  const near = `document.querySelector('#index-cell-lbl')?.textContent.match(/\\((\\d+)\\)$/)?.[1]`;
  const openNear = async () => {
    await cdp.evalJs(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))`);
    await until(`document.querySelector('#cmd-palette input')`, 'the command palette should open');
    await cdp.evalJs(`(() => { const i = document.querySelector('#cmd-palette input'); i.value = 'near-0'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const item = `[...document.querySelectorAll('#cmd-palette button')].find((b) => b.textContent.includes('Near-Zero-Mathlib'))`;
    await until(item, 'the palette should list the near-zero filter');
    await cdp.evalJs(`${item}.click()`);
    await until(`${near} && !document.getElementById('index-cell-pill').hidden`, 'the near-zero filter should be on');
    await sleep(300);
  };
  await openNear();
  const listed = await cdp.evalJs(near);
  assert.equal(await cdp.evalJs(COUNT), listed, 'every module of the list is shown after SOLO');
  assert.doesNotMatch(await cdp.evalJs(`document.getElementById('vendor-toggle').textContent`), /: 1/, 'SOLO is off');

  // ... and an area filter, with its button
  await cdp.evalJs(`(() => { const s = document.getElementById('area-select'); s.value = [...s.options].find((o) => /^Validation/.test(o.textContent)).value; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await until(`document.getElementById('area-btn-lbl').textContent === 'Validation'`, 'the area filter should be on');
  await openNear();
  assert.equal(await cdp.evalJs(COUNT), listed, 'every module of the list is shown after an area filter');
  assert.equal(await cdp.evalJs(`document.getElementById('area-btn-lbl').textContent`), 'All areas', 'the area button says that no area is chosen');
});

test('index in Chrome: a file that failed to load once is asked for again, and a refused clipboard is said', { skip: noChrome }, async (t) => {
  const { cdp, live, until } = await openIndex(t);

  live['/pillars_popover.js'] = null;
  await cdp.evalJs(click('#hud-cell-pillars'));
  await sleep(500);
  assert.equal(await cdp.evalJs(`document.getElementById('pillars-pop').hidden`), true, 'the popover cannot open without its file');
  delete live['/pillars_popover.js'];
  await cdp.evalJs(click('#hud-cell-pillars'));
  await until(`!document.getElementById('pillars-pop').hidden`, 'the pillars popover should open at the second click');

  live['/lean_viewer.js'] = null;
  await cdp.evalJs(`location.hash = '#glossary'`);
  await sleep(500);
  delete live['/lean_viewer.js'];
  await cdp.evalJs(`location.hash = '#glossary/nanoda-lib'`);
  await until(`document.getElementById('lean-viewer-drawer')?.hidden === false`, 'the viewer should open at the second try');

  await cdp.evalJs(`Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } }); document.execCommand = () => false; ${click('#ag-copy-mcp-url')}`);
  await until(`document.getElementById('ag-copy-mcp-url').textContent === 'COPY ERR'`, 'the button should say that nothing was copied');
  await until(`document.getElementById('ag-copy-mcp-url').textContent === 'COPY URL'`, 'the button should get its label back');
  // The message stays for 1.1 seconds, and a slow machine may look only after that: so the page writes down every label.
  await cdp.evalJs(`(() => { const b = document.getElementById('ag-copy-mcp-url'); window.copyLabels = []; new MutationObserver(() => window.copyLabels.push(b.textContent)).observe(b, { childList: true, characterData: true, subtree: true }); document.execCommand = () => true; b.click(); })()`);
  await until(`window.copyLabels.includes('COPIED ✓')`, 'the button should copy the older way');
});

test('docs sidebar in Chrome: another field keeps its arrow keys and its slash', { skip: noChrome }, async (t) => {
  const { cdp, until } = await openIndex(t);
  await cdp.evalJs(click('#footer-docs-btn'));
  await until(`document.querySelector('.docs-sort-sel') && document.querySelector('.docs-pop-item')`, 'the docs sidebar should open');
  // Whether the sidebar took the key, and where the focus is afterwards
  const press = (selector, key) => `(() => {
    const field = document.querySelector('${selector}');
    field.focus();
    const free = field.dispatchEvent(new KeyboardEvent('keydown', { key: '${key}', bubbles: true, cancelable: true }));
    return { free, stays: document.activeElement === field };
  })()`;
  for (const [selector, key] of [['.docs-sort-sel', 'ArrowDown'], ['.docs-sort-sel', 'ArrowUp'], ['#q', '/']]) {
    assert.deepEqual(await cdp.evalJs(press(selector, key)), { free: true, stays: true }, `${key} in ${selector}`);
  }
  assert.deepEqual(await cdp.evalJs(press('.docs-search-in', 'ArrowDown')), { free: false, stays: false }, 'the docs search still leads to the list');
  assert.equal(await cdp.evalJs(`document.activeElement.classList.contains('docs-pop-item')`), true);
});
