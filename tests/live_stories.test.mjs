import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectJournal, collectPictures } from '../scripts/build_live_pictures.mjs';
import {
  STORY_FILTERS, binsOfDay, createLineStories, firstSentences, loadRunsSince, matchesStory, spanText, storiesFromDispatches, storiesFromRuns, storiesToActOn,
  storyFromPictures, withJournal } from '../public/live_stories.js';
import { shortRef } from '../public/live_machines.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = (...p) => JSON.parse(fs.readFileSync(path.join(ROOT, ...p), 'utf8'));
const MIN = 60000;
const NOW = 1798259520000;
const statusOf = (r) => r.status;

test('every milestone has a plain entry, at its own time and with a known tag', () => {
  const { stories: byHand, through } = json('public', 'data', 'live-stories.json');
  const { entries } = json('public', 'data', 'live-journal.json');
  assert.deepEqual(entries, collectJournal(), 'node scripts/build_live_pictures.mjs');
  const stories = withJournal(byHand, entries).sort((a, b) => b.ts - a.ts);
  const byEntry = new Map(stories.filter((s) => s.entry && !s.room).map((s) => [s.entry, s]));
  const milestones = json('chronicle', 'milestones.json');
  for (const m of Array.isArray(milestones) ? milestones : milestones.milestones) {
    assert.ok(byEntry.has(m.id), `${m.id} needs "feed": {tag, title, text}: a plain title and one or two sentences for the live feed`);
    assert.equal(byEntry.get(m.id).ts, Date.parse(m.date_utc), m.id);
  }
  assert.ok(through.main > 0);
  assert.equal(new Set(stories.map((s) => s.id)).size, stories.length);
  for (const s of stories) {
    assert.ok(STORY_FILTERS.slice(2).some((f) => matchesStory(s, f)), `${s.id} is under no filter`);
    assert.ok(s.title.length <= 110 && /[.?!]$/.test(s.title), s.title);
    assert.ok(s.body.length <= 260, s.id);
    assert.ok(!/[—→]/.test(JSON.stringify(s)), `${s.id} should use whole sentences`);
  }
});

test('a card that was sent with a mistake is replaced by its entry, and the entry says what was corrected', () => {
  const { stories, through } = json('public', 'data', 'live-stories.json');
  for (const [entry, day] of [['os-boots-on-proved-processor', '27 December'], ['dark-energy-as-counting-noise-tested', '28 December']]) {
    const sent = { seq: through.main + 1, ts: NOW, module: '', text: `[DISPATCH|milestone] title=It boots | journal=${entry} | summary=With a tag that shows any change.` };
    assert.equal(storiesFromDispatches([sent], { through: through.main }).length, 1);
    assert.deepEqual(storiesFromDispatches([sent], { through: through.main, entries: new Set(stories.map((s) => s.entry)) }), []);
    assert.deepEqual(stories.find((s) => s.entry === entry).more.map(([head]) => head), [`Corrected on ${day}`]);
  }
});

test('an entry of the journal is in the feed once: by hand, or else with the words that it brings', () => {
  const journal = [{ id: 'a', ts: 5, tag: 'AHA', title: 'New words.', text: 'Text.' }, { id: 'b', ts: 6, tag: 'PHYSICS', title: 'B.', text: 'T.' }];
  const all = withJournal([{ id: 'x', entry: 'a', title: 'By hand.' }], journal);
  assert.deepEqual(all.map((s) => [s.entry, s.title]), [['a', 'By hand.'], ['b', 'B.']]);
  const sent = { seq: 9, ts: 7, text: '[DISPATCH|milestone] title=B | journal=b | summary=S.' };
  assert.deepEqual(storiesFromDispatches([sent], { entries: new Set(all.map((s) => s.entry)) }), [], 'the card that the site sent is the same news');
});

test('a card of an agent keeps its kind, and says that it is a draft', () => {
  const [s] = storiesFromDispatches([{ seq: 9, ts: 7, model: 'Claude', text: '[DISPATCH|card] title=T. | tag=DEAD END | plain=Three layers were not enough. | say=The sum still grows. | draft=1 | summary=The sum still grows.' }]);
  assert.deepEqual([s.tag, s.title, s.body, s.isDraft], ['DEAD END', 'Three layers were not enough.', 'The sum still grows.', true]);
});

