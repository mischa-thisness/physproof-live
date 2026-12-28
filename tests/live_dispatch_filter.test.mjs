import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const enc = new TextEncoder();

test('log.wasm SUB_DISPATCH (12) classification, filter_v2 & non-noise preservation', async () => {
  const bytes = fs.readFileSync(path.join(ROOT, 'public', 'log.wasm'));
  const { instance } = await WebAssembly.instantiate(bytes);
  const e = instance.exports;

  const push = (seq, kind, text, extIdx) => {
    const raw = enc.encode(`${text}\x1fmod model kind #${seq}`);
    const ptr = e.scratch_ptr(raw.length);
    new Uint8Array(e.memory.buffer, ptr, raw.length).set(raw);
    e.push_record(seq, seq * 1000, 0, kind, 0, raw.length, extIdx);
  };

  push(1, 0, 'Live proof session trace attached.', 0); // SUB_STATUS (0)
  push(2, 0, '[DISPATCH|milestone] title=CPT Axiom Refuted | journal=cpt-axiom-false-restated | summary=Replaced.', 1); // SUB_DISPATCH (12)
  push(3, 3, '  continuation line after dispatch should not inherit noise', 2); // SUB_LEAN (3)
  push(4, 0, '  [dispatch|breakthrough] mod=PhysProofOS.SuperoptPQC | title=140M GPU Evals', 3); // SUB_DISPATCH (12)
  push(5, 0, '[DISPATCH] PhysProof.Thermo.Landauer | summary=Plain dispatch tag', 4); // SUB_DISPATCH (12)
  push(6, 0, '[DISPATCH|bad space] invalid trigger stays status', 5); // SUB_STATUS (0)
  push(7, 3, '[DISPATCH|milestone] lean compiler line stays lean', 6); // SUB_LEAN (3)
  push(8, 3, 'warning: unused variable x', 7); // SUB_WARN (8)

  const subPtr = e.subtypes_ptr();
  const subs = Array.from(new Uint8Array(e.memory.buffer, subPtr, 8));
  assert.deepEqual(subs, [0, 12, 3, 12, 12, 0, 3, 8]);

  // Filter strictly to SUB_DISPATCH (descending order)
  const dpHits = e.filter_v2(0, 1 << 12, 0, 1);
  assert.equal(dpHits, 3);
  const dpIdx = Array.from(new Uint32Array(e.memory.buffer, e.matches_ptr(), dpHits));
  assert.deepEqual(dpIdx, [4, 3, 1]);

  // Filter SUB_DISPATCH + keyword "journal="
  const q = enc.encode('journal=');
  new Uint8Array(e.memory.buffer, e.query_ptr(), q.length).set(q);
  const qHits = e.filter_v2(q.length, 1 << 12, 0, 1);
  assert.equal(qHits, 1);
  assert.equal(new Uint32Array(e.memory.buffer, e.matches_ptr(), 1)[0], 1);

  // Exclude noise (bits 8..11) keeps all 3 SUB_DISPATCH records visible and unfoldable
  const noiseMask = (1 << 8) | (1 << 9) | (1 << 10) | (1 << 11);
  const cleanHits = e.filter_v2(0, 0, noiseMask, 1);
  assert.equal(cleanHits, 7, 'All non-noise records including SUB_DISPATCH remain visible');
});

