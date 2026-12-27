import assert from 'node:assert/strict';
import test from 'node:test';

import { matchesVisit, sayReads, visitStories, visitSummary } from '../public/live_visits.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { FAKE_SOCKETS, LIVE } from './helpers/live_messages.mjs';
import { startStaticServer } from './helpers/static_server.mjs';
import { openTelemetryHub } from './helpers/telemetry_hub.mjs';
import { describeVisitor, isOwnVisit, kindOfVisit, parseOwnRules } from '../src/visits.ts';

const NOW = new Date(2026, 11, 25, 20, 0).getTime();
const at = (h, m = 0, s = 0) => new Date(2026, 11, 25, h, m, s).getTime();
const record = (x) => ({ client: { tz: x.tz, ...x.client }, edge: { rawUa: x.ua, asn: x.asn, asOrg: x.org, edgeTz: x.edgeTz }, actorClass: 'human', browser: '', os: '', gpu: '', durationMs: 8000, ...x.r });

test('Who a visitor is, from what is stored', () => {
  const kind = (x) => Object.values(kindOfVisit(record(x), NOW)).join(' ').trim();
  const agent = { r: { actorClass: 'agent' } };
  assert.equal(kind({ ua: 'Mozilla/5.0 (compatible; ChatGPT-User/1.0; +https://openai.com/bot)', ...agent }), 'asked ChatGPT');
  assert.equal(kind({ ua: 'Mozilla/5.0 (compatible; GPTBot/1.2)', ...agent }), 'training OpenAI');
  assert.equal(kind({ ua: 'Mozilla/5.0 (compatible; OAI-SearchBot/1.0)', ...agent }), 'search OpenAI');
  assert.equal(kind({ ua: 'SomethingBot/2.0', ...agent }), 'search Something', 'a robot that is not in the list keeps its own name');
  assert.equal(kind({ ua: 'python-requests/2.32', ...agent }), 'unnamed Python');
  assert.equal(kind({ ua: 'Mozilla/5.0 Chrome/159', tz: 'America/New_York', edgeTz: 'America/New_York' }), 'person');
  assert.equal(kind({ ua: 'Mozilla/5.0 Claude/1.2 Chrome/156' }), 'person Claude');
  assert.equal(kind({ ua: 'Mozilla/5.0 Chrome/159', org: 'Amazon.com, Inc.' }), 'robot', 'a browser in a data centre');
  assert.equal(kind({ ua: 'Mozilla/5.0 Chrome/159', r: { durationMs: 20 } }), 'robot', 'gone at once');
  assert.equal(kind({ ua: 'Mozilla/5.0 Chrome/159', tz: 'Asia/Shanghai', edgeTz: 'Europe/Amsterdam', r: { durationMs: 3000 } }), 'robot', 'the clock belongs elsewhere');
});

test('Our own visits: by program name without the secret, by network, device and VPN with it', () => {
  const rules = parseOwnRules('{"networks":[64500,"Home Example"],"devices":[{"gpu":"Test GPU 1","tz":"Etc/UTC"}],"tunnels":[64501]}');
  const own = (x, r = rules) => isOwnVisit(record(x), r);
  assert.ok(own({ ua: 'physproof-deploy-check/1.0' }, {}));
  assert.ok(own({ asn: 64500 }) && own({ org: 'Home Example' }) && !own({ asn: 64500 }, {}));
  assert.ok(own({ tz: 'Etc/UTC', r: { gpu: 'ANGLE (Test GPU 1)' } }) && !own({ tz: 'Asia/Tokyo', r: { gpu: 'ANGLE (Test GPU 1)' } }));
  assert.ok(own({ asn: 64501, ua: 'curl/8.0' }) && !own({ asn: 64501, ua: 'Mozilla/5.0 (X11; Linux) Chrome/159' }), 'strangers use the same VPN');
  const none = { networks: [], devices: [], tunnels: [] };
  for (const broken of [undefined, '', 'not json', '7', 'null', '[]', '{"networks":5,"devices":[null,7,{"gpu":""}],"tunnels":"64501"}']) {
    assert.deepEqual(parseOwnRules(broken), none, `a missing or broken secret marks nothing: ${broken}`);
    assert.ok(!isOwnVisit(record({ asn: 64500, ua: 'curl/8.0' }), parseOwnRules(broken)));
  }
  assert.ok(!('net' in describeVisitor('a', record({ asn: 64500, ua: 'curl/8.0' }), rules, NOW)), 'the network of our own visits is not repeated');
});

