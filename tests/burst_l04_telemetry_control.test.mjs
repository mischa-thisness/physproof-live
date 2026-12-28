// The build telemetry page and the control page: figures, verdicts and names that belong to something else than what is shown.
import assert from 'node:assert/strict';
import test from 'node:test';

import { isErrorLine } from '../public/build_telemetry_ui.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { FAKE_SOCKETS, LIVE } from './helpers/live_messages.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const noChrome = findChromeBinary() ? false : 'No local Chromium/Chrome binary available';

async function openPage(t, hash, live, beforeScripts) {
  const { srv, port } = await startStaticServer(live);
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(findChromeBinary());
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: beforeScripts });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${hash}` });
  const until = async (expression, what) => {
    for (let i = 0; i < 150; i++) {
      if (await cdp.evalJs(`Boolean(${expression})`).catch(() => false)) return;
      await sleep(100);
    }
    assert.fail(what);
  };
  return { cdp, until };
}

test('compiler tail: a count of zero failures is not an error', () => {
  for (const line of ['test result: ok. 3 passed; 0 failed', '120 ok · 0 failed', 'Build completed: 0 errors, 0 failed']) assert.equal(isErrorLine(line), false, line);
  for (const line of ['error: unknown identifier', '10 failed', '1,000 failed', '0 failed, then a timeout', '3 ok · 1 failed', 'Build failed']) assert.equal(isErrorLine(line), true, line);
});

test('telemetry page in Chrome: a run without samples does not show the charts of the run before it', { skip: noChrome }, async (t) => {
  const answer = '?log=builds&room=main&run_id=run-b';
  const { cdp, until } = await openPage(t, '#telemetry', { ...LIVE, [answer]: { room: 'main', build: { ...LIVE[answer].build, samples: [] } } }, FAKE_SOCKETS);
  const texts = `['cpu', 'ram', 'io'].map((k) => document.getElementById('sp-' + k + '-val').textContent)`;
  await until(`${texts}.every((v) => /\\d/.test(v)) && [...document.getElementById('build-run-select').options].some((o) => o.value === 'run-b')`, 'the first run should be shown');
  const drawn = `['cpu', 'ram', 'io'].map((k) => document.getElementById('build-spark-' + k).toDataURL())`;
  const first = await cdp.evalJs(drawn);
  await cdp.evalJs(`(() => { const s = document.getElementById('build-run-select'); s.value = 'run-b'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await until(`document.getElementById('build-panel').hasAttribute('data-no-samples')`, 'the second run should be shown');
  await sleep(300);
  assert.deepEqual(await cdp.evalJs(texts), ['—', '—', '—']);
  const second = await cdp.evalJs(drawn);
  first.forEach((picture, i) => assert.notEqual(second[i], picture, `chart ${i} is empty now`));
  assert.equal(await cdp.evalJs(`document.getElementById('sp-cpu-axis').childElementCount`), 0, 'no time scale without samples');
  await cdp.evalJs(`document.getElementById('build-spark-cpu').dispatchEvent(new PointerEvent('pointermove', { clientX: 400 }))`);
  assert.deepEqual(await cdp.evalJs(texts), ['—', '—', '—'], 'pointing at the empty chart does not bring the old figures back');
});

