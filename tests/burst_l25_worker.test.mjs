// The Worker's public inputs: telemetry anyone can post, cached answers, the live stream, GitHub's push message and uploads.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import test from 'node:test';

import { buildPpleIndex } from './helpers/pple.mjs';
import { openTelemetryHub } from './helpers/telemetry_hub.mjs';
import { ASSETS, serveSite, SYNC_TOKEN } from './helpers/worker.mjs';

const { default: worker } = await import('../src/worker.ts');
const SITE = 'https://physproof.example';

/** Calls the Worker directly and waits for the work it does after answering. */
async function call(env, path, init) {
  const later = [];
  const res = await worker.fetch(new Request(SITE + path, init), { ASSETS, ANALYTICS: { writeDataPoint() {} }, ...env },
    { waitUntil: (work) => later.push(work), passThroughOnException() {} });
  await Promise.all(later);
  return res;
}

/** Runs `work` and returns the lines that it wrote to console.error. */
async function errorsDuring(t, work) {
  const lines = [];
  const mock = t.mock.method(console, 'error', (line) => lines.push(JSON.parse(line)));
  await work();
  mock.mock.restore();
  return lines;
}

test('posted telemetry cannot fill the session rows that the dashboard loads', async () => {
  const { hub, db } = await openTelemetryHub();
  const env = { TELEMETRY_HUB: { getByName: () => hub } };
  const post = async (message) => assert.equal((await call(env, '/', { method: 'POST', body: JSON.stringify(message) })).status, 204);
  const row = (sid) => db.prepare('SELECT payload_json FROM sessions WHERE sid = ?').get(sid).payload_json;

  // What a browser sends arrives unchanged.
  const real = { path: '/', ts: 1, vw: 1200, vh: 800, dpr: 2, hdr: true, browser: 'Chrome', ua: 'u'.repeat(240), glRenderer: 'ANGLE (Größe™)', fullLoadMs: 12.5, wasmComputeMs: 0.4, fontsLoaded: ['Google Sans Code', 'Google Sans Code'] };
  await post({ sid: 'real', kind: 'boot', ...real });
  assert.deepEqual(JSON.parse(row('real')).client, { ...real, sid: 'real', kind: 'boot', endpoints: ['/'] });

  // So does every field that the hub knows, so a new field there is not lost here.
  const hubSrc = fs.readFileSync(new URL('../src/telemetry_hub.ts', import.meta.url), 'utf8');
  const fields = /export interface ClientTelemetryPayload \{(.*?)\n\}/s.exec(hubSrc)[1].matchAll(/^  (\w+)\?: ([^;]+);/gm);
  const sample = { string: 'x', number: 7, boolean: true, 'string[]': ['x'] };
  const all = Object.fromEntries([...fields].map(([, name, type]) => [name, sample[type]]));
  assert.ok(Object.keys(all).length > 80 && !Object.values(all).includes(undefined));
  await post({ sid: 'all', kind: 'boot', ...all });
  assert.deepEqual(Object.keys(all).filter((name) => !(name in JSON.parse(row('all')).client)), []);

  // Junk under any name, of any type, spread over several messages.
  for (let i = 0; i < 5; i++) {
    await post({ sid: 'junk', kind: 'boot', [`x${i}`]: 'x'.repeat(100_000), vw: 'x'.repeat(9000), os: { deep: 'x'.repeat(9000) } });
    await post({ sid: 'junk', kind: 'boot', browser: '\u0001'.repeat(5000), ua: '\ud800'.repeat(5000), fontsLoaded: Array(3000).fill('x'.repeat(20)) });
  }
  assert.ok(row('junk').length < 8000, `the row holds ${row('junk').length} characters`);
  assert.doesNotMatch(row('junk'), /"x\d"|deep/);
});

test('/engine.json?limit=1 does not change what other readers of /engine.json get', async (t) => {
  const stored = new Map();
  globalThis.caches = { default: { match: async ({ url }) => stored.get(url)?.clone(), put: async ({ url }, res) => { stored.set(url, res); } } };
  t.after(() => { delete globalThis.caches; });
  const index = Buffer.from(buildPpleIndex({ episodes: Array.from({ length: 60 }, (_, i) => ({ epoch: i + 1, target: `PhysProof.T${i}` })), cells: [{ label: 'a' }, { label: 'b' }] }));
  const env = {
    CORPUS_R2: { get: async (key) => (key === 'engine/engine.bin' ? new Response(index) : null) },
    LIVE_TRACE: { getByName: () => ({ getStatus: async () => ({}), getBuildHeader: async () => null }) },
    TELEMETRY_HUB: { getByName: () => ({ record: async () => ({}) }) },
  };
  const episodes = async (query) => {
    const res = await call(env, `/engine.json${query}`);
    return [(await res.json()).episodes.length, res.headers.get('X-Edge-Cache')];
  };
  assert.deepEqual(await episodes('?limit=1'), [1, 'MISS']);
  assert.deepEqual(await episodes(''), [50, 'MISS']);
  assert.deepEqual(await episodes('?limit=200'), [60, 'MISS']);
  assert.deepEqual(await episodes('?limit=50'), [50, 'HIT']);
  assert.deepEqual(await episodes('?limit=1'), [1, 'HIT']);
  assert.ok([...stored.keys()].some((url) => url.startsWith(`${SITE}/engine.json?_rev=`)), 'the plain answer keeps the key that an upload purges');
});

