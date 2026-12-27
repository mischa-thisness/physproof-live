import assert from 'node:assert/strict';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

for (const [when, file, stops] of [
  ['before the script of the page is here', '/app.js', ['L06']],
  ['while the texts load, on another mark than the first one', '/tips.wasm', ['L03', 'L06']],
]) {
  test(`rollovers in Chrome: what the pointer rests on gets its text, also when it came there ${when}`, { timeout: 60_000 }, async (t) => {
    const chromeBin = findChromeBinary();
    if (!chromeBin) return t.skip('No local Chromium/Chrome binary available');
    const { promise, resolve: release } = Promise.withResolvers();
    const { srv, port, requests } = await startStaticServer({}, { [file]: promise });
    t.after(() => closeServer(srv));
    const chrome = await launchChrome(chromeBin);
    t.after(() => chrome.shutdown());
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    const until = async (ready) => {
      for (let i = 0; i < 400; i++) {
        if (await ready()) return true;
        await new Promise((r) => setTimeout(r, 25));
      }
      return false;
    };
    for (const id of stops) {
      const mark = `document.querySelector('#chain-line [data-l="${id}"]')`;
      assert.ok(await until(() => cdp.evalJs(`Boolean(${mark}?.getClientRects().length)`)));
      // The page can still move while it loads, so go there until the pointer is on the mark.
      assert.ok(await until(async () => {
        const [x, y] = await cdp.evalJs(`(() => { const r = ${mark}.getBoundingClientRect(); return [r.x + r.width / 2, r.y + 3]; })()`);
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
        return cdp.evalJs(`${mark}.matches(':hover')`);
      }), `the pointer is on ${id}`);
      if (id !== stops.at(-1)) assert.ok(await until(() => requests.some((r) => r.pathname === file)), 'the first mark asks for the texts');
    }
    assert.equal(await cdp.evalJs(`document.querySelector('.ppl-tip-title')?.textContent ?? ''`), '');
    release();
    assert.ok(await until(() => cdp.evalJs(`/^L06 · Entropy → Heat/.test(document.querySelector('.ppl-tip:not([hidden]) .ppl-tip-title')?.textContent)`)), 'the rollover is there');
  });
}
