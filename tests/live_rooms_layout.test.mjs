import assert from 'node:assert/strict';
import test from 'node:test';

import { LIVE } from './helpers/live_messages.mjs';
import { late, openLive, openRooms, ROOMS } from './helpers/live_panel.mjs';

test('LIVE on a phone in Chrome: with any choice of rooms, each one has the full width and room for its rows', async (t) => {
  const cdp = await openLive(t, 390, 844);
  if (!cdp) return;
  for (let choice = 1; choice < 1 << ROOMS.length; choice++) {
    const rooms = ROOMS.filter((_, i) => choice & (1 << i));
    const boxes = await cdp.evalJs(openRooms(rooms));
    assert.deepEqual(boxes.map((b) => b.room), rooms);
    for (const b of boxes) {
      assert.ok(b.left === 0 && b.width === b.streams, `full width: ${JSON.stringify(b)} of ${rooms}`);
      assert.ok(b.height >= (['main', 'telemetry'].includes(b.room) ? 420 : 280), `high enough: ${JSON.stringify(b)} of ${rooms}`);
    }
  }
  // A room that is opened last, below the others, is brought into sight.
  await cdp.evalJs(openRooms(ROOMS.slice(0, 4)));
  await cdp.evalJs(openRooms(ROOMS));
  const seen = await cdp.evalJs(`(() => {
    const [room, streams] = ['live-col-telemetry', 'live-streams'].map((id) => document.getElementById(id).getBoundingClientRect());
    return Math.round(Math.min(room.bottom, streams.bottom) - Math.max(room.top, streams.top));
  })()`);
  assert.ok(seen >= 300, `${seen} px of the new room are in sight`);
});

// Each part of the panel depends on answers that come in any order.
const ORDERS = {
  'the first message comes before the list of builds': { 'log=builds': 1500 },
  'the list of builds comes before the first message': { 'message=main': 1500 },
  'both are late': { 'log=builds': 1500, 'message=main': 1200 },
  'the other rooms answer last': { 'message=lean-os': 1200, 'message=soc': 1500 },
};
for (const [name, width, height] of [['a phone', 390, 844], ['a wide window', 1440, 900]]) {
  for (const [order, waits] of Object.entries(ORDERS)) {
    test(`LIVE on ${name} in Chrome: nothing on the panel moves while it loads, when ${order}`, async (t) => {
      const cdp = await openLive(t, width, height, { before: late(waits), answers: { '?message=lean-os': LIVE['?message=main'] } });
      if (!cdp) return;
      await new Promise((r) => setTimeout(r, 700));
      assert.deepEqual(await cdp.evalJs('window.__moves'), []);
    });
  }
}

test('LIVE in Chrome: the visits get at least as much room as the first feed, alone all of it', async (t) => {
  const cdp = await openLive(t, 1994, 1100);
  if (!cdp) return;
  for (const rooms of [['main', 'telemetry'], ['main', 'soc', 'telemetry']]) {
    const boxes = await cdp.evalJs(openRooms(rooms));
    assert.ok(boxes.at(-1).width >= boxes[0].width - 1, JSON.stringify(boxes));
  }
  const [alone] = await cdp.evalJs(openRooms(['telemetry']));
  assert.equal(alone.width, alone.streams);
});

test('LIVE in Chrome: without an answer about the machines the panel is there too, also with one room only', async (t) => {
  const none = { '?message=main': null, '?log=builds&room=main': null };
  for (const hash of ['#live', '#live-soc']) {
    const cdp = await openLive(t, 390, 844, { answers: none, hash, rows: false });
    if (!cdp) return;
    assert.ok(await cdp.evalJs('performance.now() < 5000'), `${hash}: long before the last resort`);
  }
});

test('LIVE in Chrome: the title of the event rate names the newest event of each open room, also of one whose messages come late', async (t) => {
  const cdp = await openLive(t, 1280, 844, { before: late({ 'message=soc': 3000 }) });
  if (!cdp) return;
  await cdp.evalJs(openRooms(['main', 'lean-os', 'soc']));
  const title = "document.getElementById('live-rate').title";
  for (let i = 0; i < 120 && !(await cdp.evalJs("window.__received?.has('soc')")); i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 500));
  assert.match(await cdp.evalJs(title), /^Active event rate · #\d+\/\d+\/\d+\/—\/—$/); // LAB and TELEMETRY are closed
});

test('LIVE in Chrome: the titles, charts, filters and lists of all open feeds stand at the same height', async (t) => {
  const cdp = await openLive(t, 1994, 1100);
  if (!cdp) return;
  for (const rooms of [ROOMS, ['main', 'telemetry'], ['main', 'soc', 'telemetry']]) {
    await cdp.evalJs(openRooms(rooms));
    const zones = await cdp.evalJs(`['.live-col-hdr', '.live-col-top', '.live-col-bar', '.live-col-body', '.live-col-ftr'].map((zone) =>
      [...document.querySelectorAll('.live-col:not([hidden]) > ' + zone)].map((el) => Math.round(el.getBoundingClientRect().top)))`);
    for (const tops of zones) assert.deepEqual(tops, rooms.map(() => tops[0]), `${rooms}: ${JSON.stringify(zones)}`);
    assert.deepEqual(zones.map(([top]) => top), zones.map(([top]) => top).sort((a, b) => a - b), 'title, chart, filters, list, foot');
  }
});

