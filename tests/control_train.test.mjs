import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  EMPTY_MESSAGE,
  MAP_COLS,
  MAP_LABEL,
  MAP_ROWS,
  MODEL_LIMITS,
  MARKS_HEAD,
  PASS_MARKS,
  TRAIN_TITLE,
  UNFINISHED_BADGE,
  UNFINISHED_GUARD,
  decodeMapBit,
  decodeMapRows,
  drawCurvesPanel,
  drawMapPanel,
  drawMotionPanel,
  extractCurvesAndRivals,
  extractMetricItems,
  formatPendulumCaption,
  isCartPoleRun,
  layoutRivalLabels,
  mountControlTrain,
  parsePathPoints,
  samplePathAt,
  standingClass,
  summarizeMapGrid,
} from '../public/control_train.js';
import { createRuns, parseWatch, standing } from '../public/watch_feed.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public');

const BANNED_UI = [
  /learns like a brain/i,
  /AI beats classical control/i,
  /proved safe robot/i,
  /\bfirst\b/i,
  /\bpassed\b/i,
  /[✓✔✅]/,
];

const GREEN_PATTERNS = [
  /\bc-pure\b/,
  /--pure\b/,
  /#34d399/i,
  /#10b981/i,
  /#22c55e/i,
  /#6ee7b7/i,
  /rgb\(\s*52\s*,\s*211\s*,\s*153\s*\)/i,
  /oklch\([^)]*162\)/i,
];

function watchLine(kind, n, more = {}, run = 'swing-train-01') {
  return `[WATCH|swing|${kind}] ${JSON.stringify({
    v: 1,
    run,
    n,
    t: 1798900000 + n * 15,
    plan: '1a2b3c4',
    part: 'training seed 1',
    done: n,
    of: 20,
    ...more,
  })}`;
}

/** Independent arithmetic reference decoder using division/modulo (no BigInt, no bitwise ops). */
function referenceDecodeBit(val, col) {
  return Math.floor(val / (2 ** col)) % 2 === 1;
}

/** Minimal DOM + Canvas2D double for deterministic Node testing without browser overhead. */
function makeFakeCanvasCtx() {
  const ops = [];
  const colors = new Set();
  let fillStyle = '#000000';
  let strokeStyle = '#000000';
  return {
    ops,
    colors,
    font: '',
    lineWidth: 1,
    get fillStyle() { return fillStyle; },
    set fillStyle(v) { fillStyle = String(v); colors.add(fillStyle); },
    get strokeStyle() { return strokeStyle; },
    set strokeStyle(v) { strokeStyle = String(v); colors.add(strokeStyle); },
    setTransform() {},
    setLineDash() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    fill() { ops.push({ op: 'fill', fillStyle }); },
    stroke() { ops.push({ op: 'stroke', strokeStyle }); },
    fillRect(x, y, w, h) { ops.push({ op: 'fillRect', x, y, w, h, fillStyle }); },
    strokeRect(x, y, w, h) { ops.push({ op: 'strokeRect', x, y, w, h, strokeStyle }); },
    fillText(text, x, y) { ops.push({ op: 'fillText', text, x, y, fillStyle }); },
    measureText(text) { return { width: String(text).length * 6.6 }; },
  };
}

