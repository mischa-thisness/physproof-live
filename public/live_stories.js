// PhysProof Live — the list below the machines: one short entry for each thing that happened (lazy, +0 B cold boot)
// An entry has a tag, a plain title and a sentence or two. Where the record has figures or names, `tech` holds them as
// [head, rest]: the row shows those, and the plain words are its rollover. It comes from one of five places:
//   1. /data/live-stories.json: the news so far, rewritten in plain words by hand
//   2. /data/live-journal.json: the plain words that newer entries of the journal bring with them
//   3. dispatches: what the site, an agent or the summary of a stretch of work announced
//   4. the records of the builds
//   5. the lines this room has loaded: checks, errors and what the agents did
// The list opens with TOP, which leaves the routine of 4 and 5 out. It is under ALL, and every stored line is under RAW.

const { parseDispatchEvent } = await import(`./live_gap_sync.js${new URL(import.meta.url).search}`);
const { moreSign, node, spanText, stripSvg } = await import(`./live_rows.js${new URL(import.meta.url).search}`);
const { clockText, isOurs, plainName, shortRef, splitDescription, targetName } = await import(`./live_machines.js${new URL(import.meta.url).search}`);

export { spanText };
export const STORY_FILTERS = ['TOP', 'ALL', 'PHYSICS', 'AHA', 'DISPATCH', 'ACTIONS', 'BUILDS', 'AGENTS'];

const FILTER_OF_TAG = {
  BREAKTHROUGH: 'PHYSICS', PHYSICS: 'PHYSICS', MEASURED: 'PHYSICS', AHA: 'AHA', DISPATCH: 'DISPATCH',
  FINDING: 'AHA', SURPRISE: 'AHA', 'DEAD END': 'AHA', RECAP: 'DISPATCH', ACTION: 'ACTIONS',
  BUILDING: 'BUILDS', BUILT: 'BUILDS', CHECKED: 'BUILDS', FIXED: 'BUILDS', FAILED: 'BUILDS', STOPPED: 'BUILDS', WORK: 'AGENTS',
};
const ROUTINE = new Set(['WORK', 'BUILDING', 'STOPPED', 'FAILED', 'FIXED', 'ACTION']);
const MIN = 60000;
const DAY = 24 * 60 * MIN;
const num = (n) => Number(n || 0).toLocaleString('en-US');
const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

export function matchesStory(story, filter, query = '') {
  const own = story.filter || FILTER_OF_TAG[story.tag];
  // A breakthrough is an aha moment too, and an aha about physics is physics.
  const shown = filter === 'ALL' || own === filter || (filter === 'TOP' && !story.isRoutine && !ROUTINE.has(story.tag))
    || (filter === 'AHA' && story.tag === 'BREAKTHROUGH') || (filter === 'PHYSICS' && Boolean(story.physics));
  if (!shown) return false;
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [story.tag, story.title, story.body, story.ref, story.module, story.entry, ...(story.tech || []), ...(story.more || []).flat()].join(' ').toLowerCase();
  return words.every((w) => text.includes(w));
}

