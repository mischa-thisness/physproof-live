// The keys that the footer and the card under "?" promise, pressed as a real keyboard does it, so that the browser also does its own part.
import assert from 'node:assert/strict';
import test from 'node:test';

import { LIVE } from './helpers/live_messages.mjs';
import { openLive } from './helpers/live_panel.mjs';
import { whoIsAtWork } from '../public/live_stories.js';

const MIN = 60_000;
const CODES = { Enter: 13, Escape: 27, Tab: 9, ' ': 32, ArrowDown: 40, ArrowUp: 38, PageDown: 34, End: 35, ']': 221, '/': 191, '?': 191 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function hands(cdp) {
  const until = async (expression, what) => {
    for (let i = 0; i < 120 && !(await cdp.evalJs(expression)); i++) await sleep(50);
    assert.ok(await cdp.evalJs(expression), what);
  };
  const press = async (key) => {
    const text = key === 'Enter' ? '\r' : key.length === 1 ? key : undefined;
    const code = { key, modifiers: /^[A-Z]$/.test(key) ? 8 : 0, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0) };
    await cdp.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...code });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...code });
    await sleep(150);
  };
  const click = async (element) => {
    const [x, y] = await cdp.evalJs(`(() => { const r = ${element}.getBoundingClientRect(); return [r.x + Math.min(20, r.width / 2), r.y + r.height / 2]; })()`);
    for (const type of ['mousePressed', 'mouseReleased']) await cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await sleep(200);
  };
  return { until, press, click };
}

const KIND = (name) => `[...document.querySelectorAll('#live-bar-main .fbtn')].find((b) => b.textContent === '${name}')`;
const SEEN = `({
  live: !document.getElementById('live-pane').hidden,
  dossier: !document.getElementById('mod-dossier').hidden,
  card: !document.getElementById('shortcuts-pop').hidden,
  row: document.querySelector('#viewport [aria-rowindex][aria-selected="true"]')?.getAttribute('aria-rowindex'),
  view: location.hash,
})`;

test('LIVE in Chrome: the keys move the feed, press the button with the focus and search the feed', async (t) => {
  const cdp = await openLive(t, 1600, 1000);
  if (!cdp) return;
  const { until, press } = hands(cdp);
  const start = await cdp.evalJs(SEEN);
  assert.equal(await cdp.evalJs('document.activeElement.className'), 'ls-list', 'who opens LIVE can use the keys at once');
  for (const key of ['ArrowDown', 'PageDown', ' ', 'End']) {
    // Chrome itself loses a key that comes in the very frame in which the last scroll ends, so wait for that end.
    const before = await cdp.evalJs(`(() => { const list = document.activeElement; window.ended = false; list.addEventListener('scrollend', () => { window.ended = true; }, { once: true }); return list.scrollTop; })()`);
    await press(key);
    await until(`window.ended && document.querySelector('#live-col-main .ls-list').scrollTop > ${before}`, `"${key}" moves the feed down`);
  }
  assert.deepEqual(await cdp.evalJs(SEEN), start, 'the index and its cursor stay as they are');

  await cdp.evalJs(`${KIND('ALL')}.focus()`);
  await press('Enter');
  assert.equal(await cdp.evalJs(`${KIND('ALL')}.getAttribute('aria-pressed')`), 'true', 'Enter presses ALL');
  await cdp.evalJs(`${KIND('RAW')}.focus()`);
  await press(' ');
  assert.equal(await cdp.evalJs(`${KIND('RAW')}.getAttribute('aria-pressed')`), 'true', 'Space presses RAW');
  assert.deepEqual(await cdp.evalJs(SEEN), start, 'and no module opens');
  await press('ArrowDown');
  assert.equal(await cdp.evalJs('document.activeElement.id'), 'live-feed', 'from a button, an arrow goes on to the feed');

  await press('/');
  assert.ok(await cdp.evalJs("Boolean(document.activeElement.closest('#live-bar-main'))"), '/ opens the search of the feed');
  await press('2');
  assert.equal(await cdp.evalJs('document.activeElement.value'), '2', 'a field keeps its keys');
});

