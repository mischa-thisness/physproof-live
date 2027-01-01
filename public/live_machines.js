// PhysProof Live — the machines at work, above the feed (lazy, +0 B cold boot)
// One card per running build, on Colab or on our own computers and from any room, side by side where there is room: what it
// builds, how long it has been running, one block per few files, its speed, processor, memory and traffic over the whole run,
// and the newest file. The line above the cards folds them away. Every number comes from the build's own record or from lines the feed has loaded.
//
// There is deliberately no percentage. Lake finds files while it works, so "done of found so far" sits near 99% from the
// first minute. In one recorded build it said 87% with 596 of 2,280 files compiled.

const [{ add: total, fig, fixed, MISSING }, { curveSvg, moreSign, node }] = await Promise.all([
  import(`./figures.js${new URL(import.meta.url).search}`),
  import(`./live_rows.js${new URL(import.meta.url).search}`),
]);

/** A build that ended stays in view for this long. */
export const ENDED_VISIBLE_MS = 15 * 60 * 1000;
const MAX_BLOCKS = 72;
const NICE_STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
const MAX_ENDED_ROWS = 2;
const FOLD_KEY = 'ppl_live_compute_folded';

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

const CURVE_POINTS = 60;

/**
 * One curve over the whole run: `values` are pairs of time and value. Close ones share a point, which keeps their highest
 * value (or, with `sum`, all of them together, and a time without any is 0).
 */
export function curveOf(values, startTs, endTs, { top = 0, sum = false } = {}) {
  const span = endTs - startTs;
  if (!(span > 0)) return [];
  const points = new Map();
  for (const [ts, value] of values) {
    if (!Number.isFinite(value) || !(ts >= startTs)) continue;
    const at = Math.min(CURVE_POINTS - 1, Math.floor((CURVE_POINTS * (ts - startTs)) / span));
    points.set(at, sum ? (points.get(at) || 0) + value : Math.max(points.get(at) ?? 0, value));
  }
  if (!points.size) return [];
  const limit = top || Math.max(...points.values()) || 1;
  const ats = sum ? Array.from({ length: CURVE_POINTS }, (_, i) => i) : [...points.keys()].sort((a, b) => a - b);
  return ats.map((at) => [at / (CURVE_POINTS - 1), (points.get(at) || 0) / limit]);
}

/** Rust, solvers, simulators and calculations, which finish no Lean files. Only our own computers send them, under these names. */
const hasNoFiles = (m) => /^(Rust build|Solver run|Simulated machine|Calculation): /.test(m.run.target || '');

const isLocal = (host) => /\blocal\b|workstation/i.test(`${host?.provider || ''} ${host?.machine_type || ''}`);

/** One of our own computers by the name people know it by. */
export const ownName = (host) => `${host?.runtime_tier || ''} ${host?.machine_type || ''}`.match(/legion|macbook/i)?.[0].toLowerCase().replace('legion', 'Legion').replace('macbook', 'MacBook') || 'Local';

/** Where a build runs: `Colab U2 · 8 cores`, `Legion · 24 cores`. */
export function placeOf(host) {
  const provider = String(host?.provider || '');
  const name = /colab/i.test(provider) ? 'Colab' : isLocal(host) ? ownName(host) : provider;
  return [[name, host?.compute_pool].filter(Boolean).join(' '), host?.cpu_cores ? `${host.cpu_cores} cores` : ''].filter(Boolean).join(' · ');
}

const COMPUTERS = {
  legion: 'Our own computer, a Lenovo Legion laptop, runs this build.',
  apple: 'Our own computer, a MacBook, runs this build.',
  colab: 'Google Colab, a rented computer in the cloud, runs this build.',
  '': 'The computer that runs this build.',
};

// Set by the rollovers (tooltips.js, tip_touch.js) on elements of the page. A new drawing doesn't know them and must leave them alone.
const NOT_OURS = new Set(['aria-describedby', 'data-explained', 'data-ppl-orig-title']);
const identity = (n) => `${n.nodeName} ${n.dataset?.run ?? n.dataset?.lmKey ?? n.classList?.[0] ?? ''}`;