function makeFakeDom() {
  class FakeNode {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.id = '';
      this.className = '';
      this.children = [];
      this.parentNode = null;
      this.attrs = {};
      this.hidden = false;
      this.value = '';
      this.max = 100;
      this.selected = false;
      this.width = 0;
      this.height = 0;
      this._text = '';
      this._listeners = new Map();
      this._ctx = tag === 'canvas' ? makeFakeCanvasCtx() : null;
    }
    get textContent() {
      if (this.children.length === 0) return this._text;
      return this._text + this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      this._text = String(v);
      this.children = [];
    }
    setAttribute(k, v) { this.attrs[k] = String(v); }
    getAttribute(k) { return this.attrs[k] ?? null; }
    append(...nodes) {
      for (const n of nodes) {
        if (typeof n === 'string') {
          const tn = new FakeNode('#text');
          tn._text = n;
          tn.parentNode = this;
          this.children.push(tn);
        } else if (n) {
          n.parentNode = this;
          this.children.push(n);
        }
      }
    }
    appendChild(n) { this.append(n); return n; }
    prepend(n) {
      n.parentNode = this;
      this.children.unshift(n);
    }
    insertBefore(n, ref) {
      const idx = this.children.indexOf(ref);
      n.parentNode = this;
      if (idx < 0) this.children.push(n);
      else this.children.splice(idx, 0, n);
    }
    insertAdjacentElement(pos, n) {
      if (pos === 'afterend' && this.parentNode) {
        const idx = this.parentNode.children.indexOf(this);
        n.parentNode = this.parentNode;
        this.parentNode.children.splice(idx + 1, 0, n);
      }
    }
    replaceChildren(...nodes) {
      this.children = [];
      this._text = '';
      this.append(...nodes);
    }
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set());
      this._listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) { this._listeners.get(type)?.delete(fn); }
    dispatchEvent(ev) {
      for (const fn of this._listeners.get(ev.type) || []) fn(ev);
    }
    getContext() { return this._ctx; }
    getBoundingClientRect() { return { width: 380, height: 240 }; }
    walk(fn) {
      fn(this);
      for (const c of this.children) c.walk(fn);
    }
    querySelector(sel) {
      let hit = null;
      this.walk((n) => {
        if (hit) return;
        if (sel.startsWith('#') && n.id === sel.slice(1)) hit = n;
        else if (sel.startsWith('.') && n.className.split(/\s+/).includes(sel.slice(1))) hit = n;
      });
      return hit;
    }
  }

  const head = new FakeNode('head');
  const root = new FakeNode('section');
  root.id = 'control-view';
  const explainer = new FakeNode('div');
  explainer.id = 'ctrl-explainer';
  const grid = new FakeNode('div');
  grid.className = 'ctrl-grid';
  root.append(explainer, grid);

  const docListeners = new Map();
  const doc = {
    head,
    hidden: false,
    createElement: (tag) => new FakeNode(tag),
    createTextNode: (text) => {
      const n = new FakeNode('#text');
      n._text = String(text);
      return n;
    },
    getElementById: (id) => head.querySelector(`#${id}`) || root.querySelector(`#${id}`),
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { docListeners.get(type)?.delete(fn); },
    dispatch(type) { for (const fn of docListeners.get(type) || []) fn({ type }); },
  };

  let nextRaf = 1;
  const rafs = new Map();
  const win = {
    devicePixelRatio: 1,
    location: { protocol: 'https:', host: 'physproof.thisness.us' },
    matchMedia: () => ({ matches: false }),
    getComputedStyle: () => ({ getPropertyValue: () => '12px' }),
    requestAnimationFrame(cb) { const id = nextRaf++; rafs.set(id, cb); return id; },
    cancelAnimationFrame(id) { rafs.delete(id); },
    rafs,
  };

  return { doc, win, head, root, explainer, grid };
}

test('empty state: shows UNFINISHED, verbatim guard sentence, S1-S5 marks, model limits, Plan commit pending, and "No run yet." with zero fake numbers', () => {
  const { doc, win, head, root, explainer } = makeFakeDom();
  let followedJob = null;
  let stopped = 0;
  const ctrl = mountControlTrain(root, {
    afterEl: explainer,
    doc,
    win,
    follow: (job, _onChange, opts) => {
      followedJob = job;
      opts.onLink?.('connected');
      return () => { stopped++; };
    },
  });

  assert.equal(followedJob, 'swing');
  assert.equal(root.children[0], explainer);
  assert.equal(root.children[1].id, 'ctrl-train-sec', 'mounted right after #ctrl-explainer and before .ctrl-grid');
  assert.equal(root.children[2].className, 'ctrl-grid');

  const cssLink = head.querySelector('#control-train-css-link');
  assert.ok(cssLink, 'lazily injects control_train.css link');
  assert.equal(cssLink.rel, 'stylesheet');
  assert.match(cssLink.href, /^\/control_train\.css(\?v=.*)?$/);

  const sec = root.querySelector('#ctrl-train-sec');
  const fullText = sec.textContent;
  assert.ok(fullText.includes(TRAIN_TITLE));
  assert.ok(fullText.includes(UNFINISHED_BADGE));
  assert.ok(fullText.includes(UNFINISHED_GUARD));
  assert.ok(fullText.includes('Plan commit:pending'));
  assert.ok(fullText.includes(MODEL_LIMITS));
  assert.ok(fullText.includes(EMPTY_MESSAGE));
  assert.ok(fullText.includes(MARKS_HEAD), 'the marks must be called goals, not results');
  for (const mark of PASS_MARKS) {
    assert.ok(fullText.includes(`${mark.id}:`), `missing ${mark.id}`);
    assert.ok(fullText.includes(mark.text), `missing text for ${mark.id}`);
    assert.match(mark.text, /^[A-Z].*\.$/, `${mark.id} must be one plain sentence`);
    assert.doesNotMatch(mark.text, /\b(Q4\.11|ZOH|decide \+kernel)\b|<=|>=|\+-/, `${mark.id} must stay free of shorthand jargon`);
  }
  assert.doesNotMatch(MODEL_LIMITS, /\bZOH\b/, 'model limits must stay in plain English');

  assert.equal(sec.querySelector('#ctrl-train-empty').hidden, false);
  assert.equal(sec.querySelector('#ctrl-train-run-bar').hidden, true);
  assert.equal(sec.querySelector('#ctrl-train-panels').hidden, true);
  assert.equal(sec.querySelector('#ctrl-train-kpis').hidden, true);
  assert.equal(win.rafs.size, 0, 'zero RAF scheduled in empty state');

  for (const rx of BANNED_UI) assert.doesNotMatch(fullText, rx, `banned phrase matched: ${rx}`);
  ctrl.destroy();
  assert.equal(stopped, 1, 'destroy stops followWatch cleanly');
});

