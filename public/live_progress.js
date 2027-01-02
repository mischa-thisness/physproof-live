// PhysProof Live — Lazy Live Progress Bar Widget, Watch-Run Folder & Percentage-Tick Consolidator (+0 B cold boot)
// Consolidates consecutive git checkout/clone and Mathlib/TauCeti cache download percentage lines,
// and folds `[WATCH|job|kind]` lines of the same run into one expandable row showing the newest line.

const ASSET_SEARCH = (() => {
  try {
    return new URL(import.meta.url).search || '';
  } catch {
    return '';
  }
})();
const { parseWatch, standing } = await import(`./watch_feed.js${ASSET_SEARCH}`);

const SUB_STATUS = 0;
const SUB_LEAN = 3;
const SUB_STEP = 11;

const GIT_PROGRESS_PHASE_META = {
  'updating files': { code: 'SYNC', icon: 'sync', tone: 'pb-git', label: 'Updating files' },
  'checking out files': { code: 'SYNC', icon: 'sync', tone: 'pb-git', label: 'Checking out files' },
  'filtering content': { code: 'SYNC', icon: 'sync', tone: 'pb-git', label: 'Filtering content' },
  'receiving objects': { code: 'CLONE', icon: 'download', tone: 'pb-net', label: 'Receiving objects' },
  'unpacking objects': { code: 'UNPACK', icon: 'download', tone: 'pb-net', label: 'Unpacking objects' },
  'resolving deltas': { code: 'GIT', icon: 'sync', tone: 'pb-git', label: 'Resolving deltas' },
  'compressing objects': { code: 'GIT', icon: 'sync', tone: 'pb-git', label: 'Compressing objects' },
  'counting objects': { code: 'GIT', icon: 'sync', tone: 'pb-git', label: 'Counting objects' },
  'writing objects': { code: 'GIT', icon: 'sync', tone: 'pb-git', label: 'Writing objects' },
};

const CACHE_PROGRESS_VERB_META = {
  downloaded: { code: 'CACHE', icon: 'download', tone: 'pb-cache', label: 'Cache download' },
  downloading: { code: 'CACHE', icon: 'download', tone: 'pb-cache', label: 'Cache download' },
  decompressed: { code: 'UNPACK', icon: 'step', tone: 'pb-git', label: 'Cache decompress' },
  decompressing: { code: 'UNPACK', icon: 'step', tone: 'pb-git', label: 'Cache decompress' },
  uploaded: { code: 'CACHE', icon: 'sync', tone: 'pb-cache', label: 'Cache upload' },
  uploading: { code: 'CACHE', icon: 'sync', tone: 'pb-cache', label: 'Cache upload' },
};

function fmtCompactTransferRate(rawRate) {
  const s = String(rawRate || '').trim();
  if (!s) return '';
  const mKb = /^(\d+(?:\.\d+)?)\s*(K)i?B\/s$/i.exec(s);
  if (mKb) {
    const kb = Number(mKb[1]);
    if (Number.isFinite(kb) && kb >= 1000) return `${(kb / 1024).toFixed(1)} MB/s`;
    if (Number.isFinite(kb)) return `${Math.round(kb)} KB/s`;
  }
  return s;
}

function fmtCompactItemRate(itemsPerSec) {
  if (!Number.isFinite(itemsPerSec) || itemsPerSec < 1) return '';
  if (itemsPerSec >= 10_000) return `${(itemsPerSec / 1000).toFixed(0)}k/s`;
  if (itemsPerSec >= 1000) return `${(itemsPerSec / 1000).toFixed(1)}k/s`;
  return `${Math.round(itemsPerSec)}/s`;
}

