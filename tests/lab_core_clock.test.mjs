import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  ANTI_PEEK_NOTICE,
  CLOCK_CAPTION,
  EMPTY_FEED_TEXT,
  PLAN_PLACEHOLDER,
  SCOPE_STATEMENT,
  TURN_PASS_MARKS,
  TURN_PROOF_STEPS,
  computeMaxDiff,
  extractTurnSnapshot,
  formatPairCounter,
  mountCoreClockSection,
} from '../public/lab_core_clock.js';
import { createRuns, parseWatch } from '../public/watch_feed.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public');

const FORBIDDEN_RE = /\b(?:secure|unhackable|no side channels|constant-time operating system|first|passed|proved|new physics|ai discovered|revolutionary)\b/i;
const GREEN_CLASS_RE = /\b(?:is-good|is-yes|is-ok|is-committed-yes|is-landed|cr-proved|clk-green)\b/;
const GREEN_TICK_RE = /[✓✔✅]/;

/** Minimal DOM mock for Node unit testing without browser overhead. */
function createMockDocument() {
  class MockNode {
    constructor(tag, ns = null) {
      this.tagName = tag;
      this.namespaceURI = ns;
      this.attributes = new Map();
      this.children = [];
      this.dataset = {};
      this._text = '';
      this.hidden = false;
      this.id = '';
      this.className = '';
      this.rel = '';
      this.href = '';
    }
    setAttribute(name, value) {
      const s = String(value);
      this.attributes.set(name, s);
      if (name === 'id') this.id = s;
      if (name === 'class') this.className = s;
      if (name.startsWith('data-')) {
        const camel = name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.dataset[camel] = s;
      }
    }
    getAttribute(name) {
      if (name === 'class') return this.className || this.attributes.get('class') || '';
      if (name === 'id') return this.id || this.attributes.get('id') || '';
      return this.attributes.get(name) ?? null;
    }
    append(...nodes) {
      for (const n of nodes) this.children.push(n);
    }
    replaceChildren(...nodes) {
      this.children = [...nodes];
      this._text = '';
    }
    get textContent() {
      if (this.children.length) return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
      return this._text;
    }
    set textContent(v) {
      this.children = [];
      this._text = String(v);
    }
    walk(fn) {
      fn(this);
      for (const c of this.children) {
        if (c && typeof c.walk === 'function') c.walk(fn);
      }
    }
    byId(id) {
      let found = null;
      this.walk((n) => {
        if (!found && n.id === id) found = n;
      });
      return found;
    }
    findAll(pred) {
      const out = [];
      this.walk((n) => {
        if (pred(n)) out.push(n);
      });
      return out;
    }
  }

  const listeners = new Map();
  const head = new MockNode('head');
  const doc = {
    head,
    hidden: false,
    createElement: (tag) => new MockNode(tag),
    createElementNS: (ns, tag) => new MockNode(tag, ns),
    getElementById: (id) => head.byId(id),
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0;
    },
  };
  return doc;
}

function makeWatchLine(kind, n, body = {}, run = 'turn-test-01') {
  const payload = {
    v: 1,
    run,
    n,
    t: 1798900000 + n * 15,
    plan: 'a1b2c3d',
    part: 'random pairs',
    done: 0,
    of: 1000,
    ...body,
  };
  return `[WATCH|turn|${kind}] ${JSON.stringify(payload)}`;
}

function collectVisibleText(root) {
  const chunks = [];
  root.walk((n) => {
    if (n.hidden) return;
    if (!n.children.length && n._text) chunks.push(n._text);
  });
  return chunks.join(' ');
}

function collectAllClasses(root) {
  const classes = [];
  root.walk((n) => {
    if (n.className) classes.push(n.className);
  });
  return classes.join(' ');
}

