// The numbers of a running job, read from the live feed: the history first, then the socket. Loaded only by a page that shows a job.
// A job writes lines `[WATCH|job|kind] {…}` (scripts/watch_line.py). They need no release: the page reads them where the feed keeps them.
// Whatever a line says is a number of an unfinished run. Nothing here decides or shows whether a pass mark was met.

const ROOM = 'lab';
const LINE = /^\[WATCH\|([a-z]+)\|(tick|state|end)\] (\{.*\})$/;
const RUN = /^[a-z0-9][a-z0-9-]{2,47}$/;
const MAX_LINE = 3502;
const PAGES = 8; // of up to 5,000 events each, backwards from now
const KEEP = 400; // ticks per run
const isNumber = (x) => typeof x === 'number' && Number.isFinite(x);
const isText = (x) => typeof x === 'string' && x.length <= 120;

/** One good line as `{ job, kind, run, n, t, plan, part, done, of, num, series, note, status }`, else null. Never throws. */
export function parseWatch(text) {
  const m = typeof text === 'string' && text.length <= MAX_LINE ? LINE.exec(text.trim()) : null;
  if (!m) return null;
  let d;
  try {
    d = JSON.parse(m[3]);
  } catch {
    return null;
  }
  if (d?.v !== 1 || !RUN.test(d.run) || ![d.n, d.t, d.done, d.of].every(isNumber) || !isText(d.part) || !/^[0-9a-f]{7,40}$/.test(d.plan)) return null;
  const num = Object.fromEntries(Object.entries(d.num || {}).filter(([, x]) => isNumber(x) || isText(x)).slice(0, 24));
  const rows = (x) => Array.isArray(x) && x.length <= 64 && x.every((r) => Array.isArray(r) && r.length && r.every(isNumber));
  const series = Object.fromEntries(Object.entries(d.series || {}).filter(([, x]) => rows(x)).slice(0, 8));
  return { job: m[1], kind: m[2], run: d.run, n: d.n, t: d.t, plan: d.plan, part: d.part, done: d.done, of: d.of, num, series, note: isText(d.note) ? d.note : '', status: m[2] === 'end' ? String(d.status).slice(0, 12) : '' };
}

/** Everything known about the runs of one job. Lines may come twice and in any order. */
export function createRuns() {
  const runs = new Map();
  return {
    add(line) {
      if (!line) return false;
      let r = runs.get(line.run);
      if (!r) runs.set(line.run, (r = { run: line.run, plan: line.plan, seen: new Set(), ticks: [], state: null, end: null, last: null }));
      if (r.seen.has(line.n)) return false;
      r.seen.add(line.n);
      if (line.kind === 'state' && !(r.state?.n > line.n)) r.state = line;
      if (line.kind === 'end') r.end = line;
      if (line.kind === 'tick') {
        r.ticks.push(line);
        r.ticks.sort((a, b) => a.n - b.n);
        if (r.ticks.length > KEEP) r.ticks.shift();
      }
      if (!(r.last?.n > line.n)) r.last = line;
      return true;
    },
    /** Newest first. */
    list: () => [...runs.values()].sort((a, b) => b.last.t - a.last.t),
  };
}

/** What a page may say about a run. A run that has been silent for ten minutes is called silent, not finished. */
export function standing(run, now = Date.now() / 1000) {
  if (run.end) return run.end.status === 'done' ? 'RUN ENDED · NOT JUDGED HERE' : run.end.status === 'failed' ? 'RUN FAILED' : 'RUN STOPPED';
  return now - run.last.t > 600 ? 'NO SIGNAL FOR 10 MINUTES' : 'RUNNING · UNFINISHED';
}

/** The lines of a job that the feed already holds. */
export async function loadWatch(job, runs, { fetchImpl = fetch, pages = PAGES } = {}) {
  let before = '';
  for (let page = 0; page < pages; page++) {
    const answer = await fetchImpl(`/?log=live&room=${ROOM}&format=json&limit=2000&module=watch:${job}${before}`, { cache: 'no-store' });
    if (!answer.ok) throw new Error(`the feed answered ${answer.status}`);
    const data = await answer.json();
    for (const ev of data.events || []) {
      const line = parseWatch(ev?.text);
      if (line?.job === job) runs.add(line);
    }
    if (!data.has_more_before || !(data.next_before_seq > 0)) break;
    before = `&before_seq=${data.next_before_seq}`;
  }
  return runs;
}

/** Follows a job. Calls `onChange(runs)` after the history and after every new line. Returns a function that ends it. */
export function followWatch(job, onChange, { runs = createRuns(), onLink = () => {}, Socket = globalThis.WebSocket, fetchImpl = globalThis.fetch?.bind(globalThis), doc = globalThis.document, place = globalThis.location } = {}) {
  let socket = null, timer = 0, wait = 2000, over = false;
  const history = () => loadWatch(job, runs, { fetchImpl }).then(() => !over && onChange(runs), () => !over && onLink('the history could not be read'));
  const close = () => { const old = socket; socket = null; clearTimeout(timer); try { old?.close(); } catch { /* it was closed already */ } };
  const open = () => {
    if (over || socket || doc?.hidden || !Socket) return;
    const mine = (socket = new Socket(`${place.protocol === 'https:' ? 'wss:' : 'ws:'}//${place.host}/?ch=live&room=${ROOM}`));
    mine.addEventListener('open', () => { if (socket === mine) { wait = 2000; onLink('connected'); } });
    mine.addEventListener('message', (ev) => {
      if (socket !== mine) return;
      let message;
      try { message = JSON.parse(String(ev.data)); } catch { return; } // "pong"
      const fresh = (message?.events || []).map((e) => parseWatch(e?.text)).filter((line) => line?.job === job && runs.add(line));
      if (fresh.length) onChange(runs);
    });
    mine.addEventListener('close', () => {
      if (socket !== mine) return;
      socket = null;
      onLink('connecting again');
      if (!over) timer = setTimeout(() => { history(); open(); }, wait + Math.random() * 500);
      wait = Math.min(60_000, wait * 2);
    });
    mine.addEventListener('error', () => mine.close());
  };
  const seen = () => { if (doc.hidden) close(); else { history(); open(); } };
  doc?.addEventListener?.('visibilitychange', seen);
  history();
  open();
  return () => { over = true; doc?.removeEventListener?.('visibilitychange', seen); close(); };
}
