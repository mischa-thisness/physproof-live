// The six stages of the ENGINE page: propose, refute, prove, audit, attack, admit. Loaded on demand by engine_ui.js.
// Each stage has one small drawing and one number in the strip, and a detailed view below it. Every figure comes from
// a file (engine.bin, its node files, forge-status.json, bench-v1.json, chronicle.json) or is computed in this browser.
// No inline styles, no innerHTML (strict CSP). Positions in drawings are SVG attributes, colours are classes.

const SVG = 'http://www.w3.org/2000/svg';
const ASSETS = (() => { try { return new URL(import.meta.url).search; } catch { return ''; } })();

// ── Elements ──
function put(e, attrs, kids) {
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'on') for (const [type, fn] of Object.entries(v)) e.addEventListener(type, fn);
    else if (k === 'tip') e.dataset.tipKey = v;
    else if (k === 'live') e.dataset.tipLive = v;
    else if (k === 'class' && e.namespaceURI !== SVG) e.className = v;
    else if (k === 'value' || k === 'readOnly' || k === 'hidden') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter((x) => x != null && x !== false).map((x) => (typeof x === 'number' ? String(x) : x)));
  return e;
}
export const h = (tag, attrs, ...kids) => put(document.createElement(tag), attrs, kids);
const s = (tag, attrs, ...kids) => put(document.createElementNS(SVG, tag), attrs, kids);
const btn = (label, click, attrs = {}) => h('button', { type: 'button', class: 'btn', ...attrs, on: { click } }, label);
/** A heading that explains itself on hover or focus, with a short note at its right. */
const frame = (title, note, tip, ...kids) => h('div', { class: 'eg-pn' }, h('h3', null, h('span', tip ? { tip, tabindex: 0 } : null, title), note != null && h('small', null, note)), ...kids);
const soft = (t) => t.split(/(?<=_)/).flatMap((x, i) => (i ? [h('wbr'), x] : [x])); // names may wrap after _
const bar = (share, tone = '') => s('svg', { class: 'eg-bar', 'aria-hidden': 'true' }, s('rect', { width: `${(100 * share).toFixed(1)}%`, height: '100%', class: tone }));

// ── Numbers and days ──
export const nf = (n) => Number(n).toLocaleString('en-US');
const minus = (t) => String(t).replace('-', '−');
const DAY = 86_400_000;
const dayFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const day = (t) => dayFmt.format(new Date(t));
const dayOf = (t) => new Date(t).toISOString().slice(0, 10);
const many = (n, one, more = `${one}s`) => `${nf(n)} ${n === 1 ? one : more}`;

// ── The search trees ──
/** What a node of the search is, by the words that its summary begins with. */
export function nodeKind(summary) {
  if (/^root/.test(summary)) return 'root';
  if (/^neg/.test(summary)) return 'neg';
  if (/^(?:class_c|classC|uv:|u2_l4|oed-class-c)/.test(summary)) return 'num';
  if (/^(?:cert|e4:|oed-promote|exp2-cic0|classA)/.test(summary)) return 'cert';
  return 'run';
}
/** The nodes of one tree from top to bottom, each with its depth and the lines to its left. */
export function treeOrder(nodes) {
  const kids = new Map(), out = [];
  for (const n of nodes) { const p = n.isRoot ? 'root' : n.parentNodeId; kids.set(p, [...(kids.get(p) || []), n]); }
  (function walk(p, depth, lines) {
    (kids.get(p) || []).forEach((n, i, all) => {
      const last = i === all.length - 1;
      out.push({ ...n, kind: nodeKind(n.summary), depth, lines, last });
      if (n.nodeId !== p) walk(n.nodeId, depth + 1, depth ? [...lines, !last] : []);
    });
  })('root', 0, []);
  return out;
}
const EPOCHS = { 1: 'UV COMPLETIONS', 2: 'METAL + CONTROL', 3: 'CO-ANCHORS', 4: 'WITNESSES + REMEASUREMENT' };
const KINDS = [['cert', 'kernel-checked'], ['num', 'numerical, class C'], ['neg', 'refuted or killed'], ['run', 'tool run']];
const unitOf = (n) => (/^uv:|^cert2/.test(n.summary) ? ' = ln B₁₀' : /rho=/.test(n.summary) ? ' = ρ, contraction per step' : n.kind !== 'neg' && /sigma|\ds\b/.test(n.summary) ? ' σ' : '');

// ── The attack on the checker: the site's own stage0_lrat.wasm ──
const CNF = [2, 0, 4, 0, 6, 0, 8, 0, 10, 0, 12, 0, 3, 5, 7, 9, 11, 13, 0];
const LRAT = [0x61, 8, 0, 1, 2, 3, 4, 5, 6, 7, 0];
const WIRE = [...CNF, ...LRAT];
const BITS = WIRE.length * 8;
const LO = CNF.length * 8;
const ORDER = [1, 2, 3, 4, 5, 6, 7];
const CODES = ['Verified', 'ExpectedCnfMismatch', 'HintNotUnit', 'InvalidHintClause', 'MissingEmptyClause', 'NonMonotonicId', 'InvalidDeleteClause', 'TrailingHints', 'TruncatedWire', 'InvalidLiteral', 'CapacityExceeded', 'MalformedStepTag', 'DuplicateClauseId'];
const FOUR = 134_810_340;
/** Our own run of 30 December 2026, shown only if the checker does not start in this browser. */
const RECORDED = { day: '30 Dec 2026', forgeries: 2_304_200, admitted: 7 };

/** One copy of the checker with statement and proof in its memory. */
export function checker(exports) {
  const n = CNF.length, m = LRAT.length;
  const mem = new Uint8Array(exports.memory.buffer, exports.lrat_buf_ptr() >>> 0, 2 * n + m);
  mem.set(CNF, 0); mem.set(CNF, n); mem.set(LRAT, 2 * n);
  const run = () => exports.lrat_verify_stage0_vcg(0, n, n, n, 2 * n, m, 6) >>> 0;
  const flip = (i) => { mem[n + (i >> 3)] ^= 1 << (i & 7); };
  return { run, flip, hints: (a) => mem.set(a, 2 * n + 3), test(bits) { bits.forEach(flip); const code = run(); bits.forEach(flip); return code; } };
}
const flipped = (bits) => { const w = [...WIRE]; bits.forEach((b) => { w[b >> 3] ^= 1 << (b & 7); }); return w; };
/** The seven hints, if the change does nothing but put them in another order. */
export function reordered(bits) {
  const w = flipped(bits), hints = w.slice(22, 29);
  const same = w.every((x, i) => (i >= 22 && i < 29) || x === WIRE[i]);
  return same && [...hints].sort().join() === ORDER.join() ? hints : null;
}
/** Every forgery with one, two and three flipped bits, and every order of the hints. `rest` lets the page breathe. */
export async function sweep({ run, flip, hints }, out, rest) {
  const time = async (key, work) => { const r = { n: 0, a: 0, ms: 0, done: false }; out[key] = r; let t = performance.now(); await work(r, async () => { r.ms += performance.now() - t; await rest(key); t = performance.now(); }); r.ms += performance.now() - t; r.done = true; };
  out.map = new Uint8Array(BITS * BITS); out.pairs = []; out.codes = Array(CODES.length).fill(0); out.others = 0;
  const admit = (bits) => { if (!reordered(bits)) out.others++; };
  await time('one', (r) => { for (let a = 0; a < BITS; a++) { flip(a); r.n++; if (!run()) { r.a++; admit([a]); } flip(a); } });
  await time('two', (r) => {
    for (let a = 0; a < BITS; a++) {
      flip(a);
      for (let b = a + 1; b < BITS; b++) { flip(b); const code = run(); out.map[a * BITS + b] = code; out.codes[code]++; r.n++; if (!code) { r.a++; out.pairs.push([a, b]); admit([a, b]); } flip(b); }
      flip(a);
    }
  });
  await time('orders', (r) => {
    const p = [...ORDER];
    (function next(k) {
      if (k === 7) { hints(p); r.n++; if (!run()) r.a++; return; }
      for (let i = k; i < 7; i++) { [p[k], p[i]] = [p[i], p[k]]; next(k + 1); [p[k], p[i]] = [p[i], p[k]]; }
    })(0);
    hints(ORDER);
  });
  await rest('two');
  await time('three', async (r, pause) => {
    let t = performance.now();
    for (let a = 0; a < BITS; a++) {
      flip(a);
      for (let b = a + 1; b < BITS; b++) {
        flip(b);
        for (let c = b + 1; c < BITS; c++) { flip(c); r.n++; if (!run()) { r.a++; admit([a, b, c]); } flip(c); }
        flip(b);
        if (performance.now() - t > 12) { await pause(); t = performance.now(); }
      }
      flip(a);
    }
  });
  await rest('three');
}
/** All forgeries with four flipped bits: a few seconds, so only on request. */
export async function sweepFour({ run, flip }, out, rest) {
  const r = { n: 0, a: 0, ms: 0, done: false };
  out.four = r;
  let t = performance.now();
  for (let a = 0; a < BITS; a++) {
    flip(a);
    for (let b = a + 1; b < BITS; b++) {
      flip(b);
      for (let c = b + 1; c < BITS; c++) { flip(c); for (let d = c + 1; d < BITS; d++) { flip(d); r.n++; if (!run()) r.a++; flip(d); } flip(c); }
      flip(b);
      if (performance.now() - t > 24) { r.ms += performance.now() - t; await rest('four'); t = performance.now(); }
    }
    flip(a);
  }
  r.ms += performance.now() - t; r.done = true;
  await rest('four');
}

