import assert from 'node:assert/strict';
import test from 'node:test';

import { foldWatchRuns, renderProgressBurstRow } from '../public/live_progress.js';
import { fmtBuildProgress, groupDiagnosticBursts } from '../public/live_ui.js';

const T0 = 1_798_900_000;

const watchLine = (job, kind, run, n, extra = {}) =>
  `[WATCH|${job}|${kind}] ${JSON.stringify({
    v: 1,
    run,
    n,
    t: T0 + n * 30,
    plan: '1a2b3c4',
    part: 'planted signals',
    done: n * 10,
    of: 100,
    ...extra,
  })}`;

const evRow = (seq, text, { sub = 0, module = 'watch:ring', ts = T0 * 1000 + seq * 1000, model = 'Gemini Neon (XHigh)' } = {}) => ({
  type: 'ev',
  sub,
  inFold: false,
  ev: { seq, ts, kind: 'status', module, model, text },
});

function makeMiniDoc() {
  class El {
    constructor(tag) {
      this.tag = tag;
      this.className = '';
      this.dataset = {};
      this.attrs = {};
      this.style = {};
      this.kids = [];
      this.text = '';
      this.on = {};
    }
    set textContent(v) {
      this.kids = [];
      this.text = String(v);
    }
    get textContent() {
      return this.text + this.kids.map((k) => (k instanceof El ? k.textContent : String(k))).join(' ');
    }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    append(...xs) { this.kids.push(...xs); }
    appendChild(x) { this.kids.push(x); return x; }
    addEventListener(type, fn) { (this.on[type] ||= []).push(fn); }
    click() { for (const fn of this.on.click || []) fn({ stopPropagation() {} }); }
  }
  return { createElement: (tag) => new El(tag) };
}

test('foldWatchRuns folds interleaved watch lines of the same run into one newest-line row', () => {
  const rawNewestFirst = [
    evRow(106, watchLine('ring', 'tick', 'ring-cal-07', 3, { part: 'stage 2', done: 60, of: 100, num: { found: 58 } }), { module: 'watch:ring' }),
    evRow(105, watchLine('swing', 'tick', 'swing-net-01', 2, { part: 'train', done: 20, of: 80, num: { loss: 0.42 } }), { module: 'watch:swing' }),
    evRow(104, 'Colab GPU L4 started (U2)', { module: 'PhysProof' }),
    evRow(103, watchLine('ring', 'state', 'ring-cal-07', 2, { part: 'stage 1', done: 40, of: 100 }), { module: 'watch:ring' }),
    evRow(102, watchLine('swing', 'tick', 'swing-net-01', 1, { part: 'train', done: 10, of: 80 }), { module: 'watch:swing' }),
    evRow(101, watchLine('ring', 'tick', 'ring-cal-07', 1, { part: 'stage 1', done: 10, of: 100 }), { module: 'watch:ring' }),
  ];

  const folded = groupDiagnosticBursts(rawNewestFirst, new Set());
  assert.equal(folded.length, 3, 'two watch runs + one ordinary status line');
  assert.equal(folded[0].type, 'progress_burst');
  assert.equal(folded[0].family, 'watch');
  assert.equal(folded[0].key, 'wb-ring-ring-cal-07');
  assert.equal(folded[0].count, 3);
  assert.equal(folded[0].pct, 60);
  assert.equal(folded[0].isDone, false);
  assert.equal(folded[0].minSeq, 101);
  assert.equal(folded[0].maxSeq, 106);
  assert.match(folded[0].label, /ring-cal-07.*stage 2.*found=58/);

  assert.equal(folded[1].type, 'progress_burst');
  assert.equal(folded[1].key, 'wb-swing-swing-net-01');
  assert.equal(folded[1].count, 2);
  assert.equal(folded[1].pct, 25);

  assert.equal(folded[2].type, 'ev');
  assert.equal(folded[2].ev.seq, 104);

  // Expanding ring-cal-07 reveals all 3 raw watch lines inFold without unfolding swing-net-01
  const expanded = groupDiagnosticBursts(rawNewestFirst, new Set(['wb-ring-ring-cal-07']));
  assert.equal(expanded.length, 6);
  assert.equal(expanded[0].expanded, true);
  assert.deepEqual(
    expanded.slice(1, 4).map((x) => [x.inFold, x.ev.seq]),
    [[true, 106], [true, 103], [true, 101]]
  );
  assert.equal(expanded[4].key, 'wb-swing-swing-net-01');
  assert.equal(expanded[4].expanded, false);
});

