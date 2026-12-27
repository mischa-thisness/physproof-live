import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';

// The page and the sockets that live_reconnect_gap.test.mjs imitates, without its tests.
const harnessSrc = fs.readFileSync(new URL('live_reconnect_gap.test.mjs', import.meta.url), 'utf8').split("\ntest('")[0];
const { installLiveTestHarness, makeMockCtx, makeEvent, waitFor } = await import(
  `data:text/javascript,${encodeURIComponent(`${harnessSrc}\nexport { installLiveTestHarness, makeMockCtx, makeEvent, waitFor };`)}`
);
// The build deck is replaced by one that keeps what it is given.
registerHooks({
  resolve: (spec, context, next) => (spec.startsWith('/build_telemetry_ui.js')
    ? { shortCircuit: true, url: 'data:text/javascript,export const createBuildTelemetryDeck = (d) => globalThis.l14Deck(d)' }
    : next(spec, context)),
});
const { createLiveUi } = await import('../public/live_ui.js');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** The live panel on an imitated page. */
async function withPanel(run, { answer = async () => ({ ok: true, status: 200, json: async () => ({}) }) } = {}) {
  const p = { sockets: [], stores: [], onResize: [], created: [], latest: null };
  const harness = installLiveTestHarness({ fetchImpl: (url) => answer(String(url)), onWsCreated: (ws) => p.sockets.push(ws) });
  window.addEventListener = (type, fn) => { if (type === 'resize') p.onResize.push(fn); };
  const { createElement } = document;
  document.createElement = (tag) => {
    const node = createElement(tag);
    p.created.push(node);
    return node;
  };
  const now = performance.now.bind(performance);
  p.skip = (ms) => { performance.now = () => now() + ms; };
  p.el = harness.getEl;
  p.ctx = Object.assign(makeMockCtx(harness, p.stores), { getLatestBuild: () => p.latest, setLatestBuild: (b) => { p.latest = b; } });
  try {
    p.ui = createLiveUi(p.ctx);
    p.room = (name) => p.sockets.filter((s) => s.url.includes(`room=${name}`));
    await run(p);
  } finally {
    p.ctx.livePaneEl.hidden = true;
    p.ui?.syncLiveConnections();
    p.skip(60_000);
    await pause(1200); // the timer of the event rate ends
    delete performance.now;
    harness.restore();
  }
}
const hello = (events) => ({ type: 'hello', session: { active: true, first_seq: 1, total_events: events.length }, events });

test('resizing the window does not make an old run the latest build', () => withPanel(async (p) => {
  await loadDeck(p);
  p.ctx.livePaneEl.hidden = true; // #telemetry without the panel
  const build = (id) => ({ run_id: id, status: 'running', samples: [{ ts: 1 }, { ts: 2 }], modules: [], recent_runs: [] });
  p.ui.renderBuildTelemetry(build('new'));
  p.ctx.buildSnapshotsByRunId.set('old', build('old'));
  await p.ui.selectBuildRun('old');
  assert.equal(p.latest.run_id, 'new');
  for (const fn of p.onResize) fn();
  await pause(20);
  assert.equal(p.latest.run_id, 'new');
}));

test('a search belongs to its own feed: another one that opens later shows everything', () => withPanel(async (p) => {
  for (const room of ['main', 'lab']) p.ui.setFeedFilter(room, 'RAW');
  p.ui.setLiveMode('main');
  const [, , field] = p.el('live-bar-main').children;
  const [input] = field.children;
  input.value = 'foo';
  input.dispatchEvent({ type: 'input' });
  /** What this room asks its store for, once its first message is here. */
  const askedIn = async (room, nth) => {
    p.ui.setLiveMode(room);
    await waitFor(() => p.stores.length === nth);
    const store = p.stores[nth - 1];
    const queries = [];
    const { filterV2 } = store;
    store.filterV2 = function (q, ...rest) { queries.push(q); return filterV2.call(this, q, ...rest); };
    p.room(room)[0]._open();
    p.room(room)[0]._receive(hello([makeEvent(1)]));
    await waitFor(() => queries.length > 0);
    return [...new Set(queries)];
  };
  assert.deepEqual(await askedIn('main', 1), ['foo']);
  assert.deepEqual(await askedIn('lab', 2), ['']);
}));

test('the late end of a closed socket does not disturb the one that replaced it', () => withPanel(async (p) => {
  p.ui.setLiveMode('main');
  const [old] = p.room('main');
  old._open();
  const end = old.close.bind(old);
  old.close = () => { old.readyState = WebSocket.CLOSING; };
  p.ui.setLiveMode('lab');
  p.ui.setLiveMode('main');
  assert.equal(p.room('main').length, 2);
  p.room('main')[1]._open();
  end();
  const words = p.el('live-status-main').children.map((c) => c.textContent);
  assert.ok(!words.includes('RECONNECTING'), words.join(' '));
  await pause(1100);
  assert.equal(p.room('main').length, 2);
  // The end of the socket in use still brings a new one.
  p.room('main')[1].close();
  await waitFor(() => p.room('main').length === 3);
}));

