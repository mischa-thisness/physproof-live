// PhysProof Live — the machines at work, above the feed (lazy, +0 B cold boot)
// One row per running build: what it builds, how long it has been running, and one block per few files. The open row also
// says what the newest files are about. Every number comes from the build's own record or from lines the feed has loaded.
//
// There is deliberately no percentage. Lake finds files while it works, so "done of found so far" sits near 99% from the
// first minute. In one recorded build it said 87% with 596 of 2,280 files compiled.

const { fig, fixed } = await import(`./figures.js${new URL(import.meta.url).search}`);

/** A build that ended stays in view for this long. */
export const ENDED_VISIBLE_MS = 15 * 60 * 1000;
const MAX_BLOCKS = 72;
const NICE_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
const MAX_ENDED_ROWS = 2;

const LAKE_LINE_RE = /^(\S)\s*\[(\d+)\/(\d+)\]\s+\w+\s+([A-Za-z0-9_.'-]+)/;

const LIBRARIES = {
  OAI: 'openai-math',
  OAIMath: 'openai-math',
  TauCeti: 'TauCeti',
  EllipticPdes: 'elliptic-pde',
  QuantumInfo: 'quantum information',
  Mathlib: 'Mathlib',
  Batteries: 'Batteries',
  Cache: 'the Mathlib download tool',
};

const TARGETS = {
  PhysProof: 'The whole library',
  'PhysProof.All': 'The whole library',
  'PhysProof.Validation.RootGates': 'The final check',
  OAIMath: 'The openai-math library',
};

export const isOurs = (mod) => /^PhysProof/.test(String(mod || ''));

/** `NormedAtlasSpecialUnitary` -> `Normed Atlas Special Unitary` */
export function plainName(mod) {
  const leaf = String(mod || '').split('.').pop() || '';
  return leaf
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim();
}

/** The first target, and how many more there are: a column holds one name, the title has them all. */
export const shortRef = (ref) => { const all = String(ref || '').split(' + '); return all.length > 1 ? `${all[0]} +${all.length - 1}` : all[0]; };

/** What a build makes, in words: `The whole library`, `The final check and 1 more`. */
export function targetName(target) {
  const all = String(target || '').replace(/\s+@\s+[0-9a-f]{7,40}$/i, '').split(/\s*[+,]\s*|\s+/).filter(Boolean);
  if (!all.length) return 'A build';
  if (!all.every((t) => /^[A-Za-z_][\w.'-]*$/.test(t))) return String(target).trim();
  const first = TARGETS[all[0]] || plainName(all[0]);
  return all.length > 1 ? `${first} and ${all.length - 1} more` : first;
}

/** The catalogue describes a file as `Title — one sentence`. */
export function splitDescription(desc, mod) {
  const text = String(desc || '').replace(/`/g, '').trim();
  const cut = text.indexOf(' — ');
  return cut > 0 ? { title: text.slice(0, cut), note: text.slice(cut + 3) } : { title: plainName(mod), note: text };
}

/** Which library a file comes from and what part of it: `openai-math, number theory`. */
export function libraryNote(mod) {
  const parts = String(mod || '').split('.');
  const lib = LIBRARIES[parts[0]] || plainName(parts[0]);
  const area = parts.length > 2 ? plainName(parts[1]).toLowerCase() : '';
  return area ? `${lib}, ${area}` : lib;
}

/** How many files one block stands for, so that the bar never needs more than MAX_BLOCKS. */
export function filesPerBlock(total) {
  return NICE_STEPS.find((n) => total / n <= MAX_BLOCKS) || Math.ceil(total / MAX_BLOCKS);
}

/** The blocks of one build in the order its files finished: ours, library, gap or waiting. */
export function buildBlocks(kinds, waiting = 0) {
  const total = kinds.length + waiting;
  const per = filesPerBlock(total);
  const out = [];
  for (let i = 0; i < total; i += per) {
    const part = kinds.slice(i, i + per);
    const ours = part.filter((k) => k !== 'lib').length;
    out.push(!part.length ? 'wait' : part.includes('gap') ? 'gap' : ours * 2 >= part.length ? 'ours' : 'lib');
  }
  return { per, blocks: out };
}

/** `52m 07s`, `1h 04m` */
export function clockText(ms) {
  const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`;
  return s >= 60 ? `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`;
}

function agoText(ms) {
  const min = Math.floor(Math.max(0, ms) / 60000);
  return min < 1 ? 'just now' : min < 60 ? `${min} min ago` : `${Math.floor(min / 60)} h ago`;
}

/** Files an hour, over the time that really passed. Undefined for the first minute, which is only set-up. */
export function filesPerHour(built, elapsedMs) {
  if (!(built > 0) || !(elapsedMs >= 60000)) return undefined;
  const rate = built / (elapsedMs / 3600000);
  return rate >= 100 ? Math.round(rate / 10) * 10 : Math.round(rate);
}

/** Files that more than one of these builds compiled. */
export function compiledTwice(runs) {
  const seen = new Map();
  for (const run of runs) {
    for (const mod of new Set((run.modules || []).map((m) => m.module))) seen.set(mod, (seen.get(mod) || 0) + 1);
  }
  let twice = 0;
  for (const n of seen.values()) if (n > 1) twice++;
  return twice;
}

/** Lines of a build the feed has loaded: how many files are waiting, which failed, and who started it. */
export function createLineNotes() {
  const runs = new Map();
  return {
    note(ev) {
      const id = ev?.run_id;
      if (!id) return;
      let r = runs.get(id);
      if (!r) runs.set(id, (r = { seq: 0, waiting: 0, failed: new Set(), failedAt: 0, model: '' }));
      if (ev.model && !r.model) r.model = ev.model;
      const m = LAKE_LINE_RE.exec(ev.text || '');
      if (!m) return;
      if (m[1] === '✖') {
        r.failed.add(m[4]);
        r.failedAt = Math.min(ev.ts || 0, r.failedAt || Infinity);
      }
      if ((Number(ev.seq) || 0) >= r.seq) {
        r.seq = Number(ev.seq) || 0;
        r.waiting = Math.max(0, Number(m[3]) - Number(m[2]));
      }
    },
    get: (id) => runs.get(id) || null,
  };
}

/** Builds to show: all running ones in start order, then the newest that ended a short while ago. */
export function pickRuns(runs, effectiveRunStatus, nowMs) {
  const running = [];
  const ended = [];
  for (const r of runs) {
    if (effectiveRunStatus(r) === 'running') running.push(r);
    else if (nowMs - Math.max(r.finished_at || 0, r.updated_at || 0) <= ENDED_VISIBLE_MS) ended.push(r);
  }
  running.sort((a, b) => (a.started_at || 0) - (b.started_at || 0));
  ended.sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
  return [...running, ...ended.slice(0, MAX_ENDED_ROWS)];
}

function node(tag, cls = '', text = '') {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

const targetsOf = (run) => String(run.target || '').replace(/\s+@\s+[0-9a-f]{7,40}$/i, '').split(' + ').filter(Boolean);
const strong = (text, cls = '') => node('b', cls, text);

/**
 * The panel itself. `render(build)` draws it from the newest build record; between records only the clocks move.
 */
export function createLiveMachines(root, d) {
  const { effectiveRunStatus, getSnapshot, notes, lookupModule, makeWhoNode, openModule, createBrandLogo, usdPerCu, onNeedRun } = d;
  let picked = null; // null: Claude's choice, '': all closed
  let moreOpen = false;
  const known = new Map(); // every run heard of, by id
  let clocks = [];
  let timer = 0;
  let endTimer = 0;
  const asked = new Set();

  const kindOf = (mod) => (!isOurs(mod) ? 'lib' : lookupModule(mod)?.gap ? 'gap' : 'ours');

  function describe(run, nowMs) {
    const snap = getSnapshot(run.run_id);
    const modules = snap?.modules || run.modules || [];
    const seen = notes.get(run.run_id);
    const state = effectiveRunStatus(run);
    const running = state === 'running';
    const endTs = run.finished_at || run.updated_at || nowMs;
    const tally = run.tally || snap?.tally;
    const built = Math.max(Number(tally?.built) || 0, modules.length);
    return {
      run, snap, modules, state, running, endTs, tally, built, seen,
      host: snap?.host || run.host || run,
      startTs: Number(run.started_at) || endTs,
      waiting: running ? seen?.waiting || 0 : 0,
      failed: seen?.failed.size || 0,
    };
  }

  const elapsed = (m, nowMs) => (m.running ? nowMs : m.endTs) - m.startTs;

  function statusText(m, nowMs) {
    if (m.running) return m.built > 0 ? 'running' : 'starting';
    // "failed" only with an error line in hand: a build that was stopped or ran out of time is recorded as failed too.
    const what = m.state === 'completed' ? 'completed' : m.state !== 'failed' ? 'no signal' : m.failed ? 'failed' : 'ended early';
    return `${what} · ${clockText(elapsed(m, nowMs))} · ${agoText(nowMs - m.endTs)}`;
  }

  function tapeNode(m) {
    const { per, blocks } = buildBlocks(m.modules.map((x) => kindOf(x.module)), m.waiting);
    const bar = node('div', 'lm-tape');
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', 'The build in blocks, in the order the files finished');
    bar.dataset.tipKey = 'machines.tape';
    for (const b of blocks) bar.append(node('i', `is-${b}`));
    return { bar, per };
  }

  function moduleLine(mod, title, note, cls) {
    const line = node('div', 'lm-file');
    const name = node('button', `lm-mod ${cls}`, title);
    name.type = 'button';
    name.title = mod;
    name.addEventListener('click', () => openModule(mod));
    line.append(name, note ? ` ${note}` : '');
    return line;
  }

  function moreNode(m, per) {
    const box = node('div', 'lm-more');
    const add = (head, ...rest) => {
      const p = node('p');
      p.append(strong(`${head}. `), ...rest);
      box.append(p);
    };
    const targets = targetsOf(m.run);
    if (targets.length > 1) add('Targets', targets.join(', '));
    const h = m.host;
    const smp = m.snap?.samples?.at(-1);
    const cpu = smp?.cpu_pct ?? m.run.last_cpu_pct;
    const ram = smp?.ram_used_gb ?? m.run.last_ram_used_gb;
    const cu = Number(m.snap?.summary?.cu_per_hr ?? h.cu_per_hr ?? m.run.cu_per_hr) || 0;
    const usd = (elapsed(m, Date.now()) / 3600000) * cu * usdPerCu;
    add('Machine', [
      [h.provider, h.gcp_region].filter(Boolean).join(' in '),
      h.cpu_cores ? `${h.cpu_cores} cores${Number.isFinite(cpu) ? ` at ${fig(cpu, fixed(0, '%'))}` : ''}` : '',
      h.ram_total_gb ? `${Number.isFinite(ram) ? `${fig(ram, fixed(0))} of ` : ''}${fig(h.ram_total_gb, fixed(0))} GB memory` : '',
      cu ? `about ${usd < 0.995 ? `${Math.max(1, Math.round(usd * 100))} cents` : `$${usd.toFixed(2)}`} so far` : '',
    ].filter(Boolean).join(', ') + '.');
    if (m.seen?.model && !makeWhoNode(m.seen.model)?.classList.contains('ev-mdl-logo')) add('Started by', `${m.seen.model}.`);
    if (m.modules.length) {
      const legend = [`1 block = ${per === 1 ? '1 module' : `${per} modules`}, by finish time`];
      for (const [cls, word] of [['is-ours', 'PhysProof'], ['is-lib', 'dependency'], ['is-gap', 'sorry'], ['', 'queued']]) legend.push(' · ', node('span', cls, word));
      add('Tape', ...legend);
      const gaps = m.modules.filter((x) => kindOf(x.module) === 'gap').map((x) => x.module);
      if (gaps.length) add(`sorry ×${gaps.length}`, gaps.join(', '));
      const slow = [...m.modules].sort((a, b) => b.elapsed_ms - a.elapsed_ms).slice(0, 3).filter((x) => x.elapsed_ms >= 1000);
      if (slow.length) add('max elapsed', slow.map((x) => `${x.module} ${clockText(x.elapsed_ms)}`).join(' · '));
    }
    if (m.tally?.warn > 0) add('Warnings', m.tally.warn.toLocaleString('en-US'));
    return box;
  }

  function detailNodes(m, per, nowMs) {
    const out = [];
    const nums = node('div', 'lm-nums');
    const add = (value, word, cls = '') => nums.append(...(nums.childNodes.length ? [' · '] : []), strong(value, cls), ` ${word}`);
    add(m.built.toLocaleString('en-US'), 'built');
    if (m.waiting) add(m.waiting.toLocaleString('en-US'), 'queued');
    if (m.failed) add(m.failed.toLocaleString('en-US'), '✖', 'is-bad');
    const rate = filesPerHour(m.built, elapsed(m, nowMs));
    if (rate) add(rate.toLocaleString('en-US'), 'modules/h');
    out.push(nums);

    const ours = m.modules.findLast((x) => isOurs(x.module));
    const lib = m.modules.findLast((x) => !isOurs(x.module));
    const rows = [];
    if (ours) {
      const { title, note } = splitDescription(lookupModule(ours.module)?.desc, ours.module);
      rows.push(moduleLine(ours.module, ours.module, [title, note].filter(Boolean).join(' · '), 'is-ours'));
    }
    if (lib) rows.push(moduleLine(lib.module, lib.module, libraryNote(lib.module), 'is-lib'));
    if (!rows.length) rows.push(node('div', 'lm-file', m.built ? 'module list not loaded' : m.running ? 'set-up: toolchain, lake cache' : '0 modules built'));
    rows[0].classList.toggle('is-two', Boolean(ours));
    const more = node('button', 'lm-link', moreOpen ? 'Less' : 'More');
    more.type = 'button';
    more.setAttribute('aria-expanded', String(moreOpen));
    more.dataset.lmKey = 'more';
    more.addEventListener('click', () => {
      moreOpen = !moreOpen;
      draw();
    });
    const tail = node('div', 'lm-tail');
    tail.append(rows.pop(), more);
    out.push(...rows, tail);
    if (moreOpen) out.push(moreNode(m, per));
    return out;
  }

  function machineNode(m, open, nowMs) {
    const box = node('div', `lm-row is-${m.running ? 'on' : m.state === 'failed' && m.failed ? 'bad' : 'off'}`);
    const head = node('button', 'lm-head');
    head.type = 'button';
    head.setAttribute('aria-expanded', String(open));
    head.dataset.lmKey = m.run.run_id;
    head.dataset.tipKey = 'machines.row';
    const targets = targetsOf(m.run);
    // The number has a place of its own, so that a narrow window cuts the name and not the number.
    const name = node('span', 'lm-name', targets[0] || 'lake build');
    head.append(createBrandLogo(m.host), name, ...(targets.length > 1 ? [node('span', 'lm-plus', `+${targets.length - 1}`)] : []), node('span', 'lm-state', statusText(m, nowMs)));
    if (m.running) {
      const clock = node('span', 'lm-clock', clockText(elapsed(m, nowMs)));
      clocks.push({ clock, startTs: m.startTs });
      head.append(clock);
    }
    const who = makeWhoNode(m.seen?.model || '');
    if (who?.classList.contains('ev-mdl-logo')) head.append(who); // a name is under "More", in full
    head.addEventListener('click', () => {
      picked = open ? '' : m.run.run_id;
      if (!open) onNeedRun(m.run.run_id);
      draw();
    });
    box.append(head);
    let per = 1;
    // Also before the list of files is loaded, so that the row doesn't grow when it comes.
    if (m.built) {
      const tape = tapeNode(m);
      per = tape.per;
      box.append(tape.bar);
    }
    if (open) box.append(...detailNodes(m, per, nowMs));
    return box;
  }

  function fleetNode(running) {
    const files = running.reduce((n, m) => n + m.built, 0);
    const line = node('div', 'lm-fleet');
    const left = node('span');
    left.append(strong(`${running.length} runs`), ` · Σ ${files.toLocaleString('en-US')} built`);
    // Only when the file list of every machine is loaded, or the count would be too low.
    if (running.every((m) => m.snap?.modules?.length)) {
      const twice = compiledTwice(running.map((m) => m.snap));
      if (twice) left.append(` · ${twice.toLocaleString('en-US')} in > 1 run`);
    }
    const cu = running.reduce((n, m) => n + (Number(m.host.cu_per_hr ?? m.run.cu_per_hr) || 0), 0);
    line.append(left);
    if (cu) line.append(node('span', '', `≈ $${(cu * usdPerCu).toFixed(2)}/h`));
    return line;
  }

  function tick() {
    const nowMs = Date.now();
    for (const c of clocks) c.clock.textContent = clockText(nowMs - c.startTs);
  }

  function draw() {
    const nowMs = Date.now();
    const focusKey = root.contains(document.activeElement) ? document.activeElement.dataset.lmKey : '';
    clearTimeout(endTimer);
    clocks = [];
    const list = pickRuns(known.values(), effectiveRunStatus, nowMs).map((r) => describe(r, nowMs));
    root.hidden = !list.length;
    if (!list.length) {
      root.replaceChildren();
      clearInterval(timer);
      timer = 0;
      return;
    }
    const running = list.filter((m) => m.running);
    if (running.length > 1) {
      for (const m of running) {
        if (m.snap || asked.has(m.run.run_id)) continue;
        asked.add(m.run.run_id);
        onNeedRun(m.run.run_id);
      }
    }
    const openId = picked ?? (running[0] || list[0]).run.run_id;
    root.replaceChildren(
      ...(running.length > 1 ? [fleetNode(running)] : []),
      ...list.map((m) => machineNode(m, m.run.run_id === openId, nowMs)),
    );
    if (focusKey) root.querySelector(`[data-lm-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
    if (running.length && !timer) timer = setInterval(tick, 1000);
    if (!running.length && timer) {
      clearInterval(timer);
      timer = 0;
    }
    // Without news a row must still turn to "no signal", age and leave.
    endTimer = setTimeout(draw, 60000);
  }

  return {
    render(build) {
      for (const r of [...(build?.recent_runs || []), build]) {
        const prev = r?.run_id && known.get(r.run_id);
        if (r?.run_id && (!prev || (r.updated_at || 0) >= (prev.updated_at || 0))) known.set(r.run_id, { ...prev, ...r });
      }
      draw();
    },
    /** Whether this build has a row here as one at work, so that the feed below does not repeat it. */
    shows: (runId) => effectiveRunStatus(known.get(runId)) === 'running',
  };
}

const PULSE_MS = 30000;

/** Which rooms have something going on, also those the page isn't connected to. Asks only while the panel is open. */
export function createRoomPulse({ rooms, isSessionLive, isWatching, onChange }) {
  let sessions = {};
  let visitors = 0;
  let askedAt = 0;
  let timer = 0;
  const load = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  async function ask() {
    askedAt = Date.now();
    const [status, summary] = await Promise.all([load('/?log=status'), load('/?log=telemetry-summary')]);
    if (status?.rooms) sessions = Object.fromEntries(Object.entries(status.rooms).map(([id, r]) => [id, r?.status || null]));
    visitors = Number(summary?.totals?.active_sessions) || 0;
    onChange();
  }

  function refresh() {
    if (!isWatching()) {
      clearInterval(timer);
      timer = 0;
      return;
    }
    if (!timer) timer = setInterval(refresh, PULSE_MS);
    if (Date.now() - askedAt >= PULSE_MS - 1000) ask();
  }

  return {
    refresh,
    isLive(room) {
      if (room === 'telemetry') return visitors > 1; // more than the person looking at this page
      return isSessionLive(rooms[room]?.ch.session) || isSessionLive(sessions[room]);
    },
  };
}