test('48-bit map decoding: exact for all bits 0..47 including bits 32..47, cross-checked against independent arithmetic reference', () => {
  // Confirm JS 32-bit bitwise >> actually fails on bit 32, proving BigInt/arithmetic is required.
  const bit32 = 2 ** 32;
  assert.equal(((bit32 >> 32) & 1), 0, 'JS 32-bit bitwise shift breaks on bit 32');
  assert.equal(decodeMapBit(bit32, 32), true, 'decodeMapBit handles bit 32');
  assert.equal(decodeMapBit(2 ** 47, 47), true, 'decodeMapBit handles bit 47');
  assert.equal(decodeMapBit(2 ** 47, 15), false, 'bit 47 does not alias to bit 15');

  const edgeRows = [
    0,
    1,
    2 ** 31,
    2 ** 32,
    2 ** 33 + 2 ** 40 + 2 ** 47,
    2 ** 48 - 1, // 281474976710655
    0xaaaaaaaaaaaa, // alternating odd bits across all 48 columns
    0x555555555555, // alternating even bits across all 48 columns
  ];

  // Fill 32 deterministic rows covering bits 0..47
  const fullMap = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    let val = r < edgeRows.length ? edgeRows[r] : 0;
    if (r >= edgeRows.length) {
      for (let c = 0; c < MAP_COLS; c++) {
        if ((r * 7 + c * 13) % 5 === 0) val += 2 ** c;
      }
    }
    fullMap.push([val]);
  }

  const grid = decodeMapRows(fullMap);
  assert.equal(grid.length, MAP_ROWS);
  let refLit = 0;
  for (let r = 0; r < MAP_ROWS; r++) {
    assert.equal(grid[r].length, MAP_COLS);
    const val = fullMap[r][0];
    for (let c = 0; c < MAP_COLS; c++) {
      const expected = referenceDecodeBit(val, c);
      assert.equal(decodeMapBit(val, c), expected, `bit mismatch at row=${r}, col=${c}`);
      assert.equal(grid[r][c] === 1, expected, `grid mismatch at row=${r}, col=${c}`);
      if (expected) refLit++;
    }
  }
  const summary = summarizeMapGrid(grid);
  assert.equal(summary.lit, refLit);
  assert.equal(summary.total, MAP_ROWS * MAP_COLS);

  // Invalid / out-of-range inputs fail closed
  assert.equal(decodeMapBit(-1, 0), false);
  assert.equal(decodeMapBit(NaN, 0), false);
  assert.equal(decodeMapBit(1, -1), false);
  assert.equal(decodeMapBit(1, 48), false);
  assert.equal(decodeMapBit(2 ** 48, 0), false);
});

