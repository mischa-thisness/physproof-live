import assert from 'node:assert/strict';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('rollover texts on a touch screen: a tap explains a label, holding explains a button, and a tap still presses it', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) return t.skip('no Chrome binary on this host');
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const { srv, port } = await startStaticServer({});
  t.after(() => closeServer(srv));

  const openPhone = async (address, touch = true) => {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: touch });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.clicks = 0;
      addEventListener('click', () => { window.clicks++; }, { capture: true });
      addEventListener('scroll', () => { window.lastScroll = performance.now(); }, { capture: true, passive: true });` });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${address}` });
    const until = async (what, code) => {
      for (const end = Date.now() + 20_000; !(await cdp.evalJs(code)); await sleep(50)) assert.ok(Date.now() < end, what);
    };
    /** The middle of an element, once it has come to rest there: files that arrive late move the page.
     *  The page has to stand still as well, also behind a dialog: a finger that stops a gliding page asks for nothing. */
    const middle = async (selector) => {
      for (let last = null, calm = 0, end = Date.now() + 20_000; ;) {
        const point = await cdp.evalJs(`(() => {
          const el = document.querySelector('${selector}');
          let r = el.getBoundingClientRect();
          if (!el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) { el.scrollIntoView({ block: 'center' }); r = el.getBoundingClientRect(); }
          return { x: r.x + r.width / 2, y: r.y + r.height / 2, glides: performance.now() - (window.lastScroll ?? -1e9) < 400 };
        })()`);
        calm = last && last.x === point.x && last.y === point.y && !point.glides ? calm + 1 : 0;
        if (calm === 4) return { x: point.x, y: point.y };
        assert.ok(Date.now() < end, `${selector} does not come to rest`);
        last = point;
        await sleep(50);
      }
    };
    const finger = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const press = async (selector, ms = 30) => {
      const point = await middle(selector);
      await finger('touchStart', point);
      await sleep(ms);
      await finger('touchEnd');
    };
    return { cdp, until, middle, finger, press };
  };

  const { cdp, until, middle, finger, press } = await openPhone('#engine/refute');
  const LABEL = '#engine-view .eg-pn h3 span', TAB = '#eg-tab-attack', OPEN = `document.querySelector('#tip-sheet:not([hidden])')`;
  await until('the page is there', `document.querySelector('${LABEL}') && document.querySelector('link[href^="/tip_touch.css"]')?.sheet`);
  const sheet = () => cdp.evalJs(`(() => {
    const el = ${OPEN};
    if (!el) return null;
    const r = el.getBoundingClientRect(), text = (c) => el.querySelector(c).textContent;
    return {
      title: text('.tip-sheet-title'), plain: text('.tip-sheet-plain'), tech: text('.tip-sheet-tech'),
      size: parseFloat(getComputedStyle(el.querySelector('.tip-sheet-plain')).fontSize),
      place: [r.left, Math.round(r.bottom), r.right], share: r.height / innerHeight,
      clear: document.querySelector('[data-explained]').getBoundingClientRect().bottom <= r.top,
      top: document.elementFromPoint(r.left + 20, r.top + 20)?.closest('#tip-sheet') === el,
    };
  })()`);
  const stage = () => cdp.evalJs(`document.querySelector('#engine-view [role="tab"][aria-selected="true"]').id`);

  await t.test('a tap on a label', async () => {
    await press(LABEL);
    await until('the panel opens', OPEN);
    await sleep(400); // the page may scroll a little to keep the label in sight
    const seen = await sheet();
    assert.ok(seen.title && seen.plain && seen.tech && seen.plain !== seen.tech, 'plain and technical text');
    assert.ok(seen.size >= 16, `${seen.size} px`);
    assert.deepEqual(seen.place, [0, 844, 390], 'along the bottom of the screen');
    assert.ok(seen.share < 0.5 && seen.clear && seen.top, 'it leaves half of the screen and the label free');
    assert.equal(await stage(), 'eg-tab-refute');
  });

  await t.test('closing it', async () => {
    await press('.tip-sheet-x');
    await until('✕ closes it', `!${OPEN}`);
    assert.equal(await cdp.evalJs(`document.querySelectorAll('[data-explained]').length`), 0);
    await press(LABEL);
    await until('it opens again', OPEN);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    assert.equal(await sheet(), null, 'Escape closes it');
    assert.equal(await cdp.evalJs('location.hash'), '#engine/refute', 'and leaves the view open');
    await press(LABEL);
    await until('it opens again', OPEN);
    const { x } = await middle(LABEL), y = await cdp.evalJs(`document.querySelector('.tip-sheet-head').getBoundingClientRect().top + 15`);
    await finger('touchStart', { x: x / 2, y });
    for (const down of [20, 40, 60, 80]) await finger('touchMove', { x: x / 2, y: y + down });
    await finger('touchEnd');
    await until('pulling it down closes it', `!${OPEN}`);
  });

  await t.test('a button that is held explains itself and is not pressed', async () => {
    const before = await cdp.evalJs('window.clicks');
    await press(TAB, 700);
    await until('the panel opens', OPEN);
    assert.match((await sheet()).title, /Attack/);
    await sleep(300);
    const own = await cdp.evalJs('window.clicks') - before;
    assert.equal(await stage(), 'eg-tab-refute');
    // Some browsers send a click when the finger lifts, others don't. The page has to swallow that one, so there is exactly one here.
    if (!own) await cdp.evalJs(`document.querySelector('${TAB}').click()`);
    assert.equal(await stage(), 'eg-tab-refute');
  });

  await t.test('a tap on a button presses it, and the panel goes', async () => {
    await press(TAB);
    await until('the stage changes', `document.querySelector('${TAB}').getAttribute('aria-selected') === 'true'`);
    assert.equal(await sheet(), null);
  });

  await t.test('scrolling explains nothing', async () => {
    const { x, y } = await middle(LABEL);
    await finger('touchStart', { x, y });
    for (const up of [15, 40, 80, 120]) await finger('touchMove', { x, y: y - up });
    await finger('touchEnd');
    await sleep(500);
    assert.equal(await sheet(), null);
  });

  await t.test('in an open dialog, where nothing outside can be pressed', async () => {
    await cdp.evalJs(`(() => {
      const dialog = document.createElement('dialog'), label = document.createElement('p');
      Object.assign(label.dataset, { tipTitle: 'Inside', tip: 'A text in a dialog.' });
      label.id = 'tip-test';
      label.textContent = 'A label';
      dialog.append(label);
      document.body.append(dialog);
      dialog.showModal();
    })()`);
    await press('#tip-test');
    await until('the panel opens', OPEN);
    assert.equal((await sheet()).title, 'Inside');
    await press('.tip-sheet-x');
    await until('✕ closes it', `!${OPEN}`);
    await cdp.evalJs(`document.querySelector('#tip-test').parentElement.close()`);
    await press(LABEL);
    await until('it opens on the page again', OPEN);
  });

  await t.test('the first touch on another page brings one line about it, once', async () => {
    await cdp.evalJs('localStorage.clear()');
    const HINT = `document.querySelector('.tip-hint')`;
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/?hint#journal` });
    await until('the page is there', `document.querySelector('#journal-view .j-kpi-row') && document.querySelector('link[href^="/tip_touch.css"]')?.sheet`);
    await sleep(1000);
    assert.equal(await cdp.evalJs(`Boolean(${HINT})`), false, 'nothing before the first touch');
    await press('#tab-telemetry');
    await until('the line is there', HINT);
    const { width, bottom, text } = await cdp.evalJs(`(() => { const r = ${HINT}.getBoundingClientRect(); return { width: r.width, bottom: Math.round(r.bottom), text: ${HINT}.textContent }; })()`);
    assert.deepEqual([width, bottom], [390, 844]);
    assert.match(text, /Tap a label.*Hold a button/);
    await press('.tip-hint button');
    await until('✕ takes it away', `!${HINT}`);
    await press('#tab-journal');
    await sleep(1200);
    assert.equal(await cdp.evalJs(`Boolean(${HINT})`), false, 'and it does not come back');
  });

  await t.test('without a touch screen nothing of it is loaded', async () => {
    const mouse = await openPhone('#engine/refute', false);
    await mouse.until('the page is there', `document.querySelector('${LABEL}')`);
    const { x, y } = await mouse.middle(LABEL);
    await mouse.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await mouse.until('the rollover opens as before', `document.querySelector('#ppl-tooltip.is-visible .ppl-tip-int')?.textContent`);
    assert.equal(await mouse.cdp.evalJs(`performance.getEntriesByType('resource').some((r) => r.name.includes('tip_touch'))`), false);
  });
});
