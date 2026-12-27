import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { groupBuildWaves, parseProofReceipt, parseLeanJobLine, parseProgressTick } from '../public/live_ui.js';
import { BUILD_SILENT_MS, describeBuild, fmtBuildWaveDur, resolveBuildState } from '../public/live_build_wave.js';
import { LineClassifier, addTally, emptyTally, parseTally, tallyLines } from '../src/build_tally.ts';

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

/** A build as Lake prints it: clean, warned, informational and cached modules, with multi-line notices. */
function printedBuild(run_id, modules) {
  const lines = [];
  for (let i = 0; i < modules; i++) {
    const at = `[${100 + i}/${modules + 120}]`;
    const mod = `PhysProof.Tally.M${i}`;
    if (i % 5 === 1) {
      lines.push(`⚠ ${at} Built ${mod} (2.1s)`);
      lines.push(`warning: PhysProof/Tally/M${i}.lean:3:0: unused variable \`h\``);
      lines.push('  [linter.unusedVariables]', '');
      lines.push('Note: This linter can be disabled with `set_option linter.unusedVariables false`');
    } else if (i % 5 === 2) lines.push(`ℹ ${at} Built ${mod} (900ms)`);
    else if (i % 5 === 3) lines.push(`✔ ${at} Replayed ${mod}`);
    else lines.push(`✔ ${at} Built ${mod} (1.2s)`);
  }
  return lines.map((text) => ({ kind: 'lean', module: '', model: '', text, run_id }));
}
const logWasm = new WebAssembly.Module(fs.readFileSync(path.join(ROOT, 'public', 'log.wasm')));

test('the server counts a build exactly as a fully loaded feed does', () => {
  const a = printedBuild('run-a', 60);
  const b = printedBuild('run-b', 25);
  // Two builds arrive in alternating batches.
  const batches = [];
  for (let i = 0, j = 0; i < a.length || j < b.length; i += 13, j += 7) batches.push(a.slice(i, i + 13), b.slice(j, j + 7));
  const all = batches.flat().map((e, i) => ({ ...e, seq: i + 1, ts: T0 + i * 10 }));
  const classifier = new LineClassifier(logWasm);
  const totals = { 'run-a': emptyTally(), 'run-b': emptyTally() };
  const subs = [];
  let at = 0;
  for (const { length } of batches) {
    const lines = all.slice(at, at + length);
    // Half-way through, the room restarts and has to pick up its context from the stored lines.
    if (at > all.length / 2 && !totals.restarted) {
      totals.restarted = true;
      classifier.reset();
      classifier.prime(all.slice(Math.max(0, at - 200), at));
    }
    const s = classifier.classify(lines);
    subs.push(...s);
    for (const run of ['run-a', 'run-b']) totals[run] = addTally(totals[run], tallyLines(lines, s, (l) => l.run_id === run));
    at += length;
  }
  const items = [];
  for (let i = all.length - 1; i >= 0; i--) {
    const sub = subs[i];
    if (sub < 8) {
      items.push({ type: 'ev', sub, inFold: false, ev: all[i] });
      continue;
    }
    const prev = items.at(-1);
    const fold = prev?.type === 'fold' && prev.run === all[i].run_id ? prev : { type: 'fold', run: all[i].run_id, count: 0, counts: { warn: 0, note: 0, hint: 0, step: 0 }, latestTs: all[i].ts, maxSeq: all[i].seq };
    if (fold !== prev) items.push(fold);
    fold.key = all[i].seq;
    fold.count++;
    fold.counts[{ 8: 'warn', 9: 'note', 10: 'hint', 11: 'step' }[sub]]++;
  }
  const cards = cardsOf(groupBuildWaves(items, new Set(), deps(60)));
  assert.deepEqual(cards.map((card) => card.run).sort(), ['run-a', 'run-b'], 'the feed shows one card for each build');
  for (const card of cards) {
    const { warn, note, hint } = card.notices;
    assert.deepEqual(totals[card.run], { built: card.builtCount, built_warn: card.warnBuiltCount, cached: card.jobCount, warn, note, hint });
  }
  assert.deepEqual([totals['run-a'].built, totals['run-a'].built_warn, totals['run-a'].warn, totals['run-b'].built], [48, 12, 12, 20]);
});

test('a card shows the whole build even when only its last lines are loaded', () => {
  const [card] = cardsOf(groupBuildWaves(rows([
    [900, BUILT, built(9000, 9060, 'A1', '⚠'), 'run-a'],
    [901, BUILT, built(9001, 9060, 'A2'), 'run-a'],
    [902, STATUS, ended('completed', 'PhysProof.A', '902.0', 0), 'run-a'],
  ]), new Set(), deps(910)));
  const seen = describeBuild(card, null, T0 + 910000);
  assert.deepEqual([seen.tally, seen.warnBuilt], ['2+ modules', 1], 'without totals, the count is a minimum');
  const run = { status: 'completed', module_count: 608, tally: { built: 7520, built_warn: 1048, cached: 347, warn: 2874, note: 1928, hint: 7006 } };
  const full = describeBuild(card, run, T0 + 910000);
  assert.equal(full.tally, '7,520 modules');
  assert.equal(full.warnBuilt, 1048);
  assert.deepEqual(full.notices, { warn: 2874, note: 1928, hint: 7006 });
  assert.equal(describeBuild(card, { ...run, tally: { ...run.tally, partial: true } }, T0 + 910000).tally, '7,520+ modules');
  assert.equal(describeBuild(card, { ...run, module_count: 0, tally: { ...emptyTally() } }, T0 + 910000).tally, '2 modules', 'totals that lag behind never lower a count');
});

test('stored totals read back, and runs without tagged lines have none', () => {
  assert.equal(parseTally(''), undefined);
  assert.equal(parseTally('{}'), undefined);
  assert.equal(parseTally('not json'), undefined);
  assert.deepEqual(parseTally('{"built":3}'), { ...emptyTally(), built: 3 });
  assert.equal(addTally({ ...emptyTally(), partial: true }, emptyTally()).partial, true);
});

test('cards never show a percentage, and a feed too short to scroll loads more history', () => {
  const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8');
  const cardSrc = read('public', 'live_build_wave.js');
  assert.ok(!cardSrc.includes('progressbar') && !/\$\{[^}]*\}%/.test(cardSrc));
  const uiSrc = read('public', 'live_ui.js');
  assert.match(uiSrc, /function fillShortFeed\(\)/);
  assert.match(uiSrc, /if \(livePaneEl\.hidden \|\| storiesShown\(\)\) return;\n\s+fillShortFeed\(\);/);
});

test('the live room stores a build id on each line and upgrades old rooms without rewriting rows', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  assert.ok(src.includes("ALTER TABLE events ADD COLUMN run_id TEXT NOT NULL DEFAULT ''"));
  assert.ok(src.includes("const SCHEMA_VER = '4'"));
  assert.ok(src.includes('INSERT INTO events (ts, kind, module, model, text, run_id) VALUES (?, ?, ?, ?, ?, ?)'));
  assert.ok(src.includes("ALTER TABLE build_runs ADD COLUMN tally_json TEXT NOT NULL DEFAULT ''"));
  assert.ok(!/UPDATE events|DELETE FROM events/i.test(src), 'stored lines are never changed');
});
