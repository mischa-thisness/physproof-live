import assert from 'node:assert/strict';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { FAKE_SOCKETS, LIVE } from './helpers/live_messages.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const ROOMS = ['main', 'lean-os', 'soc', 'lab', 'telemetry'];

/** Runs in the page before its own scripts: adds up every move of a part of the LIVE panel. */
const WATCH_MOVES = `(() => {
  window.__moves = [];
  new PerformanceObserver((list) => {
    for (const shift of list.getEntries()) for (const { node, previousRect: a, currentRect: b } of shift.sources) {
      const part = node?.closest ? node : node?.parentElement;
      if (part?.closest('#live-pane')) window.__moves.push([part.id || String(part.className), a.x, a.y, a.width, a.height, 'to', b.x, b.y, b.width, b.height].join(' '));
    }
  }).observe({ type: 'layout-shift', buffered: true });
})()`;

/** For evalJs: opens exactly these rooms with the tabs, and gives the box of each open room. */
const openRooms = (rooms) => `(async () => {
  const want = new Set(${JSON.stringify(rooms)});
  const tab = (room) => document.querySelector('#live-mode-group [data-live-room="' + room + '"]');
  const isOpen = (room) => !document.getElementById('live-col-' + room).hidden;
  for (const room of want) if (!isOpen(room)) tab(room).click();
  for (const room of ${JSON.stringify(ROOMS)}) if (isOpen(room) && !want.has(room)) tab(room).click();
  await new Promise((r) => setTimeout(r, 250));
  const streams = document.getElementById('live-streams').getBoundingClientRect();
  return ${JSON.stringify(ROOMS)}.filter(isOpen).map((room) => {
    const r = document.getElementById('live-col-' + room).getBoundingClientRect();
    return { room, left: Math.round(r.left - streams.left), width: Math.round(r.width), height: Math.round(r.height), streams: Math.round(streams.width) };
  });
})()`;

async function openLive(t, width, height, answers = {}) {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return null;
  }
  const { srv, port } = await startStaticServer({ ...LIVE, ...answers });
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `${FAKE_SOCKETS};${WATCH_MOVES}` });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#live` });
  const ready = `document.getElementById('live-pane')?.dataset.wait === '' && Boolean(document.querySelector('#live-machines .lm-tape'))`;
  for (let i = 0; i < 240 && !(await cdp.evalJs(ready)); i++) await new Promise((r) => setTimeout(r, 50));
  assert.ok(await cdp.evalJs(ready), 'the panel is there');
  await new Promise((r) => setTimeout(r, 1000));
  return cdp;
}

test('LIVE on a phone in Chrome: with any choice of rooms, each one has the full width and room for its rows', async (t) => {
  const cdp = await openLive(t, 390, 844);
  if (!cdp) return;
  for (let choice = 1; choice < 1 << ROOMS.length; choice++) {
    const rooms = ROOMS.filter((_, i) => choice & (1 << i));
    const boxes = await cdp.evalJs(openRooms(rooms));
    assert.deepEqual(boxes.map((b) => b.room), rooms);
    for (const b of boxes) {
      assert.ok(b.left === 0 && b.width === b.streams, `full width: ${JSON.stringify(b)} of ${rooms}`);
      assert.ok(b.height >= (b.room === 'telemetry' ? 360 : 180), `high enough: ${JSON.stringify(b)} of ${rooms}`);
    }
  }
  // A room that is opened last, below the others, is brought into sight.
  await cdp.evalJs(openRooms(ROOMS.slice(0, 4)));
  await cdp.evalJs(openRooms(ROOMS));
  const seen = await cdp.evalJs(`(() => {
    const [room, streams] = ['live-col-telemetry', 'live-streams'].map((id) => document.getElementById(id).getBoundingClientRect());
    return Math.round(Math.min(room.bottom, streams.bottom) - Math.max(room.top, streams.top));
  })()`);
  assert.ok(seen >= 300, `${seen} px of the new room are in sight`);
});

for (const [name, width, height] of [['a phone', 390, 844], ['a wide window', 1440, 900]]) {
  test(`LIVE on ${name} in Chrome: nothing on the panel moves while it loads`, async (t) => {
    const cdp = await openLive(t, width, height);
    if (cdp) assert.deepEqual(await cdp.evalJs('window.__moves'), []);
  });
}

for (const file of ['live_intel.css', 'live_panel.css']) {
  test(`LIVE in Chrome: the panel is there, only plainer, when ${file} can not be loaded`, async (t) => {
    const cdp = await openLive(t, 390, 844, { [`/${file}`]: null });
    if (!cdp) return;
    const hidden = await cdp.evalJs(`['.live-hdr', '#live-close', '#live-machines', '#live-filter-bar', '#live-col-main'].filter((part) => {
      const el = document.querySelector('#live-pane ' + part) ?? document.querySelector(part);
      return getComputedStyle(el).visibility !== 'visible' || !el.getBoundingClientRect().height;
    })`);
    assert.deepEqual(hidden, []);
  });
}

test('LIVE on a phone in Chrome: a long name under the build bar starts at the left on each of its lines', async (t) => {
  const cdp = await openLive(t, 390, 844);
  if (!cdp) return;
  const lefts = await cdp.evalJs(`(() => {
    const name = document.querySelector('#live-machines .lm-mod');
    name.textContent = 'A name that is long enough to need a second line on every phone that people use';
    const range = document.createRange();
    range.selectNodeContents(name);
    return [...range.getClientRects()].map((r) => Math.round(r.left));
  })()`);
  assert.ok(lefts.length >= 2 && new Set(lefts).size === 1, `left edges: ${lefts}`);
});
