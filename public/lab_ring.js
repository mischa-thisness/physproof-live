// #lab/ring: Black hole mergers: did they grow, and did any echo?
// Live watcher for [WATCH|ring|...] lines on the lab room feed (core: false, zero Wasm).
// Every number shown here comes from an unfinished off-kernel run; no pass mark is decided on this page.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const tipsMod = await import(`./ring_tips.js${new URL(import.meta.url).search}`);
const watchMod = await import(`./watch_feed.js${new URL(import.meta.url).search}`);

const { el, svg, tip, put, set, card, row, choice } = kit;
const { RING_TIPS, mergerTip, runTip } = tipsMod;
const { createRuns, followWatch: defaultFollowWatch, standing } = watchMod;

export const INTEGRITY_SENTENCE = 'Numbers here come from runs that are still going. Nobody may change a pass mark because of them.';

/** Rule-fixed GWOSC merger list (SNR >= 20, both masses >= 5 M_sun), ordered quietest to loudest. */
export const MERGERS = Object.freeze([
  Object.freeze({ idx: 1, name: 'GW200224', snr: 20.0 }),
  Object.freeze({ idx: 2, name: 'GW250830', snr: 20.2 }),
  Object.freeze({ idx: 3, name: 'GW230927', snr: 20.3 }),
  Object.freeze({ idx: 4, name: 'GW250119', snr: 21.3 }),
  Object.freeze({ idx: 5, name: 'GW241102', snr: 21.7 }),
  Object.freeze({ idx: 6, name: 'GW231123', snr: 21.8, highMassSpin: true }),
  Object.freeze({ idx: 7, name: 'GW250813', snr: 21.8 }),
  Object.freeze({ idx: 8, name: 'GW231206', snr: 21.9 }),
  Object.freeze({ idx: 9, name: 'GW231028', snr: 22.4 }),
  Object.freeze({ idx: 10, name: 'GW251014', snr: 22.5 }),
  Object.freeze({ idx: 11, name: 'GW250331', snr: 24.4 }),
  Object.freeze({ idx: 12, name: 'GW250701_231746', snr: 25.3, oneDetector: true }),
  Object.freeze({ idx: 13, name: 'GW250328', snr: 25.6 }),
  Object.freeze({ idx: 14, name: 'GW190521_074359', snr: 25.9 }),
  Object.freeze({ idx: 15, name: 'GW150914', snr: 26.0, lookedAtBefore: true }),
  Object.freeze({ idx: 16, name: 'GW240615', snr: 26.4 }),
  Object.freeze({ idx: 17, name: 'GW200129', snr: 26.8 }),
  Object.freeze({ idx: 18, name: 'GW240621', snr: 28.2 }),
  Object.freeze({ idx: 19, name: 'GW230627', snr: 28.7 }),
  Object.freeze({ idx: 20, name: 'GW240925', snr: 31.2, calCare: true }),
  Object.freeze({ idx: 21, name: 'GW241127', snr: 31.3 }),
  Object.freeze({ idx: 22, name: 'GW231226', snr: 34.7 }),
  Object.freeze({ idx: 23, name: 'GW241011', snr: 35.8 }),
  Object.freeze({ idx: 24, name: 'GW240920', snr: 37.4 }),
  Object.freeze({ idx: 25, name: 'GW230814', snr: 43.0, oneDetector: true }),
  Object.freeze({ idx: 26, name: 'GW250207', snr: 48.3, calNote: true }),
  Object.freeze({ idx: 27, name: 'GW250114', snr: 78.6, lookedAtBefore: true }),
]);

/** Fixed pass marks from the pre-registered RING plan (never altered from live output). */
export const PASS_MARKS = Object.freeze([
  Object.freeze({ code: 'R1', text: 'Known results back (GW150914 growth 0.90 to 0.995; GW250114 regions overlap)', tipKey: 'markR1' }),
  Object.freeze({ code: 'R2', text: '255 to 285 of 300 planted signals held in the 90% range', tipKey: 'markR2' }),
  Object.freeze({ code: 'R3', text: 'At most 26 of 300 no-growth signals false at 95%', tipKey: 'markR3' }),
  Object.freeze({ code: 'R4', text: '4 planted mistakes caught (5 ms cut, sign, event in noise, swapped delay)', tipKey: 'markR4' }),
  Object.freeze({ code: 'R5', text: 'Second program agrees on 5 loudest (within 1/4 width)', tipKey: 'markR5' }),
  Object.freeze({ code: 'E1', text: 'At least 180 of 200 planted echoes (strength 0.6) found', tipKey: 'markE1' }),
  Object.freeze({ code: 'E2', text: 'At least 274 of 300 upper limits (95%) hold truth', tipKey: 'markE2' }),
  Object.freeze({ code: 'E3', text: '30 to 70 of 1,000 noise stretches below 0.05', tipKey: 'markE3' }),
]);

const MERGER_BY_IDX = new Map(MERGERS.map((m) => [m.idx, m]));
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const fmtNum = (x, d = 2) => (isNum(x) ? x.toFixed(d) : '--');
const fmtSigned = (x, d = 2) => (isNum(x) ? (x < 0 ? `-${Math.abs(x).toFixed(d)}` : x.toFixed(d)) : '--');
const fmtShare = (x) => {
  if (!isNum(x)) return '--';
  const pct = x <= 1 ? x * 100 : x;
  return `${pct.toFixed(1)}%`;
};
const fmtEchoR = (x) => {
  if (!isNum(x)) return '--';
  if (x >= 0 && x <= 1) return `${x.toFixed(3)} (${(x * 100).toFixed(1)}%)`;
  return x.toFixed(3);
};

export function formatUtcTime(epochSec) {
  if (!isNum(epochSec)) return '--';
  const d = new Date(epochSec * 1000);
  const pad = (v) => String(v).padStart(2, '0');
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}

export function formatRelativeAge(epochSec, nowSec) {
  if (!isNum(epochSec) || !isNum(nowSec)) return '';
  const diff = Math.max(0, Math.round(nowSec - epochSec));
  if (diff < 5) return 'just now';
  if (diff < 60) return `${diff} s ago`;
  const mins = Math.floor(diff / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs < 48) return remMins ? `${hrs} h ${remMins} min ago` : `${hrs} h ago`;
  return `${Math.floor(hrs / 24)} d ago`;
}

function readNum(lines, key) {
  for (const ln of lines) {
    if (ln?.num && Object.prototype.hasOwnProperty.call(ln.num, key)) return ln.num[key];
  }
  return undefined;
}

function readSeries(lines, key) {
  for (const ln of lines) {
    const arr = ln?.series?.[key];
    if (Array.isArray(arr) && arr.length > 0) return arr;
  }
  return [];
}

