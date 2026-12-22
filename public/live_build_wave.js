// PhysProof Live — one card per Lean build (+0 B cold boot)
// Every line a build prints is collected into a single card, from "build started" to its result, however many other
// events land in between. There is deliberately no percentage: Lake keeps discovering jobs while it works, so
// done/total sits near 99% from the first line and can fall as the build advances. The card shows what is known
// instead: modules finished, time elapsed, one mark per finished step, and how the build ended.

const SUB_STATUS = 0;
const SUB_THINK = 1;
const SUB_TOOL = 2;
const SUB_LEAN = 3;
const SUB_BUILT = 4;
const SUB_ERROR = 5;
const SUB_AXIOM = 7;
const SUB_STEP = 11;

/** A running build that has sent nothing for this long is shown as "no signal". The longest routine gap is ~100 s. */
export const BUILD_SILENT_MS = 5 * 60 * 1000;
/** Lines without a build id only join an untagged build that was heard from this recently. */
const UNTAGGED_GAP_MS = 30 * 60 * 1000;
/** Untagged only: silence after which a newer build may take over a counter. Routine gaps stay under a minute. */
const HANDOVER_MS = 2 * 60 * 1000;
/** Lines shipped in one batch are stamped within this window. */
const SAME_BATCH_MS = 2000;
const MAX_MARKS = 400;

const MARK_CLEAN = 1;
const MARK_WARN = 2;
const MARK_STEP = 3;

const START_RE = /^Colab build started:\s*(.+?)(?:\s+@\s+[0-9a-f]{7,40})?$/i;
const END_RE = /^Colab build (completed|failed)(?:\s+\((.*)\))?\s+in\s+([\d.]+)s(?:\s*·\s*([\d.]+)\s*CU)?(?:.*?exit=(-?\d+))?/i;
const SETUP_RE = /^(?:\$\s|===\s*Colab lake|Colab Rig\b)/i;
const LAKE_FAILED_RE = /^error: build failed/i;
const FAILED_MODULE_RE = /^✖\s*\[(\d+)\/(\d+)\]\s*\w+\s+([A-Za-z0-9_.]+)/;
const JOB_VERB_RE = /^(?:Fetched|Fetching|Building|Ran|Replayed|Unpacked|Extracted|Compiled|Checked|Checking)$/i;

export function parseCompileDurMs(rawDur) {
  const s = String(rawDur || '').trim().toLowerCase();
  if (!s) return 0;
  let total = 0;
  const mMin = /(\d+(?:\.\d+)?)\s*m(?![a-z])/.exec(s);
  if (mMin) total += Number(mMin[1]) * 60_000;
  const mSec = /(\d+(?:\.\d+)?)\s*s(?![a-z])/.exec(s);
  if (mSec) total += Number(mSec[1]) * 1000;
  const mMs = /(\d+(?:\.\d+)?)\s*ms(?![a-z])/.exec(s);
  if (mMs) total += Number(mMs[1]);
  return Number.isFinite(total) ? Math.round(total) : 0;
}

export function fmtBuildWaveDur(ms) {
  const v = Math.max(0, Math.round(Number(ms) || 0));
  if (v < 1000) return v > 0 ? `${v}ms` : '';
  const totalS = v / 1000;
  if (totalS < 60) return `${totalS >= 10 ? totalS.toFixed(0) : totalS.toFixed(1)}s`;
  const whole = Math.round(totalS);
  const mins = Math.floor(whole / 60);
  if (mins >= 60) return `${Math.floor(mins / 60)}h${String(mins % 60).padStart(2, '0')}m`;
  return `${mins}m${String(whole % 60).padStart(2, '0')}s`;
}

/** `PhysProof.A.B + PhysProof.C` -> `B +1` */
function shortTarget(target) {
  const all = String(target || '').split(' + ').map((t) => t.trim()).filter(Boolean);
  if (!all.length) return '';
  const leaf = /^[A-Za-z0-9_.]+$/.test(all[0]) ? all[0].split('.').pop() || all[0] : all[0];
  return all.length > 1 ? `${leaf} +${all.length - 1}` : leaf;
}

// The feed regroups on every update, so each line is only parsed once.
const readLines = new WeakMap();

/** Read one line as something a build would print. Returns null for lines that never belong to a card. */
function readLine(ev, sub, deps) {
  let line = readLines.get(ev);
  if (line === undefined) {
    line = parseLine(ev, sub, deps);
    readLines.set(ev, line);
  }
  return line;
}