test('empty feed shows "No run yet.", UNFINISHED notice, anti-peeking text, scope, and zero made-up numbers', async (t) => {
  const doc = createMockDocument();
  const sockets = [];
  class FakeSocket extends EventTarget {
    constructor(url) {
      super();
      this.url = url;
      this.closed = false;
      sockets.push(this);
    }
    close() {
      this.closed = true;
    }
  }
  const mounted = mountCoreClockSection({
    doc,
    now: () => 1798900100,
    watchOpts: {
      Socket: FakeSocket,
      fetchImpl: async () => ({ ok: true, json: async () => ({ events: [] }) }),
      doc,
      place: { protocol: 'https:', host: 'physproof.thisness.us' },
    },
  });
  t.after(() => mounted.destroy());
  await new Promise((r) => setTimeout(r, 10));

  const root = mounted.section;
  assert.equal(root.byId('clk-unfinished-badge').hidden, false);
  assert.equal(root.byId('clk-unfinished-badge').textContent, 'UNFINISHED');
  assert.equal(root.byId('clk-standing').textContent, 'NO RUN YET');
  assert.equal(root.byId('clk-plan-commit').textContent, PLAN_PLACEHOLDER);
  assert.equal(root.byId('clk-anti-peek').textContent, ANTI_PEEK_NOTICE);
  assert.equal(root.byId('clk-caption').textContent, CLOCK_CAPTION);
  assert.equal(root.byId('clk-scope').textContent, SCOPE_STATEMENT);
  assert.equal(root.byId('clk-counter-old').textContent, EMPTY_FEED_TEXT);
  assert.equal(root.byId('clk-counter-new').textContent, EMPTY_FEED_TEXT);

  // Zero plotted SVG marks, both bands say "No run yet.", and no dashed centerline cuts through the text
  const svg = root.byId('clk-timeline-svg');
  assert.equal(svg.findAll((n) => n.tagName === 'circle' || n.tagName === 'path').length, 0);
  assert.equal(svg.findAll((n) => n.className === 'clk-empty-svg').length, 2);
  assert.deepEqual(
    svg.findAll((n) => n.className === 'clk-empty-svg').map((n) => n.textContent),
    [EMPTY_FEED_TEXT, EMPTY_FEED_TEXT]
  );
  const zeroLines = svg.findAll((n) => n.className === 'clk-zero');
  assert.equal(zeroLines.length, 4, 'each empty row breaks the dashed baseline into left and right segments');
  for (const line of zeroLines) {
    const x1 = Number(line.getAttribute('x1'));
    const x2 = Number(line.getAttribute('x2'));
    assert.ok(x2 <= 228 || x1 >= 366, `dashed line [${x1}, ${x2}] must not cross the centered "No run yet." text`);
  }

  // All 8 pass marks present and unjudged; all 6 proof steps at "not started" with data-lean-mod chips
  const marks = root.findAll((n) => n.className === 'clk-mark');
  assert.deepEqual(marks.map((n) => n.dataset.mark), TURN_PASS_MARKS.map((m) => m.id));
  for (const m of marks) {
    assert.equal(m.findAll((n) => n.className.includes('clk-mark-verdict'))[0].textContent, 'UNJUDGED');
  }
  const steps = root.findAll((n) => n.className === 'clk-step');
  assert.deepEqual(steps.map((n) => n.dataset.step), TURN_PROOF_STEPS.map((s) => s.key));
  for (const s of steps) {
    assert.equal(s.findAll((n) => n.className.includes('clk-step-status'))[0].textContent, 'not started');
  }
  assert.ok(root.findAll((n) => Boolean(n.dataset.leanMod)).length >= 6, 'proof steps expose data-lean-mod chips');

  // Zero forbidden words, zero green classes, zero green ticks, zero made-up pair counts
  const text = collectVisibleText(root);
  assert.doesNotMatch(text, FORBIDDEN_RE);
  assert.doesNotMatch(text, GREEN_TICK_RE);
  assert.doesNotMatch(text, /\b412\b|\b71 cycles\b/);
  assert.doesNotMatch(collectAllClasses(root), GREEN_CLASS_RE);

  // Stylesheet link added with versioned href
  const link = doc.getElementById('lab-core-clock-css-link');
  assert.ok(link && link.rel === 'stylesheet' && link.href.startsWith('/lab_core_clock.css'));

  mounted.destroy();
  assert.equal(sockets[0].closed, true);
  assert.equal(doc.listenerCount('visibilitychange'), 0);
});

