// #lab/core — "When does each turn start?" (Round 9 TURN live view).
// Reads `watch:turn` lines from the live feed via watch_feed.js. Never judges pass marks or claims results from live runs.

const VERSION = (() => {
  try {
    return new URL(import.meta.url).search;
  } catch {
    return '';
  }
})();
const assetUrl = (path) => `${path}${VERSION}`;
const { createRuns, followWatch, standing } = await import(assetUrl('./watch_feed.js'));

const SVG_NS = 'http://www.w3.org/2000/svg';

// Replaced only by a committed plan/result landing; live watch lines never commit judgments.
export const TURN_PLAN_COMMIT = null;
export const COMMITTED_TURN_DATA = null;

export const PLAN_PLACEHOLDER = 'awaiting committed plan';
export const EMPTY_FEED_TEXT = 'No run yet.';
export const ANTI_PEEK_NOTICE = 'Numbers here come from runs that are still going. Nobody may change a pass mark because of them.';
export const CLOCK_CAPTION = 'B has no clock here. Somebody who watches from outside has one.';
export const SCOPE_STATEMENT = 'What a good result would say, and no more: on this processor, which has no cache, the start of each turn says nothing about the other program. The mailbox, the serial port, and anything outside the circuit such as power use are not covered.';

export const TURN_PASS_MARKS = Object.freeze([
  Object.freeze({
    id: 'T1a',
    label: 'Old kernel leaks',
    how: 'Verilator (computed)',
    criterion: 'For at least one pair of programs A, B’s turn starts at different clock cycles on bootStage3RoundRobinRom.',
  }),
  Object.freeze({
    id: 'T1b',
    label: 'New kernel holds',
    how: 'Verilator (computed)',
    criterion: '1,000 random pairs of programs A (calls, crashes, endless loops, long divisions, early exits) give the same start of every turn of B, to the cycle, on bootStage3FixedTurnRom.',
  }),
  Object.freeze({
    id: 'T1c',
    label: 'Planted mistakes caught',
    how: 'Verilator (computed)',
    criterion: 'Planted mistakes are caught: alarm set from "now", no waiting, S too small, idle turns skipped.',
  }),
  Object.freeze({
    id: 'T2',
    label: 'Turn k = c₀ + k·S',
    how: 'Lean',
    criterion: 'Turn k starts at exactly c₀ + k·S, for every program A and B, on the circuit.',
  }),
  Object.freeze({
    id: 'T3',
    label: 'Cycle-by-cycle B match',
    how: 'Lean',
    criterion: 'B’s registers, memory and letters are the same in each clock cycle of its turns for two programs A and two memories of A, as long as the mailbox is the same at the start of each of B’s turns.',
  }),
  Object.freeze({
    id: 'T4',
    label: 'Old-kernel leak theorem',
    how: 'Lean',
    criterion: 'The old kernel gives something away: a concrete pair, as a theorem on the circuit.',
  }),
  Object.freeze({
    id: 'T5',
    label: 'Waiting share',
    how: 'Measured & worst case from S',
    criterion: 'Which share of all cycles goes into waiting, for both kernels on the same programs, alongside the worst case from S.',
  }),
  Object.freeze({
    id: 'T6',
    label: 'Extra: Verilog bridge',
    how: 'Lean',
    criterion: 'T2 and T3 for the Verilog text, over the existing bridge.',
  }),
]);

export const TURN_PROOF_STEPS = Object.freeze([
  Object.freeze({
    key: 'turn_1',
    id: 'TURN-1',
    title: 'Exact instruction cycle count',
    summary: 'Exact clock cycles for each class of instruction as a function of instruction, privilege mode, and address translation.',
    modules: Object.freeze(['PhysProofSoC.Core64Cycle', 'PhysProofSoC.Core64MulDiv', 'PhysProofSoC.Core64Walk']),
  }),
  Object.freeze({
    key: 'turn_2',
    id: 'TURN-2',
    title: 'wfi wake cycle',
    summary: 'From wfi with interrupts off, the processor resumes a fixed number of cycles after mtime reaches the alarm.',
    modules: Object.freeze(['PhysProofSoC.Core64IrqCorrect']),
  }),
  Object.freeze({
    key: 'turn_3',
    id: 'TURN-3',
    title: 'Slowest handler & fixed S',
    summary: 'From any moment in A’s turn, the handler reaches wfi before the next start; fixes the constant S.',
    modules: Object.freeze(['PhysProofOS.RoundRobinRom']),
  }),
  Object.freeze({
    key: 'turn_4',
    id: 'TURN-4',
    title: 'T2: turn k = c₀ + k·S',
    summary: 'Induction over the turns on the circuit showing turn k starts at c₀ + k·S.',
    modules: Object.freeze(['PhysProofSoC.Core64IrqCorrect']),
  }),
  Object.freeze({
    key: 'turn_5',
    id: 'TURN-5',
    title: 'T3: cycle-by-cycle B equivalence',
    summary: 'Two runs with the same start, the same B, and the same mailbox compared step by step and cycle by cycle.',
    modules: Object.freeze(['PhysProofSystem.CoreRoundRobinNoTimer']),
  }),
  Object.freeze({
    key: 'turn_6',
    id: 'TURN-6',
    title: 'T4: old-kernel leak theorem',
    summary: 'Concrete pair on the circuit showing B’s turn starts at different clock cycles under the old kernel.',
    modules: Object.freeze(['PhysProofOS.RoundRobinRom']),
  }),
]);