/** Pure aggregator over watch_feed.js runs store (newest lines take precedence per field/event). */
export function summarizeRingRuns(runs, nowSec = Date.now() / 1000) {
  const list = runs?.list ? runs.list() : [];
  if (!list.length) {
    return {
      hasRuns: false,
      plan: '',
      standingText: 'No run yet.',
      standingTone: '',
      activeCount: 0,
      totalRuns: 0,
      latestLineAt: null,
      events: new Map(),
      openedCount: 0,
      combined: { all: null, noLoud: null, noCal: null },
      planted: { rows: [], heldTruth: null, total: null, expectedHeld: null },
      noGrowth: { rows: [], falseGrow95: null, total: null },
      echo: {
        eventName: '',
        tMs: null,
        evStat: null,
        pVal: null,
        r95: null,
        gMin: null,
        noiseStretches: null,
        noiseBelow05: null,
        wave: [],
        noise: [],
        perEvent: [],
      },
      runRows: [],
      revision: 'empty',
    };
  }

  const runRows = list.map((r) => {
    const st = standing(r, nowSec);
    const localLines = [r.last, r.state, r.ticks.at(-1)].filter(Boolean);
    const acceptRate = readNum(localLines, 'accept_rate');
    const ratePerMin = readNum(localLines, 'rate_per_min');
    return {
      run: r.run,
      plan: r.plan,
      part: r.last?.part || '',
      standingText: st,
      done: r.last?.done ?? 0,
      of: r.last?.of ?? 0,
      acceptRate: isNum(acceptRate) ? acceptRate : null,
      ratePerMin: isNum(ratePerMin) ? ratePerMin : null,
      lastT: r.last?.t ?? null,
      note: r.last?.note || r.state?.note || '',
      raw: r,
    };
  });

  const activeRun = runRows.find((r) => r.standingText === 'RUNNING · UNFINISHED');
  const silentRun = runRows.find((r) => r.standingText === 'NO SIGNAL FOR 10 MINUTES');
  const primary = activeRun || silentRun || runRows[0];
  const standingTone = primary.standingText === 'RUNNING · UNFINISHED'
    ? 'is-live'
    : (primary.standingText === 'NO SIGNAL FOR 10 MINUTES' || primary.standingText === 'RUN FAILED' || primary.standingText === 'RUN STOPPED')
      ? 'is-warn'
      : '';

  // Collect candidate lines from newest to oldest across the runs of the plan shown above (checking last, state, and newest ticks).
  const allLines = [];
  // Numbers made under another plan are never mixed in. Their runs stay in the list of runs, with their own plan.
  for (const r of list) {
    if (r.plan !== primary.plan) continue;
    const seen = new Set();
    const pushLine = (ln) => {
      if (!ln || seen.has(ln.n)) return;
      seen.add(ln.n);
      allLines.push(ln);
    };
    pushLine(r.last);
    pushLine(r.state);
    for (let i = r.ticks.length - 1; i >= 0; i -= 1) pushLine(r.ticks[i]);
  }
  allLines.sort((a, b) => (b.t - a.t) || (b.n - a.n));

  // Merge per-event rows across all state lines (newest line wins for each merger idx).
  const events = new Map();
  const ensureEv = (idx) => {
    let rec = events.get(idx);
    if (!rec) {
      rec = { idx, before: null, after: null, pred: null, gLo: null, gMid: null, gHi: null, r95: null, pVal: null, gMin: null };
      events.set(idx, rec);
    }
    return rec;
  };
  for (const ln of allLines) {
    if (Array.isArray(ln.series?.ev_area)) {
      for (const row4 of ln.series.ev_area) {
        if (row4.length >= 4) {
          const idx = Math.round(row4[0]);
          if (MERGER_BY_IDX.has(idx)) {
            const rec = ensureEv(idx);
            if (rec.before === null) {
              rec.before = row4[1];
              rec.after = row4[2];
              rec.pred = row4[3];
            }
          }
        }
      }
    }
    if (Array.isArray(ln.series?.ev_g)) {
      for (const row4 of ln.series.ev_g) {
        if (row4.length >= 4) {
          const idx = Math.round(row4[0]);
          if (MERGER_BY_IDX.has(idx)) {
            const rec = ensureEv(idx);
            if (rec.gMid === null) {
              rec.gLo = row4[1];
              rec.gMid = row4[2];
              rec.gHi = row4[3];
            }
          }
        }
      }
    }
    if (Array.isArray(ln.series?.ev_echo)) {
      for (const row4 of ln.series.ev_echo) {
        if (row4.length >= 4) {
          const idx = Math.round(row4[0]);
          if (MERGER_BY_IDX.has(idx)) {
            const rec = ensureEv(idx);
            if (rec.r95 === null) {
              rec.r95 = row4[1];
              rec.pVal = row4[2];
              rec.gMin = row4[3];
            }
          }
        }
      }
    }
  }

  let openedCount = 0;
  for (const rec of events.values()) {
    if (rec.before !== null || rec.gMid !== null) openedCount += 1;
  }

  const readTriple = (loK, midK, hiK) => {
    const lo = readNum(allLines, loK);
    const mid = readNum(allLines, midK);
    const hi = readNum(allLines, hiK);
    return isNum(lo) && isNum(mid) && isNum(hi) ? [lo, mid, hi] : null;
  };
  const combined = {
    all: readTriple('g_all_lo', 'g_all', 'g_all_hi'),
    noLoud: readTriple('g_no_loud_lo', 'g_no_loud', 'g_no_loud_hi'),
    noCal: readTriple('g_no_cal_lo', 'g_no_cal', 'g_no_cal_hi'),
  };

  const plantedRows = readSeries(allLines, 'planted').filter((r) => r.length >= 4);
  const plantedTotal = readNum(allLines, 'planted');
  const heldTruth = readNum(allLines, 'held_truth');
  const expectedHeldRaw = readNum(allLines, 'expected_held');
  const expectedHeld = isNum(expectedHeldRaw)
    ? expectedHeldRaw
    : (isNum(plantedTotal) ? Math.round(0.9 * plantedTotal) : null);

  const noGrowthRows = readSeries(allLines, 'no_growth').filter((r) => r.length >= 4);
  const noGrowthTotal = readNum(allLines, 'no_growth_done');
  const falseGrow95 = readNum(allLines, 'false_grow_95');

  const echoEventRaw = readNum(allLines, 'echo_event');
  const echoT = readNum(allLines, 'echo_t_ms');
  const echoStat = readNum(allLines, 'echo_ev_stat');
  const echoP = readNum(allLines, 'echo_p');
  const echoR95 = readNum(allLines, 'echo_r95');
  const echoGMin = readNum(allLines, 'echo_g_min');
  const noiseStretches = readNum(allLines, 'noise_stretches');
  const noiseBelow05 = readNum(allLines, 'noise_below_05');
  const echoWave = readSeries(allLines, 'echo_wave').filter((r) => r.length >= 2);
  const echoNoise = readSeries(allLines, 'echo_noise').filter((r) => r.length >= 2);
  const perEventEcho = [...events.values()]
    .filter((rec) => rec.r95 !== null)
    .sort((a, b) => a.idx - b.idx);

  const activeCount = runRows.filter((r) => r.standingText === 'RUNNING · UNFINISHED').length;
  const revision = runRows
    .map((r) => `${r.run}:${r.plan}:${r.raw.last?.n ?? 0}:${r.raw.state?.n ?? 0}:${r.raw.end?.n ?? 0}:${r.standingText}`)
    .join('|');

  return {
    hasRuns: true,
    plan: primary.plan,
    standingText: primary.standingText,
    standingTone,
    activeCount,
    totalRuns: runRows.length,
    latestLineAt: list[0]?.last?.t ?? null,
    events,
    openedCount,
    combined,
    planted: {
      rows: plantedRows,
      heldTruth: isNum(heldTruth) ? heldTruth : null,
      total: isNum(plantedTotal) ? plantedTotal : null,
      expectedHeld,
    },
    noGrowth: {
      rows: noGrowthRows,
      falseGrow95: isNum(falseGrow95) ? falseGrow95 : null,
      total: isNum(noGrowthTotal) ? noGrowthTotal : null,
    },
    echo: {
      eventName: typeof echoEventRaw === 'string' ? echoEventRaw : '',
      tMs: isNum(echoT) ? echoT : null,
      evStat: isNum(echoStat) ? echoStat : null,
      pVal: isNum(echoP) ? echoP : null,
      r95: isNum(echoR95) ? echoR95 : null,
      gMin: isNum(echoGMin) ? echoGMin : null,
      noiseStretches: isNum(noiseStretches) ? noiseStretches : null,
      noiseBelow05: isNum(noiseBelow05) ? noiseBelow05 : null,
      wave: echoWave,
      noise: echoNoise,
      perEvent: perEventEcho,
    },
    runRows,
    revision,
  };
}