test('the pictures are the ones on the reviewed pages', () => {
  assert.deepEqual(json('public', 'data', 'live-pictures.json'), collectPictures());
});

test('filters: a breakthrough is an aha moment and physics, and words must all be there', () => {
  const s = { tag: 'BREAKTHROUGH', title: 'Quarks stay locked together.', body: 'Proved on a grid.' };
  assert.deepEqual(STORY_FILTERS.filter((f) => matchesStory(s, f)), ['TOP', 'ALL', 'PHYSICS', 'AHA']);
  assert.deepEqual(STORY_FILTERS.filter((f) => matchesStory({ tag: 'AHA', title: '', body: '' }, f)), ['TOP', 'ALL', 'AHA']);
  const under = (tag, more) => STORY_FILTERS.filter((f) => matchesStory({ tag, title: '', body: '', ...more }, f));
  for (const tag of ['FINDING', 'SURPRISE', 'DEAD END']) assert.deepEqual(under(tag), ['TOP', 'ALL', 'AHA']);
  assert.deepEqual(under('RECAP'), ['TOP', 'ALL', 'DISPATCH']);
  assert.deepEqual([under('WORK'), under('STOPPED'), under('BUILT', { isRoutine: true }), under('BUILT')], [['ALL', 'AGENTS'], ['ALL', 'BUILDS'], ['ALL', 'BUILDS'], ['TOP', 'ALL', 'BUILDS']], 'the routine is under ALL');
  assert.ok(matchesStory(s, 'ALL', 'grid quarks') && !matchesStory(s, 'ALL', 'grid leptons'));
});

test('a build with many targets takes one name and a count in its column', () => {
  assert.equal(shortRef('PhysProof.Validation.Shards.Wave1Gates + PhysProof.Validation.Shards.Wave2AGates + PhysProof.All'), 'PhysProof.Validation.Shards.Wave1Gates +2');
  assert.equal(shortRef('PhysProof.All'), 'PhysProof.All');
  assert.equal(shortRef(undefined), '');
});

test('times and first sentences', () => {
  assert.deepEqual([spanText(45e3), spanText(61e3), spanText(24 * MIN), spanText(205 * MIN)], ['45 s', '1 min 1 s', '24 min', '3 h 25 min']);
  assert.deepEqual(firstSentences('One. Two is longer. Three.', 20), ['One. Two is longer.', 'Three.']);
  const [head, rest] = firstSentences(`${'word '.repeat(100)}end.`, 50);
  assert.ok(head.length <= 52 && head.endsWith(' …') && rest.endsWith('end.'));
});

test('new dispatches: plain fields win, old ones and repeats are left out', () => {
  const ev = (seq, text) => ({ seq, ts: NOW + seq, kind: 'status', text, model: 'Claude' });
  const list = storiesFromDispatches([
    ev(5, '[DISPATCH|milestone] title=Old | summary=Before the file.'),
    ev(11, '[DISPATCH|milestone] title=WAVE 7 CLOSED | summary=Long and full of jargon. | tag=PHYSICS | plain=Light bends twice as much. | say=As Einstein said.'),
    ev(12, '[DISPATCH|milestone] title=No end mark | summary=It says something.'),
    ev(13, '[DISPATCH|milestone] title=No end mark | summary=It says something.'),
    ev(15, '[DISPATCH|build_wave] PhysProof.All | delta=+5 built, 3m | summary=All reached checkpoint (+5 built, 3m) using simp.'),
    ev(14, '[DISPATCH|milestone] title=In the file | summary=Known. | journal=known-one'),
  ], { through: 10, entries: new Set(['known-one']) });
  assert.deepEqual(list.map((s) => [s.tag, s.title, s.body]), [
    ['PHYSICS', 'Light bends twice as much.', 'As Einstein said.'],
    ['DISPATCH', 'No end mark.', 'It says something.'],
  ]);
  assert.deepEqual(list[0].more, [['As it was sent', 'Long and full of jargon.']]);
});