test('pendulum & cart-pole trajectory parsing, wrap-safe interpolation, and captions', () => {
  const runs = createRuns();
  runs.add(parseWatch(watchLine('state', 1, {
    num: { minutes: 12, sim_pct: 94.1, sure_pct: 62.5 },
    series: {
      path: [
        [0.0, Math.PI - 0.05, 0.0, 0.4],
        [0.2, -Math.PI + 0.05, 0.3, 0.4],
        [0.4, 0.1, -0.02, -0.1],
      ],
    },
  }, 'swing-train-01')));
  const [pendRun] = runs.list();
  assert.equal(isCartPoleRun(pendRun), false);
  const parsedPend = parsePathPoints(pendRun);
  assert.equal(parsedPend.mode, 'pendulum');
  assert.equal(parsedPend.points.length, 3);

  // Halfway between pi-0.05 and -pi+0.05 should cross +-pi, NOT jump through 0!
  const mid = samplePathAt(parsedPend, 0.1);
  assert.ok(Math.abs(Math.abs(mid.point.theta) - Math.PI) < 0.06, `expected angle near ±π, got ${mid.point.theta}`);
  const cap = formatPendulumCaption(pendRun, mid.point, 'pendulum');
  assert.equal(cap.headline, 'network after 12 minutes of training');
  assert.match(cap.telemetry, /^t=0\.10 · θ=.* · ω=.* · u=\+0\.40$/);

  // Cart-pole detection by run prefix AND by num.mode === 'cartpole'
  runs.add(parseWatch(watchLine('state', 2, {
    num: { minutes: 4.5 },
    series: { path: [[0, 0.0, Math.PI, 0.8], [0.2, 0.35, 0.12, -0.4]] },
  }, 'swing-cart-01')));
  const cartRun = runs.list().find((r) => r.run === 'swing-cart-01');
  assert.equal(isCartPoleRun(cartRun), true);
  const parsedCart = parsePathPoints(cartRun);
  assert.equal(parsedCart.mode, 'cartpole');
  const cartSample = samplePathAt(parsedCart, 0.1);
  assert.ok(Math.abs(cartSample.point.x - 0.175) < 1e-6);
  const cartCap = formatPendulumCaption(cartRun, cartSample.point, 'cartpole');
  assert.equal(cartCap.headline, 'network after 4.5 minutes of training');
  assert.match(cartCap.telemetry, /x=\+0\.18/);

  // Also mode flag works for non-cart-prefixed run
  runs.add(parseWatch(watchLine('state', 1, { num: { mode: 'cartpole' } }, 'swing-check-03')));
  assert.equal(isCartPoleRun(runs.list().find((r) => r.run === 'swing-check-03')), true);
});

test('two curves, competitor baselines (both % and 0..1 scales), and collision-free rival label layout', () => {
  const runs = createRuns();
  runs.add(parseWatch(watchLine('state', 1, {
    num: {
      rival_table: 93.5,
      rival_hand: 79.0,
      rival_tree: 92.8,
      rival_small_table: 64.2,
      sim_pct: 94.0,
      sure_pct: 88.2,
      start_box: 1,
      weights: 5001,
      seed: 3,
      cells: 384000,
    },
    series: {
      curve_sim: [[0, 12], [2, 85], [5, 94]],
      curve_sure: [[0, 0], [2, 34], [5, 88.2]],
    },
  }, 'swing-train-02')));
  const [run] = runs.list();
  const data = extractCurvesAndRivals(run);
  assert.equal(data.curveSim.length, 3);
  assert.equal(data.curveSure[2][1], 88.2);
  assert.equal(data.rivals.length, 4);
  assert.deepEqual(data.rivals.map((r) => r.label), ['full table', 'hand rule', 'tree', 'small table']);

  // Fraction scale [0, 1] auto-normalizes to 0..100%
  const fracRuns = createRuns();
  fracRuns.add(parseWatch(watchLine('state', 1, {
    num: { rival_table: 0.935, rival_hand: 0.79 },
    series: { curve_sim: [[0, 0.2], [1, 0.94]], curve_sure: [[0, 0.0], [1, 0.72]] },
  }, 'swing-train-03')));
  const fracData = extractCurvesAndRivals(fracRuns.list()[0]);
  assert.ok(Math.abs(fracData.curveSim[1][1] - 94) < 1e-6);
  assert.ok(Math.abs(fracData.rivals[0].pct - 93.5) < 1e-6);

  // Non-overlapping label placement when rivals are clustered tightly near top
  const placed = layoutRivalLabels(
    [
      { label: 'full table', lineY: 22 },
      { label: 'tree', lineY: 23 },
      { label: 'hand rule', lineY: 25 },
      { label: 'small table', lineY: 26 },
    ],
    20,
    200,
    14
  );
  for (let i = 1; i < placed.length; i++) {
    assert.ok(placed[i].labelY - placed[i - 1].labelY >= 14, `labels overlapped: ${JSON.stringify(placed)}`);
    assert.ok(placed[i].labelY >= 20 && placed[i].labelY <= 200);
  }

  // Metrics formatting never emits "passed" or checkmarks
  const metrics = extractMetricItems(run);
  const metricText = metrics.map((m) => `${m.label}: ${m.value}`).join(' ');
  assert.match(metricText, /sim: 94\.0%/);
  assert.match(metricText, /quick check: 88\.2%/);
  assert.match(metricText, /weights: 5,001/);
  assert.match(metricText, /cells: 384,000/);
  assert.match(metricText, /seed: 3/);
  for (const rx of BANNED_UI) assert.doesNotMatch(metricText, rx);
});