function drawAreaMiniSvg(node, rec) {
  const W = 280;
  const H = 32;
  set(node, { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
  const maxVal = Math.max(1, rec.before || 0, rec.after || 0, rec.pred || 0) * 1.12;
  const x = (v) => 2 + (Math.max(0, v) / maxVal) * (W - 6);
  const parts = [
    svg('line', { class: 'rg-svg-axis', x1: 2, x2: W - 4, y1: 29, y2: 29 }),
  ];
  if (isNum(rec.before)) {
    parts.push(svg('rect', { class: 'rg-bar-before', x: 2, y: 4, width: Math.max(2, x(rec.before) - 2).toFixed(1), height: 9 }));
  }
  if (isNum(rec.after)) {
    parts.push(svg('rect', { class: 'rg-bar-after', x: 2, y: 16, width: Math.max(2, x(rec.after) - 2).toFixed(1), height: 10 }));
  }
  if (isNum(rec.pred)) {
    const px = x(rec.pred).toFixed(1);
    parts.push(svg('line', { class: 'rg-svg-guide', x1: px, x2: px, y1: 1, y2: 29 }));
  }
  node.replaceChildren(...parts);
}

function drawGRangeSvg(node, lo, mid, hi, W = 240, H = 32) {
  set(node, { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMinYMid meet' });
  const minDomain = Math.min(-0.5, isNum(lo) ? lo - 0.15 : -0.5);
  const maxDomain = Math.max(1.6, isNum(hi) ? hi + 0.15 : 1.6);
  const span = Math.max(0.5, maxDomain - minDomain);
  const padL = 6;
  const padR = 8;
  const x = (v) => padL + ((v - minDomain) / span) * (W - padL - padR);
  const cy = 11;
  const x0 = x(0);
  const x1 = x(1);
  const clampX = (v) => Math.max(padL + 4, Math.min(W - padR - 4, v));
  const parts = [
    svg('line', { class: 'rg-svg-axis', x1: padL, x2: W - padR, y1: cy, y2: cy }),
    svg('line', { class: 'rg-svg-zero', x1: x0.toFixed(1), x2: x0.toFixed(1), y1: 2, y2: 19 }),
    svg('line', { class: 'rg-svg-guide', x1: x1.toFixed(1), x2: x1.toFixed(1), y1: 2, y2: 19 }),
    svg('text', { class: 'rg-svg-lbl', x: clampX(x0).toFixed(1), y: H - 1, 'text-anchor': 'middle' }, '0'),
  ];
  if (Math.abs(x1 - x0) >= 14) {
    parts.push(svg('text', { class: 'rg-svg-amber', x: clampX(x1).toFixed(1), y: H - 1, 'text-anchor': 'middle' }, '1'));
  }
  if (isNum(lo) && isNum(mid) && isNum(hi)) {
    const segCls = mid < 0 ? 'rg-seg-miss' : 'rg-seg-hold';
    const dotCls = mid < 0 ? 'rg-dot-miss' : 'rg-dot-hold';
    parts.push(
      svg('line', { class: segCls, x1: x(lo).toFixed(1), x2: x(hi).toFixed(1), y1: cy, y2: cy }),
      svg('circle', { class: dotCls, cx: x(mid).toFixed(1), cy, r: 3.4 }),
    );
  }
  node.replaceChildren(...parts);
}

function drawPlantedSvg(node, rows) {
  const W = node.clientWidth || 540;
  const H = node.clientHeight || 240;
  set(node, { viewBox: `0 0 ${W} ${H}` });
  const padL = 22;
  const padR = 16;
  const padT = 22;
  const padB = 28;
  const parts = [];

  if (!rows.length) {
    parts.push(
      svg('line', { class: 'rg-svg-axis', x1: padL, x2: W - padR, y1: H - padB, y2: H - padB }),
      svg('line', { class: 'rg-svg-guide', x1: (W / 2).toFixed(1), x2: (W / 2).toFixed(1), y1: padT, y2: H - padB }),
      svg('text', { class: 'rg-svg-lbl', x: (W / 2).toFixed(1), y: (H / 2).toFixed(1), 'text-anchor': 'middle' }, 'No run yet.'),
      svg('text', { class: 'rg-svg-amber', x: (W / 2).toFixed(1), y: (H - 8).toFixed(1), 'text-anchor': 'middle' }, 'truth (g - truth = 0)'),
    );
    node.replaceChildren(...parts);
    return;
  }

  let maxAbs = 0.8;
  for (const [truth, lo, , hi] of rows) {
    maxAbs = Math.max(maxAbs, Math.abs(lo - truth), Math.abs(hi - truth));
  }
  const lim = Math.min(4.0, Math.ceil(maxAbs * 10) / 10 + 0.1);
  const x = (v) => padL + ((v + lim) / (2 * lim)) * (W - padL - padR);
  const stepY = (H - padT - padB) / Math.max(1, rows.length);

  parts.push(
    svg('text', { class: 'rg-svg-cyan', x: padL, y: 14 }, 'cyan: holds truth'),
    svg('text', { class: 'rg-svg-amber', x: W - padR, y: 14, 'text-anchor': 'end' }, 'amber: misses truth'),
    svg('line', { class: 'rg-svg-axis', x1: padL, x2: W - padR, y1: H - padB, y2: H - padB }),
    svg('line', { class: 'rg-svg-guide', x1: x(0).toFixed(1), x2: x(0).toFixed(1), y1: padT, y2: H - padB }),
  );
  for (const tick of [-lim, 0, lim]) {
    const tx = x(tick).toFixed(1);
    const lbl = tick === 0 ? 'truth (0)' : fmtSigned(tick, 1);
    const anchor = tick === -lim ? 'start' : tick === lim ? 'end' : 'middle';
    parts.push(svg('text', { class: tick === 0 ? 'rg-svg-amber' : 'rg-svg-lbl', x: tx, y: H - 8, 'text-anchor': anchor }, lbl));
  }

  rows.forEach(([truth, lo, mid, hi], i) => {
    const y = padT + (i + 0.5) * stepY;
    const holds = lo <= truth && truth <= hi;
    const xLo = Math.max(padL, Math.min(W - padR, x(lo - truth)));
    const xHi = Math.max(padL, Math.min(W - padR, x(hi - truth)));
    const xMid = Math.max(padL, Math.min(W - padR, x(mid - truth)));
    parts.push(
      svg('line', { class: holds ? 'rg-seg-hold' : 'rg-seg-miss', x1: xLo.toFixed(1), x2: xHi.toFixed(1), y1: y.toFixed(1), y2: y.toFixed(1) }),
      svg('circle', { class: holds ? 'rg-dot-hold' : 'rg-dot-miss', cx: xMid.toFixed(1), cy: y.toFixed(1), r: rows.length > 30 ? 2.1 : 2.8 }),
    );
  });
  node.replaceChildren(...parts);
}

function drawNoGrowthSvg(node, rows) {
  const W = node.clientWidth || 540;
  const H = node.clientHeight || 240;
  set(node, { viewBox: `0 0 ${W} ${H}` });
  const padL = 22;
  const padR = 16;
  const padT = 22;
  const padB = 28;
  const parts = [];

  if (!rows.length) {
    parts.push(
      svg('line', { class: 'rg-svg-axis', x1: padL, x2: W - padR, y1: H - padB, y2: H - padB }),
      svg('line', { class: 'rg-svg-zero', x1: (W / 2).toFixed(1), x2: (W / 2).toFixed(1), y1: padT, y2: H - padB }),
      svg('text', { class: 'rg-svg-lbl', x: (W / 2).toFixed(1), y: (H / 2).toFixed(1), 'text-anchor': 'middle' }, 'No run yet.'),
      svg('text', { class: 'rg-svg-lbl', x: (W / 2).toFixed(1), y: (H - 8).toFixed(1), 'text-anchor': 'middle' }, 'g = 0 (no growth)'),
    );
    node.replaceChildren(...parts);
    return;
  }

  let loBound = -0.8;
  let hiBound = 1.1;
  for (const [, lo, , hi] of rows) {
    loBound = Math.min(loBound, lo - 0.1);
    hiBound = Math.max(hiBound, hi + 0.1);
  }
  const span = Math.max(0.5, hiBound - loBound);
  const x = (v) => padL + ((v - loBound) / span) * (W - padL - padR);
  const stepY = (H - padT - padB) / Math.max(1, rows.length);

  parts.push(
    svg('text', { class: 'rg-svg-cyan', x: padL, y: 14 }, 'cyan: holds g = 0'),
    svg('text', { class: 'rg-svg-amber', x: W - padR, y: 14, 'text-anchor': 'end' }, 'amber: above 0'),
    svg('line', { class: 'rg-svg-axis', x1: padL, x2: W - padR, y1: H - padB, y2: H - padB }),
    svg('line', { class: 'rg-svg-zero', x1: x(0).toFixed(1), x2: x(0).toFixed(1), y1: padT, y2: H - padB }),
    svg('text', { class: 'rg-svg-lbl', x: padL, y: H - 8, 'text-anchor': 'start' }, fmtSigned(loBound, 1)),
    svg('text', { class: 'rg-svg-hi', x: x(0).toFixed(1), y: H - 8, 'text-anchor': 'middle' }, 'g = 0'),
    svg('text', { class: 'rg-svg-lbl', x: W - padR, y: H - 8, 'text-anchor': 'end' }, fmtSigned(hiBound, 1)),
  );

  rows.forEach(([, lo, mid, hi], i) => {
    const y = padT + (i + 0.5) * stepY;
    const falseGrow = lo > 0;
    const xLo = Math.max(padL, Math.min(W - padR, x(lo)));
    const xHi = Math.max(padL, Math.min(W - padR, x(hi)));
    const xMid = Math.max(padL, Math.min(W - padR, x(mid)));
    parts.push(
      svg('line', { class: falseGrow ? 'rg-seg-miss' : 'rg-seg-hold', x1: xLo.toFixed(1), x2: xHi.toFixed(1), y1: y.toFixed(1), y2: y.toFixed(1) }),
      svg('circle', { class: falseGrow ? 'rg-dot-miss' : 'rg-dot-hold', cx: xMid.toFixed(1), cy: y.toFixed(1), r: rows.length > 30 ? 2.1 : 2.8 }),
    );
  });
  node.replaceChildren(...parts);
}

function drawEchoWaveSvg(node, echo) {
  const W = node.clientWidth || 540;
  const H = node.clientHeight || 210;
  set(node, { viewBox: `0 0 ${W} ${H}` });
  const padL = 32;
  const padR = 14;
  const padT = 22;
  const padB = 26;
  const parts = [];

  if (!echo.wave.length) {
    parts.push(
      svg('line', { class: 'rg-svg-axis', x1: padL, x2: W - padR, y1: ((padT + H - padB) / 2).toFixed(1), y2: ((padT + H - padB) / 2).toFixed(1) }),
      svg('text', { class: 'rg-svg-lbl', x: (W / 2).toFixed(1), y: (H / 2 - 4).toFixed(1), 'text-anchor': 'middle' }, 'No run yet.'),
      svg('text', { class: 'rg-svg-lbl', x: W - padR, y: H - 7, 'text-anchor': 'end' }, 'time after peak (ms)'),
    );
    node.replaceChildren(...parts);
    return;
  }

  let tMin = echo.wave[0][0];
  let tMax = echo.wave[0][0];
  let sMax = 1e-6;
  for (const [t, s] of echo.wave) {
    if (t < tMin) tMin = t;
    if (t > tMax) tMax = t;
    if (Math.abs(s) > sMax) sMax = Math.abs(s);
  }
  if (isNum(echo.tMs)) {
    tMin = Math.min(tMin, echo.tMs);
    tMax = Math.max(tMax, echo.tMs);
  }
  const tSpan = Math.max(1, tMax - tMin);
  const x = (t) => padL + ((t - tMin) / tSpan) * (W - padL - padR);
  const midY = (padT + H - padB) / 2;
  const ampH = (H - padT - padB) * 0.44;
  const y = (s) => midY - (s / (sMax * 1.12)) * ampH;

  const title = echo.eventName ? `After peak: ${echo.eventName}` : 'Signal after peak';
  parts.push(
    svg('text', { class: 'rg-svg-hi', x: padL, y: 14 }, title),
    svg('line', { class: 'rg-svg-zero', x1: padL, x2: W - padR, y1: midY.toFixed(1), y2: midY.toFixed(1) }),
    svg('line', { class: 'rg-svg-axis', x1: padL, x2: W - padR, y1: H - padB, y2: H - padB }),
    svg('polyline', { class: 'rg-wave', points: echo.wave.map(([t, s]) => `${x(t).toFixed(1)},${y(s).toFixed(1)}`).join(' ') }),
    svg('text', { class: 'rg-svg-lbl', x: padL, y: H - 7 }, `${tMin.toFixed(0)} ms`),
    svg('text', { class: 'rg-svg-lbl', x: W - padR, y: H - 7, 'text-anchor': 'end' }, `${tMax.toFixed(0)} ms`),
  );

  if (isNum(echo.tMs)) {
    const ex = x(echo.tMs);
    const flip = ex > (padL + W - padR) * 0.62;
    parts.push(
      svg('line', { class: 'rg-svg-guide', x1: ex.toFixed(1), x2: ex.toFixed(1), y1: padT, y2: H - padB }),
      svg('text', {
        class: 'rg-svg-amber',
        x: (ex + (flip ? -6 : 6)).toFixed(1),
        y: padT + 12,
        'text-anchor': flip ? 'end' : 'start',
      }, `1-bit echo (${echo.tMs.toFixed(1)} ms)`),
    );
  }
  node.replaceChildren(...parts);
}

function drawEchoNoiseSvg(node, echo) {
  const W = node.clientWidth || 540;
  const H = node.clientHeight || 210;
  set(node, { viewBox: `0 0 ${W} ${H}` });
  const padL = 32;
  const padR = 14;
  const padT = 22;
  const padB = 26;
  const parts = [];

  if (!echo.noise.length) {
    parts.push(
      svg('line', { class: 'rg-svg-axis', x1: padL, x2: W - padR, y1: H - padB, y2: H - padB }),
      svg('text', { class: 'rg-svg-lbl', x: (W / 2).toFixed(1), y: (H / 2 - 4).toFixed(1), 'text-anchor': 'middle' }, 'No run yet.'),
      svg('text', { class: 'rg-svg-lbl', x: W - padR, y: H - 7, 'text-anchor': 'end' }, 'pure-noise echo score'),
    );
    node.replaceChildren(...parts);
    return;
  }

  let xMin = echo.noise[0][0];
  let xMax = echo.noise[0][0];
  let yMax = 1;
  for (const [cx, cnt] of echo.noise) {
    if (cx < xMin) xMin = cx;
    if (cx > xMax) xMax = cx;
    if (cnt > yMax) yMax = cnt;
  }
  if (isNum(echo.evStat)) {
    xMin = Math.min(xMin, echo.evStat);
    xMax = Math.max(xMax, echo.evStat);
  }
  const padX = Math.max(0.1, (xMax - xMin) * 0.08);
  const loX = xMin - padX;
  const hiX = xMax + padX;
  const x = (v) => padL + ((v - loX) / Math.max(1e-6, hiX - loX)) * (W - padL - padR);
  const y = (v) => (H - padB) - (v / (yMax * 1.12)) * (H - padT - padB);
  const barW = Math.max(4, Math.min(26, ((W - padL - padR) / Math.max(4, echo.noise.length)) * 0.8));

  parts.push(
    svg('text', { class: 'rg-svg-hi', x: padL, y: 14 }, 'Pure-noise spread'),
    svg('line', { class: 'rg-svg-axis', x1: padL, x2: W - padR, y1: H - padB, y2: H - padB }),
  );
  for (const [cx, cnt] of echo.noise) {
    const bx = x(cx) - barW / 2;
    const by = y(cnt);
    const bh = Math.max(1, (H - padB) - by);
    parts.push(svg('rect', { class: 'rg-bar-noise', x: bx.toFixed(1), y: by.toFixed(1), width: barW.toFixed(1), height: bh.toFixed(1) }));
  }
  parts.push(
    svg('text', { class: 'rg-svg-lbl', x: padL, y: H - 7 }, xMin.toFixed(1)),
    svg('text', { class: 'rg-svg-lbl', x: W - padR, y: H - 7, 'text-anchor': 'end' }, xMax.toFixed(1)),
  );
  if (isNum(echo.evStat)) {
    const ex = x(echo.evStat);
    const flip = ex > (padL + W - padR) * 0.62;
    parts.push(
      svg('line', { class: 'rg-ev-line', x1: ex.toFixed(1), x2: ex.toFixed(1), y1: padT, y2: H - padB }),
      svg('text', {
        class: 'rg-svg-cyan',
        x: (ex + (flip ? -6 : 6)).toFixed(1),
        y: padT + 12,
        'text-anchor': flip ? 'end' : 'start',
      }, `merger (${echo.evStat.toFixed(2)})`),
    );
  }
  node.replaceChildren(...parts);
}

function drawProgressSvg(done, ofTotal, isWarn) {
  const frac = ofTotal > 0 ? Math.max(0, Math.min(1, done / ofTotal)) : 0;
  const bar = svg('svg', { class: 'rg-prog-svg', viewBox: '0 0 120 8', 'aria-hidden': 'true' });
  bar.append(
    svg('rect', { class: 'rg-prog-track', x: 0.5, y: 0.5, width: 119, height: 7 }),
    svg('rect', { class: `rg-prog-fill${isWarn ? ' is-warn' : ''}`, x: 1, y: 1, width: (frac * 118).toFixed(1), height: 6 }),
  );
  return bar;
}

export async function mountLabPanel(container, opts = {}) {
  kit.styles('lab_ring');
  const followWatch = opts.followWatch || defaultFollowWatch;
  const runs = opts.runs || createRuns();
  const clock = typeof opts.now === 'function' ? opts.now : () => Date.now() / 1000;
  const autoConnect = opts.autoConnect !== false;

  let filterMode = 'all';
  let linkStatus = autoConnect ? 'connecting' : 'manual';
  let stopWatch = null;
  let paused = false;
  let destroyed = false;
  let lastRenderKey = '';

  /* ---------------------------------------------------------------- Top Live-Integrity Banner (always visible) */
  const banner = el('section', 'pn lk-card rg-banner');
  banner.id = 'rg-banner';
  banner.setAttribute('aria-label', 'Live unfinished run notice and fixed pass marks');

  const bannerTop = el('div', 'rg-banner-top');
  const unfinishedBadge = tip(el('span', 'rg-unfinished', 'UNFINISHED'), ...RING_TIPS.bannerUnfinished);
  unfinishedBadge.id = 'rg-unfinished';
  unfinishedBadge.tabIndex = 0;

  const standingBadge = tip(el('span', 'rg-standing', 'No run yet.'), ...RING_TIPS.bannerStanding);
  standingBadge.id = 'rg-standing';
  standingBadge.tabIndex = 0;

  const planBadge = tip(el('span', 'rg-meta-pill', 'Plan commit: No run yet.'), ...RING_TIPS.bannerPlan);
  planBadge.id = 'rg-plan';
  planBadge.tabIndex = 0;

  const linkBadge = tip(el('span', 'rg-meta-pill', `Feed: ${linkStatus}`), ...RING_TIPS.bannerLink);
  linkBadge.id = 'rg-feed-link';
  linkBadge.tabIndex = 0;

  bannerTop.append(unfinishedBadge, standingBadge, planBadge, linkBadge);

  const integrityNote = el('p', 'rg-integrity', INTEGRITY_SENTENCE);
  integrityNote.id = 'rg-integrity';

  const introNote = el(
    'p',
    'lk-note',
    'Did the horizons of 27 loud black hole mergers grow as general relativity predicts, and did any of them send an echo? Every number below is computed by an off-kernel program while the run is active; no Lean proof covers these numbers.',
  );

  const marksHead = el('div', 'rg-marks-head');
  marksHead.append(
    el('span', 'lk-label', 'FIXED PASS MARKS IN THE PLAN (NEVER JUDGED ON THIS LIVE PAGE)'),
    el('span', 'lk-note', 'R6 (area growth g) and E4 (strongest echo and smallest line width) have no pass mark.'),
  );
  const marksGrid = el('div', 'rg-marks');
  marksGrid.id = 'rg-marks';
  for (const m of PASS_MARKS) {
    const cell = tip(el('div', 'rg-mark'), ...RING_TIPS[m.tipKey]);
    cell.tabIndex = 0;
    cell.append(el('span', 'rg-mark-code', m.code), el('span', 'rg-mark-txt', m.text));
    marksGrid.append(cell);
  }
  banner.append(bannerTop, integrityNote, introNote, marksHead, marksGrid);

  /* ---------------------------------------------------------------- Panel 1: Did they grow? */
  const growCard = card('1 · Did they grow?');
  growCard.id = 'rg-panel-grow';
  const growHead = el('div', 'rg-head');
  const openedPill = el('span', 'rg-count-pill', 'Opened boxes: 0 of 27');
  openedPill.id = 'rg-opened-count';
  const filterChoice = choice('rg-filter', 'Filter merger boxes', [
    ['all', 'ALL 27', RING_TIPS.filterAll],
    ['open', 'OPENED ONLY', RING_TIPS.filterOpen],
    ['closed', 'CLOSED ONLY', RING_TIPS.filterClosed],
  ], (val) => {
    filterMode = String(val);
    render(clock(), true);
  });
  growHead.append(openedPill, filterChoice);

  const growFormula = el(
    'p',
    'rg-formula',
    'g = (area after - areas before) / (predicted area - areas before). g = 1 matches the prediction from before the peak; g = 0 means no growth; below 0 means the area shrank. Boxes open from quietest to loudest.',
  );

  const evList = el('div', 'rg-ev-list');
  evList.id = 'rg-ev-list';
  const evDom = MERGERS.map((m) => {
    const line = el('div', 'rg-ev-row');
    line.id = `rg-ev-${m.idx}`;
    line.dataset.idx = String(m.idx);
    line.dataset.state = 'closed';
    line.tabIndex = 0;

    const idCol = el('div', 'rg-ev-id');
    const topLine = el('div', 'rg-ev-top');
    topLine.append(
      el('span', 'rg-ev-num', `#${String(m.idx).padStart(2, '0')}`),
      el('span', 'rg-ev-name', m.name),
      el('span', 'rg-ev-snr', `SNR ${m.snr.toFixed(1)}`),
    );
    idCol.append(topLine);
    const flags = [];
    if (m.oneDetector) flags.push(['ONE DETECTOR', 'is-warn']);
    if (m.calNote) flags.push(['CALIBRATION NOTE', 'is-warn']);
    if (m.lookedAtBefore) flags.push(['LOOKED AT BEFORE', 'is-info']);
    if (flags.length) {
      const fRow = el('div', 'rg-ev-flags');
      for (const [label, cls] of flags) fRow.append(el('span', `rg-flag ${cls}`, label));
      idCol.append(fRow);
    }

    const midCol = el('div', 'rg-ev-area');
    const closedBox = el('div', 'rg-closed-box');
    closedBox.append(el('span', 'rg-closed-tag', 'CLOSED BOX'), el('span', 'rg-closed-turn', 'waiting for its turn'));
    const areaWrap = el('div', 'rg-ev-area');
    areaWrap.hidden = true;
    const areaSvg = svg('svg', { class: 'rg-mini-svg', role: 'img', 'aria-label': `${m.name} area before, after, and predicted` });
    const areaNums = el('span', 'rg-mini-nums', '');
    areaWrap.append(areaSvg, areaNums);
    midCol.append(closedBox, areaWrap);

    const gCol = el('div', 'rg-ev-g');
    const gClosed = el('span', 'rg-g-closed', 'closed');
    const gWrap = el('div', 'rg-ev-g');
    gWrap.hidden = true;
    const gSvg = svg('svg', { class: 'rg-mini-svg', role: 'img', 'aria-label': `${m.name} growth ratio g range` });
    const gNums = el('span', 'rg-g-val', '');
    gWrap.append(gSvg, gNums);
    gCol.append(gClosed, gWrap);

    line.append(idCol, midCol, gCol);
    tip(line, ...mergerTip(m, null));
    evList.append(line);
    return { merger: m, line, closedBox, areaWrap, areaSvg, areaNums, gClosed, gWrap, gSvg, gNums };
  });

  const combGrid = el('div', 'rg-comb-grid');
  combGrid.id = 'rg-combined';
  const makeCombCard = (id, label, tipKey) => {
    const box = tip(el('div', 'rg-comb-card'), ...RING_TIPS[tipKey]);
    box.tabIndex = 0;
    const val = el('span', 'rg-comb-v', 'No run yet.');
    val.id = id;
    const chart = svg('svg', { class: 'rg-comb-svg', role: 'img', 'aria-label': `${label} range` });
    box.append(el('span', 'rg-comb-k', label), val, chart);
    combGrid.append(box);
    return { val, chart };
  };
  const combAll = makeCombCard('rg-comb-all', 'ALL TOGETHER', 'combAll');
  const combNoLoud = makeCombCard('rg-comb-no-loud', 'WITHOUT THE LOUDEST (GW250114)', 'combNoLoud');
  const combNoCal = makeCombCard('rg-comb-no-cal', 'WITHOUT GW250207', 'combNoCal');
  const combNote = el('p', 'lk-note', 'Never read the combined growth alone: compare it beside the sums without GW250114 and without GW250207.');

  growCard.append(growHead, growFormula, evList, combGrid, combNote);

  /* ---------------------------------------------------------------- Panel 2: Would we notice a mistake? */
  const mistakeCard = card('2 · Would we notice a mistake?');
  mistakeCard.id = 'rg-panel-mistake';

  const plantedSub = el('div', 'rg-sub-card');
  const plantedCounter = el('p', 'rg-counter', 'No run yet.');
  plantedCounter.id = 'rg-planted-counter';
  const plantedSvg = tip(svg('svg', { id: 'rg-planted-svg', class: 'rg-chart', role: 'img', 'aria-label': 'Planted signals against truth line' }), ...RING_TIPS.plantedChart);
  plantedSub.append(el('h4', 'rg-sub-title', 'Planted signals with known growth (R2)'), plantedCounter, plantedSvg);

  const noGrowthSub = el('div', 'rg-sub-card');
  const noGrowthCounter = el('p', 'rg-counter', 'No run yet.');
  noGrowthCounter.id = 'rg-nogrowth-counter';
  const noGrowthSvg = tip(svg('svg', { id: 'rg-nogrowth-svg', class: 'rg-chart', role: 'img', 'aria-label': 'Planted signals without growth (g = 0)' }), ...RING_TIPS.noGrowthChart);
  noGrowthSub.append(el('h4', 'rg-sub-title', 'Planted signals without growth, g = 0 (R3)'), noGrowthCounter, noGrowthSvg);

  const r4Strip = tip(el('div', 'rg-r4-strip'), ...RING_TIPS.mistakesStrip);
  r4Strip.tabIndex = 0;
  r4Strip.append(
    el('strong', '', 'Four planted mistakes (R4):'),
    el('span', 'rg-r4-chip', 'cut moved by 5 ms'),
    el('span', 'rg-r4-chip', 'wrong detector sign'),
    el('span', 'rg-r4-chip', 'event left in noise'),
    el('span', 'rg-r4-chip', 'swapped detector delay'),
  );
  mistakeCard.append(kit.pair(plantedSub, noGrowthSub), r4Strip);

  /* ---------------------------------------------------------------- Panel 3: Listening for an echo. */
  const echoCard = card('3 · Listening for an echo.');
  echoCard.id = 'rg-panel-echo';

  const waveSub = el('div', 'rg-sub-card');
  const echoWaveSvg = tip(svg('svg', { id: 'rg-echo-wave-svg', class: 'rg-chart rg-chart-sm', role: 'img', 'aria-label': 'Post-peak signal with 1-bit echo arrival marker' }), ...RING_TIPS.echoWave);
  waveSub.append(el('h4', 'rg-sub-title', 'Signal after the peak'), echoWaveSvg);

  const noiseSub = el('div', 'rg-sub-card');
  const echoNoiseSvg = tip(svg('svg', { id: 'rg-echo-noise-svg', class: 'rg-chart rg-chart-sm', role: 'img', 'aria-label': 'Pure-noise spread with merger score line' }), ...RING_TIPS.echoNoise);
  noiseSub.append(el('h4', 'rg-sub-title', 'Pure-noise spread vs merger line'), echoNoiseSvg);

  const echoFacts = kit.facts('rg-echo', [
    ['delay', '1-BIT ECHO DELAY', RING_TIPS.echoDelay[1], RING_TIPS.echoDelay[2], RING_TIPS.echoDelay[3]],
    ['p', 'NOISE TAIL SHARE (p)', RING_TIPS.echoP[1], RING_TIPS.echoP[2], RING_TIPS.echoP[3]],
    ['r95', 'STRONGEST FITTING ECHO', RING_TIPS.echoR95[1], RING_TIPS.echoR95[2], RING_TIPS.echoR95[3]],
    ['gmin', 'SMALLEST LINE WIDTH', RING_TIPS.echoGMin[1], RING_TIPS.echoGMin[2], RING_TIPS.echoGMin[3]],
  ]);

  const echoTblWrap = el('div', 'rg-scroll');
  const echoTblEmpty = el('p', 'rg-empty', 'No run yet.');
  echoTblEmpty.id = 'rg-echo-empty';
  const echoTbl = el('table', 'rg-table');
  echoTbl.id = 'rg-echo-table';
  echoTbl.hidden = true;
  const eThead = el('thead');
  const eHrow = el('tr');
  for (const [label, cls = ''] of [['Merger'], ['Strongest echo (95%)', 'rg-num'], ['Noise tail p', 'rg-num'], ['Smallest line width', 'rg-num']]) {
    const th = el('th', cls, label);
    th.scope = 'col';
    eHrow.append(th);
  }
  eThead.append(eHrow);
  const echoTbody = el('tbody');
  echoTbl.append(eThead, echoTbody);
  echoTblWrap.append(echoTblEmpty, echoTbl);

  const echoNote = el(
    'p',
    'lk-note',
    'Tested for a 1-bit area step (4 ln 2 Planck areas) with the echo modeled as a weaker copy of the ringdown tones. A real echo might look different. Among 27 mergers, roughly one p below 0.05 is expected by chance alone.',
  );
  echoCard.append(kit.pair(waveSub, noiseSub), echoFacts.box, echoTblWrap, echoNote);

  /* ---------------------------------------------------------------- Panel 4: The machine right now. */
  const machineCard = card('4 · The machine right now.');
  machineCard.id = 'rg-panel-machine';
  const machineFacts = kit.facts('rg-machine', [
    ['standing', 'STANDING', RING_TIPS.machineStanding[1], RING_TIPS.machineStanding[2], RING_TIPS.machineStanding[3]],
    ['link', 'FEED LINK', RING_TIPS.machineLink[1], RING_TIPS.machineLink[2], RING_TIPS.machineLink[3]],
    ['runs', 'RUNS SEEN', RING_TIPS.machineRuns[1], RING_TIPS.machineRuns[2], RING_TIPS.machineRuns[3]],
    ['last', 'LAST LINE', RING_TIPS.machineLast[1], RING_TIPS.machineLast[2], RING_TIPS.machineLast[3]],
  ]);
  const runsListEl = el('div', 'rg-runs');
  runsListEl.id = 'rg-runs-list';
  machineCard.append(machineFacts.box, runsListEl);

  /* ---------------------------------------------------------------- Honest Scope & Credits */
  const scopeCard = kit.list('What these numbers do and do not mean', 'is-numerical', [
    'Every number on this page comes from an off-kernel computer run while the job is underway; no Lean proof covers these computations, and no pass mark is decided on this page.',
    'In many of the 27 mergers the signal after the peak is quiet and says little by itself; every merger that meets the fixed GWOSC rule still stays on the list so quiet ones are never dropped.',
    'GW150914 and GW250114 have been looked at by other teams and by us before, so their boxes are not truly closed. GW230814 was seen in one detector only. GW250207 has a Hanford calibration note and is also shown left out of the combined sum.',
    'Large detector teams have richer noise models and more people; the value of this work is an open check from public GWOSC strain data with mistake rates measured in public on planted signals.',
    'Data credit: public gravitational-wave strain and event lists from the Gravitational Wave Open Science Center (GWOSC), a service of the LIGO Scientific, Virgo, and KAGRA Collaborations.',
  ]);

  scopeCard.append(kit.sources([['KerrAreaSpinBridge', 'PhysProof.Foundations.Holography.KerrAreaSpinBridge', 'Lean file with the area of a spinning horizon, A = 8π (GM/c²)² (1 + √(1 − χ²)). For positive mass and spin between 0 and 1 the area shrinks with more spin and grows with more mass, and two time windows that don’t overlap share no sample. It covers none of the numbers on this page.', 'The formula for the surface of a spinning black hole that this page uses, with its basic properties checked by Lean.']], [], opts.onOpenSource));

  const root = el('div', 'lk-root rg-root');
  root.append(banner, growCard, mistakeCard, echoCard, machineCard, scopeCard);
  container.replaceChildren(root);

  /* ---------------------------------------------------------------- Render & Resize */
  let latestSummary = null;

  function redrawCharts() {
    if (!latestSummary) return;
    drawPlantedSvg(plantedSvg, latestSummary.planted.rows);
    drawNoGrowthSvg(noGrowthSvg, latestSummary.noGrowth.rows);
    drawEchoWaveSvg(echoWaveSvg, latestSummary.echo);
    drawEchoNoiseSvg(echoNoiseSvg, latestSummary.echo);
  }

  function render(nowSec = clock(), force = false) {
    if (destroyed) return;
    const summary = summarizeRingRuns(runs, nowSec);
    put(linkBadge, `Feed: ${linkStatus}`);
    put(machineFacts.values.link, linkStatus);
    const key = `${summary.revision}||${filterMode}`;
    if (!force && key === lastRenderKey) return; // a connection that comes and goes redraws no picture
    lastRenderKey = key;
    latestSummary = summary;

    filterChoice.show(filterMode);

    // Banner
    put(standingBadge, summary.standingText);
    standingBadge.className = `rg-standing ${summary.standingTone}`.trim();
    put(planBadge, summary.hasRuns ? `Plan commit: ${summary.plan}` : 'Plan commit: No run yet.');

    // Panel 1: 27 merger rows
    put(openedPill, `Opened boxes: ${summary.openedCount} of ${MERGERS.length}`);
    for (const item of evDom) {
      const rec = summary.events.get(item.merger.idx) || null;
      const isOpen = Boolean(rec && (rec.before !== null || rec.gMid !== null));
      item.line.dataset.state = isOpen ? 'open' : 'closed';
      item.line.classList.toggle('is-open', isOpen);
      item.line.hidden = (filterMode === 'open' && !isOpen) || (filterMode === 'closed' && isOpen);
      item.closedBox.hidden = isOpen;
      item.areaWrap.hidden = !isOpen;
      item.gClosed.hidden = isOpen;
      item.gWrap.hidden = !isOpen;
      tip(item.line, ...mergerTip(item.merger, isOpen ? rec : null));
      if (isOpen) {
        drawAreaMiniSvg(item.areaSvg, rec);
        put(item.areaNums, `before ${fmtNum(rec.before, 1)} · after ${fmtNum(rec.after, 1)} · pred ${fmtNum(rec.pred, 1)}`);
        drawGRangeSvg(item.gSvg, rec.gLo, rec.gMid, rec.gHi);
        put(item.gNums, `g = ${fmtSigned(rec.gMid, 2)} [${fmtSigned(rec.gLo, 2)}, ${fmtSigned(rec.gHi, 2)}]`);
      }
    }

    const renderComb = (slot, triple) => {
      if (triple) {
        put(slot.val, `g = ${fmtSigned(triple[1], 2)} [${fmtSigned(triple[0], 2)}, ${fmtSigned(triple[2], 2)}]`);
        drawGRangeSvg(slot.chart, triple[0], triple[1], triple[2], 220, 34);
      } else {
        put(slot.val, summary.hasRuns ? 'Waiting for boxes' : 'No run yet.');
        drawGRangeSvg(slot.chart, null, null, null, 220, 34);
      }
    };
    renderComb(combAll, summary.combined.all);
    renderComb(combNoLoud, summary.combined.noLoud);
    renderComb(combNoCal, summary.combined.noCal);

    // Panel 2: Planted signals & no-growth signals
    const p = summary.planted;
    if (p.total !== null && p.heldTruth !== null) {
      const expText = p.expectedHeld !== null ? String(Math.round(p.expectedHeld)) : '--';
      put(plantedCounter, `the range held the truth in ${p.heldTruth} of ${p.total}, expected about ${expText}`);
      plantedCounter.classList.add('is-live');
    } else if (p.rows.length) {
      const heldInRows = p.rows.filter(([truth, lo, , hi]) => lo <= truth && truth <= hi).length;
      put(plantedCounter, `the range held the truth in ${heldInRows} of ${p.rows.length}, expected about ${Math.round(0.9 * p.rows.length)}`);
      plantedCounter.classList.add('is-live');
    } else {
      put(plantedCounter, 'No run yet.');
      plantedCounter.classList.remove('is-live');
    }

    const ng = summary.noGrowth;
    if (ng.total !== null && ng.falseGrow95 !== null) {
      put(noGrowthCounter, `false growth at 95%: ${ng.falseGrow95} of ${ng.total} (plan R3: at most 26 of 300)`);
      noGrowthCounter.classList.add('is-live');
    } else if (ng.rows.length) {
      const above = ng.rows.filter(([, lo]) => lo > 0).length;
      put(noGrowthCounter, `false growth above 0 in shown rows: ${above} of ${ng.rows.length}`);
      noGrowthCounter.classList.add('is-live');
    } else {
      put(noGrowthCounter, 'No run yet.');
      noGrowthCounter.classList.remove('is-live');
    }

    // Panel 3: Echo facts & per-merger table
    const ec = summary.echo;
    put(echoFacts.values.delay, isNum(ec.tMs) ? `${ec.tMs.toFixed(1)} ms` : '--');
    put(echoFacts.values.p, isNum(ec.pVal) ? ec.pVal.toFixed(3) : '--');
    put(echoFacts.values.r95, fmtEchoR(ec.r95));
    put(echoFacts.values.gmin, isNum(ec.gMin) ? ec.gMin.toFixed(3) : '--');

    if (ec.perEvent.length) {
      echoTblEmpty.hidden = true;
      echoTbl.hidden = false;
      echoTbody.replaceChildren(...ec.perEvent.map((rec) => {
        const m = MERGER_BY_IDX.get(rec.idx);
        const tr = tip(
          el('tr'),
          `${m ? m.name : `Event ${rec.idx}`} echo summary`,
          'ECHO LIMIT · UNFINISHED',
          `Strongest 95% echo r95=${fmtEchoR(rec.r95)}, noise tail p=${fmtNum(rec.pVal, 3)}, smallest line width=${fmtNum(rec.gMin, 3)}. Unfinished off-kernel run.`,
          `Echo summary for ${m ? m.name : `merger ${rec.idx}`}: how strong an echo could still fit and how often pure noise scores as high.`,
        );
        tr.tabIndex = 0;
        const th = el('th', '', `#${String(rec.idx).padStart(2, '0')} ${m ? m.name : `Event ${rec.idx}`}`);
        th.scope = 'row';
        tr.append(
          th,
          el('td', 'rg-num', fmtEchoR(rec.r95)),
          el('td', 'rg-num', fmtNum(rec.pVal, 3)),
          el('td', 'rg-num', fmtNum(rec.gMin, 3)),
        );
        return tr;
      }));
    } else {
      echoTblEmpty.hidden = false;
      echoTbl.hidden = true;
      put(echoTblEmpty, summary.hasRuns ? 'Waiting for per-merger echo rows.' : 'No run yet.');
    }

    // Panel 4: Machine right now
    put(machineFacts.values.standing, summary.standingText);
    put(machineFacts.values.runs, summary.hasRuns ? `${summary.activeCount} active / ${summary.totalRuns} seen` : '0');
    put(
      machineFacts.values.last,
      summary.latestLineAt !== null
        ? `${formatUtcTime(summary.latestLineAt)} (${formatRelativeAge(summary.latestLineAt, nowSec)})`
        : 'No run yet.',
    );

    if (!summary.runRows.length) {
      runsListEl.replaceChildren(el('p', 'rg-empty', 'No run yet. Waiting for watch:ring lines on the live feed.'));
    } else {
      runsListEl.replaceChildren(...summary.runRows.map((rr) => {
        const box = tip(el('div', 'rg-run-row'), ...runTip(rr.raw, rr.standingText));
        box.tabIndex = 0;
        const head = el('div', 'rg-run-head');
        const isWarn = rr.standingText !== 'RUNNING · UNFINISHED' && rr.standingText !== 'RUN ENDED · NOT JUDGED HERE';
        const stCls = rr.standingText === 'RUNNING · UNFINISHED' ? 'is-live' : isWarn ? 'is-warn' : '';
        head.append(
          el('span', 'rg-run-name', `${rr.run} · ${rr.part}`),
          el('span', `rg-standing ${stCls}`.trim(), rr.standingText),
        );
        const pct = rr.of > 0 ? ` (${((100 * rr.done) / rr.of).toFixed(0)}%)` : '';
        const meta = el('div', 'rg-run-meta');
        meta.append(
          el('span', '', `progress: ${rr.done} / ${rr.of}${pct}`),
          el('span', '', `accepted: ${fmtShare(rr.acceptRate)}`),
          el('span', '', `speed: ${rr.ratePerMin !== null ? `${rr.ratePerMin.toFixed(1)}/min` : '--'}`),
          el('span', '', `plan: ${rr.plan}`),
          el('span', '', `last line: ${formatUtcTime(rr.lastT)} (${formatRelativeAge(rr.lastT, nowSec)})`),
        );
        if (rr.note) meta.append(el('span', '', `note: ${rr.note}`));
        box.append(head, drawProgressSvg(rr.done, rr.of, isWarn), meta);
        return box;
      }));
    }

    redrawCharts();
  }

  let observer = null;
  if (typeof ResizeObserver === 'function') {
    observer = kit.sized([plantedSvg, noGrowthSvg, echoWaveSvg, echoNoiseSvg], () => redrawCharts());
  }

  function startFeed() {
    if (destroyed || stopWatch || !autoConnect) return;
    linkStatus = 'connecting';
    render(clock());
    stopWatch = followWatch(
      'ring',
      () => render(clock()),
      {
        runs,
        onLink: (msg) => {
          linkStatus = msg;
          render(clock());
        },
      },
    );
  }

  function stopFeed() {
    if (!stopWatch) return;
    const fn = stopWatch;
    stopWatch = null;
    fn();
  }

  // A run that falls silent sends nothing that would redraw the page, so a clock looks every half minute.
  const silenceTimer = setInterval(() => {
    if (paused || !latestSummary?.hasRuns) return;
    render(clock());
    const at = latestSummary.latestLineAt;
    if (at !== null) put(machineFacts.values.last, `${formatUtcTime(at)} (${formatRelativeAge(at, clock())})`);
  }, opts.clockEveryMs || 30_000);

  render(clock(), true);
  if (autoConnect) startFeed();

  return {
    setPaused(nextPaused) {
      const want = Boolean(nextPaused);
      if (want === paused) return;
      paused = want;
      if (paused) {
        stopFeed();
        if (autoConnect) {
          linkStatus = 'paused';
          render(clock());
        }
      } else {
        if (autoConnect) startFeed();
        else render(clock(), true);
      }
    },
    render(nowSec = clock()) {
      render(nowSec, true);
    },
    getRuns() {
      return runs;
    },
    setLinkStatus(text) {
      linkStatus = String(text || '');
      render(clock(), true);
    },
    destroy() {
      destroyed = true;
      clearInterval(silenceTimer);
      stopFeed();
      observer?.disconnect?.();
      observer = null;
    },
  };
}
