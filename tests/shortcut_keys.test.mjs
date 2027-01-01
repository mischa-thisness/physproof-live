// Verifies that all keyboard shortcut functionality and header number hints are removed, while reading size and LIVE "who is at work" stay working.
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
  const press = async (key, modifiers = 0) => {
    const text = key === 'Enter' ? '\r' : !modifiers && key.length === 1 ? key : undefined;
    const effMod = modifiers || (/^[A-Z]$/.test(key) ? 8 : 0);
    const code = { key, modifiers: effMod, windowsVirtualKeyCode: CODES[key] ?? key.toUpperCase().charCodeAt(0) };
    await cdp.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', text, ...code });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...code });
    await sleep(80);
  };
  return { until, press };
}

const KIND = (name) => `[...document.querySelectorAll('#live-bar-main .fbtn')].find((b) => b.textContent === '${name}')`;
const SEEN = `({
  live: !document.getElementById('live-pane').hidden,
  dossier: !document.getElementById('mod-dossier').hidden,
  verify: !document.getElementById('kernel-drawer').hidden,
  stack: !document.getElementById('stack-pop').hidden,
  agents: !document.getElementById('agents-pop').hidden,
  prov: !document.getElementById('prov-pop').hidden,
  palette: Boolean(document.getElementById('cmd-palette') && !document.getElementById('cmd-palette').hidden),
  view: location.hash,
  focused: document.activeElement?.id || '',
})`;

test('index in Chrome: no header number hints, no footer shortcuts, and no shortcut keys fire', async (t) => {
  const cdp = await openLive(t, 1600, 1000, { hash: '', rows: false });
  if (!cdp) return;
  const { until, press } = hands(cdp);
  await until("document.querySelectorAll('#viewport [aria-rowindex]').length > 5", 'the index is there');

  const chromeUi = await cdp.evalJs(`(() => {
    const ftr = document.querySelector('.ftr');
    const fl = document.querySelector('.ftr-left')?.getBoundingClientRect();
    const fr = document.querySelector('.ftr-right')?.getBoundingClientRect();
    return {
      navHints: document.querySelectorAll('header .nav-k').length,
      footerKeys: document.querySelectorAll('.ftr-keys, #shortcuts-btn, #shortcuts-pop, footer kbd').length,
      footerFits: ftr.scrollWidth <= ftr.clientWidth,
      footerBalanced: Boolean(fl && fr && fl.left < 24 && fr.right > ftr.clientWidth - 24 && fl.right < fr.left),
    };
  })()`);
  assert.deepEqual(chromeUi, { navHints: 0, footerKeys: 0, footerFits: true, footerBalanced: true });

  // Single-row header down to 1024px, clean 2-row wrap at <=1023px, zero horizontal overflow in header or footer across laptop/tablet widths.
  for (const [w, expectSingleRow] of [[1200, true], [1150, true], [1024, true], [960, false], [768, false]]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: false });
    await sleep(60);
    const lay = await cdp.evalJs(`(() => {
      const ht = document.querySelector('.hdr-top');
      const ftr = document.querySelector('.ftr');
      return {
        hdrH: Math.round(ht.getBoundingClientRect().height),
        hdrFits: ht.scrollWidth <= ht.clientWidth,
        ftrFits: ftr.scrollWidth <= ftr.clientWidth,
      };
    })()`);
    assert.equal(lay.hdrFits, true, `header fits at ${w}px`);
    assert.equal(lay.ftrFits, true, `footer fits at ${w}px`);
    assert.equal(lay.hdrH <= 72, expectSingleRow, `header single-row=${expectSingleRow} at ${w}px (got ${lay.hdrH}px)`);
  }
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
  await sleep(60);

  const start = await cdp.evalJs(SEEN);
  for (const key of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'g', 'j', 'e', 'c', 'o', 'r', 's', 'l', 't', 'n', 'v', 'b', 'a', '?', '/', ']', 'F', 'H', ' ', 'Enter']) {
    await press(key);
  }
  await press('k', 2); // Ctrl+K
  await press('k', 4); // Meta+K
  await press('f', 2); // Ctrl+F
  assert.deepEqual(await cdp.evalJs(SEEN), start, 'no shortcut key opens a view, drawer, popover, palette, or search input');

  // Reading size toggle lives inside the PHYSPROOF provenance popover and works by click.
  await cdp.evalJs("document.getElementById('prov-toggle').click()");
  await until("!document.getElementById('prov-pop').hidden", 'provenance popover opens');
  assert.equal(await cdp.evalJs("document.getElementById('reading-size-toggle')?.getAttribute('aria-pressed')"), 'false');
  await cdp.evalJs("document.getElementById('reading-size-toggle').click()");
  assert.equal(await cdp.evalJs("document.documentElement.classList.contains('read-lg')"), true, 'reading size toggles on');
  await cdp.evalJs("document.getElementById('reading-size-toggle').click()");
  assert.equal(await cdp.evalJs("document.documentElement.classList.contains('read-lg')"), false, 'reading size toggles off');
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