function parseLine(ev, sub, deps) {
  if (sub === SUB_THINK || sub === SUB_TOOL) return null;
  const text = String(ev.text || '').trim();
  if (sub === SUB_STATUS) {
    const start = START_RE.exec(text);
    if (start) return { role: 'start', target: start[1].trim() };
    const end = END_RE.exec(text);
    if (end) {
      return {
        role: 'end',
        ok: end[1].toLowerCase() === 'completed',
        target: (end[2] || '').trim(),
        durMs: Math.round(Number(end[3]) * 1000) || 0,
        cu: Number(end[4]) || 0,
        exit: end[5] === undefined ? null : Number(end[5]),
      };
    }
    return SETUP_RE.test(text) ? { role: 'setup' } : null;
  }
  if (sub === SUB_BUILT) {
    const r = deps.parseProofReceipt?.(text, sub);
    if (r?.kind === 'built_mod') {
      return {
        role: 'mark',
        mark: r.isCleanProof ? MARK_CLEAN : MARK_WARN,
        mod: r.mod,
        leaf: r.leaf,
        dur: r.dur || '',
        done: r.done || 0,
        total: r.total || 0,
      };
    }
    return r?.kind === 'build_complete' ? { role: 'lake_ok', total: r.jobs || 0 } : null;
  }
  if (sub === SUB_LEAN || sub === SUB_STEP) {
    if (deps.parseProgressTick?.(text, sub)) return { role: 'other' };
    const job = deps.parseLeanJobLine?.(text);
    if (job && JOB_VERB_RE.test(job.verb)) {
      const frac = /^(\d+)\/(\d+)$/.exec(job.frac || '');
      return {
        role: 'mark',
        mark: MARK_STEP,
        mod: job.mod,
        leaf: job.mod.split('.').pop() || job.mod,
        dur: job.dur || '',
        done: frac ? Number(frac[1]) : 0,
        total: frac ? Number(frac[2]) : 0,
      };
    }
    return SETUP_RE.test(text) ? { role: 'setup' } : { role: 'text' };
  }
  if (sub >= SUB_ERROR && sub <= SUB_AXIOM) {
    const failed = FAILED_MODULE_RE.exec(text);
    if (failed) return { role: 'loud', failedMod: failed[3], done: Number(failed[1]), total: Number(failed[2]) };
    return { role: 'loud', lakeFailed: LAKE_FAILED_RE.test(text) };
  }
  return null;
}

/**
 * How a build stands right now. The build's own closing line wins, then the recorded run status, then silence.
 * `info` is the run record kept by the server (heartbeat every couple of seconds while a build runs).
 */
export function resolveBuildState(build, info = null, nowMs = Date.now()) {
  if (build.endState) return { state: build.endState, untilTs: build.endTs };
  const status = info?.status;
  if (status === 'completed' || status === 'failed') {
    return { state: status === 'completed' ? 'done' : 'failed', untilTs: Number(info.finished_at) || Number(info.updated_at) || build.lastTs };
  }
  if (build.lakeState && !build.startKnown) return { state: build.lakeState, untilTs: build.lastTs };
  const heard = Math.max(build.lastTs || 0, Number(info?.updated_at) || 0);
  return nowMs - heard < BUILD_SILENT_MS ? { state: 'active', untilTs: nowMs } : { state: 'lost', untilTs: heard };
}

function newBuild(run, ts) {
  return {
    run,
    target: '',
    startKnown: false,
    firstTs: ts,
    lastTs: ts,
    endState: '',
    endTs: 0,
    endDurMs: 0,
    cu: 0,
    lakeState: '',
    done: 0,
    total: 0,
    mods: new Set(),
    warnMods: new Set(),
    steps: 0,
    marks: [],
    markCount: 0,
    latest: null,
    failedMod: '',
    notices: { warn: 0, note: 0, hint: 0, step: 0 },
    ppTags: [],
    bridges: [],
    seen: new Set(),
    model: '',
    minSeq: Infinity,
    maxSeq: 0,
    newestUnit: -1,
    afterLoud: false,
  };
}

/** The best open build by `rank` (highest wins), among those heard from recently that `accept` allows. */
function pickOpen(open, ts, accept, rank = (b) => b.lastTs) {
  let best = null;
  for (const b of open) {
    if (ts - b.lastTs > UNTAGGED_GAP_MS || !accept(b)) continue;
    if (!best || rank(b) >= rank(best)) best = b;
  }
  return best;
}

