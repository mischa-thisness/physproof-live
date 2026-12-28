// Opens a page of #lab in Chrome at a desktop and a phone size, runs `script` in it and checks what every page must keep to.
import assert from 'node:assert/strict';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './chrome.mjs';
import { startStaticServer } from './static_server.mjs';

export const SIZES = [{ width: 1280, height: 800, mobile: false }, { width: 375, height: 812, mobile: true }];

export async function visitLab(t, hash, ready, script, check) {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  for (const size of SIZES) {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    await cdp.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1 });
    if (size.mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.problems = [];
      addEventListener('error', (event) => problems.push(String(event.message)));
      addEventListener('unhandledrejection', (event) => problems.push(String(event.reason)));
      addEventListener('securitypolicyviolation', (event) => problems.push(event.violatedDirective));
      const log = console.error;
      console.error = (...args) => { problems.push(args.join(' ')); log(...args); };` });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${hash}` });
    await cdp.evalJs(`(async () => {
      window.until = async (ready) => { for (let i = 0; i < 600 && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); return Boolean(ready()); };
      window.get = (id) => document.getElementById(id);
      window.frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
      window.press = async (id) => { get(id).dispatchEvent(new MouseEvent('click', { bubbles: true })); await frames(); };
      window.value = (id) => get(id).textContent.replaceAll('\\u00a0', ' ');
      window.key = async (node, name) => { node.focus(); node.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); await frames(); };
    })()`);
    assert.ok(await cdp.evalJs(`until(() => ${ready})`), `${hash} mounts`);
    check(await cdp.evalJs(`(async () => { await frames(); ${script} })()`), size);
    const page = await cdp.evalJs(`(async () => {
      const root = document.querySelector('.lk-root');
      const view = get('lab-view');
      const all = (selector) => [...root.querySelectorAll(selector)];
      let changes = 0;
      const watch = new MutationObserver((list) => (changes += list.length));
      watch.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
      await new Promise((r) => setTimeout(r, 400));
      return {
        overflow: view.scrollWidth - view.clientWidth,
        clipped: all(':is(p,li,td,th,dt,dd,button,a,h3,figcaption)').filter((node) => node.clientWidth && node.scrollWidth > node.clientWidth + 1).map((node) => node.textContent),
        outside: all(':is(p,li,td,th,dt,dd,button,a,h3,figcaption)').filter((node) => node.getBoundingClientRect().right > root.getBoundingClientRect().right + 1).map((node) => node.textContent),
        small: all(':is(p,li,td,dd)').filter((node) => parseFloat(getComputedStyle(node).fontSize) < 11).length,
        bare: all(':is(button,a,input,canvas:not([aria-hidden]),.lk-fact,.lk-table tbody tr,.lk-verdict dt,.lk-cases thead th,svg [tabindex])').filter((node) => !node.closest('[data-tip]')?.dataset.tip.includes('\\x1e')).map((node) => node.outerHTML.slice(0, 90)),
        changes,
        problems,
      };
    })()`);
    assert.deepEqual(page, { overflow: 0, clipped: [], outside: [], small: 0, bare: [], changes: 0, problems: [] }, `${hash} at ${size.width} px`);
    await cdp.close();
  }
}