export function parseProgressTick(text, effSub = SUB_LEAN) {
  if (effSub !== SUB_LEAN && effSub !== SUB_STATUS && effSub !== SUB_STEP) return null;
  const raw = String(text || '').trim();
  if (!raw || raw.includes('\n')) return null;

  // 1. Git clone / checkout / fetch / pack progress lines (e.g. `Updating files:  73% (8183/11061)`, `, done.`)
  const explicitDone = /,\s*done\.?$/i.test(raw);
  const body = explicitDone ? raw.replace(/,\s*done\.?$/i, '').trim() : raw;
  const mGit = /^(?:remote:\s*)?(Updating files|Checking out files|Receiving objects|Resolving deltas|Counting objects|Compressing objects|Unpacking objects|Writing objects|Filtering content):\s*(\d{1,3})%\s*\((\d+)\/(\d+)\)(?:,\s*(.+))?$/i.exec(body);
  if (mGit) {
    const phaseLow = mGit[1].toLowerCase();
    const spec = GIT_PROGRESS_PHASE_META[phaseLow] || { code: 'SYNC', icon: 'sync', tone: 'pb-git', label: mGit[1] };
    const pct = Math.max(0, Math.min(100, Number(mGit[2]) || 0));
    const done = Math.max(0, Number(mGit[3]) || 0);
    const total = Math.max(1, Number(mGit[4]) || 1);
    const extra = (mGit[5] || '').trim();
    let bytes = '';
    let rate = '';
    if (extra) {
      const rateM = /(\d+(?:\.\d+)?\s*[KMG]i?B\/s)/i.exec(extra);
      if (rateM) rate = fmtCompactTransferRate(rateM[1]);
      const bytesM = /(\d+(?:\.\d+)?\s*[KMG]i?B)(?!\/s)/i.exec(extra);
      if (bytesM) bytes = bytesM[1];
    }
    const isDone = explicitDone || done >= total || pct >= 100;
    return {
      family: 'git',
      phaseKey: `git:${phaseLow}|${total}`,
      code: spec.code,
      icon: spec.icon,
      tone: spec.tone,
      label: spec.label,
      pct: isDone ? 100 : pct,
      done: Math.min(done, total),
      total,
      isDone,
      explicitDone,
      rate,
      bytes,
      unit: 'files',
      raw,
    };
  }

  // 2. Mathlib / TauCeti / Lake cache download progress (`Downloaded: 821 file(s) [attempted 821/9211 = 8%, 395 KB/s]`)
  const mCache = /^(Downloaded|Downloading|Decompressed|Decompressing|Uploaded|Uploading):\s*(\d+)\s+file\(s\)\s*\[(?:attempted\s+)?(\d+)\/(\d+)\s*=\s*(\d{1,3})%(?:,\s*([^\]]+))?\]$/i.exec(raw);
  if (mCache) {
    const verbLow = mCache[1].toLowerCase();
    const spec = CACHE_PROGRESS_VERB_META[verbLow] || { code: 'CACHE', icon: 'download', tone: 'pb-cache', label: mCache[1] };
    const done = Math.max(0, Number(mCache[3]) || Number(mCache[2]) || 0);
    const total = Math.max(1, Number(mCache[4]) || 1);
    const pct = Math.max(0, Math.min(100, Number(mCache[5]) || Math.floor((done / total) * 100)));
    const rate = fmtCompactTransferRate(mCache[6] || '');
    const isDone = done >= total || pct >= 100;
    const normVerb = verbLow.replace(/ing$/, 'ed');
    return {
      family: 'cache',
      phaseKey: `cache:${normVerb}|${total}`,
      code: spec.code,
      icon: spec.icon,
      tone: spec.tone,
      label: spec.label,
      pct: isDone ? 100 : pct,
      done: Math.min(done, total),
      total,
      isDone,
      explicitDone: false,
      rate,
      bytes: '',
      unit: 'files',
      raw,
    };
  }

  // 3. Generic `<Action>: NN% (done/total)` progress tick fallback
  const mGen = /^([A-Z][A-Za-z0-9 _-]{2,28}):\s*(\d{1,3})%\s*\((\d+)\/(\d+)\)(?:,\s*([^,\n]{1,40}))?$/.exec(body);
  if (mGen) {
    const label = mGen[1].trim();
    const pct = Number(mGen[2]);
    const done = Number(mGen[3]);
    const total = Number(mGen[4]);
    if (total > 0 && pct <= 100 && done <= total && !/^(?:error|warning|info|note|hint)$/i.test(label)) {
      const extra = (mGen[5] || '').trim();
      const rateM = /(\d+(?:\.\d+)?\s*[KMG]i?B\/s)/i.exec(extra);
      const isDone = explicitDone || done >= total || pct >= 100;
      return {
        family: 'prog',
        phaseKey: `prog:${label.toLowerCase()}|${total}`,
        code: 'SYNC',
        icon: 'sync',
        tone: 'pb-git',
        label,
        pct: isDone ? 100 : pct,
        done,
        total,
        isDone,
        explicitDone,
        rate: rateM ? fmtCompactTransferRate(rateM[1]) : '',
        bytes: '',
        unit: 'items',
        raw,
      };
    }
  }
  return null;
}

