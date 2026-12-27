import assert from 'node:assert/strict';
import test from 'node:test';

import { LIVE } from './helpers/live_messages.mjs';
import { ROOMS, late, openLive, openRooms } from './helpers/live_panel.mjs';
import { binsOfDay } from '../public/live_stories.js';

/** The number of files above the list is the last thing to come: it needs the news file and the builds. */
async function filesCounted(cdp) {
  const count = "document.querySelector('#live-col-main .ls-day-strip')?.lastChild?.textContent";
  for (let i = 0; i < 160 && !(await cdp.evalJs(count)); i++) await new Promise((r) => setTimeout(r, 50));
  assert.match((await cdp.evalJs(count)) || '', /^[\d,]+ files$/);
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
  test(`LIVE on a phone in Chrome, ${width} pixels wide: an entry has text right beside its kind, and a long name goes on after a dot`, async (t) => {
    const target = 'PhysProof.Validation.Shards.DeepMindGates';
    const answers = JSON.parse(JSON.stringify(LIVE), (_, v) => (v?.run_id === 'run-b' ? { ...v, target } : v));
    const cdp = await openLive(t, width, 844, { answers });
    if (!cdp) return;
    const seen = await cdp.evalJs(`(async () => {
      const row = () => document.querySelector('#live-col-main .ls-row[data-id="rrun-b"]');
      for (let i = 0; i < 100 && !row(); i++) await new Promise((r) => setTimeout(r, 50));
      // The first piece of text after the kind, wherever it is: a name, or the title of an entry without one.
      const gaps = [...document.querySelectorAll('#live-col-main .ls-row')].map((n) => {
        const tag = n.querySelector('.ls-tag').getBoundingClientRect();
        const next = [...n.querySelectorAll('.ls-ref, .ls-text')].find((part) => part.getClientRects().length && part.textContent).getClientRects()[0];
        return next.top < tag.bottom && next.left - tag.right < 12 ? '' : n.textContent.slice(0, 60);
      });
      const ref = row().querySelector('.ls-ref');
      const pieces = [...ref.childNodes].filter((n) => n.nodeType === 3).map((n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getClientRects().length; });
      return { name: ref.textContent, pieces, empty: gaps.filter(Boolean), entries: gaps.length > 5 };
    })()`);
    assert.deepEqual(seen, { name: target, pieces: [1, 1, 1, 1], empty: [], entries: true });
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

for (const [width, height] of [[390, 844], [1280, 800]]) {
  test(`LIVE in Chrome, ${width} pixels wide: the running builds show whichever single feed is open`, async (t) => {
    const cdp = await openLive(t, width, height);
    if (!cdp) return;
    for (const room of ROOMS) {
      assert.deepEqual((await cdp.evalJs(openRooms([room]))).map((r) => r.room), [room]);
      assert.ok(await cdp.evalJs(`document.querySelector('#live-machines .lm-row.is-on')?.offsetHeight > 50`), room);
    }
  });
}

test('LIVE in Chrome: an open page shows every new build by itself, whatever its room, also one that started while the tab was out of sight', async (t) => {
  const cdp = await openLive(t, 1994, 1100);
  if (!cdp) return;
  await cdp.evalJs(openRooms(['main', 'lean-os', 'soc', 'lab']));
  // As the server sends it: the whole record when a build starts, then only what is new.
  const { modules } = LIVE['?message=main'].build;
  const started = (id) => ({ ...AT_WORK(id, 'Google Colab', 3), host: { provider: 'Google Colab', compute_pool: 'U3', cpu_cores: 8 }, summary: {}, samples: [], modules: [] });
  const send = (room, message) => cdp.evalJs(`window.__sockets['${room}'].dispatchEvent(new MessageEvent('message', { data: ${JSON.stringify(JSON.stringify({ type: 'batch', events: [], ...message }))} }))`);
  const shown = async (want) => {
    const at = `JSON.stringify([...document.querySelectorAll('#live-machines .lm-row.is-on')].map((row) => row.querySelector('.lm-name').textContent.replace('PhysProof.Test.', '')).sort())`;
    for (let i = 0; i < 60 && (await cdp.evalJs(at)) !== JSON.stringify(want); i++) await new Promise((r) => setTimeout(r, 50));
    assert.deepEqual(JSON.parse(await cdp.evalJs(at)), want);
  };
  await send('main', { build: started('a') });
  await shown(['a']);
  await send('main', { build: started('b') });
  await shown(['a', 'b']);
  // Two at once, and two in one room
  await Promise.all([send('soc', { build: started('c') }), send('lab', { build: started('d') }), send('lean-os', { build: started('e') }), send('lean-os', { build: started('f') })]);
  await shown(['a', 'b', 'c', 'd', 'e', 'f']);
  const delta = (id, status) => ({ build_delta: { run_id: id, status, updated_at: Date.now(), finished_at: status === 'running' ? 0 : Date.now(), samples: [], modules: modules.slice(0, 2), tally: { built: 2 } } });
  for (const [room, id] of [['main', 'a'], ['soc', 'c'], ['lean-os', 'e']]) await send(room, delta(id, 'running'));
  const counts = `[...document.querySelectorAll('#live-machines .lm-row.is-on')].filter((row) => /\\b2 built/.test(row.textContent)).length`;
  for (let i = 0; i < 60 && (await cdp.evalJs(counts)) !== 3; i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(await cdp.evalJs(counts), 3, 'what is new reaches the card of its build');

  const setSight = (state) => cdp.evalJs(`(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '${state}' }); document.dispatchEvent(new Event('visibilitychange')); })()`);
  await setSight('hidden');
  await send('main', { build: started('g') });
  await send('main', delta('b', 'completed'));
  await send('main', { build: started('h') });
  await send('soc', delta('c', 'completed'));
  await new Promise((r) => setTimeout(r, 400));
  await setSight('visible');
  await shown(['a', 'd', 'e', 'f', 'g', 'h']);
});