/** Rows of a day made of `[visitor, events]`, each event `[time, kind, path, cls, fcp]`. */
function rows(list, options = {}) {
  const visitors = new Map(list.map(([v], i) => [i, { id: `v${i}`, name: '', ...v }]));
  const events = list.flatMap(([, evs], i) => evs.map(([ts, kind, ...rest]) => [ts, i, kind, ...rest])).sort((a, b) => a[0] - b[0]).map((e, i) => [i + 1, ...e]);
  return { visitors, events, stories: visitStories(events, visitors, { nowMs: NOW, ...options }) };
}
const read = (ts, ...paths) => paths.map((p, i) => [ts + i * 1000, 'agent_req', p]);
const say = (s) => `${s.tag}: ${s.title} ${s.body}`;
const PC = { kind: 'person', browser: 'Chrome 159', os: 'Windows 10', gpu: 'Test GPU', size: '1600 × 900', colo: 'SEA' };

test('Rows of people, assistants and robots', () => {
  const { stories, events, visitors } = rows([
    [PC, [[at(14), 'boot'], [at(14, 0, 1), 'vitals', null, 0.02, 1800], [at(14, 0, 6), 'leave', null, 0.02, 1800]]],
    [{ kind: 'asked', name: 'ChatGPT' }, read(at(9), '/')],
    [{ kind: 'search', name: 'Meta' }, read(at(10), '/', '/llms.txt', '/robots.txt', '/robots.txt')],
    [{ kind: 'search', name: 'Exa' }, read(at(11), '/robots.txt')],
    [{ kind: 'directory', name: 'New List' }, read(at(12), '/openapi.json', '/server.json')],
    [{ kind: 'training', name: 'OpenAI' }, read(at(13), '/')],
  ], { known: { 'asked:ChatGPT': [new Date(2026, 11, 8).getTime(), 8], 'directory:New List': [at(12), 1], 'training:OpenAI': [at(13), 1] } });
  assert.deepEqual(stories.map(say), [
    'PERSON: Someone looked in for six seconds. On a Windows computer, with Chrome. The first text took 1.8 seconds.',
    'TRAINING: OpenAI’s training robot came by. It read the front page.',
    'DIRECTORY: A new directory of AI agents found us. New List came for the first time and read two descriptions of our tools.',
    'SEARCH: Two search robots came by. Meta’s read the most: the rules for robots twice, the front page and the short text for AI.',
    'ASKED: Someone asked ChatGPT about PhysProof. It read the front page.',
  ]);
  assert.deepEqual(stories[4].more, [['This has happened on eight days since 8 December.']]);
  const { kinds, total, outside } = visitSummary(events, visitors, NOW);
  assert.deepEqual([kinds, total, outside.reduce((a, b) => a + b, 0)], [{ people: 4, unnamed: 0, search: 5, directories: 2, training: 1 }, 12, 12]);
});

test('Rows of visitors without a name: what belongs together shares a row, and nobody is counted twice', () => {
  const nameless = { kind: 'unnamed' };
  const swarm = Array.from({ length: 6 }, (_, i) => [{ ...nameless, net: 100 + i }, read(at(8, i), `/dossier-${i}.json`)]);
  const burst = Array.from({ length: 4 }, (_, i) => [{ kind: 'robot', browser: `Chrome ${150 + i}`, os: 'Linux' }, [[at(9, 0, i * 20), 'boot']]]);
  const { stories } = rows([
    ...swarm, ...burst,
    [nameless, read(at(10), '/.env', '/backup.zip', '/wp-admin/setup.php')],
    [{ ...nameless, name: 'Python' }, read(at(11), ...Array.from({ length: 9 }, (_, i) => `/lab-${i}.json`))],
    [nameless, read(at(12), '/llms.txt')],
    [nameless, read(at(13), '/')],
  ]);
  assert.deepEqual(stories.map(say), [
    'UNNAMED: Two short visits without a name. Together they read the short text for AI and the front page.',
    'UNNAMED: Someone’s Python program asked nine times. It read nine files of lab results, within eight seconds.',
    'UNNAMED: Someone looked for a way in. They tried three addresses where careless sites keep passwords or copies. There is nothing at any of them here.',
    'UNNAMED: Four browsers came and went within 60 seconds. Nearly every one claimed to be a different computer, and all left soon. Probably one robot.',
    'UNNAMED: Someone read six files through six different networks. It took five minutes. Probably one robot that hides.',
  ]);
});