export function buildProgressBurstItem(progressRun, expandedSet, fallbackIdx = 0) {
  // rawItems is newest-first: progressRun[0] is latest, progressRun[length - 1] is earliest
  const latest = progressRun[0];
  const earliest = progressRun[progressRun.length - 1];
  let minSeq = Infinity;
  let maxSeq = 0;
  let latestTs = 0;
  let firstTs = 0;
  let model = '';
  let latestRate = '';
  let latestBytes = '';
  for (const pr of progressRun) {
    const s = Number(pr.item.ev?.seq) || 0;
    if (s > 0 && s < minSeq) minSeq = s;
    if (s > maxSeq) maxSeq = s;
    const t = Number(pr.item.ev?.ts) || 0;
    if (t > 0) {
      if (!latestTs || t > latestTs) latestTs = t;
      if (!firstTs || t < firstTs) firstTs = t;
    }
    if (!model && pr.item.ev?.model) model = pr.item.ev.model;
    if (!latestRate && pr.tick.rate) latestRate = pr.tick.rate;
    if (!latestBytes && pr.tick.bytes) latestBytes = pr.tick.bytes;
  }
  const elapsedMs = firstTs > 0 && latestTs > firstTs ? (latestTs - firstTs) : 0;
  let rate = latestRate;
  if (!rate && elapsedMs >= 500 && latest.tick.done > earliest.tick.done) {
    rate = fmtCompactItemRate((latest.tick.done - earliest.tick.done) / (elapsedMs / 1000));
  }
  const key = Number.isFinite(minSeq) && minSeq > 0 ? `pb-${minSeq}` : `pb-${fallbackIdx}`;
  const expanded = Boolean(expandedSet && expandedSet.has(key));
  return {
    type: 'progress_burst',
    key,
    phaseKey: latest.tick.phaseKey,
    family: latest.tick.family,
    code: latest.tick.code,
    icon: latest.tick.icon,
    tone: latest.tick.tone,
    label: latest.tick.label,
    pct: latest.tick.pct,
    done: latest.tick.done,
    total: latest.tick.total,
    isDone: latest.tick.isDone,
    rate,
    bytes: latestBytes,
    elapsedMs,
    firstPct: earliest.tick.pct,
    count: progressRun.length,
    mod: latest.item.ev?.module || '',
    model,
    rawLatest: latest.tick.raw,
    firstTs,
    latestTs,
    minSeq: Number.isFinite(minSeq) ? minSeq : 0,
    maxSeq,
    expanded,
  };
}

function formatWatchNums(num) {
  if (!num || typeof num !== 'object') return '';
  return Object.entries(num)
    .slice(0, 4)
    .map(([k, v]) => `${k}=${v}`)
    .join(' · ');
}

function formatWatchLabel(w) {
  const nums = formatWatchNums(w.num);
  return [w.run, w.part, nums || w.note].filter(Boolean).join(' · ');
}

function watchPctOf(w) {
  if (!(w.of > 0)) return 0;
  return Math.max(0, Math.min(100, Math.floor((w.done / w.of) * 100)));
}

function watchShortBadge(endLine) {
  if (!endLine) return 'UNFINISHED';
  if (endLine.status === 'done') return 'ENDED · NOT JUDGED';
  if (endLine.status === 'failed') return 'FAILED';
  return 'STOPPED';
}

