// The live rooms, the telemetry hub and the readers around them: cursors, archive list, totals, exact commits, append-only labs.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { openTelemetryHub } from './helpers/telemetry_hub.mjs';

const { LiveTraceRoom, extractLeanModulesFromText } = await import('../src/live_trace_room.ts');
const { TelemetryHub } = await import('../src/telemetry_hub.ts');
const { fetchAllowlistedSource, buildSourceRefCandidates, resolveSourceRepo } = await import('../src/source_registry.ts');
const { processLabPiManifestPut } = await import('../src/lab_manifest_guard.ts');
const { produceBinaryCorpusResponse } = await import('../src/corpus_delta.ts');

const MB2 = 2_000_000;

/** A Durable Object context over `db`. Like Cloudflare, it refuses a stored value over 2 MB. */
function contextFor(db) {
  const exec = (text, ...values) => {
    if (values.some((v) => typeof v === 'string' && Buffer.byteLength(v) > MB2)) throw new Error('string or blob too big');
    if (!values.length && /;\s*\S/.test(text)) {
      db.exec(text);
      return { toArray: () => [], one: () => null };
    }
    const rows = db.prepare(text).all(...values);
    return { toArray: () => rows, one: () => rows[0], [Symbol.iterator]: () => rows[Symbol.iterator]() };
  };
  const ctx = {
    storage: { sql: { exec, databaseSize: 0 }, setAlarm: async () => {}, getAlarm: async () => null },
    blockConcurrencyWhile: (run) => (ctx.ready = run()),
    getWebSockets: () => [],
    setWebSocketAutoResponse() {},
    waitUntil() {},
  };
  return ctx;
}

async function openRoom(env = {}) {
  globalThis.WebSocketRequestResponsePair ||= class {};
  const db = new DatabaseSync(':memory:');
  const ctx = contextFor(db);
  const room = new LiveTraceRoom(ctx, env);
  await ctx.ready;
  return { room, db };
}

const lines = (n, of = (i) => ({ kind: 'lean', text: `line ${i}` })) => Array.from({ length: n }, (_, i) => of(i + 1));

test('an empty forward page of a live room gives the cursor back that was asked for', async () => {
  const { room } = await openRoom();
  await room.ingest({ session_id: 's', active: true, events: lines(20) });
  const { latest_seq } = await room.getEventsPage({});
  for (const extra of [{}, { kind: 'lean' }, { kind: 'dispatch' }, { kind: 'dispatch', query: 'x' }]) {
    const page = await room.getEventsPage({ after_seq: latest_seq, ...extra });
    assert.deepEqual([page.events.length, page.next_after_seq, page.has_more_after], [0, latest_seq, false], JSON.stringify(extra));
  }
  assert.equal((await room.getEventsPage({ after_seq: 0, limit: 5 })).next_after_seq, 5);
});

test('the newest page of dispatches says that more follow only when another dispatch follows', async () => {
  const { room } = await openRoom();
  const dispatches = [3, 6, 9];
  await room.ingest({
    session_id: 's',
    active: true,
    events: lines(20, (i) => (dispatches.includes(i) ? { kind: 'status', text: `[DISPATCH|milestone] title=T${i}` } : { kind: 'lean', text: `line ${i}` })),
  });
  const newest = await room.getEventsPage({ kind: 'dispatch', limit: 2 });
  assert.equal(newest.events.length, 2);
  assert.equal(newest.has_more_after, false);
  const older = await room.getEventsPage({ kind: 'dispatch', before_seq: newest.events[0].seq });
  assert.equal(older.events.length, 1);
  assert.equal(older.has_more_after, true);
});

