import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ENDED_VISIBLE_MS, buildBlocks, clockText, compiledTwice, createLineNotes, createRoomPulse, curveOf, filesPerBlock, filesPerHour,
  libraryNote, pickRuns, placeOf, plainName, splitDescription, targetName,
} from '../public/live_machines.js';

const NOW = 1_800_000_000_000;
const MIN = 60_000;
/** As in app.js: a running build that has been silent for five minutes is stalled. */
const statusOf = (r) => (r.status === 'running' && NOW - r.updated_at > 5 * MIN ? 'stalled' : r.status);

test('names: builds, files and libraries are said in words', () => {
  assert.equal(targetName('PhysProof.All'), 'The whole library');
  assert.equal(targetName('PhysProof.Validation.RootGates + PhysProof @ b43c2eda'), 'The final check and 1 more');
  assert.equal(targetName('PhysProof.Physics.Quantum.PBRTheorem'), 'PBR Theorem');
  assert.equal(targetName(''), 'A build');
  assert.equal(plainName('PhysProof.Geometry.NormedAtlasSpecialUnitary'), 'Normed Atlas Special Unitary');
  assert.equal(libraryNote('OAI.NumberTheory.PiExponent.Cohomology.CechLinear'), 'openai-math, number theory');
  assert.deepEqual(splitDescription('The E8 root system — `Roots.lean` lists all 240 roots', 'PhysProof.X.Roots'), {
    title: 'The E8 root system', note: 'Roots.lean lists all 240 roots',
  });
  assert.deepEqual(splitDescription('', 'PhysProof.X.TaoICM'), { title: 'Tao ICM', note: '' });
});

test('blocks: every file is in exactly one block and the bar never outgrows its row', () => {
  for (const total of [1, 71, 72, 73, 1449, 7875, 90_000]) {
    const { per, blocks } = buildBlocks(Array(total).fill('ours'));
    assert.equal(blocks.length, Math.ceil(total / per));
    assert.ok(blocks.length <= 72, `${total} files give ${blocks.length} blocks`);
  }
  assert.equal(filesPerBlock(1449), 50);
  assert.deepEqual(buildBlocks(['ours', 'lib', 'gap'], 2).blocks, ['ours', 'lib', 'gap', 'wait', 'wait']);
  const many = [...Array(60).fill('ours'), ...Array(59).fill('lib'), 'gap', ...Array(24).fill('lib')];
  assert.deepEqual(buildBlocks(many).blocks.slice(29, 31), ['ours', 'lib']);
  assert.equal(buildBlocks(many).blocks[59], 'gap', 'one known gap is enough to show in a block of two');
});

test('speed: files over the time that really passed', () => {
  // 25-26 December: 1,375 files in 45 minutes on eight cores. The old figure divided by the added-up compile times.
  assert.equal(filesPerHour(1375, 45 * MIN), 1830);
  assert.equal(filesPerHour(3, 30_000), undefined, 'the first minute is only set-up');
  assert.equal(filesPerHour(0, 45 * MIN), undefined);
  assert.equal(clockText(44 * MIN + 58_000), '44m 58s');
  assert.equal(clockText(86 * MIN), '1h 26m');
});

test('rows: all running builds, then the newest that ended within a quarter of an hour', () => {
  const run = (run_id, status, startedMin, updatedMin) => ({ run_id, status, started_at: NOW - startedMin * MIN, updated_at: NOW - updatedMin * MIN });
  const runs = [
    run('late', 'running', 5, 0), run('early', 'running', 90, 0), run('silent', 'running', 60, 9),
    run('old', 'completed', 200, 16), run('done', 'completed', 100, 3), run('gone', 'failed', 100, 12),
  ];
  assert.deepEqual(pickRuns(runs, statusOf, NOW).map((r) => r.run_id), ['early', 'late', 'done', 'silent']);
  assert.equal(ENDED_VISIBLE_MS, 15 * MIN);
});