test('LIVE in Chrome: ] folds the feed and brings it back, and every key works after a choice from a menu', async (t) => {
  const cdp = await openLive(t, 1600, 1000);
  if (!cdp) return;
  const { until, press, click } = hands(cdp);
  const live = (isOpen) => `document.getElementById('live-pane').hidden === ${!isOpen}`;
  await press(']');
  await until(live(false), '] folds the feed');
  await press(']');
  await until(live(true), '] brings the feed back');

  // The menu keeps its own keys while it is open.
  const row = (await cdp.evalJs(SEEN)).row;
  const sort = "document.getElementById('sort-select')";
  const was = await cdp.evalJs(`${sort}.value`);
  await click(sort);
  await press('ArrowDown');
  await press('Enter');
  assert.notEqual(await cdp.evalJs(`${sort}.value`), was, 'an arrow and Enter choose another order');
  assert.equal((await cdp.evalJs(SEEN)).dossier, false, 'and open no module');
  assert.equal((await cdp.evalJs(SEEN)).row, row, 'and leave the cursor of the index alone');

  await press('?');
  assert.equal((await cdp.evalJs(SEEN)).card, true, '? opens the card after a choice from a menu');
  await press('Escape');
  await press('2');
  await until("location.hash === '#graph'", '2 opens the graph after a choice from a menu');
});

test('index in Chrome: Enter presses the button that Tab led to, and after a click it opens the module under the cursor', async (t) => {
  const cdp = await openLive(t, 1600, 1000, { hash: '', rows: false });
  if (!cdp) return;
  const { until, press, click } = hands(cdp);
  await until("document.querySelectorAll('#viewport [aria-rowindex]').length > 5", 'the index is there');
  await press('Tab');
  await cdp.evalJs("document.getElementById('stack-toggle').focus()");
  await press('Enter');
  const stack = "!document.getElementById('stack-pop').hidden";
  assert.equal(await cdp.evalJs(stack), true, 'Enter opens the stack');
  assert.equal((await cdp.evalJs(SEEN)).dossier, false, 'and no module');
  await press('Escape');
  await press('ArrowDown');
  await press('Enter');
  assert.equal((await cdp.evalJs(SEEN)).dossier, true, 'an arrow goes to the index, where Enter opens the module');
  await press('Escape');

  await click("document.getElementById('tab-index')");
  await press('Enter');
  assert.equal((await cdp.evalJs(SEEN)).dossier, true, 'after a click, Enter belongs to the index');
});

test('views in Chrome: Shift+F maximizes a frame that can be seen, or none', async (t) => {
  const cdp = await openLive(t, 1600, 1000, { hash: '', rows: false });
  if (!cdp) return;
  const { until, press } = hands(cdp);
  for (const [view, found] of [['telemetry', []], ['control', [true]]]) {
    await cdp.evalJs(`location.hash = '${view}'`);
    await until(`document.querySelector('#${view}-view .pp-frame')`, `the frames of ${view}`);
    await press('F');
    assert.deepEqual(await cdp.evalJs(`[...document.querySelectorAll('[data-maximized="true"]')].map((f) => f.getClientRects().length > 0)`), found, view);
  }
});

test('index in Chrome: the command palette has the key of this computer', async (t) => {
  for (const [platform, key] of [['Linux x86_64', 'Ctrl+K'], ['MacIntel', '⌘K']]) {
    const cdp = await openLive(t, 1600, 1000, { hash: '', rows: false, before: `Object.defineProperty(navigator, 'platform', { get: () => '${platform}' });` });
    if (!cdp) return;
    const shown = await cdp.evalJs(`[...document.querySelectorAll('.ftr-keys kbd')].filter((k) => k.getClientRects().length).map((k) => k.textContent)`);
    assert.deepEqual(shown, ['/', key, '0–9', ']', 'V'], platform);
    for (const width of [1440, 1400, 1361]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: false });
      assert.equal(await cdp.evalJs("document.querySelector('.ftr').scrollWidth <= document.querySelector('.ftr').clientWidth"), true, `the footer fits at ${width} px`);
    }
  }
});