test('synthetic watch:turn state & tick lines render drift vs overlap, match independent max-diff, and stay strictly UNFINISHED without green/passed/proved', async (t) => {
  const doc = createMockDocument();
  const sockets = [];
  class FakeSocket extends EventTarget {
    constructor(url) {
      super();
      this.url = url;
      this.closed = false;
      sockets.push(this);
    }
    close() {
      this.closed = true;
    }
  }

  // Synthetic test data (strictly in tests, never hardcoded on the live page)
  const oldRows = [
    [1, 0, 71],
    [2, -12, 34],
    [3, 8, -27],
    [4, 5, 58],
  ];
  const newRows = [
    [409, 0, 0],
    [410, 0, 0],
    [411, 0, 0],
    [412, 0, 0],
  ];
  // Independent max |s1 - s2| check
  const independentMax = (rows) => rows.reduce((best, [, s1, s2]) => Math.max(best, Math.abs(s1 - s2)), 0);
  const expectedOldMax = independentMax(oldRows);
  const expectedNewMax = independentMax(newRows);
  assert.equal(expectedOldMax, 71);
  assert.equal(expectedNewMax, 0);
  assert.equal(computeMaxDiff(oldRows), expectedOldMax);
  assert.equal(computeMaxDiff(newRows), expectedNewMax);

  let fakeNow = 1798900100;
  const mounted = mountCoreClockSection({
    doc,
    now: () => fakeNow,
    watchOpts: {
      Socket: FakeSocket,
      fetchImpl: async () => ({ ok: true, json: async () => ({ events: [] }) }),
      doc,
      place: { protocol: 'https:', host: 'physproof.thisness.us' },
    },
  });
  t.after(() => mounted.destroy());
  await new Promise((r) => setTimeout(r, 10));

  const pushEvents = (...rawLines) => {
    sockets[0].dispatchEvent(
      Object.assign(new Event('message'), {
        data: JSON.stringify({ type: 'batch', events: rawLines.map((text) => ({ text })) }),
      })
    );
  };

  pushEvents(
    makeWatchLine('state', 1, {
      done: 412,
      of: 1000,
      part: 'verilator random pairs',
      series: { old_kernel: oldRows, new_kernel: newRows },
    }, 'turn-test-01'),
    makeWatchLine('tick', 2, {
      done: 412,
      of: 1000,
      part: 'verilator random pairs',
      num: { max_diff: 0, kernel: 'new', tool: 'step-by-step simulator' },
    }, 'turn-test-01'),
    // Build run tries to sneak in 'landed' and 'proved' on steps 5 & 6 — must be ignored/refused!
    makeWatchLine('tick', 1, {
      done: 4,
      of: 6,
      part: 'proof steps',
      num: {
        turn_1: 'compiled',
        turn_2: 'fixed',
        turn_3: 'drafted',
        turn_4: 'sent back',
        turn_5: 'landed',
        turn_6: 'proved',
      },
    }, 'turn-build-01')
  );

  const root = mounted.section;
  assert.equal(root.byId('clk-unfinished-badge').hidden, false);
  assert.equal(root.byId('clk-unfinished-badge').textContent, 'UNFINISHED');
  assert.equal(root.byId('clk-standing').textContent, 'RUNNING · UNFINISHED');
  assert.equal(root.byId('clk-plan-commit').textContent, 'a1b2c3d');
  assert.equal(root.byId('clk-counter-new').textContent, `412 of 1,000 pairs, largest difference ${expectedNewMax} cycles`);
  assert.equal(root.byId('clk-counter-old').textContent, `largest difference ${expectedOldMax} cycles`);

  // Verify SVG geometry: old kernel marks drift apart with gap connectors; new kernel marks coincide on Δ = 0
  const svg = root.byId('clk-timeline-svg');
  const oldBand = svg.findAll((n) => n.dataset.kernel === 'old')[0];
  const newBand = svg.findAll((n) => n.dataset.kernel === 'new')[0];
  const oldCircles = oldBand.findAll((n) => n.className === 'clk-mark-s1');
  const oldCrosses = oldBand.findAll((n) => n.className === 'clk-mark-s2');
  const oldGaps = oldBand.findAll((n) => n.className === 'clk-gap');
  assert.deepEqual([oldCircles.length, oldCrosses.length, oldGaps.length], [4, 4, 4]);
  assert.deepEqual(oldGaps.map((g) => Number(g.dataset.diff)), [71, 46, 35, 53]);

  const newCircles = newBand.findAll((n) => n.className === 'clk-mark-s1');
  const newCrosses = newBand.findAll((n) => n.className === 'clk-mark-s2');
  const newGaps = newBand.findAll((n) => n.className === 'clk-gap');
  assert.deepEqual([newCircles.length, newCrosses.length, newGaps.length], [4, 4, 0]);
  // Every new-kernel circle sits on the exact same baseline cy (Δ = 0)
  assert.equal(new Set(newCircles.map((c) => c.getAttribute('cy'))).size, 1);

  // Proof step updates: valid live statuses apply; live 'landed'/'proved' are strictly rejected
  const statusOf = (key) =>
    root.findAll((n) => n.dataset.step === key)[0].findAll((n) => n.className.includes('clk-step-status'))[0].textContent;
  assert.deepEqual(
    ['turn_1', 'turn_2', 'turn_3', 'turn_4', 'turn_5', 'turn_6'].map(statusOf),
    ['compiled', 'fixed', 'drafted', 'sent back', 'not started', 'not started']
  );

  // Silence detection (> 10 minutes without signal)
  fakeNow = 1798900000 + 2 * 15 + 700;
  mounted.render();
  assert.equal(root.byId('clk-standing').textContent, 'NO SIGNAL FOR 10 MINUTES');

  // End line arrives: standing becomes RUN ENDED · NOT JUDGED HERE, pair counter stays 412 of 1,000, marks still UNJUDGED
  pushEvents(makeWatchLine('end', 3, { status: 'done', done: 1, of: 1, part: 'end' }, 'turn-test-01'));
  assert.equal(root.byId('clk-standing').textContent, 'RUN ENDED · NOT JUDGED HERE');
  assert.equal(root.byId('clk-counter-new').textContent, '412 of 1,000 pairs, largest difference 0 cycles');
  for (const m of root.findAll((n) => n.className === 'clk-mark')) {
    assert.equal(m.findAll((n) => n.className.includes('clk-mark-verdict'))[0].textContent, 'UNJUDGED');
  }

  // Zero forbidden words, zero green ticks, zero green classes for live/running/ended-uncommitted runs
  const renderedText = collectVisibleText(root);
  assert.doesNotMatch(renderedText, FORBIDDEN_RE);
  assert.doesNotMatch(renderedText, GREEN_TICK_RE);
  assert.doesNotMatch(collectAllClasses(root), GREEN_CLASS_RE);

  mounted.destroy();
});