/** Could this line be the next one from build `b`? Lake's total only grows and its position rarely steps back. */
function continues(b, line) {
  return b.total > 0 && line.total >= b.total * 0.98 && line.done >= b.done - 64;
}

/**
 * Lines stored before builds were tagged carry no id, so match them by Lake's own counter. Consecutive lines of one
 * build have nearly the same total and a slowly rising position, which separates builds running side by side.
 */
function matchByCounter(open, line, ts) {
  const gap = (b) => Math.abs(line.done - b.done);
  // A second of silence counts like four jobs of distance, so a build that went quiet does not claim a newer one's lines.
  const rank = (b) => -(gap(b) + (Math.max(0, ts - b.lastTs) / 1000) * 4);
  return pickOpen(open, ts, (b) => continues(b, line) && gap(b) <= Math.max(1500, b.total * 0.1), rank);
}

/** Owner of an untagged step line, from the strongest evidence to the weakest. Null means nothing plausible is open. */
function matchStep(open, line, ts, near) {
  if (!line.total) return near || pickOpen(open, ts, (b) => b.startKnown);
  const counted = matchByCounter(open, line, ts);
  const justStarted = pickOpen(open, ts, (b) => b.startKnown && !b.total, (b) => b.firstTs);
  // The counter match went quiet and another build has started since: the new one picked up where it left off.
  const handedOver = counted && justStarted && justStarted.firstTs > counted.lastTs && ts - counted.lastTs > HANDOVER_MS;
  if (counted && !handedOver) return counted;
  return justStarted
    || (near && !near.total ? near : null)
    // Cached modules are skipped silently, so the position can jump a long way between two lines.
    || pickOpen(open, ts, (b) => continues(b, line), (b) => b.done)
    // One build can run Lake several times (fetching the cache first, for example), which restarts the counter. A large
    // build that is still partway through has not restarted, so a small counter must belong to something else.
    || pickOpen(open, ts, (b) => b.startKnown && (b.total < 1000 || b.done >= b.total));
}

/**
 * Collect newest-first feed rows into one `build_wave` card per build.
 * Errors, sorries, axiom reports, breakthroughs, downloads, agent turns and lines from outside a build keep their own
 * rows. Running builds sit above the feed in start order; finished ones rest where they ended. Opening a card lists
 * every line it absorbed.
 */
