// "Round 9 now" live status block on #engine. Strict CSP: zero inline styles, zero innerHTML, no verdict color for running jobs.
// Reads `[WATCH|engine|...]` lines from room `lab` (`module=watch:engine`) via `watch_feed.js` for runs `r9-ring`, `r9-swing`, `r9-turn`.

const ASSET_SEARCH = (() => {
  try {
    return new URL(import.meta.url).search || '';
  } catch {
    return '';
  }
})();
const { followWatch, standing } = await import(`./watch_feed.js${ASSET_SEARCH}`);

export const ROUND9_NOTICE =
  'Numbers here come from runs that are still going. Nobody may change a pass mark because of them.';

export const ROUND9_PASS_MARKS_NOTE =
  'Pass marks stay fixed in each job’s plan commit and are judged only when the result lands on main.';

export const ROUND9_JOBS = Object.freeze([
  Object.freeze({
    id: 'ring',
    name: 'RING',
    run: 'r9-ring',
    href: '#lab/ring',
    where: '#lab/ring',
    question: 'Did the black holes grow in every loud merger we can read, and did any of them echo?',
  }),
  Object.freeze({
    id: 'swing',
    name: 'SWING',
    run: 'r9-swing',
    href: '#control/training',
    where: '#control/training',
    question: 'Can a small neural network lift a pendulum from hanging still, and can one prove that it always works?',
  }),
  Object.freeze({
    id: 'turn',
    name: 'TURN',
    run: 'r9-turn',
    href: '#lab/core',
    where: '#lab/core',
    question: 'Can the moment at which one program gets its turn say nothing about the other program?',
  }),
]);

export const ROUND9_COLUMNS = Object.freeze([
  Object.freeze({ key: 'drafted', label: 'statements drafted' }),
  Object.freeze({ key: 'stopped_by_test', label: 'stopped by a test' }),
  Object.freeze({ key: 'stopped_by_critic', label: 'stopped by a critic' }),
  Object.freeze({ key: 'fixed', label: 'fixed' }),
  Object.freeze({ key: 'proved', label: 'proved' }),
  Object.freeze({ key: 'sent_back', label: 'sent back by Claude' }),
]);

let roundsCssLoaded = false;
function ensureRoundsCss(assetUrl) {
  if (roundsCssLoaded || typeof document === 'undefined') return;
  roundsCssLoaded = true;
  if (document.getElementById('engine-rounds-css-link')) return;
  const link = document.createElement('link');
  link.id = 'engine-rounds-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl ? assetUrl('/engine_rounds.css') : `/engine_rounds.css${ASSET_SEARCH}`;
  document.head?.appendChild?.(link);
}

