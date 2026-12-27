import assert from 'node:assert/strict';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { FAKE_SOCKETS, LIVE } from './helpers/live_messages.mjs';
import { startStaticServer } from './helpers/static_server.mjs';
import { binsOfDay } from '../public/live_stories.js';

const ROOMS = ['main', 'lean-os', 'soc', 'lab', 'telemetry'];

/** Runs in the page before its own scripts: writes down every move of a part of the LIVE panel. */
const WATCH_MOVES = `(() => {
  window.__moves = [];
  new PerformanceObserver((list) => {
    for (const shift of list.getEntries()) for (const { node, previousRect: a, currentRect: b } of shift.sources) {
      const part = node?.closest ? node : node?.parentElement;
      if (part?.closest('#live-pane')) window.__moves.push([part.id || String(part.className), a.x, a.y, a.width, a.height, 'to', b.x, b.y, b.width, b.height].join(' '));
    }
  }).observe({ type: 'layout-shift', buffered: true });
})()`;
/** Runs in the page before its own scripts, before FAKE_SOCKETS: these answers come this many ms late. */
const late = (ms) => `(() => {
  const waits = ${JSON.stringify(ms)}, real = window.fetch;
  window.fetch = async (url, ...rest) => {
    const wait = Object.entries(waits).find(([part]) => String(url).includes(part))?.[1];
    if (wait) await new Promise((r) => setTimeout(r, wait));
    return real(url, ...rest);
  };
})();`;

/** For evalJs: opens exactly these rooms with the tabs, and gives the box of each open room. */
const openRooms = (rooms) => `(async () => {
  const want = new Set(${JSON.stringify(rooms)});
  const tab = (room) => document.querySelector('#live-mode-group [data-live-room="' + room + '"]');
  const isOpen = (room) => !document.getElementById('live-col-' + room).hidden;
  for (const room of want) if (!isOpen(room)) tab(room).click();
  for (const room of ${JSON.stringify(ROOMS)}) if (isOpen(room) && !want.has(room)) tab(room).click();
  await new Promise((r) => setTimeout(r, 250));
  const streams = document.getElementById('live-streams').getBoundingClientRect();
  return ${JSON.stringify(ROOMS)}.filter(isOpen).map((room) => {
    const r = document.getElementById('live-col-' + room).getBoundingClientRect();
    return { room, left: Math.round(r.left - streams.left), width: Math.round(r.width), height: Math.round(r.height), streams: Math.round(streams.width) };
  });
})()`;