test('builds: only an error line makes one failed, and short ones of a day share an entry', () => {
  const run = (run_id, status, built, minutes, target = 'PhysProof.All') => ({ run_id, status, target, started_at: NOW - minutes * MIN, finished_at: NOW, tally: { built } });
  const notes = { bad: { failed: new Set(['PhysProof.Bad']) } };
  const out = storiesFromRuns([
    run('ok', 'completed', 2280, 98), run('gate', 'completed', 1, 24, 'PhysProof.Validation.RootGates'), run('cut', 'failed', 40, 30), run('bad', 'failed', 40, 30),
    run('s1', 'completed', 3, 1), run('s2', 'failed', 2, 1), run('now', 'running', 500, 30), run('empty', 'completed', 0, 30),
  ], { statusOf, notesOf: (id) => notes[id] });
  const [late] = storiesFromRuns([{ ...run('late', 'completed', 2280, 98), elapsed_s: 90 * 60 }], { statusOf });
  assert.match(late.body, / in 1 h 30 min\.$/, 'the recorded time, not the time until the end was reported');
  const [now] = out.splice(out.findIndex((s) => s.id === 'rnow'), 1);
  assert.deepEqual([now.tag, now.body, now.ts], ['BUILDING', '500 files so far, after 30 min.', NOW], 'one at work has an entry too');
  assert.match(now.title, /is compiling\.$/);
  assert.deepEqual(out.map((s) => [s.id.slice(0, 5), s.tag]), [['rok', 'BUILT'], ['rgate', 'CHECKED'], ['rcut', 'STOPPED'], ['rbad', 'FAILED'], [out[4].id.slice(0, 5), 'BUILT']]);
  assert.deepEqual(out.filter((s) => matchesStory(s, 'TOP')).map((s) => s.id), ['rok'], 'a check that repeats one file is routine');
  assert.equal(out[0].body, '2,280 files in 1 h 38 min.');
  assert.ok(!/fail/i.test(out[2].title + out[2].body), 'a stopped build is not called failed');
  assert.equal(out[4].title, '2 short builds.');
  assert.deepEqual([out[4].tech, out[4].built], [['Σ 2 runs < 100 built, < 10 min', '5 files · 1 completed · 1 not completed'], undefined], 'the sum stands in the text, not alone in a column');
  assert.equal(out[4].body, '1 finished, 1 did not. 5 files compiled altogether.');
});

test('a build at work that has a row above the list is not in it a second time, and its result is', () => {
  const run = (run_id, status) => ({ run_id, status, target: 'PhysProof.All', started_at: NOW - 98 * MIN, updated_at: NOW, tally: { built: 2280 } });
  const tags = (runs, isAbove) => storiesFromRuns(runs, { statusOf, isAbove }).map((s) => [s.id, s.tag]);
  const isAbove = (id) => id === 'one';
  assert.deepEqual(tags([run('one', 'running'), run('two', 'running')], isAbove), [['rtwo', 'BUILDING']], 'one that is not above stays');
  assert.deepEqual(tags([run('one', 'completed')], isAbove), [['rone', 'BUILT']]);
});

test('things worth doing: only builds side by side did work twice, and only a running one can be stopped', () => {
  const mods = (from, n, ms = 1000) => Array.from({ length: n }, (_, i) => ({ module: `PhysProof.M${from + i}`, elapsed_ms: ms }));
  const snaps = { a: { modules: mods(0, 300) }, b: { modules: mods(100, 250) }, c: { modules: mods(0, 300) } };
  const run = (run_id, from, to, status = 'completed') => ({ run_id, status, target: 'PhysProof.All', started_at: NOW - from * MIN, updated_at: NOW - to * MIN, tally: { built: 300 } });
  const act = (runs, notesOf) => storiesToActOn(runs, { statusOf, getSnapshot: (id) => snaps[id], notesOf, nowMs: NOW }).map((s) => s.title);
  assert.deepEqual(act([run('a', 100, 50), run('b', 90, 40)]), ['Two machines compiled the same 200 files.']);
  assert.deepEqual(act([run('a', 100, 80), run('c', 70, 40)]), [], 'one after the other');
  const failedAt = () => ({ failed: new Set(['PhysProof.Bad']), failedAt: NOW - 25 * MIN });
  assert.deepEqual(act([run('a', 100, 0, 'running')], failedAt), ['The whole library can’t pass any more.']);
  assert.deepEqual(act([run('a', 100, 0, 'failed')], failedAt), []);
});