test('live_gap_sync dispatch search operators, dispatch-only list & dedup merge', async () => {
  const {
    parseLiveSearchQuery,
    buildDispatchOnlyItems,
    mergeServerDispatchesIntoItems,
    parseDispatchEvent,
  } = await import('../public/live_gap_sync.js');

  const SIGNAL = 0b1000011111111;
  const NOISE = 0b0111100000000;

  for (const op of ['is:dispatch', 'is:dispatches', 'is:milestone', 'is:milestones', 'is:major']) {
    const p = parseLiveSearchQuery(`${op} journal=`, SIGNAL, NOISE);
    assert.equal(p.includeMask, 1 << 12, `${op} must map to SUB_DISPATCH bit 12`);
    assert.equal(p.freeQuery, 'journal=');
    assert.equal(p.hasExplicitFilter, true);
  }
  const neg = parseLiveSearchQuery('-is:dispatch', SIGNAL, NOISE);
  assert.equal(neg.excludeMask, 1 << 12);

  const dMap = new Map([
    [100, { seq: 100, ts: 1000, kind: 'status', module: 'PhysProof.A', text: '[DISPATCH|milestone] title=Alpha | journal=alpha-1 | summary=Big win' }],
    [500, { seq: 500, ts: 5000, kind: 'status', module: 'PhysProof.B', text: '[DISPATCH|breakthrough] title=Beta CPT | summary=Refuted false axiom' }],
  ]);

  const allItems = buildDispatchOnlyItems(dMap, '', 12);
  assert.deepEqual(allItems.map((it) => it.ev.seq), [500, 100]);
  assert.ok(allItems.every((it) => it.sub === 12));

  const cptItems = buildDispatchOnlyItems(dMap, 'cpt axiom', 12);
  assert.deepEqual(cptItems.map((it) => it.ev.seq), [500]);

  const baseItems = [
    { type: 'ev', ev: { seq: 600, ts: 6000, text: 'error: mismatch' }, sub: 5, inFold: false },
    { type: 'ev', ev: dMap.get(500), sub: 12, inFold: false },
  ];
  const merged = mergeServerDispatchesIntoItems(baseItems, dMap, '', 12);
  assert.deepEqual(merged.map((it) => it.ev.seq), [600, 500, 100], 'Merges missing server dispatches without duplicating seq 500');

  const dp = parseDispatchEvent(dMap.get(100).text);
  assert.equal(dp.trigger, 'milestone');
  assert.equal(dp.journal, 'alpha-1');
});