// ── The chain of episodes ──
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (t) => Uint8Array.from(t.match(/../g) || [], (x) => parseInt(x, 16));
/** The fingerprint before each block, and the one after the last. */
export async function chainOf(commits) {
  let c = new Uint8Array(32);
  const prev = [], block = new Uint8Array(64);
  for (const x of commits) { prev.push(hex(c)); block.set(c, 0); block.set(unhex(x), 32); c = new Uint8Array(await crypto.subtle.digest('SHA-256', block)); }
  return { prev, tip: hex(c) };
}

// ── The journal ──
/** Catches of the audits and falls of the number of axioms, oldest first, from chronicle.json. Null without a journal. */
export function summarizeJournal(doc) {
  if (!Array.isArray(doc?.milestones) || !doc.milestones.length) return null;
  const entries = [...doc.milestones].sort((a, b) => Date.parse(a.date_utc) - Date.parse(b.date_utc));
  const catches = [], steps = [];
  for (const m of entries) {
    const t = Date.parse(m.date_utc);
    for (const c of m.adversarial_audit_catches || []) {
      catches.push({ id: c.id, t, day: dayOf(t), entry: m.id, module: c.module || '', severity: c.severity, before: c.caught_before_merge !== false, title: c.title, shortcut: c.rejected_shortcut, fix: c.kernel_fix });
    }
    const change = m.deltas?.live_axioms, now = m.metrics?.live_axioms;
    if (change && Number.isInteger(now)) steps.push({ t, from: now - change, to: now, entry: m.id, title: m.title, label: STEP_NAMES[m.id] ?? m.short_label ?? '' });
  }
  const first = Math.floor(Date.parse(entries[0].date_utc) / DAY) * DAY, last = Date.parse(entries.at(-1).date_utc);
  const days = Array.from({ length: Math.floor((last - first) / DAY) + 1 }, (_, i) => {
    const d = dayOf(first + i * DAY), own = catches.filter((c) => c.day === d);
    return { day: d, t: first + i * DAY, before: own.filter((c) => c.before).length, after: own.filter((c) => !c.before).length };
  });
  return { entries: entries.length, times: entries.map((m) => Date.parse(m.date_utc)), catches, days, steps, first, last, start: steps[0]?.from ?? null, now: steps.at(-1)?.to ?? null };
}
// Short names for the steps whose journal label only repeats the numbers. '' leaves a step without a label: its rollover names it.
const STEP_NAMES = {
  'wave-1-2': 'first two waves',
  'zero-native-decide-102-wasm': 'native_decide 24→0',
  'gut-pci-w4-e3-e4-bridges': '',
  'spectral-gap-undecidable-axioms-retired': 'spectral gap: 3 proved, 2 false',
  'wave2-l6-debt-purity-cic0-landauer': '',
  'dr-49df-constructive-ym-fms-gribov': 'area law, FMS, Gribov',
  'six-parked-projects-landed': '',
  'causal-order-fixes-spacetime': 'causal order fixes spacetime',
  'osterwalder-schrader-reconstruction-proved': '',
  'pct-theorem-proved': 'OS reconstruction, PCT',
  'random-dots-wave-equation': 'random dots, 42 results',
};