test('setPaused closes/reopens socket cleanly and destroy stops all updates', async (t) => {
  const doc = createMockDocument();
  const sockets = [];
  class FakeSocket extends EventTarget {
    constructor(url) {
      super();
      this.url = url;
      this.closed = false;
      sockets.push(this);
    }
    close() {
      this.closed = true;
    }
  }
  const mounted = mountCoreClockSection({
    doc,
    now: () => 1798900100,
    watchOpts: {
      Socket: FakeSocket,
      fetchImpl: async () => ({ ok: true, json: async () => ({ events: [] }) }),
      doc,
      place: { protocol: 'https:', host: 'physproof.thisness.us' },
    },
  });
  t.after(() => mounted.destroy());
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(sockets.length, 1);
  assert.equal(sockets[0].closed, false);

  mounted.setPaused(true);
  assert.equal(sockets[0].closed, true);

  mounted.setPaused(false);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(sockets.length, 2);
  assert.equal(sockets[1].closed, false);

  mounted.destroy();
  assert.equal(sockets[1].closed, true);
  assert.equal(doc.listenerCount('visibilitychange'), 0);

  // Late message after destroy does not reopen or mutate DOM
  mounted.setPaused(false);
  assert.equal(sockets.length, 2);
  sockets[1].dispatchEvent(
    Object.assign(new Event('message'), {
      data: JSON.stringify({ events: [{ text: makeWatchLine('tick', 9, { done: 999, of: 1000, num: { max_diff: 0 } }) }] }),
    })
  );
  assert.equal(mounted.section.byId('clk-counter-new').textContent, EMPTY_FEED_TEXT);
});