test('live_search createRoomDispatchLoader fetches kind=dispatch, polls while backfilling & supports paging', async () => {
  const { buildLiveDispatchUrl, createRoomDispatchLoader } = await import('../public/live_search.js');
  assert.equal(buildLiveDispatchUrl({ room: 'main', limit: 200 }), '/?log=live&room=main&kind=dispatch&limit=200');
  assert.equal(buildLiveDispatchUrl({ room: 'lab', beforeSeq: 900, limit: 50 }), '/?log=live&room=lab&kind=dispatch&limit=50&before_seq=900');

  const urls = [];
  const origFetch = globalThis.fetch;
  let call = 0;
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    call++;
    if (call === 1) {
      return {
        ok: true,
        json: async () => ({
          total_events: 1268000,
          has_more_before: true,
          next_before_seq: 1200000,
          dispatch_backfilling: true,
          events: [{ seq: 1264890, ts: 2000, kind: 'status', text: '[DISPATCH|milestone] title=Newest' }],
        }),
      };
    }
    return {
      ok: true,
      json: async () => ({
        total_events: 1268000,
        has_more_before: false,
        next_before_seq: 1000,
        events: [
          { seq: 1000, ts: 1000, kind: 'status', text: '[DISPATCH|breakthrough] title=Earliest' },
          { seq: 1264890, ts: 2000, kind: 'status', text: '[DISPATCH|milestone] title=Newest' },
        ],
      }),
    };
  };

  try {
    const seen = new Map();
    const states = [];
    const loader = createRoomDispatchLoader({
      room: 'main',
      pollDelayMs: 15,
      onEvents: (evs) => { for (const ev of evs) seen.set(ev.seq, ev); },
      onStateChange: (st) => states.push(st),
    });
    loader.ensureLoaded();
    await new Promise((r) => setTimeout(r, 80));
    loader.cancel();

    assert.equal(urls.length, 2, 'Initial fetch + 1 backfill completion poll');
    assert.equal(urls[0], '/?log=live&room=main&kind=dispatch&limit=200');
    assert.deepEqual([...seen.keys()].sort((a, b) => a - b), [1000, 1264890]);
    assert.equal(loader.getState().backfilling, false);
    assert.equal(loader.getState().hasMoreBefore, false);
    assert.ok(states.some((s) => s.backfilling === true) && states.some((s) => s.backfilling === false));
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('LiveTraceRoom server dispatch index, MCP/WebMCP kind="dispatch", journal pull & tips.wasm lfCat:dispatch', async () => {
  const ltrSrc = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  const interopSrc = fs.readFileSync(path.join(ROOT, 'src', 'agent_interop.ts'), 'utf8');
  const webmcpSrc = fs.readFileSync(path.join(ROOT, 'public', 'webmcp.js'), 'utf8');
  const journalSrc = fs.readFileSync(path.join(ROOT, 'public', 'journal.js'), 'utf8');

  assert.ok(ltrSrc.includes('CREATE TABLE IF NOT EXISTS dispatch_events'));
  assert.ok(ltrSrc.includes("if (kindFilter === 'dispatch')"));
  assert.ok(ltrSrc.includes('FROM (SELECT seq FROM dispatch_events'));
  assert.ok(ltrSrc.includes('private backfillDispatchChunk('));
  assert.ok(ltrSrc.includes('INSERT OR IGNORE INTO dispatch_events (seq) VALUES (?)'));

  assert.ok(interopSrc.includes("enum: ['thinking', 'tool', 'lean', 'status', 'dispatch']"));
  assert.ok(webmcpSrc.includes("enum: ['thinking', 'tool', 'lean', 'status', 'dispatch']"));
  assert.ok(journalSrc.includes("fetch('/?log=live&room=main&kind=dispatch&limit=12')"));

  // Verify tips.wasm resolves lfCat:dispatch with dual-layer tooltip (\x1e)
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  const { instance } = await WebAssembly.instantiate(tipsBytes);
  const e = instance.exports;
  const key = enc.encode('lfCat:dispatch');
  new Uint8Array(e.memory.buffer, e.in_ptr(), e.in_cap()).set(key);
  assert.equal(e.resolve(2, key.length, 0), 1, 'tips.wasm must resolve KIND_ATTR lfCat:dispatch');
  const dec = new TextDecoder();
  const body = dec.decode(new Uint8Array(e.memory.buffer, e.res_body_ptr(), e.res_body_len()));
  const title = dec.decode(new Uint8Array(e.memory.buffer, e.res_title_ptr(), e.res_title_len()));
  assert.ok(title.includes('Dispatch') && body.includes('\x1e'), `lfCat:dispatch tooltip must be dual-layer: ${title}`);
});

test('live_search createRoomDispatchLoader: whoever asks while a request is under way gets one more if it fails, and none if it works', async (t) => {
  const { createRoomDispatchLoader } = await import('../public/live_search.js');
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  const waiting = [];
  globalThis.fetch = () => new Promise((resolve) => { waiting.push(resolve); });
  const settled = () => new Promise((r) => setTimeout(r, 0));
  const answer = async (res) => { waiting.shift()(res); await settled(); };
  const failed = { ok: false };
  const works = { ok: true, json: async () => ({ events: [{ seq: 7 }], has_more_before: false }) };
  const seen = [];
  const loader = createRoomDispatchLoader({ room: 'main', onEvents: (evs) => seen.push(...evs.map((ev) => ev.seq)) });

  assert.equal(loader.ensureLoaded(), true);
  await answer(failed);
  assert.equal(waiting.length, 0, 'nobody asked again');

  loader.ensureLoaded();
  assert.equal(loader.ensureLoaded(), false);
  loader.ensureLoaded();
  assert.equal(waiting.length, 1, 'one request at a time');
  await answer(failed);
  assert.deepEqual([waiting.length, loader.getState().loading], [1, true], 'the click counts');
  await answer(failed);
  assert.deepEqual([waiting.length, loader.getState().loading], [0, false], 'and only once');

  loader.ensureLoaded();
  loader.ensureLoaded();
  await answer(works);
  assert.deepEqual([waiting.length, seen], [0, [7]]);
});
