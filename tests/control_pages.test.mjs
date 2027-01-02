import assert from 'node:assert/strict';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const HISTORY = '?log=live&room=lab&format=json&module=watch:swing';
const now = Math.floor(Date.now() / 1000);

/** A line of the training, as the feed keeps it. */
const line = (kind, n, more = {}) => ({
  text: `[WATCH|swing|${kind}] ${JSON.stringify({ v: 1, run: 'swing-train-07', n, t: now - 60 + n, plan: '1a2b3c4', part: 'training seed 1', done: n, of: 50, ...more })}`,
});
const swing = { path: [[0, 3.14, 0, 0.4], [0.2, 2.9, -1.1, -0.4], [0.4, 2.5, -1.6, 0.4]], curve_sim: [[0, 10], [1, 60]], curve_sure: [[0, 0], [1, 20]] };

// Sockets that the test can speak through.
const SOCKETS = `window.__sockets = []; window.WebSocket = class extends EventTarget {
  constructor(url) { super(); this.url = String(url); window.__sockets.push(this); setTimeout(() => this.dispatchEvent(new Event('open')), 0); }
  send() {} close() { this.closed = true; }
};`;
const says = (event) => `window.__sockets.filter((s) => !s.closed && s.url.includes('room=lab')).map((s) => s.dispatchEvent(new MessageEvent('message', { data: ${JSON.stringify(JSON.stringify({ events: [event] }))} }))).length`;

const SHOWN = `['controllers', 'training'].filter((p) => document.getElementById('ctrl-page-' + p).checkVisibility()).join()`;
const TAB = `document.querySelector('.ctrl-pages [aria-current="page"]').id`;
const TRAINING_SHOWN = `${SHOWN} === 'training' && document.getElementById('ctrl-train-panels')?.hidden === false`;
const CONTROLLERS_SHOWN = `${SHOWN} === 'controllers' && document.querySelector('.ctrl-proof-title')`;
const STEPS = `document.getElementById('ctrl-hud-step').textContent`;