test('running, silent, ended, failed, and stopped states NEVER use green, checkmarks, or "passed"', () => {
  const { doc, win, root, explainer } = makeFakeDom();
  const runs = createRuns();
  let trigger = null;
  let nowSec = 1798900050;
  let stopCalls = 0;

  const ctrl = mountControlTrain(root, {
    afterEl: explainer,
    doc,
    win,
    runs,
    nowFn: () => nowSec,
    follow: (_job, onChange, opts) => {
      trigger = onChange;
      opts.onLink?.('connected');
      return () => { stopCalls++; };
    },
  });

  // Push a rich pendulum state with bits 32..47 lit + curves + rivals
  const highRow = 2 ** 32 + 2 ** 47 + 1;
  runs.add(parseWatch(watchLine('state', 1, {
    num: {
      minutes: 6,
      sim_pct: 93.4,
      sure_pct: 71.2,
      start_box: 0,
      weights: 5001,
      seed: 1,
      cells: 96000,
      rival_table: 93.5,
      rival_hand: 79.0,
    },
    series: {
      path: [[0, Math.PI, 0, 0.4], [0.2, 2.5, -1.2, -0.4], [0.4, 0.08, -0.03, 0.0]],
      map: Array.from({ length: 32 }, (_, r) => [r % 2 === 0 ? highRow : 2 ** 40]),
      curve_sim: [[0, 15], [3, 88], [6, 93.4]],
      curve_sure: [[0, 0], [3, 41], [6, 71.2]],
    },
    note: 'quick 96k cell map',
  }, 'swing-train-01')));
  trigger(runs);

  const sec = root.querySelector('#ctrl-train-sec');
  assert.equal(sec.querySelector('#ctrl-train-empty').hidden, true);
  assert.equal(sec.querySelector('#ctrl-train-run-bar').hidden, false);
  assert.equal(sec.querySelector('#ctrl-train-panels').hidden, false);
  assert.equal(sec.querySelector('#ctrl-train-plan').textContent, 'Plan commit:1a2b3c4');
  assert.equal(sec.querySelector('#ctrl-train-standing').textContent, 'RUNNING · UNFINISHED');
  assert.ok(sec.textContent.includes(MAP_LABEL));
  assert.equal(win.rafs.size, 1, 'schedules RAF for live pendulum motion');

  // Inspect all classes & Canvas2D colors across all 3 canvases: strictly ZERO green!
  const allClasses = [];
  sec.walk((n) => { if (n.className) allClasses.push(n.className); });
  for (const cls of allClasses) {
    for (const rx of GREEN_PATTERNS) assert.doesNotMatch(cls, rx, `green class found: ${cls}`);
  }
  for (const id of ['ctrl-train-motion-canvas', 'ctrl-train-map-canvas', 'ctrl-train-curves-canvas']) {
    const cv = sec.querySelector(`#${id}`);
    assert.ok(cv._ctx.ops.length > 0, `${id} must draw`);
    for (const color of cv._ctx.colors) {
      for (const rx of GREEN_PATTERNS) assert.doesNotMatch(color, rx, `green canvas color in ${id}: ${color}`);
    }
  }
  // Verify map canvas actually drew cells in columns 32..47 (high x coordinates)
  const mapOps = sec.querySelector('#ctrl-train-map-canvas')._ctx.ops.filter((o) => o.op === 'fillRect' && o.fillStyle === '#cfe8ff');
  assert.ok(mapOps.some((o) => o.x > 250), 'expected lit cells in high columns (bits 32..47)');

  // Check silent > 10 minutes
  nowSec = 1798900015 + 700;
  ctrl.render();
  assert.equal(sec.querySelector('#ctrl-train-standing').textContent, 'NO SIGNAL FOR 10 MINUTES');
  assert.equal(standingClass('NO SIGNAL FOR 10 MINUTES'), 'ctr-st-stale');

  // Check ended ('done'), failed, stopped — never green, never "passed"
  for (const [status, expected] of [
    ['done', 'RUN ENDED · NOT JUDGED HERE'],
    ['failed', 'RUN FAILED'],
    ['stopped', 'RUN STOPPED'],
  ]) {
    const r2 = createRuns();
    r2.add(parseWatch(watchLine('end', 5, { status }, `swing-${status}-01`)));
    const st = standing(r2.list()[0], nowSec);
    assert.equal(st, expected);
    const cls = standingClass(st);
    for (const rx of GREEN_PATTERNS) assert.doesNotMatch(cls, rx);
    for (const rx of BANNED_UI) assert.doesNotMatch(st, rx);
  }

  for (const rx of BANNED_UI) assert.doesNotMatch(sec.textContent, rx);

  // Pause stops RAF and followWatch; resume restarts both
  ctrl.setPaused(true);
  assert.equal(win.rafs.size, 0, 'setPaused(true) cancels RAF');
  assert.equal(stopCalls, 1, 'setPaused(true) unsubscribes from followWatch');
  ctrl.setPaused(false);
  assert.equal(win.rafs.size, 1, 'setPaused(false) resumes RAF');

  // Also test cart-pole drawing directly
  const cpCtx = makeFakeCanvasCtx();
  drawMotionPanel(cpCtx, 380, 240, { mode: 'cartpole', points: [{ t: 0, x: 0, theta: Math.PI, u: 0.8 }, { t: 0.2, x: 0.4, theta: 0.05, u: -0.5 }] }, { index: 1, point: { t: 0.2, x: 0.4, theta: 0.05, u: -0.5 } });
  assert.ok(cpCtx.ops.length > 5);
  for (const c of cpCtx.colors) for (const rx of GREEN_PATTERNS) assert.doesNotMatch(c, rx);

  const mapCtx = makeFakeCanvasCtx();
  drawMapPanel(mapCtx, 380, 240, decodeMapRows([[2 ** 47]]));
  assert.ok(mapCtx.ops.length > 5);

  const curCtx = makeFakeCanvasCtx();
  drawCurvesPanel(curCtx, 380, 240, { curveSim: [[0, 10], [1, 90]], curveSure: [[0, 0], [1, 70]], rivals: [{ label: 'full table', color: '#c084fc', pct: 93.5 }], xMin: 0, xMax: 1 });
  assert.ok(curCtx.ops.length > 5);

  ctrl.destroy();
});