// Only a committed landing may set 'landed'; live watch lines are strictly bounded to LIVE_STEP_STATUSES.
export const LIVE_STEP_STATUSES = Object.freeze(['not started', 'drafted', 'fixed', 'compiled', 'sent back']);
export const ALL_STEP_STATUSES = Object.freeze([...LIVE_STEP_STATUSES, 'landed']);
const LIVE_STATUS_SET = new Set(LIVE_STEP_STATUSES);
const ALL_STATUS_SET = new Set(ALL_STEP_STATUSES);

const isFin = (v) => typeof v === 'number' && Number.isFinite(v);
const isNonNeg = (v) => isFin(v) && v >= 0;
const fmtInt = (v) => Math.round(v).toLocaleString('en-US');
const mergeMax = (a, b) => (isNonNeg(a) && isNonNeg(b) ? Math.max(a, b) : isNonNeg(a) ? a : isNonNeg(b) ? b : null);

/** Normalizes series rows `[pair, start_secret_1, start_secret_2]` (relative to planned turn start). */
export function normalizeSeriesRows(rows) {
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2 || !row.every(isFin)) continue;
    if (row.length >= 3) out.push([row[0], row[1], row[2]]);
    else out.push([row[0], 0, row[1]]);
  }
  return out;
}

/** Independently computes max |start_secret_1 - start_secret_2| over normalized `[pair, s1, s2]` rows. */
export function computeMaxDiff(rows) {
  const norm = normalizeSeriesRows(rows);
  if (!norm.length) return null;
  let best = 0;
  for (const [, s1, s2] of norm) {
    const diff = Math.abs(s1 - s2);
    if (diff > best) best = diff;
  }
  return best;
}

/** Formats live or committed pair progress without inventing numbers when data are absent.
 *  `drawn`: the largest difference among the points of the picture, which may hold only some of the turns. */
export function formatPairCounter({ done = null, of = null, maxDiff = null, drawn = null, includePairs = true } = {}) {
  const unit = `${maxDiff === 1 ? 'cycle' : 'cycles'}${isNonNeg(drawn) && drawn < maxDiff ? ` (in the picture ${fmtInt(drawn)})` : ''}`;
  if (includePairs && isNonNeg(done) && isFin(of) && of > 0) {
    if (isNonNeg(maxDiff)) return `${fmtInt(done)} of ${fmtInt(of)} pairs, largest difference ${fmtInt(maxDiff)} ${unit}`;
    return `${fmtInt(done)} of ${fmtInt(of)} pairs`;
  }
  if (isNonNeg(maxDiff)) return `largest difference ${fmtInt(maxDiff)} ${unit}`;
  return EMPTY_FEED_TEXT;
}

function normalizeStepStatus(raw, allowLanded) {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (allowLanded && ALL_STATUS_SET.has(clean)) return clean;
  if (LIVE_STATUS_SET.has(clean)) return clean;
  return null;
}

function pickNum(obj, keys) {
  if (!obj || typeof obj !== 'object') return null;
  for (const key of keys) {
    if (isNonNeg(obj[key])) return obj[key];
  }
  return null;
}

function pickSeries(obj, keys) {
  if (!obj || typeof obj !== 'object') return [];
  for (const key of keys) {
    const rows = normalizeSeriesRows(obj[key]);
    if (rows.length) return rows;
  }
  return [];
}