/**
 * Gives `old` the attributes and the content of `fresh`, and keeps every element that stays. News comes several times a
 * second: if the cards were built anew each time, the rollover under the mouse would flicker and the focus would be lost.
 */
export function redraw(old, fresh) {
  for (const { name } of [...old.attributes]) if (!fresh.hasAttribute(name) && !NOT_OURS.has(name)) old.removeAttribute(name);
  for (const { name, value } of [...fresh.attributes]) {
    // While the mouse is on an element, its title is kept in a data attribute, so that the browser doesn't show it too.
    const now = old.getAttribute(name) ?? (name === 'title' ? old.getAttribute('data-ppl-orig-title') : null);
    if (now !== value) old.setAttribute(name, value);
  }
  redrawChildren(old, [...fresh.childNodes]);
}

export function redrawChildren(old, wanted) {
  let at = old.firstChild;
  const drop = () => { const gone = at; at = at.nextSibling; gone.remove(); };
  for (const want of wanted) {
    let same = at;
    while (same && identity(same) !== identity(want)) same = same.nextSibling;
    if (!same) {
      old.insertBefore(want, at);
      continue;
    }
    while (at !== same) drop();
    at = at.nextSibling;
    if (want.nodeType !== 1) { if (same.data !== want.data) same.data = want.data; } else redraw(same, want);
  }
  while (at) drop();
}

const targetsOf = (run) => String(run.target || '').replace(/\s+@\s+[0-9a-f]{7,40}$/i, '').split(' + ').filter(Boolean);
const strong = (text, cls = '') => node('b', cls, text);

/**
 * The panel itself. `render(build)` draws it from the newest build record; between records only the clocks move.
 */