test('source hygiene: control_train.{js,css} have zero green verdicts, zero innerHTML, zero inline styles, and control_ui.js keeps room=control untouched', () => {
  const trainJs = fs.readFileSync(path.join(PUB, 'control_train.js'), 'utf8');
  const trainCss = fs.readFileSync(path.join(PUB, 'control_train.css'), 'utf8');
  const ctrlJs = fs.readFileSync(path.join(PUB, 'control_ui.js'), 'utf8');

  assert.doesNotMatch(trainJs, /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/);
  assert.doesNotMatch(trainJs, /\.style\./, 'strict CSP: avoid inline .style.* writes in control_train.js');
  assert.doesNotMatch(trainCss, /@media[^{]*max-width/, 'use @container queries inside lazy control_train.css');
  for (const rx of GREEN_PATTERNS) {
    assert.doesNotMatch(trainJs, rx, `green token in control_train.js: ${rx}`);
    assert.doesNotMatch(trainCss, rx, `green token in control_train.css: ${rx}`);
  }
  for (const rx of BANNED_UI) {
    assert.doesNotMatch(trainJs, rx, `banned phrase in control_train.js: ${rx}`);
  }

  // control_ui.js retains existing LIVE FEED room=control untouched and dynamically imports ./control_train.js
  assert.ok(ctrlJs.includes("import(assetUrl('./control_train.js'))"), 'control_ui.js must lazily import ./control_train.js with assetUrl');
  assert.ok(ctrlJs.includes('trainCtrl?.setPaused?.(paused)'), 'control_ui.js must pause control_train on setPaused');
  assert.ok(ctrlJs.includes('/?ch=live&room=control'), 'existing LIVE FEED button room=control must stay untouched');
});
