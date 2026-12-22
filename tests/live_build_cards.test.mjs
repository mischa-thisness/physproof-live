import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { groupBuildWaves, parseProofReceipt, parseLeanJobLine, parseProgressTick } from '../public/live_ui.js';
import { BUILD_SILENT_MS, fmtBuildWaveDur, resolveBuildState } from '../public/live_build_wave.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T0 = Date.parse('2026-12-22T08:00:00Z');
const STATUS = 0, THINK = 1, LEAN = 3, BUILT = 4, ERROR = 5;

/** Build newest-first rows from oldest-first [secondsAfterT0, sub, text, runId] tuples. */
function rows(lines) {
  return lines
    .map(([s, sub, text, run_id], i) => ({ type: 'ev', sub, inFold: false, ev: { seq: i + 1, ts: T0 + s * 1000, kind: 'lean', module: '', text, ...(run_id ? { run_id } : {}) } }))
    .reverse();
}
const deps = (nowS, extra = {}) => ({ nowMs: T0 + nowS * 1000, parseProofReceipt, parseLeanJobLine, parseProgressTick, lookupModuleImpact: () => null, ...extra });
const built = (n, m, name, glyph = '✔') => `${glyph} [${n}/${m}] Built PhysProof.Card.${name} (1.5s)`;
const cardsOf = (out) => out.filter((it) => it.type === 'build_wave');
const started = (target) => `Colab build started: ${target} @ 0a1b2c3d4e`;
const ended = (word, target, secs, code) => `Colab build ${word} (${target}) in ${secs}s · 0.031 CU ($0.00) · exit=${code}`;

test('build ids keep two builds apart when their lines interleave', () => {
  const out = groupBuildWaves(rows([
    [0, STATUS, started('PhysProof.A'), 'run-a'],
    [1, STATUS, started('PhysProof.B'), 'run-b'],
    [2, BUILT, built(9000, 9060, 'A1'), 'run-a'],
    [3, BUILT, built(9001, 9060, 'B1'), 'run-b'],
    [4, THINK, 'Watching both builds.'],
    [5, BUILT, built(9003, 9063, 'A2', '⚠'), 'run-a'],
    [6, BUILT, built(9002, 9061, 'B2'), 'run-b'],
    [7, STATUS, ended('completed', 'PhysProof.B', '6.0', 0), 'run-b'],
  ]), new Set(), deps(10));
  const [a, b] = cardsOf(out);
  assert.equal(cardsOf(out).length, 2);
  assert.deepEqual([a.key, a.state, a.target, a.marks], ['bw-run-a', 'active', 'PhysProof.A', [1, 2]]);
  assert.deepEqual([b.key, b.state, b.target, b.marks], ['bw-run-b', 'done', 'PhysProof.B', [1, 1]]);
  assert.equal(b.endDurMs, 6000);
  assert.equal(out[0], a, 'a running build stays above the feed');
  assert.ok(out.some((it) => it.sub === THINK), 'agent rows keep their place');
});

test('older lines without a build id are matched by the Lake counter', () => {
  const out = groupBuildWaves(rows([
    [0, STATUS, started('PhysProof.All')],
    [2, BUILT, built(21000, 21060, 'A1')],
    [20, STATUS, started('PhysProof.Small')],
    [24, BUILT, built(4, 10, 'S1')],
    [25, BUILT, built(21010, 21075, 'A2')],
    [26, BUILT, built(5, 10, 'S2')],
    [27, BUILT, built(21012, 21075, 'A3')],
    [30, STATUS, ended('failed', 'PhysProof.Small', '10.0', 1)],
    [31, BUILT, built(21020, 21080, 'A4')],
  ]), new Set(), deps(40));
  const byTarget = Object.fromEntries(cardsOf(out).map((c) => [c.target, c]));
  assert.equal(cardsOf(out).length, 2);
  assert.deepEqual([byTarget['PhysProof.All'].state, byTarget['PhysProof.All'].builtCount], ['active', 4]);
  assert.deepEqual([byTarget['PhysProof.Small'].state, byTarget['PhysProof.Small'].builtCount], ['failed', 2]);
});

test('a build that was running when tagging began stays one card', () => {
  const lines = [
    [0, STATUS, started('PhysProof.A')],
    [1, BUILT, built(9000, 9060, 'A1')],
    [5, LEAN, 'info: a plain line', 'run-a'],
    [6, BUILT, built(9400, 9460, 'A2'), 'run-a'],
    [9, STATUS, started('PhysProof.A'), 'run-b'],
  ];
  const getRunInfo = () => ({ status: 'running', target: 'PhysProof.A', updated_at: T0 + 9000 });
  const cards = cardsOf(groupBuildWaves(rows(lines), new Set(), deps(10, { getRunInfo })));
  assert.deepEqual(cards.map((c) => [c.key, c.builtCount]), [['bw-run-b', 0], ['bw-run-a', 2]], 'a new start line always opens its own card');
});