test('who is at work: an agent whose last line is at most ten minutes old, and else for how long none came', () => {
  const now = Date.UTC(2027, 0, 1, 7, 20);
  const lines = (steps) => whoIsAtWork(steps, now).agents.map(({ name, text }) => name + text);
  const at = (ms, isNote = false) => ({ ts: now - ms, isNote });
  assert.deepEqual(lines({ Claude: at(42 * MIN, true), Gemini: at(4000) }), ['Gemini at work, last step just now', 'Claude, last note 42 min ago']);
  assert.deepEqual(lines({ Gemini: at(25_000), Claude: at(9 * MIN, true) }), ['Gemini at work, last step 20 s ago', 'Claude at work, last note 9 min ago']);
  assert.deepEqual(lines({ Gemini: at(185 * MIN), Claude: at(3 * 1440 * MIN, true) }), ['Gemini, last step 3 h ago', 'Claude, last note 3 days ago']);
  assert.deepEqual(lines({ Gemini: at(-5000) }), ['Gemini at work, last step just now'], 'a clock that is a little ahead');
  assert.equal(whoIsAtWork({ Gemini: at(10 * MIN) }, now).quietMs, 0);
  assert.equal(whoIsAtWork({ Gemini: at(185 * MIN), Claude: at(42 * MIN, true) }, now).quietMs, 42 * MIN);
  assert.deepEqual(whoIsAtWork({}, now), { agents: [], quietMs: 0 });

  // A build can run for hours without a step or a note of the agent that started it.
  const building = (steps, builders) => { const { agents, quietMs } = whoIsAtWork(steps, now, builders); return [...agents.map(({ name, text }) => name + text), quietMs]; };
  assert.deepEqual(building({ Gemini: at(20 * MIN), Claude: at(25 * MIN, true) }, ['Claude', 'Claude']), ['Claude at work, 2 builds are running, last note 25 min ago', 'Gemini, last step 20 min ago', 0]);
  assert.deepEqual(building({}, ['gemini-4-neon-xhigh']), ['Gemini at work, a build is running', 0]);
  assert.deepEqual(building({ Gemini: at(20 * MIN) }, ['']), ['Gemini, last step 20 min ago', 0], 'nobody knows whose build it is, but it is not quiet');
});

const step = (kind, model, minutes, more = {}) => ({ events: [{ seq: 900_000 - minutes, ts: Date.now() - minutes * MIN, kind, module: '', model, text: 'invoked: read_file', ...more }] });
const WORK = (gemini, claude) => ({
  '?log=live&room=main&kind=tool': step('tool', 'gemini-4-neon-xhigh', gemini),
  '?log=live&room=main&module=note:': step('thinking', 'Claude', claude, { module: 'note:a-branch', text: 'A branch: 1 new commit.' }),
});
const LINE = "document.querySelector('#live-col-main .ls-now')";

test('LIVE in Chrome: TOP says who is at work, for how long it has been quiet, and leads to ALL', async (t) => {
  const { build } = LIVE['?message=main'];
  const atWork = { ...build.recent_runs[0], run_id: 'run-one', status: 'running', started_at: Date.now() - 14 * MIN, updated_at: Date.now(), finished_at: 0 };
  const BUILDING = {
    build: { ...build, recent_runs: [atWork, ...build.recent_runs] },
    events: [{ seq: 950_000, ts: Date.now() - MIN, kind: 'lean', module: 'PhysProof.All', model: 'Claude', text: 'A line of the build.', run_id: 'run-one' }],
  };
  for (const [width, answers, said, more = {}] of [
    [1600, WORK(2, 42), 'Gemini at work, last step 2 min ago Claude, last note 42 min ago ALL'],
    [390, WORK(200, 42), 'Quiet for 42 min: Claude, last note 42 min ago Gemini, last step 3 h ago ALL'],
    [1600, {}, 'No agent among the latest lines. ALL'],
    [1600, { '?log=live&room=main&kind=tool': null }, 'The last steps of the agents could not be loaded. ALL'],
    [390, WORK(200, 42), 'Claude at work, a build is running, last note 42 min ago Gemini, last step 3 h ago ALL', BUILDING],
  ]) {
    const main = { ...LIVE['?message=main'], events: [], ...more };
    const cdp = await openLive(t, width, 900, { answers: { '?message=main': main, ...answers } });
    if (!cdp) return;
    const { until, press } = hands(cdp);
    await until(`[...${LINE}.children].map((n) => n.textContent).join(' ') === ${JSON.stringify(said)}`, said);
    assert.equal(await cdp.evalJs(`${LINE}.scrollWidth <= ${LINE}.clientWidth`), true, 'the line fits');
    await cdp.evalJs(`${LINE}.focus()`);
    await press('Enter');
    assert.equal(await cdp.evalJs(`${KIND('ALL')}.getAttribute('aria-pressed')`), 'true', 'it leads to ALL');
    assert.equal(await cdp.evalJs(`${LINE}.hidden`), true, 'where the steps themselves stand');
    assert.equal(await cdp.evalJs('document.activeElement.className'), 'ls-list', 'and the keys go on in the list');
  }
});