test('Our own visits share one row, and have rows of their own under OURS', () => {
  const own = { own: 1 };
  const { stories } = rows([
    [{ ...own, kind: 'unnamed', name: 'curl' }, Array.from({ length: 220 }, (_, i) => [at(8) + i * 30_000, 'agent_req', '/server.json'])],
    [{ ...own, ...PC }, [[at(12), 'boot'], [at(12, 0, 5), 'vitals', null, 0, 0], [at(12, 0, 9), 'vitals', null, 0, 300]]],
    [{ ...own, kind: 'robot', browser: 'Chromium 162', os: 'Linux' }, [[at(13), 'boot']]],
    [{ kind: 'search', name: 'Exa' }, read(at(11), '/robots.txt')],
  ]);
  const seen = (filter) => stories.filter((s) => matchesVisit(s, filter)).map(say);
  assert.deepEqual(seen('ALL'), [
    'OURS: Nearly all events today came from us. 224 of 225 came from our own browsers, tests and programs. They are folded into this row.',
    'SEARCH: Exa’s search robot came by. It read the rules for robots.',
    'ACTION: One of our programs asked for the same address 220 times. About every 30 seconds from 08:00 to 09:49. That hides the real visits.',
  ]);
  assert.deepEqual(seen('OURS'), [
    'TEST: A test browser opened the page. Loaded at 13:00.',
    'BROWSER: A tab on one of our Windows computers. Loaded at 12:00. The first text took 0.3 seconds.',
    'SCRIPT: The program “curl” asked 220 times. It read a description of our tools 220 times.',
  ]);
  assert.deepEqual(seen('PEOPLE'), [], 'our own browser is not a visitor');
  assert.equal(stories.find((s) => s.tag === 'OURS').go, 'OURS');
  assert.deepEqual(stories.filter((s) => matchesVisit(s, 'ALL', 'exa ROBOTS')).length, 1);
});

test('Things to act on: a page that jumps, and tools that nobody uses', () => {
  const load = (i, cls) => [PC, [[at(8, i), 'boot'], [at(8, i, 9), 'vitals', null, cls, 400]]];
  const resized = [PC, [[at(9), 'boot'], [at(9, 0, 2), 'resize'], [at(9, 0, 4), 'vitals', null, 0.9, 400]]];
  const loads = [...Array.from({ length: 12 }, (_, i) => load(i, i < 4 ? 0.3 : 0.01)), resized];
  const tools = { listed: ['MCPScope'], listedUnnamed: 1, listedAt: at(7), used: [], usedUnnamed: 0 };
  const actions = (list, options) => rows(list, options).stories.filter((s) => s.tag === 'ACTION').map(say);
  assert.deepEqual(actions(loads, { tools }), [
    'ACTION: In 3 of 10 loads, the page jumps while you read. That is 4 of 12 loads since 25 December, leaving out those where the window changed size.',
    'ACTION: No AI from outside has used our tools yet. Some have read the list of tools, then left.',
  ]);
  assert.deepEqual(actions(loads.slice(4), { tools: { ...tools, used: ['Claude'] } }), [], 'no row without a reason');
  assert.match(actions(loads.slice(4), { tools: { ...tools, usedUnnamed: 2 } })[0], /No AI that gives its name .* Two visits without a name did use one, and may have been us\./);
});

test('What was read, in words', () => {
  assert.equal(sayReads(['/', '/']), 'the front page twice');
  assert.equal(sayReads(['/unknown.json', '/', '/robots.txt', '/llms.txt', '/feed.xml', '/sitemap.xml']), 'one data file, the front page, the rules for robots and three other files');
});

