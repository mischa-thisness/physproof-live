// Opens the LIVE panel in Chrome for the tests of its layout.
import assert from 'node:assert/strict';
import { after } from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './chrome.mjs';
import { FAKE_SOCKETS, LIVE } from './live_messages.mjs';
import { startStaticServer } from './static_server.mjs';

export const ROOMS = ['main', 'lean-os', 'soc', 'lab', 'telemetry'];

/** Runs in the page before its own scripts: writes down every move of a part of the LIVE panel. */
const WATCH_MOVES = `(() => {
  window.__moves = [];
  new PerformanceObserver((list) => {
    for (const shift of list.getEntries()) for (const { node, previousRect: a, currentRect: b } of shift.sources) {
      const part = node?.closest ? node : node?.parentElement;
      if (part?.closest('#live-pane')) window.__moves.push([part.id || String(part.className), a.x, a.y, a.width, a.height, 'to', b.x, b.y, b.width, b.height].join(' '));
    }
  }).observe({ type: 'layout-shift', buffered: true });
})()`;
/** Runs in the page before its own scripts, before FAKE_SOCKETS: these answers come this many ms late. */
export const late = (ms) => `(() => {
  const waits = ${JSON.stringify(ms)}, real = window.fetch;
  window.fetch = async (url, ...rest) => {
    const wait = Object.entries(waits).find(([part]) => String(url).includes(part))?.[1];
    if (wait) await new Promise((r) => setTimeout(r, wait));
    return real(url, ...rest);
  };
})();`;

/** For evalJs: opens exactly these rooms with the tabs, and gives the box of each open room. */
export const openRooms = (rooms) => `(async () => {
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

// One browser for all tests of this file. Each test has a tab and a server port of its own, so storage and cache are its own too.
let browser;
after(async () => (await browser)?.shutdown());

export async function openLive(t, width, height, { answers = {}, before = '', hash = '#live', rows = true } = {}) {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return null;
  }
  const { srv, port } = await startStaticServer({ ...LIVE, ...answers });
  t.after(() => closeServer(srv));
  const { cdpPort } = await (browser ??= launchChrome(chromeBin));
  const cdp = await openCdpPage(cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `${before}${FAKE_SOCKETS};${WATCH_MOVES}` });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${hash}` });
  const ready = `document.getElementById('live-pane')?.dataset.wait === ''${rows ? " && Boolean(document.querySelector('#live-machines .lm-tape'))" : ''}`;
  for (let i = 0; i < 240 && !(await cdp.evalJs(ready)); i++) await new Promise((r) => setTimeout(r, 50));
  assert.ok(await cdp.evalJs(ready), 'the panel is there');
  await new Promise((r) => setTimeout(r, 1000));
  return cdp;
}
