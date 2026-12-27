import assert from 'node:assert/strict';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** For evalJs: where the parts of #soc are, how much of each one is in sight, and the smallest height the cockpit has had. */
const SOC_LAYOUT = `(() => {
  const view = document.getElementById('soc-view');
  const box = view.getBoundingClientRect();
  const part = (sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    let top = Math.max(r.top, box.top), bottom = Math.min(r.bottom, box.bottom);
    for (let up = document.querySelector(sel).parentElement; up !== view.parentElement; up = up.parentElement) {
      if (getComputedStyle(up).overflowY === 'visible') continue;
      const clip = up.getBoundingClientRect();
      top = Math.max(top, clip.top); bottom = Math.min(bottom, clip.bottom);
    }
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height), seen: Math.max(0, Math.round(bottom - top)) };
  };
  const canvas = document.getElementById('soc-canvas');
  return {
    grid: part('.soc-grid'), stage: part('#soc-stage'), canvas: part('#soc-canvas'), workbench: part('#soc-metal-workbench'), view: part('#soc-view'),
    // How far the drawing surface is from one pixel for each pixel of the screen. A stretched canvas is far off.
    blur: Math.max(...['width', 'height'].map((side) => Math.abs(canvas[side] / devicePixelRatio - canvas.getBoundingClientRect()[side]))), scrolled: Math.round(view.scrollTop), lowest: window.__lowestGrid,
  };
})()`;
/** Keeps the smallest height of the cockpit in any frame in which it was in sight. */
const WATCH_GRID = `(() => {
  const look = () => {
    const grid = document.querySelector('#soc-view:not([hidden]) .soc-grid');
    if (grid && !document.documentElement.dataset.preHydrating) window.__lowestGrid = Math.min(window.__lowestGrid ?? Infinity, Math.round(grid.getBoundingClientRect().height));
    requestAnimationFrame(look);
  };
  look();
})()`;