export function foldWatchRuns(items, expandedSet) {
  if (!Array.isArray(items) || !items.length) return [];
  const groups = new Map();
  const tagged = items.map((item) => {
    if (item && item.type === 'ev' && !item.inFold) {
      const w = parseWatch(item.ev?.text);
      if (w) {
        const gk = `${w.job}:${w.run}`;
        let g = groups.get(gk);
        if (!g) {
          g = { job: w.job, run: w.run, entries: [], emitted: false };
          groups.set(gk, g);
        }
        g.entries.push({ item, w });
        return { item, group: g };
      }
    }
    return { item, group: null };
  });
  if (!groups.size) return items;

  const out = [];
  for (const row of tagged) {
    if (!row.group) {
      out.push(row.item);
      continue;
    }
    const g = row.group;
    if (g.emitted) continue;
    g.emitted = true;

    let latest = g.entries[0];
    let earliest = g.entries[g.entries.length - 1];
    let endLine = null;
    let minSeq = Infinity;
    let maxSeq = 0;
    let firstTs = 0;
    let latestTs = 0;
    let model = '';

    for (const entry of g.entries) {
      const seq = Number(entry.item.ev?.seq) || 0;
      const ts = Number(entry.item.ev?.ts) || 0;
      if (seq > 0 && seq < minSeq) minSeq = seq;
      if (seq > maxSeq) maxSeq = seq;
      if (ts > 0) {
        if (!latestTs || ts > latestTs) latestTs = ts;
        if (!firstTs || ts < firstTs) firstTs = ts;
      }
      if (!model && entry.item.ev?.model) model = entry.item.ev.model;
      const latSeq = Number(latest.item.ev?.seq) || 0;
      if (entry.w.n > latest.w.n || (entry.w.n === latest.w.n && seq > latSeq)) latest = entry;
      const earSeq = Number(earliest.item.ev?.seq) || 0;
      if (entry.w.n < earliest.w.n || (entry.w.n === earliest.w.n && seq < earSeq)) earliest = entry;
      if (entry.w.kind === 'end' && (!endLine || entry.w.n >= endLine.n)) endLine = entry.w;
    }

    const key = `wb-${g.job}-${g.run}`;
    const expanded = Boolean(expandedSet && expandedSet.has(key));
    const lw = latest.w;
    const pct = watchPctOf(lw);
    const hasTotal = lw.of > 0;
    out.push({
      type: 'progress_burst',
      key,
      phaseKey: `watch:${g.job}|${g.run}`,
      family: 'watch',
      watchJob: g.job,
      watchRun: g.run,
      watchKind: lw.kind,
      watchPlan: lw.plan,
      watchPart: lw.part,
      watchDone: lw.done,
      watchOf: lw.of,
      watchNum: lw.num,
      watchNote: lw.note,
      watchEndStatus: endLine ? endLine.status : '',
      watchLastT: lw.t,
      code: g.job.toUpperCase(),
      icon: 'step',
      tone: 'pb-net',
      label: formatWatchLabel(lw),
      pct,
      done: hasTotal ? Math.min(lw.done, lw.of) : 0,
      total: hasTotal ? lw.of : 1,
      isDone: false,
      rate: watchShortBadge(endLine),
      bytes: '',
      elapsedMs: firstTs > 0 && latestTs > firstTs ? latestTs - firstTs : 0,
      firstPct: watchPctOf(earliest.w),
      count: g.entries.length,
      mod: latest.item.ev?.module || `watch:${g.job}`,
      model,
      rawLatest: String(latest.item.ev?.text || ''),
      firstTs,
      latestTs,
      minSeq: Number.isFinite(minSeq) ? minSeq : 0,
      maxSeq,
      expanded,
    });
    if (expanded) {
      for (const entry of g.entries) out.push({ ...entry.item, inFold: true });
    }
  }
  return out;
}

