// A page that changes the size of an element inside the observer that watches its size makes the browser report "ResizeObserver
// loop completed with undelivered notifications". It reports this only in some orders of events, so this test looks at the cause.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { THEMES } from '../public/lab_cards.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const PUB = path.resolve(import.meta.dirname, '../public');
const chromeBin = findChromeBinary();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Notes each watched element whose own size is another one after the observer's callback than before it. */
const NOTE_CHANGES = `(() => {
  const Real = window.ResizeObserver;
  window.__calls = 0;
  window.__told = new Set();
  window.__changed = new Set();
  const sizeOf = (node) => { const s = getComputedStyle(node); return node.getClientRects().length ? s.width + ' x ' + s.height : ''; };
  window.ResizeObserver = class extends Real {
    constructor(callback) {
      const from = new Error().stack.split('\\n')[2].match(/[\\w.]+\\.js/)?.[0];
      super((entries, observer) => {
        window.__calls += 1;
        window.__told.add(from);
        const before = entries.map(({ target }) => sizeOf(target));
        callback(entries, observer);
        entries.forEach(({ target }, i) => { if (sizeOf(target) !== before[i]) window.__changed.add(from + ': ' + target.tagName.toLowerCase() + '.' + (target.getAttribute('class') || target.parentElement?.getAttribute('class') || '')); });
      });
    }
  };
})()`;

test('no lab changes the size of an element while it is told about that size', { skip: chromeBin ? false : 'No local Chromium/Chrome binary available', timeout: 300_000 }, async (t) => {
  const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
  const files = fs.readdirSync(PUB).filter((name) => /^lab_(?!cards)\w+\.js$/.test(name));
  const queue = THEMES.flatMap(([, keys]) => keys);
  // The file whose observer watches the pictures of a page: its own, or the one that several pages share.
  const watcher = new Map(files.filter((name) => text(name).includes('kit.sized(')).map((name) => [name.slice(4, -3), 'lab_kit.js']));
  for (const name of files) if (text(name).includes('new ResizeObserver(') && name !== 'lab_kit.js') watcher.set(name.slice(4, -3), name);
  assert.ok([...watcher.values()].includes('lab_kit.js'), 'pages use the shared observer');
  assert.deepEqual([...watcher.keys()].filter((key) => !queue.includes(key)), [], 'each of these files belongs to one page');
  const found = {};
  await Promise.all([1, 2, 3].map(async () => {
    // One browser for each row of pages: a page behind another one is told nothing.
    const chrome = await launchChrome(chromeBin);
    t.after(() => chrome.shutdown());
    while (queue.length) {
      const key = queue.shift();
      const hold = {};
      let letIn;
      const gate = new Promise((r) => { letIn = r; });
      for (const name of fs.readdirSync(PUB)) if (/^(lab_(?!cards)\w+|exhibits)\.css$/.test(name)) hold[`/${name}`] = gate;
      const { srv, port } = await startStaticServer({}, hold);
      const page = await openCdpPage(chrome.cdpPort, 'about:blank');
      const resize = (width, height) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await resize(1280, 900);
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: NOTE_CHANGES });
      await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/${key}` });
      // Without its style sheet, a picture has the size that its own attributes give it. The sheet comes once the lab was told of that.
      const own = watcher.get(key);
      let isTold = !own;
      if (isTold) await wait(1500);
      for (let i = 0; i < 200 && !isTold; i++) {
        await wait(100);
        isTold = await page.evalJs(`window.__told.has('${own}')`).catch(() => false);
        // Some charts are only drawn at the press of a button.
        if (!isTold && i % 10 === 9) await page.evalJs(`[...document.querySelectorAll('.lv2-lens-btn')][${(i - 9) / 10}]?.click()`);
      }
      assert.ok(isTold, `${key}: ${own} was never told about a size`);
      // By now a chart may show the results of a calculation that were missing at first.
      for (const width of [1100, 1280]) { await wait(600); await resize(width, 900); }
      await wait(200);
      letIn();
      await wait(500);
      for (const width of [1000, 375, 900, 1440]) { await resize(width, 800); await wait(250); }
      const { calls, changed, seen } = await page.evalJs(`({ calls: window.__calls, changed: [...window.__changed], seen: document.visibilityState })`);
      assert.ok(calls > 0 && seen === 'visible', `${key}: the page was told about sizes`);
      if (changed.length) found[`#lab/${key}`] = changed;
      await page.send('Page.close').catch(() => {});
      await closeServer(srv);
    }
  }));
  assert.deepEqual(found, {});
});