export function groupBuildWaves(items, expandedSet, deps = {}) {
  if (!Array.isArray(items) || !items.length) return [];
  const nowMs = deps.nowMs || Date.now();

  const units = [];
  for (let i = 0; i < items.length; ) {
    const item = items[i++];
    let kids = null;
    while (i < items.length && items[i]?.inFold) (kids ||= []).push(items[i++]);
    units.push({ item, kids, build: null });
  }

  const builds = [];
  const byRun = new Map();
  let open = [];
  const openBuild = (run, ts) => {
    const b = newBuild(run, ts);
    builds.push(b);
    if (run) byRun.set(run, b);
    else open.push(b);
    return b;
  };

  let olderBuild = null;
  let olderTs = 0;
  for (let u = units.length - 1; u >= 0; u--) {
    const unit = units[u];
    const { item } = unit;
    const isFold = item?.type === 'fold';
    const ev = item?.type === 'ev' ? item.ev : null;
    const line = isFold ? { role: 'notices' } : ev ? readLine(ev, item.sub, deps) : null;
    if (!line) {
      olderBuild = null;
      continue;
    }
    const ts = Number(isFold ? item.latestTs : ev.ts) || 0;
    const run = String((isFold ? item.run : ev.run_id) || '');
    const near = olderBuild && Math.abs(ts - olderTs) <= SAME_BATCH_MS ? olderBuild : null;

    let b = null;
    if (run) {
      b = byRun.get(run) || null;
      if (!b) {
        // First tagged line of a build whose earlier lines were stored untagged: continue that card.
        if (line.role !== 'start') {
          const target = deps.getRunInfo?.(run)?.target;
          b = (line.total ? matchByCounter(open, line, ts) : null)
            || (target ? pickOpen(open, ts, (o) => o.startKnown && o.target === target) : null);
        }
        if (b) {
          b.run = run;
          byRun.set(run, b);
          open = open.filter((o) => o !== b);
        } else if (line.role !== 'other' && line.role !== 'loud') {
          b = openBuild(run, ts);
        }
      }
    } else if (line.role === 'start') {
      b = openBuild('', ts);
    } else if (line.role === 'end') {
      b = pickOpen(open, ts, (o) => o.startKnown && (!line.target || o.target === line.target), (o) => o.firstTs)
        || pickOpen(open, ts, (o) => !o.startKnown)
        || openBuild('', ts);
    } else if (line.role === 'mark') {
      b = matchStep(open, line, ts, near) || openBuild('', ts);
    } else if (line.role === 'lake_ok') {
      b = pickOpen(open, ts, (o) => Math.abs(o.total - line.total) <= 2) || near;
    } else if (line.role === 'setup') {
      b = near || pickOpen(open, ts, (o) => o.startKnown && !o.total, (o) => o.firstTs);
    } else {
      b = near;
    }
    if (!b) {
      olderBuild = null;
      continue;
    }

    if (ts > b.lastTs) b.lastTs = ts;
    if (ts && (!b.firstTs || ts < b.firstTs)) b.firstTs = ts;
    olderBuild = b;
    olderTs = ts;
    if (line.total && line.role !== 'lake_ok') {
      b.done = line.done;
      b.total = line.total;
    }

    let absorbed = true;
    switch (line.role) {
      case 'start':
        b.target = line.target;
        b.startKnown = true;
        b.firstTs = ts;
        break;
      case 'end':
        b.endState = line.ok ? 'done' : 'failed';
        b.endTs = ts;
        b.endDurMs = line.durMs;
        b.cu = line.cu;
        if (!b.target) b.target = line.target;
        open = open.filter((o) => o !== b);
        break;
      case 'mark': {
        b.marks.push(line.mark);
        if (b.marks.length > MAX_MARKS * 2) b.marks = b.marks.slice(-MAX_MARKS);
        b.markCount++;
        b.lakeState = '';
        if (line.mark === MARK_STEP) {
          b.steps++;
          break;
        }
        b.mods.add(line.mod);
        if (line.mark === MARK_WARN) b.warnMods.add(line.mod);
        b.latest = { mod: line.mod, leaf: line.leaf, dur: line.dur };
        const impact = deps.lookupModuleImpact?.(line.mod);
        for (const tag of impact?.ppTags || []) {
          if (!b.seen.has(tag)) {
            b.seen.add(tag);
            b.ppTags.push({ tag, mod: line.mod });
          }
        }
        if (impact?.bridge?.label && !b.seen.has(impact.bridge.label)) {
          b.seen.add(impact.bridge.label);
          b.bridges.push(impact.bridge);
        }
        // A breakthrough still counts towards the build but keeps its own celebratory row.
        absorbed = !deps.breakthroughs?.has(Number(ev.seq) || 0);
        break;
      }
      case 'lake_ok':
        b.lakeState = 'done';
        break;
      case 'loud':
        if (line.failedMod) b.failedMod = line.failedMod;
        if (line.lakeFailed) b.lakeState = 'failed';
        absorbed = false;
        break;
      case 'notices':
        for (const k of ['warn', 'note', 'hint', 'step']) b.notices[k] += item.counts?.[k] || 0;
        break;
      case 'text':
        // Plain text right after an error is that error's detail, so it stays in the feed beside it.
        absorbed = !b.afterLoud;
        break;
      case 'other':
        absorbed = false;
        break;
      default:
    }
    if (line.role !== 'text') b.afterLoud = line.role === 'loud';
    if (!absorbed) continue;

    unit.build = b;
    b.newestUnit = u;
    const seq = Number(isFold ? item.maxSeq : ev.seq) || 0;
    const lowSeq = Number(isFold ? item.key : ev.seq) || seq;
    if (seq > b.maxSeq) b.maxSeq = seq;
    if (lowSeq > 0 && lowSeq < b.minSeq) b.minSeq = lowSeq;
    if (!b.model && ev?.model) b.model = ev.model;
  }

  const cards = new Map();
  const running = [];
  for (const b of builds) {
    const worthCard = b.newestUnit >= 0 && (b.startKnown || b.endState || b.mods.size >= 2 || b.markCount >= 3);
    if (!worthCard) continue;
    const card = toCard(b, expandedSet, deps, nowMs);
    cards.set(b, card);
    if (card.state === 'active') running.push(b);
  }

  const out = [];
  const place = (b, positionTs) => {
    const card = cards.get(b);
    card.latestTs = positionTs || card.latestTs;
    out.push(card);
    if (!card.expanded) return;
    const own = units.filter((x) => x.build === b);
    for (let i = 0; i < own.length; i++) {
      const { item, kids } = own[i];
      const older = own[i + 1];
      const merges = item.type === 'fold' && older?.item.type === 'ev' && older.item.sub === SUB_BUILT;
      if (merges) {
        out.push({ ...older.item, inFold: true, inBuildWave: true, mergedFold: item });
        i++;
      } else {
        out.push({ ...item, inFold: true, inBuildWave: true });
      }
      for (const kid of kids || []) out.push({ ...kid, inFold: true, inBuildWave: true });
    }
  };

  const newest = units[0].item;
  const newestTs = Number(newest?.type === 'ev' ? newest.ev?.ts : newest?.latestTs) || 0;
  running.sort((a, b) => b.firstTs - a.firstTs);
  for (const b of running) place(b, newestTs);
  for (let u = 0; u < units.length; u++) {
    const { item, kids, build } = units[u];
    const card = build ? cards.get(build) : null;
    if (card) {
      if (card.state !== 'active' && build.newestUnit === u) place(build, 0);
      continue;
    }
    out.push(item);
    if (kids) for (const kid of kids) out.push(kid);
  }
  return out;
}