test('30-second local silence clock flips RUNNING · UNFINISHED to NO SIGNAL FOR 10 MINUTES without new feed lines and clears on pause/destroy', async (t) => {
  const doc = createMockDocument();
  const sockets = [];
  class FakeSocket extends EventTarget {
    constructor(url) {
      super();
      this.url = url;
      this.closed = false;
      sockets.push(this);
    }
    close() {
      this.closed = true;
    }
  }
  const intervals = new Map();
  let nextTimerId = 1;
  const cleared = [];
  const fakeSetInterval = (fn, ms) => {
    const id = nextTimerId++;
    intervals.set(id, { fn, ms });
    return id;
  };
  const fakeClearInterval = (id) => {
    cleared.push(id);
    intervals.delete(id);
  };

  let fakeNow = 1798900050;
  const mounted = mountCoreClockSection({
    doc,
    now: () => fakeNow,
    setIntervalImpl: fakeSetInterval,
    clearIntervalImpl: fakeClearInterval,
    watchOpts: {
      Socket: FakeSocket,
      fetchImpl: async () => ({ ok: true, json: async () => ({ events: [] }) }),
      doc,
      place: { protocol: 'https:', host: 'physproof.thisness.us' },
    },
  });
  t.after(() => mounted.destroy());
  await new Promise((r) => setTimeout(r, 10));

  assert.equal(intervals.size, 1);
  const [firstId, firstEntry] = [...intervals.entries()][0];
  assert.equal(firstEntry.ms, 30_000);

  sockets[0].dispatchEvent(
    Object.assign(new Event('message'), {
      data: JSON.stringify({
        events: [{ text: makeWatchLine('tick', 1, { t: 1798900040, done: 10, of: 1000, num: { max_diff: 0 } }) }],
      }),
    })
  );
  assert.equal(mounted.section.byId('clk-standing').textContent, 'RUNNING · UNFINISHED');

  // Advance wall clock > 10 minutes with ZERO new network events; fire the 30s local tick
  fakeNow = 1798900040 + 605;
  firstEntry.fn();
  assert.equal(mounted.section.byId('clk-standing').textContent, 'NO SIGNAL FOR 10 MINUTES');

  // Pause clears interval; resume starts a fresh one; destroy clears it cleanly
  mounted.setPaused(true);
  assert.equal(intervals.size, 0);
  assert.ok(cleared.includes(firstId));

  mounted.setPaused(false);
  assert.equal(intervals.size, 1);
  const [secondId] = [...intervals.keys()];

  mounted.destroy();
  assert.equal(intervals.size, 0);
  assert.ok(cleared.includes(secondId));
});

