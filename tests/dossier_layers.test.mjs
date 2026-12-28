// The dossier beside the source view on narrow screens, and the keyboard focus after a diagram is closed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const chromeBin = findChromeBinary();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const FILE = 'silicon/PhysProofSoC/Core64Correct.lean';
// What a person sees. elementFromPoint looks through inert layers, so they are switched on for the measurement.
const STATE = `(() => {
  const inert = [...document.querySelectorAll('[inert]')];
  for (const e of inert) e.inert = false;
  const dossier = document.getElementById('mod-dossier'), source = document.getElementById('lv-dossier-btn');
  const seen = (e) => { const r = e.getBoundingClientRect(), top = r.width ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null; return Boolean(top) && (e === top || e.contains(top)); };
  const thumb = document.querySelector('#md-body .md-vis-btn');
  thumb?.scrollIntoView({ block: 'center' });
  const found = { dossier: !dossier.hidden && seen(document.getElementById('md-close')), diagram: Boolean(thumb) && seen(thumb), source: Boolean(source) && seen(source), pressed: source?.getAttribute('aria-pressed'), focus: document.activeElement.id || document.activeElement.className, wider: document.documentElement.scrollWidth - innerWidth };
  for (const e of inert) e.inert = true;
  return found;
})()`;

test('source view and dossier: on narrow screens one lies in front, and both can be reached', { skip: chromeBin ? false : 'no Chrome found', timeout: 120_000 }, async (t) => {
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  for (const [width, height, narrow] of [[375, 812, true], [900, 800, true], [1440, 900, false]]) {
    const page = await openCdpPage(chrome.cdpPort, 'about:blank');
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/?src=${encodeURIComponent(FILE)}&repo=system` });
    const press = async (id) => { await page.evalJs(`document.getElementById('${id}').click()`); await wait(400); return page.evalJs(STATE); };
    const escape = async () => { await page.evalJs(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))`); await wait(400); return page.evalJs(STATE); };
    for (let i = 0; i < 100 && !(await page.evalJs(`Boolean(document.querySelector('#md-body .md-vis-btn'))`)); i += 1) await wait(100);
    await wait(500);
    const at = `${width} px`;
    let now = await page.evalJs(STATE);
    assert.deepEqual([now.source, now.dossier, now.pressed], narrow ? [true, false, 'false'] : [true, true, 'true'], `${at}, opened`);
    now = await press('lv-dossier-btn');
    if (narrow) {
      assert.deepEqual([now.dossier, now.diagram, now.source, now.focus, now.pressed], [true, true, false, 'md-close', 'true'], `${at}: DOSSIER brings the dossier to the front`);
      assert.ok(now.wider <= 0, `${at}: nothing is wider than the screen`);
      now = await press('md-close');
      assert.deepEqual([now.dossier, now.source, now.focus], [false, true, 'lv-dossier-btn'], `${at}: closing the dossier shows the source again`);
      now = await press('lv-dossier-btn');
      assert.deepEqual([now.dossier, now.diagram], [true, true], `${at}: and it opens again`);
      now = await escape();
      assert.deepEqual([now.dossier, now.source, now.focus], [false, true, 'lv-dossier-btn'], `${at}: Escape leads back to the source`);
      await press('lv-dossier-btn');
      now = await press('md-gh-link');
      assert.deepEqual([now.dossier, now.source], [false, true], `${at}: SOURCE leads back to the source`);
      now = await escape();
      assert.deepEqual([now.dossier, now.source], [false, false], `${at}: a second Escape leaves both`);
      assert.equal(await page.evalJs(`document.querySelector('.lv-drawer').inert`), false);
    } else {
      assert.deepEqual([now.dossier, now.source, now.pressed], [false, true, 'false'], `${at}: DOSSIER closes the dossier beside the source`);
      now = await press('lv-dossier-btn');
      assert.deepEqual([now.dossier, now.diagram, now.source, now.pressed], [true, true, true, 'true'], `${at}: and opens it`);
    }
    await page.send('Page.close').catch(() => {});
  }
});