export function createLiveMachines(root, d) {
  const { effectiveRunStatus, getSnapshot, notes, lookupModule, makeWhoNode, openModule, createBrandLogo, usdPerCu, onNeedRun } = d;
  const opened = new Set(); // the builds whose details are open
  const known = new Map(); // every run heard of, by id, with the room it came from
  let timer = 0;
  let endTimer = 0;
  const asked = new Set();
  let isFolded = false;
  try {
    isFolded = localStorage.getItem(FOLD_KEY) === '1';
  } catch {}

  const kindOf = (mod) => (!isOurs(mod) ? 'lib' : lookupModule(mod)?.gap ? 'gap' : 'ours');

  const cuOf = (m) => Number(m.snap?.summary?.cu_per_hr ?? m.host.cu_per_hr ?? m.run.cu_per_hr) || 0;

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

  /**
   * "failed" needs an error line, because a Colab build that was stopped or ran out of time is recorded as failed too.
   * Our own computers record the exit code itself, and there a stopped build has one from 124 on.
   * Newer entries of them say "ended", with that code if the build was stopped and without one if nobody knows its result.
   */
  const foundError = (m) => {
    const code = Number(m.snap?.summary?.exit_code ?? m.run.exit_code);
    return isLocal(m.host) && code > 0 && code < 124;
  };

  /** As recorded, once it ended: our own computers report the end 45 seconds later, in case another command follows. */
  const recordedMs = (m) => (m.running ? 0 : Number(m.snap?.summary?.elapsed_s || m.run.elapsed_s) * 1000 || 0);
  const elapsed = (m, nowMs) => recordedMs(m) || (m.running ? nowMs : m.endTs) - m.startTs;

  function statusText(m, nowMs) {
    if (m.running) return m.built > 0 || hasNoFiles(m) ? '' : 'starting'; // its clock, in green, says that it runs
    const what = m.state === 'completed' ? 'completed' : m.state === 'stopped' ? 'stopped' : m.state === 'ended' ? 'result not known' : m.state !== 'failed' ? 'no signal' : m.failed || foundError(m) ? 'failed' : 'ended early';
    return `${what} · ${clockText(elapsed(m, nowMs))} · ${agoText(nowMs - m.endTs)}`;
  }

  function tapeNode(m) {
    const { per, blocks } = buildBlocks(m.modules.map((x) => kindOf(x.module)), m.waiting);
    const bar = node('div', 'lm-tape');
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', 'The build in blocks, in the order the files finished');
    bar.dataset.tipKey = 'machines.tape';
    const front = m.running ? blocks.findLastIndex((b) => b !== 'wait') : -1;
    blocks.forEach((b, i) => bar.append(node('i', `is-${b}${i === front ? ' is-new' : ''}`)));
    return { bar, per };
  }

  function moduleLine(mod, title, note, cls) {
    const line = node('div', 'lm-file');
    const name = node('button', `lm-mod ${cls}`, title);
    name.type = 'button';
    name.title = mod;
    name.dataset.lmKey = mod; // another file is another button, because a click opens it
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
    const cu = cuOf(m);
    const usd = (elapsed(m, Date.now()) / 3600000) * cu * usdPerCu;
    add('Machine', [
      isLocal(h) ? h.runtime_tier || ownName(h) : [h.provider, h.gcp_region].filter(Boolean).join(' in '),
      h.cpu_cores ? `${h.cpu_cores} cores${Number.isFinite(cpu) ? ` at ${fig(cpu, fixed(0, '%'))}` : ''}` : '',
      h.ram_total_gb ? `${Number.isFinite(ram) ? `${fig(ram, fixed(0))} of ` : ''}${fig(h.ram_total_gb, fixed(0))} GB memory` : '',
      Number.isFinite(smp?.gpu_pct) ? `${String(h.accelerator || 'graphics card').replace(/ \(.*/, '')} at ${fig(smp.gpu_pct, fixed(0, '%'))}` : '',
      cu ? `about ${usd < 0.995 ? `${Math.max(1, Math.round(usd * 100))} cents` : `$${usd.toFixed(2)}`} so far` : '',
    ].filter(Boolean).join(', ') + '.');
    if (m.seen?.model && !makeWhoNode(m.seen.model)?.classList.contains('ev-mdl-logo')) add('Started by', `${m.seen.model}.`);
    const lib = newest(m, (mod) => !isOurs(mod));
    if (lib && newest(m, isOurs)) add('Newest dependency', `${lib}, ${libraryNote(lib)}`);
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

  /** Built, waiting, failed and so on, in one line. The most important ones come first, because a narrow card cuts the end. */
  function numbersNode(m, nowMs) {
    const nums = node('div', 'lm-nums');
    const add = (value, word, cls = '') => value && nums.append(...(nums.childNodes.length ? [' · '] : []), strong(value.toLocaleString('en-US'), cls), ` ${word}`);
    nums.append(strong(m.built.toLocaleString('en-US'), 'lm-built'), ' built');
    add(m.failed, '✖', 'is-bad');
    add(m.waiting, 'queued');
    add(m.tally?.cached, 'cached');
    add(m.tally?.warn, 'warn');
    const usd = (elapsed(m, nowMs) / 3600000) * cuOf(m) * usdPerCu;
    if (usd >= 0.005) nums.append(' · ', strong(`≈ $${usd.toFixed(2)}`));
    return nums;
  }

  const rateText = (mbs) => (mbs < 999.5 ? fixed(0, ' MB/s')(mbs) : fixed(1, ' GB/s')(mbs / 1000));

  /** Small charts over the same span of time, each with its newest value. They keep their place while they are empty. */
  function gaugesNode(m, nowMs) {
    const samples = m.snap?.samples || [];
    const last = samples.at(-1);
    const end = m.running ? nowMs : m.endTs;
    const cpu = last?.cpu_pct ?? m.run.last_cpu_pct;
    const ram = last?.ram_used_gb ?? m.run.last_ram_used_gb;
    const ramTop = Number(m.host.ram_total_gb || last?.ram_total_gb) || 0;
    const traffic = (x) => total(x?.disk_r_mbs, x?.disk_w_mbs, x?.net_rx_mbs, x?.net_tx_mbs);
    const over = (pick, how) => curveOf(samples.map((x) => [x.ts, pick(x)]), m.startTs, end, how);
    // Only from a count in the record: the list of files may be cut or still on its way.
    const rate = filesPerHour(m.tally?.built || m.run.module_count, elapsed(m, nowMs));
    const gpu = samples.findLast((x) => Number.isFinite(x.gpu_pct))?.gpu_pct; // only our own computers measure it
    const box = node('div', `lm-gauges${gpu === undefined ? '' : ' lm-has-gpu'}`);
    for (const [name, value, points, tip, label] of [
      ...(hasNoFiles(m) ? [] : [['PACE', rate ? `${rate.toLocaleString('en-US')}/h` : MISSING, curveOf(m.modules.map((x) => [x.ts, 1]), m.startTs, end, { sum: true }), 'machines.pace', 'Modules finished over the run']]),
      ['CPU', fig(cpu, fixed(0, '%')), over((x) => x.cpu_pct, { top: 100 }), 'tel.res.cpu', 'Processor use over the run'],
      ['RAM', `${fig(ram, fixed(0))}${ramTop ? `/${ramTop.toFixed(0)}` : ''} GB`, over((x) => x.ram_used_gb, { top: ramTop }), 'tel.res.ram', 'Memory over the run'],
      ...(gpu === undefined ? [] : [['GPU', fig(gpu, fixed(0, '%')), over((x) => x.gpu_pct, { top: 100 }), 'tel.res.gpu', 'Graphics card use over the run']]),
      ['I/O', fig(traffic(last), rateText), over(traffic), 'machines.io', 'Disk and network traffic over the run'],
    ]) {
      const gauge = node('div', `lm-gauge is-${name.replace('/', '').toLowerCase()}`);
      gauge.dataset.tipKey = tip;
      const words = node('div', 'lm-gauge-hdr');
      words.append(node('span', '', name), strong(value));
      gauge.append(words, curveSvg(points, label));
      box.append(gauge);
    }
    return box;
  }

  /** Our own computers name a file only once GitHub has it, so a build of drafts has no list of files. */
  const hasOnlyDrafts = (m) => m.built > 0 && Boolean(m.snap) && !m.modules.length && isLocal(m.host);

  const newest = (m, isWanted) => m.modules.findLast((x) => isWanted(x.module))?.module;

  /** The newest file of ours, or of a library while there is none. */
  function newestNode(m) {
    const mod = newest(m, isOurs);
    if (mod) {
      const { title, note } = splitDescription(lookupModule(mod)?.desc, mod);
      return moduleLine(mod, mod, [title, note].filter(Boolean).join(' · '), 'is-ours');
    }
    const lib = newest(m, () => true);
    if (lib) return moduleLine(lib, lib, libraryNote(lib), 'is-lib');
    return node('div', 'lm-file', hasOnlyDrafts(m) ? 'drafts, named once they are on GitHub' : m.built ? 'module list not loaded' : !m.running ? '0 modules built' : isLocal(m.host) ? 'no file finished yet' : 'set-up: toolchain, lake cache');
  }

  /** `full` builds have their figures in sight. The others, which ended, are one line and a tape. */
  function machineNode(m, full, nowMs) {
    const open = opened.has(m.run.run_id);
    const logo = createBrandLogo(m.host);
    Object.assign(logo.dataset, { tipTitle: placeOf(m.host), tip: COMPUTERS[logo.dataset.brand] });
    const box = node('div', `lm-row is-${m.running ? 'on' : m.state === 'failed' && m.failed ? 'bad' : 'off'}${full || open ? ' is-full' : ''}`);
    box.dataset.run = m.run.run_id;
    const head = node('button', 'lm-head');
    head.type = 'button';
    head.setAttribute('aria-expanded', String(open));
    head.dataset.lmKey = m.run.run_id;
    head.dataset.tipKey = 'machines.row';
    const targets = targetsOf(m.run);
    // The number has a place of its own, so that a narrow window cuts the name and not the number.
    const name = node('span', 'lm-name', targets[0] || 'lake build');
    head.append(logo, name, ...(targets.length > 1 ? [node('span', 'lm-plus', `+${targets.length - 1}`)] : []));
    head.append(node('span', 'lm-place', placeOf(m.host)), node('span', 'lm-state', statusText(m, nowMs)));
    if (m.running) {
      const clock = node('span', 'lm-clock', clockText(elapsed(m, nowMs)));
      clock.dataset.start = m.startTs;
      head.append(clock);
    }
    const who = makeWhoNode(m.seen?.model || '');
    if (who?.classList.contains('ev-mdl-logo')) head.append(who); // a name is in the details, in full
    head.append(moreSign(open));
    head.addEventListener('click', () => {
      if (!opened.delete(m.run.run_id)) opened.add(m.run.run_id);
      draw();
    });
    box.append(head);
    let per = 1;
    // Also before the list of files is loaded, so that the row doesn't grow when it comes.
    if (m.built && !hasOnlyDrafts(m)) {
      const tape = tapeNode(m);
      per = tape.per;
      box.append(tape.bar);
    }
    if ((full || open) && hasNoFiles(m)) box.append(gaugesNode(m, nowMs));
    else if (full || open) box.append(numbersNode(m, nowMs), gaugesNode(m, nowMs), newestNode(m));
    if (open) box.append(moreNode(m, per));
    return box;
  }

  /** What each computer does, in a few words: `Legion ×5 CPU 84% · Colab U2 CPU 97%`. */
  function placesText(running) {
    const places = new Map();
    for (const m of running) {
      const name = placeOf(m.host).split(' · ')[0] || 'unnamed machine';
      const p = places.get(name) || { runs: 0, ts: 0 };
      places.set(name, p);
      p.runs++;
      // Every build measures the whole computer, so the newest value stands for all of them.
      const last = m.snap?.samples?.at(-1);
      for (const [ts, cpu] of [[m.run.updated_at || 0, m.run.last_cpu_pct], [last?.ts || 0, last?.cpu_pct]]) if (Number.isFinite(cpu) && ts >= p.ts) Object.assign(p, { ts, cpu });
    }
    return [...places].map(([name, p]) => `${name}${p.runs > 1 ? ` ×${p.runs}` : ''}${p.cpu === undefined ? '' : ` CPU ${fig(p.cpu, fixed(0, '%'))}`}`).join(' · ');
  }

  /** The line above the cards. It folds them away, and then it says the most important things by itself. */
  function fleetNode(list, running, nowMs) {
    const line = node('button', 'lm-fleet');
    line.type = 'button';
    line.dataset.lmKey = 'fleet';
    line.setAttribute('aria-expanded', String(!isFolded));
    line.title = isFolded ? 'Show the graphs and figures of each build' : 'Fold the graphs and figures into this line. This browser remembers it.';
    line.addEventListener('click', () => {
      isFolded = !isFolded;
      try {
        localStorage.setItem(FOLD_KEY, isFolded ? '1' : '0');
      } catch {} // then it holds until the page is closed
      draw();
    });
    const sum = node('span', 'lm-sum');
    if (running.length) {
      const files = running.reduce((n, m) => n + m.built, 0);
      const bad = running.reduce((n, m) => n + m.failed, 0);
      sum.append(strong(`${running.length} run${running.length > 1 ? 's' : ''}`), isFolded ? ` · ${placesText(running)}` : '', ` · Σ ${files.toLocaleString('en-US')} built`);
      if (isFolded && bad) sum.append(' · ', strong(`${bad} ✖`, 'is-bad'));
      // Only when the file list of every machine is loaded, or the count would be too low.
      if (running.every((m) => m.snap?.modules?.length)) {
        const twice = compiledTwice(running.map((m) => m.snap));
        if (twice) sum.append(` · ${twice.toLocaleString('en-US')} in > 1 run`);
      }
    } else sum.append(strong('0 runs'), isFolded ? ` · last: ${targetsOf(list[0].run)[0] || 'lake build'} · ${statusText(list[0], nowMs)}` : ' at work');
    const cu = running.reduce((n, m) => n + cuOf(m), 0);
    line.append(sum);
    if (cu) line.append(node('span', 'lm-cost', `≈ $${(cu * usdPerCu).toFixed(2)}/h`));
    line.append(node('span', 'lm-fold', isFolded ? 'graphs' : 'fold'), moreSign(!isFolded));
    return line;
  }

  function tick() {
    const nowMs = Date.now();
    for (const c of root.querySelectorAll('.lm-clock')) c.textContent = clockText(nowMs - c.dataset.start);
  }

  function draw() {
    const nowMs = Date.now();
    const focusKey = root.contains(document.activeElement) ? document.activeElement.dataset.lmKey : '';
    clearTimeout(endTimer);
    const list = pickRuns(known.values(), effectiveRunStatus, nowMs).map((r) => describe(r, nowMs));
    root.hidden = !list.length;
    if (!list.length) {
      root.replaceChildren();
      clearInterval(timer);
      timer = 0;
      return;
    }
    const running = list.filter((m) => m.running);
    // Every build at work shows its figures. When none is, the newest one that ended does.
    const isFull = (m) => m.running || (!running.length && m === list[0]);
    for (const m of list) {
      const id = m.run.run_id;
      if (isFolded || m.snap || asked.has(id) || !(isFull(m) || opened.has(id))) continue;
      asked.add(id);
      onNeedRun(id, m.run.room);
    }
    root.dataset.cards = String(isFolded ? 0 : list.filter((m) => isFull(m) || opened.has(m.run.run_id)).length);
    redrawChildren(root, [fleetNode(list, running, nowMs), ...(isFolded ? [] : list.map((m) => machineNode(m, isFull(m), nowMs)))]);
    if (focusKey && !root.contains(document.activeElement)) root.querySelector(`[data-lm-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
    if (running.length && !timer) timer = setInterval(tick, 1000);
    if (!running.length && timer) {
      clearInterval(timer);
      timer = 0;
    }
    // Without news a row must still turn to "no signal", age and leave.
    endTimer = setTimeout(draw, 60000);
  }

  return {
    /** `room` is where the build was announced: there the page asks for its files. */
    render(build, room = 'main') {
      for (const r of [...(build?.recent_runs || []), build]) {
        const prev = r?.run_id && known.get(r.run_id);
        if (r?.run_id && (!prev || (r.updated_at || 0) >= (prev.updated_at || 0))) known.set(r.run_id, { ...prev, ...r, room: prev?.room || room });
      }
      draw();
    },
    /** Whether this build has a row here as one at work, so that the feed below does not repeat it. */
    shows: (runId) => effectiveRunStatus(known.get(runId)) === 'running',
    /** The model behind each build at work, or '' where no line of the build names one. */
    builders: () => [...known.values()].filter((r) => effectiveRunStatus(r) === 'running').map((r) => notes.get(r.run_id)?.model || ''),
  };
}

const PULSE_MS = 30000;

/** Which rooms have something going on, also those the page isn't connected to. Asks only while the panel is open. */
export function createRoomPulse({ rooms, isSessionLive, isWatching, onChange, onBuild = () => {} }) {
  let sessions = {};
  let visitors = 0;
  let askedAt = 0;
  let timer = 0;
  const load = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  async function ask() {
    askedAt = Date.now();
    const [status, summary] = await Promise.all([load('/?log=status'), load('/?log=telemetry-summary')]);
    if (status?.rooms) sessions = Object.fromEntries(Object.entries(status.rooms).map(([id, r]) => [id, r?.status || null]));
    for (const [id, r] of Object.entries(status?.rooms || {})) if (id !== 'main' && r?.build) onBuild(r.build, id);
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