test('telemetry page in Chrome: the page goes to a build that starts, also if it opened on a run without figures, and stays on one that the reader chose', { skip: noChrome }, async (t) => {
  const hello = LIVE['?message=telemetry'];
  const { samples, modules, ...light } = hello.build;
  const now = hello.build.updated_at + 60_000;
  const at = (run_id, cpu) => ({ ...hello.build, run_id, status: 'running', target: 'Rust build: this site', started_at: now, updated_at: now, finished_at: 0, samples: samples.map((x) => ({ ...x, cpu_pct: cpu })), modules: [] });
  const c = at('run-c', 33), d = at('run-d', 66);
  const runs = [c, ...hello.build.recent_runs];
  // The first message names an ended run without its figures, and what the page then asks for is already the next run.
  const live = {
    ...LIVE, '?message=telemetry': { ...hello, build: light }, '?message=main': { ...LIVE['?message=main'], build: light },
    '?log=builds&room=main': { room: 'main', total_runs: 58, runs, latest: { ...c, recent_runs: runs } },
    '?log=builds&room=main&run_id=run-c': { room: 'main', build: { ...c, recent_runs: runs } },
    '?log=builds&room=main&run_id=run-d': { room: 'main', build: { ...d, recent_runs: [d, { ...c, status: 'completed' }, ...hello.build.recent_runs] } },
  };
  // WEB asks for no build. So the ended run is known before COMPUTE asks for figures, which by address happens only at times.
  const { cdp, until } = await openPage(t, '#telemetry/web', live, FAKE_SOCKETS);
  await until(`document.getElementById('telemetry-view')?.dataset.snapshot === 'here'`, 'the first message should be drawn');
  await sleep(300);
  await cdp.evalJs(`document.getElementById('tel-scope-compute').click()`);
  const shown = `(document.getElementById('build-run-select').value + ' ' + document.getElementById('sp-cpu-val').textContent)`;
  await until(`${shown}.startsWith('run-c 33')`, 'the run at work should be shown with its figures');
  const news = (run_id, status) => cdp.evalJs(`window.__sockets.telemetry.dispatchEvent(new MessageEvent('message', { data: ${JSON.stringify(JSON.stringify({ type: 'build_delta', build_delta: { run_id, status, updated_at: now + 1000, finished_at: status === 'running' ? 0 : now + 1000, samples: [], modules: [] } }))} }))`);
  await news('run-c', 'completed');
  await news('run-d', 'running');
  await until(`${shown}.startsWith('run-d 66')`, 'the next run should take its place');
  await cdp.evalJs(`(() => { const s = document.getElementById('build-run-select'); s.value = 'run-c'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await until(`${shown}.startsWith('run-c 33')`, 'the chosen run should be shown');
  await news('run-d', 'running');
  await sleep(600);
  assert.match(await cdp.evalJs(shown), /^run-c 33/);
});

test('telemetry page in Chrome: a build on the Legion shows its graphics card and its own name, and one on Colab neither', { skip: noChrome }, async (t) => {
  const id = 'local-1798463238-09fe'; // recorded as failed by mistake, so the page corrects it
  const live = JSON.parse(JSON.stringify(LIVE).replaceAll('run-b', id));
  const answer = `?log=builds&room=main&run_id=${id}`;
  const { build } = live[answer];
  const host = { ...build.host, provider: 'Local Workstation', runtime_tier: 'Lenovo Legion (Linux)', machine_type: 'local-legion-24c-62gb-rtx5090', compute_pool: '', cpu_cores: 24 };
  const samples = (build.samples.length ? build.samples : live['?message=telemetry'].build.samples).map((s, i) => ({ ...s, gpu_pct: 10 + i, gpu_mem_gb: 1.5 }));
  const own = { ...build, host, samples, target: 'PhysProof.All + 2 draft files' };
  const { cdp, until } = await openPage(t, '#telemetry', { ...live, [answer]: { room: 'main', build: own } }, FAKE_SOCKETS);
  const look = `(() => ({
    chart: document.getElementById('build-spark-gpu').getClientRects().length,
    row: [...document.querySelectorAll('.build-res tbody th')].map((h) => h.textContent).includes('GPU'),
    cells: [...document.querySelectorAll('#build-spec-grid .sk')].slice(0, 2).map((k) => k.textContent),
    corrected: /CORRECTED/.test(document.getElementById('build-run-badge').textContent),
    logo: document.querySelector('.tel-sec-hdr [data-brand]').dataset.brand,
  }))()`;
  await until(`/\\d/.test(document.getElementById('sp-cpu-val').textContent) && [...document.getElementById('build-run-select').options].some((o) => o.value === '${id}')`, 'the first run should be shown');
  assert.deepEqual(await cdp.evalJs(look), { chart: 0, row: false, cells: ['GOOGLE COLAB TIER / MACHINE', 'CPU MODEL / ARCH / CORES'], corrected: false, logo: '' });
  await cdp.evalJs(`(() => { const s = document.getElementById('build-run-select'); s.value = '${id}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await until(`/\\d %/.test(document.getElementById('sp-gpu-val').textContent)`, 'the graphics card should be shown');
  assert.deepEqual(await cdp.evalJs(look), { chart: 1, row: true, cells: ['CORRECTION', 'OUR OWN COMPUTER'], corrected: true, logo: 'legion' });
  assert.deepEqual(await cdp.evalJs(`[...document.querySelectorAll('.build-target-chips > *')].map((c) => [c.tagName, c.textContent])`), [['BUTTON', 'PhysProof.All'], ['SPAN', '2 draft files']], 'words are no link to a file');
  assert.equal(await cdp.evalJs(`document.documentElement.scrollWidth > innerWidth`), false);
});

test('telemetry page in Chrome: modules that came while a filter hid them do not glow later as new', { skip: noChrome }, async (t) => {
  const now = Date.now();
  const module = (id) => ({ ...LIVE['?message=telemetry'].build.modules[0], id, ts: now - 60_000 + id * 1000, module: `PhysProof.Test.M${id}` });
  const build = { ...LIVE['?message=telemetry'].build, run_id: 'run-live', status: 'running', started_at: now - 60_000, updated_at: now, finished_at: undefined, modules: [module(1), module(2)], recent_runs: [] };
  const keepSockets = `${FAKE_SOCKETS}; { const Fake = window.WebSocket; window.__sockets = []; window.WebSocket = class extends Fake { constructor(url) { super(url); window.__sockets.push(this); } }; }`;
  const live = { ...LIVE, '?message=telemetry': { ...LIVE['?message=telemetry'], build }, '?message=main': { ...LIVE['?message=main'], build }, '?log=builds&room=main': { room: 'main', total_runs: 1, runs: [], latest: build } };
  const { cdp, until } = await openPage(t, '#telemetry', live, keepSockets);
  const names = `[...document.querySelectorAll('#build-modules-body .build-mod-link')].map((b) => b.textContent)`;
  const send = (ids) => `window.__sockets.forEach((s) => s.dispatchEvent(new MessageEvent('message', { data: ${JSON.stringify(JSON.stringify({ type: 'build', build: { ...build, updated_at: now + ids.length, modules: ids.map(module) } }))} })))`;
  const pill = (label) => `[...document.querySelectorAll('#build-mod-bar button')].find((b) => b.textContent.startsWith('${label}')).click()`;
  await until(`${names}.length === 2`, 'the two modules should be listed');
  await cdp.evalJs(pill('FAILED'));
  await until(`${names}.length === 0`, 'the filter should hide them');
  await cdp.evalJs(send([1, 2, 3, 4]));
  await until(`/FAILED/.test(document.querySelector('#build-mod-bar .active').textContent) && /ALL COMPILED \\(4\\)/.test(document.getElementById('build-mod-bar').textContent)`, 'the update should arrive');
  await sleep(2800); // longer than the glow
  await cdp.evalJs(pill('ALL'));
  await until(`${names}.length === 4`, 'all four should be listed');
  await cdp.evalJs(send([1, 2, 3, 4, 5]));
  await until(`${names}.length === 5`, 'the fifth module should arrive');
  assert.deepEqual(await cdp.evalJs(`[...document.querySelectorAll('#build-modules-body .tr-fresh .build-mod-link')].map((b) => b.textContent)`), ['PhysProof.Test.M5'], 'only the module that is new glows');
});

test('control page in Chrome: names of the systems, the V of the trap and the words of the live feed', { skip: noChrome }, async (t) => {
  const { cdp, until } = await openPage(t, '#control', { ...LIVE, '?message=control': { events: [{ text: 'NOT KERNEL VERIFIED: 3 cells failed' }] } }, FAKE_SOCKETS);
  const explainer = `document.getElementById('ctrl-explainer').textContent`;
  const verified = `[...document.querySelectorAll('#ctrl-metrics-body tr')].find((r) => r.textContent.includes('Verified Q4.11'))`;
  await until(`${verified}?.cells[3].textContent`, 'the row of the verified controller should be shown');

  // V falls from 0.34 to almost 0, and the state in the last cell must follow the V of the verified controller
  await until(`/V ≤ 1\\/64|IN B/.test(${verified}.cells[5].textContent)`, 'the row should say that the state is in the trap');
  const shown = await cdp.evalJs(`Number(${verified}.cells[3].textContent)`);
  assert.ok(shown <= 1 / 64, `V=${shown}`);

  const choose = (v) => `(() => { const s = document.getElementById('ctrl-sys-select'); s.value = '${v}'; s.dispatchEvent(new Event('change', { bubbles: true })); return ${explainer}; })()`;
  const well = await cdp.evalJs(choose(0));
  const harmonic = await cdp.evalJs(choose(1));
  assert.match(well, /H = ½p² − ½q² \+ ¼q⁴[^]*V″\(q\)/);
  assert.match(harmonic, /H = ½p² \+ ½ω²q²/);
  for (const text of [well, harmonic]) assert.doesNotMatch(text, /pendulum|Symplectic Euler|ReLU/);

  await cdp.evalJs(`document.getElementById('ctrl-live-btn').click()`);
  await until(`/3 cells failed/.test(document.getElementById('ctrl-t5b-strip').textContent)`, 'the text of the feed should be shown');
  const banner = await cdp.evalJs(`(({ className, textContent }) => ({ className, textContent }))(document.getElementById('ctrl-t5b-strip'))`);
  assert.doesNotMatch(banner.className, /c-pure/);
  assert.match(banner.textContent, /^UNVERIFIED/);
});