/** Which kernel a run is about, in the words of all its lines: its name, `part`, or `kernel` in its numbers. Two answers or none give null. */
export function kernelOf(run) {
  const words = [run.run];
  for (const line of [run.state, run.last, run.end, ...(run.ticks || [])]) words.push(line?.part, line?.num?.kernel);
  const text = words.filter((x) => typeof x === 'string').join(' ').replaceAll('_', ' ');
  const old = /\b(old|round[ -]?robin)\b/i.test(text);
  const fresh = /\b(new|fixed[ -]?turn)\b/i.test(text);
  return old === fresh ? null : old ? 'old' : 'new';
}

function isBuildRun(run) {
  return /^turn-(?:build|proof)\b/i.test(run.run || '');
}

function latestProgressLine(run) {
  const lastTick = run.ticks?.length ? run.ticks[run.ticks.length - 1] : null;
  const st = run.state || null;
  if (lastTick && st) return lastTick.n >= st.n ? lastTick : st;
  if (lastTick || st) return lastTick || st;
  if (run.end && isFin(run.end.of) && run.end.of > 1) return run.end;
  return null;
}

/** Extracts a complete display snapshot from live `watch:turn` runs plus optional committed data. */
export function extractTurnSnapshot(runsList = [], committed = COMMITTED_TURN_DATA, planCommit = TURN_PLAN_COMMIT, now = Date.now() / 1000) {
  const allRuns = Array.isArray(runsList) ? runsList : [];
  const candidatePrimary = allRuns.find((r) => !isBuildRun(r)) || allRuns[0] || null;
  const activePlan = committed?.plan_commit || planCommit || candidatePrimary?.plan || null;
  // Never mix numbers or statuses from a different plan commit under the displayed plan header.
  const list = activePlan ? allRuns.filter((r) => r.plan === activePlan) : allRuns;
  const otherPlanRunsCount = allRuns.length - list.length;
  const hasLive = list.length > 0;
  const primaryRun = list.find((r) => !isBuildRun(r)) || list[0] || null;
  const latestPlan = activePlan;

  let oldRows = normalizeSeriesRows(committed?.old_kernel?.rows);
  let newRows = normalizeSeriesRows(committed?.new_kernel?.rows);
  let oldDone = isNonNeg(committed?.old_kernel?.pairs_done) ? committed.old_kernel.pairs_done : null;
  let oldOf = isNonNeg(committed?.old_kernel?.pairs_of) ? committed.old_kernel.pairs_of : null;
  let oldReportedMax = isNonNeg(committed?.old_kernel?.max_diff) ? committed.old_kernel.max_diff : null;
  let newDone = isNonNeg(committed?.new_kernel?.pairs_done) ? committed.new_kernel.pairs_done : null;
  let newOf = isNonNeg(committed?.new_kernel?.pairs_of) ? committed.new_kernel.pairs_of : null;
  let newReportedMax = isNonNeg(committed?.new_kernel?.max_diff) ? committed.new_kernel.max_diff : null;

  // Scan live runs from newest to oldest so the latest observation wins for each kernel.
  let tool = '';
  for (const run of list) {
    const stateSeries = run.state?.series || {};
    const lastTick = run.ticks?.length ? run.ticks[run.ticks.length - 1] : null;
    const progLine = latestProgressLine(run);
    const num = { ...(run.state?.num || {}), ...(lastTick?.num || {}), ...(run.last?.num || {}) };
    // Numbers without a kernel are shown for neither: a slip in a name must not turn the old kernel into the new one.
    const about = isBuildRun(run) ? null : kernelOf(run);
    const oldOnly = about === 'old';
    const newOnly = about === 'new';
    if (!tool) tool = typeof num.tool === 'string' ? num.tool : '';

    if (!oldRows.length) {
      const explicitOld = pickSeries(stateSeries, ['old_kernel', 'old', 'old_delta', 'round_robin']);
      if (explicitOld.length) oldRows = explicitOld;
      else if (oldOnly) oldRows = pickSeries(stateSeries, ['delta_cycles', 'pairs', 'turns']);
    }
    if (!newRows.length) {
      const explicitNew = pickSeries(stateSeries, ['new_kernel', 'new', 'new_delta', 'fixed_turn']);
      if (explicitNew.length) newRows = explicitNew;
      else if (newOnly) newRows = pickSeries(stateSeries, ['delta_cycles', 'pairs', 'turns']);
    }

    if (oldReportedMax === null) {
      const m = pickNum(num, ['old_max_diff', 'old_max_diff_cycles', 'old_largest_diff', 'old_diff', 'old_delta_max']);
      if (m !== null) oldReportedMax = m;
      else if (oldOnly) oldReportedMax = pickNum(num, ['max_diff', 'max_diff_cycles', 'largest_diff', 'diff', 'delta_max']);
    }
    if (oldDone === null && oldOf === null) {
      const od = pickNum(num, ['old_done', 'old_pairs']);
      const oo = pickNum(num, ['old_of', 'old_total']);
      if (od !== null && oo !== null && oo > 0) {
        oldDone = od;
        oldOf = oo;
      } else if (oldOnly && isNonNeg(progLine?.done) && isFin(progLine?.of) && progLine.of > 0) {
        oldDone = progLine.done;
        oldOf = progLine.of;
      }
    }

    if (newReportedMax === null) {
      const m = pickNum(num, ['new_max_diff', 'new_max_diff_cycles', 'new_largest_diff', 'new_diff', 'new_delta_max']);
      if (m !== null) newReportedMax = m;
      else if (newOnly) newReportedMax = pickNum(num, ['max_diff', 'max_diff_cycles', 'largest_diff', 'diff', 'delta_max']);
    }
    if (newDone === null && newOf === null) {
      const nd = pickNum(num, ['new_done', 'new_pairs']);
      const no = pickNum(num, ['new_of', 'new_total']);
      if (nd !== null && no !== null && no > 0) {
        newDone = nd;
        newOf = no;
      } else if (newOnly && isNonNeg(progLine?.done) && isFin(progLine?.of) && progLine.of > 0) {
        newDone = progLine.done;
        newOf = progLine.of;
      }
    }
  }

  const oldMaxDiff = mergeMax(oldReportedMax, computeMaxDiff(oldRows));
  const newMaxDiff = mergeMax(newReportedMax, computeMaxDiff(newRows));

  // Proof steps: committed status (which alone can write 'landed') + newest valid live status (capped below 'landed').
  const stepStatuses = {};
  for (let i = 0; i < TURN_PROOF_STEPS.length; i++) {
    const step = TURN_PROOF_STEPS[i];
    const idx = i + 1;
    const fromCommitted = normalizeStepStatus(committed?.steps?.[step.key], true);
    if (fromCommitted === 'landed') {
      stepStatuses[step.key] = 'landed';
      continue;
    }
    let liveStatus = null;
    for (const run of list) {
      const num = { ...(run.state?.num || {}), ...(run.last?.num || {}) };
      for (const k of [step.key, `step_${idx}`, `turn${idx}`, `step${idx}`]) {
        const parsed = normalizeStepStatus(num[k], false);
        if (parsed) {
          liveStatus = parsed;
          break;
        }
      }
      if (liveStatus) break;
    }
    stepStatuses[step.key] = liveStatus || fromCommitted || 'not started';
  }

  // Pass marks: NEVER judged from live runs; ONLY from committed result object.
  const markVerdicts = {};
  for (const mark of TURN_PASS_MARKS) {
    const entry = committed?.marks?.[mark.id];
    const verdict = entry?.verdict === 'yes' || entry?.verdict === 'no' ? entry.verdict : null;
    markVerdicts[mark.id] = {
      verdict,
      note: typeof entry?.note === 'string' ? entry.note : '',
    };
  }

  const isFinalCommitted = Boolean(committed?.result_commit && !hasLive);
  const runStanding = primaryRun ? standing(primaryRun, now) : 'NO RUN YET';
  const hasAnyData = hasLive || oldRows.length > 0 || newRows.length > 0 || oldMaxDiff !== null || newMaxDiff !== null;

  return {
    hasLive,
    hasAnyData,
    isFinalCommitted,
    planCommit: latestPlan,
    otherPlanRunsCount,
    resultCommit: committed?.result_commit || null,
    primaryRun,
    runsCount: list.length,
    runStanding,
    tool,
    oldKernel: {
      rows: oldRows,
      done: oldDone,
      of: oldOf,
      maxDiff: oldMaxDiff,
      text: formatPairCounter({ done: oldDone, of: oldOf, maxDiff: oldMaxDiff, drawn: computeMaxDiff(oldRows), includePairs: oldDone !== null && oldOf !== null }),
    },
    newKernel: {
      rows: newRows,
      done: newDone,
      of: newOf,
      maxDiff: newMaxDiff,
      text: formatPairCounter({ done: newDone, of: newOf, maxDiff: newMaxDiff, drawn: computeMaxDiff(newRows), includePairs: true }),
    },
    stepStatuses,
    markVerdicts,
  };
}