function toCard(b, expandedSet, deps, nowMs) {
  const minSeq = Number.isFinite(b.minSeq) ? b.minSeq : 0;
  const key = b.run ? `bw-${b.run}` : `bw-${minSeq}`;
  const { state } = resolveBuildState(b, deps.getRunInfo?.(b.run) || null, nowMs);
  return {
    type: 'build_wave',
    key,
    run: b.run,
    state,
    target: b.target,
    startKnown: b.startKnown,
    firstTs: b.firstTs,
    lastTs: b.lastTs,
    latestTs: b.endTs || b.lastTs,
    endState: b.endState,
    endTs: b.endTs,
    endDurMs: b.endDurMs,
    lakeState: b.lakeState,
    cu: b.cu,
    lakeDone: b.done,
    lakeTotal: b.total,
    builtCount: b.mods.size,
    warnBuiltCount: b.warnMods.size,
    provedCount: b.mods.size - b.warnMods.size,
    jobCount: b.steps,
    marks: b.marks.slice(-MAX_MARKS),
    markCount: b.markCount,
    latestBuilt: b.latest,
    failedMod: b.failedMod,
    notices: b.notices,
    ppTags: b.ppTags,
    bridges: b.bridges,
    mod: b.latest?.mod || '',
    model: b.model,
    minSeq,
    maxSeq: b.maxSeq,
    expanded: Boolean(expandedSet?.has(key)),
  };
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const MARK_PITCH = 4;
const MARK_CLASS = { [MARK_CLEAN]: 'is-clean', [MARK_WARN]: 'is-warn', [MARK_STEP]: 'is-step' };

/** One mark per finished step, oldest first. It only ever grows to the right, then scrolls. */
function createBuildTape(marks, freshCount) {
  const width = Math.max(MARK_PITCH, marks.length * MARK_PITCH);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'ev-bw-marks');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', '8');
  svg.setAttribute('viewBox', `0 0 ${width} 8`);
  svg.setAttribute('aria-hidden', 'true');
  const paths = new Map();
  const freshFrom = marks.length - freshCount;
  marks.forEach((mark, i) => {
    const cls = `${MARK_CLASS[mark]}${i >= freshFrom ? ' is-new' : ''}`;
    const x = i * MARK_PITCH;
    paths.set(cls, `${paths.get(cls) || ''}${mark === MARK_STEP ? `M${x} 3h3v5h-3z` : `M${x} 0h3v8h-3z`}`);
  });
  for (const [cls, d] of paths) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('class', cls);
    path.setAttribute('d', d);
    svg.appendChild(path);
  }
  const tape = document.createElement('span');
  tape.className = 'ev-bw-tape';
  tape.appendChild(svg);
  return tape;
}

/** Lake's position for a single job. A plain count, because the total is only what Lake has found so far. */
export function createLakeCount(done, total) {
  const el = document.createElement('span');
  el.className = 'ev-lean-frac';
  el.textContent = `${done.toLocaleString('en-US')}/${total.toLocaleString('en-US')}`;
  el.dataset.tipKey = 'live.dag_progress';
  el.dataset.tipLive = `Lake job ${done.toLocaleString('en-US')} · ${total.toLocaleString('en-US')} jobs found so far`;
  return el;
}

