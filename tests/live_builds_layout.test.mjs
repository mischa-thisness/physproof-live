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
    const [colab, local, os] = [AT_WORK('one', 'Google Colab', 60), AT_WORK('two', 'Local Workstation', 20, { compute_pool: '', runtime_tier: 'Lenovo Legion (Linux)' }), AT_WORK('three', 'Google Colab', 10, { compute_pool: 'U3' })];
    const main = LIVE['?message=main'];
    const { build } = main;
    const full = (run) => ({ build: { ...build, ...run, host: { provider: run.provider, compute_pool: run.compute_pool, runtime_tier: run.runtime_tier, cpu_cores: 6, ram_total_gb: 44 }, samples: build.samples.map((x, i) => ({ ...x, ts: run.started_at + (i + 1) * 60_000, ...(run === local ? { gpu_pct: 30 + i, gpu_mem_gb: 2 } : {}) })) } });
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
      for (let i = 0; i < 100 && !(cards().length === 3 && cards().every((c) => c.querySelectorAll('path.is-line').length === c.querySelectorAll('.lm-gauge').length)); i++) await new Promise((r) => setTimeout(r, 50));
      return {
        cards: cards().map((c) => [c.querySelector('.lm-name').textContent, c.querySelector('.lm-place').textContent, ...[...c.querySelectorAll('.lm-gauge')].map((g) => g.firstChild.firstChild.textContent), c.querySelectorAll('path.is-line').length]),
        cut: cards().flatMap((c) => [...c.querySelectorAll('.lm-gauge-hdr')].filter((h) => h.scrollWidth > h.clientWidth + 1).map((h) => h.textContent)),
        brands: cards().map((c) => c.querySelector('.lm-logo').dataset.brand),
        rows: cards().map((c) => new Set([...c.querySelectorAll('.lm-gauge')].map((g) => Math.round(g.getBoundingClientRect().top))).size),
        columns: new Set(cards().map((c) => Math.round(c.getBoundingClientRect().left))).size,
        ended: [...document.querySelectorAll('#live-machines .lm-row:not(.is-on)')].map((c) => c.querySelectorAll('.lm-gauge').length),
      };
    })()`);
    const gauges = ['PACE', 'CPU', 'RAM', 'I/O', 4];
    assert.deepEqual(seen.cards, [
      ['PhysProof.Test.one', 'Colab U2 · 6 cores', ...gauges], ['PhysProof.Test.two', 'Legion · 6 cores', 'PACE', 'CPU', 'RAM', 'GPU', 'I/O', 5], ['PhysProof.Test.three', 'Colab U3 · 6 cores', ...gauges],
    ]);
    assert.equal(seen.columns, columns);
    assert.deepEqual(seen.cut, [], 'every figure is there in full');
    assert.deepEqual(seen.rows, [1, 1, 1], 'the charts of a card stand in one row');
    assert.deepEqual(seen.brands, ['colab', 'legion', 'colab']);
    assert.ok(seen.ended.every((n) => n === 0), 'a build that ended is one line while others are at work');
    for (const room of ROOMS) {
      assert.deepEqual((await cdp.evalJs(openRooms([room]))).map((r) => r.room), [room]);
      assert.equal(await cdp.evalJs(`[...document.querySelectorAll('#live-machines .lm-row.is-on')].filter((c) => c.offsetHeight > 50).length`), 3, `also with only ${room} open`);
    }
  });
}

for (const width of [320, 360, 430, 1000, 1280]) {
  test(`LIVE in Chrome, ${width} pixels wide: five charts with the longest figures stay in one row, and none is cut off`, async (t) => {
    const main = LIVE['?message=main'];
    const run = AT_WORK('wide', 'Local Workstation', 20, { compute_pool: '', runtime_tier: 'Lenovo Legion (Linux)', tally: { built: 4321 } });
    const full = { ...main.build, ...run, host: { provider: run.provider, runtime_tier: run.runtime_tier, cpu_cores: 24, ram_total_gb: 62 }, samples: main.build.samples.map((x, i) => ({ ...x, ts: run.started_at + (i + 1) * 60_000, cpu_pct: 100, gpu_pct: 100, ram_used_gb: 48, disk_r_mbs: 1100, disk_w_mbs: 134 })) };
    const cdp = await openLive(t, width, 844, { answers: { '?message=main': { ...main, build: { ...full, recent_runs: [run] } } } });
    if (!cdp) return;
    const seen = await cdp.evalJs(`(() => {
      const gauges = [...document.querySelectorAll('#live-machines .lm-row.is-on .lm-gauge')];
      return {
        rows: new Set(gauges.map((g) => Math.round(g.getBoundingClientRect().top))).size,
        cut: gauges.flatMap((g) => [g.firstChild, ...g.firstChild.children]).filter((n) => n.scrollWidth > n.clientWidth + 1 && n.clientWidth).map((n) => n.textContent),
        figures: gauges.map((g) => [...g.firstChild.children].map((n) => n.textContent).join(' ')),
      };
    })()`);
    assert.match(seen.figures[0], /^PACE 12,\d{3}\/h$/);
    assert.deepEqual({ ...seen, figures: seen.figures.slice(1) }, { rows: 1, cut: [], figures: ['CPU 100%', 'RAM 48/62 GB', 'GPU 100%', seen.figures[4]] });
    assert.match(seen.figures[4], /^I\/O 1\.\d GB\/s$/);
  });
}

test('LIVE in Chrome: the rollover of a build stays as it is when news comes, and one that follows another takes its place without a blink', async (t) => {
  const main = LIVE['?message=main'];
  const run = AT_WORK('news', 'Local Workstation', 20, { compute_pool: '', runtime_tier: 'Lenovo Legion (Linux)' });
  const full = { ...main.build, ...run, host: { provider: run.provider, runtime_tier: run.runtime_tier, cpu_cores: 24, ram_total_gb: 62 } };
  const cdp = await openLive(t, 1440, 900, { answers: { '?message=main': { ...main, build: { ...full, recent_runs: [run] } } } });
  if (!cdp) return;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const moveTo = async (sel) => {
    const [x, y] = await cdp.evalJs(`(() => { const r = document.querySelector('#live-machines ${sel}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  };
  const title = `document.querySelector('#ppl-tooltip.is-visible:not([hidden]) .ppl-tip-title')?.textContent`;
  const shows = async (want) => {
    for (let i = 0; i < 60 && (await cdp.evalJs(title)) !== want; i++) await wait(50);
    assert.equal(await cdp.evalJs(title), want);
  };
  await moveTo('.lm-logo');
  await shows('Legion · 24 cores');
  // From here on, every state of the rollover that a frame shows is written down.
  await cdp.evalJs(`(() => {
    const tip = document.getElementById('ppl-tooltip');
    window.__card = document.querySelector('#live-machines .is-cpu');
    window.__states = [];
    let last;
    const look = () => {
      const state = tip.hidden || !tip.classList.contains('is-visible') ? 'none' : tip.querySelector('.ppl-tip-title').textContent + ' ' + tip.style.transform;
      if (state !== last) window.__states.push(last = state);
      requestAnimationFrame(look);
    };
    look();
  })()`);
  const names = async () => (await cdp.evalJs('window.__states.splice(0, Infinity)')).map((s) => s.replace(/ translate.*/, ''));
  await moveTo('.is-cpu');
  await shows('Processor Use');
  assert.deepEqual((await names()).filter((s) => s === 'none'), [], 'from the head of the card to a chart');
  for (let i = 0; i < 5; i++) {
    const news = { type: 'batch', events: [], build_delta: { run_id: 'news', status: 'running', updated_at: Date.now(), samples: [{ ...main.build.samples.at(-1), ts: Date.now(), cpu_pct: 41 + i }], modules: [], tally: { built: 10 + i } } };
    await cdp.evalJs(`window.__sockets.main.dispatchEvent(new MessageEvent('message', { data: ${JSON.stringify(JSON.stringify(news))} }))`);
    const cpu = `document.querySelector('#live-machines .is-cpu b').textContent`;
    for (let k = 0; k < 40 && (await cdp.evalJs(cpu)) !== `${41 + i}%`; k++) await wait(50);
    assert.equal(await cdp.evalJs(cpu), `${41 + i}%`, 'the news is on the card');
  }
  await wait(150);
  assert.deepEqual(await names(), [], 'news changes the card, not its rollover');
  assert.equal(await cdp.evalJs(`window.__card === document.querySelector('#live-machines .is-cpu')`), true);
  await moveTo('.is-ram');
  await shows('Memory');
  await moveTo('.is-io');
  await shows('Disk and Network');
  assert.deepEqual(await names(), ['Memory', 'Disk and Network']);
  // The gap after a chart belongs to it: a mouse that crosses it slowly, or stops there, still has a rollover.
  const [gapX, gapY] = await cdp.evalJs(`(() => { const r = document.querySelector('#live-machines .is-ram').getBoundingClientRect(); return [r.right + 3, r.y + r.height / 2]; })()`);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: gapX, y: gapY });
  await shows('Memory');
  await wait(300);
  assert.deepEqual(await names(), ['Memory'], 'between two charts');
  // News moves the chart a little under the mouse, and then the list below scrolls by itself.
  await cdp.evalJs(`document.getElementById('live-machines').style.marginTop = '5px'; document.getElementById('live-col-main').dispatchEvent(new Event('scroll'))`);
  await wait(150);
  assert.deepEqual(await names(), [], 'a list elsewhere scrolls');
  // A quick sweep: the mouse is on each chart for less time than a rollover needs to open.
  await cdp.evalJs(`(async () => {
    for (const name of ['io', 'cpu', 'pace', 'cpu', 'io', 'cpu', 'pace']) {
      const chart = document.querySelector('#live-machines .is-' + name), r = chart.getBoundingClientRect();
      chart.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse', clientX: r.x + 9, clientY: r.y + 9 }));
      await new Promise((done) => setTimeout(done, 35));
    }
  })()`);
  await shows('Modules per Hour');
  assert.ok(!(await names()).includes('none'), 'a quick sweep over the charts');
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 450 });
  await shows(undefined);
});