async function open(t, hash, { events = [line('state', 1, { series: swing })], width = 1440, live = {} } = {}) {
  const answers = { [HISTORY]: { events }, ...live };
  const { srv, port, requests } = await startStaticServer(answers);
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(findChromeBinary());
  t.after(() => chrome.shutdown());
  const page = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => page.close());
  await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 700 });
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: SOCKETS });
  await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/${hash}` });
  const js = (expression) => page.evalJs(expression);
  const until = async (what, expression) => {
    const deadline = Date.now() + 20_000;
    while (!(await js(`Boolean(${expression})`).catch(() => false))) {
      assert.ok(Date.now() < deadline, `never true: ${what}`);
      await new Promise((r) => setTimeout(r, 40));
    }
  };
  return { js, until, answers, loaded: (name) => requests.some((r) => r.pathname === `/${name}`) };
}

const noChrome = !findChromeBinary();

test('a link to the training opens it, and loads nothing of the controllers', { skip: noChrome }, async (t) => {
  const { js, until, loaded } = await open(t, '#control/training');
  await until('the training is shown with its run', TRAINING_SHOWN);
  assert.equal(await js('location.hash'), '#control/training');
  assert.equal(await js(TAB), 'ctrl-tab-training');
  assert.match(await js(`document.getElementById('ctrl-train-run-bar').textContent`), /swing-train-07 · RUNNING · UNFINISHED/);
  for (const name of ['control_ui.js', 'control.wasm', 'kernel_ui.js', 'control-cert.json']) assert.ok(!loaded(name), name);

  await js(`document.getElementById('ctrl-tab-controllers').click()`);
  await until('the controllers are shown', CONTROLLERS_SHOWN);
  assert.equal(await js('location.hash'), '#control');
});

test('the controllers stand alone, and the training goes on behind them', { skip: noChrome }, async (t) => {
  const { js, until } = await open(t, '#control', { events: [] });
  await until('the controllers are shown', CONTROLLERS_SHOWN);
  assert.equal(await js(`document.getElementById('ctrl-page-controllers').contains(document.getElementById('ctrl-train-sec'))`), false);
  await until('the training listens', `window.__sockets.some((s) => !s.closed && s.url.includes('room=lab'))`);
  const running = `document.getElementById('ctrl-tab-training-run')`;
  assert.equal(await js(`${running}.hidden`), true, 'nothing runs yet');

  // Both pictures of the controllers are folded. That rests their simulation, and the training still hears every line.
  await until('the frames are there', `document.querySelectorAll('#control-view .pp-frame').length === 6`);
  await js(`for (const f of ['ctrl-phase', 'ctrl-osc']) document.querySelector('[data-frame="' + f + '"] > .tel-sec-hdr').click()`);
  assert.equal(await js(says(line('state', 1, { series: swing }))), 1, 'one socket for the training');
  await until('its tab says that something is running', `${running}.checkVisibility() && ${running}.textContent === 'RUNNING · UNFINISHED'`);
  const at = await js(STEPS);
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(await js(STEPS), at, 'the simulation rests');
  await js(`for (const f of ['ctrl-phase', 'ctrl-osc']) document.querySelector('[data-frame="' + f + '"] > .tel-sec-hdr').click()`);
  await until('the simulation goes on', `${STEPS} !== ${JSON.stringify(at)}`);

  await js(`document.getElementById('ctrl-tab-training').click()`);
  await until('the training is shown with the run that began behind the controllers', TRAINING_SHOWN);
  await js(says(line('tick', 2, { part: 'training seed 2' })));
  await until('the next line is shown', `document.getElementById('ctrl-train-run-bar').textContent.includes('training seed 2')`);
  const then = await js(STEPS);
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(await js(STEPS), then, 'the controllers rest behind the training');

  await js(says(line('end', 3, { status: 'done' })));
  await until('the end is shown', `document.getElementById('ctrl-train-standing').textContent === 'RUN ENDED · NOT JUDGED HERE'`);
  assert.equal(await js(`${running}.hidden`), true, 'the tab no longer says that something is running');
});

test('the address, Back, the tab CONTROL and links from other views lead to the right page', { skip: noChrome }, async (t) => {
  const { js, until } = await open(t, '#control');
  await until('the controllers are shown', CONTROLLERS_SHOWN);
  await js(`document.getElementById('control-view').scrollTop = 300`);
  await js(`document.getElementById('ctrl-tab-training').click()`);
  await until('the training is shown', TRAINING_SHOWN);
  assert.equal(await js(`document.getElementById('control-view').scrollTop`), 0);
  await js('history.back()');
  await until('Back leads to the controllers', CONTROLLERS_SHOWN);
  assert.equal(await js('location.hash'), '#control');
  assert.equal(await js(`document.getElementById('control-view').scrollTop`), 300);
  await js('history.forward()');
  await until('Forward leads to the training', TRAINING_SHOWN);

  await js(`document.getElementById('tab-index').click()`);
  assert.equal(await js('location.pathname + location.hash'), '/');
  await until('nothing of CONTROL listens behind another view', `window.__sockets.filter((s) => s.url.includes('room=lab')).every((s) => s.closed)`);
  await js(`document.getElementById('tab-control').click()`);
  await until('the tab leads back to the training', TRAINING_SHOWN);
  assert.equal(await js('location.hash'), '#control/training');

  await js(`location.hash = '#engine'`);
  await until('ENGINE names the training', `document.querySelector('.eg-r9-job a[href="#control/training"]')`);
  await js(`document.querySelector('.eg-moved a[href="#control"]').click()`);
  await until('a link to the controllers leads there', CONTROLLERS_SHOWN);
  await js(`location.hash = '#engine'`);
  await until('ENGINE is shown', `document.getElementById('engine-view').checkVisibility()`);
  await js(`document.querySelector('.eg-r9-job a[href="#control/training"]').click()`);
  await until('the link of the job leads to the training', TRAINING_SHOWN);

  await js(`location.hash = '#control/no-such-page'`);
  await until('an unknown page leads to the controllers', CONTROLLERS_SHOWN);
});

test('on a phone: nothing sticks out, and the training is still there after LIVE', { skip: noChrome }, async (t) => {
  const { js, until } = await open(t, '#control/training', { width: 390 });
  await until('the training is shown', TRAINING_SHOWN);
  await until('the tab says that something is running', `document.getElementById('ctrl-tab-training-run').checkVisibility()`);
  const fits = `document.documentElement.scrollWidth <= innerWidth && document.getElementById('control-view').scrollWidth <= innerWidth`;
  assert.equal(await js(fits), true);
  await js(`location.hash = '#live'`);
  await until('LIVE covers the page', `document.getElementById('live-pane').checkVisibility()`);
  await js('history.back()');
  await until('Back closes LIVE', `!document.getElementById('live-pane').checkVisibility()`);
  await until('the training is back', TRAINING_SHOWN);
  assert.equal(await js(TAB), 'ctrl-tab-training');
  await js(`document.getElementById('ctrl-tab-controllers').click()`);
  await until('the controllers are shown', CONTROLLERS_SHOWN);
  assert.equal(await js(fits), true);
});

test('a page that cannot be loaded says so, and the other one works', { skip: noChrome }, async (t) => {
  const { js, until } = await open(t, '#control/training', { live: { '/control_train.js': null } });
  await until('the training says what failed', `document.getElementById('ctrl-page-training').textContent.startsWith('TRAINING ERR: ') && ${SHOWN} === 'training'`);
  await js(`document.getElementById('ctrl-tab-controllers').click()`);
  await until('the controllers are shown', CONTROLLERS_SHOWN);
});