function addClockStylesheet(doc) {
  if (!doc?.head || doc.getElementById?.('lab-core-clock-css-link')) return;
  const link = doc.createElement('link');
  link.id = 'lab-core-clock-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_core_clock.css');
  doc.head.append(link);
}

function explain(node, title, tag, technical, plain) {
  if (node.dataset) {
    node.dataset.tipTitle = title;
    node.dataset.tipTag = tag;
    node.dataset.tip = `${technical}\x1e${plain}`;
  }
  return node;
}

function statusClassForStep(status) {
  if (status === 'landed') return 'is-landed';
  if (status === 'sent back') return 'is-back';
  if (status === 'compiled' || status === 'fixed' || status === 'drafted') return 'is-wip';
  return 'is-idle';
}

function standingClass(text, hasLive) {
  if (!hasLive) return 'is-idle';
  if (text === 'RUN FAILED') return 'is-bad';
  return 'is-warn';
}

/** Builds and renders the two-row timing SVG (`bootStage3RoundRobinRom` above, `bootStage3FixedTurnRom` below). */
function renderTimelineSvg(doc, svgRoot, oldRows, newRows) {
  const svgEl = (tag, attrs = {}, text = null) => {
    const node = doc.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    if (text !== null) node.textContent = text;
    return node;
  };

  const allVals = [];
  for (const [, s1, s2] of oldRows) allVals.push(s1, s2);
  for (const [, s1, s2] of newRows) allVals.push(s1, s2);
  const hasPoints = allVals.length > 0;
  const maxAbs = hasPoints ? Math.max(4, ...allVals.map((v) => Math.abs(v))) : 0;

  const bands = [
    { key: 'old', title: 'OLD KERNEL · bootStage3RoundRobinRom', rows: oldRows, yTop: 6, yCenter: 58 },
    { key: 'new', title: 'NEW KERNEL · bootStage3FixedTurnRom', rows: newRows, yTop: 98, yCenter: 150 },
  ];
  const halfSpan = 20;
  const xMin = 56;
  const xMax = 536;
  const children = [];

  for (const band of bands) {
    const group = svgEl('g', { class: `clk-band clk-band-${band.key}`, 'data-kernel': band.key });
    group.append(
      svgEl('rect', { x: 4, y: band.yTop, width: 552, height: 84, rx: 3, class: 'clk-track' }),
      svgEl('text', { x: 14, y: band.yTop + 18, class: 'clk-band-label' }, band.title),
      svgEl('text', { x: 14, y: band.yCenter + 4, class: 'clk-zero-label' }, 'Δ=0')
    );
    if (band.rows.length) {
      group.append(
        svgEl('line', { x1: 48, y1: band.yCenter, x2: 546, y2: band.yCenter, class: 'clk-zero' }),
        svgEl('text', { x: 546, y: band.yTop + 18, 'text-anchor': 'end', class: 'clk-band-scale' }, `±${fmtInt(maxAbs)} cyc`)
      );
    }
    if (!band.rows.length) {
      group.append(
        svgEl('line', { x1: 48, y1: band.yCenter, x2: 228, y2: band.yCenter, class: 'clk-zero' }),
        svgEl('line', { x1: 366, y1: band.yCenter, x2: 546, y2: band.yCenter, class: 'clk-zero' }),
        svgEl('text', { x: 297, y: band.yCenter + 4, 'text-anchor': 'middle', class: 'clk-empty-svg' }, EMPTY_FEED_TEXT)
      );
    } else {
      const n = band.rows.length;
      const mapY = (delta) => Number((band.yCenter - (delta / maxAbs) * halfSpan).toFixed(2));
      band.rows.forEach(([pair, s1, s2], idx) => {
        const x = Number((n === 1 ? 297 : xMin + (idx / (n - 1)) * (xMax - xMin)).toFixed(2));
        const y1 = mapY(s1);
        const y2 = mapY(s2);
        const diff = Math.abs(s1 - s2);
        if (diff > 0) {
          group.append(svgEl('line', {
            x1: x,
            y1,
            x2: x,
            y2,
            class: 'clk-gap',
            'data-pair': pair,
            'data-diff': diff,
          }));
        }
        group.append(svgEl('circle', {
          cx: x,
          cy: y1,
          r: 4.2,
          class: 'clk-mark-s1',
          'data-pair': pair,
          'data-val': s1,
        }));
        const d = `M${(x - 3.8).toFixed(2)} ${(y2 - 3.8).toFixed(2)}L${(x + 3.8).toFixed(2)} ${(y2 + 3.8).toFixed(2)}M${(x - 3.8).toFixed(2)} ${(y2 + 3.8).toFixed(2)}L${(x + 3.8).toFixed(2)} ${(y2 - 3.8).toFixed(2)}`;
        group.append(svgEl('path', {
          d,
          class: 'clk-mark-s2',
          'data-pair': pair,
          'data-val': s2,
        }));
      });
    }
    children.push(group);
  }
  svgRoot.replaceChildren(...children);
}