test('lines: broken axiom lists are joined, tries are counted, and agents have stretches of work', () => {
  const lines = createLineStories('main');
  const ev = (seq, kind, text, extra = {}) => lines.note({ seq, ts: NOW + seq * 1000, kind, text, run_id: 'r1', model: 'Claude', ...extra });
  ev(2, 'lean', ' Quot.sound]');
  ev(1, 'lean', "'PhysProof.Gravity.bend' depends on axioms: [propext,");
  for (const i of [1, 2, 3]) ev(10 + i, 'lean', '✖ [5/9] Building PhysProof.Gravity.Light (3.0s)', { run_id: `t${i}` });
  ev(20, 'lean', '✔ [5/9] Built PhysProof.Gravity.Light (3.0s)', { run_id: 't4' });
  ev(21, 'lean', '✔ [6/9] Built PhysProof.Gravity.Calm (3.0s)', { run_id: 't4' });
  ev(30, 'tool', 'invoked: view_file, run_command', { model: 'Gemini' });
  ev(31, 'thinking', 'The bound was too weak. A better one follows.', { model: 'Gemini' });
  const got = Object.fromEntries(lines.stories(() => ({ desc: '' })).map((s) => [s.tag, s]));
  assert.equal(got.CHECKED.body, 'It rests only on the three basic assumptions of Lean, or on fewer.');
  assert.match(got.BREAKTHROUGH.title, /works after 3 failed tries\.$/);
  assert.equal(got.WORK.title, 'The bound was too weak. A better one follows.');
  assert.equal(got.WORK.body, '1 file read, 1 command.');
  assert.equal(Object.keys(got).length, 3, 'a file that never failed is no news');
});

test('lines: agents at work side by side keep their own entries, and every topic of notes has one', () => {
  const lines = createLineStories('main');
  const ev = (seq, model, text, module = 'PhysProof.All') => lines.note({ seq, ts: NOW + seq * MIN, kind: 'thinking', text, model, module });
  ev(1, 'Gemini', 'First thought.');
  ev(2, 'Claude', 'Open axioms: 3 of 5 files compile.', 'note:open-axioms');
  ev(3, 'Gemini', 'Second thought.');
  ev(4, 'Claude', 'Interrupts: 7 files compile.', 'note:interrupts');
  ev(5, 'Claude', 'Open axioms: 5 of 5 files compile.', 'note:open-axioms');
  ev(6, 'Claude', 'Bounds: 2 new commits. The latest: Tidy up. This is a draft.', 'note:bounds');
  const all = lines.stories(() => ({ desc: '' }));
  const bounds = all.find((s) => s.title.startsWith('Bounds'));
  assert.deepEqual([bounds.title, bounds.body], ['Bounds: 2 new commits.', 'The latest: Tidy up. This is a draft.'], 'only the first sentence is the title');
  const got = all.filter((s) => !s.title.startsWith('Bounds')).map((s) => [s.title, ...s.more.slice(1).flat()]);
  assert.deepEqual(got, [
    ['Second thought.', 'First thought.'],
    ['Open axioms: 5 of 5 files compile.', 'Open axioms: 3 of 5 files compile.'],
    ['Interrupts: 7 files compile.'],
  ]);
});

test('lines: a message sent as one event says the same as its single lines', () => {
  const said = (...events) => {
    const lines = createLineStories('main');
    events.forEach((text, i) => lines.note({ seq: i + 1, ts: NOW, kind: 'lean', text, run_id: 'r1' }));
    return lines.stories(() => ({ desc: '' })).map(({ tag, title, body, more }) => ({ tag, title, body, more }));
  };
  const list = ["'PhysProof.A.b' depends on axioms: [propext,", ' Classical.choice,', ' Quot.sound]'];
  const error = ['error: PhysProof/A.lean:3:1: unsolved goals', 'x : ℝ', '⊢ x = x'];
  assert.deepEqual(said(list.join('\n')), said(...list));
  const [whole] = said(error.join('\n'));
  assert.deepEqual([whole.tag, whole.title], ['FAILED', said(...error)[0].title]);
  assert.match(whole.more[0][1], /^unsolved goals x : ℝ ⊢ x = x$/, 'and shows the goal too');
});

test('a large build shows one picture from a file it has checked', () => {
  const run = { run_id: 'r1', started_at: 1, finished_at: 9 };
  const s = storyFromPictures(run, [{ module: 'A' }, { module: 'B' }], { B: ['Light bends. It does so near the Sun.', 'Look at a star.'] });
  assert.deepEqual([s.tag, s.title, s.body, s.module], ['PHYSICS', 'Light bends.', 'It does so near the Sun.', 'B']);
  assert.equal(storyFromPictures(run, [{ module: 'A' }], {}), null);
});