test('errors, downloads and lines from outside a build are never absorbed', () => {
  const out = groupBuildWaves(rows([
    [0, STATUS, started('PhysProof.A'), 'run-a'],
    [1, BUILT, built(10, 20, 'A1'), 'run-a'],
    [2, LEAN, 'Downloaded: 3100 file(s) [attempted 3200/9000 = 35%]', 'run-a'],
    [3, ERROR, '✖ [11/20] Building PhysProof.Card.Broken (3.1s)', 'run-a'],
    [4, ERROR, 'error: PhysProof/Card/Broken.lean:4:2: unsolved goals', 'run-a'],
    [5, LEAN, 'x : Nat', 'run-a'],
    [6, ERROR, 'error: build failed', 'run-a'],
    [7, STATUS, ended('failed', 'PhysProof.A', '7.0', 1), 'run-a'],
    [60, LEAN, 'a line printed outside any build'],
  ]), new Set(), deps(70));
  const [card] = cardsOf(out);
  assert.equal(card.state, 'failed');
  assert.equal(card.failedMod, 'PhysProof.Card.Broken');
  const loose = out.filter((it) => it.type === 'ev').map((it) => it.ev.seq);
  assert.deepEqual(loose, [9, 7, 6, 5, 4, 3], 'the goal text stays beside its error');
});

test('every absorbed line is listed when a card is opened', () => {
  const lines = [
    [0, STATUS, started('PhysProof.A'), 'run-a'],
    [1, LEAN, '$ lake build PhysProof.A', 'run-a'],
    [2, BUILT, built(10, 20, 'A1'), 'run-a'],
    [3, LEAN, '✔ [11/20] Replayed PhysProof.Card.A2', 'run-a'],
    [4, BUILT, 'Build completed successfully (20 jobs).', 'run-a'],
    [5, STATUS, ended('completed', 'PhysProof.A', '5.0', 0), 'run-a'],
  ];
  const open = groupBuildWaves(rows(lines), new Set(['bw-run-a']), deps(10));
  assert.deepEqual(open.slice(1).map((it) => it.ev.seq), [6, 5, 4, 3, 2, 1]);
  assert.equal(open[0].jobCount, 1);
  assert.equal(open[0].builtCount, 1);
});

test('a build that goes quiet is marked, and recovers if it reports again', () => {
  const build = { endState: '', lakeState: '', startKnown: true, lastTs: T0 };
  const at = (ms, info = null) => resolveBuildState(build, info, T0 + ms).state;
  assert.equal(at(BUILD_SILENT_MS - 1), 'active');
  assert.equal(at(BUILD_SILENT_MS), 'lost');
  assert.equal(at(BUILD_SILENT_MS, { status: 'running', updated_at: T0 + 60000 }), 'active', 'a heartbeat counts as reporting');
  assert.equal(at(BUILD_SILENT_MS, { status: 'failed', finished_at: T0 + 5000 }), 'failed');
  assert.equal(resolveBuildState({ ...build, endState: 'done', endTs: T0 }, { status: 'running', updated_at: T0 }, T0).state, 'done');
});

test('durations read naturally', () => {
  assert.deepEqual([850, 6000, 59900, 76000, 3599600, 7489000].map(fmtBuildWaveDur), ['850ms', '6.0s', '60s', '1m16s', '1h00m', '2h04m']);
});

test('cards never show a percentage, and a feed too short to scroll loads more history', () => {
  const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
  const cardSrc = read('public', 'live_build_wave.js');
  assert.ok(!cardSrc.includes('progressbar') && !/\$\{[^}]*\}%/.test(cardSrc));
  const uiSrc = read('public', 'live_ui.js');
  assert.match(uiSrc, /function fillShortFeed\(\)/);
  assert.match(uiSrc, /if \(livePaneEl\.hidden\) return;\n\s+fillShortFeed\(\);/);
});

test('the live room stores a build id on each line and upgrades old rooms without rewriting rows', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  assert.ok(src.includes("ALTER TABLE events ADD COLUMN run_id TEXT NOT NULL DEFAULT ''"));
  assert.ok(src.includes("const SCHEMA_VER = '2'"));
  assert.ok(src.includes('INSERT INTO events (ts, kind, module, model, text, run_id) VALUES (?, ?, ?, ?, ?, ?)'));
  assert.ok(!/UPDATE events|DELETE FROM events/i.test(src), 'stored lines are never changed');
});