export function createStages({ state, opts, witness: W, stage0, refresh, r7mod }) {
  const cx = W.WITNESSES.map((c) => ({ ...c, r: W.evaluate(c) }));
  const holds = cx.filter((c) => c.r.ok).length;
  const { dec } = W;
  // The plain words of engine_plain.js: a paragraph for a part of the page, or one sentence about what is selected.
  const { say = () => null, tell = () => null, faults: tricks = () => null } = opts.plain ?? {};
  const panel = (title, note, tip, ...kids) => frame(title, note, tip, say(tip), ...kids);

  // ── Drawings that follow the width of the page ──
  const drawings = new Map();
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver((all) => all.forEach((e) => drawings.get(e.target)?.()));
  function grow(host, height, label, f) {
    const svg = s('svg', { class: 'eg-chart', height, role: 'group', 'aria-label': label });
    host.append(svg);
    let last = 0;
    const draw = (force) => {
      const w = observer ? host.clientWidth : 600;
      if (!w || (force !== true && w === last)) return;
      last = w;
      svg.setAttribute('viewBox', `0 0 ${w} ${height}`);
      svg.replaceChildren(...[f(w, height)].flat(9).filter(Boolean));
    };
    drawings.set(host, draw);
    observer ? observer.observe(host) : draw();
    return () => draw(true);
  }
  function release() { observer?.disconnect(); drawings.clear(); }

  // ── What is missing ──
  const loading = (path) => h('p', { class: 'eg-dim' }, `Loading ${path}…`);
  const failed = (path) => h('div', { class: 'eg-row' }, h('p', { class: 'eg-r' }, `${path} could not be read, so none of its figures are shown.`), btn('REFRESH', refresh, { tip: 'eng.tb.refresh' }));
  const without = (value, path) => (value === undefined ? loading(path) : failed(path));
  const withoutIndex = () => (state.sourceMode === 'awaiting' ? h('p', { class: 'eg-dim' }, opts.awaiting) : without(state.sourceMode === 'loading' ? undefined : null, '/engine.bin'));

  // ── Shared readings ──
  const epochs = () => [...new Set((state.parsed?.episodes || []).map((e) => e.epochId))].sort((a, b) => a - b);
  const shardOf = (e) => { const x = state.shardsByEpoch.get(e); return x?.status === 'ready' ? x.data : null; };
  const allNodes = () => epochs().flatMap((e) => shardOf(e)?.nodes || []).map((n) => ({ ...n, kind: nodeKind(n.summary) }));
  const nodesReady = () => state.parsed && epochs().every((e) => (state.shardsByEpoch.get(e)?.status ?? 'loading') !== 'loading');
  /** The day after which the journal went on but the chain did not. */
  const lastEpisode = () => Math.max(...state.parsed.episodes.map((e) => e.timestampMs));
  const chainGap = () => (state.parsed?.episodes.length && state.journal && state.journal.last - lastEpisode() > 2 * DAY ? lastEpisode() : null);

  // ── Small drawings for the strip ──
  const box = (...kids) => s('svg', { viewBox: '0 0 240 84', class: 'eg-mini-svg', 'aria-hidden': 'true' }, ...kids);
  const cross = (x, y, r, cls = 'eg-sr') => s('path', { d: `M${x - r} ${y - r}l${2 * r} ${2 * r}m0 ${-2 * r}l${-2 * r} ${2 * r}`, class: cls });
  function miniTrees() {
    const trees = epochs().map((e) => treeOrder(shardOf(e)?.nodes || [])).filter((t) => t.length);
    if (!trees.length) return null;
    const total = trees.reduce((n, t) => n + t.length, 0), step = Math.min(4.6, (236 - 6 * trees.length) / total), out = [];
    let x0 = 4;
    for (const t of trees) {
      const at = new Map(t.map((n, i) => [n.nodeId, [x0 + i * step + 2, 8 + n.depth * 17]]));
      for (const n of t) if (!n.isRoot && at.has(n.parentNodeId)) { const [x, y] = at.get(n.nodeId), [u, v] = at.get(n.parentNodeId); out.push(s('path', { d: `M${u} ${v}C${u} ${v + 11} ${x} ${y - 11} ${x} ${y}`, class: 'eg-line' })); }
      for (const n of t) { const [x, y] = at.get(n.nodeId); out.push(n.kind === 'neg' ? cross(x, y, 2.4) : s('circle', { cx: x, cy: y, r: Math.min(2.4, step / 2), class: `eg-dot-${n.kind}` })); }
      x0 += t.length * step + 6;
    }
    return box(out);
  }
  const share = (m) => Math.max(0.02, Math.min(1, (Math.log10(m || 1e-9) + 5) / 5.6)); // 10⁻⁵ to 4, on a log scale
  const miniMargins = () => box(s('rect', { width: 40, height: 84, class: 'eg-fs3' }), s('line', { x1: 40, x2: 40, y1: 0, y2: 84, class: 'eg-sr' }),
    cx.map((c, i) => { const y = 5 + i * 8.2, x = 40 + 192 * share(c.r.margin); return [s('line', { x1: 40, x2: x, y1: y, y2: y, class: 'eg-line' }), s('circle', { cx: x, cy: y, r: 3, class: c.r.ok ? 'eg-fg' : 'eg-fr' })]; }));
  const miniRounds = () => state.bench && box(state.bench.rounds.map((r, k, all) => Array.from({ length: r.total }, (_, i) => s('rect', { x: 4 + k * (240 / all.length + 4) + (i % 4) * 16, y: 68 - (i >> 2) * 16.5, width: 13, height: 13, class: i < r.solved ? 'eg-fg' : 'eg-hollow' }))));
  function miniCatches() {
    if (!state.journal) return null;
    const { days } = state.journal, w = 236 / days.length, k = 80 / Math.max(1, ...days.map((d) => d.before + d.after));
    return box(days.map((d, i) => [s('rect', { x: 2 + i * w, y: 82 - (d.before + d.after) * k, width: w * 0.76, height: d.before * k, class: 'eg-f1' }), s('rect', { x: 2 + i * w, y: 82 - d.after * k, width: w * 0.76, height: d.after * k, class: 'eg-fr' })]), s('line', { x1: 0, x2: 240, y1: 83, y2: 83, class: 'eg-line' }));
  }
  const stairs = (x, y, end) => { const { steps, first } = state.journal; let d = `M${x(first)} ${y(steps[0].from)}`; for (const p of steps) d += `H${x(p.t)}V${y(p.to)}`; return `${d}H${x(end)}`; };
  function miniAxioms() {
    const j = state.journal;
    if (!j?.steps.length) return null;
    const x = (t) => 2 + (236 * (t - j.first)) / (j.last - j.first || 1), y = (v) => 72 - (68 * v) / j.start;
    return box(s('path', { d: stairs(x, y, j.last), class: 'eg-stairs' }), s('line', { x1: 0, x2: 240, y1: 72, y2: 72, class: 'eg-line' }),
      (state.parsed?.episodes || []).map((e) => s('line', { x1: x(e.timestampMs), x2: x(e.timestampMs), y1: 75, y2: 84, class: isA(e) ? 'eg-sg' : 'eg-sa' })));
  }
  const isA = (e) => e.trustTier.id === 'class_a_kernel_verified';

  // ── 1 PROPOSE ──
  let selected = null;
  function propose(el) {
    if (!state.parsed) el.append(withoutIndex());
    const all = allNodes(), buttons = new Map();
    const read = h('div', { class: 'eg-read' });
    const id = (e, n) => `${e}.${n.nodeId}`;
    let on = null;
    function select(e, n) {
      buttons.get(on)?.setAttribute('aria-pressed', 'false');
      on = id(e, n);
      buttons.get(on)?.setAttribute('aria-pressed', 'true');
      const ep = state.parsed.episodes.find((x) => x.episodeId === n.episodeId);
      read.replaceChildren(h('span', { class: 'eg-w eg-read-t' }, n.summary), tell(`k.${n.kind}`) || '',
        ...[['episode', `#${n.episodeId} ${ep?.target ?? ''}`], ['stored score', minus(Number(n.score.toFixed(4))) + unitOf(n), 'eng.node.score'], ['elapsed', n.elapsedMs >= 1000 ? `${(n.elapsedMs / 1000).toFixed(1)} s` : `${n.elapsedMs} ms`], ['digest', n.digestPrefix]]
          .map(([k, v, tip]) => h('span', null, h('span', tip ? { class: 'eg-dim', tip, tabindex: 0 } : { class: 'eg-dim' }, `${k} `), v)));
    }
    const trees = epochs().map((e) => {
      const shard = state.shardsByEpoch.get(e), path = `/engine-nodes-${e}.bin`, title = EPOCHS[e] ? `EPOCH ${e}, ${EPOCHS[e]}` : `EPOCH ${e}`;
      if (shard?.status !== 'ready') return { rows: 2, el: frame(title, '', 'eng.epoch', !shard || shard.status === 'loading' ? loading(path) : shard.status === 'awaiting' ? h('p', { class: 'eg-dim' }, shard.error) : failed(path)) };
      const own = state.parsed.episodes.filter((x) => x.epochId === e).map((x) => x.timestampMs), rows = treeOrder(shard.data.nodes);
      const span = [...new Set([day(Math.min(...own)), day(Math.max(...own))])].join(' to ');
      return {
        rows: rows.length,
        el: frame(title, `${many(rows.length, 'node')}, ${span}`, 'eng.epoch', say(`epoch.${e}`), h('div', { class: 'eg-tree' }, rows.map((n) => {
          const b = h('button', { type: 'button', class: `eg-nd eg-k-${n.kind}`, 'aria-pressed': 'false', tip: n.kind === 'root' ? 'eng.epoch' : `eng.k.${n.kind}`, live: n.summary, on: { click: () => { selected = id(e, n); select(e, n); if (el.clientWidth <= 700) b.after(read); } } },
            n.depth ? [n.lines.map((v) => h('i', { class: v ? 'v' : '' })), h('i', { class: n.last ? 'e' : 't' })] : null, h('s'), h('span', null, n.summary));
          buttons.set(id(e, n), b);
          b.pick = () => select(e, n);
          return b;
        }))),
      };
    });
    const open = state.sim?.frontier;
    const frontier = panel('OPEN FRONTIER', open && `${many(open.sorries, 'open proof')} + ${many(open.axioms, 'axiom')}`, 'eng.frontier', open
      ? h('div', { class: 'eg-names' }, open.open.map((o) => h(opts.onOpenInIndex ? 'button' : 'span', { type: opts.onOpenInIndex ? 'button' : null, class: `eg-name ${o.kind === 'open_sorry' ? 'eg-a' : 'eg-r'}`, tip: o.kind === 'open_sorry' ? 'eng.frontier.sorry' : 'eng.frontier.axiom', live: o.module, on: { click: () => opts.onOpenInIndex?.(o.module) } }, o.name)))
      : without(state.sim, '/forge-status.json'));
    // The names of the open frontier go where three columns come out shortest.
    const names = { rows: 14, el: frontier };
    const longest = (list, columns) => (columns === 1 ? list.reduce((n, x) => n + x.rows + 3, 0) : Math.min(...list.map((_, i) => Math.max(longest(list.slice(0, i + 1), 1), longest(list.slice(i + 1), columns - 1)))));
    const orders = trees.map((_, i) => [...trees.slice(0, i + 1), names, ...trees.slice(i + 1)]).sort((a, b) => longest(a, 3) - longest(b, 3));
    el.append(all.length ? h('div', { class: 'eg-legend' }, KINDS.map(([k, t]) => h('span', { class: `eg-nd eg-k-${k}`, tip: `eng.k.${k}`, tabindex: 0 }, h('s'), h('span', null, `${t} ${all.filter((n) => n.kind === k).length}`)))) : '',
      read, h('div', { class: 'eg-trees' }, (orders[0] || [names]).map((t) => t.el)));
    const start = buttons.get(selected) || buttons.get(id(epochs().at(-1), all.filter((n) => n.kind === 'neg').at(-1) || {})) || [...buttons.values()][0];
    start ? start.pick() : read.remove();
  }

  // ── 2 REFUTE ──
  let open = 0;
  const VERDICT = { holds: ['COUNTEREXAMPLE HOLDS', 'ok', 'eg-g'], broken: ['CONDITION BROKEN', 'warn', 'eg-a'], none: ['BOUND HOLDS HERE', '', 'eg-dim'] };
  const frac = (q) => (q.d === 1n ? minus(q.n) : `${minus(q.n)} / ${q.d}`);
  const power = (v) => { const p = Math.floor(Math.log10(Math.abs(v))); return `${minus((v / 10 ** p).toFixed(3))} · 10${String(p).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d])}`; };
  const short = (q) => { const v = Number(q.n) / Number(q.d); return Math.abs(v) > 1e6 ? power(v) : dec(q, Math.abs(v) > 100 ? 2 : 6); };
  function refute(el) {
    const bench = h('div', { class: 'eg-pn' });
    const rows = cx.map((c, i) => h('button', { type: 'button', class: 'eg-cx', 'aria-pressed': 'false', tip: 'eng.cx.row', live: c.name, on: { click: () => show(i, true) } },
      h('span', { class: c.r.ok ? 'eg-r' : 'eg-dim' }, c.r.ok ? '✗' : '?'), h('span', { class: 'eg-cx-f' }, c.f, h('small', null, c.dom)), h('span', null, dec(c.r.bound, 6)), h('span', { class: 'eg-w' }, short(c.r.got)), bar(share(c.r.margin))));
    function show(i, byHand) {
      open = i;
      rows.forEach((r, k) => r.setAttribute('aria-pressed', String(k === i)));
      const c = cx[i], inputs = [], shapes = { s: 'eg-m2', m3: 'eg-m3', v: 'eg-m1', l: 'eg-ml' };
      let v = c.p.map((p) => [...p[2]]);
      const cond = h('div', { class: 'eg-conds', tip: 'eng.cx.hyp' }), res = h('div', { class: 'eg-res', tip: 'eng.cx.verdict', 'aria-live': 'polite' });
      function update() {
        let r;
        try { r = W.evaluate(c, v); } catch { return; }
        const [text, tone, cls] = VERDICT[r.ok ? 'holds' : r.hypOk ? 'none' : 'broken'];
        cond.replaceChildren(...r.hyp.map(([t, ok]) => h('span', { class: ok ? 'eg-g' : 'eg-r' }, `${ok ? '✓' : '✗'} ${t}`)));
        const d = r.got.n * r.bound.d - r.bound.n * r.got.d, long = String(r.got.n).length > 24, whole = r.got.d === 1n && !long;
        res.className = `eg-res ${tone}`;
        res.replaceChildren(h('b', { class: cls }, text), tell(`verdict.${r.ok ? 'holds' : r.hypOk ? 'none' : 'broken'}`) || '', h('span', null, `${c.q} = ${long ? '' : frac(r.got)}${whole ? '' : `${long ? '' : ' = '}${dec(r.got, 8)}`}${r.raw === 'in ℤ[∛2]' ? '  exact in ℤ[∛2]' : ''}`), h('span', null, [d < 0n ? '<' : d > 0n ? '>' : '=', c.bq, frac(r.bound), c.post].filter(Boolean).join(' ')));
        for (const [e, a, b] of inputs) { e.classList.toggle('is-new', v[a][b] !== c.p[a][2][b]); if (document.activeElement !== e) e.value = v[a][b]; }
      }
      function input(a, b, mirror) {
        const e = h('input', { type: 'text', inputmode: 'numeric', 'aria-label': `${c.p[a][0].split('·')[0].trim()} ${b + 1}`, value: v[a][b], readOnly: mirror || null, tabindex: mirror ? -1 : null, on: mirror ? {} : {
          input: () => { const t = e.value.trim().replace('−', '-'); if (/^-?\d{1,7}$/.test(t)) { v[a][b] = parseInt(t, 10); update(); } },
          blur: update,
          keydown: (k) => { const d = { ArrowUp: 1, ArrowDown: -1 }[k.key]; if (d) { k.preventDefault(); v[a][b] += d; e.value = v[a][b]; update(); } },
        } });
        inputs.push([e, a, b]);
        return e;
      }
      const near = W.neighbours(c), key = c.key;
      const forge = opts.onOpenSource && btn('RECEIPT', () => opts.onOpenSource(W.RECEIPTS[c.wave], { repo: 'forge', kind: 'md' }), { tip: 'eng.btn.receipt' });
      bench.replaceChildren(h('h3', null, h('span', { tip: 'eng.cx.exact', tabindex: 0 }, 'WITNESS, EDITABLE'), h('small', null, `wave ${c.wave}, nanoda_lib ${c.ms.toFixed(0)} ms, ${c.decls} declarations, 0 axioms`)),
        h('p', { class: 'eg-formula' }, c.f), say(`rule.${c.id}`) || '',
        h('div', { class: 'eg-mats' }, c.p.map(([label, shape, x], a) => h('div', { class: 'eg-mat' }, h('div', { class: 'eg-mat-l' }, label), h('div', { class: `eg-cells ${shapes[shape]}` }, shape === 's' ? [input(a, 0), input(a, 1), input(a, 1, true), input(a, 2)] : x.map((_, b) => input(a, b)))))),
        cond, res,
        h('p', { class: 'eg-dim' }, h('span', { tip: 'eng.cx.near', tabindex: 0 }, '±1 neighbours'), ` that still refute: ${near.still} of ${near.total}`),
        h('div', { class: 'eg-row' },
          btn('CHANGE ONE AT RANDOM', () => { const a = (Math.random() * v.length) | 0, b = (Math.random() * v[a].length) | 0; v[a][b] += Math.random() < 0.5 ? -1 : 1; update(); }, { tip: 'eng.cx.shake' }),
          btn('RESET', () => { v = c.p.map((p) => [...p[2]]); update(); }, { tip: 'eng.reset' }),
          key && opts.onVerifyProof ? btn('CHECK THE PROOF', () => opts.onVerifyProof(key), { tip: 'eng.btn.verify' }) : null, forge, key ? null : h('span', { class: 'eg-dim' }, 'proof file not online yet')));
      update();
      if (byHand && bench.offsetTop > rows[0].offsetTop + 200) bench.scrollIntoView?.({ block: 'nearest' });
    }
    const mirage = h('div');
    el.append(h('div', { class: 'eg-cols eg-c-refute' },
      panel('KNOWN TO FAIL, NOW WITH AN EXACT WITNESS', `${holds} of ${cx.length} recomputed here in ${Math.max(1, cx.reduce((a, c) => a + c.r.us, 0) / 1000).toFixed(0)} ms`, 'eng.s.refute',
        h('div', null, h('div', { class: 'eg-cx eg-cx-h' }, h('span'), h('span', null, 'statement'), h('span', null, 'bound'), h('span', null, 'reached'), h('span', { tip: 'eng.cx.margin', tabindex: 0 }, 'margin, log')), rows)),
      h('div', { class: 'eg-stack' }, bench, panel('FP32 SEARCH AGAINST EXACT FRACTIONS', 'I₃₃₂₂ − 1/4, log scale', 'eng.cx.mirage', mirage)),
      r7mod?.renderRefuteFunnelPanel({ h, nf, say, r7: state.r7, missing: without(state.r7, '/data/engine-r7.json') })));
    show(open);
    grow(mirage, 130, 'Values above one quarter: found with 32-bit numbers, and left as exact fractions', (w, H) => {
      const x = (v) => 78 + ((w - 96) * (Math.log10(v) + 7)) / 4;
      return [[-7, -6, -5, -4, -3].map((p) => [s('line', { x1: x(10 ** p), x2: x(10 ** p), y1: 4, y2: H - 22, class: 'eg-grid' }), s('text', { x: x(10 ** p), y: H - 6, 'text-anchor': 'middle' }, `10⁻${'⁰¹²³⁴⁵⁶⁷⁸⁹'[-p]}`)]),
        W.SEARCHES.map(({ d, fp32, exact }, i) => {
          const y = 22 + i * 32, live = `d = ${d}: ${fp32.toExponential(2)} with 32-bit numbers, ${exact ? `${exact.toExponential(2)} exact` : 'nothing left as an exact fraction'}`;
          return s('g', { tip: 'eng.cx.mirage', live }, s('rect', { x: 0, y: y - 14, width: w, height: 28, class: 'eg-hit' }), s('text', { x: 0, y: y + 4, class: 'eg-t1' }, `d = ${d}`),
            s('line', { x1: exact ? x(exact) : 78, x2: x(fp32), y1: y, y2: y, class: exact ? 'eg-line' : 'eg-sr', 'stroke-dasharray': exact ? null : '3 4' }), s('circle', { cx: x(fp32), cy: y, r: 4.5, class: 'eg-dot-num' }),
            exact ? s('circle', { cx: x(exact), cy: y, r: 5, class: 'eg-fg' }) : cross(78, y, 5),
            i === 0 ? [s('text', { x: x(fp32) + 10, y: y + 4, class: 'eg-ta' }, 'FP32'), s('text', { x: 90, y: y - 7, class: 'eg-tr' }, 'exact: 0 left')] : i === 1 ? s('text', { x: x(exact) - 10, y: y + 4, 'text-anchor': 'end', class: 'eg-tg' }, 'exact') : null);
        })];
    });
  }

  // ── 3 PROVE ──
  const AXES = [['purity', 'purity'], ['blind audit', 'audit'], ['2nd kernel', 'kernel']];
  const square = (ok, axis, live) => h('span', { class: `eg-sq${ok === null ? '' : ok ? ' y' : ' n'}`, role: 'img', 'aria-label': ok === null ? 'not applicable' : ok ? 'passed' : 'failed', tip: `eng.ax.${axis}`, live });
  const head = ([t, tip, cls]) => h('th', { class: cls || null }, tip ? h('span', { tip, tabindex: 0 }, t) : t);
  const table = (cls, heads, rows) => h('table', { class: `eg-t ${cls}` }, h('thead', null, h('tr', null, heads.map(head))), h('tbody', null, rows));
  function prove(el) {
    const b = state.bench;
    const r7Panel = r7mod?.renderProvePairedPanel({ h, nf, say, r7: state.r7, missing: without(state.r7, '/data/engine-r7.json') });
    if (!b) { el.append(without(b, '/bench-v1.json'), r7Panel || ''); return; }
    const most = Math.max(1, ...b.targets.map((t) => t.ms)), cic0 = b.targets.filter((t) => t.cic0), lib = b.targets.filter((t) => !t.cic0);
    const rows = [...cic0, ...lib].map((t) => h('tr', null, h('td', { class: t.ok[0] ? 'eg-w' : 'eg-r' }, soft(t.id)), h('td', { class: 'eg-dim' }, t.heldOut ? 'held out' : 'evolve'),
      AXES.map(([name, axis], i) => { const ok = i === 2 && !t.cic0 ? null : t.ok[i]; return h('td', { class: 'c' }, square(ok, axis, `${t.id}, ${name}: ${ok === null ? 'not applicable, the proof uses Mathlib' : ok ? 'passed' : 'failed'}`)); }),
      h('td', null, t.ms ? h('div', { class: 'eg-ms' }, bar(t.ms / most), h('span', { class: 'eg-dim' }, `${t.ms.toFixed(0)} ms`)) : h('span', { class: 'eg-dim' }, !t.cic0 ? 'Mathlib' : t.rc == null ? 'no proof' : `rc = ${t.rc}`))));
    const cells = (n, y, name) => h('div', { class: 'eg-ub', role: 'img', 'aria-label': `${y} of ${n} ${name}` }, Array.from({ length: n }, (_, i) => h('i', { class: i < y ? 'y' : '' })));
    const pips = ({ solved, total }, tone) => h('div', { class: 'eg-pips' }, Array.from({ length: total }, (_, i) => h('i', { class: i < solved ? tone : '' })));
    const { evolve, held_out: unseen } = b.strict, line = (name, r, tone, cls) => [h('span', null, name), pips(r, tone), h('span', { class: cls || null }, r.solved)];
    const passed = Object.entries({ source_and_cone: 'source + cone', stock_lean_v4_37: 'stock Lean', dual_kernel_cic0: 'dual kernel', blind_3mode_audit: 'blind audit' });
    el.append(h('div', { class: 'eg-cols eg-c-prove' },
      panel(`TARGET × GATE, ROUND ${b.rounds.length}`, `${cic0.length} CIC₀ + ${lib.length} Mathlib, ${day(b.time)}`, 'eng.bench.table',
        table('eg-bench', [['target'], ['split', 'eng.bench.split'], ...AXES.map(([t, a]) => [t, `eng.ax.${a}`, 'c']), ['nanoda_lib', 'eng.bench.ms', 'eg-ms-h']], rows)),
      h('div', { class: 'eg-stack' },
        panel('SOLVED PER ROUND', 'error messages fed back', 'eng.bench.rounds', h('div', { class: 'eg-units' }, b.rounds.map((r) => h('div', { tip: 'eng.bench.rounds', live: `round ${r.round}: ${r.solved} of ${r.total}, ${r.cic0.solved} of ${r.cic0.total} without Mathlib, ${r.standard.solved} of ${r.standard.total} with it` },
          h('h4', null, `round ${r.round}`, h('b', null, `${r.solved} / ${r.total}`)), h('small', null, `CIC₀ ${r.cic0.solved}/${r.cic0.total}`), cells(r.cic0.total, r.cic0.solved, 'without Mathlib'), h('small', null, `Mathlib ${r.standard.solved}/${r.standard.total}`), cells(r.standard.total, r.standard.solved, 'with Mathlib'))))),
        panel('LEARNED RULES, BEFORE AND AFTER', `strict split, ${evolve.before.total} + ${unseen.before.total} targets`, 'eng.bench.transfer',
          h('div', { class: 'eg-two' }, line('seen, before', evolve.before, 'y'), line('seen, after', evolve.after, 'y', 'eg-g'), line('unseen, before', unseen.before, 'o'), line('unseen, after', unseen.after, 'o', 'eg-a')),
          h('p', { class: 'eg-dim' }, `probes on unseen targets ${unseen.before.probes} → ${unseen.after.probes}, solved ${unseen.before.solved} → ${unseen.after.solved}`)),
        panel('ENGINE LOOP', `${many(b.loop.length, 'episode')}, patience = ${b.loop[0]?.patience}`, 'eng.bench.loop', b.loop.map((e) => h('div', { class: 'eg-loop' },
          h('span', { class: e.promoted ? 'eg-g' : 'eg-a', tip: e.promoted ? 'eng.bench.promoted' : 'eng.bench.stopped', tabindex: 0 }, e.promoted ? 'PROMOTED' : 'STOPPED'), ' ', h('span', { class: 'eg-w' }, soft(e.name)), h('br'),
          h('span', { class: 'eg-dim' }, e.promoted ? passed.map(([k, t]) => `${t} ${e.gates[k] ? '✓' : '✗'}`).join('  ') : [`${e.rounds} × `, soft(e.step)], e.replay ? ', replay' : ''))))),
      r7Panel || ''));
  }

  // ── 4 AUDIT ──
  const filter = { severity: 'all', late: false, text: '', day: null };
  let caught = null;
  function audit(el) {
    const b = state.bench, j = state.journal, cols = h('div', { class: 'eg-cols eg-c-audit' });
    el.append(cols);
    if (b) {
      const plain = b.faults.filter((f) => f.plain).length, guard = b.faults.filter((f) => f.axes.some(Boolean)).length;
      cols.append(panel(`${b.faults.length} FAULTS, FOUR GATES`, 'planted, labels stripped', 'eng.fault', table('eg-lie', [['planted fault'], ['plain Lean', 'eng.ax.lean', 'c'], ...AXES.map(([t, a]) => [t, `eng.ax.${a}`, 'c'])], [
        ...b.faults.map((f) => h('tr', null, h('td', { class: 'eg-w' }, h('span', { tip: `eng.fault.${f.kind}`, tabindex: 0 }, soft(f.kind))), h('td', { class: `c${f.plain ? '' : ' eg-r'}` }, f.plain ? square(true, 'lean', `${f.kind}: caught`) : 'accepts'),
          AXES.map(([name, axis], i) => h('td', { class: 'c' }, f.axes[i] ? square(true, axis, `${f.kind}: caught by ${name}`) : h('span', { class: 'eg-dim' }, '·'))))),
        h('tr', null, h('td', { class: 'eg-dim' }, 'caught'), h('td', { class: 'c eg-r' }, `${plain} / ${b.faults.length}`), h('td', { class: 'c eg-g', colspan: 3 }, `${guard} / ${b.faults.length} together`))]), tricks(b.faults)));
    } else cols.append(panel('PLANTED FAULTS, FOUR GATES', '', 'eng.fault', without(b, '/bench-v1.json')));
    if (!j) { cols.append(panel('CATCHES BY DAY', '', 'eng.catch.days', without(j, '/chronicle.json'))); return; }

    const chart = h('div'), reader = h('div', { 'aria-live': 'polite' }), count = h('small'), chips = h('div', { class: 'eg-row' });
    const late = j.catches.filter((c) => !c.before).length;
    const hits = () => j.catches.filter((c) => (filter.severity === 'all' || c.severity === filter.severity) && (!filter.late || !c.before) && (!filter.day || c.day === filter.day) && (!filter.text || `${c.module} ${c.title} ${c.shortcut} ${c.fix}`.toLowerCase().includes(filter.text)));
    let draw = null;
    const chip = (label, on, set, tip = 'eng.catch.filter') => btn(label, () => { set(); show(); }, { 'aria-pressed': String(on), tip });
    function show() {
      const list = hits();
      if (!list.includes(caught)) caught = list.at(-1) || null;
      chips.replaceChildren(...['all', 'critical', 'high', 'medium', 'low'].map((k) => chip(`${k.toUpperCase()} ${k === 'all' ? j.catches.length : j.catches.filter((c) => c.severity === k).length}`, filter.severity === k, () => { filter.severity = k; })),
        chip(`AFTER MERGE ${late}`, filter.late, () => { filter.late = !filter.late; }, 'eng.catch.late'), ...(filter.day ? [chip(`${day(filter.day).toUpperCase()} ×`, true, () => { filter.day = null; })] : []));
      count.textContent = list.length ? `${list.indexOf(caught) + 1} of ${list.length}` : '0 found';
      const c = caught;
      reader.replaceChildren(!c ? h('p', { class: 'eg-dim' }, 'no catch matches') : h('div', { class: 'eg-reader' },
        h('div', { class: 'eg-reader-t' }, c.title),
        h('div', { class: 'eg-reader-m' }, h('span', { class: c.severity === 'critical' ? 'eg-r' : c.severity === 'high' ? 'eg-a' : 'eg-dim' }, c.severity), h('span', null, c.before ? 'before merge' : 'after merge'), h('span', null, day(c.t)), h('span', null, c.module), h('a', { href: `#journal/${encodeURIComponent(c.entry)}`, class: 'eg-link', tip: 'eng.catch.entry' }, 'JOURNAL')),
        h('div', null, h('h4', { class: 'eg-r' }, 'REJECTED SHORTCUT'), h('p', null, c.shortcut)), h('div', null, h('h4', { class: 'eg-g' }, 'KERNEL FIX'), h('p', null, c.fix))));
      draw?.();
    }
    const go = (d) => { const list = hits(); if (list.length) { caught = list[(list.indexOf(caught) + d + list.length) % list.length]; show(); } };
    const find = h('input', { type: 'search', class: 'eg-find', placeholder: 'module or word', value: filter.text, 'aria-label': 'search catches', on: { input: () => { filter.text = find.value.trim().toLowerCase(); show(); } } });
    cols.append(panel('CATCHES BY DAY', `${j.catches.length - late} before merge, ${late} after`, 'eng.catch.days', chart),
      h('div', { class: 'eg-pn eg-full' }, h('h3', null, h('span', { tip: 'eng.catch.read', tabindex: 0 }, 'CATCH'), count), say('eng.catch.read'), h('div', { class: 'eg-row' }, btn('←', () => go(-1), { 'aria-label': 'previous catch' }), btn('→', () => go(1), { 'aria-label': 'next catch' }), chips, find), reader));
    show();
    const { days } = j, top = Math.max(10, ...days.map((d) => d.before + d.after)), tick = top > 40 ? 20 : 10, every = Math.max(1, Math.ceil(days.length / 6));
    draw = grow(chart, 250, 'Catches by day, found before and after merging', (w, H) => {
      const bw = (w - 30) / days.length, y = (v) => H - 24 - (v * (H - 44)) / top;
      return [Array.from({ length: Math.floor(top / tick) }, (_, i) => (i + 1) * tick).map((v) => [s('line', { x1: 26, x2: w, y1: y(v), y2: y(v), class: 'eg-grid' }), s('text', { x: 20, y: y(v) + 4, 'text-anchor': 'end' }, v)]),
        days.map((d, i) => {
          const x = 28 + i * bw, n = d.before + d.after, wide = Math.max(2, bw - 3), pick = () => { filter.day = filter.day === d.day ? null : d.day; caught = null; show(); };
          return s('g', { class: `${n ? 'eg-hot' : ''}${filter.day && filter.day !== d.day ? ' eg-off' : ''}`, tip: 'eng.catch.days', live: `${day(d.t)}: ${d.before} before merge, ${d.after} after`, on: n ? { click: pick } : null },
            s('rect', { x, y: 0, width: bw, height: H - 22, class: 'eg-hit' }), s('rect', { x: x + 1, y: y(n), width: wide, height: y(d.after) - y(n), class: caught?.day === d.day ? 'eg-f0' : 'eg-f1' }), s('rect', { x: x + 1, y: y(d.after), width: wide, height: y(0) - y(d.after), class: 'eg-fr' }),
            n && bw > 15 ? s('text', { x: x + bw / 2, y: y(n) - 5, 'text-anchor': 'middle' }, n) : null, i % every === 0 && x + 44 < w ? s('text', { x: x + bw / 2, y: H - 6, 'text-anchor': i ? 'middle' : 'start' }, day(d.t)) : null);
        }), s('line', { x1: 26, x2: w, y1: y(0), y2: y(0), class: 'eg-line' })];
    });
  }

  // ── 5 ATTACK ──
  let flips = [], picked = 22;
  const colours = () => { const css = typeof getComputedStyle === 'undefined' ? null : getComputedStyle(opts.root || document.documentElement); return CODES.map((_, i) => css?.getPropertyValue(`--eg-code-${i}`).trim() || '#fff'); };
  function pyramid(canvas, k = 2, lo = 0) {
    const N = BITS - lo, { map } = state.attack, hue = colours(), g = (canvas.width = 2 * N * k, canvas.height = N * k, canvas.getContext('2d'));
    for (let a = lo; a < BITS; a++) for (let b = a + 1; b < BITS; b++) { g.fillStyle = hue[map[a * BITS + b]]; g.fillRect((a + b - 2 * lo) * k - k, (N - (b - a)) * k, 2 * k, k); }
    return canvas;
  }
  const attacked = () => { const a = state.attack; return ['one', 'two', 'three'].reduce((r, k) => ({ n: r.n + (a?.[k]?.n || 0), a: r.a + (a?.[k]?.a || 0) }), { n: 0, a: 0 }); };
  const done = () => Boolean(state.attack?.three?.done);
  const byteTip = (i) => (i < 19 ? 'statement (CNF)' : i === 19 ? 'tag: add a clause' : i === 20 ? 'id of the new clause' : i === 21 ? 'the empty clause' : i < 29 ? `hint ${i - 21}` : 'end of the proof');
  function attack(el) {
    const A = state.attack;
    if (!A?.two?.done) {
      el.append(A === null ? failed('/stage0_lrat.wasm') : h('p', { class: 'eg-a' }, 'running…'), A === null ? h('p', { class: 'eg-dim' }, `Recorded on ${RECORDED.day}: ${nf(RECORDED.forgeries)} forgeries with one to three flipped bits, ${RECORDED.admitted} admitted.`) : '');
      return null;
    }
    const N = BITS - LO, map = pyramid(h('canvas', { role: 'img', 'aria-label': `Map of the ${nf((N * (N - 1)) / 2)} two-bit forgeries inside the proof` }), 8, LO), over = s('svg', { viewBox: `0 0 ${2 * N} ${N}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
    const whole = pyramid(h('canvas', { role: 'img', 'aria-label': `Map of all ${nf(A.two.n)} two-bit forgeries`, tip: 'eng.att.whole' }), 1);
    const wire = h('div', { class: 'eg-wire' }), statement = h('div', { class: 'eg-wire eg-cnf' }), bits = h('div', { class: 'eg-bits' }), res = h('div', { class: 'eg-res', 'aria-live': 'polite', tip: 'eng.att.verdict' });
    const bytes = WIRE.map((_, i) => h('button', { type: 'button', tip: 'eng.att.wire', live: `byte ${i}: ${byteTip(i)}`, on: { click: () => { picked = i; update(); } } }));
    wire.append(...bytes.slice(19)); statement.append(...bytes.slice(0, 19));
    const ring = (a, b, cls, r) => s('ellipse', { cx: a + b - 2 * LO, cy: N - (b - a) + 0.5, rx: r, ry: r, class: cls });
    function mark(pair) {
      const out = A.pairs.map(([a, b]) => ring(a, b, 'eg-ring-g', 1.9));
      if (pair && Math.min(...pair) >= LO) { const [a, b] = [Math.min(...pair), Math.max(...pair)]; out.push(s('path', { d: `M${2 * (a - LO)} ${N}L${a + b - 2 * LO} ${N - (b - a)}L${2 * (b - LO)} ${N}`, class: 'eg-ring' }), ring(a, b, 'eg-ring', 2.6)); }
      over.replaceChildren(...out);
    }
    const set = (next, byte) => { flips = next; if (byte != null) picked = byte; update(); };
    function update() {
      const w = flipped(flips), code = stage0.mine.test(flips), hints = w.slice(22, 29), order = reordered(flips);
      bytes.forEach((b, i) => { b.textContent = w[i].toString(16).padStart(2, '0'); b.setAttribute('aria-label', `byte ${i}, ${b.textContent}`); b.classList.toggle('is-new', w[i] !== WIRE[i]); b.classList.toggle('is-on', i === picked); });
      bits.replaceChildren(h('span', { class: 'eg-dim' }, `byte ${picked}, ${picked < 19 ? 'CNF' : 'LRAT'}: ${byteTip(picked)}`), ...[7, 6, 5, 4, 3, 2, 1, 0].map((k) => { const bit = picked * 8 + k; return h('button', { type: 'button', class: flips.includes(bit) ? 'is-new' : '', 'aria-label': `bit ${k}`, tip: 'eng.att.bit', on: { click: () => set(flips.includes(bit) ? flips.filter((x) => x !== bit) : [...flips, bit]) } }, (w[picked] >> k) & 1); }));
      res.className = `eg-res ${code ? 'warn' : 'ok'}`;
      res.replaceChildren(h('b', { class: code ? 'eg-r' : 'eg-g' }, `${!flips.length ? 'ORIGINAL' : code ? 'REJECTED' : 'ADMITTED'} ${CODES[code] ?? code}`), tell(`code.${!flips.length ? 'original' : code ? CODES[code] : order ? 'order' : 'other'}`) || '', h('span', null, `${many(flips.length, 'bit')} flipped${flips.length ? `: ${[...flips].sort((a, b) => a - b).join(', ')}` : ''}`),
        h('span', null, h('span', { class: 'eg-dim' }, 'hints '), h('span', { class: order && !code ? 'eg-g' : 'eg-w' }, hints.join(' ')), !code && flips.length ? h('span', { class: 'eg-dim' }, order ? '  another proof of the same CNF' : '  accepted') : ''));
      mark(flips.length === 2 ? flips : null);
    }
    const hover = h('p', { class: 'eg-dim eg-hover' }, 'pick a point: two bits flip, the checker decides');
    function cell(e) {
      const r = map.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 2 * N, d = Math.max(1, N - ((e.clientY - r.top) / r.height) * N);
      const a = Math.round((x - d) / 2) + LO, b = Math.max(a + 1, Math.round((x + d) / 2) + LO);
      return A.pairs.find(([p, q]) => Math.hypot(p + q - a - b, q - p - b + a) < 2.5) || (a >= LO && b < BITS ? [a, b] : null);
    }
    map.addEventListener('pointermove', (e) => { const c = cell(e); if (!c) return; const k = A.map[c[0] * BITS + c[1]]; hover.replaceChildren(`bits ${c[0]} and ${c[1]}: `, h('span', { class: k ? '' : 'eg-g' }, k ? CODES[k] : 'admitted')); mark(c); });
    map.addEventListener('pointerleave', () => mark(flips.length === 2 ? flips : null));
    map.addEventListener('click', (e) => { const c = cell(e); if (c) set(c, c[1] >> 3); });

    const runs = h('tbody'), ms = (x) => (x < 1 ? '<1 ms' : x < 1000 ? `${x.toFixed(0)} ms` : `${(x / 1000).toFixed(1)} s`);
    const row = (label, r, tip, total) => h('tr', null, h('td', { class: 'eg-w' }, h('span', { tip, tabindex: 0 }, label)), ...(r?.done ? [h('td', null, nf(r.n)), h('td', { class: r.a ? 'eg-g' : '' }, nf(r.a)), h('td', { class: 'eg-dim' }, ms(r.ms))] : [h('td', null, nf(total)), h('td', { colspan: 2 }, r ? `${((100 * r.n) / total).toFixed(0)} %` : btn('RUN', four, { tip: 'eng.att.four', disabled: !A.three?.done }))]));
    const listRuns = () => runs.replaceChildren(row('1 bit', A.one, 'eng.att.runs'), row('2 bits', A.two, 'eng.att.runs'), row('3 bits', A.three || { n: 0 }, 'eng.att.runs', 2_275_280), row('4 bits', A.four, 'eng.att.four', FOUR), row('hint orders', A.orders, 'eng.att.orders', 5040));
    const four = () => { sweepFour(stage0.runner, A, stage0.rest).catch(() => {}); listRuns(); };
    listRuns();

    const reasons = A.codes.map((n, c) => [c, n]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]), max = Math.log10(Math.max(...A.codes) + 1), touching = A.two.n - (N * (N - 1)) / 2;
    el.append(h('div', { class: 'eg-cols eg-c-attack' },
      panel('TWO FLIPPED BITS IN THE PROOF', 'height = distance between the bits', 'eng.att.map',
        h('div', { class: 'eg-pyr' }, map, over, h('div', { class: 'eg-inset' }, whole, h('small', null, `whole file, ${BITS} bits`)), h('div', { class: 'eg-corner' }, h('b', null, nf((N * (N - 1)) / 2)), ' pairs', h('br'), h('b', { class: 'eg-g' }, A.pairs.length), ' admitted')),
        h('div', null, wire, h('p', { class: 'eg-dim' }, `LRAT, ${LRAT.length} bytes: tag, id 8, ⊥, seven hints, 0`)), hover, bits,
        h('div', null, statement, h('p', { class: 'eg-dim' }, `CNF, ${CNF.length} bytes: ${nf(touching)} pairs touch it, ${A.codes[1] === touching ? 'all' : nf(A.codes[1])} ExpectedCnfMismatch`))),
      h('div', { class: 'eg-stack' },
        panel('YOUR FORGERY', 'stage0_lrat.wasm', 'eng.att.verdict', res, h('div', { class: 'eg-row' }, btn('RESET', () => set([]), { tip: 'eng.reset' }), btn('FLIP TWO IN THE PROOF', () => { const a = LO + ((Math.random() * N) | 0), b = LO + ((a - LO + 1 + ((Math.random() * (N - 1)) | 0)) % N); set([a, b], a >> 3); }, { tip: 'eng.att.random' }))),
        panel('EXHAUSTIVE', 'computed in this browser', 'eng.att.runs', h('table', { class: 'eg-t eg-runs' }, h('thead', null, h('tr', null, ['change', 'forgeries', 'admitted', 'time'].map((t) => h('th', null, t)))), runs)),
        panel('ADMITTED PAIRS, AS HINT ORDERS', 'verifyLrat0_sound_unsat', 'eng.att.admitted', h('div', { class: 'eg-row' }, A.pairs.map((p) => btn(flipped(p).slice(22, 29).join(' '), () => set([...p], p[0] >> 3), { tip: 'eng.att.admitted' })))),
        panel('REJECTED BY', 'two bits', 'eng.att.codes', h('div', { class: 'eg-codes' }, reasons.flatMap(([c, n]) => [h('s', { class: `eg-code-${c}` }), h('span', { class: c ? '' : 'eg-g', tip: 'eng.att.codes', live: `${c ? CODES[c] : 'admitted'}: ${nf(n)} of ${nf(A.two.n)}` }, c ? CODES[c] : 'admitted'), bar(Math.max(0.006, Math.log10(n + 1) / max), 'eg-f3'), h('span', null, nf(n))]))))));
    update();
    const step = () => [A.three, A.four].map((r) => (r ? r.done || Math.floor((100 * r.n) / (r === A.four ? FOUR : 2_275_280)) : '')).join();
    let last = step();
    return () => { const now = step(); if (now !== last) { last = now; listRuns(); } };
  }

  // ── 6 ADMIT ──
  let block = null, mode = 0;
  function admit(el) {
    const eps = state.parsed?.episodes, j = state.journal, cols = h('div', { class: 'eg-cols eg-c-admit' });
    el.append(cols);
    if (!eps?.length) cols.append(panel('EPISODE CHAIN', '', 'eng.chain', withoutIndex()));
    else {
      if (block === null || block >= eps.length) block = eps.length - 1;
      const { chainTipSha256: tip } = state.parsed.header, chain = h('div', { class: 'eg-chain' }), info = h('div', { class: 'eg-kv' }), res = h('div', { class: 'eg-res', 'aria-live': 'polite' }), gap = chainGap();
      const blocks = eps.map((e, i) => h('button', { type: 'button', class: `eg-bk${isA(e) ? '' : ' c'}`, tip: 'eng.chain.block', live: `#${e.episodeId}, ${day(e.timestampMs)}: ${e.target}`, on: { click: () => { block = i; mode = 0; update(); } } }, h('b', null, `#${e.episodeId}`), h('span')));
      const since = gap ? j.times.filter((t) => t > gap).length : 0;
      chain.append(...blocks, gap ? h('span', { class: 'eg-bk gap', tip: 'eng.chain.gap', tabindex: 0, live: `${many(since, 'journal entry', 'journal entries')} since ${day(gap)}` }, h('b', { class: 'eg-a' }, `since ${day(gap)}`), '0 episodes') : '');
      let turn = 0;
      async function update() {
        const mine = ++turn, e = eps[block], commits = eps.map((x) => x.commitOrPinSha256);
        if (mode) commits[block] = (parseInt(commits[block][0], 16) ^ 1).toString(16) + commits[block].slice(1);
        const now = globalThis.crypto?.subtle ? await chainOf(commits) : null;
        if (mine !== turn) return;
        const stored = mode === 2 ? now.prev : eps.map((x) => x.prevEpisodeSha256), bad = now ? stored.findIndex((p, i) => p !== now.prev[i]) : -1;
        blocks.forEach((b, i) => { b.setAttribute('aria-pressed', String(i === block && !mode)); b.classList.toggle('hit', !!mode && i === block); b.classList.toggle('bad', !!mode && i > block && (mode === 1 || i === blocks.length - 1)); b.lastChild.textContent = commits[i].slice(0, 6); });
        const target = opts.targetModule?.(e.target) || e.target, link = /^PhysProof\.[\w.]+$/.test(target) && opts.onOpenInIndex;
        info.replaceChildren(...[['episode', h('span', { class: 'eg-w' }, `#${e.episodeId}  `, link ? h('button', { type: 'button', class: 'eg-link', on: { click: () => opts.onOpenInIndex(target) } }, target) : e.target)], ['dated', `${day(e.timestampMs)}, layer ${e.flags.layer}, ${isA(e) ? 'nanoda_ok' : 'class C'}`], ['commit', commits[block]], ['previous', stored[block]]].flatMap(([k, v]) => [h('span', null, k), h('span', null, v)]));
        const tail = (t) => `${t.slice(0, 16)}…`;
        const [tone, cls, title, text] = !now ? ['warn', 'eg-a', 'NOT CHECKED', 'this browser offers no SHA-256 here']
          : bad >= 0 ? ['warn', 'eg-r', 'BROKEN', `#${eps[bad].episodeId} expects ${stored[bad].slice(0, 12)}…, the block before now gives ${now.prev[bad].slice(0, 12)}…`]
          : now.tip !== tip ? ['warn', 'eg-r', mode === 2 ? 'ALL LINKS FIT, THE TIP DOES NOT' : 'THE TIP DOES NOT FIT', `${tail(now.tip)} ≠ ${tail(tip)}`]
          : ['ok', 'eg-g', `${eps.length} OF ${eps.length} LINKS FIT`, `tip ${tail(now.tip)} as in the file header`];
        res.className = `eg-res ${tone}`;
        const plain = tone === 'ok' ? 'ok' : !mode || !now ? '' : mode === 2 ? 'relinked' : bad >= 0 ? 'bad' : 'tip';
        res.replaceChildren(h('b', { class: cls }, title), tell(`chain.${plain}`) || '', h('span', null, text));
      }
      const times = eps.map((e) => e.timestampMs), set = (m) => () => { mode = m; update(); };
      cols.append(panel('EPISODE CHAIN', `${many(eps.length, 'block')}, ${day(Math.min(...times))} to ${day(Math.max(...times))}, SHA-256`, 'eng.chain', chain, res,
        h('div', { class: 'eg-row' }, btn('FLIP ONE BIT', set(1), { tip: 'eng.chain.flip' }), btn('FLIP AND RE-LINK', set(2), { tip: 'eng.chain.relink' }), btn('RESET', set(0), { tip: 'eng.reset' })), info));
      update();
    }
    if (!j?.steps.length) { cols.append(panel('LIVE AXIOMS', '', 'eng.axioms', without(j && null, '/chronicle.json'))); return; }
    const chart = h('div');
    cols.append(panel('LIVE AXIOMS', `${j.start} to ${j.now} in ${Math.round((j.steps.at(-1).t - j.first) / DAY) + 1} days`, 'eng.axioms', chart));
    grow(chart, 380, `Unproved assumptions: ${j.start} at first, ${j.now} now`, (w, H) => {
      const x = (t) => 30 + ((w - 40) * (t - j.first)) / (j.last - j.first || 1), y = (v) => H - 60 - (v * (H - 90)) / j.start, small = w < 520;
      // Labels of the largest falls come before the others; one that would cover another is left to its rollover.
      const taken = [], labels = [];
      for (const p of [...j.steps].sort((a, b) => a.to - a.from - (b.to - b.from))) {
        if (!p.label) continue;
        const X = x(p.t), left = X > w * 0.45, text = left ? `${p.label}  ${p.to}` : `${p.to}  ${p.label}`, len = text.length * 7.3, ty = left ? y(p.to) + 4 : y(p.to) - 7, x0 = left ? X - 8 - len : X + 5;
        if (x0 < 26 || x0 + len > w || taken.some(([a, b, c]) => Math.abs(c - ty) < 14 && a < x0 + len && x0 < b)) continue;
        taken.push([x0, x0 + len, ty]);
        labels.push(s('text', { x: left ? X - 8 : X + 5, y: ty, 'text-anchor': left ? 'end' : 'start' }, text));
      }
      const every = Math.max(1, Math.ceil(j.days.length / (small ? 5 : 7)));
      return [[0, 25, 50, 75].map((v) => [s('line', { x1: 30, x2: w, y1: y(v), y2: y(v), class: v ? 'eg-grid' : 'eg-line' }), s('text', { x: 24, y: y(v) + 4, 'text-anchor': 'end' }, v)]),
        s('path', { d: stairs(x, y, j.last), class: 'eg-stairs' }), labels,
        j.steps.map((p, i) => { const from = i ? x(j.steps[i - 1].t) : 30; return s('a', { href: `#journal/${encodeURIComponent(p.entry)}`, tip: 'eng.axioms.step', live: `${day(p.t)}, ${p.from} → ${p.to}: ${p.title}` }, s('rect', { x: Math.max(from, x(p.t) - 14), y: y(p.from) - 6, width: Math.max(8, Math.min(20, x(p.t) - from + 6)), height: y(p.to) - y(p.from) + 12, class: 'eg-hit' })); }),
        j.days.map((d, i) => (i % every === 0 && x(d.t) + 40 < w ? s('text', { x: x(d.t), y: H - 6, 'text-anchor': i ? 'middle' : 'start' }, day(d.t)) : null)),
        (eps || []).map((e) => s('line', { x1: x(e.timestampMs), x2: x(e.timestampMs), y1: H - 48, y2: H - 28, class: isA(e) ? 'eg-sg' : 'eg-sa', tip: 'eng.chain.block', live: `#${e.episodeId}, ${day(e.timestampMs)}: ${e.target}` })),
        eps?.length && !small && x(lastEpisode()) + 80 < w ? s('text', { x: x(lastEpisode()) + 8, y: H - 34 }, 'episodes') : null];
    });
  }

  // ── The strip ──
  const none = [null, '', ''];
  const stages = [
    { id: 'propose', name: 'PROPOSE', needs: ['index', 'nodes', 'sim'], draw: propose, mini: miniTrees, cell() {
      if (!nodesReady()) return none;
      const all = allNodes(); if (!all.length) return none;
      return [nf(all.length), '', `search nodes, ${many(epochs().filter(shardOf).length, 'tree')}`, `${all.filter((n) => n.kind === 'neg').length} refuted or killed`, 'eg-r'];
    } },
    { id: 'refute', name: 'REFUTE', needs: ['r7'], draw: refute, mini: miniMargins, cell: () => [holds, '', 'exact counterexamples', `${W.SCREENED.stopped} of ${W.SCREENED.total} sub-lemmas stopped`, 'eg-r'] },
    { id: 'prove', name: 'PROVE', needs: ['bench', 'r7'], draw: prove, mini: miniRounds, cell() {
      const b = state.bench; if (!b) return none;
      const gain = b.strict.held_out.after.solved - b.strict.held_out.before.solved;
      return [b.rounds.at(-1).solved, ` / ${b.rounds.at(-1).total}`, `targets, ${many(b.rounds.length, 'round')}`, `learned rules: ${gain < 0 ? '−' : '+'}${Math.abs(gain)} unseen`, gain > 0 ? 'eg-g' : 'eg-a'];
    } },
    { id: 'audit', name: 'AUDIT', needs: ['bench', 'journal'], draw: audit, mini: miniCatches, cell() {
      const j = state.journal; if (!j) return none;
      return [nf(j.catches.length), '', `catches in ${nf(j.entries)} milestones`, `${j.catches.filter((c) => !c.before).length} only after merge`, 'eg-r'];
    } },
    { id: 'attack', name: 'ATTACK', needs: ['attack'], draw: attack, mini: () => (state.attack?.two?.done ? pyramid(h('canvas', { class: 'eg-mini-svg', 'aria-hidden': 'true' }), 1) : null), cell() {
      if (state.attack === null) return [nf(RECORDED.forgeries), '', `forgeries, recorded ${RECORDED.day}`, `${RECORDED.admitted} admitted`, 'eg-dim'];
      if (!state.attack?.two?.done) return none;
      const { n, a } = attacked();
      return [nf(n), '', done() ? 'forgeries, run just now' : 'forgeries, running…', `${a} admitted${state.attack.others ? '' : ', all valid proofs'}`, state.attack.others ? 'eg-r' : 'eg-g'];
    } },
    { id: 'admit', name: 'ADMIT', needs: ['index', 'journal'], draw: admit, mini: miniAxioms, cell() {
      const j = state.journal; if (!j?.steps.length) return none;
      const n = state.parsed?.episodes.length, gap = chainGap();
      return [j.now, ` of ${j.start}`, `axioms left${n ? `, ${many(n, 'episode')}` : ''}`, gap ? `no episode since ${day(gap)}` : n ? `last episode ${day(lastEpisode())}` : '', gap ? 'eg-a' : 'eg-dim'];
    } },
  ];

  /** What comes back to the start, as short parts: [stage, text, amber text]. */
  function returns() {
    const { bench: b, sim } = state, out = [['refute', `${W.SCREENED.stopped} obstruction records`]];
    if (b) out.push(['prove', `error messages, ${b.rounds.map((r) => r.solved).join(' → ')}`]);
    if (sim) out.push(['audit', `${nf(sim.distilled)} rules distilled, `, `${nf(sim.covered)} enforced yet`]);
    return out;
  }
  return { stages, returns, release, colours };
}

/** Loads stage0_lrat.wasm once and gives two copies: one for the visitor, one for the runs in the background. */
export async function loadStage0() {
  const res = await fetch(`/stage0_lrat.wasm${ASSETS}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/stage0_lrat.wasm returned HTTP ${res.status}`);
  const module = await WebAssembly.compile(await res.arrayBuffer());
  const copy = async () => checker((await WebAssembly.instantiate(module, {})).exports);
  return { mine: await copy(), runner: await copy() };
}