test('foldWatchRuns picks the highest n even if lines arrived out of order and keeps stable key', () => {
  const step1 = foldWatchRuns([evRow(50, watchLine('turn', 'tick', 'r9-turn', 4, { done: 4, of: 10 }))], new Set());
  const step2 = foldWatchRuns([
    evRow(51, watchLine('turn', 'tick', 'r9-turn', 2, { done: 2, of: 10 })),
    evRow(50, watchLine('turn', 'tick', 'r9-turn', 4, { done: 4, of: 10 })),
  ], new Set());
  assert.equal(step1[0].key, 'wb-turn-r9-turn');
  assert.equal(step2[0].key, 'wb-turn-r9-turn');
  assert.equal(step2[0].watchDone, 4);
  assert.equal(step2[0].pct, 40);
});

test('renderProgressBurstRow renders watch rows as UNFINISHED, never green/tick/passed, and toggles on click', () => {
  const prevDoc = globalThis.document;
  globalThis.document = makeMiniDoc();
  try {
    const toggled = [];
    const deps = {
      nowMs: (T0 + 120) * 1000,
      fmtBuildProgress,
      fmtShortElapsed: (ms) => `${Math.round(ms / 1000)}s`,
      createToolGlyphSvg: (name) => {
        const el = document.createElement('svg');
        el.dataset.glyph = name;
        return el;
      },
      resolveLiveEventSourceTarget: () => null,
      openSourceLocation: () => {},
      makeActorModelNode: () => null,
      makeEventTimestampNode: () => document.createElement('span'),
    };

    // Even at 100/100 while still running, NEVER green (is-done) and NEVER "passed"
    const [runningItem] = foldWatchRuns([
      evRow(200, watchLine('ring', 'state', 'ring-cal-09', 3, { done: 100, of: 100, num: { found: 99 } })),
    ], new Set());
    const btn = renderProgressBurstRow(runningItem, 'lab', (k) => toggled.push(k), deps);
    assert.ok(!btn.className.includes('is-done'), 'running watch row must never use green is-done class');
    assert.ok(btn.className.includes('is-active'));
    assert.match(btn.textContent, /UNFINISHED/);
    assert.doesNotMatch(btn.textContent, /\bpassed\b/i);
    assert.equal(btn.getAttribute('aria-expanded'), 'false');
    btn.click();
    assert.deepEqual(toggled, ['wb-ring-ring-cal-09']);

    // Silent > 10 minutes shows NO SIGNAL 10M, not finished or green
    const silentBtn = renderProgressBurstRow(runningItem, 'lab', () => {}, { ...deps, nowMs: (T0 + 900) * 1000 });
    assert.ok(!silentBtn.className.includes('is-done'));
    assert.ok(silentBtn.className.includes('is-partial'));
    assert.match(silentBtn.textContent, /NO SIGNAL 10M/);

    // Ended run says ENDED · NOT JUDGED and still never uses green is-done or check glyph
    const [endedItem] = foldWatchRuns([
      evRow(202, watchLine('ring', 'end', 'ring-cal-09', 4, { done: 100, of: 100, status: 'done' })),
      evRow(201, watchLine('ring', 'tick', 'ring-cal-09', 3, { done: 90, of: 100 })),
    ], new Set());
    const endedBtn = renderProgressBurstRow(endedItem, 'lab', () => {}, deps);
    assert.ok(!endedBtn.className.includes('is-done'));
    assert.match(endedBtn.textContent, /ENDED · NOT JUDGED/);
    assert.doesNotMatch(endedBtn.textContent, /\bpassed\b/i);
  } finally {
    globalThis.document = prevDoc;
  }
});