test('plan-commit scoping omits runs from a different plan commit instead of mixing them under the displayed plan', () => {
  const runs = createRuns();
  // Older run under an earlier plan commit '0001111'
  runs.add(
    parseWatch(
      makeWatchLine(
        'state',
        1,
        {
          t: 1798900010,
          plan: '0001111',
          done: 50,
          of: 100,
          num: { old_max_diff: 999, turn_1: 'compiled' },
          series: { old_kernel: [[1, 0, 999]] },
        },
        'turn-test-00'
      )
    )
  );
  // Newer run under active plan commit 'a1b2c3d'
  runs.add(
    parseWatch(
      makeWatchLine(
        'state',
        1,
        {
          t: 1798900100,
          plan: 'a1b2c3d',
          done: 100,
          of: 1000,
          num: { max_diff: 0, kernel: 'new', tool: 'step-by-step simulator' },
          series: { old_kernel: [[1, 0, 42]], new_kernel: [[100, 0, 0]] },
        },
        'turn-test-01'
      )
    )
  );

  const snap = extractTurnSnapshot(runs.list(), null, null, 1798900120);
  assert.equal(snap.planCommit, 'a1b2c3d');
  assert.equal(snap.otherPlanRunsCount, 1);
  assert.equal(snap.oldKernel.maxDiff, 42, 'must not mix 999 from another plan commit');
  assert.equal(snap.newKernel.text, '100 of 1,000 pairs, largest difference 0 cycles');
  assert.equal(snap.stepStatuses.turn_1, 'not started', 'must not import step status from another plan commit');

  // When a specific planCommit is pinned, runs from any other plan commit are excluded
  const pinnedSnap = extractTurnSnapshot(runs.list(), null, 'feedface', 1798900120);
  assert.equal(pinnedSnap.planCommit, 'feedface');
  assert.equal(pinnedSnap.hasLive, false);
  assert.equal(pinnedSnap.otherPlanRunsCount, 2);
  assert.equal(pinnedSnap.runStanding, 'NO RUN YET');
  assert.equal(pinnedSnap.newKernel.text, EMPTY_FEED_TEXT);
  assert.equal(pinnedSnap.oldKernel.text, EMPTY_FEED_TEXT);
});

test('numbers belong to a kernel only if the run names it, and the page names the program the run names', () => {
  const snapOf = (...lines) => {
    const runs = createRuns();
    for (const line of lines) runs.add(parseWatch(line));
    return extractTurnSnapshot(runs.list(), null, null, 1798900100);
  };
  const body = { done: 5, of: 10, series: { pairs: [[1, 0, 71]] } };
  const nobody = snapOf(makeWatchLine('state', 1, { ...body, part: 'random pairs' }, 'turn-test-07'));
  assert.deepEqual([nobody.oldKernel.rows.length, nobody.newKernel.rows.length, nobody.newKernel.done], [0, 0, null]);
  const both = snapOf(makeWatchLine('state', 1, { ...body, part: 'old kernel, new programs' }, 'turn-test-07'));
  assert.deepEqual([both.oldKernel.rows.length, both.newKernel.rows.length], [0, 0]);
  const old = snapOf(makeWatchLine('state', 1, { ...body, part: 'random pairs', num: { kernel: 'old', tool: 'step-by-step simulator' } }, 'turn-test-07'));
  assert.deepEqual([old.oldKernel.maxDiff, old.newKernel.maxDiff, old.tool], [71, null, 'step-by-step simulator']);
  const fresh = snapOf(makeWatchLine('state', 1, { ...body, part: 'new_kernel random pairs' }, 'turn-test-07'));
  assert.deepEqual([fresh.oldKernel.maxDiff, fresh.newKernel.maxDiff, fresh.tool], [null, 71, '']);
  const ended = snapOf(
    makeWatchLine('tick', 1, { done: 412, of: 1000, num: { max_diff: 0, kernel: 'new' } }, 'turn-test-07'),
    makeWatchLine('end', 2, { status: 'done', done: 1, of: 1, part: 'end' }, 'turn-test-07')
  );
  assert.equal(ended.newKernel.text, '412 of 1,000 pairs, largest difference 0 cycles', 'the last line need not name the kernel again');
  // The run counts every turn, the picture has one point for each pair.
  const more = snapOf(makeWatchLine('state', 1, { done: 28, of: 28, num: { kernel: 'old', max_diff_cycles: 24927 }, series: { old_kernel: [[1, 0, 0], [8, 0, -8009]] } }, 'turn-test-01'));
  assert.equal(more.oldKernel.text, '28 of 28 pairs, largest difference 24,927 cycles (in the picture 8,009)');
});