test('The short view of the stored visits: pages both ways, facts from the whole history, and nothing stored is changed', async () => {
  const env = { OWN_VISITS: '{"networks":[64500,"Home Example"],"devices":[{"gpu":"Secret GPU","tz":"Etc/UTC"}],"tunnels":[64501]}' };
  const { hub, db } = await openTelemetryHub(env);
  const edge = (x) => ({ colo: 'SEA', country: 'US', httpProtocol: 'HTTP/3', ...x });
  const send = (client, e) => hub.record({ dpr: 1, hz: 60, vw: 1600, vh: 900, ...client }, edge(e));
  await send({ sid: 'home', kind: 'boot', path: '/', browser: 'Chrome 159.0.1', os: 'Linux' }, { asn: 64500, rawUa: 'Mozilla/5.0 Chrome/159' });
  await send({ sid: 'home', kind: 'vitals', cls: 0.25, fcpMs: 0 }, { asn: 64500, rawUa: 'Mozilla/5.0 Chrome/159' });
  for (const path of ['/llms.txt', '/mcp/method:tools_list']) {
    await send({ sid: 'scope', kind: 'agent_req', path, browser: 'MCPScope' }, { asn: 64502, rawUa: 'MCPScope/1.0', accessMode: 'mcp' });
  }
  const stored = () => JSON.stringify([db.prepare('SELECT * FROM telemetry_events').all(), db.prepare('SELECT * FROM sessions').all()]);
  db.exec("UPDATE telemetry_events SET payload_json = '', summary = 'fcp=0ms lcp=0ms cls=0.25 loaf=1' WHERE seq = 2"); // as in the first days
  const before = stored();
  const all = await hub.getVisitsPage();
  assert.deepEqual(all.events.map((e) => [e[0], all.visitors[e[2]].id, ...e.slice(3)]), [
    [4, 'scope', 'agent_req', '/mcp/method:tools_list'],
    [3, 'scope', 'agent_req', '/llms.txt'],
    [2, 'home', 'vitals', null, 0.25, 0],
    [1, 'home', 'boot'],
  ]);
  assert.deepEqual(all.visitors.map((v) => [v.id, v.own, v.kind, v.name]).sort(), [['home', 1, 'robot', ''], ['scope', undefined, 'directory', 'MCPScope']]);
  assert.deepEqual([all.tools.listed, all.tools.used, all.known['directory:MCPScope'][1]], [['MCPScope'], [], 1]);
  const page = async (o) => { const p = await hub.getVisitsPage(o); return [p.events.map((e) => e[0]), p.has_more_before, p.has_more_after, p.next_before_seq]; };
  assert.deepEqual(await page({ limit: 2 }), [[4, 3], true, false, 3]);
  assert.deepEqual(await page({ limit: 2, before_seq: 3 }), [[2, 1], false, true, 1]);
  assert.deepEqual(await page({ limit: 1, after_seq: 2 }), [[3], true, true, 3]);
  assert.equal(stored(), before);

  assert.doesNotMatch(JSON.stringify(all), /64500|64501|Home Example|Secret GPU/, 'the answer has the mark, and nothing from the secret');
  for (const broken of [undefined, '{"networks":[64500', '{"networks":64500,"devices":[null]}']) {
    env.OWN_VISITS = broken;
    const { visitors, events } = await hub.getVisitsPage();
    assert.deepEqual([events.length, visitors.some((v) => v.own)], [4, false], 'a missing or broken secret only leaves the mark out');
  }
});