// Running cards refresh their own clock, so a slow module still shows the build is alive between lines.
const liveCards = new Set();
let liveTimer = 0;

function tickLiveCards() {
  const nowMs = Date.now();
  for (const card of liveCards) {
    if (!card.node.isConnected) liveCards.delete(card);
    else card.refresh(nowMs);
  }
  if (!liveCards.size) {
    clearInterval(liveTimer);
    liveTimer = 0;
  }
}

function keepLive(card) {
  liveCards.add(card);
  if (!liveTimer) liveTimer = setInterval(tickLiveCards, 1000);
}

const STATE_META = {
  active: { badge: 'BUILDING', icon: '' },
  done: { badge: 'COMPLETE', icon: 'check' },
  failed: { badge: 'FAILED', icon: 'fail' },
  lost: { badge: 'NO SIGNAL', icon: 'timeout' },
};

/** Everything a card says about its build: state, clock and totals. */
export function describeBuild(item, info, nowMs) {
  const { state, untilTs } = resolveBuildState(item, info, nowMs);
  const startKnown = item.startKnown || Number(info?.started_at) > 0;
  const startTs = Number(info?.started_at) || item.firstTs;
  // "+" marks a build whose first lines are not loaded, so it has been running for at least this long.
  let ms = item.endDurMs || Math.max(0, untilTs - startTs);
  if (state === 'active') ms = Math.floor(ms / 1000) * 1000;
  const clock = state === 'active' && ms < 60000 ? `${ms / 1000}s` : fmtBuildWaveDur(ms);
  const elapsed = ms >= 1000 ? `${clock}${startKnown || item.endDurMs ? '' : '+'}` : '';
  const recorded = Number(info?.module_count) || (Array.isArray(info?.modules) ? info.modules.length : 0);
  // The server counts every line of a build; the card itself only sees the lines loaded so far.
  const full = info?.tally || null;
  const most = (loaded, counted) => Math.max(loaded || 0, Number(counted) || 0);
  const modules = Math.max(most(item.builtCount, full?.built), recorded);
  const cached = most(item.jobCount, full?.cached);
  const more = (full ? full.partial : !item.startKnown) ? '+' : '';
  const tally = modules > 0
    ? `${modules.toLocaleString('en-US')}${more} ${modules === 1 && !more ? 'module' : 'modules'}`
    : cached > 0
      ? `${cached.toLocaleString('en-US')}${more} cached`
      : '';
  const nc = item.notices || {};
  const notices = { warn: most(nc.warn, full?.warn), note: most(nc.note, full?.note), hint: most(nc.hint, full?.hint) };
  const result = state === 'done'
    ? `completed${elapsed ? ` in ${elapsed}` : ''}`
    : state === 'failed'
      ? `failed${elapsed ? ` after ${elapsed}` : ''}`
      : state === 'lost'
        ? `stopped reporting${elapsed ? ` after ${elapsed}` : ''}`
        : '';
  return { state, elapsed, tally, result, modules, cached, notices, warnBuilt: most(item.warnBuiltCount, full?.built_warn), more };
}

/** `2,874 warnings, 1,928 notes, 7,006 hints` */
function noticeText({ notices, more }) {
  return [['warn', 'warning'], ['note', 'note'], ['hint', 'hint']]
    .filter(([k]) => notices[k] > 0)
    .map(([k, word]) => `${notices[k].toLocaleString('en-US')}${more} ${word}${notices[k] === 1 && !more ? '' : 's'}`)
    .join(', ');
}

function span(cls, text = '') {
  const el = document.createElement('span');
  el.className = cls;
  if (text) el.textContent = text;
  return el;
}