function defaultH(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'on' && typeof v === 'object') {
        for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
      } else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(typeof kid === 'object' ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const isCount = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const fmtCount = (v) => (isCount(v) ? Math.round(v).toLocaleString('en-US') : '—');

/** Summarizes `watch:engine` runs for RING, SWING, and TURN without rendering any verdict. */
export function summarizeRound9Runs(runs, now = Date.now() / 1000) {
  const all = runs?.list?.() || [];
  const jobs = ROUND9_JOBS.map((spec) => {
    // A job may count under a longer name too, such as r9-turn-counts. The newest one comes first and holds the counts of now.
    const r = all.find((x) => x.run === spec.run || x.run.startsWith(`${spec.run}-`));
    if (!r) {
      return {
        ...spec,
        hasRun: false,
        status: 'No run yet.',
        tone: 'dim',
        plan: '—',
        part: '—',
        progress: '—',
        counts: Object.fromEntries(ROUND9_COLUMNS.map((c) => [c.key, null])),
        note: '',
      };
    }
    const status = standing(r, now);
    const tone =
      status === 'RUNNING · UNFINISHED'
        ? 'live'
        : status === 'RUN FAILED'
          ? 'fail'
          : 'warn';
    const mergedNum = { ...(r.state?.num || {}), ...(r.last?.num || {}) };
    const counts = Object.fromEntries(
      ROUND9_COLUMNS.map((c) => [c.key, isCount(mergedNum[c.key]) ? mergedNum[c.key] : null])
    );
    const last = r.last || r.state;
    const progress = last && isCount(last.done) && last.of > 0 ? `${Math.round(last.done)}/${Math.round(last.of)}` : '—';
    return {
      ...spec,
      hasRun: true,
      status,
      tone,
      plan: String(r.plan || '—').slice(0, 10),
      part: String(last?.part || '—'),
      progress,
      counts,
      note: String(last?.note || ''),
    };
  });
  return { jobs, hasAnyRun: jobs.some((j) => j.hasRun) };
}

/** Renders the "Round 9 now" block into `container` with zero inline styles and zero innerHTML. */
export function renderRound9Section(container, summary, { h = defaultH, linkStatus = '' } = {}) {
  const tip =
    'Live counts sent by the three round 9 swarms while work is still going.\x1eRead from room lab, module watch:engine (runs r9-ring, r9-swing, r9-turn). No figure here is a final verdict.';
  const plain = h(
    'div',
    { class: 'eg-say' },
    h(
      'p',
      null,
      h('b', null, 'Live statement counts from round 9 while work is still going. '),
      'Each row tracks Lean statements as they move from a draft through tests, critics, proofs, and Claude’s review. ',
      ROUND9_PASS_MARKS_NOTE
    )
  );
  const headRight = summary.hasAnyRun
    ? linkStatus || 'watching watch:engine'
    : linkStatus === 'the history could not be read'
      ? 'No run yet. · feed history unavailable'
      : 'No run yet.';

  const header = h(
    'div',
    { class: 'eg-r9-head' },
    h(
      'div',
      { class: 'eg-r9-title' },
      h(
        'h3',
        null,
        h(
          'span',
          {
            tabindex: 0,
            'data-tip-title': 'Round 9 now',
            'data-tip-tag': 'UNFINISHED',
            'data-tip-tone': 'sorry',
            'data-tip': tip,
          },
          'ROUND 9 NOW'
        )
      ),
      h('span', { class: 'eg-r9-badge' }, 'UNFINISHED')
    ),
    h('span', { class: 'eg-r9-link' }, headRight)
  );

  const warning = h(
    'p',
    { class: 'eg-r9-warn' },
    h('b', null, 'UNFINISHED'),
    ROUND9_NOTICE
  );

  const thead = h(
    'thead',
    null,
    h(
      'tr',
      null,
      h('th', null, 'job'),
      h('th', null, 'status'),
      h('th', null, 'plan'),
      ...ROUND9_COLUMNS.map((c) => h('th', null, c.label))
    )
  );

  const tbody = h(
    'tbody',
    null,
    summary.jobs.map((job) =>
      h(
        'tr',
        null,
        h(
          'td',
          null,
          h(
            'div',
            { class: 'eg-r9-job' },
            h('a', { class: 'eg-link', href: job.href }, job.name),
            h('small', null, job.question)
          )
        ),
        h(
          'td',
          { 'data-col': 'status' },
          h('span', { class: `eg-r9-st is-${job.tone}` }, job.status)
        ),
        h(
          'td',
          { 'data-col': 'plan' },
          h(
            'div',
            { class: 'eg-r9-plan' },
            h('span', { class: job.hasRun ? 'eg-w' : 'eg-dim' }, job.plan),
            job.hasRun ? h('small', null, `${job.part}${job.progress !== '—' ? ` · ${job.progress}` : ''}`) : null
          )
        ),
        ...ROUND9_COLUMNS.map((col) => {
          const val = job.counts[col.key];
          return h(
            'td',
            { 'data-col': col.label },
            h('span', { class: `eg-r9-num${isCount(val) ? '' : ' is-dim'}` }, fmtCount(val))
          );
        })
      )
    )
  );

  const table = h('table', { class: 'eg-t eg-r9-t' }, thead, tbody);
  container.replaceChildren(header, plain, warning, table);
}

/** Mounts "Round 9 now" onto `container` and subscribes to `watch:engine` via `watch_feed.js`. Returns a stop function. */
export function mountEngineRounds(
  container,
  { h = defaultH, assetUrl, followWatchImpl = followWatch, nowFn = () => Date.now() / 1000, followOpts = {} } = {}
) {
  if (!container) return () => {};
  ensureRoundsCss(assetUrl);
  let lastRuns = null;
  let linkStatus = '';
  const draw = () => renderRound9Section(container, summarizeRound9Runs(lastRuns, nowFn()), { h, linkStatus });
  draw();
  // A run that falls silent sends nothing that would redraw the table, so a clock looks every half minute. It asks no server.
  const silenceTimer = setInterval(() => lastRuns && draw(), followOpts.clockEveryMs || 30_000);
  let stop = () => {};
  try {
    stop = followWatchImpl(
      'engine',
      (runs) => {
        lastRuns = runs;
        draw();
      },
      {
        ...followOpts,
        onLink: (msg) => {
          linkStatus = String(msg || '');
          draw();
        },
      }
    );
  } catch {
    linkStatus = 'the history could not be read';
    draw();
  }
  return () => {
    clearInterval(silenceTimer);
    try {
      stop?.();
    } catch {
      /* already stopped */
    }
  };
}