const SILENCE_REFRESH_MS = 30_000;

/**
 * Mounts the "When does each turn start?" section for `#lab/core`.
 * Returns `{ section, setPaused, destroy, render, getSnapshot }`.
 */
export function mountCoreClockSection({
  watchImpl = followWatch,
  committed = COMMITTED_TURN_DATA,
  planCommit = TURN_PLAN_COMMIT,
  now = () => Date.now() / 1000,
  doc = typeof document !== 'undefined' ? document : null,
  watchOpts = undefined,
  setIntervalImpl = globalThis.setInterval,
  clearIntervalImpl = globalThis.clearInterval,
  refreshMs = SILENCE_REFRESH_MS,
} = {}) {
  if (!doc) throw new Error('mountCoreClockSection requires a document');
  addClockStylesheet(doc);

  const el = (tag, className = '', text = null) => {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text !== null) node.textContent = text;
    return node;
  };
  const put = (node, text) => {
    if (node.textContent !== text) node.textContent = text;
  };

  const section = el('section', 'pn cr-card clk-card');
  section.id = 'clk-turn-section';

  // Header
  const head = el('div', 'cr-head clk-head');
  const titleWrap = el('div', 'clk-title-wrap');
  const title = explain(
    el('h3', 'cr-title', 'When does each turn start?'),
    'Round 9 TURN · Fixed-turn timing view',
    'LIVE TELEMETRY · UNFINISHED',
    'Reads live watch:turn status lines for bootStage3RoundRobinRom vs bootStage3FixedTurnRom. Live values come from a simulation of the circuit and never decide pass marks.',
    'Shows whether B’s turn starts at the same clock cycle regardless of what program A ran during its own turn.'
  );
  titleWrap.append(title, el('span', 'clk-subtag', 'ROUND 9 · TURN'));

  const badges = el('div', 'clk-badges');
  const unfinishedBadge = el('span', 'clk-pill clk-pill-unfinished', 'UNFINISHED');
  unfinishedBadge.id = 'clk-unfinished-badge';
  const standingBadge = el('span', 'clk-pill clk-pill-standing is-idle', 'NO RUN YET');
  standingBadge.id = 'clk-standing';
  badges.append(unfinishedBadge, standingBadge);
  head.append(titleWrap, badges);

  // Unfinished / pre-registration anti-peeking strip
  const notice = el('div', 'clk-notice');
  const noticeTop = el('div', 'clk-notice-top');
  const planLine = el('span', 'clk-plan-line');
  planLine.append(el('span', 'clk-plan-lbl', 'Plan commit: '));
  const planCode = el('code', 'clk-plan-id', planCommit || PLAN_PLACEHOLDER);
  planCode.id = 'clk-plan-commit';
  const planNote = el('span', 'clk-plan-note', '');
  planNote.id = 'clk-plan-note';
  planLine.append(planCode, planNote);
  const linkState = el('span', 'clk-link-state', 'feed: waiting');
  linkState.id = 'clk-link-state';
  noticeTop.append(planLine, linkState);
  const antiPeek = el('p', 'clk-anti-peek', ANTI_PEEK_NOTICE);
  antiPeek.id = 'clk-anti-peek';
  notice.append(noticeTop, antiPeek);

  // Live random-test counters
  const counters = el('div', 'clk-counters');
  const makeCounterCard = (id, heading, sub) => {
    const box = el('div', 'clk-counter');
    const lbl = el('div', 'clk-counter-lbl', heading);
    const val = el('div', 'clk-counter-val', EMPTY_FEED_TEXT);
    val.id = id;
    const meta = el('div', 'clk-counter-meta', sub);
    box.append(lbl, val, meta);
    return { box, val, meta };
  };
  const oldCounter = makeCounterCard('clk-counter-old', 'OLD KERNEL · bootStage3RoundRobinRom', 'Published round-robin kernel');
  const newCounter = makeCounterCard('clk-counter-new', 'NEW KERNEL · bootStage3FixedTurnRom', 'Fixed-turn kernel (constant S)');
  counters.append(oldCounter.box, newCounter.box);

  // Two-row SVG timing figure + caption
  const figure = el('figure', 'clk-figure');
  const legend = el('div', 'clk-legend');
  const legItem = (swatchClass, glyph, label) => {
    const item = el('span', 'clk-leg-item');
    item.append(el('span', `clk-swatch ${swatchClass}`, glyph), el('span', '', label));
    return item;
  };
  legend.append(
    legItem('clk-sw-s1', '○', 'Program A (secret 1)'),
    legItem('clk-sw-s2', '×', 'Program A (secret 2)'),
    legItem('clk-sw-zero', '', 'Planned turn start (Δ = 0 cycles)')
  );
  const svgWrap = el('div', 'clk-svg-wrap');
  const timelineSvg = doc.createElementNS(SVG_NS, 'svg');
  timelineSvg.setAttribute('viewBox', '0 0 560 188');
  timelineSvg.setAttribute('class', 'clk-svg');
  timelineSvg.setAttribute('role', 'img');
  timelineSvg.setAttribute('aria-label', 'B turn start cycle offset for old kernel above and new kernel below');
  timelineSvg.id = 'clk-timeline-svg';
  svgWrap.append(timelineSvg);
  const caption = el('figcaption', 'clk-caption', CLOCK_CAPTION);
  caption.id = 'clk-caption';
  figure.append(legend, svgWrap, caption);

  // Pre-registered pass marks (T1a..T6)
  const marksWrap = el('div', 'clk-block');
  const marksHead = el('div', 'clk-block-head');
  marksHead.append(
    el('div', 'lab-t', 'PRE-REGISTERED PASS MARKS · T1a–T6'),
    el('span', 'clk-block-note', 'Judged only in a committed result file, never from live lines.')
  );
  const marksGrid = el('div', 'clk-marks-grid');
  marksGrid.id = 'clk-marks';
  const markNodes = new Map();
  for (const mark of TURN_PASS_MARKS) {
    const row = el('div', 'clk-mark');
    row.dataset.mark = mark.id;
    const top = el('div', 'clk-mark-top');
    const idNode = el('span', 'clk-mark-id', `${mark.id} · ${mark.label}`);
    const verdictNode = el('span', 'clk-mark-verdict is-pending', 'UNJUDGED');
    top.append(idNode, verdictNode);
    const crit = el('p', 'clk-mark-crit', mark.criterion);
    const how = el('div', 'clk-mark-how', mark.how);
    row.append(top, crit, how);
    marksGrid.append(row);
    markNodes.set(mark.id, { row, verdictNode, how });
  }
  marksWrap.append(marksHead, marksGrid);

  // 6 Proof steps list (TURN-1..TURN-6)
  const stepsWrap = el('div', 'clk-block');
  const stepsHead = el('div', 'clk-block-head');
  stepsHead.append(
    el('div', 'lab-t', 'PROOF STEPS · TURN-1 TO TURN-6'),
    el('span', 'clk-block-note', 'Only a committed landing sets "landed".')
  );
  const stepsList = el('ol', 'clk-steps-list');
  stepsList.id = 'clk-proof-steps';
  const stepNodes = new Map();
  for (const step of TURN_PROOF_STEPS) {
    const item = el('li', 'clk-step');
    item.dataset.step = step.key;
    const top = el('div', 'clk-step-top');
    const titleNode = el('span', 'clk-step-title', `${step.id} · ${step.title}`);
    const badge = el('span', 'clk-step-status is-idle', 'not started');
    top.append(titleNode, badge);
    const desc = el('p', 'clk-step-desc', step.summary);
    const modRow = el('div', 'clk-step-mods');
    for (const mod of step.modules) {
      const chip = explain(
        el('span', 'clk-mod-chip', mod),
        mod,
        'PHYSPROOF-SYSTEM LEAN MODULE',
        `Referenced Lean module in physproof-system for ${step.id}: ${mod}.`,
        `Existing Lean file in physproof-system that ${step.id} builds on.`
      );
      chip.dataset.leanMod = mod;
      modRow.append(chip);
    }
    item.append(top, desc, modRow);
    stepsList.append(item);
    stepNodes.set(step.key, { item, badge });
  }
  stepsWrap.append(stepsHead, stepsList);

  // Honest scope statement
  const scope = el('p', 'clk-scope', SCOPE_STATEMENT);
  scope.id = 'clk-scope';

  section.append(head, notice, counters, figure, marksWrap, stepsWrap, scope);

  const runs = createRuns();
  let paused = false;
  let destroyed = false;
  let unsubscribe = null;
  let refreshTimer = null;
  let lastSnapshot = null;

  function render(sourceRuns = runs, timestamp = now()) {
    const snap = extractTurnSnapshot(sourceRuns.list(), committed, planCommit, timestamp);
    lastSnapshot = snap;

    unfinishedBadge.hidden = snap.isFinalCommitted;
    put(unfinishedBadge, 'UNFINISHED');
    standingBadge.className = `clk-pill clk-pill-standing ${standingClass(snap.runStanding, snap.hasLive)}`;
    put(standingBadge, snap.runStanding);
    put(planCode, snap.planCommit || PLAN_PLACEHOLDER);
    if (snap.otherPlanRunsCount > 0) {
      put(planNote, ` (${snap.otherPlanRunsCount} run${snap.otherPlanRunsCount === 1 ? '' : 's'} from another plan omitted)`);
    } else {
      put(planNote, '');
    }

    // The program that made the numbers is named by the run, never guessed here.
    const madeBy = `computed in a simulation${snap.tool ? ` · ${snap.tool}` : ''}`;
    put(oldCounter.val, snap.oldKernel.text);
    put(
      oldCounter.meta,
      snap.oldKernel.maxDiff !== null || snap.oldKernel.done !== null
        ? madeBy
        : 'Published round-robin kernel'
    );
    put(newCounter.val, snap.newKernel.text);
    put(
      newCounter.meta,
      snap.newKernel.maxDiff !== null || snap.newKernel.done !== null
        ? madeBy
        : 'Fixed-turn kernel (constant S)'
    );

    renderTimelineSvg(doc, timelineSvg, snap.oldKernel.rows, snap.newKernel.rows);

    for (const mark of TURN_PASS_MARKS) {
      const { verdict, note } = snap.markVerdicts[mark.id];
      const nodes = markNodes.get(mark.id);
      if (verdict === 'yes') {
        nodes.verdictNode.className = 'clk-mark-verdict is-committed-yes';
        put(nodes.verdictNode, 'YES (COMMITTED)');
      } else if (verdict === 'no') {
        nodes.verdictNode.className = 'clk-mark-verdict is-committed-no';
        put(nodes.verdictNode, 'NO (COMMITTED)');
      } else {
        nodes.verdictNode.className = 'clk-mark-verdict is-pending';
        put(nodes.verdictNode, 'UNJUDGED');
      }
      put(nodes.how, note ? `${mark.how} · ${note}` : mark.how);
    }

    for (const step of TURN_PROOF_STEPS) {
      const st = snap.stepStatuses[step.key];
      const nodes = stepNodes.get(step.key);
      nodes.badge.className = `clk-step-status ${statusClassForStep(st)}`;
      put(nodes.badge, st);
    }

    return snap;
  }

  const onLink = (state) => {
    if (destroyed) return;
    put(linkState, `feed: ${state}`);
  };

  function startWatch() {
    if (destroyed || paused || unsubscribe || typeof watchImpl !== 'function') return;
    unsubscribe = watchImpl('turn', (nextRuns) => {
      if (!destroyed) render(nextRuns);
    }, { runs, onLink, ...(watchOpts || {}) });
  }

  function stopWatch() {
    if (!unsubscribe) return;
    const fn = unsubscribe;
    unsubscribe = null;
    fn();
  }

  function startRefreshTimer() {
    if (destroyed || paused || refreshTimer !== null || typeof setIntervalImpl !== 'function') return;
    refreshTimer = setIntervalImpl(() => {
      if (!destroyed && !paused) render(runs);
    }, refreshMs);
  }

  function stopRefreshTimer() {
    if (refreshTimer === null) return;
    const id = refreshTimer;
    refreshTimer = null;
    clearIntervalImpl?.(id);
  }

  render(runs);
  startWatch();
  startRefreshTimer();

  return {
    section,
    render: (nextRuns = runs, timestamp = now()) => render(nextRuns, timestamp),
    getSnapshot: () => lastSnapshot,
    setPaused(next) {
      const flag = Boolean(next);
      if (flag === paused || destroyed) return;
      paused = flag;
      if (paused) {
        stopWatch();
        stopRefreshTimer();
      } else {
        render(runs);
        startWatch();
        startRefreshTimer();
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopWatch();
      stopRefreshTimer();
    },
  };
}