export function renderBuildWaveRow(item, room, onToggle, deps) {
  const {
    prevPctMap: prevMarks = null,
    nowMs = Date.now(),
    getRunInfo,
    createToolGlyphSvg,
    openSourceLocation,
    openBridgeTarget,
    makeActorModelNode,
    makeEventTimestampNode,
  } = deps;
  const info = getRunInfo?.(item.run) || null;
  const now = describeBuild(item, info, nowMs);
  const isActive = now.state === 'active';
  const target = item.target || String(info?.target || '');

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ev-build-wave is-${now.state}${item.expanded ? ' is-open' : ''}`;
  btn.setAttribute('aria-expanded', item.expanded ? 'true' : 'false');
  btn.dataset.tipKey = 'live.build_wave';

  const describe = (d) => {
    btn.dataset.tipLive = [
      target,
      d.result || (d.elapsed ? `running ${d.elapsed}` : 'running'),
      d.tally,
      d.warnBuilt > 0 ? `${d.warnBuilt.toLocaleString('en-US')} with warnings` : '',
      noticeText(d),
      d.modules > 0 && d.cached > 0 ? `${d.cached.toLocaleString('en-US')} cached steps` : '',
      d.state === 'active' && item.lakeTotal > 0 ? `Lake at job ${item.lakeDone.toLocaleString('en-US')} of ${item.lakeTotal.toLocaleString('en-US')} found so far` : '',
      d.more && d.tally ? '+ means earlier lines are not counted' : '',
      item.cu > 0 ? `${item.cu.toFixed(3)} CU` : '',
      item.expanded ? 'click to close' : 'click to list every line',
    ].filter(Boolean).join(' · ');
    btn.setAttribute('aria-label', ['Build', shortTarget(target), d.result || 'running', d.tally].filter(Boolean).join(', '));
  };
  describe(now);

  // Row 1: state, target, modules finished, warnings, then whatever else fits, clock
  const top = document.createElement('div');
  top.className = 'ev-bw-top';
  const caret = span('ev-fold-caret', item.expanded ? '▾' : '▸');
  caret.setAttribute('aria-hidden', 'true');
  const meta = STATE_META[now.state];
  const badge = span(`ev-bw-badge is-${now.state}`);
  if (isActive) {
    const dot = span('ev-pb-dot');
    dot.setAttribute('aria-hidden', 'true');
    badge.appendChild(dot);
  } else {
    badge.appendChild(createToolGlyphSvg(meta.icon, 'ev-fp-ico'));
  }
  badge.appendChild(span('ev-tchip-code', meta.badge));
  top.append(caret, badge);
  if (target) top.appendChild(span('ev-bw-target', shortTarget(target)));
  const tally = span('ev-bw-tally', now.tally);
  top.appendChild(tally);

  const nc = now.notices;
  if (now.warnBuilt > 0 && !nc.warn) top.appendChild(span('ev-bw-stat is-warn', `⚠ ${now.warnBuilt}`));
  // Chips that do not fit wrap out of sight here, so they never squeeze the build's name.
  const extra = span('ev-bw-extra');
  for (const [cnt, ico, sfx] of [[nc.warn, 'warn', 'w'], [nc.note, 'note', 'n'], [nc.hint, 'hint', 'h']]) {
    if (!cnt) continue;
    const chip = span(`ev-fp-chip ev-fp-${ico} ev-bw-notice`);
    chip.append(createToolGlyphSvg(ico, 'ev-fp-ico'), document.createTextNode(`${cnt}${sfx}`));
    chip.dataset.tipKey = 'live.build_wave_notices';
    chip.dataset.tipLive = `Whole build: ${noticeText(now)}`;
    (ico === 'warn' ? top : extra).appendChild(chip);
  }

  if (item.ppTags?.length) {
    const pp = span('ev-impact-chip ic-pillar ev-bw-hi', item.ppTags.length > 1 ? `${item.ppTags[0].tag} +${item.ppTags.length - 1}` : item.ppTags[0].tag);
    pp.dataset.tipKey = 'row.badge.pp';
    pp.dataset.tipLive = item.ppTags.map((x) => x.tag).join(', ');
    extra.appendChild(pp);
  }
  if (item.bridges?.length) {
    const bridge = item.bridges[0];
    const br = span('ev-impact-chip ic-bridge ev-bw-hi', bridge.label);
    br.dataset.tipKey = 'live.impact_bridge';
    br.dataset.tipLive = bridge.detail;
    br.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openBridgeTarget?.(bridge);
    });
    extra.appendChild(br);
  }
  if (extra.childNodes.length) top.appendChild(extra);

  const tail = span('ev-fold-tail ev-bw-tail');
  const clock = span('ev-bw-dur', now.elapsed);
  if (isActive) tail.appendChild(clock);
  const actor = item.model ? makeActorModelNode(item.model, { rawMode: false, room }) : null;
  if (actor) tail.appendChild(actor);
  if (item.lastTs) {
    tail.appendChild(makeEventTimestampNode(item.endTs || item.lastTs, { rawMode: false, cls: 'ev-fold-ts', seq: item.maxSeq || 0, model: item.model || '' }));
  }
  top.appendChild(tail);

  // Row 2: marks while running, a solid line and the result once it has ended
  const row = document.createElement('div');
  row.className = 'ev-bw-bar-row';
  if (isActive) {
    const before = prevMarks?.get(item.key);
    // Older history loading in also raises the count, but nothing just finished, so only new lines light up.
    const grew = before?.minSeq === item.minSeq ? item.markCount - before.count : 0;
    const fresh = Math.min(item.marks.length, Math.max(0, grew));
    prevMarks?.set(item.key, { count: item.markCount, minSeq: item.minSeq });
    row.appendChild(createBuildTape(item.marks, fresh));
  } else {
    const line = span(`ev-bw-end is-${now.state}`);
    line.setAttribute('aria-hidden', 'true');
    row.append(line, span(`ev-bw-result is-${now.state}`, now.result));
  }

  const shown = now.state === 'failed' && item.failedMod
    ? { label: 'AT', mod: item.failedMod, leaf: item.failedMod.split('.').pop(), dur: '' }
    : item.latestBuilt
      ? { label: 'LAST', ...item.latestBuilt }
      : null;
  if (shown?.leaf) {
    const wrap = span('ev-bw-latest');
    const link = span('ev-bw-lmod is-link', shown.leaf);
    link.dataset.leanMod = shown.mod;
    link.title = `Open ${shown.mod} in Lean 4 Source Viewer`;
    link.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openSourceLocation?.(shown.mod, 0, room);
    });
    wrap.append(span('ev-bw-lk', shown.label), link);
    if (shown.dur) wrap.appendChild(span('ev-bw-ldur', shown.dur));
    row.appendChild(wrap);
  }

  btn.append(top, row);
  btn.addEventListener('click', () => onToggle(item.key));

  if (isActive) {
    keepLive({
      node: btn,
      refresh(atMs) {
        const next = describeBuild(item, getRunInfo?.(item.run) || null, atMs);
        if (next.state !== 'active') {
          btn.replaceWith(renderBuildWaveRow(item, room, onToggle, { ...deps, nowMs: atMs }));
          return;
        }
        clock.textContent = next.elapsed;
        tally.textContent = next.tally;
        describe(next);
      },
    });
  }
  return btn;
}

/**
 * Renders the compact clickable inline warning-fold pill attached directly onto an expanded
 * Build Wave BUILT row (eliminating the redundant second warning-fold line per module).
 */
export function createInlineMergedFoldChip(foldItem, onToggleFold, createToolGlyphSvg) {
  if (!foldItem) return null;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ev-inline-fold-btn${foldItem.expanded ? ' is-open' : ''}`;
  btn.setAttribute('aria-expanded', foldItem.expanded ? 'true' : 'false');
  btn.dataset.tipKey = 'live.build_wave_notices';

  const caret = document.createElement('span');
  caret.className = 'ev-fold-caret';
  caret.setAttribute('aria-hidden', 'true');
  caret.textContent = foldItem.expanded ? '▾' : '▸';
  btn.appendChild(caret);

  const fc = foldItem.counts || {};
  const specs = [
    [fc.warn, 'warn', 'w', 'ev-fp-warn'],
    [fc.note, 'note', 'n', 'ev-fp-note'],
    [fc.hint, 'hint', 'h', 'ev-fp-hint'],
    [fc.step, 'step', 's', 'ev-fp-step'],
  ];
  const fullParts = [];
  for (const [n, iconName, suffix, cls] of specs) {
    if (!n) continue;
    fullParts.push(`${n} ${iconName}`);
    const chip = document.createElement('span');
    chip.className = `ev-fp-chip ${cls}`;
    chip.append(createToolGlyphSvg(iconName, 'ev-fp-ico'), document.createTextNode(`${n}${suffix}`));
    btn.appendChild(chip);
  }
  const tip = foldItem.expanded
    ? `Collapse ${foldItem.count} compiler notices (${fullParts.join(' · ')})`
    : `Expand ${foldItem.count} compiler notices (${fullParts.join(' · ')}) inline`;
  btn.dataset.tipLive = tip;
  btn.setAttribute('aria-label', tip);
  btn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    onToggleFold?.(foldItem.key);
  });
  return btn;
}
