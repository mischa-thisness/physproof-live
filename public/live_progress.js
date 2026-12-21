// PhysProof Live — Lazy Live Progress Bar Widget & Percentage-Tick Consolidator (+0 B cold boot)
// Consolidates consecutive git checkout/clone and Mathlib/TauCeti cache download percentage lines
// into a single animated OLED progress bar right inside the activity feed (click to unfold raw ticks).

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
    firstDone: earliest.tick.done,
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
  const bp = fmtBuildProgress(item.done, item.total);
  const pctNum = item.isDone ? 100 : Math.max(0, Math.min(100, Number.isFinite(item.pct) ? item.pct : Math.floor(bp.pct)));
  const pctLabel = `${pctNum}%`;
  const isActive = !item.isDone && item.latestTs > 0 && (nowMs - item.latestTs) < 90_000;
  const stateCls = item.isDone ? 'is-done' : isActive ? 'is-active' : 'is-partial';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ev-prog-burst ${item.tone || 'pb-git'} ${stateCls}${item.expanded ? ' is-open' : ''}`;
  btn.setAttribute('aria-expanded', item.expanded ? 'true' : 'false');
  btn.dataset.tipKey = 'live.progress_burst';
  const elapsedTxt = item.elapsedMs >= 1000
    ? (item.elapsedMs >= 60_000 ? fmtShortElapsed(item.elapsedMs) : `${(item.elapsedMs / 1000).toFixed(1)}s`)
    : '';
  const tipParts = [
    `${item.label}: ${pctLabel} (${bp.exactFrac})`,
    item.rate || '',
    elapsedTxt ? `in ${elapsedTxt}` : '',
    item.count > 1 ? `${item.count} ticks (${item.firstPct}% → ${pctNum}%)` : '1 tick',
    item.expanded ? 'click to collapse' : 'click to inspect raw lines',
  ].filter(Boolean);
  btn.dataset.tipLive = tipParts.join(' · ');
  btn.setAttribute('aria-label', `${item.label} ${pctLabel} (${bp.exactFrac})`);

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
    badge.appendChild(createToolGlyphSvg(item.isDone ? 'check' : item.icon || 'sync', 'ev-fp-ico'));
  }
  const bCode = document.createElement('span');
  bCode.className = 'ev-tchip-code';
  bCode.textContent = item.code || 'SYNC';
  badge.appendChild(bCode);

  const lbl = document.createElement('span');
  lbl.className = 'ev-pb-label';
  lbl.textContent = item.label;

  top.append(caret, badge, lbl);

  const rateTxt = item.rate || (item.isDone && elapsedTxt ? elapsedTxt : '');
  if (rateTxt) {
    const rateEl = document.createElement('span');
    rateEl.className = 'ev-pb-rate';
    rateEl.textContent = item.bytes && item.rate ? `${item.bytes} · ${item.rate}` : rateTxt;
    rateEl.dataset.tipKey = 'live.progress_rate';
    rateEl.dataset.tipLive = [item.bytes, item.rate, elapsedTxt ? `elapsed ${elapsedTxt}` : ''].filter(Boolean).join(' · ');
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
  const compactBig = bp.total >= 100_000;
  const numEl = document.createElement('span');
  numEl.className = 'ev-pr-num';
  numEl.textContent = compactBig ? bp.numStr : bp.done.toLocaleString('en-US');
  const denEl = document.createElement('span');
  denEl.className = 'ev-pr-den';
  denEl.textContent = `/${compactBig ? bp.denStr : bp.total.toLocaleString('en-US')}`;
  fracEl.append(numEl, denEl);
  tail.append(pctEl, fracEl);

  const pbSrc = resolveLiveEventSourceTarget({ text: item.rawLatest || '', module: item.mod || '' }, room, ctxMod);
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
  track.dataset.tipLive = `${bp.exactFrac} (${pctLabel}${bp.remaining > 0 ? ` · ${bp.remaining.toLocaleString()} left` : ' · complete'})`;

  const fill = document.createElement('span');
  fill.className = `ev-pb-fill ${stateCls}`;
  const clampedPct = item.isDone ? 100 : Math.max(bp.done > 0 ? 2 : 0, Math.min(100, pctNum));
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
