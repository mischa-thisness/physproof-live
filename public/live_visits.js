// PhysProof Live — the telemetry feed: who came by, in plain rows (lazy, +0 B cold boot)
// The server sends each stored event as a few numbers, and says who sent it. The rules below turn a day of them into
// rows. Nothing is dropped: every stored event is still there under RAW.

const { node, spanText, stripSvg } = await import(`./live_rows.js${new URL(import.meta.url).search}`);

export const VISIT_FILTERS = ['ALL', 'PEOPLE', 'AI', 'SEARCH', 'UNNAMED', 'ACTIONS', 'OURS', 'RAW'];

const FILTER_OF_TAG = {
  PERSON: 'PEOPLE', ASKED: 'PEOPLE', TRAINING: 'AI', SEARCH: 'SEARCH', DIRECTORY: 'SEARCH', UNNAMED: 'UNNAMED', ACTION: 'ACTIONS',
};
const MIN = 60_000;
const DAY = 24 * 60 * MIN;
/** Above this, Google counts a page as one that moves too much while it loads. */
const JUMP = 0.1;
/** This many requests for one address in a day is a program that keeps asking. */
const POLL = 200;

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const num = (n) => Number(n || 0).toLocaleString('en-US');
const word = (n) => WORDS[n] || num(n);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${word(n)} times`);
const count = (n, one, many = `${one}s`) => `${word(n)} ${n === 1 ? one : many}`;
const and = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const clock = (ts) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dateOf = (ts) => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
const dayStart = (ts) => new Date(ts).setHours(0, 0, 0, 0);
const span = (ms) => {
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 120 ? count(s, 'second') : s < 3600 ? count(Math.round(s / 60), 'minute') : spanText(ms);
};
const of = (name) => (/s$/.test(name) ? `${name}’` : `${name}’s`);

/** What an address holds: its name, and the name for several of its kind. */
const ADDRESSES = [
  [/^\/(\?(format|lang)=\w+)?$/, 'the front page'],
  [/^\/robots\.txt$/, 'the rules for robots'],
  [/^\/(ai\.txt|\.well-known\/tdmrep\.json)$/, 'the rules for AI', 'files with rules for AI'],
  [/^\/sitemap\.xml$/, 'the list of pages'],
  [/^\/feed\.xml$/, 'the news'],
  [/^\/llms\.txt$/, 'the short text for AI'],
  [/^\/llms-full\.txt$/, 'the full text for AI'],
  [/^\/mcp\/method:tools_list$/, 'the list of our tools'],
  [/^\/mcp\/tool:/, 'an answer from one of our tools', 'answers from our tools'],
  [/^\/mcp\/res:/, 'a text that our tools offer', 'texts that our tools offer'],
  [/^\/mcp/, 'the address of our tools', 'addresses of our tools'],
  [/^\/(\.well-known\/|server\.json|openapi\.json)/, 'a description of our tools', 'descriptions of our tools'],
  [/^\/meta\.json$/, 'the current totals'],
  [/^\/(CITATION\.cff|citation-lock\.json|ro-crate-metadata\.json)$/, 'how to cite us', 'files on how to cite us'],
  [/^\/(proofs\.json|proof-)/, 'a list of proofs', 'files with proofs'],
  [/^\/lab/, 'a file of lab results', 'files of lab results'],
  [/^\/(dossier-|rlvr-dossiers)/, 'the data of a physics page', 'files behind the physics pages'],
  [/^\/\?log=/, 'our live records', 'parts of our live records'],
];
/** Addresses that exist only on badly kept servers. Whoever asks for them is looking for a way in. */
const PROBE_RE = /^\/(\.(env|git|svn|npmrc|aws|ssh|DS_Store)\b|wp-|zzcanary|actuator|phpmyadmin|cgi-bin|vendor\/phpunit)|\.(php|key|pem|tfstate|sql|bak|zip|tar\.gz)$/i;
const FOR_AI_RE = /^\/(llms|ai\.txt|agent-prompt|\?format=md)/;

/** `the front page twice, the rules for robots and three other files` */
export function sayReads(paths, max = 3) {
  const groups = new Map();
  for (const p of paths) {
    const [, one, many] = ADDRESSES.find(([re]) => re.test(p)) || [null, 'one data file', 'data files'];
    const g = groups.get(one) || { one, many, reads: 0, files: new Set() };
    g.reads++;
    g.files.add(p);
    groups.set(one, g);
  }
  const all = [...groups.values()].sort((a, b) => b.reads - a.reads);
  const kept = all.length === max + 1 ? all : all.slice(0, max);
  const said = kept.map((g) => (g.files.size > 1 && g.many ? `${word(g.files.size)} ${g.many}` : g.reads > 1 ? `${g.one} ${times(g.reads)}` : g.one));
  const rest = all.slice(kept.length).reduce((n, g) => n + g.files.size, 0);
  return and(rest ? [...said, `${word(rest)} other files`] : said);
}

/** The events of each visitor on one day. */
function visitsOf(events, visitors) {
  const by = new Map();
  for (const [seq, ts, who, kind, path, cls, fcp] of events) {
    const v = visitors.get(who);
    if (!v) continue;
    let x = by.get(who);
    if (!x) by.set(who, (x = { v, seq, n: 0, first: ts, last: ts, paths: [], loads: 0, resizes: 0, fcp: 0 }));
    x.n++;
    x.first = Math.min(x.first, ts);
    x.last = Math.max(x.last, ts);
    x.seq = Math.min(x.seq, seq);
    if (kind === 'agent_req') x.paths.push(path);
    if (kind === 'boot') x.loads++;
    if (kind === 'resize') x.resizes++;
    if (fcp > 0) x.fcp ||= fcp;
  }
  return [...by.values()].sort((a, b) => a.first - b.first);
}

const groupBy = (list, key) => {
  const out = new Map();
  for (const x of list) out.set(key(x), [...(out.get(key(x)) || []), x]);
  return out;
};
const lastOf = (list) => Math.max(...list.map((x) => x.last));
const firstOf = (list) => Math.min(...list.map((x) => x.first));
const pathsOf = (list) => list.flatMap((x) => x.paths);
/** A tab in the background draws its first text when somebody looks at it, so a very long time says nothing. */
const firstText = (ms) => (ms > 0 && ms < MIN ? `The first text took ${(ms / 1000).toFixed(1)} seconds.` : '');
const sentence = (...parts) => parts.filter(Boolean).join(' ');
const isBrowser = (x) => x.v.browser !== undefined;
const system = (os) => (/^mac/i.test(os || '') ? 'a Mac' : /^(iOS|iPhone)/i.test(os || '') ? 'an iPhone' : /^Android/i.test(os || '') ? 'an Android device' : /^(Windows|Linux)/i.test(os || '') ? `a ${os.replace(/[\d. ]+$/, '')} computer` : 'an unknown computer');

function personRows(list) {
  return list.map((x) => {
    const { name, browser, os, gpu, size, colo } = x.v;
    const ms = x.last - x.first;
    const computer = [gpu, size && `window ${size}`, colo && `answered from ${colo}`].filter(Boolean).join(', ');
    return {
      id: `v${x.seq}`, ts: x.last, tag: 'PERSON',
      title: name === 'Claude' ? 'Someone opened the page inside the Claude app.' : ms < MIN ? `Someone looked in for ${span(ms)}.` : `Someone stayed for ${span(ms)}.`,
      body: sentence(`On ${system(os)}${name || !browser ? '' : `, with ${browser.replace(/\s*\d+$/, '')}`}.`, x.loads > 1 ? `The page loaded ${times(x.loads)}.` : '', firstText(x.fcp)),
      more: [...(computer ? [['Computer', `${cap(computer)}.`]] : []), ['Not recorded', 'Which pages they opened.']],
    };
  });
}

function askedRows(list, known) {
  return [...groupBy(list, (x) => x.v.name)].map(([name, xs]) => {
    const [first, days] = known[`asked:${name}`] || [0, 1];
    return {
      id: `k${name}${xs[0].seq}`, ts: lastOf(xs), tag: 'ASKED', title: `Someone asked ${name} about PhysProof.`,
      body: sentence(`${xs.length > 1 ? 'Altogether it' : 'It'} read ${sayReads(pathsOf(xs))}.`, name === 'Claude' ? 'It may have been one of us.' : ''),
      more: days > 1 ? [[`This has happened on ${count(days, 'day')} since ${dateOf(first)}.`]] : [],
    };
  });
}

/** Names of one kind of robot, and what each of them read, the one that read most first. */
const byName = (list) => [...groupBy(list, (x) => x.v.name)].map(([name, xs]) => ({ name, xs, last: lastOf(xs), paths: pathsOf(xs) })).sort((a, b) => b.paths.length - a.paths.length);

function searchRows(list, seq) {
  const all = byName(list);
  if (!all.length) return [];
  const [top] = all;
  return [{
    id: `s${seq}`, ts: lastOf(list), tag: 'SEARCH',
    title: all.length === 1 ? `${of(top.name)} search robot came by.` : `${cap(word(all.length))} search robots came by.`,
    body: `${all.length === 1 ? 'It read' : `${of(top.name)} read the most:`} ${sayReads(top.paths)}.`,
    more: all.length === 1 ? [] : all.map((r) => [`${r.name}, ${r.xs.length > 1 ? 'until' : 'at'} ${clock(r.last)}`, `It read ${sayReads(r.paths)}.`]),
  }];
}

function directoryRows(list, known, day, seq) {
  const all = byName(list);
  const isNew = (r) => day === dayStart(known[`directory:${r.name}`]?.[0] || 0);
  const out = all.filter(isNew).map((r) => ({
    id: `n${r.name}`, ts: r.last, tag: 'DIRECTORY', title: 'A new directory of AI agents found us.', body: `${r.name} came for the first time and read ${sayReads(r.paths)}.`,
  }));
  const old = all.filter((r) => !isNew(r));
  if (old.length) {
    out.push({
      id: `d${seq}`, ts: Math.max(...old.map((r) => r.last)), tag: 'DIRECTORY',
      title: `${old.length === 1 ? `The agent directory ${old[0].name}` : `${cap(word(old.length))} directories of AI agents`} checked that we are still here.`,
      body: old.length === 1 ? `It read ${sayReads(old[0].paths)}.` : `They were ${and(old.map((r) => r.name))}.`,
      more: old.length === 1 ? [] : old.map((r) => [r.name, `It read ${sayReads(r.paths)}.`]),
    });
  }
  return out;
}

function trainingRows(list, known) {
  return byName(list).map((r) => {
    const [first, days] = known[`training:${r.name}`] || [0, 1];
    return {
      id: `t${r.name}${r.xs[0].seq}`, ts: r.last, tag: 'TRAINING', title: `${of(r.name)} training robot came by.`,
      body: `It read ${sayReads(r.paths)}.`,
      more: [['What it means', 'What it reads can go into future models.'], ...(days > 1 ? [['Before', `It has come on ${word(days)} days since ${dateOf(first)}.`]] : [])],
    };
  });
}

/** Neighbours in time: a visit joins the group while it starts less than `gap` after the one before. */
function runsOf(list, gap) {
  const out = [];
  for (const x of list) {
    if (out.length && x.first - out.at(-1).at(-1).first <= gap) out.at(-1).push(x);
    else out.push([x]);
  }
  return out;
}

function unnamedRows(list, seq) {
  const out = [];
  const rest = new Set(list);
  const take = (xs) => xs.forEach((x) => rest.delete(x));
  const add = (id, xs, title, body, more = []) => out.push({ id: `u${id}${xs[0].seq}`, ts: lastOf(xs), tag: 'UNNAMED', title, body, more });

  const probes = list.filter((x) => x.paths.some((p) => PROBE_RE.test(p)));
  if (probes.length) {
    const tried = new Set(pathsOf(probes).filter((p) => PROBE_RE.test(p)));
    add('p', probes, 'Someone looked for a way in.', `They tried ${count(tried.size, 'address', 'addresses')} where careless sites keep passwords or copies. There is nothing at ${tried.size === 1 ? 'it' : 'any of them'} here.`, [['Which', `${[...tried].slice(0, 12).join(', ')}${tried.size > 12 ? ' and others' : ''}.`]]);
    take(probes);
  }
  // Many networks, one or two files each: one robot that changes its address with every question.
  for (const run of runsOf([...rest].filter((x) => !isBrowser(x) && x.paths.length <= 2 && x.v.net), 10 * MIN)) {
    const nets = new Set(run.map((x) => x.v.net)).size;
    const ms = lastOf(run) - firstOf(run);
    if (nets < 5 || (nets < 8 && ms > 30 * MIN)) continue;
    const files = new Set(pathsOf(run)).size;
    add('n', run, `Someone read ${count(files, 'file')} through ${word(nets)} different networks.`, `It took ${span(ms)}. Probably one robot that hides.`, [[`RAW shows this as ${word(run.length)} visitors.`]]);
    take(run);
  }
  // Browsers that open the page and leave at once, right after each other.
  for (const run of runsOf([...rest].filter(isBrowser), 2 * MIN)) {
    if (run.length < 4) continue;
    const kinds = new Set(run.map((x) => `${x.v.browser} ${x.v.os} ${x.v.gpu} ${x.v.size}`)).size;
    add('b', run, `${cap(word(run.length))} browsers came and went within ${span(lastOf(run) - firstOf(run))}.`, `${kinds > run.length / 2 ? 'Nearly every one claimed to be a different computer, and all' : 'All'} left soon. Probably one robot.`);
    take(run);
  }
  const isPlain = (x) => !x.v.name && x.paths.length >= 8 && x.paths.filter((p) => FOR_AI_RE.test(p)).length <= x.paths.length / 2;
  const readers = [...rest].filter(isPlain);
  if (readers.length > 1) {
    add('g', readers, `${cap(word(readers.length))} readers without a name asked for many files at once.`, `Together they read ${sayReads(pathsOf(readers))}.`,
      readers.map((x) => [clock(x.first), `It asked ${times(x.paths.length)}${x.last - x.first > 1000 ? ` within ${span(x.last - x.first)}` : ''}, and read ${sayReads(x.paths)}.`]));
    take(readers);
  }
  for (const x of [...rest].filter((r) => r.paths.length >= 8)) {
    const texts = x.paths.filter((p) => FOR_AI_RE.test(p)).length;
    const ms = x.last - x.first;
    const n = count(x.paths.length, 'time');
    add('r', [x], x.v.name ? `Someone’s ${x.v.name} program asked ${n}.` : texts > x.paths.length / 2 ? 'One reader kept coming back for the texts we write for AI.' : `One reader without a name asked ${n}.`,
      `It read ${sayReads(x.paths)}${ms < 2 * MIN ? `, within ${span(ms)}` : `, between ${clock(x.first)} and ${clock(x.last)}`}.`);
    take([x]);
  }
  const browsers = [...rest].filter(isBrowser);
  if (browsers.length) {
    const longest = Math.max(...browsers.map((x) => x.last - x.first));
    add('w', browsers, browsers.length === 1 ? `A browser opened the page for ${span(longest)}.` : `${cap(word(browsers.length))} browsers opened the page for ${longest < 2000 ? 'a moment' : `at most ${span(longest)}`}.`,
      browsers.length === 1 ? 'It behaved like a robot, not like a person.' : 'They behaved like robots, not like people.');
    take(browsers);
  }
  const small = [...rest];
  if (small.length) {
    const paths = pathsOf(small);
    add('m', small, small.length === 1 ? 'One short visit without a name.' : `${cap(word(small.length))} short visits without a name.`, paths.length ? `${small.length === 1 ? 'It' : 'Together they'} read ${sayReads(paths)}.` : '');
  }
  return out;
}

function pollRows(day) {
  const out = [];
  for (const x of day) {
    for (const [path, all] of groupBy(x.paths, (p) => p)) {
      if (all.length < POLL) continue;
      out.push({
        id: `q${x.seq}${path}`, ts: x.last, tag: 'ACTION', title: `${x.v.own ? 'One of our programs' : 'One program'} asked for the same address ${num(all.length)} times.`,
        body: `About every ${span((x.last - x.first) / all.length)} from ${clock(x.first)} to ${clock(x.last)}. That hides the real visits.`,
        more: [['Address', path], ...(x.v.own ? [['Next step', 'Our programs can wait longer between two questions.']] : [])],
      });
    }
  }
  return out;
}

/** What our own programs and browsers did on one day. */
function ownRows(list) {
  const out = [];
  const add = (id, xs, tag, title, body, more = [], who = '') => out.push({ id: `o${id}${xs[0].seq}`, ts: lastOf(xs), tag, filter: 'OURS', title, body, more, who });
  const tabs = list.filter((x) => isBrowser(x));
  const loaded = (xs) => xs.reduce((n, x) => n + x.loads, 0);
  const about = (xs) => {
    const n = loaded(xs);
    const resizes = xs.reduce((m, x) => m + x.resizes, 0);
    return sentence(n > 1 ? `Loaded ${times(n)} since ${clock(firstOf(xs))}.` : n ? `Loaded at ${clock(firstOf(xs))}.` : `Open since ${clock(firstOf(xs))} or earlier.`, resizes > 1 ? `The window changed size ${times(resizes)}.` : '', firstText(xs.find((x) => x.fcp)?.fcp));
  };
  const claude = tabs.filter((x) => x.v.name === 'Claude');
  if (claude.length) add('c', claude, 'CHECK', `The browser inside the Claude app had ${count(claude.length, 'tab')} open.`, about(claude), [], 'c');
  const tests = tabs.filter((x) => x.v.kind === 'robot');
  if (tests.length) add('t', tests, 'TEST', tests.length === 1 ? 'A test browser opened the page.' : `${cap(word(tests.length))} test browsers opened the page.`, tests.length === 1 ? about(tests) : clock(firstOf(tests)) === clock(lastOf(tests)) ? `All at ${clock(lastOf(tests))}.` : `Between ${clock(firstOf(tests))} and ${clock(lastOf(tests))}.`);
  const ours = tabs.filter((x) => x.v.kind !== 'robot' && x.v.name !== 'Claude').sort((a, b) => b.last - a.last);
  for (const x of ours.slice(0, 3)) add('b', [x], 'BROWSER', `A tab on ${system(x.v.os).replace(/^an? /, 'one of our ').replace(/(computer|device|iPhone|Mac)$/, '$1s')}.`, about([x]));
  if (ours.length > 3) add('m', ours.slice(3), 'BROWSER', `${cap(word(ours.length - 3))} more ${ours.length === 4 ? 'tab' : 'tabs'} on our computers.`, `The first opened at ${clock(firstOf(ours.slice(3)))}.`);

  const programs = list.filter((x) => !isBrowser(x));
  const isTool = (p) => p.startsWith('/mcp');
  const tools = programs.filter((x) => x.paths.some(isTool));
  if (tools.length) {
    const used = pathsOf(tools).filter((p) => p.startsWith('/mcp/tool:')).map((p) => p.slice(10));
    add('u', tools, 'CHECK', used.length ? `We used our own tools ${times(used.length)}.` : 'We tested the connection to our tools.', '', used.length ? [['Which', `${[...new Set(used)].join(', ')}.`]] : []);
  }
  for (const r of byName(programs)) {
    const paths = r.paths.filter((p) => !isTool(p));
    if (!paths.length) continue;
    add('s', r.xs, 'SCRIPT', `${r.name ? `The program “${r.name}”` : 'A program without a name'} asked ${times(paths.length)}.`, `It read ${sayReads(paths)}.`);
  }
  return out;
}

/** Things worth doing, from everything that is loaded. */
function actionRows(events, visitors, tools) {
  const out = [];
  const open = new Map(); // the current load of each visitor: how much it moved, and whether the window changed size
  const loads = [];
  for (const [, ts, who, kind, , cls] of events) {
    if (!visitors.has(who)) continue;
    if (kind === 'boot') {
      const load = { ts, cls: 0, resized: false, own: Boolean(visitors.get(who).own) };
      loads.push(load);
      open.set(who, load);
    }
    const load = open.get(who);
    if (load && kind === 'resize') load.resized = true;
    if (load && cls > load.cls) load.cls = cls;
  }
  const still = loads.filter((l) => !l.resized);
  const moved = still.filter((l) => l.cls > JUMP);
  if (still.length >= 10 && moved.length >= still.length / 5) {
    out.push({
      id: 'jump', ts: moved.at(-1).ts, tag: 'ACTION', title: `In ${Math.round((10 * moved.length) / still.length)} of 10 loads, the page jumps while you read.`,
      body: `That is ${num(moved.length)} of ${num(still.length)} loads since ${dateOf(still[0].ts)}, leaving out those where the window changed size.`,
      more: [
        ['What it means', 'Something appears late and pushes the text away. RAW shows this as “cls”. Google counts anything above 0.1 as too much.'],
        ['Next step', 'What moved isn’t recorded. The browser can report it, so the site could store that too.'],
        ...(still.filter((l) => l.own).length > still.length / 2 ? [['How sure', 'Most of these loads are our own.']] : []),
      ],
    });
  }
  const listed = (tools?.listed.length || 0) + (tools?.listedUnnamed ? 1 : 0);
  if (tools?.listedAt && !tools.used.length) {
    const names = [...tools.listed, ...(tools.listedUnnamed ? [`${count(tools.listedUnnamed, 'visit')} without a name`] : [])];
    out.push({
      id: 'tools', ts: tools.listedAt, tag: 'ACTION', title: `No AI ${tools.usedUnnamed ? 'that gives its name' : 'from outside'} has used our tools yet.`,
      body: sentence(listed ? 'Some have read the list of tools, then left.' : '', tools.usedUnnamed ? `${cap(count(tools.usedUnnamed, 'visit'))} without a name did use one, and may have been us.` : ''),
      more: [['Who read the list', `${and(names)}.`], ['Next step', 'Put one worked example at the top of the text for AI, so an agent knows which tool to try first.'], ['How sure', 'In a rush, the site stores at most eight requests per visitor in half a minute, so a single call could be missing.']],
    });
  }
  return out;
}

/**
 * All rows, newest first. `events` run from old to new, `visitors` maps the number in an event to the visitor, and days
 * before `since` are left out because not all of their events are here.
 */
export function visitStories(events, visitors, { known = {}, tools = null, since = 0, nowMs = Date.now() } = {}) {
  const out = actionRows(events, visitors, tools).filter((s) => s.ts >= since);
  for (const [day, evs] of groupBy(events.filter((e) => e[1] >= since), (e) => dayStart(e[1]))) {
    const all = visitsOf(evs, visitors);
    const own = all.filter((x) => x.v.own);
    const outside = (kind) => all.filter((x) => !x.v.own && x.v.kind === kind);
    const seq = evs[0][0];
    out.push(
      ...personRows(outside('person')), ...askedRows(outside('asked'), known), ...searchRows(outside('search'), seq), ...directoryRows(outside('directory'), known, day, seq),
      ...trainingRows(outside('training'), known), ...unnamedRows(all.filter((x) => !x.v.own && (x.v.kind === 'robot' || x.v.kind === 'unnamed')), seq), ...pollRows(all), ...ownRows(own),
    );
    if (own.length) {
      const n = own.reduce((sum, x) => sum + x.n, 0);
      const share = n / evs.length;
      const today = day === dayStart(nowMs) ? 'today' : 'that day';
      out.push({
        id: `f${seq}`, ts: lastOf(own), tag: 'OURS', filter: 'FOLD', go: 'OURS',
        title: share === 1 ? `All events ${today} came from us.` : share > 0.95 ? `Nearly all events ${today} came from us.` : share < 0.1 ? `A few events ${today} came from us.` : `${Math.round(10 * share)} of 10 events ${today} came from us.`,
        body: `${num(n)} of ${num(evs.length)} came from our own browsers, tests and programs. They are folded into this row.`,
      });
    }
  }
  return out.sort((a, b) => b.ts - a.ts);
}

export function matchesVisit(story, filter, query = '') {
  const own = story.filter || FILTER_OF_TAG[story.tag];
  if (filter === 'ALL' ? own === 'OURS' : own !== filter) return false;
  const text = [story.tag, story.title, story.body, ...(story.more || []).flat()].join(' ').toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every((w) => text.includes(w));
}

const GROUPS = [['people', ['person', 'asked']], ['unnamed', ['robot', 'unnamed']], ['search', ['search']], ['directories', ['directory']], ['training', ['training']]];

/** The numbers at the top: today's events from outside by kind, what was read, and each quarter of an hour of the last day. */
export function visitSummary(events, visitors, nowMs) {
  const today = dayStart(nowMs);
  const kinds = Object.fromEntries(GROUPS.map(([g]) => [g, 0]));
  const paths = [];
  const outside = Array(96).fill(0);
  const ours = Array(96).fill(0);
  const from = nowMs - DAY;
  for (const [, ts, who, kind, path] of events) {
    const v = visitors.get(who);
    if (!v) continue;
    if (ts > from && ts <= nowMs) (v.own ? ours : outside)[Math.min(95, Math.floor((ts - from) / (15 * MIN)))]++;
    if (v.own || ts < today) continue;
    kinds[GROUPS.find(([, of]) => of.includes(v.kind))[0]]++;
    if (kind === 'agent_req') paths.push(path);
  }
  return { kinds, total: Object.values(kinds).reduce((a, b) => a + b, 0), read: paths.length ? sayReads(paths, 5) : '', outside, ours };
}

const PAGE = 2000;
const WAIT_MS = 5000;

/** The visits as a source for the list in live_stories.js. It loads whole days, newest first, and follows new events. */
export function createVisitSource({ isVisible, onChange }) {
  const head = node('div', 'lv-top');
  const failed = new Set();
  const visitors = new Map();
  const numberOf = new Map();
  let events = [];
  let facts = {};
  let before = 0; // the next older page ends here, or -1 when everything is loaded
  let total = 0;
  let firstTs = 0;
  let asking = null;
  let isWanted = false; // asked for once more while the first answer was on its way
  let newer = null;
  let timer = 0;
  let askedAt = 0;
  let isOpen = false;
  let cached = { key: '', stories: [] };
  let version = 0;
  let drawnTop = '';

  async function ask(params) {
    const page = await fetch(`/?log=visits&limit=${PAGE}${params}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!Array.isArray(page?.events) || !Array.isArray(page.visitors)) {
      failed.add('the visits');
      return null;
    }
    failed.delete('the visits');
    const here = page.visitors.map((v) => {
      if (!numberOf.has(v.id)) numberOf.set(v.id, numberOf.size);
      visitors.set(numberOf.get(v.id), v);
      return numberOf.get(v.id);
    });
    const known = new Set(events.map((e) => e[0]));
    const added = page.events.filter((e) => !known.has(e[0])).map(([seq, ts, who, ...rest]) => [seq, ts, here[who] ?? -1, ...rest]);
    events = [...events, ...added].sort((a, b) => a[0] - b[0]);
    if (page.known) facts = page;
    total = page.total_events || total;
    firstTs = page.first_ts || firstTs;
    version++;
    return page;
  }

  /** The oldest loaded day has events that are not here yet, so rows start with the day after it. */
  const since = () => (before < 0 || !events.length ? 0 : new Date(events[0][1]).setHours(24, 0, 0, 0));

  /** Load one more whole day, or everything. */
  function older(isAll = false) {
    if (before < 0) return Promise.resolve();
    asking ||= (async () => {
      const had = since();
      isWanted = false;
      do {
        let page = await ask(before ? `&before_seq=${before}` : '');
        while (!page && isWanted) {
          isWanted = false;
          page = await ask('');
        }
        if (!page) break;
        before = page.has_more_before && page.events.length ? page.next_before_seq : -1;
      } while (before > 0 && (isAll || since() === had || since() > dayStart(events.at(-1)[1])));
      asking = null;
      onChange();
    })();
    return asking;
  }

  function follow() {
    if (newer || !events.length || !isVisible()) return;
    newer = (async () => {
      askedAt = performance.now();
      let page;
      do page = await ask(`&after_seq=${events.at(-1)[0]}`);
      while (page?.has_more_after && page.events.length);
      newer = null;
      onChange();
    })();
  }

  function stories(nowMs) {
    const key = `${version} ${dayStart(nowMs)} ${before < 0}`;
    if (key !== cached.key && events.length) cached = { key, stories: visitStories(events, visitors, { known: facts.known, tools: facts.tools, since: since(), nowMs }) };
    return cached.stories;
  }

  function drawTop(strip, nowMs) {
    const isEmpty = !events.length;
    head.hidden = strip.hidden = isEmpty;
    if (isEmpty) return;
    const s = visitSummary(events, visitors, nowMs);
    const now = JSON.stringify([s, isOpen]);
    if (now === drawnTop) return;
    drawnTop = now;
    const line = node('div', 'lv-today');
    line.append(node('b', '', 'Today from outside'), node('span', '', `${num(s.total)} ${s.total === 1 ? 'event' : 'events'}`));
    const bar = node('div', 'lv-bar');
    bar.setAttribute('aria-hidden', 'true');
    const legend = node('div', 'lv-legend');
    for (const [name, n] of Object.entries(s.kinds)) {
      const part = node('span', `is-${name}`);
      part.append(node('b', '', num(n)), ` ${name}`);
      legend.append(part);
      // One small mark for each event would be too many, so the bar has a hundred equal parts at most.
      const share = s.total ? Math.max(n ? 1 : 0, Math.round((100 * n) / s.total)) : 0;
      for (let i = 0; i < share; i++) bar.append(node('i', `is-${name}`));
    }
    const btn = node('button', 'ls-more', isOpen ? 'Less' : 'More');
    btn.type = 'button';
    btn.setAttribute('aria-expanded', String(isOpen));
    btn.setAttribute('aria-label', `${isOpen ? 'Less' : 'More'} about today’s visits`);
    btn.addEventListener('click', () => {
      isOpen = !isOpen;
      drawTop(strip, Date.now());
      head.querySelector('.ls-more').focus({ preventScroll: true });
    });
    legend.append(btn);
    const parts = [line, ...(s.total ? [bar] : []), legend];
    if (isOpen) {
      const box = node('div', 'ls-extra');
      for (const [h, t] of [
        ...(s.read ? [['What they read', `${cap(s.read)}.`]] : []),
        ['People', 'Browsers that behave like a person’s, and questions that someone asked ChatGPT, Claude or another AI.'],
        ['Unnamed', 'Visitors that don’t say who they are, and browsers without a person. Nearly all are programs.'],
        ['Search', 'Robots that collect pages for search engines.'],
        ['Directories', 'Lists of programs that AI agents can use.'],
        ['Training', 'Robots that collect text for AI models.'],
      ]) {
        const p = node('p');
        p.append(node('b', '', `${h}.`), ` ${t}`);
        box.append(p);
      }
      parts.push(box);
    }
    head.replaceChildren(...parts);
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    const counts = node('span', 'lv-counts');
    counts.append(node('b', '', `${num(sum(s.outside))} outside`), node('span', '', `${num(sum(s.ours))} ours`));
    strip.title = 'Events in each quarter of an hour of the last 24 hours. Blue is from outside, grey is ours.';
    strip.replaceChildren(node('span', '', '24 h'), stripSvg([[s.ours, 'is-ours'], [s.outside, 'is-out']], `${num(sum(s.outside))} events from outside and ${num(sum(s.ours))} of our own in the last 24 hours`, 22), counts);
  }

  return {
    head,
    failed,
    matches: matchesVisit,
    stories,
    drawTop,
    isWaiting: () => Boolean(asking) || before > 0,
    start() {
      if (events.length) return follow();
      isWanted = Boolean(asking);
      older();
    },
    more: () => void older(),
    all: () => older(true),
    /** An event was stored. Ask for it soon, but not more often than every few seconds. */
    changed() {
      if (timer || !events.length) return;
      timer = setTimeout(() => {
        timer = 0;
        follow();
      }, Math.max(300, askedAt + WAIT_MS - performance.now()));
    },
    summary: () => (total ? `${num(total)} events${firstTs ? ` since ${dateOf(firstTs)}` : ''}` : ''),
  };
}

/** The filter buttons of the feed. `onSearch` opens the search field of the panel. */
export function createVisitBar({ onPick, onSearch }) {
  const bar = node('div', 'lv-filter-bar');
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Filter the visits');
  const group = node('div', 'live-filters');
  const buttons = VISIT_FILTERS.map((name) => {
    const b = node('button', 'fbtn', name);
    b.type = 'button';
    b.dataset.tipKey = `visits.${name.toLowerCase()}`;
    b.addEventListener('click', () => onPick(name));
    group.append(b);
    return b;
  });
  const search = node('button', 'btn btn-xs lf-search-btn', 'Search');
  search.type = 'button';
  search.addEventListener('click', onSearch);
  bar.append(group, search);
  return {
    bar,
    search,
    show(filter) {
      for (const b of buttons) {
        b.classList.toggle('active', b.textContent === filter);
        b.setAttribute('aria-pressed', String(b.textContent === filter));
      }
    },
  };
}