async function openLive(t, width, height, { answers = {}, before = '', hash = '#live', rows = true } = {}) {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return null;
  }
  const { srv, port } = await startStaticServer({ ...LIVE, ...answers });
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `${before}${FAKE_SOCKETS};${WATCH_MOVES}` });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${hash}` });
  const ready = `document.getElementById('live-pane')?.dataset.wait === ''${rows ? " && Boolean(document.querySelector('#live-machines .lm-tape'))" : ''}`;
  for (let i = 0; i < 240 && !(await cdp.evalJs(ready)); i++) await new Promise((r) => setTimeout(r, 50));
  assert.ok(await cdp.evalJs(ready), 'the panel is there');
  await new Promise((r) => setTimeout(r, 1000));
  return cdp;
}

/** The number of files above the list is the last thing to come: it needs the news file and the builds. */
async function filesCounted(cdp) {
  const count = "document.querySelector('#live-col-main .ls-day-strip')?.lastChild?.textContent";
  for (let i = 0; i < 160 && !(await cdp.evalJs(count)); i++) await new Promise((r) => setTimeout(r, 50));
  assert.match((await cdp.evalJs(count)) || '', /^[\d,]+ files$/);
}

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
  const untouched = ['ALL', false, true, ''];
  assert.deepEqual(await chosen(), [untouched, untouched, untouched]);
  await cdp.evalJs(`document.querySelector('#live-bar-soc [data-lf-cat="raw"]').click()`);
  assert.deepEqual(await chosen(), [untouched, ['RAW', true, true, ''], untouched]);
  await cdp.evalJs(`(() => {
    const bar = document.getElementById('live-bar-main');
    bar.querySelector('.lf-search-btn').click();
    Object.assign(bar.querySelector('input'), { value: 'zqxjv' }).dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  assert.deepEqual(await chosen(), [['ALL', false, false, 'zqxjv'], ['RAW', true, true, ''], untouched]);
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

test('LIVE on a phone in Chrome: a long name under the build bar stays on one line, from the left edge', async (t) => {
  const cdp = await openLive(t, 390, 844);
  if (!cdp) return;
  const box = await cdp.evalJs(`(() => {
    const name = document.querySelector('#live-machines .lm-mod');
    const before = name.closest('.live-machines').offsetHeight;
    name.textContent = 'A name that is long enough to need a second line on every phone that people use';
    const [text, card] = [name, name.closest('.lm-row')].map((el) => el.getBoundingClientRect());
    return { left: Math.round(text.left - card.left), grows: name.closest('.live-machines').offsetHeight - before };
  })()`);
  assert.deepEqual(box, { left: 8, grows: 0 });
});

const AT_WORK = (run_id, provider, minutes, more = {}) => ({
  ...LIVE['?message=main'].build.recent_runs[1], run_id, target: `PhysProof.Test.${run_id}`, provider, status: 'running', started_at: Date.now() - minutes * 60_000, updated_at: Date.now(), finished_at: 0, ...more,
});
for (const [width, height, columns] of [[390, 844, 1], [1994, 1100, 3]]) {
  test(`LIVE in Chrome, ${width} pixels wide: every build at work has its own card with its charts, on Colab, on our own computers and of a room that is closed`, async (t) => {
    const [colab, local, os] = [AT_WORK('one', 'Google Colab', 60), AT_WORK('two', 'Local Workstation', 20, { compute_pool: '' }), AT_WORK('three', 'Google Colab', 10, { compute_pool: 'U3' })];
    const main = LIVE['?message=main'];
    const { build } = main;
    const full = (run) => ({ build: { ...build, ...run, host: { provider: run.provider, compute_pool: run.compute_pool, cpu_cores: 6, ram_total_gb: 44 }, samples: build.samples.map((x, i) => ({ ...x, ts: run.started_at + (i + 1) * 60_000 })) } });
    const cdp = await openLive(t, width, height, {
      answers: {
        '?message=main': { ...main, build: { ...build, recent_runs: [colab, local, ...build.recent_runs] } },
        '?log=builds&room=main&run_id=one': full(colab),
        '?log=builds&room=main&run_id=two': full(local),
        '?log=status': { rooms: { main: { status: null }, 'lean-os': { status: null, build: { ...os, recent_runs: [] } } } },
        '?log=builds&room=lean-os&run_id=three': full(os),
      },
    });
    if (!cdp) return;
    await cdp.evalJs(openRooms(['main', 'soc', 'telemetry']));
    const seen = await cdp.evalJs(`(async () => {
      const cards = () => [...document.querySelectorAll('#live-machines .lm-row.is-on')];
      for (let i = 0; i < 100 && !(cards().length === 3 && cards().every((c) => c.querySelectorAll('path.is-line').length === 4)); i++) await new Promise((r) => setTimeout(r, 50));
      return {
        cards: cards().map((c) => [c.querySelector('.lm-name').textContent, c.querySelector('.lm-place').textContent, ...[...c.querySelectorAll('.lm-gauge')].map((g) => g.firstChild.firstChild.textContent), c.querySelectorAll('path.is-line').length]),
        columns: new Set(cards().map((c) => Math.round(c.getBoundingClientRect().left))).size,
        ended: [...document.querySelectorAll('#live-machines .lm-row:not(.is-on)')].map((c) => c.querySelectorAll('.lm-gauge').length),
      };
    })()`);
    const gauges = ['PACE', 'CPU', 'RAM', 'I/O', 4];
    assert.deepEqual(seen.cards, [
      ['PhysProof.Test.one', 'Colab U2 · 6 cores', ...gauges], ['PhysProof.Test.two', 'Local · 6 cores', ...gauges], ['PhysProof.Test.three', 'Colab U3 · 6 cores', ...gauges],
    ]);
    assert.equal(seen.columns, columns);
    assert.ok(seen.ended.every((n) => n === 0), 'a build that ended is one line while others are at work');
  });
}

test('LIVE on a phone in Chrome: whoever has no logo is named in full, and nothing of an entry or a machine is cut off', async (t) => {
  const name = 'Epistemic Council of the Library';
  // In every room: they all have lines of the same build here, and the first line that comes says who started it.
  const answers = JSON.parse(JSON.stringify(LIVE).replaceAll('Test model', name));
  const cdp = await openLive(t, 390, 844, { answers });
  if (!cdp) return;
  const seen = await cdp.evalJs(`(async () => {
    for (let i = 0; i < 100 && !document.querySelector('#live-col-main .ls-by'); i++) await new Promise((r) => setTimeout(r, 50));
    const out = [...document.querySelectorAll('#live-col-main .ls-row, #live-machines .lm-row')].filter((row) => [...row.children].some((part) => part.getBoundingClientRect().right > row.getBoundingClientRect().right + 1 || (part.scrollWidth > part.clientWidth + 1 && !part.matches('.lm-file'))));
    document.querySelector('#live-machines .lm-head').click();
    return { by: document.querySelector('#live-col-main .ls-by')?.textContent, out: out.map((row) => row.textContent.slice(0, 80)), more: document.querySelector('#live-machines .lm-more').textContent };
  })()`);
  assert.equal(seen.by, `by ${name}`);
  assert.deepEqual(seen.out, []);
  assert.match(seen.more, new RegExp(`Started by\\. ${name}\\.`));
});

for (const width of [360, 390, 430]) {
  test(`LIVE on a phone in Chrome, ${width} pixels wide: the name of a build has a line of its own`, async (t) => {
    const target = 'PhysProof.Validation.Shards.DeepMindGates';
    const answers = JSON.parse(JSON.stringify(LIVE), (_, v) => (v?.run_id === 'run-b' ? { ...v, target } : v));
    const cdp = await openLive(t, width, 844, { answers });
    if (!cdp) return;
    const seen = await cdp.evalJs(`(async () => {
      const row = () => document.querySelector('#live-col-main .ls-row[data-id="rrun-b"]');
      for (let i = 0; i < 100 && !row(); i++) await new Promise((r) => setTimeout(r, 50));
      const [ref, time, text] = ['.ls-ref', '.ls-time', '.ls-text'].map((part) => row().querySelector(part).getBoundingClientRect());
      return { name: row().querySelector('.ls-ref').textContent, lines: Math.round(ref.height / 18), isBelowTime: ref.top >= time.bottom - 1, isAboveText: ref.bottom <= text.top + 1 };
    })()`);
    assert.deepEqual(seen, { name: target, lines: 1, isBelowTime: true, isAboveText: true });
  });
}

const SPEEDS = { 'at full speed': {}, 'with a slow list of builds': { 'log=builds': 1500 }, 'with a slow news file': { 'live-stories': 1500 }, 'with a slow first message': { 'message=main': 1500 } };
for (const [width, height] of [[375, 812], [1280, 800]]) for (const [speed, waits] of Object.entries(SPEEDS)) {
  test(`LIVE in Chrome, ${width} pixels wide, ${speed}: builds at work are above the list and not in it, and nothing moves for that`, async (t) => {
    const targets = Array.from({ length: 10 }, (_, i) => `PhysProof.Validation.Shards.Wave${i}EmpiricalGates`);
    const atWork = (run_id, target) => ({ ...LIVE['?message=main'].build.recent_runs[1], run_id, target, status: 'running', started_at: Date.now() - 9e6, updated_at: Date.now(), finished_at: 0 });
    const both = [atWork('run-one', targets.join(' + ')), atWork('run-two', 'PhysProof.All')];
    const { build } = LIVE['?message=main'];
    const builds = LIVE['?log=builds&room=main'];
    const answers = {
      '?message=main': { ...LIVE['?message=main'], build: { ...build, recent_runs: [...both, ...build.recent_runs] } },
      '?log=builds&room=main': { ...builds, runs: [...both, ...builds.runs] },
    };
    const cdp = await openLive(t, width, height, { answers, before: late(waits) });
    if (!cdp) return;
    await filesCounted(cdp);
    await new Promise((r) => setTimeout(r, 300));
    const seen = await cdp.evalJs(`(async () => {
      const rows = () => [...document.querySelectorAll('#live-col-main .ls-row')].map((row) => row.dataset.id);
      for (let i = 0; i < 100 && !rows().includes('rrun-b'); i++) await new Promise((r) => setTimeout(r, 50));
      const row = document.querySelector('#live-machines .lm-row.is-on');
      const [name, plus, state] = ['.lm-name', '.lm-plus', '.lm-state'].map((part) => row.querySelector(part));
      const [a, b, c] = [name, plus, state].map((el) => el.getBoundingClientRect());
      return {
        above: document.querySelectorAll('#live-machines .lm-row.is-on').length, inList: rows().filter((id) => /^rrun-(one|two)$/.test(id)), hasEnded: rows().includes('rrun-b'), name: name.textContent, plus: plus.textContent,
        isWhole: plus.scrollWidth <= plus.clientWidth && a.right <= b.left && b.right <= c.left && c.right <= innerWidth, moves: window.__moves,
      };
    })()`);
    assert.deepEqual(seen, { above: 2, inList: [], hasEnded: true, name: targets[0], plus: '+9', isWhole: true, moves: [] });
  });
}

for (const [width, height] of [[375, 812], [1280, 800]]) {
  test(`LIVE in Chrome, ${width} pixels wide: with more than 50 builds in 24 hours the number of files comes once, when all of them are here`, async (t) => {
    const now = Date.now();
    const [, old] = LIVE['?message=main'].build.recent_runs;
    const ended = (run_id, minutes, built) => ({ ...old, run_id, target: `PhysProof.Test.${run_id}`, status: 'completed', started_at: now - (minutes + 5) * 60000, updated_at: now - minutes * 60000, finished_at: now - minutes * 60000, tally: { built } });
    // Small builds of the last hours fill the first answer. The large ones of the same day are on the second, with older ones.
    const all = [...Array.from({ length: 50 }, (_, i) => ended(`small-${i}`, i + 1, 1)), ended('large-1', 300, 4000), ended('large-2', 600, 3000), ...Array.from({ length: 98 }, (_, i) => ended(`old-${i}`, 1500 + i, 100))];
    const page = (offset) => ({ room: 'main', total_runs: all.length, offset, has_more: offset + 50 < all.length, runs: all.slice(offset, offset + 50), latest: null });
    const name = (offset) => `?log=builds&room=main&limit=200&offset=${offset}`;
    const watchCount = `window.__counts = []; setInterval(() => {
      const strip = document.querySelector('#live-col-main .ls-day-strip');
      const seen = strip && [strip.lastChild.textContent, strip.offsetHeight].join(' | ');
      if (seen && document.querySelector('#live-pane').dataset.wait === '' && seen !== window.__counts.at(-1)) window.__counts.push(seen);
    }, 10);`;
    const cdp = await openLive(t, width, height, { answers: { [name(0)]: page(0), [name(50)]: page(50), [name(100)]: page(100) }, before: `${late({ 'offset=50': 3000 })}${watchCount}` });
    if (!cdp) return;
    await filesCounted(cdp);
    await new Promise((r) => setTimeout(r, 2500));
    const seen = await cdp.evalJs(`({ counts: window.__counts, moves: window.__moves, pages: performance.getEntriesByType('resource').map((e) => e.name.match(/log=builds.*offset=(\\d+)/)?.[1]).filter(Boolean) })`);
    const files = Math.round(binsOfDay([...LIVE['?message=main'].build.recent_runs, ...all], Date.now()).reduce((a, b) => a + b, 0));
    const place = seen.counts[0].split(' | ')[1];
    assert.ok(Number(place) > 10, `the strip has its place from the start: ${place} px`);
    assert.deepEqual(seen, { counts: [` | ${place}`, `${files.toLocaleString('en-US')} files | ${place}`], moves: [], pages: ['0', '50'] });
  });
}