test('LIVE in Chrome: a filter and a search change only their own feed', async (t) => {
  const cdp = await openLive(t, 1994, 1100, { answers: { '?message=soc': LIVE['?message=main'] } });
  if (!cdp) return;
  await cdp.evalJs(openRooms(['main', 'soc', 'telemetry']));
  const chosen = () => cdp.evalJs(`['main', 'soc', 'telemetry'].map((room) => {
    const col = document.getElementById('live-col-' + room);
    return [col.querySelector('.fbtn.active').textContent, col.querySelector('.live-stories').hidden, col.querySelector('.live-search-bar').hidden, col.querySelector('.log-search-in').value];
  })`);
  const untouched = ['TOP', false, true, ''];
  const visits = ['ALL', ...untouched.slice(1)];
  assert.deepEqual(await chosen(), [untouched, untouched, visits]);
  await cdp.evalJs(`document.querySelector('#live-bar-soc [data-lf-cat="raw"]').click()`);
  assert.deepEqual(await chosen(), [untouched, ['RAW', true, true, ''], visits]);
  await cdp.evalJs(`(() => {
    const bar = document.getElementById('live-bar-main');
    bar.querySelector('.lf-search-btn').click();
    Object.assign(bar.querySelector('input'), { value: 'zqxjv' }).dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  assert.deepEqual(await chosen(), [['TOP', false, false, 'zqxjv'], ['RAW', true, true, ''], visits]);
  assert.equal(await cdp.evalJs(`document.querySelectorAll('#live-col-main .ls-row').length`), 0);
});

for (const file of ['live_intel.css', 'live_panel.css']) {
  test(`LIVE in Chrome: the panel is there, only plainer, when ${file} can not be loaded`, async (t) => {
    const cdp = await openLive(t, 390, 844, { answers: { [`/${file}`]: null } });
    if (!cdp) return;
    const hidden = await cdp.evalJs(`['.live-hdr', '#live-close', '#live-machines', '#live-bar-main', '#live-col-main'].filter((part) => {
      const el = document.querySelector('#live-pane ' + part) ?? document.querySelector(part);
      return getComputedStyle(el).visibility !== 'visible' || !el.getBoundingClientRect().height;
    })`);
    assert.deepEqual(hidden, []);
  });
}

test('LIVE in Chrome: one line folds the graphs of the builds away, says how they stand, and the browser remembers it', async (t) => {
  const cdp = await openLive(t, 1440, 900, { hash: '#live-physproof' });
  if (!cdp) return;
  const state = () => cdp.evalJs(`(() => {
    const line = document.querySelector('#live-machines .lm-fleet');
    return { open: line.getAttribute('aria-expanded'), cards: document.querySelectorAll('#live-machines .lm-row').length, height: document.getElementById('live-machines').offsetHeight, text: line.textContent, inside: line.scrollWidth <= line.clientWidth };
  })()`);
  const before = await state();
  assert.ok(before.open === 'true' && before.cards > 0 && before.height > 60, JSON.stringify(before));
  await cdp.evalJs(`document.querySelector('#live-machines .lm-fleet').click()`);
  const folded = await state();
  assert.ok(folded.open === 'false' && folded.cards === 0 && folded.height < 30 && folded.inside, JSON.stringify(folded));
  assert.match(folded.text, /^0 runs · last: PhysProof\.All · completed · /);
  await cdp.send('Page.reload');
  await new Promise((r) => setTimeout(r, 1000));
  for (let i = 0; i < 100 && !(await cdp.evalJs(`Boolean(document.querySelector('#live-machines .lm-fleet'))`)); i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal((await state()).cards, 0, 'after a reload too');
  await cdp.evalJs(`document.querySelector('#live-machines .lm-fleet').click()`);
  assert.equal((await state()).cards, before.cards);
});

test('the start page in Chrome: the index with the PhysProof feed beside it, which leaves with the index, and stays closed once it was closed', async (t) => {
  const cdp = await openLive(t, 1440, 900, { hash: '' });
  if (!cdp) return;
  const seen = () => cdp.evalJs(`({
    address: location.pathname + location.hash, index: document.getElementById('index-pane').checkVisibility(), rooms: ${JSON.stringify(ROOMS)}.filter((room) => document.getElementById('live-col-' + room).checkVisibility()),
    others: ['graph', 'journal', 'riscv', 'soc', 'control', 'lab', 'engine', 'telemetry'].filter((view) => document.getElementById(view + '-view').checkVisibility()), pressed: document.getElementById('live-toggle').getAttribute('aria-pressed'),
  })`);
  const click = (id) => cdp.evalJs(`document.getElementById('${id}').click()`);
  const home = { address: '/', index: true, rooms: ['main'], others: [], pressed: 'true' };
  assert.deepEqual(await seen(), home);
  await click('tab-journal');
  assert.deepEqual(await seen(), { address: '/#journal', index: false, rooms: [], others: ['journal'], pressed: 'false' });
  await click('tab-index');
  assert.deepEqual(await seen(), home);
  await click('live-close');
  await click('tab-journal');
  await click('tab-index');
  assert.deepEqual(await seen(), { ...home, rooms: [], pressed: 'false' });
  await click('live-toggle');
  assert.deepEqual(await seen(), { ...home, address: '/#live' }, 'LIVE opens this one feed too');
});