test('The visits in Chrome: rows, filters, our own visits and the stored events', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const ts = Date.now() - 60_000;
  const page = {
    first_seq: 1, latest_seq: 4, total_events: 4, first_ts: ts, next_before_seq: 1, has_more_before: false, has_more_after: false, known: {}, tools: null,
    visitors: [{ id: 'a', kind: 'asked', name: 'Claude' }, { id: 'b', own: 1, kind: 'unnamed', name: 'curl' }],
    events: [[4, ts + 30, 1, 'agent_req', '/meta.json'], [3, ts + 20, 1, 'agent_req', '/meta.json'], [2, ts + 10, 0, 'agent_req', '/llms.txt'], [1, ts, 0, 'agent_req', '/']],
  };
  const live = { ...LIVE, '?log=visits': null };
  const { srv, port } = await startStaticServer(live);
  t.after(() => closeServer(srv));
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE_SOCKETS });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#live` });
  const run = (body) => cdp.evalJs(`(async () => {
    const until = async (ok) => { for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 50)); };
    await until(() => document.getElementById('live-col-telemetry'));
    const col = document.getElementById('live-col-telemetry');
    const list = () => col.querySelector('.ls-list')?.textContent || '';
    const pick = (name) => [...col.querySelectorAll('.live-col-bar .fbtn')].find((b) => b.textContent === name).click();
    ${body}
  })()`);
  const failed = await run(`
    await until(() => document.querySelector('[data-live-room="telemetry"]')?.querySelector('.lpt-led'));
    document.querySelector('[data-live-room="telemetry"]').dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
    await until(() => list().includes('Could not load'));
    return list();`);
  assert.equal(failed, 'Could not load the visits. Choose a filter to try again.');
  // The page asks again by itself, for example when the socket connects. Here that answer, a failure too, is still on its way
  // when a filter is chosen.
  await run(`
    const real = window.fetch;
    window.fetch = async (...args) => {
      const answer = await real(...args);
      if (String(args[0]).includes('log=visits')) await new Promise((r) => { window.letGo = r; });
      return answer;
    };
    pick('PEOPLE');
    await until(() => window.letGo);
    window.fetch = real;`);
  live['?log=visits'] = page;
  const all = await run(`
    pick('ALL');
    window.letGo();
    await until(() => col.querySelector('.ls-row'));
    return { rows: [...col.querySelectorAll('.ls-row')].map((n) => ['.ls-tag', '.ls-ref', '.ls-text'].map((part) => n.querySelector(part).textContent.trim()).join(' ')), top: col.querySelector('.live-col-top').textContent, foot: document.getElementById('live-history-telemetry').textContent,
      others: document.getElementById('live-machines').offsetHeight };`);
  assert.deepEqual(all.rows, [
    'OURS 5 of 10 events today came from us. 2 of 4 came from our own browsers, tests and programs. They are folded into this row.\u00a0…',
    'ASKED Someone asked Claude about PhysProof. It read the front page and the short text for AI. It may have been one of us.',
  ].map((s) => (new Date(ts).getDate() === new Date().getDate() ? s : s.replace('today', 'that day'))));
  assert.match(all.foot, /^4 events since /);
  const order = await run(`return ['.live-col-hdr', '.ls-day-strip', '.live-col-bar', '.lv-top', '.ls-list'].map((part) => [...col.querySelectorAll('*')].indexOf(col.querySelector(part)));`);
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'title, chart, filters, rows');
  const flow = await run(`return [...col.querySelectorAll('.ls-row')].map((n) => n.querySelector('.ls-text').getBoundingClientRect().left - n.querySelector('.ls-time').getBoundingClientRect().left);`);
  assert.ok(flow.every((gap) => Math.abs(gap) < 1), `the text starts under the time, with nothing empty beside it: ${flow}`);
  assert.equal(all.others, 0, 'the machines of the other rooms are out of the way');
  assert.equal(all.top, '24 h2 outside · 2 ours…');
  const chart = await run(`
    const strip = col.querySelector('.ls-day-strip'), box = col.querySelector('.lv-top'), filters = () => col.querySelector('.live-col-bar').getBoundingClientRect().top;
    const out = [strip.offsetHeight <= 30, box.offsetHeight, filters()];
    strip.querySelector('.ls-more').click();
    return [...out, box.offsetHeight > 0, filters(), box.querySelector('b').textContent];`);
  assert.deepEqual(chart, [true, 0, chart[2], true, chart[2], 'PEOPLE 2.'], 'the chart has one row, and its details open under the filters');

  const ours = await run(`
    col.querySelector('.ls-row .ls-more').click();
    await until(() => list().includes('curl'));
    return [list(), col.querySelector('.live-col-bar .active').textContent];`);
  assert.ok(ours[0].includes('The program “curl” asked twice. It read the current totals twice.') && ours[1] === 'OURS', ours[0]);

  const raw = await run(`
    pick('RAW');
    await until(() => document.getElementById('live-feed-telemetry').offsetHeight > 0);
    const out = [document.getElementById('live-feed-telemetry').offsetHeight > 0, col.querySelector('.live-stories').hidden];
    pick('PEOPLE');
    await until(() => !col.querySelector('.live-stories').hidden);
    return [...out, col.querySelectorAll('.ls-row').length, col.querySelector('.live-ekg-bar').hidden];`);
  assert.deepEqual(raw, [true, true, 1, true]);
});