test('#soc in Chrome: the cockpit is in sight first, the bare-metal workbench is under it, and wheel, finger, frames and view buttons work', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const live = {};
  const { srv, port } = await startStaticServer(live);
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  /** Opens #soc, directly or from the index, and waits for the workbench (or, with `workbench` false, for the cockpit). */
  const open = async (width, height, { from = '#soc', workbench = true } = {}) => {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    const phone = width < 768;
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: phone ? 2 : 1, mobile: phone });
    if (phone) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH_GRID });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${from}` });
    if (from !== '#soc') {
      await until(cdp, `Boolean(document.querySelector('.soc-view')) && Boolean(window.__pplWasm)`);
      await cdp.evalJs(`location.hash = '#soc'`);
    }
    await until(cdp, `Boolean(document.querySelector('#soc-view .f-max-btn')) && document.querySelectorAll('#soc-rtl-proofs .rv-thm-row').length > 0`);
    if (workbench) await until(cdp, `document.querySelectorAll('#soc-metal-workbench .soc-metal-lab').length >= 3`);
    await sleep(300);
    return cdp;
  };
  const until = async (cdp, condition) => {
    for (let i = 0; i < 150; i++) {
      if (await cdp.evalJs(condition)) return;
      await sleep(100);
    }
    assert.fail(`never true: ${condition}`);
  };
  /** Scrolls with a real wheel or finger over `sel` until the workbench fills the lower part of the view, or gives up. */
  const scrollDown = async (cdp, sel, touch, times = 60) => {
    let at = await cdp.evalJs(SOC_LAYOUT);
    for (let i = 0; i < times && at.workbench.seen <= at.view.height / 2; i++) {
      const [x, y] = await cdp.evalJs(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(), v = document.getElementById('soc-view').getBoundingClientRect(); return [r.left + r.width / 2, Math.min(Math.max(r.top + 60, v.top + v.height / 2), v.bottom - 20)]; })()`);
      if (touch) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let up = 30; up <= 300; up += 30) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - up }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: 600 });
      await sleep(150);
      at = await cdp.evalJs(SOC_LAYOUT);
    }
    return at;
  };

  for (const [width, height, stageSeen] of [[1440, 900, 360], [1920, 1080, 360], [390, 844, 300]]) {
    const cdp = await open(width, height);
    const at = await cdp.evalJs(SOC_LAYOUT);
    const where = `${width}x${height}: ${JSON.stringify(at)}`;
    assert.ok(at.grid.height >= 400 && at.lowest >= 400, `the cockpit is tall enough, in every frame since it came in sight, ${where}`);
    assert.ok(at.stage.seen >= stageSeen, `the canvas is in sight without scrolling, ${where}`);
    assert.ok(at.workbench.height > 500 && at.workbench.top >= at.grid.bottom, `the workbench is under the cockpit, ${where}`);
    assert.ok(at.blur < 1, `the canvas has as many pixels as its box, ${where}`);
    if (width > 1060) assert.ok(at.workbench.seen >= 20, `the top of the workbench shows that there is more, ${where}`);

    // The legend's dark strip lies over the blocks, so it has to end above their first row (0.105 of the height).
    const strip = await cdp.evalJs(`(() => { const c = document.querySelector('#soc-overlay'); return c.getContext('2d').getImageData(Math.round(c.width * 0.33), Math.round(c.height * 0.105), 1, 1).data[3]; })()`);
    assert.ok(strip < 128, `the legend covers the top of the blocks (alpha ${strip}), ${where}`);

    // CHAIN hides the canvas and shows the list; BLOCK brings the canvas back at its size.
    const views = await cdp.evalJs(`(async () => {
      const out = {};
      for (const view of ['chain', 'die', 'block']) {
        document.querySelector('[data-soc-view="' + view + '"]').click();
        await new Promise((r) => setTimeout(r, 150));
        const box = (sel) => Math.round(document.querySelector(sel).getBoundingClientRect().height);
        out[view] = [box('#soc-canvas'), box('#soc-chain-dom'), document.querySelector('#soc-view-group .active').dataset.socView];
      }
      return out;
    })()`);
    const stage = at.canvas.height;
    assert.deepEqual(views, { chain: [0, stage, 'chain'], die: [stage, 0, 'die'], block: [stage, 0, 'block'] }, where);

    // A maximized frame fills the view under the bar, and closing it gives the old layout back.
    const max = `document.querySelector('[data-frame="soc-viz"] .f-max-btn').click()`;
    await cdp.evalJs(max);
    await sleep(300);
    const big = await cdp.evalJs(SOC_LAYOUT);
    assert.ok(big.stage.height > at.view.height * 0.6 && big.stage.height > at.stage.height && big.workbench.seen === 0, `maximized, ${width}: ${JSON.stringify(big)}`);
    assert.ok(big.blur < 1, `the canvas grows with the frame, ${width}: ${JSON.stringify(big)}`);
    await cdp.evalJs(max);
    await sleep(300);
    const again = await cdp.evalJs(SOC_LAYOUT);
    assert.deepEqual({ ...again, lowest: 0 }, { ...at, lowest: 0 }, `after closing the frame, ${width}`);

    // Folding a frame keeps the cockpit where it is.
    const fold = `document.querySelector('[data-frame="soc-viz"] > .tel-sec-hdr > span').click()`;
    await cdp.evalJs(fold);
    assert.equal((await cdp.evalJs(SOC_LAYOUT)).stage.height, 0, `a folded frame, ${width}`);
    await cdp.evalJs(fold);
    await sleep(200);
    assert.deepEqual((await cdp.evalJs(SOC_LAYOUT)).stage, at.stage, `and open again, ${width}`);

    if (width < 768) {
      // One swipe that starts on the canvas, which takes most of a phone's screen, moves the page.
      const swiped = await scrollDown(cdp, '#soc-canvas', true, 1);
      assert.ok(swiped.scrolled > 100, `a swipe on the canvas, ${width}: ${JSON.stringify(swiped)}`);
    }
    const down = await scrollDown(cdp, width < 768 ? '#soc-view' : '.soc-left', width < 768);
    assert.ok(down.workbench.seen > down.view.height / 2, `the workbench can be reached from the cockpit, ${width}: ${JSON.stringify(down)}`);
    await cdp.close();
  }

  // Someone who comes from the index has none of the styles of #soc yet. If they do not load, the workbench stays away
  // instead of taking the room of the cockpit. On a direct visit the link of pre_route.js is the one that fails.
  for (const [from, css] of [['', undefined], ['', null], ['#soc', null]]) {
    live['/metal_soc.css'] = css;
    const cdp = await open(1440, 900, { from, workbench: css !== null });
    if (css === null) await sleep(1500);
    const at = await cdp.evalJs(SOC_LAYOUT);
    assert.ok(at.lowest >= 400 && at.stage.seen >= 360, `${from || 'from the index'}, ${css === null ? 'without' : 'with'} the stylesheet: ${JSON.stringify(at)}`);
    assert.ok((await cdp.evalJs(`getComputedStyle(document.querySelector('#soc-rtl-proofs .rv-thm-row')).borderTopWidth`)) === '1px', 'the proof cards have their styles');
    await cdp.close();
  }
});