test('a reader who leaves while the live stream is connecting leaves no socket and no timer behind', async (t) => {
  let connect;
  const connecting = new Promise((resolve) => { connect = resolve; });
  let asked;
  const isAsked = new Promise((resolve) => { asked = resolve; });
  const calls = [];
  const socket = { accept: () => calls.push('accept'), close: () => calls.push('close'), addEventListener() {} };
  const room = {
    getStatus: async () => null,
    getEventsPage: async () => null,
    fetch: async () => { asked(); await connecting; return { webSocket: socket }; },
  };
  const env = { LIVE_TRACE: { getByName: () => room }, TELEMETRY_HUB: { getByName: () => ({ record: async () => ({}) }) } };
  const res = await call(env, '/?log=live&room=main&format=sse&duration=1');
  const reader = res.body.getReader();
  await reader.read();
  await isAsked;
  const timers = t.mock.method(globalThis, 'setInterval');
  await reader.cancel();
  connect();
  await new Promise((resolve) => { setImmediate(resolve); });
  assert.deepEqual(calls, ['accept', 'close']);
  assert.equal(timers.mock.callCount(), 0);
});

test('a push that cannot be passed on to GitHub is logged', async (t) => {
  const body = JSON.stringify({ ref: 'refs/heads/main', after: 'a'.repeat(40), repository: { full_name: 'x/y' } });
  const headers = { 'X-GitHub-Event': 'push', 'X-Hub-Signature-256': `sha256=${createHmac('sha256', 'hook').update(body).digest('hex')}` };
  const push = (token) => errorsDuring(t, async () => {
    const res = await call({ GITHUB_WEBHOOK_SECRET: 'hook', GITHUB_DISPATCH_TOKEN: token, CORPUS_R2: { put: async () => ({}) } }, '/', { method: 'POST', headers, body });
    assert.equal(res.status, 202);
  });
  const github = t.mock.method(globalThis, 'fetch', async () => new Response('Bad credentials', { status: 401 }));
  t.mock.method(console, 'log', () => {});
  assert.deepEqual((await push('expired')).map((e) => [e.event, e.status]), [['github_dispatch_refused', 401]]);
  assert.deepEqual((await push(undefined)).map((e) => e.event), ['github_dispatch_token_missing']);
  assert.equal(github.mock.callCount(), 1);
  github.mock.mockImplementation(async () => { throw new TypeError('no connection'); });
  assert.deepEqual((await push('good')).map((e) => e.event), ['github_push_forward_err']);
  github.mock.mockImplementation(async () => new Response(null, { status: 204 }));
  assert.deepEqual(await push('good'), []);
});

test('an empty upload or the text null never replaces a good file', async (t) => {
  const stored = { 'riscv/lean-os.json': 'riscv/lean-os.json', 'meta.json': 'head/meta.json', 'rlvr-dossiers.jsonl': 'head/rlvr-dossiers.jsonl', 'epistemic_manifest.json': 'head/epistemic_manifest.json', 'tours.json': 'head/tours.json', 'citation-lock.json': 'head/citation-lock.json' };
  const storage = new Map(Object.values(stored).map((key) => [key, 'good']));
  const site = await serveSite(t, storage);
  const put = (name, body) => fetch(`${site}/`, { method: 'PUT', headers: { Authorization: `Bearer ${SYNC_TOKEN}`, 'X-PhysProof-File': name }, body });
  for (const [name, key] of Object.entries(stored)) {
    for (const body of ['null', '3', '\n', ...(name === 'rlvr-dossiers.jsonl' ? [''] : [])]) {
      assert.equal((await put(name, body)).status, 400, `${name}: ${JSON.stringify(body)}`);
      assert.equal(storage.get(key), 'good', name);
    }
  }
  for (const [name, body] of [['riscv/lean-os.json', '{"qemu_uart":"ℏ ok"}'], ['tours.json', '{"tours":["ℏ"]}'], ['rlvr-dossiers.jsonl', '{"module":"ℏ"}\n{"module":"B"}\n']]) {
    const res = await put(name, body);
    assert.equal(res.status, 200, name);
    assert.equal((await res.json()).bytes, Buffer.byteLength(body), `${name}: the size is in bytes`);
  }
});