test('a room goes on archiving when its archive list passes 2 MB, and keeps every entry', async () => {
  const stored = new Map();
  const { room, db } = await openRoom({ CORPUS_R2: { put: async (key, value) => void stored.set(key, value), head: async () => null } });
  const entry = (i) => ({ key: `archive/live/main/events-${i}.ndjson`, min_seq: i, max_seq: i, count: 1, bytes: 1, crc32: '0'.repeat(8), prev_sha256: '0'.repeat(64), sha256: '0'.repeat(64), sealed_at: 1 });
  const before = { stream: 'live:main', updated_at: 1, total_archived_events: 0, archived_up_to_seq: 0, chunks: Array.from({ length: 8000 }, (_, i) => entry(-9000 + i)) };
  const text = JSON.stringify(before);
  assert.ok(text.length < 2_500_000 && text.length > 1_500_000);
  db.prepare("INSERT OR REPLACE INTO archive_state (k, v) VALUES ('manifest', ?)").run(text); // one row, as older versions stored it
  await room.ingest({ session_id: 's', active: true, events: lines(3) });
  const first = await room.syncArchiveToR2('main', true);
  assert.equal(first.archived_up_to_seq, 3);
  await room.ingest({ session_id: 's', active: true, events: lines(2) });
  assert.equal((await room.syncArchiveToR2('main', true)).archived_up_to_seq, 5);
  const list = JSON.parse(stored.get('archive/live/main/manifest.json'));
  assert.equal(list.chunks.length, 8002);
  const rows = db.prepare("SELECT k, v FROM archive_state WHERE k GLOB 'manifest*' ORDER BY k").all();
  assert.ok(rows.length > 1);
  assert.deepEqual(JSON.parse(rows.map((r) => r.v).join('')), list);
});

test('modules under OAI are read from paths and with their build time', async () => {
  assert.deepEqual(extractLeanModulesFromText('error: OAI/NumberTheory/PiExponent/Main.lean:3:1: failed'), ['OAI.NumberTheory.PiExponent.Main']);
  const { room } = await openRoom();
  await room.ingest({ session_id: 's', active: true, events: [{ kind: 'lean', text: 'Built OAI.NumberTheory.PiExponent.Main (12s)' }] });
  const [module] = (await room.getActiveModules()).filter((m) => m.module === 'OAI.NumberTheory.PiExponent.Main');
  assert.equal(module.elapsed_ms, 12000);
});

const edge = { colo: 'DEV', country: 'XX', httpProtocol: 'HTTP/2', rawUa: 'Mozilla/5.0', asOrg: '' };

test('an empty forward page of the telemetry log gives the cursor back that was asked for', async () => {
  const { hub } = await openTelemetryHub();
  for (const kind of ['boot', 'resize', 'gpu', 'vitals']) await hub.record({ sid: 'a', kind }, edge);
  for (const extra of [{}, { query: 'boot' }]) {
    const page = await hub.getEventsPage({ after_seq: 4, ...extra });
    assert.deepEqual([page.events.length, page.next_after_seq], [0, 4], JSON.stringify(extra));
  }
});

test('the totals keep the events of a returning session after a restart', async () => {
  const { hub, db } = await openTelemetryHub();
  await hub.record({ sid: 'a', kind: 'boot' }, edge);
  await hub.record({ sid: 'a', kind: 'resize' }, edge);
  hub.ensureSessionAgg();
  const ctx = contextFor(db);
  const restarted = new TelemetryHub(ctx, {});
  await ctx.ready;
  await restarted.record({ sid: 'a', kind: 'resize' }, edge);
  await restarted.record({ sid: 'a', kind: 'resize' }, edge);
  assert.equal(restarted.ensureSessionAgg().all.eventSum, 4);
  assert.equal(restarted.ensureSessionAgg().all.count, 1);
});

test('a historical row without a protocol does not count as HTTP/3', async () => {
  const { hub, db } = await openTelemetryHub();
  await hub.backfillHistorical([{ ts: 1_700_000_000_000, sid: 'old', kind: 'boot', browser: 'Firefox', colo: 'DEV' }]);
  assert.equal(db.prepare('SELECT http_proto FROM sessions').get().http_proto, 'unknown');
  assert.equal(hub.ensureSessionAgg().all.h3Count, 0);
});