test('a button of the dossier in front that opens another view leaves the source view too', { skip: chromeBin ? false : 'no Chrome found', timeout: 90_000 }, async (t) => {
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  for (const [file, label, view, hash] of [[FILE, 'OPEN #SOC', 'soc-view', '#soc'], ['os/PhysProofOS/BootProof.lean', 'OPEN #OS', 'riscv-view', '#os']]) {
    for (const width of [375, 900]) {
      const page = await openCdpPage(chrome.cdpPort, 'about:blank');
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 812, deviceScaleFactor: 1, mobile: width < 700 });
      await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/?src=${encodeURIComponent(file)}&repo=system` });
      const button = `[...document.querySelectorAll('#md-body button')].find((b) => b.textContent.startsWith('${label}'))`;
      for (let i = 0; i < 100 && !(await page.evalJs(`Boolean(${button})`)); i += 1) await wait(100);
      await page.evalJs(`document.getElementById('lv-dossier-btn').click()`);
      await wait(300);
      await page.evalJs(`${button}.click()`);
      await wait(300);
      const now = await page.evalJs(`({ source: !document.querySelector('.lv-drawer').hidden, dossier: !document.getElementById('mod-dossier').hidden, view: Boolean(document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('#${view}')), hash: location.hash })`);
      assert.deepEqual(now, { source: false, dossier: false, view: true, hash }, `${label} at ${width} px`);
      await page.send('Page.close').catch(() => {});
    }
  }
});

test('the focus returns to the button of a diagram, also when the dossier is drawn again', { skip: chromeBin ? false : 'no Chrome found', timeout: 60_000 }, async (t) => {
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  for (const closeFirst of [false, true]) {
    const page = await openCdpPage(chrome.cdpPort, 'about:blank');
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    // The data of the dossier arrive only when the test lets them.
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `const real = window.fetch; window.letIn = null; const gate = new Promise((r) => { window.letIn = r; }); window.fetch = async (...a) => { if (/dossier-[a-z]+\\.json/.test(String(a[0]?.url || a[0]))) await gate; return real(...a); };` });
    await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/#index` });
    const until = async (code) => { for (let i = 0; i < 150; i += 1) { if (await page.evalJs(code).catch(() => false)) return; await wait(100); } assert.fail(`never true: ${code}`); };
    const name = 'PhysProof.Physics.Gravity.ClausiusHorizon';
    await until(`document.querySelectorAll('.vrow').length > 3`);
    await page.evalJs(`(() => { const q = document.querySelector('#q, input[type=search]'); q.value = '${name}'; q.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const row = `[...document.querySelectorAll('.vrow')].find((r) => r.getClientRects().length && r.textContent.replace(/\\u200b/g, '').includes('ClausiusHorizon'))`;
    await until(`Boolean(${row})`);
    await wait(300);
    await page.evalJs(`${row}.click()`);
    await until(`Boolean(document.querySelector('#md-body .md-vis-btn'))`);
    await page.evalJs(`(() => { window.first = document.querySelector('#md-body .md-vis-btn'); first.focus(); first.click(); })()`);
    const close = `[...document.querySelectorAll('.md-vis-m-btn')].find((b) => b.textContent.startsWith('CLOSE')).click()`;
    if (closeFirst) await page.evalJs(close);
    await page.evalJs(`letIn()`);
    await until(`!first.isConnected && Boolean(document.querySelector('#md-body .md-vis-btn'))`);
    if (!closeFirst) await page.evalJs(close);
    await wait(200);
    assert.equal(await page.evalJs(`document.activeElement === document.querySelector('#md-body .md-vis-btn')`), true, closeFirst ? 'closed before the second drawing' : 'closed after the second drawing');
    await page.send('Page.close').catch(() => {});
  }
});
