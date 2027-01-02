import assert from 'node:assert/strict';
import test from 'node:test';
import { createRuns, followWatch, loadWatch, parseWatch, standing } from '../public/watch_feed.js';

const line = (kind, n, more = {}, job = 'ring', run = 'ring-cal-07') =>
  `[WATCH|${job}|${kind}] ${JSON.stringify({ v: 1, run, n, t: 1798900000 + n, plan: '1a2b3c4', part: 'planted signals', done: n, of: 9, ...more })}`;

test('reads good lines and nothing else', () => {
  const good = parseWatch(line('state', 1, { num: { found: 2, event: 'GW250114' }, series: { ratio: [[1, 1.5]] } }));
  assert.deepEqual([good.job, good.kind, good.num.found, good.series.ratio[0][1]], ['ring', 'state', 2, 1.5]);
  for (const bad of [null, '', 'x', '[WATCH|ring|tick] {', '[WATCH|ring|verdict] {"v":1}', line('tick', 1, { v: 2 }), line('tick', 1, { run: '<b>' }), line('tick', 1, { done: '3' }), line('tick', 1, { plan: 'main' }), `${line('tick', 1)}${'x'.repeat(4000)}`]) assert.equal(parseWatch(bad), null);
  assert.deepEqual(parseWatch(line('tick', 1, { num: { a: { b: 1 }, c: 1 }, series: { bad: [['x']] } })).num, { c: 1 });
});

test('lines may come twice and in any order', () => {
  const runs = createRuns();
  for (const text of [line('tick', 3), line('tick', 1), line('tick', 3), line('state', 2), line('end', 4, { status: 'done' })]) runs.add(parseWatch(text));
  const [run] = runs.list();
  assert.deepEqual([run.ticks.map((t) => t.n), run.state.n, run.last.n], [[1, 3], 2, 4]);
  assert.equal(standing(run), 'RUN ENDED · NOT JUDGED HERE');
});

test('a silent run is not called finished', () => {
  const runs = createRuns();
  runs.add(parseWatch(line('tick', 1)));
  const [run] = runs.list();
  assert.equal(standing(run, 1798900100), 'RUNNING · UNFINISHED');
  assert.equal(standing(run, 1798900000 + 900), 'NO SIGNAL FOR 10 MINUTES');
});

test('pages back through the history', async () => {
  const asked = [];
  const pages = [{ events: [{ text: line('tick', 5) }], has_more_before: true, next_before_seq: 77 }, { events: [{ text: line('tick', 4) }, { text: line('tick', 1, {}, 'swing', 'swing-1') }], has_more_before: false }];
  const runs = await loadWatch('ring', createRuns(), { fetchImpl: async (url) => { asked.push(url); return { ok: true, json: async () => pages[asked.length - 1] }; } });
  assert.match(asked[0], /module=watch:ring$/);
  assert.match(asked[1], /before_seq=77$/);
  assert.deepEqual(runs.list().map((r) => r.ticks.map((t) => t.n)), [[4, 5]]);
});

test('follows the socket, ignores other jobs, and stops', async () => {
  const sockets = [], seen = [];
  class Fake extends EventTarget { constructor(url) { super(); this.url = url; sockets.push(this); } close() { this.closed = true; } }
  const doc = new EventTarget(); doc.hidden = false;
  const stop = followWatch('ring', (runs) => seen.push(runs.list().length), { Socket: Fake, fetchImpl: async () => ({ ok: true, json: async () => ({ events: [] }) }), doc, place: { protocol: 'https:', host: 'example.org' } });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(sockets[0].url, 'wss://example.org/?ch=live&room=lab');
  const say = (data) => sockets[0].dispatchEvent(Object.assign(new Event('message'), { data }));
  say('pong'); say(JSON.stringify({ events: [{ text: line('tick', 1, {}, 'swing', 'swing-1') }] })); say(JSON.stringify({ type: 'batch', events: [{ text: line('tick', 1) }] }));
  assert.deepEqual(seen, [0, 1]);
  doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(sockets[0].closed, true);
  stop();
});