/** The first whole sentences of a text, up to about `max` characters, and what follows them. */
export function firstSentences(text, max = 220) {
  const clean = String(text || '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return [clean, ''];
  const parts = clean.split(/(?<=[.!?])\s+(?=[A-Z0-9“"(])/);
  let head = parts.shift();
  while (parts.length && head.length + parts[0].length < max) head += ` ${parts.shift()}`;
  if (head.length <= max * 1.4) return [head, parts.join(' ')];
  const cut = head.lastIndexOf(' ', max);
  return [`${head.slice(0, cut)} …`, clean];
}

/** The agent behind the name of a model. */
const agentOf = (model) => (/claude/i.test(model) ? 'Claude' : /gemini|antigravity/i.test(model) ? 'Gemini' : '');

/**
 * Who is at work, for the line at the head of TOP. `steps` holds the newest line of each agent, as `lastSteps` gives it.
 * `builders` holds the model behind each build that runs now, or '' if nobody knows it.
 * An agent is at work if that line is at most ten minutes old or a build of its own runs.
 * With no agent at work and no build, `quietMs` says for how long no line has come.
 */
export function whoIsAtWork(steps, nowMs, builders = []) {
  const builds = {};
  for (const name of builders.map(agentOf)) if (name) builds[name] = (builds[name] || 0) + 1;
  const agents = Object.entries({ ...Object.fromEntries(Object.keys(builds).map((name) => [name, { ts: 0 }])), ...steps }).map(([name, { ts, isNote }]) => {
    const ms = Math.max(0, nowMs - ts);
    const n = builds[name];
    const isOn = n > 0 || ms <= 10 * MIN;
    const ago = ms < 10000 ? 'just now' : `${ms < MIN ? `${Math.floor(ms / 10000)}0 s` : ms < 60 * MIN ? `${Math.floor(ms / MIN)} min` : ms < DAY ? `${Math.floor(ms / MIN / 60)} h` : plural(Math.floor(ms / DAY), 'day')} ago`;
    return { name, isOn, ms, text: `${isOn ? ' at work' : ''}${n ? `, ${n === 1 ? 'a build is' : `${n} builds are`} running` : ''}${ts ? `, last ${isNote ? 'note' : 'step'} ${ago}` : ''}` };
  }).sort((a, b) => b.isOn - a.isOn || a.ms - b.ms);
  return { agents, quietMs: agents.length && !agents[0].isOn && !builders.length ? agents[0].ms : 0 };
}

const withEnd = (title) => (/[.!?…]$/.test(title) ? title : `${title}.`);

/**
 * News that came after the file of plain entries was written. A sender can add `tag=`, `plain=` and `say=` with a plain
 * title and sentence. Without them the entry shows the start of what was sent.
 */
export function storiesFromDispatches(events, { through = 0, entries = new Set() } = {}) {
  const out = new Map();
  for (const ev of events) {
    if (!(ev.seq > through)) continue;
    const dp = parseDispatchEvent(ev.text, ev.module);
    if (!dp || entries.has(dp.journal)) continue;
    // Posts that the build scripts write by themselves say what the entries for builds and files say better.
    if (!dp.title && /^(build_wave|checkpoint|focus_checkpoint|breakthrough)$/.test(dp.trigger)) continue;
    const field = (name) => (new RegExp(`\\|\\s*${name}=([^|]+)`).exec(ev.text)?.[1] || '').trim();
    const plain = field('plain');
    const tag = Object.hasOwn(FILTER_OF_TAG, field('tag')) ? field('tag') : 'DISPATCH';
    const [head] = firstSentences(plain || dp.title || dp.summary, 120);
    const title = withEnd(head);
    const [body, rest] = firstSentences(field('say') || (dp.title || plain ? dp.summary : ''), 200);
    const more = [];
    if (field('say') && dp.summary) more.push([field('draft') === '1' ? 'Where it comes from' : 'As it was sent', dp.summary]);
    else if (rest) more.push([rest]);
    if (dp.physics) more.push(['Physics', dp.physics]);
    if (dp.obstacle) more.push(['What was in the way', dp.obstacle]);
    // The site and the sender both announce a milestone, so the same title can come twice.
    const key = dp.journal && dp.journal !== 'latest' ? dp.journal : title;
    if (!out.has(key)) out.set(key, { id: `d${ev.seq}`, ts: ev.ts, tag, title, body, more, model: ev.model, entry: key === dp.journal ? key : '', isDraft: field('draft') === '1' });
  }
  return [...out.values()];
}

const isBuild = (r) => (Number(r.tally?.built) || r.module_count || 0) > 0;
const builtOf = (r) => Number(r.tally?.built) || r.module_count || 0;
const endOf = (r) => r.finished_at || r.updated_at || r.started_at;
/** How long a build that ended took: as recorded, or else from its start to its end. */
const tookMs = (r) => Number(r.elapsed_s) * 1000 || endOf(r) - r.started_at;
/** A build that is worth a place under TOP: most of the library. A final check that repeats a few files comes several times a day. */
const isMain = (r) => builtOf(r) >= 1000;
const isLarge = (r) => builtOf(r) >= 100 || tookMs(r) >= 10 * MIN;
const rawTarget = (r) => String(r.target || '').replace(/\s+@\s+[0-9a-f]{7,40}$/i, '');
const joined = (...parts) => parts.filter(Boolean).join(' · ');
const isGate = (target) => /(RootGates|Gates)\b/.test(String(target || ''));

/** A build at work that has no row above the list. It stays at the top, because its time is the last sign of life. */
function runningStory(r, seen) {
  const files = builtOf(r);
  const last = endOf(r);
  return {
    id: `r${r.run_id}`, ts: last, model: seen?.model, ref: rawTarget(r), built: files, ms: last - r.started_at,
    tech: ['compiling', joined(r.tally?.cached ? `${num(r.tally.cached)} cached` : '', r.cpu_cores ? `${r.cpu_cores} cores` : '')], tag: 'BUILDING', title: `${targetName(r.target)} is compiling.`,
    body: `${files ? `${plural(files, 'file')} so far` : 'No file is done yet'}${last - r.started_at >= MIN ? `, after ${spanText(last - r.started_at)}` : ''}.`,
  };
}

/**
 * Builds: a large one that ended has an entry of its own, the short ones of a day share one. One at work has an entry
 * only while no row above the list shows it (`isAbove`).
 */
export function storiesFromRuns(runs, { statusOf, notesOf = () => null, isAbove = () => false }) {
  const out = [];
  const short = new Map();
  for (const r of runs) {
    const state = statusOf(r);
    if (state === 'running') {
      if (!isAbove(r.run_id)) out.push(runningStory(r, notesOf(r.run_id)));
      continue;
    }
    if (!isBuild(r)) continue;
    const ts = endOf(r);
    const done = state === 'completed';
    if (!isLarge(r)) {
      const day = new Date(ts).toDateString();
      const s = short.get(day) || { ts: 0, n: 0, ended: 0, files: 0 };
      s.ts = Math.max(s.ts, ts);
      s.n++;
      s.files += builtOf(r);
      if (!done) s.ended++;
      short.set(day, s);
      continue;
    }
    const name = targetName(r.target);
    const seen = notesOf(r.run_id);
    const bad = done ? '' : [...(seen?.failed || [])][0];
    const time = spanText(tookMs(r));
    const files = plural(builtOf(r), 'file');
    const where = [r.cpu_cores ? `${r.cpu_cores} cores` : '', r.gcp_region || ''].filter(Boolean).join(' in ');
    out.push({
      id: `r${r.run_id}`, ts, model: seen?.model, ref: rawTarget(r), built: builtOf(r), ms: tookMs(r),
      // A run recorded as failed without an error line was stopped or timed out, so say that no such line is here.
      tech: [
        done ? 'completed' : bad ? `✖ ${bad}` : state === 'failed' ? 'failed' : state === 'stopped' ? 'stopped' : state === 'ended' ? 'result not recorded' : 'no signal',
        joined(done || bad || state !== 'failed' ? '' : 'no ✖ line', r.tally?.cached ? `${num(r.tally.cached)} cached` : '', r.tally?.warn ? `${num(r.tally.warn)} warn` : '', r.cpu_cores ? `${r.cpu_cores} cores` : ''),
      ],
      tag: done ? (isGate(r.target) ? 'CHECKED' : 'BUILT') : bad ? 'FAILED' : 'STOPPED', isRoutine: !isMain(r),
      title: done ? `${name} ${isGate(r.target) ? 'passed' : 'compiled'}.`
        : bad ? `${name} failed at ${plainName(bad)}.` : state === 'failed' ? `${name} ended early.` : state === 'stopped' ? `${name} was stopped.` : state === 'ended' ? `${name} ended.` : `${name} went silent.`,
      // A build that was stopped or ran out of time is recorded as failed too, so "failed" needs an error line.
      body: done ? `${files} in ${time}.` : `After ${time}, with ${files} compiled.${bad || state !== 'failed' ? '' : ' That can also mean that somebody stopped it.'}${state === 'ended' ? ' The result was not recorded.' : ''}`,
      more: [
        ['Run', `${r.run_id}`],
        ...(where ? [['Machine', `${[r.provider, where].filter(Boolean).join(', ')}.`]] : []),
        ...(r.tally?.warn ? [['Warnings', `${num(r.tally.warn)}. Most are about style, and none stops a proof.`]] : []),
      ],
    });
  }
  for (const [day, s] of short) {
    out.push({
      id: `s${day}`, ts: s.ts, tech: [`Σ ${plural(s.n, 'run')} < 100 built, < 10 min`, joined(plural(s.files, 'file'), `${num(s.n - s.ended)} completed`, s.ended ? `${num(s.ended)} not completed` : '')], tag: 'BUILT', isRoutine: true, title: s.n === 1 ? 'One short build.' : `${s.n} short builds.`,
      body: `${s.ended ? `${num(s.n - s.ended)} finished, ${num(s.ended)} did not. ` : ''}${plural(s.files, 'file')} compiled${s.n > 1 ? ' altogether' : ''}.`,
    });
  }
  return out;
}

const hash = (text) => [...String(text)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** A picture of the physics in one of the landmark files that a large build has checked again. */
export function storyFromPictures(run, modules, pictures, { running = false } = {}) {
  const mods = [...new Set(modules.map((m) => m.module))].filter((m) => pictures[m]);
  if (!mods.length) return null;
  const mod = running ? mods[0] : mods[hash(run.run_id) % mods.length];
  const [picture, tryIt] = pictures[mod];
  const [title, ...rest] = picture.split(/(?<=[.?!])\s+(?=[A-Z0-9“"])/);
  const others = mods.length - 1;
  return {
    id: `p${run.run_id}`, ts: running ? run.started_at : endOf(run) - 1, tag: 'PHYSICS', isRoutine: !isMain(run), title, body: rest.join(' '), module: mod,
    more: [
      ...(tryIt ? [['Try it', tryIt]] : []),
      ['Why now', `${running ? 'The build above has' : 'A large build'} just checked its proof again${others ? `, with ${plural(others, 'other landmark file')}` : ''}.`],
    ],
  };
}

/** Things worth doing, from the builds of the last day. Each says what was counted. */
export function storiesToActOn(runs, { statusOf, getSnapshot, notesOf = () => null, nowMs }) {
  const out = [];
  const recent = runs.filter((r) => nowMs - endOf(r) < DAY && isBuild(r)).sort((a, b) => a.started_at - b.started_at);
  const modsOf = (r) => new Set((getSnapshot(r.run_id)?.modules || []).map((m) => m.module));
  for (const r of recent) {
    const seen = notesOf(r.run_id);
    if (statusOf(r) !== 'running' || !seen?.failedAt || nowMs - seen.failedAt < 10 * MIN) continue;
    out.push({
      id: `a-late-${r.run_id}`, ref: rawTarget(r), tech: [`✖ ${spanText(nowMs - seen.failedAt)} ago, still running`, [...seen.failed].join(', ')], ts: seen.failedAt + 10 * MIN, tag: 'ACTION', title: `${targetName(r.target)} can’t pass any more.`,
      body: `It hit an error ${spanText(nowMs - seen.failedAt)} ago and is still compiling. Stopping it frees a machine.`,
      more: [['The error', `In ${[...seen.failed].map(plainName).join(', ')}.`]],
    });
  }
  let best = null;
  for (let i = 0; i < recent.length; i++) {
    const a = modsOf(recent[i]);
    for (let j = i + 1; j < recent.length; j++) {
      if (recent[j].started_at >= endOf(recent[i])) continue; // only builds that ran side by side
      const b = modsOf(recent[j]);
      const both = [...b].filter((m) => a.has(m)).length;
      if (both >= 100 && both >= b.size / 2 && both > (best?.both || 0)) best = { both, of: b.size, first: recent[i], second: recent[j] };
    }
  }
  if (best) {
    out.push({
      id: `a-twice-${best.second.run_id}`, ref: rawTarget(best.second), tech: [`|A ∩ B| = ${num(best.both)} modules, built in parallel`, `${Math.round((100 * best.both) / best.of)}% of B`], ts: Math.min(endOf(best.second), nowMs), tag: 'ACTION',
      title: `Two machines compiled the same ${num(best.both)} files.`,
      body: `That is ${Math.round((100 * best.both) / best.of)}% of the work of the second one. One machine could do it for both.`,
      more: [['Which', `${targetName(best.first.target)}, and ${targetName(best.second.target)}.`]],
    });
  }
  // The same library file compiled by builds one after the other: its result could have been kept.
  const count = new Map();
  let libMs = 0;
  let allMs = 0;
  for (const r of recent) {
    for (const m of getSnapshot(r.run_id)?.modules || []) {
      const ms = Number(m.elapsed_ms) || 0;
      allMs += ms;
      if (isOurs(m.module)) continue;
      const before = count.get(m.module) || 0;
      if (before) libMs += ms;
      count.set(m.module, before + 1);
    }
  }
  const again = [...count.values()].filter((n) => n > 1).length;
  if (again >= 200 && libMs >= allMs * 0.2) {
    out.push({
      id: 'a-library', tech: [`${num(again)} modules ∉ PhysProof built > 1× in 24 h`, `${Math.round((100 * libMs) / allMs)}% of Σ elapsed`], ts: Math.max(...recent.map((r) => Math.min(endOf(r), nowMs))), tag: 'ACTION',
      title: `${num(again)} library files were compiled more than once in a day.`,
      body: `That took ${Math.round((100 * libMs) / allMs)}% of the compile time. Keeping the compiled files between machines could save most of it.`,
      more: [['How it was counted', 'Library files are the ones outside PhysProof. The times of single files are added up, and eight run side by side.']],
    });
  }
  return out;
}

const AXIOM_RE = /'([^']+)' depends on axioms: \[([^\]]*)(\]?)/;
const NO_AXIOM_RE = /'([^']+)' does not depend on any axioms/;
const AXIOM_TAIL_RE = /^\s*[\w.]+[,\]]\s*$/;
const LAKE_RE = /^(✔|⚠|ℹ|✖)\s*\[\d+\/\d+\]\s+(?:\(Optional\)\s+)?(?:Built|Building|Replayed)\s+([\w.'-]+)/;
const ERROR_RE = /^error: (\S+\.lean):(\d+):\d+: (.+)/s;
const SORRY_RE = /^warning: (\S+\.lean):(\d+):\d+: declaration uses ['`"]sorry/;
const LEAN_AXIOMS = new Set(['propext', 'Classical.choice', 'Quot.sound']);
/** `scripts/live_note.py` puts the topic of a note where other lines name their file. */
const NOTE = 'note:';
const TOOL_KINDS = [[/^(read|view|open)_/, 'read'], [/^(edit|write|replace|create)_/, 'edit'], [/^run_/, 'run']];

/** `vendor/lib/OAI/Number/Pi.lean` is the module `OAI.Number.Pi`. */
const moduleOfPath = (path) => path.replace(/\\/g, '/').replace(/^(\.\/)*(?:(?:vendor|\.lake\/packages)\/[^/]+\/)?/, '').replace(/\.lean$/, '').replace(/\//g, '.');

/** Collects what one room's lines say. `note` takes them in any order, `stories` puts them in words. */
export function createLineStories(room) {
  const agent = new Map(); // tool calls and thoughts
  const axioms = new Map();
  const files = new Map(); // per file: error lines and the first time it compiled afterwards
  const gaps = new Map(); // per file: the lines of statements without a proof
  const passes = new Map(); // finished runs of the operating system and chip checks
  const news = new Map();

  function noteLean(ev) {
    const text = ev.text;
    if (AXIOM_RE.test(text) || NO_AXIOM_RE.test(text) || AXIOM_TAIL_RE.test(text)) return void axioms.set(ev.seq, ev);
    const gap = SORRY_RE.exec(text);
    if (gap) {
      const mod = moduleOfPath(gap[1]);
      const g = gaps.get(mod) || { ts: 0, lines: new Set(), model: ev.model };
      g.ts = Math.max(g.ts, ev.ts);
      g.lines.add(gap[2]);
      return void gaps.set(mod, g);
    }
    const lake = LAKE_RE.exec(text);
    const err = lake ? null : ERROR_RE.exec(text);
    if (!lake && !err) return;
    const mod = lake ? lake[2] : moduleOfPath(err[1]);
    if (!isOurs(mod) || (lake && lake[1] !== '✖' && !files.has(mod))) {
      // A success only counts after a failure, but lines can arrive newest first, so keep its time.
      if (isOurs(mod)) files.set(mod, { fails: new Map(), oks: [ev.ts], first: '', model: '' });
      return;
    }
    const f = files.get(mod) || { fails: new Map(), oks: [], first: '', model: '' };
    if (lake && lake[1] !== '✖') f.oks.push(ev.ts);
    else {
      f.fails.set(ev.run_id || ev.ts, Math.max(ev.ts, f.fails.get(ev.run_id || ev.ts) || 0)); // one failed try for each build
      if (err) f.first ||= err[3];
      f.model ||= ev.model;
    }
    files.set(mod, f);
  }

  function checkStories() {
    const groups = new Map();
    let open = null;
    for (const ev of [...axioms.values()].sort((a, b) => a.seq - b.seq)) {
      const m = AXIOM_RE.exec(ev.text) || NO_AXIOM_RE.exec(ev.text);
      if (!m) {
        if (open) open.list += ev.text;
        continue;
      }
      // The name says where the theorem lives. The label of the line often names another file.
      const file = /(\S+\.lean):\d+/.exec(ev.text)?.[1];
      const home = file ? moduleOfPath(file) : m[1].split('.').slice(0, -1).join('.');
      const key = `${ev.run_id || Math.floor(ev.ts / (10 * MIN))}`;
      const g = groups.get(key) || { ts: ev.ts, homes: new Map(), items: [], model: ev.model };
      open = { name: m[1], list: m[2] || '' };
      g.ts = Math.max(g.ts, ev.ts);
      g.items.push(open);
      g.homes.set(home, (g.homes.get(home) || 0) + 1);
      groups.set(key, g);
    }
    const beyond = (x) => x.list.replace(/[[\]\s]/g, '').split(',').filter((a) => a && !LEAN_AXIOMS.has(a));
    const axiomTech = (items, relation, rest) => {
      const names = [...new Set(items.map((x) => x.name))];
      return [`#print axioms ×${num(names.length)} ${relation}`, joined(rest, names.slice(0, 3).join(', ') + (names.length > 3 ? ', …' : ''))];
    };
    const listed = (names) => `${names.slice(0, 30).join(', ')}${names.length > 30 ? `, and ${num(names.length - 30)} more` : ''}.`;
    return [...groups].flatMap(([key, g]) => {
      const out = [];
      const namesOf = (items) => [...new Set(items.map((x) => plainName(x.name)))];
      const fine = namesOf(g.items.filter((x) => !beyond(x).length));
      const more = g.items.filter((x) => beyond(x).length);
      if (fine.length) {
        const [top] = [...g.homes].sort((a, b) => b[1] - a[1])[0];
        out.push({
          id: `x${key}`, ref: top, tech: axiomTech(g.items.filter((x) => !beyond(x).length), '⊆ {propext, Classical.choice, Quot.sound}'), ts: g.ts, tag: 'CHECKED', isRoutine: true, model: g.model,
          title: fine.length === 1 ? `The theorem “${fine[0]}” was checked down to its assumptions.` : `${num(fine.length)} theorems were checked down to their assumptions.`,
          body: `${fine.length === 1 ? 'It rests' : 'They rest'} only on the three basic assumptions of Lean, or on fewer.`,
          more: [
            ['What the three say', 'Statements that imply each other are equal. From any collection that is not empty, one thing can be picked. Things declared equivalent become equal in the quotient.'],
            ...(fine.length > 1 ? [[`Most are from ${plainName(top)}`, listed(fine)]] : []),
          ],
        });
      }
      // Never hidden among the others: a theorem that needs more than Lean itself.
      const open = namesOf(more.filter((x) => beyond(x).includes('sorryAx')));
      if (open.length) {
        out.push({
          id: `z${key}`, isOpen: true, tech: axiomTech(more.filter((x) => beyond(x).includes('sorryAx')), '∋ sorryAx'), ts: g.ts, tag: 'CHECKED', isRoutine: true, model: g.model,
          title: `${open.length === 1 ? `The theorem “${open[0]}” rests` : `${num(open.length)} theorems rest`} on a statement without a proof.`,
          body: 'Until that proof exists, this counts as open.', more: open.length > 1 ? [['Which', listed(open)]] : [],
        });
      }
      const extra = [...new Set(more.flatMap(beyond))].filter((a) => a !== 'sorryAx');
      if (extra.length) {
        const which = namesOf(more.filter((x) => beyond(x).some((a) => a !== 'sorryAx')));
        out.push({
          id: `y${key}`, isOpen: true, tech: axiomTech(more.filter((x) => beyond(x).some((a) => a !== 'sorryAx')), `∋ ${extra.slice(0, 3).join(', ')}${extra.length > 3 ? ', …' : ''}`), ts: g.ts, tag: 'CHECKED', isRoutine: true, model: g.model,
          title: `${which.length === 1 ? `The theorem “${which[0]}” needs` : `${num(which.length)} theorems need`} more than the assumptions of Lean.`,
          body: `${extra.length === 1 ? 'It is an axiom' : `They are ${num(extra.length)} axioms`} of this library: ${listed(extra.map(plainName))}`,
          more: which.length > 1 ? [['Which', listed(which)]] : [],
        });
      }
      return out;
    });
  }

  /** Statements without a proof: one entry for the gaps that the site knows and marks, and one for each other file. */
  function gapStories(lookup) {
    const out = [];
    const known = [];
    for (const [mod, g] of gaps) {
      if (lookup(mod)?.gap) known.push([mod, g]);
      else {
        out.push({
          id: `g${mod}`, isOpen: true, tech: [`declaration uses sorry ×${num(g.lines.size)}`, joined(`line ${[...g.lines].join(', ')}`, 'not in the index')], ts: g.ts, model: g.model, module: mod, tag: 'FAILED', title: `${plainName(mod)} has ${plural(g.lines.size, 'statement')} without a proof.`,
          body: 'The site doesn’t list this gap yet.', more: [['Where', `${mod}, line ${[...g.lines].join(', ')}.`]],
        });
      }
    }
    if (known.length) {
      const n = known.reduce((sum, [, g]) => sum + g.lines.size, 0);
      out.push({
        id: 'gaps', isOpen: true, tech: [`declaration uses sorry ×${num(n)}`, joined(plural(known.length, 'module'), 'in the index')], ts: Math.max(...known.map(([, g]) => g.ts)), tag: 'CHECKED', isRoutine: true, title: `${plural(n, 'statement')} still ${n === 1 ? 'has' : 'have'} no proof.`,
        body: `${n === 1 ? 'It is' : 'They are'} in ${plural(known.length, 'file')}, and the site marks each of them as open.`,
        more: [['Where', `${known.map(([mod, g]) => `${plainName(mod)} (${g.lines.size})`).join(', ')}.`]],
      });
    }
    return out;
  }

  function fileStories(lookup) {
    const out = [];
    for (const [mod, f] of files) {
      if (!f.fails.size) continue;
      const lastFail = Math.max(...f.fails.values());
      const after = f.oks.filter((t) => t > lastFail);
      const tries = f.fails.size;
      const { title, note } = splitDescription(lookup(mod)?.desc, mod);
      const why = f.first ? [['What Lean said', firstSentences(f.first, 300)[0]]] : [];
      if (after.length && !isGate(mod)) {
        out.push({
          id: `f${mod}`, tech: [`✔ after ${num(tries)}× ✖`, joined(title, note)], ts: Math.min(...after), model: f.model, module: mod, tag: tries >= 3 ? 'BREAKTHROUGH' : 'FIXED',
          title: `${title} works after ${plural(tries, 'failed try', 'failed tries')}.`, body: note, more: why,
        });
      } else if (after.length === 0) {
        out.push({ id: `f${mod}`, tech: [`✖ ×${num(tries)}`, f.first ? firstSentences(f.first, 160)[0] : title], ts: lastFail, model: f.model, module: mod, tag: 'FAILED', title: `${title} doesn’t compile yet.`, body: `${plural(tries, 'try', 'tries')} so far.`, more: why });
      }
    }
    return out;
  }

  function workStories() {
    const out = [];
    const latest = new Map(); // several agents work at once, and each has its own stretches
    for (const ev of [...agent.values()].sort((a, b) => a.ts - b.ts || a.seq - b.seq)) {
      const topic = ev.module?.startsWith(NOTE) ? ev.module : '';
      const who = `${ev.model}|${topic}`;
      let cur = latest.get(who);
      if (!cur || ev.ts - cur.ts > 30 * MIN) {
        out.push((cur = { model: ev.model, topic, start: ev.ts, seq: ev.seq, said: [], read: 0, edit: 0, run: 0 }));
        latest.set(who, cur);
      }
      cur.ts = ev.ts;
      if (ev.kind === 'thinking') cur.said.push(ev.text);
      else {
        for (const tool of ev.text.replace(/^invoked:\s*/, '').split(/,\s*/)) {
          const kind = TOOL_KINDS.find(([re]) => re.test(tool))?.[1];
          if (kind) cur[kind]++;
        }
      }
    }
    return out.map((w) => {
      const did = [w.read && plural(w.read, 'file') + ' read', w.edit && plural(w.edit, 'edit'), w.run && plural(w.run, 'command')].filter(Boolean).join(', ');
      const said = w.said.map((t) => firstSentences(t, 160)[0]).filter(Boolean);
      let title = said.pop() || 'An agent is at work.';
      let rest = '';
      if (w.topic) [, title, rest] = /^(.*?[.!?])(?:\s+(.*))?$/.exec(w.said.at(-1)) || ['', title, ''];
      return {
        ...(said.length || title !== 'An agent is at work.' ? {} : { tech: [joined(w.read && `read ×${num(w.read)}`, w.edit && `edit ×${num(w.edit)}`, w.run && `run ×${num(w.run)}`) || 'tool calls', w.ts - w.start > MIN ? spanText(w.ts - w.start) : ''] }),
        id: `w${w.seq}`, ts: w.ts, tag: 'WORK', model: w.model, title, body: did ? `${did}${w.ts - w.start > MIN ? ` in ${spanText(w.ts - w.start)}` : ''}.` : rest || '',
        more: said.length ? [['Before that', '']].concat(said.slice(-6).reverse().map((t) => [t])) : [],
        isNote: Boolean(w.topic),
      };
    }).filter((s) => s.body || s.more.length || s.isNote);
  }

  function passStories() {
    const days = new Map();
    for (const p of passes.values()) {
      const key = `${new Date(p.ts).toDateString()}|${p.title}|${p.body}`;
      const d = days.get(key) || { ...p, n: 0 };
      d.n++;
      d.ts = Math.max(d.ts, p.ts);
      days.set(key, d);
    }
    return [...days].map(([key, d]) => ({ id: `o${key}`, ts: d.ts, tag: 'CHECKED', tech: [d.tech, joined(d.techRest, d.n > 1 ? `×${d.n}` : '')], title: d.title, body: d.body + (d.n > 1 ? ` It ran ${d.n} times that day.` : '') }));
  }

  return {
    /** The newest line of each agent. Gemini sends every step, and Claude a note when it pushes a commit. */
    lastSteps() {
      const out = {};
      for (const { model, module, ts } of agent.values()) {
        const name = agentOf(model);
        if (name && !(out[name]?.ts >= ts)) out[name] = { ts, isNote: Boolean(module?.startsWith(NOTE)) };
      }
      return out;
    },
    note(ev) {
      if (!ev?.text || !(ev.seq > 0)) return;
      if (ev.text.startsWith('[DISPATCH')) return void news.set(ev.seq, ev);
      if (ev.kind === 'tool' && ev.text.startsWith('invoked:')) return void agent.set(ev.seq, ev);
      if (ev.kind === 'thinking') return void agent.set(ev.seq, ev);
      const chip = room === 'soc' && /PASS: (\d+)\/(\d+) kernel theorems, (\d+)\/(\d+) HW mutants killed/.exec(ev.text);
      if (chip) {
        const [, ok, all, caught, planted] = chip;
        passes.set(ev.seq, { ts: ev.ts, tech: `kernel theorems ${ok}/${all}`, techRest: `HW mutants killed ${caught}/${planted}`, title: ok === all ? `All ${all} chip theorems hold.` : `${ok} of ${all} chip theorems hold.`, body: `${planted} faults were planted in the design on purpose. The proofs caught ${caught === planted ? 'all of them' : caught}.` });
      }
      const os = room === 'lean-os' && /(\d+)\/(\d+) candidate verdicts as expected/.exec(ev.text);
      if (os) passes.set(ev.seq, { ts: ev.ts, tech: `candidate verdicts ${os[1]}/${os[2]}`, techRest: '', title: os[1] === os[2] ? 'The small operating system passed all its checks.' : 'The small operating system missed a check.', body: `${os[1]} of ${os[2]} candidate programs got the expected verdict.` });
      if (ev.kind === 'lean') noteLean(ev);
    },
    news,
    stories: (lookup) => [...checkStories(), ...gapStories(lookup), ...fileStories(lookup), ...workStories(), ...passStories()],
  };
}

/** Files compiled in each quarter of an hour of the last day. A build's files are spread evenly over its time. */
export function binsOfDay(runs, nowMs, bins = 96) {
  const out = Array(bins).fill(0);
  const step = DAY / bins;
  const start = nowMs - DAY;
  for (const r of runs) {
    const from = r.started_at;
    const to = Math.max(from + 1, Math.min(nowMs, endOf(r)));
    for (let i = Math.max(0, Math.floor((from - start) / step)); i < bins && start + i * step < to; i++) {
      const part = Math.min(to, start + (i + 1) * step) - Math.max(from, start + i * step);
      if (part > 0) out[i] += (builtOf(r) * part) / (to - from);
    }
  }
  return out;
}

/** The entries of the journal that have no entry by hand yet. */
export function withJournal(stories, journal) {
  const known = new Set(stories.map((s) => s.entry));
  return [...stories, ...journal.filter((e) => !known.has(e.id)).map(({ id, ts, tag, title, text }) => ({ id: `j${id}`, ts, tag, title: withEnd(title), body: text, entry: id }))];
}

let files = null;
/** The plain entries and the pictures, fetched once for all rooms. */
function loadFiles(assetUrl) {
  const get = (path) => fetch(assetUrl(path)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return (files ||= Promise.all(['stories', 'pictures', 'journal'].map((name) => get(`/data/live-${name}.json`))).then(([doc, pictures, journal]) => {
    if (!doc?.stories || !journal?.entries) doc = files = null; // try again the next time a room opens
    else doc.stories = withJournal(doc.stories, journal.entries);
    return { doc, pictures: pictures || {} };
  }));
}

const PAGE = 60;
const WAIT_MS = 10_000;
const MAX_RUN_PAGES = 10;

/**
 * Asks for one page of builds after the other, until it has every build that was at work after `since`. A page starts with
 * the builds that changed last, so one older build on it is enough. Resolves to the offset of the next page (-1 when there
 * is none), whether the time is covered, and whether an answer is missing.
 */
export async function loadRunsSince(since, { ask, offset = 0, onRuns = () => {}, maxPages = MAX_RUN_PAGES }) {
  for (let i = 0; i < maxPages; i++) {
    const page = await ask(offset);
    if (!page?.runs) return { offset, isCovered: false, isMissing: true };
    onRuns(page.runs);
    offset = page.has_more && page.runs.length ? page.offset + page.runs.length : -1;
    if (offset < 0 || page.runs.some((r) => r.updated_at < since)) return { offset, isCovered: true, isMissing: false };
  }
  return { offset, isCovered: false, isMissing: false };
}

/**
 * The list of one room. With `d.source` the entries come from there (see `createVisitSource` in live_visits.js), and the
 * list only shows them.
 */
export function createStoryList(root, d) {
  const { room, top, assetUrl, isVisible, lines, statusOf, notesOf, getSnapshot, loadRun, lookupModule, makeWhoNode, openModule, onCount, onSearchRaw, loadLines, hasLines, source, onGo, isAbove, buildersAtWork = () => [] } = d;
  const strip = node('div', 'ls-day-strip');
  const list = node('div', 'ls-list');
  list.tabIndex = 0;
  list.setAttribute('role', 'feed');
  list.setAttribute('aria-label', 'Events, newest first');
  // It has its place from the start, or the list would jump down when the builds are counted.
  const emptyStrip = () => fillStrip(Array(96).fill(0), 'The last 24 hours: not known yet', '');
  emptyStrip();
  const head = node('div', 'ls-cols');
  head.append(...['time', 'kind', 'ref', 'result', 'built', 'wall', 'by'].map((name) => {
    const n = node('span', `ls-c-${name}`, name.toUpperCase());
    n.dataset.tipKey = `feed.${name}`;
    return n;
  }));
  root.classList.toggle('is-visits', Boolean(source));
  // The chart stands under the title and the filters under the chart, so that it belongs to every kind of entry.
  top.append(strip);
  if (source) root.before(source.head);
  // TOP leaves the steps of the agents out. This line says that they are at work, or for how long nothing came.
  const atWork = room === 'main' ? node('button', 'ls-now', 'Looking for the last steps of Gemini and Claude …') : null;
  if (atWork) {
    atWork.type = 'button';
    atWork.title = 'The newest line of each agent in this feed. Gemini sends every step. Claude sends a note when it pushes a commit, at most one an hour for each branch, so it can be at work without a new line here. Click to see them under ALL.';
    atWork.addEventListener('click', () => {
      onGo('ALL');
      list.focus({ preventScroll: true });
    });
  }
  root.append(head, ...(atWork ? [atWork] : []), list);

  const runs = new Map();
  const held = new Map();
  const open = new Set();
  const failed = source?.failed || new Set(); // what could not be loaded, because a missing part must not look like an empty one
  let doc = null;
  let pictures = {};
  let filter = source ? 'ALL' : 'TOP';
  let query = '';
  let limit = PAGE;
  let timer = 0;
  let moreRuns = 0; // offset of the next page of builds, or -1 when all are here
  let dayState = ''; // what the builds that are here say about the last 24 hours: '' nothing yet, 'all' or 'part' of it
  let asking = false;
  let agentsAsking = false;
  let agentPages = 0;
  let newsKnown = false; // whether the question for the latest news has an answer
  let waitUntil = 0;
  let shown = [];
  let agentsBefore = 0; // where the next older page of agent lines ends: 0 for the newest page, -1 when all are here
  let drawn = '';
  let drawnAt = 0;
  let stepsState = ''; // the question for the newest step of each agent: '' not asked, then 'asked', 'known' or 'missing'

  /** Whether an empty list only means that an answer is still missing. A room that can't be reached stops waiting. */
  const isWaiting = () => source ? source.isWaiting() : asking || (filter === 'AGENTS' && agentsAsking) || ((!newsKnown || !hasLines()) && performance.now() < waitUntil);
  const mark = (what, isMissing) => (isMissing ? failed.add(what) : failed.delete(what));

  async function loadRuns() {
    if (room !== 'main' || asking || moreRuns < 0) return;
    asking = true;
    const got = await loadRunsSince(Date.now() - DAY, {
      ask: (offset) => fetch(`/?log=builds&room=main&limit=200&offset=${offset}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      offset: moreRuns,
      maxPages: dayState ? 1 : MAX_RUN_PAGES, // who scrolls down gets one page at a time
      onRuns(page) {
        for (const r of page) if (!(runs.get(r.run_id)?.updated_at > r.updated_at)) runs.set(r.run_id, r);
        update();
      },
    });
    asking = false;
    moreRuns = got.offset;
    mark('the builds', got.isMissing);
    if (got.isMissing) return void draw();
    if (got.isCovered) dayState = 'all';
    else dayState ||= 'part';
    update();
  }

  /**
   * What agents did. During a build nearly every line is the compiler's, so these are asked for by kind, from the newest
   * page back. Each page starts where the one before it ended, or a long build would leave a hole.
   */
  async function loadAgents() {
    if (agentsAsking || agentsBefore < 0) return;
    agentsAsking = true;
    const got = await Promise.all(['thinking', 'tool'].map((kind) => fetch(`/?log=live&room=${room}&kind=${kind}&limit=500${agentsBefore ? `&before_seq=${agentsBefore}` : ''}`)
      .then((r) => (r.ok ? r.json() : null)).catch(() => null)));
    agentsAsking = false;
    const isWhole = got.every(Boolean);
    if (isWhole) {
      for (const g of got) for (const ev of g.events || []) lines.note(ev);
      // Where one kind filled its page, lines before that are still to come, so go on from the later of the two.
      agentsBefore = got.some((g) => g.has_more_before) ? Math.max(...got.map((g) => (g.has_more_before && g.next_before_seq) || 0)) || -1 : -1;
      agentPages++;
    }
    draw();
    if (!isWhole || agentPages >= 8) return;
    // The list of all entries needs the last day only. Who looks at agents alone wants a full page.
    if (Math.max(...got.map((g) => g.scanned_from_ts || 0)) > Date.now() - DAY || (filter === 'AGENTS' && shown.length < 10)) loadAgents();
  }

  /** The first page of them, once somebody looks at a list that shows them. */
  const askAgents = () => { if (!agentsBefore && filter !== 'TOP') loadAgents(); };

  /** TOP needs only the newest step of each agent, and not the pages of them that the other lists show. */
  async function askSteps() {
    if (!atWork || stepsState === 'asked' || stepsState === 'known') return;
    if (!stepsState) setInterval(drawAtWork, 5000).unref?.(); // the time goes on, also when nothing comes. Node has unref, and a test must be able to end.
    stepsState = 'asked';
    const got = await Promise.all(['kind=tool&limit=1', 'module=note:&limit=20'].map((q) => fetch(`/?log=live&room=${room}&${q}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
    for (const ev of got.flatMap((g) => g?.events || [])) lines.note(ev);
    stepsState = got.every(Boolean) ? 'known' : 'missing';
    drawAtWork();
  }

  function drawAtWork() {
    if (!atWork || root.hidden || !isVisible()) return;
    atWork.hidden = filter !== 'TOP' || Boolean(query);
    if (atWork.hidden) return;
    const { agents, quietMs } = whoIsAtWork(lines.lastSteps(), Date.now(), buildersAtWork());
    if (!agents.length && (!stepsState || stepsState === 'asked')) return;
    const parts = agents.map(({ name, isOn, text }) => {
      const part = node('span', isOn ? 'ls-agent is-on' : 'ls-agent');
      part.append(node('b', '', name), text);
      return part;
    });
    if (!agents.length) parts.push(node('span', '', stepsState === 'missing' ? 'The last steps of the agents could not be loaded.' : 'No agent among the latest lines.'));
    if (quietMs) parts.unshift(node('span', '', `Quiet for ${spanText(Math.floor(quietMs / MIN) * MIN)}:`));
    parts.push(node('span', 'ls-go', 'ALL'));
    // Leave it alone while it says the same, so that a click is never lost.
    if (atWork.textContent !== parts.map((n) => n.textContent).join('')) atWork.replaceChildren(...parts);
  }

  /** A build at work changes many times a second. Its entry changes once a minute, so that the list stays still. */
  function heldRun(r, nowMs) {
    if (statusOf(r) !== 'running') return r;
    const h = held.get(r.run_id);
    if (h && nowMs - h.at < MIN) return h.run;
    held.set(r.run_id, { at: nowMs, run: { ...r } });
    return r;
  }

  function collect(nowMs) {
    if (source) return source.stories(nowMs);
    const mine = doc.stories.filter((s) => (s.room || 'main') === room);
    const all = [...runs.values()].map((r) => heldRun(r, nowMs));
    const out = [
      ...mine,
      ...storiesFromDispatches([...lines.news.values()].sort((a, b) => a.seq - b.seq), { through: doc.through?.[room] || 0, entries: new Set(doc.stories.map((s) => s.entry).filter(Boolean)) }),
      ...lines.stories(lookupModule),
    ];
    if (all.length) {
      // Builds older than the last loaded page would leave a hole, so entries stop there only for builds.
      out.push(...storiesFromRuns(all, { statusOf, notesOf, isAbove }), ...storiesToActOn(all, { statusOf, getSnapshot, notesOf, nowMs }));
      // The file list of a large build can be a megabyte, so only the latest three are asked for.
      const large = all.filter((r) => nowMs - endOf(r) < DAY && builtOf(r) >= 300).sort((a, b) => endOf(b) - endOf(a));
      for (const [i, r] of large.entries()) {
        const snap = getSnapshot(r.run_id);
        if (!snap?.modules && i < 3) loadRun(r.run_id);
        const story = snap?.modules && storyFromPictures(r, snap.modules, pictures, { running: statusOf(r) === 'running' });
        if (story) out.push(story);
      }
    }
    return out.sort((a, b) => b.ts - a.ts);
  }

  function drawStrip(nowMs, all) {
    if (source) return void source.drawTop(strip, nowMs);
    if (room !== 'main') {
      if (failed.size || (!all.length && isWaiting())) return emptyStrip(); // a list with a part missing has no count
      const bins = Array(96).fill(0);
      for (const { ts } of all) if (nowMs - ts < DAY) bins[Math.max(0, 95 - Math.max(0, Math.floor((nowMs - ts) / (DAY / 96))))]++;
      const sum = bins.reduce((a, b) => a + b, 0);
      strip.title = 'Entries of this feed in each quarter of an hour of the last 24 hours';
      return fillStrip(bins, `${plural(sum, 'entry', 'entries')} in the last 24 hours, by quarter of an hour`, plural(sum, 'entry', 'entries'), 'is-out');
    }
    if (!dayState) return; // no builds in this room, or a sum of only some of them
    const bins = binsOfDay(runs.values(), nowMs);
    const sum = Math.round(bins.reduce((a, b) => a + b, 0));
    if (!sum && runs.size && ![...runs.values()].some((r) => Number.isFinite(r.tally?.built ?? r.module_count))) return; // builds without a figure are not 0 files
    const least = dayState === 'part' ? 'at least ' : '';
    strip.title = `Files compiled over the last 24 hours. The files of a build are spread evenly over its time.${least && ' There were too many builds to load all of them.'}`;
    fillStrip(bins, `${least}${num(sum)} files compiled in the last 24 hours, by quarter of an hour`, `${least && '≥ '}${plural(sum, 'file')}`);
  }

  function fillStrip(bins, label, count, color = 'is-on') {
    strip.replaceChildren(node('span', '', '24 h'), stripSvg([[bins, color]], label), node('span', '', count));
  }

  /** What an entry is about: a Lean module, a build target or an entry of the journal. */
  // A name in dots may go on in the next line after each of them.
  const withBreaks = (name) => (name || '').split(/(?<=\.)/).flatMap((part, i) => (i ? [node('wbr'), part] : [part]));

  function refNode(s) {
    if (source) return node('b', 'ls-ref', `${s.title} `); // a visit has no file: what happened is its subject
    if (s.module) {
      // Not a button element: that is one box, and a long name would leave the line beside the kind empty. This one breaks after a dot.
      const btn = node('a', 'ls-ref');
      btn.append(...withBreaks(s.module));
      btn.role = 'button';
      btn.tabIndex = 0;
      btn.addEventListener('click', () => openModule(s.module));
      btn.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        openModule(s.module);
      });
      btn.title = s.module;
      return btn;
    }
    if (s.entry) {
      const link = node('a', 'ls-ref', s.entry);
      link.href = `#journal/${encodeURIComponent(s.entry)}`;
      link.title = s.entry;
      return link;
    }
    const n = node('span', 'ls-ref');
    n.append(...withBreaks(shortRef(s.ref)));
    if (s.ref) n.title = s.ref;
    return n;
  }

  function storyNode(s) {
    const row = node('article', `ls-row is-${s.tag.toLowerCase().replace(' ', '-')}${s.isOpen ? ' is-gap' : ''}${s.built || s.ms ? ' has-figures' : ''}`);
    row.dataset.id = s.id;
    const t = new Date(s.ts);
    const time = node('time', 'ls-time', t.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
    time.dateTime = t.toISOString();
    time.title = t.toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' });
    const text = node('div', 'ls-text');
    const [headText, rest] = s.tech || [s.title, s.body];
    if (source) text.append(s.body);
    else text.append(node('b', '', headText), rest ? `${s.tech ? ' · ' : ' '}${rest}` : '');
    if (s.tech) Object.assign(text.dataset, { tip: `${s.tech.filter(Boolean).join(' · ')}\x1e${s.title} ${s.body}`, tipTitle: shortRef(s.ref) || s.module || s.tag, tipTag: s.tag });
    if (s.isDraft) text.append(' ', node('span', 'ls-draft', 'draft, not reviewed'));
    // The column at the end is as wide as a logo. A name goes into the text, in full.
    const model = s.who === 'c' ? 'Claude' : s.who === 'a' ? 'Antigravity' : s.model || '';
    const who = makeWhoNode(model);
    const hasLogo = Boolean(who?.classList.contains('ev-mdl-logo'));
    if (who && !hasLogo) text.append(' ', node('span', 'ls-by', `by ${model}`));
    if (s.go) {
      const btn = node('button', 'ls-more');
      btn.append(moreSign());
      btn.type = 'button';
      btn.setAttribute('aria-label', `Show: ${s.title}`);
      btn.addEventListener('click', () => onGo(s.go));
      text.append('\u00a0', btn);
    }
    const extra = [...(s.more || [])];
    if (extra.length || s.entry || s.module) {
      const isOpen = open.has(s.id);
      const btn = node('button', 'ls-more');
      btn.append(moreSign(isOpen));
      btn.type = 'button';
      btn.setAttribute('aria-expanded', String(isOpen));
      btn.setAttribute('aria-label', `${isOpen ? 'Less' : 'More'} about: ${s.title}`);
      btn.addEventListener('click', () => {
        if (!open.delete(s.id)) open.add(s.id);
        const next = storyNode(s);
        row.replaceWith(next);
        next.querySelector('.ls-more').focus({ preventScroll: true });
      });
      text.append('\u00a0', btn);
      if (isOpen) {
        const box = node('div', 'ls-extra');
        for (const p of extra) {
          const para = node('p');
          if (p.length > 1) para.append(node('b', '', `${p[0]}.`), ` ${p[1]}`);
          else para.textContent = p[0];
          box.append(para);
        }
        if (s.entry) {
          const link = node('a', 'ls-link', 'Read the whole entry in the journal');
          link.href = `#journal/${encodeURIComponent(s.entry)}`;
          box.append(link);
        }
        if (s.module) {
          const link = node('button', 'ls-link', 'Open the Lean file');
          link.type = 'button';
          link.addEventListener('click', () => openModule(s.module));
          box.append(link);
        }
        text.append(box);
      }
    }
    const ref = refNode(s);
    row.classList.toggle('has-ref', Boolean(ref.textContent));
    // In a narrow list this is one flowing text. The logo comes first there, because it floats to the end of the first line.
    if (hasLogo) row.append(who);
    row.append(time, node('span', 'ls-tag', s.tag), ref, node('span', 'ls-built', s.built ? num(s.built) : ''), node('span', 'ls-wall', s.ms ? clockText(s.ms) : ''), text);
    return row;
  }

  function dayText(ts, nowMs) {
    const t = new Date(ts);
    const days = Math.round((new Date(nowMs).setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / DAY);
    const date = t.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    return days === 0 ? `Today, ${date}` : days === 1 ? `Yesterday, ${date}` : date;
  }

  function draw() {
    clearTimeout(timer);
    timer = 0;
    if (!doc || root.hidden || !isVisible()) return;
    drawAtWork();
    const nowMs = Date.now();
    const all = collect(nowMs);
    drawStrip(nowMs, all);
    shown = all.filter((s) => (source?.matches || matchesStory)(s, filter, query));
    onCount(shown.length, all.length || (failed.size ? null : 0));
    drawnAt = performance.now();
    // A list without a scroll bar can't ask for older events by scrolling, so ask here.
    if (source && !failed.size && shown.length < 25) source.more();
    // Leave the page alone while nothing changed, so that a click or a selection is never lost.
    const now = JSON.stringify([filter, query, [...failed], !shown.length && isWaiting(), dayText(nowMs, nowMs), shown.length > limit, shown.slice(0, limit)]);
    if (now === drawn) return;
    drawn = now;
    // Keep the entry at the top of the view where it is when new ones arrive above it.
    const from = list.scrollTop;
    const anchor = from > 8 ? [...list.children].find((n) => n.dataset.id && n.offsetTop + n.offsetHeight > from) : null;
    const gap = anchor ? anchor.offsetTop - from : 0;
    const focused = document.activeElement?.closest?.('.ls-row');
    const focusId = focused?.parentElement === list ? focused.dataset.id : '';
    const frag = document.createDocumentFragment();
    if (failed.size) frag.append(node('p', 'ls-empty', `Could not load ${[...failed].join(' and ')}. Choose a filter to try again.`));
    let day = '';
    for (const s of shown.slice(0, limit)) {
      const d2 = dayText(s.ts, nowMs);
      if (d2 !== day) frag.append(node('div', 'ls-day', (day = d2)));
      frag.append(storyNode(s));
    }
    if (!shown.length && !failed.size) frag.append(node('p', 'ls-empty', isWaiting() ? 'Loading …' : query ? 'No entry has these words.' : filter === 'TOP' && all.length ? 'Only routine so far. It is under ALL.' : filter === 'BUILDS' && [...runs.keys()].some(isAbove) ? 'The build at work is above. Its result comes here.' : 'Nothing of this kind yet.'));
    if (query) {
      const raw = node('button', 'ls-link', 'Search every stored line');
      raw.type = 'button';
      raw.addEventListener('click', onSearchRaw);
      const p = node('p', 'ls-empty');
      p.append(raw);
      frag.append(p);
    }
    list.replaceChildren(frag);
    const same = anchor && list.querySelector(`[data-id="${CSS.escape(anchor.dataset.id)}"]`);
    list.scrollTop = same ? same.offsetTop - gap : from;
    if (focusId) list.querySelector(`[data-id="${CSS.escape(focusId)}"] .ls-more`)?.focus({ preventScroll: true });
  }

  /** Draw soon, but at most every two seconds: lines arrive many times a second. Visits come in whole pages. */
  function update() {
    if (!timer && doc && !root.hidden && isVisible()) timer = setTimeout(draw, Math.max(100, drawnAt + (source ? 300 : 2000) - performance.now()));
  }

  list.addEventListener('scroll', () => {
    if (list.scrollTop + list.clientHeight < list.scrollHeight - 600) return;
    if (limit < shown.length) {
      limit += PAGE;
      draw();
    } else if (source) source.more();
    else if (filter === 'AGENTS') loadAgents();
    else {
      loadRuns();
      loadLines();
    }
  }, { passive: true });

  return {
    async start() {
      if (source) {
        doc ||= { stories: [] };
        source.start();
        return draw();
      }
      if (!waitUntil) {
        waitUntil = performance.now() + WAIT_MS;
        setTimeout(update, WAIT_MS + 50);
      }
      askSteps();
      if (doc && !failed.size) {
        draw();
        return askAgents();
      }
      if (!doc || failed.has('the news so far')) {
        const got = await loadFiles(assetUrl);
        mark('the news so far', !got.doc?.stories);
        doc = got.doc?.stories ? got.doc : { stories: [] };
        pictures = got.pictures;
      }
      draw();
      if (!moreRuns || failed.has('the builds')) loadRuns();
      askAgents();
    },
    /** Whether the dispatches of the room could be loaded. */
    newsState(st) {
      if (st.loading) return;
      const changed = mark('the latest news', !st.loadedInitial);
      if (!newsKnown || changed) {
        newsKnown = true;
        draw();
      }
    },
    update,
    addRuns(build) {
      for (const r of [...(build?.recent_runs || []), build]) {
        const prev = r?.run_id && runs.get(r.run_id);
        if (r?.run_id && (!prev || (r.updated_at || 0) >= (prev.updated_at || 0))) runs.set(r.run_id, { ...prev, ...r, samples: undefined, modules: undefined });
      }
      update();
    },
    show(nextFilter, nextQuery) {
      if (nextFilter === filter && nextQuery === query) return update();
      filter = nextFilter;
      query = nextQuery;
      limit = PAGE;
      drawn = '';
      list.scrollTop = 0;
      draw();
      if (doc && !source) askAgents();
    },
    toTop: () => list.scrollTo({ top: 0 }),
    toEnd: async () => {
      limit = Infinity;
      await source?.all();
      draw();
      list.scrollTop = list.scrollHeight;
    },
  };
}
