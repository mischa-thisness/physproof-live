import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const DATA = path.resolve(import.meta.dirname, '..', 'public', 'data');
const json = (name) => JSON.parse(fs.readFileSync(path.join(DATA, `${name}.json`), 'utf8'));
const DAY = 864e5;

/** The changes that the files give for a period of so many days before the last snapshot. */
function changes(days) {
  const { points } = json('history');
  const now = json('chronicle').head.metrics;
  const from = Date.parse(points.at(-1).date_utc) - days * DAY;
  return Object.fromEntries(Object.keys(now).map((key) => {
    const known = points.filter((p) => Number.isFinite(p.metrics?.[key]));
    const base = known.findLast((p) => Date.parse(p.date_utc) <= from) ?? known[0];
    return [key, now[key] - base.metrics[key]];
  }));
}

test('the head of the journal shows the changes of the chosen period, fits its cells and opens the charts', async () => {
  const chromeBin = findChromeBinary();
  assert.ok(chromeBin, 'Chrome is needed');
  const { srv, port } = await startStaticServer();
  const chrome = await launchChrome(chromeBin);
  const page = await openCdpPage(chrome.cdpPort, `http://127.0.0.1:${port}/#journal`);
  try {
    const until = async (expression) => {
      const deadline = Date.now() + 30000;
      while (!(await page.evalJs(expression))) {
        assert.ok(Date.now() < deadline, `never true: ${expression}`);
        await new Promise((r) => setTimeout(r, 50));
      }
    };
    await until(`document.querySelectorAll('.j-cell').length === 6 && document.querySelector('.j-cell .j-kpi-row')?.textContent !== '—'`);
    // The changes in the order of the page: a cell's own one first, then those of its two lines.
    const shown = () => page.evalJs(`[...document.querySelectorAll('.j-brief-kpis .j-kpi-d')].map((el) => Number(el.textContent.replace('−', '-').replaceAll(',', '')))`);
    const ORDER = ['live_axioms', 'unused_physics_hyp', 'whole_headlines', 'e3_modules', 'e3_witnesses', 'b3_edges', 'dual_b3_e3', 'wasm_proofs', 'deep_dossiers'];
    for (const [i, days] of [1, 7, Infinity].entries()) {
      await page.evalJs(`document.querySelectorAll('#journal-window button')[${i}].click()`);
      const by = changes(days);
      assert.deepEqual(await shown(), ORDER.map((key) => by[key]).filter(Boolean), `period ${i}`);
    }
    for (const width of [320, 390, 670, 700, 760, 1000, 1230, 1280, 1366, 1440, 1580, 2560]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      const wide = await page.evalJs(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => {
        const cells = [...document.querySelectorAll('.j-cell')];
        const log = document.querySelector('#journal-milestones').getBoundingClientRect();
        // A label that is too long for its column covers the number beside it, and scrollWidth does not show that.
        const texts = [];
        const walk = document.createTreeWalker(document.querySelector('.j-brief-kpis'), NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          const range = document.createRange();
          range.selectNodeContents(walk.currentNode);
          const box = range.getBoundingClientRect();
          if (box.width) texts.push([walk.currentNode.data, box]);
        }
        const covered = texts.flatMap(([a, p], i) => texts.slice(i + 1)
          .filter(([, q]) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 4)
          .map(([b]) => a + ' covers ' + b));
        r([...cells.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent), ...covered, ...(log.width < innerWidth - 40 ? ['the log is ' + log.width] : [])]);
      })))`);
      assert.deepEqual(wide, [], `at ${width} px`);
    }
    await page.evalJs(`document.querySelector('.j-spark').click()`);
    assert.equal(await page.evalJs(`!document.querySelector('#jh-live_axioms').closest('.j-off') && document.querySelector('#journal-window').hidden`), true);
  } finally {
    await page.close();
    await chrome.shutdown();
    await closeServer(srv);
  }
});