test('the day chart spreads the files of a build over its time', () => {
  const bins = binsOfDay([{ started_at: NOW - 60 * MIN, finished_at: NOW, tally: { built: 100 } }], NOW);
  assert.deepEqual(bins.slice(-5).map(Math.round), [0, 25, 25, 25, 25]);
});

/** A list of builds as the server has it: the one that changed last comes first, and one answer has at most `most` of them. */
const serverWith = (all, most = 50) => {
  const asked = [];
  const ask = async (offset) => {
    asked.push(offset);
    const runs = all.slice(offset, offset + most);
    return { offset, runs, has_more: offset + runs.length < all.length };
  };
  return { ask, asked };
};
const everyMinutes = (count, minutes) => Array.from({ length: count }, (_, i) => ({ run_id: `r${i}`, started_at: NOW - (i * minutes + 1) * MIN, updated_at: NOW - i * minutes * MIN, finished_at: NOW - i * minutes * MIN, tally: { built: 10 } }));

test('builds of the last day: pages are asked for until one has an older build, and not further', async () => {
  const all = everyMinutes(400, 12); // 120 in 24 hours
  const { ask, asked } = serverWith(all);
  const runs = [];
  const got = await loadRunsSince(NOW - 24 * 60 * MIN, { ask, onRuns: (page) => runs.push(...page) });
  assert.deepEqual(got, { offset: 150, isCovered: true, isMissing: false });
  assert.deepEqual(asked, [0, 50, 100]);
  const files = (list) => Math.round(binsOfDay(list, NOW).reduce((a, b) => a + b, 0));
  assert.equal(files(runs), files(all));
  assert.equal(files(all.slice(0, 50)), 500, 'the first page alone has less than half of them');
  assert.equal(files(all), 1200);
});

test('builds of the last day: they are not covered after the last page allowed, nor when an answer is missing', async () => {
  const since = NOW - 24 * 60 * MIN;
  const busy = serverWith(everyMinutes(2000, 0.5));
  assert.deepEqual(await loadRunsSince(since, { ask: busy.ask, maxPages: 3 }), { offset: 150, isCovered: false, isMissing: false });
  assert.equal(busy.asked.length, 3);
  const { ask } = serverWith(everyMinutes(2000, 0.5));
  const broken = (offset) => (offset < 100 ? ask(offset) : null);
  assert.deepEqual(await loadRunsSince(since, { ask: broken }), { offset: 100, isCovered: false, isMissing: true }, 'the next try goes on from there');
  const few = serverWith(everyMinutes(7, 1));
  assert.deepEqual(await loadRunsSince(since, { ask: few.ask }), { offset: -1, isCovered: true, isMissing: false }, 'there are no older builds');
});

test('lines: a theorem that needs more, and a statement without a proof, have entries of their own', () => {
  const lines = createLineStories('main');
  const ev = (seq, text) => lines.note({ seq, ts: NOW + seq, kind: 'lean', text, run_id: 'r1' });
  ev(1, "'PhysProof.A.ok' depends on axioms: [propext]");
  ev(2, "'PhysProof.A.extra' depends on axioms: [propext, PhysProof.Gravity.assumed_law]");
  ev(3, "'PhysProof.A.open' depends on axioms: [sorryAx]");
  ev(4, 'warning: PhysProof/Known.lean:12:8: declaration uses `sorry`');
  ev(5, 'warning: PhysProof/Known.lean:20:8: declaration uses `sorry`');
  ev(6, 'warning: PhysProof\\Fresh.lean:7:8: declaration uses `sorry`');
  const got = lines.stories((mod) => ({ desc: '', gap: mod === 'PhysProof.Known' }));
  const titles = got.map((s) => s.title);
  assert.equal(titles.filter((t) => /checked down to/.test(t)).length, 1);
  assert.ok(titles.some((t) => /^The theorem “.*” needs more than the assumptions of Lean\.$/.test(t)));
  assert.ok(titles.some((t) => /^The theorem “.*” rests on a statement without a proof\.$/.test(t)));
  assert.ok(titles.includes('2 statements still have no proof.'));
  assert.deepEqual(got.filter((s) => s.tag === 'FAILED').map((s) => s.title), ['Fresh has 1 statement without a proof.']);
});