test('the event rate is per second, and falls when nothing comes any more', () => withPanel(async (p) => {
  p.ui.setLiveMode('main');
  p.room('main')[0]._open();
  p.room('main')[0]._receive({ type: 'batch', events: [makeEvent(1)] });
  await waitFor(() => p.el('live-rate-main').textContent === '0.1 ev/s');
  p.room('main')[0]._receive({ type: 'batch', events: Array.from({ length: 29 }, (_, i) => makeEvent(i + 2)) });
  await waitFor(() => p.el('live-rate-main').textContent === '3 ev/s');
  assert.equal(p.el('live-rate').textContent, '3 ev/s');
  p.skip(11_000);
  await waitFor(() => p.el('live-rate-main').textContent === '');
  assert.equal(p.el('live-rate').textContent, '0 ev/s');
}));

test('scrolling within the same rows does not draw them again', () => withPanel(async (p) => {
  p.ui.setFeedFilter('main', 'RAW');
  p.ui.setLiveMode('main');
  p.room('main')[0]._open();
  p.room('main')[0]._receive(hello([makeEvent(1), makeEvent(2)]));
  const rows = p.created.filter((n) => n.className === 'vlog-window')[0]; // the first room is MAIN
  await waitFor(() => rows.children.length > 0);
  await pause(100);
  let drawn = 0;
  const { replaceChildren } = rows;
  rows.replaceChildren = (...nodes) => { drawn++; replaceChildren(...nodes); };
  p.el('live-feed').scrollTop = 1;
  p.el('live-feed').dispatchEvent({ type: 'scroll' });
  await pause(30);
  assert.equal(drawn, 0);
  // Coming back to the panel draws them again.
  p.ui.refreshAllRooms();
  await waitFor(() => drawn > 0);
}));

/** Loads the replaced build deck and gives what it was handed. */
async function loadDeck(p) {
  const got = { errors: [] };
  const nothing = () => {};
  globalThis.l14Deck = (d) => {
    got.d = d;
    return { syncBuildInstanceTabs: nothing, syncBuildRunSelector: nothing, syncBuildFleetStack: nothing, renderTelemetryDeckBody: nothing, invalidateStackSig: nothing, setFetchError: (...args) => got.errors.push(args) };
  };
  p.ctx.getCurrentMode = () => 'telemetry';
  p.ui.ensureTelemetryBuildLoaded();
  await waitFor(() => got.d);
  await pause(5);
  return got;
}

test('a run that cannot be loaded says so, but not once another run is chosen', async () => {
  let reply = { ok: false, status: 404, json: async () => ({}) };
  await withPanel(async (p) => {
    const deck = await loadDeck(p);
    await p.ui.selectBuildRun('gone');
    reply = { ok: true, status: 200, json: async () => ({ build: null }) };
    await p.ui.selectBuildRun('empty');
    assert.deepEqual(deck.errors, [['gone', 'HTTP 404'], ['empty', 'no such run']]);
    await Promise.all([p.ui.selectBuildRun('first'), p.ui.selectBuildRun('second')]);
    assert.deepEqual(deck.errors.slice(2), [['second', 'no such run']]);
  }, { answer: async () => reply });
});

test('run lengths never end in 60 seconds', () => withPanel(async (p) => {
  const { d } = await loadDeck(p);
  assert.deepEqual([59.9, 59.97, 119.7, 125, 3599.8].map(d.fmtDurationS), ['59.9s', '1m 00s', '2m 00s', '2m 05s', '1h 00m']);
}));

test('a chart leaves a gap where the samples are missing, also when it has more samples than columns', () => withPanel(async (p) => {
  const { d } = await loadDeck(p);
  const n = 1000;
  const heights = (valueAt) => {
    const ys = [];
    const pen = new Proxy({}, {
      get: (_, key) => (key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : key === 'lineTo' ? (x, y) => ys.push(y) : () => {}),
      set: () => true,
    });
    const canvas = { clientWidth: 200, clientHeight: 32, width: 200, height: 32, getContext: () => pen };
    d.drawSparkline(canvas, [{ color: '#fff', vals: Array.from({ length: n }, (_, i) => valueAt(i)) }], 10, false, { timestamps: Array.from({ length: n }, (_, i) => 1000 + i) });
    return ys.slice(3); // without the grid
  };
  const missing = heights(() => NaN);
  assert.ok(missing.length > 100);
  assert.equal(missing.filter((y) => y === 29).length, 0, 'no line at 0');
  const half = heights((i) => (i < 500 ? NaN : 5));
  assert.equal(half.filter((y) => y === 29).length, 0);
  assert.ok(half.filter((y) => y === 16).length > 50);
  assert.ok(heights(() => 0).filter((y) => y === 29).length > 100, 'a measured 0 stays on the floor');
}));