test('LIVE in Chrome: a Rust build has gauges, but no words about Lean files', async (t) => {
  const main = LIVE['?message=main'];
  const on = { ...AT_WORK('rust', 'Local Workstation', 1), target: 'Rust build: this site', tally: { built: 0 }, module_count: 0 };
  const build = { ...main.build, ...on, host: { provider: 'Local Workstation' }, modules: [], recent_runs: [on] };
  const cdp = await openLive(t, 1440, 900, { rows: false, answers: { '?message=main': { ...main, build }, '?log=builds&room=main': { room: 'main', total_runs: 1, runs: [on], latest: build } } });
  if (!cdp) return;
  const text = await cdp.evalJs(`(async () => {
    for (let i = 0; i < 100 && !document.querySelector('#live-machines .lm-gauge'); i++) await new Promise((r) => setTimeout(r, 50));
    return document.querySelector('#live-machines .lm-row').innerText;
  })()`);
  assert.match(text, /Rust build: this site[^]*CPU[^]*RAM/);
  assert.doesNotMatch(text, /starting|built|PACE|toolchain|file/);
});

test('LIVE in Chrome: a build on our own computer says how it ended, and one on Colab needs an error line for that', async (t) => {
  const main = LIVE['?message=main'];
  const told = {};
  let length = '';
  const ended = (run_id, provider, status, exit_code) => ({ ...AT_WORK(run_id, provider, 5), status, exit_code, updated_at: main.build.updated_at + 60_000, finished_at: main.build.updated_at + 60_000 });
  const pairs = [[ended('bad', 'Local Workstation', 'failed', 1), ended('cut', 'Local Workstation', 'failed', 143)], [ended('lost', 'Local Workstation', 'ended'), ended('cloud', 'Google Colab', 'failed', 1)], [ended('halted', 'Local Workstation', 'ended', 143)]];
  for (const runs of pairs) { // only the newest that ended are shown
    const [latest] = runs;
    const build = { ...main.build, ...latest, host: { provider: latest.provider }, summary: { exit_code: latest.exit_code }, recent_runs: runs };
    const cdp = await openLive(t, 1440, 900, { answers: { '?message=main': { ...main, build }, '?log=builds&room=main': { room: 'main', total_runs: 2, runs, latest: build } } });
    if (!cdp) return;
    length = await cdp.evalJs(`document.querySelector('#live-machines .lm-state').textContent.split(' · ')[1]`);
    Object.assign(told, await cdp.evalJs(`Object.fromEntries([...document.querySelectorAll('#live-machines .lm-head')].map((h) => [h.dataset.lmKey, h.querySelector('.lm-state').textContent.split(' · ')[0]]))`));
  }
  assert.equal(length, '11m 00s', 'the time that was recorded, not the time until the end was reported');
  assert.deepEqual(told, { bad: 'failed', cut: 'ended early', lost: 'result not known', cloud: 'ended early', halted: 'stopped' });
});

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
      document.querySelector('#live-bar-main [data-lf-cat="all"]').click(); // a build this small is routine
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
      const moves = [...window.__moves];
      document.querySelector('#live-bar-main [data-lf-cat="all"]').click(); // a build this small is routine
      const rows = () => [...document.querySelectorAll('#live-col-main .ls-row')].map((row) => row.dataset.id);
      for (let i = 0; i < 100 && !rows().includes('rrun-b'); i++) await new Promise((r) => setTimeout(r, 50));
      const row = document.querySelector('#live-machines .lm-row.is-on');
      const [name, plus, state] = ['.lm-name', '.lm-plus', '.lm-state'].map((part) => row.querySelector(part));
      const [a, b, c] = [name, plus, state].map((el) => el.getBoundingClientRect());
      return {
        above: document.querySelectorAll('#live-machines .lm-row.is-on').length, inList: rows().filter((id) => /^rrun-(one|two)$/.test(id)), hasEnded: rows().includes('rrun-b'), name: name.textContent, plus: plus.textContent,
        isWhole: plus.scrollWidth <= plus.clientWidth && a.right <= b.left && b.right <= c.left && c.right <= innerWidth, moves,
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