export function renderProgressBurstRow(item, room, onToggle, deps) {
  const {
    ctxMod = '',
    prevPctMap = null,
    nowMs = Date.now(),
    fmtBuildProgress,
    fmtShortElapsed,
    createToolGlyphSvg,
    resolveLiveEventSourceTarget,
    openSourceLocation,
    makeActorModelNode,
    makeEventTimestampNode,
  } = deps;
  const isWatch = item.family === 'watch';
  const bp = fmtBuildProgress(item.done, item.total);
  const pctNum = !isWatch && item.isDone ? 100 : Math.max(0, Math.min(100, Number.isFinite(item.pct) ? item.pct : Math.floor(bp.pct)));
  const pctLabel = `${pctNum}%`;
  const watchStanding = isWatch
    ? standing(
        {
          end: item.watchEndStatus ? { status: item.watchEndStatus } : null,
          last: { t: Number(item.watchLastT) || 0 },
        },
        nowMs / 1000
      )
    : '';
  const isActive = isWatch
    ? watchStanding === 'RUNNING · UNFINISHED'
    : !item.isDone && item.latestTs > 0 && (nowMs - item.latestTs) < 90_000;
  const stateCls = isWatch ? (isActive ? 'is-active' : 'is-partial') : (item.isDone ? 'is-done' : isActive ? 'is-active' : 'is-partial');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ev-prog-burst ${item.tone || 'pb-git'} ${stateCls}${item.expanded ? ' is-open' : ''}`;
  btn.setAttribute('aria-expanded', item.expanded ? 'true' : 'false');
  btn.dataset.tipKey = 'live.progress_burst';
  const elapsedTxt = item.elapsedMs >= 1000
    ? (item.elapsedMs >= 60_000 ? fmtShortElapsed(item.elapsedMs) : `${(item.elapsedMs / 1000).toFixed(1)}s`)
    : '';
  const fracLabel = isWatch && !(item.watchOf > 0) ? String(item.watchDone ?? 0) : bp.exactFrac;
  const tipParts = [
    isWatch ? `${watchStanding} · plan ${item.watchPlan || '—'}` : '',
    `${item.label}: ${pctLabel} (${fracLabel})`,
    !isWatch ? (item.rate || '') : '',
    elapsedTxt ? `in ${elapsedTxt}` : '',
    item.count > 1 ? `${item.count} ${isWatch ? 'watch lines' : `ticks (${item.firstPct}% → ${pctNum}%)`}` : (isWatch ? '1 watch line' : '1 tick'),
    item.expanded ? 'click to collapse' : 'click to inspect raw lines',
  ].filter(Boolean);
  btn.dataset.tipLive = tipParts.join(' · ');
  btn.setAttribute('aria-label', isWatch ? `${watchStanding} · ${item.label} ${pctLabel}` : `${item.label} ${pctLabel} (${bp.exactFrac})`);

  const top = document.createElement('div');
  top.className = 'ev-pb-top';

  const caret = document.createElement('span');
  caret.className = 'ev-fold-caret';
  caret.setAttribute('aria-hidden', 'true');
  caret.textContent = item.expanded ? '▾' : '▸';

  const badge = document.createElement('span');
  badge.className = `ev-pb-badge ${item.tone || 'pb-git'} ${stateCls}`;
  if (isActive) {
    const dot = document.createElement('span');
    dot.className = 'ev-pb-dot';
    dot.setAttribute('aria-hidden', 'true');
    badge.appendChild(dot);
  } else {
    badge.appendChild(createToolGlyphSvg(!isWatch && item.isDone ? 'check' : item.icon || 'sync', 'ev-fp-ico'));
  }
  const bCode = document.createElement('span');
  bCode.className = 'ev-tchip-code';
  bCode.textContent = item.code || 'SYNC';
  badge.appendChild(bCode);

  const lbl = document.createElement('span');
  lbl.className = 'ev-pb-label';
  lbl.textContent = item.label;

  top.append(caret, badge, lbl);

  const rateTxt = isWatch
    ? (watchStanding === 'NO SIGNAL FOR 10 MINUTES' ? 'NO SIGNAL 10M' : item.rate || 'UNFINISHED')
    : (item.rate || (item.isDone && elapsedTxt ? elapsedTxt : ''));
  if (rateTxt) {
    const rateEl = document.createElement('span');
    rateEl.className = 'ev-pb-rate';
    rateEl.textContent = !isWatch && item.bytes && item.rate ? `${item.bytes} · ${item.rate}` : rateTxt;
    rateEl.dataset.tipKey = 'live.progress_rate';
    rateEl.dataset.tipLive = isWatch
      ? `${watchStanding} · plan ${item.watchPlan || '—'}`
      : [item.bytes, item.rate, elapsedTxt ? `elapsed ${elapsedTxt}` : ''].filter(Boolean).join(' · ');
    top.appendChild(rateEl);
  }

  if (item.count > 1) {
    const tickEl = document.createElement('span');
    tickEl.className = 'ev-pb-ticks';
    tickEl.textContent = `${item.count}t`;
    top.appendChild(tickEl);
  }

  const tail = document.createElement('span');
  tail.className = 'ev-fold-tail ev-pb-tail';

  const pctEl = document.createElement('span');
  pctEl.className = `ev-pb-pct ${stateCls}`;
  pctEl.textContent = pctLabel;

  const fracEl = document.createElement('span');
  fracEl.className = 'ev-pb-frac';
  if (isWatch && !(item.watchOf > 0)) {
    const numEl = document.createElement('span');
    numEl.className = 'ev-pr-num';
    numEl.textContent = String(item.watchDone ?? 0);
    fracEl.append(numEl);
  } else {
    const compactBig = bp.total >= 100_000;
    const numEl = document.createElement('span');
    numEl.className = 'ev-pr-num';
    numEl.textContent = compactBig ? bp.numStr : bp.done.toLocaleString('en-US');
    const denEl = document.createElement('span');
    denEl.className = 'ev-pr-den';
    denEl.textContent = `/${compactBig ? bp.denStr : bp.total.toLocaleString('en-US')}`;
    fracEl.append(numEl, denEl);
  }
  tail.append(pctEl, fracEl);

  const pbSrc = isWatch ? null : resolveLiveEventSourceTarget({ text: item.rawLatest || '', module: item.mod || '' }, room, ctxMod);
  if (pbSrc?.target) {
    const sSpan = document.createElement('span');
    sSpan.className = 'ev-src-btn ev-pb-src';
    sSpan.dataset.leanMod = pbSrc.target;
    sSpan.textContent = `⊢ ${pbSrc.label}`;
    sSpan.title = `Open ${pbSrc.target} in Source Viewer`;
    sSpan.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openSourceLocation(pbSrc.target, 0, room, { repo: pbSrc.repo || '' });
    });
    tail.appendChild(sSpan);
  }

  if (item.model) {
    const mdl = makeActorModelNode(item.model, { rawMode: false, room });
    if (mdl) tail.appendChild(mdl);
  }
  if (item.latestTs) {
    tail.appendChild(makeEventTimestampNode(item.latestTs, { rawMode: false, cls: 'ev-fold-ts', seq: item.maxSeq || 0, model: item.model || '' }));
  }
  top.appendChild(tail);

  const track = document.createElement('div');
  track.className = `ev-pb-track ${stateCls}`;
  track.setAttribute('role', 'progressbar');
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', String(bp.total));
  track.setAttribute('aria-valuenow', String(bp.done));
  track.setAttribute('aria-label', `${item.label} progress ${pctLabel}`);
  track.dataset.tipKey = 'live.progress_bar';
  track.dataset.tipLive = isWatch
    ? `${watchStanding} · ${fracLabel} (${pctLabel})`
    : `${bp.exactFrac} (${pctLabel}${bp.remaining > 0 ? ` · ${bp.remaining.toLocaleString()} left` : ' · complete'})`;

  const fill = document.createElement('span');
  fill.className = `ev-pb-fill ${stateCls}`;
  const clampedPct = !isWatch && item.isDone ? 100 : Math.max(bp.done > 0 ? 2 : 0, Math.min(100, pctNum));
  fill.style.width = `${clampedPct.toFixed(1)}%`;
  track.appendChild(fill);

  if (prevPctMap) {
    const prev = prevPctMap.get(item.key);
    if (typeof prev === 'number' && prev < clampedPct && clampedPct <= 100) {
      btn._pbAnim = { fill, pctEl, from: prev, to: clampedPct };
    }
    prevPctMap.set(item.key, clampedPct);
  }

  btn.append(top, track);
  btn.addEventListener('click', () => onToggle(item.key));
  return btn;
}
