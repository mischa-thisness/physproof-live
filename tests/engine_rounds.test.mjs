import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  ROUND9_COLUMNS,
  ROUND9_JOBS,
  ROUND9_NOTICE,
  mountEngineRounds,
  renderRound9Section,
  summarizeRound9Runs,
} from '../public/engine_rounds.js';
import { createRuns, parseWatch } from '../public/watch_feed.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const T0 = 1_798_900_000;

const engineLine = (kind, run, n, extra = {}) =>
  `[WATCH|engine|${kind}] ${JSON.stringify({
    v: 1,
    run,
    n,
    t: T0 + n * 60,
    plan: '1a2b3c4d5e',
    part: 'statements',
    done: 3,
    of: 9,
    ...extra,
  })}`;

class MiniNode {
  constructor(tag) {
    this.tag = tag;
    this.className = '';
    this.attrs = {};
    this.kids = [];
    this.text = '';
    this.on = {};
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(t, fn) { (this.on[t] ||= []).push(fn); }
  append(...xs) { this.kids.push(...xs); }
  appendChild(x) { this.kids.push(x); return x; }
  replaceChildren(...xs) { this.text = ''; this.kids = [...xs]; }
  all() { return [this, ...this.kids.flatMap((k) => (k instanceof MiniNode ? k.all() : []))]; }
  get textContent() {
    return this.text + this.kids.map((k) => (k instanceof MiniNode ? k.textContent : String(k))).join(' ');
  }
}

function makeMiniDoc() {
  const head = new MiniNode('head');
  const ids = new Map();
  return {
    head,
    createElement: (tag) => new MiniNode(tag),
    createTextNode: (t) => String(t),
    getElementById: (id) => ids.get(id) || null,
  };
}

test('engine_rounds.js and engine_rounds.css enforce strict CSP, lazy load, OLED tokens, and no green/tick/passed for running jobs', () => {
  const jsSrc = readText('public/engine_rounds.js');
  const cssSrc = readText('public/engine_rounds.css');
  const htmlSrc = readText('public/index.html');
  const appSrc = readText('public/app.js');

  assert.doesNotMatch(jsSrc, /\sstyle\s*=\s*["'`]|\.style\.|innerHTML\s*=/i, 'engine_rounds.js must obey strict CSP');
  assert.doesNotMatch(jsSrc, /eg-g|var\(--pure\)|[✓✔]|\bpassed\b/i, 'engine_rounds.js must never show green, ticks, or "passed"');
  assert.doesNotMatch(cssSrc, /var\(--pure\)|#34d399/i, 'engine_rounds.css must never style running jobs green');
  assert.ok(cssSrc.includes('var(--s0)') && cssSrc.includes('@container (max-width: 700px)'), 'OLED background and mobile container rules required');
  assert.ok(!htmlSrc.includes('engine_rounds.js') && !htmlSrc.includes('engine_rounds.css'), 'must remain strictly lazy (+0 B cold boot)');
  assert.ok(!appSrc.includes('engine_rounds.js'), 'app.js must not import engine_rounds.js');
});

test('summarizeRound9Runs shows "No run yet." and "—" before any lines arrive', () => {
  const empty = summarizeRound9Runs(createRuns(), T0 + 100);
  assert.equal(empty.hasAnyRun, false);
  assert.deepEqual(empty.jobs.map((j) => j.name), ['RING', 'SWING', 'TURN']);
  assert.deepEqual(empty.jobs.map((j) => j.run), ['r9-ring', 'r9-swing', 'r9-turn']);
  for (const job of empty.jobs) {
    assert.equal(job.hasRun, false);
    assert.equal(job.status, 'No run yet.');
    assert.equal(job.plan, '—');
    for (const col of ROUND9_COLUMNS) assert.equal(job.counts[col.key], null);
  }
});

test('summarizeRound9Runs tracks RING, SWING, TURN counts, silence, and end without green/passed', () => {
  const runs = createRuns();
  // TURN active with full counts
  runs.add(parseWatch(engineLine('state', 'r9-turn', 1, {
    num: { drafted: 12, stopped_by_test: 1, stopped_by_critic: 2, fixed: 9, proved: 3, sent_back: 0 },
  })));
  // RING silent > 10 minutes
  runs.add(parseWatch(engineLine('state', 'r9-ring', 1, {
    t: T0 - 900,
    plan: 'abcdef123456',
    part: 'calibration',
    done: 2,
    of: 5,
    num: { drafted: 4, stopped_by_test: 0, stopped_by_critic: 1, fixed: 3, proved: 1, sent_back: 1 },
  })));
  // SWING ended (counts came from earlier state, end line keeps them via state fallback)
  runs.add(parseWatch(engineLine('state', 'r9-swing', 1, {
    plan: '9876543',
    part: 'control',
    done: 6,
    of: 6,
    num: { drafted: 6, stopped_by_test: 1, stopped_by_critic: 0, fixed: 5, proved: 4, sent_back: 0 },
  })));
  runs.add(parseWatch(engineLine('end', 'r9-swing', 2, {
    plan: '9876543',
    part: 'end',
    done: 6,
    of: 6,
    status: 'done',
  })));
  // Unrelated run ignored
  runs.add(parseWatch(engineLine('tick', 'r8-other', 1, { num: { drafted: 99 } })));

  const summary = summarizeRound9Runs(runs, T0 + 120);
  assert.equal(summary.hasAnyRun, true);
  const byId = Object.fromEntries(summary.jobs.map((j) => [j.id, j]));

  assert.equal(byId.turn.status, 'RUNNING · UNFINISHED');
  assert.equal(byId.turn.tone, 'live');
  assert.equal(byId.turn.plan, '1a2b3c4d5e');
  assert.deepEqual(byId.turn.counts, {
    drafted: 12,
    stopped_by_test: 1,
    stopped_by_critic: 2,
    fixed: 9,
    proved: 3,
    sent_back: 0,
  });

  assert.equal(byId.ring.status, 'NO SIGNAL FOR 10 MINUTES');
  assert.equal(byId.ring.tone, 'warn');
  assert.equal(byId.ring.plan, 'abcdef1234');
  assert.equal(byId.ring.counts.sent_back, 1);

  assert.equal(byId.swing.status, 'RUN ENDED · NOT JUDGED HERE');
  assert.equal(byId.swing.tone, 'warn');
  assert.equal(byId.swing.counts.proved, 4);
  for (const job of summary.jobs) {
    assert.doesNotMatch(job.status, /\bpassed\b/i);
    assert.notEqual(job.tone, 'pass');
    assert.notEqual(job.tone, 'ok');
  }
});

test('a job may count under a longer name, and the newest line has the counts that hold', () => {
  const runs = createRuns();
  runs.add(parseWatch(engineLine('state', 'r9-turn', 1798858591, { t: T0 - 800, done: 7, of: 37, num: { drafted: 37, fixed: 7 } })));
  runs.add(parseWatch(engineLine('state', 'r9-turn-counts', 2, { t: T0, done: 20, of: 35, num: { drafted: 35, stopped_by_critic: 3, fixed: 20 } })));
  runs.add(parseWatch(engineLine('state', 'r9-turning', 1, { t: T0 + 9, num: { drafted: 99 } })));
  const turn = summarizeRound9Runs(runs, T0 + 20).jobs.find((j) => j.run === 'r9-turn');
  assert.deepEqual([turn.status, turn.progress, turn.counts.drafted, turn.counts.stopped_by_critic, turn.counts.fixed], ['RUNNING · UNFINISHED', '20/35', 35, 3, 20]);
});

test('mountEngineRounds renders empty state, live updates, plain words, required notice, and stops cleanly', () => {
  const prevDoc = globalThis.document;
  globalThis.document = makeMiniDoc();
  try {
    const container = new MiniNode('section');
    let pushRuns = null;
    let pushLink = null;
    let stopped = false;
    const watchedJobs = [];

    const stop = mountEngineRounds(container, {
      nowFn: () => T0 + 120,
      followWatchImpl: (job, onChange, { onLink }) => {
        watchedJobs.push(job);
        pushRuns = onChange;
        pushLink = onLink;
        return () => { stopped = true; };
      },
    });

    assert.deepEqual(watchedJobs, ['engine']);
    const initial = container.textContent;
    assert.ok(initial.includes('ROUND 9 NOW'));
    assert.ok(initial.includes('UNFINISHED'));
    assert.ok(initial.includes(ROUND9_NOTICE));
    assert.ok(initial.includes('No run yet.'));
    assert.ok(initial.includes('—'));
    assert.doesNotMatch(initial, /undefined|NaN|null|\bpassed\b/i);

    // Push live watch:engine update for r9-turn
    const runs = createRuns();
    runs.add(parseWatch(engineLine('state', 'r9-turn', 1, {
      num: { drafted: 12, stopped_by_test: 1, stopped_by_critic: 2, fixed: 9, proved: 3, sent_back: 0 },
    })));
    pushLink('connected');
    pushRuns(runs);

    const updated = container.textContent;
    assert.ok(updated.includes('RUNNING · UNFINISHED'));
    assert.ok(updated.includes('1a2b3c4d5e'));
    assert.ok(updated.includes('12'));
    assert.ok(updated.includes('connected'));
    assert.ok(updated.includes('No run yet.'), 'RING and SWING still show No run yet.');
    assert.doesNotMatch(updated, /undefined|NaN|null|\bpassed\b/i);

    // Plain words live inside .eg-say so PLAIN WORDS: OFF hides them
    assert.ok(container.all().some((n) => n.className.includes('eg-say')));
    assert.equal(ROUND9_JOBS.length, 3);

    stop();
    assert.equal(stopped, true);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('a run that falls silent is called silent without a new line, and the clock ends with the page', async () => {
  const prevDoc = globalThis.document;
  globalThis.document = makeMiniDoc();
  try {
    const container = new MiniNode('section');
    let now = T0 + 70;
    let push = null;
    const stop = mountEngineRounds(container, {
      nowFn: () => now,
      followOpts: { clockEveryMs: 10 },
      followWatchImpl: (_job, onChange) => { push = onChange; return () => {}; },
    });
    const runs = createRuns();
    runs.add(parseWatch(engineLine('tick', 'r9-ring', 1)));
    push(runs);
    assert.ok(container.textContent.includes('RUNNING · UNFINISHED'));
    now += 3600;
    await new Promise((r) => setTimeout(r, 80));
    assert.ok(container.textContent.includes('NO SIGNAL FOR 10 MINUTES'));
    stop();
    now -= 3600;
    await new Promise((r) => setTimeout(r, 40));
    assert.ok(container.textContent.includes('NO SIGNAL FOR 10 MINUTES'), 'nothing is drawn after the end');
  } finally {
    globalThis.document = prevDoc;
  }
});