const SHA = '0123456789abcdef0123456789abcdef01234567';

/** Reads a source file from an upstream that holds `files` ("ref/path" to text). Also returns what was asked for. */
async function readSource(t, files, args) {
  const asked = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    const at = new URL(url).pathname.split('/').slice(3).join('/');
    asked.push(at);
    return at in files ? new Response(files[at]) : new Response('', { status: 404 });
  });
  const out = await fetchAllowlistedSource({ userAgent: 'test', ...args });
  t.mock.restoreAll();
  return { out, asked };
}

test('a file at an exact commit is read from that commit or refused', async (t) => {
  const { out } = await readSource(t, { 'main/README.md': 'now' }, { rawPath: 'README.md', repoParam: 'physproof', shaParam: SHA });
  assert.deepEqual([out.ok, out.status, out.ref], [false, 404, SHA]);
  const { pinnedRef } = resolveSourceRepo('mathlib4');
  assert.deepEqual(buildSourceRefCandidates(resolveSourceRepo('mathlib4'), pinnedRef), [pinnedRef]);
});

test('the other paths of a file are tried at an exact commit and at main', async (t) => {
  const moved = await readSource(t, { [`${SHA}/PhysProof/QuantumInfo/X.lean`]: 'x' }, { rawPath: 'QuantumInfo/X.lean', repoParam: 'physproof', shaParam: SHA });
  assert.deepEqual([moved.out.ok, moved.out.path, moved.asked.length], [true, 'PhysProof/QuantumInfo/X.lean', 2]);
  const { pinnedRef } = resolveSourceRepo('mathlib4');
  const cache = await readSource(t, { [`${pinnedRef}/Cache/Main.lean`]: 'x' }, { rawPath: 'Cache.lean', repoParam: 'mathlib4', shaParam: 'main' });
  assert.deepEqual([cache.out.ok, cache.out.path], [true, 'Cache/Main.lean']);
});

test('the size of a source file is counted in bytes', async (t) => {
  const { out } = await readSource(t, { 'main/A.lean': 'α ≤ β\n' }, { rawPath: 'A.lean', repoParam: 'physproof' });
  assert.equal(out.bytes, 10);
});

test('a lab upload cannot rewrite a stored dispatch, and an unreadable stored list refuses every upload', async () => {
  const doc = (dispatches) => JSON.stringify({ schema: 'ppl-lab-pi-v1', append_only: true, dispatches });
  const put = (stored, text) => processLabPiManifestPut(text, { get: async () => ({ text: async () => stored }), put: async () => ({}) }, () => '0');
  const one = { seq: 1, id: 'a', title: 'first', links: ['x'] };
  const two = { seq: 2, id: 'b', title: 'second' };
  assert.equal((await put(doc([one]), doc([one, two]))).status, 200);
  assert.equal((await put(doc([one]), doc([{ title: 'first', links: ['x'], id: 'a', seq: 1 }]))).status, 200);
  assert.equal((await put(doc([one]), doc([{ ...one, title: 'other' }, two]))).status, 409);
  assert.equal((await put(doc([one]), doc([{ ...one, links: ['y'] }]))).status, 409);
  assert.equal((await put('{}', doc([one]))).status, 503);
  assert.equal((await put('null', doc([one]))).status, 503);
});

test('the ETag of a corpus delta is one quoted string', async () => {
  const res = await produceBinaryCorpusResponse({
    dictHex: 'ab',
    deltaEnc: 'dcb',
    getR2: async () => ({ body: 'x', httpEtag: '"abc"' }),
    fetchFallbackAsset: async () => new Response(''),
    securityHeaders: {},
    readonlyAgentHeaders: {},
    withReadonlyAgentHeaders: (r) => r,
  });
  assert.equal(res.headers.get('ETag'), '"abc-dcb"');
});