test('only a committed result object can set landed status or mark verdicts', (t) => {
  const runs = createRuns();
  runs.add(parseWatch(makeWatchLine('tick', 1, { num: { turn_1: 'landed' } }, 'turn-build-02')));
  const liveOnly = extractTurnSnapshot(runs.list(), null, null, 1798900100);
  assert.equal(liveOnly.stepStatuses.turn_1, 'not started');
  assert.equal(liveOnly.markVerdicts.T1a.verdict, null);

  const committed = {
    plan_commit: 'deadbee',
    result_commit: 'cafe123',
    steps: { turn_1: 'landed', turn_2: 'compiled' },
    marks: { T1a: { verdict: 'yes', note: 'observed 71 cycles' }, T1c: { verdict: 'no', note: 'example' } },
  };
  const doc = createMockDocument();
  const mounted = mountCoreClockSection({
    doc,
    watchImpl: () => () => {},
    committed,
  });
  t.after(() => mounted.destroy());
  const root = mounted.section;
  assert.equal(root.byId('clk-unfinished-badge').hidden, true);
  assert.equal(root.byId('clk-plan-commit').textContent, 'deadbee');
  assert.equal(
    root.findAll((n) => n.dataset.step === 'turn_1')[0].findAll((n) => n.className.includes('clk-step-status'))[0].textContent,
    'landed'
  );
  assert.equal(
    root.findAll((n) => n.dataset.mark === 'T1a')[0].findAll((n) => n.className.includes('clk-mark-verdict'))[0].textContent,
    'YES (COMMITTED)'
  );
  assert.equal(
    root.findAll((n) => n.dataset.mark === 'T1c')[0].findAll((n) => n.className.includes('clk-mark-verdict'))[0].textContent,
    'NO (COMMITTED)'
  );
  mounted.destroy();
});