test('waiting and errors come from the lines, and only the newest line counts', () => {
  const notes = createLineNotes();
  const line = (seq, text, run_id = 'r1') => notes.note({ seq, text, run_id, model: 'Claude' });
  line(20, '✔ [23253/23370] Built OAI.NumberTheory.PiExponent.Analysis.DyadicSummation (2.1s)');
  line(10, '✔ [100/23000] Built OAI.X.Older (2.1s)');
  line(21, '✖ [23254/23370] Building PhysProof.Bad (1.0s)');
  line(22, 'error: PhysProof/Bad.lean:3:1: unsolved goals');
  line(23, '✔ [1/2] Built A.B (1s)', '');
  assert.deepEqual(notes.get('r1'), { seq: 21, waiting: 116, failed: new Set(['PhysProof.Bad']), failedAt: 0, model: 'Claude' });
  assert.equal(notes.get(''), null);
});

test('curves: over the whole run, a missing value is no zero, and files are counted per stretch of time', () => {
  const hour = 60 * MIN;
  const flat = curveOf([[NOW, 50], [NOW + hour / 2, null], [NOW + hour, 100]], NOW, NOW + hour, { top: 100 });
  assert.deepEqual(flat, [[0, 0.5], [1, 1]]);
  const pace = curveOf([[NOW + 1, 1], [NOW + 2, 1], [NOW + hour, 1]], NOW, NOW + hour, { sum: true });
  assert.equal(pace.length, 60);
  assert.deepEqual([pace[0], pace[30][1], pace[59]], [[0, 1], 0, [1, 0.5]]);
  assert.deepEqual(curveOf([], NOW, NOW + hour), []);
  assert.deepEqual(curveOf([[NOW, 1]], NOW, NOW), [], 'no time has passed');
});

test('places: Colab with its pool, or one of our own computers', () => {
  assert.equal(placeOf({ provider: 'Google Colab', compute_pool: 'U2', cpu_cores: 8 }), 'Colab U2 · 8 cores');
  assert.equal(placeOf({ provider: 'Local Workstation', cpu_cores: 24 }), 'Local · 24 cores');
  const legion = { provider: 'Local Workstation', machine_type: 'local-legion-24c-62gb-rtx5090', runtime_tier: 'Lenovo Legion (Linux)', cpu_cores: 24 };
  assert.equal(placeOf(legion), 'Legion · 24 cores');
  assert.equal(placeOf({ ...legion, machine_type: 'local-macbook-12c-17gb', runtime_tier: 'MacBook (Linux)', cpu_cores: 12 }), 'MacBook · 12 cores');
  assert.equal(placeOf({}), '');
});

test('files compiled twice are counted once each', () => {
  const run = (...mods) => ({ modules: mods.map((module) => ({ module })) });
  assert.equal(compiledTwice([run('A', 'B', 'B'), run('B', 'C'), run('B', 'C', 'D')]), 2);
  assert.equal(compiledTwice([run('A', 'A')]), 0, 'the same machine twice is not two machines');
});

test('a tab glows for a room that is not open, and TELEMETRY only for someone else', async () => {
  const answers = {
    '/?log=status': { rooms: { lab: { status: { active: true } }, soc: { status: { active: false } }, 'lean-os': null } },
    '/?log=telemetry-summary': { totals: { active_sessions: 1 } },
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => ({ ok: true, json: async () => answers[url] });
  let watching = true;
  try {
    const rooms = { main: { ch: { session: { active: true } } }, lab: { ch: { session: null } }, soc: { ch: {} }, 'lean-os': { ch: {} } };
    const pulse = await new Promise((resolve) => {
      const p = createRoomPulse({ rooms, isSessionLive: (s) => Boolean(s?.active), isWatching: () => watching, onChange: () => resolve(p) });
      p.refresh();
    });
    assert.deepEqual(['main', 'lean-os', 'soc', 'lab', 'telemetry'].map(pulse.isLive), [true, false, false, true, false]);
    watching = false;
    pulse.refresh(); // stops the timer
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('the panel is called LIVE, has no FOCUS row, and marks activity only on the left of a tab', () => {
  const read = (f) => fs.readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
  const html = read('index.html');
  assert.ok(html.includes('data-tip-key="hdr.live">LIVE</span>'));
  assert.ok(!/PHYSPROOF LEAN|live-intel-bar/.test(html));
  assert.ok(!read('live_intel.css').includes('.is-streaming::after'));
  assert.match(read('live_panel.css'), /\.is-streaming \.lpt-led\{[^}]*live-throb/);
});
