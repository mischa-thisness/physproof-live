// What agents did must stay in the feed while a build sends thousands of lines.
import { openLiveRoom } from './helpers/telemetry_hub.mjs'; // first: it resolves the imports of `src/`
import test from 'node:test';
import assert from 'node:assert/strict';
import { runPy } from './helpers/run_py.mjs';

const T0 = 1798330000000;

test('the server finds the lines of agents behind a long build, page by page', async () => {
  const { room, db } = await openLiveRoom();
  const add = db.prepare("INSERT INTO events (ts, kind, module, model, text, run_id) VALUES (?, ?, '', 'Gemini', ?, '')");
  db.exec('BEGIN');
  for (let i = 1; i <= 120_000; i++) add.run(T0 + i, i % 20_000 === 7 ? 'thinking' : 'lean', `line ${i}`);
  db.exec('COMMIT');
  db.exec("UPDATE session_meta SET first_seq = 1, latest_seq = 120000, total_events = 120000");
  await room.ingest({ events: [{ kind: 'status', text: 'the last line', ts: T0 + 120_001 }] });

  const seen = [];
  const from = [];
  for (let before; ;) {
    const page = await room.getEventsPage({ kind: 'thinking', before_seq: before });
    seen.unshift(...page.events.map((e) => e.seq));
    from.push(page.scanned_from_ts - T0);
    if (!page.has_more_before) break;
    before = page.next_before_seq;
  }
  assert.deepEqual(seen, [7, 20_007, 40_007, 60_007, 80_007, 100_007]);
  assert.deepEqual(from, [70_002, 20_002, 1], 'and says how far back it has looked');

  const small = await room.getEventsPage({ kind: 'thinking', limit: 1 });
  assert.deepEqual([small.events.map((e) => e.seq), small.next_before_seq, small.has_more_before], [[100_007], 100_007, true]);
});

test('a note is stored as a draft and leaves the state of the room alone', async () => {
  const [event, claim] = runPy(`
import json, live_note
out = [live_note.note_event("Open axioms", "5 of 6 files compile", ts_ms=${T0})]
try: live_note.note_event("Open axioms", "We proved the last one.")
except ValueError as err: out.append(str(err))
print(json.dumps(out))`);
  assert.equal(event.text, 'Open axioms: 5 of 6 files compile. This is a draft that nobody has reviewed yet.');
  assert.match(claim, /claims a result/);

  const { room } = await openLiveRoom();
  await room.ingest({ events: [event] });
  assert.equal((await room.getStatus()).active, false, 'nothing compiles here');
  await room.ingest({ session_id: 'build', active: true, active_module: 'PhysProof.All', model: 'Claude', events: [] });
  const before = await room.getStatus();
  await room.ingest({ events: [event] });
  const after = await room.getStatus();
  assert.deepEqual([after.session_id, after.active, after.active_module, after.updated_at], ['build', true, 'PhysProof.All', before.updated_at]);
  assert.equal((await room.getEventsPage({ kind: 'thinking' })).events.at(-1).module, 'note:open-axioms');
});