test('source files obey strict CSP, forbidden-word rules, responsive container CSS, and versioned imports', () => {
  const js = fs.readFileSync(path.join(PUB, 'lab_core_clock.js'), 'utf8');
  const css = fs.readFileSync(path.join(PUB, 'lab_core_clock.css'), 'utf8');
  assert.ok(!/\.style\b|innerHTML|outerHTML|insertAdjacentHTML|eval\(/.test(js), 'strict CSP: zero inline styles or innerHTML');
  assert.ok(!/^import /m.test(js), 'lazy imports must use assetUrl() with ?v= cache-busting');
  assert.ok(js.includes("assetUrl('./watch_feed.js')"), 'watch_feed.js loaded with version query');
  assert.ok(js.includes("assetUrl('/lab_core_clock.css')"), 'lab_core_clock.css loaded with version query');
  assert.ok(js.includes('dataset.leanMod'), 'wires data-lean-mod hover chips');
  assert.doesNotMatch(js, FORBIDDEN_RE, 'zero forbidden words in lab_core_clock.js');
  assert.ok(css.includes('@layer views'), 'CSS wrapped in @layer views');
  assert.ok(!css.includes('@keyframes'), 'zero @keyframes in lab_core_clock.css');
  assert.doesNotMatch(css, /@media[^{]*max-width/, 'use @container (max-width:…) rather than @media');
  assert.equal(formatPairCounter({ done: 412, of: 1000, maxDiff: 0 }), '412 of 1,000 pairs, largest difference 0 cycles');
  assert.equal(formatPairCounter({ maxDiff: 1, includePairs: false }), 'largest difference 1 cycle');
});

test('#lab/core in Chrome renders "When does each turn start?" cleanly at 1440px and 390px with zero overflow', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const syntheticLive = {
    events: [
      {
        text: makeWatchLine('state', 1, {
          done: 412,
          of: 1000,
          part: 'verilator random pairs',
          series: {
            old_kernel: [[1, 0, 71], [2, -10, 44], [3, 6, -21]],
            new_kernel: [[410, 0, 0], [411, 0, 0], [412, 0, 0]],
          },
        }, 'turn-test-01'),
      },
      {
        text: makeWatchLine('tick', 2, {
          done: 412,
          of: 1000,
          part: 'verilator random pairs',
          num: { max_diff: 0, kernel: 'new', tool: 'step-by-step simulator' },
        }, 'turn-test-01'),
      },
    ],
    has_more_before: false,
  };
  const { srv, port } = await startStaticServer({ '?log=live': syntheticLive });
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true]]) {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/core` });
    const seen = await cdp.evalJs(`(async () => {
      const until = async (ready) => { for (let i = 0; i < 400 && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); };
      const get = (id) => document.getElementById(id);
      await until(() => get('clk-counter-new') && get('clk-counter-new').textContent.includes('412'));
      const view = get('lab-view');
      const sec = get('clk-turn-section');
      const svg = get('clk-timeline-svg');
      return {
        title: sec.querySelector('.cr-title').textContent,
        unfinished: get('clk-unfinished-badge').textContent,
        antiPeek: get('clk-anti-peek').textContent,
        caption: get('clk-caption').textContent,
        scope: get('clk-scope').textContent,
        oldText: get('clk-counter-old').textContent,
        newText: get('clk-counter-new').textContent,
        oldGaps: svg.querySelectorAll('[data-kernel="old"] .clk-gap').length,
        newGaps: svg.querySelectorAll('[data-kernel="new"] .clk-gap').length,
        svgWidth: Math.round(svg.getBoundingClientRect().width),
        svgHeight: Math.round(svg.getBoundingClientRect().height),
        overflow: view.scrollWidth - view.clientWidth,
        secRightClip: Math.max(0, Math.round(sec.getBoundingClientRect().right - view.getBoundingClientRect().right)),
      };
    })()`);
    assert.equal(seen.title, 'When does each turn start?', `${width}px title`);
    assert.equal(seen.unfinished, 'UNFINISHED', `${width}px unfinished badge`);
    assert.equal(seen.antiPeek, ANTI_PEEK_NOTICE, `${width}px anti-peeking sentence`);
    assert.equal(seen.caption, CLOCK_CAPTION, `${width}px caption`);
    assert.equal(seen.scope, SCOPE_STATEMENT, `${width}px scope`);
    assert.equal(seen.oldText, 'largest difference 71 cycles', `${width}px old counter`);
    assert.equal(seen.newText, '412 of 1,000 pairs, largest difference 0 cycles', `${width}px new counter`);
    assert.equal(seen.oldGaps, 3, `${width}px old kernel drift connectors`);
    assert.equal(seen.newGaps, 0, `${width}px new kernel zero drift`);
    assert.ok(seen.svgWidth > 250 && seen.svgHeight > 80, `${width}px SVG dimensions: ${seen.svgWidth}x${seen.svgHeight}`);
    assert.equal(seen.overflow, 0, `${width}px #lab-view overflow`);
    assert.equal(seen.secRightClip, 0, `${width}px section clipped`);
  }
});
